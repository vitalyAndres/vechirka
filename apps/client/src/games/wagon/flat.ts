import { WG_CANDLE, WG_LAMPS, WG_SIGNS, WG_STILL, WG_TRAIN, wgCart, wgPassenger, type WgLook, type WgStroke } from "@vechirka/shared";
import { coatOf, drawConductor, drawConductorBack, drawFigure, drawReach, type Mood, type Pose } from "./draw";
import { drawThing } from "./things";
import { Tags } from "./tags";
import type { Beat, Cue } from "./theatre";

/** Той самий потяг без WebGL: пласкі декорації, але всі випробування чесні */
export class FlatTheatre {
  private g: CanvasRenderingContext2D;
  private w = 1280;
  private h = 620;
  private top = 0;
  shake = 0;
  labels = new Map<string, HTMLElement>();
  sound: (cue: Cue, v?: number) => void = () => {};
  private tags = new Tags();
  private last = 0;
  private pics = new Map<string, HTMLCanvasElement>();
  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext("2d")!;
  }
  resize(w: number, h: number, top = 0) {
    this.w = this.canvas.width = w;
    this.canvas.height = h;
    this.h = h - top;
    this.top = top;
  }
  dispose() {
    this.pics.clear();
  }
  private place(id: string, x: number, y: number) {
    this.tags.put(id, x, y + this.top);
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
    const { g, w, h, top } = this;
    this.tags.clear();
    g.setTransform(1, 0, 0, 1, 0, top);
    const sky = g.createLinearGradient(0, -top, 0, h);
    sky.addColorStop(0, "#0b1a26");
    sky.addColorStop(1, "#33565a");
    g.fillStyle = sky;
    g.fillRect(0, -top, w, h + top);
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
    } else if (t?.kind === "still") {
      g.fillStyle = "#4a2c24";
      g.fillRect(0, h * 0.72, w, h * 0.28);
      g.fillStyle = "#ffb347";
      g.fillRect(w * 0.93, h * 0.3, w * 0.06, h * 0.45);
      const seen = told ? s.dead.length > 0 : t.look === "face";
      const c = seen ? this.pic("boss", 700, 1500, drawConductor) : this.pic("boss-back", 700, 1500, drawConductorBack);
      const tall = h * 0.66;
      const tilt = t.look === "turn" && !told ? Math.sin(t0 / 25) * 3 : 0;
      g.drawImage(c, w * 0.82 - tall * 0.233 + tilt, h * 0.8 - tall, tall * 0.467, tall);
      if (seen) {
        g.fillStyle = "#ff3a2030";
        g.fillRect(0, -top, w, h + top);
      }
      s.who.forEach((id, i) => {
        const at = Math.min(1, (t.at[id] ?? 0) + (t.go[id] && !told ? Math.min(1500, Math.max(0, k * WG_STILL.len - t.stamp)) / WG_STILL.walk : 0));
        const x = w * (0.05 + 0.88 * at);
        const y = h * (0.84 + (0.13 * i) / Math.max(1, s.who.length - 1));
        this.man(wgPassenger(s.order.indexOf(id)), color(id), "stand", t.caught[id] !== undefined || s.dead.includes(id) ? "fear" : "calm", x, y, h * 0.38);
        this.place(id, x, y - h * 0.39);
      });
    } else if (t?.kind === "candle") {
      const burn = told ? Math.min(1, (t.out ?? 0) / WG_CANDLE.max) : t.lit ? k : 0;
      g.fillStyle = "#04060a";
      g.fillRect(0, -top, w, h + top);
      const at = (i: number) => w * (0.08 + (0.84 * (i + 0.5)) / s.who.length);
      s.who.forEach((id, i) => {
        const dead = s.dead.includes(id);
        this.man(wgPassenger(s.order.indexOf(id)), color(id), "sit", dead || burn > 0.45 ? "fear" : "calm", at(i), h * 1.02, h * 0.66);
        this.place(id, at(i), h * 0.35);
      });
      g.fillStyle = "#3a2418";
      g.fillRect(0, h * 0.82, w, h * 0.18);
      const hand = this.pic("reach", 260, 760, drawReach);
      s.who.forEach((id, i) => {
        const x = at(i) + w * 0.035;
        const tall = h * 0.24 * (1 - burn * 0.7);
        g.fillStyle = "#e9dfc4";
        g.fillRect(x - 11, h * 0.86 - tall, 22, tall);
        if (told ? !s.dead.includes(id) : t.lit || k * 3 > i * 0.16) {
          g.fillStyle = "#ffc65a";
          g.beginPath();
          g.ellipse(x, h * 0.86 - tall - 18, 8, 17 + Math.sin(t0 / 70 + i) * 2, 0, 0, 7);
          g.fill();
        }
        const low = told ? (s.dead.includes(id) ? 0.5 : 0) : Math.min(1, burn * 1.5) * 0.42;
        const H = h * 0.56;
        if (low > 0) g.drawImage(hand, at(i) - w * 0.05, h * low - H, H * 0.342, H);
      });
    } else if (t?.kind === "case") {
      const [W, H] = [w * 0.52, h * 0.76];
      const [x0, y0] = [(w - W) / 2, h * 0.17];
      g.fillStyle = "#7a4426";
      g.fillRect(x0 - 16, y0 - 16, W + 32, H + 32);
      const open = told ? k < 0.5 || !s.dead.length : t.step !== "show" || (k > 0.04 && k < 0.95);
      if (open) {
        g.fillStyle = "#3c1a1e";
        g.fillRect(x0, y0, W, H);
        for (let i = 0; i < 12 && !told; i++) {
          const item = t.gone?.slot === i ? t.gone.item : (t.items[i] ?? -1);
          if (item < 0) continue;
          const z = Math.min(W / 4, H / 3) * 0.84;
          const [x, y] = [x0 + (W * ((i % 4) + 0.5)) / 4 - z / 2, y0 + (H * (Math.floor(i / 4) + 0.5)) / 3 - z / 2];
          if (t.gone?.slot === i) {
            g.fillStyle = "#c1272d";
            g.fillRect(x - 6, y - 6, z + 12, z + 12);
          }
          g.drawImage(this.pic(`thing${item}`, 200, 200, (c) => drawThing(c, item)), x, y, z, z);
        }
      }
      const half = Math.ceil(s.who.length / 2);
      s.who.forEach((id, i) => {
        const [j, m] = i < half ? [i, half] : [i - half, s.who.length - half];
        const x = w * ((i < half ? 0.02 : 0.78) + (0.2 * (j + 0.5)) / m);
        this.man(wgPassenger(s.order.indexOf(id)), color(id), "stand", s.dead.includes(id) ? "fear" : "calm", x, h * 0.97, h * 0.42);
        this.place(id, x, h * 0.54 - (j % 2) * 26);
      });
    } else if (t?.kind === "push") {
      s.who.forEach((id, i) => {
        const x = w * (0.08 + (0.84 * (i + 0.5)) / s.who.length);
        const gap = told ? (s.dead.includes(id) ? 1 : 0) : (t.gap[id] ?? 0);
        const [W, y] = [Math.min(w * 0.1, h * 0.34), h * 0.2];
        g.fillStyle = "#8c1512";
        g.fillRect(x - W / 2, y, W, h * 0.66);
        g.fillStyle = "#ffd27a";
        for (const q of [-1, 1]) {
          g.beginPath();
          g.arc(x + W / 2 - W * 0.14 + q * W * 0.06, y + h * 0.13, W * 0.032, 0, 7);
          g.fill();
        }
        const jolt = t.surge && !told ? Math.sin(t0 / 22 + i) * 3 : 0;
        g.fillStyle = "#33505a";
        g.fillRect(x - W / 2, y, W * (1 - gap * 0.72) + jolt, h * 0.66);
        this.man(wgPassenger(s.order.indexOf(id)), color(id), "stand", gap > 0.45 ? "fear" : "calm", x - W * 0.1, h * 0.95, h * 0.56);
        this.place(id, x, h * 0.38);
      });
    } else if (t?.kind === "board") {
      const text = (told ? (s.dead.length ? "кінець" : "далі") : (t.word ?? t.letters.join(""))).toUpperCase();
      const W = Math.min(w * 0.11, h * 0.24);
      g.fillStyle = "#1a2428";
      g.fillRect(w / 2 - W * 3.6, h * 0.14, W * 7.2, W * 1.6);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `400 ${W * 0.86}px "Yeseva One", Georgia, serif`;
      [...text].forEach((c, i) => {
        const x = w / 2 + (i - (text.length - 1) / 2) * W;
        g.fillStyle = "#0b1013";
        g.fillRect(x - W * 0.46, h * 0.14 + W * 0.15, W * 0.92, W * 1.3);
        g.fillStyle = told && s.dead.length ? "#ff5a3a" : t.word && !told ? "#8fe0a0" : "#f0c860";
        g.fillText(c, x, h * 0.14 + W * 0.84);
      });
      g.textBaseline = "alphabetic";
      row(s.who, h * 0.98, h * 0.36, (id) => (s.dead.includes(id) ? "fear" : "calm"));
    } else if (t?.kind === "faces") {
      const H = h * 0.34;
      for (let i = 0; i < 6; i++) {
        const [x, y] = [w * (0.28 + (i % 3) * 0.22), h * (i < 3 ? 0.13 : 0.5)];
        const on = !told && t.open?.i === i ? t.open : null;
        const mood: Mood = on ? (on.wink ? "wink" : "fear") : told && s.dead.length ? "grin" : "sleep";
        g.fillStyle = on && !on.wink ? "#c1272d" : "#c2913a";
        g.fillRect(x - H * 0.48, y, H * 0.96, H);
        const pic = this.pic(`pt${JSON.stringify(t.looks[i])}${mood}`, 400, 420, (c) => {
          c.fillStyle = "#26302c";
          c.fillRect(0, 0, 400, 420);
          c.translate(20, 26);
          c.scale(0.9, 0.9);
          drawFigure(c, t.looks[i], coatOf(t.looks[i]), "stand", mood);
        });
        g.drawImage(pic, x - H * 0.4, y + H * 0.08, H * 0.8, H * 0.84);
        this.place(`f${i}`, x - H * 0.5, y + H);
      }
      s.who.forEach((id, i) => {
        const x = w * (0.04 + (0.92 * (i + 0.5)) / s.who.length);
        this.man(wgPassenger(s.order.indexOf(id)), color(id), "stand", s.dead.includes(id) ? "fear" : "calm", x, h * 1.22, h * 0.36);
        this.place(id, x, h * 0.92);
      });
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
    this.tags.flush(this.labels, w, Math.min(1, (t0 - this.last) / 1000), top);
    this.last = t0;
  }
}
