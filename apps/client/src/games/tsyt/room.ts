/**
 * Кімнати «Цить!» збоку: стіна, підлога, меблі, перепони. Туш і пласкі фарби.
 * Координати — ті самі, що й у грі: x — праворуч, y — вниз, підлога на TSYT.floor.
 */
import { TSYT, TSYT_BELL, type TsytMap, type TsytPlat, type TsytThings } from "@vechirka/shared";
import { el, path } from "../claw/paint";
import { INK, tone, type G } from "../ice/paint";
import { at, HUT } from "./paint";

const TAU = Math.PI * 2;
const FLOOR = TSYT.floor;
/** Велетня й ліжко намальовано у своїх координатах; ось де вони стоять */
export const BED = { x: 70, y: 836 };

const line = (g: G, d: string, color: string, w: number) => path(g, d, null, w, color);
function box(g: G, x: number, y: number, w: number, h: number, fill: string, lw = 4) {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
  if (!lw) return;
  g.strokeStyle = INK;
  g.lineWidth = lw;
  g.strokeRect(x, y, w, h);
}
/** Дошка меблів: верх рівно на y */
function slab(g: G, p: TsytPlat, h: number, color = HUT.wood, out = 6) {
  box(g, p.x0 - out, p.y, p.x1 - p.x0 + out * 2, h, color, 5);
  line(g, `M${p.x0 + 14} ${p.y + h / 2}h${(p.x1 - p.x0) * 0.35}M${p.x0 + (p.x1 - p.x0) * 0.55} ${p.y + h / 2 + 2}h${(p.x1 - p.x0) * 0.3}`, tone(color, -0.22), 3);
}

/** Де на стіні вікно й портрет, щоб їх не затуляли полиці */
const WALL = [
  { window: [590, 245], portrait: [1130, 262] },
  { window: [1130, 262], portrait: [640, 225] },
  { window: [1500, 262], portrait: [1130, 190] },
] as const;
export const portraitAt = (map: number) => WALL[map].portrait;

function furniture(g: G, p: TsytPlat, map: TsytMap) {
  const w = p.x1 - p.x0;
  const mid = (p.x0 + p.x1) / 2;
  switch (p.look) {
    case "stool":
      line(g, `M${p.x0 + 14} ${p.y + 10}L${p.x0 - 2} ${FLOOR}M${p.x1 - 14} ${p.y + 10}L${p.x1 + 2} ${FLOOR}`, INK, 20);
      line(g, `M${p.x0 + 14} ${p.y + 10}L${p.x0 - 2} ${FLOOR - 4}M${p.x1 - 14} ${p.y + 10}L${p.x1 + 2} ${FLOOR - 4}`, HUT.wood2, 11);
      line(g, `M${p.x0 + 8} ${p.y + 74}H${p.x1 - 8}`, INK, 14);
      line(g, `M${p.x0 + 8} ${p.y + 74}H${p.x1 - 8}`, HUT.wood2, 6);
      return slab(g, p, 18);
    case "table": {
      for (const x of [p.x0 + 16, p.x1 - 40]) box(g, x, p.y + 20, 24, FLOOR - p.y - 20, HUT.wood2, 5);
      box(g, p.x0 + 30, p.y + 18, w - 60, 34, tone(HUT.wood2, -0.12), 5);
      slab(g, p, 20);
      // Скатертина з мережкою
      let d = `M${mid - 92} ${p.y}H${mid + 92}V${p.y + 46}`;
      for (let i = 0; i < 6; i++) d += `q-15 22-30.6 0`;
      path(g, `${d}Z`, HUT.linen, 5);
      for (let i = 0; i < 5; i++) path(g, `M${mid - 64 + i * 32} ${p.y + 14}l9 10-9 10-9-10Z`, i % 2 ? "#3f6394" : "#b8443c", 0);
      return;
    }
    case "shelf": {
      for (const x of [p.x0 + 22, p.x1 - 22]) {
        const s = x < mid ? 1 : -1;
        path(g, `M${x - 7} ${p.y + 12}h14v46q0 10-7 10t-7-10Z`, HUT.wood2, 4.5);
        line(g, `M${x} ${p.y + 48}Q${x + s * 26} ${p.y + 42} ${x + s * 34} ${p.y + 16}`, INK, 5);
      }
      slab(g, p, 17);
      // Паперова мережка по краю
      let d = `M${p.x0 + 2} ${p.y + 17}`;
      const n = Math.max(4, Math.round(w / 26));
      for (let i = 0; i < n; i++) d += `q${w / n / 2} 17 ${w / n} 0`;
      path(g, `${d}Z`, HUT.linen, 3);
      return;
    }
    case "wardrobe": {
      box(g, p.x0 + 6, p.y + 18, w - 12, FLOOR - p.y - 18, HUT.wood2, 6);
      for (const x of [p.x0 + 20, mid + 6]) {
        box(g, x, p.y + 40, w / 2 - 26, FLOOR - p.y - 70, tone(HUT.wood2, 0.09), 4);
        path(g, `M${x + w / 4 - 13} ${p.y + 70}l24 34-24 34-24-34Z`, "#b8443c", 4);
      }
      el(g, mid - 12, p.y + 190, 6, 6, "#e8b13a", 3);
      el(g, mid + 14, p.y + 190, 6, 6, "#e8b13a", 3);
      return slab(g, p, 22, HUT.wood, 10);
    }
    case "chest": {
      box(g, p.x0 + 4, p.y + 14, w - 8, FLOOR - p.y - 14, "#3f6f73", 5);
      for (const x of [p.x0 + 28, p.x1 - 46]) box(g, x, p.y + 14, 18, FLOOR - p.y - 14, "#4b555c", 4);
      path(g, `M${mid} ${p.y + 32}c14-14 34 0 0 34c-34-34-14-48 0-34Z`, "#d8b06a", 4);
      box(g, mid - 11, p.y + 72, 22, 22, "#e8b13a", 4);
      return slab(g, p, 20, "#5a8d8a");
    }
    case "barrel": {
      path(g, `M${p.x0 + 6} ${p.y + 8}C${p.x0 - 10} ${p.y + 50} ${p.x0 - 10} ${FLOOR - 40} ${p.x0 + 8} ${FLOOR}H${p.x1 - 8}C${p.x1 + 10} ${FLOOR - 40} ${p.x1 + 10} ${p.y + 50} ${p.x1 - 6} ${p.y + 8}Z`, HUT.wood, 6);
      for (let i = 1; i < 5; i++) line(g, `M${p.x0 + (w * i) / 5} ${p.y + 14}V${FLOOR - 4}`, HUT.wood2, 4);
      for (const y of [p.y + 34, FLOOR - 34]) line(g, `M${p.x0 - 3} ${y}Q${mid} ${y + 10} ${p.x1 + 3} ${y}`, INK, 14);
      for (const y of [p.y + 34, FLOOR - 34]) line(g, `M${p.x0 - 3} ${y}Q${mid} ${y + 10} ${p.x1 + 3} ${y}`, "#7d878d", 7);
      return slab(g, p, 14, "#b07c4e");
    }
    case "crate": {
      const h = (FLOOR - p.y - 14) / 2;
      for (const [i, y] of [p.y + 14, p.y + 14 + h].entries()) {
        const s = i ? 0 : 12;
        box(g, p.x0 + s, y, w - s * 2, h, i ? HUT.wood : "#a9794f", 5);
        line(g, `M${p.x0 + s + 12} ${y + 14}H${p.x1 - s - 12}V${y + h - 14}H${p.x0 + s + 12}Z`, HUT.wood2, 5);
        line(g, `M${p.x0 + s + 14} ${y + h - 16}L${p.x1 - s - 14} ${y + 16}`, HUT.wood2, 14);
      }
      return slab(g, p, 16);
    }
    case "stove": {
      // Піч: димар, стіна з челюстями, припічок
      box(g, p.x0 + 26, -40, 150, p.y + 40, "#e9e1cf", 6);
      box(g, p.x0 + 4, p.y + 16, w - 8, FLOOR - p.y - 16, "#e9e1cf", 6);
      path(g, `M${mid - 72} ${FLOOR}V${p.y + 100}C${mid - 72} ${p.y + 36} ${mid + 72} ${p.y + 36} ${mid + 72} ${p.y + 100}V${FLOOR}Z`, "#2a1a1c", 6);
      path(g, `M${mid - 44} ${FLOOR}c-14-34 14-44 8-74c22 16 18 36 26 40c4-12 2-26 14-36c4 30 26 42 14 70Z`, "#e8712e", 4);
      path(g, `M${mid - 18} ${FLOOR}c-6-18 10-26 10-42c14 14 18 28 10 42Z`, "#ffd23f", 0);
      for (const x of [p.x0 + 44, p.x1 - 44]) {
        line(g, `M${x} ${FLOOR - 24}C${x - 6} ${FLOOR - 70} ${x + 8} ${FLOOR - 90} ${x} ${p.y + 40}`, "#4f8a86", 5);
        for (let i = 0; i < 3; i++) el(g, x + (i % 2 ? 13 : -13), FLOOR - 50 - i * 34, 10, 7, i % 2 ? "#b8443c" : "#e3a83a", 0);
      }
      return slab(g, p, 20, "#d3c6ab");
    }
    case "stoveTop": {
      const base = map.plats.find((q) => q.look === "stove")!.y;
      box(g, p.x0 + 4, p.y + 14, w - 8, base - p.y - 14, "#e9e1cf", 6);
      box(g, mid - 26, p.y + 52, 52, 40, "#2a1a1c", 5);
      slab(g, p, 16, "#d3c6ab");
      // Ліжник: м'яко
      let d = `M${p.x0 + 6} ${p.y - 4}Q${mid} ${p.y - 12} ${p.x1 - 6} ${p.y - 4}V${p.y + 34}`;
      const n = 9;
      for (let i = 0; i < n; i++) d += `q-${(w - 12) / n / 2} 12-${(w - 12) / n} 0`;
      path(g, `${d}Z`, "#7a5a93", 5);
      line(g, `M${p.x0 + 14} ${p.y + 10}H${p.x1 - 14}`, "#e3a83a", 6);
      line(g, `M${p.x0 + 14} ${p.y + 22}H${p.x1 - 14}`, "#d8c49a", 4);
      return;
    }
    case "beam":
      for (const x of [p.x0 + 40, p.x1 - 40]) {
        line(g, `M${x} -20V${p.y + 6}`, INK, 13);
        line(g, `M${x} -20V${p.y + 6}`, "#8b979d", 6);
      }
      path(g, `M${p.x0 - 8} ${p.y}H${p.x1 + 8}Q${p.x1 + 20} ${p.y + 16} ${p.x1 + 8} ${p.y + 32}H${p.x0 - 8}Q${p.x0 - 20} ${p.y + 16} ${p.x0 - 8} ${p.y}Z`, HUT.wood, 6);
      el(g, p.x1 + 8, p.y + 16, 8, 14, "#c99a68", 4);
      line(g, `M${p.x0 + 20} ${p.y + 12}H${p.x1 - 60}M${p.x0 + 60} ${p.y + 22}H${p.x1 - 24}`, HUT.wood2, 4);
      // Часник і цибуля на зиму
      for (let i = 0; i < 3; i++) {
        const x = p.x0 + 90 + (i * (w - 180)) / 2;
        line(g, `M${x} ${p.y + 32}v14`, INK, 4);
        for (let k = 0; k < 3; k++) el(g, x + (k % 2 ? 7 : -7), p.y + 52 + k * 13, 10, 9, i % 2 ? "#efe6d2" : "#c98a3a", 3.5);
      }
      return;
  }
}

/** Нерухоме: стіни, вікно, меблі, дошки, варення. Малюється раз на ніч */
export function paintRoom(g: G, map: TsytMap, index: number, things: TsytThings, x0: number, x1: number, y0: number, y1: number, dark: boolean) {
  g.lineJoin = g.lineCap = "round";
  g.fillStyle = HUT.wall;
  g.fillRect(x0, y0, x1 - x0, FLOOR - y0);
  for (let y = 880, i = 0; y > y0; y -= 84, i++) {
    line(g, `M${x0} ${y}Q${(x0 + x1) / 2} ${y - 7 + (i % 2) * 12} ${x1} ${y}`, HUT.wall2, 7);
    for (let k = 0; k < 5; k++) line(g, `M${110 + k * 410 + (i % 3) * 90} ${y - 38}q34-6 70 0`, HUT.wall2, 4);
  }
  // Місячна пляма
  const [wx, wy] = WALL[index].window;
  g.fillStyle = dark ? "rgba(207,224,242,.3)" : "rgba(207,224,242,.12)";
  g.beginPath();
  g.moveTo(wx - 70, wy + 70);
  g.lineTo(wx + 70, wy + 70);
  g.lineTo(wx - 40, FLOOR);
  g.lineTo(wx - 330, FLOOR);
  g.fill();
  // Вікно
  at(g, wx - 744, wy + 236, () => {
    box(g, 654, -330, 180, 196, HUT.wood, 6);
    box(g, 670, -314, 148, 164, "#1d2c4d", 4);
    el(g, 772, -262, 30, 30, "#f4efd9", 0);
    el(g, 784, -270, 26, 26, "#1d2c4d", 0);
    for (const [x, y] of [[690, -296], [708, -230], [736, -186], [798, -186], [692, -172]]) el(g, x, y, 3, 3, "#f4efd9", 0);
    line(g, "M744-314V-150M670-236H818", INK, 13);
    line(g, "M744-314V-150M670-236H818", HUT.wood, 6);
    path(g, "M642-344H846V-330C826-300 838-250 806-214C812-260 792-300 770-322H718C696-300 676-260 682-214C650-250 662-300 642-330Z", "#b8443c", 5);
    for (let i = 0; i < 9; i++) el(g, 658 + i * 22, -334, 4, 4, HUT.linen, 0);
  });
  // Килим над ліжком
  at(g, BED.x, BED.y, () => {
    box(g, 1130, -376, 620, 306, "#7d2f35", 6);
    g.strokeStyle = "#d8b06a";
    g.lineWidth = 7;
    g.strokeRect(1156, -352, 568, 258);
    for (let i = 0; i < 4; i++) {
      const x = 1230 + i * 140;
      path(g, `M${x}-316l46 58-46 58-46-58Z`, i % 2 ? "#3f6f73" : "#d8b06a", 0);
      path(g, `M${x}-288l24 30-24 30-24-30Z`, i % 2 ? "#d8b06a" : "#7d2f35", 0);
    }
  });

  // Підлога
  box(g, x0 - 10, FLOOR - 20, x1 - x0 + 20, 22, HUT.wood2, 4);
  g.fillStyle = HUT.floor;
  g.fillRect(x0, FLOOR, x1 - x0, y1 - FLOOR);
  line(g, `M${x0} ${FLOOR}H${x1}`, INK, 5);
  for (let i = -2; i < 22; i++) {
    const x = i * 104 - 20;
    if (i % 2) {
      g.fillStyle = HUT.floor2;
      g.beginPath();
      g.moveTo(x, FLOOR + 2);
      g.lineTo(x + 104, FLOOR + 2);
      g.lineTo(x + 104 + (x + 104 - 960) * 0.13, y1);
      g.lineTo(x + (x - 960) * 0.13, y1);
      g.fill();
    }
    line(g, `M${x} ${FLOOR + 3}L${x + (x - 960) * 0.13} ${y1}`, "#59412f", 4);
  }

  for (const [x, a, b] of map.ropes) {
    // Гак і мотузка з вузлами
    line(g, `M${x} ${a - 40}V${b}`, INK, 12);
    line(g, `M${x} ${a - 40}V${b}`, "#d8c49a", 6);
    for (let y = a + 20; y < b; y += 62) el(g, x, y, 9, 7, "#d8c49a", 3.5);
    path(g, `M${x - 7} ${b}l-5 20M${x} ${b}v24M${x + 7} ${b}l5 20`, null, 4);
    path(g, `M${x - 16} ${a - 52}h32v14h-32Z`, "#8b979d", 4);
  }
  // Далі меблі: спершу високі шафи й піч, полиці — поверх
  const order = ["stove", "stoveTop", "wardrobe", "beam", "table", "crate", "barrel", "chest", "stool", "shelf"];
  for (const look of order) for (const p of map.plats) if (p.look === look) furniture(g, p, map);
  // Бильце ліжка й простирадло
  at(g, BED.x, BED.y, () => {
    path(g, "M834 104V-150C834-206 900-206 900-150V104Z", HUT.wood2, 6);
    path(g, "M830-200H904V-184H830Z", HUT.wood, 5);
    path(g, "M900-64H1812V44H900Z", HUT.linen, 5);
  });

  // Нора
  path(g, `M${x0 - 20} ${FLOOR}V${FLOOR - 118}H10C62 ${FLOOR - 118} 84 ${FLOOR - 62} 80 ${FLOOR}Z`, "#1a1420", 6);
  path(g, `M${x0 - 20} ${FLOOR}V${FLOOR - 92}H4C44 ${FLOOR - 92} 62 ${FLOOR - 48} 58 ${FLOOR}Z`, "#6b4226", 0);
  at(g, 30, FLOOR - 132, () => {
    path(g, "M-26-16H22L38 0 22 16H-26Z", "#c99a68", 4, INK);
    path(g, "M-8-7L10 5H-14Z", HUT.cheese, 2.5);
  }, 1, true);

  // Килимок: на нього можна гупати
  const [ra, rb] = map.rug;
  path(g, `M${ra} ${FLOOR - 7}H${rb}Q${rb + 10} ${FLOOR + 2} ${rb} ${FLOOR + 11}H${ra}Q${ra - 10} ${FLOOR + 2} ${ra} ${FLOOR - 7}Z`, "#8c3f3c", 5);
  line(g, `M${ra + 8} ${FLOOR - 1}H${rb - 8}`, "#d8b06a", 4);
  line(g, `M${ra + 8} ${FLOOR + 6}H${rb - 8}`, "#3f6f73", 4);
  for (let i = 0; i < 5; i++) line(g, `M${ra - 5} ${FLOOR - 5 + i * 4}h-9M${rb + 5} ${FLOOR - 5 + i * 4}h9`, "#d8b06a", 2.5);

  for (const [on, a, b] of things.creaks) creak(g, map.plats[on].y, a, b);
  for (const [on, a, b] of things.jam) jam(g, map.plats[on].y, a, b);
}

/** Скрипуча дошка: світліша, вигнута, з цвяхом, що виліз */
function creak(g: G, y: number, a: number, b: number) {
  const m = (a + b) / 2;
  path(g, `M${a} ${y + 14}Q${m} ${y + 8} ${b} ${y + 14}L${b + 2} ${y - 1}Q${m} ${y - 11} ${a - 2} ${y - 1}Z`, "#d2a368", 4.5);
  line(g, `M${a + 12} ${y + 4}l16-3 8 5 14-5M${m + 8} ${y - 4}l12 6 14-3`, "#8a5d36", 3);
  line(g, `M${a + 7} ${y + 2}v-13M${b - 7} ${y + 2}v-10`, INK, 5);
  line(g, `M${a + 2} ${y - 11}h10M${b - 12} ${y - 8}h10`, INK, 5);
}
function jam(g: G, y: number, a: number, b: number) {
  const m = (a + b) / 2;
  path(g, `M${a} ${y + 4}C${a - 4} ${y - 9} ${m - 20} ${y - 12} ${m} ${y - 9}C${m + 24} ${y - 13} ${b + 6} ${y - 8} ${b} ${y + 4}C${b - 8} ${y + 8} ${b - 10} ${y + 24} ${b - 16} ${y + 24}C${b - 24} ${y + 24} ${b - 20} ${y + 9} ${m + 6} ${y + 9}C${m - 4} ${y + 9} ${m - 6} ${y + 18} ${m - 13} ${y + 18}C${m - 20} ${y + 18} ${m - 18} ${y + 8} ${a} ${y + 4}Z`, "#a3224a", 4);
  el(g, m - 12, y - 5, 12, 2.5, "rgba(255,255,255,.55)", 0);
  el(g, m + 18, y - 4, 6, 4, "#d8436a", 0);
}

/** Мишоловка: наставлена чекає, спрацьована вже безпечна */
export function paintTrap(g: G, sprung: boolean) {
  path(g, "M-30-7H30V2H-30Z", "#c99a68", 4);
  if (sprung) {
    path(g, "M8-7V-11H28V-7", null, 6);
    line(g, "M8-9H28", "#aeb9bf", 3);
    line(g, "M-18-20l-8-8M-6-24v-10M6-22l8-8", "rgba(255,255,255,.35)", 3);
    return;
  }
  path(g, "M4-8V-30C4-40 26-40 26-30V-8", null, 7);
  path(g, "M4-8V-30C4-40 26-40 26-30V-8", null, 3, "#d6dfe3");
  for (let i = 0; i < 3; i++) el(g, -6 + i * 5, -10, 4, 5, null, 3);
  path(g, "M-26-8L-12-18V-8Z", HUT.cheese, 3);
  // Червона мітка: не наступай
  el(g, 16, -40, 4, 4, "#e5484d", 2.5);
}

/** Нитка з дзвониками; k — ще дрижить, 0…1 */
export function paintBells(g: G, k: number, t: number) {
  const h = TSYT_BELL - 4;
  for (const x of [-20, 20]) {
    line(g, `M${x} 2V-${h + 6}`, INK, 8);
    line(g, `M${x} 0V-${h + 4}`, "#c99a68", 3.5);
  }
  const s = k * Math.sin(t / 22) * 5;
  line(g, `M-20-${h}Q0 ${-h + 9 + s} 20-${h}`, "#f4efd9", 2.5);
  for (const [i, x] of [-10, 0, 10].entries())
    at(g, x, -h + 6 + s * 0.6, () => path(g, "M-5 8C-4 2-4-2 0-2C4-2 4 2 5 8Z", "#f5c33a", 2.5), 1.15, false, k * Math.sin(t / 26 + i) * 0.6);
}

/** Люстра з колеса й свічок; стоять на ободі. (0,0) — середина верху */
export function paintLamp(g: G, w: number, up: number, lean: number, lit: boolean, t: number) {
  for (const s of [-1, 1]) {
    line(g, `M${lean} ${-up}L${s * (w / 2 - 8)} 4`, INK, 7);
    line(g, `M${lean} ${-up}L${s * (w / 2 - 8)} 4`, "#8b979d", 3);
  }
  path(g, `M${-w / 2 - 6} 0H${w / 2 + 6}V13Q0 26 ${-w / 2 - 6} 13Z`, HUT.wood2, 5);
  for (const s of [-1, 0, 1]) {
    const x = s * (w / 2 - 16);
    line(g, `M${x} 18v10`, INK, 5);
    path(g, `M${x - 9} 28h18v5h-18Z`, "#8b979d", 3);
    path(g, `M${x - 8} 34C${x - 15} 40 ${x - 13} 54 ${x} 56C${x + 13} 54 ${x + 15} 40 ${x + 8} 34Z`, lit ? "#ffc94d" : "#4a5678", 4);
    if (lit) el(g, x, 45 + Math.sin(t / 90 + s * 2), 4.5, 6, "#fff6d0", 0);
  }
}

/** Годинник на стіні; маятник збиває з лап */
export function paintClock(g: G, len: number, a: number, now: number, strike: boolean) {
  g.save();
  if (strike) g.rotate(Math.sin(now / 40) * 0.03);
  path(g, "M-46 34V-34L0-78 46-34V34Z", HUT.wood, 6);
  path(g, "M-60-28L0-88 60-28 48-20 0-68-48-20Z", "#4f8a86", 5);
  el(g, 0, 0, 30, 30, "#f4efd9", 5);
  for (let i = 0; i < 12; i++) el(g, Math.cos((i * TAU) / 12) * 23, Math.sin((i * TAU) / 12) * 23, 2, 2, INK, 0);
  line(g, "M0 0V-18M0 0l12 6", INK, 4.5);
  g.restore();
  g.save();
  g.translate(0, 0);
  const [bx, by] = [Math.sin(a) * len, Math.cos(a) * len];
  const [sx, sy] = [Math.sin(a) * 36, Math.cos(a) * 36];
  line(g, `M${sx} ${sy}L${bx} ${by}`, INK, 10);
  line(g, `M${sx} ${sy}L${bx} ${by}`, "#e8b13a", 4);
  el(g, bx, by, 26, 26, "#e8b13a", 5.5);
  el(g, bx, by, 15, 15, "#c98a1f", 0);
  el(g, bx - 9, by - 10, 6, 5, "rgba(255,255,255,.7)", 0);
  g.restore();
}

/** Горщик-схованка */
export function paintPot(g: G, full: boolean, t: number) {
  path(g, "M-30-52C-52-34-48 2-26 4H26C48 2 52-34 30-52Z", "#b8674a", 5.5);
  path(g, "M-34-62H34V-50H-34Z", "#cf8060", 5);
  path(g, "M-42-26l14 10 14-10 14 10 14-10 14 10 13-9", null, 5, "#efe6d2");
  if (!full) return;
  const blink = Math.floor(t / 180) % 17 === 0;
  for (const x of [-10, 10]) {
    el(g, x, -70, 8, blink ? 1.5 : 8, "#fff", 3);
    if (!blink) el(g, x + 1, -69, 3.5, 4, INK, 0);
  }
}

/** Будильник: k — скільки лишилось, 0…1 */
export function paintAlarm(g: G, k: number, t: number) {
  const j = (1 - k) * 0.16;
  g.save();
  g.rotate(Math.sin(t / (30 + k * 60)) * j);
  line(g, "M-14-6L-22 2M14-6L22 2", INK, 7);
  for (const s of [-1, 1]) path(g, `M${s * 6}-54C${s * 8}-68 ${s * 28}-62 ${s * 24}-46Z`, "#e8b13a", 4.5);
  line(g, "M0-56V-66M-7-66H7", INK, 5);
  el(g, 0, -28, 27, 27, "#c2513f", 5);
  el(g, 0, -28, 19, 19, "#fffdf2", 3);
  g.beginPath();
  g.moveTo(0, -28);
  g.arc(0, -28, 17, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.001, k));
  g.closePath();
  g.fillStyle = k > 0.45 ? "#8fd6c2" : k > 0.2 ? "#f5b81f" : "#ff6b52";
  g.fill();
  line(g, "M0-28V-41M0-28l8 4", INK, 4);
  g.restore();
}

export function paintFly(g: G, t: number) {
  const w = Math.sin(t / 14) * 0.5;
  at(g, -5, -7, () => el(g, -9, -6, 13, 7, "rgba(225,240,248,.85)", 2.5), 1, false, 0.5 + w);
  at(g, 5, -7, () => el(g, 9, -6, 13, 7, "rgba(225,240,248,.85)", 2.5), 1, false, -0.5 - w);
  el(g, 0, 0, 14, 10, "#3a4650", 3.5);
  line(g, "M-4-8V8M4-8V8", "#6c7f8c", 3);
  el(g, 14, -2, 7, 7, "#b23a2e", 3);
  line(g, "M-7 9l-4 7M1 10v7M8 9l4 7", INK, 2.5);
}

/** Сир-косичка; string — догори до стелі */
export function paintBraid(g: G, string: number) {
  if (string) line(g, `M0-26V-${string}`, "#efe6d2", 3.5);
  for (let i = 3; i >= 0; i--) {
    path(g, `M-13 ${-22 + i * 12}C-15 ${-34 + i * 12} 4 ${-34 + i * 12} 12 ${-22 + i * 12}C15 ${-12 + i * 12}-2 ${-8 + i * 12}-13 ${-22 + i * 12}Z`, i % 2 ? "#ffe7a6" : "#fff3cf", 3.5);
  }
  path(g, "M-3 24l-6 12M1 25v13M5 24l6 11", null, 3.5, "#d9b25a");
  el(g, 0, -24, 6, 5, "#b8443c", 3);
}
