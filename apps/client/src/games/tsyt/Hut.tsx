import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, TSYT, TSYT_COLORS, TSYT_EVENT, TSYT_FLAG, type TsytFrame, type TsytPublic } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { onSpeaking, speak } from "../../lib/speech";
import { stagePad } from "../../lib/stage";
import { INK, setIceFont, text } from "../ice/paint";
import { el, path } from "../claw/paint";
import { at, bubble, HUT, paintBedFront, paintCat, paintFlick, paintGiant, paintGold, paintGoose, paintHedgehog, paintHut, paintMouse, paintPan, paintPortrait, paintSlipper, paintWedge, paintWheel, VIEW } from "./paint";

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

/** Гусак котиться сходами: коли, де, оберти */
function gooseAt(k: number) {
  // Сходи — від горища до підлоги, 1,35 с
  if (k < 1.35) {
    const p = k / 1.35;
    const hop = Math.abs(Math.sin(p * p * 26)) * 34 * (1 - p * 0.4);
    return { x: 190 + p * 320, y: -400 + p * 432 - hop, rot: p * p * 15, dizzy: true, left: false, walk: 0 };
  }
  if (k < 3.1) return { x: 520, y: 36, rot: 0, dizzy: true, left: false, walk: 0 };
  // Поправив шарф і пішов геть, наче так і задумано
  const p = (k - 3.1) / 3.4;
  return { x: 520 - p * 90, y: 36 - p * 470, rot: 0, dizzy: false, left: true, walk: k * 9 };
}
const GOOSE_END = 6.3;
const BAND_END = 4.6;

export interface HutProps {
  room: Room;
  g: Pick<TsytPublic, "phase" | "mood" | "twist" | "prank" | "order" | "night">;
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
      setTimeout(() => sfx.honk(), 1560);
    } else if (prank.kind === "portrait") sfx.raspberry();
    else if (prank.kind === "band") sfx.oompah();
    else if (prank.kind === "gas") sfx.toot(1.5);
    else if (prank.kind === "talk" && prank.text) {
      said.current = { text: prank.text, at: now, on: false };
      speak(prank.text, { style: { pitch: 0.55, rate: 0.82, gender: "m" }, wait: 1500 });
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
    const walks = new Map<number, number>();
    const rolls = new Map<number, { x: number; a: number }>();
    let shakeUntil = 0;
    let blastAt = -1e9;
    let gasps = false;
    let lastB = 0;
    let before = performance.now();
    let noise = 0;
    let alarm = 0;

    const dust = (x: number, y: number, n: number, colors: string[], v = 170, up = 190) => {
      const now = performance.now();
      if (calm) n = Math.ceil(n / 3);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const s = v * (0.3 + Math.random() * 0.7);
        bits.push({ x, y, z: 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: up * (0.4 + Math.random()), born: now, life: 400 + Math.random() * 500, size: 5 + Math.random() * 7, color: colors[i % colors.length] });
      }
    };
    const play = (e: Ev) => {
      const now = performance.now();
      const pop = (s: string, color = "#fff", dy = -120, size = 34) => pops.push({ x: e.x, y: e.y + dy, born: now, text: s, color, size });
      switch (e.type) {
        case E.grab:
          sfx.pop();
          break;
        case E.drop:
          dust(e.x, e.y, 4, [HUT.cheese]);
          break;
        case E.home:
          sfx.coin();
          pops.push({ x: 190, y: 90, born: now, text: `+${e.v}`, color: "#ffe066", size: 54 });
          dust(120, e.y, 8, [HUT.cheese, HUT.cheese2]);
          break;
        case E.clang:
          sfx.pan();
          pop(oneOf(["БРЯЗЬ!", "ДЗЕНЬ!", "ГУП!", "БАМ!"]), "#ffd0a8", -90, 44);
          break;
        case E.dash:
          sfx.thud(0.35);
          dust(e.x, e.y, 6, ["#cdb79a", "#a98f73"]);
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
          pop(oneOf(["ЩИГЛИК!", "КЛАЦ!", "ОТ ТОБІ!"]), "#ff9b8a", -150, 46);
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
          pops.push({ x: 1000, y: 150, born: now, text: "АПЧХИ-И-И!", color: "#d6f5dc", size: 74 });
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
      const t = offset.current === null ? 0 : now - offset.current - RENDER_DELAY;
      const pair = around(buf.current, t);
      while (events.current.length && events.current[0].t <= t) {
        const e = events.current.shift()!;
        if (night) play(e);
      }

      // Підлога має вміститися між панеллю й рядком гравців, стіна заповнює решту
      const scale = Math.min(cw / VIEW.w, (ch - pad.bottom * dpr) / (VIEW.h - 84));
      const ox = (cw - VIEW.w * scale) / 2 - VIEW.x * scale;
      const oy = ch - pad.bottom * dpr - 590 * scale;
      const x0 = -ox / scale;
      const x1 = (cw - ox) / scale;
      const y0 = -oy / scale;
      const y1 = (ch - oy) / scale;
      g.setTransform(scale, 0, 0, scale, ox, oy);
      g.lineJoin = g.lineCap = "round";
      if (!calm && now < shakeUntil) {
        const j = Math.min(1, (shakeUntil - now) / 480) * 13;
        g.translate(Math.sin(now / 16) * j, Math.cos(now / 21) * j);
      }
      const dark = G.twist === "dark" && night;
      const key = `${cw}x${ch}${dark}`;
      if (back?.key !== key) {
        const img = document.createElement("canvas");
        const m = 24;
        img.width = Math.ceil((x1 - x0 + m * 2) * scale);
        img.height = Math.ceil((y1 - y0 + m * 2) * scale);
        const c = img.getContext("2d")!;
        c.setTransform(scale, 0, 0, scale, (m - x0) * scale, (m - y0) * scale);
        paintHut(c, x0 - m, x1 + m, y0 - m, y1 + m, dark);
        back = { key, img };
      }
      g.drawImage(back.img, x0 - 24, y0 - 24, back.img.width / scale, back.img.height / scale);
      const B = pair?.b;
      const act = (k: string) => (now - (acts.current[k] ?? -1e9)) / 1000;

      // ---------- Стіна: портрет, свічка, гусак на сходах ----------
      const pr = act("portrait");
      at(g, 582, -232, () => paintPortrait(g, pr < 1.5 ? 1 : 0, now));
      const gk = act("goose");
      const goose = gk < GOOSE_END ? gooseAt(gk) : null;
      if (goose) at(g, goose.x, goose.y, () => {
        if (goose.rot) (g.translate(0, -60), g.rotate(goose.rot), g.translate(0, 60));
        paintGoose(g, goose.dizzy, goose.walk, now);
      }, 1.05, goose.left);

      // ---------- Велетень ----------
      const breath = B && pair ? lerp(pair.a.b, B.b, pair.k) / 100 : Math.sin(now / 645);
      noise += ((B?.n ?? 0) / 100 - noise) * Math.min(1, dt * 14);
      alarm += ((B?.a ?? 0) - alarm) * Math.min(1, dt * 8);
      const mood = night || G.phase === "morning" ? G.mood : "sleep";
      if (night && mood === "sleep") {
        if (lastB < 0 && breath >= 0) sfx.snore(false);
        if (lastB > 0 && breath <= 0) sfx.snore(true);
      }
      lastB = breath;
      const z = (B?.z ?? 0) / 100;
      if (z > 0 && !gasps && night) sfx.gasp();
      gasps = z > 0;
      const gas = act("gas");
      const sinceTalk = (now - said.current.at) / 1000;
      const talk = night && said.current.text && (sinceTalk < 2.6 || (said.current.on && sinceTalk < 9));
      const blast = clamp(1 - (now - blastAt) / 700);
      const lookX = Math.sin(now / 620);
      paintGiant(g, { breath, eyes: (B?.o ?? 0) / 100, look: lookX, mood, noise: night ? noise : 0, sneeze: z, blast, talk: !!talk, gas: gas < 1.6 ? Math.abs(Math.sin(gas * 14)) * (1 - gas / 1.6) : 0, t: now, cold: G.twist === "cold" });
      paintBedFront(g);
      if (gas < 4) {
        g.globalAlpha = clamp(gas * 3) * clamp((4 - gas) / 2) * 0.75;
        for (let i = 0; i < 6; i++) el(g, 1560 + Math.sin(i * 2.1 + now / 700) * 70 + i * 14, -120 - gas * 26 - (i % 3) * 30, 46 + gas * 13, 34 + gas * 10, i % 2 ? "#a9bf5c" : "#93ab4b", 0);
        g.globalAlpha = 1;
      }
      // Zzz
      if (mood === "sleep" && !talk && !z)
        for (let i = 0; i < 3; i++) {
          const k = calm ? 0.3 + i * 0.25 : (now / 3600 + i / 3) % 1;
          g.globalAlpha = Math.sin(k * Math.PI);
          text(g, "Z", 890 - k * 70 + Math.sin(k * 7) * 16, -260 - k * 90, 26 + k * 34, "#dfe9f7", INK);
          g.globalAlpha = 1;
        }
      // Погляд: два снопи світла по підлозі
      if (mood === "look") {
        g.save();
        g.globalAlpha = 0.2;
        g.fillStyle = "#fff2a8";
        for (const ex of [948, 1040]) {
          const tx = ex + lookX * 620 - 100;
          g.beginPath();
          g.moveTo(ex - 14, -140);
          g.lineTo(ex + 14, -140);
          g.lineTo(tx + 210, 560);
          g.lineTo(tx - 210, 560);
          g.fill();
        }
        g.restore();
      }

      // ---------- Те, що на підлозі: далі — раніше ----------
      const items: { y: number; draw: () => void }[] = [];
      const inNest = (q: { x: number; y: number }) => !!B?.m.some((m) => m[3] & F.nest && Math.hypot(m[1] - q.x, (m[2] - q.y) / TSYT.flat) < TSYT.nestR);
      for (const q of TSYT.nests) items.push({ y: q.y + 14, draw: () => at(g, q.x, q.y, () => paintSlipper(g, inNest(q), now), 1.12, q.x > 900) });
      if (B && pair && G.phase !== "intro" && G.phase !== "ears") {
        const { a: A, k } = pair;
        const from = (list: number[][], n: number) => list.find((q) => q[0] === n);
        for (const p of B.p) {
          const o = from(A.p, p[0]) ?? p;
          items.push({ y: p[2], draw: () => at(g, lerp(o[1], p[1], k), lerp(o[2], p[2], k), () => (shadow(g, 40), paintPan(g, p[3])), 0.95, p[0] % 2 === 1) });
        }
        for (const c of B.c) {
          if (c[4] && c[1] !== 1) continue;
          const o = from(A.c, c[0]) ?? c;
          const x = lerp(o[2], c[2], k);
          const y = lerp(o[3], c[3], k);
          items.push({
            y: y - (c[1] === 1 ? 2 : 0),
            draw: () =>
              at(g, x, y, () => {
                shadow(g, c[1] === 1 ? 50 : 36);
                if (c[1] === 1) {
                  const r = rolls.get(c[0]) ?? { x, a: 0 };
                  r.a += (x - r.x) / 42;
                  r.x = x;
                  rolls.set(c[0], r);
                  paintWheel(g, r.a);
                } else if (c[1] === 2) paintGold(g, now);
                else paintWedge(g);
              }),
          });
        }
        if (B.k.length) {
          const o = A.k.length ? A.k : B.k;
          const x = lerp(o[0], B.k[0], k);
          const y = lerp(o[1], B.k[1], k);
          const moving = Math.hypot(B.k[0] - o[0], B.k[1] - o[1]) > 0.4;
          items.push({ y, draw: () => at(g, x, y, () => (shadow(g, 76), paintCat(g, !!B.k[3], now, moving)), 1, !!B.k[2]) });
        }
        const alert = mood === "wake" || mood === "look";
        for (const m of B.m) {
          const [n, , , flags, carry] = m;
          if (flags & F.nest) continue;
          const o = from(A.m, n) ?? m;
          const jump = Math.hypot(m[1] - o[1], m[2] - o[2]) > 120;
          const x = jump ? m[1] : lerp(o[1], m[1], k);
          const y = jump ? m[2] : lerp(o[2], m[2], k);
          const walking = !!(flags & F.walk);
          const ph = walking ? (walks.get(n) ?? 0) + dt * 15 : 0;
          walks.set(n, ph);
          items.push({
            y,
            draw: () => {
              at(g, x, y, () => {
                shadow(g, 26);
                paintMouse(g, { color: TSYT_COLORS[n % 8], walk: ph, left: !!(flags & F.left), carry, stun: !!(flags & F.stun), freeze: alert && !walking, turbo: !!(flags & F.turbo), t: now });
              });
              text(g, names[n] ?? "", x, y + 20, 21, "#fff", INK);
            },
          });
        }
      }
      const bk = act("band");
      if (bk < BAND_END) items.push({ y: 540, draw: () => at(g, -20 + (bk / BAND_END) * 1900, 540, () => (shadow(g, 46), paintHedgehog(g, now, bk < 3.2 && Math.sin(now / 60) > 0 ? 1 : 0)), 1.25) });
      items.sort((p, q) => p.y - q.y);
      for (const it of items) it.draw();

      for (let i = flicks.length - 1; i >= 0; i--) {
        const q = flicks[i];
        const k = (now - q.born) / 620;
        if (k >= 1) {
          flicks.splice(i, 1);
          continue;
        }
        at(g, q.x - 70, q.y - (k > 0.55 ? (k - 0.55) * 1500 : 0), () => paintFlick(g, clamp(k * 5)));
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        const age = now - b.born;
        if (age > b.life) {
          bits.splice(i, 1);
          continue;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z = Math.max(0, b.z + b.vz * dt);
        b.vz -= 620 * dt;
        el(g, b.x, b.y - b.z, b.size * (1 - age / b.life), b.size * (1 - age / b.life), b.color, 2);
      }
      // Чхання: вітер з бризками
      if (blast > 0)
        for (let i = 0; i < 26; i++) {
          const a = 0.35 + (i / 26) * 2.6;
          const d = (1 - blast) * 1300 + (i % 5) * 60;
          const [x, y] = [985 - Math.cos(a) * d * -1, -30 + Math.sin(a) * d * 0.7];
          g.globalAlpha = blast;
          path(g, `M${x} ${y}l${Math.cos(a) * 70} ${Math.sin(a) * 50}`, null, 7, i % 3 ? "#e9f7ee" : "#bfe3c6");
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
        for (const m of B.m) hole(m[1], m[2] - 40, 185);
        hole(560, 210, 230, 0.62);
        hole(70, 210, 190, 0.8);
        hole(990, -140, 270, mood === "sleep" ? 0.45 : 0.95);
        if (goose) hole(goose.x, goose.y - 70, 190);
        if (bk < BAND_END) hole(-20 + (bk / BAND_END) * 1900, 500, 190);
        if (pr < 1.5) hole(582, -232, 160);
        if (gas < 3) hole(1560, -190, 210, 0.7);
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(shade, 0, 0, cw, ch);
        g.restore();
      }

      // Світанок: тепле світло з вікна
      if (G.phase === "morning") {
        const d = g.createRadialGradient(744, -230, 40, 744, -230, 1500);
        d.addColorStop(0, "rgba(255,222,150,.62)");
        d.addColorStop(1, "rgba(255,176,96,.1)");
        g.fillStyle = d;
        g.fillRect(x0, y0, x1 - x0, y1 - y0);
      }

      if (talk) bubble(g, 1420, -170, said.current.text, 40, 1050, -44, 620);
      if (night) meter(g, 900, y0 + (pad.top * dpr) / scale + 34, alarm, noise, mood, now);
      if (mood === "wake" || mood === "look") {
        const k = calm ? 1 : 1 + Math.sin(now / 90) * 0.025;
        at(g, 900, 270, () => text(g, mood === "wake" ? "ЗАВМРІТЬ!" : "ЦИТЬ…", 0, 0, mood === "wake" ? 118 : 84, "#ff8f7a", INK), k);
      }
      if (mood === "up" && night) text(g, "ХТО ТУТ?!", 900, 280, 128, "#ff8f7a", INK);
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        const k = (now - p.born) / 1100;
        if (k >= 1) {
          pops.splice(i, 1);
          continue;
        }
        g.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
        text(g, p.text, p.x, p.y - (calm ? 0 : k * 46), p.size, p.color, INK);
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
  g.ellipse(0, 0, r, r * 0.36, 0, 0, TAU);
  g.fill();
}

/** Сон велетня: повна смуга — прокинеться. Над нею — що він чує просто зараз */
function meter(g: CanvasRenderingContext2D, x: number, y: number, alarm: number, noise: number, mood: string, now: number) {
  const w = 460;
  const l = x - w / 2;
  const hot = alarm > 70 || mood === "wake" || mood === "look" || mood === "up";
  g.beginPath();
  g.roundRect(l - 62, y - 26, w + 84, 66, 20);
  g.fillStyle = "#1f2740";
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke();
  // Вушко
  const pulse = 1 + Math.min(0.35, noise * 0.3);
  at(g, l - 30, y + 8, () => {
    path(g, "M-8 20C-16-2-8-22 8-22C24-22 24-2 14 10C8 16 6 24-2 24Z", "#e8a882", 4);
    path(g, "M2 8C0-4 4-12 9-11C14-9 12 0 6 5", null, 3);
    if (noise > 0.3) for (let i = 0; i < 2; i++) path(g, `M${-20 - i * 9} ${-8 - i * 4}q-6 ${10 + i * 4} 0 ${20 + i * 8}`, null, 4, noise > 1 ? "#ff8f7a" : "#8fd6c2");
  }, pulse);
  g.beginPath();
  g.roundRect(l, y + 8, w, 22, 11);
  g.fillStyle = "#38425f";
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = hot ? (Math.floor(now / 160) % 2 ? "#ff6b52" : "#ffa08c") : alarm > 45 ? "#f5b81f" : "#6cc3a0";
  g.fillRect(l, y + 8, (w * (hot && mood !== "sleep" && mood !== "stir" ? 100 : alarm)) / 100, 22);
  g.restore();
  g.beginPath();
  g.roundRect(l, y + 8, w, 22, 11);
  g.lineWidth = 4;
  g.stroke();
  // Гучність: риски, як на приймачі; за позначкою — вже будить
  const n = 30;
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const on = k < noise / 1.5;
    g.fillStyle = on ? (k > 1 / 1.5 ? "#ff8f7a" : "#8fd6c2") : "#4a5678";
    g.fillRect(l + 6 + k * (w - 12) - 4, y - 14, 8, 14);
  }
  g.fillStyle = "#ffd23f";
  g.fillRect(l + 6 + (w - 12) / 1.5 - 2, y - 20, 5, 24);
}
