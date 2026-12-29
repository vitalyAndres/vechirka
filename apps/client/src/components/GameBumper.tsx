import { useFace } from "../lib/face";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GAME_CATEGORIES, getGame, resolveMode, type GameInfo } from "@vechirka/shared";
import type { PartyView, PlayerView } from "../lib/types";
import { CoverScene, coverOf, patternCss } from "./covers/Cover";
import { Avatar } from "./Avatar";
import { buzz, sfx } from "../lib/sfx";
import { moodOf } from "../lib/moods";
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
    if (mode === "tv") sfx.sting(moodOf(state.selectedGame), state.selectedGame);
    else buzz([25, 50, 90]);
  }, [run, mode]); // eslint-disable-line react-hooks/exhaustive-deps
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

function Bumper({ game: info, run, modeId, players, mode }: { game: GameInfo; run: number; modeId: string; players: PlayerView[]; mode: "tv" | "phone" }) {
  const game = useFace(info);
  const strict = useStrict();
  const tv = mode === "tv";
  const art = coverOf(game);
  const cat = GAME_CATEGORIES.find((c) => c.id === game.category);
  const gameMode = game.modes?.find((m) => m.id === modeId);
  const slant = strict ? 0 : 18;
  const w = wipeIn(slant);
  return (
    <motion.div className="pointer-events-none fixed inset-0 z-[80] overflow-hidden" data-testid="game-bumper" exit={{ transition: { duration: 0.6 } }}>
      {/* Шторка 1 — темна, шторка 2 — обкладинка гри */}
      <motion.div
        className="absolute inset-0 bg-night"
        initial={w.initial}
        animate={w.animate}
        exit={{ ...w.exit, transition: { duration: 0.5, ease: EASE, delay: 0.12 } }}
        transition={{ duration: 0.5, ease: EASE }}
      />
      <motion.div
        className="absolute inset-0"
        style={{ background: art.bg }}
        initial={w.initial}
        animate={w.animate}
        exit={{ ...w.exit, transition: { duration: 0.5, ease: EASE } }}
        transition={{ duration: 0.5, ease: EASE, delay: 0.12 }}
      >
        {/* Обкладинка гри на весь екран: на ТВ — праворуч, на телефоні — згори */}
        <div className="absolute inset-0" style={patternCss(art.pattern, art.bg2, tv ? "74% 50%" : "50% 30%")} />
        <motion.div
          className={tv ? "absolute inset-y-0 right-0 flex w-1/2 items-center" : "absolute inset-x-0 top-[4%] h-[52%]"}
          initial={strict ? { opacity: 0 } : { scale: 0.4, y: 120 }}
          animate={strict ? { opacity: 1 } : { scale: 1, y: 0 }}
          transition={strict ? { delay: 0.4, duration: 0.4 } : { delay: 0.36, type: "spring", stiffness: 180, damping: 13 }}
        >
          <CoverScene game={game} live fit="meet" className="h-full w-full overflow-visible" />
        </motion.div>
        <div
          className="absolute inset-0"
          style={{ background: tv ? `linear-gradient(98deg, ${art.deep} 38%, color-mix(in srgb, ${art.deep} 70%, transparent) 50%, transparent 66%)` : `linear-gradient(to top, ${art.deep} 44%, transparent 64%)` }}
        />
      </motion.div>

      {/* Вміст */}
      <motion.div
        className={`absolute inset-0 flex flex-col text-[#fff8ec] ${tv ? "w-[58%] items-start justify-center gap-6 pl-[6vw] text-left" : "items-center justify-end gap-3 px-6 pb-[max(3rem,8vh)] text-center"}`}
        exit={{ opacity: 0, scale: strict ? 1 : 1.04, transition: { duration: 0.2 } }}
      >
        <motion.div
          className={`flex items-center gap-3 font-black ${tv ? "text-2xl" : "text-sm"}`}
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <span className="rounded-full border-2 border-ink bg-sun px-3 py-0.5 text-ink">Гра №{run}</span>
          {cat && <span className="opacity-80">{cat.title}</span>}
        </motion.div>

        <Title text={game.title} tv={tv} strict={strict} />

        <motion.p
          className={`max-w-[34ch] leading-snug font-semibold ${tv ? "text-3xl" : "text-lg"}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 0.85, y: 0 }}
          transition={{ delay: 1.05 }}
        >
          {game.tagline}
        </motion.p>

        {gameMode && (
          <motion.span
            className={`sticker-sm bg-[#fff8ec] font-black text-[#1a1030] ${tv ? "px-4 py-1.5 text-xl" : "px-3 py-1 text-sm"}`}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 1.2 }}
          >
            {gameMode.emoji} {gameMode.title}
          </motion.span>
        )}

        {tv ? (
          <div className="mt-2 flex flex-wrap gap-4">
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
/** Слова назви; довга назва через дефіс («Кросворд-диверсія») теж може перейти на другий рядок */
const wordsOf = (text: string) => text.split(text.length > 14 ? / |(?<=-)/ : " ");

function Title({ text, tv, strict }: { text: string; tv: boolean; strict: boolean }) {
  const size = tv ? (text.length > 22 || wordsOf(text).some((w) => w.length > 11) ? "text-[4rem]" : text.length > 11 ? "text-[5rem]" : "text-[6.5rem]") : text.length > 14 || wordsOf(text).some((w) => w.length > 10) ? "text-4xl" : "text-5xl";
  if (strict) {
    return (
      <h1 className={`font-display leading-[0.95] font-black ${size}`} aria-label={text}>
        {wordsOf(text).map((word, i) => (
          <span key={i} className="inline-block overflow-hidden pb-[0.16em] align-bottom">
            <motion.span
              aria-hidden
              className="inline-block"
              initial={{ y: "105%" }}
              animate={{ y: 0 }}
              transition={{ delay: 0.6 + i * 0.08, duration: 0.5, ease: EASE }}
            >
              {word}
              {word.endsWith("-") ? "" : "\u00a0"}
            </motion.span>
          </span>
        ))}
      </h1>
    );
  }
  let k = 0;
  return (
    <h1 className={`font-display flex flex-wrap leading-[0.95] font-black ${size} ${tv ? "" : "justify-center"}`} aria-label={text}>
      {wordsOf(text).map((word, wi) => (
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
          {!word.endsWith("-") && <span className="inline-block w-[0.3em]" />}
        </span>
      ))}
    </h1>
  );
}
