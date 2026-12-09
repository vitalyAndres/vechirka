import { motion } from "framer-motion";

/** Текст факту з виділеним пропуском ______ */
export function QuestionText({ text, fill, className = "" }: { text: string; fill?: string | null; className?: string }) {
  const parts = text.split(/_{3,}/);
  return (
    <p className={`leading-tight font-black text-balance ${className}`}>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 &&
            (fill ? (
              <motion.span
                initial={{ scale: 0, rotate: -10 }}
                animate={{ scale: 1, rotate: -2 }}
                className="mx-1 inline-block rounded-xl border-[3px] border-ink bg-mint px-2 text-ink shadow-[3px_3px_0_var(--color-ink)]"
              >
                {fill}
              </motion.span>
            ) : (
              <span className="mx-1 inline-block w-[3.5em] translate-y-[0.1em] rounded-md border-b-[0.14em] border-dashed border-sun" />
            ))}
        </span>
      ))}
    </p>
  );
}
