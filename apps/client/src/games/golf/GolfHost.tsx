import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { GOLF, GOLF_HAND, GOLF_RULES, GOLF_THEMES, GOLF_TWISTS, golfCourse, golfRingPoints, type GolfBall, type GolfMode, type GolfMover, type GolfPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { golfLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, FitColumn } from "../common";
import type { HostGameProps } from "../types";
import { BarrelArt, CannonArt, CoinArt, MoverArt, ballColor, courseBox } from "./Course";
import { Field } from "./Field";

export function GolfHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<GolfPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? golfLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "intro")
    return (
      <FitColumn>
        <Intro g={g} />
      </FitColumn>
    );
  const course = golfCourse(g.hole?.course);
  const box = courseBox(course);
  return (
    <div className="flex min-h-0 flex-1 gap-6">
      <FitField
        aspect={box.w / box.h}
        over={
          <>
          {g.phase === "holeIntro" && <HoleIntro key={g.hole!.number} g={g} />}
          {g.phase === "twist" && g.twist && <TwistCard key={g.stroke} g={g} byId={byId} />}
          {g.phase === "result" && <ResultToast key={g.shotNo} g={g} byId={byId} />}
          {g.phase === "holeEnd" && <HoleEnd key={g.hole!.number} g={g} byId={byId} />}
          </>
        }
      >
        <Field room={room} g={g} players={players} course={course} />
      </FitField>
      <SidePanel g={g} byId={byId} />
    </div>
  );
}

/** Поле максимального розміру з пропорціями лунки. Картки (over) стоять унизу колонки: під широким полем лишається місце, і вони його не затуляють */
function FitField({ children, over, aspect }: { children: ReactNode; over: ReactNode; aspect: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = outer.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const maxH = window.innerHeight - r.top - 34;
      const w = Math.max(300, Math.min(r.width, maxH * aspect));
      setSize({ w, h: w / aspect });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [aspect]);
  return (
    <div ref={outer} className="relative flex min-w-0 flex-[3.2] items-start justify-center">
      <div className="relative" style={{ width: size.w, height: size.h }}>
        {children}
      </div>
      <div className="pointer-events-none absolute inset-0 flex items-end justify-center">{over}</div>
    </div>
  );
}

function useHostSounds(g: GolfPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.hole?.number}-${g.stroke}-${g.shotNo}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "holeIntro") sfx.gong();
    if (g.phase === "twist" && g.twist) {
      if (GOLF_TWISTS[g.twist.kind].sneaky) sfx.sneaky();
      else sfx.drumroll();
    }
    if (g.phase === "result" && g.last?.aces.length) {
      sfx.fanfare();
      setTimeout(() => celebrate(1500), 200);
    } else if (g.phase === "result" && g.last?.holed.length) burst({ x: 0.35, y: 0.45, power: 1 });
    if (g.phase === "holeEnd") sfx.fanfare();
  }, [g]);
}

// ---------- Бічна панель ----------

function SidePanel({ g, byId }: { g: GolfPublic; byId: Map<string, PlayerView> }) {
  const course = golfCourse(g.hole?.course);
  const rule = course.rule ? GOLF_RULES[course.rule] : null;
  const rows = [...g.balls].sort((a, b) => (byId.get(b.id)?.score ?? 0) - (byId.get(a.id)?.score ?? 0));
  const tw = g.twist && (g.phase === "aim" || g.phase === "rolling") ? GOLF_TWISTS[g.twist.kind] : null;
  return (
    <div className="flex max-w-[380px] min-w-[270px] flex-1 flex-col gap-3">
      <div>
        <div className="flex items-center gap-2">
          <Chip>
            {g.hole!.number} з {g.hole!.total}
          </Chip>
          <Chip>{rule ? "Особливий раунд" : `пар ${course.par}`}</Chip>
          {g.hole!.final && <Chip className="bg-buoy text-white">×2</Chip>}
        </div>
        <h2 className="mt-2 font-display text-4xl leading-tight font-black">{course.name}</h2>
      </div>
      <div className="card flex min-h-[104px] items-center gap-4 p-4">
        <div className="min-w-0 flex-1">
          {g.phase !== "holeIntro" && g.phase !== "holeEnd" && (
            <div className="text-base font-bold text-cream/70">
              Удар {g.stroke} з {g.hole!.limit}
            </div>
          )}
          <div className="font-display text-2xl leading-tight font-black">{g.phase === "aim" ? "Цільтеся!" : g.phase === "rolling" ? "Полетіли!" : g.phase === "holeEnd" ? "Поле пройдено" : "Готуйтеся"}</div>
        </div>
        {g.phase === "aim" && <Timer timer={g.timer} serverNow={g.serverNow} size={72} />}
      </div>
      {tw && (
        <motion.div {...phaseIn} className={`sticker-sm flex items-center gap-3 px-4 py-2 ${tw.sneaky ? "bg-buoy text-white" : "bg-grape text-cream"}`}>
          <span className="text-3xl">{tw.emoji}</span>
          <span className="min-w-0 leading-tight">
            <span className="block font-display text-xl font-black">{tw.title}</span>
            {g.twist!.player && <span className="block truncate text-sm font-bold opacity-85">{byId.get(g.twist!.player)?.name}</span>}
          </span>
        </motion.div>
      )}
      <div className={rows.length > 4 ? "grid grid-cols-2 gap-1.5" : "flex flex-col gap-1.5"}>
        {rows.map((b) => (
          <BallRow key={b.id} g={g} b={b} p={byId.get(b.id)} tight={rows.length > 4} />
        ))}
      </div>
    </div>
  );
}

/** Що зараз із м'ячем: ударів, кільце мішені, монети */
function standing(g: GolfPublic, b: GolfBall, tight: boolean): string {
  const c = golfCourse(g.hole!.course);
  const coins = g.purse[b.id] ? `${g.purse[b.id]} ${coinsWord(g.purse[b.id])}` : "";
  if (c.rule === "sumo") return b.out ? "за краєм" : "у грі";
  if (c.rule === "coins") return coins || "без монет";
  if (c.rule === "target") return g.phase === "rolling" ? "…" : b.strokes ? `у мішені: ${golfRingPoints(Math.hypot(b.x - c.hole[0], b.y - c.hole[1]))}` : "ще на старті";
  const s = g.phase === "rolling" ? "…" : b.holed ? `у лунці: ${b.strokes}` : tight ? `${b.strokes} уд.` : `${b.strokes} ${strokesWord(b.strokes)}`;
  return coins && !tight && g.phase !== "rolling" ? `${s}, ${coins}` : s;
}

function BallRow({ g, b, p, tight }: { g: GolfPublic; b: GolfBall; p?: PlayerView; tight: boolean }) {
  if (!p) return null;
  const waiting = g.phase === "aim" && !b.done;
  return (
    <div className={`sticker-sm flex items-center gap-2 bg-night-2 py-1 pr-2 pl-1.5 ${b.out ? "opacity-50" : ""}`} style={{ borderColor: ballColor(b.color) }}>
      <Avatar avatar={p.avatar} size={tight ? 30 : 38} offline={!p.connected} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate font-black">{p.name}</div>
        <div className="truncate text-sm font-bold text-cream/70">{waiting && b.shot ? (tight ? "готово" : "удар готовий") : standing(g, b, tight)}</div>
      </div>
      {!tight && <span className="font-display text-xl font-black tabular-nums">{p.score}</span>}
      {waiting && <span className={`h-3 w-3 shrink-0 rounded-full ${b.shot ? "bg-mint" : "bg-cream/25"}`} />}
    </div>
  );
}

// ---------- Вступ ----------

const MODE_NOTE: Record<GolfMode, string> = {
  mix: "Мішаний турнір: шість полів, серед них два особливі — сумо, мішень або монети.",
  classic: "Класика: шість лунок, лише удари й бали за них.",
  crazy: "Божевільня: перед кожним ударом щось іде не так, монет удвічі більше.",
  sprint: "Коротка партія: чотири поля.",
};
const STEPS = [
  "Тягни на телефоні від центру назад, як рогатку, і тисни «Удар!»",
  "Усі б'ють разом: м'ячі летять одночасно й штовхаються",
  `Менше ударів — більше балів. На лунку — не більше ${GOLF.maxStrokes}, за останню бали подвійні`,
  `У тебе ${GOLF_HAND} випадкові прийоми, кожен — на один удар`,
];
const SHEEP: GolfMover = { look: "sheep", r: 44, a: [0, 0], b: [1, 0], period: 1 };
const UFO: GolfMover = { look: "ufo", r: 50, a: [0, 0], b: [1, 0], period: 1 };
/** Що трапиться на полях: малюнок у рамці 200×130 */
const MEET: [string, string, ReactNode][] = [
  ["Гармата", "закоти м'яч — і вистрелить", <g key="1" transform="translate(-34 0)"><CannonArt c={{ x: 0, y: 0, angle: -0.2, sweep: 0.12, period: 3, speed: 1, fly: 110 }} clock={0} /></g>],
  ["Бочка", "вибухає й розкидає всіх", <g key="2" transform="scale(1.5)"><BarrelArt /></g>],
  ["Монета", "зачепи — і вона твоя", <g key="3" transform="scale(1.9)"><CoinArt v={3} /></g>],
  ["Отара", "ходить, поки котяться м'ячі", <g key="4" transform="scale(1.15)"><MoverArt m={SHEEP} i={0} /></g>],
  ["Тарілка", "патрулює космос", <g key="5" transform="scale(1.2)"><MoverArt m={UFO} i={0} /></g>],
  ["Машина", "не гальмує ні перед ким", <g key="6" transform="scale(1.2)"><MoverArt m={{ ...SHEEP, look: "car", r: 48 }} i={0} /></g>],
];
const MEET_BG = ["#efd9a7", "#a7a59e", "#53b56a", "#9cb553", "#232b4e", "#6b7280"];

function Intro({ g }: { g: GolfPublic }) {
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 items-center gap-14" data-testid="golf-intro">
      <div className="flex min-w-0 flex-[1.15] flex-col gap-6">
        <h1 className="font-display text-7xl leading-none font-black whitespace-nowrap">Міні-гольф</h1>
        <p className="text-2xl leading-snug font-bold text-cream/80">{MODE_NOTE[g.mode]}</p>
        <ol className="flex flex-col gap-3">
          {STEPS.map((r, i) => (
            <li key={r} className="flex items-start gap-4 text-2xl leading-snug font-bold">
              <span className="sticker-sm font-display grid h-10 w-10 shrink-0 place-items-center bg-sun text-xl font-black text-ink">{i + 1}</span>
              {r}
            </li>
          ))}
        </ol>
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
      <div className="grid h-full max-h-[760px] min-w-0 flex-1 grid-cols-2 grid-rows-3 gap-x-5 gap-y-4">
        {MEET.map(([title, text, art], i) => (
          <div key={title} className="flex min-h-0 flex-col">
            <svg viewBox="-110 -66 220 132" className="sticker-sm block min-h-0 w-full flex-1" style={{ background: MEET_BG[i] }} aria-hidden>
              {art}
            </svg>
            <div className="mt-1.5 leading-tight">
              <span className="font-display text-xl font-black">{title}</span>
              <span className="block text-base font-bold text-cream/70">{text}</span>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

// ---------- Картки поверх поля ----------

/** Смуга знизу поля: саме поле лишається видно */
function Strip({ children, className = "bg-night-2 text-cream", testid }: { children: ReactNode; className?: string; testid?: string }) {
  return (
    <motion.div {...phaseIn} className={`sticker flex max-w-[92%] items-center gap-5 px-7 py-4 ${className}`} data-testid={testid}>
      {children}
    </motion.div>
  );
}

function HoleIntro({ g }: { g: GolfPublic }) {
  const c = golfCourse(g.hole!.course);
  const rule = c.rule ? GOLF_RULES[c.rule] : null;
  return (
    <Strip className={rule ? "bg-sun text-ink" : undefined} testid="golf-hole-intro">
      <span className="font-display text-7xl leading-none font-black">{rule ? rule.emoji : g.hole!.number}</span>
      <div className="min-w-0">
        <div className="font-display text-4xl leading-tight font-black">
          {c.name}
          {rule && c.name !== rule.title ? `: ${rule.title.toLowerCase()}` : ""}
          {g.hole!.final ? " — фінал, бали ×2" : ""}
        </div>
        <div className="text-2xl leading-snug font-bold text-balance">{rule ? rule.text : (c.hint ?? `Пар ${c.par}`)}</div>
      </div>
    </Strip>
  );
}

function TwistCard({ g, byId }: { g: GolfPublic; byId: Map<string, PlayerView> }) {
  const twist = g.twist!;
  const t = GOLF_TWISTS[twist.kind];
  const p = byId.get(twist.player ?? "");
  const other = byId.get(twist.other ?? "");
  return (
    <Strip className={t.sneaky ? "bg-buoy text-white" : "bg-grape text-cream"} testid="golf-twist">
      <span className="text-7xl leading-none">{t.emoji}</span>
      <div className="min-w-0">
        <div className="text-lg font-bold opacity-85">{t.sneaky ? "Підлянка" : "Фішечка"} на один удар</div>
        <h2 className="font-display text-4xl leading-tight font-black" data-testid="golf-twist-title">
          {t.title}
        </h2>
        <p className="text-2xl leading-snug font-bold">{t.text}</p>
      </div>
      {p && (
        <div className="flex shrink-0 flex-col items-center gap-1 text-center leading-tight">
          <Avatar avatar={p.avatar} size={64} />
          <span className="font-display text-xl font-black">
            {p.name}
            {other ? ` ⇄ ${other.name}` : ""}
          </span>
        </div>
      )}
    </Strip>
  );
}

function ResultToast({ g, byId }: { g: GolfPublic; byId: Map<string, PlayerView> }) {
  const l = g.last;
  if (!l) return null;
  const c = golfCourse(g.hole!.course);
  const names = (ids: string[]) => ids.map((id) => byId.get(id)?.name).filter(Boolean).join(", ");
  const lines: [string, string][] = [];
  if (l.aces.length) lines.push([`З першого удару: ${names(l.aces)}`, "bg-sun text-ink"]);
  const holed = l.holed.filter((id) => !l.aces.includes(id));
  if (holed.length) lines.push([`У лунці: ${names(holed)}`, "bg-mint text-ink"]);
  if (l.fell.length) lines.push([`За краєм: ${names(l.fell)}`, "bg-buoy text-white"]);
  const push = Object.entries(l.pushes).sort((a, b) => b[1] - a[1]);
  if (push.length) lines.push([`Виштовхує: ${push.map(([id, n]) => `${byId.get(id)?.name}${n > 1 ? ` ×${n}` : ""}`).join(", ")}`, "bg-mint text-ink"]);
  const rich = Object.entries(l.coins).sort((a, b) => b[1] - a[1]);
  if (rich.length) lines.push([`Монети: ${rich.map(([id, n]) => `${byId.get(id)?.name} +${n}`).join(", ")}`, "bg-sun text-ink"]);
  if (l.water.length) lines.push([`${wetOf(g)}${c.rule ? "" : " (+1 удар)"}: ${names(l.water)}`, "bg-sky text-ink"]);
  if (l.skipped.length) lines.push([`Без удару: ${names(l.skipped)}`, "bg-night-3 text-cream"]);
  if (l.out.length) lines.push([`Удари скінчились: ${names(l.out)}`, "bg-buoy text-white"]);
  if (!lines.length) return null;
  return (
    <motion.div {...phaseIn} className="flex flex-col items-center gap-2" data-testid="golf-result">
      {lines.map(([text, cls]) => (
        <div key={text} className={`sticker-sm px-5 py-2 text-2xl font-black ${cls}`}>
          {text}
        </div>
      ))}
    </motion.div>
  );
}

/** «У воді», «У лаві», «У безодні»… */
export function wetOf(g: GolfPublic) {
  const c = golfCourse(g.hole!.course);
  return GOLF_THEMES[c.theme ?? "meadow"].wet;
}

function HoleEnd({ g, byId }: { g: GolfPublic; byId: Map<string, PlayerView> }) {
  const c = golfCourse(g.hole!.course);
  const strokes = (b: GolfBall) => g.card[b.id]?.[g.hole!.index] ?? 0;
  const rows = [...g.balls].sort((a, b) => (g.holePoints?.[b.id] ?? 0) - (g.holePoints?.[a.id] ?? 0));
  const top = g.holePoints?.[rows[0]?.id] ?? 0;
  const note = (b: GolfBall) => {
    const coins = g.purse[b.id] ? `${g.purse[b.id]} ${coinsWord(g.purse[b.id])}` : "";
    if (c.rule === "sumo") return b.out ? "за краєм" : "до кінця на майданчику";
    if (c.rule === "coins") return coins || "без монет";
    if (c.rule === "target") return golfRingPoints(Math.hypot(b.x - c.hole[0], b.y - c.hole[1])) ? "у мішені" : "повз мішень";
    return [b.holed ? `${strokes(b)} ${strokesWord(strokes(b))}` : "не в лунці", coins].filter(Boolean).join(", ");
  };
  return (
    <motion.div {...phaseIn} className="card my-auto w-full max-w-2xl p-6" data-testid="golf-hole-end">
      <h2 className="mb-3 font-display text-4xl font-black">{c.name}: хто як</h2>
      <div className={rows.length > 6 ? "flex flex-col gap-1" : "flex flex-col gap-2"}>
        {rows.map((b) => {
          const p = byId.get(b.id);
          const pts = g.holePoints?.[b.id] ?? 0;
          return (
            <div key={b.id} className="flex items-center gap-3 border-t border-cream/15 pt-1.5">
              {p && <Avatar avatar={p.avatar} size={rows.length > 6 ? 34 : 42} />}
              <span className="min-w-0 flex-1 truncate text-2xl font-black">{p?.name}</span>
              <span className="text-lg font-bold text-cream/75">{note(b)}</span>
              <span className={`w-24 text-right font-display text-3xl font-black tabular-nums ${pts && pts === top ? "text-sun" : pts ? "" : "text-cream/45"}`}>{pts ? `+${pts}` : "0"}</span>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};
export const strokesWord = (n: number) => plural(n, "удар", "удари", "ударів");
export const coinsWord = (n: number) => plural(n, "монета", "монети", "монет");
