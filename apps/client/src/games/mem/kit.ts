/**
 * Набір для шаблонів «Мемарні»: люди, звірі, обличчя, тло. Туш і пласкі фарби, полотно 800×600.
 * Фігура стоїть у точці (0, 0), y вниз; людина на весь зріст — близько 320.
 */
import { el as oval, path as draw } from "../claw/paint";
import { INK, tone, type G } from "../ice/paint";

export { INK, tone, type G };
type Pt = [number, number];
export type Eyes = "dot" | "wide" | "half" | "shut" | "happy" | "angry" | "tears" | "x";
export type Mouth = "flat" | "smile" | "grin" | "o" | "sad" | "wave" | "teeth" | "none";
export interface Face {
  e?: Eyes;
  m?: Mouth;
  /** Брови: 1 — сердиті, −1 — жалібні, 0 — рівні, немає — без брів */
  b?: number;
  look?: Pt;
  sweat?: boolean;
  blush?: boolean;
}
export interface Man {
  x: number;
  y: number;
  s?: number;
  flip?: boolean;
  rot?: number;
  skin?: string;
  hair?: string;
  hs?: "short" | "long" | "bald" | "bun" | "curly" | "none" | "bowl";
  shirt?: string;
  pants?: string;
  legs?: boolean;
  /** Без ніг: як низько сягає одяг */
  len?: number;
  face?: Face;
  L?: Pt;
  R?: Pt;
  /** Нахил голови */
  tilt?: number;
  /** Що домалювати на голові в її координатах (центр обличчя — 0, 0) */
  hat?: () => void;
  beard?: string;
}
export const SKIN = "#f2c39b";
export const SKIN2 = "#d99a6c";

export function kit(g: G) {
  g.lineJoin = g.lineCap = "round";
  const p = (d: string, fill: string | null, lw = 5, stroke = INK) => draw(g, d, fill, lw, stroke);
  const el = (x: number, y: number, rx: number, ry: number, fill: string | null, lw = 5, a = 0) => oval(g, x, y, rx, ry, fill, lw, a);
  const box = (x: number, y: number, w: number, h: number, fill: string, lw = 5, r = 0) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
    if (lw) {
      g.strokeStyle = INK;
      g.lineWidth = lw;
      g.stroke();
    }
  };
  const at = (x: number, y: number, fn: () => void, s = 1, flip = false, rot = 0) => {
    g.save();
    g.translate(x, y);
    if (rot) g.rotate(rot);
    g.scale(flip ? -s : s, s);
    fn();
    g.restore();
  };
  /** Кінцівка: товста лінія в контурі */
  const limb = (d: string, color: string, w: number, ink = 5) => {
    p(d, null, w + ink * 2, INK);
    p(d, null, w, color);
  };
  const shadow = (x: number, y: number, rx: number) => {
    g.fillStyle = "rgba(20,30,40,.22)";
    g.beginPath();
    g.ellipse(x, y, rx, rx * 0.16, 0, 0, Math.PI * 2);
    g.fill();
  };
  const fade = (a: number, fn: () => void) => {
    g.save();
    g.globalAlpha *= a;
    fn();
    g.restore();
  };

  /** Обличчя радіусом r довкола (x, y); lid — колір повік */
  const face = (x: number, y: number, r: number, f: Face = {}, lid = SKIN) => {
    const [lx, ly] = f.look ?? [0, 0];
    const e = f.e ?? "dot";
    for (const s of [-1, 1]) {
      const ex = x + s * r * 0.4;
      const ey = y - r * 0.08;
      const q = r * 0.26;
      if (e === "dot") {
        el(ex + lx * q * 0.6, ey + ly * q * 0.6, r * 0.12, r * 0.15, INK, 0);
      } else if (e === "shut" || e === "happy") {
        const k = e === "happy" ? -1 : 1;
        p(`M${ex - q} ${ey}Q${ex} ${ey + k * q * 1.1} ${ex + q} ${ey}`, null, r * 0.1);
      } else if (e === "x") {
        p(`M${ex - q} ${ey - q}L${ex + q} ${ey + q}M${ex + q} ${ey - q}L${ex - q} ${ey + q}`, null, r * 0.1);
      } else {
        const big = e === "wide" || e === "tears" ? 1.15 : 1;
        el(ex, ey, q * big, q * 1.12 * big, "#fff", r * 0.075);
        el(ex + lx * q * 0.5, ey + ly * q * 0.5, r * (e === "wide" ? 0.075 : 0.11), r * (e === "wide" ? 0.085 : 0.12), INK, 0);
        if (e === "half") {
          g.save();
          g.beginPath();
          g.rect(ex - q * 1.5, ey - q * 1.6, q * 3, q * 1.55);
          g.clip();
          el(ex, ey, q, q * 1.12, lid, r * 0.075);
          g.restore();
          p(`M${ex - q} ${ey - q * 0.05}H${ex + q}`, null, r * 0.085);
        }
        if (e === "angry") p(`M${ex - q * 1.25} ${ey - q * (s < 0 ? 1.5 : 0.5)}L${ex + q * 1.25} ${ey - q * (s < 0 ? 0.5 : 1.5)}`, null, r * 0.15);
        if (e === "tears") p(`M${ex + s * q * 0.5} ${ey + q}q${s * r * 0.24} ${r * 0.36} ${s * r * 0.08} ${r * 0.52}q${-s * r * 0.24} ${-r * 0.1} ${-s * r * 0.08} ${-r * 0.52}Z`, "#8fd0f2", r * 0.05);
      }
      if (f.b !== undefined && e !== "angry") p(`M${ex - q * 1.1} ${ey - q * (1.75 + s * f.b * 0.45 * -1)}L${ex + q * 1.1} ${ey - q * (1.75 + s * f.b * 0.45)}`, null, r * 0.11);
      if (f.blush) fade(0.45, () => el(x + s * r * 0.66, y + r * 0.24, r * 0.17, r * 0.11, "#e8604c", 0));
    }
    const my = y + r * 0.5;
    const w = r * 0.32;
    const lw = r * 0.09;
    switch (f.m ?? "flat") {
      case "flat":
        p(`M${x - w} ${my}H${x + w}`, null, lw);
        break;
      case "smile":
        p(`M${x - w * 1.2} ${my - w * 0.3}Q${x} ${my + w} ${x + w * 1.2} ${my - w * 0.3}`, null, lw);
        break;
      case "grin":
        p(`M${x - w * 1.4} ${my - w * 0.5}H${x + w * 1.4}Q${x + w * 1.1} ${my + w * 1.3} ${x} ${my + w * 1.3}Q${x - w * 1.1} ${my + w * 1.3} ${x - w * 1.4} ${my - w * 0.5}Z`, "#7d2433", lw);
        p(`M${x - w * 1.1} ${my - w * 0.4}H${x + w * 1.1}V${my}H${x - w * 1.1}Z`, "#fff", 0);
        break;
      case "o":
        el(x, my + w * 0.15, w * 0.6, w * 0.85, "#7d2433", lw);
        break;
      case "sad":
        p(`M${x - w * 1.1} ${my + w * 0.5}Q${x} ${my - w * 0.8} ${x + w * 1.1} ${my + w * 0.5}`, null, lw);
        break;
      case "wave":
        p(`M${x - w * 1.3} ${my}q${w * 0.43} ${-w * 0.6} ${w * 0.87} 0t${w * 0.87} 0t${w * 0.87} 0`, null, lw);
        break;
      case "teeth":
        p(`M${x - w * 1.4} ${my - w * 0.45}H${x + w * 1.4}V${my + w * 0.55}H${x - w * 1.4}Z`, "#fff", lw);
        p(`M${x - w * 0.7} ${my - w * 0.45}V${my + w * 0.55}M${x} ${my - w * 0.45}V${my + w * 0.55}M${x + w * 0.7} ${my - w * 0.45}V${my + w * 0.55}M${x - w * 1.4} ${my + w * 0.05}H${x + w * 1.4}`, null, lw * 0.6);
        break;
    }
    if (f.sweat) p(`M${x + r * 0.95} ${y - r * 0.75}q${r * 0.26} ${r * 0.4} 0 ${r * 0.46}q${-r * 0.26} ${-r * 0.06} 0 ${-r * 0.46}Z`, "#8fd0f2", r * 0.06);
  };

  const man = (m: Man) => {
    const skin = m.skin ?? SKIN;
    const shirt = m.shirt ?? "#4f8fa8";
    const pants = m.pants ?? "#3f4d6b";
    const hair = m.hair ?? "#5a3a26";
    at(
      m.x,
      m.y,
      () => {
        if (m.legs !== false) {
          for (const s of [-1, 1]) {
            limb(`M${s * 22}-100L${s * 25}-16`, pants, 30);
            p(`M${s * 25 - 17}-14H${s * 25 + 17}C${s * 25 + 26}-14 ${s * 25 + 26} 0 ${s * 25 + 14} 0H${s * 25 - 14}C${s * 25 - 26} 0 ${s * 25 - 26}-14 ${s * 25 - 17}-14Z`, "#2c2a33", 4);
          }
        }
        if (m.hs === "long") p("M-56-270C-70-200-62-168-50-158H50C62-168 70-200 56-270Z", hair);
        p(m.legs === false ? `M-52-186C-40-208 40-208 52-186L56 ${m.len ?? 90}H-56Z` : "M-52-186C-40-208 40-208 52-186L48-92C30-84-30-84-48-92Z", shirt);
        p("M-14-214H14V-196C8-186-8-186-14-196Z", skin, 4);
        const arm = (s: number, [hx, hy]: Pt) => {
          const [sx, sy] = [s * 42, -178];
          const mx = (sx + hx) / 2 + s * 16;
          const my = (sy + hy) / 2 + 20;
          limb(`M${sx} ${sy}Q${mx} ${my} ${hx} ${hy}`, shirt, 22);
          el(hx, hy, 14, 14, skin, 4);
        };
        arm(-1, m.L ?? [-58, -96]);
        arm(1, m.R ?? [58, -96]);
        at(0, -262, () => {
          for (const s of [-1, 1]) el(s * 51, 6, 10, 13, skin, 4);
          el(0, 0, 51, 55, skin);
          if (m.beard) p("M-49 8C-50 56-22 78 0 78C22 78 50 56 49 8C36 24 20 16 0 16C-20 16-36 24-49 8Z", m.beard);
          face(0, 2, 50, m.face, skin);
          const hs = m.hs ?? "short";
          if (hs === "short") p("M-53-8C-62-66-18-74 4-70C44-70 60-44 53-8C46-28 34-38 20-40C-6-30-38-36-53-8Z", hair);
          else if (hs === "long") p("M-54 6C-66-74 66-74 54 6C50-22 28-38 0-40C-28-38-50-22-54 6Z", hair);
          else if (hs === "bowl") p("M-55 2C-64-74 64-74 55 2C52-14 48-18 44-20H-44C-48-18-52-14-55 2Z", hair);
          else if (hs === "bun") {
            el(0, -72, 23, 21, hair);
            p("M-54 0C-62-70 62-70 54 0C48-26 26-40 0-42C-26-40-48-26-54 0Z", hair);
          } else if (hs === "curly") {
            for (const [a, b] of [[-46, -24], [-34, -48], [-10, -60], [16, -58], [38, -44], [48, -20]]) el(a, b, 20, 18, hair, 4);
            p("M-44-28C-30-50 30-50 44-28L30-34H-30Z", hair, 0);
          } else if (hs === "bald") for (const s of [-1, 1]) p(`M${s * 50}-14C${s * 62}-2 ${s * 60} 12 ${s * 48} 14`, hair, 4);
          m.hat?.();
        }, 1, false, m.tilt ?? 0);
      },
      m.s ?? 1,
      m.flip,
      m.rot,
    );
  };

  /** Котяча голова довкола (0, 0), радіус ~60 */
  const catHead = (color: string, f: Face = {}, stripes = tone(color, -0.25)) => {
    for (const s of [-1, 1]) {
      p(`M${s * 56}-14L${s * 58}-82L${s * 16}-52Z`, color);
      p(`M${s * 48}-34L${s * 50}-64L${s * 30}-50Z`, "#f0a0a0", 0);
    }
    el(0, 0, 66, 56, color);
    p("M-14-54L-8-32M0-56V-34M14-54L8-32", null, 7, stripes);
    face(0, -4, 52, { m: "none", ...f, ...(f.m ? { m: "none" as const } : {}) }, color);
    p("M-9 12H9L0 21Z", "#e0707a", 3.5);
    const m = f.m ?? "smile";
    if (m === "o") el(0, 36, 9, 11, "#7d2433", 4);
    else if (m === "sad") p("M-18 38Q-9 24 0 32Q9 24 18 38", null, 4.5);
    else if (m === "grin") p("M-22 25Q0 30 22 25Q16 50 0 50Q-16 50-22 25Z", "#7d2433", 4);
    else p("M0 21V26M-18 26Q-9 38 0 26Q9 38 18 26", null, 4.5);
    p("M-34 18L-84 8M-34 26L-84 30M34 18L84 8M34 26L84 30", null, 3);
  };
  const catSit = (color: string, f: Face = {}) => {
    limb("M50-24C110-20 118-70 92-96", color, 18);
    p("M-52 0C-70-70-46-136 0-138C46-136 70-70 52 0Z", color);
    p("M-24 0C-30-50-20-96 0-98C20-96 30-50 24 0Z", tone(color, 0.55), 0);
    for (const s of [-1, 1]) el(s * 26, -4, 22, 12, color, 4);
    at(0, -166, () => catHead(color, f));
  };

  const dogHead = (color: string, f: Face = {}, tongue = false) => {
    el(0, 0, 60, 58, color);
    p("M-52-36C-92-44-104 6-86 40C-70 46-58 14-46-14Z", tone(color, -0.35));
    p("M52-36C92-44 104 6 86 40C70 46 58 14 46-14Z", tone(color, -0.35));
    el(0, 24, 40, 30, tone(color, 0.5), 4);
    face(0, -10, 50, { ...f, m: "none" }, color);
    el(0, 8, 14, 10, INK, 0);
    if (tongue) {
      p("M-24 24Q0 44 24 24Q18 48 0 48Q-18 48-24 24Z", "#7d2433", 4);
      p("M-8 38C-10 66 14 66 12 38Z", "#ee8a94", 4);
    } else p("M0 18V28M-20 28Q-10 40 0 28Q10 40 20 28", null, 4.5);
  };

  /** Гусак: стоїть у (0, 0), дзьобом праворуч */
  const goose = (f: { eye?: "dot" | "angry" | "half"; open?: boolean; tie?: string } = {}) => {
    limb("M-18-20V-4M22-20V-4", "#f0903a", 9, 4);
    p("M-34 2H2M8 2H44", null, 12, INK);
    p("M-32 1H0M10 1H42", null, 5, "#f0903a");
    p("M-92-92C-70-116-40-118-10-114C10-120 14-150 14-196C14-236 64-246 74-208C80-184 62-172 56-150C58-120 82-96 74-56C66-14-40-8-68-48C-80-64-96-74-92-92Z", "#fbf6ea");
    p("M-58-82C-30-96 18-90 34-64C10-42-34-44-58-82Z", "#e6dcc6", 4);
    p(f.open ? "M70-222L118-232L78-204L112-192L70-194Z" : "M70-222C96-222 116-208 122-202C104-196 84-194 68-196Z", "#f0903a", 4.5);
    if (f.eye === "angry") {
      el(48, -214, 9, 9, "#fff", 3.5);
      el(51, -212, 4, 4, INK, 0);
      p("M34-232L62-220", null, 6);
    } else if (f.eye === "half") {
      el(48, -212, 9, 9, "#fff", 3.5);
      el(50, -209, 4, 4, INK, 0);
      p("M38-215H59", null, 6);
    } else el(48, -212, 6, 7, INK, 0);
    if (f.tie) {
      p("M22-152L50-150L42-138H30Z", f.tie, 4);
      p("M31-138H42L52-92L38-78L22-92Z", f.tie, 4);
    }
  };

  // ---------- Тло ----------

  const fill = (c: string) => {
    g.fillStyle = c;
    g.fillRect(0, 0, 800, 600);
  };
  /** Стіна й підлога; y — лінія підлоги */
  const room = (wall: string, floor: string, y = 440, stripes = true) => {
    fill(wall);
    if (stripes) {
      g.fillStyle = tone(wall, -0.06);
      for (let x = 30; x < 800; x += 80) g.fillRect(x, 0, 34, y);
    }
    g.fillStyle = floor;
    g.fillRect(0, y, 800, 600 - y);
    box(-10, y - 16, 820, 18, tone(wall, 0.45), 4);
    p(`M0 ${y + 50}H800M0 ${y + 106}H800`, null, 3, tone(floor, -0.16));
  };
  const cloud = (x: number, y: number, s = 1, c = "#fff") =>
    at(x, y, () => p("M-70 20C-100 20-100-16-68-18C-66-54-14-60-2-34C20-54 60-36 54-10C88-12 90 20 62 20Z", c), s);
  const sun = (x: number, y: number, r = 44) => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      p(`M${x + Math.cos(a) * r * 1.3} ${y + Math.sin(a) * r * 1.3}L${x + Math.cos(a) * r * 1.7} ${y + Math.sin(a) * r * 1.7}`, null, 7, "#f0a43a");
    }
    el(x, y, r, r, "#ffd34f");
  };
  const land = (sky: string, ground: string, y = 430, bump = 26) => {
    fill(sky);
    p(`M-20 ${y}Q200 ${y - bump} 400 ${y}T820 ${y}V640H-20Z`, ground);
  };
  /** Лінії руху */
  const whoosh = (...l: [number, number, number][]) => {
    for (const [x, y, w] of l) p(`M${x} ${y}h${w}`, null, 6, "#fff");
  };
  const plate = (x: number, y: number, what: () => void, s = 1) =>
    at(x, y, () => {
      el(0, 0, 58, 16, "#f4efe4");
      what();
      p("M-58 2C-50 22 50 22 58 2C46 14-46 14-58 2Z", "#dcd4c4", 4);
    }, s);

  return { g, p, el, box, at, limb, shadow, fade, face, man, catHead, catSit, dogHead, goose, fill, room, cloud, sun, land, whoosh, plate };
}
export type Kit = ReturnType<typeof kit>;
