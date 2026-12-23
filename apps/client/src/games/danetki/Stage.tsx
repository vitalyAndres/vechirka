import { memo } from "react";
import { SHAPES } from "./shapes";

interface Item {
  shape: string;
  x: number;
  y: number;
  h: number;
  flip: boolean;
}
const parse = (scene: string): Item[] =>
  scene
    .split(";")
    .map((s) => s.trim().split(/\s+/))
    .filter((a) => SHAPES[a[0]])
    .map(([shape, x, y, h, f]) => ({ shape, x: +x, y: +y, h: +h, flip: f === "f" }));

/** Світять самі, без палички */
const FREE = new Set(["moon", "sun", "star", "water", "window", "zigzag", "zzz", "wavesnd", "exclaim", "bridge", "pendant"]);
/** Висять на нитках згори */
const HUNG = new Set(["frame", "board", "clock", "lamp", "exitman"]);

function Puppet({ it, i, drop }: { it: Item; i: number; drop?: number }) {
  const { shape, x, y, h, flip } = it;
  const k = h / 100;
  const hung = HUNG.has(shape) && y < 60;
  const rod = !hung && !FREE.has(shape) && y < 78;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={drop === undefined ? "dn-puppet" : "dn-puppet dn-drop"} style={{ animationDelay: drop === undefined ? `${-i * 1.37}s` : `${drop}ms, ${-i * 0.9}s` }}>
        {rod && <path d={`M0 -1V${92 - y}`} className="dn-rod" />}
        {hung && <path d={`M${-h * 0.2} ${-h * 0.97}V${-y - 4}M${h * 0.2} ${-h * 0.97}V${-y - 4}`} className="dn-rod" />}
        <g transform={`scale(${flip ? -k : k} ${k})`}>{SHAPES[shape]()}</g>
      </g>
    </g>
  );
}

/**
 * Полотно театру тіней. `reveal` — тіні, яких бракувало: спускаються кольоровими.
 * `id` потрібен, щоб градієнти двох полотен на сторінці не плутались.
 */
export const Stage = memo(function Stage({ hue, scene, reveal, id = "a", shown = 99 }: { hue: number; scene: string; reveal?: string; id?: string; shown?: number }) {
  const items = parse(scene);
  // Колір знахідки — навпроти кольору сцени; болотних відтінків уникаємо
  const op = (hue + 176) % 360;
  const gel = op > 34 && op < 112 ? "hsl(16 82% 38%)" : `hsl(${op} 74% 29%)`;
  const extra = reveal ? parse(reveal).slice(0, shown) : [];
  return (
    <svg viewBox="0 0 160 90" className="dn-cloth" preserveAspectRatio="xMidYMid slice" style={{ "--h": hue, "--gel": gel } as React.CSSProperties} aria-hidden>
      <defs>
        <radialGradient id={`dn-light-${id}`} cx="50%" cy="46%" r="68%">
          <stop offset="0" stopColor={`hsl(${hue} 72% 85%)`} />
          <stop offset="0.45" stopColor={`hsl(${hue} 56% 64%)`} />
          <stop offset="0.8" stopColor={`hsl(${(hue + 348) % 360} 48% 38%)`} />
          <stop offset="1" stopColor={`hsl(${(hue + 340) % 360} 46% 18%)`} />
        </radialGradient>
        <linearGradient id={`dn-floor-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#140d14" stopOpacity="0.5" />
          <stop offset="1" stopColor="#140d14" stopOpacity="0.95" />
        </linearGradient>
        <pattern id={`dn-weave-${id}`} width="1.1" height="1.1" patternUnits="userSpaceOnUse">
          <path d="M0 0.3H1.1M0.3 0V1.1" stroke="#2a1620" strokeOpacity="0.1" strokeWidth="0.22" />
        </pattern>
      </defs>
      <rect width="160" height="90" fill={`url(#dn-light-${id})`} />
      <circle cx="80" cy="42" r="46" className="dn-glow" />
      <path d="M0 80Q80 77.5 160 80V90H0Z" fill={`url(#dn-floor-${id})`} />
      <g className="dn-shadows">
        {items.map((it, i) => (
          <Puppet key={i} it={it} i={i} />
        ))}
      </g>
      <g className="dn-found">
        {extra.map((it, i) => (
          <Puppet key={i} it={it} i={i} drop={i * 260} />
        ))}
      </g>
      <rect width="160" height="90" fill={`url(#dn-weave-${id})`} />
      {/* Складки полотна */}
      <g className="dn-folds">
        <path d="M22 0Q19 45 23 90M61 0Q64 45 60 90M99 0Q96 45 100 90M138 0Q141 45 137 90" />
      </g>
    </svg>
  );
});
