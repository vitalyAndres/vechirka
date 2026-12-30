import type { Fx, StVoice } from "../../lib/voice/cast";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { CURSE_FX, CURSE_MANNERS, CURSE_NPC, CURSE_POINTS, type CurseFighter, type CurseManner, type CursePublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { burst } from "../../lib/confetti";
import { phaseIn } from "../../lib/phase";
import { useReading } from "../../lib/reading";
import { sfx } from "../../lib/sfx";
import { speak, useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FitColumn } from "../common";
import { FinalHost } from "../Final";
import { curseCall, curseLine } from "../narration";
import type { HostGameProps } from "../types";
import { Dynamite } from "./Dynamite";
import { Dawn, Duelist, Target, Zoya, fighterName } from "./Field";
import { Bolt, FxIcon, Midnight } from "./Magic";
import "./curse.css";

type ById = Map<string, PlayerView>;

export function CurseHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<CursePublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? curseLine(g, byId) : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <FitColumn>
      <Meadow g={g} byId={byId} players={players} />
    </FitColumn>
  );
}

function Meadow({ g, byId, players }: { g: CursePublic; byId: ById; players: PlayerView[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setU(Math.min(el.clientWidth / 1180, el.clientHeight / 520));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const stage = ["fight", "snap", "echo", "clash", "vote", "bomb", "fall"].includes(g.phase);
  return (
    <div ref={box} className="cu sticker min-h-0 flex-1 overflow-hidden !rounded-2xl" data-testid="curse" data-phase={g.phase} data-magic={g.magic} style={{ fontSize: 16 * (u || 1) }}>
      {g.magic ? <Midnight caw={g.phase === "fall"} /> : <Dawn caw={g.phase === "fall"} />}
      {stage ? (
        <Stage key={`${g.round}-${g.duel}`} g={g} byId={byId} players={players} u={u} />
      ) : (
        <motion.div key={`${g.phase}-${g.round}`} {...phaseIn} className="absolute inset-0 flex flex-col" style={{ padding: "1.3em 2em", gap: ".9em" }}>
          {g.phase === "intro" ? <Intro u={u} g={g} /> : g.phase === "dirt" ? <DirtBoard g={g} byId={byId} players={players} /> : <Prepare g={g} byId={byId} />}
        </motion.div>
      )}
    </div>
  );
}

const RULES: [string, string][] = [
  ["Компромат", "Друзі пишуть, чого соромиться твій суперник. Туди й цілься"],
  ["Прокляття", "Пишеш власними словами й обираєш, яким голосом його виголосити"],
  ["Капелюх і відповідь", "Поки клянуть, тримай капелюх. А тоді відгавкнись, зала підкаже"],
  ["Динаміт", "Лайка на літеру, і він у руках суперника. Коли бахне, не знає ніхто"],
];
const MAGIC_RULES: [string, string][] = [
  ["Закляття", "Паличка каже, на що перетворить, а назву вигадуєш ти"],
  ["Прокляття", "Пишеш власними словами. Компромат на суперника зливають друзі"],
  ["Руни", "Промені схрещуються: хто точніше й швидше обводить, той дужчий"],
  ["Наслідки", "Хто програв, цілу наступну ніч квакає, заїкається або вибачається"],
];
const BOMB_RULES: [string, string][] = [
  ["Літера", "Динаміт у руках, на екрані літера. Пиши лайку на неї"],
  ["Кидай", "Лайка годиться, і динаміт уже в суперника. А літера нова"],
  ["Гніт", "Коли вибухне, не знає ніхто. У кого в руках, той програв"],
  ["Зала", "Хвалить, бракує халтуру й підливає гасу"],
];

function Intro({ u, g }: { u: number; g: CursePublic }) {
  const magic = g.magic;
  const only = g.kind === "bomb";
  const rules = magic ? MAGIC_RULES : only ? BOMB_RULES : RULES;
  const p = CURSE_POINTS;
  return (
    <>
      <div className="text-center">
        <div className="cu-title" style={{ fontSize: "4em" }}>
          {magic ? "Магічна дуель" : "Матюкальна дуель"}
        </div>
        <div className="cu-sub" style={{ fontSize: "1.35em", fontWeight: 700 }}>{magic ? "Змахнути паличкою й матюкнутись" : "До бар'єру, зараза"}</div>
      </div>
      <div className="mx-auto grid grid-cols-2" style={{ width: "40em", gap: ".8em" }}>
        {rules.map(([t, text], i) => (
          <motion.div key={t} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.3 }} className="cu-card" style={{ padding: ".7em 1em" }}>
            <b className="cu-title block" style={{ fontSize: "1.4em" }}>
              {t}
            </b>
            <span style={{ fontSize: "1.15em", fontWeight: 600 }}>{text}</span>
          </motion.div>
        ))}
      </div>
      <div className="mx-auto flex flex-wrap justify-center" style={{ width: "40em", gap: ".5em" }}>
        <span className="cu-tag">Перемога +{p.win}</span>
        {!only && <span className="cu-tag">Голос +{p.vote}</span>}
        {!only && <span className="cu-tag">По болючому +{p.weak}</span>}
        {!only && <span className="cu-tag">Без іскор +{p.own}</span>}
        <span className="cu-tag">{only ? "Влучна лайка" : magic ? "Ковпак на місці" : "Капелюх на місці"} +{only ? p.hit : p.hat}</span>
      </div>
      {u > 0 && (
        <>
          <Duelist id={CURSE_NPC} p={undefined} side="left" state="stand" px={u} magic={magic} />
          <Duelist id={CURSE_NPC} p={undefined} side="right" state="stand" px={u} magic={magic} fx={magic ? "toad" : null} />
        </>
      )}
    </>
  );
}

/** Аватар у розмірі літер */
export function Face({ id, byId, em }: { id: string; byId: ById; em: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [px, setPx] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => setPx(el.clientWidth);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const p = byId.get(id);
  return (
    <span ref={ref} className="cu-face-sm" style={{ width: `${em}em`, height: `${em}em` }}>
      {id === CURSE_NPC ? <Zoya /> : p && px > 0 && <Avatar avatar={p.avatar} size={px} />}
    </span>
  );
}

function Clock({ g }: { g: CursePublic }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const last = useRef(0);
  useEffect(() => {
    if (seconds <= 5 && seconds > 0 && seconds !== last.current) sfx.tick();
    last.current = seconds;
  }, [seconds]);
  return (
    <span className="cu-tag cu-title tabular-nums" data-hot={seconds <= 10} style={{ fontSize: "1.6em" }} data-testid="curse-clock">
      {seconds}
    </span>
  );
}

const PREP: Partial<Record<CursePublic["phase"], [string, string]>> = {
  roundIntro: ["Хто проти кого", "Під іменем болюче місце. Туди й цільтесь"],
  poison: ["Слово-отрута", "Кожен вигадує супернику одне слово. Без нього до бар'єра не пустять"],
  write: ["Пишемо прокляття", "Власними словами, на телефоні. Компромат у вас перед очима"],
};
const prep = (g: CursePublic): [string, string] =>
  g.phase === "roundIntro" && g.kind === "bomb"
    ? g.magic
      ? ["Кипляче зілля", "Лайка на літеру, і колба вже в руках суперника"]
      : ["Динаміт", "Лайка на літеру, і він уже в руках суперника"]
    : g.phase === "write" && g.magic
      ? ["Пишемо закляття", "Назву вигадуєте самі. Наслідки понесе суперник"]
      : (PREP[g.phase] ?? ["", ""]);

/** Компромат пишуть про всіх одразу, тож на екрані вся компанія під підозрою */
function DirtBoard({ g, byId, players }: { g: CursePublic; byId: ById; players: PlayerView[] }) {
  return (
    <>
      <div className="flex items-start justify-between" style={{ gap: "1em" }}>
        <div>
          <div className="cu-title" style={{ fontSize: "2.7em" }}>
            Здавайте компромат
          </div>
          <div className="cu-sub" style={{ fontSize: "1.25em", fontWeight: 700 }}>
            Пишете про двох друзів, а потім туди цілитимуть. Правда бажана, але не обов'язкова
          </div>
        </div>
        <Clock g={g} />
      </div>
      <div className="flex flex-1 flex-wrap content-center items-center justify-center" style={{ gap: "1.2em 1.6em" }}>
        {players
          .filter((p) => g.actors.includes(p.id))
          .map((p, i) => (
            <div key={p.id} className="cu-poster" style={{ rotate: `${[-3, 2, -1.5, 3][i % 4]}deg` }}>
              <i>Розшукується сором</i>
              <Face id={p.id} byId={byId} em={players.length > 6 ? 4.2 : 5.4} />
              <b className="cu-title w-full truncate text-center" style={{ fontSize: "1.25em" }}>
                {p.name}
              </b>
              <span className="cu-tag" data-hot={g.done.includes(p.id)} style={{ fontSize: ".95em" }}>
                {g.done.includes(p.id) ? "донос здано" : "пише донос"}
              </span>
            </div>
          ))}
      </div>
    </>
  );
}

function Prepare({ g, byId }: { g: CursePublic; byId: ById }) {
  const [title, sub] = prep(g);
  const big = g.duels.length <= 2;
  const Side = ({ f }: { f: CurseFighter }) => (
    <div className="flex min-w-0 flex-1 flex-col items-center" style={{ gap: ".25em" }}>
      <div className={`flex max-w-full items-center ${big ? "flex-col" : ""}`} style={{ gap: big ? ".25em" : ".45em" }}>
        <Face id={f.id} byId={byId} em={big ? 5.2 : 2.9} />
        <b className="cu-title max-w-full min-w-0 truncate text-center" style={{ fontSize: big ? "1.3em" : "1.2em" }}>
          {fighterName(f.id, byId)}
        </b>
        {/* Коли пар багато, на окремий рядок місця нема: лишається значок */}
        {f.hex && !big && <FxIcon fx={f.hex} />}
      </div>
      {f.dirt && (
        <span className="cu-sore" data-small={!big}>
          <Target /> {f.dirt.text}
        </span>
      )}
      {f.hex && big && (
        <span className="cu-tag cu-hexed" style={{ fontSize: ".95em" }} data-testid="curse-hexed">
          <FxIcon fx={f.hex} /> досі {CURSE_FX[f.hex].title}
        </span>
      )}
      {g.phase !== "roundIntro" && f.id !== CURSE_NPC && (
        <span className="cu-tag" data-hot={g.done.includes(f.id)} style={{ fontSize: ".95em" }}>
          {g.done.includes(f.id) ? "готово" : g.phase === "poison" ? "вигадує" : "пише"}
        </span>
      )}
    </div>
  );
  return (
    <>
      <div className="flex items-start justify-between" style={{ gap: "1em" }}>
        <div>
          <div className="flex" style={{ gap: ".5em", marginBottom: ".5em" }}>
            {g.totalRounds > 1 && (
              <span className="cu-tag">
                {g.magic ? "Ніч" : "Світанок"} {g.round} з {g.totalRounds}
              </span>
            )}
            {g.multiplier > 1 && (
              <span className="cu-tag" data-hot>
                Бали ×{g.multiplier}
              </span>
            )}
          </div>
          <div className="cu-title" style={{ fontSize: "2.7em" }}>
            {title}
          </div>
          <div className="cu-sub" style={{ fontSize: "1.25em", fontWeight: 700 }}>{sub}</div>
        </div>
        {g.phase !== "roundIntro" && <Clock g={g} />}
      </div>
      <div className={`mx-auto grid w-full flex-1 content-center ${g.duels.length > 1 ? "grid-cols-2" : ""}`} style={{ gap: ".9em", maxWidth: g.duels.length > 1 ? undefined : "34em" }} data-testid="curse-pairs">
        {g.duels.map((d) => (
          <div key={d.a.id} className={`cu-card flex items-center ${g.duels.length > 1 ? "last:odd:col-span-2 last:odd:mx-auto last:odd:w-1/2" : ""}`} style={{ padding: big ? ".8em" : ".5em .7em", gap: ".5em" }}>
            <Side f={d.a} />
            <span className="cu-title" style={{ fontSize: "1.5em", color: "#b5483c" }}>
              проти
            </span>
            <Side f={d.b} />
          </div>
        ))}
      </div>
    </>
  );
}

/** Після левітації голос пищить, хоч би яку манеру обрано */
const TIMBRE: Record<CurseManner, { pitch: number; size: number; fx: Fx; st: StVoice }> = {
  market: { pitch: 1.2, size: 1.05, fx: "yard", st: "F2" },
  otaman: { pitch: 0.85, size: 0.8, fx: "yard", st: "M5" },
  news: { pitch: 1, size: 1, fx: "radio", st: "M4" },
  love: { pitch: 1.05, size: 0.96, fx: "night", st: "F5" },
};
/** Під «левітацією» голос стає тоненьким, як від гелію */
const voiceOf = (f: CurseFighter) => ({ ...CURSE_MANNERS[f.manner], ...TIMBRE[f.manner], ...(f.hex === "float" && { pitch: 1.2, size: 1.45, rate: 1.1 }) });

function Stage({ g, byId, players, u }: { g: CursePublic; byId: ById; players: PlayerView[]; u: number }) {
  const d = g.duels[g.duel];
  const both = [d.a, d.b];
  const id = `${g.round}-${g.duel}`;
  const heard = useReading({
    on: g.phase === "fight",
    id: `curse-${id}`,
    timer: g.timer,
    serverNow: g.serverNow,
    lineAt: [0, ...g.lineAt],
    lines: () => [{ text: curseCall(g, byId) }, ...both.map((f) => ({ text: f.text!, style: voiceOf(f) }))],
  });
  const answered = both.filter((f) => f.snap);
  const back = useReading({
    on: g.phase === "echo",
    id: `echo-${id}`,
    timer: g.timer,
    serverNow: g.serverNow,
    lineAt: both.map((f, i) => ({ f, at: g.lineAt[i] ?? 0 })).filter((x) => x.f.snap).map((x) => x.at),
    lines: () => answered.map((f) => ({ text: f.snap!, style: voiceOf(f) })),
  });
  useBarks(g, both);
  // 0 — вихід до бар'єра, 1 — говорить лівий, 2 — правий
  const turn = g.phase === "fight" ? Math.max(0, heard - 1) : g.phase === "echo" && back ? both.indexOf(answered[Math.min(back, answered.length) - 1]) + 1 : 0;
  const state = (i: number) => {
    if (g.phase === "fall") return g.fall!.down.includes(both[i].id) ? "down" : "stand";
    if (g.phase === "clash") return g.clash!.winner === null ? "shout" : "stand";
    if (turn === i + 1) return "shout";
    return turn && !g.magic ? "hurt" : "stand";
  };
  // Під час вимовляння ціль уже зачаклована; на голосуванні видно обох, на розв'язці лише тих, хто програв
  const struck = useStruck(g.magic && g.phase === "fight" && turn > 0 ? `${g.duel}-${turn}` : "");
  const fx = (i: number) => {
    const by = both[1 - i].spell?.fx ?? null;
    if (!g.magic || !by) return null;
    if (g.phase === "fight") return struck && turn === 2 - i ? by : null;
    if (g.phase === "clash") return null;
    return g.phase === "vote" || g.fall?.down.includes(both[i].id) ? by : null;
  };
  const boom = g.fall?.by === "bomb";
  return (
    <>
      {both.map((f, i) => (
        <Duelist key={f.id} id={f.id} p={byId.get(f.id)} side={i ? "right" : "left"} state={state(i)} px={u} magic={g.magic} fx={fx(i)} hatless={!f.hat && !boom} sooty={boom && g.fall!.down.includes(f.id)} />
      ))}
      {g.phase === "fight" && turn > 0 && g.gusts > 0 && <Wind key={g.gusts} from={turn === 1 ? "left" : "right"} />}
      {g.magic && g.phase === "fight" && turn > 0 && both[turn - 1].spell && <Bolt key={turn} fx={both[turn - 1].spell!.fx} from={turn === 1 ? "left" : "right"} />}
      {g.phase === "clash" && <Beams g={g} both={both} />}
      {(g.phase === "bomb" || boom) && <Flying g={g} both={both} boom={boom} />}
      <div className="absolute flex flex-col items-center" style={{ inset: "1.2em 16.5em 1em", gap: ".7em" }}>
        <div className="flex w-full items-center justify-center" style={{ gap: ".6em" }}>
          <Plate f={d.a} byId={byId} />
          <span className="cu-title" style={{ fontSize: "1.3em" }}>
            проти
          </span>
          <Plate f={d.b} byId={byId} />
        </div>
        {g.phase === "fight" && turn === 0 && (
          <motion.div {...phaseIn} className="cu-title my-auto text-center" style={{ fontSize: "4.2em" }}>
            {g.magic ? "Палички готуй!" : "До бар'єру!"}
          </motion.div>
        )}
        {g.phase === "fight" && turn > 0 && <Say key={turn} f={both[turn - 1]} at={both[2 - turn]} byId={byId} />}
        {g.phase === "snap" && <SnapBoard g={g} both={both} byId={byId} />}
        {g.phase === "echo" && turn > 0 && (
          <motion.div key={turn} initial={{ scale: 0.7 }} animate={{ scale: 1 }} className="cu-card cu-say my-auto w-full" style={{ fontSize: "2.5em" }} data-testid="curse-echo">
            {both[turn - 1].snap}
          </motion.div>
        )}
        {g.phase === "clash" && (
          <div className="mt-auto flex flex-col items-center" style={{ gap: ".3em" }}>
            <motion.div key={String(g.clash!.winner)} {...phaseIn} className="cu-title text-center" style={{ fontSize: "2.6em" }} data-testid="curse-clash-title">
              {g.clash!.winner ? `Дужчий промінь: ${fighterName(g.clash!.winner, byId)}` : g.clash!.winner === "" ? "Рівно посередині" : "Паличка на паличку!"}
            </motion.div>
            <div className="flex items-center" style={{ gap: ".6em", fontSize: "1.15em" }}>
              <span className="cu-tag">рун: {g.clash!.runes[0]}</span>
              {g.clash!.winner === null && <Clock g={g} />}
              <span className="cu-tag">рун: {g.clash!.runes[1]}</span>
            </div>
          </div>
        )}
        {g.phase === "bomb" && <Barks g={g} both={both} byId={byId} />}
        {g.phase === "vote" && (
          <>
            <Quotes both={both} byId={byId} />
            <div className="mt-auto flex items-center" style={{ gap: ".8em" }}>
              <span className="cu-title" style={{ fontSize: "2em", color: "#fbf1df" }}>
                {g.magic ? "Чиї чари дужчі?" : "Хто влучив болючіше?"}
              </span>
              <Clock g={g} />
            </div>
            <Crew ids={g.actors} done={g.done} players={players} byId={byId} />
          </>
        )}
        {g.phase === "fall" && <Fall g={g} both={both} byId={byId} />}
      </div>
    </>
  );
}

/** Подих із рупора: три смуги летять до чужого капелюха */
const Wind = ({ from }: { from: "left" | "right" }) => (
  <svg viewBox="0 0 300 90" className="cu-wind" data-from={from} aria-hidden>
    <path d="M6 22h180q30 0 30-16M30 46h230M12 70h150q26 0 26 14" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
  </svg>
);

/** Пишуть відповідь: на ТВ лише каракулі, щоб не розкрити жарт завчасу */
function SnapBoard({ g, both, byId }: { g: CursePublic; both: CurseFighter[]; byId: ById }) {
  return (
    <div className="my-auto flex w-full flex-col items-center" style={{ gap: ".9em" }} data-testid="curse-snap-tv">
      <div className="flex items-center" style={{ gap: ".7em" }}>
        <span className="cu-title" style={{ fontSize: "3em" }}>
          Відгавкуйтесь!
        </span>
        <Clock g={g} />
      </div>
      <div className="grid w-full grid-cols-2" style={{ gap: ".8em" }}>
        {both.map((f) => (
          <div key={f.id} className="cu-card flex flex-col" style={{ padding: ".7em .9em", gap: ".5em", minHeight: "9em" }}>
            <b className="cu-title truncate" style={{ fontSize: "1.3em" }}>
              {fighterName(f.id, byId)}
            </b>
            <div className="cu-scrawl" data-done={f.snapDone}>
              {f.typing.length ? f.typing.map((n, i) => <i key={i} style={{ width: `${n * 0.55 + 0.4}em` }} />) : <span style={{ fontSize: "1.2em" }}>{f.snapDone ? "" : "мовчить і кліпає"}</span>}
            </div>
            {f.snapDone && (
              <span className="cu-tag mt-auto self-start" data-hot>
                заряджено
              </span>
            )}
          </div>
        ))}
      </div>
      <span className="cu-tag text-center">Зала шепоче підказки. Голоси порівну, то виграє швидший язик</span>
    </div>
  );
}

/** Промені з двох паличок і вузол між ними */
function Beams({ g, both }: { g: CursePublic; both: CurseFighter[] }) {
  const c = g.clash!;
  const at = c.winner === null ? 50 + c.beam * 44 : c.winner === "" ? 50 : c.winner === both[0].id ? 100 : 0;
  const color = both.map((f) => CURSE_FX[f.spell!.fx].color);
  return (
    <div className="cu-beams" data-testid="curse-beams" aria-hidden>
      <i style={{ width: `${at}%`, background: color[0] }} />
      <i style={{ width: `${100 - at}%`, background: color[1], right: 0 }} />
      <b style={{ left: `${at}%` }}>
        <svg viewBox="0 0 100 100">
          <path d="M50 2l9 28 27-14-14 27 28 9-28 9 14 27-27-14-9 28-9-28-27 14 14-27-28-9 28-9-14-27 27 14z" fill="#fff" stroke="#1d1a26" strokeWidth="5" strokeLinejoin="round" />
        </svg>
      </b>
    </div>
  );
}

/** Динаміт літає над галявиною від рук до рук */
function Flying({ g, both, boom }: { g: CursePublic; both: CurseFighter[]; boom: boolean }) {
  const b = g.bomb!;
  const right = b.holder === both[1].id;
  return (
    <>
      <div className="cu-fly-x" data-right={right}>
        <div key={`${b.lines.length}-${right}`} className="cu-fly-y" data-boom={boom}>
          {boom ? (
            <svg viewBox="0 0 200 200" className="cu-boom" data-magic={g.magic} aria-hidden>
              <path d="M100 4l18 50 48-34-20 52 52 4-44 30 40 36-54-6 10 54-40-38-34 46-6-56-52 18 30-46-46-22 52-12-24-48 48 28z" fill={g.magic ? "#7fd35a" : "#ff7a2e"} stroke="#1d1a26" strokeWidth="6" strokeLinejoin="round" />
              <path d="M100 52l12 28 28-12-12 28 24 10-28 10 8 26-26-14-18 26-4-30-28 6 16-24-24-16 30-2z" fill="#ffe45c" />
            </svg>
          ) : (
            <Dynamite stage={b.stage} magic={g.magic} />
          )}
        </div>
      </div>
    </>
  );
}

function Barks({ g, both, byId }: { g: CursePublic; both: CurseFighter[]; byId: ById }) {
  const b = g.bomb!;
  const right = b.holder === both[1].id;
  const shown = b.lines.map((l, n) => ({ ...l, n })).slice(-4);
  const gas = b.gas.at(-1);
  return (
    <>
      <div className="flex flex-col items-center" style={{ gap: ".35em" }} data-testid="curse-turn">
        <motion.span key={b.letter + b.lines.length} initial={{ scale: 1.6, rotate: -14 }} animate={{ scale: 1, rotate: right ? 4 : -4 }} className="cu-letter" style={{ fontSize: "5.4em" }}>
          {b.letter.toUpperCase()}
        </motion.span>
        <span className="cu-tag cu-title" style={{ fontSize: "1.5em", maxWidth: "100%" }}>
          <span className="truncate">Лається {fighterName(b.holder, byId)}</span>
        </span>
      </div>
      <div className="flex min-h-0 w-full flex-1 flex-col justify-end" style={{ gap: ".45em", padding: "0 2.4em" }} data-testid="curse-barks">
        {shown.map((l) => (
          <motion.div key={l.n} initial={{ scale: 0.5, x: l.by === both[0].id ? "-40%" : "40%" }} animate={{ scale: 1, x: 0 }} transition={{ type: "spring", stiffness: 420, damping: 22 }} className="cu-bark" data-right={l.by === both[1].id} data-bad={l.bad} data-last={l.n === b.lines.length - 1}>
            <span>{l.text}</span>
            {l.bad ? <em>халтура</em> : l.hits.length > 0 && <em data-hot>+{l.hits.length * CURSE_POINTS.hit * g.multiplier}</em>}
          </motion.div>
        ))}
      </div>
      <span className="cu-tag" style={{ visibility: gas ? "visible" : "hidden" }} data-hot>
        {gas ? fighterName(gas, byId) : "·"} {g.magic ? "підсипає перцю" : "підливає гасу"}
      </span>
    </>
  );
}

/** Кожну лайку вигукує той голос, який дістався дуелянту */
function useBarks(g: CursePublic, both: CurseFighter[]) {
  const n = g.phase === "bomb" ? (g.bomb?.lines.length ?? 0) : 0;
  const bad = g.phase === "bomb" ? (g.bomb?.lines.filter((l) => l.bad).length ?? 0) : 0;
  const was = useRef({ n, bad, stage: 0, gas: 0 });
  const stage = g.phase === "bomb" ? g.bomb!.stage : 0;
  const gas = g.phase === "bomb" ? g.bomb!.gas.length : 0;
  useEffect(() => {
    const p = was.current;
    was.current = { n, bad, stage, gas };
    if (n > p.n) {
      const l = g.bomb!.lines[n - 1];
      sfx.whoosh();
      speak(/[.!?…]$/.test(l.text) ? l.text : `${l.text}!`, { style: voiceOf(both.find((f) => f.id === l.by)!), wait: 2500 });
    }
    if (bad > p.bad) sfx.wrong();
    if (stage > p.stage) sfx.hiss();
    if (gas > p.gas) sfx.splash();
  }, [n, bad, stage, gas]); // eslint-disable-line react-hooks/exhaustive-deps
  // Гніт цокає, і що ближче до вибуху, то частіше
  useEffect(() => {
    if (g.phase !== "bomb") return;
    const t = setInterval(() => sfx.tick(), [900, 480, 230][stage]);
    return () => clearInterval(t);
  }, [g.phase === "bomb", stage]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Промінь долітає за секунду з гаком після початку заклинання */
function useStruck(key: string) {
  const [hit, setHit] = useState("");
  useEffect(() => {
    if (!key) return;
    sfx.zap();
    const t = setTimeout(() => {
      setHit(key);
      sfx.spell();
    }, 1250);
    return () => clearTimeout(t);
  }, [key]);
  return !!key && hit === key;
}

function Plate({ f, byId }: { f: CurseFighter; byId: ById }) {
  return (
    <span className="cu-tag min-w-0" style={{ fontSize: "1.1em" }}>
      <span className="truncate">{fighterName(f.id, byId)}</span>
      {f.hex && <FxIcon fx={f.hex} />}
    </span>
  );
}

/** Прокляття на весь екран: слова вилітають у темпі голосу */
function Say({ f, at, byId }: { f: CurseFighter; at: CurseFighter; byId: ById }) {
  const text = plain(f);
  const words = text.split(" ");
  const pace = 78 / voiceOf(f).rate;
  const step = ((text.length * pace) / words.length) * 0.92;
  const wait = f.spell ? 300 + (f.spell.word.length + 2) * pace : 0;
  const size = (text.length > 150 ? 1.75 : text.length > 95 ? 2.1 : 2.6) * (f.spell ? 0.88 : 1);
  return (
    <div className="my-auto flex w-full flex-col items-center" style={{ gap: ".5em" }} data-testid="curse-say">
      <span className="cu-tag">
        {CURSE_MANNERS[f.manner].title}
        {f.hex && `, ${CURSE_FX[f.hex].hex}`}
      </span>
      {f.spell && (
        <div className="cu-title cu-chant" style={{ color: CURSE_FX[f.spell.fx].color }} data-testid="curse-chant">
          {f.spell.word}!
        </div>
      )}
      <div className="cu-card cu-say w-full" style={{ fontSize: `${size}em` }}>
        {words.map((w, i) => (
          <span key={i} style={{ animationDelay: `${wait + i * step}ms` }}>
            {w}{" "}
          </span>
        ))}
      </div>
      {at.dirt && (
        <span className="cu-sore" data-hit={f.painful}>
          <Target /> {fighterName(at.id, byId)}: {at.dirt.text}
        </span>
      )}
    </div>
  );
}

/** Прокляття без заклинання: воно на екрані окремо */
const plain = (f: CurseFighter) => (f.spell ? f.text!.slice(f.spell.word.length + 2) : f.text!);

function Quotes({ both, byId, children }: { both: CurseFighter[]; byId: ById; children?: (f: CurseFighter) => ReactNode }) {
  return (
    <div className="grid w-full grid-cols-2" style={{ gap: ".8em" }}>
      {both.map((f) => (
        <div key={f.id} className="cu-card flex flex-col" style={{ padding: ".6em .8em", gap: ".35em" }}>
          <b className="cu-title truncate" style={{ fontSize: "1.25em" }}>
            {fighterName(f.id, byId)}
          </b>
          {f.spell && (
            <div className="cu-title flex items-center" style={{ gap: ".35em", fontSize: "1.3em", color: "#6a35a8" }}>
              <FxIcon fx={f.spell.fx} />
              {f.spell.word}!
            </div>
          )}
          <div style={{ fontSize: f.text!.length > 120 && (f.spell || f.snap) ? ".98em" : f.text!.length > 120 ? "1.08em" : "1.25em", fontWeight: 700, overflowWrap: "anywhere" }}>{plain(f)}</div>
          {f.snap !== null && (
            <div className="cu-back" data-mute={!f.snap} data-long={f.snap.length > 45}>
              {f.snap || "мовчить"}
            </div>
          )}
          <div className="mt-auto flex flex-wrap" style={{ gap: ".3em", fontSize: ".82em" }}>
            {f.painful && (
              <span className="cu-tag" data-red>
                <Target /> по болючому
              </span>
            )}
            {f.poison && <span className="cu-tag cu-pois">слово: {f.poison}</span>}
            {f.own && <span className="cu-tag">без іскор</span>}
            {f.auto && <span className="cu-tag">дібрала гра</span>}
          </div>
          {children?.(f)}
        </div>
      ))}
    </div>
  );
}

const WHY: Partial<Record<NonNullable<CursePublic["fall"]>["by"], string>> = { snap: "Голоси порівну, вирішив швидший язик", clash: "Голоси порівну, вирішив дужчий промінь" };

function Fall({ g, both, byId }: { g: CursePublic; both: CurseFighter[]; byId: ById }) {
  const { down, votes, by } = g.fall!;
  const up = both.find((f) => !down.includes(f.id));
  const title = by === "bomb" ? `Бабах! ${fighterName(down[0], byId)}` : up ? (up.spell ? `${fighterName(down[0], byId)} ${CURSE_FX[up.spell.fx].down}` : `Лежить ${fighterName(down[0], byId)}`) : g.magic ? "Дістали обоє" : "Полягли обоє";
  const gained = (f: CurseFighter) =>
    (g.gained[f.id] ?? 0) > 0 && (
      <span className="cu-tag cu-title ml-auto" data-hot style={{ fontSize: "1.2em" }}>
        +{g.gained[f.id]}
      </span>
    );
  // Кому ще перепало: суфлерам і донощикам
  const extra = Object.keys(g.gained).filter((id) => !both.some((f) => f.id === id) && g.gained[id] > 0);
  return (
    <>
      <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="cu-title text-center" style={{ fontSize: "2.8em" }} data-testid="curse-fall">
        {title}
      </motion.div>
      {up && WHY[by] && <span className="cu-tag">{WHY[by]}</span>}
      {by === "bomb" ? (
        <div className="grid w-full grid-cols-2" style={{ gap: ".8em" }} data-testid="curse-best">
          {both.map((f) => {
            const best = g.bomb!.lines.filter((l) => l.by === f.id && !l.bad).sort((x, y) => y.hits.length - x.hits.length).slice(0, 3);
            return (
              <div key={f.id} className="cu-card flex flex-col" style={{ padding: ".6em .8em", gap: ".35em" }}>
                <div className="flex items-center" style={{ gap: ".4em" }}>
                  <b className="cu-title truncate" style={{ fontSize: "1.25em" }}>
                    {fighterName(f.id, byId)}
                  </b>
                  {gained(f)}
                </div>
                {best.map((l, i) => (
                  <div key={i} className="flex justify-between" style={{ gap: ".5em", fontSize: "1.15em", fontWeight: 700 }}>
                    <span className="min-w-0" style={{ overflowWrap: "anywhere" }}>
                      {l.text}
                    </span>
                    {l.hits.length > 0 && <b>+{l.hits.length * CURSE_POINTS.hit * g.multiplier}</b>}
                  </div>
                ))}
                {!best.length && <span style={{ fontSize: "1.15em", fontWeight: 700, opacity: 0.75 }}>жодного слова</span>}
              </div>
            );
          })}
        </div>
      ) : (
        <Quotes both={both} byId={byId}>
          {(f) => (
            <div className="flex flex-wrap items-center" style={{ gap: ".25em", minHeight: "2em" }}>
              {votes
                .filter((v) => v.on === f.id)
                .map((v) => (
                  <Face key={v.by} id={v.by} byId={byId} em={1.8} />
                ))}
              {gained(f)}
            </div>
          )}
        </Quotes>
      )}
      {extra.length > 0 && (
        <span className="cu-tag" data-testid="curse-extra">
          За підказку чи донос
          {extra.map((id) => (
            <span key={id} className="flex items-center" style={{ gap: ".2em" }}>
              <Face id={id} byId={byId} em={1.6} /> +{g.gained[id]}
            </span>
          ))}
        </span>
      )}
    </>
  );
}

function Crew({ ids, done, players, byId }: { ids: string[]; done: string[]; players: PlayerView[]; byId: ById }) {
  const prev = useRef(done.length);
  useEffect(() => {
    if (done.length > prev.current) sfx.pop();
    prev.current = done.length;
  }, [done.length]);
  return (
    <div className="flex flex-wrap justify-center" style={{ gap: ".4em" }}>
      {players
        .filter((p) => ids.includes(p.id))
        .map((p) => (
          <span key={p.id} className="cu-tag" data-hot={done.includes(p.id)} style={{ maxWidth: "10em", paddingLeft: ".25em" }}>
            <Face id={p.id} byId={byId} em={1.6} />
            <span className="truncate">{p.name}</span>
          </span>
        ))}
    </div>
  );
}

function useSounds(g: CursePublic | null) {
  const prev = useRef<CursePublic | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = g;
    if (!g || !p) return;
    if (g.gusts > p.gusts) sfx.puff();
    const [d, was] = [g.duels[g.duel], p.duels[p.duel]];
    if (d && was && g.phase === "fight" && p.phase === "fight" && d.a.id === was.a.id && ((was.a.hat && !d.a.hat) || (was.b.hat && !d.b.hat))) sfx.boing();
    if (g.phase === "clash" && p.phase === "clash" && g.clash!.runes.join() !== p.clash!.runes.join()) sfx.zap();
    if (g.phase === p.phase) return;
    if (g.phase === "roundIntro") (g.magic ? sfx.howl : sfx.rooster)();
    if (g.phase === "fight") sfx.drumroll();
    if (g.phase === "snap") sfx.gong();
    if (g.phase === "clash") sfx.spell();
    if (g.phase === "fall") {
      (g.magic || g.fall!.by === "bomb" ? sfx.boom : sfx.thud)();
      if (!g.magic) setTimeout(() => sfx.squawk(), 700);
      if (g.fall!.down.length === 1) burst({ x: g.fall!.down[0] === g.duels[g.duel].a.id ? 0.88 : 0.12, y: 0.45, power: 0.6 });
    }
  }, [g]);
}
