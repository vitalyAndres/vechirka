import { useEffect, useId, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { ALB_CONTACT_MS, ALB_STEAL_SECONDS, ALB_TOTAL_MS, ALB_WORD, ServerMsg, type AlbAct } from "@vechirka/shared";
import { buzz, sfx } from "../lib/sfx";
import { speak, currentPersona } from "../lib/speech";
import { albatrossLine } from "../lib/persona";
import { BirdArt, INK, TIP, add, len, lerp, mul, norm, rot, sub, v, type Pose, type V } from "./AlbatrossArt";

/**
 * Альбатрос Западліст: довга шия з головою вигинається з-за нижнього краю екрана,
 * роззирається, кліпає, цілиться — і клює або хапає дзьобом ціль (елемент з data-alb).
 * Жодних спливаючих повідомлень: лише анімація, звук і (на ТВ) голос ведучого.
 */

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const easeIn = (x: number) => Math.pow(clamp01(x), 3);
const easeOutBack = (x: number) => {
  const c = 1.6;
  const t = clamp01(x) - 1;
  return 1 + (c + 1) * t * t * t + c * t * t;
};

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

/** Звідки росте шия на ТВ: до цілі біля краю — з боку центру, щоб голова не ховалась за краєм */
function tvBaseX(x: number, W: number, left: boolean) {
  if (x < W * 0.3) return x + W * 0.2;
  if (x > W * 0.7) return x - W * 0.2;
  return left ? x - W * 0.22 : x + W * 0.22;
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
      : v(tvBaseX(target.x, W, left), H + 90 * scale);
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
  let lid = 0.2;
  let brow = 0.3;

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
    brow = 0.8 * Math.sin(p * Math.PI * 1.3);
    lid = 0.35 - 0.25 * Math.sin(p * Math.PI * 1.3);
    neck = add(atHover, v(Math.sin(p * 5) * 6 * s.scale, Math.sin(p * 7) * 5 * s.scale));
    open = t > 1700 && t < 2300 ? Math.sin(((t - 1700) / 600) * Math.PI) : carry ? 0.25 + 0.25 * Math.sin(t / 90) : 0;
  } else if (t < C - 260) {
    // Придивляється до цілі
    const p = (t - 800) / 600;
    angle = s.angle + 0.3 * Math.sin(p * Math.PI * 1.5);
    // Придивляється: спершу з цікавістю, потім мружиться
    brow = 0.7 - 1.3 * clamp01(p);
    lid = 0.12 + 0.35 * clamp01(p);
    neck = add(atHover, v(0, Math.sin(p * 9) * 4 * s.scale));
  } else if (t <= lastJab + 250) {
    // Замах і клювання: перший удар — рівно в ALB_CONTACT_MS
    const contact = sub(s.target, tipOff(s.angle));
    const windup = sub(atHover, mul(norm(sub(s.target, s.hover)), 28 * s.scale));
    open = s.kind === "grab" ? (t < C ? 1 : 0) : 0.35;
    lid = 0.5;
    brow = -1;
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
    // Задоволений собою
    lid = 0.55;
    brow = -0.4 + 0.3 * Math.sin(p * 5);
  }
  if (t >= T - EXIT_MS) {
    lid = 0.4;
    brow = 0.2;
  }
  if (blink) lid = 1;
  return { neck, angle, open, lid, brow, carry };
}

/** Голова в системі координат голови (дивиться вздовж +x) */
function Bird({ s, t, bits }: { s: Show; t: number; bits: Bit[] }) {
  const p = pose(s, t);
  const uid = `alb${useId().replace(/:/g, "")}`;
  const loot = p.carry && s.loot ? (s.loot.length > 22 ? s.loot.slice(0, 21) + "…" : s.loot) : null;
  return (
    <svg className="pointer-events-none fixed inset-0 z-[60] h-full w-full overflow-visible" width={window.innerWidth} height={window.innerHeight}>
      <BirdArt p={p} base={s.base} sc={s.scale} t={t} loot={loot} uid={uid} />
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
            stroke={INK}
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
/** Записати значення в кероване React-поле так, щоб React це помітив */
function setFieldValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Пакість у мить дотику дзьоба. Повертає вкрадене (для дзьоба), якщо щось вкрадено.
 * Ігри можуть і самі відреагувати: подія "vk-alb" на window з act у detail.
 */
/** Куди дзьобати: для полів — випадкове заповнене, щоб дзьоб і пакість влучили в одне й те саме місце */
function pickTarget(act: AlbAct): Element | null {
  if (!act.el) return null;
  const all = [...document.querySelectorAll(`[data-alb="${CSS.escape(act.el)}"]`)];
  if (act.fx !== "word" && act.fx !== "digit") return all[0] ?? null;
  const fields = all.filter((f): f is HTMLInputElement | HTMLTextAreaElement => "value" in f);
  const filled = fields.filter((f) => f.value.trim());
  const base = filled.length ? filled : fields;
  // Лише ті, що видно: не за краєм екрана і не під липкою кнопкою
  const seen = base.filter((f) => {
    const r = f.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight || r.width === 0) return false;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === f || f.contains(hit));
  });
  const pool = seen.length ? seen : base;
  const pick = pool[Math.floor(Math.random() * pool.length)] ?? all[0] ?? null;
  if (pick && !seen.includes(pick as HTMLInputElement)) pick.scrollIntoView({ block: "center" });
  return pick;
}

function applyFx(act: AlbAct, target: Element | null): string | null {
  window.dispatchEvent(new CustomEvent("vk-alb", { detail: act }));
  if (!act.fx || !act.el) return null;
  const sel = `[data-alb="${CSS.escape(act.el)}"]`;
  if (act.fx === "hide") {
    // Стилем, а не зміною DOM — React перемальовує спокійно. На місці лишається пунктирна рамка з пір'їною
    const st = document.createElement("style");
    st.textContent = `${sel}{visibility:hidden!important;position:relative;pointer-events:none!important}
${sel}::after{visibility:visible;content:"🪶";position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:2rem;border:3px dashed rgba(255,250,240,.4);border-radius:14px}`;
    document.head.append(st);
    setTimeout(() => st.remove(), ALB_STEAL_SECONDS * 1000);
    return null;
  }
  // Ціль обрано заздалегідь (pickTarget); якщо React її вже перемалював — беремо живе поле
  const live = target?.isConnected ? target : document.querySelector(sel);
  if (!live || !("value" in live)) return null;
  const field = live as HTMLInputElement | HTMLTextAreaElement;
  const val = field.value;
  if (act.fx === "digit") {
    if (!/\d/.test(val)) return null;
    setFieldValue(field, val.replace(/(\d)(\D*)$/, (_, d: string, rest: string) => `${d}0${rest}`));
    return null;
  }
  if (act.fx === "word") {
    const m = /(\S+)(\s*)$/.exec(val);
    const next = m ? val.slice(0, m.index) + ALB_WORD + m[2] : val + ALB_WORD;
    const max = field.maxLength > 0 ? field.maxLength : Infinity;
    setFieldValue(field, next.slice(0, max));
    return m ? m[1] : null;
  }
  return null;
}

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
      // Пакість робить той, хто її бачить зблизька: телефон-жертва або ТВ
      const el = pickTarget(act);
      if (act.fx && (mode === "phone") === !!act.phone) {
        timers.push(
          setTimeout(() => {
            const stolen = applyFx(act, el);
            if (stolen) setShow((s) => (s && s.id === act.id ? { ...s, loot: stolen } : s));
          }, ALB_CONTACT_MS),
        );
      } else if (mode === "phone" || !act.phone) timers.push(setTimeout(() => applyFx({ ...act, fx: undefined }, el), ALB_CONTACT_MS));
      if (mode === "phone") {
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
