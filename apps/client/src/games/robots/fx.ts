import * as THREE from "three";

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Іскри й уламки: одна сітка на все, іскри витягнуті вздовж польоту */
export class Bits {
  readonly mesh: THREE.InstancedMesh;
  private p: { x: number; y: number; z: number; vx: number; vy: number; vz: number; left: number; life: number; size: number; spin: number; rot: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private at = new THREE.Vector3();
  private x = new THREE.Vector3(1, 0, 0);
  private e = new THREE.Euler();
  private next = 0;

  constructor(
    private max: number,
    private kind: "spark" | "chunk",
    private inside: (x: number, z: number) => boolean,
  ) {
    const mat = kind === "spark" ? new THREE.MeshBasicMaterial({ color: "#fff", toneMapped: false }) : new THREE.MeshStandardMaterial({ color: "#fff", metalness: 0.5, roughness: 0.5 });
    this.mesh = new THREE.InstancedMesh(kind === "spark" ? new THREE.BoxGeometry(1, 0.035, 0.035) : new THREE.BoxGeometry(1, 0.35, 0.7), mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = kind === "chunk";
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) {
      this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, left: 0, life: 1, size: 0, spin: 0, rot: 0 });
      this.mesh.setMatrixAt(i, none);
      this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    }
  }

  emit(at: { x: number; y: number; z: number }, n: number, o: { v: number; up: number; dir?: number; cone?: number; life: number; size: number; color: THREE.Color | THREE.Color[] }) {
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % this.max;
      const a = o.dir === undefined ? rnd(0, Math.PI * 2) : o.dir + rnd(-1, 1) * (o.cone ?? 0.5);
      const v = o.v * rnd(0.25, 1);
      Object.assign(this.p[i], { x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: o.up * rnd(0.2, 1), life: o.life * rnd(0.5, 1), size: o.size * rnd(0.5, 1.2), spin: rnd(-12, 12), rot: rnd(0, 6) });
      this.p[i].left = this.p[i].life;
      this.mesh.setColorAt(i, Array.isArray(o.color) ? o.color[k % o.color.length] : o.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  step(dt: number) {
    const spark = this.kind === "spark";
    for (let i = 0; i < this.max; i++) {
      const p = this.p[i];
      if (p.left <= -1) continue;
      p.left -= dt;
      if (p.left <= 0) {
        this.m.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(i, this.m);
        p.left = -2;
        continue;
      }
      p.vy -= (spark ? 13 : 17) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.04 && p.vy < 0 && p.y > -0.7 && this.inside(p.x, p.z)) {
        p.y = 0.04;
        p.vy *= spark ? -0.45 : -0.38;
        p.vx *= 0.68;
        p.vz *= 0.68;
        p.spin *= 0.5;
      }
      const k = p.left / p.life;
      this.at.set(p.x, p.y, p.z);
      if (spark) {
        this.v.set(p.vx, p.vy, p.vz);
        const sp = this.v.length();
        this.q.setFromUnitVectors(this.x, this.v.divideScalar(sp || 1));
        this.s.set(p.size * (0.15 + sp * 0.05), k, k);
      } else {
        p.rot += p.spin * dt;
        this.q.setFromEuler(this.e.set(p.rot, p.rot * 0.7, p.rot * 1.3));
        const s = p.size * Math.min(1, k * 4);
        this.s.set(s, s, s);
      }
      this.mesh.setMatrixAt(i, this.m.compose(this.at, this.q, this.s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Полум'я й дим: м'які кулі, що ростуть і гаснуть. Вогонь додається до світла, дим його затуляє */
export class Puffs {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private look: Float32Array;
  private tint: Float32Array;
  private v: Float32Array;
  private life: Float32Array;
  private next = 0;
  readonly mat: THREE.ShaderMaterial;

  constructor(
    private max: number,
    private fire: boolean,
  ) {
    this.pos = new Float32Array(max * 3);
    // look: розмір, скільки прожито 0…1, випадкове
    this.look = new Float32Array(max * 3);
    this.tint = new Float32Array(max * 3).fill(1);
    this.v = new Float32Array(max * 5);
    this.life = new Float32Array(max * 2);
    for (let i = 0; i < max; i++) this.look[i * 3 + 1] = 1;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("look", new THREE.BufferAttribute(this.look, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("tint", new THREE.BufferAttribute(this.tint, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { scale: { value: 600 } },
      vertexShader: `
        attribute vec3 look; attribute vec3 tint; varying vec3 vLook; varying vec3 vTint; uniform float scale;
        void main() {
          vLook = look; vTint = tint;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
          gl_PointSize = look.y >= 1.0 ? 0.0 : look.x * scale / -p.z;
        }`,
      fragmentShader: `
        varying vec3 vLook; varying vec3 vTint;
        float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 c = gl_PointCoord * 2.0 - 1.0;
          float a = vLook.z * 6.28;
          c = mat2(cos(a), -sin(a), sin(a), cos(a)) * c;
          float r = length(c) + (n(c * 2.2 + vLook.z * 40.0 + vLook.y * 1.5) - 0.5) * 0.75;
          float t = vLook.y;
          float d = smoothstep(1.0, 0.15, r);
          ${
            fire
              ? `vec3 k = mix(vec3(1.5, 0.95, 0.35), vec3(1.25, 0.33, 0.03), smoothstep(0.0, 0.35, t));
                 k = mix(k, vec3(0.4, 0.03, 0.005), smoothstep(0.35, 0.95, t));
                 gl_FragColor = vec4(k * vTint * d * (1.0 - t) * 0.5, 1.0);`
              : `float o = d * smoothstep(0.0, 0.12, t) * (1.0 - t) * 0.5;
                 gl_FragColor = vec4(vTint * (0.7 + 0.5 * n(c * 3.0 + vLook.z * 9.0)), o);
                 #include <colorspace_fragment>`
          }
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = fire ? 6 : 5;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, grow: number, life: number, tint?: THREE.Color) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.pos.set([x, y, z], i * 3);
    this.look.set([size, 0, Math.random()], i * 3);
    this.tint.set(tint ? [tint.r, tint.g, tint.b] : [1, 1, 1], i * 3);
    this.v.set([vx, vy, vz, grow, 0], i * 5);
    this.life.set([life, life], i * 2);
  }

  step(dt: number) {
    const drag = Math.exp(-(this.fire ? 2.1 : 1.3) * dt);
    for (let i = 0; i < this.max; i++) {
      if (this.look[i * 3 + 1] >= 1) continue;
      const l = (this.life[i * 2] -= dt);
      if (l <= 0) {
        this.look[i * 3 + 1] = 1;
        continue;
      }
      this.look[i * 3 + 1] = 1 - l / this.life[i * 2 + 1];
      this.look[i * 3] += this.v[i * 5 + 3] * dt;
      for (let k = 0; k < 3; k++) {
        this.pos[i * 3 + k] += this.v[i * 5 + k] * dt;
        this.v[i * 5 + k] *= drag;
      }
      this.v[i * 5 + 1] += (this.fire ? 3.4 : 1.1) * dt;
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.look.needsUpdate = a.tint.needsUpdate = true;
  }
}

/** Ударні хвилі по підлозі */
export class Rings {
  readonly group = new THREE.Group();
  private list: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; left: number; life: number; r: number }[] = [];
  private next = 0;
  constructor(n = 8) {
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.list.push({ mesh, mat, left: 0, life: 1, r: 1 });
    }
  }
  emit(x: number, z: number, r: number, color: THREE.ColorRepresentation, life = 0.45, y = 0.06) {
    const q = this.list[this.next];
    this.next = (this.next + 1) % this.list.length;
    q.mesh.position.set(x, y, z);
    q.mat.color.set(color);
    q.left = q.life = life;
    q.r = r;
    q.mesh.visible = true;
  }
  step(dt: number) {
    for (const q of this.list) {
      if (q.left <= 0) continue;
      q.left -= dt;
      const k = 1 - Math.max(0, q.left) / q.life;
      const s = q.r * (0.2 + 0.8 * (1 - (1 - k) ** 3));
      q.mesh.scale.set(s, s, s);
      q.mat.opacity = (1 - k) * 0.42;
      if (q.left <= 0) q.mesh.visible = false;
    }
  }
}
