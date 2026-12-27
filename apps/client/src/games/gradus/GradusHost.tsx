import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "framer-motion";
import { AVATARS, GM_CHIPS, GM_HIT, GM_MISS, GM_POINTS, gmColor, gmLabel, type GmGuess, type GmPublic, type GmScale } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { Odometer } from "../../components/Odometer";
import { Timer } from "../../components/Timer";
import { burst } from "../../lib/confetti";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import { useElapsed, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import { gradusLine } from "../narration";
import { Drawing } from "../telephone/Drawing";
import type { HostGameProps } from "../types";
import { Burst, ends, Flask, IconEye, IconMix, IconNose, IconPencil, question, taskLine, Wave } from "./parts";
import { gmY, pourAt, Vessel } from "./Vessel";
import "../../stages.css";
import "./gradus.css";

type Names = Map<string, PlayerView>;
const VIEW = { w: 1180, h: 600 };

export function GradusHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<GmPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? gradusLine(g, byId) : null);
  useSounds(g);
  useStage(g && g.phase !== "final" ? "gradus" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return <Stage g={g} byId={byId} players={players} paused={!!state.paused} />;
}

/** Одна колба на всю гру: екрани змінюються поверх, а рідина просто переливається з рівня на рівень */
function Stage({ g, byId, players, paused }: { g: GmPublic; byId: Names; players: PlayerView[]; paused: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(0);
  const elapsed = useElapsed(g, paused);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setU(Math.min(el.clientWidth / VIEW.w, el.clientHeight / VIEW.h));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const now = useRef({ g, elapsed });
  now.current = { g, elapsed };
  const shown = useRef(4);
  const level = useRef(() => {
    const { g, elapsed } = now.current;
    const k = Math.min(1, Math.max(0, elapsed() / (g.timer?.duration || 1)));
    if (g.phase === "pour" && g.target !== null) return (shown.current = pourAt((k - 0.2) / 0.68, g.target, g.work!.index + g.round * 3));
    const goal = g.phase === "result" ? (g.target ?? 0) : g.phase === "intro" ? 8 + k * 30 : g.phase === "roundIntro" ? 62 : g.phase === "make" ? 13 : g.phase === "scores" ? 7 : 2;
    // Між екранами рідина не стрибає, а стікає
    shown.current += (goal - shown.current) * (g.phase === "guess" ? 0.09 : 0.05);
    return shown.current;
  }).current;
  const other = useRef(() => {
    const { g } = now.current;
    const at = shown.current;
    const t = g.target;
    if (t === null) return g.phase === "roundIntro" ? 62 + (62 - at) * 0.6 : 98;
    return Math.max(t, 100 - (100 - t) * Math.min(1, Math.max(0, (at - 2) / Math.max(1, t - 2))));
  }).current;

  return (
    <div className="gm tv-stage" data-testid="gradus" data-phase={g.phase}>
      <div className="tv-pad">
        <Vessel pad level={level} other={g.info?.mix && g.phase !== "scores" && g.phase !== "make" ? other : undefined} scale={Math.max(0.6, u)} />
      </div>
      <div ref={box} className="tv-stage-top overflow-hidden" style={{ fontSize: 16 * u }}>
      {u > 0 && (
        <motion.div key={g.phase === "pour" || g.phase === "result" ? "guess" : g.phase} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
          {g.phase === "intro" && <Intro g={g} elapsed={elapsed} />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "make" && <Lab g={g} players={players} u={u} />}
          {(g.phase === "guess" || g.phase === "pour" || g.phase === "result") && g.work && <Show key={`${g.round}-${g.work.index}`} g={g} byId={byId} players={players} u={u} elapsed={elapsed} />}
          {g.phase === "scores" && <Tubes g={g} players={players} byId={byId} u={u} />}
        </motion.div>
      )}
      </div>
    </div>
  );
}

// ---------- Вступ ----------

const STEPS: { icon: () => ReactNode; title: string; text: string }[] = [
  { icon: IconPencil, title: "Таємний градус", text: "На телефоні завдання й число, яке бачиш лише ти. Малюй або пиши рівно на нього" },
  { icon: IconEye, title: "Вгадайте", text: "Роботу бачать усі. Решта ставить позначку: на скільки цілився автор?" },
  { icon: IconNose, title: "Ставка на чуйку", text: `Влучання +${GM_POINTS.sure}, промах −${GM_POINTS.fine}. Таких ставок у кожного ${GM_CHIPS} на всю гру` },
  { icon: IconMix, title: "Фінал: гібрид", text: "Дві речі в одній роботі, бали подвійні" },
];

function Intro({ g, elapsed }: { g: GmPublic; elapsed: () => number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 200);
    return () => clearInterval(id);
  }, []);
  const k = elapsed() / (g.timer?.duration || 1);
  return (
    <div className="flex h-full items-center gap-[3em] px-[3em]">
      <h2 className="gm-d w-[37%] text-[4.7em] leading-[1.05]" style={{ color: "#de432f" }}>
        <Wave className="block">Градус</Wave>
        <Wave className="block text-[0.8em] text-[var(--gi)]">маразму</Wave>
      </h2>
      <div className="flex flex-1 flex-col gap-[0.8em]">
        {STEPS.map((s, i) => (
          <motion.div key={s.title} className="gm-box flex items-center gap-[1em] px-[1em] py-[0.7em]" initial={false} animate={k > 0.06 + i * 0.17 ? { opacity: 1, x: 0 } : { opacity: 0, x: 40 }}>
            <span className="h-[3.6em] w-[3.6em] shrink-0">{s.icon()}</span>
            <span>
              <b className="gm-d block text-[1.35em] leading-tight">{s.title}</b>
              <span className="block text-[1.2em] leading-snug">{s.text}</span>
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function RoundIntro({ g }: { g: GmPublic }) {
  const info = g.info!;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[0.8em] text-center">
      <span className="gm-pill gm-d px-[1em] py-[0.25em] text-[1.6em]">{info.mult > 1 ? "Фінальний раунд" : `Раунд ${g.round} з ${g.rounds}`}</span>
      <div className="gm-d gm-poster text-[8.5em] leading-[1.1]">
        <Wave>{info.title}</Wave>
      </div>
      <p className="gm-box max-w-[33em] px-[1em] py-[0.5em] text-[1.6em] leading-snug">{info.text}</p>
      {info.mult > 1 && (
        <Burst size="10em" color="#f0cd52" style={{ left: "84%", top: "24%" }}>
          <span className="gm-d text-[3.2em]">×{info.mult}</span>
        </Burst>
      )}
    </div>
  );
}

// ---------- Лабораторія: усі працюють ----------

const TIPS = {
  draw: ["Без цифр і букв: малюнок має говорити сам", "Сусідові в телефон не дивимось. Там градус", "Середній градус малювати найважче"],
  text: ["Думайте не «що смішно», а «наскільки»", "Цифри заборонено, натяки ні", "Сто відсотків — це справді до кипіння"],
};

function Lab({ g, players, u }: { g: GmPublic; players: PlayerView[]; u: number }) {
  const info = g.info!;
  const [tip, setTip] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTip((x) => x + 1), 7000);
    return () => clearInterval(id);
  }, []);
  const tips = TIPS[info.medium];
  const w = Math.min(10.5, 66 / players.length);
  return (
    <div className="flex h-full flex-col px-[2.5em] pt-[1.6em]">
      <div className="flex items-start justify-between gap-[2em]">
        <div>
          <h2 className="gm-d text-[3em] leading-[1.1]">
            <Wave>{info.medium === "draw" ? "Усі малюють" : "Усі пишуть"}</Wave>
          </h2>
          <p className="mt-[0.3em] text-[1.5em] leading-snug">{info.mix ? "Дві речі, одна робота, точна пропорція" : "У кожного своє завдання і свій таємний градус"}</p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={104 * u} sound />
      </div>
      <div className="mt-auto flex items-end justify-center gap-[1em]">
        {players.map((p) => {
          const done = g.done.includes(p.id);
          return (
            <div key={p.id} className="flex flex-col items-center" style={{ width: `${w}em` }}>
              <div className="gm-flask relative w-full" data-done={done}>
                <Flask color={AVATARS[p.avatar]?.color ?? "#2b9c90"} done={done} off={!p.connected} />
                <div className="absolute inset-x-0 bottom-[9%] flex justify-center">
                  <Avatar avatar={p.avatar} size={w * 16 * u * 0.4} offline={!p.connected} seed={p.joinedAt} />
                </div>
              </div>
              <span className="gm-pill mt-[0.4em] max-w-full px-[0.7em] text-[1.1em]">
                <span className="truncate">{p.name}</span>
              </span>
            </div>
          );
        })}
      </div>
      <p className="gm-pill mx-auto mt-[1em] mb-[1.1em] px-[1.1em] py-[0.25em] text-[1.35em]">{tips[tip % tips.length]}</p>
    </div>
  );
}

// ---------- Робота на екрані ----------

function Show({ g, byId, players, u, elapsed }: { g: GmPublic; byId: Names; players: PlayerView[]; u: number; elapsed: () => number }) {
  const w = g.work!;
  const info = g.info!;
  const author = byId.get(w.author);
  const [settled, setSettled] = useState(g.phase === "result");
  useEffect(() => {
    if (g.phase === "result") setSettled(true);
  }, [g.phase]);
  const len = w.text?.length ?? 0;
  const e = ends(w.task, settled ? g.target : null);
  const guessers = players.filter((p) => p.id !== w.author);
  const pinned = (near: (at: number) => boolean) => g.phase !== "guess" && g.guesses.some((q) => near(q.at));
  return (
    <>
      <Ticks scale={info.scale} />
      <div className="absolute top-[1.1em] bottom-[1.1em] left-[1.8em] flex w-[38em] flex-col">
        <div className="gm-box flex items-center gap-[1em] px-[1em] py-[0.45em]">
          <div className="min-w-0 flex-1">
            <h2 className="gm-d leading-[1.12]" style={{ fontSize: question(w.task).length > 19 ? "1.6em" : "1.95em" }} data-testid="gm-question">
              {question(w.task)}
            </h2>
            <p className="text-[1.15em] leading-tight">
              {taskLine(w.task, info)}
              <span className="opacity-55 whitespace-nowrap"> · робота {w.index + 1} з {w.total}</span>
            </p>
          </div>
          <Timer timer={g.phase === "guess" ? g.timer : null} serverNow={g.serverNow} size={64 * u} sound />
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center py-[0.8em]">
          <motion.div initial={{ rotate: -7, scale: 0.7 }} animate={{ rotate: -1.2, scale: 1 }} transition={{ type: "spring", damping: 13 }} className="gm-paper" style={{ width: w.drawing ? "33em" : "36em" }} data-testid="gm-work">
            {w.drawing ? (
              <Drawing drawing={w.drawing} animateMs={2200} />
            ) : (
              <p className="gm-d grid min-h-[11em] place-items-center px-[1em] py-[0.8em] text-center leading-[1.2] break-words" style={{ fontSize: len > 60 ? "1.75em" : len > 28 ? "2.2em" : "3em", minHeight: "7em" }}>
                {w.text}
              </p>
            )}
          </motion.div>
        </div>
        <div className="flex h-[3.4em] items-center gap-[0.7em]">
          <span className="gm-pill py-[0.15em] pr-[0.9em] pl-[0.2em]">
            {author && <Avatar avatar={author.avatar} size={36 * u} />}
            <b className="max-w-[9em] truncate text-[1.25em]">{author?.name}</b>
            {g.phase === "result" && <b className="gm-d text-[1.3em] text-[#1b7a4b]">+{g.authorPoints}</b>}
          </span>
          {g.phase === "result" && <span className="gm-pill px-[0.9em] py-[0.3em] text-[1.15em]">{verdict(g)}</span>}
        </div>
      </div>
      {g.phase === "guess" && <Divers g={g} guessers={guessers} u={u} />}
      {/* Позначки на самому краю шкали стають на місце підпису */}
      {!pinned((v) => v > 90) && <End top text={e.top} style={e.topStyle} />}
      {!pinned((v) => v < 8) && <End text={e.bottom} style={e.bottomStyle} />}
      {g.phase !== "guess" && <Pins g={g} byId={byId} u={u} elapsed={elapsed} />}
      {settled && g.target !== null && (
        <motion.div className="absolute" style={{ left: "44.5em", top: `${Math.max(12, gmY(g.target))}%` }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", damping: 9 }}>
          <Burst size="8.4em" color={info.mix ? "#f0cd52" : gmColor(g.target)}>
            <b className="gm-d gm-poster !leading-none" style={{ fontSize: info.scale === "ten" ? "3em" : "2em" }} data-testid="gm-answer">
              {gmLabel(g.target, info.scale)}
            </b>
          </Burst>
        </motion.div>
      )}
    </>
  );
}

/** Поки думають — гойдаються на воді; хто поставив позначку, той уже висить над колбою й чекає */
function Divers({ g, guessers, u }: { g: GmPublic; guessers: PlayerView[]; u: number }) {
  const step = Math.min(5.4, 25 / guessers.length);
  const size = Math.min(4.2, step * 0.92);
  return (
    <div className="absolute inset-y-0 left-[42em] w-[25em]" data-testid="gm-locks">
      {guessers.map((p, i) => {
        const ok = g.done.includes(p.id);
        return (
          <motion.div
            key={p.id}
            className="absolute flex flex-col items-center"
            style={{ left: `${12.5 + (i - (guessers.length - 1) / 2) * step - size / 2}em`, width: `${size}em`, y: "-50%" }}
            initial={false}
            animate={{ top: ok ? `${30 + (i % 2) * 9}%` : `${gmY(3)}%` }}
            transition={{ type: "spring", damping: 11, stiffness: 120 }}
          >
            {ok && <span className="absolute bottom-full left-1/2 h-[60em] w-[0.22em] -translate-x-1/2 bg-[var(--gi)]" />}
            <Avatar avatar={p.avatar} size={size * 16 * u} bob={!ok} seed={i} offline={!p.connected} />
          </motion.div>
        );
      })}
      <span className="gm-pill gm-d absolute top-[52%] left-1/2 -translate-x-1/2 px-[1em] py-[0.2em] text-[1.3em] whitespace-nowrap">
        Позначок: {g.done.length} з {guessers.length}
      </span>
    </div>
  );
}

function verdict(g: GmPublic) {
  if (!g.guesses.length) return "Ніхто не поставив позначки";
  const hits = g.guesses.filter((x) => Math.abs(x.at - g.target!) <= GM_HIT).length;
  if (hits === g.guesses.length) return "Зал читає думки";
  if (hits) return `Точно влучили: ${hits} з ${g.guesses.length}`;
  if (g.guesses.every((x) => Math.abs(x.at - g.target!) > GM_MISS)) return "Усі повз. Оце загадка!";
  return g.guesses.some((x) => Math.abs(x.at - g.target!) <= 10) ? "Близько, але не воно" : "Повз, зате з гідністю";
}

function Ticks({ scale }: { scale: GmScale }) {
  return (
    <div className="absolute inset-y-0 right-[0.8em]">
      {Array.from({ length: 11 }, (_, i) => i * 10)
        .filter((v) => scale === "pct" || v)
        .map((v) => (
          <div key={v} className="gm-tick gm-d" style={{ top: `${gmY(v)}%` }}>
            <i style={{ width: v % 50 ? "1.6em" : "3em" }} />
            <b className="text-[1.35em] leading-none">
              {gmLabel(v, scale)}
            </b>
          </div>
        ))}
    </div>
  );
}

const End = ({ top, text, style }: { top?: boolean; text: string; style?: CSSProperties }) => (
  <span className="gm-pill absolute right-[5.8em] px-[0.8em] py-[0.12em] text-[1.25em]" style={{ ...(top ? { top: "1.2%" } : { bottom: "1%" }), ...style }}>
    {text}
  </span>
);

interface Group {
  at: number;
  sure: boolean;
  list: GmGuess[];
  x: number;
}

/** Однакові позначки — одна плашка; ті, що майже поруч, стають збоку, а не поверх */
function groupPins(guesses: GmGuess[]): Group[] {
  const groups: Group[] = [];
  for (const q of [...guesses].sort((a, b) => b.at - a.at || Number(b.sure) - Number(a.sure))) {
    const same = groups.find((x) => x.at === q.at && x.sure === q.sure);
    if (same) same.list.push(q);
    else groups.push({ at: q.at, sure: q.sure, list: [q], x: 0 });
  }
  const width = (p: Group) => 8.3 + (p.list.length - 1) * 2 + (p.sure ? 1.6 : 0);
  groups.forEach((p, i) => {
    for (const q of groups.slice(0, i)) if (Math.abs(q.at - p.at) < 10 && q.x < p.x + width(p) && p.x < q.x + width(q)) p.x = q.x + width(q);
  });
  return groups;
}

function Pins({ g, byId, u, elapsed }: { g: GmPublic; byId: Names; u: number; elapsed: () => number }) {
  const groups = useMemo(() => groupPins(g.guesses), [g.guesses]);
  const open = g.phase === "result";
  const late = useRef(elapsed() > 1500 || open).current;
  return (
    <>
      {groups.map((p, i) => {
        const d = Math.abs(p.at - (g.target ?? 0));
        const kind = !open ? "" : p.list[0].bonus < 0 ? "burn" : d <= GM_HIT ? "hit" : p.list[0].points > 0 ? "near" : "miss";
        const pts = p.list[0].points;
        return (
          <motion.div
            key={`${p.at}-${p.sure}`}
            className="gm-pin"
            data-kind={kind}
            data-testid="gm-pin"
            style={{ left: `${49.5 + p.x}em`, top: `${gmY(p.at)}%`, y: "-50%" }}
            initial={late ? false : { x: 300 * u, opacity: 0 }}
            animate={{ x: 0, opacity: 1, scale: open && d <= GM_HIT ? [1, 1.25, 1.06] : 1 }}
            transition={{ delay: late || open ? 0 : i * 0.09, type: open ? "tween" : "spring", damping: 15 }}
          >
            {p.sure && (
              <span className="mr-[0.15em] ml-[0.2em] h-[1.9em] w-[1.9em]">
                <IconNose />
              </span>
            )}
            {p.list.map((q) => {
              const who = byId.get(q.id);
              return (
                <span key={q.id} className="gm-av">
                  {who && <Avatar avatar={who.avatar} size={36 * u} />}
                </span>
              );
            })}
            {open && (
              <motion.b initial={{ width: 0, opacity: 0 }} animate={{ width: "auto", opacity: 1 }} className="gm-d overflow-hidden px-[0.4em] text-[1.15em] whitespace-nowrap">
                {pts > 0 ? `+${pts}` : pts < 0 ? `−${-pts}` : "0"}
              </motion.b>
            )}
          </motion.div>
        );
      })}
    </>
  );
}

// ---------- Рахунок пробірками ----------

function Tubes({ g, players, byId, u }: { g: GmPublic; players: PlayerView[]; byId: Names; u: number }) {
  const now = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  const top = Math.max(1000, now[0]?.score ?? 0);
  const w = Math.min(9, 66 / players.length);
  const missing = g.missing.map((id) => byId.get(id)?.name).filter(Boolean);
  return (
    <div className="flex h-full flex-col items-center px-[2em] pt-[1.3em] pb-[1.2em]">
      <h2 className="gm-d text-[3em] leading-tight">
        <Wave>{g.round === g.rounds ? "Останні краплі" : "Хто скільки накапав"}</Wave>
      </h2>
      {missing.length > 0 && <p className="text-[1.2em]">Без роботи цього разу: {missing.join(", ")}</p>}
      <div className="mt-[0.8em] flex min-h-0 flex-1 items-stretch justify-center gap-[1.1em]">
        {now.map((p, i) => {
          const gain = g.gained[p.id] ?? 0;
          const h = (s: number) => `${Math.max(0, Math.min(100, (s / top) * 92))}%`;
          return (
            <div key={p.id} className="flex flex-col items-center gap-[0.35em]" style={{ width: `${w}em` }}>
              <Avatar avatar={p.avatar} size={50 * u} offline={!p.connected} vip={i === 0 && p.score > 0} />
              <div className="gm-tube w-[72%] flex-1">
                <motion.div
                  className="absolute inset-x-0 bottom-0 overflow-hidden"
                  style={{ borderTop: "0.22em solid var(--gi)" }}
                  initial={{ height: h(p.score - gain) }}
                  animate={{ height: h(p.score) }}
                  transition={{ delay: 0.4, duration: 1.3, ease: [0.3, 0, 0.2, 1] }}
                >
                  <div className="absolute inset-x-0 bottom-0 flex flex-col-reverse" style={{ height: `${Math.max(1, top / Math.max(1, p.score)) * 100}%` }}>
                    {Array.from({ length: 10 }, (_, k) => (
                      <i key={k} className="flex-1" style={{ background: gmColor((k + 1) * 10) }} />
                    ))}
                  </div>
                </motion.div>
              </div>
              <span className="gm-pill max-w-full px-[0.7em] text-[1.1em]">
                <span className="truncate">{p.name}</span>
              </span>
              <span className="gm-box gm-d w-full py-[0.15em] text-center leading-tight">
                <span className="block text-[1.35em]">
                  <Odometer from={p.score - gain} value={p.score} delay={0.4} />
                </span>
                <span className="block text-[0.95em]" style={{ color: gain < 0 ? "#de432f" : "#1b7a4b" }}>
                  {gain > 0 ? `+${gain}` : gain < 0 ? `−${-gain}` : "—"}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Звуки ----------

function useSounds(g: GmPublic | null) {
  const key = g ? `${g.phase}-${g.round}-${g.work?.index ?? ""}` : "";
  const first = useRef(true);
  useEffect(() => {
    if (!g) return;
    const fresh = first.current;
    first.current = false;
    const dur = (g.timer?.duration ?? 0) / 1000;
    if (g.phase === "roundIntro") {
      sfx.splash();
      if (g.info!.mult > 1) sfx.fanfare();
    } else if (g.phase === "guess") sfx.card();
    else if (g.phase === "pour" && !fresh) {
      sfx.whoosh();
      const id = setTimeout(() => sfx.pour(dur * 0.62, (g.target ?? 50) / 100), dur * 200);
      return () => clearTimeout(id);
    } else if (g.phase === "result" && !fresh) {
      const hit = g.guesses.some((x) => Math.abs(x.at - g.target!) <= GM_HIT);
      if (!hit) return void sfx.wrong();
      sfx.ding();
      if (g.guesses.some((x) => x.bonus > 0)) {
        burst({ x: 0.66, y: gmY(g.target!) / 100, power: 0.7 });
        sfx.applause();
      }
    } else if (g.phase === "scores") sfx.plop();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = g?.done.length ?? 0;
  const prev = useRef({ key, n });
  useEffect(() => {
    if (prev.current.key === key && n > prev.current.n) sfx.pop();
    prev.current = { key, n };
  }, [key, n]);
}
