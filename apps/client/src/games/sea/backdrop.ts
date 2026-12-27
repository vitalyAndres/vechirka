import type { Paint } from "../../components/StageFit";
import { TAU, blob, dice, dot, glow, line } from "../../lib/scenery";

const INK = "#061521";

/** Нічне море згори: брижі, острови з прибоєм, компас і хтось великий під водою */
export const paintSea: Paint = (c, w, bar) => {
  const rnd = dice(5);
  c.fillStyle = "#123f5e";
  c.fillRect(0, 0, w, 720);
  for (let i = 0; i < 16; i++) {
    blob(c, rnd(0, w), rnd(0, 720), rnd(90, 230), rnd, 0.3, 10, 0.45);
    c.fillStyle = i % 2 ? "#174d70" : "#0f3650";
    c.globalAlpha = 0.7;
    c.fill();
  }
  c.globalAlpha = 1;
  // Брижі
  for (let i = 0; i < 95; i++) {
    const x = rnd(0, w);
    const y = rnd(0, 720);
    const s = rnd(9, 20);
    c.beginPath();
    c.moveTo(x - s * 2, y);
    c.quadraticCurveTo(x - s, y - s * 0.6, x, y);
    c.quadraticCurveTo(x + s, y + s * 0.6, x + s * 2, y);
    c.strokeStyle = "#7fc0de55";
    c.lineWidth = 3;
    c.stroke();
  }
  // Тінь кита
  c.save();
  c.translate(w - 170, 640);
  c.rotate(-0.12);
  c.fillStyle = "#0a2a4099";
  c.beginPath();
  c.moveTo(150, 0);
  c.bezierCurveTo(110, -52, -20, -50, -96, -8);
  c.quadraticCurveTo(-128, -44, -160, -34);
  c.quadraticCurveTo(-146, -4, -160, 30);
  c.quadraticCurveTo(-126, 34, -96, 8);
  c.bezierCurveTo(-20, 50, 110, 50, 150, 0);
  c.fill();
  c.restore();
  // Острови
  const isle = (x: number, y: number, r: number, palms: number) => {
    const seed = Math.round(x + y);
    for (const [k, col] of [[1.5, "#2f7f9f66"], [1.24, "#cfeeff"], [1.14, "#e8cf94"], [0.8, "#4d8a45"], [0.62, "#5d9c50"]] as const) {
      blob(c, x, y, r * k, dice(seed), 0.2, 9, 0.72);
      c.fillStyle = col;
      c.fill();
    }
    for (let i = 0; i < palms; i++) {
      const px = x + (i - (palms - 1) / 2) * r * 0.5;
      const py = y - (i % 2) * r * 0.2;
      dot(c, px + 7, py + 9, r * 0.24, "#0004");
      for (let q = 0; q < 7; q++) {
        c.save();
        c.translate(px, py);
        c.rotate((q / 7) * TAU + i);
        c.beginPath();
        c.ellipse(r * 0.17, 0, r * 0.2, r * 0.07, 0, 0, TAU);
        c.fillStyle = q % 2 ? "#2d6b38" : "#3b8045";
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 2;
        c.stroke();
        c.restore();
      }
      dot(c, px, py, r * 0.055, "#7a4b28");
    }
  };
  isle(24, 200, 62, 2);
  isle(w - 30, 330, 70, 3);
  isle(46, 700, 50, 1);
  // Компас
  const [x, y, R] = [w - 92, bar + 62, 46];
  c.save();
  c.translate(x, y);
  c.globalAlpha = 0.5;
  c.strokeStyle = "#cfe8f5";
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 0, R, 0, TAU);
  c.stroke();
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i * TAU) / 8);
    const L = i % 2 ? R * 0.72 : R * 1.2;
    c.beginPath();
    c.moveTo(0, -L);
    c.lineTo(R * 0.17, -R * 0.17);
    c.lineTo(0, 0);
    c.closePath();
    c.fillStyle = i ? "#cfe8f5" : "#ff8b72";
    c.fill();
    c.beginPath();
    c.moveTo(0, -L);
    c.lineTo(-R * 0.17, -R * 0.17);
    c.lineTo(0, 0);
    c.closePath();
    c.fillStyle = i ? "#6d9bb3" : "#c4503a";
    c.fill();
    c.restore();
  }
  c.restore();
  line(c, "#cfeeff40", 3, w * 0.55, 706, w * 0.66, 700, w * 0.74, 707);
  glow(c, w * 0.4, 380, w * 0.78, "#8fdcff1f", "#030d17c0", 0.7);
};
