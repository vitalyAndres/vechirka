/** «Німе кіно»: 14 намальованих кадрів у сепії. Репліка лягає в бульбашку поверх малюнка */
import { memo, type CSSProperties, type ReactNode } from "react";

const D = "#2b2019";
const B = "#6b5440";
const M = "#a68c6a";
const L = "#d8c39a";
const W = "#f6ebcd";

type Mood = "open" | "flat" | "smile" | "wow";
type Hat = "cap" | "kerchief" | "police" | "veil" | "top" | "hair" | "bald" | "bucket";

/** Голова з обличчям: r — радіус, look — куди дивляться зіниці */
function Head({ x, y, r = 17, hat = "hair", mood = "flat", look = 0, beard, skin = W }: { x: number; y: number; r?: number; hat?: Hat; mood?: Mood; look?: number; beard?: boolean; skin?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 20})`} strokeLinecap="round" strokeLinejoin="round">
      {hat === "veil" && <path d="M-22 -8C-34 20-34 48-38 74H38C34 48 34 20 22 -8Q0 -34-22 -8z" fill={W} opacity=".75" stroke={M} strokeWidth="1.5" />}
      <circle r="20" fill={skin} stroke={D} strokeWidth="2.6" />
      {hat !== "bucket" && (
        <>
          <g fill={D}>
            {mood === "wow" ? (
              <g fill={W} stroke={D} strokeWidth="2">
                <circle cx="-7" cy="-3" r="5" />
                <circle cx="8" cy="-3" r="5" />
              </g>
            ) : null}
            <circle cx={-7 + look * 2} cy="-3" r="2.4" />
            <circle cx={8 + look * 2} cy="-3" r="2.4" />
          </g>
          <path d={mood === "wow" ? "M-13 -13l8 -3M7 -16l8 3" : "M-12 -10l8 1M5 -9l8 -1"} stroke={D} strokeWidth="2.2" fill="none" />
          <path d={`M${look * 3} -1q${look >= 0 ? 6 : -6} 4 0 6`} stroke={B} strokeWidth="2" fill="none" />
          {mood === "open" || mood === "wow" ? <ellipse cx={look * 2} cy="11" rx="5" ry={mood === "wow" ? 5 : 4} fill={D} /> : <path d={mood === "smile" ? "M-7 9q7 7 14 0" : "M-5 11h10"} stroke={D} strokeWidth="2.4" fill="none" />}
          {beard && <path d="M-15 6Q-14 30 0 32 14 30 15 6 8 12 0 7-8 12-15 6z" fill={L} stroke={D} strokeWidth="2.4" />}
        </>
      )}
      {hat === "hair" && <path d="M-20 -4Q-20 -24 0 -23 20 -24 20 -4 12 -14-2 -14-14 -14-20 -4z" fill={B} stroke={D} strokeWidth="2.4" />}
      {hat === "veil" && <path d="M-20 -3Q-18 -24 0 -23 18 -24 20 -3 12 -15 0 -15-12 -15-20 -3zM-12 -20q4 -9 8 -2 4 -9 8 0 5 -7 8 3" fill={L} stroke={D} strokeWidth="2.2" />}
      {hat === "cap" && <path d="M-21 -7Q-20 -26 0 -26 20 -26 21 -7zM-21 -7h-10M21 -7q9 0 11 4H4" fill={B} stroke={D} strokeWidth="2.6" />}
      {hat === "police" && <path d="M-24 -14Q-20 -32 0 -31 20 -32 24 -14L19 -7H-19zM-19 -7Q0 -1 19 -7" fill={B} stroke={D} strokeWidth="2.6" />}
      {hat === "top" && <path d="M-26 -10H26M-15 -11V-40H15V-11z" fill={D} stroke={D} strokeWidth="4" />}
      {hat === "kerchief" && <path d="M-15 14Q-25 6-22 -8-16 -25 0 -25 16 -25 22 -8 25 6 15 14 21 -4 12 -12 0 -18-12 -12-21 -4-15 14zM-7 20L-16 31-2 24 9 32 7 20z" fill={B} stroke={D} strokeWidth="2.4" />}
      {hat === "bucket" && (
        <g>
          <path d="M-26 16L-19 -30H19L26 16z" fill={L} stroke={D} strokeWidth="2.8" />
          <path d="M-25 8H25M-20 -20H20" stroke={B} strokeWidth="2" />
          <path d="M-20 -26Q0 -52 20 -26" fill="none" stroke={D} strokeWidth="2.4" />
        </g>
      )}
    </g>
  );
}

const Torso = ({ x, y, w = 40, h = 60, fill = B, children }: { x: number; y: number; w?: number; h?: number; fill?: string; children?: ReactNode }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d={`M${-w * 0.32} 0Q${-w / 2} 2 ${-w / 2} ${h * 0.3}L${-w * 0.56} ${h}H${w * 0.56}L${w / 2} ${h * 0.3}Q${w / 2} 2 ${w * 0.32} 0z`} fill={fill} stroke={D} strokeWidth="2.4" strokeLinejoin="round" />
    {children}
  </g>
);
const Line = ({ d, w = 3, c = D, f = "none" }: { d: string; w?: number; c?: string; f?: string }) => <path d={d} fill={f} stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const Limb = ({ d, w = 9, c = B }: { d: string; w?: number; c?: string }) => (
  <>
    <Line d={d} w={w + 4.6} />
    <Line d={d} w={w} c={c} />
  </>
);

const Goat = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <Limb d="M-20 6v26M-9 8v24M16 8v24M26 6v26" w={5} c={W} />
    <path d="M-34 -14Q-8 -24 26 -18 38 -12 34 8-2 18-30 10-40 0-34 -14z" fill={W} stroke={D} strokeWidth="2.6" />
    <Line d="M-34 -12l-9 -8" w={5} />
    <path d="M22 -14L30 -42Q46 -46 58 -34L66 -24Q60 -16 48 -20L40 2z" fill={W} stroke={D} strokeWidth="2.6" strokeLinejoin="round" />
    <Line d="M36 -43q-4 -20-18 -22M42 -44q2 -18-8 -26" w={5} c={M} />
    <Line d="M30 -40l-12 2 9 6" w={2.4} f={L} />
    <circle cx="47" cy="-34" r="2.6" fill={D} />
    <Line d="M50 -18l-3 16 9 -12" w={2.4} f={L} />
    <ellipse cx="60" cy="-23" rx="5" ry="3" fill={D} />
  </g>
);

const Goose = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-30 26Q-46 4-22 -4-4 -8 0 -18V-50Q2 -68 18 -66 32 -62 28 -46 22 -38 22 -20 40 4 22 26z" fill={W} stroke={D} strokeWidth="2.8" strokeLinejoin="round" />
    <path d="M28 -58L52 -52 28 -46z" fill={M} stroke={D} strokeWidth="2.4" />
    <circle cx="19" cy="-56" r="2.8" fill={D} />
    <Line d="M12 -64l12 2" w={2.4} />
    <Line d="M-22 6Q-4 20 8 2" w={2.4} />
  </g>
);

const Cow = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <Limb d="M-46 30v44M-28 34v40M24 34v40M42 30v44" w={8} c={W} />
    <path d="M-62 -8Q-20 -24 50 -14 62 -4 56 34-4 48-56 36-68 14-62 -8z" fill={W} stroke={D} strokeWidth="2.8" />
    <path d="M-40 -14q18 8 8 24-20 8-26-4zM4 -16q26 4 20 24-20 12-30-4z" fill={B} />
    <Line d="M-62 0q-16 12-10 40" w={3} />
    <path d="M44 -22Q48 -48 70 -46 94 -48 96 -22L90 10Q70 22 52 10z" fill={W} stroke={D} strokeWidth="2.8" />
    <path d="M50 6Q70 -10 92 6 92 24 71 24 50 24 50 6z" fill={L} stroke={D} strokeWidth="2.4" />
    <Line d="M50 -44q-10 -4-8 -16M90 -44q10 -4 8 -16" w={5} c={M} />
    <path d="M46 -34l-18 -2 14 12zM94 -34l18 -2-14 12z" fill={B} stroke={D} strokeWidth="2.2" />
    <g fill={D}>
      <circle cx="60" cy="-22" r="3.4" />
      <circle cx="82" cy="-22" r="3.4" />
      <circle cx="64" cy="8" r="2.4" />
      <circle cx="78" cy="8" r="2.4" />
    </g>
    <Line d="M66 17l22 14" w={5} c={W} />
    <Line d="M66 17l22 14" w={1.4} />
  </g>
);

const Tree = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <path transform={`translate(${x} ${y}) scale(${s})`} d="M0 -80L22 -46H12L32 -14H6V4H-6V-14H-32L-12 -46H-22z" fill={B} stroke={D} strokeWidth="2.4" strokeLinejoin="round" />;

interface Shot {
  /** Бульбашка: місце в кадрі 300×200 */
  bubble: [x: number, y: number, w: number, h: number];
  /** Хвостик: звідки на краю бульбашки й докуди (поруч із ротом, щоб не закривати обличчя) */
  tail: [x: number, y: number, tipX: number, tipY: number];
  art: ReactNode;
}

const SHOTS: Record<string, Shot> = {
  goat: {
    bubble: [162, 10, 128, 58],
    tail: [162, 34, 140, 44],
    art: (
      <>
        <rect width="300" height="200" fill={L} />
        <path d="M0 150Q70 120 150 146T300 138V200H0z" fill={M} />
        <path d="M14 200V122H138V200z" fill={W} stroke={D} strokeWidth="3" />
        <path d="M0 126L74 78 152 126z" fill={B} stroke={D} strokeWidth="3" strokeLinejoin="round" />
        <Line d="M22 118l12 -8M44 118l18 -14M70 118l10 -16M98 118l-6 -12M122 118l-14 -12" w={2} />
        <rect x="58" y="140" width="34" height="30" fill={B} stroke={D} strokeWidth="2.6" />
        <Line d="M75 140v30M58 155h34" w={2} />
        <Goat x={82} y={62} s={0.86} />
        <Torso x={196} y={158} w={34} h={50} fill={B} />
        <Head x={196} y={144} r={15} hat="kerchief" mood="wow" look={-1} />
        <Torso x={246} y={156} w={36} h={50} fill={D} />
        <Head x={246} y={141} r={15} hat="cap" mood="wow" look={-1} beard />
        <Limb d="M232 168L216 150" w={6} c={B} />
      </>
    ),
  },
  cop: {
    bubble: [12, 10, 150, 50],
    tail: [146, 60, 135, 88],
    art: (
      <>
        <rect width="300" height="200" fill={L} />
        <path d="M0 120Q90 92 170 116T300 104V200H0z" fill={M} />
        <path d="M0 158H300V200H0z" fill={B} />
        <Line d="M10 178h40M80 178h40M150 178h40M220 178h40" c={L} w={4} />
        <path d="M66 136H160L152 160H76z" fill={W} stroke={D} strokeWidth="3" />
        <Line d="M66 146H158" w={2} />
        {[88, 142].map((x) => (
          <g key={x}>
            <circle cx={x} cy="166" r="17" fill={M} stroke={D} strokeWidth="4" />
            <Line d={`M${x} 150v32M${x - 16} 166h32`} w={2.4} />
          </g>
        ))}
        <Torso x={116} y={104} w={38} h={36} fill={B} />
        <Head x={116} y={90} r={16} hat="kerchief" mood="open" look={1} />
        <path d="M4 168V136Q2 118 26 118L44 104 38 86 52 90 60 98 66 118Q62 130 58 134V168H50V146H16V168z" fill={D} />
        <circle cx="50" cy="100" r="2" fill={W} />
        <Line d="M58 130L74 140" w={3} />
        <Torso x={226} y={112} w={42} h={64} fill={D} />
        <Line d="M214 176v18M238 176v18" w={9} />
        <Head x={226} y={94} hat="police" look={-1} />
        <Limb d="M208 122L188 106 188 80" w={7} c={B} />
        <Line d="M188 78V48" w={7} c={W} />
        <Line d="M188 72v5M188 60v5M188 49v4" w={7} />
        <circle cx="226" cy="128" r="3" fill={L} />
        <circle cx="226" cy="142" r="3" fill={L} />
      </>
    ),
  },
  wedding: {
    bubble: [10, 10, 110, 58],
    tail: [104, 68, 122, 92],
    art: (
      <>
        <rect width="300" height="200" fill={M} />
        <path d="M96 170V76Q98 14 162 14T228 76V170" fill="none" stroke={W} strokeWidth="12" />
        {[...Array(13)].map((_, i) => {
          const a = Math.PI * (i / 12);
          return <circle key={i} cx={162 - Math.cos(a) * 66} cy={i % 12 ? 84 - Math.sin(a) * 70 : 100} r={i % 2 ? 7 : 9} fill={i % 2 ? L : W} stroke={D} strokeWidth="2" />;
        })}
        <path d="M112 172L126 108H150L170 172z" fill={W} stroke={D} strokeWidth="2.6" strokeLinejoin="round" />
        <Head x={138} y={86} hat="veil" mood="open" look={-1} />
        <Torso x={194} y={104} w={42} h={70} fill={D}>
          <path d="M-7 0L0 22 7 0z" fill={W} />
          <path d="M-8 3l16 8V3L-8 11z" fill={B} />
        </Torso>
        <Head x={194} y={86} hat="hair" mood="wow" look={-1} />
        <Limb d="M176 126L160 134" w={7} c={D} />
        <circle cx="156" cy="136" r="8" fill={L} stroke={D} strokeWidth="2" />
        <circle cx="149" cy="142" r="6" fill={W} stroke={D} strokeWidth="2" />
        <g fill={D}>
          {[14, 62, 110, 158, 206, 254, 294].map((x, i) => (
            <path key={x} d={`M${x - 20} 200Q${x - 20} ${170 - (i % 2) * 6} ${x} ${168 - (i % 2) * 6}T${x + 20} 200z`} />
          ))}
          <path d="M100 172l10 -10 10 10zM196 166q10 -12 20 0z" />
        </g>
      </>
    ),
  },
  ufo: {
    bubble: [158, 10, 132, 50],
    tail: [268, 60, 251, 92],
    art: (
      <>
        <rect width="300" height="200" fill={B} />
        <path d="M40 66L10 176H128L96 66z" fill={W} opacity=".5" />
        <path d="M0 150Q120 134 300 152V200H0z" fill={D} />
        <ellipse cx="68" cy="48" rx="34" ry="26" fill={W} stroke={D} strokeWidth="3" />
        <ellipse cx="68" cy="60" rx="62" ry="17" fill={M} stroke={D} strokeWidth="3" />
        {[24, 46, 68, 90, 112].map((x) => (
          <circle key={x} cx={x} cy={62 - Math.abs(68 - x) * 0.05} r="4" fill={W} stroke={D} strokeWidth="1.6" />
        ))}
        <path d="M54 172Q50 138 70 136 90 138 86 172z" fill={M} stroke={D} strokeWidth="2.6" />
        <path d="M44 112Q44 88 70 88T96 112Q92 138 70 138T44 112z" fill={L} stroke={D} strokeWidth="2.6" />
        <ellipse cx="60" cy="112" rx="8" ry="11" fill={D} transform="rotate(16 60 112)" />
        <ellipse cx="81" cy="112" rx="8" ry="11" fill={D} transform="rotate(-16 81 112)" />
        <Line d="M66 130h9" w={2} />
        <Line d="M60 90l-8 -14M80 90l8 -14" w={2.4} />
        <Limb d="M86 150L108 138" w={5} c={M} />
        <Torso x={230} y={112} w={44} h={74} fill={M} />
        <Head x={230} y={94} hat="cap" mood="open" look={-1} beard />
        <Limb d="M212 126L190 140" w={8} c={M} />
        <Line d="M190 186V92M178 92V74M190 92V72M202 92V74M178 92H202" w={3.4} c={W} />
        {[20, 122, 156, 268].map((x) => (
          <g key={x} transform={`translate(${x} 182)`}>
            <circle r="13" fill={L} stroke={D} strokeWidth="2.4" />
            <Line d="M0 -12Q-10 0 0 12M0 -12Q10 0 0 12" w={1.8} />
          </g>
        ))}
      </>
    ),
  },
  doctor: {
    bubble: [142, 8, 150, 50],
    tail: [264, 58, 243, 90],
    art: (
      <>
        <rect width="300" height="200" fill={L} />
        <path d="M0 160H300V200H0z" fill={M} />
        <g stroke={M} strokeWidth="2">
          <path d="M0 40H300M0 80H300M0 120H300M60 0V160M120 0V160M180 0V160M240 0V160" fill="none" />
        </g>
        <rect x="16" y="16" width="42" height="42" fill={W} stroke={D} strokeWidth="2.6" />
        <Line d="M37 24v26M24 37h26" w={8} c={B} />
        <Cow x={76} y={104} />
        <Torso x={222} y={110} w={46} h={84} fill={W}>
          <Line d="M0 12v70" w={2} />
          <Line d="M-10 0Q-8 24 4 26" w={3} />
          <circle cx="6" cy="28" r="5" fill={B} stroke={D} strokeWidth="2" />
        </Torso>
        <Head x={222} y={92} hat="bald" mood="open" look={-1} />
        <circle cx="222" cy="75" r="7" fill={W} stroke={D} strokeWidth="2.4" />
        <Line d="M204 78q18 -10 36 0" w={3} />
        <Limb d="M242 128L262 144 254 152" w={8} c={W} />
        <rect x="238" y="140" width="26" height="34" rx="2" fill={W} stroke={D} strokeWidth="2.4" transform="rotate(-8 250 156)" />
        <Line d="M243 152l16 -2M244 159l16 -2M245 166l10 -1" w={1.8} />
      </>
    ),
  },
  grave: {
    bubble: [12, 12, 140, 56],
    tail: [134, 68, 153, 100],
    art: (
      <>
        <rect width="300" height="200" fill={D} />
        <circle cx="258" cy="40" r="26" fill={W} />
        <circle cx="248" cy="34" r="5" fill={L} />
        <circle cx="266" cy="48" r="7" fill={L} />
        <path d="M0 146Q80 128 160 144T300 136V200H0z" fill={B} />
        <Line d="M20 146V92M20 112l-14 -16M20 104l16 -20M20 92l-6 -14" w={5} c={B} />
        {[
          [40, 150, 1],
          [96, 158, 1.1],
          [262, 150, 1],
        ].map(([x, y, s]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
            <path d="M-17 22V-10Q-17 -28 0 -28T17 -10V22z" fill={M} stroke={D} strokeWidth="2.6" />
            <Line d="M0 -20v18M-7 -13h14" w={2.6} />
          </g>
        ))}
        <path d="M150 178V104Q150 66 182 66T216 104V178L205 166 194 178 183 166 172 178 161 166z" fill={W} stroke={L} strokeWidth="2" opacity=".95" />
        <circle cx="173" cy="94" r="4.4" fill={D} />
        <circle cx="191" cy="94" r="4.4" fill={D} />
        <ellipse cx="180" cy="108" rx="6" ry="7" fill={D} />
        <path d="M216 116q18 -2 20 14-12 -4-20 2z" fill={W} />
        <Head x={236} y={176} r={15} hat="cap" mood="wow" look={-1} />
      </>
    ),
  },
  fridge: {
    bubble: [10, 10, 142, 58],
    tail: [152, 42, 190, 68],
    art: (
      <>
        <rect width="300" height="200" fill={D} />
        <path d="M0 172H300V200H0z" fill={B} />
        <path d="M178 170L86 200H300V170z" fill={L} opacity=".5" />
        <rect x="176" y="16" width="86" height="160" rx="8" fill={W} stroke={M} strokeWidth="3" />
        <Line d="M178 118H260" w={2.6} c={B} />
        <Line d="M250 92v16M250 126v18" w={5} c={B} />
        <path d="M194 44l14 4M244 44l-14 4" stroke={D} strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="204" cy="58" rx="6" ry="7" fill={D} />
        <ellipse cx="234" cy="58" rx="6" ry="7" fill={D} />
        <path d="M202 78Q218 96 236 78 220 84 202 78z" fill={D} stroke={D} strokeWidth="3" strokeLinejoin="round" />
        <rect x="186" y="130" width="18" height="12" fill={L} stroke={D} strokeWidth="1.6" />
        <circle cx="222" cy="152" r="6" fill={M} stroke={D} strokeWidth="1.6" />
        <Torso x={92} y={124} w={52} h={66} fill={M}>
          <Line d="M-14 4v60M0 2v62M14 4v60" w={2} c={W} />
        </Torso>
        <circle cx="92" cy="106" r="20" fill={B} stroke={D} strokeWidth="2.6" />
        <Line d="M80 90l-4 -9M92 86v-10M104 90l5 -9" w={3.4} c={B} />
        <Limb d="M114 140L144 126" w={8} c={M} />
        <circle cx="150" cy="123" r="6" fill={W} stroke={D} strokeWidth="2.2" />
        <Line d="M78 190v6M106 190v6" w={11} c={W} />
      </>
    ),
  },
  bear: {
    bubble: [8, 10, 100, 66],
    tail: [88, 76, 113, 96],
    art: (
      <>
        <rect width="300" height="200" fill={D} />
        <path d="M150 -20L-30 200H330z" fill={M} stroke={D} strokeWidth="3" />
        <path d="M150 -6L66 200H234z" fill={D} />
        <Tree x={104} y={150} s={0.6} />
        <Tree x={206} y={150} s={0.5} />
        <path d="M96 200Q92 128 150 122 208 128 204 200z" fill={B} stroke={W} strokeWidth="1.4" />
        <circle cx="122" cy="52" r="13" fill={B} stroke={W} strokeWidth="1.4" />
        <circle cx="178" cy="52" r="13" fill={B} stroke={W} strokeWidth="1.4" />
        <circle cx="150" cy="82" r="42" fill={B} stroke={W} strokeWidth="1.4" />
        <ellipse cx="150" cy="96" rx="21" ry="16" fill={L} />
        <ellipse cx="150" cy="88" rx="8" ry="5" fill={D} />
        <ellipse cx="150" cy="103" rx="8" ry="5" fill={D} />
        <circle cx="134" cy="72" r="4" fill={W} />
        <circle cx="166" cy="72" r="4" fill={W} />
        <circle cx="135" cy="72" r="2" fill={D} />
        <circle cx="167" cy="72" r="2" fill={D} />
        <Line d="M136 112q14 8 28 0" w={2} />
        {[48, 252].map((x, i) => (
          <g key={x}>
            <path d={`M${x - 34} 200Q${x - 32} 168 ${x} 164T${x + 34} 200z`} fill={L} stroke={D} strokeWidth="2.6" />
            <Head x={x} y={156} r={18} hat={i ? "hair" : "cap"} mood="wow" look={i ? -1 : 1} />
          </g>
        ))}
      </>
    ),
  },
  boss: {
    bubble: [148, 8, 144, 56],
    tail: [170, 64, 139, 86],
    art: (
      <>
        <rect width="300" height="200" fill={M} />
        <rect x="14" y="16" width="70" height="46" fill={W} stroke={D} strokeWidth="2.6" />
        <Line d="M22 26l16 8 12 -4 24 24" w={3} c={B} />
        <Line d="M74 54l2 -9M74 54l-9 -1" w={3} c={B} />
        <Torso x={114} y={96} w={58} h={70} fill={D}>
          <path d="M-9 0L0 30 9 0z" fill={W} />
          <path d="M-4 6h8l3 22-7 8-7 -8z" fill={B} />
        </Torso>
        <Head x={114} y={76} r={21} hat="bucket" />
        <path d="M0 152H300V178H0z" fill={B} stroke={D} strokeWidth="3" />
        <path d="M0 178H300V200H0z" fill={D} />
        <rect x="150" y="136" width="30" height="16" fill={W} stroke={D} strokeWidth="2" />
        <path d="M66 140h16v12H66z" fill={W} stroke={D} strokeWidth="2.2" />
        <Torso x={212} y={116} w={42} h={36} fill={L} />
        <Head x={212} y={100} r={16} hat="hair" mood="flat" look={-1} />
        <Torso x={266} y={116} w={42} h={36} fill={B} />
        <Head x={266} y={100} r={16} hat="bald" mood="smile" look={-1} />
        <Torso x={28} y={120} w={42} h={32} fill={B} />
        <Head x={28} y={104} r={16} hat="hair" mood="wow" look={1} />
      </>
    ),
  },
  cat: {
    bubble: [12, 10, 142, 58],
    tail: [136, 68, 171, 98],
    art: (
      <>
        <rect width="300" height="200" fill={L} />
        <path d="M0 156H300V200H0z" fill={B} />
        <rect x="222" y="16" width="58" height="58" fill={D} stroke={W} strokeWidth="5" />
        <Line d="M251 16v58M222 45h58" c={W} w={3} />
        <g transform="translate(150 164) rotate(-84)">
          <path d="M0 -140L26 -100H12L38 -56H16L48 -4H-48L-16 -56H-38L-12 -100H-26z" fill={B} stroke={D} strokeWidth="3" strokeLinejoin="round" />
          <Line d="M-26 -84Q0 -72 22 -92M-38 -40Q4 -22 32 -52" w={3} c={W} />
          {[[-10, -76], [12, -62], [-20, -24], [16, -20], [2, -44]].map(([x, y]) => (
            <circle key={`${x}`} cx={x} cy={y} r="6" fill={W} stroke={D} strokeWidth="2" />
          ))}
        </g>
        <circle cx="40" cy="186" r="7" fill={W} stroke={D} strokeWidth="2" />
        <Line d="M96 188l8 -6M108 192l3 -9M88 194l10 2" w={3} c={W} />
        <path d="M176 188Q168 136 202 130 240 136 232 188z" fill={D} />
        <Line d="M232 182q34 0 26 -34" w={9} />
        <path d="M172 88L176 64 192 76H214L230 64 234 88Q236 120 203 121T172 88z" fill={D} />
        <ellipse cx="190" cy="94" rx="8" ry="9" fill={W} />
        <ellipse cx="217" cy="94" rx="8" ry="9" fill={W} />
        <ellipse cx="188" cy="95" rx="2.6" ry="7" fill={D} />
        <ellipse cx="215" cy="95" rx="2.6" ry="7" fill={D} />
        <Line d="M196 108q7 6 14 0" w={2.4} c={W} />
        <Line d="M176 104l-20 -4M176 108l-20 4M230 104l18 -4M230 108l18 4" w={1.6} />
        <circle cx="232" cy="66" r="9" fill={M} stroke={W} strokeWidth="2" />
        <Line d="M194 188v-26M214 188v-26" w={2} c={B} />
      </>
    ),
  },
  gym: {
    bubble: [166, 100, 126, 52],
    tail: [204, 100, 186, 70],
    art: (
      <>
        <rect width="300" height="200" fill={M} />
        <path d="M0 168H300V200H0z" fill={B} />
        <Line d="M228 168V160M284 168V160M228 160h56" w={4} />
        <Line d="M8 48H212" w={7} c={W} />
        {[22, 40, 180, 198].map((x, i) => (
          <rect key={x} x={x - 9} y={i === 0 || i === 3 ? 22 : 12} width="18" height={i === 0 || i === 3 ? 52 : 72} rx="5" fill={D} stroke={L} strokeWidth="2" />
        ))}
        <g fill={W}>
          <circle cx="176" cy="36" r="4" />
          <circle cx="186" cy="36" r="4" />
        </g>
        <g fill={D}>
          <circle cx="175" cy="36" r="1.8" />
          <circle cx="185" cy="36" r="1.8" />
        </g>
        <Line d="M173 28l6 3M189 28l-6 3" w={2} c={W} />
        <ellipse cx="180" cy="54" rx="5" ry="6" fill={W} />
        <Limb d="M92 106L70 84 74 52M128 106L150 84 146 52" w={9} c={W} />
        <Torso x={110} y={98} w={42} h={48} fill={W}>
          <Line d="M-10 0q10 14 20 0" w={2} />
        </Torso>
        <path d="M86 144H134L140 168H116L110 156 104 168H80z" fill={D} />
        <Limb d="M90 166v22M130 166v22" w={7} c={W} />
        <Line d="M82 192h14M124 192h14" w={8} />
        <Head x={110} y={82} hat="bald" mood="wow" beard skin={L} />
        <Line d="M88 60l-6 -5M134 62l7 -5" w={2.4} c={W} />
      </>
    ),
  },
  diver: {
    bubble: [150, 8, 140, 50],
    tail: [186, 58, 194, 130],
    art: (
      <>
        <rect width="300" height="200" fill={B} />
        <path d="M0 172Q80 154 160 170T300 162V200H0z" fill={M} />
        {[[24, 60, 5], [36, 34, 8], [282, 90, 5], [140, 88, 4]].map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} fill="none" stroke={L} strokeWidth="2" />
        ))}
        <Line d="M272 176Q258 150 274 130T268 96M20 184Q34 160 20 140T26 110" w={7} c={D} />
        <Torso x={80} y={110} w={64} h={76} fill={L}>
          <Line d="M-20 34H20M0 10v24" w={3} />
        </Torso>
        <circle cx="80" cy="84" r="36" fill={M} stroke={D} strokeWidth="3.4" />
        <circle cx="86" cy="84" r="23" fill={W} stroke={D} strokeWidth="4" />
        <Head x={87} y={86} r={15} hat="bald" mood="wow" look={1} />
        <Line d="M74 48Q70 20 90 -4" w={6} c={D} />
        <Limb d="M112 132L142 122" w={11} c={L} />
        <g transform="translate(0 28)">
        <path d="M190 106Q200 82 226 84 250 88 256 106 250 126 226 128 200 128 190 106z" fill={W} stroke={D} strokeWidth="2.8" />
        <path d="M254 106L284 84Q276 106 284 130z" fill={W} stroke={D} strokeWidth="2.8" strokeLinejoin="round" />
        <path d="M208 84L206 62 216 72 224 58 230 72 242 64 238 86z" fill={L} stroke={D} strokeWidth="2.4" strokeLinejoin="round" />
        <circle cx="210" cy="100" r="5" fill={D} />
        <Line d="M202 91l12 1" w={2.4} />
        <ellipse cx="203" cy="113" rx="6" ry="5" fill={D} />
        <Line d="M232 96q8 10 0 20M242 98q7 8 0 16" w={2} c={M} />
        </g>
      </>
    ),
  },
  judge: {
    bubble: [142, 8, 148, 52],
    tail: [270, 60, 256, 88],
    art: (
      <>
        <rect width="300" height="200" fill={M} />
        <Line d="M0 34H140M0 60H140" w={2} c={B} />
        <circle cx="70" cy="34" r="17" fill={L} stroke={D} strokeWidth="2.6" />
        <Line d="M70 23v22M60 30h20M56 38q4 5 8 0M76 38q4 5 8 0" w={2} />
        <Torso x={70} y={100} w={70} h={50} fill={D}>
          <path d="M-8 0L0 20 8 0z" fill={W} />
        </Torso>
        <Head x={70} y={82} r={19} hat="bald" mood="flat" look={1} />
        <path d="M50 74Q46 56 70 58T90 74Q98 80 92 96 86 88 88 76 70 66 52 76 54 88 48 96 42 80 50 74z" fill={W} stroke={D} strokeWidth="2.4" />
        <path d="M6 134H136V200H6z" fill={B} stroke={D} strokeWidth="3" />
        <Line d="M22 150H120V200M22 150V200" w={2} />
        <Limb d="M100 118L124 104" w={8} c={D} />
        <g transform="rotate(28 130 100)">
          <rect x="118" y="88" width="26" height="15" rx="3" fill={L} stroke={D} strokeWidth="2.4" />
          <Line d="M131 103v22" w={5} c={B} />
        </g>
        <Goose x={212} y={150} s={1.05} />
        <path d="M168 146H278V200H168z" fill={B} stroke={D} strokeWidth="3" />
        <Line d="M186 146v54M206 146v54M226 146v54M246 146v54M264 146v54" w={3} />
        <Line d="M160 146H286" w={8} c={L} />
      </>
    ),
  },
  moon: {
    bubble: [148, 10, 142, 48],
    tail: [264, 58, 244, 90],
    art: (
      <>
        <rect width="300" height="200" fill={D} />
        {[...Array(16)].map((_, i) => (
          <circle key={i} cx={(i * 73) % 300} cy={(i * 41) % 120} r={i % 3 ? 1.2 : 2} fill={W} />
        ))}
        <circle cx="46" cy="40" r="26" fill={M} />
        <path d="M28 30q14 -10 22 2t18 -2q4 14-10 18t-26 4zM40 60q10 -6 16 2-8 6-16 -2z" fill={L} />
        <path d="M0 146Q150 116 300 146V200H0z" fill={L} />
        {[[40, 176, 18], [150, 186, 24], [262, 170, 14]].map(([x, y, r]) => (
          <ellipse key={x} cx={x} cy={y} rx={r} ry={r * 0.34} fill={M} />
        ))}
        <rect x="58" y="96" width="60" height="48" rx="8" fill={M} stroke={D} strokeWidth="2.6" />
        <Torso x={88} y={104} w={48} h={48} fill={W} />
        <Limb d="M76 150v26M100 150v26" w={13} c={W} />
        <Limb d="M108 118L130 106" w={10} c={W} />
        <circle cx="88" cy="82" r="28" fill={W} stroke={D} strokeWidth="3" />
        <ellipse cx="93" cy="82" rx="19" ry="17" fill={B} stroke={D} strokeWidth="2.6" />
        <Line d="M82 74q6 -6 12 -4" w={3} c={W} />
        <Limb d="M212 160v16M232 160v16" w={8} c={W} />
        <Line d="M204 182h14M226 182h14" w={7} c={B} />
        <path d="M202 140H242L246 164H224L222 156 220 164H198z" fill={B} stroke={D} strokeWidth="2.4" />
        <Torso x={222} y={112} w={42} h={32} fill={W}>
          <path d="M-10 0q10 14 20 0" fill={L} stroke={D} strokeWidth="2" />
        </Torso>
        <Head x={222} y={94} hat="cap" mood="open" look={-1} />
        <Limb d="M202 124L184 116" w={6} c={W} />
        <path d="M168 104h16v15h-16zM168 108q-8 0-6 7h6" fill={W} stroke={D} strokeWidth="2.4" />
        <Line d="M172 98q4 -5 0 -9M179 98q4 -5 0 -9" w={2} c={L} />
      </>
    ),
  },
};

export const hasScene = (id: string | null | undefined): id is string => !!id && id in SHOTS;

/** Кегль у частках ширини кадру: за довжиною й найдовшим словом */
const bubbleSize = (s: string, w: number, h: number) => {
  const caps = s === s.toLocaleUpperCase("uk") ? 1.14 : 1;
  const word = Math.max(...s.split(/[\s-]+/).map((x) => x.length));
  return Math.min(19, (w - 12) / (word * 0.63 * caps), Math.sqrt(((w - 11) * (h - 8)) / (s.length * 0.8 * caps)));
};

export const Scene = memo(function Scene({ id, text, className = "" }: { id: string; text?: string | null; className?: string }) {
  const shot = SHOTS[id];
  if (!shot) return null;
  const [x, y, w, h] = shot.bubble;
  const [tx, ty, mx, my] = shot.tail;
  // Основа хвостика лягає вздовж свого краю, трохи всередину — щоб не було шва
  const flat = ty <= y || ty >= y + h;
  const [ax, ay, bx, by] = flat ? [tx - 9, ty, tx + 9, ty] : [tx, ty - 9, tx, ty + 9];
  const [ix, iy] = flat ? [0, ty <= y ? 4 : -4] : [tx <= x ? 4 : -4, 0];
  const says = text?.trim() ?? "";
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className={`tz-film ${className}`} data-testid="duel-scene" data-scene={id}>
      <div className="tz-frame">
        <svg viewBox="0 0 300 200" className="absolute inset-0 h-full w-full" aria-hidden>
          {shot.art}
          <g fill="#fffaf0" stroke={D} strokeWidth="2.8" strokeLinejoin="round">
            <rect x={x} y={y} width={w} height={h} rx="16" />
            <path d={`M${ax} ${ay}L${mx} ${my}L${bx} ${by}`} />
          </g>
          <path d={`M${ax + ix} ${ay + iy}L${ax} ${ay}L${bx} ${by}L${bx + ix} ${by + iy}z`} fill="#fffaf0" stroke="#fffaf0" strokeWidth="1.4" />
        </svg>
        <div className="tz-bubble" style={{ left: pct(x, 300), top: pct(y, 200), width: pct(w, 300), height: pct(h, 200), fontSize: `${(bubbleSize(says || "???", w, h) / 300) * 100}cqw` } as CSSProperties}>
          <span data-empty={!says}>{says || "…"}</span>
        </div>
        <i className="tz-grain" />
      </div>
    </div>
  );
});
