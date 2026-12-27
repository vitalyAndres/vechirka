import type { Paint } from "../../components/StageFit";
import { TAU, blob, dice, dot, glow, line } from "../../lib/scenery";

const INK = "#23251a";

/** Полігон згори: витоптана трава, сліди гусениць, вирви, мішки з піском і протитанкові їжаки */
export const paintRange: Paint = (c, w) => {
  const rnd = dice(77);
  c.fillStyle = "#6c7140";
  c.fillRect(0, 0, w, 720);
  for (let i = 0; i < 46; i++) {
    blob(c, rnd(0, w), rnd(0, 720), rnd(40, 120), rnd, 0.3, 10, 0.6);
    c.fillStyle = ["#7a7d49", "#5f6539", "#8a8450", "#666b3c"][i % 4];
    c.globalAlpha = 0.6;
    c.fill();
  }
  c.globalAlpha = 1;
  // Сліди гусениць
  const track = (x0: number, y0: number, x1: number, y1: number, bend: number) => {
    c.save();
    c.setLineDash([9, 7]);
    c.lineCap = "butt";
    for (const o of [-15, 15]) {
      c.beginPath();
      c.moveTo(x0, y0 + o);
      c.bezierCurveTo(x0 + (x1 - x0) * 0.35, y0 + bend + o, x0 + (x1 - x0) * 0.65, y1 - bend + o, x1, y1 + o);
      c.strokeStyle = "#4b4c2c";
      c.lineWidth = 13;
      c.stroke();
    }
    c.restore();
  };
  track(-30, 640, w + 30, 690, -120);
  track(w * 0.7, -30, w + 40, 420, 90);
  track(-40, 160, w * 0.5, -20, 60);
  for (let i = 0; i < 90; i++) {
    const x = rnd(0, w);
    const y = rnd(0, 720);
    line(c, "#4f5530", 2.5, x - 5, y - 7, x, y, x + 1, y - 10);
    line(c, "#4f5530", 2.5, x, y, x + 6, y - 6);
  }
  // Вирви
  for (const [x, y, r] of [[w - 60, 560, 46], [w * 0.52, 704, 34], [44, 400, 34], [w - 180, 700, 26], [w - 26, 250, 30]]) {
    blob(c, x, y, r * 1.35, rnd, 0.16, 11, 0.75);
    c.fillStyle = "#8b8152";
    c.fill();
    blob(c, x, y + 2, r, rnd, 0.12, 11, 0.72);
    c.fillStyle = "#3f3a26";
    c.fill();
    dot(c, x, y + r * 0.2, r * 0.6, "#2c2a1c", r * 0.36);
  }
  // Їжаки
  const hog = (x: number, y: number, s: number, a: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    for (const [col, lw] of [[INK, 15], ["#8d929a", 9]] as const) for (const t of [0, TAU / 6, TAU / 3]) line(c, col, lw * s, Math.cos(t) * 26 * s, Math.sin(t) * 26 * s, -Math.cos(t) * 26 * s, -Math.sin(t) * 26 * s);
    c.restore();
  };
  hog(w - 130, 640, 1, 0.3);
  hog(w - 232, 612, 0.85, 0.9);
  hog(w - 40, 676, 0.9, 1.4);
  hog(w - 300, 688, 0.8, 0.1);
  // Мішки з піском уздовж нижнього краю
  for (let r = 0; r < 2; r++)
    for (let i = -1; i < w / 46; i++) {
      c.beginPath();
      c.roundRect(i * 46 + r * 23, 716 - r * 16, 44, 22, 10);
      c.fillStyle = (i + r) % 3 ? "#c3ad76" : "#b39c64";
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.stroke();
    }
  glow(c, w * 0.42, 380, w * 0.75, "#ffe9a022", "#16180ea8", 0.7);
};
