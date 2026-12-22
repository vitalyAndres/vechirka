import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { AVATARS, WHERE_TWISTS, whereDistance, whereRevealPlan, type LatLon, type WhereBox, type WherePublic, type WhereTask } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { serverUrl } from "../../lib/colyseus";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, DoneRow, FitColumn, Scores } from "../common";
import { whereLine } from "../narration";
import type { HostGameProps } from "../types";
import { AtlasMap } from "./AtlasMap";
import { useTruth } from "./useTruth";
import { INKS, arc, boxOf, drawFlag, drawPin, drawRoute, fitBox, type Cam, type View } from "./atlas";

export function WhereHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<WherePublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  const truth = useTruth(g);
  useNarration(g ? whereLine(g, byId, truth) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "scores") return <Scores gained={g.gained} players={players} title={`Рахунок після ${g.round} з ${g.total}`} />;
  return (
    <FitColumn>
      {g.phase === "intro" && <Intro g={g} />}
      {g.phase === "collect" && <Collect g={g} players={players} />}
      {g.phase === "twist" && g.twist && <Twist g={g} />}
      {g.phase === "guess" && <Guess g={g} players={players} byId={byId} />}
      {g.phase === "reveal" && g.reveal && <Reveal key={g.round} g={g} byId={byId} truth={truth} />}
    </FitColumn>
  );
}

function useHostSounds(g: WherePublic | null) {
  const prev = useRef("");
  const hint = useRef<string | null>(null);
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}`;
    if (key !== prev.current) {
      prev.current = key;
      if (g.phase === "twist") sfx.surprise();
      if (g.phase === "guess") sfx.whoosh();
    }
    if (g.hint && !hint.current) sfx.ding();
    hint.current = g.hint;
  }, [g]);
}

// ---------- Вступ і збирання фото ----------

const sampleBox: Record<WherePublic["map"], WhereBox> = { world: [-170, -56, 190, 74], ukraine: [21.6, 44.2, 40.6, 52.6], city: [21.6, 44.2, 40.6, 52.6] };

function Intro({ g }: { g: WherePublic }) {
  const lines =
    g.mode === "city"
      ? ["Кожен додає фото знайомих місць і показує на мапі, де це", "Решта вгадує. Автор фото отримує бали, якщо впізнали не всі"]
      : ["На екрані — фото, листівка або обрис. На телефоні — німа мапа", "Став мітку. Найближча забирає найбільше"];
  return (
    <motion.div {...phaseIn} className="sticker relative min-h-0 flex-1 overflow-hidden !rounded-2xl" data-testid="where-intro">
      <AtlasMap map={g.map === "world" ? "world" : "ukraine"} box={sampleBox[g.map]} className="h-full w-full" paint={introPaint} />
      <div className="absolute inset-0 grid place-items-center p-6">
        <div className="sticker max-w-3xl bg-cream px-10 py-7 text-center text-ink">
          <h1 className="font-display text-7xl leading-none font-black">Де це?</h1>
          {lines.map((l) => (
            <p key={l} className="mt-3 text-2xl leading-snug font-bold text-balance">
              {l}
            </p>
          ))}
          <p className="mt-4 text-lg font-bold opacity-70">Мітка до підказки — бонус. Ва-банк подвоює бали, але лише раз за гру</p>
          <div className="mt-5">
            <TimerBar timer={g.timer} serverNow={g.serverNow} />
          </div>
        </div>
      </div>
    </motion.div>
  );
}

const TRIP: LatLon[] = [
  [50.4, 30.5],
  [48.6, 22.5],
  [30.3, 35.4],
  [-20.2, 44.4],
  [-25.3, 131],
  [35, 135.7],
  [64, -150],
  [-13.1, -72.5],
];
function introPaint(ctx: CanvasRenderingContext2D, v: View) {
  const pts = TRIP.slice(1).flatMap((p, i) => arc(TRIP[i], p, 24));
  drawRoute(ctx, v, pts, "#e5484d", 3, [2, 12]);
  TRIP.forEach((p, i) => {
    const [x, y] = v.project(p);
    drawPin(ctx, x, y, 15, AVATARS[i].color, AVATARS[i].emoji);
  });
}

function Collect({ g, players }: { g: WherePublic; players: PlayerView[] }) {
  const n = Object.values(g.photos).reduce((a, b) => a + b, 0);
  const need = Math.max(0, 3 - n - g.stock);
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col gap-5" data-testid="where-collect">
      <div className="flex items-start gap-6">
        <div className="flex-1">
          <h2 className="font-display text-5xl leading-tight font-black">Фото — з ваших телефонів</h2>
          <p className="mt-2 max-w-[44ch] text-2xl leading-snug font-bold text-cream/75">Вулиця, під'їзд, улюблена кав'ярня, та сама лавка. Додайте фото й покажіть на мапі, де це.</p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={96} sound />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-4 content-center gap-4">
        {players.map((p) => {
          const c = g.photos[p.id] ?? 0;
          return (
            <div key={p.id} className="sticker flex items-center gap-3 bg-night-2 p-3">
              <Avatar avatar={p.avatar} size={56} offline={!p.connected} />
              <div className="min-w-0 flex-1">
                <div className="font-display truncate text-xl font-black">{p.name}</div>
                <div className="text-lg font-bold text-cream/70">{p.bot ? "без фото" : g.ready.includes(p.id) ? `готово, фото: ${c}` : c ? `фото: ${c}` : "шукає фото…"}</div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-center text-2xl font-black" data-testid="where-stock">
        {need ? `Ще треба фото: ${need}. Інакше їдемо Україною` : `У грі фото: ${n + g.stock}. Можна додавати ще`}
        {g.stock > 0 && <span className="text-cream/60"> · з адмінки: {g.stock}</span>}
      </p>
    </motion.div>
  );
}

function Twist({ g }: { g: WherePublic }) {
  const t = WHERE_TWISTS[g.twist!];
  return (
    <motion.div {...phaseIn} className="flex flex-1 flex-col items-center justify-center gap-5 text-center" data-testid="where-twist">
      <div className="text-[7.5rem] leading-none">{t.emoji}</div>
      <h2 className="font-display text-7xl font-black">{t.title}</h2>
      <p className="max-w-[36ch] text-3xl leading-snug font-bold text-cream/85">{t.text}</p>
      {g.wind && <Wind g={g} big />}
    </motion.div>
  );
}

/** Стрілка вітру: північ угорі, як на мапі */
function Wind({ g, big }: { g: WherePublic; big?: boolean }) {
  const w = g.wind!;
  return (
    <div className={`sticker-sm flex items-center gap-3 bg-[#bfe0f2] text-[#14222b] ${big ? "px-6 py-3 text-4xl" : "px-4 py-2 text-2xl"}`} data-testid="where-wind">
      <svg viewBox="-50 -50 100 100" className={big ? "h-20 w-20" : "h-12 w-12"} style={{ transform: `rotate(${w.deg}deg)` }} aria-hidden>
        <path d="M0-44L26-6H10V42H-10V-6H-26Z" fill="#fff" stroke="#14222b" strokeWidth={6} strokeLinejoin="round" />
      </svg>
      <span className="font-display leading-tight font-black">
        {w.word}, {whereDistance(w.km)}
      </span>
    </div>
  );
}

// ---------- Питання ----------

function Guess({ g, players, byId }: { g: WherePublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const t = g.twist && WHERE_TWISTS[g.twist];
  const author = g.author ? byId.get(g.author) : null;
  const playing = players.filter((p) => p.id !== g.author);
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col gap-3" data-testid="where-guess">
      <div className="flex min-h-0 flex-1 gap-5">
        <div className="relative min-w-0 flex-1">{g.task && <Task task={g.task} g={g} />}</div>
        <div className="flex w-[19rem] shrink-0 flex-col items-start gap-3">
          <div className="flex w-full items-start justify-between">
            <Chip>
              {g.round} з {g.total}
            </Chip>
            <Timer timer={g.timer} serverNow={g.serverNow} size={104} sound />
          </div>
          <h2 className="font-display text-5xl leading-none font-black">{g.task?.kind === "shape" ? (g.map === "ukraine" ? "Що за область?" : "Що за країна?") : "Де це?"}</h2>
          {author && (
            <span className="sticker-sm flex items-center gap-2 bg-night-2 py-1 pr-3 pl-1 text-lg font-bold">
              <Avatar avatar={author.avatar} size={34} /> фото: {author.name}
            </span>
          )}
          {t && (
            <div className="sticker-sm w-full bg-grape px-3 py-2 text-cream">
              <div className="font-display text-xl font-black">
                {t.emoji} {t.title}
              </div>
              {g.twist !== "wind" && g.twist !== "guide" && <div className="mt-1 text-base leading-snug font-bold">{t.text}</div>}
            </div>
          )}
          {g.wind && <Wind g={g} />}
          {g.twist === "guide" && (
            <div className="sticker-sm min-h-0 w-full flex-1 overflow-hidden !rounded-xl" data-testid="where-guide-map">
              <AtlasMap
                map={g.map}
                box={g.box}
                className="h-full w-full"
                paint={(ctx, v) => {
                  if (!g.flag) return;
                  const [x, y] = v.project(g.flag);
                  drawFlag(ctx, x, y, 12, "#e2559b", "?");
                }}
              />
            </div>
          )}
          <div className="mt-auto w-full">
            {g.hint ? (
              <motion.div {...phaseIn} className="sticker-sm w-full bg-sun px-4 py-3 text-ink" data-testid="where-hint">
                <div className="text-base font-bold opacity-70">Підказка</div>
                <div className="font-display text-2xl leading-tight font-black">{g.hint}</div>
              </motion.div>
            ) : (
              g.twist !== "guide" && <p className="text-lg leading-snug font-bold text-cream/60">Підказка — на половині часу. Влучна мітка до неї — ще +100</p>
            )}
          </div>
        </div>
      </div>
      <DoneRow done={g.done} players={playing} label="Мітки:" />
    </motion.div>
  );
}

function Task({ task, g }: { task: WhereTask; g: WherePublic }) {
  if (task.kind === "photo") return <Photo src={serverUrl() + task.src} peep={g.twist === "peep"} />;
  if (task.kind === "note")
    return (
      <div className="grid h-full place-items-center [container-type:size]">
        <div className="sticker relative flex aspect-[3/2] w-[min(97cqw,144cqh,52rem)] -rotate-1 bg-[#fbf4e2] p-7 text-[#1d2b33]" data-testid="where-note">
          <div className="flex flex-[1.7] flex-col justify-center pr-8">
            <p className={`font-display leading-snug font-bold text-balance ${task.text.length > 105 ? "text-[min(1.9rem,6cqh)]" : "text-[min(2.3rem,7.4cqh)]"}`}>{task.text}</p>
          </div>
          <div className="flex flex-1 flex-col justify-between border-l-[3px] border-[#c9b98f] pl-8">
            <Stamp n={g.round} />
            <div className="flex flex-col gap-[5cqh] pb-1">
              <span className="border-b-[3px] border-[#c9b98f] text-xl font-bold">Кому: вам</span>
              <span className="border-b-[3px] border-[#c9b98f] text-xl font-bold">Звідки: ?</span>
              <span className="border-b-[3px] border-[#c9b98f]">&nbsp;</span>
            </div>
          </div>
        </div>
      </div>
    );
  return (
    <div className="sticker grid h-full place-items-center overflow-hidden !rounded-2xl p-8" style={{ background: INKS.sea }} data-testid="where-shape">
      <svg viewBox={`-14 -14 ${Math.min(1, task.aspect) * 1000 + 28} ${Math.min(1, 1 / task.aspect) * 1000 + 28}`} className="h-full max-h-full w-full">
        <path d={task.rings.map((r) => `M${r.map((v, i) => `${i && i % 2 === 0 ? "L" : ""}${v}`).join(" ")}Z`).join("")} fill="#f4e7c3" stroke="#1d2b33" strokeWidth={9} strokeLinejoin="round" fillRule="evenodd" />
      </svg>
    </div>
  );
}

const Stamp = ({ n }: { n: number }) => (
  <svg viewBox="0 0 120 140" className="w-[min(8rem,24cqh)] rotate-3 self-end" aria-hidden>
    <path d="M6 6H114V134H6Z" fill="#fff" stroke="#1d2b33" strokeWidth={5} strokeDasharray="9 6" />
    <rect x="17" y="17" width="86" height="106" fill={["#e5484d", "#2f7fa8", "#3c9a63", "#e0922f"][n % 4]} />
    <path d="M60 104C40 78 34 70 34 57a26 26 0 0 1 52 0c0 13-6 21-26 47Z" fill="#fff" />
    <circle cx="60" cy="57" r="10" fill="#1d2b33" />
  </svg>
);

/** Фото цілком; порожнє місце довкола — те саме фото, розмите */
function Photo({ src, peep }: { src: string; peep: boolean }) {
  const [ratio, setRatio] = useState(1.5);
  const hole = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!peep) return;
    const t0 = performance.now();
    let id = 0;
    const step = (now: number) => {
      const t = (now - t0) / 1000;
      // Дірка блукає по фото й поволі більшає
      const x = 50 + 33 * Math.sin(t * 0.55 + 1);
      const y = 50 + 30 * Math.sin(t * 0.83);
      const r = 11 + Math.min(16, t * 0.45);
      if (hole.current) hole.current.style.clipPath = `circle(${r}% at ${x}% ${y}%)`;
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [peep]);
  return (
    <div className="grid h-full place-items-center [container-type:size]">
      <div
        className={`sticker relative overflow-hidden !rounded-xl ${peep ? "bg-ink" : "bg-white"}`}
        style={{ aspectRatio: String(ratio), width: `min(100cqw, ${100 * ratio}cqh)` }}
        data-testid="where-photo"
      >
        <div ref={hole} className="absolute inset-0" style={peep ? { clipPath: "circle(11% at 50% 50%)" } : undefined}>
          <img src={src} alt="" className="h-full w-full object-cover" onLoad={(e) => setRatio(Math.max(0.5, Math.min(6, e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)))} />
        </div>
      </div>
    </div>
  );
}

// ---------- Розкриття ----------

const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
const bounce = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.7 ? (c / 0.7) ** 2 : 1 - Math.sin(((c - 0.7) / 0.3) * Math.PI) * 0.12;
};
const lerpCam = (a: Cam, b: Cam, t: number): Cam => {
  let dx = b.x - a.x;
  dx -= Math.round(dx);
  const k = a.k * (b.k / a.k) ** t;
  // Центр їде в лад із наближенням: усе, що видно на початку й наприкінці, не випадає з кадру посередині
  const m = Math.abs(b.k / a.k - 1) < 0.02 ? t : (1 / k - 1 / a.k) / (1 / b.k - 1 / a.k);
  return { x: a.x + dx * m, y: a.y + (b.y - a.y) * m, k };
};

function Reveal({ g, byId, truth }: { g: WherePublic; byId: Map<string, PlayerView>; truth: boolean }) {
  const r = g.reveal!;
  const plan = whereRevealPlan(r.marks.length);
  // Таймер фази вже враховує швидкість гри; годинник розкриття рахуємо від нього, а не від показу
  const rate = g.timer ? plan.total / g.timer.duration : 1;
  const start = useRef(performance.now() - (g.timer ? Math.max(0, g.timer.duration - (g.timer.endsAt - g.serverNow)) : 0));
  const clock = (now: number) => (now - start.current) * rate;
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const ts: number[] = [];
    const at = (ms: number, fn: () => void) => ts.push(window.setTimeout(fn, Math.max(0, ms - clock(performance.now())) / rate));
    r.marks.forEach((_, i) =>
      at(plan.pin(i) + 260, () => {
        setShown((n) => Math.max(n, r.marks.length - i));
        sfx.thud(0.35);
      }),
    );
    at(plan.truth - 650, () => sfx.drumroll(0.6));
    at(plan.truth, () => {
      sfx.gong();
      if (r.marks[0]?.bull) burst({ x: 0.36, y: 0.5, power: 1 });
    });
    return () => ts.forEach(clearTimeout);
  }, []);

  const face = (id: string) => AVATARS[byId.get(id)?.avatar ?? 0] ?? AVATARS[0];
  const span = g.map === "world" ? 16 : g.map === "ukraine" ? 2.4 : Math.max(0.01, (g.box[2] - g.box[0]) * 0.16);
  const everyone = boxOf([r.at, ...r.marks.map((m) => m.at)], span);
  const close = boxOf([r.at, ...(r.marks[0] ? [r.marks[0].at] : [])], span * 0.7);
  const camera = (now: number, v: View): Cam => {
    const t = clock(now);
    const all = fitBox(g.box, v.w, v.h);
    if (g.map === "world") all.k = Math.max(all.k, v.w);
    const pad = Math.min(v.w, v.h) * 0.17;
    const wide = fitBox(everyone, v.w, v.h, pad);
    const tight = fitBox(close, v.w, v.h, pad * 1.6);
    if (g.map === "world") {
      // Не показуємо порожнечу над полюсами
      wide.k = Math.max(wide.k, v.h);
      const hh = v.h / 2 / wide.k;
      wide.y = Math.max(hh, Math.min(1 - hh, wide.y));
    }
    const a = lerpCam(all, wide, ease((t - plan.truth - 200) / 1500));
    return lerpCam(a, tight, ease((t - plan.truth - 5200) / 1600));
  };
  const paint = (ctx: CanvasRenderingContext2D, v: View, now: number) => {
    const t = clock(now);
    const R = Math.max(17, v.h * 0.034);
    const line = ease((t - plan.truth - 700) / 1100);
    for (const m of r.marks) {
      if (m.from && t > plan.pin(0) - 100) drawRoute(ctx, v, arc(m.from, m.at, 16), "#bfe3ff", 3, [2, 9]);
      if (line > 0 && m.km > 0) {
        const pts = arc(m.at, r.at);
        drawRoute(ctx, v, pts.slice(0, Math.max(2, Math.ceil(pts.length * line))), face(m.id).color, 4, [10, 9]);
      }
    }
    if (r.guide?.at) {
      const [x, y] = v.project(r.guide.at);
      drawFlag(ctx, x, y, R * 0.7, "#e2559b", "?");
    }
    [...r.marks].reverse().forEach((m, j) => {
      const i = r.marks.length - 1 - j;
      const drop = (t - plan.pin(i)) / 420;
      if (drop <= 0) return;
      const [x, y] = v.project(m.at);
      const f = face(m.id);
      drawPin(ctx, x, y - (1 - bounce(drop)) * v.h * 0.6, R, f.color, f.emoji);
    });
    const land = (t - plan.truth + 250) / 380;
    if (land > 0) {
      const [x, y] = v.project(r.at);
      drawFlag(ctx, x, y - (1 - bounce(land)) * v.h * 0.6, R * 0.95, "#2f9e6b", "!");
    }
    return t < plan.truth + 7200;
  };

  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 gap-5" data-testid="where-reveal" data-truth={truth ? 1 : 0}>
      <div className="sticker relative min-w-0 flex-1 overflow-hidden !rounded-2xl">
        <AtlasMap map={g.map} box={g.box} className="h-full w-full" camera={camera} paint={paint} glow={truth ? r.area : null} />
      </div>
      <div className="flex w-[25rem] shrink-0 flex-col gap-3">
        {truth ? (
          <motion.div {...phaseIn} className="sticker overflow-hidden bg-cream text-ink" data-testid="where-answer">
            {g.task?.kind === "photo" && lines(r) < 6 && <img src={serverUrl() + g.task.src} alt="" className="h-[min(8rem,14vh)] w-full border-b-4 border-ink object-cover" />}
            <div className="px-4 py-3">
              <div className="font-display text-2xl leading-tight font-black text-balance">{r.name}</div>
              {r.place && <div className="mt-0.5 text-lg leading-tight font-bold">{r.place}</div>}
              {r.fact && <p className="mt-1.5 text-base leading-snug font-bold">{r.fact}</p>}
              {r.credit && <p className="mt-1.5 truncate text-xs font-bold opacity-60">{r.credit}</p>}
            </div>
          </motion.div>
        ) : (
          <div className="sticker bg-night-2 px-4 py-3">
            <div className="font-display text-2xl font-black">Падають мітки</div>
            <p className="text-base font-bold text-cream/70">{g.wind ? `Буревій зніс усіх ${g.wind.word}` : "Від найдальшої до найближчої"}</p>
          </div>
        )}
        <Board g={g} byId={byId} shown={shown} truth={truth} />
      </div>
    </motion.div>
  );
}

function Row({ p, children, points, top, tight }: { p: PlayerView | undefined; children: ReactNode; points: number | null; top?: boolean; tight?: boolean }) {
  return (
    <div className={`sticker-sm flex items-center gap-2.5 pr-3 pl-1.5 ${tight ? "py-px" : "py-1"} ${top ? "bg-sun text-ink" : "bg-night-2"}`}>
      <Avatar avatar={p?.avatar ?? 0} size={tight ? 28 : 36} />
      <div className={`min-w-0 flex-1 ${tight ? "leading-[1.1]" : "leading-tight"}`}>
        <div className={`font-display truncate font-black ${tight ? "text-sm" : "text-base"}`}>{p?.name}</div>
        <div className="truncate text-sm font-bold opacity-80">{children}</div>
      </div>
      {points !== null && (
        <span className="font-display text-xl font-black">
          {points > 0 ? "+" : ""}
          {points.toLocaleString("uk")}
        </span>
      )}
    </div>
  );
}

/** Скільки рядків у таблиці раунду: від цього залежить, чи стискати її */
const lines = (r: NonNullable<WherePublic["reveal"]>) => r.marks.length + (r.guide ? 1 : 0) + (r.author ? 1 : 0) + (r.absent.length ? 1 : 0);

function Board({ g, byId, shown, truth }: { g: WherePublic; byId: Map<string, PlayerView>; shown: number; truth: boolean }) {
  const r = g.reveal!;
  // До відповіді кілометрів не видно — лише куди кого занесло
  const tight = lines(r) > 5;
  const rows = truth ? r.marks : r.marks.slice(r.marks.length - shown);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden" data-testid="where-board">
      {rows.map((m, i) => (
        <Row key={m.id} p={byId.get(m.id)} points={truth ? m.points : null} top={truth && i === 0} tight={tight}>
          {truth
            ? [
                m.km === 0 ? "просто в ціль" : whereDistance(m.km),
                m.dare === "win" && "ва-банк ×2",
                m.dare === "lose" && "ва-банк згорів",
                m.bull && m.km > 0 && "яблучко",
                m.early && "без підказки",
              ]
                .filter(Boolean)
                .join(" · ")
            : m.over || "десь у місті"}
        </Row>
      ))}
      {truth && r.guide && (
        <Row p={byId.get(r.guide.id)} points={r.guide.points} tight={tight}>
          🧳 гід · {r.guide.fooled.length ? `заблукало: ${r.guide.fooled.length}` : r.guide.points ? "показує чесно" : r.guide.at ? "ніхто не повірив" : "мовчить"}
        </Row>
      )}
      {truth && r.author && (
        <Row p={byId.get(r.author.id)} points={r.author.points} tight={tight}>
          📸 {r.author.points ? "автор фото" : "фото, якого не впізнав ніхто"}
        </Row>
      )}
      {truth && r.absent.length > 0 && <p className="px-1 text-sm font-bold text-cream/60">Без мітки: {r.absent.map((id) => byId.get(id)?.name).join(", ")}</p>}
    </div>
  );
}
