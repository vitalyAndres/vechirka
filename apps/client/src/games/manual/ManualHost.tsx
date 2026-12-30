import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { MANUAL_POINTS, type ManualFaultView, type ManualKind, type ManualPublic, type ManualStepView } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { onSpeaking, useNarration } from "../../lib/speech";
import { useReading, type ReadLine } from "../../lib/reading";
import { phaseIn } from "../../lib/phase";
import { once } from "../../lib/once";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { TvStage } from "../../components/TvStage";
import { CutSvg, findCuts } from "../../components/cutouts";
import { FinalHost } from "../Final";
import { Row, Side, Tally } from "../pages";
import { MANUAL_KINDS, manualLine } from "../narration";
import type { HostGameProps } from "../types";
import { Shop, StepArt, Tolik, poseOf } from "./Tolik";
import "./manual.css";

type Get = (id: string | null | undefined) => PlayerView | undefined;
interface Props {
  g: ManualPublic;
  who: Get;
}

const pts = (n: number) => `+${n.toLocaleString("uk")}`;
const end = (t: string) => (/[.!?…»]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

export function ManualHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<ManualPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  const [talk, setTalk] = useState(false);
  useNarration(g ? manualLine(g, byId) : null);
  useSounds(g);
  useEffect(() => {
    const off = onSpeaking(setTalk);
    return () => void off();
  }, []);
  const read = useReading({
    on: g?.phase === "read",
    id: g ? `manual-${g.round}` : "",
    timer: g?.timer ?? null,
    serverNow: g?.serverNow ?? 0,
    lineAt: g?.stepAt ?? [],
    lines: () => (g ? spoken(g) : []),
    onBegin: () => sfx.gong(),
  });
  useEffect(() => {
    if (g?.phase === "read" && read > 0) sfx.stamp();
  }, [read]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const who: Get = (id) => (id ? byId.get(id) : undefined);
  const p: Props = { g, who };
  const part = g.phase === "read" ? read / Math.max(1, g.stepAt.length) : ["vote", "result", "scores"].includes(g.phase) ? 1 : 0;
  const hurt = g.round === 0 ? 0 : g.kind === "steps" ? Math.round(part * 2) : g.kind === "faults" ? 2 + Math.round(part) : 3;
  const now = g.phase === "read" ? (g.kind === "faults" ? (read % 2 ? g.faults[(read - 1) >> 1]?.problem : g.faults[(read - 1) >> 1]?.solution) : g.steps[read - 1]?.text) : null;
  const pose = now ? poseOf(now) : g.phase === "vote" || g.phase === "guess" ? "look" : g.phase === "result" ? "jump" : ["write", "problem", "solution", "describe"].includes(g.phase) ? "sit" : "speak";

  return (
    <TvStage name="manual" className="ab" scene={<Shop />}>
      <div className="absolute top-[176px] left-[6px] h-[326px] w-[206px]">
        <Tolik pose={pose} hurt={hurt} talk={talk} />
      </div>
      <div className="ab-board top-[14px] left-[218px] h-[490px] w-[878px]" data-testid="manual-board">
        <div className="ab-sheet">
        <motion.div key={`${g.phase}-${g.round}-${g.secret?.index ?? ""}`} {...phaseIn} className="ab-page">
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "gift" && <Gift g={g} />}
          {["write", "problem", "solution"].includes(g.phase) && <Blank g={g} />}
          {g.phase === "read" && (g.kind === "faults" ? <ReadFault g={g} read={read} /> : <ReadStep g={g} read={read} />)}
          {g.phase === "vote" && (g.kind === "faults" ? <FaultTable g={g} /> : <Grid g={g} />)}
          {g.phase === "result" && (g.kind === "faults" ? <FaultResult {...p} /> : <StepResult {...p} />)}
          {g.phase === "describe" && <Describe />}
          {(g.phase === "guess" || g.phase === "reveal") && <Guess {...p} />}
          {g.phase === "scores" && <Tally title="Акт виконаних робіт" gained={g.gained} players={players} className="h-full" />}
        </motion.div>
        </div>
      </div>
      <Side
        timer={g.phase === "read" ? null : g.timer}
        serverNow={g.serverNow}
        sound={["gift", "write", "problem", "solution", "vote", "describe", "guess"].includes(g.phase)}
        plan={g.plan.map((k) => MANUAL_KINDS[k].short)}
        round={g.round}
      />
      <Row actors={g.actors} done={g.done} players={players} />
    </TvStage>
  );
}

function spoken(g: ManualPublic): ReadLine[] {
  if (g.kind === "faults") return g.faults.flatMap((f) => [{ text: `Несправність. ${end(f.problem)}` }, { text: `Усунення. ${end(f.solution)}` }]);
  return g.steps.map((s, i) => ({ text: `Крок ${i + 1}. ${end(s.text)}` }));
}

const H = ({ children, size = 34 }: { children: ReactNode; size?: number }) => (
  <h2 className="pg-h" style={{ fontSize: size }}>
    {children}
  </h2>
);

function Intro({ g }: { g: ManualPublic }) {
  return (
    <div className="grid h-full grid-cols-[1fr_1.15fr] items-center gap-8" data-testid="manual-intro">
      <div className="flex flex-col gap-3">
        <span className="text-[19px] font-bold">Арк. 1, прим. останній</span>
        <H size={46}>Абсурдна інструкція</H>
        <p className="text-[22px] leading-snug font-bold">Ви пишете, а випробувач Толік виконує. Що на папері, те й на картинці</p>
        <span className="ab-stamp self-start text-[25px]">Затверджено</span>
      </div>
      <div className="flex flex-col gap-3">
        {g.plan.map((k, i) => (
          <div key={i} className="pg-card items-start">
            <span className="pg-num">{i + 1}</span>
            <div>
              <div className="text-[23px] leading-tight font-black">{MANUAL_KINDS[k].title}</div>
              <p className="text-[18px] leading-snug font-semibold">{MANUAL_KINDS[k].text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const PAY: Record<ManualKind, [string, string][]> = {
  steps: [
    ["кожен голос за крок", pts(MANUAL_POINTS.vote)],
    ["найабсурдніший крок", pts(MANUAL_POINTS.best)],
    ["вплели підкинуте слово — авторові, ні — тому, хто підкинув", pts(MANUAL_POINTS.gift)],
  ],
  faults: [
    ["голос за пару: і за біду, і за ремонт", pts(MANUAL_POINTS.faultVote)],
    ["найкраща аварія, обом", pts(MANUAL_POINTS.faultBest)],
  ],
  secret: [
    ["відгадка після 1, 2 чи 3 кроку", MANUAL_POINTS.guess.join(" / ")],
    ["авторові за кожного, хто відгадав", pts(MANUAL_POINTS.secretAuthor)],
  ],
};
const PICS: Record<ManualKind, [string, string]> = {
  steps: ["Візьміть бегемота", "Кидайте шкарпетку"],
  faults: ["Стукайте по холодильнику", "Тікайте від вогню"],
  secret: ["Дивіться на парасолю", "Натисніть на будильник"],
};

function RoundIntro({ g }: { g: ManualPublic }) {
  const k = MANUAL_KINDS[g.kind];
  return (
    <div className="grid h-full grid-cols-[1.1fr_1fr] items-center gap-8" data-testid="manual-round">
      <div className="flex flex-col gap-3.5">
        <p className="text-[21px] font-bold">
          Розділ {g.round} з {g.totalRounds}. {g.topic ? k.title : ""}
        </p>
        <H size={g.topic && g.topic.title.length > 34 ? 32 : 40}>{g.topic?.title ?? k.title}</H>
        <p className="text-[23px] leading-snug font-bold">{k.rule}</p>
      </div>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          {PICS[g.kind].map((t) => (
            <div key={t} className="ab-cell p-1">
              <StepArt text={t} className="h-[122px] w-full" />
            </div>
          ))}
        </div>
        {PAY[g.kind].map(([t, n]) => (
          <div key={t} className="pg-card items-center justify-between py-1.5">
            <span className="text-[18px] leading-tight font-bold">{t}</span>
            <span className="text-[21px] font-black whitespace-nowrap text-[#d1361f]">{n}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const WORDS = ["бегемот", "вантуз", "холодець", "маршрутка", "кактус", "пінгвін", "балалайка", "домкрат"];
function Gift({ g }: { g: ManualPublic }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => x + 1), 2600);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex h-full flex-col justify-between gap-4" data-testid="manual-gift">
      <div>
        <p className="text-[21px] font-bold">{g.topic?.title}</p>
        <H size={42}>Підкиньте сусідові слово</H>
      </div>
      <div className="grid grid-cols-3 gap-5">
        {[0, 1, 2].map((k) => {
          const w = WORDS[(i + k) % WORDS.length];
          return (
            <motion.div key={w} {...phaseIn} className="ab-cell items-center gap-2 p-3">
              <CutSvg cut={findCuts(w, 1)[0]} className="h-[130px]" />
              <span className="text-[24px] font-black">{w}</span>
            </motion.div>
          );
        })}
      </div>
      <p className="text-[23px] leading-snug font-bold">Доведеться вплести його у свій крок. Не вийде — {pts(MANUAL_POINTS.gift)} тому, хто підкинув</p>
    </div>
  );
}

/** Поки пишуть: порожній бланк */
function Blank({ g }: { g: ManualPublic }) {
  const text = {
    write: ["Пишемо кроки", "Чужих кроків не видно. Так і працюють усі великі колективи"],
    problem: ["Що зламалося?", "Вигадуйте несправності. Ремонтувати їх буде хтось інший"],
    solution: ["А тепер лагодимо", "Кожному дісталась чужа біда. Свою так легко не залагодити"],
  }[g.phase as "write" | "problem" | "solution"];
  const n = Math.min(8, g.stepCount);
  const faults = g.kind === "faults";
  return (
    <div className="flex h-full flex-col gap-3" data-testid="manual-blank">
      <p className="text-[21px] font-bold">{g.topic?.title}</p>
      <H size={38}>{text[0]}</H>
      <p className="text-[22px] leading-snug font-bold">{text[1]}</p>
      {faults ? (
        <div className="mt-auto flex flex-col gap-2">
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className="grid grid-cols-[36px_1fr_1fr] border-3 border-[#1b1b1f] bg-white" style={{ height: n > 6 ? 27 : 34 }}>
              <span className="bg-[#1b1b1f] text-center text-[17px] font-black text-white">{i + 1}</span>
              <span className="border-r-3 border-[#1b1b1f] px-3 pt-0.5">
                <Squiggle on={g.phase === "solution"} />
              </span>
              <span className="px-3 pt-0.5">
                <Squiggle on={false} />
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className={`mt-auto grid gap-3 ${n > 6 ? "grid-cols-4" : "grid-cols-3"}`}>
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className="ab-cell items-center justify-center" style={{ height: 116 }}>
              <span className="ab-no">{i + 1}</span>
              <span className="text-[54px] font-black text-[#1b1b1f]/20">?</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
const Squiggle = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 300 20" preserveAspectRatio="none" className="h-4 w-full" aria-hidden>
    {on ? <path d="M2 11q8-9 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0" fill="none" stroke="#1b1b1f" strokeWidth="3" /> : <path d="M2 14H298" stroke="#1b1b1f" strokeWidth="2" strokeDasharray="5 8" opacity="0.4" />}
  </svg>
);

/** Текст кроку зі словом-«свинею» на жовтому */
function Marked({ s }: { s: ManualStepView }) {
  const stem = s.word.length > 5 ? s.word.slice(0, -2) : s.word.length > 3 ? s.word.slice(0, -1) : s.word;
  if (!s.used) return <>{s.text}</>;
  const parts = s.text.split(/(\s+)/);
  return (
    <>
      {parts.map((w, i) => (w.toLocaleLowerCase("uk").replace(/^[^\p{L}]+/u, "").startsWith(stem) ? <mark key={i} className="bg-[#ffcf3a] text-inherit">{w}</mark> : w))}
    </>
  );
}

function ReadStep({ g, read }: { g: ManualPublic; read: number }) {
  const s = g.steps[read - 1];
  const past = g.steps.slice(Math.max(0, read - 4), Math.max(0, read - 1));
  return (
    <div className="flex h-full flex-col gap-3" data-testid="manual-read">
      <H size={26}>{g.topic?.title}</H>
      {s ? (
        <div className="grid min-h-0 flex-1 grid-cols-[1fr_190px] gap-4">
          <div key={s.index} className="ab-cell ab-draw">
            <span className="ab-no text-[28px]">{s.index + 1}</span>
            <StepArt text={s.text} word={s.used ? s.word : undefined} className="min-h-0 w-full flex-1 px-4 pt-3" />
            <p className="border-t-3 border-[#1b1b1f] px-5 py-2.5 leading-tight font-black" style={{ fontSize: s.text.length > 60 ? 25 : 30, overflowWrap: "anywhere" }}>
              <Marked s={s} />
            </p>
          </div>
          <div className="flex min-h-0 flex-col justify-end gap-3">
            {past.map((x) => (
              <div key={x.index} className="ab-cell h-[112px]">
                <span className="ab-no !text-[16px]">{x.index + 1}</span>
                <StepArt text={x.text} word={x.used ? x.word : undefined} className="h-full w-full p-1" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid flex-1 place-items-center">
          <span className="ab-stamp text-[44px]">До виконання</span>
        </div>
      )}
    </div>
  );
}

const ask = (g: ManualPublic) => (g.votesEach > 1 ? "По два голоси, не за себе" : "Один голос, не за себе");

function Grid({ g }: { g: ManualPublic }) {
  const n = g.steps.length;
  const cols = n <= 4 ? 2 : n <= 6 ? 3 : 4;
  const long = Math.max(...g.steps.map((s) => s.text.length));
  return (
    <div className="flex h-full flex-col gap-2.5" data-testid="manual-vote">
      <div className="flex items-baseline justify-between gap-4">
        <H size={25}>Який крок найабсурдніший?</H>
        <span className="text-[18px] font-bold whitespace-nowrap">{ask(g)}</span>
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-fr gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {g.steps.map((s, i) => (
          <div key={s.index} className="ab-cell" data-auto={s.auto} data-alb={`opt-${i}`}>
            <span className="ab-no">{s.index + 1}</span>
            <StepArt text={s.text} word={s.used ? s.word : undefined} className="min-h-0 w-full flex-1 px-1 pt-1" />
            <p className="px-2 pb-1.5 leading-[1.13] font-bold" style={{ fontSize: cols === 4 ? (long > 70 ? 14.5 : 16.5) : long > 70 ? 17 : 19, overflowWrap: "anywhere" }}>
              {s.text}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Хто підкинув слово і чи вийшло */
function Word({ s, who, brief }: { s: ManualStepView; who: Get; brief?: boolean }) {
  if (s.auto) return null;
  const n = pts(s.giver ? MANUAL_POINTS.gift : MANUAL_POINTS.word);
  if (brief)
    return (
      <span className="truncate text-[14px] leading-tight font-bold">
        <span className="ab-word">{s.word}</span> {s.used ? "вплетено" : s.giver ? `мимо, ${n}: ${who(s.giver)?.name}` : "мимо"}
      </span>
    );
  return (
    <span className="text-[16px] leading-tight font-bold">
      <span className="ab-word">{s.word}</span> {s.giver ? `підкидає ${who(s.giver)?.name}. ` : ""}
      {s.used ? `Вплетено, ${n}` : s.giver ? `Не вплетено, ${n} за підставу` : "Не вплетено"}
    </span>
  );
}

const Author = ({ p, points, size = 52 }: { p?: PlayerView; points: number; size?: number }) => (
  <div className="flex items-center gap-2.5">
    <Avatar avatar={p?.avatar ?? 0} size={size} />
    <span className="min-w-0 truncate text-[23px] font-black">{p?.name}</span>
    <span className="pg-stamp ml-auto text-[28px] font-black text-[#d1361f]">{pts(points)}</span>
  </div>
);

function StepResult({ g, who }: Props) {
  const best = g.steps.filter((s) => s.best).slice(0, 2);
  const rest = g.steps.filter((s) => !best.includes(s)).sort((a, b) => b.points - a.points);
  return (
    <div className="grid h-full grid-cols-2 gap-6" data-testid="manual-result">
      <div className="flex min-h-0 flex-col gap-3">
        <H size={30}>{best.length ? "Затверджено!" : "Жодного голосу"}</H>
        {!best.length && <p className="text-[22px] leading-snug font-bold">Комісія пішла на обід і не повернулася</p>}
        {best.map((s) => (
          <div key={s.index} className="flex min-h-0 flex-1 flex-col gap-1.5">
            <div className={`ab-cell min-h-0 flex-1 ${best.length > 1 ? "!flex-row items-center" : ""}`} data-best>
              <span className="ab-no">{s.index + 1}</span>
              <StepArt text={s.text} word={s.used ? s.word : undefined} className={best.length > 1 ? "h-full w-[170px] shrink-0 pt-1 pl-4" : "min-h-0 w-full flex-1 px-2 pt-1"} />
              <p className={`leading-tight font-black ${best.length > 1 ? "min-w-0 px-2" : "px-3 pb-2"}`} style={{ fontSize: best.length > 1 ? (s.text.length > 60 ? 15 : 18) : s.text.length > 60 ? 21 : 25, overflowWrap: "anywhere" }}>
                {s.text}
              </p>
            </div>
            <Author p={who(s.author)} points={s.points} size={best.length > 1 ? 38 : 54} />
            {best.length === 1 && <Word s={s} who={who} />}
          </div>
        ))}
      </div>
      <div className="flex min-h-0 flex-col justify-center gap-2">
        {rest.map((s) => (
          <div key={s.index} className="pg-card items-center !px-2.5 !py-1" data-auto={s.auto}>
            <span className="w-6 text-center text-[19px] font-black">{s.index + 1}</span>
            {s.author && <Avatar avatar={who(s.author)?.avatar ?? 0} size={36} />}
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="line-clamp-2 text-[15.500px] leading-[1.15] font-bold">{s.text}</p>
              {rest.length <= 5 && <Word s={s} who={who} brief />}
            </div>
            <span className="text-[18px] font-black text-[#d1361f]">{s.author ? (s.points ? pts(s.points) : "0") : "Толік"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Можливі несправності ----------

function ReadFault({ g, read }: { g: ManualPublic; read: number }) {
  const f = g.faults[(read - 1) >> 1];
  const fixed = read > 0 && read % 2 === 0;
  const fs = (t: string) => (t.length > 50 ? 25 : 30);
  return (
    <div className="flex h-full flex-col gap-3" data-testid="manual-read">
      <div className="flex items-baseline justify-between gap-4">
        <H size={26}>Можливі несправності</H>
        {f && (
          <span className="text-[20px] font-bold">
            {f.index + 1} з {g.faults.length}
          </span>
        )}
      </div>
      {f ? (
        <div key={f.index} className="grid min-h-0 flex-1 grid-cols-2 gap-5">
          {[
            { t: f.problem, title: "Несправність", on: true },
            { t: f.solution, title: "Усунення", on: fixed },
          ].map((x) => (
            <div key={x.title} className={`ab-cell ${x.on ? "ab-draw" : ""}`} data-auto={!x.on}>
              <span className="ab-no">{x.title}</span>
              {x.on ? (
                <>
                  <StepArt text={x.t} hurt={x.title === "Несправність" ? 3 : 1} className="min-h-0 w-full flex-1 px-3 pt-8" />
                  <p className="border-t-3 border-[#1b1b1f] px-4 py-2.5 leading-tight font-black" style={{ fontSize: fs(x.t), overflowWrap: "anywhere" }}>
                    {x.t}
                  </p>
                </>
              ) : (
                <span className="m-auto text-[110px] font-black text-[#1b1b1f]/15">?</span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid flex-1 place-items-center">
          <span className="ab-stamp text-[44px]">Воно зламалося</span>
        </div>
      )}
    </div>
  );
}

function FaultTable({ g }: { g: ManualPublic }) {
  const n = g.faults.length;
  return (
    <div className="flex h-full flex-col gap-1.5" data-testid="manual-vote">
      <div className="flex items-baseline justify-between gap-4">
        <H size={25}>Яка аварія найкраща?</H>
        <span className="text-[18px] font-bold whitespace-nowrap">{ask(g)}</span>
      </div>
      <div className="grid grid-cols-[38px_1fr_1fr] bg-[#1b1b1f] text-[15px] leading-[1.35] font-black text-white">
        <span />
        <span className="px-3">Несправність</span>
        <span className="px-3">Усунення</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1">
        {g.faults.map((f, i) => (
          <div key={f.index} className="grid min-h-0 flex-1 grid-cols-[38px_1fr_1fr] items-stretch border-2 border-[#1b1b1f] bg-white leading-[1.08] font-bold" style={{ fontSize: n > 6 ? 15.5 : n > 5 ? 18 : 20, overflowWrap: "anywhere", maxHeight: 84 }} data-alb={`opt-${i}`}>
            <span className="grid place-items-center bg-[#1b1b1f] text-[20px] font-black text-white">{f.index + 1}</span>
            <span className="flex items-center border-r-2 border-[#1b1b1f] px-2.5">{f.problem}</span>
            <span className="flex items-center px-2.5">{f.solution}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const Pair = ({ f, who, size }: { f: ManualFaultView; who: Get; size: number }) => (
  <span className="flex shrink-0">
    {[f.problemBy, f.solutionBy].map((id, i) => (id ? <Avatar key={i} avatar={who(id)?.avatar ?? 0} size={size} /> : null))}
  </span>
);

function FaultResult({ g, who }: Props) {
  const f = g.faults.find((x) => x.best);
  const rest = g.faults.filter((x) => x !== f).sort((a, b) => b.points - a.points);
  return (
    <div className="grid h-full grid-cols-2 gap-6" data-testid="manual-result">
      <div className="flex min-h-0 flex-col gap-2.5">
        <H size={28}>{f ? "Аварія вечора" : "Жодного голосу"}</H>
        {!f && <p className="text-[22px] leading-snug font-bold">Комісія пішла на обід і не повернулася</p>}
        {f && (
          <>
            <div className="ab-cell min-h-0 flex-1" data-best>
              <StepArt text={f.solution} hurt={3} className="min-h-0 w-full flex-1 px-2 pt-1" />
              <div className="flex flex-col gap-1 px-3 pb-2 leading-tight font-black" style={{ fontSize: Math.max(f.problem.length, f.solution.length) > 50 ? 19 : 22, overflowWrap: "anywhere" }}>
                <p>{f.problem}</p>
                <p className="text-[#d1361f]">{f.solution}</p>
              </div>
            </div>
            {f.problemBy && <Author p={who(f.problemBy)} points={f.points} size={44} />}
            {f.solutionBy && <Author p={who(f.solutionBy)} points={f.points} size={44} />}
          </>
        )}
      </div>
      <div className="flex min-h-0 flex-col justify-center gap-2">
        {rest.map((x) => (
          <div key={x.index} className="pg-card items-center !px-2.5 !py-1" data-auto={x.auto}>
            <Pair f={x} who={who} size={34} />
            <div className="min-w-0 flex-1 text-[15px] leading-[1.15] font-bold">
              <p className={rest.length > 5 ? "line-clamp-1" : "line-clamp-2"}>{x.problem}</p>
              <p className="line-clamp-1 text-[#d1361f]">{x.solution}</p>
            </div>
            <span className="text-[18px] font-black">{x.points ? pts(x.points) : "0"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Прилад без назви ----------

const SAMPLE = ["Розбийте те, що вже ніхто не склеїть", "Дивіться, як воно шипить і плюється", "З'їжте просто зі сковорідки, стоячи"];
function Describe() {
  return (
    <div className="grid h-full grid-cols-[1fr_1.1fr] items-center gap-8" data-testid="manual-describe">
      <div className="flex flex-col gap-4">
        <H size={40}>Опишіть свою річ трьома кроками</H>
        <p className="text-[22px] leading-snug font-bold">Назва й заборонені слова в кожного на телефоні. Перший крок туманний, третій майже підказка</p>
      </div>
      <div className="flex flex-col gap-2.5">
        <p className="text-[19px] font-bold">Наприклад, яєчня:</p>
        {SAMPLE.map((t, i) => (
          <div key={t} className="ab-cell !flex-row items-center">
            <span className="ab-no">{i + 1}</span>
            <StepArt text={t} className="h-[98px] w-[140px] shrink-0 pt-1 pl-3" />
            <span className="px-3 text-[20px] leading-tight font-bold">{t}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Guess({ g, who }: Props) {
  const s = g.secret;
  if (!s) return null;
  const a = who(s.author);
  const done = s.answer !== null;
  const cut = done ? findCuts(s.answer!, 1)[0] : undefined;
  return (
    <div className="grid h-full grid-cols-[1.45fr_1fr] gap-6" data-testid={done ? "manual-reveal" : "manual-guess"}>
      <div className="flex min-h-0 flex-col gap-2.5">
        <div className="flex items-center gap-3">
          <Avatar avatar={a?.avatar ?? 0} size={52} />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[19px] font-bold">
              {a?.name}
              {s.auto ? ": опис допоміг скласти Толік" : ""}
            </div>
            <H size={26}>
              Прилад {s.index + 1} з {s.total}
            </H>
          </div>
        </div>
        {Array.from({ length: s.totalSteps }, (_, i) => {
          const t = s.steps[i];
          return (
            <div key={i} className={`ab-cell min-h-0 flex-1 !flex-row items-center ${t ? "ab-draw" : ""}`} data-auto={!t}>
              <span className="ab-no">{i + 1}</span>
              {t ? (
                <>
                  <StepArt text={t} className="h-full max-h-[108px] w-[148px] shrink-0 pt-1 pl-4" />
                  <p className="px-3 leading-tight font-black" style={{ fontSize: t.length > 45 ? 21 : 25, overflowWrap: "anywhere" }}>
                    {t}
                  </p>
                </>
              ) : (
                <span className="m-auto text-[21px] font-bold text-[#1b1b1f]/45">ще трохи…</span>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex min-h-0 flex-col gap-2.5">
        {done ? (
          <div className="ab-cell ab-draw items-center px-3 py-3 text-center" data-best>
            {cut && <CutSvg cut={cut} className="h-[112px]" />}
            <span className="pg-h" style={{ fontSize: Math.max(...s.answer!.split(" ").map((w) => w.length)) > 11 ? 22 : s.answer!.length > 14 ? 25 : 31 }}>
              {s.answer}
            </span>
            {s.authorPoints > 0 && (
              <span className="mt-1 text-[18px] font-bold">
                {a?.name}: {pts(s.authorPoints)}
              </span>
            )}
          </div>
        ) : (
          <div className="ab-cell items-center py-2 text-center">
            <span className="text-[18px] font-bold">Відгадка зараз</span>
            <span className="text-[44px] leading-none font-black text-[#d1361f]">{pts(s.worth)}</span>
          </div>
        )}
        <div className="flex flex-col gap-1.5" data-testid="manual-guessed">
          {s.guessed.map((x) => (
            <div key={x.playerId} className="ab-miss flex items-center gap-2 text-[19px] leading-tight font-black">
              <Avatar avatar={who(x.playerId)?.avatar ?? 0} size={28} />
              <span className="min-w-0 flex-1 truncate">{who(x.playerId)?.name}</span>
              <span className="text-[#3f7a35]">{pts(x.points)}</span>
            </div>
          ))}
          {done && !s.guessed.length && <p className="text-[22px] leading-snug font-bold">Не відгадав ніхто</p>}
        </div>
        <div className="mt-auto flex flex-col gap-1 overflow-hidden" data-testid="manual-misses">
          {s.misses.slice(s.guessed.length > 4 ? -2 : -4).map((m) => (
            <div key={m.id} className="ab-miss flex items-center gap-2 text-[17px] leading-tight font-bold">
              <Avatar avatar={who(m.playerId)?.avatar ?? 0} size={24} />
              <span className="min-w-0 truncate line-through decoration-[#d1361f] decoration-2">{m.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function useSounds(g: ManualPublic | null) {
  useEffect(() => {
    if (!g) return;
    once(`manual-${g.phase}-${g.round}-${g.secret?.index ?? 0}-${g.timer?.endsAt}`, () => {
      if (g.phase === "intro") sfx.gong();
      else if (g.phase === "roundIntro") g.kind === "faults" ? sfx.crack() : sfx.whoosh();
      else if (g.phase === "gift") sfx.sneaky();
      else if (["write", "describe", "solution"].includes(g.phase)) sfx.pencil();
      else if (g.phase === "problem") sfx.metalDrop();
      else if (g.phase === "vote") sfx.card();
      else if (g.phase === "result") {
        const hit = g.steps.some((s) => s.best) || g.faults.some((f) => f.best);
        (hit ? sfx.fanfare : sfx.trombone)();
        if (hit) burst({ x: 0.4, y: 0.35, power: 0.7 });
      } else if (g.phase === "reveal") (g.secret?.guessed.length ? sfx.chime : sfx.trombone)();
    });
  }, [g?.phase, g?.round, g?.secret?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  const right = g?.secret?.guessed.length ?? 0;
  const wrong = g?.secret?.misses.at(-1)?.id;
  const step = g?.phase === "guess" ? (g.secret?.steps.length ?? 0) : 0;
  useEffect(() => {
    if (right && g?.phase === "guess") sfx.ding();
  }, [right]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (wrong !== undefined && g?.phase === "guess") sfx.pop();
  }, [wrong]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (step > 1) sfx.stamp();
  }, [step]);
}
