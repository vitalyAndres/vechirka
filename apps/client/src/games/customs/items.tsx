import type { ReactNode } from "react";
import { CUS_ITEM, type CusMat } from "@vechirka/shared";

/**
 * Усі речі «Контрабанди», намальовані кодом: поле 64×64, темний контур, пласкі кольори.
 * З тих самих малюнків робиться рентген — фільтрами (див. XrayDefs).
 */

const INK = "#1b2624";
const L = (d: string, w = 2.5, c = INK) => <path d={d} fill="none" stroke={c} strokeWidth={w} />;
const P = (d: string, fill: string) => <path d={d} fill={fill} />;
const C = (x: number, y: number, r: number, fill: string) => <circle cx={x} cy={y} r={r} fill={fill} />;
const E = (x: number, y: number, rx: number, ry: number, fill: string) => <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={fill} />;
/** Око-цятка */
const Eye = (x: number, y: number, r = 1.8) => <circle cx={x} cy={y} r={r} fill={INK} stroke="none" />;

const ART: Record<string, ReactNode> = {
  melon: (
    <>
      {C(32, 34, 25, "#3f9b4f")}
      {L("M14 18q8 16 0 32M24 10q8 24 0 48M40 10q-8 24 0 48M50 18q-8 16 0 32", 4, "#1f6235")}
      {L("M32 9q1-6 7-6")}
    </>
  ),
  sausage: (
    <>
      {P("M8 40C6 22 40 6 54 14c8 6 4 14-4 14C38 28 26 38 24 48c-4 10-15 4-16-8z", "#b5423a")}
      {L("M16 40q6-14 28-20", 3, "#e58a78")}
      {L("M55 14l5-6M58 18l5-1M12 50l-4 6M18 53l1 6")}
    </>
  ),
  samovar: (
    <>
      {P("M18 20h28q6 14-4 28H22q-10-14-4-28z", "#d9a53b")}
      {P("M22 48h20l5 10H17z", "#b98524")}
      {P("M22 20q0-7 10-7t10 7z", "#e9c063")}
      {P("M27 13V6h10v7z", "#b98524")}
      {L("M15 26q-9 0-7 9M49 26q9 0 7 9M32 36v8M28 44h8")}
      {L("M24 26q-2 8 0 14", 3, "#f6e0a4")}
    </>
  ),
  cat: (
    <>
      {P("M20 58c-6-14-2-24 12-24s18 10 12 24z", "#e08a35")}
      {P("M16 32L14 10l11 7h14l11-7-2 22q-4 9-16 9t-16-9z", "#e08a35")}
      {L("M44 56c14 2 16-10 10-16")}
      {Eye(25, 26, 2.4)}
      {Eye(39, 26, 2.4)}
      {L("M29 32l3 2 3-2M10 27l9 2M10 33l9-1M54 27l-9 2M54 33l-9-1", 2)}
    </>
  ),
  hedgehog: (
    <>
      {P("M8 46l4-9-5-3 9-5-3-7 9 0 1-8 7 5 5-7 5 7 8-4 1 9 8 1-3 7 6 5-6 4 2 7z", "#6d5038")}
      {P("M4 44q8-14 18-10 6 8 2 16H12q-8 0-8-6z", "#e8c79a")}
      {C(5, 43, 2.6, INK)}
      {Eye(14, 41)}
      {L("M18 52v4M42 52v4")}
    </>
  ),
  goose: (
    <>
      {P("M20 14c0-10 16-10 16 0l-2 18c12-4 24 2 26 8-4 14-14 18-26 18S14 50 20 36z", "#f7f3e6")}
      {P("M20 12L6 17l14 4z", "#ee8a2c")}
      {Eye(26, 12, 2)}
      {L("M34 42q10 6 18-2M28 58v5M38 58v5")}
    </>
  ),
  accordion: (
    <>
      {P("M4 18h14v32H4z", "#b83a30")}
      {P("M46 18h14v32H46z", "#b83a30")}
      {P("M18 20l5 3 5-3 5 3 4-3 5 3 4-3v28l-4-3-5 3-4-3-5 3-5-3-5 3z", "#f1e2c2")}
      {L("M23 23v22M28 20v28M33 23v22M37 20v28M42 23v22", 2)}
      {[24, 31, 38, 45].map((y) => (
        <g key={y}>
          {C(9, y, 1.7, "#fff")}
          {C(55, y, 1.7, "#fff")}
        </g>
      ))}
      {L("M8 18q3-8 8-6")}
    </>
  ),
  saw: (
    <>
      {P("M22 24l38 16v5l-5 1-1-5-4 3-1-5-4 3-1-5-4 3-1-5-4 3-1-5-4 3-2-5z", "#c6d2d4")}
      {P("M4 18q0-8 8-8l12 6-2 16-10 2q-8-4-8-16z", "#c0762e")}
      {P("M11 17l7 3-1 7-6 0z", "#f7f3e6")}
    </>
  ),
  trembita: (
    <>
      {P("M4 8l4-4 38 34 14 6-8 14-10-10z", "#c89352")}
      {L("M16 14l-5 5M27 24l-6 5M38 34l-6 6", 3, "#7a4a22")}
      {E(56, 51, 4, 9, "#5b3517")}
    </>
  ),
  cactus: (
    <>
      {P("M24 46V16c0-12 16-12 16 0v30z", "#4aa35a")}
      {P("M24 36h-6q-8 0-8-9v-5c0-5 7-5 7 0v5l7 1zM40 32h6q8 0 8-9v-4c0-5-7-5-7 0v4l-7 1z", "#4aa35a")}
      {P("M18 46h28l-4 14H22z", "#c9683a")}
      {L("M32 14v4M29 24h1M35 28h1M29 34h1M35 40h1M13 24h1M50 22h1", 2.5, "#f7f3e6")}
      {P("M28 7q4-6 8 0-4 5-8 0z", "#e86a8c")}
    </>
  ),
  pickles: (
    <>
      {P("M14 18h36q4 4 4 10v26q0 6-6 6H16q-6 0-6-6V28q0-6 4-10z", "#bfe0b0")}
      {P("M15 8h34v10H15z", "#d5dcdc")}
      {E(23, 40, 6, 13, "#4f9440")}
      {E(38, 42, 6, 13, "#5ea84c")}
      {L("M22 32v2M24 42v2M37 36v2M39 46v2", 2, "#d8efc4")}
      {L("M50 30q-4-8-10-6", 2)}
    </>
  ),
  cheese: (
    <>
      {C(32, 34, 25, "#f0c44a")}
      {P("M32 34L57 30 46 13z", "#fbe9a8")}
      {C(20, 26, 4, "#d29e27")}
      {C(26, 46, 5, "#d29e27")}
      {C(42, 44, 3, "#6f9f74")}
      {C(16, 40, 2.5, "#6f9f74")}
      {C(34, 18, 2.5, "#6f9f74")}
    </>
  ),
  herring: (
    <>
      {P("M4 32q18-18 42-3l12-11q4 14 0 28L46 35Q22 50 4 32z", "#8fb0bd")}
      {P("M6 32q18 12 38 2-16 10-38-2z", "#dbe8ea")}
      {Eye(13, 30, 2)}
      {L("M20 24q5 7 0 15M28 28h8M30 34h8", 2)}
    </>
  ),
  socks: (
    <>
      {P("M30 6h16v24l10 14q4 10-6 12-6 0-10-6L30 34z", "#5d7fa8")}
      {P("M12 8h16v26l6 12q2 10-8 11-6 0-8-7l-6-16z", "#8a9a5b")}
      {L("M12 15h16M30 13h16", 3, "#f7f3e6")}
      {C(26, 47, 3.5, "#e8c79a")}
      {L("M4 26q4-4 0-8M4 40q4-4 0-8", 2, "#8a9a5b")}
    </>
  ),
  wig: (
    <>
      {P("M10 52C2 24 14 6 32 6s30 18 22 46c-2 8-12 8-12 0 4-14 0-22-10-22s-14 8-10 22c0 8-10 8-12 0z", "#c9b8dc")}
      {L("M16 50q-4-22 8-34M48 50q4-22-8-34M32 8v14M24 10q-2 6 0 12M40 10q2 6 0 12", 2, "#83709c")}
    </>
  ),
  bowling: (
    <>
      {C(32, 33, 26, "#3a3f63")}
      {C(28, 20, 3.4, "#11142a")}
      {C(38, 18, 3.4, "#11142a")}
      {C(36, 28, 3.4, "#11142a")}
      {L("M14 40q4 10 14 13", 3, "#7d86bb")}
    </>
  ),
  weight: (
    <>
      <path d="M20 24V14q0-8 12-8t12 8v10" fill="none" stroke={INK} strokeWidth={9} />
      <path d="M20 24V14q0-8 12-8t12 8v10" fill="none" stroke="#6b7678" strokeWidth={4.5} />
      {C(32, 39, 21, "#4a5557")}
      {L("M24 32h6l-3 5q5 1 4 6-2 4-7 3M37 46v-14l-3 3", 2.6, "#e9efe9")}
    </>
  ),
  alarm: (
    <>
      {P("M8 16q2-10 14-8L10 22zM56 16q-2-10-14-8l12 14z", "#e5b73b")}
      {L("M16 54l-5 6M48 54l5 6M32 12V6")}
      {C(32, 36, 22, "#d8453a")}
      {C(32, 36, 15, "#f7f3e6")}
      {L("M32 26v10l7 5")}
    </>
  ),
  umbrella: (
    <>
      {P("M6 30C8 2 56 2 58 30q-6-6-13 0-6-6-13 0-6-6-13 0-7-6-13 0z", "#8a3f7c")}
      {L("M32 8q-10 8-13 22M32 8q10 8 13 22", 2)}
      {L("M32 5v3M32 28v24q0 8 8 7 5-1 4-6", 3.5)}
    </>
  ),
  pan: (
    <>
      {P("M42 40l18 16-5 5-18-16z", "#6d5038")}
      {C(26, 27, 22, "#2f3638")}
      {C(26, 27, 16, "#4b5558")}
      {L("M17 24q3-7 10-7", 2.5, "#8f9a9c")}
    </>
  ),
  garlic: (
    <>
      <path d="M32 3q9 7 0 14t0 14 0 14 0 14" fill="none" stroke={INK} strokeWidth={7} />
      <path d="M32 3q9 7 0 14t0 14 0 14 0 14" fill="none" stroke="#c9a95f" strokeWidth={3} />
      {[
        [19, 20, "#f7f1e4"],
        [45, 27, "#ead8e6"],
        [19, 42, "#ead8e6"],
        [45, 49, "#f7f1e4"],
      ].map(([x, y, fill]) => (
        <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
          <path d="M0-12q2 6 9 9 6 13-9 14-15-1-9-14 7-3 9-9z" fill={String(fill)} />
          <path d="M-3 0q-3 5 0 9M3 0q3 5 0 9" fill="none" strokeWidth={1.8} />
        </g>
      ))}
    </>
  ),
  teeth: (
    <>
      {P("M10 14h44l-5 44H15z", "#cfe7ee")}
      {P("M18 30q14-10 28 0l-3 8H21zM21 42h22l3 6q-14 8-28 0z", "#e07a83")}
      {P("M21 36h22v4H21zM21 41h22v4H21z", "#fff")}
      {L("M26 36v9M32 36v9M38 36v9", 1.8)}
    </>
  ),
  carpet: (
    <>
      {P("M10 18h42v34H10z", "#a93a35")}
      {P("M31 22l14 13-14 13-14-13z", "#e3b659")}
      {P("M31 28l8 7-8 7-8-7z", "#2f6b63")}
      {E(10, 35, 6, 17, "#7e2724")}
      {L("M52 20h7M52 27h7M52 34h7M52 41h7M52 49h7M10 28q3 7 0 14", 2)}
    </>
  ),
  frog: (
    <>
      {P("M8 50q-4-22 24-24t24 24q-8 8-24 8T8 50z", "#6bb14b")}
      {C(20, 22, 8, "#6bb14b")}
      {C(44, 22, 8, "#6bb14b")}
      {C(20, 21, 4, "#fff")}
      {C(44, 21, 4, "#fff")}
      {Eye(21, 21, 2)}
      {Eye(43, 21, 2)}
      {L("M18 38q14 10 28 0M6 56h12M46 56h12")}
    </>
  ),
  trumpet: (
    <>
      {P("M60 12v34L42 33H12v-8h30z", "#e5b73b")}
      <path d="M20 29q-8 0-8 9t8 9h20q8 0 8-8" fill="none" stroke={INK} strokeWidth={7} />
      <path d="M20 29q-8 0-8 9t8 9h20q8 0 8-8" fill="none" stroke="#e5b73b" strokeWidth={3} />
      {L("M22 25v-8M29 25v-8M36 25v-8M20 17h4M27 17h4M34 17h4")}
      {P("M4 24h6v10H4z", "#b98524")}
    </>
  ),
  icicle: (
    <>
      {P("M8 6h48l-4 14-6 4-4 34-7-30-5 14-5-18-5 26-6-28-5 6z", "#a9dbe8")}
      {L("M18 12l2 14M34 12l2 12M43 12l-1 22", 2.5, "#fff")}
    </>
  ),
  cake: (
    <>
      {E(32, 52, 28, 7, "#e9e3d2")}
      {P("M10 28v20q22 12 44 0V28z", "#f1c9a0")}
      {P("M10 28q22 12 44 0v8q-4 7-8 2-4 8-9 2-5 8-10 1-5 6-9-1-4 3-8-4z", "#e3708d")}
      {E(32, 27, 22, 8, "#f59db3")}
      {C(32, 20, 5, "#d8322f")}
      {L("M32 16q1-7 7-8")}
    </>
  ),
  chainsaw: (
    <>
      {P("M30 30h26q6 5 0 11H30z", "#c6d2d4")}
      {L("M33 27l3 3 3-3 3 3 3-3 3 3 3-3 3 3M33 44l3-3 3 3 3-3 3 3 3-3 3 3 3-3", 2)}
      {P("M6 26h26v22H10q-4 0-4-4z", "#e8702a")}
      {P("M10 26q0-12 12-12 8 0 8 12h-5q0-6-5-6t-5 6z", "#3a4446")}
      {C(16, 38, 4, "#f7f3e6")}
    </>
  ),
  hat: (
    <>
      {P("M12 30Q10 8 32 8t20 22z", "#7b5636")}
      {P("M8 26q24-10 48 0v12q-24-8-48 0z", "#a97c50")}
      {P("M8 34q-4 18 6 22 8-2 6-20zM56 34q4 18-6 22-8-2-6-20z", "#a97c50")}
      {L("M14 56l3 6M50 56l-3 6M18 30l2 4M30 28v4M42 29l-1 4", 2)}
    </>
  ),
  disco: (
    <>
      {L("M32 2v8")}
      {C(32, 35, 25, "#9fb4d6")}
      {P("M22 26h9v8h-9z", "#f3a5d0")}
      {P("M41 35h9v8h-9z", "#ffe07a")}
      {P("M31 43h10v8H31z", "#9be3d0")}
      {L("M9 26h46M7 35h50M9 43h46M15 52h34M16 17h32M22 13v44M31 10v50M41 12v46M50 18v34M14 18v34", 1.8)}
    </>
  ),
  crab: (
    <>
      {L("M14 46l-9 8M20 50l-7 10M50 46l9 8M44 50l7 10")}
      {L("M14 34L8 24M50 34l6-10")}
      {P("M8 24Q-2 12 10 6l0 8 7-7q5 12-9 17zM56 24q10-12-2-18v8l-7-7q-5 12 9 17z", "#e2553a")}
      {E(32, 40, 21, 14, "#e2553a")}
      {L("M26 28v-8M38 28v-8")}
      {C(26, 19, 3, "#fff")}
      {C(38, 19, 3, "#fff")}
      {L("M26 44q6 5 12 0")}
    </>
  ),
  perfume: (
    <>
      {P("M14 28h36q6 16 0 30H14q-6-14 0-30z", "#c58fc9")}
      {P("M25 20h14v8H25z", "#d9a53b")}
      {P("M27 10h10v10H27z", "#e9c063")}
      {P("M39 15h8q8 0 8-6 0-5 5-3 2 12-13 13h-8z", "#d8453a")}
      {P("M22 38h20v12H22z", "#f7f3e6")}
      {L("M26 44h12", 2)}
    </>
  ),
  drill: (
    <>
      {P("M40 19h20v5H40z", "#c6d2d4")}
      {P("M30 14h12v15H30z", "#5a6668")}
      {P("M4 12h28v20H22l3 24H11L8 32H4z", "#2f8f83")}
      {P("M24 34h6v8h-5z", "#d8453a")}
      {L("M9 18v8M14 18v8M19 18v8M48 19l4 5M54 19l4 5", 2)}
    </>
  ),
  borscht: (
    <>
      {P("M14 20h36q12 20 4 38H10q-8-18 4-38z", "#f0ead9")}
      {P("M9 34q22 8 46 0 5 12-1 22H10Q4 46 9 34z", "#b3243c")}
      {P("M22 20q-2-10 4-16 6 6 6 6t6-6q6 6 4 16z", "#f0ead9")}
      {L("M20 19h24", 3)}
      {C(24, 46, 3, "#e8934a")}
      {C(40, 48, 3.5, "#5ea84c")}
      {E(33, 41, 6, 3, "#fff")}
    </>
  ),
  snake: (
    <>
      <path d="M12 56h34q12 0 12-9t-12-9H20q-10 0-10-9t10-9h22" fill="none" stroke={INK} strokeWidth={13} />
      <path d="M12 56h34q12 0 12-9t-12-9H20q-10 0-10-9t10-9h22" fill="none" stroke="#7ca043" strokeWidth={8} />
      {P("M40 12q14-2 16 8-2 8-16 6z", "#7ca043")}
      {Eye(49, 17)}
      {L("M56 20h6M62 20l2-2M62 20l2 2", 1.8, "#c2342b")}
    </>
  ),
  beard: (
    <>
      {P("M8 10q2 16 12 12 6-6 12-4 6-2 12 4 10 4 12-12 6 26-8 38-4 14-16 14T16 48Q2 36 8 10z", "#8d5a34")}
      {P("M22 28q10 8 20 0-10-6-20 0z", "#f0b9a8")}
      {L("M16 34l4 12M26 40l2 14M38 40l-2 14M48 34l-4 12", 2, "#5d3819")}
    </>
  ),
  iron: (
    <>
      {P("M4 48q4-22 28-22h24l4 22z", "#5f8fb0")}
      {P("M2 48h60v8H2z", "#c6d2d4")}
      <path d="M24 26q0-14 14-14h8q8 0 8 14" fill="none" stroke={INK} strokeWidth={9} />
      <path d="M24 26q0-14 14-14h8q8 0 8 14" fill="none" stroke="#3a4446" strokeWidth={4.5} />
      {C(38, 38, 4, "#f7f3e6")}
    </>
  ),
  broom: (
    <>
      {P("M36 24L58 2l4 4-22 22z", "#a97c50")}
      {P("M34 20l10 10-8 8L4 60l2-22 18-20z", "#e3b659")}
      {L("M26 20l18 18", 4, "#c2342b")}
      {L("M22 30L8 42M26 34L10 52M31 38L18 54", 2, "#8d6a20")}
    </>
  ),
  boot: (
    <>
      {P("M14 6h22l-1 30q2 6 14 8 9 2 9 12H14z", "#4a4038")}
      {P("M12 54h47v6H12z", "#2a2420")}
      {L("M14 13h22M20 24q6 3 12 0M20 32q6 3 12 0", 2, "#94836f")}
      {L("M44 26q4-4 0-8M52 30q4-4 0-8", 2, "#8a9a5b")}
    </>
  ),
  tarantula: (
    <>
      {L("M22 30Q8 26 4 12M22 34Q8 32 2 34M22 38Q10 42 6 54M26 42q-8 8-8 18M42 30q14-4 18-18M42 34q14-2 20 0M42 38q12 4 16 16M38 42q8 8 8 18", 4, "#5a3d57")}
      {E(32, 42, 12, 14, "#5a3d57")}
      {C(32, 25, 9, "#74506f")}
      {C(29, 23, 2, "#ffe07a")}
      {C(35, 23, 2, "#ffe07a")}
      {L("M28 38l2 4M36 38l-2 4M32 46v4", 2, "#a47c9e")}
    </>
  ),
  cuffs: (
    <>
      <circle cx="17" cy="38" r="12" fill="none" stroke="#e86a9c" strokeWidth={9} strokeDasharray="4 2" />
      <circle cx="47" cy="38" r="12" fill="none" stroke="#e86a9c" strokeWidth={9} strokeDasharray="4 2" />
      <circle cx="17" cy="38" r="12" fill="none" stroke={INK} strokeWidth={2} />
      <circle cx="47" cy="38" r="12" fill="none" stroke={INK} strokeWidth={2} />
      {L("M20 22q12-14 24 0", 4, "#8f9a9c")}
      {P("M13 20h9v7h-9zM42 20h9v7h-9z", "#c6d2d4")}
    </>
  ),
  moonshine: (
    <>
      {P("M20 24q-10 6-10 16 0 20 22 20t22-20q0-10-10-16l-4-6V8H24v10z", "#d6e8d8")}
      {P("M11 38q21 6 42 0 1 22-21 22T11 38z", "#e6dfa4")}
      {P("M25 3h14v7H25z", "#b98f5b")}
      {L("M24 48l5-5M29 48l-5-5M35 48l5-5M40 48l-5-5")}
    </>
  ),
  whip: (
    <>
      <path d="M22 44Q34 30 46 34t10-12-18-8-24 0" fill="none" stroke={INK} strokeWidth={5} />
      <path d="M22 44Q34 30 46 34t10-12-18-8-24 0" fill="none" stroke="#8d5a34" strokeWidth={2} />
      {P("M20 40l6 6-16 16-6-6z", "#7c2226")}
      {L("M14 14l-8-4M14 14l-9 3", 2)}
    </>
  ),
  briefs: (
    <>
      {P("M4 16h56l-2 16q-16 2-19 20H25Q22 34 6 32z", "#e3a63d")}
      {L("M5 22h54", 2)}
      {[
        [14, 27],
        [25, 29],
        [38, 27],
        [50, 27],
        [31, 38],
        [34, 47],
      ].map(([x, y]) => (
        <ellipse key={`${x}${y}`} cx={x} cy={y} rx="3" ry="2.2" fill="#5d3819" stroke="none" />
      ))}
    </>
  ),
};

/** Самий малюнок без <svg> — щоб класти кілька речей в одну сцену */
export function ItemArt({ id }: { id: string }) {
  return (
    <g stroke={INK} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round">
      {ART[id]}
    </g>
  );
}

export function Item({ id, className, style }: { id: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="-1 -1 66 66" className={className} style={style} role="img" aria-label={CUS_ITEM[id]?.title}>
      <ItemArt id={id} />
    </svg>
  );
}

// ---------- Рентген ----------

/** Темний і світлий тон матеріалу: чим щільніше, тим темніше */
const TONE: Record<CusMat, { flat: string; dark: [number, number, number]; light: [number, number, number] }> = {
  organic: { flat: "#d9772b", dark: [0.56, 0.24, 0.04], light: [0.98, 0.74, 0.42] },
  metal: { flat: "#2c5f9e", dark: [0.05, 0.13, 0.3], light: [0.45, 0.66, 0.88] },
  mixed: { flat: "#4d8f5b", dark: [0.08, 0.27, 0.17], light: [0.6, 0.82, 0.6] },
};

/** Фільтри рентгена: один раз на екран */
export function XrayDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        {(Object.keys(TONE) as CusMat[]).map((m) => {
          const { flat, dark, light } = TONE[m];
          const row = (i: number) => [0.3, 0.59, 0.11].map((k) => ((light[i] - dark[i]) * k).toFixed(3)).join(" ") + ` 0 ${dark[i]}`;
          return (
            <g key={m}>
              <filter id={`cx-${m}`} x="-35%" y="-35%" width="170%" height="170%" colorInterpolationFilters="sRGB">
                <feGaussianBlur in="SourceAlpha" stdDeviation="2.9" result="b" />
                <feFlood floodColor={flat} />
                <feComposite in2="b" operator="in" />
              </filter>
              <filter id={`cx-${m}-clear`} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
                <feColorMatrix type="matrix" values={`${row(0)} ${row(1)} ${row(2)} 0 0 0 1 0`} />
              </filter>
            </g>
          );
        })}
      </defs>
    </svg>
  );
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

/**
 * Речі у валізі, як їх бачить рентген: повернуті, накладені одна на одну й розмиті (або різкі, якщо навели лінзу).
 * Розкладка залежить лише від набору й seed, тож телефон показує власникові те саме, що побачить митник.
 */
export function Scan({ ids, seed, clear, className }: { ids: string[]; seed: string; clear?: boolean; className?: string }) {
  const order = [...ids].sort((a, b) => hash(seed + a) - hash(seed + b));
  const n = order.length;
  return (
    <svg viewBox="0 0 160 96" className={className} preserveAspectRatio="xMidYMid meet" aria-label={clear ? "Рентген, різко" : "Рентген"}>
      {order.map((id, i) => {
        const x = n === 1 ? 80 : 40 + (80 / (n - 1)) * i;
        const y = 48 + (hash(`${seed}y${id}`) - 0.5) * 16;
        const turn = Math.round(hash(`${seed}t${id}`) * 360);
        const mat = CUS_ITEM[id].mat;
        return (
          <g key={id} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn}) scale(1.1) translate(-32 -32)`} style={{ mixBlendMode: "multiply" }} opacity={0.88}>
            <g filter={`url(#cx-${mat}${clear ? "-clear" : ""})`}>
              <ItemArt id={id} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
