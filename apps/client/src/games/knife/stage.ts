import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { KNIFE, KNIFE_EVENT as E, KNIFE_FLAG as F, KNIFE_FOODS, KNIFE_ITEMS, knifeBounds, knifeClip, knifeUnpack, type KnifeFrame, type KnifeTwist } from "@vechirka/shared";
import { Bits, Puffs, Rings } from "../robots/fx";
import { anchor, flip, softBody } from "./body";
import { bodyGeometry, buildFly, buildItem, buildKitchen, buildRoll, buildTable, Chef, dome, edgeGeometry, rnd } from "./models";
import { faced, skin, type Mood } from "./skin";

export interface StageSetup {
  key: string;
  foods: number[];
  items: number[][];
  zones: number[][];
  twist: KnifeTwist | null;
}
/** Огляд кухні, біг або підсумок */
export type StageView = "show" | "run" | "end";
export type StageEvent = [type: number, x: number, y: number, z: number, v: number, who: number];
/** Кадр із доданим початком координат тіла: середина в нього гуляє від зрізу до зрізу */
type Snap = KnifeFrame & { o3: { x: number; y: number }[]; cuts: number[][] };

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
/** Запізнення показу, мс: щоб завжди було між чим плавно рухатись */
const LAG = 65;
const HALF = KNIFE.w / 2;
const inside = (x: number) => Math.abs(x) < HALF + 0.4;
/** Кожна форма хвилі має свій колір: блакитну обходь, жовту перестрибни, під червоною не стрибай */
export const WAVE_COLORS = ["#7fe9ff", "#7fe9ff", "#ffd23f", "#ff5a4a"];

interface Doll {
  root: THREE.Group;
  body: THREE.Group;
  mesh: THREE.Mesh;
  edge: THREE.LineSegments;
  mats: THREE.MeshStandardMaterial[];
  faces: Record<string, THREE.Texture>;
  fly: THREE.Group;
  dome: THREE.Group;
  cuts: string;
  list: number[];
  mood: Mood;
  hurt: number;
  squash: number;
  x: number;
  y: number;
  z: number;
  flags: number;
  vol: number;
  px: number;
  top: number;
  step: number;
}
interface Piece {
  m: THREE.Object3D;
  geo: THREE.BufferGeometry[];
  v: THREE.Vector3;
  w: THREE.Vector3;
  low: number;
  left: number;
  /** Чий шматок і чи можна його підібрати: номер, куди впаде */
  who: number;
  chunk: { id: number; x: number; z: number; left: number } | null;
}
interface WaveArt {
  g: THREE.Group;
  blade: THREE.Mesh;
  core: THREE.Mesh;
  aim: THREE.Group;
  mats: THREE.MeshBasicMaterial[];
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 16 / 9, 0.3, 230);
  private gl: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private size = { w: 1280, h: 640, top: 0, bottom: 0 };
  quality = { px: 1, bloom: true, shadow: true };
  locked = false;
  private slow = 0;
  private ema = 16;
  private frames = 0;

  private buf: Snap[] = [];
  private offset: number | null = null;
  private pending: { t: number; e: number[] }[] = [];
  private last = 0;
  private time = 0;
  private cuts: number[][] = [];

  private dolls: Doll[] = [];
  private waves = new Map<number, WaveArt>();
  private items: { g: THREE.Group; gone: number; spin?: THREE.Object3D }[] = [];
  private rolls: THREE.Group[] = [];
  private pieces: Piece[] = [];
  private table = new THREE.Group();
  private belts: { map: THREE.Texture; dir: number }[] = [];
  private grills: number[][] = [];
  private gaps: number[][] = [];
  private bits = new Map<number, { ring: THREE.Mesh; p: Piece | null }>();
  /** Тінь долоні й світла смуга навпроти шефа */
  private shade = decal(new THREE.CircleGeometry(KNIFE.palm.r, 40), "#1b0a08", 0.6);
  private rim = decal(new THREE.RingGeometry(KNIFE.palm.r - 0.14, KNIFE.palm.r, 44), "#ff3b2a", 0.95);
  private lane = decal(new THREE.PlaneGeometry(4.1, 3.4), "#ffd23f", 0.4, laneArt());
  private cx = 0;
  private real = 0;
  private chef = new Chef();
  private key = new THREE.DirectionalLight("#ffe2b8", 2.2);
  private hemi = new THREE.HemisphereLight("#a8c8e8", "#7a4a28", 0.75);
  private spot = new THREE.PointLight("#ffb469", 160, 26, 1.6);
  private flash = new THREE.PointLight("#9fefff", 0, 18, 1.6);
  private kitchen = buildKitchen();
  private chunks = new Bits(260, "chunk", inside);
  private sparks = new Bits(160, "spark", inside);
  private puffs = new Puffs(200, false);
  private rings = new Rings(8);
  private tex = new Map<HTMLCanvasElement, THREE.Texture>();
  private setupKey = "";
  private view: StageView = "show";
  private twist: KnifeTwist | null = null;
  private eye = new THREE.Vector3(9, 6, 9);
  private look = new THREE.Vector3(0, 2, -12);
  private from = -6;
  private to = 2;
  private shake = 0;
  private dim = 1;
  private anger = 0;

  labels: (HTMLElement | null)[] = [];
  bars: (HTMLElement | null)[] = [];
  /** Де хто на шляху до шефа: крапки на лінійці */
  dots: (HTMLElement | null)[] = [];
  nerves: HTMLElement | null = null;
  onEvent: (e: StageEvent) => void = () => {};

  constructor(
    canvas: HTMLCanvasElement,
    private calm = false,
  ) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.02;
    const pm = new THREE.PMREMGenerator(this.gl);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    const s = this.scene;
    s.background = new THREE.Color("#0d1a22");
    s.fog = new THREE.Fog("#0d1a22", 40, 175);
    s.add(this.shade, this.rim, this.lane);
    s.add(this.kitchen.group, this.table, this.chef.root, this.hemi, this.key, this.key.target, this.spot, this.flash, this.chunks.mesh, this.sparks.mesh, this.puffs.points, this.rings.group);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    Object.assign(this.key.shadow.camera, { left: -14, right: 14, top: 26, bottom: -14, near: 2, far: 60 });
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.03;
    const rim = new THREE.DirectionalLight("#6fb4ff", 0.35);
    rim.position.set(8, 9, -20);
    s.add(rim);
    const rt = new THREE.WebGLRenderTarget(1280, 640, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.gl, rt);
    this.composer.addPass(new RenderPass(s, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 320), 0.3, 0.45, 1);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  dispose() {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments) o.geometry.dispose();
    });
    for (const t of this.tex.values()) t.dispose();
    this.scene.environment?.dispose();
    this.composer.dispose();
    this.gl.dispose();
  }

  resize(w: number, h: number, top = 0, bottom = 0) {
    if (!w || h <= top + bottom) return;
    this.size = { w, h, top, bottom };
    // Кадр будуємо для місця між панеллю й рядком гравців, а картинку продовжуємо за них
    this.camera.aspect = w / (h - top - bottom);
    this.camera.setViewOffset(w, h - top - bottom, 0, -top, w, h);
    this.applyQuality();
  }
  applyQuality() {
    const { w, h, top, bottom } = this.size;
    const px = Math.min(window.devicePixelRatio || 1, 1.5) * this.quality.px;
    this.gl.setPixelRatio(px);
    this.gl.setSize(w, h, false);
    this.composer.setPixelRatio(px);
    this.composer.setSize(w, h);
    this.bloom.enabled = this.quality.bloom;
    this.key.castShadow = this.quality.shadow;
    this.puffs.mat.uniforms.scale.value = ((h - top - bottom) * px) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }
  private tune(ms: number) {
    if (this.locked || ms > 400) return;
    this.ema = lerp(this.ema, ms, 0.06);
    if (++this.frames < 50) return;
    this.slow = this.ema > 27 ? this.slow + 1 : 0;
    if (this.slow < 30) return;
    this.slow = this.frames = 0;
    this.ema = 16;
    const q = this.quality;
    if (q.px > 0.8) q.px = 0.75;
    else if (q.bloom) q.bloom = false;
    else if (q.px > 0.6) q.px = 0.55;
    else if (q.shadow) q.shadow = false;
    else return;
    this.applyQuality();
  }

  // ---------- Подача ----------

  private texture(c: HTMLCanvasElement) {
    let t = this.tex.get(c);
    if (!t) {
      t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      this.tex.set(c, t);
    }
    return t;
  }

  setup(s: StageSetup) {
    if (s.key === this.setupKey) return;
    this.setupKey = s.key;
    this.twist = s.twist;
    this.buf = [];
    this.offset = null;
    this.pending = [];
    this.cuts = s.foods.map(() => []);
    for (const d of this.dolls) this.scene.remove(d.root);
    for (const p of this.pieces) this.drop(p);
    this.pieces = [];
    for (const w of this.waves.values()) this.scene.remove(w.g, w.aim);
    this.waves.clear();
    this.table.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    this.table.clear();
    const t = buildTable(s.zones);
    this.table.add(t.group);
    this.belts = t.belts;
    this.grills = s.zones.filter((z) => z[0] === 1);
    this.gaps = s.zones.filter((z) => z[0] === 2);
    for (const b of this.bits.values()) this.scene.remove(b.ring);
    this.bits.clear();
    this.rolls = [];
    this.chef.reset();
    // Поки сервер мовчить (пояснення), шеф уже стоїть за дальнім краєм столу
    this.standChef(2.05);
    this.chef.knives(s.twist === "double");
    this.items = s.items.map(([k, x, z], i) => {
      const g = buildItem(KNIFE_ITEMS[k], i);
      g.position.set(x / 100, 0, -z / 100);
      if (KNIFE_ITEMS[k] !== "cucumber") g.rotation.y = i * 1.3;
      this.table.add(g);
      return { g, gone: 0, spin: g.getObjectByName("spin") };
    });
    this.dolls = s.foods.map((f) => this.doll(f));
    this.scene.fog = new THREE.Fog(s.twist === "dark" ? "#04070a" : "#0d1a22", 40, 175);
    this.scene.background = new THREE.Color(s.twist === "dark" ? "#04070a" : "#0d1a22");
    this.from = -6;
    this.to = 2;
  }
  setView(v: StageView) {
    this.view = v;
  }
  /** Здалеку шеф більший, та завжди стоїть за краєм столу: росте від рівня стільниці й відступає назад */
  private standChef(s: number) {
    this.chef.root.position.set(this.cx, (KNIFE.head.y - 7.4) * s, -(KNIFE.len + 2 + 2.6 * s));
    this.chef.root.scale.setScalar(s);
  }
  /** Де на екрані шефова голова: для його реплік */
  headAt() {
    const c = this.chef.root;
    const side = this.project(c.position.x + 1.9 * c.scale.x, c.position.y + 8 * c.scale.x, -c.position.z);
    return { ...side, ko: this.chef.ko };
  }

  private doll(food: number): Doll {
    const f = KNIFE_FOODS[food];
    const root = new THREE.Group();
    const body = new THREE.Group();
    const gloss = f.id === "berry" || f.id === "jelly" ? 0.22 : f.id === "beet" ? 0.35 : 0.62;
    const mats = [skin(food, "out"), faced(food, "run"), skin(food, "in")].map((c, i) => new THREE.MeshStandardMaterial({ map: this.texture(c), roughness: i === 2 ? 0.5 : gloss }));
    if (f.id === "jelly") mats.forEach((m) => ((m.transparent = true), (m.opacity = 0.93)));
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mats);
    mesh.castShadow = mesh.receiveShadow = true;
    const edge = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#1b1420", transparent: true, opacity: 0.55 }));
    body.add(mesh, edge);
    const fly = buildFly(f.color);
    fly.visible = false;
    const lid = dome(0.95, true);
    lid.visible = false;
    root.add(body, fly, lid);
    this.scene.add(root);
    const faces = Object.fromEntries((["run", "hurt", "win", "air"] as Mood[]).map((m) => [m, this.texture(faced(food, m))]));
    const d: Doll = { root, body, mesh, edge, mats, faces, fly, dome: lid, cuts: "", list: [], mood: "run", hurt: 0, squash: 0, x: 0, y: 0, z: 0, flags: 0, vol: 100, px: 0, top: 1, step: Math.random() * 6 };
    this.shape(d, []);
    return d;
  }
  private shape(d: Doll, cuts: number[]) {
    const faces = softBody(knifeUnpack(cuts));
    d.mesh.geometry.dispose();
    d.edge.geometry.dispose();
    d.mesh.geometry = bodyGeometry(faces);
    d.edge.geometry = edgeGeometry(faces);
    d.top = anchor(knifeUnpack(cuts)).top;
    d.list = cuts;
    d.cuts = cuts.join();
  }

  /** Новий зріз: відтятий шмат падає на стіл і лишається лежати */
  private recut(d: Doll, cuts: number[]) {
    if (cuts.join() === d.cuts) return;
    const old = d.list;
    if (cuts.length > old.length && cuts.slice(0, old.length).join() === old.join()) {
      let body = softBody(knifeUnpack(old));
      for (const p of knifeUnpack(cuts.slice(old.length))) {
        const off = knifeClip(body, flip(p));
        body = knifeClip(body, p);
        if (off.length > 3) this.shed(d, off, p);
      }
    } else if (cuts.length) this.poof(d, 0.6);
    this.shape(d, cuts);
  }
  private shed(d: Doll, faces: ReturnType<typeof softBody>, p: number[]) {
    const b = knifeBounds(faces);
    const c = new THREE.Vector3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, -(b.z0 + b.z1) / 2);
    const geo = [bodyGeometry(faces), edgeGeometry(faces)];
    geo.forEach((g) => g.translate(-c.x, -c.y, -c.z));
    const m = new THREE.Group();
    const mesh = new THREE.Mesh(geo[0], [d.mats[0], new THREE.MeshStandardMaterial({ map: d.faces.hurt, roughness: 0.6 }), d.mats[2]]);
    mesh.castShadow = true;
    m.add(mesh, new THREE.LineSegments(geo[1], d.edge.material));
    m.position.set(d.x + c.x, d.y + c.y, -d.z + c.z);
    this.scene.add(m);
    const k = Math.hypot(p[0], p[1]) || 1;
    this.pieces.push({
      m, geo,
      v: new THREE.Vector3((p[0] / k) * rnd(2, 3.4), Math.max(0.6, (p[1] / k) * 4.6) + rnd(0.4, 1.4), rnd(0.6, 2)),
      w: new THREE.Vector3(rnd(-3, 3), rnd(-2, 2), -(p[0] / k) * rnd(3, 6)),
      low: Math.min(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) / 2,
      left: 14,
      who: this.dolls.indexOf(d),
      chunk: null,
    });
    if (this.pieces.length > 40) this.drop(this.pieces.shift()!);
  }
  private drop(p: Piece) {
    this.scene.remove(p.m);
    p.geo.forEach((g) => g.dispose());
  }
  private poof(at: { x: number; y: number; z: number }, size: number) {
    for (let i = 0; i < (this.calm ? 5 : 12); i++) this.puffs.emit(at.x + rnd(-0.4, 0.4), at.y + rnd(0, 0.5), -at.z + rnd(-0.4, 0.4), rnd(-1, 1), rnd(0.4, 1.6), rnd(-1, 1), size, 0.8, 0.7, STEAM);
  }

  // ---------- Кадри ----------

  push(f: KnifeFrame) {
    if (!f.k || f.k.length !== this.dolls.length) return;
    if (this.setupKey && String(f.r) !== this.setupKey) return;
    if (f.b) this.cuts = f.b;
    const cuts = this.cuts;
    const o3 = f.k.map((k, i) => {
      const a = anchor(knifeUnpack(cuts[i] ?? []));
      return { x: k[0] / 100 - a.x, y: k[1] / 100 - a.y };
    });
    this.buf.push({ ...f, o3, cuts });
    if (this.buf.length > 40) this.buf.shift();
    const off = performance.now() - f.t;
    this.offset = this.offset === null || Math.abs(off - this.offset) > 700 ? off : Math.min(this.offset + 0.4, off);
    for (const e of f.e) this.pending.push({ t: f.t, e });
  }

  render(now: number) {
    const ms = this.last ? now - this.last : 16;
    this.last = now;
    const dt = Math.min(0.05, ms / 1000);
    // Падіння шефа йде за справжнім часом: на слабкому комп'ютері підсумок не застане його на ногах
    this.real = Math.min(0.4, ms / 1000);
    this.time += dt;
    this.tune(ms);
    if (this.buf.length && this.offset !== null) {
      const t = performance.now() - this.offset - LAG;
      let i = this.buf.length - 1;
      while (i > 0 && this.buf[i].t > t) i--;
      const a = this.buf[i];
      const b = this.buf[Math.min(i + 1, this.buf.length - 1)];
      const k = b === a ? 0 : Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1)));
      this.play(t);
      this.apply(a, b, k, dt);
    }
    this.stepPieces(dt);
    this.chunks.step(dt);
    this.sparks.step(dt);
    this.puffs.step(dt);
    this.rings.step(dt);
    // Камера наздоганяє за справжнім часом: на слабкому комп'ютері зграя не втече з кадру
    this.moveCamera(Math.min(0.4, ms / 1000));
    this.kitchen.blue.color.setRGB(0.35, 0.95 + Math.sin(this.time * 21) * 0.12, 2.4 + Math.sin(this.time * 17) * 0.4);
    this.composer.render(dt);
    this.moveLabels();
  }

  private play(t: number) {
    while (this.pending.length && this.pending[0].t <= t) {
      const [type, x, y, z, v, who] = this.pending.shift()!.e;
      const e: StageEvent = [type, x / 100, y / 100, z / 100, v, who];
      this.onStageEvent(e);
      this.onEvent(e);
    }
  }
  private onStageEvent([type, x, y, z, v, who]: StageEvent) {
    const d = this.dolls[who];
    const at = { x, y, z: -z };
    const food = d && KNIFE_FOODS[this.foodOf(who)];
    const calm = this.calm ? 0.4 : 1;
    const crumbs = (n: number, up: number) => food && this.chunks.emit(at, Math.round(n * calm), { v: 4, up, life: 1.4, size: 0.2, color: [new THREE.Color(food.color), new THREE.Color(food.inside)] });
    switch (type) {
      case E.swing: {
        // Кут візьмемо з хвилі, що щойно з'явилась
        const w = this.buf.at(-1)?.w.filter((q) => q[1] === who).at(-1);
        this.chef.swing(who, w ? w[4] / 1000 : 0, v);
        break;
      }
      case E.cut:
        d.hurt = 0.75;
        this.shake = Math.max(this.shake, 0.12 + v * 0.5);
        crumbs(8 + v * 26, 4);
        this.flash.position.set(x, y + 1, -z);
        this.flash.intensity = 7;
        break;
      case E.crumble:
        crumbs(60, 6.5);
        this.poof({ x, y, z }, 1.1);
        this.shake = 0.35;
        break;
      case E.stomp:
        d.squash = 1;
        d.hurt = 0.5;
        this.rings.emit(x, -z, 1.4, "#fff2cc");
        break;
      case E.bump:
        if (d) d.squash = Math.max(d.squash, v * 0.5);
        this.sparks.emit(at, Math.round(4 * calm), { v: 3, up: 2.5, life: 0.3, size: 0.5, color: SPARK });
        break;
      case E.land:
        d.squash = Math.max(d.squash, v * 0.55);
        if (v > 1) this.rings.emit(x, -z, 1.6, "#fff2cc");
        break;
      case E.jump:
        d.squash = -0.5;
        break;
      case E.pick:
        this.rings.emit(x, -z, 1.5, v === 0 ? "#b8ff5c" : v === 2 ? "#8fd8ff" : v === 4 ? "#ff8a5c" : "#7dffb0");
        if (v) d.hurt = 0;
        if (v > 2) {
          // Шматок на місці: з підлоги зникає, тіло здригається
          d.squash = 0.8;
          let best: [number, number] | null = null;
          for (const [id, b] of this.bits) {
            const far = Math.hypot(b.ring.position.x - x, b.ring.position.z + z);
            if (!best || far < best[1]) best = [id, far];
          }
          const b = best && this.bits.get(best[0]);
          if (b?.p) this.pieces.splice(this.pieces.indexOf(b.p), 1), this.drop(b.p), (b.p = null);
          this.sparks.emit({ ...at, y: y + 0.6 }, Math.round(18 * calm), { v: 4, up: 5, life: 0.5, size: 0.7, color: SPARK });
        }
        break;
      case E.miss:
        this.sparks.emit(at, Math.round(14 * calm), { v: 5, up: 4, life: 0.4, size: 0.7, color: GLASS });
        this.shake = Math.max(this.shake, 0.2);
        break;
      case E.slam:
        this.shake = 0.6;
        this.rings.emit(x, -z, 3.4, "#ffe08a");
        this.poof({ x, y: 0.2, z }, 1);
        break;
      case E.fall:
        d.hurt = 1.4;
        break;
      case E.sizzle:
        d.squash = -0.6;
        d.hurt = Math.max(d.hurt, 0.25);
        this.poof({ x, y: 0.1, z }, 0.7);
        break;
      case E.shield:
        this.sparks.emit({ ...at, y: y + 0.8 }, Math.round(26 * calm), { v: 6, up: 5, life: 0.7, size: 0.9, color: GLASS });
        break;
      case E.butt:
        this.chef.bonk(v);
        this.shake = 0.3 + v * 0.2;
        this.sparks.emit(at, Math.round(30 * calm), { v: 8, up: 7, life: 0.7, size: 1.1, color: SPARK });
        this.rings.emit(x, -z, 2.4, "#ffe08a", 0.4, y);
        break;
      case E.ko:
        this.chef.ko = true;
        this.shake = 0.9;
        this.sparks.emit(at, Math.round(90 * calm), { v: 12, up: 11, life: 1.2, size: 1.6, color: SPARK });
        break;
      case E.fly:
        this.rings.emit(x, -z, KNIFE.fly.r, "#d8f2ff");
    }
  }
  private foods: number[] = [];
  private foodOf = (i: number) => this.foods[i] ?? 0;
  setFoods(f: number[]) {
    this.foods = f;
  }

  private apply(a: Snap, b: Snap, k: number, dt: number) {
    const dark = this.twist === "dark" && this.view === "run";
    this.dim = damp(this.dim, dark ? 0.1 : 1, 2.5, dt);
    this.key.intensity = 2.2 * this.dim;
    this.hemi.intensity = 0.75 * Math.max(0.16, this.dim);
    this.scene.environmentIntensity = 0.34 * Math.max(0.2, this.dim);
    this.flash.intensity = damp(this.flash.intensity, 0, 9, dt);

    this.dolls.forEach((d, i) => {
      const p = a.k[i];
      const q = b.k[i];
      this.recut(d, a.cuts[i] ?? []);
      const X = lerp(a.o3[i].x, b.o3[i].x, k);
      const Y = lerp(a.o3[i].y, b.o3[i].y, k);
      const Z = lerp(p[2], q[2], k) / 100;
      const vx = (X - d.x) / Math.max(dt, 0.001);
      d.x = X;
      d.y = Y;
      d.z = Z;
      d.flags = p[3];
      d.vol = p[4];
      const f = p[3];
      const fly = !!(f & F.fly);
      d.body.visible = !fly;
      d.fly.visible = fly;
      d.root.position.set(X, fly ? lerp(p[1], q[1], k) / 100 : Y, -Z);
      if (fly) {
        d.root.position.x = lerp(p[0], q[0], k) / 100;
        d.fly.rotation.set(0, Math.PI, Math.sin(this.time * 5 + i) * 0.15);
        d.fly.children.forEach((w) => w.name === "wing" && (w.rotation.y = Math.sin(this.time * 70 + i) * 0.7 * (w.position.x > 0 ? 1 : -1)));
        d.dome.visible = false;
        return;
      }
      d.hurt = Math.max(0, d.hurt - dt);
      d.squash = damp(d.squash, 0, 9, dt);
      const run = this.view === "run" && !(f & F.air);
      d.step += dt * (f & F.fast ? 26 : 15);
      // Перевальцем: з боку на бік навколо низу
      const waddle = run && !this.calm ? Math.sin(d.step) * 0.055 : 0;
      d.px = damp(d.px, Math.max(-1, Math.min(1, vx / 6)), 10, dt);
      const low = anchorY(d);
      d.body.rotation.set(f & F.butt ? -this.time * 14 : f & F.stun ? 0.12 : -0.04, d.px * -0.22 + (this.view === "end" ? Math.sin(this.time * 2 + i) * 0.2 : 0), -d.px * 0.16 + waddle);
      const sq = d.squash * 0.42 + (f & F.stun ? 0.14 : 0);
      d.body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
      d.body.position.y = low * sq + (run && !this.calm ? Math.abs(Math.cos(d.step)) * 0.05 : 0);
      const mood: Mood = d.hurt > 0 || f & F.stun ? "hurt" : this.view !== "run" ? (this.view === "end" && this.chef.ko ? "win" : "run") : f & F.air ? "air" : "run";
      if (mood !== d.mood) {
        d.mood = mood;
        d.mats[1].map = d.faces[mood];
      }
      d.mats.forEach((m) => {
        // У темряві кубики ледь світяться самі: інакше себе не знайти
        m.emissive.set(d.hurt > 0.55 ? "#ff4030" : "#ffffff");
        m.emissiveIntensity = d.hurt > 0.55 ? 0.35 : (1 - this.dim) * 0.2;
        if (m.emissiveIntensity && d.hurt <= 0.55) m.emissiveMap = m.map;
        else m.emissiveMap = null;
      });
      d.dome.visible = !!(f & F.shield);
      d.dome.position.set(0, low + 0.02, 0);
      if (f & F.fast && Math.random() < 0.5) this.puffs.emit(X + rnd(-0.3, 0.3), 0.2, -Z + 0.5, 0, 0.5, rnd(1, 2), 0.35, 0.9, 0.45, GREEN);
    });

    // Хвилі
    const seen = new Set<number>();
    for (const q of b.w) {
      const p = a.w.find((o) => o[0] === q[0]) ?? q;
      seen.add(q[0]);
      this.wave(p, q, k, dt);
    }
    for (const [id, w] of this.waves)
      if (!seen.has(id)) {
        this.scene.remove(w.g, w.aim);
        w.mats.forEach((m) => m.dispose());
        this.waves.delete(id);
      }

    // Роли
    b.o.forEach(([x, z], i) => {
      let r = this.rolls[i];
      if (!r) this.table.add((r = this.rolls[i] = buildRoll()));
      r.visible = true;
      r.position.set(x / 100, 0.8, -lerp(a.o[i]?.[1] ?? z, z, k) / 100);
      r.rotation.x = r.position.z / 0.8;
    });
    for (let i = b.o.length; i < this.rolls.length; i++) this.rolls[i].visible = false;

    this.items.forEach((it, i) => {
      if (a.i[i] === "1") it.gone = Math.min(1, it.gone + dt * 5);
      it.g.visible = it.gone < 1;
      it.g.scale.setScalar(1 - it.gone);
      if (it.spin) {
        it.spin.rotation.y = this.time * 1.8;
        it.spin.position.y += (0.6 + Math.sin(this.time * 2.6 + i) * 0.1 - it.spin.position.y) * 0.2;
      }
    });

    this.snacks(a, dt);
    for (const b of this.belts) b.map.offset.x -= b.dir * dt * 1.64;
    for (const [, z0, z1] of this.grills)
      if (Math.abs(z0 / 100 - this.leadZ) < 40 && Math.random() < (this.calm ? 0.06 : 0.22)) this.puffs.emit(rnd(-HALF, HALF), 0.1, -rnd(z0, z1) / 100, 0, rnd(0.8, 1.6), 0, 0.7, 1.4, 0.3, STEAM);

    // Шеф: здалеку трохи більший, ніж насправді, щоб його злість було видно з першого метра
    this.anger = damp(this.anger, a.h[1] / 100, 3, dt);
    this.cx = lerp(a.h[3], b.h[3], k) / 100;
    const dist = KNIFE.len + 4.6 + this.eye.z;
    const s = 1 + 1.05 * smooth((dist - 24) / 80);
    this.standChef(s);
    const c = this.chef.root.position;
    const [px, pz, on] = a.p;
    this.chef.slap(a.p.length ? on > 100 ? new THREE.Vector3((px / 100 - c.x) / s, (0.42 - c.y) / s, (-pz / 100 - c.z) / s) : new THREE.Vector3(-4.6, 7.6, 2.6) : null, on > 100);
    this.chef.nerves(a.h[0] / 100);
    this.chef.glee = this.view === "end" && !this.chef.ko;
    this.chef.step(dt, this.anger, a.h[2] / 100 - this.cx, this.calm, this.real);
    this.shade.visible = this.rim.visible = a.p.length > 0 && on <= 100;
    if (this.shade.visible) {
      this.shade.position.set(px / 100, 0.02, -pz / 100);
      this.rim.position.set(px / 100, 0.025, -pz / 100);
      this.shade.scale.setScalar(0.25 + (on / 100) * 0.75);
    }
    const near = this.leadZ > KNIFE.len - KNIFE.ring && this.view === "run" && !this.chef.ko;
    this.lane.visible = near;
    this.lane.position.set(this.cx, 0.018, -(KNIFE.len - 1.6));
    (this.lane.material as THREE.MeshBasicMaterial).opacity = this.calm ? 0.45 : 0.4 + Math.sin(this.time * 6) * 0.12;
    this.spot.position.set(4, 9 * s, -(KNIFE.len - 5));
    this.spot.distance = 40 * s;
    this.spot.intensity = 18 * s * s;
    if (this.anger > 0.45 && !this.chef.ko && Math.random() < this.anger * (this.calm ? 0.15 : 0.5))
      for (const q of [-1, 1]) this.puffs.emit(c.x + q * 2.1 * s, c.y + 7.6 * s, c.z, q * 3.4, 1.4, 0, 0.7 * s, 1.6, 0.7, STEAM);
    if (this.nerves) this.nerves.style.width = `${a.h[0]}%`;
  }

  /** Відтяті шматки, які ще можна підібрати: кільце кольору власника, а сам шмат підстрибує */
  private snacks(f: Snap, dt: number) {
    for (const [id, who, x, z, left] of f.c) {
      let b = this.bits.get(id);
      if (!b) {
        const ring = decal(new THREE.RingGeometry(0.62, 0.78, 36), KNIFE_FOODS[this.foodOf(who)].inside, 0.95);
        ring.position.set(x / 100, 0.03, -z / 100);
        this.scene.add(ring);
        const p = [...this.pieces].reverse().find((q) => q.who === who && !q.chunk && q.left > 13) ?? null;
        if (p) {
          // Рівно стільки сили, щоб упасти туди, де його чекає сервер
          const t = KNIFE.chunk.fly;
          p.chunk = { id, x: x / 100, z: -z / 100, left };
          p.v.set((x / 100 - p.m.position.x) / t, (p.low + 0.1 - p.m.position.y) / t + 7.5 * t, (-z / 100 - p.m.position.z) / t);
        }
        this.bits.set(id, (b = { ring, p }));
      }
      if (b.p?.chunk) b.p.chunk.left = left;
      const blink = left < 30 && !this.calm ? 0.35 + 0.6 * Math.abs(Math.sin(this.time * 9)) : 0.95;
      (b.ring.material as THREE.MeshBasicMaterial).opacity = blink;
      b.ring.scale.setScalar(damp(b.ring.scale.x, 1 + (this.calm ? 0 : Math.sin(this.time * 7) * 0.08), 12, dt));
    }
    for (const [id, b] of this.bits) {
      if (f.c.some((c) => c[0] === id)) continue;
      this.scene.remove(b.ring);
      b.ring.geometry.dispose();
      if (b.p) b.p.chunk = null;
      this.bits.delete(id);
    }
  }

  private wave(p: number[], q: number[], k: number, dt: number) {
    const [id, kind, x, y, a, hl, , ready] = q;
    const color = WAVE_COLORS[kind];
    let w = this.waves.get(id);
    const H = hl / 100;
    if (!w) {
      const glow = new THREE.Color(color).multiplyScalar(1.5);
      const mats = [
        new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, fog: false }),
        new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffffff").multiplyScalar(1.7), transparent: true, depthWrite: false, toneMapped: false, fog: false }),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.15), transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false, fog: false }),
      ];
      const g = new THREE.Group();
      const blade = new THREE.Mesh(crescent(H), mats[0]);
      const core = new THREE.Mesh(new THREE.BoxGeometry(H * 2, 0.045, 0.1), mats[1]);
      g.add(blade, core);
      g.rotation.z = a / 1000;
      // Приціл: де саме пройде лезо, штрихами перед носом у кубиків
      const aim = new THREE.Group();
      const line = new THREE.Group();
      line.rotation.z = a / 1000;
      const n = Math.max(5, Math.round(H * 4));
      for (let i = 0; i < n; i++) line.add(new THREE.Mesh(new THREE.BoxGeometry((H * 2) / n - 0.16, 0.05, 0.05), mats[2])).children.at(-1)!.position.setX(-H + ((i + 0.5) * H * 2) / n);
      line.position.set(x / 100, y / 100, 0);
      aim.add(line);
      if (kind < 2) {
        // Смуга на дошці: у ній стояти не варто
        const c = Math.abs(Math.cos(a / 1000));
        const wide = Math.max(0.14, Math.min(1, (c / Math.max(0.1, Math.abs(Math.sin(a / 1000)))) * 1));
        const cx = x / 100 + ((0.5 - y / 100) * Math.cos(a / 1000)) / (Math.sin(a / 1000) || 1);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, 15), mats[2]);
        m.rotation.x = -Math.PI / 2;
        m.position.set(cx, 0.03, 4);
        aim.add(m);
      }
      this.scene.add(g, aim);
      w = { g, blade, core, aim, mats };
      this.waves.set(id, w);
    }
    const z = lerp(p[6], q[6], k) / 100;
    const live = p[7] >= 100;
    const lead = this.leadZ;
    w.g.visible = live;
    w.g.position.set(x / 100, y / 100, -z);
    const s = smooth((z - lead - 8) / 60);
    // Здалеку хвиля товща: інакше її видно лише в останню мить
    w.core.scale.set(1, 1 + s * 4.5, 1);
    w.blade.scale.set(1, 1, 1 + s * 1.5);
    const near = z < lead - 1;
    w.aim.visible = !near;
    w.aim.position.z = -(lead + 5.2);
    const blink = this.calm ? 0.7 : live ? 0.95 : 0.45 + 0.35 * Math.sin(this.time * 20);
    w.mats[2].opacity = damp(w.mats[2].opacity, blink * (0.35 + 0.65 * Math.min(1, ready / 60)), 20, dt);
  }
  private leadZ = 0;

  private stepPieces(dt: number) {
    this.pieces = this.pieces.filter((p) => {
      p.left -= dt;
      if (p.left < 0) return this.drop(p), false;
      const c = p.chunk;
      if (c && p.m.position.y <= p.low + 0.12 && p.v.y < 0) {
        // Лежить і чекає на господаря: трохи висить у повітрі, щоб було видно
        p.m.position.set(c.x, p.low + 0.12 + (this.calm ? 0.1 : 0.14 + Math.sin(this.time * 6) * 0.1), c.z);
        p.v.set(0, -0.01, 0);
        p.w.set(0, 0, 0);
        p.m.rotation.y += dt * 2.4;
        return true;
      }
      const hole = this.gaps.some((q) => -p.m.position.z > q[1] / 100 && -p.m.position.z < q[2] / 100);
      const on = !hole && Math.abs(p.m.position.x) < HALF + 0.3 && p.m.position.y > -0.6;
      p.v.y -= 15 * dt;
      p.m.position.addScaledVector(p.v, dt);
      if (on && p.m.position.y < p.low + 0.02 && p.v.y < 0) {
        p.m.position.y = p.low + 0.02;
        p.v.y *= -0.24;
        p.v.x *= 0.72;
        p.v.z *= 0.72;
        p.w.multiplyScalar(0.55);
        if (p.v.length() < 0.5) p.v.set(0, 0, 0), p.w.set(0, 0, 0);
      }
      p.m.rotation.x += p.w.x * dt;
      p.m.rotation.y += p.w.y * dt;
      p.m.rotation.z += p.w.z * dt;
      if (p.left < 0.5) p.m.scale.setScalar(p.left * 2);
      return true;
    });
  }

  private moveCamera(dt: number) {
    const alive = this.dolls.filter((d) => !(d.flags & F.fly) && !(d.flags & F.butt));
    const all = alive.length ? alive : this.dolls;
    const lead = all.reduce((m, d) => Math.max(m, d.z), -9);
    const tail = all.reduce((m, d) => Math.min(m, d.z), 1e9);
    this.leadZ = damp(this.leadZ, lead, Math.abs(lead - this.leadZ) > 6 ? 30 : 5, dt);
    if (all.length) {
      this.from = damp(this.from, Math.max(tail, lead - 7), 3, dt);
      this.to = damp(this.to, lead, 3, dt);
    }
    const at = new THREE.Vector3();
    const eye = new THREE.Vector3();
    if (this.view === "show") {
      // Поки пояснюють — повільний проїзд повз кубики
      const a = this.calm ? 0.5 : 0.5 + Math.sin(this.time * 0.2) * 0.28;
      eye.set(Math.sin(a) * 6.8, 2.7, 1.5 + Math.cos(a) * 6.4);
      at.set(-1.4, 1.5, -6);
    } else {
      const boss = smooth((this.to - (KNIFE.len - 20)) / 12);
      const mid = all.length ? all.reduce((s, d) => s + d.x, 0) / all.length : 0;
      const wide = this.to - this.from;
      const back = this.from - 5.6 - wide * 0.12;
      // Біля шефа камера стоїть на місці: кубики літають туди-сюди, а кадр ні
      eye.set(mid * 0.2 * (1 - boss), lerp(3.9 + wide * 0.2, 5.6, boss), -lerp(back, Math.min(back, KNIFE.len - KNIFE.ring - 6.4), boss));
      at.set(mid * 0.1 * (1 - boss), lerp(1, 1.7, boss), -lerp(this.to + 6.5, KNIFE.len + 3, boss));
      if (this.view === "end") {
        eye.set(4.4, 3.4, -(this.from - 6.5));
        at.set(0, 3, -(this.to + 6));
        // Шеф лежить підборіддям на столі: дивимось на нього поверх таблички
        if (this.chef.ko) eye.set(this.cx + 2.6, 4.2, -(KNIFE.len - 8.5)), at.set(this.cx, -1.6, -(KNIFE.len + 3));
      }
    }
    const jump = this.eye.distanceTo(eye) > 40;
    const r = jump ? 1 : 1 - Math.exp(-(this.view === "run" ? 6 : 2) * dt);
    this.eye.lerp(eye, r);
    this.look.lerp(at, r);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const q = this.calm ? 0 : this.shake * this.shake * 0.8;
    this.camera.position.copy(this.eye).add(new THREE.Vector3(rnd(-q, q), rnd(-q, q), 0));
    this.camera.lookAt(this.look);
    // Світло йде слідом, інакше тіней на такий довгий стіл не вистачить
    this.key.target.position.set(0, 0, this.eye.z - 14);
    this.key.position.set(-9, 19, this.eye.z - 4);
  }

  project(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, -z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h };
  }
  private shown = 0;
  private wide: number[] = [];
  private moveLabels() {
    if (this.shown++ % 20 === 0) this.wide = this.labels.map((el) => el?.offsetWidth ?? 0);
    const tall = this.labels[0]?.offsetHeight ?? 24;
    /** Уже зайняті місця: підпис, що налазить на сусідній, підіймаємо */
    const taken: { x: number; y: number; w: number }[] = [];
    const order = this.dolls.map((_, i) => i).sort((a, b) => this.dolls[a].z - this.dolls[b].z);
    const spots: { x: number; y: number }[] = [];
    for (const i of order) {
      const d = this.dolls[i];
      const fly = !!(d.flags & F.fly);
      const p = this.project(fly ? d.root.position.x : d.x + centre(d), fly ? d.root.position.y + 0.45 : d.y + anchorY(d) + d.top + 0.22, d.z);
      // Летить лобом чи під стіл — підпис лише заважає
      if (d.flags & (F.butt | F.fell)) continue;
      const w = this.wide[i] / 2;
      const x = Math.max(w + 4, Math.min(this.size.w - w - 4, p.x));
      let y = Math.min(this.size.h - this.size.bottom - 4, p.y);
      for (let n = 0; n < 8; n++) {
        const hit = taken.find((t) => Math.abs(t.x - x) < t.w + w + 2 && Math.abs(t.y - y) < tall + 1);
        if (!hit) break;
        y = hit.y - tall - 2;
      }
      taken.push({ x, y, w });
      spots[i] = { x, y: Math.max(this.size.top + 30, y) };
    }
    this.dolls.forEach((d, i) => {
      const el = this.labels[i];
      const fly = !!(d.flags & F.fly);
      if (el) {
        el.style.opacity = spots[i] ? "" : "0";
        if (spots[i]) el.style.transform = `translate(-50%,-100%) translate(${spots[i].x.toFixed(1)}px,${spots[i].y.toFixed(1)}px)`;
        el.classList.toggle("kf-tag-fly", fly);
      }
      const bar = this.bars[i];
      if (bar) bar.textContent = fly ? "муха" : `${d.vol}%`;
      const dot = this.dots[i];
      if (dot) {
        dot.style.left = `${Math.max(0, Math.min(100, (d.z / KNIFE.len) * 100)).toFixed(1)}%`;
        dot.style.opacity = fly ? "0.3" : "1";
      }
    });
  }
}

const boxes = new WeakMap<number[], { x: number; y: number; top: number }>();
function box(d: Doll) {
  let b = boxes.get(d.list);
  if (!b) boxes.set(d.list, (b = anchor(knifeUnpack(d.list))));
  return b;
}
const anchorY = (d: Doll) => box(d).y;
const centre = (d: Doll) => box(d).x;
const smooth = (k: number) => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};
/** Серп повітря: лезо попереду, хвіст позаду */
function crescent(h: number) {
  const n = 28;
  const p: number[] = [];
  const at = (t: number, back: number): [number, number, number] => [t * h, 0, -(t * t * 0.9 * Math.min(1.4, h * 0.5)) - back * (1 - t * t)];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 - 1;
    const b = ((i + 1) / n) * 2 - 1;
    p.push(...at(a, 0), ...at(b, 0), ...at(b, 2.6), ...at(a, 0), ...at(b, 2.6), ...at(a, 2.6));
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
}
function decal(geo: THREE.BufferGeometry, color: string, opacity: number, map?: THREE.Texture) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, map: map ?? null }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  m.visible = true;
  return m;
}
/** Смуга, з якої дістають до шефа: стрілки до краю столу */
const laneArt = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff66";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#fff";
  g.lineWidth = 10;
  g.strokeRect(5, 5, 246, 246);
  g.lineWidth = 20;
  for (const y of [70, 130, 190]) g.beginPath(), g.moveTo(78, y + 26), g.lineTo(128, y - 16), g.lineTo(178, y + 26), g.stroke();
  return new THREE.CanvasTexture(c);
};
const hdr = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const SPARK = [hdr(2.2, 1.6, 0.6), hdr(2.2, 1, 0.3), hdr(2.2, 2, 1.6)];
const GLASS = [hdr(1.2, 1.9, 2.4), hdr(2, 2.2, 2.4)];
const STEAM = new THREE.Color("#e6edf0");
const GREEN = new THREE.Color("#a6e04a");
