import * as THREE from "three";
import { WG_CANDLE, WG_STILL, wgPassenger, type WgLook, type WgPublic, type WgTrialView } from "@vechirka/shared";
import { Actor, Conductor, Mist, Piece, Theatre, art, bare, beam, box, clamp, cut, damp, ease, flat, glow, lerp, seed, solid, type Beat, type Guest } from "./theatre";
import { Cast, Lamp, Night, paperMat, spread, wallWithHoles, woodMat } from "./set";
import { INK, coatOf, drawConductorBack, drawFigure, drawReach, type Mood } from "./draw";
import { drawThing } from "./things";

/** Друга шістка вагонів: коридор, свічка, валіза, гості, табло, портрети */

const V = THREE.Vector3;
type View<K extends WgTrialView["kind"]> = Extract<WgTrialView, { kind: K }>;
const view = <K extends WgTrialView["kind"]>(g: WgPublic, _k: K) => g.trial as View<K>;
const fade = (m: THREE.Mesh, k: number) => void ((m.material as THREE.MeshBasicMaterial).opacity = k);
/** Подія, що трапляється раз на такт: чи щойно минув цей такт */
const beatOf = (t: number, dt: number, n: number) => Math.floor(t * n) !== Math.floor((t - dt) * n);

// ---------- Коридор: іти, поки не дивиться ----------

export class StillPiece extends Piece {
  private night = new Night(24, 8, -5, { moon: [-4.5, 3.6] });
  private cast: Cast;
  private boss = new Conductor(1.08);
  private back: THREE.Mesh;
  private angle = 0;
  private gaze: THREE.Mesh;
  private lamps = [new Lamp(1, 9, "#ffb45c", true, 8), new Lamp(4, 9, "#ffb45c", false, 8)];
  private exit = new THREE.PointLight("#ffd08a", 5, 4, 1.4);
  private x = new Map<string, number>();
  private at = new V();
  private readonly from = -3.95;
  private readonly to = 3.95;
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.add(this.night.group);
    s.add(wallWithHoles([-3.4, -1.7, 0, 1.7], 1.05, 1.05, 2.35, 4.6, 6, woodMat("#5b3a28", 10, 0.7), paperMat("#4f6a7a", 16, 4), solid("#8a6a34"), -0.75));
    const floor = flat(14, 5, woodMat("#4a2c24", 9, 3), 0, 0, 1.6);
    floor.rotation.x = -Math.PI / 2;
    // Килимова доріжка веде до дверей
    const rug = flat(9.4, 1.9, solid("#6e2a26", art("rug", 512, 128, (c) => {
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = "rgba(20,10,10,.6)";
      c.fillRect(0, 10, 512, 5);
      c.fillRect(0, 113, 512, 5);
      for (let i = 0; i < 8; i++) {
        c.beginPath();
        c.ellipse(32 + i * 64, 64, 20, 34, 0, 0, 7);
        c.fill();
        c.fillStyle = "#fff";
        c.beginPath();
        c.arc(32 + i * 64, 64, 9, 0, 7);
        c.fill();
        c.fillStyle = "rgba(20,10,10,.6)";
      }
    })), -0.2, 0.012, 1.15);
    rug.rotation.x = -Math.PI / 2;
    s.add(floor, rug);
    // Двері в кінці: за ними світло
    const jamb = solid("#7d6532");
    s.add(flat(0.95, 2.25, bare("#ffb347"), 4.35, 1.13, -0.66), box(0.09, 2.35, 0.16, jamb, 3.85, 1.17, -0.62), box(0.09, 2.35, 0.16, jamb, 4.85, 1.17, -0.62), box(1.1, 0.1, 0.18, jamb, 4.35, 2.33, -0.62));
    this.exit.position.set(4.35, 1.2, 0.3);
    s.add(this.exit);
    this.lamps.forEach((l, i) => {
      l.root.position.set(i ? 0.9 : -2.6, 3.5, 1.3);
      s.add(l.root);
    });
    s.add(new THREE.HemisphereLight("#b8d4dc", "#4a3028", 1.35));
    this.back = cut(art("conductor-back", 700, 1500, drawConductorBack), 1.12, 2.4);
    this.back.scale.setScalar(1.08);
    this.back.position.set(2.75, 1.3, -0.12);
    this.boss.root.position.set(2.75, 0, -0.12);
    // Світло ліхтаря живе окремо: коли вона спиною, воно б'є в стіну
    s.add(this.boss.root, this.back, this.boss.light);
    this.gaze = beam("#ff5a30", 0.25, 3.2, 8, 0);
    this.gaze.position.set(2.7, 2.15, 0.25);
    this.gaze.rotation.z = -1.4;
    s.add(this.gaze);
    this.cast = new Cast(s, g, guests, g.who);
    this.pos.set(0.1, 1.95, 8.2);
    this.look.set(0.1, 1.38, 0);
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "still");
    const over = g.phase === "verdict";
    const T = b.k * WG_STILL.len;
    this.night.update(dt, 1);
    for (const l of this.lamps) l.update(t, dt);
    const face = over ? !!g.dead.length : v.look === "face";
    this.angle = damp(this.angle, face ? 1 : v.look === "turn" && !over ? 0.42 : 0, face ? 22 : 8, dt);
    const a = this.angle;
    this.back.visible = a < 0.5;
    this.boss.root.visible = a >= 0.5;
    this.back.scale.x = 1.08 * Math.max(0.08, 1 - a * 1.7);
    this.boss.root.scale.x = 1.08 * Math.max(0.08, (a - 0.5) * 2);
    this.back.rotation.z = Math.sin(t * 0.9) * 0.012 + (v.look === "turn" ? Math.sin(t * 31) * 0.008 : 0);
    this.boss.update(t, 0.6 + a);
    this.boss.light.position.set(2.75 + (a > 0.5 ? 0.35 : -0.3), 1.15, a > 0.5 ? 0.75 : -0.35);
    fade(this.gaze, face ? 0.34 + Math.sin(t * 13) * 0.04 : 0);
    if (!over && v.look === "turn" && this.first(`t${v.since}`)) this.st.sound("squeak", 1.6);
    if (!over && v.look === "face" && this.first(`f${v.since}`)) {
      this.st.sound("slam");
      this.dread = 0.6;
    }
    this.dread = damp(this.dread, face ? 0.42 : 0.04, 4, dt);
    const n = g.who.length;
    let walking = false;
    g.who.forEach((id, i) => {
      const p = this.cast.get(id);
      const lane = n > 1 ? i / (n - 1) : 0.5;
      const go = !over && v.go[id];
      const at = clamp((v.at[id] ?? 0) + (go ? Math.min(1500, Math.max(0, T - v.stamp)) / WG_STILL.walk : 0));
      const want = lerp(this.from + (1 - lane) * 0.3, this.to, at);
      const x = damp(this.x.get(id) ?? want, want, 12, dt);
      this.x.set(id, x);
      const z = lerp(0.35, 1.6, lane);
      const home = at >= 1;
      const hit = v.caught[id] !== undefined;
      const lost = over && g.dead.includes(id);
      walking ||= go;
      p.dress("stand", hit || lost ? "fear" : face && !home ? "fear" : "calm");
      p.root.scale.setScalar(0.88);
      p.root.position.set(x, go ? Math.abs(Math.sin(t * 7 + i)) * 0.05 : 0, z);
      p.root.rotation.z = 0;
      p.idle(t, face && !over ? 0.1 : 1);
      p.lean = damp(p.lean, go ? -0.09 : 0, 10, dt);
      if (home && !lost) {
        // За двері, у світло
        const f = clamp((x - 3.5) / 0.4);
        p.root.position.set(lerp(x, 4.35, f), 0, lerp(z, -0.5, f));
      }
      const tag = (i % 3) * 0.17;
      if (hit && !over) {
        p.puppet.position.x = Math.sin(t * 41 + i) * 0.012;
        if (this.first(`h${id}`)) {
          this.st.sound("scream");
          this.st.shake = 0.09;
          this.dread = 1;
        }
      }
      if (lost) {
        // Підтягує до ліхтаря, наче на мотузці
        const j = g.dead.indexOf(id);
        const f = ease(clamp((b.k - 0.12 - j * 0.05) / 0.36));
        p.root.position.set(lerp(x, 2.98, f), Math.sin(f * 3.14) * 0.3 + f * 0.75, lerp(z, 0.2, f));
        p.root.rotation.z = -f * 1.9;
        p.root.scale.setScalar(0.88 * (1 - f * 0.93));
        p.root.visible = f < 0.99;
        if (f > 0 && this.first(`d${id}`)) this.st.sound("poof");
        if (f > 0.8) return;
      }
      this.st.place(id, p.crown(this.at).add(new V(0, tag - 0.12, 0)));
    });
    if (walking && beatOf(t, dt, 2.2)) this.st.sound("rumble", 0.12);
    this.pos.x = Math.sin(t * 0.13) * 0.15;
  }
}

// ---------- Свічка: хто довше ----------

const flameArt = () =>
  art("flame", 128, 224, (c) => {
    const gr = c.createLinearGradient(0, 0, 0, 224);
    gr.addColorStop(0, "#ff9a2c");
    gr.addColorStop(0.55, "#ffd468");
    gr.addColorStop(1, "#fff6d8");
    c.fillStyle = gr;
    c.beginPath();
    c.moveTo(64, 4);
    c.bezierCurveTo(120, 88, 120, 176, 64, 220);
    c.bezierCurveTo(8, 176, 8, 88, 64, 4);
    c.fill();
  });

export class CandlePiece extends Piece {
  private cast: Cast;
  private xs: number[];
  private cx: number[];
  private sticks: { wax: THREE.Mesh; flame: THREE.Mesh; halo: THREE.Mesh; now: number }[] = [];
  private hands: THREE.Mesh[] = [];
  private lights: THREE.PointLight[] = [];
  private eyes: { m: THREE.Mesh[]; s: number }[] = [];
  private red = new THREE.PointLight("#ff2a18", 0, 14, 1.2);
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.background = new THREE.Color("#010203");
    const n = g.who.length;
    const pitch = clamp(7.4 / n, 0.98, 1.9);
    this.xs = g.who.map((_, i) => spread(i, n, pitch));
    this.pos.set(0, 2.2, Math.max(5.2, (pitch * n + 0.6) / 1.147 + 0.4));
    this.look.set(0, 2.2, 0);
    // Стіл ближче до глядача, ніж люди: свічка має стояти поруч саме зі своєю людиною
    this.cx = this.xs.map((x) => x * (1 - 0.95 / this.pos.z) + 0.24);
    s.add(flat(18, 6, paperMat("#2c3038", 18, 6), 0, 2.6, -2.2));
    s.add(box(pitch * n + 1.4, 0.08, 1.5, woodMat("#5b3a28", 5, 1), 0, 0.92, 0.6), box(pitch * n + 1.4, 0.7, 0.05, solid("#5a2420", art("fringe", 512, 128, (c) => {
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = "rgba(10,4,4,.6)";
      for (let i = 0; i < 32; i++) c.fillRect(i * 16, 60, 7, 68);
    }, true)), 0, 0.55, 1.34));
    this.cast = new Cast(s, g, guests, g.who);
    // Хто там, у глибині
    for (let i = 0; i < 9; i++) {
      const [x, y] = [(seed(i + 3) - 0.5) * 9, 1.5 + seed(i + 11) * 1.7];
      const m = [-0.09, 0.09].map((d) => {
        const e = glow(i % 3 ? "#ffd27a" : "#ff6a3c", 0.17, 0);
        e.position.set(x + d, y, -1.7);
        s.add(e);
        return e;
      });
      this.eyes.push({ m, s: seed(i + 40) });
    }
    const reach = art("reach", 260, 760, drawReach);
    this.xs.forEach((x, i) => {
      const wax = cut(art("wax", 128, 320, (c) => {
        c.fillStyle = "#e9dfc4";
        c.strokeStyle = INK;
        c.lineWidth = 9;
        c.beginPath();
        c.moveTo(18, 316);
        c.lineTo(18, 24);
        c.bezierCurveTo(40, 4, 88, 4, 110, 24);
        c.lineTo(110, 316);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = "#b9a98c";
        c.fillRect(80, 40, 22, 270);
        c.strokeStyle = "#fffaf0";
        c.lineWidth = 12;
        c.lineCap = "round";
        for (const [q, h] of [[34, 120], [56, 190], [78, 90]]) {
          c.beginPath();
          c.moveTo(q, 30);
          c.lineTo(q, h);
          c.stroke();
        }
      }), 0.2, 0.5);
      wax.geometry.translate(0, 0.25, 0);
      wax.position.set(this.cx[i], 0.99, 0.95);
      const dish = cut(art("dish", 160, 40, (c) => {
        c.fillStyle = "#8a6a34";
        c.beginPath();
        c.ellipse(80, 20, 78, 17, 0, 0, 7);
        c.fill();
      }), 0.4, 0.1);
      dish.position.set(this.cx[i], 1, 0.97);
      const flame = cut(flameArt(), 0.15, 0.262, { lit: false, soft: true });
      flame.geometry.translate(0, 0.13, 0);
      const halo = glow("#ffb450", 1.25, 0);
      s.add(wax, dish, flame, halo);
      this.sticks.push({ wax, flame, halo, now: 0 });
      const h = cut(reach, 0.62, 1.81);
      h.geometry.translate(0, 0.905, 0);
      h.position.set(x + 0.2, 4.6, -0.12);
      h.rotation.z = (seed(i) - 0.5) * 0.24;
      s.add(h);
      this.hands.push(h);
    });
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight("#ffb050", 0, 8, 1.5);
      l.position.set(spread(i, 3, (pitch * n) / 3), 1.75, 1.35);
      this.lights.push(l);
      s.add(l);
    }
    this.red.position.set(0, 3.4, 2);
    s.add(this.red, new THREE.HemisphereLight("#6a8498", "#2a1410", 0.5));
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "candle");
    const over = g.phase === "verdict";
    const burn = over ? clamp((v.out ?? 0) / WG_CANDLE.max) : v.lit ? b.k : 0;
    // Після кінця — мить повної темряви
    const black = over && b.k < 0.13;
    this.dark = black ? 0.985 : 0;
    if (over && this.first("out")) {
      this.st.sound("poof");
      this.st.sound("wind");
    }
    if (over && !black && this.first("back")) {
      this.st.sound(g.dead.length ? "slam" : "lamp");
      if (g.dead.length) {
        this.st.sound("scream");
        this.st.shake = 0.12;
      }
    }
    if (v.lit && !over && beatOf(t, dt, 0.8 + burn * 1.4)) this.st.sound("heart");
    if (v.lit && !over && beatOf(t, dt, 0.23)) this.st.sound("squeak", 0.5);
    let sum = 0;
    this.sticks.forEach((c, i) => {
      const id = g.who[i];
      const dead = g.dead.includes(id);
      // Полум'я сіпається всім однаково: справжньої підказки нема
      const gust = Math.sin(t * 1.3) + Math.sin(t * 0.57 + 1) > 1.55 ? 0.45 : 1;
      const on = over ? (black || dead ? 0 : 1) : v.lit ? gust : clamp(b.k * 3 - i * 0.16);
      c.now = damp(c.now, on, on ? 7 : 30, dt);
      const h = 1 - burn * 0.72;
      c.wax.scale.y = h;
      const y = 0.99 + 0.5 * h - 0.02;
      const w = 0.86 + Math.sin(t * 9 + i * 2) * 0.08;
      c.flame.position.set(this.cx[i], y, 0.97);
      c.flame.scale.set(c.now * w, c.now * (1.05 + Math.sin(t * 12 + i) * 0.1), 1);
      c.flame.rotation.z = Math.sin(t * 4 + i) * 0.09;
      c.flame.visible = c.now > 0.03;
      c.halo.position.set(this.cx[i], y + 0.12, 0.93);
      fade(c.halo, 0.32 * c.now);
      sum += c.now;
    });
    const lum = sum / Math.max(1, this.sticks.length);
    this.lights.forEach((l, i) => (l.intensity = (g.who.length > 2 ? 5.4 : 6.4) * lum * (0.88 + 0.12 * Math.sin(t * 11 + i * 2) * Math.sin(t * 7.3 + i))));
    this.eyes.forEach((e, i) => {
      const seen = !over && v.lit && burn * 9 > i * 0.8 && Math.sin(t * 0.9 + e.s * 40) > -0.75;
      for (const m of e.m) fade(m, damp((m.material as THREE.MeshBasicMaterial).opacity, seen ? 0.75 : 0, 6, dt));
    });
    g.who.forEach((id, i) => {
      const a = this.cast.get(id);
      const dead = over && g.dead.includes(id);
      const f = dead ? ease(clamp((b.k - 0.22 - (g.dead.indexOf(id) % 4) * 0.03) / 0.33)) : 0;
      a.dress("sit", dead || burn > 0.45 ? "fear" : "calm");
      a.root.scale.setScalar(1.16);
      a.root.position.set(this.xs[i], -0.02 + f * 3.6, 0);
      a.root.rotation.z = Math.sin(f * 9) * 0.12;
      a.idle(t, 1 + burn);
      const h = this.hands[i];
      // Рука опускається до плеча і спиняється за палець від нього
      const low = 2.3;
      const y = over ? (black ? low : dead ? low - 0.06 + f * 3.6 : damp(h.position.y, 5, 3, dt)) : lerp(4.6, low + 0.12, ease(clamp(burn * 1.5))) + Math.sin(t * 1.1 + i * 2) * 0.05;
      h.position.y = y;
      h.position.z = dead ? 0.16 : -0.12;
      h.visible = y < 4.55;
      if (dead && f > 0 && this.first(`d${id}`)) this.st.sound("swap");
      if (f < 0.6 && !black) this.st.place(id, a.crown(this.at));
    });
    this.red.intensity = damp(this.red.intensity, over && !black && g.dead.length ? 7 : 0, 3, dt);
    this.dread = damp(this.dread, over && !black && g.dead.length ? 0.5 : burn * 0.35, 3, dt);
  }
}

// ---------- Валіза: чого бракує ----------

export class CasePiece extends Piece {
  private cast: Cast;
  private boss = new Conductor(1.02);
  private lid = new THREE.Group();
  private things: THREE.Mesh[] = [];
  private shown: number[] = [];
  private open = 0;
  private lamps = [new Lamp(2, 13, "#ffb45c", true, 9), new Lamp(5, 6, "#ffb45c", false, 7)];
  private halo = glow("#ff4a2c", 1.5, 0);
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.add(flat(16, 5, paperMat("#4a5a4c", 18, 6), 0, 2.4, -1.5), box(16, 1.1, 0.1, woodMat("#5b3a28", 12, 0.6), 0, 0.55, -1.42));
    const floor = flat(16, 5, woodMat("#3a2a22", 9, 3), 0, 0, 1);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    // Ящик, на якому стоїть розкрита валіза
    s.add(box(4.9, 0.55, 1, woodMat("#4a3524", 4, 0.5), 0, 0.27, -0.1));
    const leather = solid("#7a4426");
    const [w, h, y] = [4.5, 2.5, 1.86];
    s.add(box(w, h, 0.1, solid("#3c1a1e", art("lining", 256, 256, (c) => {
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = "rgba(0,0,0,.32)";
      for (let i = 0; i < 8; i++) c.fillRect(i * 32, 0, 14, 256);
    })), 0, y, -0.35));
    s.add(box(w + 0.24, 0.13, 0.6, leather, 0, y + h / 2, -0.12), box(w + 0.24, 0.13, 0.6, leather, 0, y - h / 2, -0.12), box(0.13, h, 0.6, leather, -w / 2 - 0.05, y, -0.12), box(0.13, h, 0.6, leather, w / 2 + 0.05, y, -0.12));
    const brass = solid("#d2a545");
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) s.add(box(0.3, 0.3, 0.04, brass, (sx * w) / 2, y + (sy * h) / 2, 0.2));
    // Кришка відкидається донизу, на глядача
    const cover = box(w + 0.2, h + 0.1, 0.09, solid("#7a4426", art("cover", 900, 520, (c) => {
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 900, 520);
      c.strokeStyle = "rgba(20,8,4,.8)";
      c.lineWidth = 12;
      c.strokeRect(22, 22, 856, 476);
      c.fillStyle = "rgba(30,12,6,.75)";
      for (const x of [180, 660]) c.fillRect(x, 0, 60, 520);
      // Наклейки з місць, куди краще не їхати
      const tag = (x: number, yy: number, r: number, col: string, text: string) => {
        c.save();
        c.translate(x, yy);
        c.rotate(r);
        c.fillStyle = col;
        c.fillRect(-100, -44, 200, 88);
        c.fillStyle = "#1a1210";
        c.font = "700 40px Georgia, serif";
        c.textAlign = "center";
        c.fillText(text, 0, 14);
        c.restore();
      };
      tag(420, 160, -0.12, "#ecd9a8", "Нікуди");
      tag(520, 330, 0.09, "#e5a08c", "і назад");
      tag(96, 400, 0.2, "#bcd3c4", "Імла");
    })), 0, h / 2, 0);
    this.lid.position.set(0, y - h / 2, 0.2);
    this.lid.add(cover);
    s.add(this.lid);
    for (let i = 0; i < 12; i++) {
      const m = cut(art("nothing", 8, 8, () => {}), 0.74, 0.74);
      m.position.set(spread(i % 4, 4, 1.08) + (seed(i + 2) - 0.5) * 0.14, y + (1 - Math.floor(i / 4)) * 0.8 + (seed(i + 9) - 0.5) * 0.06, -0.2);
      m.rotation.z = (seed(i + 17) - 0.5) * 0.34;
      m.visible = false;
      this.things.push(m);
      this.shown.push(-1);
      s.add(m);
    }
    this.halo.position.z = -0.1;
    s.add(this.halo);
    this.lamps.forEach((l, i) => {
      l.root.position.set(i ? -3.2 : 0.6, 4.05, 1.5);
      s.add(l.root);
    });
    s.add(new THREE.HemisphereLight("#a8c4b8", "#4a3028", 1.45));
    this.boss.root.position.set(1.6, 1.42, -0.95);
    s.add(this.boss.root);
    this.cast = new Cast(s, g, guests, g.who);
    this.pos.set(0, 2, 8.2);
    this.look.set(0, 1.86, 0);
  }
  private put(i: number, item: number) {
    if (this.shown[i] === item) return;
    this.shown[i] = item;
    const m = this.things[i];
    m.visible = item >= 0;
    if (item < 0) return;
    const mat = m.material as THREE.MeshLambertMaterial;
    mat.map = art(`thing-${item}`, 200, 200, (c) => drawThing(c, item));
    mat.needsUpdate = true;
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "case");
    const over = g.phase === "verdict";
    for (const l of this.lamps) l.update(t, dt);
    // Відкрито, поки дивляться; між показом і питанням — ляск
    const want = over ? (b.k > 0.5 && g.dead.length ? 0 : 1) : v.step === "show" ? (b.k < 0.04 || b.k > 0.95 ? 0 : 1) : v.step === "ask" ? (b.k < 0.05 ? 0 : 1) : b.k > 0.9 && v.round < v.of ? 0 : 1;
    const was = this.open;
    this.open = damp(this.open, want, want ? 7 : 13, dt);
    if (was > 0.12 && this.open <= 0.12) {
      this.st.sound("slam");
      this.st.shake = 0.05;
    }
    if (was < 0.1 && this.open >= 0.1) this.st.sound("door");
    this.lid.rotation.x = this.open * 1.75;
    // Речі міняємо лише під кришкою
    if (this.open < 0.3 || v.step !== "ask" || this.first(`a${v.round}`)) for (let i = 0; i < 12; i++) this.put(i, over ? -1 : v.gone && v.gone.slot === i ? v.gone.item : (v.items[i] ?? -1));
    const told = !!v.gone && !over;
    if (told) {
      const m = this.things[v.gone!.slot];
      m.scale.setScalar(1.18 + Math.sin(t * 9) * 0.08);
      m.position.z = 0.05;
      this.halo.position.set(m.position.x, m.position.y, -0.1);
      if (this.first(`g${v.round}`)) this.st.sound("laugh");
    } else
      for (const m of this.things) {
        m.scale.setScalar(1);
        m.position.z = -0.2;
      }
    fade(this.halo, damp((this.halo.material as THREE.MeshBasicMaterial).opacity, told ? 0.85 : 0, 8, dt));
    this.boss.update(t, 0.6);
    this.boss.root.position.x = 1.5 + Math.sin(t * 0.3) * 0.35;
    const n = g.who.length;
    const left = Math.ceil(n / 2);
    g.who.forEach((id, i) => {
      const a = this.cast.get(id);
      const side = i < left ? -1 : 1;
      const [j, m] = i < left ? [i, left] : [i - left, n - left];
      const x = side * (2.95 + (m > 1 ? j * Math.min(0.62, 1.1 / (m - 1)) : 0.35));
      const z = 0.55 + (j % 2) * 0.55;
      const lost = over && g.dead.includes(id);
      a.dress("stand", lost ? "fear" : "calm");
      a.root.scale.setScalar(0.8);
      a.root.position.set(x, 0, z);
      a.root.rotation.z = 0;
      a.idle(t);
      if (lost) {
        // Складає навпіл і — у валізу
        const f = ease(clamp((b.k - 0.14 - g.dead.indexOf(id) * 0.03) / 0.32));
        a.root.position.set(lerp(x, side * 0.7, f), Math.sin(f * 3.14) * 1 + f * 1.25, lerp(z, -0.18, f));
        a.root.rotation.z = side * f * 5.4;
        a.root.scale.setScalar(0.8 * (1 - f * 0.68));
        a.root.visible = b.k < 0.56;
        if (f > 0 && this.first(`d${id}`)) this.st.sound("scream");
        if (f > 0.75) return;
      }
      this.st.place(id, a.crown(this.at).add(new V(0, m > 2 && j % 2 ? 0.16 : -0.14, 0)));
    });
    if (over && g.dead.length && b.k > 0.58) this.lid.position.x = Math.sin(t * 34) * 0.02 * clamp(1 - (b.k - 0.58) * 5);
    this.dread = damp(this.dread, told ? 0.3 : over && g.dead.length ? 0.45 : 0.06, 3, dt);
  }
}

// ---------- Гості: тримати двері ----------

export class PushPiece extends Piece {
  private cast: Cast;
  private xs: number[];
  private leafs: THREE.Group[] = [];
  private guests: Actor[] = [];
  private fingers: THREE.Mesh[] = [];
  private gap: number[] = [];
  private lamps = [new Lamp(1, 10, "#ffb45c", true, 9), new Lamp(6, 10, "#ffb45c", false, 9)];
  private red = new THREE.PointLight("#ff2a18", 0, 6, 1.2);
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    const n = g.who.length;
    const pitch = n > 5 ? 1.24 : 1.7;
    this.xs = g.who.map((_, i) => spread(i, n, pitch));
    s.add(flat(16, 4, bare("#0a0203"), 0, 1.6, -1.7));
    s.add(wallWithHoles(this.xs, 0.98, 0.02, 2.2, 3.8, 8, solid("#33403f"), paperMat("#6a4a4a", 18, 4), solid("#7d6532")));
    const floor = flat(16, 5, woodMat("#3a2a22", 10, 3), 0, 0, 2.4);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    this.lamps.forEach((l, i) => {
      l.root.position.set(i ? 2.3 : -2.3, 3.55, 1.6);
      s.add(l.root);
    });
    s.add(new THREE.HemisphereLight("#9ab4ac", "#2a1a18", 0.85), this.red);
    const wood = art("cabin", 420, 940, (c) => {
      c.fillStyle = "#33505a";
      c.fillRect(0, 0, 420, 940);
      c.strokeStyle = "#0a1216";
      c.lineWidth = 16;
      c.strokeRect(8, 8, 404, 924);
      c.lineWidth = 9;
      c.strokeRect(54, 70, 312, 360);
      c.strokeRect(54, 520, 312, 350);
      c.fillStyle = "#223840";
      c.fillRect(64, 80, 292, 340);
      c.fillRect(64, 530, 292, 330);
      // Сліди від нігтів
      c.strokeStyle = "#8fa6a4";
      c.lineWidth = 6;
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.moveTo(220 + i * 26, 130 + i * 8);
        c.quadraticCurveTo(200 + i * 26, 230, 214 + i * 24, 320 + (i % 2) * 40);
        c.stroke();
      }
      c.fillStyle = "#d2a545";
      c.fillRect(340, 455, 34, 60);
    });
    const grip = art("grip", 160, 300, (c) => {
      c.strokeStyle = INK;
      c.lineWidth = 8;
      c.lineJoin = "round";
      for (let i = 0; i < 4; i++) {
        c.fillStyle = "#c9c3ad";
        c.beginPath();
        c.moveTo(156, 26 + i * 62);
        c.quadraticCurveTo(60, 14 + i * 62, 14, 40 + i * 62 + (i % 2) * 10);
        c.quadraticCurveTo(8, 60 + i * 62, 30, 62 + i * 62);
        c.quadraticCurveTo(90, 48 + i * 62, 156, 64 + i * 62);
        c.fill();
        c.stroke();
        c.fillStyle = "#3a1518";
        c.beginPath();
        c.ellipse(20, 50 + i * 62 + (i % 2) * 6, 13, 7, -0.4, 0, 7);
        c.fill();
      }
    });
    const crowd: WgLook[] = [
      { hat: 0, beard: 0, glasses: false, scarf: false, item: 0, coat: 3 },
      { hat: 4, beard: 2, glasses: false, scarf: true, item: 0, coat: 1 },
      { hat: 7, beard: 0, glasses: true, scarf: false, item: 0, coat: 4 },
      { hat: 2, beard: 0, glasses: false, scarf: false, item: 0, coat: 2 },
    ];
    this.xs.forEach((x, i) => {
      const who = new Actor(crowd[i % 4], undefined, i + 9);
      who.dress("stand", "grin");
      who.tone("#e06a50");
      who.root.position.set(x + 0.12, 0, -0.75);
      who.root.scale.setScalar(1.02);
      s.add(who.root);
      this.guests.push(who);
      const hinge = new THREE.Group();
      hinge.position.set(x - 0.48, 0, 0.05);
      const leaf = flat(0.96, 2.16, solid("#ffffff", wood), 0.48, 1.1, 0);
      (leaf.material as THREE.Material).side = THREE.DoubleSide;
      leaf.castShadow = true;
      const f = cut(grip, 0.3, 0.56);
      f.position.set(0.86, 1.5, 0.03);
      hinge.add(leaf, f);
      s.add(hinge);
      this.leafs.push(hinge);
      this.fingers.push(f);
      this.gap.push(0.12);
    });
    this.cast = new Cast(s, g, guests, g.who);
    this.pos.set(0, 1.4, Math.max(6.2, (pitch * n + 0.8) / 1.147));
    this.look.set(0, 1.45, 0);
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "push");
    const over = g.phase === "verdict";
    for (const l of this.lamps) l.update(t, dt);
    if (!over && v.surge && this.first(`s${Math.floor(t)}`)) {
      this.st.sound("knock");
      this.st.shake = 0.07;
    }
    let worst = 0;
    g.who.forEach((id, i) => {
      const a = this.cast.get(id);
      const lost = over && g.dead.includes(id);
      const f = lost ? ease(clamp((b.k - 0.2) / 0.3)) : 0;
      const shut = lost ? clamp((b.k - 0.56) / 0.05) : 0;
      this.gap[i] = damp(this.gap[i], over ? (lost ? 1.9 * (1 - shut) : 0) : (v.gap[id] ?? 0), over ? 9 : 7, dt);
      const q = this.gap[i];
      if (q > this.gap[worst]) worst = i;
      const jolt = !over && v.surge ? Math.sin(t * 52 + i) * 0.03 : 0;
      this.leafs[i].rotation.y = -(q * 0.95 + jolt + Math.abs(Math.sin(t * 2.6 + i * 2)) * 0.03 * (over ? 0 : 1));
      this.fingers[i].visible = q > 0.1;
      const it = this.guests[i];
      it.idle(t * 1.6, 2);
      it.root.position.x = this.xs[i] + 0.2 - q * 0.12;
      it.root.position.z = lerp(-0.75, -0.3, clamp(q)) + (lost ? Math.sin(clamp((b.k - 0.1) / 0.4) * 3.14) * 0.6 : 0);
      a.dress("stand", lost || q > 0.45 || (v.surge && !over) ? "fear" : "calm");
      a.root.scale.setScalar(0.92);
      const strain = over ? 0 : 1;
      a.root.position.set(this.xs[i] + 0.1 + q * 0.12 * strain, 0, 0.42 + q * 0.75 * strain);
      a.root.rotation.z = 0;
      a.lean = (0.05 + q * 0.13) * strain;
      a.puppet.position.x = strain * Math.sin(t * 27 + i * 3) * (0.004 + q * 0.014);
      a.idle(t, 1);
      if (lost) {
        if (b.k > 0.05 && this.first(`o${id}`)) {
          this.st.sound("door");
          this.st.sound("laugh");
        }
        if (f > 0 && this.first(`d${id}`)) {
          this.st.sound("scream");
          this.st.shake = 0.1;
        }
        a.root.position.set(this.xs[i] + 0.1 - f * 0.1, f * 0.12, lerp(0.42, -1.1, f));
        a.root.scale.setScalar(0.92 * (1 - f * 0.25));
        if (shut > 0 && this.first(`x${id}`)) this.st.sound("slam");
        a.root.visible = shut < 0.5;
        if (f > 0.7) return;
      }
      this.st.place(id, a.crown(this.at));
    });
    const top = this.gap[worst] ?? 0;
    this.red.position.set(this.xs[worst] ?? 0, 1.5, 0.15);
    this.red.intensity = damp(this.red.intensity, clamp(top) * 6, 6, dt);
    if (!over && top > 0.6 && beatOf(t, dt, 2.4)) this.st.sound("heart");
    this.dread = damp(this.dread, over ? (g.dead.length ? 0.5 : 0) : clamp(top - 0.35) * 0.9, 3, dt);
    this.pos.x = Math.sin(t * 0.15) * 0.2;
  }
}

// ---------- Табло: переплутані літери ----------

const SLOTS = 7;
const ABC = "АБВГДЕЖЗИКЛМНОПРСТУХЦЧШ";
const flap = (c: string, tone: string) =>
  art(`flap-${c}-${tone}`, 160, 220, (g) => {
    g.fillStyle = "#10161a";
    g.fillRect(0, 0, 160, 220);
    g.fillStyle = "#1c262b";
    g.fillRect(6, 6, 148, 100);
    g.fillStyle = tone;
    g.font = '400 176px "Yeseva One", Georgia, serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(c.toUpperCase(), 80, 118, 140);
    g.fillStyle = "#05080a";
    g.fillRect(0, 107, 160, 7);
  });

export class BoardPiece extends Piece {
  private night = new Night(30, 11, -8, { poles: false, moon: [5.6, 5.2] });
  private mist = new Mist(12, 20, 1.2, "#8fb0aa", 0.18, [-0.8, 2.6], 0.2);
  private cast: Cast;
  private boss = new Conductor(1);
  private flaps: { m: THREE.Mesh; now: string; want: string; tone: string; k: number; spins: number; wait: number }[] = [];
  private lamp = new THREE.PointLight("#ffd08a", 9, 10, 1.3);
  private shown = "";
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.fog = new THREE.Fog("#16292d", 7, 24);
    s.add(this.night.group, this.mist.group);
    const iron = solid("#26343a");
    s.add(box(30, 0.5, 5, woodMat("#4a5a58", 14, 2), 0, -0.25, 1.4));
    for (const x of [-3.1, 3.1]) s.add(box(0.13, 3.9, 0.13, iron, x, 1.95, -0.5));
    s.add(box(6.6, 1.62, 0.26, iron, 0, 2.72, -0.5), box(6.75, 0.09, 0.4, solid("#8a6a34"), 0, 3.57, -0.45), box(6.75, 0.09, 0.4, solid("#8a6a34"), 0, 1.88, -0.45));
    const title = flat(3.2, 0.26, new THREE.MeshBasicMaterial({ transparent: true, fog: false, map: art("board-title", 640, 52, (c) => {
      c.fillStyle = "#e9b23c";
      c.font = "700 40px Georgia, serif";
      c.textAlign = "center";
      c.fillText("НАСТУПНА СТАНЦІЯ", 320, 40);
    }) }), 0, 3.36, -0.35);
    title.receiveShadow = false;
    s.add(title);
    for (let i = 0; i < SLOTS; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.12), new THREE.MeshBasicMaterial({ map: flap(" ", "#f0c860"), fog: false }));
      m.position.set(spread(i, SLOTS, 0.88), 2.6, -0.34);
      s.add(m);
      this.flaps.push({ m, now: " ", want: " ", tone: "#f0c860", k: 0, spins: 0, wait: 0 });
    }
    this.lamp.position.set(0, 2.1, 1.6);
    s.add(this.lamp, new THREE.HemisphereLight("#9cc6c0", "#1c2526", 1.5));
    this.boss.root.position.set(-3.95, 0, -0.3);
    s.add(this.boss.root);
    this.cast = new Cast(s, g, guests, g.who);
    this.pos.set(0, 1.65, 8);
    this.look.set(0, 1.78, 0);
  }
  /** Перегорнути табло на новий напис: по центру, з ривками */
  private write(text: string, tone: string, spins: number) {
    if (this.shown === text + tone) return;
    this.shown = text + tone;
    const from = Math.floor((SLOTS - text.length) / 2);
    this.flaps.forEach((f, i) => {
      f.want = text[i - from] ?? " ";
      f.tone = tone;
      f.spins = f.want === " " && f.now === " " ? 0 : spins + (i % 3);
      f.wait = i * 0.05;
    });
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "board");
    const over = g.phase === "verdict";
    this.night.update(dt, 0.02);
    this.mist.update(t, dt);
    this.boss.update(t, 0.8);
    if (over) this.write(b.k < 0.12 ? "" : g.dead.length ? "кінець" : "далі", g.dead.length ? "#ff5a3a" : "#f0c860", 4);
    else if (v.word) this.write(v.word, "#8fe0a0", 1);
    else this.write(v.letters.join(""), "#f0c860", 4);
    let flip = false;
    for (const f of this.flaps) {
      const mat = f.m.material as THREE.MeshBasicMaterial;
      if (f.wait > 0) {
        f.wait -= dt;
        continue;
      }
      if (f.spins > 0 || f.now !== f.want) {
        f.k += dt * 11;
        if (f.k >= 1) {
          f.k = 0;
          f.spins--;
          f.now = f.spins > 0 ? ABC[Math.floor(Math.random() * ABC.length)] : f.want;
          flip = true;
        }
      } else f.k = 0;
      mat.map = flap(f.now, f.tone);
      f.m.scale.y = 1 - Math.sin(f.k * 3.14) * 0.85;
      // Стара лампа всередині то тьмяніє, то ні
      mat.color.setScalar(Math.sin(t * 2.3 + f.m.position.x * 5) > 0.985 ? 0.55 : 1);
    }
    if (flip && this.first(`k${Math.floor(t * 9)}`)) this.st.sound("flicker");
    if (v.word && !over && this.first(`w${v.round}`)) this.st.sound("lamp", 3);
    const n = g.who.length;
    g.who.forEach((id, i) => {
      const a = this.cast.get(id);
      const lost = over && g.dead.includes(id);
      const x = spread(i, n, Math.min(1.25, 7.2 / n));
      const f = lost ? ease(clamp((b.k - 0.28) / 0.34)) : 0;
      const ok = v.got.includes(id) && !over;
      a.dress(f > 0.5 ? "ghost" : "stand", f > 0.5 ? "ghost" : lost ? "fear" : "calm");
      a.root.scale.setScalar(0.72);
      a.root.position.set(x + (lost ? 0 : f), ok ? Math.abs(Math.sin(t * 5 + i)) * 0.04 : 0, 1.15 - f * 2.4);
      a.fade(f > 0.5 ? clamp((1 - f) * 1.6) : 1);
      a.idle(t);
      if (f > 0 && this.first(`d${id}`)) {
        this.st.sound("wind");
        this.st.sound("poof");
      }
      if (f < 0.7) this.st.place(id, a.crown(this.at).add(new V(0, -0.18, 0)));
    });
    this.boss.root.position.x = damp(this.boss.root.position.x, over && g.dead.length ? -3.6 : -3.95, 1.5, dt);
    this.dread = damp(this.dread, over && g.dead.length ? 0.45 : 0.04, 2, dt);
  }
}

// ---------- Портрети: не дати дивитись ----------

export class FacesPiece extends Piece {
  private frames: { pic: THREE.Mesh; root: THREE.Group; mood: string; halo: THREE.Mesh; eyes: THREE.Mesh[] }[] = [];
  private cast: Cast;
  private lamps = [new Lamp(1, 12, "#ffb45c", true, 9), new Lamp(3, 12, "#ffb45c", false, 9)];
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.add(flat(16, 6, paperMat("#6a2f36", 20, 8), 0, 2, 0), box(16, 0.7, 0.12, woodMat("#5b3a28", 12, 0.5), 0, 0.02, 0.05));
    const rim = art("frame", 420, 440, (c) => {
      c.fillStyle = "#c2913a";
      c.strokeStyle = INK;
      c.lineWidth = 9;
      c.beginPath();
      c.roundRect(6, 6, 408, 428, 26);
      c.roundRect(52, 52, 316, 336, 14);
      c.fill("evenodd");
      c.stroke();
      c.fillStyle = "#7d5a20";
      for (let i = 0; i < 9; i++)
        for (const [x, y] of [[40 + i * 42.5, 29], [40 + i * 42.5, 411], [29, 40 + i * 45], [391, 40 + i * 45]]) {
          c.beginPath();
          c.arc(x, y, 9, 0, 7);
          c.fill();
        }
    });
    for (let i = 0; i < 6; i++) {
      const root = new THREE.Group();
      root.position.set(spread(i % 3, 3, 2.15), i < 3 ? 2.72 : 1.43, 0.06);
      const pic = flat(1.12, 1.18, new THREE.MeshLambertMaterial(), 0, 0, 0);
      const edge = cut(rim, 1.42, 1.48);
      edge.position.z = 0.05;
      const halo = glow("#ff3a20", 2.2, 0);
      halo.position.z = 0.12;
      root.add(pic, edge, halo);
      root.scale.setScalar(0.85);
      // Очі світяться, коли розплющені
      const eyes = [-0.056, 0.058].map((x) => {
        const e = glow("#ff5a30", 0.2, 0);
        e.position.set(x, 0.112, 0.08);
        root.add(e);
        return e;
      });
      s.add(root);
      this.frames.push({ pic, root, mood: "", halo, eyes });
    }
    this.lamps.forEach((l, i) => {
      l.root.position.set(i ? 2.9 : -2.9, 4.2, 1.7);
      s.add(l.root);
    });
    s.add(new THREE.HemisphereLight("#c4c8b8", "#4a2a26", 1.6));
    this.cast = new Cast(s, g, guests, g.who);
    this.pos.set(0, 1.82, 7.6);
    this.look.set(0, 1.72, 0);
  }
  private paint(i: number, look: WgLook, mood: Mood, color?: string) {
    const key = `${JSON.stringify(look)}${mood}${color ?? ""}`;
    const f = this.frames[i];
    if (f.mood === key) return;
    f.mood = key;
    const mat = f.pic.material as THREE.MeshLambertMaterial;
    mat.map = art(`pt-${key}`, 400, 420, (c) => {
      const gr = c.createRadialGradient(200, 160, 30, 200, 200, 300);
      gr.addColorStop(0, "#5a6a58");
      gr.addColorStop(1, "#141c1a");
      c.fillStyle = gr;
      c.fillRect(0, 0, 400, 420);
      c.translate(20, 26);
      c.scale(0.9, 0.9);
      drawFigure(c, look, coatOf(look, color), "stand", mood);
    });
    mat.needsUpdate = true;
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "faces");
    const over = g.phase === "verdict";
    for (const l of this.lamps) l.update(t, dt);
    const slot = [1, 4, 0, 5, 2, 3];
    const hung = new Map<number, string>();
    if (over && b.k > 0.42) g.dead.forEach((id, j) => j < 6 && hung.set(slot[j], id));
    this.frames.forEach((f, i) => {
      const on = !over && v.open?.i === i ? v.open : null;
      const who = hung.get(i);
      if (who) this.paint(i, wgPassenger(g.order.indexOf(who)), "fear", b.guests.find((x) => x.id === who)?.color);
      else this.paint(i, v.looks[i], over && g.dead.length ? "grin" : on ? (on.wink ? "wink" : "fear") : "sleep");
      f.root.rotation.z = Math.sin(t * 1.2 + i * 1.9) * 0.012 + (on && !on.wink ? Math.sin(t * 40) * 0.012 : 0);
      f.root.position.z = damp(f.root.position.z, on ? 0.2 : 0.06, 14, dt);
      fade(f.halo, damp((f.halo.material as THREE.MeshBasicMaterial).opacity, on && !on.wink ? 0.26 : who ? 0.2 : 0, 14, dt));
      for (const e of f.eyes) fade(e, on && !on.wink ? 0.8 + Math.sin(t * 20) * 0.2 : 0);
      if (on && this.first(`o${on.n}`)) this.st.sound(on.wink ? "squeak" : "knock", 1.4);
      this.st.place(`f${i}`, this.at.set(f.root.position.x - 0.78, f.root.position.y - 0.62, 0.2));
    });
    if (hung.size && this.first("hung")) {
      this.st.sound("slam");
      this.st.sound("laugh");
      this.st.shake = 0.08;
    }
    const n = g.who.length;
    g.who.forEach((id, i) => {
      const a = this.cast.get(id);
      const lost = over && g.dead.includes(id);
      const f = lost ? ease(clamp((b.k - 0.14) / 0.28)) : 0;
      const x = spread(i, n, Math.min(1.35, 6.8 / n));
      a.dress("stand", lost || (v.open && !v.open.wink && !over) ? "fear" : "calm");
      a.root.scale.setScalar(0.8 * (1 - f * 0.45));
      const home = this.frames[slot[Math.min(5, Math.max(0, g.dead.indexOf(id)))]].root.position;
      a.root.position.set(lerp(x, home.x, f), lerp(-0.72, home.y - 0.6, f), lerp(1.7, 0.3, f));
      a.root.visible = f < 1;
      a.idle(t);
      if (f > 0 && this.first(`d${id}`)) this.st.sound("scream");
      if (f < 0.6) this.st.place(id, a.crown(this.at).add(new V(0, -0.1, 0)));
    });
    this.dread = damp(this.dread, over ? (g.dead.length ? 0.45 : 0) : v.open && !v.open.wink ? 0.35 : 0.05, 7, dt);
  }
}
