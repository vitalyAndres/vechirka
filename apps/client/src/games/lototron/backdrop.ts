import type { Paint } from "../../components/StageFit";
import { TAU, dice, dot, glow, line } from "../../lib/scenery";

const INK = "#1d1a20";

/** Майстерня за автоматом: дощана стіна, шестерні, труби з вентилем і лампи */
export const paintWorkshop: Paint = (c, w, bar) => {
  const rnd = dice(19);
  c.fillStyle = "#1f5a60";
  c.fillRect(0, 0, w, 720);
  for (let i = 0; i * 74 < w; i++) {
    c.fillStyle = ["#205e64", "#1c545a", "#236268"][i % 3];
    c.fillRect(i * 74, 0, 72, 720);
    line(c, "#12393d", 4, i * 74, 0, i * 74, 720);
    for (let k = 0; k < 3; k++) {
      const x = i * 74 + rnd(12, 62);
      const y = rnd(0, 620);
      line(c, "#184a50", 2.5, x, y, x + rnd(-4, 4), y + rnd(40, 120));
    }
    for (const y of [bar + 24, 690]) dot(c, i * 74 + 37, y, 4, "#12393d");
  }
  const gear = (x: number, y: number, r: number, n: number, col: string, dark: string, a = 0) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    const path = () => {
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const t = (i / n) * TAU;
        const d = TAU / n;
        for (const [o, q] of [[0.05, r], [0.18, r + 15], [0.42, r + 15], [0.55, r]]) c.lineTo(Math.cos(t + d * o) * q, Math.sin(t + d * o) * q);
      }
      c.closePath();
    };
    c.save();
    c.translate(6, 8);
    path();
    c.fillStyle = "#0b2427aa";
    c.fill();
    c.restore();
    path();
    c.fillStyle = col;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.stroke();
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * TAU;
      dot(c, Math.cos(t) * r * 0.6, Math.sin(t) * r * 0.6, r * 0.2, "#174b51");
      c.beginPath();
      c.arc(Math.cos(t) * r * 0.6, Math.sin(t) * r * 0.6, r * 0.2, 0, TAU);
      c.stroke();
    }
    dot(c, 0, 0, r * 0.28, INK);
    dot(c, 0, 0, r * 0.22, dark);
    dot(c, 0, 0, r * 0.08, INK);
    c.restore();
  };
  // Труба праворуч і вентиль
  for (const [col, lw] of [[INK, 34], ["#b8602f", 25], ["#d98a4f", 6]] as const) {
    c.beginPath();
    c.moveTo(w - 26, -10);
    c.lineTo(w - 26, 470);
    c.quadraticCurveTo(w - 26, 520, w - 76, 520);
    c.lineTo(w - 330, 520);
    c.quadraticCurveTo(w - 380, 520, w - 380, 570);
    c.lineTo(w - 380, 730);
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.stroke();
  }
  for (const [x, y, q] of [[w - 26, 300, 0], [w - 200, 520, 1], [w - 380, 640, 0]]) {
    c.beginPath();
    c.roundRect(x - (q ? 11 : 22), y - (q ? 22 : 11), q ? 22 : 44, q ? 44 : 22, 5);
    c.fillStyle = "#8f4520";
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.stroke();
  }
  gear(w - 118, 634, 74, 14, "#d9a441", "#8f6420", 0.1);
  gear(w - 268, 688, 52, 11, "#b9c0c4", "#6d777d", 0.35);
  gear(8, 190, 60, 12, "#d9a441", "#8f6420", 0.2);
  gear(4, 636, 84, 16, "#8d979d", "#59646b", 0);
  glow(c, w * 0.36, 380, w * 0.75, "#ffe2a033", "#08191cc4", 0.75);
};
