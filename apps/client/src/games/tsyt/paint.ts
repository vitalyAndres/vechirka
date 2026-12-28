/**
 * Малюнки «Цить!»: хата вночі, велетень під клаптиковою ковдрою, миші, кіт, гусак, посуд.
 * Туш і пласкі фарби. Хто стоїть на підлозі — стоїть у точці (0, 0), y вниз.
 */
import { TSYT } from "@vechirka/shared";
import { el, path } from "../claw/paint";
import { INK, tone, type G } from "../ice/paint";

export const HUT = {
  wall: "#46587a",
  wall2: "#3d4d6d",
  side: "#36445f",
  floor: "#80624f",
  floor2: "#745746",
  wood: "#9a6a42",
  wood2: "#6d4730",
  linen: "#efe6d2",
  skin: "#e8a882",
  skin2: "#d98d68",
  hair: "#a8502b",
  cheese: "#f7c93f",
  cheese2: "#d99a22",
  moon: "#cfe0f2",
};
const TAU = Math.PI * 2;
/** Що видно на екрані 16:9: 1920×1080, підлога — нижні 560 */
export const VIEW = { x: -60, y: -440, w: 1920, h: 1080 };

const line = (g: G, d: string, color: string, w: number) => path(g, d, null, w, color);
function box(g: G, x: number, y: number, w: number, h: number, fill: string, lw = 4) {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
  if (lw) {
    g.strokeStyle = INK;
    g.lineWidth = lw;
    g.strokeRect(x, y, w, h);
  }
}
export function at(g: G, x: number, y: number, fn: () => void, k = 1, flip = false, rot = 0) {
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  g.scale(flip ? -k : k, k);
  fn();
  g.restore();
}

/** Межа бокової стіни з підлогою */
export const sideX = (y: number) => 104 - y * 0.235;

/** Нерухоме: стіни, підлога, сходи, килим, вікно, ліжко. Малюється раз */
export function paintHut(g: G, x0: number, x1: number, y0: number, y1: number, dark: boolean) {
  g.lineJoin = g.lineCap = "round";
  // Стіна: побілка поверх зрубу
  g.fillStyle = HUT.wall;
  g.fillRect(x0, y0, x1 - x0, -y0 + 4);
  for (let y = -30, i = 0; y > y0; y -= 74, i++) {
    line(g, `M${x0} ${y}Q${(x0 + x1) / 2} ${y - 7 + (i % 2) * 12} ${x1} ${y}`, HUT.wall2, 7);
    for (let k = 0; k < 5; k++) line(g, `M${180 + k * 390 + (i % 3) * 90} ${y - 34}q34-6 70 0`, HUT.wall2, 4);
  }
  // Підлога: дошки сходяться вдалину
  g.fillStyle = HUT.floor;
  g.fillRect(x0, 0, x1 - x0, y1);
  const seam = (i: number, y: number) => 900 + i * (118 + y * 0.09);
  for (let i = -12; i <= 12; i++) {
    if (i % 2) {
      g.fillStyle = HUT.floor2;
      g.beginPath();
      g.moveTo(seam(i, 0), 0);
      g.lineTo(seam(i + 1, 0), 0);
      g.lineTo(seam(i + 1, y1), y1);
      g.lineTo(seam(i, y1), y1);
      g.fill();
    }
    line(g, `M${seam(i, 0)} 0L${seam(i, y1)} ${y1}`, "#59412f", 4);
    for (let k = 0; k < 3; k++) {
      const y = 70 + ((i * 97 + k * 211 + 1300) % 520);
      line(g, `M${seam(i, y) + 30} ${y}q18 10 46 2`, "#64493a", 3);
    }
  }
  // Місячна пляма з вікна
  g.fillStyle = dark ? "rgba(207,224,242,.34)" : "rgba(207,224,242,.17)";
  for (const [a, b] of [[0, 62], [78, 140]]) {
    g.beginPath();
    g.moveTo(560 + a, 40);
    g.lineTo(560 + b, 40);
    g.lineTo(420 + b * 1.7, 360);
    g.lineTo(420 + a * 1.7, 360);
    g.fill();
  }
  // Круглий плетений килимок
  for (const [k, c] of [[1, "#8c3f3c"], [0.82, "#d8b06a"], [0.68, "#3f6f73"], [0.48, "#d8b06a"], [0.32, "#8c3f3c"]] as const) el(g, 900, 372, 250 * k, 118 * k, c, k === 1 ? 4 : 0);
  // Плінтус
  box(g, x0, -22, x1 - x0, 26, HUT.wood2, 4);

  // Вікно з місяцем
  box(g, 654, -330, 180, 196, HUT.wood, 6);
  box(g, 670, -314, 148, 164, "#1d2c4d", 4);
  el(g, 772, -262, 30, 30, "#f4efd9", 0);
  el(g, 784, -270, 26, 26, "#1d2c4d", 0);
  for (const [x, y] of [[690, -296], [708, -230], [736, -186], [798, -186], [692, -172]]) el(g, x, y, 3, 3, "#f4efd9", 0);
  line(g, "M744-314V-150M670-236H818", INK, 13);
  line(g, "M744-314V-150M670-236H818", HUT.wood, 6);
  path(g, "M642-344H846V-330C826-300 838-250 806-214C812-260 792-300 770-322H718C696-300 676-260 682-214C650-250 662-300 642-330Z", "#b8443c", 5);
  for (let i = 0; i < 9; i++) el(g, 658 + i * 22, -334, 4, 4, HUT.linen, 0);

  // Килим на стіні над ліжком
  box(g, 1130, -400, 620, 330, "#7d2f35", 6);
  box(g, 1152, -380, 576, 290, "#7d2f35", 0);
  g.save();
  g.strokeStyle = "#d8b06a";
  g.lineWidth = 7;
  g.strokeRect(1156, -376, 568, 282);
  g.restore();
  for (let i = 0; i < 4; i++) {
    const x = 1230 + i * 140;
    path(g, `M${x}-330l46 58-46 58-46-58Z`, i % 2 ? "#3f6f73" : "#d8b06a", 0);
    path(g, `M${x}-302l24 30-24 30-24-30Z`, i % 2 ? "#d8b06a" : "#7d2f35", 0);
  }
  for (let i = 0; i < 26; i++) line(g, `M${1138 + i * 24}-70v14`, "#d8b06a", 4);

  // Сходи на горище
  path(g, "M112-440H262L504-22H398L112-404Z", HUT.wood2, 5);
  for (let i = 0; i < 9; i++) {
    const x = 150 + i * 36;
    const y = -404 + i * 47;
    box(g, x, y, 92, 14, HUT.wood, 4);
    box(g, x + 8, y + 14, 78, 33, tone(HUT.wood2, -0.25), 0);
  }
  line(g, "M262-440L526-26", INK, 15);
  line(g, "M262-440L526-26", HUT.wood, 7);
  for (const i of [1, 4, 7]) line(g, `M${262 + i * 32}-${440 - i * 50}v70`, INK, 8);

  // Бокова стіна з норою
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(104, y0);
  g.lineTo(104, 0);
  g.lineTo(sideX(y1), y1);
  g.lineTo(x0, y1);
  g.closePath();
  g.fillStyle = HUT.side;
  g.fill();
  line(g, `M104 ${y0}V0L${sideX(y1)} ${y1}`, INK, 5);
  const { y0: h0, y1: h1 } = TSYT.hole;
  const [ax, bx] = [sideX(h0 + 24), sideX(h1 - 24)];
  path(g, `M${ax} ${h0 + 24}C${ax + 4} ${h0 - 70} ${ax - 60} ${h0 - 66} ${ax - 70} ${h0 + 10}L${bx - 80} ${h1 + 20}L${bx} ${h1 - 24}Z`, "#1a1420", 6);
  path(g, `M${ax - 14} ${h0 + 22}C${ax - 12} ${h0 - 30} ${ax - 50} ${h0 - 28} ${ax - 58} ${h0 + 30}L${bx - 60} ${h1 - 10}L${bx - 12} ${h1 - 34}Z`, "#6b4226", 0);

  // Ліжко: спинки й рама
  path(g, `M${TSYT.bed.x0 - 26} 96V-150C${TSYT.bed.x0 - 26}-206 ${TSYT.bed.x0 + 40}-206 ${TSYT.bed.x0 + 40}-150V96Z`, HUT.wood2, 6);
  el(g, TSYT.bed.x0 + 7, -176, 24, 24, HUT.wood, 6);
  path(g, "M900-64H1812V44H900Z", HUT.linen, 5);
}

/** Передня дошка ліжка — поверх ковдри */
export function paintBedFront(g: G) {
  path(g, `M${TSYT.bed.x0} 18H1830V88H${TSYT.bed.x0}Z`, HUT.wood, 6);
  for (let i = 0; i < 6; i++) path(g, `M${950 + i * 152} 53l26-18 26 18-26 18Z`, i % 2 ? "#b8443c" : "#d8b06a", 4);
  box(g, TSYT.bed.x0 + 6, 88, 34, 16, HUT.wood2, 5);
  box(g, 1770, 88, 34, 16, HUT.wood2, 5);
}

export interface Sleeper {
  /** Подих −1…1 */
  breath: number;
  /** Очі 0…1 */
  eyes: number;
  /** Куди дивиться, −1…1 */
  look: number;
  mood: "sleep" | "stir" | "wake" | "look" | "up";
  /** Шум: 0…1,5, 1 — будить */
  noise: number;
  /** Набирає повітря перед чханням 0…1 */
  sneeze: number;
  /** Чхнув: 0…1 */
  blast: number;
  /** Говорить уві сні */
  talk: boolean;
  /** Ковдра підскакує від газів 0…1 */
  gas: number;
  t: number;
  cold: boolean;
}

const PATCHES = ["#c2513f", "#e3a83a", "#4f8a86", "#d8c49a", "#7a5a93", "#3f6394", "#d97b45"];

export function paintGiant(g: G, s: Sleeper) {
  g.lineJoin = g.lineCap = "round";
  const b = s.breath * (s.mood === "sleep" || s.mood === "stir" ? 1 : 0.2);
  const up = s.mood === "up" ? 1 : 0;
  const belly = -238 - b * 26 - s.gas * 34 - s.sneeze * 20;

  // Ступні стирчать з-під ковдри
  for (const [i, x] of [1716, 1786].entries()) {
    const wig = s.mood === "stir" ? Math.sin(s.t / 90 + i * 2) * 0.13 : 0;
    at(g, x, -20, () => {
      path(g, "M-32 20C-40-40-44-96-22-118C0-134 30-128 34-100C40-60 30-20 30 20Z", HUT.skin, 6);
      for (let k = 0; k < 5; k++) el(g, -26 + k * 14.5, -122 + Math.abs(k - 1) * 5, k ? 9 : 13, k ? 10 : 14, HUT.skin, 5);
      el(g, 0, -48, 15, 24, HUT.skin2, 0);
      if (!i) path(g, "M8-88l16 10-4 14-18-10Z", "#efe6d2", 3);
    }, 1, false, wig + (i ? 0.1 : -0.06));
  }

  // Ковдра: пагорб пуза з клаптиків
  const hill = new Path2D(`M1082 40C1064-60 1096-150 1180-196C1262 ${belly - 28} 1420 ${belly - 34} 1500 ${belly + 58}C1572-128 1650-124 1716-92C1748-70 1752 0 1750 40Z`);
  g.fillStyle = PATCHES[3];
  g.fill(hill);
  g.save();
  g.clip(hill);
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 9; c++) {
      const x = 1070 + c * 78 + (r % 2) * 20;
      const y = 40 - r * 74 + (b * -6 - s.gas * 8) * r;
      g.fillStyle = PATCHES[(r * 5 + c * 3) % PATCHES.length];
      g.fillRect(x, y - 74, 80, 78);
      g.strokeStyle = "rgba(20,34,43,.5)";
      g.lineWidth = 3;
      g.setLineDash([9, 7]);
      g.strokeRect(x + 6, y - 68, 67, 66);
      g.setLineDash([]);
      if ((r + c) % 4 === 1) for (let k = 0; k < 4; k++) el(g, x + 22 + (k % 2) * 34, y - 52 + (k >> 1) * 30, 6, 6, "rgba(255,255,255,.45)", 0);
    }
  g.fillStyle = "rgba(20,30,60,.24)";
  g.beginPath();
  g.ellipse(1610, 40, 330, 150, 0, 0, TAU);
  g.fill();
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.stroke(hill);
  // Відворот простирадла й рука на пузі
  path(g, "M1076 40C1062-60 1092-146 1172-190C1192-176 1190-150 1172-130C1130-84 1122-20 1130 40Z", HUT.linen, 5);
  at(g, 1290, belly + 52 + b * 4, () => {
    path(g, "M-70 40C-60-6-10-22 40-12C70-8 86 6 84 22C80 40 20 46-20 52Z", HUT.skin, 6);
    for (let k = 0; k < 3; k++) line(g, `M${34 + k * 14} ${-6 + k * 5}l22 5`, INK, 4);
  }, 1, false, s.mood === "stir" ? Math.sin(s.t / 70) * 0.05 : 0);

  // Подушка
  path(g, "M868 34C856-30 862-96 900-112C960-126 1080-120 1116-96C1132-50 1128 10 1118 40Z", HUT.linen, 6);
  line(g, "M888-86q30 12 40 34M1096-80q-26 14-34 40", "#cfc3a8", 5);

  // Голова
  const nod = up ? -0.1 : s.sneeze * -0.12 + s.blast * 0.22 + b * 0.012;
  at(g, 992, -58 - up * 46 - s.sneeze * 14 + s.blast * 22, () => {
    // Вухо: ловить звук
    const tw = s.noise > 0.35 ? Math.sin(s.t / 45) * 0.09 * Math.min(1, s.noise) : 0;
    at(g, 104, -74, () => {
      path(g, "M-14 34C-24-8-14-52 22-54C58-54 62-8 40 20C30 34 22 52 4 50Z", HUT.skin, 6);
      path(g, "M2 18C0-12 10-32 26-32C40-30 38-6 24 8", null, 5);
      line(g, "M8 14l-14 12M12 20l-8 16M18 18l2 16", HUT.hair, 4);
    }, 1 + Math.min(0.4, s.noise * 0.25), false, tw);
    // Обличчя
    path(g, "M-104-60C-112-150-50-190 8-188C76-186 120-140 112-66C108 6 60 44 2 44C-60 44-98 6-104-60Z", up ? "#e0785a" : HUT.skin, 6);
    el(g, -62, -28, 24, 15, up ? "#c9512f" : HUT.skin2, 0);
    el(g, 74, -30, 22, 14, up ? "#c9512f" : HUT.skin2, 0);
    // Очі
    const open = s.eyes;
    for (const [i, x] of [-44, 48].entries()) {
      const y = -82;
      if (open > 0.08) {
        const h = 27 * (i ? Math.min(1, open * 1.5) : Math.max(0.06, open * 1.35 - 0.35));
        el(g, x, y, 28, h, "#fffdf2", 5);
        if (h > 7) {
          g.save();
          g.beginPath();
          g.ellipse(x, y, 26, h - 2, 0, 0, TAU);
          g.clip();
          el(g, x + s.look * 13, y + 4, 11, 12, "#4a7f3f", 0);
          el(g, x + s.look * 14, y + 4, 5.5, 6, INK, 0);
          line(g, `M${x - 22} ${y - 10}l12 5M${x + 22} ${y - 8}l-10 5`, "#e06a55", 2.5);
          g.restore();
        }
      } else {
        const sq = s.sneeze > 0.1 ? 10 : 0;
        path(g, `M${x - 26} ${y + sq}Q${x} ${y + 22 - sq * 2} ${x + 26} ${y + sq}`, null, 6);
        for (const k of [-16, 0, 16]) line(g, `M${x + k} ${y + 12 - Math.abs(k) * 0.25}l${k * 0.2} 9`, INK, 3.5);
      }
      const brow = up ? 16 : open > 0.3 ? 6 : s.mood === "stir" ? Math.sin(s.t / 160 + i) * 4 : 0;
      line(g, i ? `M${x - 24} ${y - 26 + brow}Q${x + 6} ${y - 48} ${x + 36} ${y - 32}` : `M${x + 24} ${y - 26 + brow}Q${x - 6} ${y - 48} ${x - 36} ${y - 32}`, INK, 19);
      line(g, i ? `M${x - 24} ${y - 26 + brow}Q${x + 6} ${y - 48} ${x + 36} ${y - 32}` : `M${x + 24} ${y - 26 + brow}Q${x - 6} ${y - 48} ${x - 36} ${y - 32}`, HUT.hair, 10);
    }
    // Борода, рот, вуса, ніс
    path(g, "M-100-34C-104 34-64 92 4 96C72 92 114 34 108-36C92-10 66-2 46-2H-40C-62-2-86-10-100-34Z", HUT.hair, 6);
    line(g, "M-62 28q8 22 22 34M-12 44q4 20 12 32M44 40q-2 18-12 32M78 18q-4 16-16 30", tone(HUT.hair, -0.25), 5);
    const puff = s.talk ? 0.4 + 0.6 * Math.abs(Math.sin(s.t / 95)) : up ? 1 : s.sneeze > 0 ? s.sneeze : s.blast > 0 ? 1 : Math.max(0.12, 0.4 - b * 0.35);
    el(g, 4, 20, 20 + puff * 8, 7 + puff * 20, "#4a1518", 5);
    if (puff > 0.45) el(g, 4, 28 + puff * 8, 14, 7, "#d9605a", 0);
    if (puff > 0.3) path(g, `M-6 ${15 - puff * 18}h13v11h-13Z`, "#fff7df", 3);
    const curl = s.blast * 14 + b * 5;
    path(g, `M4-16C-24-24-66-20-92 ${8 - curl}C-70 ${14 - curl}-40 16 4 2C48 16 78 ${14 - curl} 100 ${8 - curl}C74-20 32-24 4-16Z`, tone(HUT.hair, 0.14), 6);
    el(g, 2, -46, 35, 31, s.cold ? "#dd5a45" : HUT.skin2, 6);
    el(g, -10, -56, 10, 7, "rgba(255,255,255,.4)", 0);
    if (s.cold) path(g, `M12-20q8 ${14 + b * 6} 2 ${24 + b * 8}q-10 0-8-10Z`, "#bfe3c6", 3.5);
    // Нічний ковпак
    const sway = Math.sin(s.t / 900) * 8;
    path(g, `M-104-118C-90-196-30-226 20-220C-40-262-122-250-168-${184 - sway}C-150-186-128-178-108-160Z`, "#4f8a86", 6);
    path(g, `M-104-118C-96-186-44-222 14-220C74-216 112-176 112-116C60-150-44-154-104-118Z`, "#4f8a86", 6);
    line(g, "M-66-168q22-26 52-32M-10-150q14-34 40-48M56-146q16-18 24-34", "#e8dcc0", 9);
    path(g, "M-114-104C-60-146 64-144 120-102C126-124 120-140 108-146C50-176-54-178-102-148C-116-138-120-122-114-104Z", HUT.linen, 6);
    el(g, -172, -176 + sway, 21, 21, HUT.linen, 5);
  }, 1, false, nod);
}

/** Капець велетня: у ньому можна сидіти, ніхто не побачить */
export function paintSlipper(g: G, full: boolean, t: number) {
  path(g, "M-82 18C-96-20-80-50-50-54C-10-60 40-84 74-62C104-42 100 10 78 22C40 36-50 36-82 18Z", "#9c4a3c", 6);
  g.save();
  g.clip(new Path2D("M-82 18C-96-20-80-50-50-54C-10-60 40-84 74-62C104-42 100 10 78 22C40 36-50 36-82 18Z"));
  for (let i = -6; i < 8; i++) {
    line(g, `M${i * 26}-90L${i * 26 + 40} 40`, "#d8b06a", 5);
    line(g, `M${i * 26}-90L${i * 26 - 40} 40`, "#6b2c28", 5);
  }
  g.restore();
  path(g, "M-82 18C-96-20-80-50-50-54C-10-60 40-84 74-62C104-42 100 10 78 22C40 36-50 36-82 18Z", null, 6);
  path(g, "M-74 6C-80-24-66-42-40-42C-14-42-6-18-10 6C-14 22-66 24-74 6Z", "#2a1620", 5);
  el(g, 62, -70, 17, 15, HUT.linen, 5);
  if (full) {
    const blink = Math.floor(t / 180) % 17 === 0 ? 1.5 : 8;
    for (const x of [-54, -30]) {
      el(g, x, -14, 9, blink, "#fff", 0);
      if (blink > 2) el(g, x + 2, -13, 4, 4.5, INK, 0);
    }
  }
}

export interface MouseLook {
  color: string;
  /** Крок, радіани; 0 — стоїть */
  walk: number;
  left: boolean;
  carry: number;
  stun: boolean;
  /** Завмерла з переляку */
  freeze: boolean;
  turbo: boolean;
  t: number;
  nest?: boolean;
}

/** Миша на задніх лапах, заввишки близько 84, у хустці кольору гравця */
export function paintMouse(g: G, m: MouseLook) {
  g.save();
  g.lineJoin = g.lineCap = "round";
  if (m.left) g.scale(-1, 1);
  const w = m.walk ? Math.sin(m.walk) : 0;
  const fur = "#b9b3ae";
  const dark = "#8f8985";
  if (m.freeze) g.translate(Math.sin(m.t / 18) * 1.6, 0);
  // Хвіст
  const tail = `M-20-12C-44-6-52-${22 + w * 6}-66-${20 + Math.sin(m.t / 240) * 8}C-74-18-76-32-68-36`;
  path(g, tail, null, 9);
  path(g, tail, null, 4, "#d99a93");
  g.translate(0, -Math.abs(w) * 5);
  g.rotate((m.walk ? 0.12 : 0) + w * 0.05 + (m.stun ? Math.sin(m.t / 130) * 0.12 : 0));
  // Лапи
  el(g, -9 - w * 9, -4 + Math.abs(w) * 3, 11, 6, "#d99a93", 3.5);
  el(g, 9 + w * 9, -4 + Math.abs(w) * 3, 11, 6, "#d99a93", 3.5);
  // Тіло
  path(g, "M-23-10C-28-34-16-52 2-52C20-50 26-30 22-8C10-1-14-1-23-10Z", fur, 4);
  path(g, "M4-34C16-32 20-18 17-8C8-3-2-4-4-8C-4-20-2-30 4-34Z", "#e4dfd7", 0);
  const up = m.carry === 0 || m.carry === 2;
  if (up) {
    // Лапи вгору — позаду голови, щоб не затуляли мордочку
    line(g, "M-12-38C-40-52-40-90-20-108M16-40C46-52 46-90 28-108", INK, 13);
    line(g, "M-12-38C-40-52-40-90-20-108M16-40C46-52 46-90 28-108", fur, 6);
  }
  // Дальнє вухо, голова, ближнє вухо
  el(g, 18, -86, 13, 15, dark, 4);
  path(g, "M-18-62C-18-82 2-88 16-82C30-76 42-64 46-56C38-46 10-42-4-44C-14-46-18-54-18-62Z", fur, 4);
  el(g, -10, -86, 17, 18, fur, 4);
  el(g, -9, -85, 10, 11, "#e3aaa4", 0);
  el(g, 46, -57, 5, 5, "#d9736c", 3);
  line(g, "M34-54l18 4M34-51l15 9", INK, 2);
  if (m.stun) {
    line(g, "M12-70l9 9M21-70l-9 9", INK, 4);
    for (let i = 0; i < 3; i++) {
      const a = m.t / 260 + (i * TAU) / 3;
      at(g, 6 + Math.cos(a) * 30, -112 + Math.sin(a) * 8, () => path(g, "M0-9L3-3 9-2 4 3 6 9 0 5-6 9-4 3-9-2-3-3Z", "#ffd23f", 3));
    }
  } else {
    const big = m.freeze ? 9 : 6.5;
    el(g, 17, -67, big, big + 1, "#fff", 3);
    el(g, 19, -66, 3.4, 4, INK, 0);
  }
  // Хустка
  path(g, "M-19-52C-8-42 14-40 26-46L24-36C10-30-12-32-22-42Z", m.color, 4);
  path(g, `M-19-46l-${18 + (m.walk ? 8 : 0)} ${-4 + w * 4}l6 12 14-2Z`, m.color, 4);
  // Руки: тримає сир над головою або складені
  if (up) {
    at(g, 6, -106, () => (m.carry === 2 ? paintGold(g, m.t) : paintWedge(g)), 0.94);
  } else {
    el(g, 10, -30 + w * 2, 7, 6, "#d99a93", 3.5);
  }
  if (m.turbo) for (let i = 0; i < 3; i++) line(g, `M-${40 + i * 6} ${-18 - i * 20}h-${20 + ((m.t / 6 + i * 13) % 18)}`, "#fff", 4);
  g.restore();
}

export function paintWedge(g: G) {
  path(g, "M-30-6L18-36C30-32 34-18 32-6Z", HUT.cheese, 4);
  path(g, "M-30-6H32V8H-30Z", HUT.cheese2, 4);
  el(g, 12, -16, 6, 5, HUT.cheese2, 2.5);
  el(g, -6, -11, 4, 3, HUT.cheese2, 2.5);
}
export function paintWheel(g: G, roll: number) {
  el(g, 0, -40, 46, 44, HUT.cheese2, 5);
  el(g, -7, -42, 43, 42, HUT.cheese, 5);
  g.save();
  g.translate(-7, -42);
  g.rotate(roll);
  for (const [x, y, r] of [[-16, -14, 8], [14, -18, 6], [18, 10, 9], [-12, 18, 6], [0, 0, 5]]) el(g, x, y, r, r * 0.9, HUT.cheese2, 3);
  path(g, "M0 0L-34-10A36 36 0 0 0-30 16Z", null, 3, "rgba(20,34,43,.35)");
  g.restore();
}
export function paintGold(g: G, t: number) {
  path(g, "M-32-8L16-42C32-38 38-22 36-8Z", "#ffe066", 4);
  path(g, "M-32-8H36V9H-32Z", "#f2a51f", 4);
  el(g, 14, -20, 7, 6, "#f2a51f", 2.5);
  el(g, -6, -14, 4, 3.5, "#f2a51f", 2.5);
  for (let i = 0; i < 3; i++) {
    const k = ((t / 900 + i / 3) % 1) * Math.PI;
    const s = Math.sin(k) * 9;
    at(g, [-26, 30, 4][i], [-38, -44, -58][i], () => path(g, `M0-${s}Q1-1 ${s} 0Q1 1 0 ${s}Q-1 1-${s} 0Q-1-1 0-${s}Z`, "#fff", 0));
  }
}

export function paintPan(g: G, look: number) {
  if (look === 0) {
    line(g, "M26-10L70-22", INK, 15);
    line(g, "M26-10L70-22", "#6d4730", 8);
    path(g, "M-36-18C-36 8 36 8 36-18Z", "#4b555c", 5);
    el(g, 0, -18, 36, 13, "#2f383e", 5);
    el(g, -4, -18, 14, 5, "#f4efd9", 0);
    el(g, -4, -19, 6, 3, "#f0b429", 0);
  } else if (look === 1) {
    path(g, "M-34-42V-8C-34 6 34 6 34-8V-42Z", "#b8574a", 5);
    el(g, 0, -42, 34, 12, "#3a2020", 5);
    path(g, "M-34-30h-12v12h12M34-30h12v12h-12", null, 5);
    for (const x of [-16, 2, 20]) el(g, x, -18, 5, 5, HUT.linen, 0);
  } else {
    el(g, 0, -8, 38, 16, "#9fb0b8", 5);
    el(g, 0, -12, 26, 9, "#c3d0d6", 0);
    el(g, 0, -22, 8, 7, "#b8443c", 4);
    line(g, "M20 6L62-6", INK, 10);
    line(g, "M20 6L62-6", "#c3d0d6", 5);
    el(g, 68, -9, 11, 7, "#c3d0d6", 4, -0.3);
  }
}

/** Кіт на зміні: рудий, у кашкеті сторожа */
export function paintCat(g: G, angry: boolean, t: number, moving: boolean) {
  const w = moving ? Math.sin(t / (angry ? 55 : 130)) : 0;
  const c = "#dd8a3c";
  g.save();
  g.lineJoin = g.lineCap = "round";
  const tail = `M-62-52C-96-60-100-${100 + Math.sin(t / 260) * 14}-84-${124 + Math.sin(t / 260) * 10}`;
  path(g, tail, null, angry ? 30 : 22);
  path(g, tail, null, angry ? 20 : 13, c);
  for (const [x, k] of [[-46, 1], [-26, -1], [34, -1], [54, 1]]) {
    line(g, `M${x}-30L${x + w * 16 * k}-4`, INK, 21);
    line(g, `M${x}-30L${x + w * 16 * k}-4`, c, 13);
  }
  path(g, "M-70-46C-72-84-20-88 30-82C62-78 74-56 66-34C40-18-50-18-70-46Z", c, 5);
  for (const x of [-40, -16, 8]) line(g, `M${x}-80q6 14 2 26`, "#a85a22", 8);
  at(g, 66, -84, () => {
    path(g, "M-32-20L-34-52-10-38ZM30-20L36-52 12-38Z", c, 5);
    path(g, "M-38-4C-40-34-18-42 2-42C26-42 42-30 40-2C36 24-32 26-38-4Z", c, 5);
    if (angry) {
      line(g, "M-26-20l18 8M28-20l-18 8", INK, 5);
      el(g, -14, -4, 7, 7, "#d9f05a", 3);
      el(g, 16, -4, 7, 7, "#d9f05a", 3);
      line(g, "M-14-10v11M16-10v11", INK, 4);
      path(g, "M-10 10H14L8 20 2 13-4 20Z", "#fff", 3);
    } else {
      line(g, "M-22-4q8 6 16 0M8-4q8 6 16 0", INK, 4.5);
      line(g, "M-8 12q5 5 9 0q5 5 10 0", INK, 3.5);
    }
    el(g, 2, 5, 5, 4, "#c25a52", 2.5);
    line(g, "M-24 8l-22-3M-24 13l-20 6M28 8l22-3M28 13l20 6", INK, 2.5);
    path(g, "M-32-34C-28-62 32-62 36-34C16-42-14-42-32-34Z", "#3f6394", 5);
    path(g, "M-4-38C16-44 46-40 54-28C36-32 14-32-4-30Z", INK, 3);
  });
  el(g, 48, -46, 8, 8, "#ffd23f", 3.5);
  g.restore();
}

/** Гусак у шарфі: котиться сходами й робить вигляд, що так і треба */
export function paintGoose(g: G, dizzy: boolean, walk: number, t: number) {
  g.save();
  g.lineJoin = g.lineCap = "round";
  const w = Math.sin(walk);
  line(g, `M-8-20L${-10 - w * 9}-2M14-20L${14 + w * 9}-2`, INK, 11);
  line(g, `M-8-20L${-10 - w * 9}-2M14-20L${14 + w * 9}-2`, "#ef8a2a", 5);
  path(g, `M${-16 - w * 9}-4h20v7h-24ZM${8 + w * 9}-4h20v7h-24Z`, "#ef8a2a", 3.5);
  path(g, "M-62-58C-46-34-30-16 6-16C44-16 58-40 50-62C40-84 0-82-20-74C-34-68-50-62-62-58Z", "#f7f3e8", 5);
  path(g, "M-34-54C-20-34 10-30 30-44C18-62-10-68-34-54Z", "#dcd6c6", 4);
  path(g, "M22-66C24-96 26-116 24-130C22-154 64-156 62-130C60-108 54-92 52-60Z", "#f7f3e8", 5);
  path(g, "M58-140L92-130 60-122Z", "#ef8a2a", 4);
  path(g, "M22-88C32-82 46-82 57-90L55-74C44-68 32-68 23-74Z", "#b8443c", 4);
  path(g, "M26-78l-14 26 14 4 8-24Z", "#b8443c", 4);
  if (dizzy) {
    line(g, "M40-140l9 9M49-140l-9 9", INK, 3.5);
    for (let i = 0; i < 3; i++) {
      const a = t / 200 + (i * TAU) / 3;
      at(g, 42 + Math.cos(a) * 34, -172 + Math.sin(a) * 9, () => path(g, "M0-10L3-3 10-2 4 3 6 10 0 6-6 10-4 3-10-2-3-3Z", "#ffd23f", 3));
    }
  } else el(g, 46, -135, 4, 4, INK, 0);
  g.restore();
}

/** Їжак із тубою */
export function paintHedgehog(g: G, t: number, blow: number) {
  const w = Math.sin(t / 95);
  g.save();
  g.lineJoin = g.lineCap = "round";
  g.translate(0, -Math.abs(w) * 6);
  el(g, -10 - w * 8, -3, 11, 6, "#8a5a3a", 3.5);
  el(g, 12 + w * 8, -3, 11, 6, "#8a5a3a", 3.5);
  path(g, "M26-10L-6-2-26 2-30-10-48-10-42-24-62-32-48-42-62-56-44-60-48-78-30-74-26-92-10-80 2-96 10-78 26-84 26-66Z", "#5b4436", 4.5);
  path(g, "M4-12C-8-34 0-66 24-66C40-64 58-52 62-46C52-38 40-34 36-14C26-8 12-8 4-12Z", "#e2bd92", 4.5);
  el(g, 62, -47, 5, 5, INK, 0);
  el(g, 32, -53, 4, 4.5, INK, 0);
  const k = 1 + blow * 0.14;
  at(g, 54, -40, () => {
    line(g, "M4-4C22 6 22 34 0 34C-26 34-26-2-6-2C10 0 34-20 36-52", INK, 17);
    line(g, "M4-4C22 6 22 34 0 34C-26 34-26-2-6-2C10 0 34-20 36-52", "#e8b13a", 9);
    path(g, "M8-88C22-76 26-62 28-48H46C48-62 54-76 70-88Z", "#e8b13a", 5);
    el(g, 39, -88, 32, 10, "#7a4a12", 5);
  }, k);
  g.restore();
}

/** Портрет бабусі: інколи в нього здають нерви */
export function paintPortrait(g: G, k: number, t: number) {
  g.save();
  g.lineJoin = g.lineCap = "round";
  if (k) g.rotate(Math.sin(t / 60) * 0.05 * k);
  el(g, 0, 0, 64, 82, "#d8b06a", 6);
  el(g, 0, 0, 50, 67, "#5d6f5b", 5);
  g.save();
  g.beginPath();
  g.ellipse(0, 0, 47, 64, 0, 0, TAU);
  g.clip();
  path(g, "M-54 74C-46 30-20 26 0 26C20 26 46 30 54 74Z", "#7a5a93", 4);
  el(g, 0, -2, 27, 32, "#edc3a2", 4);
  path(g, "M-34 8C-42-40-14-52 0-52C14-52 42-40 34 8C28-14 20-26 0-27C-20-26-28-14-34 8Z", "#b8443c", 4);
  path(g, "M-14 28L0 22 14 28 8 46 0 32-8 46Z", "#b8443c", 4);
  for (const [i, x] of [-11, 11].entries()) {
    el(g, x, -6, 9, 8, "rgba(255,255,255,.75)", 3);
    const r = k ? 5 : 3;
    el(g, x + (k ? (i ? -3 : 3) : 0), -6 + (k ? Math.sin(t / 50 + i) * 2 : 0), r * 0.8, r, INK, 0);
  }
  if (k) {
    el(g, 0, 16, 9, 6, "#4a1518", 3);
    path(g, `M-6 16C-7 ${30 + Math.sin(t / 24) * 4} 7 ${30 + Math.sin(t / 24) * 4} 6 16Z`, "#e06a75", 3);
  } else line(g, "M-9 15q9 5 18 0", INK, 3.5);
  g.restore();
  g.restore();
}

/** Долоня велетня, що дає щигля */
export function paintFlick(g: G, k: number) {
  g.save();
  g.lineJoin = g.lineCap = "round";
  path(g, "M40-420C30-300 20-200 34-120C20-90 30-50 60-40C100-20 150-40 160-90C170-160 150-300 160-420Z", HUT.skin, 7);
  path(g, "M30-420L36-250H164L170-420Z", "#4f8a86", 7);
  line(g, "M52-280h100M50-320h106", "#e8dcc0", 10);
  for (let i = 0; i < 3; i++) path(g, `M${74 + i * 30}-60c-6 26 0 44 14 44s18-20 14-44Z`, HUT.skin, 5);
  g.save();
  g.translate(48, -84);
  g.rotate(0.9 - k * 1.5);
  path(g, "M-14-6C-18 40-12 82 4 84C20 82 22 40 16-6Z", HUT.skin, 6);
  path(g, "M-6 62C-4 76 8 78 12 62Z", "#f6cdb4", 3.5);
  g.restore();
  g.restore();
}

export function bubble(g: G, x: number, y: number, s: string, size: number, tailX: number, tailY: number, maxW = 560) {
  const words = s.split(" ");
  const rows: string[] = [];
  g.font = `800 ${size}px "Nunito Variable","Nunito",system-ui,sans-serif`;
  let row = "";
  for (const w of words) {
    const next = row ? `${row} ${w}` : w;
    if (g.measureText(next).width > maxW && row) {
      rows.push(row);
      row = w;
    } else row = next;
  }
  rows.push(row);
  const w = Math.max(...rows.map((r) => g.measureText(r).width)) + 56;
  const h = rows.length * size * 1.22 + 34;
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, 26);
  g.fillStyle = "#fffaf0";
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.lineJoin = "round";
  g.stroke();
  g.beginPath();
  const bx = Math.max(x - w / 2 + 50, Math.min(x + w / 2 - 50, tailX));
  g.moveTo(bx - 20, y + h / 2 - 3);
  g.lineTo(tailX, tailY);
  g.lineTo(bx + 20, y + h / 2 - 3);
  g.stroke();
  g.fill();
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, 26);
  g.fill();
  g.fillStyle = INK;
  g.textAlign = "center";
  g.textBaseline = "middle";
  rows.forEach((r, i) => g.fillText(r, x, y - h / 2 + 17 + size * 0.61 + i * size * 1.22));
}
