/** Побутівка: планірки, пояснювальні, розкриття кротів. Підлога на рівні y = floor */
import { INK, text, tone, type G } from "../ice/paint";
import { el, path } from "../claw/paint";
import { paintCan } from "./ground";

export function paintShed(g: G, W: number, H: number, floor: number, o: { night: boolean; tone: "calm" | "stern" | "alarm" }) {
  const wall = { calm: "#c98d58", stern: "#a9704a", alarm: "#8d4f4a" }[o.tone];
  g.lineJoin = g.lineCap = "round";
  g.fillStyle = wall;
  g.fillRect(-20, -20, W + 40, H + 40);
  for (let x = 0, i = 0; x < W + 60; x += 58, i++) {
    if (i % 2) {
      g.fillStyle = tone(wall, -0.06);
      g.fillRect(x, 0, 58, floor);
    }
    path(g, `M${x} 0V${floor}`, null, 3, tone(wall, -0.32));
    path(g, `M${x + 20} ${(i * 97) % 300}q8 26 0 60M${x + 38} ${120 + ((i * 53) % 260)}q-6 20 0 44`, null, 2, tone(wall, -0.16));
  }
  path(g, `M-20 ${floor - 74}H${W + 20}V${floor}H-20Z`, tone(wall, -0.28), 4);
  // Підлога
  path(g, `M-20 ${floor}H${W + 20}V${H + 20}H-20Z`, "#5d4138", 4);
  for (let i = 0; i < 3; i++) path(g, `M-20 ${floor + 26 + i * 34}H${W + 20}`, null, 3, "#432d29");

  // Вікно
  g.save();
  g.translate(W * 0.115, floor - 330);
  path(g, "M-78-62H78V62H-78Z", o.night ? "#1b2042" : "#f7cd8c", 5);
  if (o.night) {
    el(g, 34, -22, 16, 16, "#f4efd9", 0);
    for (const [x, y] of [[-50, -40], [-20, -16], [-60, 6], [4, -46]]) el(g, x, y, 2, 2, "#fdf6e4", 0);
  } else el(g, 30, 20, 20, 20, "#f2762e", 0);
  path(g, "M-78 62V24h30V8h34v26h28V14h36v20h28V62Z", o.night ? "#2c325c" : "#b26c58", 0);
  path(g, "M0-62V62M-78 0H78", null, 11);
  path(g, "M0-62V62M-78 0H78M-78-62H78V62H-78Z", null, 5, "#f0dcae");
  path(g, "M-88 62H88v12H-88Z", "#f0dcae", 4);
  // Кактус у касці
  path(g, "M44 62l5-20h26l5 20Z", "#c2513f", 3.5);
  path(g, "M52 42C46 10 78 10 72 42Z", "#4f9a55", 3.5);
  path(g, "M49 18C50 2 74 2 75 18Z", "#f2b632", 3.5);
  g.restore();

  // План на дошці
  g.save();
  g.translate(W * 0.87, floor - 330);
  path(g, "M-104-74H104V74H-104Z", "#2f4b63", 5);
  path(g, "M-104-74H104V74H-104Z", null, 2.5, "#d9a45c");
  text(g, "ПЛАН", -58, -52, 20, "#fdf6e4", null);
  path(g, "M20-50V-22H-26V14H22V50M-26 14H-66V40", null, 6, "#9fd0e8");
  path(g, "M74-50l16 0M74-38l16 0M74-26l10 0", null, 3, "#9fd0e8");
  g.save();
  g.translate(22, 66);
  paintCan(g, 0.6);
  g.restore();
  path(g, "M-74 34l14 14M-60 34l-14 14M68 6l14 14M82 6l-14 14", null, 5, "#ec6a5e");
  text(g, "?", 78, 50, 30, "#ec6a5e", null);
  g.restore();

  // Плакат
  g.save();
  g.translate(W * 0.222, floor - 292);
  g.rotate(-0.04);
  path(g, "M-46-60H46V60H-46Z", "#e5484d", 4);
  path(g, "M-26 34C-32-6-22-34 0-34C22-34 32-6 26 34Z", "#453d58", 3.5);
  el(g, 0, -8, 8, 6, "#f0827f", 3);
  el(g, -12, -17, 7, 6, "#1d1a28", 0);
  el(g, 12, -17, 7, 6, "#1d1a28", 0);
  path(g, "M-46 34H46V60H-46Z", "#fdf6e4", 4);
  text(g, "НЕ КРІТ", 0, 48, 15, INK, null);
  g.restore();

  // Каски на гачках
  for (const [i, c] of ["#f2b632", "#3478f6", "#e5484d"].entries()) {
    g.save();
    g.translate(W * 0.66 + i * 46, floor - 262);
    path(g, "M0-24v10", null, 6);
    path(g, "M-19 8C-19-12-10-16 0-16C10-16 19-12 19 8Z", c, 3.5);
    path(g, "M-24 8h48v6h-48Z", tone(c, -0.25), 3.5);
    g.restore();
  }
}

/** Лампа на дроті й конус світла */
export function paintBulb(g: G, x: number, y0: number, len: number, a: number) {
  g.save();
  g.translate(x, y0);
  g.rotate(a);
  path(g, `M0 0V${len}`, null, 4);
  path(g, `M-34 ${len + 26}C-30 ${len + 4}-12 ${len}-8 ${len - 6}H8C12 ${len} 30 ${len + 4} 34 ${len + 26}Z`, "#3e7a72", 4);
  el(g, 0, len + 30, 12, 11, "#fff3b0", 3.5);
  g.restore();
}

/** Гумова печатка поверх аркуша */
export function paintStamp(g: G, x: number, y: number, s: string, size: number, color: string, k: number, a = -0.14) {
  if (k <= 0) return;
  const pop = 1 + Math.max(0, 1 - k * 4) * 1.6;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(pop, pop);
  g.globalAlpha = Math.min(1, k * 5);
  text(g, s, 0, 1, size, color, null);
  const w = g.measureText(s).width / 2 + size * 0.5;
  g.fillStyle = "#fdf6e4";
  g.strokeStyle = color;
  g.lineWidth = size * 0.16;
  g.beginPath();
  g.roundRect(-w, -size * 0.85, w * 2, size * 1.7, size * 0.3);
  g.fill();
  g.stroke();
  text(g, s, 0, 1, size, color, null);
  g.restore();
}
