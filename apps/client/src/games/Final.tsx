import { useEffect } from "react";
import { motion } from "framer-motion";
import { GameMsg, Msg } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import type { PlayerView } from "../lib/types";
import { Avatar } from "../components/Avatar";
import { Odometer } from "../components/Odometer";
import { celebrate, burst } from "../lib/confetti";
import { sfx, buzz } from "../lib/sfx";
import { once } from "../lib/once";
import { speak } from "../lib/speech";
import { useStrict } from "../lib/theme";

export interface Award {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

function ranked(players: PlayerView[]) {
  return [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
}

/** Місце з урахуванням нічиїх */
export function placeOf(players: PlayerView[], id: string): number {
  const me = players.find((p) => p.id === id);
  if (!me) return 0;
  return players.filter((p) => p.score > me.score).length + 1;
}

const AWARD_COLORS = ["var(--color-pink)", "var(--color-mint)", "var(--color-sky)", "var(--color-tangerine)"];

/** Фінальний екран на ТВ: подіум, нагороди і салют */
export function FinalHost({ players, room, awards = [] }: { players: PlayerView[]; room: Room; awards?: Award[] }) {
  const strict = useStrict();
  const list = ranked(players);
  const podium = [list[1], list[0], list[2]];
  const heights = ["h-28", "h-40", "h-20"];
  const colors = ["#d9d9d9", "var(--color-sun)", "#d48806"];
  const winners = list.filter((p) => placeOf(players, p.id) === 1);

  useEffect(() => {
    once(`final-${list.map((p) => p.score).join("-")}`, () => {
      sfx.fanfare();
      setTimeout(() => celebrate(3000), 1300);
      const names = winners.map((w) => w.name).join(" і ");
      const byId = new Map(players.map((p) => [p.id, p.name]));
      const prizes = awards
        .filter((a) => byId.has(a.playerId))
        .map((a) => `Нагорода «${a.title}» — ${byId.get(a.playerId)}.`)
        .join(" ");
      setTimeout(() => speak(`${winners.length > 1 ? "Нічия! Перемагають" : "Перемагає"} ${names}! ${prizes}`), 1300);
    });
  }, [list]);

  return (
    <div className="flex flex-1 flex-col items-center gap-4">
      <motion.h1
        initial={{ scale: 0, rotate: -15 }}
        animate={{ scale: 1, rotate: strict ? 0 : -2 }}
        transition={{ delay: 1.3, type: "spring", damping: 9 }}
        className="font-display text-outline text-center text-5xl font-black"
      >
        🏆 {winners.length > 1 ? "Нічия! Перемагають" : "Перемагає"} <span className="text-sun">{winners.map((w) => w.name).join(" і ")}</span>!
      </motion.h1>

      <div className="flex items-end gap-6">
        {podium.map((p, i) =>
          p ? (
            <motion.div
              key={p.id}
              initial={{ y: 120, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: [0.5, 1.1, 0.1][i], type: "spring", damping: 12 }}
              className="flex w-48 flex-col items-center gap-2"
            >
              {i === 1 && <span className="animate-bob text-4xl">👑</span>}
              <Avatar avatar={p.avatar} size={i === 1 ? 100 : 76} bob seed={i} />
              <div className="font-display max-w-full truncate text-2xl font-black">{p.name}</div>
              <div className="sticker-sm font-display bg-night-2 px-3 text-xl font-black text-sun">
                <Odometer from={0} value={p.score} delay={[0.5, 1.1, 0.1][i] + 0.35} />
              </div>
              <div
                className={`${heights[i]} sticker font-display flex w-full items-start justify-center rounded-b-none pt-3 text-6xl font-black text-ink`}
                style={{ background: colors[i] }}
              >
                {placeOf(players, p.id)}
              </div>
            </motion.div>
          ) : (
            <div key={i} className="w-48" />
          ),
        )}
      </div>

      {awards.length > 0 && (
        <div className="flex flex-wrap justify-center gap-5">
          {awards.map((a, i) => {
            const p = players.find((x) => x.id === a.playerId);
            if (!p) return null;
            return (
              <motion.div
                key={a.id}
                initial={{ scale: 0, rotate: 20 }}
                animate={{ scale: 1, rotate: strict ? 0 : i % 2 ? 2 : -2 }}
                transition={{ delay: 2 + i * 0.4, type: "spring", damping: 10 }}
                className="sticker flex items-center gap-3 px-4 py-3 text-ink"
                style={{ background: AWARD_COLORS[i % AWARD_COLORS.length] }}
              >
                <span className="text-4xl">{a.emoji}</span>
                <Avatar avatar={p.avatar} size={44} />
                <div className="text-left">
                  <div className="font-display text-lg leading-tight font-black">{a.title}</div>
                  <div className="text-sm font-bold opacity-80">
                    {p.name} · {a.text}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {list.length > 3 && (
        <div className="flex flex-wrap justify-center gap-3 text-lg font-bold text-cream/70">
          {list.slice(3).map((p) => (
            <span key={p.id} className="sticker-sm bg-night-2 px-3 py-1">
              {placeOf(players, p.id)}. {p.name} — {p.score.toLocaleString("uk")}
            </span>
          ))}
        </div>
      )}
      <div className="mt-auto flex gap-5 pt-2">
        <button className="btn-primary font-display px-10 text-2xl" onClick={() => room.send(GameMsg.PlayAgain)}>
          🔁 Ще раз!
        </button>
        <button className="btn-secondary font-display px-10 text-2xl" onClick={() => room.send(GameMsg.BackToLobby)}>
          🎲 Інша гра
        </button>
        <button
          className="btn-secondary font-display px-8 text-2xl"
          data-testid="final-evening"
          onClick={() => {
            room.send(GameMsg.BackToLobby);
            room.send(Msg.ShowEvening, true);
          }}
        >
          🏆 Підсумки вечора
        </button>
      </div>
    </div>
  );
}

/** Фінал на телефоні */
export function FinalPlayer({ players, me, room, awards = [] }: { players: PlayerView[]; me: PlayerView; room: Room; awards?: Award[] }) {
  const place = placeOf(players, me.id);
  const emoji = place === 1 ? "🏆" : place === 2 ? "🥈" : place === 3 ? "🥉" : "🎈";
  const line =
    place === 1 ? "Ти — легенда вечірки!" : place <= 3 ? "Майже! Ще трохи — і корона твоя" : "Головне — участь… ну і реванш 😏";
  const mine = awards.filter((a) => a.playerId === me.id);

  useEffect(() => {
    once(`final-phone-${me.score}`, () => {
      buzz(place === 1 ? [80, 60, 80, 60, 200] : 60);
      if (place === 1) burst({ y: 0.4, power: 0.8 });
    });
  }, [place, me.score]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <motion.div initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 8 }} className="text-8xl">
        {emoji}
      </motion.div>
      <div className="font-display text-outline text-4xl font-black">{place} місце</div>
      <div className="sticker-sm font-display bg-sun px-4 py-1 text-xl font-black text-ink">
        <Odometer from={0} value={me.score} delay={0.35} /> балів
      </div>
      <p className="font-bold text-cream/70">{line}</p>
      {mine.map((a) => (
        <div key={a.id} className="sticker flex -rotate-1 items-center gap-3 bg-pink px-4 py-2 text-ink">
          <span className="text-3xl">{a.emoji}</span>
          <div className="text-left">
            <div className="font-display font-black">{a.title}</div>
            <div className="text-sm font-bold">{a.text}</div>
          </div>
        </div>
      ))}
      {me.isVip ? (
        <div className="mt-4 flex w-full flex-col gap-3">
          <button className="btn-primary font-display w-full" onClick={() => room.send(GameMsg.PlayAgain)}>
            🔁 Ще раз!
          </button>
          <button className="btn-secondary font-display w-full" onClick={() => room.send(GameMsg.BackToLobby)}>
            🎲 Інша гра
          </button>
        </div>
      ) : (
        <p className="mt-4 text-cream/60">VIP вирішує, що далі 👑</p>
      )}
    </div>
  );
}
