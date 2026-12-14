/**
 * Декорації фону для тем оформлення. Лише transform/opacity-анімації, щоб не вантажити слабкі ТВ і телефони.
 * dense — більше деталей (ТВ), на телефоні — легша версія.
 */
import { useMemo, type CSSProperties, type ReactNode } from "react";

/** Сталий «випадковий» ряд — однакові декорації між рендерами */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function useBits<T>(count: number, seed: number, make: (r: () => number, i: number) => T) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: count }, (_, i) => make(r, i));
  }, [count, seed]);
}

const Layer = ({ children, style, className = "" }: { children?: ReactNode; style?: CSSProperties; className?: string }) => (
  <div className={`absolute inset-0 ${className}`} style={style}>
    {children}
  </div>
);

/** Зорі: крапки, що мерехтять */
function Stars({ count, seed, top = 100, color = "#fff", big = 2.4 }: { count: number; seed: number; top?: number; color?: string; big?: number }) {
  const stars = useBits(count, seed, (r) => ({ x: r() * 100, y: r() * top, s: 0.8 + r() * big, d: 2 + r() * 4, delay: -r() * 6 }));
  return (
    <>
      {stars.map((s, i) => (
        <span
          key={i}
          className="absolute rounded-full"
          style={{
            left: `${s.x}%`,
            top: `${s.y}%`,
            width: s.s,
            height: s.s,
            background: color,
            boxShadow: s.s > 2 ? `0 0 ${s.s * 3}px ${color}` : undefined,
            animation: `th-twinkle ${s.d}s ease-in-out ${s.delay}s infinite`,
          }}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// 🌃 Неонове місто: ретро-сонце, хмарочоси з вікнами, неонова сітка-підлога
// ---------------------------------------------------------------------------

export function NeonScene({ dense }: { dense: boolean }) {
  const buildings = useBits(dense ? 22 : 12, 7, (r, i) => ({ w: 3 + r() * 5, h: 14 + r() * 26, gap: r() * 0.6, lit: r(), i }));
  const windows = useBits(dense ? 90 : 40, 11, (r) => ({ b: r(), x: r(), y: r(), c: r() < 0.5 ? "#ffe14d" : r() < 0.5 ? "#22e4ff" : "#ff2fd6", f: r() < 0.12 }));
  let acc = 0;
  const placed = buildings.map((b) => {
    const left = acc;
    acc += b.w + b.gap;
    return { ...b, left };
  });
  const scale = 100 / acc;
  return (
    <>
      <Layer style={{ background: "linear-gradient(180deg, #05010d 0%, #12042b 40%, #3a0b5e 62%, #7a1477 72%, #0b0318 72.2%)" }} />
      <Layer className="opacity-80">
        <Stars count={dense ? 70 : 30} seed={3} top={55} />
      </Layer>
      {/* Сонце зі смугами */}
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-full"
        style={{
          top: "34%",
          width: "34vmin",
          height: "34vmin",
          background: "linear-gradient(180deg, #ffe14d 0%, #ff8a3d 45%, #ff2fd6 100%)",
          boxShadow: "0 0 80px 20px rgb(255 47 214 / 0.35)",
          maskImage: "linear-gradient(180deg, #000 0 52%, transparent 52% 55%, #000 55% 63%, transparent 63% 67%, #000 67% 74%, transparent 74% 79%, #000 79% 85%, transparent 85% 91%, #000 91%)",
          WebkitMaskImage:
            "linear-gradient(180deg, #000 0 52%, transparent 52% 55%, #000 55% 63%, transparent 63% 67%, #000 67% 74%, transparent 74% 79%, #000 79% 85%, transparent 85% 91%, #000 91%)",
        }}
      />
      {/* Хмарочоси */}
      <div className="absolute inset-x-0" style={{ top: "44%", height: "28.2%" }}>
        {placed.map((b, i) => (
          <div
            key={i}
            className="absolute bottom-0"
            style={{
              left: `${b.left * scale}%`,
              width: `${b.w * scale}%`,
              height: `${b.h * 2.2}%`,
              background: "linear-gradient(180deg, #1d0b3a, #0b0318)",
              borderTop: `2px solid ${b.lit < 0.5 ? "#ff2fd6" : "#22e4ff"}`,
              boxShadow: `0 -6px 18px -6px ${b.lit < 0.5 ? "#ff2fd6" : "#22e4ff"}`,
            }}
          >
            {b.lit > 0.75 && <div className="absolute -top-[14%] left-1/2 h-[14%] w-[3px] -translate-x-1/2 bg-[#ff2fd6]" style={{ boxShadow: "0 0 10px #ff2fd6" }} />}
          </div>
        ))}
        {windows.map((w, i) => {
          const b = placed[Math.floor(w.b * placed.length)];
          return (
            <span
              key={i}
              className="absolute"
              style={{
                left: `${(b.left + 0.6 + w.x * (b.w - 1.2)) * scale}%`,
                bottom: `${w.y * b.h * 2.2 * 0.85}%`,
                width: 5,
                height: 7,
                background: w.c,
                opacity: 0.85,
                boxShadow: `0 0 6px ${w.c}`,
                animation: w.f ? `th-flicker ${3 + w.x * 4}s steps(1) infinite` : undefined,
              }}
            />
          );
        })}
      </div>
      {/* Сітка-підлога в перспективі */}
      <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ height: "28%", perspective: "320px" }}>
        <div
          className="absolute -inset-x-[60%] top-0 h-[260%] origin-top"
          style={{
            transform: "rotateX(62deg)",
            backgroundImage:
              "linear-gradient(rgb(255 47 214 / 0.85) 2px, transparent 2px), linear-gradient(90deg, rgb(34 228 255 / 0.7) 2px, transparent 2px)",
            backgroundSize: "60px 60px",
            animation: "th-grid 1.6s linear infinite",
            maskImage: "linear-gradient(180deg, transparent, #000 25%)",
            WebkitMaskImage: "linear-gradient(180deg, transparent, #000 25%)",
          }}
        />
      </div>
      <div className="absolute inset-x-0" style={{ top: "72%", height: 3, background: "#ff2fd6", boxShadow: "0 0 24px 6px #ff2fd6" }} />
    </>
  );
}

// ---------------------------------------------------------------------------
// 🐠 Морська глибина: промені, бульбашки, рибки, медузи, водорості й пісок
// ---------------------------------------------------------------------------

function Fish({ color, size, flip }: { color: string; size: number; flip?: boolean }) {
  return (
    <svg width={size * 1.6} height={size} viewBox="0 0 64 40" style={{ transform: flip ? "scaleX(-1)" : undefined }}>
      <path d="M8 20 L0 6 L0 34 Z" fill={color} opacity={0.85} />
      <ellipse cx="34" cy="20" rx="26" ry="15" fill={color} />
      <path d="M22 8 Q30 0 40 6" stroke={color} strokeWidth="5" fill="none" />
      <path d="M26 8 L26 32 M34 6 L34 34" stroke="rgb(255 255 255 / 0.35)" strokeWidth="3" />
      <circle cx="50" cy="16" r="4" fill="#fff" />
      <circle cx="51" cy="16" r="2" fill="#021624" />
    </svg>
  );
}

function Jelly({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size * 1.6} viewBox="0 0 50 80">
      <path d="M2 28 Q25 -14 48 28 Q36 24 25 30 Q14 24 2 28 Z" fill={color} opacity="0.75" />
      {[10, 18, 26, 34, 42].map((x, i) => (
        <path key={i} d={`M${x} 28 q${i % 2 ? 5 : -5} 12 0 24 q${i % 2 ? -5 : 5} 12 0 24`} stroke={color} strokeWidth="2" fill="none" opacity="0.55" />
      ))}
    </svg>
  );
}

export function OceanScene({ dense }: { dense: boolean }) {
  const bubbles = useBits(dense ? 34 : 14, 21, (r) => ({ x: r() * 100, s: 6 + r() * 20, d: 9 + r() * 12, delay: -r() * 20 }));
  const fish = useBits(dense ? 7 : 3, 5, (r, i) => ({
    y: 18 + r() * 58,
    size: 22 + r() * 30,
    d: 26 + r() * 30,
    delay: -r() * 40,
    color: ["#ffd166", "#ff7a59", "#4ff0d0", "#ff8fab", "#9b8cff"][i % 5],
    back: i % 2 === 1,
  }));
  const weeds = useBits(dense ? 16 : 8, 9, (r) => ({ x: r() * 100, h: 90 + r() * 140, d: 4 + r() * 4, delay: -r() * 5, c: r() < 0.5 ? "#1f9e6e" : "#2bbf86" }));
  const beams = useBits(5, 4, (r, i) => ({ x: 8 + i * 20 + r() * 8, w: 60 + r() * 90, r: -18 + r() * 14, d: 7 + r() * 6, delay: -r() * 6 }));
  return (
    <>
      <Layer style={{ background: "linear-gradient(180deg, #0a5a86 0%, #064070 22%, #04213a 60%, #021226 100%)" }} />
      {/* Промені світла з поверхні */}
      {beams.map((b, i) => (
        <div
          key={i}
          className="absolute -top-[10%] origin-top"
          style={
            {
              left: `${b.x}%`,
              width: b.w,
              height: "95%",
              background: "linear-gradient(180deg, rgb(200 240 255 / 0.55), transparent 85%)",
              filter: "blur(6px)",
              "--r": `${b.r}deg`,
              animation: `th-beam ${b.d}s ease-in-out ${b.delay}s infinite`,
            } as CSSProperties
          }
        />
      ))}
      {/* Хвилясті відблиски поверхні */}
      <div
        className="absolute inset-x-0 top-0 h-[12%] opacity-40"
        style={{
          backgroundImage: "radial-gradient(ellipse 40px 10px at 50% 50%, rgb(255 255 255 / 0.5), transparent 70%)",
          backgroundSize: "90px 30px",
          animation: "th-grid 6s linear infinite",
        }}
      />
      {/* Медузи */}
      {dense && (
        <>
          <div className="absolute" style={{ left: "12%", top: "26%", animation: "th-bob 7s ease-in-out infinite" }}>
            <Jelly size={54} color="#ff9ee6" />
          </div>
          <div className="absolute" style={{ right: "9%", top: "40%", animation: "th-bob 9s ease-in-out -3s infinite" }}>
            <Jelly size={40} color="#9ad8ff" />
          </div>
        </>
      )}
      {/* Рибки */}
      {fish.map((f, i) => (
        <div
          key={i}
          className="absolute left-0"
          style={{ top: `${f.y}%`, animation: `${f.back ? "th-swim-back" : "th-swim"} ${f.d}s linear ${f.delay}s infinite`, opacity: 0.85 }}
        >
          <Fish color={f.color} size={f.size} />
        </div>
      ))}
      {/* Бульбашки */}
      {bubbles.map((b, i) => (
        <span
          key={i}
          className="absolute bottom-0 rounded-full"
          style={{
            left: `${b.x}%`,
            width: b.s,
            height: b.s,
            border: "2px solid rgb(220 250 255 / 0.55)",
            background: "radial-gradient(circle at 30% 30%, rgb(255 255 255 / 0.6), rgb(255 255 255 / 0.05) 45%, transparent 60%)",
            animation: `th-rise ${b.d}s ease-in ${b.delay}s infinite`,
          }}
        />
      ))}
      {/* Водорості */}
      {weeds.map((w, i) => (
        <svg
          key={i}
          className="absolute bottom-[3%] origin-bottom"
          style={{ left: `${w.x}%`, animation: `th-sway ${w.d}s ease-in-out ${w.delay}s infinite` }}
          width={36}
          height={w.h}
          viewBox={`0 0 36 ${w.h}`}
        >
          <path d={`M18 ${w.h} C 0 ${w.h * 0.7}, 36 ${w.h * 0.45}, 14 ${w.h * 0.2} S 22 0, 18 0`} stroke={w.c} strokeWidth="9" fill="none" strokeLinecap="round" />
          <path d={`M18 ${w.h * 0.6} q 12 -10 16 -26 M16 ${w.h * 0.35} q -12 -8 -14 -22`} stroke={w.c} strokeWidth="6" fill="none" strokeLinecap="round" />
        </svg>
      ))}
      {/* Пісок, камінці й мушлі */}
      <svg className="absolute inset-x-0 bottom-0 h-[9%] w-full" viewBox="0 0 100 10" preserveAspectRatio="none">
        <path d="M0 4 Q 15 0 30 3 T 60 3 T 100 2 V10 H0 Z" fill="#c9a66b" />
        <path d="M0 6 Q 20 3 40 6 T 80 5 T 100 6 V10 H0 Z" fill="#a8844c" />
      </svg>
      <div className="absolute bottom-[2%] left-[22%] text-3xl">🐚</div>
      {dense && <div className="absolute bottom-[3%] left-[68%] text-4xl">🦀</div>}
      {dense && <div className="absolute bottom-[2%] right-[6%] text-3xl">⭐</div>}
    </>
  );
}

// ---------------------------------------------------------------------------
// 🪐 Відкритий космос: три шари зірок, туманності, планета з кільцем, місяць, комети
// ---------------------------------------------------------------------------

export function SpaceScene({ dense }: { dense: boolean }) {
  return (
    <>
      <Layer style={{ background: "radial-gradient(ellipse at 70% 30%, #1a1550 0%, #070818 60%)" }} />
      {/* Туманності */}
      <div className="animate-blob absolute top-[5%] left-[-10%] h-[60vh] w-[60vh] rounded-full bg-[#9b7bff]/25 blur-[100px]" />
      <div className="animate-blob absolute right-[-12%] bottom-[-10%] h-[70vh] w-[70vh] rounded-full bg-[#ff7ad9]/18 blur-[110px]" style={{ animationDelay: "-7s" }} />
      <div className="animate-blob absolute top-[35%] left-[35%] h-[40vh] w-[50vh] rounded-full bg-[#5ef2e4]/10 blur-[90px]" style={{ animationDelay: "-13s" }} />
      <Stars count={dense ? 140 : 60} seed={17} big={1.2} />
      <Stars count={dense ? 40 : 16} seed={29} big={3} color="#fff7d6" />
      <Stars count={dense ? 12 : 5} seed={41} big={4} color="#bcd4ff" />
      {/* Галактика-спіраль */}
      <div
        className="absolute top-[8%] left-[6%] rounded-full opacity-40"
        style={{
          width: "22vmin",
          height: "22vmin",
          background: "conic-gradient(from 0deg, transparent, rgb(155 123 255 / 0.6), transparent 30%, rgb(255 122 217 / 0.5), transparent 60%, rgb(94 242 228 / 0.4), transparent)",
          filter: "blur(8px)",
          animation: "th-spin 60s linear infinite",
          maskImage: "radial-gradient(circle, #000 20%, transparent 70%)",
          WebkitMaskImage: "radial-gradient(circle, #000 20%, transparent 70%)",
        }}
      />
      {/* Планета з кільцем */}
      <svg className="absolute right-[4%] bottom-[8%]" width={dense ? 300 : 160} height={dense ? 300 : 160} viewBox="0 0 200 200" style={{ animation: "th-bob 14s ease-in-out infinite" }}>
        <defs>
          <radialGradient id="pl" cx="35%" cy="30%">
            <stop offset="0%" stopColor="#ffd9a0" />
            <stop offset="55%" stopColor="#e07a3a" />
            <stop offset="100%" stopColor="#5a1f3a" />
          </radialGradient>
        </defs>
        <ellipse cx="100" cy="104" rx="96" ry="24" fill="none" stroke="#ffd84d" strokeOpacity="0.35" strokeWidth="10" transform="rotate(-18 100 100)" />
        <circle cx="100" cy="100" r="56" fill="url(#pl)" />
        <path d="M50 88 Q100 72 150 92 M46 108 Q100 96 154 112 M56 126 Q100 118 146 130" stroke="#fff" strokeOpacity="0.15" strokeWidth="6" fill="none" />
        <path d="M6 128 A96 24 -18 0 0 196 76" fill="none" stroke="#ffd84d" strokeOpacity="0.7" strokeWidth="10" transform="rotate(0 100 100)" />
      </svg>
      {/* Місяць з кратерами */}
      <div className="absolute top-[12%] right-[22%] rounded-full" style={{ width: dense ? 70 : 44, height: dense ? 70 : 44, background: "radial-gradient(circle at 35% 35%, #f4f3ff, #a9a6c9 70%)", boxShadow: "0 0 30px rgb(244 243 255 / 0.35)" }}>
        <span className="absolute top-[24%] left-[52%] h-[18%] w-[18%] rounded-full bg-[#8d89b3]" />
        <span className="absolute top-[56%] left-[26%] h-[24%] w-[24%] rounded-full bg-[#8d89b3]" />
        <span className="absolute top-[62%] left-[64%] h-[12%] w-[12%] rounded-full bg-[#8d89b3]" />
      </div>
      {/* Комети */}
      {[0, 1, 2].slice(0, dense ? 3 : 1).map((i) => (
        <div
          key={i}
          className="absolute"
          style={{
            top: `${6 + i * 14}%`,
            right: `${-4 + i * 18}%`,
            width: 160,
            height: 2,
            background: "linear-gradient(90deg, #fff, transparent)",
            borderRadius: 2,
            boxShadow: "0 0 8px #fff",
            animation: `th-comet ${9 + i * 4}s ease-in ${-i * 3}s infinite`,
          }}
        />
      ))}
      {dense && (
        <div className="absolute top-[58%] left-[8%] text-4xl" style={{ animation: "th-bob 8s ease-in-out infinite" }}>
          🛰️
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 🎄 Зимове свято: сніг, гірлянда, пагорби, ялинки, хатинка з вікном
// ---------------------------------------------------------------------------

function Pine({ h, x, bottom, dark }: { h: number; x: string; bottom: string; dark?: boolean }) {
  const c = dark ? "#0f3b33" : "#176150";
  return (
    <svg className="absolute" style={{ left: x, bottom }} width={h * 0.7} height={h} viewBox="0 0 70 100">
      <rect x="31" y="84" width="8" height="16" fill="#4a2c1d" />
      <path d="M35 0 L60 40 L48 40 L66 66 L52 66 L70 88 L0 88 L18 66 L4 66 L22 40 L10 40 Z" fill={c} />
      <path d="M35 0 L46 18 Q35 22 24 18 Z M22 40 Q35 46 48 40 L52 46 Q35 52 18 46 Z M18 66 Q35 72 52 66 L56 72 Q35 78 14 72 Z" fill="#fff" opacity="0.9" />
    </svg>
  );
}

export function WinterScene({ dense }: { dense: boolean }) {
  const flakes = useBits(dense ? 70 : 30, 13, (r) => ({ x: r() * 100, s: 3 + r() * 7, d: 9 + r() * 12, delay: -r() * 20, o: 0.5 + r() * 0.5 }));
  const bulbs = useBits(dense ? 26 : 12, 19, (r, i) => ({ c: ["#ff5a5f", "#ffd36e", "#7fe3d0", "#8ecbff", "#ff8fb1"][i % 5], d: 1 + r() * 1.5, delay: -r() * 2 }));
  return (
    <>
      <Layer style={{ background: "linear-gradient(180deg, #071530 0%, #0c1f3f 45%, #1c3f73 78%, #2c5591 100%)" }} />
      <Stars count={dense ? 50 : 20} seed={23} top={50} big={1.6} />
      {/* Місяць */}
      <div className="absolute top-[10%] left-[10%] rounded-full" style={{ width: 90, height: 90, background: "radial-gradient(circle at 40% 40%, #fffbe8, #f1e6b8)", boxShadow: "0 0 60px 10px rgb(255 245 200 / 0.3)" }} />
      {/* Гірлянда зверху */}
      <svg className="absolute inset-x-0 top-0 h-14 w-full" viewBox="0 0 100 10" preserveAspectRatio="none">
        <path d="M0 1 Q 12.5 9 25 2 Q 37.5 9 50 2 Q 62.5 9 75 2 Q 87.5 9 100 1" stroke="#1b3a2a" strokeWidth="0.6" fill="none" />
      </svg>
      <div className="absolute inset-x-0 top-0 h-16">
        {bulbs.map((b, i) => {
          const t = (i + 0.5) / bulbs.length;
          const seg = (t * 4) % 1;
          const y = 4 + Math.sin(seg * Math.PI) * 30;
          return (
            <span
              key={i}
              className="absolute rounded-full"
              style={{
                left: `${t * 100}%`,
                top: y,
                width: 12,
                height: 16,
                background: b.c,
                boxShadow: `0 0 14px 4px ${b.c}`,
                animation: `th-glow ${b.d}s ease-in-out ${b.delay}s infinite`,
              }}
            />
          );
        })}
      </div>
      {/* Пагорби */}
      <svg className="absolute inset-x-0 bottom-0 h-[30%] w-full" viewBox="0 0 100 30" preserveAspectRatio="none">
        <path d="M0 14 Q 20 4 42 12 T 100 8 V30 H0 Z" fill="#c9dcf5" />
        <path d="M0 22 Q 30 12 58 20 T 100 18 V30 H0 Z" fill="#eef5ff" />
      </svg>
      {/* Ялинки й хатинка */}
      <Pine h={dense ? 170 : 110} x="4%" bottom="12%" dark />
      <Pine h={dense ? 130 : 90} x="13%" bottom="9%" />
      {dense && <Pine h={150} x="84%" bottom="14%" dark />}
      <Pine h={dense ? 110 : 80} x="91%" bottom="8%" />
      {dense && (
        <svg className="absolute bottom-[12%] left-[64%]" width={150} height={130} viewBox="0 0 150 130">
          <rect x="20" y="60" width="110" height="65" fill="#6b3b2a" />
          <path d="M8 64 L75 12 L142 64 Z" fill="#4a2618" />
          <path d="M4 66 Q40 52 75 14 Q110 52 146 66 Q120 58 75 30 Q30 58 4 66 Z" fill="#fff" />
          <rect x="44" y="78" width="30" height="26" fill="#ffd36e" style={{ animation: "th-glow 3s ease-in-out infinite" }} />
          <path d="M59 78 V104 M44 91 H74" stroke="#6b3b2a" strokeWidth="3" />
          <rect x="88" y="84" width="22" height="41" fill="#3a1d12" />
          <rect x="102" y="20" width="14" height="30" fill="#5a3022" />
          <circle cx="40" cy="91" r="30" fill="#ffd36e" opacity="0.12" />
        </svg>
      )}
      {/* Сніг */}
      {flakes.map((f, i) => (
        <span
          key={i}
          className="absolute top-0 rounded-full bg-white"
          style={{ left: `${f.x}%`, width: f.s, height: f.s, opacity: f.o, filter: f.s > 7 ? "blur(1px)" : undefined, animation: `th-fall ${f.d}s linear ${f.delay}s infinite` }}
        />
      ))}
      {dense && <div className="absolute top-[18%] right-[8%] text-5xl" style={{ animation: "th-bob 6s ease-in-out infinite" }}>❄️</div>}
    </>
  );
}

// ---------------------------------------------------------------------------
// 🌻 Соняшникове поле: вечірнє небо, орнамент, пшениця, соняшники, світлячки
// ---------------------------------------------------------------------------

function Sunflower({ size }: { size: number }) {
  return (
    <svg width={size} height={size * 2.4} viewBox="0 0 100 240">
      <path d="M50 96 C 46 150, 54 190, 50 240" stroke="#2f6b2a" strokeWidth="7" fill="none" />
      <path d="M50 160 Q 22 140 10 156 Q 30 170 50 166 Z M51 190 Q 80 172 92 186 Q 72 200 51 196 Z" fill="#3e8a36" />
      <g transform="translate(50 50)">
        {Array.from({ length: 16 }, (_, i) => (
          <ellipse key={i} cx="0" cy="-34" rx="9" ry="20" fill={i % 2 ? "#ffcf33" : "#ffb703"} transform={`rotate(${i * 22.5})`} />
        ))}
        <circle r="22" fill="#5a3412" />
        <circle r="22" fill="url(#seeds)" />
      </g>
      <defs>
        <pattern id="seeds" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.3" fill="#2e1a08" />
        </pattern>
      </defs>
    </svg>
  );
}

const ORNAMENT: CSSProperties = {
  height: 22,
  background: `
    linear-gradient(45deg, transparent 35%, #d7263d 35% 65%, transparent 65%) 0 0 / 22px 22px,
    linear-gradient(-45deg, transparent 35%, #d7263d 35% 65%, transparent 65%) 0 0 / 22px 22px,
    linear-gradient(45deg, transparent 44%, #0b0f24 44% 56%, transparent 56%) 11px 0 / 22px 22px,
    linear-gradient(-45deg, transparent 44%, #0b0f24 44% 56%, transparent 56%) 11px 0 / 22px 22px,
    #fff9e6`,
  borderBlock: "3px solid #0b0f24",
};

export function SunflowerScene({ dense }: { dense: boolean }) {
  const flies = useBits(dense ? 26 : 10, 31, (r) => ({ x: r() * 100, y: 40 + r() * 50, d: 5 + r() * 6, delay: -r() * 8 }));
  const flowers = useBits(dense ? 9 : 5, 37, (r, i) => ({ x: (i / (dense ? 9 : 5)) * 100 + r() * 6, s: 40 + r() * 40, d: 5 + r() * 3, delay: -r() * 4 }));
  return (
    <>
      <Layer style={{ background: "linear-gradient(180deg, #0a1540 0%, #0f1d4a 35%, #3a3f8a 60%, #ff9a2e 80%, #ffcf33 90%)" }} />
      <Stars count={dense ? 40 : 16} seed={43} top={40} big={1.4} />
      {/* Хмари, що пливуть */}
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="absolute h-10 rounded-full bg-[#ffd9a8]/25 blur-md"
          style={{ top: `${18 + i * 12}%`, width: `${18 + i * 6}vw`, animation: `th-drift-x ${70 + i * 25}s linear ${-i * 30}s infinite` }}
        />
      ))}
      {/* Сонце, що сідає */}
      <div className="absolute left-[58%] rounded-full" style={{ bottom: "20%", width: "16vmin", height: "16vmin", background: "radial-gradient(circle, #fff3b0, #ffcf33 60%, #ff9a2e)", boxShadow: "0 0 90px 30px rgb(255 180 60 / 0.45)" }} />
      {/* Пшеничне поле */}
      <div
        className="absolute inset-x-0 bottom-0 h-[24%]"
        style={{
          background: "linear-gradient(180deg, #e8b04a, #b9832a 70%, #8a5d1c)",
          borderRadius: "50% 50% 0 0 / 28px 28px 0 0",
        }}
      />
      <div
        className="absolute inset-x-0 bottom-[20%] h-[6%] origin-bottom opacity-90"
        style={{
          backgroundImage: "linear-gradient(80deg, transparent 45%, #f3c463 45% 55%, transparent 55%), linear-gradient(100deg, transparent 45%, #d9a443 45% 55%, transparent 55%)",
          backgroundSize: "14px 100%, 18px 100%",
          animation: "th-sway 6s ease-in-out infinite",
        }}
      />
      {/* Соняшники */}
      {flowers.map((f, i) => (
        <div key={i} className="absolute bottom-0 origin-bottom" style={{ left: `${f.x}%`, animation: `th-sway ${f.d}s ease-in-out ${f.delay}s infinite` }}>
          <Sunflower size={f.s} />
        </div>
      ))}
      {/* Світлячки */}
      {flies.map((f, i) => (
        <span
          key={i}
          className="absolute rounded-full"
          style={{ left: `${f.x}%`, top: `${f.y}%`, width: 5, height: 5, background: "#fff6a0", boxShadow: "0 0 10px 3px #ffe75a", animation: `th-firefly ${f.d}s ease-in-out ${f.delay}s infinite` }}
        />
      ))}
      {/* Лелека */}
      {dense && (
        <div className="absolute top-[22%]" style={{ animation: "th-drift-x 48s linear -12s infinite" }}>
          <svg width="90" height="44" viewBox="0 0 90 44">
            <path d="M10 22 Q 30 4 46 20 Q 62 4 84 18 Q 62 14 50 24 Q 46 28 40 24 Q 28 14 10 22 Z" fill="#fff9e6" />
            <path d="M40 22 L28 30 M46 24 L20 26" stroke="#0b0f24" strokeWidth="2" />
            <path d="M50 22 L66 22 L80 26" stroke="#d7263d" strokeWidth="2.5" fill="none" />
          </svg>
        </div>
      )}
      {/* Вишитий орнамент угорі й унизу */}
      <div className="absolute inset-x-0 top-0" style={ORNAMENT} />
      <div className="absolute inset-x-0 bottom-0" style={ORNAMENT} />
    </>
  );
}

// ---------------------------------------------------------------------------
// 🎃 Моторошна ніч: місяць у хмарах, кажани, криві дерева, надгробки, гарбузи, туман
// ---------------------------------------------------------------------------

function Bat({ size }: { size: number }) {
  return (
    <svg width={size} height={size * 0.5} viewBox="0 0 100 50" style={{ animation: "th-flap 0.32s ease-in-out infinite", transformOrigin: "50% 40%" }}>
      <path d="M50 16 Q 44 6 40 14 Q 30 2 0 10 Q 14 18 12 30 Q 24 22 30 32 Q 38 22 46 28 L50 34 L54 28 Q 62 22 70 32 Q 76 22 88 30 Q 86 18 100 10 Q 70 2 60 14 Q 56 6 50 16 Z" fill="#07030d" />
      <circle cx="47" cy="17" r="1.5" fill="#ff8a1f" />
      <circle cx="53" cy="17" r="1.5" fill="#ff8a1f" />
    </svg>
  );
}

function Pumpkin({ size, delay }: { size: number; delay: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <circle cx="50" cy="62" r="46" fill="#ff8a1f" opacity="0.15" style={{ animation: `th-glow 2.4s ease-in-out ${delay}s infinite` }} />
      <path d="M48 26 Q 46 12 56 8" stroke="#3e5a1e" strokeWidth="6" fill="none" strokeLinecap="round" />
      <ellipse cx="32" cy="62" rx="22" ry="30" fill="#e86f12" />
      <ellipse cx="68" cy="62" rx="22" ry="30" fill="#e86f12" />
      <ellipse cx="50" cy="62" rx="24" ry="32" fill="#ff8a1f" />
      <g fill="#ffd54a" style={{ animation: `th-glow 1.2s ease-in-out ${delay}s infinite` }}>
        <path d="M32 52 L42 52 L37 42 Z M58 52 L68 52 L63 42 Z" />
        <path d="M30 70 Q 50 86 70 70 L64 72 L60 66 L55 74 L50 67 L45 74 L40 66 L36 72 Z" />
      </g>
    </svg>
  );
}

export function SpookyScene({ dense }: { dense: boolean }) {
  const bats = useBits(dense ? 7 : 3, 47, (r) => ({ y: 8 + r() * 30, s: 0.6 + r() * 0.8, d: 14 + r() * 14, delay: -r() * 25 }));
  return (
    <>
      <Layer style={{ background: "radial-gradient(ellipse at 75% 18%, #3b2a5e 0%, #1c0f30 35%, #120a1f 70%)" }} />
      <Stars count={dense ? 40 : 15} seed={53} top={55} big={1.3} color="#e8dcff" />
      {/* Місяць */}
      <div className="absolute top-[8%] right-[12%] rounded-full" style={{ width: "22vmin", height: "22vmin", background: "radial-gradient(circle at 40% 40%, #fffbe0, #f2e3a4 60%, #d8c37a)", boxShadow: "0 0 120px 30px rgb(255 240 180 / 0.25)" }}>
        <span className="absolute top-[30%] left-[25%] h-[14%] w-[14%] rounded-full bg-[#d8c37a]/70" />
        <span className="absolute top-[58%] left-[56%] h-[20%] w-[20%] rounded-full bg-[#d8c37a]/60" />
      </div>
      {/* Хмари через місяць */}
      {[0, 1].map((i) => (
        <div key={i} className="absolute h-12 rounded-full bg-[#2a1a44]/80 blur-sm" style={{ top: `${14 + i * 8}%`, width: "26vw", animation: `th-drift-x ${45 + i * 20}s linear ${-i * 22}s infinite` }} />
      ))}
      {/* Кажани */}
      {bats.map((b, i) => (
        <div key={i} className="absolute left-0" style={{ top: `${b.y}%`, "--s": b.s, animation: `th-bat ${b.d}s linear ${b.delay}s infinite` } as CSSProperties}>
          <Bat size={70} />
        </div>
      ))}
      {/* Криві дерева, пагорб і надгробки */}
      <svg className="absolute inset-x-0 bottom-0 h-[34%] w-full" viewBox="0 0 200 60" preserveAspectRatio="xMidYMax slice">
        <path d="M0 44 Q 50 30 100 42 T 200 38 V60 H0 Z" fill="#0b0614" />
        <path d="M18 44 L20 14 Q 14 8 8 10 M20 20 Q 28 12 34 14 M19 28 Q 10 24 6 28 M20 14 Q 22 6 26 4" stroke="#0b0614" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M170 40 L172 10 Q 180 4 186 8 M172 18 Q 162 12 158 16 M171 26 Q 182 22 188 26" stroke="#0b0614" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <g fill="#2a2238">
          <path d="M70 46 V38 Q 70 33 75 33 Q 80 33 80 38 V46 Z" />
          <path d="M92 45 V36 Q 92 30 98 30 Q 104 30 104 36 V45 Z" />
          <path d="M124 44 h3 v-8 h-3 z M120 38 h11 v3 h-11 z" />
        </g>
        <text x="94" y="40" fontSize="4" fill="#4a3d5e">R.I.P.</text>
      </svg>
      {/* Гарбузи */}
      <div className="absolute bottom-[3%] left-[30%]">
        <Pumpkin size={dense ? 90 : 60} delay={0} />
      </div>
      {dense && (
        <div className="absolute bottom-[5%] left-[52%]">
          <Pumpkin size={60} delay={-0.7} />
        </div>
      )}
      {/* Туман */}
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="absolute h-[16vh] rounded-full bg-[#b9a6d6]/10 blur-2xl"
          style={{ bottom: `${i * 6}%`, width: "60vw", animation: `th-drift-x ${40 + i * 15}s linear ${-i * 18}s infinite` }}
        />
      ))}
      {/* Павутина в кутку */}
      <svg className="absolute top-0 left-0" width={dense ? 200 : 120} height={dense ? 200 : 120} viewBox="0 0 100 100" fill="none" stroke="#fff" strokeOpacity="0.3" strokeWidth="0.8">
        <path d="M0 0 L100 0 M0 0 L95 40 M0 0 L70 75 M0 0 L35 95 M0 0 L0 100" />
        <path d="M22 0 Q 20 10 21 9 Q 16 16 15 15 Q 9 19 8 20 Q 2 22 0 22" />
        <path d="M45 0 Q 42 18 41 18 Q 34 32 31 30 Q 20 40 17 40 Q 5 44 0 45" />
        <path d="M70 0 Q 66 28 64 28 Q 52 48 48 46 Q 32 62 27 61 Q 10 68 0 70" />
      </svg>
      <div className="absolute top-[14%] left-[8%] text-4xl" style={{ animation: "th-bob 5s ease-in-out infinite" }}>
        🕷️
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// 👾 Ретро-аркада: піксельна сітка, загарбники, піксельні гори, ЕПТ-розгортка
// ---------------------------------------------------------------------------

const INVADER = ["00100000100", "00010001000", "00111111100", "01101110110", "11111111111", "10111111101", "10100000101", "00011011000"];

function Invader({ color, px }: { color: string; px: number }) {
  return (
    <svg width={11 * px} height={8 * px} viewBox="0 0 11 8" shapeRendering="crispEdges">
      {INVADER.flatMap((row, y) => [...row].map((c, x) => (c === "1" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={color} /> : null)))}
    </svg>
  );
}

export function ArcadeScene({ dense }: { dense: boolean }) {
  const pixels = useBits(dense ? 60 : 24, 59, (r) => ({ x: r() * 100, y: r() * 70, c: ["#fff23a", "#2ad1ff", "#ff4dd2", "#00e676"][Math.floor(r() * 4)], d: 1 + r() * 3, delay: -r() * 3 }));
  const rows = dense ? 3 : 2;
  const cols = dense ? 8 : 5;
  return (
    <>
      <Layer style={{ background: "#08080f" }} />
      {/* Піксельна сітка */}
      <Layer style={{ backgroundImage: "linear-gradient(rgb(42 209 255 / 0.07) 1px, transparent 1px), linear-gradient(90deg, rgb(42 209 255 / 0.07) 1px, transparent 1px)", backgroundSize: "24px 24px" }} />
      {/* Квадратні «зорі» */}
      {pixels.map((p, i) => (
        <span key={i} className="absolute" style={{ left: `${p.x}%`, top: `${p.y}%`, width: 4, height: 4, background: p.c, animation: `th-twinkle ${p.d}s steps(2) ${p.delay}s infinite` }} />
      ))}
      {/* Строй загарбників */}
      <div className="absolute top-[10%] left-[8%] flex flex-col gap-5 opacity-60" style={{ animation: "th-march 10s steps(10) infinite" }}>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex gap-8">
            {Array.from({ length: cols }, (_, c) => (
              <div key={c} style={{ animation: `th-flap 1s steps(2) ${-c * 0.1}s infinite` }}>
                <Invader color={["#ff4dd2", "#2ad1ff", "#00e676"][r % 3]} px={dense ? 5 : 3} />
              </div>
            ))}
          </div>
        ))}
      </div>
      {/* Піксельні гори */}
      <svg className="absolute inset-x-0 bottom-0 h-[22%] w-full" viewBox="0 0 64 12" preserveAspectRatio="none" shapeRendering="crispEdges">
        <path d="M0 12 V8 H4 V6 H8 V4 H12 V6 H16 V8 H20 V5 H24 V3 H28 V5 H32 V7 H36 V4 H40 V2 H44 V4 H48 V7 H52 V5 H56 V6 H60 V8 H64 V12 Z" fill="#262650" />
        <path d="M0 12 V10 H6 V9 H14 V10 H22 V8 H30 V10 H38 V9 H46 V10 H54 V9 H64 V12 Z" fill="#161630" />
      </svg>
      {/* Гравець-гармата */}
      {dense && (
        <svg className="absolute bottom-[6%] left-1/2 -translate-x-1/2" width={66} height={36} viewBox="0 0 11 6" shapeRendering="crispEdges" style={{ animation: "th-march 7s steps(14) infinite" }}>
          <path d="M5 0 H6 V1 H7 V2 H10 V3 H11 V6 H0 V3 H1 V2 H4 V1 H5 Z" fill="#00e676" />
        </svg>
      )}
    </>
  );
}

/** ЕПТ-екран: розгортка, віньєтка й смуга, що біжить — поверх усього інтерфейсу */
export function ArcadeOverlay() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60]">
      <div className="absolute inset-0" style={{ backgroundImage: "repeating-linear-gradient(180deg, rgb(0 0 0 / 0.14) 0 2px, transparent 2px 4px)" }} />
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at center, transparent 62%, rgb(0 0 0 / 0.5) 100%)" }} />
      <div className="absolute inset-x-0 top-0 h-24 opacity-[0.05]" style={{ background: "linear-gradient(180deg, transparent, #fff, transparent)", animation: "th-scan 7s linear infinite" }} />
    </div>
  );
}
