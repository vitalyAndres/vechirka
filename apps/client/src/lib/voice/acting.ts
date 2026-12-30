/**
 * Акторська гра: ділить репліку на подихи й вирішує, як сказати кожен — вигукнути, спитати, затягнути паузу.
 * Без цього синтезатор читає і «Перемагає Оля!», і «Ніхто не вгадав…» тим самим рівним голосом.
 */

import type { Mood } from "../persona";

export interface Beat {
  text: string;
  /** Множники до темпу й висоти голосу */
  rate: number;
  pitch: number;
  /** Гучність відносно звичайної */
  gain: number;
  /** Пауза після, мс (до множника темпу) */
  pause: number;
}

/** Короткі речення однакового настрою зліплюємо до такої довжини: окремо вони звучать рубано */
const JOIN = 60;
/** Довше речення ділимо на частини: перша зазвучить раніше */
const LONG = 170;

function sentences(text: string): string[] {
  const parts = (text.match(/\S.*?(?:[.!?…]+[»"”)]*(?=\s|$)|$)/gsu) ?? [text]).map((s) => s.trim()).filter((s) => /[\p{L}\d]/u.test(s));
  return parts.flatMap((s) => (s.length > LONG ? halves(s) : [s]));
}

/** Ділимо довге речення там, де людина взяла б подих: крапка з комою, двокрапка, тире, кома */
function halves(s: string): string[] {
  for (const re of [/[;:]\s/g, /\s[—–]\s/g, /,\s/g]) {
    const spots = [...s.matchAll(re)].map((m) => m.index + (m[0].startsWith(" ") ? 0 : 1)).filter((i) => i > 40 && s.length - i > 30);
    if (!spots.length) continue;
    const mid = spots.reduce((a, b) => (Math.abs(b - s.length / 2) < Math.abs(a - s.length / 2) ? b : a));
    return [s.slice(0, mid).trim(), s.slice(mid).replace(/^\s*[—–]?\s*/, "").trim()].flatMap((x) => (x.length > LONG ? halves(x) : [x]));
  }
  return [s];
}

const kind = (raw: string, s = raw.replace(/[»"”)\s]+$/u, "")) => (/\?$/.test(s) ? "?" : /!$/.test(s) ? "!" : /…$/.test(s) ? "…" : /[.]$/.test(s) ? "." : ",");

const TONE: Record<string, Omit<Beat, "text">> = {
  ".": { rate: 1, pitch: 1, gain: 1, pause: 300 },
  "!": { rate: 1.04, pitch: 1.06, gain: 1.12, pause: 260 },
  "?": { rate: 0.98, pitch: 1.04, gain: 1, pause: 380 },
  "…": { rate: 0.92, pitch: 0.96, gain: 0.95, pause: 620 },
  ",": { rate: 1, pitch: 1, gain: 1, pause: 170 },
};
const MOOD: Partial<Record<Mood, { rate: number; pitch: number }>> = {
  intro: { rate: 1.02, pitch: 1.02 },
  win: { rate: 1.03, pitch: 1.05 },
  fail: { rate: 0.96, pitch: 0.95 },
  final: { rate: 0.98, pitch: 1.03 },
};

/** Невелика жива різниця між реченнями; від тексту, а не випадкова — щоб кеш упізнавав репліку */
function wobble(s: string) {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 5) - 2) / 100;
}

const round = (x: number) => Math.round(x * 100) / 100;

export function act(text: string, mood: Mood | null = null): Beat[] {
  const out: string[] = [];
  for (const s of sentences(text)) {
    const last = out[out.length - 1];
    if (last && kind(last) === kind(s) && kind(s) !== "…" && last.length + s.length < JOIN) out[out.length - 1] = `${last} ${s}`;
    else out.push(s);
  }
  const m = (mood && MOOD[mood]) || { rate: 1, pitch: 1 };
  return out.map((s) => {
    const t = TONE[kind(s)];
    const w = wobble(s);
    return { text: s, rate: round(t.rate * m.rate + w / 2), pitch: round(t.pitch * m.pitch + w), gain: t.gain, pause: t.pause };
  });
}
