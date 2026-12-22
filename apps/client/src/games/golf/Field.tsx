import { useEffect, useMemo, useRef } from "react";
import type { Room } from "@colyseus/sdk";
import { GOLF, GOLF_SUMO, GOLF_TRICKS, GameMsg, golfArena, golfPinAt, type GolfCourse, type GolfFx, type GolfPublic, type GolfTrack } from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";
import { sfx } from "../../lib/sfx";
import { BallArt, CannonArt, CoinArt, CourseArt, MoverArt, PinArt, SpinnerArt, WindArt, ballColor, cannonTransform, courseBox, holeScaleOf, lookOf, moverTransform, spinTransform } from "./Course";

const NS = "http://www.w3.org/2000/svg";
const INK = "#1a1420";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Playing {
  track: GolfTrack;
  startedAt: number;
  hitIdx: number;
  fxIdx: number;
  holed: Set<number>;
  water: Set<number>;
  /** Що зникає під час цього удару: id → кадр */
  goneAt: Map<string, number>;
}

/** Короткий ефект поверх поля: draw(k) з k 0…1 */
interface Spark {
  el: SVGGElement;
  t0: number;
  ms: number;
  draw: (k: number) => void;
}

function shape(g: SVGGElement, tag: string, attrs: Record<string, string | number>) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  g.appendChild(el);
  return el;
}

/** Уламки, що розлітаються з (x, y) */
function shards(g: SVGGElement, x: number, y: number, n: number, colors: string[], size: number, reach: number) {
  const parts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
    const d = reach * (0.5 + Math.random() * 0.5);
    const w = size * (0.6 + Math.random());
    return { a, d, spin: (Math.random() - 0.5) * 500, el: shape(g, "rect", { x: -w / 2, y: -w / 5, width: w, height: w / 2.5, fill: colors[i % colors.length], stroke: INK, "stroke-width": 2 }) };
  });
  return (k: number) => {
    const e = 1 - (1 - k) ** 3;
    for (const p of parts) p.el.setAttribute("transform", `translate(${x + Math.cos(p.a) * p.d * e} ${y + Math.sin(p.a) * p.d * e}) rotate(${p.spin * e})`);
    g.setAttribute("opacity", String(1 - k ** 3));
  };
}

/** Поле на ТВ: нерухоме — зі стану; під час удару все їде за траєкторією від сервера */
export function Field({ room, g, players, course }: { room: Room; g: GolfPublic; players: PlayerView[]; course: GolfCourse }) {
  const svg = useRef<SVGSVGElement>(null);
  const world = useRef<SVGGElement>(null);
  const fxLayer = useRef<SVGGElement>(null);
  const pin = useRef<SVGGElement>(null);
  const balls = useRef<(SVGGElement | null)[]>([]);
  const shadows = useRef<(SVGEllipseElement | null)[]>([]);
  const spins = useRef<(SVGGElement | null)[]>([]);
  const movers = useRef<(SVGGElement | null)[]>([]);
  const barrels = useRef<(SVGGElement | null)[]>([]);
  const playing = useRef<Playing | null>(null);
  const sparks = useRef<Spark[]>([]);
  const shake = useRef(0);
  const current = useRef({ g, course });
  current.current = { g, course };
  const avatars = new Map(players.map((p) => [p.id, p.avatar]));
  const names = new Map(players.map((p) => [p.id, p.name]));

  useEffect(() => {
    const off = room.onMessage(GameMsg.Frame, (track: GolfTrack) => {
      if (!track || !Array.isArray(track.frames)) return;
      const goneAt = new Map((track.fx ?? []).filter((f) => f.k === "gone").map((f) => [f.id!, f.f]));
      playing.current = { track, startedAt: performance.now(), hitIdx: 0, fxIdx: 0, holed: new Set(), water: new Set(), goneAt };
      sfx.puck(0.8);
      (window as unknown as { __golf?: number }).__golf = track.shot;
    });
    return () => off();
  }, [room]);

  useEffect(() => {
    let raf = 0;
    /** Де м'яч (і лунка) намальовані зараз: у паузах вони плавно переїжджають на нове місце */
    let shown: { x: number; y: number }[] = [];
    let pinShown: { x: number; y: number } | null = null;
    let hole = "";
    let last = performance.now();

    const spark = (ms: number, make: (el: SVGGElement) => (k: number) => void) => {
      const layer = fxLayer.current;
      if (!layer) return;
      const el = document.createElementNS(NS, "g");
      layer.appendChild(el);
      sparks.current.push({ el, t0: performance.now(), ms, draw: make(el) });
    };
    const boom = (x: number, y: number) => {
      sfx.boom();
      if (!calm()) shake.current = performance.now() + 380;
      spark(620, (el) => {
        const ring = shape(el, "circle", { cx: x, cy: y, r: 20, fill: "none", stroke: "#fff", "stroke-width": 14 });
        const fire = shape(el, "circle", { cx: x, cy: y, r: 20, fill: "#ff8a2a" });
        const core = shape(el, "circle", { cx: x, cy: y, r: 10, fill: "#ffe48a" });
        const bits = shards(el, x, y, 12, ["#7a1a14", "#3b2a24", "#ffd257"], 26, GOLF.boomR * 0.8);
        return (k) => {
          const e = 1 - (1 - k) ** 3;
          ring.setAttribute("r", String(20 + e * GOLF.boomR * 0.85));
          ring.setAttribute("stroke-width", String(14 * (1 - k)));
          fire.setAttribute("r", String(Math.max(0, 150 * Math.sin(Math.min(1, k * 1.6) * Math.PI))));
          core.setAttribute("r", String(Math.max(0, 95 * Math.sin(Math.min(1, k * 2) * Math.PI))));
          bits(k);
        };
      });
    };
    const onFx = (f: GolfFx, live: Playing, c: GolfCourse, st: GolfPublic) => {
      if (f.k === "boom") return boom(f.x!, f.y!);
      if (f.k === "fire") {
        sfx.boom();
        return spark(450, (el) => {
          const puffs = [0, 1, 2, 3, 4].map((i) => ({ a: i * 1.25, el: shape(el, "circle", { fill: "#fff", opacity: 0.8 }) }));
          return (k) => {
            for (const p of puffs) {
              p.el.setAttribute("cx", String(f.x! + Math.cos(p.a) * (30 + 60 * k)));
              p.el.setAttribute("cy", String(f.y! + Math.sin(p.a) * (30 + 60 * k)));
              p.el.setAttribute("r", String(26 * (1 - k)));
            }
          };
        });
      }
      if (f.k === "air") return sfx.whoosh();
      const id = f.id!;
      const n = Number(id.slice(1));
      if (id[0] === "k" && c.blocks?.[n]) {
        const b = c.blocks[n];
        sfx.crack();
        spark(520, (el) => shards(el, b.x, b.y, 9, ["#c08a4e", "#d6a366", "#8f6232"], 46, 130));
      } else if (id[0] === "g") sfx.creak();
      else if (id[0] === "c") {
        const coin = st.coins[n];
        if (!coin) return;
        sfx.pickup();
        const color = ballColor(st.balls[f.b ?? 0]?.color ?? 0);
        spark(800, (el) => {
          const t = shape(el, "text", { x: coin.x, "text-anchor": "middle", "font-size": 46, "font-weight": 900, fill: color, stroke: INK, "stroke-width": 9, "paint-order": "stroke" });
          t.textContent = `+${coin.v}`;
          return (k) => {
            t.setAttribute("y", String(coin.y - 20 - 70 * (1 - (1 - k) ** 2)));
            el.setAttribute("opacity", String(1 - k ** 4));
          };
        });
      }
      void live;
    };

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { g: st, course: c } = current.current;
      const p = playing.current;
      const now = performance.now();
      const ease = 1 - Math.exp(-(now - last) / 130);
      last = now;
      const key = `${st.hole?.number}`;
      const fresh = key !== hole;
      hole = key;
      let fi = 0;
      if (p) {
        fi = (now - p.startedAt) / p.track.step;
        if (fi > p.track.frames.length - 1 + 700 / p.track.step || fresh) playing.current = null;
        while (p.hitIdx < p.track.hits.length && p.track.hits[p.hitIdx][0] <= fi) {
          const [, power, kind] = p.track.hits[p.hitIdx++];
          if (kind === 1) sfx.puck(0.3 + power);
          else sfx.wall();
        }
        const fx = p.track.fx ?? [];
        while (p.fxIdx < fx.length && fx[p.fxIdx].f <= fi) onFx(fx[p.fxIdx++], p, c, st);
      }
      const live = playing.current;
      const clock = live ? live.track.clock + Math.min(fi, live.track.frames.length - 1) * live.track.frameT : st.clock;

      // Усе, що рухається за годинником лунки: у паузах воно стоїть
      (c.spinners ?? []).forEach((s, i) => spins.current[i]?.setAttribute("transform", spinTransform(s, clock)));
      (c.movers ?? []).forEach((m, i) => movers.current[i]?.setAttribute("transform", moverTransform(m, clock)));
      (c.cannons ?? []).forEach((k, i) => barrels.current[i]?.setAttribute("transform", cannonTransform(k, clock)));
      const [px, py] = golfPinAt(c, clock, st.pin);
      if (!pinShown || fresh || !st.pin) pinShown = { x: px, y: py };
      else pinShown = { x: pinShown.x + (px - pinShown.x) * ease, y: pinShown.y + (py - pinShown.y) * ease };
      pin.current?.setAttribute("transform", `translate(${pinShown.x} ${pinShown.y})`);

      // Ящики, бочки, брами, монети
      const gone = new Set(st.gone);
      svg.current?.querySelectorAll<SVGElement>("[data-gone]").forEach((el) => {
        const id = el.dataset.gone!;
        const at = live?.goneAt.get(id);
        el.style.display = at !== undefined ? (fi >= at ? "none" : "") : gone.has(id) ? "none" : "";
      });

      if (fresh) shown = [];
      st.balls.forEach((b, i) => {
        const el = balls.current[i];
        if (!el) return;
        let x = b.x;
        let y = b.y;
        let scale = 1;
        let lift = 0;
        let visible = !b.holed && !b.out;
        if (live) {
          const t = live.track;
          const total = t.frames.length - 1;
          const a = Math.max(0, Math.min(total, Math.floor(fi)));
          const k = Math.min(1, Math.max(0, fi - a));
          const fa = t.frames[a];
          const fb = t.frames[Math.min(total, a + 1)];
          if (fa && fa.length > i * 2 + 1) {
            const jump = Math.hypot(fb[i * 2] - fa[i * 2], fb[i * 2 + 1] - fa[i * 2 + 1]) > 120;
            x = jump ? fa[i * 2] : fa[i * 2] + (fb[i * 2] - fa[i * 2]) * k;
            y = jump ? fa[i * 2 + 1] : fa[i * 2 + 1] + (fb[i * 2 + 1] - fa[i * 2 + 1]) * k;
          }
          for (const f of t.fx ?? []) if (f.k === "air" && f.b === i && fi >= f.f && fi < f.to!) lift = Math.max(lift, 4 * ((fi - f.f) / (f.to! - f.f)) * (1 - (fi - f.f) / (f.to! - f.f)));
          const holedAt = t.holed[i] ?? -1;
          const waterAt = t.water[i] ?? -1;
          visible = visible || holedAt >= 0 || waterAt >= 0;
          if (holedAt >= 0 && fi >= holedAt) {
            if (!live.holed.has(i)) {
              live.holed.add(i);
              sfx.ding();
            }
            scale = Math.max(0, 1 - ((fi - holedAt) * t.step) / 300);
          }
          if (waterAt >= 0 && fi >= waterAt) {
            if (!live.water.has(i)) {
              live.water.add(i);
              if (c.open) sfx.whoosh();
              else sfx.splash();
              const [wx, wy] = [x, y];
              spark(600, (g2) => {
                const rings = [0, 1].map(() => shape(g2, "circle", { cx: wx, cy: wy, fill: "none", stroke: lookOf(c).wetLine, "stroke-width": 7 }));
                return (k2) => {
                  rings.forEach((r, q) => r.setAttribute("r", String(GOLF.ballR + Math.max(0, k2 - q * 0.2) * 70)));
                  g2.setAttribute("opacity", String(1 - k2));
                };
              });
            }
            scale = Math.max(0, 1 - ((fi - waterAt) * t.step) / 300);
          }
          shown[i] = { x, y };
        } else {
          const q = shown[i];
          if (q) {
            x = q.x + (b.x - q.x) * ease;
            y = q.y + (b.y - q.y) * ease;
          }
          shown[i] = { x, y };
        }
        el.setAttribute("transform", `translate(${x} ${y - lift * 46}) scale(${scale * (1 + lift * 0.55)})`);
        el.style.display = visible && scale > 0.02 ? "" : "none";
        const sh = shadows.current[i];
        if (sh) {
          sh.setAttribute("transform", `translate(${x + 3 + lift * 14} ${y + 6 + lift * 26}) scale(${scale * (1 - lift * 0.2)})`);
          sh.style.display = el.style.display;
        }
      });

      sparks.current = sparks.current.filter((s) => {
        const k = (now - s.t0) / s.ms;
        if (k >= 1) s.el.remove();
        else s.draw(k);
        return k < 1;
      });
      const left = shake.current - now;
      world.current?.setAttribute("transform", left > 0 ? `translate(${Math.sin(now / 17) * left * 0.04} ${Math.cos(now / 13) * left * 0.04})` : "");
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      sparks.current.forEach((s) => s.el.remove());
      sparks.current = [];
    };
  }, []);

  const aiming = g.phase === "aim";
  const kind = g.phase === "intro" || g.phase === "holeIntro" || g.phase === "holeEnd" ? null : g.twist?.kind;
  const box = courseBox(course);
  const arena = useMemo(() => golfArena(course, g.shrink), [course, g.shrink]);
  const next = useMemo(
    () => (course.rule === "sumo" && g.stroke < (g.hole?.limit ?? 0) && g.phase !== "holeEnd" ? golfArena(course, 1 - GOLF_SUMO.shrink * Math.max(1, g.stroke)).shape : null),
    [course, g.stroke, g.hole?.limit, g.phase === "holeEnd"], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const ink = { stroke: INK, strokeWidth: 8, paintOrder: "stroke" as const };
  const dark = aiming && kind === "dark";
  return (
    <svg ref={svg} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="block h-full w-full overflow-visible" data-testid="golf-field">
      <g ref={world}>
        <CourseArt course={arena} iced={kind === "ice"} shrinkTo={next} idPrefix="tv" />
        {(course.cannons ?? []).map((c, i) => (
          <CannonArt key={`${course.id}-c${i}`} c={c} clock={g.clock} gRef={(el) => void (barrels.current[i] = el)} />
        ))}
        {g.coins.map((c, i) => (
          <g key={`${course.id}-${g.hole?.number}-c${i}`} data-gone={`c${i}`} transform={`translate(${c.x} ${c.y})`}>
            <CoinArt v={c.v} />
          </g>
        ))}
        {!course.rule && (
          <g ref={pin} data-hole="1">
            <PinArt course={course} scale={holeScaleOf(kind)} magnet={kind === "magnet"} />
          </g>
        )}
        <g clipPath="url(#tv-clip)">
          {(course.movers ?? []).map((m, i) => (
            <g key={`${course.id}-m${i}`} ref={(el) => void (movers.current[i] = el)} transform={moverTransform(m, g.clock)}>
              <MoverArt m={m} i={i} />
            </g>
          ))}
        </g>
        {(course.spinners ?? []).map((s, i) => (
          <SpinnerArt key={`${course.id}-${i}`} s={s} clock={g.clock} knife={course.theme === "kitchen" && s.arms === 1} gRef={(el) => void (spins.current[i] = el)} />
        ))}
        {dark && <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={24} fill="#07060c" data-testid="golf-dark" />}
        {aiming &&
          g.balls.map((b) => {
            const a = g.aims[b.id];
            if (!a || b.done) return null;
            const len = 70 + a.power * 420;
            const at = { x1: b.x + a.dx * (GOLF.ballR + 6), y1: b.y + a.dy * (GOLF.ballR + 6), x2: b.x + a.dx * len, y2: b.y + a.dy * len };
            return (
              <g key={`aim-${b.id}`} strokeLinecap="round" strokeDasharray={b.shot ? undefined : "18 14"}>
                <line {...at} stroke={INK} strokeWidth={13} opacity={0.45} />
                <line {...at} stroke={ballColor(b.color)} strokeWidth={8} />
              </g>
            );
          })}
        {g.balls.map((b, i) => (
          <ellipse key={`sh-${b.id}`} ref={(el) => void (shadows.current[i] = el)} rx={GOLF.ballR + 2} ry={GOLF.ballR} fill={INK} opacity={0.35} />
        ))}
        {g.balls.map((b, i) => (
          <g key={b.id} ref={(el) => void (balls.current[i] = el)} data-ball={b.id} data-alb={`golf-ball-${b.id}`}>
            <BallArt color={b.color} avatar={avatars.get(b.id) ?? -1} halo />
            {g.tricks[b.id] && (
              <g transform={`translate(0 ${-GOLF.ballR - 22})`} data-testid="golf-trick">
                <circle r={19} fill="#ffc53d" stroke={INK} strokeWidth={4} />
                <text y={2} fontSize={22} textAnchor="middle" dominantBaseline="middle">
                  {GOLF_TRICKS[g.tricks[b.id]].emoji}
                </text>
              </g>
            )}
            {aiming && b.shot && !b.done && (
              <g transform="translate(20 -24)">
                <circle r={13} fill="#4fb866" stroke={INK} strokeWidth={3} />
                <path d="M-6 0L-1.5 5L6-5" fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}
          </g>
        ))}
        {aiming &&
          g.balls.map((b) => {
            if (b.done) return null;
            const near = (fx: (o: (typeof g.balls)[number]) => boolean) => g.balls.some((o) => o !== b && !o.done && fx(o));
            const R = GOLF.ballR;
            const right = { x: b.x + R + 12, y: b.y + 2, anchor: "start" as "start" | "middle" | "end" };
            const left = { x: b.x - R - 12, y: b.y + 2, anchor: "end" as const };
            const side = (k: 1 | -1) => near((o) => (o.x - b.x) * k > 0 && (o.x - b.x) * k < 170 && Math.abs(o.y - b.y) < 34);
            const wide = b.x + R + 12 + (names.get(b.id)?.length ?? 0) * 17 > box.x + box.w;
            // Ім'я — праворуч від м'яча; якщо там сусід чи борт — ліворуч; якщо зайнято й там — зверху або знизу
            let pos = right;
            if ((side(1) || wide) && !side(-1)) pos = left;
            else if (side(1)) pos = near((o) => Math.abs(o.x - b.x) < 90 && b.y - o.y > 0 && b.y - o.y < 60) ? { x: b.x, y: b.y + R + 22, anchor: "middle" } : { x: b.x, y: b.y - R - 18, anchor: "middle" };
            // Скільки літер вміститься до бічної панелі
            const fit = pos.anchor === "start" ? Math.max(4, Math.floor((box.x + box.w + 10 - pos.x) / 17)) : 99;
            return (
              <text key={`tag-${b.id}`} x={pos.x} y={pos.y} textAnchor={pos.anchor} dominantBaseline="middle" fontSize={27} fontWeight={900} fill={ballColor(b.color)} {...ink}>
                {(names.get(b.id) ?? "").length > fit ? `${names.get(b.id)!.slice(0, fit - 1)}…` : names.get(b.id)}
              </text>
            );
          })}
        <g ref={fxLayer} pointerEvents="none" />
        {kind === "wind" && g.twist?.wind && (aiming || g.phase === "rolling") && <WindArt wind={g.twist.wind} />}
      </g>
    </svg>
  );
}
