import { useFace, useGames } from "../lib/face";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GAME_CATEGORIES, type GameInfo } from "@vechirka/shared";
import { CATEGORY_COLORS, CategoryTabs, ModePicker, PickerTools, PosterButton, fits, type Tab, type useRandomPick } from "./GamePicker";
import { CoverScene, coverOf, patternCss } from "./covers/Cover";
import { useStrict } from "../lib/theme";
import { sfx } from "../lib/sfx";
import { TIPS } from "../lib/quips";
import { AllGames, AllGamesCard } from "./AllGames";

/** Поки гру не обрано, афіша сама гортає ігри, що підходять компанії */
const ATTRACT_MS = 6500;

export function useAttract(active: boolean, count: number): GameInfo {
  const [i, setI] = useState(() => Math.floor(Math.random() * 100));
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setI((x) => x + 1), ATTRACT_MS);
    return () => clearInterval(t);
  }, [active]);
  const games = useGames();
  const pool = games.filter((g) => fits(g, Math.max(count, 3)));
  // Крок 7 розкидає сусідні ігри: поруч не йтимуть дві з одного розділу
  return pool[(i * 7) % pool.length] ?? games[0];
}

interface HeroProps {
  game: GameInfo;
  /** idle — афіша-спокуса, spin — біжить «Навмання», picked — гру обрано */
  status: "idle" | "spin" | "picked";
  count: number;
  adult: boolean;
  mode: string | undefined;
  blocker: string | null;
  onMode: (id: string) => void;
  onStart: () => void;
  onPick: () => void;
  /** «Скільки ще не грали» — поруч із кнопкою старту, замість «усі в зборі» */
  memory?: React.ReactNode;
}

/** Велика афіша: жива обкладинка на всю ширину, назва, режими й кнопка старту */
export function Hero({ game: info, status, count, adult, mode, blocker, onMode, onStart, onPick, memory }: HeroProps) {
  const game = useFace(info);
  const strict = useStrict();
  const c = coverOf(game);
  const cat = GAME_CATEGORIES.find((x) => x.id === game.category);
  const picked = status === "picked";
  const spin = status === "spin";
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const len = game.title.length;
  const size = len <= 12 ? "clamp(2.2rem, 20cqh, 6.5rem)" : len <= 22 ? "clamp(1.9rem, 13.5cqh, 4.8rem)" : "clamp(1.6rem, 11cqh, 3.7rem)";

  // Поки крутиться «Навмання», шар один і той самий: назва й малюнок змінюються разом, без черги анімацій
  const layer = spin ? "spin" : game.id;

  return (
    <section
      className="hero sticker relative isolate min-h-[360px] overflow-hidden text-[#fff8ec] lg:min-h-0"
      // На афіші завжди світлий текст на темному тоні обкладинки — і в світлих темах теж
      style={{ "--color-cream": "#fff8ec", "--color-night-3": `color-mix(in srgb, ${c.deep} 60%, #000)`, "--color-night": c.deep } as React.CSSProperties}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={layer}
          className="absolute inset-0"
          // Обидві властивості завжди в обох станах: якщо тему змінять посеред показу, афіша не «сховається»
          initial={spin || strict ? { opacity: 0, clipPath: "circle(130% at 74% 50%)" } : { opacity: 1, clipPath: "circle(0% at 74% 50%)" }}
          animate={{ opacity: 1, clipPath: "circle(130% at 74% 50%)" }}
          exit={{ opacity: 0.99, transition: { duration: 0.6 } }}
          transition={{ duration: spin ? 0.05 : strict ? 0.35 : 0.6, ease: [0.3, 0, 0.2, 1] }}
          style={{ background: c.bg }}
        >
          <div className="absolute inset-0" style={patternCss(c.pattern, c.bg2, "74% 48%")} />
          <motion.div
            className="absolute inset-y-0 right-[2%] flex w-[48%] items-center justify-center"
            initial={spin ? false : { x: strict ? 0 : 90, scale: strict ? 1 : 0.8, opacity: strict ? 0 : 1 }}
            animate={{ x: 0, scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 170, damping: 16, delay: 0.08 }}
          >
            <CoverScene game={game} live fit="meet" className="h-[116%] w-full translate-y-[7%] overflow-visible" />
          </motion.div>
          <div className="absolute inset-0" style={{ background: `linear-gradient(98deg, ${c.deep} 36%, color-mix(in srgb, ${c.deep} 72%, transparent) 50%, transparent 66%)` }} />
        </motion.div>
      </AnimatePresence>

      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={`${layer}-${status}`}
          data-testid={picked ? "selected-bill" : "hero"}
          data-hero={game.id}
          className="relative flex h-full w-[60%] flex-col justify-center gap-[3cqh] px-[3vw] py-[2cqh]"
          initial={spin ? false : { x: -36, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: "none", transition: { duration: 0.12 } }}
          transition={{ duration: 0.35, delay: spin ? 0 : 0.12, ease: [0.2, 0.7, 0.2, 1] }}
        >
          <div className="flex flex-wrap items-center gap-2 text-sm font-black">
            {picked && cat ? (
              <span className="rounded-full border-2 border-ink px-2.5 py-0.5 text-ink" style={{ background: CATEGORY_COLORS[game.category] }}>
                {cat.title}
              </span>
            ) : (
              <span className="rounded-full border-2 border-ink bg-sun px-2.5 py-0.5 text-ink">{spin ? "Крутимо…" : "Що граємо?"}</span>
            )}
            <span className="rounded-full bg-black/35 px-2.5 py-0.5">
              👥 {game.minPlayers}–{game.maxPlayers}
            </span>
            <span className="rounded-full bg-black/35 px-2.5 py-0.5">⏱ ~{game.minutes} хв</span>
            {adult && <span className="rounded-full bg-buoy px-2.5 py-0.5 text-white">🔞 18+</span>}
          </div>
          <h2 className="font-display leading-[0.98] font-black text-balance" style={{ fontSize: size }}>
            {game.title}
          </h2>
          <p className={`${picked && (game.modes?.length ?? 0) > 1 ? "hero-tight" : ""} max-w-[62ch] shrink-0 leading-snug font-semibold text-[#fff8ec]/85 ${game.modes ? "line-clamp-2" : "line-clamp-3"}`} style={{ fontSize: "clamp(0.95rem, 1.9vh, 1.25rem)" }}>
            {picked ? (
              <>
                {/* На невисокій афіші замість опису — один рядок-гасло, щоб кнопка завжди вміщалась */}
                <span className="hero-full">{game.description}</span>
                <span className="hero-short">{game.tagline}</span>
              </>
            ) : (
              game.tagline
            )}
          </p>
          {picked && (game.modes?.length ?? 0) > 1 && <ModePicker game={game} mode={mode} onPick={onMode} />}
          <div className="mt-[0.4vh] flex items-center gap-4">
            {picked ? (
              <>
                <motion.button
                  className="btn-primary font-display shrink-0 px-8 py-[clamp(0.6rem,3.6cqh,1.2rem)] text-2xl whitespace-nowrap"
                  disabled={!!blocker}
                  onClick={onStart}
                  animate={blocker || strict ? {} : { scale: [1, 1.04, 1] }}
                  transition={{ repeat: Infinity, duration: 1.6 }}
                >
                  Почати гру ▶
                </motion.button>
                {!blocker && memory ? memory : <span className="text-base leading-tight font-bold text-[#fff8ec]/85">{blocker ?? `${count} в зборі, можна починати!`}</span>}
              </>
            ) : (
              <>
                <button className="btn-primary font-display shrink-0 px-7 py-[1.3vh] text-xl whitespace-nowrap" disabled={spin} onClick={onPick} data-testid="hero-pick">
                  Обрати цю
                </button>
                <span className="line-clamp-2 max-w-[42ch] text-base leading-tight font-semibold text-[#fff8ec]/70">{tip}</span>
              </>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
      {status === "idle" && !strict && (
        <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/25">
          <motion.div key={game.id} className="h-full origin-left bg-sun" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: ATTRACT_MS / 1000, ease: "linear" }} />
        </div>
      )}
    </section>
  );
}

/** Полиця постерів під афішею: картка «Усі ігри», вкладки, стрілки, колесо миші й клавіші ← → */
export function Shelf({
  selected,
  count,
  onSelect,
  random,
  extra,
}: {
  selected: string;
  count: number;
  onSelect: (id: string) => void;
  random: ReturnType<typeof useRandomPick>;
  extra?: React.ReactNode;
}) {
  const games = useGames();
  const [tab, setTab] = useState<Tab>("all");
  const [fitOnly, setFitOnly] = useState(false);
  const [all, setAll] = useState(false);
  const card = useRef<HTMLButtonElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: true });
  const cats = GAME_CATEGORIES.filter((c) => tab === "all" || tab === c.id)
    .map((c) => ({ ...c, games: games.filter((g) => g.category === c.id && (!fitOnly || fits(g, count))) }))
    .filter((c) => c.games.length);
  const shown = cats.flatMap((c) => c.games.map((g) => g.id)).join();

  const measure = () => {
    const r = rail.current;
    if (r) setEdge({ left: r.scrollLeft > 8, right: r.scrollLeft + r.clientWidth < r.scrollWidth - 8 });
  };
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [shown]);

  // Обрана гра (з телефона чи клавішами) і підсвітка «Навмання» самі виїжджають у центр полиці
  const focus = random.flash ?? selected;
  useEffect(() => {
    const r = rail.current;
    const el = focus ? r?.querySelector<HTMLElement>(`[data-game="${focus}"]`) : null;
    if (r && el) r.scrollTo({ left: el.offsetLeft - (r.clientWidth - el.clientWidth) / 2, behavior: "smooth" });
  }, [focus, tab]);

  // Колесо миші гортає полицю вбік (React вішає wheel пасивно, тож слухаємо самі)
  useEffect(() => {
    const r = rail.current;
    if (!r) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || r.scrollWidth <= r.clientWidth) return;
      e.preventDefault();
      r.scrollLeft += e.deltaY;
    };
    r.addEventListener("wheel", onWheel, { passive: false });
    return () => r.removeEventListener("wheel", onWheel);
  }, []);

  // Пульт або клавіатура: ← → переводять фокус між постерами, Enter обирає
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const r = rail.current;
      const at = document.activeElement as HTMLElement | null;
      const first = card.current;
      if (!r || !first || (at && at !== document.body && at !== first && !r.contains(at))) return;
      const row = [first, ...r.querySelectorAll<HTMLElement>("[data-game]")];
      const from = row.findIndex((b) => b === at || ((!at || at === document.body) && b.dataset.game === selected));
      const to = row[from < 0 ? 0 : Math.max(0, Math.min(row.length - 1, from + (e.key === "ArrowRight" ? 1 : -1)))];
      if (!to) return;
      e.preventDefault();
      to.focus({ preventScroll: true });
      if (to === first) return;
      r.scrollTo({ left: to.offsetLeft - (r.clientWidth - to.clientWidth) / 2, behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const page = (dir: 1 | -1) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section className="flex min-w-0 flex-col gap-1" data-testid="shelf">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <CategoryTabs value={tab} onChange={setTab} count={count} fitOnly={fitOnly} />
        <div className="flex items-center gap-2">
          <PickerTools
            count={count}
            fitOnly={fitOnly}
            setFitOnly={setFitOnly}
            spinning={random.spinning}
            spin={() => random.spin(games.filter((g) => tab === "all" || g.category === tab))}
            extra={extra}
          />
        </div>
      </div>
      <div className="-mx-2 flex" style={{ "--poster-h": "clamp(150px, 23.5vh, 300px)" } as React.CSSProperties}>
        <div className="shrink-0 pt-5 pb-4 pl-3">
          <AllGamesCard
            ref={card}
            onOpen={() => {
              sfx.pop();
              setAll(true);
            }}
          />
        </div>
        <div className="relative min-w-0 flex-1">
          <div ref={rail} onScroll={measure} data-left={edge.left} data-right={edge.right} className="shelf-rail no-scrollbar relative flex gap-7 overflow-x-auto px-3 pt-5 pb-4">
            {cats.map((c) => (
              <div key={c.id} className="flex gap-3.5">
                <div className="flex h-[var(--poster-h)] w-6 shrink-0 items-center justify-center rounded-full" style={{ background: CATEGORY_COLORS[c.id] }} title={c.blurb}>
                  <span className="rotate-180 text-[13px] font-black whitespace-nowrap text-ink [writing-mode:vertical-rl]">{c.title}</span>
                </div>
                {c.games.map((g) => (
                  <PosterButton
                    key={g.id}
                    game={g}
                    count={count}
                    selected={selected === g.id}
                    flash={random.flash === g.id}
                    onSelect={random.spinning ? undefined : () => onSelect(g.id)}
                    className="h-[var(--poster-h)]"
                  />
                ))}
              </div>
            ))}
            {!cats.length && <div className="grid h-[var(--poster-h)] w-full place-items-center font-bold text-cream/50">Для такої компанії тут нічого немає. Гляньте інші розділи 🙂</div>}
          </div>
          {(["left", "right"] as const).map(
            (side) =>
              edge[side] && (
                <button
                  key={side}
                  type="button"
                  onClick={() => page(side === "left" ? -1 : 1)}
                  aria-label={side === "left" ? "Гортати ліворуч" : "Гортати праворуч"}
                  className={`sticker-sm absolute top-1/2 z-10 grid h-14 w-11 -translate-y-1/2 pb-1 place-items-center bg-cream text-2xl font-black text-ink hover:brightness-95 ${side === "left" ? "left-0" : "right-0"}`}
                >
                  {side === "left" ? "‹" : "›"}
                </button>
              ),
          )}
        </div>
      </div>
      <AnimatePresence>
        {all && (
          <AllGames
            key="all"
            selected={selected}
            count={count}
            onSelect={onSelect}
            onClose={() => {
              setAll(false);
              card.current?.focus({ preventScroll: true });
            }}
            random={random}
            fitOnly={fitOnly}
            setFitOnly={setFitOnly}
            extra={extra}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
