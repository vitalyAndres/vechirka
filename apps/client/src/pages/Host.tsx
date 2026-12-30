import { AdultRoom } from "../lib/face";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { QRCodeSVG } from "qrcode.react";
import { AnimatePresence, motion } from "framer-motion";
import { AVATARS, GameMsg, MAX_PLAYERS, Msg, ServerMsg, getGame } from "@vechirka/shared";
import { GAME_VIEWS } from "../games";
import { client } from "../lib/colyseus";
import { hostSession } from "../lib/storage";
import { useJoinBase } from "../lib/joinBase";
import { useRoom, useWakeLock } from "../lib/useRoom";
import { sortedPlayers, type PartyView, type PlayerView } from "../lib/types";
import { sfx } from "../lib/sfx";
import { JOIN_LINES, LOBBY_WAITING, pick } from "../lib/quips";
import { Memory } from "../components/Memory";
import { Logo } from "../components/Logo";
import { Avatar } from "../components/Avatar";
import { Backdrop } from "../components/Backdrop";
import { ConnectionBanner, Toast } from "../components/Banner";
import { startBlocker } from "../components/GameCard";
import { useRandomPick } from "../components/GamePicker";
import { Hero, Shelf, useAttract } from "../components/LobbyStage";
import { MuteButton } from "../components/MuteButton";
import { MusicButton } from "../components/MusicButton";
import { useBackgroundMusic, useMusicMood } from "../lib/music";
import { moodOf } from "../lib/moods";
import { SoundUnlockHint, VoiceButton } from "../components/VoiceButton";
import { ReactionLayer } from "../components/Reactions";
import { AlbatrossLayer } from "../components/Albatross";
import { HallTv } from "../components/Hall";
import { setRoster } from "../lib/roast";
import { setSaidNames } from "../lib/voice/names";
import { loadEngines, speak } from "../lib/speech";
import { setVoiceGame } from "../lib/voice/cast";
import { moveLips } from "../lib/voice/lips";
import { Captions } from "../components/Captions";
import { useHostThemeSync, useRoomTheme, useStrict } from "../lib/theme";
import { ThemeButton } from "../components/ThemeButton";
import { ExplainReport } from "../components/Explain";
import { HostGameControls, PauseOverlay } from "../components/PauseLayer";
import { EveningHost, EveningStrip, useEvening } from "../components/Evening";
import { GameBumper, useBumper } from "../components/GameBumper";
import { SplitFlapCode } from "../components/SplitFlap";

/** Одна спроба створення на вкладку (захист від подвійного запуску ефектів у StrictMode). */
let hostRoomPromise: Promise<Room> | null = null;

async function openHostRoom(): Promise<Room> {
  const saved = hostSession.get();
  if (saved) {
    try {
      return await client.joinById(saved.code, { role: "host", hostKey: saved.hostKey });
    } catch {
      hostSession.clear();
    }
  }
  const hostKey = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}-host`;
  const room = await client.create("party", { role: "host", hostKey });
  hostSession.set({ code: room.roomId, hostKey });
  return room;
}

/** Нахил «наліпки» гравця — сталий для кожного місця */
const TILTS = [-3, 2, -1.5, 3, 1.5, -2.5, 2.5, -1];

export default function Host() {
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { state, status } = useRoom(room);
  useWakeLock(true);
  useBackgroundMusic();
  useMusicMood(moodOf(state?.phase === "playing" ? state.selectedGame : null));
  // Кожна гра говорить голосом свого персонажа; ще до того, як гра на екрані скаже перше слово
  setVoiceGame(state?.phase === "playing" ? state.selectedGame : null);
  useRoomTheme(state?.theme);
  useHostThemeSync(room, state?.theme);

  const showToast = (text: string, ms = 3000) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), ms);
  };

  useEffect(() => {
    hostRoomPromise ??= openHostRoom();
    hostRoomPromise.then(setRoom).catch(() => {
      hostRoomPromise = null;
      setError("Не вдалося створити кімнату. Перевірте з'єднання і оновіть сторінку.");
    });
  }, []);

  useEffect(() => {
    if (!room) return;
    const off = room.onMessage(ServerMsg.Notice, (text: string) => showToast(text));
    return () => off();
  }, [room]);

  const players = useMemo(() => (state ? sortedPlayers(state) : []), [state]);
  const evening = useEvening(state);
  const bumperRun = useBumper(state, "tv");
  const displayHost = useJoinBase().replace(/^https?:\/\//, "");

  // Які голоси має сервер гри (Edge, Google, Piper)
  useEffect(() => void loadEngines(), []);
  useEffect(() => moveLips(), []);
  // Ведучому — хто в кімнаті й скільки має балів, щоб підколювати адресно
  useEffect(() => setRoster(players, !!state?.adult), [players, state?.adult]);

  // Хтось виправив вимову свого імені — ведучий одразу пробує нову
  const says = useRef(new Map<string, string>());
  useEffect(() => {
    setSaidNames(players);
    const changed = players.find((p) => (says.current.get(p.id) ?? "") !== (p.say ?? ""));
    says.current = new Map(players.map((p) => [p.id, p.say ?? ""]));
    if (changed && state?.phase === "lobby") speak(`${changed.name}!`);
  }, [players, state?.phase]);

  // Оголошуємо нових гравців у лобі
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!state) return;
    const ids = new Set(players.map((p) => p.id));
    if (known.current && state.phase === "lobby") {
      const fresh = players.find((p) => !known.current!.has(p.id));
      if (fresh) {
        sfx.join();
        showToast(pick(JOIN_LINES).replace("{name}", fresh.name));
      }
    }
    known.current = ids;
  }, [players, state]);

  if (error) return <Centered>{error}</Centered>;
  if (!state || !room) return <Centered>Надуваємо кульки… 🎈</Centered>;
  if (status === "closed") {
    return (
      <Centered>
        <p>Кімнату закрито.</p>
        <button
          className="btn-primary mt-6"
          onClick={() => {
            hostSession.clear();
            location.reload();
          }}
        >
          Створити нову
        </button>
      </Centered>
    );
  }

  const game = getGame(state.selectedGame);

  if (state.phase === "playing") {
    const View = GAME_VIEWS[state.selectedGame]?.Host;
    return (
      <AdultRoom.Provider value={!!state.adult}>
        <div className="flex min-h-full flex-col gap-4 p-6 lg:px-12 lg:py-8">
          <Backdrop dense />
          <ReactionLayer room={room} players={players} />
          <AlbatrossLayer room={room} mode="tv" />
          <ConnectionBanner status={status} />
          <header className="tv-bar flex items-center justify-between">
            <Logo size="sm" />
            <div className="tv-tools flex items-center gap-2 min-[1500px]:gap-3">
              <HostGameControls room={room} paused={!!state.paused} />
              <ExplainReport room={room} state={state} />
              <SoundUnlockHint />
              <ThemeButton room={room} compact />
              <MusicButton />
              <VoiceButton />
              <MuteButton />
              <div className="tv-code sticker-sm bg-night-2 px-3 py-1.5 text-sm whitespace-nowrap text-cream/70 min-[1500px]:px-4 min-[1500px]:text-base">
                <span data-testid="join-host">{displayHost}</span> · код <b className="font-display text-xl text-sun">{state.code}</b>
              </div>
            </div>
          </header>
          <div className="vt-screen flex min-h-0 flex-1 flex-col">
            {View ? <View room={room} state={state} players={players} /> : <Centered>Гру не знайдено</Centered>}
          </div>
          <HallTv state={state} players={players} />
          <PauseOverlay room={room} paused={!!state.paused} mode="tv" canControl />
          <GameBumper run={bumperRun} state={state} players={players} mode="tv" />
          <Captions />
          <Toast text={toast} />
        </div>
      </AdultRoom.Provider>
    );
  }

  return (
    <AdultRoom.Provider value={!!state.adult}>
      <Lobby>
        <Backdrop dense />
        <ReactionLayer room={room} players={players} />
        <ConnectionBanner status={status} />
        <header className="flex items-center justify-between gap-4">
          <Logo size="sm" />
          <div className="flex items-center gap-3">
            <SoundUnlockHint />
            <ThemeButton room={room} />
            <MusicButton />
            <VoiceButton />
            <MuteButton />
          </div>
        </header>

        <div className="vt-screen flex min-h-0 flex-1 flex-col gap-[1.6vh]">
          <div className="grid min-h-0 flex-1 gap-5 lg:grid-cols-[clamp(250px,19vw,350px)_minmax(0,1fr)]">
            <JoinPanel code={state.code} />
            <LobbyGames room={room} state={state} count={players.length} />
          </div>
          <PartyDock
            players={players}
            evening={evening}
            room={room}
            onKick={(p) => (p.bot || confirm(`Прибрати ${p.name} з кімнати?`)) && room.send(Msg.Kick, p.id)}
            onAddBot={() => room.send(Msg.AddBot)}
          />
        </div>
        <AnimatePresence>{state.showEvening && evening && <EveningHost key="evening" summary={evening} room={room} />}</AnimatePresence>
        <Captions />
        <Toast text={toast} place="top" />
      </Lobby>
    </AdultRoom.Provider>
  );
}

/** Лобі займає рівно один екран: на ТВ нічого не треба гортати. На вузькому вікні — звичайна сторінка */
function Lobby({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-full flex-col gap-[1.6vh] p-5 lg:h-dvh lg:min-h-[640px] lg:overflow-hidden lg:px-[2.4vw] lg:py-[2vh]">{children}</div>;
}

/** Афіша й полиця: спільний «Навмання» і показ ігор, поки нічого не обрано */
function LobbyGames({ room, state, count }: { room: Room; state: PartyView; count: number }) {
  const select = (id: string) => room.send(Msg.SelectGame, id);
  const random = useRandomPick(count, select);
  const picked = getGame(state.selectedGame);
  const teaser = useAttract(!picked && !random.spinning, count);
  const flashed = random.flash ? getGame(random.flash) : undefined;
  const game = flashed ?? picked ?? teaser;
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-[1.4vh] [&>section:first-child]:flex-1">
      <Hero
        game={game}
        status={flashed && flashed.id !== picked?.id ? "spin" : picked ? "picked" : "idle"}
        count={count}
        adult={state.adult}
        mode={state.gameMode}
        blocker={startBlocker(game, count)}
        onMode={(id) => room.send(Msg.SetMode, id)}
        onStart={() => room.send(Msg.StartGame)}
        onPick={() => select(game.id)}
        memory={state.memory ? <Memory room={room} state={state} size="tv" /> : null}
      />
      <Shelf
        selected={state.selectedGame}
        count={count}
        onSelect={select}
        random={random}
        extra={state.adultAvailable && <AdultSwitch on={state.adult} onChange={(v) => room.send(Msg.SetAdult, v)} />}
      />
    </div>
  );
}

function JoinPanel({ code }: { code: string }) {
  const base = useJoinBase();
  const host = base.replace(/^https?:\/\//, "");
  const joinUrl = `${base}/?code=${code}`;
  return (
    <section className="card relative flex min-h-0 flex-col items-center justify-evenly gap-[1.4vh] bg-night-2/90 p-[1.2vw] text-center">
      <div className="font-display text-[clamp(1.2rem,1.7vw,2rem)] leading-tight font-black">
        Заходьте <span className="text-sun">з телефонів</span>
      </div>
      <div className="relative -rotate-2">
        <div className="sticker bg-cream p-[0.8vw]">
          <QRCodeSVG value={joinUrl} size={400} bgColor="#FFFFFF" fgColor="#0D0720" level="M" className="h-auto w-[clamp(140px,min(13.5vw,30vh),280px)]" />
        </div>
        <span className="deco sticker-sm absolute -top-4 -right-5 rotate-12 bg-buoy px-3 py-1 font-display text-sm font-black text-white">Скануй!</span>
      </div>
      <div className="text-[clamp(0.9rem,1.1vw,1.25rem)] leading-snug text-cream/70">
        або відкрийте
        <br />
        <span className="font-bold break-all text-cream underline decoration-sun decoration-wavy underline-offset-4">{host}</span>
        <br />і введіть код
      </div>
      <SplitFlapCode code={code} className="flap-lobby" />
    </section>
  );
}

/** Напис про настрій — теплішає з кожним гравцем */
const MOODS = [
  { at: 0, text: "Тиша…", emoji: "🦗" },
  { at: 2, text: "Розігріваємось", emoji: "🔥" },
  { at: 4, text: "Вже весело", emoji: "🎉" },
  { at: 6, text: "Гуляємо!", emoji: "🪩" },
  { at: MAX_PLAYERS, text: "Повний угар", emoji: "🚀" },
];

/**
 * Хто вже був у лобі на цьому екрані: новачків зустрічаємо ефектно (падіння й хвилі кольору),
 * а тих, хто просто повернувся після гри чи перезавантаження сторінки, — звичайною появою.
 */
const seenPlayers = new Set<string>();
let seenPrimed = false;

/** Нижня смуга: хто вже тут, вільні місця, бот і табло вечора */
function PartyDock({ players, evening, room, onKick, onAddBot }: { players: PlayerView[]; evening: ReturnType<typeof useEvening>; room: Room; onKick: (p: PlayerView) => void; onAddBot: () => void }) {
  const strict = useStrict();
  if (!seenPrimed) {
    for (const p of players) seenPlayers.add(p.id);
    seenPrimed = true;
  }
  const mood = [...MOODS].reverse().find((m) => players.length >= m.at)!;
  return (
    <section className="card relative flex items-center gap-[1.6vw] overflow-visible bg-night-2/90 px-5 py-[1.3vh]">
      <div className="w-[clamp(150px,13vw,230px)] shrink-0">
        <h2 className="font-display text-2xl leading-none font-black">
          Гравці <span className="text-sun">{players.length}</span>
          <span className="text-cream/40">/{MAX_PLAYERS}</span>
        </h2>
        <div className="mt-1.5 text-sm leading-tight font-bold text-cream/60">
          {players.length < 2 ? (
            <WaitingLine />
          ) : (
            <>
              {mood.text} <span className="deco">{mood.emoji}</span>
            </>
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-[0.9vw]">
        <AnimatePresence mode="popLayout">
          {players.map((p, i) => (
            <DockPlayer key={p.id} p={p} tilt={strict ? 0 : TILTS[i]} onKick={() => onKick(p)} />
          ))}
        </AnimatePresence>
        {players.length < MAX_PLAYERS && (
          <button
            type="button"
            onClick={onAddBot}
            data-testid="add-bot"
            className="flex h-[4.6rem] min-w-24 flex-col items-center justify-center rounded-2xl border-[3px] border-dashed border-cream/25 px-3 text-cream/60 transition hover:border-mint hover:text-mint"
          >
            <span className="text-2xl leading-none font-black">+</span>
            <span className="text-xs font-black whitespace-nowrap">Додати бота</span>
          </button>
        )}
        {Array.from({ length: Math.max(0, MAX_PLAYERS - 1 - players.length) }, (_, i) => (
          <span key={i} aria-hidden className="hidden h-11 w-11 shrink-0 rounded-full border-[3px] border-dashed border-cream/15 xl:block" />
        ))}
      </div>
      {evening && <EveningStrip summary={evening} room={room} dock />}
    </section>
  );
}

function DockPlayer({ p, tilt, onKick, ref }: { p: PlayerView; tilt: number; onKick: () => void; ref?: React.Ref<HTMLDivElement> }) {
  const strict = useStrict();
  const [fresh] = useState(() => {
    const isNew = seenPrimed && !seenPlayers.has(p.id);
    seenPlayers.add(p.id);
    return isNew;
  });
  const color = AVATARS[p.avatar]?.color ?? "var(--color-sun)";
  return (
    <motion.div
      ref={ref}
      layout
      initial={fresh ? (strict ? { y: -16, opacity: 0 } : { y: -260, scale: 1.5, rotate: -28, opacity: 0 }) : { scale: 0 }}
      animate={{ y: 0, scale: 1, rotate: tilt, opacity: 1 }}
      exit={{ scale: 0, rotate: 30, opacity: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 15 }}
      className="group relative flex w-[clamp(84px,7.4vw,128px)] min-w-0 flex-col items-center gap-1"
    >
      {fresh &&
        [0, 1].map((k) => (
          <motion.span
            key={k}
            aria-hidden
            className="pointer-events-none absolute top-0 h-14 w-14 rounded-full border-[4px]"
            style={{ borderColor: color }}
            initial={{ scale: 1, opacity: 0 }}
            animate={{ scale: [1, 2.6], opacity: [0.95, 0] }}
            transition={{ duration: 1.1, ease: "easeOut", delay: 0.32 + k * 0.28 }}
          />
        ))}
      <Avatar avatar={p.avatar} size={54} vip={p.isVip} offline={!p.connected} bob seed={p.joinedAt} />
      <div className="font-display w-full truncate text-center text-sm leading-tight font-black">{p.name}</div>
      {p.bot && (
        <span className="absolute top-8 right-1 rounded-full border-2 border-ink bg-mint px-1 text-xs" title="Бот">
          🤖
        </span>
      )}
      <button
        className="sticker-sm absolute -top-2 right-0 z-10 hidden h-8 w-8 items-center justify-center bg-buoy font-black text-white group-hover:flex"
        title="Прибрати з кімнати"
        aria-label={`Прибрати з кімнати: ${p.name}`}
        onClick={onKick}
      >
        ✕
      </button>
    </motion.div>
  );
}

function WaitingLine() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => x + 1), 4000);
    return () => clearInterval(t);
  }, []);
  return <span className="line-clamp-2">{pick(LOBBY_WAITING, i)}</span>;
}

function AdultSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      title="Додає в гру набори, позначені 18+"
      className={`sticker-sm flex items-center gap-2 px-3 py-1.5 font-black transition ${on ? "bg-buoy text-white" : "bg-night-2 text-cream/70 hover:bg-night-3"}`}
    >
      🔞 18+ {on ? "увімкнено" : "вимкнено"}
    </button>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center p-8 text-center text-2xl font-bold">
      <Backdrop dense />
      <div className="mb-8">
        <Logo size="lg" />
      </div>
      {children}
    </div>
  );
}
