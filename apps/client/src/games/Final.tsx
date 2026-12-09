import { motion } from "framer-motion";
import { GameMsg } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import type { PlayerView } from "../lib/types";
import { Avatar } from "../components/Avatar";

function ranked(players: PlayerView[]) {
  return [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
}

/** Місце з урахуванням нічиїх */
export function placeOf(players: PlayerView[], id: string): number {
  const me = players.find((p) => p.id === id);
  if (!me) return 0;
  return players.filter((p) => p.score > me.score).length + 1;
}

/** Фінальний екран на ТВ: подіум і таблиця */
export function FinalHost({ players, room }: { players: PlayerView[]; room: Room }) {
  const list = ranked(players);
  const podium = [list[1], list[0], list[2]];
  const heights = ["h-40", "h-56", "h-28"];
  return (
    <div className="flex flex-1 flex-col items-center gap-8">
      <h1 className="text-5xl font-black">🏆 Переможець — {list[0]?.name}!</h1>
      <div className="flex items-end gap-6">
        {podium.map((p, i) =>
          p ? (
            <motion.div
              key={p.id}
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: [0.6, 1.2, 0.2][i], type: "spring" }}
              className="flex w-44 flex-col items-center gap-2"
            >
              <Avatar avatar={p.avatar} size={i === 1 ? 110 : 84} vip={false} />
              <div className="max-w-full truncate text-2xl font-black">{p.name}</div>
              <div className="text-xl font-bold text-sun">{p.score.toLocaleString("uk")}</div>
              <div
                className={`${heights[i]} flex w-full items-start justify-center rounded-t-3xl bg-night-3 pt-3 text-5xl font-black text-cream/60`}
              >
                {placeOf(players, p.id)}
              </div>
            </motion.div>
          ) : (
            <div key={i} className="w-44" />
          ),
        )}
      </div>
      {list.length > 3 && (
        <div className="flex flex-wrap justify-center gap-4 text-lg text-cream/70">
          {list.slice(3).map((p) => (
            <span key={p.id}>
              {placeOf(players, p.id)}. {p.name} — {p.score.toLocaleString("uk")}
            </span>
          ))}
        </div>
      )}
      <div className="mt-auto flex gap-4">
        <button className="btn-primary px-10 text-2xl" onClick={() => room.send(GameMsg.PlayAgain)}>
          🔁 Ще раз
        </button>
        <button className="btn-secondary px-10 text-2xl" onClick={() => room.send(GameMsg.BackToLobby)}>
          Інша гра
        </button>
      </div>
    </div>
  );
}

/** Фінал на телефоні */
export function FinalPlayer({ players, me, room }: { players: PlayerView[]; me: PlayerView; room: Room }) {
  const place = placeOf(players, me.id);
  const emoji = place === 1 ? "🏆" : place === 2 ? "🥈" : place === 3 ? "🥉" : "🎈";
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="text-7xl">{emoji}</div>
      <div className="text-3xl font-black">{place} місце</div>
      <div className="text-xl text-sun">{me.score.toLocaleString("uk")} балів</div>
      {me.isVip ? (
        <div className="mt-6 flex w-full flex-col gap-3">
          <button className="btn-primary w-full" onClick={() => room.send(GameMsg.PlayAgain)}>
            🔁 Ще раз
          </button>
          <button className="btn-secondary w-full" onClick={() => room.send(GameMsg.BackToLobby)}>
            Інша гра
          </button>
        </div>
      ) : (
        <p className="mt-6 text-cream/60">VIP вирішує, що далі 👑</p>
      )}
    </div>
  );
}
