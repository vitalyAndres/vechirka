import { WG_LAMPS, WG_SIGNS, WG_TRAIN, wgCart, wgPassenger, type WgLook, type WgStroke } from "@vechirka/shared";
import { coatOf, drawConductor, drawFigure, type Mood, type Pose } from "./draw";
import { Tags } from "./tags";
import type { Beat, Cue } from "./theatre";

/** Той самий потяг без WebGL: пласкі декорації, але всі випробування чесні */
export class FlatTheatre {
  private g: CanvasRenderingContext2D;
  private w = 1280;
  private h = 620;
  shake = 0;
  labels = new Map<string, HTMLElement>();
  sound: (cue: Cue, v?: number) => void = () => {};
  private tags = new Tags();
  private last = 0;
  private pics = new Map<string, HTMLCanvasElement>();
  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext("2d")!;
  }
  resize(w: number, h: number) {
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
  }
  dispose() {
    this.pics.clear();
  }
  private place(id: string, x: number, y: number) {
    this.tags.put(id, x, y);
  }
  private pic(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
    let c = this.pics.get(key);
    if (!c) {
      c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      draw(c.getContext("2d")!);
      this.pics.set(key, c);
    }
    return c;
  }
  /** Постать заввишки tall, ступні в (x, y) */
  private man(look: WgLook, color: string | undefined, pose: Pose, mood: Mood, x: number, y: number, tall: number, flip = false) {
    const c = this.pic(`${JSON.stringify(look)}${color}${pose}${mood}`, 400, 860, (g) => drawFigure(g, look, coatOf(look, color), pose, mood));
    const w = (tall * 400) / 860;
    this.g.save();
    this.g.translate(x, y - tall);
    if (flip) this.g.scale(-1, 1);
    this.g.drawImage(c, -w / 2, 0, w, tall);
    this.g.restore();
  }
  private strokes(s: WgStroke[], x: number, y: number, size: number, w: number, upto = 1) {
    const g = this.g;
    let left = Math.ceil(s.reduce((a, l) => a + l.length, 0) * upto);
    g.strokeStyle = "#0b1a20";
    g.lineWidth = w;
    g.lineCap = g.lineJoin = "round";
    for (const l of s) {
      if (left <= 0) return;
      g.beginPath();
      l.slice(0, left).forEach(([a, b], i) => g[i ? "lineTo" : "moveTo"](x + (a - 0.5) * size, y + (b - 0.5) * size));
      g.stroke();
      left -= l.length;
    }
  }
  render(t0: number, { g: s, k, guests }: Omit<Beat, "t" | "dt">) {
    const { g, w, h } = this;
    this.tags.clear();
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#0b1a26");
    sky.addColorStop(1, "#33565a");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const n = s.order.length;
    const color = (id: string) => guests.find((x) => x.id === id)?.color;
    const row = (ids: string[], y: number, tall: number, mood: (id: string) => Mood = () => "calm") =>
      ids.forEach((id, i) => {
        const x = w * (0.08 + (0.84 * (i + 0.5)) / ids.length);
        const live = s.alive[id] || s.dead.includes(id);
        this.man(wgPassenger(s.order.indexOf(id)), color(id), live ? "stand" : "ghost", live ? mood(id) : "ghost", x, y, tall);
        this.place(id, x, y - tall - 2);
      });
    const told = s.phase === "verdict";
    const t = s.phase === "trial" || told ? s.trial : null;
    if (s.phase === "brief") {
      const c = this.pic("boss", 700, 1500, drawConductor);
      const tall = h * (0.5 + 0.5 * Math.min(1, k * 3));
      g.drawImage(c, w * 0.8 - (tall * 0.467) / 2, h * 1.02 - tall, tall * 0.467, tall);
    } else if (t?.kind === "doors") {
      for (let i = 0; i < t.doors; i++) {
        const x = w * (0.08 + (0.84 * (i + 0.5)) / t.doors);
        g.fillStyle = !t.voids ? "#5c2a24" : t.voids.includes(i) ? "#020408" : "#e79a35";
        g.fillRect(x - w * 0.055, h * 0.28, w * 0.11, h * 0.5);
        g.fillStyle = "#e9dfc4";
        g.font = `700 ${h * 0.07}px Georgia`;
        g.textAlign = "center";
        g.fillText(String(i + 1), x, h * 0.26);
      }
      if (t.picks)
        s.who.forEach((id, i) => {
          const x = w * (0.08 + (0.84 * (t.picks![id] + 0.5)) / t.doors) + (i % 3) * 18 - 18;
          this.man(wgPassenger(s.order.indexOf(id)), color(id), "stand", s.dead.includes(id) ? "fear" : "calm", x, h * 0.86, h * 0.46);
          this.place(id, x, h * 0.4 - (i % 3) * 26);
        });
    } else if (t?.kind === "feet") {
      const at = (i: number) => w * (0.08 + (0.84 * (i + 0.5)) / t.slots);
      s.who.forEach((id) => {
        const x = at(t.at[id] ?? 0);
        const up = t.up[id] || t.caught[id] !== undefined;
        this.man(wgPassenger(s.order.indexOf(id)), color(id), "sit", t.caught[id] !== undefined ? "fear" : "calm", x, up ? h * 0.72 : h * 0.86, h * 0.56);
        this.place(id, x, up ? h * 0.15 : h * 0.29);
      });
      g.fillStyle = "#2e4a4c";
      g.fillRect(0, h * 0.5, w, h * 0.2);
      const x = t.path.length ? at(wgCart(t.path, (told ? 1 : k) * 24_000)) : -200;
      g.fillStyle = "#d9a441";
      g.fillRect(x - w * 0.035, h * 0.72, w * 0.07, h * 0.02);
      g.fillRect(x - w * 0.035, h * 0.84, w * 0.07, h * 0.02);
      for (const q of [-0.03, 0.027]) {
        g.fillRect(x + w * q, h * 0.72, w * 0.004, h * 0.18);
        g.beginPath();
        g.arc(x + w * q, h * 0.91, h * 0.018, 0, 7);
        g.fill();
      }
      g.fillStyle = "#c2611c";
      for (let i = 0; i < 4; i++) g.fillRect(x - w * 0.028 + i * w * 0.015, h * 0.67, w * 0.01, h * 0.05);
    } else if (t?.kind === "mirror") {
      g.fillStyle = "#3a2418";
      g.fillRect(0, h * 0.53, w, h * 0.47);
      t.people.forEach((look, i) => {
        const x = w * (0.04 + (0.92 * (i + 0.5)) / 8);
        this.man(look, undefined, "stand", "calm", x, h * 0.99, h * 0.37);
        const m = i === t.wrong ? t.twin : look;
        g.globalAlpha = 0.7;
        if (m) this.man(m, undefined, "stand", t.found && i === t.wrong ? "grin" : "calm", x, h * 0.52, h * 0.37, true);
        g.globalAlpha = 1;
        this.place(`m${i}`, x, h * 0.61);
      });
    } else if (t?.kind === "oncoming" && t.step === "watch") {
      const W = w * 0.42;
      const x0 = w - k * (W * t.windows.length + w);
      g.fillStyle = "#1f4440";
      g.fillRect(x0 - 40, h * 0.18, W * t.windows.length, h * 0.7);
      t.windows.forEach((f, i) => {
        const x = x0 + i * W;
        if (x > w || x < -W) return;
        g.fillStyle = "#e08f32";
        g.fillRect(x, h * 0.26, W * 0.8, h * 0.44);
        f.forEach((look, q) => this.man(look, undefined, "sit", "calm", x + W * 0.4 + (q - (f.length - 1) / 2) * W * 0.25, h * 0.92, h * 0.62));
        g.fillStyle = "#1f4440";
        g.fillRect(x, h * 0.7, W * 0.8, h * 0.18);
      });
    } else if (t?.kind === "tunnel") {
      const total = t.enter + t.inside + 1800;
      const x = (ms: number) => w * (0.05 + (0.9 * ms) / total);
      const ms = told ? total : k * total;
      g.fillStyle = "#55736f";
      g.beginPath();
      g.moveTo(x(t.enter), h * 0.8);
      g.lineTo((x(t.enter) + x(t.enter + t.inside)) / 2, h * 0.2);
      g.lineTo(x(t.enter + t.inside), h * 0.8);
      g.fill();
      g.fillStyle = "#e08f32";
      const nose = Math.min(ms, t.enter);
      if (ms < t.enter + 700 || told) g.fillRect(x(told ? total : nose) - 120, h * 0.74, 120, h * 0.06);
      if (t.pulls)
        s.who.forEach((id, i) => {
          const px = x(Math.min(total, t.enter + (t.pulls![id] ?? 1e6)));
          g.fillStyle = color(id) ?? "#fff";
          g.fillRect(px - 2, h * (0.3 + (i % 4) * 0.09), 4, h * (0.5 - (i % 4) * 0.09));
          this.place(id, px, h * (0.3 + (i % 4) * 0.09));
        });
    } else if (t?.kind === "glass") {
      g.fillStyle = "#8fb0aa";
      g.fillRect(w * 0.12, h * 0.16, w * 0.76, h * 0.78);
      if (t.step === "show") this.strokes(WG_SIGNS[t.sign].strokes, w / 2, h * 0.55, h * 0.6, 18, Math.min(1, k * 1.8));
      if (t.drawn)
        s.who.forEach((id, i) => {
          const cols = Math.min(4, s.who.length);
          const [x, y] = [w * (0.14 + (0.72 * ((i % cols) + 0.5)) / cols), h * (s.who.length > 4 ? 0.36 + Math.floor(i / 4) * 0.38 : 0.55)];
          this.strokes(t.drawn![id].strokes, x, y, h * 0.24, 9);
          this.place(id, x, y - h * 0.13);
        });
    } else if (t?.kind === "tea") {
      row(s.who, h * 0.92, h * 0.6, (id) => (t.cups[id].dead ? "fear" : "calm"));
      g.fillStyle = "#d9ccae";
      g.fillRect(0, h * 0.68, w, h * 0.32);
      s.who.forEach((id, i) => {
        const x = w * (0.08 + (0.84 * (i + 0.5)) / s.who.length);
        t.cups[id].left.forEach((on, c) => {
          g.fillStyle = on ? "#c2611c" : t.cups[id].last === c ? "#7bb04a" : "#0b0d1230";
          g.fillRect(x + ((c % 4) - 1.5) * 24 - 9, h * 0.7 + Math.floor(c / 4) * 40, 18, 30);
        });
      });
    } else if (t?.kind === "signals") {
      const total = 700 + t.seq.length * t.beat;
      const q = k * total - 500;
      const i = Math.floor(q / t.beat);
      const lit = t.step === "play" && !told && q >= 0 && (q % t.beat) / t.beat < 0.72 ? t.seq[i] : -1;
      WG_LAMPS.forEach((c, j) => {
        g.globalAlpha = lit === j ? 1 : 0.22;
        g.fillStyle = c;
        g.beginPath();
        g.arc(w * (0.2 + j * 0.2), h * 0.34, h * 0.12, 0, 7);
        g.fill();
      });
      g.globalAlpha = 1;
      row(s.who, h * 0.96, h * 0.38, (id) => (t.inn.includes(id) ? "calm" : "fear"));
    } else if (s.run && (s.phase === "run" || s.phase === "step")) {
      const x = (at: number) => w * (0.06 + (0.88 * at) / WG_TRAIN);
      for (let i = 0; i < WG_TRAIN; i += 2) {
        g.fillStyle = i % 4 ? "#33283a" : "#24504a";
        g.fillRect(x(i) - 6, h * 0.72, w * 0.105, h * 0.18);
      }
      s.order.forEach((id, i) => {
        const at = s.run!.at[id];
        const px = x(Math.min(WG_TRAIN, at.at)) + (i - n / 2) * 7;
        this.man(wgPassenger(i), color(id), s.alive[id] ? "stand" : "ghost", s.alive[id] ? "fear" : "ghost", px, h * 0.72, h * 0.26);
        this.place(id, px, h * 0.45 - (i % 3) * 28);
      });
      g.fillStyle = "#010102";
      g.fillRect(0, 0, x(s.run.dark), h);
    } else row(s.phase === "exit" && s.winner ? [s.winner] : t ? s.who : s.order, s.phase === "ask" || s.phase === "reveal" ? h * 0.76 : h * 0.98, h * 0.42, (id) => (s.who.includes(id) ? "fear" : "calm"));
    this.tags.flush(this.labels, w, Math.min(1, (t0 - this.last) / 1000));
    this.last = t0;
  }
}
