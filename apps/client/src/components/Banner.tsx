import { AnimatePresence, motion } from "framer-motion";
import type { ConnStatus } from "../lib/useRoom";
import { useStrict } from "../lib/theme";

export function ConnectionBanner({ status }: { status: ConnStatus }) {
  if (status !== "reconnecting") return null;
  return (
    <div className="fixed inset-x-0 top-0 z-50 border-b-[3px] border-ink bg-sun py-2 text-center font-black text-ink">
      <span className="mr-2 inline-block animate-spin">🛟</span>Відновлюємо з'єднання…
    </div>
  );
}

export function Toast({ text }: { text: string | null }) {
  const strict = useStrict();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <AnimatePresence>
        {text && (
          <motion.div
            key={text}
            initial={{ y: 60, opacity: 0, rotate: -4 }}
            animate={{ y: 0, opacity: 1, rotate: strict ? 0 : -1 }}
            exit={{ y: 60, opacity: 0 }}
            className="sticker bg-cream px-6 py-3 text-lg font-black text-ink"
          >
            {text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
