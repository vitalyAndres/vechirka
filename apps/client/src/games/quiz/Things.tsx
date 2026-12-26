/** Дрібні малюнки «Бліц-квізу»: речі, які несе вітер, і значки фішечок. Усе — в одному полі 100×100 */
import type { ReactNode } from "react";
import type { QuizTwist } from "@vechirka/shared";

const INK = "#14102a";

function Cat({ twin }: { twin: boolean }) {
  const c = twin ? "#8f93a8" : "#2b2440";
  return (
    <g>
      <path d="M74 66q20-4 18-26-1-10-8-8 2 18-14 20z" fill={c} />
      <path d="M22 62q-2-18 14-22l34 4q14 6 12 24-2 14-14 14H36q-12 0-14-20z" fill={c} />
      <path d="M26 78l-10 10M40 82l-4 12M62 82l6 12M76 74l12 8" strokeWidth={7} stroke={INK} />
      <path d="M8 26l4-16 13 8h12l12-9 4 17q2 26-22 26T8 26z" fill={c} />
      <circle cx="22" cy="28" r="5" fill="#ffe14d" />
      <circle cx="40" cy="28" r="5" fill="#ffe14d" />
      <path d="M22 25v6M40 25v6" strokeWidth={2.5} />
      <path d="M27 38q4 5 8 0M4 34l10 2M58 34l-11 2" strokeWidth={2.5} fill="none" />
      {twin && <path d="M30 41q-10 8-16-1 9 2 16-5 7 7 16 5-6 9-16 1z" fill="#fff3dc" strokeWidth={2.5} />}
    </g>
  );
}

function Umbrella({ twin }: { twin: boolean }) {
  const [a, b] = twin ? ["#3f8ef0", "#2a67bd"] : ["#f2404b", "#b8222f"];
  return (
    <g transform="rotate(18 50 50)">
      <path d="M50 46v36q0 10-10 10t-10-9" fill="none" strokeWidth={6} />
      <path d="M50 12v-7" strokeWidth={6} />
      <path d="M6 52Q10 12 50 12t44 40q-8-8-15 0-7-9-15 0-7-9-14 0-7-9-14 0-8-9-15 0-7-8-15 0z" fill={a} />
      <path d="M36 52Q36 22 50 12q14 10 14 40-7-9-14 0-7-9-14 0z" fill={b} />
    </g>
  );
}

function Trousers({ twin }: { twin: boolean }) {
  return (
    <g>
      <path d="M8 26q42-12 84 0l4 40q-20 12-38 10l-8-22-8 22q-20 2-38-10z" fill={twin ? "#ffe9c4" : "#ff8fb4"} />
      {twin ? (
        <path d="M22 24l-4 48M34 21l-4 56M46 20v34M58 20l1 40M70 21l5 53M82 24l5 45" stroke="#3f8ef0" strokeWidth={5} />
      ) : (
        <g fill="#fff" stroke="none">
          {[[22, 38], [40, 34], [60, 34], [78, 38], [20, 58], [34, 66], [50, 46], [66, 66], [82, 58], [34, 50], [66, 50]].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="5" />
          ))}
        </g>
      )}
      <path d="M8 26q42-12 84 0v8q-42-12-84 0z" fill={twin ? "#f2404b" : "#fff3dc"} />
      <path d="M8 26q42-12 84 0l4 40q-20 12-38 10l-8-22-8 22q-20 2-38-10z" fill="none" />
    </g>
  );
}

function Goose({ twin }: { twin: boolean }) {
  return (
    <g>
      <path d="M44 84v10M60 84v10" stroke="#ff9d2e" strokeWidth={6} />
      <path d="M94 50q-6 36-44 36-32 0-32-22 0-14 8-24 6-8 2-20l18-2q4 14 0 24 16 12 48 8z" fill="#fff8ea" />
      <path d="M50 58q20 14 36 0-4 20-22 18-14-2-14-18z" fill="#d9d3e6" />
      <path d="M30 26L4 30q2 9 26 6z" fill="#ff9d2e" />
      <circle cx="37" cy="24" r="16" fill="#fff8ea" />
      <circle cx="33" cy="22" r="3.5" fill={INK} />
      {twin ? <path d="M22 12q14-14 32 2l-4 6q-14-8-26-2z" fill="#52c08a" /> : <path d="M16 14l40-4M24 12L26-6l22-2 2 18z" fill="#4b2c7a" />}
    </g>
  );
}

function Boot({ twin }: { twin: boolean }) {
  return (
    <g transform="rotate(-10 50 50)">
      <path d="M30 8h34v44q22 4 26 18 2 12-4 14H30q-6 0-6-8 6-34 6-68z" fill={twin ? "#4cc08c" : "#ffc93c"} />
      <path d="M24 82h64v9H26z" fill={INK} />
      <path d="M28 8h38v12H28z" fill={twin ? "#fff3dc" : "#e8922a"} />
      <path d="M52 56q10-2 14-8" fill="none" strokeWidth={4} />
    </g>
  );
}

const Pan = () => (
  <g>
    <path d="M58 58l34 30" strokeWidth={12} />
    <circle cx="40" cy="42" r="34" fill="#4a4762" />
    <circle cx="40" cy="42" r="25" fill="#6d6a8a" />
    <path d="M24 42q2-18 18-14 18 0 14 16-2 14-16 12-16 2-16-14z" fill="#fff8ea" strokeWidth={3} />
    <circle cx="41" cy="42" r="8" fill="#ffc93c" strokeWidth={3} />
  </g>
);

const Hat = () => (
  <g>
    <path d="M24 62q-4-46 12-46 6 0 14 6 8-6 14-6 16 0 12 46z" fill="#8a5a3c" />
    <path d="M24 50h52v14H24z" fill="#f2404b" />
    <path d="M2 66q48-16 96 0-10 20-48 20T2 66z" fill="#8a5a3c" />
  </g>
);

export function Thing({ id, className }: { id: string; className?: string }) {
  const [shape, v] = id.split(":");
  const twin = v === "b";
  const art: Record<string, ReactNode> = {
    cat: <Cat twin={twin} />,
    umbrella: <Umbrella twin={twin} />,
    trousers: <Trousers twin={twin} />,
    goose: <Goose twin={twin} />,
    boot: <Boot twin={twin} />,
    pan: <Pan />,
    hat: <Hat />,
  };
  return (
    <svg viewBox="-6 -12 112 114" className={className} aria-hidden>
      <g stroke={INK} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
        {art[shape]}
      </g>
    </svg>
  );
}

const TWIST_ART: Record<QuizTwist, ReactNode> = {
  runaway: (
    <>
      <path d="M52 40l-18 14 14 14-6 22M34 54l-20 4" fill="none" strokeWidth={9} />
      <path d="M48 66l18 6 4 18M48 38l20 10 12-10" fill="none" strokeWidth={9} />
      <circle cx="58" cy="22" r="13" fill="#ffc93c" />
      <path d="M2 36h16M0 48h10M4 78h18" fill="none" strokeWidth={4} stroke="#fff3dc" />
    </>
  ),
  fog: (
    <>
      <path d="M20 52q-14-2-12-16t18-10q6-20 26-16 18 2 20 18 18-2 18 12t-14 12z" fill="#c9cde0" />
      <path d="M8 66h62M80 66h12M20 80h70M6 80h4M14 94h44M68 94h18" fill="none" strokeWidth={6} stroke="#c9cde0" />
    </>
  ),
  shuffle: (
    <>
      <path d="M8 24h16l44 50h14M8 74h16l12-14M54 38l14-14h14" fill="none" strokeWidth={9} stroke="#4fd1b5" />
      <path d="M78 10l18 14-18 14zM78 60l18 14-18 14z" fill="#4fd1b5" />
    </>
  ),
  memory: (
    <>
      <path d="M30 92V76q-18-8-18-32Q14 8 50 8t40 34q0 10-8 18l6 12-12 2q0 12-14 10v8z" fill="#ff8fb4" />
      <path d="M34 40q0-14 14-14t14 12q0 10-13 13v7M49 70v2" fill="none" strokeWidth={8} />
    </>
  ),
  leader: (
    <g transform="rotate(180 50 50)">
      <path d="M8 26l22 20 20-34 20 34 22-20-8 52H16z" fill="#ffc93c" />
      <path d="M16 78h68v12H16z" fill="#f2404b" />
    </g>
  ),
  golden: (
    <>
      <circle cx="50" cy="50" r="42" fill="#ffc93c" />
      <circle cx="50" cy="50" r="31" fill="#ffe28a" strokeWidth={3} />
      <path d="M36 38l28 26M64 38L36 64" fill="none" strokeWidth={8} stroke="#b06a08" />
    </>
  ),
  theft: (
    <>
      <path d="M36 26L28 8l22 8 22-10-8 20z" fill="#e0b27a" />
      <path d="M34 28h32q30 20 24 48-4 18-40 18t-40-18q-6-28 24-48z" fill="#e0b27a" />
      <path d="M32 28q18 6 36 0" fill="none" />
      <path d="M50 44v32M58 50q-18-8-16 4 2 6 9 6 10 0 9 8-2 8-18 2" fill="none" strokeWidth={5} />
    </>
  ),
  bet: (
    <>
      <g transform="rotate(-12 36 50)">
        <rect x="10" y="22" width="50" height="50" rx="9" fill="#fff8ea" />
        <g fill="#f2404b" stroke="none">
          <circle cx="23" cy="35" r="5.5" /><circle cx="47" cy="59" r="5.5" /><circle cx="35" cy="47" r="5.5" />
        </g>
      </g>
      <g transform="rotate(16 72 68)">
        <rect x="52" y="46" width="40" height="40" rx="8" fill="#f2404b" />
        <g fill="#fff" stroke="none">
          <circle cx="62" cy="56" r="4" /><circle cx="82" cy="76" r="4" /><circle cx="82" cy="56" r="4" /><circle cx="62" cy="76" r="4" />
        </g>
      </g>
    </>
  ),
};

export function TwistIcon({ id, className }: { id: QuizTwist; className?: string }) {
  return (
    <svg viewBox="-6 -4 112 108" className={className} aria-hidden>
      <g stroke={INK} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
        {TWIST_ART[id]}
      </g>
    </svg>
  );
}

/** Повітряний змій кольору гравця; fried — після зустрічі з блискавкою */
export function KiteArt({ color, fried, className }: { color: string; fried?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 100 150" className={className} aria-hidden>
      <g stroke={INK} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
        <path d="M50 100q-14 12 0 22t-4 26" fill="none" stroke={fried ? "#55506b" : "#fff3dc"} strokeWidth={4} />
        <path d="M36 116l22-4-2 10-18 2zM34 138l20-2-4 9-14 1z" fill={fried ? "#3a3550" : "#ffc93c"} strokeWidth={3} />
        <path d="M50 4l38 42-38 56-38-56z" fill={fried ? "#37324d" : color} />
        <path d="M50 4v98M12 46h76" fill="none" strokeWidth={3} />
        {fried ? (
          <path d="M34 34l10 10M44 34L34 44M58 34l10 10M68 34L58 44M38 66q12-10 24 0" fill="none" stroke="#fff3dc" strokeWidth={4} />
        ) : (
          <>
            <circle cx="38" cy="38" r="5" fill={INK} />
            <circle cx="62" cy="38" r="5" fill={INK} />
            <path d="M36 56q14 16 28 0" fill="#fff3dc" strokeWidth={4} />
          </>
        )}
      </g>
    </svg>
  );
}
