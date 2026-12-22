import { useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PIE_CARDS, type PieCardId } from "@vechirka/shared";

const C = 200;
const R = 158;

const pt = (a: number, r: number) => [C + Math.cos(a) * r, C + Math.sin(a) * r] as const;
const f = (n: number) => n.toFixed(1);

/** Один шматок: начинка з ґратками й хвиляста скоринка */
function wedgePath(a0: number, a1: number, r: number) {
  const [x0, y0] = pt(a0, r);
  const [x1, y1] = pt(a1, r);
  return `M${C} ${C}L${f(x0)} ${f(y0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(x1)} ${f(y1)}Z`;
}

function Defs() {
  return (
    <defs>
      <radialGradient id="pie-berry" cx="50%" cy="50%" r="50%" gradientUnits="userSpaceOnUse" fx="50%" fy="50%">
        <stop offset="0" stopColor="#e0365a" />
        <stop offset="1" stopColor="#9c1238" />
      </radialGradient>
      <linearGradient id="pie-crust" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffd58a" />
        <stop offset="0.55" stopColor="#e9a23f" />
        <stop offset="1" stopColor="#b76a1c" />
      </linearGradient>
      <pattern id="pie-lattice" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(38 200 200)">
        <rect width="46" height="46" fill="#b81c43" />
        <circle cx="31" cy="31" r="8" fill="#7d0c2b" />
        <circle cx="28.5" cy="28" r="2.6" fill="#ff9db0" opacity=".8" />
        <rect width="46" height="15" fill="#a65c15" />
        <rect width="46" height="12.5" fill="#f0b153" />
        <rect y="2" width="46" height="3" fill="#ffd994" opacity=".9" />
        <rect width="15" height="46" fill="#a65c15" />
        <rect width="12.5" height="46" fill="#eba945" />
        <rect x="2" width="3" height="46" fill="#ffd994" opacity=".9" />
      </pattern>
    </defs>
  );
}

function Wedge({ a0, a1 }: { a0: number; a1: number }) {
  // Хвилі скоринки — кульки по дузі
  const bumps = Math.max(1, Math.round(((a1 - a0) * R) / 30));
  return (
    <g>
      <path d={wedgePath(a0, a1, R)} fill="url(#pie-lattice)" stroke="#5d2a0b" strokeWidth={2.5} strokeLinejoin="round" />
      {Array.from({ length: bumps }, (_, i) => {
        const a = a0 + ((i + 0.5) * (a1 - a0)) / bumps;
        const [x, y] = pt(a, R - 2);
        const size = Math.min(17, ((a1 - a0) * R) / bumps / 2 + 1.5);
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={size} fill="url(#pie-crust)" stroke="#5d2a0b" strokeWidth={2} />
            <circle cx={x - size * 0.25} cy={y - size * 0.3} r={size * 0.32} fill="#fff1cf" opacity=".55" />
          </g>
        );
      })}
    </g>
  );
}

/** Окремий великий шматок — для виделки */
export function SliceArt({ size = 200 }: { size?: number }) {
  const mid = Math.PI / 2;
  return (
    <svg viewBox="110 190 180 190" width={size} height={size} aria-hidden>
      <Defs />
      <Wedge a0={mid - 0.42} a1={mid + 0.42} />
    </svg>
  );
}

/** Крихти на порожній частині тарілки — щоразу на тих самих місцях */
const CRUMBS = Array.from({ length: 26 }, (_, i) => {
  const a = i * 2.399;
  const r = 30 + ((i * 47) % 115);
  const [x, y] = pt(a, r);
  return { x, y, r: 1.6 + (i % 4) * 0.9 };
});

interface PieProps {
  left: number;
  total: number;
  /** Куди дивиться наступний шматок (напрямок на їдока), радіани */
  aim: number;
  /** Скільки разів пиріг перемішали: кожен раз — зайві два оберти */
  spins: number;
  /** Шматок підіймається */
  eating: boolean;
  /** 0…1: наскільки страшно */
  danger: number;
}

export function PieArt({ left, total, aim, spins, eating, danger }: PieProps) {
  const n = Math.max(1, total);
  const step = (Math.PI * 2) / n;
  const first = n - left;
  const target = eating ? first - 1 : Math.min(first, n - 1);
  // Обертаємо найкоротшим шляхом, щоб пиріг не крутився зайве
  const rot = useRef<{ deg: number; spins: number } | null>(null);
  const want = ((aim - (target + 0.5) * step) * 180) / Math.PI;
  if (!rot.current) rot.current = { deg: want, spins };
  let next = want + Math.round((rot.current.deg - want) / 360) * 360;
  if (spins !== rot.current.spins) next += 720;
  if (Math.abs(next - rot.current.deg) > 0.01 || spins !== rot.current.spins) rot.current = { deg: next, spins };

  return (
    <svg viewBox="0 0 400 400" className="h-full w-full overflow-visible" data-testid="pie-art" data-left={left} aria-hidden>
      <Defs />
      <ellipse cx={C} cy={C + 12} rx={196} ry={192} fill="#000" opacity=".28" />
      <circle cx={C} cy={C} r={194} fill="#f4efe6" stroke="var(--color-ink)" strokeWidth={5} />
      <circle cx={C} cy={C} r={180} fill="none" stroke="#6aa5d8" strokeWidth={4} strokeDasharray="14 9" opacity=".75" />
      <circle cx={C} cy={C} r={164} fill="#e6ddcf" />
      {CRUMBS.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={c.r} fill={i % 3 ? "#d79a44" : "#b81c43"} opacity=".8" />
      ))}
      <motion.circle
        cx={C}
        cy={C}
        r={R + 14}
        fill="none"
        stroke="var(--color-buoy)"
        animate={{ opacity: danger < 0.15 ? 0 : [danger * 0.25, Math.min(1, danger * 1.3), danger * 0.25], strokeWidth: [6, 14, 6] }}
        transition={{ repeat: Infinity, duration: Math.max(0.45, 1.6 - danger * 1.6) }}
      />
      <motion.g initial={false} animate={{ rotate: rot.current.deg }} transition={{ type: "spring", damping: 18, stiffness: 60 }} style={{ transformOrigin: "200px 200px", transformBox: "view-box" as never }}>
        {/* Невидиме коло тримає центр обертання */}
        <circle cx={C} cy={C} r={199} fill="none" />
        <AnimatePresence initial={false}>
          {Array.from({ length: left }, (_, k) => {
            const i = first + k;
            const mid = (i + 0.5) * step;
            const pull = k === 0 && !eating ? 9 : 0;
            return (
              <motion.g
                key={`${n}-${i}`}
                initial={{ opacity: 0, x: Math.cos(mid) * 70, y: Math.sin(mid) * 70 }}
                animate={{ opacity: 1, x: Math.cos(mid) * pull, y: Math.sin(mid) * pull }}
                exit={{ opacity: 0, x: Math.cos(mid) * 130, y: Math.sin(mid) * 130 }}
                transition={{ duration: 0.45 }}
              >
                <Wedge a0={i * step + 0.012} a1={(i + 1) * step - 0.012} />
              </motion.g>
            );
          })}
        </AnimatePresence>
      </motion.g>
    </svg>
  );
}

/** Гральна картка: велика — на ТВ, мала — на телефоні */
export function CardFace({ id, size = "md", dim, count }: { id: PieCardId; size?: "sm" | "md"; dim?: boolean; count?: number }) {
  const c = PIE_CARDS[id];
  const s = {
    sm: { box: "w-full h-[104px] p-1.5", emoji: "text-4xl", title: "text-[12px]" },
    md: { box: "w-44 h-60 p-3", emoji: "text-7xl", title: "text-xl" },
  }[size];
  return (
    <div className={`relative ${dim ? "opacity-45 saturate-50" : ""}`}>
      <div className={`sticker-sm flex flex-col items-center justify-between text-center text-ink ${s.box}`} style={{ background: c.color }}>
        <div className="flex w-full flex-1 items-center justify-center rounded-[inherit] bg-white/45">
          <span className={`${s.emoji} leading-none`}>{c.emoji}</span>
        </div>
        <div className={`font-display w-full pt-1.5 leading-tight font-black ${s.title}`}>{c.title}</div>
      </div>
      {count !== undefined && count > 1 && (
        <span className="sticker-sm font-display absolute -top-2 -right-2 bg-cream px-2 text-lg font-black text-ink">×{count}</span>
      )}
    </div>
  );
}
