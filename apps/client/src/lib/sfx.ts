import type { Mood } from "./moods";
import { bell, brass, buffer, cymbal, kick, liveAudio, midi, noise, renderOffline, setSynthVolume, snare, tone, vary, wakeAudio } from "./synth";

/**
 * Звуки гри, синтезовані через Web Audio — без файлів (тембри — у synth.ts).
 * Часті звуки щоразу трохи різні, а в урочистих є кілька варіантів — щоб не набридали за вечір.
 * Браузер дозволяє звук лише після взаємодії, тому unlockAudio() викликаємо на перший клік.
 */
let muted = localStorage.getItem("vk.muted") === "1";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const VOL_KEY = "vk.sfx";
let level = readLevel();
setSynthVolume(gainOf(level));

function readLevel() {
  const raw = localStorage.getItem(VOL_KEY);
  const v = raw === null ? NaN : Number(raw);
  return Number.isFinite(v) ? clamp(v) : 0.7;
}

/** Повзунок 0…1 → гучність: 0,7 — звична, 1 — вдвічі гучніше */
function gainOf(v: number) {
  return (v / 0.7) ** 2;
}

export const sfxVolume = () => level;
export function setSfxVolume(v: number) {
  level = clamp(v);
  localStorage.setItem(VOL_KEY, String(level));
  setSynthVolume(gainOf(level));
}

export function unlockAudio() {
  if (!muted) wakeAudio();
}

/** Спільний аудіоконтекст, якщо він уже працює (браузер дозволив звук). Нового не створює */
export function runningAudio(): AudioContext | null {
  return muted ? null : liveAudio();
}

export function isMuted() {
  return muted;
}

export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem("vk.muted", m ? "1" : "0");
  if (!m) unlockAudio();
}

/** Великі звуки просять музику на мить поступитися (слухає music.ts) */
let onAccent: ((sec: number) => void) | null = null;
export function listenAccents(cb: (sec: number) => void) {
  onAccent = cb;
}
const accent = (sec: number) => onAccent?.(sec);

/** Варіант, відмінний від попереднього */
const lastPick = new Map<string, number>();
function variant(key: string, list: (() => void)[]) {
  let i = Math.floor(Math.random() * list.length);
  if (i === lastPick.get(key)) i = (i + 1) % list.length;
  lastPick.set(key, i);
  list[i]();
}

const side = (k = 0.5) => (Math.random() * 2 - 1) * k;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

/** Оплески: сотні окремих долонь, у кожної свій тембр; густішають і розсипаються */
function claps(ch: Float32Array, sr: number) {
  const len = ch.length;
  for (let n = 0; n < (len / sr) * 95; n++) {
    const at = Math.floor(Math.random() ** 0.85 * len * 0.92);
    const env = Math.min(1, at / (sr * 0.25)) * (1 - at / len) ** 0.8;
    const f = (900 + Math.random() * 1500) / sr;
    const amp = env * (0.25 + Math.random() * 0.75);
    const size = Math.floor(sr * (0.012 + Math.random() * 0.014));
    const phase = Math.random() * 6.28;
    for (let i = 0; i < size && at + i < len; i++) {
      const k = 1 - i / size;
      ch[at + i] += (Math.random() * 2 - 1) * (0.45 + 0.55 * Math.sin(phase + 6.283 * f * i)) * amp * k * k * k;
    }
  }
}

/** Клацання пластинок табло: густо, під кінець рідше */
function clicks(ch: Float32Array, sr: number) {
  const len = ch.length;
  const click = Math.floor(sr * 0.007);
  for (let at = 0; at < len; ) {
    const fade = Math.min(1, (len - at) / (len * 0.45));
    const amp = (0.45 + Math.random() * 0.55) * fade;
    let low = 0;
    for (let i = 0; i < click && at + i < len; i++) {
      low += ((Math.random() * 2 - 1) - low) * 0.55;
      ch[at + i] += low * amp * (1 - i / click) ** 3;
    }
    at += Math.floor(sr * (0.011 + Math.random() * 0.02 + (1 - fade) * 0.05));
  }
}

const chord = (notes: number[], dur: number, vol: number, delay: number) => notes.forEach((m, i) => brass(midi(m), dur, vol, delay, { pan: (i / Math.max(1, notes.length - 1) - 0.5) * 0.7, wet: 0.25 }));

/** Відповіді одна за одною піднімаються гамою */
let popStep = 0;
let popAt = 0;

/** Позивні за настроєм: удар — рівно на 0,38 с, коли сходяться шторки заставки */
const HIT = 0.38;
const STINGS: Record<Mood, (n: number[]) => void> = {
  party: (n) => {
    n.forEach((d, i) => tone({ freq: midi(60 + d), dur: 0.16, type: "square", vol: 0.07, lp: 2600, delay: HIT + i * 0.13, wet: 0.2 }));
    chord([60, 64, 67, 70], 0.5, 0.055, HIT + n.length * 0.13);
    [0, 2, 4].forEach((i) => kick(HIT + i * 0.13));
    [1, 3].forEach((i) => snare(HIT + i * 0.13, 0.18));
  },
  lounge: (n) => {
    [57, 60, 64, 67, 71].forEach((m, i) => bell(midi(m), 1.5, 0.07, HIT + i * 0.035, { ratio: 1, bright: 1.1, pan: (i - 2) * 0.2, wet: 0.35 }));
    n.slice(0, 4).forEach((d, i) => bell(midi(72 + d), 0.8, 0.09, HIT + 0.3 + i * 0.17, { ratio: 1, bright: 1.4, wet: 0.35 }));
    [0, 0.3, 0.51].forEach((d) => noise(0.05, 0.07, HIT + d, 7000));
    tone({ freq: midi(45), dur: 0.7, type: "triangle", vol: 0.24, delay: HIT });
  },
  intrigue: (n) => {
    [0, 1, 2, 3].forEach((i) => tone({ freq: midi(40 + [0, 1, 2, 1][i]), dur: 0.28, type: "sawtooth", vol: 0.13, lp: 700, delay: HIT + i * 0.2 }));
    n.slice(0, 3).forEach((d, i) => tone({ freq: midi(64 + d), dur: 0.22, type: "triangle", vol: 0.12, vib: 25, delay: HIT + 0.1 + i * 0.2, wet: 0.5 }));
    [52, 59, 63, 66].forEach((m) => tone({ freq: midi(m), dur: 1.2, type: "sawtooth", vol: 0.04, lp: 2200, lpTo: 500, delay: HIT + 0.8, wet: 0.5 }));
  },
  arcade: (n) => {
    [...n, 12, 16, 19, 24].forEach((d, i) => tone({ freq: midi(64 + d), dur: 0.09, type: "square", vol: 0.075, delay: HIT + i * 0.075, wet: 0.1 }));
    const end = HIT + (n.length + 4) * 0.075;
    [76, 80, 83].forEach((m) => tone({ freq: midi(m), dur: 0.5, type: "square", vol: 0.04, vib: 18, delay: end, wet: 0.2 }));
    [0, 0.3, 0.6].forEach((d) => kick(HIT + d, 0.45));
  },
  circus: (n) => {
    [0, 1, 2, 3].forEach((i) => {
      tone({ freq: midi(i % 2 ? 43 : 48), dur: 0.16, type: "triangle", vol: 0.26, delay: HIT + i * 0.24 });
      [60, 64, 67].forEach((m) => tone({ freq: midi(m), dur: 0.1, type: "square", vol: 0.03, lp: 2400, delay: HIT + 0.12 + i * 0.24 }));
    });
    n.forEach((d, i) => tone({ freq: midi(72 + d), dur: 0.13, type: "triangle", vol: 0.15, delay: HIT + i * 0.12, wet: 0.2 }));
    noise(0.3, 0.2, HIT + 0.98, 5200, { type: "highpass", wet: 0.2 });
  },
  neon: (n) => {
    [45, 57, 60, 64].forEach((m) => tone({ freq: midi(m), dur: 1.5, type: "sawtooth", vol: 0.055, lp: 4200, lpTo: 350, detune: 9, delay: HIT, wet: 0.4 }));
    n.forEach((d, i) => tone({ freq: midi(69 + d), dur: 0.2, type: "sawtooth", vol: 0.06, lp: 3200, delay: HIT + 0.25 + i * 0.125, wet: 0.45, pan: i % 2 ? 0.5 : -0.5 }));
    kick(HIT, 0.6);
    snare(HIT + 0.5, 0.3, 0.6);
  },
  spooky: (n) => {
    [38, 44, 50].forEach((m) => tone({ freq: midi(m), dur: 1.9, type: "sawtooth", vol: 0.07, lp: 900, lpTo: 180, detune: 14, delay: HIT, wet: 0.6 }));
    n.slice(0, 4).forEach((d, i) => bell(midi(74 + [0, 1, 7, 6][i] - (d % 2)), 1.1, 0.08, HIT + 0.15 + i * 0.26, { ratio: 2.76, bright: 1.8, wet: 0.7 }));
    noise(1.6, 0.1, HIT, 500, { to: 180, attack: 0.3, wet: 0.5 });
  },
  hiphop: (n) => {
    // скретч, бас і два плескання
    [0, 0.09, 0.16].forEach((d, i) => noise(0.08, 0.3, HIT - 0.2 + d, i % 2 ? 2600 : 900, { to: i % 2 ? 800 : 3000, q: 4 }));
    tone({ freq: 95, to: 41, dur: 1.1, vol: 0.3, delay: HIT });
    [0.42, 1.05].forEach((d) => snare(HIT + d, 0.3, 0.3));
    n.slice(0, 4).forEach((d, i) => bell(midi(57 + d), 0.5, 0.11, HIT + i * 0.21, { ratio: 1, bright: 0.9, wet: 0.2 }));
  },
};

/** Ноти позивного: у кожної гри свої, але завжди ті самі */
function motif(id: string) {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return [0, 1, 2, 3, 4].map((i) => (i === 0 ? 0 : PENTA[(h >>> (i * 4)) % 7]));
}

const SOUNDS = {
  /* ── Інтерфейс і ведучий ── */

  /** Гравець зайшов: дзвінке «та-дам», щоразу від іншої ноти */
  join: () => {
    const root = 72 + PENTA[Math.floor(Math.random() * 4)];
    bell(midi(root), 0.35, 0.16, 0, { ratio: 2, bright: 1.2, wet: 0.25 });
    bell(midi(root + 7), 0.6, 0.18, 0.09, { ratio: 2, bright: 1.2, wet: 0.35 });
    noise(0.12, 0.08, 0, 1800, { to: 5000 });
  },
  /** Хтось відповів: одна за одною — вище гамою */
  pop: () => {
    const now = Date.now();
    popStep = now - popAt < 7000 ? Math.min(popStep + 1, PENTA.length - 1) : 0;
    popAt = now;
    const f = midi(69 + PENTA[popStep]);
    tone({ freq: f * 0.72, to: f, dur: 0.07, vol: 0.26, attack: 0.003 });
    bell(f * 2, 0.22, 0.06, 0.03, { ratio: 2, wet: 0.2 });
  },
  reaction: () => {
    const f = midi(76 + PENTA[Math.floor(Math.random() * 6)]);
    tone({ freq: f * 0.8, to: f, dur: 0.07, vol: 0.08, pan: side(0.8), wet: 0.2 });
  },
  /** Дерев'яна коробочка метронома */
  tick: () => {
    tone({ freq: vary(1150, 0.01), to: 900, dur: 0.05, type: "triangle", vol: 0.13, attack: 0.001 });
    noise(0.015, 0.08, 0, 3200, { q: 3 });
  },
  /** Останні секунди: що менше лишилося, то вище й напруженіше */
  tickUrgent: (left = 3) => {
    const f = 1180 * Math.pow(1.06, Math.max(0, 5 - left));
    tone({ freq: f, dur: 0.09, type: "square", vol: 0.06, lp: 4200, attack: 0.001, wet: 0.1 });
    tone({ freq: 92, to: 52, dur: 0.16, vol: 0.13, attack: 0.002 });
  },
  whoosh: () => {
    const p = Math.random() < 0.5 ? -0.5 : 0.5;
    noise(0.42, 0.26, 0, vary(420, 0.15), { to: 2600, q: 1.4, attack: 0.16, pan: p, wet: 0.15 });
    noise(0.26, 0.12, 0.16, 2600, { to: 700, q: 1.2, attack: 0.05, pan: -p, wet: 0.2 });
  },
  /** Барабанний дріб перед розкриттям: наростає й закінчується ударом тарілки */
  drumroll: (dur = 1.2) => {
    const n = Math.floor(dur / 0.045);
    accent(dur + 0.3);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      noise(0.055, (0.06 + k * k * 0.2) * vary(1, 0.2), i * 0.045, 1900, { q: 0.7, pan: i % 2 ? 0.12 : -0.12 });
      if (i % 2 === 0) tone({ freq: 190, to: 150, dur: 0.05, type: "triangle", vol: 0.04 + k * 0.08, delay: i * 0.045 });
    }
    cymbal(dur, 0.13, 0.9);
    kick(dur, 0.2);
  },
  /** Правильно! */
  ding: () =>
    variant("ding", [
      () => [72, 76, 79, 84].forEach((m, i) => bell(midi(m), 0.7, 0.13, i * 0.065, { ratio: 2, bright: 1.1, pan: (i - 1.5) * 0.2, wet: 0.3 })),
      () => [79, 84].forEach((m, i) => [0, 4].forEach((d) => bell(midi(m + d), 0.8, 0.1, i * 0.11, { ratio: 2, bright: 1.2, wet: 0.3 }))),
      () => [74, 78, 81, 86, 90].forEach((m, i) => bell(midi(m), 0.6, 0.11, i * 0.05, { ratio: 3, bright: 0.9, wet: 0.35 })),
    ]),
  /** Пружина: м'яке «бо-о-інг» */
  boing: () => {
    const f = vary(190, 0.1);
    [0, 1, 2, 3].forEach((i) => tone({ freq: f * (1.5 - i * 0.12), to: f * (0.9 + i * 0.05), dur: 0.12, type: "triangle", vol: 0.24 - i * 0.05, delay: i * 0.09 }));
    tone({ freq: f * 2, to: f, dur: 0.4, type: "sawtooth", vol: 0.04, lp: 1600, vib: 120 });
  },
  /** Неправильно: сумний тромбон, гудок або все розсипалось */
  wrong: () =>
    variant("wrong", [
      () => [58, 57, 56, 55].forEach((m, i) => tone({ freq: midi(m), to: i === 3 ? midi(m - 1.5) : undefined, dur: i === 3 ? 0.75 : 0.22, type: "sawtooth", vol: 0.12, lp: 1300, lpTo: 600, vib: i === 3 ? 45 : 0, hold: i === 3 ? 0.35 : 0.1, delay: i * 0.2, wet: 0.2 })),
      () => [0, 0.17].forEach((d, i) => [110, 116.5, 220].forEach((f) => tone({ freq: f, dur: i ? 0.42 : 0.13, type: "square", vol: 0.065, lp: 1500, hold: i ? 0.25 : 0.06, delay: d }))),
      () => {
        [67, 63, 60, 54].forEach((m, i) => tone({ freq: midi(m), to: midi(m - 2), dur: 0.18, type: "triangle", vol: 0.2, delay: i * 0.1 }));
        tone({ freq: 95, to: 48, dur: 0.35, vol: 0.4, delay: 0.42 });
        noise(0.2, 0.14, 0.42, 600);
      },
    ]),
  /** Хтось підклав свиню: кроки навшпиньки й підозрілий акорд */
  sneaky: () => {
    [52, 55, 58, 61].forEach((m, i) => tone({ freq: midi(m), dur: 0.13, type: "triangle", vol: 0.24, delay: i * 0.13, wet: 0.15 }));
    [58, 61, 64].forEach((m) => tone({ freq: midi(m + 6), dur: 0.7, type: "sawtooth", vol: 0.04, lp: 2000, lpTo: 600, vib: 30, delay: 0.56, wet: 0.4 }));
  },
  /** Приємна несподіванка: чарівні дзвіночки вгору */
  surprise: () => {
    accent(1);
    [0, 2, 4, 7, 9, 12, 14, 16].forEach((d, i) => bell(midi(74 + d), 0.6, 0.075, i * 0.045, { ratio: 3, pan: (i / 7 - 0.5) * 1.2, wet: 0.45 }));
    chord([62, 66, 69, 74], 0.6, 0.045, 0.4);
    cymbal(0.4, 0.07, 1);
  },
  /** Фанфари раунду */
  fanfare: () => {
    accent(1.6);
    const play = (line: [number, number, number][], end: number[], at: number) => {
      line.forEach(([m, d, len]) => brass(midi(m), len, 0.075, d, { wet: 0.25 }));
      chord(end, 0.95, 0.045, at);
      kick(at, 0.28);
      cymbal(at, 0.1, 1.2);
      line.forEach(([, d]) => snare(d, 0.09, 0.1));
    };
    variant("fanfare", [
      () => play([[67, 0, 0.13], [67, 0.13, 0.13], [67, 0.26, 0.13], [72, 0.39, 0.3]], [60, 64, 67, 72, 76], 0.7),
      () => play([[65, 0, 0.2], [69, 0.17, 0.2], [72, 0.34, 0.2]], [65, 69, 72, 77], 0.52),
      () => play([[74, 0, 0.1], [69, 0.12, 0.1], [74, 0.24, 0.1], [78, 0.36, 0.28]], [62, 66, 69, 74, 81], 0.64),
      () => play([[70, 0, 0.28], [70, 0.3, 0.1], [72, 0.42, 0.1], [74, 0.54, 0.1]], [58, 62, 65, 70, 77], 0.68),
    ]);
  },
  /** Фінал гри: довгі фанфари, литаври й оплески зали */
  victory: () => {
    accent(4);
    ([[67, 0], [67, 0.16], [67, 0.32], [72, 0.48], [71, 0.8], [72, 0.96], [76, 1.12]] as const).forEach(([m, d], i) => brass(midi(m), i === 3 ? 0.32 : 0.16, 0.1, d, { wet: 0.3 }));
    chord([53, 60, 65, 69], 0.4, 0.06, 1.44);
    chord([55, 62, 67, 71], 0.4, 0.06, 1.84);
    chord([48, 60, 64, 67, 72, 79], 1.9, 0.055, 2.24);
    [0, 0.48, 1.44, 1.84, 2.24].forEach((d) => tone({ freq: 98, to: 64, dur: 0.5, vol: 0.38, delay: d, wet: 0.3 }));
    [0, 1, 2, 3, 4, 5].forEach((i) => snare(1.96 + i * 0.045, 0.06 + i * 0.02));
    cymbal(2.24, 0.15, 2.2);
    [84, 88, 91, 96].forEach((m, i) => bell(midi(m), 1, 0.05, 2.34 + i * 0.09, { ratio: 2, pan: (i - 1.5) * 0.4, wet: 0.5 }));
    buffer("claps-long", 4, claps, 0.42, 2.1, { wet: 0.2 });
  },
  /** Оплески */
  applause: () => buffer("claps", 2.4, claps, 0.42, 0, { wet: 0.2 }),
  /** Заставка гри: вжух і позивний у настрої гри; ноти в кожної гри свої */
  sting: (mood: Mood = "party", id = "") => {
    accent(1.8);
    noise(HIT + 0.05, 0.22, 0, 500, { to: 3800, q: 1.2, attack: HIT, wet: 0.1 });
    tone({ freq: 98, to: 49, dur: 0.6, vol: 0.36, delay: HIT });
    STINGS[mood](motif(id));
  },
  /** Новий раунд: справжній гонг — нестрункі обертони, що пливуть */
  gong: () => {
    accent(1.3);
    const f = vary(104, 0.05);
    [1, 1.51, 2.03, 2.74, 3.76].forEach((r, i) => tone({ freq: f * r * 1.015, to: f * r, dur: 2 - i * 0.28, type: "sine", vol: 0.27 / (i * 0.75 + 1), attack: 0.004 + i * 0.012, detune: i ? 5 : 0, wet: 0.3, pan: (i - 2) * 0.15 }));
    noise(0.5, 0.05, 0.01, 2400, { to: 900, wet: 0.4 });
    noise(0.03, 0.16, 0, 500);
  },
  /** Табло-перекидка: клацання пластинок, що рідшає під кінець */
  flaps: (dur = 1.2, vol = 0.1) => buffer(`flaps-${dur.toFixed(1)}`, dur, clicks, vol * 1.6),

  /* ── Удари й поверхні ── */

  /** Удар бити по шайбі; сила 0…1 */
  puck: (power = 0.5) => {
    const p = clamp(power);
    tone({ freq: vary(380 + p * 260, 0.06), to: 170, dur: 0.06 + p * 0.03, type: "triangle", vol: 0.1 + p * 0.18, attack: 0.001 });
    noise(0.03 + p * 0.02, 0.06 + p * 0.16, 0, vary(2400, 0.15), { q: 0.8, wet: p * 0.15 });
  },
  /** Об бортик */
  wall: () => {
    noise(0.045, 0.08, 0, vary(1300, 0.2), { q: 1.5 });
    tone({ freq: vary(260, 0.1), to: 150, dur: 0.05, type: "triangle", vol: 0.065, attack: 0.001 });
  },
  /** Штанга */
  post: () => {
    const f = vary(1250, 0.03);
    bell(f, 0.7, 0.1, 0, { ratio: 1.41, bright: 1.3, wet: 0.35 });
    tone({ freq: f * 0.5, dur: 0.12, type: "triangle", vol: 0.1 });
  },
  /** М'який глухий удар; сила 0…1 */
  thud: (power = 0.5) => {
    const p = clamp(power);
    tone({ freq: vary(130 + p * 40, 0.08), to: 46, dur: 0.14 + p * 0.12, vol: 0.16 + p * 0.32, attack: 0.002 });
    noise(0.07 + p * 0.05, 0.07 + p * 0.18, 0, vary(480, 0.2), { type: "lowpass" });
  },
  /** Деталь стала на місце */
  clank: () => {
    bell(vary(520, 0.08), 0.22, 0.09, 0, { ratio: 2.41, bright: 1.8, pan: side(0.3) });
    noise(0.04, 0.12, 0, 3000);
    tone({ freq: 150, to: 90, dur: 0.07, vol: 0.16 });
  },
  /** Скляна банка стала на стіл: стук денця й короткий дзвін */
  jar: (power = 1) => {
    const pan = side(0.4);
    tone({ freq: vary(210, 0.08), to: 120, dur: 0.07, vol: 0.2 * power, attack: 0.002, pan });
    bell(vary(1650, 0.1), 0.3, 0.05 * power, 0.002, { ratio: 1.57, bright: 1.3, pan, wet: 0.15 });
    noise(0.03, 0.09 * power, 0, 2400, { pan });
  },
  /** Метал по металу: скрегіт і дзвін; сила 0…1 */
  metalHit: (power = 0.6) => {
    const p = clamp(power);
    const pan = side(0.5);
    noise(0.1 + p * 0.14, 0.14 + p * 0.2, 0, vary(3300, 0.25), { q: 1.6, pan, wet: 0.15 });
    noise(0.16 + p * 0.1, 0.1 + p * 0.12, 0.01, vary(1500, 0.2), { to: 700, q: 3, pan });
    [1, 1.52, 2.37].forEach((r, i) => bell(vary(340, 0.12) * r, 0.25 + p * 0.3, 0.05 + p * 0.05, i * 0.004, { ratio: 1.73, bright: 2.4, pan, wet: 0.2 }));
    tone({ freq: 170, to: 58, dur: 0.12 + p * 0.1, vol: 0.12 + p * 0.22, attack: 0.002 });
  },
  /** Пневматика: різкий видих і клац */
  piston: () => {
    noise(0.05, 0.34, 0, 2300);
    noise(0.36, 0.2, 0.02, 4200, { to: 1500, attack: 0.01, wet: 0.15 });
    tone({ freq: 95, to: 240, dur: 0.12, type: "triangle", vol: 0.26, attack: 0.002 });
  },
  /** Важка залізяка гепнулась об сталеву підлогу */
  metalDrop: (power = 0.7) => {
    const p = clamp(power);
    tone({ freq: vary(105, 0.1), to: 36, dur: 0.3 + p * 0.2, vol: 0.22 + p * 0.24, attack: 0.002 });
    noise(0.12, 0.16 + p * 0.14, 0, 1100, { type: "lowpass", to: 260, wet: 0.3 });
    [0, 0.09, 0.15].forEach((d, i) => bell(vary(230 + i * 90, 0.1), 0.4, (0.09 - i * 0.022) * (0.5 + p), d, { ratio: 2.31, bright: 2, pan: side(0.5), wet: 0.3 }));
  },
  /** Тріск дерева */
  crack: () => {
    [0, 0.03, 0.075].forEach((d, i) => noise(0.05, 0.36 - i * 0.08, d, vary([2800, 1700, 3400][i], 0.15), { q: 1.2, wet: 0.15, pan: side(0.4) }));
    tone({ freq: 210, to: 70, dur: 0.15, type: "triangle", vol: 0.2 });
  },
  /** Крига дала тріщину: довгий дзвінкий тріск */
  iceCrack: () => {
    noise(0.04, 0.24, 0, 3600);
    [0.05, 0.11, 0.2].forEach((d) => noise(0.05, 0.12, d, vary(2900, 0.3), { q: 2, pan: side(0.7), wet: 0.4 }));
    tone({ freq: vary(1900, 0.15), to: 380, dur: 0.3, vol: 0.06, delay: 0.02, wet: 0.6 });
  },
  /** Скрип дверей чи мостини */
  creak: () => {
    const f = 190 + Math.random() * 120;
    const p = side(0.7);
    for (let i = 0; i < 9; i++) tone({ freq: f + i * 13 + Math.random() * 20, to: f + i * 20, dur: 0.075, type: "sawtooth", vol: 0.11, lp: 1900, delay: i * 0.06 + Math.random() * 0.015, pan: p, wet: 0.35 });
  },
  /** Три глухі удари в двері */
  knock: () => {
    accent(1.2);
    [0, 0.34, 0.68].forEach((d) => {
      tone({ freq: 128, to: 62, dur: 0.12, vol: 0.42, delay: d, attack: 0.002, wet: 0.4 });
      noise(0.05, 0.16, d, 420, { wet: 0.4 });
    });
  },
  /** Кулька чи монетка впала в лунку: цокотить і стихає */
  cup: () => {
    [0, 0.07, 0.125, 0.165].forEach((d, i) => tone({ freq: vary(700 - i * 60, 0.05), to: 420, dur: 0.045, type: "triangle", vol: 0.24 - i * 0.045, delay: d, attack: 0.001 }));
    [76, 81, 88].forEach((m, i) => bell(midi(m), 0.6, 0.1, 0.2 + i * 0.07, { ratio: 2, wet: 0.35 }));
  },
  /** Трамплін: пружина вгору */
  /** Кулька цокає об кілочок: нота залежить від місця на полі (0..1), тож залп бринить мелодією */
  pin: (at = 0.5) => {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    bell(midi(76 + scale[Math.max(0, Math.min(10, Math.round(at * 10)))]), 0.22, 0.05, 0, { ratio: 3, bright: 0.5, wet: 0.12 });
  },
  spring: () => {
    tone({ freq: 180, to: 760, dur: 0.24, type: "triangle", vol: 0.2, vib: 90 });
    noise(0.3, 0.1, 0.02, 700, { to: 2600, attack: 0.1 });
  },

  /* ── Постріли й вибухи ── */

  shot: () => {
    noise(0.1, 0.17, 0, vary(1100, 0.15), { to: 320, q: 0.6, wet: 0.12 });
    tone({ freq: vary(230, 0.08), to: 62, dur: 0.13, type: "triangle", vol: 0.17, attack: 0.001 });
  },
  ricochet: () => tone({ freq: 1500 + Math.random() * 900, to: 700, dur: 0.11, type: "triangle", vol: 0.09, pan: side(0.8), wet: 0.35 }),
  /** Гармата: низько й розкотисто */
  cannon: () => {
    accent(0.7);
    tone({ freq: 135, to: 34, dur: 0.55, vol: 0.42, attack: 0.002 });
    noise(0.5, 0.36, 0, 900, { type: "lowpass", to: 140, wet: 0.4 });
    noise(0.05, 0.2, 0, 2600);
  },
  boom: () => {
    accent(0.9);
    tone({ freq: vary(125, 0.08), to: 30, dur: 0.75, vol: 0.4, attack: 0.002 });
    noise(0.85, 0.34, 0, 1600, { type: "lowpass", to: 110, wet: 0.35 });
    noise(0.07, 0.3, 0, 2400);
    // Сиплються уламки
    for (let i = 0; i < 7; i++) noise(0.04, 0.06, 0.22 + Math.random() * 0.55, vary(2600, 0.5), { q: 3, pan: side(0.9), wet: 0.2 });
  },
  /** Грім: сухий тріск розряду й довгі перекати */
  thunder: (power = 1) => {
    accent(0.8 * power);
    if (power > 0.5) for (const at of [0, 0.035, 0.09]) noise(0.05, 0.3 * power, at, vary(3400, 0.3), { to: 700, pan: side(0.6) });
    noise(1.1, 0.42 * power, 0.05, 520, { type: "lowpass", to: 70, wet: 0.5 });
    tone({ freq: 74, to: 28, dur: 0.9, vol: 0.32 * power, attack: 0.01, delay: 0.05 });
    for (let i = 0; i < 4; i++) noise(0.7, 0.17 * power, 0.5 + i * 0.34 + Math.random() * 0.15, vary(210, 0.3), { type: "lowpass", to: 60, attack: 0.12, pan: side(0.9), wet: 0.55 });
  },
  shieldHit: () => {
    bell(vary(880, 0.04), 0.5, 0.13, 0, { ratio: 1.5, bright: 2.2, wet: 0.35 });
    tone({ freq: 1320, to: 560, dur: 0.22, vol: 0.09 });
  },
  /** Сирена гола: два ревуни та зала */
  horn: () => {
    accent(1.4);
    [146.8, 220, 277.2, 370].forEach((f, i) => tone({ freq: f, dur: 1.15, type: "sawtooth", vol: 0.075, lp: 1900, hold: 0.8, attack: 0.03, detune: 9, pan: (i - 1.5) * 0.3, wet: 0.35 }));
    tone({ freq: 73.4, dur: 1.1, type: "square", vol: 0.07, lp: 500, hold: 0.8, attack: 0.03 });
  },

  /* ── Призи ── */

  pickup: () => {
    const root = 76 + [0, 2, 4][Math.floor(Math.random() * 3)];
    [0, 4, 7, 12].forEach((d, i) => tone({ freq: midi(root + d), dur: 0.12, type: "triangle", vol: 0.14, delay: i * 0.045, wet: 0.2 }));
    bell(midi(root + 12), 0.45, 0.06, 0.15, { ratio: 3, wet: 0.3 });
  },
  /** Монета: два дзвінкі тони */
  coin: () => {
    const f = midi(83 + Math.floor(Math.random() * 3));
    bell(f, 0.1, 0.11, 0, { ratio: 2, bright: 0.7 });
    bell(f * 1.335, 0.6, 0.13, 0.07, { ratio: 2, bright: 0.8, wet: 0.25 });
  },

  /* ── Вода, піна, вітер ── */

  /** Дзвони по нотах: кожен свій, щоб мелодію можна було запам'ятати на слух */
  chime: (i = 0) => {
    const f = midi([60, 64, 67, 69, 72][i % 5]);
    bell(f, 1.5, 0.2, 0, { ratio: 2.76, bright: 1.5, wet: 0.4 });
    bell(f / 2, 1.1, 0.08, 0, { ratio: 2, bright: 0.8, wet: 0.3 });
  },
  splash: () => {
    noise(0.75, 0.34, 0, 1500, { to: 380, q: 0.6, wet: 0.2 });
    noise(0.4, 0.13, 0.08, 3400, { to: 1500, attack: 0.05 });
    [0.18, 0.27, 0.4, 0.52].forEach((d) => tone({ freq: vary(520, 0.3), to: vary(1000, 0.2), dur: 0.05, vol: 0.06, delay: d, pan: side(0.6) }));
  },
  /** Рідина піднімається в колбі: булькає дедалі вище, поки не стане на свій градус */
  pour: (dur = 3, k = 0.5) => {
    noise(dur, 0.16, 0, 340, { to: 500 + k * 1500, q: 0.9, attack: 0.3, wet: 0.2 });
    tone({ freq: 110, to: 130 + k * 330, dur, type: "triangle", vol: 0.08, attack: 0.4, wet: 0.2 });
    const n = Math.round(dur * 9);
    for (let i = 0; i < n; i++) {
      const f = 220 + (i / n) * k * 900 + Math.random() * 140;
      tone({ freq: f, to: f * 1.8, dur: 0.06, vol: 0.05 + Math.random() * 0.05, delay: (i / n) * dur + Math.random() * 0.08, pan: side(0.7) });
    }
    accent(dur);
  },
  /** Шубовсть у воду */
  plop: () => {
    tone({ freq: 190, to: 620, dur: 0.1, vol: 0.28, attack: 0.004 });
    tone({ freq: 240, to: 70, dur: 0.18, vol: 0.26, delay: 0.02 });
    noise(0.5, 0.24, 0.05, 900, { to: 400, q: 0.7, wet: 0.2 });
    [0.2, 0.32].forEach((d) => tone({ freq: vary(480, 0.2), to: 900, dur: 0.05, vol: 0.08, delay: d }));
  },
  /** Вогнегасник: шипить піна */
  hiss: () => {
    noise(1.1, 0.3, 0, 5200, { to: 3000, q: 0.5, attack: 0.04 });
    noise(0.6, 0.13, 0.04, 2200, { attack: 0.05 });
  },
  /** Сніжка розбилась */
  puff: () => {
    noise(0.14, 0.32, 0, 1300, { to: 500, q: 0.6 });
    tone({ freq: 170, to: 80, dur: 0.09, vol: 0.2 });
  },
  /** Свічку задуто: подих і дим */
  snuff: () => {
    noise(0.45, 0.26, 0, 900, { to: 420, attack: 0.09, wet: 0.2 });
    noise(0.8, 0.06, 0.2, 3600, { attack: 0.1, wet: 0.4 });
  },

  /* ── Живе й моторошне ── */

  /** Альбатрос: хрипке «ка-а-ак!» */
  squawk: () => {
    const p = side(0.6);
    [[0, 620, 380, 0.17], [0.2, 720, 410, 0.26]].forEach(([d, f, to, dur]) => {
      tone({ freq: vary(f), to, dur, type: "sawtooth", vol: 0.18, lp: 2900, vib: 160, delay: d, pan: p, wet: 0.2 });
      noise(dur, 0.07, d, 1700, { q: 3, pan: p });
    });
  },
  /** Дзьоб стукає */
  peck: () => {
    tone({ freq: vary(1700), to: 800, dur: 0.03, type: "triangle", vol: 0.18, attack: 0.001 });
    noise(0.04, 0.16, 0, 2600);
  },
  /** Пищалка в животі іграшки */
  squeak: () => {
    const f = vary(1250, 0.1);
    tone({ freq: f, to: f * 1.85, dur: 0.09, type: "triangle", vol: 0.22 });
    tone({ freq: f * 1.8, to: f * 1.04, dur: 0.13, type: "triangle", vol: 0.18, delay: 0.09 });
  },
  /** Удар серця: тук-тук */
  heartbeat: (vol = 0.3) => {
    tone({ freq: 66, to: 40, dur: 0.17, vol: vol * 1.25, attack: 0.008 });
    tone({ freq: 58, to: 36, dur: 0.21, vol, delay: 0.22, attack: 0.008 });
    noise(0.06, vol * 0.2, 0, 160, { type: "lowpass" });
  },
  /** Воно знайшло: низьке гарчання з ударом */
  growl: () => {
    accent(1.4);
    [74, 79, 111].forEach((f) => tone({ freq: f, to: f * 0.5, dur: 1.1, type: "sawtooth", vol: 0.13, lp: 850, lpTo: 260, vib: 140, wet: 0.35 }));
    [1180, 1255].forEach((f) => tone({ freq: f, to: f * 1.5, dur: 0.6, type: "sawtooth", vol: 0.022, wet: 0.7 }));
    noise(0.9, 0.28, 0, 320, { to: 120, wet: 0.3 });
    kick(0, 0.5, 110);
  },
  /** Дзвін на ратуші: великий, з довгим гулом */
  toll: (times = 1) => {
    for (let i = 0; i < times; i++) {
      bell(midi(43), 3.4, 0.24, i * 1.5, { ratio: 2.41, bright: 1.5, wet: 0.7 });
      bell(midi(50.2), 2.6, 0.1, i * 1.5 + 0.01, { ratio: 1.6, bright: 1, wet: 0.7 });
      tone({ freq: midi(31), dur: 1.6, vol: 0.16, delay: i * 1.5, wet: 0.4 });
    }
  },
  /** Старе авто проїжджає повз */
  motor: () => {
    for (let i = 0; i < 46; i++) {
      const k = Math.sin((i / 46) * Math.PI);
      tone({ freq: 46 + k * 16, to: 38, dur: 0.12, type: "sawtooth", vol: 0.012 + k * 0.075, lp: 320 + k * 500, delay: i * 0.145, pan: (i / 23 - 1) * 0.8 });
    }
    noise(6.4, 0.07, 0, 300, { to: 460, attack: 2.6, wet: 0.2 });
  },
  /** Далекий потяг: свисток і стукіт коліс */
  train: () => {
    [0, 0.75].forEach((d, i) => [622, 740, 932].forEach((f) => tone({ freq: f * 0.98, to: f, dur: i ? 1.5 : 0.5, type: "sawtooth", vol: 0.028, lp: 1900, vib: 12, hold: i ? 0.9 : 0.25, attack: 0.06, delay: d, wet: 0.8 })));
    for (let i = 0; i < 20; i++) [0, 0.11].forEach((d) => noise(0.06, 0.13 * (1 - i / 24), 1.9 + i * 0.3 + d, 260, { to: 120, wet: 0.35, pan: 0.7 - i / 14 }));
  },
  /** Виття десь за містом */
  howl: () => {
    [1, 1.004].forEach((k) => {
      tone({ freq: 310 * k, to: 560 * k, dur: 0.55, type: "triangle", vol: 0.05, lp: 1300, attack: 0.18, hold: 0.3, wet: 0.9 });
      tone({ freq: 560 * k, to: 430 * k, dur: 1.9, type: "triangle", vol: 0.055, lp: 1200, attack: 0.05, hold: 0.7, vib: 22, delay: 0.5, wet: 0.9 });
    });
  },
  /** Клавіша магнітофона: клац і тихе гудіння мотора */
  tapeKey: () => {
    noise(0.03, 0.3, 0, 2600, { to: 900 });
    kick(0.012, 0.22, 170);
    noise(0.025, 0.14, 0.07, 1700);
  },
  /** Перемотування: цвірінькання плівки, що розганяється */
  rewind: (dur = 1.1) => {
    for (let i = 0; i < dur * 22; i++) {
      const k = i / (dur * 22);
      tone({ freq: 900 + k * 1500 + Math.random() * 500, to: 700 + k * 1600, dur: 0.05, type: "sawtooth", vol: 0.022 * Math.sin(Math.PI * (0.1 + k * 0.85)), lp: 3600, delay: i / 22 });
    }
    noise(dur, 0.05, 0, 1400, { to: 3400, attack: 0.2 });
  },
  /** Штамп на папері */
  stamp: () => {
    kick(0, 0.34, 120);
    noise(0.05, 0.3, 0, 900, { to: 300 });
    noise(0.14, 0.06, 0.05, 2400, { wet: 0.2 });
  },
  /** Карта ковзає з колоди */
  card: () => {
    noise(0.07, 0.16, 0, 3400, { to: 1500, attack: 0.012 });
    noise(0.02, 0.12, 0.06, 1500);
  },
  /** Картою об стіл */
  slap: () => {
    noise(0.035, 0.34, 0, 1900, { to: 700 });
    tone({ freq: 150, to: 70, dur: 0.08, vol: 0.2 });
  },
  /** Паличка набирає сили, далі промінь через сцену */
  zap: () => {
    [0, 4, 7, 11, 14].forEach((d, i) => tone({ freq: midi(72 + d), dur: 0.12, type: "triangle", vol: 0.06, delay: i * 0.13, wet: 0.4 }));
    tone({ freq: 2200, to: 180, dur: 0.42, type: "sawtooth", vol: 0.07, lp: 3200, delay: 0.85, wet: 0.35 });
  },
  /** Закляття влучило: дзвін і пух */
  spell: () => {
    noise(0.3, 0.16, 0, 2600, { to: 400, wet: 0.4 });
    [79, 86, 91, 98].forEach((m, i) => bell(midi(m), 0.8, 0.07, i * 0.05));
  },
  /** Олівець по папері: кілька штрихів */
  pencil: () => [0, 0.09, 0.2].forEach((at, i) => noise(0.08, 0.07, at, 2600 + i * 500, { to: 3900, wet: 0.05 })),
  /** Друкарська машина набирає хід */
  press: () => {
    for (let i = 0; i < 9; i++) {
      noise(0.09, 0.11, i * 0.17, 420, { to: 180, wet: 0.2 });
      noise(0.05, 0.06, i * 0.17 + 0.08, 1900, { wet: 0.2 });
    }
    tone({ freq: 62, to: 88, dur: 1.6, type: "sawtooth", vol: 0.05, attack: 0.3, wet: 0.2 });
  },
  /** Дзвінок в аеропорту: «дін-дон-дін» перед оголошенням */
  airport: () => [79, 76, 83].forEach((m, i) => bell(midi(m), 1.3, 0.13, i * 0.26, { ratio: 2, bright: 0.6, wet: 0.45 })),
  /** Літак набирає висоту */
  jet: () => {
    noise(1.5, 0.13, 0, 300, { to: 1900, wet: 0.3 });
    tone({ freq: 95, to: 210, dur: 1.4, type: "sawtooth", vol: 0.05, attack: 0.25, wet: 0.3 });
  },

  /* ── «Цить!» ── */

  /** Гик! */
  hic: () => {
    tone({ freq: vary(520, 0.08), to: 980, dur: 0.07, type: "square", vol: 0.12, lp: 2600 });
    tone({ freq: 300, to: 170, dur: 0.09, vol: 0.2, delay: 0.07 });
  },
  /** Муха: коротке дзижчання */
  flyBuzz: (vol = 0.6) => {
    tone({ freq: vary(210, 0.06), to: 235, dur: 0.75, type: "sawtooth", vol: 0.09 * vol, lp: 1500, vib: 35, attack: 0.12, hold: 0.4, pan: (Math.random() - 0.5) * 0.8 });
    tone({ freq: vary(425, 0.05), to: 400, dur: 0.7, type: "sawtooth", vol: 0.04 * vol, lp: 2400, vib: 50, attack: 0.1, hold: 0.4 });
  },
  /** Будильник таки задзвонив */
  alarmClock: () => {
    for (let i = 0; i < 26; i++) bell(i % 2 ? 1650 : 1980, 0.12, 0.2, i * 0.045, { ratio: 2.4, bright: 2.2, pan: i % 2 ? 0.2 : -0.2 });
  },
  /** Хропіння: вдих із бульканням (out — видих зі свистом) */
  snore: (out = false, vol = 0.12) => {
    if (out) {
      noise(1.3, vol * 0.5, 0, 420, { to: 180, attack: 0.3, type: "lowpass" });
      tone({ freq: 240, to: 130, dur: 1.1, vol: vol * 0.16, attack: 0.25, vib: 60 });
      return;
    }
    for (let i = 0; i < 13; i++) tone({ freq: 58 + i * 1.6, to: 44, dur: 0.1, type: "sawtooth", vol: vol * (0.25 + 0.75 * Math.sin(((i + 1) / 14) * Math.PI)), lp: 340, delay: i * 0.095 });
  },
  /** Хрю-хрю */
  oink: () =>
    [0, 0.27].forEach((d) => {
      for (let i = 0; i < 7; i++) tone({ freq: 210 + i * 14, to: 130, dur: 0.045, type: "sawtooth", vol: 0.3, lp: 1500, delay: d + i * 0.026 });
      noise(0.17, 0.3, d, 950, { to: 520, q: 2.5 });
    }),
  /** Му-у */
  moo: () => {
    tone({ freq: 128, to: 172, dur: 0.35, type: "sawtooth", vol: 0.26, lp: 480, lpTo: 1000, attack: 0.08, hold: 0.2 });
    tone({ freq: 172, to: 112, dur: 0.75, type: "sawtooth", vol: 0.3, lp: 1000, lpTo: 420, attack: 0.05, hold: 0.35, delay: 0.24, vib: 30 });
  },
  /** Ках-ках */
  quack: () =>
    [0, 0.2, 0.36].forEach((d, i) => {
      tone({ freq: 640 - i * 40, to: 400, dur: 0.14, type: "sawtooth", vol: 0.26, lp: 2300, vib: 90, delay: d });
      tone({ freq: 1280, to: 800, dur: 0.12, type: "square", vol: 0.07, lp: 2600, delay: d });
    }),
  /** Те, за що перепрошують */
  toot: (dur = 0.8) => {
    const n = Math.round(dur * 34);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      tone({ freq: vary(118 - k * 44 + (k > 0.8 ? (k - 0.8) * 420 : 0), 0.1), to: 62, dur: 0.05, type: "sawtooth", vol: 0.32 * (1 - k * 0.45), lp: 900 - k * 420, delay: i / 34 });
    }
  },
  /** Гумова качечка, на яку сіли */
  squeaky: () =>
    [[0, 900, 1700, 0.16], [0.2, 1650, 800, 0.24]].forEach(([d, f, to, len]) => {
      tone({ freq: f, to, dur: len, type: "square", vol: 0.13, lp: 4200, delay: d });
      tone({ freq: f * 1.5, to: to * 1.5, dur: len, type: "triangle", vol: 0.16, delay: d });
    }),
  /** Сумний тромбон: ва-ва-ва-а-а */
  trombone: () =>
    [[0, 58, 0.24], [0.26, 57, 0.24], [0.52, 56, 0.24], [0.78, 55, 0.9]].forEach(([d, m, len], i) =>
      tone({ freq: midi(m), to: i === 3 ? midi(m - 1.6) : midi(m - 0.3), dur: len, type: "sawtooth", vol: 0.22, lp: 1500, lpTo: 600, attack: 0.03, hold: len * 0.6, vib: i === 3 ? 70 : 0, delay: d, wet: 0.15 }),
    ),
  /** Гусак: ґа! */
  honk: () => {
    tone({ freq: 430, to: 330, dur: 0.24, type: "sawtooth", vol: 0.24, lp: 2000, vib: 120, wet: 0.15 });
    noise(0.2, 0.09, 0, 1500, { q: 3 });
  },
  /** Котиться сходами: що ближче, то гучніше */
  tumble: () => {
    [0, 0.24, 0.45, 0.63, 0.79, 0.93, 1.06, 1.18].forEach((d, i) => {
      tone({ freq: vary(150, 0.2), to: 70, dur: 0.1, vol: 0.2 + i * 0.03, delay: d, pan: -0.8 + i * 0.09 });
      noise(0.05, 0.16, d, 900 + (i % 3) * 420, { q: 2, pan: -0.8 + i * 0.09 });
    });
    [0.4, 0.8, 1.3].forEach((d) => bell(vary(900, 0.3), 0.4, 0.14, d, { ratio: 2.7, bright: 2, pan: -0.4 }));
    noise(0.3, 0.3, 1.32, 500);
  },
  /** Каструля по підлозі */
  pan: () => {
    const f = vary(520, 0.2);
    bell(f, 0.75, 0.26, 0, { ratio: 2.76, bright: 2.4, wet: 0.2 });
    [0.12, 0.21, 0.28, 0.33].forEach((d, i) => bell(f * 1.04, 0.16, 0.13 - i * 0.025, d, { ratio: 2.76, bright: 2 }));
  },
  /** «А… а… апчхи!» — самий вибух */
  sneeze: () => {
    noise(0.12, 0.2, 0, 2400, { attack: 0.06 });
    noise(0.75, 0.5, 0.1, 1700, { to: 320, q: 0.5, attack: 0.02, wet: 0.35 });
    tone({ freq: 310, to: 88, dur: 0.45, type: "sawtooth", vol: 0.24, lp: 1300, delay: 0.1 });
  },
  /** Набирає повітря перед чханням */
  gasp: () => [0, 0.5].forEach((d, i) => noise(0.4, 0.12 + i * 0.07, d, 500 + i * 250, { to: 1500 + i * 700, attack: 0.3, q: 1.5 })),
  /** Велетень прокидається: «Гм-м?!» */
  hm: () => {
    accent(1.2);
    tone({ freq: 92, to: 150, dur: 0.75, type: "sawtooth", vol: 0.3, lp: 520, lpTo: 900, attack: 0.05, hold: 0.4, vib: 25, wet: 0.2 });
    tone({ freq: 184, to: 300, dur: 0.7, type: "triangle", vol: 0.12, attack: 0.05, hold: 0.3, wet: 0.2 });
    kick(0, 0.4, 90);
  },
  /** Бурчить і вкладається назад */
  grumble: () => [0, 0.3, 0.55].forEach((d, i) => tone({ freq: 105 - i * 9, to: 74, dur: 0.3, type: "sawtooth", vol: 0.13, lp: 420, delay: d, vib: 40 })),
  /** «Бе-е» язиком */
  raspberry: () => {
    for (let i = 0; i < 26; i++) {
      tone({ freq: vary(150, 0.14), to: 90, dur: 0.034, type: "square", vol: 0.13, lp: 1700, delay: i * 0.036 });
      if (i % 2) noise(0.03, 0.12, i * 0.036, 2200, { q: 2 });
    }
  },
  /** Духовий оркестр з одного їжака: марш, що весь час промахується */
  oompah: () => {
    [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => tone({ freq: midi([41, 36, 41, 36, 42.4, 36, 41, 29][i]), dur: 0.2, type: "sawtooth", vol: 0.2, lp: 700, delay: i * 0.38, pan: -0.5 + i * 0.14 }));
    [60, 60, 65, 64.4, 62, 60, 57.5, 66.3].forEach((m, i) => tone({ freq: midi(m), to: midi(m - (i > 5 ? 2 : 0.1)), dur: i === 7 ? 0.6 : 0.24, type: "square", vol: 0.1, lp: 2200, vib: i > 4 ? 90 : 20, delay: 0.19 + i * 0.38, pan: -0.5 + i * 0.14 }));
  },
  /** Далекий півень */
  rooster: () => {
    [
      [520, 640, 0.16, 0],
      [660, 700, 0.14, 0.2],
      [700, 980, 0.2, 0.38],
      [980, 610, 0.75, 0.58],
    ].forEach(([freq, to, dur, delay]) => {
      tone({ freq, to, dur, type: "sawtooth", vol: 0.07, lp: 2600, vib: 40, hold: dur * 0.4, delay, wet: 0.6 });
      tone({ freq: freq * 2, to: to * 2, dur, vol: 0.025, delay, wet: 0.6 });
    });
  },
};

export type SfxName = keyof typeof SOUNDS;

/** Не частіше ніж раз на 28 мс той самий звук: інакше кілька зіткнень за кадр зливаються в тріск */
const GAP = 28;
const playedAt = new Map<string, number>();
const counts: Record<string, number> = {};

function guarded<T extends Record<string, (...args: never[]) => void>>(sounds: T): T {
  const out = {} as Record<string, unknown>;
  for (const [name, play] of Object.entries(sounds)) {
    out[name] = (...args: never[]) => {
      if (muted || level === 0) return;
      const now = performance.now();
      if (now - (playedAt.get(name) ?? -1e9) < GAP) return;
      playedAt.set(name, now);
      counts[name] = (counts[name] ?? 0) + 1;
      try {
        if (wakeAudio()) play(...args);
      } catch {
        /* звук не має ламати гру */
      }
    };
  }
  return out as T;
}

export const sfx = guarded(SOUNDS);

// Для перевірок у браузері: які звуки лунали й намалювати звук у буфер
(window as unknown as { __sfx?: unknown }).__sfx = {
  counts,
  names: Object.keys(SOUNDS),
  render: (name: SfxName, args: unknown[] = [], seconds = 4) => renderOffline(() => (SOUNDS[name] as (...a: unknown[]) => void)(...args), seconds),
};

/** Коротка вібрація на телефоні (де підтримується) */
export function buzz(pattern: number | number[] = 30) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* немає вібрації — не біда */
  }
}
