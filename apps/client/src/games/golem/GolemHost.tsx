import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { GOLEM_CROWN, GOLEM_PARTS, GOLEM_SEW, GOLEM_VERDICT, TEL_CHALLENGES, TEL_H, golemTop, type GolemPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, DoneRow, FitColumn } from "../common";
import { golemLine } from "../narration";
import type { HostGameProps } from "../types";
import { Puppet, dance, type Direct } from "./Puppet";
import type { PartShift, Sprite } from "./sprites";

export function GolemHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<GolemPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  const clock = usePlan(g);
  const told = useAfter(g, g?.phase === "verdict" ? GOLEM_VERDICT.fall + 300 : g?.phase === "crown" ? GOLEM_CROWN.show : g?.phase === "sew" ? GOLEM_SEW.alive : 0, clock);
  useNarration(g ? golemLine(g, byId, told) : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <FitColumn>
      {g.phase === "intro" && <Intro g={g} />}
      {g.phase === "draw" && <Drawing key={`${g.cycle}-${g.step}`} g={g} players={players} />}
      {g.beast && <Show key={g.beast.id} g={g} byId={byId} players={players} clock={clock} told={told} />}
      {g.phase === "parade" && <Parade g={g} players={players} />}
      {g.phase === "crown" && g.crown && <Crown g={g} byId={byId} told={told} />}
    </FitColumn>
  );
}

type Clock = (now: number) => number;

/** Скільки мс плану минуло у фазі: таймер сервера вже враховує швидкість гри */
function usePlan(g: GolemPublic | null): Clock {
  const base = useRef({ key: "", start: 0, rate: 1 });
  const key = g ? `${g.cycle}-${g.phase}-${g.beast?.id}` : "";
  if (g?.timer && base.current.key !== key) {
    const plan = g.phase === "sew" ? GOLEM_SEW.total : g.phase === "verdict" ? GOLEM_VERDICT.total : g.phase === "crown" ? GOLEM_CROWN.total : g.timer.duration;
    base.current = { key, start: performance.now() - Math.max(0, g.timer.duration - (g.timer.endsAt - g.serverNow)), rate: plan / g.timer.duration };
  }
  return (now) => (now - base.current.start) * base.current.rate;
}

/** Чи минула в цій фазі позначка ms */
function useAfter(g: GolemPublic | null, ms: number, clock: Clock): boolean {
  const key = g ? `${g.cycle}-${g.phase}-${g.beast?.id}` : "";
  const [done, setDone] = useState("");
  useEffect(() => {
    if (!ms) return;
    const t0 = performance.now();
    const rate = clock(t0 + 1) - clock(t0);
    const id = setTimeout(() => setDone(key), Math.max(0, ms - clock(t0)) / rate);
    return () => clearTimeout(id);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return !!ms && done === key;
}

// ---------- Вступ і малювання ----------

const RULES = ["Намалюй свою частину: голову, тулуб або ноги", "Наступному видно лише вузеньку смужку знизу", "ТВ зшиває потвору, і вона оживає", "Голосуйте, що в неї відпаде"];

function Intro({ g }: { g: GolemPublic }) {
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 items-center gap-14" data-testid="golem-intro">
      <div className="h-full min-w-0 flex-1 [container-type:size]">
        <Folds step={3} />
      </div>
      <div className="flex min-w-0 flex-[1.3] flex-col gap-6">
        <h1 className="font-display text-7xl leading-none font-black">Хто це зліпив?</h1>
        <ol className="flex flex-col gap-3">
          {RULES.map((r, i) => (
            <li key={r} className="flex items-start gap-4 text-2xl leading-snug font-bold">
              <span className="sticker-sm font-display grid h-10 w-10 shrink-0 place-items-center bg-sun text-xl font-black text-ink">{i + 1}</span>
              {r}
            </li>
          ))}
        </ol>
        <p className="text-xl font-bold text-cream/70">Рівний шов і вціліла частина дають бали. Відпала — забирає 100.</p>
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </motion.div>
  );
}

const SHEETS = ["#ffd75e", "#8fd0dc", "#f2a0b8"];
/** Складений утроє аркуш: готове загорнуто, поточна частина відкрита; step 3 — усе розгорнуто */
function Folds({ step }: { step: number }) {
  const ink = "#14222b";
  const parts: ReactNode[] = [
    <g key="h">
      <circle cx={150} cy={78} r={48} fill="#fff" />
      <circle cx={134} cy={68} r={7} fill={ink} />
      <circle cx={168} cy={68} r={12} fill="#fff" />
      <circle cx={168} cy={68} r={4} fill={ink} />
      <path d="M128 92q22 20 46-2M112 46L92 20M150 30V4M186 44L206 18M136 124V150M164 124V150" fill="none" />
    </g>,
    <g key="t">
      <path d="M136 0V20L92 40L108 150H192L208 40L164 20V0" fill="#fff" />
      <path d="M96 58L44 100L30 62M204 58L254 92L262 134M150 48V132" fill="none" />
    </g>,
    <g key="l">
      <path d="M108 0L100 116H70V132H132L146 30L166 132H232V116H198L192 0" fill="#fff" />
      <path d="M108 16H192" fill="none" />
    </g>,
  ];
  return (
    <svg viewBox="-14 -14 328 488" className="h-full w-full" aria-hidden>
      {parts.map((p, i) => (
        <g key={i} transform={`translate(0 ${i * 153})`} stroke={ink} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round">
          <rect width={300} height={150} fill={i < step && step < 3 ? "#d9d2c2" : step === 3 || i === step ? SHEETS[i] : "#efe9da"} rx={6} />
          {step === 3 && p}
          {step < 3 && i < step && <path d="M0 150L70 90H230L300 150M0 0L70 90M300 0L230 90" fill="none" strokeWidth={5} />}
          {step < 3 && i === step && (
            <motion.g animate={{ x: [0, 60, -40, 0], y: [0, 14, 30, 0], rotate: [0, 6, -5, 0] }} transition={{ repeat: Infinity, duration: 3.4, ease: "easeInOut" }}>
              <path d="M150 108L160 78L206 32L224 50L178 96Z" fill="#e5484d" />
              <path d="M150 108L160 78L178 96Z" fill="#fff3d9" />
            </motion.g>
          )}
          {step < 3 && i > step && (
            <text x={150} y={100} textAnchor="middle" fontSize={76} className="font-display font-black" fill={ink} stroke="none" opacity={0.35}>
              ?
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

const STEP_TEXT = ["Кожен малює голову своєї потвори. Доведіть шию до самого краю аркуша", "Аркуші помінялися. Від чужої голови видно лише смужку: пришийте до неї тулуб", "Останні аркуші. Є смужка пояса, а що вище — таємниця. Приробіть ноги"];

function Drawing({ g, players }: { g: GolemPublic; players: PlayerView[] }) {
  const c = TEL_CHALLENGES.find((x) => x.id === g.challenge);
  useEffect(() => sfx.whoosh(), []);
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col gap-3" data-testid="golem-draw" data-step={g.step}>
      <div className="flex min-h-0 flex-1 gap-12">
        <div className="min-w-0 flex-1 [container-type:size]">
          <Folds step={g.step} />
        </div>
        <div className="flex min-w-0 flex-[1.4] flex-col gap-5">
          <div className="flex items-start justify-between">
            <div className="flex gap-2">
              <Chip>
                {g.step + 1} з 3
              </Chip>
              {g.cycles > 1 && <Chip>коло {g.cycle}</Chip>}
            </div>
            <Timer timer={g.timer} serverNow={g.serverNow} size={112} sound />
          </div>
          <h2 className="font-display text-8xl leading-none font-black">{GOLEM_PARTS[g.step]}</h2>
          <p className="max-w-[34ch] text-3xl leading-snug font-bold text-balance text-cream/80">{STEP_TEXT[g.step]}</p>
          {c && (
            <div className="sticker-sm self-start bg-grape px-5 py-3 text-cream" data-testid="golem-challenge">
              <div className="font-display text-2xl font-black">
                {c.emoji} {c.title}
              </div>
              <div className="text-lg font-bold">{c.hint}</div>
            </div>
          )}
        </div>
      </div>
      <DoneRow done={g.done} players={players} label="Здали:" />
    </motion.div>
  );
}

// ---------- Операційна ----------

const WALLS = ["#f3c969", "#8ecbd6", "#f0a48c", "#b7d38a", "#d7b2e0", "#f2b3c6", "#9fc0ea", "#e7cfa0"];

/** Сцена: стіна, підлога, лялька. Усе пласке: потвора має бути головною */
function Stage({ wall, children, className = "" }: { wall: number; children: ReactNode; className?: string }) {
  return (
    <div className={`sticker relative overflow-hidden !rounded-2xl ${className}`} style={{ background: WALLS[wall % WALLS.length] }}>
      <div className="absolute inset-x-0 bottom-0 h-[16%] border-t-4 border-[#14222b] bg-[#b98452]" />
      {children}
    </div>
  );
}

const back = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2);
const drop = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.55 ? (x / 0.55) ** 2 : 1 - Math.sin(((x - 0.55) / 0.45) * Math.PI) * 0.14);
const FROM: PartShift[] = [
  { dx: 0, dy: -2400, rot: -0.5 },
  { dx: -2600, dy: 0, rot: -0.7 },
  { dx: 2600, dy: 0, rot: 0.6 },
];
const seamColor = (n: number) => (n >= 75 ? "#2fae66" : n >= 45 ? "#f0a92b" : "#e5484d");

function Show({ g, byId, players, clock, told }: { g: GolemPublic; byId: Map<string, PlayerView>; players: PlayerView[]; clock: Clock; told: boolean }) {
  const b = g.beast!;
  const v = g.verdict;
  const phase = useRef(g.phase);
  phase.current = g.phase;
  const run = useRef(clock);
  run.current = clock;
  const fallen = useRef<number | null>(null);
  fallen.current = v?.fallen ?? null;

  // Звуки за планом фази
  useEffect(() => {
    const ts: number[] = [];
    const t0 = performance.now();
    const rate = clock(t0 + 1) - clock(t0);
    const at = (ms: number, fn: () => void) => clock(t0) < ms + 150 && ts.push(window.setTimeout(fn, Math.max(0, ms - clock(t0)) / rate));
    if (g.phase === "sew") {
      GOLEM_SEW.part.forEach((p) => at(p + 330, () => sfx.thud(0.5)));
      GOLEM_SEW.seam.forEach((p, i) => at(p, () => (b.seams[i] >= 45 ? sfx.ding() : sfx.creak())));
      at(GOLEM_SEW.alive - 700, () => sfx.drumroll(0.6));
      at(GOLEM_SEW.alive, () => sfx.growl());
    }
    if (g.phase === "verdict") {
      at(GOLEM_VERDICT.votes, () => sfx.drumroll(1.3));
      at(GOLEM_VERDICT.fall, () => (v?.fallen === null ? sfx.fanfare() : sfx.boing()));
      if (v?.fallen !== null) at(GOLEM_VERDICT.fall + 620, () => sfx.thud(0.9));
    }
    return () => ts.forEach(clearTimeout);
  }, [g.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const direct: Direct = (now, body) => {
    const ms = run.current(now);
    const base = dance(now, b.n, b.seams);
    if (phase.current === "sew") {
      const shift = FROM.map((f, i) => {
        const x = i ? back((ms - GOLEM_SEW.part[i]) / 480) : drop((ms - GOLEM_SEW.part[i]) / 620);
        return x >= 1 ? null : { dx: f.dx * (1 - x), dy: f.dy * (1 - x), rot: f.rot * (1 - x) };
      });
      const alive = ms > GOLEM_SEW.alive;
      const wake = (ms - GOLEM_SEW.alive) / 1000;
      return { ...base, t: wake, move: alive ? "jump" : null, gain: alive ? 1 : 0, shift, after: alive ? undefined : (ctx, at) => stitches(ctx, body, at, ms, b.seams) };
    }
    if (phase.current === "verdict" && fallen.current !== null) {
      const u = (ms - GOLEM_VERDICT.fall) / 1000;
      if (u > 0) return { ...base, move: "sway", gain: Math.min(1, u) * 0.6, shift: tumble(fallen.current, u, body) };
      return { ...base, t: now / 1000, move: "wave", gain: 0.35 };
    }
    return base;
  };

  const total = v ? v.votes.reduce((a, x) => a + x, 0) : 0;
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col gap-4" data-testid="golem-show" data-phase={g.phase} data-told={told ? 1 : 0}>
      <div className="flex min-h-0 flex-1 gap-6">
        <Stage wall={b.n + g.cycle * 3} className="min-w-0 flex-[1.45]">
          <Puppet beast={b} direct={direct} seed={b.n} className="absolute inset-0 h-full w-full" />
        </Stage>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex items-start justify-between">
            <Chip>
              Потвора {b.n} з {b.of}
            </Chip>
            {g.phase === "vote" && <Timer timer={g.timer} serverNow={g.serverNow} size={96} sound />}
          </div>
          <h2 className={`font-display leading-[1.08] font-black text-balance ${b.title.length > 34 ? "text-[min(2.25rem,4.2vh)]" : "text-[min(3rem,6vh)]"}`} data-testid="golem-title">
            {b.title}
          </h2>
          <div className="mt-auto flex flex-col gap-[min(0.75rem,1.2vh)]">
            {g.phase === "vote" && <p className="font-display text-[min(1.9rem,4vh)] leading-none font-black text-sun">Що відпаде?</p>}
            {GOLEM_PARTS.map((name, i) => {
              const down = told && v?.fallen === i;
              const p = v && told ? byId.get(v.authors[i]) : null;
              const pts = p && v ? v.points[p.id] : undefined;
              return (
                <div key={name} className={`sticker-sm flex min-h-[min(4rem,8.2vh)] items-center gap-3 px-4 py-[min(0.5rem,0.7vh)] ${down ? "bg-buoy text-white" : "bg-night-2"}`} data-testid="golem-part">
                  {p ? <Avatar avatar={p.avatar} size={44} /> : null}
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="font-display text-[min(1.5rem,3vh)] font-black">{name}</div>
                    {v && told && <div className="truncate text-lg font-bold">{v.auto[i] ? `асистент замість: ${p?.name ?? "?"}` : p?.name}</div>}
                    {!v && i > 0 && (told || g.phase !== "sew") && <SeamNote n={b.seams[i - 1]} />}
                  </div>
                  {v && <Votes n={v.votes[i]} total={total} />}
                  {pts !== undefined && !v?.auto[i] && <span className="font-display w-20 text-right text-2xl font-black">{pts > 0 ? `+${pts}` : `−${-pts}`}</span>}
                </div>
              );
            })}
            {v && told && v.fallen === null && <p className="text-2xl font-black text-sun">Тримається! Жодного голосу</p>}
          </div>
        </div>
      </div>
      {g.phase === "vote" && <DoneRow done={g.done} players={players} label="Голоси:" />}
    </motion.div>
  );
}

const SeamNote = ({ n }: { n: number }) => (
  <div className="flex items-center gap-2 text-[min(1.1rem,2.3vh)] font-bold">
    <i className="h-3.5 w-3.5 rounded-full border-2 border-[#14222b]" style={{ background: seamColor(n) }} />
    шов {n}%
  </div>
);

const Votes = ({ n, total }: { n: number; total: number }) => (
  <span className="flex max-w-32 flex-wrap justify-end gap-1" aria-label={`голосів: ${n} з ${total}`}>
    {Array.from({ length: n }, (_, i) => (
      <motion.i key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5 + i * 0.12, duration: 0.15 }} className="h-5 w-5 rounded-full border-[3px] border-[#14222b] bg-sun" />
    ))}
  </span>
);

/** Стібки й оцінка на двох швах, доки потвора ще лежить нерухомо */
function stitches(ctx: CanvasRenderingContext2D, body: Sprite[], at: { k: number; x: number; floor: number; foot: number }, ms: number, seams: [number, number]) {
  seams.forEach((n, i) => {
    const x = Math.min(1, (ms - GOLEM_SEW.seam[i]) / 450);
    if (x <= 0) return;
    const y = at.floor + (golemTop(i + 1) + 12 - at.foot) * at.k;
    const half = 190 * at.k;
    ctx.save();
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.beginPath();
    const steps = Math.ceil(10 * x);
    for (let s = 0; s <= steps; s++) ctx.lineTo(at.x - half + (half * 2 * s) / 10, y + (s % 2 ? 12 : -12));
    ctx.strokeStyle = "#14222b";
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.strokeStyle = seamColor(n);
    ctx.lineWidth = 5;
    ctx.stroke();
    if (x >= 1) {
      const side = i ? -1 : 1;
      ctx.font = `900 34px ${getComputedStyle(document.querySelector(".font-display") ?? document.body).fontFamily}`;
      const text = `${n}%`;
      const w = ctx.measureText(text).width + 28;
      const cx = at.x + side * (half + 40 + w / 2);
      ctx.fillStyle = seamColor(n);
      ctx.strokeStyle = "#14222b";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, y - 26, w, 52, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = n >= 45 && n < 75 ? "#14222b" : "#fff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, cx, y + 2);
    }
    ctx.restore();
  });
}

/** Частина відпадає й котиться вбік, решта осідає на її місце */
function tumble(part: number, u: number, body: Sprite[]): (PartShift | null)[] {
  const s = body[part];
  const foot = golemTop(2) + body[2].bottom;
  const floorBy = foot - (golemTop(part) + (s.top + s.bottom) / 2) - Math.min(260, (s.right - s.left) / 2 + 20);
  const land = 0.62;
  const roll = Math.min(1, u / 1.5);
  const out: (PartShift | null)[] = [null, null, null];
  out[part] = { dx: (part === 1 ? -1 : 1) * (1 - (1 - roll) ** 2) * 790, dy: floorBy * drop(u / (land * 1.7)), rot: (part === 1 ? -1 : 1) * (1 - (1 - roll) ** 2) * (part === 0 ? 7.4 : 1.6) };
  // Без тулуба голова падає на ноги, без ніг — усе сідає на підлогу
  const hole = part === 1 ? TEL_H - 60 : part === 2 ? foot - golemTop(2) - 20 : 0;
  for (let i = 0; i < part; i++) out[i] = { dx: 0, dy: hole * drop((u - 0.25) / 0.8), rot: 0 };
  return out;
}

// ---------- Парад ----------

function Parade({ g, players }: { g: GolemPublic; players: PlayerView[] }) {
  const n = g.parade.length;
  const cols = n <= 4 ? n : Math.ceil(n / 2);
  useEffect(() => sfx.fanfare(), []);
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col gap-3" data-testid="golem-parade">
      <div className="flex items-center justify-between gap-6">
        <h2 className="font-display text-5xl leading-tight font-black">Парад! Кому корона?</h2>
        <Timer timer={g.timer} serverNow={g.serverNow} size={84} sound />
      </div>
      <div className="grid min-h-0 flex-1 gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.ceil(n / cols)}, minmax(0, 1fr))` }}>
        {g.parade.map((b, i) => (
          <Stage key={b.id} wall={i + 1 + g.cycle * 3}>
            {n > 4 ? (
              // Картки широкі й низькі: потвора на всю висоту, назва збоку
              <>
                <Puppet beast={b} seed={i} slice={52} room={0.86} className="absolute inset-y-0 left-0 !w-[56%] h-full" />
                <div className="absolute inset-y-2 right-2 flex w-[43%] flex-col items-end gap-1.5 text-right text-[#14222b]">
                  <span className="sticker-sm font-display grid h-9 w-9 shrink-0 place-items-center bg-sun text-lg font-black text-ink">{i + 1}</span>
                  <span className={`leading-[1.15] ${b.title.length > 28 ? "text-[min(1rem,2.1vh)] font-extrabold" : "font-display text-[min(1.1rem,2.3vh)] font-black"}`}>{b.title}</span>
                </div>
              </>
            ) : (
              <>
                <Puppet beast={b} seed={i} slice={36} room={0.76} className="absolute inset-x-0 top-0 !h-[calc(100%-2.6rem)] w-full" />
                <span className="sticker-sm font-display absolute top-2 left-2 grid h-10 w-10 place-items-center bg-sun text-xl font-black text-ink">{i + 1}</span>
                <div className="absolute inset-x-0 bottom-0 grid h-[3.1rem] place-items-center border-t-4 border-[#14222b] bg-[#fff8ec] px-2 text-center text-[#14222b]">
                  <span className={`font-display line-clamp-2 leading-[1.1] font-black ${b.title.length > 30 ? "text-sm" : "text-lg"}`}>{b.title}</span>
                </div>
              </>
            )}
          </Stage>
        ))}
      </div>
      <DoneRow done={g.done} players={players} label="Голоси:" />
    </motion.div>
  );
}

function Crown({ g, byId, told }: { g: GolemPublic; byId: Map<string, PlayerView>; told: boolean }) {
  const i = g.parade.findIndex((b) => b.id === g.crown!.id);
  const b = g.parade[i];
  const max = Math.max(1, ...g.crown!.votes);
  useEffect(() => {
    if (!told) return sfx.drumroll(1);
    sfx.fanfare();
    burst({ x: 0.3, y: 0.4, power: 1.2 });
  }, [told]);
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 gap-6" data-testid="golem-crown" data-told={told ? 1 : 0}>
      <Stage wall={i + 1 + g.cycle * 3} className="min-w-0 flex-[1.3]">
        {told ? (
          <Puppet beast={b} seed={2} room={0.74} className="absolute inset-0 h-full w-full" />
        ) : (
          <div className="font-display absolute inset-0 grid place-items-center text-[16rem] leading-none font-black text-[#14222b]">?</div>
        )}
        {told && (
          <motion.div initial={{ y: -200 }} animate={{ y: 0 }} transition={{ type: "spring", bounce: 0.45 }} className="absolute inset-x-0 top-3 text-center text-7xl">
            👑
          </motion.div>
        )}
      </Stage>
      <div className="flex min-w-0 flex-1 flex-col gap-[min(1rem,1.8vh)]">
        <h2 className={`font-display ${b.title.length > 34 ? "text-[min(2.25rem,4.2vh)]" : "text-[min(3rem,6vh)]"} leading-[1.08] font-black text-balance`}>{told ? b.title : "Рахуємо голоси"}</h2>
        {told && (
          <div className="flex flex-col gap-2">
            {g.crown!.authors.map((id, k) => (
              <div key={k} className="sticker-sm flex items-center gap-3 bg-sun px-3 py-1.5 text-ink">
                <Avatar avatar={byId.get(id)?.avatar ?? 0} size={40} />
                <span className="font-display min-w-0 flex-1 truncate text-2xl font-black">{byId.get(id)?.name}</span>
                <span className="text-lg font-bold">{GOLEM_PARTS[k].toLowerCase()}</span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-auto flex flex-col gap-[min(0.375rem,0.5vh)]">
          {told &&
            g.parade.map((x, k) => (
              <div key={x.id} className="flex items-center gap-3 text-lg leading-none font-bold">
                <span className="font-display w-6 text-right font-black">{k + 1}</span>
                <span className="relative h-[min(1.75rem,3.1vh)] min-w-0 flex-1 overflow-hidden rounded bg-night-2">
                  <motion.i initial={{ width: 0 }} animate={{ width: `${(g.crown!.votes[k] / max) * 100}%` }} className={`absolute inset-y-0 left-0 ${k === i ? "bg-sun" : "bg-grape"}`} />
                </span>
                <span className="font-display w-6 font-black">{g.crown!.votes[k]}</span>
              </div>
            ))}
        </div>
      </div>
    </motion.div>
  );
}
