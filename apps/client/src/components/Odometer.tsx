import { useEffect, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion";

/**
 * Лічильник-барабан: кожен розряд — колесо з цифрами, що прокручується як у механічному лічильнику.
 * Старший розряд зрушує лише тоді, коли молодший переходить з 9 на 0 — тому великі числа «докручуються» каскадом.
 * Цифри барабана намальовані через CSS (::before), тож у тексті сторінки лишається тільки саме число.
 */

/** Положення колеса розряду k (0 — одиниці) для неперервного значення v */
function wheelPos(v: number, k: number) {
  const unit = 10 ** k;
  const a = Math.abs(v);
  // Колесо рушає лише на останній одиниці молодших розрядів (…9 → …0), як справжній лічильник
  const carry = Math.max(0, (a % unit) - (unit - 1));
  return (Math.floor(a / unit) + carry) % 10;
}

/** Розряд видно, коли число до нього доросло; провідні нулі ховаємо плавно */
function wheelOpacity(v: number, k: number) {
  if (k === 0) return 1;
  return Math.min(1, Math.max(0, Math.abs(v) - (10 ** k - 1)));
}

function Wheel({ mv, k }: { mv: MotionValue<number>; k: number }) {
  // Барабан — 11 рядків (0…9 і знову 0), тож один крок — 1/11 його висоти
  const y = useTransform(mv, (v) => `${(-wheelPos(v, k) * 100) / 11}%`);
  const opacity = useTransform(mv, (v) => wheelOpacity(v, k));
  return (
    <motion.span className="odo-wheel" style={{ opacity }}>
      <motion.span className="odo-strip" style={{ y }} />
    </motion.span>
  );
}

/** Вузький пробіл між тисячами — з'являється разом зі старшим розрядом */
function Gap({ mv, k }: { mv: MotionValue<number>; k: number }) {
  const opacity = useTransform(mv, (v) => wheelOpacity(v, k));
  return <motion.span className="odo-gap" style={{ opacity }} />;
}

function Minus({ mv }: { mv: MotionValue<number> }) {
  const opacity = useTransform(mv, (v) => (v <= -0.5 ? 1 : 0));
  return <motion.span style={{ opacity }}>−</motion.span>;
}

const digits = (n: number) => String(Math.round(Math.abs(n))).length;

export function Odometer({
  value,
  from,
  delay = 0,
  duration,
  className = "",
}: {
  value: number;
  /** З чого почати на появі (наприклад, 0 — «докрутити» з нуля). Без нього — одразу показати value */
  from?: number;
  /** Затримка, с */
  delay?: number;
  /** Тривалість, с; без неї — залежить від того, наскільки змінилось число */
  duration?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const target = Math.round(value);
  const mv = useMotionValue(reduce ? target : Math.round(from ?? target));
  const [span, setSpan] = useState(() => Math.max(digits(from ?? target), digits(target)));
  const [rolling, setRolling] = useState(false);
  const [signed, setSigned] = useState(() => target < 0 || (from ?? 0) < 0);

  useEffect(() => {
    const start = mv.get();
    if (target < 0 || start < 0) setSigned(true);
    if (reduce || start === target) {
      mv.set(target);
      setSpan(digits(target));
      return;
    }
    setSpan(Math.max(digits(start), digits(target)));
    setRolling(true);
    const dur = duration ?? Math.min(1.8, 0.6 + Math.log10(1 + Math.abs(target - start)) * 0.3);
    const controls = animate(mv, target, {
      duration: dur,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onComplete: () => {
        setRolling(false);
        setSpan(digits(target));
      },
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const ks = Array.from({ length: span }, (_, i) => span - 1 - i);
  return (
    <span className={`odo ${className}`} data-rolling={rolling || undefined}>
      <span className="sr-only">{target.toLocaleString("uk")}</span>
      <span className="odo-wheels" aria-hidden>
        {signed && <Minus mv={mv} />}
        {ks.map((k) => (
          <span key={k} className="contents">
            {k < span - 1 && (k + 1) % 3 === 0 && <Gap mv={mv} k={k + 1} />}
            <Wheel mv={mv} k={k} />
          </span>
        ))}
      </span>
    </span>
  );
}
