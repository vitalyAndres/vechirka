import { memo, type ReactNode } from "react";
import {
  AVATARS,
  GOLF,
  GOLF_COLORS,
  GOLF_RINGS,
  GOLF_TWIST_FX,
  golfCannonAngle,
  golfCourse,
  golfMoverAt,
  spinnerAngles,
  type GolfCannon,
  type GolfCourse,
  type GolfMover,
  type GolfSpinner,
  type GolfTwist,
  type GolfTwistKind,
  type Pt,
} from "@vechirka/shared";
import { GOLF_LOOK, type GolfTheme } from "./themes";

export const W = GOLF.width;
export const H = GOLF.height;
const INK = "#1a1420";
export const ballColor = (i: number) => GOLF_COLORS[i % GOLF_COLORS.length];
export const lookOf = (c: GolfCourse) => GOLF_LOOK[c.theme ?? "meadow"];
const pts = (p: Pt[]) => p.map(([x, y]) => `${x},${y}`).join(" ");
const deg = (rad: number) => (rad * 180) / Math.PI;
const PORTAL_COLORS = ["#a47bea", "#ff9c3d"];

const bounds = (poly: Pt[]) => {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  return { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) };
};

/** Межі лунки з запасом під борт */
export function courseBox(course: GolfCourse) {
  const { x1, x2, y1, y2 } = bounds(course.shape);
  const pad = 40;
  // Навколо майданчика без бортів — порожнеча, куди падають
  const side = course.open ? 270 : pad;
  return { x: x1 - side, y: y1 - pad, w: x2 - x1 + side * 2, h: y2 - y1 + pad * (course.open ? 2.6 : 2) };
}

export function holeScaleOf(kind: GolfTwistKind | null | undefined) {
  if (kind === "bigHole") return GOLF_TWIST_FX.bigHole;
  if (kind === "tinyHole") return GOLF_TWIST_FX.tinyHole;
  return 1;
}

// ---------- Підлога ----------

function Floor({ t, id }: { t: GolfTheme; id: string }) {
  const P = (size: number, art: ReactNode, h = size) => (
    <pattern id={id} width={size} height={h} patternUnits="userSpaceOnUse">
      <rect width={size} height={h} fill={t.a} />
      {art}
    </pattern>
  );
  switch (t.floor) {
    case "stripes":
      return P(160, <rect width={80} height={160} fill={t.b} />);
    case "furrows":
      return P(56, <path d="M0 14H56M0 42H56" stroke={t.b} strokeWidth={12} />);
    case "ripples":
      return P(150, <path d="M-10 40q38-26 80 0t90 0M-40 112q38-26 80 0t90 0t60 0" fill="none" stroke={t.b} strokeWidth={6} strokeLinecap="round" />);
    case "snow":
      return P(220, <path d="M20 60q46-24 92 0M130 160q34-18 68 0M40 190q18-10 36 0" fill="none" stroke={t.b} strokeWidth={9} strokeLinecap="round" />);
    case "stars":
      return P(
        240,
        <>
          <path d="M0 0H240M0 120H240M0 0V240M120 0V240" stroke={t.b} strokeWidth={5} />
          <path d="M34 52h.1M190 30h.1M84 176h.1M214 196h.1M150 88h.1" stroke="#fff" strokeWidth={5} strokeLinecap="round" opacity={0.7} />
          <path d="M60 210h.1M176 150h.1M98 34h.1" stroke="#ffdf9b" strokeWidth={8} strokeLinecap="round" opacity={0.8} />
        </>,
      );
    case "cracks":
      return P(260, <path d="M0 70L60 52L104 98L170 74L260 120M104 98L92 170L140 260M170 74L200 0M92 170L0 214" fill="none" stroke={t.b} strokeWidth={9} strokeLinejoin="round" />);
    case "tiles":
      return P(160, <path d="M0 0H80V80H0zM80 80H160V160H80z" fill={t.b} />);
    case "asphalt":
      return P(120, <path d="M14 20h.1M70 8h.1M100 52h.1M40 66h.1M84 96h.1M18 104h.1" stroke={t.b} strokeWidth={13} strokeLinecap="round" />);
    case "concrete":
      return P(300, <path d="M0 0H300M0 0V300M60 120l40 26l14 40" fill="none" stroke={t.b} strokeWidth={7} />);
    case "planks":
      return P(260, <path d="M0 0H260M0 65H260M0 130H260M0 195H260M90 0V65M200 65V130M60 130V195M170 195V260" stroke={t.b} strokeWidth={7} />);
    case "tatami":
      return P(
        240,
        <>
          <rect x={120} width={120} height={240} fill={t.b} />
          <path d="M0 0V240M120 0V240" stroke="#7f7440" strokeWidth={7} opacity={0.6} />
        </>,
      );
  }
}

// ---------- Поле ----------

/**
 * Нерухома частина поля в координатах гри (0…1600 × 0…1000), малюється всередині <svg>.
 * id елементів, що можуть зникнути, — у data-gone: їх ховає цикл малювання на ТВ.
 */
export const CourseArt = memo(function CourseArt({ course, iced, shrinkTo, idPrefix }: { course: GolfCourse; iced?: boolean; /** «Сумо»: межа після наступного удару */ shrinkTo?: Pt[] | null; idPrefix: string }) {
  const t = lookOf(course);
  const u = (k: string) => `url(#${idPrefix}-${k})`;
  return (
    <g>
      <defs>
        <Floor t={t} id={`${idPrefix}-floor`} />
        <pattern id={`${idPrefix}-sand`} width="26" height="26" patternUnits="userSpaceOnUse">
          <rect width="26" height="26" fill={t.sand} />
          <path d="M6 7h.1M18 17h.1" stroke={t.sandDot} strokeWidth={4} strokeLinecap="round" />
        </pattern>
        <pattern id={`${idPrefix}-ice`} width="110" height="110" patternUnits="userSpaceOnUse">
          <rect width="110" height="110" fill={course.theme === "space" ? "#2a3560" : "#b9dff0"} />
          <path d="M14 84L48 50M62 104L104 62M10 34L26 18" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity={course.theme === "space" ? 0.18 : 0.85} />
        </pattern>
        <pattern id={`${idPrefix}-wet`} width="90" height="46" patternUnits="userSpaceOnUse">
          <rect width="90" height="46" fill={t.wet} />
          <path d="M0 26q22-14 45 0t45 0" stroke={t.wetLine} strokeWidth="5" fill="none" opacity="0.65" />
        </pattern>
        <clipPath id={`${idPrefix}-clip`}>
          <polygon points={pts(course.shape)} />
        </clipPath>
      </defs>
      {course.open ? <Platform course={course} t={t} fill={u("floor")} wet={u("wet")} shrinkTo={shrinkTo} /> : <Rim course={course} t={t} fill={u("floor")} />}
      <g clipPath={u("clip")}>
        {(course.ice ?? []).map((p, i) => (
          <polygon key={`i${i}`} points={pts(p)} fill={u("ice")} />
        ))}
        {(course.slopes ?? []).map((s, i) => (
          <g key={`sl${i}`}>
            <polygon points={pts(s.poly)} fill={INK} opacity={0.09} />
            <SlopeArrows poly={s.poly} ax={s.ax} ay={s.ay} color={t.mark} />
          </g>
        ))}
        {(course.sand ?? []).map((p, i) => (
          <polygon key={`s${i}`} points={pts(p)} fill={u("sand")} stroke={t.sandDot} strokeWidth={6} strokeLinejoin="round" />
        ))}
        {(course.water ?? []).map((p, i) => (
          <polygon key={`w${i}`} points={pts(p)} fill={u("wet")} stroke={t.wetEdge} strokeWidth={10} strokeLinejoin="round" />
        ))}
        {course.rule === "target" && <Rings at={course.hole} t={t} />}
        {iced && <polygon points={pts(course.shape)} fill="#c9ecfa" opacity={0.55} />}
        {!course.rule && <rect x={course.tee[0] - 50} y={course.tee[1] - 95} width={100} height={190} rx={14} fill="none" stroke={t.mark} strokeWidth={5} strokeDasharray="14 12" opacity={0.55} />}
        {(course.movers ?? []).map((m, i) => (
          <line key={`tr${i}`} x1={m.a[0]} y1={m.a[1]} x2={m.b[0]} y2={m.b[1]} stroke={t.mark} strokeWidth={5} strokeDasharray="4 22" strokeLinecap="round" opacity={0.6} />
        ))}
        {(course.boosts ?? []).map((q, i) => (
          <Boost key={`bo${i}`} {...q} />
        ))}
        {(course.ramps ?? []).map((q, i) => (
          <Ramp key={`ra${i}`} {...q} />
        ))}
      </g>
      {(course.wells ?? []).map((w, i) => (
        <Well key={`we${i}`} {...w} n={i} />
      ))}
      {(course.walls ?? []).map(([x1, y1, x2, y2], i) => (
        <g key={`wl${i}`} strokeLinecap="round">
          <line x1={x1 + 5} y1={y1 + 8} x2={x2 + 5} y2={y2 + 8} stroke={INK} strokeWidth={18} opacity={0.28} />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={t.wall} strokeWidth={18} />
          <line x1={x1} y1={y1 - 2} x2={x2} y2={y2 - 2} stroke={t.wallTop} strokeWidth={8} />
        </g>
      ))}
      {(course.portals ?? []).map((p, i) =>
        [p.a, p.b].map(([x, y], k) => (
          <g key={`p${i}${k}`}>
            <circle cx={x} cy={y} r={GOLF.portalR} fill="#171126" stroke={PORTAL_COLORS[i % 2]} strokeWidth={8} />
            <circle cx={x} cy={y} r={GOLF.portalR - 12} fill="none" stroke={PORTAL_COLORS[i % 2]} strokeWidth={4} strokeDasharray="8 6">
              <animateTransform attributeName="transform" type="rotate" from={`0 ${x} ${y}`} to={`${k ? -360 : 360} ${x} ${y}`} dur="3s" repeatCount="indefinite" />
            </circle>
          </g>
        )),
      )}
      {(course.burrows ?? []).map(([x, y], i) => (
        <g key={`bu${i}`} transform={`translate(${x} ${y})`}>
          <path d="M-46 12Q-52-14-28-26Q-10-46 14-36Q44-34 46-4Q54 22 26 32Q-4 46-30 32Q-46 26-46 12Z" fill="#6d4a2c" />
          <path d="M-34-12q8-10 18-10M22 28q10-4 14-12M-32 18q4 8 12 10" fill="none" stroke="#9a7046" strokeWidth={6} strokeLinecap="round" />
          <circle r={GOLF.burrowR - 3} fill="#20140c" />
        </g>
      ))}
      {(course.gates ?? []).map((q, i) => (
        <Gate key={`ga${i}`} {...q} id={`g${i}`} />
      ))}
      {(course.blocks ?? []).map((k, i) => (
        <g key={`k${i}`} data-gone={`k${i}`} transform={`translate(${k.x - k.w / 2} ${k.y - k.h / 2})`}>
          <rect x={7} y={10} width={k.w} height={k.h} fill={INK} opacity={0.28} />
          <rect width={k.w} height={k.h} fill="#c08a4e" stroke="#6b4522" strokeWidth={5} />
          <path d={`M${k.w / 3} 0V${k.h}M${(k.w * 2) / 3} 0V${k.h}`} stroke="#8f6232" strokeWidth={4} />
          <path d={`M6 6L${k.w - 6} ${k.h - 6}`} stroke="#6b4522" strokeWidth={15} />
          <path d={`M6 6L${k.w - 6} ${k.h - 6}`} stroke="#d6a366" strokeWidth={8} />
        </g>
      ))}
      {(course.barrels ?? []).map(([x, y], i) => (
        <g key={`b${i}`} data-gone={`b${i}`} transform={`translate(${x} ${y})`}>
          <BarrelArt />
        </g>
      ))}
      {(course.bumpers ?? []).map((b, i) => (
        <g key={`bm${i}`} transform={`translate(${b.x} ${b.y})`}>
          <circle cx={6} cy={9} r={b.r} fill={INK} opacity={0.28} />
          <Bumper r={b.r} t={t} floor={t.floor} />
        </g>
      ))}
    </g>
  );
});

function Rim({ course, t, fill }: { course: GolfCourse; t: GolfTheme; fill: string }) {
  return (
    <>
      <polygon points={pts(course.shape)} fill={INK} stroke={INK} strokeWidth={34} strokeLinejoin="round" opacity={0.3} transform="translate(6 12)" />
      <polygon points={pts(course.shape)} fill="none" stroke={t.rim} strokeWidth={40} strokeLinejoin="round" />
      <polygon points={pts(course.shape)} fill="none" stroke={t.rimTop} strokeWidth={26} strokeLinejoin="round" />
      <polygon points={pts(course.shape)} fill={fill} stroke={t.rim} strokeWidth={6} strokeLinejoin="round" />
    </>
  );
}

/** Майданчик без бортів: товща знизу, а навколо — порожнеча */
function Platform({ course, t, fill, wet, shrinkTo }: { course: GolfCourse; t: GolfTheme; fill: string; wet: string; shrinkTo?: Pt[] | null }) {
  const b = courseBox(golfCourse(course.id));
  return (
    <>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={26} fill={wet} />
      <polygon points={pts(course.shape)} fill={INK} opacity={0.35} transform="translate(10 46)" />
      <polygon points={pts(course.shape)} fill={t.rim} stroke={t.rim} strokeWidth={10} strokeLinejoin="round" transform="translate(0 22)" />
      <polygon points={pts(course.shape)} fill={fill} stroke={t.rimTop} strokeWidth={12} strokeLinejoin="round" data-testid="golf-arena" />
      {shrinkTo && <polygon points={pts(shrinkTo)} fill="none" stroke="#d8342c" strokeWidth={6} strokeDasharray="22 16" />}
    </>
  );
}

const RING_FILL = ["#e8443a", "#f7f1e3", "#3f7fb5", "#f7f1e3"];
function Rings({ at: [x, y], t }: { at: Pt; t: GolfTheme }) {
  void t;
  return (
    <g>
      {[...GOLF_RINGS]
        .map((q, i) => ({ r: q[0], pts: q[1], i }))
        .reverse()
        .map(({ r, i }) => (
          <circle key={i} cx={x} cy={y} r={r} fill={RING_FILL[i]} fillOpacity={i > 1 ? 0.5 : 0.92} stroke={INK} strokeWidth={4} strokeOpacity={0.35} />
        ))}
      {GOLF_RINGS.map(([r, p], i) => (
        <text key={p} x={x} y={i ? y - (r + GOLF_RINGS[i - 1][0]) / 2 : y} textAnchor="middle" dominantBaseline="central" fontSize={i ? 44 : 48} fontWeight={900} fill={i === 0 || i === 2 ? "#fff" : INK} opacity={0.9}>
          {p}
        </text>
      ))}
    </g>
  );
}

function SlopeArrows({ poly, ax, ay, color }: { poly: Pt[]; ax: number; ay: number; color: string }) {
  const { x1, x2, y1, y2 } = bounds(poly);
  const a = deg(Math.atan2(ay, ax));
  const out = [];
  for (let x = x1 + 75; x < x2; x += 150)
    for (let y = y1 + 80; y < y2; y += 160)
      out.push(<path key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${a})`} d="M-26 -14L0 0L-26 14M-2 -14L24 0L-2 14" fill="none" stroke={color} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" opacity={0.5} />);
  return <>{out}</>;
}

/** Прискорювач і трамплін малюємо в власних осях: x — за ходом */
function along(poly: Pt[], dx: number, dy: number) {
  const { x1, x2, y1, y2 } = bounds(poly);
  const horiz = Math.abs(dx) >= Math.abs(dy);
  return { cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, l: horiz ? x2 - x1 : y2 - y1, w: horiz ? y2 - y1 : x2 - x1, a: deg(Math.atan2(dy, dx)) };
}

function Boost({ poly, dx, dy }: { poly: Pt[]; dx: number; dy: number }) {
  const { cx, cy, l, w, a } = along(poly, dx, dy);
  const n = Math.max(2, Math.floor(l / 40));
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${a})`}>
      <rect x={-l / 2} y={-w / 2} width={l} height={w} rx={12} fill="#22252e" />
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${-l / 2 + 12 + (i * (l - 30)) / n} ${-w / 2 + 16}l${(l - 30) / n} ${w / 2 - 16}l${-(l - 30) / n} ${w / 2 - 16}`} fill="none" stroke="#ffcf33" strokeWidth={12} strokeLinejoin="round">
          <animate attributeName="opacity" values="0.25;1;0.25" dur="0.9s" begin={`${(i * 0.9) / n - 0.9}s`} repeatCount="indefinite" />
        </path>
      ))}
    </g>
  );
}

function Ramp({ poly, dx, dy }: { poly: Pt[]; dx: number; dy: number }) {
  const { cx, cy, l, w, a } = along(poly, dx, dy);
  const boards = Math.max(3, Math.round(l / 26));
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${a})`}>
      <rect x={-l / 2 + 8} y={-w / 2 + 8} width={l + 12} height={w} fill={INK} opacity={0.35} />
      {Array.from({ length: boards }, (_, i) => (
        <rect key={i} x={-l / 2 + (i * l) / boards} y={-w / 2 - (i / boards) * 9} width={l / boards - 2} height={w + (i / boards) * 18} fill={i % 2 ? "#d49a55" : "#c48843"} />
      ))}
      <rect x={l / 2 - 11} y={-w / 2 - 9} width={11} height={w + 18} fill="#e8443a" />
      <path d={`M${-l / 4} -34L${l / 5} 0L${-l / 4} 34`} fill="none" stroke="#fff6e0" strokeWidth={15} strokeLinejoin="round" strokeLinecap="round" />
    </g>
  );
}

const PLANETS = [
  { a: "#d98a4e", b: "#f0b47c", ring: "#f4dfb8" },
  { a: "#4b8f9e", b: "#8cc7cf", ring: "" },
];
function Well({ x, y, r, R, pit, n }: { x: number; y: number; r: number; R: number; pit?: boolean; n: number }) {
  const p = PLANETS[n % PLANETS.length];
  return (
    <g transform={`translate(${x} ${y})`}>
      {[1, 0.75, 0.5].map((k) => (
        <circle key={k} r={r + (R - r) * k} fill="#aebaf0" fillOpacity={0.05} stroke="#aebaf0" strokeOpacity={0.4} strokeWidth={3} strokeDasharray="6 16" />
      ))}
      {pit ? (
        <g>
          <circle r={r + 16} fill="#ff9d4d" opacity={0.35} />
          <g fill="none" strokeLinecap="round">
            <path d={`M${-r - 8} 0A${r + 8} ${r + 8} 0 0 1 ${r * 0.7} ${-r * 0.8}`} stroke="#ffd39a" strokeWidth={12} />
            <path d={`M${r + 8} 0A${r + 8} ${r + 8} 0 0 1 ${-r * 0.7} ${r * 0.8}`} stroke="#ff8a3d" strokeWidth={12} />
            <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="5s" repeatCount="indefinite" />
          </g>
          <circle r={r} fill="#05060d" />
        </g>
      ) : (
        <g>
          <circle r={r} fill={p.a} stroke={INK} strokeWidth={4} />
          <path d={`M${-r * 0.92} ${-r * 0.28}Q0 ${-r * 0.02} ${r * 0.92} ${-r * 0.3}M${-r * 0.85} ${r * 0.4}Q0 ${r * 0.66} ${r * 0.86} ${r * 0.36}`} fill="none" stroke={p.b} strokeWidth={r * 0.2} />
          {p.ring && <ellipse rx={r * 1.42} ry={r * 0.36} transform="rotate(-18)" fill="none" stroke={p.ring} strokeWidth={9} strokeDasharray={`${r * 3.1} ${r * 1.9}`} strokeDashoffset={-r * 0.35} />}
        </g>
      )}
    </g>
  );
}

function Gate({ button: [x, y], wall: [x1, y1, x2, y2], id }: { button: Pt; wall: [number, number, number, number]; id: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={GOLF.buttonR + 8} fill="#2b2f38" />
      <circle cx={x} cy={y} r={GOLF.buttonR - 4} fill="#3fb865" />
      <g data-gone={id}>
        <circle cx={x} cy={y - 4} r={GOLF.buttonR - 2} fill="#e8443a" stroke="#fff" strokeWidth={4}>
          <animate attributeName="opacity" values="1;0.65;1" dur="1.2s" repeatCount="indefinite" />
        </circle>
        <path d={`M${x} ${y}L${(x1 + x2) / 2} ${(y1 + y2) / 2}`} stroke="#e8443a" strokeWidth={4} strokeDasharray="4 18" strokeLinecap="round" opacity={0.6} />
        <line x1={x1 + 5} y1={y1 + 8} x2={x2 + 5} y2={y2 + 8} stroke={INK} strokeWidth={20} opacity={0.3} />
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fff" strokeWidth={20} />
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e8443a" strokeWidth={20} strokeDasharray="28 28" />
      </g>
    </g>
  );
}

export function BarrelArt() {
  const r = GOLF.barrelR;
  return (
    <>
      <circle cx={6} cy={9} r={r} fill={INK} opacity={0.3} />
      <circle r={r} fill="#b52a22" stroke="#4a110d" strokeWidth={5} />
      <circle r={r - 9} fill="none" stroke="#7a1a14" strokeWidth={3} />
      <path d="M0-16C10-6 14 0 10 8A11 11 0 0 1-10 8C-12 0-4-2-5-8C-2-8 0-10 0-16Z" fill="#ffd257" />
    </>
  );
}

function Bumper({ r, t, floor }: { r: number; t: GolfTheme; floor: GolfTheme["floor"] }) {
  const s = { stroke: INK, strokeWidth: 4 };
  const spokes = (n: number, a: number, b: number) =>
    Array.from({ length: n }, (_, i) => {
      const q = (i / n) * Math.PI * 2;
      return `M${Math.cos(q) * a} ${Math.sin(q) * a}L${Math.cos(q) * b} ${Math.sin(q) * b}`;
    }).join("");
  switch (floor) {
    case "planks":
    case "ripples": // Пляжна парасоля
      return (
        <>
          <circle r={r} fill={t.bumperTop} {...s} />
          {[0, 1, 2, 3].map((i) => {
            const a = (i * Math.PI) / 2;
            const b = a + Math.PI / 4;
            return <path key={i} d={`M0 0L${Math.cos(a) * (r - 2)} ${Math.sin(a) * (r - 2)}A${r - 2} ${r - 2} 0 0 1 ${Math.cos(b) * (r - 2)} ${Math.sin(b) * (r - 2)}Z`} fill={t.bumper} />;
          })}
          <circle r={r * 0.12} fill={INK} />
        </>
      );
    case "tiles": // Тарілка
      return (
        <>
          <circle r={r} fill={t.bumperTop} {...s} />
          <circle r={r * 0.86} fill="none" stroke={t.bumper} strokeWidth={r * 0.07} />
          <circle r={r * 0.6} fill="#fff" stroke="#d6d2c6" strokeWidth={4} />
          <circle r={r * 0.3} fill="#f2b632" />
          <path d={`M${-r * 0.45} ${r * 0.1}Q${-r * 0.3} ${-r * 0.55} ${r * 0.12} ${-r * 0.42}Q${r * 0.55} ${-r * 0.2} ${r * 0.36} ${r * 0.28}Q${r * 0.05} ${r * 0.55} ${-r * 0.45} ${r * 0.1}`} fill="none" stroke="#ece6d6" strokeWidth={r * 0.1} />
        </>
      );
    case "asphalt": // Шини
      return (
        <>
          <circle r={r} fill="#24272e" {...s} />
          <path d={spokes(16, r * 0.82, r - 3)} stroke="#4a4f5a" strokeWidth={5} />
          <circle r={r * 0.6} fill={t.bumper} />
          <circle r={r * 0.28} fill={t.bumperTop} />
        </>
      );
    case "furrows": // Копиця
      return (
        <>
          <circle r={r} fill={t.bumper} {...s} />
          <path d={spokes(11, r * 0.3, r * 0.9)} stroke={t.bumperTop} strokeWidth={5} strokeLinecap="round" />
          <circle r={r * 0.34} fill="none" stroke="#a87c1e" strokeWidth={5} />
        </>
      );
    case "stars": // Астероїд
    case "cracks":
      return (
        <>
          <circle r={r} fill={t.bumper} {...s} />
          <circle cx={-r * 0.3} cy={-r * 0.25} r={r * 0.26} fill={t.bumperTop} opacity={0.75} />
          <circle cx={r * 0.35} cy={r * 0.2} r={r * 0.18} fill={t.bumperTop} opacity={0.6} />
          <circle cx={-r * 0.1} cy={r * 0.5} r={r * 0.13} fill={t.bumperTop} opacity={0.6} />
        </>
      );
    default:
      return (
        <>
          <circle r={r} fill={t.bumper} {...s} />
          <circle r={r * 0.68} fill={t.bumperTop} />
          <circle r={r * 0.42} fill={t.bumper} />
        </>
      );
  }
}

// ---------- Рухоме ----------

/** Лунка з прапорцем у точці (0, 0); місце задає ТВ */
export function PinArt({ course, scale, magnet }: { course: GolfCourse; scale: number; magnet?: boolean }) {
  const t = lookOf(course);
  const r = GOLF.holeR * scale;
  return (
    <>
      {magnet && (
        <circle r={GOLF_TWIST_FX.magnetR} fill="none" stroke="#a47bea" strokeWidth={6} strokeDasharray="14 12" opacity={0.7}>
          <animate attributeName="r" values={`${GOLF_TWIST_FX.magnetR};${GOLF.holeR * 2};${GOLF_TWIST_FX.magnetR}`} dur="2s" repeatCount="indefinite" />
        </circle>
      )}
      <circle r={r + 7} fill="#f7f1e3" opacity={0.9} />
      <circle r={r} fill="#120c18" />
      <path d={`M0 0V-122`} stroke={INK} strokeWidth={11} strokeLinecap="round" />
      <path d={`M0 0V-122`} stroke="#f7f1e3" strokeWidth={6} strokeLinecap="round" />
      <path d="M0-124L70-104L0-82Z" fill={t.flag} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
    </>
  );
}

export const moverTransform = (m: GolfMover, clock: number) => {
  const p = golfMoverAt(m, clock);
  // Машини дивляться за ходом, живність — боком
  const a = m.look === "car" || m.look === "truck" || m.look === "cart" ? deg(Math.atan2(m.b[1] - m.a[1], m.b[0] - m.a[0])) : 0;
  const face = (m.look === "sheep" || m.look === "mouse") && (p.vx < -1 || (Math.abs(p.vx) <= 1 && p.vy < 0)) ? -1 : 1;
  return `translate(${p.x} ${p.y}) rotate(${a}) scale(${face} 1)`;
};

const CAR = ["#d8463b", "#3f7fb5", "#e0a526", "#4f9e6a", "#e9e4d8"];
export function MoverArt({ m, i }: { m: GolfMover; i: number }) {
  const r = m.r;
  const s = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round" as const };
  switch (m.look) {
    case "car":
    case "truck": {
      const c = CAR[i % CAR.length];
      const L = m.look === "truck" ? r * 1.35 : r * 1.12;
      const w = r * 0.62;
      return (
        <>
          <rect x={-L + 6} y={-w + 10} width={L * 2} height={w * 2} rx={14} fill={INK} opacity={0.3} />
          <path d={`M${-L * 0.6} ${-w - 4}h${L * 0.3}M${L * 0.35} ${-w - 4}h${L * 0.3}M${-L * 0.6} ${w + 4}h${L * 0.3}M${L * 0.35} ${w + 4}h${L * 0.3}`} stroke={INK} strokeWidth={9} />
          <rect x={-L} y={-w} width={L * 2} height={w * 2} rx={12} fill={m.look === "truck" ? "#cfcabd" : c} {...s} />
          {m.look === "truck" ? (
            <>
              <path d={`M${-L * 0.6} ${-w}V${w}M${-L * 0.2} ${-w}V${w}`} stroke={INK} strokeWidth={3} opacity={0.35} />
              <rect x={L * 0.35} y={-w} width={L * 0.65} height={w * 2} rx={10} fill={c} {...s} />
              <rect x={L * 0.62} y={-w * 0.75} width={L * 0.18} height={w * 1.5} rx={4} fill="#cfe7f2" />
            </>
          ) : (
            <>
              <rect x={-L * 0.55} y={-w * 0.76} width={L * 0.95} height={w * 1.52} rx={8} fill={INK} opacity={0.75} />
              <rect x={-L * 0.34} y={-w * 0.76} width={L * 0.5} height={w * 1.52} rx={5} fill={c} />
            </>
          )}
          <path d={`M${L - 4} ${-w * 0.62}h.1M${L - 4} ${w * 0.62}h.1`} stroke="#ffe9a3" strokeWidth={11} strokeLinecap="round" />
        </>
      );
    }
    case "sheep":
      return (
        <>
          <ellipse cx={4} cy={r * 0.72} rx={r * 0.9} ry={r * 0.24} fill={INK} opacity={0.25} />
          <path d={`M${-r * 0.4} ${r * 0.4}v${r * 0.4}M${r * 0.3} ${r * 0.4}v${r * 0.4}`} stroke={INK} strokeWidth={8} strokeLinecap="round" />
          <path
            d={`M${-r * 0.8} ${r * 0.1}a${r * 0.3} ${r * 0.3} 0 0 1 ${r * 0.18} ${-r * 0.5}a${r * 0.32} ${r * 0.32} 0 0 1 ${r * 0.55} ${-r * 0.2}a${r * 0.32} ${r * 0.32} 0 0 1 ${r * 0.58} ${r * 0.16}a${r * 0.3} ${r * 0.3} 0 0 1 ${r * 0.14} ${r * 0.56}a${r * 0.3} ${r * 0.3} 0 0 1 ${-r * 0.44} ${r * 0.34}a${r * 0.34} ${r * 0.34} 0 0 1 ${-r * 0.56} 0a${r * 0.3} ${r * 0.3} 0 0 1 ${-r * 0.45} ${-r * 0.36}z`}
            fill="#fbf7ec"
            {...s}
          />
          <ellipse cx={r * 0.74} cy={-r * 0.12} rx={r * 0.24} ry={r * 0.32} fill="#2d2530" />
          <path d={`M${r * 0.58} ${-r * 0.36}l${-r * 0.2} ${-r * 0.04}`} stroke="#2d2530" strokeWidth={8} strokeLinecap="round" />
          <path d={`M${r * 0.8} ${-r * 0.18}h.1`} stroke="#fff" strokeWidth={7} strokeLinecap="round" />
        </>
      );
    case "crab":
      return (
        <>
          <path d={[-1, 1].map((k) => `M${k * r * 0.5} ${r * 0.2}l${k * r * 0.42} ${r * 0.3}M${k * r * 0.45} ${r * 0.36}l${k * r * 0.3} ${r * 0.42}M${k * r * 0.55} 0l${k * r * 0.45} ${r * 0.06}`).join("")} stroke="#8d2a18" strokeWidth={7} strokeLinecap="round" />
          <path d={`M${-r * 0.5} ${-r * 0.2}Q${-r * 0.95} ${-r * 0.4} ${-r * 0.8} ${-r * 0.85}M${r * 0.5} ${-r * 0.2}Q${r * 0.95} ${-r * 0.4} ${r * 0.8} ${-r * 0.85}`} stroke="#8d2a18" strokeWidth={8} fill="none" />
          <circle cx={-r * 0.72} cy={-r * 0.8} r={r * 0.22} fill="#e2583a" {...s} />
          <circle cx={r * 0.72} cy={-r * 0.8} r={r * 0.22} fill="#e2583a" {...s} />
          <ellipse rx={r * 0.74} ry={r * 0.52} fill="#e2583a" {...s} />
          <path d={`M${-r * 0.2} ${-r * 0.42}v${-r * 0.26}M${r * 0.2} ${-r * 0.42}v${-r * 0.26}`} stroke={INK} strokeWidth={5} />
          <path d={`M${-r * 0.2} ${-r * 0.72}h.1M${r * 0.2} ${-r * 0.72}h.1`} stroke={INK} strokeWidth={13} strokeLinecap="round" />
          <path d={`M${-r * 0.24} ${r * 0.1}q${r * 0.24} ${r * 0.2} ${r * 0.48} 0`} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        </>
      );
    case "mouse":
      return (
        <>
          <ellipse cx={3} cy={r * 0.62} rx={r * 0.85} ry={r * 0.2} fill={INK} opacity={0.25} />
          <path d={`M${-r * 0.7} ${r * 0.3}q${-r * 0.5} ${r * 0.2} ${-r * 0.4} ${-r * 0.4}t${-r * 0.2} ${-r * 0.4}`} fill="none" stroke="#d99a96" strokeWidth={6} strokeLinecap="round" />
          <path d={`M${-r * 0.75} ${r * 0.5}C${-r} ${-r * 0.5} ${r * 0.1} ${-r * 0.95} ${r * 0.98} ${r * 0.3}Q${r} ${r * 0.55} ${r * 0.7} ${r * 0.55}Z`} fill="#8f8a8d" {...s} />
          <circle cx={r * 0.18} cy={-r * 0.36} r={r * 0.27} fill="#d99a96" {...s} />
          <path d={`M${r * 0.58} ${r * 0.06}h.1`} stroke={INK} strokeWidth={9} strokeLinecap="round" />
          <circle cx={r * 0.98} cy={r * 0.32} r={r * 0.1} fill="#d99a96" />
        </>
      );
    case "cart":
      return (
        <>
          <rect x={-r + 6} y={-r * 0.75 + 9} width={r * 2} height={r * 1.5} rx={8} fill={INK} opacity={0.3} />
          <rect x={-r} y={-r * 0.75} width={r * 2} height={r * 1.5} rx={8} fill="#7d6a58" {...s} />
          <rect x={-r + 11} y={-r * 0.75 + 11} width={r * 2 - 22} height={r * 1.5 - 22} fill="#2c2623" />
          <path d={`M${-r * 0.4} ${r * 0.1}l${r * 0.3} ${-r * 0.34}l${r * 0.24} ${r * 0.26}l${r * 0.26} ${-r * 0.1}`} stroke="#f0b63a" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );
    case "ufo":
      return (
        <>
          <ellipse cx={0} cy={r * 0.6} rx={r * 0.9} ry={r * 0.26} fill="#8effa8" opacity={0.28} />
          <ellipse rx={r} ry={r * 0.5} fill="#9ba6c4" {...s} />
          <path d={`M${-r * 0.48} ${-r * 0.16}a${r * 0.48} ${r * 0.52} 0 0 1 ${r * 0.96} 0q${-r * 0.48} ${r * 0.24} ${-r * 0.96} 0z`} fill="#8ee6cf" {...s} />
          <path d={`M${-r * 0.66} ${r * 0.14}h.1M${-r * 0.24} ${r * 0.28}h.1M${r * 0.24} ${r * 0.28}h.1M${r * 0.66} ${r * 0.14}h.1`} stroke="#ffd257" strokeWidth={11} strokeLinecap="round" />
        </>
      );
  }
}

/** Млин: лопаті малюються під кутом 0, поворот задає transform (кут — від годинника лунки) */
export function SpinnerArt({ s, clock, knife, gRef }: { s: GolfSpinner; clock: number; knife?: boolean; gRef?: (el: SVGGElement | null) => void }) {
  const T = GOLF.spinnerT;
  return (
    <g>
      <g ref={gRef} transform={spinTransform(s, clock)} data-spinner="1">
        {Array.from({ length: s.arms }, (_, k) => (
          <g key={k} transform={`rotate(${(k * 360) / s.arms} ${s.x} ${s.y})`}>
            {knife ? (
              <>
                <path d={`M${s.x + 40} ${s.y - T}H${s.x + s.len - 26}Q${s.x + s.len} ${s.y - T} ${s.x + s.len} ${s.y + T}H${s.x + 40}Z`} fill="#dfe6ea" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
                <rect x={s.x - 26} y={s.y - T - 2} width={70} height={T * 2 + 4} rx={8} fill="#3a2a22" stroke={INK} strokeWidth={4} />
              </>
            ) : (
              <>
                <rect x={s.x + 4} y={s.y - T + 7} width={s.len} height={T * 2} rx={T} fill={INK} opacity={0.3} />
                <rect x={s.x} y={s.y - T} width={s.len} height={T * 2} rx={4} fill="#f7f1e3" stroke={INK} strokeWidth={4} />
                <path d={`M${s.x + s.len * 0.38} ${s.y - T + 3}h${s.len * 0.22}v${T * 2 - 6}h${-s.len * 0.22}zM${s.x + s.len * 0.76} ${s.y - T + 3}h${s.len * 0.18}v${T * 2 - 6}h${-s.len * 0.18}z`} fill="#e2574c" />
              </>
            )}
          </g>
        ))}
      </g>
      <circle cx={s.x} cy={s.y} r={knife ? 9 : T + 10} fill="#7a4a28" stroke={INK} strokeWidth={4} />
      {!knife && <circle cx={s.x} cy={s.y} r={6} fill="#f2c14b" />}
    </g>
  );
}
export const spinTransform = (s: GolfSpinner, clock: number) => `rotate(${deg(spinnerAngles(s, clock)[0])} ${s.x} ${s.y})`;

export const cannonTransform = (c: GolfCannon, clock: number) => `rotate(${deg(golfCannonAngle(c, clock))})`;
export function CannonArt({ c, clock, gRef }: { c: GolfCannon; clock: number; gRef?: (el: SVGGElement | null) => void }) {
  const r = GOLF.cannonR;
  const reach = c.fly + r;
  // Куди може влучити: сектор між крайніми положеннями дула
  const end = (a: number) => `${Math.cos(c.angle + a) * reach} ${Math.sin(c.angle + a) * reach}`;
  return (
    <g transform={`translate(${c.x} ${c.y})`}>
      <path d={`M0 0L${end(-c.sweep)}A${reach} ${reach} 0 0 ${c.sweep > 0 ? 1 : 0} ${end(c.sweep)}Z`} fill="#fff" opacity={0.1} />
      <circle cx={6} cy={10} r={r} fill={INK} opacity={0.3} />
      <circle r={r} fill="#80572f" stroke={INK} strokeWidth={5} />
      <circle r={r - 12} fill="none" stroke="#b07f49" strokeWidth={5} strokeDasharray="10 9" />
      <g ref={gRef} transform={cannonTransform(c, clock)}>
        <path d={`M${reach - 34} -14l22 14l-22 14`} fill="none" stroke="#fff" strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
        <path d={`M${r + 30} 0H${reach - 40}`} stroke="#fff" strokeWidth={5} strokeDasharray="4 18" strokeLinecap="round" opacity={0.7} />
        <path d={`M-28 -25Q-46 0 -28 25L${r + 20} 19V-19Z`} fill="#3b4049" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
        <rect x={r + 8} y={-25} width={17} height={50} rx={4} fill="#59606c" stroke={INK} strokeWidth={5} />
        <path d="M-18-11L18-9" stroke="#79818e" strokeWidth={6} strokeLinecap="round" />
      </g>
    </g>
  );
}

export function CoinArt({ v }: { v: number }) {
  const r = GOLF.coinR * (v > 1 ? 1.12 : 0.82);
  const [a, b] = v > 1 ? ["#ffca28", "#a06a05"] : ["#f0b93a", "#96650c"];
  return (
    <>
      <circle cx={3} cy={5} r={r} fill={INK} opacity={0.3} />
      <circle r={r} fill={a} stroke={b} strokeWidth={5} />
      {v > 1 ? (
        <text y={1} fontSize={27} fontWeight={900} textAnchor="middle" dominantBaseline="central" fill={b}>
          {v}
        </text>
      ) : (
        <path d={`M0 ${-r * 0.42}V${r * 0.42}`} stroke={b} strokeWidth={5} strokeLinecap="round" />
      )}
    </>
  );
}

/** Стрілки вітру поверх поля */
export function WindArt({ wind }: { wind: { x: number; y: number } }) {
  const a = deg(Math.atan2(wind.y, wind.x));
  const out = [];
  for (let x = 200; x < W; x += 400)
    for (let y = 180; y < H; y += 320)
      out.push(
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${a})`} opacity={0.7}>
          <path d="M-80-12Q-40-30 0-12T70-12M-50 14Q-20 0 14 14T62 14" fill="none" stroke={INK} strokeWidth={13} strokeLinecap="round" opacity={0.35} />
          <path d="M-80-12Q-40-30 0-12T70-12M-50 14Q-20 0 14 14T62 14M52-28L72-12L50-2" fill="none" stroke="#fff" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
          <animateTransform attributeName="transform" type="translate" additive="sum" values="-40 0;40 0" dur="1.3s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0;0.8;0" dur="1.3s" repeatCount="indefinite" />
        </g>,
      );
  return <g pointerEvents="none">{out}</g>;
}

/** М'яч гравця: кольоровий, з аватаркою */
export function BallArt({ color, avatar, halo }: { color: number; avatar: number; halo?: boolean }) {
  const R = GOLF.ballR;
  return (
    <>
      {halo && <circle r={R + 7} fill="#fff" opacity={0.85} />}
      <circle r={R} fill={ballColor(color)} stroke={INK} strokeWidth={4} />
      <text y={2} fontSize={R * 1.15} textAnchor="middle" dominantBaseline="middle">
        {AVATARS[avatar]?.emoji ?? ""}
      </text>
    </>
  );
}
