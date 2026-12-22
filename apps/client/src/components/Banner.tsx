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

export function Toast({ text, place = "bottom" }: { text: string | null; place?: "top" | "bottom" }) {
  const strict = useStrict();
  const from = place === "top" ? -60 : 60;
  return (
    <div className={`pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4 ${place === "top" ? "top-4" : "bottom-6"}`}>
      <AnimatePresence>
        {text && (
          <motion.div
            key={text}
            initial={{ y: from, opacity: 0, rotate: -4 }}
            animate={{ y: 0, opacity: 1, rotate: strict ? 0 : -1 }}
            exit={{ y: from, opacity: 0 }}
            className="sticker bg-cream px-6 py-3 text-lg font-black text-ink"
          >
            {text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
