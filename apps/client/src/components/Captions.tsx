import { useEffect, useState } from "react";
import { onCaption, useVoice, type Caption } from "../lib/speech";

/** Титри ведучого внизу ТВ: на гучній вечірці голосу не чути, а жарт шкода */
export function Captions() {
  const { settings } = useVoice();
  const [line, setLine] = useState<Caption | null>(null);
  useEffect(() => onCaption(setLine), []);
  if (!settings.captions || !line) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-[60] flex justify-center px-6" data-testid="captions">
      <p className="max-w-[62rem] rounded-xl bg-[#14101c]/90 px-5 py-2 text-center text-[clamp(1.1rem,1.9vw,2rem)] leading-snug font-bold text-balance text-[#fffaf0]">
        {line.who && <span className="mr-2 text-[#ffcf5c]">{line.who}:</span>}
        {line.text}
      </p>
    </div>
  );
}
