import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MOODS } from "../lib/moods";
import { nextTrack, playTrack, prevTrack, setMusicSettings, toggleTrack, tracksOf, useMusicState, type MusicChoice } from "../lib/music";
import { setSfxVolume, sfx, sfxVolume } from "../lib/sfx";
import { BarIcon } from "./BarIcon";

const CHOICES: { id: MusicChoice; title: string; hint: string }[] = [
  { id: "auto", title: "Під гру", hint: "Кожна гра вмикає музику свого настрою" },
  ...MOODS,
  { id: "all", title: "Усе підряд", hint: "Усі треки впереміш" },
];

/** Кнопка звуку на ТВ: музика за настроєм, перелік треків, гучність музики й ефектів */
export function MusicButton() {
  const { settings } = useMusicState();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        className={`sticker-sm flex h-11 items-center gap-1.5 px-3 text-lg font-black transition hover:-translate-y-0.5 bg-night-2 ${settings.on ? "" : "opacity-60"}`}
        title="Музика й звуки"
        onClick={() => setOpen((o) => !o)}
        data-testid="music-button"
      >
        <BarIcon emoji="🎵" icon="music" />
        <span className="text-sm">{settings.on ? "Музика" : "Без музики"}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            className="card absolute top-14 right-0 z-50 flex max-h-[calc(100dvh-7rem)] w-[400px] flex-col gap-3 p-4 text-left"
            data-testid="music-panel"
          >
            <SoundPanel />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SoundPanel() {
  const { settings, track, set, canBack } = useMusicState();
  const [fx, setFx] = useState(sfxVolume());
  const list = tracksOf(set);
  const mood = MOODS.find((m) => m.id === set);
  const kept = list.filter((t) => !settings.off.includes(t.file)).length;
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-xl font-black">Музика й звуки</div>
        <label className="flex items-center gap-2 text-sm font-bold">
          Музика
          <input type="checkbox" className="h-5 w-5 accent-sun" checked={settings.on} onChange={(e) => setMusicSettings({ on: e.target.checked })} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Slider label="Музика" value={settings.volume} onChange={(v) => setMusicSettings({ volume: v })} />
        <Slider
          label="Ефекти"
          value={fx}
          onChange={(v) => {
            setFx(v);
            setSfxVolume(v);
          }}
          onDone={() => sfx.ding()}
        />
      </div>
      {settings.on && (
        <>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Настрій музики">
            {CHOICES.map((c) => (
              <button
                key={c.id}
                role="radio"
                aria-checked={settings.choice === c.id}
                title={c.hint}
                data-testid={`mood-${c.id}`}
                onClick={() => setMusicSettings({ choice: c.id })}
                className={`rounded-lg border-2 border-ink px-2.5 py-1 text-sm font-black transition ${settings.choice === c.id ? "bg-sun text-ink" : "bg-night-2 hover:-translate-y-0.5"}`}
              >
                {c.title}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-xl border-2 border-ink bg-night-2 p-2">
            <div className="min-w-0 flex-1 px-1">
              <div className="truncate font-black" data-testid="now-playing">
                {track?.title ?? "Тиша"}
              </div>
              <div className="truncate text-xs font-bold text-cream/60">
                {track?.author}
                {settings.choice === "auto" && mood && ` · зараз ${mood.title.toLowerCase()}`}
              </div>
            </div>
            <Transport label="Попередній трек" dim={!canBack} onClick={prevTrack} path="M9 1 L3.5 5 L9 9 Z M1.5 1 H3 V9 H1.5 Z" />
            <Transport label="Наступний трек" onClick={nextTrack} path="M1 1 L6.5 5 L1 9 Z M7 1 H8.5 V9 H7 Z" testId="music-next" />
          </div>
          <ul className="-mr-2 flex min-h-24 flex-col overflow-y-auto pr-2" data-testid="track-list">
            {list.map((t) => {
              const off = settings.off.includes(t.file);
              const now = t === track;
              return (
                <li key={t.file} aria-current={now || undefined} className={`flex items-center gap-2 border-b border-cream/10 last:border-b-0 ${now ? "border-l-4 border-l-sun bg-cream/8 pl-2" : ""}`}>
                  <button className={`min-w-0 flex-1 truncate py-1.5 text-left text-sm hover:underline ${now ? "font-black" : "font-bold"} ${off ? "text-cream/35 line-through" : ""}`} title={`Увімкнути: ${t.title}, ${t.author}`} onClick={() => playTrack(t)}>
                    {t.title} <span className="text-cream/50">· {t.author}</span>
                  </button>
                  <button
                    className="shrink-0 rounded-md px-2 py-0.5 text-xs font-black text-cream/60 hover:text-cream disabled:opacity-30"
                    disabled={!off && kept <= 1}
                    title={off ? "Повернути в ефір" : "Не грати цей трек"}
                    onClick={() => toggleTrack(t.file)}
                  >
                    {off ? "Повернути" : "Прибрати"}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="text-xs font-bold text-cream/50">Музика з OpenGameArt.org, ліцензія CC0. Під голос ведучого вона стихає.</p>
    </>
  );
}

function Slider({ label, value, onChange, onDone }: { label: string; value: number; onChange: (v: number) => void; onDone?: () => void }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-bold text-cream/70">
      {label}: {Math.round(value * 100)}%
      <input type="range" min={0} max={1} step={0.05} value={value} aria-label={`Гучність: ${label.toLowerCase()}`} onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onDone} onKeyUp={onDone} className="w-full accent-sun" />
    </label>
  );
}

function Transport({ label, path, onClick, dim, testId }: { label: string; path: string; onClick: () => void; dim?: boolean; testId?: string }) {
  return (
    <button className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-cream text-ink ${dim ? "opacity-50" : ""}`} aria-label={label} title={label} onClick={onClick} data-testid={testId}>
      <svg viewBox="0 0 10 10" width={14} height={14} aria-hidden>
        <path d={path} fill="currentColor" />
      </svg>
    </button>
  );
}
