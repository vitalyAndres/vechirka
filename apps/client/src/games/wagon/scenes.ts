import * as THREE from "three";
import { WG_TRAIN, type WgPublic } from "@vechirka/shared";
import { Actor, Conductor, Mist, Piece, Theatre, bare, box, clamp, damp, ease, flat, glow, lerp, seed, solid, art, cut, type Beat, type Guest } from "./theatre";
import { Cast, Lamp, Night, paperMat, spread, wallWithHoles, woodMat } from "./set";
import { drawConductor } from "./draw";

const V = THREE.Vector3;

// ---------- Купе: питання й відповідь ----------

export class Compartment extends Piece {
  private cast: Cast;
  private night = new Night(24, 8, -6);
  private lamps: Lamp[] = [];
  private seats: number[] = [];
  private stalker: Conductor;
  private red: THREE.PointLight;
  private lampOut = 0;
  private d: number;
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const n = g.order.length;
    const pitch = clamp(7.2 / n, 0.98, 1.45);
    this.seats = g.order.map((_, i) => spread(i, n, pitch));
    const half = 7;
    const s = this.scene;
    s.add(this.night.group);
    const extra = [];
    for (let x = this.seats[n - 1] + pitch; x < half - 0.5; x += pitch) extra.push(x, -x);
    const xs = [...this.seats, ...extra].sort((a, b) => a - b);
    s.add(wallWithHoles(xs, pitch * 0.74, 0.98, 2.16, 3.6, half, woodMat("#5b3a28", 9, 0.6), paperMat("#4f7a74", 18, 4), solid("#8a6a34")));
    s.add(box(half * 2, 0.07, 0.1, solid("#8a6a34"), 0, 2.42, 0.08));
    const floor = flat(half * 2, 4, woodMat("#3a2a22", 8, 2), 0, 0, 1.6);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    // Довга лава: сидіння й спинка
    s.add(box(half * 2, 0.12, 0.5, solid("#6e2a26"), 0, 0.46, 0.3), box(half * 2, 0.5, 0.12, solid("#5a211f"), 0, 0.78, 0.1), box(half * 2, 0.4, 0.06, solid("#24160f"), 0, 0.2, 0.5));
    for (const x of [-3.1, 0, 3.1]) {
      const l = new Lamp(x + 5, 10, "#ffb45c", x === 0, 8);
      l.root.position.set(x, 3.28, 1.15);
      s.add(l.root);
      this.lamps.push(l);
    }
    s.add(new THREE.HemisphereLight("#8fb8b4", "#4a2a20", 0.95));
    this.red = new THREE.PointLight("#ff2a18", 0, 12, 1.2);
    this.red.position.set(0, 0.4, 2.2);
    s.add(this.red);
    this.cast = new Cast(s, g, guests);
    this.stalker = new Conductor(0.92);
    this.stalker.root.position.set(-9, -0.25, -0.75);
    s.add(this.stalker.root);
    this.lampOut = g.lampOut;
    this.d = Math.max(5.7, (pitch * n + 1) / 1.147);
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    this.night.update(dt);
    for (const l of this.lamps) l.update(t, dt);
    if (g.lampOut > this.lampOut) {
      this.lampOut = g.lampOut;
      this.st.lampOut(7);
      this.st.sound("glass");
    }
    const reveal = g.phase === "reveal";
    const bad = new Set(reveal ? g.who : []);
    this.dread = damp(this.dread, bad.size ? 0.55 : 0, 3, dt);
    this.red.intensity = damp(this.red.intensity, bad.size ? 4 : 0, 4, dt);
    for (const l of this.lamps) l.on = bad.size ? 0.5 : 1;
    g.order.forEach((id, i) => {
      const a = this.cast.get(id);
      const alive = g.alive[id];
      if (alive) {
        a.dress("sit", bad.has(id) ? "fear" : "calm");
        a.root.position.set(this.seats[i], 0, 0.66);
        const jolt = bad.has(id) ? Math.sin(t * 38 + i) * 0.01 : 0;
        a.root.position.x += jolt;
        const up = reveal && !bad.has(id) && (g.why !== "check") ? 0.03 : 0;
        a.puppet.position.y = damp(a.puppet.position.y, up, 5, dt);
      } else {
        a.dress("ghost", "ghost");
        // Безбілетники заглядають знадвору; хто відповів — тулиться до шибки
        const near = g.done.includes(id) || reveal ? -0.24 : -0.42;
        a.root.scale.setScalar(0.94);
        a.root.position.set(this.seats[i] + Math.sin(t * 0.7 + i * 2) * 0.07, 0.12 + Math.sin(t * 1.1 + i) * 0.05, damp(a.root.position.z || near, near, 3, dt));
      }
      a.idle(t);
      this.st.place(id, a.crown(this.at));
    });
    // Хтось із ліхтарем іде повз вікна. Знадвору. На повному ходу
    const walks = seed(g.station + 0.3) > 0.35;
    const wk = walks && !reveal ? clamp((this.age - 5200) / 8000) : 1;
    this.stalker.root.visible = wk > 0 && wk < 1;
    if (this.stalker.root.visible) {
      if (this.first("walk")) this.st.sound("steps", 0.5);
      this.stalker.root.position.x = lerp(-6.5, 6.5, wk);
      this.stalker.root.position.y = -0.2 + Math.abs(Math.sin(wk * 26)) * 0.03;
    }
    this.stalker.update(t, this.stalker.root.visible ? 0.8 : 0);
    const zoom = reveal ? 0.35 : 0;
    this.pos.set(Math.sin(t * 0.11) * 0.35, 1.42, damp(this.pos.z, this.d - zoom, 2, dt));
    this.look.set(Math.sin(t * 0.11) * 0.1, 1.33, 0);
  }
}

// ---------- Коридор: Провідниця підходить ----------

export class Corridor extends Piece {
  private boss = new Conductor();
  private lamps: { l: Lamp; z: number }[] = [];
  private night = new Night(20, 7, 0, { poles: false });
  private near = -7;
  private hush = 1;
  constructor(st: Theatre, g: WgPublic) {
    super(st);
    const s = this.scene;
    s.fog = new THREE.Fog("#05090d", 3, 13);
    const wood = woodMat("#5b3a28", 5, 0.5);
    const paper = paperMat("#4f7a74", 9, 2);
    const [L, W, H] = [18, 1.15, 2.75];
    const floor = flat(W * 2, L, woodMat("#6b2622", 2, 9), 0, 0, -L / 2 + 5);
    floor.rotation.x = -Math.PI / 2;
    const roof = flat(W * 2, L, woodMat("#2b3436", 2, 9), 0, H, -L / 2 + 5);
    roof.rotation.x = Math.PI / 2;
    s.add(floor, roof);
    const wall = (side: number, holes: number[]) => {
      const w = wallWithHoles(holes, 1, 1.05, 2.15, H, L / 2, wood, paper, solid("#8a6a34"));
      w.rotation.y = side * -Math.PI / 2;
      w.position.set(side * W, 0, -L / 2 + 5);
      s.add(w);
    };
    wall(-1, []);
    wall(1, [-6, -4, -2, 0, 2, 4, 6]);
    // Двері купе ліворуч
    for (let i = 0; i < 5; i++) {
      const z = 0.6 - i * 2.1;
      const d = box(0.08, 2.05, 0.85, woodMat("#3a231a", 1, 1), -W + 0.08, 1.02, z);
      s.add(d, box(0.1, 0.04, 0.12, solid("#c99a3c"), -W + 0.14, 1, z + 0.32));
    }
    this.night.group.rotation.y = -Math.PI / 2;
    this.night.group.position.set(W + 1, 0, -4);
    s.add(this.night.group);
    for (let i = 0; i < 5; i++) {
      const l = new Lamp(i, 5, "#ffb45c", i === 1, 6);
      l.root.position.set(0, H, 1.4 - i * 2.4);
      s.add(l.root);
      this.lamps.push({ l, z: l.root.position.z });
    }
    // Далі темно: там кінець вагона
    s.add(flat(W * 2, H, bare("#020304"), 0, H / 2, -L + 5.05));
    s.add(new THREE.HemisphereLight("#6f9a98", "#1a0d0c", 0.28));
    const face = new THREE.PointLight("#a8c4d0", 2.4, 6, 1.2);
    face.position.set(-0.6, 2, 3.2);
    s.add(this.boss.root, face);
    // Праворуч у кадрі: ліворуч стоїть текст
    this.pos.set(-0.5, 1.55, 4.1);
    this.look.set(-0.78, 1.45, 0);
    this.fov = 38;
    void g;
  }
  update(b: Beat) {
    const { t, dt } = b;
    this.night.update(dt, 1.4);
    // Щоразу, як світло блимає, вона ближче
    const marks = [900, 2100, 3100];
    const stop = [-7, -3.6, -1.1, 0.75];
    const k = marks.filter((m) => this.age > m).length;
    if (k && this.first(`j${k}`)) {
      this.near = stop[k];
      this.st.sound(k === 3 ? "slam" : "flicker");
      this.st.shake = 0.02 * k;
    }
    this.hush = 1;
    for (const m of marks) if (Math.abs(this.age - m) < 130) this.hush = 0;
    this.dark = this.st.calm ? 0 : this.hush ? 0 : 0.92;
    this.dread = damp(this.dread, k === 3 ? 0.55 : 0.15, 3, dt);
    this.boss.root.position.set(0.2, -0.02, this.near);
    this.boss.update(t);
    for (const { l, z } of this.lamps) {
      // Лампи гаснуть за її спиною
      l.on = z < this.near - 0.4 ? 0.06 : 0.9;
      l.update(t, dt);
    }
    this.look.x = -0.78 + Math.sin(t * 0.3) * 0.02;
    if (b.g.run && this.age > 5200) this.look.x += (Math.random() - 0.5) * 0.006;
  }
}

// ---------- Перон: заставка й кінець ----------

/** Бік вагона знадвору: світлі вікна, силуети */
export function carriage(w: number, windows: number, o: { color?: string; lit?: string; folk?: boolean; seed?: number } = {}) {
  const g = new THREE.Group();
  const n = o.seed ?? 0;
  const t = art(`car-${w}-${windows}-${o.color}-${n}`, 1024, 360, (c) => {
    c.fillStyle = o.color ?? "#24504a";
    c.beginPath();
    c.roundRect(0, 34, 1024, 300, 10);
    c.fill();
    c.fillStyle = "#0c1418";
    c.beginPath();
    c.moveTo(0, 60);
    c.quadraticCurveTo(10, 8, 60, 6);
    c.lineTo(964, 6);
    c.quadraticCurveTo(1014, 8, 1024, 60);
    c.fill();
    c.fillStyle = "#c99a3c";
    c.fillRect(0, 226, 1024, 7);
    c.fillRect(0, 74, 1024, 5);
    c.strokeStyle = "rgba(4,8,10,.65)";
    c.lineWidth = 4;
    for (let i = 0; i <= windows * 2; i++) {
      c.beginPath();
      c.moveTo((i / (windows * 2)) * 1024, 240);
      c.lineTo((i / (windows * 2)) * 1024, 330);
      c.stroke();
    }
    const p = 1024 / windows;
    for (let i = 0; i < windows; i++) {
      const lit = seed(i * 3 + n * 11) > 0.22;
      const x = i * p + p * 0.16;
      c.fillStyle = "#0a0d13";
      c.beginPath();
      c.roundRect(x - 7, 91, p * 0.68 + 14, 122, 12);
      c.fill();
      const gr = c.createLinearGradient(0, 98, 0, 206);
      gr.addColorStop(0, lit ? "#ffd98a" : "#1a2b30");
      gr.addColorStop(1, lit ? "#c9741f" : "#0c1519");
      c.fillStyle = gr;
      c.beginPath();
      c.roundRect(x, 98, p * 0.68, 108, 8);
      c.fill();
      if (o.folk !== false && lit && seed(i + n * 5) > 0.3) {
        c.fillStyle = "#1a0f0c";
        const cx = x + p * 0.34 + (seed(i + 3 + n) - 0.5) * p * 0.2;
        c.beginPath();
        c.ellipse(cx, 156, 17, 22, 0, 0, 7);
        c.fill();
        c.beginPath();
        c.ellipse(cx, 206, 36, 32, 0, Math.PI, 0);
        c.fill();
        if (seed(i + n * 7) > 0.5) c.fillRect(cx - 24, 134, 48, 6), c.fillRect(cx - 15, 114, 30, 22);
      }
    }
  });
  const h = 2.5;
  const body = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.4, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.42 }));
  body.position.y = h / 2 + 0.55;
  g.add(body);
  const wheel = art("wheel", 256, 256, (c) => {
    c.strokeStyle = "#39464a";
    c.fillStyle = "#10171b";
    c.lineWidth = 22;
    c.beginPath();
    c.arc(128, 128, 112, 0, 7);
    c.fill();
    c.stroke();
    c.lineWidth = 12;
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(128, 128);
      c.lineTo(128 + Math.cos((i * 6.283) / 6) * 108, 128 + Math.sin((i * 6.283) / 6) * 108);
      c.stroke();
    }
  });
  g.add(flat(w * 0.94, 0.22, bare("#0a0f13"), 0, 0.62, -0.02));
  const wheels: THREE.Mesh[] = [];
  for (const s of [-1, 1])
    for (const k of [0.27, 0.4]) {
      const m = cut(wheel, 0.68, 0.68);
      m.position.set(s * w * k, 0.34, 0.05);
      wheels.push(m);
      g.add(m);
    }
  return { group: g, wheels, body };
}

/** Паровоз: чорна туша з одним оком */
export function locomotive() {
  const g = new THREE.Group();
  const t = art("loco", 1280, 720, (c) => {
    const p = (d: string, f: string, w = 10) => {
      const x = new Path2D(d);
      c.fillStyle = f;
      c.fill(x);
      c.strokeStyle = "#05080b";
      c.lineWidth = w;
      c.lineJoin = "round";
      c.stroke(x);
    };
    p("M40 120 L380 120 L380 520 L60 520 Z", "#1f3a3a");
    p("M10 92 C120 60 300 60 410 92 L410 126 L10 126 Z", "#0e1a1e");
    p("M100 170 L320 170 L320 330 L100 330 Z", "#e08a2a", 12);
    p("M370 230 L1080 230 C1130 250 1130 470 1080 490 L370 490 Z", "#22302f");
    p("M1070 214 L1130 222 L1130 500 L1070 508 Z", "#151d1f");
    p("M930 232 L946 60 L918 26 L1056 26 L1028 60 L1044 232 Z", "#151d1f");
    p("M560 232 C560 160 660 160 660 232 Z M750 232 C750 170 830 170 830 232 Z", "#8a6a34");
    p("M330 490 L1160 490 L1160 550 L330 550 Z", "#0e1518");
    p("M1130 548 L1262 660 L1100 660 Z", "#5a2320");
    p("M1130 300 m-4 0 a56 56 0 1 0 112 0 a56 56 0 1 0 -112 0", "#8a6a34");
    c.strokeStyle = "#8a6a34";
    c.lineWidth = 8;
    for (const x of [470, 700, 880]) {
      c.beginPath();
      c.moveTo(x, 234);
      c.lineTo(x, 486);
      c.stroke();
    }
    c.fillStyle = "rgba(190,220,210,.22)";
    c.fillRect(390, 262, 660, 26);
    // Під ліхтарем — ґрати, схожі на зуби
    c.fillStyle = "#d9cfb2";
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.moveTo(1140 + i * 16, 560 + i * 14);
      c.lineTo(1154 + i * 16, 572 + i * 14);
      c.lineTo(1140 + i * 14, 604 + i * 9);
      c.fill();
    }
  });
  const body = cut(t, 5.2, 2.925);
  body.position.set(0, 1.6, 0);
  g.add(body);
  const wheels: THREE.Mesh[] = [];
  const w = art("wheel-red", 256, 256, (c) => {
    c.strokeStyle = "#8d2b24";
    c.fillStyle = "#1a0f0e";
    c.lineWidth = 20;
    c.beginPath();
    c.arc(128, 128, 114, 0, 7);
    c.fill();
    c.stroke();
    c.lineWidth = 11;
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.moveTo(128, 128);
      c.lineTo(128 + Math.cos((i * 6.283) / 9) * 108, 128 + Math.sin((i * 6.283) / 9) * 108);
      c.stroke();
    }
    c.fillStyle = "#8d2b24";
    c.beginPath();
    c.arc(128, 128, 26, 0, 7);
    c.arc(128, 70, 22, 0, 7);
    c.fill();
  });
  for (const [x, r] of [[-1.9, 0.42], [-0.7, 0.6], [0.55, 0.6], [1.7, 0.42]]) {
    const m = cut(w, r * 2, r * 2);
    m.position.set(x, r, 0.06);
    wheels.push(m);
    g.add(m);
  }
  const eye = glow("#ffdf9a", 2.4, 0.9);
  eye.position.set(2.2, 1.85, 0.1);
  const light = new THREE.PointLight("#ffd28a", 9, 14, 1.4);
  light.position.set(2.9, 1.8, 1);
  g.add(eye, light);
  return { group: g, wheels, stack: new V(1.45, 3.1, 0) };
}

/** Клуби пари з труби */
export class Steam {
  readonly group = new THREE.Group();
  private puffs: { m: THREE.Mesh; age: number; x: number }[] = [];
  constructor(n: number, color = "#9fb5b0") {
    for (let i = 0; i < n; i++) {
      const m = glow(color, 1, 0);
      (m.material as THREE.MeshBasicMaterial).blending = THREE.NormalBlending;
      this.group.add(m);
      this.puffs.push({ m, age: (i / n) * 3, x: seed(i) });
    }
  }
  update(dt: number, wind = 2, big = 1) {
    for (const p of this.puffs) {
      p.age += dt;
      if (p.age > 3) p.age -= 3;
      const k = p.age / 3;
      p.m.position.set(-k * wind * 3 + (p.x - 0.5) * 0.4 * k, k * 1.5 + Math.sin(p.x * 9 + k * 5) * 0.15, 0);
      p.m.scale.setScalar((0.5 + k * 2.6) * big);
      (p.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.55 * Math.min(1, k * 8);
    }
  }
}

const rails = (s: THREE.Scene, z: number, half = 30) => {
  s.add(box(half * 2, 0.06, 0.07, solid("#5d6a6a"), 0, 0.03, z + 0.05), box(half * 2, 0.06, 0.07, solid("#48534f"), 0, 0.03, z - 0.6));
  for (let x = -half; x < half; x += 0.7) s.add(box(0.2, 0.05, 1.1, solid("#2b211b"), x, -0.02, z - 0.28));
};

export class Platform extends Piece {
  private night = new Night(34, 12, -8, { poles: false, moon: [-5.4, 6.2] });
  private cars: ReturnType<typeof carriage>[] = [];
  private train = new THREE.Group();
  private mist = new Mist(12, 22, 1.3, "#8fb0aa", 0.2, [-0.6, 3], 0.35);
  private boss = new Conductor(1);
  private cast: Cast;
  private lamp = new Lamp(3, 17, "#ffc070", true, 12);
  private at = new V();
  private steam = new Steam(10);
  private hands: THREE.Mesh;
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.fog = new THREE.Fog("#16292d", 7, 24);
    s.add(this.night.group, this.mist.group);
    for (let i = 0; i < 3; i++) {
      const c = carriage(6.4, 5, { seed: i, color: ["#24504a", "#3a2a3c", "#24504a"][i] });
      c.group.position.x = -6.7 + i * 6.7;
      this.cars.push(c);
      this.train.add(c.group);
    }
    this.train.position.z = -1.1;
    s.add(this.train);
    rails(s, -1);
    const deck = box(30, 0.5, 5, woodMat("#4a5a58", 14, 2), 0, -0.05, 2.3);
    s.add(deck);
    s.add(box(30, 0.03, 0.12, solid("#cfc7a8"), 0, 0.21, -0.05));
    // Стовп із годинником без цифр
    s.add(box(0.1, 3.4, 0.1, solid("#26343a"), 3.55, 1.7, 0.5));
    const clock = cut(art("clock", 256, 256, (c) => {
      c.fillStyle = "#0b0f13";
      c.beginPath();
      c.arc(128, 128, 126, 0, 7);
      c.fill();
      c.fillStyle = "#efe6cb";
      c.beginPath();
      c.arc(128, 128, 104, 0, 7);
      c.fill();
      c.fillStyle = "#0b0f13";
      for (let i = 0; i < 13; i++) {
        c.save();
        c.translate(128, 128);
        c.rotate((i * 6.283) / 13);
        c.fillRect(-4, -98, 8, 20);
        c.restore();
      }
    }), 0.8, 0.8, { lit: false });
    clock.position.set(3.55, 3.1, 0.6);
    this.hands = flat(0.03, 0.3, bare("#c1272d"), 0, 0, 0.02);
    this.hands.geometry.translate(0, 0.12, 0);
    clock.add(this.hands);
    s.add(clock);
    this.lamp.root.position.set(-0.4, 3.9, 1.1);
    s.add(this.lamp.root);
    s.add(new THREE.HemisphereLight("#9cc6c0", "#1c2526", 1.25));
    const moon = new THREE.DirectionalLight("#9fc4c4", 0.5);
    moon.position.set(-6, 7, 4);
    s.add(moon);
    this.boss.root.position.set(1.95, 0.2, 0.1);
    s.add(this.boss.root);
    this.cast = new Cast(s, g, guests);
    const n = g.order.length;
    g.order.forEach((id, i) => {
      const a = this.cast.get(id);
      a.look = { ...a.look, item: i % 2 ? 1 : 0 };
      a.root.position.set(-3.85 + (i / Math.max(1, n - 1)) * 4.9 * Math.min(1, n / 6), 0.2, 0.75 + (i % 2) * 0.4);
      a.root.scale.setScalar(0.86);
      a.dress("stand", "calm");
      a.lean = 0.0001;
    });
    this.steam.group.position.set(-8, 2.5, -0.6);
    s.add(this.steam.group);
  }
  update(b: Beat) {
    const { t, dt } = b;
    const come = ease(clamp(this.age / 3200));
    if (this.first("in")) this.st.sound("whistle");
    this.train.position.x = lerp(16, 0, come);
    for (const c of this.cars) for (const w of c.wheels) w.rotation.z += (1 - come) * dt * 9;
    this.night.update(dt, 0.02);
    this.mist.update(t, dt, 1.4);
    this.steam.update(dt, 1.2, 1.4);
    this.lamp.update(t, dt);
    this.boss.root.visible = this.age > 3300;
    if (this.boss.root.visible && this.first("boss")) this.st.sound("door");
    this.boss.update(t);
    this.hands.rotation.z = Math.floor(t * 2) * 0.9;
    for (const [id, a] of this.cast.of) {
      a.idle(t, 0.4);
      a.dress("stand", this.age > 4200 && a.n % 3 === 0 ? "fear" : "calm");
      this.st.place(id, a.crown(this.at));
    }
    const k = ease(clamp(this.age / 9000));
    const far = this.cast.of.size > 5 ? 0.9 : 0;
    this.pos.set(lerp(-1.2, -0.3, k), 1.9, lerp(8.4, 7.2, k) + far);
    this.look.set(-0.3, 1.95 + far * 0.15, 0);
  }
}

export class Exit extends Piece {
  private night = new Night(34, 12, -9, { poles: false, moon: [6, 5.6], tint: "#ffffff", dawn: true });
  private train = new THREE.Group();
  private cars: ReturnType<typeof carriage>[] = [];
  private mist = new Mist(12, 22, 1.4, "#d9b49a", 0.28, [0.4, 3], 0.5);
  private cast: Cast;
  private boss = new Conductor(0.95);
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.fog = new THREE.Fog("#3a3334", 9, 30);
    s.add(this.night.group, this.mist.group);
    const loco = locomotive();
    loco.group.position.set(9.4, 0, 0);
    for (let i = 0; i < 4; i++) {
      const c = carriage(6.4, 5, { seed: i + 4, color: i % 2 ? "#3a2a3c" : "#24504a", folk: false });
      c.group.position.x = 3.2 - i * 6.7;
      this.cars.push(c);
      this.train.add(c.group);
    }
    this.train.add(loco.group);
    this.train.position.z = -1.1;
    s.add(this.train);
    rails(s, -1);
    s.add(box(40, 0.5, 5, woodMat("#6a5a50", 18, 2), 0, -0.05, 2.3));
    s.add(new THREE.HemisphereLight("#ffd0a8", "#2a2022", 1.15));
    const sun = new THREE.DirectionalLight("#ffb070", 1.9);
    sun.position.set(7, 4, 5);
    s.add(sun);
    this.cast = new Cast(this.train, g, guests);
    let k = 0;
    for (const [id, a] of this.cast.of) {
      if (id === g.winner) {
        s.add(a.root);
        a.root.position.set(0, 0.2, 1);
        a.look = { ...a.look, item: 1 };
        a.dress("stand", "calm");
        continue;
      }
      // Решта їде далі: визирає з вікон
      a.dress("ghost", "ghost");
      a.root.scale.setScalar(0.62);
      const [car, win] = [Math.floor(k / 3), k % 3];
      a.root.position.set(3.2 - car * 6.7 + (win - 1) * 1.28 * 2 * -1, 1.22, 0.12);
      k++;
    }
    this.boss.root.position.set(-0.2, 0.5, 0.2);
    this.train.add(this.boss.root);
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const go = clamp((this.age - 1500) / 9000);
    if (this.first("w")) this.st.sound("whistle");
    this.train.position.x = go * go * 34;
    for (const c of this.cars) for (const w of c.wheels) w.rotation.z -= go * dt * 14;
    this.night.update(dt, 0);
    this.mist.update(t, dt, 1 + go * 6);
    this.boss.update(t);
    for (const [id, a] of this.cast.of) {
      a.idle(t, 0.5);
      if (id === g.winner) this.st.place(id, a.crown(this.at));
      else a.root.position.y = 1.22 + Math.sin(t * 2 + a.n) * 0.03;
    }
    const w = this.cast.of.get(g.winner ?? "");
    if (w) w.puppet.position.y = Math.abs(Math.sin(t * 4)) * 0.05 * clamp((this.age - 3000) / 600);
    const k = ease(clamp(this.age / 7000));
    this.pos.set(0, lerp(1.9, 1.5, k), lerp(7.6, 4.9, k));
    this.look.set(0, lerp(1.7, 1.3, k), 0);
  }
}

// ---------- Утеча дахами ----------

const STEP = 1.5;
export class Chase extends Piece {
  private night = new Night(60, 17, -11, { moon: [9, 9] });
  private cast: Cast;
  private train = new THREE.Group();
  private cars: { c: ReturnType<typeof carriage>; i: number }[] = [];
  private loco = locomotive();
  private steam = new Steam(14);
  private x = new Map<string, number>();
  private maw: THREE.Mesh;
  private teeth = new THREE.Group();
  private eyes: THREE.Mesh[] = [];
  private dx = -3;
  private cx = 0;
  private wide = 14;
  private wave = 0;
  private flash = glow("#dffff4", 3, 0);
  private at = new V();
  private prev = new Map<string, boolean>();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.fog = new THREE.Fog("#0c181d", 16, 52);
    s.add(this.night.group, this.train);
    // Вагон — дві позиції
    for (let i = 0; i < WG_TRAIN / 2; i++) {
      const c = carriage(STEP * 2 - 0.16, 3, { seed: i, color: i % 2 ? "#33283a" : "#24504a" });
      c.group.position.x = (i * 2 + 0.5) * STEP;
      this.cars.push({ c, i });
      this.train.add(c.group);
    }
    this.loco.group.position.x = WG_TRAIN * STEP + 1.75;
    this.steam.group.position.copy(this.loco.stack).add(new V(this.loco.group.position.x, 0, -0.1));
    this.train.add(this.loco.group, this.steam.group);
    rails(s, 0, 44);
    s.add(new THREE.HemisphereLight("#86b3ae", "#101416", 1));
    const moon = new THREE.DirectionalLight("#bfe0dc", 1.2);
    moon.position.set(8, 10, 9);
    s.add(moon);
    this.cast = new Cast(s, g, guests);
    // Темрява: рвана пащека на пів кадру
    this.maw = new THREE.Mesh(new THREE.PlaneGeometry(30, 16), new THREE.MeshBasicMaterial({ map: art("maw", 1024, 512, (c) => {
      const gr = c.createLinearGradient(620, 0, 1024, 0);
      gr.addColorStop(0, "#010102");
      gr.addColorStop(1, "rgba(1,1,2,0)");
      c.fillStyle = "#010102";
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(900, 0);
      for (let i = 0; i <= 22; i++) c.lineTo(i % 2 ? 1010 - seed(i) * 40 : 800 + Math.abs(i - 11) * 9 + seed(i + 5) * 40, (i / 22) * 512);
      c.lineTo(0, 512);
      c.fill();
      // Зуби: різані з кістки, у два ряди
      for (let i = 0; i < 15; i++) {
        const y = ((i + 0.5) / 15) * 512;
        const bend = Math.pow(Math.abs(i - 7) / 7, 2) * 130;
        const l = 62 + seed(i + 60) * 66;
        const x = 826 + bend - 60;
        c.fillStyle = "#e3d6b4";
        c.beginPath();
        c.moveTo(x, y - 17);
        c.quadraticCurveTo(x + l * 0.7, y - 11, x + l, y + 5);
        c.quadraticCurveTo(x + l * 0.5, y + 9, x, y + 17);
        c.fill();
        c.fillStyle = "#7d6a50";
        c.beginPath();
        c.moveTo(x, y + 4);
        c.quadraticCurveTo(x + l * 0.5, y + 8, x + l, y + 5);
        c.quadraticCurveTo(x + l * 0.5, y + 11, x, y + 17);
        c.fill();
      }
    }), transparent: true, fog: false, depthWrite: false }));
    this.maw.renderOrder = 8;
    this.teeth.add(this.maw);
    for (let i = 0; i < 7; i++) {
      const e = glow(i % 3 ? "#ff5a3a" : "#ffe9b0", 0.42, 1);
      e.position.set(4.6 + seed(i) * 3, -1.6 + ((i * 3) % 7) * 0.72, 0.1);
      e.renderOrder = 9;
      this.eyes.push(e);
      this.teeth.add(e);
    }
    s.add(this.teeth);
    this.flash.renderOrder = 10;
    s.add(this.flash);
    this.wave = g.run?.wave ?? 1;
    for (const id of g.order) {
      this.x.set(id, (g.run!.at[id]?.at ?? 0) - (g.phase === "step" ? (g.run!.at[id]?.step ?? 0) : 0));
      this.prev.set(id, g.alive[id]);
    }
    this.dx = g.run!.dark;
  }
  update(b: Beat) {
    const { g, t, dt, ms } = b;
    const r = g.run!;
    this.night.update(dt, 1.7);
    this.steam.update(dt, 3.4, 1.5);
    for (const { c } of this.cars) for (const w of c.wheels) w.rotation.z -= dt * 12;
    for (const w of this.loco.wheels) w.rotation.z -= dt * 11;
    if (r.wave !== this.wave) this.wave = r.wave;
    const stepping = g.phase === "step";
    // Крок: біжать → духи хапають → темрява клацає
    const run = stepping ? ease(clamp(b.k / 0.36)) : 1;
    const grabbed = !stepping || b.k > 0.46;
    const bite = stepping ? ease(clamp((b.k - 0.62) / 0.16)) : 1;
    const swapOf = new Map<string, { ghost: string; victim: string }>();
    for (const s of r.swaps) swapOf.set(s.ghost, s), swapOf.set(s.victim, s);
    if (stepping && r.swaps.length && grabbed && this.first(`s${r.wave}`)) {
      this.st.sound("swap");
      this.st.shake = 0.05;
      this.flash.position.set(r.at[r.swaps[0].ghost].at * STEP, 4, 1.4);
      (this.flash.material as THREE.MeshBasicMaterial).opacity = 1;
    }
    if (stepping && b.k > 0.64 && this.first(`d${r.wave}`)) {
      this.st.sound("rumble");
      this.st.shake = 0.07;
      if (r.eaten.length) this.st.sound("eat");
    }
    (this.flash.material as THREE.MeshBasicMaterial).opacity = damp((this.flash.material as THREE.MeshBasicMaterial).opacity, 0, 4, dt);
    const n = g.order.length;
    let [lo, hi] = [99, -99];
    g.order.forEach((id, i) => {
      const a = this.cast.get(id);
      const at = r.at[id];
      if (!at) return;
      const sw = swapOf.get(id);
      let alive = g.alive[id];
      let goal = at.at;
      if (stepping && sw && !grabbed) {
        alive = !alive;
        goal = r.at[sw.ghost].at;
      }
      const eaten = r.eaten.includes(id);
      if (eaten && bite < 0.6) alive = true;
      if (stepping && !alive && !sw && at.step === 0) goal = at.at;
      const from = this.x.get(id)!;
      const v = Math.abs(goal - from);
      const nx = stepping ? damp(from, goal, run < 1 || grabbed ? 3.4 : 1, dt) : damp(from, goal, 5, dt);
      this.x.set(id, nx);
      const moving = v > 0.12;
      a.dress(alive ? "stand" : "ghost", alive ? (moving || g.phase === "run" ? "fear" : "calm") : "ghost");
      // Кілька на одному даху стають одне за одним
      const lane = (i / Math.max(1, n - 1) - 0.5) * 0.95;
      const x = nx * STEP + lane;
      const hop = moving && alive ? Math.abs(Math.sin(t * 15 + i)) * 0.2 : 0;
      const float = alive ? 0 : 0.32 + Math.sin(t * 2.2 + i) * 0.09;
      a.root.position.set(x, 3.02 + hop + float, 0.35 + ((i * 3) % n) * 0.05);
      a.lean = damp(a.lean, moving ? -0.2 : alive ? -0.04 : 0.1, 7, dt);
      a.idle(t, 1.6);
      a.root.scale.setScalar(alive ? 1.22 : 1.06);
      if (eaten && stepping) {
        const f = clamp((b.k - 0.62) / 0.2);
        if (f > 0 && f < 1) {
          a.root.position.x -= f * f * 4;
          a.root.position.y += Math.sin(f * 3.1) * 0.6;
          a.root.rotation.z = f * 6;
        } else a.root.rotation.z = 0;
      }
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
      this.st.place(id, a.crown(this.at));
    });
    const edge = stepping ? lerp(this.dx, r.dark, bite) : r.dark;
    if (!stepping) this.dx = r.dark;
    const sharp = Math.sin(t * 5) * 0.12 + Math.sin(t * 2.3) * 0.2;
    const mawX = (edge + 0.35) * STEP + sharp;
    this.teeth.position.set(mawX - 15, 3.2, 1.9);
    this.eyes.forEach((e, i) => {
      (e.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * 0.9 + i * 2.1) > -0.6 ? 0.95 : 0;
    });
    for (const { c, i } of this.cars) {
      // З'їдені вагони відпадають
      const gone = (i * 2 + 1.6) * STEP < mawX - 1.2;
      c.group.position.y = damp(c.group.position.y, gone ? -4 : Math.sin(t * 9 + i * 2) * 0.02, gone ? 1.5 : 20, dt);
    }
    // Камера тримає й утікачів, і темряву
    const left = Math.max(mawX - 4.4, lo - 9);
    const right = Math.max(hi + 2.4, left + 12.5);
    this.wide = damp(this.wide, clamp(right - left, 13.6, 27), 1.6, dt);
    this.cx = this.first("cam") ? (left + right) / 2 : damp(this.cx, (left + right) / 2, 1.8, dt);
    this.fov = 30;
    const d = this.wide / this.st.aspect / (2 * Math.tan((this.fov * Math.PI) / 360));
    this.pos.set(this.cx - 0.8, 3.9, d);
    const tall = this.wide / this.st.aspect;
    this.look.set(this.cx, 3 + tall * 0.12, 0);
    this.night.group.position.x = this.cx;
    const risk = Math.min(...g.order.filter((id) => g.alive[id]).map((id) => this.x.get(id)! - r.dark));
    this.dread = damp(this.dread, risk < 2 ? 0.8 : 0.2, 2, dt);
    void ms;
  }
}
export { Actor, drawConductor };
