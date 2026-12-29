import { useEffect, useRef, useSyncExternalStore } from "react";
import type { VoiceLevel } from "@vechirka/shared";
import { isMuted } from "./sfx";
import { flavorParts, getPersona, type PersonaId } from "./persona";

/**
 * Озвучка ведучого. Рушії (усі безкоштовні):
 *  - browser — вбудований синтез браузера (Web Speech API), лише український голос;
 *  - edge — нейронні Остап і Поліна від Microsoft через сервер гри (потрібен інтернет);
 *  - google — голос Google Перекладача через сервер (потрібен інтернет);
 *  - piper — офлайн-голоси Лада, Микита, Тетяна на комп'ютері з сервером (після `pnpm tts:piper`).
 * auto — найкраще доступне; якщо серверний рушій не відповів, переходимо на наступний.
 * Браузер дозволяє звук лише після першого кліку на сторінці.
 */

const KEY = "vk.voice";

export type EngineId = "auto" | "browser" | "edge" | "google" | "piper";
type ServerEngine = "edge" | "google" | "piper";

export interface ServerEngineInfo {
  id: ServerEngine;
  name: string;
  online: boolean;
  voices: { id: string; name: string }[];
}

export interface VoiceSettings {
  on: boolean;
  engine: EngineId;
  /** Вибраний голос для кожного серверного рушія */
  engineVoice: Partial<Record<ServerEngine, string>>;
  /** voiceURI вибраного голосу; null — найкращий доступний */
  voice: string | null;
  rate: number;
  /** Характер ведучого */
  persona: PersonaId;
}

const synth: SpeechSynthesis | null = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

let settings: VoiceSettings = load();
let voices: SpeechSynthesisVoice[] = [];
let engines: ServerEngineInfo[] = [];
/**
 * Серверні рушії, що не відповіли (немає інтернету, сервіс обмежив запити тощо): до якого моменту
 * їх обминаємо і скільки разів поспіль вони вже падали. Раніше такий рушій вимикався до кінця вечора,
 * і щойно падали всі — ведучий замовкав назавжди. Тепер рушій «відпочиває» від 30 с до 3 хв і повертається.
 */
const cooldown = new Map<ServerEngine, { until: number; times: number }>();
const SERVER_ORDER = ["edge", "piper", "google"] as const;

function cooling(id: ServerEngine) {
  return (cooldown.get(id)?.until ?? 0) > Date.now();
}

/** Рушій двічі поспіль не відповів — відпочиває, і що довше падає, то довше */
function rest(id: ServerEngine) {
  const times = (cooldown.get(id)?.times ?? 0) + 1;
  const ms = Math.min(180_000, 30_000 * 2 ** (times - 1));
  cooldown.set(id, { until: Date.now() + ms, times });
  emit();
  // Коли відпочинок мине, перемикач у налаштуваннях знову покаже цей рушій
  setTimeout(emit, ms + 50);
}
const listeners = new Set<() => void>();
let snapshot = { settings, voices, engines, active: "browser" as Exclude<EngineId, "auto"> | null, supported: !!synth };

function load(): VoiceSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<VoiceSettings> | null;
    const engine = (["auto", "browser", "edge", "google", "piper"] as const).find((e) => e === raw?.engine) ?? "auto";
    return {
      on: raw?.on ?? true,
      engine,
      engineVoice: raw?.engineVoice ?? {},
      voice: raw?.voice ?? null,
      rate: clampRate(raw?.rate ?? 1.05),
      persona: getPersona(raw?.persona).id,
    };
  } catch {
    return { on: true, engine: "auto", engineVoice: {}, voice: null, rate: 1.05, persona: "classic" };
  }
}

function clampRate(r: number) {
  return Math.min(1.5, Math.max(0.7, Number(r) || 1));
}

function emit() {
  snapshot = { settings, voices, engines, active: activeEngine(), supported: !!synth };
  for (const l of listeners) l();
}

/** Які голоси є на сервері гри (Piper — лише якщо встановлено) */
export async function loadEngines() {
  try {
    const res = await fetch("/api/tts/engines");
    if (!res.ok) return;
    engines = ((await res.json()) as { engines: ServerEngineInfo[] }).engines.filter((e) => e.voices.length);
    emit();
  } catch {
    /* сервер старий або недоступний — лишається браузерний голос */
  }
}

function serverEngine(id: ServerEngine) {
  return engines.find((e) => e.id === id && !cooling(id)) ?? null;
}

/** Рушій, яким говоримо зараз; null — нема чим */
export function activeEngine(): Exclude<EngineId, "auto"> | null {
  const browserOk = !!synth && voices.length > 0;
  const chosen = settings.engine;
  if (chosen === "browser") return browserOk ? "browser" : fallback();
  if (chosen !== "auto") return serverEngine(chosen) ? chosen : fallback();
  // Авто: нейронний голос браузера (Edge) — найкраще і без затримки; далі сервер
  if (browserOk && quality(voices[0]) >= 4) return "browser";
  return fallback();
  function fallback() {
    for (const id of SERVER_ORDER) if (serverEngine(id)) return id;
    if (browserOk) return "browser";
    // Усі серверні рушії відпочивають, а голосу в браузері нема: краще спробувати ще раз, ніж мовчати
    const soonest = SERVER_ORDER.filter((id) => engines.some((e) => e.id === id)).sort(
      (a, b) => (cooldown.get(a)?.until ?? 0) - (cooldown.get(b)?.until ?? 0),
    )[0];
    return soonest ?? null;
  }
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
  // Ручний вибір рушія — даємо йому ще один шанс
  if (patch.engine && patch.engine !== "auto" && patch.engine !== "browser") cooldown.delete(patch.engine);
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

const MALE = /ostap|остап|mykyta|микита|dmytro|дмитро|male|чолов/i;
const FEMALE = /polina|поліна|lesya|леся|lada|лада|tetiana|тетяна|female|жін|google/i;
/** Чи схоже ім'я голосу на потрібну стать */
function genderOf(name: string): "m" | "f" | null {
  return MALE.test(name) ? "m" : FEMALE.test(name) ? "f" : null;
}

const isEnglish = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().startsWith("en");

function browserVoiceFor(style?: SpeechStyle) {
  const base = currentVoice();
  if (style?.lang === "en") {
    const list = (synth?.getVoices() ?? []).filter(isEnglish).sort((a, b) => quality(b) - quality(a));
    return list.find((v) => base && genderOf(v.name) === genderOf(base.name)) ?? list[0] ?? base;
  }
  if (!style?.gender || !base || genderOf(base.name) === style.gender) return base;
  // Шукаємо голос тієї ж якості потрібної статі; немає — лишаємо вибраний
  return voices.find((v) => genderOf(v.name) === style.gender && quality(v) >= quality(base) - 1) ?? base;
}

/** Чи можемо зараз говорити */
export function canSpeak() {
  return settings.on && !isMuted() && activeEngine() !== null;
}

/** Голос серверного рушія: вибраний або перший */
function engineVoiceId(id: ServerEngine) {
  const info = engines.find((e) => e.id === id);
  const want = settings.engineVoice[id];
  return info?.voices.find((v) => v.id === want)?.id ?? info?.voices[0]?.id ?? "";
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
    // Короткі шматки: нова репліка гри чекає щонайбільше кінця поточного речення
    if (out.length && out[out.length - 1].length + s.length < 90) out[out.length - 1] += " " + s;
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
/** Особливий голос для однієї фрази (диктор реклами): висота, темп, чоловічий чи жіночий тембр */
export interface SpeechStyle {
  pitch: number;
  rate: number;
  gender?: "m" | "f";
  /** Рядок англійською: читає англійський голос тієї ж статі */
  lang?: "en";
}

interface Pending {
  text: string;
  style?: SpeechStyle;
  /** Коментар ведучого: його можна обірвати, щойно гра каже щось нове */
  comment?: boolean;
  /** Після цього моменту репліка вже неактуальна */
  expires: number;
  /** Скільки разів репліка вже не прозвучала через збій рушія */
  tries?: number;
  /** Репліка зазвучала (для титрів у такт голосу) */
  onStart?: () => void;
}

/** Скільки репліка може чекати своєї черги, мс */
const MAX_WAIT = 6000;
let queue: Pending[] = [];
let current: SpeechSynthesisUtterance | HTMLAudioElement | null = null;
/** Репліка, що звучить зараз, — щоб після паузи прочитати її речення ще раз */
let currentItem: Pending | null = null;
/** Недочитане на момент паузи */
let saved: Pending[] | null = null;
let currentIsComment = false;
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

const levelListeners = new Set<(level: VoiceLevel) => void>();
let level: VoiceLevel = 0;

/** Чи ведучий ще має що сказати (гра чекає, доки він дочитає пояснення) */
export function onVoiceLevel(cb: (level: VoiceLevel) => void) {
  levelListeners.add(cb);
  cb(level);
  return () => void levelListeners.delete(cb);
}

function updateLevel() {
  const left = [...(saved ?? []), ...(current && currentItem ? [currentItem] : []), ...queue];
  const next: VoiceLevel = !left.length ? 0 : left.some((q) => !q.comment) ? 2 : 1;
  if (next === level) return;
  level = next;
  for (const cb of levelListeners) cb(level);
}

function setSpeaking(on: boolean) {
  if (on === speakingNow) return;
  speakingNow = on;
  for (const cb of speakingListeners) cb(on);
}

function finish(u: SpeechSynthesisUtterance | HTMLAudioElement) {
  if (current !== u) return;
  current = null;
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  pump();
}

function pump() {
  pumpQueue();
  updateLevel();
}

function pumpQueue() {
  if (current) return;
  const now = Date.now();
  if (now < resumeAt) {
    setTimeout(pump, resumeAt - now);
    return;
  }
  queue = queue.filter((q) => q.expires > now);
  const next = queue.shift();
  let engine = activeEngine();
  // Piper знає лише українську: англійський рядок читає браузер, якщо вміє
  if (engine === "piper" && next?.style?.lang === "en" && synth?.getVoices().some(isEnglish)) engine = "browser";
  if (!next || !engine) {
    setSpeaking(false);
    if (keepAlive) clearInterval(keepAlive);
    keepAlive = null;
    return;
  }
  currentIsComment = !!next.comment;
  currentItem = next;
  if (!next.tries) next.onStart?.();
  if (engine === "browser") speakBrowser(next);
  else speakServer(engine, next);
}

function speakBrowser(next: Pending) {
  const voice = browserVoiceFor(next.style);
  if (!synth || !voice) return;
  const u = new SpeechSynthesisUtterance(next.text);
  u.voice = voice;
  u.lang = voice.lang;
  const persona = currentPersona();
  u.rate = Math.min(2, Math.max(0.5, settings.rate * (next.style?.rate ?? persona.rate)));
  u.pitch = Math.min(2, Math.max(0, next.style?.pitch ?? persona.pitch));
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

// ---------- Серверні голоси ----------

const strikes = new Map<ServerEngine, number>();
const preloaded = new Map<string, HTMLAudioElement>();

function styledRate(style?: SpeechStyle) {
  return Math.min(2, Math.max(0.5, settings.rate * (style?.rate ?? currentPersona().rate)));
}

function ttsUrl(engine: ServerEngine, text: string, style?: SpeechStyle) {
  const persona = currentPersona();
  // Google не вміє швидкість — її робить сам плеєр
  const rate = engine === "google" ? 1 : styledRate(style);
  let voice = engineVoiceId(engine);
  if (style?.gender) {
    const info = engines.find((e) => e.id === engine);
    const cur = info?.voices.find((v) => v.id === voice);
    if (cur && genderOf(cur.name) !== style.gender) voice = info?.voices.find((v) => genderOf(v.name) === style.gender)?.id ?? voice;
  }
  if (style?.lang === "en") {
    const cur = engines.find((e) => e.id === engine)?.voices.find((v) => v.id === voice);
    if (engine === "edge") voice = genderOf(cur?.name ?? "") === "f" ? "en-GB-SoniaNeural" : "en-GB-RyanNeural";
    else if (engine === "google") voice = "en";
  }
  const pitch = Math.min(1.5, Math.max(0.5, style?.pitch ?? persona.pitch));
  const q = new URLSearchParams({ engine, voice, rate: rate.toFixed(2), pitch: String(pitch), text });
  return `/api/tts?${q}`;
}

/** Наступне речення вантажимо, поки звучить поточне, — без пауз між ними */
function preloadNext(engine: ServerEngine) {
  const next = queue[0];
  if (!next) return;
  const url = ttsUrl(engine, next.text, next.style);
  if (preloaded.has(url)) return;
  const a = new Audio();
  a.preload = "auto";
  a.src = url;
  preloaded.set(url, a);
  if (preloaded.size > 4) preloaded.delete(preloaded.keys().next().value!);
}

function speakServer(engine: ServerEngine, next: Pending) {
  const url = ttsUrl(engine, next.text, next.style);
  const a = preloaded.get(url) ?? new Audio(url);
  preloaded.delete(url);
  if (engine === "google") a.playbackRate = styledRate(next.style);
  a.onended = () => {
    strikes.delete(engine);
    cooldown.delete(engine);
    finish(a);
  };
  a.onerror = () => {
    if (current !== a) return;
    // Двічі поспіль не відповів — рушій відпочиває, говоримо іншим. Репліку повторюємо лише раз,
    // щоб рушій, який не відповідає, не засипав сервер повторами
    const n = (strikes.get(engine) ?? 0) + 1;
    strikes.set(engine, n);
    if (n >= 2) {
      strikes.delete(engine);
      rest(engine);
    }
    if ((next.tries ?? 0) < 1) queue.unshift({ ...next, tries: (next.tries ?? 0) + 1 });
    finish(a);
  };
  current = a;
  setSpeaking(true);
  // Браузер ще не дозволив звук (не було кліку) — мовчки пропускаємо
  a.play().catch((e: Error) => e.name === "NotAllowedError" && finish(a));
  const estimate = (next.text.length * 110) / settings.rate + 10_000;
  watchdog = setTimeout(() => {
    if (current !== a) return;
    a.pause();
    // Звук так і не почався — рушій завис; це такий самий збій, як помилка
    if (a.currentTime === 0) {
      const n = (strikes.get(engine) ?? 0) + 1;
      strikes.set(engine, n);
      if (n >= 2) {
        strikes.delete(engine);
        rest(engine);
      }
    }
    finish(a);
  }, estimate * 1.6);
  preloadNext(engine);
}

/**
 * Сказати фразу. Поточне речення договорюється, а все, що ще чекало, замінюємо новою фразою
 * (гра вже пішла далі). queue: true — додати в кінець черги (wait — скільки там можна чекати, мс). force: перебити одразу (кнопка «Перевірити голос»).
 */
export function speak(text: string, opts: { queue?: boolean; force?: boolean; before?: string | null; after?: string | null; style?: SpeechStyle; wait?: number; onStart?: () => void } = {}) {
  if (!activeEngine() || (!opts.force && (!settings.on || isMuted()))) return;
  const now = Date.now();
  const part = (t: string | null | undefined, comment: boolean, wait: number): Pending[] => {
    const clean = t ? cleanForSpeech(t) : "";
    return clean ? chunks(clean).map((c, i) => ({ text: c, comment, expires: now + wait + i * 15000, style: comment ? undefined : opts.style })) : [];
  };
  const main = part(text, false, opts.wait ?? MAX_WAIT);
  if (!main.length) return;
  main[0].onStart = opts.onStart;
  // Коментар перед реплікою не має права її затримувати: не встиг початися за 1,5 с — пропускаємо
  const items = [...part(opts.before, true, 1500), ...main, ...part(opts.after, true, MAX_WAIT + main.length * 15000)];
  if (opts.force) {
    hardStop();
    resumeAt = now + 120;
  } else if (!opts.queue && current && currentIsComment) {
    // Гра вже каже нове — підкол обриваємо, не чекаючи кінця речення
    interruptCurrent();
  }
  if (!opts.queue) saved = null;
  if (opts.queue) queue.push(...items);
  else queue = items;
  pump();
}

/** Фраза, завантажена наперед: її можна запустити точно на долю біту */
export interface Cue {
  audio: HTMLAudioElement;
  /** Де в записі починається голос, с */
  lead: number;
  /** Скільки він звучить без тиші по краях, с */
  length: number;
}

/** Чи голос зараз узагалі звучить і яким способом */
export function voiceKind(): "server" | "browser" | null {
  const engine = activeEngine();
  if (!engine || !settings.on || isMuted()) return null;
  return engine === "browser" ? "browser" : "server";
}

/**
 * Готує фразу серверного голосу для читання під біт: вантажить запис і знаходить, де в ньому справді говорять
 * (рушії лишають тишу на початку й у кінці, і рядок з'їжджав би з долі). null — голосу нема або рушій не відповів.
 */
export async function loadCue(text: string, style?: SpeechStyle): Promise<Cue | null> {
  const engine = activeEngine();
  const clean = cleanForSpeech(text);
  if (!clean || !engine || voiceKind() !== "server") return null;
  try {
    const res = await fetch(ttsUrl(engine as ServerEngine, clean, style));
    if (!res.ok) return null;
    const blob = await res.blob();
    const wave = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
    const d = wave.getChannelData(0);
    let from = 0;
    let to = d.length - 1;
    while (from < to && Math.abs(d[from]) < 0.02) from++;
    while (to > from && Math.abs(d[to]) < 0.02) to--;
    const audio = new Audio(URL.createObjectURL(blob));
    audio.preload = "auto";
    const lead = Math.max(0, from / wave.sampleRate - 0.02);
    return { audio, lead, length: Math.max(0.2, to / wave.sampleRate - lead) };
  } catch {
    return null;
  }
}

/** Обірвати лише те, що звучить зараз (черга лишається) */
function interruptCurrent() {
  const u = current;
  current = null;
  currentIsComment = false;
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  if (u instanceof HTMLAudioElement) {
    u.onended = null;
    u.onerror = null;
    u.pause();
  } else if (u) {
    u.onend = null;
    u.onerror = null;
    synth?.cancel();
    // speak() одразу після cancel() у Chrome інколи ковтає початок
    resumeAt = Date.now() + 120;
  }
}

function hardStop() {
  queue = [];
  currentIsComment = false;
  const u = current;
  current = null;
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  if (u instanceof HTMLAudioElement) {
    u.onended = null;
    u.onerror = null;
    u.pause();
  } else if (u) {
    u.onend = null;
    u.onerror = null;
  }
  synth?.cancel();
  setSpeaking(false);
  updateLevel();
}

/** Пауза гри: замовкаємо, але пам'ятаємо, що не дочитали */
export function pauseSpeech() {
  if (saved) return;
  const left = [...(current && currentItem ? [currentItem] : []), ...queue].filter((q) => !q.comment);
  saved = left.length ? left : null;
  hardStop();
  resumeAt = Date.now() + 120;
}

/** Після паузи дочитуємо з початку перерваного речення */
export function resumeSpeech() {
  if (!saved) return;
  const now = Date.now();
  queue = saved.map((q, i) => ({ ...q, expires: now + MAX_WAIT + i * 15000 }));
  saved = null;
  pump();
}

export function stopSpeech() {
  saved = null;
  updateLevel();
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
export function useNarration(line: { key: string; text: string; style?: SpeechStyle } | null) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!line?.key || line.key === last.current) return;
    last.current = line.key;
    const f = flavorParts(currentPersona(), line.key, line.text);
    speak(f.main, { before: f.before, after: f.after, style: line.style });
  }, [line?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useStopSpeechOnUnmount();
}
