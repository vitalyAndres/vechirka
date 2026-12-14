import { useMemo } from "react";
import { useTheme } from "../lib/theme";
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

const BITS = ["🎈", "🎉", "✨", "⭐", "🎵", "🍕", "🥳", "💫", "🪩", "🍿", "🎲", "🛟"];

/**
 * Анімований фон: кольорові плями, що повільно пливуть, і емодзі-конфеті.
 * dense — більше деталей (для ТВ), на телефоні легше.
 */
export function Backdrop({ dense = false }: { dense?: boolean }) {
  const theme = useTheme();
  if (theme !== "party") {
    const Scene = SCENES[theme];
    return (
      <>
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night" data-scene={theme}>
          <Scene dense={dense} />
        </div>
        {theme === "arcade" && <ArcadeOverlay />}
      </>
    );
  }
  return <PartyScene dense={dense} />;
}

function PartyScene({ dense }: { dense: boolean }) {
  const bits = useMemo(
    () =>
      Array.from({ length: dense ? 16 : 7 }, (_, i) => ({
        emoji: BITS[i % BITS.length],
        left: (i * 61) % 100,
        delay: -((i * 7.3) % 22),
        duration: 18 + ((i * 5) % 14),
        size: 18 + ((i * 11) % 26),
      })),
    [dense],
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-night">
      <div className="animate-blob absolute -top-[20vh] -left-[10vw] h-[60vh] w-[60vh] rounded-full bg-buoy/25 blur-[90px]" />
      <div
        className="animate-blob absolute top-[30vh] -right-[15vw] h-[70vh] w-[70vh] rounded-full bg-grape/30 blur-[100px]"
        style={{ animationDelay: "-6s" }}
      />
      <div
        className="animate-blob absolute -bottom-[25vh] left-[20vw] h-[55vh] w-[55vh] rounded-full bg-mint/15 blur-[90px]"
        style={{ animationDelay: "-12s" }}
      />
      {/* Крапковий візерунок */}
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: "radial-gradient(#fff8ec 1.2px, transparent 1.2px)", backgroundSize: "26px 26px" }}
      />
      {bits.map((b, i) => (
        <span
          key={i}
          className="animate-drift absolute top-0 opacity-25"
          style={{ left: `${b.left}%`, animationDelay: `${b.delay}s`, animationDuration: `${b.duration}s`, fontSize: b.size }}
        >
          {b.emoji}
        </span>
      ))}
    </div>
  );
}
