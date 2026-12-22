import type { ReactNode } from "react";
import { MAFIA_ROLES, type MafiaRole } from "@vechirka/shared";

/**
 * Портрети ролей: плакатний нуар. Обличчя в тіні капелюха — видно лише контрове світло й очі,
 * тож на картці може бути хто завгодно. shadow — самий силует (для місяця й «сплячих» карток).
 */

interface Tone {
  /** Тло картки */
  bg: string;
  bg2: string;
  /** Контрове світло */
  rim: string;
  coat: string;
  coat2: string;
  hat: string;
}

export const ROLE_TONES: Record<MafiaRole, Tone> = {
  don: { bg: "#6d1420", bg2: "#2a070e", rim: "#ff8a6b", coat: "#15131c", coat2: "#241f2c", hat: "#1c1a24" },
  goon: { bg: "#7a2a1a", bg2: "#2b0d0a", rim: "#ff9d62", coat: "#221a1c", coat2: "#33262a", hat: "#3a2d2c" },
  editor: { bg: "#7a4414", bg2: "#2c1507", rim: "#ffc06a", coat: "#2b2320", coat2: "#e6dcc4", hat: "#2f6a50" },
  cop: { bg: "#1e4c6b", bg2: "#071b2c", rim: "#9fd6ff", coat: "#a58a5e", coat2: "#866c46", hat: "#8f7550" },
  doctor: { bg: "#1d6460", bg2: "#062524", rim: "#b8fff0", coat: "#dfe7e4", coat2: "#b9c8c6", hat: "#2a2a34" },
  barman: { bg: "#5c2d6b", bg2: "#1d0b28", rim: "#ffb3f0", coat: "#7c2438", coat2: "#efe6d8", hat: "#241a22" },
  watch: { bg: "#3b4a24", bg2: "#12190a", rim: "#ffe08a", coat: "#3a4632", coat2: "#526145", hat: "#2c3626" },
  jester: { bg: "#8a2f62", bg2: "#2c0a28", rim: "#ffe27a", coat: "#d13f4e", coat2: "#2e6fa0", hat: "#d13f4e" },
  citizen: { bg: "#4b5566", bg2: "#141a26", rim: "#ffdcae", coat: "#4d4038", coat2: "#c96a3f", hat: "#7c5b46" },
};

const SKIN = "#1d1418";

/** Голова в тіні: контур світла праворуч, очі-іскри */
function Head({ rim, eyes = true, children }: { rim: string; eyes?: boolean; children?: ReactNode }) {
  return (
    <>
      <path d="M84 146h32v34q-16 14-32 0z" fill="#140d11" />
      <path d="M66 104q0-40 34-40t34 40q0 26-10 40-10 16-24 16t-24-16q-10-14-10-40z" fill={SKIN} />
      <path d="M126 76q10 14 8 34-1 22-11 35-7 11-16 14 16-14 19-40 2-24 0-43z" fill={rim} opacity={0.75} />
      {eyes && (
        <g fill={rim}>
          <path d="M80 112q8-7 15 0-8 3-15 0zM106 112q8-7 15 0-8 3-15 0z" />
        </g>
      )}
      {children}
    </>
  );
}

const Shoulders = ({ t }: { t: Tone }) => (
  <>
    <path d="M12 250q2-54 40-66l34-12h28l34 12q38 12 40 66z" fill={t.coat} />
    <path d="M148 184q38 12 40 66h-9q-2-44-31-66z" fill={t.rim} opacity={0.6} />
  </>
);

const FIGURES: Record<MafiaRole, (t: Tone) => ReactNode> = {
  don: (t) => (
    <>
      <Shoulders t={t} />
      <path d="M84 176l16 60 16-60-16 10z" fill="#e8dfd0" />
      <path d="M96 190h8l5 44-9 12-9-12z" fill="#a3202c" />
      <path d="M84 172l-26 14 30 58 12-8zM116 172l26 14-30 58-12-8z" fill={t.coat2} stroke="#0c0a10" strokeWidth={2} />
      {/* троянда */}
      <g transform="translate(64 208)">
        <circle r="10" fill="#c81e32" />
        <path d="M-5 -2q5-6 10 0-2 7-6 5-5-1-2-5" fill="none" stroke="#5c0913" strokeWidth={2.4} />
        <path d="M4 9l12 7-13 1z" fill="#2f6a3c" />
      </g>
      <Head rim={t.rim} />
      {/* капелюх з широкими крисами */}
      <path d="M62 78q-2-46 20-50 10-2 18 5 8-7 18-5 22 4 20 50z" fill={t.hat} />
      <path d="M61 78q39 12 78 0l-1-15q-38 10-76 0z" fill="#a3202c" />
      <path d="M34 90q8-14 28-13 38 10 76 0 22-2 30 11-30 18-68 17-40 0-66-15z" fill={t.hat} />
      <path d="M138 77q22-2 30 11-22 13-48 16 26-9 18-27z" fill={t.rim} opacity={0.55} />
      {/* сигара й дим */}
      <path d="M104 138l28 9-2 7-28-8z" fill="#7a4a26" />
      <circle cx="133" cy="151" r="5" fill="#ff7a2e" />
      <path d="M138 146q14-12 4-26t8-30q8-12 0-24" fill="none" stroke="#e9dfd2" strokeWidth={5} strokeLinecap="round" opacity={0.35} />
    </>
  ),
  goon: (t) => (
    <>
      <Shoulders t={t} />
      <path d="M62 178l38 20 38-20 8 34-46 26-46-26z" fill={t.coat2} stroke="#120b0c" strokeWidth={2} />
      <Head rim={t.rim} />
      <path d="M62 86q-4-40 36-42 42-2 42 40z" fill={t.hat} />
      <path d="M58 92q-2-12 10-14 40-8 72 2 14 6 12 16-46-14-94-4z" fill="#241a1b" />
      <path d="M100 44l4 38M80 50l-8 34M122 50l12 32" stroke="#241a1b" strokeWidth={2.500} fill="none" />
      <path d="M108 139l26-8" stroke="#e8c98a" strokeWidth={4} strokeLinecap="round" />
      <path d="M76 124l10 4M78 130l8 3" stroke={t.rim} strokeWidth={2.500} opacity={0.7} />
      {/* підкинута монета */}
      <circle cx="164" cy="150" r="12" fill="#e7b63e" stroke="#7a4d10" strokeWidth={3} />
      <path d="M164 143v14M160 146q8-3 8 3t-8 4" stroke="#7a4d10" strokeWidth={2.400} fill="none" />
    </>
  ),
  editor: (t) => (
    <>
      <Shoulders t={t} />
      <path d="M80 174l20 72 20-72-20 12z" fill={t.coat2} />
      <path d="M100 190l-14-9v20zM100 190l14-9v20z" fill="#b0402c" />
      <Head rim={t.rim} eyes={false}>
        <g fill="#fff6da" stroke="#0d0a0b" strokeWidth={3.500}>
          <circle cx="84" cy="112" r="13" />
          <circle cx="116" cy="112" r="13" />
          <path d="M97 110q3-4 6 0" fill="none" />
        </g>
        <path d="M78 108l8-5M110 108l8-5" stroke={t.bg} strokeWidth={3} opacity={0.7} />
      </Head>
      <path d="M68 78q4-26 32-26t32 26q-32-8-64 0z" fill="#3a2a20" />
      {/* козирок від лампи */}
      <path d="M52 92q8-20 48-20t48 20q-48-10-96 0z" fill={t.hat} opacity={0.95} />
      <path d="M62 80q38-10 76 0" stroke="#12241b" strokeWidth={5} fill="none" />
      <path d="M130 86l26-20 5 5-24 22z" fill="#e8b23f" />
      <path d="M156 66l9-3-4 8z" fill="#201612" />
      {/* газета */}
      <g transform="rotate(-9 60 218)">
        <path d="M14 192h84v58H14z" fill="#efe5cb" stroke="#1a1210" strokeWidth={3} />
        <path d="M20 200h72" stroke="#1a1210" strokeWidth={7} />
        <path d="M20 212h32M20 219h32M20 226h32M20 233h32M60 238h32" stroke="#1a1210" strokeWidth={2.500} opacity={0.6} />
        <path d="M60 210h32v22H60z" fill="#a3271f" />
      </g>
    </>
  ),
  cop: (t) => (
    <>
      <Shoulders t={t} />
      <path d="M84 176l16 58 16-58-16 10z" fill="#e9e2d0" />
      <path d="M96 190h8l4 40-8 10-8-10z" fill="#24445c" />
      <path d="M88 170l-40 4 16 40 26 24 10-26zM112 170l40 4-16 40-26 24-10-26z" fill={t.coat2} stroke="#1b140c" strokeWidth={2.500} />
      <Head rim={t.rim} />
      <path d="M64 80q0-42 20-46 9-1 16 5 7-6 16-5 20 4 20 46z" fill={t.hat} />
      <path d="M63 80q37 11 74 0l-1-13q-36 9-72 0z" fill="#2c2318" />
      <path d="M42 92q6-13 22-13 36 10 72 0 16 0 22 12-26 15-58 15-36 0-58-14z" fill={t.hat} />
      <path d="M136 79q16 0 22 12-18 10-40 13 22-8 18-25z" fill={t.rim} opacity={0.6} />
      {/* значок */}
      <path d="M60 210l4 8 9 1-6 6 1 9-8-4-8 4 1-9-6-6 9-1z" fill="#ffd45a" stroke="#5c430c" strokeWidth={2} />
      {/* лупа */}
      <g transform="rotate(24 156 190)">
        <path d="M151 196h10v44h-10z" fill="#5a3318" stroke="#160d06" strokeWidth={2.500} />
        <circle cx="156" cy="176" r="24" fill="#d9f1ff" opacity={0.35} />
        <circle cx="156" cy="176" r="24" fill="none" stroke="#e6c25a" strokeWidth={6} />
        <path d="M142 168q6-10 17-9" stroke="#fff" strokeWidth={4} fill="none" strokeLinecap="round" />
      </g>
    </>
  ),
  doctor: (t) => (
    <>
      <Shoulders t={t} />
      <path d="M84 174l16 40 16-40-16 10z" fill="#5a8f92" />
      <path d="M84 172l-28 14 30 60h14v-30zM116 172l28 14-30 60h-14v-30z" fill={t.coat2} stroke="#1b2c2c" strokeWidth={2.500} />
      <path d="M74 180q-6 44 18 48M126 180q6 40-12 46" fill="none" stroke="#22303a" strokeWidth={5} />
      <circle cx="112" cy="230" r="9" fill="#cfd9dc" stroke="#22303a" strokeWidth={4} />
      <Head rim={t.rim}>
        <path d="M70 124q30 14 60 0l-4 24q-12 14-26 14t-26-14z" fill="#e4efec" />
        <path d="M74 134q26 10 52 0M76 144q24 9 48 0" stroke="#9db5b2" strokeWidth={2.500} fill="none" />
      </Head>
      <path d="M62 100q-6-52 38-54 44 2 38 54-4-24-14-28-28 8-48 0-10 6-14 28z" fill={t.hat} />
      {/* лобний рефлектор */}
      <path d="M62 84q38-12 76 0" stroke="#4a5560" strokeWidth={6} fill="none" />
      <circle cx="112" cy="70" r="16" fill="#e8f7f5" stroke="#4a5560" strokeWidth={4} />
      <circle cx="112" cy="70" r="5" fill="#26313a" />
      <path d="M38 204h8v8h8v8h-8v8h-8v-8h-8v-8h8z" fill="#c9303a" />
    </>
  ),
  barman: (t) => (
    <>
      <path d="M12 250q2-54 40-66l34-12h28l34 12q38 12 40 66z" fill={t.coat2} />
      <path d="M58 182l28-10 14 26 14-26 28 10 6 68H52z" fill={t.coat} />
      <path d="M86 172l14 40 14-40-14 10z" fill={t.coat2} />
      <path d="M100 184l-22-12v26zM100 184l22-12v26z" fill="#15101a" />
      <circle cx="100" cy="185" r="6" fill="#34283c" />
      <path d="M148 184q38 12 40 66h-9q-2-44-31-66z" fill={t.rim} opacity={0.6} />
      <Head rim={t.rim}>
        <path d="M84 134q8-8 16 0 8-8 16 0 6 4 10-2-4 14-16 9-6-2-10-4-4 2-10 4-12 5-16-9 4 6 10 2z" fill="#0b070a" />
      </Head>
      <path d="M64 104q-6-54 40-56 40 0 33 54-2-20-12-26-26 0-46-14-10 12-15 42z" fill={t.hat} />
      <path d="M80 60q18-10 40-2" stroke={t.rim} strokeWidth={4} fill="none" opacity={0.6} strokeLinecap="round" />
      {/* шейкер */}
      <g transform="rotate(18 164 170)">
        <path d="M146 160h36l-5 60h-26z" fill="#c9d2dc" stroke="#1b1420" strokeWidth={3} />
        <path d="M148 160q2-24 16-24t16 24z" fill="#e8eef4" stroke="#1b1420" strokeWidth={3} />
        <path d="M158 128h12v10h-12z" fill="#c9d2dc" stroke="#1b1420" strokeWidth={3} />
        <path d="M154 168l3 44" stroke="#fff" strokeWidth={4} opacity={0.8} />
      </g>
    </>
  ),
  watch: (t) => (
    <>
      <Shoulders t={t} />
      <path d="M96 176h8v74h-8z" fill="#20281a" />
      <g fill="#e2b94c">
        <circle cx="86" cy="202" r="4.500" />
        <circle cx="86" cy="226" r="4.500" />
        <circle cx="114" cy="202" r="4.500" />
        <circle cx="114" cy="226" r="4.500" />
      </g>
      <path d="M62 180l38 14 38-14-4 16-34 12-34-12z" fill={t.coat2} />
      <Head rim={t.rim}>
        <path d="M76 132q24-10 48 0l2 18q-10 20-26 20t-26-20z" fill="#6a6258" opacity={0.9} />
      </Head>
      <path d="M66 80V52q34-12 68 0v28q-34-9-68 0z" fill={t.hat} />
      <path d="M60 90q8-14 40-14t40 14q-40 8-80 0z" fill="#11160d" />
      <path d="M66 70q34-9 68 0" stroke="#e2b94c" strokeWidth={4} fill="none" />
      <path d="M100 48l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#e2b94c" />
      {/* ліхтар */}
      <circle cx="36" cy="164" r="44" fill="#ffd96a" opacity={0.22} />
      <circle cx="36" cy="164" r="26" fill="#ffe9a0" opacity={0.4} />
      <path d="M22 144h28v40H22z" fill="#fff2b8" stroke="#1a1d12" strokeWidth={4} />
      <path d="M18 144l18-16 18 16zM18 184h36v7H18z" fill="#2a2f1e" />
      <path d="M36 128q-10-18 0-20t0 20M36 144v40" stroke="#1a1d12" strokeWidth={3} fill="none" />
      <path d="M36 176q-8-8 0-20 8 12 0 20z" fill="#ff9a2e" />
    </>
  ),
  jester: (t) => (
    <>
      <path d="M12 250q2-54 40-66l34-12h14v78z" fill={t.coat} />
      <path d="M188 250q-2-54-40-66l-34-12h-14v78z" fill={t.coat2} />
      <path d="M46 186l14 26 12-22 12 28 16-26 16 26 12-28 12 22 14-26-26-14H72z" fill="#f4e6c4" stroke="#2b1024" strokeWidth={2.500} />
      <Head rim={t.rim}>
        <path d="M74 130q26 30 52 0-6 28-26 28t-26-28z" fill="#ffe9c4" />
        <path d="M84 139l3 12M95 143v13M106 143v13M116 139l-3 12" stroke="#2b1024" strokeWidth={2} />
        <path d="M87 100v24M113 100v24" stroke={t.rim} strokeWidth={3} opacity={0.8} />
      </Head>
      <path d="M62 94q-6-34 38-34v30q-20-4-38 4z" fill={t.hat} />
      <path d="M138 94q6-34-38-34v30q20-4 38 4z" fill={t.coat2} />
      <path d="M66 80Q40 40 18 66q12 2 14 22 14-16 34-8z" fill={t.coat2} />
      <path d="M134 80q26-40 48-14-12 2-14 22-14-16-34-8z" fill={t.hat} />
      <path d="M80 66q0-44 28-50-2 14 14 26-6 12-2 26-20-8-40-2z" fill="#e6b73e" />
      <g fill="#ffe27a" stroke="#6b4408" strokeWidth={2.500}>
        <circle cx="18" cy="70" r="8" />
        <circle cx="182" cy="70" r="8" />
        <circle cx="110" cy="16" r="8" />
      </g>
    </>
  ),
  citizen: (t) => (
    <>
      <Shoulders t={t} />
      <path d="M100 186v64" stroke="#2a211c" strokeWidth={4} />
      <circle cx="110" cy="214" r="4" fill="#d9c6a4" />
      <circle cx="110" cy="236" r="4" fill="#d9c6a4" />
      <Head rim={t.rim} />
      <path d="M62 146q38 26 76 0l8 22q-46 28-92 0z" fill={t.coat2} />
      <path d="M118 164l22-4 6 56-22 4z" fill={t.coat2} stroke="#5c2a14" strokeWidth={2.500} />
      <path d="M126 176l18-3M128 192l18-3M124 220l2 8M132 219l2 8M140 218l2 8" stroke="#ffe0b8" strokeWidth={3} />
      <path d="M58 90q-12-40 40-46 54-2 48 34-4 12-20 12-34-8-68 0z" fill={t.hat} />
      <path d="M98 44q2-10 8-10" stroke={t.hat} strokeWidth={6} strokeLinecap="round" fill="none" />
      <path d="M60 90q40-12 78-2" stroke="#3a281e" strokeWidth={6} fill="none" />
      <path d="M140 58q10 10 6 22" stroke={t.rim} strokeWidth={4} fill="none" opacity={0.7} />
      {/* свічка в руці */}
      <circle cx="40" cy="190" r="30" fill="#ffd28a" opacity={0.28} />
      <path d="M34 200h12v34H34z" fill="#f3e6c4" />
      <path d="M40 200q-9-9 0-22 9 13 0 22z" fill="#ff9f3a" />
      <path d="M26 234h28v8H26z" fill="#b98a3a" />
    </>
  ),
};

export function RoleArt({ role, shadow = false, className = "", style }: { role: MafiaRole; shadow?: boolean; className?: string; style?: React.CSSProperties }) {
  const t = ROLE_TONES[role];
  if (shadow)
    return (
      <svg viewBox="0 0 200 250" className={`mf-shadow ${className}`} style={style} aria-hidden>
        {FIGURES[role](t)}
      </svg>
    );
  const id = `mf-${role}`;
  return (
    <svg viewBox="0 0 200 250" preserveAspectRatio="xMidYMid slice" className={className} style={style} role="img" aria-label={MAFIA_ROLES[role].title}>
      <defs>
        <radialGradient id={id} cx="60%" cy="34%" r="80%">
          <stop offset="0" stopColor={t.bg} />
          <stop offset="1" stopColor={t.bg2} />
        </radialGradient>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.6" stopColor={t.bg2} stopOpacity="0" />
          <stop offset="1" stopColor={t.bg2} stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <rect width="200" height="250" fill={`url(#${id})`} />
      {/* світло крізь жалюзі */}
      <g fill={t.rim} opacity={0.17}>
        {Array.from({ length: 9 }, (_, i) => (
          <path key={i} d={`M-10 ${18 + i * 27}L210 ${-10 + i * 27}v12L-10 ${30 + i * 27}z`} />
        ))}
      </g>
      {FIGURES[role](t)}
      <rect width="200" height="250" fill={`url(#${id}-f)`} />
    </svg>
  );
}

/** Сорочка картки: ромби й літера М під капелюхом */
export function CardBack({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 250" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs>
        <pattern id="mf-back" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="22" height="22" fill="#4d1019" />
          <rect width="11" height="11" fill="#611723" />
          <rect x="11" y="11" width="11" height="11" fill="#611723" />
        </pattern>
      </defs>
      <rect width="200" height="250" fill="#2a070e" />
      <rect x="10" y="10" width="180" height="230" rx="8" fill="url(#mf-back)" stroke="#d9b46a" strokeWidth="2.500" />
      <circle cx="100" cy="125" r="52" fill="#2a070e" stroke="#d9b46a" strokeWidth="3" />
      <g fill="#e9cf94">
        <path d="M72 118q-1-28 14-30 7-1 14 4 7-5 14-4 15 2 14 30z" />
        <path d="M54 126q6-9 18-9 28 8 56 0 12 0 18 8-20 12-46 12-28 0-46-11z" />
      </g>
      <path d="M78 146q8-6 15 0-8 4-15 0zM107 146q8-6 15 0-8 4-15 0z" fill="#ff8a6b" />
    </svg>
  );
}
