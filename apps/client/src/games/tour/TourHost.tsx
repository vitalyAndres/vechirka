import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { TR_POINTS, type TrPublic } from "@vechirka/shared";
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

export function TourHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<TrPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? tourLine(g, byId) : null);
  // Гід говорить сам — музика не заважає слухати
  useMusicHold(g?.phase === "talk");
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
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
              <span className="block text-sm font-bold text-cream/75">
                Зала {g.tour} з {g.tours}
              </span>
              <span className="block truncate text-lg font-black">{g.guides.map(name).join(", ")}</span>
            </span>
          </div>
          {g.phase !== "score" && <Timer timer={g.timer} serverNow={g.serverNow} size={64} sound={g.phase === "talk" || g.phase === "pick"} />}
        </div>
      )}
      {g.phase === "intro" && <Intro />}
      {g.phase === "prep" && <Prep g={g} name={name} />}
      {g.phase === "talk" && <Talk g={g} name={name} />}
      {(g.phase === "pick" || g.phase === "check") && <Board key={g.tour} g={g} />}
      {g.phase === "score" && <Score g={g} name={name} />}
    </TvStage>
  );
}

function Intro() {
  const steps: { title: string; text: string; art: ReactNode }[] = [
    { title: "Ведіть", text: "Гід бачить дивний експонат і вигадує про нього історію. Уголос", art: <Guide i={2} mood="talk" /> },
    { title: "Підсовуйте", text: "У розповідь треба непомітно вставити три таємні слова. А приманки кажіть як завгодно помітно", art: <g transform="translate(0 -6) scale(.88)"><Bubble /></g> },
    { title: "Підозрюйте", text: "Почули щось дивне — тисніть «Підозріло!». Ще зала ставить гідові незручні питання", art: <g transform="translate(-6 -40) scale(1.2)"><Visitor i={0} alert /></g> },
    { title: "Викривайте", text: "Після екскурсії знайдіть три підставні слова серед дванадцяти", art: <Guard level={2} /> },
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
          А ви оберіть питання наосліп: {asked} з {g.visitors.length}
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

/** Дванадцять музейних табличок: спершу загадка, потім викриття */
function Board({ g }: { g: TrPublic }) {
  const r = g.reveal;
  const order = r?.secret ?? [];
  return (
    <motion.div {...phaseIn} className="absolute top-3 right-24 flex w-190 flex-col gap-2">
      <div className="card px-5 py-3" data-testid="tour-board">
        <h2 className="font-display text-center text-2xl leading-tight font-black text-sun">{r ? "Викриваємо!" : `Знайдіть ${wordsText(g.k)}`}</h2>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {g.words.map((w, i) => {
            const s = order.indexOf(i);
            return <Label key={i} w={w} g={g} i={i} delay={r ? (s >= 0 ? FIRST + s * STEP : r.bait.includes(i) ? 0.4 : 0) : 0} />;
          })}
        </div>
      </div>
    </motion.div>
  );
}

function Label({ w, g, i, delay }: { w: string; g: TrPublic; i: number; delay: number }) {
  const r = g.reveal;
  const secret = !!r?.secret.includes(i);
  const bait = !!r?.bait.includes(i);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!r) return;
    const id = setTimeout(() => {
      setOpen(true);
      if (secret) sfx.stamp();
    }, delay * 1000);
    return () => clearTimeout(id);
  }, [!!r]); // eslint-disable-line react-hooks/exhaustive-deps
  const said = !!r?.said.includes(i);
  const who = open && r ? g.visitors.filter((id) => r.picks[id]?.includes(i)) : [];
  const note = !open ? "" : secret ? (said ? "підстава" : r!.denied.includes(i) ? "не було!" : "не сказано") : bait ? (said ? "приманка" : "приманка, не сказано") : "";
  return (
    <div
      className="flex h-16 flex-col justify-center rounded-lg border-[3px] border-ink px-3 text-[#1b1626] transition-colors duration-200"
      style={{ background: !open ? "#fbf6ea" : secret ? (said ? "#f7c93f" : "#d9cfb8") : bait ? "#f0a08a" : "#d9d3c4", opacity: open && !secret && !bait && !who.length ? 0.55 : 1 }}
      data-testid="tour-word"
      data-kind={open ? (secret ? "secret" : bait ? "bait" : "plain") : ""}
    >
      <span className={`font-display truncate leading-tight font-black ${w.length > 14 ? "text-sm" : "text-lg"}`}>{w}</span>
      {open && (
        <span className="flex h-6 items-center gap-0.5">
          {note && <span className="mr-auto truncate text-sm font-black">{note}</span>}
          {who.slice(0, 9).map((id, k) => (
            <HeadIcon key={id} i={g.order.indexOf(id)} size={26} className={k || !note ? (who.length > 4 ? "-ml-2.5" : "") : ""} mood={secret && said ? "joy" : "ok"} />
          ))}
        </span>
      )}
    </div>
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
          <h2 className="font-display text-2xl leading-tight font-black text-balance text-sun">{r.said === 0 ? "Жодної підстави!" : r.hidden === r.total ? "Ніхто й не помітив!" : r.hidden ? `Повз вуха пройшло: ${r.hidden} з ${r.total}` : "Усе почули!"}</h2>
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
    if (g.phase === "pick") sfx.sneaky();
    if (g.phase === "score") {
      if ((g.result?.clap ?? 0) >= 1) sfx.applause();
      else sfx.trombone();
      if (g.result && g.result.hidden === g.result.total) burst({ x: 0.25, y: 0.45, power: 1 });
    }
  }, [g]);
}

export const TOUR_MAX = TR_POINTS.said + TR_POINTS.hidden;
export { Exhibit };
