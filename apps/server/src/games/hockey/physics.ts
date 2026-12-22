import { HOCKEY_BONUS_R, HOCKEY_EVENT, RINK, type HockeyBonus, type HockeySide } from "@vechirka/shared";

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface PaddleInput {
  mode: "pos" | "joy";
  x: number;
  y: number;
  /** Час отримання, мс */
  at: number;
}

/** Налаштування фізики, одиниці/с */
export const PHYS = {
  /** Як швидко бита наздоганяє палець */
  paddleSpeed: 2800,
  /** Швидкість біти при повному нахилі */
  joySpeed: 1500,
  puckMax: 3000,
  /** Затухання швидкості шайби, 1/с */
  friction: 0.3,
  paddleBounce: 0.9,
  wallBounce: 0.88,
  /** Підкроків на кадр (щоб швидка шайба не пролітала крізь біту) */
  substeps: 4,
  /** Без нового нахилу довше — бита зупиняється */
  joyTimeout: 400,
  /** Шайба майже стоїть стільки мс — вкидання заново */
  stallMs: 6000,
  /** «Велетень»: у скільки разів ширша бита; «Мороз»: яка частка швидкості лишається */
  bigScale: 1.55,
  iceScale: 0.28,
  /** «Вогняна шайба»: межа швидкості й розгін, 1/с */
  turboMax: 4000,
  turboAccel: 0.55,
};

const { w: W, h: H, puckR: PR, paddleR: R, goal: G } = RINK;
const GOAL_TOP = (H - G) / 2;
const GOAL_BOTTOM = (H + G) / 2;
const POSTS = [
  { x: 0, y: GOAL_TOP },
  { x: 0, y: GOAL_BOTTOM },
  { x: W, y: GOAL_TOP },
  { x: W, y: GOAL_BOTTOM },
];

export const HOME: Record<HockeySide, { x: number; y: number }> = {
  left: { x: 170, y: H / 2 },
  right: { x: W - 170, y: H / 2 },
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class Rink {
  puck: Body = { x: W / 2, y: H / 2, vx: 0, vy: 0 };
  paddles: Record<HockeySide, Body> = {
    left: { ...HOME.left, vx: 0, vy: 0 },
    right: { ...HOME.right, vx: 0, vy: 0 },
  };
  inputs: Record<HockeySide, PaddleInput | null> = { left: null, right: null };
  /** Діючі бонуси */
  fx: Record<HockeySide, { big: boolean; wall: boolean; ice: boolean }> = {
    left: { big: false, wall: false, ice: false },
    right: { big: false, wall: false, ice: false },
  };
  turbo = false;
  /** Бонус, що лежить на полі, і хто його щойно взяв */
  item: { kind: HockeyBonus; x: number; y: number } | null = null;
  taken: { kind: HockeyBonus; side: HockeySide } | null = null;
  /** Бітова маска подій з моменту останнього readEvents() */
  private events = 0;
  /** Хто торкався шайби останнім */
  lastTouch: HockeySide | null = null;
  /** Удари кожної сторони — для вібрації */
  hits: Record<HockeySide, number> = { left: 0, right: 0 };
  private lastHitAt: Record<HockeySide, number> = { left: -1e9, right: -1e9 };
  private stallFor = 0;
  radius(side: HockeySide) {
    return this.fx[side].big ? R * PHYS.bigScale : R;
  }

  /** Шайбу тримає Западліст: до stealAt лежить, потім зникає в дзьобі, у heldUntil падає в центр */
  private heldUntil = 0;
  private stealAt = 0;

  /** Западліст накриває шайбу (now — мс), через contactMs забирає, через totalMs кидає в центр */
  hold(now: number, contactMs: number, totalMs: number, random = Math.random) {
    this.puck.vx = 0;
    this.puck.vy = 0;
    this.stealAt = now + contactMs;
    this.heldUntil = now + totalMs;
    this.dropDir = random() < 0.5 ? -1 : 1;
  }
  private dropDir = 1;

  get held() {
    return this.heldUntil > 0;
  }

  /** Шайба на половині того, хто пропустив (або в центрі); біти — додому */
  faceoff(toward: HockeySide | null, random = Math.random) {
    const x = toward === "left" ? W / 2 - 260 : toward === "right" ? W / 2 + 260 : W / 2;
    this.puck = { x, y: H / 2 + (random() - 0.5) * 160, vx: 0, vy: 0 };
    for (const s of ["left", "right"] as const) this.paddles[s] = { ...HOME[s], vx: 0, vy: 0 };
    this.lastTouch = null;
    this.stallFor = 0;
    this.heldUntil = 0;
  }

  readEvents() {
    const e = this.events;
    this.events = 0;
    return e;
  }

  /**
   * Крок симуляції. puckActive=false — шайба стоїть (відлік, гол), біти рухаються.
   * Повертає сторону, яка забила, або null.
   */
  step(dt: number, now: number, puckActive: boolean): HockeySide | null {
    if (this.heldUntil) {
      if (now >= this.heldUntil) {
        // Кидає шайбу в центр, легенько в бік одного з гравців
        this.heldUntil = 0;
        this.puck = { x: W / 2, y: H / 2, vx: this.dropDir * 220, vy: 0 };
        this.stallFor = 0;
      } else {
        this.puck.vx = 0;
        this.puck.vy = 0;
        // У дзьобі — шайби на полі немає
        if (now >= this.stealAt) this.puck = { x: -1000, y: -1000, vx: 0, vy: 0 };
        puckActive = false;
      }
    }
    const n = PHYS.substeps;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const t = now - dt * 1000 + (i + 1) * h * 1000;
      this.movePaddle("left", h, now);
      this.movePaddle("right", h, now);
      if (!puckActive) continue;
      const scored = this.movePuck(h, t);
      if (scored) return scored;
    }
    if (puckActive) {
      const speed = Math.hypot(this.puck.vx, this.puck.vy);
      this.stallFor = speed < 30 ? this.stallFor + dt * 1000 : 0;
      if (this.stallFor > PHYS.stallMs) this.faceoff(null);
    }
    return null;
  }

  private movePaddle(side: HockeySide, h: number, now: number) {
    const p = this.paddles[side];
    const inp = this.inputs[side];
    const ox = p.x;
    const oy = p.y;
    if (inp?.mode === "pos") {
      const dx = inp.x - p.x;
      const dy = inp.y - p.y;
      const d = Math.hypot(dx, dy);
      const max = PHYS.paddleSpeed * (this.fx[side].ice ? PHYS.iceScale : 1) * h;
      if (d <= max) {
        p.x = inp.x;
        p.y = inp.y;
      } else {
        p.x += (dx / d) * max;
        p.y += (dy / d) * max;
      }
    } else if (inp?.mode === "joy" && now - inp.at < PHYS.joyTimeout) {
      const v = PHYS.joySpeed * (this.fx[side].ice ? PHYS.iceScale : 1) * h;
      p.x += inp.x * v;
      p.y += inp.y * v;
    }
    this.clampPaddle(side, p);
    p.vx = (p.x - ox) / h;
    p.vy = (p.y - oy) / h;
  }

  private clampPaddle(side: HockeySide, p: Body) {
    const r = this.radius(side);
    const [lo, hi] = side === "left" ? [r, W / 2 - r] : [W / 2 + r, W - r];
    p.x = clamp(p.x, lo, hi);
    p.y = clamp(p.y, r, H - r);
  }

  private movePuck(h: number, now: number): HockeySide | null {
    const b = this.puck;
    b.x += b.vx * h;
    b.y += b.vy * h;
    const damp = Math.exp((this.turbo ? PHYS.turboAccel : -PHYS.friction) * h);
    b.vx *= damp;
    b.vy *= damp;

    for (const side of ["left", "right"] as const) this.collidePaddle(side, now);
    this.collideWalls();

    // Стінка не повинна заштовхати шайбу в біту: біта поступається.
    for (const side of ["left", "right"] as const) {
      const p = this.paddles[side];
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const d = Math.hypot(dx, dy);
      const r = this.radius(side);
      if (d < PR + r && d > 0) {
        p.x = b.x + (dx / d) * (PR + r);
        p.y = b.y + (dy / d) * (PR + r);
        this.clampPaddle(side, p);
      }
    }

    const speed = Math.hypot(b.vx, b.vy);
    const max = this.turbo ? PHYS.turboMax : PHYS.puckMax;
    if (speed > max) {
      b.vx *= max / speed;
      b.vy *= max / speed;
    }

    const it = this.item;
    if (it && this.lastTouch && Math.hypot(b.x - it.x, b.y - it.y) < PR + HOCKEY_BONUS_R) {
      this.taken = { kind: it.kind, side: this.lastTouch };
      this.item = null;
      this.events |= HOCKEY_EVENT.bonus;
    }

    if (b.x < -PR) return "right";
    if (b.x > W + PR) return "left";
    return null;
  }

  private collidePaddle(side: HockeySide, now: number) {
    const b = this.puck;
    const p = this.paddles[side];
    let dx = b.x - p.x;
    let dy = b.y - p.y;
    let d = Math.hypot(dx, dy);
    const r = this.radius(side);
    if (d >= PR + r) return;
    if (d === 0) {
      dx = side === "left" ? 1 : -1;
      dy = 0;
      d = 1;
    }
    const nx = dx / d;
    const ny = dy / d;
    b.x = p.x + nx * (PR + r);
    b.y = p.y + ny * (PR + r);
    // Біта «нескінченно важка»: відбиваємо відносну швидкість
    const rvx = b.vx - p.vx;
    const rvy = b.vy - p.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      b.vx -= (1 + PHYS.paddleBounce) * vn * nx;
      b.vy -= (1 + PHYS.paddleBounce) * vn * ny;
      if (-vn > 80 && now - this.lastHitAt[side] > 90) {
        this.lastHitAt[side] = now;
        this.hits[side]++;
        this.events |= side === "left" ? HOCKEY_EVENT.hitLeft : HOCKEY_EVENT.hitRight;
      }
    }
    this.lastTouch = side;
  }

  private collideWalls() {
    const b = this.puck;
    const loud = Math.hypot(b.vx, b.vy) > 200;
    if (b.y < PR) {
      b.y = PR;
      if (b.vy < 0) b.vy = -b.vy * PHYS.wallBounce;
      if (loud) this.events |= HOCKEY_EVENT.wall;
    } else if (b.y > H - PR) {
      b.y = H - PR;
      if (b.vy > 0) b.vy = -b.vy * PHYS.wallBounce;
      if (loud) this.events |= HOCKEY_EVENT.wall;
    }
    // «Мур»: ворота замуровано — шайба відскакує, як від борту
    const walled = b.x < W / 2 ? this.fx.left.wall : this.fx.right.wall;
    const inMouth = b.y > GOAL_TOP && b.y < GOAL_BOTTOM && !walled;
    if (!inMouth) {
      if (b.x < PR) {
        b.x = PR;
        if (b.vx < 0) b.vx = -b.vx * PHYS.wallBounce;
        if (loud) this.events |= HOCKEY_EVENT.wall;
      } else if (b.x > W - PR) {
        b.x = W - PR;
        if (b.vx > 0) b.vx = -b.vx * PHYS.wallBounce;
        if (loud) this.events |= HOCKEY_EVENT.wall;
      }
    } else {
      // У воротах: верх і низ «кишені»
      if (b.x < 0 || b.x > W) {
        if (b.y < GOAL_TOP + PR) b.y = GOAL_TOP + PR;
        if (b.y > GOAL_BOTTOM - PR) b.y = GOAL_BOTTOM - PR;
      }
    }
    // Штанги
    for (const post of POSTS) {
      const dx = b.x - post.x;
      const dy = b.y - post.y;
      const d = Math.hypot(dx, dy);
      if (d >= PR || d === 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      b.x = post.x + nx * PR;
      b.y = post.y + ny * PR;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= (1 + PHYS.wallBounce) * vn * nx;
        b.vy -= (1 + PHYS.wallBounce) * vn * ny;
        this.events |= HOCKEY_EVENT.post;
      }
    }
  }
}
