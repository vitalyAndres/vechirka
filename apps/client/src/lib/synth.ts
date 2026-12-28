/**
 * Синтезатор звукових ефектів на Web Audio — без файлів.
 * Усі звуки йдуть через одну шину: гучність ефектів → лімітер → динаміки; поруч — «кімната» (реверберація).
 * Тому десять звуків одразу не хриплять, а гучність регулюється одним повзунком.
 */

interface Bus {
  dry: GainNode;
  /** Вхід реверберації; створюється, коли знадобиться вперше */
  wet: GainNode | null;
  master: GainNode;
  /** Вихід усієї шини */
  trim: GainNode;
  eye?: AnalyserNode;
}

const buses = new WeakMap<BaseAudioContext, Bus>();
let live: AudioContext | null = null;
/** Поки не null — звуки малюються в буфер для перевірок, а не в динаміки */
let offline: BaseAudioContext | null = null;
let volume = 1;
/** Скільки голосів звучить зараз: коли їх забагато, тихі пропускаємо */
let voices = 0;
const MAX_VOICES = 90;

function context(): BaseAudioContext | null {
  return offline ?? live;
}

/**
 * Чи можна зараз звучати. Поки браузер не дозволив звук, ефекти пропускаємо:
 * інакше вони накопичилися б і вибухнули всі разом на перший клік.
 */
export function wakeAudio(): boolean {
  if (offline) return true;
  try {
    live ??= new AudioContext();
    if (live.state === "running") return true;
    void live.resume();
    return navigator.userActivation?.isActive ?? true;
  } catch {
    return false;
  }
}

export function liveAudio(): AudioContext | null {
  return live?.state === "running" ? live : null;
}

/** Куди під'єднати власне джерело, щоб гучність і лімітер були спільні з ефектами */
export function speaker(): { ctx: AudioContext; out: AudioNode } | null {
  if (!wakeAudio() || !live) return null;
  return { ctx: live, out: bus(live).dry };
}

/** Наскільки голосно зараз звучить сама гра, дБ (−100 — тиша): щоб мікрофон не сплутав її з людьми */
export function ownLevel(): number {
  const b = live?.state === "running" ? buses.get(live) : undefined;
  if (!live || !b) return -100;
  if (!b.eye) {
    b.eye = live.createAnalyser();
    b.eye.fftSize = 2048;
    // Той самий зріз низів, що й у вуха: порівнюємо однакове з однаковим
    const high = live.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 220;
    b.trim.connect(high).connect(b.eye);
  }
  b.eye.getFloatTimeDomainData(eyeData);
  let m = 0;
  for (const v of eyeData) m += v * v;
  return Math.max(-100, 10 * Math.log10(m / eyeData.length + 1e-10));
}
const eyeData = new Float32Array(2048);

export function setSynthVolume(v: number) {
  volume = v;
  const b = live && buses.get(live);
  if (b) b.master.gain.setTargetAtTime(v, live!.currentTime, 0.02);
}

function bus(a: BaseAudioContext): Bus {
  let b = buses.get(a);
  if (!b) {
    const master = a.createGain();
    master.gain.value = offline ? 1 : volume;
    const limit = a.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.knee.value = 6;
    limit.ratio.value = 12;
    limit.attack.value = 0.002;
    limit.release.value = 0.12;
    // Компресор сам додає гучності — повертаємо її назад
    const trim = a.createGain();
    trim.gain.value = 0.65;
    master.connect(limit).connect(trim).connect(a.destination);
    const dry = a.createGain();
    dry.connect(master);
    // Лімітер розганяється з тиші й приглушив би найперший звук — прогріваємо його нечутним тоном
    const warm = a.createOscillator();
    const hush = a.createGain();
    hush.gain.value = 0.00001;
    warm.connect(hush).connect(limit);
    warm.start();
    warm.stop(a.currentTime + 0.25);
    b = { dry, wet: null, master, trim };
    buses.set(a, b);
  }
  return b;
}

/** Невелика зала: згасання 1,3 с, верхи гаснуть швидше за низи */
function wetInput(a: BaseAudioContext, b: Bus): GainNode {
  if (!b.wet) {
    const len = Math.ceil(a.sampleRate * 1.3);
    const ir = a.createBuffer(2, len, a.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const k = 0.85 - t * 0.7;
        low += ((Math.random() * 2 - 1) * Math.pow(1 - t, 3) - low) * k;
        d[i] = i < a.sampleRate * 0.012 ? 0 : low;
      }
    }
    const conv = a.createConvolver();
    conv.buffer = ir;
    b.wet = a.createGain();
    b.wet.connect(conv).connect(b.master);
  }
  return b.wet;
}

export interface Place {
  /** −1 ліворуч … 1 праворуч */
  pan?: number;
  /** Частка реверберації 0…1 */
  wet?: number;
}

function route(a: BaseAudioContext, node: AudioNode, { pan = 0, wet = 0 }: Place) {
  const b = bus(a);
  let out = node;
  if (pan && a.createStereoPanner) {
    const p = a.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    out = node.connect(p);
  }
  out.connect(b.dry);
  if (wet > 0) {
    const send = a.createGain();
    send.gain.value = wet;
    out.connect(send).connect(wetInput(a, b));
  }
}

function track(src: AudioScheduledSourceNode) {
  voices++;
  src.onended = () => {
    voices = Math.max(0, voices - 1);
  };
}

const crowded = (vol: number) => !offline && (voices > MAX_VOICES || (voices > MAX_VOICES / 2 && vol < 0.05));

export interface ToneOpts extends Place {
  freq: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  delay?: number;
  attack?: number;
  /** Скільки тримати повну гучність після атаки, с */
  hold?: number;
  /** Фільтр низьких частот: звідки й куди їде */
  lp?: number;
  lpTo?: number;
  /** Другий голос, розстроєний на стільки центів, — звук стає ширшим */
  detune?: number;
  /** Вібрато: глибина в центах */
  vib?: number;
}

export function tone({ freq, to, dur, type = "sine", vol = 0.2, delay = 0, attack = 0.006, hold = 0, lp, lpTo, detune, vib, pan, wet }: ToneOpts) {
  const a = context();
  if (!a || crowded(vol)) return;
  const t = a.currentTime + delay;
  const gain = a.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + attack);
  if (hold) gain.gain.setValueAtTime(vol, t + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + hold + 0.02));
  let head: AudioNode = gain;
  if (lp) {
    const f = a.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(lp, t);
    if (lpTo) f.frequency.exponentialRampToValueAtTime(lpTo, t + dur);
    f.connect(gain);
    head = f;
  }
  for (const cents of detune ? [-detune, detune] : [0]) {
    const osc = a.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    osc.detune.value = cents;
    if (vib) {
      const lfo = a.createOscillator();
      const depth = a.createGain();
      lfo.frequency.value = 5.6;
      depth.gain.value = vib;
      lfo.connect(depth).connect(osc.detune);
      lfo.start(t);
      lfo.stop(t + dur + 0.05);
    }
    osc.connect(head);
    track(osc);
    osc.start(t);
    osc.stop(t + Math.max(dur, attack + hold) + 0.05);
  }
  route(a, gain, { pan, wet });
}

const noiseBufs = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuf(a: BaseAudioContext) {
  let buf = noiseBufs.get(a);
  if (!buf) {
    buf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBufs.set(a, buf);
  }
  return buf;
}

export interface NoiseOpts extends Place {
  type?: BiquadFilterType;
  /** Куди їде фільтр */
  to?: number;
  q?: number;
  attack?: number;
}

export function noise(dur: number, vol = 0.15, delay = 0, freq = 1200, { type = "bandpass", to, q = 1, attack = 0.002, pan, wet }: NoiseOpts = {}) {
  const a = context();
  if (!a || crowded(vol)) return;
  const t = a.currentTime + delay;
  const src = a.createBufferSource();
  src.buffer = noiseBuf(a);
  src.loop = true;
  const f = a.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.setTargetAtTime(0.0001, t + attack, Math.max(0.005, (dur - attack) / 3.2));
  g.gain.linearRampToValueAtTime(0, t + dur + 0.04);
  src.connect(f).connect(g);
  route(a, g, { pan, wet });
  track(src);
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur + 0.05);
}

/** Дзвін: частотна модуляція, дзвінкий початок і чистий хвіст */
export function bell(freq: number, dur: number, vol = 0.2, delay = 0, { ratio = 3.5, bright = 1.6, ...place }: Place & { ratio?: number; bright?: number } = {}) {
  const a = context();
  if (!a || crowded(vol)) return;
  const t = a.currentTime + delay;
  const car = a.createOscillator();
  const mod = a.createOscillator();
  const depth = a.createGain();
  const gain = a.createGain();
  car.frequency.value = freq;
  mod.frequency.value = freq * ratio;
  depth.gain.setValueAtTime(freq * bright, t);
  depth.gain.exponentialRampToValueAtTime(freq * 0.02, t + dur * 0.5);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  mod.connect(depth).connect(car.frequency);
  car.connect(gain);
  route(a, gain, place);
  track(car);
  car.start(t);
  mod.start(t);
  car.stop(t + dur + 0.05);
  mod.stop(t + dur + 0.05);
}

/** Мідь: дві розстроєні «пилки» крізь фільтр, що відкривається */
export function brass(freq: number, dur: number, vol = 0.1, delay = 0, place: Place = {}) {
  tone({ freq, dur, type: "sawtooth", vol, delay, attack: 0.025, hold: dur * 0.45, lp: freq * 5.5, lpTo: freq * 1.8, detune: 7, ...place });
  tone({ freq: freq / 2, dur, type: "triangle", vol: vol * 0.7, delay, attack: 0.02, hold: dur * 0.4, ...place });
}

export function kick(delay = 0, vol = 0.5, from = 150) {
  tone({ freq: from, to: 42, dur: 0.26, vol, delay, attack: 0.002 });
  noise(0.02, vol * 0.3, delay, 3000);
}

export function snare(delay = 0, vol = 0.25, wet = 0.15) {
  noise(0.16, vol, delay, 2600, { q: 0.6, wet });
  tone({ freq: 210, to: 150, dur: 0.09, type: "triangle", vol: vol * 0.6, delay });
}

export function cymbal(delay = 0, vol = 0.12, dur = 1.4) {
  noise(dur, vol, delay, 6500, { type: "highpass", q: 0.4, wet: 0.2 });
  noise(dur * 0.5, vol * 0.6, delay, 9500, { q: 2 });
}

/** Заздалегідь намальований буфер: стерео, грає один раз */
export function buffer(key: string, dur: number, draw: (ch: Float32Array, rate: number, side: number) => void, vol = 0.2, delay = 0, place: Place = {}) {
  const a = context();
  if (!a) return;
  let set = drawn.get(a);
  if (!set) drawn.set(a, (set = new Map()));
  let buf = set.get(key);
  if (!buf) {
    buf = a.createBuffer(2, Math.ceil(a.sampleRate * dur), a.sampleRate);
    draw(buf.getChannelData(0), a.sampleRate, 0);
    draw(buf.getChannelData(1), a.sampleRate, 1);
    set.set(key, buf);
  }
  const src = a.createBufferSource();
  src.buffer = buf;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(g);
  route(a, g, place);
  track(src);
  src.start(a.currentTime + delay);
}
const drawn = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

/** Для перевірок: намалювати звук у буфер замість динаміків. Перші 0,3 с — прогрів шини, їх відрізаємо */
export async function renderOffline(play: () => void, seconds: number, rate = 44100): Promise<Float32Array[]> {
  const lead = 0.3;
  const a = new OfflineAudioContext(2, Math.ceil((lead + seconds) * rate), rate);
  bus(a);
  void a.suspend(lead).then(() => {
    offline = a;
    try {
      play();
    } finally {
      offline = null;
    }
    void a.resume();
  });
  const buf = await a.startRendering();
  const from = Math.floor(lead * rate);
  return [0, 1].map((ch) => buf.getChannelData(ch).slice(from));
}

export const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
/** Трохи інакше щоразу: ±k */
export const vary = (x: number, k = 0.04) => x * (1 + (Math.random() * 2 - 1) * k);
