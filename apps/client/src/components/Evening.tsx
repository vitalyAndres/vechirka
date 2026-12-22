import { useEffect, useMemo, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Msg, eveningSummary, type EveningGame, type EveningNomination, type EveningRow, type EveningSummary } from "@vechirka/shared";
import type { PartyView, PlayerView } from "../lib/types";
import { Avatar } from "./Avatar";
import { Odometer } from "./Odometer";
import { plural } from "./GameCard";
import { speak, stopSpeech } from "../lib/speech";
import { buzz, sfx } from "../lib/sfx";
import { burst, celebrate } from "../lib/confetti";
import { useStrict } from "../lib/theme";

/** Результати вечора зі стану кімнати */
export function useEvening(state: PartyView | null | undefined): EveningSummary | null {
  const json = state?.evening ?? "[]";
  return useMemo(() => {
    try {
      const games = JSON.parse(json) as EveningGame[];
      return games.length ? eveningSummary(games) : null;
    } catch {
      return null;
    }
  }, [json]);
}

/** Тривалість церемонії на ТВ: телефони чекають стільки ж, щоб не зіпсувати сюрприз */
const INTRO_MS = 2600;
const NOMINATION_MS = 3400;
const DRUM_MS = 2200;
const STAR_MS = 3600;
export function ceremonyMs(s: EveningSummary) {
  const others = s.nominations.filter((n) => n.id !== "star").length;
  return INTRO_MS + others * NOMINATION_MS + (s.nominations.some((n) => n.id === "star") ? DRUM_MS + STAR_MS : 0);
}

const NOM_COLORS: Record<EveningNomination["id"], string> = {
  star: "var(--color-sun)",
  silver: "var(--color-sky)",
  collector: "var(--color-pink)",
  steady: "var(--color-mint)",
  universal: "var(--color-grape)",
  comeback: "var(--color-buoy)",
  warmup: "var(--surface-chip, var(--color-cream))",
};

const gamesWord = (n: number) => `${n} ${plural(n, "гра", "гри", "ігор")}`;
const cupsWord = (n: number) => `${n} ${plural(n, "кубок", "кубки", "кубків")}`;

/** Смужка «Вечір» у лобі: скільки зіграли, хто лідирує, кнопка підсумків */
export function EveningStrip({ summary, room, compact = false, dock = false }: { summary: EveningSummary; room: Room; compact?: boolean; dock?: boolean }) {
  const top = summary.table.slice(0, 3);
  // У лобі на ТВ — компактно в нижній смузі: трійка лідерів і кнопка
  if (dock)
    return (
      <div className="flex shrink-0 items-center gap-4 border-l-2 border-cream/15 pl-[1.4vw]" data-testid="evening-strip">
        <div className="hidden flex-col gap-1 xl:flex">
          <span className="text-xs font-bold text-cream/60">Лідери вечора</span>
          <div className="flex gap-1.5">
            {top.map((r) => (
              <span key={r.playerId} title={`${r.name}: ${cupsWord(r.cups)}`}>
                <Avatar avatar={r.avatar} size={34} />
              </span>
            ))}
          </div>
        </div>
        <button className="btn-secondary font-display px-4 py-3 text-base" data-testid="evening-open" onClick={() => room.send(Msg.ShowEvening, true)}>
          Підсумки вечора
        </button>
      </div>
    );
  return (
    <section className={`card flex items-center gap-4 ${compact ? "flex-col items-stretch p-4" : "p-4 px-5"}`} data-testid="evening-strip">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <div className="min-w-0">
          <div className="text-xs font-black tracking-widest text-cream/50 uppercase">Табло вечора</div>
          <div className="font-display text-xl leading-tight font-black">{gamesWord(summary.games)} позаду</div>
        </div>
        <div className="flex items-center gap-3">
          {top.map((r, i) => (
            <div key={r.playerId} className="flex items-center gap-1.5" title={`${r.name}: ${cupsWord(r.cups)}`}>
              <span className="text-sm font-black text-cream/50">{i + 1}</span>
              <Avatar avatar={r.avatar} size={compact ? 30 : 36} />
              {!compact && (
                <span className="text-sm leading-tight">
                  <b className="block max-w-28 truncate">{r.name}</b>
                  <span className="text-cream/60">{cupsWord(r.cups)}</span>
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      <button className="btn-secondary font-display shrink-0 text-lg" data-testid="evening-open" onClick={() => room.send(Msg.ShowEvening, true)}>
        Підсумки вечора
      </button>
    </section>
  );
}

type Step = { kind: "intro" } | { kind: "nom"; index: number } | { kind: "drum" } | { kind: "star" } | { kind: "all" };

function narration(n: EveningNomination, name: string) {
  return `Номінація «${n.title}». ${name}: ${n.text}.`;
}

/** Церемонія «Підсумки вечора» на ТВ */
export function EveningHost({ summary, room }: { summary: EveningSummary; room: Room }) {
  const strict = useStrict();
  const others = summary.nominations.filter((n) => n.id !== "star");
  const star = summary.nominations.find((n) => n.id === "star") ?? null;
  const steps = useMemo<Step[]>(
    () => [{ kind: "intro" }, ...others.map((_, index) => ({ kind: "nom" as const, index })), ...(star ? [{ kind: "drum" as const }, { kind: "star" as const }] : []), { kind: "all" }],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [summary],
  );
  const [at, setAt] = useState(0);
  const step = steps[Math.min(at, steps.length - 1)];
  const rowOf = (id: string) => summary.table.find((r) => r.playerId === id);

  useEffect(() => {
    const ms = step.kind === "intro" ? INTRO_MS : step.kind === "nom" ? NOMINATION_MS : step.kind === "drum" ? DRUM_MS : step.kind === "star" ? STAR_MS : 0;
    if (step.kind === "intro") {
      sfx.whoosh();
      speak(`Підсумки вечора! Позаду ${gamesWord(summary.games)}. Час нагород.`);
    }
    if (step.kind === "nom") {
      const n = others[step.index];
      sfx.pop();
      speak(narration(n, rowOf(n.playerId)?.name ?? ""), { queue: true });
    }
    if (step.kind === "drum") {
      sfx.drumroll(DRUM_MS / 1000 - 0.3);
      speak("І зірка вечора…", { queue: true });
    }
    if (step.kind === "star" && star) {
      sfx.victory();
      celebrate(strict ? 1200 : 3000);
      speak(`${rowOf(star.playerId)?.name}! ${star.text}. Оплески!`, { queue: true });
    }
    if (step.kind === "all") burst({ y: 0.35, power: strict ? 0.5 : 1 });
    if (!ms) return;
    const t = setTimeout(() => setAt((a) => a + 1), ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  useEffect(() => () => stopSpeech(), []);

  const revealed = step.kind === "nom" ? step.index : others.length;
  const current = step.kind === "nom" ? others[step.index] : null;
  const showStarStage = step.kind === "drum" || step.kind === "star";
  const done = step.kind === "all";

  return (
    <motion.div
      data-testid="evening-host"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[65] flex flex-col gap-5 overflow-hidden bg-night/95 p-8 backdrop-blur-md lg:px-12"
    >
      <Spotlights strict={strict} />
      <header className="relative flex items-end justify-between gap-6">
        <div>
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-sm font-black tracking-[0.3em] text-sun uppercase">
            {gamesWord(summary.games)} · {summary.table.length} {plural(summary.table.length, "гравець", "гравці", "гравців")}
          </motion.div>
          <KineticTitle text="Підсумки вечора" />
        </div>
        <div className="flex gap-3">
          {!done && (
            <button className="btn-ghost" onClick={() => setAt(steps.length - 1)}>
              Показати все
            </button>
          )}
          <button className="btn-secondary font-display" data-testid="evening-close" onClick={() => room.send(Msg.ShowEvening, false)}>
            До ігор
          </button>
        </div>
      </header>

      <LayoutGroup>
        <div className={`relative grid min-h-0 flex-1 grid-cols-12 gap-5 ${done ? "content-center" : ""}`}>
          {/* Сцена: поточна номінація або зірка — великим планом */}
          <AnimatePresence mode="popLayout">
            {current && (
              <motion.div key={`stage-${current.id}`} className="col-span-12 flex items-center justify-center" exit={{ opacity: 0 }}>
                <NominationCard n={current} row={rowOf(current.playerId)} big />
              </motion.div>
            )}
            {step.kind === "intro" && (
              <motion.div key="intro" className="col-span-12 flex flex-col items-center justify-center gap-6" exit={{ opacity: 0, scale: 0.96 }}>
                <IntroRoll summary={summary} />
              </motion.div>
            )}
            {showStarStage && star && (
              <motion.div key="star-stage" className="col-span-12 flex items-center justify-center" exit={{ opacity: 0 }}>
                {step.kind === "drum" ? <DrumRoll strict={strict} /> : <StarCard n={star} row={rowOf(star.playerId)} big />}
              </motion.div>
            )}
          </AnimatePresence>

          {done && (
            <>
              <div className="col-span-5 flex min-h-0 flex-col gap-4 self-start">
                {star && <StarCard n={star} row={rowOf(star.playerId)} />}
                <Table summary={summary} />
              </div>
              <div className="col-span-7 flex min-h-0 flex-col gap-4 self-start">
                <div className="grid grid-cols-2 gap-4">
                  {others.slice(0, revealed).map((n) => (
                    <NominationCard key={n.id} n={n} row={rowOf(n.playerId)} />
                  ))}
                </div>
                <History summary={summary} />
              </div>
            </>
          )}
        </div>
      </LayoutGroup>
    </motion.div>
  );
}

function KineticTitle({ text }: { text: string }) {
  return (
    <h1 className="font-display flex flex-wrap text-6xl leading-none font-black" aria-label={text}>
      {text.split("").map((ch, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="inline-block"
          initial={{ y: "0.6em", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.15 + i * 0.035, type: "spring", stiffness: 420, damping: 24 }}
        >
          {ch === " " ? "\u00a0" : ch}
        </motion.span>
      ))}
    </h1>
  );
}

/** Вступ: великі цифри вечора */
function IntroRoll({ summary }: { summary: EveningSummary }) {
  const wins = summary.table.reduce((s, r) => s + r.wins, 0);
  const awards = summary.table.reduce((s, r) => s + r.awards, 0);
  const facts = [
    { n: summary.games, label: plural(summary.games, "гра", "гри", "ігор") },
    { n: wins, label: plural(wins, "перемога", "перемоги", "перемог") },
    { n: awards, label: plural(awards, "нагорода", "нагороди", "нагород") },
  ];
  return (
    <div className="flex items-end gap-16">
      {facts.map((f, i) => (
        <motion.div
          key={f.label}
          className="flex flex-col items-center"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 + i * 0.25, type: "spring", damping: 16 }}
        >
          <Counter to={f.n} delay={0.5 + i * 0.25} className="font-display text-[9rem] leading-none font-black text-sun tabular-nums" />
          <span className="text-2xl font-bold text-cream/70">{f.label}</span>
        </motion.div>
      ))}
    </div>
  );
}

/** Число, що «докручується» до значення */
export function Counter({ to, delay = 0, duration = 0.9, className }: { to: number; delay?: number; duration?: number; className?: string }) {
  return <Odometer from={0} value={to} delay={delay} duration={duration} className={className} />;
}

function NominationCard({ n, row, big = false }: { n: EveningNomination; row?: EveningRow; big?: boolean }) {
  if (!row) return null;
  return (
    <motion.div
      layoutId={`nom-${n.id}`}
      initial={big ? { scale: 0.7, opacity: 0, y: 30 } : false}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className={`sticker relative flex items-center overflow-hidden text-ink ${big ? "w-[min(900px,90%)] gap-8 p-10" : "gap-4 p-4"}`}
      style={{ background: NOM_COLORS[n.id] }}
      data-testid={`nom-${n.id}`}
    >
      <motion.span layout="position" className={big ? "text-[7rem] leading-none" : "text-5xl"}>
        {n.emoji}
      </motion.span>
      <div className="min-w-0 flex-1">
        <motion.div layout="position" className={`font-black tracking-widest uppercase opacity-60 ${big ? "text-xl" : "text-xs"}`}>
          Номінація
        </motion.div>
        <motion.div layout="position" className={`font-display leading-none font-black ${big ? "text-6xl" : "text-2xl"}`}>
          {n.title}
        </motion.div>
        <motion.div layout="position" className={`mt-2 flex items-center gap-2 font-bold ${big ? "text-3xl" : "text-base"}`}>
          <Avatar avatar={row.avatar} size={big ? 64 : 30} />
          <span className="truncate">{row.name}</span>
        </motion.div>
        <motion.div layout="position" className={`opacity-75 ${big ? "mt-3 text-2xl" : "text-sm leading-snug"}`}>
          {n.text}
        </motion.div>
      </div>
    </motion.div>
  );
}

function StarCard({ n, row, big = false }: { n: EveningNomination; row?: EveningRow; big?: boolean }) {
  if (!row) return null;
  return (
    <motion.div
      layoutId="nom-star"
      initial={big ? { scale: 0.3, opacity: 0, rotate: -6 } : false}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 180, damping: 16 }}
      className={`sticker relative flex items-center overflow-hidden bg-sun text-ink ${big ? "flex-col gap-4 px-24 py-12 text-center" : "gap-5 p-5"}`}
      data-testid="nom-star"
    >
      <Rays />
      <motion.div layout="position" className="relative">
        <Avatar avatar={row.avatar} size={big ? 220 : 96} vip />
      </motion.div>
      <motion.div layout="position" className="relative min-w-0">
        <div className={`font-black tracking-[0.3em] uppercase opacity-60 ${big ? "text-2xl" : "text-xs"}`}>
          {n.emoji} {n.title}
        </div>
        <div className={`font-display leading-none font-black ${big ? "text-8xl" : "text-4xl"}`}>{row.name}</div>
        <div className={`mt-2 font-bold opacity-75 ${big ? "text-3xl" : "text-base"}`}>{n.text}</div>
      </motion.div>
    </motion.div>
  );
}

/** Промені за зіркою — повільно обертаються */
function Rays() {
  const strict = useStrict();
  if (strict) return null;
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-1/2 h-[220%] w-[220%] -translate-x-1/2 -translate-y-1/2 opacity-25"
      style={{ background: "repeating-conic-gradient(from 0deg, var(--color-ink) 0deg 6deg, transparent 6deg 18deg)", maskImage: "radial-gradient(circle, black 20%, transparent 60%)" }}
      animate={{ rotate: 360 }}
      transition={{ repeat: Infinity, duration: 40, ease: "linear" }}
    />
  );
}

function DrumRoll({ strict }: { strict: boolean }) {
  return (
    <div className="flex flex-col items-center gap-6">
      <motion.div
        className="font-display text-7xl font-black"
        animate={strict ? { opacity: [0.5, 1, 0.5] } : { scale: [1, 1.06, 1], rotate: [-1, 1, -1] }}
        transition={{ repeat: Infinity, duration: 0.35 }}
      >
        І зірка вечора…
      </motion.div>
      <div className="flex gap-3">
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="h-5 w-5 rounded-full bg-sun" animate={{ y: [0, -18, 0] }} transition={{ repeat: Infinity, duration: 0.5, delay: i * 0.12 }} />
        ))}
      </div>
    </div>
  );
}

function Table({ summary }: { summary: EveningSummary }) {
  const max = Math.max(1, ...summary.table.map((r) => r.cups));
  return (
    <div className="card flex max-h-[52vh] min-h-0 flex-col gap-2 overflow-hidden p-4" data-testid="evening-table">
      <div className="flex items-baseline justify-between">
        <h3 className="font-display text-xl font-black">Кубковий залік</h3>
        <span className="text-xs text-cream/50">5 за 1-ше · 3 за 2-ге · 2 за 3-тє · 1 за участь</span>
      </div>
      <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto">
        {summary.table.map((r, i) => (
          <motion.div
            key={r.playerId}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 + i * 0.08 }}
            className="grid grid-cols-[2rem_auto_1fr_auto] items-center gap-3"
          >
            <span className={`font-display text-2xl font-black ${r.place === 1 ? "text-sun" : "text-cream/50"}`}>{r.place}</span>
            <Avatar avatar={r.avatar} size={34} />
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <b className="truncate">{r.name}</b>
                <span className="shrink-0 text-xs text-cream/50">
                  {r.wins ? `${r.wins} ${plural(r.wins, "перемога", "перемоги", "перемог")}` : "без перемог"}
                  {r.awards ? ` · ${r.awards} ${plural(r.awards, "нагорода", "нагороди", "нагород")}` : ""}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/25">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: r.place === 1 ? "var(--color-sun)" : "var(--color-mint)" }}
                  initial={{ width: 0 }}
                  animate={{ width: `${(r.cups / max) * 100}%` }}
                  transition={{ delay: 0.4 + i * 0.08, duration: 0.8, ease: "easeOut" }}
                />
              </div>
            </div>
            <Odometer from={0} value={r.cups} delay={0.4 + i * 0.08} className="font-display text-xl font-black" />
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function History({ summary }: { summary: EveningSummary }) {
  const byId = new Map(summary.table.map((r) => [r.playerId, r]));
  return (
    <div className="card flex max-h-[40vh] min-h-0 flex-col gap-3 overflow-hidden p-4">
      <h3 className="font-display text-xl font-black">Як минув вечір</h3>
      <ol className="flex min-h-0 flex-wrap content-start gap-2 overflow-y-auto">
        {summary.history.map((h, i) => (
          <motion.li
            key={i}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 + i * 0.05 }}
            className="flex items-center gap-2 rounded-full bg-black/20 py-1 pr-3 pl-1.5"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-night-3 text-xs font-black text-cream/70">{i + 1}</span>
            <span className="deco">{h.emoji}</span>
            <span className="text-sm font-bold">{h.title}</span>
            {h.winners.length ? (
              <span className="flex -space-x-2">
                {h.winners.map((w) => {
                  const r = byId.get(w);
                  return r ? <Avatar key={w} avatar={r.avatar} size={24} /> : null;
                })}
              </span>
            ) : (
              <span className="text-xs font-bold text-cream/50">нічия</span>
            )}
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

/** Повільні прожектори за церемонією */
function Spotlights({ strict }: { strict: boolean }) {
  if (strict) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {[-1, 1].map((side) => (
        <motion.div
          key={side}
          className="absolute -top-20 h-[140%] w-[38vw]"
          style={{
            left: side < 0 ? "8%" : "54%",
            transformOrigin: "50% 0%",
            background: "linear-gradient(to bottom, color-mix(in srgb, var(--color-sun) 22%, transparent), transparent 75%)",
            clipPath: "polygon(45% 0, 55% 0, 100% 100%, 0 100%)",
            filter: "blur(6px)",
          }}
          animate={{ rotate: side < 0 ? [-14, 6, -14] : [14, -6, 14] }}
          transition={{ repeat: Infinity, duration: 9, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}

/** Телефон: особисті підсумки (після того, як ТВ відкриє зірку вечора) */
export function EveningPlayer({ summary, me, room, canClose }: { summary: EveningSummary; me: PlayerView; room: Room; canClose: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      setReady(true);
      buzz([30, 60, 30]);
    }, ceremonyMs(summary));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const row = summary.table.find((r) => r.playerId === me.id);
  const mine = summary.nominations.filter((n) => n.playerId === me.id);
  return (
    <motion.div
      data-testid="evening-phone"
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30 }}
      className="fixed inset-0 z-[65] flex flex-col gap-4 overflow-y-auto bg-night/95 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md"
    >
      <div className="text-xs font-black tracking-[0.3em] text-sun uppercase">{gamesWord(summary.games)}</div>
      <h1 className="font-display -mt-2 text-4xl font-black">Підсумки вечора</h1>
      {!ready ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <motion.div className="text-6xl" animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 1.2 }}>
            📺
          </motion.div>
          <p className="text-lg text-cream/70">Нагородження йде на великому екрані. Твої результати — одразу після нього.</p>
        </div>
      ) : (
        <>
          {row ? (
            <div className="card flex items-center gap-4">
              <Avatar avatar={row.avatar} size={72} />
              <div className="flex-1">
                <div className="text-sm text-cream/60">Твоє місце</div>
                <div className="font-display text-5xl leading-none font-black text-sun">
                  {row.place}
                  <span className="text-2xl text-cream/50"> / {summary.table.length}</span>
                </div>
              </div>
              <div className="text-right text-sm leading-snug">
                <b className="text-lg">{cupsWord(row.cups)}</b>
                <div className="text-cream/60">
                  {row.wins} {plural(row.wins, "перемога", "перемоги", "перемог")} · {gamesWord(row.played)}
                </div>
              </div>
            </div>
          ) : (
            <p className="card text-cream/70">Цього вечора в тебе ще немає жодної гри, дограної до фіналу.</p>
          )}
          {mine.map((n) => (
            <div key={n.id} className="sticker flex items-center gap-3 p-4 text-ink" style={{ background: NOM_COLORS[n.id] }}>
              <span className="text-4xl">{n.emoji}</span>
              <div>
                <div className="font-display text-xl leading-tight font-black">{n.title}</div>
                <div className="text-sm opacity-75">{n.text}</div>
              </div>
            </div>
          ))}
          <div className="card flex flex-col gap-2">
            <div className="text-xs font-black tracking-widest text-cream/50 uppercase">Кубковий залік</div>
            {summary.table.map((r) => (
              <div key={r.playerId} className={`flex items-center gap-3 ${r.playerId === me.id ? "font-black text-sun" : ""}`}>
                <span className="w-5 text-right">{r.place}</span>
                <Avatar avatar={r.avatar} size={28} />
                <span className="flex-1 truncate">{r.name}</span>
                <span className="tabular-nums">{r.cups}</span>
              </div>
            ))}
          </div>
        </>
      )}
      {canClose && (
        <button className="btn-secondary mt-auto w-full" onClick={() => room.send(Msg.ShowEvening, false)}>
          Повернутися до ігор
        </button>
      )}
    </motion.div>
  );
}
