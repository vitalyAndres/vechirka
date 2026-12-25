import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { THEMES, type ThemeInfo } from "@vechirka/shared";
import { setRoomTheme, useTheme } from "../lib/theme";
import { sfx } from "../lib/sfx";
import { BarIcon } from "./BarIcon";

/** Мініатюра теми: тло, картка й два акценти */
function Swatch({ t }: { t: ThemeInfo }) {
  const [bg, card, a, b] = t.swatch;
  return (
    <div className="relative h-14 w-full overflow-hidden rounded-lg border-2 border-ink" style={{ background: bg }}>
      <div className="absolute top-2 left-2 h-6 w-12 rounded-md border-2 border-ink" style={{ background: card }} />
      <div className="absolute top-3 left-16 h-3 w-8 rounded-sm" style={{ background: a }} />
      <div className="absolute bottom-2 left-16 h-3 w-5 rounded-sm" style={{ background: b }} />
      <span className="absolute right-1.5 bottom-0.5 text-2xl">{t.emoji}</span>
    </div>
  );
}

/** Вибір теми оформлення (ведучий або VIP): тема однакова на ТВ і всіх телефонах */
export function ThemeButton({ room, compact = false }: { room: Room; compact?: boolean }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const cur = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  return (
    <div ref={box} className="relative">
      <button
        className="sticker-sm flex h-11 items-center gap-1.5 bg-night-2 px-3 text-lg font-black transition hover:-translate-y-0.5"
        title="Тема оформлення"
        onClick={() => setOpen((o) => !o)}
        data-testid="theme-button"
      >
        <BarIcon emoji="🎨" icon="theme" />
        {!compact && <span className="text-sm">{cur.title}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            className={`card absolute top-14 z-50 flex w-[min(560px,92vw)] flex-col gap-3 p-4 text-left right-0`}
          >
            <div className="font-display text-xl font-black"><span className="deco">🎨 </span>Тема оформлення</div>
            <p className="text-sm text-cream/60">Змінюється одразу на екрані й на всіх телефонах.</p>
            {[
              { label: "Строгі", list: THEMES.filter((t) => t.strict) },
              { label: "Святкові", list: THEMES.filter((t) => !t.strict) },
            ].map((g) => (
              <div key={g.label} className="flex flex-col gap-1.5" role="radiogroup" aria-label={g.label}>
                <div className="text-xs font-black tracking-widest text-cream/50 uppercase">{g.label}</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {g.list.map((t) => {
                    const on = t.id === theme;
                    return (
                      <button
                        key={t.id}
                        role="radio"
                        aria-checked={on}
                        title={t.blurb}
                        data-testid={`theme-${t.id}`}
                        onClick={() => {
                          sfx.pop();
                          setRoomTheme(room, t.id);
                        }}
                        className={`flex flex-col gap-1.5 rounded-xl border-2 border-ink p-1.5 text-left transition ${on ? "bg-sun text-ink" : "bg-night-3 hover:-translate-y-0.5"}`}
                      >
                        <Swatch t={t} />
                        <span className="px-0.5 text-sm leading-tight font-black">{t.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="text-xs text-cream/50">{cur.emoji} {cur.blurb}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
