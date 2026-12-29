/** Мем цілком: малюнок або своє фото, а поверх — написи, таблички й бульбашки */
import { memTemplate, MEM, type MemSlot } from "@vechirka/shared";
import { paintTemplate } from "./art";
import { INK, type G } from "./kit";

const CAP = "'Russo One', 'Rubik Variable', sans-serif";
const NOTE = "'Rubik Variable', sans-serif";

interface Fit {
  size: number;
  lines: string[];
}
const cache = new Map<string, Fit>();

/** Найбільший кегль, за якого текст улазить у прямокутник */
function fit(g: G, s: string, w: number, h: number, font: (n: number) => string, max: number, lead: number): Fit {
  const key = `${font(1)}|${w}|${h}|${s}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let out: Fit = { size: 14, lines: [s] };
  for (let size = max; size >= 14; size -= 2) {
    g.font = font(size);
    const lines: string[] = [];
    let row = "";
    let ok = true;
    for (const word of s.split(" ")) {
      let rest = word;
      // Задовге слово ламаємо, лише коли менший кегль уже не врятує
      while (size <= 22 && g.measureText(rest).width > w) {
        let n = rest.length - 1;
        while (n > 1 && g.measureText(rest.slice(0, n)).width > w) n--;
        if (row) lines.push(row);
        row = "";
        lines.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      const next = row ? `${row} ${rest}` : rest;
      if (g.measureText(next).width <= w) row = next;
      else {
        if (row) lines.push(row);
        row = rest;
        if (g.measureText(rest).width > w) ok = false;
      }
    }
    if (row) lines.push(row);
    out = { size, lines };
    if (ok && lines.length * size * lead <= h) break;
  }
  if (cache.size > 300) cache.clear();
  cache.set(key, out);
  return out;
}
/** Шрифти довантажились — усе міряємо заново */
export const forgetFits = () => cache.clear();

function write(g: G, s: string, slot: MemSlot) {
  const cap = slot.kind === "cap";
  const pad = cap ? 0 : 14;
  const font = cap ? (n: number) => `400 ${n}px ${CAP}` : (n: number) => `800 ${n}px ${NOTE}`;
  const lead = cap ? 1.06 : 1.1;
  const f = fit(g, cap ? s.toLocaleUpperCase("uk") : s, slot.w - pad * 2, slot.h - pad, font, cap ? 62 : 40, lead);
  g.font = font(f.size);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const x = slot.x + slot.w / 2;
  // Верхній напис тримається верху, нижній — низу
  const tall = f.lines.length * f.size * lead;
  const y0 = !cap ? slot.y + slot.h / 2 - tall / 2 : slot.y < 200 ? slot.y + f.size * 0.1 : slot.y + slot.h - tall;
  const row = (i: number) => y0 + (i + 0.54) * f.size * lead;
  g.strokeStyle = INK;
  g.lineWidth = Math.max(8, f.size * 0.24);
  if (cap) f.lines.forEach((line, i) => g.strokeText(line, x, row(i)));
  g.fillStyle = cap ? "#fff" : INK;
  f.lines.forEach((line, i) => g.fillText(line, x, row(i)));
  g.textBaseline = "alphabetic";
}

function plate(g: G, s: MemSlot, empty: boolean) {
  if (s.kind === "cap" && !empty) return;
  g.save();
  g.lineJoin = "round";
  g.strokeStyle = INK;
  if (empty) {
    g.fillStyle = "rgba(255,255,255,.72)";
    g.setLineDash([16, 12]);
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(s.x + 3, s.y + 3, s.w - 6, s.h - 6, s.kind === "bubble" ? 30 : 10);
    g.fill();
    g.stroke();
    g.restore();
    return;
  }
  g.lineWidth = 10;
  g.fillStyle = "#fff";
  g.beginPath();
  if (s.kind === "bubble") {
    if (s.tail) {
      const [tx, ty] = s.tail;
      const bx = Math.max(s.x + 60, Math.min(s.x + s.w - 60, tx + (tx < s.x + s.w / 2 ? 20 : -20)));
      const down = ty > s.y + s.h / 2;
      const by = down ? s.y + s.h - 12 : s.y + 12;
      g.moveTo(bx - 24, by);
      g.lineTo(tx, ty);
      g.lineTo(bx + 24, by);
      g.closePath();
    }
    const box = new Path2D();
    box.roundRect(s.x, s.y, s.w, s.h, 34);
    g.stroke();
    g.stroke(box);
    g.fill();
    g.fill(box);
  } else {
    g.roundRect(s.x, s.y, s.w, s.h, 10);
    g.stroke();
    g.fill();
  }
  g.restore();
}

export interface MemPaint {
  tpl: string;
  texts: string[];
  photo?: HTMLImageElement | null;
  /** У редакторі порожні місця видно, а обране підсвічено */
  edit?: number | null;
}

/** Малює мем у прямокутнику 800×600 */
export function paintMeme(g: G, m: MemPaint) {
  g.save();
  g.beginPath();
  g.rect(0, 0, MEM.w, MEM.h);
  g.clip();
  if (m.tpl === "photo") {
    g.fillStyle = "#2c2a33";
    g.fillRect(0, 0, MEM.w, MEM.h);
    const im = m.photo;
    if (im?.naturalWidth) {
      // Знімок на все полотно; зайве обрізаємо порівну
      const k = Math.max(MEM.w / im.naturalWidth, MEM.h / im.naturalHeight);
      g.drawImage(im, (MEM.w - im.naturalWidth * k) / 2, (MEM.h - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k);
    }
  } else paintTemplate(g, m.tpl);
  const slots = memTemplate(m.tpl)?.slots ?? [];
  const edit = m.edit !== undefined && m.edit !== null;
  slots.forEach((s, i) => {
    const text = (m.texts[i] ?? "").trim();
    if (text || edit) plate(g, s, !text);
    if (text) write(g, text, s);
    else if (edit) {
      g.fillStyle = INK;
      g.font = `900 46px ${NOTE}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(i + 1), s.x + s.w / 2, s.y + s.h / 2 + 3);
      g.textBaseline = "alphabetic";
    }
    if (edit && m.edit === i && slots.length > 1) {
      g.strokeStyle = "#ffd34f";
      g.lineWidth = 9;
      g.beginPath();
      g.roundRect(s.x + 2, s.y + 2, s.w - 4, s.h - 4, s.kind === "bubble" ? 32 : 10);
      g.stroke();
    }
  });
  g.restore();
}
