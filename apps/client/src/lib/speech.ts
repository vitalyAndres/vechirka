import { useEffect, useRef, useSyncExternalStore } from "react";
import type { VoiceLevel } from "@vechirka/shared";
import { isMuted } from "./sfx";
import { flavorParts, getPersona, moodOf, type Mood, type PersonaId } from "./persona";
import { act } from "./voice/acting";
import { currentRole, setCastEnabled, type Fx, type SpeechStyle, type StVoice } from "./voice/cast";
import { sayNames } from "./voice/names";
import { spoken, stripUnspeakable } from "./voice/spoken";
import { loadTake, mouthNow, playTake, retime, setVoiceVolume, type Playing, type Take } from "./voice/studio";

export type { SpeechStyle } from "./voice/cast";

/**
 * Озвучка ведучого. Рушії (усі безкоштовні):
 *  - browser — вбудований синтез браузера (Web Speech API), лише український голос;
 *  - edge — нейронні Остап і Поліна від Microsoft через сервер гри (потрібен інтернет);
 *  - google — голос Google Перекладача через сервер (потрібен інтернет);
 *  - piper — офлайн-голоси Лада, Микита, Тетяна на комп'ютері з сервером (після `pnpm tts:piper`).
 * auto — найкраще доступне; якщо серверний рушій не відповів, переходимо на наступний.
 * Браузер дозволяє звук лише після першого кліку на сторінці.
 *
 * Шлях репліки: акторська гра (voice/acting) → вимова (voice/spoken) → рушій → студія (voice/studio):
 * монтаж без зайвої тиші, рівна гучність і голос персонажа поточної гри (voice/cast).
 */

const KEY = "vk.voice";

export type EngineId = "auto" | "browser" | "supertonic" | "edge" | "google" | "piper";
type ServerEngine = "supertonic" | "edge" | "google" | "piper";

export interface ServerEngineInfo {
  id: ServerEngine;
  name: string;
  online: boolean;
  /** Комп'ютер з грою заслабкий для цього рушія: в «Авто» він лише запасний */
  slow?: boolean;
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
  /** Повзунок гучності 0…1; 0,7 — звична */
  volume: number;
  /** У кожній грі говорить її персонаж */
  cast: boolean;
  /** Показувати на ТВ те, що каже ведучий */
  captions: boolean;
}

const gainOf = (v: number) => (v / 0.7) ** 2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, Number(v) || 0));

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
const SERVER_ORDER = ["edge", "supertonic", "piper", "google"] as const;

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
setVoiceVolume(gainOf(settings.volume));
setCastEnabled(settings.cast);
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
      volume: clamp01(raw?.volume ?? 0.7),
      cast: raw?.cast ?? true,
      captions: raw?.captions ?? false,
    };
  } catch {
    return { on: true, engine: "auto", engineVoice: {}, voice: null, rate: 1.05, persona: "classic", volume: 0.7, cast: true, captions: false };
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

/** Рушій, яким говоримо зараз; null — нема чим. skip — рушії, що вже не впоралися з цією реплікою */
export function activeEngine(skip: readonly string[] = []): Exclude<EngineId, "auto"> | null {
  const browserOk = !!synth && voices.length > 0 && !skip.includes("browser");
  const chosen = settings.engine;
  const server = (id: ServerEngine) => !skip.includes(id) && !!serverEngine(id);
  if (chosen === "browser" && browserOk) return "browser";
  if (chosen !== "auto" && chosen !== "browser" && server(chosen)) return chosen;
  // Supertonic: десять різних голосів і жодної залежності від інтернету
  if (server("supertonic") && !serverEngine("supertonic")?.slow) return "supertonic";
  // Edge через сервер: ті самі нейронні голоси, що й у браузері Edge, але їх можна змонтувати й обробити
  if (server("edge")) return "edge";
  if (browserOk && quality(voices[0]) >= 4) return "browser";
  for (const id of SERVER_ORDER) if (server(id)) return id;
  if (browserOk) return "browser";
  // Усі серверні рушії відпочивають, а голосу в браузері нема: краще спробувати ще раз, ніж мовчати
  const soonest = SERVER_ORDER.filter((id) => !skip.includes(id) && engines.some((e) => e.id === id)).sort(
    (a, b) => (cooldown.get(a)?.until ?? 0) - (cooldown.get(b)?.until ?? 0),
  )[0];
  return soonest ?? null;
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
  setVoiceVolume(gainOf(settings.volume));
  setCastEnabled(settings.cast);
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

const MALE = /ostap|остап|mykyta|микита|dmytro|дмитро|\bmale|чолов/i;
const FEMALE = /polina|поліна|lesya|леся|lada|лада|tetiana|тетяна|female|жін|google/i;
/** Чи схоже ім'я голосу на потрібну стать */
function genderOf(name: string): "m" | "f" | null {
  return MALE.test(name) ? "m" : FEMALE.test(name) ? "f" : null;
}

const isEnglish = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().startsWith("en");

function browserVoiceFor(style?: { lang?: "en"; gender?: "m" | "f" }) {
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

/** Як саме прочитати: стиль рядка, а без нього — персонаж гри в характері ведучого */
interface Delivery {
  pitch: number;
  rate: number;
  size: number;
  fx: Fx;
  gender?: "m" | "f";
  lang?: "en";
  st?: StVoice;
}

function delivery(style?: SpeechStyle): Delivery {
  if (style) return { ...style, size: style.size ?? 1, fx: style.fx ?? "dry" };
  const p = currentPersona();
  const role = currentRole();
  if (!role) return { pitch: p.pitch, rate: p.rate, size: 1, fx: "dry" };
  return { pitch: p.pitch * role.pitch, rate: p.rate * role.rate, size: role.size ?? 1, fx: role.fx ?? "dry", gender: role.gender, st: role.st };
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
  /** Що сказати (числа вже словами) */
  text: string;
  /** Те саме для титрів — як на екрані */
  caption: string;
  voice: Delivery;
  /** Хто говорить — для титрів */
  who: string | null;
  gain: number;
  /** Пауза після, мс */
  pause: number;
  /** Коментар ведучого: його можна обірвати, щойно гра каже щось нове */
  comment?: boolean;
  /** Після цього моменту репліка вже неактуальна */
  expires: number;
  /** Рушії, які вже не впоралися з цією реплікою */
  skip?: string[];
  /** onStart уже спрацював */
  begun?: boolean;
  /** Репліка зазвучала (для титрів у такт голосу) */
  onStart?: () => void;
}

/** Репліка серверного рушія: від запиту до останнього звуку */
interface Voicing {
  voicing: true;
  playing: Playing | null;
}

/** Скільки репліка може чекати своєї черги, мс */
const MAX_WAIT = 6000;
let queue: Pending[] = [];
let current: SpeechSynthesisUtterance | Voicing | null = null;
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

export interface Caption {
  text: string;
  /** Хто говорить; null — просто ведучий */
  who: string | null;
}
const captionListeners = new Set<(c: Caption | null) => void>();
/** Титри: що ведучий каже просто зараз */
export function onCaption(cb: (c: Caption | null) => void) {
  captionListeners.add(cb);
  return () => void captionListeners.delete(cb);
}

/** Репліка справді зазвучала */
function begin(item: Pending) {
  setSpeaking(true);
  for (const cb of captionListeners) cb({ text: item.caption, who: item.who });
  if (item.begun) return;
  item.begun = true;
  item.onStart?.();
}

/** Наскільки відкритий рот персонажа просто зараз, 0…1 (для рухів у такт голосу) */
export function mouth(): number {
  if (!speakingNow) return 0;
  // Браузерний голос не послухати — рот просто ритмічно рухається
  if (current && !("voicing" in current)) return Math.abs(Math.sin(performance.now() / 95)) * (0.55 + 0.45 * Math.sin(performance.now() / 310));
  return mouthNow();
}

function setSpeaking(on: boolean) {
  if (on === speakingNow) return;
  speakingNow = on;
  for (const cb of speakingListeners) cb(on);
  if (!on) for (const cb of captionListeners) cb(null);
}

function finish(u: SpeechSynthesisUtterance | Voicing) {
  if (current !== u) return;
  current = null;
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  // Подих між реченнями: його тривалість вирішує акторська гра, а не тиша в кінці запису
  if (queue.length && currentItem) resumeAt = Math.max(resumeAt, Date.now() + currentItem.pause / settings.rate);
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
  let engine = next ? activeEngine(next.skip) : null;
  // Piper знає лише українську: англійський рядок читає браузер, якщо вміє
  if (engine === "piper" && next?.voice.lang === "en" && synth?.getVoices().some(isEnglish)) engine = "browser";
  if (next && !engine && queue.length) return pumpQueue();
  if (!next || !engine) {
    setSpeaking(false);
    if (keepAlive) clearInterval(keepAlive);
    keepAlive = null;
    return;
  }
  currentIsComment = !!next.comment;
  currentItem = next;
  if (engine === "browser") speakBrowser(next);
  else speakServer(engine, next);
}

function speakBrowser(next: Pending) {
  const voice = browserVoiceFor(next.voice);
  if (!synth || !voice) return;
  const u = new SpeechSynthesisUtterance(next.text.replaceAll("\u0301", ""));
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = Math.min(2, Math.max(0.5, settings.rate * next.voice.rate));
  u.pitch = Math.min(2, Math.max(0, next.voice.pitch * next.voice.size));
  u.volume = Math.min(1, gainOf(settings.volume));
  u.onend = () => finish(u);
  u.onerror = () => finish(u);
  current = u;
  begin(next);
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

/** Рушій не відповів; двічі поспіль або завис — відпочиває */
function strike(engine: ServerEngine, hung: boolean) {
  const n = (strikes.get(engine) ?? 0) + (hung ? 2 : 1);
  strikes.set(engine, n);
  if (n < 2) return;
  strikes.delete(engine);
  rest(engine);
}

interface Plan {
  url: string;
  /** Швидкість, яку рушій не вміє сам, — робить студія */
  tempo: number;
  size: number;
}

const between = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Що просити в рушія, а що доробити в студії */
function plan(engine: ServerEngine, text: string, v: Delivery): Plan {
  const info = engines.find((e) => e.id === engine);
  let voice = engineVoiceId(engine);
  let size = v.size;
  const nameOf = (id: string) => info?.voices.find((x) => x.id === id)?.name ?? "";
  if (engine === "supertonic" && v.st) {
    voice = v.st;
    // Голос і так інший — персонажеві досить половини «зросту»; карикатури (велетень, бурундук) лишаємо як є
    if (Math.abs(size - 1) <= 0.17) size = 1 + (size - 1) / 2;
  } else if (v.gender && genderOf(nameOf(voice)) !== v.gender) {
    const other = info?.voices.find((x) => genderOf(x.name) === v.gender)?.id;
    if (other) voice = other;
    // Голос лише один (Google) — «підростаємо» чи «меншаємо», щоб персонажі все одно різнилися
    else size *= v.gender === "m" ? 0.84 : 1.12;
  }
  if (v.lang === "en") {
    if (engine === "edge") voice = genderOf(nameOf(voice)) === "f" ? "en-GB-SoniaNeural" : "en-GB-RyanNeural";
    else if (engine === "google") voice = "en";
  }
  // Решта рушіїв не вміє висоти — частину віддаємо зросту
  if (engine !== "edge") size *= Math.sqrt(between(v.pitch, 0.5, 1.6));
  size = between(size, 0.65, 1.5);
  // Менший «зріст» грає повільніше, тож просимо в рушія швидше — і навпаки
  const rate = between((settings.rate * v.rate) / size, 0.5, 2);
  // Google не вміє темпу зовсім, а Supertonic поза цими межами ковтає склади: решту розтягує студія
  const asked = engine === "google" ? 1 : engine === "supertonic" ? between(rate, 0.8, 1.5) : rate;
  const q = new URLSearchParams({
    engine,
    voice,
    rate: asked.toFixed(2),
    pitch: (engine === "edge" ? between(v.pitch, 0.5, 1.6) : 1).toFixed(2),
    // Знак наголосу розуміє лише Supertonic; Edge на ньому ковтає голосну
    text: engine === "supertonic" ? text : text.replaceAll("\u0301", ""),
  });
  // Supertonic читає англійською тим самим голосом
  if (engine === "supertonic" && v.lang === "en") q.set("lang", "en");
  return { url: `/api/tts?${q}`, tempo: rate / asked, size };
}

interface Loading {
  take: Promise<Take | null>;
  stop: AbortController;
  timer: ReturnType<typeof setTimeout>;
  /** Ще вантажиться */
  busy: boolean;
  /** Не скасовувати, хоч репліки нема в черзі (реп вантажить рядки наперед) */
  keep: boolean;
}
/** Змонтовані й ті, що ще вантажаться */
const takes = new Map<string, Loading>();
const keyOf = (p: Plan) => `${p.tempo.toFixed(2)}|${p.url}`;

/** now — репліка вже мала б звучати; ahead — вантажимо наперед (рушій рахує по одній, тож черга може бути довгою); cue — рядок репу */
function take(p: Plan, why: "now" | "ahead" | "cue"): Promise<Take | null> {
  const key = keyOf(p);
  const old = takes.get(key);
  if (old) {
    // Настала черга саме цієї: відлік терпіння починаємо спочатку
    if (old.busy && why === "now") {
      clearTimeout(old.timer);
      old.timer = setTimeout(() => old.stop.abort(), LOAD_LIMIT);
    }
    return old.take;
  }
  const stop = new AbortController();
  const mine: Loading = {
    stop,
    timer: setTimeout(() => stop.abort(), why === "now" ? LOAD_LIMIT : AHEAD_LIMIT),
    keep: why === "cue",
    busy: true,
    take: loadTake(p.url, { signal: stop.signal, tempo: p.tempo }).finally(() => {
      clearTimeout(mine.timer);
      mine.busy = false;
    }),
  };
  mine.take.catch(() => takes.get(key) === mine && takes.delete(key));
  takes.set(key, mine);
  if (takes.size > 24) takes.delete(takes.keys().next().value!);
  return mine.take;
}

/** Гра пішла далі: завантаження, яких уже ніхто не чекає, не мають затримувати нову репліку */
function dropStale(engine: ServerEngine) {
  const need = new Set([...(currentItem ? [currentItem] : []), ...queue].map((q) => keyOf(plan(engine, q.text, q.voice))));
  for (const [key, t] of takes)
    if (t.busy && !t.keep && !need.has(key)) {
      takes.delete(key);
      t.stop.abort();
    }
}

/** Стільки чекаємо на рушій, а тоді ту саму репліку каже наступний, мс */
const LOAD_LIMIT = 5500;
/** Те, що вантажиться наперед, може почекати: перед ним у рушія стоять інші речення, мс */
const AHEAD_LIMIT = 25_000;
/** Скільки речень наперед вантажимо, поки звучить поточне */
const AHEAD = 3;

function preload(engine: ServerEngine) {
  for (const q of queue.slice(0, AHEAD)) if (!q.skip?.length) take(plan(engine, q.text, q.voice), "ahead").catch(() => {});
}

function speakServer(engine: ServerEngine, next: Pending) {
  const me: Voicing = { voicing: true, playing: null };
  current = me;
  const p = plan(engine, next.text, next.voice);
  // Спершу поточне речення, потім наступні: Supertonic рахує по одному
  const mine = take(p, "now");
  preload(engine);
  void (async () => {
    let t: Take | null;
    try {
      t = await mine;
    } catch (e) {
      if (current !== me) return;
      strike(engine, (e as Error).name === "AbortError");
      // Ту саму репліку одразу каже інший рушій
      queue.unshift({ ...next, expires: Math.max(next.expires, Date.now() + 4000), skip: [...(next.skip ?? []), engine] });
      current = null;
      pump();
      return;
    }
    if (current !== me) return;
    strikes.delete(engine);
    cooldown.delete(engine);
    if (!t) return finish(me);
    const playing = await playTake(t, { fx: next.voice.fx, size: p.size, gain: next.gain, onEnd: () => finish(me) });
    if (current !== me) return playing?.stop();
    // Браузер ще не дозволив звук (не було кліку) — мовчки пропускаємо
    if (!playing) return finish(me);
    me.playing = playing;
    begin(next);
    // Якщо подія кінця не прийде — не зависаємо назавжди
    watchdog = setTimeout(() => {
      if (current !== me) return;
      playing.stop();
      finish(me);
    }, (t.buffer.duration / p.size) * 1000 + 2500);
  })();
}

/**
 * Сказати фразу. Поточне речення договорюється, а все, що ще чекало, замінюємо новою фразою
 * (гра вже пішла далі). queue: true — додати в кінець черги (wait — скільки там можна чекати, мс). tight: без подихів між реченнями (реп). force: перебити одразу (кнопка «Перевірити голос»).
 */
export function speak(text: string, opts: { queue?: boolean; force?: boolean; before?: string | null; after?: string | null; style?: SpeechStyle; wait?: number; mood?: Mood | null; tight?: boolean; onStart?: () => void } = {}) {
  if (!activeEngine() || (!opts.force && (!settings.on || isMuted()))) return;
  const now = Date.now();
  const part = (t: string | null | undefined, comment: boolean, wait: number): Pending[] => {
    if (!t) return [];
    const style = comment ? undefined : opts.style;
    const voice = delivery(style);
    const who = style ? null : (currentRole()?.who ?? null);
    return act(t, comment ? null : (opts.mood ?? null))
      .map((b) => ({
        text: style?.lang === "en" ? stripUnspeakable(b.text) : spoken(sayNames(b.text)),
        caption: b.text.replaceAll("\u0301", ""),
        voice: { ...voice, rate: voice.rate * b.rate, pitch: voice.pitch * b.pitch },
        who,
        gain: b.gain,
        pause: opts.tight ? 0 : b.pause,
        comment,
      }))
      .filter((b) => /[\p{L}\d]/u.test(b.text))
      .map((b, i) => ({ ...b, expires: now + wait + i * 15000 }));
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
  else {
    queue = items;
    const engine = activeEngine();
    if (engine && engine !== "browser") dropStale(engine);
  }
  pump();
}

/** Фраза, завантажена наперед: її можна запустити точно на долю біту */
export interface Cue {
  /** Скільки звучить без пришвидшення, с */
  length: number;
  /** Запустити: tempo — пришвидшення, skip — скільки секунд репліки пропустити */
  play: (tempo: number, skip?: number) => void;
  stop: () => void;
  /** Чи ще звучить */
  busy: () => boolean;
}

/** Чи голос зараз узагалі звучить і яким способом */
export function voiceKind(): "server" | "browser" | null {
  const engine = activeEngine();
  if (!engine || !settings.on || isMuted()) return null;
  return engine === "browser" ? "browser" : "server";
}

/**
 * Готує фразу серверного голосу для читання під біт: запис змонтовано впритул до першого звуку, тож рядок
 * стартує точно на своїй долі. null — голосу нема або рушій не відповів.
 */
export async function loadCue(text: string, style: SpeechStyle = { pitch: 1, rate: 1 }): Promise<Cue | null> {
  const engine = activeEngine();
  const clean = style.lang === "en" ? stripUnspeakable(text) : spoken(sayNames(text));
  if (!clean || !engine || voiceKind() !== "server") return null;
  const v = delivery(style);
  const p = plan(engine as ServerEngine, clean, v);
  const t = await take(p, "cue").catch(() => null);
  if (!t) return null;
  let playing: Playing | null = null;
  let run = 0;
  let busy = false;
  const stop = () => {
    run++;
    busy = false;
    playing?.stop();
    playing = null;
  };
  return {
    length: t.buffer.duration / p.size,
    busy: () => busy,
    stop,
    play: (tempo, skip = 0) => {
      stop();
      const mine = run;
      busy = true;
      void playTake(retime(t, tempo), { fx: v.fx, size: p.size, gain: 1, skip: (skip * p.size) / tempo, onEnd: () => mine === run && (busy = false) }).then((x) => {
        if (mine !== run) x?.stop();
        else if (x) playing = x;
        else busy = false;
      });
    },
  };
}

/** Обірвати лише те, що звучить зараз (черга лишається) */
function interruptCurrent() {
  const u = current;
  current = null;
  currentIsComment = false;
  if (watchdog) clearTimeout(watchdog);
  watchdog = null;
  if (u && "voicing" in u) u.playing?.stop();
  else if (u) {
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
  if (u && "voicing" in u) u.playing?.stop();
  else if (u) {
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
    speak(f.main, { before: f.before, after: f.after, style: line.style, mood: moodOf(line.key, line.text) });
  }, [line?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useStopSpeechOnUnmount();
}
