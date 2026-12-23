import type { NoiseFx } from "@vechirka/shared";
import { RATE, stretch, type Pcm } from "../reverse/dsp.ts";

/** Однополюсний фільтр: лишає низькі */
function low(x: Pcm, hz: number): Pcm {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  const out = new Float32Array(x.length);
  let y = 0;
  for (let i = 0; i < x.length; i++) out[i] = y += k * (x[i] - y);
  return out;
}
const high = (x: Pcm, hz: number): Pcm => {
  const l = low(x, hz);
  return x.map((v, i) => v - l[i]);
};

/** Гучність за голосом, а не за піком, і без перевантаження */
function level(x: Pcm, rms = 0.2): Pcm {
  let s = 0;
  for (const v of x) s += v * v;
  const g = rms / (Math.sqrt(s / Math.max(1, x.length)) || 1);
  return x.map((v) => Math.tanh(v * g));
}

function echo(x: Pcm, taps: [ms: number, gain: number][]): Pcm {
  const tail = Math.round((RATE * Math.max(...taps.map((t) => t[0]))) / 1000);
  const out = new Float32Array(x.length + tail);
  out.set(x);
  for (const [ms, gain] of taps) {
    const d = Math.round((RATE * ms) / 1000);
    for (let i = 0; i < x.length; i++) out[i + d] += x[i] * gain;
  }
  return out;
}

export function applyFx(x: Pcm, fx: NoiseFx): Pcm {
  switch (fx) {
    case "wall":
      return level(low(low(x, 420), 600), 0.2);
    case "stairs":
      return level(
        echo(x, [
          [90, 0.45],
          [170, 0.36],
          [290, 0.28],
          [430, 0.2],
          [640, 0.12],
        ]),
      );
    case "phone":
      return level(high(high(low(low(x, 2600), 2600), 500), 500).map((v) => Math.tanh(v * 9)), 0.18);
    case "cellar":
      return level(
        echo(stretch(x, 0.8), [
          [60, 0.4],
          [140, 0.3],
        ]),
      );
    default:
      return x;
  }
}

/** Два голоси разом */
export function mix(a: Pcm, b: Pcm): Pcm {
  const out = new Float32Array(Math.max(a.length, b.length));
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(((a[i] ?? 0) + (b[i] ?? 0)) * 0.9);
  return out;
}

/** Бот старається: кілька складів «ух», «и-и-и» і «ха» без жодної совісті */
export function grunt(random: () => number, seconds = 2 + random() * 1.6): Pcm {
  const out = new Float32Array(Math.round(seconds * RATE));
  const base = 95 + random() * 110;
  const VOWELS = [
    [320, 2200],
    [650, 1100],
    [420, 850],
    [560, 1750],
  ];
  let at = 0;
  let k = 0;
  while (at < out.length - RATE * 0.2) {
    const last = at > out.length - RATE * 1.1;
    const n = Math.min(out.length - at, Math.round(RATE * (last ? 0.7 : 0.16 + random() * 0.4)));
    const [f1, f2] = VOWELS[Math.floor(random() * VOWELS.length)];
    const rise = last ? 0.55 : 1 + (random() - 0.35) * 0.5;
    const breath = 0.1 + random() * 0.35;
    let ph = 0;
    let nz = 0;
    for (let i = 0; i < n; i++) {
      const p = i / n;
      const f0 = base * (1 + k * 0.035) * (1 + (rise - 1) * p) * (1 + 0.025 * Math.sin((i / RATE) * 2 * Math.PI * 6));
      ph += (2 * Math.PI * f0) / RATE;
      let v = 0;
      for (let h = 1; h * f0 < 3200; h++) {
        const f = h * f0;
        v += (Math.sin(ph * h) / h ** 0.6) * (1 / (1 + ((f - f1) / 110) ** 2) + 0.4 / (1 + ((f - f2) / 170) ** 2));
      }
      nz += 0.35 * ((random() * 2 - 1) - nz);
      const env = Math.min(1, p * 9) * Math.min(1, (1 - p) * 4);
      out[at + i] = (v * 0.32 * (1 - breath) + nz * breath * 0.6) * env;
    }
    at += n + Math.round(RATE * (0.05 + random() * 0.16));
    k++;
  }
  return level(out, 0.17);
}
