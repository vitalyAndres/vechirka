import confetti from "canvas-confetti";

const COLORS = ["#FF4D4F", "#FFC53D", "#5CDBD3", "#9254DE", "#F759AB", "#FFF8EC"];

export function burst(opts: { x?: number; y?: number; power?: number } = {}) {
  const { x = 0.5, y = 0.6, power = 1 } = opts;
  void confetti({
    particleCount: Math.round(120 * power),
    spread: 80,
    startVelocity: 45 * power,
    origin: { x, y },
    colors: COLORS,
    scalar: 1.2,
    disableForReducedMotion: true,
  });
}

/** Святковий салют з боків — для фіналу */
export function celebrate(durationMs = 2500) {
  const end = Date.now() + durationMs;
  const frame = () => {
    void confetti({ particleCount: 6, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors: COLORS, disableForReducedMotion: true });
    void confetti({ particleCount: 6, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors: COLORS, disableForReducedMotion: true });
    if (Date.now() < end) requestAnimationFrame(frame);
  };
  frame();
}
