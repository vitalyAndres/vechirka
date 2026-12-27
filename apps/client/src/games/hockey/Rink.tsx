import { useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, FRAME, GameMsg, HOCKEY_BONUSES, HOCKEY_BONUS_LIST, HOCKEY_BONUS_R, HOCKEY_EVENT, HOCKEY_FX, RINK, RINK_PAD, type HockeyFrame } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stageDpr } from "../../lib/stage";

const { w: W, h: H, puckR: PR, paddleR: R, goal: G } = RINK;
const GOAL_TOP = (H - G) / 2;
/** Затримка відмальовування: невеликий буфер згладжує нерівномірний Wi-Fi */
const RENDER_DELAY = 45;
/** Поле за межами бортиків (ворота-кишені) */
const PAD = RINK_PAD;

export const SIDE_COLOR = { left: "#ff4d4f", right: "#40a9ff" } as const;
export const SIDE_NAME = { left: "червоні", right: "сині" } as const;

interface Buffered {
  f: HockeyFrame;
}

/**
 * Кадри від сервера, вирівняні за часом сервера.
 * offset — оцінка (локальний час − час сервера); беремо мінімум (найшвидша доставка),
 * повільно відпускаючи його вгору, щоб пережити дрейф годинників.
 */
function useFrameBuffer(room: Room) {
  const buf = useRef<Buffered[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<{ t: number; e: number; x: number; y: number }[]>([]);
  useEffect(() => {
    const off = room.onMessage(GameMsg.Frame, (f: HockeyFrame) => {
      const now = performance.now();
      const sample = now - f[FRAME.t];
      offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
      const list = buf.current;
      // Новий матч / перезапуск гри — час сервера пішов назад
      if (list.length && f[FRAME.t] < list[list.length - 1].f[FRAME.t]) list.length = 0;
      list.push({ f });
      if (list.length > 40) list.shift();
      const e = f[FRAME.events];
      if (e) {
        events.current.push({ t: f[FRAME.t], e, x: f[FRAME.puck], y: f[FRAME.puck + 1] });
        const speed = Math.hypot(f[FRAME.puck + 2], f[FRAME.puck + 3]);
        if (e & HOCKEY_EVENT.bonus) sfx.ding();
        else if (e & (HOCKEY_EVENT.hitLeft | HOCKEY_EVENT.hitRight)) sfx.puck(Math.min(1, speed / 2500));
        else if (e & HOCKEY_EVENT.post) sfx.post();
        else if (e & HOCKEY_EVENT.wall) sfx.wall();
      }
      (window as unknown as { __hockey?: HockeyFrame }).__hockey = f;
    });
    return () => off();
  }, [room]);
  return { buf, offset, events };
}

type Vec = { x: number; y: number };

/** Положення тіла в момент t (інтерполяція між кадрами, або коротка екстраполяція) */
function sample(list: Buffered[], t: number, at: number): Vec | null {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i > 0 && list[i - 1].f[FRAME.t] > t) i--;
  const b = list[i].f;
  const a = i > 0 ? list[i - 1].f : null;
  if (a && a[FRAME.t] <= t && b[FRAME.t] >= t) {
    const k = (t - a[FRAME.t]) / Math.max(1, b[FRAME.t] - a[FRAME.t]);
    const ax = a[at];
    const ay = a[at + 1];
    // Стрибок (вкидання після гола) — без інтерполяції
    if (Math.hypot(b[at] - ax, b[at + 1] - ay) > 250) return { x: b[at], y: b[at + 1] };
    return { x: ax + (b[at] - ax) * k, y: ay + (b[at + 1] - ay) * k };
  }
  const last = list[list.length - 1].f;
  const dt = Math.min(0.06, Math.max(0, (t - last[FRAME.t]) / 1000));
  return { x: last[at] + last[at + 2] * dt, y: last[at + 1] + last[at + 3] * dt };
}

export function RinkCanvas({
  room,
  leftAvatar,
  rightAvatar,
  dim,
}: {
  room: Room;
  leftAvatar: number | null;
  rightAvatar: number | null;
  /** Притемнити поле (заставки поверх) */
  dim?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events } = useFrameBuffer(room);
  const props = useRef({ leftAvatar, rightAvatar, dim });
  props.current = { leftAvatar, rightAvatar, dim };

  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext("2d")!;
    let raf = 0;
    const trail: Vec[] = [];
    // Плавний ріст «Велетня»
    const size = { left: 1, right: 1 };
    const sparks: { x: number; y: number; born: number; color: string }[] = [];

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = stageDpr();
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) {
        el.width = Math.round(cw * dpr);
        el.height = Math.round(ch * dpr);
      }
      const scale = (el.width / (W + PAD * 2));
      g.setTransform(scale, 0, 0, scale, PAD * scale, PAD * scale);
      g.clearRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2);

      const now = performance.now();
      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      const list = buf.current;
      const puck = sample(list, t, FRAME.puck);
      const left = sample(list, t, FRAME.left);
      const right = sample(list, t, FRAME.right);

      // Події, що «настали» для глядача
      while (events.current.length && events.current[0].t <= t) {
        const ev = events.current.shift()!;
        const color = ev.e & HOCKEY_EVENT.hitLeft ? SIDE_COLOR.left : ev.e & HOCKEY_EVENT.hitRight ? SIDE_COLOR.right : "#ffffff";
        sparks.push({ x: ev.x, y: ev.y, born: now, color });
      }

      const lastFrame = list.length ? list[list.length - 1].f : null;
      const fx = lastFrame?.[FRAME.fx] ?? 0;
      drawRink(g);
      drawWalls(g, fx);
      if (lastFrame?.[FRAME.item]) drawItem(g, lastFrame[FRAME.item] - 1, lastFrame[FRAME.item + 1], lastFrame[FRAME.item + 2], now);
      if (puck) {
        trail.push({ ...puck });
        if (trail.length > 10) trail.shift();
      }
      const fast = trail.length > 2 && Math.hypot(trail[trail.length - 1].x - trail[0].x, trail[trail.length - 1].y - trail[0].y) > 260;
      if (fast) {
        for (let i = 0; i < trail.length - 1; i++) {
          g.globalAlpha = (i / trail.length) * 0.35;
          g.fillStyle = fx & HOCKEY_FX.turbo ? "#ff7a45" : "#3b2873";
          g.beginPath();
          g.arc(trail[i].x, trail[i].y, PR * (0.5 + (i / trail.length) * 0.5), 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        const k = (now - s.born) / 300;
        if (k >= 1) {
          sparks.splice(i, 1);
          continue;
        }
        g.globalAlpha = 1 - k;
        g.strokeStyle = s.color;
        g.lineWidth = 8 * (1 - k);
        g.beginPath();
        g.arc(s.x, s.y, PR + 10 + k * 60, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
      size.left += ((fx & HOCKEY_FX.bigLeft ? 1.55 : 1) - size.left) * 0.2;
      size.right += ((fx & HOCKEY_FX.bigRight ? 1.55 : 1) - size.right) * 0.2;
      if (left) drawPaddle(g, left, SIDE_COLOR.left, props.current.leftAvatar, R * size.left, !!(fx & HOCKEY_FX.iceLeft));
      if (right) drawPaddle(g, right, SIDE_COLOR.right, props.current.rightAvatar, R * size.right, !!(fx & HOCKEY_FX.iceRight));
      if (puck) drawPuck(g, puck, !!(fx & HOCKEY_FX.turbo), now);
      if (props.current.dim) {
        g.fillStyle = "rgba(13,7,32,0.5)";
        roundRect(g, -8, -8, W + 16, H + 16, 66);
        g.fill();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [buf, offset, events]);

  return <canvas ref={canvas} data-alb="hockey-rink" className="block h-full w-full" style={{ aspectRatio: `${W + PAD * 2} / ${H + PAD * 2}` }} />;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function drawRink(g: CanvasRenderingContext2D) {
  // Ворота-кишені
  for (const [x, color] of [
    [-PAD + 14, SIDE_COLOR.left],
    [W, SIDE_COLOR.right],
  ] as const) {
    g.fillStyle = "#0d0720";
    roundRect(g, x, GOAL_TOP - 14, PAD - 14, G + 28, 18);
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = 6;
    g.stroke();
  }
  // Лід
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#f4fbff");
  grad.addColorStop(1, "#dcefff");
  g.fillStyle = grad;
  roundRect(g, 0, 0, W, H, 60);
  g.fill();
  // Розмітка
  g.lineWidth = 6;
  g.strokeStyle = "rgba(146,84,222,0.35)";
  g.beginPath();
  g.moveTo(W / 2, 0);
  g.lineTo(W / 2, H);
  g.stroke();
  g.beginPath();
  g.arc(W / 2, H / 2, 120, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "rgba(146,84,222,0.35)";
  g.beginPath();
  g.arc(W / 2, H / 2, 14, 0, Math.PI * 2);
  g.fill();
  for (const [cx, color, from, to] of [
    [0, SIDE_COLOR.left, -Math.PI / 2, Math.PI / 2],
    [W, SIDE_COLOR.right, Math.PI / 2, Math.PI * 1.5],
  ] as const) {
    g.strokeStyle = color + "88";
    g.fillStyle = color + "18";
    g.beginPath();
    g.arc(cx, H / 2, 210, from, to);
    g.fill();
    g.stroke();
  }
  // Бортик
  g.lineWidth = 14;
  g.strokeStyle = "#0d0720";
  g.beginPath();
  g.moveTo(0, GOAL_TOP);
  g.lineTo(0, 60);
  g.arcTo(0, 0, 60, 0, 60);
  g.lineTo(W - 60, 0);
  g.arcTo(W, 0, W, 60, 60);
  g.lineTo(W, GOAL_TOP);
  g.moveTo(W, H - GOAL_TOP);
  g.lineTo(W, H - 60);
  g.arcTo(W, H, W - 60, H, 60);
  g.lineTo(60, H);
  g.arcTo(0, H, 0, H - 60, 60);
  g.lineTo(0, H - GOAL_TOP);
  g.stroke();
  // Штанги
  for (const [x, color] of [
    [0, SIDE_COLOR.left],
    [W, SIDE_COLOR.right],
  ] as const) {
    for (const y of [GOAL_TOP, H - GOAL_TOP]) {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, 13, 0, Math.PI * 2);
      g.fill();
    }
  }
}

const EMOJI_FONT = `"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;

/** «Мур» у воротах */
function drawWalls(g: CanvasRenderingContext2D, fx: number) {
  for (const [bit, x] of [
    [HOCKEY_FX.wallLeft, -26],
    [HOCKEY_FX.wallRight, W - 6],
  ] as const) {
    if (!(fx & bit)) continue;
    const rows = 8;
    for (let i = 0; i < rows; i++) {
      g.fillStyle = i % 2 ? "#d4572a" : "#ec7a45";
      g.strokeStyle = "#0d0720";
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(x, GOAL_TOP + (i * G) / rows, 32, G / rows, 5);
      g.fill();
      g.stroke();
    }
  }
}

/** Бонус на льоду: гойдається й світиться */
function drawItem(g: CanvasRenderingContext2D, index: number, x: number, y: number, now: number) {
  const b = HOCKEY_BONUSES[HOCKEY_BONUS_LIST[index]];
  if (!b) return;
  const k = 1 + Math.sin(now / 260) * 0.07;
  g.fillStyle = b.color + "33";
  g.beginPath();
  g.arc(x, y, HOCKEY_BONUS_R * 1.45 * k, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = b.color;
  g.strokeStyle = "#0d0720";
  g.lineWidth = 6;
  g.beginPath();
  g.arc(x, y, HOCKEY_BONUS_R * k, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = "#0d0720";
  g.font = `${HOCKEY_BONUS_R * 1.15}px ${EMOJI_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(b.emoji, x, y + 4);
}

function drawPaddle(g: CanvasRenderingContext2D, p: Vec, color: string, avatar: number | null, R: number, frozen: boolean) {
  g.fillStyle = "rgba(13,7,32,0.25)";
  g.beginPath();
  g.arc(p.x + 6, p.y + 10, R, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = color;
  g.strokeStyle = "#0d0720";
  g.lineWidth = 6;
  g.beginPath();
  g.arc(p.x, p.y, R, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = avatar !== null ? AVATARS[avatar]?.color ?? "#fff8ec" : "#fff8ec";
  g.beginPath();
  g.arc(p.x, p.y, R * 0.62, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  if (avatar !== null) {
    g.font = `${R * 0.8}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(AVATARS[avatar]?.emoji ?? "", p.x, p.y + 3);
  }
  if (frozen) {
    g.fillStyle = "rgba(105,192,255,0.55)";
    g.beginPath();
    g.arc(p.x, p.y, R, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#0d0720";
    g.font = `${R}px ${EMOJI_FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("❄️", p.x, p.y + 3);
  }
}

function drawPuck(g: CanvasRenderingContext2D, p: Vec, fire: boolean, now: number) {
  if (fire) {
    g.fillStyle = "rgba(255,122,69,0.45)";
    g.beginPath();
    g.arc(p.x, p.y, PR * (1.55 + Math.sin(now / 60) * 0.12), 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "rgba(13,7,32,0.25)";
  g.beginPath();
  g.arc(p.x + 4, p.y + 7, PR, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#1b1035";
  g.beginPath();
  g.arc(p.x, p.y, PR, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = fire ? "#ff4d4f" : "#ffc53d";
  g.lineWidth = 5;
  g.beginPath();
  g.arc(p.x, p.y, PR * 0.6, 0, Math.PI * 2);
  g.stroke();
}
