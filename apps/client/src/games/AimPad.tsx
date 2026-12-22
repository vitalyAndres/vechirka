import { useEffect, useRef, useState, type PointerEvent } from "react";
import { buzz } from "../lib/sfx";

/**
 * Пульт удару на телефоні (Чапаєв, Міні-гольф): поля на телефоні немає — дивимося на ТВ.
 * Тягни від центру назад, як рогатку: напрям — протилежний, сила — що далі, то сильніше.
 * Вгору на телефоні = вгору на ТВ. Відпустив — приціл лишається, його можна підправити
 * кнопками, а б'є кнопка «Удар!».
 */
export interface PadAim {
  dx: number;
  dy: number;
  power: number;
}

interface Props {
  color: string;
  /** Початковий приціл (напрям) — коли змінюється resetKey */
  initial: PadAim;
  resetKey: string;
  enabled: boolean;
  /** Приціл змінився (надсилаємо на ТВ не частіше ніж раз на 150 мс) */
  onAim: (a: PadAim) => void;
  onShoot: (a: PadAim) => void;
  /** «Ватні руки»: найбільша сила */
  maxPower?: number;
  /** «Задом наперед»: полетить навпаки */
  flip?: boolean;
  minPower?: number;
  /** Під кнопкою є ще щось: пульт трохи менший, щоб усе вмістилося без прокрутки */
  compact?: boolean;
  /** Емодзі в центрі (аватарка) */
  label?: string;
  /** Напис на кнопці */
  action?: string;
}

const R = 88;
const ROT = (4 * Math.PI) / 180;

export function AimPad({ color, initial, resetKey, enabled, onAim, onShoot, maxPower = 1, flip = false, minPower = 0.06, label, compact = false, action = "💥 Удар!" }: Props) {
  const [aim, setAim] = useState<PadAim>(initial);
  const [finger, setFinger] = useState<{ x: number; y: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const lastSent = useRef(0);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setAim(initial);
    setFinger(null);
  }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (a: PadAim, now = false) => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = null;
    const go = () => {
      lastSent.current = performance.now();
      onAim(a);
    };
    if (now || performance.now() - lastSent.current > 150) go();
    else pending.current = setTimeout(go, 150);
  };

  const update = (a: PadAim, now = false) => {
    const next = { dx: a.dx, dy: a.dy, power: Math.max(0, Math.min(maxPower, a.power)) };
    if (Math.floor(next.power * 10) !== Math.floor(aim.power * 10)) buzz(5);
    setAim(next);
    send(next, now);
  };

  const toPad = (e: PointerEvent) => {
    const m = svg.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: p.x, y: p.y };
  };

  const fromFinger = (p: { x: number; y: number }) => {
    const len = Math.hypot(p.x, p.y);
    if (len < 6) return null;
    return { dx: -p.x / len, dy: -p.y / len, power: Math.min(1, (len - 6) / (R - 10)) };
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!enabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    buzz(12);
    const p = toPad(e);
    setFinger(p);
    const a = fromFinger(p);
    if (a) update(a);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!finger || !enabled) return;
    const p = toPad(e);
    setFinger(p);
    const a = fromFinger(p);
    if (a) update(a);
  };
  const up = () => {
    if (!finger) return;
    setFinger(null);
    send(aim, true);
  };

  const rotate = (k: number) => {
    const c = Math.cos(k * ROT);
    const s = Math.sin(k * ROT);
    update({ dx: aim.dx * c - aim.dy * s, dy: aim.dx * s + aim.dy * c, power: aim.power }, true);
  };

  // Стрілка показує, куди полетить насправді
  const f = flip ? -1 : 1;
  const ax = aim.dx * f;
  const ay = aim.dy * f;
  const len = 26 + aim.power * 62;
  const arrowColor = aim.power > 0.8 ? "#ff4d4f" : aim.power > 0.5 ? "#ffc53d" : "#73d13d";
  const ang = Math.atan2(ay, ax);
  const tip = { x: ax * len, y: ay * len };
  const ready = enabled && aim.power >= minPower;

  return (
    <div className={`flex w-full flex-col items-center gap-3 ${enabled ? "" : "opacity-50"}`}>
      <svg
        ref={svg}
        viewBox="-100 -100 200 200"
        className={`aspect-square w-full touch-none select-none ${compact ? "max-w-[min(340px,34dvh)]" : "max-w-[min(340px,38dvh)]"}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        data-testid="aim-pad"
      >
        <circle r={R + 8} fill="#1a1036" stroke="#0d0720" strokeWidth={4} />
        <circle r={R} fill="none" stroke="#fff8ec" strokeOpacity={0.12} strokeWidth={2} strokeDasharray="4 6" />
        <circle r={R * 0.5} fill="none" stroke="#fff8ec" strokeOpacity={0.08} strokeWidth={2} />
        {/* Підказки сторін: вгору — це вгору на ТВ */}
        <text y={-R + 14} textAnchor="middle" fontSize={10} fontWeight={900} fill="#fff8ec" opacity={0.35}>
          ▲ до верху екрана
        </text>
        {finger && <line x1={0} y1={0} x2={finger.x} y2={finger.y} stroke="#fff8ec" strokeOpacity={0.5} strokeWidth={5} strokeLinecap="round" />}
        {aim.power > 0 && (
          <g>
            <line x1={ax * 18} y1={ay * 18} x2={tip.x} y2={tip.y} stroke={arrowColor} strokeWidth={8} strokeLinecap="round" />
            <polygon
              points={`${tip.x + Math.cos(ang) * 12},${tip.y + Math.sin(ang) * 12} ${tip.x + Math.cos(ang + 2.4) * 11},${tip.y + Math.sin(ang + 2.4) * 11} ${tip.x + Math.cos(ang - 2.4) * 11},${tip.y + Math.sin(ang - 2.4) * 11}`}
              fill={arrowColor}
              stroke="#0d0720"
              strokeWidth={2}
            />
          </g>
        )}
        {aim.power === 0 && (
          <line x1={aim.dx * f * 18} y1={aim.dy * f * 18} x2={aim.dx * f * 40} y2={aim.dy * f * 40} stroke="#fff8ec" strokeOpacity={0.4} strokeWidth={5} strokeDasharray="4 5" strokeLinecap="round" />
        )}
        <circle r={16} fill={color} stroke="#0d0720" strokeWidth={4} />
        {label && (
          <text y={1} fontSize={15} textAnchor="middle" dominantBaseline="middle">
            {label}
          </text>
        )}
      </svg>
      <div className="grid w-full max-w-[340px] grid-cols-4 gap-2">
        <PadBtn onClick={() => rotate(-1)} disabled={!enabled} label="⟲" />
        <PadBtn onClick={() => rotate(1)} disabled={!enabled} label="⟳" />
        <PadBtn onClick={() => update({ ...aim, power: Math.round((aim.power - 0.05) * 100) / 100 }, true)} disabled={!enabled} label="−" />
        <PadBtn onClick={() => update({ ...aim, power: Math.round((aim.power + 0.05) * 100) / 100 }, true)} disabled={!enabled} label="+" />
      </div>
      <button
        className={`btn-primary sticky bottom-3 z-10 w-full max-w-[340px] py-3 text-2xl ${ready ? "" : "opacity-50"}`}
        disabled={!ready}
        onClick={() => {
          buzz(40);
          onShoot(aim);
        }}
        data-testid="shoot"
      >
        {action} · {Math.round(aim.power * 100)}%
      </button>
    </div>
  );
}

function PadBtn({ onClick, disabled, label }: { onClick: () => void; disabled: boolean; label: string }) {
  return (
    <button className="sticker-sm bg-night-2 py-2 font-display text-2xl font-black text-cream active:translate-y-0.5" disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
}
