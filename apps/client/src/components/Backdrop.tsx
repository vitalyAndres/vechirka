import { useMemo } from "react";
import { useTheme } from "../lib/theme";
import { BeatLayer } from "./BeatLayer";
import { ArcadeOverlay, ArcadeScene, NeonScene, OceanScene, SpaceScene, SpookyScene, SunflowerScene, WinterScene } from "./themes/scenes";

const SCENES = {
  neon: NeonScene,
  ocean: OceanScene,
  space: SpaceScene,
  winter: WinterScene,
  sunflower: SunflowerScene,
  spooky: SpookyScene,
  arcade: ArcadeScene,
} as const;

/** Зерно плівки/паперу: шум SVG, що лягає поверх тла */
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.6 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;

function Grain({ opacity, blend = "normal" }: { opacity: number; blend?: "normal" | "multiply" | "overlay" }) {
  return <div className="absolute inset-0" style={{ backgroundImage: GRAIN, opacity, mixBlendMode: blend }} />;
}

/**
 * Анімований фон теми. dense — більше деталей (для ТВ), на телефоні легше.
 */
export function Backdrop({ dense = false }: { dense?: boolean }) {
  const theme = useTheme();
  if (theme === "graphite" || theme === "paper" || theme === "swiss") return <StrictScene theme={theme} />;
  if (theme !== "party") {
    const Scene = SCENES[theme];
    return (
      <>
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night" data-scene={theme}>
          <Scene dense={dense} />
          {dense && <BeatLayer />}
        </div>
        {theme === "arcade" && <ArcadeOverlay />}
      </>
    );
  }
  return <PartyScene dense={dense} />;
}

/** Строгі теми: майже порожнє тло — світло, зерно, сітка. Нічого не рухається. */
function StrictScene({ theme }: { theme: "graphite" | "paper" | "swiss" }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night" data-scene={theme}>
      {theme === "graphite" && (
        <>
          <div className="absolute inset-0" style={{ background: "radial-gradient(1400px 700px at 50% -15%, rgb(255 255 255 / 0.07), transparent 70%)" }} />
          <Grain opacity={0.05} blend="overlay" />
        </>
      )}
      {theme === "paper" && (
        <>
          <Grain opacity={0.09} blend="multiply" />
          {/* Подвійна лінійка, як під шапкою газети */}
          <div className="absolute inset-x-[3vw] top-3 h-[5px] border-y border-ink/70" />
          <div className="absolute inset-x-[3vw] bottom-3 h-px bg-ink/40" />
        </>
      )}
      {theme === "swiss" && (
        <>
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: "linear-gradient(90deg, rgb(0 0 0 / 0.045) 1px, transparent 1px)",
              backgroundSize: "calc(100% / 12) 100%",
            }}
          />
          <div className="absolute top-0 left-0 h-full w-[10px] bg-buoy" />
          <div className="absolute right-[4vw] bottom-[6vh] h-[2px] w-[22vw] bg-ink" />
        </>
      )}
    </div>
  );
}

/** Паперове конфеті: смужки, кола, трикутники й «серпантин» у кольорах теми */
const CONFETTI_COLORS = ["var(--color-buoy)", "var(--color-sun)", "var(--color-mint)", "var(--color-pink)", "var(--color-sky)"];
function ConfettiPiece({ kind, color }: { kind: number; color: string }) {
  if (kind === 0) return <div style={{ width: 7, height: 15, background: color, borderRadius: 1 }} />;
  if (kind === 1) return <div style={{ width: 9, height: 9, background: color, borderRadius: "50%" }} />;
  if (kind === 2)
    return (
      <svg width="12" height="11" viewBox="0 0 12 11">
        <path d="M6 0 12 11H0z" fill={color} />
      </svg>
    );
  return (
    <svg width="22" height="10" viewBox="0 0 22 10" fill="none">
      <path d="M1 5c3-5 5 5 8 0s5 5 8 0 3-3 4-2" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function PartyScene({ dense }: { dense: boolean }) {
  const bits = useMemo(
    () =>
      Array.from({ length: dense ? 26 : 12 }, (_, i) => ({
        kind: i % 4,
        color: CONFETTI_COLORS[(i * 3) % CONFETTI_COLORS.length],
        left: (i * 37 + 11) % 100,
        delay: -((i * 7.3) % 26),
        duration: 20 + ((i * 5) % 16),
        scale: 0.8 + ((i * 13) % 7) / 10,
      })),
    [dense],
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night" data-scene="party">
      {/* Два теплі прожектори зі стелі */}
      <div
        className="absolute -top-[10vh] left-[12vw] h-[120vh] w-[36vw] origin-top"
        style={{ background: "linear-gradient(180deg, color-mix(in oklab, var(--color-sun) 16%, transparent), transparent 75%)", clipPath: "polygon(42% 0, 58% 0, 100% 100%, 0 100%)", animation: "th-sway 14s ease-in-out infinite" }}
      >
        {/* Спалах прожектора на удар баса (лише на ТВ, коли грає музика) */}
        <div className="beat-flash absolute inset-0" style={{ background: "linear-gradient(180deg, color-mix(in oklab, var(--color-sun) 58%, transparent), transparent 78%)" }} />
      </div>
      <div
        className="absolute -top-[10vh] right-[10vw] h-[120vh] w-[34vw] origin-top"
        style={{ background: "linear-gradient(180deg, color-mix(in oklab, var(--color-pink) 14%, transparent), transparent 75%)", clipPath: "polygon(42% 0, 58% 0, 100% 100%, 0 100%)", animation: "th-sway 17s ease-in-out infinite reverse" }}
      >
        <div className="beat-flash absolute inset-0" style={{ background: "linear-gradient(180deg, color-mix(in oklab, var(--color-pink) 52%, transparent), transparent 78%)" }} />
      </div>
      {/* Тепле світло знизу, як від лампи */}
      <div className="absolute inset-x-0 bottom-0 h-[40vh]" style={{ background: "radial-gradient(60% 100% at 50% 100%, color-mix(in oklab, var(--color-tangerine) 12%, transparent), transparent)" }} />
      {bits.map((b, i) => (
        <span
          key={i}
          className="absolute top-0 opacity-70"
          style={{ left: `${b.left}%`, animation: `th-fall ${b.duration}s linear ${b.delay}s infinite`, scale: String(b.scale) }}
        >
          <ConfettiPiece kind={b.kind} color={b.color} />
        </span>
      ))}
      {dense && <BeatLayer />}
      <Grain opacity={0.07} blend="overlay" />
    </div>
  );
}
