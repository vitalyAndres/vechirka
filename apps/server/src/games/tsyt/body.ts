import { TSYT, tsytSwing, tsytY, type TsytMap, type TsytPlat } from "@vechirka/shared";

/** Тіло миші: крокує меблями, стрибає, спускається на хустці, лазить мотузками. Спільне для гри й для плану ботів */
export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Поверхня під лапами; −1 — у повітрі, −2 — на мотузці */
  on: number;
  rope: number;
  /** Скільки ще не чіплятися за мотузку */
  noRope: number;
  glide: number;
  gliding: boolean;
  cut: boolean;
  /** Щойно зійшов із краю — ще можна відштовхнутись */
  coyote: number;
  /** Натиснув стрибок трохи зарано */
  buffer: number;
  /** Скільки тримає джойстик униз, і крізь що провалюється */
  down: number;
  through: number;
}
export interface Input {
  x: number;
  y: number;
  hold: boolean;
}
export interface Around {
  map: TsytMap;
  time: number;
  breath: number;
}
export interface Feel {
  carry: boolean;
  /** Множники швидкості й стрибка */
  speed: number;
  jump: number;
  slick: boolean;
}

/** Зчеплення на натертій підлозі: з розгону миша їде ще TSYT.speed / SLICK */
export const SLICK = 3;

export const body = (x: number, y: number, on = 0): Body => ({ x, y, vx: 0, vy: 0, on, rope: 0, noRope: 0, glide: TSYT.glideTime, gliding: false, cut: false, coyote: 0, buffer: 0, down: 0, through: -1 });

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Поверхня в цю мить: краї й висота під x */
export const platAt = (p: TsytPlat, a: Around, x: number) => {
  const s = tsytSwing(p, a.time);
  return { x0: p.x0 + s, x1: p.x1 + s, y: tsytY(p, x, a.breath) };
};

const WALL = 22;
/** Крок фізики. Повертає швидкість удару, якщо саме приземлився */
export function moveBody(b: Body, inp: Input, a: Around, f: Feel, dt: number): number | null {
  const { plats, ropes } = a.map;
  b.noRope = Math.max(0, b.noRope - dt);
  b.coyote = Math.max(0, b.coyote - dt);
  b.buffer = Math.max(0, b.buffer - dt);
  const top = TSYT.speed * f.speed;
  b.gliding = false;

  // Мотузка
  if (b.on !== -2 && b.noRope <= 0 && Math.abs(inp.y) > 0.5) {
    const i = ropes.findIndex(([x, y0, y1]) => Math.abs(x - b.x) < 20 && b.y > y0 + 4 && b.y - 30 < y1);
    const onFloorDown = b.on >= 0 && inp.y > 0;
    if (i >= 0 && !onFloorDown) {
      b.on = -2;
      b.rope = i;
      b.x = ropes[i][0];
      b.vx = b.vy = 0;
    }
  }
  if (b.on === -2) {
    const [, y0, y1] = ropes[b.rope];
    b.vy = inp.y * TSYT.climb * (f.carry ? 0.75 : 1);
    b.y = clamp(b.y + b.vy * dt, y0, y1 + 14);
    b.glide = TSYT.glideTime;
    const leave = Math.abs(inp.x) > 0.6 && Math.abs(inp.y) < 0.8;
    if (b.buffer > 0 || leave) {
      b.vy = b.buffer > 0 ? -TSYT.jump * 0.62 : -120;
      b.vx = inp.x * top;
      b.on = -1;
      b.cut = false;
      b.buffer = 0;
      b.noRope = 0.4;
    }
    return null;
  }

  // Біг і стрибок
  const ground = b.on >= 0;
  const grip = ground ? (f.slick ? SLICK : 13) : 6.5;
  b.vx += (inp.x * top - b.vx) * Math.min(1, grip * dt);
  if (b.buffer > 0 && (ground || b.coyote > 0)) {
    b.vy = -TSYT.jump * (f.carry ? TSYT.jumpCarry : 1) * f.jump;
    b.on = -1;
    b.buffer = b.coyote = 0;
    b.cut = false;
    b.through = -1;
  }

  if (b.on >= 0) {
    const p = plats[b.on];
    const s0 = tsytSwing(p, a.time - dt);
    b.x += b.vx * dt + (tsytSwing(p, a.time) - s0);
    b.x = clamp(b.x, WALL, TSYT.w - WALL);
    const q = platAt(p, a, b.x);
    b.vy = 0;
    b.glide = TSYT.glideTime;
    // Униз крізь дошку: потримати джойстик донизу
    b.down = inp.y > 0.75 && Math.abs(inp.x) < 0.6 && b.on > 0 ? b.down + dt : 0;
    if (b.down > 0.16) {
      b.through = b.on;
      b.on = -1;
      b.down = 0;
      b.y += 3;
      b.vy = 40;
    } else if (b.x < q.x0 - 6 || b.x > q.x1 + 6) {
      b.on = -1;
      b.coyote = 0.09;
    } else b.y = q.y;
    return null;
  }

  // Повітря
  if (!inp.hold && b.vy < -TSYT.cut && !b.cut) {
    b.vy = -TSYT.cut;
    b.cut = true;
  }
  b.vy += TSYT.gravity * dt;
  const slow = f.carry ? TSYT.glideCarry : TSYT.glide;
  if (inp.hold && b.vy > slow && b.glide > 0) {
    b.vy += (slow - b.vy) * Math.min(1, 16 * dt);
    b.glide -= dt;
    b.gliding = true;
  }
  b.vy = Math.min(b.vy, 1300);
  const from = b.y;
  b.x = clamp(b.x + b.vx * dt, WALL, TSYT.w - WALL);
  b.y += b.vy * dt;
  if (b.vy >= 0)
    for (let i = plats.length - 1; i >= 0; i--) {
      if (i === b.through) continue;
      const q = platAt(plats[i], a, b.x);
      if (b.x < q.x0 - 6 || b.x > q.x1 + 6 || from > q.y + 5 || b.y < q.y) continue;
      const hit = b.vy;
      b.on = i;
      b.y = q.y;
      b.vy = 0;
      b.through = -1;
      return hit;
    }
  return null;
}
