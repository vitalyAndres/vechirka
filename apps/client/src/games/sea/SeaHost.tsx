import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SEA_CARDS, SEA_EVENTS, SEA_FLEET, SEA_MODES, type SeaMode, type SeaPublic, type SeaShotResult, type SeaShotView } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { seaLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { SeaGrid, cellName, seaColor } from "./SeaGrid";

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
};
export const RESULT_EMOJI: Record<SeaShotResult, string> = { miss: "💦", hit: "🔥", sunk: "☠️", mine: "💥", treasure: "🎁", shield: "🛡️", own: "🤦", repeat: "🔁" };

export function SeaHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<SeaPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? seaLine(g, byId) : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "intro") return <Intro g={g} />;

  return (
    <div className="flex min-h-0 flex-1 gap-6">
      <div className="flex min-h-0 flex-1 flex-col items-center gap-3">
        <div className="flex w-full items-center gap-3">
          {g.phase === "place" ? (
            <Chip className="bg-sky text-ink">⚓ Флоти виходять у море</Chip>
          ) : (
            <Chip>
              {g.totalRounds ? `Раунд ${g.round}/${g.totalRounds}` : `Раунд ${g.round} · 🔥 до талого`}
            </Chip>
          )}
          {g.supply && g.phase !== "resolve" && <Chip className="bg-mint text-ink">📦 Підвезли фішечки всім!</Chip>}
          {g.event && (
            <Chip className="bg-grape text-cream">
              {SEA_EVENTS[g.event].emoji} {SEA_EVENTS[g.event].title}
            </Chip>
          )}
          {g.multiplier > 1 && <Chip className="bg-sun text-ink">Бали ×{g.multiplier}</Chip>}
          <div className="ml-auto">{(g.phase === "aim" || g.phase === "place") && <Timer timer={g.timer} serverNow={g.serverNow} size={76} sound />}</div>
        </div>
        <div className="relative w-[min(100%,calc(100dvh-230px))]">
          <Sea g={g} />
          <AnimatePresence>{g.phase === "event" && g.event && <EventBanner g={g} byId={byId} />}</AnimatePresence>
          {g.phase === "place" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 rounded-xl bg-black/30">
              <p className="font-display text-outline text-center text-5xl font-black text-sun">
                Ховайте кораблі!
                <br />
                <span className="text-3xl text-cream">📱 Перемішайте флот на телефоні й тисніть «Готово»</span>
              </p>
              <ModeVotes g={g} byId={byId} />
            </div>
          )}
        </div>
      </div>
      <div className="flex w-[34%] min-w-0 flex-col gap-3">
        <Fleets g={g} players={players} />
        {g.phase === "resolve" && <Feed g={g} byId={byId} />}
        {g.phase === "aim" && <p className="font-display text-center text-2xl font-black text-cream/80">📱 Цільтеся на телефонах!</p>}
      </div>
    </div>
  );
}

function useSounds(g: SeaPublic | null) {
  const key = g ? `${g.phase}-${g.round}` : "";
  useEffect(() => {
    if (!g) return;
    once(`sea-${key}`, () => {
      if (g.phase === "event") sfx.gong();
      if (g.phase === "aim") sfx.whoosh();
      if (g.phase === "resolve") sfx.drumroll();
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
          <div key={m} className="card min-w-64 p-4 text-center">
            <div className="font-display text-3xl font-black">
              {SEA_MODES[m].emoji} {SEA_MODES[m].title}
            </div>
            <div className="mt-2 flex min-h-12 flex-wrap justify-center gap-1">
              {who.map(([id]) => {
                const p = byId.get(id);
                return p ? <Avatar key={id} avatar={p.avatar} size={44} /> : null;
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Intro({ g }: { g: SeaPublic }) {
  useEffect(() => once(`sea-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rows: ReactNode[] = [
    <>🌊 Одне море на всіх. Кожен флот — {SEA_FLEET.length} кораблі: {SEA_FLEET.join(", ")} палуби.</>,
    <>📱 Щораунду всі одночасно обирають клітинку. Влучання — 100, потоплення — ще по 100 за палубу.</>,
    <>🎁 У морі — скарби з фішечками: 💣 бомба, 🔥 залп, 🎯 подвійний, 🚀 торпеда, 📡 радар, 🛡️ щит.</>,
    <>😈 І падлянки для суперників: 🦑 чорнило, 🪝 абордаж, 🌀 вир. Обережно: 💥 міни!</>,
    <>⛵ Двічі за гру замість пострілу можна зробити маневр: перевести цілий корабель. Влучання кілька раундів поспіль — серія, +50 за крок.</>,
    <>⛈️ Море теж грає: туман, шторм, кракен, течія, магнітна буря. Останній раунд — бали ×2.</>,
    <>🗳️ Режим обираєте на телефонах: ⏱️ 12 раундів або 🔥 «До талого» — поки на плаву не лишиться один флот.</>,
  ];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <motion.div animate={{ y: [0, -14, 0], rotate: [0, -5, 5, 0] }} transition={{ repeat: Infinity, duration: 2.6 }} className="text-8xl leading-none">
        🚢
      </motion.div>
      <h1 className="font-display text-outline text-6xl font-black text-sky">Морський бій: спільне море</h1>
      <div className="card flex max-w-6xl flex-col gap-2 p-6 text-left text-xl font-bold">
        {rows.map((r, i) => (
          <motion.p key={i} initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.25 }}>
            {r}
          </motion.p>
        ))}
      </div>
    </div>
  );
}

/** Море з анімацією пострілів: кожен постріл підсвічується по черзі */
function Sea({ g }: { g: SeaPublic }) {
  const [step, setStep] = useState(0);
  const resolving = g.phase === "resolve";
  useEffect(() => {
    if (!resolving) return setStep(0);
    setStep(0);
    // Постріли «долітають» по черзі, укладаючись у тривалість фази
    const every = Math.min(900, ((g.timer?.duration ?? 4000) * 0.7) / Math.max(1, g.shots.length));
    const id = setInterval(() => setStep((s) => s + 1), every);
    return () => clearInterval(id);
  }, [resolving, g.round]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const shot = g.shots[step - 1];
    if (!resolving || !shot) return;
    if (shot.results.some((r) => r === "sunk")) {
      sfx.fanfare();
      burst({ power: 0.8 });
    } else if (shot.results.some((r) => r === "hit")) sfx.boing();
    else if (shot.results.some((r) => r === "mine")) sfx.horn();
    else if (shot.results.some((r) => r === "treasure")) sfx.ding();
    else sfx.pop();
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Поки постріл не «долетів» — клітинка ще невідома
  const cells = [...g.cells];
  const highlight = new Map<number, string>();
  if (resolving) {
    // Клітинку відкриває перший постріл, що в неї влучив
    const first = new Map<number, number>();
    g.shots.forEach((s, i) => s.cells.forEach((c, k) => s.results[k] !== "repeat" && !first.has(c) && first.set(c, i)));
    for (const [c, i] of first) if (i >= step) cells[c] = "";
    const cur = g.shots[step - 1];
    if (cur) for (const c of cur.aimed) highlight.set(c, seaColor(g.colors, cur.by));
  }
  const marks = new Map<number, string>();
  for (const c of g.kraken) marks.set(c, "🐙");
  return <SeaGrid size={g.size} cells={cells} owners={g.owners} colors={g.colors} highlight={highlight} marks={marks} labels />;
}

function EventBanner({ g, byId }: { g: SeaPublic; byId: ById }) {
  const e = SEA_EVENTS[g.event!];
  const victim = g.kraken.length ? byId.get(g.owners[g.kraken[0]])?.name : null;
  return (
    <motion.div
      initial={{ scale: 0.3, opacity: 0, rotate: -8 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      exit={{ scale: 0.6, opacity: 0 }}
      className="absolute inset-x-[8%] top-1/3 flex flex-col items-center gap-2 rounded-3xl border-[3px] border-ink bg-grape p-6 text-center shadow-[6px_8px_0_var(--color-ink)]"
    >
      <motion.span animate={{ rotate: [0, -10, 10, 0] }} transition={{ repeat: Infinity, duration: 1.2 }} className="text-8xl">
        {e.emoji}
      </motion.span>
      <span className="font-display text-outline text-5xl font-black text-sun">{e.title}!</span>
      <span className="text-2xl font-bold">{g.event === "kraken" && victim ? `Кракен схопив корабель: ${victim}` : e.text}</span>
    </motion.div>
  );
}

function Fleets({ g, players }: { g: SeaPublic; players: PlayerView[] }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return (
    <div className="flex flex-col gap-2">
      {sorted.map((p) => {
        const f = g.fleets[p.id];
        const color = seaColor(g.colors, p.id);
        const done = g.done.includes(p.id);
        return (
          <motion.div layout key={p.id} className="sticker-sm flex items-center gap-3 bg-night-2 px-3 py-2" style={{ borderLeft: `10px solid ${color}` }}>
            <Avatar avatar={p.avatar} size={44} offline={!p.connected} dimmed={f?.alive === 0} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-display truncate text-xl font-black">
                {p.name} {f?.alive === 0 && "☠️"}
              </span>
              <div className="flex items-center gap-[3px]">
                {Array.from({ length: f?.total ?? 0 }, (_, i) => (
                  <span key={i} className="h-3 w-3 rounded-[3px] border border-ink" style={{ background: i < (f?.alive ?? 0) ? color : "#3a3a4a" }} />
                ))}
                {f?.shield && <span className="ml-1 text-sm">🛡️</span>}
                {f && f.cards > 0 && <span className="ml-1 text-sm">🃏×{f.cards}</span>}
                {g.inked.includes(p.id) && <span className="ml-1 text-sm">🦑</span>}
                {g.whirled.includes(p.id) && <span className="ml-1 text-sm">🌀</span>}
              </div>
            </div>
            <span className="font-display text-xl font-black">{p.score.toLocaleString("uk")}</span>
            {(g.phase === "aim" || g.phase === "place") && <span className={`sticker-sm px-1.5 text-sm ${done ? "bg-mint" : "bg-cream"}`}>{done ? "✔" : "…"}</span>}
          </motion.div>
        );
      })}
    </div>
  );
}

function shotLine(s: SeaShotView, g: SeaPublic, byId: ById) {
  const who = byId.get(s.by)?.name ?? "";
  if (s.move) return `${who}: ⛵ маневр — кудись пливе корабель`;
  const card = s.card ? `${SEA_CARDS[s.card].emoji} ` : "";
  if (s.card === "radar") return `${who}: 📡 радар біля ${cellName(g.size, s.aimed[4] ?? s.aimed[0])}`;
  const parts = s.cells.map((c, i) => `${cellName(g.size, c)} ${RESULT_EMOJI[s.results[i]]}`).join(" · ");
  const nasty = s.target ? ` → ${SEA_CARDS[s.card!].emoji} ${byId.get(s.target)?.name}${s.card === "hook" ? (s.stolen ? ` (вкрадено ${SEA_CARDS[s.stolen].emoji})` : " (порожньо)") : ""}` : "";
  return `${who}: ${s.target ? "" : card}${parts}${nasty}${s.found ? ` · знахідка ${SEA_CARDS[s.found].emoji}` : ""}${s.streak ? ` · 🔥×${s.streak}` : ""}`;
}

function Feed({ g, byId }: { g: SeaPublic; byId: ById }) {
  return (
    <div className="flex flex-col gap-2">
      {g.shots.map((s, i) => (
        <motion.div
          key={i}
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: (Math.min(900, ((g.timer?.duration ?? 4000) * 0.7) / Math.max(1, g.shots.length)) * (i + 1)) / 1000 }}
          className="sticker-sm flex items-center gap-2 bg-cream px-3 py-1.5 text-ink"
          style={{ borderLeft: `8px solid ${seaColor(g.colors, s.by)}` }}
        >
          <span className="min-w-0 flex-1 text-base leading-tight font-bold">{shotLine(s, g, byId)}</span>
          {s.points !== 0 && <span className={`font-display text-lg font-black ${s.points > 0 ? "text-[#389e0d]" : "text-buoy"}`}>{s.points > 0 ? `+${s.points}` : s.points}</span>}
        </motion.div>
      ))}
    </div>
  );
}
