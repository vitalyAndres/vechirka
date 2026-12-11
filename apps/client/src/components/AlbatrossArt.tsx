/**
 * Малюнок Западліста: шия й голова альбатроса (чисте SVG, без доступу до вікна — щоб легко перевіряти).
 */

export type V = { x: number; y: number };
export const v = (x: number, y: number): V => ({ x, y });
export const add = (a: V, b: V) => v(a.x + b.x, a.y + b.y);
export const sub = (a: V, b: V) => v(a.x - b.x, a.y - b.y);
export const mul = (a: V, k: number) => v(a.x * k, a.y * k);
export const len = (a: V) => Math.hypot(a.x, a.y) || 1;
export const norm = (a: V) => mul(a, 1 / len(a));
export const lerp = (a: V, b: V, k: number) => v(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
export const rot = (a: V, t: number) => v(a.x * Math.cos(t) - a.y * Math.sin(t), a.x * Math.sin(t) + a.y * Math.cos(t));

/** Кінчик дзьоба в системі голови (голова дивиться вздовж +x, шия кріпиться в 0,0) */
export const TIP = v(149, 11);
export interface Pose {
  neck: V;
  angle: number;
  open: number;
  /** Повіка: 0 — очі широко, 1 — заплющені */
  lid: number;
  /** Брова: 1 — здивовано вгору, -1 — змовницьки вниз */
  brow: number;
  carry: boolean;
}

/** Кольори Западліста */
export const INK = "#0d0720";
const COL = {
  feather: "#fffdf8",
  shade: "#e4dcef",
  shadeDeep: "#c9bedc",
  brow: "#4d4566",
  billLight: "#ffe3a8",
  billDark: "#f3a25e",
  hook: "#e07a3a",
  blush: "#ff9fb4",
  iris: "#6b3d1e",
  lid: "#f3eef8",
};

/**
 * Голова (дивиться вздовж +x, шия кріпиться в 0,0). Хитрий примружений погляд, «пір'їнки-ірокез»,
 * трубчасті ніздрі (альбатрос — трубконосий) і гачкуватий дзьоб з усмішкою в куточку.
 */
function Head({ open, lid, brow, uid }: { open: number; lid: number; brow: number; uid: string }) {
  const eye = { x: 47, y: -11, r: 10 };
  // Верхня повіка: 0 — широко розплющене, 1 — закрите
  const lidY = eye.y - eye.r + lid * eye.r * 2;
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <radialGradient id={`${uid}-head`} cx="0.35" cy="0.3" r="0.8">
          <stop offset="0.55" stopColor={COL.feather} />
          <stop offset="1" stopColor={COL.shade} />
        </radialGradient>
        <linearGradient id={`${uid}-bill`} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor={COL.billLight} />
          <stop offset="0.75" stopColor="#ffc888" />
          <stop offset="1" stopColor={COL.billDark} />
        </linearGradient>
        <clipPath id={`${uid}-eye`}>
          <circle cx={eye.x} cy={eye.y} r={eye.r} />
        </clipPath>
      </defs>
      {/* Чубчик: дві пір'їни, закручені назад */}
      <g stroke={INK} strokeWidth={3.5}>
        <path d="M6 -33 C-2 -54 -26 -60 -36 -48 C-22 -50 -10 -44 -4 -30 Z" fill={COL.shade} />
        <path d="M20 -38 C20 -62 0 -72 -12 -64 C0 -60 6 -50 8 -37 Z" fill={COL.feather} />
      </g>
      {/* Нижня щелепа — відкривається */}
      <g transform={`rotate(${open * 28} 62 10)`}>
        <path d="M60 8 L132 6 C140 7 141 13 133 15 L68 21 C60 20 57 14 60 8 Z" fill="#f6b877" stroke={INK} strokeWidth={4} />
        <path d="M74 15 L126 11" stroke="#e08f4e" strokeWidth={2} fill="none" />
      </g>
      {/* Голова */}
      <path
        d="M-6 4 C-14 -22 4 -40 30 -40 C50 -40 62 -30 66 -18 C70 -6 66 10 56 18 C42 30 10 32 -2 18 Z"
        fill={`url(#${uid}-head)`}
        stroke={INK}
        strokeWidth={4.5}
      />
      {/* Сіра «шапочка» на потилиці */}
      <path d="M-4 -8 C-6 -26 8 -38 26 -38" fill="none" stroke={COL.shadeDeep} strokeWidth={6} opacity={0.7} />
      {/* Верхня щелепа з гачком */}
      <path
        d="M58 -18 C82 -21 118 -14 142 -6 C153 -2 156 7 149 13 C147 8 143 5 136 5 L60 8 Z"
        fill={`url(#${uid}-bill)`}
        stroke={INK}
        strokeWidth={4}
      />
      <path d="M134 -4 C148 -1 153 7 149 13 C147 8 143 5 136 4 Z" fill={COL.hook} />
      <path d="M72 -11 C96 -10 118 -5 132 0" stroke="#e59a58" strokeWidth={2.2} fill="none" />
      {/* Трубчаста ніздря */}
      <path d="M68 -16 Q77 -20 86 -15 L86 -12 Q77 -15 68 -12 Z" fill="#f7c07f" stroke={INK} strokeWidth={2.5} />
      <circle cx={84.5} cy={-13.5} r={1.5} fill={INK} />
      {/* Хитра усмішка в куточку дзьоба */}
      <path d="M68 9 Q58 11 51 3" fill="none" stroke={INK} strokeWidth={3.5} />
      {/* Рум'янець */}
      <ellipse cx={38} cy={8} rx={9} ry={5} fill={COL.blush} opacity={0.55} />
      {/* Око з повікою */}
      {lid < 0.95 && <circle cx={eye.x} cy={eye.y} r={eye.r} fill="#fff" />}
      <g clipPath={`url(#${uid}-eye)`} opacity={lid >= 0.95 ? 0 : 1}>
        <circle cx={eye.x + 2} cy={eye.y + 1} r={6.6} fill={COL.iris} />
        <circle cx={eye.x + 2.5} cy={eye.y + 1.5} r={3.8} fill={INK} />
        <circle cx={eye.x + 4.5} cy={eye.y - 1.5} r={2} fill="#fff" />
        <rect x={eye.x - eye.r - 2} y={eye.y - eye.r - 2} width={eye.r * 2 + 4} height={lidY - (eye.y - eye.r) + 2} fill={COL.lid} />
        <path d={`M${eye.x - eye.r - 2} ${lidY} L${eye.x + eye.r + 2} ${lidY}`} stroke={INK} strokeWidth={3} />
      </g>
      {lid >= 0.95 ? (
        // Заплющене: лише дужка вій
        <path d={`M${eye.x - eye.r} ${eye.y} Q${eye.x} ${eye.y + 7} ${eye.x + eye.r} ${eye.y}`} fill="none" stroke={INK} strokeWidth={3.5} />
      ) : (
        <circle cx={eye.x} cy={eye.y} r={eye.r} fill="none" stroke={INK} strokeWidth={3.2} />
      )}
      {/* Темна брова-«тінь»: опущена до дзьоба — змовницький вигляд */}
      <g transform={`translate(0 ${-brow * 5}) rotate(${-brow * 8} ${eye.x} ${eye.y - 14})`}>
        <path d="M30 -25 Q46 -34 64 -20 Q60 -18 56 -19 Q44 -24 32 -18 Z" fill={COL.brow} stroke={INK} strokeWidth={2} />
      </g>
    </g>
  );
}

/** Точка й дотична на кубічній кривій */
function bez(p0: V, p1: V, p2: V, p3: V, t: number) {
  const u = 1 - t;
  const pt = v(
    u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  );
  const d = v(
    3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  );
  return { pt, tan: norm(d) };
}

/** Шия: звужується до голови, з тінню з одного боку й лусочками пір'я */
function Neck({ base, c1, c2, end, sc, facing }: { base: V; c1: V; c2: V; end: V; sc: number; facing: number }) {
  const N = 28;
  const left: V[] = [];
  const right: V[] = [];
  const shade: V[] = [];
  const marks: { pt: V; tan: V }[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const { pt, tan } = bez(base, c1, c2, end, t);
    const n = v(-tan.y, tan.x);
    const w = (21 - 8 * t * t) * sc;
    left.push(add(pt, mul(n, w)));
    right.push(add(pt, mul(n, -w)));
    // Тінь — на «нижньому» боці шиї (протилежному від погляду)
    shade.push(add(pt, mul(n, -w * 0.35 * facing)));
    if (i % 3 === 1 && t < 0.92) marks.push({ pt, tan });
  }
  const pts = (a: V[]) => a.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" L");
  const outline = `M${pts(left)} L${pts([...right].reverse())} Z`;
  const shadeSide = facing > 0 ? right : left;
  const shadePath = `M${pts(shade)} L${pts([...shadeSide].reverse())} Z`;
  return (
    <g strokeLinejoin="round">
      <path d={outline} fill={COL.feather} stroke={INK} strokeWidth={4.5 * sc} />
      <path d={shadePath} fill={COL.shade} />
      {marks.map(({ pt, tan }, i) => {
        const n = v(-tan.y, tan.x);
        const off = ((i % 2) - 0.5) * 9 * sc;
        const c = add(pt, mul(n, off));
        const a = add(c, add(mul(tan, -6 * sc), mul(n, 5 * sc)));
        const b = add(c, add(mul(tan, -6 * sc), mul(n, -5 * sc)));
        return <path key={i} d={`M${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`} fill="none" stroke={COL.shadeDeep} strokeWidth={2.4 * sc} strokeLinecap="round" />;
      })}
      <path d={outline} fill="none" stroke={INK} strokeWidth={4.5 * sc} />
    </g>
  );
}

/** Сам птах без прив'язки до вікна (щоб легко малювати в тестовому превʼю) */
export function BirdArt({ p, base, sc, t, loot, uid }: { p: Pose; base: V; sc: number; t: number; loot: string | null; uid: string }) {
  const facing = Math.cos(p.angle) >= 0 ? 1 : -1;
  const L = len(sub(p.neck, base));
  const c1 = add(base, v(Math.sin(t / 260) * 26 * sc, -L * 0.55));
  const c2 = sub(p.neck, mul(rot(v(1, 0), p.angle), L * 0.33));
  const tip = add(p.neck, mul(rot(TIP, p.angle), sc));
  const deg = (p.angle * 180) / Math.PI;
  const lootW = loot ? Math.max(40, loot.length * 11 + 24) * sc : 0;
  const bird = (
    <>
      <Neck base={base} c1={c1} c2={c2} end={p.neck} sc={sc} facing={facing} />
      <g transform={`translate(${p.neck.x} ${p.neck.y}) rotate(${deg}) scale(${sc} ${sc * facing})`}>
        <Head open={p.open} lid={p.lid} brow={p.brow} uid={uid} />
      </g>
    </>
  );
  return (
    <g>
      {/* Тверда тінь, як у наліпок інтерфейсу */}
      <g transform={`translate(${6 * sc} ${7 * sc})`} opacity={0.35} filter={`url(#${uid}-ink)`}>
        {bird}
      </g>
      <defs>
        <filter id={`${uid}-ink`}>
          <feColorMatrix type="matrix" values="0 0 0 0 0.05  0 0 0 0 0.03  0 0 0 0 0.12  0 0 0 1 0" />
        </filter>
      </defs>
      {bird}
      {/* Здобич звисає з кінчика дзьоба вперед — не закриває голову */}
      {loot && (
        <g transform={`translate(${tip.x} ${tip.y}) rotate(${Math.sin(t / 110) * 7 + 12 * facing})`}>
          <rect x={facing > 0 ? -12 * sc : -lootW + 12 * sc} y={-6 * sc} width={lootW} height={28 * sc} rx={9 * sc} fill="#ffc53d" stroke={INK} strokeWidth={3 * sc} />
          <text x={facing > 0 ? -12 * sc + lootW / 2 : 12 * sc - lootW / 2} y={13 * sc} textAnchor="middle" fontSize={15 * sc} fontWeight={900} fill={INK} fontFamily="system-ui, sans-serif">
            {loot}
          </text>
        </g>
      )}
    </g>
  );
}

