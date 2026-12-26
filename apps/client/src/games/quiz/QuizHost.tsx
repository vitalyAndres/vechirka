import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AVATARS, QUIZ_BETS, QUIZ_OPTION_STYLES, QUIZ_TWISTS, STROOP_COLORS, quizKitePoints, type QuizPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FinalHost } from "../Final";
import { quizLine } from "../narration";
import type { HostGameProps } from "../types";
import { useFrame, useServerClock } from "./clock";
import { TRAP_RULES, TRAP_TITLES, cloudQuip } from "./lines";
import { Bolt, Cloud, Figure, House, Rain, Sky, SkyFlash, bellySize, u, type CloudMood, type HouseState } from "./Storm";
import { KiteArt, Thing, TwistIcon } from "./Things";
import "./quiz.css";

type ById = Map<string, PlayerView>;

/** Коли гримить на розкритті, с: спершу всі розбігаються по дахах */
const STRIKE = 1.3;
const COLORS = QUIZ_OPTION_STYLES.map((_, i) => `var(--ans-${i + 1})`);
/** Ліві краї чотирьох будинків і їхні середини */
const HOUSE_W = 42;
const houseX = (i: number, n = 4) => ((192 - n * HOUSE_W) / (n + 1)) * (i + 1) + i * HOUSE_W;
const houseMid = (i: number, n = 4) => houseX(i, n) + HOUSE_W / 2;

export function QuizHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<QuizPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? quizLine(g, byId) : null);
  useHostSounds(g);
  useStage(g && g.phase !== "final" ? "quiz" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <div className="qz tv-stage" data-testid="quiz" data-phase={g.phase} data-kind={g.trap?.kind ?? (g.question?.crowd ? "crowd" : "")}>
      <div className="qz-in">
        <div className="tv-stage-box">
          <Sky />
          <Rain />
        </div>
        <div className="tv-stage-top">
          <motion.div key={stageKey(g)} {...phaseIn} className="qz-mid">
            <Stage g={g} players={players} byId={byId} paused={!!state.paused} />
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function Stage({ g, players, byId, paused }: { g: QuizPublic; players: PlayerView[]; byId: ById; paused: boolean }) {
  switch (g.phase) {
    case "intro":
      return <Intro players={players} />;
    case "roundIntro":
      return <RoundIntro g={g} players={players} />;
    case "twist":
      return <TwistCard g={g} />;
    case "bet":
      return <Bet g={g} players={players} />;
    case "question":
    case "reveal":
      return <Question g={g} players={players} byId={byId} />;
    case "trap":
    case "trapReveal":
      return g.trap?.kind === "kite" ? <Kites g={g} players={players} byId={byId} paused={paused} /> : g.phase === "trap" ? <Trap g={g} players={players} paused={paused} /> : <TrapReveal g={g} players={players} byId={byId} />;
    default:
      return <Skyline g={g} players={players} />;
  }
}

function stageKey(g: QuizPublic) {
  if (g.phase === "question" || g.phase === "reveal") return `q-${g.round.number}-${g.question?.index}`;
  if (g.phase === "trap" || g.phase === "trapReveal") return `t-${g.round.number}-${g.trapIndex?.index}${g.trap?.kind === "kite" ? "" : `-${g.phase}`}`;
  return `${g.phase}-${g.round.number}`;
}

function useHostSounds(g: QuizPublic | null) {
  const key = g ? stageKey(g) + g.phase : "";
  const done = g?.done.length ?? 0;
  useEffect(() => {
    if (done && (g?.phase === "question" || g?.phase === "bet")) sfx.pop();
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const pulled = Object.keys(g?.pulled ?? {}).length;
  useEffect(() => {
    if (pulled) sfx.whoosh();
  }, [pulled]);
  useEffect(() => {
    if (!g) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    once(`quiz-snd-${key}-${g.timer?.endsAt ?? g.trap?.startAt}`, () => {
      if (g.phase === "intro") sfx.thunder(0.6);
      if (g.phase === "roundIntro") sfx.thunder(0.35);
      if (g.phase === "twist") sfx.surprise();
      if (g.phase === "question") sfx.whoosh();
      if (g.phase === "reveal" && g.reveal) {
        const r = g.reveal;
        const fried = Object.values(r.picks).some((i) => !r.right.includes(i));
        const dry = Object.values(r.picks).some((i) => r.right.includes(i));
        sfx.drumroll(STRIKE - 0.15);
        t = setTimeout(() => {
          if (fried) sfx.thunder(1);
          if (dry) sfx.ding();
          if (dry && !fried) burst({ y: 0.6, power: 1 });
        }, STRIKE * 1000);
      }
      if (g.phase === "trapReveal" && g.trapResult) {
        const r = g.trapResult;
        if (r.failed.length) sfx.thunder(1);
        else sfx.ding();
      }
    });
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

// ---------- Спільне ----------

function Belly({ text, sub, cat, size }: { text: ReactNode; sub?: ReactNode; cat?: ReactNode; size?: number }) {
  const len = typeof text === "string" ? text.length : 30;
  return (
    <>
      {cat && <div className="qz-cat">{cat}</div>}
      <div className="qz-q" style={{ fontSize: u(size ?? bellySize(len)) }} data-testid="quiz-text">
        {text}
      </div>
      {sub && <div style={{ fontSize: u(4), lineHeight: 1.2, fontWeight: 650 }}>{sub}</div>}
    </>
  );
}

function Lantern({ g }: { g: QuizPublic }) {
  const { seconds, fraction, active } = useCountdown(g.timer, g.serverNow);
  useEffect(() => {
    if (active && seconds <= 5 && seconds > 0) sfx.tickUrgent(seconds);
  }, [seconds, active]);
  if (!active) return null;
  return (
    <div className="qz-clock" data-hot={seconds <= 5} style={{ "--left": `${fraction * 100}%` } as CSSProperties}>
      <b className="tabular-nums">{seconds}</b>
    </div>
  );
}

function Sign({ children, size, shape, tilt }: { children: ReactNode; size: number; shape?: string; tilt?: boolean }) {
  return (
    <div className="qz-sign" data-fit style={{ fontSize: u(size), rotate: tilt ? "-1.5deg" : undefined }}>
      {shape && <i>{shape}</i>}
      <span>{children}</span>
    </div>
  );
}

/** Кегль вивіски: за довжиною напису й найдовшим словом, щоб обійтися без переносів */
const signSize = (s: string) => {
  const n = s.length;
  const word = Math.max(...s.split(/[\s-]+/).map((w) => w.length));
  return Math.max(2.8, Math.min(n <= 9 ? 6 : n <= 16 ? 5 : n <= 28 ? 4.1 : n <= 40 ? 3.5 : 3, 42 / word));
};

/** Гравці на дроті: хто відповів — під парасолею */
function Wire({ players, done, sad }: { players: PlayerView[]; done?: string[]; sad?: string[] }) {
  const step = Math.min(26, 176 / Math.max(1, players.length));
  return (
    <div className="qz-wire" data-testid="quiz-wire">
      <svg viewBox="0 0 1920 200" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <path d="M-900 100Q0 132 480 124T1440 124T2820 90" fill="none" stroke="#14102a" strokeWidth="7" />
      </svg>
      {players.map((p, i) => (
        <motion.div key={p.id} className="qz-spot" style={{ left: u(96 + (i - (players.length - 1) / 2) * step), top: u(12.4) }} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.04, type: "spring", stiffness: 260, damping: 16 }} data-done={done?.includes(p.id)}>
          <Figure avatar={p.avatar} name={p.name} offline={!p.connected} state={done?.includes(p.id) ? "ready" : "wait"} flip={sad?.includes(p.id)} />
        </motion.div>
      ))}
    </div>
  );
}

function Houses({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-x-0 bottom-0" style={{ height: u(44) }}>
      {children}
    </div>
  );
}

const at = (i: number, n = 4): CSSProperties => ({ position: "absolute", left: u(houseX(i, n)), bottom: 0 });

// ---------- Пояснення ----------

function Intro({ players }: { players: PlayerView[] }) {
  const steps: [string, string][] = [
    ["Хутко!", "Що швидша правильна відповідь, то більше балів"],
    ["Не туди?", "Хто на хибному даху, того б'є блискавка"],
    ["Пастки", "Між раундами: вітер, вивіска й повітряний змій"],
    ["Про вас", "Іноді питаю про компанію. Правий той, хто з більшістю"],
  ];
  return (
    <>
      <Cloud mood="sly">
        <Belly text={<span className="qz-title">Бліц-квіз</span>} sub="Питаю я, Грозова Хмара. Знаєте — сухі. Не знаєте — смажені." size={12.5} />
      </Cloud>
      <Wire players={players} />
      <Houses>
        {steps.map(([t, text], i) => (
          <motion.div key={t} style={at(i)} initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.45, type: "spring", damping: 15 }}>
            <House i={i} color={COLORS[i]}>
              <Sign size={4.3}>
                {t}
                <small>{text}</small>
              </Sign>
            </House>
          </motion.div>
        ))}
      </Houses>
    </>
  );
}

function RoundIntro({ g, players }: { g: QuizPublic; players: PlayerView[] }) {
  const r = g.round;
  if (r.kind === "trap")
    return (
      <>
        <Cloud mood="sly">
          <Belly text={<span className="qz-title">{r.title}</span>} sub="Три випробування на витримку. Поспіх карається розрядом." size={11} />
        </Cloud>
        <Houses>
          {(["flash", "stroop", "kite"] as const).map((k, i) => (
            <motion.div key={k} style={at(i, 3)} initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 + i * 0.3, type: "spring", damping: 15 }}>
              <House i={i} color={COLORS[[3, 1, 2][i]]}>
                <div className="absolute" style={{ left: "50%", bottom: u(39), width: u(16), marginLeft: u(-8) }}>
                  {k === "flash" ? <Thing id="cat:a" className="w-full" /> : k === "kite" ? <KiteArt color="#f2545b" className="mx-auto w-3/4" /> : <b className="qz-neon qz-neon-s !static !translate-x-0 block text-center" style={{ fontSize: u(4.6), margin: "0 calc(var(--u) * -4)", padding: ".16em 0 .2em", color: STROOP_COLORS.blue.hex, translate: "none" }}>ЗЕЛЕНИЙ</b>}
                </div>
                <Sign size={4}>
                  {TRAP_TITLES[k]}
                  <small>{TRAP_RULES[k]}</small>
                </Sign>
              </House>
            </motion.div>
          ))}
        </Houses>
      </>
    );
  const final = r.kind === "final";
  return (
    <>
      <Cloud mood={final ? "angry" : "ask"}>
        <Belly text={<span className="qz-title">{r.title}</span>} sub={final ? "Одне питання, потрійні бали. Хто горів — може врятуватись." : r.multiplier > 1 ? "Подвійні бали. Подвійні опіки." : "П'ять питань. Розминаємо звивини."} size={final ? 9.5 : 12.5} />
      </Cloud>
      <Wire players={players} />
      <Houses>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} style={at(i)}>
            <House i={i} color={COLORS[i]} />
          </div>
        ))}
      </Houses>
    </>
  );
}

function TwistCard({ g }: { g: QuizPublic }) {
  const t = QUIZ_TWISTS[g.twist!];
  return (
    <>
      <Cloud mood="glee">
        <Belly cat="Фішечка!" text={<span className="qz-title">{t.title}</span>} sub={t.text} size={7.2} />
      </Cloud>
      <motion.div className="qz-moon" initial={{ scale: 0.2, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 170, damping: 13 }} data-testid="quiz-twist" data-twist={g.twist}>
        <TwistIcon id={g.twist!} />
      </motion.div>
    </>
  );
}

function Bet({ g, players }: { g: QuizPublic; players: PlayerView[] }) {
  return (
    <>
      <Cloud mood="sly" timer={<Lantern g={g} />}>
        <Belly text={<span className="qz-title">Ставки на фінал!</span>} sub="Скільки не шкода спалити?" size={9.5} />
      </Cloud>
      <Wire players={players} done={g.done} />
      <Houses>
        {([1, 2, 3] as const).map((l, i) => (
          <div key={l} style={at(i, 3)}>
            <House i={i} color={COLORS[[3, 2, 0][i]]}>
              <Sign size={5.4}>
                {QUIZ_BETS[l].title}
                <small>
                  Виграш ×{QUIZ_BETS[l].win}. {QUIZ_BETS[l].lose ? `Помилка ${QUIZ_BETS[l].lose}` : "Без ризику"}
                </small>
              </Sign>
            </House>
          </div>
        ))}
      </Houses>
    </>
  );
}

// ---------- Питання ----------

function Question({ g, players, byId }: { g: QuizPublic; players: PlayerView[]; byId: ById }) {
  const q = g.question!;
  const r = g.reveal;
  const now = useServerClock(g.serverNow);
  const fog = q.twist === "fog" && !r;
  const memoryHidden = q.twist === "memory" && !r && q.hideAt !== null && now() >= q.hideAt;
  useFrame(fog || (q.twist === "memory" && !r && !memoryHidden));
  let blur = 0;
  if (fog && g.timer) {
    // Туман розсіюється за перші 60% часу
    const k = Math.min(1, (now() - (g.timer.endsAt - g.timer.duration)) / (g.timer.duration * 0.6));
    blur = Math.max(0, 1.1 * (1 - k));
  }
  // Поки біжать по дахах, хмара лише примірюється
  const [struck, setStruck] = useState(false);
  useEffect(() => {
    if (!r) return setStruck(false);
    const id = setTimeout(() => setStruck(true), STRIKE * 1000);
    return () => clearTimeout(id);
  }, [!r]); // eslint-disable-line react-hooks/exhaustive-deps
  const wrongHouses = r ? [0, 1, 2, 3].filter((i) => !r.right.includes(i) && Object.values(r.picks).includes(i)) : [];
  const dry = r ? Object.values(r.picks).filter((i) => r.right.includes(i)).length : 0;
  const mood: CloudMood = !r ? "ask" : !struck ? "wait" : wrongHouses.length ? (dry ? "angry" : "glee") : dry ? "sulk" : "wait";
  const quip = r ? cloudQuip(g, byId) : null;
  const idle = players.filter((p) => !r || r.picks[p.id] === undefined);
  const byName = new Map(players.map((p) => [p.name, p]));

  return (
    <>
      <Cloud
        mood={mood}
        timer={!r && <Lantern g={g} />}
        side={
          <>
            <div className="qz-plate">
              {g.round.title}
              <small>{g.round.kind === "final" ? "останній грім" : `питання ${q.index} з ${q.total}`}</small>
            </div>
            {q.multiplier > 1 && (
              <div className="qz-plate" data-kind="hot">
                Бали ×{q.multiplier}
              </div>
            )}
            {q.twist && (
              <div className="qz-plate" data-kind="twist" data-testid="quiz-twist-chip" data-twist={q.twist}>
                <TwistIcon id={q.twist} />
                <span>{QUIZ_TWISTS[q.twist].title}</span>
              </div>
            )}
          </>
        }
      >
        {struck && quip ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="contents">
            <div style={{ fontSize: u(3), lineHeight: 1.15, opacity: 0.85, fontWeight: 650 }}>{q.text}</div>
            <div className="qz-q" style={{ fontSize: u(quip.length < 45 ? 6.3 : quip.length < 75 ? 5.2 : 4.4) }} data-testid="quiz-quip">
              {quip}
            </div>
          </motion.div>
        ) : (
          <div style={{ filter: blur ? `blur(calc(var(--u) * ${blur}))` : undefined }} className="flex flex-col gap-[inherit]">
            <Belly cat={q.crowd ? "Питання про вас. Думайте, як більшість" : q.category} text={q.text} />
          </div>
        )}
      </Cloud>
      <Houses>
        {q.options.map((o, i) => {
          const who = q.crowd ? byName.get(o) : undefined;
          const st: HouseState = !r || !struck ? "idle" : r.right.includes(i) ? "right" : "wrong";
          return (
            <div key={i} style={at(i)}>
              <House i={i} color={COLORS[i]} state={st} testid={`quiz-house-${i}`}>
                <div className="qz-sign" data-fit style={{ fontSize: u(memoryHidden ? 11 : who ? Math.min(5, signSize(o)) : signSize(o)), justifyContent: memoryHidden ? "center" : undefined }}>
                  {who ? <Avatar avatar={who.avatar} size={44} /> : <i style={memoryHidden ? { fontSize: "1em" } : undefined}>{QUIZ_OPTION_STYLES[i].shape}</i>}
                  {!memoryHidden && <span>{o}</span>}
                  {memoryHidden && <b>?</b>}
                </div>
              </House>
            </div>
          );
        })}
      </Houses>
      {r ? (
        <>
          <Wire players={idle} />
          <Runners g={g} byId={byId} />
          {wrongHouses.map((i, k) => (
            <Bolt key={i} x={houseMid(i)} top={38} bottom={60} delay={STRIKE + k * 0.12} seed={i + 1} />
          ))}
          {wrongHouses.length > 0 && <SkyFlash delay={STRIKE} />}
        </>
      ) : (
        <Wire players={players} done={g.done} sad={q.twist === "leader" ? q.handicapped : undefined} />
      )}
    </>
  );
}

/** Розкриття: кожен стрибає на дах своєї відповіді */
function Runners({ g, byId }: { g: QuizPublic; byId: ById }) {
  const r = g.reveal!;
  const ids = Object.keys(r.picks);
  return (
    <>
      {[0, 1, 2, 3].flatMap((h) => {
        const list = ids.filter((id) => r.picks[id] === h);
        const step = Math.min(list.length < 4 ? 13.5 : 10.5, 37 / Math.max(1, list.length));
        const ok = r.right.includes(h);
        return list.map((id, i) => {
          const p = byId.get(id);
          const from = ids.indexOf(id);
          const x = houseMid(h) + (i - (list.length - 1) / 2) * step;
          const pts = r.gained[id] ?? 0;
          const notes = [
            r.fastest === id && "найхутчіше",
            r.streaks[id] && `серія ${r.streaks[id]}`,
            r.theft?.to === id && "крадіжка",
          ].filter(Boolean);
          return (
            <motion.div
              key={id}
              className="qz-spot"
              style={{ zIndex: 6 }}
              initial={{ left: u(96 + (from - (ids.length - 1) / 2) * Math.min(26, 176 / ids.length)), top: u(53.4) }}
              animate={{ left: u(x), top: [u(53.4), u(38), u(60.6)] }}
              transition={{ duration: 0.6, delay: 0.1 + from * 0.05, ease: "easeInOut" }}
            >
              <Figure
                avatar={p?.avatar ?? 0}
                state={ok ? "dry" : "fried"}
                zapAt={STRIKE}
                size={list.length > 5 ? 10 : 11.5}
                lift={list.length > 3 && i % 2 ? 4.6 : 0}
                tag={
                  pts ? (
                    <motion.span data-bad={pts < 0 ? "" : undefined} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: STRIKE + 0.3 }} className="block">
                      {pts > 0 ? `+${pts}` : pts}
                      {list.length < 4 && notes.map((n) => <em key={String(n)} className="block text-[0.62em] leading-tight not-italic opacity-80">{n}</em>)}
                    </motion.span>
                  ) : undefined
                }
              />
            </motion.div>
          );
        });
      })}
    </>
  );
}

// ---------- Пастки ----------

function TrapPlate({ g }: { g: QuizPublic }) {
  return (
    <div className="qz-plate">
      {g.round.title}
      <small>
        {g.trapIndex?.index} з {g.trapIndex?.total}
      </small>
    </div>
  );
}

function Trap({ g, players, paused }: { g: QuizPublic; players: PlayerView[]; paused: boolean }) {
  const t = g.trap!;
  const now = useServerClock(g.serverNow, paused);
  useFrame(true);
  const ms = now() - t.startAt;
  if (t.kind === "kite") return null;
  const i = t.kind === "flash" && ms >= 0 ? Math.floor(ms / t.itemMs) : -1;
  const cur = t.kind === "flash" ? t.sequence[i] : undefined;
  return (
    <>
      <Cloud mood="wait" side={<TrapPlate g={g} />}>
        {t.kind === "flash" ? (
          <div className="flex items-center" style={{ gap: u(3) }}>
            <div>
              <Belly cat={TRAP_TITLES.flash} text={`Тисни, лише коли побачиш ${t.hint}!`} size={6.2} />
            </div>
            <span className="shrink-0" style={{ width: u(19) }}>
              <Thing id={t.target} className="w-full" />
            </span>
          </div>
        ) : (
          <Belly cat={TRAP_TITLES.stroop} text="Тисни колір світла, а не слово!" size={7} />
        )}
      </Cloud>
      {ms < 0 && t.kind === "stroop" ? (
        <div className="qz-watch">Увага!</div>
      ) : t.kind === "stroop" ? (
        <motion.div className="qz-neon" initial={{ scaleY: 0.1 }} animate={{ scaleY: 1 }} transition={{ duration: 0.12 }} style={{ color: STROOP_COLORS[t.ink].hex }} data-ink={t.ink}>
          {STROOP_COLORS[t.word].word}
        </motion.div>
      ) : (
        <div className="qz-moon" data-item={ms < 0 ? undefined : (cur?.item ?? "")} data-target={t.target}>
          {ms < 0 && (
            <div className="qz-watch" style={{ top: "38%", color: "#14102a", textShadow: "none" }}>
              Увага!
            </div>
          )}
          {cur && (
            <motion.div key={i} className="absolute inset-0" initial={{ x: "-26%", y: "6%", rotate: -16 }} animate={{ x: "14%", y: "-4%", rotate: 10 }} transition={{ duration: t.itemMs / 1000, ease: "linear" }}>
              <Thing id={cur.item} />
            </motion.div>
          )}
        </div>
      )}
      <Pressed players={players} done={g.done} />
    </>
  );
}

/** Хто вже натиснув: постаті по боках, щоб не затуляти пастку */
function Pressed({ players, done }: { players: PlayerView[]; done: string[] }) {
  const half = Math.ceil(players.length / 2);
  return (
    <>
      {players.map((p, i) => {
        const right = i >= half;
        const k = right ? i - half : i;
        const x = right ? 181 - (k % 2) * 22 : 11 + (k % 2) * 22;
        return (
          <div key={p.id} className="qz-spot" style={{ left: u(x), top: u(k < 2 ? 94 : 76) }}>
            <Figure avatar={p.avatar} name={p.name} offline={!p.connected} size={12} state={done.includes(p.id) ? "ready" : "wait"} />
          </div>
        );
      })}
    </>
  );
}

function TrapReveal({ g, players, byId }: { g: QuizPublic; players: PlayerView[]; byId: ById }) {
  const r = g.trapResult!;
  const missed = players.filter((p) => !r.order.includes(p.id) && !r.failed.includes(p.id)).map((p) => p.id);
  const groups: [string, string[], string, HouseState][] = [
    ["Встигли", r.order, COLORS[3], r.order.length ? "right" : "idle"],
    ["Попалися", r.failed, COLORS[0], "idle"],
    ["Проґавили", missed, "#8b7aa8", "idle"],
  ];
  return (
    <>
      <Cloud mood={r.failed.length ? "glee" : "sulk"} side={<TrapPlate g={g} />}>
        <Belly text={cloudQuip(g, byId) ?? ""} />
      </Cloud>
      <Houses>
        {groups.map(([t, list, c, st], i) => (
          <div key={t} style={at(i, 3)}>
            <House i={i} color={c} state={st} testid={`quiz-trap-${i}`}>
              <Sign size={5.6}>
                {t}
                <small>{list.length ? `гравців: ${list.length}` : "нікого"}</small>
              </Sign>
            </House>
          </div>
        ))}
      </Houses>
      {groups.flatMap(([t, list], h) => {
        const step = Math.min(13, 40 / Math.max(1, list.length));
        return list.map((id, i) => {
          const pts = r.gained[id];
          return (
            <motion.div key={id} className="qz-spot" style={{ left: u(houseMid(h, 3) + (i - (list.length - 1) / 2) * step), top: u(60.6), zIndex: 6 }} initial={{ y: -90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.1, type: "spring", stiffness: 240, damping: 15 }}>
              <Figure avatar={byId.get(id)?.avatar ?? 0} lift={list.length > 4 && i % 2 ? 4.6 : 0} state={h === 0 ? "dry" : h === 1 ? "fried" : "wait"} zapAt={0.5} tag={pts ? <span data-bad={pts < 0 ? "" : undefined}>{pts > 0 ? `+${pts}` : pts}</span> : undefined} />
            </motion.div>
          );
        });
      })}
      {r.failed.length > 0 && <Bolt x={houseMid(1, 3)} top={38} bottom={60} delay={0.5} seed={3} />}
    </>
  );
}

/** Змій: висота — це гроші; блискавка б'є без попередження */
function Kites({ g, players, byId, paused }: { g: QuizPublic; players: PlayerView[]; byId: ById; paused: boolean }) {
  const t = g.trap!;
  const now = useServerClock(g.serverNow, paused);
  const r = g.trapResult;
  useFrame(!r);
  if (t.kind !== "kite") return null;
  const end = r?.struckAt ?? null;
  const ms = Math.max(0, r ? (end ?? Math.max(...Object.values(g.pulled), 0)) : now() - t.startAt);
  const k = Math.min(1, ms / t.fullMs);
  const height = (x: number) => 3 + 40 * Math.min(1, x / t.fullMs) ** 0.72;
  const waiting = !r && now() < t.startAt;
  const step = Math.min(24, 150 / Math.max(1, players.length));
  const x0 = 92 - ((players.length - 1) / 2) * step;
  const nervous = !r && k > 0.18;
  return (
    <>
      <Cloud mood={r ? (r.failed.length ? "glee" : "sulk") : waiting ? "sly" : k > 0.42 ? "angry" : "wait"} side={<TrapPlate g={g} />}>
        <Belly cat={r ? undefined : TRAP_TITLES.kite} text={r ? (cloudQuip(g, byId) ?? "") : waiting ? "Запускайте зміїв! Що вище, то більше балів" : k < 0.18 ? "Лоскочіть, лоскочіть…" : k < 0.42 ? "Я от-от чхну…" : "Ой, як свербить…"} size={r ? undefined : 7} />
      </Cloud>
      {!r && (
        <div className="qz-price tabular-nums" data-testid="quiz-kite-price">
          {quizKitePoints(k)}
          <small>балів зараз</small>
        </div>
      )}
      <motion.div className="qz-kites" animate={nervous ? { x: [0, -1.5, 1.5, 0] } : {}} transition={{ repeat: Infinity, duration: 0.3 }}>
        {[250, 500, 750].map((pts) => (
          <span key={pts} className="qz-tick" style={{ bottom: u(height(t.fullMs * (pts / 1000) ** (1 / 1.1)) + 14) }}>
            {pts}
          </span>
        ))}
        {players.map((p, i) => {
          const pulled = g.pulled[p.id];
          const fried = r?.failed.includes(p.id);
          const y = height(pulled ?? ms);
          const c = AVATARS[p.avatar]?.color ?? "#fff";
          const x = x0 + i * step;
          return (
            <div key={p.id}>
              <svg className="absolute bottom-0 h-full w-full overflow-visible" viewBox="0 0 1920 1000" preserveAspectRatio="none" aria-hidden>
                <path d={`M${x * 10} 960Q${x * 10 + 26} ${960 - y * 5} ${x * 10} ${1000 - y * 10 - 30}`} stroke="#fff3dc88" strokeWidth="3" fill="none" />
              </svg>
              <div className="qz-kite" style={{ left: u(x), bottom: u(y) }} data-state={fried ? "fried" : pulled !== undefined ? "safe" : "up"} data-testid="quiz-kite" data-id={p.id}>
                <KiteArt color={c} fried={fried} />
                {pulled !== undefined && <em>+{quizKitePoints(pulled / t.fullMs)}</em>}
                {fried && <em>{r!.gained[p.id]}</em>}
              </div>
              <div className="qz-spot" style={{ left: u(x), top: u(96) }}>
                <Figure avatar={p.avatar} name={p.name} offline={!p.connected} size={12} state={fried ? "fried" : pulled !== undefined ? "dry" : "wait"} zapAt={0.1} />
              </div>
              {fried && <Bolt x={x} top={36} bottom={97 - y - 6} delay={0.02} seed={i + 2} />}
            </div>
          );
        })}
      </motion.div>
      <AnimatePresence>{r && r.failed.length > 0 && <SkyFlash />}</AnimatePresence>
    </>
  );
}

// ---------- Рахунок ----------

/** Квартал за рахунком: хто веде — у того хмарочос */
function Skyline({ g, players }: { g: QuizPublic; players: PlayerView[] }) {
  const list = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  const top = Math.max(1, list[0]?.score ?? 1);
  const n = Math.max(1, list.length);
  const w = Math.min(34, 184 / n - 2);
  const h = (s: number) => 24 + 44 * Math.max(0, s / top);
  return (
    <>
      <div className="absolute inset-x-0 text-center" style={{ top: u(3) }}>
        <h2 className="qz-title" style={{ fontSize: u(8), textShadow: "0 .06em 0 var(--ink)" }}>
          Рахунок
        </h2>
      </div>
      {list.map((p, i) => {
        const gain = g.gained[p.id] ?? 0;
        return (
          <motion.div key={p.id} className="qz-tower" style={{ width: u(w), left: u(96 + (i - (n - 1) / 2) * (w + 2) - w / 2) }} initial={{ height: u(h(p.score - gain)) }} animate={{ height: u(h(p.score)) }} transition={{ delay: 0.5, duration: 0.9, ease: [0.3, 0, 0.2, 1] }} data-testid="quiz-tower">
            <House i={i} color={i === 0 && p.score > 0 ? "var(--ans-3)" : (AVATARS[p.avatar]?.color ?? "#8b7aa8")} w={w} h={h(p.score)} tower />
            <p>
              <b>{p.name}</b>
              <span className="tabular-nums">{p.score.toLocaleString("uk")}</span>
              {gain !== 0 && <small data-bad={gain < 0 ? "" : undefined}>{gain > 0 ? `+${gain.toLocaleString("uk")}` : gain.toLocaleString("uk")}</small>}
            </p>
            <div className="qz-spot" style={{ left: "50%", top: u(w * 0.1) }}>
              <Figure avatar={p.avatar} state={i === 0 && p.score > 0 ? "dry" : p.score < 0 ? "fried" : "wait"} offline={!p.connected} size={12} />
            </div>
          </motion.div>
        );
      })}
    </>
  );
}
