import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { motion } from "framer-motion";
import { Msg, ServerMsg, type ExplainView, type VoiceLevel } from "@vechirka/shared";
import { onVoiceLevel, stopSpeech } from "../lib/speech";
import { buzz } from "../lib/sfx";
import type { PartyView } from "../lib/types";
import { BUMPER_MS } from "./GameBumper";

export function explainOf(state: PartyView): ExplainView | null {
  return state.explain ? (JSON.parse(state.explain) as ExplainView) : null;
}

/** «1/2» для кнопки на ТВ, коли хтось уже хоче пропустити */
export function skipCount(state: PartyView) {
  const e = explainOf(state);
  return e?.votes.length ? `${e.votes.length}/${e.need}` : undefined;
}

/** Скільки часу треба, щоб прочитати правила з екрана: заставка + близько 18 знаків за секунду */
const readTime = (chars: number) => Math.min(24_000, BUMPER_MS.tv + chars * 55);

/**
 * Екран ведучого повідомляє сервер, чи є ще що слухати або читати. На вступі враховуємо й текст правил:
 * без голосу їх теж треба встигнути прочитати.
 */
export function ExplainReport({ room, state }: { room: Room; state: PartyView }) {
  const kind = explainOf(state)?.kind;
  const intro = kind === "intro";
  const [voice, setVoice] = useState<VoiceLevel>(0);
  const [reading, setReading] = useState(false);
  useEffect(() => onVoiceLevel(setVoice), []);
  useEffect(() => {
    const off = room.onMessage(ServerMsg.Hush, () => stopSpeech());
    return () => off();
  }, [room]);
  // Час на читання йде лише поза паузою
  const spent = useRef(0);
  useEffect(() => {
    if (!intro) return setReading(false);
    spent.current = 0;
    setReading(true);
  }, [intro, state.run]);
  const paused = !!state.paused;
  useEffect(() => {
    if (!reading || paused) return;
    const id = setInterval(() => {
      spent.current += 250;
      const chars = document.querySelector<HTMLElement>(".vt-screen")?.innerText.length ?? 0;
      if (spent.current >= readTime(chars)) setReading(false);
    }, 250);
    return () => clearInterval(id);
  }, [reading, paused]);
  const level = reading ? 2 : voice;
  useEffect(() => room.send(Msg.Voice, level), [room, level]);
  return null;
}

/** Телефон: «Пропустити пояснення». Гра йде далі, коли натисне половина людей */
export function SkipExplain({ room, state, meId }: { room: Room; state: PartyView; meId: string }) {
  const e = explainOf(state);
  if (!e) return null;
  const mine = e.votes.includes(meId);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 mt-3">
      <button
        data-testid="skip-explain"
        disabled={mine}
        onClick={() => {
          buzz(20);
          room.send(Msg.SkipExplain);
        }}
        className="sticker flex w-full items-center justify-center gap-2 bg-cream px-4 py-3 text-lg font-black text-ink active:translate-y-0.5 disabled:bg-night-2 disabled:text-cream"
      >
        {mine ? "Чекаємо решту" : e.kind === "intro" ? "Пропустити пояснення" : "Пропустити"}
        {(mine || e.votes.length > 0) && (
          <span className="tabular-nums opacity-75">
            {e.votes.length} з {e.need}
          </span>
        )}
      </button>
    </motion.div>
  );
}
