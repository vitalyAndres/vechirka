import { useEffect, type ReactNode } from "react";
import { motion } from "framer-motion";

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/70 p-6 backdrop-blur-sm" onMouseDown={onClose}>
      <motion.div
        role="dialog"
        aria-label={title}
        initial={{ y: 30, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ duration: 0.18 }}
        className={`card my-8 w-full ${wide ? "max-w-3xl" : "max-w-xl"} p-0`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-ink/60 px-6 py-4">
          <h2 className="font-display text-xl font-black">{title}</h2>
          <button className="btn-ghost px-2 py-1 text-xl" onClick={onClose} aria-label="Закрити">
            ✕
          </button>
        </div>
        <div className="flex flex-col gap-4 px-6 py-5">{children}</div>
      </motion.div>
    </div>
  );
}

export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex items-center gap-2 text-sm font-bold disabled:opacity-40"
    >
      <span className={`relative h-6 w-11 rounded-full border-2 border-ink transition ${on ? "bg-mint" : "bg-night-3"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full border-2 border-ink bg-cream transition-all ${on ? "left-5" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

export function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="sticker-sm bg-buoy px-3 py-2 text-sm font-bold text-white">{error}</div>;
}
