import { useId, useMemo, type CSSProperties } from "react";
import { KNIFE_FOODS, knifeUnpack, type V3 } from "@vechirka/shared";
import { softBody } from "./body";
import { faced, pic, skin, type Mood } from "./skin";

const YAW = 0.42;
const TILT = 0.36;
const [cy, sy, ct, st] = [Math.cos(YAW), Math.sin(YAW), Math.cos(TILT), Math.sin(TILT)];
/** Дивимось на обличчя трохи збоку й згори */
const see = ([x, y, z]: V3): [number, number] => [x * cy - z * sy, -(y * ct + (x * sy + z * cy) * st)];
/** Бік → як лягає картинка: точка й дві осі (u вправо, v вниз) */
const AXES: Record<number, [V3, V3, V3]> = {
  5: [[-0.5, 0.5, -0.5], [1, 0, 0], [0, -1, 0]],
  1: [[-0.5, 0.5, 0.5], [0, 0, -1], [0, -1, 0]],
  0: [[0.5, 0.5, -0.5], [0, 0, 1], [0, -1, 0]],
  2: [[-0.5, 0.5, 0.5], [1, 0, 0], [0, 0, -1]],
};
const SHADE: Record<number, string> = { 5: "#0000", 0: "#1b142038", 1: "#1b142038", 2: "#ffffff30", 6: "#ffffff2e", [-1]: "#0000" };

/** Портрет: той самий кубик із тими самими зрізами, намальований тушшю */
export function Cubelet({ food, cuts = [], mood = "run", size = 96, className = "", style }: { food: number; cuts?: number[]; mood?: Mood; size?: number | string; className?: string; style?: CSSProperties }) {
  const id = useId();
  const key = cuts.join();
  const faces = useMemo(() => {
    const look = (p: V3) => p;
    return softBody(knifeUnpack(cuts))
      .map((f) => ({ side: f.side, p: f.pts.map(look).map(see), pts: f.pts }))
      .filter(({ p }) => {
        // На екрані лише ті боки, що дивляться на нас
        let a = 0;
        for (let i = 0; i < p.length; i++) a += p[i][0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * p[i][1];
        return a > 1e-5;
      });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const f = KNIFE_FOODS[food] ?? KNIFE_FOODS[0];
  const img = (href: string, m: string) => <image href={href} width={1} height={1} preserveAspectRatio="none" transform={m} />;
  const matrix = ([o, u, v]: [V3, V3, V3]) => {
    const a = see(o);
    const b = see([o[0] + u[0], o[1] + u[1], o[2] + u[2]]);
    const c = see([o[0] + v[0], o[1] + v[1], o[2] + v[2]]);
    return `matrix(${[b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], a[0], a[1]].map((n) => n.toFixed(4)).join(" ")})`;
  };
  return (
    <svg viewBox="-0.78 -0.8 1.56 1.6" width={size} height={size} className={`shrink-0 ${className}`} style={style} aria-hidden data-cuts={cuts.length / 4}>
      {faces.map((q, i) => {
        const d = q.p.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join(" ");
        const axes = AXES[q.side];
        return (
          <g key={i}>
            <clipPath id={`${id}-${i}`}>
              <polygon points={d} />
            </clipPath>
            <polygon points={d} fill={q.side === -1 ? f.inside : f.color} />
            <g clipPath={`url(#${id}-${i})`}>
              {axes && img(pic(q.side === 5 ? `${food}-${mood}` : `${food}-out`, q.side === 5 ? faced(food, mood) : skin(food, "out")), matrix(axes))}
              {q.side === -1 && img(pic(`${food}-in`, skin(food, "in")), "translate(-0.8 -0.8) scale(1.6)")}
              <polygon points={d} fill={SHADE[q.side]} />
            </g>
            <polygon points={d} fill="none" stroke="#1b1420" strokeWidth={q.side === 6 ? 0 : 0.028} strokeLinejoin="round" />
          </g>
        );
      })}
    </svg>
  );
}
