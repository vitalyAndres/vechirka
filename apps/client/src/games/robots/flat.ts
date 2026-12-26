import { ROB_CRATES, ROB_DISC_R, ROB_FLAG as F, ROB_GRILL_R, ROB_GRILLS, ROB_OIL, ROB_SPRING_R, ROB_SPRINGS, ROB_WALLS, type RobFrame } from "@vechirka/shared";
import type { StageEvent, StageSetup, StageView } from "./stage";
import { octagon } from "./textures";

/**
 * Запасний вигляд — арена згори на звичайному полотні. Для комп'ютерів, де браузер не дає WebGL:
 * грати можна, хоч і без вибухів у трьох вимірах.
 */
export class FlatStage {
  labels: (HTMLElement | null)[] = [];
  bars: (HTMLElement | null)[] = [];
  spots: (HTMLElement | null)[] = [];
  onEvent: (e: StageEvent, bot: { x: number; y: number } | null) => void = () => {};
  onSpin: (saw: number, fire: number) => void = () => {};
  private g: CanvasRenderingContext2D;
  private s: StageSetup | null = null;
  private f: RobFrame | null = null;
  private w = 1280;
  private h = 640;
  /** Висота панелі платформи: арена стає під нею */
  private top = 0;
  private pics = new Map<string, HTMLImageElement>();

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext("2d")!;
  }
  dispose() {}
  settle() {}
  setView(_: StageView) {}
  setup(s: StageSetup) {
    this.s = s;
  }
  resize(w: number, h: number, top = 0) {
    if (!w || h <= top) return;
    this.top = top;
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
  }
  push(f: RobFrame) {
    if (!f.k) return;
    this.f = f;
    for (const [t, x, y, z, v, who] of f.e) this.onEvent([t, x / 100, y / 100, z / 100, v / 100, who], f.k[who] ? { x: f.k[who][0] / 100, y: f.k[who][1] / 100 } : null);
  }
  /** Висота для арени: без панелі згори й без рядка машин знизу */
  private get room() {
    return (this.h - this.top) * 0.88;
  }
  private get scale() {
    return Math.min(this.w / 28, this.room / 17.4);
  }
  private get midY() {
    return this.top + this.room / 2;
  }
  project(x: number, y: number, z = 0) {
    return { x: this.w / 2 + x * this.scale, y: this.midY + (y - z * 0.5) * this.scale };
  }
  render(now: number) {
    const { g, f, s } = this;
    g.resetTransform();
    g.fillStyle = "#1c0906";
    g.fillRect(0, 0, this.w, this.h);
    if (!f || !s) return;
    const k = this.scale;
    g.setTransform(k, 0, 0, k, this.w / 2, this.midY);
    octagon(g);
    g.fillStyle = "#4a4f58";
    g.fill();
    const disc = (x: number, y: number, r: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    if (s.twist === "disc") {
      disc(0, 0, ROB_DISC_R, "#8d3a34");
      g.fillStyle = "#cfc8ba";
      for (let i = 0; i < 6; i++) {
        const a = f.o / 100 + (i * Math.PI) / 3;
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, ROB_DISC_R, a, a + Math.PI / 6);
        g.fill();
      }
    }
    if (s.twist === "oil") for (const [x, y, r] of ROB_OIL) disc(x, y, r, "#15131c");
    f.g.forEach(([st], i) => {
      const grill = s.twist === "grill";
      // Щойно змінилася умова, а кадр ще з минулого раунду
      const at = grill ? ROB_GRILLS[i] : s.twist === "spring" ? ROB_SPRINGS[i] : null;
      if (!at) return;
      const [x, y] = at;
      disc(x, y, grill ? ROB_GRILL_R : ROB_SPRING_R, st === 2 ? "#ff7a1f" : st === 1 && now % 240 > 120 ? "#d8452a" : "#24272d");
    });
    f.s.forEach((x, i) => disc(x / 100, i ? 3.1 : -3.1, 1.05, "#d9dfe5"));
    ROB_WALLS.forEach((w, i) => {
      if (f.w[i] === "0") return;
      g.strokeStyle = Number(f.w[i]) > 5 ? "#f2b01c" : "#e2532f";
      g.lineWidth = 0.34;
      g.beginPath();
      g.moveTo(w.x1, w.y1);
      g.lineTo(w.x2, w.y2);
      g.stroke();
    });
    for (const [x, y, c] of f.c) disc(x / 100, y / 100, 0.6, ROB_CRATES[c] === "repair" ? "#4fd07f" : "#ff4b3e");
    let saw = 0;
    let fire = 0;
    f.k.forEach(([x, y, z, a, , , hp, flags, w], i) => {
      const label = this.labels[i];
      const off = !!(flags & (F.dead | F.out));
      if (label) {
        const p = this.project(x / 100, y / 100 - 1.3, z / 100);
        label.style.opacity = off ? "0" : "1";
        label.style.transform = `translate(-50%,-100%) translate(${p.x}px,${p.y}px)`;
      }
      if (this.bars[i]) this.bars[i]!.style.width = `${hp}%`;
      if (off) return;
      if (s.kinds[i] === "saw") saw = Math.max(saw, w / 100);
      g.save();
      g.translate(x / 100, y / 100 - z / 200);
      disc(0, 0, 1.1, flags & F.back ? "#6d6d72" : s.colors[i]);
      g.rotate(a / 100);
      if (flags & F.fire) {
        fire = 1;
        g.fillStyle = "#ff8a2acc";
        g.beginPath();
        g.moveTo(1, 0);
        g.lineTo(4.4, -1.1);
        g.lineTo(4.4, 1.1);
        g.fill();
      }
      // Де в машини перед — видно за зброєю
      const kind = s.kinds[i];
      if (kind === "saw") disc(1.45, 0, 0.62, "#d9dfe5");
      else if (kind === "hammer") {
        g.fillStyle = "#c98b1c";
        g.fillRect(0.9, -0.12, 1, 0.24);
        g.fillStyle = "#2a2d33";
        g.fillRect(1.7, -0.5, 0.5, 1);
      } else {
        g.fillStyle = kind === "flip" ? "#d9dfe5" : "#ff8a2a";
        g.beginPath();
        g.moveTo(0.95, -0.7);
        g.lineTo(kind === "flip" ? 1.75 : 1.6, kind === "flip" ? -0.5 : 0);
        if (kind === "flip") g.lineTo(1.75, 0.5);
        g.lineTo(0.95, 0.7);
        g.fill();
      }
      g.rotate(-a / 100);
      const src = `/robots/${s.kinds[i]}-${i % 8}.webp`;
      let pic = this.pics.get(src);
      if (!pic) {
        pic = new Image();
        pic.src = src;
        this.pics.set(src, pic);
      }
      if (pic.complete && pic.naturalWidth) g.drawImage(pic, -1, -1, 2, 2);
      g.restore();
    });
    f.d.forEach(([who, x, y]) => {
      g.strokeStyle = s.colors[who];
      g.lineWidth = 0.12;
      g.beginPath();
      g.arc(x / 100, y / 100, 0.7, 0, 7);
      g.stroke();
    });
    for (const [x, y] of f.b) disc(x / 100, y / 100, 0.4, "#e8ecf0");
    this.onSpin(saw, fire);
    this.spots.forEach((el, i) => {
      const w = ROB_WALLS[i];
      if (!el || !w) return;
      const p = this.project((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2);
      el.style.transform = `translate(-50%,-50%) translate(${p.x}px,${p.y}px)`;
    });
  }
}
