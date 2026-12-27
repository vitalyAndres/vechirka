import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, HK_COLORS, HK_EVENT, HOOKS, type HkFrame, type HkOrderId, type HkScene, type HkScenery, type HkThing } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stagePad } from "../../lib/stage";
import { FRONT, INK, PAINT, bounds, label, paintBackdrop, paintBeam, paintHand, paintKg, paintLift, paintNames, paintPit, paintThing, paintZone, setFont, type HandView } from "./draw";

/** Затримка відмальовування: буфер згладжує нерівномірний Wi-Fi */
const RENDER_DELAY = 50;
const H = HOOKS.h;

interface Ev {
  t: number;
  type: number;
  x: number;
  y: number;
  f: number;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  size: number;
  color: string;
}
interface Pop {
  x: number;
  y: number;
  born: number;
  text: string;
  color: string;
}

/** Кадри від сервера, вирівняні за його годинником */
export function useHookFrames(room: Room) {
  const buf = useRef<HkFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<Ev[]>([]);
  useEffect(
    () =>
      room.onMessage(GameMsg.Frame, (f: HkFrame) => {
        const sample = performance.now() - f.t;
        offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
        const list = buf.current;
        if (list.length && (f.t < list[list.length - 1].t || f.r !== list[list.length - 1].r)) list.length = 0;
        list.push(f);
        if (list.length > 40) list.shift();
        for (const [type, x, y, force] of f.e) events.current.push({ t: f.t, type, x: x / 100, y: H - y / 100, f: force });
        (window as unknown as { __hooks?: HkFrame }).__hooks = f;
      }),
    [room],
  );
  return { buf, offset, events };
}

function around(list: HkFrame[], t: number) {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i > 0 && list[i - 1].t > t) i--;
  const b = list[i];
  const a = i > 0 ? list[i - 1] : b;
  if (a === b || t >= b.t) return { a: b, b, k: 0 };
  return { a, b, k: Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))) };
}
/** Нерухоме, але живе: малюємо щокадру, а не раз у тло */
const ALIVE = new Set(["bath", "sunny"]);

/** Чим замовлення озивається на помилку */
const OOPS: Partial<Record<HkOrderId, string>> = {
  ferry: "З'їдять!",
  cake: "Більший на менший?!",
  photo: "Не те місце!",
  sign: "Не те слово!",
  bells: "Не той дзвін!",
  glass: "Дзень!",
  well: "Губка п'є воду!",
  gears: "Не той розмір!",
  pack: "Випало!",
};

/** Чия вага написана на боці */
const KG = new Set(["kettle", "pillow", "nail", "iron", "bear", "brick", "cake", "books"]);

/** Що бачить пензель крім місця: лампа світиться, у глечику літри, шестерня крутиться… */
function valueOf(order: HkOrderId | null, things: HkThing[], x: number[] | undefined): (t: HkThing) => number | undefined {
  if (!x) return () => undefined;
  const nth = (look: string) => new Map(things.filter((t) => t.look === look).map((t, i) => [t.id, i]));
  const bits = (look: string, mask: number) => {
    const ids = nth(look);
    return (t: HkThing) => (ids.has(t.id) ? (mask >> ids.get(t.id)!) & 1 : undefined);
  };
  switch (order) {
    case "lamps": {
      const ids = nth("lamp");
      return (t) => x[ids.get(t.id) ?? -1];
    }
    case "bells": {
      const ids = nth("bell");
      return (t) => (ids.get(t.id) === x[0] ? 1 : 0);
    }
    case "jugs": {
      const ids = nth("jug");
      return (t) => (ids.has(t.id) ? x[1 + ids.get(t.id)!] : undefined);
    }
    case "pipes": {
      const wet = new Set(x.slice(1));
      return (t) => (t.look === "bath" ? x[0] : wet.has(t.id) ? 1 : 0);
    }
    case "gears": {
      const at = new Map(x.map((id, i) => [id, i]));
      return (t) => {
        const i = at.get(t.id);
        return i === undefined ? 0 : ((i % 2 ? -1 : 1) * 2.4) / bounds(t.shapes).w;
      };
    }
    case "doors": {
      const [a, b] = [bits("gate", x[0]), bits("lever", x[1])];
      return (t) => a(t) ?? b(t);
    }
    case "laser":
    case "glass":
    case "ferry":
      return () => x[0];
    default:
      return () => undefined;
  }
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

interface Props {
  room: Room;
  scene: HkScene | null;
  order: HkOrderId | null;
  scenery: HkScenery;
  hands: { name: string; color: number }[];
  pairs: [number, number][];
  windy?: boolean;
  /** Притемнити (поверх — картка) */
  dim?: boolean;
}

export function HooksCanvas({ room, ...rest }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const { buf, offset, events } = useHookFrames(room);
  const props = useRef(rest);
  props.current = rest;

  useEffect(() => {
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    setFont(getComputedStyle(cv).getPropertyValue("--font-display"));
    let pad = { top: 0, bottom: 0 };
    const measure = () => {
      const r = box.current!.getBoundingClientRect();
      pad = stagePad(box.current!);
      const s = Math.min(r.width / HOOKS.w, (r.height - pad.top) / H);
      Object.assign(field.current!.style, { left: `${(r.width - HOOKS.w * s) / 2}px`, top: `${r.height - H * s}px`, width: `${HOOKS.w * s}px`, height: `${H * s}px` });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box.current!);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let back: { key: string; img: HTMLCanvasElement } | null = null;
    const bits: Bit[] = [];
    const pops: Pop[] = [];
    const last = new Map<number, { x: number; vx: number }>();
    /** Слід останнього кавуна — щоб було видно, куди докинули */
    let trail: { x: number; y: number }[] = [];
    let flying = false;
    let shakeUntil = 0;
    let soundAt = 0;

    const spray = (e: Ev, n: number, colors: string[], v: number, size: number, up = 0) => {
      const now = performance.now();
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = v * (0.3 + Math.random() * 0.7);
        bits.push({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, born: now, life: 420 + Math.random() * 480, size: size * (0.5 + Math.random() * 0.7), color: colors[i % colors.length] });
      }
    };
    const play = (e: Ev) => {
      const now = performance.now();
      switch (e.type) {
        case HK_EVENT.grab:
          sfx.clank();
          spray(e, 5, ["#fff"], 3, 0.1);
          break;
        case HK_EVENT.drop:
          if (now - soundAt > 60) sfx.pop();
          break;
        case HK_EVENT.slip:
          sfx.boing();
          pops.push({ x: e.x, y: e.y, born: now, text: "Вислизнуло!", color: "#ffd23f" });
          break;
        case HK_EVENT.thud:
          if (now - soundAt > 70) (e.f > 60 ? sfx.boom : sfx.wall)();
          soundAt = now;
          spray(e, 3 + e.f / 12, ["#e8dcc8", "#c9b79a"], 2 + e.f / 16, 0.16);
          if (e.f > 55) shakeUntil = now + 260;
          break;
        case HK_EVENT.good:
          sfx.pickup();
          pops.push({ x: e.x, y: e.y, born: now, text: "Є!", color: "#7dff9a" });
          spray(e, 14, ["#ffd23f", "#7dff9a", "#fff"], 6, 0.16, 2);
          break;
        case HK_EVENT.bad:
          sfx.boing();
          pops.push({ x: e.x, y: e.y - 1, born: now, text: OOPS[props.current.order!] ?? "Тьху!", color: "#ff8f9a" });
          break;
        case HK_EVENT.splash:
          sfx.splash();
          spray(e, 16, ["#dff3ff", "#7fc4f5", "#3aa0ff"], 5, 0.17, 4);
          break;
        case HK_EVENT.zap:
          if (e.f > 60) sfx.shieldHit();
          else if (now - soundAt > 300) sfx.ricochet();
          spray(e, e.f > 60 ? 10 : 4, ["#fff6a8", "#7fe0ff"], 5, 0.1);
          break;
        case HK_EVENT.shot:
          sfx.whoosh();
          sfx.boing();
          break;
        case HK_EVENT.bell:
          sfx.chime(e.f);
          spray(e, 6, ["#ffd23f", "#fff"], 4, 0.12);
          break;
        case HK_EVENT.pour:
          sfx.splash();
          spray(e, 12, ["#dff3ff", "#7fc4f5", "#3aa0ff"], 3, 0.15, 1);
          break;
        case HK_EVENT.bleat:
          pops.push({ x: e.x, y: e.y - 0.8, born: now, text: "Бе-е-е!", color: "#fff" });
          break;
      }
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { scene, order, scenery, hands, pairs, windy, dim } = props.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.round(cv.clientWidth * dpr);
      const ch = Math.round(cv.clientHeight * dpr);
      if (!cw || !ch) return;
      if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw;
        cv.height = ch;
      }
      const scale = Math.min(cw / HOOKS.w, (ch - pad.top * dpr) / H);
      // Поле стоїть на нижньому краю екрана, двір навколо — ширший
      const ox = (cw - HOOKS.w * scale) / 2;
      const oy = ch - H * scale;
      const x0 = -ox / scale;
      const x1 = HOOKS.w - x0;
      const y0 = -oy / scale;
      const now = performance.now();
      const things = scene?.things ?? [];

      // Тло й нерухоме — раз на сцену
      const key = `${cw}x${ch}:${scenery}:${order}:${things.filter((t) => t.at).map((t) => t.id).join()}`;
      if (back?.key !== key) {
        const img = document.createElement("canvas");
        img.width = cw;
        img.height = ch;
        const b = img.getContext("2d")!;
        b.setTransform(scale, 0, 0, scale, ox, oy);
        paintBackdrop(b, scenery, x0, x1, y0, H);
        if (order === "sheep" || order === "ferry") {
          const banks = things.filter((t) => t.look === "cliff" && t.at).map((t) => bounds(t.shapes).h / 2 + t.at![1]);
          if (banks.length) paintPit(b, x0, x1, Math.max(...banks));
        }
        for (const t of things) if (t.at && t.look !== "floor" && !ALIVE.has(t.look)) paintThing(b, t, ...t.at, 0);
        back = { key, img };
        trail = [];
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(back.img, 0, 0);
      const jolt = !calm && now < shakeUntil ? ((shakeUntil - now) / 260) * 0.14 : 0;
      g.setTransform(scale, 0, 0, scale, ox + Math.sin(now / 13) * jolt * scale, oy + Math.cos(now / 11) * jolt * scale);

      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      while (events.current.length && events.current[0].t <= t) {
        const e = events.current.shift()!;
        if (t - e.t < 500) play(e);
      }
      const fr = around(buf.current, t);
      const x = fr?.b.x;
      const value = valueOf(order, things, x);
      const zones = scene?.zones ?? [];
      for (const z of zones) if (z.kind !== "water") paintZone(g, z, now);

      if (fr) {
        const { a, b, k } = fr;
        const prev = new Map<number, number>();
        for (let i = 0; i < a.o.length; i += 4) prev.set(a.o[i], i);
        const at = new Map<number, [number, number, number]>();
        for (let i = 0; i < b.o.length; i += 4) {
          const id = b.o[i];
          const j = prev.get(id);
          let [px, py, pa] = [b.o[i + 1], b.o[i + 2], b.o[i + 3]];
          if (j !== undefined && Math.hypot(a.o[j + 1] - px, a.o[j + 2] - py) < 300) {
            px = lerp(a.o[j + 1], px, k);
            py = lerp(a.o[j + 2], py, k);
            pa = lerp(a.o[j + 3], pa, k);
          }
          at.set(id, [px / 100, py / 100, pa / 100]);
        }
        const byLook = (look: string) => things.find((s) => s.look === look);
        const live = (s: HkThing | undefined) => (s ? at.get(s.id) : undefined);

        // Ланцюг кулі
        const ball = live(byLook("ball"));
        if (ball && x) {
          const [ax, ay] = [x[0] / 100, H - x[1] / 100];
          const [bx, by] = [ball[0], H - ball[1] - 1.5];
          const n = 22;
          for (let i = 0; i <= n; i++) {
            g.beginPath();
            g.ellipse(lerp(ax, bx, i / n), lerp(ay, by, i / n), i % 2 ? 0.12 : 0.2, 0.3, Math.atan2(by - ay, bx - ax) + Math.PI / 2, 0, Math.PI * 2);
            g.strokeStyle = i % 2 ? INK : "#7d8597";
            g.lineWidth = 0.12;
            g.stroke();
          }
        }
        // Гумка рогатки: задня — за кавуном
        const melon = live(byLook("melon"));
        const band = (side: number) => {
          if (!x || !melon) return;
          const fx = x[1] / 100 + side * 1.05;
          const fy = H - x[2] / 100 + 0.62;
          g.beginPath();
          g.moveTo(fx, fy);
          if (x[0]) g.lineTo(melon[0] - 0.3, H - melon[1] + side * 0.4);
          else g.quadraticCurveTo(x[1] / 100, fy + 0.9, x[1] / 100 - side * 1.05, fy);
          g.strokeStyle = INK;
          g.lineWidth = 0.34;
          g.lineCap = "round";
          g.stroke();
          g.strokeStyle = "#ff8a2b";
          g.lineWidth = 0.16;
          g.stroke();
        };
        if (order === "sling" && x) {
          if (!x[0] && melon) {
            if (!flying) trail = [];
            flying = true;
            const p = trail[trail.length - 1];
            if (!p || Math.hypot(p.x - melon[0], p.y - (H - melon[1])) > 0.7) trail.push({ x: melon[0], y: H - melon[1] });
          } else flying = false;
          g.fillStyle = "rgba(255,255,255,.75)";
          for (const p of trail) {
            g.beginPath();
            g.arc(p.x, p.y, 0.13, 0, Math.PI * 2);
            g.fill();
          }
          band(1);
        }
        // Струм біжить по металу
        if (order === "wire" && x) {
          const on = new Set(x.slice(1));
          for (const s of things) {
            const p = on.has(s.id) && at.get(s.id);
            if (!p) continue;
            g.save();
            g.translate(p[0], H - p[1]);
            g.rotate(-p[2]);
            g.globalAlpha = 0.55 + Math.sin(now / 60) * 0.25;
            g.strokeStyle = x[0] === 2 ? "#fff6a8" : "#7fe0ff";
            g.lineWidth = 0.75;
            g.lineCap = "round";
            g.beginPath();
            g.moveTo(-2.4, 0);
            g.lineTo(2.4, 0);
            g.stroke();
            g.restore();
          }
        }

        if (order === "lift" && x) paintLift(g, x, now);
        if (order === "laser" && x) paintBeam(g, x, now);
        for (const s of things) if (s.at && ALIVE.has(s.look)) paintThing(g, s, ...s.at, now, PAINT, value(s));

        const order2 = [...things].sort((p, q) => rank(p) - rank(q));
        for (const s of order2) {
          const p = at.get(s.id);
          if (p) paintThing(g, s, ...p, now, PAINT, value(s));
        }
        for (const s of order2) {
          const p = s.at ?? at.get(s.id);
          if (p && FRONT[s.look]) paintThing(g, s, ...p, now, FRONT);
          if (p && s.label && KG.has(s.look)) paintKg(g, s, p[0], p[1]);
        }
        if (order === "sling") band(-1);
        for (const z of zones) if (z.kind === "water") paintZone(g, z, now, order === "well" && x ? x[0] / 100 : undefined);
        if (order === "wire") lamp(g, things, x?.[0] ?? 0, now);
        if (order === "scales" && x) {
          const beam = live(byLook("beam"));
          if (beam)
            for (const s of [-1, 1]) {
              const px = beam[0] + Math.cos(beam[2]) * 7 * s;
              const py = H - beam[1] - Math.sin(beam[2]) * 7 * s + 1.15;
              const even = x[0] === x[1] && x[0] > 0;
              label(g, `${x[s < 0 ? 0 : 1]} кг`, px, py, 0.95, even ? "#7dff9a" : "#ffd23f");
            }
        }

        // Шнурки між зв'язаними
        const pos = b.h.map((hb, i) => {
          const ha = a.h[i] ?? hb;
          return { x: lerp(ha[0], hb[0], k) / 100, y: lerp(ha[1], hb[1], k) / 100, gx: lerp(ha[3], hb[3], k) / 100, gy: lerp(ha[4], hb[4], k) / 100, state: hb[2], strain: hb[5] / 100 };
        });
        for (const [i, j] of pairs) {
          const [p, q] = [pos[i], pos[j]];
          if (!p || !q || p.state === 3 || q.state === 3) continue;
          const slack = Math.max(0, 7 - Math.hypot(p.x - q.x, p.y - q.y));
          g.beginPath();
          g.moveTo(p.gx, H - p.gy - 0.7);
          g.quadraticCurveTo((p.gx + q.gx) / 2, H - (p.gy + q.gy) / 2 + slack * 0.6, q.gx, H - q.gy - 0.7);
          g.strokeStyle = INK;
          g.lineWidth = 0.3;
          g.stroke();
          g.setLineDash([0.4, 0.3]);
          g.strokeStyle = "#ff6fb5";
          g.lineWidth = 0.15;
          g.stroke();
          g.setLineDash([]);
        }
        const views: HandView[] = [];
        pos.forEach((p, i) => {
          if (p.state === 3 || !hands[i]) return;
          const was = last.get(i);
          const vx = was ? lerp(was.vx, (p.x - was.x) * 60, 0.15) : 0;
          last.set(i, { x: p.x, vx });
          views.push({ ...p, vx: calm ? 0 : vx, color: HK_COLORS[hands[i].color], name: hands[i].name });
        });
        for (const v of views) paintHand(g, v, now);
        paintNames(g, views);

        // Бракує рук
        for (const [id, n, need] of b.g ?? []) {
          const p = at.get(id);
          if (!p) continue;
          const y = Math.max(3.4, H - p[1] - 2.6);
          const text = `${n}/${need} ✋ ${need - n === 1 ? "ще одну руку!" : `ще ${need - n} руки!`}`;
          label(g, text, Math.max(4, Math.min(HOOKS.w - 4, p[0])), y, 0.72 + (calm ? 0 : Math.sin(now / 120) * 0.04), "#ffd23f");
        }
        // Протримати
        if (b.k >= 0) {
          const q = 1 - b.k / 100;
          g.beginPath();
          g.arc(16, 3.4, 1.05, 0, Math.PI * 2);
          g.fillStyle = INK;
          g.fill();
          g.beginPath();
          g.moveTo(16, 3.4);
          g.arc(16, 3.4, 0.86, -Math.PI / 2, -Math.PI / 2 + q * Math.PI * 2);
          g.closePath();
          g.fillStyle = "#7dff9a";
          g.fill();
          label(g, "Тримаємо!", 16, 5.1, 0.7, "#7dff9a");
        }
      }

      if (windy && !calm) {
        g.strokeStyle = "rgba(255,255,255,.4)";
        g.lineWidth = 0.08;
        for (let i = 0; i < 9; i++) {
          const wx = ((now / 60 + i * 47) % 46) - 6;
          const wy = 2 + ((i * 3.3) % 13);
          g.beginPath();
          g.moveTo(wx, wy);
          g.quadraticCurveTo(wx + 1.6, wy - 0.4, wx + 3.2, wy);
          g.stroke();
        }
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const p = bits[i];
        const q = (now - p.born) / p.life;
        if (q >= 1) {
          bits.splice(i, 1);
          continue;
        }
        const s = (now - p.born) / 1000;
        g.globalAlpha = 1 - q;
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(p.x + p.vx * s, p.y + p.vy * s + 6 * s * s, p.size * (1 - q * 0.6), 0, Math.PI * 2);
        g.fill();
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        const q = (now - p.born) / 900;
        if (q >= 1) {
          pops.splice(i, 1);
          continue;
        }
        g.globalAlpha = Math.min(1, (1 - q) * 2);
        label(g, p.text, Math.max(2, Math.min(HOOKS.w - 2, p.x)), Math.max(1.2, p.y - q * 1.6), 0.85, p.color);
      }
      g.globalAlpha = 1;
      if (dim) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.fillStyle = "rgba(20,10,44,.45)";
        g.fillRect(0, 0, cw, ch);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [buf, offset, events]);

  return (
    <div ref={box} className="tv-pad">
      <canvas ref={canvas} data-testid="hooks-arena" />
      <div ref={field} className="pointer-events-none absolute" data-alb="hooks-arena" />
    </div>
  );
}

/** Що позаду, що попереду */
const RANK: Record<string, number> = { bin: -2, bank: -2, gate: -2, boat: -1, motor: -1, clock: -1, drum: -2, beam: -1, hippo: -1, pot: -1, hut: -1, roof: -1 };
const rank = (t: HkThing) => RANK[t.look] ?? 0;

/** Лампа над правою клемою: нуль — темно, іскри — блимає, ланцюг — сяє */
function lamp(g: CanvasRenderingContext2D, things: HkThing[], lit: number, now: number) {
  const t = things.find((s) => s.look === "terminal" && s.tint === 1);
  if (!t?.at) return;
  const x = t.at[0] + 0.5;
  const y = H - t.at[1] - 2.6;
  const on = lit === 2;
  if (on) {
    const gr = g.createRadialGradient(x, y, 0.5, x, y, 7);
    gr.addColorStop(0, "rgba(255,240,150,.85)");
    gr.addColorStop(1, "rgba(255,240,150,0)");
    g.fillStyle = gr;
    g.fillRect(x - 7, y - 7, 14, 14);
  }
  g.beginPath();
  g.rect(x - 0.32, y + 0.95, 0.64, 1.3);
  g.fillStyle = "#7d8597";
  g.strokeStyle = INK;
  g.lineWidth = 0.11;
  g.fill();
  g.stroke();
  g.beginPath();
  g.arc(x, y, 1.05, 0, Math.PI * 2);
  g.fillStyle = on ? "#fff6a8" : lit === 1 && now % 500 < 90 ? "#ffe27a" : "#5b6480";
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(x - 0.35, y + 0.8);
  g.lineTo(x - 0.2, y - 0.1);
  g.lineTo(x, y + 0.2);
  g.lineTo(x + 0.2, y - 0.1);
  g.lineTo(x + 0.35, y + 0.8);
  g.lineWidth = 0.09;
  g.stroke();
}

/** Прогрес із кадрів — кілька разів на секунду, щоб не смикати React щокадру */
export function useProgress(room: Room, round: number) {
  const [v, set] = useState<{ p: number; n?: [number, number] }>({ p: 0 });
  useEffect(() => {
    set({ p: 0 });
    let at = 0;
    return room.onMessage(GameMsg.Frame, (f: HkFrame) => {
      const now = performance.now();
      if (f.r !== round || now - at < 150) return;
      at = now;
      set((o) => (o.p === f.p / 1000 && o.n?.[0] === f.n?.[0] && o.n?.[1] === f.n?.[1] ? o : { p: f.p / 1000, n: f.n }));
    });
  }, [room, round]);
  return v;
}
