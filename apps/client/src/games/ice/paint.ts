/**
 * Малюнки «Останнього на льодині»: люди в кожухах, круг, самовар, сом.
 * Туш і пласкі фарби, без градієнтів. Фігура стоїть на землі в точці (0, 0), y вниз.
 */
import { ICE_FLAG } from "@vechirka/shared";

export type G = CanvasRenderingContext2D;
type Pt = [number, number];

export const INK = "#14222b";
const FUR = "#fbf1dd";
const FELT = "#6d7278";
const EMOJI = `"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
let display = `"Unbounded",system-ui,sans-serif`;
export function setIceFont(v: string) {
  if (v.trim()) display = v;
}

function edge(g: G, fill: string | null, lw: number) {
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (lw) {
    g.strokeStyle = INK;
    g.lineWidth = lw;
    g.lineJoin = g.lineCap = "round";
    g.stroke();
  }
}
function el(g: G, x: number, y: number, rx: number, ry: number, fill: string | null, lw = 3.5, a = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
  edge(g, fill, lw);
}
function path(g: G, d: string, fill: string | null, lw = 3.5) {
  const p = new Path2D(d);
  if (fill) {
    g.fillStyle = fill;
    g.fill(p);
  }
  if (lw) {
    g.strokeStyle = INK;
    g.lineWidth = lw;
    g.lineJoin = g.lineCap = "round";
    g.stroke(p);
  }
}
function line(g: G, pts: Pt[], color: string, w: number) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineJoin = g.lineCap = "round";
  g.stroke();
}
/** Темніший чи світліший відтінок кольору #rrggbb */
export function tone(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const to = k < 0 ? 0 : 255;
  const f = Math.abs(k);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * f));
  return `rgb(${c.join(",")})`;
}

export function text(g: G, s: string, x: number, y: number, size: number, fill = "#fff", stroke: string | null = INK, align: CanvasTextAlign = "center") {
  g.font = `900 ${size}px ${display}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.lineJoin = "round";
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = size * 0.32;
    g.strokeText(s, x, y);
  }
  g.fillStyle = fill;
  g.fillText(s, x, y);
}
export function emoji(g: G, s: string, x: number, y: number, size: number) {
  g.font = `${size}px ${EMOJI}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#000";
  g.fillText(s, x, y);
}

export interface Pose {
  color: string;
  head: string;
  /** Куди дивиться, радіани */
  a: number;
  buttons: number;
  flags: number;
  /** Розгін 0…1 */
  charge: number;
  vx: number;
  vy: number;
  /** Час для кроків і хвиль, мс */
  t: number;
}

/** Вушанка: купол, хутряний одворот і вуха */
function hat(g: G, x: number, y: number, color: string, flap: number) {
  const dark = tone(color, -0.45);
  g.save();
  g.translate(x, y);
  for (const s of [-1, 1]) {
    g.save();
    g.translate(s * 19, -6);
    g.rotate(s * (-0.12 - flap * 0.5));
    path(g, "M-6 0C-8 10-7 20-2 24C4 24 8 14 6 0Z", FUR, 3);
    g.restore();
  }
  path(g, "M-20-8C-22-28-10-34 0-34C10-34 22-28 20-8Z", dark, 3.5);
  path(g, "M-23-6C-24-18-14-19 0-19C14-19 24-18 23-6C14-10-14-10-23-6Z", FUR, 3.5);
  g.restore();
}

/** Кожух: дзвін із хутряним подолом; що менше ґудзиків, то дужче він розхристаний */
function coat(g: G, p: Pose, front: boolean, look: number) {
  const back = tone(p.color, -0.18);
  path(g, "M-16-56C-24-46-28-26-31-10C-20-3 20-3 31-10C28-26 24-46 16-56C8-60-8-60-16-56Z", p.color);
  // Тінь на боці — пласка пляма
  g.save();
  g.clip(new Path2D("M-16-56C-24-46-28-26-31-10C-20-3 20-3 31-10C28-26 24-46 16-56C8-60-8-60-16-56Z"));
  g.fillStyle = back;
  g.beginPath();
  g.ellipse(look > 0 ? -30 : 30, -26, 20, 40, 0, 0, Math.PI * 2);
  g.fill();
  if (front) {
    const cx = look * 9;
    const torn = 3 - p.buttons;
    if (torn > 0) {
      // Розхристана пола, під нею смугаста тільняшка
      const top = [0, -28, -40, -58][torn];
      const w = [0, 9, 13, 17][torn];
      const wedge = new Path2D(`M${cx} ${top}L${cx + w} 0L${cx - w} 0Z`);
      const open = new Path2D(`M${cx - 6} ${top}L${cx + 6} ${top}L${cx + w} 2L${cx - w} 2Z`);
      g.save();
      g.clip(torn === 3 ? open : wedge);
      g.fillStyle = "#fff";
      g.fillRect(-40, -62, 80, 70);
      g.fillStyle = "#2b4a7c";
      for (let y = -58; y < 4; y += 9) g.fillRect(-40, y, 80, 4);
      g.restore();
      g.strokeStyle = FUR;
      g.lineWidth = 6;
      g.stroke(torn === 3 ? open : wedge);
    }
    if (p.buttons > 0) line(g, [[cx, -56], [cx, [0, -40, -28, -6][p.buttons]]], FUR, 7);
  } else {
    // Спина: пояс і хлястик
    line(g, [[-30, -30], [30, -30]], back, 7);
    el(g, look * -4, -30, 3, 3, FUR, 2);
  }
  g.restore();
  if (front) {
    const cx = look * 9;
    [-47, -34, -20].slice(0, p.buttons).forEach((y) => el(g, cx, y, 4.2, 4.2, "#3a2a1c", 2));
  }
  // Поділ
  path(g, "M-32-13C-20-5 20-5 32-13C35-7 33-3 30-2C18 5-18 5-30-2C-33-3-35-7-32-13Z", FUR);
}

function arm(g: G, x: number, y: number, hx: number, hy: number, color: string) {
  line(g, [[x, y], [hx, hy]], INK, 19);
  line(g, [[x, y], [hx, hy]], color, 12.5);
  el(g, hx, hy, 8.5, 8.5, FUR, 3);
}

/** Фігура на льоду. Повертає висоту маківки, щоб над нею можна було щось підписати */
export function paintSkater(g: G, p: Pose) {
  const dx = Math.cos(p.a);
  const dy = Math.sin(p.a);
  const front = dy > -0.55;
  const speed = Math.hypot(p.vx, p.vy);
  const ram = !!(p.flags & ICE_FLAG.ram);
  const step = Math.sin(p.t / 70) * Math.min(1, speed / 160) * (ram ? 0 : 1);
  const crouch = p.charge * 0.16;
  const shake = p.charge > 0.95 ? Math.sin(p.t / 18) * 1.6 : 0;
  const boots = p.flags & ICE_FLAG.boots;

  g.save();
  if (p.flags & ICE_FLAG.pie) g.scale(1.3, 1.22);
  // Ноги у валянках
  for (const s of [-1, 1]) {
    const lift = Math.max(0, step * s) * 6;
    path(g, boots ? "M-9-16L7-16L8-4C18-4 19 6 12 7L-10 7Z" : "M-6-14L5-14L6-4C13-4 14 4 9 5L-7 5Z", boots ? "#e9e4d8" : FELT, 3);
    g.save();
    g.translate(s * 12, -lift);
    if (dx < 0) g.scale(-1, 1);
    path(g, boots ? "M-10-18L8-18L9-5C20-5 21 6 13 7L-11 7Z" : "M-6-16L6-16L7-5C14-5 15 4 10 5L-7 5Z", boots ? "#e9e4d8" : FELT, 3.5);
    if (boots) line(g, [[-7, -1], [8, -1]], "#d64545", 3);
    g.restore();
  }
  g.translate(shake, 0);
  g.rotate(Math.max(-0.4, Math.min(0.4, p.vx / 1500)) + (ram ? dx * 0.42 : 0) - (p.charge ? dx * 0.16 * p.charge : 0));
  g.scale(1 + crouch * 0.6, 1 - crouch);

  const color = tone(p.color, -0.08);
  // Руки: назад перед ривком, уперед у тарані, інакше тримають рівновагу
  const reach = ram ? 30 : -22 * p.charge;
  const swing = Math.sin(p.t / 130) * Math.min(7, speed / 40);
  const hands: [Pt, Pt][] = [-1, 1].map((s) => {
    const sx = s * 17;
    const hx = sx + s * (ram ? 1 : 12 + p.charge * 4) + dx * reach;
    const hy = -44 + (ram ? 4 + dy * 10 : 18 - p.charge * 12) + s * swing;
    return [[sx, -46], [hx, hy]];
  });
  const behind = front ? (ram ? [] : p.charge ? [0, 1] : []) : [0, 1];
  for (const i of behind) arm(g, ...hands[i][0], ...hands[i][1], color);
  coat(g, p, front, dx);
  for (const i of [0, 1]) if (!behind.includes(i)) arm(g, ...hands[i][0], ...hands[i][1], color);

  // Комір, голова, шапка
  const hx = dx * 5;
  path(g, "M-19-56C-14-66 14-66 19-56C16-48-16-48-19-56Z", FUR, 3.5);
  if (front) emoji(g, p.head, hx, -74, 39);
  else {
    el(g, hx, -76, 18, 17, FUR, 3.5);
  }
  hat(g, hx, front ? -80 : -78, p.color, Math.min(1, speed / 420));
  if (!front) path(g, `M${hx - 21}-84C${hx - 22}-72 ${hx - 14}-64 ${hx}-64C${hx + 14}-64 ${hx + 22}-72 ${hx + 21}-84Z`, tone(p.color, -0.45), 3.5);

  if (p.flags & ICE_FLAG.samovar) {
    g.translate(0, -124);
    g.scale(0.62, 0.62);
    paintSamovar(g, 1, p.t);
  }
  if (p.flags & ICE_FLAG.balls) el(g, hands[1][1][0] + 3, hands[1][1][1] - 9, 9, 9, "#fff", 3);
  g.restore();
}

/** Плавець на крузі */
export function paintSwimmer(g: G, p: Pose) {
  const dx = Math.cos(p.a);
  const bob = Math.sin(p.t / 260 + p.vx) * 3;
  // Брижі навколо
  g.strokeStyle = "rgba(255,255,255,.5)";
  g.lineWidth = 3;
  for (const k of [0, 0.5]) {
    const f = ((p.t / 1500 + k) % 1) * 1;
    g.globalAlpha = 1 - f;
    g.beginPath();
    g.ellipse(0, 6, 36 + f * 26, 17 + f * 13, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.globalAlpha = 1;
  g.save();
  g.translate(0, bob);
  g.rotate(Math.sin(p.t / 340) * 0.07);
  // Задній край круга
  el(g, 0, 0, 35, 17, p.color);
  el(g, 0, -2, 20, 8, INK, 0);
  path(g, "M-17-2C-19-22-10-28 0-28C10-28 19-22 17-2C10 4-10 4-17-2Z", "#fff", 3.5);
  g.save();
  g.clip(new Path2D("M-17-2C-19-22-10-28 0-28C10-28 19-22 17-2C10 4-10 4-17-2Z"));
  g.fillStyle = "#2b4a7c";
  for (let y = -25; y < 4; y += 9) g.fillRect(-30, y, 60, 4);
  g.restore();
  // Передній край — поверх тулуба, зі смугами
  g.save();
  g.beginPath();
  g.rect(-60, 0, 120, 40);
  g.clip();
  el(g, 0, 0, 35, 17, p.color);
  g.beginPath();
  g.ellipse(0, 0, 35, 17, 0, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = FUR;
  for (const x of [-26, -4, 18]) g.fillRect(x, -20, 9, 40);
  el(g, 0, 0, 35, 17, null);
  el(g, 0, -3, 21, 8, "#fff", 3);
  g.restore();
  for (const s of [-1, 1]) el(g, s * 24, -3 + Math.sin(p.t / 180 + s) * 2, 8, 7, FUR, 3);
  emoji(g, p.head, dx * 4, -46, 38);
  // Крапля з носа й пара з рота
  const puff = (p.t / 1400 + p.a) % 1;
  g.globalAlpha = 0.7 * (1 - puff);
  el(g, dx * 26 + (dx < 0 ? -1 : 1) * puff * 14, -42 - puff * 12, 4 + puff * 6, 3 + puff * 5, "#fff", 0);
  g.restore();
}

export function paintSamovar(g: G, left: number, t: number) {
  const boil = 1 - left;
  const j = boil * Math.sin(t / 22) * 2.5;
  g.save();
  g.translate(j, 0);
  path(g, "M-14 4L14 4L10-8L-10-8Z", "#8a5a1c");
  path(g, "M-20-44C-26-22-14-8 0-8C14-8 26-22 20-44C14-52-14-52-20-44Z", boil > 0.6 && Math.sin(t / 50) > 0 ? "#ff7a45" : "#e8a92c");
  for (const s of [-1, 1]) path(g, `M${s * 21}-40C${s * 34}-42 ${s * 34}-26 ${s * 22}-28`, null, 4);
  line(g, [[-10, -40], [-12, -24]], "#fff3c4", 4);
  path(g, "M0-20L0-13L12-13", null, 4);
  path(g, "M-9-49L-6-60L6-60L9-49Z", "#c9861b");
  path(g, "M-8-60C-10-70 10-70 8-60Z", "#d64545");
  g.restore();
}

export function paintPie(g: G) {
  path(g, "M-22 0C-24-14-12-20 0-20C12-20 24-14 22 0C14 6-14 6-22 0Z", "#d98a3d");
  path(g, "M-12-9C-6-4 6-14 12-9", null, 3);
  el(g, -7, -14, 3, 1.6, "#f6c27a", 0);
}
export function paintBoot(g: G) {
  path(g, "M-14-34L6-34L8-10C22-10 24 4 14 5L-14 5Z", "#e9e4d8");
  line(g, [[-10, -4], [14, -4]], "#d64545", 4);
}
export function paintBalls(g: G) {
  el(g, -11, -4, 10, 10, "#fff");
  el(g, 11, -4, 10, 10, "#fff");
  el(g, 0, -18, 10, 10, "#fff");
}

/** Голова сома, що пробиває кригу; k — наскільки висунулась, 0…1 */
export function paintFish(g: G, k: number, t: number) {
  // Ополонка, з якої він виліз
  el(g, 0, 0, 84 * Math.min(1, k * 2), 27 * Math.min(1, k * 2), "#0c1c31", 5);
  g.save();
  // Видно лише те, що над водою: нижній край — дуга ополонки
  g.beginPath();
  g.moveTo(-150, -260);
  g.lineTo(150, -260);
  g.lineTo(150, 0);
  g.lineTo(80, 0);
  g.ellipse(0, 0, 80, 24, 0, 0, Math.PI);
  g.lineTo(-150, 0);
  g.closePath();
  g.clip();
  g.translate(0, (1 - k) * 170);
  path(g, "M-62 20C-70-60-52-128 0-132C52-128 70-60 62 20Z", "#4d6a5c", 5);
  path(g, "M-46 20C-50-20-40-48 0-50C40-48 50-20 46 20Z", "#dfe6c8", 4);
  const jaw = 12 + Math.sin(t / 60) * 5;
  path(g, `M-50-66C-30-${84 - jaw / 2} 30-${84 - jaw / 2} 50-66C34-${46 - jaw} -34-${46 - jaw}-50-66Z`, "#7a2136", 4.5);
  for (const s of [-1, 1]) {
    el(g, s * 30, -100, 11, 12, "#fff", 4);
    el(g, s * 28, -98, 4.5, 5, INK, 0);
    path(g, `M${s * 18}-116L${s * 44}-108`, null, 6);
    const w = Math.sin(t / 90 + s) * 12;
    path(g, `M${s * 48}-70C${s * 84}-${86 + w} ${s * 98}-${50 + w} ${s * 122}-${70 - w}`, null, 9);
    path(g, `M${s * 48}-70C${s * 84}-${86 + w} ${s * 98}-${50 + w} ${s * 122}-${70 - w}`, null, 5);
  }
  g.restore();
  // Піна спереду
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    el(g, Math.cos(a) * 78, Math.sin(a) * 23, 13 + Math.sin(t / 80 + i * 2) * 3, 8, "#fff", 3);
  }
}

/** Силует під льодом і водою */
export function paintShadow(g: G, angle: number, t: number, size: number) {
  g.save();
  g.rotate(angle);
  g.scale(size, size * 0.8);
  const w = Math.sin(t / 160) * 14;
  g.beginPath();
  g.moveTo(92, 0);
  g.bezierCurveTo(80, -40, 10, -44, -50, -14 + w * 0.3);
  g.bezierCurveTo(-80, -6 + w * 0.6, -100, w, -128, w - 30);
  g.bezierCurveTo(-118, w, -118, w, -128, w + 30);
  g.bezierCurveTo(-100, w, -80, 12 + w * 0.6, -50, 14 + w * 0.3);
  g.bezierCurveTo(10, 44, 80, 40, 92, 0);
  g.moveTo(20, -34);
  g.lineTo(-14, -66);
  g.lineTo(-18, -28);
  g.moveTo(20, 34);
  g.lineTo(-14, 66);
  g.lineTo(-18, 28);
  g.fill();
  g.restore();
}

/** Ялинка на березі */
function tree(g: G, x: number, y: number, s: number, fill: string, snow: string) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  path(g, "M-5 0L-5-14L5-14L5 0Z", "#4a3424", 3);
  path(g, "M-34-12L0-54L34-12C22-6-22-6-34-12Z", fill, 3.5);
  path(g, "M-27-40L0-82L27-40C16-34-16-34-27-40Z", fill, 3.5);
  path(g, "M-19-68L0-104L19-68C11-63-11-63-19-68Z", fill, 3.5);
  path(g, "M-10-86L0-104L10-86C4-89-3-83-10-86Z", snow, 0);
  path(g, "M-19-52L-3-76L-8-56C-12-58-14-50-19-52Z", snow, 0);
  g.restore();
}

export interface Palette {
  water: string;
  deep: string;
  wave: string;
  ice: string;
  worn: string;
  side: string;
  crack: string;
  shore: string;
  shoreSide: string;
  tree: string;
  glow: string;
  sky: "day" | "night";
}
/** Погода й година доби: щораунду інша */
export const PALETTES: Record<string, Palette> = {
  day: { water: "#1f6f86", deep: "#185a6e", wave: "#6fb6c4", ice: "#f1f6f2", worn: "#c5dde0", side: "#86b9c6", crack: "#5e93a3", shore: "#fbfaf2", shoreSide: "#b9cfd2", tree: "#2f6b56", glow: "#ffd978", sky: "day" },
  glaze: { water: "#0f5f7d", deep: "#0b4d67", wave: "#73cbe0", ice: "#d9f3f8", worn: "#9fd0de", side: "#4f9fb8", crack: "#2f7d99", shore: "#f4fcff", shoreSide: "#9cc7d6", tree: "#24645f", glow: "#ffe27a", sky: "day" },
  wind: { water: "#40596b", deep: "#344a5a", wave: "#93a9b5", ice: "#e6eaea", worn: "#b7c4c9", side: "#7f95a1", crack: "#5b7381", shore: "#eceff0", shoreSide: "#a3b1b8", tree: "#3b5a55", glow: "#ffcf70", sky: "day" },
  tilt: { water: "#5a3b63", deep: "#492f52", wave: "#b98aa6", ice: "#ffe7d3", worn: "#e3b9ab", side: "#b27f8d", crack: "#8d5a6f", shore: "#ffe9da", shoreSide: "#c79aa0", tree: "#43405f", glow: "#ffb657", sky: "night" },
  holes: { water: "#2d7a78", deep: "#236463", wave: "#8fd0bd", ice: "#fff6dd", worn: "#dfd6b2", side: "#a9b795", crack: "#7f9376", shore: "#fff8e4", shoreSide: "#c9cda6", tree: "#3c7048", glow: "#ffd257", sky: "day" },
  fish: { water: "#12263f", deep: "#0c1c31", wave: "#4c7197", ice: "#cfdded", worn: "#93acc7", side: "#4d6e90", crack: "#34557a", shore: "#d6e2f0", shoreSide: "#6f8aa8", tree: "#1f3d4a", glow: "#ffc14d", sky: "night" },
};

/** Берег угорі: сніг, ялинки й хата з вогником. Нерухомий — малюється раз */
export function paintShore(g: G, x0: number, x1: number, y0: number, p: Palette) {
  g.lineJoin = g.lineCap = "round";
  const shore = new Path2D();
  shore.moveTo(x0, y0);
  shore.lineTo(x0, 6);
  for (let x = x0; x < x1; x += 80) shore.quadraticCurveTo(x + 40, 6 + Math.sin(x * 0.013) * 9 + 14, x + 80, 6 + Math.sin((x + 80) * 0.021) * 8);
  shore.lineTo(x1, y0);
  g.save();
  g.translate(0, 13);
  g.fillStyle = p.shoreSide;
  g.fill(shore);
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke(shore);
  g.restore();
  g.fillStyle = p.shore;
  g.fill(shore);
  g.stroke(shore);
  for (let x = Math.ceil(x0 / 74) * 74; x < x1; x += 74) {
    const n = Math.abs(Math.sin(x * 12.9898) * 43758.5) % 1;
    if (Math.abs(x - 1180) < 130 || Math.abs(x - 420) < 90) continue;
    tree(g, x + n * 30, -20 + n * 14, 0.62 + n * 0.34, p.tree, p.shore);
  }
  // Хата, у вікні світиться
  g.save();
  g.translate(1180, -4);
  path(g, "M-62 0L-62-40L62-40L62 0Z", "#f3e3c3", 4);
  path(g, "M-80-36L-48-84L48-84L80-36Z", "#c79a55", 4);
  path(g, "M-80-36L-48-84L48-84L56-72C30-64-20-74-70-40Z", p.shore, 4);
  path(g, "M-38-32L-14-32L-14-10L-38-10Z", p.glow, 3.5);
  path(g, "M-26-32L-26-10M-38-21L-14-21", null, 3);
  path(g, "M12-34L34-34L34 0L12 0Z", "#6d86a8", 3.5);
  g.restore();
}

/** Глядачі-сніговики підстрибують на березі */
export function paintCrowd(g: G, p: Palette, t: number) {
  for (const [i, x] of [380, 424, 466].entries()) {
    const hop = Math.abs(Math.sin(t / 240 + i * 1.3)) * 5;
    g.save();
    g.translate(x, -2 - hop);
    el(g, 0, -13, 17, 15, p.shore);
    el(g, 0, -37, 12, 12, p.shore);
    path(g, "M2-36L16-34L2-32Z", "#f2762e", 2.5);
    el(g, -4, -41, 1.8, 1.8, INK, 0);
    el(g, 5, -41, 1.8, 1.8, INK, 0);
    path(g, "M-9-47L-7-60L8-60L10-47Z", ["#d64545", "#3478f6", "#2fa866"][i], 3);
    g.restore();
  }
}
