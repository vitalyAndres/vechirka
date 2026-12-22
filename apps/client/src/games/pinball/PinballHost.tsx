import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  PB_ARENAS,
  PB_BOSSES,
  PB_BOSS_HP,
  PB_COLORS,
  PB_COOP,
  PB_ITEMS,
  PB_RULES,
  PB_TWISTS,
  PINBALL,
  pbTable,
  pbWorld,
  type PbFrame,
  type PbMode,
  type PbNote,
  type PbPublic,
  type PbRule,
} from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { pinballLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { PlayfieldCanvas } from "./Playfield";

type Names = Map<string, PlayerView>;

export function PinballHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<PbPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? pinballLine(g, byId) : null);
  useHostSounds(g);
  if (!g?.round) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <div className="flex min-h-0 flex-1 gap-6">
      {g.phase === "intro" && <Intro g={g} />}
      <FitField>
        <PlayfieldCanvas room={room} g={g} />
        <Plates g={g} byId={byId} />
        {g.phase === "roundIntro" && <RoundCard key={g.round.number} g={g} />}
        {g.phase === "roundEnd" && <RoundEnd key={`e${g.round.number}`} g={g} byId={byId} />}
      </FitField>
      {g.phase !== "intro" && <SidePanel g={g} byId={byId} />}
    </div>
  );
}

/** Стіл найбільшого розміру, що вміщається по висоті й ширині */
function FitField({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = outer.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const ratio = PINBALL.w / PINBALL.h;
      const w = Math.max(300, Math.min(r.width, (window.innerHeight - r.top - 18) * ratio));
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
  }, []);
  return (
    <div ref={outer} className="flex min-w-0 flex-[3] items-start justify-center">
      <div className="relative" style={{ width: size.w, height: size.h }}>
        {children}
      </div>
    </div>
  );
}

/** Таблички гравців біля їхніх луз */
function Plates({ g, byId }: { g: PbPublic; byId: Names }) {
  const t = pbTable(g.seats.length);
  return (
    <>
      {g.seats.map((id, i) => {
        const p = byId.get(id);
        const s = t.sides[t.seats[i]];
        // Збоку табличка стоїть стовпчиком, угорі й унизу — рядком
        const tall = Math.abs(s.d[0]) > 0.5;
        const [x, y] = pbWorld(s, 0, tall ? 64 : 38);
        const item = g.items[id];
        return (
          <div
            key={id}
            className={`absolute flex max-w-[24%] items-center ${tall ? "w-[9%] flex-col" : "gap-1.5"} ${g.closed[i] ? "opacity-45" : ""}`}
            style={{ left: `${(x / PINBALL.w) * 100}%`, top: `${(y / PINBALL.h) * 100}%`, transform: `translate(${tall ? -50 : -50 + s.d[0] * 90}%, -50%)` }}
          >
            <span className="relative rounded-full" style={{ boxShadow: `0 0 0 4px ${PB_COLORS[i]}` }}>
              {p && <Avatar avatar={p.avatar} size={30} offline={g.closed[i]} />}
              {item && <span className="absolute -top-3 -right-4 text-xl drop-shadow-[0_2px_0_#15121c]">{PB_ITEMS[item].emoji}</span>}
            </span>
            <span className="max-w-full truncate text-base leading-tight font-black">{p?.name ?? "?"}</span>
          </div>
        );
      })}
    </>
  );
}

// ---------- Бічна панель ----------

const fmt = (rule: PbRule, n: number) => (rule === "paint" ? `${n.toLocaleString("uk")}%` : String(n).replace("-", "−"));

function SidePanel({ g, byId }: { g: PbPublic; byId: Names }) {
  const r = g.round!;
  const rule = PB_RULES[r.rule];
  const twist = r.twist ? PB_TWISTS[r.twist] : null;
  const rows = g.seats.map((id, seat) => ({ id, seat, score: g.scores[id] ?? 0 })).sort((a, b) => b.score - a.score);
  const tight = rows.length > 5;
  return (
    <div className="flex max-w-[380px] min-w-[270px] flex-1 flex-col gap-3">
      <div>
        <div className="flex min-h-[76px] items-center gap-2">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <Chip>
              {g.mode === "coop" ? "Бос" : "Раунд"} {r.number} з {r.total}
            </Chip>
            {r.final && <Chip className="bg-buoy text-white">бали ×2</Chip>}
            {twist && tight && (
              <Chip className="bg-grape text-cream">
                {twist.emoji} {twist.title}
              </Chip>
            )}
          </div>
          {g.phase === "play" && <Timer timer={g.timer} serverNow={g.serverNow} size={76} sound />}
        </div>
        <h2 className="mt-1 font-display text-3xl leading-tight font-black" data-testid="pb-rule">
          {r.rule === "boss" ? PB_BOSSES[r.boss].name : rule.title}
        </h2>
      </div>
      {g.phase !== "roundEnd" && !tight && <p className="text-lg leading-snug font-bold text-cream/80">{rule.text}</p>}
      {r.rule === "boss" && <BossBar g={g} />}
      {g.hearts && <Hearts g={g} />}
      {twist && !tight && (
        <div className="sticker-sm flex items-center gap-3 bg-grape px-4 py-2 text-cream">
          <span className="text-3xl">{twist.emoji}</span>
          <span className="leading-tight">
            <span className="block font-display text-xl font-black">{twist.title}</span>
            <span className="text-sm font-bold opacity-85">{twist.text}</span>
          </span>
        </div>
      )}
      <div className="flex flex-col gap-1.5" data-testid="pb-rank">
        {rows.map(({ id, seat, score }) => {
          const p = byId.get(id);
          return (
            <motion.div layout transition={{ duration: 0.25 }} key={id} className={`sticker-sm flex items-center gap-2.5 bg-night-2 pr-3 pl-1.5 ${tight ? "py-0.5" : "py-1"}`} style={{ borderColor: PB_COLORS[seat] }}>
              {p && <Avatar avatar={p.avatar} size={tight ? 28 : 36} offline={g.closed[seat]} />}
              <span className={`min-w-0 flex-1 truncate font-black ${tight ? "text-base" : "text-lg"}`}>{p?.name}</span>
              <span className={`font-display font-black tabular-nums ${tight ? "text-xl" : "text-2xl"}`}>{fmt(r.rule, score)}</span>
            </motion.div>
          );
        })}
      </div>
      {g.frenzy && (
        <motion.div {...phaseIn} className="sticker-sm bg-buoy px-4 py-1.5 text-center font-display text-xl font-black text-white">
          Гарячий фініш: більше кульок!
        </motion.div>
      )}
      {g.phase === "play" && <Toasts notes={g.notes} byId={byId} />}
    </div>
  );
}

/** Здоров'я боса: беремо з кадрів, щоб смуга не відставала від удару */
function BossBar({ g }: { g: PbPublic }) {
  const max = PB_BOSS_HP(g.seats.length, g.mode === "coop" ? g.round!.boss : 0);
  const [hp, setHp] = useState(max);
  useEffect(() => {
    const id = setInterval(() => {
      const f = (window as unknown as { __pinball?: PbFrame }).__pinball;
      if (f?.z) setHp(f.z[2]);
    }, 120);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="sticker-sm relative h-10 overflow-hidden bg-night-3" data-testid="pb-boss">
      <div className="absolute inset-y-0 left-0 bg-buoy transition-[width] duration-150" style={{ width: `${(hp / max) * 100}%` }} />
      <div className="absolute inset-0 grid place-items-center font-display text-xl font-black text-white [text-shadow:0_2px_0_#15121c]">
        {hp} / {max}
      </div>
    </div>
  );
}

function Hearts({ g }: { g: PbPublic }) {
  const { left, max } = g.hearts!;
  return (
    <motion.div key={left} initial={{ scale: 1.06 }} animate={{ scale: 1 }} className="sticker-sm flex items-center gap-3 bg-night-2 px-4 py-1.5" data-testid="pb-hearts">
      <span className="text-3xl">{left > max / 4 ? "❤️" : "💔"}</span>
      <span className="font-display text-3xl font-black tabular-nums">{left}</span>
      <span className="text-base leading-tight font-bold text-cream/70">спільні серця: пропуск — мінус одне</span>
    </motion.div>
  );
}

// ---------- Вступ і картки ----------

const MODE_NOTE: Record<PbMode, string> = {
  mix: "П'ять раундів, і щоразу інше правило.",
  battle: "П'ять раундів голів, бомб і облоги. Без милосердя.",
  coop: "Три боси один за одним. Серця й рахунок спільні.",
  sprint: "Три раунди з різними правилами.",
};
const STEPS = [
  "Стіл — це пагорб. З вершини кульки котяться на всі боки, просто до ваших луз",
  "Дві кнопки на телефоні — ваші фліпери. Відбита кулька стає вашого кольору",
  "Кулька перелітає пагорб і падає до когось іншого. Туди їй і дорога",
  "Зачепіть своєю кулькою фішку на столі й застосуйте, коли захочете",
  "Кулька провалюється? Штовхніть стіл! Але не часто: заблокує",
];

function Intro({ g }: { g: PbPublic }) {
  return (
    <motion.div {...phaseIn} className="flex min-w-0 flex-[2.1] flex-col justify-center gap-5" data-testid="pb-intro">
      <h1 className="font-display text-6xl leading-none font-black">Пінбол по колу</h1>
      <p className="text-2xl leading-snug font-bold text-cream/80">{MODE_NOTE[g.mode]}</p>
      <ol className="flex flex-col gap-3">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-start gap-3 text-xl leading-snug font-bold">
            <span className="sticker-sm grid h-9 w-9 shrink-0 place-items-center bg-sun font-display text-lg font-black text-ink">{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
    </motion.div>
  );
}

function RoundCard({ g }: { g: PbPublic }) {
  const r = g.round!;
  const rule = PB_RULES[r.rule];
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const prev = useRef(0);
  useEffect(() => {
    if (seconds !== prev.current && seconds > 0 && seconds <= 3) sfx.tickUrgent(seconds);
    prev.current = seconds;
  }, [seconds]);
  if (seconds <= 3 && seconds > 0)
    return (
      <Centered>
        <motion.div key={seconds} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.2 }} className="font-display text-outline text-[11rem] leading-none font-black">
          {seconds}
        </motion.div>
      </Centered>
    );
  return (
    <Centered>
      <motion.div {...phaseIn} className="card flex max-w-[78%] flex-col items-center gap-2 px-9 py-6 text-center" data-testid="pb-round">
        <div className="text-7xl leading-none">{rule.emoji}</div>
        <h2 className="font-display text-5xl leading-tight font-black">{r.rule === "boss" ? PB_BOSSES[r.boss].name : rule.title}</h2>
        <p className="text-2xl leading-snug font-bold text-balance">{g.mode === "coop" ? "Бийте боса своїми кульками й бережіть лузи" : rule.text}</p>
        <p className="mt-1 text-xl leading-snug font-bold text-cream/75">
          {PB_ARENAS[r.arena].title}. {PB_ARENAS[r.arena].text}
        </p>
        {r.twist && (
          <p className="sticker-sm mt-1 bg-grape px-4 py-1.5 text-xl font-black text-cream">
            {PB_TWISTS[r.twist].emoji} {PB_TWISTS[r.twist].title}: {PB_TWISTS[r.twist].text}
          </p>
        )}
      </motion.div>
    </Centered>
  );
}

function RoundEnd({ g, byId }: { g: PbPublic; byId: Names }) {
  const res = g.result;
  if (!res) return null;
  const r = g.round!;
  const coop = g.mode === "coop";
  const boss = PB_BOSSES[r.boss].name;
  const best = res.rows.filter((x) => x.place === 1).map((x) => byId.get(x.id)?.name);
  const title = coop
    ? res.won
      ? `${boss}: є!`
      : g.hearts!.left > 0
        ? `${boss} тікає`
        : "Серця скінчились"
    : best.length > 2
      ? "Нічия!"
      : best.length === 2
        ? `Порівну: ${best.join(" і ")}`
        : `Раунд забирає ${best[0]}`;
  const rows = coop ? res.rows : res.rows.slice(0, 8);
  return (
    <Centered>
      <motion.div {...phaseIn} className="card flex min-w-[46%] flex-col items-center gap-3 px-8 py-5" data-testid="pb-round-end">
        <h2 className="text-center font-display text-4xl leading-tight font-black">{title}</h2>
        {r.rule === "boss" && !coop && <p className="text-xl font-bold text-cream/75">{res.won ? `${boss} — усе!` : `${boss} тікає неподоланим`}</p>}
        {coop && (
          <p className="text-2xl font-bold">
            {res.rows[0].points ? `Кожному +${res.rows[0].points}` : "Цього разу без балів"}
            {g.hearts!.left > 0 && r.number === r.total ? ` (по ${PB_COOP.heart} за серце)` : ""}
          </p>
        )}
        <div className={`grid w-full gap-x-6 gap-y-1.5 ${rows.length > 4 ? "grid-cols-2" : ""}`}>
          {rows.map((row) => {
            const p = byId.get(row.id);
            return (
              <div key={row.id} className="flex items-center gap-3 text-xl font-black">
                {!coop && <span className="w-6 text-right font-display text-cream/60">{row.place}</span>}
                <span className="rounded-full" style={{ boxShadow: `0 0 0 3px ${PB_COLORS[g.seats.indexOf(row.id)]}` }}>
                  {p && <Avatar avatar={p.avatar} size={32} />}
                </span>
                <span className="max-w-44 min-w-0 flex-1 truncate">{p?.name}</span>
                <span className="font-bold text-cream/70 tabular-nums">{fmt(r.rule, row.score)}</span>
                {!coop && <span className="w-16 text-right font-display text-sun tabular-nums">+{row.points}</span>}
              </div>
            );
          })}
        </div>
      </motion.div>
    </Centered>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <div className="pointer-events-none absolute inset-0 flex items-center justify-center">{children}</div>;
}

// ---------- Плашки подій ----------

function noteText(n: PbNote, who: string, whom: string): [string, string] | null {
  const item = n.item ? PB_ITEMS[n.item] : null;
  switch (n.kind) {
    case "streak":
      return [`${who} забиває втретє поспіль!`, "bg-sun text-ink"];
    case "boom":
      return [who ? `Бомба від ${genitiveSafe(who)} — ${whom}: −2` : `Бабах! ${whom}: −2`, "bg-buoy text-white"];
    case "wall":
      return [`Мур зруйновано: ${whom} без захисту`, "bg-buoy text-white"];
    case "used":
      return item ? [`${item.emoji} ${item.title}: ${who}${whom ? ` → ${whom}` : ""}`, "bg-night-2 text-cream"] : null;
    case "tilt":
      return [`TILT! Стіл не любить, коли його трусять: ${who}`, "bg-buoy text-white"];
    case "leader":
      return [`Попереду ${who}`, "bg-sun text-ink"];
    case "heart":
      return [`Мінус серце: ${who}`, "bg-buoy text-white"];
    case "own":
      return [`Автогол: ${who}`, "bg-night-2 text-cream"];
    default:
      return null;
  }
}
/** Ім'я лишаємо в називному відмінку */
const genitiveSafe = (name: string) => `«${name}»`;

function Toasts({ notes, byId }: { notes: PbNote[]; byId: Names }) {
  const name = (id?: string | null) => byId.get(id ?? "")?.name ?? "";
  const [shown, setShown] = useState<{ id: number; text: string; cls: string } | null>(null);
  const last = [...notes].reverse().find((n) => noteText(n, name(n.who), name(n.whom)));
  useEffect(() => {
    if (!last) return;
    const [text, cls] = noteText(last, name(last.who), name(last.whom))!;
    setShown({ id: last.id, text, cls });
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(null), 1800);
    return () => clearTimeout(t);
  }, [shown?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative min-h-14">
      <AnimatePresence>
        {shown && (
          <motion.div key={shown.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.12 }} className={`sticker-sm absolute inset-x-0 top-0 px-4 py-2 text-lg leading-snug font-black ${shown.cls}`}>
            {shown.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function useHostSounds(g: PbPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round?.number}`;
    if (key !== prev.current) {
      prev.current = key;
      if (g.phase === "roundIntro") sfx.gong();
      if (g.phase === "roundEnd") {
        if (g.result?.won === false) sfx.wrong();
        else {
          sfx.fanfare();
          burst({ x: 0.36, y: 0.4, power: 1 });
          if (g.result?.won) celebrate(1200);
        }
      }
    }
  }, [g]);
  const frenzy = !!g?.frenzy;
  useEffect(() => {
    if (frenzy) sfx.horn();
  }, [frenzy]);
}
