/**
 * Малюнки «Кран-машини»: плюшеві звірята, ведмеді-схованки, клешня, палець на склі.
 * Туш і пласкі фарби, без градієнтів. Іграшка стоїть на підлозі в точці (0, 0), y вниз.
 */
import { CLAW, CLAW_LOOKS } from "@vechirka/shared";
import { INK, text, tone, type G } from "../ice/paint";

export const CAB = { red: "#b23a2e", dark: "#7c241d", cream: "#f6e8c8", gold: "#e8b13a", wall: "#2c6d70", wall2: "#347b7d", floor: "#e7d9b8", floor2: "#dac9a2", steel: "#c3ccd0", steel2: "#8b979d" };
const TAU = Math.PI * 2;

function edge(g: G, fill: string | null, lw: number) {
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (lw) {
    g.strokeStyle = INK;
    g.lineWidth = lw;
    g.stroke();
  }
}
export function el(g: G, x: number, y: number, rx: number, ry: number, fill: string | null, lw = 3.5, a = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, TAU);
  edge(g, fill, lw);
}
const paths = new Map<string, Path2D>();
export function path(g: G, d: string, fill: string | null, lw = 3.5, stroke = INK) {
  let p = paths.get(d);
  if (!p) {
    p = new Path2D(d);
    // Рухомі контури щоразу нові — не накопичуємо їх
    if (paths.size < 400) paths.set(d, p);
  }
  if (fill) {
    g.fillStyle = fill;
    g.fill(p);
  }
  if (lw) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.stroke(p);
  }
}
const eye = (g: G, x: number, y: number, r = 4.2) => {
  el(g, x, y, r, r, INK, 0);
  el(g, x + r * 0.3, y - r * 0.35, r * 0.34, r * 0.34, "#fff", 0);
};
/** Шов пунктиром */
function seam(g: G, d: string, color: string) {
  g.save();
  g.setLineDash([4, 4]);
  path(g, d, null, 2, color);
  g.restore();
}

export interface ToyPose {
  look: number;
  /** Крок: хитання вперевалку */
  walk?: number;
  held?: boolean;
  left?: boolean;
  stun?: boolean;
  t?: number;
}

/** Плюшева іграшка заввишки близько 95 */
export function paintToy(g: G, p: ToyPose) {
  const c = CLAW_LOOKS[p.look].color;
  const d = tone(c, -0.22);
  const l = tone(c, 0.45);
  const w = p.walk ?? 0;
  g.save();
  g.lineJoin = g.lineCap = "round";
  if (p.held) g.rotate(Math.sin((p.t ?? 0) / 110) * 0.13);
  else if (w) {
    g.translate(0, -Math.abs(Math.sin(w)) * 6);
    g.rotate(Math.sin(w) * 0.13);
  }
  if (p.left) g.scale(-1, 1);
  const kick = p.held ? Math.sin((p.t ?? 0) / 70) * 5 : 0;
  const feet = (col: string) => {
    el(g, -13, -5 + kick, 12, 8, col);
    el(g, 13, -5 - kick, 12, 8, col);
  };
  const arms = (col: string) => {
    el(g, -26, -32 + kick, 8, 14, col, 3.5, 0.55);
    el(g, 26, -32 - kick, 8, 14, col, 3.5, -0.55);
  };
  const body = (belly: string) => {
    feet(d);
    arms(c);
    el(g, 0, -27, 25, 24, c);
    el(g, 0, -23, 15, 15, belly, 0);
    seam(g, "M0 -37V-10", d);
  };
  switch (p.look) {
    case 0: // кролик
      el(g, -11, -101, 8, 23, c, 3.5, -0.12);
      el(g, -11, -99, 3.5, 15, l, 0, -0.12);
      path(g, "M4-84C6-108 14-122 22-112 26-104 34-100 34-92 24-88 18-92 16-82Z", c);
      body(l);
      el(g, 0, -64, 25, 22, c);
      el(g, 0, -55, 12, 8, "#fff", 0);
      path(g, "M-4-59h8l-4 4z", INK, 1);
      path(g, "M-4-49h8v7h-8zM0-49v7", "#fff", 2);
      eye(g, -10, -67);
      eye(g, 10, -67);
      break;
    case 1: // качка
      path(g, "M-18-20C-40-26-40-40-32-44-28-36-20-34-14-34Z", d);
      feet("#ea7a2a");
      el(g, 0, -28, 27, 24, c);
      path(g, "M-16-36C-10-18 8-16 16-28", null, 3.5);
      path(g, "M-3-84C-10-98 2-102 2-90 6-102 16-96 7-83Z", c);
      el(g, 0, -65, 23, 21, c);
      el(g, 8, -57, 17, 7, "#ea7a2a");
      path(g, "M-6-57Q8-53 23-58", null, 2.5);
      eye(g, -5, -70);
      eye(g, 13, -71);
      break;
    case 2: // жабка
      feet(d);
      arms(c);
      el(g, 0, -26, 25, 23, c);
      el(g, 0, -22, 16, 15, "#e6efb4", 0);
      seam(g, "M0 -36V-10", d);
      el(g, -15, -82, 11, 11, c);
      el(g, 15, -82, 11, 11, c);
      el(g, 0, -62, 29, 20, c);
      el(g, -15, -83, 6.5, 6.5, "#fff", 2);
      el(g, 15, -83, 6.5, 6.5, "#fff", 2);
      eye(g, -14, -83, 3.4);
      eye(g, 16, -83, 3.4);
      path(g, "M-19-61Q0-45 19-61", null, 3.5);
      el(g, -21, -56, 4, 3, "#e98f7d", 0);
      el(g, 21, -56, 4, 3, "#e98f7d", 0);
      break;
    case 3: // слоник
      el(g, -28, -66, 16, 21, c, 3.5, 0.2);
      el(g, 28, -66, 16, 21, c, 3.5, -0.2);
      el(g, -29, -65, 9, 13, "#f3b6c4", 0, 0.2);
      el(g, 29, -65, 9, 13, "#f3b6c4", 0, -0.2);
      body(l);
      el(g, 0, -66, 23, 22, c);
      path(g, "M-7-62C-8-40-4-28 10-28 18-28 18-38 11-38 6-38 7-48 7-62Z", c);
      path(g, "M-5-50h9M-4-42h7", null, 2);
      eye(g, -11, -70);
      eye(g, 12, -70);
      break;
    case 4: // лисичка
      path(g, "M14-14C44-10 54-34 42-52 34-42 28-38 14-32Z", c);
      path(g, "M42-52C50-42 48-34 44-28 38-34 36-42 42-52Z", "#fff", 3);
      path(g, "M-25-70L-24-102-4-84ZM25-70L24-102 4-84Z", c);
      path(g, "M-20-80l1-13 9 9zM20-80l-1-13-9 9z", INK, 0);
      body("#fff3df");
      path(g, "M-27-68C-26-92 26-92 27-68 22-52 8-44 0-44-8-44-22-52-27-68Z", c);
      path(g, "M-25-62C-14-66-6-60 0-54 6-60 14-66 25-62 20-50 8-44 0-44-8-44-20-50-25-62Z", "#fff3df", 0);
      el(g, 0, -48, 4.5, 3.5, INK, 0);
      eye(g, -10, -69);
      eye(g, 10, -69);
      break;
    case 5: // восьминіжка
      for (const [x, a] of [[-26, 0.5], [26, -0.5], [-13, 0.2], [13, -0.2], [0, 0]] as const) el(g, x, -10 + (x % 2 ? kick : -kick), 9, 15, x ? c : d, 3.5, a);
      path(g, "M-31-26C-42-104 42-104 31-26 16-14-16-14-31-26Z", c);
      el(g, -17, -80, 6, 8, l, 0, 0.5);
      eye(g, -11, -52, 5);
      eye(g, 11, -52, 5);
      path(g, "M-6-39Q0-33 6-39", null, 3);
      path(g, "M-3-91L-20-101-19-83ZM3-91L20-101 19-83Z", "#e5484d");
      el(g, 0, -91, 5, 5, "#e5484d");
      break;
    case 6: // пінгвін
      feet("#ea9a2a");
      el(g, -27, -38 + kick, 7, 19, c, 3.5, 0.35);
      el(g, 27, -38 - kick, 7, 19, c, 3.5, -0.35);
      path(g, "M-27-22C-32-104 32-104 27-22 20-2-20-2-27-22Z", c);
      path(g, "M-17-24C-20-44-20-48-14-54-24-74-4-80 0-68 4-80 24-74 14-54 20-48 20-44 17-24 12-10-12-10-17-24Z", "#fff", 0);
      path(g, "M-8-58h16l-8 10z", "#ea9a2a", 3);
      eye(g, -9, -65);
      eye(g, 9, -65);
      path(g, "M-22-46Q0-36 22-46", null, 7);
      path(g, "M-22-46Q0-36 22-46", null, 3.5, "#e5484d");
      break;
    default: // овечка
      feet("#4a4350");
      el(g, -25, -30 + kick, 7, 12, "#4a4350", 3.5, 0.5);
      el(g, 25, -30 - kick, 7, 12, "#4a4350", 3.5, -0.5);
      path(g, "M-20-8C-34-12-32-26-28-30-34-42-22-50-14-48-6-56 8-56 14-48 24-50 34-40 28-30 34-24 32-10 20-8 14 0-14 0-20-8Z", c);
      path(g, "M-10-28q5 6 10 0q5 6 10 0M-14-18q5 6 10 0", null, 2.5, tone(c, -0.3));
      el(g, -24, -62, 10, 6, "#4a4350", 3.5, -0.4);
      el(g, 24, -62, 10, 6, "#4a4350", 3.5, 0.4);
      el(g, 0, -60, 19, 19, "#4a4350");
      path(g, "M-18-68C-28-74-22-88-13-86-10-96 10-96 13-86 22-88 28-74 18-68 10-64-10-64-18-68Z", c);
      el(g, -7, -60, 5.5, 5.5, "#fff", 0);
      el(g, 7, -60, 5.5, 5.5, "#fff", 0);
      eye(g, -6, -60, 3);
      eye(g, 8, -60, 3);
      path(g, "M-4-48Q0-45 4-48", null, 2.5, "#d9cdd9");
  }
  // Бирка збоку — фабрична, у всіх однакова
  path(g, "M22-14l12 3-2 9-12-3z", "#fff", 2.2);
  if (p.stun) for (let i = 0; i < 3; i++) text(g, "✶", Math.cos((p.t ?? 0) / 160 + i * 2.1) * 30, -104 + Math.sin((p.t ?? 0) / 160 + i * 2.1) * 8, 18, "#ffd23f");
  g.restore();
}

const FUR = ["#a8713f", "#8b8f9a", "#c99449", "#8a5a44", "#b98a6a"];
/** Великий ведмідь, за яким ховаються: близько 180 завширшки й 235 заввишки */
export function paintBear(g: G, n: number, seams: number) {
  const c = FUR[n % FUR.length];
  const d = tone(c, -0.25);
  const l = tone(c, 0.5);
  g.save();
  g.lineJoin = g.lineCap = "round";
  el(g, -52, -212, 24, 23, c, 5);
  el(g, 52, -212, 24, 23, c, 5);
  el(g, -52, -210, 12, 12, l, 0);
  el(g, 52, -210, 12, 12, l, 0);
  el(g, -82, -88, 21, 43, c, 5, 0.42);
  el(g, 82, -88, 21, 43, c, 5, -0.42);
  el(g, 0, -72, 78, 68, c, 5);
  el(g, 0, -64, 47, 45, l, 0);
  el(g, -47, -20, 33, 26, c, 5);
  el(g, 47, -20, 33, 26, c, 5);
  el(g, -47, -18, 17, 14, l, 0);
  el(g, 47, -18, 17, 14, l, 0);
  el(g, 0, -168, 67, 58, c, 5);
  el(g, 0, -148, 31, 23, l, 3.5);
  path(g, "M-10-160h20q-2 12-10 12t-10-12z", INK, 1);
  path(g, "M0-148v8M-13-138Q0-128 13-138", null, 4);
  if (n % 3 === 1) {
    path(g, "M-35-184l14 14M-21-184l-14 14", null, 5);
    eye(g, 27, -177, 8);
  } else {
    eye(g, -27, -177, 8);
    eye(g, 27, -177, 8);
  }
  // Бант
  const bow = ["#e5484d", "#3478f6", "#2fa866", "#e8b13a", "#a05be0"][n % 5];
  path(g, "M-4-116L-40-134-38-98ZM4-116L40-134 38-98Z", bow, 4.5);
  el(g, 0, -116, 10, 10, bow, 4.5);
  if (seams < 2) {
    // Тріснув шов — лізе синтепон
    path(g, "M-16-94C-4-84-14-72 2-62-6-50 10-44 4-32", null, 5);
    for (const [x, y] of [[-8, -84], [2, -70], [-4, -54], [7, -42]]) el(g, x, y, 11, 9, "#fffaf0", 3);
  } else seam(g, "M0-104V-24", d);
  g.restore();
}

/** Клешня: кінчики пальців у точці (0, 0); open 0…1 */
export function paintClaw(g: G, open: number, t: number, sway: number) {
  g.save();
  g.lineJoin = g.lineCap = "round";
  g.rotate(sway);
  const s = 9 + open * 33;
  const prong = (k: number, front: boolean) => {
    const x = s * k;
    const d = `M${k * 10}-104C${k * 30 + x * 0.6}-96 ${k * 26 + x * 0.75}-52 ${x * 1.12}-34L${x * 0.72}-2`;
    path(g, d, null, front ? 17 : 14);
    path(g, d, null, front ? 9 : 7, front ? CAB.steel : CAB.steel2);
  };
  prong(0.12, false);
  prong(-1, true);
  prong(1, true);
  path(g, "M-26-124h52l-7 24h-38z", CAB.gold, 5);
  path(g, "M-18-146h36v22h-36z", CAB.red, 5);
  el(g, 0, -112, 6, 6, Math.sin(t / 200) > 0 ? "#fff" : "#ffe08a", 3);
  g.restore();
}

/** Гвинтик, що виблискує */
export function paintScrew(g: G, t: number) {
  g.save();
  g.lineJoin = g.lineCap = "round";
  g.rotate(0.35);
  path(g, "M-5-20h10v24l-5 9-5-9z", CAB.steel, 4);
  path(g, "M-5-13l10 4M-5-5l10 4", null, 2.5);
  path(g, "M-14-34h28v13h-28z", CAB.gold, 4);
  g.restore();
  const k = (t / 900) % 1;
  if (k < 0.35) {
    const r = Math.sin((k / 0.35) * Math.PI) * 15;
    path(g, `M18 ${-34 - r}L21-37 ${18 + r}-34 21-31 18 ${-34 + r} 15-31 ${18 - r}-34 15-37Z`, "#fff", 0);
  }
}

/** Долоня, що тицяє у скло. press 0…1 */
export function paintFinger(g: G, color: string, press: number) {
  g.save();
  g.lineJoin = g.lineCap = "round";
  g.rotate(-0.35);
  g.scale(1 + press * 0.12, 1 + press * 0.12);
  path(g, "M-11 4C-13-8 11-8 11 4V44C20 38 30 42 31 52 42 50 48 58 47 68 47 92 38 104 30 112H-10C-24 98-36 86-40 74-34 64-22 66-11 78Z", "#ffd9b0", 5);
  path(g, "M11 44V62M31 52V66", null, 3.5);
  path(g, "M-6 5C-6-1 6-1 6 5V9H-6Z", press > 0.1 ? "#fff" : "#ffeede", 2);
  path(g, "M-14 108H34V136H-14Z", color, 5);
  g.restore();
}

/** Кулак, що гатить по автомату */
export function paintFist(g: G) {
  g.save();
  g.lineJoin = g.lineCap = "round";
  path(g, "M-150-34H-60V38H-150Z", CAB.gold, 7);
  path(g, "M-70-48C-30-66 40-62 52-44 62-36 62 40 50 50 20 62-40 58-70 48Z", "#ffd9b0", 7);
  path(g, "M52-20H14M56 4H12M52 28H16M-30-52C-4-58 6-30-22-22", null, 5);
  g.restore();
}

/** Нутрощі автомата: стінка, підлога, лоток. Малюється раз і кешується */
export function paintCabinet(g: G, x0: number, x1: number, y0: number, y1: number, foam: boolean) {
  const { w: W, h: H, chute } = CLAW;
  g.lineJoin = g.lineCap = "round";
  g.fillStyle = CAB.red;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  // Боки автомата: лампочки на фарбованому залізі
  for (const [a, b] of [[x0, -52], [W + 52, x1]]) {
    if (b - a < 24) continue;
    g.fillStyle = CAB.dark;
    g.fillRect(a, y0, b - a, 14);
    const mid = (a + b) / 2;
    const n = 9;
    for (let i = 0; i < n; i++) el(g, mid, y0 + 60 + (i * (y1 - y0 - 110)) / (n - 1), Math.min(17, (b - a) / 3.4), Math.min(17, (b - a) / 3.4), i % 2 ? CAB.gold : CAB.cream, 5);
  }
  // Задня стінка в смужку
  g.save();
  g.beginPath();
  g.rect(-40, y0, W + 80, 60 - y0);
  g.clip();
  g.fillStyle = CAB.wall;
  g.fillRect(-40, y0, W + 80, 60 - y0);
  g.fillStyle = CAB.wall2;
  for (let x = -40; x < W + 40; x += 120) g.fillRect(x, y0, 60, 60 - y0);
  g.restore();
  // Підлога: кульки синтепону
  g.save();
  g.beginPath();
  g.rect(-40, 16, W + 80, H + 24 - 16);
  g.fillStyle = foam ? "#bfe0e4" : CAB.floor;
  g.fill();
  g.clip();
  g.fillStyle = foam ? "#d6eef0" : CAB.floor2;
  for (let j = 0; j < 13; j++)
    for (let i = -1; i < 27; i++) {
      g.beginPath();
      g.ellipse(i * 72 + (j % 2) * 36, 34 + j * 52, 24, 13, 0, 0, TAU);
      g.fill();
    }
  if (foam)
    for (let i = 0; i < 70; i++) {
      // Стале «випадкове» число: бульбашки не шикуються рядами
      const rnd = (k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
      const r = 6 + rnd(1) * 17;
      el(g, rnd(2) * (W + 40) - 20, 40 + rnd(3) * 590, r, r * 0.8, "#f4fcfd", 2.5);
    }
  g.restore();
  path(g, `M-40 16H${W + 40}`, null, 6);
  // Лоток
  const cw = chute.w;
  const cy = H - chute.h;
  path(g, `M-36 ${cy}H${cw - 18}Q${cw} ${cy} ${cw} ${cy + 18}V${H + 20}H-36Z`, "#2a1613", 7);
  path(g, `M-20 ${cy + 16}H${cw - 26}Q${cw - 16} ${cy + 16} ${cw - 16} ${cy + 30}V${H + 20}`, null, 5, "#6b3a30");
  text(g, "ПРИЗИ", 88, H - 72, 32, CAB.gold, null);
  path(g, `M64 ${H - 46}l24 22 24-22`, null, 8, CAB.gold);
  // Рама скла
  g.strokeStyle = INK;
  g.lineWidth = 8;
  g.strokeRect(-44, y0 - 10, W + 88, H + 26 - y0 + 8);
  g.fillStyle = CAB.dark;
  g.fillRect(x0, H + 28, x1 - x0, y1 - H - 28);
}

/** Готові картинки: два десятки іграшок щокадру креслити контурами задорого */
export class Sprites {
  private map = new Map<string, HTMLCanvasElement>();
  /** Малює картинку key з основою в (0, 0); half і up — скільки місця займає вбік і вгору */
  draw(g: G, scale: number, key: string, half: number, up: number, paint: (g: G) => void) {
    const down = 16;
    key += `@${scale.toFixed(3)}`;
    let img = this.map.get(key);
    if (!img) {
      img = document.createElement("canvas");
      img.width = Math.ceil(half * 2 * scale);
      img.height = Math.ceil((up + down) * scale);
      const c = img.getContext("2d")!;
      c.setTransform(scale, 0, 0, scale, half * scale, up * scale);
      paint(c);
      // Вікно тягнуть за край — старі розміри більше не потрібні
      if (this.map.size > 80) this.map.clear();
      this.map.set(key, img);
    }
    g.drawImage(img, -half, -up, img.width / scale, img.height / scale);
  }
}
