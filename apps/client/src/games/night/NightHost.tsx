import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  NIGHT_OMENS,
  NIGHT_POINTS,
  NIGHT_ROOMS,
  NIGHT_SPARKS,
  nightClock,
  type NightPublic,
} from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { phaseIn } from "../../lib/phase";
import { useNarration } from "../../lib/speech";
import { nightLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { sfx } from "../../lib/sfx";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import type { HostGameProps } from "../types";
import { Candle, Defs, Door, Face, Gapka, Hut, MaraShape, Rune, u } from "./art";
import { Papers, TrialStage, type ById } from "./TrialTv";
import { YardTv } from "./Yard";
import { useNightAmbience } from "./ambience";
import "./night.css";

export function NightHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<NightPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? nightLine(g, byId) : null);
  useHostSounds(g);
  useNightAmbience(!!g && g.phase !== "final");
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const yard = g.phase === "plan" || g.phase === "move";
  return (
    <>
    <div className="nt-night" aria-hidden />
    <div className="nt nt-tv -mx-6 -mb-6 lg:-mx-12 lg:-mb-8" data-testid="night">
      <Defs />
      {!yard && <Hut watcher={g.hour % 2 === 0} bare={g.phase === "trial" || g.phase === "question" || g.phase === "reveal" || !!g.verdict} />}
      <div className="nt-in">
        <Top g={g} byId={byId} />
        <motion.div key={stageKey(g)} {...phaseIn} className="nt-stage">
          {g.phase === "intro" && <Intro />}
          {(g.phase === "doors" || g.phase === "enter") && <Doors g={g} byId={byId} />}
          {(g.phase === "question" || g.phase === "reveal") && <Question g={g} byId={byId} />}
          {g.phase === "trial" && <TrialStage g={g} byId={byId} players={players} />}
          {g.phase === "verdict" && <Verdict g={g} byId={byId} players={players} />}
          {g.phase === "yardIntro" && <YardIntro />}
          {yard && <YardTv g={g} players={players} />}
        </motion.div>
        {!yard && g.phase !== "verdict" && <Table g={g} players={players} />}
      </div>
    </div>
    </>
  );
}

function stageKey(g: NightPublic) {
  if (g.phase === "question" || g.phase === "reveal") return `q-${g.hour}-${g.question?.number}`;
  if (g.phase === "plan" || g.phase === "move") return "yard";
  if (g.phase === "enter") return `enter-${g.hour}`;
  return `${g.phase}-${g.hour}-${g.trial?.stage ?? ""}`;
}

function useHostSounds(g: NightPublic | null) {
  const key = g ? `${g.phase}-${g.hour}-${g.question?.number}-${g.trial?.stage}-${g.yard?.turn}` : "";
  useEffect(() => {
    if (!g) return;
    once(`night-snd-${key}`, () => {
      if (g.phase === "intro") sfx.knock();
      if (g.phase === "doors") sfx.gong();
      if (g.phase === "enter") sfx.creak();
      if (g.phase === "reveal") sfx.ding();
      if (g.phase === "verdict") (Object.keys(g.verdict?.burned ?? {}).length ? sfx.snuff() : sfx.pickup());
      if (g.phase === "yardIntro") sfx.rooster();
      if (g.phase === "move") sfx.creak();
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Верхній рядок: котра година, де ми, скільки лишилось часу — ґнотом, що догорає */
function Top({ g, byId }: { g: NightPublic; byId: ById }) {
  const yard = g.yard;
  const info = g.room && !yard && g.phase !== "doors" && g.phase !== "enter" ? NIGHT_ROOMS[g.room] : null;
  const timed = ["doors", "question", "plan"].includes(g.phase) || (g.phase === "trial" && g.trial!.kind !== "candle" && g.trial!.stage !== "search");
  return (
    <div className="flex shrink-0 items-center" style={{ gap: u(3), height: u(7.5) }}>
      {g.phase !== "intro" && (
        <span className="nt-h2 tabular-nums" style={{ fontSize: u(6.6), color: "var(--wax)" }}>
          {yard ? "Світає" : nightClock(g.hour)}
        </span>
      )}
      {info && (
        <span className="nt-cap truncate">
          {info.title}
          {g.question && `, ${g.question.number} з ${g.question.total}`}
        </span>
      )}
      {yard && g.phase !== "yardIntro" && (
        <span className="nt-cap">{yard.turns - yard.turn > 0 ? `До перших півнів ходів: ${yard.turns - yard.turn + (g.phase === "plan" ? 1 : 0)}` : "Останній хід"}</span>
      )}
      {g.omen && info && (
        <span className="nt-s nt-red font-bold whitespace-nowrap">
          {NIGHT_OMENS[g.omen].title}
          {g.marked && `: ${byId.get(g.marked)?.name}`}
        </span>
      )}
      {timed && <Wick g={g} />}
    </div>
  );
}

function Wick({ g }: { g: NightPublic }) {
  const { seconds, fraction } = useCountdown(g.timer, g.serverNow);
  const last = useRef(0);
  useEffect(() => {
    if (seconds !== last.current && seconds > 0 && seconds <= 5) sfx.heartbeat(0.22);
    last.current = seconds;
  }, [seconds]);
  const hot = seconds <= 5;
  return (
    <span className="ml-auto flex items-center" style={{ gap: u(1.6), flex: `0 1 ${u(58)}` }} data-testid="wick">
      <span className="relative flex-1" style={{ height: u(0.7), background: "#ffffff14" }}>
        <span className="absolute inset-y-0 left-0" style={{ width: `${fraction * 100}%`, background: "#a98a57", transition: "width .22s linear" }}>
          <span className="absolute rounded-full" style={{ right: u(-0.9), top: u(-0.7), width: u(2), height: u(2), background: "#fff4cf", boxShadow: `0 0 ${u(2)} ${u(1)} ${hot ? "#e0563a" : "#f2a93b"}` }} />
        </span>
      </span>
      <span className={`nt-h3 text-right tabular-nums ${hot ? "nt-red" : ""}`} style={{ width: u(6.5) }}>
        {seconds}
      </span>
    </span>
  );
}

/** Стіл унизу: свічка кожного. Зрідка свічок на одну більше, ніж гостей */
function Table({ g, players }: { g: NightPublic; players: PlayerView[] }) {
  const done = new Set(g.done);
  const waits = g.phase === "doors" || g.phase === "question" || (g.phase === "trial" && !["hush", "spin", "keys"].includes(g.trial!.kind) && g.trial!.stage !== "search");
  const extra = useExtraGuest(g);
  const small = g.phase === "trial" || g.phase === "question" || g.phase === "reveal";
  return (
    <div className="flex shrink-0 items-end justify-center" style={{ gap: u(players.length > 6 ? 3.4 : 5), height: u(small ? 15 : 18) }}>
      {players.map((p, i) => {
        const flames = g.flames[p.id] ?? 0;
        return (
          <div key={p.id} className="flex items-end" style={{ gap: u(0.6) }} data-flames={flames}>
            <Candle flames={flames} size={small ? 14 : 17} seed={i} />
            <div className="flex flex-col items-center" style={{ gap: u(0.4) }}>
              <span className={`relative ${flames ? "" : "nt-float"}`}>
                <Face p={p} size={small ? 7 : 8} ghost={!flames} style={{ outline: waits && done.has(p.id) ? `${u(0.45)} solid var(--flame)` : undefined }} />
                {g.garlic.includes(p.id) && <Garlic />}
              </span>
              <span className="nt-s truncate text-center font-bold" style={{ maxWidth: u(17), fontSize: u(2.4), color: flames ? "var(--bone)" : "var(--mist)" }}>
                {p.name}
              </span>
            </div>
          </div>
        );
      })}
      {extra && (
        <div className="flex items-end" style={{ gap: u(0.6), opacity: 0.8 }} aria-hidden>
          <Candle flames={1} size={small ? 14 : 17} seed={9} />
          <svg viewBox="0 0 60 70" style={{ width: u(9), height: u(10.5) }}>
            <path d="M4 70Q8 44 22 40Q12 30 14 18Q20 2 32 2Q46 4 46 20Q46 32 38 40Q54 44 56 70z" fill="#020303" />
            <circle cx="25" cy="20" r="1.800" fill="#fff" />
            <circle cx="35" cy="20" r="1.800" fill="#fff" />
          </svg>
        </div>
      )}
    </div>
  );
}

/** Зайвий гість: кілька секунд сидить за столом і зникає. Ніхто його не запрошував */
function useExtraGuest(g: NightPublic) {
  const [here, setHere] = useState(false);
  const key = `${g.phase}-${g.hour}`;
  useEffect(() => {
    setHere(false);
    if (!(g.phase === "doors" || g.phase === "enter") || g.hour < 3 || (g.hour * 7 + g.doors.length) % 2) return;
    const a = setTimeout(() => setHere(true), 3200);
    const b = setTimeout(() => setHere(false), 6400);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return here;
}

export function Garlic() {
  return (
    <svg viewBox="0 0 40 44" className="absolute" style={{ right: u(-2), bottom: u(-0.6), width: u(4.2) }} aria-label="часник">
      <path d="M20 4q-2 8 -8 13Q2 24 6 34q5 8 14 6q9 2 14 -6q4 -10 -6 -17Q22 12 20 4z" fill="#f3ead4" stroke="#5b4a34" strokeWidth="2.500" />
      <path d="M20 14V39M13 20q-4 9 0 18M27 20q4 9 0 18" stroke="#a98a57" strokeWidth="1.800" fill="none" />
    </svg>
  );
}

function Intro() {
  return (
    <div className="flex flex-1 items-center justify-center" style={{ minHeight: 0, gap: u(6) }}>
      <Gapka size={50} />
      <div style={{ maxWidth: u(96) }}>
        <h1 className="nt-h1" style={{ fontSize: u(12) }}>
          До перших півнів
        </h1>
        <div className="nt-p" style={{ display: "grid", gap: u(1.7), marginTop: u(3.4) }}>
          <p>Гапка впустила вас переночувати. У кожного свічка на три вогники.</p>
          <p>Щогодини ви обираєте двері. Схибили за ними — вогник гасне.</p>
          <p>Згасли всі три — ви дух. Духи грають далі: двічі впораються й повернуться.</p>
          <p className="nt-flame">Під ранок треба перейти подвір'я. Там хтось ходить.</p>
        </div>
      </div>
    </div>
  );
}

const ROMAN = ["I", "II", "III"];

function Doors({ g, byId }: { g: NightPublic; byId: ById }) {
  const opened = g.phase === "enter" ? g.opened : null;
  if (opened !== null && g.room) {
    const info = NIGHT_ROOMS[g.room];
    const omen = g.omen ? NIGHT_OMENS[g.omen] : null;
    return (
      <div className="flex flex-1 items-center justify-center" style={{ minHeight: 0, gap: u(7) }}>
        <OpenDoor n={opened} />
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9, duration: 0.5 }} style={{ maxWidth: u(98) }}>
          <p className="nt-cap">{info.place}</p>
          <h2 className="nt-h1" style={{ fontSize: u(info.title.length > 14 ? 9 : 11.5) }} data-testid="night-room">
            {info.title}
          </h2>
          <p className="nt-p" style={{ marginTop: u(2.2), fontSize: u(3.9) }}>
            {info.rule}
          </p>
          {omen && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.4, duration: 0.4 }} className="nt-p" style={{ marginTop: u(2.6), paddingTop: u(2), borderTop: "1px solid #a3271f" }}>
              <b className="nt-red">
                {omen.title}
                {g.marked && `: ${byId.get(g.marked)?.name}`}.
              </b>{" "}
              {g.marked ? "Встоїть — потрійні бали, схибить — мінус два вогники." : omen.text}
            </motion.p>
          )}
        </motion.div>
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-between" style={{ minHeight: 0 }}>
      <h2 className="nt-h2" style={{ fontSize: u(6) }}>
        {g.hour === 1 ? "Троє дверей. Послухайте й оберіть" : "Котрі двері цього разу?"}
      </h2>
      <div className="flex items-end justify-center" style={{ gap: u(9) }}>
        {g.doors.map((d, i) => {
          const who = Object.entries(g.votes).filter(([, v]) => v === i);
          return (
            <div key={i} className="flex flex-col items-center" style={{ width: u(43), gap: u(1.4) }}>
              <Door number={ROMAN[i]} width={21.5} />
              <p className="nt-p text-center" style={{ fontSize: u(3), minHeight: u(8), fontStyle: "italic" }}>
                {d.sound}
              </p>
              <div className="flex justify-center" style={{ height: u(5), gap: u(0.4) }}>
                {who.map(([id]) => (
                  <motion.span key={id} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                    <Face p={byId.get(id)} size={4.8} ghost={!g.flames[id]} />
                  </motion.span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Спершу двері зачинені, а тоді відчиняються — щоб рух було видно */
function OpenDoor({ n }: { n: number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setOpen(true), 60);
    return () => clearTimeout(id);
  }, []);
  return <Door open={open} eyes number={ROMAN[n]} width={35} />;
}

function Question({ g, byId }: { g: NightPublic; byId: ById }) {
  const q = g.question!;
  const reveal = g.phase === "reveal";
  const dark = g.room === "dark" && !reveal;
  return (
    <div className="flex flex-1 flex-col" style={{ minHeight: 0, gap: u(2.2) }}>
      <div className="nt-paper flex flex-col justify-center text-center" style={{ padding: `${u(2.4)} ${u(6)} ${u(3)}`, flex: "1 1 0", minHeight: 0, opacity: dark ? 0.8 : 1 }}>
        <p className="nt-p nt-dim font-bold" style={{ marginBottom: u(1) }}>{q.category}</p>
        <p className="nt-h2" style={{ fontSize: u(q.text.length > 90 ? 5.4 : q.text.length > 50 ? 6.6 : 8.4) }}>
          {q.text}
        </p>
      </div>
      <Torch on={dark}>
        <div className="grid grid-cols-2" style={{ gap: u(1.8) }}>
          {q.options.map((o, i) => {
            const right = reveal && q.correct === i;
            const who = Object.entries(g.picks).filter(([, p]) => p === i);
            return (
              <div
                key={i}
                className="nt-plank flex items-center"
                style={{ padding: `${u(1.6)} ${u(2.6)}`, gap: u(2.2), minHeight: u(12.5), opacity: reveal && !right ? 0.38 : 1, transition: "opacity .3s", ...(right ? { background: "linear-gradient(180deg,#f7c66e,#d98a24)", color: "#1d1206", borderColor: "#ffe7b5" } : {}) }}
              >
                <Rune i={i} size={5} dark={right} />
                <span className="flex-1 font-bold" style={{ fontSize: u(o.length > 26 ? 3.5 : 4.4), lineHeight: 1.12 }}>
                  {o}
                </span>
                <span className="flex" style={{ gap: u(0.3) }}>
                  {who.map(([id]) => (
                    <Face key={id} p={byId.get(id)} size={5} ghost={!g.flames[id]} />
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      </Torch>
      {g.haunts.length > 0 && (
        <div className="nt-s flex justify-center" style={{ gap: u(4), color: "#b9d2c8" }} data-testid="haunts">
          {g.haunts.map(([ghost, prey]) => (
            <span key={ghost}>
              {byId.get(ghost)?.name} лякає: {byId.get(prey)?.name}
              {reveal && g.picks[prey] !== q.correct && ` (+${NIGHT_POINTS.haunt})`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Ліхтар у темряві: промінь блукає варіантами, інколи блимає */
function Torch({ on, children }: { on: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    let raf = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      const t = (now - t0) / 1000;
      const x = 50 + 46 * Math.sin(t * 0.83);
      const y = 50 + 44 * Math.sin(t * 1.31 + 0.8);
      const lit = Math.sin(t * 2.3) * Math.sin(t * 7.1) > 0.82 ? 0.15 : 1;
      const mask = `radial-gradient(ellipse 34% 74% at ${x}% ${y}%, rgb(0 0 0 / ${lit}) 45%, transparent 100%)`;
      el.style.maskImage = mask;
      el.style.webkitMaskImage = mask;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      el.style.maskImage = "";
      el.style.webkitMaskImage = "";
    };
  }, [on]);
  return (
    <div style={{ background: on ? "#030404" : undefined }}>
      <div ref={ref}>{children}</div>
    </div>
  );
}

function Verdict({ g, byId, players }: { g: NightPublic; byId: ById; players: PlayerView[] }) {
  const v = g.verdict!;
  const [after, setAfter] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setAfter(true), 1100);
    return () => clearTimeout(id);
  }, []);
  const burned = Object.keys(v.burned);
  const title = v.died.length
    ? `${v.died.length > 1 ? "Згасли" : "Згасла свічка"}: ${v.died.map((id) => byId.get(id)?.name).join(", ")}`
    : v.revived.length
      ? `З того світу: ${v.revived.map((id) => byId.get(id)?.name).join(", ")}`
      : burned.length
        ? "Комусь стало темніше"
        : "Усі свічки горять";
  const d = g.trial?.double;
  const wide = players.length <= 5;
  return (
    <div className="flex flex-1 flex-col items-center justify-evenly text-center" style={{ minHeight: 0 }}>
      <div>
        <h2 className="nt-h2">{title}</h2>
        {v.note && <p className="nt-p nt-dim" style={{ marginTop: u(1) }}>{v.note}.</p>}
      </div>
      {d && <Papers entries={d.entries.filter((e) => e.id === d.who || players.length <= 4)} byId={byId} g={g} who={d.who} />}
      <div className="flex w-full items-stretch justify-center" style={{ gap: u(1.6) }}>
        {players.map((p, i) => {
          const lost = v.burned[p.id] ?? 0;
          const back = v.revived.includes(p.id);
          const flames = g.flames[p.id] ?? 0;
          const before = back ? 0 : flames + lost;
          const passed = v.passed.includes(p.id);
          const state = v.died.includes(p.id)
            ? "тепер дух"
            : back
              ? "знову серед живих"
              : v.saved.includes(p.id)
                ? "часник уберіг"
                : v.pardoned === p.id
                  ? "Гапка змилувалась"
                  : lost
                    ? `мінус ${lost === 1 ? "вогник" : "два вогники"}`
                    : !flames
                      ? `іскор: ${g.sparks[p.id] ?? 0} з ${NIGHT_SPARKS}`
                      : passed
                        ? "горить рівно"
                        : "обійшлося";
          return (
            <div key={p.id} className="flex min-w-0 flex-1 flex-col items-center" style={{ maxWidth: u(wide ? 32 : 24), padding: `${u(1.6)} ${u(1)}`, gap: u(0.9), background: lost ? "linear-gradient(180deg, transparent, #5d151099)" : back ? "linear-gradient(180deg, transparent, #8a5a1a80)" : undefined }}>
              <div className="flex items-end" style={{ gap: u(0.6) }}>
                <Candle flames={after ? flames : before} size={d ? 15 : 21} seed={i} />
                <span className="relative">
                  <Face p={p} size={d ? 7 : 9.5} ghost={after ? !flames : !before} />
                  {g.garlic.includes(p.id) && <Garlic />}
                </span>
              </div>
              <span className="nt-p w-full truncate font-bold">{p.name}</span>
              <span className="nt-s nt-dim w-full" style={{ minHeight: u(3.4), overflowWrap: "anywhere" }}>
                {g.room === "hide" && !v.results[p.id] ? "вело його коридором" : v.results[p.id]}
              </span>
              <span className={`nt-s font-bold ${lost || v.died.includes(p.id) ? "nt-red" : back || v.saved.includes(p.id) ? "nt-flame" : ""}`}>{state}</span>
              <span className="nt-h3 nt-flame" style={{ minHeight: u(5) }}>
                {g.gained[p.id] ? `+${g.gained[p.id].toLocaleString("uk")}` : ""}
              </span>
            </div>
          );
        })}
      </div>
      <p className="nt-s nt-dim" style={{ minHeight: u(3.6) }}>
        {v.garlic ? `Найкращий результат: ${byId.get(v.garlic)?.name}. Нагорода — часник, він урятує вогник один раз.` : ""}
      </p>
    </div>
  );
}

function YardIntro() {
  return (
    <div className="flex flex-1 items-center justify-center" style={{ minHeight: 0, gap: u(8) }}>
      <svg viewBox="-34 -46 68 100" style={{ height: u(58) }} aria-hidden>
        <MaraShape />
      </svg>
      <div style={{ maxWidth: u(100) }}>
        <h2 className="nt-h1" style={{ fontSize: u(10.5) }}>
          Дійдіть до воріт
        </h2>
        <div className="nt-p" style={{ display: "grid", gap: u(1.6), marginTop: u(3) }}>
          <p>На подвір'ї темно: видно лише те, що освітлює ваша свічка. Кожен потай планує три кроки, а тоді всі йдуть разом.</p>
          <p>
            <b className="nt-red">Мара</b> йде до найближчого живого й гасить вогник. Коли вона близько, телефон б'ється, мов серце.
          </p>
          <p>
            <b style={{ color: "#cfe0d8" }}>Духи</b> ходять крізь стіни. Торкнувся живого — забрав його свічку, і ви помінялися місцями.
          </p>
          <p className="nt-flame">Хто раніше за ворота, тому більше балів. Заспівають півні — час вийшов.</p>
        </div>
      </div>
    </div>
  );
}
