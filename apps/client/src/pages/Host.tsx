import { useEffect, useMemo, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { QRCodeSVG } from "qrcode.react";
import { AnimatePresence, motion } from "framer-motion";
import { GAMES, GameMsg, MAX_PLAYERS, Msg, ServerMsg, getGame } from "@vechirka/shared";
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
import { GameCard, startBlocker } from "../components/GameCard";
import { MuteButton } from "../components/MuteButton";
import { MusicButton } from "../components/MusicButton";
import { useBackgroundMusic } from "../lib/music";
import { SoundUnlockHint, VoiceButton } from "../components/VoiceButton";
import { ReactionLayer } from "../components/Reactions";
import { AlbatrossLayer } from "../components/Albatross";
import { setRoster } from "../lib/roast";
import { loadEngines } from "../lib/speech";
import { useHostThemeSync, useRoomTheme } from "../lib/theme";
import { ThemeButton } from "../components/ThemeButton";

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
        {View ? <View room={room} state={state} players={players} /> : <Centered>Гру не знайдено</Centered>}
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

      <div className="grid flex-1 gap-10 lg:grid-cols-[minmax(340px,0.75fr)_1.25fr]">
        <JoinPanel code={state.code} />

        <div className="flex flex-col gap-8">
          <section>
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="font-display text-2xl font-black">
                Гравці <span className="text-sun">{players.length}</span>
                <span className="text-cream/40">/{MAX_PLAYERS}</span>
              </h2>
              <WaitingLine count={players.length} />
            </div>
            <div className="grid grid-cols-4 gap-4">
              <AnimatePresence>
                {Array.from({ length: MAX_PLAYERS }, (_, i) => players[i]).map((p, i) =>
                  p ? (
                    <PlayerSticker key={p.id} p={p} tilt={TILTS[i]} onKick={() => confirm(`Прибрати ${p.name} з кімнати?`) && room.send(Msg.Kick, p.id)} />
                  ) : (
                    <div
                      key={`empty-${i}`}
                      className="flex min-h-[150px] flex-col items-center justify-center gap-1 rounded-3xl border-[3px] border-dashed border-cream/15 text-cream/25"
                    >
                      {i === players.length ? (
                        <>
                          <span className="animate-bob text-4xl">❔</span>
                          <span className="text-sm font-bold">Чекаємо…</span>
                        </>
                      ) : (
                        <span className="text-3xl">·</span>
                      )}
                    </div>
                  ),
                )}
              </AnimatePresence>
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="font-display text-2xl font-black">Що граємо?</h2>
              {state.adultAvailable && <AdultSwitch on={state.adult} onChange={(v) => room.send(Msg.SetAdult, v)} />}
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              {GAMES.map((g, i) => (
                <GameCard
                  key={g.id}
                  game={g}
                  tilt={i % 2 ? 1 : -1}
                  selected={state.selectedGame === g.id}
                  onSelect={() => room.send(Msg.SelectGame, g.id)}
                />
              ))}
            </div>
          </section>

          <StartRow blocker={startBlocker(game, players.length)} onStart={() => room.send(Msg.StartGame)} />
        </div>
      </div>
      <TipsTicker />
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
        Заходьте <span className="text-sun">з телефонів</span> 📱
      </div>
      <div className="relative -rotate-2">
        <div className="sticker bg-cream p-4">
          <QRCodeSVG value={joinUrl} size={210} bgColor="#FFF8EC" fgColor="#0D0720" level="M" />
        </div>
        <span className="sticker-sm absolute -top-4 -right-6 rotate-12 bg-buoy px-3 py-1 font-display text-sm font-black text-white">
          Скануй!
        </span>
      </div>
      <div className="text-xl text-cream/70">
        або відкрийте <span className="font-bold text-cream underline decoration-sun decoration-wavy underline-offset-4">{host}</span>
        <br />і введіть код:
      </div>
      <div className="flex gap-3">
        {code.split("").map((d, i) => (
          <motion.span
            key={i}
            initial={{ y: -30, opacity: 0, rotate: -20 }}
            animate={{ y: [0, -10, 0], opacity: 1, rotate: [-4, 4, -4][i % 3] }}
            transition={{
              y: { repeat: Infinity, duration: 2.2, delay: i * 0.18, ease: "easeInOut" },
              opacity: { delay: i * 0.1 },
              rotate: { delay: i * 0.1 },
            }}
            className="sticker font-display flex h-24 w-20 items-center justify-center bg-sun text-6xl font-black text-ink"
          >
            {d}
          </motion.span>
        ))}
      </div>
    </section>
  );
}

function PlayerSticker({ p, tilt, onKick }: { p: PlayerView; tilt: number; onKick: () => void }) {
  return (
    <motion.div
      layout
      initial={{ scale: 0, rotate: -30 }}
      animate={{ scale: 1, rotate: tilt }}
      exit={{ scale: 0, rotate: 30, opacity: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 14 }}
      className="sticker group relative flex min-h-[150px] flex-col items-center justify-center gap-2 bg-night-2 p-3"
    >
      <Avatar avatar={p.avatar} size={76} vip={p.isVip} offline={!p.connected} bob seed={p.joinedAt} />
      <div className="font-display w-full truncate text-center text-lg font-black">{p.name}</div>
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

function StartRow({ blocker, onStart }: { blocker: string | null; onStart: () => void }) {
  return (
    <div className="mt-auto flex items-center justify-end gap-6">
      {blocker && <span className="text-lg font-bold text-cream/60">{blocker}</span>}
      <motion.button
        className="btn-primary font-display px-10 py-5 text-2xl"
        disabled={!!blocker}
        onClick={onStart}
        animate={blocker ? {} : { scale: [1, 1.05, 1] }}
        transition={{ repeat: Infinity, duration: 1.6 }}
      >
        Почати гру ▶
      </motion.button>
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
