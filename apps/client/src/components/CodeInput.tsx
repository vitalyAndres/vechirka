import { forwardRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

/**
 * Код кімнати клітинками, як код із SMS. Під клітинками — одне справжнє поле:
 * так працюють вставка з буфера, автопідстановка коду, стирання й цифрова клавіатура телефона.
 */
export const CodeInput = forwardRef<
  HTMLInputElement,
  { value: string; length: number; onChange: (v: string) => void; onComplete?: (v: string) => void; autoFocus?: boolean }
>(function CodeInput({ value, length, onChange, onComplete, autoFocus }, ref) {
  const [focused, setFocused] = useState(false);
  // Курсор завжди в кінці: клітинки показують код зліва направо, без вставок посередині
  const toEnd = (el: HTMLInputElement) => {
    const n = el.value.length;
    if (el.selectionStart !== n || el.selectionEnd !== n) el.setSelectionRange(n, n);
  };
  const at = Math.min(value.length, length - 1);
  return (
    <div className="relative">
      <input
        ref={ref}
        className="absolute inset-0 z-10 h-full w-full cursor-text text-base opacity-0"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        aria-label="Код кімнати"
        data-testid="code-input"
        autoFocus={autoFocus}
        maxLength={length}
        value={value}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, length);
          onChange(v);
          if (v.length === length && value.length !== length) onComplete?.(v);
        }}
        onFocus={(e) => {
          setFocused(true);
          toEnd(e.currentTarget);
        }}
        onBlur={() => setFocused(false)}
        onSelect={(e) => toEnd(e.currentTarget)}
      />
      <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }} aria-hidden>
        {Array.from({ length }, (_, i) => {
          const ch = value[i];
          const active = focused && i === at;
          return (
            <div key={i} className={`code-box ${ch ? "code-filled" : ""} ${active ? "code-active" : ""}`}>
              <AnimatePresence mode="popLayout" initial={false}>
                {ch && (
                  <motion.span
                    key={`${i}-${ch}`}
                    initial={{ y: 22, scale: 0.5, opacity: 0 }}
                    animate={{ y: 0, scale: 1, opacity: 1 }}
                    exit={{ y: -16, scale: 0.7, opacity: 0, transition: { duration: 0.12 } }}
                    transition={{ type: "spring", stiffness: 520, damping: 24 }}
                  >
                    {ch}
                  </motion.span>
                )}
              </AnimatePresence>
              {active && !ch && <span className="code-caret" />}
            </div>
          );
        })}
      </div>
    </div>
  );
});
