/** Декорації роликів: 1600×900, підлога починається з y≈690 */
import type { ReactNode } from "react";
import type { AdMusicId } from "@vechirka/shared";

const K = "#20141a";
const S = { stroke: K, strokeWidth: 6, strokeLinejoin: "round" } as const;
const n = (count: number) => Array.from({ length: count }, (_, i) => i);
/** Стале «випадкове» число 0…1 для розкиданих дрібниць */
const at = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const SETS: Record<AdMusicId, ReactNode> = {
  pop: (
    <>
      <rect width={1600} height={900} fill="#ff6f91" />
      <g className="ad-spin">
        {n(18).map((i) => (
          <path key={i} d="M800 450L700-800H900Z" fill="#ffc857" transform={`rotate(${i * 20} 800 450)`} opacity={i % 2 ? 0.95 : 0} />
        ))}
      </g>
      {n(26).map((i) => (
        <circle key={i} cx={at(i, 1) * 1600} cy={at(i, 2) * 620} r={9 + at(i, 3) * 20} fill={["#fff", "#47d6c0", "#7a3fd0"][i % 3]} opacity={0.75} />
      ))}
      <path d="M0 690Q800 640 1600 690V900H0Z" fill="#7a3fd0" {...S} />
      <path d="M0 770Q800 716 1600 770" fill="none" stroke="#b48cf0" strokeWidth={16} />
    </>
  ),
  drama: (
    <>
      <defs>
        <linearGradient id="ad-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2b1338" />
          <stop offset="0.55" stopColor="#b23a48" />
          <stop offset="0.8" stopColor="#ffb35c" />
        </linearGradient>
      </defs>
      <rect width={1600} height={900} fill="url(#ad-sky)" />
      <circle cx={1120} cy={520} r={130} fill="#ffe3a1" />
      <path d="M0 620L190 380 330 520 560 250 760 520 930 400 1120 600 1330 360 1600 610V900H0Z" fill="#5b2350" {...S} />
      <path d="M560 250L486 336 540 330 572 372 612 330 640 358Z" fill="#ffe9d8" />
      <path d="M1330 360L1272 424 1316 414 1344 448 1392 420Z" fill="#ffe9d8" />
      <path d="M0 760L240 640 520 730 860 660 1240 740 1600 650V900H0Z" fill="#2a1030" {...S} />
      <path className="ad-blink" d="M300 0L250 150 320 150 240 330 410 120 330 120 390 0Z" fill="#fff6c9" opacity={0.9} />
      {[420, 470, 1290].map((x, i) => (
        <path key={x} d={`M${x} ${170 + i * 26}q20-22 40 0q20-22 40 0`} fill="none" stroke={K} strokeWidth={7} strokeLinecap="round" />
      ))}
    </>
  ),
  tv90: (
    <>
      <rect width={1600} height={900} fill="#2b55c9" />
      {n(17).map((i) => (
        <path key={i} d={`M${i * 100} 0V690`} stroke="#4c7bef" strokeWidth={5} />
      ))}
      {n(7).map((i) => (
        <path key={i} d={`M0 ${i * 100}H1600`} stroke="#4c7bef" strokeWidth={5} />
      ))}
      <circle cx={1330} cy={210} r={140} fill="#ff4fa3" {...S} />
      <path d="M60 90L380 60 340 200 90 220Z" fill="#ffe14d" {...S} />
      <path d="M100 150H330M108 184H300" stroke="#2b55c9" strokeWidth={16} strokeLinecap="round" />
      <rect y={690} width={1600} height={210} fill="#47d6c0" {...S} />
      {n(9).map((i) => (
        <path key={i} d={`M${i * 200 + 20} 730l44 44m0-44l-44 44`} stroke="#ff4fa3" strokeWidth={11} strokeLinecap="round" />
      ))}
      <path d="M90 560Q90 500 150 500H590Q650 500 650 560V740H90Z" fill="#b0306a" {...S} />
      <path d="M60 610Q60 580 95 580T130 610V690H610V610Q610 580 645 580T680 610V770H60Z" fill="#d8478a" {...S} />
    </>
  ),
  folk: (
    <>
      <rect width={1600} height={900} fill="#8fd3f4" />
      <circle cx={1380} cy={150} r={90} fill="#ffd34d" {...S} />
      {[230, 760, 1120].map((x, i) => (
        <path key={x} d={`M${x} ${150 + i * 34}q8-52 62-40q34-44 78 0q54-8 48 40Z`} fill="#fff" opacity={0.92} />
      ))}
      <path d="M0 600Q400 480 820 590T1600 560V900H0Z" fill="#8ac24a" {...S} />
      <path d="M1060 470H1450V680H1060Z" fill="#fff8e6" {...S} />
      <path d="M1010 484L1100 300H1410L1500 484Q1255 520 1010 484Z" fill="#d9a441" {...S} />
      <path d="M1040 440Q1255 474 1470 440M1070 390Q1255 420 1440 390" fill="none" stroke="#a87820" strokeWidth={6} />
      <rect x={1110} y={530} width={84} height={76} fill="#7fc4ea" {...S} />
      <path d="M1152 530V606M1110 568H1194" stroke={K} strokeWidth={5} />
      <rect x={1300} y={520} width={88} height={160} fill="#8a4f24" {...S} />
      <path d="M0 700Q800 640 1600 700V900H0Z" fill="#5e9e34" {...S} />
      {[70, 170, 280, 1540].map((x, i) => (
        <g key={x} transform={`translate(${x} ${480 + (i % 2) * 40})`}>
          <path d="M0 0V260M0 130Q40 100 60 130Q30 160 0 140" fill="#3f7a22" stroke="#2c5a16" strokeWidth={11} />
          {n(12).map((k) => (
            <ellipse key={k} cx={0} cy={-52} rx={14} ry={30} fill="#ffc21c" stroke="#b5760a" strokeWidth={3} transform={`rotate(${k * 30})`} />
          ))}
          <circle r={36} fill="#6b3d12" {...S} />
        </g>
      ))}
      <path d="M380 690V600M460 690V590M540 690V600M620 690V590M360 630H650" stroke="#a9692b" strokeWidth={18} strokeLinecap="round" />
    </>
  ),
  metal: (
    <>
      <rect width={1600} height={900} fill="#17090c" />
      {[240, 620, 980, 1360].map((x, i) => (
        <path key={x} d={`M${x}-20L${x - 190 + i * 40} 720H${x + 130 + i * 40}Z`} fill={["#ff3b2f", "#ff8a1f"][i % 2]} opacity={0.24} />
      ))}
      {[60, 1300].map((x) => (
        <g key={x}>
          <rect x={x} y={300} width={240} height={390} fill="#2b2529" {...S} stroke="#5a4c50" />
          <circle cx={x + 120} cy={400} r={74} fill="#0d0a0b" stroke="#6d5c61" strokeWidth={9} />
          <circle cx={x + 120} cy={400} r={24} fill="#6d5c61" />
          <circle cx={x + 120} cy={580} r={86} fill="#0d0a0b" stroke="#6d5c61" strokeWidth={9} />
          <circle cx={x + 120} cy={580} r={28} fill="#6d5c61" />
        </g>
      ))}
      <path d="M0 40H1600M0 96H1600" stroke="#5a4c50" strokeWidth={9} />
      <path d={n(20).map((i) => `M${i * 84} 40l42 56 42-56`).join("")} fill="none" stroke="#5a4c50" strokeWidth={6} />
      <path d="M0 690H1600V900H0Z" fill="#3a1216" {...S} />
      {n(9).map((i) => (
        <g key={i} className="ad-flick" style={{ animationDelay: `${-at(i, 1)}s` }}>
          <path d={`M${330 + i * 118} 700q-44-70 0-${120 + at(i, 4) * 90}q-4 50 28 66q26 26 6 54Z`} fill="#ff6a1f" />
          <path d={`M${338 + i * 118} 700q-20-36 4-66q4 28 18 38q10 14 0 28Z`} fill="#ffd84a" />
        </g>
      ))}
    </>
  ),
  lullaby: (
    <>
      <rect width={1600} height={900} fill="#5b6bb5" />
      {n(9).map((i) => (
        <path key={i} d={`M${i * 200} 0V690`} stroke="#6b7cc7" strokeWidth={70} />
      ))}
      <rect x={520} y={90} width={480} height={400} rx={14} fill="#182452" {...S} stroke="#f2e6d0" strokeWidth={24} />
      <path d="M800 170a90 90 0 1 0 78 134a74 74 0 1 1-78-134Z" fill="#ffe9a8" />
      {n(9).map((i) => (
        <circle key={i} cx={550 + at(i, 3) * 420} cy={120 + at(i, 5) * 330} r={4 + at(i, 2) * 5} fill="#fff" />
      ))}
      <path d="M760 90V490M520 290H1000" stroke="#f2e6d0" strokeWidth={15} />
      <path d="M470 70Q520 260 470 510H400V70ZM1050 70Q1000 260 1050 510H1120V70Z" fill="#f49ac1" {...S} />
      <rect y={690} width={1600} height={210} fill="#8a6bb0" {...S} />
      <ellipse cx={800} cy={800} rx={520} ry={62} fill="#f49ac1" opacity={0.75} />
      <path d="M1180 480H1230V760H1180ZM1180 610H1600V760H1180Z" fill="#a9692b" {...S} />
      <path d="M1230 590Q1240 540 1330 548T1420 610H1600V700H1230Z" fill="#fff" {...S} />
      <path d="M1390 610Q1500 560 1600 600V720H1390Z" fill="#47b8d6" {...S} />
      <path d="M170 690V420" stroke={K} strokeWidth={13} />
      <path d="M90 430L130 300H210L250 430Z" fill="#ffe27a" {...S} />
      <ellipse cx={170} cy={694} rx={62} ry={14} fill={K} />
    </>
  ),
  techno: (
    <>
      <rect width={1600} height={900} fill="#150b3d" />
      <circle cx={800} cy={470} r={250} fill="#ff3fa4" />
      {n(6).map((i) => (
        <rect key={i} x={530} y={440 + i * 40} width={540} height={8 + i * 4} fill="#150b3d" />
      ))}
      {[
        [30, 330, 130],
        [180, 250, 110],
        [310, 420, 150],
        [1130, 390, 140],
        [1290, 230, 120],
        [1430, 340, 150],
      ].map(([x, y, w], k) => (
        <g key={x}>
          <rect x={x} y={y} width={w} height={690 - y} fill="#25125e" stroke="#26e0ff" strokeWidth={5} />
          {n(12).map((i) => (at(i, k + 2) > 0.4 ? <rect key={i} x={x + 18 + (i % 3) * (w / 3.4)} y={y + 24 + Math.floor(i / 3) * 52} width={20} height={26} fill={i % 2 ? "#ffe14d" : "#26e0ff"} /> : null))}
        </g>
      ))}
      <rect y={690} width={1600} height={210} fill="#1d0f52" />
      <path d={n(19).map((i) => `M${800 + (i - 9) * 90} 690L${800 + (i - 9) * 330} 900`).join("") + [690, 712, 744, 790, 852].map((y) => `M0 ${y}H1600`).join("")} stroke="#26e0ff" strokeWidth={4} fill="none" />
    </>
  ),
  jazz: (
    <>
      <rect width={1600} height={900} fill="#2f5d5a" />
      <path d="M0 500H1600V690H0Z" fill="#234845" />
      <path d="M0 500H1600" stroke="#d6a85c" strokeWidth={13} />
      <rect x={510} y={130} width={580} height={560} fill="#d6a85c" {...S} />
      <rect x={550} y={190} width={246} height={500} fill="#c9ced8" {...S} />
      <rect x={804} y={190} width={246} height={500} fill="#b6bcc8" {...S} />
      <path d="M590 230V650M990 230V650" stroke="#fff" strokeWidth={11} opacity={0.5} />
      <path d="M700 172a100 100 0 0 1 200 0Z" fill="#f6efe2" {...S} />
      <path d="M800 170L856 112" stroke="#d8344a" strokeWidth={10} strokeLinecap="round" />
      <rect x={1130} y={380} width={54} height={104} rx={9} fill="#d6a85c" {...S} />
      <circle className="ad-blink" cx={1157} cy={410} r={13} fill="#ff5a4e" />
      <circle cx={1157} cy={454} r={13} fill="#fff" />
      <rect y={690} width={1600} height={210} fill="#7a2536" {...S} />
      <path d="M0 736H1600M0 860H1600" stroke="#d6a85c" strokeWidth={9} />
      <g transform="translate(210 690)">
        <path d="M0-90C-90-150-130-260-90-330-40-270-10-200 0-130 6-230 40-320 100-350 110-260 70-160 0-90Z" fill="#4f9d4a" {...S} />
        <path d="M-62-90H62L42 10H-42Z" fill="#d8344a" {...S} />
      </g>
      <g transform="translate(1390 690)">
        <path d="M0-250V10M-54 10H54" stroke={K} strokeWidth={13} />
        <path d="M-86-240L-46-350H46L86-240Z" fill="#ffe27a" {...S} />
      </g>
    </>
  ),
};
