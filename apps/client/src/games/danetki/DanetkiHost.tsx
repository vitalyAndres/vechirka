import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { AVATARS, DAN_ANSWERS, DAN_TWISTS, danBeats, type DanAnswer, type DanKnot, type DanLog, type DanPublic } from "@vechirka/shared";
import { once } from "../../lib/once";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import { danetkiLine } from "../narration";
import type { HostGameProps } from "../types";
import { Stage } from "./Stage";
import "../../stages.css";
import "./danetki.css";

type ById = Map<string, PlayerView>;
const u = (n: number) => `calc(var(--u) * ${n})`;
const nameOf = (byId: ById, id: string | null | undefined) => (id && byId.get(id)?.name) || "?";

/** Коли на питання лягає штамп: ведучий саме дочитує його */
const stampAt = (q: string | null, duration: number) => Math.min(500 + (q ?? "").length * 62, duration - 1500);

export function DanetkiHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<DanPublic>(state);
  const byId: ById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? danetkiLine(g, byId) : null);
  useStage(g && g.phase !== "final" ? "danetki" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <div className="dn tv-stage" data-testid="danetki" data-phase={g.phase}>
      <div className="dn-in">{g.phase === "intro" || !g.story ? <Intro g={g} /> : <Show key={g.round} g={g} byId={byId} />}</div>
    </div>
  );
}

// ---------- Заставка ----------

const INTRO_SCENE = "curtain 12 80 76; table 84 80 26; mansit 52 80 36; walker 128 80 42 f; bowl 82 55 8; pendant 86 30 30";

function Intro({ g }: { g: DanPublic }) {
  const keeper = g.mode === "keeper";
  const rules: [DanAnswer, string][] = keeper
    ? [
        ["yes", "Один із вас знає розгадку. Решта питає вголос"],
        ["no", "Влучне запитання розв'язує вузлик і дає бали"],
        ["skip", "Є здогад — тисни «Знаю розгадку» й розповідай"],
      ]
    : [
        ["yes", "Обирай запитання або шукай своє за словом"],
        ["no", "Влучне запитання розв'язує вузлик і дає бали"],
        ["skip", "Розгадку складай будь-коли: що раніше, то дорожче"],
      ];
  return (
    <motion.div {...phaseIn} className="absolute inset-0">
      <div className="absolute inset-x-0 bottom-0" style={{ top: "calc(var(--bar) * -1)" }}>
        <Stage hue={262} scene={INTRO_SCENE} id="intro" />
      </div>
      <div className="dn-veil absolute inset-x-0 bottom-0" style={{ top: "calc(var(--bar) * -1)" }} />
      <div className="absolute" style={{ left: u(9), top: u(9), width: u(120) }}>
        <h1 className="dn-title dn-glowtext" style={{ fontSize: u(19) }}>
          Данетки
        </h1>
        <p style={{ fontSize: u(4.4), marginTop: u(1), fontWeight: 600 }}>{g.rounds === 2 ? "Дві дивні історії. Пояснень не буде, буде «так» і «ні»" : "Дивні історії. Пояснень не буде, буде «так» і «ні»"}</p>
        <div className="flex flex-col" style={{ gap: u(2.4), marginTop: u(6) }}>
          {rules.map(([a, t], i) => (
            <motion.div key={a} initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.5 }} className="dn-slip flex items-center" style={{ gap: u(3), padding: `${u(1.8)} ${u(3)}`, width: u(126), fontSize: u(3.5), fontWeight: 600, rotate: `${[-0.8, 0.5, -0.4][i]}deg` }}>
              <span className="flex shrink-0 justify-center" style={{ width: u(26) }}>
                <Stamp a={a} size={3.5} />
              </span>
              <span>{t}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

// ---------- Історія ----------

function Show({ g, byId }: { g: DanPublic; byId: ById }) {
  const { fraction } = useCountdown(g.timer, g.serverNow);
  const passed = g.timer ? (1 - fraction) * g.timer.duration : 0;
  const last = g.log[g.log.length - 1];
  const answering = g.phase === "answer" && !!last;
  const stamped = !answering || passed >= stampAt(last.q, g.timer?.duration ?? 0);
  const st = g.story!;
  const over = g.phase === "truth" || g.phase === "tally";
  const beats = g.truth ? danBeats(g.truth.beats) : null;
  // Час розгадки на сервері може бути прискорений: крокуємо за часткою
  const step = !g.truth || !beats ? 0 : g.phase === "tally" ? g.truth.beats.length : beats.at.filter((t) => t <= (1 - fraction) * beats.total).length;
  const extra = g.truth ? g.truth.scene.split(";").filter((s) => s.trim()).length : 0;
  const shown = g.truth ? Math.ceil((extra * step) / g.truth.beats.length) : 0;
  useSounds(g, stamped, step);

  return (
    <>
      <div className="dn-frame absolute" style={{ left: u(3), top: u(2.5), width: u(112), height: u(63) }}>
        <Stage hue={st.hue} scene={st.scene} reveal={g.truth?.scene} shown={shown} id="main" />
        {answering && <Asked l={last} byId={byId} stamped={stamped} />}
        {g.phase === "talk" && last && <Said key={last.n} l={last} byId={byId} />}
        {g.phase === "claim" && <Claim g={g} byId={byId} />}
        {g.phase === "solve" && <Lie g={g} />}
      </div>
      <div className="absolute" style={{ left: u(3), top: u(67.5), width: u(112), height: u(15.5) }}>
        {g.phase === "story" ? (
          <Extras g={g} byId={byId} />
        ) : (
          <p className="dn-tale" style={{ fontSize: u(st.text.length > 190 ? 3 : st.text.length > 140 ? 3.3 : 3.7) }}>
            {st.text}
          </p>
        )}
      </div>
      <Thread knots={g.knots} hold={answering && !stamped ? last.knot : null} byId={byId} over={over} />
      <motion.div key={g.phase === "answer" || g.phase === "ask" ? "log" : g.phase} {...phaseIn} className="absolute flex flex-col" style={{ left: `calc(${u(119)})`, right: u(3.5), top: u(2.5), bottom: u(2.5) }}>
        <Side g={g} byId={byId} hideLast={answering && !stamped} step={step} />
      </motion.div>
    </>
  );
}

function useSounds(g: DanPublic, stamped: boolean, step: number) {
  const last = g.log[g.log.length - 1];
  const id = `dan-${g.round}-${g.timer?.endsAt ?? 0}`;
  useEffect(() => {
    if (g.phase === "story") once(`${id}-story`, () => sfx.creak());
    if (g.phase === "answer") once(`${id}-slip`, () => sfx.flaps(1));
    if (g.phase === "solve") once(`${id}-solve`, () => sfx.sneaky());
    if (g.phase === "claim") once(`${id}-claim`, () => sfx.drumroll(1.4));
    if (g.phase === "truth") once(`${id}-truth`, () => sfx.gong());
  }, [id, g.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!last || !stamped || (g.phase !== "answer" && g.phase !== "talk")) return;
    once(`dan-${g.round}-stamp-${last.n}`, () => {
      sfx.stamp();
      if (last.knot !== null) setTimeout(() => sfx.ding(), 250);
    });
  }, [last?.n, stamped, g.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (g.phase === "truth" && step > 0) once(`dan-${g.round}-beat-${step}`, () => sfx.whoosh());
  }, [step, g.phase]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Гумовий штамп */
function Stamp({ a, size, slam }: { a: DanAnswer; size: number; slam?: boolean }) {
  return (
    <span className={`dn-stamp ${slam ? "dn-slam" : ""}`} data-a={a} style={{ fontSize: u(size) }}>
      {DAN_ANSWERS[a]}
    </span>
  );
}

/** Запитання, на яке саме відповідає ведучий */
function Asked({ l, byId, stamped }: { l: DanLog; byId: ById; stamped: boolean }) {
  const secret = l.a === null;
  return (
    <motion.div key={l.n} initial={{ y: "130%", rotate: 3 }} animate={{ y: 0, rotate: -1 }} transition={{ type: "spring", stiffness: 170, damping: 20 }} className="absolute inset-x-0 flex justify-center" style={{ bottom: u(4) }} data-testid="dan-asked">
      <div className="dn-slip relative flex items-center" style={{ gap: u(2.4), padding: `${u(2.4)} ${u(3.4)}`, maxWidth: u(102), fontSize: u((l.q?.length ?? 0) > 48 ? 4.4 : 5.2), fontWeight: 700, lineHeight: 1.15 }}>
        <Faces ids={l.by} byId={byId} size={8} />
        <span>{l.q ?? "Запитання пошепки"}</span>
        <span className="flex shrink-0 justify-center" style={{ width: u(27) }}>
          {stamped && (secret ? <span style={{ fontSize: u(3.3) }}>на вушко</span> : <Stamp a={l.a!} size={5} slam />)}
        </span>
      </div>
    </motion.div>
  );
}

/** Відповідь оповідача на питання вголос */
function Said({ l, byId }: { l: DanLog; byId: ById }) {
  return (
    <motion.div initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: 2.6, duration: 0.5 }} className="absolute inset-x-0 flex justify-center" style={{ bottom: u(5) }}>
      <div className="dn-slip flex items-center" style={{ gap: u(3), padding: `${u(2)} ${u(4)}`, maxWidth: u(100), fontSize: u(4.2), fontWeight: 700 }}>
        <Faces ids={l.by} byId={byId} size={8} />
        {l.q && <span style={{ lineHeight: 1.15 }}>{l.q}</span>}
        <Stamp a={l.a ?? "skip"} size={7} slam />
      </div>
    </motion.div>
  );
}

function Claim({ g, byId }: { g: DanPublic; byId: ById }) {
  return (
    <motion.div initial={{ y: "120%" }} animate={{ y: 0 }} className="absolute inset-x-0 flex justify-center" style={{ bottom: u(5) }}>
      <div className="dn-slip flex items-center" style={{ gap: u(3), padding: `${u(2.6)} ${u(4)}` }}>
        <Faces ids={[g.claimer!]} byId={byId} size={13} />
        <div>
          <div className="dn-title" style={{ fontSize: u(nameOf(byId, g.claimer).length > 9 ? 4.9 : 6) }}>
            {nameOf(byId, g.claimer)} знає розгадку
          </div>
          <div style={{ fontSize: u(3.5), fontWeight: 600 }}>Розповідай уголос. Судить {nameOf(byId, g.keeper)}</div>
        </div>
      </div>
    </motion.div>
  );
}

function Lie({ g }: { g: DanPublic }) {
  const l = g.log.find((x) => x.lie);
  if (!l) return null;
  return (
    <motion.div initial={{ y: "130%", rotate: 4 }} animate={{ y: 0, rotate: -1 }} transition={{ delay: 0.4, type: "spring", stiffness: 160, damping: 18 }} className="absolute inset-x-0 flex justify-center" style={{ bottom: u(4) }} data-testid="dan-lie">
      <div className="dn-slip flex items-center" style={{ gap: u(3), padding: `${u(2.2)} ${u(3.4)}`, maxWidth: u(102), fontSize: u(4.2), fontWeight: 700, lineHeight: 1.15 }}>
        <span className="dn-title shrink-0" style={{ fontSize: u(5), color: "var(--no)" }}>
          Брехня!
        </span>
        <span>{l.q}</span>
        <Stamp a={l.a!} size={4.8} slam />
      </div>
    </motion.div>
  );
}

/** Під сценою, поки читають історію: що в ній особливого */
function Extras({ g, byId }: { g: DanPublic; byId: ById }) {
  const cards: { title: string; text: string }[] = [];
  if (g.keeper) cards.push({ title: `Веде ${nameOf(byId, g.keeper)}`, text: "Читає розгадку. Питати почнете, щойно дочитає" });
  if (g.twist) cards.push(DAN_TWISTS[g.twist]);
  if (g.double) cards.push({ title: "Остання історія", text: "Усі бали подвійні" });
  if (!cards.length) cards.push({ title: "Чотири вузлики", text: "Влучне запитання розв'язує вузлик. Факт дістається всім, бали — тому, хто питав" });
  return (
    <div className="flex h-full items-center" style={{ gap: u(2.4) }}>
      {cards.map((c) => (
        <div key={c.title} className="dn-slip flex-1" style={{ padding: `${u(1.6)} ${u(3)}` }}>
          <div className="dn-title" style={{ fontSize: u(4.3), color: "var(--no)" }}>
            {c.title}
          </div>
          <div style={{ fontSize: u(3), fontWeight: 600, lineHeight: 1.2 }}>{c.text}</div>
        </div>
      ))}
    </div>
  );
}

// ---------- Нитка з вузликами ----------

const TANGLE = "M0 20H30C48 20 40 4 56 4S66 34 50 34S38 10 58 12S78 36 66 38S44 22 62 16S84 22 70 28S52 30 74 20H120";
const LOOSE = "M0 20C20 14 40 26 60 20S100 14 120 20";

function Thread({ knots, hold, byId, over }: { knots: DanKnot[]; hold: number | null; byId: ById; over: boolean }) {
  return (
    <div className="absolute flex" style={{ left: 0, width: u(115), bottom: u(1.5), height: u(14.5), paddingLeft: u(3) }} data-testid="dan-knots">
      <span className="dn-end" style={{ width: u(3), top: u(3.9) }} />
      {knots.map((k, i) => {
        const open = (k.by.length > 0 || over) && hold !== i;
        return (
          <div key={i} className="relative flex-1" data-open={open}>
            <svg viewBox="0 0 120 40" preserveAspectRatio="none" className="dn-thread" style={{ height: u(8) }}>
              <motion.path d={open ? LOOSE : TANGLE} key={String(open)} initial={open ? { pathLength: 0.2 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.7 }} />
            </svg>
            {open ? (
              <motion.div initial={{ rotate: -14, y: -10, opacity: 0 }} animate={{ rotate: i % 2 ? 0.8 : -0.8, y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 180, damping: 13, delay: 0.25 }} className="dn-tag absolute" style={{ top: u(3.4), left: u(1), right: u(1), padding: `${u(1)} ${u(1.4)}`, fontSize: u((k.text?.length ?? 40) > 26 ? 2.45 : 2.75), minHeight: u(9.4) }} data-by={k.by.length > 0}>
                {k.text ?? `Знає лише ${k.by.map((id) => nameOf(byId, id)).join(", ")}`}
              </motion.div>
            ) : (
              <div className="absolute inset-x-0 text-center" style={{ top: u(9.4), fontSize: u(2.6), opacity: 0.6 }}>
                вузлик {i + 1}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------- Права колонка ----------

function Side({ g, byId, hideLast, step }: { g: DanPublic; byId: ById; hideLast: boolean; step: number }) {
  const st = g.story!;
  const last = g.log[g.log.length - 1];
  const count = `Історія ${g.round} з ${g.rounds}`;
  if (g.phase === "story")
    return (
      <div className="flex h-full flex-col justify-center" style={{ gap: u(3) }}>
        <div className="dn-kicker" style={{ fontSize: u(3.2) }}>
          {count}
        </div>
        <h2 className="dn-title" style={{ fontSize: u(9) }}>
          {st.title}
        </h2>
        <p style={{ fontSize: u(st.text.length > 190 ? 4.5 : 4.9), lineHeight: 1.36, fontWeight: 500 }}>{st.text}</p>
      </div>
    );
  if (g.phase === "truth" || g.phase === "tally")
    return (
      <div className="flex h-full flex-col" style={{ gap: u(2.2) }}>
        <h2 className="dn-title" style={{ fontSize: u(6.4) }}>
          {g.phase === "truth" ? "Насправді…" : st.title}
        </h2>
        {g.phase === "truth" ? (
          <div className="flex flex-1 flex-col justify-center" style={{ gap: u(3.4) }} data-testid="dan-truth">
            {g.truth!.beats.map((b, i) => (
              <motion.p key={i} initial={false} animate={i < step ? { opacity: i === step - 1 ? 1 : 0.72, x: 0 } : { opacity: 0, x: 30 }} transition={{ duration: 0.45 }} style={{ fontSize: u(4.5), lineHeight: 1.3, fontWeight: 600 }}>
                {b}
              </motion.p>
            ))}
          </div>
        ) : (
          <Tally g={g} byId={byId} />
        )}
      </div>
    );
  const title = g.phase === "solve" ? "Складайте розгадку" : g.phase === "talk" ? nameOf(byId, g.asker) : g.phase === "claim" ? "Тиша в залі" : g.phase === "ask" ? "Обирайте запитання" : "Відповіді";
  return (
    <div className="flex h-full flex-col" style={{ gap: u(1.8) }}>
      <div className="flex items-center" style={{ gap: u(2), minHeight: u(14) }}>
        {g.phase === "talk" && <Faces ids={[g.asker!]} byId={byId} size={11} />}
        <div className="min-w-0 flex-1">
          <div className="dn-kicker" style={{ fontSize: u(2.7) }}>
            {g.phase === "talk" ? "Питає" : count}
            {g.keeper ? ` · ще запитань: ${g.questionsLeft}` : g.phase === "solve" ? "" : ` · хвиля ${g.wave} з ${g.waves}`}
          </div>
          <h2 className="dn-title truncate" style={{ fontSize: u(g.phase === "talk" && title.length > 11 ? 4.4 : title.length > 13 ? 4.8 : 5.8), paddingBottom: "0.12em" }}>
            {title}
          </h2>
        </div>
        <Candle g={g} />
      </div>
      {(g.twist || g.double) && (
        <div className="flex" style={{ gap: u(1.4), fontSize: u(2.6) }}>
          {g.twist && <span className="dn-mark">{DAN_TWISTS[g.twist].title}</span>}
          {g.double && <span className="dn-mark">Бали подвійні</span>}
        </div>
      )}
      {g.phase === "talk" && g.current && last?.q !== g.current && (
        <div className="dn-slip" style={{ padding: `${u(1.6)} ${u(2.4)}`, fontSize: u(4), fontWeight: 700, lineHeight: 1.15 }}>
          {g.current}
        </div>
      )}
      <Log g={g} byId={byId} hideLast={hideLast} />
      {g.phase !== "talk" && g.phase !== "claim" && <Company g={g} byId={byId} />}
    </div>
  );
}

/** Свічка: горить, поки триває час */
function Candle({ g }: { g: DanPublic }) {
  const { seconds, fraction, active } = useCountdown(g.timer, g.serverNow);
  const beat = useRef(0);
  const timed = g.phase === "ask" || g.phase === "solve" || g.phase === "claim" || g.phase === "talk";
  useEffect(() => {
    if (timed && seconds !== beat.current && seconds > 0 && seconds <= 5) sfx.tick();
    beat.current = seconds;
  }, [seconds, timed]);
  if (!timed || !active) return null;
  const h = 10 + fraction * 50;
  const text = seconds >= 100 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : seconds;
  return (
    <div className="flex shrink-0 items-end" style={{ gap: u(0.8), color: seconds <= 5 ? "#ff8a6b" : undefined }} data-testid="dan-timer">
      <span className="dn-title" style={{ fontSize: u(7), fontVariantNumeric: "lining-nums tabular-nums" }}>
        {text}
      </span>
      <svg viewBox="0 0 34 90" style={{ height: u(13.5) }}>
        <path d="M2 84H32L28 90H6Z" fill="#a9803f" />
        <rect x="8" y={84 - h} width="18" height={h} rx="3" fill="#f3e8d2" />
        <path d={`M12 ${84 - h}v${Math.min(h, 12)}`} stroke="#d5c3a0" strokeWidth="4" strokeLinecap="round" />
        <path d={`M17 ${84 - h}v-5`} stroke="#241820" strokeWidth="2" />
        <path className="dn-fire" style={{ transformOrigin: `17px ${80 - h}px` }} d={`M17 ${60 - h}q8 11 0 19q-8 -8 0 -19z`} fill="#ffb347" />
      </svg>
    </div>
  );
}

/** Стос поставлених запитань: літери меншають, щоб умістилися всі */
function Log({ g, byId, hideLast }: { g: DanPublic; byId: ById; hideLast: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(3.4);
  const list = hideLast ? g.log.slice(0, -1) : g.log;
  const n = list.length;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let s = 3.4;
    el.style.setProperty("--f", String(s));
    while (s > 1.9 && el.scrollHeight > el.clientHeight + 1) el.style.setProperty("--f", String((s -= 0.1)));
    setSize(s);
  }, [n, g.phase, g.current]);
  return (
    <div ref={ref} className="dn-log min-h-0 flex-1" style={{ "--f": size } as React.CSSProperties} data-testid="dan-log">
      {!n && <p style={{ fontSize: u(3.5), lineHeight: 1.35, opacity: 0.75 }}>{g.keeper ? "Питайте так, щоб відповісти можна було лише «так», «ні» або «неважливо»." : "Тут з'являться відповіді. Знаєте розгадку вже зараз? Складайте: найдорожча вона саме тепер."}</p>}
      {list.map((l) => (
        <div key={l.n} className="dn-row" data-alb={`dan-log-${l.n}`} data-knot={l.knot !== null} data-eaten={!!l.eaten}>
          <span className="dn-ans" data-a={(!l.eaten && l.a) || "hush"}>
            {l.eaten ? "···" : l.a ? DAN_ANSWERS[l.a] : "на вушко"}
          </span>
          <span className="min-w-0 flex-1">
            {l.eaten ? "Цю відповідь з'їв альбатрос" : (l.q ?? (l.whisper ? `${l.by.map((id) => nameOf(byId, id)).join(", ")}: запитання пошепки` : `Питає ${l.by.map((id) => nameOf(byId, id)).join(", ")}`))}
            {l.lie && <b className="dn-lied">була брехня</b>}
          </span>
        </div>
      ))}
    </div>
  );
}

function Face({ p, size, off }: { p: PlayerView | undefined; size: number; off?: boolean }) {
  const a = AVATARS[p?.avatar ?? 0] ?? AVATARS[0];
  return (
    <span className="dn-face" style={{ width: u(size), height: u(size), fontSize: u(size * 0.56), background: a.color, opacity: off ? 0.4 : 1 }}>
      {a.emoji}
    </span>
  );
}

function Faces({ ids, byId, size }: { ids: string[]; byId: ById; size: number }) {
  return (
    <span className="flex shrink-0" style={{ paddingLeft: u(size * 0.3) }}>
      {ids.slice(0, 4).map((id) => (
        <span key={id} style={{ marginLeft: u(-size * 0.3) }}>
          <Face p={byId.get(id)} size={ids.length > 2 ? size * 0.8 : size} />
        </span>
      ))}
    </span>
  );
}

/** Хто вже обрав, хто складає розгадку, хто склав */
function Company({ g, byId }: { g: DanPublic; byId: ById }) {
  const mark = (id: string): ReactNode => (g.locked.includes(id) ? "✔" : g.solving.includes(id) ? "✎" : g.asked.includes(id) ? "?" : null);
  return (
    <div className="flex items-start justify-between" style={{ fontSize: u(2.1), minHeight: u(11), gap: u(0.8) }}>
      {g.order.map((id) => {
        const m = mark(id);
        return (
          <div key={id} className="flex min-w-0 flex-1 flex-col items-center" style={{ maxWidth: u(15) }}>
            <span className="relative">
              <Face p={byId.get(id)} size={7} off={!m && (g.phase === "ask" || g.phase === "solve")} />
              {m && (
                <motion.span key={String(m)} initial={{ scale: 0 }} animate={{ scale: 1 }} className="dn-badge" data-m={m === "✔" ? "done" : m === "✎" ? "solve" : "ask"} style={{ width: u(3.6), height: u(3.6), fontSize: u(2.4) }}>
                  {m}
                </motion.span>
              )}
            </span>
            <span className="w-full truncate text-center" style={{ marginTop: u(0.6) }}>
              {nameOf(byId, id)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Tally({ g, byId }: { g: DanPublic; byId: ById }) {
  const solo = g.mode === "keeper";
  const small = g.rows.length > 6;
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-between" data-testid="dan-tally">
      {solo ? (
        <p style={{ fontSize: u(4), lineHeight: 1.3 }}>{g.truth!.solvedBy ? `Розгадку розповідає ${nameOf(byId, g.truth!.solvedBy)}. Чистий розум!` : "Повної розгадки ніхто не розповів. Зате тепер знають усі."}</p>
      ) : (
        <div className="flex flex-col" style={{ gap: u(1.2) }}>
          {g.truth!.gaps.map((x) => (
            <div key={x.ask} className="dn-slip" style={{ padding: `${u(1)} ${u(2)}` }}>
              <div style={{ fontSize: u(2.4), opacity: 0.75, fontWeight: 600 }}>{x.ask}</div>
              <div className="flex items-center justify-between" style={{ gap: u(1), minHeight: u(5) }}>
                <span style={{ fontSize: u(x.right.length > 26 ? 2.9 : 3.4), fontWeight: 700, lineHeight: 1.1 }}>{x.right}</span>
                <span className="flex shrink-0">{x.who.length ? x.who.map((id) => <Face key={id} p={byId.get(id)} size={small ? 4.2 : 5} />) : <span style={{ fontSize: u(2.5), opacity: 0.7 }}>ніхто</span>}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col" style={{ gap: u(small ? 0.6 : 1) }}>
        {g.rows.map((r, i) => (
          <motion.div key={r.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.12 }} className="flex items-center" style={{ gap: u(1.6), fontSize: u(small ? 3.2 : 3.7), fontWeight: 600 }}>
            <Face p={byId.get(r.id)} size={small ? 4.6 : 5.8} />
            <span className="min-w-0 flex-1 truncate">{nameOf(byId, r.id)}</span>
            {!solo && <span style={{ fontSize: u(2.7), opacity: 0.75 }}>{r.right ? `${r.right} з 3 по ${r.value}` : "мимо"}</span>}
            <span className="dn-title text-right" style={{ width: u(13), fontSize: u(small ? 3.7 : 4.4) }}>
              {r.gained ? `+${r.gained}` : "0"}
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
