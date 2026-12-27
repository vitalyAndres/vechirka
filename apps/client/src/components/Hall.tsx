/** «Зал»: ставки й сміх за балами поверх будь-якої гри (сервер — games/hall.ts) */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GameMsg, HALL_LAUGH_POINTS, type HallBet, type HallPrivate, type HallPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useGamePublic } from "../lib/useGame";
import type { PartyView, PlayerView } from "../lib/types";
import { useTilt } from "../lib/theme";
import { buzz, sfx } from "../lib/sfx";
import { Avatar } from "./Avatar";
import { TimerBar } from "./Timer";

type WithHall = { hall?: HallPublic };

const byId = (players: PlayerView[], id?: string) => players.find((p) => p.id === id);

/** Телефон: панель під ігровим екраном. З'являється лише тоді, коли є що натиснути. */
export function HallPhone({ room, state, priv, me, players }: { room: Room; state: PartyView; priv: unknown; me: PlayerView; players: PlayerView[] }) {
  const g = useGamePublic<WithHall>(state);
  const mine = (priv as { hall?: HallPrivate } | null)?.hall;
  const bet = g?.hall?.bet;
  const laugh = g?.hall?.laugh;
  const showBet = !!bet && !!mine && (mine.canBet || !!mine.myBet);
  const won = bet ? bet.won[me.id] : undefined;

  useEffect(() => {
    if (bet?.result && mine?.myBet) buzz(won ? [40, 50, 40, 50, 100] : 90);
  }, [bet?.key, !!bet?.result]);

  return (
    <AnimatePresence>
      {showBet && (
        <motion.section
          key={`bet-${bet.key}`}
          data-testid="hall-bet"
          initial={{ y: 60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 60, opacity: 0 }}
          className="sticker flex shrink-0 flex-col gap-2 bg-night-2 p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-base leading-tight font-black">🎟️ {bet.title}</span>
            <span className="sticker-sm shrink-0 bg-sun px-2 py-0.5 text-sm font-black text-ink">від +{bet.points}</span>
          </div>
          {bet.timer && <TimerBar timer={bet.timer} serverNow={g?.hall?.now ?? 0} />}
          {bet.result ? (
            <div className={`sticker-sm px-3 py-2 text-center font-black text-ink ${won ? "bg-mint" : "bg-pink"}`}>
              {won ? `Влучна ставка! +${won}` : "Цього разу повз касу 🙈"}
            </div>
          ) : (
            <div className={bet.options.length > 2 ? "grid grid-cols-2 gap-2" : "flex gap-2"}>
              {bet.options.map((o) => {
                const picked = mine.myBet === o.id;
                const who = byId(players, o.playerId);
                return (
                  <button
                    key={o.id}
                    type="button"
                    disabled={!mine.canBet}
                    aria-pressed={picked}
                    onClick={() => {
                      buzz(25);
                      room.send(GameMsg.Action, { type: "hallBet", key: bet.key, option: o.id });
                    }}
                    className={`sticker-sm flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 px-2 py-2 text-sm leading-tight font-black transition active:scale-95 ${
                      picked ? "bg-sun text-ink" : "bg-cream text-ink"
                    } ${mine.myBet && !picked ? "opacity-45" : ""}`}
                  >
                    {who ? <Avatar avatar={who.avatar} size={28} /> : o.emoji && <span className="text-xl">{o.emoji}</span>}
                    <span className="line-clamp-2 min-w-0">{o.label}</span>
                  </button>
                );
              })}
            </div>
          )}
          {!bet.result && mine.myBet && <p className="text-center text-xs font-bold text-cream/60">{bet.open ? "Ставку прийнято. Ще можна передумати." : "Ставки зроблено — дивись на екран!"}</p>}
        </motion.section>
      )}
      {laugh && mine && (
        <motion.div key="laugh" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} className="shrink-0">
          {mine.canLaugh ? (
            <button
              type="button"
              data-testid="hall-laugh"
              disabled={mine.laughed}
              onClick={() => {
                buzz([20, 30, 20, 30, 20]);
                room.send(GameMsg.Action, { type: "hallLaugh", key: laugh.key });
              }}
              className={`sticker font-display w-full py-4 text-xl font-black text-ink transition active:scale-95 ${mine.laughed ? "bg-mint" : "bg-sun"}`}
            >
              {mine.laughed ? "🤣 Сміх зараховано!" : `😂 Смішно! +${HALL_LAUGH_POINTS} автору`}
            </button>
          ) : (
            <p className="sticker-sm bg-night-2 px-3 py-3 text-center text-sm font-bold text-cream/70">🤫 Це твоє. Обличчя — кам'яне!</p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** ТВ: картка ставок у кутку й лічильник сміху */
export function HallTv({ state, players }: { state: PartyView; players: PlayerView[] }) {
  const tilt = useTilt(-2);
  const g = useGamePublic<WithHall>(state);
  const bet = g?.hall?.bet ?? null;
  const laugh = g?.hall?.laugh ?? null;

  // Ставки зроблено — картка ще трохи висить і звільняє екран до результату
  const [hidden, setHidden] = useState(false);
  const phase = bet ? `${bet.key}|${bet.open}|${!!bet.result}` : "";
  useEffect(() => {
    setHidden(false);
    if (!bet || bet.open || bet.result) return;
    const id = setTimeout(() => setHidden(true), 3500);
    return () => clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    if (bet?.result && !bet.quiet) (Object.keys(bet.won).length ? sfx.ding : sfx.wrong)();
  }, [phase]);

  const count = laugh?.by.length ?? 0;
  const seen = useRef({ key: "", count: 0 });
  useEffect(() => {
    if (laugh && seen.current.key === laugh.key && count > seen.current.count) sfx.pop();
    seen.current = { key: laugh?.key ?? "", count };
  }, [laugh?.key, count]);

  return (
    <div className="tv-hall pointer-events-none fixed right-6 bottom-6 z-30 flex w-[min(24rem,30vw)] flex-col items-end gap-3">
      <AnimatePresence>
        {laugh && count > 0 && (
          <motion.div
            key={`laugh-${laugh.key}`}
            initial={{ scale: 0, rotate: 20 }}
            animate={{ scale: 1, rotate: tilt }}
            exit={{ scale: 0, opacity: 0 }}
            className="sticker flex items-center gap-2 bg-sun px-3 py-2 text-ink"
          >
            <span className="text-3xl">😂</span>
            {laugh.by.map((id) => {
              const p = byId(players, id);
              return (
                p && (
                  <motion.span key={id} initial={{ scale: 0, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 9 }}>
                    <Avatar avatar={p.avatar} size={38} />
                  </motion.span>
                )
              );
            })}
          </motion.div>
        )}
        {bet && !bet.quiet && !hidden && <BetCard key={bet.key} bet={bet} players={players} serverNow={g?.hall?.now ?? 0} />}
      </AnimatePresence>
    </div>
  );
}

function BetCard({ bet, players, serverNow }: { bet: HallBet; players: PlayerView[]; serverNow: number }) {
  const known = Object.keys(bet.picks).length > 0;
  return (
    <motion.section
      layout
      data-testid="hall-tv"
      initial={{ x: 120, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 120, opacity: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className="sticker flex w-full flex-col gap-2 bg-night-2 p-3"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-lg leading-tight font-black">🎟️ {bet.title}</span>
        <span className="shrink-0 text-sm font-black text-sun">від +{bet.points}</span>
      </div>
      {bet.timer && <TimerBar timer={bet.timer} serverNow={serverNow} />}
      {known || bet.result ? (
        <div className="flex flex-col gap-1.5">
          {bet.options
            .filter((o) => bet.result?.includes(o.id) || Object.values(bet.picks).includes(o.id))
            .map((o) => {
              const right = bet.result?.includes(o.id);
              const fans = Object.keys(bet.picks).filter((id) => bet.picks[id] === o.id);
              return (
                <div key={o.id} className={`sticker-sm flex items-center gap-2 px-2 py-1 ${right ? "bg-mint text-ink" : "bg-night-3"} ${bet.result && !right ? "opacity-50" : ""}`}>
                  <span className="min-w-0 flex-1 truncate text-base font-black">
                    {right ? "✔ " : ""}
                    {o.emoji && !o.playerId ? `${o.emoji} ` : ""}
                    {o.label}
                  </span>
                  <span className="flex -space-x-2">
                    {fans.map((id) => {
                      const p = byId(players, id);
                      return p && <Avatar key={id} avatar={p.avatar} size={30} />;
                    })}
                  </span>
                  {right && fans.length > 0 && <span className="font-black">+{bet.won[fans[0]]}</span>}
                </div>
              );
            })}
        </div>
      ) : (
        <div className="flex min-h-8 items-center gap-1.5">
          {bet.done.length === 0 && <span className="text-sm font-bold text-cream/60">Зал робить ставки на телефонах…</span>}
          {bet.done.map((id) => {
            const p = byId(players, id);
            return (
              p && (
                <motion.span key={id} initial={{ scale: 0 }} animate={{ scale: 1 }}>
                  <Avatar avatar={p.avatar} size={32} />
                </motion.span>
              )
            );
          })}
        </div>
      )}
    </motion.section>
  );
}
