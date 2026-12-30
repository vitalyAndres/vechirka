import { SayName } from "../components/SayName";
import { AdultRoom, faceOf } from "../lib/face";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Room } from "@colyseus/sdk";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { AVATARS, MAX_PLAYERS, Msg, ServerMsg, getGame, THEMES, resolveMode } from "@vechirka/shared";
import { client, joinErrorText } from "../lib/colyseus";
import { getPlayerId, playerSession } from "../lib/storage";
import { takePendingRoom } from "../lib/session";
import { useRoom, useWakeLock } from "../lib/useRoom";
import { setRoomTheme, useRoomTheme, useStrict } from "../lib/theme";
import { sortedPlayers } from "../lib/types";
import { Avatar } from "../components/Avatar";
import { Memory } from "../components/Memory";
import { ConnectionBanner, Toast } from "../components/Banner";
import { startBlocker } from "../components/GameCard";
import { GameCatalog, ModePicker } from "../components/GamePicker";
import { CoverBanner, Poster } from "../components/covers/Cover";
import { Buoy } from "../components/Logo";
import { Backdrop } from "../components/Backdrop";
import { ReactionBar } from "../components/Reactions";
import { AlbatrossLayer } from "../components/Albatross";
import { buzz } from "../lib/sfx";
import { GAME_VIEWS } from "../games";
import { HallPhone } from "../components/Hall";
import { useGamePrivate } from "../lib/useGame";
import { SkipExplain } from "../components/Explain";
import { PauseOverlay, PhonePauseButton } from "../components/PauseLayer";
import { EveningPlayer, EveningStrip, useEvening } from "../components/Evening";
import { GameBumper, useBumper } from "../components/GameBumper";
import { Odometer } from "../components/Odometer";

/** Одна спроба перепідключення на завантаження сторінки (StrictMode викликає ефекти двічі). */
let rejoinPromise: Promise<Room> | null = null;

export default function Play() {
  const navigate = useNavigate();
  const strict = useStrict();
  const [room, setRoom] = useState<Room | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [showAvatars, setShowAvatars] = useState(false);
  const leavingRef = useRef(false);
  const { state, status } = useRoom(room);
  const priv = useGamePrivate<unknown>(room);
  const evening = useEvening(state);
  const bumperRun = useBumper(state, "phone");
  useWakeLock(true);
  useRoomTheme(state?.theme);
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
      <div className="flex min-h-full flex-col items-center justify-center gap-4 text-xl font-bold text-cream/70">
        <Backdrop />
        <Buoy size={90} spin />
        Підключаємось…
      </div>
    );
  }

  const takenAvatars = new Set(players.filter((p) => p.id !== me.id).map((p) => p.avatar));
  const game = faceOf(getGame(state.selectedGame), !!state.adult);
  const blocker = startBlocker(game, players.length);
  const vip = players.find((p) => p.isVip);

  return (
    <AdultRoom.Provider value={!!state.adult}>
      <div className="mx-auto flex min-h-full max-w-md flex-col gap-4 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <Backdrop />
        {room && <AlbatrossLayer room={room} mode="phone" meId={me.id} />}
        <ConnectionBanner status={status} />

        <header className="sticker-sm flex items-center gap-3 bg-night-2 px-3 py-2">
          <button onClick={() => setShowAvatars((v) => !v)} aria-label="Змінити аватарку" disabled={state.phase !== "lobby"}>
            <Avatar avatar={me.avatar} size={48} vip={me.isVip} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="font-display truncate text-lg font-black">{me.name}</div>
            <div className="text-sm text-cream/60">
              Кімната <b className="text-cream">{state.code}</b>
              {state.phase === "playing" && (
                <>
                  {" · "}
                  <MyScore score={me.score} />
                </>
              )}
            </div>
          </div>
          {state.phase === "playing" && me.isVip && room && <PhonePauseButton room={room} paused={!!state.paused} />}
          <button className="btn-ghost px-2 text-sm" onClick={leave}>
            Вийти
          </button>
        </header>

        {state.phase === "playing" ? (
          (() => {
            const View = GAME_VIEWS[state.selectedGame]?.Player;
            return View ? (
              <div className="vt-screen flex min-h-0 flex-1 flex-col">
                <View room={room!} state={state} players={players} me={me} priv={priv} />
                <div className="mt-3 empty:hidden">
                  <HallPhone room={room!} state={state} players={players} me={me} priv={priv} />
                </div>
                <SkipExplain room={room!} state={state} />
              </div>
            ) : (
              <Center>
                <div className="text-5xl">{game?.emoji}</div>
                <p className="text-cream/60">Дивіться на великий екран 📺</p>
              </Center>
            );
          })()
        ) : (
          <div className="vt-screen flex flex-1 flex-col gap-4">
            {showAvatars ? (
              <section className="card">
                <h2 className="font-display mb-4 text-lg font-black">Обери свого персонажа</h2>
                <div className="grid grid-cols-4 gap-3">
                  {AVATARS.map((_, i) => (
                    <button
                      key={i}
                      disabled={takenAvatars.has(i)}
                      onClick={() => {
                        room!.send(Msg.SetAvatar, i);
                        buzz(20);
                        setShowAvatars(false);
                      }}
                      className={`flex justify-center rounded-2xl p-1 transition active:scale-90 ${i === me.avatar ? "bg-sun/30 ring-4 ring-sun" : ""}`}
                    >
                      <Avatar avatar={i} size={60} dimmed={takenAvatars.has(i)} />
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <motion.section
                initial={{ scale: 0.6, rotate: -8, opacity: 0 }}
                animate={{ scale: 1, rotate: strict ? 0 : -1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 200, damping: 12 }}
                className="card flex items-center gap-4 p-4"
              >
                <button onClick={() => setShowAvatars(true)} className="shrink-0 active:scale-90">
                  <Avatar avatar={me.avatar} size={84} vip={me.isVip} bob />
                </button>
                <div>
                  <div className="font-display text-2xl font-black">
                    Ти в грі! <span className="deco inline-block animate-wiggle">🎉</span>
                  </div>
                  <p className="mt-1 text-sm leading-snug text-cream/60">Тицьни на аватарку, щоб змінити персонажа</p>
                </div>
              </motion.section>
            )}

            {!showAvatars && <SayName key={room!.roomId} room={room!} me={me} />}

            <div className="flex flex-wrap justify-center gap-2">
              {players.map((p) => (
                <Avatar key={p.id} avatar={p.avatar} size={38} vip={p.isVip} offline={!p.connected} bob seed={p.joinedAt} />
              ))}
            </div>

            {me.isVip && evening && <EveningStrip summary={evening} room={room!} compact />}
            {me.isVip ? (
              <section className="flex flex-col gap-4">
                <h2 className="font-display text-center text-sm font-black tracking-wider text-sun uppercase">👑 Ти VIP — обирай гру</h2>
                <GameCatalog
                  selected={state.selectedGame}
                  count={players.length}
                  onSelect={(id) => {
                    buzz(15);
                    room!.send(Msg.SelectGame, id);
                  }}
                />
                <section className="card flex flex-col gap-3 p-3">
                  <span className="text-center text-xs font-black tracking-wider text-cream/60 uppercase">⚙️ Налаштування вечірки</span>
                  {players.length < MAX_PLAYERS && (
                    <button
                      type="button"
                      data-testid="add-bot"
                      onClick={() => {
                        buzz(15);
                        room!.send(Msg.AddBot);
                      }}
                      className="sticker-sm bg-night-2 py-2 text-sm font-black text-cream/80"
                    >
                      🤖 Додати бота{players.some((p) => p.bot) ? ` (уже ${players.filter((p) => p.bot).length})` : ""}
                    </button>
                  )}
                  {state.adultAvailable && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={state.adult}
                      onClick={() => room!.send(Msg.SetAdult, !state.adult)}
                      className={`sticker-sm py-2 text-sm font-black ${state.adult ? "bg-buoy text-white" : "bg-night-2 text-cream/70"}`}
                    >
                      🔞 Режим 18+: {state.adult ? "увімкнено" : "вимкнено"}
                    </button>
                  )}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-center text-xs font-bold text-cream/60">🎨 Тема оформлення</span>
                    <div className="grid grid-cols-8 gap-1" role="radiogroup">
                      {THEMES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          role="radio"
                          aria-checked={state.theme === t.id}
                          title={t.title}
                          data-testid={`theme-${t.id}`}
                          onClick={() => {
                            buzz(15);
                            setRoomTheme(room!, t.id);
                          }}
                          className={`rounded-lg border-2 border-ink py-1 text-xl ${state.theme === t.id ? "bg-sun" : "bg-night-2"}`}
                        >
                          {t.emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
                {/* Обрана гра, режим і старт завжди під пальцем; поки гри немає — панелі теж немає */}
                <AnimatePresence>
                  {game && (
                    <motion.div
                      key="start"
                      initial={{ y: 120, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: 120, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 320, damping: 28 }}
                      className="start-dock sticky bottom-0 z-20 -mx-4 flex flex-col gap-2.5 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
                    >
                      <div className="flex items-center gap-3">
                        <span className="sticker-sm block h-14 w-14 shrink-0 overflow-hidden">
                          <Poster game={game} title={false} />
                        </span>
                        <span className="min-w-0">
                          <span className="font-display line-clamp-1 block text-base leading-tight font-black">{game.title}</span>
                          <span className="line-clamp-2 text-xs leading-snug text-cream/65">{game.modes?.find((m) => m.id === resolveMode(game, state.gameMode))?.text ?? game.description}</span>
                        </span>
                      </div>
                      <ModePicker
                        game={game}
                        mode={state.gameMode}
                        size="phone"
                        bare
                        onPick={(id) => {
                          buzz(15);
                          room!.send(Msg.SetMode, id);
                        }}
                      />
                      <Memory room={room!} state={state} size="phone" />
                      <button className="btn-primary font-display w-full py-3.5 text-lg" disabled={!!blocker} onClick={() => room!.send(Msg.StartGame)}>
                        {blocker ?? "Всі в зборі — почати! ▶"}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </section>
            ) : (
              <section className="flex flex-col gap-3">
                {game && (
                  <>
                    <span className="text-center text-xs font-black tracking-wider text-cream/60 uppercase">Зараз гратимемо</span>
                    <CoverBanner key={game.id} game={game} live className="min-h-40" />
                    <p className="text-center text-sm leading-snug text-cream/70">{game.description}</p>
                    <ModePicker game={game} mode={state.gameMode} size="phone" />
                  </>
                )}
                <p className="sticker-sm bg-night-2 px-4 py-3 text-center text-cream/70">
                  {state.adult && <b className="text-buoy">🔞 18+ · </b>}
                  Чекаємо, поки {vip ? <b className="text-sun">{vip.name}</b> : "VIP"} 👑 запустить гру…
                </p>
              </section>
            )}
            <div className="mt-auto">
              <p className="mb-2 text-center text-xs font-bold tracking-wider text-cream/40 uppercase">Реакції на великий екран</p>
              <ReactionBar room={room!} />
            </div>
          </div>
        )}
        {room && state.phase === "playing" && <PauseOverlay room={room} paused={!!state.paused} mode="phone" canControl={me.isVip} />}
        <GameBumper run={bumperRun} state={state} players={players} mode="phone" />
        <AnimatePresence>
          {room && state.showEvening && evening && <EveningPlayer key="evening" summary={evening} me={me} room={room} canClose={me.isVip} />}
        </AnimatePresence>
        <Toast text={toast} />
      </div>
    </AdultRoom.Provider>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;
}

/** Мій рахунок у шапці: цифри докручуються, а сам рахунок «підстрибує» на кожну зміну */
function MyScore({ score }: { score: number }) {
  const pop = useAnimationControls();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    void pop.start({ scale: [1.5, 1], transition: { duration: 0.45, ease: "easeOut" } });
  }, [score, pop]);
  return (
    <motion.b animate={pop} className="inline-block text-sun">
      <Odometer value={score} /> балів
    </motion.b>
  );
}
