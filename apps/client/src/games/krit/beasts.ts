/**
 * Звірі-метробудівці «Крота в бригаді»: каска, жилет, кайло. Туш і пласкі фарби.
 * Звір стоїть на підлозі в точці (0, 0) обличчям до нас, y вниз, зріст близько 150.
 */
import { KR_COLORS } from "@vechirka/shared";
import { INK, text, tone, type G } from "../ice/paint";
import { el, path } from "../claw/paint";

export type Mood = "ok" | "sus" | "fear" | "joy" | "sad" | "sleep" | "smug";
export interface Look {
  /** Місце в бригаді: від нього вид і колір */
  i: number;
  mood?: Mood;
  t?: number;
  /** Крок: фаза ходи; 0 — стоїть */
  walk?: number;
  /** Помах кайла 0…1 */
  dig?: number | null;
  hold?: "pick" | "paper" | "lamp" | null;
  /** Куди дивиться −1…1 */
  look?: number;
  talk?: boolean;
  /** Каска світить */
  lamp?: boolean;
  bare?: boolean;
}

const TAU = Math.PI * 2;
/** Хутро, світле хутро, темне */
const FUR: [string, string, string][] = [
  ["#7f868f", "#f4efe4", "#2b2f3a"],
  ["#cbb79a", "#fbf3e4", "#e79a9a"],
  ["#eccb9f", "#f8e6cb", "#5f4a3e"],
  ["#e6762c", "#fdf3e2", "#33262a"],
  ["#8d5a34", "#d8ab7c", "#53331d"],
  ["#eeb15f", "#fff3dd", "#d98a90"],
  ["#969da8", "#eef0f0", "#2e323d"],
  ["#c5512b", "#fbe6cc", "#7e2d18"],
  ["#74b04a", "#d9e8a2", "#47792c"],
  ["#7b4e33", "#dcb288", "#4c2e1d"],
];
export const beastOf = (i: number) => i % 10;
export const beastColor = (i: number) => KR_COLORS[i % KR_COLORS.length];

function both(g: G, fn: () => void) {
  fn();
  g.save();
  g.scale(-1, 1);
  fn();
  g.restore();
}
function limb(g: G, d: string, color: string, w: number) {
  g.lineCap = "round";
  path(g, d, null, w + 6);
  path(g, d, null, w, color);
}

function tail(g: G, k: number, t: number) {
  const [fur, light, dark] = FUR[k];
  const sway = Math.sin(t * 1.7) * 0.07;
  g.save();
  g.translate(18, -26);
  g.rotate(sway);
  if (k === 3) {
    path(g, "M0 8C34 18 58-2 56-36C40-34 16-30 0-8Z", fur, 4);
    path(g, "M56-36C58-20 52-8 44 0C38-10 38-24 44-34Z", light, 3);
  } else if (k === 7) {
    path(g, "M0 12C40 16 62-14 58-52C56-78 28-82 24-60C22-44 34-42 32-28C28-16 12-14 0-8Z", fur, 4);
    path(g, "M44-6C50-26 48-50 40-62", null, 4, light);
  } else if (k === 6) {
    limb(g, "M4 4C30 12 48-4 50-28", fur, 18);
    path(g, "M24 0l8 14M40-10l14 8M42-26l16-2", null, 7, dark);
  } else if (k === 4) {
    path(g, "M2 4C24 0 50 6 60 20C52 34 24 32 2 20Z", dark, 4);
    path(g, "M22 8l10 16M36 10l8 14M36 8L24 26", null, 2, tone(dark, 0.25));
  } else if (k === 0) path(g, "M4 6C20 14 32 12 38 4C30-2 18-4 4-6Z", light, 3.5);
  g.restore();
}

/** Вуха й голки — все, що за головою */
function behind(g: G, k: number, t: number) {
  const [fur, light, dark] = FUR[k];
  if (k === 1) {
    const f = Math.sin(t * 2.1) * 0.05;
    for (const s of [-1, 1]) {
      g.save();
      g.translate(s * 15, -118);
      g.rotate(s * 0.2 + f * s);
      path(g, "M-10 4C-15-26-12-58 0-62C12-58 15-26 10 4Z", fur, 4);
      path(g, "M-4-4C-7-26-5-46 0-50C5-46 7-26 4-4Z", dark, 0);
      g.restore();
    }
  } else if (k === 2) {
    const spikes: string[] = [];
    for (let i = 0; i <= 17; i++) {
      const a = Math.PI * 0.86 + (i / 17) * Math.PI * 1.28;
      const r = i % 2 ? 56 : 41;
      spikes.push(`${(Math.cos(a) * r * 0.98).toFixed(1)} ${(-94 + Math.sin(a) * r).toFixed(1)}`);
    }
    path(g, `M-44-58L${spikes.join("L")}L44-58C30-48-30-48-44-58Z`, dark, 4);
    path(g, "M-46-108l10 8M-50-84l12 4M46-108l-10 8M50-84l-12 4", null, 3, tone(dark, 0.35));
  } else if (k === 3 || k === 7)
    both(g, () => {
      path(g, k === 3 ? "M12-116C16-138 26-152 36-156C42-140 42-120 36-104Z" : "M14-114C18-132 22-144 32-156C40-144 40-124 34-106Z", fur, 4);
      path(g, k === 3 ? "M22-122C24-134 28-142 33-146C36-136 35-124 32-114Z" : "M24-124l8-34 5 30Z", k === 3 ? dark : fur, k === 3 ? 0 : 3);
    });
  else if (k === 8)
    both(g, () => {
      el(g, 24, -124, 15, 15, fur, 4);
    });
  else
    both(g, () => {
      const r = k === 9 ? 15 : k === 0 ? 12 : k === 6 ? 13 : 13;
      el(g, 31, -116, r, r, fur, 4);
      el(g, 31, -115, r * 0.52, r * 0.52, k === 0 || k === 4 ? light : dark, 0);
    });
}

function face(g: G, k: number, L: Look, t: number) {
  const [fur, light, dark] = FUR[k];
  const mood = L.mood ?? "ok";
  const lx = (L.look ?? 0) * 4;
  // Голова
  const cheeks = k === 5 ? 45 : k === 8 ? 44 : k === 9 ? 41 : 38;
  path(g, `M-${cheeks}-86C-${cheeks + 2}-112-24-128 0-128C24-128 ${cheeks + 2}-112 ${cheeks}-86C${cheeks - 2}-66 20-58 0-58C-20-58-${cheeks - 2}-66-${cheeks}-86Z`, fur, 4);
  g.save();
  g.beginPath();
  g.ellipse(0, -92, cheeks - 1, 34, 0, 0, TAU);
  g.clip();
  if (k === 0) {
    path(g, "M-9-130L-13-88C-16-70-8-56 0-56C8-56 16-70 13-88L9-130Z", light, 0);
    path(g, "M-40-80C-34-64-22-58-12-60L-16-76Z M40-80C34-64 22-58 12-60L16-76Z", light, 0);
    path(g, "M-12-126C-18-110-14-92-22-74L-36-78L-32-126Z M12-126C18-110 14-92 22-74L36-78L32-126Z", dark, 0);
  } else if (k === 3) {
    path(g, "M-44-92C-24-92-14-84-6-76H6C14-84 24-92 44-92V-50H-44Z", light, 0);
  } else if (k === 6) {
    path(g, "M-44-104C-20-112-10-100 0-96C10-100 20-112 44-104V-80C24-76 12-78 0-86C-12-78-24-76-44-80Z", dark, 0);
    path(g, "M-3-130h6l3 30H-6Z", dark, 0);
    path(g, "M-40-76C-24-72-14-76-8-80H8C14-76 24-72 40-76V-50H-40Z", light, 0);
    path(g, "M-38-108q14-10 28 0M38-108q-14-10-28 0", null, 5, light);
  } else if (k === 5) both(g, () => el(g, 29, -74, 19, 16, light, 0));
  else if (k === 8) {
    path(g, "M-50-78H50V-50H-50Z", light, 0);
    both(g, () => el(g, 33, -80, 5, 3.4, "#e79a7a", 0));
  } else el(g, 0, -74, k === 9 ? 21 : 24, k === 9 ? 15 : 17, light, 0);
  if (k === 7 || k === 1 || k === 2) both(g, () => el(g, 27, -76, 6, 4, "#ee9d86", 0));
  g.restore();

  // Очі
  const blink = mood !== "sleep" && (t * 0.31 + L.i * 0.37) % 1 > 0.965;
  const ey = k === 8 ? -122 : -96;
  const ex = k === 8 ? 24 : 16;
  const big = mood === "fear" ? 1.25 : 1;
  if (mood === "sleep" || blink) both(g, () => path(g, `M${ex - 7} ${ey}q7 7 14 0`, null, 3.5, k === 0 || k === 6 ? light : INK));
  else if (mood === "joy") both(g, () => path(g, `M${ex - 7} ${ey + 4}q7-12 14 0`, null, 4.5, k === 0 || k === 6 ? light : INK));
  else {
    for (const s of [-1, 1]) {
      el(g, s * ex, ey, 8.5 * big, 9.5 * big, "#fff", 3);
      const p = mood === "fear" ? 2.6 : 4.6;
      el(g, s * ex + lx + (mood === "smug" ? 2.5 : 0), ey + 1, p, p, INK, 0);
      if (mood !== "fear") el(g, s * ex + lx + 1.6, ey - 1, 1.5, 1.5, "#fff", 0);
      if (mood === "sus" || mood === "smug") {
        // Примружена повіка
        g.save();
        g.beginPath();
        g.ellipse(s * ex, ey, 8.5, 9.5, 0, 0, TAU);
        g.clip();
        path(g, `M${s * ex - 12} ${ey - 14}h24v${mood === "sus" && s > 0 ? 17 : 12}h-24Z`, fur, 3);
        g.restore();
      }
    }
    if (mood === "sad" || mood === "fear") both(g, () => path(g, `M${ex - 8} ${ey - 13}l14 6`, null, 3.5, k === 0 || k === 6 ? light : INK));
  }
  // Ніс і рот
  if (k === 8) el(g, -4, -96, 1.6, 1.6, INK, 0), el(g, 4, -96, 1.6, 1.6, INK, 0);
  else el(g, lx * 0.5, -81, k === 9 ? 8 : 6, k === 9 ? 6 : 4.6, k === 1 || k === 5 ? dark : INK, k === 1 || k === 5 ? 2.5 : 0);
  const open = L.talk ? Math.abs(Math.sin(t * 11)) : 0;
  const my = k === 8 ? -78 : -73;
  const mw = k === 8 ? 24 : 9;
  if (open > 0.25 || mood === "fear") el(g, 0, my + 3, mw * 0.7, 3 + (mood === "fear" ? 5 : open * 6), "#5b1f2a", 3);
  else if (mood === "sad") path(g, `M${-mw} ${my + 5}q${mw}-9 ${mw * 2} 0`, null, 3.2);
  else if (mood === "smug") path(g, `M${-mw * 0.6} ${my + 2}q${mw} 6 ${mw * 1.9}-6`, null, 3.2);
  else if (mood === "joy") path(g, `M${-mw - 2} ${my - 1}q${mw + 2} 15 ${mw * 2 + 4} 0Z`, "#5b1f2a", 3);
  else path(g, `M${-mw} ${my}q${mw * 0.5} 6 ${mw} 0q${mw * 0.5} 6 ${mw} 0`, null, 3);
  if (k === 4 || k === 1) path(g, k === 4 ? "M-7-71h14v12h-14Z M0-71v12" : "M-5-71h10v8h-10Z M0-71v8", "#fff", 2.4);
  if (k === 5 || k === 3 || k === 6) both(g, () => path(g, "M28-76l16-4M28-71l16 2", null, 1.8, k === 6 ? "#5a606c" : tone(fur, -0.35)));
}

export function paintHelmet(g: G, color: string, lamp: boolean) {
  path(g, "M-33-117C-33-146-16-154 0-154C16-154 33-146 33-117Z", color, 4);
  path(g, "M-7-153h14v36h-14Z", tone(color, 0.28), 0);
  path(g, "M-26-122C-26-138-19-146-13-149", null, 3, tone(color, 0.45));
  path(g, "M-41-118C-20-124 20-124 41-118C42-112 40-110 36-110C16-115-16-115-36-110C-40-110-42-112-41-118Z", tone(color, -0.22), 4);
  el(g, 0, -129, 10, 10, "#45484f", 3.5);
  el(g, 0, -129, 6, 6, lamp ? "#fff3b0" : "#9aa2a6", 0);
}

/** Кайло: руків'я в долоні (0, 0) */
export function paintPick(g: G) {
  limb(g, "M0 16V-44", "#b27a45", 6);
  path(g, "M-32-32C-20-50 20-50 32-32C18-42 8-42 6-38H-6C-8-42-18-42-32-32Z", "#aeb9c0", 3.5);
}
export function paintPaper(g: G, lines = 4) {
  path(g, "M-15-20l28-3 3 38-29 3Z", "#fdf6e4", 3.5);
  for (let i = 0; i < lines; i++) path(g, `M-9 ${-12 + i * 7}l${i === lines - 1 ? 10 : 18}-2`, null, 2, "#7f8a94");
}

export function paintBeast(g: G, L: Look) {
  const k = beastOf(L.i);
  const [fur, light] = FUR[k];
  const vest = beastColor(L.i);
  const t = L.t ?? 0;
  const w = L.walk ?? 0;
  const step = w ? Math.sin(w) : 0;
  const breath = Math.sin(t * 2 + L.i) * 0.012;
  g.save();
  g.lineJoin = g.lineCap = "round";
  // Чоботи
  for (const s of [-1, 1]) {
    const up = w ? Math.max(0, step * s) * 9 : 0;
    path(g, `M${s * 13 - 11} ${-up}v-15h20v6q${s > 0 ? 6 : 0} 2 ${s > 0 ? 6 : 2} 9Z`, "#3a3f4a", 3.5);
  }
  g.translate(0, w ? -Math.abs(step) * 4 : 0);
  g.rotate(w ? step * 0.045 : 0);
  g.scale(1 - breath, 1 + breath);
  tail(g, k, t);
  if (k === 2) behind(g, k, t);
  // Ліва рука за тулубом
  const wave = L.mood === "joy" ? Math.sin(t * 9) * 5 - 34 : 0;
  limb(g, `M-26-50C-40-44-44-${34 - wave}-39-${22 - wave * 1.6}`, fur, 11);
  // Тулуб і жилет
  path(g, "M-30-12C-37-38-30-64 0-64C30-64 37-38 30-12C20-5-20-5-30-12Z", k === 8 || k === 2 ? light : fur, 4);
  path(g, "M-6-64C-32-62-36-38-31-13C-22-9-14-8-8-8L-4-62Z M6-64C32-62 36-38 31-13C22-9 14-8 8-8L4-62Z", vest, 3.5);
  path(g, "M-34-33C-26-30-14-29-7-29M34-33C26-30 14-29 7-29", null, 8, "#fff1b8");
  path(g, "M-20-62C-18-46-18-30-19-12M20-62C18-46 18-30 19-12", null, 4.5, "#fff1b8");
  if (k !== 2) behind(g, k, t);
  face(g, k, L, t);
  if (!L.bare) {
    if (k === 8) {
      // Очі жаби стирчать, тож каска сидить між ними
      g.save();
      g.translate(0, -30);
      g.scale(0.55, 0.62);
      g.translate(0, -14);
      paintHelmet(g, vest, !!L.lamp);
      g.restore();
    } else paintHelmet(g, vest, !!L.lamp);
  }
  // Права рука з інструментом
  const dig = L.dig ?? null;
  if (dig !== null) {
    const a = -1.1 + (dig < 0.6 ? -dig * 0.8 : (dig - 0.6) * 5.2);
    g.save();
    g.translate(27, -50);
    g.rotate(a * 0.55 + 0.4);
    limb(g, "M0 0C10 4 18 6 26 4", fur, 11);
    g.translate(27, 3);
    g.rotate(0.9 + a * 0.5);
    paintPick(g);
    g.restore();
  } else {
    limb(g, `M26-50C40-44 44-${34 - wave} 39-${22 - wave * 1.6}`, fur, 11);
    if (L.hold === "pick") {
      g.save();
      g.translate(41, -24);
      g.rotate(0.12);
      paintPick(g);
      g.restore();
      el(g, 40, -23, 7, 7, fur, 3);
    } else if (L.hold === "paper") {
      g.save();
      g.translate(38, -34);
      g.rotate(-0.1);
      paintPaper(g);
      g.restore();
      el(g, 36, -21, 6.5, 6.5, fur, 3);
    }
  }
  g.restore();
}

/** Сам кріт. open 0…1 — костюм спадає до ніг */
export function paintMole(g: G, o: { i: number; t: number; open: number; joy?: boolean; talk?: boolean }) {
  const k = beastOf(o.i);
  const vest = beastColor(o.i);
  const drop = o.open;
  g.save();
  g.lineJoin = g.lineCap = "round";
  // Лапи-лопати
  const wave = o.joy ? Math.sin(o.t * 8) * 8 : 0;
  const paw = (s: number) => {
    g.save();
    g.translate(s * 38, -58 - wave * s);
    g.rotate(s * (o.joy ? -0.7 : 0.25));
    path(g, "M-14 10C-20-6-10-18 2-18C14-18 22-4 16 10C8 18-6 18-14 10Z", "#f0a3a0", 4);
    for (let i = -1; i <= 1; i++) path(g, `M${i * 9 - 4} 12l4 15 5-15Z`, "#fdf3e2", 3);
    g.restore();
  };
  path(g, "M-34-4C-48-50-40-126 0-128C40-126 48-50 34-4Z", "#453d58", 4);
  path(g, "M-22-4C-28-30-20-52 0-52C20-52 28-30 22-4Z", "#5d5376", 0);
  path(g, "M-30-70C-31-96-20-112-8-118", null, 4, "#6d6289");
  paw(-1);
  paw(1);
  // Морда
  path(g, "M-22-84C-20-100 20-100 22-84C24-68 12-60 0-60C-12-60-24-68-22-84Z", "#6d6289", 3.5);
  el(g, 0, -92, 11, 8.5, "#f0827f", 3.5);
  el(g, -3, -95, 3, 2, "#ffd3cf", 0);
  if (o.joy) both(g, () => path(g, "M13-106q6-9 12 0", null, 3.5, "#fdf3e2"));
  else {
    el(g, -18, -106, 11, 9, "#1d1a28", 3);
    el(g, 18, -106, 11, 9, "#1d1a28", 3);
    path(g, "M-8-108h16M-24-110l7-3M12-110l7-3", null, 3, "#1d1a28");
    path(g, "M-24-109l6-4M12-109l6-4", null, 2.4, "#8fd0e8");
  }
  const m = o.talk ? Math.abs(Math.sin(o.t * 11)) * 5 : 0;
  path(g, `M-11-76q11 ${10 + m} 22 0Z`, "#5b1f2a", 3);
  path(g, "M-5-75h10v6h-10Z M0-75v6", "#fff", 2.2);
  path(g, "M-20-80l-18-4M-20-75l-18 2M20-80l18-4M20-75l18 2", null, 1.8, "#a79cc4");
  g.restore();
  // Костюм: порожня шкура з каскою зсувається донизу
  g.save();
  g.translate(0, drop * 46);
  g.globalAlpha = 1;
  if (drop < 1) {
    g.save();
    g.translate(0, -drop * 46);
    g.beginPath();
    g.rect(-120, -190 + drop * 176, 240, 200);
    g.clip();
    g.translate(0, drop * 46);
    paintBeast(g, { i: o.i, mood: "smug", t: 0 });
    g.restore();
  }
  g.restore();
  if (drop > 0.55) {
    const s = Math.min(1, (drop - 0.55) / 0.45);
    g.save();
    g.scale(1, s);
    path(g, "M-52 4C-58-10-40-20-26-14C-14-26 14-26 26-14C42-20 58-8 52 4C30 12-30 12-52 4Z", FUR[k][0], 4);
    path(g, "M-30 6C-34-6-20-14-8-8L-4 8Z M30 6C34-6 20-14 8-8L4 8Z", vest, 3.5);
    g.save();
    g.translate(58, 26);
    g.rotate(0.35);
    g.scale(0.62, 0.62);
    g.translate(0, 112);
    paintHelmet(g, vest, false);
    g.restore();
    g.restore();
  }
}

/** Голова в касці — для карток гравців: центр (0, 0), радіус близько 46 */
export function paintHead(g: G, i: number, mood: Mood = "ok", t = 0) {
  g.save();
  g.translate(0, 104);
  g.lineJoin = g.lineCap = "round";
  const k = beastOf(i);
  behind(g, k, t);
  face(g, k, { i, mood, t }, t);
  g.save();
  if (k === 8) {
    g.translate(0, -30);
    g.scale(0.55, 0.62);
    g.translate(0, -14);
  }
  paintHelmet(g, beastColor(i), false);
  g.restore();
  g.restore();
}

export function bubble(g: G, x: number, y: number, s: string, size = 18, color = "#fdf6e4", ink = INK) {
  g.font = `900 ${size}px sans-serif`;
  const w = Math.max(size * 1.6, s.length * size * 0.66 + size);
  path(g, `M${x - w / 2} ${y - size}h${w}v${size * 1.9}h${-w / 2 + size * 0.4}l${-size * 0.4} ${size * 0.6}l${-size * 0.4} ${-size * 0.6}h${-w / 2 + size * 0.4}Z`, color, 3);
  text(g, s, x, y, size, ink, null);
}
