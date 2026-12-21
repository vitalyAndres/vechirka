import { musicElements } from "./music";
import { runningAudio } from "./sfx";

/**
 * Світло в такт музиці: аналізатор слухає фонову музику ТВ і видає «удар» баса та смуги спектра.
 * Музичні програвачі під'єднуємо до Web Audio лише коли контекст уже працює — інакше браузер
 * заглушив би музику до першого кліку — і лише раз на програвач (повторно під'єднати не можна).
 * Гучність програвача (переходи між треками, приглушення під голос ведучого) діє й далі.
 */

export interface BeatFrame {
  /** Удар баса 0…1: різко спалахує й плавно згасає */
  beat: number;
  /** Смуги спектра 0…1, від басів до верхів */
  bands: Float32Array;
}

export const BEAT_BANDS = 16;

type Listener = (f: BeatFrame) => void;
const listeners = new Set<Listener>();
const connected = new WeakSet<HTMLMediaElement>();
let analyser: AnalyserNode | null = null;
let bins = new Uint8Array(0);
const frame: BeatFrame = { beat: 0, bands: new Float32Array(BEAT_BANDS) };
let raf = 0;
let idle: ReturnType<typeof setTimeout> | null = null;
let last = 0;
/** Повільне середнє басу й нещодавній найсильніший удар — щоб не залежати від гучності треку */
let slow = 0;
let peak = 0.05;

function graph(ac: AudioContext): AnalyserNode {
  if (!analyser || analyser.context !== ac) {
    analyser = ac.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.55;
    analyser.connect(ac.destination);
    bins = new Uint8Array(analyser.frequencyBinCount);
  }
  for (const el of musicElements()) {
    if (connected.has(el)) continue;
    connected.add(el);
    try {
      ac.createMediaElementSource(el).connect(analyser);
    } catch {
      // Програвач уже під'єднаний деінде — тоді він просто грає напряму, без світла
    }
  }
  return analyser;
}

/** Середнє значення спектра в діапазоні частот, 0…1 */
function range(a: AnalyserNode, lo: number, hi: number) {
  const hz = a.context.sampleRate / a.fftSize;
  const from = Math.max(1, Math.floor(lo / hz));
  const to = Math.max(from, Math.min(bins.length - 1, Math.ceil(hi / hz)));
  let sum = 0;
  for (let i = from; i <= to; i++) sum += bins[i];
  return sum / (to - from + 1) / 255;
}

function analyse(a: AnalyserNode) {
  a.getByteFrequencyData(bins);
  const bass = range(a, 40, 140);
  slow = slow * 0.96 + bass * 0.04;
  const kick = Math.max(0, bass - slow * 1.04);
  peak = Math.max(kick, peak * 0.994, 0.03);
  frame.beat = Math.max(Math.min(1, kick / peak), frame.beat * 0.8);
  for (let b = 0; b < BEAT_BANDS; b++) {
    const lo = 45 * Math.pow(260, b / BEAT_BANDS);
    const hi = 45 * Math.pow(260, (b + 1) / BEAT_BANDS);
    // Байти аналізатора — це децибели; відрізаємо «підлогу» тиші, решту розтягуємо на 0…1
    const v = Math.min(1, Math.max(0, (range(a, lo, hi) - 0.3) / 0.55));
    frame.bands[b] = v > frame.bands[b] ? v : frame.bands[b] * 0.82 + v * 0.18;
  }
}

/** Тиша: усе плавно гасне */
function fade() {
  frame.beat *= 0.8;
  for (let b = 0; b < BEAT_BANDS; b++) frame.bands[b] *= 0.8;
}

function loop(now: number) {
  raf = 0;
  if (!listeners.size) return;
  // ~30 кадрів на секунду вистачає для світла
  if (now - last >= 30) {
    last = now;
    const ac = runningAudio();
    const playing = musicElements().some((el) => !el.paused && el.volume > 0.005);
    if (ac && playing) analyse(graph(ac));
    else fade();
    for (const l of listeners) l(frame);
    if (!(ac && playing) && frame.beat < 0.005 && frame.bands.every((v) => v < 0.005)) {
      // Музика не грає — перевіряємо рідко, щоб не крутити кадри даремно
      idle = setTimeout(() => {
        idle = null;
        if (listeners.size && !raf) raf = requestAnimationFrame(loop);
      }, 500);
      return;
    }
  }
  raf = requestAnimationFrame(loop);
}

/** Підписатися на кадри світла; повертає відписку */
export function onBeat(l: Listener) {
  listeners.add(l);
  if (!raf && !idle) raf = requestAnimationFrame(loop);
  return () => {
    listeners.delete(l);
    if (!listeners.size) {
      cancelAnimationFrame(raf);
      raf = 0;
      if (idle) clearTimeout(idle);
      idle = null;
    }
  };
}

// Для перевірок у браузері
(window as unknown as { __beat?: () => unknown }).__beat = () => ({ beat: frame.beat, bands: [...frame.bands].map((v) => +v.toFixed(2)), wired: !!analyser });
