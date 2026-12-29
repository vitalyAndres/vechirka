import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { KNIFE, type KnifeFace, type KnifeItem } from "@vechirka/shared";

export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const std = (color: string, roughness = 0.6, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
export function art(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

/** Тіло → сітка. У світі шеф стоїть далі по −Z, тож z дзеркалимо й обходимо грань навпаки */
export function bodyGeometry(faces: KnifeFace[]) {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const geo = new THREE.BufferGeometry();
  const kind = (s: number) => (s === 5 ? 1 : s === -1 ? 2 : 0);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (const k of [0, 1, 2]) {
    const start = pos.length / 3;
    for (const f of faces) {
      if (kind(f.side) !== k) continue;
      const p = f.pts.map(([x, y, z]) => new THREE.Vector3(x, y, -z)).reverse();
      const n = new THREE.Vector3();
      for (let i = 1; i + 1 < p.length; i++) n.add(a.subVectors(p[i], p[0]).cross(b.subVectors(p[i + 1], p[0])));
      n.normalize();
      const at = (q: THREE.Vector3) => (Math.abs(n.y) > 0.6 ? [q.x + 0.5, q.z + 0.5] : Math.abs(n.x) > 0.6 ? [q.z + 0.5, q.y + 0.5] : [q.x + 0.5, q.y + 0.5]);
      for (let i = 1; i + 1 < p.length; i++)
        for (const q of [p[0], p[i], p[i + 1]]) {
          pos.push(q.x, q.y, q.z);
          nor.push(n.x, n.y, n.z);
          uv.push(...at(q));
        }
    }
    geo.addGroup(start, pos.length / 3 - start, k);
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}
/** Чорнильний контур: ребра всіх граней */
export function edgeGeometry(faces: KnifeFace[]) {
  const p: number[] = [];
  for (const f of faces) {
    if (f.side === 6) continue;
    f.pts.forEach(([x, y, z], i) => {
      const [u, v, w] = f.pts[(i + 1) % f.pts.length];
      p.push(x * 1.002, y * 1.002, -z * 1.002, u * 1.002, v * 1.002, -w * 1.002);
    });
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
}

const lathe = (pts: [number, number][], n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

// ---------- Речі на столі ----------

const ring = (r: number, c: string) => {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.86, r, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  return m;
};
let label: THREE.Texture | null = null;
export function buildItem(kind: KnifeItem, seed: number): THREE.Group {
  const g = new THREE.Group();
  if (kind === "bottle") {
    const c = ["#5a1f14", "#1f4a34", "#6b4a12"][seed % 3];
    g.add(mesh(lathe([[0, 0], [0.4, 0], [0.42, 0.08], [0.42, 1.25], [0.36, 1.5], [0.17, 1.8], [0.15, 2.2], [0, 2.2]]), std(c, 0.12, 0.05)));
    label ??= art(256, 96, (q) => {
      q.fillStyle = "#f4e6c4";
      q.fillRect(0, 0, 256, 96);
      q.fillStyle = "#b3261e";
      q.fillRect(0, 0, 256, 12);
      q.fillRect(0, 84, 256, 12);
      for (const x of [64, 192]) {
        q.beginPath();
        q.ellipse(x - 6, 48, 26, 13, 0, 0, 7);
        q.moveTo(x + 14, 48);
        q.lineTo(x + 34, 34);
        q.lineTo(x + 34, 62);
        q.fill();
      }
    });
    g.add(mesh(new THREE.CylinderGeometry(0.428, 0.428, 0.62, 28, 1, true), new THREE.MeshStandardMaterial({ map: label, roughness: 0.8 }), 0, 0.72));
    g.add(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.24, 16), std("#c8322b", 0.4), 0, 2.26));
  } else if (kind === "bowl") {
    const c = ["#2b5d8a", "#b3392c", "#3d7a63"][seed % 3];
    g.add(mesh(lathe([[0, 0], [0.34, 0], [0.36, 0.1], [0.6, 0.24], [0.74, 0.55], [0.7, 0.56], [0.55, 0.3], [0, 0.3]], 36), std(c, 0.25)));
    g.add(mesh(new THREE.TorusGeometry(0.72, 0.022, 8, 40), std("#f4e6c4", 0.4), 0, 0.555, 0, false).rotateX(Math.PI / 2));
    g.add(mesh(new THREE.CylinderGeometry(0.64, 0.6, 0.06, 32), std("#c98a3a", 0.2), 0, 0.44, 0, false));
    for (let i = 0; i < 4; i++) g.add(mesh(new THREE.TorusGeometry(0.16 + i * 0.1, 0.028, 6, 26, 4.6), std("#f6dc9a", 0.5), (i % 2) * 0.08 - 0.04, 0.48, (i % 3) * 0.05 - 0.05, false).rotateX(Math.PI / 2));
    g.add(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20), std("#fff6e8", 0.6), 0.22, 0.51, 0.16), mesh(new THREE.SphereGeometry(0.085, 12, 8), std("#ff9d1f", 0.5), 0.22, 0.53, 0.16));
  } else if (kind === "cucumber") {
    const m = mesh(new THREE.CapsuleGeometry(0.27, 2.2, 8, 18), std("#3f7d2c", 0.45), 0, 0.27);
    m.rotation.z = Math.PI / 2;
    g.add(m);
    const bump = new THREE.SphereGeometry(0.035, 6, 5);
    const bm = std("#7fb04f", 0.6);
    for (let i = 0; i < 26; i++) {
      const a = (i * 2.4) % (Math.PI * 2);
      g.add(mesh(bump, bm, -1.15 + (i / 25) * 2.3, 0.27 + Math.sin(a) * 0.26, Math.cos(a) * 0.26, false));
    }
  } else if (kind === "soy") {
    const s = new THREE.Shape();
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = 1.05 + Math.sin(a * 3 + seed) * 0.12 + Math.sin(a * 5 + seed * 2) * 0.07;
      s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
    const m = mesh(new THREE.ShapeGeometry(s), std("#2a0f08", 0.06, 0.1, { transparent: true, opacity: 0.86 }), 0, 0.016, 0, false);
    m.rotation.x = -Math.PI / 2;
    g.add(m);
  } else if (kind === "wasabi") {
    const m = std("#8fd14a", 0.65);
    for (let i = 0; i < 5; i++) {
      const t = mesh(new THREE.TorusGeometry(0.42 - i * 0.085, 0.13 - i * 0.012, 10, 24), m, 0, 0.1 + i * 0.12);
      t.rotation.x = Math.PI / 2 + 0.08 * i;
      g.add(t);
    }
    g.add(mesh(new THREE.ConeGeometry(0.1, 0.24, 12), m, 0, 0.72), ring(0.68, "#b8ff5c"));
  } else if (kind === "rice") {
    const s = new THREE.Shape();
    s.moveTo(0, 0.52);
    s.bezierCurveTo(0.26, 0.52, 0.62, -0.2, 0.5, -0.38);
    s.bezierCurveTo(0.42, -0.46, -0.42, -0.46, -0.5, -0.38);
    s.bezierCurveTo(-0.62, -0.2, -0.26, 0.52, 0, 0.52);
    const tri = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, -0.15);
    const b = new THREE.Group();
    b.name = "spin";
    b.position.y = 0.95;
    b.add(mesh(tri, std("#fffdf4", 0.9)), mesh(new RoundedBoxGeometry(0.42, 0.46, 0.5, 2, 0.04), std("#16301f", 0.7), 0, -0.28));
    g.add(b, ring(0.86, "#7dffb0"));
  } else {
    const b = new THREE.Group();
    b.name = "spin";
    b.position.y = 0.45;
    b.add(dome(0.52, false));
    g.add(b, ring(0.86, "#8fd8ff"));
  }
  return g;
}
/** Кришка-баранчик: на столі — ціла, на кубику — прозора */
export function dome(r: number, clear: boolean) {
  const g = new THREE.Group();
  const m = clear ? std("#d8f2ff", 0.05, 0.2, { transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }) : std("#dfe6ec", 0.18, 0.85, { side: THREE.DoubleSide });
  const s = mesh(new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0, 0, !clear);
  const metal = std("#dfe6ec", 0.2, 0.85);
  g.add(s, mesh(new THREE.TorusGeometry(r, r * 0.06, 8, 32), metal).rotateX(Math.PI / 2), mesh(new THREE.SphereGeometry(r * 0.15, 14, 10), metal, 0, r * 1.1));
  return g;
}
export function buildRoll() {
  const g = new THREE.Group();
  // Рис назовні, з кунжутом та ікрою: так рол упізнають і ззаду
  const coat = art(256, 256, (q) => {
    q.fillStyle = "#fbf6e6";
    q.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      q.fillStyle = i % 9 === 0 ? "#2a1c18" : i % 4 === 0 ? "#ff7a2e" : i % 2 ? "#ffffff" : "#e6dcc0";
      q.beginPath();
      q.ellipse((i * 97) % 256, (i * 61 + (i % 7) * 13) % 256, i % 4 ? 5 : 4.5, i % 4 ? 3 : 4.5, i, 0, 7);
      q.fill();
    }
  }, [3, 1]);
  const nori = mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.9, 30, 1, true), new THREE.MeshStandardMaterial({ map: coat, roughness: 0.8 }));
  const end = art(128, 128, (q) => {
    q.fillStyle = "#fbf6e6";
    q.fillRect(0, 0, 128, 128);
    const c = (r: number, f: string, x = 64, y = 64) => ((q.fillStyle = f), q.beginPath(), q.arc(x, y, r, 0, 7), q.fill());
    c(50, "#12261a");
    c(45, "#fffdf2");
    for (let i = 0; i < 50; i++) c(3.4, i % 2 ? "#efe8d2" : "#ffffff", 64 + Math.cos(i * 2.4) * (24 + (i % 5) * 4), 64 + Math.sin(i * 2.4) * (24 + (i % 5) * 4));
    c(25, "#ff8a5c");
    c(11, "#77b83f", 56, 56);
  });
  const cap = new THREE.MeshStandardMaterial({ map: end, roughness: 0.8 });
  g.add(nori);
  for (const s of [-1, 1]) {
    const m = mesh(new THREE.CircleGeometry(0.8, 30), cap, 0, s * 0.95);
    m.rotation.x = (-s * Math.PI) / 2;
    g.add(m);
  }
  g.rotation.z = Math.PI / 2;
  const o = new THREE.Group();
  o.add(g);
  return o;
}
export function buildFly(color: string) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.24, 16, 12).scale(1, 0.9, 1.35), std(color, 0.4)), mesh(new THREE.SphereGeometry(0.17, 14, 10), std("#241c2c", 0.4), 0, 0.05, 0.36));
  for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.12, 12, 8), std("#c8322b", 0.25), s * 0.11, 0.12, 0.42));
  const wing = new THREE.MeshBasicMaterial({ color: "#e8f6ff", transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.26, 16).scale(1, 0.55, 1).translate(0.26, 0, 0), wing);
    w.name = "wing";
    w.position.set(s * 0.1, 0.16, -0.04);
    w.rotation.set(-Math.PI / 2, 0, s < 0 ? Math.PI : 0);
    g.add(w);
  }
  return g;
}

// ---------- Кухня ----------

const at = (x: number, y: number, z: number, s = 1, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));
function many(geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], tint?: (i: number) => string) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((q, i) => {
    m.setMatrixAt(i, q);
    if (tint) m.setColorAt(i, new THREE.Color(tint(i)));
  });
  m.frustumCulled = false;
  return m;
}

/** Стіл із ділянок: [вид, від z, до z, куди несе]. Закінчується перед шефом, а не під ним */
export function buildTable(zones: number[][]) {
  const g = new THREE.Group();
  const L = KNIFE.len;
  const wood = art(512, 1024, (q) => {
    q.fillStyle = "#c98e52";
    q.fillRect(0, 0, 512, 1024);
    for (let p = 0; p < 4; p++) {
      const x = p * 128;
      q.fillStyle = ["#d09a5e", "#c1834a", "#cd9356", "#bb7e45"][p];
      q.fillRect(x, 0, 128, 1024);
      for (let i = 0; i < 22; i++) {
        q.strokeStyle = i % 3 ? "#8f562a30" : "#6b3c1a40";
        q.lineWidth = 1 + (i % 4);
        q.beginPath();
        const u = x + 4 + ((i * 37) % 120);
        q.moveTo(u, 0);
        q.bezierCurveTo(u + 9, 300, u - 9, 700, u, 1024);
        q.stroke();
      }
      q.fillStyle = "#5a2f1470";
      q.fillRect(x, 0, 3, 1024);
      q.fillRect(x, (p * 311) % 1024, 128, 3);
    }
    // Старі сліди ножа
    q.strokeStyle = "#6b3c1a5c";
    q.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const [x, y] = [(i * 197) % 480, (i * 331) % 1000];
      q.beginPath();
      q.moveTo(x, y);
      q.lineTo(x + 30 + (i % 5) * 12, y + (i % 7) * 7 - 20);
      q.stroke();
    }
  }, [1, 1]);
  const W = KNIFE.w + 0.5;
  const topMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.48 });
  const edge = std("#8a4f28", 0.55);
  const under = std("#75411f", 0.6);
  const tape = new THREE.MeshBasicMaterial({ map: art(256, 32, (q) => {
    q.fillStyle = "#f4e6c4";
    q.fillRect(0, 0, 256, 32);
    q.fillStyle = "#c8322b";
    for (let i = -1; i < 9; i++) q.beginPath(), q.moveTo(i * 32, 32), q.lineTo(i * 32 + 16, 32), q.lineTo(i * 32 + 32, 0), q.lineTo(i * 32 + 16, 0), q.fill();
  }) });
  const flat = (w: number, d: number, mat: THREE.Material, y: number, z: number, x = 0) => {
    const m = mesh(new THREE.PlaneGeometry(w, d), mat, x, y, -z, false);
    m.rotation.x = -Math.PI / 2;
    g.add(m);
    return m;
  };
  const gaps = zones.filter((z) => z[0] === 2).sort((a, b) => a[1] - b[1]);
  let from = -26;
  for (const to of [...gaps.map((z) => z[1] / 100), L + KNIFE.end]) {
    const [len, mid] = [to - from, (to + from) / 2];
    const top = new THREE.PlaneGeometry(W, len);
    // Дошки однакові на всіх столах, хоч які вони завдовжки
    const uv = top.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (from + uv.getY(i) * len) / 14);
    const m = mesh(top, topMat, 0, 0, -mid, false);
    m.rotation.x = -Math.PI / 2;
    g.add(m, mesh(new THREE.BoxGeometry(W, 1.3, len - 0.02), under, 0, -0.67, -mid, false));
    for (const s of [-1, 1]) g.add(mesh(new RoundedBoxGeometry(0.34, 0.5, len, 2, 0.1), edge, s * (KNIFE.w / 2 + 0.3), -0.1, -mid, false));
    // Торці: видно, що стіл справді скінчився
    for (const z of [from + 0.1, to - 0.1]) g.add(mesh(new RoundedBoxGeometry(W + 0.3, 0.5, 0.24, 2, 0.08), edge, 0, -0.2, -z, false));
    for (const s of [-1, 1]) for (const z of [from + 1.2, to - 1.2]) g.add(mesh(new THREE.BoxGeometry(0.6, 8, 0.6), under, s * (KNIFE.w / 2 - 0.4), -5, -z, false));
    if (to < L) flat(KNIFE.w, 0.34, tape, 0.012, to - 0.42);
    from = gaps.find((z) => z[1] / 100 === to)?.[2]! / 100;
  }
  // Мітки: скільки до шефа
  const mark = new THREE.MeshBasicMaterial({ color: "#5a2f14", transparent: true, opacity: 0.4 });
  for (let z = 14; z < L; z += 14) if (!zones.some((q) => z > q[1] / 100 - 0.3 && z < q[2] / 100 + 0.3)) flat(KNIFE.w, 0.1, mark, 0.008, z);
  const line = new THREE.MeshBasicMaterial({ map: art(256, 32, (q) => {
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) (q.fillStyle = (i + j) % 2 ? "#b3261e" : "#f4e6c4"), q.fillRect(i * 16, j * 16, 16, 16);
  }), transparent: true, opacity: 0.85 });
  flat(KNIFE.w, 0.5, line, 0.012, L - KNIFE.ring);

  const belts: { map: THREE.Texture; dir: number }[] = [];
  const steel = std("#aab4bb", 0.3, 0.8);
  for (const [kind, a, b, dir] of zones) {
    const [z0, z1] = [a / 100, b / 100];
    if (kind === 0) {
      // Стрічка конвеєра: шеврони показують, куди везе
      const map = art(128, 128, (q) => {
        q.fillStyle = "#2c3a44";
        q.fillRect(0, 0, 128, 128);
        q.fillStyle = "#354752";
        q.fillRect(0, 0, 6, 128);
        q.strokeStyle = "#ffd23f";
        q.lineWidth = 13;
        q.lineJoin = "miter";
        q.beginPath();
        q.moveTo(64 - dir * 16, 28);
        q.lineTo(64 + dir * 16, 64);
        q.lineTo(64 - dir * 16, 100);
        q.stroke();
      }, [5, Math.round((z1 - z0) / 1.6)]);
      flat(KNIFE.w, z1 - z0, new THREE.MeshStandardMaterial({ map, roughness: 0.75 }), 0.014, (z0 + z1) / 2);
      for (const z of [z0, z1]) {
        const bar = mesh(new THREE.CylinderGeometry(0.09, 0.09, KNIFE.w, 10), steel, 0, 0.02, -z, false);
        bar.rotation.z = Math.PI / 2;
        g.add(bar);
      }
      belts.push({ map, dir });
    } else if (kind === 1) {
      const hot = art(256, 128, (q) => {
        q.fillStyle = "#2a2422";
        q.fillRect(0, 0, 256, 128);
        for (let i = 0; i < 8; i++) {
          const k = q.createLinearGradient(0, i * 16 + 3, 0, i * 16 + 13);
          k.addColorStop(0, "#7a1f0c");
          k.addColorStop(0.5, "#ff8a2e");
          k.addColorStop(1, "#7a1f0c");
          q.fillStyle = k;
          q.fillRect(8, i * 16 + 4, 240, 8);
        }
      });
      flat(KNIFE.w, z1 - z0, new THREE.MeshBasicMaterial({ map: hot }), 0.014, (z0 + z1) / 2);
      for (const z of [z0, z1]) g.add(mesh(new THREE.BoxGeometry(KNIFE.w, 0.07, 0.16), steel, 0, 0.02, -z, false));
    }
  }
  return { group: g, belts };
}

/** Нічна кухня: обабіч столу плити, полиці, ліхтарі; позаду шефа — завіса з рибами */
export function buildKitchen() {
  const g = new THREE.Group();
  const L = KNIFE.len;
  const from = 26;
  const long = L + from + 12;
  const mid = -(L + 12 - from) / 2;

  // Підлога й стіни
  const floor = mesh(new THREE.PlaneGeometry(60, long + 30), std("#1a2730", 0.35), 0, -9, mid, false);
  floor.rotation.x = -Math.PI / 2;
  g.add(floor);
  const tile = art(256, 256, (q) => {
    q.fillStyle = "#14303a";
    q.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 2; x++) {
        q.fillStyle = ["#1f4a56", "#23525e", "#1b434f", "#265864"][(x * 3 + y * 5) % 4];
        q.beginPath();
        q.roundRect(x * 128 + 3 + (y % 2) * 64 - 64, y * 64 + 3, 122, 58, 6);
        q.roundRect(x * 128 + 131 + (y % 2) * 64 - 64, y * 64 + 3, 122, 58, 6);
        q.fill();
      }
  }, [long / 5, 6]);
  const wall = new THREE.MeshStandardMaterial({ map: tile, roughness: 0.4 });
  const wide = std("#5b3620", 0.7);
  const zs = Array.from({ length: Math.ceil(long / 12) }, (_, i) => from - 6 - i * 12);
  for (const s of [-1, 1]) {
    const w = mesh(new THREE.PlaneGeometry(long + 10, 30), wall, s * 17, 6, mid, false);
    w.rotation.y = (-s * Math.PI) / 2;
    g.add(w, mesh(new THREE.BoxGeometry(6, 7.4, long), std(s < 0 ? "#273d47" : "#2d2a35", 0.5, 0.2), s * 14, -5.4, mid, false), mesh(new THREE.BoxGeometry(6.4, 0.4, long), std("#66747c", 0.55, 0.45), s * 13.9, -1.6, mid, false));
    for (const y of [3.4, 7.6]) g.add(mesh(new THREE.BoxGeometry(2.6, 0.24, long), wide, s * 15.8, y, mid, false));
    // Труба під стелею, з якої звисають пательні
    const pipe = mesh(new THREE.CylinderGeometry(0.1, 0.1, long, 8), std("#c08a4a", 0.3, 0.8), s * 10.4, 12.2, mid, false);
    pipe.rotation.x = Math.PI / 2;
    g.add(pipe);
  }
  const jars: THREE.Matrix4[] = [];
  const bowls: THREE.Matrix4[] = [];
  const pans: THREE.Matrix4[] = [];
  const pots: THREE.Matrix4[] = [];
  const flames: THREE.Matrix4[] = [];
  const lamps: THREE.Matrix4[] = [];
  for (const z of zs)
    for (const s of [-1, 1]) {
      for (const y of [3.52, 7.72])
        for (let i = 0; i < 6; i++) (((i * 7 + Math.round(z) + (y > 5 ? 3 : 0)) % 3 + 3) % 3 ? jars : bowls).push(at(s * (15.4 + ((i * 13) % 5) * 0.12), y, z - 5 + i * 2 + ((i * 29) % 7) * 0.08, 0.95 + ((i * 17) % 5) * 0.12));
      for (let i = 0; i < 3; i++) pans.push(at(s * 10.4, 12.1, z - 4 + i * 3.4, 0.9 + (i % 2) * 0.3, Math.PI / 2));
      if (Math.round(z / 12) % 2 === (s > 0 ? 0 : -0)) {
        pots.push(at(s * 12.6, -1.3, z, 1.15), at(s * 12.8, -1.3, z - 4, 0.95));
        flames.push(at(s * 12.6, -1.32, z, 1.15), at(s * 12.8, -1.32, z - 4, 0.95));
      }
      if (Math.round(z / 12) % 2 !== 0) lamps.push(at(s * 7.4, 10.6, z));
    }
  const tints = ["#c8763a", "#8fb8a0", "#d9c28a", "#a14a3a", "#5d86a8", "#e3d8c0", "#6b8f4a"];
  g.add(many(lathe([[0, 0], [0.55, 0], [0.6, 0.1], [0.6, 1.2], [0.42, 1.45], [0.42, 1.6], [0.5, 1.62], [0.5, 1.85], [0, 1.85]], 14), std("#fff", 0.35), jars, (i) => tints[i % tints.length]));
  g.add(many(lathe([[0, 0], [0.35, 0], [0.85, 0.6], [0.85, 0.75], [0.35, 0.18], [0.85, 0.82], [0.85, 0.95], [0.75, 0.94], [0.4, 0.45], [0, 0.4]], 18), std("#fff", 0.35), bowls, (i) => tints[(i * 3 + 2) % tints.length]));
  const pan = mergeGeometries([new THREE.CylinderGeometry(0.95, 0.8, 0.28, 24).rotateX(Math.PI / 2).translate(0, -2.5, 0).toNonIndexed(), new THREE.BoxGeometry(0.17, 1.6, 0.08).translate(0, -0.8, 0).toNonIndexed()]);
  g.add(many(pan, std("#fff", 0.32, 0.75), pans, (i) => ["#b5653a", "#40464f", "#c98a4e"][i % 3]));
  g.add(many(lathe([[0, 0.3], [1.1, 0.3], [1.15, 0.4], [1.15, 1.7], [1.25, 1.75], [1.2, 1.85], [0.3, 2.15], [0.2, 2.4], [0, 2.4]], 22), std("#fff", 0.28, 0.75), pots, (i) => (i % 3 ? "#b9c2c8" : "#b5653a")));
  const fire: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) fire.push(new THREE.ConeGeometry(0.1, 0.42, 6).translate(Math.cos((i / 12) * 6.283) * 0.82, 0.2, Math.sin((i / 12) * 6.283) * 0.82).toNonIndexed());
  const blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.95, 2.4), toneMapped: false });
  g.add(many(mergeGeometries(fire), blue, flames));
  // Паперові ліхтарі
  const paper = new THREE.MeshBasicMaterial({ toneMapped: false, map: art(64, 64, (q) => {
    const k = q.createLinearGradient(0, 0, 0, 64);
    k.addColorStop(0, "#a8481c");
    k.addColorStop(0.5, "#ffd590");
    k.addColorStop(1, "#b8501e");
    q.fillStyle = k;
    q.fillRect(0, 0, 64, 64);
    q.fillStyle = "#5a200c66";
    for (let i = 1; i < 8; i++) q.fillRect(0, i * 8, 64, 1.5);
  }) });
  paper.color.setScalar(1.25);
  g.add(many(new THREE.SphereGeometry(1, 20, 14).scale(1, 1.25, 1), paper, lamps));
  g.add(many(mergeGeometries([new THREE.CylinderGeometry(0.5, 0.5, 0.18, 16).translate(0, 1.25, 0), new THREE.CylinderGeometry(0.5, 0.5, 0.18, 16).translate(0, -1.25, 0), new THREE.CylinderGeometry(0.03, 0.03, 12, 5).translate(0, 7, 0)]), std("#1d1418", 0.7), lamps));

  // Торець: за шефом
  const back = -(L + 17);
  const bt = tile.clone();
  bt.repeat.set(7, 6);
  g.add(mesh(new THREE.PlaneGeometry(36, 30), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.4 }), 0, 6, back, false));
  const cloth = art(1024, 420, (q) => {
    q.fillStyle = "#a5271f";
    q.fillRect(0, 0, 1024, 420);
    q.fillStyle = "#f4e6c4";
    for (let i = 0; i < 4; i++) {
      const [x, y] = [128 + i * 256, 220 + (i % 2) * 24];
      q.save();
      q.translate(x, y);
      q.scale(i % 2 ? -1 : 1, 1);
      q.rotate(-0.25);
      q.beginPath();
      q.ellipse(-8, 0, 70, 32, 0, 0, 7);
      q.moveTo(50, 0);
      q.quadraticCurveTo(76, -10, 100, -40);
      q.quadraticCurveTo(90, 0, 100, 40);
      q.quadraticCurveTo(76, 10, 50, 0);
      q.fill();
      q.fillStyle = "#a5271f";
      q.beginPath();
      q.arc(-50, -7, 6, 0, 7);
      q.fill();
      q.strokeStyle = "#a5271f";
      q.lineWidth = 4;
      for (const k of [-24, -4, 16]) {
        q.beginPath();
        q.arc(k - 14, 0, 22, -0.9, 0.9);
        q.stroke();
      }
      q.fillStyle = "#f4e6c4";
      q.restore();
    }
    q.fillStyle = "#5a0f0c";
    q.fillRect(0, 0, 1024, 26);
    for (let i = 1; i < 4; i++) q.fillRect(i * 256 - 3, 60, 6, 360);
  });
  g.add(mesh(new THREE.PlaneGeometry(27, 11), new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.9, emissive: "#401008", emissiveIntensity: 0.35 }), 0, 11.5, back + 1.2, false));
  g.add(many(new THREE.SphereGeometry(1.5, 20, 14).scale(1, 1.25, 1), paper, [at(-14.4, 9, back + 3), at(14.4, 9, back + 3)]));
  return { group: g, blue };
}

// ---------- Шеф ----------

/** Фартух: риба, кишеня й сліди попередніх гравців */
const apronArt = () => art(256, 384, (q) => {
  q.fillStyle = "#f1e7cf";
  q.fillRect(0, 0, 256, 384);
  q.strokeStyle = "#b3261e";
  q.lineWidth = 7;
  q.strokeRect(9, 9, 238, 366);
  q.fillStyle = "#1f5fa8";
  q.beginPath();
  q.ellipse(118, 120, 46, 24, 0, 0, 7);
  q.moveTo(154, 120);
  q.lineTo(194, 94);
  q.lineTo(194, 146);
  q.fill();
  q.fillStyle = "#f1e7cf";
  q.beginPath();
  q.arc(92, 114, 5, 0, 7);
  q.fill();
  q.strokeStyle = "#c9b98f";
  q.lineWidth = 5;
  q.strokeRect(62, 196, 132, 78);
  for (const [x, y, r, c] of [[200, 180, 13, "#b5402a"], [48, 176, 9, "#7a4a1c"], [190, 60, 8, "#8fbf4d"], [60, 300, 15, "#b5402a"], [176, 316, 10, "#7a4a1c"]] as const) {
    q.fillStyle = c + "a0";
    q.beginPath();
    for (let i = 0; i < 14; i++) q.lineTo(x + Math.cos(i * 0.449) * r * (i % 2 ? 1 : 0.72), y + Math.sin(i * 0.449) * r * (i % 3 ? 1 : 0.7));
    q.fill();
  }
});

export class Chef {
  readonly root = new THREE.Group();
  private tilt = new THREE.Group();
  private head = new THREE.Group();
  private skin = std("#e9a878", 0.62);
  private brows: THREE.Mesh[] = [];
  private eyes: THREE.Mesh[] = [];
  private jaw!: THREE.Mesh;
  private crosses = new THREE.Group();
  /** Ґулі й пластир: ростуть, що менше в шефа нервів */
  private bumps: THREE.Object3D[] = [];
  private bump = [0, 0, 0];
  /** Долоня на столі: куди, у світі шефа; замах чи вже лежить */
  private slapTo: { at: THREE.Vector3; down: boolean } | null = null;
  /** Стіл порожній, шеф задоволений */
  glee = false;
  /** Зірки довкола голови після нокауту */
  private stars = new THREE.Group();
  private arms: { sh: THREE.Vector3; hand: THREE.Vector3; to: THREE.Vector3; up: THREE.Mesh; low: THREE.Mesh; fist: THREE.Group; knife: THREE.Group; palm: THREE.Group }[] = [];
  private act: { kind: number; a: number; left: number; warn: number; hit: number; arm: number } | null = null;
  private hurt = 0;
  private down = 0;
  private t = 0;
  private turnArm = 0;
  ko = false;

  constructor() {
    const { tilt, head, skin } = this;
    this.root.add(tilt);
    // Синя куртка з білими облямівками
    const coat = std("#1f5fa8", 0.75);
    const trim = std("#d8c69c", 0.9);
    const dark = std("#231a24", 0.7);
    const shape: [number, number][] = [[0, -4], [2.75, -4], [2.95, -1], [2.9, 1.6], [2.6, 3.8], [1.5, 5.1], [0, 5.3]];
    tilt.add(mesh(lathe(shape, 30).scale(1, 1, 0.78), coat));
    // Фартух облягає живіт спереду
    const front = new THREE.LatheGeometry([[2.95, -4.2], [3.03, -1], [2.98, 1.6], [2.78, 3.1]].map(([x, y]) => new THREE.Vector2(x, y)), 22, -0.82, 1.64).scale(1, 1, 0.79);
    tilt.add(mesh(front, new THREE.MeshStandardMaterial({ map: apronArt(), roughness: 0.9, side: THREE.DoubleSide })));
    for (const s of [-1, 1]) {
      const l = mesh(new THREE.BoxGeometry(0.34, 2.3, 0.16), trim, s * 1.35, 4.05, 1.5);
      l.rotation.set(-0.62, 0, s * 0.24);
      tilt.add(l);
      // Штани й чоботи: шеф стоїть на підлозі, а не росте зі столу
      this.root.add(mesh(new THREE.CylinderGeometry(1.12, 0.95, 3, 18), std("#38424d", 0.8), s * 1.3, -5.1, 0), mesh(new RoundedBoxGeometry(1.7, 0.9, 2.7, 3, 0.3), dark, s * 1.35, -6.75, 0.45));
    }
    const v = mesh(new THREE.CircleGeometry(0.9, 3), skin, 0, 4.35, 1.74);
    v.rotation.set(-0.3, 0, -Math.PI / 2);
    tilt.add(v, mesh(new THREE.TorusGeometry(2.62, 0.22, 10, 36).scale(1.12, 0.84, 1), std("#b3261e", 0.7), 0, 0.3, 0).rotateX(Math.PI / 2));

    head.position.set(0, 7.4, 0.2);
    tilt.add(head);
    head.add(mesh(new THREE.SphereGeometry(1.75, 36, 26).scale(1.06, 1, 0.95), skin));
    for (const s of [-1, 1]) {
      head.add(mesh(new THREE.SphereGeometry(0.42, 16, 12).scale(0.6, 1, 0.8), skin, s * 1.84, 0, -0.1));
      const eye = mesh(new THREE.SphereGeometry(0.4, 20, 14).scale(1, 1, 0.5), std("#fff", 0.25, 0, { emissive: "#fff", emissiveIntensity: 0.12 }), s * 0.62, 0.22, 1.45);
      const dot = mesh(new THREE.SphereGeometry(0.15, 12, 10), dark, 0, 0, 0.2);
      dot.name = "dot";
      eye.add(dot);
      this.eyes.push(eye);
      const brow = mesh(new RoundedBoxGeometry(1.05, 0.34, 0.36, 3, 0.14), std("#8a3a18", 0.9), s * 0.66, 0.78, 1.52);
      this.brows.push(brow);
      // Вуса — дві креветки
      const curl = mesh(new THREE.TorusGeometry(0.52, 0.2, 10, 20, 2.5).rotateZ(0.3), std("#9c4420", 0.85), s * 0.62, -0.72, 1.55);
      curl.scale.x = s;
      head.add(eye, brow, curl);
      const x = new THREE.Group();
      for (const r of [-1, 1]) x.add(mesh(new RoundedBoxGeometry(0.75, 0.16, 0.14, 2, 0.05), dark).rotateZ(r * 0.8));
      x.position.set(s * 0.62, 0.22, 1.7);
      this.crosses.add(x);
    }
    this.crosses.visible = this.stars.visible = false;
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) star[i ? "lineTo" : "moveTo"](Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.2 : 0.46), Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.2 : 0.46));
    const gold = std("#ffd23f", 0.4, 0, { emissive: "#ffb400", emissiveIntensity: 0.6 });
    for (let i = 0; i < 5; i++) this.stars.add(mesh(new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: false }), gold, Math.cos((i / 5) * 6.283) * 2.3, Math.sin(i * 2) * 0.15, Math.sin((i / 5) * 6.283) * 2.3));
    this.stars.position.y = 2.1;
    this.stars.rotation.x = 0.15;
    head.add(this.stars);
    this.jaw = mesh(new RoundedBoxGeometry(0.95, 0.42, 0.3, 3, 0.1), std("#fff7e6", 0.4), 0, -1.02, 1.38);
    head.add(this.crosses, this.jaw, mesh(new THREE.SphereGeometry(0.44, 18, 14), std("#d9573a", 0.45), 0, -0.22, 1.78));
    for (let i = 1; i < 4; i++) this.jaw.add(mesh(new THREE.BoxGeometry(0.035, 0.42, 0.02), dark, -0.475 + i * 0.24, 0, 0.16, false));
    this.jaw.add(mesh(new THREE.BoxGeometry(0.95, 0.035, 0.02), dark, 0, 0, 0.16, false));
    // Пов'язка-джгут і рудий чубчик
    const band = std("#d8c69c", 0.9);
    const tor = mesh(new THREE.TorusGeometry(1.62, 0.2, 10, 40), band, 0, 1.02, 0);
    tor.rotation.x = Math.PI / 2 - 0.1;
    head.add(tor, mesh(new THREE.SphereGeometry(0.34, 14, 10), std("#b3261e", 0.7), 1.2, 1.15, 1.02));
    const hair = std("#9c4420", 0.9);
    head.add(mesh(new THREE.SphereGeometry(1.5, 26, 12, 0, 6.3, 0, 1.2).scale(1.02, 0.75, 0.95), hair, 0, 0.95, -0.05), mesh(new THREE.SphereGeometry(0.62, 18, 14), hair, 0, 2.28, -0.2), mesh(new THREE.TorusGeometry(0.42, 0.12, 8, 20), std("#b3261e", 0.7), 0, 1.86, -0.15).rotateX(Math.PI / 2));

    // Три ґулі, на другій — пластир навхрест
    for (const [x, y, z, k] of [[-0.75, 1.42, 0.95, 0.42], [0.72, 1.5, 0.9, 0.5], [0.05, 1.62, 0.85, 0.62]]) {
      const b = new THREE.Group();
      b.add(mesh(new THREE.SphereGeometry(k, 18, 14), std("#e0524a", 0.4)));
      if (x > 0.5) for (const q of [-0.7, 0.7]) b.add(mesh(new RoundedBoxGeometry(0.8, 0.2, 0.06, 2, 0.03), std("#f3d9b0", 0.9), 0, 0.02, k + 0.01).rotateZ(q));
      b.position.set(x, y, z);
      b.scale.setScalar(0.001);
      this.bumps.push(b);
      head.add(b);
    }

    for (const s of [-1, 1]) {
      const up = mesh(new THREE.CylinderGeometry(0.62, 0.95, 1, 18), coat);
      const low = mesh(new THREE.CylinderGeometry(0.42, 0.5, 1, 16), skin);
      const fist = new THREE.Group();
      fist.add(mesh(new THREE.SphereGeometry(0.6, 18, 14), skin));
      const knife = new THREE.Group();
      const blade = new THREE.Shape();
      blade.moveTo(0, -0.5);
      blade.lineTo(0, 0.75);
      blade.lineTo(3.6, 0.75);
      blade.quadraticCurveTo(4.2, 0.4, 4.1, -0.5);
      blade.quadraticCurveTo(2, -0.85, 0, -0.5);
      knife.add(
        mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.08, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 2 }).translate(0.7, 0, -0.04), std("#c3ced5", 0.5, 0.45)),
        mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.7, 14).rotateZ(Math.PI / 2), std("#3a2118", 0.6)),
      );
      const ball = fist.children[0];
      fist.add(knife);
      // Розчепірена долоня: пальцями до гравців
      const palm = new THREE.Group();
      palm.add(mesh(new RoundedBoxGeometry(1.7, 0.5, 1.6, 4, 0.22), skin));
      for (let i = 0; i < 4; i++) palm.add(mesh(new THREE.CapsuleGeometry(0.21, 0.8 - Math.abs(i - 1.4) * 0.14, 6, 12).rotateX(Math.PI / 2), skin, -0.63 + i * 0.42, -0.02, 1.15 - Math.abs(i - 1.4) * 0.08));
      palm.add(mesh(new THREE.CapsuleGeometry(0.23, 0.6, 6, 12).rotateZ(Math.PI / 2).rotateY(-s * 0.6), skin, -s * 1.05, -0.02, 0.25));
      palm.name = "palm";
      palm.visible = false;
      ball.name = "ball";
      this.root.add(up, low, fist, palm);
      const sh = new THREE.Vector3(s * 2.35, 4.4, 0.2);
      const rest = new THREE.Vector3(s * 3.9, 1.6, 2.4);
      this.arms.push({ sh, hand: rest.clone(), to: rest.clone(), up, low, fist, knife, palm });
    }
  }
  /** Другий ніж дістає лише на «Два ножі» */
  knives(two: boolean) {
    this.two = two;
  }
  private two = false;
  private leaned = 0;

  swing(kind: number, a: number, warn: number) {
    if (this.ko) return;
    const arm = this.two ? (this.turnArm = 1 - this.turnArm) : 1;
    this.act = { kind, a, left: warn, warn, hit: 0, arm };
  }
  /** Де в шефа над столом долоня; null — руки вільні */
  slap(at: THREE.Vector3 | null, down: boolean) {
    this.slapTo = at && { at, down };
  }
  /** Частка нервів: що менше, то більше ґуль */
  nerves(hp: number) {
    this.bump = [0.78, 0.5, 0.24].map((k) => (hp < k ? 1 : 0));
  }
  bonk(power: number) {
    this.hurt = Math.min(1.4, 0.6 + power * 0.5);
  }
  reset() {
    this.ko = this.glee = false;
    this.slapTo = null;
    this.bump = [0, 0, 0];
    this.down = this.hurt = 0;
    this.act = null;
  }

  step(dt: number, anger: number, aim: number, calm: boolean, real = dt) {
    this.t += dt;
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    this.down = this.ko ? Math.min(1, this.down + real / 1.5) : 0;
    // Нокаут: хитнувся назад, а тоді осів за стіл і поклав підборіддя на край
    const back = Math.sin(Math.min(1, this.down / 0.45) * Math.PI);
    const k = Math.max(0, (this.down - 0.35) / 0.65);
    const fall = k < 0.72 ? (k / 0.72) ** 2 : 1 - Math.sin(((k - 0.72) / 0.28) * Math.PI) * 0.07;
    const lean = this.slapTo ? (this.slapTo.down ? 0.3 : 0.08) : this.act ? (this.act.left > 0 ? -0.1 : 0.16) : anger * 0.07;
    this.leaned += (lean * (this.ko ? 0 : 1) - this.leaned) * (1 - Math.exp(-14 * dt));
    this.tilt.rotation.x = this.leaned - this.hurt * 0.3 * (1 - fall) - back * 0.3 + fall * 0.2;
    this.tilt.position.y = (calm || this.ko ? 0 : Math.sin(this.t * (this.glee ? 9 : 2 + anger * 5)) * (this.glee ? 0.25 : 0.06 + anger * 0.07)) - fall * 4.05;
    this.bumps.forEach((b, i) => b.scale.setScalar(Math.max(0.001, b.scale.x + (this.bump[i] * (1 + this.hurt * 0.3) - b.scale.x) * (1 - Math.exp(-9 * dt)))));
    this.head.rotation.set(-this.hurt * 0.4, Math.max(-0.35, Math.min(0.35, aim * 0.08)) * (1 - fall), Math.sin(this.t * 22) * (calm ? 0 : anger * 0.02 + this.hurt * 0.1));
    this.skin.color.set("#e9a878").lerp(new THREE.Color("#e0402c"), anger * 0.75);
    this.brows.forEach((b, i) => {
      const s = i ? 1 : -1;
      b.rotation.z = s * (0.18 + anger * 0.45) * (this.hurt > 0.3 ? -1 : 1);
      b.position.y = 0.84 - anger * 0.16 + this.hurt * 0.25;
    });
    this.eyes.forEach((e) => {
      e.visible = !this.ko;
      // Кліпає; коли влучили — мружиться
      e.scale.y = this.t % 3.7 < 0.12 ? 0.1 : this.hurt > 0.5 ? 0.35 : 1;
      const d = e.getObjectByName("dot")!;
      d.position.set(Math.max(-0.16, Math.min(0.16, aim * 0.05)), -0.08, 0.2);
    });
    this.crosses.visible = this.stars.visible = this.ko;
    this.stars.rotation.y = this.t * 3;
    this.stars.children.forEach((s, i) => (s.rotation.y = -this.t * 3 + Math.sin(this.t * 4 + i) * 0.5));
    this.jaw.scale.y = 1 + anger * 0.35 + this.hurt * 0.8;

    // Руки: замах, удар, спокій
    const act = this.act;
    this.arms.forEach((m, i) => {
      const s = i ? 1 : -1;
      const armed = i === 1 || this.two;
      const slap = !this.ko && i === 0 ? this.slapTo : null;
      // Порожня рука спирається на край столу, права тримає ніж напоготові
      if (armed) m.to.set(s * 3.9, 3 + Math.sin(this.t * 3 + i) * 0.2, 2.6);
      else m.to.set(s * 2.9, 2.08, 3.75);
      let rate = 7;
      let roll = s > 0 ? 0.5 : Math.PI - 0.5;
      if (this.ko) fall > 0.1 ? m.to.set(s * 2.9, 2.08, 3.8) : m.to.set(s * 4.6, 7.4, 1.4), (rate = 7);
      else if (this.glee) m.to.set(s * 3.4, 8.6 + Math.sin(this.t * 9 + i) * 0.7, 1.6), (roll = Math.PI / 2 - s * 0.3);
      else if (slap) m.to.copy(slap.at), (rate = slap.down ? 40 : 8);
      else if (act && act.arm === i) {
        const up = act.left > 0;
        rate = up ? 9 : 34;
        const [c, n] = [Math.cos(act.a), Math.sin(act.a)];
        if (act.kind === 0) {
          m.to.set(aim * 0.4 + s * 0.6, up ? 10.4 : 1.6, up ? 0.6 : 4.6);
          roll = up ? Math.PI / 2 : -0.2;
        } else {
          // Коса, низька, висока: рука йде вздовж лінії хвилі
          const y = act.kind === 1 ? 5 : act.kind === 2 ? 2.4 : 8.2;
          const k = (up ? 1 : -1) * s * 4.6;
          const d = Math.sign(c) || 1;
          m.to.set(k * c * d, y + k * n * d, up ? 1.4 : 4.4);
          roll = act.a + (s > 0 ? 0 : Math.PI);
        }
      }
      m.hand.lerp(m.to, 1 - Math.exp(-rate * dt));
      const sh = m.sh.clone();
      sh.applyAxisAngle(new THREE.Vector3(1, 0, 0), this.tilt.rotation.x).y += this.tilt.position.y;
      const el = sh.clone().lerp(m.hand, 0.5);
      el.x += s * 0.7;
      el.y -= 0.6;
      stretch(m.up, sh, el);
      stretch(m.low, el, m.hand);
      const open = !!slap || (this.ko && fall > 0.1) || (!armed && !this.glee);
      m.palm.visible = open;
      m.fist.visible = !open;
      m.palm.position.copy(m.hand);
      m.palm.rotation.set(slap && !slap.down ? -0.5 : 0, slap ? Math.atan2(m.hand.x - sh.x, m.hand.z - sh.z) : 0, 0);
      m.palm.scale.setScalar(slap ? 1.45 : 1);
      m.knife.visible = armed;
      m.fist.position.copy(m.hand);
      m.fist.rotation.z += Math.atan2(Math.sin(roll - m.fist.rotation.z), Math.cos(roll - m.fist.rotation.z)) * (1 - Math.exp(-rate * dt));
      m.fist.rotation.x = act && act.arm === i && act.left <= 0 ? -0.5 : 0;
    });
    if (act) {
      act.left -= dt;
      if (act.left <= 0 && (act.hit += dt) > 0.32) this.act = null;
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0);
function stretch(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const l = d.length() || 1;
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, d.divideScalar(l).negate());
  m.scale.set(1, l + 0.3, 1);
}
