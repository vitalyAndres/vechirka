import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AVATARS, CIT_RARE, CIT_TWISTS, citBoard, citKm, type CitPublic, type CitRow } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { once } from "../../lib/once";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import { citiesLine } from "../narration";
import type { HostGameProps } from "../types";
import { Globe } from "./Globe";
import "./cities.css";

type ById = Map<string, PlayerView>;
const u = (n: number) => `calc(var(--u) * ${n})`;
const up = (s: string) => s.toLocaleUpperCase("uk");
const nameOf = (byId: ById, id: string | null | undefined) => (id && byId.get(id)?.name) || "Автопілот";

export function CitiesHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<CitPublic>(state);
  const byId: ById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const { fraction } = useCountdown(g?.timer ?? null, g?.serverNow ?? 0);
  const at = g?.phase === "board" ? (1 - fraction) * citBoard(g.rows.length).total : 0;
  const flying = g?.phase === "board" && at >= citBoard(g.rows.length).fly;
  useNarration(g ? citiesLine(g, byId, flying) : null);
  // Точний годинник для кадрів глобуса
  const offset = useRef(0);
  const timer = useRef<CitPublic["timer"]>(null);
  useEffect(() => {
    if (!g) return;
    offset.current = g.serverNow - Date.now();
    timer.current = g.timer;
  }, [g]);
  const clock = useRef(() => {
    const t = timer.current;
    return t ? Math.max(0, Math.min(1, 1 - (t.endsAt - Date.now() - offset.current) / t.duration)) : 1;
  });
  useStage(g && g.phase !== "final" ? "cities" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <div className="ct tv-stage" data-testid="cities" data-phase={g.phase}>
      <div className="ct-in">
        <Globe g={g} byId={byId} clock={clock.current} />
        <div className="tv-stage-top">
          <div className="ct-panel">
            <Panel g={g} byId={byId} at={at} flying={flying} />
          </div>
        </div>
        {g.phase !== "intro" && g.phase !== "trip" && (
          <div className="ct-road">
            <b>{citKm(g.totalKm)}</b> позаду
            <span>
              {g.mode === "chain" ? "Хід" : "Рейс"} {g.round} з {g.rounds}
            </span>
          </div>
        )}
      </div>
      <Sounds g={g} at={at} flying={flying} />
    </div>
  );
}

function Sounds({ g, at, flying }: { g: CitPublic; at: number; flying: boolean }) {
  const shown = g.phase === "board" ? g.rows.filter((_, i) => at >= citBoard(g.rows.length).row(i)).length : 0;
  useEffect(() => {
    const id = `cit-${g.round}-${g.phase}`;
    if (g.phase === "letter") once(id, () => sfx.flaps(0.9));
    if (g.phase === "turn") once(id, () => sfx.airport());
    if (g.phase === "steal") once(id, () => sfx.wrong());
    if (g.phase === "landed") once(id, () => sfx.jet());
    if (g.phase === "trip") once(id, () => sfx.fanfare());
  }, [g.round, g.phase]);
  useEffect(() => {
    if (g.ways.length) once(`cit-${g.round}-way-${g.ways.length}`, () => sfx.jet());
  }, [g.round, g.ways.length]);
  useEffect(() => {
    if (shown) once(`cit-${g.round}-row-${shown}`, () => sfx.flaps(0.5));
  }, [g.round, shown]);
  useEffect(() => {
    if (flying) once(`cit-${g.round}-fly`, () => (sfx.ding(), sfx.jet()));
  }, [g.round, flying]);
  return null;
}

// ---------- Табло ----------

const DRUM = "АБВГДЕЄЖЗІКЛМНОПРСТУФХЦЧШЮЯ";

/** Рядок табло-перекидки: літери миготять і одна за одною стають на місце */
export function Flaps({ text, hi = -1, size, still = false }: { text: string; hi?: number; size: number; still?: boolean }) {
  const calm = !!useReducedMotion() || still;
  const chars = [...up(text)];
  const [tick, setTick] = useState(calm ? 99 : 0);
  useEffect(() => {
    if (calm) return setTick(99);
    setTick(0);
    let n = 0;
    const id = setInterval(() => {
      setTick(++n);
      if (n > chars.length + 6) clearInterval(id);
    }, 55);
    return () => clearInterval(id);
  }, [text, calm]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className="ct-flaps" data-small={size < 5 || undefined} style={{ fontSize: u(size) }} aria-label={text} role="img">
      {chars.map((c, i) => {
        const done = tick >= i + 5;
        const gap = c === " ";
        return (
          <i key={i} data-gap={gap || undefined} data-hi={(i === hi && done) || undefined}>
            {gap ? "" : done ? c : DRUM[(i * 7 + tick * 5) % DRUM.length]}
          </i>
        );
      })}
    </span>
  );
}
/** Щоб назва влізла в ширину w (у сотих висоти екрана) */
const flapSize = (text: string, w: number, max: number) => Math.min(max, w / (text.length * 0.94));

function Panel({ g, byId, at, flying }: { g: CitPublic; byId: ById; at: number; flying: boolean }) {
  switch (g.phase) {
    case "intro":
      return <Intro g={g} />;
    case "letter":
      return <Letter key={g.round} g={g} />;
    case "answer":
      return <Answer g={g} byId={byId} />;
    case "board":
      return <Board g={g} byId={byId} at={at} flying={flying} />;
    case "turn":
    case "steal":
      return <Turn g={g} byId={byId} />;
    case "landed":
      return <Landed key={g.round} g={g} byId={byId} />;
    case "trip":
      return <Trip g={g} byId={byId} />;
    default:
      return null;
  }
}

const RULES: Record<CitPublic["mode"], [string, string][]> = {
  main: [
    ["Б", "Місто на останню літеру попереднього. Пишуть усі водночас"],
    ["КМ", "Бали за відстань і рідкісність: перлина поруч варта океану"],
    ["½", "Назвали те саме? Крісло одне, бали навпіл"],
  ],
  chain: [
    ["Б", "Місто на останню літеру попереднього. По черзі"],
    ["КМ", "Бали за відстань, рідкісність і швидкість"],
    ["!", "Хтось не встигає? Рейс перехоплює перший із решти"],
  ],
  ukraine: [
    ["Б", "Лише українські міста й селища. Пишуть усі водночас"],
    ["КМ", "Бали за відстань і рідкісність: маленькі містечка в ціні"],
    ["½", "Назвали те саме? Крісло одне, бали навпіл"],
  ],
};

function Intro({ g }: { g: CitPublic }) {
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col justify-center" style={{ gap: u(4) }}>
      <div>
        <Flaps text="Міста" size={13.5} hi={4} />
        <p style={{ fontSize: u(3.5), marginTop: u(2.6), fontWeight: 600, color: "#ffc814" }}>
          Виліт: {g.from!.name}. Далі на «{up(g.letter)}»
        </p>
      </div>
      {RULES[g.mode].map(([mark, text], i) => (
        <motion.div key={mark} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.4 }} className="flex items-center" style={{ gap: u(2.6) }}>
          <span className="ct-sign shrink-0" style={{ width: u(11), height: u(11), fontSize: u(mark.length > 1 ? 4.8 : 7) }}>
            {mark}
          </span>
          <span style={{ fontSize: u(3.4), lineHeight: 1.22, fontWeight: 600 }}>{text}</span>
        </motion.div>
      ))}
    </motion.div>
  );
}

const WHY = { mute: "мовчить", again: "щойно була", few: "уже нічим крити" } as const;

function Skips({ g }: { g: CitPublic }) {
  if (g.letterAt < 0) return <p className="ct-dim">На жодну літеру назви міст не лишилось, тож беремо іншу</p>;
  if (!g.skipped.length) return null;
  return (
    <p className="ct-dim">
      {g.skipped.map((s, i) => (
        <span key={s.ch}>
          {i > 0 && ", "}
          <b>{up(s.ch)}</b> {WHY[s.why]}
        </span>
      ))}
    </p>
  );
}

function Bonus({ g, small = false }: { g: CitPublic; small?: boolean }) {
  if (!g.twist && !g.double) return null;
  const t = g.twist && CIT_TWISTS[g.twist];
  return (
    <div className="ct-note" style={{ padding: `${u(small ? 1.4 : 2.2)} ${u(2.6)}` }} data-testid="cit-twist">
      <b style={{ fontSize: u(small ? 3.2 : 4.4) }}>{t ? t.title : g.mode === "chain" ? "Останнє коло" : "Останній рейс"}</b>
      <span style={{ fontSize: u(small ? 2.6 : 3.2) }}>{t ? (g.area === "ukraine" && t.ua) || t.text : "Усі бали подвійні"}</span>
    </div>
  );
}

function Letter({ g }: { g: CitPublic }) {
  const from = g.from!;
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col justify-center" style={{ gap: u(3.4) }}>
      <div>
        <p className="ct-dim" style={{ marginBottom: u(1.6) }}>
          Ми тут: {from.place}
        </p>
        <Flaps text={from.name} hi={g.letterAt} size={flapSize(from.name, 58, 9)} />
        <div style={{ marginTop: u(1.8), minHeight: u(3.6) }}>
          <Skips g={g} />
        </div>
      </div>
      <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.75, type: "spring", stiffness: 320, damping: 20 }} className="flex items-center" style={{ gap: u(4) }}>
        <span className="ct-sign" style={{ width: u(30), height: u(30), fontSize: u(23) }} data-testid="cit-letter">
          {up(g.letter)}
        </span>
        <span style={{ fontSize: u(5), fontWeight: 800, lineHeight: 1.1 }}>
          Далі
          <br />
          місто на «{up(g.letter)}»
        </span>
      </motion.div>
      <Bonus g={g} />
    </motion.div>
  );
}

function TimeBar({ g }: { g: CitPublic }) {
  const { fraction, seconds, active } = useCountdown(g.timer, g.serverNow);
  useEffect(() => {
    if (active && seconds <= 5 && seconds > 0) once(`cit-tick-${g.round}-${g.phase}-${seconds}`, () => sfx.tickUrgent(seconds));
  }, [seconds]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex items-center" style={{ gap: u(2) }}>
      <div className="ct-bar">
        <i style={{ width: `${fraction * 100}%`, background: seconds <= 5 ? "#ff5b3a" : undefined }} />
      </div>
      <b className="tabular-nums" style={{ fontSize: u(4.6), minWidth: u(6), textAlign: "right" }}>
        {seconds}
      </b>
    </div>
  );
}

function Head({ g, children }: { g: CitPublic; children: ReactNode }) {
  return (
    <div className="flex items-center" style={{ gap: u(3) }}>
      <span className="ct-sign shrink-0" style={{ width: u(19), height: u(19), fontSize: u(14.5) }} data-testid="cit-letter">
        {up(g.letter)}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function Answer({ g, byId }: { g: CitPublic; byId: ById }) {
  const n = g.order.length;
  const tall = Math.min(8, (g.twist || g.double ? 46 : 57) / n - 0.5);
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col" style={{ gap: u(2.4) }}>
      <Head g={g}>
        <p style={{ fontSize: u(4.8), fontWeight: 800, lineHeight: 1.1 }}>Місто на «{up(g.letter)}»</p>
        <p className="ct-dim" style={{ marginTop: u(0.8) }}>
          Летимо з: {g.from!.name}
        </p>
      </Head>
      <TimeBar g={g} />
      <Bonus g={g} small />
      <div className="ct-board min-h-0 flex-1">
        {g.order.map((id) => {
          const p = byId.get(id);
          const w = g.ways.find((x) => x.id === id);
          if (!p) return null;
          return (
            <div key={id} className="ct-line" style={{ height: u(tall) }} data-alb={`cit-seat-${id}`} data-on={!!w || undefined}>
              <span className="ct-ava" style={{ background: AVATARS[p.avatar]?.color, height: u(tall - 2.2), width: u(tall - 2.2), fontSize: u(tall * 0.44) }}>
                {AVATARS[p.avatar]?.emoji}
              </span>
              <b className="min-w-0 flex-1 truncate" style={{ fontSize: u(3.4) }}>
                {p.name}
              </b>
              <span className="shrink-0" style={{ fontSize: u(3), color: g.bird === id ? "#ff8a6b" : w ? "#ffc814" : "#8b98a5", fontWeight: 700 }}>
                {g.bird === id ? "птах у двигуні" : w ? `у небі, ${citKm(w.km)}` : p.connected ? "шукає місто" : "без зв'язку"}
              </span>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}

export function Pips({ rare, size }: { rare: number; size: string }) {
  return (
    <span className="ct-pips" style={{ fontSize: size }} title={CIT_RARE[rare - 1]}>
      {[1, 2, 3].map((i) => (
        <i key={i} data-on={rare > i || undefined} />
      ))}
    </span>
  );
}

function Board({ g, byId, at, flying }: { g: CitPublic; byId: ById; at: number; flying: boolean }) {
  const plan = citBoard(g.rows.length);
  const top = g.rows.find((r) => r.win)!;
  // Найдорожчий рейс — угорі: рядки з'являються знизу вгору
  const rows = g.rows.map((r, i) => ({ r, on: at >= plan.row(i) })).reverse();
  const tall = rows.length > 6 ? 8.3 : 9.6;
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col" style={{ gap: u(2) }}>
      <div className="flex items-baseline justify-between" style={{ fontSize: u(4.4), fontWeight: 800 }}>
        <span>{flying ? (top.by ? "Далі летимо сюди" : "Веде автопілот") : "Табло рейсів"}</span>
        <span style={{ color: "#ffc814" }}>на «{up(startOf(top.name))}»</span>
      </div>
      <div className="ct-board">
        {rows.map(({ r, on }) => (
          <div key={r.by ?? "auto"} className="ct-line" style={{ height: u(tall) }} data-win={(flying && r.win) || undefined} data-off={(flying && !r.win) || undefined} data-testid="cit-row">
            {on && <RowView r={r} byId={byId} tall={tall} />}
          </div>
        ))}
      </div>
      {flying && top.by && <Parts r={top} />}
    </motion.div>
  );
}
const startOf = (name: string) => (name[0] === "Ґ" ? "Г" : name[0]);

function RowView({ r, byId, tall }: { r: CitRow; byId: ById; tall: number }) {
  const p = r.by ? byId.get(r.by) : null;
  return (
    <>
      <span className="ct-ava" style={{ background: p ? AVATARS[p.avatar]?.color : "#8b98a5", height: u(tall - 3), width: u(tall - 3), fontSize: u(tall * 0.42) }}>
        {p ? AVATARS[p.avatar]?.emoji : "✈"}
      </span>
      <span className="flex min-w-0 flex-1 flex-col" style={{ gap: u(0.7) }}>
        <Flaps text={r.name} size={flapSize(r.name, 40, 3.5)} />
        <span className="flex items-center truncate" style={{ fontSize: u(2.3), color: "#b8c3cc", gap: u(1.2), fontWeight: 600 }}>
          <Pips rare={r.rare} size={u(1.7)} />
          <span className="truncate">
            {r.place}, {citKm(r.km)}
          </span>
          {r.twins > 1 && <span className="ct-half">навпіл</span>}
        </span>
      </span>
      <b className="shrink-0 tabular-nums" style={{ fontSize: u(4.6), color: "#ffc814" }}>
        {r.by ? r.points : "—"}
      </b>
    </>
  );
}

function Parts({ r }: { r: CitRow }) {
  return (
    <div className="ct-parts" style={{ fontSize: u(2.7) }}>
      {r.parts.map(([label, n], i) => (
        <motion.span key={label + i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 * i }}>
          {label} <b>{label === "×2" ? `+${n}` : n > 0 ? `+${n}` : `−${-n}`}</b>
        </motion.span>
      ))}
    </div>
  );
}

function Turn({ g, byId }: { g: CitPublic; byId: ById }) {
  const steal = g.phase === "steal";
  const who = byId.get((steal ? g.missed : g.turn) ?? "");
  return (
    <motion.div key={`${g.round}-${g.phase}`} {...phaseIn} className="flex h-full flex-col" style={{ gap: u(3) }}>
      <Head g={g}>
        <p style={{ fontSize: u(4.8), fontWeight: 800, lineHeight: 1.1 }}>Місто на «{up(g.letter)}»</p>
        <div style={{ marginTop: u(0.8) }}>
          <Skips g={g} />
        </div>
      </Head>
      <TimeBar g={g} />
      <div className="ct-card flex flex-col items-center justify-center text-center" style={{ padding: u(4), gap: u(2), flex: "1 1 0" }}>
        {who && <Avatar avatar={who.avatar} size={Math.round(window.innerHeight * 0.13)} dimmed={steal} />}
        <b style={{ fontSize: u(7), lineHeight: 1.05 }} className="line-clamp-2">
          {steal ? "Рейс вільний!" : (who?.name ?? "?")}
        </b>
        <span style={{ fontSize: u(3.4), color: "#ffc814", fontWeight: 700 }}>{steal ? `${who?.name ?? "?"} запізнюється. Хто перший, той летить` : "Реєстрація відкрита"}</span>
      </div>
      <Bonus g={g} small />
      {!steal && g.next && g.next !== g.turn && (
        <p className="ct-dim">
          Далі черга: <b>{nameOf(byId, g.next)}</b>
        </p>
      )}
    </motion.div>
  );
}

function Landed({ g, byId }: { g: CitPublic; byId: ById }) {
  const r = g.rows[0];
  if (!r) return null;
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col justify-center" style={{ gap: u(3.2) }}>
      <p style={{ fontSize: u(3.8), fontWeight: 700, color: "#ffc814" }}>{r.by ? `${nameOf(byId, r.by)}${g.missed ? " перехоплює рейс" : ""}` : "Веде автопілот"}</p>
      <Flaps text={r.name} hi={g.letterAt} size={flapSize(r.name, 58, 9.5)} />
      <p className="flex items-center" style={{ fontSize: u(3.6), fontWeight: 600, gap: u(1.6) }}>
        <Pips rare={r.rare} size={u(2.4)} /> {CIT_RARE[r.rare - 1]}
      </p>
      <p style={{ fontSize: u(3.6), fontWeight: 600 }}>
        {r.place}, {citKm(r.km)}
      </p>
      {r.by && (
        <>
          <b style={{ fontSize: u(12), lineHeight: 1, color: "#ffc814" }} className="tabular-nums">
            +{r.points}
          </b>
          <Parts r={r} />
        </>
      )}
    </motion.div>
  );
}

function Trip({ g, byId }: { g: CitPublic; byId: ById }) {
  const { fraction } = useCountdown(g.timer, g.serverNow);
  const k = Math.min(1, (1 - fraction) / 0.8);
  const now = k * (g.trail.length - 1);
  const km = g.trail.reduce((a, s, i) => a + (i ? s.km * Math.max(0, Math.min(1, now - (i - 1))) : 0), 0);
  const laps = km / 40_075;
  const n = g.trail.length;
  const tall = Math.min(5.4, 52 / n);
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col" style={{ gap: u(2.2) }}>
      <div>
        <p style={{ fontSize: u(3.6), fontWeight: 700, color: "#ffc814" }}>Увесь маршрут</p>
        <b className="tabular-nums" style={{ fontSize: u(9.5), lineHeight: 1.05 }}>
          {citKm(km)}
        </b>
        <p className="ct-dim">{g.area === "world" ? `Навколо Землі: ${laps.toFixed(1).replace(".", ",")} раза. Країн: ${g.visited.length}` : `Областей на маршруті: ${g.visited.length}`}</p>
      </div>
      <div className="ct-board min-h-0">
        {g.trail.map((s, i) => (
          <div key={i} className="ct-line" style={{ height: u(tall), opacity: i <= now + 0.15 ? 1 : 0.12, padding: `0 ${u(1.6)}` }}>
            <i className="shrink-0 rounded-full" style={{ width: u(1.8), height: u(1.8), background: s.by ? AVATARS[byId.get(s.by)?.avatar ?? 0]?.color : "#fff" }} />
            <b className="min-w-0 flex-1 truncate" style={{ fontSize: u(Math.min(3.1, tall * 0.66)) }}>
              {s.name}
            </b>
            <span className="shrink-0" style={{ fontSize: u(Math.min(2.6, tall * 0.56)), color: "#b8c3cc" }}>
              {i === 0 ? "виліт" : s.by ? nameOf(byId, s.by) : "автопілот"}
            </span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
