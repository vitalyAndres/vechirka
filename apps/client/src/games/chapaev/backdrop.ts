import type { Paint } from "../../components/StageFit";
import { TAU, dice, dot, glow, line } from "../../lib/scenery";

const INK = "#23130b";

/** Стіл на веранді згори: дошки, чай у підсклянику, насіння на газеті, коробка від шашок */
export const paintTable: Paint = (c, w) => {
  const rnd = dice(12);
  const planks = ["#7c4c2b", "#865432", "#754627", "#805030", "#8b5936"];
  for (let i = 0; i < 6; i++) {
    c.fillStyle = planks[i % 5];
    c.fillRect(0, i * 120, w, 120);
    // Волокна й сучки
    for (let k = 0; k < 7; k++) {
      const y = i * 120 + 10 + k * 16 + rnd(-3, 3);
      c.beginPath();
      c.moveTo(-10, y);
      for (let x = 0; x <= w + 160; x += 160) c.quadraticCurveTo(x + 80, y + rnd(-7, 7), x + 160, y + rnd(-3, 3));
      c.strokeStyle = "#4e2c1766";
      c.lineWidth = rnd(1.2, 3);
      c.stroke();
    }
    const kx = rnd(60, w - 60);
    for (const [r, a] of [[20, "55"], [13, "77"], [6, "aa"]] as const) {
      c.beginPath();
      c.ellipse(kx, i * 120 + 60, r * 1.8, r, 0, 0, TAU);
      c.strokeStyle = `#4e2c17${a}`;
      c.lineWidth = 3;
      c.stroke();
    }
    c.fillStyle = "#3a1f10";
    c.fillRect(0, i * 120 - 2, w, 4);
    c.fillStyle = "#ffffff12";
    c.fillRect(0, i * 120 + 2, w, 3);
    for (const x of [26 + (i % 2) * 14, w - 30 - (i % 2) * 12]) for (const y of [26, 94]) dot(c, x, i * 120 + y, 4, "#3a1f10");
  }
  // Кружальця від склянок
  for (const [x, y] of [[w - 250, 640], [w * 0.62, 690]]) {
    c.beginPath();
    c.arc(x, y, 40, 0.4, 5.6);
    c.strokeStyle = "#3f22123d";
    c.lineWidth = 7;
    c.stroke();
  }
  // Газета з насінням
  c.save();
  c.translate(w - 70, 676);
  c.rotate(-0.16);
  c.fillStyle = "#0004";
  c.fillRect(-142, -72, 290, 180);
  c.fillStyle = "#ddd3bd";
  c.fillRect(-150, -80, 290, 180);
  c.fillStyle = "#6d6455";
  c.fillRect(-136, -66, 150, 15);
  for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) c.fillRect(-136 + k * 92, -40 + i * 13, 78 - rnd(0, 18), 4);
  c.restore();
  for (let i = 0; i < 40; i++) {
    c.save();
    c.translate(w - 90 + rnd(-85, 75) + rnd(-30, 30), 665 + rnd(-32, 40));
    c.rotate(rnd(0, 6));
    c.beginPath();
    c.ellipse(0, 0, 7, 3.6, 0, 0, TAU);
    c.fillStyle = i % 4 ? "#2b2622" : "#e6ddc8";
    c.fill();
    c.strokeStyle = "#17120f";
    c.lineWidth = 1.2;
    c.stroke();
    line(c, i % 4 ? "#8d857a" : "#8d8067", 1.3, -5, 0, 5, 0);
    c.restore();
  }
  // Чай із лимоном
  const [tx, ty] = [w - 48, 128];
  dot(c, tx + 8, ty + 12, 58, "#0005");
  dot(c, tx, ty, 56, INK);
  dot(c, tx, ty, 52, "#b9bfc4");
  dot(c, tx, ty, 45, "#e8eef0");
  dot(c, tx, ty, 40, "#a4511b");
  dot(c, tx - 5, ty - 5, 32, "#c06a26");
  dot(c, tx + 7, ty + 7, 20, "#f6e58c");
  dot(c, tx + 7, ty + 7, 16.5, "#f2cf3a");
  for (let i = 0; i < 4; i++) line(c, "#f9efb0", 2.4, tx + 7 + Math.cos((i * TAU) / 8) * 15, ty + 7 + Math.sin((i * TAU) / 8) * 15, tx + 7 - Math.cos((i * TAU) / 8) * 15, ty + 7 - Math.sin((i * TAU) / 8) * 15);
  glow(c, w * 0.32, 340, w * 0.8, "#ffd89a2e", "#170a04c4", 0.7);
};
