/**
 * Шахта в розрізі: місто нагорі, шари землі, тюбінги, люки. Координати — px на екрані 1280×720.
 */
import { KR, type KrFindKind } from "@vechirka/shared";
import { INK, text, tone, type G } from "../ice/paint";
import { el, path } from "../claw/paint";
import { paintHead } from "./beasts";

export interface Plan {
  W: number;
  H: number;
  /** Рівень землі */
  G: number;
  cw: number;
  ch: number;
  x0: number;
}
export function plan(W: number, H: number, top: number, foot: number): Plan {
  const G = top + 92;
  const ch = (H - foot - 6 - G) / KR.h;
  const cw = Math.min(104, (W - 40) / KR.w);
  return { W, H, G, cw, ch, x0: (W - cw * KR.w) / 2 };
}
export const cx = (p: Plan, x: number) => p.x0 + (x + 0.5) * p.cw;
export const cy = (p: Plan, y: number) => p.G + (y + 0.5) * p.ch;

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const TAU = Math.PI * 2;

function wave(p: Plan, y: number, r: () => number, amp: number) {
  const pts: string[] = [`M-20 ${y.toFixed(1)}`];
  for (let x = 0; x <= p.W + 90; x += 90) pts.push(`Q${x - 45} ${(y + (r() - 0.5) * amp * 2).toFixed(1)} ${x} ${(y + (r() - 0.5) * amp).toFixed(1)}`);
  return pts.join("");
}

const LAYERS = ["#8a5a3a", "#a9683d", "#b98346", "#7d6a6b", "#56617e", "#4a466b"];

/** Земля: малюється раз на раунд */
export function paintGround(g: G, p: Plan, seed: number) {
  const r = rng(seed * 7919 + 13);
  const bottom = p.H + 20;
  const depth = (p.H - p.G) / LAYERS.length;
  g.lineJoin = g.lineCap = "round";
  LAYERS.forEach((c, i) => {
    const y = p.G + i * depth;
    path(g, `${i ? wave(p, y, r, 13) : `M-20 ${y}H${p.W + 20}`}L${p.W + 20} ${bottom}L-20 ${bottom}Z`, c, i ? 3 : 0, tone(c, -0.35));
    // Штрихи породи
    for (let j = 0; j < 46; j++) {
      const [x, yy] = [r() * p.W, y + 12 + r() * (depth - 14)];
      const shade = tone(c, r() < 0.5 ? -0.16 : 0.13);
      if (i % 3 === 0) path(g, `M${x} ${yy}l${10 + r() * 24} ${r() * 4 - 2}`, null, 3.5, shade);
      else if (i % 3 === 1) el(g, x, yy, 3 + r() * 5, 2.4 + r() * 3, shade, 0, r());
      else path(g, `M${x} ${yy}l${7 + r() * 9} -5 6 7-9 5Z`, shade, 0);
    }
  });
  // Корінці
  for (let i = 0; i < 9; i++) {
    const x = r() * p.W;
    const h = 20 + r() * 40;
    path(g, `M${x} ${p.G}c-4 ${h * 0.4} 8 ${h * 0.6} ${r() * 16 - 8} ${h}M${x} ${p.G + h * 0.4}l${r() * 26 - 13} ${h * 0.3}`, null, 4, "#5a3b28");
  }
  // Що тільки не лежить у землі
  const junk = [bone, shell, fish, boot, pot, skull, coinJar, crystal, crystal, ammonite, crystal, worm, bone, key, crystal, worm, ammonite, shell];
  junk.forEach((fn, i) => {
    const deep = fn === crystal ? 0.62 + r() * 0.34 : 0.1 + r() * 0.7;
    const x = ((i * 0.618 + r() * 0.12) % 1) * p.W;
    g.save();
    g.translate(x, p.G + (p.H - p.G) * deep);
    g.rotate((r() - 0.5) * (fn === crystal ? 0.5 : 1.4));
    fn(g, r);
    g.restore();
  });
  // Асфальт і трава
  path(g, `M-20 ${p.G - 5}H${p.W + 20}V${p.G + 11}H-20Z`, "#4a4f5c", 4);
  for (let x = 10; x < p.W; x += 74) path(g, `M${x} ${p.G + 3}h34`, null, 3, "#8d93a1");
}
function bone(g: G) {
  path(g, "M-20-3C-28-14-36-6-29 0C-36 6-28 14-20 5H20C28 14 36 6 29 0C36-6 28-14 20-3Z", "#efe3c8", 3);
}
function shell(g: G) {
  path(g, "M0 12C-20 8-20-12 0-16C20-12 20 8 0 12Z", "#e2b59a", 3);
  path(g, "M0 10V-14M-4 10L-11-10M4 10L11-10", null, 2, "#a8704f");
}
function fish(g: G) {
  path(g, "M-34 0H22M-24-9v18M-14-11v22M-4-11v22M6-9v18", null, 4, "#efe3c8");
  path(g, "M18-12C34-12 40-4 42 2C34 12 24 12 18 10Z M-34 0l-12-11v22Z", "#efe3c8", 3);
  el(g, 29, -3, 3, 3, INK, 0);
}
function boot(g: G) {
  path(g, "M-12-22h20v20c12 2 20 6 20 16h-40Z", "#6c4a56", 3.5);
  path(g, "M-14 14h44M-10-16h16", null, 4, "#b98a6a");
  el(g, 20, 6, 3, 3, "#1d1a28", 0);
}
function pot(g: G) {
  path(g, "M-14-14C-26 4-18 18 0 18C18 18 26 4 14-14Z", "#4f8a86", 3.5);
  path(g, "M-16-14h32M16-6c16 0 14 16 2 16M-22-2l-14-10", null, 4);
  path(g, "M-14 2q14 8 28 0", null, 3, "#fdf6e4");
}
function skull(g: G) {
  path(g, "M-34 4C-38-20-10-32 10-24C22-20 40-14 44-2C44 8 34 10 24 9L18 18H-6L-12 10C-22 12-32 10-34 4Z", "#efe3c8", 3.5);
  el(g, -6, -8, 8, 9, "#3a2a35", 0);
  path(g, "M30-4h5M-2 18l4-7 4 7 4-7 4 7M22 8l4-6 4 6 4-6 4 5", null, 2.4);
}
function coinJar(g: G) {
  path(g, "M-12-16h24l4 8v22c0 6-32 6-32 0v-22Z", "#a7c9c6", 3.5);
  for (const [x, y] of [[-6, 8], [4, 10], [-1, 2], [8, 3]]) el(g, x, y, 5, 3.6, "#f2b632", 2);
}
function key(g: G) {
  el(g, -14, 0, 9, 9, null, 7);
  path(g, "M-6 0H22M14 0v8M21 0v7", null, 7);
  el(g, -14, 0, 9, 9, null, 0);
  path(g, "M-6 0H22M14 0v8M21 0v7", null, 3.4, "#d9a441");
}
function worm(g: G) {
  path(g, "M-24 6c8-18 16 6 24-6s14 10 24-4", null, 11);
  path(g, "M-24 6c8-18 16 6 24-6s14 10 24-4", null, 6, "#e79a9a");
}
function ammonite(g: G) {
  el(g, 0, 0, 17, 16, "#d8bd92", 3.5);
  path(g, "M0 0c4-4 8 2 4 6s-12 2-12-6 10-14 17-7", null, 3, "#8a6a4a");
}
export function crystal(g: G, r: () => number = () => 0.4) {
  const c = r() < 0.5 ? "#7fe0d8" : "#c79bf0";
  for (const [x, h, a] of [[-12, 24, -0.4], [12, 28, 0.35], [0, 40, 0]] as const) {
    g.save();
    g.translate(x, 8);
    g.rotate(a);
    path(g, `M-8 0L-9 ${-h * 0.7}L0 ${-h}L9 ${-h * 0.7}L8 0Z`, c, 3.5);
    path(g, `M-3-3V${-h * 0.72}`, null, 3.5, "#ffffff");
    g.restore();
  }
}

/** Небо й місто: малюється раз на кожен відтінок вечора */
export function paintSky(g: G, p: Plan, night: number) {
  const mix = (a: number[], b: number[]) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * night)).join(",")})`;
  g.fillStyle = mix([247, 205, 140], [27, 32, 66]);
  g.fillRect(-20, -20, p.W + 40, p.G + 20);
  g.fillStyle = mix([252, 223, 170], [35, 42, 84]);
  g.beginPath();
  g.ellipse(p.W * 0.5, p.G, p.W * 0.5, 96, 0, 0, TAU);
  g.fill();
  if (night > 0.05) {
    g.globalAlpha = night;
    g.fillStyle = "#fdf6e4";
    for (let i = 0; i < 40; i++) {
      const s = 1 + ((i * 7) % 3) * 0.7;
      g.fillRect((i * 173.3) % p.W, (i * 47.7) % (p.G - 40), s, s);
    }
    g.globalAlpha = 1;
  }
  // Сонце сідає — місяць сходить
  const sx = p.W * 0.83;
  if (night < 1) el(g, sx, p.G - 58 + night * 110, 25, 25, "#f2762e", 3.5);
  if (night > 0) {
    const y = p.G + 30 - night * 88;
    el(g, p.W * 0.17, y, 24, 24, "#f4efd9", 3.5);
    el(g, p.W * 0.17 - 7, y - 5, 5, 5, "#d8d2bb", 0);
    el(g, p.W * 0.17 + 8, y + 8, 3.5, 3.5, "#d8d2bb", 0);
  }
  // Панельки
  const back = mix([214, 150, 108], [44, 50, 92]);
  const front = mix([178, 108, 88], [36, 38, 72]);
  const r = rng(77);
  for (const [c, h0, step] of [[back, 58, 74], [front, 36, 96]] as const) {
    for (let x = -10; x < p.W; x += step) {
      const h = h0 + Math.floor(r() * 4) * 9;
      const w = step - 14 - r() * 16;
      g.fillStyle = c;
      g.fillRect(x, p.G - h, w, h);
      for (let yy = p.G - h + 8; yy < p.G - 10; yy += 12)
        for (let xx = x + 7; xx < x + w - 8; xx += 13) {
          const lit = r() < 0.12 + night * 0.35;
          g.fillStyle = lit ? "#ffd97a" : tone(night > 0.5 ? "#2c3058" : "#a8644f", -0.12);
          g.fillRect(xx, yy, 6, 6);
        }
      if (r() < 0.4) {
        g.fillStyle = c;
        g.fillRect(x + w / 2, p.G - h - 12, 2.5, 12);
      }
    }
  }
}

/** Копер над шахтою: ферма, колесо, кліть */
export function paintTower(g: G, p: Plan, turn: number, cage: number) {
  const x = cx(p, KR.start.x);
  const y = p.G - 4;
  path(g, `M${x - 40} ${y}L${x - 15} ${y - 72}H${x + 15}L${x + 40} ${y}`, null, 11);
  path(g, `M${x - 40} ${y}L${x - 15} ${y - 72}H${x + 15}L${x + 40} ${y}`, null, 5, "#e5484d");
  path(g, `M${x - 32} ${y - 22}H${x + 32}M${x - 24} ${y - 46}H${x + 24}M${x - 32} ${y - 22}L${x + 24} ${y - 46}M${x + 32} ${y - 22}L${x - 24} ${y - 46}`, null, 7);
  path(g, `M${x - 32} ${y - 22}H${x + 32}M${x - 24} ${y - 46}H${x + 24}M${x - 32} ${y - 22}L${x + 24} ${y - 46}M${x + 32} ${y - 22}L${x - 24} ${y - 46}`, null, 2.6, "#e5484d");
  el(g, x, y - 76, 18, 18, "#aeb9c0", 4);
  g.save();
  g.translate(x, y - 76);
  g.rotate(turn);
  path(g, "M-16 0H16M0-16V16", null, 3.5);
  g.restore();
  el(g, x, y - 76, 5, 5, "#f2b632", 3);
  // Кліть
  const ky = y - 2 + cage * (p.ch * 0.5 + 24);
  path(g, `M${x} ${y - 60}V${ky - 40}`, null, 3);
  path(g, `M${x - 17} ${ky - 40}h34v40h-34Z`, null, 3.5);
  path(g, `M${x - 20} ${ky - 40}l20-9 20 9Z`, "#f2b632", 3.5);
}

// ---------- Тунель ----------

export const TUBE = { out: 62, line: 56, ink: 47, in: 42, floor: 18 };

/** Тюбінг, центр у (0, 0). half — половини клітинки */
export function paintTube(g: G, e: number, dead: boolean, hw: number, hh: number, seed = 0) {
  const arms: [number, number][] = [];
  if (e & 1) arms.push([0, -hh - 0.5]);
  if (e & 2) arms.push([hw + 0.5, 0]);
  if (e & 4) arms.push([0, hh + 0.5]);
  if (e & 8) arms.push([-hw - 0.5, 0]);
  const layer = (w: number, color: string, dash?: number[]) => {
    g.save();
    g.lineCap = "butt";
    g.strokeStyle = g.fillStyle = color;
    g.lineWidth = w;
    if (dash) g.setLineDash(dash);
    for (const [x, y] of arms) {
      const s = dash ? w / 2 / Math.hypot(x, y) : 0;
      g.beginPath();
      g.moveTo(x * s, y * s);
      g.lineTo(x, y);
      g.stroke();
    }
    if (!dash) g.fillRect(-w / 2, -w / 2, w, w);
    g.restore();
  };
  layer(TUBE.out, INK);
  layer(TUBE.line, "#9db1ad");
  layer(TUBE.line, "#6f8583", [3, 11]);
  layer(TUBE.ink, INK);
  layer(TUBE.in, "#4a3c55");
  layer(TUBE.in, "#564764", [9, 7]);
  // Кутові болти
  for (const [x, y] of [[-26, -26], [26, -26], [26, 26], [-26, 26]]) el(g, x, y, 2.4, 2.4, "#e8f0ee", 0);
  const f = TUBE.floor;
  const [l, rr] = [e & 8 ? -hw : -20, e & 2 ? hw : 20];
  // Драбини
  const ladder = (a: number, b: number) => {
    let d = `M-8 ${a}V${b}M8 ${a}V${b}`;
    for (let y = a + 5; y < b; y += 9) d += `M-8 ${y}H8`;
    path(g, d, null, 6.5);
    path(g, d, null, 2.8, "#c98b4c");
  };
  if (e & 4) ladder(f - 2, hh);
  if (e & 1) ladder(-hh, e & 10 || !(e & 4) ? f : 0);
  if (e & 1 && e & 4) ladder(-hh, hh);
  if (e & 10) {
    let ties = "";
    for (let x = l + 6; x < rr; x += 13) ties += `M${x} ${f + 2}v3`;
    path(g, ties, null, 6, "#8a5a34");
    path(g, `M${l} ${f}H${rr}`, null, 5.5);
    path(g, `M${l} ${f}H${rr}`, null, 2.4, "#cfd8da");
  }
  // Лампочка
  if (!(e & 1)) {
    path(g, "M0-21v5", null, 3);
    el(g, 0, -13, 4.2, 5, "#ffe58a", 2.4);
  } else if (!(e & 2)) el(g, 17, -13, 4.2, 4.6, "#ffe58a", 2.4);
  else el(g, -17, -17, 3.6, 4, "#ffe58a", 2.4);
  if (dead) paintRubble(g, seed);
}

export function paintRubble(g: G, seed = 0) {
  const r = rng(seed * 991 + 5);
  const c = ["#a98a72", "#8d7263", "#bfa083", "#7b6259"];
  const rocks: [number, number, number][] = [[-15, 13, 12], [14, 13, 13], [0, 14, 12], [-9, -1, 12], [10, -2, 11], [0, -14, 11], [-17, -12, 8], [17, -13, 8]];
  rocks.forEach(([x, y, s], i) => {
    const pts = Array.from({ length: 7 }, (_, j) => {
      const a = (j / 7) * TAU;
      const q = s * (0.85 + r() * 0.35);
      return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q * 0.9).toFixed(1)}`;
    });
    path(g, `M${pts.join("L")}Z`, c[i % 4], 3);
  });
  // Дошки навхрест
  g.save();
  g.rotate(0.32);
  path(g, "M-27-5h54v10h-54Z", "#d99a4e", 3);
  g.rotate(-0.68);
  path(g, "M-27-5h54v10h-54Z", "#e8b061", 3);
  g.restore();
  el(g, 0, 0, 2.6, 2.6, INK, 0);
}

export function paintRock(g: G, hw: number, hh: number, seed: number) {
  const r = rng(seed * 773 + 3);
  const pts = Array.from({ length: 9 }, (_, j) => {
    const a = (j / 9) * TAU - 0.3;
    return `${(Math.cos(a) * hw * (0.8 + r() * 0.16)).toFixed(1)} ${(Math.sin(a) * hh * (0.82 + r() * 0.14)).toFixed(1)}`;
  });
  path(g, `M${pts.join("L")}Z`, "#8b93a3", 4.5);
  path(g, `M${-hw * 0.5} ${-hh * 0.42}L${-hw * 0.08} ${-hh * 0.62}L${hw * 0.42} ${-hh * 0.36}L${hw * 0.04} ${-hh * 0.14}Z`, "#b4bcc9", 0);
  path(g, `M${-hw * 0.3} ${hh * 0.3}l12 -7 9 10M${hw * 0.2} ${hh * 0.12}l12 10-6 10`, null, 3, "#5d6474");
}

export function paintFind(g: G, kind: KrFindKind, t: number) {
  const bob = Math.sin(t * 2.4) * 1.6;
  g.save();
  g.translate(0, bob);
  el(g, 0, 0, 23, 22, "#2f2740", 0);
  el(g, 0, 0, 23, 22, null, 3);
  if (kind === "chest") {
    path(g, "M-15-2C-16-15 14-16 15-2C16 6 12 10 9 10V14H4V11H-5V14H-10V10C-14 8-15 4-15-2Z", "#ec8fa4", 3);
    path(g, "M-4-11h8", null, 3);
    el(g, 13, 0, 4.5, 4, "#f7b7c4", 2.4);
    el(g, 5, -3, 1.6, 1.6, INK, 0);
    el(g, -1, -17, 5, 5, "#f7c93f", 2.4);
  } else if (kind === "coffee") {
    path(g, "M-8-12h16v26h-16Z", "#c2513f", 3);
    path(g, "M-8-4h16M-8 6h16", null, 2.6, "#fdf6e4");
    path(g, "M-7-19h14v7h-14Z", "#aeb9c0", 3);
    path(g, "M8-6c9 0 9 12 0 12", null, 3);
    path(g, `M-3-24q4-4 0-8M4-24q4-4 0-8`, null, 2.4, "#fdf6e4");
  } else {
    path(g, "M-15-9l9-4 11 4 10-4v20l-10 4-11-4-9 4Z", "#f0dcae", 3);
    path(g, "M-6-13v20M5-9v20", null, 1.8, "#a8875a");
    path(g, "M-11 5q5-8 9-3t8-4", null, 2.4, "#c2513f");
    path(g, "M8-5l5 5M13-5l-5 5", null, 2.8, "#c2513f");
  }
  g.restore();
}

// ---------- Люки ----------

/** Банка згущика: своя етикетка, без справжніх марок */
export function paintCan(g: G, s = 1) {
  g.save();
  g.scale(s, s);
  path(g, "M-12-26h24v26c0 5-24 5-24 0Z", "#fdf6e4", 3);
  path(g, "M-12-19h24v13h-24Z", "#3478f6", 0);
  path(g, "M-12-19l6 6 6-6 6 6 6-6v3l-6 6-6-6-6 6-6-6Z", "#fdf6e4", 0);
  el(g, 0, -26, 12, 4, "#cfd8da", 3);
  g.restore();
}

/** open 0…1: стулки роз'їжджаються; what: null — ще невідомо, −1 — згущик, інакше номер порожнього складу */
export function paintHatch(g: G, i: number, open: number, what: number | null, hw: number, hh: number, t: number) {
  const [w, h] = [hw - 1, hh - 1];
  g.save();
  path(g, `M${-w} ${h}V${-h + 14}Q${-w} ${-h} ${-w + 14} ${-h}H${w - 14}Q${w} ${-h} ${w} ${-h + 14}V${h}Z`, "#b2553f", 4);
  for (let y = -h + 9; y < h; y += 9) path(g, `M${-w + 2} ${y}h${w * 2 - 4}`, null, 1.6, "#7d3526");
  const [iw, ih] = [w - 9, h - 7];
  g.beginPath();
  g.rect(-iw, -ih, iw * 2, ih * 2);
  g.save();
  g.clip();
  if (open > 0 && what !== null) paintRoom(g, what, iw, ih, t);
  // Стулки
  if (open < 1) {
    for (const s of [-1, 1]) {
      g.save();
      g.translate(s * open * iw, 0);
      g.beginPath();
      if (s < 0) g.rect(-iw, -ih, iw, ih * 2);
      else g.rect(0, -ih, iw, ih * 2);
      g.clip();
      path(g, `M${-iw} ${-ih}h${iw * 2}v${ih * 2}h${-iw * 2}Z`, "#7a8b93", 0);
      path(g, `M${-iw} ${-ih + 7}h${iw * 2}M${-iw} ${ih - 7}h${iw * 2}`, null, 6, "#f2b632");
      for (let x = -iw; x < iw; x += 14) path(g, `M${x} ${-ih + 10}l6-6M${x} ${ih - 4}l6-6`, null, 4);
      el(g, 0, 0, 19, 19, "#aeb9c0", 3.5);
      text(g, String(i + 1), 0, 1.5, 22, "#fdf6e4");
      g.restore();
    }
    path(g, `M${-open * iw} ${-ih}V${ih}M${open * iw} ${-ih}V${ih}`, null, 3);
  }
  g.restore();
  path(g, `M${-iw} ${-ih}h${iw * 2}v${ih * 2}h${-iw * 2}Z`, null, 3.5);
  g.restore();
}

function paintRoom(g: G, what: number, w: number, h: number, t: number) {
  const wall = ["#3f6b52", "#8e8456", "#8c5f86", "#3d5077"][what] ?? "#e8a832";
  path(g, `M${-w} ${-h}h${w * 2}v${h * 2}h${-w * 2}Z`, wall, 0);
  path(g, `M${-w} ${h - 7}h${w * 2}v8h${-w * 2}Z`, tone(wall, -0.35), 0);
  const y = h - 6;
  if (what === -1) {
    // Промені й піраміда банок
    g.save();
    g.translate(0, 4);
    g.rotate(t * 0.25);
    for (let i = 0; i < 10; i++) {
      g.rotate(TAU / 10);
      path(g, "M0 0L-9-90H9Z", "#f7cf5b", 0);
    }
    g.restore();
    for (const [x, yy] of [[-24, y], [-8, y], [8, y], [24, y], [-16, y - 17], [0, y - 17], [16, y - 17], [-8, y - 34], [8, y - 34]]) {
      g.save();
      g.translate(x, yy);
      paintCan(g, 0.62);
      g.restore();
    }
    for (let i = 0; i < 4; i++) {
      const a = (t * 0.8 + i * 0.25) % 1;
      const s = Math.sin(a * Math.PI) * 5;
      const [sx, sy] = [-30 + i * 20, -14 + ((i * 13) % 20)];
      path(g, `M${sx} ${sy - s}L${sx + s * 0.3} ${sy - s * 0.3}L${sx + s} ${sy}L${sx + s * 0.3} ${sy + s * 0.3}L${sx} ${sy + s}L${sx - s * 0.3} ${sy + s * 0.3}L${sx - s} ${sy}L${sx - s * 0.3} ${sy - s * 0.3}Z`, "#fff", 0);
    }
  } else if (what === 0) {
    for (let i = 0; i < 3; i++) {
      g.save();
      g.translate(-22 + i * 22, y - 13 + Math.abs(Math.sin(t * 3 + i)) * -2);
      g.scale(0.26, 0.26);
      paintHead(g, 8, "fear", t);
      g.restore();
      path(g, `M${-28 + i * 22} ${y}v-6h12v6`, "#2f8f86", 2);
    }
    path(g, `M-26 ${-h + 9}v9M-26 ${-h + 9}l7 2v8M12 ${-h + 7}v9`, null, 2.4, "#fdf6e4");
    el(g, -28, -h + 18, 3, 2.4, "#fdf6e4", 0);
    el(g, -21, -h + 19, 3, 2.4, "#fdf6e4", 0);
    el(g, 10, -h + 16, 3, 2.4, "#fdf6e4", 0);
  } else if (what === 1) {
    path(g, `M-30 ${y}v-16h60v16`, "#8a5a34", 3);
    for (let i = 0; i < 6; i++) path(g, `M${-28 + (i % 2)} ${y - 18 - i * 4}h17v4h-17Z`, "#fdf6e4", 1.6);
    for (let i = 0; i < 4; i++) path(g, `M${12 - (i % 2)} ${y - 18 - i * 4}h17v4h-17Z`, "#fdf6e4", 1.6);
    path(g, `M-9 ${y - 16}h18l-2-10h-14Z`, "#45484f", 2.4);
    path(g, `M-5 ${y - 26}v-9h12v9`, "#fdf6e4", 1.8);
    text(g, "3 год", 0, -h + 10, 7.5, "#fdf6e4", null);
  } else if (what === 2) {
    const cs = ["#e5484d", "#f7c93f", "#3478f6"];
    cs.forEach((c, i) => {
      const x = -26 + i * 26;
      path(g, `M${x - 10} -14h20v26h-20Z`, "#fdf6e4", 2.6);
      path(g, `M${x - 4} -10h7v11q7 1 7 6h-11q-4 0-3-6Z`, c, 2);
      path(g, `M${x - 4} -5h7`, null, 2, "#fff");
    });
    path(g, `M-34 ${y - 2}h68`, null, 2.4, "#c2513f");
  } else {
    path(g, `M-6 ${y}l14-22 20 14M2 ${y}l18-18`, null, 3, "#d99a4e");
    const b = Math.sin(t * 2) * 1.5;
    path(g, `M-4 ${y - 8 + b}C-10 ${y - 34 + b} 14 ${y - 38 + b} 16 ${y - 18 + b}l8 9-8-1-4 5-5-4-5 4Z`, "#eef4ff", 2.6);
    path(g, `M1 ${y - 24 + b}h12M3 ${y - 24 + b}v4M11 ${y - 24 + b}v4`, null, 3.2);
    path(g, `M-28 ${y}v-13M-33 ${y - 13}h10l-5 6Z`, "#e5484d", 2);
    el(g, 26, -h + 12, 6, 6, "#f7c93f", 2.4);
  }
}
