import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { RobKind, RobPart } from "@vechirka/shared";

/**
 * Машини складені з простих тіл просто в коді. Ніс дивиться вздовж +x, підлога — y = 0.
 * Нерухомі деталі одного матеріалу зливаємо в одну сітку: вісім машин — це пів сотні викликів малювання, а не півтисячі.
 */

export type Mat = "paint" | "trim" | "steel" | "dark" | "rubber" | "chrome" | "glow" | "hot" | "bone" | "hazard" | "concrete" | "blood";

/** Смуги «обережно» — спільні для бортів, молота й катапульт */
export function hazardTexture(a = "#f5b81f", b = "#17181b", n = 4) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = a;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = b;
  const w = 128 / n;
  for (let i = -n; i < n * 2; i++) {
    g.beginPath();
    g.moveTo(i * w, 128);
    g.lineTo(i * w + w / 2, 128);
    g.lineTo(i * w + w / 2 + 128, 0);
    g.lineTo(i * w + 128, 0);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const shared = new Map<string, THREE.Material>();
function common(key: Mat): THREE.Material {
  const have = shared.get(key);
  if (have) return have;
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  const m: THREE.Material =
    key === "steel"
      ? std({ color: "#9aa3ad", metalness: 0.85, roughness: 0.36 })
      : key === "chrome"
        ? std({ color: "#e4e9ee", metalness: 1, roughness: 0.16 })
        : key === "dark"
          ? std({ color: "#23272e", metalness: 0.6, roughness: 0.5 })
          : key === "rubber"
            ? std({ color: "#121316", metalness: 0, roughness: 0.92 })
            : key === "bone"
              ? std({ color: "#f3ead6", metalness: 0.05, roughness: 0.45 })
              : key === "hazard"
                ? std({ map: hazardTexture(), metalness: 0.3, roughness: 0.5 })
                : key === "concrete"
                  ? std({ color: "#8c8b86", metalness: 0, roughness: 1 })
                  : key === "blood"
                    ? std({ color: "#a3122a", metalness: 0.15, roughness: 0.5 })
                    : std({ color: "#fff" });
  shared.set(key, m);
  return m;
}

type V3 = [number, number, number];
/** Збирач: деталі за матеріалами, наприкінці — одна сітка на матеріал */
class Kit {
  private bins = new Map<Mat, THREE.BufferGeometry[]>();
  add(mat: Mat, geo: THREE.BufferGeometry, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale)));
    const list = this.bins.get(mat) ?? [];
    list.push(g);
    this.bins.set(mat, list);
    return this;
  }
  /** Та сама деталь з обох боків */
  pair(mat: Mat, geo: THREE.BufferGeometry, at: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    this.add(mat, geo, at, rot, scale);
    return this.add(mat, geo, [at[0], at[1], -at[2]], [-rot[0], -rot[1], rot[2]], scale);
  }
  box(mat: Mat, size: V3, at: V3, rot: V3 = [0, 0, 0], r = 0.05) {
    return this.add(mat, new RoundedBoxGeometry(...size, 2, Math.min(r, Math.min(...size) / 2.2)), at, rot);
  }
  boxes(mat: Mat, size: V3, at: V3, rot: V3 = [0, 0, 0], r = 0.05) {
    return this.pair(mat, new RoundedBoxGeometry(...size, 2, Math.min(r, Math.min(...size) / 2.2)), at, rot);
  }
  into(group: THREE.Object3D, mats: (m: Mat) => THREE.Material) {
    for (const [mat, list] of this.bins) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mats(mat));
      mesh.castShadow = mat !== "glow" && mat !== "hot";
      mesh.receiveShadow = true;
      group.add(mesh);
      for (const g of list) g.dispose();
    }
    this.bins.clear();
  }
}

/** Профіль збоку (x, y), витягнутий завширшки w */
function slab(pts: [number, number][], w: number, bevel = 0.04) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -w / 2 + bevel);
  return g;
}
const cyl = (r: number, h: number, seg = 20, r2 = r) => new THREE.CylinderGeometry(r, r2, h, seg);
const cone = (r: number, h: number, seg = 14) => new THREE.ConeGeometry(r, h, seg);
const ball = (r: number) => new THREE.SphereGeometry(r, 18, 12);

/** Зубчастий диск, лежить у площині xz */
export function sawBlade(r: number, teeth = 18, h = 0.07) {
  const s = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const b = ((i + 0.72) / teeth) * Math.PI * 2;
    const c = ((i + 0.98) / teeth) * Math.PI * 2;
    if (i) s.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
    else s.moveTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
    s.lineTo(Math.cos(b) * r * 0.95, Math.sin(b) * r * 0.95);
    s.lineTo(Math.cos(c) * r * 1.06, Math.sin(c) * r * 1.06);
  }
  s.closePath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const p = new THREE.Path();
    p.absarc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.12, 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 8 });
  g.translate(0, 0, -h / 2);
  g.rotateX(Math.PI / 2);
  return g;
}

export interface Rig {
  root: THREE.Group;
  /** Перевертається в польоті довкола свого центра */
  body: THREE.Group;
  /** Рухома зброя: ліфт, диск чи молот */
  arm: THREE.Group | null;
  wheels: THREE.Object3D[];
  paint: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  hot: THREE.MeshStandardMaterial;
  color: THREE.Color;
}

/** Колесо з диском: вісь уздовж z */
function wheel(r: number, w: number) {
  const k = new Kit();
  k.add("rubber", cyl(r, w, 22), [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    k.box("rubber", [r * 0.34, 0.07, w + 0.02], [Math.cos(a) * r, Math.sin(a) * r, 0], [0, 0, a + Math.PI / 2], 0.01);
  }
  k.add("steel", cyl(r * 0.6, w + 0.03, 16), [0, 0, 0], [Math.PI / 2, 0, 0]);
  k.add("dark", cyl(r * 0.24, w + 0.07, 8), [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.add("dark", cyl(r * 0.09, w + 0.05, 6), [Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, 0], [Math.PI / 2, 0, 0]);
  }
  return k;
}

export function buildRobot(kind: RobKind, color: string, parts: RobPart[] = []): Rig {
  const col = new THREE.Color(color);
  const paint = new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.82), metalness: 0.2, roughness: 0.38 });
  const trim = new THREE.MeshStandardMaterial({ color: col.clone().lerp(new THREE.Color("#0b0d12"), 0.55), metalness: 0.4, roughness: 0.42 });
  const eye = kind === "fire" ? "#ff2a1f" : kind === "flip" ? "#ffe9a8" : kind === "saw" ? "#7fe9ff" : "#ffb13d";
  const glow = new THREE.MeshStandardMaterial({ color: "#000", emissive: eye, emissiveIntensity: 2.2 });
  const hot = new THREE.MeshStandardMaterial({ color: "#c9d0d8", metalness: 0.95, roughness: 0.24, emissive: "#ff4a10", emissiveIntensity: 0 });
  const mats = (m: Mat) => (m === "paint" ? paint : m === "trim" ? trim : m === "glow" ? glow : m === "hot" ? hot : common(m));

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const k = new Kit();
  const wheels: THREE.Object3D[] = [];
  let arm: THREE.Group | null = null;
  const addWheels = (r: number, w: number, spots: [number, number][]) => {
    for (const [x, z] of spots) {
      const g = new THREE.Group();
      wheel(r, w).into(g, mats);
      g.position.set(x, r, z);
      body.add(g);
      wheels.push(g);
    }
  };
  const bolts = (list: V3[], r = 0.035) => list.forEach((p) => k.add("chrome", cyl(r, 0.03, 6), p));

  if (kind === "flip") {
    // Клин: низький ніс, високий мотор ззаду
    k.add("paint", slab([[-0.98, 0.16], [-1, 0.5], [-0.78, 0.72], [-0.3, 0.74], [0.35, 0.42], [1.02, 0.12], [1.02, 0.07], [-0.8, 0.07]], 1.16), [0, 0, 0]);
    k.boxes("trim", [1.5, 0.1, 0.1], [-0.05, 0.16, 0.62], [0, 0, 0]);
    k.box("dark", [0.62, 0.2, 0.84], [-0.62, 0.8, 0], [0, 0, 0.04]);
    for (let i = 0; i < 5; i++) k.box("steel", [0.05, 0.16, 0.72], [-0.84 + i * 0.11, 0.9, 0], [0, 0, 0], 0.015);
    k.boxes("glow", [0.05, 0.09, 0.24], [-0.27, 0.8, 0.27], [0, 0, 0.5], 0.02);
    k.pair("chrome", cyl(0.055, 0.5, 12), [-0.98, 0.72, 0.36], [0, 0, 0.7]);
    k.pair("dark", cyl(0.06, 0.06, 12), [-1.14, 0.91, 0.36], [0, 0, 0.7]);
    k.boxes("hazard", [0.34, 0.12, 0.03], [-0.55, 0.45, 0.6], [0, 0, 0], 0.005);
    // Балони зі стисненим повітрям
    k.pair("blood", cyl(0.09, 0.5, 14), [-0.55, 0.62, 0.5], [0, 0, Math.PI / 2]);
    bolts([[-0.4, 0.745, 0.5], [-0.4, 0.745, -0.5], [-0.9, 0.68, 0.45], [-0.9, 0.68, -0.45]]);
    addWheels(0.34, 0.26, [[-0.58, 0.78], [-0.58, -0.78], [0.42, 0.76], [0.42, -0.76]]);
    arm = new THREE.Group();
    arm.position.set(-0.22, 0.7, 0);
    const a = new Kit();
    // Лежить на схилі, край — біля самої підлоги
    const tilt = -Math.atan2(0.62, 1.42);
    const L = 1.52;
    const mid = (d: number, up = 0.05): V3 => [Math.cos(tilt) * d - Math.sin(tilt) * up, Math.sin(tilt) * d + Math.cos(tilt) * up, 0];
    a.box("hot", [L, 0.055, 0.86], mid(L / 2), [0, 0, tilt], 0.02);
    a.boxes("steel", [L * 0.94, 0.1, 0.08], [mid(L / 2, 0.09)[0], mid(L / 2, 0.09)[1], 0.36], [0, 0, tilt], 0.02);
    a.box("hazard", [0.3, 0.03, 0.62], mid(L * 0.72, 0.09), [0, 0, tilt], 0.005);
    a.add("steel", cyl(0.085, 1, 14), [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (const z of [-0.3, 0, 0.3]) a.add("hot", cone(0.09, 0.3, 4), [mid(L + 0.06)[0], mid(L + 0.06)[1], z], [0, 0, tilt - Math.PI / 2], [1, 1, 0.8]);
    a.into(arm, mats);
    // Поршень: видно, коли ліфт угорі
    const p = new Kit();
    p.add("chrome", cyl(0.06, 0.7, 12), [0.34, -0.5, 0], [0, 0, -0.35]);
    p.into(arm, mats);
    body.add(arm);
  }

  if (kind === "saw") {
    k.box("paint", [1.25, 0.4, 1.12], [-0.3, 0.42, 0], [0, 0, 0], 0.09);
    k.add("paint", slab([[-0.75, 0.6], [-0.55, 0.92], [0.05, 0.92], [0.42, 0.6]], 0.82), [0, 0, 0]);
    k.boxes("trim", [1.3, 0.14, 0.09], [-0.3, 0.3, 0.6], [0, 0, 0]);
    k.box("dark", [0.34, 0.24, 0.62], [-0.28, 1.0, 0]);
    // Радіатор
    for (let i = 0; i < 6; i++) k.box("steel", [0.025, 0.24, 0.66], [-0.5 + i * 0.08, 1.05, 0], [0, 0, 0], 0.008);
    k.boxes("glow", [0.04, 0.07, 0.26], [0.25, 0.78, 0.22], [0, 0, 0.72], 0.02);
    // Рама диска: дві щоки й кожух над мотором
    k.boxes("steel", [1.15, 0.09, 0.13], [0.78, 0.56, 0.17], [0, 0, -0.1], 0.02);
    k.boxes("steel", [1.1, 0.07, 0.13], [0.78, 0.2, 0.17], [0, 0, 0.05], 0.02);
    k.add("dark", cyl(0.2, 0.62, 18), [1.28, 0.36, 0]);
    k.add("hazard", cyl(0.215, 0.12, 18), [1.28, 0.62, 0]);
    k.add("chrome", cyl(0.07, 0.08, 6), [1.28, 0.72, 0]);
    k.box("rubber", [0.9, 0.04, 0.12], [0.86, 0.66, 0], [0, 0, -0.12], 0.01);
    k.pair("chrome", cyl(0.05, 0.46, 10), [-0.98, 0.62, 0.3], [0, 0, 0.5]);
    k.box("hazard", [0.03, 0.12, 0.9], [-0.94, 0.4, 0], [0, 0, 0], 0.005);
    bolts([[-0.8, 0.63, 0.46], [-0.8, 0.63, -0.46], [0.2, 0.63, 0.46], [0.2, 0.63, -0.46]]);
    addWheels(0.32, 0.24, [[-0.68, 0.76], [-0.68, -0.76], [0.16, 0.76], [0.16, -0.76]]);
    arm = new THREE.Group();
    arm.position.set(1.28, 0.37, 0);
    const a = new Kit();
    a.add("hot", sawBlade(0.76, 16, 0.07));
    a.into(arm, mats);
    body.add(arm);
  }

  if (kind === "fire") {
    // Труна на колесах: шестикутник згори, комір і крила ззаду
    const s = new THREE.Shape([[-1, 0.3], [-1, -0.3], [0.1, -0.66], [0.72, -0.42], [0.72, 0.42], [0.1, 0.66]].map(([x, y]) => new THREE.Vector2(x, y)));
    const lid = (h: number, sc: number) => {
      const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
      g.rotateX(-Math.PI / 2);
      g.scale(sc, 1, sc);
      return g;
    };
    k.add("dark", lid(0.3, 1), [0, 0.22, 0]);
    k.add("paint", lid(0.12, 0.88), [-0.03, 0.62, 0]);
    k.box("bone", [0.66, 0.05, 0.1], [-0.3, 0.8, 0], [0, 0, 0], 0.02);
    k.box("bone", [0.1, 0.05, 0.42], [-0.12, 0.8, 0], [0, 0, 0], 0.02);
    // Голова: паща з іклами, з неї й палить
    k.box("dark", [0.46, 0.56, 0.6], [0.72, 0.58, 0], [0, 0, -0.08], 0.12);
    k.box("bone", [0.12, 0.3, 0.5], [0.92, 0.72, 0], [0, 0, -0.12], 0.06);
    k.boxes("glow", [0.07, 0.1, 0.2], [0.99, 0.77, 0.125], [0.42, 0, -0.12], 0.02);
    k.add("blood", cyl(0.17, 0.16, 18, 0.13), [1, 0.46, 0], [0, 0, -Math.PI / 2]);
    k.add("dark", cyl(0.11, 0.18, 16), [1.02, 0.46, 0], [0, 0, -Math.PI / 2]);
    k.pair("bone", cone(0.055, 0.26, 8), [1.08, 0.53, 0.12], [Math.PI, 0, 0]);
    // Комір
    k.pair("blood", slab([[0, 0], [-0.34, 0.1], [-0.3, 0.62], [0.05, 0.4]], 0.05, 0.015), [0.42, 0.72, 0.36], [0.35, 0.5, 0]);
    k.pair("dark", slab([[0.02, -0.02], [-0.37, 0.08], [-0.34, 0.68], [0.07, 0.42]], 0.03, 0.01), [0.4, 0.72, 0.4], [0.35, 0.5, 0]);
    // Крила
    const wing = slab([[0.1, 0], [-0.18, 0.62], [-0.32, 0.3], [-0.52, 0.52], [-0.58, 0.22], [-0.8, 0.3], [-0.62, 0]], 0.05, 0.012);
    k.pair("trim", wing, [-0.28, 0.72, 0.42], [0.55, 0.22, 0]);
    // Балони з пальним
    k.pair("steel", cyl(0.14, 0.62, 16), [-0.62, 0.72, 0.17], [0, 0, Math.PI / 2]);
    k.pair("steel", ball(0.14), [-0.93, 0.72, 0.17]);
    k.pair("blood", cyl(0.146, 0.1, 16), [-0.55, 0.72, 0.17], [0, 0, Math.PI / 2]);
    addWheels(0.3, 0.2, [[-0.6, 0.68], [-0.6, -0.68], [0.36, 0.76], [0.36, -0.76]]);
  }

  if (kind === "hammer") {
    // Гусениці, товстий лоб і молот на довгій руці
    k.boxes("rubber", [1.95, 0.52, 0.34], [0, 0.29, 0.74], [0, 0, 0], 0.22);
    for (let i = 0; i < 9; i++) k.boxes("dark", [0.1, 0.06, 0.38], [-0.76 + i * 0.19, 0.55, 0.74], [0, 0, 0], 0.012);
    for (let i = 0; i < 4; i++) k.pair("steel", cyl(0.17, 0.04, 14), [-0.63 + i * 0.42, 0.28, 0.92], [Math.PI / 2, 0, 0]);
    k.boxes("paint", [1.7, 0.1, 0.4], [-0.02, 0.62, 0.74], [0, 0, 0], 0.03);
    k.add("paint", slab([[-0.95, 0.2], [-0.95, 0.72], [-0.7, 0.9], [0.4, 0.9], [0.9, 0.55], [0.98, 0.3], [0.86, 0.18]], 1.12), [0, 0, 0]);
    k.add("hazard", slab([[0.44, 0.88], [0.86, 0.58], [0.9, 0.61], [0.47, 0.92]], 0.9, 0.005), [0.02, 0.01, 0]);
    k.box("steel", [0.14, 0.24, 1.2], [0.96, 0.3, 0], [0, 0, 0.15], 0.04);
    k.boxes("glow", [0.05, 0.08, 0.2], [0.83, 0.72, 0.3], [0, 0, 0.86], 0.02);
    // Люк, решітки й бортові листи — щоб лоб не був голим
    k.add("dark", cyl(0.24, 0.07, 18), [0.06, 0.93, 0.18]).add("steel", cyl(0.17, 0.05, 6), [0.06, 0.98, 0.18]);
    for (let i = 0; i < 4; i++) k.box("dark", [0.26, 0.03, 0.045], [0.08, 0.915, -0.18 - i * 0.075], [0, 0, 0], 0.008);
    k.boxes("trim", [0.5, 0.16, 0.05], [-0.5, 0.63, 0.95], [0, 0, 0], 0.02).boxes("trim", [0.5, 0.16, 0.05], [0.12, 0.63, 0.95], [0, 0, 0], 0.02).boxes("hazard", [0.3, 0.14, 0.05], [0.66, 0.63, 0.95], [0, 0, 0], 0.02);
    k.boxes("steel", [0.5, 0.07, 0.07], [0.98, 0.2, 0.3], [0, 0, 0.1], 0.02);
    // Каркас і стояки руки
    k.boxes("dark", [0.16, 0.62, 0.1], [-0.42, 1.12, 0.22], [0, 0, 0.12], 0.03);
    k.box("dark", [0.5, 0.2, 0.7], [-0.68, 0.98, 0], [0, 0, 0], 0.05);
    k.pair("chrome", cyl(0.07, 0.52, 12), [-0.9, 1.12, 0.42]);
    k.pair("dark", cyl(0.08, 0.06, 12), [-0.9, 1.4, 0.42]);
    bolts([[0.2, 0.915, 0.44], [0.2, 0.915, -0.44], [-0.6, 0.915, 0.46], [-0.6, 0.915, -0.46]], 0.045);
    arm = new THREE.Group();
    arm.position.set(-0.4, 1.36, 0);
    const a = new Kit();
    a.add("steel", cyl(0.12, 0.62, 16), [0, 0, 0], [Math.PI / 2, 0, 0]);
    a.box("steel", [2.2, 0.13, 0.16], [1.06, 0, 0], [0, 0, 0], 0.03);
    a.box("trim", [0.7, 0.19, 0.2], [0.55, 0, 0], [0, 0, 0], 0.04);
    a.box("hot", [0.5, 0.92, 0.56], [2.3, -0.08, 0], [0, 0, 0], 0.07);
    a.box("hazard", [0.52, 0.18, 0.58], [2.3, 0.12, 0], [0, 0, 0], 0.03);
    a.box("dark", [0.56, 0.12, 0.62], [2.3, -0.52, 0], [0, 0, 0], 0.03);
    a.into(arm, mats);
    body.add(arm);
  }

  // Запчастини видно на машині
  const top = { flip: [-0.62, 0.98], saw: [-0.3, 1.18], fire: [-0.5, 0.88], hammer: [-0.7, 1.1] }[kind] as [number, number];
  const n = (p: RobPart) => parts.filter((x) => x === p).length;
  if (n("armor")) k.boxes("steel", [0.86, 0.36, 0.05 + 0.04 * n("armor")], [-0.1, 0.46, 1.0], [0.12, 0, 0], 0.02).boxes("chrome", [0.05, 0.05, 0.1], [-0.4, 0.5, 1.04], [0, 0, 0], 0.02).boxes("chrome", [0.05, 0.05, 0.1], [0.2, 0.5, 1.04], [0, 0, 0], 0.02);
  if (n("heavy")) k.box("concrete", [1.3, 0.12 + 0.05 * n("heavy"), 1.0], [-0.1, 0.13, 0], [0, 0, 0], 0.02);
  if (n("spikes")) for (const z of [-0.62, 0.62]) for (const dx of [0, 0.22]) k.add("chrome", cone(0.06, 0.3, 8), [0.86 - dx, 0.3 + dx, z * 0.98], [0, 0, -Math.PI / 2]);
  if (n("turbo")) k.pair("chrome", cyl(0.1, 0.3, 14, 0.07), [-1.08, 0.4, 0.22], [0, 0, Math.PI / 2 + 0.1]).pair("glow", cyl(0.06, 0.02, 12), [-1.24, 0.38, 0.22], [0, 0, Math.PI / 2 + 0.1]);
  if (n("gyro")) k.pair("paint", cone(0.15, 0.34, 4), [top[0] + 0.1, top[1] + 0.16, 0.26], [0.18, Math.PI / 4, 0]).pair("bone", cone(0.09, 0.22, 4), [top[0] + 0.15, top[1] + 0.13, 0.26], [0.18, Math.PI / 4, 0]);
  if (n("cooler")) k.add("dark", cyl(0.2, 0.08, 16), [top[0] - 0.12, top[1] + 0.04, 0]).add("steel", new THREE.TorusGeometry(0.2, 0.025, 6, 20), [top[0] - 0.12, top[1] + 0.09, 0], [Math.PI / 2, 0, 0]);
  if (n("motor")) for (let i = 0; i < 2 * n("motor"); i++) k.pair("chrome", cyl(0.04, 0.34, 8), [-0.7 + i * 0.14, 0.72, 0.52], [0.7, 0, 0.2]);
  k.into(body, mats);

  // Антена з прапорцем кольору
  const mast = new THREE.Group();
  mast.name = "mast";
  const m = new Kit();
  m.add("steel", cyl(0.014, 0.75, 6), [0, 0.37, 0]);
  m.add("paint", slab([[0, 0], [-0.36, 0.09], [0, 0.22]], 0.02, 0.004), [0, 0.5, 0]);
  m.into(mast, mats);
  mast.position.set(-0.88, kind === "fire" ? 0.62 : 0.7, -0.4);
  body.add(mast);

  return { root, body, arm, wheels, paint, trim, glow, hot, color: paint.color.clone() };
}

/** Висота, довкола якої машина крутиться в польоті */
export const PIVOT: Record<RobKind, number> = { flip: 0.42, saw: 0.5, fire: 0.5, hammer: 0.62 };
/** На скільки вище лежить на даху */
export const ROOF: Record<RobKind, number> = { flip: 0.98, saw: 1.12, fire: 1.02, hammer: 1.3 };

export function disposeRig(r: Rig) {
  r.root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
  for (const m of [r.paint, r.trim, r.glow, r.hot]) m.dispose();
}
