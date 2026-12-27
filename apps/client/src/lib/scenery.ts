/** Дрібниці для мальованого тла ігор на весь екран (components/StageFit.tsx → Backdrop) */
export type C = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;

/** Сталий «випадок»: тло не стрибає, коли його перемальовують */
export function dice(seed: number) {
  let s = seed >>> 0;
  return (a = 0, b = 1) => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    s ^= s >>> 13;
    return a + ((s >>> 0) / 4294967296) * (b - a);
  };
}

export function dot(c: C, x: number, y: number, rx: number, fill: string, ry = rx) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}

/** Нерівна пляма: калюжа, острів, крона */
export function blob(c: C, x: number, y: number, r: number, rnd: () => number, k = 0.22, n = 9, flat = 1) {
  const p = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    const q = r * (1 - k + rnd() * k * 2);
    return [x + Math.cos(a) * q, y + Math.sin(a) * q * flat];
  });
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = p[i % n];
    const b = p[(i + 1) % n];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (!i) c.moveTo(m[0], m[1]);
    else c.quadraticCurveTo(a[0], a[1], m[0], m[1]);
  }
  c.closePath();
}

export function line(c: C, color: string, width: number, ...p: number[]) {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

/** Світло в центрі й темрява по краях; кольори — #rrggbbaa */
export function glow(c: C, x: number, y: number, r: number, inner: string, outer: string, flat = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, flat);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  // Світло гасне до середини, темрява росте звідти: без цього вони мішаються в сірий туман
  g.addColorStop(0, inner);
  g.addColorStop(0.5, `${inner.slice(0, 7)}00`);
  g.addColorStop(0.5, `${outer.slice(0, 7)}00`);
  g.addColorStop(1, outer);
  c.fillStyle = g;
  c.fillRect(-4000, -4000, 8000, 8000);
  c.restore();
}
