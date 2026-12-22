import { JK_COLORS, JUNK, type JkItem, type JkLevel, type JkPt } from "@vechirka/shared";

/** Малювання у світових координатах (метри, y угору) — спільне для ТВ і телефона */

export type Rect = [number, number, number, number];

/** Перетворення світу в канвас: s — пікселів на метр */
export function setView(g: CanvasRenderingContext2D, rect: Rect, s: number, dpr: number) {
  g.setTransform(s * dpr, 0, 0, -s * dpr, -rect[0] * s * dpr, rect[3] * s * dpr);
}

export function colorOf(order: string[], owner: string) {
  const i = order.indexOf(owner);
  return JK_COLORS[(i < 0 ? 0 : i) % JK_COLORS.length];
}

/** Текст / емодзі без дзеркалення */
function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color = "#fff") {
  g.save();
  g.translate(x, y);
  g.scale(1, -1);
  g.font = `900 ${size}px system-ui, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}

export function drawSky(g: CanvasRenderingContext2D, rect: Rect) {
  const grad = g.createLinearGradient(0, rect[3], 0, rect[1]);
  grad.addColorStop(0, "#2a1a5e");
  grad.addColorStop(0.6, "#4b2f86");
  grad.addColorStop(1, "#b0578f");
  g.fillStyle = grad;
  g.fillRect(rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]);
}

export function drawWater(g: CanvasRenderingContext2D, level: JkLevel, now: number) {
  if (level.water === null) return;
  g.fillStyle = "rgba(47,128,255,0.55)";
  g.beginPath();
  g.moveTo(0, 0);
  for (let x = 0; x <= JUNK.w; x += 0.5) g.lineTo(x, level.water + Math.sin(x * 1.3 + now / 500) * 0.12);
  g.lineTo(JUNK.w, 0);
  g.closePath();
  g.fill();
}

/** Земля, болти, старт / фініш або лінія висоти; dx — зсув землетрусу */
export function drawGround(g: CanvasRenderingContext2D, level: JkLevel, dx: number, now: number) {
  g.save();
  g.translate(dx, 0);
  for (const poly of level.ground) {
    g.fillStyle = "#6b4226";
    g.strokeStyle = "#2b160c";
    g.lineWidth = 0.12;
    g.beginPath();
    poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
    g.stroke();
    // Трава зверху
    const top = Math.max(...poly.map((p) => p[1]));
    const xs = poly.filter((p) => p[1] === top).map((p) => p[0]);
    if (xs.length >= 2 && (level.water === null || top > level.water + 0.3)) {
      g.fillStyle = "#52c41a";
      g.fillRect(Math.min(...xs), top - 0.3, Math.max(...xs) - Math.min(...xs), 0.3);
    }
  }
  for (const [x, y] of level.bolts) {
    g.fillStyle = "#d9d9d9";
    g.strokeStyle = "#262626";
    g.lineWidth = 0.06;
    g.beginPath();
    g.arc(x, y, 0.2, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(x - 0.11, y);
    g.lineTo(x + 0.11, y);
    g.stroke();
  }
  if (level.kind === "bridge") {
    const [sx, sy] = level.start!;
    sign(g, sx - 2.5, sy, "А", "#40a9ff");
    flag(g, level.goalX!, level.endY ?? level.start![1], now);
  }
  if (level.kind === "deliver") {
    const [b0, b1] = level.basket!;
    const floor = groundTop(level, (b0 + b1) / 2);
    // Мішень над лункою
    const y = floor + 2.4 + Math.sin(now / 300) * 0.15;
    label(g, "🎯", (b0 + b1) / 2, y, 1.1);
    g.fillStyle = "rgba(255,197,61,0.25)";
    g.fillRect(b0 + 0.05, floor, b1 - b0 - 0.1, level.basket![2] - floor);
  }
  if (level.kind === "shelter") {
    // Звідки летить каміння: скеля зверху й табличка
    const R = level.rocks!;
    g.fillStyle = "#4a2d1a";
    g.strokeStyle = "#2b160c";
    g.lineWidth = 0.1;
    g.beginPath();
    g.moveTo(R.x0 - 2.5, JUNK.h + 1);
    g.lineTo(R.x0 - 1.5, JUNK.h - 1.2);
    g.lineTo((R.x0 + R.x1) / 2, JUNK.h - 0.6);
    g.lineTo(R.x1 + 1.5, JUNK.h - 1.3);
    g.lineTo(R.x1 + 2.5, JUNK.h + 1);
    g.closePath();
    g.fill();
    g.stroke();
    const k = 0.5 + 0.5 * Math.sin(now / 200);
    g.save();
    g.setLineDash([0.3, 0.3]);
    g.strokeStyle = `rgba(255,120,80,${0.25 + 0.3 * k})`;
    g.lineWidth = 0.08;
    for (const x of [R.x0, R.x1]) {
      g.beginPath();
      g.moveTo(x, JUNK.h - 1.4);
      g.lineTo(x, level.view[3]);
      g.stroke();
    }
    g.restore();
  }
  g.restore();
  if (level.kind === "tower") {
    // Лінія висоти й стрілка над місцем падіння сейфа
    g.save();
    g.setLineDash([0.4, 0.3]);
    g.strokeStyle = "#ffc53d";
    g.lineWidth = 0.1;
    g.beginPath();
    g.moveTo(level.view[0] - 2, level.goalY!);
    g.lineTo(level.view[2] + 2, level.goalY!);
    g.stroke();
    g.restore();
    label(g, `${Math.round((level.goalY! - groundTop(level, level.dropX!)) * 10) / 10} м`, level.view[2] + 1.2, level.goalY! + 0.5, 0.7, "#ffc53d");
    const ax = level.dropX!;
    const ay = level.view[3] + 0.9 + Math.sin(now / 250) * 0.2;
    drawSafe(g, ax, ay + 0.3, 0);
    g.fillStyle = "#ffc53d";
    g.beginPath();
    g.moveTo(ax - 0.5, ay - 0.6);
    g.lineTo(ax + 0.5, ay - 0.6);
    g.lineTo(ax, ay - 1.3);
    g.closePath();
    g.fill();
  }
}

/** Верх землі під точкою x */
export function groundTop(level: JkLevel, x: number) {
  let top = 0;
  for (const poly of level.ground) {
    const xs = poly.map((p) => p[0]);
    if (x >= Math.min(...xs) && x <= Math.max(...xs)) top = Math.max(top, ...poly.map((p) => p[1]));
  }
  return top;
}

function sign(g: CanvasRenderingContext2D, x: number, y: number, text: string, color: string) {
  g.fillStyle = "#3a2516";
  g.fillRect(x - 0.08, y, 0.16, 1.8);
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x - 0.6, y + 1.4, 1.2, 0.9, 0.15);
  g.fill();
  label(g, text, x, y + 1.85, 0.7);
}

function flag(g: CanvasRenderingContext2D, x: number, y: number, now: number) {
  g.fillStyle = "#e6e6e6";
  g.fillRect(x - 0.06, y, 0.12, 3);
  const wave = Math.sin(now / 200) * 0.15;
  g.fillStyle = "#ff4d4f";
  g.beginPath();
  g.moveTo(x + 0.06, y + 3);
  g.lineTo(x + 1.6, y + 2.6 + wave);
  g.lineTo(x + 0.06, y + 2.1);
  g.closePath();
  g.fill();
  label(g, "Б", x + 0.6, y + 2.58, 0.5);
}

/** Пунктир зони будівництва (на ТВ під час будівництва) */
export function drawBuildZone(g: CanvasRenderingContext2D, rect: Rect) {
  g.save();
  g.setLineDash([0.3, 0.25]);
  g.strokeStyle = "rgba(255,255,255,0.35)";
  g.lineWidth = 0.08;
  g.strokeRect(rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]);
  g.restore();
}

// ---------- Деталі ----------

export function drawBeam(g: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, color: string, alpha = 1) {
  const t = JUNK.beamThick;
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "#c8874a";
  g.strokeStyle = "#5b3216";
  g.lineWidth = 0.06;
  g.beginPath();
  g.roundRect(-len / 2, -t / 2, len, t, 0.08);
  g.fill();
  g.stroke();
  // Кольорова смуга власника
  g.fillStyle = color;
  g.fillRect(-len / 2 + 0.25, -0.04, len - 0.5, 0.08);
  for (const ex of [-len / 2, len / 2]) {
    g.fillStyle = "#8c8c8c";
    g.beginPath();
    g.arc(ex, 0, 0.12, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

export function drawSpring(g: CanvasRenderingContext2D, a: JkPt, b: JkPt, color: string, alpha = 1) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = "#9ad0ff";
  g.lineWidth = 0.09;
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(a[0], a[1]);
  const coils = 12;
  for (let i = 1; i < coils; i++) {
    const k = i / coils;
    const w = (i % 2 ? 1 : -1) * 0.25;
    g.lineTo(a[0] + dx * k + nx * w, a[1] + dy * k + ny * w);
  }
  g.lineTo(b[0], b[1]);
  g.stroke();
  g.fillStyle = color;
  for (const p of [a, b]) {
    g.beginPath();
    g.arc(p[0], p[1], 0.14, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

export function drawCrate(g: CanvasRenderingContext2D, x: number, y: number, a: number, color: string, alpha = 1) {
  const h = JUNK.crate / 2;
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "#b5733b";
  g.strokeStyle = color;
  g.lineWidth = 0.1;
  g.fillRect(-h, -h, h * 2, h * 2);
  g.strokeRect(-h + 0.05, -h + 0.05, h * 2 - 0.1, h * 2 - 0.1);
  g.strokeStyle = "#5b3216";
  g.lineWidth = 0.07;
  g.beginPath();
  g.moveTo(-h + 0.12, -h + 0.12);
  g.lineTo(h - 0.12, h - 0.12);
  g.moveTo(h - 0.12, -h + 0.12);
  g.lineTo(-h + 0.12, h - 0.12);
  g.stroke();
  g.restore();
}

export function drawTyre(g: CanvasRenderingContext2D, x: number, y: number, a: number, color: string, alpha = 1) {
  const r = JUNK.tyreR;
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "#1f1f1f";
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#434343";
  g.lineWidth = 0.08;
  for (let i = 0; i < 10; i++) {
    const t = (i / 10) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(t) * r * 0.75, Math.sin(t) * r * 0.75);
    g.lineTo(Math.cos(t) * r * 0.97, Math.sin(t) * r * 0.97);
    g.stroke();
  }
  g.fillStyle = color;
  g.beginPath();
  g.arc(0, 0, r * 0.38, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#1f1f1f";
  g.beginPath();
  g.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawFan(g: CanvasRenderingContext2D, x: number, y: number, dir: number, color: string, now: number, on: boolean, alpha = 1) {
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  // Струмінь
  if (on) {
    g.save();
    g.rotate(dir);
    for (let i = 0; i < 7; i++) {
      const k = ((now / 600 + i / 7) % 1) * JUNK.fanRange;
      const w = (i - 3) * 0.16 * (0.4 + k * 0.45);
      g.strokeStyle = `rgba(190,230,255,${0.5 * (1 - k / JUNK.fanRange)})`;
      g.lineWidth = 0.07;
      g.beginPath();
      g.moveTo(k, w);
      g.lineTo(k + 0.6, w * 1.08);
      g.stroke();
    }
    g.restore();
  }
  // Корпус і лопаті
  g.fillStyle = "#434343";
  g.strokeStyle = color;
  g.lineWidth = 0.1;
  g.beginPath();
  g.arc(0, 0, 0.48, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.save();
  g.rotate(on ? now / 60 : 0.3);
  g.fillStyle = "#d9d9d9";
  for (let i = 0; i < 3; i++) {
    g.rotate((Math.PI * 2) / 3);
    g.beginPath();
    g.ellipse(0.2, 0, 0.2, 0.08, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  // Стрілка напрямку
  g.rotate(dir);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0.62, -0.22);
  g.lineTo(1, 0);
  g.lineTo(0.62, 0.22);
  g.closePath();
  g.fill();
  g.restore();
}

/** Предмет у позиції з будівництва */
/** Кулька з гелієм над вузлом (x, y), до якого прив'язана */
export function drawBalloon(g: CanvasRenderingContext2D, x: number, y: number, color: string, now: number, alpha = 1) {
  const sway = Math.sin(now / 700 + x) * 0.12;
  const cy = y + 1.75;
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = "#0d0720";
  g.lineWidth = 0.06;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x - sway, y + 0.6, x + sway, cy - 0.7);
  g.stroke();
  g.fillStyle = color;
  g.lineWidth = 0.08;
  g.beginPath();
  g.ellipse(x + sway, cy, 0.55, 0.68, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(x + sway - 0.12, cy - 0.8);
  g.lineTo(x + sway + 0.12, cy - 0.8);
  g.lineTo(x + sway, cy - 0.66);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.45)";
  g.beginPath();
  g.ellipse(x + sway - 0.2, cy + 0.25, 0.1, 0.2, -0.4, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawItemStatic(g: CanvasRenderingContext2D, it: Pick<JkItem, "kind" | "a" | "b" | "angle">, color: string, now: number, alpha = 1) {
  switch (it.kind) {
    case "beam": {
      const [ax, ay] = it.a;
      const [bx, by] = it.b!;
      drawBeam(g, (ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay), color, alpha);
      return;
    }
    case "spring":
      drawSpring(g, it.a, it.b!, color, alpha);
      return;
    case "crate":
      drawCrate(g, it.a[0], it.a[1], it.angle ?? 0, color, alpha);
      return;
    case "tyre":
      drawTyre(g, it.a[0], it.a[1], 0, color, alpha);
      return;
    case "fan":
      drawFan(g, it.a[0], it.a[1], it.angle ?? 0, color, now, false, alpha);
      return;
    case "balloon":
      drawBalloon(g, it.a[0], it.a[1], color, now, alpha);
  }
}

/** Предмет за кадром фізики (o — значення ×100) */
export function drawItemLive(g: CanvasRenderingContext2D, it: JkItem, o: number[], color: string, now: number) {
  if (!o || !o.length) return;
  const v = o.map((n) => n / 100);
  switch (it.kind) {
    case "beam": {
      const len = Math.hypot(it.b![0] - it.a[0], it.b![1] - it.a[1]);
      drawBeam(g, v[0], v[1], v[2], len, color);
      return;
    }
    case "spring":
      drawSpring(g, [v[0], v[1]], [v[2], v[3]], color);
      return;
    case "crate":
      drawCrate(g, v[0], v[1], v[2], color);
      return;
    case "tyre":
      drawTyre(g, v[0], v[1], v[2], color);
      return;
    case "fan":
      drawFan(g, v[0], v[1], v[2], color, now, true);
      return;
    case "balloon":
      drawBalloon(g, v[0], v[1], color, now);
  }
}

// ---------- Вантаж ----------

export function drawCart(g: CanvasRenderingContext2D, body: number[], wheels: number[][]) {
  for (const w of wheels) drawTyre(g, w[0], w[1], w[2], "#ffc53d");
  g.save();
  g.translate(body[0], body[1]);
  g.rotate(body[2]);
  g.fillStyle = "#ff9c3a";
  g.strokeStyle = "#0d0720";
  g.lineWidth = 0.08;
  g.beginPath();
  g.roundRect(-1.2, -0.3, 2.4, 0.6, 0.12);
  g.fill();
  g.stroke();
  // Вантаж на візку
  g.fillStyle = "#8c8c8c";
  g.fillRect(-0.8, 0.3, 0.7, 0.55);
  g.fillStyle = "#ad6800";
  g.fillRect(0.05, 0.3, 0.75, 0.75);
  g.restore();
}

export function drawSafe(g: CanvasRenderingContext2D, x: number, y: number, a: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "#595959";
  g.strokeStyle = "#0d0720";
  g.lineWidth = 0.08;
  g.beginPath();
  g.roundRect(-0.6, -0.6, 1.2, 1.2, 0.12);
  g.fill();
  g.stroke();
  g.strokeStyle = "#ffc53d";
  g.lineWidth = 0.07;
  g.beginPath();
  g.arc(0, 0, 0.28, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0.2, 0.12);
  g.stroke();
  g.restore();
}

/** Кошик з яйцями */
export function drawBasket(g: CanvasRenderingContext2D, x: number, y: number, a: number, broken = false) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  // Яйця (або яєчня)
  if (broken) {
    g.fillStyle = "#fffbe6";
    g.beginPath();
    g.ellipse(0, 0.38, 0.75, 0.16, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffc53d";
    for (const ex of [-0.3, 0.25]) {
      g.beginPath();
      g.arc(ex, 0.42, 0.11, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    g.fillStyle = "#fff7e0";
    g.strokeStyle = "#0d0720";
    g.lineWidth = 0.04;
    for (const ex of [-0.38, 0, 0.38]) {
      g.beginPath();
      g.ellipse(ex, 0.38 + (ex === 0 ? 0.08 : 0), 0.17, 0.23, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  }
  g.fillStyle = "#d48806";
  g.strokeStyle = "#0d0720";
  g.lineWidth = 0.07;
  g.beginPath();
  g.moveTo(-0.7, 0.35);
  g.lineTo(0.7, 0.35);
  g.lineTo(0.55, -0.35);
  g.lineTo(-0.55, -0.35);
  g.closePath();
  g.fill();
  g.stroke();
  g.strokeStyle = "#874d00";
  g.lineWidth = 0.05;
  for (const yy of [-0.12, 0.12]) {
    g.beginPath();
    g.moveTo(-0.65, yy);
    g.lineTo(0.65, yy);
    g.stroke();
  }
  g.restore();
}

export function drawRock(g: CanvasRenderingContext2D, x: number, y: number, a: number, r: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "#8c8c8c";
  g.strokeStyle = "#262626";
  g.lineWidth = 0.07;
  g.beginPath();
  for (let i = 0; i < 7; i++) {
    const t = (i / 7) * Math.PI * 2;
    const k = r * (0.88 + ((i * 37) % 10) / 60);
    i ? g.lineTo(Math.cos(t) * k, Math.sin(t) * k) : g.moveTo(Math.cos(t) * k, Math.sin(t) * k);
  }
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = "#bfbfbf";
  g.beginPath();
  g.arc(-r * 0.3, r * 0.25, r * 0.18, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawBall(g: CanvasRenderingContext2D, x: number, y: number, a: number) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "#ff7a45";
  g.strokeStyle = "#0d0720";
  g.lineWidth = 0.07;
  g.beginPath();
  g.arc(0, 0, 0.5, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.lineWidth = 0.05;
  g.beginPath();
  g.moveTo(-0.5, 0);
  g.lineTo(0.5, 0);
  g.moveTo(0, -0.5);
  g.lineTo(0, 0.5);
  g.stroke();
  g.beginPath();
  g.arc(-0.75, 0, 0.45, -0.9, 0.9);
  g.stroke();
  g.beginPath();
  g.arc(0.75, 0, 0.45, Math.PI - 0.9, Math.PI + 0.9);
  g.stroke();
  g.restore();
}

/** Вантаж у симуляції: c — кадр [x, y, a] у метрах */
export function drawCargoLive(g: CanvasRenderingContext2D, level: JkLevel, c: number[][], broken: boolean) {
  if (level.kind === "bridge") {
    if (c.length >= 3) drawCart(g, c[0], c.slice(1));
  } else if (level.kind === "tower") {
    if (c[0]) drawSafe(g, c[0][0], c[0][1], c[0][2]);
  } else if (level.kind === "deliver") {
    if (c[0]) drawBall(g, c[0][0], c[0][1], c[0][2]);
  } else {
    if (c[0]) drawBasket(g, c[0][0], c[0][1], c[0][2], broken);
    for (const r of c.slice(1)) if (r.length >= 3) drawRock(g, r[0], r[1], r[2], level.rocks!.r);
  }
}

/** Вантаж до запуску: візок на старті, м'яч, кошик */
export function drawCargoIdle(g: CanvasRenderingContext2D, level: JkLevel) {
  if (level.kind === "deliver") {
    drawBall(g, level.start![0], level.start![1], 0);
    return;
  }
  if (level.kind === "shelter") {
    drawBasket(g, level.target![0], level.target![1] + 0.36, 0);
    return;
  }
  if (level.kind !== "bridge") return;
  const [x, y] = level.start!;
  drawCart(g, [x, y + 1.05, 0], [
    [x - 0.8, y + 0.5, 0],
    [x + 0.8, y + 0.5, 0],
  ]);
}

/** Вітер: смуги, що летять у бік вітру, і табличка з напрямком */
export function drawWind(g: CanvasRenderingContext2D, level: JkLevel, a: number, now: number) {
  const W = level.wind ?? 0;
  if (!W) return;
  const dir = Math.sign(W);
  const k = Math.min(1, Math.abs(a) / Math.abs(W));
  const t = now / 1000;
  g.save();
  g.lineCap = "round";
  g.strokeStyle = "#e6f7ff";
  g.lineWidth = 0.08;
  for (let i = 0; i < 22; i++) {
    const y = 2.5 + ((i * 7.31) % 17);
    const speed = 6 + (i % 5) * 2;
    const len = 1.2 + (i % 3) * 0.7;
    const span = JUNK.w + 8;
    let x = ((i * 13.7 + t * speed * (0.4 + k)) % span) - 4;
    if (dir < 0) x = JUNK.w - x;
    g.globalAlpha = 0.12 + 0.4 * k;
    g.beginPath();
    g.moveTo(x, y + Math.sin(t * 2 + i) * 0.15);
    g.lineTo(x - dir * len, y + Math.sin(t * 2 + i + 0.5) * 0.15);
    g.stroke();
  }
  g.restore();
  const x = dir > 0 ? level.view[0] + 1.6 : level.view[2] - 1.6;
  label(g, dir > 0 ? "💨 вітер →" : "← вітер 💨", x, Math.min(level.view[3] + 0.9, JUNK.h - 0.8), 0.8, "#e6f7ff");
}
