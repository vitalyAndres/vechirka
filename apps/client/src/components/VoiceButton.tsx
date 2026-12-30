import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { currentPersona, setVoiceSettings, speak, useVoice, type EngineId } from "../lib/speech";
import { PERSONAS } from "../lib/persona";
import { currentRole } from "../lib/voice/cast";
import { BarIcon } from "./BarIcon";

const sample = () => currentPersona().sample;

/** Кнопка озвучки ведучого з налаштуваннями (голос, швидкість) */
export function VoiceButton() {
  const { settings, voices, engines, active, supported } = useVoice();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const role = currentRole();
  const available = active !== null;
  const on = available && settings.on;
  const current = voices.find((v) => v.voiceURI === settings.voice) ?? voices[0];
  const server = engines.find((e) => e.id === active);
  const stMissing = !engines.some((e) => e.id === "supertonic");
  const piperMissing = !engines.some((e) => e.id === "piper");
  // Рушії, з яких можна вибрати: браузер — якщо має український голос, серверні — якщо сервер їх віддає
  const choices: { id: EngineId; label: string; hint: string; disabled?: boolean }[] = [
    { id: "auto", label: "Авто", hint: "Найкращий доступний голос" },
    {
      id: "supertonic",
      label: "Supertonic ✨",
      hint: stMissing ? "Десять голосів без інтернету. Встановіть: pnpm tts:supertonic і перезапустіть сервер" : "Десять голосів: кожен персонаж говорить своїм. Працює без інтернету",
      disabled: stMissing,
    },
    { id: "edge", label: "Edge ✨", hint: "Нейронні Остап і Поліна від Microsoft, безкоштовно, потрібен інтернет", disabled: !engines.some((e) => e.id === "edge") },
    { id: "piper", label: "Piper", hint: piperMissing ? "Офлайн-голоси. Встановіть: pnpm tts:piper і перезапустіть сервер" : "Офлайн-голоси на комп'ютері з грою, без інтернету", disabled: piperMissing },
    { id: "google", label: "Google", hint: "Голос Google Перекладача, безкоштовно, потрібен інтернет", disabled: !engines.some((e) => e.id === "google") },
    { id: "browser", label: "Браузер", hint: "Голос із системи цього пристрою", disabled: !(supported && voices.length) },
  ];
  const chosen = choices.find((c) => c.id === settings.engine) ?? choices[0];
  const try_ = () => setTimeout(() => speak(sample(), { force: true }), 50);

  return (
    <div ref={box} className="relative">
      <button
        className={`sticker-sm flex h-11 items-center gap-1.5 px-3 text-lg font-black transition hover:-translate-y-0.5 ${on ? "bg-night-2" : "bg-night-2 opacity-60"}`}
        title="Озвучка ведучого"
        onClick={() => setOpen((o) => !o)}
        data-testid="voice-button"
      >
        <BarIcon emoji="🗣️" icon="voice" />
        <span className="text-sm">{on ? "Голос" : "Без голосу"}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            className="card absolute top-14 right-0 z-50 flex max-h-[calc(100dvh-6rem)] w-[360px] flex-col gap-3 overflow-y-auto p-4 text-left"
          >
            <div className="font-display text-xl font-black">🗣️ Озвучка ведучого</div>
            {!available ? (
              <p className="text-sm font-bold text-tangerine">
                {supported
                  ? "У цього браузера немає українського голосу, а сервер гри не віддає своїх. Найкраще звучить Microsoft Edge (Остап і Поліна), також підходить Chrome."
                  : "Цей браузер не вміє синтезувати мовлення, а сервер гри не віддає своїх голосів. Спробуй Microsoft Edge або Chrome."}
              </p>
            ) : (
              <>
                <label className="flex items-center justify-between gap-3 font-bold">
                  Читати питання й оголошення
                  <input type="checkbox" className="h-5 w-5 accent-sun" checked={settings.on} onChange={(e) => setVoiceSettings({ on: e.target.checked })} />
                </label>
                <label className="flex items-center justify-between gap-3 font-bold">
                  <span>
                    У кожній грі свій персонаж
                    <span className="block text-xs font-normal text-cream/60" data-testid="voice-role">
                      {role ? `Зараз говорить: ${role.who}` : settings.cast ? "Сом, Хмара, Домовик та інші" : "Скрізь той самий голос"}
                    </span>
                  </span>
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-sun" checked={settings.cast} data-testid="voice-cast" onChange={(e) => setVoiceSettings({ cast: e.target.checked })} />
                </label>
                <label className="flex items-center justify-between gap-3 font-bold">
                  Титри на екрані
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-sun" checked={settings.captions} data-testid="voice-captions" onChange={(e) => setVoiceSettings({ captions: e.target.checked })} />
                </label>
                <label className="flex flex-col gap-1 text-sm font-bold text-cream/70">
                  Гучність голосу: {Math.round(settings.volume * 100)}%
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={settings.volume}
                    data-testid="voice-volume"
                    onChange={(e) => setVoiceSettings({ volume: Number(e.target.value) })}
                    onPointerUp={try_}
                    className="accent-sun"
                  />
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
                <div className="flex flex-col gap-1 text-sm font-bold text-cream/70">
                  Звідки голос
                  <div className="grid grid-cols-3 gap-1" role="radiogroup">
                    {choices.map((c) => (
                      <button
                        key={c.id}
                        role="radio"
                        aria-checked={settings.engine === c.id}
                        disabled={c.disabled}
                        title={c.hint}
                        data-testid={`engine-${c.id}`}
                        className={`rounded-lg border-2 border-ink px-1 py-1.5 text-xs font-black transition disabled:opacity-35 ${settings.engine === c.id ? "bg-sun text-ink" : "bg-night-2 text-cream hover:-translate-y-0.5"}`}
                        onClick={() => {
                          setVoiceSettings({ engine: c.id });
                          try_();
                        }}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <span className="font-normal text-cream/60">
                    {chosen.hint}
                    {settings.engine === "auto" && active ? ` — зараз: ${choices.find((c) => c.id === active)?.label.replace(" ✨", "")}` : ""}
                  </span>
                </div>
                <label className="flex flex-col gap-1 text-sm font-bold text-cream/70">
                  {active === "supertonic" && settings.cast ? "Голос у лобі (в іграх — персонажі)" : "Голос"}
                  {active === "browser" || !server ? (
                    <select
                      className="rounded-xl border-2 border-ink bg-night-2 px-3 py-2 text-base text-cream"
                      value={current?.voiceURI}
                      onChange={(e) => {
                        setVoiceSettings({ voice: e.target.value });
                        try_();
                      }}
                    >
                      {voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name.replace(/^Microsoft\s+/, "").replace(/\s*\(.*\)\s*$/, "")}
                          {/natural|online|neural/i.test(v.name) ? " ✨" : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      className="rounded-xl border-2 border-ink bg-night-2 px-3 py-2 text-base text-cream"
                      data-testid="server-voice"
                      value={settings.engineVoice[server.id] ?? server.voices[0]?.id}
                      onChange={(e) => {
                        setVoiceSettings({ engineVoice: { ...settings.engineVoice, [server.id]: e.target.value } });
                        try_();
                      }}
                    >
                      {server.voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  )}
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
                <p className="text-xs text-cream/50">✨ — нейронний голос, звучить найприродніше. Усі варіанти безкоштовні; Edge і Google потребують інтернету на комп'ютері з грою, Supertonic і Piper працюють без нього. Усі голоси синтезовані.</p>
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
