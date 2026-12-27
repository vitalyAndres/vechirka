import { useEffect, useRef } from "react";
import { GM_BANDS } from "@vechirka/shared";
import { stagePad } from "../../lib/stage";

/** Дно й верх шкали на висоті колби, % згори: над і під нею лишається місце для підписів */
export const GM_FLOOR = 92;
export const GM_CEIL = 9;
/** Градус → позиція згори, % */
export const gmY = (v: number) => GM_FLOOR - ((GM_FLOOR - GM_CEIL) * v) / 100;
/** Позиція згори, % → градус */
export const gmV = (y: number) => ((GM_FLOOR - y) / (GM_FLOOR - GM_CEIL)) * 100;

const INK = "#1c1226";
const PAPER = "#f8ecd2";
/** Гібрид: перша річ тепла й росте знизу, друга холодна й стікає згори */
export const GM_WARM = ["#771a55", "#b4234c", "#de432f", "#f0762f", "#f6a63a"];
export const GM_COOL = ["#163b57", "#1d6a7c", "#2b9c90", "#83bb78"];

interface Bubble {
  x: number;
  y: number;
  r: number;
  v: number;
  p: number;
}

/**
 * Колба на весь екран: десять хвилястих смуг, кожна — свій градус, як на плакаті сімдесятих.
 * Поверхня пружна: рідина рушила — пішла хвиля. level і other читаємо щокадру, тож анімація не чіпає React.
 */
export function Vessel({ level, other, className = "", scale = 1, pad = false }: { /** На ТВ колба сягає верху екрана, а шкала — лише низу панелі */ pad?: boolean; level: () => number; /** Гібрид: до якої позначки згори стекла друга рідина */ other?: () => number; className?: string; /** Розмір хвиль і бульбашок */ scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const read = useRef({ level, other });
  read.current = { level, other };

  useEffect(() => {
    const el = ref.current!;
    const ctx = el.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    let T = 0;
    const fit = () => {
      const d = Math.min(1.5, devicePixelRatio || 1);
      W = el.clientWidth;
      H = el.clientHeight;
      T = pad ? stagePad(el.parentElement!).top : 0;
      el.width = Math.round(W * d);
      el.height = Math.round(H * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);

    const N = Math.min(56, Math.max(18, Math.round(el.clientWidth / (22 * scale))));
    /** Поштовх у точці i: горбик, а не зубець */
    const kick = (i: number, f: number) => {
      for (let d = -3; d <= 3; d++) if (i + d >= 0 && i + d <= N) vel[i + d] += f * Math.cos((d / 4) * 1.57) ** 2;
    };
    const wave = new Float32Array(N + 1);
    const vel = new Float32Array(N + 1);
    const bubbles: Bubble[] = [];
    let last = read.current.level();
    let prev = performance.now();
    let clock = 0;
    let raf = 0;

    const px = (v: number) => T + (gmY(v) / 100) * (H - T);
    /** Хвиляста межа на висоті y; у кожної смуги свій крок і темп */
    const edge = (y: number, i: number, amp: number) => {
      const k = (0.0065 + (i % 3) * 0.0022) / scale;
      const w = (i % 2 ? 0.5 : -0.62) - i * 0.03;
      return (x: number) => y + Math.sin(x * k + clock * w + i * 1.9) * amp + Math.sin(x * k * 2.3 - clock * w * 1.4 + i) * amp * 0.35;
    };
    const trace = (f: (x: number) => number, start: boolean) => {
      const step = W > 600 ? 8 : 4;
      for (let x = 0; x <= W + 12; x += step) (start && !x ? ctx.moveTo : ctx.lineTo).call(ctx, x, f(x));
    };
    const below = (f: (x: number) => number, to: number) => {
      ctx.beginPath();
      trace(f, true);
      ctx.lineTo(W + 12, to);
      ctx.lineTo(0, to);
      ctx.closePath();
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      clock += calm ? 0 : dt;
      const at = read.current.level();
      const top = read.current.other?.();
      const push = calm ? 0 : Math.max(-6, Math.min(6, at - last));
      last = at;

      // Пружна поверхня: рух рівня штовхає її у випадкових місцях
      if (Math.abs(push) > 0.02) for (let k = 0; k < 2; k++) kick(Math.floor(Math.random() * N), -push * 17 * scale);
      for (let s = 0; s < 2; s++) {
        for (let i = 0; i <= N; i++) {
          const l = wave[Math.max(0, i - 1)];
          const r = wave[Math.min(N, i + 1)];
          vel[i] = (vel[i] + ((l + r - 2 * wave[i]) * 95 - wave[i] * 9) * dt) * 0.985;
        }
        for (let i = 0; i <= N; i++) wave[i] = Math.max(-46 * scale, Math.min(46 * scale, wave[i] + vel[i] * dt));
      }
      const ripple = (x: number) => {
        const q = Math.min(N - 0.001, Math.max(0, (x / W) * N));
        const i = Math.floor(q);
        const f = q - i;
        return wave[i] + (wave[i + 1] - wave[i]) * f * f * (3 - 2 * f);
      };

      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, W, H);
      const amp = 7 * scale;
      const idle = edge(px(at), 0, 5 * scale);
      const surface = (x: number) => idle(x) + ripple(x);

      // ── Перша (або єдина) рідина
      ctx.save();
      below(surface, H + 5);
      ctx.clip();
      if (top === undefined) {
        const n = Math.min(9, Math.max(0, Math.floor(at / 10)));
        ctx.fillStyle = GM_BANDS[n];
        ctx.fillRect(0, 0, W, H);
        for (let i = n - 1; i >= 0; i--) {
          const f = edge(px((i + 1) * 10), i + 1, amp);
          below(f, H + 5);
          ctx.fillStyle = GM_BANDS[i];
          ctx.fill();
        }
      } else bands(GM_WARM, px(0) + 8, px(at), amp, false);
      ctx.restore();

      // ── Друга: стікає згори назустріч
      if (top !== undefined) {
        const lid = edge(px(top), 0, 5 * scale);
        const lower = (x: number) => Math.min(lid(x) + ripple(x), surface(x));
        ctx.save();
        below(lower, -5);
        ctx.clip();
        bands(GM_COOL, px(100) - 8, px(top), amp, true);
        ctx.restore();
        line(lower);
      }
      line(surface);

      // ── Бульбашки
      const want = calm ? 0 : Math.round((6 + at * 0.34 + Math.abs(push) * 30) * Math.min(1.3, W / 900));
      if (bubbles.length < want && Math.random() < 0.5) bubbles.push({ x: Math.random() * W, y: H + 20, r: (3 + Math.random() ** 2 * 13) * scale, v: (34 + Math.random() * 60) * scale, p: Math.random() * 9 });
      ctx.lineWidth = 2.5 * scale;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.v * dt * (1 + at / 90);
        const x = b.x + Math.sin(clock * 2 + b.p) * 6 * scale;
        if (b.y - b.r < surface(x)) {
          kick(Math.floor((Math.min(W - 1, Math.max(0, x)) / W) * N), -b.r * 2.4);
          bubbles.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(x, b.y, b.r, 0, 7);
        ctx.fillStyle = "#f8ecd238";
        ctx.fill();
        ctx.strokeStyle = "#f8ecd2b0";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.22, 0, 7);
        ctx.fillStyle = PAPER;
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    };

    function line(f: (x: number) => number) {
      ctx.beginPath();
      trace((x) => f(x) + 9 * scale, true);
      ctx.strokeStyle = "#f8ecd288";
      ctx.lineWidth = 4 * scale;
      ctx.stroke();
      ctx.beginPath();
      trace(f, true);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5 * scale;
      ctx.stroke();
    }
    /** Смуги одного тону від краю from до поверхні to */
    function bands(colors: string[], from: number, to: number, amp: number, down: boolean) {
      const n = colors.length;
      ctx.fillStyle = colors[n - 1];
      ctx.fillRect(0, 0, W, H);
      const step = Math.min(H * 0.085, Math.abs(to - from) / (n - 0.4));
      for (let i = n - 2; i >= 0; i--) {
        const y = from + (i + 0.8) * step * (down ? 1 : -1);
        below(edge(y, i + 1, amp), down ? -5 : H + 5);
        ctx.fillStyle = colors[i];
        ctx.fill();
      }
    }

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [scale, pad]);

  return <canvas ref={ref} aria-hidden className={`block h-full w-full ${className}`} />;
}

/**
 * Як рідина йде до градуса: рвонула, засумнівалась, перелила або недолила — і стала.
 * t — частка від 0 до 1, seed — щоб сумнівалась щоразу по-різному
 */
export function pourAt(t: number, target: number, seed: number): number {
  const from = 2;
  const stall = from + (target - from) * (0.45 + ((seed * 37) % 25) / 100);
  const over = Math.min(104, target + (seed % 3 === 0 && target > 25 ? -9 : 11));
  const keys: [number, number][] = [
    [0, from],
    [0.32, stall],
    [0.5, stall + 2],
    [0.76, over],
    [0.86, over],
    [1, target],
  ];
  if (t >= 1) return target;
  const i = Math.max(0, keys.findIndex((k) => t < k[0]) - 1);
  const [a, va] = keys[i];
  const [b, vb] = keys[i + 1];
  const q = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return va + (vb - va) * (q * q * (3 - 2 * q));
}
