import type { GolfThemeId } from "@vechirka/shared";
import type { Paint } from "../../components/StageFit";
import { TAU, blob, dice, dot, glow, line, type C } from "../../lib/scenery";

const INK = "#1a1420";
type Rnd = (a?: number, b?: number) => number;
type Prop = (c: C, x: number, y: number, s: number, rnd: Rnd) => void;

const ink = (c: C, w = 3.5) => {
  c.strokeStyle = INK;
  c.lineWidth = w;
  c.stroke();
};

/** Крона дерева згори */
const tree = (a: string, b: string): Prop => (c, x, y, s, rnd) => {
  blob(c, x + 9, y + 12, 34 * s, rnd, 0.14);
  c.fillStyle = "#0004";
  c.fill();
  blob(c, x, y, 34 * s, rnd, 0.14, 11);
  c.fillStyle = a;
  c.fill();
  ink(c);
  for (const [dx, dy, r] of [[-9, -9, 15], [10, -3, 11], [-2, 11, 9]]) dot(c, x + dx * s, y + dy * s, r * s, b);
};
/** Ялинка згори: зірка з гілок у снігу */
const fir: Prop = (c, x, y, s) => {
  for (const [r, col] of [[38, "#2f5a50"], [27, "#e9f3f7"], [17, "#3f7566"], [9, "#e9f3f7"]] as const) {
    c.beginPath();
    for (let i = 0; i < 20; i++) c.lineTo(x + Math.cos((i / 20) * TAU) * r * s * (i % 2 ? 0.72 : 1), y + Math.sin((i / 20) * TAU) * r * s * (i % 2 ? 0.72 : 1));
    c.closePath();
    c.fillStyle = col;
    c.fill();
    if (r === 38) ink(c);
  }
};
const palm: Prop = (c, x, y, s) => {
  dot(c, x + 12, y + 16, 30 * s, "#0003");
  for (let q = 0; q < 8; q++) {
    c.save();
    c.translate(x, y);
    c.rotate((q / 8) * TAU + s * 9);
    c.beginPath();
    c.ellipse(24 * s, 0, 25 * s, 8 * s, 0, 0, TAU);
    c.fillStyle = q % 2 ? "#3c8a4c" : "#55a35a";
    c.fill();
    ink(c, 3);
    c.restore();
  }
  for (const a of [0, 2, 4]) dot(c, x + Math.cos(a) * 6 * s, y + Math.sin(a) * 6 * s, 5 * s, "#7a4b28");
};
const flower: Prop = (c, x, y, s, rnd) => {
  const col = ["#f6f1e2", "#ffd451", "#f28a9c", "#c9b2f0"][Math.floor(rnd() * 4)];
  for (let i = 0; i < 5; i++) dot(c, x + Math.cos((i / 5) * TAU) * 5.5 * s, y + Math.sin((i / 5) * TAU) * 5.5 * s, 4 * s, col);
  dot(c, x, y, 3.2 * s, "#d8862b");
};
const tuft = (col: string): Prop => (c, x, y, s) => {
  line(c, col, 3, x - 6 * s, y - 9 * s, x, y, x + 1, y - 13 * s);
  line(c, col, 3, x, y, x + 7 * s, y - 8 * s);
};
const rock = (a: string, b: string): Prop => (c, x, y, s, rnd) => {
  blob(c, x + 5, y + 7, 21 * s, rnd, 0.2, 7);
  c.fillStyle = "#0004";
  c.fill();
  blob(c, x, y, 21 * s, rnd, 0.2, 7);
  c.fillStyle = a;
  c.fill();
  ink(c);
  dot(c, x - 5 * s, y - 6 * s, 8 * s, b, 5 * s);
};
const speck = (col: string, r = 3): Prop => (c, x, y, s) => dot(c, x, y, r * s, col);
const wave = (col: string): Prop => (c, x, y, s) => {
  c.beginPath();
  c.moveTo(x - 24 * s, y);
  c.quadraticCurveTo(x - 12 * s, y - 9 * s, x, y);
  c.quadraticCurveTo(x + 12 * s, y + 9 * s, x + 24 * s, y);
  c.strokeStyle = col;
  c.lineWidth = 4;
  c.stroke();
};
const star: Prop = (c, x, y, s, rnd) => {
  c.beginPath();
  for (let i = 0; i < 8; i++) c.lineTo(x + Math.cos((i / 8) * TAU) * (i % 2 ? 2.6 : 8) * s, y + Math.sin((i / 8) * TAU) * (i % 2 ? 2.6 : 8) * s);
  c.closePath();
  c.fillStyle = rnd() < 0.3 ? "#ffd451" : "#d8dcff";
  c.fill();
};
const planet: Prop = (c, x, y, s, rnd) => {
  const col = ["#e07a5f", "#6fb7b0", "#b594e0"][Math.floor(rnd() * 3)];
  dot(c, x, y, 34 * s, INK);
  dot(c, x, y, 30.5 * s, col);
  for (const [dx, dy, r] of [[-10, -8, 7], [9, 4, 9], [-6, 13, 5]]) dot(c, x + dx * s, y + dy * s, r * s, "#0003");
};
const crate: Prop = (c, x, y, s, rnd) => {
  c.save();
  c.translate(x, y);
  c.rotate(rnd(-0.25, 0.25));
  const r = 30 * s;
  c.fillStyle = "#0005";
  c.fillRect(-r + 7, -r + 9, r * 2, r * 2);
  c.fillStyle = "#b5814b";
  c.fillRect(-r, -r, r * 2, r * 2);
  line(c, "#7d5329", 9 * s, -r + 5, -r + 5, r - 5, r - 5);
  line(c, "#7d5329", 9 * s, r - 5, -r + 5, -r + 5, r - 5);
  c.strokeStyle = "#7d5329";
  c.lineWidth = 9 * s;
  c.strokeRect(-r + 4, -r + 4, r * 2 - 8, r * 2 - 8);
  c.strokeStyle = INK;
  c.lineWidth = 3.5;
  c.strokeRect(-r, -r, r * 2, r * 2);
  c.restore();
};
/** Дах будинку згори */
const roof: Prop = (c, x, y, s, rnd) => {
  const [a, b] = [["#a8503c", "#c4674e"], ["#4f6a86", "#66829f"], ["#8a7a4c", "#a5945f"]][Math.floor(rnd() * 3)];
  const [w, h] = [58 * s, 44 * s];
  c.fillStyle = "#0004";
  c.fillRect(x - w + 9, y - h + 12, w * 2, h * 2);
  c.fillStyle = a;
  c.fillRect(x - w, y - h, w * 2, h * 2);
  c.fillStyle = b;
  c.fillRect(x - w, y - h, w * 2, h);
  c.strokeStyle = INK;
  c.lineWidth = 4;
  c.strokeRect(x - w, y - h, w * 2, h * 2);
  line(c, INK, 4, x - w, y, x + w, y);
  c.fillStyle = "#d9d2c4";
  c.fillRect(x + w * 0.4, y - h * 0.7, 14 * s, 14 * s);
  c.strokeRect(x + w * 0.4, y - h * 0.7, 14 * s, 14 * s);
};
/** Стіг сіна згори */
const hay: Prop = (c, x, y, s) => {
  dot(c, x + 7, y + 9, 27 * s, "#0004");
  dot(c, x, y, 28 * s, INK);
  dot(c, x, y, 25 * s, "#dcae3e");
  c.strokeStyle = "#b08322";
  c.lineWidth = 3;
  for (const r of [18, 11, 4]) {
    c.beginPath();
    c.arc(x, y, r * s, 0.3 * r, 0.3 * r + 5);
    c.stroke();
  }
};
/** Тарілка з виделкою */
const plate: Prop = (c, x, y, s, rnd) => {
  dot(c, x + 6, y + 8, 36 * s, "#0003");
  dot(c, x, y, 37 * s, INK);
  dot(c, x, y, 34 * s, "#fbf7ec");
  dot(c, x, y, 23 * s, "#e8dfcb");
  const col = ["#d8433a", "#7fae45", "#f0b13a"][Math.floor(rnd() * 3)];
  for (const a of [0, 2.1, 4.2]) dot(c, x + Math.cos(a) * 8 * s, y + Math.sin(a) * 8 * s, 8.5 * s, col);
};
const lantern: Prop = (c, x, y, s) => {
  dot(c, x, y, 40 * s, "#ffd89a2e");
  dot(c, x, y, 21 * s, INK);
  dot(c, x, y, 18 * s, "#f3e2b4");
  c.fillStyle = "#c04a42";
  c.fillRect(x - 3 * s, y - 18 * s, 6 * s, 36 * s);
  c.fillRect(x - 18 * s, y - 3 * s, 36 * s, 6 * s);
};

interface World {
  ground: string;
  /** Великі плями двох тонів */
  patch: [string, string];
  /** Дрібнота по всьому тлу */
  small: [Prop, number][];
  /** Великі речі по краях */
  big: Prop[];
  /** Тло-візерунок поверх плям */
  weave?: (c: C, w: number) => void;
}

const rows = (col: string, gap: number, width: number, bend = 0) => (c: C, w: number) => {
  for (let y = 0; y < 760; y += gap) {
    c.beginPath();
    c.moveTo(-10, y);
    for (let x = 0; x <= w; x += 120) c.quadraticCurveTo(x + 60, y + (bend ? Math.sin(x + y) * bend : 0), x + 120, y);
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke();
  }
};
const tiles = (col: string, size: number) => (c: C, w: number) => {
  for (let x = 0; x <= w; x += size) line(c, col, 4, x, 0, x, 720);
  for (let y = 0; y <= 720; y += size) line(c, col, 4, 0, y, w, y);
};

const WORLDS: Record<GolfThemeId, World> = {
  meadow: { ground: "#3b8a50", patch: ["#43955a", "#347d48"], small: [[tuft("#2a6b3c"), 60], [flower, 44]], big: [tree("#2f7a45", "#459a5b"), tree("#3c8f4e", "#57ad66"), tree("#2f7a45", "#459a5b")] },
  beach: { ground: "#d9b97c", patch: ["#e4c88f", "#cda968"], small: [[speck("#b8935a"), 90], [speck("#f7ecd2", 5), 20]], big: [palm, palm, rock("#a08e76", "#c1b09a")], weave: rows("#c4a06466", 46, 4, 8) },
  ice: { ground: "#b9cfdc", patch: ["#c9dbe5", "#a7c1d1"], small: [[speck("#ffffff", 4), 80]], big: [fir, fir, rock("#8fa9b8", "#d3e2ea")] },
  space: { ground: "#0d1022", patch: ["#161a36", "#0a0c1a"], small: [[star, 70], [speck("#aeb6ee", 2), 90]], big: [planet, planet, rock("#6d6672", "#8f8794")] },
  lava: { ground: "#2c2326", patch: ["#3a2e31", "#221b1e"], small: [[speck("#f0641e", 3), 60], [speck("#ffd257", 2), 40]], big: [rock("#4d4245", "#6d5c5f"), rock("#3c3336", "#5d4f52"), (c, x, y, s, rnd) => {
    blob(c, x, y, 40 * s, rnd, 0.28, 9, 0.6);
    c.fillStyle = "#8d2308";
    c.fill();
    blob(c, x, y, 30 * s, rnd, 0.28, 9, 0.6);
    c.fillStyle = "#f0641e";
    c.fill();
    dot(c, x - 6 * s, y, 11 * s, "#ffd257", 6 * s);
  }] },
  kitchen: { ground: "#a9603f", patch: ["#b56a47", "#9d5737"], small: [[speck("#f1e8d8", 3), 34]], big: [plate, plate, rock("#d8433a", "#f07d6c")], weave: tiles("#8a4a2f88", 90) },
  city: { ground: "#565c66", patch: ["#5f6670", "#4d535c"], small: [[speck("#7b828c", 3), 60]], big: [roof, tree("#4b7a4f", "#66986a"), roof], weave: (c, w) => {
    c.setLineDash([34, 26]);
    line(c, "#e9e4d4", 6, 0, 706, w, 706);
    c.setLineDash([]);
  } },
  farm: { ground: "#7f9440", patch: ["#8da14b", "#728637"], small: [[tuft("#56692a"), 60]], big: [hay, tree("#4d7d3a", "#6b9c50"), hay], weave: rows("#6c7f3488", 34, 9) },
  storage: { ground: "#6f6e6a", patch: ["#7a7974", "#646360"], small: [[speck("#55544f", 3), 60]], big: [crate, crate, crate], weave: tiles("#5a595588", 150) },
  dojo: { ground: "#5d3a2a", patch: ["#664231", "#523224"], small: [], big: [lantern, lantern, lantern], weave: rows("#3f251a", 60, 5) },
  raft: { ground: "#1f8a9c", patch: ["#2598aa", "#1a7a8b"], small: [[wave("#a9ecef88"), 60]], big: [palm, rock("#8d8a80", "#b9b5a8"), palm] },
};

/** Світ навколо поля: галявина, пляж, космос… — той самий, що й на полі. open — майданчик без бортів, навколо нього порожнеча */
export const paintWorld = (theme: GolfThemeId): Paint => (c, w, bar) => {
  const t = WORLDS[theme];
  const rnd = dice(theme.length * 97 + theme.charCodeAt(0));
  c.fillStyle = t.ground;
  c.fillRect(0, 0, w, 720);
  for (let i = 0; i < 22; i++) {
    blob(c, rnd(0, w), rnd(0, 720), rnd(70, 190), rnd, 0.28, 10, 0.55);
    c.fillStyle = t.patch[i % 2];
    c.globalAlpha = 0.75;
    c.fill();
  }
  c.globalAlpha = 1;
  t.weave?.(c, w);
  for (const [prop, n] of t.small) for (let i = 0; i < n; i++) prop(c, rnd(0, w), rnd(0, 720), rnd(0.7, 1.3), rnd);
  // Великі речі тримаються країв: середину закриває поле
  for (let x = 20; x < w; x += rnd(95, 175)) t.big[Math.floor(rnd() * 3)](c, x, 700 - rnd(0, 46), rnd(0.85, 1.35), rnd);
  for (let x = 40; x < w; x += rnd(130, 230)) t.big[Math.floor(rnd() * 3)](c, x, bar * rnd(0.3, 0.9), rnd(0.7, 1), rnd);
  for (const x of [4, w - 4]) for (let y = bar + 90; y < 640; y += rnd(110, 170)) t.big[Math.floor(rnd() * 3)](c, x + rnd(-14, 14), y, rnd(0.8, 1.2), rnd);
  glow(c, w * 0.4, 380, w * 0.8, "#fff2c81a", "#0a0a14a0", 0.75);
};
