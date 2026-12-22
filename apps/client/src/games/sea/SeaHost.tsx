import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { SEA_BOUNTY_FROM, SEA_CARDS, SEA_EVENTS, SEA_MODES, SEA_POINTS, type SeaMode, type SeaPublic, type SeaShotResult, type SeaShotView } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { seaLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { Chest, Flame, Hull, Merchant, MiniShip, U } from "./art";
import { SeaMap, cellName, seaColor } from "./SeaMap";
import { Volley, firstShots, useLanded } from "./Volley";

type ById = Map<string, PlayerView>;

export const RESULT_TEXT: Record<SeaShotResult, string> = {
  miss: "мимо",
  hit: "влучання!",
  sunk: "потоплено!",
  mine: "міна!",
  treasure: "скарб!",
  shield: "щит відбив",
  own: "свій корабель 🤦",
  repeat: "уже стріляли",
  merchant: "у купця!",
};
export const RESULT_EMOJI: Record<SeaShotResult, string> = { miss: "💦", hit: "🔥", sunk: "☠️", mine: "💥", treasure: "🎁", shield: "🛡️", own: "🤦", repeat: "🔁", merchant: "⛵" };

/** Сторона мапи: уся висота під шапкою, але не ширше, ніж лишає список флотів */
function useMapSide() {
  const ref = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState(480);
  useLayoutEffect(() => {
    const measure = () => {
      const top = (ref.current?.getBoundingClientRect().top ?? 100) + window.scrollY;
      setSide(Math.floor(Math.max(380, Math.min(window.innerHeight - top - 24, window.innerWidth * 0.62))));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return { ref, side };
}

export function SeaHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<SeaPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  const step = useLanded(g);
  useNarration(g ? seaLine(g, byId) : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "intro") return <Intro g={g} />;
  return <Battle g={g} players={players} byId={byId} step={step} />;
}

function Battle({ g, players, byId, step }: { g: SeaPublic; players: PlayerView[]; byId: ById; step: number }) {
  const { ref, side } = useMapSide();
  return (
    <div ref={ref} className="flex min-h-0 flex-1 justify-center gap-7">
      <div className="relative shrink-0" style={{ width: side, height: side }}>
        <Sea g={g} step={step} />
        {g.phase === "event" && g.event && <EventBanner g={g} byId={byId} />}
        {g.phase === "place" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-6">
            <div className="rounded-2xl bg-[#07141f]/85 px-10 py-6 text-center text-white">
              <p className="font-display text-5xl font-black text-[#ffc53d]">Ховайте кораблі!</p>
              <p className="mt-2 text-2xl font-bold">Торкніться корабля на телефоні, а тоді — моря</p>
            </div>
            <ModeVotes g={g} byId={byId} />
          </div>
        )}
      </div>
      <div className="flex min-w-0 max-w-[620px] flex-1 flex-col gap-2" style={{ height: side }}>
        <div className="flex h-[62px] shrink-0 items-center gap-2">
          {g.phase === "place" ? <Chip>Розстановка</Chip> : <Chip>{g.totalRounds ? `Раунд ${g.round}/${g.totalRounds}` : `Раунд ${g.round} · до талого`}</Chip>}
          {g.event && g.phase !== "event" && (
            <Chip className="bg-grape text-white">
              {SEA_EVENTS[g.event].emoji} {SEA_EVENTS[g.event].title}
            </Chip>
          )}
          {g.multiplier > 1 && <Chip className="bg-sun text-[#1d120a]">×{g.multiplier}</Chip>}
          <div className="ml-auto">{(g.phase === "aim" || g.phase === "place") && <Timer timer={g.timer} serverNow={g.serverNow} size={58} sound />}</div>
        </div>
        <Fleets g={g} players={players} byId={byId} step={step} />
        <p className={`mt-3 leading-tight font-bold ${players.length > 6 ? "text-base" : "text-xl"}`}>
          <Hint g={g} byId={byId} />
        </p>
      </div>
    </div>
  );
}

/** Один рядок під флотами: що зараз найцікавіше */
function Hint({ g, byId }: { g: SeaPublic; byId: ById }) {
  if (g.phase === "place") return <>Кораблі всіх флотів — в одному морі. Де чужі, не знає ніхто.</>;
  if (g.phase !== "aim") return null;
  if (g.supply) return <>📦 Підвезли фішечки: у кожного на одну більше.</>;
  if (g.flare) return <>🎇 Темні квадрати в світлі — чиїсь палуби. Після маневру їх там уже не буде!</>;
  if (g.merchant) return <>⛵ Купець допливе на 1–3 клітинки вперед. Влучання — {SEA_POINTS.merchant * g.multiplier}, а потопите — усім влучним по фішечці.</>;
  if (g.bounty) return <>👑 Нагорода за флот: {byId.get(g.bounty)?.name}. Кожне влучання — ще +{SEA_POINTS.bounty}.</>;
  return <>Число у воді — стільки палуб ховається в сусідніх клітинках.</>;
}

function useSounds(g: SeaPublic | null) {
  const key = g ? `${g.phase}-${g.round}` : "";
  useEffect(() => {
    if (!g) return;
    once(`sea-${key}`, () => {
      if (g.phase === "event") (g.event === "kraken" ? sfx.growl : g.event === "flare" ? sfx.fanfare : sfx.gong)();
      if (g.phase === "aim") sfx.whoosh();
      if (g.phase === "resolve") sfx.cannon();
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Голосування за режим під час розстановки */
function ModeVotes({ g, byId }: { g: SeaPublic; byId: ById }) {
  return (
    <div className="flex gap-4">
      {(Object.keys(SEA_MODES) as SeaMode[]).map((m) => {
        const who = Object.entries(g.votes).filter(([, v]) => v === m);
        return (
          <div key={m} className="card min-w-56 bg-night-2 p-4 text-center">
            <div className="font-display text-2xl font-black">
              {SEA_MODES[m].emoji} {SEA_MODES[m].title}
            </div>
            <div className="mt-2 flex min-h-10 flex-wrap justify-center gap-1">
              {who.map(([id]) => {
                const p = byId.get(id);
                return p ? <Avatar key={id} avatar={p.avatar} size={38} /> : null;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Pic({ children, w = 40, h = 40 }: { children: ReactNode; w?: number; h?: number }) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-16 w-24 shrink-0 rounded-lg" style={{ background: "linear-gradient(var(--sea-shallow), var(--sea-deep))", padding: 6 }} aria-hidden>
      {children}
    </svg>
  );
}

function Intro({ g }: { g: SeaPublic }) {
  useEffect(() => once(`sea-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rows: [ReactNode, string, string][] = [
    [<Hull key="i" len={3} color="#ff4d4f" />, "Одне море на всіх.", `Сховайте свій флот і щораунду стріляйте всі разом. Влучання — ${SEA_POINTS.hit}, потоплення — ще по ${SEA_POINTS.sinkPerDeck} за палубу на всіх, хто влучив.`],
    [
      <g key="i">
        <circle cx={60} cy={20} r={17} fill="#07141f" opacity={0.7} />
        <text x={60} y={21} textAnchor="middle" dominantBaseline="central" fontSize={26} fontWeight={900} fill="#ffb547">
          3
        </text>
      </g>,
      "Промах теж корисний.",
      "Число у воді показує, скільки палуб ховається в сусідніх клітинках.",
    ],
    [<Chest key="i" x={60} y={21} />, "Скарби, міни й падлянки.", "У скринях — бомби, торпеди, радар, чорнило, абордаж. Поруч дрейфують міни."],
    [<Merchant key="i" len={3} dir={1} hits={[]} />, "Купець.", "Пливе через море в усіх на очах, але на скільки клітинок — невідомо. Потопіть його й поділіть здобич."],
    [<Flame key="i" x={60} y={22} s={1.300} />, "Гине флот — не гра.", `Без кораблів ви привид: два постріли замість одного. А з ${SEA_BOUNTY_FROM}-го раунду за голову лідера — нагорода.`],
  ];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6">
      <h1 className="font-display text-outline text-center text-6xl font-black text-sky">Морський бій</h1>
      <div className="flex w-full max-w-5xl flex-col gap-4">
        {rows.map(([pic, title, text], i) => (
          <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 + i * 0.5 }} className="flex items-center gap-5">
            <Pic w={3 * U}>{pic}</Pic>
            <p className="text-2xl leading-snug font-bold">
              <b className="font-display text-sun">{title}</b> {text}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/** Море: поки снаряд не впав, його клітинка мовчить, а старі числа не міняються */
function Sea({ g, step }: { g: SeaPublic; step: number }) {
  const resolving = g.phase === "resolve";
  const before = useRef(g);
  if (!resolving) before.current = g;
  const old = before.current;
  const all = step >= g.shots.length;
  let cells = g.cells;
  let near = g.near;
  let merchant = g.merchant;
  if (resolving && !all) {
    const first = firstShots(g);
    cells = g.cells.map((v, c) => ((first.get(c) ?? -1) >= step ? old.cells[c] : v));
    // Корабель іде на дно лише з останнім влучанням: доти його старі пробоїни просто горять
    for (const s of g.sunk) if (s.cells.some((c) => cells[c] !== "s")) for (const c of s.cells) if (cells[c] === "s") cells[c] = "h";
    near = { ...g.near, ...old.near };
    if (merchant) {
      const early = new Set(g.shots.slice(step).flatMap((s) => s.cells.filter((_, k) => s.results[k] === "merchant").map((c) => g.merchant!.cells.indexOf(c))));
      merchant = { ...merchant, sunk: false, hits: merchant.hits.filter((h) => old.merchant?.hits.includes(h) || !early.has(h)) };
    }
  }
  const last = resolving ? g.shots[step - 1] : undefined;
  const quake = last?.results.some((r) => r === "sunk" || r === "mine");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!quake || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    box.current?.animate([{ transform: "none" }, { transform: "translate(-7px,4px)" }, { transform: "translate(6px,-4px)" }, { transform: "translate(-3px,2px)" }, { transform: "none" }], 420);
  }, [step, quake]);
  const marks = new Map<number, string>();
  if (g.event === "kraken") for (const c of g.kraken) marks.set(c, "🐙");
  return (
    <div ref={box}>
      <SeaMap size={g.size} cells={cells} owners={g.owners} colors={g.colors} near={near} sunk={g.sunk} marks={marks} merchant={merchant} lane={g.phase === "aim"} flare={g.flare} labels>
        {resolving && <Volley key={g.round} g={g} step={step} />}
      </SeaMap>
    </div>
  );
}

function EventBanner({ g, byId }: { g: SeaPublic; byId: ById }) {
  const e = SEA_EVENTS[g.event!];
  const victim = g.kraken.length ? byId.get(g.owners[g.kraken[0]])?.name : null;
  // Смуга лягає там, де не затуляє подію: ракету чи кракена у верхній половині — знизу, і навпаки
  const spot = g.flare?.area[0] ?? g.kraken[0];
  const low = spot === undefined || Math.floor(spot / g.size) < g.size / 2;
  return (
    <motion.div {...phaseIn} className={`absolute inset-x-[4%] flex items-center gap-6 rounded-2xl bg-[#07141f]/90 px-7 py-5 text-white ${low ? "bottom-[7%]" : "top-[9%]"}`}>
      <span className="text-7xl">{e.emoji}</span>
      <span>
        <span className="font-display block text-4xl font-black text-[#ffc53d]">{e.title}!</span>
        <span className="mt-1 block text-2xl leading-snug font-bold">{g.event === "kraken" && victim ? `Кракен схопив корабель: ${victim}` : e.text}</span>
      </span>
    </motion.div>
  );
}

function Fleets({ g, players, byId, step }: { g: SeaPublic; players: PlayerView[]; byId: ById; step: number }) {
  // Порядок рядків не стрибає посеред залпу: рахунок уже новий, а місця міняються між раундами
  const order = useRef<string[]>([]);
  if (g.phase !== "resolve" || !order.current.length) order.current = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt).map((p) => p.id);
  const resolving = g.phase === "resolve";
  const tight = players.length > 6;
  // Невелика компанія — місця вдосталь: рядки більші
  const roomy = players.length <= 4;
  return (
    <div className={`flex flex-col ${tight ? "gap-1" : roomy ? "gap-3" : "gap-1.5"}`}>
      {[...players]
        .sort((a, b) => order.current.indexOf(a.id) - order.current.indexOf(b.id))
        .map((p) => {
          const f = g.fleets[p.id];
          const color = seaColor(g.colors, p.id);
          const i = g.shots.findIndex((s) => s.by === p.id);
          const shot = resolving && i >= 0 ? g.shots[i] : null;
          const landed = i < step;
          const ghost = !!f && f.alive === 0;
          const pending = shot && !landed ? shot.points : 0;
          return (
            <motion.div layout="position" key={p.id} className={`sticker-sm flex items-center gap-3 bg-night-2 pr-3 pl-2 ${tight ? "py-0.5" : roomy ? "py-3" : "py-1.5"}`} style={{ borderLeft: `9px solid ${color}` }}>
              <Avatar avatar={p.avatar} size={tight ? 34 : roomy ? 60 : 46} offline={!p.connected} dimmed={ghost} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 leading-tight">
                  <span className={`font-display truncate font-black ${roomy ? "text-2xl" : "text-lg"}`}>{p.name}</span>
                  <span className="flex shrink-0 gap-1 text-base">
                    {ghost && <span title="Привид: два постріли">👻×2</span>}
                    {g.bounty === p.id && <span>👑</span>}
                    {f?.shield && <span>🛡️</span>}
                    {f && f.cards > 0 && <span className="font-black opacity-80">🃏{f.cards}</span>}
                    {g.inked.includes(p.id) && <span>🦑</span>}
                    {g.whirled.includes(p.id) && <span>🌀</span>}
                  </span>
                </div>
                {shot ? (
                  <div className={`truncate font-bold ${roomy ? "h-7 text-xl leading-7" : "h-[20px] text-[15px] leading-[20px]"}`}>{landed ? shotLine(shot, g, byId) : <span className="opacity-60">{shot.move ? "маневр…" : shot.card ? `${SEA_CARDS[shot.card].emoji} ${SEA_CARDS[shot.card].title}…` : "снаряд летить…"}</span>}</div>
                ) : (
                  <div className={`flex items-center gap-1.5 ${roomy ? "h-7" : "h-[20px]"}`}>{f?.ships.map((s, k) => <MiniShip key={k} len={s.len} hits={s.hits} color={color} big={roomy} />)}</div>
                )}
              </div>
              {shot && landed && shot.points !== 0 && <span className={`font-display shrink-0 font-black ${roomy ? "text-2xl" : "text-lg"} ${shot.points > 0 ? "text-mint" : "text-buoy"}`}>{shot.points > 0 ? `+${shot.points}` : `−${-shot.points}`}</span>}
              <span className={`font-display shrink-0 font-black tabular-nums ${roomy ? "text-3xl" : "text-xl"}`}>{(p.score - pending).toLocaleString("uk")}</span>
              {(g.phase === "aim" || g.phase === "place") && <span className={`h-4 w-4 shrink-0 rounded-full border-2 border-ink ${g.done.includes(p.id) ? "bg-mint" : "bg-night-3"}`} />}
            </motion.div>
          );
        })}
    </div>
  );
}

function shotLine(s: SeaShotView, g: SeaPublic, byId: ById) {
  if (s.move) return "⛵ корабель кудись відплив";
  if (s.card === "radar") return `📡 радар біля ${cellName(g.size, s.aimed[4] ?? s.aimed[0])}`;
  // Найцікавіше — вперед, порожні клітинки згортаємо в число
  const hits = s.cells.map((c, i) => ({ c, r: s.results[i] })).filter((x) => x.r !== "miss" && x.r !== "repeat");
  const parts = hits.length ? hits.map((x) => `${cellName(g.size, x.c)} ${RESULT_EMOJI[x.r]}`).join("  ") : s.cells.length === 1 ? `${cellName(g.size, s.cells[0])} — ${RESULT_TEXT[s.results[0]]}` : "усе повз";
  const nasty = s.target ? ` · ${SEA_CARDS[s.card!].emoji} ${byId.get(s.target)?.name}${s.card === "hook" ? (s.stolen ? ` −${SEA_CARDS[s.stolen].emoji}` : " порожньо") : ""}` : "";
  return `${s.card && !s.target ? `${SEA_CARDS[s.card].emoji} ` : ""}${parts}${nasty}${s.found ? ` · знахідка ${SEA_CARDS[s.found].emoji}` : ""}${s.streak ? ` · серія ×${s.streak}` : ""}`;
}
