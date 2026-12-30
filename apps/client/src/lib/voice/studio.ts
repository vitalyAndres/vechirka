import { liveAudio, wakeAudio } from "../synth";
import type { Fx } from "./cast";
import { stretch, tidy } from "./tidy";

/**
 * Студія голосу: запис рушія → монтаж (tidy.ts) → обробка під персонажа → динаміки.
 * Голос має власну шину, окрему від ефектів і музики.
 */

export interface Take {
  buffer: AudioBuffer;
}

const RATE = 44100;
let decoder: OfflineAudioContext | null = null;

/** Завантажити й змонтувати репліку. tempo — для рушіїв, що самі не вміють швидкості */
export async function loadTake(url: string, { signal, tempo = 1 }: { signal?: AbortSignal; tempo?: number } = {}): Promise<Take | null> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`tts ${res.status}`);
  decoder ??= new OfflineAudioContext(1, 1, RATE);
  const wave = await decoder.decodeAudioData(await res.arrayBuffer());
  let d = tidy(wave.getChannelData(0), wave.sampleRate);
  if (!d) return null;
  d = stretch(d, wave.sampleRate, tempo);
  const buffer = decoder.createBuffer(1, d.length, wave.sampleRate);
  buffer.getChannelData(0).set(d);
  return { buffer };
}

/** Та сама репліка швидше чи повільніше, без зміни голосу (реп: рядок має вміститися у свою долю) */
export function retime(take: Take, tempo: number): Take {
  const { buffer } = take;
  const d = stretch(buffer.getChannelData(0), buffer.sampleRate, tempo);
  if (d.length === buffer.length || !decoder) return take;
  const out = decoder.createBuffer(1, d.length, buffer.sampleRate);
  out.getChannelData(0).set(d);
  return { buffer: out };
}

// ---------- Обробка ----------

interface Room {
  sec: number;
  /** Наскільки глухне хвіст: 0 — дзвінкий, 1 — глухий */
  dark: number;
  pre: number;
}
const ROOMS: Record<string, Room> = {
  small: { sec: 0.35, dark: 0.5, pre: 0.004 },
  tile: { sec: 0.55, dark: 0.1, pre: 0.006 },
  hall: { sec: 1.5, dark: 0.55, pre: 0.022 },
  arena: { sec: 2.1, dark: 0.7, pre: 0.045 },
  cave: { sec: 2.4, dark: 0.85, pre: 0.03 },
};

interface Sound {
  low?: number;
  high?: number;
  /** Підйом розбірливості (близько 3 кГц), дБ */
  clear?: number;
  /** Насичення динаміка 0…1 */
  drive?: number;
  room?: keyof typeof ROOMS;
  wet?: number;
  /** Відлуння: затримка, с, і гучність */
  echo?: [number, number];
  /** Тремтіння висоти: частота, Гц, і глибина, мс */
  shake?: [number, number];
  /** Тінь — той самий голос трохи збоку: гучність */
  double?: number;
  /** Кільцева модуляція робота: частота, Гц, і частка */
  ring?: [number, number];
  gain?: number;
}

const SOUNDS: Record<Fx, Sound> = {
  dry: { low: 80, clear: 2.5, room: "small", wet: 0.05 },
  room: { low: 80, clear: 2, room: "small", wet: 0.16 },
  kitchen: { low: 110, clear: 2, room: "tile", wet: 0.14 },
  hall: { low: 90, clear: 3, room: "hall", wet: 0.13 },
  arena: { low: 120, clear: 4, room: "arena", wet: 0.16, echo: [0.16, 0.1], drive: 0.1 },
  cave: { low: 90, clear: 3.5, room: "cave", wet: 0.18 },
  club: { low: 120, high: 9000, clear: 3, drive: 0.18, room: "tile", wet: 0.09 },
  yard: { low: 90, clear: 3, echo: [0.23, 0.07] },
  pa: { low: 260, high: 4600, clear: 3, drive: 0.3, room: "hall", wet: 0.09, echo: [0.11, 0.09], gain: 1.1 },
  radio: { low: 380, high: 3600, clear: 3, drive: 0.45, gain: 1.1 },
  phone: { low: 340, high: 3500, clear: 2.5, drive: 0.12, gain: 1.15 },
  ghost: { low: 90, clear: 3, room: "cave", wet: 0.2, double: 0.35 },
  water: { low: 80, high: 5200, clear: 2, room: "small", wet: 0.14, shake: [2.6, 0.35] },
  robot: { low: 150, clear: 3, ring: [62, 0.3], room: "tile", wet: 0.05, gain: 1.3 },
  old: { low: 130, clear: 2.5, shake: [5.4, 0.28], room: "small", wet: 0.12 },
  night: { low: 70, clear: 2, room: "hall", wet: 0.08 },
};

const impulses = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
function impulse(a: BaseAudioContext, id: string): AudioBuffer {
  let all = impulses.get(a);
  if (!all) impulses.set(a, (all = new Map()));
  let ir = all.get(id);
  if (!ir) {
    const r = ROOMS[id];
    const len = Math.ceil(a.sampleRate * (r.sec + r.pre));
    ir = a.createBuffer(2, len, a.sampleRate);
    const skip = Math.round(r.pre * a.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let low = 0;
      let power = 0;
      for (let i = skip; i < len; i++) {
        const t = (i - skip) / (len - skip);
        low += ((Math.random() * 2 - 1) * (1 - t) ** 3.2 - low) * (1 - r.dark * (0.45 + 0.5 * t));
        d[i] = low;
        power += low * low;
      }
      // Однакова сила будь-якої кімнати: частку задає wet
      const k = 1 / Math.sqrt(power || 1);
      for (let i = skip; i < len; i++) d[i] *= k;
    }
    all.set(id, ir);
  }
  return ir;
}

function curve(drive: number) {
  const c = new Float32Array(1025);
  const k = 1 + drive * 14;
  for (let i = 0; i < c.length; i++) {
    const x = i / 512 - 1;
    c[i] = Math.tanh(x * k) / Math.tanh(k);
  }
  return c;
}

/** Ланцюжок обробки. Повертає вхід і генератори, які треба спинити разом із реплікою */
export function chain(a: BaseAudioContext, fx: Fx, out: AudioNode): { input: AudioNode; stop: () => void } {
  const s = SOUNDS[fx] ?? SOUNDS.dry;
  const running: OscillatorNode[] = [];
  const input = a.createGain();
  let node: AudioNode = input;
  const to = (n: AudioNode) => (node = node.connect(n));
  const filter = (type: BiquadFilterType, freq: number, gain = 0, q = 0.7) => {
    const b = a.createBiquadFilter();
    b.type = type;
    b.frequency.value = freq;
    b.gain.value = gain;
    b.Q.value = q;
    return b;
  };
  const amp = (v: number) => {
    const g = a.createGain();
    g.gain.value = v;
    return g;
  };
  const osc = (freq: number, target: AudioParam, depth: number) => {
    const o = a.createOscillator();
    o.frequency.value = freq;
    o.connect(amp(depth)).connect(target);
    o.start();
    running.push(o);
  };
  if (s.shake) {
    const d = a.createDelay(0.05);
    d.delayTime.value = 0.004;
    osc(s.shake[0], d.delayTime, s.shake[1] / 1000);
    to(d);
  }
  if (s.low) to(filter("highpass", s.low));
  if (s.high) {
    to(filter("lowpass", s.high));
    if (s.high < 5000) to(filter("lowpass", s.high));
  }
  if (s.clear) to(filter("peaking", 3000, s.clear, 0.8));
  if (s.drive) {
    const w = a.createWaveShaper();
    w.curve = curve(s.drive);
    w.oversample = "2x";
    to(w);
    // Перевантажений динамік хрипить, але не кричить: гучність мовлення лишається тією самою
    const k = 1 + s.drive * 14;
    to(amp((0.15 * Math.tanh(k)) / Math.tanh(0.15 * k)));
  }
  if (s.ring) {
    const mix = a.createGain();
    node.connect(amp(1 - s.ring[1])).connect(mix);
    const r = amp(0);
    osc(s.ring[0], r.gain, 1);
    node.connect(r).connect(amp(s.ring[1] * 1.6)).connect(mix);
    node = mix;
  }
  const end = amp(s.gain ?? 1);
  node.connect(end);
  if (s.double) {
    const d = a.createDelay(0.1);
    d.delayTime.value = 0.034;
    osc(0.7, d.delayTime, 0.004);
    node.connect(d).connect(filter("lowpass", 2600)).connect(amp(s.double)).connect(end);
  }
  if (s.echo) {
    const d = a.createDelay(1);
    d.delayTime.value = s.echo[0];
    const back = amp(0.25);
    node.connect(d).connect(filter("lowpass", 2400)).connect(amp(s.echo[1])).connect(end);
    d.connect(back).connect(d);
  }
  if (s.room && s.wet) {
    const c = a.createConvolver();
    c.normalize = false;
    c.buffer = impulse(a, s.room);
    node.connect(c).connect(amp(s.wet)).connect(end);
  }
  end.connect(out);
  return { input, stop: () => running.forEach((o) => o.stop()) };
}

// ---------- Відтворення ----------

interface Bus {
  input: GainNode;
  eye: AnalyserNode;
}
let bus: { a: AudioContext; b: Bus } | null = null;
let volume = 1;

export function setVoiceVolume(v: number) {
  volume = v;
  if (bus) bus.b.input.gain.setTargetAtTime(v, bus.a.currentTime, 0.03);
}

function voiceBus(a: AudioContext): Bus {
  if (bus?.a === a) return bus.b;
  const input = a.createGain();
  input.gain.value = volume;
  const press = a.createDynamicsCompressor();
  press.threshold.value = -18;
  press.ratio.value = 3;
  press.attack.value = 0.006;
  press.release.value = 0.16;
  const eye = a.createAnalyser();
  eye.fftSize = 512;
  eye.smoothingTimeConstant = 0;
  const out = a.createGain();
  out.gain.value = 1.2;
  // Останній рубіж: піки на вигуках не хрипнуть на динаміках телевізора
  const limit = a.createDynamicsCompressor();
  limit.threshold.value = -4;
  limit.knee.value = 0;
  limit.ratio.value = 20;
  limit.attack.value = 0.001;
  limit.release.value = 0.08;
  input.connect(press).connect(out).connect(limit).connect(a.destination);
  input.connect(eye);
  bus = { a, b: { input, eye } };
  return bus.b;
}

/** Аудіоконтекст, готовий звучати; null — браузер ще не дозволив звук */
async function ready(): Promise<AudioContext | null> {
  const now = liveAudio();
  if (now) return now;
  if (!wakeAudio()) return null;
  for (let i = 0; i < 6; i++) {
    const a = liveAudio();
    if (a) return a;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

export interface Playing {
  stop: () => void;
}

/** Грає репліку: size — зріст голосу (0,75 — велетень, 1,3 — бурундук), skip — скільки запису пропустити, с. null — звук ще не дозволено */
export async function playTake(take: Take, o: { fx: Fx; size: number; gain: number; skip?: number; onEnd: () => void }): Promise<Playing | null> {
  const a = await ready();
  if (!a) return null;
  const src = a.createBufferSource();
  src.buffer = take.buffer;
  src.playbackRate.value = o.size;
  const g = a.createGain();
  g.gain.value = o.gain;
  const { input, stop } = chain(a, o.fx, voiceBus(a).input);
  src.connect(g).connect(input);
  let done = false;
  const close = () => {
    if (done) return false;
    done = true;
    // Хвіст зали ще звучить — вимикаємо обробку трохи згодом
    setTimeout(() => {
      stop();
      input.disconnect();
    }, 2600);
    return true;
  };
  src.onended = () => close() && o.onEnd();
  src.start(0, o.skip ?? 0);
  return {
    stop: () => {
      if (!close()) return;
      g.gain.setTargetAtTime(0, a.currentTime, 0.012);
      src.stop(a.currentTime + 0.06);
    },
  };
}

const wave = new Float32Array(512);
/** Наскільки відкритий рот просто зараз, 0…1 */
export function mouthNow(): number {
  if (!bus) return 0;
  bus.b.eye.getFloatTimeDomainData(wave);
  let s = 0;
  for (const v of wave) s += v * v;
  return Math.min(1, Math.max(0, (Math.sqrt(s / wave.length) / Math.max(volume, 0.05) - 0.012) * 7));
}
