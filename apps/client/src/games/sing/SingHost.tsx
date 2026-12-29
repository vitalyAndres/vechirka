import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { SING_GRADES, SING_POINTS, type SingAct, type SingPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { onSpeaking, useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { useMusicHold } from "../../lib/music";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { TvStage } from "../../components/TvStage";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import type { HostGameProps } from "../types";
import { singLine } from "../narration";
import { Goat, Mic, Note, Sleeve, Stage } from "./hall";
import "./sing.css";

type Get = (id: string | null | undefined) => PlayerView | undefined;
interface Props {
  g: SingPublic;
  who: Get;
}
export const ACT: Record<SingAct, { title: string; text: string; hint: string }> = {
  literal: { title: "Дослівно", text: "Світові хіти українською. Перекладав цап, претензії до цапа", hint: "Назва англійською або як чуєте" },
  english: { title: "Do you sing Ukrainian?", text: "Тепер навпаки: наші пісні читають англійською. Впізнайте рідне", hint: "Українська пісня, назва українською" },
  paper: { title: "Казенний дім", text: "Пісні переказано як протоколи, скарги й довідки. Бали подвійні", hint: "Пісня може бути і нашою, і англійською" },
};

/** У режимах з однією мовою папірці теж лише нею */
export const actHint = (g: SingPublic) => (g.act !== "paper" ? ACT[g.act].hint : g.mode === "uk" ? "Пісня українська. Назвіть, про що папірець" : g.mode === "en" ? "Пісня закордонна. Назвіть, про що папірець" : ACT.paper.hint);
/** Скільки зараз коштує назва */
export const price = (g: SingPublic) => SING_POINTS.steps[Math.min(g.step, SING_POINTS.steps.length - 1)] * g.mult;

export function SingHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<SingPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? singLine(g, byId) : null);
  useMusicHold(g?.phase === "sing");
  useSounds(g);
  const [talk, setTalk] = useState(false);
  useEffect(() => {
    const off = onSpeaking(setTalk);
    return () => void off();
  }, []);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const who: Get = (id) => (id ? byId.get(id) : undefined);
  const solo = g.phase === "sing" || g.phase === "clap";
  return (
    <TvStage name="sing" foot={12} scene={<Stage solo={solo} />}>
      {solo ? (
        <Solo g={g} who={who} />
      ) : (
        <>
          <div className="absolute bottom-22 left-1 w-61">
            <Goat talk={talk && g.phase !== "reveal"} mood={g.phase === "reveal" ? (g.hits.length ? "proud" : "shock") : "calm"} className="w-full" />
          </div>
          <div className="ka-screen absolute top-6 right-9 bottom-31 left-70">
            <span className="ka-lamps" />
            {g.phase === "intro" && <Intro g={g} />}
            {g.phase === "act" && <Act g={g} />}
            {g.phase === "song" && <Song g={g} />}
            {g.phase === "reveal" && <Reveal key={g.song} g={g} who={who} />}
          </div>
        </>
      )}
      <Seats g={g} who={who} />
    </TvStage>
  );
}

function Intro({ g }: { g: SingPublic }) {
  const steps = [
    { n: "1", title: "Слухайте цапа", text: "Він зачитує переклад відомої пісні: три фрази, кожна простіша за попередню" },
    { n: "2", title: "Пишіть назву", text: `З телефона, хоч кирилицею на слух. З першої фрази ${SING_POINTS.steps[0]}, далі ${SING_POINTS.steps.slice(1).join(", ")}. Назвете й виконавця — ще ${SING_POINTS.by}` },
    { n: "3", title: "Співайте", text: `Хто вгадав, може наспівати приспів. Зала оцінить, до ${SING_POINTS.sing} балів` },
  ];
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col justify-center gap-5 px-10" data-testid="sing-intro">
      <h2 className="font-display text-center text-5xl font-black text-[#ffcf5c]">Ду ю сінг інгліш?</h2>
      {steps.map((s) => (
        <div key={s.n} className="flex items-start gap-5">
          <span className="ka-chip font-display grid h-13 w-13 shrink-0 place-items-center text-2xl font-black">{s.n}</span>
          <div>
            <h3 className="font-display text-3xl leading-tight font-black">{s.title}</h3>
            <p className="mt-0.5 text-2xl leading-snug font-bold">{s.text}</p>
          </div>
        </div>
      ))}
      {g.mode === "short" && <p className="text-center text-xl font-bold text-[#c9d3ee]">Сьогодні попурі, пісень: {g.songs}</p>}
    </motion.div>
  );
}

function Act({ g }: { g: SingPublic }) {
  const a = ACT[g.act];
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col items-center justify-center px-10 text-center" data-testid="sing-act">
      <p className="ka-chip px-6 py-1 text-2xl font-black">
        Дія {g.actNo} з {g.acts}
      </p>
      <h2 className="font-display mt-6 text-6xl leading-tight font-black text-balance text-[#ffcf5c]">{a.title}</h2>
      <p className="mt-5 max-w-[34ch] text-3xl leading-snug font-bold text-balance">{a.text}</p>
      {g.mult > 1 && <p className="ka-stamp font-display mt-6 bg-[#f8f0d8] px-5 py-1 text-3xl font-black">×{g.mult} до всього</p>}
    </motion.div>
  );
}

/** Рядок караоке: слова спалахують по черзі, над ними скаче кулька */
function Karaoke({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(" ");
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLParagraphElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    let i = -1;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      setAt(++i);
      if (i < words.length) id = setTimeout(tick, 130 + words[i].length * 62);
    };
    id = setTimeout(tick, 650);
    return () => clearTimeout(id);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = box.current?.querySelectorAll<HTMLElement>(".ka-word")[at];
    setPos(el ? { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop - 14 } : null);
  }, [at]);
  return (
    <p ref={box} className={`relative ${className}`} data-testid="sing-line">
      {words.map((w, i) => (
        <span key={i}>
          <span className="ka-word" data-on={i <= at}>
            {w}
          </span>{" "}
        </span>
      ))}
      {pos && (
        <span className="ka-ball" style={{ left: pos.x, top: pos.y }}>
          <i />
        </span>
      )}
    </p>
  );
}

function Song({ g }: { g: SingPublic }) {
  const last = g.lines.length - 1;
  return (
    <motion.div {...phaseIn} key={g.song} className="flex h-full flex-col px-8 pt-3 pb-5" data-testid="sing-song">
      <div className="flex h-18 items-center gap-4">
        <span className="ka-chip px-4 py-0.5 text-xl font-black">
          Пісня {g.song} з {g.songs}
        </span>
        <span className="min-w-0 truncate text-xl font-bold text-[#c9d3ee]">{actHint(g)}</span>
        <span className="ml-auto text-right text-lg leading-none font-bold whitespace-nowrap">
          зараз <b className="font-display text-4xl font-black text-[#ffcf5c] tabular-nums" data-testid="sing-price">{price(g)}</b>
        </span>
        <Timer timer={g.timer} serverNow={g.serverNow} size={66} />
      </div>
      {g.kind ? (
        <div className="ka-paper relative mx-auto mt-1 flex w-full max-w-4xl flex-1 flex-col px-8 pt-4 pb-3">
          <p className="ka-stamp self-start bg-[#f8f0d8] px-4 text-2xl font-black" data-testid="sing-kind">
            {g.kind}
          </p>
          <div className="flex flex-1 flex-col justify-center gap-4">
            {g.lines.map((l, i) =>
              i === last && !g.bones ? (
                <Karaoke key={l} text={l} className="text-[34px] leading-[1.35] font-extrabold" />
              ) : (
                <p key={l} className="text-2xl leading-snug font-bold" data-testid="sing-line">
                  {l}
                </p>
              ),
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-6 text-center">
          {g.lines.map((l, i) =>
            i === last && !g.bones ? (
              <Karaoke key={l} text={l} className={`leading-[1.3] font-black text-balance ${l.length > 62 ? "text-[42px]" : g.lines.length === 1 ? "text-6xl" : "text-5xl"}`} />
            ) : (
              <p key={l} className="text-[27px] leading-snug font-bold text-balance text-[#c9d3ee]" data-testid="sing-line">
                {l}
              </p>
            ),
          )}
        </div>
      )}
      {g.bones && <Bones text={g.bones} />}
    </motion.div>
  );
}

/** Скелет назви: перші літери й риски */
function Bones({ text }: { text: string }) {
  return (
    <motion.div {...phaseIn} className="mt-3 mb-3 flex flex-wrap justify-center gap-x-7 gap-y-2 text-center" data-testid="sing-bones">
      {text.split(" ").map((w, i) => (
        <span key={i} className={`font-display flex gap-1 leading-none font-black ${text.length > 26 ? "text-3xl" : "text-4xl"}`}>
          {[...w].map((c, j) => (c === "_" || /[\p{L}\p{N}]/u.test(c) ? <span key={j} className="ka-cell pb-1">{c === "_" ? "\u00a0" : c}</span> : <span key={j}>{c}</span>))}
        </span>
      ))}
    </motion.div>
  );
}

function Reveal({ g, who }: Props) {
  const a = g.answer!;
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col justify-center gap-5 px-8 py-5" data-testid="sing-reveal">
      <div className="flex items-center gap-8">
        <Sleeve id={a.id} className="w-92 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-bold text-[#c9d3ee]">{g.hits.length ? "Так, це воно" : "Ніхто не впізнав, а це ж"}</p>
          <h2 className={`font-display leading-[1.12] font-black text-balance text-[#ffcf5c] ${a.title.length > 24 ? "text-4xl" : "text-5xl"}`} data-testid="sing-title">
            {a.title.replace(/ ([—–-]) /g, "\u00a0$1 ")}
          </h2>
          <p className="mt-3 text-3xl leading-tight font-bold">
            {a.by || "народна"}
            {a.year ? `, ${a.year}` : ""}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {g.hits.map((h) => (
              <span key={h.id} className="ka-chip flex items-center gap-1.5 py-0.5 pr-3.5 pl-1 text-xl font-black">
                <Avatar avatar={who(h.id)?.avatar ?? 0} size={34} />+{h.points}
                {h.by && <span className="text-base font-bold">і виконавець</span>}
              </span>
            ))}
          </div>
        </div>
      </div>
      {g.wrong.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" data-testid="sing-wrong">
          <span className="text-xl font-bold text-[#c9d3ee]">Чулося й таке:</span>
          {g.wrong.slice(0, 5).map((w, i) => (
            <span key={i} className="flex max-w-80 items-center gap-2 rounded-lg bg-[#34426d] py-1 pr-3 pl-1.5 text-xl font-bold">
              <Avatar avatar={who(w.by)?.avatar ?? 0} size={30} />
              <span className="truncate">{w.text}</span>
            </span>
          ))}
        </div>
      )}
      {(g.singer || g.volunteers.length > 0) && <p className="text-center text-2xl font-black">{g.singer ? `${who(g.singer)?.name ?? "Хтось"} вже йде до мікрофона` : "Хто вгадав, може наспівати приспів: кнопка на телефоні"}</p>}
    </motion.div>
  );
}

/** Сольний вихід під прожектором */
function Solo({ g, who }: Props) {
  const p = who(g.singer);
  const clap = g.clap;
  const v = clap ? Math.min(3, Math.round(clap.avg)) : 0;
  return (
    <motion.div {...phaseIn} className="absolute inset-x-0 top-0 bottom-24 flex flex-col items-center justify-center text-center" data-testid={clap ? "sing-clap" : "sing-solo"}>
      <p className="ka-chip px-6 py-1 text-2xl font-black">{g.answer?.title}</p>
      <div className="mt-4 flex items-end gap-5">
        {!clap && <Bars />}
        <div className="relative">
          <Avatar avatar={p?.avatar ?? 0} size={210} />
          <Mic className="absolute -right-10 -bottom-6 h-44 rotate-[-24deg]" />
        </div>
        {!clap && <Bars />}
      </div>
      <h2 className="font-display mt-7 max-w-4xl truncate text-5xl font-black text-white">{clap ? SING_GRADES[v].title : `Співає ${p?.name ?? "хтось"}`}</h2>
      {clap ? (
        <p className="mt-2 flex items-center gap-4 text-3xl font-black text-white">
          <Note v={v} size={72} />
          <span className="font-display text-6xl text-[#ffcf5c]" data-testid="sing-clap-points">
            +{clap.points}
          </span>
        </p>
      ) : (
        <>
          <p className="mt-1 text-2xl font-bold text-white">Решта слухає й ставить оцінку на телефонах</p>
          <div className="mt-3 flex gap-1.5">
            {g.order
              .filter((id) => id !== g.singer)
              .map((id) => (
                <span key={id} className="transition-opacity" style={{ opacity: g.graded.includes(id) ? 1 : 0.35 }}>
                  <Avatar avatar={who(id)?.avatar ?? 0} size={48} />
                </span>
              ))}
          </div>
        </>
      )}
    </motion.div>
  );
}

const Bars = () => (
  <span className="flex h-36 items-end gap-1.5 pb-3">
    {[0.6, 1, 0.45, 0.85, 0.55].map((h, i) => (
      <span key={i} className="ka-bar" style={{ height: `${h * 100}%`, animationDelay: `${-i * 0.17}s` }} />
    ))}
  </span>
);

/** Перший ряд: гравці, бали й хто вже впізнав */
function Seats({ g, who }: Props) {
  const many = g.order.length > 6;
  return (
    <div className={`absolute bottom-0 flex justify-center ${many ? "inset-x-3 gap-1.5" : "inset-x-6 gap-2.5"}`} data-testid="sing-seats">
      {g.order.map((id) => {
        const p = who(id);
        const hit = g.hits.find((h) => h.id === id);
        return (
          <div key={id} className="ka-seat flex h-19 min-w-0 flex-1 items-center gap-1.5 px-1.5" style={{ maxWidth: 230 }} data-hit={!!hit}>
            <Avatar avatar={p?.avatar ?? 0} size={many ? 36 : 46} offline={p && !p.connected} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className={`block truncate font-black ${many ? "text-[15px] tracking-tight" : "text-lg"}`}>{p?.name ?? "Хтось"}</span>
              <span className="block truncate text-base font-bold">{hit ? `+${hit.points}` : g.phase === "song" && g.next.includes(id) ? "далі!" : (g.scores[id] ?? 0).toLocaleString("uk")}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function useSounds(g: SingPublic | null) {
  const prev = useRef("");
  const hits = useRef(0);
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.actNo}-${g.song}-${g.step}`;
    if (key !== prev.current) {
      prev.current = key;
      if (g.phase === "act") sfx.drumroll();
      if (g.phase === "song") (g.kind ? sfx.stamp : g.bones ? sfx.hm : sfx.card)();
      if (g.phase === "reveal") {
        if (g.hits.length) sfx.fanfare(), burst({ x: 0.45, y: 0.4, power: Math.min(1.2, 0.4 + g.hits.length * 0.2) });
        else sfx.trombone();
      }
      if (g.phase === "clap") {
        if ((g.clap?.avg ?? 0) >= 2.4) sfx.applause(), sfx.victory(), burst({ x: 0.5, y: 0.5, power: 1.3 });
        else if ((g.clap?.avg ?? 0) >= 0.8) sfx.applause();
        else sfx.raspberry();
      }
    }
    if (g.phase === "song" && g.hits.length > hits.current) sfx.ding();
    hits.current = g.hits.length;
  }, [g]);
}
