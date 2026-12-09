import { useEffect, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, BOARD, CHAPAEV_COLORS, GameMsg, type ChapaevAim, type ChapaevDisc, type ChapaevSeat, type ChapaevTrack } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";

const S = BOARD.size;
const R = BOARD.discR;
const CELL = S / BOARD.cells;
/** Рамка дошки */
export const BOARD_PAD = 46;
/** Скільки мс шашка «падає» за край */
const FALL_MS = 380;

export const seatColor = (seat?: ChapaevSeat) => (seat ? CHAPAEV_COLORS[seat.color % CHAPAEV_COLORS.length] : "#fff8ec");

interface Playing {
  track: ChapaevTrack;
  startedAt: number;
  hitIdx: number;
  fell: Set<number>;
}

export interface BoardProps {
  room: Room;
  discs: ChapaevDisc[];
  seats: ChapaevSeat[];
  avatars: Record<string, number>;
  turn: string | null;
  aim: ChapaevAim | null;
  dim?: boolean;
}

/** Дошка на ТВ: статичні шашки зі стану, під час удару — траєкторія від сервера */
export function BoardCanvas(props: BoardProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  current.current = props;
  const playing = useRef<Playing | null>(null);

  useEffect(() => {
    const off = props.room.onMessage(GameMsg.Frame, (track: ChapaevTrack) => {
      if (!track || !Array.isArray(track.frames)) return;
      playing.current = { track, startedAt: performance.now(), hitIdx: 0, fell: new Set() };
      sfx.puck(0.7);
      (window as unknown as { __chapaev?: number }).__chapaev = track.shot;
    });
    return () => off();
  }, [props.room]);

  useEffect(() => {
    const el = canvas.current!;
    const g = el.getContext("2d")!;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (el.width !== Math.round(el.clientWidth * dpr) || el.height !== Math.round(el.clientHeight * dpr)) {
        el.width = Math.round(el.clientWidth * dpr);
        el.height = Math.round(el.clientHeight * dpr);
      }
      const scale = el.width / (S + BOARD_PAD * 2);
      g.setTransform(scale, 0, 0, scale, BOARD_PAD * scale, BOARD_PAD * scale);
      g.clearRect(-BOARD_PAD, -BOARD_PAD, S + BOARD_PAD * 2, S + BOARD_PAD * 2);
      drawBoard(g);

      const { discs, seats, avatars, turn, aim, dim } = current.current;
      const seatOf = new Map(seats.map((s) => [s.id, s]));
      const now = performance.now();
      const p = playing.current;
      let pos: ((i: number) => { x: number; y: number; scale: number } | null) | null = null;
      if (p) {
        const { track } = p;
        const elapsed = now - p.startedAt;
        const fi = elapsed / track.step;
        const total = track.frames.length - 1;
        if (fi > total + FALL_MS / track.step) {
          playing.current = null;
        } else {
          // Звуки зіткнень і падінь у момент, коли їх видно
          while (p.hitIdx < track.hits.length && track.hits[p.hitIdx][0] <= fi) {
            sfx.puck(0.3 + track.hits[p.hitIdx][1]);
            p.hitIdx++;
          }
          const a = Math.min(total, Math.floor(fi));
          const b = Math.min(total, a + 1);
          const k = Math.min(1, fi - a);
          pos = (i) => {
            const fa = track.frames[a];
            const fb = track.frames[b];
            if (!fa || fa.length <= i * 2 + 1) return null;
            const x = fa[i * 2] + (fb[i * 2] - fa[i * 2]) * k;
            const y = fa[i * 2 + 1] + (fb[i * 2 + 1] - fa[i * 2 + 1]) * k;
            const outAt = track.out[i] ?? -1;
            if (outAt >= 0 && fi >= outAt) {
              if (!p.fell.has(i)) {
                p.fell.add(i);
                sfx.whoosh();
              }
              const t = ((fi - outAt) * track.step) / FALL_MS;
              if (t >= 1) return null;
              return { x, y, scale: 1 - t * 0.7 };
            }
            return { x, y, scale: 1 };
          };
        }
      }

      const pulse = 0.5 + 0.5 * Math.sin(now / 220);
      for (const d of discs) {
        const i = d.id;
        const seat = seatOf.get(d.owner);
        let at: { x: number; y: number; scale: number } | null;
        if (pos) at = pos(i);
        else at = d.alive ? { x: d.x, y: d.y, scale: 1 } : null;
        if (!at) continue;
        // Шашку, збиту ще до цього удару, не малюємо
        if (pos && !d.alive && (p?.track.out[i] ?? -1) < 0) continue;
        const active = !pos && turn === d.owner && d.alive;
        drawDisc(g, at.x, at.y, at.scale, seatColor(seat), avatars[d.owner] ?? null, active ? pulse : 0);
      }

      // Приціл
      if (!pos && aim && discs[aim.disc]?.alive) {
        const d = discs[aim.disc];
        const color = seatColor(seatOf.get(d.owner));
        drawAim(g, d.x, d.y, aim, color);
      }
      if (dim) {
        g.fillStyle = "rgba(13,7,32,0.55)";
        g.beginPath();
        g.roundRect(-BOARD_PAD, -BOARD_PAD, S + BOARD_PAD * 2, S + BOARD_PAD * 2, 40);
        g.fill();
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={canvas} className="block h-full w-full" data-testid="board" />;
}

function drawBoard(g: CanvasRenderingContext2D) {
  // Рамка
  g.fillStyle = "#5b3418";
  g.beginPath();
  g.roundRect(-BOARD_PAD, -BOARD_PAD, S + BOARD_PAD * 2, S + BOARD_PAD * 2, 40);
  g.fill();
  g.strokeStyle = "#0d0720";
  g.lineWidth = 8;
  g.stroke();
  // Клітинки
  for (let r = 0; r < BOARD.cells; r++)
    for (let c = 0; c < BOARD.cells; c++) {
      g.fillStyle = (r + c) % 2 ? "#a0623a" : "#f3d9a8";
      g.fillRect(c * CELL, r * CELL, CELL, CELL);
    }
  // Легкий відблиск
  const grad = g.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, "rgba(255,255,255,0.12)");
  grad.addColorStop(0.5, "rgba(255,255,255,0)");
  grad.addColorStop(1, "rgba(0,0,0,0.12)");
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  g.strokeStyle = "#0d0720";
  g.lineWidth = 5;
  g.strokeRect(0, 0, S, S);
}

function drawDisc(g: CanvasRenderingContext2D, x: number, y: number, scale: number, color: string, avatar: number | null, glow: number) {
  const r = R * scale;
  g.globalAlpha = scale < 1 ? Math.max(0, scale) : 1;
  if (glow) {
    g.fillStyle = color;
    g.globalAlpha = 0.25 + glow * 0.3;
    g.beginPath();
    g.arc(x, y, r + 12 + glow * 8, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }
  // Тінь
  g.fillStyle = "rgba(13,7,32,0.35)";
  g.beginPath();
  g.arc(x + 4, y + 7, r, 0, Math.PI * 2);
  g.fill();
  // Тіло
  g.fillStyle = color;
  g.strokeStyle = "#0d0720";
  g.lineWidth = 5 * scale;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  // Рифлений край, як у справжньої шашки
  g.strokeStyle = "rgba(13,7,32,0.35)";
  g.lineWidth = 3 * scale;
  g.beginPath();
  g.arc(x, y, r * 0.72, 0, Math.PI * 2);
  g.stroke();
  if (avatar !== null && scale > 0.5) {
    g.font = `${r * 0.95}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(AVATARS[avatar]?.emoji ?? "", x, y + 3 * scale);
  }
  g.globalAlpha = 1;
}

function drawAim(g: CanvasRenderingContext2D, x: number, y: number, aim: ChapaevAim, color: string) {
  const len = 90 + aim.power * 420;
  const sx = x + aim.dx * (R + 8);
  const sy = y + aim.dy * (R + 8);
  const ex = x + aim.dx * (R + len);
  const ey = y + aim.dy * (R + len);
  g.setLineDash([22, 16]);
  g.lineCap = "round";
  g.strokeStyle = "#0d0720";
  g.lineWidth = 16;
  g.beginPath();
  g.moveTo(sx, sy);
  g.lineTo(ex, ey);
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = 9;
  g.stroke();
  g.setLineDash([]);
  // Наконечник
  const a = Math.atan2(aim.dy, aim.dx);
  g.fillStyle = color;
  g.strokeStyle = "#0d0720";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(ex + Math.cos(a) * 34, ey + Math.sin(a) * 34);
  g.lineTo(ex + Math.cos(a + 2.4) * 30, ey + Math.sin(a + 2.4) * 30);
  g.lineTo(ex + Math.cos(a - 2.4) * 30, ey + Math.sin(a - 2.4) * 30);
  g.closePath();
  g.fill();
  g.stroke();
  // Сила
  g.fillStyle = "#0d0720";
  g.beginPath();
  g.roundRect(x - 60, y + R + 18, 120, 22, 11);
  g.fill();
  g.fillStyle = aim.power > 0.8 ? "#ff4d4f" : aim.power > 0.5 ? "#ffc53d" : "#73d13d";
  g.beginPath();
  g.roundRect(x - 56, y + R + 22, 112 * aim.power, 14, 7);
  g.fill();
}
