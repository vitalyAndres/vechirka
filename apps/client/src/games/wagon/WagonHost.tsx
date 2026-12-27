import { useStage } from "../../lib/stage";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AVATARS, WG_CANDLE, WG_THINGS, WG_TRAIN, WG_TRIALS, type WgPublic } from "@vechirka/shared";
import { motion } from "framer-motion";
import { useCountdown, useElapsed, useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { wagonLine } from "../narration";
import { FinalHost } from "../Final";
import type { HostGameProps } from "../types";
import type { Guest, Piece, Theatre } from "./theatre";
import type { FlatTheatre } from "./flat";
import { cue, useTrainAmbience } from "./ambience";
import { Hand } from "./Figure";
import "./wagon.css";

type ById = Map<string, PlayerView>;
export const guestsOf = (g: WgPublic, byId: ById): Guest[] => g.order.map((id) => ({ id, name: byId.get(id)?.name ?? "", color: AVATARS[byId.get(id)?.avatar ?? 0]?.color ?? "#d8733f" }));
export const letter = (i: number) => "АБВГ"[i];

export function WagonHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<WgPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? wagonLine(g, byId) : null);
  useTrainAmbience(!!g && g.phase !== "final", !g || g.phase === "intro" || g.phase === "exit" ? 0 : g.phase === "run" || g.phase === "step" ? 1.6 : g.phase === "brief" ? 0.8 : 1);
  useHostSounds(g);
  useStage(g && g.phase !== "final" ? "wagon" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <div className="wg tv-stage" data-testid="wagon" data-phase={g.phase}>
      <div className={`wg-in ${g.order.length > 5 ? "wg-many" : ""}`}>
        <Scene g={g} byId={byId} paused={!!state.paused} />
        <div className="tv-stage-top">
          <i className="wg-lamp" data-alb="wg-lamp" />
          <Overlay g={g} byId={byId} paused={!!state.paused} />
          <Knocks g={g} byId={byId} />
        </div>
      </div>
    </div>
  );
}

// ---------- Сцена ----------

function Scene({ g, byId, paused }: { g: WgPublic; byId: ById; paused: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef(new Map<string, HTMLElement>());
  const [flat, setFlat] = useState(false);
  const elapsed = useElapsed(g, paused);
  const guests = guestsOf(g, byId);
  const now = useRef({ g, guests, elapsed });
  now.current = { g, guests, elapsed };

  useEffect(() => {
    let gone = false;
    let raf = 0;
    let st: Theatre | FlatTheatre | null = null;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const size = () => {
      const r = box.current?.getBoundingClientRect();
      // Відступ зверху — місце під панеллю: сцена там є, але головне лишається нижче
      if (r && st) st.resize(Math.round(r.width), Math.round(r.height), Math.round(parseFloat(getComputedStyle(box.current!).paddingTop) || 0));
    };
    const ro = new ResizeObserver(size);
    void (async () => {
      let frame: (t: number) => void;
      try {
        if (flat) throw new Error("flat");
        const [{ Theatre }, S, T, M] = await Promise.all([import("./theatre"), import("./scenes"), import("./trials"), import("./more")]);
        if (gone) return;
        const th = (st = new Theatre(canvas.current!, calm));
        th.labels = names.current;
        th.sound = cue;
        const KIND = { doors: T.DoorsPiece, feet: T.FeetPiece, mirror: T.MirrorPiece, oncoming: T.OncomingPiece, tunnel: T.TunnelPiece, glass: T.GlassPiece, tea: T.TeaPiece, signals: T.SignalsPiece, still: M.StillPiece, candle: M.CandlePiece, case: M.CasePiece, push: M.PushPiece, board: M.BoardPiece, faces: M.FacesPiece };
        frame = (t) => {
          const { g, guests, elapsed } = now.current;
          const make = (C: new (st: Theatre, g: WgPublic, guests: Guest[]) => Piece) => () => new C(th, g, guests);
          if (g.phase === "intro") th.show("intro", make(S.Platform));
          else if (g.phase === "ask" || g.phase === "reveal") th.show(`q${g.station}`, make(S.Compartment));
          else if (g.phase === "brief") th.show(`b${g.station}${!!g.run}`, make(S.Corridor));
          else if (g.trial) th.show(`t${g.station}`, make(KIND[g.trial.kind]));
          else if (g.phase === "exit") th.show("exit", make(S.Exit));
          else if (g.run) th.show("run", make(S.Chase));
          const ms = elapsed();
          th.render(t, { g, ms, k: g.timer ? Math.min(1, Math.max(0, ms / g.timer.duration)) : 0, guests });
        };
      } catch (e) {
        if (gone) return;
        // Полотно, що вже пробувало WebGL, двовимірним не стане — беремо нове
        if (!flat) {
          console.warn("Без WebGL: малюємо просто", e);
          return setFlat(true);
        }
        const { FlatTheatre } = await import("./flat");
        if (gone) return;
        const fl = (st = new FlatTheatre(canvas.current!));
        fl.labels = names.current;
        fl.sound = cue;
        frame = (t) => {
          const { g, guests, elapsed } = now.current;
          const ms = elapsed();
          fl.render(t, { g, ms, k: g.timer ? Math.min(1, Math.max(0, ms / g.timer.duration)) : 0, guests });
        };
      }
      (window as unknown as { __wagon?: unknown }).__wagon = st;
      const q = localStorage.getItem("vk.wagon.gfx");
      if (q && "locked" in st) {
        st.locked = true;
        st.px = q === "low" ? 0.55 : 1;
      }
      ro.observe(box.current!);
      size();
      const loop = (t: number) => {
        raf = requestAnimationFrame(loop);
        frame(t);
      };
      raf = requestAnimationFrame(loop);
    })();
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      st?.dispose();
    };
  }, [flat]);

  const mirror = g.trial?.kind === "mirror" && g.phase !== "brief";
  const m = g.trial?.kind === "mirror" ? g.trial : null;
  const faces = g.trial?.kind === "faces" && g.phase !== "brief";
  const put = (id: string) => (el: HTMLElement | null) => void (el ? names.current.set(id, el) : names.current.delete(id));
  return (
    <div ref={box} className="tv-stage-box">
      <canvas key={flat ? "2d" : "gl"} ref={canvas} className="absolute inset-0 h-full w-full" />
      {guests.map((p) => (
        <span key={p.id} ref={put(p.id)} className={`wg-tag ${g.alive[p.id] || g.dead.includes(p.id) ? "" : "wg-tag-ghost"} ${(g.phase === "ask" || (g.phase === "trial" && (g.trial?.kind === "board" || g.trial?.kind === "case"))) && g.done.includes(p.id) ? "wg-tag-done" : ""}`} style={{ "--c": p.color } as React.CSSProperties}>
          {p.name}
          {g.phase === "reveal" && g.question && <b className={g.question.picks[p.id] === g.question.correct ? "wg-ok" : "wg-no"}>{g.question.picks[p.id] === undefined ? "—" : letter(g.question.picks[p.id])}</b>}
        </span>
      ))}
      {mirror &&
        Array.from({ length: 8 }, (_, i) => (
          <span key={i} ref={put(`m${i}`)} className={`wg-num ${m!.found && m!.wrong === i ? "wg-num-hot" : ""}`}>
            {i + 1}
          </span>
        ))}
      {faces &&
        Array.from({ length: 6 }, (_, i) => (
          <span key={`f${i}`} ref={put(`f${i}`)} className="wg-num">
            {i + 1}
          </span>
        ))}
    </div>
  );
}

// ---------- Написи поверх ----------

/** Чи минула вже частка фази: одна зміна стану замість лічби щокадру */
function useAfter(g: WgPublic, paused: boolean, part: number) {
  const elapsed = useElapsed(g, paused);
  const key = `${g.phase}|${g.timer?.endsAt}`;
  const [on, setOn] = useState("");
  useEffect(() => {
    if (!g.timer || paused) return;
    const left = g.timer.duration * part - elapsed();
    const id = setTimeout(() => setOn(key), Math.max(0, left));
    return () => clearTimeout(id);
  }, [key, paused]);
  return on === key;
}

function Overlay({ g, byId, paused }: { g: WgPublic; byId: ById; paused: boolean }) {
  switch (g.phase) {
    case "intro":
      return <Intro />;
    case "ask":
    case "reveal":
      return <Question g={g} />;
    case "brief":
      return g.trial ? <Brief key={g.station} g={g} byId={byId} /> : <BriefRun g={g} byId={byId} />;
    case "trial":
      return <TrialHud g={g} />;
    case "verdict":
      return <Verdict key={g.station} g={g} byId={byId} paused={paused} />;
    case "run":
    case "step":
      return <RunHud g={g} byId={byId} paused={paused} />;
    case "exit":
      return <ExitTitle g={g} byId={byId} />;
    default:
      return null;
  }
}

function Intro() {
  return (
    <motion.div {...phaseIn} className="wg-intro">
      <p className="wg-over">Рейсу немає в розкладі</p>
      <h1 className="wg-title">Останній вагон</h1>
      <div className="wg-rules">
        <p>
          <b>Відповідайте.</b> Хто помилився, іде в сусідній вагон на випробування
        </p>
        <p>
          <b>Не вижили?</b> Їдьте безбілетником: відповідайте далі, ставте на чужу смерть, гупайте в шибку
        </p>
        <p>
          <b>Наприкінці біжіть.</b> Темрява їсть вагони з хвоста, а вийде лише одна людина. З квитком. Байдуже, чиїм
        </p>
      </div>
    </motion.div>
  );
}

function Question({ g }: { g: WgPublic }) {
  const q = g.question!;
  const told = g.phase === "reveal";
  return (
    <motion.div key={g.station} {...phaseIn} className="wg-ask">
      <div className="wg-plate" data-testid="wg-question">
        <span className="wg-stop">
          Перегін {g.station} з {g.stations}
        </span>
        <span className="wg-cat">{q.category}</span>
        <p className={`wg-q ${q.text.length > 110 ? "wg-q-s" : q.text.length > 70 ? "wg-q-m" : ""}`}>{q.text}</p>
      </div>
      {!told && <Clock g={g} />}
      {g.back.length > 0 && !told && <p className="wg-back">Пасажирів забракло. Квитки повернуто</p>}
      <div className="wg-options">
        {q.options.map((o, i) => (
          <div key={i} className={`wg-ticket ${told ? (i === q.correct ? "wg-ticket-ok" : "wg-ticket-no") : ""}`}>
            <b>{letter(i)}</b>
            <span className={o.length > 34 ? "wg-small" : ""}>{o}</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

/** Годинник провідниці: циферблат без цифр, стрілка йде до риски */
function Clock({ g }: { g: WgPublic }) {
  const { seconds, fraction, active } = useCountdown(g.timer, g.serverNow);
  const last = useRef(seconds);
  const hot = active && seconds <= 5;
  useEffect(() => {
    if (!active || seconds === last.current) return;
    last.current = seconds;
    if (seconds <= 5 && seconds > 0) sfx.tickUrgent(seconds);
  }, [seconds, active]);
  if (!active) return null;
  return (
    <div className={`wg-clock ${hot ? "wg-clock-hot" : ""}`} data-testid="wg-clock">
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="47" fill="#0b0d12" />
        <circle cx="50" cy="50" r="41" fill="#e9dfc4" />
        <path d={`M50 50V9A41 41 0 ${fraction > 0.5 ? 1 : 0} 0 ${50 - Math.sin(fraction * 6.283) * 41} ${50 - Math.cos(fraction * 6.283) * 41}Z`} fill={hot ? "#c1272d" : "#8fb0a8"} opacity={fraction > 0.999 ? 0 : 1} />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M50 12v6" stroke="#0b0d12" strokeWidth="3" transform={`rotate(${i * 30} 50 50)`} />
        ))}
        <circle cx="50" cy="50" r="22" fill="#e9dfc4" stroke="#0b0d12" strokeWidth="3" />
      </svg>
      <span>{seconds}</span>
    </div>
  );
}

const WHY = { wrong: "Помилка коштує квитка", slow: "Найповільніша відповідь теж іде", check: "Два перегони без помилок? Підозріло. Перевірка для всіх" };

function Names({ ids, byId }: { ids: string[]; byId: ById }) {
  return (
    <div className="wg-names">
      {ids.map((id) => (
        <span key={id} style={{ "--c": AVATARS[byId.get(id)?.avatar ?? 0]?.color } as React.CSSProperties}>
          {byId.get(id)?.name}
        </span>
      ))}
    </div>
  );
}

function Brief({ g, byId }: { g: WgPublic; byId: ById }) {
  const t = WG_TRIALS[g.trial!.kind];
  return (
    <motion.div {...phaseIn} className="wg-brief" data-testid="wg-brief">
      <p className="wg-over">{g.why ? WHY[g.why] : ""}</p>
      <h2 className="wg-sign">{t.title}</h2>
      <p className="wg-lead">{t.rule}</p>
      <p className="wg-doom">{t.doom}</p>
      <p className="wg-over wg-gap">Хто йде</p>
      <Names ids={g.who} byId={byId} />
    </motion.div>
  );
}

function BriefRun({ g, byId }: { g: WgPublic; byId: ById }) {
  return (
    <motion.div {...phaseIn} className="wg-brief" data-testid="wg-brief-run">
      <p className="wg-over">Кінцева. Тобто кінець</p>
      <h2 className="wg-sign">До локомотива!</h2>
      <p className="wg-lead">Чотири речі, дві купи: ліворуч чи праворуч. Перша помилка живим не заважає бігти, решта — заважає. Безбілетникам рахується все</p>
      <p className="wg-doom">Дух, який наздогнав живого, забирає квиток. Темрява забирає всіх</p>
      {g.run?.ticket ? <p className="wg-lead">Останній квиток дістається: {byId.get(g.run.ticket)?.name}</p> : null}
      <p className="wg-over wg-gap">Ще з квитком</p>
      <Names ids={g.order.filter((id) => g.alive[id])} byId={byId} />
    </motion.div>
  );
}

function hint(g: WgPublic): ReactNode {
  const t = g.trial!;
  switch (t.kind) {
    case "doors":
      return `Порожніх щонайменше: ${t.traps}`;
    case "feet":
      return "Ноги вгору — лише коли візок поруч";
    case "mirror":
      return t.found ? (t.twin ? `Бреше номер ${t.wrong + 1}` : `Номера ${t.wrong + 1} у шибці немає`) : `Чиє відображення бреше? ${t.round} з ${t.of}`;
    case "oncoming":
      return t.step === "watch" ? (
        <>
          Рахуйте: <b>{t.what}</b>
        </>
      ) : (
        <>
          Скільки було: <b>{t.what}</b>?
        </>
      );
    case "tunnel":
      return "Коли потяг вийде з того боку? Там туман — рахуйте самі";
    case "glass":
      return t.step === "show" ? "Запам'ятовуйте" : "Повторіть знак пальцем";
    case "tea":
      return t.told ? "До дна" : `Склянка ${t.step}. Пити чи досить?`;
    case "signals":
      return t.step === "play" ? "Дивіться" : t.step === "input" ? `Повторіть: ${t.seq.length}` : t.fell.length ? "Хтось збився" : "Усі пам'ятають";
    case "still":
      return t.look === "back" ? "Ідіть. Тихо" : t.look === "turn" ? "Обертається…" : "Стійте!";
    case "candle":
      return !t.lit ? "Палець на свічку й не відпускайте" : g.who.length > 1 ? "Хто відпустить першим?" : `Самотужки — щонайменше ${WG_CANDLE.solo / 1000} с`;
    case "case":
      return t.step === "show" ? `Запам'ятовуйте. ${t.round} з ${t.of}` : t.gone ? (
        <>
          Бракувало: <b>{WG_THINGS[t.gone.item]}</b>
        </>
      ) : (
        "Чого бракує?"
      );
    case "push":
      return t.surge ? "Навалюються!" : "Лівою, правою, лівою, правою";
    case "board":
      return t.word ? "Ось яке це було слово" : `Складіть слово. ${t.round} з ${t.of}`;
    case "faces":
      return "Розплющить очі — закрийте. Підморгує — не чіпайте";
  }
}

function TrialHud({ g }: { g: WgPublic }) {
  const t = g.trial!;
  // Де часу не видно навмисне або він іде сам, годинник лише збив би
  const quiet = t.kind === "tunnel" || t.kind === "candle" || t.kind === "faces" || (t.kind === "case" && t.step !== "ask") || (t.kind === "board" && t.step === "told");
  const live = !quiet && !(t.kind === "mirror" && t.found) && !(t.kind === "tea" && t.told) && !(t.kind === "signals" && t.step !== "input") && !(t.kind === "oncoming" && t.step === "watch") && !(t.kind === "glass" && t.step === "show");
  return (
    <>
      <div className="wg-hud">
        <span className="wg-tab">{WG_TRIALS[t.kind].title}</span>
        <span className="wg-hint" data-testid="wg-hint">
          {hint(g)}
        </span>
      </div>
      {live && <Clock g={g} />}
      {t.kind !== "feet" && t.kind !== "still" && t.kind !== "push" && live && (
        <p className="wg-count">
          Готово: {g.done.length} з {t.kind === "signals" ? t.inn.length : g.who.length}
        </p>
      )}
    </>
  );
}

const DEAD = ["Далі без квитка", "Зійшли раніше", "Рейс завершено"];
function Verdict({ g, byId, paused }: { g: WgPublic; byId: ById; paused: boolean }) {
  const on = useAfter(g, paused, 0.6);
  if (!on) return null;
  return (
    <motion.div {...phaseIn} className="wg-verdict" data-testid="wg-verdict">
      <h2 className={g.dead.length ? "wg-sign wg-red" : "wg-sign"}>{g.dead.length ? DEAD[g.station % 3] : "Усі живі. Поки що"}</h2>
      <div className="wg-results">
        {g.who.map((id) => {
          const dead = g.dead.includes(id);
          return (
            <div key={id} className={`wg-res ${dead ? "wg-res-dead" : ""}`} style={{ "--c": AVATARS[byId.get(id)?.avatar ?? 0]?.color } as React.CSSProperties}>
              <b>{byId.get(id)?.name}</b>
              <span>{g.marks[id]}</span>
              {!dead && <em>+{g.gained[id] ?? 0}</em>}
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

function RunHud({ g, byId, paused }: { g: WgPublic; byId: ById; paused: boolean }) {
  const r = g.run!;
  const step = g.phase === "step";
  const late = useAfter(g, paused, 0.5);
  const nm = (id: string) => byId.get(id)?.name;
  const home = g.order.find((id) => g.alive[id] && (r.at[id]?.at ?? 0) >= WG_TRAIN);
  return (
    <>
      {r.sides ? (
        <motion.div {...phaseIn} key="told" className="wg-sort wg-sort-told" data-testid="wg-sorted">
          {([0, 1] as const).map((s) => (
            <div key={s} className={`wg-pile ${s ? "wg-rgt" : "wg-lft"}`}>
              <span className="wg-side">{r.pair[s]}</span>
              <div className="wg-pile-in">
                {r.items.map((t, i) => r.sides![i] === s && <span key={i} className="wg-luggage">{t}</span>)}
              </div>
            </div>
          ))}
        </motion.div>
      ) : (
        <div className="wg-sort" data-testid="wg-sort">
          <span className="wg-side wg-lft">
            <Arrow /> {r.pair[0]}
          </span>
          <div className="wg-items">
            {r.items.map((t, i) => (
              <span key={`${r.wave}-${i}`} className="wg-luggage">
                {t}
              </span>
            ))}
          </div>
          <span className="wg-side wg-rgt">
            {r.pair[1]} <Arrow right />
          </span>
        </div>
      )}
      {!step && <Clock g={g} />}
      {step && late && (r.swaps.length > 0 || r.eaten.length > 0 || r.ticket || home) && (
        <motion.div {...phaseIn} className="wg-news" data-testid="wg-news">
          {r.swaps.map((s) => (
            <p key={s.ghost}>
              <b>{nm(s.ghost)}</b> забирає квиток. Без квитка: <b>{nm(s.victim)}</b>
            </p>
          ))}
          {r.eaten.map((id) => (
            <p key={id} className="wg-red">
              <b>{nm(id)}</b> у темряві
            </p>
          ))}
          {r.ticket && (
            <p>
              Квиток летить на дах. Його ловить <b>{nm(r.ticket)}</b>
            </p>
          )}
          {home && !r.ticket && (
            <p>
              <b>{nm(home)}</b> вже на локомотиві!
            </p>
          )}
        </motion.div>
      )}
    </>
  );
}
const Arrow = ({ right }: { right?: boolean }) => (
  <svg viewBox="0 0 24 24" className="wg-arrow" style={right ? { transform: "scaleX(-1)" } : undefined}>
    <path d="M2 12 13 3v5h9v8h-9v5z" fill="currentColor" />
  </svg>
);

function ExitTitle({ g, byId }: { g: WgPublic; byId: ById }) {
  return (
    <motion.div {...phaseIn} className="wg-exit" data-testid="wg-exit">
      <p className="wg-over">Кінцева. На перон виходить лише</p>
      <h1 className="wg-title">{byId.get(g.winner ?? "")?.name}</h1>
      <p className="wg-lead">Решта їде далі. Завжди далі</p>
    </motion.div>
  );
}

/** Безбілетник гупає в шибку: на пів секунди вона в долонях */
function Knocks({ g, byId }: { g: WgPublic; byId: ById }) {
  const [hands, setHands] = useState<{ id: number; x: number; y: number; r: number; name: string; color: string }[]>([]);
  const last = useRef(0);
  const st = useRef(g.station);
  useEffect(() => {
    if (st.current !== g.station) {
      st.current = g.station;
      last.current = 0;
    }
    const k = g.knocks.at(-1);
    if (!k || k.id <= last.current) return;
    last.current = k.id;
    cue("knock");
    const stage = (window as unknown as { __wagon?: { shake: number } }).__wagon;
    if (stage && !matchMedia("(prefers-reduced-motion: reduce)").matches) stage.shake = 0.12;
    const p = byId.get(k.by);
    const id = Date.now();
    setHands((h) => [...h, { id, x: 12 + Math.random() * 60, y: 18 + Math.random() * 34, r: Math.random() * 40 - 20, name: p?.name ?? "", color: AVATARS[p?.avatar ?? 0]?.color }]);
    const t = setTimeout(() => setHands((h) => h.filter((x) => x.id !== id)), 2200);
    return () => clearTimeout(t);
  }, [g.knocks, g.station]);
  return hands.map((h) => (
    <div key={h.id} className="wg-knock" style={{ left: `${h.x}%`, top: `${h.y}%`, rotate: `${h.r}deg` }}>
      <Hand />
      <Hand flip />
      <span style={{ background: h.color, rotate: `${-h.r}deg` }}>{h.name}</span>
    </div>
  ));
}

function useHostSounds(g: WgPublic | null) {
  const prev = useRef<WgPublic | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = g;
    if (!g || !p) return;
    if (g.phase === "ask" && p.phase === "ask" && g.done.length > p.done.length) sfx.stamp();
    if (g.phase === "trial" && p.phase === "trial" && g.done.length > p.done.length) sfx.pop();
    if (g.phase === p.phase) return;
    if (g.phase === "reveal") cue(g.who.length ? "slam" : "lamp");
  }, [g]);
}
