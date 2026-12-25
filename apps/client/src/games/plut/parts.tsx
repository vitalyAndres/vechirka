import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { AVATARS, PL_COLORS, PL_FINGERS, PL_LIVES, type PlAsk, type PlCall, type PlPublic, type PlSide, type PlTable } from "@vechirka/shared";
import { drawPlate, INK, Painter, tvLayout, type Scene } from "./paint";

export const cap = (s: string) => s.charAt(0).toLocaleUpperCase("uk") + s.slice(1);
export const skinOf = (avatar: number | undefined) => AVATARS[avatar ?? 0]?.color ?? "#ff8a3d";
export const SIDE_BG = ["var(--s0)", "var(--s1)"] as const;

/** Тарілка тим самим малюнком, що й на столі */
export function Plate({ color, className = "", style }: { color: number; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!.getContext("2d")!;
    c.clearRect(0, 0, 160, 160);
    drawPlate(c, 78, 76, 68, color);
  }, [color]);
  return <canvas ref={ref} width={160} height={160} className={`block ${className}`} style={style} />;
}

const Svg = ({ children, box = "0 0 64 64", className = "" }: { children: ReactNode; box?: string; className?: string }) => (
  <svg viewBox={box} className={`block h-full w-full ${className}`} fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

/** Ложка й виделка — знаки двох боків */
export const Cutlery = ({ side }: { side: PlSide }) => (
  <Svg box="0 0 32 64">
    {side === 0 ? (
      <>
        <path d="M13 30h6l2 26q0 5-5 5t-5-5z" fill="#eef2f7" />
        <ellipse cx="16" cy="18" rx="11" ry="15" fill="#eef2f7" />
        <path d="M11 12q1-4 4-5" stroke="#fff" />
      </>
    ) : (
      <path d="M5 4v14q0 9 7 11l-1 27q0 5 5 5t5-5l-1-27q7-2 7-11V4h-5v14h-3.500V4h-5v14H10V4z" fill="#eef2f7" />
    )}
  </Svg>
);

const FINGERS: [number, number, number, number, number][] = [
  // x, y, ширина, довжина, нахил
  [13, 44, 13, 24, -52],
  [23, 34, 11, 28, -10],
  [35, 32, 11, 31, 0],
  [46, 34, 11, 28, 8],
  [56, 38, 10, 22, 18],
];
/** Долоня, на якій видно потрібний палець */
export const Hand = ({ finger, fill = "#f7b916", was }: { finger: number; fill?: string; was?: number }) => (
  <Svg box="-8 -6 84 84">
    {FINGERS.map(([x, y, w, h, a], i) => (
      <g key={i} transform={`rotate(${a} ${x} ${y})`}>
        <rect x={x - w / 2} y={i === finger ? y - h - 5 : y - h * (i === was ? 0.62 : 0.6)} width={w} height={(i === finger ? h + 5 : h * 0.6) + 12} rx={w / 2} fill={i === finger ? fill : i === was ? "#bfb4a4" : "#fff"} />
      </g>
    ))}
    <path d="M17 42Q18 32 36 32T60 42L56 62Q54 73 40 73H34Q24 73 21 62z" fill="#fff" />
    <path d="M19 45Q21 36 36 36T57 45" stroke="#fff" strokeWidth={9} />
  </Svg>
);

export const PhoneIcon = () => (
  <Svg>
    <rect x="6" y="16" width="52" height="32" rx="6" fill="#fffaf0" />
    {[0, 1, 2].map((i) => [0, 1].map((j) => <circle key={`${i}${j}`} cx={20 + i * 12} cy={26 + j * 12} r={4} fill={PL_COLORS[(i + j * 2) % 4].hex} strokeWidth={2.5} />))}
  </Svg>
);
export const ChefIcon = () => (
  <Svg>
    <path d="M18 34Q4 32 8 20 12 10 22 14 26 4 36 6q8 1 9 9 12-2 12 9 0 9-11 10V56H18z" fill="#fff" />
    <path d="M18 46h28M27 30v7M37 30v7" />
  </Svg>
);
export const TwoHands = () => (
  <Svg box="0 0 120 64">
    <path d="M2 24Q40 14 58 34 76 54 100 42" stroke={INK} strokeWidth={19} />
    <path d="M2 24Q40 14 58 34 76 54 100 42" stroke="#ff8a3d" strokeWidth={12} />
    <path d="M118 24Q84 10 62 32 44 52 20 44" stroke={INK} strokeWidth={19} />
    <path d="M118 24Q84 10 62 32 44 52 20 44" stroke="#8d6bf0" strokeWidth={12} />
    {[
      [100, 42],
      [20, 44],
    ].map(([x, y]) => (
      <g key={x} strokeWidth={2} fill="#fff">
        <circle cx={x - 3.500} cy={y - 1} r={3.6} />
        <circle cx={x + 3.500} cy={y - 1} r={3.6} />
        <circle cx={x - 3.500} cy={y - 1} r={1} fill={INK} />
        <circle cx={x + 3.500} cy={y - 1} r={1} fill={INK} />
      </g>
    ))}
  </Svg>
);

/** Скільки разів бік ще може на мить відпустити палець */
export const Lives = ({ left, className = "h-[1.1em]" }: { left: number; className?: string }) => (
  <span className="inline-flex gap-[0.15em]" aria-label={`запасу: ${left}`}>
    {Array.from({ length: PL_LIVES }, (_, i) => (
      <svg key={i} viewBox="0 0 20 26" className={className} stroke={INK} strokeWidth={3} strokeLinejoin="round" aria-hidden>
        <path d="M10 2Q18 13 18 17A8 7.500 0 0 1 2 17Q2 13 10 2z" fill={i < left ? "#6cc8ff" : "none"} opacity={i < left ? 1 : 0.35} />
      </svg>
    ))}
  </span>
);

export const TWIST_TITLE = { dark: "Під кришками", both: "Разом!", swap: "Заміна пальця", rush: "Бігом!" } as const;
export const askLine = (a: PlAsk) => ({ finger: cap(PL_FINGERS[a.finger].title), was: a.was === undefined ? null : `замість ${PL_FINGERS[a.was].of}`, color: PL_COLORS[a.color] });

/** Живий стіл на canvas: заповнює батьківський елемент */
export function Board({ scene, className = "" }: { scene: Scene; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const now = useRef(scene);
  now.current = scene;
  useEffect(() => {
    const el = ref.current!;
    const c = el.getContext("2d")!;
    const painter = new Painter(c, matchMedia("(prefers-reduced-motion: reduce)").matches);
    let W = 0;
    let H = 0;
    const ratio = Math.min(1.5, devicePixelRatio || 1);
    const fit = () => {
      W = el.clientWidth;
      H = el.clientHeight;
      el.width = Math.round(W * ratio);
      el.height = Math.round(H * ratio);
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    let prev = performance.now();
    let raf = 0;
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - prev) / 1000);
      prev = t;
      if (W && H) painter.draw(now.current, tvLayout(W, H), W, H, dt, ratio);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);
  return <canvas ref={ref} className={`absolute inset-0 h-full w-full ${className}`} />;
}

/** Стіл для заставки: пальці самі плутаються за сценарієм */
export function demoScene(step: number): Scene {
  const board = [1, 3, 0, 2, 0, 2, 1, 3, 3, 1, 2, 0, 2, 0, 3, 1, 1, 3, 0, 2, 0, 2, 1, 3];
  const route: [PlSide, number, number, number][] = [
    [0, 0, 1, 17],
    [1, 0, 4, 6],
    [0, 1, 4, 11],
    [1, 1, 1, 12],
    [0, 0, 1, 5],
    [1, 0, 4, 18],
    [0, 1, 4, 3],
    [1, 1, 1, 21],
  ];
  const spots: PlTable["spots"] = [[], []];
  const eaten: number[] = [];
  for (const [s, slot, finger, cell] of route.slice(0, step)) {
    if (spots[s][slot]) eaten.push(spots[s][slot].cell);
    spots[s][slot] = { finger, cell };
  }
  const table: PlTable = { id: 0, ids: ["", ""], device: null, ready: true, spots, eaten, need: [false, false], lives: [2, 2], calls: 0, broken: false, out: null };
  return { table, board, call: null, skin: ["#ff8a3d", "#8d6bf0"], hands: [true, true] };
}

export const callOf = (g: PlPublic): PlCall | null => (g.phase === "play" ? g.call : null);
