import { useEffect, useRef, useState } from "react";
import { KR, KR_DIRS, krIndex, krKey, type KrCell, type KrPublic } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { stagePad } from "../../lib/stage";
import { INK, setIceFont, text, type G } from "../ice/paint";
import { el, path } from "../claw/paint";
import { beastColor, paintBeast, paintMole, paintPaper, type Mood } from "./beasts";
import { cx, cy, paintFind, paintGround, paintHatch, paintRock, paintSky, paintTower, paintTube, plan, TUBE } from "./ground";
import { paintBulb, paintShed, paintStamp } from "./shed";

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (k: number) => k * k * (3 - 2 * k);
const SHED = new Set(["roles", "excuse", "judge", "verdict", "council", "sentence", "accuse", "reveal"]);

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  c: string;
  born: number;
  life: number;
  up?: boolean;
}
interface Actor {
  x: number;
  y: number;
  /** −1 — нагорі, на своєму місці; інакше ключ клітинки */
  at: number;
  way: { x: number; y: number; at: number }[];
  left: boolean;
  walk: number;
}
/** Те, що саме відбувається: ефект ходу */
interface Fx {
  id: number;
  from: number;
  done: Record<string, boolean>;
}

/** Скільки часу після розкриття починає спадати костюм n-го крота, с */
export const UNMASK = { first: 1.4, step: 1.1, fall: 0.8 };

export function Scene({ g: pub, names }: { g: KrPublic; names: string[] }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const props = useRef({ g: pub, names });
  props.current = { g: pub, names };
  const [, setReady] = useState(false);

  useEffect(() => {
    const cv = canvas.current!;
    const c = cv.getContext("2d")!;
    const frame = box.current!;
    setIceFont(getComputedStyle(cv).getPropertyValue("--font-display"));
    void document.fonts?.ready.then(() => setReady(true));
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let pad = { top: 0, bottom: 0 };
    const measure = () => (pad = stagePad(frame));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(frame);

    let raf = 0;
    let last = performance.now();
    let ground: { key: string; img: HTMLCanvasElement } | null = null;
    let sky: { key: string; img: HTMLCanvasElement } | null = null;
    let tubes: { key: string; img: HTMLCanvasElement } | null = null;
    const shade = document.createElement("canvas");
    const shed: Record<string, HTMLCanvasElement> = {};
    const actors = new Map<number, Actor>();
    let bits: Bit[] = [];
    let night = 0;
    const cam = { x: 0, y: 0, z: 1 };
    let shake = 0;
    let phase = "";
    let phaseAt = 0;
    let round = 0;
    /** Клітинки, як їх видно: новий тюбінг з'являється лише після копання, підірваний зникає після вибуху */
    let seen = new Map<number, KrCell>();
    const opened = [0, 0, 0];
    let fx: Fx = { id: props.current.g.act?.id ?? 0, from: -1e9, done: {} };
    let grow: { key: number; at: number } | null = null;
    let fell: { key: number; at: number; done: boolean } | null = null;
    let first = true;

    const burst = (x: number, y: number, n: number, colors: string[], power = 120, up = false) => {
      if (calm) n = Math.ceil(n / 4);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = power * (0.3 + Math.random() * 0.8);
        bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up ? power * 0.8 : power * 0.3), s: 2.5 + Math.random() * 5, c: colors[i % colors.length], born: last, life: 500 + Math.random() * 700, up });
      }
      if (bits.length > 260) bits = bits.slice(-260);
    };
    const DIRT = ["#8a5a3a", "#b98346", "#5d4138", "#a9683d"];

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const { g, names } = props.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const [pw, ph] = [frame.clientWidth, frame.clientHeight];
      if (!pw || !ph) return;
      if (cv.width !== Math.round(pw * dpr) || cv.height !== Math.round(ph * dpr)) {
        cv.width = Math.round(pw * dpr);
        cv.height = Math.round(ph * dpr);
      }
      const k = Math.min(pw / 1280, ph / 720);
      const [W, H] = [pw / k, ph / k];
      const S = dpr * k;
      const p = plan(W, H, pad.top / k, pad.bottom / k);

      if (g.phase !== phase) {
        phase = g.phase;
        phaseAt = now;
        if (phase === "dawn" && g.night.fell && !first) fell = { key: krKey(g.night.fell[0], g.night.fell[1]), at: now + 1500, done: false };
      }
      const since = (now - phaseAt) / 1000;
      if (g.round !== round) {
        round = g.round;
        seen = new Map(g.cells.map((q) => [krKey(q.x, q.y), q]));
        actors.clear();
        opened.fill(0);
        grow = null;
        fell = null;
        bits = [];
        fx = { id: g.act?.id ?? 0, from: -1e9, done: {} };
        tubes = null;
      }
      if (first) g.hatches.forEach((h, i) => (opened[i] = h === null ? 0 : 1));
      first = false;
      if (g.act && g.act.id !== fx.id) fx = { id: g.act.id, from: now, done: {} };
      const act = g.act;
      const f = (now - fx.from) / 1000;
      const once = (key: string, at: number, fn: () => void) => {
        if (fx.done[key] || f < at || f > at + 3) return;
        fx.done[key] = true;
        fn();
      };

      const target = g.phase === "night" ? 1 : 0;
      night += clamp(target - night, -dt * 0.9, dt * 0.9);
      if (calm) night = target;

      if (SHED.has(g.phase)) drawShed(c, g, names, { W, H, S, t, since, foot: pad.bottom / k, top: pad.top / k });
      else drawMine();

      function drawMine() {
        // ---------- Що видно з тюбінгів ----------
        const live = new Map(g.cells.map((q) => [krKey(q.x, q.y), q]));
        const busy = act && (act.kind === "tile" || act.kind === "map") && act.x !== undefined ? krKey(act.x, act.y!) : -1;
        for (const [key, q] of live)
          if (!seen.has(key)) {
            // Копає 0,75 с, тоді тюбінг росте
            if (key === busy && f < 0.75) continue;
            seen.set(key, q);
            grow = { key, at: now };
            const [x, y] = [cx(p, q.x), cy(p, q.y)];
            burst(x, y, 26, DIRT, 130);
            sfx[q.dead ? "tumble" : "clank"]();
            tubes = null;
          }
        for (const [key, q] of seen)
          if (!live.has(key)) {
            const boom = act?.kind === "blast" && act.x !== undefined && krKey(act.x, act.y!) === key;
            if (boom && f < 0.95) continue;
            if (fell?.key === key && now < fell.at) continue;
            seen.delete(key);
            tubes = null;
            const [x, y] = [cx(p, q.x), cy(p, q.y)];
            shake = calm ? 0 : boom ? 13 : 10;
            burst(x, y, boom ? 60 : 44, boom ? ["#f7c93f", "#f2762e", "#fff3b0", ...DIRT] : DIRT, boom ? 260 : 170);
            if (boom) sfx.boom();
            else sfx.tumble();
          }
        g.hatches.forEach((h, i) => {
          if (h === null) return;
          if (act?.opened === i && f < 1.7) return;
          if (!opened[i]) {
            sfx.creak();
            opened[i] = 0.001;
          }
          const was = opened[i];
          opened[i] = Math.min(1, opened[i] + dt * 0.9);
          if (was < 0.75 && opened[i] >= 0.75 && act?.opened === i) {
            const [x, y] = [cx(p, KR.hatchX[i]), cy(p, KR.hatchY)];
            if (h === -1) {
              sfx.fanfare();
              burst(x, y, 70, ["#f7c93f", "#fff3b0", "#fdf6e4", "#3478f6"], 240, true);
            } else if (h === 0) sfx.quack();
            else sfx.trombone();
          }
        });

        // ---------- Камера ----------
        let to = { x: W / 2, y: H / 2, z: 1 };
        if (!calm) {
          const look = (x: number, y: number, z: number) => (to = { x: cx(p, x), y: cy(p, y), z });
          if (g.phase === "show" && act) {
            if (act.opened !== undefined && f > 0.9 && f < 6.6) look(KR.hatchX[act.opened], KR.hatchY - 0.4, 2.5);
            else if (act.x !== undefined && f < 1.9) look(act.x, act.y!, 1.5);
          }
          if (g.phase === "peek" && act?.hatch !== undefined) look(KR.hatchX[act.hatch], KR.hatchY - 0.5, 1.7);
          if (g.phase === "dawn" && g.night.fell && since > 0.7 && since < 4.6) look(g.night.fell[0], g.night.fell[1], 1.9);
        }
        const e = 1 - Math.exp(-dt * 4.2);
        if (!cam.x) Object.assign(cam, to);
        cam.x += (to.x - cam.x) * e;
        cam.y += (to.y - cam.y) * e;
        cam.z += (to.z - cam.z) * e;
        // За край сцени камера не дивиться
        const [vw, vh] = [W / cam.z / 2, H / cam.z / 2];
        const [vx, vy] = [clamp(cam.x, vw, W - vw), clamp(cam.y, vh, H - vh)];
        shake *= Math.exp(-dt * 5);
        const [jx, jy] = [(Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake];
        const view = () => c.setTransform(S * cam.z, 0, 0, S * cam.z, S * (W / 2 - vx * cam.z + jx), S * (H / 2 - vy * cam.z + jy));
        view();
        c.lineJoin = c.lineCap = "round";

        // ---------- Земля ----------
        const Q = Math.min(4, S * 1.5);
        // Відтінків вечора дванадцять: між ними місто лежить готовою картинкою
        const dusk = Math.round(night * 12) / 12;
        const sk = `${W.toFixed(0)}-${p.G.toFixed(0)}-${Q.toFixed(2)}-${dusk}`;
        if (sky?.key !== sk) {
          const img = sky?.img ?? document.createElement("canvas");
          img.width = Math.round(W * Q);
          img.height = Math.round(p.G * Q);
          const q = img.getContext("2d")!;
          q.setTransform(Q, 0, 0, Q, 0, 0);
          q.lineJoin = q.lineCap = "round";
          paintSky(q, p, ease(dusk));
          sky = { key: sk, img };
        }
        c.drawImage(sky.img, 0, 0, W, p.G);
        const layer = (paint: (q: G) => void) => {
          const img = document.createElement("canvas");
          img.width = Math.round(W * Q);
          img.height = Math.round((H - p.G + 12) * Q);
          const q = img.getContext("2d")!;
          q.setTransform(Q, 0, 0, Q, 0, -(p.G - 12) * Q);
          paint(q);
          return img;
        };
        const size = `${round}-${W.toFixed(0)}-${H.toFixed(0)}-${p.G.toFixed(0)}-${Q.toFixed(2)}`;
        if (ground?.key !== size) ground = { key: size, img: layer((q) => (paintGround(q, p, round), g.rocks.forEach(([x, y], i) => (q.save(), q.translate(cx(p, x), cy(p, y)), paintRock(q, p.cw / 2, p.ch / 2, i + round * 7), q.restore())))) };
        const tubeAt = (q: G, cell: KrCell) => {
          q.save();
          q.translate(cx(p, cell.x), cy(p, cell.y));
          paintTube(q, cell.e, cell.dead, p.cw / 2, p.ch / 2, cell.n + 3);
          q.restore();
        };
        const growing = grow && now - grow.at < 420 ? grow.key : -1;
        const tk = `${size}-${seen.size}-${growing}`;
        if (tubes?.key !== tk) {
          tubes = {
            key: tk,
            img: layer((q) => {
              q.drawImage(ground!.img, 0, p.G - 12, W, H - p.G + 12);
              g.hatches.forEach((h, i) => h !== null && tubeAt(q, { x: KR.hatchX[i], y: KR.hatchY, e: i === 0 ? 7 : i === 2 ? 13 : 15, dead: false, by: -1, n: 0 }));
              for (const [key, cell] of seen) if (key !== growing) tubeAt(q, cell);
            }),
          };
        }
        c.drawImage(tubes.img, 0, p.G - 12, W, H - p.G + 12);
        if (growing >= 0) {
          const cell = seen.get(growing);
          if (cell) {
            const r = ease(clamp((now - grow!.at) / 420)) * p.cw * 0.75;
            c.save();
            c.beginPath();
            c.arc(cx(p, cell.x), cy(p, cell.y), r, 0, Math.PI * 2);
            c.clip();
            tubeAt(c, cell);
            c.restore();
          }
        }
        // Ствол від поверхні до першої клітинки
        c.save();
        c.beginPath();
        c.rect(cx(p, KR.start.x) - 40, p.G - 8, 80, 14);
        c.clip();
        c.translate(cx(p, KR.start.x), p.G);
        path(c, `M${-TUBE.out / 2} -8h${TUBE.out}v14h${-TUBE.out}Z`, "#9db1ad", 4);
        path(c, `M${-TUBE.in / 2} -9h${TUBE.in}v20h${-TUBE.in}Z`, "#4a3c55", 3);
        c.restore();
        // Знахідки ще в землі
        for (const q of g.finds) {
          c.save();
          c.translate(cx(p, q.x), cy(p, q.y));
          paintFind(c, q.kind, t + q.x);
          c.restore();
        }

        // ---------- Приміряє ----------
        if (g.aim && g.phase === "turn") {
          c.save();
          c.globalAlpha = 0.62 + Math.sin(t * 5) * 0.14;
          c.translate(cx(p, g.aim.x), cy(p, g.aim.y));
          paintTube(c, g.aim.e, g.aim.dead, p.cw / 2 - 1, p.ch / 2 - 1, 1);
          c.globalAlpha = 1;
          c.setLineDash([9, 7]);
          c.lineDashOffset = -t * 20;
          path(c, `M${-p.cw / 2} ${-p.ch / 2}h${p.cw}v${p.ch}h${-p.cw}Z`, null, 4, "#f7c93f");
          c.setLineDash([]);
          c.restore();
        }

        // ---------- Темрява з дірками світла ----------
        const D = 0.34;
        const [sw, sh] = [Math.ceil(W * D), Math.ceil((H - p.G) * D)];
        if (shade.width !== sw || shade.height !== sh) {
          shade.width = sw;
          shade.height = sh;
        }
        const d = shade.getContext("2d")!;
        d.setTransform(D, 0, 0, D, 0, -p.G * D);
        d.globalCompositeOperation = "source-over";
        d.clearRect(0, p.G, W, H);
        d.fillStyle = `rgba(17,13,38,${0.32 + night * 0.46})`;
        d.fillRect(0, p.G, W, H);
        d.globalCompositeOperation = "destination-out";
        const lit = (x: number, y: number, r: number, a = 0.34) => {
          for (let i = 0; i < 3; i++) {
            d.fillStyle = `rgba(0,0,0,${a})`;
            d.beginPath();
            d.arc(x, y, r * (1 - i * 0.24), 0, Math.PI * 2);
            d.fill();
          }
        };
        const dim = 1 - night * 0.55;
        for (const cell of seen.values()) lit(cx(p, cell.x), cy(p, cell.y), 74 + Math.sin(t * 3 + cell.x * 5 + cell.y) * 2, (cell.dead ? 0.16 : 0.34) * dim);
        KR.hatchX.forEach((x, i) => lit(cx(p, x), cy(p, KR.hatchY), 72, 0.24 + opened[i] * 0.2));
        for (const q of g.finds) lit(cx(p, q.x), cy(p, q.y), 34, 0.22);
        for (const a of actors.values()) if (a.at >= 0) lit(a.x, a.y - 16, 84, 0.36);
        if (g.aim) lit(cx(p, g.aim.x), cy(p, g.aim.y), 70, 0.3);
        c.imageSmoothingEnabled = true;
        c.drawImage(shade, 0, p.G + 5, W, H - p.G);

        // ---------- Люки ----------
        KR.hatchX.forEach((x, i) => {
          c.save();
          c.translate(cx(p, x), cy(p, KR.hatchY));
          paintHatch(c, i, ease(opened[i]), g.hatches[i], p.cw / 2, p.ch / 2, t);
          c.restore();
          // Хто що казав про цей люк
          const list = g.claims.filter((q) => q.hatch === i);
          if (g.hatches[i] === null)
            list.slice(0, 5).forEach((q, j) => {
              const n = Math.min(5, list.length);
              const [x0, y0] = [cx(p, x) + (j - (n - 1) / 2) * 27, cy(p, KR.hatchY) - p.ch / 2 - 3];
              el(c, x0, y0, 12, 12, beastColor(g.order.indexOf(q.who)), 3);
              if (q.yes) path(c, `M${x0 - 5} ${y0}l4 5 7-9`, null, 3.6, "#fff");
              else path(c, `M${x0 - 4} ${y0 - 4}l8 8M${x0 + 4} ${y0 - 4}l-8 8`, null, 3.6, "#fff");
            });
          if (act?.hatch === i && g.phase === "peek") {
            // Рентген: кільця розходяться
            for (let j = 0; j < 3; j++) {
              const q = (t * 0.7 + j / 3) % 1;
              c.globalAlpha = 1 - q;
              el(c, cx(p, x), cy(p, KR.hatchY), 26 + q * 46, 22 + q * 38, null, 0);
              c.strokeStyle = "#8ff0dc";
              c.lineWidth = 5;
              c.stroke();
            }
            c.globalAlpha = 1;
          }
        });

        // ---------- Копер і бригада ----------
        const moving = [...actors.values()].some((a) => a.way.length);
        paintTower(c, p, moving && !calm ? t * 3 : 0.4, actors.size && [...actors.values()].some((a) => a.at >= 0) ? 1 : 0);
        crew();

        // ---------- Ефекти ходу ----------
        if (act) effects();
        for (const b of bits) {
          const a = (now - b.born) / b.life;
          if (a >= 1) continue;
          b.vy += (b.up ? 190 : 420) * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          c.globalAlpha = 1 - a * a;
          c.fillStyle = b.c;
          c.beginPath();
          c.arc(b.x, b.y, b.s, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
        bits = bits.filter((b) => now - b.born < b.life);
        if (night > 0.3) prowl();

        function slot(i: number) {
          const n = g.order.length;
          const half = Math.ceil(n / 2);
          const leftSide = i < half;
          const j = leftSide ? half - 1 - i : i - half;
          const side = leftSide ? half : n - half;
          const mid = cx(p, KR.start.x);
          const step = Math.min(100, (W / 2 - 340) / Math.max(1, side - 1));
          return { x: mid + (leftSide ? -1 : 1) * (84 + j * step), y: p.G - 4 };
        }
        function spot(key: number) {
          return { x: cx(p, key % KR.w), y: cy(p, Math.floor(key / KR.w)) + TUBE.floor, at: key };
        }
        function route(i: number, from: number, dest: number) {
          const start = krKey(KR.start.x, KR.start.y);
          const top = { x: cx(p, KR.start.x), y: p.G - 4, at: -1 };
          const out: Actor["way"] = [];
          let at = from;
          if (at < 0 && dest >= 0) {
            out.push(top, spot(start));
            at = start;
          }
          const goal = dest < 0 ? start : dest;
          if (at >= 0 && at !== goal) {
            const map = krIndex({ cells: [...seen.values()], rocks: [], hatches: g.hatches });
            const prev = new Map<number, number>([[at, -1]]);
            const queue = [at];
            while (queue.length && !prev.has(goal)) {
              const q = queue.shift()!;
              const cell = map.get(q);
              if (!cell || (cell.dead && q !== at)) continue;
              for (const dir of KR_DIRS) {
                if (!(cell.e & dir.b)) continue;
                const [x, y] = [cell.x + dir.x, cell.y + dir.y];
                if (x < 0 || y < 0 || x >= KR.w || y >= KR.h) continue;
                const nk = krKey(x, y);
                if (prev.has(nk) || !((map.get(nk)?.e ?? 0) & dir.back)) continue;
                prev.set(nk, q);
                queue.push(nk);
              }
            }
            if (prev.has(goal)) {
              const steps: number[] = [];
              for (let q = goal; q !== at; q = prev.get(q)!) steps.unshift(q);
              out.push(...steps.map(spot));
            } else out.push(spot(goal));
          }
          if (dest < 0) {
            if (at >= 0) out.push(top);
            out.push({ ...slot(i), at: -1 });
          }
          return out;
        }
        /** Де має стояти звір, що зараз ходить */
        function goal(): { who: number; at: number } | null {
          const id = g.phase === "turn" ? g.turn : g.phase === "show" || g.phase === "peek" ? act?.who : null;
          if (!id) return null;
          const who = g.order.indexOf(id);
          const spotOf = g.phase === "turn" ? g.aim : act && act.x !== undefined ? { x: act.x, y: act.y!, e: act.kind === "blast" ? 15 : (live.get(krKey(act.x, act.y!))?.e ?? 15) } : null;
          const start = krKey(KR.start.x, KR.start.y);
          if (g.phase !== "turn" && act?.kind === "scold") return { who, at: -1 };
          if (g.phase !== "turn" && (act?.kind === "skip" || act?.kind === "late")) return null;
          if (!spotOf) return { who, at: actors.get(who)?.at ?? start };
          // Сусідня прохідна клітинка, звідки зручно копати
          let best = start;
          for (const dir of KR_DIRS) {
            if (!(spotOf.e & dir.b)) continue;
            const q = seen.get(krKey(spotOf.x + dir.x, spotOf.y + dir.y));
            if (q && !q.dead && q.e & dir.back) {
              best = krKey(q.x, q.y);
              break;
            }
          }
          return { who, at: best };
        }

        function crew() {
          const want = goal();
          g.order.forEach((id, i) => {
            let a = actors.get(i);
            const home = slot(i);
            const dest = want?.who === i ? (want.at < 0 ? -1 : want.at) : -1;
            if (!a) actors.set(i, (a = { ...home, at: -1, way: [], left: false, walk: 0 }));
            const end = a.way.length ? a.way[a.way.length - 1].at : a.at;
            if (end !== dest) a.way = route(i, a.at, dest);
            if (!a.way.length && a.at < 0) Object.assign(a, home);
            // Іде: увесь шлях за секунду-півтори
            let left = 0;
            let [px, py] = [a.x, a.y];
            for (const q of a.way) {
              left += Math.hypot(q.x - px, q.y - py);
              [px, py] = [q.x, q.y];
            }
            let go = Math.max(260, left / 0.5) * dt;
            const walking = a.way.length > 0;
            while (a.way.length && go > 0) {
              const q = a.way[0];
              const dist = Math.hypot(q.x - a.x, q.y - a.y);
              if (Math.abs(q.x - a.x) > 2) a.left = q.x < a.x;
              if (dist <= go) {
                Object.assign(a, { x: q.x, y: q.y, at: q.at });
                a.way.shift();
                go -= dist;
              } else {
                a.x += ((q.x - a.x) / dist) * go;
                a.y += ((q.y - a.y) / dist) * go;
                go = 0;
              }
            }
            a.walk = walking ? a.walk + dt * 15 : 0;
            const under = a.at >= 0 || a.y > p.G + 2;
            const digging = want?.who === i && g.phase === "show" && f < 0.8 && act?.kind === "tile" && !walking ? (f * 3.2) % 1 : null;
            const blocked = g.blocked.includes(id);
            const asleep = g.phase === "night";
            const mood: Mood = asleep ? "sleep" : g.phase === "show" && act?.kind === "blast" && f < 1.4 ? "fear" : g.phase === "show" && act?.opened !== undefined && f > 2 ? (g.hatches[act.opened] === -1 ? "joy" : "sad") : blocked ? "sad" : g.sus[i] >= Math.max(2, Math.ceil((g.order.length - 1) / 2)) ? "sus" : "ok";
            const s = under ? 0.32 : g.order.length > 8 ? 0.47 : 0.52;
            c.save();
            c.translate(a.x, a.y);
            if (asleep) {
              // Сплять під ковдрою просто біля копра
              c.translate(0, -4);
              c.rotate(i % 2 ? 0.08 : -0.08);
            }
            c.scale(s * (a.left && under ? -1 : 1), s);
            paintBeast(c, { i, t: calm ? 0 : t, mood, walk: a.walk, dig: digging, hold: blocked && !under ? "paper" : g.turn === id ? "pick" : null, lamp: under, look: under ? 0.6 : 0 });
            c.restore();
            if (asleep) {
              const q = calm ? 0.4 : (t * 0.4 + i * 0.23) % 1;
              c.globalAlpha = Math.sin(q * Math.PI);
              text(c, "z", a.x + 16 + q * 10, a.y - 66 - q * 22, 13 + q * 7, "#fdf6e4");
              c.globalAlpha = 1;
            }
            // Чий хід: стрілка над каскою
            if (g.phase === "turn" && g.turn === id) {
              const y = a.y - (under ? 50 : 92) - Math.abs(Math.sin(t * 4)) * 5;
              path(c, `M${a.x - 9} ${y - 12}h18l-9 12Z`, "#f7c93f", 3);
            }
          });
        }

        function effects() {
          if (!act) return;
          const who = g.order.indexOf(act.who);
          const a = actors.get(who);
          if ((act.kind === "tile" || act.kind === "map") && act.find) {
            const q = clamp((f - 0.9) / 1.3);
            if (q > 0 && q < 1 && act.x !== undefined) {
              once("find", 0.9, () => sfx[act.find === "chest" ? "coin" : "pickup"]());
              c.save();
              c.translate(cx(p, act.x), cy(p, act.y!) - 26 - q * 26);
              c.scale(1.15, 1.15);
              c.globalAlpha = q > 0.8 ? (1 - q) * 5 : 1;
              paintFind(c, act.find, t);
              c.restore();
            }
          }
          if (act.kind === "tile") {
            once("hit1", 0.12, () => sfx.knock());
            once("hit2", 0.44, () => sfx.knock());
            if (f < 0.75 && act.x !== undefined && Math.random() < 0.4) burst(cx(p, act.x), cy(p, act.y!), 2, DIRT, 90);
          }
          if (act.kind === "blast" && act.x !== undefined && f < 0.95) {
            const [x, y] = [cx(p, act.x), cy(p, act.y!)];
            for (const o of [-9, 0, 9]) path(c, `M${x + o - 4} ${y - 14}h8v30h-8Z`, "#e5484d", 3);
            path(c, `M${x - 14} ${y - 2}h28`, null, 6);
            path(c, `M${x} ${y - 14}q8-12 14-8`, null, 3);
            const s = 5 + Math.random() * 5;
            path(c, `M${x + 14 - s} ${y - 22}h${s * 2}M${x + 14} ${y - 22 - s}v${s * 2}`, null, 4, "#f7c93f");
            once("fuse", 0, () => sfx.hiss());
          }
          if (act.kind === "blast" && f > 0.95 && f < 1.1 && !calm) {
            c.save();
            c.setTransform(1, 0, 0, 1, 0, 0);
            c.fillStyle = `rgba(255,240,190,${(1.1 - f) * 4})`;
            c.fillRect(0, 0, cv.width, cv.height);
            c.restore();
            view();
          }
          if (act.kind === "scold" && act.target && a) {
            const to = slot(g.order.indexOf(act.target));
            const from = slot(who);
            const q = ease(clamp((f - 0.3) / 0.9));
            if (f > 0.2 && f < 1.7) {
              c.save();
              c.translate(from.x + (to.x - from.x) * q, from.y - 60 - Math.sin(q * Math.PI) * 60);
              c.rotate(q * Math.PI * 4);
              c.scale(1.2, 1.2);
              paintPaper(c);
              c.restore();
            }
            once("fly", 0.2, () => sfx.whoosh());
            once("land", 1.2, () => (sfx.stamp(), burst(to.x, to.y - 50, 14, ["#fdf6e4", "#e5484d"], 110)));
          }
          if (act.kind === "xray" || act.kind === "map") once("ray", 0, () => sfx.rewind());
          if (act.kind === "skip" || act.kind === "late") {
            once("skip", 0.1, () => sfx.card());
            if (a && f < 2) {
              const y = a.y - 100;
              const s = act.kind === "late" ? "Проґавлено!" : "Здаю картку";
              c.save();
              c.translate(clamp(a.x, 80, W - 80), Math.max(pad.top / k + 14, y));
              path(c, "M-68-14H68V14H8L0 23L-8 14H-68Z", "#fdf6e4", 3);
              text(c, s, 0, 1, 14, INK, null);
              c.restore();
            }
          }
        }

        /** Уночі в тунелях щось вовтузиться: очі й тіні випадкові, правди не кажуть */
        function prowl() {
          const list = [...seen.values()].filter((q) => !q.dead);
          for (let i = 0; i < Math.min(4, list.length); i++) {
            const beat = Math.floor(t / 2.6 + i * 0.37);
            const q = list[(beat * 7 + i * 5) % list.length];
            const a = (t / 2.6 + i * 0.37) % 1;
            if (a > 0.7) continue;
            const [x, y] = [cx(p, q.x) + (a - 0.35) * 30, cy(p, q.y) + 2];
            c.globalAlpha = night;
            path(c, `M${x - 15} ${y + 17}C${x - 18} ${y - 18} ${x + 18} ${y - 18} ${x + 15} ${y + 17}Z`, "#1a1430", 0);
            if (a % 0.24 > 0.03) for (const s of [-6, 6]) el(c, x + s, y - 3, 3.4, 3.8, "#ffe58a", 0);
            c.globalAlpha = 1;
          }
        }
      }
    };

    // ---------- Побутівка ----------
    let said: Record<string, boolean> = {};
    let saidKey = "";
    function drawShed(c: G, g: KrPublic, names: string[], o: { W: number; H: number; S: number; t: number; since: number; foot: number; top: number }) {
      const { W, H, S, since } = o;
      const t = calm ? 0 : o.t;
      const mood = g.phase === "accuse" || g.phase === "reveal" ? "alarm" : g.phase === "roles" ? "calm" : "stern";
      const floor = H - o.foot - 54;
      const key = `${mood}-${W.toFixed(0)}-${H.toFixed(0)}-${floor.toFixed(0)}-${S.toFixed(2)}`;
      let img = shed[key];
      if (!img) {
        img = shed[key] = document.createElement("canvas");
        img.width = Math.round(W * S);
        img.height = Math.round(H * S);
        const q = img.getContext("2d")!;
        q.setTransform(S, 0, 0, S, 0, 0);
        paintShed(q, W, H, floor, { night: mood === "alarm", tone: mood });
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(img, 0, 0);
      c.setTransform(S, 0, 0, S, 0, 0);
      c.lineJoin = c.lineCap = "round";
      const swing = calm ? 0 : Math.sin(t * 1.1) * 0.07;
      const sk = `${g.phase}-${g.round}-${g.act?.id ?? 0}-${g.night.n}`;
      if (sk !== saidKey) {
        saidKey = sk;
        said = {};
      }
      const once = (key: string, fn: () => void) => {
        if (said[key]) return;
        said[key] = true;
        fn();
      };

      const n = g.order.length;
      const solo = g.excuse && (g.phase === "excuse" || g.phase === "judge" || g.phase === "verdict") ? g.order.indexOf(g.excuse.who) : -1;
      const step = Math.min(210, (W - 110) / n);
      const s = solo >= 0 ? 0.8 : Math.min(1.5, step / 88);
      const r = g.results[g.results.length - 1];
      const moles = g.phase === "reveal" && r ? r.moles.map((id) => g.order.indexOf(id)) : [];
      const place = (i: number) => {
        if (solo < 0) return { x: W / 2 + (i - (n - 1) / 2) * step, y: floor + 24 };
        // Свідки обабіч, винуватець посередині
        const list = g.order.map((_, j) => j).filter((j) => j !== solo);
        const j = list.indexOf(i);
        const half = Math.ceil(list.length / 2);
        const left = j < half;
        const q = left ? j : j - half;
        const cnt = left ? half : list.length - half;
        const gap = Math.min(118, (W / 2 - 190) / Math.max(1, cnt));
        return { x: W / 2 + (left ? -1 : 1) * (175 + (left ? half - 1 - q : q) * gap), y: floor + 6 };
      };
      const tag = (i: number, x: number, y: number, size: number, max: number) => {
        c.font = `900 ${size}px sans-serif`;
        let name = names[i] ?? "";
        text(c, name, 0, -999, size, "#fff", null);
        while (name.length > 2 && c.measureText(name).width > max) name = name.slice(0, -2) + "…";
        const w = c.measureText(name).width / 2 + 9;
        c.beginPath();
        c.roundRect(x - w, y - size * 0.8, w * 2, size * 1.6, 7);
        c.fillStyle = beastColor(i);
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.stroke();
        text(c, name, x, y + 1, size, "#fff", INK);
      };

      g.order.forEach((id, i) => {
        if (i === solo) return;
        const { x, y } = place(i);
        const mi = moles.indexOf(i);
        const open = mi < 0 ? 0 : clamp((since - UNMASK.first - mi * UNMASK.step) / UNMASK.fall);
        el(c, x, y + 1, 40 * s, 8 * s, "rgba(30,16,22,.35)", 0);
        c.save();
        c.translate(x, y);
        c.scale(s, s);
        if (open > 0) {
          once(`fall${mi}`, () => sfx.whoosh());
          paintMole(c, { i, t, open, joy: r?.win === "mole" && open === 1 });
          if (open === 1) once(`mole${mi}`, () => sfx.sting());
        } else {
          const all = g.phase === "reveal" && since > UNMASK.first + moles.length * UNMASK.step + UNMASK.fall;
          let look: Mood = "ok";
          if (g.phase === "reveal") look = !all ? "fear" : r?.win === "crew" ? "joy" : "sad";
          else if (g.phase === "sentence") look = g.sentence?.who === id ? "sad" : g.sentence?.who ? "smug" : "ok";
          else if (g.phase === "verdict") look = g.excuse?.ok ? "joy" : "sus";
          else if (g.phase !== "roles") look = "sus";
          const voted = g.done.includes(id);
          const eyes = g.phase === "roles" || g.phase === "council" || g.phase === "accuse" ? Math.sin(t * 0.9 + i * 2.1) : solo >= 0 ? (x < W / 2 ? 1 : -1) : 0;
          paintBeast(c, { i, t, mood: look, look: eyes, hold: voted ? "paper" : null });
        }
        c.restore();
        tag(i, x, y + 21, solo >= 0 ? 12 : n > 7 ? 13 : 17, (solo >= 0 ? 104 : step - 24));
      });
      if (solo >= 0) {
        const x = W / 2;
        const y = floor + 26;
        el(c, x, y + 1, 66, 13, "rgba(30,16,22,.4)", 0);
        c.save();
        c.translate(x, y);
        c.scale(1.62, 1.62);
        paintBeast(c, { i: solo, t, mood: g.phase === "verdict" ? (g.excuse!.ok ? "joy" : "sad") : g.phase === "judge" ? "smug" : "fear", hold: "paper", talk: g.phase === "judge" && since < 4 });
        c.restore();
        tag(solo, x, y + 20, 17, 220);
        if (g.phase === "verdict") {
          once("stamp", () => sfx.stamp());
          paintStamp(c, x, floor - 52, g.excuse!.ok ? "ПОВІРИЛИ" : "БРЕХНЯ", 44, g.excuse!.ok ? "#2fa866" : "#e5484d", since * 1.6);
        }
      }
      // Вирок планірки
      if (g.phase === "sentence" && g.sentence)
        g.order.forEach((id, i) => {
          const { x, y } = place(i);
          const v = g.sentence!.votes[id] ?? 0;
          for (let j = 0; j < v; j++) {
            if (since < 0.2 + j * 0.14) break;
            c.save();
            c.translate(x + ((j % 5) - Math.min(4, v - 1) / 2) * 17, y - 178 * s - Math.floor(j / 5) * 22);
            c.scale(0.62, 0.62);
            paintPaper(c, 3);
            c.restore();
          }
          if (g.sentence!.who === id && since > 1.3) {
            once("scold", () => sfx.stamp());
            paintStamp(c, x, y - 58 * s, "ДОГАНА", Math.max(17, 25 * s), "#e5484d", (since - 1.3) * 1.6);
          }
        });
      paintBulb(c, W / 2, o.top - 14, 34, swing);
      // Світло лампи: темні кути
      const a = mood === "alarm" ? 0.5 : mood === "stern" ? 0.32 : 0.16;
      const lx = W / 2 - Math.sin(swing) * 60;
      const grad = c.createRadialGradient(lx, floor - 90, W * 0.3, lx, floor - 90, W * 0.66);
      grad.addColorStop(0, "rgba(24,12,28,0)");
      grad.addColorStop(1, `rgba(24,12,28,${a})`);
      c.fillStyle = grad;
      c.fillRect(0, 0, W, H);
    }

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div ref={box} className="tv-pad absolute inset-0">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" data-testid="krit-scene" role="img" aria-label="Шахта: звірі копають тунель до люків" />
    </div>
  );
}
