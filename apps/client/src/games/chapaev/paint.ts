import { BOARD, CHAPAEV_COLORS, CHAPAEV_FX, boardBounds, discRadius, type ChapaevArena, type ChapaevArenaId, type ChapaevDisc, type ChapaevPickupKind, type ChapaevSeat } from "@vechirka/shared";

/** Малюнки «Чапаєва» на канвасі: дошки, шашки, знахідки, гармата. Координати — одиниці дошки */

export type G = CanvasRenderingContext2D;
const S = BOARD.size;
const C = S / 2;
const CELL = S / BOARD.cells;
export const INK = "#120a1f";
export const FONT = '"Unbounded Variable", sans-serif';
export const seatColor = (seat?: Pick<ChapaevSeat, "color">) => (seat ? CHAPAEV_COLORS[seat.color % CHAPAEV_COLORS.length] : "#fff8ec");

/** Однакові «випадкові» числа для текстур — щоб дошка не мерехтіла */
const noise = (i: number, k = 0) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Темніший (k < 0) чи світліший (k > 0) відтінок */
export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const to = k < 0 ? 0 : 255;
  const f = Math.abs(k);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * f));
  return `rgb(${c.join(",")})`;
}

interface Skin {
  light: string;
  dark: string;
  /** Бік плити */
  side: string;
  texture: "wood" | "stone" | "ice" | "plain";
}

export const SKINS: Record<ChapaevArenaId, Skin> = {
  yard: { light: "#efd3a0", dark: "#9c5d35", side: "#5b3118", texture: "wood" },
  well: { light: "#cfcabd", dark: "#8d877a", side: "#4a463e", texture: "stone" },
  rink: { light: "#eaf7ff", dark: "#a6d2ee", side: "#4f86a8", texture: "ice" },
  stumps: { light: "#d5e0a6", dark: "#7b9a4e", side: "#3f5426", texture: "plain" },
  fort: { light: "#ecd6ae", dark: "#c39763", side: "#74512b", texture: "stone" },
  draft: { light: "#e2e9f6", dark: "#93a8d0", side: "#48597f", texture: "wood" },
  carousel: { light: "#fff1da", dark: "#dd6456", side: "#7a2a22", texture: "plain" },
  cheese: { light: "#ffe491", dark: "#f5c24c", side: "#b07d1c", texture: "plain" },
};

// ---------- Ящик і дошка ----------

/** Ящик, над яким висить дошка: дерев'яний борт, залізні кутики й темна яма всередині */
export function paintCrate(g: G, pad: number) {
  const a = -pad + 3;
  const w = S + pad * 2 - 6;
  g.fillStyle = "#6d4423";
  g.beginPath();
  g.roundRect(a, a, w, w, 34);
  g.fill();
  g.save();
  g.clip();
  g.strokeStyle = "rgba(0,0,0,0.16)";
  g.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    g.strokeRect(a + 4 + i * 5, a + 4 + i * 5, w - 8 - i * 10, w - 8 - i * 10);
  }
  g.fillStyle = "rgba(255,230,180,0.2)";
  g.fillRect(a, a, w, 6);
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(a, a, w, w, 34);
  g.stroke();
  // Яма
  const b = -pad + 26;
  const v = S + pad * 2 - 52;
  const pit = g.createRadialGradient(C, C, 100, C, C, 760);
  pit.addColorStop(0, "#070310");
  pit.addColorStop(0.75, "#170c2b");
  pit.addColorStop(1, "#2a1a45");
  g.fillStyle = pit;
  g.beginPath();
  g.roundRect(b, b, v, v, 16);
  g.fill();
  g.stroke();
  // Кутики
  for (const [x, y, r] of [
    [a, a, 0],
    [a + w, a, 1],
    [a + w, a + w, 2],
    [a, a + w, 3],
  ]) {
    g.save();
    g.translate(x, y);
    g.rotate((r * Math.PI) / 2);
    g.fillStyle = "#c8b48a";
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(34, 2);
    g.lineTo(104, 2);
    g.lineTo(92, 22);
    g.lineTo(22, 22);
    g.lineTo(22, 92);
    g.lineTo(2, 104);
    g.lineTo(2, 34);
    g.quadraticCurveTo(2, 2, 34, 2);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = INK;
    for (const [px, py] of [
      [70, 12],
      [12, 70],
    ]) {
      g.beginPath();
      g.arc(px, py, 4, 0, 7);
      g.fill();
    }
    g.restore();
  }
}

/** Одна клітинка з фактурою */
function paintCell(g: G, skin: Skin, r: number, c: number) {
  const x = c * CELL;
  const y = r * CELL;
  const i = r * 8 + c;
  const light = (r + c) % 2 === 0;
  g.fillStyle = shade(light ? skin.light : skin.dark, (noise(i) - 0.5) * 0.12);
  g.fillRect(x, y, CELL + 0.5, CELL + 0.5);
  g.save();
  g.beginPath();
  g.rect(x, y, CELL, CELL);
  g.clip();
  if (skin.texture === "wood") {
    g.strokeStyle = light ? "rgba(120,70,20,0.16)" : "rgba(40,15,0,0.2)";
    g.lineWidth = 2;
    for (let k = 0; k < 6; k++) {
      const yy = y + 8 + k * 21 + noise(i, k) * 10;
      const bend = (noise(i, k + 9) - 0.5) * 24;
      g.beginPath();
      g.moveTo(x, yy);
      g.bezierCurveTo(x + 40, yy + bend, x + 85, yy - bend, x + CELL, yy + bend / 3);
      g.stroke();
    }
  } else if (skin.texture === "stone") {
    for (let k = 0; k < 12; k++) {
      g.fillStyle = k % 2 ? "rgba(255,255,255,0.13)" : "rgba(40,25,0,0.11)";
      g.beginPath();
      g.arc(x + noise(i, k) * CELL, y + noise(i, k + 20) * CELL, 2 + noise(i, k + 40) * 6, 0, 7);
      g.fill();
    }
    g.strokeStyle = "rgba(30,20,0,0.25)";
    g.lineWidth = 3;
    g.strokeRect(x + 1.5, y + 1.5, CELL - 3, CELL - 3);
  } else if (skin.texture === "ice") {
    g.strokeStyle = "rgba(255,255,255,0.75)";
    g.lineWidth = 3;
    g.lineCap = "round";
    for (let k = 0; k < 2; k++) {
      const px = x + 15 + noise(i, k) * 80;
      const py = y + 20 + noise(i, k + 5) * 80;
      const l = 18 + noise(i, k + 8) * 34;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + l, py - l * 0.6);
      g.stroke();
    }
  }
  g.restore();
}

function paintHole(g: G, h: { x: number; y: number; r: number }, skin: Skin) {
  // Стінка провалля видна з дальнього боку
  g.fillStyle = skin.side;
  g.beginPath();
  g.arc(h.x, h.y, h.r, 0, 7);
  g.fill();
  g.save();
  g.clip();
  const pit = g.createRadialGradient(h.x, h.y + 14, h.r * 0.2, h.x, h.y + 14, h.r);
  pit.addColorStop(0, "#05020c");
  pit.addColorStop(1, "#1a0f2e");
  g.fillStyle = pit;
  g.beginPath();
  g.arc(h.x, h.y + 16, h.r, 0, 7);
  g.fill();
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.beginPath();
  g.arc(h.x, h.y, h.r, 0, 7);
  g.stroke();
  g.strokeStyle = "rgba(255,255,255,0.35)";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(h.x, h.y, h.r + 6, 0.5, 2.4);
  g.stroke();
}

function paintSnow(g: G, s: { x: number; y: number; r: number }) {
  g.save();
  g.translate(s.x, s.y);
  const blob = (k: number) => {
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = s.r * k * (1 + 0.06 * Math.sin(a * 5 + s.x) + 0.04 * Math.sin(a * 9));
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
  };
  g.fillStyle = "rgba(60,120,170,0.35)";
  g.translate(5, 9);
  blob(1);
  g.fill();
  g.translate(-5, -9);
  g.fillStyle = "#ffffff";
  blob(1);
  g.fill();
  g.strokeStyle = "rgba(70,130,180,0.55)";
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = "rgba(160,205,235,0.5)";
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.arc((noise(i, s.x) - 0.5) * s.r * 1.3, (noise(i, s.y) - 0.5) * s.r * 1.3, 4 + noise(i, 3) * 5, 0, 7);
    g.fill();
  }
  g.restore();
}

function paintPeg(g: G, p: { x: number; y: number; r: number }) {
  g.fillStyle = "rgba(20,10,0,0.35)";
  g.beginPath();
  g.arc(p.x + 5, p.y + 12, p.r + 3, 0, 7);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.fillStyle = "#c7372f";
  g.beginPath();
  g.arc(p.x, p.y, p.r, 0, 7);
  g.fill();
  g.stroke();
  g.fillStyle = "#f3dcae";
  g.beginPath();
  g.arc(p.x, p.y, p.r * 0.7, 0, 7);
  g.fill();
  g.lineWidth = 3;
  g.stroke();
  g.strokeStyle = "rgba(130,75,25,0.6)";
  for (const k of [0.5, 0.32, 0.15]) {
    g.beginPath();
    g.arc(p.x + 1, p.y, p.r * k, 0.3, 6.1);
    g.stroke();
  }
  g.strokeStyle = "rgba(255,255,255,0.6)";
  g.lineWidth = 4;
  g.beginPath();
  g.arc(p.x, p.y, p.r * 0.85, 3.6, 4.7);
  g.stroke();
}

function paintWall(g: G, [x1, y1, x2, y2]: [number, number, number, number]) {
  const t = CHAPAEV_FX.wall;
  const x = Math.min(x1, x2) - t;
  const y = Math.min(y1, y2) - t;
  const w = Math.abs(x2 - x1) + t * 2;
  const h = Math.abs(y2 - y1) + t * 2;
  g.fillStyle = "rgba(20,10,0,0.3)";
  g.fillRect(x + 6, y + 10, w, h);
  g.fillStyle = "#b4533a";
  g.fillRect(x, y, w, h);
  g.strokeStyle = "rgba(255,225,190,0.55)";
  g.lineWidth = 3;
  const long = Math.max(w, h);
  for (let k = 26; k < long; k += 30) {
    g.beginPath();
    if (w > h) {
      g.moveTo(x + k, y);
      g.lineTo(x + k, y + h);
    } else {
      g.moveTo(x, y + k);
      g.lineTo(x + w, y + k);
    }
    g.stroke();
  }
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.strokeRect(x, y, w, h);
}

/** Товщина плити, видна знизу */
export const SLAB = 20;

/** Дошка, від якої лишились внутрішні клітинки (ring — скільки рядів уже впало) */
export function paintBoard(g: G, arena: ChapaevArena, ring: number) {
  const skin = SKINS[arena.id];
  const { min, max } = boardBounds(ring);
  const w = max - min;
  g.fillStyle = skin.side;
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.beginPath();
  g.rect(min, min, w, w + SLAB);
  g.fill();
  g.stroke();
  for (let r = ring; r < BOARD.cells - ring; r++) for (let c = ring; c < BOARD.cells - ring; c++) paintCell(g, skin, r, c);
  const inside = (o: { x: number; y: number }) => o.x > min && o.x < max && o.y > min && o.y < max;
  g.save();
  g.beginPath();
  g.rect(min, min, w, w);
  g.clip();
  for (const s of arena.snow) paintSnow(g, s);
  for (const h of arena.holes) paintHole(g, h, skin);
  const light = g.createLinearGradient(min, min, max, max);
  light.addColorStop(0, "rgba(255,255,255,0.16)");
  light.addColorStop(0.5, "rgba(255,255,255,0)");
  light.addColorStop(1, "rgba(20,0,30,0.2)");
  g.fillStyle = light;
  g.fillRect(min, min, w, w);
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.strokeRect(min, min, w, w);
  for (const p of arena.pegs) if (inside(p)) paintPeg(g, p);
  if (!ring) for (const l of arena.walls) paintWall(g, l);
}

/** Поворотний круг «Каруселі» — малюється окремо, бо крутиться */
export function paintCarousel(g: G, arena: ChapaevArena) {
  const skin = SKINS[arena.id];
  g.save();
  g.beginPath();
  g.arc(C, C, arena.spin, 0, 7);
  g.clip();
  for (let k = 0; k < 12; k++) {
    g.fillStyle = k % 2 ? skin.light : skin.dark;
    g.beginPath();
    g.moveTo(C, C);
    g.arc(C, C, arena.spin, (k * Math.PI) / 6, ((k + 1) * Math.PI) / 6);
    g.fill();
  }
  g.restore();
  g.strokeStyle = "#f7c948";
  g.lineWidth = 14;
  g.beginPath();
  g.arc(C, C, arena.spin - 6, 0, 7);
  g.stroke();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  for (const r of [arena.spin, arena.spin - 14]) {
    g.beginPath();
    g.arc(C, C, r, 0, 7);
    g.stroke();
  }
  g.fillStyle = "#f7c948";
  g.beginPath();
  g.arc(C, C, 34, 0, 7);
  g.fill();
  g.stroke();
}

/** Тріщини на крайньому ряду: наступний удар — і він упаде */
export function paintCracks(g: G, ring: number, pulse: number) {
  const { min, max } = boardBounds(ring);
  const inner = boardBounds(ring + 1);
  g.save();
  g.beginPath();
  g.rect(min, min, max - min, max - min);
  g.rect(inner.min, inner.min, inner.max - inner.min, inner.max - inner.min);
  g.fillStyle = `rgba(255,60,50,${0.16 + pulse * 0.16})`;
  g.fill("evenodd");
  g.clip("evenodd");
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.lineJoin = "round";
  const n = BOARD.cells - ring * 2;
  for (let k = 0; k < n * 4; k++) {
    const side = Math.floor(k / n);
    const u = min + ((k % n) + 0.2 + noise(k, ring) * 0.6) * CELL;
    g.save();
    g.translate(C, C);
    g.rotate((side * Math.PI) / 2);
    g.translate(-C, -C);
    g.beginPath();
    g.moveTo(u, min);
    for (let q = 1; q <= 5; q++) g.lineTo(u + (noise(k, q) - 0.5) * 60, min + (q * CELL) / 5);
    g.moveTo(u + (noise(k, 2) - 0.5) * 60, min + (2 * CELL) / 5);
    g.lineTo(u + (noise(k, 11) - 0.5) * 150, min + CELL * 0.75);
    g.stroke();
    g.restore();
  }
  g.restore();
  g.strokeStyle = "#ff4d4f";
  g.lineWidth = 6;
  g.setLineDash([26, 18]);
  g.strokeRect(inner.min, inner.min, inner.max - inner.min, inner.max - inner.min);
  g.setLineDash([]);
}

// ---------- Шашки ----------

export interface DiscPaint {
  color: string;
  kind: ChapaevDisc["kind"];
  armor?: boolean;
  bomb?: boolean;
  label?: string;
  scale?: number;
  alpha?: number;
}

export function paintDisc(g: G, x: number, y: number, p: DiscPaint, now = 0) {
  const r = discRadius({ kind: p.kind, armor: !!p.armor });
  const k = p.scale ?? 1;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.globalAlpha *= p.alpha ?? 1;
  // Тінь на дошці
  g.fillStyle = "rgba(15,5,25,0.32)";
  g.beginPath();
  g.ellipse(6, 13, r + 1, r, 0, 0, 7);
  g.fill();
  // Бік
  const base = p.color;
  g.fillStyle = shade(base, -0.42);
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.beginPath();
  g.arc(0, 7, r, 0, 7);
  g.fill();
  g.stroke();
  // Верх
  const top = g.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.1);
  top.addColorStop(0, shade(base, 0.35));
  top.addColorStop(0.55, base);
  top.addColorStop(1, shade(base, -0.14));
  g.fillStyle = top;
  g.beginPath();
  g.arc(0, 0, r, 0, 7);
  g.fill();
  g.stroke();
  if (p.armor) {
    g.strokeStyle = "#c3ccd8";
    g.lineWidth = 9;
    g.beginPath();
    g.arc(0, 0, r - 6, 0, 7);
    g.stroke();
    g.fillStyle = "#5d6877";
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.arc(Math.cos((i * Math.PI) / 4) * (r - 6), Math.sin((i * Math.PI) / 4) * (r - 6), 3, 0, 7);
      g.fill();
    }
  } else {
    // Рифлення, як у справжньої шашки
    g.strokeStyle = shade(base, -0.3);
    g.lineWidth = 3;
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10;
      g.beginPath();
      g.moveTo(Math.cos(a) * (r - 3), Math.sin(a) * (r - 3));
      g.lineTo(Math.cos(a) * (r - 9), Math.sin(a) * (r - 9));
      g.stroke();
    }
  }
  g.strokeStyle = shade(base, -0.34);
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, r * 0.68, 0, 7);
  g.stroke();
  if (p.kind === "rider") {
    // Підкова
    g.strokeStyle = INK;
    g.lineWidth = 9;
    g.lineCap = "round";
    g.beginPath();
    g.arc(0, -1, r * 0.74, 2.2, 7.22);
    g.stroke();
    g.strokeStyle = "#f4efe4";
    g.lineWidth = 5;
    g.stroke();
  }
  if (p.bomb) {
    g.fillStyle = "#23202c";
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(0, 0, r * 0.62, 0, 7);
    g.fill();
    g.stroke();
    g.strokeStyle = "#c9a26a";
    g.beginPath();
    g.moveTo(r * 0.4, -r * 0.46);
    g.quadraticCurveTo(r * 0.7, -r * 1.05, r * 1.02, -r * 0.78);
    g.stroke();
    const f = 7 + 3 * Math.sin(now / 45);
    star(g, r * 1.05, -r * 0.8, f + 6, "#ffb020");
    star(g, r * 1.05, -r * 0.8, f, "#fff3c0");
  }
  if (p.label) {
    g.font = `900 ${r * (p.kind === "rider" ? 0.72 : 0.82)}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.strokeStyle = INK;
    g.lineWidth = 7;
    g.strokeText(p.label, 0, 3);
    g.fillStyle = "#ffffff";
    g.fillText(p.label, 0, 3);
  }
  if (p.kind === "captain") crown(g, 0, -r * 0.92, r * 0.62);
  g.restore();
}

export function crown(g: G, x: number, y: number, w: number) {
  g.save();
  g.translate(x, y);
  g.fillStyle = "#ffcf3f";
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(-w, w * 0.45);
  g.lineTo(-w * 1.1, -w * 0.55);
  g.lineTo(-w * 0.45, -w * 0.05);
  g.lineTo(0, -w * 0.85);
  g.lineTo(w * 0.45, -w * 0.05);
  g.lineTo(w * 1.1, -w * 0.55);
  g.lineTo(w, w * 0.45);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = "#e8413c";
  g.beginPath();
  g.arc(0, w * 0.12, w * 0.17, 0, 7);
  g.fill();
  g.restore();
}

export function star(g: G, x: number, y: number, r: number, color: string, points = 8) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points;
    const q = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
  g.fill();
}

// ---------- Знахідки ----------

export function paintPickup(g: G, kind: ChapaevPickupKind, x: number, y: number, now = 0, scale = 1) {
  const r = CHAPAEV_FX.pickupR;
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.fillStyle = "rgba(15,5,25,0.3)";
  g.beginPath();
  g.ellipse(3, 12, r, r * 0.86, 0, 0, 7);
  g.fill();
  g.translate(0, -5 - 3 * Math.sin(now / 320 + x));
  g.fillStyle = { medkit: "#eafbe7", bomb: "#ffd9d2", armor: "#dfe9f7", gold: "#fff0b8" }[kind];
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(-r, -r, r * 2, r * 2, 16);
  g.fill();
  g.stroke();
  g.lineJoin = "round";
  g.lineCap = "round";
  if (kind === "medkit") {
    // Шашка, що повертається: стрілка вгору
    g.fillStyle = "#37b34a";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -20);
    g.lineTo(19, 0);
    g.lineTo(8, 0);
    g.lineTo(8, 19);
    g.lineTo(-8, 19);
    g.lineTo(-8, 0);
    g.lineTo(-19, 0);
    g.closePath();
    g.fill();
    g.stroke();
  } else if (kind === "bomb") {
    g.fillStyle = "#2b2736";
    g.lineWidth = 4;
    g.beginPath();
    g.arc(-3, 5, 15, 0, 7);
    g.fill();
    g.stroke();
    g.strokeStyle = "#8c6a35";
    g.beginPath();
    g.moveTo(8, -7);
    g.quadraticCurveTo(14, -19, 20, -14);
    g.stroke();
    star(g, 20, -15, 9, "#ff8a1f");
    g.fillStyle = "rgba(255,255,255,0.6)";
    g.beginPath();
    g.arc(-8, 0, 4, 0, 7);
    g.fill();
  } else if (kind === "armor") {
    g.fillStyle = "#5f86c4";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -21);
    g.lineTo(18, -14);
    g.quadraticCurveTo(18, 12, 0, 21);
    g.quadraticCurveTo(-18, 12, -18, -14);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = "#e8f0fb";
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(0, 10);
    g.moveTo(-9, -2);
    g.lineTo(9, -2);
    g.stroke();
  } else {
    g.fillStyle = "#f5b91f";
    g.lineWidth = 4;
    g.beginPath();
    g.arc(0, 0, 18, 0, 7);
    g.fill();
    g.stroke();
    star(g, 0, 1, 10, "#fff3c0", 5);
  }
  g.restore();
}

// ---------- Гармата, ядра, приціли ----------

/** Поміст від борту ящика до дошки: на ньому стоїть гармата */
export function paintPlank(g: G, x: number, y: number, home: number, len: number) {
  g.save();
  g.translate(x, y);
  g.rotate(home);
  g.fillStyle = "#7d5230";
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.beginPath();
  g.rect(-34, -36, len + 34, 72);
  g.fill();
  g.stroke();
  g.lineWidth = 3;
  for (let k = -8; k < len; k += 30) {
    g.beginPath();
    g.moveTo(k, -36);
    g.lineTo(k, 36);
    g.stroke();
  }
  g.restore();
}

/** Гармата на борту ящика; angle — куди дивиться дуло */
export function paintCannon(g: G, x: number, y: number, angle: number, color: string, scale = 1) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.fillStyle = "rgba(10,0,20,0.35)";
  g.beginPath();
  g.ellipse(4, 12, 44, 38, 0, 0, 7);
  g.fill();
  g.rotate(angle);
  g.strokeStyle = INK;
  g.lineWidth = 5;
  // Колеса
  g.fillStyle = "#8a5a2e";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.roundRect(-24, s * 27 - 8, 42, 16, 7);
    g.fill();
    g.stroke();
  }
  // Дуло
  g.fillStyle = "#4b4658";
  g.beginPath();
  g.moveTo(-34, -20);
  g.quadraticCurveTo(-46, 0, -34, 20);
  g.lineTo(46, 15);
  g.lineTo(46, -15);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = color;
  g.fillRect(-14, -18, 16, 36);
  g.strokeRect(-14, -18, 16, 36);
  g.fillStyle = "#2c2838";
  g.beginPath();
  g.roundRect(42, -20, 14, 40, 5);
  g.fill();
  g.stroke();
  g.restore();
}

export function paintBall(g: G, x: number, y: number, r: number, color: string, scale = 1) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.fillStyle = "rgba(15,5,25,0.32)";
  g.beginPath();
  g.arc(6, 14, r, 0, 7);
  g.fill();
  const body = g.createRadialGradient(-r * 0.35, -r * 0.4, 2, 0, 0, r);
  body.addColorStop(0, "#8a8499");
  body.addColorStop(1, "#2c2838");
  g.fillStyle = body;
  g.strokeStyle = color;
  g.lineWidth = 6;
  g.beginPath();
  g.arc(0, 0, r, 0, 7);
  g.fill();
  g.stroke();
  g.restore();
}

/** Приціл: стрілка завдовжки з розгін; locked — постріл уже не змінити */
export function paintAim(g: G, x: number, y: number, r: number, dx: number, dy: number, len: number, color: string, locked: boolean, now: number) {
  const a = Math.atan2(dy, dx);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const from = r + 8;
  const to = from + Math.max(26, len);
  g.lineCap = "round";
  g.lineJoin = "round";
  const line = (w: number, c: string) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(from, 0);
    g.lineTo(to - 14, 0);
    g.stroke();
  };
  if (!locked) {
    g.setLineDash([20, 20]);
    g.lineDashOffset = -(now / 14) % 40;
  }
  line(18, INK);
  line(10, color);
  g.setLineDash([]);
  g.fillStyle = color;
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(to + 20, 0);
  g.lineTo(to - 18, -24);
  g.lineTo(to - 9, 0);
  g.lineTo(to - 18, 24);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  g.strokeStyle = color;
  g.lineWidth = 7;
  g.setLineDash(locked ? [] : [14, 10]);
  g.beginPath();
  g.arc(x, y, r + 9, 0, 7);
  g.stroke();
  g.setLineDash([]);
}

/** Вітер: смуги, що женуться над дошкою */
export function paintWind(g: G, w: { x: number; y: number }, now: number) {
  g.save();
  g.beginPath();
  g.rect(0, 0, S, S);
  g.clip();
  g.translate(C, C);
  g.rotate(Math.atan2(w.y, w.x));
  g.lineCap = "round";
  for (let i = 0; i < 22; i++) {
    const speed = 0.5 + noise(i, 1) * 0.5;
    const x = ((noise(i, 2) * 1700 + now * speed) % 1700) - 850;
    const y = (noise(i, 3) - 0.5) * 1300;
    const len = 110 + noise(i, 4) * 130;
    const fade = g.createLinearGradient(x - len, 0, x, 0);
    fade.addColorStop(0, "rgba(255,255,255,0)");
    fade.addColorStop(1, "rgba(255,255,255,0.85)");
    g.strokeStyle = fade;
    g.lineWidth = 5 + noise(i, 5) * 4;
    g.beginPath();
    g.moveTo(x - len, y);
    g.bezierCurveTo(x - len * 0.6, y - 14, x - len * 0.3, y + 14, x, y);
    g.stroke();
  }
  g.restore();
}

/** Напис з обвідкою */
export function paintText(g: G, text: string, x: number, y: number, size: number, color: string) {
  g.font = `900 ${size}px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.strokeStyle = INK;
  g.lineWidth = size * 0.26;
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
}
