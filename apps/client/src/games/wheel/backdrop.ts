import type { Paint } from "../../components/StageFit";
import { TAU, dice, dot, line } from "../../lib/scenery";

const INK = "#170d22";

/** Телестудія: світлові колони на стіні, ферма з прожекторами, глянцева підлога й глядачі в залі */
export const paintStudio: Paint = (c, w, bar) => {
  const rnd = dice(8);
  const floor = 560;
  c.fillStyle = "#2b1650";
  c.fillRect(0, 0, w, 720);
  // Стіна: вертикальні панелі, між ними світлові колони
  const hues = ["#b3305f", "#d8632f", "#e3a32c", "#d8632f", "#b3305f", "#7a2f8f"];
  const step = 116;
  for (let i = 0; i * step < w + step; i++) {
    const x = i * step;
    const col = hues[i % hues.length];
    c.fillStyle = i % 2 ? "#331b5e" : "#2f1957";
    c.fillRect(x, 0, step, floor);
    const g = c.createLinearGradient(x, 0, x + step, 0);
    g.addColorStop(0, `${col}00`);
    g.addColorStop(0.5, `${col}8c`);
    g.addColorStop(1, `${col}00`);
    c.fillStyle = g;
    c.fillRect(x, 0, step, floor);
    line(c, INK, 11, x + step / 2, bar + 30, x + step / 2, floor);
    line(c, col, 6, x + step / 2, bar + 30, x + step / 2, floor);
    line(c, "#fff1cf", 2, x + step / 2, bar + 36, x + step / 2, floor - 8);
  }
  // Підлога з відблисками колон
  c.fillStyle = "#1c0f35";
  c.fillRect(0, floor, w, 160);
  for (let i = 0; i * step < w + step; i++) {
    const g = c.createLinearGradient(0, floor, 0, 720);
    g.addColorStop(0, `${hues[i % hues.length]}88`);
    g.addColorStop(1, `${hues[i % hues.length]}00`);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(i * step + 40, floor);
    c.lineTo(i * step + 76, floor);
    c.lineTo(i * step + 58 + (i * step + 58 - w / 2) * 0.16 + 34, 720);
    c.lineTo(i * step + 58 + (i * step + 58 - w / 2) * 0.16 - 34, 720);
    c.fill();
  }
  c.fillStyle = INK;
  c.fillRect(0, floor - 4, w, 8);
  c.fillStyle = "#e3a32c";
  c.fillRect(0, floor + 4, w, 5);
  // Промені
  for (let i = 0; i < 7; i++) {
    const x = (i + 0.5) * (w / 7);
    const lean = (i % 2 ? 1 : -1) * 120;
    const g = c.createLinearGradient(0, bar + 40, 0, floor + 60);
    g.addColorStop(0, "#ffe9b44d");
    g.addColorStop(1, "#ffe9b400");
    c.beginPath();
    c.moveTo(x - 14, bar + 44);
    c.lineTo(x + 14, bar + 44);
    c.lineTo(x + lean + 120, floor + 60);
    c.lineTo(x + lean - 120, floor + 60);
    c.closePath();
    c.fillStyle = g;
    c.fill();
  }
  // Ферма
  const [t0, t1] = [bar - 14, bar + 14];
  for (const [col, lw] of [[INK, 9], ["#8f86a8", 4]] as const) {
    line(c, col, lw, 0, t0, w, t0);
    line(c, col, lw, 0, t1, w, t1);
    for (let x = 0; x < w; x += 44) line(c, col, lw * 0.8, x, t1, x + 22, t0, x + 44, t1);
  }
  for (let i = 0; i < 7; i++) {
    const x = (i + 0.5) * (w / 7);
    c.save();
    c.translate(x, bar + 20);
    c.rotate((i % 2 ? -1 : 1) * 0.2);
    c.beginPath();
    c.roundRect(-16, -6, 32, 30, 6);
    c.fillStyle = "#3b3350";
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 4;
    c.stroke();
    dot(c, 0, 25, 17, INK, 7);
    dot(c, 0, 25, 13, "#fff1c4", 4.5);
    c.restore();
  }
  // Зала: потилиці внизу
  for (let r = 0; r < 2; r++)
    for (let x = -10 + r * 24; x < w + 30; x += 50) {
      const y = 690 + r * 26 + rnd(-6, 6);
      const col = r ? "#120820" : "#1d1034";
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(x - 24, y + 14, 48, 60, 18);
      c.fill();
      c.beginPath();
      c.ellipse(x, y, 15, 17, 0, 0, TAU);
      c.fill();
      if (rnd() < 0.22) {
        line(c, col, 9, x - 18, y + 26, x - 26, y - 16);
        line(c, col, 9, x + 18, y + 26, x + 27, y - 20);
      }
    }
};
