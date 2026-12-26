import { memo } from "react";

const INK = "#24130c";

/** Вінок часнику чи цибулі на мотузці */
const Braid = ({ x, y, n, color, tone }: { x: number; y: number; n: number; color: string; tone: string }) => (
  <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth="4" strokeLinejoin="round">
    <path d={`M0-40V${n * 27}`} stroke="#b98148" strokeWidth="7" />
    {Array.from({ length: n * 2 }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      const cy = Math.floor(i / 2) * 27 + (i % 2 ? 13 : 0);
      return (
        <g key={i} transform={`translate(${side * 14} ${cy}) rotate(${side * -24})`}>
          <path d="M0-22Q5-13 14-7Q21 7 9 16Q0 21-9 16Q-21 7-14-7Q-5-13 0-22Z" fill={color} />
          <path d="M-4-10Q-9 4-3 15M4-10Q9 4 3 15" fill="none" stroke={tone} strokeWidth="2.600" />
        </g>
      );
    })}
  </g>
);

/** Льох: побілені стіни, склепіння з дверима нагору, сволок, цибуля, лампа */
export const Pantry = memo(function Pantry() {
  const bricks: [number, number][] = [[610, 236], [640, 172], [694, 122], [768, 96], [832, 96], [906, 122], [960, 172], [990, 236]];
  return (
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <radialGradient id="zk-glow" cx=".5" cy=".18" r=".8">
            <stop offset="0" stopColor="#ffe2a0" stopOpacity=".62" />
            <stop offset=".45" stopColor="#f3b45a" stopOpacity=".18" />
            <stop offset="1" stopColor="#1c0f12" stopOpacity=".72" />
          </radialGradient>
          <linearGradient id="zk-day" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff0bf" />
            <stop offset="1" stopColor="#e2a65a" />
          </linearGradient>
          <pattern id="zk-stone" width="210" height="116" patternUnits="userSpaceOnUse">
            <rect width="210" height="116" fill="#a98a78" />
            <g fill="none" stroke="#8d6f60" strokeWidth="3.500" strokeLinecap="round">
              <path d="M8 6Q60 1 118 7Q122 30 114 54Q58 60 10 53Q3 30 8 6zM130 6Q170 1 204 8Q208 32 202 54Q164 58 128 52Q124 28 130 6zM-30 64Q20 58 62 64Q68 88 60 112Q14 116-32 110M74 64Q130 58 182 65Q188 90 180 111Q126 116 74 110Q68 88 74 64zM194 64Q220 60 240 64M194 64Q188 90 196 111" />
            </g>
          </pattern>
        </defs>
        <rect width="1600" height="900" fill="url(#zk-stone)" />
        <rect y="748" width="1600" height="152" fill="#4a2f22" />
        <path d="M0 748H1600M0 800H1600M0 856H1600M190 748L150 900M470 748L446 900M800 748V900M1130 748L1154 900M1410 748L1450 900" stroke="#36211a" strokeWidth="5" />
        {/* Двері нагору */}
        <path d="M600 760V300Q600 92 800 92Q1000 92 1000 300V760Z" fill="#6d4e42" stroke={INK} strokeWidth="8" />
        <path d="M648 760V304Q648 142 800 142Q952 142 952 304V760Z" fill="url(#zk-day)" stroke={INK} strokeWidth="8" />
        {bricks.map(([x, y], i) => (
          <path key={i} d="M-16-26L16-26L20 26L-20 26Z" transform={`translate(${x} ${y}) rotate(${-80 + i * 22.8})`} fill="#8c6353" stroke={INK} strokeWidth="5" />
        ))}
        <g stroke={INK} strokeWidth="6" strokeLinejoin="round">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <path key={i} d={`M${652 + i * 14} ${756 - i * 58}V${698 - i * 58}H${948 - i * 14}V${756 - i * 58}Z`} fill={i % 2 ? "#a9744a" : "#94623b"} />
          ))}
        </g>
        {/* Сволок і скарби на ньому */}
        <path d="M0 40H1600V96H0Z" fill="#5d3a24" stroke={INK} strokeWidth="7" />
        <path d="M30 60H380M520 78H900M1050 58H1480" stroke="#7d5334" strokeWidth="5" strokeLinecap="round" />
        <Braid x={556} y={134} n={5} color="#d08a3a" tone="#8c5418" />
        <Braid x={1046} y={134} n={4} color="#efe6d6" tone="#b3a28c" />
        <g stroke={INK} strokeWidth="4.500">
          <path d="M800 96V150" />
          <path d="M772 172Q774 148 800 148Q826 148 828 172Z" fill="#4d5a52" />
          <circle cx="800" cy="184" r="17" fill="#fff3c4" />
        </g>
        {/* Віник і бочка */}
        <g stroke={INK} strokeWidth="6" strokeLinejoin="round">
          <path d="M1058 460L1090 700" stroke="#b98148" strokeWidth="13" />
          <path d="M1070 690L1050 812H1146L1110 690Z" fill="#d9a441" />
          <path d="M1074 728H1118M1072 700L1068 812M1092 700V812M1108 700L1122 812" fill="none" strokeWidth="4" />
          <path d="M476 640Q458 720 478 806H588Q608 720 590 640Z" fill="#94623b" />
          <ellipse cx="533" cy="640" rx="57" ry="13" fill="#b98148" />
          <path d="M467 684Q533 702 599 684M467 764Q533 782 599 764" fill="none" stroke="#4d5a52" strokeWidth="11" />
        </g>
        <rect width="1600" height="900" fill="url(#zk-glow)" />
      </svg>
  );
});
