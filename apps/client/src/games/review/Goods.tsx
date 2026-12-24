import type { ReactNode } from "react";
import type { ReviewGoodsId } from "@vechirka/shared";

/** Товари, намальовані як на коробці: 120×120, один контур, кілька плям кольору */
const ART: Record<ReviewGoodsId, ReactNode> = {
  washer: (
    <>
      <path d="M22 10h76v100H22z" fill="#f7f4ec" />
      <path d="M22 30h76" />
      <circle cx="60" cy="70" r="28" fill="#9fb4c4" />
      <circle cx="60" cy="70" r="19" fill="#4f8fd0" />
      <path d="M43 74q9-10 17 0t17 0" stroke="#fff" />
      <path d="M32 20h18" />
      <circle cx="84" cy="20" r="4" fill="#e0483a" />
    </>
  ),
  hotel: (
    <>
      <path d="M10 104V34M110 104V66" />
      <path d="M10 66h100v24H10z" fill="#e0483a" />
      <path d="M10 66q0-22 24-22h52q24 0 24 22z" fill="#f7f4ec" />
      <path d="M20 50q0-12 14-12h10q12 0 12 12v6H20z" fill="#ffd152" />
      <path d="M78 14l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#ffd152" strokeWidth={3.5} />
    </>
  ),
  vacuum: (
    <>
      <path d="M70 74Q104 60 92 32 82 10 56 16 30 22 28 92" fill="none" strokeWidth={12} />
      <path d="M70 74Q104 60 92 32 82 10 56 16 30 22 28 92" fill="none" stroke="#9fb4c4" strokeWidth={5} />
      <path d="M44 74q0-22 26-22t36 22v20H44z" fill="#e0483a" />
      <circle cx="58" cy="98" r="10" fill="#33404d" />
      <circle cx="94" cy="98" r="10" fill="#33404d" />
      <path d="M12 92h30v12H12z" fill="#33404d" />
    </>
  ),
  sofa: (
    <>
      <path d="M20 60V40q0-12 12-12h56q12 0 12 12v20" fill="#3fa07c" />
      <path d="M60 30v34" />
      <path d="M8 56q0-8 9-8t9 8v14h68V56q0-8 9-8t9 8v36H8z" fill="#58bd97" />
      <path d="M18 92v12M102 92v12" />
      <path d="M74 70q-8-6 0-11t0-11 0-11 2-9" fill="none" stroke="#c98a1c" strokeWidth={4} />
    </>
  ),
  scooter: (
    <>
      <path d="M34 92h44Q80 70 90 60L82 20" fill="none" strokeWidth={13} />
      <path d="M34 92h44Q80 70 90 60L82 20" fill="none" stroke="#9bd04b" strokeWidth={6} />
      <path d="M64 24l34-8" strokeWidth={8} />
      <circle cx="26" cy="96" r="12" fill="#f7f4ec" />
      <circle cx="94" cy="96" r="12" fill="#f7f4ec" />
    </>
  ),
  pizza: (
    <>
      <path d="M12 26q48-26 96 0L60 110z" fill="#ffd152" />
      <path d="M10 28q50-28 100 0" fill="none" strokeWidth={15} />
      <path d="M10 28q50-28 100 0" fill="none" stroke="#d2833a" strokeWidth={8} />
      <circle cx="46" cy="46" r="8" fill="#e0483a" />
      <circle cx="74" cy="50" r="8" fill="#e0483a" />
      <circle cx="60" cy="76" r="7" fill="#e0483a" />
    </>
  ),
  coffee: (
    <>
      <path d="M22 12h76v26H22zM22 38h22v52H22zM16 90h88v16H16z" fill="#33404d" />
      <path d="M58 38h20v10H58z" fill="#9fb4c4" />
      <path d="M52 62h32v18q0 10-10 10H62q-10 0-10-10z" fill="#f7f4ec" />
      <path d="M84 66q12 0 10 9t-12 6" fill="none" />
      <circle cx="84" cy="25" r="5" fill="#e0483a" />
      <path d="M68 50v8" stroke="#8a4b22" />
    </>
  ),
  gym: (
    <>
      <path d="M8 60h104" strokeWidth={12} />
      <path d="M8 60h104" stroke="#9fb4c4" strokeWidth={5} />
      <path d="M20 32h14v56H20zM86 32h14v56H86z" fill="#e0483a" />
      <path d="M36 42h10v36H36zM74 42h10v36H74z" fill="#33404d" />
    </>
  ),
  ride: (
    <>
      <path d="M60 60L34 110M60 60l26 50M24 110h72" fill="none" />
      <circle cx="60" cy="54" r="40" fill="#cfe3f4" />
      <path d="M60 14v80M20 54h80M32 26l56 56M88 26L32 82" strokeWidth={3} />
      {[
        [60, 14, "#e0483a"],
        [100, 54, "#ffd152"],
        [60, 94, "#3fa07c"],
        [20, 54, "#ffd152"],
        [32, 26, "#3fa07c"],
        [88, 26, "#4f8fd0"],
        [88, 82, "#e0483a"],
        [32, 82, "#4f8fd0"],
      ].map(([x, y, c]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="8" fill={c as string} strokeWidth={3.5} />
      ))}
    </>
  ),
  fridge: (
    <>
      <path d="M28 8h64v100H28z" fill="#cfe3f4" />
      <path d="M28 44h64M40 20v14M40 54v24" />
      <path d="M34 108v6M86 108v6" />
      <path d="M66 62q0-7 6-7t6 7q6-3 8 3t-14 14q-16-8-14-14t8-3z" fill="#e0483a" strokeWidth={3} />
    </>
  ),
  mower: (
    <>
      <path d="M36 74L12 18h16" fill="none" strokeWidth={8} />
      <path d="M32 72h64l12 20H26z" fill="#3fa07c" />
      <path d="M52 52h28v20H52z" fill="#e0483a" />
      <path d="M58 46h16" strokeWidth={8} />
      <circle cx="40" cy="96" r="11" fill="#33404d" />
      <circle cx="92" cy="96" r="11" fill="#33404d" />
      <path d="M56 110l3-10M66 110l2-10M76 110l1-10" stroke="#3fa07c" strokeWidth={4} />
    </>
  ),
  course: (
    <>
      <circle cx="60" cy="60" r="48" fill="none" strokeWidth={18} />
      <circle cx="60" cy="60" r="48" fill="none" stroke="#33404d" strokeWidth={9} />
      <path d="M16 54q44-14 88 0l-28 16-8 34H52l-8-34z" fill="#9fb4c4" />
      <circle cx="60" cy="64" r="10" fill="#ffd152" />
    </>
  ),
};

export function GoodsArt({ id, className, ...box }: { id: ReviewGoodsId; className?: string; x?: number; y?: number; width?: number; height?: number }) {
  return (
    <svg viewBox="0 0 120 120" className={className} {...box} aria-hidden>
      <g stroke="#22160f" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
        {ART[id]}
      </g>
    </svg>
  );
}

/** Картонна коробка з товаром на боці. state: open — чекає, taped — запечатана, burst — розчинилась */
export function Box({ goods, state, wobble }: { goods: ReviewGoodsId; state: "open" | "taped" | "burst"; wobble?: boolean }) {
  return (
    <svg viewBox="0 0 260 230" className={`pvz-box ${wobble ? "pvz-wobble" : ""}`} aria-hidden>
      <g stroke="#22160f" strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
        <ellipse cx="130" cy="218" rx="112" ry="9" fill="#22160f" stroke="none" opacity=".35" />
        {state === "taped" ? (
          <>
            <path d="M22 66L48 36H212L238 66z" fill="#e6bb83" />
            <path d="M112 36h36l6 30h-48z" fill="#f4e3b2" strokeWidth={4} />
          </>
        ) : (
          <>
            <path d="M22 66L48 40H212L238 66z" fill="#6f4522" />
            <path d="M22 66L2 28 30 12 48 40zM238 66l20-38-28-16-18 28z" fill="#e6bb83" />
            {state === "burst" && <path d="M48 40L60 8H200l12 32z" fill="#c78f52" />}
          </>
        )}
        <path d="M22 66H238V214H22z" fill="#d39f63" />
        {state === "taped" && <path d="M106 66h48v26l-8-5-8 5-8-5-8 5-8-5-8 5z" fill="#f4e3b2" strokeWidth={4} />}
        {state === "open" && <path d="M22 66L38 96H222L238 66" fill="#e6bb83" />}
        <path d="M78 102h104v102H78z" fill="#fffdf6" strokeWidth={4} />
        <path d="M196 196v-18m-7 7l7-8 7 8M216 196v-18m-7 7l7-8 7 8" fill="none" strokeWidth={4} />
        <path d="M40 176h18v8q0 8-9 8t-9-8zM49 192v10M42 204h14" fill="none" strokeWidth={4} />
        <GoodsArt id={goods} x={85} y={108} width={90} height={90} />
      </g>
    </svg>
  );
}

export function Star({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden>
      <path d="M20 3l5.2 11 12 1.5-8.9 8.3 2.400 12L20 29.800 9.300 35.800l2.400-12L2.800 15.500l12-1.500z" fill={on ? "#ffb81f" : "#fffdf6"} stroke="#22160f" strokeWidth={3} strokeLinejoin="round" />
    </svg>
  );
}
