import { useEffect, useRef, useSyncExternalStore } from "react";
import { isMuted } from "./sfx";
import { flavor, getPersona, type PersonaId } from "./persona";

/**
 * Озвучка ведучого через вбудований синтез мовлення браузера (Web Speech API).
 * Говоримо лише українським голосом: інший голос читає кирилицю жахливо, тож без нього мовчимо.
 * Chrome дозволяє говорити лише після першого кліку на сторінці.
 */

const KEY = "vk.voice";

export interface VoiceSettings {
  on: boolean;
  /** voiceURI вибраного голосу; null — найкращий доступний */
  voice: string | null;
  rate: number;
  /** Характер ведучого */
  persona: PersonaId;
}

const synth: SpeechSynthesis | null = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

let settings: VoiceSettings = load();
let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();
let snapshot = { settings, voices, supported: !!synth };

function load(): VoiceSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<VoiceSettings> | null;
    return { on: raw?.on ?? true, voice: raw?.voice ?? null, rate: clampRate(raw?.rate ?? 1.05), persona: getPersona(raw?.persona).id };
  } catch {
    return { on: true, voice: null, rate: 1.05, persona: "classic" };
  }
}

function clampRate(r: number) {
  return Math.min(1.5, Math.max(0.7, Number(r) || 1));
}

function emit() {
  snapshot = { settings, voices, supported: !!synth };
  for (const l of listeners) l();
}

function refreshVoices() {
  if (!synth) return;
  voices = synth
    .getVoices()
    .filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith("uk"))
    .sort((a, b) => quality(b) - quality(a));
  emit();
}

/** Нейронні голоси (Edge «Online (Natural)») звучать найкраще, далі — Google */
function quality(v: SpeechSynthesisVoice) {
  const n = v.name.toLowerCase();
  let q = 0;
  if (n.includes("natural") || n.includes("online") || n.includes("neural")) q += 4;
  if (n.includes("google")) q += 2;
  if (n.includes("ostap") || n.includes("polina") || n.includes("lesya") || n.includes("леся")) q += 1;
  return q;
}

if (synth) {
  refreshVoices();
  synth.addEventListener?.("voiceschanged", refreshVoices);
  // Деякі браузери віддають голоси із затримкою і без події
  setTimeout(refreshVoices, 500);
  setTimeout(refreshVoices, 2000);
}

export function setVoiceSettings(patch: Partial<VoiceSettings>) {
  settings = { ...settings, ...patch, rate: clampRate(patch.rate ?? settings.rate) };
  localStorage.setItem(KEY, JSON.stringify(settings));
  if (!settings.on) stopSpeech();
  emit();
}

export function useVoice() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
  );
}

/** Поточний характер ведучого */
export function currentPersona() {
  return getPersona(settings.persona);
}

function currentVoice() {
  return voices.find((v) => v.voiceURI === settings.voice) ?? voices[0] ?? null;
}

/** Чи можемо зараз говорити */
export function canSpeak() {
  return !!synth && settings.on && !isMuted() && !!currentVoice();
}

/** Текст для читання вголос: без емодзі, пропуски — словом */
export function cleanForSpeech(text: string) {
  return text
    .replace(/_{2,}/g, " пропуск ")
    .replace(/(\d)\s*[×x*]\s*(\d)/g, "$1 помножити на $2")
    .replace(/(\d)\s*\+\s*(\d)/g, "$1 плюс $2")
    .replace(/км\/год/g, "кілометрів на годину")
    .replace(/км\/с/g, "кілометрів за секунду")
    .replace(/(\d)\s*%/g, "$1 відсотків")
    .replace(/°C/g, " градусів")
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu, "")
    .replace(/[«»"]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Розбиваємо на речення: довгі репліки Chrome інколи обриває на півслові */
function chunks(text: string) {
  const parts = text.match(/[^.!?…]+[.!?…]*/g) ?? [text];
  const out: string[] = [];
  for (const p of parts) {
    const s = p.trim();
    if (!s) continue;
    if (out.length && out[out.length - 1].length + s.length < 160) out[out.length - 1] += " " + s;
    else out.push(s);
  }
  return out;
}

/**
 * Черга мовлення. Раніше кожна нова репліка викликала cancel() і обривала попередню на півслові.
 * Тепер поточне речення завжди договорюється до кінця, а нова репліка замінює лише те, що ще чекає.
 * Ще кілька відомих вад Chrome, які обходимо:
 *  - утерансу, на яку ніхто не тримає посилання, збирає GC — і мовлення обривається без onend;
 *  - онлайн-голоси замовкають посеред довгої фрази (~15 с) — ріжемо на речення й «будимо» pause/resume;
 *  - speak() одразу після cancel() інколи ковтає початок — після cancel() чекаємо трохи;
 *  - onend інколи не приходить зовсім — страхуємося таймером.
 */
interface Pending {
  text: string;
  /** Після цього моменту репліка вже неактуальна */
  expires: number;
}

/** Скільки репліка може чекати своєї черги, мс */
const MAX_WAIT = 6000;
let queue: Pending[] = [];
let current: SpeechSynthesisUtterance | null = null;
let watchdog: ReturnType<typeof setTimeout> | null = null;
let keepAlive: ReturnType<typeof setInterval> | null = null;
let resumeAt = 0;
const speakingListeners = new Set<(on: boolean) => void>();
let speakingNow = false;

/** Підписка на «ведучий говорить» — щоб приглушувати музику */
export function onSpeaking(cb: (on: boolean) => void) {
  speakingListeners.add(cb);
  return () => speakingListeners.delete(cb);
}

function setSpeaking(on: boolean) {
  if (on === speakingNow) return;
  speakingNow = on;
  for (const cb of speakingListeners) cb(on);
}

function finish(u: SpeechSynthesisUtterance) {
  if (current !== u) return;
  current = null;
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  pump();
}

function pump() {
  if (!synth || current) return;
  const now = Date.now();
  if (now < resumeAt) {
    setTimeout(pump, resumeAt - now);
    return;
  }
  queue = queue.filter((q) => q.expires > now);
  const next = queue.shift();
  const voice = currentVoice();
  if (!next || !voice) {
    setSpeaking(false);
    if (keepAlive) clearInterval(keepAlive);
    keepAlive = null;
    return;
  }
  const u = new SpeechSynthesisUtterance(next.text);
  u.voice = voice;
  u.lang = voice.lang;
  const persona = currentPersona();
  u.rate = Math.min(2, Math.max(0.5, settings.rate * persona.rate));
  u.pitch = persona.pitch;
  u.onend = () => finish(u);
  u.onerror = () => finish(u);
  current = u;
  setSpeaking(true);
  synth.speak(u);
  // Якщо onend так і не прийде — не зависаємо назавжди
  const estimate = (next.text.length * 110) / settings.rate + 4000;
  watchdog = setTimeout(() => {
    if (current !== u) return;
    synth.cancel();
    resumeAt = Date.now() + 120;
    finish(u);
  }, estimate * 1.6);
  // Лише голоси Google у Chrome мовчки зависають на довгих фразах; Edge від pause/resume гірше
  if (!voice.localService && voice.name.toLowerCase().includes("google") && !keepAlive) {
    keepAlive = setInterval(() => {
      if (synth.speaking && !synth.paused) {
        synth.pause();
        synth.resume();
      }
    }, 9000);
  }
}

/**
 * Сказати фразу. Поточне речення договорюється, а все, що ще чекало, замінюємо новою фразою
 * (гра вже пішла далі). queue: true — додати в кінець черги. force: перебити одразу (кнопка «Перевірити голос»).
 */
export function speak(text: string, opts: { queue?: boolean; force?: boolean } = {}) {
  if (!synth) return;
  const voice = currentVoice();
  if (!voice || (!opts.force && (!settings.on || isMuted()))) return;
  const clean = cleanForSpeech(text);
  if (!clean) return;
  const expires = Date.now() + MAX_WAIT;
  const items = chunks(clean).map((t, i) => ({ text: t, expires: expires + i * 15000 }));
  if (opts.force) {
    hardStop();
    resumeAt = Date.now() + 120;
  }
  if (opts.queue) queue.push(...items);
  else queue = items;
  pump();
}

function hardStop() {
  queue = [];
  const u = current;
  current = null;
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  if (u) {
    u.onend = null;
    u.onerror = null;
  }
  synth?.cancel();
  setSpeaking(false);
}

export function stopSpeech() {
  if (!current && !queue.length) return;
  hardStop();
  resumeAt = Date.now() + 120;
}

/**
 * Сказати фразу, коли змінюється ключ (нова фаза, нове питання…).
 * text рахується лише в момент зміни ключа; null — мовчати.
 */
export function useSpeak(key: string | null | undefined, text: () => string | null | undefined, opts: { queue?: boolean } = {}) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!key || key === last.current) return;
    last.current = key;
    const t = text();
    if (t) speak(t, opts);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Замовкнути, коли компонент зникає (вихід з гри) */
export function useStopSpeechOnUnmount() {
  useEffect(() => () => stopSpeech(), []);
}

/** Репліка ведучого: { key, text } або null. Звучить, коли змінюється key. Ведучий додає свій коментар. */
export function useNarration(line: { key: string; text: string } | null) {
  useSpeak(line?.key, () => line && flavor(currentPersona(), line.key, line.text));
  useStopSpeechOnUnmount();
}
