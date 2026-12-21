import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GAMES, GAME_CATEGORIES, resolveMode, type GameCategoryId, type GameInfo } from "@vechirka/shared";
import { sfx } from "../lib/sfx";
import { plural } from "./GameCard";
import { useStrict } from "../lib/theme";

/** Колір розділу каталогу */
export const CATEGORY_COLORS: Record<GameCategoryId, string> = {
  laugh: "var(--color-pink)",
  quiz: "var(--color-sun)",
  words: "var(--color-sky)",
  joystick: "var(--color-mint)",
};

export const gameColor = (g: GameInfo) => CATEGORY_COLORS[g.category];

/** Чи можна грати цією компанією */
export const fits = (g: GameInfo, count: number) => g.available && count >= g.minPlayers && count <= g.maxPlayers;

/** Чому гра не підходить — коротко, для плитки */
function unfitText(g: GameInfo, count: number) {
  if (!g.available) return "скоро";
  if (count < g.minPlayers) return `від ${g.minPlayers} ${plural(g.minPlayers, "гравця", "гравців", "гравців")}`;
  return `до ${g.maxPlayers} гравців`;
}

export type Tab = GameCategoryId | "all";

export function CategoryTabs({ value, onChange, count, fitOnly, size = "tv" }: { value: Tab; onChange: (t: Tab) => void; count: number; fitOnly: boolean; size?: "tv" | "phone" }) {
  const n = (c: Tab) => GAMES.filter((g) => (c === "all" || g.category === c) && (!fitOnly || fits(g, count))).length;
  const tabs: { id: Tab; emoji: string; title: string }[] = [{ id: "all", emoji: "✨", title: "Усі" }, ...GAME_CATEGORIES.map((c) => ({ id: c.id, emoji: c.emoji, title: c.title }))];
  return (
    <div className={`flex gap-2 ${size === "phone" ? "-mx-4 overflow-x-auto px-4 pb-1" : "flex-wrap"}`} role="tablist">
      {tabs.map((t) => {
        const on = value === t.id;
        const color = t.id === "all" ? "var(--color-cream)" : CATEGORY_COLORS[t.id];
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            data-testid={`tab-${t.id}`}
            onClick={() => {
              sfx.pop();
              onChange(t.id);
            }}
            style={on ? { background: color } : undefined}
            className={`sticker-sm flex shrink-0 items-center gap-1.5 font-black whitespace-nowrap transition ${size === "phone" ? "px-3 py-1.5 text-sm" : "px-4 py-2 text-base"} ${
              on ? `text-ink ${t.id === "all" ? "tab-all-on" : ""}` : "bg-night-2 text-cream/80 hover:bg-night-3"
            }`}
          >
            <span className={`deco ${size === "phone" ? "text-base" : "text-xl"}`}>{t.emoji}</span>
            {size === "phone" && t.id !== "all" ? t.title.split(" ")[0] : t.title}
            <span className={`rounded-full px-1.5 text-xs ${on ? "bg-ink/15" : "bg-black/25"}`}>{n(t.id)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function GameTile({
  game,
  count,
  selected,
  flash,
  onSelect,
  size = "tv",
}: {
  game: GameInfo;
  count: number;
  selected: boolean;
  /** Підсвітка під час «🎲 Навмання» */
  flash?: boolean;
  onSelect?: () => void;
  size?: "tv" | "phone";
}) {
  const color = gameColor(game);
  const ok = fits(game, count);
  const lit = selected || flash;
  const strict = useStrict();
  return (
    <motion.button
      layout="position"
      type="button"
      onClick={onSelect}
      disabled={!onSelect}
      data-game={game.id}
      animate={{ scale: flash ? 1.06 : selected ? 1.03 : 1 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      style={{ background: lit ? color : undefined }}
      className={`sticker group relative flex w-full flex-col gap-2 text-left ${size === "phone" ? "p-3" : "p-4"} ${
        lit ? "z-10 text-ink" : "bg-night-2 text-cream hover:-translate-y-1 hover:bg-night-3"
      } ${ok || lit ? "" : "opacity-55"} ${onSelect ? "cursor-pointer" : "cursor-default"}`}
    >
      {selected && <span className="sticker-sm absolute -top-3 -left-2 -rotate-6 bg-cream px-2 py-0.5 text-xs font-black text-ink">✔ ОБРАНО</span>}
      {game.fresh && !selected && (
        <motion.span
          animate={strict ? undefined : { rotate: [6, -4, 6] }}
          transition={{ repeat: Infinity, duration: 2.4 }}
          className="sticker-sm absolute -top-3 -right-2 bg-buoy px-2 py-0.5 text-xs font-black text-white"
        >
          НОВЕ
        </motion.span>
      )}
      <div className="flex items-center gap-3">
        <span
          className={`flex shrink-0 items-center justify-center rounded-2xl border-[3px] border-ink transition group-hover:rotate-[-8deg] ${size === "phone" ? "h-12 w-12 text-3xl" : "h-14 w-14 text-4xl"}`}
          style={{ background: lit ? "var(--color-cream)" : color }}
        >
          {game.emoji}
        </span>
        <div className="min-w-0">
          <div className={`font-display leading-tight font-black ${size === "phone" ? "text-base" : "text-lg"}`}>{game.title}</div>
          <div className={`text-sm leading-snug ${lit ? "text-ink/70" : "text-cream/60"} ${size === "phone" ? "line-clamp-1" : "line-clamp-2"}`}>{game.tagline}</div>
        </div>
      </div>
      <div className={`mt-auto flex flex-wrap gap-1.5 text-xs font-bold ${lit ? "text-ink/80" : "text-cream/60"}`}>
        <span className="rounded-full bg-black/15 px-2 py-0.5">
          👥 {game.minPlayers}–{game.maxPlayers}
        </span>
        <span className="rounded-full bg-black/15 px-2 py-0.5">⏱ ~{game.minutes} хв</span>
        {!ok && <span className={`rounded-full px-2 py-0.5 ${lit ? "bg-ink/15" : "bg-buoy/80 text-white"}`}>{unfitText(game, count)}</span>}
      </div>
    </motion.button>
  );
}

/**
 * «🎲 Навмання»: підсвітка біжить по іграх, що підходять компанії, сповільнюється й зупиняється.
 * Повертає id підсвіченої гри (поки біжить) і запуск.
 */
export function useRandomPick(count: number, onPick: (id: string) => void) {
  const [flash, setFlash] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  function spin(pool?: GameInfo[]) {
    if (flash) return;
    const list = (pool ?? GAMES).filter((g) => fits(g, count));
    const candidates = list.length ? list : GAMES.filter((g) => g.available);
    if (!candidates.length) return;
    const final = candidates[Math.floor(Math.random() * candidates.length)];
    // ~18 кроків, що дедалі повільнішають; останній — на обраній грі
    let t = 0;
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      const g = i === steps - 1 ? final : candidates[Math.floor(Math.random() * candidates.length)];
      t += 50 + i * i * 1.6;
      timers.current.push(
        setTimeout(() => {
          setFlash(g.id);
          if (i === steps - 1) {
            sfx.ding();
            onPick(g.id);
            timers.current.push(setTimeout(() => setFlash(null), 700));
          } else sfx.tick();
        }, t),
      );
    }
  }
  return { flash, spin, spinning: !!flash };
}

/** Каталог: вкладки, «лише для нас», навмання і плитки, згруповані за розділами */
export function GameCatalog({
  selected,
  count,
  onSelect,
  extra,
  size = "tv",
}: {
  selected: string;
  count: number;
  onSelect?: (id: string) => void;
  /** Додаткові перемикачі праворуч (18+) */
  extra?: React.ReactNode;
  size?: "tv" | "phone";
}) {
  const [tab, setTab] = useState<Tab>("all");
  const [fitOnly, setFitOnly] = useState(false);
  const { flash, spin, spinning } = useRandomPick(count, (id) => onSelect?.(id));
  const visible = (c: GameCategoryId) => GAMES.filter((g) => g.category === c && (!fitOnly || fits(g, count)));
  const cats = GAME_CATEGORIES.filter((c) => (tab === "all" || tab === c.id) && visible(c.id).length);
  const phone = size === "phone";

  return (
    <div className="flex flex-col gap-4">
      <div className={`flex gap-3 ${phone ? "flex-col" : "flex-wrap items-center justify-between"}`}>
        <CategoryTabs value={tab} onChange={setTab} count={count} fitOnly={fitOnly} size={size} />
        <div className={`flex items-center gap-2 ${phone ? "justify-between" : ""}`}>
          <button
            type="button"
            role="switch"
            aria-checked={fitOnly}
            data-testid="fit-only"
            onClick={() => setFitOnly((v) => !v)}
            className={`sticker-sm px-3 py-1.5 text-sm font-black transition ${fitOnly ? "bg-mint text-ink" : "bg-night-2 text-cream/70 hover:bg-night-3"}`}
          >
            👥 Лише для {count || 1}
          </button>
          {onSelect && (
            <motion.button
              type="button"
              data-testid="random-game"
              disabled={spinning}
              onClick={() => spin(GAMES.filter((g) => tab === "all" || g.category === tab))}
              whileTap={{ scale: 0.9 }}
              className="sticker-sm bg-grape px-3 py-1.5 text-sm font-black text-cream disabled:opacity-60"
            >
              <motion.span className="deco inline-block" animate={spinning ? { rotate: 360 } : { rotate: 0 }} transition={spinning ? { repeat: Infinity, duration: 0.5, ease: "linear" } : {}}>
                🎲
              </motion.span>{" "}
              Навмання
            </motion.button>
          )}
          {extra}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {cats.map((c) => (
          <motion.section key={c.id} layout="position" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-col gap-3">
            <div className="flex items-baseline gap-3">
              <h3 className={`font-display flex items-center gap-2 font-black ${phone ? "text-base" : "text-xl"}`}>
                <span className="grid h-8 w-8 place-items-center rounded-xl border-2 border-ink text-lg" style={{ background: CATEGORY_COLORS[c.id] }}>
                  {c.emoji}
                </span>
                {c.title}
              </h3>
              {!phone && <span className="text-sm font-bold text-cream/50">{c.blurb}</span>}
            </div>
            <div className={`grid gap-4 ${phone ? "grid-cols-1 gap-3" : "grid-cols-2 xl:grid-cols-3"}`}>
              {visible(c.id).map((g) => (
                <GameTile key={g.id} game={g} count={count} size={size} selected={selected === g.id} flash={flash === g.id} onSelect={onSelect && !spinning ? () => onSelect(g.id) : undefined} />
              ))}
            </div>
          </motion.section>
        ))}
      </AnimatePresence>
      {!cats.length && <div className="py-8 text-center font-bold text-cream/50">Для такої компанії тут нічого немає — гляньте інші розділи 🙂</div>}
    </div>
  );
}

/** Вибір режиму гри (якщо в гри їх кілька): ведучий і VIP перемикають, решта бачить обраний */
export function ModePicker({
  game,
  mode,
  onPick,
  size = "tv",
}: {
  game: GameInfo;
  mode: string | undefined;
  onPick?: (id: string) => void;
  size?: "tv" | "phone";
}) {
  const modes = game.modes ?? [];
  if (modes.length < 2) return null;
  const current = resolveMode(game, mode);
  const active = modes.find((m) => m.id === current)!;
  const tv = size === "tv";
  return (
    <div className="flex flex-col gap-1.5" data-testid="mode-picker">
      <div className={`flex flex-wrap gap-2 ${tv ? "" : "justify-center"}`} role="radiogroup" aria-label="Режим гри">
        {modes.map((m) => {
          const on = m.id === current;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={!onPick}
              data-testid={`mode-${m.id}`}
              onClick={() => onPick?.(m.id)}
              className={`rounded-full border-[3px] border-ink font-black transition-transform ${tv ? "px-3 py-1 text-sm" : "px-3 py-1.5 text-sm"} ${
                on ? "scale-105 bg-sun text-ink" : "bg-night-3 text-cream/70"
              } ${onPick ? "cursor-pointer active:scale-95" : "cursor-default"}`}
            >
              {m.emoji} {m.title}
            </button>
          );
        })}
      </div>
      <span className={`text-sm leading-snug text-cream/70 ${tv ? "" : "text-center"}`}>{active.text}</span>
    </div>
  );
}
