import { useEffect } from "react";
import { runningAudio, sfx, sfxVolume } from "../../lib/sfx";
import { useMusicHold } from "../../lib/music";

/**
 * Нічна тиша замість музики: вітер у комині, що то стихає, то дме, й подеколи скрип.
 * Лише на ТВ і лише коли звук уже дозволено.
 */
export function useNightAmbience(on: boolean) {
  useMusicHold(on);
  useEffect(() => {
    if (!on) return;
    let stop: (() => void) | null = null;
    const start = () => {
      const a = runningAudio();
      if (!a) {
        stop?.();
        stop = null;
        return;
      }
      if (stop) return;
      const buf = a.createBuffer(1, a.sampleRate * 4, a.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) d[i] = last = last * 0.97 + (Math.random() * 2 - 1) * 0.12;
      // Кінець плавно переходить у початок — петлю не чути
      const fade = a.sampleRate / 2;
      for (let i = 0; i < fade; i++) d[d.length - 1 - i] = d[d.length - 1 - i] * (i / fade) + d[i] * (1 - i / fade);
      const src = a.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const band = a.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 340;
      band.Q.value = 1.6;
      const gain = a.createGain();
      gain.gain.setValueAtTime(0.0001, a.currentTime);
      gain.gain.linearRampToValueAtTime((0.13 * sfxVolume()) / 0.7, a.currentTime + 3);
      const gust = a.createOscillator();
      gust.frequency.value = 0.07;
      const depth = a.createGain();
      depth.gain.value = 190;
      gust.connect(depth).connect(band.frequency);
      src.connect(band).connect(gain).connect(a.destination);
      src.start();
      gust.start();
      stop = () => {
        gain.gain.cancelScheduledValues(a.currentTime);
        gain.gain.setTargetAtTime(0, a.currentTime, 0.4);
        src.stop(a.currentTime + 2);
        gust.stop(a.currentTime + 2);
      };
    };
    start();
    const poll = setInterval(start, 1500);
    const creaks = setInterval(() => Math.random() < 0.35 && runningAudio() && sfx.creak(), 17_000);
    return () => {
      clearInterval(poll);
      clearInterval(creaks);
      stop?.();
    };
  }, [on]);
}
