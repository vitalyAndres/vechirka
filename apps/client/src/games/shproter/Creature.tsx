import { useMemo } from "react";
import { motion } from "framer-motion";
import { AVATARS, SH_BODIES, SH_COLORS, SH_HATS, SH_SIZES, curseCount, type ShForm } from "@vechirka/shared";

/** Відтінок для кольорового закляття: sepia дає тепле тло, hue-rotate — потрібний колір */
const TINT: Record<string, string> = {
  green: "sepia(1) saturate(5) hue-rotate(70deg) brightness(0.95)",
  blue: "sepia(1) saturate(6) hue-rotate(175deg) brightness(0.9)",
  pink: "sepia(1) saturate(5) hue-rotate(285deg) brightness(1.05)",
  gold: "sepia(1) saturate(4) hue-rotate(5deg) brightness(1.2)",
};

interface Props {
  avatar: number;
  form: ShForm;
  size?: number;
  /** Без анімацій перетворення (маленькі прев'ю на телефоні) */
  still?: boolean;
  dimmed?: boolean;
  /** Показувати лічильник заклять у кутку */
  badge?: boolean;
}

/** Зачарований гравець: тіло-тварина, колір, капелюх, розмір і переворот */
export function Creature({ avatar, form, size = 110, still, dimmed, badge = false }: Props) {
  const a = AVATARS[avatar] ?? AVATARS[0];
  const body = SH_BODIES[form.body];
  const emoji = form.body === "human" ? a.emoji : body.emoji;
  const scale = SH_SIZES[form.size].scale;
  const curses = curseCount(form);
  const color = form.color !== "none" ? SH_COLORS[form.color].hex : "";
  const seed = useMemo(() => Math.random() * 2, []);
  const transition = still ? { duration: 0 } : { type: "spring" as const, stiffness: 140, damping: 11 };

  return (
    <div className="relative flex items-end justify-center" style={{ width: size * 1.5, height: size * 1.75 }}>
      {/* Тінь на підлозі */}
      <motion.div
        className="absolute bottom-0 rounded-[50%] bg-black/35 blur-[2px]"
        animate={{ width: size * 0.9 * scale, height: size * 0.16 }}
        transition={transition}
      />
      <motion.div
        className="relative"
        style={{ width: size, height: size, marginBottom: size * 0.1, transformOrigin: "50% 100%" }}
        animate={{ scale, rotate: form.flip ? 180 : 0, y: form.flip ? -size * 0.12 : 0 }}
        transition={transition}
      >
        <div className={`h-full w-full ${still || dimmed ? "" : "animate-bob"}`} style={{ animationDelay: `-${seed}s` }}>
          <div
            className={`flex h-full w-full items-center justify-center rounded-full transition ${dimmed ? "opacity-50 grayscale" : ""}`}
            style={{
              background: `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${a.color} 60%, white), ${a.color} 60%)`,
              border: `${Math.max(2, size / 22)}px solid var(--color-ink)`,
              boxShadow: `0 ${Math.max(2, size / 16)}px 0 var(--color-ink), inset 0 -${size / 12}px 0 rgb(0 0 0 / 0.18)${
                color ? `, 0 0 ${size * 0.35}px ${color}` : ""
              }`,
              fontSize: size * 0.58,
              filter: form.color !== "none" ? TINT[form.color] : undefined,
            }}
          >
            <span className="leading-none">{emoji}</span>
          </div>
          {form.hat !== "none" && (
            <motion.span
              key={form.hat}
              initial={still ? false : { y: -size, opacity: 0, rotate: -40 }}
              animate={{ y: 0, opacity: 1, rotate: -12 }}
              transition={transition}
              className="absolute left-1/2 leading-none drop-shadow-[0_3px_0_rgb(0_0_0/0.35)]"
              style={{ top: -size * 0.42, marginLeft: -size * 0.28, fontSize: size * 0.56 }}
            >
              {SH_HATS[form.hat].emoji}
            </motion.span>
          )}
        </div>
      </motion.div>
      {badge && curses > 0 && (
        <span
          className="sticker-sm absolute top-0 right-0 flex items-center gap-0.5 bg-grape px-1.5 font-black text-cream"
          style={{ fontSize: Math.max(11, size * 0.16) }}
          title="Скільки заклять"
        >
          🪄{curses}
        </span>
      )}
    </div>
  );
}
