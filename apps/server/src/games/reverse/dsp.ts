/** Звук «Реверсу»: моно, 16 кГц, числа від −1 до 1. Без сторонніх бібліотек. */
export const RATE = 16_000;
export type Pcm = Float32Array;

// ---------- Формати ----------

export function fromPcm16(buf: Buffer): Pcm {
  const n = Math.floor(buf.length / 2);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(i * 2) / 32768;
  return out;
}

export function toPcm16(x: Pcm): Buffer {
  const b = Buffer.alloc(x.length * 2);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), i * 2);
  return b;
}

const STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const SHIFT = [-1, -1, -1, -1, 2, 4, 6, 8];

/** Крок IMA ADPCM: однаковий у запису й читанні */
function adpcmStep(s: { p: number; i: number }, code: number) {
  const step = STEPS[s.i];
  let d = step >> 3;
  if (code & 4) d += step;
  if (code & 2) d += step >> 1;
  if (code & 1) d += step >> 2;
  s.p = Math.max(-32768, Math.min(32767, s.p + (code & 8 ? -d : d)));
  s.i = Math.max(0, Math.min(88, s.i + SHIFT[code & 7]));
}

/** Стиснення вчетверо: 4 біти на відлік */
export function adpcmEncode(x: Pcm): Buffer {
  const out = Buffer.alloc(Math.ceil(x.length / 2));
  const s = { p: 0, i: 0 };
  for (let k = 0; k < x.length; k++) {
    const step = STEPS[s.i];
    let d = Math.round(x[k] * 32767) - s.p;
    let code = 0;
    if (d < 0) (code = 8), (d = -d);
    if (d >= step) (code |= 4), (d -= step);
    if (d >= step >> 1) (code |= 2), (d -= step >> 1);
    if (d >= step >> 2) code |= 1;
    adpcmStep(s, code);
    out[k >> 1] |= k & 1 ? code << 4 : code;
  }
  return out;
}

export function adpcmDecode(b: Buffer): Pcm {
  const out = new Float32Array(b.length * 2);
  const s = { p: 0, i: 0 };
  for (let k = 0; k < out.length; k++) {
    adpcmStep(s, k & 1 ? b[k >> 1] >> 4 : b[k >> 1] & 15);
    out[k] = s.p / 32768;
  }
  return out;
}

// ---------- Прості дії ----------

export const reversed = (x: Pcm): Pcm => Float32Array.from(x).reverse();

/** Інша швидкість (і висота) — як у плівки */
export function stretch(x: Pcm, rate: number): Pcm {
  const n = Math.max(1, Math.floor(x.length / rate));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * rate;
    const k = Math.floor(p);
    out[i] = (x[k] ?? 0) * (1 - (p - k)) + (x[k + 1] ?? 0) * (p - k);
  }
  return out;
}

/** Гучність по відрізках у 20 мс */
function envelope(x: Pcm, win = RATE / 50): number[] {
  const out: number[] = [];
  for (let i = 0; i < x.length; i += win) {
    let s = 0;
    const end = Math.min(x.length, i + win);
    for (let k = i; k < end; k++) s += x[k] * x[k];
    out.push(Math.sqrt(s / (end - i)));
  }
  return out;
}

/**
 * Прибрати тишу з країв і вирівняти гучність. null — голосу не чути.
 * Поріг рахуємо від фонового шуму самого запису: у кімнаті завжди щось гуде.
 */
export function clean(x: Pcm): Pcm | null {
  if (x.length < RATE * 0.15) return null;
  let mean = 0;
  for (const v of x) mean += v;
  mean /= x.length;
  const y = x.map((v) => v - mean);
  const env = envelope(y);
  const sorted = [...env].sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  const top = sorted[Math.floor(sorted.length * 0.97)];
  if (top < 0.004) return null;
  const gate = Math.max(top * 0.08, Math.min(floor * 2.2, top * 0.35));
  // Поодиноке клацання — не голос: шукаємо хоча б 60 мс поспіль
  const loud = (i: number) => env[i] > gate && (env[i + 1] ?? 0) > gate && (env[i + 2] ?? 0) > gate;
  let a = 0;
  while (a < env.length && !loud(a)) a++;
  let b = env.length - 1;
  while (b > a && !(env[b] > gate && (env[b - 1] ?? 0) > gate && (env[b - 2] ?? 0) > gate)) b--;
  if (b - a < 8) return null;
  const win = RATE / 50;
  const pad = RATE * 0.05;
  const cut = y.slice(Math.max(0, a * win - pad), Math.min(y.length, (b + 1) * win + pad));
  let peak = 0;
  for (const v of cut) peak = Math.max(peak, Math.abs(v));
  // Гучність — за найгучнішими місцями, а не за випадковим піком
  const g = Math.min(0.92 / peak, Math.max(0.24 / top, 0.5 / peak));
  const fade = RATE * 0.012;
  return cut.map((v, i) => v * g * Math.min(1, i / fade, (cut.length - 1 - i) / fade));
}

/** Обрис хвилі для малюнка: числа 0…99 */
export function peaks(x: Pcm, n = 72): number[] {
  const out: number[] = [];
  let top = 0;
  for (let i = 0; i < n; i++) {
    let p = 0;
    const end = Math.floor(((i + 1) * x.length) / n);
    for (let k = Math.floor((i * x.length) / n); k < end; k++) p = Math.max(p, Math.abs(x[k]));
    out.push(p);
    top = Math.max(top, p);
  }
  return out.map((p) => Math.round((p / (top || 1)) * 99));
}

// ---------- Схожість ----------

const FRAME = 400;
const HOP = 160;
const FFT = 512;
const BANDS = 24;
const CEPS = 7;

/** Швидке перетворення Фур'є на місці */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k);
      const wi = Math.sin(ang * k);
      for (let i = k; i < n; i += len) {
        const j = i + len / 2;
        const xr = re[j] * wr - im[j] * wi;
        const xi = re[j] * wi + im[j] * wr;
        re[j] = re[i] - xr;
        im[j] = im[i] - xi;
        re[i] += xr;
        im[i] += xi;
      }
    }
  }
}

const mel = (f: number) => 2595 * Math.log10(1 + f / 700);
const hz = (m: number) => 700 * (10 ** (m / 2595) - 1);
const EDGES = Array.from({ length: BANDS + 2 }, (_, i) => (hz(mel(80) + ((mel(7000) - mel(80)) * i) / (BANDS + 1)) * FFT) / RATE);
const HAMMING = Float64Array.from({ length: FRAME }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));

/**
 * Ваги підібрано на трьох дикторах: та сама фраза іншим голосом проти чужих фраз розходиться на ~5 сигм.
 * Вищі кепстральні числа — це тембр голосу, вони лише заважають.
 */
const WEIGHTS = Array.from({ length: CEPS }, (_, c) => Math.exp(-c * 0.1)).concat(1.26);
const DELTA = 1.2;
const SMOOTH = 3;
const SLOPE = 1.35;

/** Риси мовлення: 7 кепстральних чисел, гучність і їхні зміни на кожні 10 мс, вирівняні за голосом */
export function features(x: Pcm): Float64Array[] {
  const rows: Float64Array[] = [];
  const re = new Float64Array(FFT);
  const im = new Float64Array(FFT);
  for (let s = 0; s + FRAME <= x.length; s += HOP) {
    re.fill(0);
    im.fill(0);
    let e = 0;
    for (let i = 0; i < FRAME; i++) {
      const v = x[s + i] - 0.95 * (x[s + i - 1] ?? 0);
      e += x[s + i] ** 2;
      re[i] = v * HAMMING[i];
    }
    fft(re, im);
    const bands = new Float64Array(BANDS);
    for (let b = 0; b < BANDS; b++) {
      const [lo, mid, hi] = [EDGES[b], EDGES[b + 1], EDGES[b + 2]];
      let sum = 0;
      for (let k = Math.ceil(lo); k < hi; k++) sum += (re[k] ** 2 + im[k] ** 2) * (k < mid ? (k - lo) / (mid - lo) : (hi - k) / (hi - mid));
      bands[b] = Math.log(sum + 1e-6);
    }
    const row = new Float64Array(CEPS + 1);
    for (let c = 1; c <= CEPS; c++) {
      let sum = 0;
      for (let b = 0; b < BANDS; b++) sum += bands[b] * Math.cos((Math.PI * c * (b + 0.5)) / BANDS);
      row[c - 1] = sum;
    }
    row[CEPS] = Math.log(e / FRAME + 1e-5);
    rows.push(row);
  }
  // Віднімаємо середнє й ділимо на розмах: лишається вимова, а не тембр і мікрофон
  for (let c = 0; c <= CEPS; c++) {
    let m = 0;
    for (const r of rows) m += r[c];
    m /= rows.length || 1;
    let d = 0;
    for (const r of rows) d += (r[c] - m) ** 2;
    d = Math.sqrt(d / (rows.length || 1)) || 1;
    for (const r of rows) r[c] = (r[c] - m) / d;
  }
  let r = rows;
  for (let k = 0; k < SMOOTH; k++) r = r.map((x, i) => x.map((v, c) => (v * 2 + (r[i - 1] ?? x)[c] + (r[i + 1] ?? x)[c]) / 4));
  return r.map((x, i) => {
    const o = new Float64Array((CEPS + 1) * 2);
    const next = r[Math.min(r.length - 1, i + 3)];
    const prev = r[Math.max(0, i - 3)];
    for (let c = 0; c <= CEPS; c++) {
      o[c] = x[c] * WEIGHTS[c];
      o[c + CEPS + 1] = (DELTA * WEIGHTS[c] * (next[c] - prev[c])) / 2;
    }
    return o;
  });
}

/** Середня відстань між двома записами, коли їх розтягнуто так, щоб звуки збіглися (DTW) */
export function distance(a: Pcm, b: Pcm): number {
  const A = features(a);
  const B = features(b);
  const [n, m] = [A.length, B.length];
  if (!n || !m) return 9;
  const band = Math.max(Math.abs(n - m) + 8, Math.ceil(Math.max(n, m) * 0.28));
  const cost = (i: number, j: number) => {
    let s = 0;
    for (let c = 0; c < A[i].length; c++) s += (A[i][c] - B[j][c]) ** 2;
    return Math.sqrt(s);
  };
  let prev = new Float64Array(m + 1).fill(Infinity);
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    const cur = new Float64Array(m + 1).fill(Infinity);
    const mid = (i * m) / n;
    for (let j = Math.max(1, Math.floor(mid - band)); j <= Math.min(m, Math.ceil(mid + band)); j++) {
      const c = cost(i - 1, j - 1);
      cur[j] = Math.min(prev[j - 1] + 2 * c, prev[j] + c * SLOPE, cur[j - 1] + c * SLOPE);
    }
    prev = cur;
  }
  return prev[m] / (n + m);
}

/**
 * Схожість у відсотках. Порівнюємо не лише з потрібним записом, а й із кількома чужими:
 * так мікрофон, голос і шум кімнати не впливають на оцінку.
 */
export function similarity(target: Pcm, take: Pcm, others: Pcm[]): number {
  const own = distance(target, take);
  const alien = others.length ? others.reduce((s, o) => s + distance(o, take), 0) / others.length : 2.95;
  return Math.round(Math.max(2, Math.min(100, ((1.02 - own / alien) / 0.38) * 100)));
}

/** «Голос» бота: передражнює запис, плутаючи шматки. flaw: 0 — майже ідеально, 1 — каша */
export function mimic(target: Pcm, flaw: number, donor: Pcm, random: () => number): Pcm {
  const parts = 6;
  const out: number[] = [];
  const pitch = 0.86 + random() * 0.4;
  for (let k = 0; k < parts; k++) {
    const src = random() < flaw * 0.6 ? donor : target;
    const cut = src.slice(Math.floor((k * src.length) / parts), Math.floor(((k + 1) * src.length) / parts));
    const seg = stretch(cut, pitch * (1 + (random() - 0.5) * 0.3 * flaw));
    // Склеюємо внахлест, щоб не клацало
    const lap = Math.min(160, out.length, seg.length);
    for (let i = 0; i < seg.length; i++) {
      if (i < lap) out[out.length - lap + i] = out[out.length - lap + i] * (1 - i / lap) + seg[i] * (i / lap);
      else out.push(seg[i]);
    }
  }
  // Легке бляшане тремтіння: одразу чути, що це бот
  return Float32Array.from(out, (v, i) => v * (0.72 + 0.28 * Math.sin((2 * Math.PI * 62 * i) / RATE)));
}

/** Зажована плівка: швидкість гуляє туди-сюди */
export function chew(x: Pcm): Pcm {
  const out: number[] = [];
  let p = 0;
  for (let i = 0; p < x.length - 1; i++) {
    const k = Math.floor(p);
    out.push(x[k] * (1 - (p - k)) + x[k + 1] * (p - k));
    p += 1 + 0.42 * Math.sin((2 * Math.PI * 2.7 * i) / RATE) + 0.12 * Math.sin((2 * Math.PI * 9 * i) / RATE);
  }
  return Float32Array.from(out);
}
