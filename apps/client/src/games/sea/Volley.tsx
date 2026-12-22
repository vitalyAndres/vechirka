/** Залп на ТВ: снаряди летять дугами, падають у воду, рвуться об палуби */
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { SeaPublic, SeaShotResult, SeaShotView } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { U } from "./art";
import { seaColor } from "./SeaMap";

/** Скільки снарядів уже впало (за годинником сервера) */
export function useLanded(g: SeaPublic | null) {
  const [step, setStep] = useState(0);
  const key = g?.phase === "resolve" ? g.round : 0;
  useEffect(() => {
    setStep(0);
    if (!g || !key || !g.timer) return;
    const passed = g.serverNow - (g.timer.endsAt - g.timer.duration);
    const ids = g.shots.map((s, i) =>
      window.setTimeout(
        () => {
          setStep(i + 1);
          sound(s);
        },
        Math.max(0, s.at - passed),
      ),
    );
    return () => ids.forEach(clearTimeout);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return key ? step : 0;
}

function sound(s: SeaShotView) {
  const has = (r: SeaShotResult) => s.results.includes(r);
  if (s.move) return;
  if (s.card === "radar") return sfx.ding();
  if (has("sunk")) {
    sfx.boom();
    sfx.horn();
  } else if (has("hit") || has("own")) sfx.cannon();
  else if (has("merchant")) sfx.crack();
  else if (has("mine")) sfx.boom();
  else if (has("treasure")) sfx.coin();
  else if (has("shield")) sfx.shieldHit();
  else sfx.splash();
}

/** Перший снаряд, що влучив у клітинку: до нього море мовчить */
export function firstShots(g: SeaPublic) {
  const first = new Map<number, number>();
  g.shots.forEach((s, i) => s.cells.forEach((c, k) => s.results[k] !== "repeat" && s.results[k] !== "merchant" && !first.has(c) && first.set(c, i)));
  return first;
}

export function Volley({ g, step }: { g: SeaPublic; step: number }) {
  const w = g.size * U;
  const xy = (c: number) => [(c % g.size) * U + U / 2, Math.floor(c / g.size) * U + U / 2] as const;
  const flight = Math.min(...g.shots.map((s) => s.at)) / 1000;
  const ids = Object.keys(g.colors);
  return (
    <>
      {g.shots.map((s, i) => {
        if (s.move) return null;
        const color = seaColor(g.colors, s.by);
        const delay = s.at / 1000 - flight;
        const sy = ((ids.indexOf(s.by) + 0.5) / ids.length) * w;
        if (s.card === "radar") {
          const [x, y] = xy(s.aimed[Math.floor(s.aimed.length / 2)]);
          return <motion.circle key={i} cx={x} cy={y} fill="none" stroke={color} strokeWidth={5} initial={{ r: 0, opacity: 0 }} animate={{ r: [0, 62, 62], opacity: [0, 0.9, 0] }} transition={{ delay, duration: flight * 1.3 }} />;
        }
        if (s.card === "torpedo") {
          const [x, y] = xy(s.aimed.at(-1)!);
          return (
            <g key={i}>
              <motion.path d={`M0 ${y}H${x}`} stroke="var(--sea-foam)" strokeWidth={9} strokeDasharray="3 9" fill="none" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: [0, 0.6, 0.6, 0] }} transition={{ delay, duration: flight }} />
              <motion.g initial={{ x: -30, opacity: 0 }} animate={{ x, opacity: [0, 1, 1, 0] }} transition={{ delay, duration: flight, ease: "easeIn", opacity: { delay, duration: flight, times: [0, 0.05, 0.96, 1] } }}>
                <rect x={-20} y={y - 6} width={32} height={12} rx={6} fill={color} stroke="#07141f" strokeWidth={2.400} />
              </motion.g>
            </g>
          );
        }
        return s.cells.map((c, k) => {
          const [x, y] = xy(c);
          const sx = w + 24;
          const top = Math.min(sy, y) - 60 - Math.abs(sx - x) * 0.16;
          const t = { delay: delay + k * 0.05, duration: flight };
          return (
            <motion.circle
              key={`${i}-${k}`}
              fill={color}
              stroke="#07141f"
              strokeWidth={2.400}
              initial={{ cx: sx, cy: sy, r: 5, opacity: 0 }}
              animate={{ cx: x, cy: [sy, top, y], r: [5, 13, 5], opacity: [0, 1, 1, 0] }}
              transition={{ ...t, ease: "linear", cy: { ...t, times: [0, 0.48, 1], ease: ["easeOut", "easeIn"] }, r: { ...t, times: [0, 0.48, 1] }, opacity: { ...t, times: [0, 0.03, 0.97, 1] } }}
            />
          );
        });
      })}
      {g.shots.slice(0, step).map((s, i) =>
        s.move || s.card === "radar" ? null : (
          <g key={`hit-${i}`}>
            {s.cells.map((c, k) => (
              <Impact key={k} at={xy(c)} res={s.results[k]} color={seaColor(g.colors, s.by)} />
            ))}
            {s.points !== 0 && s.cells.length > 0 && <Points w={w} row={stackOf(g.shots, i)} at={xy(main(s))} pts={s.points} color={seaColor(g.colors, s.by)} />}
          </g>
        ),
      )}
    </>
  );
}

/** Котрий це за ліком напис над тією самою клітинкою: щоб бали не лягали один на одного */
const main = (s: SeaShotView) => s.cells[Math.max(0, s.results.findIndex((r) => r === "sunk" || r === "hit"))];
const stackOf = (shots: SeaShotView[], i: number) => shots.slice(0, i).filter((s) => s.points !== 0 && s.cells.length > 0 && main(s) === main(shots[i])).length;

function Impact({ at: [x, y], res, color }: { at: readonly [number, number]; res: SeaShotResult; color: string }) {
  if (res === "miss" || res === "repeat" || res === "treasure")
    return (
      <g fill="none" stroke="var(--sea-foam)">
        {[0, 0.12, 0.26].map((d, i) => (
          <motion.circle key={i} cx={x} cy={y} strokeWidth={3.400 - i} initial={{ r: 3, opacity: 0.95 }} animate={{ r: 30 - i * 5, opacity: 0 }} transition={{ duration: 0.8, delay: d, ease: "easeOut" }} />
        ))}
        {[-0.9, -0.35, 0.3, 0.85].map((a, i) => (
          <motion.circle key={`d${i}`} r={3.200} fill="var(--sea-foam)" stroke="none" initial={{ cx: x, cy: y, opacity: 1 }} animate={{ cx: x + a * 24, cy: [y, y - 30 + Math.abs(a) * 10, y + 2], opacity: [1, 1, 0] }} transition={{ duration: 0.55 }} />
        ))}
      </g>
    );
  if (res === "shield")
    return <motion.circle cx={x} cy={y} fill="none" stroke="#8fd6ff" strokeWidth={6} initial={{ r: 12, opacity: 1 }} animate={{ r: 40, opacity: 0 }} transition={{ duration: 0.7 }} />;
  const big = res === "sunk" || res === "mine";
  return (
    <g>
      <motion.circle cx={x} cy={y} fill="#fff3c4" initial={{ r: 6, opacity: 1 }} animate={{ r: big ? 62 : 36, opacity: 0 }} transition={{ duration: big ? 0.6 : 0.4 }} />
      <motion.circle cx={x} cy={y} fill="none" stroke={res === "own" ? "#fff" : color} strokeWidth={big ? 9 : 6} initial={{ r: 10, opacity: 1 }} animate={{ r: big ? 96 : 52, opacity: 0 }} transition={{ duration: big ? 0.95 : 0.65, ease: "easeOut" }} />
      {Array.from({ length: big ? 12 : 7 }, (_, i) => {
        const a = (i / (big ? 12 : 7)) * Math.PI * 2 + 0.4;
        const d = (big ? 66 : 40) * (0.7 + ((i * 37) % 10) / 22);
        return <motion.rect key={i} width={7} height={5} fill={i % 3 ? "#ff8a2b" : "#2b2320"} initial={{ x, y, opacity: 1, rotate: 0 }} animate={{ x: x + Math.cos(a) * d, y: [y, y + Math.sin(a) * d - 14, y + Math.sin(a) * d + 10], opacity: [1, 1, 0], rotate: 240 }} transition={{ duration: big ? 0.95 : 0.7, ease: "easeOut" }} />;
      })}
    </g>
  );
}

function Points({ at: [x0, y], w, row, pts, color }: { w: number; row: number; at: readonly [number, number]; pts: number; color: string }) {
  const x = Math.min(w - 44, Math.max(44, x0));
  return (
    <motion.text
      textAnchor="middle"
      className="font-display"
      fontSize={27}
      fontWeight={900}
      fill={pts > 0 ? color : "#ff6a5a"}
      stroke="#07141f"
      strokeWidth={6}
      paintOrder="stroke"
      initial={{ x, y: Math.max(28, y - 8) + row * 27, opacity: 0 }}
      animate={{ x, y: Math.max(20, y - 34) + row * 27, opacity: [0, 1, 1, 0] }}
      transition={{ duration: 2.2, opacity: { duration: 2.2, times: [0, 0.08, 0.75, 1] } }}
    >
      {pts > 0 ? `+${pts}` : `−${-pts}`}
    </motion.text>
  );
}
