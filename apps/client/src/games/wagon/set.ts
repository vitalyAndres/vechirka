import * as THREE from "three";
import { Actor, Conductor, art, bare, beam, box, damp, flat, flick, glow, seed, solid, type Guest } from "./theatre";
import type { WgPublic } from "@vechirka/shared";

/** Декорації, спільні для багатьох сцен */

type G = CanvasRenderingContext2D;
const tooth = (g: G, x: number, y: number, w: number, h: number) => {
  g.beginPath();
  g.moveTo(x - w / 2, y);
  for (let i = 0; i < 6; i++) {
    const k = i / 6;
    g.lineTo(x - (w / 2) * (1 - k) + w * 0.07, y - h * (k + 0.1));
    g.lineTo(x - (w / 2) * (1 - k - 0.05), y - h * (k + 0.1));
  }
  g.lineTo(x, y - h);
  for (let i = 5; i >= 0; i--) {
    const k = i / 6;
    g.lineTo(x + (w / 2) * (1 - k - 0.05), y - h * (k + 0.1));
    g.lineTo(x + (w / 2) * (1 - k) - w * 0.07, y - h * (k + 0.1));
  }
  g.lineTo(x + w / 2, y);
  g.fill();
};

export const wood = () =>
  art("wood", 512, 512, (g) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = `rgba(60,40,30,${0.1 + seed(i) * 0.22})`;
      g.fillRect(i * 64, 0, 64, 512);
      g.fillStyle = "rgba(10,8,8,.85)";
      g.fillRect(i * 64, 0, 5, 512);
      g.strokeStyle = "rgba(30,20,16,.4)";
      g.lineWidth = 2;
      for (let k = 0; k < 5; k++) {
        const x = i * 64 + 12 + seed(i * 9 + k) * 44;
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + 8, 160, x - 8, 340, x + 4, 512);
        g.stroke();
      }
    }
  }, true);
export const paper = () =>
  art("paper", 256, 256, (g) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = "rgba(20,30,34,.55)";
    // Дамаський візерунок, у якому стільки ж очей, скільки й квітів
    for (const [x, y] of [[64, 64], [192, 192]]) {
      g.beginPath();
      g.moveTo(x, y - 52);
      g.bezierCurveTo(x + 40, y - 20, x + 40, y + 20, x, y + 52);
      g.bezierCurveTo(x - 40, y + 20, x - 40, y - 20, x, y - 52);
      g.fill();
      g.fillStyle = "#fff";
      g.beginPath();
      g.ellipse(x, y, 18, 10, 0, 0, 7);
      g.fill();
      g.fillStyle = "rgba(20,30,34,.8)";
      g.beginPath();
      g.arc(x, y, 6, 0, 7);
      g.fill();
      g.fillStyle = "rgba(20,30,34,.55)";
    }
    for (const [x, y] of [[192, 64], [64, 192]]) for (let i = 0; i < 5; i++) {
      g.save();
      g.translate(x, y);
      g.rotate((i * 6.283) / 5);
      g.beginPath();
      g.ellipse(0, -20, 8, 18, 0, 0, 7);
      g.fill();
      g.restore();
    }
  }, true);
const tex = (t: THREE.Texture, x: number, y: number) => {
  const c = t.clone();
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(x, y);
  c.needsUpdate = true;
  return c;
};
export const woodMat = (color: string, x = 1, y = 1) => solid(color, tex(wood(), x, y));
export const paperMat = (color: string, x = 1, y = 1) => solid(color, tex(paper(), x, y));

/** Ніч за вікном: місяць, пагорби, ялини, стовпи. Усе їде назад */
export class Night {
  readonly group = new THREE.Group();
  private layers: { t: THREE.Texture; v: number }[] = [];
  private poles: THREE.Mesh[] = [];
  readonly moon: THREE.Mesh;
  constructor(private w = 26, private h = 9, z = -7, o: { moon?: [number, number]; poles?: boolean; tint?: string; dawn?: boolean } = {}) {
    const sky = art(o.dawn ? "dawn" : "sky", 1024, 512, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 512);
      const c = o.dawn ? ["#274252", "#b0705a", "#ffc27a"] : ["#0b1a26", "#1d4048", "#4d7672"];
      gr.addColorStop(0, c[0]);
      gr.addColorStop(0.5, c[1]);
      gr.addColorStop(o.dawn ? 0.75 : 1, c[2]);
      g.fillStyle = gr;
      g.fillRect(0, 0, 1024, 512);
      g.fillStyle = "#e8f0e0";
      for (let i = 0; i < 90; i++) {
        g.globalAlpha = 0.3 + seed(i) * 0.6;
        g.fillRect(seed(i + 200) * 1024, seed(i + 400) * 260, 2 + seed(i + 9) * 2, 2 + seed(i + 9) * 2);
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 18; i++) {
        g.fillStyle = "rgba(10,22,30,.28)";
        g.beginPath();
        g.ellipse(seed(i + 31) * 1024, 90 + seed(i + 77) * 240, 90 + seed(i) * 180, 9 + seed(i + 5) * 20, 0, 0, 7);
        g.fill();
      }
    });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, h * 1.3), new THREE.MeshBasicMaterial({ map: sky, color: o.tint ?? "#8fa3a6", fog: false }));
    back.position.set(0, h * 0.3, z - 5);
    this.group.add(back);
    this.moon = glow("#f2ecd0", 1.6, 0.9);
    const [mx, my] = o.moon ?? [w * 0.16, h * 0.52];
    this.moon.position.set(mx, my, z - 4.6);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.36, 32), new THREE.MeshBasicMaterial({ color: "#f6efd6", fog: false }));
    disc.position.set(mx, my, z - 4.5);
    this.group.add(this.moon, disc);
    const line = (key: string, color: string, n: number, hh: number, y0: number) =>
      art(key, 2048, 256, (g) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, 256);
        for (let i = 0; i <= 64; i++) g.lineTo(i * 32, y0 + Math.sin((i / 64) * 6.283 * 3) * 14 + Math.sin((i / 64) * 6.283 * 7) * 7);
        g.lineTo(2048, 256);
        g.fill();
        for (let i = 0; i < n; i++) {
          const s = hh * (0.55 + seed(i + n) * 0.7);
          const x = 40 + ((i + seed(i * 3)) / n) * 1968;
          if (seed(i + 71) > 0.88) {
            // Хата, де хтось не спить
            g.fillRect(x - 26, y0 - 22, 52, 50);
            g.beginPath();
            g.moveTo(x - 34, y0 - 20);
            g.lineTo(x, y0 - 50);
            g.lineTo(x + 34, y0 - 20);
            g.fill();
            g.fillStyle = "#f0a63a";
            g.fillRect(x - 6, y0 - 10, 13, 15);
            g.fillStyle = color;
          } else tooth(g, x, y0 + 26, s * 0.42, s);
        }
      }, true);
    const add = (t: THREE.Texture, v: number, zz: number, hh: number, y: number, rep: number) => {
      const c = tex(t, rep, 1);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.15, hh), new THREE.MeshBasicMaterial({ map: c, transparent: true, fog: false, depthWrite: false }));
      m.position.set(0, y, zz);
      this.group.add(m);
      this.layers.push({ t: c, v });
    };
    add(line("far", "#22464b", 60, 70, 120), 0.012, z - 3, h * 0.3, h * 0.12, 1);
    add(line("mid", "#13292f", 40, 120, 150), 0.045, z - 1.5, h * 0.36, h * 0.06, 1);
    add(line("near", "#070d12", 22, 190, 200), 0.17, z, h * 0.42, 0, 1);
    if (o.poles !== false)
      for (let i = 0; i < 2; i++) {
        const p = flat(0.09, h, bare("#04070b"), i * w * 0.5, h * 0.2, z + 1.4);
        p.add(flat(0.9, 0.07, bare("#04070b"), 0, h * 0.27, 0), flat(0.7, 0.07, bare("#04070b"), 0, h * 0.22, 0));
        this.group.add(p);
        this.poles.push(p);
      }
  }
  /** speed: 1 — звичайний хід */
  update(dt: number, speed = 1) {
    for (const l of this.layers) l.t.offset.x = (l.t.offset.x + l.v * dt * speed) % 1;
    for (const p of this.poles) {
      p.position.x -= dt * speed * 9;
      if (p.position.x < -this.w * 0.6) p.position.x += this.w * 1.2;
    }
  }
}

/** Лампа під стелею: гойдається й деколи блимає */
export class Lamp {
  readonly root = new THREE.Group();
  readonly light: THREE.PointLight;
  private halo: THREE.Mesh;
  private ray: THREE.Mesh;
  on = 1;
  private now = 1;
  constructor(private n: number, private power = 4, color = "#ffb45c", shadow = false, reach = 7) {
    this.root.add(box(0.012, 0.22, 0.012, bare("#0a0d13"), 0, -0.11, 0));
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 16, 1, true), solid("#3a4a4c"));
    cap.position.y = -0.24;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), bare("#fff0c8"));
    bulb.position.y = -0.31;
    this.halo = glow(color, 1.1, 0.6);
    this.halo.position.y = -0.31;
    this.ray = beam(color, 0.2, 1.7, 1.9, 0.16);
    this.ray.position.y = -0.3;
    this.light = new THREE.PointLight(color, power, reach, 1.5);
    this.light.position.set(0, -0.42, 0.1);
    if (shadow) {
      this.light.castShadow = true;
      this.light.shadow.mapSize.set(512, 512);
      this.light.shadow.bias = -0.004;
      this.light.shadow.radius = 3;
    }
    this.root.add(cap, bulb, this.halo, this.ray, this.light);
  }
  update(t: number, dt: number) {
    this.root.rotation.z = Math.sin(t * 1.9 + this.n * 0.4) * 0.07;
    this.now = damp(this.now, this.on, 9, dt);
    const f = flick(t, this.n) * this.now;
    this.light.intensity = this.power * f;
    (this.halo.material as THREE.MeshBasicMaterial).opacity = 0.6 * f;
    (this.ray.material as THREE.MeshBasicMaterial).opacity = 0.16 * f;
  }
}

/** Усі гравці як актори */
export class Cast {
  readonly of = new Map<string, Actor>();
  constructor(scene: THREE.Object3D, g: WgPublic, guests: Guest[], ids = g.order) {
    for (const id of ids) {
      const i = g.order.indexOf(id);
      const a = Actor.of(i, guests.find((x) => x.id === id)?.color ?? "#777777");
      this.of.set(id, a);
      scene.add(a.root);
    }
  }
  get(id: string) {
    return this.of.get(id)!;
  }
}
/** Рівномірно розставити n місць навколо нуля */
export const spread = (i: number, n: number, pitch: number) => (i - (n - 1) / 2) * pitch;

/** Стіна з прорізами: вікна заввишки y0…y1 */
export function wallWithHoles(xs: number[], hole: number, y0: number, y1: number, top: number, half: number, below: THREE.Material, above: THREE.Material, frame: THREE.Material, z = 0) {
  const g = new THREE.Group();
  const d = 0.12;
  g.add(box(half * 2, y0, d, below, 0, y0 / 2, z));
  g.add(box(half * 2, top - y1, d, above, 0, (top + y1) / 2, z));
  const edges = [-half, ...xs.flatMap((x) => [x - hole / 2, x + hole / 2]), half];
  for (let i = 0; i < edges.length; i += 2) {
    const w = edges[i + 1] - edges[i];
    if (w > 0.01) g.add(box(w, y1 - y0, d, above, (edges[i] + edges[i + 1]) / 2, (y0 + y1) / 2, z));
  }
  for (const x of xs) {
    g.add(box(hole + 0.1, 0.05, 0.2, frame, x, y0, z + 0.03), box(hole + 0.1, 0.05, 0.17, frame, x, y1, z + 0.02));
    for (const s of [-1, 1]) g.add(box(0.05, y1 - y0, 0.17, frame, x + (s * hole) / 2, (y0 + y1) / 2, z + 0.02));
  }
  return g;
}
export { Conductor };
