import { PL_COLORS, PL_COLS, PL_ROWS, plCol, plRow, type PlCall, type PlSide, type PlTable } from "@vechirka/shared";

export const INK = "#1b1620";
const CREAM = "#fffaf0";
type Ctx = CanvasRenderingContext2D;

/** Де на полотні лежить поле. side — Ложки ліворуч (ТВ) чи знизу (телефон) */
export interface Layout {
  land: boolean;
  ox: number;
  oy: number;
  cw: number;
  ch: number;
}

export const spot = (l: Layout, cell: number) =>
  l.land ? { x: l.ox + (PL_ROWS - 0.5 - plRow(cell)) * l.cw, y: l.oy + (plCol(cell) + 0.5) * l.ch } : { x: l.ox + (plCol(cell) + 0.5) * l.cw, y: l.oy + (plRow(cell) + 0.5) * l.ch };

const mix = (a: string, b: string, k: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(",")})`;
};
const disc = (c: Ctx, x: number, y: number, r: number, fill?: string, stroke?: number) => {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = stroke;
    c.strokeStyle = INK;
    c.stroke();
  }
};

// ---------- Тарілки ----------

export type PlateState = "full" | "empty" | "lid";

/** Тарілка згори: борщ зі сметаною, мед у стільнику, горошок, чорничне варення */
export function drawPlate(c: Ctx, x: number, y: number, r: number, color: number, state: PlateState = "full") {
  const { hex, dark } = PL_COLORS[color];
  const o = Math.max(1.5, r * 0.09);
  c.save();
  c.translate(x, y);
  c.lineCap = "round";
  c.lineJoin = "round";
  disc(c, r * 0.05, r * 0.11, r, "rgba(27,22,32,.22)");
  if (state === "lid") {
    disc(c, 0, 0, r, "#aab4c2", o);
    disc(c, 0, 0, r * 0.74, "#c6cfda");
    c.strokeStyle = "#eef3f8";
    c.lineWidth = r * 0.12;
    c.beginPath();
    c.arc(0, 0, r * 0.62, Math.PI * 1.05, Math.PI * 1.45);
    c.stroke();
    disc(c, 0, 0, r * 0.2, "#7c8797", o);
    c.restore();
    return;
  }
  disc(c, 0, 0, r, state === "empty" ? "#e8dfce" : CREAM, o);
  if (state === "empty") {
    disc(c, 0, 0, r * 0.74, "#ddd2be");
    c.strokeStyle = hex;
    c.globalAlpha = 0.35;
    c.lineWidth = r * 0.13;
    c.beginPath();
    c.arc(0, 0, r * 0.45, 0.5, 2.1);
    c.stroke();
    c.beginPath();
    c.arc(r * 0.1, 0, r * 0.4, 3.7, 4.5);
    c.stroke();
    c.restore();
    return;
  }
  disc(c, 0, 0, r * 0.8, dark);
  disc(c, 0, r * 0.03, r * 0.74, hex);
  if (color === 0) {
    c.strokeStyle = "#fff4ea";
    c.lineWidth = r * 0.17;
    c.beginPath();
    c.arc(-r * 0.04, 0, r * 0.3, 0.6, 4.6);
    c.arc(r * 0.02, r * 0.02, r * 0.13, 4.6, 7.6);
    c.stroke();
    c.strokeStyle = "#5c9c3c";
    c.lineWidth = r * 0.08;
    for (const [a, b] of [[0.42, -0.42], [-0.5, 0.36], [0.44, 0.4]]) {
      c.beginPath();
      c.moveTo(a * r - r * 0.09, b * r);
      c.lineTo(a * r + r * 0.09, b * r - r * 0.09);
      c.stroke();
    }
  } else if (color === 1) {
    c.strokeStyle = "#d98e0a";
    c.lineWidth = r * 0.075;
    const h = r * 0.25;
    for (const [q, w] of [[0, 0], [1, 0], [-1, 0], [0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1]]) {
      c.beginPath();
      for (let i = 0; i <= 6; i++) c.lineTo(q * h * 1.73 + Math.sin((i * Math.PI) / 3) * h, w * h * 1.5 + Math.cos((i * Math.PI) / 3) * h);
      c.stroke();
    }
  } else if (color === 2) {
    for (const [a, b] of [[0, 0], [0.36, 0.06], [-0.35, -0.08], [0.15, 0.35], [-0.2, 0.33], [0.2, -0.33], [-0.16, -0.37], [0.48, -0.25], [-0.5, 0.22]]) {
      disc(c, a * r, b * r, r * 0.175, "#8ed25a", r * 0.055);
      disc(c, a * r - r * 0.05, b * r - r * 0.06, r * 0.045, "#e6ffcf");
    }
  } else {
    for (const [a, b] of [[-0.26, -0.24], [0.27, -0.2], [0, 0.12], [-0.36, 0.26], [0.36, 0.3]]) {
      disc(c, a * r, b * r, r * 0.19, "#22307f", r * 0.05);
      disc(c, a * r, b * r, r * 0.075, "#7f93ee");
    }
  }
  c.strokeStyle = "rgba(255,255,255,.65)";
  c.lineWidth = r * 0.07;
  c.beginPath();
  c.arc(0, 0, r * 0.66, Math.PI * 1.12, Math.PI * 1.4);
  c.stroke();
  c.restore();
}

// ---------- Пальці ----------

interface Tip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  finger: number;
  cell: number;
  /** Скільки секунд палець на цій тарілці */
  age: number;
}
interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  color: string;
}

export interface Scene {
  table: PlTable;
  board: number[];
  call: PlCall | null;
  /** Колір рукава й пальців кожного боку */
  skin: [string, string];
  /** Чиї пальці малювати: на телефоні — лише бота */
  hands: [boolean, boolean];
}

const KNUCKLE = [-1.06, -0.56, 0, 0.55, 1.04];
const STUB = [0.34, 0.62, 0.72, 0.62, 0.42];
const THICK = [0.4, 0.36, 0.37, 0.34, 0.29];

/**
 * Стіл згори: тарілки й гумові пальці двох гравців. Пальці на пружинах тягнуться через усе поле,
 * новіший лягає поверх старішого — так вони й сплітаються.
 */
export class Painter {
  private tips = new Map<string, Tip>();
  private drops: Drop[] = [];
  private plates: HTMLCanvasElement | null = null;
  private key = "";
  private z = 0;
  private clock = 0;
  private out = -1;
  private last: Scene | null = null;

  constructor(
    private c: Ctx,
    private calm: boolean,
  ) {}

  private frameOf(l: Layout, side: PlSide) {
    const s = Math.min(l.cw, l.ch);
    // d — від краю до столу, p — уздовж краю (від великого пальця до мізинця)
    const d = l.land ? { x: side === 0 ? 1 : -1, y: 0 } : { x: 0, y: side === 0 ? -1 : 1 };
    const p = l.land ? { x: 0, y: side === 0 ? 1 : -1 } : { x: side === 0 ? 1 : -1, y: 0 };
    const home = l.land
      ? { x: side === 0 ? l.ox - l.cw * 0.72 : l.ox + (PL_ROWS + 0.72) * l.cw, y: l.oy + (PL_COLS / 2) * l.ch }
      : { x: l.ox + (PL_COLS / 2) * l.cw, y: side === 0 ? l.oy + (PL_ROWS + 0.62) * l.ch : l.oy - l.ch * 0.62 };
    return { s, d, p, home };
  }

  private burst(x: number, y: number, s: number, color: string, n: number) {
    if (this.calm) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = s * (1.2 + Math.random() * 3.4);
      this.drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: s * (0.05 + Math.random() * 0.09), life: 0.55 + Math.random() * 0.35, color });
    }
  }

  draw(sc: Scene, l: Layout, W: number, H: number, dt: number, ratio: number) {
    const { c } = this;
    const { table: t, call } = sc;
    this.clock += dt;
    this.last = sc;
    c.clearRect(0, 0, W, H);
    const lids = call?.twist === "dark" && (t.need[0] || t.need[1]);
    const r = Math.min(l.cw, l.ch) * 0.44;

    // Тарілки міняються рідко — тримаємо їх готовою картинкою
    const key = `${W}|${H}|${l.cw}|${l.oy}|${lids}|${t.eaten.join()}|${sc.board.join("")}`;
    if (key !== this.key) {
      this.key = key;
      const p = (this.plates ??= document.createElement("canvas"));
      p.width = Math.round(W * ratio);
      p.height = Math.round(H * ratio);
      const pc = p.getContext("2d")!;
      pc.setTransform(ratio, 0, 0, ratio, 0, 0);
      sc.board.forEach((color, cell) => {
        const at = spot(l, cell);
        drawPlate(pc, at.x, at.y, r, color, t.eaten.includes(cell) ? "empty" : lids ? "lid" : "full");
      });
    }
    c.drawImage(this.plates!, 0, 0, W, H);

    // Куди можна: тарілки замовленого кольору кличуть
    if (!lids && !t.out && call) {
      const busy = new Set(t.spots.flat().map((s) => s.cell));
      const wanted = ([0, 1] as const).flatMap((s) => (t.need[s] && call.asks[s] ? [call.asks[s]!.color] : []));
      // Решта тарілок блідне, щоб потрібні було видно краєм ока
      if (wanted.length)
        sc.board.forEach((color, cell) => {
          if (wanted.includes(color) || busy.has(cell) || t.eaten.includes(cell)) return;
          const at = spot(l, cell);
          disc(c, at.x, at.y, r * 1.02, "rgba(255,250,240,.5)");
        });
      const beat = this.calm ? 0.5 : (Math.sin(this.clock * 7) + 1) / 2;
      for (const s of [0, 1] as const) {
        const ask = t.need[s] ? call.asks[s] : null;
        if (!ask) continue;
        sc.board.forEach((color, cell) => {
          if (color !== ask.color || busy.has(cell) || t.eaten.includes(cell)) return;
          const at = spot(l, cell);
          c.beginPath();
          c.arc(at.x, at.y, r * (1.05 + beat * 0.12), 0, Math.PI * 2);
          c.lineWidth = r * 0.13;
          c.strokeStyle = "#fff";
          c.stroke();
          c.lineWidth = r * 0.05;
          c.strokeStyle = INK;
          c.beginPath();
          c.arc(at.x, at.y, r * (1.13 + beat * 0.12), 0, Math.PI * 2);
          c.stroke();
        });
      }
    }

    const outNow = t.out ? t.out.n * 10 + (t.out.side ?? 2) : -1;
    if (outNow !== this.out) {
      this.out = outNow;
      if (t.out && t.out.side !== null) {
        const last = t.spots[t.out.side].at(-1);
        if (last) {
          const at = spot(l, last.cell);
          this.burst(at.x, at.y, Math.min(l.cw, l.ch), PL_COLORS[sc.board[last.cell]].hex, 26);
        }
      }
    }

    const live: { tip: Tip; side: PlSide; lost: boolean; busy: boolean }[] = [];
    for (const side of [0, 1] as const) {
      if (!sc.hands[side]) continue;
      const f = this.frameOf(l, side);
      this.hand(f, sc.skin[side], t.spots[side].map((x) => x.finger));
      t.spots[side].forEach((q, slot) => {
        const id = `${side}${slot}`;
        const goal = spot(l, q.cell);
        let tip = this.tips.get(id);
        if (!tip) this.tips.set(id, (tip = { x: f.home.x, y: f.home.y, vx: 0, vy: 0, z: ++this.z, finger: q.finger, cell: -1, age: 0 }));
        if (tip.cell !== q.cell) {
          tip.cell = q.cell;
          tip.z = ++this.z;
          tip.age = 0;
        }
        tip.finger = q.finger;
        const before = tip.age;
        tip.age += dt;
        if (before < 0.2 && tip.age >= 0.2) this.burst(goal.x, goal.y, f.s, PL_COLORS[sc.board[q.cell]].hex, 9);
        const loser = t.out && (t.out.side === side || (t.out.side === null && t.out.why !== "full"));
        const busy = t.need[side] && call?.asks[side]?.slot === slot;
        if (loser) {
          goal.x = f.home.x + f.d.x * f.s * 0.5;
          goal.y = f.home.y + f.d.y * f.s * 0.5;
        } else if (q.lost) {
          goal.x += Math.sin(this.clock * 31) * f.s * 0.13 - f.d.x * f.s * 0.35;
          goal.y += Math.cos(this.clock * 27) * f.s * 0.13 - f.d.y * f.s * 0.35;
        } else if (busy && !this.calm) {
          goal.x += Math.sin(this.clock * 9 + slot) * f.s * 0.09 - f.d.x * f.s * 0.12;
          goal.y += Math.cos(this.clock * 8) * f.s * 0.09 - f.d.y * f.s * 0.12;
        } else if (t.out && !this.calm) {
          goal.x += Math.sin(this.clock * 10 + slot) * f.s * 0.12;
          goal.y -= Math.abs(Math.sin(this.clock * 7 + slot)) * f.s * 0.16;
        }
        const step = Math.min(dt, 0.04) / 2;
        for (let i = 0; i < 2; i++) {
          tip.vx = (tip.vx + (goal.x - tip.x) * 210 * step) * Math.exp(-17 * step);
          tip.vy = (tip.vy + (goal.y - tip.y) * 210 * step) * Math.exp(-17 * step);
          tip.x += tip.vx * step;
          tip.y += tip.vy * step;
        }
        live.push({ tip, side, lost: !!q.lost || !!loser, busy: !!busy });
      });
      // Нова гра за цим столом: зайві пальці ховаємо
      for (const slot of [0, 1]) if (!t.spots[side][slot]) this.tips.delete(`${side}${slot}`);
    }
    live.sort((a, b) => a.tip.z - b.tip.z);
    for (const x of live) this.finger(l, x.side, x.tip, sc.skin[x.side], x.lost, x.busy);

    for (const d of this.drops) {
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 0.94;
      d.vy = d.vy * 0.94 + r * 9 * dt;
      if (d.life > 0) disc(c, d.x, d.y, d.r * Math.min(1, d.life * 3), d.color, Math.max(1, d.r * 0.35));
    }
    this.drops = this.drops.filter((d) => d.life > 0);
  }

  /** Рукав у смужку, кулак і підігнуті пальці, що поки без роботи */
  private hand(f: ReturnType<Painter["frameOf"]>, skin: string, used: number[]) {
    const { c } = this;
    const { s, d, p, home } = f;
    const at = (along: number, side: number) => ({ x: home.x + d.x * along * s + p.x * side * s, y: home.y + d.y * along * s + p.y * side * s });
    const quad = (a: number, b: number, w1: number, w2: number, fill: string) => {
      const q = [at(a, -w1), at(b, -w2), at(b, w2), at(a, w1)];
      c.beginPath();
      q.forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)));
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    };
    c.lineJoin = c.lineCap = "round";
    for (let i = 0; i < 5; i++) quad(-2.4 + i * 0.4, -2.4 + (i + 1) * 0.4 + 0.02, 0.95, 0.95, i % 2 ? CREAM : mix(skin, INK, 0.25));
    c.strokeStyle = INK;
    c.lineWidth = s * 0.07;
    for (const w of [-0.95, 0.95]) {
      const [a, b] = [at(-2.4, w), at(-0.4, w)];
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.stroke();
    }
    const out = s * 0.14;
    // Підігнуті пальці
    for (let i = 0; i < 5; i++) {
      if (used.includes(i)) continue;
      const a = at(0.1, KNUCKLE[i] * 0.86);
      const b = at(STUB[i], KNUCKLE[i] * (i === 0 ? 1.12 : 0.92));
      for (const [w, col] of [[THICK[i] * s + out, INK], [THICK[i] * s, mix(skin, "#ffffff", 0.18)]] as const) {
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.lineWidth = w;
        c.strokeStyle = col;
        c.stroke();
      }
    }
    const pal = (w: number, col: string) => {
      const [a, b] = [at(-0.12, -0.5), at(-0.12, 0.5)];
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineWidth = w;
      c.strokeStyle = col;
      c.stroke();
    };
    pal(s * 0.98 + out, INK);
    pal(s * 0.98, mix(skin, "#ffffff", 0.18));
  }

  private finger(l: Layout, side: PlSide, tip: Tip, skin: string, lost: boolean, busy: boolean) {
    const { c } = this;
    const { s, d, p, home } = this.frameOf(l, side);
    const base = { x: home.x + p.x * KNUCKLE[tip.finger] * 0.8 * s + d.x * s * 0.05, y: home.y + p.y * KNUCKLE[tip.finger] * 0.8 * s + d.y * s * 0.05 };
    const len = Math.hypot(tip.x - base.x, tip.y - base.y);
    const sway = this.calm ? 0 : Math.sin(this.clock * 1.7 + tip.z) * s * 0.06;
    const bend = (tip.z % 2 ? 1 : -1) * Math.min(len * 0.12, s * 0.5) + sway;
    const pull = Math.min(len * 0.45, s * 2.2);
    const c1 = { x: base.x + d.x * pull + p.x * bend, y: base.y + d.y * pull + p.y * bend };
    // Кінчик входить у тарілку згори, а не вздовж столу
    const c2 = { x: tip.x - d.x * pull * 0.55 - p.x * bend * 0.8, y: tip.y - d.y * pull * 0.55 - p.y * bend * 0.8 };
    const w = THICK[tip.finger] * s;
    const line = (width: number, color: string, dx = 0, dy = 0) => {
      c.beginPath();
      c.moveTo(base.x + dx, base.y + dy);
      c.bezierCurveTo(c1.x + dx, c1.y + dy, c2.x + dx, c2.y + dy, tip.x + dx, tip.y + dy);
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    };
    c.lineCap = "round";
    line(w * 1.05, "rgba(27,22,32,.2)", s * 0.05, s * 0.12);
    line(w + s * 0.13, INK);
    line(w, skin);
    line(w * 0.22, "rgba(255,255,255,.38)", -s * 0.02, -w * 0.22);
    const at = (k: number) => {
      const q = 1 - k;
      const f = (a: number, b: number, g: number, h: number) => q * q * q * a + 3 * q * q * k * b + 3 * q * k * k * g + k * k * k * h;
      return { x: f(base.x, c1.x, c2.x, tip.x), y: f(base.y, c1.y, c2.y, tip.y) };
    };
    // Складки на суглобах
    c.strokeStyle = mix(skin, INK, 0.55);
    c.lineWidth = s * 0.035;
    for (const k of [0.36, 0.4, 0.66, 0.7]) {
      const [a, b] = [at(k - 0.01), at(k + 0.01)];
      const n = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const [nx, ny] = [-(b.y - a.y) / n, (b.x - a.x) / n];
      c.beginPath();
      c.moveTo(a.x + nx * w * 0.32, a.y + ny * w * 0.32);
      c.lineTo(a.x - nx * w * 0.32, a.y - ny * w * 0.32);
      c.stroke();
    }
    this.face(tip, s, skin, lost, busy);
  }

  /** Кінчик пальця — ще й обличчя: спокійне, напружене або перелякане */
  private face(tip: Tip, s: number, skin: string, lost: boolean, busy: boolean) {
    const { c } = this;
    const r = s * (0.27 + THICK[tip.finger] * 0.17);
    disc(c, tip.x, tip.y, r, skin, s * 0.075);
    const strain = tip.age > 9;
    const e = r * (lost ? 0.34 : 0.26);
    for (const k of [-1, 1]) {
      disc(c, tip.x + k * r * 0.36, tip.y - r * 0.18, e, "#fff", s * 0.025);
      const look = busy ? Math.sin(this.clock * 6) * e * 0.4 : 0;
      disc(c, tip.x + k * r * 0.36 + look, tip.y - r * 0.14, e * (lost ? 0.3 : 0.52), INK);
    }
    c.strokeStyle = INK;
    c.lineWidth = s * 0.045;
    c.beginPath();
    if (lost) c.ellipse(tip.x, tip.y + r * 0.45, r * 0.2, r * 0.27, 0, 0, Math.PI * 2);
    else if (strain) {
      for (let i = 0; i <= 4; i++) c.lineTo(tip.x + (i - 2) * r * 0.2, tip.y + r * 0.45 + (i % 2 ? -1 : 1) * r * 0.09);
    } else c.arc(tip.x, tip.y + r * 0.22, r * 0.34, 0.35, Math.PI - 0.35);
    c.stroke();
    if (lost || (strain && !this.calm)) {
      const k = (this.clock * 1.4) % 1;
      c.globalAlpha = 1 - k;
      disc(c, tip.x + r * 1.05, tip.y - r * (0.5 - k * 0.9), r * 0.17, "#8fdcff", s * 0.025);
      c.globalAlpha = 1;
    }
  }
}

/** Розкладка телевізійного столу: руки ліворуч і праворуч від поля */
export function tvLayout(W: number, H: number): Layout {
  const s = Math.min(W / (PL_ROWS + 3.1), H / (PL_COLS + 0.36));
  return { land: true, cw: s, ch: s, ox: (W - s * PL_ROWS) / 2, oy: (H - s * PL_COLS) / 2 };
}
