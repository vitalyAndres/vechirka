import * as THREE from "three";
import { ROB_ARENA } from "@vechirka/shared";

/** Точок полотна на метр арени */
export const PPM = 72;
export const FLOOR = { w: ROB_ARENA.hx * 2, h: ROB_ARENA.hy * 2 };
const noise = (n: number) => Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1;

export function sheet(w = FLOOR.w, h = FLOOR.h, ppm = PPM) {
  const c = document.createElement("canvas");
  c.width = Math.round(w * ppm);
  c.height = Math.round(h * ppm);
  const g = c.getContext("2d")!;
  g.setTransform(ppm, 0, 0, ppm, c.width / 2, c.height / 2);
  return { c, g };
}
export function texture(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export function octagon(g: CanvasRenderingContext2D, inset = 0) {
  const { hx, hy, cut } = ROB_ARENA;
  const x = hx - inset;
  const y = hy - inset;
  const c = cut - inset * 0.586;
  g.beginPath();
  g.moveTo(-x + c, -y);
  g.lineTo(x - c, -y);
  g.lineTo(x, -y + c);
  g.lineTo(x, y - c);
  g.lineTo(x - c, y);
  g.lineTo(-x + c, y);
  g.lineTo(-x, y - c);
  g.lineTo(-x, -y + c);
  g.closePath();
}

/** Підлога: сталеві листи, смуги по краю, шестерня посередині, старі подряпини */
export function floorTexture() {
  const { c, g } = sheet();
  g.fillStyle = "#4b5058";
  g.fillRect(-13, -8, 26, 16);
  // Листи різного тону
  for (let i = 0; i < 13; i++)
    for (let j = 0; j < 8; j++) {
      const v = noise(i * 7 + j * 31);
      g.fillStyle = `rgba(${v > 0.5 ? "255,240,220" : "0,8,20"},${Math.abs(v - 0.5) * 0.2})`;
      g.fillRect(-13 + i * 2, -8 + j * 2, 2, 2);
    }
  // Рифлення
  g.fillStyle = "rgba(255,255,255,.055)";
  for (let i = 0; i < 104; i++)
    for (let j = 0; j < 64; j++) {
      g.save();
      g.translate(-12.9 + i * 0.25, -7.9 + j * 0.25);
      g.rotate((i + j) % 2 ? 0.8 : -0.8);
      g.fillRect(-0.07, -0.018, 0.14, 0.036);
      g.restore();
    }
  // Шви та болти
  g.strokeStyle = "rgba(8,10,14,.62)";
  g.lineWidth = 0.035;
  g.beginPath();
  for (let i = 0; i <= 13; i++) g.moveTo(-13 + i * 2, -8), g.lineTo(-13 + i * 2, 8);
  for (let j = 0; j <= 8; j++) g.moveTo(-13, -8 + j * 2), g.lineTo(13, -8 + j * 2);
  g.stroke();
  for (let i = 0; i < 13; i++)
    for (let j = 0; j < 8; j++)
      for (const [dx, dy] of [[0.16, 0.16], [1.84, 0.16], [0.16, 1.84], [1.84, 1.84]]) {
        g.fillStyle = "rgba(10,12,16,.6)";
        g.beginPath();
        g.arc(-13 + i * 2 + dx, -8 + j * 2 + dy, 0.05, 0, 7);
        g.fill();
        g.fillStyle = "rgba(255,255,255,.2)";
        g.beginPath();
        g.arc(-13 + i * 2 + dx - 0.012, -8 + j * 2 + dy - 0.012, 0.026, 0, 7);
        g.fill();
      }
  // Розмітка: коло й шестерня
  g.strokeStyle = "rgba(240,232,212,.5)";
  g.lineWidth = 0.13;
  g.beginPath();
  g.arc(0, 0, 4.9, 0, 7);
  g.stroke();
  g.save();
  g.fillStyle = "rgba(245,184,31,.72)";
  g.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const [d, r] of [[-0.17, 2], [-0.11, 2.55], [0.11, 2.55], [0.17, 2]]) g.lineTo(Math.cos(a + d) * r, Math.sin(a + d) * r);
  }
  g.closePath();
  g.arc(0, 0, 1.25, 0, 7, true);
  g.fill();
  // Блискавка в шестерні
  g.fillStyle = "rgba(240,232,212,.75)";
  g.beginPath();
  for (const [x, y] of [[0.22, -0.95], [-0.52, 0.12], [-0.06, 0.12], [-0.22, 0.95], [0.52, -0.16], [0.06, -0.16]]) g.lineTo(x, y);
  g.fill();
  g.restore();
  // Кути команд
  for (const s of [-1, 1]) {
    g.strokeStyle = "rgba(240,232,212,.3)";
    g.lineWidth = 0.1;
    g.beginPath();
    g.moveTo(s * 7.4, -7);
    g.lineTo(s * 7.4, 7);
    g.stroke();
  }
  // Потертість: фарба стерта колесами
  for (let i = 0; i < 260; i++) {
    const x = noise(i) * 26 - 13;
    const y = noise(i + 500) * 16 - 8;
    const a = noise(i + 900) * 7;
    const l = 0.3 + noise(i + 77) * 1.6;
    g.strokeStyle = i % 3 ? "rgba(20,22,27,.24)" : "rgba(215,220,228,.13)";
    g.lineWidth = 0.02 + noise(i + 5) * 0.05;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.5, x + Math.cos(a + 0.4) * l, y + Math.sin(a + 0.4) * l);
    g.stroke();
  }
  // Смуги «край!» уздовж бортів
  g.save();
  octagon(g);
  octagonHole(g, 0.62);
  g.clip("evenodd");
  g.fillStyle = "#d9a11c";
  g.fillRect(-13, -8, 26, 16);
  g.fillStyle = "#17181b";
  for (let i = -30; i < 60; i++) {
    g.beginPath();
    g.moveTo(-20 + i * 0.8, 9);
    g.lineTo(-19.6 + i * 0.8, 9);
    g.lineTo(-2.6 + i * 0.8, -9);
    g.lineTo(-3 + i * 0.8, -9);
    g.fill();
  }
  g.fillStyle = "rgba(30,28,26,.25)";
  for (let i = 0; i < 500; i++) g.fillRect(noise(i + 3) * 26 - 13, noise(i + 71) * 16 - 8, 0.08 + noise(i) * 0.3, 0.02 + noise(i + 9) * 0.07);
  g.restore();
  return texture(c);
}
function octagonHole(g: CanvasRenderingContext2D, inset: number) {
  const { hx, hy, cut } = ROB_ARENA;
  const x = hx - inset;
  const y = hy - inset;
  const c = cut - inset * 0.586;
  const p = [[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]];
  p.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
  g.closePath();
}

/** Нерівний блиск: масні й затерті місця */
export function roughTexture() {
  const { c, g } = sheet(FLOOR.w, FLOOR.h, 24);
  g.fillStyle = "#8a8a8a";
  g.fillRect(-13, -8, 26, 16);
  for (let i = 0; i < 420; i++) {
    const r = 0.2 + noise(i) * 1.5;
    const x = noise(i + 40) * 26 - 13;
    const y = noise(i + 90) * 16 - 8;
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    const v = noise(i + 7) > 0.5 ? 40 : 220;
    q.addColorStop(0, `rgba(${v},${v},${v},.34)`);
    q.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = q;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return texture(c, false);
}

/** Сліди бою: сажа, шини, порізи. Малюються просто на підлозі до кінця раунду */
export class Marks {
  readonly tex: THREE.CanvasTexture;
  private c: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private dirty = false;
  private at = 0;
  constructor() {
    const s = sheet(FLOOR.w, FLOOR.h, 40);
    this.c = s.c;
    this.g = s.g;
    this.tex = texture(this.c);
    this.tex.generateMipmaps = false;
    this.tex.minFilter = THREE.LinearFilter;
  }
  clear() {
    this.g.save();
    this.g.resetTransform();
    this.g.clearRect(0, 0, this.c.width, this.c.height);
    this.g.restore();
    this.dirty = true;
  }
  soot(x: number, y: number, r: number, k = 0.6) {
    const g = this.g;
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, `rgba(6,5,6,${k})`);
    q.addColorStop(0.5, `rgba(9,7,7,${k * 0.5})`);
    q.addColorStop(1, "rgba(9,7,7,0)");
    g.fillStyle = q;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    this.dirty = true;
  }
  burst(x: number, y: number, r: number) {
    this.soot(x, y, r, 0.75);
    const g = this.g;
    g.strokeStyle = "rgba(8,6,6,.5)";
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.28 + Math.random() * 0.3;
      g.lineWidth = 0.05 + Math.random() * 0.1;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3);
      g.lineTo(x + Math.cos(a) * r * (0.8 + Math.random() * 0.5), y + Math.sin(a) * r * (0.8 + Math.random() * 0.5));
      g.stroke();
    }
  }
  line(x1: number, y1: number, x2: number, y2: number, w: number, style: string) {
    const g = this.g;
    g.strokeStyle = style;
    g.lineWidth = w;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
    this.dirty = true;
  }
  /** Тріщини від молота */
  cracks(x: number, y: number, r: number) {
    for (let i = 0; i < 9; i++) {
      let a = (i / 9) * 6.28 + Math.random() * 0.5;
      let px = x;
      let py = y;
      for (let k = 0; k < 4; k++) {
        const l = (r / 4) * (0.6 + Math.random() * 0.8);
        const nx = px + Math.cos(a) * l;
        const ny = py + Math.sin(a) * l;
        this.line(px, py, nx, ny, 0.07 * (1 - k * 0.2), "rgba(6,7,9,.75)");
        px = nx;
        py = ny;
        a += (Math.random() - 0.5) * 1.1;
      }
    }
    this.soot(x, y, r * 0.55, 0.35);
  }
  /** Відеокарті віддаємо не частіше ніж 8 разів на секунду */
  flush(now: number) {
    if (!this.dirty || now - this.at < 125) return;
    this.at = now;
    this.dirty = false;
    this.tex.needsUpdate = true;
  }
}

/** Кругла чи квадратна наліпка: малюнок у клітинці −1…1 */
export function decal(size: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.setTransform(size / 2, 0, 0, size / 2, size / 2, size / 2);
  draw(g);
  return texture(c);
}
export const grate = () =>
  decal(256, (g) => {
    g.fillStyle = "#0c0d10";
    g.beginPath();
    g.arc(0, 0, 0.98, 0, 7);
    g.fill();
    g.save();
    g.beginPath();
    g.arc(0, 0, 0.88, 0, 7);
    g.clip();
    g.strokeStyle = "#7c838c";
    g.lineWidth = 0.09;
    for (let i = -5; i <= 5; i++) {
      g.beginPath();
      g.moveTo(i * 0.2, -1);
      g.lineTo(i * 0.2, 1);
      g.stroke();
    }
    g.lineWidth = 0.05;
    for (const y of [-0.5, 0, 0.5]) {
      g.beginPath();
      g.moveTo(-1, y);
      g.lineTo(1, y);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = "#a9b0b8";
    g.lineWidth = 0.1;
    g.beginPath();
    g.arc(0, 0, 0.92, 0, 7);
    g.stroke();
  });
/** Те, що світиться крізь решітку */
export const grateGlow = () =>
  decal(256, (g) => {
    g.fillStyle = "#000";
    g.fillRect(-1, -1, 2, 2);
    g.beginPath();
    g.arc(0, 0, 0.86, 0, 7);
    g.clip();
    g.fillStyle = "#fff";
    for (let i = -5; i <= 4; i++) g.fillRect(i * 0.2 + 0.045, -1, 0.11, 2);
  });
export const discArt = () =>
  decal(1024, (g) => {
    g.beginPath();
    g.arc(0, 0, 1, 0, 7);
    g.clip();
    g.fillStyle = "#3a3f47";
    g.fillRect(-1, -1, 2, 2);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? "#c43c33" : "#e9dfc6";
      g.beginPath();
      const a = (i / 8) * 6.283;
      g.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3);
      for (let k = 0; k <= 10; k++) g.lineTo(Math.cos(a + k * 0.055) * (0.3 + k * 0.064), Math.sin(a + k * 0.055) * (0.3 + k * 0.064));
      for (let k = 10; k >= 0; k--) g.lineTo(Math.cos(a + 0.39 + k * 0.055) * (0.3 + k * 0.064), Math.sin(a + 0.39 + k * 0.055) * (0.3 + k * 0.064));
      g.fill();
    }
    g.strokeStyle = "#17181b";
    g.lineWidth = 0.035;
    for (const r of [0.3, 0.945]) {
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.stroke();
    }
    g.fillStyle = "rgba(20,20,24,.3)";
    for (let i = 0; i < 400; i++) {
      const a = noise(i) * 6.28;
      const r = noise(i + 60) ** 0.5;
      g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 0.01 + noise(i + 2) * 0.05, 0.004 + noise(i + 5) * 0.012);
    }
  });
export const crateIcon = (kind: "repair" | "rage") =>
  decal(128, (g) => {
    g.fillStyle = kind === "repair" ? "#eef2ee" : "#3a0d12";
    g.fillRect(-1, -1, 2, 2);
    g.strokeStyle = kind === "repair" ? "#2fa35a" : "#ff4b3e";
    g.lineWidth = 0.16;
    g.strokeRect(-0.9, -0.9, 1.8, 1.8);
    g.fillStyle = kind === "repair" ? "#2fa35a" : "#ffd23f";
    g.beginPath();
    if (kind === "repair") {
      g.rect(-0.17, -0.58, 0.34, 1.16);
      g.rect(-0.58, -0.17, 1.16, 0.34);
    } else for (const [x, y] of [[0.24, -0.72], [-0.5, 0.1], [-0.06, 0.1], [-0.24, 0.72], [0.5, -0.14], [0.06, -0.14]]) g.lineTo(x, y);
    g.fill();
  });
