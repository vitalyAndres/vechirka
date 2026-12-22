import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { AVATARS, BOARD, CHAPAEV_TWISTS, CHAPAEV_TWIST_FX, GameMsg, type ChapaevDisc, type ChapaevPublic, type ChapaevSeat } from "@vechirka/shared";
import { useGamePublic, useCountdown } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { seatColor } from "./Board";
import { AimPad } from "../AimPad";


export function ChapaevPlayer({ room, state, players, me }: PlayerGameProps) {
  const g = useGamePublic<ChapaevPublic>(state);
  useWakeLock();
  const volley = g?.phase === "volley" && !g.volley?.includes(me.id) && !!g.seats.find((s) => s.id === me.id)?.discs;
  const myTurn = volley || (g?.phase === "aim" && g.turn === me.id);
  // Вібрація: твій хід
  const turnKey = myTurn ? `${g!.shot}-${g!.round?.number}-${g!.phase}` : "";
  useEffect(() => {
    if (turnKey) buzz([40, 60, 40]);
  }, [turnKey]);

  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const seat = g.seats.find((s) => s.id === me.id);
  if (g.phase === "intro" || !seat) {
    return <Watch room={room} emoji="⚫" title="Чапаєв!" text="Дивись на ТВ, а телефон — це пульт: обери шашку за номером, тягни від центру назад, як рогатку, і тисни «Удар!»." />;
  }

  const byId = new Map(players.map((p) => [p.id, p]));
  const color = seatColor(seat);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="h-5 w-5 shrink-0 rounded-full border-[3px] border-ink" style={{ background: color }} />
        <span className="flex-1 text-sm font-bold text-cream/80">
          {seat.discs ? `Твої шашки: ${seat.discs}` : "Твої шашки збито 😵"}
        </span>
        {(g.wins[me.id] ?? 0) > 0 && <span className="font-black text-sun">🏆 {g.wins[me.id]}</span>}
      </div>
      <Banner g={g} me={me} byId={byId} seat={seat} />
      <Controller key={`${g.round?.number}`} room={room} g={g} me={me} seat={seat} myTurn={myTurn} />
    </div>
  );
}

function Banner({ g, me, byId, seat }: { g: ChapaevPublic; me: PlayerView; byId: Map<string, PlayerView>; seat: ChapaevSeat }) {
  const { seconds } = useCountdown(g.phase === "aim" || g.phase === "volley" ? g.timer : null, g.serverNow);
  const turn = byId.get(g.turn ?? "");
  let text = "";
  let cls = "bg-night-2 text-cream";
  if (g.phase === "roundIntro") {
    text = `Раунд ${g.round?.number}! Шашки на місцях`;
    cls = "bg-sun text-ink";
  } else if (g.phase === "twist" && g.twist) {
    const t = CHAPAEV_TWISTS[g.twist.kind];
    text = g.twist.player === me.id ? `${t.emoji} ${t.sneaky ? "Підлянка" : "Фішечка"} для тебе: ${t.title}!` : `${t.emoji} ${t.title}! Б'є ${turn?.name ?? "…"}`;
    cls = t.sneaky ? "bg-buoy text-white" : "bg-grape text-cream";
  } else if (g.phase === "volley") {
    text = !seat.discs ? "🎺 Залп! Дивись на екран" : g.volley?.includes(me.id) ? "🎺 Заряджено! Чекаємо решту…" : `🎺 Залп! Цілься потай · ${seconds} с`;
    cls = "bg-buoy text-white";
  } else if (g.phase === "aim" && g.turn === me.id) {
    const t = g.twist ? CHAPAEV_TWISTS[g.twist.kind] : null;
    text = `${t ? `${t.emoji} ${t.title} · ` : g.bonus ? "💨 Друге дихання — бий ще раз! " : "Твій хід! "}${seconds} с`;
    cls = "bg-sun text-ink";
  } else if (g.phase === "aim") text = g.bonus ? `💨 Друге дихання: ${turn?.name ?? "…"} б'є ще раз` : `Б'є ${turn?.name ?? "…"}`;
  else if (g.phase === "rolling") text = g.last?.by === me.id ? "💨 Летить — дивись на екран!" : "💨 Дивись на екран!";
  else if (g.phase === "result" && g.last?.volley) {
    const r = g.last.volley.find((x) => x.id === me.id);
    text = r?.knocked ? `🎯 Залп удався! +${r.points}` : r?.lost ? "🙃 Своя ж шашка за бортом" : "💨 Залп мимо";
    cls = r?.knocked ? "bg-mint text-ink" : "bg-night-3 text-cream";
  } else if (g.phase === "result" && g.last) {
    if (g.last.by === me.id) {
      text = g.last.knocked ? `🎯 Влучно! +${g.last.points}` : g.last.lost ? "🙃 Шашка за бортом" : "💨 Мимо";
      cls = g.last.knocked ? "bg-mint text-ink" : "bg-night-3 text-cream";
    } else if (g.last.eliminated.includes(me.id)) {
      text = "☠️ Тебе вибито";
      cls = "bg-buoy text-white";
    } else text = `${byId.get(g.last.by)?.name ?? ""}: ${g.last.knocked ? "збито!" : "мимо"}`;
  } else if (g.phase === "roundEnd") {
    text = g.roundWinner === me.id ? "🏆 Раунд твій!" : g.roundWinner ? `Раунд виграє ${byId.get(g.roundWinner)?.name ?? ""}` : "🤝 Нічия";
    cls = g.roundWinner === me.id ? "bg-sun text-ink" : "bg-night-3 text-cream";
  }
  if (!seat.discs && g.phase === "aim") text = `Тебе вибито — вболівай! Б'є ${turn?.name ?? "…"}`;
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={text.replace(/\d+ с$/, "")}
        initial={{ y: -10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ opacity: 0 }}
        className={`sticker-sm px-4 py-2 text-center font-display text-lg font-black ${cls}`}
        data-testid="banner"
      >
        {text || " "}
      </motion.div>
    </AnimatePresence>
  );
}


/** Номери шашок гравця (як на ТВ): за порядком у раунді, від 1 */
export function myDiscs(g: ChapaevPublic, id: string): ChapaevDisc[] {
  return g.discs.filter((d) => d.owner === id).sort((a, b) => a.id - b.id);
}

/** Напрям від шашки до центру дошки */
function towardCenter(d: ChapaevDisc) {
  const c = BOARD.size / 2;
  const len = Math.hypot(c - d.x, c - d.y) || 1;
  return { dx: (c - d.x) / len, dy: (c - d.y) / len, power: 0 };
}

/**
 * Пульт: поля на телефоні немає, дивимося на ТВ. Обери шашку за номером (на ТВ над шашками — ті самі номери)
 * і цілься пультом: вгору на телефоні = вгору на ТВ.
 */
function Controller({ room, g, me, seat, myTurn }: { room: Room; g: ChapaevPublic; me: PlayerView; seat: ChapaevSeat; myTurn: boolean }) {
  const discs = myDiscs(g, me.id);
  const alive = discs.filter((d) => d.alive);
  const [sel, setSel] = useState<number | null>(null);
  const chosen = alive.find((d) => d.id === sel) ?? alive[0];
  const kind = myTurn ? g.twist?.kind : undefined;
  const turnKey = `${g.round?.number}-${g.shot}-${myTurn}`;

  // Новий хід: показуємо на ТВ вибрану шашку
  useEffect(() => {
    if (myTurn && chosen) pick(chosen.id);
  }, [turnKey]); // eslint-disable-line react-hooks/exhaustive-deps

  function pick(id: number) {
    setSel(id);
    buzz(15);
    const d = g.discs[id];
    if (myTurn && d) {
      const a = towardCenter(d);
      room.send(GameMsg.Action, { t: "aim", disc: id, dx: a.dx, dy: a.dy, power: 0 });
    }
  }

  if (!seat.discs) return <div className="flex flex-1 items-center justify-center text-center text-xl font-black text-cream/70">Твої шашки збито — вболівай! 📺</div>;
  return (
    <div className="flex flex-1 flex-col items-center gap-3" data-player={me.id}>
      <div className="w-full max-w-[340px]">
        <div className="mb-1 text-sm font-bold text-cream/70">Якою шашкою б'єш? Номери — на ТВ</div>
        <div className="flex flex-wrap gap-2">
          {discs.map((d, i) => (
            <button
              key={d.id}
              disabled={!d.alive || !myTurn}
              onClick={() => pick(d.id)}
              data-disc-btn={d.id}
              className={`sticker-sm font-display h-12 w-12 text-2xl font-black transition ${!d.alive ? "bg-night-3 text-cream/30 line-through" : chosen?.id === d.id ? "text-ink" : "bg-night-2 text-cream"}`}
              style={chosen?.id === d.id && d.alive ? { background: seatColor(seat) } : undefined}
            >
              {i + 1}
            </button>
          ))}
        </div>
      </div>
      {!myTurn && (g.phase === "aim" || g.phase === "volley") && <div className="py-4 text-center text-lg font-bold text-cream/60">{g.phase === "volley" ? "🤫 Нікому не кажи, куди ціль" : "Поки не твій хід — постав на чужий удар 👇"}</div>}
      {chosen && (myTurn || (g.phase !== "aim" && g.phase !== "volley")) && (
        <AimPad
          color={seatColor(seat)}
          label={AVATARS[me.avatar]?.emoji}
          resetKey={`${turnKey}-${chosen.id}`}
          initial={towardCenter(chosen)}
          enabled={myTurn}
          flip={kind === "mirror"}
          maxPower={kind === "weak" ? CHAPAEV_TWIST_FX.weak : 1}
          onAim={(a) => room.send(GameMsg.Action, { t: "aim", disc: chosen.id, dx: a.dx, dy: a.dy, power: a.power })}
          onShoot={(a) => room.send(GameMsg.Action, { t: "shoot", disc: chosen.id, dx: a.dx, dy: a.dy, power: a.power })}
        />
      )}
      {kind === "mirror" && <p className="text-center text-sm font-bold text-cream/70">🙃 Шашка полетить навпаки — стрілка показує, куди насправді</p>}
    </div>
  );
}
