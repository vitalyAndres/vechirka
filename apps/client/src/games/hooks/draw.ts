/**
 * Малюнки «Рук-гаків»: товстий контур, пласкі фарби — як на обкладинках ігор.
 * Усе в метрах світу; локальні координати речі — від її центра, y униз.
 */
import { HOOKS, type HkScenery, type HkShape, type HkThing, type HkZone } from "@vechirka/shared";

type G = CanvasRenderingContext2D;
type Pt = [number, number];

export const INK = "#1b1035";
const W = HOOKS.w;
const H = HOOKS.h;
const LW = 0.11;
/** Верх підлоги */
const FLOOR = H - 1;

// ---------- Дрібні пензлі ----------

function edge(g: G, fill: string | null, lw = LW) {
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
function rr(g: G, x: number, y: number, w: number, h: number, r: number, fill: string | null, lw = LW) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  edge(g, fill, lw);
}
function pl(g: G, pts: Pt[], fill: string | null, lw = LW) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  edge(g, fill, lw);
}
function ci(g: G, x: number, y: number, r: number, fill: string | null, lw = LW) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  edge(g, fill, lw);
}
function el(g: G, x: number, y: number, rx: number, ry: number, fill: string | null, lw = LW, a = 0) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
  edge(g, fill, lw);
}
function ln(g: G, pts: Pt[], color = INK, w = LW) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineJoin = g.lineCap = "round";
  g.stroke();
}
/** Лінія з контуром: труби, пальці, троси */
function tube(g: G, pts: Pt[], color: string, w: number, lw = LW) {
  ln(g, pts, INK, w + lw * 2);
  ln(g, pts, color, w);
}
let font = `"Unbounded Variable","Rubik Variable",system-ui,sans-serif`;
export function setFont(f: string) {
  if (f) font = f;
}
export function label(g: G, text: string, x: number, y: number, size: number, fill = "#fff", outline: string | null = INK, align: CanvasTextAlign = "center") {
  g.font = `900 ${size}px ${font}`;
  g.textAlign = align;
  g.textBaseline = "middle";
  if (outline) {
    g.strokeStyle = outline;
    g.lineWidth = size * 0.26;
    g.lineJoin = "round";
    g.strokeText(text, x, y);
  }
  g.fillStyle = fill;
  g.fillText(text, x, y);
}
function face(g: G, x: number, y: number, s: number, mood: "ok" | "wow" = "ok") {
  for (const k of [-1, 1]) {
    ci(g, x + k * 0.22 * s, y, 0.075 * s, INK, 0);
    ci(g, x + k * 0.22 * s + 0.02 * s, y - 0.025 * s, 0.025 * s, "#fff", 0);
  }
  g.beginPath();
  if (mood === "wow") g.ellipse(x, y + 0.2 * s, 0.07 * s, 0.09 * s, 0, 0, Math.PI * 2);
  else g.arc(x, y + 0.08 * s, 0.12 * s, 0.2, Math.PI - 0.2);
  g.strokeStyle = INK;
  g.lineWidth = 0.05 * s;
  g.stroke();
}

export function bounds(shapes: HkShape[]) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const s of shapes) {
    const pts: Pt[] = "c" in s ? [[s.c[0] - s.c[2], s.c[1] - s.c[2]], [s.c[0] + s.c[2], s.c[1] + s.c[2]]] : s.p;
    for (const [x, y] of pts) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  }
  // y перевернуто: у полотна вниз
  return { x: x0, y: -y1, w: x1 - x0, h: y1 - y0 };
}

// ---------- Речі ----------

type Paint = (g: G, b: { x: number; y: number; w: number; h: number }, t: HkThing, now: number) => void;

const wood = (g: G, b: { x: number; y: number; w: number; h: number }, fill = "#d98b3a", grain = "#b56a28") => {
  rr(g, b.x, b.y, b.w, b.h, 0.12, fill);
  const long = b.w >= b.h;
  g.save();
  g.globalAlpha = 0.8;
  if (long) for (let i = 0; i < 2; i++) ln(g, [[b.x + b.w * (0.12 + i * 0.42), b.y + b.h * (0.35 + i * 0.3)], [b.x + b.w * (0.42 + i * 0.45), b.y + b.h * (0.35 + i * 0.3)]], grain, 0.07);
  else for (let i = 0; i < 2; i++) ln(g, [[b.x + b.w * (0.35 + i * 0.3), b.y + b.h * (0.12 + i * 0.4)], [b.x + b.w * (0.35 + i * 0.3), b.y + b.h * (0.42 + i * 0.44)]], grain, 0.07);
  g.restore();
};

const BINS = [
  { body: "#21a366", dark: "#0f6e41", icon: "🫙" },
  { body: "#2f7de1", dark: "#17509c", icon: "📰" },
  { body: "#a8683a", dark: "#6f3f1c", icon: "🐟" },
];
const STONES = ["#9aa3b5", "#aeb6c4", "#8590a6"];
const flower = (g: G, x: number, y: number, s: number, c: string) => {
  for (let i = 0; i < 5; i++) ci(g, x + Math.cos(i * 1.257) * s, y + Math.sin(i * 1.257) * s, s * 0.62, c, 0);
  ci(g, x, y, s * 0.5, "#ffd23f", 0);
};
const metal = (g: G, b: { x: number; w: number }, c = "#cfd6ea") => tube(g, [[b.x + 0.2, 0], [b.x + b.w - 0.2, 0]], c, 0.3);

export const PAINT: Record<string, Paint> = {
  // --- Двір і сміття
  shelf: (g, b) => {
    for (const x of [b.x + 1.2, b.x + b.w - 1.4]) pl(g, [[x, 0.2], [x + 0.3, 0.2], [x + 0.3, 1.9], [x, 1.9]], "#7d8597");
    wood(g, b);
  },
  lip: (g, b) => wood(g, b, "#c2762a"),
  bottle: (g) => {
    rr(g, -0.12, -0.75, 0.24, 0.5, 0.06, "#2f9e5b");
    rr(g, -0.275, -0.4, 0.55, 1.15, 0.16, "#45c47a");
    rr(g, -0.24, -0.05, 0.48, 0.42, 0.04, "#fff4df", 0.05);
    ln(g, [[-0.14, -0.28], [-0.14, -0.14]], "#c9f5da", 0.07);
  },
  jar: (g) => {
    rr(g, -0.475, -0.4, 0.95, 0.97, 0.2, "#a9e4ef");
    rr(g, -0.42, -0.58, 0.84, 0.24, 0.06, "#ff4d5e");
    ln(g, [[-0.3, -0.15], [-0.3, 0.25]], "#fff", 0.09);
  },
  bulb: (g) => {
    ci(g, 0, -0.08, 0.42, "#ffe27a");
    rr(g, -0.17, 0.26, 0.34, 0.24, 0.05, "#9aa3b5", 0.08);
    ln(g, [[-0.12, 0.05], [-0.04, -0.12], [0.04, 0.02], [0.12, -0.12]], "#c98a00", 0.06);
  },
  carton: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.06, "#d9a566");
    ln(g, [[0, b.y], [0, b.y + b.h * 0.45]], "#a8763b", 0.14);
    rr(g, b.x + 0.14, 0.12, 0.42, 0.22, 0.02, "#fff4df", 0.04);
  },
  news: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.08, "#f3eee2");
    rr(g, b.x + 0.12, b.y + 0.12, 0.4, 0.26, 0.02, "#9aa3b5", 0);
    for (const y of [-0.1, 0.03, 0.15]) ln(g, [[-0.1, y], [0.6, y]], "#6c6f80", 0.05);
  },
  roll: (g) => {
    ci(g, 0, 0, 0.53, "#fffaf0");
    ci(g, 0, 0, 0.34, null, 0.04);
    ci(g, 0, 0, 0.17, "#c9995c", 0.07);
  },
  fish: (g) => {
    ln(g, [[-0.35, 0], [0.5, 0]], INK, 0.24);
    for (const x of [-0.15, 0.08, 0.3]) ln(g, [[x, -0.24], [x, 0.24]], INK, 0.2);
    ln(g, [[-0.35, 0], [0.5, 0]], "#fff", 0.1);
    for (const x of [-0.15, 0.08, 0.3]) ln(g, [[x, -0.22], [x, 0.22]], "#fff", 0.08);
    pl(g, [[-0.72, 0], [-0.32, -0.28], [-0.26, 0.28]], "#fff", 0.09);
    pl(g, [[0.46, 0], [0.74, -0.26], [0.74, 0.26]], "#fff", 0.09);
    ci(g, -0.45, -0.02, 0.05, INK, 0);
  },
  banana: (g) => {
    for (const a of [-1, 0.1, 1.2]) {
      g.save();
      g.rotate(a);
      pl(g, [[-0.14, -0.1], [0.14, -0.1], [0.1, 0.5], [-0.06, 0.52]], "#ffd23f", 0.08);
      g.restore();
    }
    rr(g, -0.12, -0.48, 0.24, 0.46, 0.08, "#ffe27a", 0.08);
    ci(g, 0, -0.46, 0.08, "#6f3f1c", 0);
  },
  apple: (g) => {
    pl(g, [[-0.36, -0.36], [0.36, -0.36], [0.14, 0], [0.36, 0.36], [-0.36, 0.36], [-0.14, 0]], "#fff4df", 0.09);
    rr(g, -0.38, -0.44, 0.76, 0.2, 0.09, "#ff4d5e", 0.08);
    rr(g, -0.38, 0.26, 0.76, 0.18, 0.09, "#ff4d5e", 0.08);
    ln(g, [[0, -0.42], [0.1, -0.62]], "#6f3f1c", 0.08);
  },
  bin: (g, _b, t) => {
    const c = BINS[t.tint ?? 0];
    rr(g, -2.6, -3.2, 5.2, 3.2, 0.12, c.dark);
  },
  // --- Колодязь
  wellwall: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.08, "#8d93a8");
    for (let i = 1; i < b.h; i++) ln(g, [[b.x, b.y + i], [b.x + b.w, b.y + i]], "#626a80", 0.08);
    rr(g, b.x - 0.15, b.y - 0.1, b.w + 0.3, 0.4, 0.1, "#b9bfce");
  },
  duck: (g, _b, _t, now) => {
    const bob = Math.sin(now / 300) * 0.03;
    g.translate(0, bob);
    pl(g, [[-0.5, 0.05], [-1, -0.28], [-0.72, 0.3]], "#ffc21a");
    el(g, 0, 0.18, 0.72, 0.44, "#ffd23f");
    ci(g, 0.36, -0.42, 0.38, "#ffd23f");
    pl(g, [[0.68, -0.5], [1.08, -0.36], [0.68, -0.24]], "#ff8a2b", 0.09);
    ci(g, 0.46, -0.52, 0.07, INK, 0);
    g.beginPath();
    g.arc(-0.05, 0.12, 0.28, 0.1, 2.4);
    edge(g, null, 0.09);
  },
  stone: (g, _b, t) => {
    const s = t.shapes[0];
    if (!("p" in s)) return;
    pl(g, s.p.map(([x, y]): Pt => [x, -y]), STONES[t.tint ?? 0]);
    ln(g, [[-0.4, -0.35], [-0.05, -0.5], [0.2, -0.42]], "#dfe4ee", 0.1);
    ln(g, [[0.15, 0.2], [0.4, 0.35]], "#626a80", 0.07);
  },
  // --- Вежа
  pedestal: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.1, "#b9bfce");
    ln(g, [[b.x + 0.3, b.y + 0.18], [b.x + b.w - 0.3, b.y + 0.18]], "#fff", 0.07);
  },
  crate: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.1, "#d98b3a");
    ln(g, [[b.x + 0.2, b.y + 0.2], [b.x + b.w - 0.2, b.y + b.h - 0.2]], "#b56a28", 0.3);
    ln(g, [[b.x + b.w - 0.2, b.y + 0.2], [b.x + 0.2, b.y + b.h - 0.2]], "#b56a28", 0.3);
    rr(g, b.x + 0.14, b.y + 0.14, b.w - 0.28, b.h - 0.28, 0.05, null, 0.09);
  },
  fridge: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.28, "#e9f3f7");
    ln(g, [[b.x, b.y + b.h * 0.36], [b.x + b.w, b.y + b.h * 0.36]]);
    ln(g, [[b.x + 0.3, b.y + 0.45], [b.x + 0.3, b.y + 0.9]], INK, 0.15);
    ln(g, [[b.x + 0.3, b.y + 1.5], [b.x + 0.3, b.y + 2.2]], INK, 0.15);
    rr(g, 0.15, -0.1, 0.5, 0.36, 0.04, "#ffd23f", 0.05);
    ci(g, 0.45, 0.7, 0.13, "#ff4d5e", 0.05);
  },
  tv: (g, b) => {
    ln(g, [[-0.1, b.y], [-0.5, b.y - 0.5]], INK, 0.09);
    ln(g, [[0.1, b.y], [0.5, b.y - 0.5]], INK, 0.09);
    rr(g, b.x, b.y, b.w, b.h, 0.2, "#c2413f");
    rr(g, b.x + 0.2, b.y + 0.2, b.w - 0.85, b.h - 0.4, 0.16, "#7fe0d4", 0.08);
    face(g, b.x + 0.98, 0, 1);
    ci(g, b.x + b.w - 0.33, -0.35, 0.11, "#ffd23f", 0.06);
    ci(g, b.x + b.w - 0.33, 0.05, 0.11, "#ffd23f", 0.06);
  },
  mattress: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.32, "#f3eee2");
    for (let i = 0; i < 6; i++) ln(g, [[b.x + 0.5 + i * 0.76, b.y + 0.1], [b.x + 0.5 + i * 0.76, b.y + b.h - 0.1]], "#8fb8ff", 0.16);
    rr(g, b.x, b.y, b.w, b.h, 0.32, null);
  },
  books: (g, b) => {
    const c = ["#ff4d5e", "#3aa0ff", "#36cf6b"];
    const h = b.h / 3;
    c.forEach((f, i) => {
      rr(g, b.x + (i % 2) * 0.1, b.y + i * h, b.w - (i % 2) * 0.16, h, 0.06, f, 0.08);
      ln(g, [[b.x + 0.35, b.y + (i + 0.5) * h], [b.x + 0.75, b.y + (i + 0.5) * h]], "#fff4df", 0.08);
    });
  },
  suitcase: (g, b) => {
    rr(g, -0.4, b.y - 0.22, 0.8, 0.4, 0.12, null, 0.15);
    rr(g, b.x, b.y, b.w, b.h, 0.24, "#7a3fd0");
    for (const x of [b.x + 0.5, b.x + b.w - 0.66]) rr(g, x, b.y, 0.18, b.h, 0.02, "#ffc21a", 0.06);
    rr(g, -0.3, -0.25, 0.6, 0.42, 0.05, "#25d0c0", 0.06);
  },
  cactus: (g, b) => {
    rr(g, -0.3, b.y, 0.6, 1.1, 0.3, "#36b45c");
    tube(g, [[-0.28, -0.1], [-0.5, -0.12], [-0.5, -0.4]], "#36b45c", 0.18, 0.08);
    pl(g, [[-0.58, 0.18], [0.58, 0.18], [0.42, 0.85], [-0.42, 0.85]], "#e8713a");
    flower(g, 0.05, b.y + 0.02, 0.11, "#ff6fb5");
  },
  // --- Барабан
  drum: (g, _b, t) => {
    ci(g, 0, 0, 6.6, "rgba(190,225,255,.28)", 0);
    for (const s of t.shapes) if ("p" in s) pl(g, s.p.map(([x, y]): Pt => [x, -y]), "#aab4cc", 0.16);
    for (const s of t.shapes) if ("p" in s) pl(g, s.p.map(([x, y]): Pt => [x, -y]), "#dfe5f1", 0);
    for (let i = 0; i < 8; i++) ci(g, Math.cos(i * 0.785 + 0.2) * 6.5, Math.sin(i * 0.785 + 0.2) * 6.5, 0.13, "#ff8a2b", 0.06);
  },
  hamster: (g) => {
    ci(g, -0.34, -0.4, 0.16, "#e8a45a", 0.08);
    ci(g, 0.34, -0.4, 0.16, "#e8a45a", 0.08);
    ci(g, 0, 0, 0.53, "#f2b56b");
    el(g, 0, 0.2, 0.32, 0.24, "#fff4df", 0);
    face(g, 0, -0.06, 1, "wow");
    ci(g, -0.38, 0.12, 0.1, "#ff9aa8", 0);
    ci(g, 0.38, 0.12, 0.1, "#ff9aa8", 0);
  },
  cushion: (g, b) => {
    rr(g, b.x, b.y - 0.25, b.w, b.h + 0.25, 0.35, "#ff4d5e");
    for (let i = 1; i < 7; i++) ci(g, b.x + (i * b.w) / 7, 0, 0.09, "#ffd23f", 0.05);
  },
  // --- Вулиця
  house: (g, b) => {
    // Стіна за балконом — до самого верху
    rr(g, b.x + 1.1, b.y - 11.2, b.w + 1, 11.4, 0, "#f3cf9b");
    rr(g, b.x + 2, b.y - 3.6, 2.4, 3.6, 0.1, "#7fc4e8");
    ln(g, [[b.x + 3.2, b.y - 3.6], [b.x + 3.2, b.y]]);
    rr(g, b.x + 5.6, b.y - 3.4, 2.6, 2, 0.1, "#7fc4e8");
    ln(g, [[b.x + 6.9, b.y - 3.4], [b.x + 6.9, b.y - 1.4]]);
    // Пані Стефа чекає
    ci(g, b.x + 6.2, b.y - 1.95, 0.42, "#ffcfa3", 0.08);
    ci(g, b.x + 6.2, b.y - 2.42, 0.26, "#d8d8e4", 0.08);
    face(g, b.x + 6.2, b.y - 2, 0.8);
    rr(g, b.x + 5.3, b.y - 1.4, 3.2, 0.5, 0.08, "#c2762a");
    for (let i = 0; i < 4; i++) flower(g, b.x + 5.7 + i * 0.8, b.y - 1.55, 0.14, ["#ff4d5e", "#ff6fb5", "#fff", "#ff8a2b"][i]);
    // Нижні поверхи
    rr(g, b.x, b.y, b.w, b.h, 0, "#e9b872");
    for (let r = 0; r < 2; r++)
      for (let c = 0; c < 3; c++) {
        if (r === 1 && c === 1) continue;
        rr(g, b.x + 1 + c * 3, b.y + 0.8 + r * 2.8, 1.7, 1.7, 0.08, c === 0 && r === 0 ? "#ffe27a" : "#5c86b8");
        ln(g, [[b.x + 1.85 + c * 3, b.y + 0.8 + r * 2.8], [b.x + 1.85 + c * 3, b.y + 2.5 + r * 2.8]]);
      }
    rr(g, b.x + 3.9, b.y + 3.4, 1.9, 3, 0.1, "#8c4a2b");
    ci(g, b.x + 5.4, b.y + 5, 0.1, "#ffd23f", 0.05);
    rr(g, b.x - 0.3, b.y - 0.02, b.w + 0.5, 0.35, 0.05, "#c98a4b");
  },
  rail: (g, b) => rr(g, b.x, b.y - 0.05, b.w, b.h + 0.05, 0.1, "#3b3f58"),
  tree: (g) => {
    rr(g, -0.4, -4.2, 0.8, 4.2, 0.12, "#8c5a2b");
    for (const [x, y, r] of [[-1.2, -4.6, 1.35], [1.2, -4.6, 1.35], [0, -5.6, 1.75]] as const) ci(g, x, y, r, "#2f9e5b");
    for (const [x, y, r] of [[-1.2, -4.6, 1.28], [1.2, -4.6, 1.28], [0, -5.6, 1.68], [0, -4.6, 1.2]] as const) ci(g, x, y, r, "#45b86d", 0);
    ln(g, [[-0.9, -6.1], [-0.4, -6.6], [0.2, -6.7]], "#8be3a8", 0.16);
  },
  piano: (g, b) => {
    for (const x of [b.x + 0.3, b.x + b.w - 0.5]) ci(g, x + 0.1, b.y + b.h - 0.12, 0.16, "#ffc21a", 0.07);
    rr(g, b.x, b.y, b.w, b.h - 0.2, 0.16, "#3a2f5b");
    rr(g, b.x + 0.25, b.y + 0.22, b.w - 0.5, 0.75, 0.08, "#54457f", 0.07);
    ln(g, [[b.x + 0.5, b.y + 0.4], [b.x + 1.6, b.y + 0.4]], "#8f7fc4", 0.09);
    rr(g, b.x - 0.05, b.y + 1.25, b.w + 0.1, 0.5, 0.05, "#fff");
    for (let i = 1; i < 14; i++) ln(g, [[b.x + (i * b.w) / 14, b.y + 1.28], [b.x + (i * b.w) / 14, b.y + 1.72]], "#9a93b8", 0.05);
    for (const i of [1, 2, 4, 5, 6, 8, 9, 11, 12, 13]) rr(g, b.x + (i * b.w) / 14 - 0.08, b.y + 1.27, 0.16, 0.28, 0.02, INK, 0);
  },
  // --- Кухня
  counter: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.08, "#25a99c");
    rr(g, b.x - 0.25, b.y - 0.02, b.w + 0.5, 0.4, 0.08, "#fff4df");
    rr(g, b.x + 0.3, b.y + 0.8, b.w - 0.6, b.h - 1.2, 0.08, "#2fc4b5", 0.08);
    ci(g, b.x + 0.6, b.y + 2, 0.12, "#ffd23f", 0.06);
  },
  table: (g, b) => {
    for (const x of [b.x + 0.7, b.x + b.w - 1.1]) rr(g, x, b.y + 0.3, 0.45, FLOOR - (H - 4.6) - 0.1, 0.05, "#a8683a");
    rr(g, b.x, b.y, b.w, b.h, 0.1, "#fff");
    // Рушник із вишивкою
    pl(g, [[b.x + 2.4, b.y + 0.02], [b.x + 5.4, b.y + 0.02], [b.x + 5.4, b.y + 1.5], [b.x + 2.4, b.y + 1.5]], "#fff", 0.08);
    for (let i = 0; i < 5; i++) {
      const x = b.x + 2.75 + i * 0.58;
      pl(g, [[x, b.y + 0.8], [x + 0.2, b.y + 1.02], [x, b.y + 1.24], [x - 0.2, b.y + 1.02]], i % 2 ? INK : "#e0283c", 0);
    }
  },
  pot: (g) => {
    tube(g, [[-2, -1.85], [-2.62, -1.85]], "#ff8a2b", 0.3);
    tube(g, [[2, -1.85], [2.62, -1.85]], "#ff8a2b", 0.3);
    rr(g, -2, -2.5, 4, 2.5, 0.25, "#5a2230");
  },
  dumpling: (g) => {
    g.beginPath();
    g.arc(0, 0.12, 0.38, Math.PI, 0);
    g.quadraticCurveTo(0, 0.42, -0.38, 0.12);
    edge(g, "#fff1d0", 0.08);
    for (const x of [-0.2, 0, 0.2]) ln(g, [[x, 0.08], [x, 0.2]], "#d9b67a", 0.05);
  },
  // --- Ваги
  post: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.1, "#c98a1a");
    rr(g, b.x - 1, b.y + b.h - 0.5, b.w + 2, 0.5, 0.12, "#e0a52a");
    ci(g, 0, b.y - 0.05, 0.45, "#ffd23f");
  },
  beam: (g) => {
    rr(g, -4.4, -0.16, 8.8, 0.32, 0.1, "#ffc21a");
    for (const s of [-1, 1]) {
      pl(g, [[s * 7 - 3.05, -1.3], [s * 7 - 2.7, -1.3], [s * 7 - 2.7, -0.2], [s * 7 + 2.7, -0.2], [s * 7 + 2.7, -1.3], [s * 7 + 3.05, -1.3], [s * 7 + 2.6, 0.32], [s * 7 - 2.6, 0.32]], "#e9b13a");
    }
    ci(g, 0, 0, 0.26, "#fff4df", 0.09);
  },
  pillow: (g, b) => {
    g.beginPath();
    g.moveTo(b.x, b.y);
    g.quadraticCurveTo(0, b.y + 0.22, b.x + b.w, b.y);
    g.quadraticCurveTo(b.x + b.w - 0.18, 0, b.x + b.w, b.y + b.h);
    g.quadraticCurveTo(0, b.y + b.h - 0.22, b.x, b.y + b.h);
    g.quadraticCurveTo(b.x + 0.18, 0, b.x, b.y);
    edge(g, "#ffb3cf");
  },
  nail: (g, b) => {
    pl(g, [[-0.16, b.y + 0.2], [0.16, b.y + 0.2], [0.13, b.y + b.h - 0.35], [0, b.y + b.h], [-0.13, b.y + b.h - 0.35]], "#aab4cc");
    rr(g, b.x, b.y, b.w, 0.28, 0.08, "#dfe5f1");
  },
  kettle: (g) => {
    g.beginPath();
    g.arc(0, -0.45, 0.32, 0, Math.PI * 2);
    edge(g, null, 0.2);
    ci(g, 0, 0.12, 0.68, "#3b3f58");
    ln(g, [[-0.4, -0.05], [-0.25, -0.28]], "#8d93a8", 0.1);
  },
  iron: (g, b) => {
    tube(g, [[-0.5, -0.1], [-0.4, -0.45], [0.35, -0.45], [0.45, -0.1]], "#1c55c4", 0.18, 0.08);
    pl(g, [[b.x, b.y + b.h], [b.x + 0.3, -0.05], [0.5, -0.05], [b.x + b.w, b.y + b.h]], "#3aa0ff");
    rr(g, b.x, b.y + b.h - 0.22, b.w, 0.22, 0.05, "#dfe5f1", 0.08);
  },
  bear: (g) => {
    for (const s of [-1, 1]) {
      ci(g, s * 0.38, -0.62, 0.19, "#a8683a", 0.08);
      ci(g, s * 0.5, 0.18, 0.18, "#a8683a", 0.08);
      ci(g, s * 0.34, 0.6, 0.22, "#a8683a", 0.08);
    }
    el(g, 0, 0.26, 0.48, 0.46, "#b97a48", 0.09);
    ci(g, 0, -0.3, 0.46, "#b97a48", 0.09);
    el(g, 0, -0.16, 0.2, 0.15, "#ffe2bd", 0);
    face(g, 0, -0.32, 0.8);
  },
  brick: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.06, "#d9583b");
    for (const x of [-0.45, 0.15, 0.55]) ci(g, x, 0.02, 0.1, "#a83d25", 0);
  },
  cake: (g, b) => {
    rr(g, b.x, b.y + 0.35, b.w, b.h - 0.35, 0.1, "#ffcf9b");
    rr(g, b.x, b.y + 0.2, b.w, 0.38, 0.16, "#ff6fb5");
    ln(g, [[b.x + 0.1, b.y + 0.88], [b.x + b.w - 0.1, b.y + 0.88]], "#a8683a", 0.1);
    ci(g, 0, b.y + 0.08, 0.15, "#ff4d5e", 0.07);
  },
  // --- Майстерня
  ledge: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.05, "#6b7390");
    rr(g, b.x - 0.05, b.y, b.w + 0.1, 0.4, 0.05, "#98a1bd");
    for (let i = 0; i < b.w - 1; i += 2) ln(g, [[b.x + 0.7 + i, b.y + 1.2], [b.x + 1.5 + i, b.y + 2.2]], "#565e78", 0.1);
  },
  terminal: (g, b, t) => {
    if (t.tint === 0) {
      rr(g, b.x - 0.5, b.y - 1.6, 1.3, 2.3, 0.12, "#21a366");
      rr(g, b.x - 0.3, b.y - 1.8, 0.35, 0.25, 0.04, "#dfe5f1", 0.07);
      rr(g, b.x + 0.25, b.y - 1.8, 0.35, 0.25, 0.04, "#dfe5f1", 0.07);
      label(g, "⚡", b.x + 0.14, b.y - 0.5, 0.9, "#ffd23f");
    }
    rr(g, b.x, b.y, b.w, b.h, 0.1, "#ff8a2b");
    for (let i = 0; i < 4; i++) ln(g, [[b.x + 0.3 + i * 0.4, b.y + 0.15], [b.x + 0.3 + i * 0.4, b.y + b.h - 0.15]], "#b8540c", 0.08);
  },
  pipe: (g, b) => {
    metal(g, b, "#9aa3b5");
    for (const x of [b.x + 0.35, b.x + b.w - 0.35]) rr(g, x - 0.18, -0.28, 0.36, 0.56, 0.06, "#7d8597", 0.08);
  },
  spoon: (g, b) => {
    metal(g, { x: b.x + 1, w: b.w - 1 }, "#e8ecf6");
    el(g, b.x + 0.75, 0, 0.75, 0.34, "#cfd6ea");
    el(g, b.x + 0.72, 0.02, 0.46, 0.18, "#aab4cc", 0);
  },
  fork: (g, b) => {
    metal(g, { x: b.x + 1.2, w: b.w - 1.2 }, "#e8ecf6");
    for (const y of [-0.24, 0, 0.24]) tube(g, [[b.x + 0.12, y], [b.x + 1.2, y]], "#e8ecf6", 0.1, 0.07);
    rr(g, b.x + 1, -0.34, 0.45, 0.68, 0.14, "#cfd6ea");
  },
  saw: (g, b) => {
    const pts: Pt[] = [[b.x + 1.2, -0.2], [b.x + b.w, -0.12], [b.x + b.w, 0.14]];
    for (let x = b.x + b.w - 0.2; x > b.x + 1.2; x -= 0.3) pts.push([x, 0.32], [x - 0.15, 0.14]);
    pl(g, pts, "#dfe5f1", 0.09);
    rr(g, b.x, -0.36, 1.35, 0.72, 0.26, "#ff4d5e");
    rr(g, b.x + 0.35, -0.13, 0.6, 0.26, 0.12, "#7a1523", 0.05);
  },
  crowbar: (g, b) => {
    tube(g, [[b.x + 0.12, -0.22], [b.x + 0.5, 0.02], [b.x + b.w - 0.15, 0.02]], "#e0283c", 0.26);
    ln(g, [[b.x + 1.2, -0.05], [b.x + 3, -0.05]], "#ff8f9a", 0.07);
  },
  // --- Рогатка й бегемот
  slingpost: (g) => {
    tube(g, [[0, 0], [0, -3.2]], "#a8683a", 0.62);
    tube(g, [[-1.05, -5.7], [-0.9, -4.2], [0, -3.2], [0.9, -4.2], [1.05, -5.7]], "#a8683a", 0.5);
    ln(g, [[-0.12, -0.4], [-0.12, -2.8]], "#d9a566", 0.1);
    for (const s of [-1, 1]) rr(g, s * 1.05 - 0.3, -5.5, 0.6, 0.28, 0.05, "#ff4d5e", 0.07);
  },
  hippo: (g, _b, _t, now) => {
    const blink = now % 3400 < 130;
    // Тулуб: паща їздить угору-вниз, а живіт до самої землі
    rr(g, -1.2, 0.6, 8, 14, 1.4, "#7d6cc6");
    el(g, 1.6, 5.4, 1.6, 3, "#a99be6", 0);
    // Голова: верхня щелепа задрана, пащека відкрита вгору
    rr(g, 1.9, -5.6, 4.6, 7.2, 1.3, "#8f7fd6");
    ci(g, 3.3, -5.7, 0.4, "#8f7fd6");
    ci(g, 5.1, -5.7, 0.4, "#8f7fd6");
    rr(g, 1.95, -4.7, 1, 4.9, 0.4, "#ff8fa3");
    ci(g, 4.1, -3.9, 0.52, "#fff");
    if (blink) ln(g, [[3.7, -3.9], [4.5, -3.9]], INK, 0.13);
    else ci(g, 3.95, -3.85, 0.22, INK, 0);
    rr(g, -2.95, -0.5, 6, 0.6, 0.2, "#ff8fa3", 0);
  },
  melon: (g, _b, _t) => {
    ci(g, 0, 0, 1.05, "#2f9e5b");
    g.save();
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    g.clip();
    for (const x of [-0.75, -0.25, 0.25, 0.75]) ln(g, [[x * 1.1, -1.1], [x * 0.8 + 0.12, -0.4], [x * 1.1 - 0.1, 0.2], [x, 1.1]], "#125c33", 0.2);
    g.restore();
    ln(g, [[-0.6, -0.5], [-0.3, -0.78]], "#b8f0c9", 0.13);
    ci(g, 0, 0, 1.05, null);
  },
  // --- Диван
  wall: (g, b) => {
    g.save();
    rr(g, b.x, b.y, b.w, b.h, 0, "#a4523a", 0);
    g.clip();
    for (let y = 0, r = 0; y < b.h; y += 0.6, r++)
      for (let x = r % 2 ? -0.7 : 0; x < b.w; x += 1.4) rr(g, b.x + x, b.y + y, 1.4, 0.6, 0.04, r % 3 ? "#c56a4a" : "#b95e40", 0.06);
    g.restore();
    rr(g, b.x, b.y, b.w, b.h, 0.02, null, 0.16);
  },
  sofa: (g) => {
    rr(g, -2.7, -1.25, 5.4, 1.2, 0.35, "#e85d4e");
    rr(g, -2.7, -0.15, 5.4, 0.85, 0.15, "#ff7a66");
    ln(g, [[0, -1.1], [0, 0.05]], "#b83d30", 0.09);
    for (const s of [-1, 1]) {
      rr(g, s * 2.4 - 0.32, -0.78, 0.64, 1.5, 0.28, "#ff8f7d");
      rr(g, s * 2.2 - 0.14, 0.66, 0.28, 0.16, 0.03, "#6f3f1c", 0.07);
      ci(g, s * 1.2, -0.62, 0.08, "#b83d30", 0);
    }
  },
  // --- Вівці
  cliff: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.05, "#a8683a");
    for (let i = 0; i < Math.floor((b.w * b.h) / 5); i++) ci(g, b.x + 0.5 + ((i * 2.7) % Math.max(0.6, b.w - 1)), b.y + 1.3 + ((i * 1.9) % Math.max(0.6, b.h - 1.8)), 0.16 + (i % 3) * 0.06, "#8a5028", 0);
    g.beginPath();
    g.moveTo(b.x - 0.08, b.y);
    g.lineTo(b.x + b.w + 0.08, b.y);
    g.lineTo(b.x + b.w + 0.08, b.y + 0.5);
    const n = Math.max(2, Math.round(b.w / 0.9));
    for (let i = n; i > 0; i--) g.quadraticCurveTo(b.x + ((i - 0.5) * b.w) / n, b.y + 1, b.x + ((i - 1) * b.w) / n - (i === 1 ? 0.08 : 0), b.y + 0.5);
    g.closePath();
    edge(g, "#59b85a");
  },
  plank: (g, b) => {
    wood(g, b, "#e2a24f", "#b56a28");
    for (const x of [b.x + 0.35, b.x + b.w - 0.35]) ci(g, x, 0, 0.07, "#6f3f1c", 0);
  },
  sheep: (g, _b, _t, now) => {
    const step = Math.sin(now / 110);
    for (const [x, k] of [[-0.35, 1], [-0.1, -1], [0.2, 1], [0.42, -1]] as const) ln(g, [[x, 0.35], [x + step * k * 0.09, 0.68]], INK, 0.15);
    for (const [x, y, r] of [[-0.45, -0.05, 0.34], [-0.15, -0.35, 0.36], [0.25, -0.32, 0.34], [0.35, 0.1, 0.34], [-0.1, 0.2, 0.4]] as const) ci(g, x, y, r, "#fff", 0.16);
    for (const [x, y, r] of [[-0.45, -0.05, 0.34], [-0.15, -0.35, 0.36], [0.25, -0.32, 0.34], [0.35, 0.1, 0.34], [-0.1, 0.2, 0.4], [0, -0.05, 0.4]] as const) ci(g, x, y, r, "#fffaf0", 0);
    el(g, 0.72, -0.18, 0.27, 0.32, "#3b3350", 0.07);
    pl(g, [[0.52, -0.35], [0.3, -0.42], [0.46, -0.2]], "#3b3350", 0.05);
    ci(g, 0.78, -0.24, 0.085, "#fff", 0);
    ci(g, 0.81, -0.23, 0.045, INK, 0);
  },
  // --- Сарай
  slab: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.08, "#8d93a8");
    for (let i = 0; i < 6; i++) ln(g, [[b.x + 0.5 + i, b.y + 0.7 + (i % 3)], [b.x + 1 + i, b.y + 1.1 + (i % 3)]], "#6b7390", 0.1);
    rr(g, b.x - 0.15, b.y, b.w + 0.3, 0.35, 0.05, "#b9bfce");
  },
  ball: (g) => {
    rr(g, -0.32, -1.75, 0.64, 0.5, 0.12, "#7d8597");
    ci(g, 0, 0, 1.45, "#3b3f58");
    ln(g, [[-0.9, -0.55], [-0.5, -0.98]], "#8d93a8", 0.18);
    face(g, 0.1, 0.1, 2);
    ln(g, [[-0.6, -0.35], [-0.12, -0.15]], INK, 0.14);
    ln(g, [[0.8, -0.35], [0.32, -0.15]], INK, 0.14);
  },
  hut: (g, b, t) => {
    wood(g, b, t.tint ? "#b98352" : "#c9925e", "#8a5a30");
    if (t.id % 5 === 0) {
      rr(g, -0.45, -0.45, 0.9, 0.9, 0.05, "#5c86b8", 0.09);
      ln(g, [[0, -0.45], [0, 0.45]], INK, 0.07);
      ln(g, [[-0.45, 0], [0.45, 0]], INK, 0.07);
    }
  },
  roof: (g, b) => {
    rr(g, b.x, b.y, b.w, b.h, 0.08, "#c2413f");
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      g.beginPath();
      g.arc(b.x + 0.28 + c * 0.56, b.y + 0.3 + r * 0.5, 0.28, 0, Math.PI);
      edge(g, null, 0.07);
    }
  },
};

/** Передня стінка: вона поверх того, що всередині */
export const FRONT: Record<string, Paint> = {
  bin: (g, _b, t) => {
    const c = BINS[t.tint ?? 0];
    rr(g, -2.6, -2.35, 5.2, 2.35, 0.14, c.body);
    rr(g, -2.75, -3.35, 5.5, 0.42, 0.12, c.body);
    rr(g, -2.1, -1.75, 4.2, 1.15, 0.14, "#fff4df", 0.08);
    label(g, t.label ?? "", 0, -1.15, (t.label?.length ?? 0) > 6 ? 0.52 : 0.66, INK, null);
  },
  pot: (g) => {
    rr(g, -2, -1.45, 4, 1.45, 0.25, "#e0283c");
    for (const x of [-1.2, 0, 1.2]) flower(g, x, -0.72, 0.2, "#fff");
    rr(g, -2.1, -2.62, 0.45, 2.3, 0.14, "#e0283c", 0.09);
    rr(g, 1.65, -2.62, 0.45, 2.3, 0.14, "#e0283c", 0.09);
  },
  hippo: (g) => {
    rr(g, -3.1, -0.1, 7.6, 1.7, 0.7, "#8f7fd6");
    rr(g, -2.95, -0.75, 0.6, 0.8, 0.14, "#fff");
    rr(g, 1.3, -0.6, 0.5, 0.65, 0.14, "#fff");
    ln(g, [[-2, 0.85], [0.6, 0.95]], "#6d5cb8", 0.14);
    ci(g, 3.1, -4.9, 0.12, INK, 0);
  },
};

// ---------- Тло ----------

const cloud = (g: G, x: number, y: number, s: number, c = "#fff") => {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  for (const [a, b, r] of [[-1.1, 0.1, 0.6], [0, -0.3, 0.9], [1.1, 0.05, 0.7]] as const) ci(g, a, b, r, c, 0);
  rr(g, -1.7, 0, 3.5, 0.7, 0.35, c, 0);
  g.restore();
};
const sky = (g: G, a: string, b: string) => {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, a);
  gr.addColorStop(1, b);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
};

const BACK: Record<HkScenery, (g: G) => void> = {
  street: (g) => {
    sky(g, "#5fb4ea", "#ffe3b8");
    cloud(g, 5, 3, 1.1);
    cloud(g, 17, 2, 0.8);
    ci(g, 27, 3, 1.4, "#fff3c4", 0);
    const c = ["#d9a7c7", "#b8c3e8", "#e6b89c", "#c3b1e1", "#a9cbd6"];
    let x = -0.5;
    c.forEach((f, i) => {
      const h = 6 + ((i * 3.7) % 4);
      rr(g, x, FLOOR - h, 4.6, h, 0, f, 0);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) rr(g, x + 0.6 + k * 1.3, FLOOR - h + 0.9 + r * 1.8, 0.75, 1, 0.05, (i + r + k) % 3 ? "rgba(255,255,255,.45)" : "#ffe27a", 0);
      x += 4.8;
    });
    // Дроти з голубами
    g.beginPath();
    g.moveTo(0, 4.6);
    g.quadraticCurveTo(12, 7, 24, 4.4);
    g.strokeStyle = "rgba(27,16,53,.5)";
    g.lineWidth = 0.06;
    g.stroke();
    for (const [px, py] of [[7.6, 5.55], [8.5, 5.62], [15.6, 5.55]]) {
      el(g, px, py, 0.3, 0.2, "#6b7390", 0);
      ci(g, px + 0.24, py - 0.18, 0.13, "#6b7390", 0);
    }
    rr(g, 0, FLOOR - 0.25, W, 0.3, 0, "rgba(27,16,53,.12)", 0);
  },
  yard: (g) => {
    sky(g, "#8bd3f7", "#dff3e4");
    cloud(g, 4.5, 2.6, 1);
    cloud(g, 24, 3.6, 1.3);
    for (const [x, h, c] of [[0, 7.5, "#cfd8e6"], [9, 9, "#c4cfe0"], [20, 8, "#cfd8e6"]] as const) {
      rr(g, x, FLOOR - h, 8.4, h, 0, c, 0);
      for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) rr(g, x + 0.7 + k * 1.5, FLOOR - h + 0.8 + r * 1.6, 0.8, 0.9, 0.05, (r * 2 + k) % 4 ? "rgba(255,255,255,.55)" : "#ffe9a3", 0);
    }
    // Білизна на мотузці
    ln(g, [[10.5, 5.6], [22, 5.3]], "rgba(27,16,53,.45)", 0.07);
    ["#ff9aa8", "#fff", "#8fb8ff", "#ffe27a"].forEach((c, i) => pl(g, [[11.6 + i * 2.6, 5.6], [13.3 + i * 2.6, 5.56], [13.2 + i * 2.6, 7.2 - (i % 2) * 0.5], [11.7 + i * 2.6, 7.2 - (i % 2) * 0.5]], c, 0));
    for (let x = 0; x < W; x += 1.05) pl(g, [[x + 0.05, FLOOR], [x + 0.05, FLOOR - 2.3], [x + 0.5, FLOOR - 2.75], [x + 0.95, FLOOR - 2.3], [x + 0.95, FLOOR]], "#c9a37a", 0);
    rr(g, 0, FLOOR - 1.9, W, 0.28, 0, "#a8835c", 0);
  },
  kitchen: (g) => {
    sky(g, "#fdeecb", "#f7dca3");
    for (let y = 9; y < FLOOR; y += 1.35) for (let x = 0; x < W; x += 1.35) rr(g, x + 0.05, y + 0.05, 1.25, 1.25, 0.1, (Math.round(x / 1.35) + Math.round(y / 1.35)) % 5 ? "#fff8ea" : "#bfe6d8", 0);
    rr(g, 15.2, 2, 6, 5.2, 0.15, "#fff");
    rr(g, 15.6, 2.4, 5.2, 4.4, 0.08, "#9fdcf5", 0.08);
    cloud(g, 17.3, 4.2, 0.5);
    ln(g, [[18.2, 2.4], [18.2, 6.8]], "#fff", 0.3);
    for (const s of [0, 1]) pl(g, [[s ? 21.3 : 15.1, 1.7], [s ? 18.8 : 17.6, 1.7], [s ? 20.4 : 16, 5], [s ? 21.4 : 15, 7]], "#ff8fa3", 0.08);
    rr(g, 1.5, 5.6, 9.5, 0.4, 0.05, "#c2762a");
    ["#ff4d5e", "#ffc21a", "#7bc96f", "#c9925e", "#8f7fd6"].forEach((c, i) => {
      rr(g, 2 + i * 1.8, 4, 1.25, 1.6, 0.2, c, 0.09);
      rr(g, 1.95 + i * 1.8, 3.75, 1.35, 0.35, 0.08, "#fff4df", 0.08);
    });
    // Рушник над столом
    rr(g, 25, 2.2, 3.4, 4.8, 0.05, "#fff", 0.08);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) pl(g, [[25.5 + i * 0.6, 5.2 + r * 0.8], [25.75 + i * 0.6, 5.5 + r * 0.8], [25.5 + i * 0.6, 5.8 + r * 0.8], [25.25 + i * 0.6, 5.5 + r * 0.8]], (i + r) % 2 ? INK : "#e0283c", 0);
  },
  farm: (g) => {
    sky(g, "#7fd0f7", "#fff2c9");
    ci(g, 26.5, 3.4, 1.7, "#ffd23f", 0);
    cloud(g, 6, 3, 1.2);
    cloud(g, 18, 4.4, 0.8);
    const hill = (y: number, a: number, k: number, c: string) => {
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 0.5) g.lineTo(x, y + Math.sin(x * k + a) * 1.3);
      g.lineTo(W, H);
      g.closePath();
      edge(g, c, 0);
    };
    hill(11, 0.5, 0.22, "#a6d98a");
    hill(13, 2.4, 0.3, "#86c96b");
    // Хатка й копиці
    rr(g, 3, 9.7, 3.2, 2.4, 0.05, "#fffaf0", 0.08);
    pl(g, [[2.5, 9.9], [4.6, 8], [6.7, 9.9]], "#e0a52a", 0.08);
    rr(g, 4.1, 10.5, 0.9, 0.9, 0.05, "#5c86b8", 0.07);
    for (const [x, s] of [[24, 1], [27.6, 0.75]]) {
      g.beginPath();
      g.ellipse(x, 13.4, 1.7 * s, 1.9 * s, 0, Math.PI, 0);
      g.closePath();
      edge(g, "#f0c04a", 0.08);
    }
    for (let i = 0; i < 9; i++) flower(g, 1.2 + i * 3.6, 15.2 + (i % 3) * 0.5, 0.13, i % 2 ? "#ff4d5e" : "#fff");
  },
  lab: (g) => {
    sky(g, "#2d5b73", "#3f7c8f");
    for (let y = 0.7; y < FLOOR; y += 0.9) for (let x = 0.6; x < W; x += 0.9) ci(g, x, y, 0.06, "rgba(0,0,0,.22)", 0);
    // Інструмент на стіні
    g.save();
    g.globalAlpha = 0.5;
    for (const [x, y, a] of [[4, 3.4, 0.3], [10.5, 3, -0.4], [22, 3.2, 0.2], [28, 3.4, -0.3]] as const) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      rr(g, -0.14, -0.6, 0.28, 2.4, 0.1, "#ffc21a", 0);
      rr(g, -0.7, -1.1, 1.4, 0.65, 0.12, "#cfd6ea", 0);
      g.restore();
    }
    g.restore();
    rr(g, 13.2, 1.4, 5.6, 2.6, 0.2, "#1f4354", 0.1);
    label(g, "ВСЕ ПІД КОНТРОЛЕМ", 16, 2.35, 0.36, "#9fe6d8", null);
    label(g, "(майже)", 16, 3.1, 0.34, "#ffc21a", null);
  },
  room: (g) => {
    sky(g, "#6f5aa8", "#7d67b5");
    for (let x = 0; x < W; x += 2) rr(g, x, 0, 1, H, 0, "rgba(255,255,255,.06)", 0);
    for (let y = 1; y < 12; y += 2.4) for (let x = 1.5; x < W; x += 4) flower(g, x + ((y * 5) % 4), y, 0.13, "rgba(255,255,255,.16)");
    rr(g, 0, 13.4, W, 3.7, 0, "#57458a", 0);
    rr(g, 0, 13.2, W, 0.35, 0, "#8f7cc8", 0);
    // Портрет предка
    rr(g, 2.6, 2.4, 3.4, 4.2, 0.1, "#ffc21a", 0.1);
    rr(g, 3, 2.8, 2.6, 3.4, 0.05, "#bfe6d8", 0.07);
    ci(g, 4.3, 4.4, 0.72, "#ffcfa3", 0.08);
    pl(g, [[3.3, 6.2], [3.6, 5.3], [5, 5.3], [5.3, 6.2]], "#3b3f58", 0.08);
    face(g, 4.3, 4.3, 1.3);
    ln(g, [[4, 4.72], [4.3, 4.6], [4.6, 4.72]], INK, 0.16);
  },
};

const GROUND: Record<HkScenery, [string, string]> = {
  street: ["#9097ad", "#b9bfce"],
  yard: ["#8b8f86", "#a9ad9f"],
  kitchen: ["#b5553c", "#d9775a"],
  farm: ["#6fae4e", "#8cc865"],
  lab: ["#3c4560", "#59637f"],
  room: ["#9c5f2e", "#c07c42"],
};

export function paintBackdrop(g: G, s: HkScenery) {
  BACK[s](g);
  const [a, b] = GROUND[s];
  g.fillStyle = a;
  g.fillRect(0, FLOOR, W, 1);
  g.fillStyle = b;
  g.fillRect(0, FLOOR, W, 0.28);
  g.fillStyle = "rgba(27,16,53,.18)";
  for (let x = 0; x < W; x += 2.2) g.fillRect(x, FLOOR + 0.28, 0.07, 0.72);
  ln(g, [[0, FLOOR], [W, FLOOR]], INK, 0.12);
}

/** Прірва між берегами: темна, щоб було видно, куди не треба */
export function paintPit(g: G, x0: number, x1: number, top: number) {
  const gr = g.createLinearGradient(0, H - top, 0, H);
  gr.addColorStop(0, "#8a5028");
  gr.addColorStop(1, "#2e1a2b");
  g.fillStyle = gr;
  g.fillRect(x0, H - top, x1 - x0, top);
}

export function paintThing(g: G, t: HkThing, x: number, y: number, a: number, now: number, set: Record<string, Paint> = PAINT) {
  const paint = set[t.look];
  if (!paint) return;
  g.save();
  g.translate(x, H - y);
  g.rotate(-a);
  paint(g, bounds(t.shapes), t, now);
  g.restore();
}

/** Число на речі — завжди догори ногами вниз */
export function paintKg(g: G, t: HkThing, x: number, y: number) {
  ci(g, x, H - y, 0.42, "#fff", 0.08);
  label(g, t.label!, x, H - y + 0.03, 0.5, INK, null);
}

// ---------- Зони ----------

export function paintZone(g: G, z: HkZone, now: number, level?: number) {
  const [x0, y0, x1, y1] = z.r;
  const [x, y, w, h] = [x0, H - y1, x1 - x0, y1 - y0];
  if (z.kind === "goal") {
    g.save();
    g.globalAlpha = 0.18 + Math.sin(now / 400) * 0.06;
    rr(g, x, y, w, h, 0.3, "#ffd23f", 0);
    g.globalAlpha = 1;
    g.setLineDash([0.5, 0.35]);
    g.lineDashOffset = -now / 900;
    g.beginPath();
    g.roundRect(x + 0.1, y + 0.1, w - 0.2, h - 0.2, 0.3);
    g.strokeStyle = "#ffd23f";
    g.lineWidth = 0.14;
    g.stroke();
    g.restore();
    if (z.label) label(g, z.label, Math.min(W - 2.2, x + Math.min(w, W - x) / 2), y + 0.75, 0.7, "#ffd23f");
  } else if (z.kind === "line") {
    for (let i = 0; i * 0.5 < w; i++) ln(g, [[x + i * 0.5, y], [x + Math.min(w, i * 0.5 + 0.5), y]], i % 2 ? "#fff" : "#e0283c", 0.16);
    for (const [px, k] of [[x, -1], [x + w, 1]] as const) pl(g, [[px, y - 0.1], [px + k * 1.1, y - 0.5], [px, y - 0.9]], "#e0283c", 0.08);
    if (z.label) label(g, z.label, x + w + 1.9, y - 0.4, 0.55, "#fff");
  } else if (z.kind === "water") {
    const top = level === undefined ? y : H - level;
    g.beginPath();
    g.moveTo(x, y + h);
    for (let i = 0; i <= 16; i++) g.lineTo(x + (w * i) / 16, top + Math.sin(i * 1.1 + now / 260) * 0.07);
    g.lineTo(x + w, y + h);
    g.closePath();
    g.fillStyle = "rgba(44,140,230,.55)";
    g.fill();
    g.beginPath();
    for (let i = 0; i <= 16; i++) g.lineTo(x + (w * i) / 16, top + Math.sin(i * 1.1 + now / 260) * 0.07);
    g.strokeStyle = "#dff3ff";
    g.lineWidth = 0.12;
    g.stroke();
  } else {
    // Руками не можна: скошені смуги; у широкій зоні — лише біля межі, щоб не затуляти сцену
    g.save();
    g.beginPath();
    g.rect(x, y, w > 8 ? 1.1 : w, h);
    g.clip();
    g.globalAlpha = w > 8 ? 0.4 : 0.13;
    for (let i = -h; i < w; i += 1.6) pl(g, [[x + i, y + h], [x + i + 0.8, y + h], [x + i + 0.8 + h, y], [x + i + h, y]], "#e0283c", 0);
    g.restore();
    ln(g, [[x, y], [x, Math.min(FLOOR, y + h)]], "rgba(224,40,60,.55)", 0.09);
    if (w > 8) label(g, "✋ далі руками не можна", x + 4.6, 1.1, 0.5, "#fff");
  }
}

// ---------- Рука ----------

export interface HandView {
  /** Куди веде джойстик */
  x: number;
  y: number;
  /** Де сама рукавиця (на речі або там само) */
  gx: number;
  gy: number;
  state: number;
  strain: number;
  color: string;
  name: string;
  /** Швидкість — трос відхиляється */
  vx: number;
}

/**
 * Таблички з іменами не лізуть одна на одну: друга стає над першою,
 * а коли біля речі тісно — ім'я їде вгору, до свого візка на стелі.
 */
export function paintNames(g: G, hands: HandView[]) {
  const size = hands.length > 5 ? 0.54 : 0.62;
  const high = size * 1.45;
  g.font = `900 ${size}px ${font}`;
  const done: { x: number; y: number; w: number }[] = [];
  const list = hands
    .map((h) => {
      const w = g.measureText(h.name).width + 0.5;
      return { h, w, x: Math.max(w / 2 + 0.1, Math.min(W - w / 2 - 0.1, h.x)), y: Math.max(1.25, Math.min(H - h.y, H - h.gy) - 2.12) };
    })
    .sort((a, b) => b.y - a.y);
  for (const p of list) {
    const hit = () => done.find((o) => Math.abs(o.x - p.x) < (o.w + p.w) / 2 && Math.abs(o.y - p.y) < high + 0.06);
    const first = hit();
    if (first) p.y = first.y - high - 0.08;
    if (p.y < 0.6 || hit()) {
      p.y = 1.25;
      for (let o = hit(), i = 0; o && i < 8; o = hit(), i++) p.y = o.y + high + 0.08;
    }
    done.push(p);
    rr(g, p.x - p.w / 2, p.y - high / 2, p.w, high, 0.3, p.h.color, 0.09);
    label(g, p.h.name, p.x, p.y + 0.04, size, "#fff", "rgba(27,16,53,.55)");
  }
}

export function paintHand(g: G, h: HandView, now: number) {
  const hx = h.x;
  const hy = H - h.y;
  const gx = h.gx;
  const gy = H - h.gy;
  const holds = h.state === 2;
  const hot = holds && h.strain > 0.85;
  const shake = hot ? Math.sin(now / 18) * 0.05 : 0;
  // Візок під стелею й трос
  const top = 0.35;
  const cart = hx - Math.max(-1.6, Math.min(1.6, h.vx * 0.09));
  const joint: Pt = [hx, Math.min(hy, gy) - 1.5];
  g.beginPath();
  g.moveTo(cart, top);
  g.quadraticCurveTo(cart, (top + joint[1]) / 2, joint[0], joint[1]);
  g.strokeStyle = INK;
  g.lineWidth = 0.26;
  g.lineCap = "round";
  g.stroke();
  g.strokeStyle = h.color;
  g.lineWidth = 0.1;
  g.stroke();
  rr(g, cart - 0.55, top - 0.32, 1.1, 0.46, 0.14, h.color, 0.09);
  // Рукав-пружина від троса до рукавиці
  const ax = gx + shake;
  const ay = gy - 0.62;
  const n = 5;
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    pts.push([joint[0] + (ax - joint[0]) * k + (i % 2 ? 0.1 : -0.1) * (i && i < n ? 1 : 0), joint[1] + (ay - joint[1]) * k]);
  }
  tube(g, pts, hot ? "#ff4d5e" : "#cfd6ea", 0.2, 0.09);
  ci(g, joint[0], joint[1], 0.2, h.color, 0.09);

  // Рукавиця
  g.save();
  g.translate(ax, gy);
  const closed = h.state >= 1;
  const spread = closed ? 0.32 : 0.62;
  const len = closed ? 0.34 : 0.56;
  const fingers = [-1, 0, 1].map((k): Pt[] => {
    const a = k * spread;
    const base: Pt = [k * 0.27, -0.12];
    const tip: Pt = [base[0] + Math.sin(a) * len, base[1] + Math.cos(a) * len];
    return closed ? [base, tip, [tip[0] - k * 0.12, tip[1] + 0.1]] : [base, tip];
  });
  const thumb: Pt[] = closed ? [[0.36, -0.3], [0.58, -0.08], [0.4, 0.12]] : [[0.36, -0.34], [0.78, -0.12]];
  for (const f of [...fingers, thumb]) ln(g, f, INK, 0.5);
  rr(g, -0.52, -0.66, 1.04, 0.74, 0.32, "#fff", 0.2);
  for (const f of [...fingers, thumb]) ln(g, f, "#fff", 0.3);
  rr(g, -0.5, -0.64, 1, 0.7, 0.3, "#fff", 0);
  ln(g, [[-0.16, -0.5], [-0.16, -0.25]], "#c9c3dd", 0.06);
  ln(g, [[0.14, -0.5], [0.14, -0.25]], "#c9c3dd", 0.06);
  rr(g, -0.46, -0.92, 0.92, 0.38, 0.12, h.color, 0.1);
  g.restore();
}
