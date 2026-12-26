import type { CSSProperties, ReactNode } from "react";
import { JAR_TASTES, JARS, jarName, type JarTaste } from "@vechirka/shared";

/** Банки, ягоди й бабуся «Закруток»: усе намальовано кодом. Банка — сцена 100×130 */

const INK = "#2a1a16";
const PAPER = "#fbf1da";

/** Ягода смаку в квадраті 24×24: смак видно й без кольору */
export function Fruit({ taste, className, style }: { taste: JarTaste; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} aria-hidden>
      <FruitShape taste={taste} />
    </svg>
  );
}
function FruitShape({ taste }: { taste: JarTaste }) {
  const { color, dark, light } = JAR_TASTES[taste];
  switch (taste) {
    case 0:
      return (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path d="M7.5 15Q8 7 15 3.500Q15.500 9 17 13.500" fill="none" stroke="#4f6b22" strokeWidth="1.7" />
          <path d="M15 3.500q5-2 7 1.800q-4.200 2.200-7-1.800z" fill="#6f9e32" stroke="#40641a" strokeWidth=".9" />
          <circle cx="7" cy="17.200" r="4.900" fill={color} stroke={dark} strokeWidth="1.200" />
          <circle cx="17" cy="16.800" r="4.900" fill={color} stroke={dark} strokeWidth="1.200" />
          <path d="M4.700 16q.6-1.900 2.200-2.200M14.700 15.600q.6-1.900 2.200-2.200" fill="none" stroke={light} strokeWidth="1.300" />
        </g>
      );
    case 1:
      return (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path d="M12 6.200Q13 2 18.500 2.200Q18 6.800 12 6.200z" fill="#6f9e32" stroke="#40641a" strokeWidth=".9" />
          <path d="M12 6.500Q21 4.500 21 13.200Q21 22 12 22Q3 22 3 13.200Q3 4.500 12 6.500z" fill={color} stroke={dark} strokeWidth="1.200" />
          <path d="M12 6.800Q7.600 13 11.600 21.500" fill="none" stroke={dark} strokeWidth="1.300" />
          <path d="M15.500 9.500q2.600 1 2.400 4" fill="none" stroke={light} strokeWidth="1.600" />
        </g>
      );
    case 2:
      return (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path d="M12 4.500V1.500" stroke="#4f6b22" strokeWidth="1.700" />
          <ellipse cx="12" cy="12.500" rx="7.600" ry="8.400" fill={color} stroke={dark} strokeWidth="1.200" />
          <path d="M12 4.300Q6 12 12 20.700M12 4.300Q18 12 12 20.700M12 4.300V20.700" fill="none" stroke={light} strokeWidth="1.100" />
          <path d="M10.200 20.600l-1 2.400M12 21v2.600M13.800 20.600l1 2.400" stroke="#6b4a24" strokeWidth="1.300" />
        </g>
      );
    default:
      return (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path d="M3 8q1-5 7-5q-1 5-7 5z" fill="#6f9e32" stroke="#40641a" strokeWidth=".9" />
          <circle cx="12.500" cy="13.500" r="8.300" fill={color} stroke={dark} strokeWidth="1.200" />
          <path d="M12.500 6.600l1.500 2.300 2.800-.4-.9 2.600 1.900 2-2.700.8-.4 2.700-2.200-1.600-2.200 1.600-.4-2.700-2.700-.8 1.900-2-.9-2.600 2.800.4z" fill={dark} />
          <path d="M6.500 15.800q1 3.200 3.800 4" fill="none" stroke={light} strokeWidth="1.500" />
        </g>
      );
  }
}

const GLASS = "M17 33Q9 38 9 50V112Q9 125 22 125H78Q91 125 91 112V50Q91 38 83 33Z";

/** Шматочки ягід у варенні: сталі місця, щоб банки не «дихали» */
const BITS: [number, number][] = [[17, 56], [84, 62], [15, 82], [85, 90], [17, 108], [82, 113], [34, 117], [58, 119]];

function Body({ children, fill }: { children?: ReactNode; fill: ReactNode }) {
  return (
    <>
      <path d={GLASS} fill="#e8efe6" />
      {fill}
      {children}
      <path d={GLASS} fill="none" stroke={INK} strokeWidth="3.400" />
      <path d="M15.500 54V104" stroke="#fff" strokeOpacity=".62" strokeWidth="3.600" strokeLinecap="round" />
    </>
  );
}

/** Клаптик тканини на кришці, підв'язаний мотузкою */
function Cloth({ color, dark, light }: { color: string; dark: string; light: string }) {
  return (
    <g strokeLinejoin="round">
      <path d="M14 27Q9 34 6 40Q13 38 17 41Q23 37 29 41Q36 37 43 41Q50 37 57 41Q64 37 71 41Q77 37 83 41Q87 38 94 40Q91 34 86 27Z" fill={light} stroke={INK} strokeWidth="2.600" />
      <path d="M15 28Q14 9 50 8Q86 9 85 28Q50 34 15 28Z" fill={color} stroke={INK} strokeWidth="3" />
      <g fill={PAPER} opacity=".9">
        {[[27, 18], [39, 13.500], [51, 17], [63, 13], [74, 18], [33, 25], [45, 24.500], [57, 25], [68, 25]].map(([x, y]) => (
          <circle key={`${x}`} cx={x} cy={y} r="2" />
        ))}
      </g>
      <path d="M14.500 28.500Q50 35 85.500 28.500" fill="none" stroke={dark} strokeWidth="4.600" />
      <path d="M14.500 28.500Q50 35 85.500 28.500" fill="none" stroke="#d9b27a" strokeWidth="2.800" />
    </g>
  );
}

const WILD_CLOTH = { color: "#7a4a8c", dark: "#43264f", light: "#b58cc4" };

/** Що на етикетці; центр (50, 78) */
function Label({ n }: { n: (typeof JARS)[number]["n"] }) {
  const text = (s: string, size: number, y = 79) => (
    <text x="50" y={y} fontSize={size} textAnchor="middle" dominantBaseline="central" fill={INK} fontFamily="'Yeseva One', Georgia, serif" style={{ fontVariantNumeric: "lining-nums" }}>
      {s}
    </text>
  );
  if (typeof n === "number")
    return (
      <>
        {text(String(n), 50, 77)}
        {(n === 6 || n === 9) && <path d="M40 98.500H60" stroke={INK} strokeWidth="3.200" strokeLinecap="round" />}
      </>
    );
  const pen = { fill: "none", stroke: INK, strokeWidth: 4.600, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  switch (n) {
    case "skip":
      // Закручувальна кришка з рубчиком, перекреслена
      return (
        <g>
          <path d="M28 72V86Q50 98 72 86V72" fill="#b9c0c2" stroke={INK} strokeWidth="3.200" strokeLinejoin="round" />
          <path d="M35 80v9M42.500 82v9.500M50 83v9.500M57.500 82v9.500M65 80v9" stroke={INK} strokeWidth="2" />
          <ellipse cx="50" cy="71" rx="22" ry="9" fill="#dfe5e4" stroke={INK} strokeWidth="3.200" />
          <path d="M31 97L70 59" stroke="#c42a36" strokeWidth="5.600" strokeLinecap="round" />
        </g>
      );
    case "turn":
      return (
        <g {...pen}>
          <path d="M31 79Q32 62 50 61Q60 61 65 68" />
          <path d="M67 57.500L66.500 69.500L55 67.500" />
          <path d="M69 80Q68 97 50 98Q40 98 35 91" />
          <path d="M33 101.500L33.500 89.500L45 91.500" />
        </g>
      );
    case "two":
      return text("+2", 40, 78);
    case "treat":
      return (
        <>
          {text("+1", 34, 71)}
          <text x="42" y="96" fontSize="13" fontWeight="800" textAnchor="middle" dominantBaseline="central" fill={INK} fontFamily="'Golos Text Variable', sans-serif">
            усім
          </text>
        </>
      );
    case "mix":
      return (
        <>
          {([0, 1, 2, 3] as JarTaste[]).map((t) => (
            <g key={t} transform={`translate(${t % 2 ? 51 : 27} ${t > 1 ? 80 : 56}) scale(.92)`}>
              <FruitShape taste={t} />
            </g>
          ))}
        </>
      );
    case "draft":
      return (
        <g {...pen}>
          <path d="M28 70H58Q67 70 66 62.500Q64 56 57 59" />
          <path d="M28 80.500H68" />
          <path d="M28 91H53Q62 91 61 98.500Q58 104 52 100.500" />
        </g>
      );
    default:
      return (
        <>
          <g transform="translate(33 54) scale(.112)">
            <GranHead />
          </g>
          {text("+4", 28, 94)}
        </>
      );
  }
}

export function Jar({ jar, className, style, tag }: { jar: number; className?: string; style?: CSSProperties; /** Замовлений смак — ярликом на шийці */ tag?: JarTaste | null }) {
  const { taste, n } = JARS[jar];
  const t = taste === null ? null : JAR_TASTES[taste];
  return (
    <svg viewBox="0 0 100 130" overflow="visible" className={className} style={style} role="img" aria-label={jarName(jar)} data-jar={jar}>
      <Body
        fill={
          t ? (
            <>
              <path d="M11 47Q50 41 89 47V112Q89 123 78 123H22Q11 123 11 112Z" fill={t.color} />
              <path d="M11 47Q50 41 89 47Q50 54 11 47Z" fill={t.light} />
              {BITS.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r={i % 2 ? 4.600 : 5.600} fill={i % 3 ? t.dark : t.light} opacity={i % 3 ? 0.55 : 0.5} />
              ))}
            </>
          ) : (
            <>
              <path d="M11 47Q50 41 89 47V66H11Z" fill={JAR_TASTES[0].color} />
              <path d="M11 64Q30 60 50 65T89 65V86H11Z" fill={JAR_TASTES[1].color} />
              <path d="M11 84Q30 80 50 85T89 85V106H11Z" fill={JAR_TASTES[2].color} />
              <path d="M11 104Q30 100 50 105T89 105V112Q89 123 78 123H22Q11 123 11 112Z" fill={JAR_TASTES[3].color} />
            </>
          )
        }
      >
        <rect x="20" y="52" width="60" height="55" rx="6" fill={PAPER} stroke={INK} strokeWidth="2.800" />
        <rect x="23.600" y="55.600" width="52.800" height="47.800" rx="3.500" fill="none" stroke={t?.color ?? WILD_CLOTH.color} strokeWidth="1.300" />
        <Label n={n} />
      </Body>
      <Cloth {...(t ?? WILD_CLOTH)} />
      {taste !== null && (
        <g transform="translate(66 91) scale(1.12)">
          <circle cx="12" cy="13" r="13.600" fill={PAPER} stroke={INK} strokeWidth="2.200" />
          <FruitShape taste={taste} />
        </g>
      )}
      {tag !== undefined && tag !== null && (
        <g transform="translate(78 86) rotate(8)">
          <path d="M4 8L20 -4H40V38H4Z" transform="translate(-6 -2)" fill={PAPER} stroke={INK} strokeWidth="2.400" strokeLinejoin="round" />
          <g transform="translate(-2 9) scale(1.200)">
            <FruitShape taste={tag} />
          </g>
        </g>
      )}
    </svg>
  );
}

/** Чужа банка: бабуся загорнула в газету, щоб не підглядали */
export function WrappedJar({ className, style, tint = 0 }: { className?: string; style?: CSSProperties; tint?: number }) {
  const paper = ["#cfc3a4", "#c4b697", "#d6cbb0"][tint % 3];
  return (
    <svg viewBox="0 0 100 130" className={className} style={style} aria-hidden>
      <path d="M18 34Q9 40 9 52V112Q9 125 22 125H78Q91 125 91 112V52Q91 40 82 34Z" fill={paper} stroke={INK} strokeWidth="3.400" />
      <g stroke="#7d7156" strokeWidth="2.200" strokeLinecap="round" opacity=".75">
        <path d="M19 58H46M19 65H42M19 72H46M19 92H46M19 99H40M19 106H46M56 58H81M56 65H81M56 72H74M56 92H81M56 99H81M56 106H70" />
      </g>
      <path d="M33 34L28 125M70 34L76 80" stroke="#a89a78" strokeWidth="2" opacity=".8" />
      <path d="M20 33Q14 13 33 14Q41 5 50 13Q61 4 69 14Q86 13 80 33Q50 40 20 33Z" fill={paper} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M18 34Q50 41 82 34M9.500 82Q50 87 90.500 82" fill="none" stroke="#8a5a2c" strokeWidth="3.200" />
      <path d="M50 38V84" stroke="#8a5a2c" strokeWidth="3.200" />
      <path d="M50 38q-12-9-14 0t14 0q12-9 14 0t-14 0" fill="none" stroke="#8a5a2c" strokeWidth="2.800" />
    </svg>
  );
}

/** Голова бабусі, сцена 300×300 */
export function GranHead({ mood = "calm" }: { mood?: "calm" | "happy" | "stern" }) {
  const pen = { fill: "none", stroke: INK, strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      {/* Хустка з вузлом під підборіддям */}
      <path d="M150 14Q48 14 40 130Q36 205 88 250L150 282L212 250Q264 205 260 130Q252 14 150 14Z" fill="#c42a36" stroke={INK} strokeWidth="9" />
      <path d="M150 266L104 298L122 262ZM150 266L196 298L178 262Z" fill="#c42a36" stroke={INK} strokeWidth="8" />
      <g fill="#ffc968" stroke="none">
        {[[78, 74], [118, 40], [182, 40], [222, 74], [54, 132], [246, 132], [62, 190], [238, 190]].map(([x, y]) => (
          <path key={`${x}${y}`} d={`M${x} ${y - 11}q5 6 11 11q-6 5-11 11q-5-6-11-11q6-5 11-11z`} />
        ))}
      </g>
      <path d="M150 62Q82 62 78 142Q76 236 150 246Q224 236 222 142Q218 62 150 62Z" fill="#f3c9a3" stroke={INK} strokeWidth="8" />
      <path d="M84 118Q92 66 150 64Q208 66 216 118Q188 82 150 84Q112 82 84 118Z" fill="#ece6df" stroke={INK} strokeWidth="6" />
      <circle cx="100" cy="186" r="17" fill="#e78a72" />
      <circle cx="200" cy="186" r="17" fill="#e78a72" />
      <g fill="#eaf4f6" fillOpacity=".85" stroke={INK} strokeWidth="7">
        <circle cx="117" cy="146" r="25" />
        <circle cx="183" cy="146" r="25" />
      </g>
      <path d="M142 146h16" {...pen} />
      {mood === "happy" ? (
        <path d="M105 150q12-15 24 0M171 150q12-15 24 0" {...pen} />
      ) : (
        <>
          <circle cx="119" cy="148" r="7.500" fill={INK} />
          <circle cx="181" cy="148" r="7.500" fill={INK} />
        </>
      )}
      {mood === "stern" ? <path d="M97 112L136 122M203 112L164 122" {...pen} /> : <path d="M98 113Q117 102 135 113M165 113Q183 102 202 113" {...pen} strokeWidth={6} />}
      <path d="M150 160q-11 19 2 21" {...pen} strokeWidth={6} />
      {mood === "stern" ? <path d="M128 214Q150 202 172 214" {...pen} /> : <path d="M122 204Q150 232 178 204" {...pen} />}
    </g>
  );
}

/** Бабуся по пояс, із банкою, сцена 420×470 */
export function Gran({ mood, className, style }: { mood: "calm" | "happy" | "stern"; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 420 470" className={className} style={style} aria-hidden>
      <g strokeLinejoin="round" strokeLinecap="round">
        <path d="M54 470Q54 318 146 286H274Q366 318 366 470Z" fill="#54688c" stroke={INK} strokeWidth="9" />
        <path d="M132 470V330Q210 356 288 330V470Z" fill="#f4ead2" stroke={INK} strokeWidth="8" />
        <path d="M150 288L132 334M270 288L288 334" stroke="#f4ead2" strokeWidth="17" />
        <path d="M150 288L132 334M270 288L288 334" stroke={INK} strokeWidth="3" />
        <g fill="#c42a36">
          {[[160, 380], [210, 366], [260, 380], [184, 424], [236, 424]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="8" />
          ))}
        </g>
        {/* Черпак у піднятій руці */}
        <path d="M352 238L330 372" stroke={INK} strokeWidth="19" />
        <path d="M352 238L330 372" stroke="#b9c0c2" strokeWidth="10" />
        <path d="M322 196H392Q392 240 357 240Q322 240 322 196Z" fill="#b9c0c2" stroke={INK} strokeWidth="8" />
        <path d="M330 201H384" stroke="#c42a36" strokeWidth="9" />
        <path d="M366 440Q392 380 350 342Q328 330 316 350Q312 372 332 384Q320 420 330 470" fill="#54688c" stroke={INK} strokeWidth="9" />
        <path d="M352 344Q322 326 310 348Q306 372 330 378Q352 376 352 344Z" fill="#f3c9a3" stroke={INK} strokeWidth="8" />
        <g transform="translate(60 8)">
          <GranHead mood={mood} />
        </g>
      </g>
    </svg>
  );
}
