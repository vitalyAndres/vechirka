import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { nextTrack, setMusicSettings, TRACKS, useMusicState } from "../lib/music";

/** Кнопка фонової музики: увімкнути, гучність, наступний трек */
export function MusicButton() {
  const { settings, track } = useMusicState();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const t = TRACKS[track];

  return (
    <div ref={box} className="relative">
      <button
        className={`sticker-sm flex h-11 items-center gap-1.5 px-3 text-lg font-black transition hover:-translate-y-0.5 bg-night-2 ${settings.on ? "" : "opacity-60"}`}
        title="Фонова музика"
        onClick={() => setOpen((o) => !o)}
        data-testid="music-button"
      >
        🎵<span className="text-sm">{settings.on ? "Музика" : "Без музики"}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            className="card absolute top-14 right-0 z-50 flex w-[320px] flex-col gap-3 p-4 text-left"
          >
            <div className="font-display text-xl font-black">🎵 Фонова музика</div>
            <label className="flex items-center justify-between gap-3 font-bold">
              Грати музику
              <input type="checkbox" className="h-5 w-5 accent-sun" checked={settings.on} onChange={(e) => setMusicSettings({ on: e.target.checked })} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold text-cream/70">
              Гучність: {Math.round(settings.volume * 100)}%
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) => setMusicSettings({ volume: Number(e.target.value) })}
                className="accent-sun"
              />
            </label>
            {settings.on && t && (
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1 text-sm font-bold text-cream/70">
                  Зараз: <span className="text-cream">{t.title}</span> · {t.author}
                </div>
                <button className="btn-secondary px-3 py-1 text-sm" onClick={() => nextTrack()}>
                  ⏭
                </button>
              </div>
            )}
            <p className="text-xs font-bold text-cream/50">Треки з OpenGameArt.org, ліцензія CC0. Коли говорить ведучий, музика стихає.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
