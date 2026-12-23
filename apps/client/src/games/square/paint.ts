/**
 * Малюнки «Квадрата»: двір, крейда, дітлахи й м'ячі. Туш і пласкі фарби.
 * Фігура стоїть у точці (0, 0), один метр — 100 одиниць, y вниз.
 */
import { SQ_FLAG as F, SQ_SECTORS, type SqTwist } from "@vechirka/shared";
import type { Camera } from "./camera";

export type G = CanvasRenderingContext2D;
export const INK = "#231a26";
export const CHALK = "#f6f1e4";
/** Ваги за номером: м'яч, перо, свинець, пружина; −1 — невідома */
export const BALL_COLORS = ["#e8573f", "#f3efe2", "#6d7885", "#a6d84b"];
const EMOJI = `"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
let display = `"Unbounded",system-ui,sans-serif`;
export function setFont(v: string) {
  if (v.trim()) display = v;
}

function edge(g: G, fill: string | null, lw: number, stroke = INK) {
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (lw) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.lineJoin = g.lineCap = "round";
    g.stroke();
  }
}
export function el(g: G, x: number, y: number, rx: number, ry: number, fill: string | null, lw = 5, stroke = INK) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  edge(g, fill, lw, stroke);
}
function path(g: G, d: string, fill: string | null, lw = 5, stroke = INK) {
  const p = new Path2D(d);
  if (fill) {
    g.fillStyle = fill;
    g.fill(p);
  }
  if (lw) {
    g.strokeStyle = stroke;
    g.lineWidth = lw;
    g.lineJoin = g.lineCap = "round";
    g.stroke(p);
  }
}
function limb(g: G, pts: number[][], color: string, w: number) {
  for (const [c, lw] of [
    [INK, w + 9],
    [color, w],
  ] as const) {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.strokeStyle = c;
    g.lineWidth = lw;
    g.lineJoin = g.lineCap = "round";
    g.stroke();
  }
}
export function text(g: G, s: string, x: number, y: number, size: number, fill = "#fff", stroke: string | null = INK) {
  g.font = `900 ${size}px ${display}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = size * 0.3;
    g.strokeText(s, x, y);
  }
  g.fillStyle = fill;
  g.fillText(s, x, y);
}
/** Стале «випадкове» число */
export const noise = (n: number) => Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1;

// ---------- Дітлахи ----------

export interface Doll {
  color: string;
  head: string;
  /** Звання: 0 Гімно, 1 Солдат, 2 Принцеса, 3 Король; −1 — без нічого (лавка) */
  rank: number;
  flags?: number;
  /** Куди дивиться, радіани: 0 — праворуч, π/2 — до глядача */
  face?: number;
  /** Швидкість бігу 0…1 і час, мс */
  run?: number;
  now?: number;
  /** Заряд 0…1 і колір ваги */
  charge?: number;
  weight?: string;
}

export function paintDoll(g: G, d: Doll) {
  const { color, head, rank, flags = 0, face = Math.PI / 2, run = 0, now = 0, charge = 0 } = d;
  const down = !!(flags & F.down);
  const swing = !!(flags & F.swing);
  const side = Math.cos(face) >= 0 ? 1 : -1;
  const back = Math.sin(face) < -0.35;
  const step = Math.sin(now / 62) * run;
  const bob = down ? 0 : Math.abs(Math.cos(now / 62)) * run * 9 + Math.sin(now / 420) * (1 - run) * 2;
  g.save();
  if (down) {
    g.translate(0, 10);
    limb(g, [[-14, -26], [-52, -10], [-74, -14]], "#ffcf9e", 15);
    limb(g, [[14, -26], [54, -8], [78, -16]], "#ffcf9e", 15);
  } else {
    g.translate(0, -bob);
    limb(g, [[-14, -62], [-16 - step * 15 * side, -34], [-17 - step * 24 * side, -5 + Math.max(0, step) * -20]], "#ffcf9e", 15);
    limb(g, [[14, -62], [16 + step * 15 * side, -34], [17 + step * 24 * side, -5 + Math.max(0, -step) * -20]], "#ffcf9e", 15);
    el(g, -20 - step * 24 * side, bob - 5 + Math.max(0, step) * -20, 17, 9, "#fff");
    el(g, 20 + step * 24 * side, bob - 5 + Math.max(0, -step) * -20, 17, 9, "#fff");
  }
  const lift = down ? 38 : 0;
  g.translate(0, lift);
  // Мантія за спиною
  if (rank === 3) {
    const f = Math.sin(now / 130) * (3 + run * 8);
    path(g, `M-30 -122Q${-58 - side * run * 22} -66 ${-46 - side * run * 34 + f} -22L${46 - side * run * 34 + f} -22Q${58 - side * run * 22} -66 30 -122z`, "#b3263a");
    path(g, `M${-46 - side * run * 34 + f} -22L${46 - side * run * 34 + f} -22`, null, 13, INK);
    path(g, `M${-46 - side * run * 34 + f} -22L${46 - side * run * 34 + f} -22`, null, 6, "#fff");
  }
  // Руки: заряджає — за головою, б'є — уперед
  const hand = swing ? [side * 62, -112] : charge > 0 ? [-side * 40, -150] : [side * 46, -78 - step * 12];
  const off = swing ? [side * 46, -86] : charge > 0 ? [side * 44, -118] : [-side * 44, -78 + step * 12];
  const far = () => limb(g, [[-side * 24, -112], [(-side * 24 + off[0]) / 2 - side * 9, (off[1] - 112) / 2 + 6], off], color, 15);
  const close = () => limb(g, [[side * 24, -112], [(side * 24 + hand[0]) / 2 + side * 8, (hand[1] - 112) / 2 + 8], hand], color, 15);
  (back ? close : far)();
  // Шорти, футболка
  if (rank === 2) path(g, "M-30 -84Q-64 -62 -60 -48Q-40 -40 -20 -46Q0 -38 20 -46Q40 -40 60 -48Q64 -62 30 -84z", "#ff9cc6");
  else path(g, "M-31 -88L-33 -52L-4 -52L0 -66L4 -52L33 -52L31 -88z", rank === 1 ? "#5a6b38" : "#3a4668");
  path(g, "M-26 -128Q0 -138 26 -128L36 -106L33 -76Q0 -68 -33 -76L-36 -106z", color);
  if (rank === 1) {
    path(g, "M-20 -131L16 -75M22 -130L-14 -75", null, 6, "#3f4a26");
    path(g, "M-33 -80Q0 -72 33 -80", null, 9, "#3f4a26");
  }
  if (rank === 2) path(g, "M-28 -126L20 -76", null, 10, "#fff3b0");
  if (rank === 3) {
    el(g, 0, -124, 30, 9, "#fff");
    for (const x of [-18, 0, 18]) el(g, x, -123, 2.5, 3.5, INK, 0);
  }
  (back ? far : close)();
  // Заряд у руці
  if (charge > 0) {
    const r = 9 + charge * 17;
    const shake = charge >= 1 ? Math.sin(now / 18) * 3 : 0;
    g.globalAlpha = 0.35;
    el(g, hand[0] + shake, hand[1] - 14, r * 1.7, r * 1.7, d.weight ?? "#fff", 0);
    g.globalAlpha = 1;
    el(g, hand[0] + shake, hand[1] - 14, r, r, d.weight ?? "#fff", 4);
  }
  // Голова
  const hx = side * (back ? 0 : 4);
  g.font = `72px ${EMOJI}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#000";
  g.save();
  g.translate(hx, -164);
  if (down) g.rotate(Math.sin(now / 160) * 0.18);
  else g.rotate(step * 0.05);
  g.fillText(head, 0, 4);
  hat(g, rank, now, down);
  g.restore();
  if (down)
    for (let i = 0; i < 3; i++) {
      const a = now / 260 + (i * Math.PI * 2) / 3;
      star(g, Math.cos(a) * 54, -222 + Math.sin(a) * 13, 11);
    }
  g.restore();
}

function star(g: G, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const q = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
  edge(g, "#ffd23f", 3.5);
}

/** Те, за чим видно звання здалеку */
function hat(g: G, rank: number, now: number, down: boolean) {
  if (down) {
    g.translate(18, -8);
    g.rotate(0.45);
  }
  if (rank === 0) {
    path(g, "M-36 -26Q-44 -46 -22 -48Q-28 -66 -6 -66Q-10 -84 14 -88Q8 -76 20 -68Q30 -60 20 -49Q44 -46 36 -26Q0 -14 -36 -26z", "#8a5a2c");
    path(g, "M-20 -46Q2 -38 20 -48M-6 -64Q6 -58 18 -66M-26 -33Q-14 -28 0 -28", null, 5, "#6b431d");
    path(g, "M-20 -56Q-14 -59 -10 -58", null, 5, "#c08a55");
    for (let i = 0; i < 2; i++) {
      const a = now / 210 + i * 3;
      const x = Math.cos(a) * 46;
      const y = -72 + Math.sin(a * 1.7) * 20;
      el(g, x, y, 4, 3.4, INK, 0);
      el(g, x - 3, y - 4 - (Math.floor(now / 50) % 2) * 2, 4, 2.4, "#ffffffbb", 0);
    }
  } else if (rank === 1) {
    path(g, "M-42 -14Q-44 -58 0 -60Q44 -58 42 -14Q0 -28 -42 -14z", "#6f8440");
    path(g, "M-46 -13Q0 -30 46 -13", null, 12, INK);
    path(g, "M-46 -13Q0 -30 46 -13", null, 5, "#51632b");
    path(g, "M-20 -50Q-8 -42 -14 -34M12 -52Q24 -46 20 -32", null, 8, "#51632b");
  } else if (rank === 2) {
    path(g, "M-32 -26L-36 -48L-18 -40L0 -66L18 -40L36 -48L32 -26Q0 -38 -32 -26z", "#ffe27a");
    el(g, 0, -45, 6.5, 6.5, "#ff5c9a", 3.5);
    el(g, -24, -38, 4, 4, "#8fd8ff", 3);
    el(g, 24, -38, 4, 4, "#8fd8ff", 3);
  } else if (rank === 3) {
    path(g, "M-38 -24L-46 -70L-20 -48L0 -82L20 -48L46 -70L38 -24Q0 -36 -38 -24z", "#ffc531");
    path(g, "M-37 -31Q0 -43 37 -31", null, 5, "#c98a12");
    for (const [x, y] of [[-46, -72], [0, -84], [46, -72]]) el(g, x, y, 6.5, 6.5, "#e5484d", 3.5);
  }
}

// ---------- М'яч ----------

/** r — радіус; squash −1…1 — сплюснутий чи витягнутий */
export function paintBall(g: G, kind: number, r: number, spin: number, squash = 0) {
  g.save();
  g.scale(1 + squash * 0.35, 1 - squash * 0.35);
  const lw = r * 0.17;
  if (kind === 3) {
    // Пружини стирчать з обох боків
    g.save();
    g.rotate(spin * 0.5);
    for (const s of [-1, 1]) {
      const d = `M${-r * 0.4} ${s * r * 0.8}L${r * 0.45} ${s * r * 1.05}L${-r * 0.45} ${s * r * 1.25}L${r * 0.4} ${s * r * 1.5}`;
      path(g, d, null, lw * 2.3);
      path(g, d, null, lw, "#dfe7ee");
    }
    g.restore();
  }
  el(g, 0, 0, r, r, kind < 0 ? "#cbb9e8" : BALL_COLORS[kind], lw);
  g.save();
  g.beginPath();
  g.arc(0, 0, r * 0.93, 0, 7);
  g.clip();
  g.rotate(spin);
  if (kind === 0) {
    g.fillStyle = "#2f6fc4";
    g.fillRect(-r, -r * 0.3, r * 2, r * 0.6);
    g.fillStyle = "#fff";
    g.fillRect(-r, -r * 0.42, r * 2, r * 0.14);
    g.fillRect(-r, r * 0.28, r * 2, r * 0.14);
  } else if (kind === 3) {
    path(g, `M${-r} ${-r * 0.35}Q0 ${-r * 0.8} ${r} ${-r * 0.35}M${-r} ${r * 0.1}Q0 ${-r * 0.35} ${r} ${r * 0.1}M${-r} ${r * 0.55}Q0 ${r * 0.1} ${r} ${r * 0.55}`, null, lw, "#5f8a1f");
  } else if (kind === 2) {
    g.fillStyle = "#535d69";
    g.beginPath();
    g.arc(r * 0.35, r * 0.35, r * 0.95, 0, 7);
    g.fill();
  }
  g.restore();
  if (kind === 1) {
    // Жмут пір'я: чотири довгі пера в один бік, як хвіст
    g.save();
    g.rotate(Math.sin(spin) * 0.5 - 0.9);
    for (const [a, l] of [[-0.62, 1.9], [0.62, 1.9], [-0.22, 2.35], [0.22, 2.35]]) {
      g.save();
      g.rotate(a);
      path(g, `M${r * 0.5} 0Q${r * 1.1} ${-r * 0.55} ${r * l} ${-r * 0.1}Q${r * 1.3} ${r * 0.5} ${r * 0.5} 0z`, "#fffaf0", lw * 0.8);
      path(g, `M${r * 0.6} 0L${r * (l - 0.45)} ${-r * 0.04}`, null, lw * 0.45, "#b9ad97");
      g.restore();
    }
    g.restore();
    el(g, 0, 0, r * 0.82, r * 0.82, "#f3efe2", lw);
    path(g, `M${-r * 0.76} ${r * 0.12}Q0 ${r * 0.5} ${r * 0.76} ${r * 0.12}`, null, lw * 1.5, "#e8573f");
  }
  if (kind === 2) text(g, "16", 0, r * 0.06, r * 0.82, "#e9eef2", null);
  if (kind < 0) text(g, "?", 0, r * 0.08, r * 1.25, INK, null);
  {
    g.globalAlpha = 0.55;
    el(g, -r * 0.38, -r * 0.42, r * 0.2, r * 0.13, "#fff", 0);
  }
  g.restore();
}

// ---------- Двір ----------

const TEX = { x: 27, top: -15, bottom: 8, k: 48 };

/** Землю малюємо згори, а потім кладемо смужками в перспективу */
function groundTexture(twist: SqTwist | null) {
  const { k } = TEX;
  const c = document.createElement("canvas");
  c.width = TEX.x * 2 * k;
  c.height = (TEX.bottom - TEX.top) * k;
  const g = c.getContext("2d")!;
  const wet = twist === "rain";
  g.fillStyle = wet ? "#4b4f60" : "#75707b";
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(k, 0, 0, k, TEX.x * k, -TEX.top * k);
  // Латки асфальту
  const patch = (x: number, y: number, w: number, h: number, a: number, color: string) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, 0.4);
    g.fill();
    g.restore();
  };
  const dark = wet ? "#43475a" : "#6a6571";
  const light = wet ? "#545a6d" : "#807b86";
  patch(-8, 3, 5, 3.4, 0.2, dark);
  patch(3.2, -3, 4.6, 5, -0.12, light);
  patch(9.5, 5.5, 5, 6, 0.1, dark);
  patch(-3, 8.6, 7, 2, 0.05, light);
  patch(-11, -4, 5, 6, -0.1, light);
  patch(-1.6, 1.9, 3.4, 2.2, 0.3, dark);
  for (let i = 0; i < 2300; i++) {
    g.fillStyle = noise(i) > 0.5 ? "#ffffff14" : "#00000020";
    const s = 0.03 + noise(i + 9000) * 0.07;
    g.fillRect(noise(i + 3000) * TEX.x * 2 - TEX.x, TEX.top + noise(i + 6000) * (TEX.bottom - TEX.top), s, s);
  }
  // Тріщини
  g.strokeStyle = "#3a3542";
  g.lineWidth = 0.05;
  g.lineJoin = "round";
  for (const [x, y, n] of [[-12, 1, 11], [6.4, -9, 9], [1.4, 9.4, 8], [11, -1, 7], [-4.4, -4.6, 6]]) {
    g.beginPath();
    let [a, b] = [x, y];
    g.moveTo(a, b);
    for (let i = 0; i < n; i++) g.lineTo((a += 0.3 + noise(x * 9 + i) * 0.5), (b += (noise(y * 7 + i) - 0.45) * 0.9));
    g.stroke();
  }
  // Люк
  g.lineWidth = 0.1;
  for (const [r, f] of [[0.95, "#4a4553"], [0.68, "#57525f"]] as const) {
    g.beginPath();
    g.arc(-10.6, 5.9, r, 0, 7);
    g.fillStyle = f;
    g.fill();
    g.stroke();
  }
  // Калюжі
  if (wet)
    for (const [x, y, rx, ry] of [[-8.4, -1, 1.9, 1], [8.8, 2.4, 1.6, 1.1], [1, -8, 2.6, 0.8], [-1.6, 7.6, 2.1, 0.6], [3.4, 3.7, 1.2, 0.7], [-3.4, -2.2, 1.3, 0.8]]) {
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0.2, 0, 7);
      g.fillStyle = "#7b8fb0";
      g.fill();
      g.beginPath();
      g.ellipse(x - rx * 0.2, y - ry * 0.2, rx * 0.55, ry * 0.4, 0.2, 0, 7);
      g.fillStyle = "#a9bbd4";
      g.fill();
    }
  // Сектори, затерті кольоровою крейдою
  SQ_SECTORS.forEach((s) => {
    g.save();
    g.beginPath();
    g.rect(s.sx > 0 ? 0 : -5, s.sy > 0 ? 0 : -5, 5, 5);
    g.clip();
    g.globalAlpha = 0.24;
    g.fillStyle = s.color;
    g.fillRect(-5, -5, 10, 10);
    g.globalAlpha = 0.4;
    g.strokeStyle = s.color;
    g.lineWidth = 0.14;
    for (let i = 0; i < 26; i++) {
      const o = -6 + i * 0.46;
      g.beginPath();
      g.moveTo(s.sx * 2.5 + o + noise(i) * 0.2, s.sy * 2.5 - 3);
      g.lineTo(s.sx * 2.5 + o - 2.2, s.sy * 2.5 + 3);
      g.stroke();
    }
    g.restore();
  });
  // Крейдяні лінії: кілька неточних мазків
  const chalk = (x1: number, y1: number, x2: number, y2: number, w = 0.16) => {
    for (let k = 0; k < 3; k++) {
      g.globalAlpha = 0.75;
      g.strokeStyle = CHALK;
      g.lineWidth = w * (0.5 + noise(k + x1 * 3 + y2) * 0.6);
      g.lineCap = "round";
      const j = (n: number) => (noise(n + k * 17 + x1 + y1 * 5) - 0.5) * 0.13;
      g.beginPath();
      g.moveTo(x1 + j(1), y1 + j(2));
      g.quadraticCurveTo((x1 + x2) / 2 + j(3), (y1 + y2) / 2 + j(4), x2 + j(5), y2 + j(6));
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  chalk(-5, -5, 5, -5);
  chalk(5, -5, 5, 5);
  chalk(5, 5, -5, 5);
  chalk(-5, 5, -5, -5);
  chalk(0, -5, 0, 5);
  chalk(-5, 0, 5, 0);
  // Звання по боках від поля: там їх не закривають ноги
  g.globalAlpha = 0.92;
  SQ_SECTORS.forEach((s) => {
    g.save();
    g.translate(s.sx * (5.5 + s.title.length * 0.38), s.sy * 2.6);
    g.rotate((noise(s.sx * 3 + s.sy) - 0.5) * 0.08);
    text(g, s.title, 0, 0, s.sy > 0 ? 0.88 : 1, s.color, INK);
    text(g, s.title, 0, 0, s.sy > 0 ? 0.88 : 1, CHALK, null);
    g.restore();
  });
  // Класики збоку й дитячі написи
  g.globalAlpha = 0.6;
  for (let i = 0; i < 6; i++) {
    const pair = i === 2 || i === 4;
    for (const x of pair ? [13.1, 14.5] : [13.8]) {
      const y = -8.6 + i * 1.4;
      chalk(x - 0.7, y - 0.7, x + 0.7, y - 0.7, 0.09);
      chalk(x + 0.7, y - 0.7, x + 0.7, y + 0.7, 0.09);
      chalk(x + 0.7, y + 0.7, x - 0.7, y + 0.7, 0.09);
      chalk(x - 0.7, y + 0.7, x - 0.7, y - 0.7, 0.09);
    }
  }
  g.globalAlpha = 0.6;
  g.save();
  g.translate(-12.6, -6.4);
  g.rotate(-0.1);
  text(g, "Каріна + ?", 0, 0, 0.75, "#ffc9de", null);
  g.restore();
  g.globalAlpha = 1;
  // Бордюр і газон попід будинками
  g.fillStyle = twist === "night" ? "#2d4a3a" : "#4f7a4a";
  g.fillRect(-TEX.x, TEX.top, TEX.x * 2, 4.4);
  g.fillStyle = "#c9c2b4";
  g.fillRect(-TEX.x, TEX.top + 4.4, TEX.x * 2, 0.34);
  g.fillStyle = "#8f8879";
  g.fillRect(-TEX.x, TEX.top + 4.74, TEX.x * 2, 0.12);
  return c;
}

/** Нерухоме тло: небо, будинки, земля. Малюємо раз на розмір і погоду */
export function paintYard(g: G, cam: Camera, twist: SqTwist | null) {
  const { w, h } = cam;
  const night = twist === "night";
  const rain = twist === "rain";
  const sky = night ? ["#171a33", "#20264a", "#2c3560"] : rain ? ["#5c6784", "#76819a", "#8f98aa"] : ["#e58a4f", "#f3a95c", "#fbc877"];
  const top = cam.at(0, TEX.top, 0);
  sky.forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect(0, (top.y * i) / 3, w, top.y);
  });
  const s = top.s;
  // Панельки: далека стіна вікон
  const block = (x: number, wide: number, tall: number, wall: string, seam: string, seed: number) => {
    const X = cam.at(x, TEX.top).x;
    const W = wide * s;
    const H = tall * s;
    g.fillStyle = wall;
    g.fillRect(X, top.y - H, W, H + 2);
    const cols = Math.round(wide / 1.5);
    const cw = W / cols;
    const rh = 2.1 * s;
    g.strokeStyle = seam;
    g.lineWidth = Math.max(1, s * 0.05);
    for (let r = 0; r * rh < H; r++) {
      const y = top.y - (r + 1) * rh;
      g.beginPath();
      g.moveTo(X, y);
      g.lineTo(X + W, y);
      g.stroke();
      for (let c = 0; c < cols; c++) {
        const n = noise(seed + r * 31 + c * 7);
        const lit = n > (night ? 0.72 : rain ? 0.62 : 0.55);
        g.fillStyle = lit ? (n > 0.9 ? "#ffb3c7" : "#ffe08a") : night ? "#141833" : "#4a4564";
        g.fillRect(X + c * cw + cw * 0.22, y + rh * 0.22, cw * 0.56, rh * 0.5);
        g.fillStyle = wall;
        g.fillRect(X + c * cw + cw * 0.48, y + rh * 0.22, cw * 0.05, rh * 0.5);
        // Балкони
        if (c % 3 === 1) {
          g.fillStyle = seam;
          g.fillRect(X + c * cw + cw * 0.06, y + rh * 0.6, cw * 0.88, rh * 0.34);
          if (n > 0.3 && n < 0.52) {
            g.fillStyle = ["#c0392f", "#3d7fb5", "#e0b13a"][Math.floor(n * 97) % 3];
            g.fillRect(X + c * cw + cw * 0.2, y + rh * 0.56, cw * 0.5, rh * 0.42);
          }
        }
      }
    }
  };
  const wall = night ? ["#333a63", "#2a3056", "#3c4470"] : rain ? ["#9a9bab", "#868a9d", "#a6a5b0"] : ["#d79a72", "#c27f66", "#e3b083"];
  const seam = night ? "#232849" : rain ? "#6c7086" : "#9c5f58";
  block(-24, 14, 22, wall[1], seam, 11);
  block(10, 16, 22, wall[1], seam, 47);
  block(-9.4, 18.6, 17, wall[0], seam, 83);
  // Під'їзд
  const door = cam.at(-1.2, TEX.top).x;
  g.fillStyle = seam;
  g.fillRect(door - s * 0.5, top.y - s * 3, s * 3.4, s * 3);
  g.fillStyle = "#3d5a4c";
  g.fillRect(door, top.y - s * 2.5, s * 2.4, s * 2.5);
  g.fillStyle = wall[2];
  g.fillRect(door - s * 0.9, top.y - s * 3.4, s * 4.2, s * 0.6);
  // Земля
  const tex = groundTexture(twist);
  for (let y = Math.floor(top.y); y < h; y++) {
    const r = cam.ground(y + 0.5);
    if (!r || r.y < TEX.top) continue;
    const src = Math.min(tex.height - 1, (r.y - TEX.top) * TEX.k);
    g.drawImage(tex, 0, src, tex.width, 1, cam.at(-TEX.x, r.y).x, y, TEX.x * 2 * r.s, 1.6);
  }
  // Кущі, вибивалка з килимом, ліхтар
  const bush = (x: number, y: number, k: number) => {
    const p = cam.at(x, y);
    const c = night ? "#1f3a30" : "#3f6b41";
    for (const [dx, dy, r] of [[-0.8, -0.5, 0.75], [0, -0.9, 0.95], [0.8, -0.5, 0.8]]) el(g, p.x + dx * p.s * k, p.y + dy * p.s * k, r * p.s * k, r * p.s * k * 0.85, c, p.s * 0.06);
    g.fillStyle = c;
    g.fillRect(p.x - p.s * k, p.y - p.s * k * 0.7, p.s * 2 * k, p.s * k * 0.7);
  };
  bush(-13, -12, 1.3);
  bush(-6.4, -12.4, 1);
  bush(6.6, -12.2, 1.2);
  bush(14, -12, 1.4);
  const bar = cam.at(-10.6, -9.4);
  const u = bar.s;
  g.strokeStyle = INK;
  for (const [lw, c] of [[0.24, INK], [0.12, "#8fa3b8"]] as const) {
    g.lineWidth = u * lw;
    g.strokeStyle = c;
    g.beginPath();
    g.moveTo(bar.x - u * 1.7, bar.y);
    g.lineTo(bar.x - u * 1.7, bar.y - u * 2.6);
    g.lineTo(bar.x + u * 1.7, bar.y - u * 2.6);
    g.lineTo(bar.x + u * 1.7, bar.y);
    g.stroke();
  }
  g.fillStyle = "#a52c36";
  g.strokeStyle = INK;
  g.lineWidth = u * 0.07;
  g.beginPath();
  g.rect(bar.x - u * 1.1, bar.y - u * 2.7, u * 2.2, u * 2);
  g.fill();
  g.stroke();
  g.strokeStyle = "#f0c56b";
  g.lineWidth = u * 0.09;
  g.strokeRect(bar.x - u * 0.9, bar.y - u * 2.45, u * 1.8, u * 1.55);
  g.beginPath();
  g.moveTo(bar.x, bar.y - u * 2.3);
  g.lineTo(bar.x + u * 0.55, bar.y - u * 1.68);
  g.lineTo(bar.x, bar.y - u * 1.05);
  g.lineTo(bar.x - u * 0.55, bar.y - u * 1.68);
  g.closePath();
  g.stroke();
}
