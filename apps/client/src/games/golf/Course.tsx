import { AVATARS, GOLF, GOLF_COLORS, GOLF_TWIST_FX, spinnerAngles, type GolfCourse, type GolfSpinner, type GolfTwist, type Pt } from "@vechirka/shared";

export const W = GOLF.width;
export const H = GOLF.height;
export const ballColor = (i: number) => GOLF_COLORS[i % GOLF_COLORS.length];
const pts = (p: Pt[]) => p.map(([x, y]) => `${x},${y}`).join(" ");
const PORTAL_COLORS = ["#b37feb", "#ff9c3d"];

/** Межі лунки з запасом під борт */
export function courseBox(course: GolfCourse) {
  const xs = course.shape.map((p) => p[0]);
  const ys = course.shape.map((p) => p[1]);
  const pad = 40;
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
}

export function holeScaleOf(twist: GolfTwist | null | undefined) {
  if (twist?.kind === "bigHole") return GOLF_TWIST_FX.bigHole;
  if (twist?.kind === "tinyHole") return GOLF_TWIST_FX.tinyHole;
  return 1;
}

/** Поле лунки в координатах гри (0…1600 × 0…1000). Малюється всередині <svg> */
export function CourseArt({ course, twist, idPrefix }: { course: GolfCourse; twist?: GolfTwist | null; idPrefix: string }) {
  const holeR = GOLF.holeR * holeScaleOf(twist);
  const [hx, hy] = course.hole;
  return (
    <g>
      <defs>
        <pattern id={`${idPrefix}-grass`} width="80" height="80" patternUnits="userSpaceOnUse">
          <rect width="80" height="80" fill="#3fae5a" />
          <rect width="40" height="80" fill="#46b862" />
        </pattern>
        <pattern id={`${idPrefix}-sand`} width="24" height="24" patternUnits="userSpaceOnUse">
          <rect width="24" height="24" fill="#f3d38b" />
          <circle cx="6" cy="7" r="2" fill="#d9b25f" />
          <circle cx="17" cy="16" r="2" fill="#d9b25f" />
        </pattern>
        <pattern id={`${idPrefix}-ice`} width="90" height="90" patternUnits="userSpaceOnUse">
          <rect width="90" height="90" fill="#bfe9fb" />
          <path d="M10 70 L40 40 M50 85 L85 50 M8 30 L22 16" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
        </pattern>
        <pattern id={`${idPrefix}-water`} width="60" height="30" patternUnits="userSpaceOnUse">
          <rect width="60" height="30" fill="#2f86d6" />
          <path d="M0 18 Q15 8 30 18 T60 18" stroke="#8fd0ff" strokeWidth="4" fill="none" opacity="0.7" />
        </pattern>
      </defs>
      {/* Борт: тінь і дерев'яна рамка */}
      <polygon points={pts(course.shape)} fill="#0d0720" opacity={0.35} transform="translate(8 12)" />
      <polygon points={pts(course.shape)} fill={`url(#${idPrefix}-grass)`} stroke="#6b3d1b" strokeWidth={22} strokeLinejoin="round" />
      <polygon points={pts(course.shape)} fill="none" stroke="#0d0720" strokeWidth={4} strokeLinejoin="round" />
      {(course.slopes ?? []).map((s, i) => (
        <g key={`sl${i}`}>
          <polygon points={pts(s.poly)} fill="#ffffff" opacity={0.1} />
          <SlopeArrows poly={s.poly} ax={s.ax} ay={s.ay} />
        </g>
      ))}
      {(course.ice ?? []).map((p, i) => (
        <polygon key={`i${i}`} points={pts(p)} fill={`url(#${idPrefix}-ice)`} stroke="#7cc7e8" strokeWidth={4} />
      ))}
      {(course.sand ?? []).map((p, i) => (
        <polygon key={`s${i}`} points={pts(p)} fill={`url(#${idPrefix}-sand)`} stroke="#c99a42" strokeWidth={4} />
      ))}
      {(course.water ?? []).map((p, i) => (
        <polygon key={`w${i}`} points={pts(p)} fill={`url(#${idPrefix}-water)`} stroke="#1b5fa3" strokeWidth={4} />
      ))}
      {twist?.kind === "ice" && <polygon points={pts(course.shape)} fill="#c9f0ff" opacity={0.5} />}
      {(course.walls ?? []).map(([x1, y1, x2, y2], i) => (
        <line key={`wl${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#6b3d1b" strokeWidth={16} strokeLinecap="round" />
      ))}
      {(course.portals ?? []).map((p, i) =>
        [p.a, p.b].map(([x, y], k) => (
          <g key={`p${i}${k}`}>
            <circle cx={x} cy={y} r={GOLF.portalR} fill="#0d0720" stroke={PORTAL_COLORS[i % 2]} strokeWidth={8} />
            <circle cx={x} cy={y} r={GOLF.portalR - 12} fill="none" stroke={PORTAL_COLORS[i % 2]} strokeWidth={4} strokeDasharray="8 6">
              <animateTransform attributeName="transform" type="rotate" from={`0 ${x} ${y}`} to={`${k ? -360 : 360} ${x} ${y}`} dur="3s" repeatCount="indefinite" />
            </circle>
          </g>
        )),
      )}
      {(course.bumpers ?? []).map((b, i) => (
        <g key={`b${i}`}>
          <circle cx={b.x + 4} cy={b.y + 6} r={b.r} fill="#0d0720" opacity={0.3} />
          <circle cx={b.x} cy={b.y} r={b.r} fill="#ff4d4f" stroke="#0d0720" strokeWidth={5} />
          <circle cx={b.x} cy={b.y} r={b.r * 0.55} fill="#fff8ec" stroke="#0d0720" strokeWidth={3} />
        </g>
      ))}
      {twist?.kind === "magnet" && (
        <circle cx={hx} cy={hy} r={GOLF_TWIST_FX.magnetR} fill="none" stroke="#b37feb" strokeWidth={6} strokeDasharray="14 12" opacity={0.7}>
          <animate attributeName="r" values={`${GOLF_TWIST_FX.magnetR};${GOLF.holeR * 2};${GOLF_TWIST_FX.magnetR}`} dur="2s" repeatCount="indefinite" />
        </circle>
      )}
      {/* Ті */}
      <rect x={course.tee[0] - 50} y={course.tee[1] - 95} width={100} height={190} rx={18} fill="#ffffff" opacity={0.12} />
      {/* Лунка з прапорцем */}
      <circle cx={hx} cy={hy} r={holeR + 6} fill="#2a8a45" />
      <circle cx={hx} cy={hy} r={holeR} fill="#0d0720" data-hole="1" />
      <line x1={hx} y1={hy} x2={hx} y2={hy - 120} stroke="#fff8ec" strokeWidth={6} />
      <polygon points={`${hx},${hy - 120} ${hx + 64},${hy - 102} ${hx},${hy - 84}`} fill="#ff4d4f" stroke="#0d0720" strokeWidth={3} />
    </g>
  );
}

function SlopeArrows({ poly, ax, ay }: { poly: Pt[]; ax: number; ay: number }) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const a = (Math.atan2(ay, ax) * 180) / Math.PI;
  const out = [];
  for (let x = x1 + 75; x < x2; x += 150)
    for (let y = y1 + 80; y < y2; y += 160)
      out.push(
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${a})`} opacity={0.45}>
          <path d="M-26 -14 L0 0 L-26 14" fill="none" stroke="#fff8ec" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M-2 -14 L24 0 L-2 14" fill="none" stroke="#fff8ec" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        </g>,
      );
  return <>{out}</>;
}

/** Млин: лопаті малюються під кутом 0, поворот задає transform (кут — від годинника лунки) */
export function SpinnerArt({ s, clock, gRef }: { s: GolfSpinner; clock: number; gRef?: (el: SVGGElement | null) => void }) {
  const base = spinnerAngles(s, clock)[0];
  const T = GOLF.spinnerT;
  return (
    <g>
      <g ref={gRef} transform={`rotate(${(base * 180) / Math.PI} ${s.x} ${s.y})`} data-spinner="1">
        {Array.from({ length: s.arms }, (_, k) => {
          const deg = (k * 360) / s.arms;
          return (
            <g key={k} transform={`rotate(${deg} ${s.x} ${s.y})`}>
              <rect x={s.x + 4} y={s.y - T + 6} width={s.len} height={T * 2} rx={T} fill="#0d0720" opacity={0.3} />
              <rect x={s.x} y={s.y - T} width={s.len} height={T * 2} rx={T} fill="#fff8ec" stroke="#0d0720" strokeWidth={4} />
              <rect x={s.x + s.len * 0.35} y={s.y - T + 4} width={s.len * 0.25} height={T * 2 - 8} rx={3} fill="#ff4d4f" />
              <rect x={s.x + s.len * 0.75} y={s.y - T + 4} width={s.len * 0.18} height={T * 2 - 8} rx={3} fill="#ff4d4f" />
            </g>
          );
        })}
      </g>
      <circle cx={s.x} cy={s.y} r={T + 10} fill="#6b3d1b" stroke="#0d0720" strokeWidth={4} />
      <circle cx={s.x} cy={s.y} r={6} fill="#ffc53d" />
    </g>
  );
}

/** Стрілки вітру поверх поля */
export function WindArt({ wind }: { wind: { x: number; y: number } }) {
  const a = (Math.atan2(wind.y, wind.x) * 180) / Math.PI;
  const out = [];
  for (let x = 200; x < W; x += 400)
    for (let y = 180; y < H; y += 320)
      out.push(
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${a})`} opacity={0.6}>
          <line x1={-60} y1={0} x2={40} y2={0} stroke="#fff8ec" strokeWidth={10} strokeLinecap="round" />
          <polygon points="70,0 32,-24 32,24" fill="#fff8ec" />
          <animateTransform attributeName="transform" type="translate" additive="sum" values="-30 0;30 0;-30 0" dur="1.6s" repeatCount="indefinite" />
        </g>,
      );
  return <g pointerEvents="none">{out}</g>;
}

/** М'яч гравця: кольоровий, з аватаркою */
export function BallArt({ color, avatar, mine, halo }: { color: number; avatar: number; mine?: boolean; halo?: boolean }) {
  const R = GOLF.ballR;
  return (
    <>
      {halo && <circle r={R + 9} fill={ballColor(color)} opacity={0.4} />}
      <circle r={R} cx={3} cy={5} fill="#0d0720" opacity={0.35} />
      <circle r={R} fill={ballColor(color)} stroke={mine ? "#fff8ec" : "#0d0720"} strokeWidth={mine ? 6 : 4} />
      <text y={2} fontSize={R * 1.15} textAnchor="middle" dominantBaseline="middle">
        {AVATARS[avatar]?.emoji ?? ""}
      </text>
    </>
  );
}
