import { useEffect, useRef, useState } from "react";
import type { RapBar, RapPerformanceView, RapPublic } from "@vechirka/shared";
import { startRapBeat } from "../../lib/rapBeat";
import { loadCue, speak, stopSpeech, voiceKind, type Cue, type SpeechStyle } from "../../lib/speech";

/** Скільки мс минуло від початку фази — за годинником сервера; на паузі стоїть */
export function useElapsed(g: RapPublic, paused: boolean): () => number {
  const r = useRef({ key: "", offset: -Infinity, start: 0, frozen: null as number | null });
  const s = r.current;
  const key = `${g.timer?.endsAt}|${paused}`;
  if (s.key !== key) {
    s.key = key;
    s.offset = -Infinity;
    s.start = g.timer ? g.timer.endsAt - g.timer.duration : g.serverNow;
    s.frozen = paused ? g.serverNow - s.start : null;
  }
  // Кожне повідомлення трохи запізнюється мережею; найшвидше з них — найточніше
  s.offset = Math.max(s.offset, g.serverNow - Date.now());
  return () => s.frozen ?? Date.now() + s.offset - s.start;
}

/** Перемальовує компонент кілька разів на секунду, поки on */
export function useTick(on: boolean, ms = 60) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => tick((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [on, ms]);
}

/** Номер рядка, який зараз звучить; −1 — ще відлік */
export function currentBar(p: RapPerformanceView, elapsed: number) {
  let i = -1;
  for (let k = 0; k < p.bars.length; k++) if (elapsed >= p.bars[k].at - 60) i = k;
  return i;
}

/** У кожного репера свій тембр: ведучий читає за всіх, але по-різному */
const VOICES: SpeechStyle[] = [
  { pitch: 0.9, rate: 1.05, gender: "m" },
  { pitch: 1.12, rate: 1.05, gender: "f" },
  { pitch: 1.3, rate: 1.05, gender: "m" },
  { pitch: 0.85, rate: 1.05, gender: "f" },
  { pitch: 0.7, rate: 1.05, gender: "m" },
  { pitch: 1.35, rate: 1.05, gender: "f" },
];

function styleOf(p: RapPerformanceView, bar: RapBar, i: number): SpeechStyle {
  if (p.kind === "blind") return VOICES[(p.index - 1) % VOICES.length];
  if (p.kind === "battle") return VOICES[Math.max(0, p.performers.indexOf(bar.by ?? "")) % VOICES.length];
  return bar.role === "setup" ? { pitch: 1, rate: 1.05 } : VOICES[(i - 1) % VOICES.length];
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * Виступ на ТВ: біт і голос під нього. Поки анонс — вантажимо рядки; на виступі кожен рядок стартує
 * на своїй долі, а швидкість підганяємо, щоб він уліз у своє місце. Якщо попередній не встиг, чекаємо його.
 */
export function usePerformance(g: RapPublic, p: RapPerformanceView | null, elapsed: () => number, paused: boolean) {
  const key = p ? `${g.round}-${p.index}` : "";
  const on = !!p && g.phase === "perform" && !paused;
  const cues = useRef<{ key: string; list: (Cue | null)[] }>({ key: "", list: [] });
  const hype = useRef(0);
  hype.current = p?.hype ?? 0;

  useEffect(() => {
    if (!p) return;
    const mine = { key, list: p.bars.map(() => null as Cue | null) };
    cues.current = mine;
    // Рядки, які гравці читають самі, не вантажимо
    p.bars.forEach((b, i) => {
      if (b.mode === "tts") void loadCue(b.say, styleOf(p, b, i)).then((c) => (mine.list[i] = c));
    });
    return () => {
      for (const c of mine.list) {
        if (!c) continue;
        c.audio.pause();
        URL.revokeObjectURL(c.audio.src);
      }
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!on || !p) return;
    const log = ((window as unknown as { __flow?: object[] }).__flow ??= []) as { i: number; late: number; rate: number; how: string }[];
    const stopBeat = startRapBeat({ beat: p.beat, beatMs: p.beatMs, elapsed, end: p.duration, hype: () => hype.current });
    let playing: HTMLAudioElement | null = null;
    // Після паузи продовжуємо з того рядка, на якому стали
    let next = p.bars.findIndex((b) => b.at + b.ms * 0.8 > elapsed());
    if (next < 0) next = p.bars.length;
    const tick = () => {
      const b = p.bars[next];
      const t = elapsed();
      if (!b || t < b.at - 15) return;
      if (playing && !playing.ended && !playing.paused && t < b.at + 1500) return;
      const i = next++;
      if (b.mode !== "tts") return;
      const cue = cues.current.key === key ? cues.current.list[i] : null;
      const late = Math.round(t - b.at);
      if (cue) {
        const rate = clamp((cue.length * 1000) / Math.max(400, b.ms - 90 - (late > 120 ? late : 0)), 0.92, 1.55);
        cue.audio.playbackRate = rate;
        cue.audio.currentTime = cue.lead + (late > 700 ? (late / 1000) * rate : 0);
        playing?.pause();
        playing = cue.audio;
        void cue.audio.play().catch(() => {});
        log.push({ i, late, rate: +rate.toFixed(2), how: "cue" });
      } else if (voiceKind()) {
        const s = styleOf(p, b, i);
        speak(b.say, { queue: true, wait: 2500, style: { ...s, rate: clamp((b.say.length * 62) / b.ms, 0.95, 1.6) } });
        log.push({ i, late, rate: 0, how: "speak" });
      }
    };
    tick();
    const id = setInterval(tick, 20);
    return () => {
      clearInterval(id);
      stopBeat();
      playing?.pause();
      // Обриваємо рядок лише на паузі; фаза скінчилась — хай договорить
      if (elapsed() < p.duration - 300) stopSpeech();
    };
  }, [on, key]); // eslint-disable-line react-hooks/exhaustive-deps
}
