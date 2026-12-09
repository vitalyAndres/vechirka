import { useEffect, useRef, useSyncExternalStore } from "react";
import { isMuted } from "./sfx";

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
}

const synth: SpeechSynthesis | null = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

let settings: VoiceSettings = load();
let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();
let snapshot = { settings, voices, supported: !!synth };

function load(): VoiceSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<VoiceSettings> | null;
    return { on: raw?.on ?? true, voice: raw?.voice ?? null, rate: clampRate(raw?.rate ?? 1.05) };
  } catch {
    return { on: true, voice: null, rate: 1.05 };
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
 * Сказати фразу. За замовчуванням перебиває попередню (гра вже пішла далі).
 * queue: true — дочекатися, поки договорить.
 */
export function speak(text: string, opts: { queue?: boolean; force?: boolean } = {}) {
  if (!synth) return;
  const voice = currentVoice();
  if (!voice || (!opts.force && (!settings.on || isMuted()))) return;
  const clean = cleanForSpeech(text);
  if (!clean) return;
  if (!opts.queue) synth.cancel();
  for (const part of chunks(clean)) {
    const u = new SpeechSynthesisUtterance(part);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = settings.rate;
    synth.speak(u);
  }
}

export function stopSpeech() {
  synth?.cancel();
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

/** Репліка ведучого: { key, text } або null. Звучить, коли змінюється key. */
export function useNarration(line: { key: string; text: string } | null) {
  useSpeak(line?.key, () => line?.text);
  useStopSpeechOnUnmount();
}
