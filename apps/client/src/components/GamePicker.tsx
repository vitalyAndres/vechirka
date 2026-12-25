import { useFace, useGames } from "../lib/face";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { GAME_CATEGORIES, resolveMode, type GameCategoryId, type GameInfo } from "@vechirka/shared";
import { sfx } from "../lib/sfx";
import { plural } from "./GameCard";
import { Poster } from "./covers/Cover";

/** Колір розділу каталогу */
export const CATEGORY_COLORS: Record<GameCategoryId, string> = {
  laugh: "var(--color-pink)",
  quiz: "var(--color-sun)",
  words: "var(--color-sky)",
  joystick: "var(--color-mint)",
};

/** Чи можна грати цією компанією */
export const fits = (g: GameInfo, count: number) => g.available && count >= g.minPlayers && count <= g.maxPlayers;

/** Чому гра не підходить — коротко, для плитки */
export function unfitText(g: GameInfo, count: number) {
  if (!g.available) return "скоро";
  if (count < g.minPlayers) return `від ${g.minPlayers} ${plural(g.minPlayers, "гравця", "гравців", "гравців")}`;
  return `до ${g.maxPlayers} гравців`;
}

export type Tab = GameCategoryId | "all";

export function CategoryTabs({ value, onChange, count, fitOnly, size = "tv" }: { value: Tab; onChange: (t: Tab) => void; count: number; fitOnly: boolean; size?: "tv" | "phone" }) {
  const games = useGames();
  const n = (c: Tab) => games.filter((g) => (c === "all" || g.category === c) && (!fitOnly || fits(g, count))).length;
  const tabs: { id: Tab; emoji: string; title: string }[] = [{ id: "all", emoji: "✨", title: "Усі" }, ...GAME_CATEGORIES.map((c) => ({ id: c.id, emoji: c.emoji, title: c.title }))];
  return (
    <div className={`flex gap-2 ${size === "phone" ? "no-scrollbar -mx-4 overflow-x-auto px-4 pb-1.5" : "flex-wrap"}`} role="tablist">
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
            className={`sticker-sm flex shrink-0 items-center gap-1.5 font-black whitespace-nowrap transition ${size === "phone" ? "px-3 py-1.5 text-sm" : "px-3 py-1.5 text-[15px]"} ${
              on ? `text-ink ${t.id === "all" ? "tab-all-on" : ""}` : "bg-night-2 text-cream/80 hover:bg-night-3"
            }`}
          >
            {size === "phone" && <span className="deco text-base">{t.emoji}</span>}
            {t.title.split(" ")[0].replace("Телефон-джойстик", "Джойстик")}
            <span className={`rounded-full px-1.5 text-xs ${size === "tv" ? "hidden min-[1500px]:inline" : ""} ${on ? "bg-ink/15" : "bg-black/25"}`}>{n(t.id)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Постер-кнопка: на полиці ТВ і в каталозі телефона */
export function PosterButton({
  game,
  count,
  selected,
  flash,
  onSelect,
  className = "",
}: {
  game: GameInfo;
  count: number;
  selected: boolean;
  /** Підсвітка під час «🎲 Навмання» */
  flash?: boolean;
  onSelect?: () => void;
  className?: string;
}) {
  const face = useFace(game);
  // Поки зайшло менше двох, рано казати «не підходить»: полиця лишається яскравою
  const ok = count < 2 || fits(game, count);
  const lit = selected || flash;
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!onSelect}
      data-game={game.id}
      aria-pressed={selected}
      aria-label={`${face.title}. ${face.tagline}`}
      className={`poster group/poster relative aspect-[3/4] shrink-0 text-left ${lit ? "poster-lit" : ""} ${className}`}
    >
      <span className={`sticker poster-frame block h-full w-full overflow-hidden ${ok || lit ? "" : "poster-off"}`}>
        <Poster game={game} />
      </span>
      {selected ? (
        <span className="sticker-sm absolute -top-2 left-1/2 -translate-x-1/2 bg-sun px-2 py-0.5 text-[11px] font-black whitespace-nowrap text-ink">✔ ОБРАНО</span>
      ) : !ok ? (
        <span className="sticker-sm absolute top-1.5 left-1.5 bg-night-2 px-2 py-0.5 text-[11px] font-black whitespace-nowrap text-cream">{unfitText(game, count)}</span>
      ) : (
        (game.fresh || game.adultOnly) && <span className="sticker-sm absolute top-1.5 left-1.5 -rotate-6 bg-buoy px-2 py-0.5 text-[11px] font-black text-white">{game.adultOnly ? "ЛИШЕ 18+" : "НОВЕ"}</span>
      )}
    </button>
  );
}

/**
 * «🎲 Навмання»: підсвітка біжить по іграх, що підходять компанії, сповільнюється й зупиняється.
 * Повертає id підсвіченої гри (поки біжить) і запуск.
 */
export function useRandomPick(count: number, onPick: (id: string) => void) {
  const games = useGames();
  const [flash, setFlash] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  function spin(pool?: GameInfo[]) {
    if (flash) return;
    const list = (pool ?? games).filter((g) => fits(g, count));
    const candidates = list.length ? list : games.filter((g) => g.available);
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

/** Перемикачі над іграми: «лише для нас» і «навмання» */
export function PickerTools({ count, fitOnly, setFitOnly, spin, spinning, extra }: { count: number; fitOnly: boolean; setFitOnly: (v: boolean) => void; spin?: () => void; spinning: boolean; extra?: React.ReactNode }) {
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={fitOnly}
        data-testid="fit-only"
        onClick={() => setFitOnly(!fitOnly)}
        className={`sticker-sm px-3 py-1.5 text-sm font-black whitespace-nowrap transition ${fitOnly ? "bg-mint text-ink" : "bg-night-2 text-cream/70 hover:bg-night-3"}`}
      >
        👥 Лише для {count || 1}
      </button>
      {spin && (
        <motion.button
          type="button"
          data-testid="random-game"
          disabled={spinning}
          onClick={spin}
          whileTap={{ scale: 0.9 }}
          className="sticker-sm bg-grape px-3 py-1.5 text-sm font-black whitespace-nowrap text-white disabled:opacity-60"
        >
          <motion.span className="deco inline-block" animate={spinning ? { rotate: 360 } : { rotate: 0 }} transition={spinning ? { repeat: Infinity, duration: 0.5, ease: "linear" } : {}}>
            🎲
          </motion.span>{" "}
          Навмання
        </motion.button>
      )}
      {extra}
    </>
  );
}

/** Каталог на телефоні: вкладки й полиці постерів, що гортаються вбік */
export function GameCatalog({ selected, count, onSelect }: { selected: string; count: number; onSelect: (id: string) => void }) {
  const [tab, setTab] = useState<Tab>("all");
  const [fitOnly, setFitOnly] = useState(false);
  const { flash, spin, spinning } = useRandomPick(count, onSelect);
  const games = useGames();
  const visible = (c: GameCategoryId) => games.filter((g) => g.category === c && (!fitOnly || fits(g, count)));
  const cats = GAME_CATEGORIES.filter((c) => (tab === "all" || tab === c.id) && visible(c.id).length);
  const poster = (g: GameInfo, className: string) => (
    <PosterButton key={g.id} game={g} count={count} selected={selected === g.id} flash={flash === g.id} onSelect={spinning ? undefined : () => onSelect(g.id)} className={className} />
  );

  return (
    <div className="flex flex-col gap-3">
      <CategoryTabs value={tab} onChange={setTab} count={count} fitOnly={fitOnly} size="phone" />
      <div className="flex items-center justify-between gap-2">
        <PickerTools count={count} fitOnly={fitOnly} setFitOnly={setFitOnly} spinning={spinning} spin={() => spin(games.filter((g) => tab === "all" || g.category === tab))} />
      </div>
      {cats.map((c) => (
        <section key={c.id} className="flex flex-col gap-1">
          <h3 className="font-display flex items-center gap-2 text-base font-black">
            <span className="h-4 w-4 rounded-full border-2 border-ink" style={{ background: CATEGORY_COLORS[c.id] }} />
            {c.title}
          </h3>
          {tab === "all" ? (
            <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pt-3 pb-3">{visible(c.id).map((g) => poster(g, "w-32 snap-center"))}</div>
          ) : (
            <div className="grid grid-cols-2 gap-3 pt-3">{visible(c.id).map((g) => poster(g, "w-full"))}</div>
          )}
        </section>
      ))}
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
  bare = false,
}: {
  game: GameInfo;
  mode: string | undefined;
  onPick?: (id: string) => void;
  size?: "tv" | "phone";
  /** Лише рядок кнопок, без пояснення */
  bare?: boolean;
}) {
  const modes = game.modes ?? [];
  if (modes.length < 2) return null;
  const current = resolveMode(game, mode);
  const active = modes.find((m) => m.id === current)!;
  const tv = size === "tv";
  return (
    <div className="flex flex-col gap-1.5" data-testid="mode-picker">
      <div className={bare ? "no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5" : `flex flex-wrap gap-2 ${tv ? "" : "justify-center"}`} role="radiogroup" aria-label="Режим гри">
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
              className={`shrink-0 rounded-full border-[3px] border-ink font-black whitespace-nowrap transition-transform ${tv ? "px-3 py-1 text-sm" : "px-3 py-1.5 text-sm"} ${
                on ? "scale-105 bg-sun text-ink" : "bg-night-3 text-cream/70"
              } ${onPick ? "cursor-pointer active:scale-95" : "cursor-default"}`}
            >
              {m.emoji} {m.title}
            </button>
          );
        })}
      </div>
      {!bare && <span className={`text-sm leading-snug text-cream/70 ${tv ? "" : "text-center"}`}>{active.text}</span>}
    </div>
  );
}
