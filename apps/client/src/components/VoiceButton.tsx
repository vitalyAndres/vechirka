import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { currentPersona, setVoiceSettings, speak, useVoice } from "../lib/speech";
import { PERSONAS } from "../lib/persona";

const sample = () => currentPersona().sample;

/** Кнопка озвучки ведучого з налаштуваннями (голос, швидкість) */
export function VoiceButton() {
  const { settings, voices, supported } = useVoice();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const available = supported && voices.length > 0;
  const active = available && settings.on;
  const current = voices.find((v) => v.voiceURI === settings.voice) ?? voices[0];

  return (
    <div ref={box} className="relative">
      <button
        className={`sticker-sm flex h-11 items-center gap-1.5 px-3 text-lg font-black transition hover:-translate-y-0.5 ${active ? "bg-night-2" : "bg-night-2 opacity-60"}`}
        title="Озвучка ведучого"
        onClick={() => setOpen((o) => !o)}
        data-testid="voice-button"
      >
        🗣️<span className="text-sm">{active ? "Голос" : "Без голосу"}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            className="card absolute top-14 right-0 z-50 flex w-[340px] flex-col gap-3 p-4 text-left"
          >
            <div className="font-display text-xl font-black">🗣️ Озвучка ведучого</div>
            {!available ? (
              <p className="text-sm font-bold text-tangerine">
                {supported
                  ? "У цього браузера немає українського голосу. Найкраще звучить Microsoft Edge (голоси Остап і Поліна), також підходить Chrome."
                  : "Цей браузер не вміє синтезувати мовлення. Спробуй Microsoft Edge або Chrome."}
              </p>
            ) : (
              <>
                <label className="flex items-center justify-between gap-3 font-bold">
                  Читати питання й оголошення
                  <input type="checkbox" className="h-5 w-5 accent-sun" checked={settings.on} onChange={(e) => setVoiceSettings({ on: e.target.checked })} />
                </label>
                <div className="flex flex-col gap-1 text-sm font-bold text-cream/70">
                  Характер ведучого
                  <div className="grid grid-cols-6 gap-1.5" role="radiogroup">
                    {PERSONAS.map((p) => (
                      <button
                        key={p.id}
                        role="radio"
                        aria-checked={settings.persona === p.id}
                        title={`${p.name} — ${p.blurb}`}
                        data-testid={`persona-${p.id}`}
                        className={`flex flex-col items-center rounded-xl border-2 border-ink py-1.5 text-2xl transition ${settings.persona === p.id ? "bg-sun text-ink" : "bg-night-2 hover:-translate-y-0.5"}`}
                        onClick={() => {
                          setVoiceSettings({ persona: p.id });
                          setTimeout(() => speak(p.sample, { force: true }), 50);
                        }}
                      >
                        {p.emoji}
                      </button>
                    ))}
                  </div>
                  <span className="text-cream">
                    {PERSONAS.find((p) => p.id === settings.persona)?.name}: <span className="font-normal text-cream/70">{PERSONAS.find((p) => p.id === settings.persona)?.blurb}</span>
                  </span>
                </div>
                <label className="flex flex-col gap-1 text-sm font-bold text-cream/70">
                  Голос
                  <select
                    className="rounded-xl border-2 border-ink bg-night-2 px-3 py-2 text-base text-cream"
                    value={current?.voiceURI}
                    onChange={(e) => {
                      setVoiceSettings({ voice: e.target.value });
                      setTimeout(() => speak(sample(), { force: true }), 50);
                    }}
                  >
                    {voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name.replace(/^Microsoft\s+/, "").replace(/\s*\(.*\)\s*$/, "")}
                        {/natural|online|neural/i.test(v.name) ? " ✨" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-sm font-bold text-cream/70">
                  Швидкість: {settings.rate.toFixed(2)}×
                  <input
                    type="range"
                    min={0.8}
                    max={1.4}
                    step={0.05}
                    value={settings.rate}
                    onChange={(e) => setVoiceSettings({ rate: Number(e.target.value) })}
                    className="accent-sun"
                  />
                </label>
                <button className="btn-secondary" onClick={() => speak(sample(), { force: true })}>
                  ▶ Перевірити
                </button>
                <p className="text-xs text-cream/50">✨ — нейронний голос, звучить найприродніше. Голос береться з системи цього пристрою.</p>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Браузер дає звук і мовлення лише після першої взаємодії зі сторінкою */
export function SoundUnlockHint() {
  const nav = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
  const [needed, setNeeded] = useState(() => (nav.userActivation ? !nav.userActivation.hasBeenActive : false));
  useEffect(() => {
    if (!needed) return;
    const done = () => setNeeded(false);
    document.addEventListener("pointerdown", done, { once: true });
    document.addEventListener("keydown", done, { once: true });
    return () => {
      document.removeEventListener("pointerdown", done);
      document.removeEventListener("keydown", done);
    };
  }, [needed]);
  if (!needed) return null;
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: [0.6, 1, 0.6] }}
      transition={{ repeat: Infinity, duration: 2.4 }}
      className="sticker-sm bg-sun px-3 py-1.5 text-sm font-black text-ink"
    >
      👆 Клацни будь-де, щоб увімкнути звук і голос
    </motion.div>
  );
}
