/**
 * Малюнки «До перших півнів»: хата згори, гості зі свічками, духи, нечисть, півень.
 * Туш і пласкі фарби. Фігура стоїть на підлозі в точці (0, 0), y вниз; світло й темряву накладає Hut.tsx.
 */
import { NIGHT, NIGHT_DOORS, NIGHT_WALLS, nightFurniture, type NightRect, type NightThing } from "@vechirka/shared";
import { INK, tone, type G } from "../ice/paint";
import { el, path } from "../claw/paint";

const TAU = Math.PI * 2;
const { w: W, h: H } = NIGHT;
export const HUT = { plank: "#8a6240", plank2: "#7e5838", seam: "#5e3f27", clay: "#a48a66", straw: "#b0914f", wall: "#e8dcc0", wallTop: "#4a3222", log: "#6b4a30", red: "#a92d24", iron: "#59636a", bone: "#efe6d2", wax: "#f6ecd0" };

const rect = (g: G, x: number, y: number, w: number, h: number, fill: string, lw = 4, r = 6) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
  if (lw) {
    g.strokeStyle = INK;
    g.lineWidth = lw;
    g.stroke();
  }
};
const lines = (g: G, pts: number[][], color: string, w: number) => {
  g.beginPath();
  for (const [ax, ay, bx, by] of pts) {
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
  }
  g.strokeStyle = color;
  g.lineWidth = w;
  g.stroke();
};
/** Стала «випадковість»: дошки й соломинки щокадру ті самі */
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};

// ---------- Хата ----------

/** Вишита смуга: ромби й хрестики */
function stitch(g: G, x: number, y: number, w: number, color = HUT.red) {
  for (let i = 0; i * 18 < w - 10; i++) {
    const cx = x + 9 + i * 18;
    g.beginPath();
    if (i % 2) {
      g.moveTo(cx - 5, y - 5);
      g.lineTo(cx + 5, y + 5);
      g.moveTo(cx + 5, y - 5);
      g.lineTo(cx - 5, y + 5);
      g.strokeStyle = INK;
      g.lineWidth = 2.5;
      g.stroke();
    } else {
      g.moveTo(cx, y - 7);
      g.lineTo(cx + 7, y);
      g.lineTo(cx, y + 7);
      g.lineTo(cx - 7, y);
      g.closePath();
      g.fillStyle = color;
      g.fill();
    }
  }
}

function floor(g: G) {
  // Світлиця й ванькир — дошки, комора й сіни — глина, хлів — солома
  const planks = (x: number, y: number, w: number, h: number) => {
    rect(g, x, y, w, h, HUT.plank, 0, 0);
    for (let j = 0; j * 50 < h; j++) {
      if (j % 2) {
        g.fillStyle = HUT.plank2;
        g.fillRect(x, y + j * 50, w, 50);
      }
      const cut = noise(j + x) * w * 0.6 + w * 0.2;
      lines(g, [[x, y + j * 50, x + w, y + j * 50], [x + cut, y + j * 50, x + cut, y + j * 50 + 50]], HUT.seam, 3);
      el(g, x + cut - 14, y + j * 50 + 12, 2.5, 2.5, HUT.seam, 0);
      el(g, x + cut + 14, y + j * 50 + 38, 2.5, 2.5, HUT.seam, 0);
    }
  };
  planks(560, 0, 680, H);
  planks(1240, 0, 560, 450);
  const clay = (x: number, y: number, w: number, h: number, base: string, k: number) => {
    rect(g, x, y, w, h, base, 0, 0);
    for (let i = 0; i < 26; i++) el(g, x + noise(i + k) * w, y + noise(i + k + 50) * h, 14 + noise(i + k + 90) * 34, 7 + noise(i + k + 70) * 10, tone(base, i % 2 ? -0.07 : 0.07), 0);
  };
  clay(0, 0, 560, 450, HUT.clay, 1);
  clay(0, 450, 560, 450, "#96795a", 200);
  clay(1240, 450, 560, 450, HUT.straw, 400);
  for (let i = 0; i < 150; i++) {
    const x = 1262 + noise(i + 600) * 530;
    const y = 472 + noise(i + 800) * 420;
    const a = noise(i + 900) * TAU;
    lines(g, [[x, y, x + Math.cos(a) * 22, y + Math.sin(a) * 22]], i % 3 ? "#d8bb6c" : "#8b6d33", 3);
  }
  // Кругла доріжка під котлом і килимок у ванькирі
  el(g, NIGHT.pot.x, NIGHT.pot.y, 176, 176, "#7a2a22", 4);
  el(g, NIGHT.pot.x, NIGHT.pot.y, 156, 156, "#e8d9b4", 0);
  el(g, NIGHT.pot.x, NIGHT.pot.y, 138, 138, "#35524f", 0);
  g.save();
  g.translate(NIGHT.pot.x, NIGHT.pot.y);
  for (let i = 0; i < 24; i++) {
    g.rotate(TAU / 24);
    path(g, "M0 -154l7 8l-7 8l-7 -8z", HUT.red, 0);
    if (i % 2) path(g, "M0 -128l11 18l-11 18l-11 -18z", "#d9a441", 0);
  }
  g.restore();
  rect(g, 1330, 262, 190, 96, "#53334a", 4, 4);
  stitch(g, 1338, 280, 176, "#d9a441");
  stitch(g, 1338, 340, 176, "#d9a441");
}

const THING: Record<NightThing, (g: G, w: number, h: number) => void> = {
  stove(g, w, h) {
    rect(g, 0, -8, w, h + 8, HUT.wall, 5, 10);
    rect(g, 10, 2, w - 20, h * 0.42, "#f7efdc", 0, 6);
    stitch(g, 14, h * 0.5, w - 26);
    path(g, `M${w / 2 - 46} ${h}V${h * 0.78}q46 -44 92 0V${h}z`, "#160d08", 4);
    path(g, `M${w / 2 - 28} ${h}q6 -26 16 -14q6 -26 18 -4q12 -20 22 18z`, "#e8622c", 0);
    path(g, `M${w / 2 - 12} ${h}q8 -18 14 -6q8 -10 12 6z`, "#ffd06b", 0);
    // Півник і квітка на комині
    path(g, `M26 ${h - 20}q-4 -26 18 -24q14 2 16 20z`, HUT.red, 0);
    path(g, `M${w - 62} ${h - 18}q14 -34 30 0`, null, 4, "#3f7a58");
    el(g, w - 47, h - 38, 8, 8, "#d9a441", 0);
  },
  table(g, w, h) {
    rect(g, 0, 0, w, h, "#9a6a3c", 5, 8);
    lines(g, [[8, h / 3, w - 8, h / 3], [8, (h * 2) / 3, w - 8, (h * 2) / 3]], "#6f4926", 3);
    rect(g, w * 0.3, 0, w * 0.4, h, HUT.bone, 3, 0);
    stitch(g, w * 0.32, 14, w * 0.38);
    stitch(g, w * 0.32, h - 14, w * 0.38);
    el(g, w * 0.17, h * 0.42, 19, 19, "#5b7f86", 4);
    el(g, w * 0.17, h * 0.42, 11, 11, "#a9c3bd", 0);
    path(g, `M${w * 0.76} ${h * 0.5}q16 -22 34 -4q4 20 -16 22q-18 0 -18 -18z`, "#c98a4b", 4);
  },
  chest(g, w, h) {
    rect(g, 0, 0, w, h, "#3d6660", 5, 8);
    rect(g, 6, 6, w - 12, h * 0.5, "#4c7d75", 0, 5);
    for (const x of [0.16, 0.78]) rect(g, w * x, 0, 9, h, HUT.iron, 3, 0);
    path(g, `M${w / 2} ${h * 0.12}l12 13l-12 13l-12 -13z`, "#d9a441", 3);
    rect(g, w / 2 - 9, h * 0.52, 18, 20, "#d9a441", 3, 3);
  },
  bench(g, w, h) {
    rect(g, 0, 4, w, h - 8, "#8a5c33", 5, 10);
    lines(g, [[10, h / 2, w - 10, h / 2]], "#5f3e21", 3);
    el(g, 18, h / 2 - 9, 3, 3, INK, 0);
    el(g, w - 18, h / 2 + 9, 3, 3, INK, 0);
  },
  barrel(g, w, h) {
    el(g, w / 2, h / 2, w / 2, h / 2, "#7a5231", 5);
    el(g, w / 2, h / 2, w / 2 - 9, h / 2 - 9, "#9c6d43", 4);
    lines(g, [[w * 0.33, 14, w * 0.33, h - 14], [w * 0.52, 10, w * 0.52, h - 10], [w * 0.71, 15, w * 0.71, h - 15]], "#6b4527", 3);
    el(g, w * 0.62, h * 0.36, 6, 6, INK, 0);
  },
  shelf(g, w, h) {
    rect(g, 0, 0, w, h, "#6f4a2c", 5, 4);
    const jars = ["#4fa88a", "#c9573f", "#d9a441", "#7d6ba8", "#8cc152"];
    for (let i = 0; i * 42 < w - 40; i++) {
      const c = jars[i % 5];
      if (i % 4 === 3) path(g, `M${22 + i * 42} ${h - 12}q-12 -22 0 -34q12 12 0 34z`, "#6f8a4a", 3);
      else {
        el(g, 24 + i * 42, h / 2 + 2, 15, 17, c, 3.5);
        el(g, 24 + i * 42, h / 2 - 6, 8, 5, HUT.bone, 2.5);
      }
    }
  },
  sacks(g, w, h) {
    path(g, `M${w * 0.44} ${h}q-14 -${h * 0.6} 14 -${h * 0.86}q${w * 0.2} -14 ${w * 0.4} 6q20 40 6 ${h * 0.8}z`, "#a78b5f", 5);
    path(g, `M4 ${h}q-12 -${h * 0.5} 14 -${h * 0.74}q${w * 0.2} -12 ${w * 0.38} 4q18 32 4 ${h * 0.7}z`, "#c0a577", 5);
    path(g, `M${w * 0.14} ${h * 0.3}q14 12 34 2M${w * 0.6} ${h * 0.18}q14 12 32 2`, null, 5, HUT.red);
  },
  bed(g, w, h) {
    rect(g, 0, 0, w, h, "#6f4a2c", 5, 8);
    const tall = h > w;
    rect(g, 9, 9, w - 18, h - 18, HUT.bone, 0, 6);
    if (tall) {
      rect(g, 20, 14, w - 40, 38, "#fff8e8", 4, 12);
      rect(g, 9, 70, w - 18, h - 79, "#8f3a2f", 4, 6);
      for (let j = 0; j * 34 < h - 110; j++) stitch(g, 16, 92 + j * 34, w - 30, "#f0c869");
    } else {
      rect(g, 14, 20, 38, h - 40, "#fff8e8", 4, 12);
      rect(g, 70, 9, w - 79, h - 18, "#8f3a2f", 4, 6);
      for (let j = 0; j * 30 < h - 40; j++) stitch(g, 78, 28 + j * 30, w - 100, "#f0c869");
    }
  },
  cradle(g, w, h) {
    path(g, `M0 10q${w / 2} 22 ${w} 0v${h - 22}q-${w / 2} 26 -${w} 0z`, "#85592f", 5);
    path(g, `M12 22q${w / 2 - 12} 16 ${w - 24} 0v${h - 46}q-${w / 2 - 12} 18 -${w - 24} 0z`, "#2b1a10", 0);
    path(g, `M22 30q${w / 2 - 22} 12 ${w - 44} 0v${h - 58}q-${w / 2 - 22} 12 -${w - 44} 0z`, "#b9c7b4", 3);
    el(g, w * 0.3, h * 0.48, 3.5, 5, "#e5484d", 0);
    el(g, w * 0.4, h * 0.48, 3.5, 5, "#e5484d", 0);
  },
  trunk(g, w, h) {
    rect(g, 0, 0, w, h, "#7b4a34", 5, 10);
    rect(g, 7, 7, w - 14, h * 0.4, "#935c42", 0, 6);
    if (h > w) lines(g, [[0, h * 0.3, w, h * 0.3], [0, h * 0.7, w, h * 0.7]], INK, 6);
    else lines(g, [[w * 0.25, 0, w * 0.25, h], [w * 0.75, 0, w * 0.75, h]], INK, 6);
    rect(g, w / 2 - 11, h / 2 - 13, 22, 26, "#d9a441", 3.5, 4);
    el(g, w / 2, h / 2 - 2, 3.5, 3.5, INK, 0);
  },
  hay(g, w, h) {
    path(g, `M0 ${h}q-8 -${h * 0.7} ${w * 0.3} -${h * 0.92}q${w * 0.3} -20 ${w * 0.55} 20q${w * 0.22} 40 ${w * 0.15} ${h * 0.84}z`, "#d1ab4f", 5);
    for (let i = 0; i < 26; i++) {
      const x = w * (0.12 + noise(i + 30) * 0.74);
      const y = h * (0.25 + noise(i + 60) * 0.66);
      lines(g, [[x, y, x + (noise(i) - 0.5) * 26, y + 20]], i % 2 ? "#a37d2c" : "#f0d27a", 3);
    }
    lines(g, [[w * 0.62, h * 0.7, w * 0.95, -6]], "#5f3e21", 7);
  },
  trough(g, w, h) {
    rect(g, 0, 0, w, h, "#76502f", 5, 14);
    rect(g, 13, 13, w - 26, h - 26, "#233b45", 4, 8);
    path(g, `M26 ${h * 0.42}q14 -8 28 0t28 0M${w * 0.56} ${h * 0.62}q12 -8 24 0t24 0`, null, 3, "#6f97a3");
  },
};

/** Нерухома хата: підлога, меблі, стіни. Малюється раз на розмір екрана */
export function paintHut(g: G, sets: readonly number[]) {
  g.lineJoin = g.lineCap = "round";
  floor(g);
  // Тінь від меблів і стін
  g.fillStyle = "rgba(20,12,8,.32)";
  const all = nightFurniture(sets);
  for (const { at } of all) g.fillRect(at[0] + 6, at[1] + 12, at[2] + 2, at[3] + 2);
  for (const [x, y, w, h] of NIGHT_WALLS) g.fillRect(x, y + 6, w + 5, h + 8);
  for (const { kind, at } of all) {
    g.save();
    g.translate(at[0], at[1]);
    THING[kind](g, at[2], at[3]);
    g.restore();
  }
  // Стіни: зруб згори, вибілений бік — до глядача
  for (const [x, y, w, h] of NIGHT_WALLS) {
    rect(g, x, y, w, h, HUT.log, 5, 3);
    const flat = w > h;
    if (flat) {
      rect(g, x + 3, y + h - 12, w - 6, 10, HUT.wall, 0, 0);
      for (let i = 1; i * 48 < w; i++) lines(g, [[x + i * 48, y + 3, x + i * 48, y + h - 13]], HUT.wallTop, 2.5);
    } else {
      if (y + h < H) rect(g, x + 3, y + h - 14, w - 6, 12, HUT.wall, 0, 0);
      for (let i = 1; i * 46 < h - 8; i++) lines(g, [[x + 4, y + i * 46, x + w - 4, y + i * 46]], HUT.wallTop, 2.5);
    }
  }
  // Одвірки
  for (const [x, y, w, h] of NIGHT_DOORS) {
    if (h > w) {
      rect(g, x - 4, y - 10, w + 8, 12, HUT.red, 4, 3);
      rect(g, x - 4, y + h - 2, w + 8, 12, HUT.red, 4, 3);
    } else {
      rect(g, x - 10, y - 4, 12, h + 8, HUT.red, 4, 3);
      rect(g, x + w - 2, y - 4, 12, h + 8, HUT.red, 4, 3);
    }
  }
  // Зовнішні стіни
  g.strokeStyle = INK;
  g.lineWidth = 46;
  g.strokeRect(-20, -20, W + 40, H + 40);
  g.strokeStyle = HUT.log;
  g.lineWidth = 32;
  g.strokeRect(-20, -20, W + 40, H + 40);
  g.fillStyle = HUT.wallTop;
  for (let i = 0; i < 36; i++) for (const y of [-35, H + 5]) g.fillRect(20 + i * 50, y, 3, 30);
  for (let i = 0; i < 18; i++) for (const x of [-35, W + 5]) g.fillRect(x, 20 + i * 50, 30, 3);
}

/** Двері, що грюкнули */
export function paintDoors(g: G) {
  for (const [x, y, w, h] of NIGHT_DOORS) {
    rect(g, x + 3, y, w - 6, h, "#8d5a31", 5, 3);
    if (h > w) lines(g, [[x + 6, y + h * 0.25, x + w - 6, y + h * 0.25], [x + 6, y + h * 0.75, x + w - 6, y + h * 0.75]], HUT.iron, 7);
    else lines(g, [[x + w * 0.25, y + 6, x + w * 0.25, y + h - 6], [x + w * 0.75, y + 6, x + w * 0.75, y + h - 6]], HUT.iron, 7);
  }
}

/** Котел: вариво кипить, під ним вогонь */
export function paintPot(g: G, t: number, calm: boolean) {
  const s = calm ? 0 : t / 1000;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const k = 1 + Math.sin(s * 9 + i * 2) * 0.18;
    g.save();
    g.translate(Math.cos(a) * 58, Math.sin(a) * 50 + 12);
    g.scale(k, k);
    path(g, "M0 -20q12 14 8 24q-8 8 -16 0q-5 -10 8 -24z", "#e8622c", 0);
    path(g, "M0 -9q6 8 4 13q-4 4 -8 0q-2 -5 4 -13z", "#ffd06b", 0);
    g.restore();
  }
  el(g, 0, 0, 60, 60, "#30373b", 5);
  el(g, 0, -2, 47, 47, "#1c2124", 3);
  el(g, 0, -1, 43, 43, "#5e9e3f", 0);
  el(g, -10, -9, 26, 20, "#7cc152", 0, 0.4);
  for (let i = 0; i < 6; i++) {
    const k = (s * 0.7 + i / 6) % 1;
    const a = i * 2.4;
    g.globalAlpha = 1 - k;
    el(g, Math.cos(a) * 24, Math.sin(a) * 22, 3 + k * 8, 3 + k * 8, "#c8ec8e", 2);
    g.globalAlpha = 1;
  }
  el(g, -58, 0, 7, 12, HUT.iron, 4);
  el(g, 58, 0, 7, 12, HUT.iron, 4);
}

// ---------- Речі ----------

const HERB: ((g: G) => void)[] = [
  (g) => {
    path(g, "M-7 14q3 -14 0 -18h14q-3 6 0 18q-7 5 -14 0z", HUT.bone, 3.5);
    path(g, "M-22 -3q2 -23 22 -23t22 23q-22 8 -44 0z", "#d8432f", 3.5);
    el(g, -9, -13, 4, 3.5, "#fff", 0);
    el(g, 6, -17, 4, 3.5, "#fff", 0);
    el(g, 12, -7, 3, 2.6, "#fff", 0);
  },
  (g) => {
    path(g, "M-16 18Q-22 -10 14 -24Q20 6 -16 18z", "#7fa8d8", 3.5);
    path(g, "M-18 21Q-4 2 9 -14M-10 9l-3 -11M-2 1l-1 -11M-7 6l10 1M1 -3l9 0", null, 2.6);
  },
  (g) => {
    el(g, 0, -2, 19, 18, "#cfe39a", 3.5);
    el(g, 0, -2, 11, 11, "#8cc152", 2.5);
    path(g, "M-8 -2q8 -7 16 0q-8 7 -16 0z", INK, 0);
    el(g, 4, -8, 3, 3, "#fff", 0);
  },
  (g) => {
    path(g, "M-3 -10q-14 2 -12 14q-10 4 -8 14q8 0 13 -9q4 5 1 13q10 -2 9 -13q7 6 14 6q1 -11 -9 -13q4 -14 -8 -12z", "#c98a4b", 3.5);
    path(g, "M0 -10q-16 -6 -14 -16q12 0 14 12q0 -16 9 -18q6 12 -6 21z", "#5f9e46", 3);
    el(g, -4, 0, 2, 2, INK, 0);
    el(g, 4, 0, 2, 2, INK, 0);
    path(g, "M-3 6q3 3 6 0", null, 2);
  },
  (g) => {
    path(g, "M0 22V-22", null, 4, "#2f6f58");
    for (const y of [-20, -9, 2, 13]) for (const s of [-1, 1]) path(g, `M0 ${y + 6}q${s * 6} -14 ${s * 18} -12q-2 13 -${s * 18} 12z`.replace("--", ""), "#4fa88a", 3);
  },
];
export function paintHerb(g: G, kind: number) {
  if (kind === 9) {
    path(g, "M0 -24q-2 10 -10 14q-14 8 -10 20q6 12 20 12t20 -12q4 -12 -10 -20q-8 -4 -10 -14z", "#fbf6e6", 3.5);
    path(g, "M0 -10q-8 14 -3 30M0 -10q8 14 3 30", null, 2.4, "#b79ac0");
    return;
  }
  HERB[kind]?.(g);
}

/** Вогник: still — не тремтить (так видає себе Перелесник) */
export function paintFlame(g: G, t: number, still = false, size = 1) {
  const s = still ? 0 : Math.sin(t / 70) * 1.6 + Math.sin(t / 43) * 1.1;
  g.save();
  g.scale(size, size * (still ? 1.12 : 1 + Math.sin(t / 90) * 0.1));
  path(g, `M${s.toFixed(1)} -19Q9 -5 5 2Q0 6 -5 2Q-9 -5 ${s.toFixed(1)} -19z`, "#f2902b", 0);
  path(g, `M${(s * 0.6).toFixed(1)} -11Q5 -2 2.5 2Q0 4 -2.5 2Q-5 -2 ${(s * 0.6).toFixed(1)} -11z`, "#fff2bd", 0);
  g.restore();
}

export interface GuestPose {
  color: string;
  /** Крок, радіани */
  walk: number;
  face: number;
  covered?: boolean;
  bag?: number;
  garlic?: boolean;
  t: number;
  still?: boolean;
  /** Злидень видмухує вогник 0…1 */
  breath?: number;
}

/** Де в гостя вогник відносно ніг: туди ж ставимо світло */
export const FLAME = { x: 24, y: -58 };

/** Гість у нічній сорочці й ковпаку, в руці свічка */
export function paintGuest(g: G, p: GuestPose) {
  const dark = tone(p.color, -0.35);
  const step = Math.sin(p.walk);
  el(g, 0, 2, 24, 9, "rgba(10,8,6,.4)", 0);
  g.save();
  g.scale(p.face, 1);
  el(g, -9, -2 - Math.max(0, step) * 7, 8, 6, "#e9b78d", 3.5);
  el(g, 9, -2 - Math.max(0, -step) * 7, 8, 6, "#e9b78d", 3.5);
  g.rotate(step * 0.05);
  // Торба за плечем
  if (p.bag) {
    const k = 0.7 + p.bag * 0.16;
    g.save();
    g.translate(-20, -30);
    g.scale(k, k);
    path(g, "M0 -16q-22 4 -20 22q6 14 22 12q14 -4 12 -22q-4 -12 -14 -12z", "#b7935c", 4);
    path(g, "M-9 -14q8 5 14 1", null, 4, HUT.red);
    g.restore();
  }
  path(g, "M-14 -48Q-24 -20 -23 -6Q0 4 23 -6Q24 -20 14 -48Q0 -56 -14 -48z", p.color, 4);
  path(g, "M-22 -12Q0 -2 22 -12", null, 3.5, dark);
  path(g, "M0 -46v14", null, 2.5, dark);
  if (p.garlic) for (const [x, y] of [[-9, -40], [0, -36], [9, -40]]) el(g, x, y, 5, 5.5, "#fbf6e6", 2.4);
  // Голова й ковпак
  el(g, 0, -62, 17, 16, "#f1c79c", 4);
  el(g, 6, -63, 2.4, 3.2, INK, 0);
  el(g, -3, -63, 2.4, 3.2, INK, 0);
  if (p.covered || (p.breath ?? 0) > 0.3) el(g, 2, -54, 3, 4, INK, 0);
  else path(g, "M-3 -55q5 4 9 0", null, 2.4);
  path(g, "M-19 -68Q-16 -94 4 -92Q-14 -100 -32 -82Q-24 -74 -19 -68z", dark, 4);
  path(g, "M-19 -67Q0 -78 19 -67Q17 -88 0 -90Q-16 -88 -19 -67z", p.color, 4);
  path(g, "M-20 -67Q0 -78 20 -67", null, 7, "#fff6e4");
  el(g, -33, -80, 6.5, 6.5, "#fff6e4", 3);
  // Свічка
  path(g, "M10 -42Q22 -34 24 -38", null, 9, INK);
  path(g, "M10 -42Q22 -34 24 -38", null, 5, "#f1c79c");
  rect(g, FLAME.x - 5, FLAME.y + 4, 10, 20, HUT.wax, 3, 2);
  if (!p.covered) {
    g.save();
    g.translate(FLAME.x, FLAME.y);
    const s = 1 - (p.breath ?? 0) * 0.55;
    if (p.breath) g.rotate(p.breath * 0.9);
    paintFlame(g, p.t, p.still, s);
    g.restore();
  } else {
    el(g, FLAME.x, FLAME.y - 2, 12, 14, "#f08a3a", 0);
    path(g, "M12 -52Q10 -76 24 -76Q38 -76 36 -52Q24 -46 12 -52z", "#f1c79c", 3.5);
    path(g, "M18 -60v-10M24 -58v-14M30 -60v-10", null, 2.2, "#b9683a");
  }
  g.restore();
}

/** Дух: та сама людина, тільки вже протяг */
export function paintGhost(g: G, color: string, t: number, face: number, puff = 0) {
  const s = Math.sin(t / 420) * 5;
  g.save();
  g.translate(0, -10 + s);
  g.scale(face, 1);
  path(g, `M-24 -40Q-24 -82 0 -82Q26 -82 25 -40Q26 -14 30 4Q18 ${-4 + s} 12 8Q2 ${-2 - s} -6 9Q-14 ${-2 + s} -26 6Q-22 -16 -24 -40z`, "#e4ecec", 4);
  path(g, "M-23 -52Q0 -62 24 -52Q24 -84 0 -84Q-24 -84 -23 -52z", color, 4);
  path(g, "M-22 -52Q0 -62 24 -52", null, 6, "#fff6e4");
  el(g, -5, -42, 4, 6, INK, 0);
  el(g, 9, -42, 4, 6, INK, 0);
  el(g, 3, -27, 4 + puff * 5, 4 + puff * 6, INK, 0);
  if (puff) path(g, "M20 -30q16 -6 30 -2M20 -24q18 2 34 8", null, 4, "#bfe3ea");
  g.restore();
}

/** Гапка на печі: лежить, підперла щоку й дивиться, як ви бігаєте */
export function paintGapka(g: G, t: number, awake: boolean) {
  const blink = Math.sin(t / 900) > 0.97 || !awake;
  path(g, "M-104 12Q-108 -22 -66 -24Q-20 -40 22 -22L30 22Q-40 34 -104 12z", "#4a6b57", 4.5);
  path(g, "M-92 6Q-60 -12 -30 4T20 2", null, 3, "#d9a441");
  path(g, "M-100 8q-16 2 -18 12q8 8 22 0z", "#f1c79c", 4);
  path(g, "M4 20Q2 -46 36 -46Q70 -46 70 -8Q70 20 40 26Q18 28 4 20z", HUT.red, 4.5);
  el(g, 38, -8, 23, 24, "#e6c39a", 4);
  path(g, "M15 -14Q38 -40 61 -14Q38 -24 15 -14z", "#cfd2cc", 3);
  if (blink) path(g, "M23 -7h10M43 -7h10", null, 3.5);
  else for (const x of [28, 48]) {
    el(g, x, -7, 5.5, 5, "#fff6d8", 2.4);
    el(g, x + Math.sin(t / 1400) * 2, -6, 2.2, 2.8, INK, 0);
  }
  path(g, "M38 -6q9 10 1 13", null, 3);
  path(g, "M26 9q12 9 24 -1", null, 3.5);
  path(g, "M50 24q18 -4 12 -20q-8 -6 -12 4z", "#e6c39a", 4);
}

// ---------- Нечисть ----------

/** Мара: бліда, волосся до пояса, руки вперед, коли побачила */
export function paintMara(g: G, t: number, chase: number, face: number) {
  const s = Math.sin(t / 500) * 4;
  g.save();
  g.scale(face, 1);
  g.translate(0, s - 4);
  path(g, `M-16 -78Q-34 -30 -36 6L-22 -2L-12 10L0 -1L13 10L22 -2L36 6Q32 -30 16 -78z`, "#b9c6c1", 4);
  path(g, "M-14 -50Q-20 -20 -22 -6M14 -50Q19 -20 20 -6M0 -46V-8", null, 3, "#8b9c97");
  for (const k of [-1, 1]) {
    const reach = chase * 40;
    path(g, `M${k * 12} -72Q${(k * 20 + reach * 0.6).toFixed(1)} ${(-52 - chase * 14).toFixed(1)} ${(k * 22 + reach).toFixed(1)} ${(-34 - chase * 34).toFixed(1)}`, null, 11, INK);
    path(g, `M${k * 12} -72Q${(k * 20 + reach * 0.6).toFixed(1)} ${(-52 - chase * 14).toFixed(1)} ${(k * 22 + reach).toFixed(1)} ${(-34 - chase * 34).toFixed(1)}`, null, 6, "#dfe8e4");
  }
  el(g, 0, -96, 19, 22, "#e6eeea", 4);
  el(g, 1, -86, 4 + chase * 3, 4 + chase * 6, "#3b0f0d", 0);
  path(g, "M-20 -92Q-24 -128 0 -124Q26 -128 21 -92Q26 -60 22 -44Q12 -70 15 -98Q0 -112 -14 -98Q-12 -70 -21 -42Q-28 -66 -20 -92z", "#171c1f", 3);
  g.restore();
}

/** Злидень: кудлате, на тонких ніжках, завжди голодне */
export function paintZlyden(g: G, t: number, n: number, loot: number, face: number) {
  const s = Math.sin(t / 60 + n);
  el(g, 0, 2, 16, 6, "rgba(10,8,6,.4)", 0);
  g.save();
  g.scale(face, 1);
  path(g, `M-7 -12L${-9 - s * 5} 0M7 -12L${9 + s * 5} 0`, null, 5);
  path(g, "M-20 -20L-26 -30L-17 -31L-20 -43L-9 -38L-4 -51L3 -39L14 -46L13 -34L24 -34L18 -24L24 -14L12 -10L4 -5L-6 -10L-18 -8z", "#4d3b2d", 4);
  el(g, -5, -27, 7, 7.5, "#fff3c4", 3);
  el(g, 9, -27, 7, 7.5, "#fff3c4", 3);
  el(g, -3, -26, 2.6, 2.6, INK, 0);
  el(g, 11, -26, 2.6, 2.6, INK, 0);
  path(g, "M-4 -15l4 4l4 -4l4 4l4 -4", null, 2.6, "#fff3c4");
  if (loot >= 0) {
    g.translate(0, -58);
    g.scale(0.85, 0.85);
    paintHerb(g, loot);
  }
  g.restore();
}

/** Вій: залізне лице, повіки до землі. open 0…1 — наскільки їх підняли */
export function paintViy(g: G, t: number, open: number) {
  const s = Math.sin(t / 300) * 1.5;
  el(g, 0, 4, 62, 18, "rgba(10,8,6,.45)", 0);
  path(g, "M-58 0Q-70 -60 -44 -104Q0 -134 44 -104Q70 -60 58 0Q0 14 -58 0z", "#4b3a2b", 5);
  for (let i = 0; i < 9; i++) path(g, `M${-50 + i * 12.5} 2q${i % 2 ? 6 : -6} -14 2 -30`, null, 3, "#2c2118");
  path(g, "M-42 -52Q-48 -112 0 -114Q48 -112 42 -52Q34 -18 0 -16Q-34 -18 -42 -52z", "#6d777d", 5);
  for (const [x, y] of [[-34, -84], [34, -84], [-30, -40], [30, -40], [0, -104]]) el(g, x, y, 3.4, 3.4, "#3a4246", 0);
  path(g, "M-7 -58q7 -10 14 0l5 16h-24z", "#59636a", 4);
  path(g, "M-20 -30q20 10 40 0", null, 5);
  for (const k of [-1, 1]) {
    if (open > 0.05) {
      el(g, k * 21, -72, 15, 13 * Math.min(1, open * 1.1), "#ffe9a8", 4);
      el(g, k * 21, -72, 7, 7 * open, open > 0.95 ? "#e5251c" : "#8a2a1c", 0);
    }
    // Повіка: від «до землі» до згорнутої під чолом
    const y = -74 + (1 - open) * 78 + s;
    path(g, `M${k * 5} -86Q${k * 22} -96 ${k * 38} -84L${k * 40} ${y.toFixed(1)}Q${k * 22} ${(y + 10).toFixed(1)} ${k * 4} ${y.toFixed(1)}z`, "#8b979d", 4.5);
    if (open < 0.7) path(g, `M${k * 14} -78V${(y - 4).toFixed(1)}M${k * 28} -80V${(y - 4).toFixed(1)}`, null, 3, "#5d686e");
  }
}

/** Упир: сліпий, горбатий, самі вуха. ear 0…1 — нашорошив */
export function paintUpyr(g: G, t: number, state: number, ear: number, face: number) {
  const run = state === 2;
  const s = Math.sin(t / (run ? 50 : 190));
  el(g, 0, 3, 34, 11, "rgba(10,8,6,.45)", 0);
  g.save();
  g.scale(face, 1);
  if (run) g.rotate(0.22);
  path(g, `M-12 -14L${(-14 - s * 11).toFixed(1)} 2M10 -14L${(12 + s * 11).toFixed(1)} 2`, null, 9);
  path(g, "M-30 -12Q-44 -62 -14 -84Q22 -96 28 -58Q32 -26 24 -10Q0 0 -30 -12z", "#6d5a7d", 5);
  path(g, "M-30 -12Q-40 -52 -16 -80L-26 -44z", "#8a749c", 0);
  for (const k of [0, 1]) {
    const a = run ? 0.7 : state === 1 ? 0.15 : -0.25;
    g.save();
    g.translate(14 + k * 10, -56 + k * 6);
    g.rotate(-a + s * 0.08);
    path(g, "M0 0Q16 6 20 26l-7 -3l0 11l-6 -8l-5 9l-2 -12z", "#a4b08c", 3.5);
    g.restore();
  }
  // Голова: зашиті очі, паща
  g.translate(16, -82);
  const e = 1 + ear * 0.75;
  for (const k of [-1, 1]) {
    g.save();
    g.scale(k, 1);
    g.translate(15, -8);
    g.rotate(-0.25 - ear * 0.25);
    g.scale(e, e);
    path(g, "M0 10Q-2 -14 28 -24Q30 0 6 14z", "#a4b08c", 4 / e);
    path(g, "M5 6Q6 -8 21 -15Q20 0 8 9z", "#7d5560", 0);
    g.restore();
  }
  el(g, 0, 0, 22, 23, "#b5c09c", 4.5);
  for (const k of [-1, 1]) path(g, `M${k * 9 - 6} -5h12M${k * 9 - 4} -9v8M${k * 9} -9v8M${k * 9 + 4} -9v8`, null, 2.4);
  el(g, 1, 9, 10, run ? 9 : 5, "#4a0f12", 3);
  path(g, "M-6 5l3 7l3 -7zM3 5l3 7l3 -7z", "#fff", 1.5);
  g.restore();
}

/** Блуд: вихор із листя з бородатим лицем догори дриґом */
export function paintBlud(g: G, t: number) {
  const a = t / 260;
  for (let i = 0; i < 14; i++) {
    const k = i / 14;
    const r = 18 + k * 46;
    const b = a * (1.5 - k * 0.5) + i * 2.4;
    g.save();
    g.translate(Math.cos(b) * r, -44 + Math.sin(b) * r * 0.55 + k * 10);
    g.rotate(b * 2);
    path(g, "M-9 0Q0 -8 9 0Q0 8 -9 0z", ["#c98a35", "#8f9d3c", "#b5542c"][i % 3], 2.5);
    g.restore();
  }
  g.save();
  g.translate(0, -48);
  g.rotate(Math.PI + Math.sin(a * 0.7) * 0.25);
  path(g, "M-20 2Q-26 40 0 48Q26 40 20 2z", "#dfe3c8", 4);
  el(g, 0, -4, 20, 18, "#a9b77a", 4);
  el(g, -7, -6, 3, 4, INK, 0);
  el(g, 7, -6, 3, 4, INK, 0);
  path(g, "M-8 5q8 9 16 0", null, 3);
  g.restore();
}

/** Півень: held — в руках, тоді лише обурюється */
export function paintRooster(g: G, t: number, held: boolean, face: number, run: number) {
  const s = Math.sin(t / 55) * run;
  if (!held) el(g, 0, 2, 20, 7, "rgba(10,8,6,.4)", 0);
  g.save();
  g.scale(face, 1);
  if (!held) path(g, `M-3 -14L${(-5 - s * 8).toFixed(1)} 1h9M6 -14L${(8 + s * 8).toFixed(1)} 1h9`, null, 4, "#e0912a");
  path(g, "M-14 -30Q-40 -34 -38 -62Q-28 -50 -20 -50Q-24 -66 -12 -70Q-10 -54 -2 -44z", "#2d6a5d", 4);
  path(g, "M-20 -32Q-16 -10 6 -10Q26 -12 24 -36Q26 -54 16 -58Q6 -40 -6 -40Q-16 -40 -20 -32z", "#c23a2a", 4);
  path(g, `M-8 -30Q4 ${(-38 + s * 8).toFixed(1)} 14 -26Q6 -14 -4 -18z`, "#e8a23a", 3.5);
  el(g, 17, -60, 12, 12, "#d98a2c", 4);
  path(g, "M9 -70q-4 -14 5 -10q2 -12 8 -4q10 -6 6 10z", "#e5251c", 3.5);
  path(g, "M28 -62l13 4l-13 5z", "#f2c14e", 3);
  path(g, "M24 -51q6 10 0 12q-6 -4 0 -12z", "#e5251c", 2.5);
  el(g, 20, -62, 3, held ? 4 : 3, INK, 0);
  g.restore();
}

/** Протяг у кімнаті: смуги, що летять наскрізь */
export function paintDraught(g: G, r: NightRect, t: number, power: number, calm: boolean) {
  const [x, y, w, h] = r;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const blow = power > 0;
  const k = Math.abs(power);
  g.fillStyle = `rgba(120,190,215,${blow ? 0.24 : 0.07 + (1 - k) * 0.1})`;
  g.fillRect(x, y, w, h);
  g.strokeStyle = blow ? "rgba(235,250,255,.9)" : "rgba(190,228,240,.55)";
  g.lineCap = "round";
  const n = Math.round(((w * h) / 26_000) * (blow ? 2 : 1));
  for (let i = 0; i < n; i++) {
    const v = (blow ? 1.5 : 0.35) * (0.6 + noise(i + x) * 0.8);
    const px = x + ((noise(i + 11) * w + (calm ? 0 : t * v)) % (w + 220)) - 160;
    const py = y + noise(i + 71) * h;
    const len = (blow ? 130 : 60) * (0.5 + noise(i + 5));
    g.lineWidth = blow ? 5 : 3.5;
    g.beginPath();
    g.moveTo(px, py);
    g.bezierCurveTo(px + len * 0.4, py - 12, px + len * 0.6, py + 12, px + len, py);
    if (i % 3 === 0) g.arc(px + len, py - 11, 11, Math.PI / 2, -Math.PI * 0.8, true);
    g.stroke();
  }
  g.restore();
}
