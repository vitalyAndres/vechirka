import type { ReactNode } from "react";

/**
 * Експонати музею. Кожен стоїть на постаменті в точці (0, 0), угору до −270, завширшки ±150.
 * Туш і пласкі фарби, один відблиск, без градієнтів.
 */
export const TR_INK = "#1b1626";

const shine = "#ffffff";
const Eye = ({ x, y, r = 9, dx = 2, dy = 1 }: { x: number; y: number; r?: number; dx?: number; dy?: number }) => (
  <>
    <circle cx={x} cy={y} r={r} fill="#fff" strokeWidth={3.5} />
    <circle cx={x + dx} cy={y + dy} r={r * 0.45} fill={TR_INK} strokeWidth={0} />
  </>
);
const Shine = ({ d, w = 7 }: { d: string; w?: number }) => <path d={d} fill="none" stroke={shine} strokeWidth={w} opacity={0.55} />;

const ART: Record<string, ReactNode> = {
  iron: (
    <>
      <g className="tr-flap" style={{ transformOrigin: "-20px -110px" }}>
        <path d="M-20-104C-60-190-140-214-150-196C-146-184-132-178-124-172C-142-172-150-160-144-150C-132-144-118-142-110-138C-122-132-124-122-114-114C-84-96-46-92-20-96Z" fill="#fbf6ea" />
        <path d="M-124-172C-96-166-72-146-54-124M-110-138C-88-136-68-126-50-112" fill="none" strokeWidth={3.5} />
      </g>
      <path d="M-104-14C-104-70-60-104 20-106H112C122-70 128-40 130-14Z" fill="#8d99a8" />
      <path d="M-112-18H138V0H-112Z" fill="#c9d3da" />
      <path d="M-40-100C-36-160 96-164 108-104" fill="none" strokeWidth={26} />
      <path d="M-40-100C-36-160 96-164 108-104" fill="none" stroke="#a8402f" strokeWidth={15} />
      <g className="tr-flap" style={{ transformOrigin: "50px -96px" }}>
        <path d="M46-92C70-186 140-222 152-204C150-192 136-184 130-178C148-180 156-168 148-158C138-150 124-148 118-142C130-138 132-128 122-120C100-102 70-88 46-84Z" fill="#fbf6ea" />
        <path d="M130-178C104-168 84-146 72-120M118-142C100-138 86-126 76-108" fill="none" strokeWidth={3.5} />
      </g>
      <circle cx="-30" cy="-46" r="17" fill="#f2c14b" />
      <path d="M-30-46L-22-56" strokeWidth={4} />
      <Shine d="M-78-36C-70-58-50-72-34-78" />
    </>
  ),
  teapot: (
    <>
      <path d="M-70-112C-112-120-112-176-146-182C-154-170-148-158-140-152C-118-134-120-84-68-66ZM70-112C112-120 112-176 146-182C154-170 148-158 140-152C118-134 120-84 68-66Z" fill="#4f8fb8" />
      <path d="M-84-74C-84-130-46-152 0-152C46-152 84-130 84-74C84-34 52-12 0-12C-52-12-84-34-84-74Z" fill="#5fa6cf" />
      <path d="M-46-14H46V0H-46Z" fill="#4f8fb8" />
      <path d="M-50-146C-40-172 40-172 50-146Z" fill="#fbf6ea" />
      <circle cx="0" cy="-180" r="13" fill="#d8573f" />
      <path d="M-52-108L-22-98M52-108L22-98" strokeWidth={7} />
      <Eye x={-32} y={-82} r={11} dx={-4} />
      <Eye x={32} y={-82} r={11} dx={4} />
      <path d="M-20-44Q0-62 20-44" fill="none" strokeWidth={6} />
      <path d="M-66-50c8 12 20 20 34 24M66-50c-8 12-20 20-34 24" fill="none" stroke="#fbf6ea" strokeWidth={6} />
      <path d="M-148-196c-6-14 6-20 0-34M148-196c6-14-6-20 0-34" fill="none" strokeWidth={5} />
      <Shine d="M-62-112C-54-126-42-134-30-138" />
    </>
  ),
  stool: (
    <>
      <path d="M-58-140C-70-90-44-70-52-24M58-140C70-90 44-70 52-24" fill="none" strokeWidth={30} />
      <path d="M-58-140C-70-90-44-70-52-24M58-140C70-90 44-70 52-24" fill="none" stroke="#f0a43a" strokeWidth={19} />
      <path d="M-59-84h16M-55-66h14M-54-48h14M43-84h16M41-66h14M40-48h14" strokeWidth={3.5} />
      <path d="M-52-30L-104-4L-88-2L-60-12L-56 0L-44 0L-42-12L-14-2L-2-6ZM52-30L104-4L88-2L60-12L56 0L44 0L42-12L14-2L2-6Z" fill="#f0a43a" />
      <path d="M-78-172C-86-146-70-128-44-132C-30-122-16-128-4-124C12-116 26-128 40-126C70-126 86-148 78-172Z" fill="#fbf1dd" />
      <path d="M-120-196C-120-206-112-212-100-212H100C112-212 120-206 120-196V-184C120-174 112-168 100-168H-100C-112-168-120-174-120-184Z" fill="#a5643a" />
      <path d="M-92-196h70M-4-190h80M-60-182h44" stroke="#7d4627" strokeWidth={5} />
      <path d="M96-212C120-240 142-232 146-246C150-222 136-206 112-204Z" fill="#fbf1dd" />
    </>
  ),
  ladder: (
    <>
      <circle cx="0" cy="-132" r="112" fill="none" strokeWidth={24} />
      <circle cx="0" cy="-132" r="112" fill="none" stroke="#e0a45c" strokeWidth={14} />
      <circle cx="0" cy="-132" r="68" fill="none" strokeWidth={22} />
      <circle cx="0" cy="-132" r="68" fill="none" stroke="#c98a45" strokeWidth={12} />
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 30} 0 -132)`}>
          <path d="M0-66V-20" strokeWidth={17} />
          <path d="M0-66V-20" stroke="#f2c07a" strokeWidth={8} />
        </g>
      ))}
      <g transform="translate(0 -244)">
        <path d="M-12 0L-6-22H8L14 0" fill="#3b4a6b" />
        <path d="M-10-20C-12-44 12-44 10-20Z" fill="#fbf6ea" />
        <path d="M0-38V-24" stroke="#d8573f" strokeWidth={6} />
        <circle cx="0" cy="-50" r="12" fill="#f3c9a4" />
        <path d="M12-20h16v14H12Z" fill="#a5643a" strokeWidth={4} />
      </g>
      <path d="M-60 0L-34-34H34L60 0Z" fill="#7d4627" />
    </>
  ),
  slipper: (
    <>
      <path d="M-132-24C-140-60-100-72-60-76C-34-124 40-150 84-118C126-88 142-50 136-20C100-4-100-4-132-24Z" fill="#9c6bb3" />
      <path d="M-60-76C-34-124 40-150 84-118C104-102 120-82 128-60C90-34 10-34-60-76Z" fill="#c79ad8" />
      <path d="M-58-80l-16-12 4 18-20-4 10 14M-34-104l-14-16-2 20M-4-124l-8-20-8 18M30-134l0-20-14 16M64-128l10-18-20 10M96-110l18-10-10 18M118-84l18-2-12 12" fill="#c79ad8" />
      <path d="M14-138C4-176 20-196 34-192C50-186 48-158 44-138ZM72-128C76-164 98-178 110-168C120-156 106-130 96-114Z" fill="#9c6bb3" />
      <path d="M24-144C20-166 26-180 32-180C40-176 38-158 36-142Z" fill="#f0a3b0" strokeWidth={3} />
      <circle cx="38" cy="-94" r="17" fill="#f2c14b" />
      <circle cx="88" cy="-86" r="17" fill="#5fa6cf" />
      <path d="M32-98l12 8M44-98l-12 8M82-90l12 8M94-90l-12 8" strokeWidth={4} />
      <path d="M46-58C58-48 78-48 90-56L84-40L76-52L66-40L58-52Z" fill="#fff" strokeWidth={4} />
      <path d="M-134-20C-100-4 100-4 138-18V0H-134Z" fill="#6b4480" />
    </>
  ),
  cactus: (
    <>
      <path d="M-42-120H-84V-164M42-140H86V-190" fill="none" strokeWidth={46} />
      <path d="M-42-120H-84V-164M42-140H86V-190" fill="none" stroke="#4f9a5b" strokeWidth={36} />
      <path d="M-52-60V-196C-52-270 52-270 52-196V-60Z" fill="#5cad68" />
      <path d="M-26-70V-216M0-70V-232M26-70V-216" stroke="#3d7f4a" strokeWidth={4} />
      <path d="M-62-182l-12-6M-62-206l-12 4M62-226l12-6M-100-138l-14 6M106-160l14 6M60-90l12 2M-60-90l-12 2" strokeWidth={4} />
      <path d="M-36-206L-10-196M36-206L10-196" strokeWidth={7} />
      <Eye x={-20} y={-182} r={10} dx={0} dy={2} />
      <Eye x={20} y={-182} r={10} dx={0} dy={2} />
      <path d="M-16-150Q0-160 16-150" fill="none" strokeWidth={6} />
      <path d="M-40-138L0-122L40-138L34-114L0-122L-34-114Z" fill="#fbf6ea" />
      <path d="M-11-124H11L7-108L18-66L0-46L-18-66L-7-108Z" fill="#c93f3a" />
      <path d="M-16-76L10-100M-14-62L16-88" stroke="#f2c14b" strokeWidth={5} />
      <path d="M-74-62H74V-40H-74ZM-64-40H64L52 0H-52Z" fill="#b8623c" />
      <path d="M-30-28H30V-10H-30Z" fill="#f2c14b" strokeWidth={4} />
    </>
  ),
  clock: (
    <>
      <path d="M-70-30L-92 0H-64L-44-20ZM70-30L92 0H64L44-20Z" fill="#a5643a" />
      <circle cx="-62" cy="-226" r="32" fill="#e8b04a" />
      <circle cx="62" cy="-226" r="32" fill="#e8b04a" />
      <path d="M0-262V-236M-14-262H14" strokeWidth={9} />
      <circle cx="0" cy="-126" r="112" fill="#e8b04a" />
      <circle cx="0" cy="-126" r="88" fill="#fbf6ea" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d="M0-206V-194" strokeWidth={i % 3 ? 4 : 8} transform={`rotate(${i * 30} 0 -126)`} />
      ))}
      <path d="M-48-162Q-32-174-16-164M16-164Q32-174 48-162" fill="none" strokeWidth={6} />
      <path d="M-44-146Q-32-138-20-146M20-146Q32-138 44-146" fill="none" strokeWidth={6} />
      <g className="tr-tick" style={{ transformOrigin: "0px -118px" }}>
        <path d="M0-118C-22-140-52-122-62-100C-70-86-84-92-82-104C-96-84-74-66-50-74C-28-82-12-100 0-104C12-100 28-82 50-74C74-66 96-84 82-104C84-92 70-86 62-100C52-122 22-140 0-118Z" fill="#6b3f2a" />
      </g>
      <circle cx="0" cy="-124" r="11" fill="#e58a76" />
      <path d="M-14-66Q0-74 14-66" fill="none" strokeWidth={5} />
      <Shine d="M-96-150C-92-176-78-196-60-208" />
    </>
  ),
  piano: (
    <>
      <path d="M-110-60V0M110-60V0" strokeWidth={24} />
      <path d="M-110-60V-2M110-60V-2" stroke="#3a3147" strokeWidth={14} />
      <path d="M-132-218C-100-262 40-262 132-196V-92H-132Z" fill="#bfe3ea" />
      <path d="M-126-190C-90-200-60-182-20-192S60-182 126-190V-96H-126Z" fill="#6cc0d2" strokeWidth={0} />
      <path d="M-126-190C-90-200-60-182-20-192S60-182 126-190" fill="none" stroke="#fff" strokeWidth={5} opacity={0.8} />
      <g className="tr-swim">
        <path d="M-10-146C10-172 56-170 70-146C56-122 10-120-10-146L-36-164V-128Z" fill="#f08a3c" />
        <path d="M28-164C34-152 34-140 28-128" fill="none" strokeWidth={4} />
        <Eye x={50} y={-150} r={7} />
      </g>
      <path d="M-104-96c-8-20 8-30 0-50M-88-96c-6-16 6-22 0-36" fill="none" stroke="#3d8b57" strokeWidth={8} />
      <circle cx="-34" cy="-206" r="6" fill="#fff" strokeWidth={3} />
      <circle cx="-20" cy="-220" r="4" fill="#fff" strokeWidth={3} />
      <path d="M-146-94H146V-46H-146Z" fill="#2b2338" />
      <path d="M-134-82H134V-52H-134Z" fill="#fbf6ea" strokeWidth={4} />
      {Array.from({ length: 13 }, (_, i) => (
        <path key={i} d={`M${-115 + i * 19}-82V-52`} strokeWidth={3} />
      ))}
      {[0, 1, 3, 4, 5, 7, 8, 10, 11, 12].map((i) => (
        <path key={i} d={`M${-119 + i * 19}-82h9v17h-9Z`} fill={TR_INK} strokeWidth={2} />
      ))}
      <Shine d="M-116-208C-96-230-50-240-20-240" />
    </>
  ),
  umbrella: (
    <>
      <path d="M0-250V-24C0 6-34 6-34-18" fill="none" strokeWidth={14} />
      <path d="M0-250V-24C0 6-34 6-34-18" fill="none" stroke="#c98a45" strokeWidth={6} />
      <path d="M-140-150C-130-222-66-258 0-258C66-258 130-222 140-150C122-168 102-168 88-150C68-168 48-168 30-150C12-168-12-168-30-150C-48-168-68-168-88-150C-102-168-122-168-140-150Z" fill="#d8573f" />
      <path d="M-30-152C-28-210-10-250 0-258C10-250 28-210 30-152C12-168-12-168-30-152Z" fill="#f2c14b" />
      <path d="M-62-104C-84-104-86-132-62-134C-58-156-20-158-12-140C4-154 40-146 38-126C62-126 64-100 40-100H-60Z" fill="#a9bccb" />
      <path d="M-50-86l-8 20M-22-84l-8 20M10-86l-8 20M40-86l-8 20M-40-52l-8 20M18-52l-8 20M52-54l-8 20" className="tr-rain" stroke="#4f8fb8" strokeWidth={7} />
      <Eye x={-20} y={-122} r={6} />
      <Eye x={6} y={-122} r={6} />
      <Shine d="M-108-190C-94-212-76-226-58-234" />
    </>
  ),
  toaster: (
    <>
      <g transform="rotate(-9 -40 -180)">
        <path d="M-92-238H14V-120H-92Z" fill="#fbf1dd" />
        <path d="M-92-238L-39-184L14-238" fill="none" />
        <path d="M-52-190c-8-16 8-22 13-10c5-12 21-6 13 10l-13 14Z" fill="#c93f3a" strokeWidth={4} />
      </g>
      <g transform="rotate(8 54 -170)">
        <path d="M22-206H104V-120H22Z" fill="#e8c795" />
        <path d="M80-198h16v18H80Z" fill="#5fa6cf" strokeWidth={3} />
        <path d="M34-180h34M34-166h26" strokeWidth={4} />
      </g>
      <path d="M-120-18V-104C-120-134-104-146-78-146H78C104-146 120-134 120-104V-18Z" fill="#c6d0d8" />
      <path d="M-84-146H84" strokeWidth={14} />
      <path d="M120-104H146V-88H120Z" fill="#d8573f" />
      <path d="M-124-22H124V-4H-124Z" fill="#3b4a6b" />
      <path d="M-34-96H34V-56H-34Z" fill="#fbf6ea" strokeWidth={4} />
      <path d="M-34-96L0-70L34-96" fill="none" strokeWidth={4} />
      <circle cx="84" cy="-54" r="13" fill="#f2c14b" />
      <path d="M84-54V-64" strokeWidth={4} />
      <path d="M-104 0v6M104 0v6" strokeWidth={8} />
      <Shine d="M-102-60V-102C-102-118-96-126-84-128" />
    </>
  ),
  comb: (
    <>
      <path d="M-70 0C-70-20 70-20 70 0Z" fill="#8a2f3a" />
      <path d="M-116-16L-104-150M116-16L104-150" strokeWidth={15} />
      <path d="M-116-16L-104-150M116-16L104-150" stroke="#e8b04a" strokeWidth={6} />
      {Array.from({ length: 13 }, (_, i) => i).map((i) =>
        i === 8 ? (
          <path key={i} d="M27-170H43L39-26C38-16 32-16 31-26Z" fill="#c47a35" />
        ) : (
          <path key={i} d={`M${-133 + i * 20}-170h15v${10 + ((i * 7) % 5) * 5}l-5 -5l-5 7l-5 -4Z`} fill="#c47a35" strokeWidth={4} />
        ),
      )}
      <path d="M-144-172V-206C-144-226-132-234-112-234H112C132-234 144-226 144-206V-172Z" fill="#c47a35" />
      <path d="M-104-206c14-10 30 6 44-4M-22-206c14-10 30 6 44-4M60-206c14-10 30 6 44-4" fill="none" stroke="#8a4d1c" strokeWidth={8} />
      <path d="M35-70C62-84 58-40 84-54S96-20 128-34" fill="none" strokeWidth={5} />
      <Shine d="M-128-196C-128-212-122-218-108-218" />
    </>
  ),
  bike: (
    <>
      {[-92, 92].map((x) => (
        <g key={x} transform={`rotate(${x < 0 ? 6 : -4} ${x} -46)`}>
          <path d={`M${x - 46}-92H${x + 46}V0H${x - 46}Z`} fill="#3a3147" />
          <path d={`M${x - 32}-78H${x + 32}V-14H${x - 32}Z`} fill="#fbf6ea" />
          <path d={`M${x - 32}-78L${x + 32}-14M${x + 32}-78L${x - 32}-14M${x}-78V-14M${x - 32}-46H${x + 32}`} strokeWidth={3} />
          <circle cx={x} cy={-46} r={8} fill="#f2c14b" strokeWidth={4} />
        </g>
      ))}
      <path d="M-92-46L-40-140H62L92-46M-40-140L4-46H-92M4-46L62-140M62-140L52-190M-40-140L-52-172" fill="none" strokeWidth={18} />
      <path d="M-92-46L-40-140H62L92-46M-40-140L4-46H-92M4-46L62-140M62-140L52-190M-40-140L-52-172" fill="none" stroke="#2f9e8f" strokeWidth={9} />
      <path d="M-90-182C-88-196-30-192-18-178C-30-166-80-164-90-182Z" fill="#a5643a" />
      <path d="M52-190C30-214 14-200 20-186M52-190C78-216 96-200 92-184" fill="none" strokeWidth={9} />
      <circle cx="4" cy="-46" r="16" fill="#e8b04a" />
      <path d="M4-46L20-22M12-20h18" strokeWidth={8} />
      <path d="M84-170h28v24H84Z" fill="#d8573f" strokeWidth={4} />
    </>
  ),
  banana: (
    <>
      <path d="M-46-10C-78-70-70-170-10-232C-6-250 6-256 14-248C18-238 16-230 18-222C58-160 58-70 28-10Z" fill="#f6cf45" />
      <path d="M-10-232L-14-258L10-262L14-240" fill="#7a5a2a" />
      <path d="M-62-104C-66-60-58-30-46-8H28C44-36 50-70 48-104C20-84-34-84-62-104Z" fill="#aab6c2" />
      <path d="M-8-90V-10M-58-62C-30-48 20-48 48-64" fill="none" strokeWidth={4} />
      <path d="M-58-170C-56-204-30-218-6-226C26-212 42-190 44-166L44-140H-62Z" fill="#c6d0d8" />
      <path d="M-46-176H32V-160H-46Z" fill={TR_INK} />
      <circle cx="-22" cy="-168" r="4" fill="#fff" strokeWidth={0} />
      <circle cx="10" cy="-168" r="4" fill="#fff" strokeWidth={0} />
      <path d="M-30-152V-144M-8-152V-144M14-152V-144" strokeWidth={4} />
      <path d="M0-222C10-262 50-266 66-246C50-248 48-236 60-230C38-232 26-218 24-206Z" fill="#c93f3a" />
      <path d="M96-206V-24" strokeWidth={14} />
      <path d="M96-216V-60" stroke="#e8eef2" strokeWidth={8} />
      <path d="M96-236L106-206H86ZM76-66H116" fill="#e8eef2" strokeWidth={8} />
      <path d="M44-84C70-92 82-76 96-60" fill="none" strokeWidth={14} />
      <path d="M44-84C70-92 82-76 96-60" fill="none" stroke="#f6cf45" strokeWidth={6} />
      <path d="M-128-126C-100-116-84-122-70-130C-56-122-40-116-32-124C-28-70-44-40-78-20C-114-40-132-74-128-126Z" fill="#c93f3a" transform="translate(-14 4)" />
      <path d="M-94-116V-26M-134-86H-50" stroke="#f2c14b" strokeWidth={9} />
    </>
  ),
  dumbbell: (
    <>
      <path d="M-60-76H60" strokeWidth={30} />
      <path d="M-60-76H60" stroke="#c6d0d8" strokeWidth={19} />
      <path d="M-22-86V-66M-8-86V-66M8-86V-66M22-86V-66" strokeWidth={4} />
      {[-88, 88].map((x) => (
        <g key={x}>
          <circle cx={x} cy={-76} r={64} fill="#4b9b57" />
          <path d={`M${x - 40}-124c14 20 8 30 14 48s-10 34-2 46M${x}-138c10 22-6 40 4 62s-6 44 0 58M${x + 36}-126c-4 20 10 36 2 52s6 30-4 46`} fill="none" stroke="#2f6d3c" strokeWidth={9} />
          <circle cx={x} cy={-76} r={64} fill="none" />
        </g>
      ))}
      <path d="M-88-140c-4-14 8-18 18-12" fill="none" strokeWidth={7} />
      <g transform="translate(0 -168)">
        <path d="M-62 34L0-44L62 34Z" fill="#e8574c" />
        <path d="M-70 34H70L62 54H-62Z" fill="#6bbf6f" />
        <path d="M-66 34H66" stroke="#fbf6ea" strokeWidth={7} />
        <path d="M-18 14l4 8M8-4l4 8M24 16l4 8M-4-18l3 7" strokeWidth={7} />
        <path d="M34-14C40 0 52 4 56 14L70 34H50Z" fill="#fbf6ea" strokeWidth={0} opacity={0} />
      </g>
      <path d="M-44 0h88" strokeWidth={8} />
      <Shine d="M-134-92C-130-108-120-118-108-124M42-92C46-108 56-118 68-124" />
    </>
  ),
  phone: (
    <>
      <path d="M-104-6C-104-40-84-58-60-62H60C84-58 104-40 104-6Z" fill="#c93f3a" />
      <circle cx="0" cy="-34" r="25" fill="#fbf6ea" />
      {Array.from({ length: 8 }, (_, i) => (
        <circle key={i} cx={Math.cos((i * Math.PI) / 4) * 16} cy={-34 + Math.sin((i * Math.PI) / 4) * 16} r={4} fill={TR_INK} strokeWidth={0} />
      ))}
      <path d="M-66-62C-120-100-60-130-96-170S-60-236-24-232" fill="none" strokeWidth={14} />
      <path d="M-66-62C-120-100-60-130-96-170S-60-236-24-232" fill="none" stroke="#c6d0d8" strokeWidth={7} strokeDasharray="7 5" strokeLinecap="butt" />
      <g transform="rotate(18 40 -206)">
        <path d="M-32-222C-32-246-12-250 8-246H90C110-250 128-244 128-222V-206H92V-218H4V-206H-32Z" fill="#c93f3a" />
        <path d="M84-208H136L146-184H74Z" fill="#c6d0d8" />
      </g>
      <path d="M96-138l-12 26M118-132l-12 26M76-144l-12 26M74-104l-10 22M98-96l-10 22M118-92l-8 20" className="tr-rain" stroke="#4f8fb8" strokeWidth={8} />
      <path d="M50-62c4-10 18-10 22 0M84-46c6-10 22-6 22 6" fill="#bfe3ea" strokeWidth={4} />
    </>
  ),
  melon: (
    <>
      <circle cx="0" cy="-116" r="112" fill="#4b9b57" />
      <path d="M-70-202c22 34 8 56 18 84s-16 56 2 90M74-200c-22 34-4 52-14 84s16 50-4 86M-104-150c14 20 4 40 10 62M106-150c-14 20-2 40-10 62" fill="none" stroke="#2f6d3c" strokeWidth={13} />
      <path d="M0-226C-34-190-34-96-6-42C14-92 40-180 0-226Z" fill="#e8574c" />
      <path d="M-14-150l3 9M4-180l3 9M6-120l3 9M-10-96l3 9" strokeWidth={7} />
      <path d="M0-228C-36-190-36-94-6-40C16-92 42-180 0-228Z" fill="none" stroke="#f2c14b" strokeWidth={13} strokeDasharray="6 7" strokeLinecap="butt" />
      <path d="M-6-40V-10" strokeWidth={6} />
      <path d="M-18-44H6V-24H-18Z" fill="#e8b04a" />
      <path d="M-12-22h12v22h-12Z" fill="#e8b04a" />
      <path d="M0-228C-4-248 18-254 26-242" fill="none" strokeWidth={9} />
      <path d="M-96-158C-88-184-72-202-54-212" fill="none" stroke="#fff" strokeWidth={8} opacity={0.5} />
      <circle cx="0" cy="-116" r="112" fill="none" />
    </>
  ),
  washer: (
    <>
      <path d="M-104-236H104V-6H-104Z" fill="#f4f1e6" />
      <path d="M-104-236H104V-190H-104Z" fill="#7fb6c9" />
      <circle cx="-76" cy="-213" r="11" fill="#f2c14b" />
      <circle cx="-44" cy="-213" r="11" fill="#d8573f" />
      <path d="M20-222H86V-204H20Z" fill="#fbf6ea" strokeWidth={4} />
      <circle cx="0" cy="-100" r="76" fill="#c6d0d8" />
      <circle cx="0" cy="-100" r="58" fill="#5fb0c8" />
      <g className="tr-spin" style={{ transformOrigin: "0px -100px" }}>
        <path d="M-20-140H8V-106C8-98 14-94 28-90C46-84 44-62 24-62H0C-14-62-20-72-20-84Z" fill="#c93f3a" />
        <path d="M-20-128H8" stroke="#fbf6ea" strokeWidth={8} />
      </g>
      <path d="M-56-88C-40-100-24-76-6-86S30-100 56-88A58 58 0 0 1-56-88Z" fill="#fff" strokeWidth={4} opacity={0.75} />
      <circle cx="0" cy="-100" r="58" fill="none" />
      <Shine d="M-44-116C-38-132-26-142-12-146" />
      <path d="M-84-6V2M84-6V2" strokeWidth={14} />
      <path d="M104-40c18-2 26 10 22 24s14 16 20 12" fill="none" strokeWidth={9} />
      <circle cx="-124" cy="-246" r="10" fill="#fff" strokeWidth={4} />
      <circle cx="-108" cy="-262" r="6" fill="#fff" strokeWidth={4} />
    </>
  ),
  boot: (
    <>
      <path d="M-84-236H30V-108C30-92 48-86 76-80C122-72 136-50 134-18H-84Z" fill="#a5643a" />
      <path d="M-92-24H142V0H-92Z" fill="#4a2e22" />
      <path d="M-98-226L-28-272L44-226Z" fill="#c93f3a" />
      <path d="M8-262V-284H26V-242" fill="#8a4d3a" />
      <path d="M22-290c-10-10 8-14 0-24" fill="none" strokeWidth={5} />
      <path d="M-64-208H-34V-174H-64ZM-16-208H14V-174H-16Z" fill="#ffd96b" />
      <path d="M-49-208V-174M-64-191H-34M-1-208V-174M-16-191H14" strokeWidth={3.5} />
      <path d="M-66-150H-32V-118H-66Z" fill="#7fb6c9" />
      <path d="M-74-112H-24V-104H-74Z" fill="#fbf6ea" strokeWidth={4} />
      <path d="M-66-104V-116M-50-104V-116M-34-104V-116" strokeWidth={3.5} />
      <path d="M-60-24V-68C-60-90-24-90-24-68V-24Z" fill="#3f7f6e" />
      <circle cx="-32" cy="-46" r="4" fill="#f2c14b" strokeWidth={2.5} />
      <path d="M4-150H30M4-130H30M8-110L40-96M34-88L66-80" stroke="#fbf6ea" strokeWidth={7} />
      <path d="M70-60h28v20H70Z" fill="#ffd96b" strokeWidth={4} />
    </>
  ),
  bath: (
    <>
      <path d="M-124-46L-148-6M124-46L148-6" strokeWidth={0} />
      <path d="M-96-98L-146-14M70-98L128-14" strokeWidth={16} />
      <path d="M-96-98L-140-24M70-98L122-24" stroke="#c98a45" strokeWidth={8} />
      <path d="M-134-40L-152 2H-128L-122-34ZM118-40L142 2H118L108-34Z" fill="#c98a45" />
      <path d="M-132-124H132C132-60 104-26 60-26H-60C-104-26-132-60-132-124Z" fill="#fbf6ea" />
      <path d="M-142-134H142V-114H-142Z" fill="#e4dcc8" />
      <path d="M-70-26L-84 0H-56L-48-26ZM70-26L84 0H56L48-26Z" fill="#e8b04a" />
      <path d="M0-134V-262" strokeWidth={11} />
      <path d="M6-254C60-246 76-206 82-162H6Z" fill="#d8573f" />
      <path d="M-4-246C-40-226-58-196-62-162H-4Z" fill="#fbf6ea" />
      <path d="M-50-184H-6" stroke="#5fa6cf" strokeWidth={9} />
      <path d="M-116-134C-120-160-98-166-90-158C-92-180-62-186-58-166C-54-156-60-150-64-148C-50-146-42-140-44-134Z" fill="#f6cf45" />
      <path d="M-58-168L-40-164L-56-156Z" fill="#f08a3c" strokeWidth={4} />
      <circle cx="-72" cy="-168" r="3.5" fill={TR_INK} strokeWidth={0} />
      <path d="M-94-178h32l-4-14h-24Z" fill="#3b4a6b" strokeWidth={4} />
      <path d="M96-74c-12 0-12-16 0-16s12 16 0 16v26M82-58c4 14 24 14 28 0" fill="none" strokeWidth={6} />
    </>
  ),
  cheese: (
    <>
      <path d="M-20-190L-62-262M14-190L66-256" strokeWidth={7} />
      <circle cx="-62" cy="-262" r="8" fill="#d8573f" />
      <circle cx="66" cy="-256" r="8" fill="#d8573f" />
      <path d="M-136-150L40-200L136-150V-14H-136Z" fill="#f4b942" />
      <path d="M-136-150L40-200L136-150Z" fill="#ffd76e" />
      <path d="M-112-126H36V-36H-112Z" fill="#33424f" />
      <path d="M-102-112c30 12 30-12 60 0s30-12 66 0M-102-92c30 12 30-12 60 0s30-12 66 0M-102-72c30 12 30-12 60 0s30-12 66 0M-102-52c30 12 30-12 60 0s30-12 66 0" className="tr-flicker" fill="none" stroke="#9fd6e0" strokeWidth={5} />
      <circle cx="82" cy="-108" r="17" fill="#d99a22" />
      <circle cx="108" cy="-66" r="11" fill="#d99a22" />
      <circle cx="68" cy="-52" r="13" fill="#d99a22" />
      <ellipse cx="50" cy="-166" rx="20" ry="8" fill="#d99a22" />
      <path d="M-112-12V2M112-12V2" strokeWidth={14} />
      <path d="M96-14C96-34 128-38 134-18L140-14Z" fill="#a9a3b5" strokeWidth={4} />
      <circle cx="106" cy="-32" r="7" fill="#f0a3b0" strokeWidth={3} />
    </>
  ),
  egg: (
    <>
      <path d="M-106-120C-116-230-60-262 0-262C60-262 116-230 106-120V-40H-106Z" fill="#8a2f3a" />
      {[[-54, -214], [0, -226], [54, -214], [-72, -166], [72, -166]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={6} fill="#f2c14b" strokeWidth={3.5} />
      ))}
      <path d="M-56-84C-56-150-30-204 0-204C30-204 56-150 56-84C56-50 30-36 0-36C-30-36-56-50-56-84Z" fill="#fbf1dd" />
      <path d="M-30-122Q-20-130-10-122M10-122Q20-130 30-122" fill="none" strokeWidth={5} />
      <path d="M-28-108Q-20-100-12-108M12-108Q20-100 28-108" fill="none" strokeWidth={5} />
      <path d="M-12-84Q0-76 12-84" fill="none" strokeWidth={5} />
      <path d="M-56-182C-30-212 30-212 56-182C30-170-30-170-56-182Z" fill="#3b4a6b" />
      <path d="M-34-196C-30-230 30-230 34-196C10-188-10-188-34-196Z" fill="#3b4a6b" />
      <path d="M-128-92C-130-118-92-122-88-94V-52H88V-94C92-122 130-118 128-92V-18H-128Z" fill="#b5424d" />
      <path d="M-84-52H84V-32H-84Z" fill="#d86a6a" />
      <path d="M-108-18V0M108-18V0" strokeWidth={16} />
    </>
  ),
  mushroom: (
    <>
      <path d="M-34-20C-46-60-34-112-26-138H26C34-112 46-60 34-20C20-8-20-8-34-20Z" fill="#f6e7c8" />
      <path d="M-116-130C-120-206-66-248 0-248C66-248 120-206 116-130C80-112-80-112-116-130Z" fill="#a5512f" />
      <path d="M-116-130C-80-112 80-112 116-130C90-142-90-142-116-130Z" fill="#ffe58a" />
      <path d="M-110-108L-132-20H132L110-108C70-98-70-98-110-108Z" fill="#ffe58a" strokeWidth={0} opacity={0.35} />
      <Shine d="M-86-168C-78-196-58-216-34-224" w={10} />
      <circle cx="40" cy="-196" r="12" fill="#c97a52" strokeWidth={0} />
      <circle cx="66" cy="-164" r="8" fill="#c97a52" strokeWidth={0} />
      <path d="M64-122V-70" strokeWidth={4} />
      <circle cx="64" cy="-64" r="8" fill="#d8573f" strokeWidth={4} />
      <Eye x={-13} y={-84} r={8} dx={0} dy={3} />
      <Eye x={13} y={-84} r={8} dx={0} dy={3} />
      <circle cx="-13" cy="-84" r="13" fill="none" strokeWidth={4} />
      <circle cx="13" cy="-84" r="13" fill="none" strokeWidth={4} />
      <path d="M-46-52L0-40L46-52V-16L0-6L-46-16Z" fill="#4f8fb8" />
      <path d="M0-40V-6" strokeWidth={4} />
      <path d="M-34 0C-60 6-90-14-112 0" fill="none" strokeWidth={7} />
    </>
  ),
  fork: (
    <>
      <path d="M-14-120C-14-90-20-40-22-14C-22 4 22 4 22-14C20-40 14-90 14-120Z" fill="#c6d0d8" />
      <path d="M-58-250C-70-250-70-240-66-230C-62-200-44-190-40-176C-60-160-46-124 0-118C46-124 60-160 40-176C44-190 62-200 66-230C70-240 70-250 58-250C50-250 48-240 48-232C44-214 34-206 26-200C26-216 24-234 22-246C20-256 8-256 8-246V-204H-8V-246C-8-256-20-256-22-246C-24-234-26-216-26-200C-34-206-44-214-48-232C-48-240-50-250-58-250Z" fill="#c6d0d8" />
      <path d="M-44-192H44V-172H-44Z" fill="#c93f3a" />
      <path d="M0-182C-30-222-78-206-74-182C-78-158-30-144 0-182C30-222 78-206 74-182C78-158 30-144 0-182Z" fill="#d8573f" />
      <circle cx="0" cy="-182" r="12" fill="#f2c14b" />
      <path d="M-8-168L-30-124L-14-128L-6-114L6-164Z" fill="#d8573f" />
      <Shine d="M-10-100C-12-74-14-48-14-28" />
      <path d="M-92-70C-104-92-72-104-66-84C-52-100-30-82-46-66L-70-44ZM92-70C104-92 72-104 66-84C52-100 30-82 46-66L70-44Z" fill="#f0a3b0" strokeWidth={4} />
    </>
  ),
  sock: (
    <>
      <path d="M-128-44H128C112-10 76 0 44 0H-50C-86 0-116-14-128-44Z" fill="#a5643a" />
      <path d="M-108-26H108" stroke="#7d4627" strokeWidth={5} />
      <path d="M-6-44V-262" strokeWidth={13} />
      <path d="M-6-258L-54-244L-6-228Z" fill="#d8573f" />
      <path d="M8-250H74V-164C74-148 92-142 112-134C138-122 132-84 102-84H46C20-84 8-100 8-122Z" fill="#e9e2cf" />
      <path d="M8-250H74V-228H8Z" fill="#4f8fb8" />
      <path d="M8-204H74M8-184H74" stroke="#c93f3a" strokeWidth={9} />
      <path d="M96-134C138-124 132-84 102-84C90-96 88-120 96-134Z" fill="#4f8fb8" />
      <path d="M24-116c12-10 26 0 22 12s-26 8-22-12Z" fill="#6b5f7d" strokeWidth={4} />
      <path d="M20-124l-6-6M50-116l8-4M46-94l6 6" strokeWidth={4} />
      <path d="M-34-66c-16-6-14-26 2-28M-66-60c-10-4-10-18 0-20" fill="none" stroke="#6f9a4b" strokeWidth={6} />
      <circle cx="-74" cy="-26" r="0" />
      <path d="M-120-52c-10-20 10-20 0-42s10-20 0-38" className="tr-rise" fill="none" stroke="#7fae58" strokeWidth={7} />
    </>
  ),
  bulb: (
    <>
      <path d="M-84-222H84V-196C104-184 110-170 110-150V-30C110-10 98 0 78 0H-78C-98 0-110-10-110-30V-150C-110-170-104-184-84-196Z" fill="#cfe6df" />
      <path d="M-102-160C-60-170-30-152 10-160S80-152 102-160V-32C102-14 92-8 78-8H-78C-92-8-102-14-102-32Z" fill="#b9d98a" strokeWidth={0} opacity={0.7} />
      <path d="M-92-250H92V-216H-92Z" fill="#e8b04a" />
      <path d="M-70-250V-218M-46-250V-218M-22-250V-218M2-250V-218M26-250V-218M50-250V-218M74-250V-218" strokeWidth={3.5} />
      <path d="M-50-104C-50-150 50-150 50-104C50-80 26-72 24-50H-24C-26-72-50-80-50-104Z" fill="#fff0a8" className="tr-glow" />
      <path d="M-22-50H22V-24H-22Z" fill="#aab6c2" />
      <path d="M-22-40H22M-22-32H22" strokeWidth={3.5} />
      <path d="M-14-56L-20-96L-6-84L6-100L18-84L14-56" fill="none" stroke="#d8573f" strokeWidth={5} />
      <path d="M78-20C70-60 86-90 76-130M78-100l14-14M76-116l-12-14M80-76l-14-10M78-60l14-12" fill="none" stroke="#3d7f4a" strokeWidth={6} />
      <circle cx="-76" cy="-40" r="9" fill="#5a3f6b" strokeWidth={3.5} />
      <circle cx="-62" cy="-22" r="9" fill="#5a3f6b" strokeWidth={3.5} />
      <Shine d="M-90-60V-150" w={9} />
    </>
  ),
  broom: (
    <>
      <path d="M44-262L10-120" strokeWidth={21} />
      <path d="M44-262L10-120" stroke="#c98a45" strokeWidth={12} />
      <path d="M-30-128C-60-90-86-40-92-4C-60 6 60 6 88-4C82-44 64-96 44-130Z" fill="#e8b85a" />
      <path d="M-64-8C-58-40-44-80-22-112M-32-4C-30-40-20-80-6-114M6-2C6-40 6-80 8-114M44-4C40-40 30-84 22-114M70-8C64-44 50-86 36-114" fill="none" stroke="#b5842c" strokeWidth={5} />
      <path d="M-40-116C-64-150-24-186 12-182C52-180 74-148 52-116C24-100-14-100-40-116Z" fill="#d8573f" />
      <path d="M-26-120C-36-146-6-164 12-162C36-160 48-140 38-118C20-108-8-108-26-120Z" fill="#f0cfa0" />
      <path d="M-4-104L-32-74L-10-80L2-60L16-82L36-74L16-104Z" fill="#d8573f" />
      <circle cx="-6" cy="-138" r="13" fill="#dff0f4" strokeWidth={5} />
      <circle cx="26" cy="-138" r="13" fill="#dff0f4" strokeWidth={5} />
      <path d="M7-138H13" strokeWidth={5} />
      <circle cx="-5" cy="-136" r="4" fill={TR_INK} strokeWidth={0} />
      <circle cx="25" cy="-136" r="4" fill={TR_INK} strokeWidth={0} />
      <path d="M0-118Q10-112 20-118" fill="none" strokeWidth={4} />
      <circle cx="-30" cy="-164" r="6" fill="#fbf6ea" strokeWidth={0} />
      <circle cx="4" cy="-174" r="6" fill="#fbf6ea" strokeWidth={0} />
      <circle cx="40" cy="-164" r="6" fill="#fbf6ea" strokeWidth={0} />
    </>
  ),
};

/** Сам малюнок — для вставки в більшу сцену */
export const ExhibitArt = ({ id }: { id: string }) => (
  <g stroke={TR_INK} strokeWidth={5.5} strokeLinejoin="round" strokeLinecap="round">
    {ART[id]}
  </g>
);

export function Exhibit({ id, className = "" }: { id: string; className?: string }) {
  return (
    <svg viewBox="-160 -325 320 335" className={className} aria-hidden>
      <ExhibitArt id={id} />
    </svg>
  );
}
export const EXHIBIT_IDS = Object.keys(ART);
