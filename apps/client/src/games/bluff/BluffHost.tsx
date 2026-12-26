import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "framer-motion";
import { AVATARS, BLUFF_SURE_FINE, type BluffPublic } from "@vechirka/shared";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FinalHost } from "../Final";
import { bluffLine } from "../narration";
import type { HostGameProps } from "../types";
import { ROUND_TEXTS, ROUND_TITLES, idleQuip, stepQuip } from "./lines";
import { Ball, Catfish, Fish, Fisher, LaughIcon, Lure, Pond, u, type CatMood } from "./Pond";
import "./bluff.css";

type ById = Map<string, PlayerView>;

/** Коли на розкритті стає ясно, хто автор, с */
const VERDICT = 1.7;

export function BluffHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<BluffPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? bluffLine(g, byId) : null);
  useStage(g && g.phase !== "final" ? "bluff" : null);
  const done = g?.done.length ?? 0;
  useEffect(() => {
    if (done) sfx.plop();
  }, [done]);
  useEffect(() => {
    if (!g) return;
    once(`bluff-${g.phase}-${g.questionNumber}-${g.timer?.endsAt}`, () => {
      if (g.phase === "intro" || g.phase === "roundIntro") sfx.toll();
      if (g.phase === "choose") sfx.splash();
      if (g.phase === "scores") sfx.creak();
    });
  }, [g?.phase, g?.questionNumber]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <div className="bf tv-stage" data-testid="bluff" data-phase={g.phase}>
      <div className="bf-in">
        <div className="tv-stage-box">
          <Pond under={g.phase === "choose" ? "true" : g.phase === "reveal" ? "half" : "false"} />
        </div>
        <div className="tv-stage-top">
          <motion.div key={g.phase === "reveal" ? `reveal-${g.reveal?.current}` : `${g.phase}-${g.questionNumber}`} {...phaseIn} className="bf-mid">
            <Stage g={g} players={players} byId={byId} />
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function Stage({ g, players, byId }: { g: BluffPublic; players: PlayerView[]; byId: ById }) {
  switch (g.phase) {
    case "intro":
      return <Intro players={players} />;
    case "roundIntro":
      return <RoundIntro g={g} players={players} />;
    case "write":
      return <Write g={g} players={players} />;
    case "choose":
      return <Choose g={g} players={players} />;
    case "reveal":
      return <Reveal g={g} players={players} byId={byId} />;
    default:
      return <Catch g={g} players={players} />;
  }
}

// ---------- Спільне ----------

const box = (x: number, y: number, w: number, h?: number): CSSProperties => ({ left: u(x), top: u(y), width: u(w), height: h === undefined ? undefined : u(h) });

function Cat({ mood, x, y, w }: { mood: CatMood; x: number; y: number; w: number }) {
  return (
    <div className="bf-at" style={box(x, y, w, w * 0.825)}>
      <Catfish mood={mood} className="h-full w-full" />
    </div>
  );
}

function Say({ children, x, y, w, size = 3.6, tail = "left" }: { children: ReactNode; x: number; y: number; w: number; size?: number; tail?: "left" | "down" }) {
  return (
    <div className="bf-say" data-tail={tail} style={{ left: u(x), bottom: u(100 - y), maxWidth: u(w), fontSize: u(size) }} data-testid="bluff-say">
      {children}
    </div>
  );
}

function Clock({ g, x, y }: { g: BluffPublic; x: number; y: number }) {
  const { seconds, fraction, active } = useCountdown(g.timer, g.serverNow);
  useEffect(() => {
    if (active && seconds <= 5 && seconds > 0) sfx.tickUrgent(seconds);
  }, [seconds, active]);
  if (!active) return null;
  return (
    <div className="bf-clock" data-hot={seconds <= 5} style={{ left: u(x), top: u(y), "--left": `${fraction * 100}%` } as CSSProperties}>
      <b className="tabular-nums">{seconds}</b>
    </div>
  );
}

/** Питання з пропуском; fill — правда на її місці */
function Ask({ g, size, fill }: { g: BluffPublic; size: number; fill?: string }) {
  const parts = (g.question?.text ?? "").split(/_{3,}/);
  return (
    <p className="bf-q" style={{ fontSize: u(size) }} data-testid="bluff-question">
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && (fill ? <span className="bf-fill">{fill}</span> : <span className="bf-gap" />)}
        </span>
      ))}
    </p>
  );
}

function Strip({ g, fill }: { g: BluffPublic; fill?: string }) {
  const n = (g.question?.text.length ?? 0) + (fill?.length ?? 0);
  return (
    <div className="bf-board" data-strip data-fit style={box(26, 1.5, 142, 17)}>
      <Ask g={g} size={n < 50 ? 6 : n < 95 ? 5 : n < 150 ? 4.2 : 3.5} fill={fill} />
    </div>
  );
}

function Plate({ g, x, y }: { g: BluffPublic; x: number; y: number }) {
  return (
    <div className="bf-chip" style={{ left: u(x), top: u(y), width: u(22) }}>
      {g.questionNumber} з {g.totalQuestions}
      {g.multiplier > 1 && <small>бали ×{g.multiplier}</small>}
    </div>
  );
}

/** Човни: задній ряд менший, передній ближче до глядача */
function Fleet({ players, done }: { players: PlayerView[]; done?: string[] }) {
  const back = players.length > 4 ? players.slice(4) : [];
  const front = players.slice(0, 4);
  return (
    <>
      {back.map((p, i) => (
        <div key={p.id} className="bf-at" style={{ left: u(118 + i * 20), top: u(56) }}>
          <Fisher avatars={[p.avatar]} name={p.name} done={done?.includes(p.id)} offline={!p.connected} size={11.5} />
        </div>
      ))}
      {front.map((p, i) => (
        <div key={p.id} className="bf-at" data-done={done?.includes(p.id)} style={{ left: u(119 + (i - (front.length - 1) / 2) * 36), top: u(76) }}>
          <Fisher avatars={[p.avatar]} name={p.name} done={done?.includes(p.id)} offline={!p.connected} size={16.5} />
        </div>
      ))}
    </>
  );
}

// ---------- Пояснення ----------

function Intro({ players }: { players: PlayerView[] }) {
  const rules: [string, string, string][] = [
    ["Закинь", "Факт має пропуск. Вигадай відповідь, у яку повірять", "#f6c445"],
    ["Не клюнь", "Серед чужої брехні є правда. Вона дає 1000 балів", "#8fd0c0"],
    ["Злови", "Кожен, хто повірив твоїй брехні, дає 500 балів", "#ef6f53"],
  ];
  return (
    <>
      <div className="bf-board text-center" style={box(36, 3, 120, 27)}>
        <h1 className="bf-title" style={{ fontSize: u(14) }}>
          Вигадай!
        </h1>
        <p style={{ fontSize: u(4), marginTop: u(1) }}>Риболовля на довірливих. Веде Сом Степанович</p>
      </div>
      <Cat mood="sly" x={3} y={52} w={54} />
      {rules.map(([t, text, c], i) => (
        <motion.div key={t} className="bf-plank" style={{ ...box(50 + i * 47, 36, 44), "--c": c } as CSSProperties} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 + i * 0.6, type: "spring", damping: 14 }}>
          <b>{t}</b>
          {text}
        </motion.div>
      ))}
      <Fleet players={players.slice(0, 4)} />
    </>
  );
}

function RoundIntro({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  return (
    <>
      <div className="bf-board text-center" style={box(30, 6, 132, 34)}>
        <p style={{ fontSize: u(4), color: "var(--hot)" }}>{g.round === g.totalRounds ? "Фінал" : `Раунд ${g.round}`}</p>
        <h1 className="bf-title" style={{ fontSize: u(12.5) }}>
          {ROUND_TITLES[g.round]}
        </h1>
        <p style={{ fontSize: u(4), marginTop: u(1.4), lineHeight: 1.2 }}>{ROUND_TEXTS[g.round]}</p>
        <motion.b className="bf-mult" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.6, type: "spring", damping: 10 }}>
          ×{g.multiplier}
        </motion.b>
      </div>
      <Cat mood="laugh" x={3} y={52} w={54} />
      <Fleet players={players} />
    </>
  );
}

// ---------- Пишемо ----------

function Write({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  const q = g.question!;
  const n = q.text.length;
  return (
    <>
      <div className="bf-board" data-fit style={box(28, 3, 138, 34)}>
        <div className="bf-cat-name">{q.category}</div>
        {q.word ? (
          <>
            <h1 className="bf-title" style={{ fontSize: u(q.word.length > 11 ? 13 : 15), color: "var(--hot)" }} data-testid="bluff-word">
              {q.word}
            </h1>
            <p style={{ fontSize: u(5), marginTop: u(1) }}>Що це таке? Вигадайте тлумачення</p>
          </>
        ) : (
          <Ask g={g} size={n < 60 ? 8.4 : n < 100 ? 7 : n < 150 ? 5.8 : 4.8} />
        )}
      </div>
      <Plate g={g} x={2} y={4} />
      <Clock g={g} x={172} y={4} />
      <Cat mood={q.word ? "sly" : "calm"} x={3} y={56} w={50} />
      <Say x={50} y={62} w={62}>
        {idleQuip(g)}
      </Say>
      <Fleet players={players} done={g.done} />
    </>
  );
}

// ---------- Обираємо ----------

/** Кегль наживки: за довжиною й найдовшим словом, w — ширина таблички */
const lureSize = (s: string, w: number, max: number, tall = 13) => {
  const word = Math.max(...s.split(/[\s-]+/).map((x) => x.length));
  return Math.max(2.6, Math.min(max, (w - 5) / (word * 0.77), Math.sqrt(((w - 4) * tall) / (s.length * 0.8))));
};

function Choose({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  const n = g.options.length;
  const top = n <= 5 ? n : Math.ceil(n / 2);
  const w = n <= 4 ? 40 : 34;
  const h = n <= 5 ? 20 : 16.5;
  return (
    <>
      <Strip g={g} />
      <Plate g={g} x={2} y={3} />
      <Clock g={g} x={174} y={2.5} />
      {g.options.map((o, i) => {
        const row = i < top ? 0 : 1;
        const count = row ? n - top : top;
        const k = row ? i - top : i;
        const x = 96 + (k - (count - 1) / 2) * (w + (n <= 4 ? 6 : 3.4)) - w / 2;
        const y = n <= 5 ? 32 + (k % 2) * 17 : row ? 53 + (k % 2) * 5 : 25 + (k % 2) * 6;
        return (
          <motion.div key={o.id} className="bf-hang" style={{ ...box(x, y, w, h), zIndex: row ? 0 : 1, "--len": y, "--d": `${-i * 0.7}s` } as CSSProperties} initial={{ y: -260 }} animate={{ y: 0 }} transition={{ delay: 0.15 + i * 0.1, type: "spring", damping: 15, stiffness: 90 }} data-testid="bluff-option">
            <div className="bf-sway">
              <Lure text={o.text} i={i} size={lureSize(o.text, w, n <= 5 ? 5.6 : 4.8)} />
            </div>
          </motion.div>
        );
      })}
      <Cat mood="sly" x={0} y={76} w={30} />
      {players.map((p, i) => {
        const step = Math.min(24, 156 / players.length);
        return (
          <div key={p.id} className="bf-at" style={{ left: u(112 + (i - (players.length - 1) / 2) * step), top: u(82) }}>
            <Fish avatar={p.avatar} name={p.name} state={g.done.includes(p.id) ? "ready" : "swim"} offline={!p.connected} size={11.5} delay={-i * 0.6} flip={i % 2 === 1} />
          </div>
        );
      })}
    </>
  );
}

// ---------- Розкриття ----------

function Reveal({ g, players, byId }: { g: BluffPublic; players: PlayerView[]; byId: ById }) {
  const r = g.reveal!;
  const step = r.steps[r.current];
  const index = Math.max(0, g.options.findIndex((o) => o.id === step.optionId));
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), VERDICT * 1000);
    once(`bluff-rev-${g.questionNumber}-${r.current}-${g.timer?.endsAt}`, () => {
      sfx.drumroll(VERDICT - 0.15);
      setTimeout(() => {
        if (step.isTruth) {
          sfx.ding();
          burst({ y: 0.55, power: step.choosers.length ? 1.1 : 0.4 });
        } else {
          sfx.splash();
          sfx.boing();
        }
      }, VERDICT * 1000);
    });
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const house = !step.isTruth && !step.authors.length;
  const authors = step.authors.map((id) => byId.get(id)).filter(Boolean) as PlayerView[];
  const connected = players.filter((p) => p.connected).length;
  const pts = step.authors.length ? step.points[step.authors[0]] : 0;
  const mood: CatMood = !shown ? "calm" : step.isTruth ? (step.choosers.length ? "calm" : "laugh") : step.choosers.length > 1 || house ? "laugh" : "sly";
  const gap = Math.min(21, 146 / Math.max(1, step.choosers.length));
  return (
    <>
      <Strip g={g} fill={step.isTruth && shown ? r.answer : undefined} />
      <Plate g={g} x={2} y={3} />
      {/* Човен над наживкою: до вироку під капюшоном може бути хто завгодно */}
      {!(shown && step.isTruth) && (
        <motion.div className="bf-at" style={{ left: u(shown && house ? 76 : 82.5), top: u(23) }} initial={{ x: -120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.5 }} data-testid="bluff-author">
          {shown && house ? (
            <>
              <div className="bf-at" style={{ left: u(-9), top: u(-3) }}>
                <Catfish mood="laugh" className="absolute" />
              </div>
              <Fisher avatars={[]} cat done name="Сом Степанович" size={22} />
            </>
          ) : (
            <Fisher avatars={shown ? authors.slice(0, 3).map((p) => p.avatar) : [0]} secret={!shown} done name={shown ? authors.map((p) => p.name).join(", ") : undefined} size={22} tag={shown && pts ? <span>+{pts.toLocaleString("uk")}</span> : undefined} />
          )}
        </motion.div>
      )}
      <motion.div className="bf-at" style={{ ...box(54, 51, 84, 18), zIndex: 2, "--len": 9 } as CSSProperties} initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35 }}>
        <Lure text={step.text} i={index} size={lureSize(step.text, 84, 9, 10)} hook={shown && !step.isTruth} state={!shown ? "idle" : step.isTruth ? "truth" : "lie"} />
        {shown && (
          <motion.b className="bf-stamp" data-true={step.isTruth} data-testid="bluff-verdict" data-step={`${g.questionNumber}-${r.current}`} initial={{ scale: 2.6, opacity: 0, rotate: 0 }} animate={{ scale: 1, opacity: 1, rotate: step.isTruth ? -6 : 7 }} transition={{ duration: 0.2, ease: "easeIn" }}>
            {step.isTruth ? "Правда" : "Брехня"}
          </motion.b>
        )}
      </motion.div>
      <Cat mood={mood} x={1} y={66} w={38} />
      {shown && (
        <Say x={2} y={62} w={49} size={3.4} tail="down">
          {stepQuip(step, byId, connected)}
        </Say>
      )}
      {shown && step.laughs.length > 0 && (
        <motion.div className="bf-laughs" style={box(150, 44, 40)} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.35, type: "spring", damping: 12 }} data-testid="bluff-laughs">
          <LaughIcon />
          {step.laughs.map((id) => (
            <Ball key={id} avatar={byId.get(id)?.avatar ?? 0} />
          ))}
        </motion.div>
      )}
      {step.choosers.map((id, i) => {
        const p = byId.get(id);
        const own = step.points[id] ?? 0;
        const sure = step.sure.includes(id);
        return (
          <motion.div key={id} data-swim className="bf-at" style={{ left: u(114 + (i - (step.choosers.length - 1) / 2) * gap), top: u(80) }} initial={{ x: 900 }} animate={{ x: 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.7, ease: "easeOut" }}>
            <Fish
              avatar={p?.avatar ?? 0}
              name={p?.name}
              state={!shown ? "swim" : step.isTruth ? "happy" : "hooked"}
              size={12.5}
              delay={-i * 0.5}
              tag={shown && (own || sure) ? <span data-bad={own < 0 ? "" : undefined}>{own > 0 ? `+${own.toLocaleString("uk")}` : own ? own.toLocaleString("uk") : `−${BLUFF_SURE_FINE * g.multiplier}`}</span> : undefined}
            />
          </motion.div>
        );
      })}
      {shown && !step.choosers.length && (
        <div className="bf-at text-center" style={{ ...box(74, 82, 80), fontSize: u(4.4) }}>
          {step.isTruth ? "Правду не впізнав ніхто" : "Не клюнув ніхто, але смішно"}
        </div>
      )}
    </>
  );
}

// ---------- Рахунок ----------

/** Вилов: що більше балів, то довша риба */
function Catch({ g, players }: { g: BluffPublic; players: PlayerView[] }) {
  const list = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  const top = Math.max(1, list[0]?.score ?? 1);
  const n = Math.max(1, list.length);
  const step = Math.min(34, 184 / n);
  const len = (s: number) => 14 + 38 * Math.max(0, s / top);
  return (
    <>
      <h2 className="bf-title bf-at text-center" style={{ ...box(0, 2.5, 192), fontSize: u(8), textShadow: "0 .06em 0 var(--ink)" }}>
        У кого довша
      </h2>
      <i className="bf-beam" />
      {list.map((p, i) => {
        const gain = g.gained[p.id] ?? 0;
        return (
          <div key={p.id} className="bf-catch" style={{ left: u(96 + (i - (n - 1) / 2) * step), "--c": AVATARS[p.avatar]?.color ?? "#8fd0c0" } as CSSProperties} data-testid="bluff-catch">
            <motion.div className="bf-long" initial={{ height: u(len(p.score - gain)) }} animate={{ height: u(len(p.score)) }} transition={{ delay: 0.5, duration: 1, ease: [0.3, 0, 0.2, 1] }}>
              <Ball avatar={p.avatar} />
              <svg viewBox="0 0 120 64" aria-hidden>
                <path d="M60 2L8 58q52-18 104 0z" fill="color-mix(in srgb, var(--c) 70%, #0d2029)" stroke="#0d2029" strokeWidth="6" strokeLinejoin="round" />
              </svg>
            </motion.div>
            <p>
              <b>{p.name}</b>
              <span className="tabular-nums">{p.score.toLocaleString("uk")}</span>
              {gain !== 0 && <small data-bad={gain < 0 ? "" : undefined}>{gain > 0 ? `+${gain.toLocaleString("uk")}` : gain.toLocaleString("uk")}</small>}
            </p>
          </div>
        );
      })}
    </>
  );
}
