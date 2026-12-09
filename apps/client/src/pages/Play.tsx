import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Room } from "@colyseus/sdk";
import { motion } from "framer-motion";
import { AVATARS, GAMES, Msg, ServerMsg, getGame } from "@vechirka/shared";
import { client, joinErrorText } from "../lib/colyseus";
import { getPlayerId, playerSession } from "../lib/storage";
import { takePendingRoom } from "../lib/session";
import { useRoom, useWakeLock } from "../lib/useRoom";
import { sortedPlayers } from "../lib/types";
import { Avatar } from "../components/Avatar";
import { ConnectionBanner, Toast } from "../components/Banner";
import { GameCard, startBlocker } from "../components/GameCard";
import { Buoy } from "../components/Logo";
import { GAME_VIEWS } from "../games";
import { useGamePrivate } from "../lib/useGame";

/** Одна спроба перепідключення на завантаження сторінки (StrictMode викликає ефекти двічі). */
let rejoinPromise: Promise<Room> | null = null;

export default function Play() {
  const navigate = useNavigate();
  const [room, setRoom] = useState<Room | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showAvatars, setShowAvatars] = useState(false);
  const leavingRef = useRef(false);
  const { state, status } = useRoom(room);
  const priv = useGamePrivate<unknown>(room);
  useWakeLock(true);
  const playerId = getPlayerId();

  // Підключення: або кімната з головної сторінки, або повернення за збереженою сесією.
  useEffect(() => {
    const pending = takePendingRoom();
    if (pending) {
      rejoinPromise = Promise.resolve(pending);
    } else if (!rejoinPromise) {
      const saved = playerSession.get();
      if (!saved) {
        navigate("/", { replace: true });
        return;
      }
      rejoinPromise = client.joinById(saved.code, { role: "player", name: saved.name, playerId });
    }
    rejoinPromise.then(setRoom).catch((err) => {
      rejoinPromise = null;
      playerSession.clear();
      navigate("/", { replace: true, state: { error: joinErrorText(err) } });
    });
  }, [navigate, playerId]);

  useEffect(() => {
    if (!room) return;
    let timer: ReturnType<typeof setTimeout>;
    const offNotice = room.onMessage(ServerMsg.Notice, (text: string) => {
      setToast(text);
      clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 3000);
    });
    const offKick = room.onMessage(ServerMsg.Kicked, () => {
      leavingRef.current = true;
      rejoinPromise = null;
      playerSession.clear();
      navigate("/", { replace: true, state: { error: "Ведучий прибрав вас з кімнати" } });
    });
    return () => {
      offNotice();
      offKick();
      clearTimeout(timer);
    };
  }, [room, navigate]);

  // Кімнату закрито або нас не дочекалися.
  useEffect(() => {
    if (status === "closed" && !leavingRef.current) {
      rejoinPromise = null;
      playerSession.clear();
      navigate("/", { replace: true, state: { error: "Кімнату закрито" } });
    }
  }, [status, navigate]);

  const players = useMemo(() => (state ? sortedPlayers(state) : []), [state]);
  const me = state?.players[playerId];

  async function leave() {
    if (!confirm("Вийти з кімнати?")) return;
    leavingRef.current = true;
    rejoinPromise = null;
    playerSession.clear();
    await room?.leave(true).catch(() => {});
    navigate("/", { replace: true });
  }

  if (!state || !me) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 text-xl text-cream/70">
        <Buoy size={80} spin />
        Підключаємось…
      </div>
    );
  }

  const takenAvatars = new Set(players.filter((p) => p.id !== me.id).map((p) => p.avatar));
  const game = getGame(state.selectedGame);
  const blocker = startBlocker(game, players.length);
  const vip = players.find((p) => p.isVip);

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <ConnectionBanner status={status} />

      <header className="flex items-center gap-3 py-2">
        <button onClick={() => setShowAvatars((v) => !v)} aria-label="Змінити аватарку" disabled={state.phase !== "lobby"}>
          <Avatar avatar={me.avatar} size={52} vip={me.isVip} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xl font-black">{me.name}</div>
          <div className="text-sm text-cream/50">
            Кімната {state.code}
            {state.phase === "playing" && (
              <>
                {" · "}
                <b className="text-sun">{me.score.toLocaleString("uk")} балів</b>
              </>
            )}
          </div>
        </div>
        <button className="btn-ghost px-2" onClick={leave}>
          Вийти
        </button>
      </header>

      {state.phase === "playing" ? (
        (() => {
          const View = GAME_VIEWS[state.selectedGame]?.Player;
          return View ? (
            <View room={room!} state={state} players={players} me={me} priv={priv} />
          ) : (
            <Center>
              <div className="text-5xl">{game?.emoji}</div>
              <p className="text-cream/60">Дивіться на великий екран 📺</p>
            </Center>
          );
        })()
      ) : (
        <div className="flex flex-1 flex-col gap-5 pt-4">
          {showAvatars ? (
            <section className="card">
              <h2 className="mb-4 text-lg font-bold">Обери свого персонажа</h2>
              <div className="grid grid-cols-4 gap-3">
                {AVATARS.map((_, i) => (
                  <button
                    key={i}
                    disabled={takenAvatars.has(i)}
                    onClick={() => {
                      room!.send(Msg.SetAvatar, i);
                      setShowAvatars(false);
                    }}
                    className={`flex justify-center rounded-2xl p-1 ${i === me.avatar ? "ring-4 ring-sun" : ""}`}
                  >
                    <Avatar avatar={i} size={60} dimmed={takenAvatars.has(i)} />
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <motion.section initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card text-center">
              <div className="text-4xl">🎉</div>
              <div className="mt-2 text-2xl font-black">Ти в грі!</div>
              <p className="mt-1 text-cream/60">Дивись на великий екран. Натисни на аватарку, щоб змінити персонажа.</p>
            </motion.section>
          )}

          <div className="flex flex-wrap justify-center gap-2">
            {players.map((p) => (
              <Avatar key={p.id} avatar={p.avatar} size={40} vip={p.isVip} offline={!p.connected} />
            ))}
          </div>

          {me.isVip ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-center text-sm font-bold tracking-wider text-sun uppercase">👑 Ти VIP — обирай гру</h2>
              {GAMES.map((g) => (
                <GameCard
                  key={g.id}
                  game={g}
                  compact
                  selected={state.selectedGame === g.id}
                  onSelect={() => room!.send(Msg.SelectGame, g.id)}
                />
              ))}
              <button className="btn-primary mt-2 w-full text-xl" disabled={!!blocker} onClick={() => room!.send(Msg.StartGame)}>
                {blocker ?? "Всі в зборі — почати! ▶"}
              </button>
            </section>
          ) : (
            <p className="mt-auto text-center text-cream/60">
              {game ? (
                <>
                  Обрано: <b className="text-cream">{game.title}</b>.{" "}
                </>
              ) : null}
              Чекаємо, поки {vip ? <b className="text-cream">{vip.name}</b> : "VIP"} запустить гру…
            </p>
          )}
        </div>
      )}
      <Toast text={toast} />
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;
}
