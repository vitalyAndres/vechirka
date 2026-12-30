import type { ReactNode } from "react";
import { CURSE_FX, type CurseFx } from "@vechirka/shared";

const INK = "#1d1a26";
const st = { stroke: INK, strokeWidth: 5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

/** Та сама галявина опівночі: повня, вежа, свічки в повітрі й сова замість ворони */
export function Midnight({ caw }: { caw?: boolean }) {
  return (
    <svg viewBox="0 0 1180 520" preserveAspectRatio="xMidYMax slice" className="cu-dawn" aria-hidden>
      <rect width="1180" height="520" fill="#2f2359" />
      <path d="M0 210q300-60 590-20t590-30v360H0z" fill="#46357c" />
      <circle cx="590" cy="150" r="112" fill="#e6f3b8" />
      <g fill="#cfe09a">
        <circle cx="552" cy="118" r="17" />
        <circle cx="632" cy="176" r="24" />
        <circle cx="566" cy="202" r="10" />
      </g>
      <g fill="#fff3c4">
        {[
          [120, 60],
          [236, 118],
          [330, 44],
          [420, 90],
          [772, 58],
          [856, 124],
          [958, 48],
          [1070, 96],
          [300, 178],
          [900, 196],
        ].map(([x, y], i) => (
          <path key={i} d={`M${x} ${y - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`} />
        ))}
      </g>
      {/* Вежі на пагорбі */}
      <path d="M0 356q180-60 380-26t800-12v202H0z" fill="#291f4d" />
      <g fill="#1f173d">
        <path d="M212 340V214l-10-6 38-62 38 62-10 6v36h44v-50l-9-5 33-52 33 52-9 5v140z" />
        <path d="M868 344V236l-9-5 32-54 32 54-9 5v46h50v-72l-10-6 38-60 38 60-10 6v134z" />
      </g>
      <g fill="#ffc94a">
        <path d="M232 236h15v24h-15zM328 232h15v22h-15zM884 262h14v22h-14zM985 230h15v24h-15zM328 282h15v22h-15z" />
      </g>
      <path d="M0 392q220-40 470-12t710-16v156H0z" fill="#33506a" opacity=".55" />
      <path d="M0 420q300-26 620-8t560-10v118H0z" fill="#1d3a3c" />
      <g className="cu-candles">
        {[
          [60, 190],
          [398, 214],
          [474, 268],
          [706, 262],
          [790, 210],
          [1120, 184],
        ].map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y - 10} r="24" fill="#ffd76a" opacity=".22" />
            <path d={`M${x - 6} ${y}h12v36h-12z`} fill="#f4ead2" />
            <path d={`M${x} ${y - 20}q9 12 0 18-9-6 0-18z`} fill="#ffb52e" />
          </g>
        ))}
      </g>
      <g transform="translate(-66 -196)">
      <g className={caw ? "cu-caw" : ""} stroke={INK} strokeWidth="4" strokeLinejoin="round">
        <path d="M1060 330q-6-62 34-62t34 62q-34 22-68 0z" fill="#8c6a4c" />
        <path d="M1064 276l4-18 16 11M1124 276l-4-18-16 11" fill="#8c6a4c" />
        <circle cx="1082" cy="290" r="12" fill="#ffe27a" />
        <circle cx="1106" cy="290" r="12" fill="#ffe27a" />
        <circle cx="1083" cy="291" r="4" fill={INK} stroke="none" />
        <circle cx="1105" cy="291" r="4" fill={INK} stroke="none" />
        <path d="M1090 302h8l-4 9z" fill="#ff9a3c" />
      </g>
      <path d="M1040 334q80 10 230-10M1160 334l24 22" fill="none" stroke="#17122f" strokeWidth="13" strokeLinecap="round" />
      </g>
    </svg>
  );
}

const ROBE = ["#26705c", "#8a2f56"];

/** Мантія й паличка. bare — мантію здуло разом зі штанами */
export function Robe({ right, bare, cast }: { right: boolean; bare?: boolean; cast?: boolean }) {
  const c = ROBE[right ? 1 : 0];
  return (
    <svg viewBox="0 0 220 300" className="cu-body" aria-hidden>
      <g transform={right ? "translate(220 0) scale(-1 1)" : undefined} {...st}>
        {bare ? (
          <>
            <path d="M86 236l-4 52M130 236l4 52" stroke={INK} strokeWidth="24" />
            <path d="M86 236l-4 52M130 236l4 52" stroke="#e9b48c" strokeWidth="15" />
            <path d="M60 290h34M124 290h34" stroke={INK} strokeWidth="15" />
            <path d="M68 196h80l8 58h-36l-12-24-12 24H60z" fill="#fff6e6" />
            {[
              [82, 216],
              [108, 212],
              [134, 218],
              [78, 240],
              [138, 240],
            ].map(([x, y]) => (
              <path key={`${x}${y}`} d={`M${x} ${y + 7}q-9-7-5-11t5 1q1-5 5-1t-5 11z`} fill="#e0483a" strokeWidth={1.5} />
            ))}
            <path d="M70 200q-6-66 18-74h40q24 8 18 74z" fill="#f7efe0" />
            <path d="M24 292q10-26 34-16t-8 20z" fill={c} strokeWidth={4} />
          </>
        ) : (
          <>
            <path d="M46 292q18-60 20-116 6-46 42-46t42 46q2 56 20 116-62 14-124 0z" fill={c} />
            <path d="M108 132v164" stroke="#ffd34d" strokeWidth="5" />
            <path d="M66 214q42 14 84 0" fill="none" stroke="#ffd34d" strokeWidth="8" />
            <path d="M66 262l3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1zM144 240l3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="#ffd34d" strokeWidth={2} />
          </>
        )}
        <path d="M74 150q-22 34-6 62" fill="none" stroke={INK} strokeWidth="24" />
        <path d="M74 150q-22 34-6 62" fill="none" stroke={bare ? "#e9b48c" : c} strokeWidth="15" />
        <g className="cu-arm" data-cast={cast}>
          <path d="M140 150q18 6 22-26" fill="none" stroke={INK} strokeWidth="24" />
          <path d="M140 150q18 6 22-26" fill="none" stroke={bare ? "#e9b48c" : c} strokeWidth="15" />
          {!bare && (
            <>
              <path d="M158 128l46-56" stroke={INK} strokeWidth="13" />
              <path d="M158 128l46-56" stroke="#a8703c" strokeWidth="5" />
              <path d="M206 56l4 11 11 4-11 4-4 11-4-11-11-4 11-4z" fill="#fff3a8" strokeWidth={3} className="cu-spark" />
            </>
          )}
        </g>
      </g>
    </svg>
  );
}

export function WizardHat({ right, plain }: { right: boolean; plain?: boolean }) {
  return (
    <svg viewBox="0 0 120 104" className={plain ? "" : "cu-hat"} aria-hidden>
      <g {...st}>
        <path d="M28 86Q44 40 50 14 62-2 92 20q-18 2-20 10 10 30 20 56z" fill={ROBE[right ? 1 : 0]} />
        <path d="M31 74q30 10 58 0l4 13q-34 10-66 0z" fill="#ffd34d" strokeWidth={4} />
        <path d="M58 40l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" fill="#ffd34d" strokeWidth={2.5} />
        <path d="M6 86q54 18 108 0 2 10-10 12-44 8-88 0-12-2-10-12z" fill={ROBE[right ? 1 : 0]} />
      </g>
    </svg>
  );
}

const Slug = ({ x, y, d }: { x: number; y: number; d: number }) => (
  <g className="cu-fall" style={{ animationDelay: `${d}s` }}>
    <path d={`M${x} ${y}q-2-16 12-16 12 0 14 10l22 4q8 2 6 8H${x}z`} fill="#b7a53a" />
    <path d={`M${x + 6} ${y - 14}l-6-10M${x + 14} ${y - 15}l2-11`} strokeWidth={3.5} />
  </g>
);

const Flame = ({ x, y, k = 1, d = 0 }: { x: number; y: number; k?: number; d?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <g className="cu-flame" style={{ animationDelay: `${d}s` }}>
      <path d="M0 0q-30-4-26-34 4-18 16-28 0 16 8 18 2-26 20-38-4 20 8 34 12 18 2 34-8 14-28 14z" fill="#ff7a2e" />
      <path d="M1-3q-16-2-12-18 4-8 10-14 0 8 6 12 8 8 4 14-2 6-8 6z" fill="#ffe45c" stroke="none" />
    </g>
  </g>
);

const Feather = ({ x, y, r, d }: { x: number; y: number; r: number; d: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <g className="cu-feather" style={{ animationDelay: `${d}s` }}>
      <path d="M0 0q34-26 66-10-26 24-66 10z" fill="#ff8fc0" strokeWidth={4} />
      <path d="M-14 6L52-4" fill="none" strokeWidth={3.5} />
    </g>
  </g>
);

/** Що чари зробили з дуелянтом. Поле 220×345, ноги внизу; малюється поверх постаті */
const HEX: Record<CurseFx, ReactNode> = {
  toad: null,
  ice: (
    <g>
      <path d="M30 336L18 210 40 70 96 24l70 14 34 80 6 130-20 88z" fill="#9fe6ff" fillOpacity=".5" stroke="#e9fbff" />
      <path d="M40 70l62 26 64-58M102 96l-8 140-64 100M102 96l104 152M94 236l92 100" fill="none" stroke="#e9fbff" strokeWidth={4} opacity=".85" />
      <path d="M52 120l22 40M160 90l14 34M60 280l16 26" stroke="#fff" strokeWidth={8} />
    </g>
  ),
  float: (
    <g fill="#ffd1f3" strokeWidth={3} className="cu-twinkle">
      <path d="M22 60l5 13 13 5-13 5-5 13-5-13-13-5 13-5zM196 120l5 13 13 5-13 5-5 13-5-13-13-5 13-5zM28 230l4 10 10 4-10 4-4 10-4-10-10-4 10-4zM188 270l4 10 10 4-10 4-4 10-4-10-10-4 10-4z" />
    </g>
  ),
  fire: (
    <g>
      <Flame x={108} y={62} k={1.15} />
      <Flame x={56} y={210} k={0.8} d={0.12} />
      <Flame x={160} y={214} k={0.85} d={0.22} />
      <Flame x={108} y={330} k={1.05} d={0.05} />
    </g>
  ),
  slug: (
    <g>
      <path d="M94 158q16 12 32 0v26q-6 12-14 2-10 16-18-2z" fill="#d6e06a" />
      <Slug x={92} y={226} d={0} />
      <Slug x={70} y={270} d={0.4} />
      <Slug x={118} y={298} d={0.8} />
      <Slug x={34} y={340} d={9} />
      <Slug x={150} y={340} d={9} />
    </g>
  ),
  pants: null,
  tickle: (
    <g>
      <Feather x={-6} y={210} r={-10} d={0} />
      <Feather x={214} y={250} r={196} d={0.15} />
      <Feather x={0} y={300} r={-24} d={0.3} />
    </g>
  ),
  doom: null,
  goose: (
    <g className="cu-goose">
      <path d="M-34 300q-6-44 40-44 26 0 40 12 10-40-2-66-18-2-18-22 2-20 24-18 22 2 24 28 8 46-10 86-10 34-50 34-34 0-48-10z" fill="#eef5ff" stroke="#8fb4ff" />
      <path d="M58 172l34 8-30 14z" fill="#ff9a3c" stroke="#8fb4ff" />
      <circle cx="48" cy="180" r="4.5" fill={INK} stroke="none" />
      <path d="M-22 276q22-14 44 4-18 18-42 8" fill="#cfe0ff" stroke="#8fb4ff" />
      <path d="M2 310v24h14M28 308v26h14" fill="none" stroke="#ff9a3c" strokeWidth={7} />
    </g>
  ),
};

/** Тулуб замість людського: жаба й привид */
export function Beast({ fx }: { fx: "toad" | "doom" }) {
  return (
    <svg viewBox="0 0 220 345" className="cu-beast" aria-hidden>
      <g {...st}>
        {fx === "toad" ? (
          <>
            <path d="M22 330q-22-60 26-84h124q48 24 26 84l-40 6h-96z" fill="#6fb84a" />
            <path d="M66 334q-10-62 44-70 54 8 44 70z" fill="#d7ec9a" />
            <path d="M12 334q-6-14 14-14h36q10 6 6 16zM208 334q6-14-14-14h-36q-10 6-6 16z" fill="#8fd35f" />
            <path d="M40 264l8 12M176 258l-6 14M34 296h12M186 294h-12" strokeWidth={7} stroke="#3f7a2c" />
          </>
        ) : (
          <>
            <path d="M34 332q8-46 10-150 10-84 66-84t66 84q2 104 10 150-18-20-32 0-14-22-28 0-16-22-32 0-14-22-28 0-14-20-32 0z" fill="#eafff0" fillOpacity=".88" />
            <path d="M44 220q-34 10-30 44M176 220q34 10 30 44" fill="none" stroke={INK} strokeWidth="22" />
            <path d="M44 220q-34 10-30 44M176 220q34 10 30 44" fill="none" stroke="#eafff0" strokeWidth="13" />
          </>
        )}
      </g>
    </svg>
  );
}

export function Hex({ fx }: { fx: CurseFx }) {
  if (!HEX[fx]) return null;
  return (
    <svg viewBox="0 0 220 345" className="cu-fx" aria-hidden>
      <g {...st}>{HEX[fx]}</g>
    </svg>
  );
}

/** Значок заклинання 40×40: на кнопках і в голові променя */
const ICON: Record<CurseFx, ReactNode> = {
  toad: (
    <>
      <path d="M6 30q-4-14 6-18-1-8 5-8t6 6q6-1 6 0 0-6 6-6t5 8q8 6 2 18-18 8-36 0z" transform="translate(-2 1) scale(.95)" fill="#6fb84a" />
      <path d="M12 24q8 5 16 0" fill="none" />
    </>
  ),
  ice: <path d="M20 4v32M6 12l28 16M34 12L6 28M20 10l-5-4M20 10l5-4M20 30l-5 4M20 30l5 4" fill="none" stroke="#2f8fc0" strokeWidth={4} />,
  float: <path d="M20 4l12 13h-7v10H15V17H8zM12 34h16" fill="#ffb3e6" />,
  fire: <path d="M20 37q-15-1-13-16 2-8 8-13 0 7 4 8 1-9 9-14-1 8 4 14 5 8 1 14-4 7-13 7z" fill="#ff7a2e" />,
  slug: <path d="M4 32q-1-15 10-15 9 0 11 8l9 3q4 1 3 4zM9 18l-4-9M16 17l2-9" fill="#d6c34a" />,
  pants: <path d="M6 8h28l3 24H25l-5-11-5 11H3z" fill="#ff9d9d" />,
  tickle: <path d="M4 34L20 20M14 26Q12 6 36 4q0 24-22 22z" fill="#ff8fc0" />,
  doom: (
    <>
      <path d="M20 4q15 0 15 14 0 8-7 11v6H12v-6q-7-3-7-11Q5 4 20 4z" fill="#eafff0" />
      <circle cx="14" cy="19" r="3.5" fill={INK} />
      <circle cx="26" cy="19" r="3.5" fill={INK} />
    </>
  ),
  goose: (
    <>
      <path d="M4 26q8 4 12-2 3-10 0-14 2-7 9-6 7 2 6 12-1 8 3 14-6 8-18 7Q6 36 4 26z" fill="#eef5ff" />
      <path d="M30 9l8 3-7 4z" fill="#ff9a3c" />
    </>
  ),
};
export const FxIcon = ({ fx, className = "" }: { fx: CurseFx; className?: string }) => (
  <svg viewBox="0 0 40 40" className={`cu-icon ${className}`} aria-hidden>
    <g stroke={INK} strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round">
      {ICON[fx]}
    </g>
  </svg>
);

/** Промінь через усю сцену: спалахує, поки ведучий вимовляє заклинання */
export function Bolt({ fx, from }: { fx: CurseFx; from: "left" | "right" }) {
  const c = CURSE_FX[fx].color;
  return (
    <div className="cu-bolt" data-from={from} data-testid="curse-bolt" aria-hidden>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none">
        <path d="M0 2L14 12 22 4 38 22 47 11 62 30 70 18 86 36 100 34" stroke={INK} style={{ strokeWidth: "1.5em" }} />
        <path d="M0 2L14 12 22 4 38 22 47 11 62 30 70 18 86 36 100 34" stroke={c} style={{ strokeWidth: ".95em" }} />
        <path d="M0 2L14 12 22 4 38 22 47 11 62 30 70 18 86 36 100 34" stroke="#fff" style={{ strokeWidth: ".3em" }} />
      </svg>
      <span>
        <FxIcon fx={fx} />
      </span>
      <i style={{ background: c }} />
    </div>
  );
}
