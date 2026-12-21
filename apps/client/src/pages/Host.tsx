import { useEffect, useMemo, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { QRCodeSVG } from "qrcode.react";
import { AnimatePresence, motion } from "framer-motion";
import { AVATARS, GAME_CATEGORIES, GameMsg, MAX_PLAYERS, Msg, ServerMsg, getGame, type GameInfo } from "@vechirka/shared";
import { GAME_VIEWS } from "../games";
import { client } from "../lib/colyseus";
import { hostSession } from "../lib/storage";
import { useJoinBase } from "../lib/joinBase";
import { useRoom, useWakeLock } from "../lib/useRoom";
import { sortedPlayers, type PlayerView } from "../lib/types";
import { sfx } from "../lib/sfx";
import { JOIN_LINES, LOBBY_WAITING, TIPS, pick } from "../lib/quips";
import { Logo } from "../components/Logo";
import { Avatar } from "../components/Avatar";
import { Backdrop } from "../components/Backdrop";
import { ConnectionBanner, Toast } from "../components/Banner";
import { startBlocker } from "../components/GameCard";
import { GameCatalog, ModePicker, gameColor } from "../components/GamePicker";
import { MuteButton } from "../components/MuteButton";
import { MusicButton } from "../components/MusicButton";
import { useBackgroundMusic } from "../lib/music";
import { SoundUnlockHint, VoiceButton } from "../components/VoiceButton";
import { ReactionLayer } from "../components/Reactions";
import { AlbatrossLayer } from "../components/Albatross";
import { setRoster } from "../lib/roast";
import { loadEngines } from "../lib/speech";
import { useHostThemeSync, useRoomTheme, useStrict } from "../lib/theme";
import { ThemeButton } from "../components/ThemeButton";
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
  // Ведучому — хто в кімнаті й скільки має балів, щоб підколювати адресно
  useEffect(() => setRoster(players, !!state?.adult), [players, state?.adult]);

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
      <div className="flex min-h-full flex-col gap-4 p-6 lg:px-12 lg:py-8">
        <Backdrop dense />
        <ReactionLayer room={room} players={players} />
        <AlbatrossLayer room={room} mode="tv" />
        <ConnectionBanner status={status} />
        <header className="flex items-center justify-between">
          <Logo size="sm" />
          <div className="flex items-center gap-3">
            <HostGameControls room={room} paused={!!state.paused} />
            <button
              className="btn-ghost text-sm"
              onClick={() => confirm("Зупинити гру і повернутися в лобі?") && room.send(GameMsg.BackToLobby)}
            >
              ⏹ Зупинити
            </button>
            <SoundUnlockHint />
            <ThemeButton room={room} compact />
            <MusicButton />
            <VoiceButton />
            <MuteButton />
            <div className="sticker-sm bg-night-2 px-4 py-1.5 text-cream/70">
              {displayHost} · код <b className="font-display text-xl text-sun">{state.code}</b>
            </div>
          </div>
        </header>
        <div className="vt-screen flex min-h-0 flex-1 flex-col">
          {View ? <View room={room} state={state} players={players} /> : <Centered>Гру не знайдено</Centered>}
        </div>
        <PauseOverlay room={room} paused={!!state.paused} mode="tv" canControl />
        <GameBumper run={bumperRun} state={state} players={players} mode="tv" />
        <Toast text={toast} />
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col gap-6 p-6 lg:px-12 lg:py-8">
      <Backdrop dense />
      <ReactionLayer room={room} players={players} />
      <ConnectionBanner status={status} />
      <header className="flex items-center justify-between">
        <Logo size="md" />
        <div className="flex items-center gap-3">
          <SoundUnlockHint />
          <ThemeButton room={room} />
          <MusicButton />
          <VoiceButton />
          <MuteButton />
        </div>
      </header>

      <div className="vt-screen grid flex-1 gap-8 lg:grid-cols-[minmax(320px,380px)_1fr]">
        <JoinPanel code={state.code} />

        <div className="flex min-w-0 flex-col gap-6">
          <PartyRow
            players={players}
            onKick={(p) => (p.bot || confirm(`Прибрати ${p.name} з кімнати?`)) && room.send(Msg.Kick, p.id)}
            onAddBot={() => room.send(Msg.AddBot)}
          />
          {evening && <EveningStrip summary={evening} room={room} />}

          <section className="flex flex-col gap-4">
            <h2 className="font-display text-3xl font-black">
              Що граємо? <span className="deco inline-block animate-wiggle">🎲</span>
            </h2>
            <GameCatalog
              selected={state.selectedGame}
              count={players.length}
              onSelect={(id) => room.send(Msg.SelectGame, id)}
              extra={state.adultAvailable && <AdultSwitch on={state.adult} onChange={(v) => room.send(Msg.SetAdult, v)} />}
            />
          </section>

          <SelectedBill
            game={game}
            count={players.length}
            adult={state.adult}
            mode={state.gameMode}
            onMode={(id) => room.send(Msg.SetMode, id)}
            blocker={startBlocker(game, players.length)}
            onStart={() => room.send(Msg.StartGame)}
          />
        </div>
      </div>
      <TipsTicker />
      <AnimatePresence>{state.showEvening && evening && <EveningHost key="evening" summary={evening} room={room} />}</AnimatePresence>
      <Toast text={toast} />
    </div>
  );
}

function JoinPanel({ code }: { code: string }) {
  const base = useJoinBase();
  const host = base.replace(/^https?:\/\//, "");
  const joinUrl = `${base}/?code=${code}`;
  // На великому екрані панель «приклеєна»: QR і код видно, навіть коли список ігор прокручено
  return (
    <section className="card relative flex flex-col items-center justify-center gap-6 bg-night-2/90 text-center lg:sticky lg:top-6 lg:h-[calc(100dvh-8rem)] lg:self-start lg:overflow-y-auto">
      <div className="font-display text-3xl font-black">
        Заходьте <span className="text-sun">з телефонів</span> <span className="deco">📱</span>
      </div>
      <div className="relative -rotate-2">
        <div className="sticker bg-cream p-4">
          <QRCodeSVG value={joinUrl} size={210} bgColor="#FFF8EC" fgColor="#0D0720" level="M" />
        </div>
        <span className="deco sticker-sm absolute -top-4 -right-6 rotate-12 bg-buoy px-3 py-1 font-display text-sm font-black text-white">
          Скануй!
        </span>
      </div>
      <div className="text-xl text-cream/70">
        або відкрийте <span className="font-bold text-cream underline decoration-sun decoration-wavy underline-offset-4">{host}</span>
        <br />і введіть код:
      </div>
      <SplitFlapCode code={code} />
    </section>
  );
}

/** Настрій вечірки — росте з кожним гравцем */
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

function PartyRow({ players, onKick, onAddBot }: { players: PlayerView[]; onKick: (p: PlayerView) => void; onAddBot: () => void }) {
  const strict = useStrict();
  if (!seenPrimed) {
    for (const p of players) seenPlayers.add(p.id);
    seenPrimed = true;
  }
  const mood = [...MOODS].reverse().find((m) => players.length >= m.at)!;
  const fill = players.length / MAX_PLAYERS;
  return (
    <section className="card flex flex-col gap-3 bg-night-2/90 p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="font-display text-2xl font-black">
          Гравці <span className="text-sun">{players.length}</span>
          <span className="text-cream/40">/{MAX_PLAYERS}</span>
        </h2>
        <WaitingLine count={players.length} />
        {players.length < MAX_PLAYERS && (
          <button type="button" className="sticker-sm bg-night-3 px-3 py-1 text-sm font-black hover:bg-mint hover:text-ink" onClick={onAddBot} data-testid="add-bot">
            🤖 Додати бота
          </button>
        )}
        <div className="flex min-w-[240px] flex-1 items-center gap-3" title="Настрій вечірки">
          <div className="relative h-5 flex-1 overflow-hidden rounded-full border-[3px] border-ink bg-night-3">
            <motion.div
              className="mood-fill absolute inset-y-0 left-0 rounded-full"
              style={{ background: "linear-gradient(90deg, var(--color-mint), var(--color-sun), var(--color-pink))" }}
              animate={{ width: `${Math.max(6, fill * 100)}%` }}
              transition={{ type: "spring", stiffness: 120, damping: 16 }}
            />
          </div>
          <AnimatePresence mode="wait">
            <motion.span key={mood.text} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="font-black whitespace-nowrap">
              {mood.text} <span className="deco">{mood.emoji}</span>
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
      <div className="grid grid-cols-8 gap-3">
        <AnimatePresence>
          {Array.from({ length: MAX_PLAYERS }, (_, i) => players[i]).map((p, i) =>
            p ? (
              <PlayerSticker key={p.id} p={p} tilt={strict ? 0 : TILTS[i]} onKick={() => onKick(p)} />
            ) : (
              <div key={`empty-${i}`} className="flex min-h-[112px] flex-col items-center justify-center gap-1 rounded-3xl border-[3px] border-dashed border-cream/15 text-cream/25">
                {i === players.length ? (
                  <>
                    <span className="animate-bob text-3xl">❔</span>
                    <span className="text-xs font-bold">Чекаємо…</span>
                  </>
                ) : i === players.length + 1 ? (
                  <button type="button" className="flex flex-col items-center gap-1 text-cream/35 hover:text-mint" onClick={onAddBot} title="Додати бота">
                    <span className="text-2xl">🤖</span>
                    <span className="text-xs font-bold">+ бот</span>
                  </button>
                ) : (
                  <span className="text-2xl">·</span>
                )}
              </div>
            ),
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

function PlayerSticker({ p, tilt, onKick }: { p: PlayerView; tilt: number; onKick: () => void }) {
  const strict = useStrict();
  const [fresh] = useState(() => {
    const isNew = seenPrimed && !seenPlayers.has(p.id);
    seenPlayers.add(p.id);
    return isNew;
  });
  const color = AVATARS[p.avatar]?.color ?? "var(--color-sun)";
  return (
    <motion.div
      layout
      initial={fresh ? (strict ? { y: -16, opacity: 0 } : { y: -150, scale: 0.75, rotate: -28, opacity: 0 }) : { scale: 0, rotate: -30 }}
      animate={{ y: 0, scale: 1, rotate: tilt, opacity: 1 }}
      exit={{ scale: 0, rotate: 30, opacity: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 14 }}
      className="sticker group relative flex min-h-[112px] flex-col items-center justify-center gap-1 bg-night-3 p-2"
    >
      {fresh &&
        [0, 1].map((k) => (
          <motion.span
            key={k}
            aria-hidden
            className="pointer-events-none absolute -inset-[3px] rounded-[inherit] border-[3px]"
            style={{ borderColor: color }}
            initial={{ scale: 1, opacity: 0 }}
            animate={{ scale: [1, 1.55], opacity: [0.95, 0] }}
            transition={{ duration: 1.1, ease: "easeOut", delay: 0.32 + k * 0.28 }}
          />
        ))}
      <Avatar avatar={p.avatar} size={56} vip={p.isVip} offline={!p.connected} bob seed={p.joinedAt} />
      <div className="font-display w-full truncate text-center text-sm font-black">{p.name}</div>
      {p.bot && (
        <span className="absolute -top-2 -left-2 rounded-full border-2 border-ink bg-mint px-1.5 text-sm" title="Бот">
          🤖
        </span>
      )}
      {p.isVip && <span className="absolute -bottom-3 rounded-full border-2 border-ink bg-sun px-2 text-xs font-black text-ink">VIP</span>}
      <button
        className="sticker-sm absolute -top-3 -right-3 hidden h-8 w-8 items-center justify-center bg-buoy font-black text-white group-hover:flex"
        title="Прибрати з кімнати"
        onClick={onKick}
      >
        ✕
      </button>
    </motion.div>
  );
}

function WaitingLine({ count }: { count: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => x + 1), 4000);
    return () => clearInterval(t);
  }, []);
  if (count >= MAX_PLAYERS) return <span className="font-bold text-mint">Повний склад! 🎉</span>;
  return (
    <AnimatePresence mode="wait">
      <motion.span
        key={i}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        className="text-cream/50"
      >
        {pick(LOBBY_WAITING, i)}
      </motion.span>
    </AnimatePresence>
  );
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

/** Афіша обраної гри: опис, склад і кнопка старту — завжди перед очима внизу */
function SelectedBill({
  game,
  count,
  adult,
  mode,
  onMode,
  blocker,
  onStart,
}: {
  game: GameInfo | undefined;
  count: number;
  adult: boolean;
  mode: string | undefined;
  onMode: (id: string) => void;
  blocker: string | null;
  onStart: () => void;
}) {
  const strict = useStrict();
  if (!game) return null;
  const cat = GAME_CATEGORIES.find((c) => c.id === game.category);
  const color = gameColor(game);
  return (
    <div className="sticky bottom-4 z-20 mt-auto">
      {/* popLayout: нова гра з'являється одразу, стара відлітає паралельно — кнопка «Почати» не зникає */}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={game.id}
          initial={{ y: 40, opacity: 0, rotate: -1 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          exit={{ y: -20, opacity: 0, transition: { duration: 0.18 } }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
          className="sticker relative flex items-center gap-5 overflow-hidden bg-night-2 p-4 pr-5"
          data-testid="selected-bill"
        >
          <div className="pointer-events-none absolute inset-0 opacity-25" style={{ background: `radial-gradient(circle at 8% 50%, ${color}, transparent 55%)` }} />
          <motion.span
            animate={strict ? {} : { rotate: [-6, 6, -6], y: [0, -4, 0] }}
            transition={{ repeat: Infinity, duration: 2.4 }}
            className="relative grid h-24 w-24 shrink-0 place-items-center rounded-3xl border-[3px] border-ink text-6xl"
            style={{ background: color }}
          >
            {game.emoji}
          </motion.span>
          <div className="relative min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-black">
              {cat && (
                <span className="rounded-full border-2 border-ink px-2 py-0.5 text-ink" style={{ background: color }}>
                  {cat.emoji} {cat.title}
                </span>
              )}
              <span className="rounded-full bg-black/25 px-2 py-0.5">
                👥 {game.minPlayers}–{game.maxPlayers}
              </span>
              <span className="rounded-full bg-black/25 px-2 py-0.5">⏱ ~{game.minutes} хв</span>
              {adult && <span className="rounded-full bg-buoy px-2 py-0.5 text-white">🔞 18+</span>}
            </div>
            <div className="font-display mt-1 text-3xl leading-tight font-black">{game.title}</div>
            <p className="line-clamp-2 text-base leading-snug text-cream/75">{game.description}</p>
            {game.modes && game.modes.length > 1 && (
              <div className="mt-2">
                <ModePicker game={game} mode={mode} onPick={onMode} />
              </div>
            )}
          </div>
          <div className="relative flex shrink-0 flex-col items-end gap-2">
            {blocker ? (
              <span className="max-w-[220px] text-right text-sm font-bold text-cream/70">{blocker}</span>
            ) : (
              <span className="text-sm font-bold text-mint">{count} в зборі — можна починати!</span>
            )}
            <motion.button
              className="btn-primary font-display px-8 py-4 text-2xl"
              disabled={!!blocker}
              onClick={onStart}
              animate={blocker ? {} : { scale: [1, 1.05, 1] }}
              transition={{ repeat: Infinity, duration: 1.6 }}
            >
              Почати гру ▶
            </motion.button>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function TipsTicker() {
  const text = TIPS.join("     ✦     ");
  return (
    <div className="sticker-sm -mx-1 overflow-hidden bg-sun py-2 font-bold whitespace-nowrap text-ink">
      <motion.div
        className="inline-block"
        animate={{ x: ["0%", "-50%"] }}
        transition={{ repeat: Infinity, duration: 45, ease: "linear" }}
      >
        {text}     ✦     {text}     ✦     
      </motion.div>
    </div>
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
