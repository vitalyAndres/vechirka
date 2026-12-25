import { useMemo, type CSSProperties, type ReactNode } from "react";
import { GM_BANDS, gmColor, gmLabel, type GmRound, type GmTask } from "@vechirka/shared";
import { GM_COOL, GM_WARM } from "./Vessel";

export const cap = (s: string) => s.charAt(0).toLocaleUpperCase("uk") + s.slice(1);

/** Літери гойдаються одна за одною */
export function Wave({ children, className = "", style }: { children: string; className?: string; style?: CSSProperties }) {
  return (
    <span className={`gm-wave ${className}`} style={style} aria-label={children}>
      {[...children].map((c, i) => (
        <i key={i} aria-hidden style={{ animationDelay: `${i * -0.17}s` }}>
          {c === " " ? "\u00a0" : c}
        </i>
      ))}
    </span>
  );
}

/** Що питаємо в залу */
export const question = (t: GmTask) => (t.other ? `${cap(t.what)} чи ${t.other}?` : `Градус ${t.trait}?`);
export const taskLine = (t: GmTask, info: GmRound) => (t.other ? "Скільки тут чого" : `${info.medium === "draw" ? "Намалювати" : "Написати"} ${t.what}`);

/** Підписи країв колби. У гібриді — самих рідин: перша росте знизу, друга стікає згори; at — частка першої */
export function ends(t: GmTask, at: number | null) {
  const mix = !!t.other;
  const pct = (v: number) => (at === null ? "" : ` ${Math.round(v)}%`);
  return {
    top: mix ? cap(t.other!) + pct(100 - at!) : cap(t.hi),
    bottom: mix ? cap(t.what) + pct(at!) : cap(t.lo),
    topStyle: mix ? { background: GM_COOL[1], color: "#fff" } : undefined,
    bottomStyle: mix ? { background: GM_WARM[2], color: "#fff" } : undefined,
  };
}

/** Градус автора: смужка з десяти поділок і позначка */
export function DegreeBar({ task, info, target }: { task: GmTask; info: GmRound; target: number }) {
  return (
    <div>
      <div className="relative flex h-4 overflow-hidden rounded-full border-[3px] border-[var(--gi)]">
        {info.mix ? (
          <>
            <i style={{ width: `${target}%`, background: `linear-gradient(90deg, ${GM_WARM[1]}, ${GM_WARM[3]})` }} />
            <i style={{ width: `${100 - target}%`, background: `linear-gradient(90deg, ${GM_COOL[2]}, ${GM_COOL[0]})` }} />
          </>
        ) : (
          GM_BANDS.map((c, i) => <i key={c} className="flex-1" style={{ background: c, opacity: (i + 1) * 10 <= Math.ceil(target / 10) * 10 ? 1 : 0.16 }} />)
        )}
      </div>
      {!info.mix && (
        <div className="mt-0.5 flex justify-between gap-3 text-[0.72rem] leading-tight">
          <span>{task.lo}</span>
          <span className="text-right">{task.hi}</span>
        </div>
      )}
    </div>
  );
}

/** Квадрат із числом: «3 з 10» або «80%» */
export function Degree({ info, target, className = "" }: { info: GmRound; target: number; className?: string }) {
  const c = info.mix ? GM_WARM[2] : gmColor(target);
  const dark = c === "#f0cd52" || c === "#83bb78" || c === "#f6a63a";
  return (
    <div className={`gm-d grid shrink-0 place-items-center rounded-2xl border-[3px] border-[var(--gi)] px-2 leading-none ${className}`} style={{ background: c, color: dark ? "#1c1226" : "#fff" }} data-testid="gm-target">
      <span className="text-3xl">{gmLabel(target, info.scale)}</span>
      {info.scale === "ten" && <span className="text-xs">з 10</span>}
    </div>
  );
}

/** Лабораторна колба: рідина кипить, поки гравець працює, і закривається корком, коли готово */
export function Flask({ color, done, off }: { color: string; done: boolean; off?: boolean }) {
  const id = useMemo(() => `gmf${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <svg viewBox="0 0 120 150" className="block w-full" opacity={off ? 0.4 : 1}>
      <clipPath id={id}>
        <path d="M46 14V58L12 124q-8 20 14 20H94q22 0 14-20L74 58V14z" />
      </clipPath>
      <path d="M46 14V58L12 124q-8 20 14 20H94q22 0 14-20L74 58V14z" fill="#fffaf0" />
      <g clipPath={`url(#${id})`}>
        <path d={done ? "M0 66q30-8 60 0t60 0V150H0z" : "M0 98q30-10 60 0t60 0V150H0z"} fill={color} />
        <path d={done ? "M0 84q30 8 60 0t60 0V150H0z" : "M0 114q30 8 60 0t60 0V150H0z"} fill="#1c1226" opacity={0.18} />
        {!done &&
          [
            [44, 128, 6, 0],
            [70, 134, 8, 0.5],
            [58, 120, 4, 1],
          ].map(([x, y, r, d]) => <circle key={x} className="gm-boil" cx={x} cy={y} r={r} fill="#fffaf0aa" stroke="#1c1226" strokeWidth={3} style={{ animationDelay: `${-d}s` }} />)}
      </g>
      <path d="M46 14V58L12 124q-8 20 14 20H94q22 0 14-20L74 58V14" fill="none" stroke="#1c1226" strokeWidth={6} strokeLinejoin="round" />
      <path d="M38 14H82" stroke="#1c1226" strokeWidth={9} strokeLinecap="round" />
      {done && <path d="M48-2h24l-3 22H51z" fill="#b97a45" stroke="#1c1226" strokeWidth={6} strokeLinejoin="round" />}
    </svg>
  );
}

/** Зубчаста наліпка з числом */
export function Burst({ children, size, color, style }: { children: ReactNode; size: string; color: string; style?: CSSProperties }) {
  const d = useMemo(
    () =>
      Array.from({ length: 32 }, (_, i) => {
        const a = (i / 32) * Math.PI * 2;
        const r = i % 2 ? 41 : 48;
        return `${i ? "L" : "M"}${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`;
      }).join("") + "Z",
    [],
  );
  return (
    <div className="gm-burst" style={{ width: size, height: size, ...style }}>
      <svg viewBox="0 0 100 100">
        <path d={d} fill={color} stroke="#1c1226" strokeWidth={4} strokeLinejoin="round" />
      </svg>
      <div className="relative">{children}</div>
    </div>
  );
}

const I = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 64 64" className="block h-full w-full" fill="none" stroke="#1c1226" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
export const IconPencil = () => (
  <I>
    <path d="M12 52l4-15L43 10l11 11-27 27z" fill="#f0cd52" />
    <path d="M36 17l11 11M12 52l9-2-7-7z" fill="#1c1226" />
  </I>
);
export const IconEye = () => (
  <I>
    <path d="M5 32q27-34 54 0-27 34-54 0z" fill="#fffaf0" />
    <circle cx="32" cy="32" r="10" fill="#2b9c90" />
    <circle cx="32" cy="32" r="3" fill="#1c1226" />
  </I>
);
/** Чуйка — ніс, що чує істину */
export const IconNose = () => (
  <I>
    <path d="M34 8c-2 16-18 24-18 36 0 10 10 12 16 7 6 6 18 3 17-7-1-8-9-10-8-36z" fill="#f6a63a" />
    <path d="M24 45q4-4 7 1M40 46q3-4 6-1" />
  </I>
);
export const IconMix = () => (
  <I>
    <circle cx="24" cy="34" r="17" fill="#de432f" />
    <circle cx="41" cy="28" r="17" fill="#2b9c90" fillOpacity={0.8} />
  </I>
);
