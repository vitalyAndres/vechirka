import { WG_COATS, type WgLook } from "@vechirka/shared";

/**
 * Усі дійові особи намальовані кодом на полотні: блідий папір, товста фарба, три тони.
 * Штрих гравюри додає шейдер (engrave.ts), тож тут — лише великі плями й контури.
 */
export const INK = "#0a0d13";
export const BONE = "#eadfc6";
const SHADE = "#b9a98c";
const HOLLOW = "#3a2f2c";

type C = CanvasRenderingContext2D;
export function sheet(w: number, h: number): [HTMLCanvasElement, C] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.lineJoin = g.lineCap = "round";
  return [c, g];
}
export function mix(a: string, b: string, k: number): string {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
}
/** Заливка й контур одним рухом */
function ink(g: C, d: string, fill: string | null, w = 9, line = INK) {
  const p = new Path2D(d);
  if (fill) {
    g.fillStyle = fill;
    g.fill(p);
  }
  if (w) {
    g.strokeStyle = line;
    g.lineWidth = w;
    g.stroke(p);
  }
}
/** Тінь чи світло лише всередині фігури */
function within(g: C, d: string, fn: () => void) {
  g.save();
  g.clip(new Path2D(d));
  fn();
  g.restore();
}
/** Різкі борозни різця вздовж складок */
function cuts(g: C, list: [number, number, number, number][], color: string, w = 5) {
  g.fillStyle = color;
  for (const [x0, y0, x1, y1] of list) {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const l = Math.hypot(dx, dy) || 1;
    const [nx, ny] = [(-dy / l) * w, (dx / l) * w];
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2 + nx, (y0 + y1) / 2 + ny, x1, y1);
    g.quadraticCurveTo((x0 + x1) / 2 - nx * 0.25, (y0 + y1) / 2 - ny * 0.25, x0, y0);
    g.fill();
  }
}

export type Mood = "calm" | "fear" | "ghost" | "grin" | "sleep" | "wink";

// ---------- Голова: полотно 260×320, шия в (130, 268) ----------

export const HEAD = { w: 260, h: 320, neck: [130, 268] as const };
const FACE = "M130 78 C176 78 190 114 188 156 C186 204 164 250 130 252 C96 250 74 204 72 156 C70 114 84 78 130 78 Z";

function hair(g: C, look: WgLook, tone: string) {
  const long = look.hat === 0 || look.hat === 7;
  if (long) ink(g, "M66 260 C36 190 48 96 92 66 C116 48 154 48 172 66 C214 96 226 190 194 260 C184 250 190 210 188 170 L72 170 C70 210 78 250 66 260 Z", tone, 8);
  else ink(g, "M66 188 C52 130 70 74 130 70 C190 74 208 130 194 188 C188 176 190 150 186 134 L74 134 C70 150 72 176 66 188 Z", tone, 8);
}

function hat(g: C, kind: number, main: string) {
  const dark = mix(main, INK, 0.62);
  const lite = mix(main, BONE, 0.3);
  switch (kind) {
    case 1: // капелюх
      ink(g, "M78 100 C70 52 84 26 108 32 C122 42 138 42 152 32 C176 26 190 52 182 100 Z", dark);
      ink(g, "M80 98 L180 98 L182 80 L78 80 Z", lite, 6);
      ink(g, "M28 112 C60 88 200 88 232 112 C214 128 46 128 28 112 Z", dark);
      cuts(g, [[96, 74, 100, 42], [44, 110, 110, 101]], lite, 4);
      break;
    case 2: // хустка
      ink(g, "M130 34 C196 34 220 100 210 168 C206 214 178 262 130 268 C82 262 54 214 50 168 C40 100 64 34 130 34 Z M130 88 C92 88 78 120 80 158 C82 200 102 236 130 240 C158 236 178 200 180 158 C182 120 168 88 130 88 Z", mix(main, "#7a1f22", 0.55));
      for (const [x, y] of [[92, 66], [130, 52], [168, 66], [62, 112], [198, 112], [58, 164], [202, 164], [74, 212], [186, 212]] as const) {
        g.fillStyle = BONE;
        g.beginPath();
        g.arc(x, y, 5.5, 0, 7);
        g.fill();
      }
      ink(g, "M112 254 L148 254 L166 300 L130 278 L96 304 Z", mix(main, "#7a1f22", 0.55));
      break;
    case 3: // кашкет
      ink(g, "M62 104 C48 54 92 32 134 32 C186 32 214 60 198 104 Z", dark);
      ink(g, "M66 104 L194 104 L190 88 L70 88 Z", mix(main, INK, 0.3), 6);
      ink(g, "M70 106 C104 98 156 98 190 106 C184 128 76 128 70 106 Z", INK);
      cuts(g, [[84, 76, 112, 46], [74, 116, 118, 111]], lite, 4);
      break;
    case 4: // циліндр
      ink(g, "M80 100 L74 -2 L186 -2 L180 100 Z", dark);
      ink(g, "M80 98 L180 98 L181 74 L79 74 Z", mix(main, "#7a1f22", 0.6), 6);
      ink(g, "M40 108 C70 90 190 90 220 108 C202 124 58 124 40 108 Z", dark);
      cuts(g, [[92, 66, 88, 8], [106, 60, 102, 14]], lite, 5);
      break;
    case 5: // берет
      ink(g, "M56 100 C36 60 96 26 150 34 C214 42 230 82 200 102 C156 88 100 88 56 100 Z", dark);
      ink(g, "M146 34 L152 16", null, 10);
      cuts(g, [[84, 72, 132, 46]], lite, 6);
      break;
    case 6: // вушанка
      ink(g, "M64 104 C58 44 96 30 130 30 C164 30 202 44 196 104 Z", dark);
      ink(g, "M50 122 C44 88 66 78 130 78 C194 78 216 88 210 122 C186 108 74 108 50 122 Z", SHADE);
      ink(g, "M50 112 C34 150 44 206 66 222 C80 200 78 150 76 116 Z M210 112 C226 150 216 206 194 222 C180 200 182 150 184 116 Z", SHADE);
      cuts(g, [[60, 110, 92, 90], [110, 102, 126, 86], [150, 102, 166, 88], [52, 150, 66, 196], [206, 150, 194, 196]], HOLLOW, 5);
      break;
    case 7: // капор
      ink(g, "M130 26 C206 26 236 96 222 176 C214 158 204 122 186 104 C166 88 94 88 74 104 C56 122 46 158 38 176 C24 96 54 26 130 26 Z", dark);
      ink(g, "M44 170 C40 120 70 82 130 82 C190 82 220 120 216 170", null, 7, lite);
      ink(g, "M106 262 L154 262 L176 296 L130 278 L86 298 Z", lite, 7);
      break;
  }
}

export function drawHead(g: C, look: WgLook, coat: string, mood: Mood) {
  const ghost = mood === "ghost";
  const skin = ghost ? "#cfe6df" : BONE;
  const shade = ghost ? "#7fa7a0" : SHADE;
  const tone = ["#2a1d18", "#6b4a2c", "#8a8478", "#1b1a20"][(look.coat + look.hat) % 4];
  if (look.hat !== 2) hair(g, look, tone);
  ink(g, "M108 226 L108 274 L152 274 L152 226 Z", shade);
  ink(g, FACE, skin);
  within(g, FACE, () => {
    // Світло згори зліва: праворуч — тінь
    g.fillStyle = shade;
    g.fill(new Path2D("M196 80 C200 160 180 250 120 262 L200 262 Z M138 196 C160 200 176 190 190 170 L190 240 L150 240 Z"));
    // Западини очей і вилиць
    g.fillStyle = ghost ? "#38605c" : HOLLOW;
    g.globalAlpha = mood === "fear" ? 1 : 0.92;
    const o = mood === "fear" ? 1.22 : 1;
    for (const x of [106, 155]) {
      g.beginPath();
      g.ellipse(x, 152, 18 * o, 21 * o, x < 130 ? 0.15 : -0.15, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
  });
  // Очі
  for (const x of [106, 155]) {
    if (ghost) {
      g.fillStyle = "#f4fffb";
      g.beginPath();
      g.arc(x, 153, 6.5, 0, 7);
      g.fill();
      continue;
    }
    if (mood === "sleep" || (mood === "wink" && x > 130)) {
      // Повіка й вії
      g.fillStyle = SHADE;
      g.beginPath();
      g.ellipse(x, 153, 15, 14, 0, 0, 7);
      g.fill();
      ink(g, `M${x - 15} 156 Q${x} 170 ${x + 15} 156 M${x - 8} 163 L${x - 11} 171 M${x} 166 L${x} 174 M${x + 8} 163 L${x + 11} 171`, null, 5);
      continue;
    }
    g.fillStyle = "#fbf6e8";
    g.beginPath();
    if (mood === "fear") g.ellipse(x, 153, 14, 16, 0, 0, 7);
    else g.ellipse(x, 155, 12.5, 9.5, 0, 0, 7);
    g.fill();
    g.fillStyle = INK;
    g.beginPath();
    g.arc(x + (mood === "fear" ? 0 : 1), 155, mood === "fear" ? 4 : 5.5, 0, 7);
    g.fill();
  }
  // Брови
  if (mood === "fear") ink(g, "M84 122 Q102 108 122 118 M140 118 Q160 108 178 122", null, 7, tone);
  else ink(g, "M86 130 Q104 122 121 131 M141 131 Q158 122 176 130", null, 7, tone);
  // Ніс і рот
  ink(g, "M130 156 C126 176 120 188 118 194 C124 200 134 200 140 195", null, 6);
  if (mood === "grin") {
    ink(g, "M88 202 C110 220 150 220 172 202 C166 240 96 240 88 202 Z", "#fbf6e8", 6);
    ink(g, "M104 212 L106 226 M118 216 L119 232 M131 217 L131 234 M144 216 L143 232 M157 212 L155 226", null, 4);
  } else if (mood === "fear") ink(g, "M116 220 C118 208 144 208 146 220 C146 236 116 236 116 220 Z", "#4a1715", 5);
  else if (ghost) ink(g, "M114 222 Q130 212 148 222", null, 6, "#38605c");
  else ink(g, "M114 220 Q132 224 148 217", null, 6);
  if (look.beard === 2) ink(g, "M76 186 C84 206 100 208 112 206 C124 200 140 200 150 206 C164 208 178 204 184 186 C190 240 166 296 130 304 C94 296 70 240 76 186 Z M112 220 C120 228 142 228 150 220 C146 214 118 214 112 220 Z", tone, 7);
  if (look.beard) ink(g, "M130 200 C112 194 92 202 78 220 C98 224 116 218 130 208 C144 218 164 224 184 220 C170 202 148 194 130 200 Z", tone, 6);
  if (look.glasses) {
    g.strokeStyle = INK;
    g.lineWidth = 7;
    for (const x of [105, 156]) {
      g.beginPath();
      g.arc(x, 153, 22, 0, 7);
      g.fillStyle = "rgba(190,220,214,.28)";
      g.fill();
      g.stroke();
    }
    ink(g, "M127 150 Q130 145 134 150 M83 150 L72 144 M178 150 L190 144", null, 6);
  }
  hat(g, look.hat, coat);
}

// ---------- Тіло: полотно 400×640, комір у (200, 40) ----------

export const BODY = { w: 400, h: 640, neck: [200, 46] as const };
export type Pose = "stand" | "sit" | "ghost" | "fall";

function item(g: C, kind: number, pose: Pose, coat: string) {
  const y = pose === "sit" ? 0 : 0;
  g.save();
  g.translate(0, y);
  switch (kind) {
    case 1: {
      const [x, t] = pose === "sit" ? [118, 220] : [262, 430];
      g.translate(x, t);
      ink(g, "M50 6 C50 -22 110 -22 110 6", null, 10);
      ink(g, "M0 6 L164 6 L164 116 L0 116 Z", "#7a4a26");
      ink(g, "M0 60 L164 60 M34 6 L34 116 M130 6 L130 116", null, 6);
      g.fillStyle = "#d2a545";
      g.fillRect(72, 52, 20, 18);
      break;
    }
    case 2:
      g.translate(pose === "sit" ? 300 : 318, pose === "sit" ? 150 : 290);
      ink(g, "M0 -30 C-34 40 -16 190 0 250 C16 190 34 40 0 -30 Z", "#25262e");
      ink(g, "M0 -30 L0 -64 C0 -92 34 -90 32 -66", null, 11);
      cuts(g, [[-10, 20, -4, 200], [8, 30, 5, 190]], "#5c6474", 5);
      break;
    case 3: {
      const [x, t] = pose === "sit" ? [200, 300] : [206, 240];
      g.translate(x, t);
      ink(g, "M-58 60 C-70 0 -40 -34 0 -34 C40 -34 70 0 58 60 Z", "#17161c");
      ink(g, "M-34 -26 L-46 -84 L-14 -62 L14 -62 L46 -84 L34 -26 C20 -8 -20 -8 -34 -26 Z", "#17161c");
      g.fillStyle = "#e9c44a";
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(s * 16, -42, 8, 6, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = INK;
      g.fillRect(-18, -48, 4, 12);
      g.fillRect(14, -48, 4, 12);
      break;
    }
    case 4:
      g.translate(200, pose === "sit" ? 210 : 270);
      ink(g, "M-96 -46 L0 -34 L96 -46 L96 70 L0 82 L-96 70 Z", "#d8ccb0");
      ink(g, "M0 -34 L0 82 M-80 -24 L-16 -16 M-80 0 L-16 8 M-80 24 L-16 32 M16 -16 L80 -24 M16 8 L80 0 M16 32 L50 28", null, 6, "#4a4038");
      break;
  }
  g.restore();
  void coat;
}

export function drawBody(g: C, look: WgLook, coat: string, pose: Pose) {
  const dark = mix(coat, INK, 0.5);
  const lite = mix(coat, BONE, 0.38);
  if (pose === "ghost") {
    const d = "M200 30 C262 40 306 84 312 170 C320 300 332 420 352 560 C330 540 318 548 306 590 C290 560 276 566 262 616 C246 580 226 582 212 632 C196 584 176 580 160 612 C148 566 130 560 110 590 C100 548 80 540 52 560 C70 420 80 300 88 170 C94 84 138 40 200 30 Z";
    const gr = g.createLinearGradient(0, 20, 0, 640);
    gr.addColorStop(0, mix(coat, "#dff5ee", 0.55));
    gr.addColorStop(0.45, mix(coat, "#9fd0c5", 0.6));
    gr.addColorStop(1, "rgba(120,190,180,0)");
    g.fillStyle = gr;
    g.fill(new Path2D(d));
    g.strokeStyle = "rgba(230,255,248,.65)";
    g.lineWidth = 6;
    g.stroke(new Path2D("M200 30 C138 40 94 84 88 170 C80 300 70 420 58 520 M200 30 C262 40 306 84 312 170 C320 300 332 420 344 520"));
    cuts(g, [[150, 120, 130, 420], [200, 160, 204, 480], [252, 120, 276, 430]], "rgba(20,50,50,.35)", 10);
    return;
  }
  const sit = pose === "sit";
  // Ноги й черевики
  if (sit) {
    ink(g, "M112 372 L186 372 L182 590 L126 590 Z M214 372 L288 372 L274 590 L218 590 Z", "#23242c");
    ink(g, "M96 588 C96 574 120 572 184 574 L186 620 L92 620 Z M304 588 C304 574 280 572 216 574 L214 620 L308 620 Z", "#17141a");
  } else {
    ink(g, "M138 440 L196 440 L192 592 L146 592 Z M204 440 L262 440 L254 592 L208 592 Z", "#23242c");
    ink(g, "M112 598 C120 582 150 580 194 584 L194 622 L108 622 Z M288 598 C280 582 250 580 206 584 L206 622 L292 622 Z", "#17141a");
  }
  const d = sit
    ? "M200 34 C250 40 292 62 304 110 C314 190 320 250 326 330 C332 372 320 400 292 408 L108 408 C80 400 68 372 74 330 C80 250 86 190 96 110 C108 62 150 40 200 34 Z"
    : "M200 34 C250 40 288 62 298 110 C308 240 316 380 330 508 C290 526 110 526 70 508 C84 380 92 240 102 110 C112 62 150 40 200 34 Z";
  ink(g, d, coat, 10);
  within(g, d, () => {
    g.fillStyle = dark;
    g.fill(new Path2D(sit ? "M340 60 L240 90 C268 200 272 300 250 420 L340 420 Z" : "M340 60 L244 90 C270 240 276 380 262 530 L340 530 Z"));
    if (sit) {
      g.fillStyle = mix(coat, INK, 0.3);
      g.fill(new Path2D("M70 300 C120 286 280 286 330 300 L330 330 C280 316 120 316 70 330 Z"));
    }
    cuts(g, sit ? [[128, 100, 116, 280], [150, 340, 146, 400], [252, 340, 256, 400]] : [[126, 110, 104, 470], [158, 260, 150, 500], [244, 260, 256, 500]], lite, 7);
  });
  // Рукави й долоні
  const arms = sit ? "M104 100 C78 150 72 230 96 300 L150 300 C140 230 142 170 148 120 Z M296 100 C322 150 328 230 304 300 L250 300 C260 230 258 170 252 120 Z" : "M108 100 C80 170 70 270 78 352 L126 352 C130 270 138 190 148 124 Z M292 100 C320 170 330 270 322 352 L274 352 C270 270 262 190 252 124 Z";
  ink(g, arms, mix(coat, INK, 0.16), 9);
  if (sit) ink(g, "M98 296 C100 330 118 342 146 336 C158 328 154 306 150 296 Z M302 296 C300 330 282 342 254 336 C242 328 246 306 250 296 Z", BONE, 8);
  else ink(g, "M80 350 C76 384 88 402 104 402 C122 400 128 376 126 350 Z M320 350 C324 384 312 402 296 402 C278 400 272 376 274 350 Z", BONE, 8);
  // Поли, ґудзики, комір
  ink(g, sit ? "M200 96 L200 300" : "M200 96 L200 512", null, 7);
  g.fillStyle = "#d9b45a";
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(214, 130 + i * (sit ? 48 : 62), 6.5, 0, 7);
    g.fill();
  }
  ink(g, "M200 100 L142 48 L160 30 L200 62 L240 30 L258 48 Z", dark, 8);
  if (look.scarf) {
    ink(g, "M140 40 C160 66 240 66 260 40 L266 74 C236 100 164 100 134 74 Z", "#b23a2e", 8);
    ink(g, "M222 80 L262 78 L276 210 L236 214 Z", "#b23a2e", 8);
    cuts(g, [[230, 112, 266, 110], [234, 150, 270, 148], [150, 58, 196, 78]], BONE, 6);
  }
  if (look.item) item(g, look.item, pose, coat);
}

/** Уся постать одним малюнком (вікна зустрічного потяга, телефон): 400×860 */
export function drawFigure(g: C, look: WgLook, coat: string, pose: Pose, mood: Mood) {
  g.save();
  g.translate(0, 220);
  drawBody(g, look, coat, pose);
  g.translate(200 - 130 * 0.92, 46 - 268 * 0.92);
  g.scale(0.92, 0.92);
  drawHead(g, look, coat, mood);
  g.restore();
}
export const coatOf = (look: WgLook, color?: string) => (color ? mix(color, "#3a2a22", 0.34) : WG_COATS[look.coat]);

// ---------- Провідниця: полотно 700×1500, ступні внизу ----------

export function drawConductor(g: C) {
  const navy = "#2b3a66";
  const lite = "#4a5a80";
  const brass = "#d9a441";
  // Шинель до п'ят
  const coat = "M350 330 C432 340 484 372 500 440 C520 640 540 980 588 1440 C470 1480 230 1480 112 1440 C160 980 180 640 200 440 C216 372 268 340 350 330 Z";
  ink(g, coat, navy, 14);
  within(g, coat, () => {
    g.fillStyle = "#18213d";
    g.fill(new Path2D("M620 380 L452 420 C480 760 470 1160 430 1500 L620 1500 Z"));
    cuts(g, [[232, 460, 176, 1400], [286, 760, 262, 1440], [404, 800, 430, 1440], [330, 900, 326, 1450]], lite, 15);
  });
  // Пояс, ґудзики у два ряди, погони
  ink(g, "M196 716 C280 742 420 742 506 716 L512 770 C420 796 280 796 190 770 Z", "#0d111d", 9);
  ink(g, "M316 730 L384 730 L384 788 L316 788 Z", brass, 8);
  g.fillStyle = brass;
  g.strokeStyle = INK;
  g.lineWidth = 5;
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(350 + s * (62 - i * 5), 440 + i * 58, 12, 0, 7);
      g.fill();
      g.stroke();
    }
  ink(g, "M212 398 L296 356 L306 384 L214 432 Z M488 398 L404 356 L394 384 L486 432 Z", brass, 8);
  // Ліва рука опущена: довгі пальці
  ink(g, "M212 420 C158 560 140 720 150 880 L222 884 C222 740 236 610 262 500 Z", navy, 13);
  ink(g, "M148 868 L226 872 L224 912 L146 908 Z", brass, 8);
  ink(g, "M154 908 C140 980 146 1050 156 1096 C164 1100 168 1090 168 1040 C172 1100 178 1130 188 1130 C196 1126 190 1070 190 1040 C200 1090 208 1108 216 1102 C222 1080 214 1020 212 1000 C224 1024 232 1030 236 1020 C236 980 226 940 218 912 Z", BONE, 7);
  // Комір
  ink(g, "M350 402 L262 352 L282 300 L350 344 L418 300 L438 352 Z", "#0f1526", 10);
  // Обличчя: вузьке, бліде, під козирком темно
  const face = "M350 116 C412 116 428 168 424 226 C420 292 388 352 350 356 C312 352 280 292 276 226 C272 168 288 116 350 116 Z";
  ink(g, "M264 250 C240 180 268 96 350 92 C432 96 460 180 436 250 C442 300 428 312 414 290 L286 290 C272 312 258 300 264 250 Z", "#16131a", 9);
  ink(g, face, "#e4dcc8", 10);
  within(g, face, () => {
    const gr = g.createLinearGradient(0, 120, 0, 270);
    gr.addColorStop(0, "#0a0d13");
    gr.addColorStop(0.62, "rgba(16,14,20,.96)");
    gr.addColorStop(1, "rgba(30,24,28,0)");
    g.fillStyle = gr;
    g.fillRect(260, 100, 180, 180);
    g.fillStyle = "#a99b83";
    g.fill(new Path2D("M440 200 C420 300 390 360 340 366 L440 366 Z"));
  });
  // Усмішка, ширша за потрібне
  ink(g, "M288 272 C314 300 386 300 412 272 C408 326 292 326 288 272 Z", "#f6eed8", 7);
  ink(g, "M304 284 L306 304 M319 290 L320 312 M335 293 L335 316 M350 294 L350 317 M365 293 L365 316 M381 290 L380 312 M396 284 L394 304", null, 4.5);
  ink(g, "M350 228 C346 246 342 256 340 262 C346 268 356 268 361 263", null, 6);
  // Кашкет із крилатим колесом
  ink(g, "M262 164 C232 60 268 24 350 20 C432 24 468 60 438 164 C392 148 308 148 262 164 Z", navy, 12);
  cuts(g, [[284, 130, 290, 60], [312, 120, 318, 48]], lite, 9);
  ink(g, "M258 168 C306 150 394 150 442 168 L438 132 C394 116 306 116 262 132 Z", "#7a1f22", 9);
  ink(g, "M252 172 C300 152 400 152 448 172 C430 214 270 214 252 172 Z", "#080a10", 9);
  ink(g, "M350 60 m-20 0 a20 20 0 1 0 40 0 a20 20 0 1 0 -40 0", brass, 7);
  ink(g, "M350 42 V78 M332 60 H368", null, 4.5);
  ink(g, "M328 52 C300 40 282 44 268 56 C286 60 300 66 326 66 Z M372 52 C400 40 418 44 432 56 C414 60 400 66 374 66 Z", brass, 6);
}
/** Вона ж зі спини: коса, хлястик і жодного обличчя */
export function drawConductorBack(g: C) {
  drawConductor(g);
  const navy = "#2b3a66";
  const lite = "#4a5a80";
  ink(g, "M350 330 C432 340 484 372 500 440 C508 560 514 700 520 820 L180 820 C186 700 192 560 200 440 C216 372 268 340 350 330 Z", navy, 13);
  cuts(g, [[250, 430, 226, 800], [450, 430, 474, 800], [350, 480, 350, 1440]], lite, 13);
  ink(g, "M236 700 L464 700 L464 758 L236 758 Z", "#0d111d", 9);
  g.fillStyle = "#d9a441";
  for (const x of [262, 438]) {
    g.beginPath();
    g.arc(x, 729, 13, 0, 7);
    g.fill();
  }
  // Потилиця й довга коса
  ink(g, "M264 170 C252 250 268 330 304 366 L396 366 C432 330 448 250 436 170 Z", "#16131a", 10);
  cuts(g, [[296, 190, 316, 350], [350, 190, 350, 350], [404, 190, 384, 350]], "#3c3440", 8);
  for (let i = 0; i < 7; i++) ink(g, `M${326 - (i % 2) * 6} ${350 + i * 46} C${318} ${380 + i * 46} ${340} ${402 + i * 46} ${352} ${404 + i * 46} C${368} ${400 + i * 46} ${384} ${378 + i * 46} ${374 + (i % 2) * 6} ${350 + i * 46} Z`, "#241d28", 7);
  ink(g, "M334 668 L370 668 L380 716 L352 700 L324 716 Z", "#7a1f22", 7);
  ink(g, "M262 172 C232 60 268 24 350 20 C432 24 468 60 438 172 C392 190 308 190 262 172 Z", navy, 12);
  ink(g, "M258 178 C306 196 394 196 442 178 L438 142 C394 158 306 158 262 142 Z", "#7a1f22", 9);
}
/** Те, що тягнеться з темряви: рука 260×760, зап'ястя вгорі, пальці вниз */
export function drawReach(g: C) {
  ink(g, "M96 -10 C84 160 78 300 88 430 L172 430 C182 300 176 160 164 -10 Z", "#1a2027", 9);
  cuts(g, [[116, 20, 108, 400], [146, 40, 152, 380]], "#46545a", 7);
  ink(g, "M84 420 C60 470 40 520 30 600 C28 640 24 690 34 708 C44 716 50 690 54 640 C60 600 72 560 84 540 C78 600 74 680 82 736 C90 754 100 746 102 720 C104 660 108 600 114 556 C118 620 122 700 134 752 C144 764 152 750 150 726 C146 660 146 600 146 554 C156 600 166 660 178 712 C188 726 196 714 192 690 C186 630 180 570 176 530 C196 552 212 580 226 606 C238 614 242 600 236 584 C218 530 196 460 176 424 Z", "#c9c3ad", 8);
  ink(g, "M88 500 C84 520 82 530 82 546 M116 506 C114 526 114 540 114 556 M146 504 C146 524 146 540 146 554", null, 5);
  for (const [x, y] of [[33, 700], [88, 738], [140, 748], [184, 712]] as const) ink(g, `M${x - 6} ${y - 14} L${x + 1} ${y + 18} L${x + 8} ${y - 14} Z`, "#2a1518", 0);
}
/** Рука з ліхтарем — окремо, щоб гойдалась: 360×760, плече в (90, 60) */
export function drawLantern(g: C, arm = true) {
  if (arm) {
    ink(g, "M60 40 C130 30 190 120 214 250 L150 282 C126 190 92 140 44 110 Z", "#2b3a66", 12);
    ink(g, "M146 262 L216 236 L228 268 L158 298 Z", "#d9a441", 8);
    ink(g, "M164 292 C168 330 176 352 196 358 C222 356 236 330 226 270 Z", BONE, 8);
  }
  ink(g, "M196 350 C150 370 140 420 142 440 M196 350 C242 370 252 420 250 440", null, 9, "#5a5348");
  ink(g, "M160 440 L232 440 L246 470 L146 470 Z", "#4a443c", 9);
  const gr = g.createRadialGradient(196, 556, 10, 196, 556, 90);
  gr.addColorStop(0, "#fff6d8");
  gr.addColorStop(0.4, "#ffc65a");
  gr.addColorStop(1, "#c2611c");
  g.fillStyle = gr;
  g.fill(new Path2D("M156 470 L236 470 L250 630 L142 630 Z"));
  ink(g, "M156 470 L236 470 L250 630 L142 630 Z M176 470 L170 630 M216 470 L222 630 M149 550 L243 550", null, 8);
  ink(g, "M136 630 L256 630 L262 668 L130 668 Z", "#4a443c", 9);
}

export function drawSkull(g: C) {
  ink(g, "M100 20 C150 20 176 54 174 98 C172 120 160 130 158 146 L156 172 L44 172 L42 146 C40 130 28 120 26 98 C24 54 50 20 100 20 Z", BONE, 8);
  ink(g, "M72 98 m-20 0 a20 22 0 1 0 40 0 a20 22 0 1 0 -40 0 M128 98 m-20 0 a20 22 0 1 0 40 0 a20 22 0 1 0 -40 0 M100 118 L90 138 L110 138 Z", INK, 0);
  ink(g, "M66 150 V172 M84 150 V172 M100 150 V172 M116 150 V172 M134 150 V172", null, 6);
}
