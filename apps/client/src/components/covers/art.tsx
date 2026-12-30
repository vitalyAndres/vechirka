import { SHAPES } from "../../games/danetki/shapes";
import type { ReactNode } from "react";
import { Dummy } from "../../games/manual/Tolik";
import { CutArt, cutById } from "../cutouts";

/**
 * Обкладинки ігор: плакатні ілюстрації, намальовані кодом (без картинок і без емодзі).
 * Сцена 400×400; головне — у центральних 300 по ширині й не нижче 300: на вузькому постері
 * боки обрізаються, а низ займає назва. Класи cv-* рухаються лише всередині .cover-live (велика афіша).
 */

const INK = "#1a1030";
const CREAM = "#fff4df";

export type Pattern = "rays" | "dots" | "stripes" | "grid" | "waves" | "rings" | "checks" | "plain";

export interface CoverArt {
  /** Тло */
  bg: string;
  /** Другий колір тла — візерунок */
  bg2: string;
  /** Темний тон для плашки з назвою */
  deep: string;
  pattern: Pattern;
  art: ReactNode;
}

/** Група з фірмовим темним контуром */
const O = ({ children, w = 7, ...rest }: { children: ReactNode; w?: number } & React.SVGProps<SVGGElement>) => (
  <g stroke={INK} strokeWidth={w} strokeLinejoin="round" strokeLinecap="round" {...rest}>
    {children}
  </g>
);

const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
};
const wedge = (cx: number, cy: number, r: number, a: number, b: number) => `M${cx} ${cy}L${polar(cx, cy, r, a)}A${r} ${r} 0 0 1 ${polar(cx, cy, r, b)}Z`;
const star = (cx: number, cy: number, r1: number, r2: number, n: number) =>
  Array.from({ length: n * 2 }, (_, i) => polar(cx, cy, i % 2 ? r2 : r1, (i * 180) / n - 90))
    .map((p, i) => (i ? "L" : "M") + p)
    .join("") + "Z";

const Letter = ({ x, y, ch, size = 40, fill = INK }: { x: number; y: number; ch: string; size?: number; fill?: string }) => (
  <text x={x} y={y} fontSize={size} fontWeight={900} textAnchor="middle" dominantBaseline="central" fill={fill} stroke="none" fontFamily="'Unbounded Variable', sans-serif">
    {ch}
  </text>
);

export const COVERS: Record<string, CoverArt> = {
  // Вигадай! — Сом Степанович дивиться на наживку, на яку хтось таки клюне
  bluff: {
    bg: "#17717b",
    bg2: "#208590",
    deep: "#062a38",
    pattern: "waves",
    art: (
      <O>
        <path d="M322 -300V70" stroke={CREAM} strokeWidth={6} />
        <g className="cv-sway" style={{ transformOrigin: "322px 40px" }}>
          <rect x="262" y="66" width="120" height="62" rx="14" fill="#f6c445" transform="rotate(5 322 97)" />
          <path d="M288 90h66M296 108h48" strokeWidth={8} transform="rotate(5 322 97)" />
          <path d="M322 130v28q0 24 -22 24t-20 -20l10 8" fill="none" strokeWidth={8} />
        </g>
        <path d="M44 420Q40 118 176 98q138 20 132 322z" fill="#6d9079" />
        <path d="M80 420q6-104 96-108t96 108z" fill="#c4d3ac" stroke="none" />
        <path d="M94 112Q88 40 178 38t88 72q-88-22-172 2z" fill="#2c4f78" />
        <path d="M90 114q88-30 178-2l18 24q-104-34-214 2z" fill="#16304c" />
        <path d="M166 66a14 14 0 1 0 26 0M179 56v36M168 70h22" fill="none" stroke="#f6c445" strokeWidth={6} />
        <ellipse cx="132" cy="172" rx="29" ry="28" fill="#fdf6df" />
        <ellipse cx="222" cy="170" rx="29" ry="28" fill="#fdf6df" />
        <circle cx="142" cy="164" r="11" fill={INK} stroke="none" />
        <circle cx="233" cy="162" r="11" fill={INK} stroke="none" />
        <path d="M102 144l56-6M194 134q26-16 52 6" fill="none" strokeWidth={11} />
        <path d="M112 236q72 26 136-10" fill="none" strokeWidth={9} />
        <path d="M176 210q-34-18-72 6 26 20 72 6 46 14 72-6-38-22-72-6z" fill="#42604f" />
        <path className="cv-sway" style={{ transformOrigin: "90px 226px" }} d="M88 224Q30 206 6 254M90 240Q46 250 26 300" fill="none" strokeWidth={9} />
      </O>
    ),
  },

  // Хто смішніше? — гусак-конферансьє й дуелянт у мішку
  duel: {
    bg: "#a3283d",
    bg2: "#b8354b",
    deep: "#3a0a16",
    pattern: "stripes",
    art: (
      <O>
        <ellipse cx="200" cy="290" rx="240" ry="54" fill="#ffe7a3" opacity={0.28} stroke="none" />
        <g className="cv-sway" style={{ transformOrigin: "294px 310px" }}>
          <path d="M262 94l18 24h34l18-24q-16-8-36 0-18-8-34 0z" fill="#b98247" />
          <path d="M280 120q-44 16-46 86-10 88 12 104 50 12 100 0 22-16 10-104-2-70-42-86z" fill="#cf9a5a" />
          <path d="M276 120q20 10 40 0" fill="none" stroke="#7a3f22" strokeWidth={10} />
          <ellipse cx="274" cy="176" rx="19" ry="15" fill={INK} />
          <ellipse cx="322" cy="176" rx="19" ry="15" fill={INK} />
          <circle cx="272" cy="176" r="9" fill="#fff" stroke="none" />
          <circle cx="320" cy="176" r="9" fill="#fff" stroke="none" />
          <circle cx="268" cy="177" r="4" fill={INK} stroke="none" />
          <circle cx="316" cy="177" r="4" fill={INK} stroke="none" />
          <path d="M306 246l30-6 6 28-31 6z" fill="#9c6b3a" strokeWidth={5} />
        </g>
        <path d="M66 300Q34 260 34 216q40 26 58 30 22-20 24-42V146q0-52 42-52t40 50q0 28-14 44-8 14 0 30 42 32 38 82-38 14-78 14t-78-14z" fill="#fffaf0" />
        <path d="M96 240q-34 12-30 44 34 12 66-14 2-28-36-30z" fill="#efe3d0" />
        <path d="M150 212l-32-18v38zM150 212l34-18v38z" fill="#f2bd4a" />
        <circle cx="150" cy="213" r="8" fill="#c22f45" />
        <path d="M184 154q26 2 50 10-22 16-50 8z" fill="#d9722b" />
        <path d="M184 134q38-2 62 22-32 10-62 6z" fill="#f79b3e" />
        <circle cx="162" cy="136" r="12" fill="#fff" />
        <circle cx="166" cy="137" r="4" fill={INK} stroke="none" />
        <path d="M146 120l30 7" fill="none" strokeWidth={9} />
        <path d="M118 106h84" fill="none" strokeWidth={12} />
        <path d="M132 104V58q26-10 52 0v46z" fill="#3a2c40" />
        <path d="M132 92h52" stroke="#c22f45" strokeWidth={10} strokeLinecap="butt" />
        <path d="M66 44q12-2 14-14 2 12 14 14-12 2-14 14-2-12-14-14zM330 40q10-2 12-12 2 10 12 12-10 2-12 12-2-10-12-12z" fill="#ffd257" strokeWidth={4} />
      </O>
    ),
  },

  // Аерохокей — шайба між двома битами
  hockey: {
    bg: "#1fb6ff",
    bg2: "#4cc8ff",
    deep: "#06345e",
    pattern: "plain",
    art: (
      <O>
        <path d="M200 -400V800" stroke="#fff" strokeWidth={8} opacity={0.75} />
        <circle cx="200" cy="170" r="104" fill="none" stroke="#fff" strokeWidth={8} opacity={0.75} />
        <g stroke="#fff" strokeWidth={9} opacity={0.9}>
          <path d="M150 226l-46 40M174 244l-34 34M130 200l-34 24" />
        </g>
        <g className="cv-dash">
          <ellipse cx="206" cy="184" rx="50" ry="44" fill="#141027" />
          <ellipse cx="206" cy="172" rx="50" ry="40" fill="#ffcf3a" />
          <ellipse cx="206" cy="170" rx="28" ry="21" fill="none" strokeWidth={5} />
        </g>
        <ellipse cx="102" cy="100" rx="62" ry="56" fill="#b51d32" />
        <ellipse cx="102" cy="86" rx="62" ry="54" fill="#ff4d5e" />
        <ellipse cx="102" cy="74" rx="26" ry="22" fill="#ff9aa3" />
        <ellipse cx="302" cy="268" rx="62" ry="56" fill="#0f7a4f" />
        <ellipse cx="302" cy="254" rx="62" ry="54" fill="#27d18a" />
        <ellipse cx="302" cy="242" rx="26" ry="22" fill="#9df2cb" />
      </O>
    ),
  },

  // Бліц-квіз — грозова хмара цілить блискавкою в дах
  quiz: {
    bg: "#2f2a6e",
    bg2: "#3a3582",
    deep: "#120d3c",
    pattern: "plain",
    art: (
      <O>
        <g stroke="#6d78c9" strokeWidth={5} opacity={0.7}>
          <path d="M40 216l-14 40M84 230l-14 40M330 214l-14 40M372 230l-14 40M296 240l-12 34" />
        </g>
        <path d="M118 400V282l70-50 70 50v118z" fill="#e8a06a" />
        <path d="M100 290l88-64 88 64" fill="none" strokeWidth={18} />
        <path d="M100 290l88-64 88 64" fill="none" stroke="#a5495a" strokeWidth={8} />
        <rect x="166" y="290" width="44" height="44" fill="#ffd257" />
        <path d="M188 290v44" fill="none" />
        <g className="cv-flash">
          <path d="M206 158l-50 60h30l-16 46 62-68h-34z" fill="#ffe14d" />
        </g>
        <g className="cv-sway" style={{ transformOrigin: "200px 100px" }}>
          <path d="M96 190q-52-2-52-50 0-40 38-48 2-50 56-50 20-34 66-30 44 4 56 40 58-8 70 38 40 10 34 52-6 46-58 48z" fill="#8f96bd" />
          <path d="M96 190q-52-2-52-50 40 40 110 22 70 24 128 0 48 12 82-22-6 48-58 50z" fill="#646aa0" stroke="none" />
          <path d="M96 190q-52-2-52-50 0-40 38-48 2-50 56-50 20-34 66-30 44 4 56 40 58-8 70 38 40 10 34 52-6 46-58 48z" fill="none" />
          <ellipse cx="166" cy="104" rx="17" ry="19" fill="#fff" />
          <ellipse cx="238" cy="104" rx="17" ry="19" fill="#fff" />
          <circle cx="170" cy="110" r="7" fill={INK} stroke="none" />
          <circle cx="234" cy="110" r="7" fill={INK} stroke="none" />
          <path d="M142 78l42 14M262 78l-42 14" fill="none" strokeWidth={11} />
          <path d="M166 150q36-20 72 0" fill="none" strokeWidth={9} />
        </g>
      </O>
    ),
  },

  // Чапаєв — шашки летять із дошки
  chapaev: {
    bg: "#d9462f",
    bg2: "#e65b41",
    deep: "#4d1208",
    pattern: "stripes",
    art: (
      <O>
        <path d="M200 150L372 240 200 330 28 240z" fill="#8a5427" />
        <path d="M200 134L372 224 200 314 28 224z" fill="#ffdca6" />
        {[0, 1, 2, 3].flatMap((r) =>
          [0, 1, 2, 3].map((c) => {
            if ((r + c) % 2) return null;
            const x = 200 + (c - r) * 43;
            const y = 134 + (c + r) * 22.5;
            return <path key={`${r}${c}`} d={`M${x} ${y}l43 22.5-43 22.5-43-22.5z`} fill="#6e3a17" stroke="none" />;
          }),
        )}
        <path d="M200 134L372 224 200 314 28 224z" fill="none" />
        <g>
          <path d="M92 216v16a34 18 0 0 0 68 0v-16z" fill="#c9bfae" />
          <ellipse cx="126" cy="216" rx="34" ry="18" fill={CREAM} />
        </g>
        <g className="cv-dash">
          <path d="M218 168v18a38 20 0 0 0 76 0v-18z" fill="#0d0a1c" />
          <ellipse cx="256" cy="168" rx="38" ry="20" fill="#3c3560" />
          <ellipse cx="256" cy="167" rx="20" ry="10" fill="none" strokeWidth={4} />
        </g>
        <g className="cv-float">
          <g transform="rotate(-34 270 76)">
            <path d="M232 70v20a38 20 0 0 0 76 0V70z" fill="#0d0a1c" />
            <ellipse cx="270" cy="70" rx="38" ry="20" fill="#3c3560" />
          </g>
          <g transform="rotate(28 122 84)">
            <path d="M90 80v16a32 17 0 0 0 64 0V80z" fill="#0d0a1c" />
            <ellipse cx="122" cy="80" rx="32" ry="17" fill="#3c3560" />
          </g>
        </g>
        <path d="M170 210h38" stroke="#fff" strokeWidth={9} />
      </O>
    ),
  },

  // Австралійський еліас — кенгуру зі словом у сумці
  alias: {
    bg: "#ff8a2b",
    bg2: "#ffa04d",
    deep: "#5a2200",
    pattern: "rays",
    art: (
      <O>
        <circle cx="200" cy="170" r="118" fill="#ffd34d" />
        <g className="cv-hop">
          <path d="M150 268q-60 10-92-34 40 14 82-14z" fill="#a4561f" />
          <path d="M142 288c-20-60 8-126 62-140 48 10 66 62 54 140z" fill="#c26a29" />
          <path d="M206 160c-10-56-2-88 32-92 40-2 66 30 62 46-4 18-34 16-44 18 2 18-4 30-14 42z" fill="#c26a29" />
          <path d="M228 76c-20-24-22-50-10-60 18 6 28 28 28 54zM254 70c-4-28 6-48 20-52 10 16 4 40-8 58z" fill="#e08a45" />
          <circle cx="258" cy="98" r="7" fill={INK} />
          <path d="M290 108q10 2 10 8" fill="none" />
          <path d="M160 226q40 20 86-2l-6 48q-36 18-72 0z" fill="#e9a768" />
          <g transform="rotate(-8 204 206)">
            <rect x="168" y="178" width="72" height="50" rx="8" fill="#fff" />
            <Letter x={204} y={204} ch="?!" size={28} fill="#d9462f" />
          </g>
          <path d="M156 236q44 22 92 0l-6 40q-40 18-80 0z" fill="#e9a768" />
          <path d="M120 292h72M212 292h64" strokeWidth={16} />
          <path d="M120 292h72M212 292h64" stroke="#a4561f" strokeWidth={6} />
        </g>
      </O>
    ),
  },

  // Ближче до правди — мішень
  closer: {
    bg: "#12a594",
    bg2: "#1fb9a7",
    deep: "#03403a",
    pattern: "rings",
    art: (
      <O>
        <path d="M130 254l-34 56M270 254l34 56" strokeWidth={18} />
        <circle cx="200" cy="160" r="118" fill="#fff" />
        <circle cx="200" cy="160" r="90" fill="#ff4d5e" />
        <circle cx="200" cy="160" r="62" fill="#fff" />
        <circle cx="200" cy="160" r="34" fill="#ff4d5e" />
        <circle cx="200" cy="160" r="10" fill="#ffd23f" />
        <g className="cv-wobble" style={{ transformOrigin: "212px 150px" }}>
          <path d="M212 150L330 52" strokeWidth={13} />
          <path d="M212 150L330 52" stroke="#ffd23f" strokeWidth={5} />
          <path d="M312 66l6-42 26-18 2 34 34 6-22 24z" fill="#7d3cf0" />
        </g>
        <g transform="rotate(-24 128 214)">
          <path d="M128 214l-60 34" strokeWidth={11} />
          <path d="M80 240l-30-2-20 18 26 12 10 24 18-24z" fill="#ffb81f" />
        </g>
      </O>
    ),
  },

  // Цитати мудреців Водопоя — бегемот-філософ
  wisdom: {
    bg: "#3fa7d6",
    bg2: "#5fb9e2",
    deep: "#0b3552",
    pattern: "waves",
    art: (
      <O>
        <circle cx="200" cy="120" r="96" fill="#ffe08a" stroke="none" />
        <path d="M118 96c-22-10-30-36-14-46s38 8 38 30zM282 96c22-10 30-36 14-46s-38 8-38 30z" fill="#8d7bb0" />
        <path d="M108 150c0-64 36-96 92-96s92 32 92 96v60H108z" fill="#a792cc" />
        <path d="M74 214c0-46 50-66 126-66s126 20 126 66-46 70-126 70-126-24-126-70z" fill="#bda9de" />
        <ellipse cx="150" cy="188" rx="13" ry="9" fill={INK} />
        <ellipse cx="250" cy="188" rx="13" ry="9" fill={INK} />
        <path d="M116 232q84 38 168 0" fill="none" />
        <path d="M150 246v20h22v-14M250 246v20h-22v-14" fill="#fff" />
        <circle cx="158" cy="116" r="30" fill="#fff" fillOpacity={0.85} />
        <circle cx="242" cy="116" r="30" fill="#fff" fillOpacity={0.85} />
        <path d="M188 114q12-10 24 0" fill="none" />
        <circle cx="163" cy="120" r="8" fill={INK} />
        <circle cx="237" cy="120" r="8" fill={INK} />
        <path d="M130 74q22-16 44-6M226 68q22-10 44 6" fill="none" stroke="#fff" strokeWidth={11} />
        <path className="cv-wave" d="M-920 286q30-24 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0v600H-920z" fill="#1f78ab" />
        <path className="cv-wave cv-rev" d="M-920 312q30-20 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0v600H-920z" fill="#155a85" />
      </O>
    ),
  },

  // Міні-гольф — острівець із лункою
  golf: {
    bg: "#6bd0ff",
    bg2: "#8bdcff",
    deep: "#0b4a2a",
    pattern: "dots",
    art: (
      <O>
        <ellipse cx="200" cy="262" rx="156" ry="58" fill="#8a5427" />
        <path d="M44 236c0-36 70-58 156-58s156 22 156 58-70 58-156 58S44 272 44 236z" fill="#37c871" />
        <path d="M96 218q40-24 96-26" fill="none" stroke="#8ff0b4" strokeWidth={9} />
        <ellipse cx="244" cy="226" rx="30" ry="12" fill="#0d3a22" />
        <path d="M244 224V54" strokeWidth={12} />
        <path d="M244 224V54" stroke="#fff" strokeWidth={4} />
        <path className="cv-flag" style={{ transformOrigin: "250px 88px" }} d="M250 52c30-12 48 14 86 2l-14 34 14 32c-34 12-54-14-86-2z" fill="#ff4d5e" />
        <path d="M84 132q36-70 82-10 20 28 46 92" fill="none" stroke="#fff" strokeWidth={8} strokeDasharray="2 18" />
        <g className="cv-float">
          <circle cx="98" cy="118" r="30" fill="#fff" />
          <path d="M88 106h.1M104 104h.1M94 122h.1M110 120h.1M102 134h.1" strokeWidth={7} stroke="#b8c4d8" />
        </g>
      </O>
    ),
  },

  // Енімем — бумбокс із золотим ланцюгом
  rap: {
    bg: "#26213f",
    bg2: "#332c57",
    deep: "#0c0918",
    pattern: "stripes",
    art: (
      <O>
        <path d="M118 96V60q0-18 18-18h128q18 0 18 18v36" fill="none" stroke="#c9c4e8" strokeWidth={20} />
        <path d="M118 96V60q0-18 18-18h128q18 0 18 18v36" fill="none" />
        <rect x="58" y="92" width="284" height="164" rx="20" fill="#ff3d81" />
        <rect x="148" y="112" width="104" height="54" rx="8" fill="#ffd23f" />
        <circle cx="176" cy="139" r="13" fill={CREAM} />
        <circle cx="224" cy="139" r="13" fill={CREAM} />
        <path d="M176 139h48" />
        <g className="cv-thump" style={{ transformOrigin: "108px 184px" }}>
          <circle cx="108" cy="184" r="40" fill="#241a4a" />
          <circle cx="108" cy="184" r="20" fill="#43d9c8" />
        </g>
        <g className="cv-thump" style={{ transformOrigin: "292px 184px" }}>
          <circle cx="292" cy="184" r="40" fill="#241a4a" />
          <circle cx="292" cy="184" r="20" fill="#43d9c8" />
        </g>
        <path d="M160 188h80M160 206h80" stroke={CREAM} />
        <path d="M112 250q88 86 176 0" fill="none" strokeWidth={20} />
        <path d="M112 250q88 86 176 0" fill="none" stroke="#ffc21a" strokeWidth={11} strokeDasharray="10 9" />
        <circle cx="200" cy="292" r="30" fill="#ffc21a" />
        <Letter x={200} y={293} ch="Є" size={32} />
      </O>
    ),
  },

  // Емодзі-кіно — хлопавка зі смайлами
  emoji: {
    bg: "#ff6b4a",
    bg2: "#ff8364",
    deep: "#5c140a",
    pattern: "dots",
    art: (
      <O>
        <g className="cv-clap" style={{ transformOrigin: "84px 124px" }}>
          <g transform="rotate(-14 84 124)">
            <path d="M76 82h258v42H76z" fill="#fff" />
            <path d="M104 82l-28 42h34l28-42zM172 82l-28 42h34l28-42zM240 82l-28 42h34l28-42zM308 82l-28 42h34l20-30V82z" fill={INK} stroke="none" />
            <path d="M76 82h258v42H76z" fill="none" />
          </g>
        </g>
        <path d="M76 126h258v156q0 14-14 14H90q-14 0-14-14z" fill="#2f2856" />
        <path d="M76 126h258v36H76z" fill="#fff" />
        <path d="M76 162l28-36h34l-28 36zM144 162l28-36h34l-28 36zM212 162l28-36h34l-28 36zM280 162l28-36h26v10l-20 26z" fill={INK} stroke="none" />
        <path d="M76 126h258v36H76z" fill="none" />
        <circle cx="136" cy="226" r="38" fill="#ffd23f" />
        <path d="M122 216v6M150 216v6M118 236q18 20 36 0" fill="none" />
        <circle cx="236" cy="226" r="38" fill="#ffd23f" />
        <path d="M214 218h18M240 218h18" />
        <circle cx="236" cy="242" r="9" fill="#7a1030" />
        <path d="M292 208l22-18v72l-22-18z" fill="#43d9c8" />
      </O>
    ),
  },

  // Абсурдна інструкція — манекен Толік летить на ракеті за кресленням
  manual: {
    bg: "#2c7f93",
    bg2: "#3a92a7",
    deep: "#0d3440",
    pattern: "grid",
    art: (
      <O>
        <path d="M0 268H400V300H0z" fill="#ffcf3a" />
        <path d="M10 268h30l-22 32h-30zM74 268h30l-22 32H52zM138 268h30l-22 32h-30zM202 268h30l-22 32h-30zM266 268h30l-22 32h-30zM330 268h30l-22 32h-30zM394 268h30l-22 32h-30z" fill={INK} strokeWidth={0} />
        <g transform="rotate(-5 250 130)">
          <path d="M176 34H352V232H176z" fill="#fdfbf3" />
          <path d="M176 34H214V68H176z" fill={INK} />
          <Letter x={195} y={62} ch="1" size={28} fill="#fff" />
          <path d="M196 206H330M196 190H300" fill="none" strokeWidth={5} />
          <g transform="translate(262 172) scale(1.04) translate(-50 -98)" strokeWidth={4}>
            <CutArt cut={cutById("toilet")!} />
          </g>
          <path d="M300 58q30 6 28 40M328 98l-10-10M328 98l9-11" fill="none" stroke="#d1361f" strokeWidth={6} />
        </g>
        <g className="cv-float">
          <g transform="translate(34 66) scale(1.82)" strokeWidth={0}>
            <Dummy pose="hold" hurt={2} />
          </g>
        </g>
      </O>
    ),
  },

  // Склади казку — кіт у окулярах читає книжку, з якої лізуть герої
  tale: {
    bg: "#a8281c",
    bg2: "#bd3a2a",
    deep: "#3a0d08",
    pattern: "dots",
    art: (
      <O>
        <path d="M112 236Q96 150 200 138 304 150 288 236z" fill="#6f7687" />
        <path d="M134 78L118 6 176 36M266 78L282 6 224 36" fill="#6f7687" />
        <path d="M138 58l-4-26 24 14M262 58l4-26-24 14" fill="#f3b7c2" strokeWidth={4} />
        <path d="M200 28q84 0 84 74 0 70-84 74-84-4-84-74 0-74 84-74z" fill="#7d8597" />
        <path d="M182 32v22M200 30v28M218 32v22" stroke="#4f5566" strokeWidth={8} />
        <path d="M200 116q44-2 48 30-10 28-48 30-38-2-48-30 4-32 48-30z" fill="#fffaf0" strokeWidth={5} />
        <circle cx="164" cy="98" r="27" fill="#fff" />
        <circle cx="236" cy="98" r="27" fill="#fff" />
        <path d="M191 96q9-6 18 0" fill="none" stroke="#ffcf3a" strokeWidth={7} />
        <g fill={INK} strokeWidth={0}>
          <ellipse cx="168" cy="106" rx="9" ry="12" />
          <ellipse cx="232" cy="106" rx="9" ry="12" />
        </g>
        <path d="M190 128h20l-10 10z" fill="#e88a9a" strokeWidth={4} />
        <path d="M182 148q18-6 36 0-2 22-18 22t-18-22z" fill="#8a2f36" strokeWidth={5} />
        <g className="cv-rise">
          <g transform="translate(74 232) scale(.92) translate(-50 -98)" strokeWidth={4}>
            <CutArt cut={cutById("dragon")!} />
          </g>
          <g transform="translate(328 232) scale(.9) translate(-50 -98)" strokeWidth={4}>
            <CutArt cut={cutById("knight")!} />
          </g>
        </g>
        <path d="M200 224c-46-26-106-30-170-16v66c64-14 124-8 170 20z" fill="#fff" />
        <path d="M200 224c46-26 106-30 170-16v66c-64-14-124-8-170 20z" fill={CREAM} />
        <path d="M54 232c42-6 84-2 122 14M346 232c-42-6-84-2-122 14M54 252c42-6 84-2 122 14M346 252c-42-6-84-2-122 14" fill="none" strokeWidth={4} opacity={0.55} />
        <path d="M150 220q-4-24 16-26 20 0 22 28zM250 220q4-24-16-26-20 0-22 28z" fill="#fff" />
      </O>
    ),
  },

  // Абсурдна реклама — телевізор кричить «ВАУ!»
  ad: {
    bg: "#ffd21f",
    bg2: "#ffc000",
    deep: "#7a1800",
    pattern: "rays",
    art: (
      <O>
        <path d="M158 70L118 22M242 70l40-48" />
        <circle cx="118" cy="22" r="9" fill="#ff4d5e" />
        <circle cx="282" cy="22" r="9" fill="#ff4d5e" />
        <path d="M120 270l-18 34M280 270l18 34" strokeWidth={16} />
        <rect x="56" y="68" width="288" height="206" rx="28" fill="#7a3fd0" />
        <rect x="78" y="90" width="204" height="162" rx="22" fill="#25d0c0" />
        <circle cx="314" cy="118" r="13" fill="#ffd21f" />
        <circle cx="314" cy="158" r="13" fill={CREAM} />
        <path d="M302 196h24M302 212h24M302 228h24" strokeWidth={5} />
        <g className="cv-pulse" style={{ transformOrigin: "180px 170px" }}>
          <path d={star(180, 170, 92, 62, 12)} fill="#ff3d5a" />
          <Letter x={180} y={172} ch="ВАУ!" size={38} fill="#fff" />
        </g>
      </O>
    ),
  },

  // Перегони слів — літери на колесах
  words: {
    bg: "#21c17a",
    bg2: "#37d08d",
    deep: "#04482a",
    pattern: "stripes",
    art: (
      <O>
        <path d="M-900 262h2200v500H-900z" fill="#3a3558" />
        <path className="cv-road" d="M-900 300h2200" stroke="#ffd23f" strokeWidth={9} strokeDasharray="42 30" />
        <g className="cv-dash">
          {[
            ["С", 98, 196, "#ffd23f", -7],
            ["Л", 170, 176, "#ff5c7a", 4],
            ["О", 242, 176, "#43c8ff", -4],
            ["В", 312, 196, "#fff", 7],
          ].map(([ch, x, y, c, r]) => (
            <g key={ch as string} transform={`rotate(${r} ${x} ${y})`}>
              <rect x={(x as number) - 33} y={(y as number) - 34} width="66" height="68" rx="13" fill={c as string} />
              <Letter x={x as number} y={(y as number) + 1} ch={ch as string} size={40} />
            </g>
          ))}
          <path d="M66 240h276" strokeWidth={16} />
          <circle cx="112" cy="254" r="24" fill="#1a1030" />
          <circle cx="112" cy="254" r="9" fill="#fff" />
          <circle cx="300" cy="254" r="24" fill="#1a1030" />
          <circle cx="300" cy="254" r="9" fill="#fff" />
        </g>
        <path d="M46 150H18M52 184H8M44 218H20" stroke="#fff" strokeWidth={9} />
        <path d="M276 134V38" strokeWidth={9} />
        <g className="cv-flag" style={{ transformOrigin: "280px 66px" }}>
          <path d="M280 40h72v52h-72z" fill="#fff" />
          <path d="M280 40h24v26h-24zM328 40h24v26h-24zM304 66h24v26h-24z" fill={INK} stroke="none" />
          <path d="M280 40h72v52h-72z" fill="none" />
        </g>
      </O>
    ),
  },

  // Останній вагон — паровоз дивиться просто на вас. І всміхається
  wagon: {
    bg: "#17333a",
    bg2: "#1f434a",
    deep: "#05090c",
    pattern: "dots",
    art: (
      <O>
        <path d="M-900 330q560-44 1100-44t1100 44v500H-900z" fill="#0a1418" />
        <path d="M176 262 62 420M224 262l114 158" stroke="#9dbab3" strokeWidth={10} />
        <g fill="#8fb0a8" opacity={0.55} stroke="none">
          <circle cx="146" cy="22" r="30" />
          <circle cx="104" cy="0" r="40" />
          <circle cx="250" cy="14" r="34" />
          <circle cx="300" cy="-14" r="46" />
        </g>
        <path d="M174 74l-10-56h72l-10 56z" fill="#141c20" />
        <path d="M84 186h232v44H84z" fill="#5a2320" />
        <circle cx="200" cy="146" r="86" fill="#1b2629" />
        <circle cx="200" cy="146" r="68" fill="#111a1d" />
        <path d="M200 66v12M200 214v12M120 146h12M268 146h12M143 89l9 9M248 194l9 9M257 89l-9 9M152 194l-9 9" stroke="#d9a441" strokeWidth={7} />
        <g className="cv-flicker">
          <circle cx="200" cy="112" r="34" fill="#f0a63a" />
          <circle cx="200" cy="112" r="15" fill="#fff3cf" stroke="none" />
        </g>
        <circle cx="112" cy="206" r="12" fill="#c1272d" />
        <circle cx="288" cy="206" r="12" fill="#c1272d" />
        <path d="M140 160q60 30 120 0-6 46-60 46t-60-46z" fill="#05090c" />
        <path d="M148 166l8 18 9-13 9 19 10-16 11 19 10-19 10 17 10-19 8 13 8-19" stroke="#e9dfc4" strokeWidth={7} />
        <path d="M92 230h216l28 56H64z" fill="#c1272d" />
        <path d="M118 232l-14 52M152 232l-8 52M184 232l-3 52M216 232l3 52M248 232l8 52M282 232l14 52" stroke="#e9dfc4" strokeWidth={8} />
      </O>
    ),
  },

  // Морський бій — корабель у прицілі
  sea: {
    bg: "#0e86c7",
    bg2: "#2598d6",
    deep: "#032c4a",
    pattern: "waves",
    art: (
      <O>
        <g className="cv-rock" style={{ transformOrigin: "200px 260px" }}>
          <path d="M196 152V60" strokeWidth={11} />
          <path d="M200 62h52l-16 16 16 16h-52z" fill="#ff4d5e" />
          <path d="M140 200v-46h96v46z" fill="#fff" />
          <path d="M156 154v-28h54v28z" fill="#ffd23f" />
          <circle cx="164" cy="178" r="8" fill="#0e86c7" />
          <circle cx="190" cy="178" r="8" fill="#0e86c7" />
          <circle cx="216" cy="178" r="8" fill="#0e86c7" />
          <path d="M236 176l64-22" strokeWidth={18} />
          <path d="M236 176l64-22" stroke="#8a94b8" strokeWidth={8} />
          <path d="M64 200h278l-38 78H102z" fill="#5b6794" />
          <path d="M80 232h240" stroke="#ff4d5e" strokeWidth={10} />
        </g>
        <path className="cv-wave" d="M-920 270q30-26 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0v600H-920z" fill="#38c6f0" />
        <path className="cv-wave cv-rev" d="M-920 300q30-22 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0v600H-920z" fill="#0a6aa3" />
        <g className="cv-aim" stroke="#ffd23f" strokeWidth={8} fill="none">
          <circle cx="296" cy="112" r="42" />
          <path d="M296 54v34M296 136v34M238 112h34M320 112h34" />
        </g>
      </O>
    ),
  },

  // Паверпоінтер — слайд з діаграмою, доповідач за трибуною, стрілка вилетіла за екран
  powerpointer: {
    bg: "#e3c48f",
    bg2: "#d9b67b",
    deep: "#4a1c20",
    pattern: "stripes",
    art: (
      <O>
        <path d="M-20 262H420V420H-20Z" fill="#7d2f35" />
        <path d="M-20 262H420" />
        <rect x="112" y="40" width="262" height="182" fill="#1f55c4" />
        <path d="M112 176q70-34 140 0t122-10v56H112z" fill="#5a8ff0" strokeWidth={5} />
        <rect x="98" y="26" width="290" height="20" rx="8" fill="#a56f3e" />
        <path d="M168 196v-38h34v38zM216 196v-70h34v70z" fill="#ffd23f" />
        <path d="M264 196V96h34v100z" fill="#ff5a4e" />
        <path d="M150 198h166" />
        <g className="cv-launch">
          <path d="M152 144l56-34 44 12 60-60" fill="none" stroke="#fff" strokeWidth={22} />
          <path d="M152 144l56-34 44 12 60-60" fill="none" stroke="#d8262c" strokeWidth={11} />
          <path d="M296 44l46-12-10 46z" fill="#d8262c" />
        </g>
        <path d="M36 300C28 214 50 196 88 192s66 20 58 108z" fill="#34508c" />
        <path d="M74 196l16 38 16-38z" fill={CREAM} strokeWidth={5} />
        <path d="M90 206l-8 12 6 34h6l5-34z" fill="#d8443a" strokeWidth={5} />
        <path d="M140 222q26-4 34-34" fill="none" strokeWidth={34} />
        <path d="M140 222q26-4 34-34" fill="none" stroke="#34508c" strokeWidth={20} />
        <circle cx="178" cy="176" r="13" fill="#f3d2ac" />
        <circle cx="90" cy="144" r="50" fill="#ffd23f" />
        <circle cx="74" cy="138" r="11" fill="#fff" strokeWidth={5} />
        <circle cx="108" cy="138" r="11" fill="#fff" strokeWidth={5} />
        <circle cx="77" cy="140" r="4" fill={INK} stroke="none" />
        <circle cx="105" cy="140" r="4" fill={INK} stroke="none" />
        <path d="M72 170q9-9 18 0t18 0" fill="none" strokeWidth={6} />
        <path d="M134 108q12 14 2 22-12-4-2-22z" fill="#8fd0f0" strokeWidth={5} />
        <path d="M14 262H166V292H14Z" fill="#b57e49" />
        <path d="M26 292H154L144 420H36Z" fill="#8a5a33" />
        <path d="M90 314l9 19 21 3-15 14 4 21-19-10-19 10 4-21-15-14 21-3z" fill="#ffd23f" strokeWidth={5} />
      </O>
    ),
  },

  // Зіпсований телефон — слухавка й каляка
  telephone: {
    bg: "#ff8fb8",
    bg2: "#ffa5c7",
    deep: "#5c1036",
    pattern: "dots",
    art: (
      <O>
        <path d="M118 176h164l34 92q4 24-20 24H104q-24 0-20-24z" fill="#1fb6a6" />
        <circle cx="200" cy="230" r="46" fill={CREAM} />
        {Array.from({ length: 8 }, (_, i) => {
          const [x, y] = polar(200, 230, 30, i * 45).split(" ").map(Number);
          return <circle key={i} cx={x} cy={y} r="6" fill={INK} stroke="none" />;
        })}
        <circle cx="200" cy="230" r="12" fill="#ff4d5e" />
        <path d="M150 176v-20M250 176v-20" strokeWidth={14} />
        <g className="cv-ring" style={{ transformOrigin: "200px 130px" }}>
          <path d="M66 150c-6-32 18-68 134-68s140 36 134 68q-2 18-22 18h-38q-18 0-20-22-54-14-108 0-2 22-20 22H88q-20 0-22-18z" fill="#13877b" />
        </g>
        <g className="cv-draw">
          <path d="M118 62c6-40 52-38 46-10s-44 18-28-8 60-30 58 0-34 22-20-2 54-26 54 2c0 20-20 24-20 8 0-20 46-32 62-6" fill="none" stroke="#fff" strokeWidth={14} />
          <path d="M118 62c6-40 52-38 46-10s-44 18-28-8 60-30 58 0-34 22-20-2 54-26 54 2c0 20-20 24-20 8 0-20 46-32 62-6" fill="none" stroke="#7a3fd0" strokeWidth={7} />
        </g>
      </O>
    ),
  },

  // Перша приватна мемарня — гусак-мемовар з кухлем, у якому більше піни, ніж совісті
  knife: {
    bg: "#a5271f",
    bg2: "#b5362b",
    deep: "#3a0f10",
    pattern: "waves",
    art: (
      <O>
        <path d="M-20 300H420V420H-20Z" fill="#c98e52" />
        <path d="M-20 336H420M-20 376H420M90 300V336M260 336V376M150 376V420" stroke="#8a4f28" strokeWidth={5} />
        <path d="M150 300C150 250 190 226 250 226S352 250 352 300Z" fill="#1f5fa8" />
        <path d="M226 232L252 300L278 232Z" fill="#f4e6c4" />
        <g className="cv-sway" style={{ transformOrigin: "250px 240px" }}>
          <circle cx="250" cy="46" r="22" fill="#9c4420" />
          <circle cx="250" cy="150" r="84" fill="#e07a52" />
          <path d="M168 128C176 40 324 40 332 128Z" fill="#9c4420" />
          <path d="M162 112Q250 76 338 112L336 138Q250 102 164 138Z" fill="#f4e6c4" />
          <circle cx="220" cy="156" r="20" fill="#fff" />
          <circle cx="282" cy="156" r="20" fill="#fff" />
          <circle cx="214" cy="162" r="7" fill={INK} stroke="none" />
          <circle cx="274" cy="162" r="7" fill={INK} stroke="none" />
          <path d="M190 128L240 144M312 128L262 144" strokeWidth={13} />
          <path d="M250 196C226 178 194 190 178 216C208 226 238 220 250 206C262 220 292 226 322 216C306 190 274 178 250 196Z" fill="#9c4420" />
          <circle cx="250" cy="182" r="17" fill="#c8452b" />
        </g>
        <g className="cv-bob">
          <path d="M330 250L376 204L392 220L348 270Z" fill="#3a2118" />
          <path d="M366 214C330 160 322 90 340 34C372 34 396 60 404 96L404 196Z" fill="#dfe8ee" />
          <path d="M344 60C340 110 350 160 374 200" fill="none" stroke="#9fb0ba" strokeWidth={5} />
        </g>
        <path d="M-10 214L250 372L246 384L-10 236Z" fill="#dff8ff" />
        <g className="cv-float">
          <path d="M34 262L62 236L172 236L172 306L146 330Z" fill="#fffaf0" />
          <path d="M34 262L146 330L34 330Z" fill="#fffaf0" />
          <path d="M34 264V372H146V332Z" fill="#f6efdc" />
          <path d="M146 332L172 306V346L146 372Z" fill="#d8caa4" />
          <circle cx="62" cy="322" r="12" fill="#fff" />
          <circle cx="102" cy="332" r="12" fill="#fff" />
          <circle cx="64" cy="326" r="5" fill={INK} stroke="none" />
          <circle cx="102" cy="337" r="5" fill={INK} stroke="none" />
          <path d="M66 354Q84 344 104 358" fill="none" strokeWidth={6} />
        </g>
        <g className="cv-bob">
          <path d="M58 196L84 172L190 172L190 226L164 238Z" fill="#fffaf0" />
          <path d="M58 196L164 262L190 236V172L84 172Z" fill="none" strokeWidth={0} />
          <path d="M58 196H166L166 262Z" fill="#f6efdc" />
          <path d="M166 196L190 172V238L166 262Z" fill="#d8caa4" />
        </g>
      </O>
    ),
  },
  sing: {
    bg: "#27355c",
    bg2: "#31416d",
    deep: "#141b33",
    pattern: "rays",
    art: (
      <O>
        <path d="M-20 -20H70V330Q30 350 -20 330ZM330 -20H420V330Q370 350 330 330Z" fill="#b23a34" />
        <path d="M14 -20V336M44 -20V340M362 -20V340M392 -20V336" stroke="#7d2624" strokeWidth={6} />
        <path d="M-20 326H420V420H-20Z" fill="#b9743f" />
        <g className="cv-sway" style={{ transformOrigin: "190px 340px" }}>
          <path d="M152 118C136 66 98 46 62 60C92 70 110 96 122 142Z" fill="#d8c39a" />
          <path d="M228 118C244 66 282 46 318 60C288 70 270 96 258 142Z" fill="#d8c39a" />
          <path d="M70 344C68 276 120 254 190 254S312 276 310 344Z" fill="#e0a63c" />
          <path d="M120 164C78 150 52 168 46 192C76 206 106 202 126 186ZM260 164C302 150 328 168 334 192C304 206 274 202 254 186Z" fill="#cfc7bd" />
          <path d="M120 154C120 100 260 100 260 154C262 204 242 240 232 262C224 288 156 288 148 262C138 240 118 204 120 154Z" fill="#efe8dc" />
          <path d="M160 262C166 312 178 334 192 342C204 332 216 312 220 262Z" fill="#fff" />
          <path d="M158 244Q190 292 222 244Q190 252 158 244Z" fill="#7d2433" strokeWidth={5} />
          <circle cx="158" cy="180" r="31" fill="#fff" />
          <circle cx="222" cy="180" r="31" fill="#fff" />
          <circle cx="164" cy="184" r="11" fill={INK} stroke="none" />
          <circle cx="216" cy="184" r="11" fill={INK} stroke="none" />
          <path d="M126 140L176 136M254 140L204 136" strokeWidth={9} />
          <path d="M108 184C94 66 286 66 272 184" fill="none" strokeWidth={26} />
          <path d="M108 184C94 66 286 66 272 184" fill="none" stroke="#c44a3d" strokeWidth={12} />
          <rect x="84" y="156" width="38" height="66" rx="15" fill="#c44a3d" />
          <rect x="258" y="156" width="38" height="66" rx="15" fill="#c44a3d" />
        </g>
        <g className="cv-float">
          <path d="M262 300L330 392H292L240 322Z" fill="#4a4458" />
          <circle cx="246" cy="292" r="36" fill="#c9d0d8" />
          <path d="M216 278L272 312M224 262L280 296M216 306L262 260" stroke="#7c8794" strokeWidth={5} />
          <circle cx="246" cy="292" r="36" fill="none" />
        </g>
      </O>
    ),
  },
  mem: {
    bg: "#2f6b68",
    bg2: "#3a7a76",
    deep: "#132e30",
    pattern: "checks",
    art: (
      <O>
        <path d="M-20 318H420V420H-20Z" fill="#8f5a34" />
        <path d="M-20 360H420" stroke="#744526" strokeWidth={5} />
        <path d="M36 330C30 210 50 130 130 124V96H166V124C246 130 262 210 258 330Z" fill="#c9743a" />
        <path d="M58 214C62 180 80 158 108 152" fill="none" stroke="#eaa066" strokeWidth={13} />
        <path d="M34 256H258M44 188H250" fill="none" stroke="#8f4a24" strokeWidth={6} />
        <path d="M148 96V60H-20" fill="none" strokeWidth={30} />
        <path d="M148 96V60H-20" fill="none" stroke="#eaa066" strokeWidth={16} />
        <g className="cv-sway" style={{ transformOrigin: "120px 330px" }}>
          <path d="M66 330C58 262 84 236 100 214C108 196 98 166 100 146C104 96 164 90 172 130C176 152 160 170 160 190C162 214 190 250 188 330Z" fill="#fbf6ea" />
          <path d="M92 116C72 104 76 72 100 76C104 50 146 46 150 72C176 66 184 96 164 112Z" fill="#fff" />
          <path d="M90 116L166 110L168 126L92 132Z" fill="#fff" />
          <path d="M168 142L222 134L176 158L214 170L166 170Z" fill="#f0903a" />
          <circle cx="140" cy="146" r="13" fill="#fff" strokeWidth={5} />
          <circle cx="144" cy="148" r="5.5" fill={INK} stroke="none" />
          <path d="M122 130L156 136" strokeWidth={8} />
          <path d="M84 262C110 246 150 250 170 274V330H76Z" fill="#c23a2f" />
        </g>
        <g className="cv-float">
          <path d="M338 214H356C388 214 388 318 356 318H338" fill="none" strokeWidth={36} />
          <path d="M338 214H356C388 214 388 318 356 318H338" fill="none" stroke="#dcebf0" strokeWidth={20} />
          <path d="M206 168H346V336C346 366 206 366 206 336Z" fill="#f0a43a" />
          <path d="M194 176C176 144 200 122 222 132C226 98 270 92 284 118C304 94 346 104 344 136C374 132 380 168 358 184V226C358 244 336 244 336 226V200H222V250C222 272 200 272 200 250V194Z" fill="#fff8e6" />
          <path d="M226 236H326V318H226Z" fill="#fff" />
          <path d="M236 246H316V262H236Z" fill={INK} stroke="none" />
          <path d="M236 294H316V308H236Z" fill={INK} stroke="none" />
          <path d="M252 288V268L262 276H290L300 268V288Z" fill="#8d99a8" strokeWidth={5} />
        </g>
        <path className="cv-spin" style={{ transformOrigin: "300px 52px" }} d="M282 38L318 32L322 68L288 74Z" fill="#d9b07a" />
        <path d="M262 84L248 66M330 92L346 74" fill="none" stroke="#ffd15c" strokeWidth={8} />
      </O>
    ),
  },
  // Екскурсія з підставою — гід показує на праску з крилами, а з рота вилітає зайве слово
  tour: {
    bg: "#2f6d5f",
    bg2: "#3a7d6d",
    deep: "#2a1c1c",
    pattern: "dots",
    art: (
      <O>
        <path d="M-20-60H420V6H-20Z" fill="#5b3a2c" />
        <path d="M-20 6H420V22H-20Z" fill="#d9a441" />
        <path d="M-20 296H420V420H-20Z" fill="#b97a45" />
        <path d="M-20 330H420M-20 372H420" stroke="#8f5a30" strokeWidth={5} />
        <path d="M150 300V170C150 20 400 20 400 170V300Z" fill="#234f47" />
        <path d="M150 300V170C150 20 400 20 400 170V300" fill="none" stroke="#efe4cb" strokeWidth={14} />
        <path d="M262 62H288L350 290H200Z" fill="#fff3c4" strokeWidth={0} opacity={0.3} />
        <path d="M180 250H370V400H180Z" fill="#efe4cb" />
        <path d="M166 236H384V258H166Z" fill="#fbf6ea" />
        <path d="M204 272H346V296H204Z" fill="#d9a441" />
        <g className="cv-float">
          <g transform="translate(272 236) scale(.72)">
            <path d="M-20-104C-60-190-140-214-150-196C-146-184-132-178-124-172C-142-172-150-160-144-150C-132-144-118-142-110-138C-122-132-124-122-114-114C-84-96-46-92-20-96Z" fill="#fbf6ea" />
            <path d="M-104-14C-104-70-60-104 20-106H112C122-70 128-40 130-14Z" fill="#8d99a8" />
            <path d="M-112-18H138V0H-112Z" fill="#c9d3da" />
            <path d="M-40-100C-36-160 96-164 108-104" fill="none" strokeWidth={30} />
            <path d="M-40-100C-36-160 96-164 108-104" fill="none" stroke="#a8402f" strokeWidth={15} />
            <path d="M46-92C70-186 140-222 152-204C150-192 136-184 130-178C148-180 156-168 148-158C138-150 124-148 118-142C130-138 132-128 122-120C100-102 70-88 46-84Z" fill="#fbf6ea" />
            <circle cx="-30" cy="-46" r="17" fill="#f2c14b" />
          </g>
        </g>
        <g transform="translate(88 366) scale(.98)">
          <path d="M-42-178C-34-184-14-186 0-186S34-184 42-178C50-120 46-60 44 0H-44C-46-60-50-120-42-178Z" fill="#8f3440" />
          <path d="M-16-186L0-150L16-186Z" fill="#fbf6ea" />
          <path d="M-5-176H5L9-138L0-126L-9-138Z" fill="#ffd15c" strokeWidth={5} />
          <path d="M34-160C52-146 66-156 82-172" fill="none" strokeWidth={28} />
          <path d="M34-160C52-146 66-156 82-172" fill="none" stroke="#8f3440" strokeWidth={15} />
          <path d="M84-174L128-196" strokeWidth={11} />
          <circle cx="86" cy="-176" r="10" fill="#f3c9a4" />
          <path d="M-34-232C-34-272 34-272 34-232C34-204 18-191 0-191C-18-191-34-204-34-232Z" fill="#f3c9a4" />
          <path d="M-38-240C-46-286 46-286 38-240C28-252 8-258-14-254C-26-252-34-248-38-240Z" fill="#3a2a2a" />
          <path d="M-20-234Q-13-243-6-234M6-234Q13-243 20-234" fill="none" strokeWidth={5} />
          <path d="M-10-216H12C12-202-10-202-10-216Z" fill="#7d2433" strokeWidth={5} />
        </g>
        <g className="cv-sway" style={{ transformOrigin: "120px 86px" }}>
          <path d="M64 6H198C208 6 214 12 214 22V46C214 56 208 62 198 62H146L126 82L126 62H64C54 62 48 56 48 46V22C48 12 54 6 64 6Z" fill="#ffd15c" />
          <text x="131" y="35" fontSize="30" fontWeight={900} textAnchor="middle" dominantBaseline="central" fill={INK} stroke="none" fontFamily="'Unbounded Variable', sans-serif">
            кефір
          </text>
        </g>
      </O>
    ),
  },

  // Кріт у бригаді — усередині звірячого костюма хтось у чорних окулярах
  krit: {
    bg: "#8a5a3a",
    bg2: "#a9683d",
    deep: "#3a2436",
    pattern: "plain",
    art: (
      <O>
        <path d="M-20-20H420V62H-20Z" fill="#f7cd8c" />
        <path d="M-10 62V28h46v34M60 62V12h52v50M136 62V34h40v28M232 62V20h50v42M306 62V36h44v26M366 62V8h60v54" fill="#c9826a" strokeWidth={4} />
        <path d="M-20 56H420V72H-20Z" fill="#4a4f5c" strokeWidth={5} />
        <path d="M-20 150Q80 130 190 148T420 140V240H-20Z" fill="#b98346" strokeWidth={4} />
        <path d="M-20 238Q100 222 210 240T420 232V340H-20Z" fill="#56617e" strokeWidth={4} />
        {/* Тунель */}
        <path d="M200 72V320M-20 232H420" fill="none" strokeWidth={164} />
        <path d="M200 72V320M-20 232H420" fill="none" stroke="#9db1ad" strokeWidth={150} strokeLinecap="butt" />
        <path d="M200 72V320M-20 232H420" fill="none" stroke="#6f8583" strokeWidth={150} strokeLinecap="butt" strokeDasharray="6 26" />
        <path d="M200 72V320M-20 232H420" fill="none" strokeWidth={132} strokeLinecap="butt" />
        <path d="M200 72V320M-20 232H420" fill="none" stroke="#4a3c55" strokeWidth={122} strokeLinecap="butt" />
        <path d="M-20 288H420" stroke="#cfd8da" strokeWidth={9} />
        {/* Промінь каски */}
        <path d="M150 118L-30 60V250Z" fill="#ffe58a" strokeWidth={0} opacity={0.4} />
        {/* Заєць копає */}
        <g transform="translate(98 288) scale(.86)">
          <path d="M-22-118C-40-150-36-184-22-186C-8-184-6-150-6-120ZM6-120C4-152 14-186 26-184C40-180 34-146 22-118Z" fill="#cbb79a" strokeWidth={6} />
          <path d="M-30-10C-38-40-28-66 0-66C28-66 38-40 30-10Z" fill="#3478f6" strokeWidth={6} />
          <path d="M-33-34H33" stroke="#fff1b8" strokeWidth={9} />
          <path d="M-40-88C-42-116-22-130 0-130C22-130 42-116 40-88C38-66 20-58 0-58C-20-58-38-66-40-88Z" fill="#cbb79a" strokeWidth={6} />
          <ellipse cx="0" cy="-74" rx="24" ry="15" fill="#fbf3e4" strokeWidth={0} />
          <circle cx="-15" cy="-96" r="9" fill="#fff" strokeWidth={4} />
          <circle cx="15" cy="-96" r="9" fill="#fff" strokeWidth={4} />
          <circle cx="-11" cy="-95" r="4.5" fill={INK} strokeWidth={0} />
          <circle cx="19" cy="-95" r="4.5" fill={INK} strokeWidth={0} />
          <path d="M-6-72H6V-62H-6Z" fill="#fff" strokeWidth={3} />
          <path d="M-34-116C-34-146-16-156 0-156C16-156 34-146 34-116Z" fill="#3478f6" strokeWidth={6} />
          <path d="M-42-116H42V-107H-42Z" fill="#2a60c4" strokeWidth={6} />
          <circle cx="0" cy="-131" r="10" fill="#fff3b0" strokeWidth={5} />
          <path d="M-20-6v14M20-6v14" strokeWidth={15} />
        </g>
        {/* Кріт вилазить із лисячого костюма */}
        <g className="cv-float">
          <g transform="translate(262 292) scale(1.32)">
            <path d="M-36-4C-50-50-42-128 0-130C42-128 50-50 36-4Z" fill="#453d58" strokeWidth={6} />
            <path d="M-24-86C-22-102 22-102 24-86C26-68 14-60 0-60C-14-60-26-68-24-86Z" fill="#6d6289" strokeWidth={4} />
            <circle cx="-18" cy="-107" r="12" fill="#1d1a28" strokeWidth={4} />
            <circle cx="18" cy="-107" r="12" fill="#1d1a28" strokeWidth={4} />
            <path d="M-8-109H8" strokeWidth={5} />
            <path d="M-25-110l7-5M11-110l7-5" stroke="#8fd0e8" strokeWidth={4} />
            <ellipse cx="0" cy="-92" rx="12" ry="9" fill="#f0827f" strokeWidth={4} />
            <path d="M-12-76Q0-62 12-76Z" fill="#5b1f2a" strokeWidth={3.5} />
            <path d="M-46-2C-54-24-52-48-40-60L-26-46L-10-58L4-44L20-58L32-46L44-60C54-46 54-22 46-2C30 8-30 8-46-2Z" fill="#e6762c" strokeWidth={6} />
            <path d="M-34 2C-40-14-38-30-30-40L-10-28V4ZM34 2C40-14 38-30 30-40L10-28V4Z" fill="#2fa866" strokeWidth={4} />
            <path d="M-36-16L-10-14M36-16L10-14" stroke="#fff1b8" strokeWidth={7} />
            <path d="M-62-50C-72-68-58-82-44-78C-30-74-30-56-40-46C-48-40-58-42-62-50Z" fill="#f0a3a0" strokeWidth={5} />
            <path d="M-60-48l-6 15 14-9M-50-42l0 16 9-14" fill="#fdf3e2" strokeWidth={3.5} />
            <g transform="translate(62 -64) rotate(18)">
              <path d="M-26 20C-28-10-14-20 0-20C14-20 28-10 26 20Z" fill="#2fa866" strokeWidth={5} />
              <path d="M-34 20H34V28H-34Z" fill="#23824e" strokeWidth={5} />
              <path d="M-26-4l-4-26 18 12M26-4l4-26-18 12" fill="#e6762c" strokeWidth={5} />
              <circle cx="0" cy="2" r="8" fill="#fff3b0" strokeWidth={4} />
            </g>
          </g>
        </g>
      </O>
    ),
  },

  // Цить! — велетень хропе, миша навшпиньки тягне сир
  tsyt: {
    bg: "#46587a",
    bg2: "#50648a",
    deep: "#1a2238",
    pattern: "plain",
    art: (
      <O>
        <path d="M-20 236H420V320H-20Z" fill="#80624f" />
        <path d="M60 236l-22 84M190 236l-4 84M320 236l18 84" fill="none" stroke="#5f4838" strokeWidth={5} />
        {/* Вікно з місяцем */}
        <path d="M26 34h92v96H26z" fill="#1d2c4d" />
        <circle cx="86" cy="68" r="19" fill="#f4efd9" strokeWidth={0} />
        <circle cx="94" cy="62" r="17" fill="#1d2c4d" strokeWidth={0} />
        <path d="M72 34v96M26 82h92" stroke="#9a6a42" strokeWidth={6} />
        {/* Велетень під ковдрою */}
        <path d="M150 236c-14-40-6-92 20-100h250v100z" fill="#efe6d2" />
        <path d="M300 250C290 150 340 96 430 92v158z" fill="#e3a83a" />
        <path d="M352 118v132M300 186h130M318 150h110" fill="none" strokeWidth={4} strokeDasharray="9 8" />
        <path d="M354 120h70v64h-70z" fill="#4f8a86" strokeWidth={4} />
        <path d="M304 188h48v58h-48z" fill="#c2513f" strokeWidth={4} />
        <g className="cv-float">
          <circle cx="316" cy="146" r="17" fill="#e8a882" />
          <path d="M166 164c-6-58 32-84 72-84s76 28 74 82c-2 46-34 72-72 72s-70-24-74-70z" fill="#e8a882" />
          <path d="M168 176c-2 42 26 76 70 76s72-32 74-76c-14 18-32 20-46 20h-54c-14 0-32-4-44-20z" fill="#a8502b" />
          <ellipse cx="240" cy="212" rx="17" ry="14" fill="#4a1518" strokeWidth={5} />
          <path d="M240 186c-22-6-46-2-62 16 26 8 48 2 62-6 14 8 36 14 62 6-16-18-40-22-62-16z" fill="#c4683e" strokeWidth={5} />
          <circle cx="238" cy="166" r="22" fill="#d98d68" />
          <path d="M188 140q17 15 34 0M258 140q17 15 34 0" fill="none" />
          <path d="M184 118q18-14 38-2M256 116q20-12 38 2" fill="none" strokeWidth={14} />
          <path d="M184 118q18-14 38-2M256 116q20-12 38 2" fill="none" stroke="#a8502b" strokeWidth={6} />
          <path d="M168 108C180 44 236 24 290 46c40 10 70 36 74 66-24-20-44-26-58-22z" fill="#4f8a86" />
          <circle cx="366" cy="118" r="15" fill="#efe6d2" />
          <path d="M160 112c38-30 118-30 154-2 8-14 4-26-6-32-40-22-104-22-140 0-12 8-14 22-8 34z" fill="#efe6d2" />
        </g>
        <path d="M196 26h26l-26 24h28M150 10h18l-18 16h19" fill="none" stroke="#fdf6e4" strokeWidth={7} />
        {/* Миша з сиром */}
        <g transform="translate(92 292) scale(1.28)">
          <path d="M-20-12c-26 6-28-14-42-10-8 4-10-8-4-14" fill="none" strokeWidth={9} />
          <path d="M-20-12c-26 6-28-14-42-10-8 4-10-8-4-14" fill="none" stroke="#d99a93" strokeWidth={4} />
          <ellipse cx="-12" cy="-4" rx="11" ry="6" fill="#d99a93" strokeWidth={4} />
          <ellipse cx="14" cy="-6" rx="11" ry="6" fill="#d99a93" strokeWidth={4} />
          <path d="M-23-10c-5-24 7-42 25-42s24 22 20 44c-12 7-36 7-45-2z" fill="#b9b3ae" strokeWidth={5} />
          <path d="M-12-38c-28-14-28-52-8-70M16-40c30-12 30-50 12-68" fill="none" strokeWidth={14} />
          <path d="M-12-38c-28-14-28-52-8-70M16-40c30-12 30-50 12-68" fill="none" stroke="#b9b3ae" strokeWidth={6} />
          <circle cx="18" cy="-86" r="14" fill="#8f8985" strokeWidth={5} />
          <path d="M-18-62c0-20 20-26 34-20s26 18 30 26c-8 10-36 14-50 12s-14-10-14-18z" fill="#b9b3ae" strokeWidth={5} />
          <circle cx="-10" cy="-86" r="18" fill="#b9b3ae" strokeWidth={5} />
          <circle cx="-9" cy="-85" r="10" fill="#e3aaa4" strokeWidth={0} />
          <circle cx="17" cy="-67" r="8" fill="#fff" strokeWidth={3} />
          <circle cx="20" cy="-66" r="4" fill="#14222b" strokeWidth={0} />
          <circle cx="46" cy="-57" r="5" fill="#d9736c" strokeWidth={3} />
          <path d="M-19-52c11 10 33 12 45 6l-2 10c-14 6-36 4-46-6z" fill="#e5484d" strokeWidth={4} />
          <path d="M-26-112l50-32c14 4 18 20 16 32z" fill="#f7c93f" strokeWidth={5} />
          <path d="M-26-112h66v15h-66z" fill="#d99a22" strokeWidth={5} />
        </g>
      </O>
    ),
  },

  // Кран-машина — кролик у клешні, хтось ховається за ведмедем
  claw: {
    bg: "#2c6d70",
    bg2: "#347b7d",
    deep: "#12302f",
    pattern: "plain",
    art: (
      <O>
        <path d="M-20 214H420V320H-20Z" fill="#e7d9b8" />
        <path d="M20 262q22-12 44 0M120 290q22-12 44 0M300 254q22-12 44 0M330 296q22-12 44 0" fill="none" stroke="#cdbb8f" strokeWidth={7} />
        <path d="M-20 26H420" strokeWidth={18} />
        <path d="M-20 26H420" stroke="#8b979d" strokeWidth={8} />
        {/* Ведмідь, за яким хтось ховається */}
        <g transform="translate(92 286)">
          <path d="M58-104l-2-34 24 18 26-20-1 36c10 34-14 48-28 50-14-4-26-20-19-50z" fill="#ea7030" />
          <path d="M64-84c10 0 14 10 18 20 4-10 10-18 21-20 2 20-12 34-21 34-12-2-20-14-18-34z" fill="#fff3df" strokeWidth={0} />
          <circle cx="71" cy="-94" r="3.5" fill="#14222b" />
          <circle cx="94" cy="-94" r="3.5" fill="#14222b" />
          <circle cx="83" cy="-64" r="3" fill="#14222b" />
          <circle cx="-44" cy="-150" r="20" fill="#a8713f" />
          <circle cx="44" cy="-150" r="20" fill="#a8713f" />
          <ellipse cx="0" cy="-48" rx="70" ry="58" fill="#a8713f" />
          <ellipse cx="0" cy="-40" rx="42" ry="38" fill="#d9b98f" strokeWidth={0} />
          <ellipse cx="0" cy="-116" rx="58" ry="50" fill="#a8713f" />
          <ellipse cx="0" cy="-98" rx="27" ry="20" fill="#d9b98f" strokeWidth={5} />
          <path d="M-9-106h18l-9 10z" fill="#14222b" strokeWidth={3} />
          <circle cx="-23" cy="-122" r="4" fill="#14222b" />
          <circle cx="23" cy="-122" r="4" fill="#14222b" />
          <path d="M-4-68l-30-14 2 30zM4-68l30-14-2 30z" fill="#e5484d" strokeWidth={5} />
        </g>
        {/* Клешня з кроликом */}
        <g className="cv-float">
          <path d="M248 30v28" strokeWidth={9} />
          <path d="M230 54h36v20h-36z" fill="#b23a2e" />
          <path d="M218 74h60l-9 22h-42z" fill="#e8b13a" />
          <ellipse cx="234" cy="118" rx="9" ry="26" fill="#f29ab8" transform="rotate(-8 234 118)" />
          <path d="M254 142c2-26 12-38 22-28 4 10 14 12 12 20-10 4-18 0-22 14z" fill="#f29ab8" />
          <path d="M226 226q-10 26-2 32M270 226q12 20 4 32" fill="none" strokeWidth={20} />
          <path d="M226 226q-10 26-2 32M270 226q12 20 4 32" fill="none" stroke="#d97f9f" strokeWidth={8} />
          <ellipse cx="248" cy="208" rx="32" ry="30" fill="#f29ab8" />
          <ellipse cx="248" cy="212" rx="18" ry="18" fill="#fbd9e4" strokeWidth={0} />
          <ellipse cx="248" cy="160" rx="32" ry="28" fill="#f29ab8" />
          <circle cx="235" cy="154" r="4" fill="#14222b" />
          <circle cx="261" cy="154" r="4" fill="#14222b" />
          <circle cx="248" cy="174" r="6" fill="#7a2136" strokeWidth={4} />
          <path d="M222 92C178 104 184 154 214 174M274 92c44 12 38 62 8 82" fill="none" strokeWidth={17} />
          <path d="M222 92C178 104 184 154 214 174M274 92c44 12 38 62 8 82" fill="none" stroke="#c3ccd0" strokeWidth={7} />
        </g>
        {/* Качка, яка вдає, що вона тут ні до чого */}
        <g transform="translate(346 288)">
          <ellipse cx="0" cy="-26" rx="32" ry="27" fill="#f5bd2e" />
          <circle cx="0" cy="-66" r="25" fill="#f5bd2e" />
          <ellipse cx="-8" cy="-57" rx="18" ry="8" fill="#ea7a2a" strokeWidth={5} />
          <circle cx="-14" cy="-73" r="3.5" fill="#14222b" />
          <circle cx="6" cy="-73" r="3.5" fill="#14222b" />
        </g>
      </O>
    ),
  },
  // Де це? — зім'ята мапа й мітка, що не влучила
  where: {
    bg: "#d96b43",
    bg2: "#e07a53",
    deep: "#4a1d12",
    pattern: "plain",
    art: (
      <O>
        <g transform="rotate(-5 200 190)">
          <path d="M44 96l78-24 78 26 78-26 78 24v176l-78-24-78 26-78-26-78 24z" fill="#a9d0d8" />
          <path d="M44 150c22-16 40 6 58-8s8-44 20-58l0-12-78 24zM44 214c26 6 44-10 66 6s30 6 38 36l-26-8-78 24z" fill="#f4e7c3" strokeWidth={6} />
          <path d="M156 84l44 14 78-26 52 16c-6 20-34 18-40 38s22 30 6 50-42-4-58 12-40 12-46-10 12-30 2-50-34-20-38-44z" fill="#ecd9ae" strokeWidth={6} />
          <path d="M262 232c14-22 40-20 54-6s26 4 40 2v44l-78-24-20 7z" fill="#dcd9a8" strokeWidth={6} />
          <path d="M122 72v176M200 98v176M278 72v176" strokeWidth={5} strokeDasharray="3 13" />
          <path d="M44 96l78-24 78 26 78-26 78 24v176l-78-24-78 26-78-26-78 24z" fill="none" />
        </g>
        <path d="M112 224C150 176 196 214 236 168" fill="none" strokeWidth={12} strokeDasharray="4 20" />
        <path d="M94 210l34 30M128 210l-34 30" stroke="#e5484d" strokeWidth={13} />
        <g className="cv-float">
          <path d="M246 168C214 126 200 104 200 76a46 46 0 0 1 92 0c0 28-14 50-46 92z" fill="#e5484d" />
          <circle cx="246" cy="76" r="25" fill="#fff" />
          <circle cx="238" cy="74" r="5" fill="#14222b" strokeWidth={0} />
          <circle cx="256" cy="74" r="5" fill="#14222b" strokeWidth={0} />
          <path d="M238 88q9-7 18 0" fill="none" strokeWidth={5} />
        </g>
      </O>
    ),
  },
  // Сліпошарий еліас — окуляри: крізь одне скельце кавун, крізь друге самі квадрати
  blurry: {
    bg: "#1f8a86",
    bg2: "#27a09b",
    deep: "#0c3032",
    pattern: "plain",
    art: (
      <O>
        <g transform="translate(56 22) scale(.86)">
        <path d="M22 118C6 96 14 66 40 60M378 118c16-22 8-52-18-58" fill="none" strokeWidth={16} />
        <g className="cv-float">
          <path d="M182 168c10-16 26-16 36 0" fill="none" strokeWidth={18} />
          <circle cx="108" cy="172" r="82" fill="#fff7df" strokeWidth={16} />
          <path d="M48 164a60 60 0 0 0 120 0z" fill="#2f9e4f" />
          <path d="M60 164a48 48 0 0 0 96 0z" fill="#ff5b5b" strokeWidth={6} />
          <path d="M84 178l4 10M108 182v11M132 178l-4 10" strokeWidth={7} />
          <circle cx="292" cy="172" r="82" fill="#fff7df" strokeWidth={16} />
          <g strokeWidth={0}>
            <path d="M232 144h30v30h-30zM322 144h30v30h-30z" fill="#bfe3c4" />
            <path d="M262 144h60v30h-60z" fill="#ff8f86" />
            <path d="M240 174h22v30h-22zM322 174h22v30h-22z" fill="#2f9e4f" />
            <path d="M262 174h30v30h-30z" fill="#ff5b5b" />
            <path d="M292 174h30v30h-30z" fill="#e24848" />
            <path d="M262 204h60v26h-60z" fill="#57b56d" />
          </g>
          <path d="M66 128q18-24 44-26M250 128q18-24 44-26" fill="none" stroke="#fff" strokeWidth={9} />
        </g>
        </g>
      </O>
    ),
  },
  // Реверс — касета, а з неї плівка виписує рот, що говорить задом наперед
  reverse: {
    bg: "#0f6b62",
    bg2: "#128074",
    deep: "#052a28",
    pattern: "rings",
    art: (
      <O>
        <g className="cv-float">
          <path d="M44 88h312q18 0 18 18v174q0 18-18 18H44q-18 0-18-18V106q0-18 18-18z" fill="#2a2524" />
          <path d="M54 106h292v128H54z" fill={CREAM} strokeWidth={5} />
          <path d="M54 178h292v56H54z" fill="#ff7a3c" strokeWidth={5} />
          <path d="M82 134h152M82 154h96" stroke="#c9b487" strokeWidth={6} />
          <path d="M286 120v44l-34-22zM326 120v44l-34-22z" fill="#d9552c" strokeWidth={5} />
          <rect x="106" y="182" width="188" height="48" rx="24" fill="#2a2524" strokeWidth={5} />
          <g className="cv-spin" style={{ transformOrigin: "140px 206px" }}>
            <circle cx="140" cy="206" r="19" fill={CREAM} strokeWidth={5} />
            <path d="M140 190v32M126 198l28 16M126 214l28-16" strokeWidth={5} />
          </g>
          <g className="cv-spin" style={{ transformOrigin: "260px 206px" }}>
            <circle cx="260" cy="206" r="19" fill={CREAM} strokeWidth={5} />
            <path d="M260 190v32M246 198l28 16M246 214l28-16" strokeWidth={5} />
          </g>
          <path d="M112 298l16-40h144l16 40z" fill="#3a3432" strokeWidth={5} />
        </g>
        <path d="M150 292c-60 42-116 6-126 44M250 292c70 46 60-2 128 34" fill="none" stroke="#7a4423" strokeWidth={13} />
        <path d="M150 292c-60 42-116 6-126 44M250 292c70 46 60-2 128 34" fill="none" stroke="#a9623a" strokeWidth={4} />
        <path d="M128 60q36-44 72-20 36-24 72 20-30 34-72 34t-72-34z" fill="#ff5a5f" />
        <path d="M146 60q54-22 108 0-24 16-54 16t-54-16z" fill="#4a0d18" strokeWidth={5} />
        <path d="M164 55h72v7q-36 6-72 0z" fill={CREAM} strokeWidth={3} />
      </O>
    ),
  },
  // Мафія — капелюх над дахами, у вікнах світло, а очі не сплять
  danetki: {
    bg: "#3a2028",
    bg2: "#4a2b30",
    deep: "#150d13",
    pattern: "plain",
    art: (
      <g>
        <defs>
          <radialGradient id="cv-dan" cx="50%" cy="42%" r="66%">
            <stop offset="0" stopColor="#fff0c9" />
            <stop offset="0.5" stopColor="#f0b75c" />
            <stop offset="1" stopColor="#8a3a20" />
          </radialGradient>
        </defs>
        <path d="M22 44Q180 32 340 44L334 262Q180 270 28 262z" fill="url(#cv-dan)" stroke="#150d13" strokeWidth={6} strokeLinejoin="round" />
        <g fill="currentColor" color="#1b1118">
          <g transform="translate(96 256) scale(1.5)">{SHAPES.thief()}</g>
          <g transform="translate(272 256) scale(-1.4 1.4)">{SHAPES.granny()}</g>
          <path d="M26 250Q180 242 336 250v12Q180 270 28 262z" />
        </g>
        <g className="cv-float" color="#17596e" fill="currentColor">
          <path d="M160 108q0-42 38-42q40 0 40 36q0 24-22 36q-12 8-12 22h-24q0-26 18-38q14-8 14-20q0-13-13-13q-13 0-13 19z" />
          <circle cx="192" cy="184" r="14" />
        </g>
        <path d="M-10 292H60c40 0 20-32 52-32s18 56-14 56s-24-44 12-40s36 44 14 48s-46-30-12-40s46 10 20 20h60c40 0 20-32 52-32s18 56-14 56s-24-44 12-40s36 44 14 48s-46-30-12-40s46 10 20 20h120" fill="none" stroke="#d8432f" strokeWidth={8} strokeLinecap="round" />
      </g>
    ),
  },
  cities: {
    bg: "#2f6f8d",
    bg2: "#3a7d9c",
    deep: "#132231",
    pattern: "plain",
    art: (
      <g strokeLinejoin="round" strokeLinecap="round">
        <defs>
          <clipPath id="cv-cit">
            <circle cx="180" cy="214" r="150" />
          </clipPath>
        </defs>
        <circle cx="180" cy="214" r="150" fill="#1d4d69" stroke="#132231" strokeWidth={8} />
        <g clipPath="url(#cv-cit)">
          <path d="M30 214h300M180 64v300M62 130Q180 186 298 130M108 78Q60 214 108 350M252 78Q300 214 252 350" fill="none" stroke="#ffffff30" strokeWidth={3} />
          <path d="M20 150q30-44 66-48q30-2 34 20q-4 22-26 26q4 22-18 30q-20 34-40 26zM92 226q34-12 54 10q14 26-8 50q-10 34-28 30q-24-44-18-90zM176 108q24-30 62-24q50-6 92 34v64q-26 22-50 8q-14 24-32 6q-26 6-32-16q-28-4-26-28q-22-16-14-44zM206 204q34-14 58 8q22 22 6 48q-8 40-32 34q-22-20-20-46q-26-14-12-44z" fill="#f1e7d0" stroke="#132231" strokeWidth={5} />
          <path d="M232 108q44-20 86 8q0 34-22 40q-36 16-62-4z" fill="#ffc814" stroke="#132231" strokeWidth={5} />
        </g>
        <path d="M112 262Q92 60 254 130" fill="none" stroke="#132231" strokeWidth={15} />
        <path d="M112 262Q92 60 254 130" fill="none" stroke="#ff5b3a" strokeWidth={8} strokeDasharray="20 13" strokeLinecap="butt" />
        <circle cx="112" cy="262" r="13" fill="#fff" stroke="#132231" strokeWidth={6} />
        <circle cx="256" cy="131" r="13" fill="#fff" stroke="#132231" strokeWidth={6} />
        <g className="cv-float">
          <path transform="translate(142 104) rotate(-34) scale(4.6)" d="M11 0Q9.500-1.700 6-1.700L3-1.700L-3-10H-5.600L-2.400-1.600L-7-1.300L-9-4.400H-10.800L-9.600 0L-10.800 4.400H-9L-7 1.300L-2.400 1.600L-5.600 10H-3L3 1.700H6Q9.500 1.700 11 0z" fill="#fff" stroke="#132231" strokeWidth={1.5} />
        </g>
        <g transform="translate(262 20) rotate(6)">
          <rect width="78" height="78" rx="11" fill="#ffc814" stroke="#132231" strokeWidth={6} />
          <path d="M39 16L18 63M39 16L60 63M27 47H51" fill="none" stroke="#132231" strokeWidth={10} />
        </g>
      </g>
    ),
  },
  cross: {
    bg: "#2c5a4d",
    bg2: "#366b5c",
    deep: "#10231c",
    pattern: "plain",
    art: (
      <g strokeLinejoin="round" strokeLinecap="round">
        <g transform="rotate(-5 180 200)">
          <rect x="34" y="34" width="292" height="330" fill="#f4eddc" stroke="#1c1a16" strokeWidth={7} />
          <path d="M58 62H302M58 74H302" stroke="#1c1a16" strokeWidth={5} />
          <path d="M58 92H150M210 92H302" stroke="#1c1a1677" strokeWidth={5} />
          <rect x="62" y="164" width="52" height="52" fill="#fffdf6" stroke="#1c1a16" strokeWidth={5} />
          <rect x="114" y="164" width="52" height="52" fill="#fffdf6" stroke="#1c1a16" strokeWidth={5} />
          <rect x="166" y="164" width="52" height="52" fill="#f7a08a" stroke="#1c1a16" strokeWidth={5} />
          <rect x="218" y="164" width="52" height="52" fill="#fffdf6" stroke="#1c1a16" strokeWidth={5} />
          <rect x="166" y="112" width="52" height="52" fill="#fffdf6" stroke="#1c1a16" strokeWidth={5} />
          <rect x="166" y="216" width="52" height="52" fill="#fffdf6" stroke="#1c1a16" strokeWidth={5} />
          <rect x="166" y="268" width="52" height="52" fill="#fffdf6" stroke="#1c1a16" strokeWidth={5} />
          <path d="M80 220v-32M80 206l18-18M86 201l14 19M132 220l12-33 12 33M136 209h16M184 219v-32h12q10 0 8 8q-2 6-14 7q18 0 18 9q0 8-12 8zM236 220l12-33 12 33M240 209h16" transform="translate(4 -14)" fill="none" stroke="#1f3f8f" strokeWidth={6} />
          <path d="M200 125q-13 2-12 14t13 11t12-14t-13-11zM200 230q-13 2-12 14t13 11t12-14t-13-11zM190 306v-32M190 292l18-18M196 287l14 19" fill="none" stroke="#1f3f8f" strokeWidth={6} />
          <path d="M62 292h88M62 312h76M62 332h84M250 292h52M250 312h44M250 332h52" stroke="#1c1a1655" strokeWidth={5} />
        </g>
        <path d="M224 190q26-20 40 6q28-4 22 22q20 16-4 28q-6 24-30 12q-22 16-32-8q-26-6-12-28q-8-24 16-32z" fill="#1c1a16" />
        <circle cx="300" cy="188" r="7" fill="#1c1a16" />
        <g className="cv-float">
          <path d="M252 218L340 108l26 21l-88 110l-34 12z" fill="#e03a22" stroke="#1c1a16" strokeWidth={7} />
          <path d="M252 218l26 21l-34 12z" fill="#f4d9a8" stroke="#1c1a16" strokeWidth={6} />
          <path d="M340 108l12-15q12-6 22 4q8 9 2 19l-10 13z" fill="#ffd0c4" stroke="#1c1a16" strokeWidth={7} />
          <path d="M265 228l88-110" stroke="#8f1c0c" strokeWidth={5} />
        </g>
      </g>
    ),
  },
  mafia: {
    bg: "#8f1626",
    bg2: "#a81c30",
    deep: "#2a060c",
    pattern: "rays",
    art: (
      <O>
        <circle cx="200" cy="142" r="122" fill="#ffe3a3" />
        <g className="cv-float">
          <path d="M92 300c4-52 40-72 74-80h68c34 8 70 28 74 80z" fill="#1d1a28" />
          <path d="M168 222l32 62 32-62z" fill={CREAM} />
          <path d="M193 236h14l7 40-14 20-14-20z" fill="#e5203f" />
          <path d="M150 136q0 86 50 90 50-4 50-90z" fill="#2a1a20" />
          <path d="M240 140q2 62-28 82 38-12 38-82z" fill="#ff8a5c" strokeWidth={0} />
          <path d="M166 160q14-13 27 1-14 7-27-1zM207 161q13-14 27-1-13 8-27 1z" fill="#ffd23f" strokeWidth={4} />
          <path d="M142 122q-4-74 32-80 16-2 26 8 10-10 26-8 36 6 32 80z" fill="#2b2738" />
          <path d="M141 122q59 18 118 0l-2-24q-57 15-114 0z" fill="#e5203f" />
          <path d="M96 138q14-22 46-20 58 16 116 0 32-2 46 20-46 28-104 28T96 138z" fill="#2b2738" />
          <path d="M206 202l46 14-4 12-44-13z" fill="#a8622f" />
          <g className="cv-flash">
            <circle cx="252" cy="223" r="9" fill="#ff9a2e" strokeWidth={4} />
          </g>
          <path d="M264 212q18-16 6-34t8-34" fill="none" stroke={CREAM} strokeWidth={9} opacity={0.75} />
        </g>
        <path d="M20 330v-60l34-30 34 30v-22h34v52h36v-34l28-26 28 26v34h36v-52h34v22l34-30 34 30v60z" fill="#3a0a14" />
        <path d="M46 274h16v18H46zM100 268h14v16h-14zM178 276h16v18h-16zM286 268h14v16h-14zM342 274h16v18h-16z" fill="#ffd23f" strokeWidth={4} />
      </O>
    ),
  },
  // Хто це зліпив? — потвора з трьох різних аркушів, зшита нитками
  golem: {
    bg: "#7a4fb0",
    bg2: "#8a60c0",
    deep: "#25123d",
    pattern: "plain",
    art: (
      <O>
        <g className="cv-float">
          <path d="M104 24L300 36L294 152L98 142Z" fill="#ffd75e" />
          <path d="M150 128C124 60 178 44 204 46s72 16 48 88" fill="#9fd36b" />
          <circle cx="178" cy="86" r="19" fill="#fff" />
          <circle cx="226" cy="82" r="12" fill="#fff" />
          <circle cx="182" cy="88" r="6" fill="#14222b" strokeWidth={0} />
          <circle cx="225" cy="83" r="4" fill="#14222b" strokeWidth={0} />
          <path d="M174 118l12-8 12 10 12-10 12 8" fill="none" strokeWidth={7} />
          <path d="M170 48L160 20M206 44V12M240 52L256 26" fill="none" strokeWidth={7} />
        </g>
        <path d="M86 154L306 146L314 268L94 274Z" fill="#8fd0dc" />
        <path d="M158 150L128 176L146 272H252L268 172L246 148Z" fill="#e5484d" />
        <path d="M130 184L60 214L48 172M266 182L336 156L352 196" fill="none" strokeWidth={13} />
        <path d="M200 172v86" strokeWidth={6} />
        <circle cx="216" cy="196" r="5" fill="#fff" strokeWidth={4} />
        <circle cx="216" cy="232" r="5" fill="#fff" strokeWidth={4} />
        <path d="M100 282L304 278L300 388L92 390Z" fill="#f2a0b8" />
        <path d="M146 280L138 360H104V376H172L198 306L218 376H290V360H250L250 279Z" fill="#fff3d9" />
        <path d="M142 146l10 14 10-16 12 16 10-16 12 16 10-16 12 16 10-16 12 16 10-18M138 270l12 14 10-16 12 16 10-16 12 16 10-16 12 16 10-16 12 16 10-16" fill="none" strokeWidth={6} stroke="#14222b" />
      </O>
    ),
  },
  // На око — піца, розрізана геть не навпіл, і ніж
  eye: {
    bg: "#2f7d6a",
    bg2: "#3a8d79",
    deep: "#0f2f28",
    pattern: "plain",
    art: (
      <O>
        <circle cx="196" cy="216" r="146" fill="#f4efe2" />
        <g transform="translate(-10 8)">
          <path d="M252 116A116 116 0 1 0 186 330Z" fill="#d98a3d" />
          <path d="M238 128A98 98 0 1 0 180 312Z" fill="#f6c544" strokeWidth={6} />
          <circle cx="146" cy="176" r="19" fill="#d4452f" />
          <circle cx="122" cy="238" r="19" fill="#d4452f" />
          <circle cx="192" cy="218" r="19" fill="#d4452f" />
          <circle cx="206" cy="156" r="15" fill="#d4452f" />
        </g>
        <g transform="translate(24 -4)">
          <path d="M252 116A116 116 0 0 1 186 330Z" fill="#d98a3d" />
          <path d="M250 138A98 98 0 0 1 198 312Z" fill="#f6c544" strokeWidth={6} />
          <circle cx="256" cy="200" r="17" fill="#d4452f" />
          <circle cx="236" cy="258" r="17" fill="#d4452f" />
        </g>
        <g className="cv-float">
          <path d="M214 214C206 150 226 88 262 44L292 54C284 110 256 168 214 214Z" fill="#e8eef0" />
          <path d="M262 44L282-14L318-2L292 54Z" fill="#b8452f" />
        </g>
        <path d="M44 74q36-34 72 0q-36 34-72 0z" fill="#fff" />
        <circle cx="82" cy="74" r="13" fill="#14222b" strokeWidth={0} />
        <path d="M44 74q36-34 72 0" fill="none" strokeWidth={9} />
      </O>
    ),
  },
  robots: {
    bg: "#3a2320",
    bg2: "#4a2b22",
    deep: "#130d10",
    pattern: "rays",
    art: (
      <O>
        <path d="M-10 262L58 218h244l68 44v78H-10z" fill="#4a4f58" />
        <path d="M58 218h244l14 9H44z" fill="#f5b81f" strokeWidth={5} />
        <path d="M86 218l-14 9M126 218l-10 9M166 218l-4 9M206 218l4 9M246 218l10 9M284 218l14 9" strokeWidth={9} />
        <path d="M20 296q70-26 150-10M196 312q60-22 140-6" fill="none" stroke="#2b2f36" strokeWidth={5} />
        <g className="cv-float">
          <g transform="rotate(158 246 104)">
            <path d="M184 118l10-40 28-18h62l26 34 6 24z" fill="#35c46a" />
            <path d="M210 76h34v18h-40z" fill="#17181b" strokeWidth={4} />
            <path d="M270 74l26 22M258 74l28 24" stroke="#f5b81f" strokeWidth={6} />
            <circle cx="206" cy="122" r="19" fill="#22252b" />
            <circle cx="206" cy="122" r="8" fill="#a9b0b8" strokeWidth={4} />
            <circle cx="288" cy="122" r="19" fill="#22252b" />
            <circle cx="288" cy="122" r="8" fill="#a9b0b8" strokeWidth={4} />
          </g>
          <path d="M166 60l-22-18M186 34l-10-26M322 66l22-20M334 108l28 2" fill="none" stroke="#ffd23f" strokeWidth={7} />
        </g>
        <g className="cv-recoil">
          <path d="M36 268l6-66 40-24h44l92 76v14z" fill="#e5484d" />
          <path d="M42 214l84 0 62 46H38z" fill="#b8323a" stroke="none" />
          <path d="M52 176h58l8 16H46z" fill="#22252b" />
          <path d="M62 176v-16M76 176v-16M90 176v-16" stroke="#a9b0b8" strokeWidth={7} />
          <path d="M112 196l18-6 8 14-18 6z" fill="#fff3c4" strokeWidth={4} />
          <path d="M124 200L190 118l20 14-66 82z" fill="#c9d0d8" />
          <path d="M162 158l18 13M150 173l18 13" stroke="#17181b" strokeWidth={7} />
          <path d="M190 118l22-10-2 24z" fill="#fff" strokeWidth={4} />
          <path d="M126 240l34-44" stroke="#e9eef2" strokeWidth={9} />
          <circle cx="72" cy="272" r="30" fill="#22252b" />
          <circle cx="72" cy="272" r="14" fill="#a9b0b8" strokeWidth={4} />
          <circle cx="164" cy="272" r="30" fill="#22252b" />
          <circle cx="164" cy="272" r="14" fill="#a9b0b8" strokeWidth={4} />
        </g>
        <path d="M214 246l26-14M218 262l34 0M210 230l16-22" fill="none" stroke="#ffd23f" strokeWidth={6} />
      </O>
    ),
  },
  // Що це за звук? — двері в дерматині, з-під яких лізуть звуки
  review: {
    bg: "#2f58b0",
    bg2: "#3b67c4",
    deep: "#14234d",
    pattern: "rays",
    art: (
      <O>
        <path d="M64 176L98 130H302L336 176z" fill="#6f4522" />
        <path d="M64 176L22 124 66 96 98 130zM336 176l42-52-44-28-32 34z" fill="#e6bb83" />
        <g className="cv-float">
          <path d="M134 40l128-10 12 146H146z" fill="#ffc531" />
          <path d="M204 60q-28 20-18 50t46 24q-34 20-62-8t-8-62q14-20 42-4z" fill="#fffdf6" strokeWidth={7} />
          <path d="M238 60l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#fffdf6" strokeWidth={5} />
        </g>
        <path d="M64 176H336V350H64z" fill="#d39f63" />
        <path d="M64 176L84 214H316L336 176" fill="#e6bb83" />
        <path d="M112 236h176v92H112z" fill="#fffdf6" />
        {[0, 1, 2, 3, 4].map((i) => (
          <path key={i} d={`M${136 + i * 32} 254l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z`} fill={i ? "#fffdf6" : "#ffb81f"} strokeWidth={4} />
        ))}
        <path d="M130 308h140" stroke={INK} strokeWidth={7} />
      </O>
    ),
  },
  noise: {
    bg: "#7fb39d",
    bg2: "#93c4af",
    deep: "#23463b",
    pattern: "dots",
    art: (
      <O>
        <path d="M84 62h176v286H84z" fill="#c9a86a" />
        <path d="M100 78h144v270H100z" fill="#7a2f33" />
        <path d="M100 124l36 45 36-45 36 45 36-45M100 214l36-45 36 45 36-45 36 45M100 214l36 45 36-45 36 45 36-45M100 304l36-45 36 45 36-45 36 45" fill="none" stroke="#4d1a1f" strokeWidth={6} />
        {[
          [136, 169],
          [208, 169],
          [172, 214],
          [136, 259],
          [208, 259],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="7" fill="#ffcf5c" strokeWidth={4} />
        ))}
        <circle cx="172" cy="122" r="17" fill="#efe6cf" strokeWidth={6} />
        <circle cx="175" cy="122" r="6" fill={INK} stroke="none" />
        <path d="M232 226h-30" stroke={INK} strokeWidth={18} />
        <path d="M232 226h-29" stroke="#efe6cf" strokeWidth={8} />
        <path d="M96 338h152v14H96z" fill="#ffe27a" strokeWidth={6} />
        <g className="cv-float" fill="none" strokeWidth={12}>
          <path d="M276 172q22 34 0 68" stroke="#c0392b" />
          <path d="M302 146q38 60 0 120" stroke="#c0392b" />
          <path d="M330 120q54 86 0 172" stroke="#c0392b" />
        </g>
      </O>
    ),
  },
  // Матюкальна дуель — фрак, циліндр і рупор, з якого летить добірне
  curse: {
    bg: "#f0a878",
    bg2: "#f6bd92",
    deep: "#4a3344",
    pattern: "rays",
    art: (
      <O>
        <circle cx="206" cy="196" r="126" fill="#ffe2a8" stroke="none" />
        <path d="M62 330q14-128 90-128t90 128z" fill="#7a2f3b" />
        <path d="M130 206l22 58 22-58z" fill="#f7efe0" />
        <path d="M134 212l18 12 18-12v22l-18-11-18 11z" fill="#ffcf5c" strokeWidth={5} />
        <circle cx="150" cy="158" r="50" fill="#f2c79c" />
        <circle cx="138" cy="152" r="10" fill="#fff" strokeWidth={5} />
        <circle cx="172" cy="152" r="10" fill="#fff" strokeWidth={5} />
        <circle cx="141" cy="154" r="4" fill={INK} stroke="none" />
        <circle cx="175" cy="154" r="4" fill={INK} stroke="none" />
        <path d="M124 134l22 8M186 134l-20 8" fill="none" strokeWidth={6} />
        <path d="M112 116l-6-62q44-14 86 0l-6 62z" fill="#2a2634" />
        <path d="M110 98q40 12 78 0l-2 18q-38 8-74 0z" fill="#b5483c" strokeWidth={5} />
        <path d="M86 114q64 24 126 0 4 16-10 18-54 12-106 0-14-2-10-18z" fill="#2a2634" />
        <g className="cv-float">
          <path d="M186 176l22-5 70-40v96l-70-33-22-4z" fill="#d9a03c" />
          <path d="M278 131q16 48 0 96-16-48 0-96z" fill="#8a5a1c" strokeWidth={6} />
          <path d="M306 118l26-20M314 176h30M306 236l24 20" fill="none" stroke="#b5483c" strokeWidth={11} />
          <path d="M300 146l34-12M302 208l32 12" fill="none" strokeWidth={7} />
        </g>
      </O>
    ),
  },
  // Повідомлення о третій ночі — телефон під місяцем, бульбашка полетіла не туди
  sms: {
    bg: "#22335c",
    bg2: "#2a3d6b",
    deep: "#0f1830",
    pattern: "dots",
    art: (
      <O>
        <path d="M322 62a44 44 0 1 0 22 74 50 50 0 0 1-22-74z" fill="#f6e7bd" />
        <g transform="rotate(-7 200 210)">
          <rect x="112" y="66" width="168" height="260" rx="26" fill="#121b33" />
          <rect x="126" y="84" width="140" height="224" rx="12" fill="#4a6399" strokeWidth={5} />
          <rect x="126" y="84" width="140" height="34" rx="12" fill="#1c2947" strokeWidth={5} />
          <circle cx="146" cy="101" r="9" fill="#ffd166" strokeWidth={4} />
          <path d="M164 101h54" stroke="#f6eedd" strokeWidth={7} />
          <path d="M138 184h64q12 0 12 12v14q0 12-12 12h-64z" fill="#f6eedd" strokeWidth={5} />
          <path d="M150 203h48" strokeWidth={6} />
          <path d="M256 236h-50q-12 0-12 12v12q0 12 12 12h50z" fill="#ff9a76" strokeWidth={5} />
          <path d="M208 254h34" strokeWidth={6} />
        </g>
        <g className="cv-float" transform="rotate(6 230 160)">
          <path d="M172 112h136q20 0 20 20v44q0 20-20 20h-4l12 26-40-26H172q-20 0-20-20v-44q0-20 20-20z" fill="#ff9a76" />
          <circle cx="204" cy="150" r="17" fill="#fff" strokeWidth={5} />
          <circle cx="256" cy="150" r="17" fill="#fff" strokeWidth={5} />
          <circle cx="209" cy="154" r="6" fill={INK} stroke="none" />
          <circle cx="261" cy="154" r="6" fill={INK} stroke="none" />
          <path d="M186 126l26-6M274 126l-26-6" fill="none" strokeWidth={5} />
          <ellipse cx="230" cy="178" rx="9" ry="7" fill="#7a2a2a" strokeWidth={4} />
        </g>
      </O>
    ),
  },
  jars: {
    bg: "#c9502f",
    bg2: "#db6a3f",
    deep: "#3a140d",
    pattern: "checks",
    art: (
      <O>
        <path d="M20 318H380V346H20z" fill="#b98148" />
        <path d="M64 346v30h26l14-30M336 346v30h-26l-14-30" fill="#94623b" />
        <g>
          <path d="M44 214q-10 6-10 20v66q0 18 18 18h66q18 0 18-18v-66q0-14-10-20z" fill="#6f9e32" />
          <path d="M40 212q2-28 45-28t45 28q-45 10-90 0z" fill="#f4ead2" />
          <rect x="54" y="242" width="62" height="52" rx="7" fill="#fbf1da" />
          <path d="M72 254h26l-16 30" fill="none" strokeWidth={8} />
        </g>
        <g>
          <path d="M274 214q-10 6-10 20v66q0 18 18 18h66q18 0 18-18v-66q0-14-10-20z" fill="#4b55b0" />
          <path d="M270 212q2-28 45-28t45 28q-45 10-90 0z" fill="#ffc968" />
          <rect x="284" y="242" width="62" height="52" rx="7" fill="#fbf1da" />
          <path d="M296 268h20M306 258v20M324 262q2-9 10-7 8 4-2 14l-9 10h16" fill="none" strokeWidth={6} />
        </g>
        <g className="cv-float">
          <path d="M136 122q-16 9-16 30v140q0 26 26 26h108q26 0 26-26V152q0-21-16-30z" fill="#c42a36" />
          <path d="M124 160q76-14 152 0" fill="none" stroke="#f0707a" strokeWidth={8} />
          <path d="M128 118q0-44 72-46 72 2 72 46-72 16-144 0z" fill="#fbf1da" />
          <path d="M118 126q8 12 18 4 12 12 26 2 12 12 26 1 12 12 26 0 12 10 26-1 12 9 24-2 10 6 18-6" fill="#fbf1da" />
          <path d="M127 118q73 16 146 0" fill="none" stroke="#c42a36" strokeWidth={9} />
          <g fill="#c42a36" stroke="none">
            <circle cx="164" cy="100" r="6" />
            <circle cx="200" cy="88" r="6" />
            <circle cx="236" cy="100" r="6" />
            <circle cx="200" cy="110" r="6" />
          </g>
          <rect x="142" y="176" width="116" height="108" rx="12" fill="#fbf1da" />
          <path d="M184 202l20-10v68M184 262h40" fill="none" strokeWidth={13} />
          <path d="M136 176v92" stroke="#fff" strokeWidth={7} opacity=".7" />
        </g>
      </O>
    ),
  },
  slob: {
    bg: "#3f7a69",
    bg2: "#4b8b78",
    deep: "#17322b",
    pattern: "checks",
    art: (
      <O>
        <ellipse cx="206" cy="330" rx="150" ry="26" fill="#17322b" stroke="none" opacity=".45" />
        <g transform="rotate(-34 200 320)">
          <rect x="140" y="110" width="118" height="168" rx="12" fill="#274b63" />
          <path d="M199 138l36 56-36 56-36-56z" fill="none" stroke="#7fb0c4" strokeWidth={7} />
          <path d="M199 172l14 22-14 22-14-22z" fill="#e2573f" stroke="none" />
        </g>
        <g transform="rotate(30 200 320)">
          <rect x="142" y="104" width="118" height="168" rx="12" fill="#fdf7e7" />
          <path d="M201 156c-54 44-41 82-11 72 6-2 9-7 10-12-1 13-5 20-13 25h28c-8-5-12-12-13-25 1 5 4 10 10 12 30 10 43-28-11-72z" fill="#231a1c" stroke="none" />
        </g>
        <g className="cv-float">
          <rect x="132" y="86" width="136" height="196" rx="14" fill="#fdf7e7" />
          <path d="M153 131v-27h9a8 8 0 0 1 0 16h-9" fill="none" stroke="#c5302b" strokeWidth={7} />
          <path d="M160 160c-18-14-13-27-5-25 4 1 5 4 5 6 0-2 1-5 5-6 8-2 13 11-5 25z" fill="#c5302b" stroke="none" />
          <path d="M156 282q2-44 48-44t48 44z" fill="#c5302b" />
          <path d="M172 196q-2 50 32 50t32-50q0-22-32-22t-32 22z" fill="#f6cda0" />
          <path d="M190 200v6M218 200v6" strokeWidth={9} />
          <path d="M194 226q12-10 22 1" fill="none" strokeWidth={5} />
          <path d="M160 188q0-42 44-42 42 0 40 34 24 2 26 14-34-12-110-6z" fill="#3a5fa8" />
          <path d="M218 224l34 10" strokeWidth={7} stroke="#f4efdf" />
          <path d="M250 233l7 2" strokeWidth={8} stroke="#ff8a3d" />
        </g>
      </O>
    ),
  },
  ice: {
    bg: "#1f6f86",
    bg2: "#2b8199",
    deep: "#0b2b38",
    pattern: "plain",
    art: (
      <O>
        <path d="M-10 60q24-14 48 0M330 40q24-14 48 0M352 150q20-12 40 0M-20 200q20-12 40 0" fill="none" stroke="#8fd0dc" strokeWidth={7} />
        <path d="M44 214l54-46 88-20 96 12 72 44-12 50-70 34-120 12-84-28z" fill="#7fb3c1" transform="translate(0 24)" />
        <path d="M44 214l54-46 88-20 96 12 72 44-12 50-70 34-120 12-84-28z" fill="#f1f6f2" />
        <path d="M268 160l-22 40 30 26-14 56M98 168l24 34-14 30" fill="none" stroke="#5e93a3" strokeWidth={6} />
        <g className="cv-float">
          <ellipse cx="338" cy="306" rx="46" ry="21" fill="#f5b81f" />
          <path d="M318 304c-4-34 44-34 40 0z" fill="#fff" />
          <path d="M320 292h36" stroke="#2b4a7c" strokeWidth={7} />
          <circle cx="338" cy="256" r="23" fill="#ffd9b0" />
          <path d="M330 262h16" strokeWidth={5} />
          <path d="M328 250l6 5M350 250l-6 5" strokeWidth={5} />
        </g>
        <g transform="rotate(16 238 220)">
          <path d="M206 128c-20 26-26 56-28 92 26 14 82 14 108 0-2-36-8-66-28-92-14-8-38-8-52 0z" fill="#3478f6" />
          <path d="M232 128l-14 98h30z" fill="#fff" />
          <path d="M229 150h8M226 170h13M222 192h20M219 212h26" stroke="#2b4a7c" strokeWidth={7} />
          <path d="M176 212c30 14 82 14 112 0 8 18-2 26-14 28-24 8-60 8-84 0-12-2-22-10-14-28z" fill="#fbf1dd" />
          <path d="M262 142q34-12 44-42" fill="none" strokeWidth={30} />
          <path d="M262 142q34-12 44-42" fill="none" stroke="#3478f6" strokeWidth={18} />
          <circle cx="307" cy="96" r="13" fill="#fbf1dd" />
          <circle cx="232" cy="100" r="30" fill="#ffd9b0" />
          <circle cx="240" cy="114" r="8" fill="#7a2136" strokeWidth={4} />
          <path d="M196 92c-4-46 76-46 72 0-20-10-52-10-72 0z" fill="#23407c" />
          <path d="M194 98c2-22 74-22 76 0-20-9-56-9-76 0z" fill="#fbf1dd" />
        </g>
        <g className="cv-recoil">
          <g transform="rotate(22 120 220)">
            <path d="M92 132c-20 26-26 58-28 94 26 14 82 14 108 0-2-36-8-68-28-94-14-8-38-8-52 0z" fill="#e5484d" />
            <path d="M126 130v92" stroke="#fbf1dd" strokeWidth={12} />
            <circle cx="126" cy="156" r="6" fill="#3a2a1c" strokeWidth={3} />
            <circle cx="126" cy="180" r="6" fill="#3a2a1c" strokeWidth={3} />
            <circle cx="126" cy="204" r="6" fill="#3a2a1c" strokeWidth={3} />
            <path d="M62 216c30 14 82 14 112 0 8 18-2 26-14 28-24 8-60 8-84 0-12-2-22-10-14-28z" fill="#fbf1dd" />
            <path d="M138 150l52-10" fill="none" strokeWidth={32} />
            <path d="M138 150l52-10" fill="none" stroke="#e5484d" strokeWidth={20} />
            <circle cx="194" cy="138" r="14" fill="#fbf1dd" />
            <circle cx="118" cy="104" r="30" fill="#ffd9b0" />
            <path d="M112 118q12 8 24-4" fill="none" strokeWidth={5} />
            <path d="M82 96c-4-46 76-46 72 0-20-10-52-10-72 0z" fill="#7c2226" />
            <path d="M80 102c2-22 74-22 76 0-20-9-56-9-76 0z" fill="#fbf1dd" />
          </g>
        </g>
        <path d={star(212, 150, 30, 13, 8)} fill="#ffd23f" />
      </O>
    ),
  },

  // Танчики — рикошет у лабіринті
  tanks: {
    bg: "#c9a24a",
    bg2: "#d6b05a",
    deep: "#3d2a05",
    pattern: "grid",
    art: (
      <O>
        <path d="M30 40h26v150H30zM56 40h140v26H56zM330 120h26v170h-26z" fill="#7d5a2a" />
        <path d="M244 118L330 176 252 262" fill="none" stroke="#fff" strokeWidth={8} strokeDasharray="4 18" />
        <g className="cv-dash">
          <circle cx="330" cy="176" r="1" fill="none" stroke="none" />
          <path d={star(326, 178, 34, 15, 8)} fill="#ffd23f" />
        </g>
        <g transform="rotate(34 170 170)">
          <rect x="86" y="94" width="168" height="38" rx="12" fill="#2f4d2a" />
          <rect x="86" y="212" width="168" height="38" rx="12" fill="#2f4d2a" />
          <path d="M104 94v38M130 94v38M156 94v38M182 94v38M208 94v38M234 94v38M104 212v38M130 212v38M156 212v38M182 212v38M208 212v38M234 212v38" strokeWidth={4} />
          <rect x="98" y="120" width="146" height="104" rx="14" fill="#58a644" />
          <g className="cv-recoil">
            <rect x="196" y="158" width="122" height="28" rx="6" fill="#3f8030" />
            <rect x="300" y="150" width="26" height="44" rx="6" fill="#2f4d2a" />
          </g>
          <circle cx="170" cy="172" r="42" fill="#7fce62" />
          <circle cx="164" cy="166" r="19" fill="#3f8030" />
        </g>
        <g className="cv-float">
          <ellipse cx="252" cy="262" rx="15" ry="15" fill={INK} />
        </g>
      </O>
    ),
  },

  // Переїзд — рояль і гусак летять у кузов на картатій скатертині
  move: {
    bg: "#7cc4e8",
    bg2: "#a9ddf2",
    deep: "#2b3f7a",
    pattern: "rays",
    art: (
      <O>
        <g className="cv-bounce">
          <path d="M112 118L128 190M288 118L272 190M168 112L172 190M232 112L228 190" fill="none" strokeWidth={5} />
          <path d="M92 118C96 20 304 20 308 118Q281 136 254 118 227 136 200 118 173 136 146 118 119 136 92 118Z" fill="#e4574c" />
          <path d="M146 116C150 66 166 46 180 44M254 116C250 66 234 46 220 44" fill="none" stroke="#fff" strokeWidth={12} opacity={0.6} />
          <g transform="rotate(-9 200 205)">
            <path d="M122 226v44M278 226v44" strokeWidth={17} />
            <path d="M106 228V184H206Q252 186 294 208V228Z" fill="#2d2940" />
            <rect x="110" y="206" width="136" height="15" rx="2" fill="#fff" strokeWidth={4} />
            <path d="M127 206v9M144 206v9M161 206v9M178 206v9M195 206v9M212 206v9M229 206v9" strokeWidth={6} />
          </g>
        </g>
        <g>
          <path d="M318 214q-6 44 26 44 30 0 32-32 2-16 8-30 6-30-14-30-18 0-16 24 0 12-10 14-22 0-26 10z" fill="#fff" />
          <path d="M385 178l22 8-22 8z" fill="#ff8a1f" />
          <circle cx="374" cy="180" r="4" fill={INK} strokeWidth={0} />
          <path d="M306 194l-20-18M302 214l-26-4" fill="none" strokeWidth={6} />
        </g>
        <path d="M-10 288H330V330H-10Z" fill="#3b83cf" />
        <path d="M330 262h40l24 34 20 8v26h-84z" fill="#3b83cf" />
        <path d="M344 272h20l16 24h-36z" fill="#cfeaf2" strokeWidth={5} />
        <path d="M40 288v42M120 288v42M200 288v42M280 288v42" strokeWidth={6} />
        <path d="M10 288v-46h62v46zM84 288v-30h44v30z" fill="#dba566" />
        <path d="M41 242v46" stroke="#f1d9a8" strokeWidth={8} />
      </O>
    ),
  },
  // Пальцеплут — два пальці сплелися над тарілками
  plut: {
    bg: "#5cbdb1",
    bg2: "#7fd0c4",
    deep: "#8f1a1c",
    pattern: "dots",
    art: (
      <O>
        {(
          [
            [98, 92, "#d8342c"],
            [302, 92, "#4fa63a"],
            [98, 250, "#3b55c9"],
            [302, 250, "#f7b916"],
          ] as const
        ).map(([x, y, c]) => (
          <g key={c}>
            <circle cx={x} cy={y} r="56" fill={CREAM} />
            <circle cx={x} cy={y} r="39" fill={c} strokeWidth={4} />
            <path d={`M${x - 24} ${y - 12}q5-14 18-17`} fill="none" stroke="#fff" strokeWidth={6} />
          </g>
        ))}
        <g className="cv-bounce" fill="none">
          <path d="M-10 318Q70 300 128 226T300 96" stroke={INK} strokeWidth={62} />
          <path d="M-10 318Q70 300 128 226T300 96" stroke="#ff8a3d" strokeWidth={47} />
          <path d="M410 318Q330 304 272 226 236 178 196 168T98 94" stroke={INK} strokeWidth={62} />
          <path d="M410 318Q330 304 272 226 236 178 196 168T98 94" stroke="#8d6bf0" strokeWidth={47} />
          <path d="M-10 318Q70 300 128 226 150 196 178 180" stroke={INK} strokeWidth={62} strokeLinecap="butt" />
          <path d="M-10 318Q70 300 128 226 150 196 178 180" stroke="#ff8a3d" strokeWidth={47} />
        </g>
        {[98, 300].map((x) => (
          <g key={x} strokeWidth={4}>
            <circle cx={x - 13} cy="86" r="13" fill="#fff" />
            <circle cx={x + 13} cy="86" r="13" fill="#fff" />
            <circle cx={x === 98 ? x - 9 : x - 17} cy="88" r="5" fill={INK} />
            <circle cx={x === 98 ? x + 17 : x + 9} cy="88" r="5" fill={INK} />
            <path d={x === 98 ? "M86 110q12 10 24 0" : "M290 114q5-7 10 0t10 0"} fill="none" strokeWidth={6} />
          </g>
        ))}
      </O>
    ),
  },
  // Градус маразму — колба, що закипає смугами
  gradus: {
    bg: "#f0cd52",
    bg2: "#f6dc7c",
    deep: "#4a1238",
    pattern: "waves",
    art: (
      <O>
        <clipPath id="cv-gradus">
          <path d="M164 60V140L84 268q-14 36 26 36H290q40 0 26-36L236 140V60z" />
        </clipPath>
        <path d="M164 60V140L84 268q-14 36 26 36H290q40 0 26-36L236 140V60z" fill={CREAM} />
        <g clipPath="url(#cv-gradus)" strokeWidth={4}>
          <path d="M40 122q40-16 80 0t80 0 80 0 80 0V320H40z" fill="#de432f" />
          <path d="M40 160q40 16 80 0t80 0 80 0 80 0V320H40z" fill="#f0762f" />
          <path d="M40 196q40-16 80 0t80 0 80 0 80 0V320H40z" fill="#83bb78" />
          <path d="M40 232q40 16 80 0t80 0 80 0 80 0V320H40z" fill="#2b9c90" />
          <path d="M40 268q40-16 80 0t80 0 80 0 80 0V320H40z" fill="#163b57" />
        </g>
        <path d="M164 60V140L84 268q-14 36 26 36H290q40 0 26-36L236 140V60z" fill="none" />
        <path d="M150 58H250" strokeWidth={16} />
        <circle cx="168" cy="216" r="20" fill="#fff" />
        <circle cx="230" cy="210" r="27" fill="#fff" />
        <circle cx="174" cy="220" r="6" fill={INK} />
        <circle cx="222" cy="216" r="7" fill={INK} />
        <path d="M160 262q42 26 82-8" fill="none" strokeWidth={9} />
        <g className="cv-float">
          <circle cx="190" cy="26" r="13" fill="#de432f" />
          <circle cx="226" cy="8" r="9" fill="#f0762f" />
        </g>
        <g className="cv-bounce">
          <path d="M296 70l20 12 22-8-4 23 18 15-23 6-6 23-17-17-24 5 10-21-14-19 23 1z" fill="#2b9c90" />
          <Letter x={312} y={104} ch="7" size={34} fill="#fff" />
        </g>
      </O>
    ),
  },
  // Пінбол — фліпери й кулька
  tote: {
    bg: "#2f4a3c",
    bg2: "#3a5a49",
    deep: "#14211a",
    pattern: "rays",
    art: (
      <O>
        <path d="M30 300Q200 250 370 300V350H30z" fill="#b3aa99" />
        <g className="cv-float">
          <path d="M112 34L330 14l10 92-218 20q-2-16-14-14l-2-24q12-4 10-20z" fill="#e3a92b" />
          <path d="M282 22l8 88" strokeWidth={5} strokeDasharray="9 9" />
          <Letter x={200} y={72} ch="×8" size={54} />
        </g>
        <circle cx="142" cy="312" r="20" fill="#3a3532" />
        <circle cx="222" cy="312" r="20" fill="#3a3532" />
        <path d="M110 192H254L244 296q-62 16-124 0z" fill="#8a5a3c" />
        <path d="M100 178H264v20H100z" fill="#a9754f" />
        <circle cx="184" cy="236" r="16" fill="#fff" />
        <circle cx="224" cy="236" r="16" fill="#fff" />
        <circle cx="190" cy="238" r="5" fill={INK} />
        <circle cx="230" cy="238" r="5" fill={INK} />
        <path d="M166 208l32 12M242 208l-32 12" strokeWidth={9} />
        <path d="M84 150l22 34" strokeWidth={15} />
        <ellipse cx="66" cy="130" rx="42" ry="34" fill="#3a3532" transform="rotate(-24 66 130)" />
        <g className="cv-bounce">
          <path d="M300 306V242l14-14h50v78z" fill="#c8322b" />
          <path d="M326 228v-14h28v14" fill="none" strokeWidth={9} />
          <path d="M314 254l36 36M350 254l-36 36" stroke="#fff" strokeWidth={9} />
        </g>
      </O>
    ),
  },
  lototron: {
    bg: "#c4362f",
    bg2: "#d6483f",
    deep: "#4a100e",
    pattern: "dots",
    art: (
      <O>
        <g transform="translate(44 20) scale(0.9)">
        <path d="M58 40H342V350H58z" fill="#dfc28b" />
        <path d="M40 24H360V62H40z" fill="#ffcf3f" />
        <path d="M172 40h56l-14 44h-28z" fill="#fff8e6" />
        {[
          [104, 112],
          [168, 112],
          [232, 112],
          [296, 112],
          [136, 158],
          [264, 158],
          [104, 204],
          [296, 204],
          [136, 250],
          [200, 250],
          [264, 250],
        ].map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r="8" fill="#fff8e6" strokeWidth={5} />
        ))}
        <g className="cv-pulse" style={{ transformOrigin: "200px 186px" }}>
          <circle cx="200" cy="186" r="33" fill="#46c263" />
          <path d="M184 202l32-8-32-8 32-8-32-8" fill="none" strokeWidth={8} />
        </g>
        <path d="M58 290H342V350H58z" fill="#26222b" />
        <path d="M129 290h71v60h-71z" fill="#ffcf3f" />
        <Letter x={165} y={324} ch="150" size={28} />
        <path d="M200 290h71v60h-71z" fill="#3b8cff" />
        <Letter x={236} y={324} ch="?" size={38} />
        <path d="M80 322h28M292 322h28" stroke="#fff8e6" strokeWidth={9} />
        <circle cx="86" cy="250" r="22" fill="#a566f5" />
        <circle cx="316" cy="156" r="22" fill="#ff9ccf" />
        <g className="cv-bounce">
          <circle cx="244" cy="80" r="26" fill="#3b8cff" />
          <path d="M231 74q3-9 13-10" fill="none" stroke="#fff" strokeWidth={7} />
        </g>
        </g>
      </O>
    ),
  },
  pinball: {
    bg: "#3d1a78",
    bg2: "#4d2690",
    deep: "#170536",
    pattern: "rings",
    art: (
      <O>
        <g className="cv-pulse" style={{ transformOrigin: "122px 92px" }}>
          <circle cx="122" cy="92" r="46" fill="#ff3d81" />
          <circle cx="122" cy="92" r="26" fill="#fff" />
          <path d={star(122, 92, 19, 8, 5)} fill="#ff3d81" strokeWidth={4} />
        </g>
        <circle cx="284" cy="92" r="46" fill="#ffc21a" />
        <circle cx="284" cy="92" r="26" fill="#fff" />
        <Letter x={284} y={93} ch="50" size={22} />
        <circle cx="204" cy="42" r="26" fill="#25d0c0" />
        <circle cx="204" cy="42" r="11" fill="#fff" />
        <path d="M30 170l72 62-16 18-56-44zM370 170l-72 62 16 18 56-44z" fill="#25d0c0" />
        <g className="cv-flipL" style={{ transformOrigin: "112px 254px" }}>
          <path d="M106 230a26 26 0 0 1 24 4l62 34q10 8 2 18-6 6-14 4l-72-12a25 25 0 0 1-2-48z" fill="#ff3d81" />
          <circle cx="112" cy="254" r="9" fill="#fff" />
        </g>
        <g className="cv-flipR" style={{ transformOrigin: "288px 254px" }}>
          <path d="M294 230a26 26 0 0 0-24 4l-62 34q-10 8-2 18 6 6 14 4l72-12a25 25 0 0 0 2-48z" fill="#ff3d81" />
          <circle cx="288" cy="254" r="9" fill="#fff" />
        </g>
        <path d="M168 232q-26-50 0-92" fill="none" stroke="#fff" strokeWidth={7} strokeDasharray="2 16" />
        <g className="cv-bounce">
          <circle cx="202" cy="184" r="36" fill="#cfd6ea" />
          <path d="M182 174q4-14 18-16" fill="none" stroke="#fff" strokeWidth={9} />
        </g>
      </O>
    ),
  },

  // Руки-гаки — піаніно, яке тягнуть гуртом
  hooks: {
    bg: "#5fb4ea",
    bg2: "#7cc4f0",
    deep: "#1c2350",
    pattern: "plain",
    art: (
      <O>
        <path d="M26 250q4-24 28-20 12-22 36-10 26-6 24 18 20 2 16 18H28q-10-2-2-6zM286 264q4-18 22-16 12-16 30-6 24 0 22 20H290z" fill="#fff" />
        <g className="cv-teeter" style={{ transformOrigin: "200px -60px" }}>
          <g transform="rotate(-7 200 190)">
            <rect x="88" y="136" width="224" height="122" rx="10" fill="#3a2f5b" />
            <rect x="104" y="148" width="192" height="30" rx="6" fill="#54457f" />
            <rect x="80" y="192" width="240" height="30" rx="4" fill="#fff" />
            <path d="M110 192v30M140 192v30M170 192v30M200 192v30M230 192v30M260 192v30M290 192v30" strokeWidth={4} />
            <path d="M110 194v14M140 194v14M200 194v14M230 194v14M260 194v14" strokeWidth={13} />
            <circle cx="106" cy="264" r="11" fill="#ffc21a" />
            <circle cx="294" cy="264" r="11" fill="#ffc21a" />
          </g>
          <g transform="translate(112 128) rotate(4)">
            <path d="M0-300V-62" strokeWidth={12} />
            <path d="M0-300V-62" stroke="#ff4d5e" strokeWidth={4} />
            <path d="M-22 6v24M0 8v26M22 6v24M30-14l16 14-12 14" strokeWidth={30} />
            <rect x="-34" y="-36" width="68" height="50" rx="22" fill="#fff" />
            <path d="M-22 6v24M0 8v26M22 6v24M30-14l16 14-12 14" fill="#fff" stroke="#fff" strokeWidth={17} />
            <rect x="-31" y="-34" width="62" height="46" rx="20" fill="#fff" stroke="none" />
            <rect x="-28" y="-62" width="56" height="28" rx="9" fill="#ff4d5e" />
          </g>
          <g transform="translate(200 116) rotate(-3)">
            <path d="M0-300V-62" strokeWidth={12} />
            <path d="M0-300V-62" stroke="#ffc53d" strokeWidth={4} />
            <path d="M-22 6v24M0 8v26M22 6v24M30-14l16 14-12 14" strokeWidth={30} />
            <rect x="-34" y="-36" width="68" height="50" rx="22" fill="#fff" />
            <path d="M-22 6v24M0 8v26M22 6v24M30-14l16 14-12 14" fill="#fff" stroke="#fff" strokeWidth={17} />
            <rect x="-31" y="-34" width="62" height="46" rx="20" fill="#fff" stroke="none" />
            <rect x="-28" y="-62" width="56" height="28" rx="9" fill="#ffc53d" />
          </g>
          <g transform="translate(286 106) rotate(-8)">
            <path d="M0-300V-62" strokeWidth={12} />
            <path d="M0-300V-62" stroke="#36cf6b" strokeWidth={4} />
            <path d="M-22 6v24M0 8v26M22 6v24M30-14l16 14-12 14" strokeWidth={30} />
            <rect x="-34" y="-36" width="68" height="50" rx="22" fill="#fff" />
            <path d="M-22 6v24M0 8v26M22 6v24M30-14l16 14-12 14" fill="#fff" stroke="#fff" strokeWidth={17} />
            <rect x="-31" y="-34" width="62" height="46" rx="20" fill="#fff" stroke="none" />
            <rect x="-28" y="-62" width="56" height="28" rx="9" fill="#36cf6b" />
          </g>
        </g>
      </O>
    ),
  },

  // Крути-верти — барабан
  wheel: {
    bg: "#ff4d6d",
    bg2: "#ff6884",
    deep: "#5e0320",
    pattern: "rays",
    art: (
      <O>
        <path d="M150 282h100l22 32H128z" fill="#7a3fd0" />
        <circle cx="200" cy="164" r="134" fill="#ffc21a" />
        <g className="cv-spin" style={{ transformOrigin: "200px 164px" }}>
          {["#7a3fd0", "#fff4df", "#25d0c0", "#ff8a2b", "#1c55c4", "#fff4df", "#21c17a", "#ff3d81"].map((c, i) => (
            <path key={i} d={wedge(200, 164, 114, i * 45, i * 45 + 45)} fill={c} strokeWidth={5} />
          ))}
          {["500", "Ї", "×2", "Щ", "300", "Ґ", "+1", "Є"].map((t, i) => {
            const [x, y] = polar(200, 164, 78, i * 45 + 22.5).split(" ").map(Number);
            return (
              <g key={t} transform={`rotate(${i * 45 + 112.5} ${x} ${y})`}>
                <Letter x={x} y={y} ch={t} size={t.length > 2 ? 21 : 29} fill={i === 1 || i === 5 ? INK : "#fff"} />
              </g>
            );
          })}
        </g>
        <circle cx="200" cy="164" r="26" fill="#fff" />
        <circle cx="200" cy="164" r="9" fill={INK} />
        {Array.from({ length: 12 }, (_, i) => {
          const [x, y] = polar(200, 164, 124, i * 30).split(" ").map(Number);
          return <circle key={i} cx={x} cy={y} r="5.5" fill="#fff" stroke="none" />;
        })}
        <path d="M180 12h40l-20 50z" fill="#fff" />
      </O>
    ),
  },

  // Хто я? — силует із карткою на чолі
  whoami: {
    bg: "#1fb39a",
    bg2: "#33c4ab",
    deep: "#043c33",
    pattern: "rings",
    art: (
      <O>
        <path d="M66 312c0-52 48-78 134-78s134 26 134 78z" fill="#ff5c7a" />
        <path d="M168 214h64v40q-32 24-64 0z" fill="#e8a876" />
        <path d="M112 148c0-64 34-100 88-100s88 36 88 100-36 92-88 92-88-28-88-92z" fill="#ffc596" />
        <path d="M104 142c-6-70 36-114 98-114s104 40 94 112c-18-14-24-34-26-52-46 16-96 14-134 4-4 20-14 38-32 50z" fill="#2f2856" />
        <circle cx="166" cy="172" r="7" fill={INK} />
        <circle cx="234" cy="172" r="7" fill={INK} />
        <path d="M150 154q14-12 28-2M222 152q14-10 28 2" fill="none" />
        <ellipse cx="200" cy="212" rx="12" ry="9" fill="#7a1030" />
        <g className="cv-sway" style={{ transformOrigin: "200px 60px" }}>
          <g transform="rotate(-6 200 92)">
            <rect x="142" y="50" width="116" height="84" rx="12" fill="#ffd23f" />
            <Letter x={200} y={94} ch="?" size={66} />
          </g>
        </g>
        <path d="M330 86q26-4 26 20-2 16-18 20v12M338 160h.1M62 112q-24-8-20 18 2 14 16 18l-2 12M56 180h.1" fill="none" stroke="#fff" strokeWidth={10} />
      </O>
    ),
  },

  // Пиріг із сюрпризом — петарда з-під скоринки
  pie: {
    bg: "#ff6f9f",
    bg2: "#ff86af",
    deep: "#5c0a2b",
    pattern: "checks",
    art: (
      <O>
        <g className="cv-shake" style={{ transformOrigin: "214px 190px" }}>
          <g transform="rotate(16 214 130)">
            <rect x="186" y="66" width="58" height="140" rx="8" fill="#e5203f" />
            <path d="M186 96h58M186 120h58" stroke="#ffd23f" strokeWidth={11} />
            <path d="M186 90h58M186 126h58" strokeWidth={4} />
            <path d="M190 66q25-18 50 0" fill="#ff7a8d" />
            <path d="M215 56q-4-26 20-30" fill="none" strokeWidth={8} />
          </g>
          <g className="cv-flash">
            <path d={star(254, 32, 34, 13, 8)} fill="#ffd23f" />
            <circle cx="254" cy="32" r="8" fill="#fff" stroke="none" />
          </g>
        </g>
        <path d="M64 218h272l-30 74q-6 14-20 14H114q-14 0-20-14z" fill="#8f9bd0" />
        <path d="M100 240l18 58M150 240l8 60M200 240v60M250 240l-8 60M300 240l-18 58" strokeWidth={5} opacity={0.5} />
        <path d="M60 208c10-46 66-72 140-72s130 26 140 72z" fill="#e9a23f" />
        <path d="M164 150l20 32-14 26M250 146l-10 32 20 30" fill="none" strokeWidth={6} />
        <path d="M104 178q14-16 32-20M292 188q-8-14-20-20" fill="none" stroke="#ffd994" strokeWidth={9} />
        <path d="M186 182q14 10 34 2l-6 24h-24z" fill="#b81c43" />
        {Array.from({ length: 9 }, (_, i) => (
          <circle key={i} cx={64 + i * 34} cy="214" r="20" fill="#ffc566" />
        ))}
      </O>
    ),
  },
};
