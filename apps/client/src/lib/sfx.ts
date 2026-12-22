/**
 * Звуки, синтезовані через Web Audio — без файлів.
 * Браузер дозволяє звук лише після взаємодії, тому unlock() викликаємо на перший клік.
 */
let ctx: AudioContext | null = null;
let muted = localStorage.getItem("vk.muted") === "1";

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function unlockAudio() {
  ac();
}

/** Спільний аудіоконтекст, якщо він уже працює (браузер дозволив звук). Нового не створює */
export function runningAudio(): AudioContext | null {
  return !muted && ctx?.state === "running" ? ctx : null;
}

export function isMuted() {
  return muted;
}

export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem("vk.muted", m ? "1" : "0");
  if (!m) unlockAudio();
}

interface ToneOpts {
  freq: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  delay?: number;
}

function tone({ freq, to, dur, type = "sine", vol = 0.2, delay = 0 }: ToneOpts) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function noise(dur: number, vol = 0.15, delay = 0, filterFreq = 1200) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = filterFreq;
  const gain = a.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(a.destination);
  src.start(t);
}

export const sfx = {
  /** Гравець зайшов */
  join: () => {
    tone({ freq: 520, to: 880, dur: 0.12, type: "triangle", vol: 0.25 });
    tone({ freq: 880, to: 1320, dur: 0.15, type: "triangle", vol: 0.2, delay: 0.09 });
  },
  /** Хтось відповів */
  pop: () => tone({ freq: 700, to: 1100, dur: 0.08, type: "sine", vol: 0.25 }),
  /** Тріск дерев'яного вузла */
  crack: () => {
    noise(0.16, 0.4, 0, 2600);
    tone({ freq: 220, to: 70, dur: 0.18, type: "square", vol: 0.07 });
  },
  splash: () => {
    noise(0.7, 0.3, 0, 500);
    noise(0.4, 0.15, 0.1, 1800);
  },
  /** Будівельний «клац», коли деталь стає на місце */
  clank: () => {
    tone({ freq: 520, to: 380, dur: 0.07, type: "triangle", vol: 0.12 });
    noise(0.05, 0.1, 0, 3000);
  },
  tick: () => tone({ freq: 1200, dur: 0.05, type: "square", vol: 0.06 }),
  tickUrgent: () => tone({ freq: 1600, dur: 0.07, type: "square", vol: 0.1 }),
  whoosh: () => noise(0.35, 0.25, 0, 900),
  /** Барабанний дріб перед розкриттям */
  drumroll: (dur = 1.2) => {
    for (let i = 0; i < dur / 0.06; i++) noise(0.05, 0.12 + (i / (dur / 0.06)) * 0.15, i * 0.06, 300);
  },
  /** Правда! */
  ding: () => {
    [784, 988, 1175, 1568].forEach((f, i) => tone({ freq: f, dur: 0.35, type: "triangle", vol: 0.2, delay: i * 0.07 }));
  },
  /** Брехня — «бу-у-у» */
  boing: () => {
    tone({ freq: 300, to: 140, dur: 0.45, type: "sawtooth", vol: 0.12 });
    tone({ freq: 200, to: 90, dur: 0.5, type: "sawtooth", vol: 0.1, delay: 0.05 });
  },
  /** Фанфари фіналу */
  fanfare: () => {
    const notes = [523, 523, 523, 659, 784, 659, 784];
    const times = [0, 0.15, 0.3, 0.45, 0.75, 1.0, 1.15];
    notes.forEach((f, i) => tone({ freq: f, dur: i === notes.length - 1 ? 0.8 : 0.18, type: "square", vol: 0.12, delay: times[i] }));
  },
  /** Заставка гри: вжух і акорд-удар */
  sting: () => {
    noise(0.45, 0.2, 0, 1400);
    tone({ freq: 180, to: 720, dur: 0.38, type: "sawtooth", vol: 0.04 });
    [392, 523, 659, 784].forEach((f, i) => tone({ freq: f, dur: 0.6, type: "triangle", vol: 0.11, delay: 0.38 + i * 0.015 }));
    tone({ freq: 98, dur: 0.7, type: "sine", vol: 0.3, delay: 0.38 });
  },
  /** Новий раунд */
  gong: () => {
    tone({ freq: 110, dur: 1.4, type: "sine", vol: 0.35 });
    tone({ freq: 220, dur: 1.0, type: "triangle", vol: 0.12 });
  },
  /** Удар бити по шайбі; сила 0…1 */
  puck: (power = 0.5) => {
    tone({ freq: 380 + power * 260, to: 180, dur: 0.07, type: "triangle", vol: 0.12 + power * 0.18 });
    noise(0.05, 0.08 + power * 0.12, 0, 2400);
  },
  /** Шайба об бортик */
  wall: () => noise(0.04, 0.08, 0, 1600),
  /** Штанга */
  post: () => {
    tone({ freq: 1250, dur: 0.35, type: "sine", vol: 0.12 });
    tone({ freq: 1870, dur: 0.25, type: "sine", vol: 0.06 });
  },
  /** Сирена гола */
  horn: () => {
    tone({ freq: 220, dur: 1.1, type: "sawtooth", vol: 0.1 });
    tone({ freq: 277, dur: 1.1, type: "sawtooth", vol: 0.08 });
    tone({ freq: 330, dur: 1.1, type: "square", vol: 0.05 });
  },
  /** Танк вистрілив */
  shot: () => {
    noise(0.08, 0.18, 0, 700);
    tone({ freq: 210, to: 90, dur: 0.1, type: "square", vol: 0.08 });
  },
  /** Снаряд відбився від стіни */
  ricochet: () => tone({ freq: 1500 + Math.random() * 600, to: 900, dur: 0.05, type: "triangle", vol: 0.05 }),
  /** Танк підбито */
  boom: () => {
    noise(0.6, 0.4, 0, 260);
    noise(0.35, 0.25, 0.04, 900);
    tone({ freq: 120, to: 40, dur: 0.5, type: "sawtooth", vol: 0.15 });
  },
  /** Вогнегасник: шипить піна */
  hiss: () => {
    noise(1.1, 0.3, 0, 4200);
    noise(0.5, 0.15, 0.05, 2200);
  },
  /** Щит вберіг */
  shieldHit: () => {
    tone({ freq: 1320, to: 660, dur: 0.25, type: "sine", vol: 0.15 });
    tone({ freq: 990, dur: 0.2, type: "triangle", vol: 0.08, delay: 0.05 });
  },
  /** Підібрано бонус */
  pickup: () => {
    [660, 880, 1320].forEach((f, i) => tone({ freq: f, dur: 0.12, type: "triangle", vol: 0.15, delay: i * 0.06 }));
  },
  /** Альбатрос: хрипке «ка-а-ак!» */
  squawk: () => {
    tone({ freq: 620, to: 380, dur: 0.18, type: "sawtooth", vol: 0.09 });
    tone({ freq: 700, to: 420, dur: 0.22, type: "sawtooth", vol: 0.08, delay: 0.2 });
    tone({ freq: 1240, to: 760, dur: 0.2, type: "square", vol: 0.025, delay: 0.2 });
  },
  /** Дзьоб стукає */
  peck: () => {
    tone({ freq: 1800, to: 900, dur: 0.03, type: "square", vol: 0.08 });
    noise(0.05, 0.12, 0, 2600);
  },
  /** Удар серця: тук-тук */
  heartbeat: (vol = 0.3) => {
    tone({ freq: 62, to: 40, dur: 0.16, type: "sine", vol });
    tone({ freq: 54, to: 36, dur: 0.2, type: "sine", vol: vol * 0.75, delay: 0.22 });
  },
  /** Скрип дверей чи мостини */
  creak: () => {
    const f = 190 + Math.random() * 120;
    for (let i = 0; i < 7; i++) tone({ freq: f + i * 14 + Math.random() * 18, to: f + i * 22, dur: 0.09, type: "sawtooth", vol: 0.025, delay: i * 0.075 });
  },
  /** Три глухі удари в двері */
  knock: () => {
    [0, 0.34, 0.68].forEach((d) => {
      tone({ freq: 118, to: 62, dur: 0.12, type: "sine", vol: 0.4, delay: d });
      noise(0.05, 0.12, d, 380);
    });
  },
  /** Свічку задуто: подих і дим */
  snuff: () => {
    noise(0.45, 0.22, 0, 700);
    noise(0.7, 0.06, 0.15, 3200);
  },
  /** Воно знайшло: низьке гарчання з ударом */
  growl: () => {
    tone({ freq: 74, to: 38, dur: 0.9, type: "sawtooth", vol: 0.16 });
    tone({ freq: 79, to: 41, dur: 0.9, type: "sawtooth", vol: 0.14 });
    tone({ freq: 1180, to: 1750, dur: 0.5, type: "sawtooth", vol: 0.025 });
    noise(0.7, 0.22, 0, 240);
  },
  /** Далекий півень */
  rooster: () => {
    [
      [520, 640, 0.16, 0],
      [660, 700, 0.14, 0.2],
      [700, 980, 0.2, 0.38],
      [980, 610, 0.75, 0.58],
    ].forEach(([freq, to, dur, delay]) => {
      tone({ freq, to, dur, type: "sawtooth", vol: 0.06, delay });
      tone({ freq: freq * 2, to: to * 2, dur, type: "sine", vol: 0.03, delay });
    });
  },
  /** Кожух у кожух: м'який глухий удар; сила 0…1 */
  thud: (power = 0.5) => {
    tone({ freq: 130 + power * 40, to: 48, dur: 0.14 + power * 0.1, type: "sine", vol: 0.15 + power * 0.3 });
    noise(0.07, 0.06 + power * 0.16, 0, 520);
  },
  /** Крига дала тріщину: довгий дзвінкий тріск */
  iceCrack: () => {
    noise(0.05, 0.22, 0, 3600);
    noise(0.12, 0.12, 0.06, 2400);
    tone({ freq: 1900, to: 420, dur: 0.22, type: "sine", vol: 0.05, delay: 0.02 });
  },
  /** Шубовсть у воду */
  plop: () => {
    tone({ freq: 240, to: 70, dur: 0.2, type: "sine", vol: 0.32 });
    noise(0.55, 0.24, 0.05, 620);
    noise(0.35, 0.1, 0.16, 1900);
  },
  /** Сніжка розбилась */
  puff: () => {
    noise(0.12, 0.26, 0, 900);
    tone({ freq: 180, to: 90, dur: 0.08, type: "sine", vol: 0.18 });
  },
  /** Печатка б'є по столу */
  stamp: () => {
    tone({ freq: 150, to: 60, dur: 0.12, type: "sine", vol: 0.45 });
    noise(0.06, 0.3, 0, 900);
    noise(0.05, 0.1, 0.12, 2600);
  },
  /** Рентген: двічі пискнув */
  scan: () => {
    tone({ freq: 1240, dur: 0.09, type: "sine", vol: 0.14 });
    tone({ freq: 1240, dur: 0.14, type: "sine", vol: 0.14, delay: 0.16 });
  },
  /** Папір по столу */
  paper: () => {
    noise(0.12, 0.16, 0, 3800);
    noise(0.09, 0.1, 0.1, 5200);
  },
  /** Службовий пес: двічі гавкнув */
  bark: () => {
    [0, 0.28].forEach((d) => {
      tone({ freq: 420, to: 170, dur: 0.13, type: "sawtooth", vol: 0.2, delay: d });
      noise(0.1, 0.2, d, 1100);
    });
  },
  reaction: () => tone({ freq: 900 + Math.random() * 500, dur: 0.06, type: "sine", vol: 0.08 }),
  /**
   * Табло-перекидка: густе клацання пластинок, що рідшає під кінець.
   * Лише коли звук уже розблоковано — інакше клацання накопичились би й вибухнули на перший дотик.
   */
  flaps: (dur = 1.2, vol = 0.1) => {
    const a = ac();
    if (!a || a.state !== "running") return;
    const sr = a.sampleRate;
    const len = Math.ceil(sr * dur);
    const buf = a.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const click = Math.floor(sr * 0.007);
    for (let at = 0; at < len; ) {
      const fade = Math.min(1, (len - at) / (len * 0.45));
      const amp = (0.45 + Math.random() * 0.55) * fade;
      for (let i = 0; i < click && at + i < len; i++) d[at + i] += (Math.random() * 2 - 1) * amp * (1 - i / click) ** 3;
      // ближче до кінця пластинки зупиняються — клацання рідшають
      at += Math.floor(sr * (0.011 + Math.random() * 0.02 + (1 - fade) * 0.05));
    }
    const src = a.createBufferSource();
    src.buffer = buf;
    const band = a.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 2600;
    band.Q.value = 0.8;
    const gain = a.createGain();
    gain.gain.value = vol;
    src.connect(band).connect(gain).connect(a.destination);
    src.start();
  },
};

/** Коротка вібрація на телефоні (де підтримується) */
export function buzz(pattern: number | number[] = 30) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* немає вібрації — не біда */
  }
}
