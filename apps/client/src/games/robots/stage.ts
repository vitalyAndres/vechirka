import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  ROB_ARENA,
  ROB_BLADE_R,
  ROB_CRATES,
  ROB_DISC_R,
  ROB_EVENT as E,
  ROB_FLAG as F,
  ROB_GRILL_R,
  ROB_GRILLS,
  ROB_OIL,
  ROB_RAILS,
  ROB_SPRING_R,
  ROB_SPRINGS,
  ROB_TEAMS,
  ROB_WALLS,
  type RobFrame,
  type RobKind,
  type RobPart,
  type RobTwist,
} from "@vechirka/shared";
import { Bits, Puffs, Rings } from "./fx";
import { buildRobot, disposeRig, hazardTexture, PIVOT, ROOF, sawBlade, type Rig } from "./models";
import { crateIcon, discArt, floorTexture, FLOOR, grate, grateGlow, Marks, roughTexture } from "./textures";

export interface StageSetup {
  /** Нова арена (раунд) — чистимо сліди */
  key: string;
  kinds: RobKind[];
  colors: string[];
  parts: RobPart[][];
  teams: number[] | null;
  twist: RobTwist | null;
}
/** Куди дивиться камера: огляд, бій або переможець */
export type StageView = { t: "show" } | { t: "fight" } | { t: "win"; who: number };
export interface Quality {
  px: number;
  bloom: boolean;
  shadow: boolean;
}
export type StageEvent = [type: number, x: number, y: number, z: number, v: number, who: number];

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Запізнення показу, мс: щоб завжди було між чим плавно рухатись */
const LAG = 90;
const PIT = -13;
/** Машини малюємо трохи більшими за їхні тіла: краще видно з дивана */
const SCALE = 1.16;
const UP = new THREE.Vector3(0, 1, 0);

interface Bot {
  rig: Rig;
  kind: RobKind;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  x: number;
  y: number;
  z: number;
  a: number;
  arm: number;
  spin: number;
  heat: number;
  hp: number;
  flags: number;
  gone: boolean;
  smoke: number;
  px: number;
  py: number;
}

export function insideArena(x: number, y: number) {
  const { hx, hy, cut } = ROB_ARENA;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  return ax < hx && ay < hy && ax - hx + ay - hy < -cut;
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 16 / 9, 1, 160);
  private gl: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private sun!: THREE.SpotLight;
  /** top — висота панелі платформи, що лежить поверх сцени */
  private size = { w: 1280, h: 640, top: 0 };
  quality: Quality = { px: 1, bloom: true, shadow: true };
  /** Перевірки самі задають якість */
  locked = false;
  private slow = 0;
  private ema = 16;
  private frames = 0;

  private buf: RobFrame[] = [];
  private offset: number | null = null;
  private pending: { t: number; e: number[] }[] = [];
  private last = 0;
  private time = 0;

  private bots: Bot[] = [];
  private setupKey = "";
  private floorKey = "";
  private view: StageView = { t: "show" };
  private look = new THREE.Vector3(0, 0, 0.4);
  private eye = new THREE.Vector3(0, 24, 26);
  private shake = 0;
  private cheer = 0;

  private sparks = new Bits(460, "spark", insideArena);
  private chunks = new Bits(220, "chunk", insideArena);
  private fire = new Puffs(900, true);
  private smoke = new Puffs(420, false);
  private rings = new Rings(10);
  private marks = new Marks();
  private lamps: { light: THREE.PointLight; left: number; life: number; power: number }[] = [];
  private flames: THREE.PointLight[] = [];
  private walls: { group: THREE.Group; panel: THREE.Mesh; lamp: THREE.MeshStandardMaterial; hp: number; lean: number; push: number }[] = [];
  private flying: { o: THREE.Object3D; vx: number; vy: number; vz: number; rx: number; rz: number }[] = [];
  private twist = new THREE.Group();
  private traps: { mesh: THREE.Object3D; mat: THREE.MeshStandardMaterial; x: number; y: number; kind: "grill" | "spring"; up: number }[] = [];
  private blades: THREE.Group[] = [];
  private disc: THREE.Mesh | null = null;
  private crates: { g: THREE.Group; ring: THREE.Mesh }[] = [];
  private drones: { g: THREE.Group; mark: THREE.Mesh; props: THREE.Mesh[]; who: number }[] = [];
  private nuts: { g: THREE.Mesh; mark: THREE.Mesh }[] = [];
  private lava!: THREE.ShaderMaterial;
  private crowd!: THREE.InstancedMesh;
  private crowdAt: { x: number; y: number; z: number; k: number }[] = [];
  private beams: { o: THREE.Object3D; k: number }[] = [];
  private tex: Record<string, THREE.Texture> = {};

  /** Підписи над машинами: рухаємо їх самі, без React */
  labels: (HTMLElement | null)[] = [];
  bars: (HTMLElement | null)[] = [];
  /** Невидимі мітки бортів — туди прилітає альбатрос */
  spots: (HTMLElement | null)[] = [];
  onEvent: (e: StageEvent, bot: { x: number; y: number } | null) => void = () => {};
  onSpin: (saw: number, fire: number) => void = () => {};

  constructor(
    private canvas: HTMLCanvasElement,
    private calm = false,
    alpha = false,
  ) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: "high-performance", preserveDrawingBuffer: alpha });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 0.92;
    const pm = new THREE.PMREMGenerator(this.gl);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.26;
    pm.dispose();
    if (alpha) return;
    this.scene.background = new THREE.Color("#07080d");
    this.scene.fog = new THREE.Fog("#0a0a10", 40, 92);
    this.build();
    const rt = new THREE.WebGLRenderTarget(1280, 640, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.gl, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 320), 0.42, 0.5, 1);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  dispose() {
    for (const b of this.bots) disposeRig(b.rig);
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose();
    });
    this.marks.tex.dispose();
    for (const t of Object.values(this.tex)) t.dispose();
    this.scene.environment?.dispose();
    this.composer?.dispose();
    this.gl.dispose();
  }

  resize(w: number, h: number, top = 0) {
    if (!w || h <= top) return;
    this.size = { w, h, top };
    // Кадр будуємо для місця під панеллю, а картинку продовжуємо вгору, за неї: бій під кнопки не заходить
    this.camera.setViewOffset(w, h - top, 0, -top, w, h);
    this.applyQuality();
  }
  applyQuality() {
    const { w, h, top } = this.size;
    const px = Math.min(window.devicePixelRatio || 1, 1.5) * this.quality.px;
    this.gl.setPixelRatio(px);
    this.gl.setSize(w, h, false);
    this.composer?.setPixelRatio(px);
    this.composer?.setSize(w, h);
    if (this.bloom) {
      this.bloom.enabled = this.quality.bloom;
      this.bloom.resolution.set((w * px) / 2, (h * px) / 2);
    }
    if (this.sun && this.sun.castShadow !== this.quality.shadow) this.sun.castShadow = this.quality.shadow;
    const s = ((h - top) * px) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.fire.mat.uniforms.scale.value = this.smoke.mat.uniforms.scale.value = s;
  }
  /** Слабкий комп'ютер: спершу менше точок, тоді без сяйва, тоді без тіней */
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

  // ---------- Декорації ----------

  private build() {
    const s = this.scene;
    s.add(this.sparks.mesh, this.chunks.mesh, this.smoke.points, this.fire.points, this.rings.group, this.twist);

    s.add(new THREE.HemisphereLight("#9fb4d8", "#ff5a1c", 0.32));
    const sun = new THREE.SpotLight("#ffe9c8", 1250, 80, 0.5, 0.75, 1.75);
    sun.position.set(-11, 27, 13);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 12;
    sun.shadow.camera.far = 52;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    s.add(sun, sun.target);
    this.sun = sun;
    const rim = new THREE.DirectionalLight("#5f8dff", 0.95);
    rim.position.set(9, 12, -18);
    s.add(rim);
    const warm = new THREE.DirectionalLight("#ff7a3a", 0.7);
    warm.position.set(-18, 5, -8);
    s.add(warm);
    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight("#ffb060", 0, 13, 1.7);
      s.add(light);
      this.lamps.push({ light, left: 0, life: 1, power: 0 });
    }
    for (let i = 0; i < 3; i++) {
      const light = new THREE.PointLight("#ff7a20", 0, 11, 1.6);
      s.add(light);
      this.flames.push(light);
    }

    // Плита арени
    const { hx, hy, cut } = ROB_ARENA;
    const pts = [[-hx + cut, -hy], [hx - cut, -hy], [hx, -hy + cut], [hx, hy - cut], [hx - cut, hy], [-hx + cut, hy], [-hx, hy - cut], [-hx, -hy + cut]];
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, -y)));
    const floor = new THREE.ShapeGeometry(shape);
    const uv = floor.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / FLOOR.w + 0.5, uv.getY(i) / FLOOR.h + 0.5);
    floor.rotateX(-Math.PI / 2);
    this.tex.floor = floorTexture();
    this.tex.rough = roughTexture();
    const top = new THREE.Mesh(floor, new THREE.MeshStandardMaterial({ map: this.tex.floor, roughnessMap: this.tex.rough, roughness: 0.95, metalness: 0.45 }));
    top.receiveShadow = true;
    s.add(top);
    const mk = new THREE.Mesh(floor.clone(), new THREE.MeshStandardMaterial({ map: this.marks.tex, transparent: true, depthWrite: false, roughness: 0.9, metalness: 0.1 }));
    mk.position.y = 0.022;
    mk.receiveShadow = true;
    mk.renderOrder = 2;
    s.add(mk);
    const deck = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false });
    deck.rotateX(-Math.PI / 2);
    const steel = new THREE.MeshStandardMaterial({ color: "#30343c", metalness: 0.7, roughness: 0.5 });
    const plate = new THREE.Mesh(deck, steel);
    plate.position.y = -0.93;
    s.add(plate);
    // Ферми під плитою: за край видно, що далі — порожнеча
    const beam = new THREE.BoxGeometry(1, 0.28, 0.28);
    const truss: THREE.Matrix4[] = [];
    const bar = (a: THREE.Vector3, b: THREE.Vector3) => {
      const d = b.clone().sub(a);
      truss.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.clone().normalize()), new THREE.Vector3(d.length(), 1, 1)));
    };
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % pts.length];
      const n = Math.max(1, Math.round(Math.hypot(nx - x, ny - y) / 3));
      const lo = (k: number) => new THREE.Vector3(lerp(x, nx, k) * 0.86, -4.2, lerp(y, ny, k) * 0.82);
      bar(lo(0), lo(1));
      for (let k = 0; k < n; k++) {
        const a = new THREE.Vector3(lerp(x, nx, k / n), -0.9, lerp(y, ny, k / n));
        bar(a, lo((k + 0.5) / n));
        bar(lo((k + 0.5) / n), new THREE.Vector3(lerp(x, nx, (k + 1) / n), -0.9, lerp(y, ny, (k + 1) / n)));
      }
    });
    const bars = new THREE.InstancedMesh(beam, steel, truss.length);
    truss.forEach((m, i) => bars.setMatrixAt(i, m));
    s.add(bars);

    // Плавильня внизу
    this.lava = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        varying vec2 p; uniform float t;
        float h(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 q) { return n(q) * 0.55 + n(q * 2.1 + 3.0) * 0.28 + n(q * 4.3 + 9.0) * 0.17; }
        void main() {
          vec2 q = p * 0.13;
          float a = fbm(q + vec2(t * 0.05, -t * 0.03) + fbm(q * 1.6 - t * 0.04) * 1.3);
          float crack = smoothstep(0.045, 0.0, abs(a - 0.5));
          vec3 c = mix(vec3(0.035, 0.008, 0.006), vec3(0.2, 0.018, 0.004), smoothstep(0.42, 0.72, a));
          c += vec3(1.25, 0.24, 0.03) * crack * (0.55 + 0.45 * n(q * 3.0 + t * 0.2));
          c *= smoothstep(52.0, 12.0, length(p * vec2(0.8, 1.0)));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const pit = new THREE.Mesh(new THREE.PlaneGeometry(130, 110), this.lava);
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = PIT;
    s.add(pit);

    this.buildWalls();
    this.buildStands();
  }

  private buildWalls() {
    this.tex.hazard = hazardTexture("#f2b01c", "#141518", 2);
    const post = new THREE.MeshStandardMaterial({ color: "#59606a", metalness: 0.8, roughness: 0.4 });
    ROB_WALLS.forEach((w) => {
      const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
      const group = new THREE.Group();
      group.position.set((w.x1 + w.x2) / 2 - w.nx * 0.12, 0, (w.y1 + w.y2) / 2 - w.ny * 0.12);
      group.rotation.y = Math.atan2(w.nx, w.ny);
      const map = this.tex.hazard.clone();
      map.repeat.set(len / 1.1, 0.62);
      const panel = new THREE.Mesh(new RoundedBoxGeometry(len - 0.12, 0.58, 0.16, 2, 0.04), new THREE.MeshStandardMaterial({ map, metalness: 0.35, roughness: 0.5 }));
      panel.position.y = 0.42;
      const lampMat = new THREE.MeshStandardMaterial({ color: "#050505", emissive: "#4dff9a", emissiveIntensity: 0.75 });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(len - 0.3, 0.07, 0.1), lampMat);
      lamp.position.y = 0.82;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len - 0.08, 0.09, 0.24), post);
      rail.position.y = 0.75;
      group.add(panel, lamp, rail);
      for (const x of [-len / 2 + 0.14, len / 2 - 0.14]) {
        const p = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.95, 0.32, 2, 0.05), post);
        p.position.set(x, 0.46, -0.02);
        group.add(p);
      }
      group.traverse((o) => {
        if (o instanceof THREE.Mesh && o !== lamp) o.castShadow = o.receiveShadow = true;
      });
      this.scene.add(group);
      this.walls.push({ group, panel, lamp: lampMat, hp: 9, lean: 0, push: 0 });
    });
  }

  /** Трибуни в темряві: силуети підстрибують, коли когось вибито */
  private buildStands() {
    const dark = new THREE.MeshStandardMaterial({ color: "#191b24", metalness: 0.2, roughness: 0.9 });
    const add = (x: number, y: number, z: number, w: number, d: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), dark);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      this.scene.add(m);
    };
    for (let r = 0; r < 6; r++) {
      const y = -4.6 + r * 1.35;
      const z = -17.5 - r * 2.3;
      add(0, y - 0.9, z, 62, 2.4, 0);
      for (let i = 0; i < 46; i++) this.crowdAt.push({ x: -30 + i * 1.32 + rnd(-0.3, 0.3) + (r % 2) * 0.6, y, z: z + rnd(-0.3, 0.3), k: Math.random() });
      for (const s of [-1, 1]) {
        const x = s * (23.5 + r * 2.3);
        add(x, y - 0.9, 0, 34, 2.4, Math.PI / 2);
        for (let i = 0; i < 22; i++) this.crowdAt.push({ x: x + rnd(-0.3, 0.3), y, z: -15 + i * 1.35 + rnd(-0.3, 0.3), k: Math.random() });
      }
    }
    const body = new THREE.CapsuleGeometry(0.36, 0.6, 3, 8);
    this.crowd = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ color: "#fff", roughness: 0.95 }), this.crowdAt.length);
    const tones = ["#2a2f45", "#3a2b3e", "#22354a", "#43333a", "#2d3b38", "#4a3a2c"].map((c) => new THREE.Color(c));
    this.crowdAt.forEach((_, i) => this.crowd.setColorAt(i, tones[i % tones.length]));
    this.scene.add(this.crowd);
    this.moveCrowd();
    // Телефони в натовпі
    const glints = new THREE.BufferGeometry().setFromPoints(this.crowdAt.filter((c) => c.k > 0.72).map((c) => new THREE.Vector3(c.x + 0.3, c.y + 0.75, c.z + 0.4)));
    this.scene.add(new THREE.Points(glints, new THREE.PointsMaterial({ color: new THREE.Color(1.6, 1.9, 2.4), size: 0.17, toneMapped: false, transparent: true, opacity: 0.85 })));
    // Прожектори: промені в диму
    const cone = new THREE.ConeGeometry(4.2, 34, 24, 1, true);
    cone.translate(0, -17, 0);
    [["#4f8dff", -19, -21, 0], ["#ff5a3c", 19, -21, 1.7], ["#ffd37a", -7, -27, 3.1], ["#b07aff", 8, -27, 4.4]].forEach(([c, x, z, k]) => {
      const m = new THREE.Mesh(
        cone,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { c: { value: new THREE.Color(c as string) } },
          vertexShader: "varying float h; varying float e; void main() { h = -position.y / 34.0; vec3 nn = normalize(normalMatrix * normal); vec4 v = modelViewMatrix * vec4(position, 1.0); e = abs(dot(nn, normalize(-v.xyz))); gl_Position = projectionMatrix * v; }",
          fragmentShader: "varying float h; varying float e; uniform vec3 c; void main() { gl_FragColor = vec4(c * pow(e, 2.2) * (1.0 - h) * 0.3, 1.0); }",
        }),
      );
      m.position.set(x as number, 15, z as number);
      this.scene.add(m);
      this.beams.push({ o: m, k: k as number });
    });
  }
  private moveCrowd() {
    const m = new THREE.Matrix4();
    this.crowdAt.forEach((c, i) => {
      const hop = this.calm ? 0 : Math.abs(Math.sin(this.time * (2.2 + c.k * 2) + c.k * 9)) * (0.05 + this.cheer * 0.55 * (0.4 + c.k));
      m.makeTranslation(c.x, c.y + hop, c.z);
      this.crowd.setMatrixAt(i, m);
    });
    this.crowd.instanceMatrix.needsUpdate = true;
  }

  private flat(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, z: number, y: number, order = 1) {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.renderOrder = order;
    m.receiveShadow = true;
    return m;
  }

  private buildTwist(t: RobTwist | null) {
    this.twist.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.twist.clear();
    this.traps = [];
    this.blades = [];
    this.disc = null;
    if (t === "grill") {
      const map = (this.tex.grate ??= grate());
      const glow = (this.tex.grateGlow ??= grateGlow());
      for (const [x, y] of ROB_GRILLS) {
        const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: "#ff4a10", emissiveIntensity: 0.15, metalness: 0.6, roughness: 0.5, transparent: true });
        const m = this.flat(new THREE.CircleGeometry(ROB_GRILL_R, 40), mat, x, y, 0.03);
        this.twist.add(m);
        this.traps.push({ mesh: m, mat, x, y, kind: "grill", up: 0 });
      }
    }
    if (t === "spring")
      for (const [x, y] of ROB_SPRINGS) {
        const s = ROB_SPRING_R * 1.75;
        const mat = new THREE.MeshStandardMaterial({ map: this.tex.hazard, emissive: "#ff3b1f", emissiveIntensity: 0, metalness: 0.4, roughness: 0.45 });
        const g = new THREE.Group();
        const lid = new THREE.Mesh(new RoundedBoxGeometry(s, 0.14, s, 2, 0.05), mat);
        const inner = new THREE.Mesh(new THREE.BoxGeometry(s * 0.66, 0.15, s * 0.66), new THREE.MeshStandardMaterial({ color: "#8d959e", metalness: 0.8, roughness: 0.35 }));
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.2, 14), new THREE.MeshStandardMaterial({ color: "#dfe5ea", metalness: 1, roughness: 0.2 }));
        leg.position.y = -0.62;
        inner.position.y = 0.01;
        lid.castShadow = lid.receiveShadow = inner.receiveShadow = true;
        g.add(lid, inner, leg);
        g.position.set(x, 0, y);
        this.twist.add(g);
        this.traps.push({ mesh: g, mat, x, y, kind: "spring", up: 0 });
      }
    if (t === "blades")
      for (const r of ROB_RAILS) {
        this.twist.add(this.flat(new THREE.PlaneGeometry(r.half * 2 + 2.3, 0.5), new THREE.MeshStandardMaterial({ map: this.tex.hazard.clone(), metalness: 0.4, roughness: 0.5 }), 0, r.y, 0.026));
        const map = ((this.twist.children.at(-1) as THREE.Mesh).material as THREE.MeshStandardMaterial).map!;
        map.repeat.set(16, 0.4);
        this.twist.add(this.flat(new THREE.PlaneGeometry(r.half * 2 + 2.1, 0.2), new THREE.MeshBasicMaterial({ color: "#050506" }), 0, r.y, 0.032));
        const g = new THREE.Group();
        const blade = new THREE.Mesh(sawBlade(ROB_BLADE_R, 22, 0.09).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#d3dae0", metalness: 0.95, roughness: 0.22, emissive: "#ff5a18", emissiveIntensity: 0.12 }));
        blade.castShadow = true;
        blade.position.y = 0.18;
        g.add(blade);
        g.position.set(0, 0, r.y);
        this.twist.add(g);
        this.blades.push(g);
      }
    if (t === "oil")
      for (const [x, y, r] of ROB_OIL) {
        const s = new THREE.Shape();
        for (let i = 0; i <= 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          const q = r * (1 + Math.sin(a * 3 + x) * 0.09 + Math.sin(a * 5 + y * 2) * 0.05);
          if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q);
          else s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
        }
        const mat = new THREE.MeshPhysicalMaterial({ color: "#08070c", metalness: 0.2, roughness: 0.04, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 620], envMapIntensity: 5, transparent: true, opacity: 0.93 });
        this.twist.add(this.flat(new THREE.ShapeGeometry(s, 24), mat, x, y, 0.036));
      }
    if (t === "disc") {
      const map = (this.tex.disc ??= discArt());
      this.disc = this.flat(new THREE.CircleGeometry(ROB_DISC_R, 72), new THREE.MeshStandardMaterial({ map, metalness: 0.35, roughness: 0.55 }), 0, 0, 0.018);
      const rim = this.flat(new THREE.RingGeometry(ROB_DISC_R, ROB_DISC_R + 0.14, 72), new THREE.MeshStandardMaterial({ color: "#0b0c0f", metalness: 0.7, roughness: 0.4 }), 0, 0, 0.024);
      this.twist.add(this.disc, rim);
    }
  }

  // ---------- Склад ----------

  setup(s: StageSetup) {
    const key = JSON.stringify([s.kinds, s.parts, s.colors, s.teams]);
    if (key !== this.setupKey) {
      this.setupKey = key;
      for (const b of this.bots) {
        this.scene.remove(b.rig.root, b.ring);
        b.ring.geometry.dispose();
        b.ringMat.dispose();
        disposeRig(b.rig);
      }
      this.bots = s.kinds.map((kind, i) => {
        const rig = buildRobot(kind, s.colors[i], s.parts[i] ?? []);
        rig.root.scale.setScalar(SCALE);
        const ringMat = new THREE.MeshBasicMaterial({ color: s.teams ? ROB_TEAMS[s.teams[i]].color : s.colors[i], transparent: true, opacity: 0.75, depthWrite: false });
        const ring = this.flat(new THREE.RingGeometry(1.34, 1.46, 48), ringMat, 0, 0, 0.045, 3);
        this.scene.add(rig.root, ring);
        return { rig, kind, ring, ringMat, x: 0, y: 0, z: 0, a: 0, arm: 0, spin: 0, heat: 0, hp: 100, flags: 0, gone: false, smoke: 0, px: 0, py: 0 };
      });
    }
    const floor = `${s.key}|${s.twist}`;
    if (floor !== this.floorKey) {
      this.floorKey = floor;
      this.marks.clear();
      this.buildTwist(s.twist);
      for (const f of this.flying) this.scene.remove(f.o);
      this.flying = [];
      for (const b of this.bots) b.gone = false;
      for (const w of this.walls) Object.assign(w, { hp: -1, lean: 0, push: 0 });
    }
  }
  setView(v: StageView) {
    this.view = v;
  }

  push(f: RobFrame) {
    if (!f.k) return;
    const sample = performance.now() - f.t;
    this.offset = this.offset === null ? sample : Math.min(this.offset + 0.05, sample);
    const l = this.buf[this.buf.length - 1];
    if (l && (f.t < l.t || f.r !== l.r)) this.buf.length = 0;
    this.buf.push(f);
    if (this.buf.length > 40) this.buf.shift();
    for (const e of f.e) this.pending.push({ t: f.t, e });
  }

  // ---------- Кадр ----------

  render(now: number) {
    const ms = this.last ? now - this.last : 16;
    this.last = now;
    const dt = Math.min(0.05, ms / 1000);
    this.time += dt;
    this.tune(ms);
    const t = this.offset === null ? 0 : now - this.offset - LAG;
    this.pose(t, dt);
    while (this.pending.length && this.pending[0].t <= t) {
      const [type, x, y, z, v, who] = this.pending.shift()!.e;
      const ev: StageEvent = [type, x / 100, y / 100, z / 100, v / 100, who];
      this.play(ev);
      this.onEvent(ev, this.bots[who] ?? null);
    }
    this.sparks.step(dt);
    this.chunks.step(dt);
    this.fire.step(dt);
    this.smoke.step(dt);
    this.rings.step(dt);
    this.stepWalls(dt);
    for (const l of this.lamps) {
      l.left = Math.max(0, l.left - dt);
      l.light.intensity = l.power * (l.left / l.life) ** 1.6;
    }
    this.cheer = Math.max(0, this.cheer - dt * 0.45);
    if (Math.round(this.time * 60) % 2 === 0) this.moveCrowd();
    if (!this.calm) this.beams.forEach((b) => b.o.rotation.set(0.5 + Math.sin(this.time * 0.31 + b.k) * 0.16, 0, Math.sin(this.time * 0.23 + b.k * 2) * 0.42));
    this.lava.uniforms.t.value = this.time;
    this.marks.flush(now);
    // На повільному комп'ютері камера має встигати за боєм, тож їй — справжній час
    this.moveCamera(Math.min(0.25, ms / 1000));
    this.moveLabels();
    if (this.composer) this.composer.render(dt);
    else this.gl.render(this.scene, this.camera);
  }

  private pose(t: number, dt: number) {
    const list = this.buf;
    if (!list.length) return;
    let i = list.length - 1;
    while (i > 0 && list[i - 1].t > t) i--;
    const b = list[i];
    const a = i > 0 ? list[i - 1] : b;
    const k = a === b || t >= b.t ? 1 : Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)));
    let saw = 0;
    let burn = 0;
    let lamp = 0;
    this.bots.forEach((q, n) => {
      const p = a.k[n];
      const c = b.k[n];
      if (!p || !c) return;
      const flags = c[7];
      const dead = !!(flags & F.dead);
      q.x = lerp(p[0], c[0], k) / 100;
      q.y = lerp(p[1], c[1], k) / 100;
      q.z = lerp(p[2], c[2], k) / 100;
      q.a = turn(p[3] / 100, c[3] / 100, k);
      const tum = Math.abs(c[4] - p[4]) > 300 ? c[4] / 100 : lerp(p[4], c[4], k) / 100;
      q.hp = c[6];
      q.flags = flags;
      const w = lerp(p[8], c[8], k) / 100;
      const { rig } = q;
      const lost = dead || (flags & F.out && q.z < PIT + 1.5);
      if (flags & F.out && lost && !q.gone) this.sink(q);
      q.gone = !!lost;
      rig.root.visible = !lost;
      q.ring.visible = !lost && !(flags & F.out);
      if (lost) return;
      const pitch = PIVOT[q.kind];
      const roof = ROOF[q.kind];
      rig.root.position.set(q.x, q.z, q.y);
      rig.root.rotation.y = -q.a;
      // Перекид довкола горизонтальної осі у світі, перерахований у власні координати машини
      const over = (1 - Math.cos(tum)) / 2;
      const ax = c[5] / 100;
      const axis = new THREE.Vector3(Math.cos(ax), 0, Math.sin(ax)).applyAxisAngle(UP, q.a);
      rig.body.quaternion.setFromAxisAngle(axis, -tum);
      const h = lerp(pitch, roof - pitch, over);
      rig.body.position.set(0, h, 0).sub(new THREE.Vector3(0, pitch, 0).applyQuaternion(rig.body.quaternion));
      q.ring.position.set(q.x, 0.045, q.y);
      q.ringMat.opacity = 0.75 * Math.max(0.2, 1 - q.z / 4);

      // Колеса
      const dx = q.x - q.px;
      const dy = q.y - q.py;
      const fwd = dx * Math.cos(q.a) + dy * Math.sin(q.a);
      const side = -dx * Math.sin(q.a) + dy * Math.cos(q.a);
      if (Math.hypot(dx, dy) < 1) {
        for (const wh of rig.wheels) wh.rotation.z -= fwd / 0.32 + (flags & F.back ? dt * 9 : 0);
        // Сліди шин на заносі й ривку
        if (q.z < 0.05 && !(flags & (F.back | F.air)) && dt > 0 && (Math.abs(side) / dt > 1.6 || flags & F.dash))
          for (const s of [-0.72, 0.72]) {
            const ox = -Math.sin(q.a) * s - Math.cos(q.a) * 0.5;
            const oy = Math.cos(q.a) * s - Math.sin(q.a) * 0.5;
            this.marks.line(q.px + ox, q.py + oy, q.x + ox, q.y + oy, 0.2, "rgba(8,8,10,.34)");
          }
        else if (flags & F.back && q.z < 0.05 && Math.hypot(dx, dy) > 0.02) this.marks.line(q.px, q.py, q.x, q.y, 0.12, "rgba(200,206,214,.16)");
      }
      q.px = q.x;
      q.py = q.y;

      // Зброя
      const swing = !!(flags & F.swing);
      if (rig.arm) {
        if (q.kind === "flip") rig.arm.rotation.z = Math.min(1, w * 1.7) * 1.28;
        if (q.kind === "saw") {
          rig.arm.rotation.y += dt * (2 + w * 46);
          saw = Math.max(saw, w);
        }
        if (q.kind === "hammer") {
          const rest = lerp(2.25, 2.95, over);
          const target = swing ? (w < 0.4 ? rest + 0.25 * (w / 0.4) : lerp(rest + 0.25, -0.33, ((w - 0.4) / 0.6) ** 2)) : lerp(rest, -0.33, Math.max(0, (w - 0.45) / 0.55) ** 0.8);
          q.arm = target;
          rig.arm.rotation.z = target;
        }
      }
      if (q.kind === "saw") q.heat = damp(q.heat, w > 0.55 ? (w - 0.55) * 2.6 : 0, 5, dt);
      else q.heat = damp(q.heat, flags & F.rage ? 1 : q.kind === "hammer" && swing ? 0.9 : 0, 6, dt);
      if (q.kind === "saw" && flags & F.rage) q.heat = Math.max(q.heat, 1);
      rig.hot.emissiveIntensity = q.heat * 0.75;
      rig.hot.color.copy(BLADE).lerp(EMBER, Math.min(1, q.heat));

      // Фарба: кіптява від ушкоджень, спалах люті
      const hurt = 1 - q.hp / 100;
      rig.paint.color.copy(rig.color).lerp(SOOT, hurt * 0.5);
      rig.paint.emissive.set(flags & F.rage ? "#ff2a10" : "#000");
      rig.paint.emissiveIntensity = flags & F.rage ? 0.35 + Math.sin(this.time * 14) * 0.2 : 0;
      rig.glow.emissiveIntensity = flags & F.stun ? (Math.sin(this.time * 40) > 0 ? 3 : 0.1) : hurt > 0.75 && Math.sin(this.time * 23) > 0.6 ? 0.4 : 2.2;
      if (flags & F.stun) rig.body.rotation.z += Math.sin(this.time * 45) * 0.03;

      const ca = Math.cos(q.a);
      const sa = Math.sin(q.a);
      const many = this.calm ? 0.4 : 1;
      if (flags & F.fire) {
        burn = 1;
        const mx = q.x + ca * 1.15;
        const my = q.y + sa * 1.15;
        for (let e = 0; e < 7 * many; e++) {
          const d = q.a + rnd(-0.3, 0.3);
          const v = rnd(7.5, 11.5);
          this.fire.emit(mx, q.z + 0.5 + rnd(-0.05, 0.05), my, Math.cos(d) * v, rnd(-0.5, 0.7), Math.sin(d) * v, 0.38, 3.6, rnd(0.32, 0.55));
        }
        if (Math.random() < 0.35 * many) this.smoke.emit(q.x + ca * 4, 1, q.y + sa * 4, ca * 2, 1.4, sa * 2, 0.7, 1.4, 1.1, SMOKE);
        if (Math.random() < 0.3) this.marks.soot(q.x + ca * rnd(2, 4), q.y + sa * rnd(2, 4), rnd(0.4, 0.9), 0.05);
        if (lamp < this.flames.length) {
          const l = this.flames[lamp++];
          l.position.set(q.x + ca * 2.6, 1.1, q.y + sa * 2.6);
          l.intensity = 15 + Math.random() * 8;
        }
      } else if (q.kind === "fire" && !(flags & F.back) && Math.random() < 0.5) this.fire.emit(q.x + ca * 1.2, q.z + 0.5, q.y + sa * 1.2, ca * 0.6, 0.4, sa * 0.6, 0.16, 0.1, 0.18);
      if (flags & F.burn && Math.random() < 0.8 * many) this.fire.emit(q.x + rnd(-0.7, 0.7), q.z + 0.7, q.y + rnd(-0.6, 0.6), 0, 1.6, 0, 0.5, 0.4, 0.42);
      if (flags & F.dash) {
        for (const s of [-0.22, 0.22]) this.fire.emit(q.x - ca * 1.2 - sa * s, 0.42, q.y - sa * 1.2 + ca * s, -ca * 5, 0.2, -sa * 5, 0.34, 0.4, 0.24, BLUE);
      }
      // Дим із побитої машини, далі — язики полум'я
      q.smoke -= dt;
      if (hurt > 0.5 && q.smoke <= 0) {
        q.smoke = lerp(0.22, 0.06, (hurt - 0.5) * 2) / many;
        this.smoke.emit(q.x - ca * 0.6 + rnd(-0.2, 0.2), q.z + 1, q.y - sa * 0.6 + rnd(-0.2, 0.2), rnd(-0.3, 0.3), 1.7, rnd(-0.3, 0.3), 0.55, 0.9, 1.3, hurt > 0.78 ? SOOT : SMOKE);
        if (hurt > 0.78) this.fire.emit(q.x - ca * 0.6, q.z + 0.9, q.y - sa * 0.6, 0, 1.3, 0, 0.42, 0.2, 0.4);
      }
    });
    for (; lamp < this.flames.length; lamp++) this.flames[lamp].intensity = 0;
    this.onSpin(saw, burn);
    this.poseArena(a, b, k, dt);
  }

  private poseArena(a: RobFrame, b: RobFrame, k: number, dt: number) {
    // Борти
    [...b.w].forEach((ch, i) => {
      const hp = Number(ch);
      const w = this.walls[i];
      if (!w || w.hp === hp) return;
      const fresh = w.hp < 0;
      w.hp = hp;
      w.group.visible = hp > 0;
      w.lamp.emissive.set(hp > 6 ? "#4dff9a" : hp > 3 ? "#ffb52e" : "#ff3322");
      if (!fresh && hp > 0) w.push = 1;
      w.lean = hp > 0 ? (1 - hp / 9) * 0.3 : 0;
    });
    // Пастки
    this.traps.forEach((t, i) => {
      const [state = 0] = b.g[i] ?? [];
      if (t.kind === "grill") {
        t.up = damp(t.up, state === 2 ? 1 : state === 1 ? 0.45 : 0, state ? 5 : 2, dt);
        t.mat.emissiveIntensity = 0.15 + t.up * (state === 1 ? 5 + Math.sin(this.time * 18) * 2 : 7);
        if (state === 2) for (let n = 0; n < (this.calm ? 3 : 7); n++) {
          const an = rnd(0, 6.28);
          const r = Math.sqrt(Math.random()) * ROB_GRILL_R * 0.85;
          this.fire.emit(t.x + Math.cos(an) * r, 0.1, t.y + Math.sin(an) * r, 0, rnd(3, 6.5), 0, 0.6, 0.9, rnd(0.35, 0.6));
        }
      } else {
        t.up = state === 2 ? 1 : damp(t.up, 0, 4, dt);
        t.mesh.position.y = 0.02 + t.up * 1.05;
        t.mat.emissiveIntensity = state === 1 ? (Math.sin(this.time * 24) > 0 ? 1.4 : 0) : 0;
      }
    });
    this.blades.forEach((g, i) => {
      const x = lerp(a.s[i] ?? 0, b.s[i] ?? 0, k) / 100;
      const v = x - g.position.x;
      g.position.x = x;
      g.children[0].rotation.z -= dt * 24;
      if (Math.random() < 0.5) this.sparks.emit({ x: x - Math.sign(v) * 0.6, y: 0.1, z: g.position.z }, 1, { v: 5, up: 5, dir: v > 0 ? Math.PI : 0, cone: 0.35, life: 0.5, size: 0.5, color: SPARK });
    });
    if (this.disc) this.disc.rotation.z = -lerp(a.o, b.o, k) / 100;

    // Ящики
    b.c.forEach(([x, y, kind, z], i) => {
      let c = this.crates[i];
      if (!c) {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.95, 0.95, 2, 0.08), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1, emissive: "#fff", emissiveIntensity: 0.12 }));
        box.castShadow = true;
        g.add(box);
        const ring = this.flat(new THREE.RingGeometry(0.85, 1, 32), new THREE.MeshBasicMaterial({ color: "#7dffb0", transparent: true, opacity: 0.8, depthWrite: false }), 0, 0, 0.05, 3);
        this.scene.add(g, ring);
        c = this.crates[i] = { g, ring };
      }
      const name = ROB_CRATES[kind];
      const map = (this.tex[name] ??= crateIcon(name));
      const mat = (c.g.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (mat.map !== map) {
        mat.map = mat.emissiveMap = map;
        mat.needsUpdate = true;
      }
      (c.ring.material as THREE.MeshBasicMaterial).color.set(name === "repair" ? "#5dffa0" : "#ff5a3c");
      c.g.visible = c.ring.visible = true;
      c.g.position.set(x / 100, 0.72 + z / 100 + (z ? 0 : Math.sin(this.time * 3) * 0.1), y / 100);
      c.g.rotation.y = this.time * 1.2;
      c.ring.position.set(x / 100, 0.05, y / 100);
      c.ring.scale.setScalar(1 + (z / 100) * 0.12 + Math.sin(this.time * 5) * 0.05);
    });
    for (let i = b.c.length; i < this.crates.length; i++) this.crates[i].g.visible = this.crates[i].ring.visible = false;

    // Дрони вибитих
    b.d.forEach(([who, x, y, ready], i) => {
      let d = this.drones[i];
      const color = this.bots[who]?.rig.color ?? new THREE.Color("#fff");
      if (!d) {
        const g = new THREE.Group();
        const hull = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.24, 0.5, 2, 0.1), new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.4 }));
        const arm = new THREE.MeshStandardMaterial({ color: "#2a2e35", metalness: 0.6, roughness: 0.4 });
        const props: THREE.Mesh[] = [];
        for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const q = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.08), arm);
          q.position.set(sx * 0.35, 0, sz * 0.3);
          q.rotation.y = -Math.atan2(sz, sx);
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 18), new THREE.MeshBasicMaterial({ color: "#cfd8e2", transparent: true, opacity: 0.28, depthWrite: false }));
          p.position.set(sx * 0.68, 0.1, sz * 0.58);
          g.add(q, p);
          props.push(p);
        }
        hull.castShadow = true;
        g.add(hull);
        const mark = this.flat(new THREE.RingGeometry(0.62, 0.74, 4), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), 0, 0, 0.055, 4);
        this.scene.add(g, mark);
        d = this.drones[i] = { g, mark, props, who: -1 };
      }
      if (d.who !== who) {
        d.who = who;
        ((d.g.children.at(-1) as THREE.Mesh).material as THREE.MeshStandardMaterial).color.copy(color);
        (d.mark.material as THREE.MeshBasicMaterial).color.copy(color);
      }
      const p = a.d[i] ?? b.d[i];
      const X = lerp(p[1], x, k) / 100;
      const Y = lerp(p[2], y, k) / 100;
      d.g.visible = d.mark.visible = true;
      const tilt = (v: number) => Math.max(-0.45, Math.min(0.45, v * 2.2));
      d.g.rotation.set(tilt(Y - d.g.position.z), 0, -tilt(X - d.g.position.x));
      d.g.position.set(X, 3.6 + Math.sin(this.time * 3 + i) * 0.12, Y);
      d.mark.position.set(X, 0.055, Y);
      d.mark.scale.setScalar(ready >= 100 ? 1.15 : 0.8);
      (d.mark.material as THREE.MeshBasicMaterial).opacity = ready >= 100 ? 0.95 : 0.35;
    });
    for (let i = b.d.length; i < this.drones.length; i++) this.drones[i].g.visible = this.drones[i].mark.visible = false;
    b.b.forEach(([x, y, left], i) => {
      let n = this.nuts[i];
      if (!n) {
        const s = new THREE.Shape();
        for (let q = 0; q < 6; q++) s[q ? "lineTo" : "moveTo"](Math.cos((q / 6) * 6.283) * 0.5, Math.sin((q / 6) * 6.283) * 0.5);
        const hole = new THREE.Path();
        hole.absarc(0, 0, 0.24, 0, 6.283, true);
        s.holes.push(hole);
        const g = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.32, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }), new THREE.MeshStandardMaterial({ color: "#c9d0d6", metalness: 0.95, roughness: 0.25 }));
        g.castShadow = true;
        const mark = this.flat(new THREE.RingGeometry(1.45, 1.6, 40), new THREE.MeshBasicMaterial({ color: "#ff3b22", transparent: true, opacity: 0.8, depthWrite: false }), 0, 0, 0.056, 4);
        this.scene.add(g, mark);
        n = this.nuts[i] = { g, mark };
      }
      n.g.visible = n.mark.visible = true;
      const h = 1 - (1 - left / 100) ** 2;
      n.g.position.set(x / 100, 0.2 + h * 3.3, y / 100);
      n.g.rotation.set(this.time * 5, this.time * 3, 0);
      n.mark.position.set(x / 100, 0.056, y / 100);
    });
    for (let i = b.b.length; i < this.nuts.length; i++) this.nuts[i].g.visible = this.nuts[i].mark.visible = false;
  }

  private stepWalls(dt: number) {
    for (const w of this.walls) {
      w.push = Math.max(0, w.push - dt * 3);
      w.group.rotation.x = -w.lean - Math.sin(w.push * 20) * w.push * 0.12;
    }
    this.walls.forEach((w, i) => {
      // Поворот довкола власної осі борта
      const n = ROB_WALLS[i];
      w.group.rotation.set(0, Math.atan2(n.nx, n.ny), 0);
      w.group.rotateX(-w.lean - Math.sin(w.push * 20) * w.push * 0.12);
    });
    for (const f of [...this.flying]) {
      f.vy -= 15 * dt;
      f.o.position.x += f.vx * dt;
      f.o.position.y += f.vy * dt;
      f.o.position.z += f.vz * dt;
      f.o.rotation.x += f.rx * dt;
      f.o.rotation.z += f.rz * dt;
      if (f.o.position.y < PIT) {
        this.scene.remove(f.o);
        this.flying.splice(this.flying.indexOf(f), 1);
        this.splash(f.o.position.x, f.o.position.z, 0.6);
      }
    }
  }

  // ---------- Події ----------

  private flash(x: number, y: number, z: number, power: number, life: number, color: THREE.ColorRepresentation = "#ffb060") {
    const l = this.lamps.reduce((a, b) => (a.left < b.left ? a : b));
    l.light.position.set(x, y + 1.3, z);
    l.light.color.set(color);
    // Лампа над самою машиною легко випалює її добіла — тримаємо спалахи скромними
    l.power = power * 0.2;
    l.left = l.life = life;
  }
  private jolt(v: number) {
    if (!this.calm) this.shake = Math.min(1.1, Math.max(this.shake, v));
  }
  private splash(x: number, z: number, k: number) {
    for (let i = 0; i < 26 * k; i++) this.fire.emit(x + rnd(-1, 1), PIT + 0.4, z + rnd(-1, 1), rnd(-2, 2), rnd(4, 13) * k, rnd(-2, 2), 1.2, 1.2, rnd(0.5, 1.1));
    this.sparks.emit({ x, y: PIT + 0.5, z }, 30 * k, { v: 7, up: 15, life: 1.2, size: 1.2, color: SPARK });
    this.flash(x, PIT + 3, z, 160 * k, 0.8, "#ff6a20");
  }
  private sink(q: Bot) {
    this.splash(q.x, q.y, 1.3);
  }

  private play([type, x, y, z, v, who]: StageEvent) {
    const at = { x, y: z, z: y };
    const n = (k: number) => Math.ceil(k * (this.calm ? 0.4 : 1));
    const bot = this.bots[who];
    switch (type) {
      case E.hit: {
        const k = Math.min(1.5, v);
        this.sparks.emit(at, n(10 + k * 22), { v: 7 + k * 6, up: 7 + k * 2, life: 0.6, size: 0.9, color: SPARK });
        this.chunks.emit(at, n(k * 5), { v: 6, up: 7, life: 1.6, size: 0.2, color: bot ? [bot.rig.color, STEEL] : STEEL });
        this.fire.emit(x, z, y, 0, 0, 0, 0.9 * k, 1.4, 0.1);
        this.flash(x, z + 0.8, y, 26 + 34 * k, 0.22, "#ffd9a0");
        this.jolt(0.16 + k * 0.26);
        break;
      }
      case E.flip:
        this.smoke.emit(x, 0.3, y, 0, 0.6, 0, 0.7, 2.6, 0.45, STEAM);
        for (let i = 0; i < n(8); i++) this.smoke.emit(x, 0.2, y, rnd(-4, 4), rnd(0, 2), rnd(-4, 4), 0.4, 1.8, 0.5, STEAM);
        break;
      case E.land: {
        const k = Math.min(1.4, v);
        this.rings.emit(x, y, 1.6 + k, "#ffcf8a", 0.4);
        for (let i = 0; i < n(12 * k); i++) {
          const a = rnd(0, 6.28);
          this.smoke.emit(x + Math.cos(a), 0.15, y + Math.sin(a), Math.cos(a) * 4 * k, 0.5, Math.sin(a) * 4 * k, 0.5, 1.6, 0.7, DUST);
        }
        this.sparks.emit({ x, y: 0.15, z: y }, n(24 * k), { v: 8, up: 4, life: 0.5, size: 0.8, color: SPARK });
        this.chunks.emit({ x, y: 0.4, z: y }, n(4 * k), { v: 5, up: 6, life: 1.6, size: 0.2, color: bot ? [bot.rig.color, STEEL] : STEEL });
        this.marks.soot(x, y, 0.9, 0.22);
        this.jolt(0.32 * k);
        break;
      }
      case E.slam:
        this.rings.emit(x, y, 2.4, "#ffb45a", 0.42);
        this.marks.cracks(x, y, 1.2);
        this.sparks.emit({ x, y: 0.15, z: y }, n(26), { v: 10, up: 5, life: 0.5, size: 0.9, color: SPARK });
        for (let i = 0; i < n(12); i++) {
          const a = rnd(0, 6.28);
          this.smoke.emit(x, 0.1, y, Math.cos(a) * 5, 0.5, Math.sin(a) * 5, 0.5, 1.7, 0.6, DUST);
        }
        this.flash(x, 0.7, y, 30, 0.2);
        this.jolt(0.35 * v);
        break;
      case E.boom: {
        this.cheer = 1;
        const cols = bot ? [bot.rig.color, bot.rig.color.clone().multiplyScalar(0.4), STEEL, SOOT] : STEEL;
        this.chunks.emit({ x, y: 0.7, z: y }, n(34), { v: 11, up: 13, life: 3.4, size: 0.42, color: cols });
        this.sparks.emit({ x, y: 0.7, z: y }, n(80), { v: 17, up: 15, life: 1, size: 1.3, color: SPARK });
        for (let i = 0; i < n(56); i++) {
          const a = rnd(0, 6.28);
          const s = rnd(0, 6);
          this.fire.emit(x, 0.6, y, Math.cos(a) * s, rnd(1, 7), Math.sin(a) * s, rnd(0.8, 1.7), 2.4, rnd(0.35, 0.95));
        }
        for (let i = 0; i < n(20); i++) this.smoke.emit(x + rnd(-1, 1), rnd(0.4, 1.6), y + rnd(-1, 1), rnd(-1.6, 1.6), rnd(1.4, 3.6), rnd(-1.6, 1.6), 1.3, 1.5, rnd(1.3, 2.6), SOOT);
        this.rings.emit(x, y, 5, "#ff9a3c", 0.55);
        this.rings.emit(x, y, 3, "#fff0c8", 0.35);
        this.marks.burst(x, y, 1.9);
        this.flash(x, 2, y, 260, 0.55, "#ff9a4a");
        this.jolt(1);
        break;
      }
      case E.wall: {
        const w = this.walls[who];
        const n0 = ROB_WALLS[who];
        if (!w || !n0) break;
        const o = w.group.clone(true);
        o.visible = true;
        this.scene.add(o);
        this.flying.push({ o, vx: -n0.nx * 4.5, vy: 4, vz: -n0.ny * 4.5, rx: rnd(-3, 3), rz: rnd(-3, 3) });
        this.sparks.emit({ x, y: 0.5, z: y }, n(46), { v: 9, up: 8, life: 0.8, size: 1, color: SPARK });
        this.chunks.emit({ x, y: 0.5, z: y }, n(9), { v: 6, up: 7, life: 1.8, size: 0.26, color: [HAZ, STEEL, SOOT] });
        this.flash(x, 1, y, 40, 0.3);
        this.jolt(0.4);
        break;
      }
      case E.wallHit:
        this.sparks.emit(at, n(12), { v: 6, up: 5, life: 0.45, size: 0.8, color: SPARK });
        break;
      case E.bomb:
        for (let i = 0; i < n(26); i++) {
          const a = rnd(0, 6.28);
          this.fire.emit(x, 0.4, y, Math.cos(a) * rnd(0, 6), rnd(0, 4), Math.sin(a) * rnd(0, 6), 0.7, 1.7, rnd(0.25, 0.5));
        }
        this.sparks.emit({ x, y: 0.3, z: y }, n(34), { v: 10, up: 9, life: 0.7, size: 1, color: SPARK });
        this.rings.emit(x, y, 2.2, "#ffb45a", 0.35);
        this.marks.burst(x, y, 0.9);
        this.flash(x, 1, y, 60, 0.3);
        this.jolt(0.28);
        break;
      case E.pickup:
        this.rings.emit(x, y, 2, v > 0.005 ? "#ff5a3c" : "#5dffa0", 0.5);
        for (let i = 0; i < n(16); i++) this.fire.emit(x + rnd(-0.8, 0.8), rnd(0.2, 1), y + rnd(-0.8, 0.8), 0, rnd(1, 4), 0, 0.3, 0, 0.6, v > 0.005 ? RED : GREEN);
        break;
      case E.out:
        this.cheer = 1;
        this.jolt(0.35);
        break;
      case E.spring:
        this.rings.emit(x, y, 2.6, "#ffe08a", 0.35);
        for (let i = 0; i < n(12); i++) this.smoke.emit(x + rnd(-1, 1), 0.2, y + rnd(-1, 1), rnd(-3, 3), rnd(0, 3), rnd(-3, 3), 0.5, 1.8, 0.5, STEAM);
        this.jolt(0.25);
        break;
      case E.bump:
        this.sparks.emit(at, n(6 + v * 14), { v: 5 + v * 4, up: 5, life: 0.4, size: 0.7, color: SPARK });
        this.jolt(0.1 * v);
        break;
      case E.dash:
        this.flash(x, 0.6, y, 14, 0.25, "#6fb4ff");
        break;
    }
  }

  // ---------- Камера й підписи ----------

  private moveCamera(dt: number) {
    const aspect = this.camera.aspect;
    // Уся арена з бортами в кадрі, підлаштовуємо відстань під форму екрана
    const need = Math.max(33.5, 33.5 * (1.95 / aspect));
    let tx = 0;
    let tz = 0.9;
    let dist = need;
    let yaw = 0;
    let pitch = 0.9;
    const live = this.bots.filter((b) => !b.gone && !(b.flags & F.out));
    if (this.view.t === "show") {
      yaw = this.calm ? 0 : Math.sin(this.time * 0.17) * 0.32;
      pitch = 0.72;
      dist = need * 0.97;
      tz = 0.5;
    } else if (this.view.t === "win" && this.bots[this.view.who] && !this.bots[this.view.who].gone && !(this.bots[this.view.who].flags & F.out)) {
      const b = this.bots[this.view.who];
      tx = b.x;
      tz = b.y - 1.7;
      dist = 13;
      pitch = 0.5;
      yaw = this.calm ? 0.3 : this.time * 0.35;
    } else if (live.length) {
      const xs = live.map((b) => b.x);
      const zs = live.map((b) => b.y);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const z0 = Math.min(...zs);
      const z1 = Math.max(...zs);
      // Мало машин — під'їжджаємо ближче, але краї прірви лишаємо видними
      const span = Math.max((x1 - x0 + 10) / 26, (z1 - z0 + 8.5) / 16);
      const zoom = this.calm ? 1 : Math.max(0.68, Math.min(1, span));
      dist = need * zoom;
      const free = 1 - zoom;
      tx = ((x0 + x1) / 2) * Math.min(1, free * 3.2);
      tz = 0.9 + ((z0 + z1) / 2) * Math.min(1, free * 3.2);
    }
    const sp = this.view.t === "win" ? 2.4 : 1.7;
    this.look.set(damp(this.look.x, tx, sp, dt), 0, damp(this.look.z, tz, sp, dt));
    const want = new THREE.Vector3(tx + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, tz + Math.cos(yaw) * Math.cos(pitch) * dist);
    const k = 1 - Math.exp(-sp * dt);
    this.eye.lerp(want, k);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const s = this.shake * this.shake * 0.55;
    this.camera.position.set(this.eye.x + Math.sin(this.time * 71) * s, this.eye.y + Math.sin(this.time * 57 + 1) * s, this.eye.z + Math.sin(this.time * 63 + 2) * s);
    this.camera.lookAt(this.look.x, 0, this.look.z);
  }
  /** Одразу стати, де треба (для знімків) */
  settle() {
    for (let i = 0; i < 80; i++) this.moveCamera(0.05);
  }

  /** Світ → точки екрана (CSS) */
  project(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, z, y).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h };
  }
  private moveLabels() {
    this.bots.forEach((b, i) => {
      const el = this.labels[i];
      if (!el) return;
      const off = b.gone || !!(b.flags & F.out);
      el.style.opacity = off ? "0" : "1";
      if (off) return;
      const p = this.project(b.x, b.y, b.z + (b.kind === "hammer" ? 2.5 : 1.9));
      el.style.transform = `translate(-50%,-100%) translate(${Math.max(50, Math.min(this.size.w - 50, p.x)).toFixed(1)}px,${Math.max(this.size.top + 34, p.y).toFixed(1)}px)`;
      const bar = this.bars[i];
      if (bar) {
        bar.style.width = `${b.hp}%`;
        bar.style.background = b.flags & F.rage ? "#ff5a3c" : b.hp > 55 ? "#7be08a" : b.hp > 28 ? "#ffc21a" : "#ff4b3e";
      }
    });
    if (this.frames % 6 === 0)
      this.spots.forEach((el, i) => {
        const w = ROB_WALLS[i];
        if (!el || !w) return;
        const p = this.project((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, 0.5);
        el.style.transform = `translate(-50%,-50%) translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      });
  }
}

const hdr = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const SPARK = [hdr(2.3, 1.45, 0.5), hdr(2.2, 0.85, 0.18), hdr(2.4, 2.1, 1.6)];
const SOOT = new THREE.Color("#141012");
const SMOKE = new THREE.Color("#4a474a");
const DUST = new THREE.Color("#a69a8a");
const STEAM = new THREE.Color("#dfe8ee");
const STEEL = new THREE.Color("#9aa3ad");
const HAZ = new THREE.Color("#e9ab1c");
const BLADE = new THREE.Color("#c9d0d8");
const EMBER = new THREE.Color("#7a2a0c");
const BLUE = hdr(0.35, 1.1, 4);
const RED = hdr(1.6, 0.4, 0.3);
const GREEN = hdr(0.2, 1.8, 3);
