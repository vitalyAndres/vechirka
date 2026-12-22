import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AVATARS, ICE_COLORS, ICE_FLAG, ICE_POINTS, ICE_POWERS, ICE_TWISTS, type IcePublic } from "@vechirka/shared";
import { motion } from "framer-motion";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { iceLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { IceArena, IceDoll } from "./Arena";

/** Нижній відступ сторінки під грою, px */
const BELOW = 34;

/** Гравці й боти разом — щоб за id знайти будь-чиє ім'я */
export function withIceBots(players: PlayerView[], g: IcePublic | null): Map<string, PlayerView> {
  const map = new Map(players.map((p) => [p.id, p]));
  for (const b of g?.bots ?? []) map.set(b.id, { id: b.id, name: b.name, avatar: -1, isVip: false, connected: true, score: 0, joinedAt: 0 });
  return map;
}
export const iceHead = (g: IcePublic, byId: Map<string, PlayerView>, id: string) => g.bots.find((b) => b.id === id)?.emoji ?? AVATARS[byId.get(id)?.avatar ?? 0]?.emoji ?? "🙂";

export function IceHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<IcePublic>(state);
  const byId = withIceBots(players, g);
  useNarration(g ? iceLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;

  const figures = g.order.map((id, i) => ({ name: byId.get(id)?.name ?? "", color: ICE_COLORS[i % ICE_COLORS.length], head: iceHead(g, byId, id) }));
  const ready = g.phase === "round" && !g.live;
  return (
    <FitColumn>
      <div className="sticker relative min-h-0 flex-1 overflow-hidden !rounded-2xl">
        <IceArena room={room} plates={g.plates} figures={figures} twist={g.twist} winner={g.result ? g.order.indexOf(g.result.winner) : null} dim={g.phase === "intro" || ready} />
        <Hud g={g} />
        {g.phase === "intro" && (
          <Over>
            <Intro />
          </Over>
        )}
        {ready && (
          <Over>
            <Countdown g={g} />
          </Over>
        )}
        {g.phase === "round" && g.live && <GraceNote key={`${g.round}-${g.grace}`} grace={g.grace} round={g.round} />}
        {g.phase === "roundEnd" && g.result && <Result g={g} byId={byId} />}
      </div>
      <Roster g={g} byId={byId} />
    </FitColumn>
  );
}

/** Колонка рівно на висоту екрана: гра не прокручується */
function FitColumn({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number>();
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setH(Math.max(420, window.innerHeight - el.getBoundingClientRect().top - window.scrollY - BELOW));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return (
    <div ref={ref} className="flex w-full flex-col gap-3" style={{ height: h }}>
      {children}
    </div>
  );
}

function Over({ children }: { children: ReactNode }) {
  return (
    <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-4">
      {children}
    </motion.div>
  );
}

/** Раунд, умова й годинник — просто на березі: поле займає всю сцену */
function Hud({ g }: { g: IcePublic }) {
  if (g.phase === "intro") return null;
  const twist = g.twist && ICE_TWISTS[g.twist];
  return (
    <div className="pointer-events-none absolute inset-x-4 top-3 flex items-start gap-2">
      <Chip>
        Раунд {g.round}/{g.rounds}
      </Chip>
      {twist && (
        <Chip className="bg-grape text-cream">
          {twist.emoji} {twist.title}
        </Chip>
      )}
      {g.round >= g.rounds && <Chip className="bg-sun text-ink">Бали ×{ICE_POINTS.finalMult}</Chip>}
      <div className="ml-auto">{g.phase === "round" && g.live && <Timer timer={g.timer} serverNow={g.serverNow} size={64} sound />}</div>
    </div>
  );
}

const DEMO = { color: ICE_COLORS[0], head: "🦊" };
const FOE = { color: ICE_COLORS[1], head: "🐻" };

function Intro() {
  const steps = [
    {
      title: "Розженись",
      text: "Джойстик ковзає по кризі. Тримай кнопку — набираєш розгін, відпусти — летиш і товчешся.",
      art: <IceDoll {...DEMO} charge={1} a={0.3} size={132} />,
    },
    {
      title: "Обскуби",
      text: "Від доброго удару з кожуха відлітає ґудзик. Без ґудзиків відлітає вже весь власник.",
      art: (
        <>
          <IceDoll {...DEMO} flags={ICE_FLAG.ram} a={0.2} size={132} className="-mr-9" />
          <IceDoll {...FOE} buttons={1} a={2.6} size={132} />
        </>
      ),
    },
    {
      title: "Не плач у воді",
      text: "Спершу з води витягують. Потім тільки сніжки: збий когось — і лізь на його місце.",
      art: <IceDoll {...FOE} flags={ICE_FLAG.swim} size={132} />,
    },
  ];
  return (
    <div className="card flex max-w-5xl flex-col gap-4 p-6">
      <div className="grid grid-cols-3 gap-5">
        {steps.map((s) => (
          <div key={s.title} className="flex flex-col items-center text-center">
            <div className="flex h-33 items-end justify-center">{s.art}</div>
            <h3 className="font-display mt-2 text-2xl font-black text-sun">{s.title}</h3>
            <p className="mt-1 text-lg leading-snug font-bold text-balance">{s.text}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 border-t-2 border-dashed border-cream/25 pt-3 text-base font-bold text-cream/80">
        <span>Крига ламається від країв. Бонуси:</span>
        {Object.values(ICE_POWERS).map((p) => (
          <span key={p.title} className="whitespace-nowrap">
            {p.emoji} {p.title.toLowerCase()}
          </span>
        ))}
      </div>
    </div>
  );
}

function useSecondsTo(g: IcePublic, at: number | null) {
  const [, tick] = useState(0);
  const offset = useRef(0);
  useEffect(() => {
    offset.current = g.serverNow - Date.now();
  }, [g.serverNow]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  return at === null ? 0 : Math.ceil((at - (Date.now() + offset.current)) / 1000);
}

function Countdown({ g }: { g: IcePublic }) {
  const s = useSecondsTo(g, g.timer ? g.timer.endsAt - g.timer.duration : null);
  const prev = useRef(s);
  useEffect(() => {
    if (s !== prev.current && s > 0 && s <= 3) sfx.tickUrgent();
    prev.current = s;
  }, [s]);
  const twist = g.twist && ICE_TWISTS[g.twist];
  return (
    <div className="flex flex-col items-center gap-5">
      {twist ? (
        <div className="sticker flex items-center gap-5 bg-cream px-7 py-4 text-ink" data-testid="ice-twist">
          <span className="text-7xl">{twist.emoji}</span>
          <span>
            <span className="font-display block text-4xl font-black">{twist.title}</span>
            <span className="block max-w-[34ch] text-2xl leading-tight font-bold">{twist.text}</span>
          </span>
        </div>
      ) : (
        <div className="sticker bg-cream px-6 py-3 text-2xl font-black text-ink">Знайди свій кожух за кольором і шапкою</div>
      )}
      <motion.div key={s} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.18 }} className="font-display text-outline text-9xl leading-none font-black text-white">
        {s > 0 ? s : "Гуп!"}
      </motion.div>
    </div>
  );
}

/** Коротка підказка вгорі: чи витягують іще з води. Сама щезає */
function GraceNote({ grace, round }: { grace: boolean; round: number }) {
  if (grace && round > 2) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: [0, 1, 1, 0], y: 0 }}
      transition={{ duration: 3.4, times: [0, 0.06, 0.88, 1] }}
      className={`sticker-sm pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 px-5 py-2 text-xl font-black whitespace-nowrap ${grace ? "bg-cream text-ink" : "bg-buoy text-white"}`}
    >
      {grace ? "Поки крига міцна, з води витягують" : "Усе, більше не витягуємо!"}
    </motion.div>
  );
}

function Result({ g, byId }: { g: IcePublic; byId: Map<string, PlayerView> }) {
  const r = g.result!;
  const w = r.winner;
  const bot = w.startsWith("bot:");
  const rows = g.order.filter((id) => !id.startsWith("bot:")).sort((a, b) => (r.gained[b] ?? 0) - (r.gained[a] ?? 0));
  return (
    <motion.div {...phaseIn} className="absolute inset-x-0 bottom-0 flex justify-center p-4">
      <div className="card flex max-w-full items-center gap-5 px-6 py-4" data-testid="ice-result">
        <IceDoll color={ICE_COLORS[g.order.indexOf(w)]} head={iceHead(g, byId, w)} size={118} className="-my-2" />
        <div className="min-w-0">
          <div className="text-xl font-bold text-cream/75">{bot ? "Соромно, але льодина дістається боту:" : "Останній кожух на льодині:"}</div>
          <div className="font-display truncate text-4xl leading-tight font-black text-sun">{byId.get(w)?.name}</div>
        </div>
        <div className={`grid gap-x-5 gap-y-1 border-l-2 border-dashed border-cream/25 pl-5 ${rows.length > 4 ? "grid-cols-2" : ""}`}>
          {rows.map((id) => (
            <div key={id} className="flex items-center gap-2 text-lg font-bold">
              <span className="h-4 w-4 shrink-0 rounded-full border-2 border-ink" style={{ background: ICE_COLORS[g.order.indexOf(id)] }} />
              <span className="max-w-36 min-w-20 flex-1 truncate">{byId.get(id)?.name}</span>
              <span className="font-display font-black text-sun tabular-nums">+{r.gained[id] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

/** Рядок учасників: хто на льоду, хто купається, у кого скільки виграних раундів */
function Roster({ g, byId }: { g: IcePublic; byId: Map<string, PlayerView> }) {
  const dry = new Set(g.dry);
  return (
    <div className="flex h-12 shrink-0 gap-2">
      {g.order.map((id, i) => {
        const wet = g.phase === "round" && !dry.has(id);
        const p = byId.get(id);
        return (
          <div key={id} className={`sticker-sm flex min-w-0 flex-1 items-center gap-1.5 bg-night-2 px-2 transition-opacity ${wet ? "opacity-55" : ""}`} style={{ borderBottom: `7px solid ${ICE_COLORS[i]}` }}>
            <span className="text-2xl leading-none">{iceHead(g, byId, id)}</span>
            <span className={`min-w-0 flex-1 truncate font-black ${g.order.length > 6 ? "text-sm" : "text-base"}`}>{p?.name}</span>
            {wet && g.order.length <= 6 && <span className="text-lg leading-none">💦</span>}
            {!!g.wins[id] && <span className="font-display shrink-0 text-base font-black text-sun">👑{g.wins[id]}</span>}
          </div>
        );
      })}
    </div>
  );
}

function useHostSounds(g: IcePublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}-${g.live}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "round") (g.live ? sfx.horn : sfx.gong)();
    if (g.phase === "roundEnd" && g.result) {
      if (g.result.winner.startsWith("bot:")) return sfx.boing();
      sfx.fanfare();
      burst({ x: 0.5, y: 0.3, power: 1 });
      if (g.round >= g.rounds) setTimeout(() => celebrate(1500), 500);
    }
  }, [g]);
}
