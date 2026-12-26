import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "framer-motion";
import { duelRule, type DuelPublic, type DuelSide } from "@vechirka/shared";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FinalHost } from "../Final";
import { duelLine } from "../narration";
import type { HostGameProps } from "../types";
import { Behind, Club, Crowd, Flower, Goose, SIDES, Sack, Seat, Star, Trophy, u, type GooseMood } from "./Club";
import { ROUND_TEXTS, ROUND_TITLES, idleQuip, resultQuip, stepQuip } from "./lines";
import { Scene, hasScene } from "./Scenes";
import "./duel.css";

type ById = Map<string, PlayerView>;

/** Коли мішки спадають, с */
export const UNMASK = 1.1;

export function DuelHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<DuelPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? duelLine(g, byId) : null);
  useStage(g && g.phase !== "final" ? "duel" : null);
  const done = g?.done.length ?? 0;
  useEffect(() => {
    if (done) sfx.pop();
  }, [done]);
  useEffect(() => {
    if (!g) return;
    once(`duel-${g.phase}-${g.round}-${g.timer?.endsAt}`, () => {
      if (g.phase === "intro" || g.phase === "roundIntro") sfx.sting("circus", "duel");
      if (g.phase === "vote" || g.phase === "showdownVote") sfx.whoosh();
      if (g.phase === "scores") sfx.applause();
    });
  }, [g?.phase, g?.round, g?.matchup?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const open = g.phase === "vote" || g.phase === "result" || g.phase === "showdownVote" || g.phase === "showdownReveal";
  const key = `${g.phase}-${g.round}-${g.matchup?.index ?? ""}-${g.showdown?.reveal?.current ?? ""}`;
  return (
    <div className="tz tv-stage" data-testid="duel" data-phase={g.phase}>
      <div className="tz-in">
        <div className="tv-stage-box">
          <Club open={open} />
        </div>
        <div className="tv-stage-top">
          <motion.div key={key} {...phaseIn} className="tz-mid">
            <Stage g={g} players={players} byId={byId} />
          </motion.div>
        </div>
      </div>
    </div>
  );
}

function Stage({ g, players, byId }: { g: DuelPublic; players: PlayerView[]; byId: ById }) {
  switch (g.phase) {
    case "intro":
      return <Intro players={players} />;
    case "roundIntro":
      return <RoundIntro g={g} players={players} />;
    case "write":
    case "showdownWrite":
      return <Write g={g} players={players} />;
    case "vote":
    case "result":
      return g.matchup && <Duel g={g} byId={byId} />;
    case "showdownVote":
      return <Notes g={g} players={players} />;
    case "showdownReveal":
      return <Bow g={g} byId={byId} />;
    default:
      return <Bill g={g} players={players} />;
  }
}

// ---------- Спільне ----------

const box = (x: number, y: number, w: number, h?: number): CSSProperties => ({ left: u(x), top: u(y), width: u(w), height: h === undefined ? undefined : u(h) });

/** Кегль під рамку w×h: за довжиною й найдовшим словом */
const fit = (s: string, w: number, h: number, max: number) => {
  const caps = s === s.toLocaleUpperCase("uk") ? 1.14 : 1;
  const word = Math.max(...s.split(/[\s-]+/).map((x) => x.length));
  return Math.max(2.6, Math.min(max, w / (word * 0.68 * caps), Math.sqrt((w * h) / (s.length * 0.84 * caps))));
};

const At = ({ children, x, y, className = "" }: { children: ReactNode; x: number; y: number; className?: string }) => (
  <div className={`tz-at ${className}`} style={{ left: u(x), top: u(y) }}>
    {children}
  </div>
);

function Say({ children, x, y, w, size = 3.6, tail = "down", at }: { children: ReactNode; x: number; y: number; w: number; size?: number; tail?: "down" | "left"; at?: string }) {
  return (
    <div className="tz-say" data-tail={tail} style={{ left: u(x), translate: tail === "down" ? "-50% 0" : undefined, bottom: u(100 - y), maxWidth: u(w), fontSize: u(size), "--tail": at } as CSSProperties} data-testid="duel-say">
      {children}
    </div>
  );
}

function Clock({ g, x, y }: { g: DuelPublic; x: number; y: number }) {
  const { seconds, fraction, active } = useCountdown(g.timer, g.serverNow);
  useEffect(() => {
    if (active && seconds <= 5 && seconds > 0) sfx.tickUrgent(seconds);
  }, [seconds, active]);
  if (!active) return null;
  return (
    <div className="tz-clock" data-hot={seconds <= 5} style={{ left: u(x), top: u(y), "--left": `${fraction * 100}%` } as CSSProperties}>
      <b className="tabular-nums">{seconds}</b>
    </div>
  );
}

function Prompt({ text, x, y, w, h, max = 6.4 }: { text: string; x: number; y: number; w: number; h: number; max?: number }) {
  // У два рядки — кегль від висоти, інакше текст вилізе з таблички
  const cap = text.length * 0.6 * max <= w - 7 ? max : Math.min(max, (h - 1.4) / 2.25, (2.8 * (w - 7)) / text.length);
  return (
    <div className="tz-prompt" data-fit style={{ ...box(x, y, w, h), fontSize: u(fit(text, w - 7, h - 3, cap)) }} data-testid="duel-prompt">
      <span>{text}</span>
    </div>
  );
}

function Backstage({ players, done }: { players: PlayerView[]; done?: string[] }) {
  const w = Math.min(26, 188 / Math.max(1, players.length));
  return (
    <div className="tz-row" style={{ top: u(66.6) }}>
      {players.map((p, i) => (
        <div key={p.id} style={{ "--w": u(w) } as CSSProperties}>
          <Behind avatar={p.avatar} name={p.name} done={done?.includes(p.id)} offline={!p.connected} i={i} />
        </div>
      ))}
    </div>
  );
}

// ---------- Пояснення ----------

function Intro({ players }: { players: PlayerView[] }) {
  const rules: [string, string][] = [
    ["Пиши", "Двоє отримують те саме питання. Хто відповість смішніше?"],
    ["Голосуй", "Автори ховаються в мішку й під скатертиною. Квітка — за жарт"],
    ["Тримайся", "Найсмішніших чекають квіти, решту — помідори й люк"],
  ];
  return (
    <>
      <div className="tz-poster" style={box(38, 1.5, 116, 28)}>
        <p className="tz-rule">Вечір гумору</p>
        <h1 className="tz-title" style={{ fontSize: u(12.6) }}>
          Хто смішніше?
        </h1>
        <p style={{ fontSize: u(3.4) }}>Веде гусак Гервасій. Помідори — свої</p>
      </div>
      {rules.map(([t, text], i) => (
        <motion.div key={t} className="tz-poster" data-testid="duel-rule-card" style={box(50 + i * 47, 32, 44, 31)} initial={{ y: -40, opacity: 0, rotate: 0 }} animate={{ y: 0, opacity: 1, rotate: [-1.6, 1, -1][i] }} transition={{ delay: 0.4 + i * 0.6, type: "spring", damping: 13 }}>
          <h2 className="tz-title" style={{ fontSize: u(6.8) }}>
            {t}
          </h2>
          <p style={{ fontSize: u(3.3), lineHeight: 1.2, marginTop: u(1.6) }}>{text}</p>
        </motion.div>
      ))}
      <At x={3} y={30}>
        <Goose mood="sly" w={42} />
      </At>
      <div style={{ position: "absolute", left: u(46), right: 0, top: 0, bottom: 0 }}>
        <Backstage players={players.slice(0, 6)} />
      </div>
    </>
  );
}

function RoundIntro({ g, players }: { g: DuelPublic; players: PlayerView[] }) {
  const last = g.round === g.totalRounds;
  return (
    <>
      <motion.div className="tz-poster" style={box(48, 4, 112, 56)} initial={{ y: -260 }} animate={{ y: 0 }} transition={{ type: "spring", damping: 15, stiffness: 110 }}>
        <p className="tz-rule">Антракт скінчився</p>
        <h1 className="tz-title" style={{ fontSize: u(11.6), margin: `${u(1.5)} 0` }}>
          {ROUND_TITLES[g.round]}
        </h1>
        <p style={{ fontSize: u(4.8), lineHeight: 1.2 }}>{ROUND_TEXTS[g.round]}</p>
        <b className="tz-title" style={{ fontSize: u(8), marginTop: u(1.4) }}>
          {last ? "600 балів за голос" : `Бали ×${g.multiplier}`}
        </b>
      </motion.div>
      <At x={4} y={28}>
        <Goose mood="laugh" w={42} />
      </At>
      {last && (
        <At x={166} y={38}>
          <Trophy w={22} />
        </At>
      )}
      <Backstage players={players} />
    </>
  );
}

// ---------- За завісою пишуть ----------

function Write({ g, players }: { g: DuelPublic; players: PlayerView[] }) {
  const sd = g.showdown;
  return (
    <>
      <div className="tz-chip" style={{ left: u(3), top: u(4) }}>
        {sd ? "Останній вихід" : ROUND_TITLES[g.round]}
        <small>{sd ? "грають усі" : `бали ×${g.multiplier}`}</small>
      </div>
      <Clock g={g} x={174} y={3} />
      {sd ? (
        <Prompt text={sd.prompt} x={34} y={3} w={124} h={21} max={8.4} />
      ) : (
        <div className="tz-poster" style={box(42, 3, 108, 22)}>
          <h2 className="tz-title" style={{ fontSize: u(8.6) }}>
            Артисти готуються
          </h2>
          <p style={{ fontSize: u(3.5), marginTop: u(1.4) }}>{g.round === 2 ? "На телефонах — кадр без реплік і питання з умовою" : "На телефонах — по два питання. Пишіть смішно"}</p>
        </div>
      )}
      <At x={56} y={29}>
        <Goose mood="calm" w={24} />
      </At>
      <Say x={86} y={50} w={70} size={4} tail="left">
        {idleQuip(g)}
      </Say>
      <Backstage players={players} done={g.done} />
    </>
  );
}

// ---------- Дуель ----------

function Duel({ g, byId }: { g: DuelPublic; byId: ById }) {
  const m = g.matchup!;
  const r = m.result;
  const rule = duelRule(m.rule);
  const [bare, setBare] = useState(false);
  const film = hasScene(m.scene);
  useEffect(() => {
    if (!r) return;
    const t = setTimeout(() => setBare(true), UNMASK * 1000);
    once(`duel-res-${g.round}-${m.index}-${g.timer?.endsAt}`, () => {
      sfx.drumroll(UNMASK - 0.1);
      setTimeout(() => {
        if (r.winner === null) return sfx.boing();
        sfx.ding();
        sfx.applause();
        burst({ x: r.winner ? 0.78 : 0.22, y: 0.6, power: r.knockout ? 1.4 : 0.6 });
        [0, 220, 440].forEach((d) => setTimeout(() => sfx.splash(), 350 + d));
        if (r.knockout) setTimeout(() => sfx.metalDrop(0.8), 1700);
      }, UNMASK * 1000);
    });
    return () => clearTimeout(t);
  }, [!!r]); // eslint-disable-line react-hooks/exhaustive-deps
  const antics = m.antics[0].n + m.antics[1].n;
  useEffect(() => {
    if (antics && !r) sfx.boing();
  }, [antics]); // eslint-disable-line react-hooks/exhaustive-deps
  const mood: GooseMood = !bare ? "calm" : r!.winner === null ? "shock" : "laugh";
  const voters = m.voters.map((id) => byId.get(id)).filter(Boolean) as PlayerView[];
  return (
    <>
      <Prompt text={m.prompt} x={26} y={1.5} w={140} h={rule ? 11 : 13} />
      {rule && (
        <div className="tz-chip" style={{ left: u(96), top: u(11.6), translate: "-50% 0" }} data-testid="duel-rule">
          {rule.title}
        </div>
      )}
      <div className="tz-chip" style={{ left: u(2), top: u(3) }}>
        {m.index} з {m.total}
        {g.multiplier > 1 && <small>бали ×{g.multiplier}</small>}
      </div>
      {([0, 1] as const).map((s) => (
        <Side key={s} g={g} s={s} film={film} bare={bare} byId={byId} />
      ))}
      <At x={film ? 82 : 78} y={film ? 48 : 38}>
        <Goose mood={mood} w={film ? 26 : 34} />
      </At>
      {bare ? (
        <Say x={96} y={film ? 46 : 36} w={film ? 38 : 40} size={3.4}>
          {resultQuip(g, byId)}
        </Say>
      ) : (
        !r && <Clock g={g} x={89} y={film ? 24 : 18} />
      )}
      <Crowd cheer={bare && r?.winner !== null} seats={voters.map((p) => <Seat key={p.id} avatar={p.avatar} name={p.name} done={!r && g.done.includes(p.id)} offline={!p.connected} />)} />
    </>
  );
}

function Side({ g, s, film, bare, byId }: { g: DuelPublic; s: DuelSide; film: boolean; bare: boolean; byId: ById }) {
  const m = g.matchup!;
  const r = m.result;
  const text = m.answers[s];
  const author = r && byId.get(r.authors[s]);
  const won = bare && r ? (r.winner === null ? undefined : r.winner === s) : undefined;
  const size = film ? 29 : 37;
  const cx = s ? 150 : 42;
  const foot = 86;
  const pts = r?.points[s] ?? 0;
  const votes = r?.votes[s] ?? [];
  const drop = won === false && !!r?.knockout;
  return (
    <div className="tz-side" data-won={won}>
      <motion.div className="tz-at" style={film ? box(s ? 119 : 3, 17, 70) : { ...box(s ? 116 : 4, 18, 72, 25), zIndex: 2 }} initial={{ scale: 0.6, opacity: 0, y: 30 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ delay: 0.25 + s * 0.5, type: "spring", damping: 14 }} data-testid={`duel-answer-${s}`}>
        {film ? (
          <Scene id={m.scene!} text={text ?? "…"} />
        ) : (
          <div className="tz-answer" data-fit="text" data-empty={text === null} style={{ inset: 0, fontSize: u(fit(text ?? "Артист забув слова", 63, 20, 9)) }}>
            <span>{text ?? "Артист забув слова"}</span>
          </div>
        )}
      </motion.div>
      {drop && <i className="tz-trap" style={{ left: u(cx - 13), top: u(foot - 3.6) }} />}
      <div data-swim={drop ? "" : undefined} className={`tz-at ${drop ? "tz-fall" : ""}`} style={{ left: u(cx - size * 0.31), top: u(foot - size) }}>
        {author && bare ? <Star avatar={author.avatar} pose={won === undefined ? "idle" : won ? "win" : "lose"} size={size} splat={won === false ? 3 : 0} /> : <Sack side={s} antic={m.antics[s]} size={size} />}
      </div>
      {author && bare ? (
        <>
          <span className="tz-under" style={{ left: u(s ? 174 : 18), top: u(film ? 66 : 60) }} data-testid="duel-author">
            {author.name}
          </span>
          {pts > 0 && (
            <motion.b className="tz-pts" style={{ left: u(s ? 163 : 7), top: u(film ? 71.5 : 66) }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5, type: "spring", damping: 11 }}>
              +{pts.toLocaleString("uk")}
            </motion.b>
          )}
          {votes.length > 0 && (
            <div className="tz-bunch" style={{ left: u(s ? 128 : 56), top: u(foot - 12), translate: s ? "-50% 0" : "0 0" }} data-testid="duel-flowers">
              {votes.map((id, i) => (
                <Flower key={id} i={i} big={r!.supers.includes(id)} from={s ? -30 : 30} delay={0.2 + i * 0.12} />
              ))}
            </div>
          )}
        </>
      ) : (
        <span className="tz-under" style={{ left: u(s ? 176 : 16), top: u(76), background: SIDES[s].color, color: "var(--ink)" }}>
          {SIDES[s].name}
        </span>
      )}
    </div>
  );
}

// ---------- Останній вихід ----------

const PEGS = ["#c22f45", "#f2bd4a", "#4d8ac0", "#5f9a46", "#d9722b"];

function Notes({ g, players }: { g: DuelPublic; players: PlayerView[] }) {
  const sd = g.showdown!;
  const n = sd.options.length;
  const top = n <= 4 ? n : Math.ceil(n / 2);
  const w = n <= 3 ? 52 : 42;
  const h = n <= 4 ? 30 : 23;
  const rowY = (row: number) => (n <= 4 ? 32 : row ? 53 : 24);
  return (
    <>
      <Prompt text={sd.prompt} x={26} y={1.5} w={140} h={14} max={7} />
      <Clock g={g} x={174} y={2} />
      {[0, 1].slice(0, n <= 4 ? 1 : 2).map((row) => (
        <i key={row} className="tz-rope" style={{ top: u(rowY(row) - 1) }} />
      ))}
      {sd.options.map((o, i) => {
        const row = i < top ? 0 : 1;
        const count = row ? n - top : top;
        const k = row ? i - top : i;
        return (
          <div key={o.id} className="tz-note" data-fit data-testid="duel-note" style={{ ...box(96 + (k - (count - 1) / 2) * (w + 4) - w / 2, rowY(row), w, h), fontSize: u(fit(o.text, w - 6, h - 5, 7.6)), "--c": PEGS[i % PEGS.length], "--d": `${-i * 0.8}s` } as CSSProperties}>
            <span>{o.text}</span>
          </div>
        );
      })}
      <Crowd seats={players.map((p) => <Seat key={p.id} avatar={p.avatar} name={p.name} done={g.done.includes(p.id)} offline={!p.connected} />)} />
    </>
  );
}

/** Автори виходять по одному: від найтихіших до переможця */
function Bow({ g, byId }: { g: DuelPublic; byId: ById }) {
  const sd = g.showdown!;
  const rv = sd.reveal!;
  const step = rv.steps[rv.current];
  const p = byId.get(step.author);
  useEffect(() => {
    once(`duel-bow-${rv.current}-${g.timer?.endsAt}`, () => {
      if (step.winner) {
        sfx.fanfare();
        burst({ y: 0.5, power: 1.6 });
      } else if (step.voters.length) sfx.applause();
      else sfx.splash();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Prompt text={sd.prompt} x={36} y={1.5} w={120} h={11} max={5.4} />
      <div className="tz-chip" style={{ left: u(2), top: u(3) }}>
        {rv.current + 1} з {rv.steps.length}
      </div>
      <motion.div className="tz-answer" data-fit="text" style={{ ...box(48, 16, 96, 25), fontSize: u(fit(step.text, 86, 20, 10)) }} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 13 }}>
        <span>{step.text}</span>
      </motion.div>
      <At x={84.5} y={49}>
        <Star avatar={p?.avatar ?? 0} pose={step.winner ? "win" : step.voters.length ? "idle" : "lose"} size={37} splat={step.voters.length ? 0 : 3} />
      </At>
      <span className="tz-under" style={{ left: u(122), top: u(58), fontSize: u(5) }} data-testid="duel-author">
        {p?.name}
      </span>
      {step.points > 0 && (
        <motion.b className="tz-pts" style={{ left: u(110), top: u(66) }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5, type: "spring", damping: 11 }}>
          +{step.points.toLocaleString("uk")}
        </motion.b>
      )}
      {step.voters.length > 0 && (
        <div className="tz-bunch" style={{ left: u(112), top: u(75) }} data-testid="duel-flowers">
          {step.voters.map((id, i) => (
            <Flower key={id} i={i} from={20} delay={0.2 + i * 0.12} />
          ))}
        </div>
      )}
      {step.winner && (
        <motion.div className="tz-at" style={{ left: u(158), top: u(48) }} initial={{ y: -500, rotate: -20 }} animate={{ y: 0, rotate: 4 }} transition={{ delay: 0.5, type: "spring", damping: 11 }}>
          <Trophy w={26} />
        </motion.div>
      )}
      <At x={8} y={42}>
        <Goose mood={step.winner ? "laugh" : step.voters.length ? "sly" : "shock"} w={32} />
      </At>
      <Say x={24} y={40} w={44} size={3.6}>
        {stepQuip(step, byId)}
      </Say>
      <Crowd cheer={step.winner} />
    </>
  );
}

// ---------- Рахунок: афіша ----------

const BILL = ["Найдотепніше в районі", "за участі", "а також"];

function Bill({ g, players }: { g: DuelPublic; players: PlayerView[] }) {
  const list = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  const tight = list.length > 5;
  const sizes = tight ? [12, 8.6, 6.8] : [15, 11, 8.4];
  const rest = tight ? 5 : 7.4;
  return (
    <>
      <motion.div className="tz-poster" style={box(44, 1.5, 106, 95)} initial={{ y: -500 }} animate={{ y: 0 }} transition={{ type: "spring", damping: 17, stiffness: 110 }} data-testid="duel-bill">
        <p className="tz-rule">Сьогодні на сцені</p>
        <div className="tz-bill">
          {list.map((p, i) => {
            const size = Math.min(sizes[i] ?? rest, 92 / (p.name.length * 0.6 + 4.6));
            const gain = g.gained[p.id] ?? 0;
            return (
              <motion.div key={p.id} style={{ fontSize: u(size), flexDirection: "column", gap: 0 }} initial={{ opacity: 0, scale: 1.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4 + (list.length - i) * 0.12 }}>
                {i < 3 ? <small style={{ marginTop: u(1) }}>{BILL[i]}</small> : i === 3 && <small style={{ marginTop: u(1) }}>і ті, кого не зупинили на вході</small>}
                <div className="flex items-center justify-center" style={{ gap: ".3em" }}>
                  <b style={{ color: i ? undefined : "var(--red)" }}>{p.name}</b>
                  <span className="tabular-nums">
                    {p.score.toLocaleString("uk")} {gain > 0 && <em>+{gain.toLocaleString("uk")}</em>}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
      <At x={3} y={36}>
        <Goose mood="sly" w={38} />
      </At>
    </>
  );
}
