import type { ReactNode } from "react";
import { TT_BOTS, type TtBotId, type TtItem } from "@vechirka/shared";

export const INK = "#1f1b18";
/** Колір номера: однаковий на арені, на картці й у телефоні */
export const TT_NUM = ["#c8322b", "#2a6fa8", "#d99a1c", "#3f8a4b"];
const STEEL = "#c9cdd0";

const Eyes = ({ x, y, r = 8, gap = 20, look = 3 }: { x: number; y: number; r?: number; gap?: number; look?: number }) => (
  <>
    <g className="tt-eyes" strokeWidth={3.5}>
      <circle cx={x} cy={y} r={r} fill="#fff" />
      <circle cx={x + gap} cy={y} r={r} fill="#fff" />
      <circle cx={x + look} cy={y + 1} r={r * 0.36} fill={INK} stroke="none" />
      <circle cx={x + gap + look} cy={y + 1} r={r * 0.36} fill={INK} stroke="none" />
    </g>
    <path className="tt-dead" d={[x, x + gap].map((c) => `M${c - 6} ${y - 6}l12 12M${c + 6} ${y - 6}l-12 12`).join("")} fill="none" strokeWidth={5} />
  </>
);
const Brow = ({ x, y, gap = 20 }: { x: number; y: number; gap?: number }) => <path d={`M${x - 9} ${y - 3}l16 6M${x + gap + 9} ${y - 3}l-16 6`} fill="none" strokeWidth={5} />;
const Wheel = ({ x, r = 13 }: { x: number; r?: number }) => (
  <g transform={`translate(${x} ${-r})`}>
    <circle r={r} fill="#3a3532" />
    <circle r={r * 0.4} fill={STEEL} strokeWidth={3} />
  </g>
);

/** Боєць збоку, дивиться праворуч; ноги в точці (0, 0), зріст близько 100. Зброя рухається змінною --w від 0 до 1 */
const ART: Record<TtBotId, (c: string) => ReactNode> = {
  // Каструля, що розмахує пательнею
  pan: (c) => (
    <>
      <Wheel x={-22} />
      <Wheel x={22} />
      <path d="M-38 -66H38L33 -18q-33 9-66 0z" fill={c} />
      <path d="M-44 -72H44V-62H-44z" fill="#a9754f" />
      <path d="M-52 -58q-12 0-12 10t12 10" fill="none" strokeWidth={6} transform="translate(12 0)" />
      <Eyes x={0} y={-45} gap={21} />
      <Brow x={0} y={-57} gap={21} />
      <g className="tt-pan">
        <path d="M-2 -70L6 -106" fill="none" strokeWidth={8} />
        <ellipse cx={10} cy={-124} rx={27} ry={22} fill="#3a3532" />
        <ellipse cx={10} cy={-125} rx={17} ry={13} fill="#5b534e" strokeWidth={3} />
      </g>
    </>
  ),
  // Ящик з інструментами й циркулярка
  saw: (c) => (
    <>
      <Wheel x={-24} />
      <Wheel x={12} />
      <path d="M-14 -72q0-16 13-16t13 16" fill="none" strokeWidth={7} transform="translate(-10 0)" />
      <rect x={-46} y={-72} width={74} height={52} rx={6} fill={c} />
      <path d="M-46 -52H28" strokeWidth={4} />
      <rect x={-15} y={-58} width={12} height={12} rx={2} fill="#f0c33c" strokeWidth={3} />
      <Eyes x={2} y={-61} gap={18} r={7} />
      <g transform="translate(44 -38)">
        <path d="M-24 0H0" strokeWidth={8} />
        <g className="tt-spin">
          <path d={Array.from({ length: 20 }, (_, i) => `${i ? "L" : "M"}${(Math.cos((i / 20) * 6.283) * (i % 2 ? 21 : 28)).toFixed(1)} ${(Math.sin((i / 20) * 6.283) * (i % 2 ? 21 : 28)).toFixed(1)}`).join("") + "z"} fill={STEEL} strokeWidth={4} />
          <path d="M-9 0H9M0 -9V9" strokeWidth={3} />
        </g>
      </g>
    </>
  ),
  // Вафельниця з лопаткою
  flip: (c) => (
    <>
      <Wheel x={-24} r={11} />
      <Wheel x={14} r={11} />
      <path d="M-44 -22V-46q0-8 8-8H22q10 0 10 10v22z" fill={c} />
      <path d="M-46 -58q4-22 36-22t38 22z" fill="#f4c75a" />
      <path d="M-34 -62l10-12M-18 -60l12-18M0 -60l10-15" strokeWidth={3} fill="none" />
      <Eyes x={-6} y={-41} gap={22} />
      <g className="tt-lift">
        <path d="M24 -14L44 -8" strokeWidth={8} fill="none" />
        <path d="M42 -13H78l4 9H40z" fill={STEEL} />
        <path d="M52 -12v7M62 -12v7" strokeWidth={3} />
      </g>
    </>
  ),
  // Коробка сірників
  match: (c) => (
    <>
      <Wheel x={-18} r={11} />
      <Wheel x={14} r={11} />
      {[-24, -10, 4, 18].map((x, i) => (
        <g key={x}>
          <path d={`M${x} -70V${-88 - (i % 2) * 8}`} stroke={INK} strokeWidth={9} />
          <path d={`M${x} -70V${-88 - (i % 2) * 8}`} stroke="#e9d29b" strokeWidth={4} />
          <circle cx={x} cy={-92 - (i % 2) * 8} r={6.5} fill="#c8322b" strokeWidth={3} />
        </g>
      ))}
      <rect x={-36} y={-74} width={66} height={54} rx={4} fill={c} />
      <path d="M-36 -34H30" stroke="#7a3416" strokeWidth={9} />
      <Eyes x={-6} y={-56} gap={21} />
      <path d="M-2 -40q9 7 18 0" fill="none" strokeWidth={4} />
      <path d="M28 -52h20v14H28z" fill="#5b534e" />
      <g className="tt-flame">
        <path d="M50 -45C74 -74 92 -52 128 -58 112 -46 136 -38 118 -34 128 -24 88 -22 50 -45z" fill="#f08a24" strokeWidth={4} />
        <path d="M54 -45C70 -58 84 -48 104 -48 90 -38 76 -34 54 -45z" fill="#ffd84d" stroke="none" />
      </g>
    </>
  ),
  // Банка з-під горошку зі стволом
  pea: (c) => (
    <>
      <Wheel x={-20} r={12} />
      <Wheel x={14} r={12} />
      <path d="M-34 -76V-24q31 10 62 0V-76z" fill={STEEL} />
      <path d="M-34 -66q31 9 62 0V-34q-31 10-62 0z" fill={c} />
      <ellipse cx={-3} cy={-77} rx={31} ry={8} fill="#e6e9ea" />
      <Eyes x={-10} y={-51} gap={21} />
      <g className="tt-recoil">
        <path d="M22 -62h42v18H22z" fill="#5b534e" />
        <path d="M62 -66h9v26h-9z" fill="#3a3532" />
      </g>
      {[-18, -5, 9].map((x, i) => (
        <circle key={x} cx={x} cy={-86 - (i % 2) * 5} r={8} fill="#8cc152" strokeWidth={3} />
      ))}
    </>
  ),
  // Дзиґа з лезами
  top: (c) => (
    <g className="tt-whirl">
      <path d="M-7 -26H7L0 0z" fill={STEEL} />
      <path d="M-62 -52L-34 -60V-46zM62 -52L34 -60V-46z" fill={STEEL} />
      <path d="M-42 -58H42Q34 -26 0 -20-34 -26-42 -58z" fill={c} />
      <ellipse cy={-60} rx={42} ry={12} fill="#a58bd6" />
      <path d="M-32 -46Q0 -34 32 -46" fill="none" stroke="#f0c33c" strokeWidth={6} />
      <path d="M-7 -70h14v-18H-7z" fill="#5b534e" />
      <circle cy={-92} r={8} fill="#c8322b" />
      <Eyes x={-9} y={-62} gap={20} r={7} />
    </g>
  ),
  // Чавунна ванна з рогами
  ram: (c) => (
    <>
      <Wheel x={-28} r={12} />
      <Wheel x={20} r={12} />
      <path d="M-52 -60H36q12 0 12 14 0 26-28 26H-32Q-48 -20-52 -60z" fill={c} />
      <path d="M-58 -68H40v10H-58z" fill="#d9cdb6" />
      <Eyes x={6} y={-44} gap={22} />
      <Brow x={6} y={-55} gap={22} />
      <path d="M30 -66C14 -100-20 -84-10 -66c6 11 20 5 15-4M44 -62C34 -104 78 -104 76 -76c-1 14-18 15-18 3" fill="none" stroke={INK} strokeWidth={17} />
      <path d="M30 -66C14 -100-20 -84-10 -66c6 11 20 5 15-4M44 -62C34 -104 78 -104 76 -76c-1 14-18 15-18 3" fill="none" stroke="#e9d29b" strokeWidth={8} />
    </>
  ),
  // Електрощиток
  plug: (c) => (
    <>
      <Wheel x={-18} r={11} />
      <Wheel x={18} r={11} />
      <rect x={-38} y={-82} width={76} height={62} rx={8} fill={c} />
      <circle cx={0} cy={-50} r={23} fill="#f3efe4" />
      <Eyes x={-9} y={-52} gap={18} r={6} look={1} />
      <path d="M-7 -38h14" strokeWidth={4} />
      <path d="M-24 -82V-102M24 -82V-102" strokeWidth={9} />
      <path d="M-24 -84V-101M24 -84V-101" stroke="#f0c33c" strokeWidth={4} />
      <path className="tt-arc" d="M-24 -106l12-10 8 12 10-14 8 12 10-4" fill="none" stroke="#bfe9ff" strokeWidth={6} />
    </>
  ),
  // Вазон на коліщатах
  cactus: (c) => (
    <>
      <Wheel x={-18} r={10} />
      <Wheel x={18} r={10} />
      <g className="tt-prick">
        <path d="M-22 -44V-92q0-20 22-20t22 20v48z" fill={c} />
        <path d="M-22 -66h-14q-9 0-9-10v-12M22 -58h14q9 0 9-10V-84" fill="none" strokeWidth={20} />
        <path d="M-22 -66h-14q-9 0-9-10v-12M22 -58h14q9 0 9-10V-84" fill="none" stroke={c} strokeWidth={11} />
        <path d="M-12 -104l-5-9M12 -104l5-9M0 -112v-10M-24 -84l-9-4M24 -92l9-4M-50 -92l-6-6M50 -88l6-6" strokeWidth={4} fill="none" />
        <path d="M-8 -112q8-14 16 0z" fill="#e26a9b" strokeWidth={3} />
      </g>
      <Eyes x={-8} y={-78} gap={19} />
      <path d="M-34 -48H34L27 -14H-27z" fill="#b9613a" />
      <path d="M-39 -54H39v12H-39z" fill="#cf7a4e" />
    </>
  ),
  // Щітка для взуття, що втекла
  roach: (c) => (
    <>
      <path className="tt-legs" d="M-26 -18l-10 18M-8 -16l-4 16M10 -16l6 16M24 -20l12 20" strokeWidth={5} fill="none" />
      <path d="M-46 -26Q-40 -60 0 -58q38 0 44 32-20 14-44 14T-46 -26z" fill={c} />
      <path d="M-40 -30Q-6 -40 16 -56M-20 -18Q8 -24 26 -46" strokeWidth={3} fill="none" />
      <Eyes x={18} y={-40} gap={16} r={7} />
      <path d="M26 -54Q36 -88 60 -84M16 -56Q18 -92 40 -100" strokeWidth={4} fill="none" />
    </>
  ),
};

export function BotArt({ bot }: { bot: TtBotId }) {
  return (
    <g stroke={INK} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
      {ART[bot](TT_BOTS[bot].color)}
    </g>
  );
}

/** Портрет на картці */
export function BotPic({ bot, out, className }: { bot: TtBotId; out?: boolean; className?: string }) {
  return (
    <svg viewBox={bot === "pan" ? "-76 -152 150 158" : "-66 -132 150 138"} className={className} data-out={out || undefined} aria-hidden>
      <BotArt bot={bot} />
    </svg>
  );
}

/** Підкинуті речі: низ у точці (0, 0), зріст близько 50 */
export const ITEM_ART: Record<TtItem, ReactNode> = {
  can: (
    <>
      <path d="M-20 0V-34l8-8H20V0z" fill="#c8322b" />
      <path d="M-4 -42v-8h18v8" fill="none" strokeWidth={6} />
      <path d="M-12 -30L12 -8M12 -30L-12 -8" strokeWidth={5} />
      <path d="M-20 -36l-9-9" strokeWidth={7} />
    </>
  ),
  magnet: (
    <>
      <path d="M-24 0V-22a24 24 0 0 1 48 0V0H10V-22a10 10 0 0 0-20 0V0z" fill="#c8322b" />
      <path d="M-24 0V-11H-10V0zM10 0V-11H24V0z" fill="#f3efe4" />
    </>
  ),
  wrench: <path d="M-26 -8L4 -34Q2 -50 20 -52L14 -40 22 -32 34 -38Q32 -20 14 -22L-16 4Q-26 6-26 -8z" fill="#c9cdd0" />,
  oil: (
    <>
      <path d="M-84 -8C-90 -32-50 -34-34 -40S30 -50 52 -36 92 -20 78 -4 34 8 8 6-76 14-84 -8z" fill="#2b2622" strokeWidth={0} opacity={0.88} />
      <path d="M-46 -20q20-12 44-8M14 -10q18 2 30-6" stroke="#8d7fb8" strokeWidth={5} fill="none" />
    </>
  ),
  energy: (
    <>
      <rect x={-14} y={-46} width={28} height={46} rx={5} fill="#e3a92b" />
      <path d="M-14 -36H14M-14 -9H14" strokeWidth={4} />
      <path d="M4 -34L-7 -20H1L-3 -11 8 -24H0z" fill="#fff" strokeWidth={3} />
    </>
  ),
  dummy: (
    <>
      <path d="M0 0V-40M-34 -52H34" strokeWidth={9} />
      <path d="M0 0V-40M-32 -52H32" stroke="#b98a55" strokeWidth={4} />
      <path d="M-20 -58H20L15 -18H-15z" fill="#7d8f4e" />
      <circle cy={-74} r={16} fill="#e9d29b" />
      <path d="M-26 -84H26L12 -92 8 -106H-8l-4 14z" fill="#b98a55" />
      <path d="M-7 -78l5 5M-2 -78l-5 5M4 -78l5 5M9 -78l-5 5M-6 -66h12" strokeWidth={3} />
      <path d="M-34 -52l-8 8M-34 -52l-9-3M34 -52l8 8M34 -52l9-3" strokeWidth={4} />
    </>
  ),
  bribe: (
    <>
      <path d="M-15 -32h30v-10h-30z" fill="#6fae6a" transform="rotate(-7 0 -30)" />
      <path d="M-26 -34H26V0H-26z" fill="#f3e6c4" />
      <path d="M-26 -34L0 -14 26 -34" fill="none" />
    </>
  ),
};
export const ItemArt = ({ kind }: { kind: TtItem }) => (
  <g stroke={INK} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
    {ITEM_ART[kind]}
  </g>
);
export const ItemPic = ({ kind, className }: { kind: TtItem; className?: string }) => (
  <svg viewBox={kind === "oil" ? "-94 -64 188 80" : kind === "dummy" ? "-54 -112 108 118" : "-38 -58 76 66"} className={className} aria-hidden>
    <ItemArt kind={kind} />
  </svg>
);
