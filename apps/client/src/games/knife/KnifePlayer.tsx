import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, KNIFE, KNIFE_FOODS, KNIFE_POINTS, KNIFE_TWISTS, type KnifePrivate, type KnifePublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { Joystick } from "../../components/Joystick";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Cubelet } from "./Cubelet";
import { Crumbs } from "./KnifeHost";

export function KnifePlayer({ room, state, players, me, priv }: PlayerGameProps<KnifePrivate>) {
  const g = useGamePublic<KnifePublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv || !g.order.includes(me.id)) return <Watch room={room} emoji="🔪" title="Дивись на екран" text="На столі вже тісно. Наступна подача за участі тебе!" />;
  const food = KNIFE_FOODS[priv.food];

  if (g.phase === "intro")
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center" data-testid="knife-me">
        <Cubelet food={priv.food} size={190} />
        <h2 className="font-display text-3xl font-black">Сьогодні ти — {food.title.toLowerCase()}</h2>
        <p className="max-w-[32ch] text-lg leading-snug font-bold text-cream/80">Ноги біжать самі. Джойстик водить уліво-вправо, кнопка — стрибок. Бережи тіло: бали дають за те, що лишиться.</p>
      </div>
    );
  if (g.phase === "roundEnd" && g.result) {
    const r = g.result;
    const left = r.body[me.id] ?? 0;
    const text = !left
      ? "Від тебе лишилися крихти. Голуби дякують"
      : !r.win
        ? "Шеф вистояв. Тебе подадуть із соусом"
        : left >= 99
          ? "Жодного зрізу! Можна назад у вітрину"
          : left >= 60
            ? "Майже цілий шмат. З вітрини, але зі знижкою"
            : left >= 30
              ? "Порція дієтична, зате горда"
              : "На один зуб, але до шефа дійшло";
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center select-none">
        {left ? <Cubelet food={priv.food} cuts={r.cuts[me.id]} mood={r.win ? "win" : "hurt"} size={190} /> : <Crumbs food={priv.food} size={150} />}
        <p className="font-display text-5xl font-black tabular-nums">{left}%</p>
        <p className="max-w-[28ch] text-lg leading-snug font-bold text-cream/80">{text}</p>
        <p className="font-display rounded-xl bg-sun px-4 py-1 text-3xl font-black text-ink">+{r.gained[me.id] ?? 0}</p>
      </div>
    );
  }
  return <Controller room={room} g={g} priv={priv} />;
}

function Controller({ room, g, priv }: { room: Room; g: KnifePublic; priv: KnifePrivate }) {
  useWakeLock();
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (p.alive && !priv.alive) buzz([200, 60, 300]);
    else if (priv.body < p.body) buzz([110, 30, 60]);
    else if (priv.body > p.body || (!p.shield && priv.shield)) buzz([20, 30, 20]);
    else if (priv.hits > p.hits) buzz(40);
    else if (!p.edge && priv.edge) buzz([40, 40, 40]);
    prev.current = priv;
  }, [priv]);
  const food = KNIFE_FOODS[priv.food];
  const twist = g.twist && KNIFE_TWISTS[g.twist];
  const note = !g.live
    ? { t: twist ? twist.title : "Приготуйся", s: twist ? twist.text : `Ти — ${food.title.toLowerCase()}. Знайди себе на ТВ`, c: "bg-cream text-ink" }
    : !priv.alive
      ? { t: "Тепер ти муха", s: `Літай і штовхай живих під ніж: +${KNIFE_POINTS.fly * g.mult} за кожен зріз`, c: "bg-night-2 text-cream" }
      : priv.edge
        ? { t: "Стрибай шефові в лоб!", s: "Стань навпроти нього, у жовту смугу", c: "bg-sun text-ink" }
        : priv.shield
          ? { t: "На тобі кришка", s: "Одну хвилю витримає", c: "bg-lime text-ink" }
          : priv.body < 35
            ? { t: "Лишилося небагато", s: `Менше ніж ${Math.round(KNIFE.crumble * 100)}% — і розсиплешся. Шукай рис`, c: "bg-buoy text-white" }
            : { t: `Цілого тіла: ${priv.body}%`, s: "Блакитну обходь, жовту стрибай, під червоною стій", c: "bg-night-2 text-cream" };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <div className={`sticker-sm flex items-center gap-3 py-2 pr-4 pl-2 ${note.c}`} data-testid="knife-note">
        {priv.alive ? <Cubelet food={priv.food} cuts={priv.cuts} size={92} /> : <Crumbs food={priv.food} size={76} />}
        <div className="min-w-0 flex-1">
          <div className="font-display text-xl leading-tight font-black">{note.t}</div>
          <div className="mt-0.5 text-sm leading-snug font-bold">{note.s}</div>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={food.color} label={null} className="w-[54%] max-w-[min(20rem,52dvh)]" />
        <JumpButton room={room} live={g.live} priv={priv} />
      </div>
    </div>
  );
}

/** Одна велика кнопка: стрибок, удар лобом або мушиний штурхан */
function JumpButton({ room, live, priv }: { room: Room; live: boolean; priv: KnifePrivate }) {
  const [down, setDown] = useState(false);
  const label = !priv.alive ? (priv.buzz ? "Штовхай!" : "Дзз…") : priv.edge ? "Лобом!" : "Стрибок";
  const color = !priv.alive ? (priv.buzz ? "#7a4fc0" : "#4a4458") : priv.edge ? "#d8342a" : "#1f7a5c";
  return (
    <button
      data-testid="knife-jump"
      disabled={!live}
      onPointerDown={() => {
        setDown(true);
        buzz(12);
        room.send(GameMsg.Action, { t: "jump" });
      }}
      onPointerUp={() => setDown(false)}
      onPointerCancel={() => setDown(false)}
      onPointerLeave={() => setDown(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`grid aspect-square w-[42%] max-w-[min(15rem,42dvh)] touch-none place-items-center rounded-full border-[5px] border-ink text-white ${live ? "" : "opacity-50"} ${down ? "translate-y-1" : "shadow-[0_7px_0_var(--color-ink)]"}`}
      style={{ background: color }}
    >
      <span className="font-display px-1 text-center text-xl leading-tight font-black">{label}</span>
    </button>
  );
}
