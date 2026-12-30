/**
 * Монтаж запису. Рушії лишають до секунди тиші в кінці кожної фрази й між реченнями, а гучність у кожного своя.
 * Тут — чисті функції над відліками, щоб їх можна було перевірити тестами.
 */

const WIN = 0.01;

/** Середня гучність по вікнах 10 мс */
function envelope(d: Float32Array, rate: number) {
  const n = Math.max(1, Math.round(rate * WIN));
  const e = new Float32Array(Math.ceil(d.length / n));
  for (let i = 0; i < e.length; i++) {
    let s = 0;
    const to = Math.min(d.length, (i + 1) * n);
    for (let k = i * n; k < to; k++) s += d[k] * d[k];
    e[i] = Math.sqrt(s / Math.max(1, to - i * n));
  }
  return { e, n };
}

export interface TidyOpts {
  /** Довші паузи всередині стискаємо до keep, с */
  maxPause?: number;
  keep?: number;
}

/** Обрізає тишу по краях, стискає довгі паузи й вирівнює гучність. null — у записі сама тиша */
export function tidy(d: Float32Array, rate: number, { maxPause = 0.4, keep = 0.3 }: TidyOpts = {}): Float32Array | null {
  const { e, n } = envelope(d, rate);
  let peak = 0;
  for (const v of e) if (v > peak) peak = v;
  if (peak < 0.002) return null;
  const quiet = Math.max(peak * 0.015, 0.0008);
  let a = 0;
  let b = e.length - 1;
  while (e[a] < quiet) a++;
  while (e[b] < quiet) b--;
  // Тихі «ф», «с», «х» по краях — ще частина слова, лишаємо запас
  a = Math.max(0, a - 4);
  b = Math.min(e.length - 1, b + 7);
  const max = Math.round(maxPause / WIN);
  const hold = Math.round(keep / WIN / 2);
  const runs: [number, number][] = [];
  let from = a;
  for (let i = a; i <= b; ) {
    if (e[i] >= quiet) {
      i++;
      continue;
    }
    let j = i;
    while (j <= b && e[j] < quiet) j++;
    if (j - i > max) {
      runs.push([from, i + hold]);
      from = j - hold;
    }
    i = j;
  }
  runs.push([from, b + 1]);
  const cut = runs.map(([x, y]) => d.subarray(x * n, Math.min(d.length, y * n)));
  const out = new Float32Array(cut.reduce((s, c) => s + c.length, 0));
  let at = 0;
  for (const c of cut) {
    out.set(c, at);
    at += c.length;
  }
  level(out, e, peak);
  const fade = Math.min(Math.round(rate * 0.008), out.length >> 1);
  for (let i = 0; i < fade; i++) {
    out[i] *= i / fade;
    out[out.length - 1 - i] *= i / fade;
  }
  return out;
}

/** Мовлення — до −20 дБ, піки не вище за 0,95 */
function level(out: Float32Array, e: Float32Array, peak: number) {
  let s = 0;
  let k = 0;
  for (const v of e)
    if (v > peak * 0.1) {
      s += v * v;
      k++;
    }
  const rms = Math.sqrt(s / Math.max(1, k));
  let top = 0;
  for (const v of out) if (Math.abs(v) > top) top = Math.abs(v);
  const gain = Math.min(0.1 / Math.max(rms, 1e-4), 0.95 / Math.max(top, 1e-4), 12);
  for (let i = 0; i < out.length; i++) out[i] *= gain;
}

/** Змінює темп без зміни висоти (WSOLA): клеїть шматки там, де хвилі збігаються */
export function stretch(d: Float32Array, rate: number, tempo: number): Float32Array {
  if (Math.abs(tempo - 1) < 0.02 || d.length < rate * 0.1) return d;
  const size = Math.round(rate * 0.03) & ~1;
  const hop = size >> 1;
  const seek = Math.round(rate * 0.008);
  const out = new Float32Array(Math.ceil(d.length / tempo) + size);
  const win = new Float32Array(size);
  for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
  let prev = 0;
  let at = 0;
  for (let i = 0; i < hop; i++) out[i] = d[i] * (1 - win[i]);
  for (let k = 0; at + size < out.length; k++) {
    const want = Math.round(k * hop * tempo);
    if (want + size + seek >= d.length) break;
    let best = want;
    if (k) {
      let top = -Infinity;
      const ref = prev + hop;
      for (let o = Math.max(0, want - seek); o <= want + seek; o += 2) {
        let c = 0;
        for (let i = 0; i < hop; i += 4) c += d[o + i] * d[Math.min(d.length - 1, ref + i)];
        if (c > top) {
          top = c;
          best = o;
        }
      }
    }
    for (let i = 0; i < size; i++) out[at + i] += d[best + i] * win[i];
    prev = best;
    at += hop;
  }
  return out.subarray(0, Math.min(out.length, at + hop));
}
