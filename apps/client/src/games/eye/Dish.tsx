import { useId, type ReactNode } from "react";
import { eyeAlong, eyeAngle, eyeClip, eyeJudge, eyeLevel, eyePea, eyeSolve, type EyeLine, type EyeRing, type EyeTask } from "@vechirka/shared";

export const INK = "#14222b";
export const BOARD = "#e2bd86";

const d = (rings: EyeRing[]) =>
  rings
    .filter((r) => r.length > 4)
    .map((r) => {
      let s = `M${r[0]} ${r[1]}`;
      for (let i = 2; i < r.length; i += 2) s += `L${r[i]} ${r[i + 1]}`;
      return s + "Z";
    })
    .join("");

const dot = (x: number, y: number, r: number, fill: string, stroke = 0) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={fill} stroke={INK} strokeWidth={stroke} />;

/** Прикраси страв: малюємо пласко, товстою лінією, у межах обрису */
const FOOD: Record<string, { fill: string; art?: ReactNode; over?: ReactNode }> = {
  pizza: {
    fill: "#d98a3d",
    art: (
      <>
        <circle cx={500} cy={500} r={382} fill="#f6c544" />
        <path d="M250 330q60-50 120 0t130-20q80-40 140 40t110 140q-10 110-90 130t-120 100q-110 40-190-30t-130-90q-60-150 30-270z" fill="#f9d873" />
        {[[380, 330], [620, 300], [730, 480], [560, 520], [330, 540], [440, 700], [660, 700], [240, 420]].map(([x, y]) => dot(x, y, 58, "#d4452f", 11))}
        {[[500, 400], [690, 600], [300, 660], [520, 790], [540, 210], [800, 590]].map(([x, y], i) => (
          <path key={i} d={`M${x} ${y}q30-34 60 0q-30 34-60 0z`} fill="#3c8f4c" stroke={INK} strokeWidth={8} />
        ))}
      </>
    ),
  },
  melon: {
    fill: "#2f8a4a",
    art: (
      <>
        <path d="M100 290A400 400 0 0 0 900 290Z" fill="#e9f1c2" />
        <path d="M135 290A365 365 0 0 0 865 290Z" fill="#ea4b4f" />
        {[[260, 370], [400, 350], [560, 360], [720, 370], [330, 470], [480, 460], [640, 470], [420, 570], [560, 570]].map(([x, y], i) => (
          <ellipse key={i} cx={x} cy={y} rx={11} ry={20} fill={INK} />
        ))}
      </>
    ),
  },
  cheese: { fill: "#f7c53b", art: <path d="M50 610L950 400V450L60 665Z" fill="#fbe08a" /> },
  donut: {
    fill: "#d79a55",
    art: (
      <>
        <path d="M500 105q110-10 190 50t130 130q60 90 40 200t-90 190q-60 90-170 120t-200 10q-120-20-190-110t-90-200q-10-130 60-220t150-120q80-50 170-50z" fill="#f08fb4" stroke={INK} strokeWidth={9} />
        {[[300, 300, 30], [420, 210, 80], [640, 210, 10], [760, 350, 60], [800, 520, 120], [700, 700, 30], [520, 780, 90], [340, 700, 150], [230, 520, 60], [360, 440, 10], [640, 640, 100], [520, 670, 20]].map(([x, y, a], i) => (
          <rect key={i} x={x - 26} y={y - 8} width={52} height={16} rx={8} transform={`rotate(${a} ${x} ${y})`} fill={["#fff", "#43a5e0", "#f7d23e", "#3fae6a"][i % 4]} />
        ))}
      </>
    ),
  },
  heart: { fill: "#e5484d", art: <path d="M250 330q20-120 130-130" fill="none" stroke="#ffb3ad" strokeWidth={46} strokeLinecap="round" /> },
  star: {
    fill: "#eeb23c",
    art: (
      <>
        <path d="M500 190L576 420 820 428 625 575 692 805 500 670 308 805 375 575 180 428 424 420Z" fill="#fff3d9" />
        {[[500, 340], [380, 480], [620, 480], [430, 640], [570, 640], [500, 500]].map(([x, y], i) => dot(x, y, 24, ["#e5484d", "#43a5e0", "#3fae6a"][i % 3]))}
      </>
    ),
  },
  fish: {
    fill: "#4aa3c7",
    art: (
      <>
        <path d="M60 520q160 150 380 150t330-110l200 220H60z" fill="#a9dcea" />
        <path d="M330 300q70 190 0 400M450 380q40 40 0 90M560 390q40 40 0 90M450 520q40 40 0 90M560 520q40 40 0 90M660 440q36 44 0 100" fill="none" stroke={INK} strokeWidth={11} strokeLinecap="round" />
        {dot(200, 450, 36, "#fff", 11)}
        {dot(192, 454, 14, INK)}
      </>
    ),
  },
  pear: {
    fill: "#bccb3f",
    art: (
      <>
        <path d="M640 330q190 220 190 430T660 930q90-160 60-330T600 140z" fill="#9fb130" />
        {[[400, 620], [460, 740], [360, 760], [500, 560], [540, 820], [440, 850]].map(([x, y]) => dot(x, y, 9, "#6d7c1f"))}
      </>
    ),
  },
  mushroom: {
    fill: "#f3e3c4",
    art: (
      <>
        <path d="M40 40H960V480q-460 90-920 0z" fill="#d8432f" stroke={INK} strokeWidth={10} />
        {[[300, 250, 52], [520, 190, 60], [700, 330, 56], [440, 390, 46], [210, 420, 42], [840, 440, 34]].map(([x, y, r]) => dot(x, y, r, "#fff"))}
        <path d="M430 620v220M500 640v240M570 620v220" stroke="#cdb48a" strokeWidth={10} strokeLinecap="round" />
      </>
    ),
  },
  boot: {
    fill: "#8c5a34",
    art: (
      <>
        <path d="M200 60H700V200H200z" fill="#e8dcc4" stroke={INK} strokeWidth={10} />
        <path d="M200 840H980V960H200z" fill="#3b2a20" />
        <path d="M430 340l130 40M425 430l140 40M420 520l170 50" stroke="#f0c35c" strokeWidth={16} strokeLinecap="round" />
      </>
    ),
  },
  cloud: { fill: "#f4f8fb", art: <path d="M60 640q240 90 420 40t480-60v220H60z" fill="#cfdfea" /> },
  croissant: {
    fill: "#dc9440",
    art: (
      <>
        <path d="M300 250q-40 130 10 330M430 200q-10 160 20 340M570 200q10 160-20 340M700 250q40 130-10 330M170 390q0 120 60 260M830 390q0 120-60 260" fill="none" stroke="#a5601f" strokeWidth={18} strokeLinecap="round" />
        <path d="M240 340q110-90 260-90" fill="none" stroke="#f6c680" strokeWidth={22} strokeLinecap="round" />
      </>
    ),
  },
  egg: {
    fill: "#fffaf0",
    art: (
      <>
        <circle cx={470} cy={480} r={170} fill="#f7ab27" stroke={INK} strokeWidth={10} />
        <path d="M380 420q30-60 100-62" fill="none" stroke="#ffe3a0" strokeWidth={26} strokeLinecap="round" />
      </>
    ),
  },
  whale: {
    fill: "#3f6fb0",
    art: (
      <>
        <path d="M40 600q200 90 420 60t380-120q-40 330-400 330T40 780z" fill="#d7e6f3" />
        <path d="M160 690q60 60 0 90M260 700q60 60 0 100M360 700q60 60 0 100" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
        {dot(200, 480, 20, INK)}
        <path d="M110 570q70 40 150 10" fill="none" stroke={INK} strokeWidth={12} strokeLinecap="round" />
      </>
    ),
  },
  scrap: { fill: "#7fb8a4", art: <path d="M-100 300L300-100M-100 500L500-100M-100 700L700-100M-100 900L900-100M0 1000L1000 0M200 1000L1000 200M400 1000L1000 400M600 1000L1000 600M800 1000L1000 800" stroke="#5f9c87" strokeWidth={26} /> },
};
const DRINK: Record<string, string> = { glass: "#c33a4b", martini: "#8fc45a", bottle: "#3f8f6a", flask: "#8f5bc4", vase: "#4a9bd1", hourglass: "#e5b34d", wine: "#93243f", gumboot: "#8a6a42" };

/** Ніж із вістрям у (x, y), лезо вздовж deg */
export const Knife = ({ x, y, deg, k = 1 }: { x: number; y: number; deg: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${deg}) scale(${k})`} stroke={INK} strokeWidth={9} strokeLinejoin="round">
    <path d="M0 0Q-60-46-250-46V0Z" fill="#e8eef0" />
    <rect x={-400} y={-50} width={150} height={44} rx={16} fill="#b8452f" />
  </g>
);

export interface DishProps {
  task: EyeTask;
  v: number[] | null;
  /** 0 — ціле, 1 — шматки роз'їхались */
  open?: number;
  /** Показати, скільки зайвого чи бракує */
  truth?: number | null;
  /** split: підписати кожну частину відсотком (цілим, щоб не злипались) */
  labels?: number[];
  /** Не видно самої страви, лише розріз */
  dark?: boolean;
  /** Лінії розрізу ще рухають */
  live?: boolean;
  pouring?: boolean;
  /** У скільки разів усе зменшено (для товщини ліній) */
  u?: number;
}

/** Страва з розрізом: координати стола 0…1000 */
export function Dish({ task, v, open = 0, truth = null, labels, dark = false, live = false, pouring = false, u = 1 }: DishProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  if (task.kind === "pour") return <Vessel task={task} v={v?.[0] ?? 0} truth={truth} dark={dark} pouring={pouring} id={id} />;
  if (task.kind === "rope") return <Rope task={task} s={v?.[0] ?? null} open={open} truth={truth} dark={dark} live={live} u={u} />;
  if (task.kind === "guess" && task.peas) {
    const n = task.peas.length;
    return (
      <g opacity={dark ? 0 : 1}>
        <circle cx={500} cy={500} r={455} fill="#f7f4ea" stroke={INK} strokeWidth={14} />
        <circle cx={500} cy={500} r={408} fill="none" stroke="#d6d0bd" strokeWidth={9} />
        {[...task.peas].map((c, i) => {
          const [x, y] = eyePea(i, n);
          return <circle key={i} cx={x} cy={y} r={Math.min(30, 205 / Math.sqrt(n))} fill={c === "1" ? "#4fae4a" : "#f0a63a"} stroke={INK} strokeWidth={7} />;
        })}
      </g>
    );
  }
  const f = FOOD[task.item] ?? FOOD.scrap;
  const body = d(task.rings);
  const whole = (
    <g opacity={dark ? 0 : 1}>
      <path d={body} fill={f.fill} fillRule="evenodd" />
      <g clipPath={`url(#b${id})`}>{f.art}</g>
      {task.paint && <path d={d(eyeClip(task.rings, task.paint))} fill="#2f5fd0" fillRule="evenodd" opacity={0.88} />}
      <path d={body} fill="none" stroke={INK} strokeWidth={14} strokeLinejoin="round" />
    </g>
  );
  const defs = (
    <clipPath id={`b${id}`}>
      <path d={body} clipRule="evenodd" />
    </clipPath>
  );

  if (task.kind === "split" && v) return (<>{defs}<Split task={task} v={v} labels={labels} open={open} whole={whole} id={id} live={live} u={u} /></>);
  if (task.kind !== "cut" || !v) return (<>{defs}{whole}</>);

  const line = v as EyeLine;
  const deg = eyeAngle(line);
  const a = (deg * Math.PI) / 180;
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  const [mx, my] = [(line[0] + line[2]) / 2, (line[1] + line[3]) / 2];
  // Дві півплощини: ліворуч і праворуч від ножа
  const half = (s: 1 | -1) => {
    const p = (al: number, ac: number) => `${mx + ux * al + uy * ac} ${my + uy * al - ux * ac}`;
    return `M${p(-3000, 0)}L${p(3000, 0)}L${p(3000, 3000 * s)}L${p(-3000, 3000 * s)}Z`;
  };
  let extra: ReactNode = null;
  if (truth !== null) {
    const got = eyeJudge(task, truth, v).got[0];
    // Бік, який зарахували, — лівий чи правий
    const mineLeft = Math.abs(eyeJudge({ ...task, target: got }, got, v).got[0] - got) < 0.2 && isLeft(task, line, got);
    const ideal = eyeSolve(task.rings, deg, mineLeft ? truth : 100 - truth);
    const back = (l: EyeLine): EyeLine => [l[2], l[3], l[0], l[1]];
    extra = <path d={d(eyeClip(eyeClip(task.rings, line), back(ideal))) + d(eyeClip(eyeClip(task.rings, back(line)), ideal))} fill={`url(#h${id})`} fillRule="evenodd" stroke="#fff" strokeWidth={8} />;
  }
  const gap = open * 42;
  const [cx1, cy1] = [mx - ux * 1500, my - uy * 1500];
  return (
    <>
      <defs>
        {defs}
        <clipPath id={`l${id}`}><path d={half(1)} /></clipPath>
        <clipPath id={`r${id}`}><path d={half(-1)} /></clipPath>
        <pattern id={`h${id}`} width={36} height={36} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={36} height={36} fill="#ff3b30" />
          <rect width={14} height={36} fill="#fff" />
        </pattern>
      </defs>
      {[1, -1].map((s) => (
        <g key={s} transform={`translate(${uy * gap * s} ${-ux * gap * s})`}>
          <g clipPath={`url(#${s > 0 ? "l" : "r"}${id})`}>
            {whole}
            {extra}
            {open > 0 && <path d={body} fill="none" stroke={INK} strokeWidth={14} strokeLinejoin="round" />}
          </g>
        </g>
      ))}
      {open === 0 && (
        <g strokeLinecap="round">
          <line x1={cx1} y1={cy1} x2={cx1 + ux * 3000} y2={cy1 + uy * 3000} stroke={INK} strokeWidth={11 * u} />
          <line x1={cx1} y1={cy1} x2={cx1 + ux * 3000} y2={cy1 + uy * 3000} stroke="#fff" strokeWidth={5 * u} />
        </g>
      )}
    </>
  );
}

const isLeft = (task: EyeTask, line: EyeLine, got: number) => {
  const all = eyeClip(task.rings, line);
  const area = (r: EyeRing[]) => r.reduce((s, x, i) => { let a = 0; for (let k = 0, j = x.length - 2; k < x.length; j = k, k += 2) a += x[j] * x[k + 1] - x[k] * x[j + 1]; return s + (i ? -1 : 1) * Math.abs(a / 2); }, 0);
  return Math.abs((area(all) / area(task.rings)) * 100 - got) < 0.3;
};

function Split({ task, v, labels, open, whole, id, live, u }: { task: EyeTask; v: number[]; labels?: number[]; open: number; whole: ReactNode; id: string; live: boolean; u: number }) {
  const [cx, cy] = task.center!;
  const a = [...v].sort((x, y) => x - y);
  const at = (deg: number, r: number) => [cx + Math.cos((deg * Math.PI) / 180) * r, cy + Math.sin((deg * Math.PI) / 180) * r];
  return (
    <>
      <defs>
        {a.map((x, i) => {
          const span = (((a[(i + 1) % a.length] - x) % 360) + 360) % 360 || 360;
          const steps = Math.max(2, Math.ceil(span / 20));
          const pts = Array.from({ length: steps + 1 }, (_, k) => at(x + (span * k) / steps, 3000).join(" "));
          return (
            <clipPath key={i} id={`w${i}${id}`}>
              <path d={`M${cx} ${cy}L${pts.join("L")}Z`} />
            </clipPath>
          );
        })}
      </defs>
      {a.map((x, i) => {
        const span = (((a[(i + 1) % a.length] - x) % 360) + 360) % 360 || 360;
        const [dx, dy] = at(x + span / 2, open * 55);
        return (
          <g key={i} transform={`translate(${dx - cx} ${dy - cy})`}>
            <g clipPath={`url(#w${i}${id})`}>{whole}</g>
            {labels && (
              <text x={at(x + span / 2, 165)[0]} y={at(x + span / 2, 165)[1] + 34} textAnchor="middle" fontSize={100} className="font-display font-black" fill="#fff" stroke={INK} strokeWidth={22} strokeLinejoin="round" paintOrder="stroke">
                {Math.round(labels[i])}
              </text>
            )}
          </g>
        );
      })}
      {open === 0 &&
        a.map((x, i) => {
          const [ex, ey] = at(x, 1500);
          return (
            <g key={i}>
              <line x1={cx} y1={cy} x2={ex} y2={ey} stroke={INK} strokeWidth={12 * u} />
              <line x1={cx} y1={cy} x2={ex} y2={ey} stroke="#fff" strokeWidth={5 * u} />
            </g>
          );
        })}
      {live && <circle cx={cx} cy={cy} r={20 * u} fill="#fff" stroke={INK} strokeWidth={9 * u} />}
    </>
  );
}

function Rope({ task, s, open, truth, dark, live, u }: { task: EyeTask; s: number | null; open: number; truth: number | null; dark: boolean; live: boolean; u: number }) {
  const path = task.path!;
  const lace = task.item === "shoelace";
  const cut = s === null ? null : eyeAlong(path, s);
  const upTo = (from: number, to: number) => {
    const a = eyeAlong(path, from);
    const b = eyeAlong(path, to);
    const n = path.length / 2;
    let str = `M${a.x} ${a.y}`;
    // Проміжні вершини — за часткою довжини
    let run = 0;
    const lens: number[] = [0];
    for (let i = 1; i < n; i++) lens.push((run += Math.hypot(path[i * 2] - path[i * 2 - 2], path[i * 2 + 1] - path[i * 2 - 1])));
    for (let i = 0; i < n; i++) if (lens[i] / run > from && lens[i] / run < to) str += `L${path[i * 2]} ${path[i * 2 + 1]}`;
    return str + `L${b.x} ${b.y}`;
  };
  const w = lace ? 40 : 74;
  const piece = (from: number, to: number, faded: boolean) => (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={faded ? 0.45 : 1}>
      <path d={upTo(from, to)} stroke={INK} strokeWidth={w + 24} />
      <path d={upTo(from, to)} stroke={lace ? "#e9e4d4" : "#c65a45"} strokeWidth={w} />
      <path d={upTo(from, to)} stroke={lace ? "#d1453b" : "#eb9a84"} strokeWidth={lace ? 14 : 16} strokeDasharray={lace ? "26 40" : "60 90"} transform={lace ? undefined : "translate(-10 -14)"} />
    </g>
  );
  const small = cut && s! > 0.5;
  const mine = truth === null || s === null ? null : Math.abs(s * 100 - truth) <= Math.abs((1 - s) * 100 - truth) ? 0 : 1;
  const ideal = truth === null || mine === null ? null : eyeAlong(path, (mine ? 100 - truth : truth) / 100);
  const mark = (p: { x: number; y: number; deg: number }, color: string, len: number) => {
    const a = ((p.deg + 90) * Math.PI) / 180;
    const [dx, dy] = [Math.cos(a) * len, Math.sin(a) * len];
    return (
      <g strokeLinecap="round">
        <line x1={p.x - dx} y1={p.y - dy} x2={p.x + dx} y2={p.y + dy} stroke={INK} strokeWidth={26 * u} />
        <line x1={p.x - dx} y1={p.y - dy} x2={p.x + dx} y2={p.y + dy} stroke={color} strokeWidth={13 * u} />
      </g>
    );
  };
  const g = open * 0.012;
  return (
    <>
      <g opacity={dark ? 0 : 1}>
        {cut && open > 0 ? (
          <>
            {piece(0, Math.max(0.002, s! - g), mine === 1)}
            {piece(Math.min(0.998, s! + g), 1, mine === 0)}
          </>
        ) : (
          piece(0, 1, false)
        )}
      </g>
      {ideal && mark(ideal, "#35c46f", 78)}
      {cut && (open === 0 || truth !== null) && mark(cut, open ? "#ff5a4d" : "#fff", 92 + (u - 1) * 60)}
      {cut && live && <Knife x={cut.x} y={cut.y} deg={small ? 40 : -40} k={0.7 * Math.min(2, u)} />}
    </>
  );
}

function Vessel({ task, v, truth, dark, pouring, id }: { task: EyeTask; v: number; truth: number | null; dark: boolean; pouring: boolean; id: string }) {
  const [ring] = task.rings;
  const xs = ring.filter((_, i) => i % 2 === 0);
  const ys = ring.filter((_, i) => i % 2);
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const mouth = xs.filter((_, i) => ys[i] <= top + 20);
  const cx = (Math.min(...mouth) + Math.max(...mouth)) / 2;
  const level = v <= 0 ? bottom : v >= 100 ? top : eyeLevel(task.rings, v);
  const color = DRINK[task.item] ?? "#4a9bd1";
  const body = d(task.rings);
  const stem = task.item === "martini" || task.item === "wine";
  const goal = truth !== null ? eyeLevel(task.rings, truth) : null;
  const wide = goal === null ? [0, 0] : [Math.min(...xs) - 30, Math.max(...xs) + 30];
  return (
    <>
      <defs>
        <clipPath id={`v${id}`}>
          <path d={body} />
        </clipPath>
      </defs>
      <g opacity={dark ? 0 : 1}>
        {stem && <path d={`M500 ${bottom - 12}V930M340 945H660`} stroke={INK} strokeWidth={34} strokeLinecap="round" />}
        {stem && <path d={`M500 ${bottom - 6}V930M340 945H660`} stroke="#dcebf0" strokeWidth={13} strokeLinecap="round" />}
        {v > 100 && <ellipse cx={500} cy={965} rx={200 + (v - 100) * 18} ry={34} fill={color} stroke={INK} strokeWidth={9} />}
        <path d={body} fill="#eef6f8" fillOpacity={0.92} />
        {pouring && <rect x={cx - 13} y={-60} width={26} height={level + 60} fill={color} />}
        <g clipPath={`url(#v${id})`}>
          <rect x={0} y={level} width={1000} height={1000} fill={color} />
          <rect x={0} y={level} width={1000} height={16} fill="#fff" opacity={0.45} />
          <path d={`M${Math.min(...xs) + 60} ${top + 60}V${bottom - 60}`} stroke="#fff" strokeWidth={24} strokeLinecap="round" opacity={0.35} />
        </g>
        <path d={body} fill="none" stroke={INK} strokeWidth={16} strokeLinejoin="round" />
      </g>
      {goal !== null && <path d={`M${wide[0]} ${goal}H${wide[1]}`} stroke="#fff" strokeWidth={22} strokeLinecap="round" />}
      {goal !== null && <path d={`M${wide[0]} ${goal}H${wide[1]}`} stroke="#1f9d55" strokeWidth={11} strokeLinecap="round" strokeDasharray="34 24" />}
    </>
  );
}

/** Дошка, на якій лежить страва */
export function Board({ children, className = "", dark = false, zoom = 1 }: { children: ReactNode; className?: string; dark?: boolean; zoom?: number }) {
  const w = 1080 * zoom;
  return (
    <svg viewBox={`${500 - w / 2} ${500 - w / 2} ${w} ${w}`} className={`block ${className}`} style={{ background: dark ? "#17130f" : BOARD }}>
      {!dark && <path d="M-2000 130H3000M-2000 390H3000M-2000 640H3000M-2000 880H3000" stroke="#d3a868" strokeWidth={10} />}
      {children}
    </svg>
  );
}
