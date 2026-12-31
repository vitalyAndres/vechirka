import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SLOB_SUITS, slobName, slobWord, type SlobCard, type SlobPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { burst } from "../../lib/confetti";
import { sfx } from "../../lib/sfx";
import { phaseIn } from "../../lib/phase";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import { slobLine } from "../narration";
import type { HostGameProps } from "../types";
import { CardBack, CardFace, Suit } from "./Card";
import "./slob.css";

type Pt = { x: number; y: number };
/** Де сидять за столом (частки екрана), за годинниковою стрілкою */
const SPOTS: Record<number, [number, number][]> = {
  2: [[0.5, 0.79], [0.5, 0.18]],
  3: [[0.5, 0.79], [0.2, 0.2], [0.8, 0.2]],
  4: [[0.17, 0.78], [0.17, 0.18], [0.83, 0.18], [0.83, 0.78]],
  5: [[0.29, 0.79], [0.15, 0.18], [0.5, 0.18], [0.85, 0.18], [0.71, 0.79]],
  6: [[0.15, 0.79], [0.15, 0.18], [0.5, 0.18], [0.85, 0.18], [0.85, 0.79], [0.5, 0.79]],
};
/** Що менше людей, то більші карти на місцях */
const ZOOM: Record<number, number> = { 2: 1.22, 3: 1.22, 4: 1.2, 5: 1.05, 6: 1.05 };
/** Сталий нахил карти: стіл живий, але карти не тремтять */
const lean = (c: number) => ((c * 37) % 11) - 5;

export function SlobHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<SlobPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? slobLine(g, byId) : null);
  useSounds(g);
  useStage(g && g.phase !== "final" ? "slob" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return <Table g={g} byId={byId} />;
}

function Table({ g, byId }: { g: SlobPublic; byId: Map<string, PlayerView> }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    setSize({ w: el.clientWidth, h: el.clientHeight });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const u = Math.min(size.w / 1180, size.h / 520);
  return (
    <div className="sl tv-stage" data-testid="slob" data-phase={g.phase} style={{ fontSize: 16 * u }}>
      <div className="tv-stage-box">
        <Cloth />
      </div>
      {/* Клейонка — на весь екран, а карти й місця тримаються нижче панелі */}
      <div ref={box} className="tv-stage-top">
        {u > 0 && g.phase !== "intro" && <Board g={g} byId={byId} u={u} w={size.w} h={size.h} />}
        {g.phase === "intro" && <Intro g={g} />}
      </div>
      {g.phase === "loser" && <Loser g={g} byId={byId} />}
    </div>
  );
}

function Board({ g, byId, u, w, h }: { g: SlobPublic; byId: Map<string, PlayerView>; u: number; w: number; h: number }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  const n = g.seats.length;
  const spots: Pt[] = SPOTS[n].map(([x, y]) => ({ x: x * w, y: y * h - 10 * u }));
  const at = (id: string | null) => spots[Math.max(0, g.seats.findIndex((s) => s.id === id))];
  /** Масштаб місця за столом */
  const k = u * ZOOM[n];
  const mid = { x: w / 2, y: h * 0.5 };
  const stock = { x: w / 2 - 225 * u, y: mid.y };
  /** Козир у другому етапі лежить далі: стопка на столі росте до шести карт */
  const trumpAt = w / 2 - 440 * u;
  const heap = { x: w / 2 + 470 * u, y: mid.y };
  const first = g.phase === "intro" || g.phase === "deal" || g.phase === "draw";
  const name = (id: string | null) => byId.get(id ?? "")?.name ?? "?";

  // Чия стопка тримає карту — туди вона й сховається, коли всі заберуть стопки в руки
  const home = useRef(new Map<SlobCard, string>());
  for (const s of g.seats) for (const c of s.stack) home.current.set(c, s.id);

  type Item = { card: SlobCard; to: Pt; rot: number; scale: number; z: number; from: Pt; delay: number };
  const items: Item[] = [];
  g.seats.forEach((s, i) => {
    const shown = s.stack.slice(-6);
    shown.forEach((card, j) =>
      items.push({ card, to: { x: spots[i].x + (14 + j * 21) * k, y: spots[i].y }, rot: lean(card) * 0.4, scale: ZOOM[n], z: j + 1, from: stock, delay: g.phase === "deal" ? 1.5 + i * 0.25 : 0 }),
    );
  });
  if (g.drawn !== null) items.push({ card: g.drawn, to: mid, rot: 0, scale: 1.42, z: 60, from: stock, delay: 0 });
  g.pile.forEach((p, j) => items.push({ card: p.card, to: { x: mid.x + (j - (g.pile.length - 1)) * 58 * u, y: mid.y }, rot: lean(p.card), scale: 1.42, z: 20 + j, from: at(p.by), delay: 0 }));

  const out = (card: SlobCard) => {
    const e = g.event;
    const to = g.swept || (g.phase === "play" && e?.kind !== "take") ? heap : e?.kind === "take" && e.card === card ? at(e.by) : at(home.current.get(card) ?? null);
    return { x: to.x - 32 * u, y: to.y - 45 * u, scale: 0.7, opacity: 0, rotate: 0, transition: { duration: 0.45, ease: "easeIn" as const, opacity: { delay: 0.3, duration: 0.15 } } };
  };
  const cardStyle: CSSProperties = { width: 64 * u, height: 90 * u };

  return (
    <motion.div {...phaseIn} className="absolute inset-0">
      {g.seats.map((s, i) => {
        const p = byId.get(s.id);
        const turn = g.turn === s.id;
        const target = g.offers.some((o) => o.to.includes(s.id));
        const { x, y } = spots[i];
        return (
          <div key={s.id}>
            {target && <div className="sl-abs sl-drop" style={{ transform: `translate(${x - 27 * k}px, ${y - 54 * k}px)`, width: (82 + Math.min(5, s.stack.length - 1) * 21) * k, height: 108 * k }} data-testid="slob-target" />}
            {/* Дві закриті */}
            <div className="sl-abs" data-alb={`slob-closed-${s.id}`} style={{ transform: `translate(${x - 122 * k}px, ${y - 38 * k}px)`, width: 82 * k, height: 76 * k }}>
              <AnimatePresence>
                {s.closed.map((c, j) => (
                  <motion.div
                    key={j}
                    className="absolute"
                    style={{ width: 52 * k, left: j * 26 * k }}
                    initial={g.phase === "deal" || g.phase === "intro" ? { x: stock.x - x + 90 * u, y: stock.y - y, opacity: 0 } : false}
                    animate={g.phase === "intro" ? { opacity: 0 } : { x: 0, y: 0, opacity: 1, rotate: j ? 6 : -6 }}
                    exit={{ x: 110 * k, opacity: 0, transition: { duration: 0.4 } }}
                    transition={{ duration: 0.4, delay: g.phase === "deal" ? j * 0.5 + i * 0.12 : 0 }}
                  >
                    {c === null ? <CardBack /> : <CardFace card={c} />}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            {/* Руки другого етапу */}
            {!first && s.place === null && (
              <motion.div {...phaseIn} className="sl-abs" style={{ transform: `translate(${x - 20 * k}px, ${y - 40 * k}px)` }}>
                {Array.from({ length: Math.min(12, s.hand) }, (_, j) => (
                  <div key={j} className="absolute" style={{ width: 52 * k, left: j * 9 * k, transform: `rotate(${(j - Math.min(12, s.hand) / 2) * 2.4}deg)`, transformOrigin: "50% 160%" }}>
                    <CardBack />
                  </div>
                ))}
                <span className="sl-note absolute tabular-nums" style={{ left: (Math.min(12, s.hand) * 9 + 32) * k, top: -8 * k, fontSize: 20 * k, padding: ".1em .45em" }}>
                  {s.hand}
                </span>
              </motion.div>
            )}
            {s.place !== null && g.phase !== "loser" && (
              <div className="sl-abs sl-note" style={{ transform: `translate(${x - 115 * k}px, ${y - 18 * k}px)`, width: 240 * k, fontSize: 20 * k }}>
                Вільно! Місце {s.place}
              </div>
            )}
            {first && g.phase === "draw" && s.stack.length > 6 && (
              <span className="sl-abs sl-note tabular-nums" style={{ transform: `translate(${x - 34 * k}px, ${y - 69 * k}px)`, fontSize: 15 * k, padding: ".05em .4em" }}>
                {s.stack.length}
              </span>
            )}
            <div className="sl-abs flex justify-center" style={{ transform: `translate(${x - 135 * k}px, ${y + 51 * k}px)`, width: 270 * k }}>
              <div className="sl-tag" data-turn={turn} data-out={s.place !== null} style={{ fontSize: 20 * k }}>
                <Avatar avatar={p?.avatar ?? 0} size={29 * k} offline={!p?.connected} />
                <b>{p?.name ?? "?"}</b>
                {turn && active && g.phase !== "trump" && seconds <= 15 && <span className="tabular-nums">{seconds}</span>}
              </div>
            </div>
          </div>
        );
      })}

      {/* Колода, а в другому етапі — козир */}
      {first ? (
        g.stock > 0 && (
          <div className="sl-abs" style={{ transform: `translate(${stock.x - 40 * u}px, ${stock.y - 56 * u}px)`, width: 80 * u }} data-testid="slob-stock">
            {Array.from({ length: Math.min(5, Math.ceil(g.stock / 7) + 1) }, (_, k) => (
              <div key={k} className="absolute w-full" style={{ left: -k * 2.5 * u, top: -k * 3 * u }}>
                <CardBack />
              </div>
            ))}
            <div className="absolute w-full text-center font-black" style={{ top: 116 * u, fontSize: 22 * u }}>
              {g.stock}
            </div>
          </div>
        )
      ) : (
        <Trump g={g} u={u} x={trumpAt} y={stock.y} big={g.phase === "trump"} mid={mid} />
      )}

      {/* Відбій */}
      {g.discard > 0 && (
        <div className="sl-abs" style={{ transform: `translate(${heap.x - 32 * u}px, ${heap.y - 45 * u}px)` }}>
          {Array.from({ length: Math.min(6, g.discard) }, (_, k) => (
            <div key={k} className="absolute" style={{ width: 64 * u, transform: `translate(${(((k * 29) % 17) - 8) * u}px, ${(((k * 13) % 11) - 5) * u}px) rotate(${((k * 47) % 60) - 30}deg)` }}>
              <CardBack />
            </div>
          ))}
          <div className="absolute text-center font-black whitespace-nowrap" style={{ top: 104 * u, width: 64 * u, fontSize: 18 * u }}>
            <span className="inline-block -translate-x-[10%]">бито {g.discard}</span>
          </div>
        </div>
      )}

      <AnimatePresence custom={out}>
        {items.map(({ card, to, rot, scale, z, from, delay }) => (
          <motion.div
            key={card}
            className="absolute top-0 left-0"
            style={{ ...cardStyle, zIndex: z }}
            custom={out}
            variants={{
              from: { x: from.x - 32 * u, y: from.y - 45 * u, scale: 0.8, opacity: 0, rotate: 0 },
              on: { x: to.x - 32 * u, y: to.y - 45 * u, scale, rotate: rot, opacity: g.phase === "intro" ? 0 : 1, transition: { type: "spring", stiffness: 260, damping: 27, delay, opacity: { duration: 0.12, delay } } },
              out: (f: typeof out) => f(card),
            }}
            initial="from"
            animate="on"
            exit="out"
          >
            <CardFace card={card} className="h-full w-full" />
          </motion.div>
        ))}
      </AnimatePresence>

      <Caption g={g} name={name} u={u} x={mid.x} y={mid.y} />
    </motion.div>
  );
}

function Trump({ g, u, x, y, big, mid }: { g: SlobPublic; u: number; x: number; y: number; big: boolean; mid: Pt }) {
  if (g.trumpCard === null) return null;
  const c = big ? mid : { x, y };
  return (
    <>
    {/* Піки, що вийшли після козиря */}
    {big && g.skipped.map((s, i) => (
      <div key={s} className="absolute top-0 left-0 opacity-60" style={{ width: 72 * u, transform: `translate(${mid.x - (140 + i * 46) * u}px, ${mid.y - 50 * u}px) rotate(${-6 - i * 4}deg)` }} data-testid="slob-skipped">
        <CardFace card={s} />
      </div>
    ))}
    <motion.div className="absolute top-0 left-0 z-10" style={{ width: 72 * u, height: 101 * u }} initial={{ x: mid.x - 36 * u, y: mid.y - 50 * u, scale: 0.4 }} animate={{ x: c.x - 36 * u, y: c.y - (big ? 50 : 58) * u, scale: big ? 1.42 : 1 }} transition={{ duration: 0.5 }} data-testid="slob-trump">
      <CardFace card={g.trumpCard} className="h-full w-full" />
      {!big && (
        <div className="absolute text-center leading-tight font-black" style={{ top: 105 * u, left: -40 * u, width: 152 * u, fontSize: 19 * u }}>
          козир
        </div>
      )}
    </motion.div>
    </>
  );
}

/** Табличка праворуч від карти: про те, що щойно сталось: здалеку карт не роздивишся */
function Caption({ g, name, u, x, y }: { g: SlobPublic; name: (id: string | null) => string; u: number; x: number; y: number }) {
  const e = g.event;
  let text = "";
  if (g.phase === "trump")
    text = `${g.skipped.length ? "Піка козирем не буває. " : ""}Козир: ${SLOB_SUITS[g.trump!].title}. Заходить ${name(g.turn)}${g.skipped.length ? "" : ": тут найменший"}`;
  else if (g.phase === "draw") {
    const gift = !g.timer && g.drawn === null && e?.kind === "gift";
    if (gift) text = `${slobName(e.card)} переїздить: ${name(e.to)}, тримай`;
    else if (g.drawn !== null) text = g.offers.length ? `${name(g.turn)} обирає: віддати чи лишити собі` : g.timer ? "" : `Нікому не пасує: ${name(g.turn)} лишає собі`;
    else if (g.timer) text = g.offers.length ? `${name(g.turn)} може віддати свою верхню` : `${name(g.turn)} тягне карту`;
  } else if (g.phase === "play") {
    if (g.swept) text = "Бито!";
    else if (e?.after === "out") text = `${name(e.by)}: карт більше нема!`;
    else if (e?.after === "closed") text = `${name(e.by)} бере дві закриті`;
    else if (!g.timer && e?.kind === "take") text = `${name(e.by)} забирає ${slobName(e.card)}`;
    else if (g.timer) text = g.pile.length ? `${name(g.turn)} криє ${slobName(g.pile[g.pile.length - 1].card)}` : `${name(g.turn)} заходить`;
  }
  if (!text) return null;
  const count = g.phase === "play" && g.pile.length > 0 && !g.swept;
  return (
    <div className="pointer-events-none absolute z-[70] flex items-center" style={{ left: x + 92 * u, top: y - 70 * u, width: 300 * u, height: 140 * u }}>
      <div className="sl-note" style={{ fontSize: 21 * u, maxWidth: 300 * u }} data-testid="slob-caption">
        {text}
        {count && <div className="text-[.8em] opacity-75">Карт на столі: {g.pile.length} з {g.need}</div>}
      </div>
    </div>
  );
}

const STEPS = [
  { title: "Стопки", text: "Тягніть по карті. На сімку пасує вісімка, на туза {low}, масть байдужа. Віддайте сусідові витягнуту чи свою верхню або лишіть собі." },
  { title: "Козир", text: "Остання карта колоди. Якщо то піка, козирем стає попередня. Усі забирають свої стопки в руки." },
  { title: "Розіграш", text: "Крийте старшою в масть або козирем. Піку криє лише піка. Нема чим чи шкода? Забирайте нижню, а верхню криє сусід." },
];
function Intro({ g }: { g: SlobPublic }) {
  return (
    <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-[1.5em]">
      <div className="flex w-full max-w-[68em] flex-col gap-[1em] rounded-[.8em] border-[.2em] border-[var(--ink)] bg-[var(--paper)] p-[1.6em] text-[var(--ink)]" data-testid="slob-intro">
        <div className="grid grid-cols-3 gap-[2em]">
          {STEPS.map((s, i) => (
            <motion.div key={s.title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.9 }}>
              <div className="relative h-[8.6em]">
                {(i === 0 ? [7, 28, 49] : i === 1 ? [46] : [30, 32, 46]).map((c, k) => (
                  <CardFace key={c} card={c} className="absolute h-[7.6em]" />
                )).map((el, k) => (
                  <div key={k} className="absolute" style={{ left: `${k * 2.6}em`, top: `${k * 0.4}em`, width: "5.5em", height: "7.6em", transform: `rotate(${k * 5 - 5}deg)` }}>
                    {el}
                  </div>
                ))}
                {i === 1 && <Suit suit={2} className="absolute top-[1.2em] left-[7em] h-[5.4em]" />}
              </div>
              <h3 className="text-[1.75em] leading-tight font-black">
                {i + 1}. {s.title}
              </h3>
              <p className="sl-sub text-[1.22em]">{s.text.replace("{low}", g.mode === "d52" ? "двійка" : "шістка")}</p>
            </motion.div>
          ))}
        </div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3 }} className="sl-sub border-t-2 border-dashed border-[#231a1c55] pt-[.8em] text-center text-[1.3em] text-balance">
          Карт на столі стільки, скільки гравців? Це «бито». Руки порожні? Беріть свої дві закриті. Хто лишиться з картами останнім, той і {slobWord(g.adult).toLocaleLowerCase("uk")}.
        </motion.p>
      </div>
    </motion.div>
  );
}

function Loser({ g, byId }: { g: SlobPublic; byId: Map<string, PlayerView> }) {
  const p = byId.get(g.loser ?? "");
  // Віяло з того, що лишилось; що більше карт, то тісніше
  const fan = g.leftover;
  const mid = (fan.length - 1) / 2;
  const step = Math.min(3.9, 24 / Math.max(1, fan.length - 1));
  const tilt = Math.min(14, 44 / Math.max(1, fan.length));
  return (
    <motion.div {...phaseIn} className="absolute inset-0 z-[80] grid place-items-center bg-[#16241fc9] pt-[var(--bar)]" data-testid="slob-loser">
      <motion.div initial={{ scale: 0.7, rotate: -8 }} animate={{ scale: 1, rotate: -2 }} transition={{ type: "spring", stiffness: 200, damping: 14 }} className="flex flex-col items-center gap-[.6em] rounded-[.8em] border-[.25em] border-[var(--ink)] bg-[var(--paper)] px-[3em] py-[1.6em] text-[var(--ink)]">
        <div className="flex items-end">
          {fan.map((c, i) => (
            <div key={c} className="w-[6.5em]" style={{ marginLeft: i ? `${step - 6.5}em` : 0, transform: `translateY(${((i - mid) / Math.max(1, mid)) ** 2 * 0.7}em) rotate(${(i - mid) * tilt}deg)` }}>
              <CardFace card={c} />
            </div>
          ))}
        </div>
        <Avatar avatar={p?.avatar ?? 0} size={92} />
        <div className="max-w-[24em] truncate text-[2em] leading-none font-black">{p?.name}</div>
        <div className="text-[4.6em] leading-none font-black text-[#c5302b]">{slobWord(g.adult)}</div>
      </motion.div>
    </motion.div>
  );
}

/** Клейонка, склянка в підстаканнику, лушпиння */
function Cloth() {
  return (
    <svg className="sl-cloth" viewBox="0 0 1180 520" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <pattern id="sl-check" width="92" height="92" patternUnits="userSpaceOnUse">
          <rect width="92" height="92" fill="#477a6d" />
          <rect width="46" height="92" fill="#3f7063" />
          <rect width="92" height="46" fill="#33604f" opacity=".45" />
          <g fill="#dfe3bf" opacity=".32">
            <circle cx="23" cy="69" r="3.4" />
            <path d="M23 60q4-5 0-10q-4 5 0 10zM23 78q4 5 0 10q-4-5 0-10zM14 69q-5 4-10 0q5-4 10 0zM32 69q5 4 10 0q-5-4-10 0z" />
          </g>
        </pattern>
      </defs>
      <rect width="1180" height="520" fill="url(#sl-check)" />
      <g fill="none" stroke="#2a4f42" strokeWidth="5" opacity=".5">
        <circle cx="742" cy="372" r="37" strokeDasharray="190 30 12 8" />
        <circle cx="404" cy="140" r="33" strokeDasharray="120 20" />
      </g>
      <g fill="#262019">
        {[[416, 398, 20], [432, 411, 80], [446, 396, -30], [724, 132, 10], [741, 120, 70], [708, 118, 130], [399, 414, 110]].map(([x, y, r]) => (
          <path key={`${x}`} d="M0-7Q5-1 0 7Q-5-1 0-7z" transform={`translate(${x} ${y}) rotate(${r})`} stroke="#e9e2cc" strokeWidth="1.2" />
        ))}
      </g>
    </svg>
  );
}

function useSounds(g: SlobPublic | null) {
  const prev = useRef<SlobPublic | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = g;
    if (!g || !p) return;
    if (g.drawn !== null && p.drawn === null) sfx.card();
    if (g.event && g.event.n !== p.event?.n) {
      if (g.event.kind === "take") sfx.sneaky();
      else sfx.slap();
      if (g.event.after === "out") {
        sfx.fanfare();
        burst({ x: 0.5, y: 0.4, power: 0.7 });
      } else if (g.event.after === "closed") sfx.surprise();
    }
    if (g.swept && !p.swept) setTimeout(() => sfx.whoosh(), 700);
    if (g.phase !== p.phase) {
      if (g.phase === "deal") for (let i = 0; i < g.seats.length * 3; i++) setTimeout(() => sfx.card(), i * 160);
      if (g.phase === "trump") sfx.gong();
      if (g.phase === "loser") sfx.wrong();
    }
  }, [g]);
}
