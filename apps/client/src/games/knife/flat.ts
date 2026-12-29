import { KNIFE, KNIFE_FLAG as F, KNIFE_FOODS, KNIFE_ITEMS, knifeUnpack, type KnifeFace, type KnifeFrame, type V3 } from "@vechirka/shared";
import { anchor, softBody } from "./body";
import type { StageEvent, StageSetup, StageView } from "./stage";

const WAVE = ["#7fe9ff", "#7fe9ff", "#ffd23f", "#ff5a4a"];
/** Запасний вигляд на звичайному полотні: для комп'ютерів, де браузер не дає WebGL. Та сама перспектива й ті самі зрізи, лише без світла */
export class FlatStage {
  labels: (HTMLElement | null)[] = [];
  bars: (HTMLElement | null)[] = [];
  dots: (HTMLElement | null)[] = [];
  nerves: HTMLElement | null = null;
  onEvent: (e: StageEvent) => void = () => {};
  private g: CanvasRenderingContext2D;
  private s: StageSetup | null = null;
  private f: KnifeFrame | null = null;
  private foods: number[] = [];
  private bodies: { faces: KnifeFace[]; x: number; y: number; top: number }[] = [];
  private size = { w: 1280, h: 640, top: 0, bottom: 0 };
  private cam = -7;

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext("2d")!;
  }
  dispose() {}
  setView(_: StageView) {}
  setFoods(f: number[]) {
    this.foods = f;
  }
  setup(s: StageSetup) {
    if (this.s?.key === s.key) return;
    this.s = s;
    this.f = null;
    this.bodies = s.foods.map(() => ({ faces: softBody([]), ...anchor([]) }));
  }
  resize(w: number, h: number, top = 0, bottom = 0) {
    if (!w || h <= top + bottom) return;
    this.size = { w, h, top, bottom };
    this.canvas.width = w;
    this.canvas.height = h;
  }
  push(f: KnifeFrame) {
    if (!f.k || f.k.length !== this.bodies.length || (this.s && String(f.r) !== this.s.key)) return;
    this.f = f;
    if (f.b) this.bodies = f.b.map((c) => ({ faces: softBody(knifeUnpack(c)), ...anchor(knifeUnpack(c)) }));
    for (const [t, x, y, z, v, who] of f.e) this.onEvent([t, x / 100, y / 100, z / 100, v, who]);
  }
  project(x: number, y: number, z: number) {
    const { w, h, top, bottom } = this.size;
    const room = h - top - bottom;
    const d = Math.max(0.6, z - this.cam);
    const k = (room * 1.15) / d;
    return { x: w / 2 + x * k, y: top + room * 0.3 + (4.4 - y) * k };
  }
  headAt() {
    const x = (this.f?.h[3] ?? 0) / 100;
    return { ...this.project(x + 2.2, 7, KNIFE.len + 4), ko: this.f?.h[0] === 0 };
  }
  private poly(p: V3[], fill: string, line = "") {
    const g = this.g;
    g.beginPath();
    p.forEach((q, i) => {
      const { x, y } = this.project(...q);
      g[i ? "lineTo" : "moveTo"](x, y);
    });
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.stroke();
    }
  }
  render(_now: number) {
    const { g, f, s, size } = this;
    g.fillStyle = "#12242d";
    g.fillRect(0, 0, size.w, size.h);
    if (!f || !s) return;
    const alive = f.k.filter((k) => !(k[3] & F.fly));
    const zs = (alive.length ? alive : f.k).map((k) => k[2] / 100);
    this.cam += (Math.max(Math.min(...zs), Math.max(...zs) - 7) - 8.6 - this.cam) * 0.15;
    const near = this.cam + 1;
    const W = KNIFE.w / 2 + 0.3;
    const end = KNIFE.len + KNIFE.end;
    const cx = f.h[3] / 100;
    // Шеф
    const face = this.project(cx, 6, end + 3);
    const r = Math.max(26, Math.abs(this.project(cx + 1.9, 6, end + 3).x - face.x));
    const ball = (x: number, y: number, q: number, c: string) => ((g.fillStyle = c), g.beginPath(), g.arc(x, y, q, 0, 7), g.fill());
    const ko = f.h[0] <= 0;
    // Тулуб, фартух і ніж у руці — у частках голови, щоб не губилися здалеку
    const body = (pts: [number, number][], fill: string) => {
      g.beginPath();
      pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](face.x + x * r, face.y + y * r));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = "#1b1420";
      g.lineWidth = 2;
      g.stroke();
    };
    body([[-1.1, 0.8], [1.1, 0.8], [2, 1.7], [2.2, 9], [-2.2, 9], [-2, 1.7]], "#1f5fa8");
    body([[-0.7, 1.6], [0.7, 1.6], [1, 9], [-1, 9]], "#efe3c8");
    if (!ko) {
      body([[2.1, 1.2], [2.5, 1.2], [2.5, 2.2], [2.1, 2.2]], "#3a2416");
      body([[1.9, -1.1], [2.9, -0.7], [2.9, 1.2], [1.9, 1.2]], "#dfe6ec");
    }
    ball(face.x, face.y, r, f.h[1] > 55 ? "#e06a4a" : "#e9a878");
    for (const q of [-1, 1]) {
      const [ex, ey] = [face.x + q * r * 0.35, face.y - r * 0.08];
      if (ko) {
        g.strokeStyle = "#1b1420";
        g.lineWidth = r * 0.1;
        g.beginPath();
        for (const d of [-1, 1]) {
          g.moveTo(ex - r * 0.16, ey - d * r * 0.16);
          g.lineTo(ex + r * 0.16, ey + d * r * 0.16);
        }
        g.stroke();
        continue;
      }
      ball(ex, ey, r * 0.2, "#fff");
      ball(ex, ey + r * 0.03, r * 0.09, "#1b1420");
      g.strokeStyle = "#8a3a18";
      g.lineWidth = r * 0.16;
      g.beginPath();
      g.moveTo(face.x + q * r * 0.65, face.y - r * 0.55);
      g.lineTo(face.x + q * r * 0.12, face.y - r * 0.32);
      g.stroke();
    }
    ball(face.x, face.y + r * 0.2, r * 0.22, "#d9573a");
    g.fillStyle = "#b3261e";
    g.fillRect(face.x - r, face.y - r * 0.85, r * 2, r * 0.26);

    // Стіл поверх шефа: тулуб ховається за дальнім краєм
    this.poly([[-W, 0, near], [W, 0, near], [W, 0, end], [-W, 0, end]], "#c98e52", "#5a2f14");
    for (let z = Math.ceil(near / 4) * 4; z < end; z += 4) this.poly([[-W, 0, z], [W, 0, z], [W, 0, z + 0.1], [-W, 0, z + 0.1]], "#8f562a");
    // Ділянки: конвеєр зі стрілками, плита, щілина
    const strip = (x0: number, x1: number, z0: number, z1: number, c: string) => z1 > near && this.poly([[x0, 0, Math.max(near, z0)], [x1, 0, Math.max(near, z0)], [x1, 0, z1], [x0, 0, z1]], c);
    for (const [kind, a, b, dir] of s.zones) {
      const [z0, z1] = [a / 100, b / 100];
      strip(-W, W, z0, z1, ["#2c3a44", "#5a2416", "#0b161c"][kind]);
      if (kind === 2) strip(-W, W, z0 - 0.5, z0 - 0.15, "#c8322b");
      if (kind === 1) for (let z = z0 + 0.4; z < z1; z += 0.9) strip(-W + 0.4, W - 0.4, z, z + 0.4, "#ff8a2e");
      if (kind === 0)
        for (let x = -3; x <= 3; x += 1.5)
          for (let z = z0 + 0.6; z < z1 - 1; z += 2)
            if (z > near) this.poly([[x - dir * 0.3, 0, z], [x + dir * 0.4, 0, z + 0.5], [x - dir * 0.3, 0, z + 1]], "#ffd23f");
    }
    if (Math.max(...zs) > KNIFE.len - KNIFE.ring && !ko) strip(cx - 2.05, cx + 2.05, KNIFE.len - 3.3, KNIFE.len, "#ffd23f90");
    const oval = (x: number, z: number, q: number, c: string, line = "") => this.poly(Array.from({ length: 18 }, (_, i) => [x + Math.cos(i / 2.865) * q, 0, z + Math.sin(i / 2.865) * q] as V3), c, line);
    if (f.p.length) oval(f.p[0] / 100, f.p[1] / 100, KNIFE.palm.r, f.p[2] > 100 ? "#e9a878" : "#1b0a08a0", f.p[2] > 100 ? "#1b1420" : "#ff3b2a");
    const draw: { z: number; go: () => void }[] = [];
    const C: Record<string, string> = { bottle: "#5a1f14", bowl: "#2b5d8a", cucumber: "#3f7d2c", soy: "#2a0f08", wasabi: "#8fd14a", rice: "#fffdf4", lid: "#dfe6ec" };
    s.items.forEach(([k, x, z], i) => {
      const [X, Z] = [x / 100, z / 100];
      if (f.i[i] === "1" || Z < near || Z > near + 45) return;
      const kind = KNIFE_ITEMS[k];
      const [w, h] = { bottle: [0.42, 2.2], bowl: [0.72, 0.6], cucumber: [1.35, 0.55], soy: [1.05, 0], wasabi: [0.5, 0.6], rice: [0.5, 0.9], lid: [0.5, 0.6] }[kind];
      draw.push({ z: Z, go: () => (h ? this.poly([[X - w, 0, Z], [X + w, 0, Z], [X + w * 0.8, h, Z], [X - w * 0.8, h, Z]], C[kind], "#1b1420") : this.poly([[X - w, 0, Z - 0.7], [X + w, 0, Z - 0.7], [X + w, 0, Z + 0.7], [X - w, 0, Z + 0.7]], C[kind])) });
    });
    for (const [, who, x, z] of f.c) {
      const [X, Z] = [x / 100, z / 100];
      const food = KNIFE_FOODS[this.foods[who] ?? 0];
      if (Z > near) oval(X, Z, 0.7, food.inside + "80", food.inside), draw.push({ z: Z, go: () => this.poly([[X - 0.35, 0.1, Z], [X + 0.35, 0.1, Z], [X + 0.2, 0.65, Z], [X - 0.35, 0.5, Z]], food.color, "#1b1420") });
    }
    f.o.forEach(([x, z]) => {
      const [X, Z] = [x / 100, z / 100];
      if (Z > near) draw.push({ z: Z, go: () => this.poly([[X - 0.95, 0, Z], [X + 0.95, 0, Z], [X + 0.95, 1.6, Z], [X - 0.95, 1.6, Z]], "#fbf6e6", "#1b1420") });
    });
    f.k.forEach(([x, y, z, flags], i) => {
      const b = this.bodies[i];
      const food = KNIFE_FOODS[this.foods[i] ?? 0];
      const [X, Y, Z] = [x / 100, y / 100, z / 100];
      draw.push({
        z: Z,
        go: () => {
          if (flags & F.fly) {
            const p = this.project(X, Y, Z);
            return void ball(p.x, p.y, 14, food.color);
          }
          const at = (q: V3): V3 => [q[0] + X - b.x, q[1] + Y - b.y, q[2] + Z];
          for (const face of [...b.faces].sort((m, n) => n.pts.reduce((t, q) => t + q[2], 0) / n.pts.length - m.pts.reduce((t, q) => t + q[2], 0) / m.pts.length)) this.poly(face.pts.map(at), face.side === -1 ? food.inside : food.color, "#1b1420");
          // Очі лише там, де від обличчя щось лишилось
          const front = b.faces.find((q) => q.side === 5);
          for (const q of [-0.18, 0.18]) {
            if (!front || !within(front.pts, q, 0.12)) continue;
            const p = this.project(X - b.x + q, Y - b.y + 0.12, Z - 0.5);
            const e = Math.abs(this.project(1, 0, Z - 0.5).x - this.project(0, 0, Z - 0.5).x);
            ball(p.x, p.y, e * 0.13, "#1b1420");
            ball(p.x, p.y, e * 0.1, "#fff");
            ball(p.x, p.y, e * 0.045, "#1b1420");
          }
        },
      });
    });
    const lead = Math.max(...zs);
    for (const [, kind, x, y, a, hl, z, ready] of f.w) {
      const Z = ready >= 100 ? z / 100 : lead + 5;
      if (Z < near) continue;
      const [c, n] = [(Math.cos(a / 1000) * hl) / 100, (Math.sin(a / 1000) * hl) / 100];
      const line = (depth: number, w: number, dash: number[]) => {
        const p = this.project(x / 100 - c, y / 100 - n, depth);
        const q = this.project(x / 100 + c, y / 100 + n, depth);
        g.strokeStyle = WAVE[kind];
        g.lineWidth = w;
        g.setLineDash(dash);
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(q.x, q.y);
        g.stroke();
        g.setLineDash([]);
      };
      draw.push({ z: Z, go: () => (ready >= 100 ? line(Z, 7, []) : line(Z, 4, [14, 10])) });
      if (ready >= 100 && Z > lead + 5) draw.push({ z: lead + 5, go: () => line(lead + 5, 4, [14, 10]) });
    }
    draw.sort((a, b) => b.z - a.z).forEach((d) => d.go());
    if (this.nerves) this.nerves.style.width = `${f.h[0]}%`;
    f.k.forEach(([x, y, z, flags, vol], i) => {
      const p = this.project(x / 100, y / 100 + (flags & F.fly ? 0.4 : this.bodies[i].top + 0.3), z / 100);
      const el = this.labels[i];
      // Летить лобом — підпис лише заважає
      if (el) el.style.opacity = flags & (F.butt | F.fell) ? "0" : "";
      if (el) el.style.transform = `translate(-50%,-100%) translate(${p.x.toFixed(1)}px,${Math.max(size.top + 30, p.y).toFixed(1)}px)`;
      if (this.bars[i]) this.bars[i]!.textContent = flags & F.fly ? "муха" : `${vol}%`;
      if (this.dots[i]) this.dots[i]!.style.left = `${Math.max(0, Math.min(100, z / KNIFE.len))}%`;
    });
  }
}

function within(pts: V3[], x: number, y: number) {
  let side = 0;
  return pts.every((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const s = Math.sign((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]));
    if (!s) return true;
    side ||= s;
    return s === side;
  });
}
