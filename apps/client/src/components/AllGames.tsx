import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { motion } from "framer-motion";
import { GAME_CATEGORIES, type GameInfo } from "@vechirka/shared";
import { useFace, useGames } from "../lib/face";
import { sfx } from "../lib/sfx";
import { useStrict } from "../lib/theme";
import { CoverScene, coverOf, patternCss } from "./covers/Cover";
import { plural } from "./GameCard";
import { CATEGORY_COLORS, CategoryTabs, PickerTools, fits, unfitText, type Tab, type useRandomPick } from "./GamePicker";

const gamesWord = (n: number) => `${n} ${plural(n, "гра", "гри", "ігор")}`;

/** Картка перед полицею: відкриває перелік усіх ігор. Не гортається разом із постерами */
export function AllGamesCard({ onOpen, ref }: { onOpen: () => void; ref?: Ref<HTMLButtonElement> }) {
  const games = useGames();
  // Дванадцять обкладинок із різних розділів, а не перші підряд
  const tiles = Array.from({ length: 12 }, (_, i) => games[Math.floor((i * games.length) / 12)]);
  return (
    <button ref={ref} type="button" onClick={onOpen} aria-haspopup="dialog" data-testid="all-games" className="poster relative aspect-[3/4] h-[var(--poster-h)] shrink-0 text-left">
      <span className="sticker poster-frame @container relative block h-full w-full overflow-hidden bg-[#1d1230]">
        <span className="grid grid-cols-3 gap-[2cqw] p-[2cqw]" aria-hidden>
          {tiles.map((g, i) => (
            <span key={i} className="block aspect-square overflow-hidden rounded-[3cqw]" style={{ background: coverOf(g).bg }}>
              <CoverScene game={g} className="block h-full w-full" />
            </span>
          ))}
        </span>
        <span className="absolute inset-x-0 bottom-0 flex flex-col px-[7cqw] pt-[24cqw] pb-[6cqw] text-[#fff8ec]" style={{ background: "linear-gradient(to top, #1d1230 58%, transparent)" }}>
          <span className="font-display text-[14cqw] leading-[1.02] font-black">Усі ігри</span>
          <span className="text-[max(11px,8.5cqw)] leading-tight font-bold opacity-80">{gamesWord(games.length)} на одному екрані</span>
        </span>
      </span>
    </button>
  );
}

const GAP = 12;
interface Grid {
  cols: number;
  w: number;
  h: number;
  /** Плитки не вміщаються на екран: гортаємо */
  scroll: boolean;
}
/** Найбільші плитки, за яких увесь перелік видно без прокрутки */
function layout(n: number, W: number, H: number): Grid {
  let best: Grid = { cols: 1, w: 0, h: 0, scroll: false };
  for (let cols = 1; cols <= 14; cols++) {
    const w = Math.min(340, (W - GAP * (cols - 1)) / cols);
    const rows = Math.ceil(n / cols);
    const h = Math.min(w * 0.8, (H - GAP * (rows - 1)) / rows);
    if (Math.min(w, h * 1.6) > Math.min(best.w, best.h * 1.6)) best = { cols, w, h, scroll: false };
  }
  if (best.w >= 110 && best.h >= 64) return best;
  const cols = Math.max(2, Math.floor((W + GAP) / 175));
  const w = (W - GAP * (cols - 1)) / cols;
  return { cols, w, h: w * 0.72, scroll: true };
}

/** Перелік усіх ігор на весь екран: одним поглядом, без гортання. Обрана гра одразу повертає в лобі */
export function AllGames({
  selected,
  count,
  onSelect,
  onClose,
  random,
  fitOnly,
  setFitOnly,
  extra,
}: {
  selected: string;
  count: number;
  onSelect: (id: string) => void;
  onClose: () => void;
  random: ReturnType<typeof useRandomPick>;
  fitOnly: boolean;
  setFitOnly: (v: boolean) => void;
  extra?: React.ReactNode;
}) {
  const games = useGames();
  const strict = useStrict();
  const [tab, setTab] = useState<Tab>("all");
  const [over, setOver] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });

  const cats = GAME_CATEGORIES.filter((c) => tab === "all" || tab === c.id)
    .map((c) => ({ ...c, games: games.filter((g) => g.category === c.id && (!fitOnly || fits(g, count))) }))
    .filter((c) => c.games.length);
  const heads = tab === "all" ? cats.length : 0;
  const total = cats.reduce((n, c) => n + c.games.length, 0);
  const grid = layout(total + heads, area.w, area.h);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setArea({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Фокус одразу на обраній грі, щоб пульт і клавіатура працювали без миші
  const ready = area.w > 0;
  useEffect(() => {
    if (!ready) return;
    const r = root.current!;
    (r.querySelector<HTMLElement>(`[data-game="${selected}"]`) ?? r.querySelector<HTMLElement>("[data-game]"))?.focus({ preventScroll: false });
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // Гру обрали тут, «Навмання» чи з телефона VIP: далі дивимось на афішу
  const before = useRef(selected);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (selected === before.current) return;
    before.current = selected;
    if (!random.spinning) close.current();
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  // «Навмання» спершу показує, на чому зупинилося. Могла випасти й та сама гра
  const wasSpinning = useRef(random.spinning);
  useEffect(() => {
    if (wasSpinning.current && !random.spinning) close.current();
    wasSpinning.current = random.spinning;
  }, [random.spinning]);

  function onKeyDown(e: KeyboardEvent) {
    const r = root.current!;
    const at = document.activeElement as HTMLElement;
    if (e.key === "Escape") {
      e.preventDefault();
      return onClose();
    }
    if (e.key === "Tab") {
      // Фокус не тікає під перелік
      const all = [...r.querySelectorAll<HTMLElement>("button:not(:disabled)")];
      const end = e.shiftKey ? all[0] : all[all.length - 1];
      if (at === end || !r.contains(at)) {
        e.preventDefault();
        (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
      }
      return;
    }
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (!dir) return;
    e.preventDefault();
    const [dx, dy] = dir;
    // Центри без зсуву від наведення: беремо місце в сітці, а не те, що намальовано
    const mid = (b: HTMLElement) => ({ x: b.offsetLeft + b.offsetWidth / 2, y: b.offsetTop + b.offsetHeight / 2 });
    const tiles = [...r.querySelectorAll<HTMLElement>("[data-game]")];
    if (!at.dataset.game) return tiles[0]?.focus();
    const from = mid(at);
    let to: HTMLElement | null = null;
    let min = Infinity;
    for (const b of tiles) {
      const p = mid(b);
      const along = (p.x - from.x) * dx + (p.y - from.y) * dy;
      const aside = Math.abs((p.x - from.x) * dy) + Math.abs((p.y - from.y) * dx);
      if (along > 4 && along + aside * 4 < min) {
        min = along + aside * 4;
        to = b;
      }
    }
    // Кінець рядка: далі йде початок наступного
    if (dx && (!to || Math.abs(mid(to).y - from.y) > 4)) to = tiles[tiles.indexOf(at) + dx] ?? null;
    to?.focus();
    to?.scrollIntoView({ block: "nearest" });
  }

  const shown = games.find((g) => g.id === (random.flash ?? over ?? selected));
  return (
    <motion.div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Усі ігри"
      data-testid="all-games-screen"
      onKeyDown={onKeyDown}
      className="fixed inset-0 z-[62] flex flex-col gap-3 bg-night px-4 py-4 lg:px-[2.4vw] lg:py-[2.2vh]"
      initial={{ opacity: 0, scale: strict ? 1 : 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.14 } }}
      transition={{ duration: 0.2, ease: "easeOut" }}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-display text-2xl leading-none font-black whitespace-nowrap xl:text-3xl">Усі ігри</h2>
        <CategoryTabs value={tab} onChange={setTab} count={count} fitOnly={fitOnly} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <PickerTools count={count} fitOnly={fitOnly} setFitOnly={setFitOnly} spinning={random.spinning} spin={() => random.spin(games.filter((g) => tab === "all" || g.category === tab))} extra={extra} />
          <button type="button" onClick={onClose} data-testid="all-games-close" className="sticker-sm bg-cream px-3 py-1.5 text-sm font-black whitespace-nowrap text-ink hover:brightness-95">
            ✕ Закрити
          </button>
        </div>
      </div>

      <div ref={box} className={`relative min-h-0 flex-1 ${grid.scroll ? "overflow-y-auto" : ""}`}>
        <div
          className={`grid content-center justify-center ${grid.scroll ? "" : "h-full"}`}
          style={{ gap: GAP, gridTemplateColumns: `repeat(${grid.cols}, ${grid.w}px)`, gridAutoRows: grid.h }}
          onPointerLeave={() => setOver(null)}
        >
          {ready &&
            cats.flatMap((c) => [
              ...(heads
                ? [
                    // Ключ із приставкою: є ігри з такими самими id, як у розділів
                    <div key={`head-${c.id}`} className="all-games-head @container flex flex-col justify-end rounded-xl px-[8%] py-[6%] text-ink" style={{ background: CATEGORY_COLORS[c.id] }} data-testid={`head-${c.id}`}>
                      <span className="font-display text-[clamp(12px,11cqw,26px)] leading-[1.05] font-black">{c.title}</span>
                      <span className="text-[clamp(11px,8.5cqw,18px)] leading-tight font-bold opacity-75">{gamesWord(c.games.length)}</span>
                    </div>,
                  ]
                : []),
              ...c.games.map((g) => (
                <Tile
                  key={g.id}
                  game={g}
                  count={count}
                  selected={selected === g.id}
                  flash={random.flash === g.id}
                  onOver={() => setOver(g.id)}
                  onSelect={
                    random.spinning
                      ? undefined
                      : () => {
                          sfx.pop();
                          if (g.id === selected) onClose();
                          else onSelect(g.id);
                        }
                  }
                />
              )),
            ])}
        </div>
        {!total && <div className="absolute inset-0 grid place-items-center text-xl font-bold text-cream/60">Для такої компанії тут нічого немає. Гляньте інші розділи</div>}
      </div>

      <About game={shown} />
    </motion.div>
  );
}

function Tile({ game: info, count, selected, flash, onSelect, onOver }: { game: GameInfo; count: number; selected: boolean; flash: boolean; onSelect?: () => void; onOver: () => void }) {
  const game = useFace(info);
  const c = coverOf(game);
  const ok = count < 2 || fits(game, count);
  const lit = selected || flash;
  const longest = Math.max(...game.title.split(/[ -]/).map((w) => w.length));
  const size = Math.min(10.5, 112 / Math.max(longest, 8), game.title.length > 24 ? 7.6 : game.title.length > 16 ? 8.8 : 99);
  const tag = selected ? "✔ Обрано" : !ok ? unfitText(game, count) : game.adultOnly ? "18+" : game.fresh ? "Нове" : null;
  return (
    <button
      type="button"
      onClick={onSelect}
      onPointerEnter={onOver}
      onFocus={onOver}
      disabled={!onSelect}
      data-game={game.id}
      aria-pressed={selected}
      aria-label={`${game.title}. ${game.tagline}`}
      className={`poster relative h-full w-full text-left ${lit ? "poster-lit" : ""}`}
    >
      <span className={`poster-frame @container relative block h-full w-full overflow-hidden rounded-xl border-[3px] border-ink ${ok || lit ? "" : "poster-off"}`} style={{ background: c.bg }}>
        <span className="absolute inset-0" style={patternCss(c.pattern, c.bg2, "50% 32%")} />
        <CoverScene game={game} fit="meet" className="absolute inset-x-0 top-0 h-[96%] w-full" />
        <span className="absolute inset-x-0 bottom-0 flex min-h-[46%] items-end px-[6cqw] pt-[13cqw] pb-[4.5cqw]" style={{ background: `linear-gradient(to top, ${c.deep} 52%, transparent)` }}>
          <span className="font-display leading-[1.02] font-black text-[#fff8ec]" style={{ fontSize: `${size}cqw` }}>
            {game.title}
          </span>
        </span>
      </span>
      {tag && (
        <span className={`absolute top-1 left-1 rounded-md border-2 border-ink px-1.5 text-[11px] leading-[1.35] font-black whitespace-nowrap ${selected ? "bg-sun text-ink" : !ok ? "bg-night-2 text-cream" : "bg-buoy text-white"}`}>{tag}</span>
      )}
    </button>
  );
}

/** Рядок унизу: про що гра, на яку зараз дивимось */
function About({ game: info }: { game: GameInfo | undefined }) {
  const game = useFace(info);
  return (
    <div className="flex h-[3.4rem] shrink-0 items-center gap-4 overflow-hidden" data-testid="all-games-about">
      {game ? (
        <>
          <div className="min-w-0 flex-1 leading-tight">
            <span className="font-display text-lg font-black">{game.title}</span>
            <span className="line-clamp-1 text-base font-semibold text-cream/75">{game.tagline}</span>
          </div>
          <div className="shrink-0 text-right text-base leading-tight font-bold text-cream/75">
            {game.minPlayers}–{game.maxPlayers} гравців
            <br />
            близько {game.minutes} хв
          </div>
        </>
      ) : (
        <span className="text-base font-semibold text-cream/60">Натисніть на гру, і вона чекатиме в лобі на старт</span>
      )}
    </div>
  );
}
