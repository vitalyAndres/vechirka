import { useEffect } from "react";
import { runningAudio, sfx, sfxVolume } from "../../lib/sfx";
import { useMusicHold } from "../../lib/music";

/**
 * Ніч замість музики: тихий гул міста, цвіркуни, краплі з ринви, подеколи виття за околицею.
 * Лише на ТВ. Удень музика повертається.
 */
export function useNightTown(on: boolean, rain: boolean) {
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
      const len = a.sampleRate * 4;
      const buf = a.createBuffer(1, len, a.sampleRate);
      const d = buf.getChannelData(0);
      let low = 0;
      for (let i = 0; i < len; i++) d[i] = low = low * 0.985 + (Math.random() * 2 - 1) * 0.07;
      const fade = a.sampleRate / 2;
      for (let i = 0; i < fade; i++) d[len - 1 - i] = d[len - 1 - i] * (i / fade) + d[i] * (1 - i / fade);
      const k = sfxVolume() / 0.7;
      const out = a.createGain();
      out.gain.setValueAtTime(0.0001, a.currentTime);
      out.gain.linearRampToValueAtTime(1, a.currentTime + 2.5);
      out.connect(a.destination);
      const src = a.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const f = a.createBiquadFilter();
      f.type = rain ? "highpass" : "lowpass";
      f.frequency.value = rain ? 900 : 260;
      const g = a.createGain();
      g.gain.value = (rain ? 0.55 : 0.16) * k;
      src.connect(f).connect(g).connect(out);
      src.start();
      // цвіркун: тонкий тон, що переривчасто тремтить
      const nodes: OscillatorNode[] = [];
      if (!rain)
        for (const [freq, beat, vol] of [
          [4300, 17, 0.006],
          [4720, 13, 0.004],
        ]) {
          const o = a.createOscillator();
          o.frequency.value = freq;
          const trem = a.createOscillator();
          trem.type = "square";
          trem.frequency.value = beat;
          const slow = a.createOscillator();
          slow.frequency.value = beat / 34;
          const depth = a.createGain();
          depth.gain.value = vol * k;
          const v = a.createGain();
          v.gain.value = 0;
          trem.connect(depth).connect(v.gain);
          const gate = a.createGain();
          gate.gain.value = 0.4;
          const gd = a.createGain();
          gd.gain.value = 0.4;
          slow.connect(gd).connect(gate.gain);
          o.connect(v).connect(gate).connect(out);
          for (const n of [o, trem, slow]) {
            n.start();
            nodes.push(n);
          }
        }
      stop = () => {
        out.gain.cancelScheduledValues(a.currentTime);
        out.gain.setTargetAtTime(0, a.currentTime, 0.4);
        for (const n of [src, ...nodes]) n.stop(a.currentTime + 2);
      };
    };
    start();
    const poll = setInterval(start, 1500);
    const life = setInterval(() => {
      if (!runningAudio()) return;
      if (rain ? Math.random() < 0.8 : Math.random() < 0.25) sfx.plop();
    }, 5200);
    const howl = setTimeout(() => runningAudio() && sfx.howl(), 8200);
    return () => {
      clearInterval(poll);
      clearInterval(life);
      clearTimeout(howl);
      stop?.();
    };
  }, [on, rain]);
}
