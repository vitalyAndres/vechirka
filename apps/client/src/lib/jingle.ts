import type { AdMusicId, AdShowPlan } from "@vechirka/shared";
import { isMuted } from "./sfx";

/**
 * Рекламний джингл, складений на ходу через Web Audio — без файлів.
 * Вступ (на повну) → «підкладка» під голос диктора (тихо) → фінал: по ноті на кожен склад назви продукту
 * і завершальний акорд. Мелодія залежить від тексту, тож кожен ролик звучить по-своєму.
 */

interface Style {
  bpm: number;
  /** Ступені ладу в півтонах */
  scale: number[];
  /** MIDI-нота тоніки */
  root: number;
  /** Акорди по тактах: ступінь ладу (0 — тоніка) */
  prog: number[];
  lead: OscillatorType;
  bass: OscillatorType;
  drums: "pop" | "rock" | "four" | "none" | "polka" | "swing" | "timpani";
  pad?: boolean;
  distort?: boolean;
  /** Ноти мелодії на октаву вище, коротко, як музична скринька */
  bell?: boolean;
  /** Підкладка: 16-ті арпеджіо */
  arp?: boolean;
  swing?: boolean;
  /** Сьомі ступені в акордах */
  sevenths?: boolean;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const HARMONIC = [0, 2, 3, 5, 7, 8, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];

const STYLES: Record<AdMusicId, Style> = {
  pop: { bpm: 120, scale: MAJOR, root: 60, prog: [0, 4, 5, 3], lead: "square", bass: "triangle", drums: "pop" },
  drama: { bpm: 72, scale: MINOR, root: 57, prog: [0, 5, 2, 6], lead: "sawtooth", bass: "sawtooth", drums: "timpani", pad: true },
  tv90: { bpm: 128, scale: MAJOR, root: 65, prog: [0, 3, 4, 0], lead: "square", bass: "square", drums: "pop", bell: true },
  folk: { bpm: 150, scale: HARMONIC, root: 62, prog: [0, 3, 4, 0], lead: "square", bass: "triangle", drums: "polka" },
  metal: { bpm: 168, scale: MINOR, root: 52, prog: [0, 5, 6, 0], lead: "sawtooth", bass: "sawtooth", drums: "rock", distort: true },
  lullaby: { bpm: 84, scale: MAJOR, root: 67, prog: [0, 3, 0, 4], lead: "triangle", bass: "sine", drums: "none", bell: true, arp: true },
  techno: { bpm: 128, scale: MINOR, root: 57, prog: [0, 0, 5, 6], lead: "sawtooth", bass: "square", drums: "four", arp: true },
  jazz: { bpm: 104, scale: DORIAN, root: 58, prog: [1, 4, 0, 5], lead: "triangle", bass: "sine", drums: "swing", swing: true, sevenths: true },
};

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)), ((s >>>= 0) % 10000) / 10000);
}

/** Тривалість восьмої ноти стилю, мс — для складів назви на ТВ */
export function jingleStep(music: AdMusicId) {
  return 30_000 / STYLES[music].bpm;
}

/** Коли звучить кожен склад фіналу (мс від початку фіналу) */
export function jingleSyllableTimes(music: AdMusicId, count: number) {
  const step = jingleStep(music);
  return Array.from({ length: count }, (_, i) => Math.round(i * step));
}

let ctx: AudioContext | null = null;
function ac() {
  if (isMuted()) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Програти джингл ролику за розкладом показу. Повертає «зупинити» */
export function playJingle(music: AdMusicId, seedText: string, plan: Pick<AdShowPlan, "speechAt" | "outroAt" | "end">, syllables: number): () => void {
  // Для перевірок у браузері: які джингли звучали
  const w = window as unknown as { __jingles?: { music: AdMusicId; syllables: number }[] };
  (w.__jingles ??= []).push({ music, syllables });
  const a = ac();
  if (!a) return () => {};
  const st = STYLES[music];
  const r = rng(hash(seedText + music));
  const t0 = a.currentTime + 0.05;
  const beat = 60 / st.bpm;
  const bar = beat * 4;
  const speechAt = t0 + plan.speechAt / 1000;
  const outroAt = t0 + plan.outroAt / 1000;
  const end = t0 + plan.end / 1000;

  const master = a.createGain();
  master.gain.value = 0.55;
  const comp = a.createDynamicsCompressor();
  master.connect(comp).connect(a.destination);
  // Підкладка під голос: тихо між speechAt і outroAt
  const bed = a.createGain();
  bed.connect(master);
  bed.gain.setValueAtTime(1, t0);
  bed.gain.setValueAtTime(1, speechAt - 0.3);
  bed.gain.linearRampToValueAtTime(0.22, speechAt);
  bed.gain.setValueAtTime(0.22, outroAt - 0.25);
  bed.gain.linearRampToValueAtTime(1, outroAt);
  bed.gain.setValueAtTime(1, end - 0.6);
  bed.gain.linearRampToValueAtTime(0.0001, end);
  // Мелодія: вступ і фінал
  const leadBus = a.createGain();
  leadBus.gain.value = 0.9;
  leadBus.connect(master);

  let shaper: WaveShaperNode | null = null;
  if (st.distort) {
    shaper = a.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / curve.length) * 2 - 1;
      curve[i] = Math.tanh(x * 6);
    }
    shaper.curve = curve;
    const post = a.createGain();
    post.gain.value = 0.35;
    shaper.connect(post).connect(bed);
  }

  const noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const note = (out: AudioNode, midi: number, at: number, dur: number, type: OscillatorType, vol: number, opts: { lowpass?: number; attack?: number; vibrato?: boolean } = {}) => {
    if (at > end) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(midiHz(midi), at);
    if (opts.vibrato) {
      const lfo = a.createOscillator();
      const lg = a.createGain();
      lfo.frequency.value = 6;
      lg.gain.value = midiHz(midi) * 0.012;
      lfo.connect(lg).connect(o.frequency);
      lfo.start(at);
      lfo.stop(at + dur + 0.1);
    }
    let node: AudioNode = o;
    if (opts.lowpass) {
      const f = a.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = opts.lowpass;
      node.connect(f);
      node = f;
    }
    const atk = opts.attack ?? 0.01;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + atk);
    g.gain.setValueAtTime(vol, at + Math.max(atk, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    node.connect(g).connect(out);
    o.start(at);
    o.stop(at + dur + 0.05);
  };

  const noise = (at: number, dur: number, vol: number, type: BiquadFilterType, freq: number) => {
    if (at > end) return;
    const src = a.createBufferSource();
    src.buffer = noiseBuf;
    const f = a.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(bed);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.05);
  };

  const kick = (at: number, vol = 0.9) => {
    if (at > end) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.setValueAtTime(150, at);
    o.frequency.exponentialRampToValueAtTime(40, at + 0.14);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    o.connect(g).connect(bed);
    o.start(at);
    o.stop(at + 0.25);
  };
  const snare = (at: number, vol = 0.45) => {
    noise(at, 0.16, vol, "bandpass", 1800);
    note(bed, 50, at, 0.08, "triangle", vol * 0.5);
  };
  const hat = (at: number, vol = 0.12) => noise(at, 0.04, vol, "highpass", 7500);
  const crash = (at: number) => noise(at, 1.4, 0.35, "highpass", 5000);
  const timpani = (at: number, midi: number) => {
    note(bed, midi - 24, at, 0.9, "sine", 0.7);
    noise(at, 0.3, 0.25, "lowpass", 300);
  };

  /** Ступінь ладу → MIDI (ступені можуть виходити за октаву) */
  const deg = (d: number, base = st.root) => {
    const n = st.scale.length;
    const oct = Math.floor(d / n);
    return base + st.scale[((d % n) + n) % n] + 12 * oct;
  };
  const chordOf = (d: number) => (st.sevenths ? [d, d + 2, d + 4, d + 6] : [d, d + 2, d + 4]);

  // ---------- Грув на весь ролик ----------
  const bars = Math.ceil((end - t0) / bar) + 1;
  for (let b = 0; b < bars; b++) {
    const bt = t0 + b * bar;
    if (bt > end) break;
    const d = st.prog[b % st.prog.length];
    const chord = chordOf(d);
    // Бас
    if (st.drums === "polka") {
      for (let k = 0; k < 4; k++) {
        const at = bt + k * beat;
        if (k % 2 === 0) note(bed, deg(k === 0 ? d : d + 4) - 24, at, beat * 0.8, st.bass, 0.5);
        else for (const c of chord) note(bed, deg(c) - 12, at, beat * 0.45, "square", 0.07);
      }
    } else if (st.distort && shaper) {
      for (let k = 0; k < 8; k++) {
        const at = bt + (k * beat) / 2;
        for (const m of [deg(d) - 24, deg(d) - 17]) note(shaper, m, at, beat * 0.45, "sawtooth", 0.4);
      }
    } else {
      const pattern = st.drums === "four" ? [0, 1, 2, 3] : st.drums === "none" ? [0, 2] : [0, 1.5, 2, 3];
      for (const p of pattern) note(bed, deg(d) - 24, bt + p * beat, beat * 0.9, st.bass, st.bass === "square" ? 0.12 : 0.45, { lowpass: 900 });
    }
    // Акорди / пед / арпеджіо
    if (st.pad) for (const c of chord) note(bed, deg(c) - 12, bt, bar * 0.98, "sawtooth", 0.06, { lowpass: 1400, attack: 0.4 });
    if (st.arp) {
      for (let k = 0; k < 16; k++) {
        const c = chord[k % chord.length] + (k % 8 >= 4 ? 7 : 0);
        note(bed, deg(c), bt + (k * beat) / 4, beat * 0.22, st.bell ? "triangle" : "sawtooth", st.bell ? 0.12 : 0.05, { lowpass: st.bell ? undefined : 2200 });
      }
    } else if (!st.pad && st.drums !== "polka" && !st.distort) {
      // Акорд «стабом» на слабкі долі
      for (const k of st.swing ? [1, 3] : [1, 2.5, 3]) for (const c of chord) note(bed, deg(c), bt + k * beat, beat * 0.3, st.swing ? "sine" : "square", st.swing ? 0.07 : 0.035);
    }
    // Ударні
    const sw = (k: number) => (st.swing && k % 2 === 1 ? beat / 6 : 0);
    switch (st.drums) {
      case "pop":
        kick(bt);
        kick(bt + 2 * beat);
        snare(bt + beat);
        snare(bt + 3 * beat);
        for (let k = 0; k < 8; k++) hat(bt + (k * beat) / 2);
        break;
      case "rock":
        for (let k = 0; k < 8; k++) kick(bt + (k * beat) / 2, 0.7);
        snare(bt + beat, 0.55);
        snare(bt + 3 * beat, 0.55);
        for (let k = 0; k < 4; k++) noise(bt + k * beat, 0.25, 0.12, "highpass", 6000);
        break;
      case "four":
        for (let k = 0; k < 4; k++) {
          kick(bt + k * beat, 1);
          hat(bt + k * beat + beat / 2, 0.18);
        }
        snare(bt + beat, 0.25);
        snare(bt + 3 * beat, 0.25);
        break;
      case "polka":
        kick(bt, 0.6);
        kick(bt + 2 * beat, 0.6);
        snare(bt + beat, 0.25);
        snare(bt + 3 * beat, 0.25);
        break;
      case "swing":
        for (let k = 0; k < 8; k++) noise(bt + (k * beat) / 2 + sw(k), 0.12, 0.06, "highpass", 6000);
        kick(bt, 0.35);
        break;
      case "timpani":
        timpani(bt, deg(d));
        if (b % 2 === 1) timpani(bt + 3 * beat, deg(d + 4));
        break;
      case "none":
        break;
    }
  }

  // ---------- Мелодія вступу: фанфара ----------
  const motif: number[] = [];
  for (let k = 0; k < 6; k++) motif.push(chordOf(st.prog[0])[Math.floor(r() * 3)] + (r() < 0.3 ? 1 : 0) + 7);
  motif.push(7 + 7);
  const lead = (m: number, at: number, dur: number) => {
    if (st.distort && shaper) note(shaper, m - 12, at, dur, "sawtooth", 0.5);
    else note(leadBus, st.bell ? m + 12 : m, at, st.bell ? Math.min(dur, 0.35) : dur, st.lead, st.lead === "square" ? 0.09 : st.lead === "sawtooth" ? 0.08 : 0.2, {
      lowpass: st.lead === "sawtooth" ? 2600 : undefined,
      vibrato: music === "folk" || music === "drama",
      attack: music === "drama" ? 0.08 : 0.01,
    });
  };
  const step = beat / 2;
  const introNotes = Math.max(3, Math.min(motif.length, Math.floor((speechAt - t0 - 0.3) / step)));
  for (let k = 0; k < introNotes; k++) {
    const last = k === introNotes - 1;
    lead(deg(motif[k] - 7), t0 + k * step, last ? step * 2.5 : step * 0.9);
  }
  if (music === "tv90") note(leadBus, 96, t0 + introNotes * step, 0.6, "sine", 0.15); // «дзинь!»

  // ---------- Фінал: по ноті на склад назви + акорд ----------
  const n = Math.max(2, syllables);
  const tune: number[] = [];
  let cur = chordOf(st.prog[0])[Math.floor(r() * 3)];
  for (let k = 0; k < n - 1; k++) {
    tune.push(cur);
    cur += r() < 0.5 ? (r() < 0.5 ? 1 : 2) : r() < 0.5 ? -1 : -2;
    cur = Math.max(-2, Math.min(9, cur));
  }
  tune.push(7); // тоніка октавою вище — урочисто
  for (let k = 0; k < n; k++) {
    const last = k === n - 1;
    lead(deg(tune[k]), outroAt + k * step, last ? beat * 2.5 : step * 0.92);
  }
  const fin = outroAt + n * step - step;
  for (const c of chordOf(0)) note(leadBus, deg(c), fin, beat * 2.6, st.lead === "square" ? "triangle" : st.lead, 0.07, { attack: 0.02 });
  if (st.drums !== "none") {
    kick(fin, 1);
    crash(fin);
  } else note(leadBus, deg(14), fin + beat, 1.2, "sine", 0.12);

  return () => {
    const now = a.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0.0001, now + 0.2);
    setTimeout(() => master.disconnect(), 400);
  };
}
