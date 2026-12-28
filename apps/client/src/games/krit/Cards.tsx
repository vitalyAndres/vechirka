import type { ReactNode } from "react";
import { KR, KR_DIRS, krKey, type KrCard, type KrCell, type KrPublic } from "@vechirka/shared";
import { beastColor } from "./beasts";

const INK = "#14222b";
const [W, H] = [34, 32];

/** Тюбінг у клітинці 34×32 з центром у (0, 0) */
export function Tube({ e, dead, start }: { e: number; dead: boolean; start?: boolean }) {
  const arms = KR_DIRS.filter((d) => e & d.b)
    .map((d) => `M0 0L${d.x * (W / 2)} ${d.y * (H / 2)}`)
    .join("");
  const layer = (w: number, c: string) => (
    <>
      <path d={arms} stroke={c} strokeWidth={w} />
      <rect x={-w / 2} y={-w / 2} width={w} height={w} fill={c} />
    </>
  );
  return (
    <g>
      {layer(20, INK)}
      {layer(16, "#9db1ad")}
      {layer(11, "#4a3c55")}
      {start && <path d="M-6 4L0-6 6 4Z" fill="#f7c93f" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />}
      {dead && (
        <g stroke={INK} strokeWidth={1.4} strokeLinejoin="round">
          <path d="M-9 7l2-9 7-6 8 4 2 9-6 4h-9Z" fill="#a98a72" />
          <path d="M-7-6L7 6M7-6L-7 6" stroke={INK} strokeWidth={6} />
          <path d="M-7-6L7 6M7-6L-7 6" stroke="#e8b061" strokeWidth={3.4} />
        </g>
      )}
    </g>
  );
}

function Icon({ kind }: { kind: "blast" | "scold" | "xray" }) {
  if (kind === "blast")
    return (
      <g stroke={INK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
        {[-8, 0, 8].map((x) => (
          <rect key={x} x={x - 3.5} y={-7} width={7} height={19} rx={1.5} fill="#e5484d" />
        ))}
        <path d="M-12 3h24" stroke="#fdf6e4" strokeWidth={3} />
        <path d="M0-7q5-8 10-5" fill="none" />
        <path d="M6-13h8M10-17v8" stroke="#f2762e" />
      </g>
    );
  if (kind === "scold")
    return (
      <g stroke={INK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
        <path d="M-10-14H10V13H-10Z" fill="#fff" />
        <path d="M-6-8H6M-6-3H6M-6 2H1" stroke="#7f8a94" />
        <path d="M-2 4l13-4 2 6-13 4Z" fill="#e5484d" />
      </g>
    );
  return (
    <g stroke={INK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
      <path d="M-14 0Q0-16 14 0Q0 16-14 0Z" fill="#8ff0dc" />
      <circle r={5.5} fill="#2f8f86" />
      <circle r={2} fill={INK} />
    </g>
  );
}

export const cardTitle = (c: KrCard) => (c.kind === "tile" ? (c.dead ? "Завал" : "Тюбінг") : c.kind === "blast" ? "Динаміт" : c.kind === "scold" ? "Догана" : "Рентген");
const BACK = { tile: "#b98346", blast: "#f7c93f", scold: "#f3b7a8", xray: "#d5e9e4" };

export function HandCard({ card, r = 0, on, onClick, disabled }: { card: KrCard; r?: number; on?: boolean; onClick?: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      data-testid="krit-card"
      data-kind={card.kind}
      aria-pressed={!!on}
      disabled={disabled}
      onClick={onClick}
      className={`flex min-w-0 flex-1 flex-col items-center overflow-hidden rounded-xl border-[3px] text-ink transition-transform ${on ? "-translate-y-2 border-sun shadow-[0_0_0_3px_#14222b]" : "border-ink"}`}
      style={{ background: "#fdf6e4", maxWidth: 84 }}
    >
      <svg viewBox="-20 -18 40 36" className="w-full" style={{ background: BACK[card.kind] }} aria-hidden>
        {card.kind === "tile" ? (
          <g transform={`rotate(${r * 90})`}>
            <SquareTube e={card.e} dead={card.dead} r={r} />
          </g>
        ) : (
          <Icon kind={card.kind} />
        )}
      </svg>
      <span className="w-full truncate py-0.5 text-center text-[12px] leading-tight font-extrabold tracking-tighter">{cardTitle(card)}</span>
    </button>
  );
}

/** На картці тюбінг квадратний, тож крутиться без викривлень */
function SquareTube({ e, dead, r }: { e: number; dead: boolean; r: number }) {
  const arms = KR_DIRS.filter((d) => e & d.b)
    .map((d) => `M0 0L${d.x * 20} ${d.y * 20}`)
    .join("");
  return (
    <>
      <path d={arms} stroke={INK} strokeWidth={20} />
      <rect x={-10} y={-10} width={20} height={20} fill={INK} />
      <path d={arms} stroke="#9db1ad" strokeWidth={16} />
      <rect x={-8} y={-8} width={16} height={16} fill="#9db1ad" />
      <path d={arms} stroke="#4a3c55" strokeWidth={11} />
      <rect x={-5.5} y={-5.5} width={11} height={11} fill="#4a3c55" />
      {dead && (
        <g transform={`rotate(${-r * 90}) scale(1.1)`} stroke={INK} strokeWidth={1.4} strokeLinejoin="round">
          <path d="M-9 7l2-9 7-6 8 4 2 9-6 4h-9Z" fill="#a98a72" />
          <path d="M-7-6L7 6M7-6L-7 6" stroke={INK} strokeWidth={6} />
          <path d="M-7-6L7 6M7-6L-7 6" stroke="#e8b061" strokeWidth={3.4} />
        </g>
      )}
    </>
  );
}

const FINDS = { chest: "#ec8fa4", coffee: "#c2513f", map: "#f0dcae" } as const;

/** Мапа шахти на телефоні. spots — куди можна тицьнути; тицяємо в найближчу */
export function MineMap({ g, spots, onPick, picked, ghost, known, label }: { g: KrPublic; spots?: Set<number>; onPick?: (x: number, y: number) => void; picked?: number | null; ghost?: { x: number; y: number; e: number; dead: boolean } | null; known?: Record<number, boolean>; label?: string }) {
  const at = (x: number, y: number, children: ReactNode, key: string | number) => (
    <g key={key} transform={`translate(${(x + 0.5) * W} ${(y + 0.5) * H})`}>
      {children}
    </g>
  );
  const pick = (ev: React.PointerEvent<SVGSVGElement>) => {
    if (!onPick || !spots?.size) return;
    const b = ev.currentTarget.getBoundingClientRect();
    const [mx, my] = [((ev.clientX - b.left) / b.width) * KR.w - 0.5, ((ev.clientY - b.top) / b.height) * KR.h - 0.5];
    let top: [number, number] | null = null;
    for (const k of spots) {
      const d = Math.hypot((k % KR.w) - mx, Math.floor(k / KR.w) - my);
      if (d < 1.7 && (!top || d < top[1])) top = [k, d];
    }
    if (top) onPick(top[0] % KR.w, Math.floor(top[0] / KR.w));
  };
  const rooms: KrCell[] = [];
  g.hatches.forEach((h, i) => h !== null && rooms.push({ x: KR.hatchX[i], y: KR.hatchY, e: i === 0 ? 7 : i === 2 ? 13 : 15, dead: false, by: -1, n: 0 }));
  return (
    <svg viewBox={`0 0 ${KR.w * W} ${KR.h * H}`} className={`block w-full shrink-0 touch-manipulation rounded-xl border-[3px] border-ink ${spots?.size ? "cursor-pointer" : ""}`} style={{ background: "#80563a" }} onPointerDown={pick} data-testid="krit-map" role="img" aria-label={label ?? "Мапа шахти"}>
      <rect y={H * 2} width={KR.w * W} height={H * 3} fill="#a0703f" />
      <rect y={H * 4.4} width={KR.w * W} height={H * 3} fill="#5d6079" />
      {g.rocks.map(([x, y]) => at(x, y, <path d="M-13 6l3-13 9-4 11 4 4 10-9 7h-12Z" fill="#a4acba" stroke={INK} strokeWidth={2} strokeLinejoin="round" />, `r${x}-${y}`))}
      {g.finds.map((f) =>
        at(
          f.x,
          f.y,
          <>
            <circle r={12.5} fill="#2f2740" />
            <circle r={9} fill={FINDS[f.kind]} stroke={INK} strokeWidth={1.5} />
            <text y={4} textAnchor="middle" fontSize={11} fontWeight={900} fill={INK}>
              {f.kind === "chest" ? "₴" : f.kind === "coffee" ? "+1" : "?"}
            </text>
          </>,
          `f${f.x}-${f.y}`,
        ),
      )}
      {[...rooms, ...g.cells].map((c) => at(c.x, c.y, <Tube e={c.e} dead={c.dead} start={c.by < 0 && c.y === 0} />, `c${c.x}-${c.y}`))}
      {KR.hatchX.map((x, i) => {
        const h = g.hatches[i];
        const k = known?.[i];
        const claims = g.claims.filter((q) => q.hatch === i);
        return at(
          x,
          KR.hatchY,
          <>
            <rect x={-15} y={-12} width={30} height={24} rx={3} fill={h === -1 ? "#f7c93f" : h === null ? "#7a8b93" : "#4d4a55"} stroke={INK} strokeWidth={2.5} />
            {h === null ? (
              <text y={5} textAnchor="middle" fontSize={15} fontWeight={900} fill="#fff" stroke={INK} strokeWidth={3} paintOrder="stroke">
                {i + 1}
              </text>
            ) : (
              <path d={h === -1 ? "M-6 1l4 5 8-11" : "M-6-6L6 6M6-6L-6 6"} fill="none" stroke={h === -1 ? INK : "#fff"} strokeWidth={3.4} strokeLinecap="round" />
            )}
            {k !== undefined && h === null && <circle cx={13} cy={9} r={6} fill={k ? "#8bd450" : "#e5484d"} stroke={INK} strokeWidth={2} />}
            {h === null &&
              claims.slice(0, 5).map((q, j) => (
                <g key={q.who} transform={`translate(${(j - (Math.min(5, claims.length) - 1) / 2) * 11} -15)`}>
                  <circle r={5} fill={beastColor(g.order.indexOf(q.who))} stroke={INK} strokeWidth={1.4} />
                  <path d={q.yes ? "M-2.4 0l2 2.4 3-4.6" : "M-2-2L2 2M2-2L-2 2"} fill="none" stroke="#fff" strokeWidth={1.7} />
                </g>
              ))}
          </>,
          `h${i}`,
        );
      })}
      {spots &&
        [...spots].map((k) =>
          at(
            k % KR.w,
            Math.floor(k / KR.w),
            <rect x={-W / 2 + 2} y={-H / 2 + 2} width={W - 4} height={H - 4} rx={5} fill={picked === k ? "#f7c93f55" : "#f7c93f33"} stroke="#f7c93f" strokeWidth={picked === k ? 4 : 2.6} strokeDasharray={picked === k ? undefined : "5 4"} />,
            `s${k}`,
          ),
        )}
      {ghost &&
        at(
          ghost.x,
          ghost.y,
          <>
            <Tube e={ghost.e} dead={ghost.dead} />
            <rect x={-W / 2 + 1} y={-H / 2 + 1} width={W - 2} height={H - 2} rx={3} fill="none" stroke="#f7c93f" strokeWidth={3} />
          </>,
          "ghost",
        )}
      {g.aim && !ghost && at(g.aim.x, g.aim.y, <g opacity={0.6}>{<Tube e={g.aim.e} dead={g.aim.dead} />}</g>, `aim${krKey(g.aim.x, g.aim.y)}`)}
    </svg>
  );
}
