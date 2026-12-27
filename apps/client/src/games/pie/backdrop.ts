import type { Paint } from "../../components/StageFit";
import { TAU, dice, dot, glow, line } from "../../lib/scenery";

const INK = "#2a1210";

/** Кухонний стіл згори: дошки, картата скатертина з мереживом, качалка, борошно, вишні й прибори */
export const paintKitchen: Paint = (c, w, bar) => {
  const rnd = dice(23);
  const planks = ["#9a6238", "#a56b3f", "#92592f", "#a06539"];
  for (let i = 0; i < 7; i++) {
    c.fillStyle = planks[i % 4];
    c.fillRect(0, i * 104, w, 104);
    for (let k = 0; k < 5; k++) {
      const y = i * 104 + 12 + k * 20;
      line(c, "#6d3f1f55", 2, rnd(0, w * 0.4), y, rnd(w * 0.5, w), y + rnd(-4, 4));
    }
    line(c, "#5b3218", 4, 0, i * 104, w, i * 104);
  }
  // Скатертина
  const [x0, y0, cw, ch] = [30, bar + 16, w - 60, 720 - bar - 40];
  c.save();
  c.fillStyle = "#0004";
  c.beginPath();
  c.roundRect(x0 + 6, y0 + 12, cw, ch, 14);
  c.fill();
  // Мереживо
  for (let x = x0 + 12; x <= x0 + cw - 6; x += 24) for (const y of [y0, y0 + ch]) lace(x, y);
  for (let y = y0 + 12; y <= y0 + ch - 6; y += 24) for (const x of [x0, x0 + cw]) lace(x, y);
  function lace(x: number, y: number) {
    dot(c, x, y, 15, "#fbf3e2");
    dot(c, x, y, 5, "#a06539");
  }
  c.beginPath();
  c.roundRect(x0, y0, cw, ch, 8);
  c.fillStyle = "#fbf3e2";
  c.fill();
  c.clip();
  const s = 40;
  c.fillStyle = "#cf3f35";
  c.globalAlpha = 0.5;
  for (let x = x0; x < x0 + cw; x += s * 2) c.fillRect(x, y0, s, ch);
  for (let y = y0; y < y0 + ch; y += s * 2) c.fillRect(x0, y, cw, s);
  c.globalAlpha = 1;
  c.restore();
  // Борошно й качалка в нижньому лівому кутку
  for (let i = 0; i < 90; i++) {
    const a = rnd(0, TAU);
    const r = rnd(0, 1) ** 1.6 * 120;
    dot(c, 90 + Math.cos(a) * r * 1.3, 650 + Math.sin(a) * r * 0.7, rnd(1.5, 5), "#ffffffcc");
  }
  c.save();
  c.translate(96, 672);
  c.rotate(-0.42);
  c.fillStyle = "#0003";
  c.fillRect(-94, -10, 196, 44);
  for (const x of [-124, 92]) {
    c.beginPath();
    c.roundRect(x, -9, 34, 18, 9);
    c.fillStyle = "#b5402f";
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 4;
    c.stroke();
  }
  c.beginPath();
  c.roundRect(-94, -21, 188, 42, 12);
  c.fillStyle = "#e0ad6c";
  c.fill();
  c.stroke();
  line(c, "#f2cd96", 6, -78, -9, 70, -9);
  line(c, "#b98246", 3, -60, 8, 40, 8);
  c.restore();
  // Вишні
  const cherry = (x: number, y: number) => {
    c.beginPath();
    c.moveTo(x, y - 4);
    c.quadraticCurveTo(x + 8, y - 30, x + 26, y - 34);
    c.strokeStyle = "#4d6b2c";
    c.lineWidth = 4;
    c.stroke();
    dot(c, x + 3, y + 5, 13, "#0003");
    dot(c, x, y, 13.5, INK);
    dot(c, x, y, 11, "#b81f35");
    dot(c, x - 4, y - 4, 3, "#ff9aa5");
  };
  for (const [x, y] of [[70, bar + 60], [104, bar + 82], [w * 0.62, 682], [w * 0.66, 664]]) cherry(x, y);
  // Виделка й ніж
  const fork = (x: number, y: number, a: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    for (const [col, k] of [[INK, 5], ["#d3d9dc", 0]] as const) {
      line(c, col, 9 + k, 0, 70, 0, -8);
      line(c, col, 5 + k, -13, -46, -13, -22, 0, -8, 13, -22, 13, -46);
      line(c, col, 5 + k, 0, -46, 0, -8);
    }
    c.restore();
  };
  fork(w * 0.5, 676, 1.35);
  glow(c, w * 0.38, 390, w * 0.76, "#fff0c422", "#2a0d08b0", 0.72);
};
