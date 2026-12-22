/** Актори реклами: 320×420, стоять на лінії y=420. Кожен уміє страждати й нестямно радіти */
import type { ReactNode } from "react";
import type { AdActorId } from "@vechirka/shared";

export type Mood = "sad" | "wow" | "happy";
const K = "#20141a";
const S = { stroke: K, strokeWidth: 7, strokeLinejoin: "round", strokeLinecap: "round" } as const;

interface Look {
  skin: string;
  body: string;
  /** Де очі й рот: центр обличчя */
  face: [number, number];
  behind?: ReactNode;
  torso?: ReactNode;
  head: ReactNode;
  over?: ReactNode;
  eyes?: "screen";
}

const LOOKS: Record<AdActorId, Look> = {
  granny: {
    skin: "#f3c6a5",
    body: "#8a4f9e",
    face: [160, 128],
    head: (
      <>
        <path d="M66 118C58 34 262 34 254 118 262 186 226 214 160 214S58 186 66 118Z" fill="#d8344a" {...S} />
        <ellipse cx={160} cy={130} rx={70} ry={68} fill="#f3c6a5" {...S} />
        <path d="M96 98C120 66 200 66 224 98 200 88 120 88 96 98Z" fill="#e8e6ea" {...S} strokeWidth={5} />
        <g fill="#ffd34d">
          <circle cx={92} cy={76} r={9} />
          <circle cx={160} cy={52} r={9} />
          <circle cx={228} cy={76} r={9} />
        </g>
      </>
    ),
    torso: (
      <>
        <path d="M118 210L160 250 202 210 214 236 160 276 106 236Z" fill="#d8344a" {...S} />
        <path d="M108 316H212V400H108Z" fill="#f6efe2" {...S} />
        <path d="M120 340H200" stroke="#d8344a" strokeWidth={8} strokeDasharray="10 12" />
      </>
    ),
  },
  boss: {
    skin: "#e9b48f",
    body: "#2f3d57",
    face: [160, 130],
    head: (
      <>
        <path d="M92 92C92 40 228 40 228 92V150C228 206 92 206 92 150Z" fill="#e9b48f" {...S} />
        <path d="M88 104C84 30 236 26 232 104 220 80 206 74 160 78 116 74 100 82 88 104Z" fill="#3b2a22" {...S} />
      </>
    ),
    torso: (
      <>
        <path d="M128 204L160 244 192 204 178 400H142Z" fill="#fff" {...S} strokeWidth={5} />
        <path d="M150 232H170L180 330 160 356 140 330Z" fill="#d8344a" {...S} strokeWidth={5} />
      </>
    ),
  },
  cat: {
    skin: "#f09a3e",
    body: "#f09a3e",
    face: [160, 136],
    behind: <path d="M246 380C330 370 312 280 288 262" fill="none" stroke={K} strokeWidth={34} strokeLinecap="round" />,
    head: (
      <>
        <path d="M78 122L74 34 126 70H194L246 34 242 122C250 190 214 212 160 212S70 190 78 122Z" fill="#f09a3e" {...S} />
        <path d="M146 72V100M160 68V104M174 72V100" stroke="#a85a14" strokeWidth={8} strokeLinecap="round" />
        <ellipse cx={160} cy={168} rx={44} ry={30} fill="#ffe9cf" />
        <path d="M70 156L30 148M70 170L30 176M250 156L290 148M250 170L290 176" stroke={K} strokeWidth={4} strokeLinecap="round" />
      </>
    ),
    torso: (
      <>
        <ellipse cx={160} cy={330} rx={52} ry={66} fill="#ffe9cf" />
        <path d="M160 226L118 206V248ZM160 226L202 206V248Z" fill="#3a6fd8" {...S} />
      </>
    ),
  },
  alien: {
    skin: "#8ed16a",
    body: "#c9ced8",
    face: [160, 122],
    head: (
      <>
        <path d="M112 50L96 12M208 50L224 12" {...S} fill="none" />
        <circle cx={95} cy={14} r={11} fill="#ff5fa2" {...S} strokeWidth={5} />
        <circle cx={225} cy={14} r={11} fill="#ff5fa2" {...S} strokeWidth={5} />
        <path d="M58 104C58 20 262 20 262 104 262 160 200 214 160 214S58 160 58 104Z" fill="#8ed16a" {...S} />
      </>
    ),
    torso: (
      <>
        <path d="M160 226V400" stroke={K} strokeWidth={5} />
        <circle cx={128} cy={290} r={15} fill="#ff5fa2" {...S} strokeWidth={5} />
        <circle cx={128} cy={334} r={15} fill="#ffd34d" {...S} strokeWidth={5} />
      </>
    ),
  },
  bear: {
    skin: "#8d5a35",
    body: "#8d5a35",
    face: [160, 128],
    head: (
      <>
        <circle cx={88} cy={66} r={32} fill="#8d5a35" {...S} />
        <circle cx={232} cy={66} r={32} fill="#8d5a35" {...S} />
        <ellipse cx={160} cy={128} rx={96} ry={86} fill="#8d5a35" {...S} />
        <ellipse cx={160} cy={164} rx={50} ry={36} fill="#dcb48a" />
        <ellipse cx={160} cy={144} rx={15} ry={10} fill={K} />
      </>
    ),
    torso: (
      <>
        <path d="M78 262C100 236 220 236 242 262L250 400H70Z" fill="#d8344a" {...S} />
        <path d="M74 300H246M71 344H249" stroke="#fff" strokeWidth={14} />
      </>
    ),
  },
  knight: {
    skin: "#b9c3cf",
    body: "#9aa6b5",
    face: [160, 134],
    head: (
      <>
        <path d="M160 44C140 0 210-14 236 18 210 14 190 22 178 46Z" fill="#d8344a" {...S} />
        <path d="M82 110C82 28 238 28 238 110V196L160 222 82 196Z" fill="#b9c3cf" {...S} />
        <path d="M100 98H220V178L160 196 100 178Z" fill="#f3c6a5" {...S} strokeWidth={5} />
        <path d="M82 84H238" {...S} fill="none" />
      </>
    ),
    torso: (
      <>
        <path d="M112 232H208V318C208 352 160 374 160 374S112 352 112 318Z" fill="#3a6fd8" {...S} />
        <path d="M160 236V368M114 288H206" stroke="#ffd34d" strokeWidth={13} />
      </>
    ),
  },
  robot: {
    skin: "#5fc3c9",
    body: "#4b9aa6",
    face: [160, 126],
    eyes: "screen",
    head: (
      <>
        <path d="M160 48V16" {...S} />
        <circle className="ad-blink" cx={160} cy={14} r={12} fill="#ff5a4e" {...S} strokeWidth={5} />
        <rect x={76} y={48} width={168} height={156} rx={24} fill="#5fc3c9" {...S} />
        <rect x={94} y={70} width={132} height={112} rx={14} fill="#10262c" {...S} strokeWidth={5} />
        <path d="M76 104H56V146H76M244 104H264V146H244" fill="#ffd34d" {...S} />
      </>
    ),
    torso: (
      <>
        <rect x={112} y={250} width={96} height={64} rx={10} fill="#10262c" {...S} strokeWidth={5} />
        <path d="M122 284L140 284 150 264 166 302 176 284H198" fill="none" stroke="#7dffb0" strokeWidth={5} />
        <path d="M114 344H206M114 366H206" stroke={K} strokeWidth={6} />
      </>
    ),
  },
  diva: {
    skin: "#f7c9a9",
    body: "#e0287d",
    face: [160, 132],
    behind: <path d="M62 120C44 10 276 10 258 120 270 210 262 280 238 306H82C58 280 50 210 62 120Z" fill="#ffd34d" {...S} />,
    head: (
      <>
        <path d="M94 108C94 62 226 62 226 108V146C226 204 94 204 94 146Z" fill="#f7c9a9" {...S} />
        <path d="M88 120C92 60 150 52 180 66 210 70 230 92 232 122 206 106 176 100 150 84 134 104 110 112 88 120Z" fill="#ffd34d" {...S} />
        <circle cx={92} cy={172} r={10} fill="#7de8ff" {...S} strokeWidth={4} />
        <circle cx={228} cy={172} r={10} fill="#7de8ff" {...S} strokeWidth={4} />
      </>
    ),
    torso: (
      <>
        <path d="M122 214C130 258 190 258 198 214" fill="none" stroke="#fff" strokeWidth={13} strokeDasharray="1 17" strokeLinecap="round" />
        <path d="M112 300L122 312 112 324 102 312ZM204 340L214 352 204 364 194 352ZM160 372L168 382 160 392 152 382Z" fill="#fff" />
      </>
    ),
  },
};

function Face({ at: [x, y], mood, talk, screen }: { at: [number, number]; mood: Mood; talk?: boolean; screen?: boolean }) {
  const ink = screen ? "#7dffb0" : K;
  const dx = screen ? 30 : 34;
  const lineW = { stroke: ink, strokeWidth: 7, strokeLinecap: "round", fill: "none" } as const;
  return (
    <g>
      {/* Очі */}
      {[-1, 1].map((s) =>
        mood === "happy" ? (
          <path key={s} d={`M${x + s * dx - 13} ${y - 6}Q${x + s * dx} ${y - 26} ${x + s * dx + 13} ${y - 6}`} {...lineW} />
        ) : (
          <g key={s}>
            {!screen && <ellipse cx={x + s * dx} cy={y - 10} rx={mood === "wow" ? 19 : 15} ry={mood === "wow" ? 22 : 14} fill="#fff" stroke={ink} strokeWidth={5} />}
            <circle cx={x + s * dx} cy={mood === "wow" ? y - 10 : y - 5} r={screen ? (mood === "wow" ? 15 : 10) : 7} fill={ink} />
          </g>
        ),
      )}
      {/* Брови */}
      {!screen && (
        <path
          d={
            mood === "sad"
              ? `M${x - 52} ${y - 28}L${x - 22} ${y - 42}M${x + 52} ${y - 28}L${x + 22} ${y - 42}`
              : `M${x - 52} ${y - 40}Q${x - 34} ${y - 56} ${x - 18} ${y - 42}M${x + 52} ${y - 40}Q${x + 34} ${y - 56} ${x + 18} ${y - 42}`
          }
          {...lineW}
          strokeWidth={8}
        />
      )}
      {/* Рот */}
      {talk ? (
        <ellipse className="ad-talk" cx={x} cy={y + 38} rx={mood === "sad" ? 15 : 22} ry={15} fill="#7a1226" stroke={ink} strokeWidth={5} />
      ) : mood === "sad" ? (
        <path d={`M${x - 24} ${y + 46}Q${x} ${y + 24} ${x + 24} ${y + 46}`} {...lineW} />
      ) : mood === "wow" ? (
        <ellipse cx={x} cy={y + 40} rx={15} ry={20} fill="#7a1226" stroke={ink} strokeWidth={5} />
      ) : (
        <>
          <path d={`M${x - 32} ${y + 24}H${x + 32}Q${x + 28} ${y + 60} ${x} ${y + 60}T${x - 32} ${y + 24}Z`} fill="#7a1226" stroke={ink} strokeWidth={5} strokeLinejoin="round" />
          {!screen && <path d={`M${x - 26} ${y + 27}H${x + 26}V${y + 36}H${x - 26}Z`} fill="#fff" />}
        </>
      )}
      {mood === "sad" && !screen && (
        <path d={`M${x + 50} ${y + 6}q-9 16 0 21q9-5 0-21Z`} fill="#6cc7ff" stroke={K} strokeWidth={3} />
      )}
    </g>
  );
}

export function Actor({ id, mood, talk }: { id: AdActorId; mood: Mood; talk?: boolean }) {
  const a = LOOKS[id] ?? LOOKS.granny;
  const arm = (d: string, x: number, y: number) => (
    <>
      <path d={d} fill="none" stroke={K} strokeWidth={40} strokeLinecap="round" />
      <path d={d} fill="none" stroke={a.body} strokeWidth={27} strokeLinecap="round" />
      <circle cx={x} cy={y} r={19} fill={a.skin} {...S} />
    </>
  );
  const body = "M92 236C104 210 216 210 228 236L246 420H74Z";
  return (
    <g className={mood === "sad" ? "ad-sigh" : "ad-bob"}>
      {a.behind}
      {a.behind && id === "cat" && <path d="M246 380C330 370 312 280 288 262" fill="none" stroke={a.body} strokeWidth={21} strokeLinecap="round" />}
      {/* Горе — руки висять, радість — руки вгору */}
      {mood === "sad" ? arm("M96 250C62 290 58 330 66 362", 66, 372) : arm("M96 252C48 246 26 204 24 168", 24, 156)}
      {mood === "sad" ? arm("M224 250C258 290 262 330 254 362", 254, 372) : arm("M224 252C272 246 294 204 296 168", 296, 156)}
      <path d={body} fill={a.body} {...S} />
      {a.torso}
      <g transform={mood === "sad" ? "rotate(-4 160 210) translate(0 8)" : undefined}>
        {a.head}
        <Face at={a.face} mood={mood} talk={talk} screen={a.eyes === "screen"} />
        {a.over}
      </g>
    </g>
  );
}

/** Портрет для вибору на телефоні */
export function ActorFace({ id, mood = "happy", size }: { id: AdActorId; mood?: Mood; size: number }) {
  return (
    <svg viewBox="20 -14 280 250" width={size} height={size * 0.9} aria-hidden>
      <Actor id={id} mood={mood} />
    </svg>
  );
}
