import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ROB_COLORS, ROB_KINDS } from "@vechirka/shared";
import { buildRobot, disposeRig } from "./models";

/**
 * Портрети машин для телефонів і карток: щоб не вантажити тривимірний рушій туди, де досить картинки.
 * Готові файли лежать у public/robots; перемальовує їх e2e/robot-portraits.cjs після змін у models.ts.
 */
export function portraits(size = 360) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(2);
  gl.setSize(size, size, false);
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 0.8;
  gl.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  const sun = new THREE.DirectionalLight("#fff0d8", 2.6);
  sun.position.set(-3, 7, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.001;
  const rim = new THREE.DirectionalLight("#6f9dff", 1.8);
  rim.position.set(3, 3, -6);
  scene.add(sun, rim, new THREE.HemisphereLight("#cfe0ff", "#ff7a3a", 0.7));
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
  const small = document.createElement("canvas");
  small.width = small.height = size;
  const g = small.getContext("2d")!;
  const out: Record<string, string> = {};
  for (const kind of ROB_KINDS)
    ROB_COLORS.forEach((color, i) => {
      const rig = buildRobot(kind, color);
      rig.root.rotation.y = -0.72;
      if (kind === "hammer") rig.arm!.rotation.z = 1.75;
      if (kind === "flip") rig.arm!.rotation.z = 0.42;
      scene.add(rig.root);
      // Кадруємо за справжніми межами: молот високий, клин низький
      const box = new THREE.Box3().setFromObject(rig.root);
      const c = box.getCenter(new THREE.Vector3());
      const dir = new THREE.Vector3(0.22, 0.5, 1).normalize();
      let d = 4;
      for (; d < 16; d += 0.1) {
        cam.position.copy(c).addScaledVector(dir, d);
        cam.lookAt(c);
        cam.updateMatrixWorld();
        let far = 0;
        for (let k = 0; k < 8; k++) {
          const v = new THREE.Vector3(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).project(cam);
          far = Math.max(far, Math.abs(v.x), Math.abs(v.y));
        }
        if (far < 1.06) break;
      }
      gl.render(scene, cam);
      // Обрізаємо порожнечу довкола: машина має заповнювати картку
      const big = document.createElement("canvas");
      big.width = big.height = size * 2;
      const q = big.getContext("2d", { willReadFrequently: true })!;
      q.drawImage(canvas, 0, 0);
      const px = q.getImageData(0, 0, size * 2, size * 2).data;
      const edge = { l: size * 2, t: size * 2, r: 0, b: 0 };
      for (let y = 0; y < size * 2; y += 2)
        for (let x = 0; x < size * 2; x += 2)
          if (px[(y * size * 2 + x) * 4 + 3] > 20) {
            edge.l = Math.min(edge.l, x);
            edge.r = Math.max(edge.r, x + 2);
            edge.t = Math.min(edge.t, y);
            edge.b = Math.max(edge.b, y + 2);
          }
      const w = edge.r - edge.l;
      const h = edge.b - edge.t;
      const fit = (size * 0.97) / Math.max(w, h);
      g.clearRect(0, 0, size, size);
      g.imageSmoothingQuality = "high";
      g.drawImage(big, edge.l, edge.t, w, h, (size - w * fit) / 2, (size - h * fit) / 2, w * fit, h * fit);
      out[`${kind}-${i}`] = small.toDataURL("image/webp", 0.86);
      scene.remove(rig.root);
      disposeRig(rig);
    });
  gl.dispose();
  return out;
}
