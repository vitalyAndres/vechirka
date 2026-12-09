import { motion } from "framer-motion";
import { FLASH_CIRCLE_COLORS, STROOP_COLORS, type QuizTrapView } from "@vechirka/shared";
import { useFrame, useServerClock } from "./clock";

/** Що показати замість елемента: емодзі або кольорове коло */
export function FlashItem({ item, size }: { item: string; size: number }) {
  const color = FLASH_CIRCLE_COLORS[item];
  if (color)
    return <div className="rounded-full border-[6px] border-ink" style={{ width: size * 0.9, height: size * 0.9, background: color }} />;
  return (
    <span style={{ fontSize: size * 0.8, lineHeight: 1 }} className="select-none">
      {item}
    </span>
  );
}

/** Ціль пастки для підказки («тисни, коли побачиш …») */
export function FlashTarget({ trap, size = 48 }: { trap: Extract<QuizTrapView, { kind: "flash" }>; size?: number }) {
  return (
    <span className="inline-flex align-middle">
      <FlashItem item={trap.target} size={size} />
    </span>
  );
}

/** Сцена пастки на ТВ: послідовність «Лови» або слово-колір */
export function TrapStage({ trap, serverNow, size = 320 }: { trap: QuizTrapView; serverNow: number; size?: number }) {
  const now = useServerClock(serverNow);
  useFrame(true);
  const t = now() - trap.startAt;

  if (t < 0) {
    const s = Math.ceil(-t / 500);
    return (
      <div className="flex flex-col items-center gap-4">
        <motion.div key={s} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-outline text-8xl font-black text-sun">
          Увага!
        </motion.div>
      </div>
    );
  }

  if (trap.kind === "stroop") {
    return (
      <motion.div
        initial={{ scale: 0.3, rotate: -6 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 14 }}
        className="font-display rounded-[40px] bg-cream px-14 py-8 font-black"
        style={{ color: STROOP_COLORS[trap.ink].hex, fontSize: size * 0.42 }}
        data-ink={trap.ink}
      >
        {STROOP_COLORS[trap.word].word}
      </motion.div>
    );
  }

  const i = Math.floor(t / trap.itemMs);
  const cur = trap.sequence[i];
  return (
    <div
      className="grid place-items-center rounded-[48px] border-[6px] border-ink bg-cream"
      style={{ width: size * 1.25, height: size * 1.25 }}
      data-item={cur?.item ?? ""}
      data-target={trap.target}
    >
      {cur && (
        <motion.div key={i} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.08 }}>
          <FlashItem item={cur.item} size={size} />
        </motion.div>
      )}
    </div>
  );
}
