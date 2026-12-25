import type { RapBeatId } from "@vechirka/shared";
import { isMuted } from "./sfx";
import { getMusicLevel } from "./music";
import { bell, brass, cymbal, kick, liveAudio, midi, noise, renderOffline, snare, tone, wakeAudio } from "./synth";

/**
 * Біт-машина «Енімема»: ТВ грає ударні й бас сам, щоб точно знати, де яка доля. На долі лягають рядки
 * голосу й плески залу. Ноти ставимо трохи наперед (таймер браузера неточний, аудіогодинник — точний).
 */

/** На скільки наперед ставимо звуки, с */
const AHEAD = 0.35;

interface Hit {
  /** Номер шістнадцятої в такті 0…15 і номер такту */
  s: number;
  bar: number;
  /** Затримка до звуку, с, і довжина шістнадцятої, с */
  at: number;
  step: number;
  /** Гучність 0…1 */
  v: number;
}

const bass = (note: number, at: number, dur: number, vol: number, slide?: number) => {
  tone({ freq: midi(note), to: slide ? midi(slide) : undefined, dur, type: "triangle", vol, delay: at, hold: dur * 0.5, lp: 700 });
  tone({ freq: midi(note), to: slide ? midi(slide) : undefined, dur, vol: vol * 0.8, delay: at, hold: dur * 0.5 });
};
const hat = (at: number, vol: number, open = false) => noise(open ? 0.16 : 0.04, vol, at, 8200, { type: "highpass", q: 0.5 });
const chord = (notes: number[], at: number, dur: number, vol: number, type: OscillatorType, lp: number) => notes.forEach((n) => tone({ freq: midi(n), dur, type, vol, delay: at, lp, lpTo: lp * 0.5, detune: 5, wet: 0.2 }));

const STYLES: Record<RapBeatId, (h: Hit) => void> = {
  // Повільний хитун: бочка, сухий малий і трохи запилене фортепіано
  boombap: ({ s, bar, at, step, v }) => {
    const swing = s % 4 === 2 ? step * 0.35 : 0;
    const root = [33, 33, 29, 31][bar % 4];
    if ([0, 7, 10].includes(s)) kick(at, 0.62 * v, 130);
    if (s === 4 || s === 12) snare(at, 0.32 * v, 0.12);
    if (s % 2 === 0) hat(at + swing, (s % 4 === 0 ? 0.09 : 0.055) * v);
    if ([0, 6, 10].includes(s)) bass(root + (s === 10 ? 7 : 0), at, step * 3, 0.26 * v);
    if (s === 0) chord([root + 24, root + 27, root + 31, root + 34], at, step * 7, 0.035 * v, "triangle", 1800);
    if (s === 11 && bar % 2) tone({ freq: midi(root + 39), dur: step * 4, type: "triangle", vol: 0.05 * v, delay: at, wet: 0.35 });
  },
  // Рідкі удари, довгий бас і дрібні тарілки
  trap: ({ s, bar, at, step, v }) => {
    const root = [28, 28, 31, 26][bar % 4];
    if (s === 0 || s === 6 || (s === 10 && bar % 2)) {
      kick(at, 0.6 * v, 120);
      tone({ freq: midi(root + 12), to: midi(root + (s === 10 ? 9 : 12)), dur: step * (s === 0 ? 5 : 3.5), vol: 0.34 * v, delay: at, hold: step * 2 });
    }
    if (s === 8) {
      snare(at, 0.32 * v, 0.35);
      noise(0.12, 0.2 * v, at, 1500, { q: 0.8, wet: 0.3 });
    }
    hat(at, (s % 4 === 0 ? 0.08 : 0.045) * v);
    // Дріб перед кінцем такту
    if (s >= 14) for (const k of [1, 2]) hat(at + (step * k) / 3, 0.05 * v);
    if (s % 4 === 0) bell(midi(root + [48, 51, 55, 50][s / 4]), step * 4, 0.04 * v, at, { ratio: 2, bright: 0.7, wet: 0.45 });
  },
  // Рівна бочка, бас октавами й гострі акорди
  disco: ({ s, bar, at, step, v }) => {
    const root = [33, 38, 31, 36][bar % 4];
    if (s % 4 === 0) kick(at, 0.55 * v);
    if (s === 4 || s === 12) snare(at, 0.26 * v);
    if (s % 4 === 2) hat(at, 0.1 * v, true);
    else hat(at, 0.035 * v);
    if (s % 2 === 0) bass(root + (s % 4 === 2 ? 12 : 0), at, step * 1.5, 0.22 * v);
    if ([3, 6, 11, 14].includes(s)) chord([root + 24, root + 27, root + 31, root + 34], at, step * 1.1, 0.045 * v, "sawtooth", 3200);
  },
  // Бубон, бас «ум-ца», цимбали й скрипка
  troisti: ({ s, bar, at, step, v }) => {
    const root = [38, 43, 45, 38][bar % 4];
    if (s === 0 || s === 8) {
      kick(at, 0.5 * v, 110);
      bass(root + (s === 8 ? -5 : 0), at, step * 3, 0.26 * v);
    }
    if (s === 4 || s === 12) {
      snare(at, 0.18 * v);
      chord([root + 24, root + 27, root + 31], at, step * 1.6, 0.05 * v, "sawtooth", 2400);
    }
    if (s % 2 === 0) noise(0.07, (s % 4 === 2 ? 0.08 : 0.045) * v, at, 6000, { q: 3 });
    // Цимбали перебирають акорд, скрипка відповідає щодругий такт
    bell(midi(root + 24 + [0, 3, 7, 12, 7, 3, 7, 15][s % 8]), step * 3, 0.028 * v, at, { ratio: 3, bright: 0.9, wet: 0.2 });
    if (bar % 2 && s % 2 === 0) tone({ freq: midi(root + 36 + [0, 2, 3, 7, 5, 3, 2, 0][s / 2]), dur: step * 2.1, type: "sawtooth", vol: 0.04 * v, delay: at, lp: 2600, vib: 22, wet: 0.25 });
  },
  // Квадратні хвилі зі старої приставки
  chip: ({ s, bar, at, step, v }) => {
    const root = [33, 29, 36, 31][bar % 4];
    if (s === 0 || s === 8 || s === 10) {
      kick(at, 0.5 * v, 150);
      tone({ freq: 190, to: 45, dur: 0.1, type: "square", vol: 0.12 * v, delay: at });
    }
    if (s === 4 || s === 12) noise(0.12, 0.26 * v, at, 3000, { q: 0.4 });
    if (s % 2 === 0) noise(0.03, 0.09 * v, at, 9000, { type: "highpass" });
    if (s % 2 === 0) tone({ freq: midi(root + (s % 4 ? 12 : 0)), dur: step * 1.6, type: "square", vol: 0.1 * v, delay: at });
    if (s % 4 === 0) bass(root, at, step * 3, 0.24 * v);
    tone({ freq: midi(root + 36 + [0, 4, 7, 12][s % 4]), dur: step * 0.7, type: "square", vol: 0.04 * v, delay: at });
  },
};

export interface BeatPlan {
  beat: RapBeatId;
  /** Довжина долі, мс */
  beatMs: number;
  /** Скільки мс виступу вже минуло */
  elapsed: () => number;
  /** Коли замовкнути, мс від початку */
  end: number;
  /** Як тримає ритм зал, 0…100: що краще, то густіший біт */
  hype: () => number;
}

/** Одна шістнадцята: відлік у першому такті, далі біт і відповідь залу */
function playStep(beat: RapBeatId, h: Hit, hype: number) {
  const { s, bar, at, v } = h;
  if (bar === 0) {
    if (s % 4 === 0) noise(0.05, 0.3 * v, at, 2600, { q: 5, wet: 0.2 });
    if (s >= 14) snare(at, 0.2 * v);
    return;
  }
  STYLES[beat](h);
  if (bar === 1 && s === 0) cymbal(at, 0.1 * v);
  // Зал у ритмі — додаються плески, повний ритм — ще й мідь
  if (hype >= 35 && (s === 4 || s === 12)) for (const d of [0, 0.012, 0.027]) noise(0.09, (0.1 + hype / 900) * v, at + d, 1250, { q: 1.2, wet: 0.35 });
  if (hype >= 80 && (s === 0 || s === 3) && bar % 2 === 0) brass(midi(57 + (s ? 3 : 0)), 0.16, 0.05 * v, at);
}

/** Запускає біт із поточного місця виступу. Повертає «зупинити» */
export function startRapBeat(plan: BeatPlan): () => void {
  wakeAudio();
  const step = plan.beatMs / 4;
  let next = Math.ceil(plan.elapsed() / step);
  log.steps = 0;
  const tick = () => {
    const now = plan.elapsed();
    // Поки вкладка спала, пропущене не наздоганяємо
    next = Math.max(next, Math.ceil(now / step));
    while (next * step < now + AHEAD * 1000 && next * step < plan.end - plan.beatMs) {
      const v = getMusicLevel();
      if (v > 0 && !isMuted() && liveAudio()) {
        playStep(plan.beat, { s: next % 16, bar: Math.floor(next / 16), at: (next * step - now) / 1000, step: step / 1000, v }, plan.hype());
        log.steps++;
      }
      next++;
    }
  };
  tick();
  const id = setInterval(tick, 90);
  return () => clearInterval(id);
}

// Для перевірок у браузері: скільки кроків зіграно й намалювати біт у буфер
const log = ((window as unknown as { __rapBeat?: object }).__rapBeat = {
  steps: 0,
  render: (beat: RapBeatId, beatMs: number, bars: number, hype = 0) =>
    renderOffline(
      () => {
        const step = beatMs / 4000;
        for (let n = 0; n < bars * 16; n++) playStep(beat, { s: n % 16, bar: Math.floor(n / 16), at: n * step, step, v: 1 }, hype);
      },
      (bars * 4 * beatMs) / 1000 + 0.8,
    ),
});
