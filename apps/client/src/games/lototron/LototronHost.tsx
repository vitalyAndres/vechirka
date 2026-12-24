import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { LT, LT_COLORS, LT_EVENTS, LT_PARTS, LT_PART_LIST, LT_PICKS, LT_SPOTS, ltBalls, ltSlotX, type LtMode, type LtNote, type LtPublic } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { lototronLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { BallsCanvas } from "./Balls";
import { BoardSvg, PartArt } from "./Board";

type Names = Map<string, PlayerView>;
/** Пауза між появою деталей, с (на сервері — LT_TIMING.revealEach) */
const EACH = 0.38;
const num = (n: number) => String(n).replace("-", "−");

export function LototronHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<LtPublic>(state);
  const byId: Names = new Map(players.map((p) => [p.id, p]));
  const calm = !!useReducedMotion();
  const field = useRef<HTMLDivElement>(null);
  useNarration(g ? lototronLine(g, byId) : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const intro = g.phase === "intro";
  const shake = () => field.current?.animate([{ transform: "translateX(0)" }, { transform: "translateX(-9px) rotate(-0.4deg)" }, { transform: "translateX(8px) rotate(0.4deg)" }, { transform: "translateX(-4px)" }, { transform: "translateX(0)" }], { duration: 260 });
  return (
    <div className="flex min-h-0 flex-1 gap-6" data-testid="lototron" data-phase={g.phase}>
      {intro && <Intro g={g} />}
      <FitField wide={!intro}>
        <div ref={field} data-alb="lototron-field" className="sticker h-full w-full overflow-hidden !rounded-2xl !p-0">
          <BoardSvg pockets={g.pockets} parts={g.parts} fresh={g.phase === "reveal" ? g.fresh : []} each={EACH} calm={calm} />
          <BallsCanvas room={room} onShake={shake} onPull={(on) => field.current?.setAttribute("data-pull", on ? "1" : "0")} />
          <Chutes g={g} byId={byId} />
        </div>
        {g.phase === "roundIntro" && <RoundCard key={g.round} g={g} />}
        {g.phase === "roundEnd" && <RoundEnd key={`e${g.round}`} g={g} byId={byId} />}
      </FitField>
      {!intro && <SidePanel g={g} byId={byId} />}
    </div>
  );
}

/** Поле найбільшого розміру, що вміщається по висоті й ширині */
function FitField({ children, wide }: { children: ReactNode; wide: boolean }) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = outer.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const ratio = LT.w / LT.h;
      const w = Math.max(300, Math.min(r.width, (window.innerHeight - r.top - 22) * ratio));
      setSize({ w, h: w / ratio });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [wide]);
  return (
    <div ref={outer} className={`flex min-w-0 justify-center ${wide ? "flex-[2.7] items-start" : "flex-[1.4] items-center"}`}>
      <div className="relative" style={{ width: size.w, height: size.h }}>
        {children}
      </div>
    </div>
  );
}

/** Хто з якого жолоба сипле */
function Chutes({ g, byId }: { g: LtPublic; byId: Names }) {
  const at = new Map<number, string[]>();
  for (const id of g.seats) if (g.slots[id] !== undefined) at.set(g.slots[id], [...(at.get(g.slots[id]) ?? []), id]);
  return (
    <>
      {[...at].map(([slot, ids]) => (
        <motion.div key={slot} {...phaseIn} className="absolute flex" style={{ left: `${(ltSlotX(slot) / LT.w) * 100}%`, top: "0.4%", transform: "translateX(-50%)" }}>
          {ids.map((id, i) => {
            const p = byId.get(id);
            return (
              <span key={id} className="rounded-full" style={{ boxShadow: `0 0 0 3px ${LT_COLORS[g.seats.indexOf(id)]}, 0 0 0 5px #1d1a20`, marginLeft: i ? (ids.length > 3 ? -16 : -8) : 0 }}>
                {p && <Avatar avatar={p.avatar} size={ids.length > 3 ? 26 : 32} offline={!p.connected} />}
              </span>
            );
          })}
        </motion.div>
      ))}
    </>
  );
}

// ---------- Бічна панель ----------

function SidePanel({ g, byId }: { g: LtPublic; byId: Names }) {
  const e = g.event ? LT_EVENTS[g.event] : null;
  const tight = g.seats.length > 5;
  const rows = g.seats.map((id, seat) => ({ id, seat, score: g.scores[id] ?? 0 }));
  if (g.phase === "drop" || g.phase === "roundEnd") rows.sort((a, b) => b.score - a.score || a.seat - b.seat);
  const build = g.phase === "build";
  return (
    <div className="flex max-w-[390px] min-w-[280px] flex-1 flex-col gap-3">
      <div className="flex min-h-[76px] items-center gap-2">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <Chip>
            Залп {g.round} з {g.totalRounds}
          </Chip>
          {g.multiplier > 1 && <Chip className="bg-buoy text-white">бали ×2</Chip>}
        </div>
        {build && <Timer timer={g.timer} serverNow={g.serverNow} size={76} sound />}
      </div>
      <h2 className="font-display text-3xl leading-tight font-black" data-testid="lt-title">
        {build ? "Таємні роботи" : g.phase === "reveal" ? "Що тут у нас" : g.phase === "drop" ? `Ще летить: ${g.left}` : g.phase === "roundEnd" ? "Приїхали" : "Готуємо залп"}
      </h2>
      {build && !tight && <p className="text-lg leading-snug font-bold text-cream/80">Поставте по {LT_PICKS[g.mode] > 1 ? "дві деталі" : "деталі"} й оберіть жолоб. Чужих задумів не видно, доки не пролунає залп.</p>}
      {e && (
        <div className="sticker-sm bg-grape px-4 py-2 leading-tight text-cream">
          <span className={`block font-display font-black ${tight ? "truncate text-base" : "text-xl"}`}>{e.title}</span>
          {!tight && g.phase !== "drop" && <span className="text-base font-bold opacity-90">{e.text}</span>}
        </div>
      )}
      {g.phase === "reveal" ? (
        <NewParts g={g} byId={byId} />
      ) : (
        <div className="flex flex-col gap-1.5" data-testid="lt-rank">
          {rows.map(({ id, seat, score }) => {
            const p = byId.get(id);
            const ok = g.ready.includes(id);
            return (
              <motion.div layout transition={{ duration: 0.25 }} key={id} className={`sticker-sm flex items-center gap-2.5 bg-night-2 pr-3 pl-1.5 ${tight ? "py-0.5" : "py-1"}`} style={{ borderColor: LT_COLORS[seat] }}>
                {p && <Avatar avatar={p.avatar} size={tight ? 28 : 36} offline={!p.connected} />}
                <span className={`min-w-0 flex-1 truncate font-black ${tight ? "text-base" : "text-lg"}`}>{p?.name}</span>
                {g.phase === "drop" && !g.nudged.includes(id) && <Fist color={LT_COLORS[seat]} />}
                {build ? <span className={`font-black ${ok ? "text-mint" : "text-cream/55"} ${tight ? "text-sm" : "text-base"}`}>{ok ? "готово" : "чаклує"}</span> : <span className={`font-display font-black tabular-nums ${tight ? "text-xl" : "text-2xl"}`}>{num(score)}</span>}
              </motion.div>
            );
          })}
        </div>
      )}
      {g.phase === "drop" && <Toasts notes={g.notes} byId={byId} tight={tight} max={g.seats.length > 3 ? 1 : 2} />}
    </div>
  );
}

/** Кулак: гравець ще може гупнути по автомату */
export const Fist = ({ color, size = 24 }: { color: string; size?: number }) => (
  <svg viewBox="-32 -32 64 64" width={size} height={size} aria-label="ще може гупнути" className="shrink-0">
    <path d="M-24 -6q0-12 9-12 2-7 10-5 5-5 11 0 7-3 10 4 8 0 8 10V6q0 18-18 20H-4Q-24 24-24 6z" fill={color} stroke="#1d1a20" strokeWidth={5} strokeLinejoin="round" />
    <path d="M-15 -18V-4M-4 -22V-4M7 -22V-4M-24 2H4q8 0 8 7" fill="none" stroke="#1d1a20" strokeWidth={5} strokeLinecap="round" />
  </svg>
);

/** Що поставили: підписи з'являються разом із деталями */
function NewParts({ g, byId }: { g: LtPublic; byId: Names }) {
  const many = g.fresh.length > 8;
  return (
    <div className={`flex flex-col ${many ? "gap-0.5" : "gap-1.5"}`} data-testid="lt-new">
      {g.fresh.map((spot, i) => {
        const p = g.parts.find((q) => q.spot === spot);
        if (!p) return null;
        const flew = g.bumped.some((b) => b.to === spot);
        return (
          <motion.div key={spot} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + i * EACH, duration: 0.15 }} className={`flex items-center gap-2 leading-tight font-bold ${many ? "text-base" : "text-lg"}`}>
            <svg viewBox="-48 -42 96 84" className={many ? "h-6 w-7" : "h-9 w-10"} aria-hidden>
              <PartArt kind={p.kind} dir={p.dir} color={p.seat === null ? undefined : LT_COLORS[p.seat]} />
            </svg>
            <span className="min-w-0 flex-1 truncate">
              <b className="font-black">{LT_PARTS[p.kind].title}</b> · {p.seat === null ? "завод" : byId.get(g.seats[p.seat])?.name}
            </span>
            {flew && <span className="shrink-0 text-tangerine">відлетіло</span>}
          </motion.div>
        );
      })}
    </div>
  );
}

function noteText(n: LtNote, byId: Names): string | null {
  const who = byId.get(n.who)?.name ?? "?";
  const whom = byId.get(n.whom ?? "")?.name;
  switch (n.kind) {
    case "jackpot":
      return `${who}: кулька на ${num(n.value!)}!`;
    case "hole":
      return `${who}: яма, ${num(n.value!)}`;
    case "thief":
      return whom ? `${who} краде бали. Обібрано: ${whom}` : `${who} краде, та ні в кого`;
    case "paint":
      return `Чужі кульки тепер ${who}`;
    case "dice3":
      return `${who}: кубик каже ×3`;
    case "dice0":
      return `${who}: кубик каже ×0`;
    case "flip":
      return n.value === -1 ? `${who}: кулька навиворіт, шукаємо яму` : null;
    case "mystery":
      return `Таємна лунка: ${num(n.value!)}`;
    case "nudge":
      return `${who} гупає кулаком!`;
    case "leader":
      return `Попереду тепер ${who}`;
  }
}

function Toasts({ notes, byId, max, tight }: { notes: LtNote[]; byId: Names; max: number; tight: boolean }) {
  const shown = notes.map((n) => ({ id: n.id, text: noteText(n, byId) })).filter((n) => n.text).slice(-max);
  return (
    <div className="relative flex flex-col gap-1.5">
        {shown.map((n) => (
          <motion.div key={n.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.12 }} className={`sticker-sm bg-cream px-3 py-1.5 font-black text-ink ${tight ? "truncate text-base" : "text-lg leading-snug"}`}>
            {n.text}
          </motion.div>
        ))}
    </div>
  );
}

// ---------- Вступ і картки ----------

const MODE_NOTE: Record<LtMode, string> = {
  five: "П'ять залпів. Поле спершу порожнє, але це ненадовго.",
  quick: "Три залпи. Коротко, гучно й нечесно.",
  mess: "Чотири залпи. Автомат уже розкручений, а ви докрутите.",
};

function Intro({ g }: { g: LtPublic }) {
  const steps = [
    "Кожен потай ставить на поле деталь. Вона лишається тут до кінця гри",
    `Обираєте жолоб, і звідти сиплються ваші кульки: ${ltBalls(g.seats.length)} за залп`,
    "Кулька падає в лунку й приносить бали. Або забирає",
    "Летить не туди? Раз за залп можна гупнути по автомату",
  ];
  return (
    <motion.div {...phaseIn} className="flex min-w-0 flex-1 flex-col justify-center gap-4" data-testid="lt-intro">
      <h1 className="font-display text-6xl leading-none font-black">Лототрон</h1>
      <p className="text-2xl leading-snug font-bold text-cream/80">{MODE_NOTE[g.mode]}</p>
      <ol className="flex flex-col gap-2.5">
        {steps.map((s, i) => (
          <li key={s} className="flex items-start gap-3 text-xl leading-snug font-bold">
            <span className="sticker-sm grid h-9 w-9 shrink-0 place-items-center bg-sun font-display text-lg font-black text-ink">{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-1.5" aria-hidden>
        {LT_PART_LIST.map((k, i) => (
          <svg key={k} viewBox="-48 -42 96 84" className="h-12 w-13">
            <PartArt kind={k} color={LT_COLORS[i % 8]} />
          </svg>
        ))}
      </div>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
    </motion.div>
  );
}

const Centered = ({ children }: { children: ReactNode }) => <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center p-4">{children}</div>;

function RoundCard({ g }: { g: LtPublic }) {
  const e = g.event ? LT_EVENTS[g.event] : null;
  const { seconds } = useCountdown(g.timer, g.serverNow);
  return (
    <Centered>
      <motion.div {...phaseIn} className="card flex max-w-[80%] flex-col items-center gap-2 px-9 py-6 text-center" data-testid="lt-round" data-left={seconds}>
        <h2 className="font-display text-5xl leading-tight font-black">{g.multiplier > 1 ? "Останній залп" : `Залп ${g.round}`}</h2>
        {g.multiplier > 1 && <p className="font-display text-3xl font-black text-sun">усі бали подвійні</p>}
        <p className="text-2xl leading-snug font-bold text-balance">{g.round === 1 ? "Ось ваші лунки. Червона найдорожча, чорні забирають бали, а що під знаком питання, не знає ніхто" : "Лунки перемішалися. Деталі стоять, де стояли"}</p>
        {e && (
          <p className="sticker-sm mt-1 bg-grape px-4 py-1.5 text-xl font-black text-cream">
            {e.title}: {e.text.charAt(0).toLocaleLowerCase("uk") + e.text.slice(1)}
          </p>
        )}
      </motion.div>
    </Centered>
  );
}

function RoundEnd({ g, byId }: { g: LtPublic; byId: Names }) {
  const rows = g.result;
  if (!rows) return null;
  const best = rows.filter((r) => r.place === 1).map((r) => byId.get(r.id)?.name);
  const title = rows[0].score <= 0 ? "Автомат обібрав усіх" : best.length > 2 ? "Нічия!" : best.length === 2 ? `Порівну: ${best.join(" і ")}` : `Залп забирає ${best[0]}`;
  return (
    <Centered>
      <motion.div {...phaseIn} className="card flex max-w-[94%] min-w-[50%] flex-col items-center gap-3 px-8 py-5" data-testid="lt-round-end">
        <h2 className="text-center font-display text-4xl leading-tight font-black">{title}</h2>
        <div className={`grid w-full gap-x-8 gap-y-1.5 ${rows.length > 4 ? "grid-cols-2" : ""}`}>
          {rows.map((row) => {
            const p = byId.get(row.id);
            return (
              <div key={row.id} className="flex items-center gap-3 text-xl font-black">
                <span className="w-6 text-right font-display text-cream/60">{row.place}</span>
                <span className="rounded-full" style={{ boxShadow: `0 0 0 3px ${LT_COLORS[g.seats.indexOf(row.id)]}` }}>{p && <Avatar avatar={p.avatar} size={32} />}</span>
                <span className="max-w-44 min-w-0 flex-1 truncate">{p?.name}</span>
                <span className="font-display text-sun tabular-nums">{row.points ? `+${row.points}` : "0"}</span>
              </div>
            );
          })}
        </div>
        <p className="text-base font-bold text-cream/65">{rows.some((r) => r.score < 0) ? "Мінус за залп рахуємо як нуль: автомат сьогодні добрий" : g.multiplier > 1 ? "Бали вже подвоєно" : `Деталей на полі: ${g.parts.length} з ${LT_SPOTS.length}`}</p>
      </motion.div>
    </Centered>
  );
}

function useSounds(g: LtPublic | null) {
  const prev = useRef("");
  const key = g ? `${g.phase}-${g.round}` : "";
  useEffect(() => {
    if (!g || key === prev.current) return;
    prev.current = key;
    if (g.phase === "roundIntro") sfx.gong();
    if (g.phase === "drop") sfx.horn();
    if (g.phase === "roundEnd" && (g.result?.[0].score ?? 0) > 0) {
      sfx.fanfare();
      burst({ x: 0.36, y: 0.4, power: 1 });
    }
    if (g.phase !== "reveal") return;
    const ids = g.fresh.map((_, i) => setTimeout(() => sfx.metalDrop(0.5), 500 + i * EACH * 1000 + 200));
    return () => ids.forEach(clearTimeout);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
