/** Конференц-зала готелю «Турист»: малювали, коли проєктор був ще новим */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { PP_BOOST_MAX, PP_METER_MAX } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import type { PlayerView } from "../../lib/types";

const INK = "#1c1a17";

/** Тло на весь екран, 1280×720: стіна, завіси, сцена, килим. talk — світло на трибуну й промінь проєктора */
export function Hall({ talk, wild }: { talk: boolean; wild: boolean }) {
  return (
    <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <rect width="1280" height="720" fill="#cfc39c" />
      {/* Шпалери в ромбик */}
      <g stroke="#bfb189" strokeWidth="2" fill="none">
        {Array.from({ length: 23 }, (_, i) => (
          <path key={i} d={`M${i * 60 - 30} 40l30 40-30 40 30 40-30 40 30 40-30 40 30 40-30 40M${i * 60 + 30} 40l-30 40 30 40-30 40 30 40-30 40 30 40-30 40 30 40`} opacity="0.55" />
        ))}
      </g>
      {/* Дерев'яні панелі */}
      <rect y="356" width="1280" height="184" fill="#a56f3e" />
      <path d="M0 356H1280" stroke={INK} strokeWidth="4" />
      <path d="M0 370H1280" stroke="#7d4f28" strokeWidth="4" />
      {Array.from({ length: 13 }, (_, i) => (
        <g key={i}>
          <rect x={i * 104 - 20} y="386" width="84" height="130" fill="#b57e49" stroke="#7d4f28" strokeWidth="4" />
          <path d={`M${i * 104} 400q8 50-2 104M${i * 104 + 24} 398q-10 40 4 108`} stroke="#9a6636" strokeWidth="2.5" fill="none" />
        </g>
      ))}
      {/* Годинник, що давно стоїть */}
      {talk && <g transform="translate(108 122)">
        <circle r="31" fill="#fbf7ea" stroke={INK} strokeWidth="5" />
        <path d="M0-23v5M0 23v-5M23 0h-5M-23 0h5M0 0V-15M0 0L11 8" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      </g>}
      {/* Завіси */}
      {[0, 1].map((k) => (
        <g key={k} transform={k ? "translate(1280 0) scale(-1 1)" : undefined}>
          <path d="M-4 0H40Q34 240 46 542H-4Z" fill="#1f5a5c" stroke={INK} strokeWidth="4" />
          <path d="M9 0Q6 270 12 542M24 0Q20 260 29 542" stroke="#153f41" strokeWidth="4" fill="none" />
        </g>
      ))}
      {/* Сцена */}
      <path d="M0 536H1280V600H0Z" fill="#8a5a33" stroke={INK} strokeWidth="4" />
      <path d="M0 552H1280" stroke="#a9733f" strokeWidth="6" />
      {Array.from({ length: 17 }, (_, i) => (
        <path key={i} d={`M${i * 80 + 20} 556V600`} stroke="#6b4324" strokeWidth="3" />
      ))}
      {/* Килим */}
      <rect y="598" width="1280" height="124" fill="#7d2f35" />
      <path d="M0 598H1280" stroke={INK} strokeWidth="4" />
      {Array.from({ length: 33 }, (_, i) => (
        <path key={i} d={`M${i * 40} 622l10 10-10 10-10-10zM${i * 40 + 20} 662l10 10-10 10-10-10zM${i * 40} 700l10 10-10 10-10-10z`} fill="#97434a" />
      ))}
      {/* Фікус: бачив усі доповіді */}
      <g transform="translate(1222 470)">
        <path d="M-22 26H22L15 68H-15Z" fill="#c4683c" stroke={INK} strokeWidth="4" />
        <path d="M0 26Q-2-10 2-46" stroke="#5a4326" strokeWidth="5" fill="none" />
        {[[-2, 6, 200], [0, -4, -20], [1, -18, 190], [1, -28, -35], [2, -42, 215], [2, -46, -70]].map(([x, y, r], i) => (
          <path key={i} transform={`translate(${x} ${y}) rotate(${r})`} d="M0 0C8-15 26-15 36-2 26 9 10 9 0 0Z" fill={i % 2 ? "#4f8a4a" : "#3c7340"} stroke={INK} strokeWidth="3" />
        ))}
      </g>
      {talk && <path d="M60 60L128 60 238 552H8Z" fill="#fff3bf" opacity="0.22" />}
      {wild && <path className="pw-beam" d="M0 0H1280V720H0Z" fill="#ff8f3d" />}
    </svg>
  );
}

const SUITS = ["#34508c", "#6b3f66", "#3f6b4a", "#8a3b34", "#5a5148", "#25616b"];

/** Доповідач за трибуною. lamp: скільки часу лишилось на слайд, 0…1 */
export function Speaker({ p, talking, lamp }: { p?: PlayerView; talking: boolean; lamp: number | null }) {
  const suit = SUITS[(p?.avatar ?? 0) % SUITS.length];
  const color = lamp === null ? "#6d6a62" : lamp > 0.4 ? "#54c06a" : lamp > 0.15 ? "#ffc93c" : "#e8402f";
  return (
    <div className="relative h-[330px] w-[210px]" data-testid="pp-speaker">
      <div className={`absolute inset-0 ${talking ? "pw-talk" : ""}`}>
        <svg viewBox="0 0 210 330" className="absolute inset-0 h-full w-full" aria-hidden>
          <g stroke={INK} strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
            {p && <g className={talking ? "pw-arm" : ""} style={{ "--ax": "150px", "--ay": "150px", "--ar": "-26deg" } as CSSProperties}>
              <path d="M146 142Q176 146 190 112L200 92" fill="none" strokeWidth="29" />
              <path d="M146 142Q176 146 190 112L200 92" fill="none" stroke={suit} strokeWidth="20" />
              <path d="M193 96q-6-18 8-22 12 0 8 20z" fill="#f3d2ac" />
            </g>}
            {p && <><path d="M52 250Q44 160 66 138 105 120 144 138 166 160 158 250Z" fill={suit} />
            <path d="M88 128L105 168 122 128Z" fill="#fdfaf0" />
            <path d="M105 140l-7 9 5 34h4l5-34z" fill="#d8443a" strokeWidth="3" />
            <path d="M84 129L72 148 98 182M126 129L138 148 112 182" fill="none" strokeWidth="3.5" /></>}
          </g>
        </svg>
        {p && (
          <div className="absolute top-[28px] left-[52px]">
            <Avatar avatar={p.avatar} size={106} offline={!p.connected} />
          </div>
        )}
      </div>
      <svg viewBox="0 0 210 330" className="absolute inset-0 h-full w-full" aria-hidden>
        <g stroke={INK} strokeWidth="4.5" strokeLinejoin="round">
          <path d="M150 190Q152 168 138 158" fill="none" strokeWidth="5" />
          <circle cx="136" cy="156" r="7" fill="#3a3a3a" strokeWidth="3" />
          <path d="M34 214H176L164 326H46Z" fill="#8a5a33" />
          <path d="M26 194H184V216H26Z" fill="#b57e49" />
          <path d="M58 236H152L145 308H65Z" fill="#a56f3e" stroke="#6b4324" strokeWidth="4" />
          <path d="M105 250l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z" fill="#e8b84a" strokeWidth="3" />
          <circle cx="45" cy="205" r="7" fill={color} strokeWidth="3" />
        </g>
      </svg>
    </div>
  );
}

/** Асистент за столиком із ноутбуком */
export function Assistant({ p, busy }: { p?: PlayerView; busy: boolean }) {
  const suit = SUITS[((p?.avatar ?? 0) + 3) % SUITS.length];
  return (
    <div className="relative h-[214px] w-[196px]" data-testid="pp-assistant">
      <svg viewBox="0 0 196 214" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d="M48 160Q40 98 66 90 98 80 130 90 156 98 148 160Z" fill={suit} stroke={INK} strokeWidth="4.5" />
      </svg>
      {p && (
        <div className={`absolute top-[4px] left-[53px] ${busy ? "pw-type" : ""}`}>
          <Avatar avatar={p.avatar} size={88} offline={!p.connected} />
        </div>
      )}
      <svg viewBox="0 0 196 214" className="absolute inset-0 h-full w-full" aria-hidden>
        <g stroke={INK} strokeWidth="4.5" strokeLinejoin="round">
          <path d="M8 146H188V160H8Z" fill="#b57e49" />
          <path d="M18 160H32V212H18ZM164 160H178V212H164Z" fill="#8a5a33" />
          <path d="M62 102H134L140 146H56Z" fill="#59636b" />
          <circle cx="98" cy="125" r="7" fill={busy ? "#ffc93c" : "#54c06a"} strokeWidth="3" />
          <path d="M150 146l3-20h18l3 20z" fill="#fdfaf0" strokeWidth="3.5" />
        </g>
      </svg>
    </div>
  );
}

const GX = 110;
const GY = 112;
/** Кут стрілки: 0–100 — звичайна шкала, далі червоний «ажіотаж» */
const angle = (m: number) => -90 + (Math.min(PP_BOOST_MAX, Math.max(0, m)) / PP_BOOST_MAX) * 180;
const arc = (a: number, b: number, r: number) => {
  const at = (m: number) => {
    const t = ((angle(m) - 90) * Math.PI) / 180;
    return `${(GX + Math.cos(t) * r).toFixed(1)} ${(GY + Math.sin(t) * r).toFixed(1)}`;
  };
  return `M${at(a)}A${r} ${r} 0 0 1 ${at(b)}`;
};

/** Оплескомір */
export function Gauge({ meter, boost, className = "" }: { meter: number; boost: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 220 158" className={`${className} ${boost ? "pw-wild" : ""}`} data-testid="pp-gauge" data-meter={meter} aria-label={`Рівень зали ${meter}`}>
      <path d="M12 154V104A98 98 0 0 1 208 104V154Z" fill="#59636b" stroke={INK} strokeWidth="5" />
      <path d="M24 122V106A86 86 0 0 1 196 106V122Z" fill="#fbf7ea" stroke={INK} strokeWidth="4" />
      <g fill="none" strokeWidth="13">
        <path d={arc(0, 33, 70)} stroke="#7d93a8" />
        <path d={arc(33, 66, 70)} stroke="#ffc93c" />
        <path d={arc(66, PP_METER_MAX, 70)} stroke="#54b368" />
        <path d={arc(PP_METER_MAX, PP_BOOST_MAX, 70)} stroke="#d8362a" />
      </g>
      <g fontFamily="'Rubik Variable', sans-serif" fontWeight="800" textAnchor="middle">
        {[0, 50, 100, 150].map((m) => {
          const t = ((angle(m) - 90) * Math.PI) / 180;
          return (
            <text key={m} x={GX + Math.cos(t) * 50} y={GY + Math.sin(t) * 50 + (m % 150 ? 5 : 1)} fontSize="13" fill={INK}>
              {m}
            </text>
          );
        })}
        <text x={GX} y="146" fontSize="17" letterSpacing="1.5" fill={boost ? "#ffd65a" : "#fbf7ea"}>
          {boost ? "АЖІОТАЖ!" : "ОПЛЕСКОМІР"}
        </text>
      </g>
      <g className="pw-needle" style={{ transformOrigin: `${GX}px ${GY}px`, transform: `rotate(${angle(meter)}deg)` }}>
        <path d={`M${GX - 4} ${GY}L${GX} ${GY - 72} ${GX + 4} ${GY}Z`} fill="#d8362a" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      </g>
      <circle cx={GX} cy={GY} r="9" fill={INK} />
    </svg>
  );
}

const Hands = () => (
  <svg viewBox="0 0 60 40" className="pw-clap absolute -top-7 left-1/2 w-13 -translate-x-1/2" aria-hidden>
    <path d="M27 36C10 36 4 22 10 6q3-5 6 0l2 9 2-10q3-4 6 0l1 12z" fill="#f3d2ac" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    <path d="M33 36C50 36 56 22 50 6q-3-5-6 0l-2 9-2-10q-3-4-6 0l-1 12z" fill="#f3d2ac" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
  </svg>
);

/** Крісло в залі: голова видає настрій, над нею — оплески або позіхання */
export function Seat({ p, mood = 0, up, beat, small, foot, spot }: { p: PlayerView; mood?: number; up?: boolean; beat?: { n: number; up: boolean }; small?: boolean; foot?: ReactNode; spot?: boolean }) {
  const [show, setShow] = useState<{ n: number; up: boolean } | null>(null);
  useEffect(() => {
    if (!beat) return;
    setShow(beat);
    const id = setTimeout(() => setShow(null), 1300);
    return () => clearTimeout(id);
  }, [beat?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pw-seat relative flex min-w-0 flex-1 flex-col items-center" style={{ maxWidth: 170 }} data-mood={mood} data-up={!!up} data-testid="pp-seat">
      {spot && <span className="absolute -top-20 h-44 w-36 bg-[#fff3bf] opacity-45" style={{ clipPath: "polygon(38% 0, 62% 0, 100% 100%, 0 100%)" }} />}
      <div className="pw-head-box relative z-1">
        <Avatar avatar={p.avatar} size={small ? 54 : 62} offline={!p.connected} />
        {show?.up && <Hands key={show.n} />}
        {show && !show.up && (
          <b key={show.n} className="pw-z font-display absolute -top-5 right-0 text-2xl font-black text-white" style={{ WebkitTextStroke: `5px ${INK}`, paintOrder: "stroke fill" }}>
            Хр
          </b>
        )}
      </div>
      <div className="relative z-2 -mt-3 flex h-13 w-full flex-col items-center justify-center rounded-t-2xl border-4 border-b-0 border-[#1c1a17] bg-[#2f6d70] px-1.5 leading-tight text-white">
        <span className={`w-full truncate text-center font-black ${small ? "text-[15px]" : "text-lg"}`}>{p.name}</span>
        {foot && <span className="w-full truncate text-center text-[13px] font-bold text-[#ffe08a]">{foot}</span>}
      </div>
    </div>
  );
}

/** Графік настрою зали після виступу: полотно 600×150 */
export function MoodGraph({ history, marks, className = "" }: { history: number[]; marks: number[]; className?: string }) {
  if (history.length < 2) return null;
  const max = Math.max(PP_METER_MAX, ...history);
  const x = (i: number) => 8 + (i / (history.length - 1)) * 584;
  const y = (v: number) => 128 - (v / max) * 116;
  const d = history.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("L");
  return (
    <svg viewBox="0 0 600 150" className={className} aria-hidden>
      <path d="M8 6V128H594" stroke={INK} strokeWidth="3" fill="none" />
      <path d={`M8 ${y(50)}H594`} stroke={INK} strokeWidth="1.5" strokeDasharray="6 7" opacity="0.45" />
      {marks.map((m, i) => (
        <g key={i}>
          <path d={`M${x(m)} 12V128`} stroke={INK} strokeWidth="1" opacity="0.28" />
          <text x={x(m) + (x(marks[i + 1] ?? history.length - 1) - x(m)) / 2} y="145" textAnchor="middle" fontSize="14" fontWeight="700" fill={INK} fontFamily="'Rubik Variable', sans-serif">
            {i + 1}
          </text>
        </g>
      ))}
      <path d={`M8 128L${d}L592 128Z`} fill="#54b368" opacity="0.28" />
      <path className="pw-line" pathLength={1} d={`M${d}`} fill="none" stroke="#2c8a45" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
