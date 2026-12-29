import { KNIFE_FOODS } from "@vechirka/shared";

/** Боки, зрізи й обличчя їжі малюємо самі, на полотні: одна картинка йде і в 3D, і в портрети на телефоні */
export type Mood = "run" | "hurt" | "win" | "air";
const N = 256;
const cache = new Map<string, HTMLCanvasElement>();
const urls = new Map<string, string>();

function seeded(s: number) {
  return () => ((s = (s * 16807) % 2147483647), s / 2147483647);
}
function paper(key: string, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = c.height = N;
    draw(c.getContext("2d")!);
    cache.set(key, c);
  }
  return c;
}
export const pic = (key: string, c: HTMLCanvasElement) => {
  let u = urls.get(key);
  if (!u) urls.set(key, (u = c.toDataURL("image/png")));
  return u;
};

type G = CanvasRenderingContext2D;
const blob = (g: G, x: number, y: number, rx: number, ry: number, c: string, a = 0) => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, 7);
  g.fill();
};
const pores = (g: G, rnd: () => number, n: number, c: string, r = 3) => {
  for (let i = 0; i < n; i++) blob(g, rnd() * N, rnd() * N, r * (0.4 + rnd()), r * (0.3 + rnd() * 0.7), c, rnd() * 3);
};
const holes = (g: G, rnd: () => number, dark: string, edge: string) => {
  for (const [x, y, r] of [[50, 60, 26], [190, 44, 17], [150, 200, 30], [226, 150, 20], [40, 190, 18], [110, 118, 12], [96, 238, 11], [236, 236, 12]]) {
    blob(g, x, y, r, r * (0.8 + rnd() * 0.2), edge, 0.3);
    blob(g, x - r * 0.08, y - r * 0.12, r * 0.86, r * 0.7, dark, 0.3);
  }
};

const OUT: Record<string, (g: G, rnd: () => number) => void> = {
  tofu(g, rnd) {
    // Відбиток тканини, в якій тофу пресували
    g.strokeStyle = "#dccfae";
    g.lineWidth = 3;
    for (let i = 1; i < 6; i++) {
      g.globalAlpha = 0.5;
      g.beginPath();
      g.moveTo(0, i * 43 + rnd() * 5);
      g.quadraticCurveTo(128, i * 43 + (rnd() - 0.5) * 14, N, i * 43 + rnd() * 5);
      g.moveTo(i * 43 + rnd() * 5, 0);
      g.quadraticCurveTo(i * 43 + (rnd() - 0.5) * 14, 128, i * 43 + rnd() * 5, N);
      g.stroke();
    }
    g.globalAlpha = 1;
    pores(g, rnd, 40, "#d9c9a2", 3);
  },
  cheese: (g, rnd) => holes(g, rnd, "#c97f12", "#ffd873"),
  melon(g, rnd) {
    g.fillStyle = "#174f27";
    for (let i = 0; i < 5; i++) {
      const x = 26 + i * 52;
      g.beginPath();
      g.moveTo(x - 8, 0);
      for (let y = 0; y <= N; y += 16) g.lineTo(x - 9 - rnd() * 9, y);
      for (let y = N; y >= 0; y -= 16) g.lineTo(x + 7 + rnd() * 9, y);
      g.fill();
    }
  },
  salmon(g) {
    g.strokeStyle = "#ffd9c6";
    g.lineWidth = 9;
    for (let i = -2; i < 7; i++) {
      g.beginPath();
      g.moveTo(-10, i * 48);
      g.quadraticCurveTo(130, i * 48 + 74, N + 10, i * 48 - 4);
      g.stroke();
    }
  },
  jelly(g, rnd) {
    for (let i = 0; i < 9; i++) blob(g, 20 + rnd() * 216, 20 + rnd() * 216, 16 + rnd() * 16, 9 + rnd() * 9, i % 2 ? "#7d4a30" : "#8f5a3c", rnd() * 3);
    for (const [x, y] of [[62, 70], [196, 176]]) blob(g, x, y, 20, 20, "#ff8a2a"), blob(g, x, y, 8, 8, "#ffb05c");
    for (let i = 0; i < 9; i++) blob(g, rnd() * N, rnd() * N, 9, 3, "#5f8a34", rnd() * 3);
    g.fillStyle = "#e8d3a83d";
    g.fillRect(0, 0, N, 40);
  },
  beet(g, rnd) {
    pores(g, rnd, 26, "#6b1445", 5);
    g.strokeStyle = "#a8376f";
    g.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.arc(128, -60, 110 + i * 48, 0, 3.15);
      g.stroke();
    }
  },
  matcha(g, rnd) {
    pores(g, rnd, 90, "#6f9c37", 4);
    g.fillStyle = "#fff6dc";
    g.fillRect(0, 74, N, 20);
    g.fillRect(0, 164, N, 20);
  },
  berry(g, rnd) {
    for (let i = 0; i < 7; i++) {
      const [x, y] = [24 + rnd() * 208, 24 + rnd() * 208];
      blob(g, x, y, 17, 17, "#2c3a8c");
      blob(g, x - 5, y - 6, 5, 4, "#8f9df5");
    }
    pores(g, rnd, 30, "#7f8ee8", 3);
  },
};
const IN: Record<string, (g: G, rnd: () => number) => void> = {
  tofu: (g, rnd) => pores(g, rnd, 70, "#e6dcc0", 3.5),
  cheese: (g, rnd) => holes(g, rnd, "#e0a030", "#fff0b8"),
  melon(g, rnd) {
    pores(g, rnd, 50, "#ff7d86", 6);
    for (let i = 0; i < 11; i++) blob(g, 20 + rnd() * 216, 20 + rnd() * 216, 5, 9, "#2a1416", rnd() * 1.4 - 0.7);
  },
  salmon(g) {
    g.strokeStyle = "#ffe6d8";
    g.lineWidth = 7;
    for (let i = 1; i < 7; i++) {
      g.beginPath();
      g.arc(-30, 128, i * 44, -1.3, 1.3);
      g.stroke();
    }
  },
  jelly: OUT.jelly,
  beet(g) {
    g.strokeStyle = "#f3a6cd";
    g.lineWidth = 7;
    for (let i = 1; i < 5; i++) {
      g.beginPath();
      g.arc(128, 128, i * 32, 0, 7);
      g.stroke();
    }
  },
  matcha(g, rnd) {
    pores(g, rnd, 120, "#9dc258", 4);
    g.fillStyle = "#fffbea";
    g.fillRect(0, 74, N, 20);
    g.fillRect(0, 164, N, 20);
  },
  berry: OUT.berry,
};

export function skin(food: number, part: "out" | "in"): HTMLCanvasElement {
  const f = KNIFE_FOODS[food];
  return paper(`${food}-${part}`, (g) => {
    g.fillStyle = part === "out" ? f.color : f.inside;
    g.fillRect(0, 0, N, N);
    (part === "out" ? OUT : IN)[f.id](g, seeded(food * 71 + 13));
  });
}

/** Обличчя на боці: біжать задом наперед, бо дивитися на ніж страшно */
export function faced(food: number, mood: Mood): HTMLCanvasElement {
  return paper(`${food}-${mood}`, (g) => {
    g.drawImage(skin(food, "out"), 0, 0);
    // Підкладка, щоб обличчя читалось на смугах і дірках
    g.globalAlpha = 0.72;
    blob(g, 128, 136, 98, 76, KNIFE_FOODS[food].color);
    g.globalAlpha = 1;
    face(g, mood);
  });
}
const INK = "#1b1420";
function face(g: G, mood: Mood) {
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = INK;
  g.fillStyle = INK;
  const line = (w: number, ...p: number[]) => {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.stroke();
  };
  for (const s of [-1, 1]) {
    const x = 128 + s * 44;
    if (mood === "hurt") {
      // Заплющені з болю: > <
      line(12, x + s * 20, 92, x - s * 18, 110, x + s * 20, 128);
      continue;
    }
    if (mood === "win") {
      g.lineWidth = 13;
      g.beginPath();
      g.arc(x, 120, 21, Math.PI * 1.08, Math.PI * 1.92);
      g.stroke();
      continue;
    }
    const r = mood === "air" ? 33 : 29;
    blob(g, x, 108, r + 5, r + 9, INK);
    blob(g, x, 108, r, r + 4, "#fff");
    blob(g, x + (mood === "air" ? 0 : s * -5), 108 + (mood === "air" ? -9 : 7), 12, 14, INK);
    blob(g, x - 4, 102 + (mood === "air" ? -9 : 7), 4, 4, "#fff");
    if (mood === "run") line(11, x - s * 22, 54, x + s * 24, 66);
  }
  if (mood === "hurt") {
    blob(g, 128, 182, 34, 27, INK);
    blob(g, 128, 194, 20, 12, "#e8525f");
  } else if (mood === "win") {
    g.beginPath();
    g.moveTo(82, 150);
    g.quadraticCurveTo(128, 162, 174, 150);
    g.quadraticCurveTo(164, 208, 128, 208);
    g.quadraticCurveTo(92, 208, 82, 150);
    g.fill();
    blob(g, 128, 194, 22, 10, "#e8525f");
  } else if (mood === "air") blob(g, 128, 182, 15, 21, INK);
  else {
    // Зуби клацають
    g.lineWidth = 10;
    g.fillStyle = "#fff";
    g.beginPath();
    g.roundRect(88, 164, 80, 32, 14);
    g.fill();
    g.stroke();
    line(6, 88, 180, 168, 180);
    line(6, 114, 166, 114, 194);
    line(6, 142, 166, 142, 194);
  }
}
