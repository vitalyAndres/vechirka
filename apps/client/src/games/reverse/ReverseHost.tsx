import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { GameMsg, REV_KINDS, REV_TWISTS, type RevPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { useMusicHold } from "../../lib/music";
import { once } from "../../lib/once";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { stopSpeech, useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FinalHost } from "../Final";
import { reverseLine } from "../narration";
import type { HostGameProps } from "../types";
import { Deck, type DeckMove } from "./Deck";
import { askMic, micAllowed, reportMic, useRecorder } from "./mic";
import { preload, usePlay } from "./player";
import { Tape } from "./Tape";
import "../../stages.css";
import "./reverse.css";

const u = (n: number) => `calc(var(--u) * ${n})`;
type ById = Map<string, PlayerView>;
/** Коли говорить плівка чи людина, музика й ведучий мовчать */
const QUIET = ["say", "listen", "rec", "flip", "vote", "reveal", "hits"];

export function ReverseHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<RevPublic>(state);
  const byId: ById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const told = useTold(g);
  useNarration(g ? reverseLine(g, byId, told) : null);
  useMusicHold(!!g && QUIET.includes(g.phase));
  useTvMic(g);
  useStage(g && g.phase !== "final" ? "reverse" : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards.map((a) => ({ ...a, id: a.title }))} />;
  return <Studio g={g} byId={byId} room={room} />;
}

/** На розкритті ведучий чекає, доки дограє оригінал */
function useTold(g: RevPublic | null) {
  const [told, setTold] = useState(false);
  const id = g?.phase === "reveal" && g.play?.what === "orig" ? g.play.id : 0;
  const ms = g?.play?.clip.ms ?? 0;
  useEffect(() => {
    setTold(false);
    if (!id) return;
    const t = setTimeout(() => setTold(true), ms + 350);
    return () => clearTimeout(t);
  }, [id, ms]);
  return told;
}

/** Спитати в браузера мікрофон екрана на самому початку й сказати серверу */
function useTvMic(g: RevPublic | null) {
  const studio = g?.studio;
  useEffect(() => {
    if (!studio) return;
    let gone = false;
    void askMic().then((ok) => {
      if (!gone) void reportMic(studio, ok);
    });
    return () => {
      gone = true;
    };
  }, [studio]);
}

function useSounds(g: RevPublic | null) {
  const key = g ? `${g.phase}-${g.round}-${g.turn}` : "";
  useEffect(() => {
    if (!g) return;
    once(`rv-snd-${key}-${g.timer?.endsAt}`, () => {
      if (g.phase === "card") sfx.rewind(1.2);
      if (g.phase === "listen" || g.phase === "flip" || g.phase === "say") {
        stopSpeech();
        sfx.tapeKey();
      }
      if (g.phase === "vote") sfx.pop();
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const rec = g?.rec?.state;
  useEffect(() => {
    if (rec === "done") sfx.tapeKey();
  }, [rec]);
}

function Studio({ g, byId, room }: { g: RevPublic; byId: ById; room: Room }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const sound = usePlay(g.play);
  const broken = useCallback(() => void reportMic(g.studio, false), [g.studio]);
  const bot = !!byId.get(g.rec?.by ?? "")?.bot;
  const tap = useRecorder(g.rec, "tv", !bot, broken);
  // Телефон-диктофон шле свій рівень сюди ж
  const phoneLevel = useRef(0);
  useEffect(() => {
    const off = room.onMessage(GameMsg.Frame, (d: { level?: number }) => {
      if (typeof d?.level === "number") phoneLevel.current = d.level;
    });
    return () => void off();
  }, [room]);
  const phone = g.rec?.device === "phone";
  // Бот мікрофона не має, але стрілки хай стрибають
  const mic = useCallback(() => (bot ? 0.3 + 0.35 * Math.abs(Math.sin(performance.now() / 90)) * Math.random() : phone ? phoneLevel.current : (tap.current?.level ?? 0)), [bot, phone, tap]);
  for (const x of g.takes) preload(x.flip);

  const playing = usePlaying(g);
  const move = moveOf(g, byId, playing);
  const timed = ["write", "say", "rec", "flip", "vote"].includes(g.phase) || (g.phase === "mic" && !!g.timer);
  const spent = g.rounds ? Math.max(0, g.round - 1) / g.rounds : 0;
  return (
    <div className="rv tv-stage" data-testid="reverse" data-phase={g.phase}>
      <div className="rv-in">
        <div className="rv-wall" />
        <div className="rv-desk" />
        <div className="rv-stage">
          <div className="absolute" style={{ left: u(4), bottom: u(4), width: u(109), height: u(72.4) }}>
            <Deck move={move} sound={sound} mic={mic} spent={spent} seconds={timed ? seconds : null} />
          </div>
          <motion.div key={`${g.phase === "rec" ? "rec" : g.phase}-${g.round}`} {...phaseIn} className="absolute inset-0">
            <Head g={g} byId={byId} playing={playing} />
            <div className="absolute flex flex-col justify-center" style={{ left: u(119), right: u(4), top: u(22), bottom: u(5) }}>
              <Side g={g} byId={byId} playing={playing} />
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/** Чи плівка справді ще крутиться (сервер каже лише, коли вона почалась) */
function usePlaying(g: RevPublic) {
  const [on, setOn] = useState(false);
  const p = g.play;
  useEffect(() => {
    if (!p) return setOn(false);
    setOn(true);
    const t = setTimeout(() => setOn(false), p.clip.ms / p.rate + 120);
    return () => clearTimeout(t);
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return on && !!p;
}

const nameOf = (byId: ById, id: string | null | undefined) => (id ? (byId.get(id)?.name ?? "?") : "?");

function moveOf(g: RevPublic, byId: ById, playing: boolean): DeckMove {
  const r = g.rec;
  if (r && (r.state === "on" || r.state === "busy")) return { dir: 1, rate: 1, lamp: "rec", clip: null, label: `Пише: ${nameOf(byId, r.by)}` };
  const p = g.play;
  if (p && playing) return { dir: p.what === "back" ? -1 : 1, rate: p.rate, lamp: p.what === "back" ? "back" : "play", clip: p.clip, label: p.what === "back" ? "Звучить задом наперед" : p.what === "orig" ? "Оригінал" : `Перевернуто: ${nameOf(byId, p.by)}` };
  if (r?.state === "done") return { dir: 0, rate: 1, lamp: null, clip: r.clip, label: "Записано" };
  if (g.phase === "card") return { dir: -1, rate: 5, lamp: null, clip: null, label: `Касета ${g.round} з ${g.rounds}` };
  return { dir: 0, rate: 1, lamp: null, clip: p?.clip ?? null, label: p ? (p.what === "back" ? "Звучить задом наперед" : "") : g.round ? `Касета ${g.round} з ${g.rounds}` : "Плівку заправлено" };
}

function Head({ g, byId, playing }: { g: RevPublic; byId: ById; playing: boolean }) {
  const [title, text] = headline(g, byId, playing);
  const twist = g.twist && !["intro", "mic", "card", "hits"].includes(g.phase) ? REV_TWISTS[g.twist] : null;
  return (
    <div className="absolute flex items-start justify-between" style={{ left: u(4.5), right: u(4.5), top: u(3.6), gap: u(4) }}>
      <div style={{ textShadow: "0 2px 12px #0009" }}>
        <h2 className="rv-h" style={{ fontSize: u(8.6) }} data-testid="rev-head">
          {title}
        </h2>
        {text && (
          <p className="font-semibold" style={{ fontSize: u(3.5), marginTop: u(0.8) }}>
            {text}
          </p>
        )}
      </div>
      {twist && (
        <div className="shrink-0 text-right" style={{ maxWidth: u(62), textShadow: "0 2px 8px #0009" }}>
          <div className="rv-h" style={{ fontSize: u(5), color: "var(--amber)" }}>
            {twist.title}
          </div>
          <p className="font-semibold" style={{ fontSize: u(2.7), lineHeight: 1.25 }}>
            {twist.text}
          </p>
        </div>
      )}
    </div>
  );
}

function headline(g: RevPublic, byId: ById, playing: boolean): [ReactNode, ReactNode?] {
  const by = nameOf(byId, g.rec?.by);
  switch (g.phase) {
    case "intro":
      return ["Реверс", "Скажи це задом наперед"];
    case "mic":
      return ["Перевірка мікрофона", "Один, два, три. Ирт, авд, нидо"];
    case "card":
      return [REV_KINDS[g.kind].title, REV_KINDS[g.kind].text];
    case "write":
      return [`Фразу обирає ${nameOf(byId, g.author)}`, "Решта поки розминає язик"];
    case "say":
      return [`Каже ${by}`, g.rec?.state === "done" ? "Є! Зараз перевернемо" : "Виразно, з почуттям, до шести секунд"];
    case "listen":
      return ["Слухайте уважно", "Це звичайна фраза, лише навпаки. Програємо двічі"];
    case "rec": {
      const s = g.rec?.state;
      return [`Повторює ${by}`, s === "on" ? "Запис іде" : s === "busy" ? "Змотуємо плівку" : s === "done" ? "Записано!" : playing ? "Слухаємо ще раз" : g.rec?.error === "quiet" ? "Нічого не чути. Ще раз, голосніше" : g.rec?.error === "lost" ? "Запис загубився. Ще раз" : byId.get(g.rec?.by ?? "")?.bot ? "Прочищає динамік" : g.rec?.device === "phone" ? "Говорити в телефон" : "Говорити в мікрофон біля екрана"];
    }
    case "flip":
      return g.kind === "parrot" ? ["Перевертаємо", "Чи схоже це на людську мову?"] : ["Що це за фраза?", `Перевертаємо повтори. Відповідь зараз коштує ${g.worth}`];
    case "vote":
      return ["Чия касета найкраща?", "Голосуйте в телефонах. За себе не можна"];
    case "reveal":
      return [g.text ? `«${g.text}»` : "Тиша в ефірі", g.kind === "chain" ? "Ось із чого все починалось" : undefined];
    case "hits":
      return ["Хіт-парад вечора", "Найяскравіше, що чула ця плівка"];
    default:
      return [""];
  }
}

function Side({ g, byId, playing }: { g: RevPublic; byId: ById; playing: boolean }) {
  switch (g.phase) {
    case "intro":
      return <Steps />;
    case "mic":
      return <MicCheck g={g} byId={byId} />;
    case "card":
    case "write":
      return <Lineup g={g} byId={byId} />;
    case "listen":
    case "rec":
    case "say":
      return <Shelf g={g} byId={byId} playing={playing} />;
    case "flip":
      return (
        <div className="flex flex-col" style={{ gap: u(2.4) }}>
          <Shelf g={g} byId={byId} playing={playing} small={g.kind !== "parrot"} />
          {g.options.length > 0 && <Options g={g} byId={byId} />}
          {g.text && <Quote text={g.text} />}
        </div>
      );
    case "vote":
      return (
        <div className="flex flex-col" style={{ gap: u(3) }}>
          <Shelf g={g} byId={byId} playing={playing} />
          <p className="text-center font-bold" style={{ fontSize: u(3.2) }}>
            Голосів: {g.done.length}
          </p>
        </div>
      );
    case "reveal":
      return <Reveal g={g} byId={byId} />;
    case "hits":
      return <Hits g={g} byId={byId} />;
    default:
      return null;
  }
}

/** Три кроки гри */
function Steps() {
  const list = [
    { t: "Слухай", d: "Фраза звучить задом наперед", a: -1 },
    { t: "Повтори", d: "Скажи цю абракадабру в мікрофон", a: 0 },
    { t: "Перевертаємо", d: "І чуємо, що вийшло насправді", a: 1 },
  ];
  return (
    <ol className="flex flex-col" style={{ gap: u(2.6) }}>
      {list.map((x, i) => (
        <motion.li key={x.t} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 1.1 }} className="rv-paper flex items-center" style={{ gap: u(2.6), padding: `${u(2.2)} ${u(3)}`, borderRadius: u(1.4) }}>
          <svg viewBox="0 0 60 60" style={{ width: u(12), height: u(12), flex: "none" }}>
            <circle cx="30" cy="30" r="28" fill={["#f2a63b", "#d9552c", "#1f7a5b"][i]} />
            {x.a === 0 ? <circle cx="30" cy="30" r="12" fill="#fff6e6" /> : <path d={x.a < 0 ? "M40 16V44L18 30Z" : "M21 16V44L43 30Z"} fill="#fff6e6" />}
          </svg>
          <div>
            <div className="rv-h" style={{ fontSize: u(5.6) }}>
              {x.t}
            </div>
            <div className="font-semibold" style={{ fontSize: u(3), lineHeight: 1.25 }}>
              {x.d}
            </div>
          </div>
        </motion.li>
      ))}
    </ol>
  );
}

function MicCheck({ g, byId }: { g: RevPublic; byId: ById }) {
  const allowed = micAllowed();
  const people = [...byId.values()].filter((p) => !p.bot);
  return (
    <div className="rv-paper flex flex-col" style={{ gap: u(2.4), padding: u(4), borderRadius: u(1.6), fontSize: u(3.1), lineHeight: 1.35 }}>
      {g.tv === "unknown" && (
        <>
          <h3 className="rv-h" style={{ fontSize: u(5.6) }}>
            Браузер питає про мікрофон
          </h3>
          <p>Натисніть «Дозволити» вгорі цієї сторінки. Говорити будемо в комп'ютер, а телефон стане кнопкою запису.</p>
        </>
      )}
      {g.tv === "no" && (
        <>
          <h3 className="rv-h" style={{ fontSize: u(5.6) }}>
            {allowed ? "Мікрофон не знайдено" : "Цей екран не чує"}
          </h3>
          <p>{allowed ? "Під'єднайте мікрофон або дозвольте його в налаштуваннях сайту — значок ліворуч від адреси." : "Мікрофон працює, коли екран відкрито на самому комп'ютері за адресою localhost."}</p>
          {allowed && (
            <button className="self-start rounded-lg bg-[#1c2424] px-4 py-2 font-bold text-[#f0e4c8]" onClick={() => void askMic().then((ok) => reportMic(g.studio, ok))}>
              Спробувати ще раз
            </button>
          )}
          <p className="font-bold">Або пишіть на свої телефони: кнопка вже там.</p>
        </>
      )}
      {g.tv === "ok" && <h3 className="rv-h" style={{ fontSize: u(5.6) }}>Мікрофон є. Починаємо!</h3>}
      {g.tv !== "ok" && (
        <div className="flex flex-wrap" style={{ gap: u(1.4) }}>
          {people.map((p) => (
            <span key={p.id} className="flex items-center rounded-full font-bold" style={{ gap: u(1), padding: `${u(0.5)} ${u(1.8)} ${u(0.5)} ${u(0.5)}`, fontSize: u(2.8), background: g.phones.includes(p.id) ? "#a9dcc0" : "#cdbb90" }}>
              <Avatar avatar={p.avatar} size={30} />
              {p.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Хто сьогодні біля мікрофона */
function Lineup({ g, byId }: { g: RevPublic; byId: ById }) {
  const twist = g.twist ? REV_TWISTS[g.twist] : null;
  return (
    <div className="flex flex-col" style={{ gap: u(3) }}>
      {twist && g.phase === "card" && (
        <motion.div initial={{ scale: 1.3, rotate: -5, opacity: 0 }} animate={{ scale: 1, rotate: -2, opacity: 1 }} transition={{ delay: 0.9, type: "spring", damping: 13 }} className="rv-paper self-start" style={{ padding: `${u(1.6)} ${u(3)}`, borderRadius: u(1), borderBottom: `${u(0.9)} solid var(--rust)` }}>
          <div className="rv-h" style={{ fontSize: u(5.4) }}>
            {twist.title}
          </div>
          <div className="font-semibold" style={{ fontSize: u(2.7) }}>
            {twist.text}
          </div>
        </motion.div>
      )}
      {g.author && <Row label="Каже фразу" ids={[g.author]} byId={byId} />}
      <Row label={g.kind === "chain" ? "Повторюють по черзі" : "Повторюють"} ids={g.performers} byId={byId} />
    </div>
  );
}

function Row({ label, ids, byId }: { label: string; ids: string[]; byId: ById }) {
  return (
    <div>
      <div className="rv-label" style={{ fontSize: u(3) }}>
        {label}
      </div>
      <div className="flex flex-wrap" style={{ gap: `${u(1.4)} ${u(3)}`, marginTop: u(1.2) }}>
        {ids.map((id) => {
          const p = byId.get(id);
          return (
            p && (
              <span key={id} className="flex items-center font-bold" style={{ gap: u(1.4), fontSize: u(ids.length > 4 ? 3.4 : 4.4) }}>
                <Avatar avatar={p.avatar} size={ids.length > 4 ? 40 : 52} />
                {p.name}
              </span>
            )
          );
        })}
      </div>
    </div>
  );
}

/** Полиця з касетами: хто вже записався, хто пише, чия грає */
function Shelf({ g, byId, playing, small }: { g: RevPublic; byId: ById; playing: boolean; small?: boolean }) {
  const say = g.phase === "say";
  const ids = say ? [g.author!] : g.performers;
  const n = ids.length;
  const w = say ? 50 : small ? (n <= 2 ? 27 : n <= 4 ? 18 : 17.6) : n <= 2 ? 37 : n <= 4 ? 36 : 24;
  return (
    <div className="flex flex-wrap justify-center" style={{ gap: u(small ? 1.6 : 2.2) }}>
      {ids.map((id) => {
        const i = g.performers.indexOf(id);
        const done = g.takes.some((x) => x.by === id);
        const sounding = playing && g.play?.by === id;
        const live = g.rec?.by === id || sounding;
        const missed = !done && !live && (g.phase === "flip" || g.phase === "vote" || (g.phase === "rec" && i < g.turn));
        return (
          <Tape
            key={id}
            player={byId.get(id)}
            width={u(w)}
            state={live ? "live" : done ? "done" : "wait"}
            spin={sounding || (g.rec?.by === id && g.rec.state === "on")}
            note={missed ? "порожня" : g.rec?.by === id && g.rec.state === "ready" ? "біля мікрофона" : undefined}
          />
        );
      })}
    </div>
  );
}

function Quote({ text }: { text: string }) {
  return (
    <p className="rv-paper self-center text-center" style={{ fontFamily: "var(--hand)", fontWeight: 700, fontSize: u(6), lineHeight: 1.05, padding: `${u(1.4)} ${u(3.4)} ${u(2)}`, borderRadius: u(0.8), rotate: "-1.5deg" }}>
      {text}
    </p>
  );
}

function Options({ g, byId }: { g: RevPublic; byId: ById }) {
  const r = g.reveal;
  return (
    <div className="flex flex-col" style={{ gap: u(1.1) }} data-testid="rev-options">
      {g.options.map((t, i) => {
        const fans = r ? Object.keys(r.guesses).filter((id) => r.guesses[id] === i) : [];
        return (
          <div key={t} className="rv-opt rv-paper" data-right={r ? r.right === i : undefined} style={{ fontSize: u(3.7) }}>
            <span className="min-w-0 flex-1">{t}</span>
            {fans.map((id) => (
              <Avatar key={id} avatar={byId.get(id)?.avatar ?? 0} size={30} />
            ))}
          </div>
        );
      })}
      {!r && (
        <p className="text-right font-bold" style={{ fontSize: u(2.8) }}>
          Відповідей: {g.done.length}
        </p>
      )}
    </div>
  );
}

/** Скільки балів і наскільки схоже */
function Reveal({ g, byId }: { g: RevPublic; byId: ById }) {
  const [open, setOpen] = useState(0);
  const n = g.takes.length;
  useEffect(() => {
    // Спершу дослухаємо оригінал, далі штампуємо касети одну за одною
    const start = (g.play?.clip.ms ?? 1500) + 500;
    const ts = Array.from({ length: n }, (_, i) =>
      setTimeout(() => {
        sfx.stamp();
        setOpen(i + 1);
      }, start + i * 450),
    );
    return () => ts.forEach(clearTimeout);
  }, [n, g.round, !!g.play]); // eslint-disable-line react-hooks/exhaustive-deps
  const gained = Object.entries(g.reveal?.gained ?? {}).sort((a, b) => b[1] - a[1]);
  const w = n <= 2 ? 33 : n <= 4 && g.options.length ? 17.6 : n <= 4 ? 34 : 24;
  return (
    <div className="flex flex-col" style={{ gap: u(2.4) }}>
      {n > 0 ? (
        <div className="flex flex-wrap justify-center" style={{ gap: u(1.6) }}>
          {g.takes.map((x, i) => (
            <Tape key={x.by} player={byId.get(x.by)} width={u(w)} state="done" sim={i < open ? x.sim : null} />
          ))}
        </div>
      ) : (
        <p className="text-center font-bold" style={{ fontSize: u(4) }}>
          Ніхто нічого не записує. Плівка порожня, совість теж.
        </p>
      )}
      {g.options.length > 0 && n <= 4 && <Options g={g} byId={byId} />}
      <div className="flex flex-wrap justify-center" style={{ gap: `${u(1)} ${u(2.4)}` }}>
        {gained.map(([id, pts]) => (
          <span key={id} className="flex items-center font-bold" style={{ gap: u(0.9), fontSize: u(3.1) }}>
            <Avatar avatar={byId.get(id)?.avatar ?? 0} size={32} />
            <span style={{ color: "var(--amber)" }}>+{pts}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Hits({ g, byId }: { g: RevPublic; byId: ById }) {
  return (
    <div className="flex flex-col" style={{ gap: u(2.2) }}>
      {g.hits.map((h, i) => {
        const now = i === g.hits.length - 1;
        return (
          <motion.div key={h.clip.url} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} className="flex items-center" style={{ gap: u(2.6) }}>
            <Tape player={byId.get(h.by)} width={u(28)} state={now ? "live" : "done"} spin={now} />
            <div className="min-w-0">
              <div className="rv-label" style={{ fontSize: u(2.9) }}>
                {h.note}
              </div>
              <div className="rv-h" style={{ fontSize: u(4.8) }}>
                «{h.text}»
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
