/**
 * Голос Google Перекладача: безкоштовно, без ключа, потрібен інтернет. Один голос, швидкість —
 * на боці ТВ (playbackRate). Сервіс приймає до ~200 символів, тож довгий текст ріжемо на шматки
 * й склеюємо mp3 (кадри MP3 можна просто поставити один за одним).
 */

const URL_BASE = "https://translate.googleapis.com/translate_tts";
const LIMIT = 190;

export const GOOGLE_VOICES = [{ id: "uk", name: "Google" }];

/** Шматки до LIMIT символів: по реченнях, далі по комах і пробілах */
export function googleChunks(text: string): string[] {
  const out: string[] = [];
  const push = (s: string) => {
    const t = s.trim();
    if (t) out.push(t);
  };
  for (const sentence of text.match(/[^.!?…]+[.!?…]*/g) ?? [text]) {
    let rest = sentence.trim();
    while (rest.length > LIMIT) {
      const cut = Math.max(rest.lastIndexOf(", ", LIMIT), rest.lastIndexOf(" ", LIMIT));
      const at = cut > LIMIT / 3 ? cut + 1 : LIMIT;
      push(rest.slice(0, at));
      rest = rest.slice(at).trim();
    }
    // Короткі речення зліплюємо, щоб було менше запитів
    if (out.length && rest && out[out.length - 1].length + rest.length + 1 <= LIMIT) out[out.length - 1] += " " + rest;
    else push(rest);
  }
  return out;
}

export async function googleSpeak(text: string, lang: "uk" | "en" = "uk", timeoutMs = 10_000): Promise<Buffer> {
  const parts: Buffer[] = [];
  for (const chunk of googleChunks(text)) {
    const url = `${URL_BASE}?client=gtx&ie=UTF-8&tl=${lang}&ttsspeed=1&q=${encodeURIComponent(chunk)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error(`google: HTTP ${res.status}`);
    parts.push(Buffer.from(await res.arrayBuffer()));
  }
  if (!parts.length) throw new Error("google: порожній текст");
  return Buffer.concat(parts);
}
