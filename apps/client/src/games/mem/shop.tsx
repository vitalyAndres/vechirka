/** Начиння мемарні: цех, мідні чани, кухлі, полиця. SVG, туш і пласкі фарби */
import { useId } from "react";
import { MEM_GRADES } from "@vechirka/shared";

const INK = "#1c1a26";
const COPPER = "#c9743a";
const COPPER_LIGHT = "#eaa066";
const COPPER_DARK = "#8f4a24";

/** Цех: кахлі, труби, вікно, дошка підлоги. Полотно 1280×720 */
export function Hall({ dark }: { dark?: boolean }) {
  const wall = dark ? "#3a2f3f" : "#2f6b68";
  const line = dark ? "#2f2534" : "#27595a";
  const id = useId();
  return (
    <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <pattern id={`${id}t`} width="96" height="56" patternUnits="userSpaceOnUse">
          <rect width="96" height="56" fill={wall} />
          <path d="M0 28H96M0 0H96M24 0V28M72 28V56" stroke={line} strokeWidth="4" fill="none" />
        </pattern>
        <pattern id={`${id}f`} width="160" height="80" patternUnits="userSpaceOnUse">
          <rect width="160" height="80" fill={dark ? "#4a3428" : "#8f5a34"} />
          <path d="M0 0H160M0 40H160M50 0V40M120 40V80" stroke={dark ? "#38261d" : "#744526"} strokeWidth="4" fill="none" />
        </pattern>
      </defs>
      <rect width="1280" height="720" fill={`url(#${id}t)`} />
      {dark ? (
        <g stroke={INK} strokeWidth="6" strokeLinejoin="round">
          {/* Погріб: арки з бочками */}
          {[-40, 420, 880].map((x) => (
            <g key={x} transform={`translate(${x} 0)`}>
              <path d="M20 640V260C20 60 420 60 420 260V640Z" fill="#241c2b" strokeWidth="10" stroke="#57455c" />
              {[[110, 590], [220, 590], [330, 590], [165, 505], [275, 505]].map(([cx, cy]) => (
                <g key={`${cx}${cy}`}>
                  <circle cx={cx} cy={cy} r="50" fill="#7d4a2c" />
                  <circle cx={cx} cy={cy} r="36" fill="#96603a" strokeWidth="4" />
                  <circle cx={cx} cy={cy + 14} r="6" fill="#d9a441" strokeWidth="3" />
                </g>
              ))}
            </g>
          ))}
        </g>
      ) : (
        <g strokeLinejoin="round" strokeLinecap="round" fill="none">
          <g stroke={INK} strokeWidth="26">
            <path d="M-20 96H470V40H840V96H1300M180 96V260M1080 96V260" />
          </g>
          <g stroke={COPPER} strokeWidth="15">
            <path d="M-20 96H470V40H840V96H1300M180 96V260M1080 96V260" />
          </g>
          <path d="M-20 92H466M474 36H836M844 92H1300" stroke={COPPER_LIGHT} strokeWidth="4" />
          <g stroke={INK} strokeWidth="6" fill="#d9a441">
            <rect x="80" y="76" width="22" height="40" rx="4" />
            <rect x="640" y="20" width="22" height="40" rx="4" />
            <rect x="1190" y="76" width="22" height="40" rx="4" />
          </g>
          <g transform="translate(355 96)">
            <circle r="32" fill="#fbf1dd" stroke={INK} strokeWidth="6" />
            <path d="M0 0L16-14M-20 8A22 22 0 1 1 20 8" stroke="#c23a2f" strokeWidth="5" />
          </g>
          <g transform="translate(950 96)">
            <circle r="26" fill="none" stroke={INK} strokeWidth="13" />
            <circle r="26" fill="none" stroke="#c23a2f" strokeWidth="6" />
            <path d="M-26 0H26M0-26V26" stroke={INK} strokeWidth="7" />
          </g>
        </g>
      )}
      <rect y="640" width="1280" height="90" fill={`url(#${id}f)`} />
      <path d="M0 640H1280" stroke={INK} strokeWidth="7" />
    </svg>
  );
}

/** Мідний чан: k — на скільки налито (0…1), done — закорковано */
export function Vat({ k, done, className = "", busy = true }: { k: number; done?: boolean; className?: string; busy?: boolean }) {
  const id = useId();
  const y = 226 - Math.min(1, k) * 92;
  return (
    <svg viewBox="0 0 200 312" className={className} aria-hidden>
      <defs>
        <clipPath id={id}>
          <circle cx="100" cy="180" r="46" />
        </clipPath>
      </defs>
      <g stroke={INK} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
        <path d="M40 260L30 306M160 260L170 306" strokeWidth="13" />
        <path d="M78 52V34H122V52" fill={COPPER} />
        <path d="M24 112C24 62 66 50 100 50S176 62 176 112V238C176 276 24 276 24 238Z" fill={COPPER} />
        <path d="M40 108C42 82 62 70 84 66" stroke={COPPER_LIGHT} strokeWidth="11" fill="none" />
        <path d="M24 112H176M24 246H176" stroke={COPPER_DARK} strokeWidth="6" fill="none" />
        {[44, 72, 100, 128, 156].map((x) => (
          <circle key={x} cx={x} cy="122" r="3.4" fill={COPPER_LIGHT} stroke="none" />
        ))}
        <circle cx="100" cy="180" r="50" fill="#d9a441" />
        <circle cx="100" cy="180" r="42" fill="#20313c" strokeWidth="5" />
        <g clipPath={`url(#${id})`} stroke="none">
          <g style={{ transform: `translateY(${y - 226}px)`, transition: "transform .5s ease-out" }}>
            <path d="M40 226q15-9 30 0t30 0t30 0t30 0V360H40Z" fill="#f0a43a" />
            {k > 0 && <path d="M40 226q15-9 30 0t30 0t30 0t30 0v9q-15 9-30 0t-30 0t-30 0t-30 0Z" fill="#fff4d8" />}
          </g>
          {busy && !done && k > 0 && (
            <g fill="#ffe3a6">
              <circle className="mm-bub" cx="84" cy="220" r="5" />
              <circle className="mm-bub" style={{ animationDelay: "-.6s" }} cx="104" cy="222" r="4" />
              <circle className="mm-bub" style={{ animationDelay: "-1.1s" }} cx="120" cy="220" r="6" />
            </g>
          )}
        </g>
        <circle cx="100" cy="180" r="42" fill="none" strokeWidth="5" />
        <path d="M74 160C80 150 88 146 96 145" stroke="#fff" strokeWidth="5" fill="none" opacity=".7" />
        <path d="M92 262V276H108V262M84 276H116" fill="#d9a441" strokeWidth="5" />
        {done ? (
          <path className="mm-cork" d="M80 40L76 6C76 0 124 0 124 6L120 40Z" fill="#d9b07a" />
        ) : (
          busy && k > 0 && <path className="mm-steam" d="M92 24q-12-12 0-24M112 26q12-12 0-26" stroke="#fff" strokeWidth="7" fill="none" />
        )}
      </g>
    </svg>
  );
}

/** Кухоль: k — міцність 0…1, від неї росте піна; за максимуму вона біжить через край */
export function Mug({ k, className = "", slow = 1.6 }: { k: number; className?: string; slow?: number }) {
  const id = useId();
  const h = 20 + k * 170;
  const foam = k <= 0.02 ? 0 : 14 + k * 46;
  const move = { transition: `transform ${slow}s cubic-bezier(.3,.7,.3,1)` };
  return (
    <svg viewBox="0 0 260 330" className={className} aria-hidden>
      <defs>
        <clipPath id={id}>
          <path d="M44 -40H196V286C196 298 44 298 44 286Z" />
        </clipPath>
      </defs>
      <g stroke={INK} strokeWidth="8" strokeLinejoin="round" strokeLinecap="round">
        <path d="M192 130H222C246 130 246 240 222 240H192" fill="none" strokeWidth="34" />
        <path d="M192 130H222C246 130 246 240 222 240H192" fill="none" stroke="#dcebf0" strokeWidth="19" />
        <path d="M36 84H204V284C204 312 36 312 36 284Z" fill="#dcebf0" />
        <g clipPath={`url(#${id})`} stroke="none">
          <g style={{ transform: `translateY(${290 - h}px)`, ...move }}>
            <rect x="40" y="0" width="160" height="320" fill={k <= 0.02 ? "#8fc4e8" : "#f0a43a"} />
            <path d="M60 30V240M182 30V240" stroke="#ffc873" strokeWidth="7" opacity=".7" />
          </g>
          <g style={{ transform: `translateY(${290 - h - foam}px)`, ...move }}>
            <path d="M34 22C30-2 62-8 74 4C84-16 112-14 120 0C134-14 158-12 166 4C184-6 208 2 206 24V80H34Z" fill="#fff8e6" />
          </g>
        </g>
        <path d="M36 84V284C36 312 204 312 204 284V84" fill="none" />
        {k > 0.8 && <path className="mm-over" d="M28 92C16 60 44 44 62 56C66 26 104 24 116 44C130 22 168 26 172 54C200 42 224 66 208 94V140C208 156 190 156 190 140V108H52V166C52 184 32 184 32 166Z" fill="#fff8e6" />}
        <path d="M66 120V260M174 120V260" stroke="#fff" strokeWidth="9" opacity=".55" />
      </g>
    </svg>
  );
}

/** Значок оцінки: краплина, пінка, кухоль, вибух */
export function Grade({ v, size = 44, className = "" }: { v: number; size?: number; className?: string }) {
  const c = MEM_GRADES[v].color;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <g stroke={INK} strokeWidth="7" strokeLinejoin="round" strokeLinecap="round">
        {v === 0 && (
          <>
            <path d="M50 8C70 36 82 50 82 66C82 100 18 100 18 66C18 50 30 36 50 8Z" fill={c} />
            <path d="M34 66C34 76 40 82 48 83" stroke="#fff" fill="none" />
          </>
        )}
        {v === 1 && (
          <>
            <path d="M22 50H78L72 92H28Z" fill="#f0a43a" />
            <path d="M16 50C4 36 18 22 30 28C34 10 58 8 62 24C78 16 96 34 84 50Z" fill={c} />
          </>
        )}
        {v === 2 && (
          <>
            <path d="M70 42H82C96 42 96 74 82 74H70" fill="none" strokeWidth="9" />
            <path d="M16 34H72V88C72 98 16 98 16 88Z" fill={c} />
            <path d="M12 36C6 20 20 14 28 20C34 6 54 8 58 20C72 14 80 28 74 36Z" fill="#fff8e6" />
            <path d="M34 52V80M54 52V80" stroke="#fff" opacity=".7" />
          </>
        )}
        {v === 3 && (
          <>
            <path d="M50 3L60 26L82 12L76 37L98 42L80 57L94 80L68 74L62 98L48 78L28 95L29 70L4 72L20 52L3 34L28 33L24 9L43 24Z" fill={c} />
            <path d="M50 32L55 45L68 46L58 55L62 69L50 61L38 69L42 55L32 46L45 45Z" fill="#ffd34f" strokeWidth="5" />
          </>
        )}
      </g>
    </svg>
  );
}

/** Пляшечка з інгредієнтом */
export const Flask = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 80 100" className={className} aria-hidden>
    <g stroke={INK} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
      <path d="M30 10V36L8 82C4 92 10 96 18 96H62C70 96 76 92 72 82L50 36V10Z" fill="#eaf6f8" />
      <path d="M20 58H60L72 82C76 92 70 96 62 96H18C10 96 4 92 8 82Z" fill="#8cd17d" strokeWidth="5" />
      <path d="M24 8H56" strokeWidth="9" />
      <circle cx="32" cy="76" r="4" fill="#fff" stroke="none" />
      <circle cx="46" cy="70" r="5" fill="#fff" stroke="none" />
    </g>
  </svg>
);
