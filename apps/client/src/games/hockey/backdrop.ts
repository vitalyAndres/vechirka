import type { Paint } from "../../components/StageFit";
import { TAU, dice, dot, glow } from "../../lib/scenery";

const RED = ["#e2443f", "#c2322f", "#f06a55", "#e2443f", "#8f2427"];
const BLUE = ["#2f86d6", "#1f64ad", "#58a9ec", "#2f86d6", "#184a86"];
const PLAIN = ["#e9e2d2", "#5d6b7c", "#d8b24a", "#8b97a6"];
const HAIR = ["#2a1f1c", "#5a3a26", "#a8713c", "#d9b26a", "#1d1a22", "#7d3b2a", "#8a8d94"];

/** Арена згори: темний лід, борт і трибуни рядами навколо поля. Ліворуч уболівають за червоних, праворуч — за синіх */
export const paintArena: Paint = (c, w, bar) => {
  const rnd = dice(41);
  const cx = w / 2;
  const cy = bar + (720 - bar) * 0.53;
  c.fillStyle = "#0b1626";
  c.fillRect(0, 0, w, 720);
  const X = 452;
  const Y = 296;
  const step = 34;
  const ring = (d: number, r: number) => {
    c.beginPath();
    c.roundRect(cx - X - d, cy - Y - d, (X + d) * 2, (Y + d) * 2, r + d);
  };
  // Сходинки трибун: що далі, то темніше
  for (let i = 12; i >= 0; i--) {
    ring(14 + i * step, 60);
    c.fillStyle = i % 2 ? "#13253c" : "#172c47";
    c.fill();
    c.strokeStyle = "#0a1422";
    c.lineWidth = 3;
    c.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const d = 14 + i * step + step * 0.5;
    const a = X + d;
    const b = Y + d;
    const r = 60 + d;
    // Обхід прямокутника з круглими кутами рівними кроками
    const sides = [2 * (a - r), 2 * (b - r)];
    const arc = (r * Math.PI) / 2;
    const total = (sides[0] + sides[1] + arc * 2) * 2;
    const n = Math.floor(total / 27);
    for (let k = 0; k < n; k++) {
      let s = (k / n) * total;
      let x = 0;
      let y = 0;
      for (let q = 0; q < 4; q++) {
        const len = sides[q % 2];
        const [sx, sy] = [[-(a - r), -b], [a, -(b - r)], [a - r, b], [-a, b - r]][q];
        const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]][q];
        if (s < len) {
          x = sx + dx * s;
          y = sy + dy * s;
          break;
        }
        s -= len;
        if (s < arc) {
          const t = -Math.PI / 2 + (q * Math.PI) / 2 + s / r;
          const [ox, oy] = [[a - r, -(b - r)], [a - r, b - r], [-(a - r), b - r], [-(a - r), -(b - r)]][q];
          x = ox + Math.cos(t) * r;
          y = oy + Math.sin(t) * r;
          break;
        }
        s -= arc;
      }
      const px = cx + x;
      const py = cy + y;
      if (px < -20 || px > w + 20 || py < bar * 0.4 || py > 740) continue;
      // Проходи між секторами й кілька порожніх місць
      if (Math.abs(x) < 16 || Math.abs(Math.abs(y) - 130) < 15 || Math.abs(Math.abs(x) - 330) < 14) continue;
      if (rnd() < 0.1) {
        dot(c, px, py, 7, "#0e1c30");
        continue;
      }
      const own = rnd() < 0.82 ? (x < 0 ? RED : BLUE) : PLAIN;
      const coat = own[Math.floor(rnd() * own.length)];
      const ang = Math.atan2(-y, -x);
      const jx = rnd(-2, 2);
      c.save();
      c.translate(px + jx, py + rnd(-2, 2));
      c.rotate(ang);
      c.beginPath();
      c.ellipse(0, 0, 8, 12.5, 0, 0, TAU);
      c.fillStyle = coat;
      c.strokeStyle = "#0a1422";
      c.lineWidth = 2;
      c.fill();
      c.stroke();
      // Дехто тягне руки до поля
      if (rnd() < 0.16) {
        c.strokeStyle = coat;
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(2, -10);
        c.lineTo(14, -9);
        c.moveTo(2, 10);
        c.lineTo(14, 9);
        c.stroke();
      }
      dot(c, 1, 0, 6.6, "#0a1422");
      dot(c, 1, 0, 5.4, HAIR[Math.floor(rnd() * HAIR.length)]);
      c.restore();
    }
  }
  // Лід навколо столу й борт
  ring(0, 60);
  c.fillStyle = "#1b3c5e";
  c.fill();
  c.strokeStyle = "#0a1422";
  c.lineWidth = 16;
  c.stroke();
  c.strokeStyle = "#f2c84b";
  c.lineWidth = 7;
  c.stroke();
  // Прожектори гасять далекі ряди
  glow(c, cx, cy, w * 0.62, "#cfe9ff1c", "#050b14d8", 0.72);
};
