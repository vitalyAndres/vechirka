/**
 * «Хто це зліпив?»: голову малює один, тулуб — інший, ноги — третій, і кожен бачить лише смужку попередньої частини.
 * ТВ зшиває потвору, вона оживає, а зал голосує, що в неї відпаде.
 */
import { TEL_ERASER, TEL_H, TEL_W, TEL_WIDTHS, type TelDrawing } from "./telephone";

export type GolemPhase = "intro" | "draw" | "sew" | "vote" | "verdict" | "parade" | "crown" | "final";
export type GolemMode = "order" | "mix" | "crooked";
export const GOLEM_PARTS = ["Голова", "Тулуб", "Ноги"] as const;

export const GOLEM = {
  /** Смужка попередньої частини, яку видно, — вона ж накладається при зшиванні */
  band: 26,
  /** Точний шов — тому, хто малює нижню частину */
  seam: 200,
  /** Частина вціліла */
  kept: 200,
  /** Частина відпала */
  lost: 100,
  /** Голос збігся з вироком */
  judge: 50,
  /** Корона параду — кожному з трьох авторів */
  crown: 400,
} as const;

/** Висота зшитої потвори в одиницях малюнка */
export const GOLEM_H = TEL_H * 3 - GOLEM.band * 2;
export const golemTop = (part: number) => part * (TEL_H - GOLEM.band);

export interface GolemBeast {
  id: string;
  title: string;
  /** Адреси малюнків: голова, тулуб, ноги */
  parts: string[];
  /** Наскільки зійшлися шви (шия, пояс), 0…100 */
  seams: [number, number];
}

export interface GolemPublic {
  phase: GolemPhase;
  mode: GolemMode;
  serverNow: number;
  timer: { endsAt: number; duration: number } | null;
  cycle: number;
  cycles: number;
  /** Яку частину малюють */
  step: number;
  challenge: string | null;
  done: string[];
  /** Потвора на столі й котра вона з усіх */
  beast: (GolemBeast & { n: number; of: number }) | null;
  verdict: {
    votes: number[];
    /** Яка частина відпала; null — тримається все */
    fallen: number | null;
    authors: string[];
    /** Домалював асистент */
    auto: boolean[];
    points: Record<string, number>;
  } | null;
  parade: GolemBeast[];
  crown: { id: string; votes: number[]; authors: string[] } | null;
  gained: Record<string, number>;
  awards: { id: string; emoji: string; title: string; playerId: string; text: string }[];
}

export interface GolemPrivate {
  key: string;
  task: { part: number; order: string; strip: TelDrawing; challenge: { id: string; color: number } | null } | null;
  submitted: boolean;
  /** За що голосовано (частина або номер потвори на параді) */
  vote: number | null;
  /** За що голосувати не можна: власна частина або власна голова на параді */
  mine: number | null;
}

export type GolemAction = { t: "draft"; drawing: TelDrawing } | { t: "submit"; drawing: TelDrawing } | { t: "vote"; i: number };

/** Хто малює частину part потвори beast (n гравців): щоразу інша людина */
export const golemAuthor = (beast: number, part: number, n: number) => (beast + part) % n;

/** Те, що видно наступному: нижня смужка, зсунута на верх нового аркуша */
export function golemStrip(d: TelDrawing): TelDrawing {
  const top = TEL_H - GOLEM.band;
  const out: TelDrawing = [];
  for (const s of d) {
    const r = TEL_WIDTHS[s.w] / 2;
    const lim = top - r;
    let run: number[] = [];
    const flush = () => {
      if (run.length) out.push({ ...s, p: run });
      run = [];
    };
    for (let i = 0; i < s.p.length; i += 2) {
      const [x, y] = [s.p[i], s.p[i + 1]];
      const inside = y >= lim;
      if (i) {
        const [px, py] = [s.p[i - 2], s.p[i - 1]];
        if (inside !== py >= lim) {
          const t = (lim - py) / (y - py);
          run.push(Math.round(px + (x - px) * t), Math.round(lim - top));
          if (!inside) flush();
        }
      }
      if (inside) run.push(x, y - top);
    }
    flush();
  }
  return out;
}

const BIN = 10;
/** Де на краю аркуша є лінії: комірки по 10 одиниць */
function inkAt(d: TelDrawing, y0: number, y1: number): boolean[] {
  const bins = new Array<boolean>(TEL_W / BIN).fill(false);
  for (const s of d) {
    const r = TEL_WIDTHS[s.w] / 2;
    const mark = (a: number, b: number) => {
      for (let i = Math.max(0, Math.floor((a - r) / BIN)); i <= Math.min(bins.length - 1, Math.floor((b + r) / BIN)); i++) bins[i] = s.c !== TEL_ERASER;
    };
    for (let i = 0; i < s.p.length; i += 2) {
      const [x, y] = [s.p[i], s.p[i + 1]];
      const [px, py] = i ? [s.p[i - 2], s.p[i - 1]] : [x, y];
      const [lo, hi] = [Math.min(y, py), Math.max(y, py)];
      if (hi + r < y0 || lo - r > y1) continue;
      // Частина відрізка в межах смуги
      const at = (yy: number) => (py === y ? x : px + ((x - px) * (Math.max(lo, Math.min(hi, yy)) - py)) / (y - py));
      const xs = py === y ? [x, px] : [at(y0), at(y1)];
      mark(Math.min(...xs), Math.max(...xs));
    }
  }
  return bins;
}

export const golemEnds = (d: TelDrawing): [number, number] | null => {
  const b = inkAt(d, TEL_H - GOLEM.band, TEL_H);
  const l = b.indexOf(true);
  return l < 0 ? null : [l * BIN, (b.lastIndexOf(true) + 1) * BIN];
};

/** Як зійшлися лінії верхньої й нижньої частин, 0…100: і нічого не загубити, і зайвого не домалювати */
export function golemSeam(upper: TelDrawing, lower: TelDrawing): number {
  const a = inkAt(upper, TEL_H - GOLEM.band, TEL_H);
  const b = inkAt(lower, 0, GOLEM.band + 24);
  const near = (list: boolean[], i: number) => [-2, -1, 0, 1, 2].some((k) => list[i + k]);
  const part = (x: boolean[], y: boolean[]) => {
    let n = 0;
    let ok = 0;
    x.forEach((on, i) => {
      if (!on) return;
      n++;
      if (near(y, i)) ok++;
    });
    return n ? ok / n : 0;
  };
  const [p, q] = [part(a, b), part(b, a)];
  return p + q ? Math.round((200 * p * q) / (p + q)) : 0;
}

/** Зшивання: голова падає, тулуб в'їжджає, ноги приходять, шви оцінено, потвора оживає; мс */
export const GOLEM_SEW = { part: [500, 1700, 2900], seam: [4100, 4900], alive: 6000, total: 7600 } as const;
/** Вирок: голоси, далі частина відпадає */
export const GOLEM_VERDICT = { votes: 700, fall: 2300, total: 8500 } as const;
export const GOLEM_CROWN = { show: 1800, total: 8500 } as const;
