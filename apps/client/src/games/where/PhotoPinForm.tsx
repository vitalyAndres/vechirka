import { useState } from "react";
import { WHERE, type LatLon } from "@vechirka/shared";
import { PickPhoto, PinPicker } from "./PhotoPin";

/** Телефон у «Своєму місті»: фото, підпис і мітка — на одному екрані */
export function PhotoPinForm({ face, color, busy, action, onDone }: { face: string; color: string; busy: boolean; action: string; onDone: (p: { base64: string; at: LatLon; text: string }) => void }) {
  const [photo, setPhoto] = useState<{ base64: string; url: string } | null>(null);
  const [at, setAt] = useState<LatLon | null>(null);
  const [text, setText] = useState("");
  const missing = !photo ? "Спершу обери фото" : !at ? "Торкнися місця на мапі" : null;
  return (
    <>
      <div className="flex h-28 shrink-0 gap-2.5">
        <PickPhoto url={photo?.url ?? null} onPick={setPhoto} className="w-[42%] shrink-0" />
        <label className="flex min-w-0 flex-1 flex-col justify-between">
          <span className="text-sm leading-snug font-bold text-cream/75">Що це? Назву побачать після відповідей</span>
          <input className="input !px-3 !py-2 text-base" value={text} maxLength={WHERE.captionMax} onChange={(e) => setText(e.target.value)} placeholder="Лавка, де ми…" data-testid="where-caption" />
        </label>
      </div>
      <PinPicker at={at} onPin={setAt} face={face} color={color} className="min-h-0 flex-1" />
      <button data-testid="where-add" disabled={!!missing || busy} onClick={() => photo && at && onDone({ base64: photo.base64, at, text })} className="btn-primary px-3 py-3 text-xl disabled:opacity-60">
        {busy ? "Надсилаю…" : (missing ?? action)}
      </button>
    </>
  );
}
