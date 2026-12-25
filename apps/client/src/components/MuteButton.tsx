import { useState } from "react";
import { isMuted, setMuted } from "../lib/sfx";
import { stopSpeech } from "../lib/speech";
import { BarIcon } from "./BarIcon";

export function MuteButton() {
  const [muted, set] = useState(isMuted());
  return (
    <button
      className="sticker-sm flex h-11 w-11 items-center justify-center bg-night-2 text-xl transition hover:-translate-y-0.5"
      title={muted ? "Увімкнути звук" : "Вимкнути звук"}
      onClick={() => {
        setMuted(!muted);
        if (!muted) stopSpeech();
        set(!muted);
      }}
    >
      <BarIcon emoji={muted ? "🔇" : "🔊"} icon={muted ? "mute" : "sound"} />
    </button>
  );
}
