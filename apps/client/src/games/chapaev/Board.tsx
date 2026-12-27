import { useEffect, useRef, type CSSProperties } from "react";
import type { Room } from "@colyseus/sdk";
import {
  BOARD,
  BOARD_PAD,
  CHAPAEV_BALL,
  CHAPAEV_FX,
  GameMsg,
  boardBounds,
  chapaevCannon,
  chapaevSeatOf,
  chapaevRowDist,
  discRadius,
  discSpeed,
  getChapaevArena,
  travel,
  type ChapaevArenaId,
  type ChapaevDisc,
  type ChapaevPublic,
  type ChapaevSeat,
  type ChapaevTrack,
} from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stageDpr } from "../../lib/stage";
import { FONT, SLAB, paintAim, paintBall, paintBoard, paintCannon, paintCarousel, paintCracks, paintCrate, paintDisc, paintPickup, paintPlank, paintText, paintWind, seatColor, star, type DiscPaint, type G } from "./paint";

export { seatColor };

const S = BOARD.size;
const C = S / 2;
const FULL = S + BOARD_PAD * 2;
const CELL = S / BOARD.cells;
/** Скільки мс шашка падає в яму */
const FALL_MS = 420;
const CRUMBLE_MS = 1300;

interface Playing {
  track: ChapaevTrack;
  startedAt: number;
  hit: number;
  boom: number;
  taken: Set<number>;
  fell: Set<number>;
}
interface Spark {
  x: number;
  y: number;
  at: number;
  power: number;
  seed: number;
}
interface Popup {
  x: number;
  y: number;
  at: number;
  text: string;
  color: string;
}

export interface BoardProps {
  room: Room;
  g: ChapaevPublic;
  names: Record<string, string>;
  dim?: boolean;
}

/** Чиї шашки */
export const seatName = (seat: ChapaevSeat | undefined, byId: Map<string, { name: string }>) => byId.get(seat?.id ?? "")?.name ?? "";

/** Номери шашок гравця — як на його телефоні: за порядком у раунді, від 1 */
export function discLabels(discs: ChapaevDisc[]): string[] {
  const seen: Record<string, number> = {};
  return discs.map((d) => String((seen[d.owner] = (seen[d.owner] ?? 0) + 1)));
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Дошка на ТВ: між ударами — стан гри, під час удару — траєкторія від сервера */
export function BoardCanvas(props: BoardProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  current.current = props;
  const playing = useRef<Playing | null>(null);

  useEffect(() => {
    const off = props.room.onMessage(GameMsg.Frame, (track: ChapaevTrack) => {
      if (!track || !Array.isArray(track.frames)) return;
      playing.current = { track, startedAt: performance.now(), hit: 0, boom: 0, taken: new Set(), fell: new Set() };
      if (track.balls.length) sfx.cannon();
      else sfx.whoosh();
      (window as unknown as { __chapaev?: number }).__chapaev = track.shot;
    });
    return () => off();
  }, [props.room]);

  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext("2d")!;
    const still = calm();
    let raf = 0;
    /** Намальована заздалегідь дошка: перемальовуємо лише нову */
    const layers = new Map<string, HTMLCanvasElement>();
    let layerSize = 0;
    const layer = (key: string, paint: (g: G) => void) => {
      let c = layers.get(key);
      if (!c) {
        c = document.createElement("canvas");
        c.width = c.height = el.width;
        const q = c.getContext("2d")!;
        const k = el.width / FULL;
        q.setTransform(k, 0, 0, k, BOARD_PAD * k, BOARD_PAD * k);
        paint(q);
        layers.set(key, c);
      }
      return c;
    };
    const put = (c: HTMLCanvasElement) => g.drawImage(c, -BOARD_PAD, -BOARD_PAD, FULL, FULL);

    let round = -1;
    let ring = 0;
    let crumble: { from: number; at: number; discs: ChapaevDisc[] } | null = null;
    /** Коли шашка з'явилась на дошці */
    let born: number[] = [];
    let before: ChapaevDisc[] = [];
    let shake = 0;
    let sparks: Spark[] = [];
    let booms: { x: number; y: number; at: number }[] = [];
    let popups: Popup[] = [];

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = stageDpr();
      const px = Math.round(el.clientWidth * dpr);
      if (!px) return;
      if (el.width !== px) el.width = el.height = px;
      if (layerSize !== px) {
        layers.clear();
        layerSize = px;
      }
      const { g: pub, names, dim } = current.current;
      const now = performance.now();
      const k = px / FULL;
      shake *= 0.88;
      const sx = still ? 0 : (Math.random() - 0.5) * shake;
      const sy = still ? 0 : (Math.random() - 0.5) * shake;
      g.setTransform(k, 0, 0, k, (BOARD_PAD + sx) * k, (BOARD_PAD + sy) * k);
      g.clearRect(-FULL, -FULL, FULL * 3, FULL * 3);

      const arenaId: ChapaevArenaId = pub.round?.arena ?? "yard";
      const arena = getChapaevArena(arenaId);
      const p = playing.current;

      // Новий раунд: шашки сиплються на дошку одна за одною
      if (round !== (pub.round?.number ?? 0)) {
        round = pub.round?.number ?? 0;
        ring = pub.ring;
        crumble = null;
        born = pub.discs.map((_, i) => now + 150 + i * 28);
        before = pub.discs;
        if (pub.discs.length && pub.phase === "roundIntro") pub.discs.forEach((_, i) => i % 3 === 0 && setTimeout(() => sfx.puck(0.25), 200 + i * 28));
      }
      if (pub.ring > ring && !p) {
        crumble = { from: ring, at: now, discs: before.filter((d) => d.alive && !pub.discs[d.id]?.alive) };
        ring = pub.ring;
        sfx.crack();
        shake = 22;
      }
      if (crumble && now - crumble.at > CRUMBLE_MS) crumble = null;
      if (!p) {
        // Підкріплення: шашка повернулась
        for (const d of pub.discs) if (d.alive && before[d.id] && !before[d.id].alive) born[d.id] = now;
        before = pub.discs;
      }

      put(layer("crate", (q) => paintCrate(q, BOARD_PAD)));
      if (crumble) paintFallingRing(g, layer(`${arenaId}-${crumble.from}`, (q) => paintBoard(q, arena, crumble!.from)), crumble.from, (now - crumble.at) / CRUMBLE_MS);
      put(layer(`${arenaId}-${ring}`, (q) => paintBoard(q, arena, ring)));

      // Час усередині траєкторії
      let fi = 0;
      let total = 0;
      if (p) {
        total = p.track.frames.length - 1;
        fi = (now - p.startedAt) / p.track.step;
        if (fi > total + FALL_MS / p.track.step) {
          playing.current = null;
          // Кого збито — вже не «повернулись» і не «впали з рядом»
          before = pub.discs;
        }
      }
      const live = playing.current;

      // Карусель: наприкінці удару круг повертається
      let turnBack = 0;
      if (live?.track.spinFrom !== undefined) {
        const t = Math.max(0, Math.min(1, (fi - live.track.spinFrom) / (total - live.track.spinFrom)));
        turnBack = CHAPAEV_FX.spin * (1 - t * t * (3 - 2 * t));
      }
      if (arena.spin) {
        const wheel = layer("wheel", (q) => paintCarousel(q, arena));
        const { min, max } = boardBounds(ring);
        g.save();
        g.beginPath();
        g.rect(min, min, max - min, max - min);
        g.clip();
        g.translate(C, C);
        g.rotate(pub.spin - turnBack);
        g.translate(-C, -C);
        put(wheel);
        g.restore();
      }

      const pulse = 0.5 + 0.5 * Math.sin(now / 180);
      if (pub.cracked) paintCracks(g, ring, pulse);

      // Знахідки
      const shown = live ? live.track.pickups : pub.pickups;
      for (const o of shown) {
        if (live) {
          const t = live.track.taken.find(([, id]) => id === o.id);
          if (t && fi >= t[0]) {
            if (!live.taken.has(o.id)) {
              live.taken.add(o.id);
              sfx.pickup();
              sparks.push({ x: o.x, y: o.y, at: now, power: 0.8, seed: o.id });
            }
            continue;
          }
        }
        const back = live && arena.spin && Math.hypot(o.x - C, o.y - C) < arena.spin ? CHAPAEV_FX.spin - turnBack : 0;
        const at = back && fi >= live!.track.spinFrom! ? rotate(o, back) : o;
        paintPickup(g, o.kind, at.x, at.y, still ? 0 : now);
      }

      const seatOf = new Map(pub.seats.map((s) => [s.id, s]));
      const labels = discLabels(pub.discs);
      const look = (d: ChapaevDisc): DiscPaint => ({ color: seatColor(seatOf.get(d.owner)), kind: d.kind, armor: d.armor, bomb: d.bomb, label: labels[d.id] });

      if (crumble) {
        const t = (now - crumble.at) / 700;
        if (t < 1) for (const d of crumble.discs) paintDisc(g, d.x, d.y + t * 24, { ...look(d), scale: 1 - t * 0.75, alpha: 1 - t });
      }

      if (live) {
        // Звуки й іскри — саме тоді, коли їх видно
        const { track } = live;
        while (live.hit < track.hits.length && track.hits[live.hit][0] <= fi) {
          const [, power, x, y] = track.hits[live.hit++];
          sfx.puck(0.25 + power);
          if (power > 0.12) sparks.push({ x, y, at: now, power, seed: live.hit });
          shake = Math.min(16, shake + power * 9);
        }
        while (live.boom < track.booms.length && track.booms[live.boom][0] <= fi) {
          const [, x, y] = track.booms[live.boom++];
          booms.push({ x, y, at: now });
          sfx.boom();
          shake = 34;
        }
        const a = Math.min(total, Math.floor(fi));
        const b = Math.min(total, a + 1);
        const u = Math.min(1, fi - a);
        const point = (i: number, f = a, to = b, w = u) => ({
          x: lerp(track.frames[f][i * 2], track.frames[to][i * 2], w),
          y: lerp(track.frames[f][i * 2 + 1], track.frames[to][i * 2 + 1], w),
        });
        const n = pub.discs.length;
        const bodies = track.frames[0].length / 2;
        const spinning = track.spinFrom !== undefined && fi >= track.spinFrom;
        // Сліди швидких шашок
        if (!spinning)
          for (let i = 0; i < bodies; i++) {
            if (a < 1 || (track.out[i] >= 0 && fi > track.out[i])) continue;
            const tail = Math.max(0, a - 5);
            const q = point(i);
            const w = point(i, tail, tail, 0);
            if (Math.hypot(q.x - w.x, q.y - w.y) < 60) continue;
            const color = i < n ? seatColor(seatOf.get(pub.discs[i].owner)) : seatColor(seatOf.get(track.balls[i - n]));
            const fade = g.createLinearGradient(w.x, w.y, q.x, q.y);
            fade.addColorStop(0, "rgba(255,255,255,0)");
            fade.addColorStop(1, color);
            g.strokeStyle = fade;
            g.globalAlpha = 0.6;
            g.lineCap = "round";
            g.lineWidth = i < n ? 44 : 34;
            g.beginPath();
            for (let f = tail; f <= a; f++) g.lineTo(track.frames[f][i * 2], track.frames[f][i * 2 + 1]);
            g.lineTo(q.x, q.y);
            g.stroke();
            g.globalAlpha = 1;
          }
        for (let i = 0; i < bodies; i++) {
          const d = pub.discs[i];
          const outAt = track.out[i];
          // Збиту ще до цього удару не малюємо
          if (i < n && outAt < 0 && !before[i]?.alive) continue;
          let at = point(i);
          let scale = 1;
          let alpha = 1;
          if (outAt >= 0 && fi >= outAt) {
            const from = point(i, outAt, outAt, 0);
            if (!live.fell.has(i)) {
              live.fell.add(i);
              const fall = track.falls.find(([id]) => id === i);
              if (i < n) {
                sfx.plop();
                shake = Math.min(20, shake + 6);
                const x = Math.max(90, Math.min(S - 90, from.x));
                let y = Math.max(60, Math.min(S - 40, from.y));
                // Написи не налазять один на одного. Бік обираємо раз: інакше біля середини напис стрибав би туди-сюди без кінця
                const dodge = y < C ? 54 : -54;
                while (popups.some((q) => now - q.at < 1200 && Math.abs(q.x - x) < 150 && Math.abs(q.y - y) < 52)) y += dodge;
                popups.push(fall && fall[1] ? { x, y, at: now, text: `+${fall[2]}`, color: seatColor(seatOf.get(fall[1])) } : { x, y, at: now, text: "ой", color: "#fff8ec" });
              }
            }
            const t = ((fi - outAt) * track.step) / FALL_MS;
            if (t >= 1) continue;
            // Летить за інерцією зовсім трохи й провалюється в яму
            const prev = point(i, Math.max(0, outAt - 1), Math.max(0, outAt - 1), 0);
            const len = Math.hypot(from.x - prev.x, from.y - prev.y) || 1;
            const go = Math.min(44, len) * (1 - (1 - t) ** 2);
            at = { x: from.x + ((from.x - prev.x) / len) * go, y: from.y + ((from.y - prev.y) / len) * go + t * 14 };
            scale = 1 - t * 0.7;
            alpha = 1 - t * t;
          }
          if (i < n) paintDisc(g, at.x, at.y, { ...look(d), scale, alpha }, now);
          else {
            // Ядро, що спинилось, розсипається
            const melt = Math.max(0, Math.min(1, (fi - total) / (FALL_MS / track.step)));
            paintBall(g, at.x, at.y, CHAPAEV_BALL.r, seatColor(seatOf.get(track.balls[i - n])), scale * (1 - melt));
          }
        }
      } else {
        const mine = pub.phase === "aim" && chapaevSeatOf(pub.seats, pub.turn)?.id;
        for (const d of pub.discs) {
          if (!d.alive) continue;
          const t = Math.max(0, Math.min(1, (now - (born[d.id] ?? 0)) / 320));
          if (!t) continue;
          const drop = still ? 1 : 1 + (1 - t) ** 2 * 1.4;
          if (mine === d.owner) {
            g.globalAlpha = 0.3 + pulse * 0.35;
            g.fillStyle = seatColor(seatOf.get(d.owner));
            g.beginPath();
            g.arc(d.x, d.y, discRadius(d) + 13, 0, 7);
            g.fill();
            g.globalAlpha = 1;
          }
          paintDisc(g, d.x, d.y, { ...look(d), scale: drop, alpha: t }, now);
        }
      }

      // Гармати вибулих — на помості впритул до дошки
      if (pub.mode === "all" && (pub.phase === "aim" || pub.phase === "rolling" || pub.phase === "result" || pub.phase === "crumble"))
        for (const s of pub.seats) {
          if (s.discs) continue;
          const at = chapaevCannon(s.home, ring);
          const rim = chapaevCannon(s.home, 0);
          const aim = pub.aims[s.id];
          const angle = aim ? Math.atan2(aim.dy, aim.dx) : s.home + Math.PI;
          const [cx, cy] = [Math.cos(s.home), Math.sin(s.home)];
          if (ring) paintPlank(g, at.x + cx * 62, at.y + cy * 62, s.home, Math.hypot(rim.x - at.x, rim.y - at.y) - 6);
          paintCannon(g, at.x + cx * 56, at.y + cy * 56, angle, seatColor(s), 0.92);
        }

      // Приціли — всі видно на екрані
      if (!live && pub.phase === "aim")
        for (const [who, aim] of Object.entries(pub.aims)) {
          const s = chapaevSeatOf(pub.seats, who);
          if (!s) continue;
          const d = pub.discs[aim.disc];
          const from = d ?? chapaevCannon(s.home, ring);
          const r = d ? discRadius(d) : CHAPAEV_BALL.r;
          const way = travel(d ? discSpeed(d) : CHAPAEV_BALL.speed, aim.power, arena.friction);
          paintAim(g, from.x, from.y, r, aim.dx, aim.dy, Math.min(430, way * 0.55), seatColor(s), pub.ready.includes(who), still ? 0 : now);
        }

      if (pub.wind && !still && (pub.phase === "aim" || live)) paintWind(g, pub.wind, now);

      sparks = sparks.filter((q) => now - q.at < 420);
      for (const q of sparks) paintSpark(g, q, (now - q.at) / 420);
      booms = booms.filter((q) => now - q.at < 650);
      for (const q of booms) paintBoom(g, q.x, q.y, (now - q.at) / 650);
      popups = popups.filter((q) => now - q.at < 1500);
      for (const q of popups) {
        const t = (now - q.at) / 1500;
        g.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
        paintText(g, q.text, q.x, q.y - 40 * t, 50 * Math.min(1, 0.4 + t * 6), q.color);
        g.globalAlpha = 1;
      }

      // Хто де стоїть — на початку раунду
      if (pub.phase === "roundIntro" || (pub.phase === "aim" && pub.last === null && ring === 0))
        for (const s of pub.seats) {
          if (pub.aims[s.id]) continue;
          // У «Класиці» ряд стоїть на самому краю — підпис перед ним
          const classic = pub.mode === "classic";
          // Компанією підписи опинились би під карткою раунду — покажемо, коли вона зникне
          if (classic && !pub.round?.duo && pub.phase === "roundIntro") continue;
          const own = pub.discs.filter((d) => d.owner === s.id).length;
          const size = classic && pub.seats.length < 4 ? 44 : 32;
          const name = names[s.id] ?? "";
          g.font = `900 ${size}px ${FONT}`;
          // Збоку підпис відсуваємо на пів своєї ширини, щоб не ліг на шашки
          const gap = pub.seats.length > 3 ? 58 + size * 0.8 * Math.abs(Math.sin(s.home)) + (g.measureText(name).width / 2) * Math.abs(Math.cos(s.home)) : pub.round?.duo ? 100 : 128;
          const r = chapaevRowDist(pub.seats.length, own, s.home, s.rank) - gap;
          const y = C + Math.sin(s.home) * (classic ? r : pub.round?.duo ? 440 : 448);
          const x = C + Math.cos(s.home) * (classic ? r : 405);
          paintText(g, name, x, y, size, seatColor(s));
        }

      if (dim) {
        g.setTransform(k, 0, 0, k, BOARD_PAD * k, BOARD_PAD * k);
        g.fillStyle = "rgba(13,7,32,0.6)";
        g.beginPath();
        g.roundRect(-BOARD_PAD + 3, -BOARD_PAD + 3, FULL - 6, FULL - 6, 34);
        g.fill();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={canvas} className="block h-full w-full" data-testid="board" data-alb="chapaev-board" />;
}

const rotate = (o: { x: number; y: number }, a: number) => ({
  x: C + (o.x - C) * Math.cos(a) - (o.y - C) * Math.sin(a),
  y: C + (o.x - C) * Math.sin(a) + (o.y - C) * Math.cos(a),
});

/** Крайній ряд падає клітинка за клітинкою */
function paintFallingRing(g: G, board: HTMLCanvasElement, from: number, t: number) {
  const k = board.width / FULL;
  const last = BOARD.cells - 1 - from;
  for (let r = from; r <= last; r++)
    for (let c = from; c <= last; c++) {
      if (r !== from && c !== from && r !== last && c !== last) continue;
      const delay = (((r * 5 + c * 3) % 9) / 9) * 0.45;
      const u = Math.max(0, Math.min(1, (t - delay) / 0.55));
      if (u >= 1) continue;
      const h = CELL + (r === last ? SLAB : 0);
      g.save();
      g.globalAlpha = 1 - u * u;
      g.translate((c + 0.5) * CELL, (r + 0.5) * CELL + u * 30);
      g.rotate(((r + c) % 2 ? 1 : -1) * u * 0.5);
      g.scale(1 - u * 0.65, 1 - u * 0.65);
      g.drawImage(board, (c * CELL + BOARD_PAD) * k, (r * CELL + BOARD_PAD) * k, CELL * k, h * k, -CELL / 2, -CELL / 2, CELL, h);
      g.restore();
    }
}

function paintSpark(g: G, q: Spark, t: number) {
  g.save();
  g.globalAlpha = 1 - t;
  g.strokeStyle = "#ffffff";
  g.lineWidth = 7 * (1 - t);
  g.beginPath();
  g.arc(q.x, q.y, 12 + t * (30 + q.power * 80), 0, 7);
  g.stroke();
  const n = Math.round(4 + q.power * 8);
  for (let i = 0; i < n; i++) {
    const a = q.seed * 1.7 + (i * Math.PI * 2) / n;
    const d = (20 + q.power * 110) * (1 - (1 - t) ** 2) * (0.6 + ((i * 7) % 5) / 8);
    star(g, q.x + Math.cos(a) * d, q.y + Math.sin(a) * d, 9 * (1 - t) + 2, i % 2 ? "#ffd666" : "#ffffff", 4);
  }
  g.restore();
}

function paintBoom(g: G, x: number, y: number, t: number) {
  const r = CHAPAEV_FX.blastR * (1 - (1 - t) ** 3);
  g.save();
  g.globalAlpha = (1 - t) * 0.95;
  star(g, x, y, r, "#ff6a2a", 13);
  star(g, x, y, r * 0.72, "#ffc53d", 11);
  star(g, x, y, r * 0.42, "#fffbe6", 9);
  g.strokeStyle = "#ffffff";
  g.lineWidth = 12 * (1 - t);
  g.beginPath();
  g.arc(x, y, r * 1.05, 0, 7);
  g.stroke();
  g.restore();
}

/** Маленький малюнок на власному канвасі: шашка, знахідка, сценка для пояснення */
export function Sketch({ w, h, paint, animated, dep = "", className = "", style }: { w: number; h: number; paint: (g: G, now: number) => void; animated?: boolean; /** Змінилось — перемалювати */ dep?: string; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fn = useRef(paint);
  fn.current = paint;
  useEffect(() => {
    const el = ref.current!;
    const g = el.getContext("2d")!;
    const dpr = Math.min(3, (window.devicePixelRatio || 1) * 1.5);
    el.width = w * dpr;
    el.height = h * dpr;
    let raf = 0;
    const go = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      fn.current(g, performance.now());
      if (animated && !calm()) raf = requestAnimationFrame(go);
    };
    go();
    // Шрифт цифр міг ще не завантажитись
    void document.fonts?.ready.then(() => !animated && go());
    return () => cancelAnimationFrame(raf);
  }, [w, h, animated, dep]);
  return <canvas ref={ref} aria-hidden className={`block shrink-0 ${className}`} style={{ width: w, height: h, ...style }} />;
}

export function DiscIcon({ size = 40, ...p }: DiscPaint & { size?: number }) {
  return (
    <Sketch
      w={size}
      h={size}
      dep={JSON.stringify(p)}
      paint={(g) => {
        g.scale(size / 116, size / 116);
        paintDisc(g, 55, 60, p);
      }}
    />
  );
}
