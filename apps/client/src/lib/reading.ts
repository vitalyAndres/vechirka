import { useEffect, useState } from "react";
import { once } from "./once";
import { speak, type SpeechStyle } from "./speech";

export interface ReadLine {
  text: string;
  style?: SpeechStyle;
}

/** Голос відстав від розкладу більше, ніж на стільки, — показуємо рядок і без нього, мс */
const LATE = 12_000;

/**
 * Читання вголос рядок за рядком. Повертає, скільки рядків уже почалось: титри йдуть за голосом,
 * а якщо голосу нема або він застряг — за часом сервера (lineAt, мс від початку фази).
 */
export function useReading(opts: {
  /** Зараз читаємо; id — що саме, щоб не прочитати двічі */
  on: boolean;
  id: string;
  timer: { endsAt: number; duration: number } | null;
  serverNow: number;
  lineAt: number[];
  lines: () => ReadLine[];
  onBegin?: () => void;
}): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const { on, timer, serverNow, lineAt, lines, onBegin } = opts;
    if (!on || !timer) return;
    const start = Date.now() - (serverNow - (timer.endsAt - timer.duration));
    let heard = 0;
    let voiced = false;
    once(`read-${opts.id}-${timer.endsAt - timer.duration}`, () => {
      onBegin?.();
      lines().forEach((l, i) =>
        speak(/[.!?…]$/.test(l.text) ? l.text : `${l.text}.`, {
          queue: i > 0,
          wait: 120_000,
          style: l.style,
          onStart: () => {
            voiced = true;
            heard = i + 1;
          },
        }),
      );
    });
    const t = setInterval(() => {
      const ms = Date.now() - start;
      const late = lineAt.filter((x) => ms >= x + LATE).length;
      // Голосу даємо трохи часу, щоб почати
      setN((v) => Math.max(v, voiced ? Math.max(heard, late) : ms < (lineAt[0] ?? 0) + 900 ? 0 : lineAt.filter((x) => ms >= x).length));
    }, 120);
    return () => clearInterval(t);
  }, [opts.on, opts.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return n;
}
