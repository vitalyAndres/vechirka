import { useEffect } from "react";
import type { Room } from "@colyseus/sdk";
import { AnimatePresence, motion } from "framer-motion";
import { GameMsg, Msg } from "@vechirka/shared";
import { pauseSpeech, resumeSpeech } from "../lib/speech";
import { useMusicHold } from "../lib/music";
import { buzz, sfx } from "../lib/sfx";
import { useStrict } from "../lib/theme";

/** Кнопки керування грою для ведучого: пауза, «пропустити етап» і «зупинити» */
export function HostGameControls({ room, paused }: { room: Room; paused: boolean }) {
  // P — пауза/продовжити з клавіатури (зручно з пульта-клавіатури біля ТВ)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "p" || e.key === "P" || e.key === "з" || e.key === "З") room.send(Msg.Pause, !paused);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [room, paused]);
  return (
    <div className="flex items-center gap-2">
      <button
        className="sticker-sm flex h-11 items-center gap-2 bg-night-2 px-3 text-sm font-black"
        data-testid="pause"
        title={paused ? "Продовжити гру (клавіша P)" : "Пауза (клавіша P)"}
        onClick={() => room.send(Msg.Pause, !paused)}
      >
        <PauseGlyph paused={paused} size={14} />
        {/* Однакова довжина, щоб шапка не переносилась на паузі */}
        {paused ? "Грати" : "Пауза"}
      </button>
      <button
        className="sticker-sm flex h-11 items-center gap-2 bg-night-2 px-3 text-sm font-black"
        data-testid="skip"
        title="Перемотати до кінця поточного етапу"
        onClick={() => {
          sfx.whoosh();
          room.send(Msg.Skip);
        }}
      >
        <SkipGlyph size={14} />
        Пропустити
      </button>
      <button
        className="sticker-sm flex h-11 items-center gap-2 bg-night-2 px-3 text-sm font-black"
        data-testid="stop"
        title="Зупинити гру й повернутися в лобі"
        onClick={() => confirm("Зупинити гру і повернутися в лобі?") && room.send(GameMsg.BackToLobby)}
      >
        <StopGlyph size={14} />
        Зупинити
      </button>
    </div>
  );
}

function PauseGlyph({ paused, size }: { paused: boolean; size: number }) {
  return paused ? (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden>
      <path d="M2 1 L9 5 L2 9 Z" fill="currentColor" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden>
      <rect x="1.5" y="1" width="2.6" height="8" rx="0.6" fill="currentColor" />
      <rect x="5.9" y="1" width="2.6" height="8" rx="0.6" fill="currentColor" />
    </svg>
  );
}

function SkipGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden>
      <path d="M1 1.5 L5.5 5 L1 8.5 Z M5 1.5 L9.5 5 L5 8.5 Z" fill="currentColor" />
    </svg>
  );
}

function StopGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden>
      <rect x="1.3" y="1.3" width="7.4" height="7.4" rx="0.8" fill="currentColor" />
    </svg>
  );
}

/**
 * Завіса паузи: на ТВ — великий екран з кнопками, на телефоні — пояснення (а VIP може продовжити).
 * Поки пауза, ведучий мовчить, а музика стихає.
 */
export function PauseOverlay({ room, paused, mode, canControl }: { room: Room; paused: boolean; mode: "tv" | "phone"; canControl: boolean }) {
  const strict = useStrict();
  useMusicHold(paused && mode === "tv");
  useEffect(() => {
    if (!paused) return;
    if (mode === "phone") return buzz([20, 40, 20]);
    pauseSpeech();
    return resumeSpeech;
  }, [paused, mode]);
  const tv = mode === "tv";
  return (
    <AnimatePresence>
      {paused && (
        <motion.div
          key="pause"
          data-testid="pause-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-6 overflow-hidden bg-night/80 px-6 text-center backdrop-blur-md"
        >
          {/* Дві смуги паузи — повільно «дихають», як індикатор на пульті */}
          <motion.div
            className="flex gap-[0.22em] text-sun"
            style={{ fontSize: tv ? 120 : 72 }}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
          >
            {[0, 1].map((i) => (
              <motion.span
                key={i}
                className="block rounded-[0.08em] bg-current"
                style={{ width: "0.3em", height: "1em" }}
                animate={strict ? undefined : { scaleY: [1, 0.86, 1] }}
                transition={{ repeat: Infinity, duration: 1.8, delay: i * 0.25, ease: "easeInOut" }}
              />
            ))}
          </motion.div>
          <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.08 }} className="flex flex-col gap-2">
            <h2 className={`font-display font-black ${tv ? "text-7xl" : "text-4xl"}`}>Пауза</h2>
            <p className={`text-cream/70 ${tv ? "text-2xl" : "text-base"}`}>
              {tv ? "Час зупинився: ніхто не втратить ані секунди." : canControl ? "Гра стоїть. Продовжте, коли всі на місці." : "Ведучий зупинив гру. Відпочинь хвилинку."}
            </p>
          </motion.div>
          {canControl && (
            <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.16 }} className={`flex flex-wrap justify-center gap-3 ${tv ? "" : "w-full max-w-xs flex-col"}`}>
              <button className={`btn-primary font-display ${tv ? "px-10 text-2xl" : "w-full text-lg"}`} data-testid="resume" onClick={() => room.send(Msg.Pause, false)}>
                ▶ Продовжити
              </button>
              <button
                className={`btn-secondary font-display ${tv ? "px-8 text-xl" : "w-full"}`}
                onClick={() => {
                  room.send(Msg.Skip);
                  room.send(Msg.Pause, false);
                }}
              >
                Пропустити етап
              </button>
              {tv && (
                <button className="btn-ghost text-lg" onClick={() => confirm("Завершити гру і повернутися в лобі?") && room.send(GameMsg.BackToLobby)}>
                  Завершити гру
                </button>
              )}
            </motion.div>
          )}
          {tv && <p className="absolute bottom-8 text-sm text-cream/40">Клавіша P — пауза й продовження</p>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Маленька кнопка паузи для VIP на телефоні під час гри */
export function PhonePauseButton({ room, paused }: { room: Room; paused: boolean }) {
  return (
    <button
      className="btn-ghost px-2 text-sm"
      data-testid="phone-pause"
      aria-label={paused ? "Продовжити гру" : "Поставити гру на паузу"}
      onClick={() => {
        buzz(15);
        room.send(Msg.Pause, !paused);
      }}
    >
      <PauseGlyph paused={paused} size={16} />
    </button>
  );
}
