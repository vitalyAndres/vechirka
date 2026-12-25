import { Tags } from "./tags";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { wgPassenger, type WgLook, type WgPublic } from "@vechirka/shared";
import { BODY, HEAD, coatOf, drawBody, drawConductor, drawHead, drawLantern, sheet, type Mood, type Pose } from "./draw";
import { EngraveShader } from "./engrave";

export interface Guest {
  id: string;
  name: string;
  color: string;
}
export type Cue = "slam" | "knock" | "steps" | "door" | "wind" | "whistle" | "scream" | "glass" | "drink" | "zap" | "poof" | "lamp" | "rumble" | "laugh" | "squeak" | "swap" | "eat" | "flicker" | "heart";

export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const ease = (k: number) => k * k * (3 - 2 * k);
/** Стале «випадкове» число за номером */
export const seed = (n: number) => Math.abs(Math.sin(n * 12.9898 + 4.1414) * 43758.5453) % 1;
/** Лампа старого вагона: здебільшого рівно, а деколи смикається */
export const flick = (t: number, n: number) => {
  const slow = Math.sin(t * 1.7 + n * 3) * 0.04;
  const gate = Math.sin(t * 0.61 + n * 5.3) + Math.sin(t * 0.37 + n * 1.9);
  return gate > 1.62 ? 0.35 + 0.65 * Math.round(seed(Math.floor(t * 17) + n * 31)) : 0.97 + slow;
};

// ---------- Матеріали ----------

const kept = new Map<string, THREE.Texture>();
/** Малюнок малюємо раз і тримаємо, доки йде гра */
export function art(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false): THREE.Texture {
  const have = kept.get(key);
  if (have) return have;
  const [c, g] = sheet(w, h);
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  kept.set(key, t);
  return t;
}
export function dropArt() {
  for (const t of kept.values()) t.dispose();
  kept.clear();
}

/** Вирізана з картону фігура: світло падає, тінь лежить */
export function cut(map: THREE.Texture, w: number, h: number, o: { lit?: boolean; shadow?: boolean; soft?: boolean; opacity?: number } = {}) {
  const common = { map, side: THREE.DoubleSide, transparent: !!o.soft, opacity: o.opacity ?? 1, alphaTest: o.soft ? 0.01 : 0.5, alphaToCoverage: !o.soft, depthWrite: !o.soft };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), o.lit === false ? new THREE.MeshBasicMaterial({ ...common, fog: false }) : new THREE.MeshLambertMaterial(common));
  m.castShadow = o.shadow ?? !o.soft;
  return m;
}
export const solid = (color: string, map?: THREE.Texture) => new THREE.MeshLambertMaterial({ color, map: map ?? null });
export const bare = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, fog: false });
export function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
export function flat(w: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

const blob = () =>
  art("blob", 128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.35, "rgba(255,255,255,.45)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
/** М'яке сяйво навколо лампи чи очей */
export function glow(color: string, size: number, opacity = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: blob(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  m.renderOrder = 5;
  return m;
}
/** Конус світла в запиленому повітрі */
export function beam(color: string, top: number, bottom: number, h: number, opacity = 0.25) {
  const t = art(`beam-${top}-${bottom}`, 256, 256, (g) => {
    const k = top / bottom / 2;
    for (let i = 0; i < 26; i++) {
      const s = i / 26;
      g.fillStyle = "rgba(255,255,255,.055)";
      g.beginPath();
      g.moveTo(128 - 256 * k * (1 - s * 0.4), 0);
      g.lineTo(128 + 256 * k * (1 - s * 0.4), 0);
      g.lineTo(128 + 128 * (1 - s), 256);
      g.lineTo(128 - 128 * (1 - s), 256);
      g.fill();
    }
    g.globalCompositeOperation = "destination-in";
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#000");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(bottom, h), new THREE.MeshBasicMaterial({ map: t, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.geometry.translate(0, -h / 2, 0);
  m.renderOrder = 4;
  return m;
}

/** Туман: великі клапті, що пливуть і перетікають */
export class Mist {
  readonly group = new THREE.Group();
  private bits: { m: THREE.Mesh; v: number; s: number }[] = [];
  constructor(n: number, private w: number, h: number, color: string, opacity: number, z = [0, 1], y = 0) {
    const t = art("mist", 512, 256, (g) => {
      for (let i = 0; i < 46; i++) {
        const [x, yy, r] = [60 + seed(i) * 392, 70 + seed(i + 50) * 116, 30 + seed(i + 90) * 62];
        const gr = g.createRadialGradient(x, yy, 0, x, yy, r);
        gr.addColorStop(0, "rgba(255,255,255,.16)");
        gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr;
        g.fillRect(x - r, yy - r, r * 2, r * 2);
      }
    });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, color, transparent: true, opacity: opacity * (0.6 + seed(i + 7) * 0.6), depthWrite: false, fog: false }));
      const s = h * (1.2 + seed(i + 13));
      m.scale.set(s * 2.6, s, 1);
      m.position.set((seed(i + 3) - 0.5) * w, y + (seed(i + 21) - 0.3) * h * 0.6, lerp(z[0], z[1], seed(i + 31)));
      m.renderOrder = 6;
      this.group.add(m);
      this.bits.push({ m, v: 0.12 + seed(i + 41) * 0.25, s: i });
    }
  }
  update(t: number, dt: number, wind = 1) {
    for (const b of this.bits) {
      b.m.position.x += b.v * wind * dt;
      const half = this.w / 2 + b.m.scale.x / 2;
      if (b.m.position.x > half) b.m.position.x = -half;
      if (b.m.position.x < -half) b.m.position.x = half;
      b.m.rotation.z = Math.sin(t * 0.13 + b.s) * 0.08;
    }
  }
}

// ---------- Дійові особи ----------

const PX = 0.00215;
const HEAD_K = 0.92;

export class Actor {
  readonly root = new THREE.Group();
  readonly puppet = new THREE.Group();
  readonly head = new THREE.Group();
  private bodyMesh: THREE.Mesh;
  private headMesh: THREE.Mesh;
  private key = "";
  readonly n: number;
  /** Нахил і поворот, які додає сцена */
  lean = 0;
  turn = 0;
  constructor(
    public look: WgLook,
    private color: string | undefined,
    n = 0,
  ) {
    this.n = n;
    this.bodyMesh = cut(blob(), BODY.w * PX, BODY.h * PX);
    this.bodyMesh.position.y = (BODY.h / 2) * PX;
    this.headMesh = cut(blob(), HEAD.w * PX * HEAD_K, HEAD.h * PX * HEAD_K);
    this.headMesh.position.set((HEAD.w / 2 - HEAD.neck[0]) * PX * HEAD_K, (HEAD.neck[1] - HEAD.h / 2) * PX * HEAD_K, 0.012);
    this.head.add(this.headMesh);
    this.head.position.set((BODY.neck[0] - BODY.w / 2) * PX, (BODY.h - BODY.neck[1]) * PX, 0);
    this.puppet.add(this.bodyMesh, this.head);
    this.root.add(this.puppet);
    this.dress("stand", "calm");
  }
  static of(i: number, color: string) {
    return new Actor(wgPassenger(i), color, i);
  }
  dress(pose: Pose, mood: Mood) {
    const key = `${pose}-${mood}`;
    if (key === this.key) return;
    this.key = key;
    const coat = coatOf(this.look, this.color);
    const id = `${JSON.stringify(this.look)}-${coat}`;
    const body = art(`b-${id}-${pose}`, BODY.w, BODY.h, (g) => drawBody(g, this.look, coat, pose));
    const head = art(`h-${id}-${mood}`, HEAD.w, HEAD.h, (g) => {
      // Циліндр вищий за полотно: осаджуємо голову
      if (this.look.hat === 4) g.setTransform(0.94, 0, 0, 0.94, 8, 16);
      drawHead(g, this.look, coat, mood);
    });
    const ghost = pose === "ghost";
    for (const [m, t] of [[this.bodyMesh, body], [this.headMesh, head]] as const) {
      (m.material as THREE.Material).dispose();
      m.material = ghost
        ? new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, fog: false, color: "#9ccfc2" })
        : new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide });
      m.castShadow = !ghost;
    }
  }
  /** Прозорість духа чи того, хто щезає */
  fade(k: number) {
    for (const m of [this.bodyMesh, this.headMesh]) {
      const mat = m.material as THREE.MeshBasicMaterial;
      if (k < 1 && !mat.transparent) {
        mat.transparent = true;
        mat.alphaTest = 0.02;
        mat.alphaToCoverage = false;
        mat.needsUpdate = true;
      }
      mat.opacity = k;
    }
  }
  tone(color: string) {
    for (const m of [this.bodyMesh, this.headMesh]) (m.material as THREE.MeshBasicMaterial).color.set(color);
  }
  /** Дихання, хитавиця вагона, погляд туди-сюди */
  idle(t: number, sway = 1) {
    const s = this.n * 1.7;
    this.puppet.rotation.z = Math.sin(t * 1.9 + s * 0.2) * 0.012 * sway + this.lean;
    this.puppet.scale.y = 1 + Math.sin(t * 1.4 + s) * 0.006;
    const glance = Math.sin(t * 0.33 + s) > 0.55 ? 1 : Math.sin(t * 0.33 + s) < -0.7 ? -1 : 0;
    this.turn = lerp(this.turn, glance, 0.06);
    this.head.rotation.z = Math.sin(t * 1.9 + s * 0.2 + 0.6) * 0.03 * sway + this.turn * 0.1;
    this.head.position.x = this.turn * 0.012;
  }
  /** Де голова в кадрі — для підпису */
  crown(v = new THREE.Vector3()) {
    return v.setFromMatrixPosition(this.head.matrixWorld).add(new THREE.Vector3(0, 0.62, 0));
  }
}

export class Conductor {
  readonly root = new THREE.Group();
  readonly arm = new THREE.Group();
  readonly light: THREE.PointLight;
  private eyes: THREE.Mesh[] = [];
  private body: THREE.Mesh;
  private halo: THREE.Mesh;
  constructor(scale = 1) {
    this.body = cut(art("conductor", 700, 1500, drawConductor), 1.12, 2.4);
    this.body.position.y = 1.2;
    const lamp = cut(art("lantern", 360, 760, (g) => drawLantern(g)), 0.576, 1.216);
    lamp.position.set((180 - 90) * 0.0016, -(380 - 60) * 0.0016, 0.03);
    this.arm.add(lamp);
    this.arm.position.set(0.215, 1.71, 0.02);
    this.halo = glow("#ffb450", 1.15, 0.5);
    this.halo.position.set(0.17, -0.79, 0.06);
    this.arm.add(this.halo);
    this.light = new THREE.PointLight("#ffb050", 3, 9, 1.5);
    this.light.position.set(0.17, -0.7, 0.55);
    this.arm.add(this.light);
    for (const x of [-0.055, 0.052]) {
      const e = glow("#ff6a3c", 0.1, 1);
      e.position.set(x, 2.4 - 0.355, 0.03);
      this.eyes.push(e);
    }
    this.root.add(this.body, this.arm, ...this.eyes);
    this.root.scale.setScalar(scale);
  }
  update(t: number, bright = 1) {
    this.arm.rotation.z = Math.sin(t * 2.1) * 0.07;
    this.root.rotation.z = Math.sin(t * 0.9) * 0.012;
    const f = (0.85 + 0.15 * Math.sin(t * 11) * Math.sin(t * 7.3)) * bright;
    this.light.intensity = 3 * f;
    (this.halo.material as THREE.MeshBasicMaterial).opacity = 0.42 * f;
    const blink = Math.sin(t * 0.8) > 0.985 ? 0 : 1;
    for (const e of this.eyes) (e.material as THREE.MeshBasicMaterial).opacity = 0.9 * blink;
  }
}

// ---------- Сцена ----------

export interface Beat {
  g: WgPublic;
  /** Частка поточного кроку, 0…1, і мс від його початку (за годинником сервера) */
  k: number;
  ms: number;
  t: number;
  dt: number;
  guests: Guest[];
}

export abstract class Piece {
  readonly scene = new THREE.Scene();
  readonly pos = new THREE.Vector3(0, 1.4, 7);
  readonly look = new THREE.Vector3(0, 1.4, 0);
  fov = 32;
  /** Відсвіт небезпеки, темрява й колір світла для останнього проходу */
  dread = 0;
  dark = 0;
  /** Мс від появи сцени */
  age = 0;
  private once = new Set<string>();
  constructor(protected st: Theatre) {
    this.scene.background = new THREE.Color("#04070b");
  }
  /** Чи це вперше: подія трапляється раз */
  protected first(key: string) {
    if (this.once.has(key)) return false;
    this.once.add(key);
    return true;
  }
  abstract update(b: Beat): void;
}
export type PieceClass = new (st: Theatre, g: WgPublic, guests: Guest[]) => Piece;

export class Theatre {
  readonly camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 220);
  private gl: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private pass: RenderPass;
  private bloom: UnrealBloomPass;
  private engrave: ShaderPass;
  private size = { w: 1280, h: 620, top: 0 };
  aspect = 2;
  private piece: Piece | null = null;
  private pieceKey = "";
  private cutAt = -9;
  private last = 0;
  t = 0;
  shake = 0;
  private lampOff = 0;
  px = 1;
  locked = false;
  private ema = 16;
  private slow = 0;
  private frames = 0;
  labels = new Map<string, HTMLElement>();
  private tags = new Tags();
  private fresh = false;
  sound: (cue: Cue, v?: number) => void = () => {};
  private v = new THREE.Vector3();

  constructor(
    canvas: HTMLCanvasElement,
    readonly calm = false,
  ) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.toneMapping = THREE.NoToneMapping;
    this.composer = new EffectComposer(this.gl, new THREE.WebGLRenderTarget(1280, 620, { type: THREE.HalfFloatType, samples: 4 }));
    this.pass = new RenderPass(new THREE.Scene(), this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(640, 310), 0.5, 0.7, 0.72);
    this.engrave = new ShaderPass(EngraveShader);
    this.composer.addPass(this.pass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.engrave);
  }
  /** top — смужка вгорі під панеллю: кадр будується нижче неї, а над ним камера просто бачить більше стелі */
  resize(w: number, h: number, top = 0) {
    if (!w || h <= top) return;
    this.size = { w, h, top };
    this.aspect = this.camera.aspect = w / (h - top);
    this.camera.setViewOffset(w, h - top, 0, -top, w, h);
    const px = Math.min(window.devicePixelRatio || 1, 1.5) * this.px;
    this.gl.setPixelRatio(px);
    this.gl.setSize(w, h, false);
    this.composer.setPixelRatio(px);
    this.composer.setSize(w, h);
    this.bloom.resolution.set((w * px) / 2, (h * px) / 2);
    this.engrave.uniforms.res.value.set(w * px, h * px);
  }
  /** Слабкий комп'ютер: спершу менше точок, далі без сяйва */
  private tune(ms: number) {
    if (this.locked || ms > 400) return;
    this.ema = lerp(this.ema, ms, 0.06);
    if (++this.frames < 60) return;
    this.slow = this.ema > 28 ? this.slow + 1 : 0;
    if (this.slow < 30) return;
    this.slow = this.frames = 0;
    this.ema = 16;
    if (this.px > 0.8) this.px = 0.75;
    else if (this.bloom.enabled) this.bloom.enabled = false;
    else if (this.px > 0.6) this.px = 0.55;
    else return;
    this.resize(this.size.w, this.size.h, this.size.top);
  }
  /** Поставити сцену: зміна — як моргання лампи */
  show(key: string, make: () => Piece) {
    if (key === this.pieceKey) return;
    this.pieceKey = key;
    const old = this.piece;
    this.piece = make();
    this.cutAt = this.t;
    this.fresh = true;
    if (old) this.drop(old);
  }
  private drop(p: Piece) {
    p.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) x.dispose();
      if ((o as THREE.Light).isLight) (o as THREE.PointLight).dispose?.();
    });
  }
  lampOut(sec: number) {
    this.lampOff = this.t + sec;
  }
  /** Поставити підпис гравця над точкою сцени */
  place(id: string, at: THREE.Vector3) {
    this.v.copy(at).project(this.camera);
    if (Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1 || this.v.z > 1) return;
    this.tags.put(id, (this.v.x * 0.5 + 0.5) * this.size.w, (-this.v.y * 0.5 + 0.5) * this.size.h);
  }
  render(now: number, b: Omit<Beat, "t" | "dt">) {
    const raw = this.last ? now - this.last : 16;
    this.last = now;
    // Годинник сцени справжній навіть на трьох кадрах за секунду, інакше Провідниця не встигне підійти
    const dt = Math.min(0.2, raw / 1000);
    const real = Math.min(1, raw / 1000);
    this.t += real;
    const p = this.piece;
    if (!p) return;
    p.age += real * 1000;
    this.tags.clear();
    const cam = this.camera;
    cam.fov = p.fov;
    this.shake = damp(this.shake, 0, 5, dt);
    const sh = this.calm ? 0 : this.shake;
    const roll = this.calm ? 0 : 1;
    cam.position.set(p.pos.x + Math.sin(this.t * 1.9) * 0.012 * roll + (Math.random() - 0.5) * sh, p.pos.y + Math.sin(this.t * 6.3) * 0.004 * roll + (Math.random() - 0.5) * sh, p.pos.z);
    cam.lookAt(p.look);
    cam.rotation.z += Math.sin(this.t * 1.3) * 0.002 * roll;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    p.scene.updateMatrixWorld();
    if (this.fresh) {
      // Перший кадр: спершу всіх розставити, бо імена питають, де голови
      this.fresh = false;
      p.update({ ...b, t: this.t, dt: 0.001 });
      p.scene.updateMatrixWorld();
      this.tags.reset();
    }
    p.update({ ...b, t: this.t, dt });
    this.tags.flush(this.labels, this.size.w, real, this.size.top);
    // Зміна сцени: світло гасне й двічі смикається
    const s = this.t - this.cutAt;
    const cutK = s < 0.1 ? 1 : this.calm ? clamp(1 - (s - 0.1) * 3) : s < 0.2 ? 0.35 : s < 0.28 ? 1 : s < 0.5 ? clamp(1 - (s - 0.28) * 5) : 0;
    const off = this.lampOff > this.t ? clamp((this.lampOff - this.t) * 1.5, 0, 0.86) : 0;
    const u = this.engrave.uniforms;
    u.time.value = this.t % 60;
    u.dark.value = clamp(Math.max(cutK, off, p.dark));
    u.dread.value = damp(u.dread.value, p.dread, 6, dt);
    this.pass.scene = p.scene;
    this.composer.render(dt);
    this.tune(raw);
  }
  dispose() {
    if (this.piece) this.drop(this.piece);
    dropArt();
    this.composer.dispose();
    this.gl.dispose();
  }
}
