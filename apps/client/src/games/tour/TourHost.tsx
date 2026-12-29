import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { TR_POINTS, TR_TEAMS, type TrPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { useMusicHold } from "../../lib/music";
import { phaseIn } from "../../lib/phase";
import { Timer } from "../../components/Timer";
import { TvStage } from "../../components/TvStage";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import type { HostGameProps } from "../types";
import { tourLine } from "../narration";
import { Exhibit } from "./exhibits";
import { guideX, Scene, visitorX } from "./Scene";
import { Guard, Guide, HeadIcon, lookColor, Visitor } from "./people";

type NameOf = (id: string | null | undefined) => string;
/** Скільки чекаємо, перш ніж показати першу підставу, і крок між ними, с */
const FIRST = 1.1;
const STEP = 1;

export const wordsText = (n: number) => `${n} ${n === 1 ? "підставне слово" : n < 5 ? "підставні слова" : "підставних слів"}`;

export const finalTeams = (g: TrPublic) => g.teams?.members.map((ids, t) => ({ ...TR_TEAMS[t], ids, score: g.teams!.score[t] }));
const teamOf = (g: TrPublic, id: string) => g.teams?.members.findIndex((t) => t.includes(id)) ?? -1;

export function TourHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<TrPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? tourLine(g, byId) : null);
  // Гід говорить сам — музика не заважає слухати
  useMusicHold(g?.phase === "talk");
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} teams={finalTeams(g)} />;
  const name: NameOf = (id) => (id && byId.get(id)?.name) || "Хтось";
  return (
    <TvStage name="tour" foot={40} scene={<Scene g={g} name={name} />}>
      {g.phase !== "intro" && (
        <div className="pointer-events-none absolute inset-x-4 top-3 flex items-start justify-between">
          <div className="sticker-sm flex max-w-80 items-center gap-2 bg-night-2 py-1 pr-4 pl-1.5" data-testid="tour-guides">
            <span className="flex -space-x-3">
              {g.guides.map((id) => (
                <HeadIcon key={id} i={g.order.indexOf(id)} size={46} />
              ))}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-bold text-cream/75">
                Зала {g.tour} з {g.tours}
                {g.teams && ` · «${TR_TEAMS[teamOf(g, g.guides[0])].title}»`}
              </span>
              <span className="block truncate text-lg font-black">{g.guides.map(name).join(", ")}</span>
            </span>
          </div>
          {g.phase !== "score" && <Timer timer={g.timer} serverNow={g.serverNow} size={64} sound={g.phase === "talk" || g.phase === "guess"} />}
        </div>
      )}
      {g.phase === "intro" && <Intro g={g} name={name} />}
      {g.phase === "prep" && <Prep g={g} name={name} />}
      {g.phase === "talk" && <Talk g={g} name={name} />}
      {(g.phase === "guess" || g.phase === "check") && <Board key={g.tour} g={g} name={name} />}
      {g.phase === "score" && (g.teams ? <TeamScore g={g} name={name} /> : <Score g={g} name={name} />)}
    </TvStage>
  );
}

const TeamPlate = ({ t, className = "" }: { t: number; className?: string }) => (
  <span className={`font-display rounded-lg border-[3px] border-ink px-3 py-0.5 font-black text-[#1b1626] ${className}`} style={{ background: TR_TEAMS[t].color }}>
    {TR_TEAMS[t].title}
  </span>
);

function Intro({ g, name }: { g: TrPublic; name: NameOf }) {
  const team = !!g.teams;
  const steps: { title: string; text: string; art: ReactNode }[] = [
    { title: "Ведіть", text: "Гід бачить дивний експонат і вигадує про нього історію. Уголос", art: <Guide i={2} mood="talk" /> },
    { title: "Підсовуйте", text: "У розповідь треба непомітно вставити три таємні слова. А приманки кажіть як завгодно помітно" + (team ? ". Свої в залі знають слова й допомагають" : ""), art: <g transform="translate(0 -6) scale(.88)"><Bubble /></g> },
    { title: "Підозрюйте", text: "Почули щось дивне — тисніть «Підозріло!». Ще зала ставить гідові незручні питання" + (team ? ". Тривоги спільні на команду" : ""), art: <g transform="translate(-6 -40) scale(1.2)"><Visitor i={0} alert /></g> },
    { title: "Викривайте", text: team ? "Після екскурсії суперники вписують підстави з телефона, один аркуш на команду. Спроб стільки ж, скільки слів" : "Після екскурсії впишіть підстави з телефона. Списку немає, а спроб стільки ж, скільки слів", art: <Guard level={2} /> },
  ];
  return (
    <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-4 pb-8">
      <div className="card flex max-w-6xl flex-col gap-3 p-6" data-testid="tour-intro">
        <div className="grid grid-cols-4 gap-6">
          {steps.map((s) => (
            <div key={s.title} className="flex flex-col items-center text-center">
              <svg viewBox="-130 -285 280 295" className="h-56">
                {s.art}
              </svg>
              <h3 className="font-display mt-2 text-2xl leading-tight font-black text-sun">{s.title}</h3>
              <p className="mt-1 text-lg leading-snug font-bold text-balance">{s.text}</p>
            </div>
          ))}
        </div>
        {g.teams && (
          <div className="grid grid-cols-2 gap-6 border-t-2 border-dashed border-cream/25 pt-3" data-testid="tour-teams">
            {g.teams.members.map((ids, t) => (
              <div key={t} className="flex min-w-0 items-center gap-3">
                <TeamPlate t={t} className="text-xl" />
                <span className="min-w-0 text-lg leading-tight font-bold">{ids.map(name).join(", ")}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}

/** Історія, в якій одне слово явно зайве */
const Bubble = () => (
  <g stroke="#1b1626" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
    <path d="M-120-250H130C142-250 150-242 150-230V-90C150-78 142-70 130-70H-30L-76-22L-70-70H-120C-132-70-140-78-140-90V-230C-140-242-132-250-120-250Z" fill="#fbf6ea" />
    <path d="M-112-216H20M-112-184H-50M94-184h28M-112-152H60M-112-120H-20" stroke="#a9a0b5" strokeWidth={11} />
    <path d="M-46-208H90V-162H-46Z" fill="#f2c14b" />
    <text x="22" y="-175" fontSize="27" fontWeight={900} textAnchor="middle" fill="#1b1626" strokeWidth={0} fontFamily="'Unbounded Variable', sans-serif">
      кефір
    </text>
  </g>
);

function Prep({ g, name }: { g: TrPublic; name: NameOf }) {
  const asked = g.visitors.filter((id) => g.done.includes(id)).length;
  return (
    <motion.div {...phaseIn} className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
      <div className="card flex max-w-150 flex-col items-center px-7 py-3 text-center" data-testid="tour-prep">
        <h2 className="font-display text-2xl leading-tight font-black text-balance text-sun">{g.guides.length > 1 ? "Гіди вигадують" : `${name(g.guides[0])} вигадує`} історію</h2>
        <p className="text-lg font-bold">
          {g.teams ? "Зала обирає питання:" : "А ви оберіть питання наосліп:"} {asked} з {g.visitors.length}
        </p>
      </div>
    </motion.div>
  );
}

function Talk({ g, name }: { g: TrPublic; name: NameOf }) {
  const at = g.guides.indexOf(g.talker ?? "");
  const x = guideX(g.guides.length)[Math.max(0, at)];
  const q = g.question;
  // Питання висить, доки не вийде його час або бот не відповість
  const [hush, setHush] = useState(0);
  const qn = q?.n ?? 0;
  useEffect(() => {
    if (!qn) return;
    const id = setTimeout(() => setHush(qn), 12_000);
    return () => clearTimeout(id);
  }, [qn]);
  const qi = q ? g.visitors.indexOf(q.who) : -1;
  const qx = qi >= 0 ? (visitorX(qi, g.visitors.length) / 1280) * 100 : 50;
  const tint = lookColor(q ? g.order.indexOf(q.who) : 0);
  return (
    <>
      {g.line ? (
        <motion.div key={g.line.n} {...phaseIn} className="absolute top-20" style={{ left: 24, width: 500 }}>
          <div className="relative rounded-2xl border-[3px] border-ink bg-[#fbf6ea] px-5 py-3 text-[#1b1626]" data-testid="tour-line">
            <p className="text-2xl leading-snug font-bold text-balance">{g.line.text}</p>
            <Tail x={Math.max(30, x - 24)} />
          </div>
        </motion.div>
      ) : (
        g.guides.length > 1 && (
          <div className="absolute inset-x-0 top-3 flex justify-center">
            <span className="sticker-sm bg-sun px-5 py-2 text-xl font-black text-ink" data-testid="tour-talker">
              Слово має {name(g.talker)}
            </span>
          </div>
        )
      )}
      {q && hush !== q.n && (
        <motion.div key={`q${q.n}`} {...phaseIn} className="absolute inset-x-0" style={{ bottom: "25.5%" }}>
          <div className="w-108 rounded-2xl border-[3px] border-ink px-5 py-3 text-[#1b1626]" style={{ background: tint, marginLeft: `clamp(16px, ${qx}% - 216px, 100% - 448px)` }} data-testid="tour-question">
            <p className="text-sm font-black">{name(q.who)} питає</p>
            <p className="text-2xl leading-tight font-black text-balance">{q.text}</p>
          </div>
          <Tail x={`${qx}%`} fill={tint} />
        </motion.div>
      )}
    </>
  );
}

const Tail = ({ x, fill = "#fbf6ea" }: { x: number | string; fill?: string }) => (
  <svg viewBox="0 0 44 30" width={44} height={30} className="absolute -bottom-[29px] -translate-x-1/2" style={{ left: x }} aria-hidden>
    <path d="M4 0L22 26L40 0" fill={fill} stroke="#1b1626" strokeWidth={3} strokeLinejoin="round" />
    <path d="M6-3H38V2H6Z" fill={fill} />
  </svg>
);

/** Таблички під ковпаком: спершу загадка, потім викриття одна за одною */
function Board({ g, name }: { g: TrPublic; name: NameOf }) {
  const r = g.reveal;
  const plates = Array.from({ length: g.k }, (_, i) => i);
  return (
    <motion.div {...phaseIn} className="absolute top-3 right-24 w-190">
      <div className="card flex flex-col gap-3 px-5 py-4" data-testid="tour-board">
        <h2 className="font-display text-center text-2xl leading-tight font-black text-balance text-sun">{r ? "Викриваємо!" : `${g.teams ? `${TR_TEAMS[1 - teamOf(g, g.guides[0])].title}, впишіть` : "Впишіть"} ${wordsText(g.k)}`}</h2>
        <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${g.k}, minmax(0, 1fr))` }}>
          {plates.map((i) => (
            <Plate key={i} g={g} i={i} delay={FIRST + i * STEP} />
          ))}
        </div>
        {r ? <Leftovers g={g} name={name} delay={FIRST + g.k * STEP} /> : <p className="text-center text-xl font-bold">Пишіть на телефонах, що почулося дивним. Спроб рівно {g.k}</p>}
      </div>
    </motion.div>
  );
}

const useLater = (on: boolean, delay: number, then?: () => void) => {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!on) return;
    const id = setTimeout(() => (setOpen(true), then?.()), delay * 1000);
    return () => clearTimeout(id);
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  return open;
};

const Heads = ({ g, who, joy }: { g: TrPublic; who: string[]; joy?: boolean }) => (
  <span className="flex items-center justify-center">
    {who.map((id, k) => (
      <HeadIcon key={id} i={g.order.indexOf(id)} size={34} className={k && who.length > 3 ? "-ml-4" : ""} mood={joy ? "joy" : "ok"} />
    ))}
  </span>
);

const caughtBy = (g: TrPublic, i: number) => g.visitors.filter((id) => g.reveal?.picks[id]?.includes(i));

function Plate({ g, i, delay }: { g: TrPublic; i: number; delay: number }) {
  const r = g.reveal;
  const open = useLater(!!r, delay, sfx.stamp);
  const w = g.words[i] ?? "";
  const said = !!r?.said.includes(i);
  const who = open ? caughtBy(g, i) : [];
  return (
    <div
      className="flex h-32 flex-col items-center justify-center gap-1 rounded-lg border-[3px] border-ink px-2 text-center text-[#1b1626] transition-colors duration-200"
      style={{ background: !open ? "#fbf6ea" : said ? "#f7c93f" : "#d9cfb8" }}
      data-testid="tour-word"
      data-open={open}
    >
      {open ? (
        <>
          <span className={`font-display leading-tight font-black break-words ${w.length > 12 || (g.k > 3 && w.length > 9) ? "text-lg" : "text-2xl"}`}>{w}</span>
          {!said ? <span className="text-lg leading-tight font-black">{r!.denied.includes(i) ? "не було!" : "так і не сказано"}</span> : who.length ? <Heads g={g} who={who} joy /> : <span className="text-lg leading-tight font-black">повз вуха</span>}
        </>
      ) : (
        <span className="font-display text-5xl font-black text-[#c23b45]">?</span>
      )}
    </div>
  );
}

/** Приманки й усе, що залі примарилося */
function Leftovers({ g, name, delay }: { g: TrPublic; name: NameOf; delay: number }) {
  const r = g.reveal!;
  const open = useLater(true, Math.min(delay, 5));
  const bait = r.bait.filter((i) => r.said.includes(i) || caughtBy(g, i).length);
  const misses = [...r.misses].sort((a, b) => b.who.length - a.who.length).slice(0, 9);
  return (
    <div className="flex min-h-24 flex-col gap-2 transition-opacity duration-300" style={{ opacity: open ? 1 : 0 }} data-testid="tour-left">
      {bait.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <b className="w-24 text-lg">Приманки</b>
          {bait.map((i) => (
            <span key={i} className="flex h-10 items-center gap-1 rounded-lg border-[3px] border-ink bg-[#f0a08a] px-2.5 text-lg font-black text-[#1b1626]">
              {g.words[i]}
              <Heads g={g} who={caughtBy(g, i)} />
            </span>
          ))}
        </div>
      )}
      {misses.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" data-testid="tour-misses">
          <b className="w-24 text-lg">Почулося</b>
          {misses.map((m) => (
            <span key={m.text} title={m.who.map(name).join(", ")} className="flex h-10 max-w-60 items-center gap-1 rounded-lg border-[3px] border-ink bg-[#d9d3c4] px-2.5 text-lg font-bold text-[#1b1626]">
              <span className="truncate">{m.text}</span>
              <Heads g={g} who={m.who.slice(0, 3)} />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const headline = (r: NonNullable<TrPublic["result"]>) => (r.said === 0 ? "Жодної підстави!" : r.hidden === r.total ? "Ніхто й не помітив!" : r.hidden ? `Повз вуха пройшло: ${r.hidden} з ${r.total}` : "Усе почули!");

function TeamScore({ g, name }: { g: TrPublic; name: NameOf }) {
  const r = g.result;
  if (!r?.teams) return null;
  const led = teamOf(g, g.guides[0]);
  return (
    <motion.div {...phaseIn} className="absolute top-3 right-6">
      <div className="card flex w-170 flex-col gap-3 px-6 py-4" data-testid="tour-score">
        <h2 className="font-display text-center text-2xl leading-tight font-black text-sun">{headline(r)}</h2>
        {g.teams!.members.map((ids, t) => (
          <div key={t} className="grid grid-cols-[1fr_auto_7rem] items-center gap-4 text-lg font-bold">
            <div className="min-w-0">
              <TeamPlate t={t} className="text-lg" />
              <p className="mt-1 truncate text-base text-cream/75">{t === led ? `Веде ${name(g.guides[0])}` : ids.map(name).join(", ")}</p>
            </div>
            <span className="text-2xl font-black">+{r.teams![t]}</span>
            <span className="font-display text-right text-4xl font-black text-sun tabular-nums">{g.teams!.score[t]}</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

const CLAPS = ["Зала просить гроші назад", "Зала ввічливо плескає", "Зала плескає стоячи"];

function Score({ g, name }: { g: TrPublic; name: NameOf }) {
  const r = g.result;
  if (!r) return null;
  const rows = [...g.visitors].sort((a, b) => (r.gained[b] ?? 0) - (r.gained[a] ?? 0));
  const Row = ({ id }: { id: string }) => (
    <div className="flex items-center gap-2 text-xl font-bold">
      <HeadIcon i={g.order.indexOf(id)} size={34} />
      <span className="w-32 flex-1 truncate">{name(id)}</span>
      <span className="font-display font-black text-sun tabular-nums">+{r.gained[id] ?? 0}</span>
    </div>
  );
  return (
    <motion.div {...phaseIn} className="absolute top-3 right-6 flex justify-end">
      <div className="card flex items-center gap-5 px-5 py-4" data-testid="tour-score">
        <div className="w-68">
          <h2 className="font-display text-2xl leading-tight font-black text-balance text-sun">{headline(r)}</h2>
          <p className="mt-1 text-lg leading-snug font-bold">{CLAPS[Math.round(r.clap)]}</p>
          <div className="mt-2 flex flex-col gap-0.5">
            {g.guides.map((id) => (
              <Row key={id} id={id} />
            ))}
          </div>
        </div>
        <div className={`grid gap-x-5 gap-y-0.5 border-l-2 border-dashed border-cream/25 pl-5 ${rows.length > 5 ? "grid-cols-2" : ""}`}>
          {rows.map((id) => (
            <Row key={id} id={id} />
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function useSounds(g: TrPublic | null) {
  const prev = useRef("");
  const alarm = useRef(0);
  const ask = useRef(0);
  useEffect(() => {
    if (!g) return;
    const n = g.alarms.at(-1)?.n ?? 0;
    if (n > alarm.current) sfx.boing();
    alarm.current = Math.max(alarm.current, n);
    if (g.question && g.question.n > ask.current) {
      ask.current = g.question.n;
      sfx.pop();
    }
    const key = `${g.phase}-${g.tour}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "prep") sfx.gong();
    if (g.phase === "talk") sfx.whoosh(), setTimeout(sfx.surprise, 500);
    if (g.phase === "guess") sfx.sneaky();
    if (g.phase === "score") {
      if (g.teams ? !!g.result?.hidden : (g.result?.clap ?? 0) >= 1) sfx.applause();
      else sfx.trombone();
      if (g.result && g.result.hidden === g.result.total) burst({ x: 0.25, y: 0.45, power: 1 });
    }
  }, [g]);
}

export const TOUR_MAX = TR_POINTS.said + TR_POINTS.hidden;
export { Exhibit };
