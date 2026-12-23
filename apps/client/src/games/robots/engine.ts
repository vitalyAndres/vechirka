import { speaker } from "../../lib/synth";
import { isMuted } from "../../lib/sfx";

/** Безперервні звуки арени: виття пили й гул вогню. Гучність і висота йдуть за найгучнішою машиною */
export function startEngine() {
  let nodes: { ctx: AudioContext; saw: OscillatorNode; whine: OscillatorNode; sawGain: GainNode; fireGain: GainNode; stop: () => void } | null = null;
  const build = () => {
    const s = speaker();
    if (!s) return;
    const { ctx, out } = s;
    const gain = (v = 0) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    const saw = ctx.createOscillator();
    saw.type = "sawtooth";
    const whine = ctx.createOscillator();
    whine.type = "triangle";
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1700;
    const sawGain = gain();
    saw.connect(lp);
    whine.connect(lp);
    lp.connect(sawGain).connect(out);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let low = 0;
    for (let i = 0; i < d.length; i++) d[i] = (low += (Math.random() * 2 - 1 - low) * 0.22) * 2.2 * (0.75 + 0.25 * Math.sin((i / d.length) * Math.PI * 2 * 14));
    const roar = ctx.createBufferSource();
    roar.buffer = buf;
    roar.loop = true;
    const fireGain = gain();
    roar.connect(fireGain).connect(out);
    saw.start();
    whine.start();
    roar.start();
    nodes = { ctx, saw, whine, sawGain, fireGain, stop: () => [saw, whine, roar].forEach((n) => n.stop()) };
  };
  return {
    set(saw: number, fire: number) {
      if (isMuted()) saw = fire = 0;
      if (!nodes) {
        if (!saw && !fire) return;
        build();
        if (!nodes) return;
      }
      const { ctx, saw: a, whine, sawGain, fireGain } = nodes!;
      const t = ctx.currentTime;
      a.frequency.setTargetAtTime(70 + saw * 210, t, 0.06);
      whine.frequency.setTargetAtTime(300 + saw * 980, t, 0.06);
      sawGain.gain.setTargetAtTime(saw > 0.08 ? 0.012 + saw * 0.034 : 0, t, 0.07);
      fireGain.gain.setTargetAtTime(fire ? 0.2 : 0, t, fire ? 0.05 : 0.12);
    },
    stop() {
      nodes?.stop();
      nodes = null;
    },
  };
}
