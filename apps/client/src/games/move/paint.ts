import { MOVE, mvItem, mvSpan } from "@vechirka/shared";

export const INK = "#1d1a26";
const CREAM = "#fff6e2";
type C = CanvasRenderingContext2D;
/** Товщина контуру, в одиницях світу */
const LINE = 0.11;

export const mix = (a: string, b: string, k: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
};

// Усе малюється в осях світу: x вправо, y вгору
const fs = (g: C, fill?: string | CanvasGradient | CanvasPattern | null, line = LINE) => {
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (line) {
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.stroke();
  }
};
const box = (g: C, x0: number, y0: number, x1: number, y1: number, fill?: string, r = 0.1, line = LINE) => {
  g.beginPath();
  g.roundRect(x0, y0, x1 - x0, y1 - y0, r);
  fs(g, fill, line);
};
const dot = (g: C, x: number, y: number, r: number, fill?: string, line = LINE) => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  fs(g, fill, line);
};
const poly = (g: C, pts: number[], fill?: string, line = LINE) => {
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  fs(g, fill, line);
};
const wire = (g: C, pts: number[], color = INK, w = LINE) => {
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.lineWidth = w;
  g.strokeStyle = color;
  g.stroke();
};
const eye = (g: C, x: number, y: number, r = 0.14, shut = false) => {
  if (shut) return wire(g, [x - r, y, x + r, y], INK, 0.08);
  dot(g, x, y, r, "#fff", 0.06);
  dot(g, x + r * 0.3, y, r * 0.5, INK, 0);
};
const crackLines = (g: C, n: number, w: number, h: number) => {
  if (n > 0) wire(g, [-w * 0.8, h * 0.7, -w * 0.3, h * 0.35, -w * 0.45, 0, w * 0.05, -h * 0.3], "#fff", 0.07);
  if (n > 0) wire(g, [-w * 0.3, h * 0.35, w * 0.15, h * 0.5], "#fff", 0.07);
  if (n > 1) wire(g, [w * 0.8, h * 0.1, w * 0.35, h * 0.2, w * 0.2, -h * 0.25, w * 0.5, -h * 0.75], "#fff", 0.07);
  if (n > 1) wire(g, [w * 0.35, h * 0.2, w * 0.45, h * 0.75], "#fff", 0.07);
};

type Art = (g: C, s: { t: number; cracks: number; fly: boolean }) => void;
const ART: Record<string, Art> = {
  servant: (g, { cracks }) => {
    box(g, -1.4, -1.9, 1.4, 1.75, "#8a4b2a");
    box(g, -1.5, 1.55, 1.5, 1.9, "#a8623a");
    box(g, -1.15, -0.1, 1.15, 1.4, "#ffe9b0", 0.06);
    // Кришталь на полицях; після ударів його меншає
    wire(g, [-1.15, 0.62, 1.15, 0.62]);
    for (let i = 0; i < 4; i++)
      for (const y of [0, 0.72]) {
        const alive = (i * 3 + (y ? 1 : 0)) % 4 >= cracks;
        const x = -0.85 + i * 0.57;
        if (!alive) poly(g, [x - 0.14, y - 0.02, x - 0.05, y + 0.14, x + 0.03, y + 0.04, x + 0.13, y - 0.02], "#bfe8f5", 0.05);
        else if ((i + (y ? 1 : 0)) % 2) poly(g, [x - 0.12, y - 0.02, x + 0.12, y - 0.02, x + 0.17, y + 0.42, x - 0.17, y + 0.42], "#bfe8f5", 0.06);
        else dot(g, x, y + 0.23, 0.2, i % 2 ? "#f2a9b8" : "#fff", 0.06);
      }
    wire(g, [0, -0.1, 0, 1.4]);
    if (cracks < 3) wire(g, [-1, 0.9, -0.6, 1.3], "#ffffffcc", 0.09);
    crackLines(g, cracks, 1.1, 0.9);
    for (const [y0, y1] of [[-0.95, -0.3], [-1.7, -1.05]]) {
      box(g, -1.15, y0, 1.15, y1, "#a8623a", 0.06, 0.08);
      dot(g, -0.45, (y0 + y1) / 2, 0.09, "#f7c948", 0.05);
      dot(g, 0.45, (y0 + y1) / 2, 0.09, "#f7c948", 0.05);
    }
  },
  goose: (g, { t, fly }) => {
    const flap = Math.sin(t * (fly ? 18 : 3)) * (fly ? 0.45 : 0.08);
    wire(g, [-0.15, -0.6, -0.2, -0.86, 0.05, -0.86], "#ff8a1f", 0.13);
    wire(g, [0.25, -0.6, 0.2, -0.86, 0.45, -0.86], "#ff8a1f", 0.13);
    poly(g, [-0.55, 0.1, -1.05, 0.5, -0.75, -0.2], "#fff");
    g.beginPath();
    g.moveTo(-0.75, 0);
    g.bezierCurveTo(-0.8, -0.85, 0.7, -0.95, 0.75, -0.1);
    g.bezierCurveTo(0.78, 0.4, 0.95, 0.6, 0.98, 1.2);
    g.bezierCurveTo(1, 1.75, 0.35, 1.75, 0.42, 1.2);
    g.bezierCurveTo(0.45, 0.9, 0.35, 0.6, 0, 0.55);
    g.bezierCurveTo(-0.4, 0.55, -0.72, 0.4, -0.75, 0);
    fs(g, "#fff");
    poly(g, [0.9, 1.42, 1.4, 1.26, 0.95, 1.12], "#ff8a1f", 0.09);
    eye(g, 0.72, 1.38, 0.13);
    wire(g, [0.55, 1.6, 0.85, 1.52], INK, 0.08);
    g.beginPath();
    g.ellipse(-0.15, 0.02 + flap * 0.4, 0.5, 0.28, -0.25 + flap, 0, Math.PI * 2);
    fs(g, "#dfe7f2");
  },
  piano: (g) => {
    for (const x of [-1.85, 1.85]) {
      box(g, x - 0.2, -1.15, x + 0.2, 0.1, "#23202e", 0.05);
      dot(g, x, -1.2, 0.13, "#f7c948", 0.07);
    }
    g.beginPath();
    g.moveTo(-2.4, 0);
    g.lineTo(2.4, 0);
    g.lineTo(2.4, 0.55);
    g.bezierCurveTo(1.8, 1.05, 0.6, 0.98, 0, 1);
    g.lineTo(-2.4, 1);
    g.closePath();
    fs(g, "#2d2940");
    wire(g, [-2.1, 0.82, 0.2, 0.82], "#6b6590", 0.09);
    box(g, -2.3, 0.18, 1.1, 0.5, "#fff", 0.03, 0.07);
    for (let i = 1; i < 12; i++) wire(g, [-2.3 + i * 0.283, 0.18, -2.3 + i * 0.283, 0.5], INK, 0.04);
    for (let i = 0; i < 11; i++) if (i % 7 !== 2 && i % 7 !== 6) box(g, -2.12 + i * 0.283, 0.32, -1.96 + i * 0.283, 0.5, INK, 0, 0);
  },
  wardrobe: (g) => {
    box(g, -1.5, -2.1, 1.5, 2.1, "#c98d4e");
    box(g, -1.28, -1.6, -0.06, 1.85, "#dba566", 0.05, 0.08);
    box(g, 0.06, -1.6, 1.28, 1.85, "#dba566", 0.05, 0.08);
    box(g, 0.24, -0.6, 1.1, 1.6, "#cfeaf2", 0.05, 0.07);
    wire(g, [0.45, 0.6, 0.85, 1.3], "#fff", 0.1);
    dot(g, -0.24, 0, 0.09, INK, 0);
    // Рукав, що не встиг сховатися
    poly(g, [-0.06, -0.5, 0.06, -0.55, 0.18, -1.3, -0.12, -1.25], "#e4574c", 0.07);
  },
  fridge: (g) => {
    box(g, -0.95, -1.85, 0.95, 1.85, "#eef3f1", 0.28);
    wire(g, [-0.95, 0.75, 0.95, 0.75]);
    box(g, -0.72, 0.95, -0.56, 1.45, "#9fb0b5", 0.05, 0.06);
    box(g, -0.72, -0.3, -0.56, 0.5, "#9fb0b5", 0.05, 0.06);
    box(g, 0, 0.1, 0.42, 0.45, "#ffd23f", 0.04, 0.05);
    dot(g, 0.5, -0.25, 0.14, "#e4574c", 0.05);
    poly(g, [-0.1, -0.7, 0.3, -0.75, 0.25, -0.35, -0.12, -0.32], "#8ecbff", 0.05);
  },
  bath: (g) => {
    dot(g, -1.4, -0.82, 0.16, "#f7c948", 0.08);
    dot(g, 1.4, -0.82, 0.16, "#f7c948", 0.08);
    g.beginPath();
    g.moveTo(-2.35, 0.8);
    g.bezierCurveTo(-2.1, -0.4, -1.9, -0.9, -1.4, -0.9);
    g.lineTo(1.4, -0.9);
    g.bezierCurveTo(1.9, -0.9, 2.1, -0.4, 2.35, 0.8);
    g.lineTo(1.85, 0.8);
    g.bezierCurveTo(1.7, 0, 1.6, -0.45, 1.3, -0.45);
    g.lineTo(-1.3, -0.45);
    g.bezierCurveTo(-1.6, -0.45, -1.7, 0, -1.85, 0.8);
    g.closePath();
    fs(g, "#fbfdff");
    wire(g, [-1.95, 0.3, -1.6, -0.55], "#c5d6e4", 0.12);
    wire(g, [1.75, 0.35, 1.45, 0.35, 1.45, 0.1], "#8fa3b0", 0.14);
  },
  aquarium: (g, { t, cracks }) => {
    const level = cracks > 1 ? -0.55 : cracks ? 0.1 : 0.55;
    box(g, -1.3, -0.9, 1.3, 0.9, "#e9fbff", 0.08);
    box(g, -1.22, -0.82, 1.22, level, "#6fd0ea", 0.04, 0);
    box(g, -1.22, -0.82, 1.22, -0.6, "#f0cf85", 0.02, 0);
    for (const x of [-0.95, 0.85]) wire(g, [x, -0.6, x + 0.1, -0.25, x - 0.05, 0.05], "#3f9b4b", 0.13);
    const fx = Math.sin(t * 1.4) * 0.5;
    const d = Math.cos(t * 1.4) > 0 ? 1 : -1;
    const fy = cracks > 1 ? -0.68 : -0.15;
    poly(g, [fx - 0.25 * d, fy, fx - 0.55 * d, fy + 0.2, fx - 0.55 * d, fy - 0.2], "#ff8a1f", 0.06);
    g.beginPath();
    g.ellipse(fx, fy, 0.34, 0.2, 0, 0, Math.PI * 2);
    fs(g, "#ff8a1f", 0.07);
    eye(g, fx + 0.16 * d, fy + 0.04, 0.07);
    crackLines(g, cracks, 1.1, 0.75);
    box(g, -1.3, -0.9, 1.3, 0.9, undefined, 0.08);
  },
  sofa: (g) => {
    box(g, -2.1, -0.4, 2.1, 1, "#d9574a", 0.35);
    wire(g, [0, 0.2, 0, 0.95], INK, 0.07);
    for (const x of [-1.05, 1.05]) dot(g, x, 0.6, 0.08, "#7e2a24", 0);
    box(g, -1.95, -0.45, 0, 0.2, "#f07564", 0.18);
    box(g, 0, -0.45, 1.95, 0.2, "#f07564", 0.18);
    box(g, -2.3, -0.85, 2.3, -0.4, "#b8443a", 0.1);
    box(g, -2.5, -0.85, -1.9, 0.3, "#d9574a", 0.25);
    box(g, 1.9, -0.85, 2.5, 0.3, "#d9574a", 0.25);
    for (const x of [-2.1, 2.1]) box(g, x - 0.12, -1, x + 0.12, -0.82, "#6b3b1f", 0.02, 0.07);
    poly(g, [0.75, 0.2, 1.45, 0.05, 1.6, 0.65, 0.9, 0.8], "#ffd23f", 0.08);
  },
  bike: (g) => {
    for (const x of [-1.25, 1.25]) {
      dot(g, x, -0.4, 0.78, undefined, 0.17);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        wire(g, [x - Math.cos(a) * 0.7, -0.4 - Math.sin(a) * 0.7, x + Math.cos(a) * 0.7, -0.4 + Math.sin(a) * 0.7], "#8fa3b0", 0.04);
      }
      dot(g, x, -0.4, 0.12, INK, 0);
    }
    for (const w of [0.26, 0.14]) wire(g, [-1.25, -0.4, -0.35, 0.55, 0.75, 0.55, 0, -0.4, -1.25, -0.4, 0, -0.4, -0.42, 0.75], w > 0.2 ? INK : "#2f9e6e", w);
    for (const w of [0.26, 0.14]) wire(g, [1.25, -0.4, 0.75, 0.55, 0.68, 0.85, 1.05, 0.98], w > 0.2 ? INK : "#2f9e6e", w);
    box(g, -0.75, 0.72, -0.1, 0.9, INK, 0.08, 0);
    dot(g, 0, -0.4, 0.17, "#f7c948", 0.07);
  },
  chair: (g, { t, fly }) => {
    box(g, -1.2, -0.75, -0.55, 1.25, "#4f7fb8", 0.28);
    box(g, -1, -0.75, 1.1, -0.05, "#6b9ad0", 0.18);
    box(g, 0.75, -0.8, 1.2, 0, "#4f7fb8", 0.15);
    box(g, -1.15, -0.95, 1.15, -0.65, "#3a6396", 0.08);
    for (const x of [-0.9, 0.9]) box(g, x - 0.12, -1.1, x + 0.12, -0.93, "#6b3b1f", 0.02, 0.07);
    // Кіт
    wire(g, [0.42, 0.05, 0.72, 0.3, 0.6, 0.65 + Math.sin(t * 5) * 0.08], INK, 0.24);
    wire(g, [0.42, 0.05, 0.72, 0.3, 0.6, 0.65 + Math.sin(t * 5) * 0.08], "#f0a040", 0.13);
    g.beginPath();
    g.ellipse(0.1, 0.18, 0.42, 0.32, 0, 0, Math.PI * 2);
    fs(g, "#f0a040");
    poly(g, [-0.42, 0.78, -0.38, 1.12, -0.18, 0.9, 0.02, 0.9, 0.2, 1.12, 0.24, 0.75], "#f0a040", 0.08);
    dot(g, -0.09, 0.66, 0.34, "#f0a040");
    eye(g, -0.22, 0.7, fly ? 0.12 : 0.09);
    eye(g, 0.05, 0.7, fly ? 0.12 : 0.09);
    if (fly) dot(g, -0.08, 0.47, 0.07, "#7e2a24", 0.04);
    else wire(g, [-0.18, 0.5, -0.08, 0.46, 0.02, 0.5], INK, 0.05);
  },
  washer: (g, { t }) => {
    box(g, -1.05, -1.1, 1.05, 1.1, "#f4f8fb", 0.12);
    wire(g, [-1.05, 0.68, 1.05, 0.68], INK, 0.07);
    dot(g, 0.72, 0.89, 0.11, "#e4574c", 0.06);
    box(g, -0.85, 0.78, -0.2, 1, "#c5d6e4", 0.03, 0.05);
    dot(g, 0, -0.2, 0.68, "#9fb0b5");
    dot(g, 0, -0.2, 0.5, "#6fd0ea", 0.08);
    g.save();
    g.translate(0, -0.2);
    g.rotate(t * 1.5);
    poly(g, [-0.3, 0, -0.1, 0.25, 0.15, 0.1, 0, -0.1], "#ffd23f", 0.04);
    poly(g, [0.05, -0.12, 0.3, -0.05, 0.2, -0.32], "#e4574c", 0.04);
    g.restore();
  },
  tv: (g, { cracks, t }) => {
    if (!cracks) {
      wire(g, [0, 0.8, -0.45, 1.3], INK, 0.08);
      wire(g, [0, 0.8, 0.5, 1.25], INK, 0.08);
    }
    box(g, -1.15, -0.95, 1.15, 0.95, "#a8623a", 0.18);
    box(g, -0.95, -0.7, 0.45, 0.72, cracks > 1 ? "#39364a" : "#bfe8d0", 0.25);
    if (cracks < 2) {
      for (let i = 0; i < 4; i++) wire(g, [-0.75, -0.4 + i * 0.28, 0.25, -0.4 + i * 0.28 + Math.sin(t * 9 + i * 2) * 0.06], "#5d8f79", 0.07);
    }
    dot(g, 0.8, 0.45, 0.15, "#f7c948", 0.06);
    dot(g, 0.8, 0, 0.15, "#f7c948", 0.06);
    for (const y of [-0.4, -0.55, -0.7]) wire(g, [0.62, y, 0.98, y], INK, 0.05);
    g.save();
    g.translate(-0.25, 0);
    crackLines(g, cracks, 0.6, 0.6);
    g.restore();
  },
  pickles: (g, { cracks }) => {
    for (let i = 0; i < 3; i++) {
      const x = -0.65 + i * 0.65;
      if (i < cracks) continue;
      box(g, x - 0.27, -0.45, x + 0.27, 0.5, "#cdebb0", 0.12, 0.08);
      for (const dx of [-0.12, 0.1]) box(g, x + dx - 0.07, -0.3, x + dx + 0.07, 0.3, "#4d8f3a", 0.07, 0);
      box(g, x - 0.24, 0.45, x + 0.24, 0.68, "#f7c948", 0.05, 0.08);
    }
    box(g, -1.05, -0.7, 1.05, -0.38, "#c98d4e", 0.03);
    box(g, -1.05, -0.28, 1.05, 0.02, "#c98d4e", 0.03);
    for (const x of [-0.98, 0.98]) box(g, x - 0.1, -0.7, x + 0.1, 0.7, "#a8623a", 0.03);
  },
  carpet: (g) => {
    dot(g, 0, 0, 0.95, "#b8332f");
    dot(g, 0, 0, 0.76, "#f0cf85", 0.05);
    dot(g, 0, 0, 0.6, "#b8332f", 0.05);
    g.beginPath();
    for (let a = 0; a < 12; a += 0.2) g.lineTo(Math.cos(a) * (0.05 + a * 0.044), Math.sin(a) * (0.05 + a * 0.044));
    g.lineWidth = 0.08;
    g.strokeStyle = INK;
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      dot(g, Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0.05, "#fff6e2", 0);
    }
  },
  table: (g) => {
    for (const x of [-1.6, 1.6]) box(g, x - 0.2, -1.1, x + 0.2, 0.75, "#a8623a", 0.04);
    box(g, -1.8, 0.45, 1.8, 0.72, "#a8623a", 0.03, 0.08);
    box(g, -2, 0.7, 2, 1.1, "#dba566", 0.08);
    // Клейонка звисає
    for (let i = 0; i < 6; i++) poly(g, [-1.2 + i * 0.4, 1.06, -0.8 + i * 0.4, 1.06, -1 + i * 0.4, 0.55], i % 2 ? "#fff" : "#e4574c", 0.05);
  },
  lamp: (g, { cracks }) => {
    box(g, -0.65, -1.9, 0.65, -1.6, "#6b3b1f", 0.1);
    box(g, -0.12, -1.6, 0.12, 0.8, "#f7c948", 0.02, 0.08);
    if (cracks < 2) {
      g.fillStyle = "#fff2a855";
      g.beginPath();
      g.moveTo(-0.8, 0.7);
      g.lineTo(-1.5, -0.6);
      g.lineTo(1.5, -0.6);
      g.lineTo(0.8, 0.7);
      g.fill();
    }
    poly(g, [-0.9, 0.7, 0.9, 0.7, 0.55, 1.9, -0.55, 1.9], cracks ? "#c9a06a" : "#ff9f5a");
    for (let i = -4; i <= 4; i++) wire(g, [i * 0.2, 0.7, i * 0.2, 0.5], "#b8332f", 0.07);
    crackLines(g, cracks, 0.5, 0.5);
    wire(g, [0.45, 0.65, 0.45, 0.25], INK, 0.05);
  },
  mattress: (g) => {
    box(g, -2.2, -0.42, 2.2, 0.42, "#f3f0ff", 0.2);
    for (let i = 0; i < 9; i++) box(g, -1.95 + i * 0.46, -0.36, -1.75 + i * 0.46, 0.36, i % 2 ? "#8ea6e8" : "#b9c8f5", 0.05, 0);
    box(g, -2.2, -0.42, 2.2, 0.42, undefined, 0.2);
    for (const x of [-1.2, 0, 1.2]) dot(g, x, 0, 0.09, "#fff", 0.05);
  },
  ficus: (g, { t }) => {
    wire(g, [0, -0.6, 0.05, 0.4], "#6b3b1f", 0.18);
    const s = Math.sin(t * 2) * 0.04;
    for (const [x, y, a] of [[-0.55, 0, 0.8], [0.55, 0.05, -0.8], [-0.6, 0.6, 0.35], [0.62, 0.65, -0.35], [0, 1.02, 0], [0, 0.4, 0]] as const) {
      g.save();
      g.translate(x, y);
      g.rotate(a + s);
      g.beginPath();
      g.ellipse(0, 0, 0.32, 0.52, 0, 0, Math.PI * 2);
      fs(g, y > 0.5 ? "#4fae52" : "#3a8f46", 0.09);
      wire(g, [0, -0.4, 0, 0.35], "#bfe69a", 0.05);
      g.restore();
    }
    poly(g, [-0.5, -1.4, 0.5, -1.4, 0.7, -0.5, -0.7, -0.5], "#d9774a");
    wire(g, [-0.63, -0.78, 0.63, -0.78], "#fff6e2", 0.09);
  },
};

/** Річ у локальних координатах (полотно вже переведене в осі світу) */
export function drawThing(g: C, kind: string, t: number, cracks = 0, fly = false) {
  g.save();
  g.lineJoin = g.lineCap = "round";
  (ART[kind] ?? ART.washer)(g, { t, cracks, fly });
  g.restore();
}

/** Значок речі: вписати в квадрат size із центром у (x, y), екранні осі */
export function drawIcon(g: C, kind: string, x: number, y: number, size: number, a = 0, t = 0) {
  const [l, r, d, u] = mvSpan(mvItem(kind), a);
  const k = (size * 0.94) / Math.max(l + r, d + u, 2.4);
  g.save();
  g.translate(x - ((r - l) / 2) * k, y + ((u - d) / 2) * k);
  g.scale(k, -k);
  g.rotate(a);
  drawThing(g, kind, t);
  g.restore();
}

/** Напис у світі: полотно перевернуте, тож розвертаємо назад */
export function text(g: C, s: string, x: number, y: number, size: number, fill = INK, halo?: string, align: CanvasTextAlign = "center", rot = 0) {
  g.save();
  g.translate(x, y);
  g.scale(size / 20, -size / 20);
  g.rotate(rot);
  g.font = `400 20px "Russo One", "Rubik Variable", sans-serif`;
  g.textAlign = align;
  g.textBaseline = "middle";
  if (halo) {
    g.lineWidth = 6;
    g.lineJoin = "round";
    g.strokeStyle = halo;
    g.strokeText(s, 0, 0);
  }
  g.fillStyle = fill;
  g.fillText(s, 0, 0);
  g.restore();
}

/** Скатертина-парашут у кольорі гравця, з мотузками до країв речі */
export function drawChute(g: C, kind: string, x: number, y: number, a: number, k: number, colors: string[], names: string[], t: number) {
  const [l, r, , u] = mvSpan(mvItem(kind), a, k);
  const w = Math.max(1.7, Math.min(2.7, (l + r) * 0.62));
  const top = y + u + 1.35;
  const sway = Math.sin(t * 2 + x) * 0.12;
  g.lineJoin = g.lineCap = "round";
  for (const s of [-1, -0.35, 0.35, 1]) wire(g, [x + sway + s * w, top, x + s * Math.min(l, r) * 0.7, y + u * 0.55], INK, 0.06);
  g.save();
  g.translate(x + sway, top);
  g.beginPath();
  g.moveTo(-w, 0);
  g.bezierCurveTo(-w * 0.9, 1.75, w * 0.9, 1.75, w, 0);
  for (let i = 0; i < 4; i++) {
    const x1 = w - (i + 1) * (w / 2);
    g.quadraticCurveTo(x1 + w / 4, 0.34, x1, 0);
  }
  g.closePath();
  fs(g, colors[0]);
  g.save();
  g.clip();
  if (colors[1]) {
    g.fillStyle = colors[1];
    g.fillRect(0, -1, w + 1, 4);
  }
  // Картата скатертина
  g.fillStyle = "#ffffff5c";
  for (let i = -4; i < 4; i++) if (i % 2 === 0) g.fillRect((i * w) / 3.5, 0, w / 3.5, 2);
  for (const yy of [0.05, 0.75]) g.fillRect(-w, yy, w * 2, 0.35);
  g.restore();
  g.lineWidth = LINE;
  g.strokeStyle = INK;
  g.stroke();
  g.restore();
  names.forEach((n, i) => text(g, n, x + sway, top + 0.62 + (names.length > 1 ? 0.42 - i * 0.84 : 0), 0.86, "#fff", INK));
}

// ---------- Двір і машина ----------

const WINDOWS = ["#ffd98a", "#7f93b8", "#7f93b8", "#ffc46b", "#7f93b8", "#a9d9e8"];
/** П'ятиповерхівка: панелі, балкони, у кожному вікні щось своє */
function house(g: C, x: number, w: number, h: number, tone: string, seed: number) {
  const y0 = MOVE.ground;
  box(g, x, y0, x + w, y0 + h, tone, 0.02);
  const cols = Math.max(2, Math.round(w / 2.3));
  const cw = w / cols;
  for (let r = 0; r * 2.7 + 2.2 < h; r++) {
    wire(g, [x, y0 + 0.5 + r * 2.7, x + w, y0 + 0.5 + r * 2.7], "#00000022", 0.07);
    for (let c = 0; c < cols; c++) {
      const n = (seed * 7 + r * 5 + c * 11) % 13;
      const wx = x + c * cw + cw * 0.2;
      const wy = y0 + 1.1 + r * 2.7;
      box(g, wx, wy, wx + cw * 0.6, wy + 1.35, WINDOWS[n % 6], 0.03, 0.08);
      wire(g, [wx + cw * 0.3, wy, wx + cw * 0.3, wy + 1.35], INK, 0.06);
      if (n % 5 === 1) poly(g, [wx, wy + 1.35, wx + cw * 0.28, wy + 1.35, wx + cw * 0.06, wy + 0.1, wx, wy + 0.1], "#e98f86", 0.05);
      if (n % 5 === 3) {
        box(g, wx - 0.15, wy - 0.35, wx + cw * 0.6 + 0.15, wy + 0.35, mix(tone, "#ffffff", 0.35), 0.03, 0.08);
        for (let i = 1; i < 4; i++) wire(g, [wx - 0.15 + i * cw * 0.18, wy - 0.3, wx - 0.15 + i * cw * 0.18, wy + 0.3], INK, 0.04);
      }
      if (n === 7) box(g, wx + 0.1, wy - 0.16, wx + 0.5, wy + 0.28, "#3a8f46", 0.15, 0.05);
    }
  }
}
function tree(g: C, x: number, s: number) {
  const y = MOVE.ground;
  box(g, x - 0.18 * s, y, x + 0.18 * s, y + 2 * s, "#7a4a2a", 0.05, 0.08);
  for (const [dx, dy, r] of [[-0.8, 2.5, 0.95], [0.8, 2.6, 0.9], [0, 3.4, 1.15]]) dot(g, x + dx * s, y + dy * s, r * s, "#6fae4e", 0.09);
  dot(g, x - 0.2 * s, y + 3.6 * s, 0.45 * s, "#8cc963", 0);
}

/** Небо й далекі будинки — не хиляться разом із вулицею */
export function drawSky(g: C, x0: number, x1: number, y1: number, go: number, dusk: boolean) {
  const sky = g.createLinearGradient(0, y1, 0, 0);
  sky.addColorStop(0, dusk ? "#2b2f5c" : "#7cc4e8");
  sky.addColorStop(1, dusk ? "#a06a8c" : "#ffe3b8");
  g.fillStyle = sky;
  g.fillRect(x0, 0, x1 - x0, y1);
  dot(g, x1 - 5, y1 - 3.2, 1.3, dusk ? "#fff3c8" : "#ffd23f", 0);
  const W = x1 - x0;
  const wrap = (x: number, w: number, k: number) => ((((x - go * k + w) % (W + w * 2)) + W + w * 2) % (W + w * 2)) - w + x0;
  g.fillStyle = dusk ? "#ffffff22" : "#ffffffbb";
  for (const [cx, cy, s] of [[4, 14.5, 1], [19, 16, 0.8], [29, 12.8, 1.2]]) {
    const x = wrap(cx, 5, 0.04);
    for (const [dx, r] of [[-1.3, 0.7], [0, 1.1], [1.3, 0.8]]) {
      g.beginPath();
      g.arc(x + dx * s, cy + r * 0.3, r * s, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = dusk ? "#4a3f68" : "#c4d3c0";
  for (let i = 0; i < 9; i++) {
    const x = wrap(i * 5.3, 6, 0.2);
    g.fillRect(x, 0, 4.4, 5 + ((i * 37) % 5));
  }
}

/** Двір під'їзду, що лишається позаду, коли машина рушає, і вулиця за ним */
export function drawStreet(g: C, x0: number, x1: number, go: number, t: number) {
  g.lineJoin = g.lineCap = "round";
  for (let i = 0; i < 9; i++) {
    const x = 31 + i * 13 - go * 0.62;
    if (x > x1 || x < x0 - 12) continue;
    house(g, x, 9, 8 + ((i * 5) % 4), ["#e6c9a0", "#cfd8c4", "#e0b9a8", "#c9cfe0"][i % 4], i + 3);
    tree(g, x + 11, 0.9);
  }
  const hx = -5 - go;
  if (hx > x0 - 14) {
    house(g, hx, 12.2, 22, "#e9d3a8", 2);
    // Під'їзд і бабуся у вікні
    box(g, hx + 8.2, MOVE.ground, hx + 10.4, MOVE.ground + 2.9, "#6b4a86", 0.04);
    box(g, hx + 7.8, MOVE.ground + 2.9, hx + 10.8, MOVE.ground + 3.3, "#b9b2a4", 0.04);
    grandma(g, hx + 9.6, 8.1, t);
  }
  // Асфальт
  g.fillStyle = "#575a68";
  g.fillRect(x0, -6, x1 - x0, 6 + MOVE.ground);
  g.fillStyle = "#b9b2a4";
  g.fillRect(x0, MOVE.ground - 0.05, x1 - x0, 0.22);
  wire(g, [x0, MOVE.ground + 0.17, x1, MOVE.ground + 0.17], INK, 0.09);
  g.fillStyle = "#f4ecd8";
  for (let i = 0; i < 12; i++) {
    const x = x0 + ((((i * 4 - go) % 48) + 48) % 48);
    g.fillRect(x, 0.32, 2, 0.16);
  }
}

function grandma(g: C, x: number, y: number, t: number) {
  box(g, x - 1.35, y - 1, x + 1.35, y + 1.35, "#ffe3a0", 0.04);
  poly(g, [x - 1.35, y + 1.35, x - 0.7, y + 1.35, x - 1.1, y - 1, x - 1.35, y - 1], "#e98f86", 0.07);
  const up = Math.sin(t * 5) * 0.16;
  wire(g, [x + 0.45, y - 0.7, x + 1, y + 0.1 + up, x + 0.85, y + 0.6 + up], INK, 0.36);
  wire(g, [x + 0.45, y - 0.7, x + 1, y + 0.1 + up, x + 0.85, y + 0.6 + up], "#8d6bf0", 0.24);
  dot(g, x + 0.85, y + 0.7 + up, 0.19, "#f7cfa8", 0.07);
  g.beginPath();
  g.ellipse(x, y - 0.85, 0.72, 0.62, 0, 0, Math.PI);
  fs(g, "#8d6bf0", 0.09);
  dot(g, x, y + 0.28, 0.56, "#d8342c", 0.09);
  dot(g, x, y + 0.2, 0.42, "#f7cfa8", 0.07);
  for (const s of [-1, 1]) {
    dot(g, x + s * 0.17, y + 0.26, 0.13, "#fff", 0.06);
    dot(g, x + s * 0.15, y + 0.23, 0.045, INK, 0);
  }
  const talk = 0.05 + Math.abs(Math.sin(t * 7)) * 0.06;
  g.beginPath();
  g.ellipse(x, y, 0.1, talk, 0, 0, Math.PI * 2);
  fs(g, "#7e2a24", 0.04);
  poly(g, [x - 0.18, y - 0.34, x + 0.18, y - 0.34, x, y - 0.12], "#d8342c", 0.06);
}

/** Машина без вантажу: задня частина (дно й борти малюються поверх речей окремо) */
export function drawTruckBack(g: C) {
  const { floor: f, bedL, bedR } = MOVE;
  g.lineJoin = g.lineCap = "round";
  // Задній борт за речами
  box(g, bedL - 0.1, f, bedR + 0.1, f + MOVE.wall - 0.15, "#7f5a36", 0.03);
  for (let x = bedL + 2.1; x < bedR; x += 2.1) wire(g, [x, f + 0.05, x, f + MOVE.wall - 0.2], "#5b3f25", 0.07);
}
export function drawTruckFront(g: C, spin: number, plate: string) {
  const { floor: f, bedL, bedR, cabR, wall, back, ground } = MOVE;
  // Рама
  box(g, bedL - 0.2, f - 0.85, cabR - 0.2, f - 0.35, "#3c3a48", 0.05);
  // Дно й борти
  box(g, bedL - 0.35, f - 0.5, bedR + 0.3, f, "#2f6fb5", 0.03);
  box(g, bedL - 0.35, f - 0.5, bedL, f + wall, "#3b83cf", 0.05);
  box(g, bedR, f - 0.5, bedR + 0.3, f + back, "#3b83cf", 0.05);
  for (let y = f + 0.4; y < f + back; y += 0.5) wire(g, [bedR + 0.02, y, bedR + 0.28, y], INK, 0.05);
  // Передній борт — невисокий і напівпрозорий, щоб речі було видно
  g.save();
  g.globalAlpha = 0.93;
  box(g, bedL, f - 0.1, bedR, f + 0.42, "#3b83cf", 0.03, 0.09);
  g.restore();
  for (let x = bedL + 1.6; x < bedR - 0.5; x += 3.1) box(g, x, f - 0.08, x + 0.2, f + 0.4, "#f7c948", 0.02, 0.05);
  // Кабіна
  g.beginPath();
  g.moveTo(bedR + 0.5, f - 0.7);
  g.lineTo(cabR, f - 0.7);
  g.lineTo(cabR, f + 0.45);
  g.quadraticCurveTo(cabR - 0.1, f + 0.65, cabR - 0.9, f + 0.75);
  g.lineTo(cabR - 1.6, f + 1.9);
  g.quadraticCurveTo(cabR - 1.8, f + 2.15, cabR - 2.3, f + 2.2);
  g.lineTo(bedR + 0.5, f + 2.5);
  g.closePath();
  fs(g, "#3b83cf");
  poly(g, [bedR + 2.3, f + 0.75, cabR - 1.15, f + 0.75, cabR - 1.85, f + 1.85, bedR + 2.3, f + 2], "#cfeaf2", 0.09);
  // Водій тримається за голову
  dot(g, bedR + 2.95, f + 1.18, 0.38, "#f7cfa8", 0.07);
  box(g, bedR + 2.5, f + 1.35, bedR + 3.45, f + 1.6, "#6b4a2e", 0.1, 0.06);
  wire(g, [bedR + 2.98, f + 1.1, bedR + 3.18, f + 1.1], INK, 0.12);
  box(g, bedR + 0.8, f - 0.5, bedR + 1.95, f + 1.95, "#4c93dc", 0.08, 0.07);
  box(g, bedR + 1.55, f + 0.35, bedR + 1.85, f + 0.47, INK, 0.03, 0);
  dot(g, cabR - 0.3, f - 0.05, 0.27, "#fff3c0", 0.08);
  box(g, cabR - 1.7, f - 1.05, cabR + 0.15, f - 0.65, "#c9cdd6", 0.08);
  box(g, bedL - 0.35, f - 1.02, bedL + 1.55, f - 0.5, CREAM, 0.05, 0.07);
  text(g, plate, bedL + 0.6, f - 0.78, 0.27);
  for (const x of [bedL + 2.6, bedL + 4.7, cabR - 2.6]) {
    dot(g, x, ground + 0.95, 0.95, "#2a2833");
    dot(g, x, ground + 0.95, 0.5, "#c9cdd6", 0.09);
    g.save();
    g.translate(x, ground + 0.95);
    g.rotate(-spin);
    for (let i = 0; i < 5; i++) dot(g, Math.cos((i * Math.PI * 2) / 5) * 0.28, Math.sin((i * Math.PI * 2) / 5) * 0.28, 0.07, INK, 0);
    g.restore();
  }
}

/** Лінія, вище якої краще не складати */
export function drawLine(g: C, y: number, t: number) {
  const { bedL, bedR } = MOVE;
  g.save();
  g.setLineDash([0.7, 0.45]);
  g.lineDashOffset = -t * 0.5;
  wire(g, [bedL - 1.2, y, bedR + 1.4, y], INK, 0.26);
  wire(g, [bedL - 1.2, y, bedR + 1.4, y], "#ff4d3d", 0.14);
  g.restore();
  const x = bedR + 2.9;
  poly(g, [x - 1.5, y - 0.55, x + 1.5, y - 0.55, x + 1.5, y + 0.55, x - 1.5, y + 0.55, x - 2.05, y], "#ffd23f");
  text(g, "МІСТ", x + 0.05, y - 0.02, 0.8);
}
export function drawBridge(g: C, x: number, y: number) {
  const w = 6;
  box(g, x, y, x + w, y + 14, "#9b8f86", 0.02);
  for (let i = 0; i < 6; i++) wire(g, [x, y + 1.7 + i * 1.6, x + w, y + 1.7 + i * 1.6], "#6f655e", 0.08);
  box(g, x - 0.35, y, x + w + 0.35, y + 1.25, "#c9bfb2", 0.05);
  g.save();
  g.beginPath();
  g.rect(x - 0.3, y + 0.05, w + 0.6, 0.5);
  g.clip();
  for (let i = -1; i < 9; i++) poly(g, [x + i, y, x + i + 0.5, y, x + i + 1.1, y + 0.6, x + i + 0.6, y + 0.6], i % 2 ? "#ffd23f" : INK, 0);
  g.restore();
}
/** Опори мосту — за машиною */
export function drawPiers(g: C, x: number, y: number) {
  for (const px of [x + 0.6, x + 4.6]) box(g, px, MOVE.ground, px + 0.8, y + 0.3, "#8a7f76", 0.02);
}
