import { GOLEM, GOLEM_H, TEL_COLORS, TEL_ERASER, TEL_H, TEL_W, TEL_WIDTHS, golemTop, type TelDrawing } from "@vechirka/shared";

/**
 * Лялька з трьох аркушів. Кожен малюнок вирізаємо по контуру (біла «наліпка» під лініями), а рухаємо горизонтальними
 * смужками: так тіло гнеться хвилею, шви не рвуться, а ноги, розрізані навпіл, по черзі крокують.
 */

/** Поля довкола аркуша, одиниці малюнка: туди виступає біла наліпка */
const PAD_U = 44;
/** Пікселів спрайта на одиницю: ТВ — повна чіткість, мініатюри на телефоні — вшестеро менше пам'яті */
export const FINE = 0.5;
export const SMALL = 0.2;

export interface Sprite {
  s: number;
  pad: number;
  w: number;
  h: number;
  ink: HTMLCanvasElement;
  back: HTMLCanvasElement;
  /** Межі ліній в одиницях малюнка */
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Розширення маски на r пікселів по обох осях */
function grow(m: Uint8Array, r: number, SW: number, SH: number): Uint8Array {
  const pass = (src: Uint8Array, n: number, len: number, at: (i: number, k: number) => number) => {
    const out = new Uint8Array(src.length);
    for (let i = 0; i < n; i++) {
      let last = -1e9;
      for (let k = 0; k < len; k++) {
        if (src[at(i, k)]) last = k;
        if (k - last <= r) out[at(i, k)] = 1;
      }
      last = 1e9;
      for (let k = len - 1; k >= 0; k--) {
        if (src[at(i, k)]) last = k;
        if (last - k <= r) out[at(i, k)] = 1;
      }
    }
    return out;
  };
  return pass(pass(m, SH, SW, (y, x) => y * SW + x), SW, SH, (x, y) => y * SW + x);
}

export function makeSprite(d: TelDrawing, part: number, S = FINE): Sprite {
  const PAD = Math.round(PAD_U * S);
  const SW = Math.round(TEL_W * S) + PAD * 2;
  const SH = Math.round(TEL_H * S) + PAD * 2;
  /** Одиниці малюнка → пікселі спрайта */
  const u = (n: number) => Math.max(1, Math.round(n * S));
  const ink = document.createElement("canvas");
  ink.width = SW;
  ink.height = SH;
  const c = ink.getContext("2d", { willReadFrequently: true })!;
  c.lineCap = c.lineJoin = "round";
  c.setTransform(S, 0, 0, S, PAD, PAD);
  for (const s of d) {
    // Гумка на вирізаній фігурці робить дірку, а не білу пляму
    c.globalCompositeOperation = s.c === TEL_ERASER ? "destination-out" : "source-over";
    c.strokeStyle = c.fillStyle = TEL_COLORS[s.c];
    c.lineWidth = TEL_WIDTHS[s.w];
    c.beginPath();
    if (s.p.length === 2) {
      c.arc(s.p[0], s.p[1], TEL_WIDTHS[s.w] / 2, 0, Math.PI * 2);
      c.fill();
      continue;
    }
    c.moveTo(s.p[0], s.p[1]);
    for (let i = 2; i < s.p.length; i += 2) c.lineTo(s.p[i], s.p[i + 1]);
    c.stroke();
  }
  const px = c.getImageData(0, 0, SW, SH).data;
  const mask = new Uint8Array(SW * SH);
  let [top, bottom, left, right] = [1e9, -1, 1e9, -1];
  for (let i = 0; i < mask.length; i++) {
    if (px[i * 4 + 3] < 60) continue;
    mask[i] = 1;
    const x = i % SW;
    const y = (i - x) / SW;
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  const unit = (v: number) => (v - PAD) / S;
  if (bottom < 0) [top, bottom, left, right] = [PAD, SH - PAD, SW / 2, SW / 2];

  /** Що зовні контуру, якщо закрити щілини до 2R пікселів: стовщуємо лінії, заливаємо ззовні, стоншуємо назад */
  const outside = (R: number): [Uint8Array, number] => {
    const closed = grow(mask, R, SW, SH);
    // Край, до якого пришито сусідню частину, вважаємо закритим
    const wall = (edge: number, from: number, to: number) => {
      let [a, b] = [1e9, -1];
      for (let y = edge - u(16); y < edge + u(16); y++) for (let x = 0; x < SW; x++) if (mask[y * SW + x]) [a, b] = [Math.min(a, x), Math.max(b, x)];
      if (b >= 0) for (let y = from; y < to; y++) closed.fill(1, y * SW + a, y * SW + b + 1);
    };
    if (part < 2) wall(SH - PAD - u(16), SH - PAD - u(4), SH);
    if (part > 0) wall(PAD + u(24), 0, PAD + u(4));
    const out = new Uint8Array(SW * SH);
    const queue: number[] = [];
    const visit = (i: number) => {
      if (out[i] || closed[i]) return;
      out[i] = 1;
      queue.push(i);
    };
    for (let x = 0; x < SW; x++) visit(x), visit((SH - 1) * SW + x);
    for (let y = 0; y < SH; y++) visit(y * SW), visit(y * SW + SW - 1);
    while (queue.length) {
      const i = queue.pop()!;
      const x = i % SW;
      if (x) visit(i - 1);
      if (x < SW - 1) visit(i + 1);
      if (i >= SW) visit(i - SW);
      if (i < SW * (SH - 1)) visit(i + SW);
    }
    const outer = grow(out, R, SW, SH);
    let filled = 0;
    for (let i = 0; i < outer.length; i++) if (!outer[i]) filled++;
    return [outer, filled];
  };
  let [outer, filled] = outside(u(22));
  // Недомальований контур: тіло лишилося прозорим — закриваємо й ширші щілини
  if (bottom > 0 && filled < (right - left) * (bottom - top) * 0.2) {
    const [wide, more] = outside(u(75));
    if (more > filled * 1.6) outer = wide;
  }
  const halo = grow(mask, u(10), SW, SH);
  const back = document.createElement("canvas");
  back.width = SW;
  back.height = SH;
  const bc = back.getContext("2d")!;
  const img = bc.createImageData(SW, SH);
  for (let i = 0; i < mask.length; i++) {
    if (outer[i] && !halo[i]) continue;
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = 252;
    img.data[i * 4 + 2] = 244;
    img.data[i * 4 + 3] = 255;
  }
  bc.putImageData(img, 0, 0);
  return { s: S, pad: PAD, w: SW, h: SH, ink, back, top: unit(top), bottom: unit(bottom), left: unit(left), right: unit(right) };
}

const sprites = new Map<string, Sprite>();
export function sprite(url: string, d: TelDrawing, part: number, S = FINE): Sprite {
  const key = `${S}${url}`;
  let s = sprites.get(key);
  if (!s) {
    if (sprites.size > 60) sprites.clear();
    sprites.set(key, (s = makeSprite(d, part, S)));
  }
  return s;
}

export const MOVES = ["sway", "walk", "jump", "wave", "twist", "bang"] as const;
export type Move = (typeof MOVES)[number];

export interface PartShift {
  dx: number;
  dy: number;
  rot: number;
}

export interface Pose {
  /** Секунди з початку руху */
  t: number;
  move: Move | null;
  /** 0…1: сила рухів */
  gain: number;
  /** Скільки тримають шви, 0…1 */
  hold: [number, number];
  shift: (PartShift | null)[];
}

/** Де стоїть потвора: масштаб, середина й підлога в пікселях полотна */
export function stand(body: Sprite[], w: number, h: number, room = 0.8) {
  const headTop = body[0].top;
  const foot = golemTop(2) + body[2].bottom;
  const tall = Math.max(900, foot - headTop);
  const k = Math.min((h * room) / tall, (w * 0.96) / 1000);
  return { k, x: w / 2, floor: h * 0.93, foot };
}

export function drawBeast(ctx: CanvasRenderingContext2D, body: Sprite[], at: { k: number; x: number; floor: number; foot: number }, pose: Pose, slice = 26) {
  const { t, move, gain: g } = pose;
  const { k, foot } = at;
  const beat = t * Math.PI * 2;
  let lift = 0;
  let squash = 1;
  let turn = 1;
  if (move === "jump") {
    const s = Math.sin(beat * 0.9);
    lift = Math.max(0, s) * 190 * g;
    squash = 1 + (s > 0 ? 0.05 : 0.13 * s) * g;
  } else if (move === "walk") lift = Math.abs(Math.sin(beat * 0.9)) * 34 * g;
  else if (move === "twist") turn = 1 - g + g * Math.cos(beat * 0.55);
  else if (move) squash = 1 + Math.sin(beat * 1.8) * 0.018 * g;
  if (Math.abs(turn) < 0.12) turn = turn < 0 ? -0.12 : 0.12;

  const hip = golemTop(2) + 60;
  const mid = body[2].right > body[2].left ? (body[2].left + body[2].right) / 2 : 500;
  /** Зсув смужки на висоті y (одиниці тіла) */
  const bend = (y: number) => {
    const up = Math.max(0, (foot - y) / GOLEM_H);
    let dx = 0;
    if (move === "sway") dx = Math.sin(beat * 0.45) * 210 * up * up + Math.sin(beat * 0.9 - up * 3) * 36 * up;
    else if (move === "walk") dx = Math.sin(beat * 0.9) * 46 * up;
    else if (move === "wave") dx = Math.sin(beat * 0.9 + up * 9) * 78 * Math.min(1, up * 3);
    else if (move === "bang") dx = Math.sin(beat * 0.45) * 40 * up + (y < TEL_H ? Math.sin(beat * 1.8) * 130 * ((TEL_H - y) / TEL_H) : 0);
    return dx * g;
  };
  /** Поганий шов хилитається й показує щілину */
  const loose = (part: number) => {
    let [dx, dy] = [0, 0];
    const slack = [1 - pose.hold[0], 1 - pose.hold[1]];
    if (part < 1) (dx += Math.sin(t * 8.3) * 26 * slack[0]), (dy -= (12 + Math.abs(Math.sin(t * 6.1)) * 30) * slack[0]);
    if (part < 2) (dx += Math.sin(t * 6.7 + 1) * 20 * slack[1]), (dy -= (8 + Math.abs(Math.sin(t * 5.3)) * 22) * slack[1]);
    return [dx, dy];
  };

  ctx.save();
  ctx.translate(at.x, at.floor - lift * k);
  ctx.scale(k * turn, k * squash);
  ctx.translate(-500, -foot);
  for (const layer of ["back", "ink"] as const)
    // Знизу вгору: голова лягає поверх тулуба, тулуб — поверх ніг
    for (let part = 2; part >= 0; part--) {
      const { [layer]: img, s: S, pad: PAD, w: SW, h: SH } = body[part];
      const y0 = golemTop(part);
      const sh = pose.shift[part];
      const [lx, ly] = move ? loose(part) : [0, 0];
      ctx.save();
      if (sh) {
        const cy = y0 + (body[part].top + body[part].bottom) / 2;
        ctx.translate(500 + sh.dx, cy + sh.dy);
        ctx.rotate(sh.rot);
        ctx.translate(-500, -cy);
      }
      const step = move ? Math.max(1, Math.round(slice * S)) : SH;
      for (let sy = 0; sy < SH; sy += step) {
        const n = Math.min(step, SH - sy);
        const y = y0 + (sy - PAD) / S;
        const dx = bend(y) + lx;
        const over = sy + n < SH && move ? 1 : 0;
        const put = (sx: number, sw: number, ox: number, oy: number) =>
          ctx.drawImage(img, sx, sy, sw, n + over, (sx - PAD) / S + dx + ox, y + ly + oy, sw / S, (n + over) / S);
        if (part === 2 && y > hip && (move === "walk" || move === "jump" || move === "bang")) {
          // Ноги — ліва й права половини окремо
          const cut = Math.round(mid * S + PAD);
          const reach = (y - hip) / Math.max(200, foot - hip);
          const a = Math.sin(beat * 0.9) * g * reach;
          const swing = move === "jump" ? 70 * Math.max(0, a) : 105 * a;
          put(0, cut, -swing, move === "walk" ? -Math.max(0, a) * 60 : 0);
          put(cut, SW - cut, move === "jump" ? swing : swing, move === "walk" ? Math.min(0, a) * 60 : 0);
        } else put(0, SW, 0, 0);
      }
      ctx.restore();
    }
  ctx.restore();
}
