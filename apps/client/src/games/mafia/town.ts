/**
 * Вулиця Ліхтарна — сцена «Мафії» на ТВ. Усе намальовано кодом: небо, дахи, вежа з годинником,
 * будинки гравців, мокра бруківка з відбитками, ліхтарі, туман, дощ, авто й потяг.
 * Світ має ширину TOWN_W, нуль по вертикалі — земля біля будинків, угору — від'ємні y.
 */

export const TOWN_W = 1800;
/** Висота вулиці під будинками */
export const STREET_H = 190;

export type Sky = "night" | "dusk" | "dawn" | "day";

export interface TownHouse {
  id: string;
  /** Який будинок (0…7) */
  kind: number;
  x: number;
  state: "home" | "dead" | "exiled";
}

export interface TownView {
  sky: Sky;
  houses: TownHouse[];
  /** Наблизитись до будинку */
  focus: { id: string; zoom: number } | null;
  rain: boolean;
  /** Чиї вікна світяться (решта темні) */
  lit: "all" | "none" | string[];
  /** Червоне світло у вікні: тут сталося лихо */
  alarm: string | null;
  /** Стрілка вежі: 0…1 */
  clock: number;
  /** Великий місяць посеред неба (на ньому — силует ролі) */
  bigMoon: boolean;
  /** Вікна вдалині, що вже погасли: частка */
  far: number;
  calm: boolean;
}

/** Розставити будинки: завжди по центру, що менше людей — то просторіше */
export function layoutHouses(n: number): { x: number }[] {
  const slot = Math.min(290, 1720 / n);
  return Array.from({ length: n }, (_, i) => ({ x: TOWN_W / 2 + (i - (n - 1) / 2) * slot }));
}

/** З якого боку екрана лишається будинок, коли камера наблизилась */
export const sideOf = (x: number): 1 | -1 => (x >= TOWN_W / 2 ? 1 : -1);

/** Центр вікна з аватаркою над землею */
export const PORTRAIT_Y = 152;
export const HOUSE_W = 186;
/** Центр великого місяця над землею */
export const MOON_Y = 495;

// ---------- Кольори ----------

type RGB = [number, number, number];
const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

interface Palette {
  sky: RGB[];
  far: RGB;
  near: RGB;
  /** На що множиться все освітлене */
  ambient: RGB;
  fog: RGB;
  fogA: number;
  stars: number;
  moon: number;
  sun: number;
  lamps: number;
  cloud: number;
}
const P = (sky: string[], far: string, near: string, ambient: string, fog: string, fogA: number, stars: number, moon: number, sun: number, lamps: number, cloud: number): Palette => ({
  sky: sky.map(hex),
  far: hex(far),
  near: hex(near),
  ambient: hex(ambient),
  fog: hex(fog),
  fogA,
  stars,
  moon,
  sun,
  lamps,
  cloud,
});

const PALETTES: Record<Sky, Palette> = {
  night: P(["#050914", "#0c1730", "#1a2c4d", "#33486a"], "#13213c", "#0b1426", "#43567f", "#7f9cc4", 0.3, 1, 1, 0, 1, 0.35),
  dusk: P(["#1a1a38", "#4a2c4c", "#a8503f", "#eb9a55"], "#4c2b42", "#2a1a30", "#a9786f", "#e09a72", 0.22, 0.3, 0, 0.75, 0.85, 0.6),
  dawn: P(["#33456b", "#8f7c93", "#dca488", "#f6dca8"], "#77718c", "#4d4a66", "#cfa99b", "#f3d9bd", 0.42, 0, 0, 1, 0.25, 0.8),
  day: P(["#7c96a1", "#a5b7b4", "#cfd0bb", "#e8dcc0"], "#8a9a9c", "#66767c", "#efe3cd", "#f4ecd9", 0.18, 0, 0, 0, 0, 0.95),
};

function blend(a: Palette, b: Palette, k: number): Palette {
  const n = (x: number, y: number) => x + (y - x) * k;
  return {
    sky: a.sky.map((c, i) => mix(c, b.sky[i], k)),
    far: mix(a.far, b.far, k),
    near: mix(a.near, b.near, k),
    ambient: mix(a.ambient, b.ambient, k),
    fog: mix(a.fog, b.fog, k),
    fogA: n(a.fogA, b.fogA),
    stars: n(a.stars, b.stars),
    moon: n(a.moon, b.moon),
    sun: n(a.sun, b.sun),
    lamps: n(a.lamps, b.lamps),
    cloud: n(a.cloud, b.cloud),
  };
}

// ---------- Випадок, але завжди той самий ----------

function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};

/** М'яка пляма світла */
function glowSprite(color: string, size = 256) {
  const c = canvas(size, size);
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  r.addColorStop(0, color);
  r.addColorStop(0.35, color.replace(/[\d.]+\)$/, "0.34)"));
  r.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
  g.fillStyle = r;
  g.fillRect(0, 0, size, size);
  return c;
}

function cloudSprite(seed: number) {
  const c = canvas(520, 170);
  const g = c.getContext("2d")!;
  const rnd = seeded(seed);
  for (let i = 0; i < 34; i++) {
    const x = 70 + rnd() * 380;
    const k = 1 - Math.abs(x - 260) / 260;
    const y = 108 - rnd() * 62 * k;
    const r = 22 + rnd() * 48 * (0.4 + k);
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, "rgba(255,255,255,0.2)");
    q.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = q;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return c;
}

// ---------- Далеке місто ----------

interface Far {
  back: Path2D;
  front: Path2D;
  windows: { x: number; y: number; at: number }[];
  chimneys: { x: number; y: number }[];
}

function buildFar(): Far {
  const rnd = seeded(4711);
  const back = new Path2D();
  const front = new Path2D();
  const windows: Far["windows"] = [];
  const chimneys: Far["chimneys"] = [];
  const row = (p: Path2D, base: number, vary: number, step: number, lights: boolean) => {
    for (let x = -60; x < TOWN_W + 60; ) {
      const w = step * (0.6 + rnd() * 0.9);
      const h = base + rnd() * vary;
      const type = rnd();
      p.rect(x, -h, w + 1, h + 40);
      if (type < 0.4) {
        p.moveTo(x - 6, -h);
        p.lineTo(x + w / 2, -h - w * 0.55);
        p.lineTo(x + w + 6, -h);
      } else if (type < 0.55) {
        p.rect(x + w * 0.6, -h - 44, 13, 48);
        chimneys.push({ x: x + w * 0.6 + 6, y: -h - 44 });
      } else if (type < 0.68) {
        // бак для води на ніжках
        p.rect(x + w * 0.3, -h - 34, 30, 24);
        p.moveTo(x + w * 0.3 - 3, -h - 34);
        p.lineTo(x + w * 0.3 + 15, -h - 48);
        p.lineTo(x + w * 0.3 + 33, -h - 34);
        p.rect(x + w * 0.3 + 3, -h - 12, 3, 14);
        p.rect(x + w * 0.3 + 24, -h - 12, 3, 14);
      } else if (type < 0.8) {
        p.rect(x + w * 0.45, -h - 38, 2.5, 40);
        p.rect(x + w * 0.45 - 9, -h - 32, 21, 2.5);
        p.rect(x + w * 0.45 - 6, -h - 24, 15, 2.5);
      }
      if (lights)
        for (let k = 0; k < 5; k++) if (rnd() < 0.75) windows.push({ x: x + 10 + rnd() * Math.max(4, w - 26), y: -h + 12 + rnd() * (vary * 0.8), at: rnd() });
      x += w;
    }
  };
  row(back, 330, 120, 120, true);
  row(front, 250, 90, 100, true);
  return { back, front, windows, chimneys };
}

// ---------- Будинки гравців ----------

type G = CanvasRenderingContext2D;
const INK = "#1a1418";

interface Look {
  wall: string;
  trim: string;
  roof: string;
  door: string;
  sign: string;
  /** Висота стін */
  h: number;
  awning?: [string, string];
}

export const HOUSE_LOOKS: Look[] = [
  { wall: "#b0593f", trim: "#ecd2a8", roof: "#4a3a44", door: "#2f5650", sign: "ХЛІБ", h: 236, awning: ["#e8d7b4", "#b8402f"] },
  { wall: "#5f7f86", trim: "#e3e0cc", roof: "#2f4050", door: "#9a4a2f", sign: "ГОДИННИКИ", h: 262 },
  { wall: "#c79a56", trim: "#f3e6c8", roof: "#6d3b35", door: "#3c5a3a", sign: "КВІТИ", h: 224, awning: ["#f0e6cc", "#4d7a4f"] },
  { wall: "#7c5a72", trim: "#e9d3c4", roof: "#3b2e42", door: "#c79a3f", sign: "КНИГИ", h: 250 },
  { wall: "#8a8f7b", trim: "#eee6cf", roof: "#3f4640", door: "#7a2f34", sign: "ФОТО", h: 256 },
  { wall: "#b99f7c", trim: "#f0dfb6", roof: "#7d4132", door: "#2d3f5c", sign: "КАПЕЛЮХИ", h: 228, awning: ["#f3e8cf", "#2f4a6b"] },
  { wall: "#4f6b57", trim: "#e7dcb9", roof: "#33403a", door: "#b5703a", sign: "ВЗУТТЯ", h: 246 },
  { wall: "#a3483f", trim: "#f0dcb8", roof: "#2e4a50", door: "#33293a", sign: "НОТИ", h: 240 },
];

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  arch?: boolean;
}

/** Де у будинку вікна: спільне для малюнка й для світла */
function houseWindows(kind: number): Rect[] {
  const L = HOUSE_LOOKS[kind];
  const top = -L.h;
  const out: Rect[] = [
    { x: -82, y: -66, w: 74, h: 50 },
    { x: -83, y: -180, w: 26, h: 44, arch: true },
    { x: 57, y: -180, w: 26, h: 44, arch: true },
  ];
  if (kind === 1) out.push({ x: -13, y: top - 62, w: 26, h: 34, arch: true });
  else if (kind === 2) out.push({ x: -46, y: top - 34, w: 24, h: 26 }, { x: 22, y: top - 34, w: 24, h: 26 });
  else if (kind === 4) out.push({ x: -60, y: top + 14, w: 22, h: 26 }, { x: 38, y: top + 14, w: 22, h: 26 });
  else if (kind === 7) out.push({ x: 42, y: top - 34, w: 22, h: 30, arch: true });
  else out.push({ x: -12, y: top - 38, w: 24, h: 28, arch: true });
  return out;
}

const pane = (g: G, r: Rect) => {
  g.beginPath();
  if (r.arch) {
    g.moveTo(r.x, r.y + r.h);
    g.lineTo(r.x, r.y + r.w / 2);
    g.arc(r.x + r.w / 2, r.y + r.w / 2, r.w / 2, Math.PI, 0);
    g.lineTo(r.x + r.w, r.y + r.h);
    g.closePath();
  } else g.rect(r.x, r.y, r.w, r.h);
};

function roof(g: G, kind: number, L: Look) {
  const y = -L.h;
  const W = HOUSE_W / 2;
  const fill = (path: () => void, color = L.roof) => {
    g.beginPath();
    path();
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.stroke();
  };
  const tiles = (x0: number, x1: number, y0: number, y1: number, clip: () => void) => {
    g.save();
    g.beginPath();
    clip();
    g.closePath();
    g.clip();
    g.strokeStyle = "rgba(0,0,0,.28)";
    g.lineWidth = 1.5;
    for (let yy = y0, k = 0; yy < y1; yy += 10, k++)
      for (let xx = x0 - (k % 2) * 7; xx < x1; xx += 14) {
        g.beginPath();
        g.arc(xx + 7, yy, 7, 0, Math.PI);
        g.stroke();
      }
    g.fillStyle = "rgba(255,255,255,.07)";
    g.fillRect(x0, y0, (x1 - x0) * 0.42, y1 - y0);
    g.restore();
  };
  const chimney = (x: number, h: number) => {
    g.fillStyle = "#7a4a3e";
    g.fillRect(x, y - h, 20, h);
    g.strokeRect(x, y - h, 20, h);
    g.fillStyle = L.trim;
    g.fillRect(x - 4, y - h - 7, 28, 8);
    g.strokeRect(x - 4, y - h - 7, 28, 8);
  };
  switch (kind) {
    case 0: {
      chimney(46, 78);
      const p = () => {
        g.moveTo(-W - 12, y + 2);
        g.lineTo(0, y - 84);
        g.lineTo(W + 12, y + 2);
      };
      fill(p);
      tiles(-W - 12, W + 12, y - 84, y + 2, p);
      break;
    }
    case 1: {
      // вежка з гострим шпилем і годинником
      const p = () => {
        g.moveTo(-W - 10, y + 2);
        g.lineTo(-W + 16, y - 26);
        g.lineTo(W - 16, y - 26);
        g.lineTo(W + 10, y + 2);
      };
      fill(p);
      tiles(-W - 10, W + 10, y - 26, y + 2, p);
      fill(() => g.rect(-30, y - 84, 60, 62), L.wall);
      const q = () => {
        g.moveTo(-38, y - 82);
        g.lineTo(0, y - 150);
        g.lineTo(38, y - 82);
      };
      fill(q);
      tiles(-38, 38, y - 150, y - 82, q);
      g.beginPath();
      g.moveTo(0, y - 150);
      g.lineTo(0, y - 172);
      g.stroke();
      break;
    }
    case 2: {
      const p = () => {
        g.moveTo(-W - 10, y + 2);
        g.lineTo(-W + 12, y - 54);
        g.lineTo(W - 12, y - 54);
        g.lineTo(W + 10, y + 2);
      };
      fill(p);
      tiles(-W - 10, W + 10, y - 54, y + 2, p);
      fill(() => g.rect(-W + 6, y - 61, HOUSE_W - 12, 8), L.trim);
      break;
    }
    case 3: {
      chimney(-70, 40);
      fill(() => {
        g.moveTo(-W, y + 2);
        for (let i = 0; i < 4; i++) {
          g.lineTo(-W + i * 21, y - i * 22 - 20);
          g.lineTo(-W + (i + 1) * 21, y - i * 22 - 20);
        }
        for (let i = 3; i >= 0; i--) {
          g.lineTo(W - (i + 1) * 21, y - i * 22 - 20);
          g.lineTo(W - i * 21, y - i * 22 - 20);
        }
        g.lineTo(W, y + 2);
      }, L.wall);
      break;
    }
    case 4: {
      fill(() => g.rect(-W - 6, y - 14, HOUSE_W + 12, 18), L.trim);
      // бак для води
      g.beginPath();
      g.moveTo(26, y - 14);
      g.lineTo(32, y - 38);
      g.moveTo(74, y - 14);
      g.lineTo(68, y - 38);
      g.stroke();
      fill(() => g.rect(24, y - 78, 52, 42), "#8a5a3c");
      fill(() => {
        g.moveTo(18, y - 76);
        g.lineTo(50, y - 100);
        g.lineTo(82, y - 76);
      });
      g.strokeStyle = "rgba(0,0,0,.35)";
      g.beginPath();
      g.moveTo(24, y - 64);
      g.lineTo(76, y - 64);
      g.moveTo(24, y - 50);
      g.lineTo(76, y - 50);
      g.stroke();
      g.strokeStyle = INK;
      // антена
      g.beginPath();
      g.moveTo(-60, y - 14);
      g.lineTo(-60, y - 62);
      g.moveTo(-74, y - 54);
      g.lineTo(-46, y - 54);
      g.moveTo(-70, y - 44);
      g.lineTo(-50, y - 44);
      g.stroke();
      break;
    }
    case 5: {
      chimney(-66, 62);
      const p = () => {
        g.moveTo(-W - 14, y + 2);
        g.quadraticCurveTo(-44, y - 24, -26, y - 92);
        g.lineTo(26, y - 92);
        g.quadraticCurveTo(44, y - 24, W + 14, y + 2);
      };
      fill(p);
      tiles(-W - 14, W + 14, y - 92, y + 2, p);
      break;
    }
    case 6: {
      const p = () => {
        g.moveTo(-W - 12, y + 2);
        g.lineTo(-40, y - 66);
        g.lineTo(40, y - 66);
        g.lineTo(W + 12, y + 2);
      };
      fill(p);
      tiles(-W - 12, W + 12, y - 66, y + 2, p);
      g.beginPath();
      g.moveTo(-40, y - 66);
      g.lineTo(-40, y - 84);
      g.moveTo(40, y - 66);
      g.lineTo(40, y - 84);
      g.moveTo(-40, y - 76);
      g.lineTo(40, y - 76);
      g.stroke();
      break;
    }
    case 7: {
      const p = () => {
        g.moveTo(-W - 12, y + 2);
        g.lineTo(-34, y - 58);
        g.lineTo(34, y - 2);
      };
      fill(p);
      tiles(-W - 12, 34, y - 58, y + 2, p);
      // кутова башта з цибулиною
      fill(() => g.rect(26, y - 46, 54, 50), L.wall);
      const q = () => {
        g.moveTo(18, y - 46);
        g.bezierCurveTo(14, y - 86, 50, y - 82, 53, y - 118);
        g.bezierCurveTo(56, y - 82, 92, y - 86, 88, y - 46);
      };
      fill(q);
      g.beginPath();
      g.moveTo(53, y - 118);
      g.lineTo(53, y - 136);
      g.stroke();
      break;
    }
  }
}

/** Будинок стоїть на (0,0); світло денне — ніч накладається потім */
function drawHouse(g: G, kind: number, state: TownHouse["state"]) {
  const L = HOUSE_LOOKS[kind];
  const W = HOUSE_W / 2;
  const rnd = seeded(97 + kind * 31);
  g.lineJoin = "round";
  g.lineCap = "round";
  g.strokeStyle = INK;
  g.lineWidth = 3.5;
  roof(g, kind, L);
  // стіни
  g.fillStyle = L.wall;
  g.fillRect(-W, -L.h, HOUSE_W, L.h);
  g.save();
  g.beginPath();
  g.rect(-W, -L.h, HOUSE_W, L.h);
  g.clip();
  const shade = g.createLinearGradient(-W, 0, W, 0);
  shade.addColorStop(0, "rgba(255,240,210,.16)");
  shade.addColorStop(0.6, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(10,5,25,.34)");
  g.fillStyle = shade;
  g.fillRect(-W, -L.h, HOUSE_W, L.h);
  // цегла подекуди, патьоки від дощу
  g.strokeStyle = "rgba(0,0,0,.2)";
  g.lineWidth = 1.4;
  for (let i = 0; i < 46; i++) {
    const x = -W + Math.floor(rnd() * 13) * 15;
    const y = -L.h + 8 + Math.floor(rnd() * ((L.h - 96) / 9)) * 9;
    g.strokeRect(x, y, 15, 9);
  }
  for (let i = 0; i < 7; i++) {
    const x = -W + rnd() * HOUSE_W;
    const q = g.createLinearGradient(0, -L.h, 0, -L.h + 90 + rnd() * 60);
    q.addColorStop(0, "rgba(0,0,0,.2)");
    q.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = q;
    g.fillRect(x, -L.h, 3 + rnd() * 5, 150);
  }
  // тінь під карнизом
  g.fillStyle = "rgba(0,0,0,.26)";
  g.fillRect(-W, -L.h, HOUSE_W, 9);
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 3.5;
  g.strokeRect(-W, -L.h, HOUSE_W, L.h);

  // вивіска
  g.fillStyle = state === "exiled" ? "#8b8577" : L.trim;
  g.fillRect(-W + 5, -98, HOUSE_W - 10, 25);
  g.strokeRect(-W + 5, -98, HOUSE_W - 10, 25);
  g.fillStyle = state === "exiled" ? "#5d584e" : INK;
  g.font = "900 17px 'Playfair Display Variable', Georgia, serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.save();
  g.translate(0, -84.5);
  g.fillText([...L.sign].join("\u200a"), 0, 0);
  g.restore();

  // двері
  g.fillStyle = L.door;
  g.beginPath();
  g.moveTo(14, 0);
  g.lineTo(14, -52);
  g.quadraticCurveTo(41, -74, 68, -52);
  g.lineTo(68, 0);
  g.closePath();
  g.fill();
  g.stroke();
  g.strokeStyle = "rgba(0,0,0,.35)";
  g.lineWidth = 2;
  g.strokeRect(21, -46, 17, 17);
  g.strokeRect(44, -46, 17, 17);
  g.strokeRect(21, -23, 17, 17);
  g.strokeRect(44, -23, 17, 17);
  g.fillStyle = "#e9c25a";
  g.beginPath();
  g.arc(61, -26, 2.8, 0, 7);
  g.fill();
  g.fillStyle = "#9a9184";
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.fillRect(7, -7, 68, 8);
  g.strokeRect(7, -7, 68, 8);

  // вікна (темне скло)
  for (const r of houseWindows(kind)) {
    pane(g, r);
    g.fillStyle = "#2b3444";
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = L.trim;
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = INK;
    g.stroke();
    g.beginPath();
    if (r.w > 40) {
      g.moveTo(r.x + r.w / 3, r.y);
      g.lineTo(r.x + r.w / 3, r.y + r.h);
      g.moveTo(r.x + (r.w * 2) / 3, r.y);
      g.lineTo(r.x + (r.w * 2) / 3, r.y + r.h);
    } else {
      g.moveTo(r.x + r.w / 2, r.y);
      g.lineTo(r.x + r.w / 2, r.y + r.h);
      g.moveTo(r.x, r.y + r.h * 0.5);
      g.lineTo(r.x + r.w, r.y + r.h * 0.5);
    }
    g.stroke();
    // відблиск на склі
    g.strokeStyle = "rgba(255,255,255,.22)";
    g.beginPath();
    g.moveTo(r.x + 4, r.y + r.h - 5);
    g.lineTo(r.x + r.w * 0.45, r.y + r.h * 0.45);
    g.stroke();
    g.strokeStyle = INK;
  }
  // велике кругле вікно: тут живе аватарка
  g.beginPath();
  g.arc(0, -PORTRAIT_Y, 46, 0, 7);
  g.fillStyle = "#222a38";
  g.fill();
  g.lineWidth = 9;
  g.strokeStyle = INK;
  g.stroke();
  g.lineWidth = 5;
  g.strokeStyle = L.trim;
  g.stroke();
  g.strokeStyle = INK;
  g.lineWidth = 3;

  if (L.awning) {
    const [a, b] = L.awning;
    for (let i = 0; i < 6; i++) {
      g.fillStyle = i % 2 ? b : a;
      g.beginPath();
      const x = -88 + i * 14.5;
      g.moveTo(x, -72);
      g.lineTo(x + 14.5, -72);
      g.lineTo(x + 12.5, -52);
      g.arc(x + 5.4, -52, 7.2, 0, Math.PI);
      g.closePath();
      g.fill();
      g.lineWidth = 2;
      g.stroke();
    }
  }
  if (kind === 2) {
    // ящики з квітами
    for (const x of [-83, 57]) {
      g.fillStyle = "#7a4a2f";
      g.fillRect(x - 3, -138, 32, 9);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = ["#d85a4a", "#f0c35a", "#e58aa0"][i % 3];
        g.beginPath();
        g.arc(x + i * 5.4, -140 - (i % 2) * 4, 4, 0, 7);
        g.fill();
      }
    }
  }
  if (kind === 1) {
    g.fillStyle = "#f4ead0";
    g.beginPath();
    g.arc(0, -L.h + 14, 13, 0, 7);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(0, -L.h + 14);
    g.lineTo(0, -L.h + 5);
    g.moveTo(0, -L.h + 14);
    g.lineTo(6, -L.h + 17);
    g.stroke();
  }

  if (state === "dead") {
    // дошки навхрест і чорна стрічка на дверях
    boards(g, { x: -46, y: -PORTRAIT_Y - 40, w: 92, h: 80 });
    boards(g, { x: -82, y: -66, w: 74, h: 50 });
    g.lineWidth = 2.5;
    g.strokeStyle = "#20301f";
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      g.fillStyle = i % 2 ? "#3f5f3c" : "#2f4a2f";
      g.beginPath();
      g.ellipse(41 + Math.cos(a) * 14, -40 + Math.sin(a) * 14, 6.5, 4.5, a + 1, 0, 7);
      g.fill();
    }
    g.strokeStyle = "#0e0a0e";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(41, -28);
    g.lineTo(34, -10);
    g.moveTo(41, -28);
    g.lineTo(49, -11);
    g.stroke();
  }
  if (state === "exiled") {
    g.save();
    g.translate(0, -PORTRAIT_Y);
    g.rotate(-0.09);
    g.fillStyle = "#f2e8cc";
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.fillRect(-62, -17, 124, 34);
    g.strokeRect(-62, -17, 124, 34);
    g.fillStyle = "#a3271f";
    g.font = "900 17px 'Playfair Display Variable', Georgia, serif";
    g.fillText("ЗДАЄТЬСЯ", 0, 1);
    g.restore();
  }
}

function boards(g: G, r: Rect) {
  for (const [k, dir] of [
    [0.22, 1],
    [0.5, -1],
    [0.8, 1],
  ] as const) {
    g.save();
    g.translate(r.x + r.w / 2, r.y + r.h * k);
    g.rotate(0.13 * dir);
    g.fillStyle = "#7d5f42";
    g.strokeStyle = INK;
    g.lineWidth = 2.5;
    g.fillRect(-r.w / 2 - 7, -7, r.w + 14, 14);
    g.strokeRect(-r.w / 2 - 7, -7, r.w + 14, 14);
    g.fillStyle = INK;
    for (const x of [-r.w / 2, r.w / 2]) {
      g.beginPath();
      g.arc(x, 0, 2, 0, 7);
      g.fill();
    }
    g.restore();
  }
}

// ---------- Вулиця ----------

function drawStreet(g: G) {
  const rnd = seeded(77);
  // тротуар
  g.fillStyle = "#8d8577";
  g.fillRect(0, 0, TOWN_W, 34);
  g.strokeStyle = "rgba(0,0,0,.3)";
  g.lineWidth = 2;
  for (let x = 20; x < TOWN_W; x += 62) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + (x - TOWN_W / 2) * 0.03, 34);
    g.stroke();
  }
  g.fillStyle = "#5d574f";
  g.fillRect(0, 34, TOWN_W, 9);
  g.fillStyle = "rgba(0,0,0,.4)";
  g.fillRect(0, 42, TOWN_W, 4);
  // бруківка: рядки ростуть до глядача
  const q = g.createLinearGradient(0, 46, 0, STREET_H + 60);
  q.addColorStop(0, "#5a5756");
  q.addColorStop(1, "#3b393c");
  g.fillStyle = q;
  g.fillRect(0, 46, TOWN_W, STREET_H + 60);
  let y = 48;
  let h = 7;
  for (let k = 0; y < STREET_H + 60; k++) {
    const w = h * 2.7;
    for (let x = -(k % 2) * w * 0.5 - rnd() * 4; x < TOWN_W; x += w) {
      const v = rnd();
      g.fillStyle = v < 0.5 ? `rgba(255,245,225,${0.03 + v * 0.13})` : `rgba(0,0,0,${(v - 0.5) * 0.36})`;
      g.beginPath();
      g.ellipse(x + w / 2, y + h / 2, w * 0.44, h * 0.4, 0, 0, 7);
      g.fill();
    }
    y += h;
    h *= 1.16;
  }
}

/** Де стоять ліхтарі: у проміжках між будинками */
function lampSpots(houses: TownHouse[]): number[] {
  if (houses.length < 2) return [TOWN_W / 2 - 200, TOWN_W / 2 + 200];
  const xs = houses.map((h) => h.x);
  const slot = xs[1] - xs[0];
  const all = [xs[0] - slot / 2, ...xs.map((x) => x + slot / 2)];
  return all.filter((_, i) => i % 2 === 0 || houses.length < 6);
}

const LAMP_H = 214;
function drawLamp(g: G, x: number) {
  g.strokeStyle = INK;
  g.fillStyle = "#2a2c33";
  g.lineWidth = 2.5;
  g.fillRect(x - 3.5, -LAMP_H + 40, 7, LAMP_H - 26);
  g.beginPath();
  g.moveTo(x - 12, 16);
  g.lineTo(x - 7, -22);
  g.lineTo(x + 7, -22);
  g.lineTo(x + 12, 16);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillRect(x - 15, -LAMP_H + 48, 30, 4);
  g.beginPath();
  g.moveTo(x - 11, -LAMP_H + 36);
  g.lineTo(x - 16, -LAMP_H + 6);
  g.lineTo(x + 16, -LAMP_H + 6);
  g.lineTo(x + 11, -LAMP_H + 36);
  g.closePath();
  g.fillStyle = "#c9b98f";
  g.fill();
  g.stroke();
  g.fillStyle = "#2a2c33";
  g.beginPath();
  g.moveTo(x - 21, -LAMP_H + 7);
  g.lineTo(x, -LAMP_H - 14);
  g.lineTo(x + 21, -LAMP_H + 7);
  g.closePath();
  g.fill();
  g.stroke();
}

// ---------- Сцена ----------

export interface Town {
  set(view: TownView): void;
  /** Проїзд: чорне авто вночі або потяг із вигнанцем */
  play(what: "car" | "train" | "walker" | "flash"): void;
  /** top — висота панелі платформи, що лежить поверх неба */
  resize(w: number, h: number, top: number): void;
  dispose(): void;
}

/** onCamera(scale, x, y): шар підписів рухається разом із камерою */
export function createTown(el: HTMLCanvasElement, first: TownView, onCamera: (css: string) => void): Town {
  const g = el.getContext("2d")!;
  let view = first;
  const far = buildFar();
  const stars = (() => {
    const rnd = seeded(15);
    return Array.from({ length: 150 }, () => ({ x: rnd() * TOWN_W, y: rnd() ** 1.4, r: 0.6 + rnd() * 1.5, p: rnd() * 7 }));
  })();
  const clouds = [cloudSprite(3), cloudSprite(8), cloudSprite(21)];
  const drift = (() => {
    const rnd = seeded(5);
    return Array.from({ length: 8 }, (_, i) => ({ k: i % 3, x: rnd() * TOWN_W, y: rnd(), v: 4 + rnd() * 9, s: 0.8 + rnd() * 1.1 }));
  })();
  const fogs = (() => {
    const rnd = seeded(9);
    return Array.from({ length: 9 }, (_, i) => ({ k: i % 3, x: rnd() * TOWN_W, v: 7 + rnd() * 16, y: 14 + rnd() * 60, s: 1.5 + rnd() * 1.2 }));
  })();
  const drops = (() => {
    const rnd = seeded(33);
    return Array.from({ length: 170 }, () => ({ x: rnd() * TOWN_W * 1.2, y: rnd(), v: 0.85 + rnd() * 0.5, l: 14 + rnd() * 20 }));
  })();
  const warm = glowSprite("rgba(255,190,95,0.95)");
  const red = glowSprite("rgba(255,50,30,0.95)");
  const cold = glowSprite("rgba(205,222,255,0.9)");

  let w = 0;
  let h = 0;
  let S = 1;
  /** Скільки неба видно над землею (у світових одиницях) */
  let skyH = 700;
  /** Те саме, але без смуги під панеллю: вище місяць і хмари не піднімаються */
  let openH = 700;
  let raf = 0;
  let last = 0;
  let from: Palette = PALETTES[view.sky];
  let to: Palette = PALETTES[view.sky];
  let turn = 1;
  let pal = to;
  let front: HTMLCanvasElement | null = null;
  let tinted: HTMLCanvasElement | null = null;
  let tintKey = "";
  const cam = { x: TOWN_W / 2, y: 0, z: 1 };
  let light = view.houses.map(() => 0);
  let farDark = view.far;
  let moonK = view.bigMoon ? 1 : 0;
  let act: { what: "car" | "train" | "walker" | "flash"; at: number } | null = null;
  let clock = view.clock;

  const HOUSE_TOP = 460;
  /** Будинки, вулиця й ліхтарі при денному світлі — перемальовуємо лише коли щось змінилось */
  function bake() {
    front = canvas(TOWN_W * S, (HOUSE_TOP + STREET_H) * S);
    const q = front.getContext("2d")!;
    q.scale(S, S);
    q.translate(0, HOUSE_TOP);
    drawStreet(q);
    // тіні від будинків на тротуарі
    for (const x of view.houses) {
      q.fillStyle = "rgba(0,0,0,.35)";
      q.beginPath();
      q.ellipse(x.x + 14, 4, HOUSE_W * 0.58, 11, 0, 0, 7);
      q.fill();
    }
    for (const x of view.houses) {
      q.save();
      q.translate(x.x, 0);
      drawHouse(q, x.kind, x.state);
      q.restore();
    }
    for (const x of lampSpots(view.houses)) drawLamp(q, x);
    tintKey = "";
  }

  /** Множимо денний малюнок на колір ночі; відбиток у калюжах беремо з нього ж */
  function tint() {
    const key = pal.ambient.map((c) => c | 0).join();
    if (!front || (tinted && key === tintKey)) return;
    tintKey = key;
    if (!tinted || tinted.width !== front.width || tinted.height !== front.height) tinted = canvas(front.width, front.height);
    const q = tinted.getContext("2d")!;
    q.globalCompositeOperation = "source-over";
    q.clearRect(0, 0, tinted.width, tinted.height);
    q.drawImage(front, 0, 0);
    q.globalCompositeOperation = "multiply";
    q.fillStyle = css(pal.ambient);
    q.fillRect(0, 0, tinted.width, tinted.height);
    q.globalCompositeOperation = "destination-in";
    q.drawImage(front, 0, 0);
    q.globalCompositeOperation = "source-over";
  }

  const spot = (sprite: HTMLCanvasElement, x: number, y: number, r: number, a: number, ry = r) => {
    if (a <= 0.004) return;
    g.globalAlpha = Math.min(1, a);
    g.drawImage(sprite, x - r, y - ry, r * 2, ry * 2);
  };

  function sky(t: number) {
    const q = g.createLinearGradient(0, -skyH, 0, -150);
    pal.sky.forEach((c, i) => q.addColorStop(i / 3, css(c)));
    g.fillStyle = q;
    g.fillRect(-400, -skyH - 400, TOWN_W + 800, skyH + 480);
    if (pal.stars > 0.02) {
      g.fillStyle = "#fff";
      for (const s of stars) {
        g.globalAlpha = pal.stars * (view.calm ? 0.7 : 0.45 + 0.4 * Math.sin(t * 1.3 + s.p));
        g.fillRect(s.x, -skyH + s.y * (skyH - 260), s.r, s.r);
      }
    }
    g.globalAlpha = 1;
    // сонце при самих дахах
    if (pal.sun > 0.02) {
      spot(warm, TOWN_W * 0.7, -330, 420, pal.sun * 0.6);
      g.globalAlpha = pal.sun;
      g.fillStyle = "#ffe9b8";
      g.beginPath();
      g.arc(TOWN_W * 0.7, -372, 44, 0, 7);
      g.fill();
      g.globalAlpha = 1;
    }
    if (pal.moon > 0.02) {
      const R = 46 + 118 * moonK;
      const mx = TOWN_W * (0.8 - 0.3 * moonK);
      const my = (-openH + 110) * (1 - moonK) - MOON_Y * moonK;
      spot(cold, mx, my, R * 3.1, pal.moon * 0.42);
      g.globalAlpha = pal.moon;
      const m = g.createRadialGradient(mx - R * 0.3, my - R * 0.3, R * 0.1, mx, my, R);
      m.addColorStop(0, "#fffbe9");
      m.addColorStop(0.75, "#ece3c4");
      m.addColorStop(1, "#c9bd98");
      g.fillStyle = m;
      g.beginPath();
      g.arc(mx, my, R, 0, 7);
      g.fill();
      g.fillStyle = "rgba(150,135,100,.24)";
      for (const [x, y, r] of [
        [-0.35, -0.2, 0.2],
        [0.3, 0.25, 0.26],
        [0.1, -0.5, 0.12],
        [-0.2, 0.45, 0.14],
        [0.55, -0.2, 0.1],
        [-0.62, 0.2, 0.09],
      ]) {
        g.beginPath();
        g.arc(mx + x * R, my + y * R, r * R, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    // хмари
    for (const c of drift) {
      const W = 520 * c.s;
      const x = ((c.x + (view.calm ? 0 : t * c.v)) % (TOWN_W + W * 2)) - W;
      g.globalAlpha = 0.5 * pal.cloud;
      g.drawImage(clouds[c.k], x, -openH + 20 + c.y * (openH - 540), W, 170 * c.s);
    }
    g.globalAlpha = 1;
  }

  function distance(t: number) {
    g.fillStyle = css(mix(pal.far, pal.sky[3], 0.32));
    g.fill(far.back);
    // ратуша з годинником фази
    const tx = TOWN_W * 0.245;
    g.fillStyle = css(pal.far);
    g.fillRect(tx - 34, -500, 68, 420);
    g.beginPath();
    g.moveTo(tx - 44, -498);
    g.lineTo(tx, -596);
    g.lineTo(tx + 44, -498);
    g.fill();
    g.fillRect(tx - 1.5, -630, 3, 40);
    g.fillRect(tx - 42, -502, 84, 8);
    spot(warm, tx, -456, 60, 0.35 * pal.lamps);
    g.globalAlpha = 1;
    g.fillStyle = css(mix(hex("#f2e4bb"), pal.far, 0.12));
    g.beginPath();
    g.arc(tx, -456, 25, 0, 7);
    g.fill();
    g.strokeStyle = css(pal.near);
    g.lineCap = "round";
    const hand = (a: number, l: number, lw: number) => {
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(tx, -456);
      g.lineTo(tx + Math.sin(a) * l, -456 - Math.cos(a) * l);
      g.stroke();
    };
    hand(clock * Math.PI * 2, 19, 3);
    hand((clock * Math.PI * 2) / 12 + (view.sky === "night" ? 0 : 3.6), 12, 4);

    g.fillStyle = css(pal.far);
    g.fill(far.front);
    // дим
    if (!view.calm)
      for (const [i, c] of far.chimneys.entries()) {
        if (i % 3) continue;
        for (let k = 0; k < 5; k++) {
          const p = (t * 0.09 + k / 5 + i * 0.13) % 1;
          g.globalAlpha = 0.16 * (1 - p) * Math.min(1, p * 5);
          g.fillStyle = css(mix(pal.fog, pal.far, 0.3));
          g.beginPath();
          g.arc(c.x + p * 46 + Math.sin(p * 6 + i) * 6, c.y - p * 90, 6 + p * 22, 0, 7);
          g.fill();
        }
      }
    g.globalAlpha = 1;
    // далекі вікна: гаснуть, коли хтось упорався
    if (pal.lamps > 0.05) {
      g.fillStyle = "#ffd287";
      for (const q of far.windows) {
        if (q.at < farDark) continue;
        g.globalAlpha = pal.lamps * (0.4 + q.at * 0.5);
        g.fillRect(q.x, q.y, 5, 7);
      }
      g.globalAlpha = 1;
    }
    viaduct(t);
    // імла між далеким містом і вулицею
    const q = g.createLinearGradient(0, -330, 0, 0);
    q.addColorStop(0, css(pal.fog, 0));
    q.addColorStop(1, css(pal.fog, Math.min(0.75, pal.fogA * 1.5)));
    g.fillStyle = q;
    g.fillRect(-200, -330, TOWN_W + 400, 330);
  }

  function viaduct(t: number) {
    const y = -318;
    g.fillStyle = css(mix(pal.far, pal.near, 0.45));
    g.fillRect(-300, y, TOWN_W + 600, 13);
    for (let x = -40; x < TOWN_W + 80; x += 118) {
      g.fillRect(x, y, 14, 330);
      g.beginPath();
      g.moveTo(x + 14, y + 44);
      g.quadraticCurveTo(x + 66, y + 4, x + 118, y + 44);
      g.lineTo(x + 118, y + 10);
      g.lineTo(x + 14, y + 10);
      g.fill();
    }
    if (act?.what !== "train") return;
    const p = (t - act.at) / 9;
    if (p > 1) return void (act = null);
    const x0 = TOWN_W + 200 - p * (TOWN_W + 1500);
    const body = css(mix(pal.near, hex("#2c1a1c"), 0.4));
    for (let k = 0; k < 6; k++) {
      const x = x0 + k * 182;
      g.fillStyle = body;
      if (!k) {
        // паровоз
        g.fillRect(x + 30, y - 40, 116, 38);
        g.fillRect(x + 112, y - 62, 52, 60);
        g.fillRect(x + 50, y - 66, 16, 28);
        g.beginPath();
        g.moveTo(x + 8, y - 2);
        g.lineTo(x + 32, y - 30);
        g.lineTo(x + 32, y - 2);
        g.fill();
        spot(warm, x + 18, y - 26, 130, 0.8);
        g.globalAlpha = 1;
        for (let i = 0; i < 12; i++) {
          g.globalAlpha = 0.32 * (1 - i / 12);
          g.fillStyle = css(mix(pal.fog, [255, 255, 255], 0.3));
          g.beginPath();
          g.arc(x + 58 + i * 34, y - 78 - i * 5 - Math.sin(t * 3 + i) * 5, 13 + i * 4, 0, 7);
          g.fill();
        }
        g.globalAlpha = 1;
      } else {
        g.fillRect(x, y - 52, 172, 50);
        g.fillStyle = "#ffcf80";
        for (let i = 0; i < 6; i++) g.fillRect(x + 12 + i * 26, y - 42, 17, 19);
      }
      g.fillStyle = css(pal.near);
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.arc(x + 26 + i * 40, y - 3, 8, 0, 7);
        g.fill();
      }
    }
  }

  function street(t: number) {
    tint();
    if (!tinted) return;
    g.drawImage(tinted, 0, -HOUSE_TOP, TOWN_W, HOUSE_TOP + STREET_H);
    // відбиток у мокрій бруківці
    g.save();
    g.beginPath();
    g.rect(0, 46, TOWN_W, STREET_H);
    g.clip();
    g.globalAlpha = view.rain ? 0.34 : 0.17 + pal.lamps * 0.1;
    g.translate(0, 40);
    g.scale(1, -0.5);
    g.drawImage(tinted, 0, 0, tinted.width, HOUSE_TOP * S, 0, -HOUSE_TOP, TOWN_W, HOUSE_TOP);
    g.restore();
    g.globalAlpha = 1;

    g.globalCompositeOperation = "lighter";
    // ліхтарі
    for (const [i, x] of lampSpots(view.houses).entries()) {
      const flick = view.calm || (i * 7 + 3) % 5 ? 1 : Math.sin(t * 23) + Math.sin(t * 7.3) > 1.5 ? 0.35 : 1;
      const a = pal.lamps * flick;
      if (a < 0.03) continue;
      spot(warm, x, -LAMP_H + 20, 34, a);
      spot(warm, x, -LAMP_H + 26, 190, a * 0.36);
      spot(warm, x, 30, 170, a * 0.3, 42);
      spot(warm, x, 118, 22, a * 0.4, 90);
    }
    // вікна будинків
    for (const [i, q] of view.houses.entries()) {
      const k = light[i];
      const alarm = view.alarm === q.id;
      if (k > 0.02) {
        const f = view.calm ? 1 : 0.93 + 0.07 * Math.sin(t * 5 + i * 2.1);
        const power = k * f * (0.25 + 0.75 * pal.lamps);
        for (const r of houseWindows(q.kind)) {
          g.save();
          g.translate(q.x, 0);
          pane(g, r);
          g.globalAlpha = power * 0.85;
          g.fillStyle = "#e89a3e";
          g.fill();
          g.restore();
          spot(warm, q.x + r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) * 1.5, power * 0.34);
        }
        spot(warm, q.x, -PORTRAIT_Y, 58, power * 0.8);
        spot(warm, q.x - 45, 26, 90, power * 0.3, 26);
      }
      if (alarm) {
        const p = view.calm ? 0.8 : 0.55 + 0.45 * Math.sin(t * 5);
        spot(red, q.x, -PORTRAIT_Y, 130, p * 0.9);
        spot(red, q.x, -40, 210, p * 0.4);
        spot(red, q.x, 60, 190, p * 0.36, 50);
      }
    }
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    passers(t);
  }

  function passers(t: number) {
    if (act?.what === "car") {
      const p = (t - act.at) / 7.5;
      if (p > 1) act = null;
      else {
        const x = -420 + p * (TOWN_W + 900);
        const y = 122;
        g.globalCompositeOperation = "lighter";
        // промінь фар
        const q = g.createLinearGradient(x + 130, 0, x + 720, 0);
        q.addColorStop(0, "rgba(255,226,160,.5)");
        q.addColorStop(1, "rgba(255,226,160,0)");
        g.fillStyle = q;
        g.beginPath();
        g.moveTo(x + 132, y - 34);
        g.lineTo(x + 720, y - 110);
        g.lineTo(x + 720, y + 60);
        g.lineTo(x + 132, y - 22);
        g.fill();
        spot(warm, x + 134, y - 28, 60, 0.9);
        spot(red, x - 128, y - 26, 34, 0.7);
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        car(x, y, t);
      }
    }
    if (act?.what === "walker") {
      const p = (t - act.at) / 13;
      if (p > 1) act = null;
      else walker(-80 + p * (TOWN_W + 160), 92, t);
    }
  }

  /** Довге чорне авто тих часів */
  function car(x: number, y: number, t: number) {
    g.save();
    g.translate(x, y + Math.sin(t * 17) * 0.8);
    g.fillStyle = "rgba(0,0,0,.45)";
    g.beginPath();
    g.ellipse(0, 7, 160, 9, 0, 0, 7);
    g.fill();
    g.fillStyle = "#0b0b12";
    g.strokeStyle = "#46506a";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-136, -12);
    g.quadraticCurveTo(-140, -44, -104, -46);
    g.lineTo(-92, -84);
    g.quadraticCurveTo(-88, -92, -76, -92);
    g.lineTo(22, -92);
    g.quadraticCurveTo(32, -92, 38, -84);
    g.lineTo(54, -50);
    g.lineTo(116, -46);
    g.quadraticCurveTo(136, -42, 134, -12);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#2b3550";
    g.fillRect(-82, -83, 42, 30);
    g.fillRect(-32, -83, 36, 30);
    g.beginPath();
    g.moveTo(12, -83);
    g.lineTo(26, -83);
    g.lineTo(42, -53);
    g.lineTo(12, -53);
    g.fill();
    // пасажир у капелюсі
    g.fillStyle = "#07070c";
    g.beginPath();
    g.arc(-16, -62, 10, 0, 7);
    g.rect(-30, -73, 28, 4);
    g.rect(-24, -82, 16, 10);
    g.fill();
    for (const wx of [-88, 88]) {
      g.fillStyle = "#0b0b12";
      g.beginPath();
      g.arc(wx, -10, 27, Math.PI, 0);
      g.fill();
      g.fillStyle = "#050509";
      g.beginPath();
      g.arc(wx, -8, 19, 0, 7);
      g.fill();
      g.strokeStyle = "#7c86a0";
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(wx, -8, 10, 0, 7);
      for (let i = 0; i < 4; i++) {
        const a = t * 11 + (i * Math.PI) / 2;
        g.moveTo(wx, -8);
        g.lineTo(wx + Math.cos(a) * 10, -8 + Math.sin(a) * 10);
      }
      g.stroke();
    }
    g.restore();
  }

  /** Перехожий у капелюсі: кроки, пальто, довга тінь на стінах */
  function walker(x: number, y: number, t: number) {
    const step = Math.sin(t * 5.2);
    const figure = (alpha: number) => {
      g.globalAlpha = alpha;
      g.fillStyle = "#06070d";
      g.strokeStyle = "#06070d";
      g.lineWidth = 9;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(0, -38);
      g.lineTo(step * 13, 0);
      g.moveTo(0, -38);
      g.lineTo(-step * 13, 0);
      g.stroke();
      g.beginPath();
      g.moveTo(-10, -96);
      g.lineTo(11, -96);
      g.lineTo(18, -26 + step * 2);
      g.lineTo(-19, -26 - step * 2);
      g.closePath();
      g.fill();
      g.beginPath();
      g.arc(1, -106, 10, 0, 7);
      g.fill();
      g.fillRect(-16, -115, 35, 4);
      g.fillRect(-9, -127, 20, 14);
      g.globalAlpha = 1;
    };
    // тінь на стінах
    g.save();
    g.translate(x + 40, 0);
    g.scale(1.7, 2);
    g.transform(1, 0, -0.12, 1, 0, 0);
    figure(0.2 * pal.lamps);
    g.restore();
    g.save();
    g.translate(x, y);
    figure(1);
    g.restore();
  }

  function weather(t: number) {
    for (const f of fogs) {
      const W = 520 * f.s;
      const x = ((f.x + (view.calm ? 0 : t * f.v)) % (TOWN_W + W * 2)) - W;
      g.globalAlpha = pal.fogA * 0.85;
      g.drawImage(clouds[f.k], x, f.y - 60 * f.s, W, 110 * f.s);
    }
    g.globalAlpha = 1;
    if (view.rain) {
      g.strokeStyle = css(mix(pal.fog, [255, 255, 255], 0.35), 0.34);
      g.lineWidth = 1.6;
      g.beginPath();
      const H = skyH + STREET_H;
      for (const d of drops) {
        const y = view.calm ? d.y * H : ((d.y + t * d.v * 1.15) % 1) * H;
        const x = ((d.x - y * 0.16 + TOWN_W * 2) % (TOWN_W * 1.1)) - 40;
        g.moveTo(x, -skyH + y);
        g.lineTo(x - d.l * 0.16, -skyH + y + d.l);
      }
      g.stroke();
    }
  }

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    // 30 кадрів на секунду вистачає, а ноутбук біля телевізора не гріється
    if (now - last < 31) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    draw(now / 1000, dt);
  }

  function draw(t: number, dt: number) {
    if (!w || !h) return;
    if (turn < 1) {
      turn = view.calm ? 1 : Math.min(1, turn + dt / 2.6);
      pal = blend(from, to, turn * turn * (3 - 2 * turn));
    }
    const ease = view.calm ? 1 : 1 - Math.exp(-dt * 2.2);
    const f = view.focus && view.houses.find((x) => x.id === view.focus!.id);
    cam.z += ((f ? view.focus!.zoom : 1) - cam.z) * ease;
    cam.x += ((f ? f.x - (sideOf(f.x) * 0.24 * TOWN_W) / view.focus!.zoom : TOWN_W / 2) - cam.x) * ease;
    cam.y += ((f ? 1 : 0) - cam.y) * ease;
    farDark += (view.far - farDark) * ease;
    moonK += ((view.bigMoon ? 1 : 0) - moonK) * ease;
    clock += (view.clock - clock) * ease;
    view.houses.forEach((q, i) => {
      const on = q.state === "home" && (view.lit === "all" || (view.lit !== "none" && view.lit.includes(q.id)));
      // вікна гаснуть одне за одним
      light[i] = (light[i] ?? 0) + ((on ? 1 : 0) - (light[i] ?? 0)) * (view.calm ? 1 : 1 - Math.exp(-dt * (1 + ((i * 37) % 11) / 5)));
    });
    // камера: точка (cam.x, трохи вище дверей) лишається в центрі
    const cx = Math.max(TOWN_W / 2 / cam.z, Math.min(TOWN_W - TOWN_W / 2 / cam.z, cam.x));
    const H = h / S;
    const baseY = H - STREET_H;
    const cy = baseY - 150 * cam.y;
    const maxY = H - H / 2 / cam.z;
    const yy = Math.min(maxY, cam.y > 0.01 ? H / 2 + (cy - H / 2) * cam.y : H / 2);
    const z = S * cam.z;
    const ox = w / 2 - cx * z;
    const oy = h / 2 - yy * z;
    g.setTransform(z, 0, 0, z, ox, oy + baseY * z);
    onCamera(`matrix(${cam.z},0,0,${cam.z},${(ox / dpr).toFixed(2)},${((h / 2 - yy * z) / dpr).toFixed(2)})`);
    g.globalAlpha = 1;
    sky(t);
    distance(t);
    street(t);
    weather(t);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (act?.what === "flash") {
      const p = (t - act.at) / 0.9;
      if (p > 1) act = null;
      else {
        g.globalAlpha = view.calm ? 0.2 : (1 - p) * (Math.sin(p * 30) > -0.2 ? 0.75 : 0.15);
        g.fillStyle = "#e8efff";
        g.fillRect(0, 0, w, h);
        g.globalAlpha = 1;
      }
    }
    // темні кути
    const v = g.createRadialGradient(w / 2, h * 0.52, h * 0.45, w / 2, h * 0.52, w * 0.66);
    v.addColorStop(0, "rgba(3,3,12,0)");
    v.addColorStop(1, `rgba(3,3,12,${0.35 + 0.4 * pal.lamps})`);
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
  }

  let dpr = 1;
  const api: Town = {
    set(next) {
      const houses = next.houses.map((x) => x.id + x.state + x.kind + x.x).join();
      const old = view.houses.map((x) => x.id + x.state + x.kind + x.x).join();
      if (next.sky !== view.sky) {
        from = pal;
        to = PALETTES[next.sky];
        turn = 0;
      }
      view = next;
      if (houses !== old && w) bake();
    },
    play(what) {
      act = { what, at: performance.now() / 1000 };
    },
    resize(cw, ch, top) {
      // Більше за 1920 точок у ширину сцені не треба
      dpr = Math.min(window.devicePixelRatio || 1, 1920 / Math.max(1, cw));
      w = el.width = Math.max(1, Math.round(cw * dpr));
      h = el.height = Math.max(1, Math.round(ch * dpr));
      S = w / TOWN_W;
      skyH = Math.max(420, h / S - STREET_H);
      openH = Math.max(420, skyH - (top * dpr) / S);
      tinted = null;
      bake();
    },
    dispose() {
      cancelAnimationFrame(raf);
    },
  };
  raf = requestAnimationFrame(frame);
  // Шрифт вивісок міг ще не завантажитись
  void document.fonts?.load("900 17px 'Playfair Display Variable'", "ХЛІБ").then(() => w && bake());
  return api;
}
