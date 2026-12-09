import { useEffect, useMemo, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { QRCodeSVG } from "qrcode.react";
import { AnimatePresence, motion } from "framer-motion";
import { GAMES, GameMsg, MAX_PLAYERS, Msg, ServerMsg, getGame } from "@vechirka/shared";
import { GAME_VIEWS } from "../games";
import { client } from "../lib/colyseus";
import { hostSession } from "../lib/storage";
import { useRoom, useWakeLock } from "../lib/useRoom";
import { sortedPlayers } from "../lib/types";
import { Logo } from "../components/Logo";
import { Avatar } from "../components/Avatar";
import { ConnectionBanner, Toast } from "../components/Banner";
import { GameCard, startBlocker } from "../components/GameCard";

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

export default function Host() {
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const { state, status } = useRoom(room);
  useWakeLock(true);

  useEffect(() => {
    hostRoomPromise ??= openHostRoom();
    hostRoomPromise.then(setRoom).catch(() => {
      hostRoomPromise = null;
      setError("Не вдалося створити кімнату. Перевірте з'єднання і оновіть сторінку.");
    });
  }, []);

  useEffect(() => {
    if (!room) return;
    let timer: ReturnType<typeof setTimeout>;
    const off = room.onMessage(ServerMsg.Notice, (text: string) => {
      setToast(text);
      clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 3000);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [room]);

  const players = useMemo(() => (state ? sortedPlayers(state) : []), [state]);

  if (error) return <Centered>{error}</Centered>;
  if (!state) return <Centered>Створюємо кімнату…</Centered>;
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

  const joinUrl = `${location.origin}/?code=${state.code}`;
  const displayHost = location.host;
  const game = getGame(state.selectedGame);
  const blocker = startBlocker(game, players.length);

  if (state.phase === "playing") {
    const View = GAME_VIEWS[state.selectedGame]?.Host;
    return (
      <div className="flex min-h-full flex-col gap-6 p-8 lg:p-12">
        <ConnectionBanner status={status} />
        <header className="flex items-center justify-between">
          <Logo size="sm" />
          <div className="flex items-center gap-6 text-cream/50">
            <button
              className="btn-ghost text-sm"
              onClick={() => confirm("Зупинити гру і повернутися в лобі?") && room!.send(GameMsg.BackToLobby)}
            >
              ⏹ Зупинити гру
            </button>
            <span>
              {displayHost} · код <b className="text-xl text-cream">{state.code}</b>
            </span>
          </div>
        </header>
        {View ? <View room={room!} state={state} players={players} /> : <Centered>Гру не знайдено</Centered>}
        <Toast text={toast} />
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col gap-6 p-8 lg:p-12">
      <ConnectionBanner status={status} />
      <header className="flex items-center justify-between">
        <Logo size="md" />
        <div className="text-right text-cream/50">
          <div className="text-sm tracking-widest uppercase">Кімната</div>
          <div className="text-3xl font-black text-cream">{state.code}</div>
        </div>
      </header>

      <div className="grid flex-1 gap-8 lg:grid-cols-[minmax(320px,0.8fr)_1.2fr]">
        {/* Як приєднатися */}
        <section className="card flex flex-col items-center justify-center gap-6 text-center">
          <div className="text-2xl font-bold text-cream/80">Заходьте з телефонів</div>
          <div className="rounded-3xl bg-cream p-4">
            <QRCodeSVG value={joinUrl} size={220} bgColor="#FFF8EC" fgColor="#1B1035" level="M" />
          </div>
          <div className="text-xl text-cream/70">
            або відкрийте <span className="font-bold text-cream">{displayHost}</span> і введіть код
          </div>
          <div className="flex gap-3">
            {state.code.split("").map((d, i) => (
              <motion.span
                key={i}
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: i * 0.08 }}
                className="flex h-24 w-20 items-center justify-center rounded-2xl bg-sun text-6xl font-black text-night shadow-[0_6px_0_#d48806]"
              >
                {d}
              </motion.span>
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-8">
          {/* Гравці */}
          <section>
            <h2 className="mb-4 text-xl font-bold text-cream/70">
              Гравці {players.length}/{MAX_PLAYERS}
            </h2>
            <div className="grid grid-cols-4 gap-4">
              <AnimatePresence>
                {Array.from({ length: MAX_PLAYERS }, (_, i) => players[i]).map((p, i) =>
                  p ? (
                    <motion.div
                      key={p.id}
                      layout
                      initial={{ scale: 0.3, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.3, opacity: 0 }}
                      className="group relative flex flex-col items-center gap-2 rounded-3xl bg-night-2/80 p-4"
                    >
                      <Avatar avatar={p.avatar} size={72} vip={p.isVip} offline={!p.connected} />
                      <div className="w-full truncate text-center text-lg font-bold">{p.name}</div>
                      <button
                        className="absolute top-2 right-2 hidden h-8 w-8 rounded-full bg-buoy text-white group-hover:block"
                        title="Вигнати"
                        onClick={() => {
                          if (confirm(`Вигнати ${p.name}?`)) room!.send(Msg.Kick, p.id);
                        }}
                      >
                        ✕
                      </button>
                    </motion.div>
                  ) : (
                    <div
                      key={`empty-${i}`}
                      className="flex min-h-[136px] items-center justify-center rounded-3xl border-2 border-dashed border-night-3 text-cream/25"
                    >
                      {i === players.length ? "Чекаємо…" : ""}
                    </div>
                  ),
                )}
              </AnimatePresence>
            </div>
          </section>

          {/* Вибір гри */}
          <section>
            <h2 className="mb-4 text-xl font-bold text-cream/70">Оберіть гру</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {GAMES.map((g) => (
                <GameCard
                  key={g.id}
                  game={g}
                  selected={state.selectedGame === g.id}
                  onSelect={() => room!.send(Msg.SelectGame, g.id)}
                />
              ))}
            </div>
          </section>

          <div className="mt-auto flex items-center justify-end gap-6">
            {blocker && <span className="text-lg text-cream/60">{blocker}</span>}
            <button className="btn-primary px-10 text-2xl" disabled={!!blocker} onClick={() => room!.send(Msg.StartGame)}>
              Почати гру ▶
            </button>
          </div>
        </div>
      </div>
      <Toast text={toast} />
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center p-8 text-center text-2xl">
      <div className="mb-8">
        <Logo size="lg" />
      </div>
      {children}
    </div>
  );
}
