import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, TSYT, TSYT_COLORS, TSYT_EVENT, TSYT_FLAG, TSYT_MAPS, tsytPendulum, tsytSwing, tsytY, type TsytFrame, type TsytPublic } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { onSpeaking, speak } from "../../lib/speech";
import { stagePad } from "../../lib/stage";
import { INK, setIceFont, text } from "../ice/paint";
import { el, path } from "../claw/paint";
import { at, bubble, HUT, paintBedFront, paintCat, paintFlick, paintGiant, paintGold, paintGoose, paintHedgehog, paintMouse, paintPan, paintPortrait, paintSlipper, paintWedge, paintWheel, VIEW } from "./paint";
import { BED, paintAlarm, paintBells, paintBraid, paintClock, paintFly, paintLamp, paintPot, paintRoom, paintTrap, portraitAt } from "./room";

/** Затримка відмальовування: буфер згладжує нерівномірний Wi-Fi */
const RENDER_DELAY = 50;
const TAU = Math.PI * 2;
const F = TSYT_FLAG;
const E = TSYT_EVENT;

interface Ev {
  t: number;
  type: number;
  x: number;
  y: number;
  v: number;
}
interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  born: number;
  life: number;
  size: number;
  color: string;
}

function useFrames(room: Room) {
  const buf = useRef<TsytFrame[]>([]);
  const offset = useRef<number | null>(null);
  const events = useRef<Ev[]>([]);
  useEffect(
    () =>
      room.onMessage(GameMsg.Frame, (f: TsytFrame) => {
        if (!f.m) return;
        const sample = performance.now() - f.t;
        offset.current = offset.current === null ? sample : Math.min(offset.current + 0.05, sample);
        const list = buf.current;
        if (list.length && (f.t < list[list.length - 1].t || f.r !== list[list.length - 1].r)) list.length = 0;
        list.push(f);
        if (list.length > 40) list.shift();
        for (const [type, x, y, v] of f.e) events.current.push({ t: f.t, type, x, y, v });
        (window as unknown as { __tsyt?: TsytFrame }).__tsyt = f;
      }),
    [room],
  );
  return { buf, offset, events };
}
function around(list: TsytFrame[], t: number) {
  if (!list.length) return null;
  let i = list.length - 1;
  while (i > 0 && list[i - 1].t > t) i--;
  const b = list[i];
  const a = i > 0 ? list[i - 1] : b;
  if (a === b || t >= b.t) return { a: b, b, k: 0 };
  return { a, b, k: Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))) };
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const oneOf = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

const FLOOR = TSYT.floor;
/** Миша на екрані трохи менша, ніж намальовано */
const MOUSE = 0.74;

/** Гусак летить із горища: коли, де, оберти */
function gooseAt(k: number) {
  if (k < 1.3) {
    const p = k / 1.3;
    const fall = p < 0.62 ? (p / 0.62) ** 2 : 1 - Math.sin(((p - 0.62) / 0.38) * Math.PI) * 0.2;
    return { x: 560 + p * 170, y: -80 + (FLOOR + 80) * fall, rot: p * 13, dizzy: true, left: false, walk: 0 };
  }
  if (k < 2.6) return { x: 730, y: FLOOR, rot: 0, dizzy: true, left: false, walk: 0 };
  // Поправив шарф і пішов геть, наче так і задумано
  return { x: 730 + (k - 2.6) * 360, y: FLOOR, rot: 0, dizzy: false, left: false, walk: k * 11 };
}
const GOOSE_END = 6.4;
const BAND_END = 4.6;
/** Хто шумить замість мишей: напис на смузі сну */
const COVER = { goose: "ГУСАК ГРИМИТЬ — БІЖІТЬ!", talk: "БАЛАКАЄ УВІ СНІ — БІЖІТЬ!", portrait: "БАБУСЯ ДРАЖНИТЬСЯ — БІЖІТЬ!", band: "ОРКЕСТР ІДЕ — БІЖІТЬ!", gas: "ОЙ… БІЖІТЬ!", clock: "ГОДИННИК Б'Є — БІЖІТЬ!" } as const;

export interface HutProps {
  room: Room;
  g: Pick<TsytPublic, "phase" | "mood" | "twist" | "prank" | "trouble" | "order" | "night" | "map" | "things">;
  names: string[];
}

export function Hut({ room, ...rest }: HutProps) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { buf, offset, events } = useFrames(room);
  const props = useRef(rest);
  props.current = rest;
  /** Витівки, що зараз на екрані: коли почалися */
  const acts = useRef<Record<string, number>>({});
  const said = useRef({ text: "", at: -1e9, on: false });
  const [, setReady] = useState(false);

  const prank = rest.g.phase === "night" ? rest.g.prank : null;
  const seen = useRef(prank?.id ?? 0);
  useEffect(() => {
    if (!prank || prank.id === seen.current) return;
    seen.current = prank.id;
    const now = performance.now();
    acts.current[prank.kind] = now;
    if (prank.kind === "goose") {
      sfx.tumble();
      setTimeout(() => sfx.honk(), 1400);
    } else if (prank.kind === "portrait") sfx.raspberry();
    else if (prank.kind === "band") sfx.oompah();
    else if (prank.kind === "gas") sfx.toot(1.5);
    else if (prank.kind === "clock") sfx.toll(3);
    else if (prank.kind === "talk" && prank.text) {
      said.current = { text: prank.text, at: now, on: false };
      speak(prank.text, { style: { pitch: 0.75, rate: 0.85, gender: "m", size: 0.77, fx: "hall", st: "M5" }, wait: 1500 });
    }
  }, [prank]);
  useEffect(() => {
    const off = onSpeaking((on) => (said.current.on = on));
    return () => void off();
  }, []);

  useEffect(() => {
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    setIceFont(getComputedStyle(cv).getPropertyValue("--font-display"));
    void document.fonts?.ready.then(() => setReady(true));
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let pad = { top: 0, bottom: 0 };
    const frame = box.current!;
    const measure = () => (pad = stagePad(frame));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);
    let raf = 0;
    let back: { key: string; img: HTMLCanvasElement } | null = null;
    const shade = document.createElement("canvas");
    const bits: Bit[] = [];
    const pops: { x: number; y: number; born: number; text: string; color: string; size: number }[] = [];
    const flicks: { x: number; y: number; born: number }[] = [];
    const rings: { x: number; y: number; born: number; v: number }[] = [];
    const walks = new Map<number, number>();
    const rolls = new Map<number, { x: number; a: number }>();
    const jingles = new Map<number, number>();
    let shakeUntil = 0;
    let blastAt = -1e9;
    let snoreAt = -1e9;
    let snoreMs = 1;
    let exhaled = true;
    let gasps = false;
    let buzzAt = 0;
    let before = performance.now();
    let hear = 0;
    let alarm = 0;

    const dust = (x: number, y: number, n: number, colors: string[], v = 150, up = 170) => {
      const now = performance.now();
      if (calm) n = Math.ceil(n / 3);
      for (let i = 0; i < n; i++) {
        const s = (Math.random() - 0.5) * 2 * v;
        bits.push({ x, y, z: 6, vx: s, vy: 0, vz: up * (0.3 + Math.random()), born: now, life: 350 + Math.random() * 450, size: 4 + Math.random() * 6, color: colors[i % colors.length] });
      }
    };
    const play = (e: Ev) => {
      const now = performance.now();
      const pop = (s: string, color = "#fff", dy = -100, size = 32) => pops.push({ x: e.x, y: e.y + dy, born: now, text: s, color, size });
      switch (e.type) {
        case E.grab:
        case E.catch:
          sfx.pop();
          if (e.type === E.catch) pop("Є!", "#ffe066", -90, 36);
          break;
        case E.drop:
        case E.splat:
          if (e.type === E.splat) sfx.plop();
          dust(e.x, e.y, 5, e.type === E.splat ? ["#a3224a", "#d8436a"] : [HUT.cheese]);
          break;
        case E.throw:
        case E.boing:
          if (e.type === E.boing) sfx.boing();
          else sfx.whoosh();
          break;
        case E.home:
          sfx.coin();
          pops.push({ x: 150, y: FLOOR - 170, born: now, text: `+${e.v}`, color: "#ffe066", size: 54 });
          dust(90, FLOOR, 9, [HUT.cheese, HUT.cheese2]);
          break;
        case E.clang:
          sfx.pan();
          pop(oneOf(["БРЯЗЬ!", "ДЗЕНЬ!", "ГУП!", "БАМ!"]), "#ffd0a8", -70, 40);
          break;
        case E.noise:
          if (e.v > 6) rings.push({ x: e.x, y: e.y, born: now, v: e.v / 10 });
          break;
        case E.thud:
          if (e.v > 32) {
            sfx.thud(Math.min(1, e.v / 130));
            dust(e.x, e.y, Math.round(e.v / 14), ["#cdb79a", "#a98f73"]);
          }
          break;
        case E.creak:
          sfx.creak();
          pop("рип!", "#ffe1a8", -80, 30);
          break;
        case E.snap:
          sfx.crack();
          sfx.slap();
          shakeUntil = now + 160;
          pop("КЛАЦ!", "#ff9b8a", -90, 44);
          break;
        case E.bell:
          sfx.ding();
          jingles.set(e.v, now);
          pop("дзинь-дзинь", "#ffe066", -40, 28);
          break;
        case E.pendulum:
          sfx.clank();
          pop("БЕМЦ!", "#ffe066", -20, 38);
          break;
        case E.hiccup:
          sfx.hic();
          pops.push({ x: e.x + 84, y: e.y - 40, born: now, text: "ГИК!", color: "#bfe9ff", size: 40 });
          break;
        case E.saved:
          sfx.pickup();
          pop("УФ!", "#b9f28a", -110, 42);
          break;
        case E.ring:
          sfx.alarmClock();
          shakeUntil = now + 900;
          pop("Д-Р-Р-Р-Р!", "#ff9b8a", -90, 60);
          break;
        case E.snore:
          snoreAt = now;
          snoreMs = e.v * 10;
          exhaled = false;
          sfx.snore(false, 0.24);
          break;
        case E.wake:
          sfx.hm();
          shakeUntil = now + 350;
          break;
        case E.look:
          sfx.tickUrgent();
          break;
        case E.caught:
          sfx.slap();
          flicks.push({ x: e.x, y: e.y, born: now });
          pop(oneOf(["ЩИГЛИК!", "КЛАЦ!", "ОТ ТОБІ!"]), "#ff9b8a", -130, 44);
          dust(e.x, e.y, 10, ["#cdb79a", "#fff"], 260);
          break;
        case E.sleep:
          sfx.grumble();
          break;
        case E.cat:
          sfx.squeak();
          pop("НЯВ!", "#ffd23f", -130, 46);
          break;
        case E.sneeze:
          sfx.sneeze();
          blastAt = now;
          shakeUntil = now + 480;
          pops.push({ x: 1064, y: 520, born: now, text: "АПЧХИ-И-И!", color: "#d6f5dc", size: 74 });
          break;
        case E.up:
          sfx.growl();
          sfx.boom();
          shakeUntil = now + 900;
          break;
      }
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { g: G, names } = props.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.round(cv.clientWidth * dpr);
      const ch = Math.round(cv.clientHeight * dpr);
      if (!cw || !ch) return;
      if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw;
        cv.height = ch;
      }
      const now = performance.now();
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      const night = G.phase === "night";
      const map = TSYT_MAPS[G.map];
      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      const pair = around(buf.current, t);
      while (events.current.length && events.current[0].t <= t) {
        const e = events.current.shift()!;
        if (night) play(e);
      }

      // Підлога стає над рядком гравців, стіна заповнює решту
      const scale = Math.min(cw / VIEW.w, (ch - pad.bottom * dpr) / (VIEW.h - 84));
      const ox = (cw - VIEW.w * scale) / 2;
      const oy = ch - pad.bottom * dpr - (VIEW.h - 84) * scale;
      const x0 = -ox / scale;
      const x1 = (cw - ox) / scale;
      const y0 = -oy / scale;
      const y1 = (ch - oy) / scale;
      g.setTransform(scale, 0, 0, scale, ox, oy);
      g.lineJoin = g.lineCap = "round";
      if (!calm && now < shakeUntil) {
        const j = Math.min(1, (shakeUntil - now) / 480) * 11;
        g.translate(Math.sin(now / 16) * j, Math.cos(now / 21) * j);
      }
      const dark = G.twist === "dark" && night;
      const key = `${cw}x${ch}${dark}${G.map}-${G.night}`;
      if (back?.key !== key) {
        const img = document.createElement("canvas");
        const m = 24;
        img.width = Math.ceil((x1 - x0 + m * 2) * scale);
        img.height = Math.ceil((y1 - y0 + m * 2) * scale);
        const c = img.getContext("2d")!;
        c.setTransform(scale, 0, 0, scale, (m - x0) * scale, (m - y0) * scale);
        paintRoom(c, map, G.map, G.things, x0 - m, x1 + m, y0 - m, y1 + m, dark);
        back = { key, img };
        rolls.clear();
        jingles.clear();
        rings.length = 0;
      }
      g.drawImage(back.img, x0 - 24, y0 - 24, back.img.width / scale, back.img.height / scale);
      const B = pair?.b;
      const act = (k: string) => (now - (acts.current[k] ?? -1e9)) / 1000;
      const wt = pair ? lerp(pair.a.w, pair.b.w, pair.k) / 1000 : 0;

      // ---------- Стіна: портрет, годинник, люстра ----------
      const pr = act("portrait");
      const [px, py] = portraitAt(G.map);
      at(g, px, py, () => paintPortrait(g, pr < 1.5 ? 1 : 0, now));
      const strike = act("clock") < 4.6;
      at(g, map.clock.x, map.clock.y, () => paintClock(g, map.clock.len, tsytPendulum(wt), now, strike));
      if (strike && !calm) {
        const k = (act("clock") / 1.5) % 1;
        text(g, "БОМ!", map.clock.x, map.clock.y - 20 - k * 50, 54, "#ffe066", INK);
      }

      // ---------- Велетень ----------
      const breath = B && pair ? lerp(pair.a.b, B.b, pair.k) / 100 : Math.sin(now / 645);
      hear += ((B?.h ?? 0) / 100 - hear) * Math.min(1, dt * 12);
      alarm += ((B?.a ?? 0) - alarm) * Math.min(1, dt * 9);
      const mood = night || G.phase === "morning" ? G.mood : "sleep";
      const z = (B?.z ?? 0) / 100;
      if (z > 0 && !gasps && night) sfx.gasp();
      gasps = z > 0;
      const snore = night && mood === "sleep" ? (now - snoreAt) / snoreMs : 2;
      if (snore > 0.5 && snore < 1 && !exhaled) {
        exhaled = true;
        sfx.snore(true, 0.26);
      }
      const gas = act("gas");
      const sinceTalk = (now - said.current.at) / 1000;
      const talk = night && said.current.text && (sinceTalk < 3.4 || (said.current.on && sinceTalk < 9));
      const blast = clamp(1 - (now - blastAt) / 700);
      const lookX = Math.sin(now / 620);
      at(g, BED.x, BED.y, () => {
        paintGiant(g, { breath, eyes: (B?.o ?? 0) / 100, look: lookX, mood, noise: night && hear > 0.5 ? 0.45 + (alarm / 100) * 0.8 : 0, sneeze: z, blast, talk: !!talk, gas: gas < 1.6 ? Math.abs(Math.sin(gas * 14)) * (1 - gas / 1.6) : 0, t: now, cold: G.twist === "cold" });
        paintBedFront(g);
        if (gas < 4) {
          g.globalAlpha = clamp(gas * 3) * clamp((4 - gas) / 2) * 0.75;
          for (let i = 0; i < 6; i++) el(g, 1560 + Math.sin(i * 2.1 + now / 700) * 70 + i * 14, -120 - gas * 26 - (i % 3) * 30, 46 + gas * 13, 34 + gas * 10, i % 2 ? "#a9bf5c" : "#93ab4b", 0);
          g.globalAlpha = 1;
        }
      });
      // Хропе: літери летять з рота
      if (snore < 1 && !talk) {
        const word = snore < 0.5 ? "ХР-Р-Р" : "ПШ-Ш-Ш";
        const k = (snore % 0.5) * 2;
        g.globalAlpha = Math.min(1, k * 6) * Math.min(1, (1 - k) * 3);
        text(g, word, 1060 - (calm ? 0 : k * 46), 548 - (calm ? 0 : k * 34), 40 + k * 14, "#dfe9f7", INK);
        g.globalAlpha = 1;
      }

      // Те, що на стінах і меблях
      for (const [on, x, kind] of map.nests) {
        const y = map.plats[on].y;
        const full = !!B?.m.some((m) => m[3] & F.nest && Math.abs(m[1] - x) < 36 && Math.abs(m[2] - y) < 20);
        if (kind) at(g, x, y, () => paintPot(g, full, now));
        else at(g, x, y - 17, () => paintSlipper(g, full, now), 0.8, x > 900);
      }
      for (const p of map.plats) {
        if (!p.swing) continue;
        const s = tsytSwing(p, wt);
        at(g, (p.x0 + p.x1) / 2 + s, p.y, () => paintLamp(g, p.x1 - p.x0, p.y - y0 + 20, -s, !(dark || G.twist === "dark"), now));
      }
      G.things.bells.forEach(([on, x], i) => {
        const k = clamp(1 - (now - (jingles.get(i) ?? -1e9)) / 900);
        at(g, x, map.plats[on].y, () => paintBells(g, k, now));
      });

      const gk = act("goose");
      const goose = gk < GOOSE_END ? gooseAt(gk) : null;

      // ---------- Живе ----------
      if (B && pair && G.phase !== "intro") {
        const { a: A, k } = pair;
        const from = (list: number[][], n: number) => list.find((q) => q[0] === n);
        // Погляд: два снопи світла ходять кімнатою
        if (mood === "look") {
          g.save();
          g.fillStyle = "#fff2a8";
          g.globalAlpha = 0.17;
          for (const ex of [1018, 1110]) {
            const a = -Math.PI / 2 + lookX * 1.15;
            g.beginPath();
            g.moveTo(ex, 754);
            g.lineTo(ex + Math.cos(a - 0.15) * 1500, 754 + Math.sin(a - 0.15) * 1500);
            g.lineTo(ex + Math.cos(a + 0.15) * 1500, 754 + Math.sin(a + 0.15) * 1500);
            g.fill();
          }
          g.restore();
        }
        for (const [x, y, sprung] of B.q) at(g, x, y, () => paintTrap(g, !!sprung));
        for (const p of B.p) {
          const o = from(A.p, p[0]) ?? p;
          at(g, lerp(o[1], p[1], k), lerp(o[2], p[2], k) - 2, () => paintPan(g, p[3]), 0.72, p[0] % 2 === 1, p[4] ? now / 90 : 0);
        }
        if (B.k.length) {
          const o = A.k.length ? A.k : B.k;
          const x = lerp(o[0], B.k[0], k);
          const moving = Math.abs(B.k[0] - o[0]) > 0.4;
          at(g, x, FLOOR + 4, () => (shadow(g, 76), paintCat(g, !!B.k[3], now, moving)), 0.95, !!B.k[2]);
        }
        for (const c of B.c) {
          if (c[5]) continue;
          const o = from(A.c, c[0]) ?? c;
          const x = lerp(o[2], c[2], k);
          const y = lerp(o[3], c[3], k);
          at(g, x, y, () => {
            if (c[1] === 1) {
              const r = rolls.get(c[0]) ?? { x, a: 0 };
              r.a += (x - r.x) / 42;
              r.x = x;
              rolls.set(c[0], r);
              paintWheel(g, r.a);
            } else if (c[1] === 2) paintGold(g, now);
            else if (c[1] === 3) {
              const hung = x === map.braid[0] && y === map.braid[1];
              at(g, 0, hung ? 0 : -24, () => paintBraid(g, hung ? y - y0 : 0), 1, false, hung ? Math.sin(now / 700) * 0.07 : 1.4);
            } else paintWedge(g);
          }, c[1] === 1 ? 1 : 0.92);
        }
        if (B.l.length) at(g, B.l[0], B.l[1], () => paintAlarm(g, B.l[2] / 100, now), 1.15);
        const alert = mood === "wake" || mood === "look";
        // Імена поруч не лізуть одне на одне: кожне наступне стає нижче
        const tags: [number, number, number][] = [];
        const tag = (name: string, x: number, y: number) => {
          const w = name.length * 6.5 + 8;
          x = Math.max(w, Math.min(VIEW.w - w, x));
          const hit = () => tags.some((q) => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < 19);
          for (let i = 0; i < 2 && hit(); i++) y += 20;
          if (hit()) return;
          tags.push([x, y, w]);
          text(g, name, x, y, 19, "#fff", INK);
        };
        for (const m of B.m) {
          const [n, , , flags, carry] = m;
          if (flags & F.nest) continue;
          const o = from(A.m, n) ?? m;
          const jump = Math.hypot(m[1] - o[1], m[2] - o[2]) > 120;
          const x = jump ? m[1] : lerp(o[1], m[1], k);
          const y = jump ? m[2] : lerp(o[2], m[2], k);
          const climb = !!(flags & F.climb);
          const walking = !!(flags & F.walk);
          const ph = walking || (climb && Math.abs(m[2] - o[2]) > 1) ? (walks.get(n) ?? 0) + dt * (flags & F.tiptoe ? 9 : 16) : 0;
          walks.set(n, ph);
          at(g, x, y, () => paintMouse(g, { color: TSYT_COLORS[n % 8], walk: ph, left: !!(flags & F.left), carry, stun: !!(flags & F.stun), freeze: alert && !walking && !(flags & F.air), turbo: !!(flags & F.turbo), t: now, air: !!(flags & F.air), glide: !!(flags & F.glide), climb, tiptoe: !!(flags & F.tiptoe) }), MOUSE);
          tag(names[n] ?? "", x, y + 17);
        }
        if (B.f.length) {
          const o = A.f.length ? A.f : B.f;
          at(g, lerp(o[0], B.f[0], k) + Math.sin(now / 60) * 2, lerp(o[1], B.f[1], k), () => paintFly(g, now), 1.25);
          if (now > buzzAt && night) {
            buzzAt = now + 950;
            sfx.flyBuzz(B.f[2] ? 0.8 : 0.5);
          }
        }
      }
      if (goose)
        at(g, goose.x, goose.y, () => {
          if (goose.rot) (g.translate(0, -60), g.rotate(goose.rot), g.translate(0, 60));
          paintGoose(g, goose.dizzy, goose.walk, now);
        }, 1.1, goose.left);
      const bk = act("band");
      if (bk < BAND_END) at(g, -60 + (bk / BAND_END) * 2060, FLOOR + 14, () => (shadow(g, 46), paintHedgehog(g, now, bk < 3.2 && Math.sin(now / 60) > 0 ? 1 : 0)), 1.25);

      // Кола шуму: що більше коло, то дужче почув
      for (let i = rings.length - 1; i >= 0; i--) {
        const q = rings[i];
        const k = (now - q.born) / 620;
        if (k >= 1) {
          rings.splice(i, 1);
          continue;
        }
        const r = 24 + Math.min(230, 46 + q.v * 17) * (1 - (1 - k) ** 2);
        g.globalAlpha = 1 - k;
        g.strokeStyle = q.v > 6 ? "#ff7a63" : q.v > 2 ? "#ffb84d" : "#fff3cf";
        g.lineWidth = q.v > 6 ? 9 : q.v > 2 ? 6 : 3.5;
        for (const d of q.v > 2 ? [1, 0.7] : [1]) {
          g.beginPath();
          g.arc(q.x, q.y - 16, r * d, 0, TAU);
          g.stroke();
        }
        g.globalAlpha = 1;
      }

      for (let i = flicks.length - 1; i >= 0; i--) {
        const q = flicks[i];
        const k = (now - q.born) / 620;
        if (k >= 1) {
          flicks.splice(i, 1);
          continue;
        }
        at(g, q.x - 70, q.y - (k > 0.55 ? (k - 0.55) * 2200 : 0), () => paintFlick(g, clamp(k * 5)));
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        const age = now - b.born;
        if (age > b.life) {
          bits.splice(i, 1);
          continue;
        }
        b.x += b.vx * dt;
        b.z = Math.max(0, b.z + b.vz * dt);
        b.vz -= 620 * dt;
        el(g, b.x, b.y - b.z, b.size * (1 - age / b.life), b.size * (1 - age / b.life), b.color, 2);
      }
      // Чхання: вітер з бризками
      if (blast > 0)
        for (let i = 0; i < 30; i++) {
          const a = Math.PI + 0.15 + (i / 30) * (Math.PI - 0.3);
          const d = (1 - blast) * 1300 + (i % 5) * 60;
          g.globalAlpha = blast;
          path(g, `M${1064 + Math.cos(a) * d} ${740 + Math.sin(a) * d}l${Math.cos(a) * 70} ${Math.sin(a) * 70}`, null, 7, i % 3 ? "#e9f7ee" : "#bfe3c6");
          g.globalAlpha = 1;
        }

      // ---------- Темрява ----------
      if (dark && B) {
        const q = 0.5;
        const [sw, sh] = [Math.ceil(cw * q), Math.ceil(ch * q)];
        if (shade.width !== sw || shade.height !== sh) {
          shade.width = sw;
          shade.height = sh;
        }
        const c = shade.getContext("2d")!;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = "source-over";
        c.clearRect(0, 0, sw, sh);
        c.fillStyle = "rgba(9,12,28,.93)";
        c.fillRect(0, 0, sw, sh);
        c.globalCompositeOperation = "destination-out";
        c.setTransform(scale * q, 0, 0, scale * q, ox * q, oy * q);
        const hole = (x: number, y: number, r: number, k = 1) => {
          const d = c.createRadialGradient(x, y, r * 0.25, x, y, r);
          d.addColorStop(0, `rgba(0,0,0,${k})`);
          d.addColorStop(1, "rgba(0,0,0,0)");
          c.fillStyle = d;
          c.beginPath();
          c.arc(x, y, r, 0, TAU);
          c.fill();
        };
        for (const m of B.m) hole(m[1], m[2] - 40, 215);
        for (const e of B.c) if (!e[5]) hole(e[2], e[3] - 14, 60, 0.75);
        hole(60, FLOOR - 40, 190, 0.8);
        hole(1062, 730, 250, mood === "sleep" ? 0.5 : 0.95);
        hole(map.clock.x + Math.sin(tsytPendulum(wt)) * map.clock.len, map.clock.y + Math.cos(tsytPendulum(wt)) * map.clock.len, 80, 0.8);
        if (goose) hole(goose.x, goose.y - 70, 190);
        if (bk < BAND_END) hole(-60 + (bk / BAND_END) * 2060, FLOOR - 40, 190);
        if (pr < 1.5) hole(px, py, 160);
        if (strike) hole(map.clock.x, map.clock.y, 170);
        if (B.l.length) hole(B.l[0], B.l[1] - 30, 130);
        if (B.f.length) hole(B.f[0], B.f[1], 90);
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(shade, 0, 0, cw, ch);
        g.restore();
      }

      // Світанок: тепле світло
      if (G.phase === "morning") {
        const d = g.createRadialGradient(960, 200, 40, 960, 200, 1500);
        d.addColorStop(0, "rgba(255,222,150,.55)");
        d.addColorStop(1, "rgba(255,176,96,.1)");
        g.fillStyle = d;
        g.fillRect(x0, y0, x1 - x0, y1 - y0);
      }

      if (talk) bubble(g, 1490, 640, said.current.text, 40, 1130, 792, 620);
      if (night && B && mood !== "up") trouble(g, B, G.trouble?.kind ?? null, now, y0 + (pad.top * dpr) / scale + 110);
      if (night) {
        const cover = B && B.h === 0 && G.prank ? COVER[G.prank.kind] : null;
        meter(g, 1000, y0 + (pad.top * dpr) / scale + 30, alarm, mood, hear, cover, now);
      }
      if (mood === "wake" || mood === "look") {
        const k = calm ? 1 : 1 + Math.sin(now / 90) * 0.025;
        at(g, 960, 540, () => text(g, mood === "wake" ? "ЗАВМРІТЬ!" : "ЦИТЬ…", 0, 0, mood === "wake" ? 122 : 88, "#ff8f7a", INK), k);
      }
      if (mood === "up" && night) text(g, "ХТО ТУТ?!", 960, 540, 128, "#ff8f7a", INK);
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        const k = (now - p.born) / 1100;
        if (k >= 1) {
          pops.splice(i, 1);
          continue;
        }
        g.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
        text(g, p.text, Math.max(110, Math.min(1810, p.x)), Math.max(150, p.y) - (calm ? 0 : k * 46), p.size, p.color, INK);
        g.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [buf, events, offset]);

  return (
    <div ref={box} className="tv-pad absolute inset-0" data-testid="tsyt-hut">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

function shadow(g: CanvasRenderingContext2D, r: number) {
  g.fillStyle = "rgba(20,20,34,.3)";
  g.beginPath();
  g.ellipse(0, 0, r, r * 0.2, 0, 0, TAU);
  g.fill();
}

/** Лихо: стрілка й підказка, що робити */
function trouble(g: CanvasRenderingContext2D, f: TsytFrame, kind: string | null, now: number, top: number) {
  let spot: [number, number, string] | null = null;
  if (kind === "alarm" && f.l.length) spot = [f.l[0], f.l[1] - 108, "ТОРКНІТЬСЯ БУДИЛЬНИКА!"];
  if (kind === "fly" && f.f.length && f.f[2]) spot = [f.f[0], f.f[1] - 88, "ЗЖЕНІТЬ МУХУ!"];
  const h = kind === "hiccup" ? f.m.find((m) => m[3] & F.hiccup) : null;
  if (h) spot = [h[1], h[2] - 128, "НАЛЯКАЙТЕ: ТОРКНІТЬСЯ!"];
  if (!spot) return;
  const [x, y, label] = spot;
  const b = Math.sin(now / 150) * 6;
  const lx = Math.max(290, Math.min(1630, x));
  // Під самою стелею напис стає знизу, щоб не ховатися за смугою сну
  if (y < top) {
    path(g, `M${x - 18} ${y + 176 - b}h36l-18-24Z`, "#ffe066", 5);
    text(g, label, lx, y + 200 - b, 30, "#ffe066", INK);
    return;
  }
  path(g, `M${x - 18} ${y + 14 + b}h36l-18 24Z`, "#ffe066", 5);
  text(g, label, lx, y - 8 + b, 30, "#ffe066", INK);
}

/** Сон велетня: повна смуга — прокинеться. Під нею — чи можна зараз бігти */
function meter(g: CanvasRenderingContext2D, x: number, y: number, alarm: number, mood: string, hear: number, cover: string | null, now: number) {
  const w = 460;
  const l = x - w / 2;
  const awake = mood === "wake" || mood === "look" || mood === "up";
  const free = !awake && (cover || hear < 0.5);
  g.beginPath();
  g.roundRect(l - 62, y - 26, w + 84, 82, 20);
  g.fillStyle = "#1f2740";
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke();
  // Вушко: під хропіння притулене, у тиші — нашорошене
  at(g, l - 30, y + 14, () => {
    path(g, "M-8 20C-16-2-8-22 8-22C24-22 24-2 14 10C8 16 6 24-2 24Z", free ? "#8f7a70" : "#e8a882", 4);
    path(g, "M2 8C0-4 4-12 9-11C14-9 12 0 6 5", null, 3);
    if (free) path(g, "M-20 22L26-22", null, 6, "#8fd6c2");
  }, free ? 0.85 : 1.05 + Math.sin(now / 160) * 0.05);
  const hot = alarm > 70 || awake;
  g.beginPath();
  g.roundRect(l, y - 12, w, 28, 14);
  g.fillStyle = "#38425f";
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = hot ? (Math.floor(now / 160) % 2 ? "#ff6b52" : "#ffa08c") : alarm > 45 ? "#f5b81f" : "#6cc3a0";
  g.fillRect(l, y - 12, (w * (awake ? 100 : alarm)) / 100, 28);
  g.restore();
  g.beginPath();
  g.roundRect(l, y - 12, w, 28, 14);
  g.lineWidth = 4;
  g.stroke();
  const label = mood === "up" ? "УСТАВ" : awake ? "НЕ ВОРУШІТЬСЯ" : (cover ?? (free ? "ХРОПЕ — БІЖІТЬ" : mood === "stir" ? "КРУТИТЬСЯ — ЛЕДЬ ДИХАЙТЕ" : "СЛУХАЄ — НАВШПИНЬКИ"));
  text(g, label, x, y + 36, 23, awake ? "#ff8f7a" : free ? "#a8f0d2" : "#ffd98a", INK);
}
