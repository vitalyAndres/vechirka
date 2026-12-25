import { useEffect } from "react";
import { sfx } from "../../lib/sfx";
import { runningAudio, sfxVolume } from "../../lib/sfx";
import { useMusicHold } from "../../lib/music";
import { bell, noise, tone } from "../../lib/synth";
import type { Cue } from "./theatre";

/**
 * Замість музики — сам потяг: низький гул, вітер у щілинах і стукіт на стиках. Коли страшно, стукає частіше.
 * Лише на ТВ і лише коли звук уже дозволено.
 */
export function useTrainAmbience(on: boolean, pace: number) {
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
      for (let i = 0; i < d.length; i++) d[i] = last = last * 0.985 + (Math.random() * 2 - 1) * 0.09;
      // Кінець плавно переходить у початок — петлю не чути
      const fade = a.sampleRate / 2;
      for (let i = 0; i < fade; i++) d[d.length - 1 - i] = d[d.length - 1 - i] * (i / fade) + d[i] * (1 - i / fade);
      const src = a.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const low = a.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 170;
      const wind = a.createBiquadFilter();
      wind.type = "bandpass";
      wind.frequency.value = 520;
      wind.Q.value = 3.2;
      const windGain = a.createGain();
      windGain.gain.value = 0.55;
      const out = a.createGain();
      out.gain.setValueAtTime(0.0001, a.currentTime);
      out.gain.linearRampToValueAtTime((0.2 * sfxVolume()) / 0.7, a.currentTime + 2.5);
      // Далекий акорд, який ніяк не розв'яжеться
      const pad = a.createGain();
      pad.gain.value = 0.035;
      const oscs = [55, 58.27, 82.4].map((f) => {
        const o = a.createOscillator();
        o.type = "triangle";
        o.frequency.value = f;
        o.connect(pad);
        return o;
      });
      const gust = a.createOscillator();
      gust.frequency.value = 0.06;
      const depth = a.createGain();
      depth.gain.value = 260;
      gust.connect(depth).connect(wind.frequency);
      src.connect(low).connect(out);
      src.connect(wind).connect(windGain).connect(out);
      pad.connect(out);
      out.connect(a.destination);
      src.start();
      gust.start();
      for (const o of oscs) o.start();
      stop = () => {
        out.gain.cancelScheduledValues(a.currentTime);
        out.gain.setTargetAtTime(0, a.currentTime, 0.4);
        for (const n of [src, gust, ...oscs]) n.stop(a.currentTime + 2);
      };
    };
    start();
    const poll = setInterval(start, 1500);
    const creaks = setInterval(() => Math.random() < 0.3 && runningAudio() && sfx.creak(), 16_000);
    return () => {
      clearInterval(poll);
      clearInterval(creaks);
      stop?.();
    };
  }, [on]);
  useEffect(() => {
    if (!on || !pace) return;
    const clack = () => {
      if (!runningAudio()) return;
      [0, 0.13, 0.42, 0.55].forEach((at, i) => noise(0.05, 0.075, at / pace, 230 - i * 20, { to: 90, wet: 0.25, pan: i < 2 ? -0.2 : 0.2 }));
    };
    const id = setInterval(clack, 1500 / pace);
    return () => clearInterval(id);
  }, [on, pace]);
}

const NOTES = [57, 60, 64, 67];
/** Звуки сцен: здебільшого зі спільного набору */
export function cue(c: Cue, v = 1) {
  if (!runningAudio()) return;
  switch (c) {
    case "whistle":
      return sfx.train();
    case "slam":
      noise(0.22, 0.4, 0, 190, { to: 60, wet: 0.5 });
      return tone({ freq: 74, to: 36, dur: 0.5, vol: 0.34, wet: 0.4 });
    case "knock":
      [0, 0.17].forEach((at) => (noise(0.07, 0.42, at, 330, { to: 120, wet: 0.45 }), tone({ freq: 105, to: 62, dur: 0.16, vol: 0.32, delay: at, wet: 0.3 })));
      return;
    case "steps":
      for (let i = 0; i < 9; i++) noise(0.07, 0.11, i * 0.62, 210, { to: 90, wet: 0.6, pan: -0.8 + i * 0.2 });
      return;
    case "door":
      return sfx.creak();
    case "wind":
      return noise(1.7, 0.34, 0, 900, { to: 260, wet: 0.4, attack: 0.05 });
    case "scream":
      // Не крик, а його луна: згори вниз, як свисток, що віддаляється
      [1, 1.013].forEach((k) => tone({ freq: 980 * k, to: 170 * k, dur: 1.25, type: "sawtooth", vol: 0.055, lp: 1900, lpTo: 420, vib: 65, wet: 0.95 }));
      return;
    case "glass":
      [2900, 3700, 4600, 5300].forEach((f, i) => bell(f * (0.95 + Math.random() * 0.1), 0.5, 0.07, i * 0.035, { ratio: 1.7, bright: 2, wet: 0.5 }));
      return noise(0.24, 0.3, 0, 5200, { to: 2200, wet: 0.3 });
    case "drink":
      return [0, 0.13, 0.27].forEach((at) => tone({ freq: 230 + Math.random() * 60, to: 420, dur: 0.07, vol: 0.12 * v, delay: at }));
    case "zap":
      return sfx.zap();
    case "poof":
      return sfx.puff();
    case "lamp":
      // Семафор: у кожного вогню свій тон — допомагає запам'ятати
      return v > 1 ? bell(440 * 2 ** ((NOTES[v - 2] - 69) / 12), 0.55, 0.2, 0, { ratio: 2, bright: 1, wet: 0.4 }) : bell(720, 0.4, 0.1, 0, { ratio: 1.5, wet: 0.5 });
    case "rumble":
      return noise(0.5 + v * 0.6, 0.2 * v + 0.08, 0, 140, { to: 60, wet: 0.35 });
    case "eat":
      sfx.growl();
      return;
    case "laugh":
      for (let i = 0; i < 5; i++) tone({ freq: 330 - i * 26, to: 240 - i * 22, dur: 0.13, type: "sawtooth", vol: 0.06, lp: 900, delay: i * 0.15, wet: 0.8 });
      return;
    case "squeak":
      return tone({ freq: 1500 + Math.random() * 500, to: 1900 + Math.random() * 400, dur: 0.09, type: "triangle", vol: 0.045 * v, wet: 0.3 });
    case "swap":
      sfx.whoosh();
      return [76, 71, 64].forEach((m, i) => bell(440 * 2 ** ((m - 69) / 12), 0.7, 0.12, i * 0.08, { ratio: 1.41, wet: 0.7 }));
    case "flicker":
      return noise(0.07, 0.2, 0, 3400, { to: 900 });
    case "heart":
      return sfx.heartbeat(0.22);
  }
}
