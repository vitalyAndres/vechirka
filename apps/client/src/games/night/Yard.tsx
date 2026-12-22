/** Нічне подвір'я: темрява, у якій світять лише свічки. На телефоні — та сама карта, але маленька */
import { useEffect, useId } from "react";
import {
  AVATARS,
  NIGHT_YARD_H as H,
  NIGHT_YARD_W as W,
  nightWalk,
  type NightDir,
  type NightPos,
  type NightPublic,
  type NightYardPublic,
} from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";
import { sfx } from "../../lib/sfx";
import { useFrame, useServerClock } from "../quiz/clock";
import { MaraShape } from "./art";

const C = 80;
const at = ([x, y]: NightPos): [number, number] => [x * C + C / 2, y * C + C / 2];

function Ground({ yard }: { yard: NightYardPublic }) {
  return (
    <>
      <path d={`M0 0H${W * C}V${H * C}H0z`} fill="#27392c" />
      {Array.from({ length: 90 }, (_, i) => {
        const x = (i * 137.5) % (W * C);
        const y = (i * 91.3) % (H * C);
        return <path key={i} d={`M${x} ${y}q2 -9 -3 -13M${x + 3} ${y}q1 -8 6 -11`} stroke="#3f5a43" strokeWidth="2" fill="none" />;
      })}
      {yard.cells.flatMap((row, y) => [...row].map((c, x) => (c === "." ? null : <Thing key={`${x}-${y}`} c={c} x={x} y={y} />)))}
      {/* Ворота */}
      <g transform={`translate(${yard.gate[0] * C} ${yard.gate[1] * C})`}>
        <path d="M-6 -44H86V124H-6z" fill="#f2a93b" opacity="0.16" />
        <path d="M6 -26V106M78 -26V106" stroke="#6a4f37" strokeWidth="13" />
        <path d="M-6 -24H90" stroke="#8a6a49" strokeWidth="13" strokeLinecap="round" />
        <path d="M34 -40q2 -20 16 -18q0 -10 8 -6q8 2 4 12q6 14 -8 20q-14 2 -20 -8z" fill="#a3271f" />
      </g>
    </>
  );
}

function Thing({ c, x, y }: { c: string; x: number; y: number }) {
  const [cx, cy] = at([x, y]);
  const flip = (x * 7 + y * 3) % 2 ? -1 : 1;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${flip} 1)`} strokeLinecap="round">
      {c === "t" && (
        <>
          <path d="M0 38V-6M0 8L-20 -16M0 0L18 -22M-10 -4L-26 -2M9 -11L8 -34M0 -6L-6 -34" stroke="#0e1512" strokeWidth="8" fill="none" />
          <ellipse cy="38" rx="20" ry="5" fill="#16211a" />
        </>
      )}
      {c === "g" && (
        <>
          <path d="M-22 38Q0 24 22 38z" fill="#1a251e" />
          <path d="M-5 34V-30H5V34zM-19 -16H19V-6H-19z" fill="#8b9a90" stroke="#1a2320" strokeWidth="3" />
        </>
      )}
      {c === "h" && (
        <>
          <path d="M-32 36Q-28 -20 0 -34Q28 -20 32 36z" fill="#8a7038" stroke="#2f2612" strokeWidth="3" />
          <path d="M-14 28Q-10 0 -4 -20M10 28Q8 0 4 -18M-24 30L-18 8M24 30L18 6" stroke="#5e4a20" strokeWidth="3" fill="none" />
        </>
      )}
      {c === "f" && <path d="M-30 36V-14M-10 36V-20M10 36V-14M30 36V-20M-38 2H38M-38 22H38" stroke="#5a4530" strokeWidth="7" fill="none" />}
    </g>
  );
}

function Lantern({ p }: { p: NightPos }) {
  const [x, y] = at(p);
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-7 22V-2q7 -4 14 0V22z" fill="#f3e6c4" />
      <path d="M0 -28c7 9 7 17 0 23c-7 -6 -7 -14 0 -23z" fill="#f2a93b" />
    </g>
  );
}

export function YardTv({ g, players }: { g: NightPublic; players: PlayerView[] }) {
  const y = g.yard!;
  const now = useServerClock(g.serverNow);
  const moving = g.phase === "move" && y.frames.length > 0;
  useFrame(moving);
  const mask = useId();
  // Кадр ходи: нульовий — де стояли, далі по кроку
  const t = moving ? Math.max(0, (now() - y.moveAt) / y.stepMs) : 0;
  const k = moving ? Math.min(y.frames.length - 1, Math.floor(t)) : 0;
  const part = moving ? Math.min(1, (t - k) * 1.35) : 0;
  const from = moving ? y.frames[k] : null;
  const to = moving ? y.frames[Math.min(y.frames.length - 1, k + 1)] : null;
  const pos = from?.pos ?? y.pos;
  const flames = from?.flames ?? g.flames;

  /** Між кадрами фігура їде; кого відкинуло на цвинтар — стрибає */
  const spot = (id: string): [number, number] => {
    const a = pos[id];
    const b = to?.pos[id] ?? a;
    const far = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 1;
    const [ax, ay] = at(a);
    const [bx, by] = at(far ? a : b);
    return [ax + (bx - ax) * part, ay + (by - ay) * part];
  };
  const maraFrom = at(from?.mara ?? y.mara);
  const maraTo = at(to?.mara ?? y.mara);
  const mara: [number, number] = [maraFrom[0] + (maraTo[0] - maraFrom[0]) * part, maraFrom[1] + (maraTo[1] - maraFrom[1]) * part];
  // Ліхтар, підібраний на цьому ході, лежить, поки до нього не дійшли
  const taken = moving ? y.frames.slice(k + 1).flatMap((f) => f.events.flatMap((e) => (e.t === "lantern" && f.pos[e.id] ? [f.pos[e.id]] : []))) : [];
  const lanterns = [...y.lanterns, ...taken];
  const folk = players.filter((p) => pos[p.id]);
  const events = moving ? y.frames.slice(1, k + 1).flatMap((f) => f.events) : [];

  const heard = events.length;
  useEffect(() => {
    const e = events[heard - 1];
    if (!e) return;
    if (e.t === "hit" || e.t === "swap") sfx.growl();
    if (e.t === "lantern") sfx.pickup();
    if (e.t === "gate") sfx.ding();
    if (e.t === "garlic") sfx.shieldHit();
  }, [heard]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (g.phase !== "plan") return;
    const id = setInterval(() => sfx.heartbeat(0.16), 1500);
    return () => clearInterval(id);
  }, [g.phase]);

  const flash = g.phase === "plan" && y.flash;
  return (
    <svg viewBox={`-24 -46 ${W * C + 48} ${H * C + 78}`} className="h-full w-full" data-testid="yard">
      <defs>
        <radialGradient id={`${mask}g`}>
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0.8" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width={W * C} height={H * C}>
          <path d={`M0 0H${W * C}V${H * C}H0z`} fill={flash ? "#999" : "#2a2a2a"}>
            {flash && <animate attributeName="fill" values="#fff;#444;#fff;#777;#4a4a4a" dur="1.1s" fill="freeze" />}
          </path>
          <circle cx={at(y.gate)[0]} cy={at(y.gate)[1]} r="130" fill={`url(#${mask}g)`} />
          {lanterns.map((l) => (
            <circle key={l.join()} cx={at(l)[0]} cy={at(l)[1]} r="70" fill={`url(#${mask}g)`} />
          ))}
          {folk
            .filter((p) => flames[p.id] > 0)
            .map((p) => {
              const [x, yy] = spot(p.id);
              return <circle key={p.id} cx={x} cy={yy} r={105 + flames[p.id] * 34} fill={`url(#${mask}g)`} />;
            })}
        </mask>
      </defs>
      <path d={`M0 0H${W * C}V${H * C}H0z`} fill="#050808" />
      <g mask={`url(#${mask})`}>
        <Ground yard={y} />
        {lanterns.map((l) => (
          <Lantern key={l.join()} p={l} />
        ))}
        <g transform={`translate(${mara[0]} ${mara[1]})`}>
          <g transform="scale(1.15)">
            <MaraShape />
          </g>
        </g>
      </g>
      {/* Самі очі часом видно й без світла */}
      <g transform={`translate(${mara[0]} ${mara[1]})`}>
        <g className="nt-blink" opacity="0.75">
        <circle cx="-3.800" cy="-34.500" r="2.500" fill="#fff" />
        <circle cx="3.800" cy="-34.500" r="2.500" fill="#fff" />
        </g>
      </g>
      {folk.map((p, i) => {
        const [x, yy] = spot(p.id);
        const mates = folk.filter((o) => pos[o.id].join() === pos[p.id].join());
        const n = mates.indexOf(p);
        const off = mates.length > 1 ? [(n - (mates.length - 1) / 2) * 24, (n % 2) * 10] : [0, 0];
        return <Pawn key={p.id} p={p} x={x + off[0]} y={yy + off[1]} flames={flames[p.id]} seed={i} />;
      })}
      {events.slice(-3).map((e, i) => {
        if (e.t === "gate" || e.t === "lantern") return null;
        const p = y.frames[k].pos[e.t === "swap" ? e.ghost : e.id];
        if (!p) return null;
        const [x, yy] = at(p);
        const word = e.t === "swap" ? "забирає свічку!" : e.t === "garlic" ? "часник!" : e.dead ? "згасло" : "мінус вогник";
        return (
          <text key={i} x={Math.min(W * C - 130, Math.max(130, x))} y={Math.max(30, yy - 48)} textAnchor="middle" fontFamily="var(--serif)" fontWeight="900" fontSize="32" fill={e.t === "garlic" ? "#f3e6c4" : "#ff7a5c"} stroke="#050808" strokeWidth="7" paintOrder="stroke">
            {word}
          </text>
        );
      })}
    </svg>
  );
}

function Pawn({ p, x, y, flames, seed, me }: { p: PlayerView; x: number; y: number; flames: number; seed: number; me?: boolean }) {
  const a = AVATARS[p.avatar] ?? AVATARS[0];
  const ghost = flames <= 0;
  return (
    <g transform={`translate(${x} ${y})`} opacity={ghost ? 0.72 : 1}>
      {ghost ? (
        <path className="nt-float" d="M-25 34V-4Q-25 -31 0 -31Q25 -31 25 -4V34L15 25L6 34L-3 25L-13 34z" fill="#cfe0d8" opacity="0.8" />
      ) : (
        <circle r="25" fill={a.color} stroke={me ? "#ffdf9c" : "#0a0d0e"} strokeWidth="4" />
      )}
      <text textAnchor="middle" y={ghost ? 8 : 10} fontSize={ghost ? 24 : 29} style={ghost ? { filter: "grayscale(1)" } : undefined}>
        {a.emoji}
      </text>
      {!ghost &&
        Array.from({ length: flames }, (_, i) => (
          <path key={i} className="nt-fire" d={`M${(i - (flames - 1) / 2) * 13} -44c5 7 5 13 0 17c-5 -4 -5 -10 0 -17z`} fill="#f2a93b" style={{ transformOrigin: "0 -27px", animationDelay: `${-seed * 0.3 - i * 0.2}s` }} />
        ))}
      <text textAnchor="middle" y="46" fontSize="17" fontWeight="700" fill={ghost ? "#b9ccc4" : "#f3e6c4"} stroke="#050808" strokeWidth="4" paintOrder="stroke">
        {p.name.length > 10 ? `${p.name.slice(0, 9)}…` : p.name}
      </text>
    </g>
  );
}

/** Карта на телефоні: стіни, ворота, свічки й твій шлях. Мари тут немає — вона на ТВ */
export function YardMap({ yard, me, plan, ghost, players, flames }: { yard: NightYardPublic; me: PlayerView; plan: NightDir[]; ghost: boolean; players: PlayerView[]; flames: Record<string, number> }) {
  const from = yard.pos[me.id];
  const path = from ? nightWalk(yard.cells, from, plan, ghost) : [];
  // Вікно навколо гравця: на вузькому екрані вся карта була б замалою
  const span = 9;
  const left = from ? Math.max(0, Math.min(W - span, from[0] - 3)) : 0;
  const end = path[path.length - 1];
  return (
    <svg viewBox={`${left * C} 0 ${span * C} ${H * C}`} className="w-full rounded-lg" style={{ transition: "none", maxHeight: "34dvh" }} data-testid="yard-map">
      <Ground yard={yard} />
      {yard.lanterns.map((l) => (
        <Lantern key={l.join()} p={l} />
      ))}
      {players.map((p) => {
        const o = yard.pos[p.id];
        if (!o || p.id === me.id) return null;
        return <Pawn key={p.id} p={p} x={at(o)[0]} y={at(o)[1]} flames={flames[p.id] > 0 ? 1 : 0} seed={0} />;
      })}
      {path.length > 1 && <path d={path.map((p, i) => `${i ? "L" : "M"}${at(p).join(" ")}`).join("")} stroke="#f2a93b" strokeWidth="9" strokeDasharray="4 17" strokeLinecap="round" fill="none" />}
      {end && path.length > 1 && <circle cx={at(end)[0]} cy={at(end)[1]} r="27" fill="none" stroke="#f2a93b" strokeWidth="5" />}
      {from && <Pawn p={me} x={at(from)[0]} y={at(from)[1]} flames={flames[me.id]} seed={0} me />}
    </svg>
  );
}
