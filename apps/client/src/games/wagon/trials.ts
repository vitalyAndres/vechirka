import * as THREE from "three";
import { WG_LAMPS, WG_SIGNS, wgCart, type WgPublic, type WgStroke, type WgTrialView } from "@vechirka/shared";
import { Actor, Conductor, Mist, Piece, Theatre, art, bare, beam, box, clamp, cut, damp, ease, flat, glow, lerp, seed, solid, type Beat, type Guest } from "./theatre";
import { Cast, Lamp, Night, paperMat, spread, wallWithHoles, woodMat } from "./set";
import { carriage, locomotive } from "./scenes";
import { INK, coatOf } from "./draw";

const V = THREE.Vector3;
type View<K extends WgTrialView["kind"]> = Extract<WgTrialView, { kind: K }>;
const view = <K extends WgTrialView["kind"]>(g: WgPublic, k: K) => g.trial as View<K> & { kind: K };

// ---------- Тамбур: двері по черзі ----------

export class DoorsPiece extends Piece {
  private n: number;
  private xs: number[];
  private leafs: THREE.Group[] = [];
  private warm: THREE.PointLight[] = [];
  private inside: { warm: THREE.Mesh; night: THREE.Group; streaks: THREE.Mesh[] }[] = [];
  private lamps = [new Lamp(1, 11, "#c8d8a8", true, 9), new Lamp(4, 11, "#c8d8a8", false, 9)];
  private cast: Cast;
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    this.n = view(g, "doors").doors;
    const pitch = this.n > 5 ? 1.28 : 1.42;
    this.xs = Array.from({ length: this.n }, (_, i) => spread(i, this.n, pitch));
    s.add(wallWithHoles(this.xs, 0.98, 0.02, 2.2, 3.7, 7, solid("#33403f"), paperMat("#41585a", 16, 4), solid("#7d6532")));
    const floor = flat(14, 5, woodMat("#4a4a48", 10, 3), 0, 0, 2.4);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    this.lamps.forEach((l, i) => {
      l.root.position.set(i ? 2.2 : -2.2, 3.5, 1.5);
      s.add(l.root);
    });
    s.add(new THREE.HemisphereLight("#86aba8", "#221a18", 0.8));
    this.xs.forEach((x, i) => {
      // За дверима: або світло купе, або ніч на повному ходу
      const warm = flat(1.1, 2.4, bare("#ffb347"), x, 1.15, -1.02);
      const night = new THREE.Group();
      night.add(flat(1.1, 2.4, bare("#02050a"), x, 1.15, -1.02));
      const streaks: THREE.Mesh[] = [];
      for (let k = 0; k < 14; k++) {
        const m = flat(0.5 + seed(k + i) * 0.7, 0.014, bare(k % 3 ? "#7fb0b0" : "#e9dfc4", 0.8), x, 0.1 + seed(k * 3 + i) * 2.1, -1);
        streaks.push(m);
        night.add(m);
      }
      warm.visible = night.visible = false;
      s.add(warm, night);
      this.inside.push({ warm, night, streaks });
      const l = new THREE.PointLight("#ffb347", 0, 5, 1.4);
      l.position.set(x, 1.3, 0.2);
      s.add(l);
      this.warm.push(l);
      const hinge = new THREE.Group();
      hinge.position.set(x - 0.48, 0, 0.02);
      const t = art(`door-${i}`, 420, 940, (c) => {
        c.fillStyle = "#5c2a24";
        c.fillRect(0, 0, 420, 940);
        c.strokeStyle = "#160a08";
        c.lineWidth = 16;
        c.strokeRect(8, 8, 404, 924);
        c.lineWidth = 9;
        c.strokeRect(54, 560, 312, 320);
        c.fillStyle = "#3f1a16";
        c.fillRect(64, 570, 292, 300);
        c.fillStyle = "#8a6a34";
        c.beginPath();
        c.arc(210, 290, 136, 0, 7);
        c.fill();
        c.fillStyle = "#0a1318";
        c.beginPath();
        c.arc(210, 290, 112, 0, 7);
        c.fill();
        c.fillStyle = "rgba(150,190,186,.28)";
        c.beginPath();
        c.ellipse(168, 246, 30, 66, 0.7, 0, 7);
        c.fill();
        c.fillStyle = "#1a1210";
        for (let k = 0; k < 10; k++) {
          c.beginPath();
          c.arc(210 + Math.cos((k * 6.283) / 10) * 124, 290 + Math.sin((k * 6.283) / 10) * 124, 6, 0, 7);
          c.fill();
        }
        c.fillStyle = "#e9dfc4";
        c.beginPath();
        c.roundRect(150, 452, 120, 84, 10);
        c.fill();
        c.fillStyle = INK;
        c.font = "900 74px Georgia, serif";
        c.textAlign = "center";
        c.fillText(String(i + 1), 210, 520);
        c.fillStyle = "#d2a545";
        c.fillRect(340, 480, 30, 90);
      });
      const leaf = flat(0.96, 2.16, solid("#ffffff", t), 0.48, 1.1, 0.03);
      (leaf.material as THREE.Material).side = THREE.DoubleSide;
      leaf.castShadow = true;
      hinge.add(leaf);
      s.add(hinge);
      this.leafs.push(hinge);
    });
    this.cast = new Cast(s, g, guests, g.who);
    for (const a of this.cast.of.values()) a.root.visible = false;
    this.pos.set(0, 1.35, Math.max(6, (pitch * this.n + 0.8) / 1.147));
    this.look.set(0, 1.45, 0);
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "doors");
    for (const l of this.lamps) l.update(t, dt);
    const told = g.phase === "verdict" && !!v.voids;
    const list = told ? [...new Set(g.who.map((id) => v.picks![id]))].sort((x, y) => x - y) : [];
    const each = 0.62 / Math.max(1, list.length);
    const opened = (d: number) => {
      const i = list.indexOf(d);
      return i < 0 ? -1 : (b.k - 0.16 - i * each) / each;
    };
    // Доки обирають — двері здригаються від вітру
    this.leafs.forEach((h, i) => {
      const o = told ? opened(i) : -1;
      const open = ease(clamp(o * 5));
      const rattle = !told && Math.sin(t * 0.9 + i * 2.4) > 0.8 ? Math.sin(t * 46) * 0.018 : 0;
      h.rotation.y = open * 1.45 + (o > 0 ? 0 : Math.abs(rattle));
      const bad = told && v.voids!.includes(i);
      const box = this.inside[i];
      box.warm.visible = o > 0 && !bad;
      box.night.visible = o > 0 && bad;
      if (box.night.visible)
        for (const [k, m] of box.streaks.entries()) {
          m.position.x -= dt * (7 + seed(k) * 9);
          if (m.position.x < this.xs[i] - 0.8) m.position.x = this.xs[i] + 0.8;
        }
      this.warm[i].intensity = damp(this.warm[i].intensity, o > 0 ? (bad ? 0 : 7) : 0, 8, dt);
      if (o > 0 && this.first(`o${i}`)) {
        this.st.sound("door");
        this.st.sound(bad ? "wind" : "lamp");
        if (bad) {
          this.st.shake = 0.08;
          this.st.sound("scream");
        }
      }
      if (o > 0 && o < 1.4 && bad) this.dread = 0.8;
    });
    this.dread = damp(this.dread, 0.12, 1.5, dt);
    g.who.forEach((id, k) => {
      const a = this.cast.get(id);
      if (!told) return;
      const d = v.picks![id];
      const mates = g.who.filter((x) => v.picks![x] === d);
      const j = mates.indexOf(id);
      const w = ease(clamp(b.k / 0.12));
      const o = opened(d);
      const bad = v.voids!.includes(d);
      const [x1, z1] = [this.xs[d] + spread(j, mates.length, 0.34), 1.05 + j * 0.12];
      a.root.visible = true;
      a.dress("stand", o > 0.15 ? (bad ? "fear" : "calm") : "fear");
      a.root.position.set(lerp(x1 * 0.3 + (k - 1) * 0.4, x1, w), 0, lerp(3.4, z1, w));
      a.idle(t);
      if (bad && o > 0.18) {
        // Висмоктує в ніч: спершу ноги, тоді крик
        const f = ease(clamp((o - 0.18) / 0.55));
        a.root.position.x = lerp(x1, this.xs[d] - 0.12, f);
        a.root.position.z = lerp(z1, -0.9, Math.min(1, f * 1.3));
        a.root.position.y = f * 0.75;
        a.root.rotation.z = f * 4.6;
        a.root.scale.setScalar(1 - f * 0.86);
        if (f >= 1) a.root.visible = false;
      } else a.root.scale.setScalar(0.96);
      if (a.root.visible) this.st.place(id, a.crown(this.at));
    });
    this.pos.x = Math.sin(t * 0.15) * 0.25;
  }
}

// ---------- Плацкарт: ноги в проході ----------

export class FeetPiece extends Piece {
  private cast = new Map<string, { a: Actor; legs: THREE.Group; feet: THREE.Mesh[]; up: number }>();
  private cart = new THREE.Group();
  private wheels: THREE.Mesh[] = [];
  private boss = new Conductor(0.98);
  private xs: number[];
  private lamps = [new Lamp(1, 10, "#ffb45c", true, 8), new Lamp(3, 10, "#ffb45c", false, 8)];
  private steam: THREE.Mesh[] = [];
  private at = new V();
  private lastX = 0;
  private dir = 1;
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    const v = view(g, "feet");
    const pitch = clamp(7.6 / v.slots, 0.95, 1.35);
    this.xs = Array.from({ length: v.slots }, (_, i) => spread(i, v.slots, pitch));
    s.add(flat(16, 3.8, paperMat("#4f7a74", 18, 4), 0, 1.9, -0.7));
    const floor = flat(16, 5, woodMat("#6a3a2c", 12, 3), 0, 0, 1.8);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor, box(16, 1.02, 0.06, solid("#0d0a0a"), 0, 0.5, -0.55));
    // Верхня полиця й ковдри
    s.add(box(16, 0.09, 0.8, woodMat("#7a5030", 12, 0.3), 0, 1.1, 0), box(16, 0.34, 0.07, solid("#2e4a4c"), 0, 1.27, 0.37));
    const partition = solid("#5b3a28");
    for (let i = 0; i <= v.slots; i++) s.add(box(0.07, 2.6, 0.78, partition, (i - v.slots / 2) * pitch, 1.3, 0));
    this.xs.forEach((x, i) => {
      const quilt = flat(pitch * 0.9, 0.46, solid(["#6e2a26", "#31505a", "#5c4a22"][i % 3], art("quilt", 256, 128, (c) => {
        c.fillStyle = "#fff";
        c.fillRect(0, 0, 256, 128);
        c.fillStyle = "rgba(0,0,0,.4)";
        for (let a = 0; a < 8; a++) for (let k = 0; k < 4; k++) if ((a + k) % 2) c.fillRect(a * 32, k * 32, 32, 32);
      })), x, 1.24, 0.42);
      s.add(quilt);
    });
    this.lamps.forEach((l, i) => {
      l.root.position.set(i ? 2.4 : -2.4, 3.5, 1.8);
      s.add(l.root);
    });
    s.add(new THREE.HemisphereLight("#8fb8b4", "#3a2620", 0.85));
    for (const id of g.who) {
      const n = g.order.indexOf(id);
      const a = Actor.of(n, guests.find((x) => x.id === id)!.color);
      a.dress("sit", "calm");
      const legs = new THREE.Group();
      const coat = coatOf(a.look, guests.find((x) => x.id === id)!.color);
      const t = art(`leg-${coat}`, 128, 420, (c) => {
        c.fillStyle = "#23242c";
        c.strokeStyle = INK;
        c.lineWidth = 9;
        c.beginPath();
        c.roundRect(34, 0, 60, 190, 6);
        c.fill();
        c.stroke();
        // Смугаста шкарпетка кольору гравця
        for (let k = 0; k < 7; k++) {
          c.fillStyle = k % 2 ? "#e9dfc4" : coat;
          c.fillRect(38, 188 + k * 23, 52, 23);
        }
        c.strokeRect(38, 188, 52, 161);
        c.fillStyle = "#17141a";
        c.beginPath();
        c.moveTo(30, 346);
        c.lineTo(96, 346);
        c.quadraticCurveTo(118, 380, 116, 410);
        c.lineTo(20, 410);
        c.quadraticCurveTo(18, 372, 30, 346);
        c.fill();
        c.stroke();
      });
      const feet = [-0.13, 0.13].map((x, k) => {
        const m = cut(t, 0.27, 0.88);
        m.geometry.translate(0, -0.44, 0);
        m.position.set(x, 0, k * 0.02);
        if (!k) m.scale.x = -1;
        legs.add(m);
        return m;
      });
      s.add(a.root, legs);
      this.cast.set(id, { a, legs, feet, up: 0 });
    }
    // Візок із самоваром
    const metal = solid("#8f9a96");
    this.cart.add(box(0.72, 0.05, 0.5, metal, 0, 0.62, 0), box(0.72, 0.05, 0.5, metal, 0, 0.2, 0));
    for (const x of [-0.33, 0.33]) this.cart.add(box(0.04, 0.62, 0.04, metal, x, 0.36, 0.22), box(0.04, 0.62, 0.04, metal, x, 0.36, -0.22));
    const samovar = cut(art("samovar", 256, 320, (c) => {
      c.strokeStyle = INK;
      c.lineWidth = 9;
      const p = (d: string, f: string) => {
        const x = new Path2D(d);
        c.fillStyle = f;
        c.fill(x);
        c.stroke(x);
      };
      p("M96 60 L160 60 L166 90 L90 90 Z", "#c99a3c");
      p("M128 20 m-16 40 L112 34 L144 34 L144 60 Z", "#8a6a34");
      p("M80 90 C40 130 52 220 92 252 L164 252 C204 220 216 130 176 90 Z", "#d9a441");
      p("M88 252 L168 252 L186 306 L70 306 Z", "#8a6a34");
      p("M50 130 C20 120 20 170 52 166 M206 130 C236 120 236 170 204 166", "rgba(0,0,0,0)");
      p("M118 190 L138 190 L140 236 L116 236 Z", "#5a4320");
      c.fillStyle = "rgba(255,248,220,.7)";
      c.beginPath();
      c.ellipse(90, 150, 9, 40, 0.15, 0, 7);
      c.fill();
    }), 0.46, 0.575);
    samovar.position.set(-0.08, 0.92, 0.1);
    this.cart.add(samovar);
    for (let i = 0; i < 3; i++) this.cart.add(box(0.08, 0.13, 0.08, bare("#c2611c"), 0.24, 0.71, -0.12 + i * 0.13));
    for (const x of [-0.28, 0.28]) {
      const w = cut(art("castor", 64, 64, (c) => {
        c.fillStyle = "#14181a";
        c.arc(32, 32, 30, 0, 7);
        c.fill();
        c.fillStyle = "#8f9a96";
        c.fillRect(28, 4, 8, 56);
        c.fillRect(4, 28, 56, 8);
      }), 0.2, 0.2);
      w.position.set(x, 0.1, 0.27);
      this.wheels.push(w);
      this.cart.add(w);
    }
    for (let i = 0; i < 4; i++) {
      const p = glow("#dfe9e2", 0.4, 0);
      (p.material as THREE.MeshBasicMaterial).blending = THREE.NormalBlending;
      this.steam.push(p);
      this.cart.add(p);
    }
    this.cart.position.set(-9, 0, 1.05);
    s.add(this.cart, this.boss.root);
    this.pos.set(0, 1.25, Math.max(6.1, (pitch * v.slots + 1) / 1.147));
    this.look.set(0, 1.2, 0);
  }
  private x(i: number) {
    const n = this.xs.length;
    const p = n > 1 ? this.xs[1] - this.xs[0] : 1;
    return this.xs[0] + i * p;
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "feet");
    for (const l of this.lamps) l.update(t, dt);
    const over = g.phase === "verdict";
    // Мс за годинником візка: перевірки їдуть швидше, частка кроку — та сама
    const T = over ? 24_000 : b.k * 24_000;
    const cx = over ? this.lastX + this.dir * b.ms * 0.0016 * 3 : v.path.length ? this.x(wgCart(v.path, T)) : -9;
    if (!over) {
      const dx = cx - this.lastX;
      if (Math.abs(dx) > 0.002) this.dir = Math.sign(dx);
      for (const w of this.wheels) w.rotation.z -= dx / 0.1;
      if (Math.abs(dx) > 0.004 && Math.floor(t * 2.2) !== Math.floor((t - dt) * 2.2)) this.st.sound("squeak", 0.5);
      this.lastX = cx;
    }
    this.cart.position.x = cx;
    this.cart.rotation.z = Math.sin(t * 23) * 0.012;
    this.steam.forEach((p, i) => {
      const k = (t * 0.7 + i / 4) % 1;
      p.position.set(-0.08 - this.dir * k * 0.3, 1.2 + k * 0.7, 0.12);
      p.scale.setScalar(0.4 + k);
      (p.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.4 * Math.min(1, k * 6);
    });
    this.boss.root.position.set(damp(this.boss.root.position.x || -9, cx - this.dir * 0.78, 9, dt), 0, 0.98);
    this.boss.update(t, 0.7);
    for (const [id, p] of this.cast) {
      const x = this.x(v.at[id] ?? 0);
      const hit = v.caught[id] !== undefined;
      p.up = damp(p.up, v.up[id] || hit ? 1 : 0, 20, dt);
      const near = Math.abs(cx - x) < 1.1 && !over;
      const lost = over && g.dead.includes(id);
      p.a.dress("sit", hit || lost || near ? "fear" : "calm");
      p.a.root.scale.setScalar(0.8);
      p.a.root.position.set(x, 0.72, -0.05);
      p.a.idle(t);
      // Ноги висять і недбало гойдаються
      p.legs.position.set(x, 1.22 + p.up * 0.8, 0.36);
      p.legs.visible = p.up < 0.93;
      p.feet.forEach((m, i) => (m.rotation.z = Math.sin(t * 2.3 + i * 1.7 + p.a.n) * 0.07));
      if (hit && this.first(`h${id}`)) {
        this.st.sound("slam");
        this.st.sound("scream");
        this.st.shake = 0.1;
        this.dread = 0.9;
      }
      if (hit) p.a.root.rotation.z = Math.sin(t * 30) * 0.04 * clamp(1 - (T - v.caught[id]) / 900);
      if (lost) {
        // Стягує з полиці слідом за візком
        const f = ease(clamp((b.k - 0.18) / 0.4));
        p.a.root.position.x = x + this.dir * f * 7;
        p.a.root.position.y = 0.72 - f * 0.9;
        p.a.root.position.z = lerp(-0.05, 0.8, Math.min(1, f * 4));
        p.a.root.rotation.z = -this.dir * Math.min(1.45, f * 5);
        if (f > 0 && this.first(`d${id}`)) this.st.sound("scream");
      }
      this.st.place(id, p.a.crown(this.at).setY(2.52));
    }
    this.dread = damp(this.dread, 0.1, 2, dt);
  }
}

// ---------- Темна шибка: хто бреше ----------

export class MirrorPiece extends Piece {
  private rows: { a: Actor; m: Actor }[] = [];
  private round = -1;
  private people = new THREE.Group();
  private xs = Array.from({ length: 8 }, (_, i) => spread(i, 8, 0.96));
  private lamp = new Lamp(2, 24, "#ffb45c", true, 10);
  private spot = new THREE.PointLight("#ff2a18", 0, 5, 1.2);
  private night = new Night(20, 8, -5, { tint: "#4a5a60", moon: [0, 30] });
  private at = new V();
  constructor(st: Theatre, _g: WgPublic, _guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.add(this.night.group, this.people, this.spot);
    // Одне довге вікно
    s.add(wallWithHoles([0], 8.3, 1.5, 3.18, 4, 8, woodMat("#5b3a28", 12, 0.8), paperMat("#4f7a74", 18, 5), solid("#8a6a34")));
    for (let i = 1; i < 8; i++) s.add(box(0.035, 1.68, 0.1, solid("#6a5026"), (i - 4) * 0.96, 2.34, 0));
    const pane = flat(8.3, 1.7, new THREE.MeshBasicMaterial({ color: "#0c2026", transparent: true, opacity: 0.6, fog: false }), 0, 2.34, -0.1);
    s.add(pane);
    const floor = flat(16, 5, woodMat("#3a2a22", 8, 2), 0, 0, 2);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    this.lamp.root.position.set(0, 4.05, 2.4);
    s.add(this.lamp.root, new THREE.HemisphereLight("#c4dcd4", "#5a4030", 2.3));
    this.pos.set(0, 1.62, 7.05);
    this.look.set(0, 1.62, 0);
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "mirror");
    this.night.update(dt, 0.8);
    this.lamp.update(t, dt);
    if (v.round !== this.round) {
      this.round = v.round;
      this.people.clear();
      this.rows = v.people.map((look, i) => {
        const a = new Actor(look, undefined, i);
        a.dress("stand", "calm");
        a.root.scale.setScalar(0.76);
        a.root.position.set(this.xs[i], 0, 0.55);
        const m = new Actor(i === v.wrong ? (v.twin ?? look) : look, undefined, i);
        m.dress("stand", "calm");
        m.root.scale.set(-0.76, 0.76, 1);
        m.root.position.set(this.xs[i], 1.62, -0.07);
        m.tone("#a6d6cf");
        if (i === v.wrong && !v.twin) m.root.visible = false;
        this.people.add(a.root, m.root);
        return { a, m };
      });
      this.st.sound("flicker");
    }
    const found = v.found;
    this.rows.forEach(({ a, m }, i) => {
      a.idle(t);
      m.idle(t);
      const bad = found && i === v.wrong;
      a.dress("stand", bad ? "fear" : "calm");
      if (bad) {
        m.root.visible = true;
        m.dress("stand", v.twin ? "grin" : "ghost");
        m.root.position.z = damp(m.root.position.z, 0.02, 3, dt);
        m.puppet.position.y = Math.abs(Math.sin(t * 5)) * 0.05;
      }
      this.st.place(`m${i}`, this.at.set(this.xs[i], 1.62, 0.3));
    });
    if (found && this.first(`f${v.round}`)) {
      this.st.sound("laugh");
      this.st.shake = 0.03;
    }
    this.spot.position.set(this.xs[v.wrong], 2.2, 0.9);
    this.spot.intensity = damp(this.spot.intensity, found ? 7 : 0, 8, dt);
    this.dread = damp(this.dread, found ? 0.4 : 0.05, 3, dt);
  }
}

// ---------- Зустрічний ----------

export class OncomingPiece extends Piece {
  private night = new Night(26, 9, -9);
  private train = new THREE.Group();
  private len: number;
  private glare = beam("#ffdf9a", 2, 9, 7, 0);
  private light = new THREE.PointLight("#ffc46a", 0, 14, 1.2);
  private cast: Cast;
  private at = new V();
  private readonly W = 2.75;
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    const v = view(g, "oncoming");
    s.add(this.night.group, this.train, this.light);
    this.len = v.windows.length * this.W;
    const wall = woodMat("#1f4440", 1, 1);
    v.windows.forEach((folk, i) => {
      const x = i * this.W;
      const hole = 2.2;
      // Стіна вагона навколо одного вікна
      for (const [w, h, px, py] of [[this.W, 0.62, 0, 0.31], [this.W, 0.7, 0, 2.6], [(this.W - hole) / 2, 1.65, -(hole + this.W) / 4, 1.44], [(this.W - hole) / 2, 1.65, (hole + this.W) / 4, 1.44]] as const) this.train.add(box(w, h, 0.1, wall, x + px, py, 0));
      this.train.add(flat(hole + 0.1, 1.7, new THREE.MeshBasicMaterial({ color: "#e08f32", fog: false }), x, 1.44, -0.9), box(this.W, 0.06, 0.14, solid("#c99a3c"), x, 0.6, 0.02), box(this.W, 0.06, 0.14, solid("#c99a3c"), x, 2.3, 0.02));
      folk.forEach((look, k) => {
        const a = new Actor(look, undefined, i * 3 + k);
        a.dress("sit", seed(i * 7 + k) > 0.85 ? "grin" : "calm");
        a.root.scale.setScalar(1.08);
        a.root.position.set(x + spread(k, folk.length, 0.74), 0.02, -0.42 + k * 0.03);
        // У тому потязі всі дивляться сюди
        a.tone("#ffd9a0");
        this.train.add(a.root);
      });
    });
    this.light.position.set(0, 1.6, 1.5);
    s.add(this.glare);
    // Рама нашого вікна
    const frame = solid("#2c1c14");
    s.add(box(14, 0.5, 0.2, frame, 0, -0.18, 3), box(14, 0.7, 0.2, frame, 0, 3.3, 3), box(0.6, 5, 0.2, frame, -3.72, 1.5, 3), box(0.6, 5, 0.2, frame, 3.72, 1.5, 3));
    s.add(new THREE.HemisphereLight("#9cc6c0", "#2a2220", 1.5));
    this.cast = new Cast(s, g, guests, g.who);
    this.pos.set(0, 1.5, 9.2);
    this.look.set(0, 1.5, 0);
    this.fov = 27;
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "oncoming");
    this.night.update(dt, v.step === "watch" ? 1.8 : 0.9);
    // Потяг пролітає рівно за час кроку; у вікні поміщається три чужих
    const T = v.step === "watch" && g.phase === "trial" ? clamp((b.k - 0.04) / 0.92) : 1;
    const wob = Math.sin(T * 6.283 * 2) * 0.012;
    const x0 = lerp(6.5, -this.len - 4.2, clamp(T + wob * Math.sin(T * 3.14)));
    // Після вироку чужий потяг стоїть просто навпроти. Потяги так не роблять
    this.train.position.set(g.phase === "verdict" ? lerp(6.5, -7 * this.W, ease(clamp(b.k / 0.18))) : x0, Math.sin(t * 21) * 0.012, 0);
    const pass = T > 0.06 && T < 0.97;
    this.light.intensity = damp(this.light.intensity, pass || g.phase === "verdict" ? 6 + Math.sin(t * 19) * 2 : 0, 8, dt);
    if (T > 0.01 && T < 1 && this.first("pass")) this.st.sound("whistle");
    if (pass && Math.floor(t * 3.4) !== Math.floor((t - dt) * 3.4)) this.st.sound("rumble", 0.3);
    this.st.shake = pass && !this.st.calm ? Math.max(this.st.shake, 0.012) : this.st.shake;
    const told = g.phase === "verdict";
    g.who.forEach((id, i) => {
      const a = this.cast.get(id);
      const lost = told && g.dead.includes(id);
      const n = g.who.length;
      // Після вироку: хто помилився — уже в тому вікні
      a.root.visible = told;
      if (!told) return;
      const f = lost ? ease(clamp((b.k - 0.25) / 0.35)) : 0;
      a.dress(f > 0.9 ? "ghost" : "stand", lost ? (f > 0.9 ? "ghost" : "fear") : "calm");
      a.root.position.set(spread(i, n, Math.min(1.1, 6 / n)), -0.95 + f * 1.05, lerp(2.2, -0.3, f));
      a.root.scale.setScalar(lerp(0.9, 1.1, f));
      a.idle(t);
      if (f > 0 && this.first(`z${id}`)) this.st.sound("poof");
      this.st.place(id, a.crown(this.at));
    });
    this.dread = damp(this.dread, told && g.dead.length ? 0.5 : 0.05, 2, dt);
  }
}

// ---------- Тунель ----------

export class TunnelPiece extends Piece {
  private night = new Night(30, 11, -8, { moon: [3.5, 6.8] });
  private train = new THREE.Group();
  private wheels: THREE.Mesh[] = [];
  private hill: THREE.Mesh;
  private fog = new Mist(16, 1, 1, "#7d9c97", 0.4, [0.8, 1.4], 0.55);
  private flags = new Map<string, THREE.Group>();
  private a: number;
  private b: number;
  private total: number;
  private lights: THREE.Mesh[] = [];
  private eyes: THREE.Mesh[] = [];
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    const v = view(g, "tunnel");
    // Хід рівний: відстань на екрані — це час
    this.total = v.enter + v.inside + 1800;
    this.a = this.x(v.enter);
    this.b = this.x(v.enter + v.inside);
    s.add(this.night.group);
    const loco = locomotive();
    loco.group.scale.setScalar(0.24);
    this.wheels.push(...loco.wheels);
    loco.group.position.x = -0.62;
    this.train.add(loco.group);
    for (let i = 0; i < 3; i++) {
      const c = carriage(6.4, 5, { seed: i + 2, color: i % 2 ? "#3a2a3c" : "#24504a" });
      c.group.scale.setScalar(0.24);
      c.group.position.x = -2.1 - i * 1.6;
      this.wheels.push(...c.wheels);
      this.train.add(c.group);
    }
    s.add(this.train);
    const w = this.b - this.a;
    this.hill = cut(art("hill", 1400, 620, (c) => {
      const gr = c.createLinearGradient(0, 0, 0, 620);
      gr.addColorStop(0, "#9db4a8");
      gr.addColorStop(0.5, "#55736f");
      gr.addColorStop(1, "#2a4144");
      c.fillStyle = gr;
      c.beginPath();
      c.moveTo(0, 620);
      c.lineTo(0, 430);
      for (const [x, y] of [[90, 330], [180, 300], [270, 190], [360, 210], [470, 80], [560, 120], [660, 20], [760, 90], [850, 70], [960, 200], [1060, 190], [1160, 300], [1290, 340], [1400, 440]]) c.lineTo(x, y);
      c.lineTo(1400, 620);
      c.fill();
      c.fillStyle = "#e9efe2";
      c.beginPath();
      c.moveTo(560, 120);
      c.lineTo(660, 20);
      c.lineTo(760, 90);
      c.lineTo(716, 108);
      c.lineTo(690, 84);
      c.lineTo(650, 128);
      c.lineTo(616, 98);
      c.fill();
      c.strokeStyle = "rgba(5,12,14,.7)";
      c.lineWidth = 7;
      for (let i = 0; i < 24; i++) {
        const x = 100 + seed(i) * 1200;
        const y = 240 + seed(i + 40) * 260;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 30 + seed(i + 8) * 60, y + 50 + seed(i + 3) * 60);
        c.stroke();
      }
    }), w + 0.5, 4.3);
    this.hill.position.set((this.a + this.b) / 2, 2.1, 0.45);
    s.add(this.hill);
    // Портали: кам'яні арки
    for (const [x, d] of [[this.a, -1], [this.b, 1]] as const) {
      const p = cut(art("portal", 256, 320, (c) => {
        c.fillStyle = "#8c8a78";
        c.fillRect(0, 20, 256, 300);
        c.fillStyle = "#04070a";
        c.beginPath();
        c.moveTo(44, 320);
        c.lineTo(44, 150);
        c.arc(128, 150, 84, Math.PI, 0);
        c.lineTo(212, 320);
        c.fill();
        c.strokeStyle = "#2a2b26";
        c.lineWidth = 6;
        for (let i = 0; i <= 8; i++) {
          const a = Math.PI + (i / 8) * Math.PI;
          c.beginPath();
          c.moveTo(128 + Math.cos(a) * 84, 150 + Math.sin(a) * 84);
          c.lineTo(128 + Math.cos(a) * 122, 150 + Math.sin(a) * 122);
          c.stroke();
        }
      }), 0.95, 1.2);
      p.position.set(x - d * 0.12, 0.56, 0.5);
      s.add(p);
    }
    const ground = flat(30, 3.2, solid("#1d2f30"), 0, -1.62, 0.6);
    s.add(ground, box(30, 0.05, 0.05, solid("#8a9a96"), 0, 0, 0.3));
    s.add(new THREE.HemisphereLight("#9cc6c0", "#1c2526", 1.5));
    const moon = new THREE.DirectionalLight("#cfe8e4", 1.3);
    moon.position.set(4, 8, 7);
    s.add(moon);
    this.fog.group.position.x = this.b + 1.7;
    s.add(this.fog.group);
    for (const x of [-0.42, 0.42]) {
      const e = glow("#ff5a3a", 0.5, 0);
      e.position.set((this.a + this.b) / 2 + x, 2.7, 0.6);
      this.eyes.push(e);
      s.add(e);
    }
    for (const id of g.who) {
      const f = new THREE.Group();
      const color = guests.find((x) => x.id === id)!.color;
      const a = Actor.of(g.order.indexOf(id), color);
      a.dress("stand", "calm");
      a.root.scale.setScalar(0.5);
      f.add(flat(0.035, 1, bare(color), 0, 0.5, 0), a.root);
      a.root.position.y = 1;
      f.visible = false;
      this.flags.set(id, f);
      s.add(f);
    }
    void this.lights;
    this.pos.set(0, 1.55, 10.6);
    this.look.set(0, 1.55, 0);
    this.fov = 30;
  }
  private x(ms: number) {
    return -5.1 + (ms / this.total) * 10.6;
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "tunnel");
    this.night.update(dt, 0.05);
    const told = g.phase === "verdict";
    const ms = told ? lerp(v.enter, this.total + 1500, ease(clamp(b.k / 0.4))) : b.k * this.total;
    const x = this.x(ms);
    this.train.position.x = x;
    this.train.visible = told || ms < v.enter + v.inside - 60;
    for (const w of this.wheels) w.rotation.z -= dt * 9;
    const inside = !told && ms > v.enter;
    if (inside && this.first("in")) {
      this.st.sound("whistle");
      this.st.lampOut(0.4);
    }
    if (!told && Math.floor(ms / 480) !== Math.floor((ms - dt * 1000) / 480)) this.st.sound(inside ? "heart" : "rumble", 0.4);
    // На виході — туман: побачити потяг до вироку не можна
    this.fog.group.visible = true;
    const thin = told ? clamp(b.k / 0.2) : 0;
    this.fog.group.children.forEach((m, i) => {
      m.position.x = (seed(i + 3) - 0.3) * 3.4 + Math.sin(t * 0.4 + i) * 0.2;
      ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = lerp(0.5, 0.05, thin) * (0.7 + seed(i) * 0.3);
    });
    if (told) {
      // Гора прозоріє: видно, хто де смикнув
      const mat = this.hill.material as THREE.MeshLambertMaterial;
      if (this.first("thin")) {
        mat.transparent = true;
        mat.alphaTest = 0.02;
        mat.alphaToCoverage = false;
        mat.needsUpdate = true;
      }
      mat.opacity = lerp(1, 0.45, thin);
      const order = [...g.who].sort((p, q) => (v.pulls?.[p] ?? 1e6) - (v.pulls?.[q] ?? 1e6));
      let last = -99;
      let row = 0;
      order.forEach((id) => {
        const f = this.flags.get(id)!;
        const p = v.pulls?.[id];
        const at = Math.min(5.3, p === undefined ? 5.3 : this.x(v.enter + p));
        row = at - last < 0.62 ? row + 1 : 0;
        last = at;
        const on = x > at || p === undefined || b.k > 0.42;
        f.visible = on;
        const a = f.children[1];
        f.position.set(at, 0.02, 0.8 + row * 0.03);
        a.position.y = 1 + (row % 3) * 0.55;
        (f.children[0] as THREE.Mesh).scale.y = a.position.y;
        (f.children[0] as THREE.Mesh).position.y = a.position.y / 2;
        if (on && this.first(`p${id}`)) this.st.sound("lamp");
        const lost = g.dead.includes(id);
        const s = lost ? ease(clamp((b.k - 0.6) / 0.25)) : 0;
        if (s > 0 && this.first(`s${id}`)) {
          this.st.sound("eat");
          this.st.shake = 0.06;
        }
        f.position.x = lerp(at, (this.a + this.b) / 2, s);
        f.scale.setScalar(1 - s * 0.9);
        f.position.y = 0.02 + s * 1.9;
        if (on && s < 0.8) this.st.place(id, this.at.set(f.position.x, a.position.y + 1.02 + 0.02, 0.9));
      });
      const e = g.dead.length ? clamp((b.k - 0.5) / 0.1) : 0;
      for (const m of this.eyes) (m.material as THREE.MeshBasicMaterial).opacity = e;
      this.dread = damp(this.dread, e * 0.6, 3, dt);
    } else this.dread = damp(this.dread, inside ? 0.35 + Math.sin(t * 6) * 0.1 : 0, 3, dt);
  }
}

// ---------- Запітніле вікно ----------

export class GlassPiece extends Piece {
  private c: HTMLCanvasElement;
  private g2: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private night = new Night(20, 8, -5, { moon: [2.6, 3.4] });
  private key = "";
  private visitor: Actor;
  private boss = new Conductor(1.05);
  private finger: THREE.Mesh;
  private at = new V();
  private lamp = new Lamp(5, 6, "#ffb45c", false, 8);
  constructor(st: Theatre, _g: WgPublic, _guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.add(this.night.group);
    this.c = document.createElement("canvas");
    this.c.width = 1536;
    this.c.height = 768;
    this.g2 = this.c.getContext("2d")!;
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    s.add(flat(5.2, 2.6, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, fog: false, depthWrite: false }), 0, 1.6, 0));
    s.add(wallWithHoles([0], 5.2, 0.3, 2.9, 3.8, 6, woodMat("#5b3a28", 10, 0.4), paperMat("#4f7a74", 14, 4), solid("#8a6a34"), -0.04));
    this.lamp.root.position.set(-2.95, 3.5, 1);
    s.add(this.lamp.root, new THREE.HemisphereLight("#b8d8d0", "#3a2620", 1.7));
    this.visitor = new Actor({ hat: 0, beard: 0, glasses: false, scarf: false, item: 0, coat: 3 }, "#22303a", 3);
    this.visitor.dress("stand", "grin");
    this.visitor.root.position.set(1.3, 0.1, -0.5);
    this.finger = cut(art("finger", 200, 420, (c) => {
      c.fillStyle = "#dcd3bd";
      c.strokeStyle = INK;
      c.lineWidth = 9;
      c.lineJoin = "round";
      const p = new Path2D("M70 24 C76 2 104 2 108 26 L114 180 C140 170 168 186 170 220 C172 290 160 330 148 414 L58 414 C50 340 30 300 34 250 C34 214 54 196 72 196 Z");
      c.fill(p);
      c.stroke(p);
      c.lineWidth = 6;
      c.stroke(new Path2D("M112 190 C104 214 104 240 110 262 M140 188 C132 214 134 240 140 262 M72 196 C76 230 88 250 100 262 M78 60 H102 M80 110 H104"));
      c.fillStyle = "#8c3a30";
      c.fill(new Path2D("M76 22 C80 8 100 8 103 24 C98 34 82 34 76 22 Z"));
    }), 0.62, 1.3);
    this.finger.geometry.translate(0.03, -0.63, 0);
    this.finger.position.set(9, 0, -0.06);
    (this.finger.material as THREE.MeshLambertMaterial).color.set("#ffffff");
    this.boss.root.position.set(9, -0.1, -0.7);
    s.add(this.visitor.root, this.finger, this.boss.root);
    this.pos.set(0, 1.62, 5.5);
    this.look.set(0, 1.6, 0);
  }
  /** Пара на шибці з пальцевими слідами */
  private paint(marks: { strokes: WgStroke[]; x: number; y: number; s: number; w: number; upto?: number; soft?: number }[], cracks: { x: number; y: number }[]) {
    const c = this.g2;
    const [W, H] = [1536, 768];
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, W, H);
    const gr = c.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, "rgba(92,122,122,.52)");
    gr.addColorStop(1, "rgba(118,148,144,.72)");
    c.fillStyle = gr;
    c.fillRect(0, 0, W, H);
    c.fillStyle = "rgba(205,226,220,.28)";
    for (let i = 0; i < 260; i++) {
      c.beginPath();
      c.arc(seed(i) * W, seed(i + 300) * H, 1.5 + seed(i + 600) * 4, 0, 7);
      c.fill();
    }
    c.globalCompositeOperation = "destination-out";
    c.lineCap = c.lineJoin = "round";
    let tip: [number, number] | null = null;
    for (const m of marks) {
      c.globalAlpha = 1 - (m.soft ?? 0);
      c.lineWidth = m.w;
      const total = m.strokes.reduce((a, s) => a + s.length, 0);
      let left = Math.ceil(total * (m.upto ?? 1));
      for (const s of m.strokes) {
        if (left <= 0) break;
        const part = s.slice(0, left);
        left -= s.length;
        c.beginPath();
        part.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](m.x + (x - 0.5) * m.s, m.y + (y - 0.5) * m.s));
        if (part.length === 1) c.lineTo(m.x + (part[0][0] - 0.5) * m.s + 0.1, m.y + (part[0][1] - 0.5) * m.s);
        c.stroke();
        const [lx, ly] = part[part.length - 1];
        tip = [m.x + (lx - 0.5) * m.s, m.y + (ly - 0.5) * m.s];
        // Вода стікає зі штрихів
        if ((m.upto ?? 1) >= 1) {
          c.lineWidth = m.w * 0.28;
          c.beginPath();
          c.moveTo(m.x + (s[0][0] - 0.5) * m.s, m.y + (s[0][1] - 0.5) * m.s);
          c.lineTo(m.x + (s[0][0] - 0.5) * m.s, m.y + (s[0][1] - 0.5) * m.s + m.s * (0.16 + seed(s.length) * 0.22));
          c.stroke();
          c.lineWidth = m.w;
        }
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    c.strokeStyle = "rgba(240,250,246,.95)";
    for (const k of cracks)
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * 6.283 + seed(i) * 0.4;
        c.lineWidth = 3.5;
        c.beginPath();
        c.moveTo(k.x, k.y);
        for (let q = 1; q < 5; q++) c.lineTo(k.x + Math.cos(a + (seed(i * 5 + q) - 0.5) * 0.4) * q * 48, k.y + Math.sin(a + (seed(i * 5 + q) - 0.5) * 0.4) * q * 48);
        c.stroke();
      }
    this.tex.needsUpdate = true;
    return tip;
  }
  /** Рівномірні точки: палець малює без ривків */
  private dense = (strokes: WgStroke[]) =>
    strokes.map((s) => {
      const out: WgStroke = [s[0]];
      for (let i = 1; i < s.length; i++) {
        const [a, b] = [s[i - 1], s[i]];
        const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02));
        for (let k = 1; k <= n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
      }
      return out;
    });
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "glass");
    this.night.update(dt, 0.4);
    this.lamp.update(t, dt);
    const sign = WG_SIGNS[v.sign];
    this.visitor.idle(t);
    const told = v.step === "told";
    let hand = 9;
    if (v.step === "show") {
      const k = clamp((b.k - 0.08) / 0.52);
      const tip = this.paint([{ strokes: this.dense(sign.strokes), x: 768, y: 384, s: 560, w: 34, upto: k, soft: 0 }], []);
      if (tip && k > 0 && b.k < 0.72) {
        hand = (tip[0] / 1536 - 0.5) * 5.2;
        this.finger.position.y = 1.6 - (tip[1] / 768 - 0.5) * 2.6 + 0.02;
      }
      if (k > 0 && k < 1 && Math.floor(t * 5) !== Math.floor((t - dt) * 5)) this.st.sound("squeak", 0.5);
      this.visitor.root.position.x = damp(this.visitor.root.position.x, clamp(hand, -2, 2) + 0.55, 4, dt);
    } else if (!told) {
      // Знак затягує пара, за склом хтось чекає
      const soft = clamp(b.k * 9);
      const key = `d${Math.round(soft * 20)}`;
      if (key !== this.key) this.paint(soft < 1 ? [{ strokes: sign.strokes, x: 768, y: 384, s: 560, w: 34, soft }] : [], []);
      this.key = key;
      this.visitor.root.position.x = Math.sin(t * 0.35) * 1.9;
    } else {
      const n = g.who.length;
      const cols = n <= 4 ? n : Math.ceil(n / 2);
      const rows = Math.ceil(n / cols);
      const s = Math.min(1536 / (cols + 0.35), rows > 1 ? 290 : 470);
      const at = g.who.map((_, i) => {
        const r = Math.floor(i / cols);
        const inRow = r === rows - 1 ? n - r * cols : cols;
        return { x: 768 + spread(i % cols, inRow, 1536 / cols - 10), y: rows > 1 ? 232 + r * 366 : 410 };
      });
      const dead = b.k > 0.55 ? g.who.flatMap((id, i) => (g.dead.includes(id) ? [at[i]] : [])) : [];
      const key = `t${dead.length}`;
      if (key !== this.key) {
        this.paint(g.who.map((id, i) => ({ strokes: v.drawn![id].strokes, ...at[i], s: s * 0.8, w: rows > 1 ? 15 : 22 })), dead);
        if (dead.length) {
          this.st.sound("glass");
          this.st.shake = 0.1;
        }
      }
      this.key = key;
      g.who.forEach((id, i) => this.st.place(id, this.at.set((at[i].x / 1536 - 0.5) * 5.2, 1.6 - ((at[i].y - s * 0.5) / 768 - 0.5) * 2.6 - (rows > 1 ? 0.05 : -0.02), 0.05)));
      const lost = g.who.findIndex((id) => g.dead.includes(id));
      this.visitor.root.visible = false;
      if (lost >= 0) {
        const k = ease(clamp((b.k - 0.35) / 0.2));
        this.boss.root.position.set((at[lost].x / 1536 - 0.5) * 5.2 * 1.08, -0.35, lerp(-2.4, -0.25, k));
        this.boss.root.scale.setScalar(rows > 1 ? 0.98 : 1.05);
      }
      this.dread = damp(this.dread, dead.length ? 0.75 : 0.1, 3, dt);
    }
    this.boss.update(t);
    this.finger.position.x = hand > 5 ? damp(this.finger.position.x, 9, 2, dt) : hand;
    if (hand < 5) this.finger.rotation.z = Math.sin(t * 3) * 0.06;
  }
}

// ---------- Чай ----------

export class TeaPiece extends Piece {
  private cast: Cast;
  private cups = new Map<string, THREE.Mesh[]>();
  private xs: number[];
  private smoke = new Map<string, THREE.Mesh[]>();
  private lamps = [new Lamp(1, 12, "#ffb45c", true, 9), new Lamp(6, 12, "#ffb45c", false, 9)];
  private boss = new Conductor(1);
  private at = new V();
  private pitch: number;
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    const n = g.who.length;
    this.pitch = clamp(7.4 / n, 0.98, 1.7);
    this.xs = g.who.map((_, i) => spread(i, n, this.pitch));
    s.add(flat(16, 4.4, paperMat("#6a3a34", 18, 5), 0, 2.2, -1.4));
    s.add(box(16, 1, 0.1, woodMat("#5b3a28", 12, 0.6), 0, 0.5, -1.33));
    const cloth = solid("#d9ccae");
    s.add(box(this.pitch * n + 1.2, 0.07, 1.5, cloth, 0, 0.92, 0.55), box(this.pitch * n + 1.2, 0.62, 0.04, solid("#b9a986", art("lace", 512, 128, (c) => {
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 512, 128);
      c.fillStyle = "rgba(40,28,24,.65)";
      for (let i = 0; i < 16; i++) {
        c.beginPath();
        c.arc(16 + i * 32, 96, 9, 0, 7);
        c.fill();
        c.fillRect(i * 32 + 13, 30, 6, 40);
      }
    }, true)), 0, 0.6, 1.3));
    this.lamps.forEach((l, i) => {
      l.root.position.set(i ? 2 : -2, 3.55, 0.9);
      s.add(l.root);
    });
    s.add(new THREE.HemisphereLight("#b8c8b8", "#4a2a20", 1));
    this.cast = new Cast(s, g, guests, g.who);
    const cup = art("tea", 128, 176, (c) => {
      c.fillStyle = "#c2611c";
      c.fillRect(24, 34, 80, 120);
      c.fillStyle = "#e7913a";
      c.fillRect(24, 34, 80, 16);
      c.fillStyle = "rgba(255,240,210,.55)";
      c.fillRect(34, 20, 10, 78);
      c.strokeStyle = "rgba(240,246,240,.9)";
      c.lineWidth = 6;
      c.strokeRect(22, 8, 84, 148);
      c.fillStyle = "#b9bdb2";
      c.strokeStyle = INK;
      c.beginPath();
      c.roundRect(16, 90, 96, 80, 8);
      c.fill();
      c.stroke();
      c.lineWidth = 8;
      c.strokeStyle = "#b9bdb2";
      c.beginPath();
      c.arc(114, 124, 18, -1.6, 1.6);
      c.stroke();
      // На підстаканнику — череп замість вензеля
      c.fillStyle = INK;
      c.beginPath();
      c.arc(64, 122, 18, 0, 7);
      c.fill();
      c.fillRect(54, 130, 20, 18);
      c.fillStyle = "#b9bdb2";
      c.beginPath();
      c.arc(57, 122, 5, 0, 7);
      c.arc(71, 122, 5, 0, 7);
      c.fill();
    });
    g.who.forEach((id) => {
      const list = Array.from({ length: 7 }, () => {
        const m = cut(cup, 0.23, 0.316);
        s.add(m);
        return m;
      });
      this.cups.set(id, list);
      const puffs = Array.from({ length: 5 }, () => {
        const p = glow("#8fd06a", 0.7, 0);
        s.add(p);
        return p;
      });
      this.smoke.set(id, puffs);
    });
    this.boss.root.position.set(0, 0.1, -0.95);
    s.add(this.boss.root);
    this.pos.set(0, 2.05, Math.max(5, (this.pitch * n + 0.5) / 1.147 + 0.5));
    this.look.set(0, 1.36, 0);
  }
  private slot(i: number, seat: number): [number, number, number] {
    const p = Math.min(0.235, (this.pitch * 0.92) / 4);
    const back = i < 4;
    return [this.xs[seat] + (back ? spread(i, 4, p) : spread(i - 4, 3, p)), 1.09, back ? 0.72 : 1.08];
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "tea");
    for (const l of this.lamps) l.update(t, dt);
    this.boss.root.position.x = Math.sin(t * 0.22) * 2.6;
    this.boss.update(t, 0.6);
    const over = g.phase === "verdict";
    g.who.forEach((id, seat) => {
      const a = this.cast.get(id);
      const c = v.cups[id];
      const drinking = v.told && !over && c.last !== null;
      const k = drinking ? b.k : 1;
      const sip = drinking ? clamp(k / 0.3) : 1;
      const dead = c.dead && (over || k > 0.5);
      const lost = over && g.dead.includes(id);
      a.dress("sit", dead || lost ? "fear" : !v.told && !c.out ? (Math.sin(t + seat * 2) > 0.6 ? "fear" : "calm") : "calm");
      a.root.position.set(this.xs[seat], 0.02, 0);
      a.idle(t);
      if (dead || lost) {
        const f = c.dead ? (over ? 1 : ease(clamp((k - 0.62) / 0.22))) : ease(clamp((b.k - 0.3) / 0.2));
        if (this.first(`d${id}`)) {
          this.st.sound(c.dead ? "poof" : "slam");
          this.st.sound("scream");
          this.st.shake = 0.06;
          this.dread = 0.8;
        }
        // Обличчям у скатертину
        a.root.position.y = 0.02 - f * 0.42;
        a.root.position.z = 0;
        a.root.rotation.z = f * 0.42 * (seat % 2 ? 1 : -1);
        this.smoke.get(id)!.forEach((p, i) => {
          const q = (t * 0.55 + i / 5) % 1;
          p.position.set(this.xs[seat] + Math.sin(i * 2 + t) * 0.15, 1.3 + q * 1.3, 0.6);
          p.scale.setScalar(0.5 + q * 1.4);
          (p.material as THREE.MeshBasicMaterial).opacity = (1 - q) * 0.55;
        });
      }
      this.cups.get(id)!.forEach((m, i) => {
        const [x, y, z] = this.slot(i, seat);
        const taken = drinking && c.last === i;
        m.visible = c.left[i] || taken;
        if (taken) {
          const up = sip < 1 ? ease(sip) : 1 - ease(clamp((k - 0.55) / 0.2));
          m.position.set(lerp(x, this.xs[seat] + 0.02, up), lerp(y, 1.52, up), lerp(z, 0.35, up));
          m.rotation.z = up * 0.5;
          if (this.first(`${id}-${i}`)) this.st.sound("drink", 0.7);
        } else {
          m.position.set(x, y, z);
          m.rotation.z = 0;
        }
      });
      this.st.place(id, a.crown(this.at));
    });
    this.dread = damp(this.dread, 0.08, 1.4, dt);
  }
}

// ---------- Семафор ----------

export class SignalsPiece extends Piece {
  private night = new Night(30, 11, -9, { moon: [-6, 6.6], poles: false });
  private lamps: { disc: THREE.Mesh; halo: THREE.Mesh; light: THREE.PointLight; on: number; ray: THREE.Mesh }[] = [];
  private mist = new Mist(9, 18, 0.9, "#8fb0aa", 0.1, [-0.6, 2.2], 0.1);
  private cast: Cast;
  private last = -1;
  private at = new V();
  constructor(st: Theatre, g: WgPublic, guests: Guest[]) {
    super(st);
    const s = this.scene;
    s.fog = new THREE.Fog("#101e23", 8, 26);
    s.add(this.night.group, this.mist.group);
    const iron = solid("#33443f");
    // Сигнальний місток над коліями
    s.add(box(8.4, 0.12, 0.3, iron, 0, 3.72, 0), box(8.4, 0.12, 0.3, iron, 0, 3.25, 0), box(0.2, 4, 0.2, iron, -4, 1.9, 0), box(0.2, 4, 0.2, iron, 4, 1.9, 0));
    for (let i = 0; i < 14; i++) {
      const d = box(0.05, 0.62, 0.05, iron, -3.8 + i * 0.585, 3.48, 0.05);
      d.rotation.z = i % 2 ? 0.75 : -0.75;
      s.add(d);
    }
    WG_LAMPS.forEach((color, i) => {
      const x = spread(i, 4, 1.75);
      const back = new THREE.Mesh(new THREE.CircleGeometry(0.66, 40), solid("#0a0f12"));
      back.position.set(x, 2.62, 0.1);
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.69, 40), solid("#d9cfb2"));
      rim.position.set(x, 2.62, 0.12);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ color, fog: false }));
      disc.position.set(x, 2.62, 0.14);
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.4, 32, 1, true, Math.PI * 0.5, Math.PI), new THREE.MeshLambertMaterial({ color: "#1a2422", side: THREE.DoubleSide }));
      hood.rotation.x = Math.PI / 2;
      hood.position.set(x, 2.62, 0.3);
      const halo = glow(color, 3.2, 0);
      halo.position.set(x, 2.62, 0.4);
      const light = new THREE.PointLight(color, 0, 9, 1.3);
      light.position.set(x, 2.3, 1.2);
      const ray = beam(color, 0.7, 2.6, 3, 0);
      ray.position.set(x, 2.5, 0.45);
      s.add(back, rim, disc, hood, halo, light, ray, box(0.09, 0.5, 0.09, iron, x, 3.1, 0));
      this.lamps.push({ disc, halo, light, on: 0, ray });
    });
    const ground = flat(30, 6, solid("#26383a"), 0, -0.02, 1);
    ground.rotation.x = -Math.PI / 2;
    s.add(ground);
    for (const x of [-2.6, -1.2, 1.2, 2.6]) {
      const r = box(0.07, 0.07, 14, solid("#8a9a96"), x, 0.04, -2);
      s.add(r);
    }
    s.add(new THREE.HemisphereLight("#9cc6c0", "#1c2526", 1.8));
    this.cast = new Cast(s, g, guests, g.who);
    this.pos.set(0, 1.5, 7.6);
    this.look.set(0, 1.86, 0);
  }
  update(b: Beat) {
    const { g, t, dt } = b;
    const v = view(g, "signals");
    this.night.update(dt, 0.02);
    this.mist.update(t, dt);
    let lit = -1;
    const over = g.phase === "verdict";
    if (v.step === "play" && !over) {
      // Частка кроку: 700 мс тиші, тоді по вогню на такт
      const total = 700 + v.seq.length * v.beat;
      const q = b.k * total - 500;
      const i = Math.floor(q / v.beat);
      if (q >= 0 && i < v.seq.length && (q % v.beat) / v.beat < 0.72) lit = i;
    } else if (v.step === "told" && !over) {
      const i = Math.floor(b.k * 1.15 * v.seq.length);
      if (i < v.seq.length && (b.k * 1.15 * v.seq.length) % 1 < 0.72) lit = i;
    }
    if (lit !== this.last) {
      if (lit >= 0) this.st.sound("lamp", 1 + v.seq[lit]);
      this.last = lit;
    }
    const doom = over && g.dead.length ? clamp((b.k - 0.2) / 0.1) : 0;
    this.lamps.forEach((l, i) => {
      const on = doom ? (i === 0 ? 1 : 0) : lit >= 0 && v.seq[lit] === i ? 1 : 0;
      l.on = damp(l.on, on, on ? 40 : 14, dt);
      (l.disc.material as THREE.MeshBasicMaterial).color.set(WG_LAMPS[i]).multiplyScalar(0.16 + l.on * 1.5);
      (l.halo.material as THREE.MeshBasicMaterial).opacity = l.on * 0.85;
      (l.ray.material as THREE.MeshBasicMaterial).opacity = l.on * 0.32;
      l.light.intensity = l.on * 14;
    });
    const n = g.who.length;
    g.who.forEach((id, i) => {
      const a = this.cast.get(id);
      const out = !v.inn.includes(id);
      const lost = over && g.dead.includes(id);
      const x = spread(i, n, Math.min(1.15, 7.4 / n));
      a.dress("stand", (v.fell.includes(id) && v.step === "told") || lost ? "fear" : "calm");
      a.root.scale.setScalar(0.78);
      a.root.position.set(x, 0, 0.95);
      a.idle(t);
      a.tone(out && !over ? "#7d8a88" : "#ffffff");
      if (v.step === "told" && v.fell.includes(id) && this.first(`f${id}${v.level}`)) this.st.sound("zap");
      if (lost) {
        // Червоне світло забирає вгору
        const f = ease(clamp((b.k - 0.32) / 0.4));
        if (f > 0 && this.first(`d${id}`)) {
          this.st.sound("scream");
          this.st.shake = 0.05;
        }
        a.root.position.x = lerp(x, spread(0, 4, 1.75), f);
        a.root.position.y = f * 2.3;
        a.root.scale.setScalar(0.78 * (1 - f * 0.9));
        a.root.rotation.z = f * 3;
        a.root.visible = f < 1;
        if (f > 0.7) return;
      }
      this.st.place(id, a.crown(this.at).add(new V(0, -0.14, 0)));
    });
    this.dread = damp(this.dread, doom * 0.7, 3, dt);
  }
}
