import type { Paint } from "../../components/StageFit";
import { TAU, dice, dot, glow } from "../../lib/scenery";

/** Скло пінбольного автомата: промені від столу, планети, зорі й гірлянда лампочок по краю */
export const paintBackglass: Paint = (c, w, bar) => {
  const rnd = dice(33);
  const cx = w * 0.36;
  const cy = bar + (720 - bar) / 2;
  c.fillStyle = "#1a1f52";
  c.fillRect(0, 0, w, 720);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + 0.06;
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx + Math.cos(a) * 1600, cy + Math.sin(a) * 1600);
    c.lineTo(cx + Math.cos(a + TAU / 52) * 1600, cy + Math.sin(a + TAU / 52) * 1600);
    c.closePath();
    c.fillStyle = "#232b6b";
    c.fill();
  }
  // Зорі
  const star = (x: number, y: number, r: number, col: string) => {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU - TAU / 4;
      const q = i % 2 ? r * 0.3 : r;
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    c.closePath();
    c.fillStyle = col;
    c.fill();
  };
  for (let i = 0; i < 70; i++) star(rnd(20, w - 20), rnd(bar, 700), rnd(3, 11), ["#ffd75e", "#ff7fa6", "#8fd8ff", "#f8f2dd"][i % 4]);
  // Планети
  const planet = (x: number, y: number, r: number, a: string, b: string, ring: string) => {
    c.save();
    c.translate(x, y);
    c.rotate(-0.32);
    dot(c, 0, 0, r + 4, "#0c0f2b");
    dot(c, 0, 0, r, a);
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.clip();
    c.fillStyle = b;
    for (let i = -2; i < 3; i++) c.fillRect(-r, i * r * 0.46, r * 2, r * 0.17);
    dot(c, r * 0.5, r * 0.5, r * 1.05, "#0c0f2b30");
    c.restore();
    c.save();
    c.translate(x, y);
    c.rotate(-0.32);
    for (const [col, lw] of [["#0c0f2b", 15], [ring, 8]] as const) {
      c.beginPath();
      c.ellipse(0, 0, r * 1.7, r * 0.42, 0, -0.35, Math.PI + 0.35);
      c.strokeStyle = col;
      c.lineWidth = lw;
      c.stroke();
    }
    c.restore();
  };
  planet(w - 78, 628, 58, "#ff8a5c", "#e8663a", "#ffd75e");
  planet(38, 150, 34, "#5fd0c5", "#35a99f", "#ff9ec0");
  glow(c, cx, cy, w * 0.72, "#7d6bff30", "#0a0b26c0", 0.8);
  // Гірлянда по краю
  const bulb = (x: number, y: number, on: boolean) => {
    if (on) glowDot(x, y);
    dot(c, x, y, 7.5, "#0c0f2b");
    dot(c, x, y, 5.5, on ? "#ffe59a" : "#a8762a");
  };
  const glowDot = (x: number, y: number) => {
    const g = c.createRadialGradient(x, y, 2, x, y, 20);
    g.addColorStop(0, "#ffcf5a99");
    g.addColorStop(1, "#ffcf5a00");
    c.fillStyle = g;
    c.fillRect(x - 20, y - 20, 40, 40);
  };
  const n = Math.round(w / 40);
  for (let i = 0; i <= n; i++) bulb((i / n) * (w - 24) + 12, 708, i % 2 === 0);
  for (let y = 708 - 40; y > bar + 10; y -= 40) for (const x of [12, w - 12]) bulb(x, y, Math.round(y / 40) % 2 === 0);
};
