import type { BlurryEffect } from "@vechirka/shared";

/**
 * Сім способів сховати кадр. p — скільки вже проявилось (0…1), t — секунди (для рухомих ефектів).
 * Усе малюється на canvas; розмиття й тепловізор зроблено зменшенням, без ctx.filter: його нема в Safari.
 */
export type Pic = HTMLImageElement;

const rnd = (seed: number) => () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647;
const order = (n: number, seed: number) => {
  const r = rnd(seed + 7);
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const clamp = (v: number) => Math.max(0, Math.min(1, v));

const spare = [0, 1].map(() => (typeof document === "undefined" ? null : document.createElement("canvas")));
/** Зменшена копія кадру: cols клітинок завширшки. Зменшуємо у два кроки, щоб не рябіло */
function small(img: Pic, cols: number, ratio: number, k = 0) {
  const c = spare[k]!;
  c.width = Math.max(2, Math.round(cols));
  c.height = Math.max(2, Math.round(cols / ratio));
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

const HEAT = [
  [16, 10, 54],
  [70, 20, 140],
  [180, 30, 130],
  [240, 80, 60],
  [252, 176, 50],
  [255, 250, 200],
];

/** Перестановка «каші» після k виправлень: щоразу один шматок стає на своє місце */
const mixes = new Map<string, number[][]>();
function mixSteps(n: number, seed: number) {
  const key = `${n}-${seed}`;
  let s = mixes.get(key);
  if (!s) {
    const cur = order(n, seed);
    s = [[...cur]];
    for (const home of order(n, seed + 99)) {
      if (cur[home] === home) continue;
      const at = cur.indexOf(home);
      [cur[home], cur[at]] = [cur[at], cur[home]];
      s.push([...cur]);
    }
    if (mixes.size > 6) mixes.clear();
    mixes.set(key, s);
  }
  return s;
}

export function drawVeil(g: CanvasRenderingContext2D, img: Pic, effect: BlurryEffect, seed: number, p: number, t: number, W: number, H: number, calm: boolean) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  if (p >= 1) return void g.drawImage(img, 0, 0, W, H);
  const ratio = W / H;
  switch (effect) {
    case "pixel": {
      // Сітка дрібнішає ривками: плавна рябіла б
      const q = Math.floor(clamp(p) * 22) / 22;
      const cols = 5 * Math.pow(170 / 5, Math.pow(q, 1.15));
      const c = small(img, cols, ratio);
      g.imageSmoothingEnabled = false;
      g.drawImage(c, 0, 0, W, H);
      return;
    }
    case "blur": {
      const cols = 4 * Math.pow(260 / 4, Math.pow(p, 1.6));
      softDraw(g, small(img, cols, ratio), W, H);
      return;
    }
    case "zoom": {
      const r = rnd(seed);
      const fx = 0.32 + r() * 0.36;
      const fy = 0.32 + r() * 0.36;
      const z = 15 * Math.pow(1 / 15, Math.pow(p, 0.85));
      const w = img.naturalWidth / z;
      const h = img.naturalHeight / z;
      g.drawImage(img, (img.naturalWidth - w) * fx, (img.naturalHeight - h) * fy, w, h, 0, 0, W, H);
      return;
    }
    case "tiles": {
      const cols = ratio > 1 ? 9 : 6;
      const rows = Math.max(4, Math.round(cols / ratio));
      g.drawImage(img, 0, 0, W, H);
      const seq = order(cols * rows, seed);
      const open = Math.pow(p, 1.1) * cols * rows * 1.03;
      seq.forEach((cell, i) => {
        const k = clamp(open - i);
        if (k >= 1) return;
        const x = (cell % cols) * (W / cols);
        const y = Math.floor(cell / cols) * (H / rows);
        const s = calm ? 1 : 1 - k;
        const w = Math.ceil(W / cols) + 1;
        const h = Math.ceil(H / rows) + 1;
        g.fillStyle = (cell + Math.floor(cell / cols)) % 2 ? "#2b2140" : "#372a52";
        g.fillRect(x + (w * (1 - s)) / 2, y + (h * (1 - s)) / 2, w * s, h * s);
      });
      return;
    }
    case "peep": {
      const r = rnd(seed);
      const a = r() * 6.28;
      const sp = calm ? 0.35 : 0.75;
      const x = W * (0.5 + 0.34 * Math.sin(t * sp + a));
      const y = H * (0.5 + 0.32 * Math.sin(t * sp * 1.37 + a * 2));
      const R = Math.min(W, H) * (0.085 + 0.2 * p) + Math.hypot(W, H) * Math.pow(p, 5) * 0.95;
      g.fillStyle = "#0d0a16";
      g.fillRect(0, 0, W, H);
      g.save();
      g.beginPath();
      g.arc(x, y, R, 0, 7);
      g.clip();
      g.drawImage(img, 0, 0, W, H);
      g.restore();
      g.lineWidth = Math.max(4, W / 160);
      g.strokeStyle = "#ffd75e";
      g.beginPath();
      g.arc(x, y, R, 0, 7);
      g.stroke();
      return;
    }
    case "shuffle": {
      const cols = ratio > 1 ? 6 : 4;
      const rows = Math.max(3, Math.round(cols / ratio));
      const steps = mixSteps(cols * rows, seed);
      const f = Math.pow(p, 1.05) * (steps.length - 1) * 1.02;
      const i = Math.min(steps.length - 1, Math.floor(f));
      const next = steps[Math.min(steps.length - 1, i + 1)];
      // Останню третину кроку два шматки їдуть назустріч
      const k = calm ? 0 : clamp((f - i - 0.6) / 0.4);
      const w = W / cols;
      const h = H / rows;
      const sw = img.naturalWidth / cols;
      const sh = img.naturalHeight / rows;
      const moving: (() => void)[] = [];
      g.fillStyle = "#1b1428";
      g.fillRect(0, 0, W, H);
      steps[i].forEach((piece, at) => {
        const to = next[at] === piece ? at : next.indexOf(piece);
        const x = ((at % cols) * (1 - k) + (to % cols) * k) * w;
        const y = (Math.floor(at / cols) * (1 - k) + Math.floor(to / cols) * k) * h;
        const draw = () => g.drawImage(img, (piece % cols) * sw, Math.floor(piece / cols) * sh, sw, sh, x, y, w + 0.7, h + 0.7);
        if (to !== at && k > 0) moving.push(draw);
        else draw();
      });
      moving.forEach((d) => d());
      return;
    }
    case "heat": {
      const cols = 7 * Math.pow(230 / 7, Math.pow(clamp(p / 0.82), 1.1));
      const c = small(img, cols, ratio);
      const cg = c.getContext("2d")!;
      const d = cg.getImageData(0, 0, c.width, c.height);
      const a = d.data;
      // Справжні кольори повертаються лише наприкінці
      const real = clamp((p - 0.7) / 0.28);
      const turn = (seed % 5) / 5;
      for (let i = 0; i < a.length; i += 4) {
        let l = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255;
        l = Math.abs(((l * 0.92 + turn) % 1) * 2 - 1);
        const v = l * (HEAT.length - 1);
        const j = Math.min(HEAT.length - 2, Math.floor(v));
        for (let q = 0; q < 3; q++) {
          const h = HEAT[j][q] + (HEAT[j + 1][q] - HEAT[j][q]) * (v - j);
          a[i + q] = h + (a[i + q] - h) * real;
        }
      }
      cg.putImageData(d, 0, 0);
      softDraw(g, c, W, H);
      return;
    }
  }
}

/** М'яке збільшення: спершу вчетверо, потім до повного розміру — без видимих квадратів */
function softDraw(g: CanvasRenderingContext2D, c: HTMLCanvasElement, W: number, H: number) {
  const mid = spare[1]!;
  mid.width = Math.min(W, c.width * 4);
  mid.height = Math.min(H, c.height * 4);
  const m = mid.getContext("2d")!;
  m.imageSmoothingQuality = "high";
  // Півклітинки по краях розтягуємо, щоб не було облямівки
  m.drawImage(c, 0.5, 0.5, c.width - 1, c.height - 1, 0, 0, mid.width, mid.height);
  g.drawImage(mid, 0, 0, W, H);
}
