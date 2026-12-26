import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { GRAN_MOODS, JAR_KINDS, JAR_TASTES, JARS, type JarKind, type JarPublic, type JarSeat } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { burst } from "../../lib/confetti";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FinalHost } from "../Final";
import { jarsLine } from "../narration";
import type { HostGameProps } from "../types";
import { Fruit, Gran, Jar, WrappedJar } from "./JarArt";
import { Clock } from "./Clock";
import { Pantry } from "./Pantry";
import "./jars.css";

type ById = Map<string, PlayerView>;
const u = (n: number) => `calc(var(--u) * ${n})`;
const jarOf = (n: number | JarKind, taste: number | null = null) => JARS.findIndex((j) => j.n === n && j.taste === taste);

export function JarsHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<JarPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? jarsLine(g, byId) : null);
  useSounds(g);
  useStage(g && g.phase !== "final" ? "jars" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <div className="zk tv-stage" data-testid="jars" data-phase={g.phase}>
      <div className="zk-in">
        <div className="tv-stage-box">
          <Pantry />
        </div>
        <div className="tv-stage-top">
          {g.phase === "intro" ? <Intro g={g} /> : g.phase === "round" ? <Round g={g} byId={byId} /> : <Room g={g} byId={byId} />}
        </div>
      </div>
    </div>
  );
}

// ---------- Комора під час гри ----------

/** Ліва стіна знизу вгору, далі права згори вниз: так виходить за годинниковою стрілкою */
function walls(seats: JarSeat[]) {
  const n = Math.floor(seats.length / 2);
  return [seats.slice(0, n).reverse(), seats.slice(n)];
}

function Room({ g, byId }: { g: JarPublic; byId: ById }) {
  const [left, right] = walls(g.seats);
  const rows = Math.max(left.length, right.length);
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} className="absolute inset-0">
      {[left, right].map((side, i) => (
        <div key={i} className="zk-wall" data-side={i ? "right" : "left"}>
          {side.map((s) => (
            <Shelf key={s.id} g={g} s={s} p={byId.get(s.id)} rows={rows} />
          ))}
        </div>
      ))}
      <AnimatePresence>{g.phase === "gran" && g.gran && <GranVisit key={`gran-${g.event?.n}`} g={g} byId={byId} />}</AnimatePresence>
      <Table g={g} />
      <Flights g={g} box={box} />
      {g.phase !== "gran" && <Caption g={g} byId={byId} />}
    </div>
  );
}

const JAR_H = [0, 19, 18, 15.5, 11.8];

/** Полиця гравця: загорнуті банки, дошка з іменем */
function Shelf({ g, s, p, rows }: { g: JarPublic; s: JarSeat; p?: PlayerView; rows: number }) {
  const h = JAR_H[rows];
  const w = h / 1.3;
  const wide = 54;
  const n = Math.min(s.hand, 26);
  const step = n > 1 ? Math.min(w * 0.94, (wide - 3 - w) / (n - 1)) : 0;
  const turn = g.turn === s.id;
  const danger = g.shout?.id === s.id;
  const calm = useReducedMotion();
  return (
    <div className="zk-shelf" data-turn={turn} data-last={s.last || danger} data-pick={g.phase === "gran" && (g.gran?.a === s.id || g.gran?.b === s.id)} data-testid="jars-shelf" data-seat={s.id} data-alb={`jar-shelf-${s.id}`} style={{ width: u(wide) }}>
      <div className="relative" style={{ height: u(h) }}>
        <AnimatePresence>
          {Array.from({ length: n }, (_, i) => (
            <motion.div
              key={i}
              className="absolute bottom-0"
              style={{ width: u(w), height: u(h), zIndex: i }}
              initial={calm ? false : { opacity: 0, y: "-60%" }}
              animate={{ opacity: 1, y: 0, left: `calc(var(--u) * ${1.5 + i * step})` }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.35, delay: g.phase === "deal" ? 0.4 + i * 0.22 : 0.25 }}
            >
              <WrappedJar className="h-full w-full" tint={i * 7 + s.id.length} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className="zk-board" style={{ fontSize: u(rows > 3 ? 3.1 : 3.6) }}>
        <Avatar avatar={p?.avatar ?? 0} size={rows > 3 ? 26 : 32} offline={!p?.connected} />
        <b className="min-w-0 flex-1 truncate">{p?.name ?? "?"}</b>
        {s.last && <span className="zk-last">Остання!</span>}
        <span className="zk-count tabular-nums">{s.hand}</span>
      </div>
    </div>
  );
}

/** Стіл: скатертина кольору смаку, банка, ящик комори й коло зі стрілками */
function Table({ g }: { g: JarPublic }) {
  const t = JAR_TASTES[g.taste];
  const calm = useReducedMotion();
  const e = g.event;
  if (g.top === null) return null;
  const spots = [
    { x: 21, y: 4, r: 7 },
    { x: 13.5, y: 6.5, r: -5 },
    { x: 19, y: 8, r: 4 },
  ];
  return (
    <div className="zk-table" style={{ "--taste": t.color, "--taste-dark": t.dark, "--taste-light": t.light } as CSSProperties} data-alb="jars-table">
      <Cloth dir={g.dir} calm={!!calm} />
      {/* Ящик із загорнутими */}
      <div className="absolute" style={{ left: u(5), bottom: u(18), width: u(19) }} data-testid="jars-stock">
        <Crate n={g.stock} />
      </div>
      {g.under.map((c, i) => {
        const s = spots[(c + i) % 3];
        return <Jar key={c} jar={c} className="absolute" style={{ height: u(16), left: u(38 + s.x - 6 + (i - 1) * 3), bottom: u(18 + s.y), transform: `rotate(${s.r}deg)`, filter: "brightness(.72)" }} />;
      })}
      <motion.div
        key={g.top}
        className="absolute"
        style={{ left: "50%", bottom: u(17), height: u(39), marginLeft: u(-15), width: u(30), transformOrigin: "50% 100%" }}
        initial={calm || e?.kind !== "play" ? false : { opacity: 0, scaleY: 1.12 }}
        animate={{ opacity: 1, scaleY: [1.12, 0.93, 1] }}
        transition={{ delay: e?.kind === "play" ? 0.42 : 0, duration: 0.28, opacity: { delay: e?.kind === "play" ? 0.42 : 0, duration: 0.02 } }}
        data-testid="jars-top"
      >
        <Jar jar={g.top} className="h-full w-full" tag={JARS[g.top].taste === null ? g.taste : null} />
      </motion.div>
      <AnimatePresence>
        {g.owed > 0 && (
          <motion.div key={g.owed} className="zk-owed" initial={{ scale: 0.3, rotate: -20 }} animate={{ scale: 1, rotate: -8 }} exit={{ scale: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.35 }} data-testid="jars-owed">
            +{g.owed}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Cloth({ dir, calm }: { dir: 1 | -1; calm: boolean }) {
  return (
    <svg viewBox="0 0 760 330" className="absolute bottom-0 left-0 w-full" aria-hidden>
      <defs>
        <pattern id="zk-gingham" width="44" height="44" patternUnits="userSpaceOnUse">
          <rect width="44" height="44" fill="var(--taste-light)" />
          <rect width="22" height="44" fill="var(--taste)" opacity=".55" />
          <rect width="44" height="22" fill="var(--taste)" opacity=".55" />
        </pattern>
      </defs>
      <path d="M96 190V330H150V210M664 190V330H610V210" fill="#5a3820" stroke="#24130c" strokeWidth="6" />
      <path d="M20 118Q18 214 44 250Q70 226 104 262Q142 232 186 272Q232 240 282 280Q332 246 380 282Q430 246 478 280Q528 240 574 272Q618 232 656 262Q690 226 716 250Q742 214 740 118Z" fill="url(#zk-gingham)" stroke="#24130c" strokeWidth="6" strokeLinejoin="round" />
      <path d="M20 118Q18 214 44 250Q70 226 104 262Q142 232 186 272Q232 240 282 280Q332 246 380 282Q430 246 478 280Q528 240 574 272Q618 232 656 262Q690 226 716 250Q742 214 740 118Z" fill="#24130c" opacity=".2" />
      <ellipse cx="380" cy="118" rx="360" ry="82" fill="url(#zk-gingham)" stroke="#24130c" strokeWidth="6" />
      <ellipse cx="380" cy="118" rx="360" ry="82" fill="#fff" opacity=".1" />
      {/* Куди йде хід */}
      <g fill="none" stroke="#fbf1da" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" style={{ transform: dir < 0 ? "scaleX(-1)" : undefined, transformOrigin: "380px 118px", transition: "transform .5s" }} data-dir={dir}>
        <g className={calm ? "" : "zk-march"}>
          <path d="M112 152Q74 118 116 86" />
          <path d="M92 88l25-4 6 24" />
          <path d="M648 84Q686 118 644 150" />
          <path d="M668 148l-25 4-6-24" />
        </g>
      </g>
      <ellipse cx="380" cy="142" rx="128" ry="22" fill="#24130c" opacity=".34" />
    </svg>
  );
}

function Crate({ n }: { n: number }) {
  return (
    <div className="relative" style={{ height: u(17) }}>
      {Array.from({ length: Math.min(4, Math.ceil(n / 12)) }, (_, i) => (
        <WrappedJar key={i} tint={i} className="absolute" style={{ height: u(12), left: u(1 + i * 3.4), bottom: u(i % 2 ? 4 : 5) }} />
      ))}
      <svg viewBox="0 0 190 90" className="absolute bottom-0 left-0 w-full" aria-hidden>
        <g fill="#b98148" stroke="#24130c" strokeWidth="5" strokeLinejoin="round">
          <path d="M6 14H184V38H6ZM6 40H184V64H6ZM6 66H184V88H6Z" />
          <path d="M6 10H26V88H6ZM164 10H184V88H164Z" fill="#96632f" />
        </g>
        <text x="95" y="62" textAnchor="middle" fontSize="27" fontWeight="800" fill="#24130c" stroke="none" fontFamily="'Golos Text Variable', sans-serif">
          {n}
        </text>
      </svg>
    </div>
  );
}

/** Банки в польоті: з полиці на стіл або з комори на полицю */
function Flights({ g, box }: { g: JarPublic; box: React.RefObject<HTMLDivElement | null> }) {
  const calm = useReducedMotion();
  const last = useRef(g.event?.n ?? 0);
  const [fly, setFly] = useState<{ id: string; jar: number | null; from: [number, number]; to: [number, number]; delay: number; size: number }[]>([]);
  useLayoutEffect(() => {
    const e = g.event;
    if (!e || e.n === last.current) return;
    last.current = e.n;
    const el = box.current;
    if (!el || calm) return;
    const o = el.getBoundingClientRect();
    const mid = (sel: string): [number, number] => {
      const r = el.querySelector(sel)?.getBoundingClientRect();
      return r ? [r.left + r.width / 2 - o.left, r.top + r.height / 2 - o.top] : [o.width / 2, o.height / 2];
    };
    const shelf = (id: string) => mid(`[data-seat="${id}"]`);
    const top = mid("[data-testid=jars-top]");
    const stock = mid("[data-testid=jars-stock]");
    const list: typeof fly = [];
    if (e.kind === "play" && e.jar !== null) {
      list.push({ id: `${e.n}`, jar: e.jar, from: shelf(e.by), to: top, delay: 0, size: 39 });
      if (JARS[e.jar].n === "treat") g.seats.filter((s) => s.id !== e.by).forEach((s, i) => list.push({ id: `${e.n}-${s.id}`, jar: null, from: stock, to: shelf(s.id), delay: 0.5 + i * 0.09, size: 13 }));
    } else if (e.kind === "take" || e.kind === "caught")
      for (let i = 0; i < Math.min(e.count, 8); i++) list.push({ id: `${e.n}-${i}`, jar: null, from: stock, to: shelf(e.by), delay: i * 0.1, size: 13 });
    setFly(list);
    const t = setTimeout(() => setFly([]), 1800);
    return () => clearTimeout(t);
  }, [g.event?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {fly.map((f) => (
        <motion.div
          key={f.id}
          className="absolute top-0 left-0"
          initial={{ x: f.from[0], y: f.from[1], scale: f.jar === null ? 1 : 0.4, opacity: 0 }}
          animate={{ x: f.to[0], y: [f.from[1], Math.min(f.from[1], f.to[1]) - 40, f.to[1]], scale: 1, opacity: [0, 1, 1, 0], rotate: [0, f.to[0] > f.from[0] ? 14 : -14, 0] }}
          transition={{ duration: 0.45, delay: f.delay, ease: "easeInOut", opacity: { duration: 0.47, delay: f.delay, times: [0, 0.05, 0.97, 1] } }}
        >
          <div style={{ height: u(f.size), width: u(f.size / 1.3), transform: "translate(-50%, -50%)" }}>{f.jar === null ? <WrappedJar className="h-full w-full" /> : <Jar jar={f.jar} className="h-full w-full" />}</div>
        </motion.div>
      ))}
    </div>
  );
}

/** Табличка під столом: що щойно сталось і чий хід */
function Caption({ g, byId }: { g: JarPublic; byId: ById }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  const name = (id: string | null) => byId.get(id ?? "")?.name ?? "?";
  const e = g.event;
  const top = g.top === null ? null : JARS[g.top];
  let text = "";
  let hot = false;
  if (g.phase === "deal") text = g.round > 1 ? `Другий раунд, бали подвійні. Банок кожному: ${g.seats[0].hand}` : `Банок кожному: ${g.seats[0].hand}. Розбирайте`;
  else if (g.phase === "shout" && g.shout) {
    text = g.shout.catch ? `${name(g.shout.id)} мовчить! Ловіть!` : `${name(g.shout.id)}: остання банка. Кричи!`;
    hot = true;
  } else if (!g.timer && e) {
    const kind = e.jar === null ? null : JARS[e.jar].n;
    if (e.kind === "caught") text = `${name(e.to)} ловить мовчання. ${name(e.by)} бере дві`;
    else if (e.kind === "safe") text = `${name(e.by)}: «Остання!»`;
    else if (e.kind === "take") text = `${name(e.by)} бере ${e.count === 1 ? "банку" : `банок: ${e.count}`}`;
    else if (e.kind === "play") {
      if (e.jump) text = `${name(e.by)} лізе без черги!`;
      else if (kind === "skip") text = `Кришка! Пропускає ${name(e.to)}`;
      else if (kind === "turn") text = "Перекрут! Хід іде в інший бік";
      else if (kind === "treat") text = `${name(e.by)} пригощає: усім по банці`;
      else if (kind === "draft") text = "Протяг! Полиці їдуть до сусіда";
      else if (kind === "gran" || kind === "two") text = `Несуть банок: ${e.count}. Кому? ${name(e.to)}`;
      else if (kind === "mix") text = `${name(e.by)} замовляє: ${JAR_TASTES[g.taste].title}`;
      else text = `${name(e.by)} ставить банку`;
    }
  } else if (g.phase === "play" && g.turn && top) {
    if (g.owed) text = `${name(g.turn)}: +${g.owed}! Відбий або бери`;
    else text = `${name(g.turn)}: ${JAR_TASTES[g.taste].title}${typeof top.n === "number" ? ` або\u00a0${top.n}` : top.taste === null ? "" : ` або «${JAR_KINDS[top.n].title}»`}`;
  }
  if (!text) return null;
  const clock = active && g.phase === "play" && (seconds <= 10 || g.hurry > 0);
  return (
    <div className="zk-caption" data-hot={hot} data-testid="jars-caption">
      {g.phase === "play" && g.timer && !g.owed && <Fruit taste={g.taste} style={{ width: "1.35em", height: "1.35em", flex: "none" }} />}
      <span className="min-w-0 text-center">{text}</span>
      {g.hurry > 0 && g.phase === "play" && <span className="zk-hurry">Хутчіш!</span>}
      {clock && <Clock g={g} seconds={seconds} />}
    </div>
  );
}

function GranVisit({ g, byId }: { g: JarPublic; byId: ById }) {
  const m = GRAN_MOODS[g.gran!.mood];
  const calm = useReducedMotion();
  const name = (id: string | null) => byId.get(id ?? "")?.name ?? "?";
  const taste = g.gran!.taste === null ? null : JAR_TASTES[g.gran!.taste];
  const text = m.text.replace("{t}", taste?.title ?? "").replace("{s}", taste?.title ?? "").replace("{a}", name(g.gran!.a)).replace("{b}", name(g.gran!.b));
  return (
    <motion.div className="absolute inset-0 z-20" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-testid="jars-gran">
      <div className="zk-dim" />
      <motion.div className="absolute" style={{ left: "50%", bottom: 0, width: u(60), marginLeft: u(-30) }} initial={calm ? false : { y: "70%", rotate: -5 }} animate={{ y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 130, damping: 15 }}>
        <Gran mood={g.gran!.mood === "hurry" || g.gran!.mood === "share" ? "stern" : "happy"} className="w-full" />
      </motion.div>
      <motion.div className="zk-bubble" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.35, type: "spring", stiffness: 220, damping: 16 }}>
        {g.gran!.taste !== null && <Fruit taste={g.gran!.taste} style={{ width: "3.6em", flex: "none" }} />}
        <div className="min-w-0">
          <h2>{m.title}</h2>
          <p>{text}</p>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ---------- Пояснення й підсумок ----------

const EXTRA: [JarKind, number | null][] = [["skip", 0], ["turn", 1], ["two", 2], ["treat", 3], ["mix", null], ["gran", null], ["draft", null]];

function Intro({ g }: { g: JarPublic }) {
  const step = (i: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.3 + i * 0.8 } });
  const jar = (n: number | JarKind, t: number | null, h = 18.5) => <Jar jar={jarOf(n, t)} style={{ height: u(h) }} />;
  return (
    <motion.div {...phaseIn} className="absolute inset-0 flex flex-col items-center justify-center" style={{ gap: u(2.2), padding: `0 ${u(8)} ${u(2)}` }} data-testid="jars-intro">
      <h1 className="zk-title" style={{ fontSize: u(8.6) }}>
        Закрутки
      </h1>
      <div className="grid w-full grid-cols-3" style={{ gap: u(3) }}>
        <motion.div {...step(0)} className="zk-paper">
          <div className="zk-row">
            {jar(7, 0)}
            <i>→</i>
            {jar(3, 0)}
            <i>/</i>
            {jar(7, 2)}
          </div>
          <h3>Став схожу</h3>
          <p>Той самий смак або те саме число. Першим спорожни свою полицю</p>
        </motion.div>
        <motion.div {...step(1)} className="zk-paper">
          <div className="zk-row">
            {[0, 1, 2].map((i) => (
              <WrappedJar key={i} tint={i} style={{ height: u(18.5), marginLeft: i ? u(-5) : 0 }} />
            ))}
          </div>
          <h3>Нема схожої? Бери</h3>
          <p>Одну з комори. Пасує, то став одразу. Ні, то ходить сусід</p>
        </motion.div>
        <motion.div {...step(2)} className="zk-paper">
          <div className="zk-row">
            {jar(5, 3)}
            <span className="zk-last" style={{ fontSize: u(6) }}>
              Остання!
            </span>
          </div>
          <h3>Кричи вчасно</h3>
          <p>Лишилась одна банка? Тисни «Остання!». Спіймають на мовчанні — візьмеш дві</p>
        </motion.div>
      </div>
      <motion.div {...step(3)} className="zk-paper zk-extra">
        {EXTRA.map(([k, t]) => (
          <div key={k}>
            {jar(k, t, 14)}
            <b>{JAR_KINDS[k].title}</b>
            <span>{JAR_KINDS[k].text}</span>
          </div>
        ))}
      </motion.div>
      {g.mode !== "main" && (
        <motion.p {...step(4)} className="zk-note">
          {g.mode === "calm" ? "Тиха комора: бабуся не заходить, добавку далі не перекинеш" : "Бабуся лютує: маєш точно таку банку, як на столі, — лізь без черги!"}
        </motion.p>
      )}
    </motion.div>
  );
}

function Round({ g, byId }: { g: JarPublic; byId: ById }) {
  const first = g.board[0];
  const clean = first?.left === 0;
  const h = Math.min(11.5, 68 / g.board.length);
  return (
    <motion.div {...phaseIn} className="absolute inset-0 flex items-end justify-center" data-testid="jars-round">
      <div className="zk-dim" />
      <Gran mood="happy" className="relative shrink-0" style={{ width: u(58), marginRight: u(-4) }} />
      <div className="zk-paper relative z-10 self-center" style={{ width: u(104), padding: `${u(3)} ${u(4)}` }}>
        <h2 className="zk-title zk-title-dark truncate" style={{ fontSize: u(5.6) }}>
          {clean ? `Порожня полиця: ${byId.get(first.id)?.name ?? "?"}` : "Бабуся зачиняє комору"}
        </h2>
        <p style={{ fontSize: u(2.9), marginBottom: u(1.4) }}>{g.round < g.rounds ? "Наступна полиця дорожча вдвічі. Першою ходить найповніша" : "Комору зачинено. Рахуємо банки"}</p>
        <div className="flex flex-col" style={{ gap: u(0.8) }}>
          {g.board.map((b, i) => {
            const p = byId.get(b.id);
            const n = Math.min(b.left, 22);
            const w = (h - 1) / 1.3;
            return (
              <motion.div key={b.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.15 }} className="zk-line" data-win={b.left === 0} style={{ height: u(h - 0.8), fontSize: u(Math.min(3.8, h * 0.42)) }}>
                <Avatar avatar={p?.avatar ?? 0} size={h > 8 ? 40 : 30} />
                <b className="truncate" style={{ width: u(33) }}>
                  {p?.name ?? "?"}
                </b>
                <span className="relative h-full min-w-0 flex-1">
                  {b.left === 0 ? (
                    <em className="flex h-full items-center">усе роздано!</em>
                  ) : (
                    Array.from({ length: n }, (_, k) => <WrappedJar key={k} tint={k} className="absolute" style={{ height: u(h - 2), bottom: u(0.4), left: u(k * Math.min(w * 0.75, (31 - w) / Math.max(1, n - 1))) }} />)
                  )}
                </span>
                <span className="tabular-nums" style={{ width: u(5), textAlign: "right" }}>
                  {b.left}
                </span>
                <b className="tabular-nums" style={{ width: u(12), textAlign: "right", color: "#8c1c26" }}>
                  +{b.points}
                </b>
              </motion.div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}

function useSounds(g: JarPublic | null) {
  const prev = useRef<JarPublic | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = g;
    if (!g || !p) return;
    const e = g.event;
    if (e && e.n !== p.event?.n) {
      const kind = e.jar === null ? null : JARS[e.jar].n;
      if (e.kind === "play") {
        setTimeout(() => sfx.jar(), 430);
        if (kind === "skip") setTimeout(() => sfx.metalDrop(0.4), 560);
        else if (kind === "turn") setTimeout(() => sfx.rewind(0.6), 500);
        else if (kind === "draft") setTimeout(() => sfx.whoosh(), 500);
        else if (kind === "gran") setTimeout(() => sfx.surprise(), 520);
        else if (kind === "two" || kind === "treat") setTimeout(() => sfx.plop(), 560);
        if (e.jump) sfx.whoosh();
      } else if (e.kind === "take") for (let i = 0; i < Math.min(6, e.count); i++) setTimeout(() => sfx.jar(0.5), 380 + i * 110);
      else if (e.kind === "caught") sfx.wrong();
      else if (e.kind === "safe") sfx.ding();
    }
    if (g.phase !== p.phase) {
      if (g.phase === "deal") for (let i = 0; i < 7; i++) setTimeout(() => sfx.jar(0.6), 500 + i * 220);
      if (g.phase === "shout") sfx.gong();
      if (g.phase === "gran") {
        sfx.creak();
        setTimeout(() => sfx.pickup(), 500);
      }
      if (g.phase === "round") {
        sfx.fanfare();
        burst({ x: 0.55, y: 0.35, power: 0.8 });
      }
    }
  }, [g]);
}
