import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { TR_TEAMS, trExhibit, type TrPublic } from "@vechirka/shared";
import { ExhibitArt, TR_INK } from "./exhibits";
import { Guard, Guide, Visitor, type Mood } from "./people";
import "./tour.css";

/** Кольори залів: стіна, візерунок, панелі, ніша, килим */
const HALLS = [
  { wall: "#2f6d5f", pat: "#3a7d6d", wood: "#5b3a2c", niche: "#234f47", rug: "#a83a3a" },
  { wall: "#8f3440", pat: "#a1434d", wood: "#472a2a", niche: "#6b2430", rug: "#2f5d6b" },
  { wall: "#34507f", pat: "#41608f", wood: "#553625", niche: "#263b61", rug: "#c98a2f" },
  { wall: "#b9813a", pat: "#c8924b", wood: "#4d3325", niche: "#8d5f27", rug: "#2f6d5f" },
  { wall: "#624a80", pat: "#735a92", wood: "#4a2f2b", niche: "#483561", rug: "#c45a4a" },
];

/** Поважні портрети стежать очима за гідом */
const PORTRAITS: ReactNode[] = [
  <>
    <path d="M-60 80C-60 34-30 22 0 22S60 34 60 80Z" fill="#3b4a6b" />
    <path d="M-40 36l80 30M-30 62h12M-6 70h12" stroke="#f2c14b" strokeWidth={6} />
    <path d="M-36-10L-34-56L-10-38H10L34-56L36-10C36 20 18 32 0 32S-36 20-36-10Z" fill="#c3c0c8" />
    <path d="M-7 6H7L0 14ZM0 14v6M-10 24Q0 16 10 24M-20 8l-26-6M-20 14l-26 4M20 8l26-6M20 14l26 4" fill="#f0a3b0" strokeWidth={3} />
  </>,
  <>
    <path d="M-70 80C-60 40-30 40 0 40S60 40 70 80Z" fill="#5a3f6b" />
    <path d="M-62 4C-62-60 62-60 62 4C50 34-50 34-62 4Z" fill="#fbf1dd" />
    <path d="M-62 4c8 10 14 0 20 12s14 0 20 10 14 0 22 2 14-2 22-2 12-6 20-10 12-2 20-12" fill="none" />
    <path d="M-12 14Q0 22 14 12" fill="none" />
  </>,
  <>
    <path d="M-60 80C-54 44-24 42 0 42S54 44 60 80Z" fill="#8a2f3a" />
    <path d="M-50 60h100" stroke="#fbf6ea" strokeWidth={12} />
    <path d="M-52-4C-30-40 30-40 52-4C30 36-30 36-52-4ZM52-4L76-26V20Z" fill="#6cc0d2" />
    <path d="M-34-36L-40-66L-20-50L0-70L18-50L38-66L32-34Z" fill="#f2c14b" />
    <path d="M-44 8Q-34 2-28 12" fill="none" />
  </>,
  <>
    <path d="M-56 80C-52 46-24 44 0 44S52 46 56 80Z" fill="#33424f" />
    <path d="M-22 44L0 60L22 44L0 52Z" fill="#fbf6ea" />
    <path d="M-40-8C-48-56-10-72 14-60C46-52 48-20 40 10C34 44-34 46-40-8Z" fill="#c99b62" />
    <path d="M-26-44h4M20-40h4M26 14h4M-24 24h4" strokeWidth={5} stroke="#8d6434" />
    <path d="M-8 18Q4 10 18 18" fill="none" />
    <path d="M-20-64C-10-84 6-60 16-80" fill="none" stroke="#4f9a5b" strokeWidth={7} />
  </>,
];
const EYES = [-14, -22, -12, -10];

const Portrait = ({ i, x, y, k, look }: { i: number; x: number; y: number; k: number; look: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} stroke={TR_INK} strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round">
    <path d="M0-128L-40-98M0-128L40-98" strokeWidth={4} fill="none" />
    <path d="M-88-100H88V100H-88Z" fill="#d9a441" />
    <path d="M-88-100L-68-80M88-100L68-80M-88 100L-68 80M88 100L68 80" />
    <path d="M-68-80H68V80H-68Z" fill={["#5f7a4a", "#4b6f86", "#a3703f", "#7a4a55"][i]} />
    {PORTRAITS[i]}
    {[EYES[i] - (i === 2 ? 12 : 4), EYES[i] + 28].slice(i === 2 ? 0 : 0, i === 2 ? 1 : 2).map((ex) => (
      <g key={ex} transform={`translate(${ex} -12)`}>
        <circle r="9" fill="#fff" strokeWidth={3} />
        <circle className="tr-gaze" style={{ transform: `translate(${look * 4}px, 2px)` }} r="4" fill={TR_INK} strokeWidth={0} />
      </g>
    ))}
  </g>
);

const Hall = memo(function Hall({ n }: { n: number }) {
  const c = HALLS[n % HALLS.length];
  const id = `tr-pat-${n % HALLS.length}`;
  return (
    <g>
      <defs>
        <pattern id={id} width="72" height="96" patternUnits="userSpaceOnUse">
          <path d="M36 8C50 24 50 36 36 48C22 36 22 24 36 8ZM36 48V66M36 60C26 50 14 54 14 66C22 72 32 70 36 60C40 70 50 72 58 66C58 54 46 50 36 60Z" fill={c.pat} />
          <path d="M0 56C14 72 14 84 0 96M72 56C58 72 58 84 72 96" fill={c.pat} />
        </pattern>
      </defs>
      <path d="M0 0H1280V470H0Z" fill={c.wall} />
      <path d="M0 0H1280V470H0Z" fill={`url(#${id})`} />
      <g stroke={TR_INK} strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round">
        <path d="M-10-10H1290V44H-10Z" fill={c.wood} />
        <path d="M-10 44H1290V56H-10Z" fill="#d9a441" />
        {/* Панелі */}
        <path d="M-10 420H1290V478H-10Z" fill={c.wood} />
        <path d="M-10 408H1290V422H-10Z" fill="#d9a441" />
        {[60, 210, 360, 920, 1070, 1220].map((x) => (
          <path key={x} d={`M${x - 58} 434H${x + 58}V466H${x - 58}Z`} fill="none" strokeWidth={3.5} />
        ))}
        {/* Ніша з колонами */}
        <path d="M456 480V236C456 66 824 66 824 236V480Z" fill={c.niche} />
        <path d="M456 236C456 66 824 66 824 236" fill="none" strokeWidth={26} />
        <path d="M456 236C456 66 824 66 824 236" fill="none" stroke="#efe4cb" strokeWidth={17} />
        <path d="M612 84H668L660 122H620Z" fill="#d9a441" />
        {[446, 834].map((x) => (
          <g key={x}>
            <path d={`M${x - 22} 246H${x + 22}V464H${x - 22}Z`} fill="#efe4cb" />
            <path d={`M${x - 8} 262V452M${x + 8} 262V452`} stroke="#c9b891" strokeWidth={4} />
            <path d={`M${x - 32} 230H${x + 32}V250H${x - 32}ZM${x - 32} 458H${x + 32}V480H${x - 32}Z`} fill="#fbf6ea" />
          </g>
        ))}
        {/* Паркет */}
        <path d="M-10 478H1290V730H-10Z" fill="#b97a45" />
        <path d="M-10 512H1290M-10 556H1290M-10 612H1290M-10 682H1290" stroke="#8f5a30" strokeWidth={3.5} />
        <path d="M80 478L-60 730M210 478L120 730M340 478L300 730M940 478L980 730M1070 478L1160 730M1200 478L1340 730M470 478L460 730M820 478L830 730" stroke="#8f5a30" strokeWidth={3.5} />
        <path d="M440 500H840L960 740H320Z" fill={c.rug} />
        <path d="M456 512H824L930 740H350Z" fill="none" stroke="#f2d58a" strokeWidth={5} />
      </g>
    </g>
  );
});

/** Мотузка між залою й експонатом */
const Ropes = memo(function Ropes() {
  const posts = [70, 300, 530, 750, 980, 1210];
  return (
    <g stroke={TR_INK} strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round">
      {posts.slice(1).map((x, i) => (
        <g key={x} fill="none">
          <path d={`M${posts[i]} 566Q${(posts[i] + x) / 2} 622 ${x} 566`} strokeWidth={19} />
          <path d={`M${posts[i]} 566Q${(posts[i] + x) / 2} 622 ${x} 566`} stroke="#c23b45" strokeWidth={11} />
        </g>
      ))}
      {posts.map((x) => (
        <g key={x}>
          <path d={`M${x - 6} 560H${x + 6}V642H${x - 6}Z`} fill="#d9a441" />
          <circle cx={x} cy="552" r="12" fill="#f2c14b" />
          <path d={`M${x - 24} 650C${x - 20} 634 ${x + 20} 634 ${x + 24} 650Z`} fill="#d9a441" />
        </g>
      ))}
    </g>
  );
});

const Sheet = () => (
  <g stroke={TR_INK} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
    <path d="M-176 14C-168-90-140-170-112-214C-96-262-50-282-6-272C40-292 96-262 112-206C146-150 166-80 178 14C150 0 140 22 112 10C90-2 74 22 46 10C22-2 2 24-24 10C-52-4-70 22-98 8C-126-6-146 22-176 14Z" fill="#f4efe2" />
    <path d="M-112-214C-122-140-134-70-128-6M-60-244C-66-160-72-90-62-6M20-240C30-160 20-90 14 0M96-214C104-150 100-80 88-2M136-140C146-90 148-50 148 2" fill="none" stroke="#c9bfa8" strokeWidth={6} />
    <text x="0" y="-108" fontSize="120" fontWeight={900} textAnchor="middle" fill="#c23b45" strokeWidth={12} paintOrder="stroke" stroke="#f4efe2" fontFamily="'Unbounded Variable', sans-serif">
      ?
    </text>
  </g>
);

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** Де стоять гіди */
export const guideX = (n: number) => (n === 1 ? [300] : n === 2 ? [140, 330] : [100, 225, 350]);
export const visitorX = (i: number, n: number) => (1280 * (i + 0.5)) / n;

export function Scene({ g, name }: { g: TrPublic; name: (id: string) => string }) {
  const calm = useReducedMotion();
  // Хто щойно гукнув — той обернувся
  const [alert, setAlert] = useState<Record<string, boolean>>({});
  const last = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    for (const a of g.alarms)
      if (a.n > last.current) {
        last.current = a.n;
        setAlert((s) => ({ ...s, [a.who]: true }));
        timers.current.push(setTimeout(() => setAlert((s) => ({ ...s, [a.who]: false })), 2600));
      }
  }, [g.alarms]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const ex = trExhibit(g.exhibit);
  const looks = (id: string) => g.order.indexOf(id);
  const gx = guideX(g.guides.length);
  const talking = g.phase === "talk";
  const level = !talking && g.phase !== "guess" ? 0 : g.alarms.length > 5 ? 2 : g.alarms.length > 1 ? 1 : 0;
  const win = g.result && g.result.hidden * 2 >= g.result.total;
  const guideMood = (id: string): Mood => {
    if (talking) return g.talker !== id ? "ok" : g.alarms.length && Object.values(alert).some(Boolean) ? "nervous" : "talk";
    if (g.phase === "guess" || g.phase === "check") return "nervous";
    if (g.phase === "score") return win ? "joy" : "sad";
    return "ok";
  };
  const n = g.visitors.length;
  const vk = n > 7 ? 0.8 : 0.95;
  const look = talking ? -1 : g.phase === "prep" ? 0 : 1;
  return (
    <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" data-testid="tour-scene">
      <Hall n={Math.max(0, g.tour - 1)} />
      <Portrait i={(g.tour + 1) % 4} x={104} y={196} k={0.9} look={look} />
      <Portrait i={(g.tour + 2) % 4} x={306} y={214} k={0.72} look={look} />
      <Portrait i={(g.tour + 3) % 4} x={972} y={214} k={0.72} look={look} />
      <Portrait i={g.tour % 4} x={1172} y={196} k={0.9} look={look} />
      {/* Світло на експонат */}
      <path d="M622 122H658L812 480H468Z" fill="#fff3c4" opacity={g.phase === "prep" ? 0.12 : 0.24} />
      <ellipse cx="640" cy="566" rx="214" ry="22" fill="#000" opacity={0.25} />
      <g stroke={TR_INK} strokeWidth={5} strokeLinejoin="round">
        <path d="M480 452H800V560H480Z" fill="#efe4cb" />
        <path d="M456 436H824V458H456ZM456 552H824V574H456Z" fill="#fbf6ea" />
        <path d="M498 468H782V542H498Z" fill="#d9a441" />
      </g>
      <foreignObject x="500" y="470" width="280" height="70">
        <div className="flex h-full flex-col items-center justify-center text-center leading-tight text-[#1b1626]">
          <b className="font-display text-[19px] leading-[1.1] font-black text-balance">{ex ? ex.title : "Прошу не підглядати"}</b>
          {ex && ex.title.length < 28 && <span className="mt-0.5 text-[14px] font-bold">{ex.plate}</span>}
        </div>
      </foreignObject>
      {g.exhibit && (
        <g transform="translate(640 438) scale(1.12)">
          <ExhibitArt id={g.exhibit} />
        </g>
      )}
      <AnimatePresence initial={false}>
        {!g.exhibit && g.phase !== "intro" && (
          <motion.g key={`sheet-${g.tour}`} initial={false} exit={calm ? { opacity: 0 } : { y: -620, x: 180, rotate: 24, transition: { duration: 0.85, ease: [0.5, 0, 0.8, 0.5] } }}>
            <g transform="translate(640 438) scale(1.12)">
              <Sheet />
            </g>
          </motion.g>
        )}
      </AnimatePresence>
      <g transform="translate(1130 566) scale(0.92)">
        <Guard level={level} />
      </g>
      {g.guides.map((id, i) => (
        <g key={id} transform={`translate(${gx[i]} 578)`}>
          <Guide i={looks(id)} mood={guideMood(id)} point={i === g.guides.length - 1 && g.phase !== "prep"} />
        </g>
      ))}
      <Ropes />
      {g.visitors.map((id, i) => {
        const x = visitorX(i, n);
        const done = g.done.includes(id);
        const team = g.teams?.members.findIndex((t) => t.includes(id)) ?? -1;
        const w = Math.min(170, 1280 / n - 8);
        return (
          <g key={id} transform={`translate(${x} 0)`}>
            <g transform={`translate(0 ${done ? 706 : 716}) scale(${vk})`} style={{ transition: "transform 0.2s" }}>
              <Visitor i={looks(id)} alert={!!alert[id]} mood={g.phase === "score" ? ((g.result?.gained[id] ?? 0) >= 80 ? "joy" : "ok") : undefined} />
            </g>
            {done && (
              <g className="tr-pop" stroke={TR_INK} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round">
                <circle cx={46 * vk} cy={562} r="17" fill="#7bc47f" />
                <path d={`M${46 * vk - 8} 562l6 7 10-13`} fill="none" strokeWidth={5.5} />
              </g>
            )}
            <foreignObject x={-w / 2} y="680" width={w} height="34">
              <div className="flex h-full items-center justify-center">
                <span className="max-w-full truncate rounded-lg border-[2.5px] border-[#1b1626] px-2 text-[17px] leading-6 font-black text-[#1b1626]" style={{ background: team >= 0 ? TR_TEAMS[team].color : "#fbf6ea" }}>{clip(name(id), 16)}</span>
              </div>
            </foreignObject>
          </g>
        );
      })}
    </svg>
  );
}
