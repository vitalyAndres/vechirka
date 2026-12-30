import { Room, CloseCode, type Client } from "@colyseus/core";
import { randomUUID } from "node:crypto";
import {
  AVATARS,
  MAX_PLAYERS,
  NAME_MAX_LENGTH,
  GameMsg,
  JoinError,
  Msg,
  normalizeSay,
  REACTIONS,
  ServerMsg,
  canStart,
  GAMES,
  gamesFor,
  getGame,
  DEFAULT_THEME,
  isThemeId,
  resolveMode,
  EVENING_MAX_GAMES,
  placesOf,
  type EveningGame,
  type MemoryView,
} from "@vechirka/shared";
import { PartyState, Player } from "./state.ts";
import { allocateRoomCode, releaseRoomCode } from "./codes.ts";
import { Hall } from "../games/hall.ts";
import { GAME_DEFINITIONS } from "../games/registry.ts";
import { contentStore } from "../content/store.ts";
import type { GameContext, GameInstance } from "../games/types.ts";
import { Albatross } from "./albatross.ts";
import { BotDriver, botName } from "../bots/driver.ts";
import { Explain } from "./explain.ts";
import { GameClock } from "./clock.ts";

/** Скільки секунд чекаємо на повернення після обриву зв'язку (автоперепідключення SDK). */
const RECONNECT_SECONDS = 45;
/** Відключений гравець у лобі звільняє місце через стільки мс. */
const LOBBY_DROP_REMOVE_MS = 90_000;
/** Кімната без жодного підключення закривається через стільки мс. */
const EMPTY_ROOM_DISPOSE_MS = 10 * 60_000;

type Role = "host" | "player";
interface UserData {
  role: Role;
  playerId?: string;
}

export interface JoinOptions {
  role?: Role;
  hostKey?: string;
  playerId?: string;
  name?: string;
  avatar?: number;
}

export class PartyRoom extends Room<{ state: PartyState; client: Client<{ userData: UserData }> }> {
  maxClients = MAX_PLAYERS + 4; // запас на хост і перепідключення
  autoDispose = false;

  /** Секрет ведучого: генерує сам ведучий екран при створенні кімнати. */
  private hostKey = "";
  private hostSessionId: string | null = null;
  /** playerId → sessionId поточного підключення */
  private sessions = new Map<string, string>();
  private removalTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private emptySince: number | null = Date.now();

  private game: GameInstance | null = null;
  /** Останній приватний стан кожного гравця (JSON) — для повторного надсилання після перепідключення */
  private privateViews = new Map<string, string>();
  /** Час останньої реакції гравця — обмеження частоти */
  private lastReaction = new Map<string, number>();
  /** Інтервали поточної гри — гарантовано зупиняємо разом з нею */
  private gameIntervals = new Set<ReturnType<typeof setInterval>>();
  /** Боти з лобі: читають свій стан і ходять самі */
  private bots: BotDriver | null = null;
  /** Годинник ігор: пауза й «пропустити» */
  private gameClock = new GameClock();
  /** Результати вечора */
  private eveningGames: EveningGame[] = [];
  /** Результат поточного запуску гри вже записано */
  private recorded = false;
  /** Маскот-шкідник: зрідка прилітає під час гри */
  private albatross = new Albatross({
    game: () => this.game,
    schedule: (ms, fn) => this.gameClock.schedule(ms, fn),
    now: () => Date.now(),
    random: Math.random,
    send: (act) => this.broadcast(ServerMsg.Albatross, act),
  });

  /** Не йдемо далі, доки ведучий пояснює правила; гравці можуть це пропустити */
  private explain = new Explain({
    clock: this.gameClock,
    publish: (view) => (this.state.explain = view ? JSON.stringify(view) : ""),
    skip: () => this.skip(),
    enabled: process.env.INTRO_HOLD !== "off",
  });

  onCreate() {
    const code = allocateRoomCode();
    this.roomId = code;
    this.state = new PartyState({
      code,
      phase: "lobby",
      selectedGame: "",
      game: "",
      hostConnected: false,
      adult: false,
      adultAvailable: false,
      theme: DEFAULT_THEME,
      gameMode: "",
      memory: "",
      paused: false,
      explain: "",
      evening: "[]",
      showEvening: false,
      run: 0,
    });
    this.refreshAdultAvailable();

    this.onMessage(Msg.SetAvatar, (client, avatar: number) => this.handleSetAvatar(client, avatar));
    this.onMessage(Msg.SetSay, (client, say: unknown) => this.handleSetSay(client, say));
    this.onMessage(Msg.SetAdult, (client, on: unknown) => {
      if (!this.canControl(client) || this.state.phase !== "lobby") return;
      this.refreshAdultAvailable();
      this.state.adult = on === true && this.state.adultAvailable;
      // Гра лише для дорослих зникає з каталогу разом із перемикачем
      if (!this.state.adult && getGame(this.state.selectedGame)?.adultOnly) {
        this.state.selectedGame = "";
        this.state.gameMode = "";
      }
      this.refreshMemory();
    });
    this.onMessage(Msg.SetTheme, (client, id: unknown) => {
      if (this.canControl(client) && isThemeId(id)) this.state.theme = id;
    });
    this.onMessage(Msg.SetMode, (client, id: unknown) => {
      if (!this.canControl(client) || this.state.phase !== "lobby") return;
      const game = getGame(this.state.selectedGame);
      if (typeof id === "string" && game?.modes?.some((m) => m.id === id)) this.state.gameMode = id;
      this.refreshMemory();
    });
    this.onMessage(Msg.Forget, (client, what: unknown) => {
      if (!this.canControl(client) || this.state.phase !== "lobby") return;
      if (what === "all") contentStore().forget();
      else if (what === "game" && this.state.selectedGame) contentStore().forget(this.state.selectedGame);
      else return;
      this.refreshMemory();
    });
    this.onMessage(Msg.AddBot, (client) => this.handleAddBot(client));
    this.onMessage(Msg.Pause, (client, on: unknown) => {
      if (!this.canControl(client) || this.state.phase !== "playing") return;
      this.setPaused(on === true);
    });
    this.onMessage(Msg.Skip, (client) => {
      if (this.canControl(client) && this.state.phase === "playing") this.skip(client);
    });
    this.onMessage(Msg.SkipExplain, (client) => {
      if (this.playerOf(client) && !this.state.paused) this.explain.request();
    });
    this.onMessage(Msg.Voice, (client, level: unknown) => {
      if (client.sessionId === this.hostSessionId) this.explain.setVoice(Number(level) || 0);
    });
    this.onMessage(Msg.ShowEvening, (client, on: unknown) => {
      if (!this.canControl(client) || this.state.phase !== "lobby") return;
      this.state.showEvening = on === true && this.eveningGames.length > 0;
    });
    this.onMessage(Msg.SelectGame, (client, gameId: string) => this.handleSelectGame(client, gameId));
    this.onMessage(Msg.StartGame, (client) => this.handleStartGame(client));
    this.onMessage(Msg.Kick, (client, playerId: string) => this.handleKick(client, playerId));
    this.onMessage(GameMsg.Action, (client, action: unknown) => {
      const player = this.playerOf(client);
      if (player && this.game && !this.state.paused) this.game.onAction(player.id, action);
    });
    this.onMessage(Msg.React, (client, emoji: string) => {
      const player = this.playerOf(client);
      if (!player || !(REACTIONS as readonly string[]).includes(emoji)) return;
      const now = Date.now();
      if (now - (this.lastReaction.get(player.id) ?? 0) < 400) return;
      this.lastReaction.set(player.id, now);
      this.broadcast(ServerMsg.Reaction, { playerId: player.id, emoji });
    });
    this.onMessage(GameMsg.Sync, (client) => {
      const player = this.playerOf(client);
      if (player) this.sendPrivate(player.id, client);
    });
    this.onMessage(GameMsg.PlayAgain, (client) => {
      if (this.canControl(client) && this.state.phase === "playing") this.launchGame(this.state.selectedGame);
    });
    this.onMessage(GameMsg.BackToLobby, (client) => {
      if (this.canControl(client) && this.state.phase === "playing") this.stopGame();
    });

    this.clock.setInterval(() => this.checkIdle(), 30_000);
  }

  onJoin(client: Client<{ userData: UserData }>, options: JoinOptions = {}) {
    this.emptySince = null;
    if (options.role === "host") return this.joinHost(client, options);
    return this.joinPlayer(client, options);
  }

  // ---------- Вхід ----------

  private joinHost(client: Client<{ userData: UserData }>, options: JoinOptions) {
    const isFirstHost = !this.hadHost;
    if (isFirstHost) {
      this.hostKey = typeof options.hostKey === "string" && options.hostKey.length >= 16 ? options.hostKey : randomUUID();
    } else if (options.hostKey !== this.hostKey) {
      throw new Error(JoinError.HostTaken);
    }

    // Якщо ведучий відкрив кімнату в новій вкладці — стару відключаємо.
    if (this.hostSessionId && this.hostSessionId !== client.sessionId) {
      this.clients.get(this.hostSessionId)?.leave(CloseCode.CONSENTED);
    }
    this.hadHost = true;
    this.hostSessionId = client.sessionId;
    client.userData = { role: "host" };
    this.state.hostConnected = true;
  }
  private hadHost = false;

  private joinPlayer(client: Client<{ userData: UserData }>, options: JoinOptions) {
    const playerId = typeof options.playerId === "string" && options.playerId ? options.playerId.slice(0, 64) : randomUUID();
    const existing = this.state.players.get(playerId);

    if (existing) {
      // Повернення гравця (наприклад, після перезавантаження сторінки).
      const oldSession = this.sessions.get(playerId);
      if (oldSession && oldSession !== client.sessionId) {
        this.clients.get(oldSession)?.leave(CloseCode.CONSENTED);
      }
      this.cancelRemoval(playerId);
      this.sessions.set(playerId, client.sessionId);
      client.userData = { role: "player", playerId };
      existing.connected = true;
      this.sendPrivate(playerId, client);
      this.game?.onConnectionChange?.(playerId);
      return;
    }

    if (this.state.phase !== "lobby") throw new Error(JoinError.GameInProgress);
    if (this.state.players.size >= MAX_PLAYERS) throw new Error(JoinError.RoomFull);

    const name = normalizeName(options.name);
    if (!name) throw new Error(JoinError.NameInvalid);
    for (const p of this.state.players.values()) {
      if (p.name.toLocaleLowerCase("uk") === name.toLocaleLowerCase("uk")) throw new Error(JoinError.NameTaken);
    }

    const taken = new Set([...this.state.players.values()].map((p) => p.avatar));
    let avatar = Number.isInteger(options.avatar) && options.avatar! >= 0 && options.avatar! < AVATARS.length ? options.avatar! : -1;
    if (avatar < 0 || taken.has(avatar)) {
      const free = AVATARS.map((_, i) => i).filter((i) => !taken.has(i));
      avatar = free[Math.floor(Math.random() * free.length)] ?? 0;
    }

    const hasVip = [...this.state.players.values()].some((p) => p.isVip);
    this.state.players.set(
      playerId,
      new Player({ id: playerId, name, avatar, isVip: !hasVip, connected: true, score: 0, joinedAt: Date.now(), say: "", bot: false }),
    );
    this.sessions.set(playerId, client.sessionId);
    client.userData = { role: "player", playerId };
  }

  // ---------- Відключення ----------

  onDrop(client: Client<{ userData: UserData }>) {
    // Клієнт, якому відмовили на вході, не має userData — йому перепідключення не потрібне.
    if (!client.userData) return;
    this.markConnected(client, false);
    // Відмова/тайм-аут перепідключення — нормальна ситуація, далі спрацює onLeave.
    Promise.resolve(this.allowReconnection(client, RECONNECT_SECONDS)).catch(() => {});
  }

  onReconnect(client: Client<{ userData: UserData }>) {
    this.markConnected(client, true);
    const id = client.userData?.playerId;
    if (id) this.sendPrivate(id, client);
  }

  onLeave(client: Client<{ userData: UserData }>, code?: number) {
    const data = client.userData;
    if (!data) return;

    if (data.role === "host") {
      if (this.hostSessionId === client.sessionId) {
        this.hostSessionId = null;
        this.state.hostConnected = false;
        this.explain.setVoice(0);
      }
    } else if (data.playerId) {
      // Сесію вже замінено новою (гравець перезайшов) — нічого не робимо.
      if (this.sessions.get(data.playerId) !== client.sessionId) return;
      this.sessions.delete(data.playerId);
      const player = this.state.players.get(data.playerId);
      if (player) {
        player.connected = false;
        this.game?.onConnectionChange?.(player.id);
        if (this.state.phase === "lobby") {
          if (code === CloseCode.CONSENTED) this.removePlayer(data.playerId);
          else this.scheduleRemoval(data.playerId);
        }
      }
    }

    if (this.clients.length === 0) this.emptySince = Date.now();
  }

  onDispose() {
    this.disposeGame();
    releaseRoomCode(this.state.code);
    for (const t of this.removalTimers.values()) clearTimeout(t);
  }

  private markConnected(client: Client<{ userData: UserData }>, connected: boolean) {
    const data = client.userData;
    if (!data) return;
    if (data.role === "host") {
      if (this.hostSessionId === client.sessionId) this.state.hostConnected = connected;
    } else if (data.playerId && this.sessions.get(data.playerId) === client.sessionId) {
      const p = this.state.players.get(data.playerId);
      if (p) {
        p.connected = connected;
        this.game?.onConnectionChange?.(p.id);
      }
    }
  }

  private scheduleRemoval(playerId: string) {
    this.cancelRemoval(playerId);
    this.removalTimers.set(
      playerId,
      setTimeout(() => {
        this.removalTimers.delete(playerId);
        const p = this.state.players.get(playerId);
        if (p && !p.connected && this.state.phase === "lobby") this.removePlayer(playerId);
      }, LOBBY_DROP_REMOVE_MS),
    );
  }

  private cancelRemoval(playerId: string) {
    const t = this.removalTimers.get(playerId);
    if (t) clearTimeout(t);
    this.removalTimers.delete(playerId);
  }

  private removePlayer(playerId: string) {
    const player = this.state.players.get(playerId);
    if (!player) return;
    this.cancelRemoval(playerId);
    this.state.players.delete(playerId);
    this.sessions.delete(playerId);
    if (player.isVip) this.assignVip();
  }

  /** VIP переходить до гравця, який зайшов найраніше. */
  private assignVip() {
    const next = [...this.state.players.values()].filter((p) => !p.bot).sort(
      (a, b) => Number(b.connected) - Number(a.connected) || a.joinedAt - b.joinedAt,
    )[0];
    if (next) next.isVip = true;
  }

  private checkIdle() {
    if (this.clients.length === 0 && this.emptySince && Date.now() - this.emptySince > EMPTY_ROOM_DISPOSE_MS) {
      this.disconnect();
    }
  }

  // ---------- Повідомлення ----------

  private isHost(client: Client<{ userData: UserData }>) {
    return client.userData?.role === "host" && client.sessionId === this.hostSessionId;
  }

  private playerOf(client: Client<{ userData: UserData }>) {
    const id = client.userData?.playerId;
    if (!id || this.sessions.get(id) !== client.sessionId) return undefined;
    return this.state.players.get(id);
  }

  /** Керувати вибором гри може ведучий екран або VIP-гравець. */
  private canControl(client: Client<{ userData: UserData }>) {
    return this.isHost(client) || this.playerOf(client)?.isVip === true;
  }

  private handleSetAvatar(client: Client<{ userData: UserData }>, avatar: number) {
    const player = this.playerOf(client);
    if (!player || this.state.phase !== "lobby") return;
    if (!Number.isInteger(avatar) || avatar < 0 || avatar >= AVATARS.length) return;
    for (const p of this.state.players.values()) if (p !== player && p.avatar === avatar) return;
    player.avatar = avatar;
  }

  /** Фаза не важлива: на гру вимова імені не впливає */
  private handleSetSay(client: Client<{ userData: UserData }>, raw: unknown) {
    const player = this.playerOf(client);
    const say = normalizeSay(raw);
    if (player && say !== null) player.say = say === player.name ? "" : say;
  }

  private handleSelectGame(client: Client<{ userData: UserData }>, gameId: string) {
    if (!this.canControl(client) || this.state.phase !== "lobby") return;
    if (gameId !== "" && !gamesFor(this.state.adult).some((g) => g.id === gameId)) return;
    this.state.selectedGame = gameId;
    this.state.gameMode = resolveMode(getGame(gameId), "");
    this.refreshAdultAvailable();
    this.refreshMemory();
  }

  private handleAddBot(client: Client<{ userData: UserData }>) {
    if (!this.canControl(client) || this.state.phase !== "lobby") return;
    if (this.state.players.size >= MAX_PLAYERS) return client.send(ServerMsg.Notice, "Кімната вже повна");
    const players = [...this.state.players.values()];
    const name = botName(new Set(players.map((p) => p.name.toLocaleLowerCase("uk"))), Math.random);
    const taken = new Set(players.map((p) => p.avatar));
    const free = AVATARS.map((_, i) => i).filter((i) => !taken.has(i));
    const id = `bot-${randomUUID()}`;
    this.state.players.set(
      id,
      new Player({
        id,
        name,
        avatar: free[Math.floor(Math.random() * free.length)] ?? 0,
        isVip: false,
        connected: true,
        score: 0,
        joinedAt: Date.now(),
        say: "",
        bot: true,
      }),
    );
  }

  private handleStartGame(client: Client<{ userData: UserData }>) {
    if (!this.canControl(client) || this.state.phase !== "lobby") return;
    const game = getGame(this.state.selectedGame);
    if (!game) return client.send(ServerMsg.Notice, "Спочатку оберіть гру");
    const count = this.state.players.size;
    if (!game.available) return client.send(ServerMsg.Notice, `«${game.title}» ще в розробці`);
    if (!canStart(game, count)) {
      return client.send(ServerMsg.Notice, `Для «${game.title}» потрібно ${game.minPlayers}–${game.maxPlayers} гравців`);
    }
    this.launchGame(game.id);
  }

  // ---------- Ігри ----------

  private launchGame(gameId: string) {
    const def = GAME_DEFINITIONS[gameId];
    if (!def) return;
    this.disposeGame();
    this.privateViews.clear();
    for (const p of this.state.players.values()) p.score = 0;

    const room = this;
    const seen = contentStore().seen(gameId);
    const ctx: GameContext<unknown, unknown> = {
      players: () =>
        [...room.state.players.values()]
          .sort((a, b) => a.joinedAt - b.joinedAt)
          .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected, bot: p.bot })),
      setPublic: (view) => {
        room.state.game = JSON.stringify(view);
        room.explain.onPublic(gameId, view as { phase?: string; timer?: { endsAt?: number } | null } | null);
        if ((view as { phase?: string } | null)?.phase === "final") room.recordResult(gameId, view as { awards?: unknown });
      },
      setPrivate: (playerId, view) => {
        const json = JSON.stringify(view);
        if (room.privateViews.get(playerId) === json) return;
        room.privateViews.set(playerId, json);
        room.sendPrivate(playerId);
      },
      addScore: (playerId, points) => {
        const p = room.state.players.get(playerId);
        if (p) p.score += points;
      },
      // Таймери й час — через годинник з паузою (ctx.now — віртуальний час гри)
      schedule: (ms, fn) => room.gameClock.schedule(ms, fn),
      now: () => room.gameClock.now(),
      random: Math.random,
      // Звичайний setInterval: годинник кімнати тікає з частотою патчів (50 мс) — для 60 кадрів/с замало.
      every: (ms, fn) => {
        const id = setInterval(room.gameClock.wrapTick(fn), ms);
        room.gameIntervals.add(id);
        return () => {
          clearInterval(id);
          room.gameIntervals.delete(id);
        };
      },
      stream: (data) => {
        if (room.hostSessionId) room.clients.get(room.hostSessionId)?.send(GameMsg.Frame, data);
      },
      usedContent: seen,
      content: <T,>() => contentStore().gameContent<T>(gameId, room.state.adult, Math.random, (id) => !seen.has(id)),
      get adult() {
        return room.state.adult;
      },
      mode: resolveMode(getGame(gameId), this.state.gameMode),
    };

    this.state.selectedGame = gameId;
    this.state.phase = "playing";
    this.state.paused = false;
    this.state.showEvening = false;
    this.state.run++;
    this.recorded = false;
    const hall = new Hall(ctx);
    this.game = hall.wrap(def.create(hall.ctx));
    this.game.start();
    this.albatross.onGameStart();
    if ([...this.state.players.values()].some((p) => p.bot)) {
      this.bots = new BotDriver(gameId, {
        players: () => [...room.state.players.values()].map((p) => ({ id: p.id, name: p.name, bot: p.bot })),
        pub: () => room.state.game,
        priv: (id) => room.privateViews.get(id),
        act: (id, action) => room.game?.onAction(id, action),
        now: () => room.gameClock.now(),
        random: Math.random,
        adult: room.state.adult,
      });
      const stop = ctx.every(150, () => this.bots?.tick());
      void stop;
    }
  }

  private disposeGame() {
    this.bots = null;
    this.albatross.stop();
    this.game?.dispose();
    this.game = null;
    for (const id of this.gameIntervals) clearInterval(id);
    this.gameIntervals.clear();
    this.gameClock.reset();
    this.explain.reset();
    this.state.paused = false;
  }

  // ---------- Пауза й пропуск ----------

  private setPaused(on: boolean) {
    if (on === this.state.paused) return;
    this.explain.setPaused(on);
    this.state.paused = on;
    if (!on) this.refreshServerNow();
  }

  /** «Пропустити»: перемотати до кінця поточного таймера гри (або до найближчої події) */
  private skip(client?: Client) {
    const now = this.gameClock.now();
    let target: number | null = null;
    try {
      const pub = JSON.parse(this.state.game || "null") as { phase?: string; timer?: { endsAt?: number } | null } | null;
      if (pub?.phase === "final") return client?.send(ServerMsg.Notice, "Це вже фінал");
      // Пояснення (або те, що не встигло прозвучати до паузи) далі не читаємо
      if (this.explain.active || this.state.paused) this.broadcast(ServerMsg.Hush, true);
      this.explain.skipped();
      if (this.game?.hostSkip?.()) return this.refreshServerNow();
      const endsAt = pub?.timer?.endsAt;
      if (typeof endsAt === "number" && endsAt > now) target = endsAt;
    } catch {
      /* стан гри не JSON — просто шукаємо найближчий таймер */
    }
    target ??= this.gameClock.nextDue();
    if (target === null) return client?.send(ServerMsg.Notice, "Тут нема чого пропускати — гра чекає на гравців");
    const wasPaused = this.state.paused;
    if (wasPaused) this.gameClock.resume();
    this.gameClock.skipTo(target + 1);
    if (wasPaused) this.gameClock.pause();
    this.refreshServerNow();
  }

  /** Після паузи чи перемотування клієнти мають переоцінити різницю годинників */
  private refreshServerNow() {
    try {
      const pub = JSON.parse(this.state.game || "null");
      if (pub && typeof pub === "object" && "serverNow" in pub) {
        pub.serverNow = this.gameClock.now();
        this.state.game = JSON.stringify(pub);
      }
    } catch {
      /* не JSON — нічого оновлювати */
    }
  }

  // ---------- Підсумки вечора ----------

  private recordResult(gameId: string, view: { awards?: unknown }) {
    if (this.recorded) return;
    this.recorded = true;
    const players = [...this.state.players.values()];
    const ranking = placesOf(players.map((p) => ({ playerId: p.id, name: p.name, avatar: p.avatar, bot: p.bot || undefined, score: p.score })));
    const awards = Array.isArray(view.awards)
      ? (view.awards as { playerId?: unknown; emoji?: unknown; title?: unknown }[])
          .filter((a) => typeof a?.playerId === "string" && typeof a.title === "string")
          .map((a) => ({ playerId: a.playerId as string, emoji: String(a.emoji ?? "🏅"), title: a.title as string }))
      : [];
    this.eveningGames.push({ gameId, count: players.length, ranking, awards });
    if (this.eveningGames.length > EVENING_MAX_GAMES) this.eveningGames.shift();
    this.state.evening = JSON.stringify(this.eveningGames);
  }

  private refreshAdultAvailable() {
    // Навіть без дорослих наборів у базі є ігри лише для 18+
    this.state.adultAvailable = GAMES.some((g) => g.adultOnly && g.available) || contentStore().hasAdultContent();
    if (!this.state.adultAvailable) this.state.adult = false;
  }

  /** Лобі показує, скільки в обраній грі ще нового; поки нічого не зіграно — мовчить */
  private refreshMemory() {
    const id = this.state.selectedGame;
    const store = contentStore();
    const adult = this.state.adult;
    const items = <T,>() => store.approvedContent<T>(id, adult);
    const stored = () => items().map((c) => c.id);
    const mode = resolveMode(getGame(id), this.state.gameMode);
    const keys = new Set(GAME_DEFINITIONS[id]?.library?.({ mode, adult, stored, items }) ?? []);
    const seen = store.seen(id);
    const view: MemoryView = { fresh: [...keys].filter((k) => !seen.has(k)).length, total: keys.size };
    this.state.memory = view.fresh < view.total ? JSON.stringify(view) : "";
  }

  private stopGame() {
    this.disposeGame();
    this.privateViews.clear();
    this.state.game = "";
    this.state.phase = "lobby";
    this.refreshAdultAvailable();
    this.refreshMemory();
    // Ті, хто так і не повернувся за час гри, звільняють місця.
    for (const p of [...this.state.players.values()]) if (!p.connected) this.scheduleRemoval(p.id);
  }

  private sendPrivate(playerId: string, client?: Client) {
    const json = this.privateViews.get(playerId);
    if (!json) return;
    const target = client ?? this.clients.get(this.sessions.get(playerId) ?? "");
    target?.send(GameMsg.Private, json);
  }

  private handleKick(client: Client<{ userData: UserData }>, playerId: string) {
    if (!this.isHost(client) || this.state.phase !== "lobby") return;
    const sessionId = this.sessions.get(playerId);
    this.removePlayer(playerId);
    if (sessionId) {
      const c = this.clients.get(sessionId);
      c?.send(ServerMsg.Kicked, true);
      c?.leave(CloseCode.CONSENTED);
    }
  }
}

function normalizeName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, NAME_MAX_LENGTH);
}
