import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { TT, TT_ARENAS, TT_BOTS, TT_VIEW, ttOdds, type TtFighter, type TtMode, type TtNote, type TtPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { burst } from "../../lib/confetti";
import { sfx } from "../../lib/sfx";
import { phaseIn } from "../../lib/phase";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import { toteLine } from "../narration";
import type { HostGameProps } from "../types";
import { BotPic, ItemPic, TT_NUM } from "./Bots";
import { Stage } from "./Stage";
import "../../stages.css";
import "./tote.css";

type Names = Map<string, PlayerView>;
const H = 650;

export function ToteHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<TtPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? toteLine(g, byId) : null);
  useSounds(g);
  useStage(g && g.phase !== "final" ? "tote" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return <Fit phase={g.phase}>{(u) => <Screen g={g} byId={byId} room={room} u={u} />}</Fit>;
}

function Fit({ children, phase }: { children: (u: number) => ReactNode; phase: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setU(Math.min(el.clientWidth / TT_VIEW.w, el.clientHeight / H));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="tt tt-tv tv-stage overflow-hidden" data-testid="tote" data-phase={phase}>
      {/* Поле стоїть унизу посередині, а гараж малюється далі за його краї — до країв екрана */}
      <div ref={box} className="tv-stage-top flex items-end justify-center">
        <div className="relative" style={{ width: TT_VIEW.w * u, height: H * u, fontSize: 16 * u }}>
          {u > 0 && children(u)}
        </div>
      </div>
      <div className="tt-shade" />
    </div>
  );
}

function Screen({ g, byId, room, u }: { g: TtPublic; byId: Names; room: Room; u: number }) {
  if (g.phase === "intro") return <Intro g={g} />;
  if (g.phase === "roundIntro" || g.phase === "bet") return <Poster g={g} byId={byId} u={u} />;
  return (
    <>
      <div className="absolute inset-x-0 top-0" style={{ height: TT_VIEW.h * u }}>
        <Stage room={room} arena={g.arena} bots={g.fighters.map((f) => f.bot)} />
        {g.phase === "ready" && <Countdown g={g} />}
        {g.phase === "fight" && <Notes notes={g.notes} g={g} />}
        {g.phase === "roundEnd" && <RoundEnd g={g} byId={byId} u={u} />}
      </div>
      <Strip g={g} u={u} />
    </>
  );
}

// ---------- Афіша й каса ----------

const Num = ({ i, size = 1.4 }: { i: number; size?: number }) => (
  <span className="tt-num" style={{ background: TT_NUM[i], fontSize: `${size}em` }}>
    {i + 1}
  </span>
);

const BARS: [string, (f: TtFighter) => number][] = [
  ["Броня", (f) => (TT_BOTS[f.bot].hp - 60) / 90],
  ["Швидкість", (f) => (TT_BOTS[f.bot].speed - 90) / 180],
];

function Poster({ g, byId, u }: { g: TtPublic; byId: Names; u: number }) {
  const bet = g.phase === "bet";
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  const arena = TT_ARENAS[g.arena];
  return (
    <motion.div {...phaseIn} className="absolute inset-0 flex flex-col" style={{ padding: "1.2em 1.6em 1.1em", gap: ".9em" }} data-testid="tt-poster">
      <div className="flex items-end justify-between" style={{ gap: "1em" }}>
        <div className="min-w-0">
          <div className="leading-none" style={{ fontSize: "2.5em" }}>
            {g.multiplier > 1 ? "Бій чемпіонів" : `Бій ${g.round} з ${g.totalRounds}`}
            {g.multiplier > 1 && <span style={{ color: "var(--gold)" }}> · виграш ×2</span>}
          </div>
          <div className="tt-sub" style={{ fontSize: "1.45em", marginTop: ".35em" }}>
            {arena.title}: {arena.text.charAt(0).toLocaleLowerCase("uk") + arena.text.slice(1)}
          </div>
        </div>
        {bet && active && (
          <div className="shrink-0 text-right leading-none">
            <div className="tt-sub" style={{ fontSize: "1.15em" }}>
              Каса зачиниться за
            </div>
            <div className="tabular-nums" style={{ fontSize: "3em", color: seconds <= 5 ? "#ff8d7a" : undefined }}>
              {seconds}
            </div>
          </div>
        )}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-4" style={{ gap: "1em" }}>
        {g.fighters.map((f, i) => (
          <motion.div key={f.bot} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: bet ? 0 : 0.3 + i * 0.7, duration: 0.15 }} className="tt-card flex min-h-0 flex-col items-center" style={{ padding: ".7em .8em .8em" }} data-testid="tt-fighter">
            <div className="flex w-full items-start justify-between">
              <Num i={i} />
              {f.champ && (
                <span style={{ background: "var(--red)", color: "#fff", padding: ".2em .5em", borderRadius: ".25em", fontSize: ".95em" }}>чемпіон, пом'ятий</span>
              )}
            </div>
            <BotPic bot={f.bot} className="min-h-0 w-full flex-1" />
            <div className="w-full truncate text-center leading-tight" style={{ fontSize: "1.55em" }}>
              {TT_BOTS[f.bot].name}
            </div>
            <div className="tt-sub text-center" style={{ fontSize: "1.12em", minHeight: "2.6em" }}>
              {TT_BOTS[f.bot].text}
            </div>
            <div className="w-full" style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: ".2em .6em", alignItems: "center" }}>
              {BARS.map(([name, v]) => (
                <span key={name} className="contents">
                  <span className="tt-sub" style={{ fontSize: "1em" }}>
                    {name}
                  </span>
                  <span className="tt-bar">
                    <i style={{ width: `${Math.max(6, Math.min(100, v(f) * 100))}%` }} />
                  </span>
                </span>
              ))}
            </div>
            <div className="tt-odds w-full text-center leading-none tabular-nums" style={{ fontSize: "2.5em", padding: ".22em 0", marginTop: ".28em" }} data-testid="tt-odds">
              {f.odds ? ttOdds(f.odds) : "…"}
            </div>
          </motion.div>
        ))}
      </div>
      <div className="flex flex-wrap items-center" style={{ gap: ".5em .8em", minHeight: "2.6em" }}>
        {bet ? (
          g.seats.map((id) => {
            const p = byId.get(id);
            const ok = g.ready.includes(id);
            return (
              <span key={id} className="flex items-center" style={{ gap: ".35em", opacity: ok ? 1 : 0.6 }}>
                {p && <Avatar avatar={p.avatar} size={30 * u} offline={!p.connected} />}
                <span style={{ fontSize: "1em" }}>{p?.name}</span>
                {ok && <b style={{ color: "#8fd39a", fontSize: "1em" }}>здано</b>}
              </span>
            );
          })
        ) : (
          <span className="tt-sub" style={{ fontSize: "1.3em" }}>
            Що менші шанси, то дорожче платять. Друге місце повертає ставку.
          </span>
        )}
      </div>
    </motion.div>
  );
}

// ---------- Бій ----------

function Countdown({ g }: { g: TtPublic }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const prev = useRef(0);
  useEffect(() => {
    if (seconds !== prev.current && seconds > 0 && seconds <= 3) sfx.tickUrgent(seconds);
    prev.current = seconds;
  }, [seconds]);
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="tt-note text-center leading-tight" style={{ fontSize: "2.1em", padding: ".5em 1em" }}>
        {seconds > 3 ? "Каси зачинено" : seconds || "Бій!"}
      </div>
    </div>
  );
}

const bot = (g: TtPublic, i: number) => TT_BOTS[g.fighters[i]?.bot]?.name ?? "";
function noteText(n: TtNote, g: TtPublic): string {
  const who = bot(g, n.who);
  switch (n.kind) {
    case "out":
      return n.by >= 0 ? `${bot(g, n.by)} добиває. ${who} вибуває` : `${who} вибуває`;
    case "pit":
      return `${who} вивчає яму`;
    case "boom":
      return n.who >= 0 ? `Каністра! Найдужче дістається: ${who}` : "Каністра вибухає даремно";
    case "heal":
      return `${who} знаходить ключ. Звідки він тут?`;
    case "rage":
      return `${who} п'є енергетик`;
    case "bribe":
      return `${who} бере хабар і вже не поспішає`;
    case "dummy":
      return "Опудало загинуло смертю хоробрих";
    case "magnet":
      return "Хтось підкинув магніт!";
    case "toss":
      return `${bot(g, n.by)} підкидає. Летить ${who}`;
    case "press":
      return `Прес! ${who} тепер плаский`;
    case "last2":
      return "Залишилося двоє!";
  }
}

function Notes({ notes, g }: { notes: TtNote[]; g: TtPublic }) {
  const n = notes[notes.length - 1];
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!n) return;
    setShown(n.id);
    const t = setTimeout(() => setShown(0), 3200);
    return () => clearTimeout(t);
  }, [n?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="tt-note tt-sub absolute" style={{ right: "1em", top: ".7em", padding: ".3em .7em", fontSize: "1.1em" }} data-testid="tt-tossed">
        Підкинуто речей: {g.tossed}
      </div>
      {n && shown === n.id && (
        <div className="tt-note absolute leading-tight" style={{ left: "1em", top: ".6em", padding: ".35em .7em", fontSize: "1.2em", maxWidth: "62%" }}>
          {noteText(n, g)}
        </div>
      )}
    </>
  );
}

/** Рядок бійців під ареною: здоров'я, коефіцієнт і скільки на нього поставлено */
function Strip({ g, u }: { g: TtPublic; u: number }) {
  return (
    <div className="tt-strip absolute inset-x-0 bottom-0 grid grid-cols-4" style={{ height: (H - TT_VIEW.h) * u, gap: ".6em", padding: ".6em .8em" }}>
      {g.fighters.map((f, i) => (
        <div key={f.bot} className="tt-card flex min-w-0 items-center" style={{ padding: ".25em .6em .25em .4em", gap: ".4em", opacity: f.out && f.place !== 1 ? 0.72 : 1 }}>
          <BotPic bot={f.bot} out={f.out && f.place !== 1} className="h-full w-[27%] shrink-0" />
          <div className="flex min-w-0 flex-1 flex-col" style={{ gap: ".3em" }}>
            <div className="flex items-center" style={{ gap: ".35em" }}>
              <Num i={i} size={0.8} />
              <span className="truncate leading-tight" style={{ fontSize: "1.05em" }}>
                {TT_BOTS[f.bot].name}
              </span>
            </div>
            <div className="tt-bar">
              <i style={{ width: `${f.hp}%`, background: TT_NUM[i], transition: "width .3s" }} />
            </div>
            <div className="flex items-center justify-between leading-none" style={{ fontSize: "1.1em" }}>
              <span className="tabular-nums">{ttOdds(f.odds)}</span>
              <span className="tt-ticket whitespace-nowrap tabular-nums" style={{ padding: ".18em .75em", fontSize: ".9em" }}>
                {(f.tickets ?? 0) * TT.price}
              </span>
            </div>
          </div>
          {f.out && f.place !== 1 && (
            <span className="tt-stamp" style={{ fontSize: "1.3em" }}>
              вибув
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function RoundEnd({ g, byId, u }: { g: TtPublic; byId: Names; u: number }) {
  const rows = g.result;
  const w = g.fighters.findIndex((f) => f.place === 1);
  if (!rows || w < 0) return null;
  const two = rows.length > 4;
  const winner = g.fighters[w];
  return (
    <div className="tt-dark absolute inset-0 grid place-items-center">
      <motion.div {...phaseIn} className="tt-card" style={{ padding: "1em 1.3em", width: two ? "94%" : "68%" }} data-testid="tt-round-end">
        <div className="flex items-center" style={{ gap: "1em" }}>
          <BotPic bot={winner.bot} className="h-[5.6em] w-[6.4em] shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="leading-tight" style={{ fontSize: "2.1em" }}>
              {TT_BOTS[winner.bot].name} перемагає!
            </div>
            <div className="tt-sub" style={{ fontSize: "1.25em" }}>
              Каса платить {ttOdds(winner.odds)}
              {g.multiplier > 1 ? ", і все це подвійне" : ""}. {winner.odds >= 5 ? "Ніхто не вірив. Майже ніхто." : winner.odds < 2 ? "Нудно, зате чесно. Мабуть." : "Підозріло, але доказів немає."}
            </div>
          </div>
        </div>
        <div className={`grid ${two ? "grid-cols-2" : ""}`} style={{ gap: ".35em 1.6em", marginTop: ".7em" }}>
          {rows.map((r) => {
            const p = byId.get(r.id);
            return (
              <div key={r.id} className="flex min-w-0 items-center" style={{ gap: ".5em", borderTop: ".1em dashed #1f1b1866", paddingTop: ".35em" }}>
                {p && <Avatar avatar={p.avatar} size={30 * u} />}
                <span className="min-w-0 flex-1 truncate" style={{ fontSize: "1.1em" }}>
                  {p?.name}
                </span>
                <span className="flex shrink-0" style={{ gap: ".15em" }}>
                  {r.bets.flatMap((n, i) => Array.from({ length: n }, (_, k) => <Num key={`${i}${k}`} i={i} size={0.72} />))}
                </span>
                <span className="flex shrink-0 items-center" style={{ gap: ".05em", width: g.mode === "rigged" ? "9.6em" : "5em" }}>
                  {r.threw.map((k, i) => (
                    <ItemPic key={i} kind={k} className="h-[1.6em] w-[1.55em]" />
                  ))}
                </span>
                <span className="shrink-0 text-right tabular-nums" style={{ fontSize: "1.25em", width: "3.6em", color: r.points ? "var(--red)" : "#1f1b1880" }}>
                  {r.points ? `+${r.points}` : "0"}
                </span>
              </div>
            );
          })}
        </div>
        <div className="tt-sub text-center" style={{ fontSize: "1.05em", marginTop: ".6em" }}>
          Кружечки — квитки, поруч — хто що підкинув. Тепер можна сваритися.
        </div>
      </motion.div>
    </div>
  );
}

// ---------- Вступ ----------

const MODE_NOTE: Record<TtMode, string> = {
  evening: "Чотири бої. У фіналі сходяться чемпіони вечора, і виграш подвійний.",
  quick: "Два бої. Другий за подвійний виграш.",
  rigged: "Три бої, і за пазухою в кожного вдвічі більше речей.",
};
function Intro({ g }: { g: TtPublic }) {
  const steps = ["Роботи б'ються самі. Кермувати не можна, вмовляти марно", "Поставте на них три квитки. Що слабший боєць, то дорожче платять", "Під час бою потай підкидайте на арену речі зі свого телефона", "Хто що підкинув, стане відомо аж після бою"];
  return (
    <motion.div {...phaseIn} className="absolute inset-0 flex items-center" style={{ padding: "1.5em 2.2em", gap: "2em" }} data-testid="tt-intro">
      <div className="flex min-w-0 flex-1 flex-col" style={{ gap: "1.1em" }}>
        <div className="leading-none" style={{ fontSize: "4em" }}>
          Тоталізатор
        </div>
        <div className="tt-sub" style={{ fontSize: "1.5em" }}>
          {MODE_NOTE[g.mode]}
        </div>
        <ol className="flex flex-col" style={{ gap: ".7em" }}>
          {steps.map((s, i) => (
            <li key={s} className="tt-sub flex items-center" style={{ fontSize: "1.45em", gap: ".7em" }}>
              <span className="tt-ticket shrink-0 text-center" style={{ width: "2.4em", padding: ".15em 0" }}>
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
      </div>
      <div className="grid shrink-0 grid-cols-2" style={{ width: "36%", gap: ".8em" }}>
        {g.fighters.map((f, i) => (
          <div key={f.bot} className="tt-card" style={{ padding: ".5em", transform: `rotate(${[-2, 1.5, 1, -1.5][i]}deg)` }}>
            <BotPic bot={f.bot} className="w-full" />
          </div>
        ))}
      </div>
    </motion.div>
  );
}

function useSounds(g: TtPublic | null) {
  const prev = useRef("");
  const key = g ? `${g.phase}-${g.round}` : "";
  const done = g?.ready.length ?? 0;
  const before = useRef(0);
  useEffect(() => {
    if (g?.phase === "bet" && done > before.current) sfx.stamp();
    before.current = done;
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!g || key === prev.current) return;
    prev.current = key;
    if (g.phase === "roundIntro") sfx.drumroll(1.2);
    if (g.phase === "fight") sfx.gong();
    if (g.phase === "roundEnd") {
      sfx.fanfare();
      sfx.applause();
      burst({ x: 0.5, y: 0.45, power: 0.9 });
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
