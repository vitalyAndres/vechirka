import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { ALB_CONTACT_MS, ALB_TOTAL_MS, ServerMsg, type AlbAct } from "@vechirka/shared";
import { buzz, sfx } from "../lib/sfx";
import { speak, currentPersona } from "../lib/speech";
import { albatrossLine } from "../lib/persona";

/**
 * Альбатрос Шкодько: довга шия з головою вигинається з-за нижнього краю екрана,
 * роззирається, кліпає, цілиться — і клює або хапає дзьобом ціль (елемент з data-alb).
 * Жодних спливаючих повідомлень: лише анімація, звук і (на ТВ) голос ведучого.
 */

type V = { x: number; y: number };
const v = (x: number, y: number): V => ({ x, y });
const add = (a: V, b: V) => v(a.x + b.x, a.y + b.y);
const sub = (a: V, b: V) => v(a.x - b.x, a.y - b.y);
const mul = (a: V, k: number) => v(a.x * k, a.y * k);
const len = (a: V) => Math.hypot(a.x, a.y) || 1;
const norm = (a: V) => mul(a, 1 / len(a));
const lerp = (a: V, b: V, k: number) => v(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
const rot = (a: V, t: number) => v(a.x * Math.cos(t) - a.y * Math.sin(t), a.x * Math.sin(t) + a.y * Math.cos(t));
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeIn = (x: number) => Math.pow(clamp01(x), 3);
const easeOutBack = (x: number) => {
  const c = 1.6;
  const t = clamp01(x) - 1;
  return 1 + (c + 1) * t * t * t + c * t * t;
};

/** Кінчик дзьоба в системі голови (голова дивиться вздовж +x, шия кріпиться в 0,0) */
const TIP = v(139, 6);
/** Інтервал між клюваннями, мс */
const PECK_GAP = 320;
const EXIT_MS = 850;

interface Show {
  id: number;
  start: number;
  kind: AlbAct["kind"];
  pecks: number;
  loot: string | null;
  /** Тримає здобич від самого початку (ТВ показує вкрадене з телефона) */
  carryFromStart: boolean;
  base: V;
  hover: V;
  target: V;
  angle: number;
  scale: number;
}

interface Bit {
  born: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
}

function makeShow(act: AlbAct, el: Element | null, mode: "tv" | "phone", opts: { carry?: boolean } = {}): Show {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const scale = mode === "tv" ? Math.min(W, H * 1.6) / 950 : Math.min(W, 520) / 560;
  let target: V;
  let kind = act.kind;
  const r = el?.getBoundingClientRect();
  if (r && r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < H) {
    const [fx, fy] = act.at ?? [0.5, 0.5];
    target = v(r.left + r.width * fx, r.top + r.height * fy);
  } else {
    // Цілі немає (екран змінився) — просто визирає
    kind = "peek";
    target = v(W * (0.25 + Math.random() * 0.5), H * (mode === "tv" ? 0.74 : 0.6));
  }
  const left = target.x < W / 2;
  // На ТВ шия росте знизу; на вузькому телефоні — збоку, щоб голова не ховалась за нижнім краєм
  const base =
    mode === "phone"
      ? v(left ? -40 * scale : W + 40 * scale, Math.min(H + 60 * scale, target.y + H * 0.18))
      : v(left ? Math.max(-30 * scale, target.x - W * 0.22) : Math.min(W + 30 * scale, target.x + W * 0.22), H + 90 * scale);
  const back = norm(sub(base, target));
  let hover = kind === "peek" ? target : add(add(target, mul(back, 105 * scale)), v(0, -30 * scale));
  // Голова має лишатись на екрані, навіть коли ціль біля краю
  const m = (mode === "phone" ? 125 : 70) * scale;
  hover = v(Math.min(W - m, Math.max(m, hover.x)), Math.min(H - m * 1.3, hover.y));
  // Голова дивиться на ціль; для «визирання» — трохи вбік від центру
  const dir = kind === "peek" ? v(left ? 1 : -1, -0.35) : sub(target, hover);
  return {
    id: act.id,
    start: performance.now(),
    kind,
    pecks: kind === "peck" ? Math.max(1, act.pecks ?? 2) : kind === "grab" ? 1 : 0,
    loot: act.loot ?? null,
    carryFromStart: !!opts.carry,
    base,
    hover,
    target,
    angle: Math.atan2(dir.y, dir.x),
    scale,
  };
}

interface Pose {
  neck: V;
  angle: number;
  open: number;
  blink: boolean;
  carry: boolean;
}

/** Де голова в момент t (мс від початку появи) */
function pose(s: Show, t: number): Pose {
  const C = ALB_CONTACT_MS;
  const T = ALB_TOTAL_MS;
  const tipOff = (a: number) => mul(rot(TIP, a), s.scale);
  const atHover = sub(s.hover, tipOff(s.angle));
  const off = add(s.base, v(0, 60 * s.scale));
  const blink = (t > 1050 && t < 1130) || (t > 2950 && t < 3030);
  const lastJab = C + (s.pecks - 1) * PECK_GAP;
  let neck = atHover;
  let angle = s.angle;
  let open = 0;
  let carry = s.carryFromStart;

  if (t < 800) {
    const k = easeOutBack(t / 800);
    neck = lerp(off, atHover, k);
    angle = s.angle + 0.5 * (1 - k) * (Math.cos(s.angle) >= 0 ? -1 : 1);
  } else if (t >= T - EXIT_MS) {
    const k = easeIn((t - (T - EXIT_MS)) / EXIT_MS);
    neck = lerp(atHover, off, k);
    angle = s.angle - 0.35 * k * (Math.cos(s.angle) >= 0 ? 1 : -1);
    carry = carry || (s.kind === "grab" && t > C);
  } else if (s.kind === "peek") {
    // Роззирається, нахиляє голову, раз розкриває дзьоб («ка-а-ак!»)
    const p = (t - 800) / 1000;
    angle = s.angle + 0.42 * Math.sin(p * Math.PI * 1.3) - 0.12 * Math.sin(p * Math.PI * 4.1);
    neck = add(atHover, v(Math.sin(p * 5) * 6 * s.scale, Math.sin(p * 7) * 5 * s.scale));
    open = t > 1700 && t < 2300 ? Math.sin(((t - 1700) / 600) * Math.PI) : carry ? 0.25 + 0.25 * Math.sin(t / 90) : 0;
  } else if (t < C - 260) {
    // Придивляється до цілі
    const p = (t - 800) / 600;
    angle = s.angle + 0.3 * Math.sin(p * Math.PI * 1.5);
    neck = add(atHover, v(0, Math.sin(p * 9) * 4 * s.scale));
  } else if (t <= lastJab + 250) {
    // Замах і клювання: перший удар — рівно в ALB_CONTACT_MS
    const contact = sub(s.target, tipOff(s.angle));
    const windup = sub(atHover, mul(norm(sub(s.target, s.hover)), 28 * s.scale));
    open = s.kind === "grab" ? (t < C ? 1 : 0) : 0.35;
    carry = carry || (s.kind === "grab" && t >= C);
    if (t < C - 90) neck = lerp(atHover, windup, easeOut((t - (C - 260)) / 170));
    else {
      const k = Math.round((t - C) / PECK_GAP);
      const jab = C + Math.max(0, Math.min(s.pecks - 1, k)) * PECK_GAP;
      const d = t - jab;
      // Різкий удар, мить на цілі, повільніше назад
      const depth = d < 0 ? easeIn(1 + d / 110) : d < 90 ? 1 : 1 - easeOut((d - 90) / 160);
      neck = lerp(windup, contact, clamp01(depth));
    }
  } else {
    // Гордо трусить головою (зі здобиччю — жує)
    const p = (t - lastJab - 250) / 400;
    angle = s.angle + (s.kind === "grab" ? 0.3 * Math.sin(p * Math.PI * 3) : 0.18 * Math.sin(p * Math.PI * 2));
    neck = add(atHover, v(0, -Math.abs(Math.sin(p * 6)) * 6 * s.scale));
    carry = carry || s.kind === "grab";
    open = carry ? 0.15 + 0.15 * Math.sin(t / 80) : 0;
  }
  return { neck, angle, open, blink, carry };
}

/** Голова в системі координат голови (дивиться вздовж +x) */
function Head({ open, blink }: { open: number; blink: boolean }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      {/* Нижня щелепа — відкривається */}
      <g transform={`rotate(${open * 26} 60 4)`}>
        <path d="M58 3 L122 5 C129 7 129 12 121 13 L62 16 Z" fill="#f0ae55" stroke="#0d0720" strokeWidth={4} />
      </g>
      {/* Голова */}
      <ellipse cx={30} cy={-2} rx={38} ry={29} fill="#fffaf2" stroke="#0d0720" strokeWidth={4.5} />
      <path d="M2 18 Q20 30 44 24" fill="none" stroke="#d9d2e6" strokeWidth={5} />
      {/* Темна «брова» альбатроса */}
      <path d="M26 -21 Q46 -30 63 -15 Q46 -20 29 -13 Z" fill="#6c6684" />
      {/* Верхня щелепа з гачком */}
      <path d="M56 -14 C84 -15 114 -11 134 -5 C143 -2 145 7 137 10 C135 5 131 3 124 3 L58 5 Z" fill="#f8cd7a" stroke="#0d0720" strokeWidth={4} />
      <path d="M128 -4 C141 -2 144 6 137 10 C136 6 133 3 127 2 Z" fill="#e48a3e" />
      <path d="M64 -4 L118 -2" stroke="#d99a45" strokeWidth={2.5} fill="none" />
      <circle cx={67} cy={-6} r={2.4} fill="#0d0720" opacity={0.7} />
      {/* Око */}
      {blink ? (
        <path d="M43 -9 Q50 -5 57 -9" stroke="#0d0720" strokeWidth={4} fill="none" />
      ) : (
        <g>
          <circle cx={50} cy={-9} r={7} fill="#0d0720" />
          <circle cx={52.5} cy={-11.5} r={2.4} fill="#fff" />
        </g>
      )}
      {/* Чубчик */}
      <path d="M4 -24 Q-2 -40 12 -36 Q10 -46 22 -38" fill="none" stroke="#0d0720" strokeWidth={3.5} />
    </g>
  );
}

function Bird({ s, t, bits }: { s: Show; t: number; bits: Bit[] }) {
  const p = pose(s, t);
  const W = window.innerWidth;
  const sc = s.scale;
  const facing = Math.cos(p.angle) >= 0 ? 1 : -1;
  const L = len(sub(p.neck, s.base));
  const c1 = add(s.base, v(Math.sin(t / 260) * 26 * sc, -L * 0.55));
  const c2 = sub(p.neck, mul(rot(v(1, 0), p.angle), L * 0.33));
  const d = `M${s.base.x} ${s.base.y} C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p.neck.x} ${p.neck.y}`;
  const tip = add(p.neck, mul(rot(TIP, p.angle), sc));
  const deg = (p.angle * 180) / Math.PI;
  const loot = p.carry && s.loot ? (s.loot.length > 22 ? s.loot.slice(0, 21) + "…" : s.loot) : null;
  const lootW = loot ? Math.max(40, loot.length * 11 + 24) * sc : 0;
  return (
    <svg className="pointer-events-none fixed inset-0 z-[60] h-full w-full overflow-visible" width={W} height={window.innerHeight}>
      {/* Шия: обведення, біле пір'я і легка тінь */}
      <path d={d} fill="none" stroke="#0d0720" strokeWidth={40 * sc} strokeLinecap="round" />
      <path d={d} fill="none" stroke="#fffaf2" strokeWidth={31 * sc} strokeLinecap="round" />
      <path d={d} fill="none" stroke="#e7e0f0" strokeWidth={9 * sc} strokeLinecap="round" transform={`translate(${-7 * sc} ${4 * sc})`} opacity={0.8} />
      <g transform={`translate(${p.neck.x} ${p.neck.y}) rotate(${deg}) scale(${sc} ${sc * facing})`}>
        <Head open={p.open} blink={p.blink} />
      </g>
      {/* Здобич звисає з кінчика дзьоба вперед — не закриває голову */}
      {loot && (
        <g transform={`translate(${tip.x} ${tip.y}) rotate(${Math.sin(t / 110) * 7 + 12 * facing})`}>
          <rect x={facing > 0 ? -12 * sc : -lootW + 12 * sc} y={-6 * sc} width={lootW} height={28 * sc} rx={9 * sc} fill="#ffc53d" stroke="#0d0720" strokeWidth={3 * sc} />
          <text x={facing > 0 ? -12 * sc + lootW / 2 : 12 * sc - lootW / 2} y={13 * sc} textAnchor="middle" fontSize={15 * sc} fontWeight={900} fill="#0d0720" fontFamily="system-ui, sans-serif">
            {loot}
          </text>
        </g>
      )}
      {bits.map((b, i) => {
        const age = (performance.now() - b.born) / 1000;
        return (
          <ellipse
            key={i}
            cx={b.x + b.vx * age}
            cy={b.y + b.vy * age + 260 * age * age}
            rx={b.r}
            ry={b.r * 0.55}
            fill={b.color}
            stroke="#0d0720"
            strokeWidth={1.5}
            opacity={1 - age / 0.9}
            transform={`rotate(${age * 400 + i * 40} ${b.x + b.vx * age} ${b.y + b.vy * age + 260 * age * age})`}
          />
        );
      })}
    </svg>
  );
}

/**
 * Шар з альбатросом. ТВ (mode="tv") показує пакості на полі й хизується краденим із телефонів;
 * телефон показує лише те, що діється саме з ним.
 */
export function AlbatrossLayer({ room, mode, meId }: { room: Room; mode: "tv" | "phone"; meId?: string }) {
  const [show, setShow] = useState<Show | null>(null);
  const [, setTick] = useState(0);
  const bits = useRef<Bit[]>([]);
  const hits = useRef(new Set<number>());

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const off = room.onMessage(ServerMsg.Albatross, (act: AlbAct) => {
      if (mode === "phone" && act.phone !== meId) return;
      // Для автотестів: що й коли витворив альбатрос
      (window as unknown as { __alb?: unknown }).__alb = { ...act, mode, at: Date.now() };
      if (mode === "phone") {
        const el = act.el ? document.querySelector(`[data-alb="${act.el}"]`) : null;
        setShow(makeShow(act, el, "phone"));
        buzz(60);
        return;
      }
      if (act.say) speak(albatrossLine(currentPersona(), act.say));
      if (act.phone) {
        // Крадіжка на телефоні: на ТВ альбатрос з'являється вже зі здобиччю в дзьобі
        timers.push(setTimeout(() => setShow(makeShow({ ...act, kind: "peek", el: undefined }, null, "tv", { carry: true })), ALB_CONTACT_MS + 300));
        return;
      }
      const el = act.el ? document.querySelector(`[data-alb="${act.el}"]`) : null;
      setShow(makeShow(act, el, "tv"));
    });
    return () => {
      off();
      timers.forEach(clearTimeout);
    };
  }, [room, mode, meId]);

  useEffect(() => {
    if (!show) return;
    hits.current = new Set();
    bits.current = [];
    sfx.squawk();
    let raf = 0;
    const loop = () => {
      const t = performance.now() - show.start;
      if (t > ALB_TOTAL_MS) {
        setShow(null);
        return;
      }
      // Удари дзьобом: звук і пір'їнки/бризки
      for (let k = 0; k < show.pecks; k++) {
        const at = ALB_CONTACT_MS + k * PECK_GAP;
        if (t >= at && !hits.current.has(k)) {
          hits.current.add(k);
          sfx.peck();
          if (mode === "phone") buzz(25);
          for (let i = 0; i < 7; i++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
            const sp = (140 + Math.random() * 200) * show.scale;
            bits.current.push({
              born: performance.now(),
              x: show.target.x,
              y: show.target.y,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              r: (5 + Math.random() * 5) * show.scale,
              color: i % 3 === 0 ? "#ffc53d" : "#fffaf2",
            });
          }
        }
      }
      if (show.kind === "peek" && t > 1700 && !hits.current.has(99)) {
        hits.current.add(99);
        sfx.squawk();
      }
      bits.current = bits.current.filter((b) => performance.now() - b.born < 900);
      setTick((x) => x + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [show, mode]);

  if (!show) return null;
  return <Bird s={show} t={performance.now() - show.start} bits={bits.current} />;
}
