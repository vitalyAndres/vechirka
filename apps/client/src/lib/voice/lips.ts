import { mouth, onSpeaking } from "../speech";

/**
 * Рух рота в такт голосу. Елементу з data-mouth="0.3 1.1" щокадру ставимо scaleY між цими числами
 * (data-mouth="0 18 deg" — поворот, для дзьоба)
 * за справжньою гучністю репліки: рот закритий у паузах і широко відкритий на вигуках.
 */
let frame = 0;
let open = 0;

function tick() {
  frame = requestAnimationFrame(tick);
  open += (mouth() - open) * 0.55;
  for (const el of document.querySelectorAll<SVGElement>("[data-mouth]")) {
    const [lo, hi, turn] = el.dataset.mouth!.split(" ");
    const v = (+lo + (+hi - +lo) * open).toFixed(3);
    el.style.transform = turn ? `rotate(${v}deg)` : `scaleY(${v})`;
  }
}

/** Викликати один раз на екрані ведучого */
export function moveLips(): () => void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  const off = onSpeaking((on) => {
    cancelAnimationFrame(frame);
    if (on) frame = requestAnimationFrame(tick);
  });
  return () => {
    off();
    cancelAnimationFrame(frame);
  };
}
