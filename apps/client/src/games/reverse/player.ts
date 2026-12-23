import { useEffect, useRef } from "react";
import type { RevClip, RevPlay } from "@vechirka/shared";
import { serverUrl } from "../../lib/colyseus";
import { speaker } from "../../lib/synth";

const cache = new Map<string, Promise<AudioBuffer>>();

function load(ctx: AudioContext, url: string): Promise<AudioBuffer> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(serverUrl() + url)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      })
      .then((b) => ctx.decodeAudioData(b));
    p.catch(() => cache.delete(url));
    cache.set(url, p);
    // Плівок небагато, але вечір довгий
    if (cache.size > 40) cache.delete(cache.keys().next().value!);
  }
  return p;
}

/** Завчасно: щоб плівка заграла без затримки */
export function preload(clip: RevClip | null | undefined) {
  const s = speaker();
  if (s && clip) void load(s.ctx, clip.url).catch(() => {});
}

export interface Sound {
  stop(): void;
  /** Частка зіграного, 0…1 */
  progress(): number;
  level(): number;
}

export async function playClip(clip: RevClip, rate = 1): Promise<Sound | null> {
  const s = speaker();
  if (!s) return null;
  const buffer = await load(s.ctx, clip.url).catch(() => null);
  if (!buffer) return null;
  const { ctx, out } = s;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const gain = ctx.createGain();
  gain.gain.value = 1.5;
  const eye = ctx.createAnalyser();
  eye.fftSize = 512;
  src.connect(gain).connect(eye).connect(out);
  const t0 = ctx.currentTime;
  src.start();
  const data = new Float32Array(512);
  return {
    stop() {
      try {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
        src.stop(ctx.currentTime + 0.08);
      } catch {
        /* уже скінчилась */
      }
    },
    progress: () => Math.min(1, ((ctx.currentTime - t0) * rate) / buffer.duration),
    level() {
      eye.getFloatTimeDomainData(data);
      let m = 0;
      for (const v of data) m += v * v;
      return Math.min(1, Math.sqrt(m / data.length) * 2.6);
    },
  };
}

/** Грає те, що каже сервер: новий play.id — нова плівка, null — тиша */
export function usePlay(play: Pick<RevPlay, "id" | "clip" | "rate"> | null) {
  const now = useRef<{ sound: Sound | null; play: Pick<RevPlay, "id">; from: number } | null>(null);
  useEffect(() => {
    if (!play) return;
    let gone = false;
    const mine = { sound: null as Sound | null, play, from: performance.now() };
    now.current = mine;
    void playClip(play.clip, play.rate).then((s) => {
      if (gone) s?.stop();
      else {
        mine.sound = s;
        mine.from = performance.now();
      }
    });
    return () => {
      gone = true;
      mine.sound?.stop();
      if (now.current === mine) now.current = null;
    };
  }, [play?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return now;
}
