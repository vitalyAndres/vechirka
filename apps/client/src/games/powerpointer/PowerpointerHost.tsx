import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PP_AWARD_POINTS, PP_SLIDES, type AlbAct, type PPPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { powerpointerLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip, DoneRow, RotatingHint } from "../common";
import type { HostGameProps } from "../types";
import { Graph, Meter, Slide } from "./Slide";

type ById = Map<string, PlayerView>;

export function PowerpointerHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<PPPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? powerpointerLine(g, byId) : null);
  if (!g) return null;
  const key = ["present"].includes(g.phase) ? `present-${g.talk}` : `${g.phase}-${g.talk}`;

  return (
    <div className="flex flex-1 flex-col gap-4">
      {["pick", "ready", "present", "comments", "review"].includes(g.phase) && (
        <div className="flex items-center gap-3">
          <Chip>
            Виступ {g.talk}/{g.totalTalks}
          </Chip>
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={key}
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -40, scale: 0.97 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "titles" && <Titles g={g} players={players} />}
          {g.phase === "pick" && <Pick g={g} byId={byId} />}
          {g.phase === "ready" && <Ready g={g} byId={byId} />}
          {g.phase === "present" && <Present g={g} byId={byId} />}
          {g.phase === "comments" && <Comments g={g} players={players} />}
          {g.phase === "review" && <Review g={g} byId={byId} />}
          {g.phase === "awardsWrite" && <AwardsWrite g={g} players={players} />}
          {g.phase === "awardsShow" && <AwardsShow g={g} byId={byId} />}
          {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Person({ p, label, size = 56 }: { p?: PlayerView; label: string; size?: number }) {
  if (!p) return null;
  return (
    <div className="flex items-center gap-3">
      <Avatar avatar={p.avatar} size={size} seed={p.joinedAt} />
      <div>
        <div className="text-sm font-black tracking-widest text-cream/60 uppercase">{label}</div>
        <div className="font-display text-3xl font-black">{p.name}</div>
      </div>
    </div>
  );
}

function Intro({ g }: { g: PPPublic }) {
  useEffect(() => once(`pp-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rules = [
    ["✍️", "Заповніть пропуски в заголовках доповідей", "var(--color-sun)", -3],
    ["🎤", "Кожен один раз — спікер на чужу тему. Слайди бачить уперше", "var(--color-pink)", 2],
    ["🧑‍💻", "І один раз — асистент: підкидає спікеру картинки й тексти", "var(--color-mint)", -1.5],
    ["👍", "Зал тисне «вгору» і «вниз». Усі «вгору» — шкала росте понад норму!", "var(--color-sky)", 2.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">📊</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-sun">Паверпоінтер</h1>
      </motion.div>
      <div className="grid max-w-6xl grid-cols-4 gap-6">
        {rules.map(([emoji, text, color, tilt], i) => (
          <motion.div
            key={i}
            initial={{ y: 80, opacity: 0, rotate: 0 }}
            animate={{ y: 0, opacity: 1, rotate: tilt }}
            transition={{ delay: 0.4 + i * 0.35, type: "spring", damping: 12 }}
            className="sticker relative p-5 text-xl font-bold text-ink"
            style={{ background: color }}
          >
            <div className="mb-3 text-6xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <div className="flex gap-4 text-2xl font-black">
        <span className="sticker-sm rotate-2 bg-cream px-4 py-2 text-ink">📝 Текст — читай уголос</span>
        <span className="sticker-sm -rotate-2 bg-buoy px-4 py-2 text-white">🖼️ Картинку — пояснюй</span>
        <span className="sticker-sm rotate-1 bg-grape px-4 py-2 text-cream">🏅 Наприкінці — нагороди</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

const TITLE_HINTS = [
  "Чим дивніше заголовок, тим веселіше виступ",
  "Свої заголовки ви не отримаєте — їх читатимуть інші",
  "Не встигнете — допише гра. Нудно",
];

function Titles({ g, players }: { g: PPPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-2xl font-bold text-cream/60">Готуємо доповіді ✍️</div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">Заповніть пропуски в заголовках</h2>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={120} sound />
      </div>
      <div className="sticker max-w-4xl -rotate-1 self-center bg-cream px-10 py-8 text-center text-ink">
        <div className="text-sm font-black tracking-[0.3em] text-ink/50 uppercase">Наприклад</div>
        <div className="font-display mt-2 text-5xl font-black">
          Як стати популярним в інтернеті? Потрібно лише <span className="rounded-lg bg-sun px-2">купити лебедя</span>!
        </div>
      </div>
      <RotatingHint lines={TITLE_HINTS} />
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Готові:" />
    </div>
  );
}

function Pick({ g, byId }: { g: PPPublic; byId: ById }) {
  useEffect(() => once(`pp-pick-${g.talk}`, sfx.whoosh), [g.talk]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <div className="font-display text-3xl font-black text-cream/60">
        Виступ {g.talk} з {g.totalTalks}
      </div>
      <div className="flex items-center gap-16">
        <motion.div initial={{ x: -200, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="sticker bg-pink px-8 py-6 text-ink">
          <Person p={byId.get(g.speaker!)} label="🎤 Спікер" size={90} />
        </motion.div>
        <motion.div initial={{ x: 200, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="sticker bg-mint px-8 py-6 text-ink">
          <Person p={byId.get(g.assistant!)} label="🧑‍💻 Асистент" size={90} />
        </motion.div>
      </div>
      <h2 className="font-display text-outline text-5xl font-black text-sun">Спікер обирає тему доповіді…</h2>
      <Timer timer={g.timer} serverNow={g.serverNow} size={100} sound />
    </div>
  );
}

function Ready({ g, byId }: { g: PPPublic; byId: ById }) {
  useEffect(() => once(`pp-ready-${g.talk}`, sfx.drumroll), [g.talk]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <div className="text-3xl font-bold text-cream/70">Тема доповіді:</div>
      <motion.h2
        initial={{ scale: 0.3, rotate: -6 }}
        animate={{ scale: 1, rotate: -1 }}
        transition={{ type: "spring", damping: 9 }}
        className="sticker max-w-5xl bg-cream px-10 py-8 font-display text-6xl font-black text-ink text-balance"
      >
        {g.title}
      </motion.h2>
      <div className="flex gap-12">
        <Person p={byId.get(g.speaker!)} label="🎤 Спікер" />
        <Person p={byId.get(g.assistant!)} label="🧑‍💻 Асистент" />
      </div>
      <p className="text-2xl font-bold text-cream/70">Глядачі, готуйте пальці: 👍 і 👎 — на телефонах</p>
    </div>
  );
}

/** Летючі 👍/👎 на кожне нове натискання */
function Reactions({ ups, downs }: { ups: number; downs: number }) {
  const prev = useRef({ ups, downs });
  const [flying, setFlying] = useState<{ id: number; up: boolean; x: number }[]>([]);
  const seq = useRef(0);
  useEffect(() => {
    const add: { id: number; up: boolean; x: number }[] = [];
    for (let i = 0; i < Math.min(5, ups - prev.current.ups); i++) add.push({ id: seq.current++, up: true, x: Math.random() * 80 + 10 });
    for (let i = 0; i < Math.min(5, downs - prev.current.downs); i++) add.push({ id: seq.current++, up: false, x: Math.random() * 80 + 10 });
    prev.current = { ups, downs };
    if (!add.length) return;
    setFlying((f) => [...f.slice(-30), ...add]);
    const ids = new Set(add.map((a) => a.id));
    const t = setTimeout(() => setFlying((f) => f.filter((x) => !ids.has(x.id))), 1600);
    return () => clearTimeout(t);
  }, [ups, downs]);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {flying.map((f) => (
        <motion.div
          key={f.id}
          initial={{ y: 0, opacity: 1, scale: 0.6 }}
          animate={{ y: f.up ? -260 : 160, opacity: 0, scale: 1.3 }}
          transition={{ duration: 1.5, ease: "easeOut" }}
          className="absolute bottom-10 text-6xl"
          style={{ left: `${f.x}%` }}
        >
          {f.up ? "👍" : "👎"}
        </motion.div>
      ))}
    </div>
  );
}

function Present({ g, byId }: { g: PPPublic; byId: ById }) {
  useEffect(() => once(`pp-boost-${g.talk}-${g.boost}-${g.ups}`, () => g.boost && sfx.fanfare()), [g.boost]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (g.slideIndex > 0) sfx.whoosh();
  }, [g.slideIndex]);
  return (
    <div className="flex flex-1 gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="relative mx-auto w-full" style={{ maxWidth: "calc((100vh - 470px) * 16 / 9)" }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={g.slideIndex}
              initial={{ rotateY: -70, opacity: 0 }}
              animate={{ rotateY: 0, opacity: 1 }}
              exit={{ rotateY: 70, opacity: 0 }}
              transition={{ duration: 0.35 }}
            >
              <CrookedByAlbatross>
                {g.slide && <Slide slide={g.slide} byName={g.slide.by && byId.get(g.slide.by)?.name} title={g.title} number={g.slideIndex + 1} total={PP_SLIDES.length} />}
              </CrookedByAlbatross>
            </motion.div>
          </AnimatePresence>
          <Reactions ups={g.ups} downs={g.downs} />
        </div>
        <div className="flex items-center justify-between gap-6">
          <Person p={byId.get(g.speaker!)} label="🎤 Спікер" />
          <div className="flex gap-2">
            {PP_SLIDES.map((_, i) => (
              <div key={i} className={`h-3 w-8 rounded-full border-2 border-ink ${i <= g.slideIndex ? "bg-sun" : "bg-night-3"}`} />
            ))}
          </div>
          <Person p={byId.get(g.assistant!)} label={g.nextReady ? "🧑‍💻 Асистент ✅" : "🧑‍💻 Асистент обирає…"} />
        </div>
        <div className="sticker-sm bg-night-2 px-4 py-2">
          <Graph history={g.history} height={90} />
        </div>
      </div>
      <div className="flex w-40 flex-col items-center gap-3 py-4">
        <Meter meter={g.meter} boost={g.boost} />
        <div className="flex gap-3 text-2xl font-black">
          <span>👍 {g.ups}</span>
          <span>👎 {g.downs}</span>
        </div>
        {g.boost && (
          <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 0.8 }} className="sticker-sm bg-pink px-2 text-center font-black text-ink">
            🔥 АЖІОТАЖ!
          </motion.div>
        )}
      </div>
    </div>
  );
}

function Comments({ g, players }: { g: PPPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-2xl font-bold text-cream/60">Оплески! 👏</div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">Глядачі пишуть відгуки</h2>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={110} sound />
      </div>
      <div className="sticker bg-night-2 p-6">
        <div className="mb-2 text-lg font-black text-cream/60">Реакція залу за весь виступ</div>
        <Graph history={g.history} height={220} />
      </div>
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Написали:" />
    </div>
  );
}

function Review({ g, byId }: { g: PPPublic; byId: ById }) {
  const r = g.result!;
  useEffect(
    () =>
      once(`pp-review-${g.talk}`, () => {
        sfx.fanfare();
        if (r.peak > 100) celebrate(1500);
      }),
    [g.talk], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const sp = byId.get(r.speaker);
  const as = byId.get(r.assistant);
  const colors = ["bg-sun", "bg-mint", "bg-sky", "bg-pink", "bg-tangerine", "bg-cream", "bg-lime"];
  return (
    <div className="flex flex-1 gap-6">
      <div className="flex w-[44%] flex-col gap-4">
        <div className="sticker bg-cream px-6 py-4 text-ink">
          <div className="text-sm font-black tracking-widest text-ink/50 uppercase">Доповідь</div>
          <div className="font-display text-3xl font-black text-balance">{r.title}</div>
        </div>
        <div className="sticker bg-night-2 p-4">
          <Graph history={g.history} height={140} />
        </div>
        <div className="grid grid-cols-2 gap-3 text-xl font-black">
          <div className="sticker-sm bg-night-2 px-3 py-2">
            👍 {r.ups} · 👎 {r.downs} → <span className="text-sun">+{r.pressScore}</span>
          </div>
          <div className="sticker-sm bg-night-2 px-3 py-2">
            📈 графік → <span className="text-sun">+{r.graphScore}</span>
          </div>
        </div>
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.4, type: "spring" }} onAnimationComplete={() => burst({ power: 0.4 })} className="flex flex-col gap-3">
          <div className="sticker flex items-center justify-between bg-pink px-5 py-3 text-ink">
            <Person p={sp} label="🎤 Спікер" />
            <span className="font-display text-4xl font-black">+{r.total.toLocaleString("uk")}</span>
          </div>
          <div className="sticker flex items-center justify-between bg-mint px-5 py-3 text-ink">
            <Person p={as} label="🧑‍💻 Асистент" />
            <span className="font-display text-4xl font-black">+{r.assistantPoints.toLocaleString("uk")}</span>
          </div>
        </motion.div>
      </div>
      <div className="flex flex-1 flex-col gap-3">
        <h2 className="font-display text-outline text-5xl font-black text-sun">Відгуки 💬</h2>
        {r.comments.length === 0 && <div className="text-2xl font-bold text-cream/60">Зал мовчить. Це теж відгук.</div>}
        {r.comments.map((c, i) => {
          const a = byId.get(c.by);
          return (
            <motion.div
              key={c.by}
              initial={{ x: 120, opacity: 0, rotate: 0 }}
              animate={{ x: 0, opacity: 1, rotate: i % 2 ? 1 : -1 }}
              transition={{ delay: 0.6 + i * 1.2 }}
              className={`sticker-sm flex items-center gap-3 px-4 py-3 text-ink ${colors[i % colors.length]}`}
            >
              {a && <Avatar avatar={a.avatar} size={40} seed={a.joinedAt} />}
              <div>
                <div className="text-sm font-black text-ink/60">{a?.name}</div>
                <div className="text-2xl font-bold">«{c.text}»</div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function AwardsWrite({ g, players }: { g: PPPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 8 }} className="text-[8rem]">
        🏅
      </motion.div>
      <h2 className="font-display text-outline text-7xl font-black text-sun">Час нагород!</h2>
      <p className="max-w-3xl text-3xl font-bold">Вигадайте назву нагороди й вручіть її комусь із гравців. Кожна нагорода — +{PP_AWARD_POINTS} балів</p>
      <Timer timer={g.timer} serverNow={g.serverNow} size={110} sound />
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Вручили:" />
    </div>
  );
}

function AwardsShow({ g, byId }: { g: PPPublic; byId: ById }) {
  const each = g.timer ? (g.timer.duration - 3000 / Math.max(1, g.awards.length)) / Math.max(1, g.awards.length) / 1000 : 3;
  return (
    <div className="flex flex-1 flex-col items-center gap-6">
      <h2 className="font-display text-outline text-6xl font-black text-sun">Церемонія нагородження 🏅</h2>
      <div className="grid w-full max-w-6xl grid-cols-2 gap-5">
        {g.awards.map((a, i) => {
          const to = byId.get(a.playerId);
          return (
            <motion.div
              key={a.id}
              initial={{ scale: 0, rotate: -15 }}
              animate={{ scale: 1, rotate: i % 2 ? 1.5 : -1.5 }}
              transition={{ delay: i * Math.max(0.8, each), type: "spring", damping: 10 }}
              onAnimationStart={() => setTimeout(() => sfx.ding(), i * Math.max(0.8, each) * 1000)}
              className="sticker flex items-center gap-4 bg-cream px-5 py-4 text-ink"
            >
              <span className="text-6xl">🏅</span>
              <div className="min-w-0 flex-1 text-left">
                <div className="font-display text-3xl leading-tight font-black text-balance">«{a.title}»</div>
                <div className="text-lg font-bold text-ink/60">{a.text}</div>
              </div>
              {to && (
                <div className="flex flex-col items-center">
                  <Avatar avatar={to.avatar} size={56} seed={to.joinedAt} />
                  <div className="font-black">{to.name}</div>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/** Западліст дзьобнув слайд — він перекошується й так висить до наступного (ключ слайда скидає стан) */
function CrookedByAlbatross({ children }: { children: ReactNode }) {
  const [tilt, setTilt] = useState(0);
  useEffect(() => {
    const onAlb = (e: Event) => {
      if ((e as CustomEvent<AlbAct>).detail.el === "pp-slide") setTilt(Math.random() < 0.5 ? -8 : 7);
    };
    window.addEventListener("vk-alb", onAlb);
    return () => window.removeEventListener("vk-alb", onAlb);
  }, []);
  return (
    <motion.div data-alb="pp-slide" animate={{ rotate: tilt, y: tilt ? 18 : 0 }} transition={{ type: "spring", stiffness: 260, damping: 7 }} style={{ transformOrigin: tilt < 0 ? "15% 0%" : "85% 0%" }}>
      {children}
    </motion.div>
  );
}
