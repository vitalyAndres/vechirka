import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { EYE_FOOD, EYE_TWISTS, eyePct, eyeRevealPlan, eyeSolve, type EyePublic, type EyeResult, type EyeTask } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, DoneRow, FitColumn, Scores } from "../common";
import { eyeLine } from "../narration";
import type { HostGameProps } from "../types";
import { Board, Dish } from "./Dish";
import { useDark, useVerdict } from "./hooks";

export function EyeHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<EyePublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  const verdict = useVerdict(g);
  useNarration(g ? eyeLine(g, byId, verdict) : null);
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "twist") sfx.surprise();
    if (g.phase === "work") sfx.whoosh();
  }, [g]);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "scores") return <Scores gained={g.gained} players={players} title={`Рахунок після ${g.round} з ${g.total}`} />;
  return (
    <FitColumn>
      {g.phase === "intro" && <Intro g={g} />}
      {g.phase === "twist" && g.twist && <Twist g={g} />}
      {g.phase === "work" && g.task && <Work key={g.round} g={g} task={g.task} players={players} />}
      {g.phase === "reveal" && g.reveal && g.task && <Reveal key={g.round} g={g} task={g.task} byId={byId} verdict={verdict} />}
    </FitColumn>
  );
}

const SAMPLE: EyeTask = { kind: "cut", item: "pizza", title: "", target: 37, rings: EYE_FOOD.pizza.rings };
const SAMPLE_CUT = eyeSolve(SAMPLE.rings, 62, 44);

function Intro({ g }: { g: EyePublic }) {
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 items-center gap-12" data-testid="eye-intro">
      <div className="grid h-full min-w-0 flex-1 place-items-center [container-type:size]">
        <Board className="sticker w-[min(100cqw,100cqh)] !rounded-2xl">
          <Dish task={SAMPLE} v={SAMPLE_CUT} open={1} truth={37} />
        </Board>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <h1 className="font-display text-8xl leading-none font-black">На око</h1>
        <p className="text-3xl leading-snug font-bold text-balance">Просили 37%. Відрізано 44%. Смугасте — зайве.</p>
        <p className="text-2xl leading-snug font-bold text-balance text-cream/75">Ріжте, лийте й діліть на своїх телефонах. Що менша похибка, то більше балів, а найточнішому — найбільше.</p>
        <p className="text-2xl leading-snug font-bold text-balance text-cream/75">Є певність? Побийся об заклад на власну похибку. Програне парі знімає бали.</p>
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </motion.div>
  );
}

function Twist({ g }: { g: EyePublic }) {
  const t = EYE_TWISTS[g.twist!];
  return (
    <motion.div {...phaseIn} className="flex flex-1 flex-col items-center justify-center gap-5 text-center" data-testid="eye-twist">
      <div className="text-[7.5rem] leading-none">{t.emoji}</div>
      <h2 className="font-display text-7xl font-black">{t.title}</h2>
      <p className="max-w-[36ch] text-3xl leading-snug font-bold text-cream/85">{t.text}</p>
    </motion.div>
  );
}

const HOW: Record<EyeTask["kind"], string> = {
  cut: "Проведіть лінію пальцем. Рахується той шматок, що ближчий до потрібного",
  rope: "Поставте ніж так, щоб відрізати рівно стільки довжини",
  split: "Крутіть розрізи. Рахується найневдаліша частина",
  pour: "Тримайте кнопку, і воно ллється. Рахується об'єм, а не висота. Через край — нуль",
  guess: "Тут нічого не ріжемо, лише дивимось. Скільки?",
};

function Work({ g, task, players }: { g: EyePublic; task: EyeTask; players: PlayerView[] }) {
  const t = g.twist && EYE_TWISTS[g.twist];
  const dark = useDark(g);
  useEffect(() => {
    if (dark) sfx.snuff();
  }, [dark]);
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col gap-3" data-testid="eye-work">
      <div className="flex min-h-0 flex-1 gap-8">
        <div className="grid min-w-0 flex-[1.15] place-items-center [container-type:size]">
          <Board className="sticker w-[min(100cqw,100cqh)] !rounded-2xl" dark={dark}>
            <Dish task={task} v={null} dark={dark} />
          </Board>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex items-start justify-between">
            <Chip>
              {g.round} з {g.total}
            </Chip>
            <Timer timer={g.timer} serverNow={g.serverNow} size={104} sound />
          </div>
          <h2 className={`font-display ${task.kind === "guess" ? "text-[min(3.4rem,4.1vw,7.4vh)]" : "text-[min(4rem,8.4vh)]"} leading-[1.05] font-black text-balance`} data-testid="eye-title">
            {task.title}
          </h2>
          <p className="text-2xl leading-snug font-bold text-balance text-cream/75">{HOW[task.kind]}</p>
          {t && (
            <div className="sticker-sm self-start bg-grape px-4 py-2 text-cream">
              <div className="font-display text-xl font-black">
                {t.emoji} {t.title}
              </div>
            </div>
          )}
        </div>
      </div>
      <DoneRow done={g.done} players={players} label="Готово:" />
    </motion.div>
  );
}

// ---------- Розкриття ----------

const COLS = [1, 1, 2, 3, 4, 3, 3, 4, 4];

function Reveal({ g, task, byId, verdict }: { g: EyePublic; task: EyeTask; byId: Map<string, PlayerView>; verdict: boolean }) {
  const { target, results } = g.reveal!;
  const n = results.length;
  const plan = eyeRevealPlan(n);
  const rate = g.timer ? plan.total / g.timer.duration : 1;
  const [open, setOpen] = useState(0);
  const [shown, setShown] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => {
    const start = performance.now() - (g.timer ? Math.max(0, g.timer.duration - (g.timer.endsAt - g.serverNow)) : 0);
    const clock = () => (performance.now() - start) * rate;
    const ts: number[] = [];
    const at = (ms: number, fn: () => void) => ts.push(window.setTimeout(fn, Math.max(0, ms - clock()) / rate));
    let raf = 0;
    at(plan.cut, () => {
      if (task.kind === "pour") sfx.plop();
      else if (task.kind !== "guess") sfx.whoosh();
      const step = () => {
        const x = Math.min(1, Math.max(0, (clock() - plan.cut) / (task.kind === "pour" ? 1200 : 500)));
        setOpen(1 - (1 - x) ** 3);
        if (x < 1) raf = requestAnimationFrame(step);
      };
      step();
    });
    results.forEach((r, i) =>
      at(plan.show(i), () => {
        setShown((s) => new Set(s).add(i));
        if (i) return sfx.thud(0.3);
        sfx.gong();
        if (r.v && r.err <= 0.5) burst({ x: 0.5, y: 0.5, power: 1 });
      }),
    );
    if (n > 1) at(plan.last - 650, () => sfx.drumroll(0.6));
    return () => {
      ts.forEach(clearTimeout);
      cancelAnimationFrame(raf);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Порції стоять так, як сидять гравці: хто найточніший — видно лише з цифр
  const seats = [...byId.keys()].filter((id) => results.some((r) => r.id === id));
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col gap-4" data-testid="eye-reveal" data-verdict={verdict ? 1 : 0}>
      <div className="flex items-center justify-between gap-6">
        <h2 className="font-display min-w-0 flex-1 text-4xl leading-tight font-black">{task.title}</h2>
        {task.kind === "guess" && (
          <span className="sticker font-display shrink-0 bg-mint px-5 py-2 text-3xl font-black text-ink" style={{ visibility: open > 0 ? "visible" : "hidden" }} data-testid="eye-truth">
            Насправді {eyePct(target)}
          </span>
        )}
      </div>
      {task.kind === "guess" ? (
        <Guesses task={task} target={target} results={results} byId={byId} open={open} shown={shown} />
      ) : (
        <div className="grid min-h-0 flex-1 gap-4" style={{
            gridTemplateColumns: `repeat(${COLS[n]}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${Math.ceil(n / COLS[n])}, minmax(0, 1fr))`,
            // Один ряд: тарілки не розтягуються на всю висоту, і ім'я стоїть одразу під своєю
            ...(n <= COLS[n] ? { maxHeight: `calc((100vw - 6rem) / ${COLS[n]} + 3rem)`, marginBlock: "auto", width: "100%" } : {}),
          }}>
          {seats.map((id) => {
            const i = results.findIndex((r) => r.id === id);
            const r = results[i];
            const on = shown.has(i);
            const v = r.v && task.kind === "pour" ? [r.v[0] * open] : r.v;
            return (
              <Plate key={id} p={byId.get(id)} r={r} on={on} best={verdict && r.place === 0 && !!r.v} kind={task.kind} small={n > 4}>
                <Dish task={task} v={v} open={task.kind === "pour" ? 0 : open} truth={on && r.v && task.kind !== "split" ? target : null} labels={on && task.kind === "split" ? r.got : undefined} />
              </Plate>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("uk")}`;

function Verdict({ r, small }: { r: EyeResult; small?: boolean }) {
  return (
    <>
      <span className={`font-display font-black ${small ? "text-xl" : "text-2xl"}`}>{signed(r.points)}</span>
      {r.betWon !== null && <span className={`sticker-sm px-2 text-sm font-black whitespace-nowrap ${r.betWon ? "bg-mint text-ink" : "bg-buoy text-white"}`}>{small ? `парі ${r.betWon ? "✔" : "✖"}` : r.betWon ? "парі виграно" : "парі програно"}</span>}
    </>
  );
}

function Plate({ p, r, on, best, kind, small, children }: { p: PlayerView | undefined; r: EyeResult; on: boolean; best: boolean; kind: EyeTask["kind"]; small: boolean; children: ReactNode }) {
  const spilled = kind === "pour" && (r.got[0] ?? 0) > 100;
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-2" data-testid="eye-plate">
      <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
        <div className={`sticker relative aspect-square w-[min(100cqw,100cqh)] overflow-hidden !rounded-xl ${best ? "outline-[6px] outline-sun" : ""}`}>
          <Board className={`h-full w-full ${r.v ? "" : "opacity-40"}`}>{children}</Board>
          {on && (
            <motion.div initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.18 }} className={`sticker-sm font-display absolute right-1.5 bottom-1.5 px-2.5 py-0.5 font-black ${kind === "split" ? (small ? "text-base" : "text-xl") : small ? "text-2xl" : "text-4xl"} ${best ? "bg-sun text-ink" : "bg-cream text-ink"}`} data-testid="eye-pct">
              {!r.v ? "—" : spilled ? "через край" : kind === "split" ? `±${eyePct(r.err)}` : eyePct(r.got[0])}
            </motion.div>
          )}
        </div>
      </div>
      <div className="flex h-11 shrink-0 items-center justify-center gap-2.5">
        <Avatar avatar={p?.avatar ?? 0} size={small ? 32 : 40} />
        <span className={`font-display min-w-0 truncate font-black ${small ? "text-lg" : "text-2xl"}`}>{p?.name}</span>
        {on && <Verdict r={r} small={small} />}
      </div>
    </div>
  );
}

/** «Скільки тут?»: смужки здогадів і позначка правди */
function Guesses({ task, target, results, byId, open, shown }: { task: EyeTask; target: number; results: EyeResult[]; byId: Map<string, PlayerView>; open: number; shown: ReadonlySet<number> }) {
  return (
    <div className="flex min-h-0 flex-1 gap-8">
      <div className="grid min-w-0 flex-1 place-items-center [container-type:size]">
        <Board className="sticker w-[min(100cqw,100cqh)] !rounded-2xl">
          <Dish task={task} v={null} />
        </Board>
      </div>
      <div className="flex min-w-0 flex-[1.15] flex-col justify-center gap-2.5">
        {results.map((r, i) => {
          const p = byId.get(r.id);
          const on = shown.has(i);
          return (
            <div key={r.id} className={`sticker-sm flex min-h-0 items-center gap-3 px-2 py-1.5 ${on && r.place === 0 && r.v ? "bg-sun text-ink" : "bg-night-2"}`} style={{ visibility: on ? "visible" : "hidden" }} data-testid="eye-plate">
              <Avatar avatar={p?.avatar ?? 0} size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display truncate text-xl font-black">{p?.name}</span>
                  <span className="font-display text-xl font-black">{r.v ? eyePct(r.got[0]) : "мовчить"}</span>
                </div>
                <div className="relative mt-1 h-3 rounded-full bg-black/25">
                  {r.v && <i className="absolute inset-y-0 left-0 rounded-full bg-sky" style={{ width: `${r.got[0]}%` }} />}
                  <i className="absolute -inset-y-1 w-1.5 -translate-x-1/2 rounded bg-mint outline-2 outline-ink" style={{ left: `${target}%`, opacity: open }} />
                </div>
              </div>
              <div className="flex w-32 shrink-0 flex-col items-end">
                <Verdict r={r} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
