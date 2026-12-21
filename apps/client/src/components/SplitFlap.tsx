import { useEffect, useState, type CSSProperties } from "react";
import { useReducedMotion } from "framer-motion";
import { useStrict } from "../lib/theme";
import { sfx } from "../lib/sfx";

/**
 * Код кімнати як вокзальне табло-перекидка.
 * Кожна табличка — барабан символів: верхня половина падає вперед, відкриваючи наступний символ,
 * нижня лягає зверху на стару. На появі табло «прокручується» й зупиняється на коді;
 * у святкових темах час від часу пробігає хвиля (щоб код ловив погляд), у строгих — лише спокійний каскад на появі.
 */

/** Барабан, як у справжньому табло: порожня пластинка й цифри по колу */
const DRUM = " 0123456789";
/** Пауза між пластинками під час прокрутки */
const STEP_MS = 56;
/** Останній, повільніший переворот із легким відскоком */
const SETTLE_MS = 340;

interface Cell {
  ch: string;
  prev: string;
  /** Лічильник переворотів: новий ключ перезапускає CSS-анімацію */
  n: number;
  final: boolean;
}

/** Послідовність символів барабана від from до to, щонайменше min кроків */
export function drumSteps(from: string, to: string, min: number): string[] {
  const out: string[] = [];
  const onDrum = DRUM.includes(to);
  let k = Math.max(0, DRUM.indexOf(from));
  for (let guard = 0; guard < 80; guard++) {
    k = (k + 1) % DRUM.length;
    out.push(DRUM[k]);
    if (out.length >= min && (!onDrum || DRUM[k] === to)) break;
  }
  if (!onDrum) out[out.length - 1] = to;
  return out;
}

const blank = (code: string): Cell[] => code.split("").map(() => ({ ch: " ", prev: " ", n: 0, final: true }));
const still = (code: string): Cell[] => code.split("").map((c) => ({ ch: c, prev: c, n: 0, final: true }));

export function SplitFlapCode({ code, className = "" }: { code: string; className?: string }) {
  const strict = useStrict();
  const reduce = useReducedMotion();
  const [cells, setCells] = useState<Cell[]>(() => (reduce ? still(code) : blank(code)));

  useEffect(() => {
    if (reduce) {
      setCells(still(code));
      return;
    }
    const target = code.split("");
    const timers = new Set<number>();
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };
    const flip = (i: number, ch: string, final: boolean) =>
      setCells((cs) => cs.map((c, j) => (j === i ? { ch, prev: c.ch, n: c.n + 1, final } : c)));
    /** Прокрутити всі таблички до коду; повертає тривалість у мс */
    const run = (from: string[], minSteps: (i: number) => number, stagger: number) => {
      let end = 0;
      target.forEach((to, i) => {
        const seq = drumSteps(from[i] ?? " ", to, minSteps(i));
        seq.forEach((ch, k) => later(() => flip(i, ch, k === seq.length - 1), i * stagger + k * STEP_MS));
        end = Math.max(end, i * stagger + (seq.length - 1) * STEP_MS + SETTLE_MS);
      });
      return end;
    };

    setCells(blank(code));
    const blanks = target.map(() => " ");
    // Строгі теми: рівний каскад до коду, без звуку й без «хвиль»; святкові — довша прокрутка з клацанням
    const intro = strict ? run(blanks, () => 1, 130) : run(blanks, (i) => 4 + i * 3, 85);
    if (!strict) sfx.flaps(intro / 1000);
    if (!strict) {
      // Хвиля «повний оберт барабана» — тихо, без звуку, раз на 15–23 с
      const wave = () => later(() => later(wave, run(target, () => DRUM.length, 110)), 15000 + Math.random() * 8000);
      later(wave, intro);
    }
    return () => timers.forEach((id) => clearTimeout(id));
  }, [code, strict, reduce]);

  return (
    <div
      className={`flex gap-3 ${className}`}
      data-testid="room-code"
      data-code={code}
      role="img"
      aria-label={`Код кімнати: ${code.split("").join(" ")}`}
    >
      {cells.map((c, i) => (
        <span
          key={i}
          className="flap sticker font-display h-24 w-20 text-6xl font-black tabular-nums"
          style={{ "--flip-ms": `${c.final ? SETTLE_MS : STEP_MS}ms` } as CSSProperties}
          aria-hidden
        >
          <span className="flap-half flap-top">
            <span className="flap-glyph">{c.ch}</span>
          </span>
          <span className="flap-half flap-bottom">
            <span className="flap-glyph">{c.n ? c.prev : c.ch}</span>
          </span>
          {c.n > 0 && (
            <>
              <span key={`f${c.n}`} className="flap-half flap-top flap-fall">
                <span className="flap-glyph">{c.prev}</span>
              </span>
              <span key={`l${c.n}`} className={`flap-half flap-bottom flap-land ${c.final ? "flap-final" : ""}`}>
                <span className="flap-glyph">{c.ch}</span>
              </span>
            </>
          )}
          <i className="flap-hinge" />
        </span>
      ))}
    </div>
  );
}
