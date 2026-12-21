import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GAME_CATEGORIES, getGame, resolveMode, type GameInfo } from "@vechirka/shared";
import type { PartyView, PlayerView } from "../lib/types";
import { CATEGORY_COLORS } from "./GamePicker";
import { Avatar } from "./Avatar";
import { buzz, sfx } from "../lib/sfx";
import { useStrict } from "../lib/theme";

/**
 * Заставка гри — як у телешоу: дві діагональні шторки, назва гри літера за літерою, гравці.
 * Грає, коли на очах стартує гра (лічильник state.run змінився), а не після перезавантаження сторінки.
 */
export const BUMPER_MS = { tv: 3600, phone: 2800 } as const;

const EASE = [0.75, 0, 0.2, 1] as const;

/** Номер запуску, для якого зараз іде заставка (або null) */
export function useBumper(state: PartyView | null | undefined, mode: "tv" | "phone") {
  const seen = useRef<number | null>(null);
  const [run, setRun] = useState<number | null>(null);
  const r = state?.run ?? 0;
  const playing = state?.phase === "playing";
  useEffect(() => {
    if (!state) return;
    if (seen.current === null) {
      seen.current = r;
      return;
    }
    if (r !== seen.current) {
      seen.current = r;
      if (playing) setRun(r);
    }
    if (!playing) setRun(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, playing, !!state]);
  useEffect(() => {
    if (run === null) return;
    const t = setTimeout(() => setRun(null), BUMPER_MS[mode]);
    return () => clearTimeout(t);
  }, [run, mode]);
  return run;
}

export function GameBumper({ run, state, players, mode }: { run: number | null; state: PartyView; players: PlayerView[]; mode: "tv" | "phone" }) {
  const game = getGame(state.selectedGame);
  useEffect(() => {
    if (run === null) return;
    if (mode === "tv") sfx.sting();
    else buzz([25, 50, 90]);
  }, [run, mode]);
  return (
    <AnimatePresence>
      {run !== null && game && (
        <Bumper key={run} game={game} run={run} modeId={resolveMode(game, state.gameMode)} players={players} mode={mode} />
      )}
    </AnimatePresence>
  );
}

const wipeIn = (slant: number) => ({
  initial: { clipPath: `polygon(0% 0%, 0% 0%, ${-slant}% 100%, ${-slant}% 100%)` },
  animate: { clipPath: `polygon(0% 0%, ${100 + slant}% 0%, 100% 100%, ${-slant}% 100%)` },
  exit: { clipPath: `polygon(${100 + slant}% 0%, ${100 + slant}% 0%, 100% 100%, 100% 100%)` },
});

function Bumper({ game, run, modeId, players, mode }: { game: GameInfo; run: number; modeId: string; players: PlayerView[]; mode: "tv" | "phone" }) {
  const strict = useStrict();
  const tv = mode === "tv";
  const color = CATEGORY_COLORS[game.category];
  const cat = GAME_CATEGORIES.find((c) => c.id === game.category);
  const gameMode = game.modes?.find((m) => m.id === modeId);
  const slant = strict ? 0 : 18;
  const w = wipeIn(slant);
  return (
    <motion.div className="pointer-events-none fixed inset-0 z-[80] overflow-hidden" data-testid="game-bumper" exit={{ transition: { duration: 0.6 } }}>
      {/* Шторка 1 — темна, шторка 2 — колір категорії */}
      <motion.div
        className="absolute inset-0 bg-night"
        initial={w.initial}
        animate={w.animate}
        exit={{ ...w.exit, transition: { duration: 0.5, ease: EASE, delay: 0.12 } }}
        transition={{ duration: 0.5, ease: EASE }}
      />
      <motion.div
        className="absolute inset-0"
        style={{ background: color }}
        initial={w.initial}
        animate={w.animate}
        exit={{ ...w.exit, transition: { duration: 0.5, ease: EASE } }}
        transition={{ duration: 0.5, ease: EASE, delay: 0.12 }}
      >
        {!strict && <Stripes />}
        {!strict && tv && cat && <Marquee text={cat.title} />}
      </motion.div>

      {/* Вміст */}
      <motion.div
        className={`absolute inset-0 flex flex-col items-center justify-center text-center text-ink ${tv ? "gap-6 px-16" : "gap-4 px-6"}`}
        exit={{ opacity: 0, scale: strict ? 1 : 1.04, transition: { duration: 0.2 } }}
      >
        <motion.div
          className={`flex items-center gap-3 font-black tracking-[0.35em] uppercase ${tv ? "text-xl" : "text-xs"}`}
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 0.7, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <span>Гра №{run}</span>
          {cat && (
            <>
              <span className="h-1.5 w-1.5 rounded-full bg-ink" />
              <span>{cat.title}</span>
            </>
          )}
        </motion.div>

        <motion.div
          className={`grid place-items-center rounded-full border-[length:var(--ui-bw)] border-[color:var(--ui-line)] bg-cream ${tv ? "h-44 w-44 text-[6.5rem]" : "h-28 w-28 text-6xl"}`}
          style={{ boxShadow: strict ? undefined : "var(--ui-shadow)" }}
          initial={strict ? { opacity: 0, scale: 0.9 } : { scale: 0, rotate: -40 }}
          animate={strict ? { opacity: 1, scale: 1 } : { scale: 1, rotate: 0 }}
          transition={strict ? { delay: 0.45, duration: 0.35 } : { delay: 0.45, type: "spring", stiffness: 260, damping: 14 }}
        >
          <span className="leading-none">{game.emoji}</span>
        </motion.div>

        <Title text={game.title} tv={tv} strict={strict} />

        <motion.p
          className={`max-w-4xl font-bold opacity-75 ${tv ? "text-3xl" : "text-lg leading-snug"}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 0.8, y: 0 }}
          transition={{ delay: 1.05 }}
        >
          {game.tagline}
        </motion.p>

        {gameMode && (
          <motion.span
            className={`sticker-sm bg-cream font-black ${tv ? "px-4 py-1.5 text-xl" : "px-3 py-1 text-sm"}`}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 1.2 }}
          >
            {gameMode.emoji} {gameMode.title}
          </motion.span>
        )}

        {tv ? (
          <div className="mt-4 flex flex-wrap justify-center gap-5">
            {players.map((p, i) => (
              <motion.div
                key={p.id}
                className="flex w-24 flex-col items-center gap-1.5"
                initial={{ opacity: 0, y: 30, scale: 0.6 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 1.25 + i * 0.07, type: "spring", stiffness: 380, damping: 18 }}
              >
                <Avatar avatar={p.avatar} size={64} />
                <span className="w-full truncate text-base font-black">{p.name}</span>
              </motion.div>
            ))}
          </div>
        ) : (
          <motion.p
            className="mt-2 flex items-center gap-2 text-base font-black"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.75 }}
            transition={{ delay: 1.2 }}
          >
            <span className="deco">📺</span> Дивись на великий екран
          </motion.p>
        )}
      </motion.div>
    </motion.div>
  );
}

/** Назва гри: у святкових темах літери «падають» по одній, у строгих — слова виринають */
function Title({ text, tv, strict }: { text: string; tv: boolean; strict: boolean }) {
  const size = tv ? (text.length > 18 ? "text-[5.5rem]" : "text-[7.5rem]") : text.length > 14 ? "text-4xl" : "text-5xl";
  if (strict) {
    return (
      <h1 className={`font-display leading-[0.95] font-black ${size}`} aria-label={text}>
        {text.split(" ").map((word, i) => (
          <span key={i} className="inline-block overflow-hidden align-bottom">
            <motion.span
              aria-hidden
              className="inline-block"
              initial={{ y: "105%" }}
              animate={{ y: 0 }}
              transition={{ delay: 0.6 + i * 0.08, duration: 0.5, ease: EASE }}
            >
              {word}
              {"\u00a0"}
            </motion.span>
          </span>
        ))}
      </h1>
    );
  }
  let k = 0;
  return (
    <h1 className={`font-display flex flex-wrap justify-center leading-[0.95] font-black ${size}`} aria-label={text}>
      {text.split(" ").map((word, wi) => (
        <span key={wi} className="inline-flex whitespace-nowrap">
          {[...word].map((ch) => {
            const i = k++;
            return (
              <motion.span
                key={i}
                aria-hidden
                className="inline-block"
                initial={{ y: -90, opacity: 0, rotate: i % 2 ? 12 : -12 }}
                animate={{ y: 0, opacity: 1, rotate: 0 }}
                transition={{ delay: 0.6 + i * 0.028, type: "spring", stiffness: 520, damping: 20 }}
              >
                {ch}
              </motion.span>
            );
          })}
          <span className="inline-block w-[0.3em]" />
        </span>
      ))}
    </h1>
  );
}

/** Діагональні смуги, що повільно їдуть */
function Stripes() {
  return (
    <motion.div
      aria-hidden
      className="absolute -inset-y-[10%] -left-[10%] w-[180%] opacity-[0.08]"
      style={{ backgroundImage: "repeating-linear-gradient(115deg, var(--color-ink) 0 28px, transparent 28px 84px)" }}
      // Зсув на два періоди смуг уздовж осі x (84 / sin 115° ≈ 92.7 px) — цикл без стрибка
      animate={{ x: [0, -185.4] }}
      transition={{ repeat: Infinity, duration: 3, ease: "linear" }}
    />
  );
}

/** Величезна контурна назва категорії, що пливе на тлі */
function Marquee({ text }: { text: string }) {
  const line = `${text} · `.repeat(6);
  return (
    <div aria-hidden className="absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden opacity-[0.12]">
      <motion.div
        className="font-display text-[16rem] leading-none font-black whitespace-nowrap text-transparent uppercase"
        style={{ WebkitTextStroke: "3px var(--color-ink)" }}
        initial={{ x: "0%" }}
        animate={{ x: "-30%" }}
        transition={{ duration: 6, ease: "linear" }}
      >
        {line}
      </motion.div>
    </div>
  );
}
