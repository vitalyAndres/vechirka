import "./film.css";

/** Упаковка продукту: форма й кольори залежать від назви, тож той самий товар завжди впізнати */
const K = "#20141a";
const S = { stroke: K, strokeWidth: 7, strokeLinejoin: "round" } as const;
const PAINT: [string, string, string][] = [
  ["#e0433a", "#ffd34d", "#8f1f1c"],
  ["#2f6fd6", "#fff4d6", "#173f86"],
  ["#1f9a72", "#ffe27a", "#0e5a42"],
  ["#7a3fb8", "#ffd9f0", "#46206f"],
  ["#f08a24", "#fff", "#a3520a"],
  ["#e0287d", "#d8fff4", "#8c0f49"],
  ["#20a3b8", "#fff0a8", "#0d5f6d"],
];

export function hashOf(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Назва рядками, щоб стала на етикетку */
export function wrapName(name: string, max: number, rows = 4): string[] {
  const out: string[] = [];
  for (let w of name.replace(/-(?=\p{L})/gu, "- ").split(/\s+/).filter(Boolean)) {
    // Задовге слово переносимо навпіл, а не стискаємо до крихт
    while (w.length > max + 3) {
      const cut = Math.min(max, Math.ceil(w.length / 2));
      out.push(w.slice(0, cut) + "-");
      w = w.slice(cut);
    }
    const last = out.at(-1);
    if (last && !last.endsWith("-") && last.length + 1 + w.length <= max) out[out.length - 1] = `${last} ${w}`;
    else out.push(w);
  }
  if (out.length > rows) return [...out.slice(0, rows - 1), `${out[rows - 1].slice(0, max - 1)}…`];
  return out;
}

function Label({ name, x, y, w, h, fill, ink }: { name: string; x: number; y: number; w: number; h: number; fill: string; ink: string }) {
  const lines = wrapName(name, 11);
  const longest = Math.max(...lines.map((l) => l.length), 4);
  const size = Math.min(40, (w - 14) / (longest * 0.88), (h - 14) / (lines.length * 1.08));
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={9} fill={fill} {...S} strokeWidth={5} />
      <text textAnchor="middle" className="font-display" fontWeight={900} fontSize={size} fill={ink}>
        {lines.map((l, i) => (
          <tspan key={i} x={x + w / 2} y={y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.08 + size * 0.35}>
            {l}
          </tspan>
        ))}
      </text>
    </g>
  );
}

/** Коробка 240×300, низ на y=300 */
export function Pack({ name, look = name }: { name: string; look?: string }) {
  const h = hashOf(look);
  const [main, tag, dark] = PAINT[h % PAINT.length];
  const label = (x: number, y: number, w: number, hh: number) => <Label name={name} x={x} y={y} w={w} h={hh} fill={tag} ink={dark} />;
  switch ((h >>> 5) % 6) {
    case 0: // коробка
      return (
        <g>
          <path d="M30 40L64 14H232L206 40ZM206 40L232 14V268L206 300Z" fill={dark} {...S} />
          <rect x={30} y={40} width={176} height={260} fill={main} {...S} />
          <path d="M30 236L206 196V300H30Z" fill={dark} opacity={0.45} />
          {label(40, 78, 156, 116)}
          <circle cx={168} cy={258} r={24} fill={tag} {...S} strokeWidth={5} />
          <path d="M157 258l8 9 15-18" fill="none" stroke={dark} strokeWidth={7} strokeLinecap="round" />
        </g>
      );
    case 1: // пляшка
      return (
        <g>
          <rect x={92} y={2} width={56} height={34} rx={7} fill={tag} {...S} />
          <path d="M98 36H142V76C196 96 204 122 204 156V276Q204 300 180 300H60Q36 300 36 276V156C36 122 44 96 98 76Z" fill={main} {...S} />
          <path d="M58 150V270" stroke="#fff" strokeWidth={11} strokeLinecap="round" opacity={0.4} />
          {label(44, 142, 152, 112)}
        </g>
      );
    case 2: // слоїк
      return (
        <g>
          <path d="M34 84Q22 96 22 120V270Q22 300 52 300H188Q218 300 218 270V120Q218 96 206 84Z" fill={main} {...S} />
          <rect x={34} y={36} width={172} height={50} rx={9} fill={dark} {...S} />
          <path d="M58 44V78M84 44V78M110 44V78M136 44V78M162 44V78M186 44V78" stroke={main} strokeWidth={5} />
          <path d="M42 126V256" stroke="#fff" strokeWidth={11} strokeLinecap="round" opacity={0.4} />
          {label(40, 134, 160, 118)}
        </g>
      );
    case 3: // тюбик
      return (
        <g>
          <path d="M40 20H200L180 250H60Z" fill={main} {...S} />
          <rect x={32} y={6} width={176} height={24} rx={4} fill={dark} {...S} />
          <rect x={78} y={250} width={84} height={50} rx={8} fill={tag} {...S} />
          <path d="M96 256V294M120 256V294M144 256V294" stroke={dark} strokeWidth={5} />
          {label(52, 70, 136, 118)}
        </g>
      );
    case 4: // бляшанка
      return (
        <g>
          <path d="M34 44V262C34 312 206 312 206 262V44Z" fill={main} {...S} />
          <path d="M34 226C80 262 160 262 206 226V262C206 312 34 312 34 262Z" fill={dark} opacity={0.5} />
          <ellipse cx={120} cy={44} rx={86} ry={24} fill="#d5dae2" {...S} />
          <path d="M104 40h26q14 0 14 8t-14 6h-20z" fill="#8f98a5" {...S} strokeWidth={4} />
          {label(44, 98, 152, 116)}
        </g>
      );
    default: // пакет
      return (
        <g>
          <path d="M34 34C52 58 40 250 28 300H212C200 250 188 58 206 34Z" fill={main} {...S} />
          <path d="M28 14H212V40L200 34 188 40 176 34 164 40 152 34 140 40 128 34 116 40 104 34 92 40 80 34 68 40 56 34 44 40 28 34Z" fill={dark} {...S} />
          <path d="M58 70C66 130 62 220 52 276" stroke="#fff" strokeWidth={11} strokeLinecap="round" opacity={0.35} fill="none" />
          {label(44, 104, 152, 120)}
        </g>
      );
  }
}

export function PackIcon({ name, look, size }: { name: string; look?: string; size: number }) {
  return (
    <svg viewBox="8 -4 236 312" height={size} width={size * 0.76} className="ad-pack shrink-0" aria-hidden>
      <Pack name={name} look={look} />
    </svg>
  );
}
