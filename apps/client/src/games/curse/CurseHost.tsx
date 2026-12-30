import type { Fx, StVoice } from "../../lib/voice/cast";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { CURSE_FX, CURSE_MANNERS, CURSE_NPC, CURSE_POINTS, CURSE_THEMES, type CurseFighter, type CurseManner, type CursePublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { burst } from "../../lib/confetti";
import { phaseIn } from "../../lib/phase";
import { useReading } from "../../lib/reading";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FitColumn } from "../common";
import { FinalHost } from "../Final";
import { curseCall, curseLine } from "../narration";
import type { HostGameProps } from "../types";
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
  const stage = ["fight", "vote", "fall"].includes(g.phase);
  return (
    <div ref={box} className="cu sticker min-h-0 flex-1 overflow-hidden !rounded-2xl" data-testid="curse" data-phase={g.phase} data-magic={g.magic} style={{ fontSize: 16 * (u || 1) }}>
      {g.magic ? <Midnight caw={g.phase === "fall"} /> : <Dawn caw={g.phase === "fall"} />}
      {stage ? (
        <Stage key={`${g.round}-${g.duel}`} g={g} byId={byId} players={players} u={u} />
      ) : (
        <motion.div key={`${g.phase}-${g.round}`} {...phaseIn} className="absolute inset-0 flex flex-col" style={{ padding: "1.3em 2em", gap: ".9em" }}>
          {g.phase === "intro" ? <Intro u={u} magic={g.magic} /> : <Prepare g={g} byId={byId} />}
        </motion.div>
      )}
    </div>
  );
}

const MAGIC_RULES: [string, string][] = [
  ["Одне заклинання", "Сім-салабім, Авада Кедавра чи Сракус Пожарус. Від нього й почнеться прокляття"],
  ["Добірна лайка", "Далі слова з роздачі. Рід і коми гра розставить сама"],
  ["Болюче місце", "Слово на тему суперника б'є сильніше й дає бали"],
  ["Наслідки", "Хто програв, той цілу наступну ніч квакає, заїкається або вибачається"],
];

function Intro({ u, magic }: { u: number; magic: boolean }) {
  const rules: [string, string][] = magic ? MAGIC_RULES : [
    ["Роздача лайки", "Складаєш із неї прокляття. Рід і коми гра розставить сама"],
    ["Болюче місце", "У кожного своє. Слово на цю тему б'є сильніше й дає бали"],
    ["Манера", "Базарна сварка, отаманський бас чи ніжно на вушко. Обираєш ти"],
    ["Хто поліг", "Вирішує зала. Голоси порівну, то вирішують болючі слова"],
  ];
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
        <span className="cu-tag">Голос +{p.vote}</span>
        <span className="cu-tag">Болюче слово +{p.weak}</span>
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
  roundIntro: ["Хто проти кого", "Під іменем болюче місце: суперник цілитиме туди"],
  poison: ["Отруєне слово", "Кожен підкидає супернику одне слово. Без нього до бар'єра не випустять"],
  write: ["Складаємо прокляття", "Слова в телефоні. Тисніть у тому порядку, в якому хочете їх почути"],
};

const MAGIC_PREP: typeof PREP = {
  write: ["Складаємо закляття", "Одне заклинання й лайка до нього. Наслідки понесе суперник"],
};

function Prepare({ g, byId }: { g: CursePublic; byId: ById }) {
  const [title, sub] = (g.magic && MAGIC_PREP[g.phase]) || PREP[g.phase] || ["", ""];
  const big = g.duels.length <= 2;
  const Side = ({ f }: { f: CurseFighter }) => (
    <div className="flex min-w-0 flex-1 flex-col items-center" style={{ gap: ".25em" }}>
      <Face id={f.id} byId={byId} em={big ? 5.2 : 3.6} />
      <b className="cu-title w-full truncate text-center" style={{ fontSize: "1.3em" }}>
        {fighterName(f.id, byId)}
      </b>
      <span className="flex items-center" style={{ gap: ".3em" }}>
        <span className="cu-tag" data-red style={{ fontSize: ".95em" }}>
          <Target /> {CURSE_THEMES[f.weak]}
        </span>
        {/* Коли пар багато, на окремий рядок місця нема: лишається значок */}
        {f.hex && !big && <FxIcon fx={f.hex} />}
      </span>
      {f.hex && big && (
        <span className="cu-tag cu-hexed" style={{ fontSize: ".95em" }} data-testid="curse-hexed">
          <FxIcon fx={f.hex} /> досі {CURSE_FX[f.hex].title}
        </span>
      )}
      {g.phase !== "roundIntro" && f.id !== CURSE_NPC && (
        <span className="cu-tag" data-hot={g.done.includes(f.id)} style={{ fontSize: ".95em" }}>
          {g.done.includes(f.id) ? "готово" : g.phase === "poison" ? "обирає" : "думає"}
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
          <div key={d.a.id} className={`cu-card flex items-center ${g.duels.length > 1 ? "last:odd:col-span-2 last:odd:mx-auto last:odd:w-1/2" : ""}`} style={{ padding: ".8em", gap: ".5em" }}>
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
  const heard = useReading({
    on: g.phase === "fight",
    id: `curse-${g.round}-${g.duel}`,
    timer: g.timer,
    serverNow: g.serverNow,
    lineAt: [0, ...g.lineAt],
    lines: () => [{ text: curseCall(g, byId) }, ...both.map((f) => ({ text: f.text!, style: voiceOf(f) }))],
  });
  // 0 — вихід до бар'єра, 1 — говорить лівий, 2 — правий
  const turn = g.phase === "fight" ? Math.max(0, heard - 1) : 0;
  const state = (i: number) => {
    if (g.phase === "fall") return g.fall!.down.includes(both[i].id) ? "down" : "stand";
    if (g.magic && turn === i + 1) return "shout";
    if (g.magic) return "stand";
    if (!turn) return "stand";
    return turn === i + 1 ? "shout" : "hurt";
  };
  // Під час вимовляння ціль уже зачаклована; на голосуванні видно обох, на розв'язці лише тих, хто програв
  const struck = useStruck(g.magic && turn > 0 ? `${g.duel}-${turn}` : "");
  const fx = (i: number) => {
    const by = both[1 - i].spell?.fx ?? null;
    if (!g.magic || !by) return null;
    if (g.phase === "fight") return struck && turn === 2 - i ? by : null;
    return g.phase === "vote" || g.fall?.down.includes(both[i].id) ? by : null;
  };
  return (
    <>
      <Duelist id={d.a.id} p={byId.get(d.a.id)} side="left" state={state(0)} px={u} magic={g.magic} fx={fx(0)} />
      <Duelist id={d.b.id} p={byId.get(d.b.id)} side="right" state={state(1)} px={u} magic={g.magic} fx={fx(1)} />
      {g.magic && turn > 0 && both[turn - 1].spell && <Bolt key={turn} fx={both[turn - 1].spell!.fx} from={turn === 1 ? "left" : "right"} />}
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
        {g.phase === "fight" && turn > 0 && <Say key={turn} f={both[turn - 1]} />}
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
      <span className="flex items-center" style={{ gap: ".25em", color: "#b5483c" }}>
        <Target />
        {CURSE_THEMES[f.weak]}
      </span>
      {f.hex && <FxIcon fx={f.hex} />}
    </span>
  );
}

/** Прокляття на весь екран: слова вилітають у темпі голосу */
function Say({ f }: { f: CurseFighter }) {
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
          <div style={{ fontSize: f.text!.length > 150 && f.spell ? ".98em" : f.text!.length > 120 ? "1.08em" : "1.25em", fontWeight: 700, overflowWrap: "anywhere" }}>{plain(f)}</div>
          <div className="mt-auto flex flex-wrap" style={{ gap: ".35em", fontSize: ".95em" }}>
            {f.hits > 0 && (
              <span className="cu-tag" data-red>
                <Target /> по болючому: {f.hits}
              </span>
            )}
            {f.auto && <span className="cu-tag">дібрала гра</span>}
          </div>
          {children?.(f)}
        </div>
      ))}
    </div>
  );
}

function Fall({ g, both, byId }: { g: CursePublic; both: CurseFighter[]; byId: ById }) {
  const { down, votes, byWeak } = g.fall!;
  const up = both.find((f) => !down.includes(f.id));
  return (
    <>
      <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="cu-title text-center" style={{ fontSize: "2.8em" }} data-testid="curse-fall">
        {up ? (up.spell ? `${fighterName(down[0], byId)} ${CURSE_FX[up.spell.fx].down}` : `Лежить ${fighterName(down[0], byId)}`) : g.magic ? "Дістали обоє" : "Полягли обоє"}
      </motion.div>
      {byWeak && <span className="cu-tag">Голоси порівну, вирішило болюче місце</span>}
      <Quotes both={both} byId={byId}>
        {(f) => (
          <div className="flex flex-wrap items-center" style={{ gap: ".3em", minHeight: "2.2em" }}>
            {votes
              .filter((v) => v.on === f.id)
              .map((v) => (
                <Face key={v.by} id={v.by} byId={byId} em={2} />
              ))}
            {(g.gained[f.id] ?? 0) > 0 && (
              <span className="cu-tag cu-title ml-auto" data-hot style={{ fontSize: "1.2em" }}>
                +{g.gained[f.id]}
              </span>
            )}
          </div>
        )}
      </Quotes>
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
    if (g.phase === p.phase) return;
    if (g.phase === "roundIntro") (g.magic ? sfx.howl : sfx.rooster)();
    if (g.phase === "fight") sfx.drumroll();
    if (g.phase === "fall") {
      (g.magic ? sfx.boom : sfx.thud)();
      if (!g.magic) setTimeout(() => sfx.squawk(), 700);
      if (g.fall!.down.length === 1) burst({ x: g.fall!.down[0] === g.duels[g.duel].a.id ? 0.88 : 0.12, y: 0.45, power: 0.6 });
    }
  }, [g]);
}
