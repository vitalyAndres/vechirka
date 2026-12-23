import { AVATARS } from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";

interface Props {
  player: PlayerView | undefined;
  /** wait — ще не писали, live — просто зараз, done — є запис */
  state: "wait" | "live" | "done";
  spin?: boolean;
  /** Схожість, % */
  sim?: number | null;
  /** Що написати під ім'ям */
  note?: string;
  width: string;
}

/** Касета гравця з іменем від руки на наліпці */
export function Tape({ player, state, spin, sim, note, width }: Props) {
  const a = AVATARS[player?.avatar ?? 0] ?? AVATARS[0];
  const name = player?.name ?? "?";
  const good = (sim ?? 0) >= 55;
  return (
    <div className="rv-tape" data-state={state} data-spin={spin ? "fwd" : undefined} style={{ width }} data-testid="rev-tape">
      <svg viewBox="0 0 240 152" className="block w-full">
        <path d="M10 6H230a6 6 0 0 1 6 6V140a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6Z" fill="#1d1a1a" stroke="#000" strokeWidth="2" />
        <path d="M10 8H230" stroke="#fff" opacity="0.25" strokeWidth="2" />
        <rect x="18" y="16" width="204" height="100" rx="6" fill="#f3e8cd" />
        <path d="M18 74H222V110a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6Z" fill={a.color} />
        <path d="M18 74H222" stroke="#1d1a1a" strokeWidth="2" />
        <path d="M30 50H210" stroke="#c9b487" strokeWidth="1.5" />
        <text x="120" y="45" textAnchor="middle" fontFamily="'Caveat Variable', cursive" fontWeight="700" fontSize={name.length > 13 ? 26 : 34} fill="#26201c" textLength={name.length > 17 ? 186 : undefined} lengthAdjust="spacingAndGlyphs">
          {name}
        </text>
        {note && (
          <text x="120" y="67" textAnchor="middle" fontSize="15" fontWeight="700" fill="#8a4a2a">
            {note}
          </text>
        )}
        <rect x="62" y="80" width="116" height="30" rx="15" fill="#1d1a1a" />
        <rect x="98" y="85" width="44" height="20" rx="3" fill={state === "wait" ? "#4b4542" : "#6d3f22"} />
        {[80, 160].map((x) => (
          <g key={x} className="rv-hub">
            <circle cx={x} cy="95" r="12" fill="#f3e8cd" />
            {[0, 60, 120].map((r) => (
              <path key={r} d={`M${x} 84V106`} stroke="#1d1a1a" strokeWidth="3" transform={`rotate(${r} ${x} 95)`} />
            ))}
            <circle cx={x} cy="95" r="5.5" fill="#f3e8cd" />
          </g>
        ))}
        <path d="M52 146L62 122H178L188 146Z" fill="#2c2827" stroke="#000" strokeWidth="1.5" />
        {[76, 164].map((x) => (
          <circle key={x} cx={x} cy="135" r="5" fill="#0c0a0a" />
        ))}
      </svg>
      {sim !== null && sim !== undefined && (
        <span className="rv-stamp" data-good={good} style={{ right: "-3%", bottom: "2%", fontSize: `calc(${width} * 0.19)` }}>
          {sim}%
        </span>
      )}
    </div>
  );
}
