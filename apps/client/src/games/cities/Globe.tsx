import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { AVATARS, citBoard, type CitPublic } from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";
import { angle, drawArc, drawDots, drawGlobe, drawPlane, drawStop, drawTag, Eye, INK, loadGlobe, mix, slerp, vec, type Cam, type GlobeData, type Vec } from "./sphere";

const HOME = vec([48.55, 31.25]);
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const cut = (t: number) => Math.max(0, Math.min(1, t));

/** Скільки фази минуло, 0..1: сервер може йти прискорено, тож рахуємо частками */
export type Clock = () => number;

interface Props {
  g: CitPublic;
  byId: Map<string, PlayerView>;
  clock: Clock;
}

export function Globe({ g, byId, clock }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const calm = !!useReducedMotion();
  const live = useRef({ g, byId, clock, calm });
  live.current = { g, byId, clock, calm };

  useEffect(() => {
    // Полотна беремо собі: останній кадр може спрацювати вже після того, як React їх прибрав
    const still = back.current!;
    const over = front.current!;
    const frameBox = box.current!;
    let data: GlobeData | null = null;
    let raf = 0;
    let dead = false;
    let painted = "";
    let cam: Cam | null = null;
    let last = performance.now();
    /** Коли вперше побачили рейс: від цієї миті він летить */
    const born = new Map<string, number>();
    const eye = new Eye();
    const load = () =>
      loadGlobe().then(
        (d) => (data = d),
        () => !dead && setTimeout(load, 2000),
      );
    void load();

    const size = () => {
      const b = still;
      const f = over;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      eye.w = b.clientWidth;
      eye.h = b.clientHeight;
      eye.top = parseFloat(getComputedStyle(frameBox).paddingTop) || 0;
      for (const c of [b, f]) {
        c.width = Math.round(eye.w * dpr);
        c.height = Math.round(eye.h * dpr);
        c.getContext("2d")!.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      painted = "";
      cam = null;
    };
    const ro = new ResizeObserver(size);
    ro.observe(still);
    size();

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const { g, byId, clock, calm } = live.current;
      const { w, h } = eye;
      if (w < 10 || !g.from) return;
      /** Висота без смуги під панеллю: куля за розміром і місцем рахується від неї */
      const tall = h - eye.top;
      const u = Math.min(tall / 100, w / 192);
      /** Праворуч стоїть табло */
      const free = w - 66 * u;
      const home = g.area === "ukraine";
      const p = clock();
      const color = (id: string | null) => (id ? (AVATARS[byId.get(id)?.avatar ?? 0]?.color ?? INK.been) : "#ffffff");

      // Звідки летять рейси: коли переможець уже приземлився, голова маршруту — це він
      const win = g.rows.find((r) => r.win);
      const landed = !!win && (g.phase === "landed" || g.trail[g.trail.length - 1].name === win.name);
      const head = landed ? g.trail[g.trail.length - 2] : g.trail[g.trail.length - 1];
      const from = vec(head.at);
      const plan = g.phase === "board" ? citBoard(g.rows.length) : null;
      const at = plan ? p * plan.total : 0;
      /** Політ переможця, 0..1 */
      const fly = g.phase === "landed" ? ease(cut(p / 0.42)) : plan ? ease(cut((at - plan.fly) / 2300)) : 0;
      const trip = g.phase === "trip" ? cut(p / 0.8) * (g.trail.length - 1) : null;

      // ---------- Камера ----------
      const base = tall * 0.45;
      let want: Cam;
      if (home) want = { at: HOME, r: Math.min(free / 0.262, tall / 0.178) };
      else if (g.phase === "intro") want = { at: vec([28, 30 - p * 200]), r: base };
      else if (trip !== null) {
        const i = Math.min(g.trail.length - 2, Math.floor(trip));
        want = { at: p > 0.8 ? vec([25, g.trail[g.trail.length - 1].at[1] + (p - 0.8) * 500]) : slerp(vec(g.trail[i].at), vec(g.trail[i + 1].at), ease(trip - i)), r: base };
      } else if (win && fly > 0) {
        const to = vec(win.at);
        const far = angle(from, to);
        const near = slerp(from, to, fly);
        want = { at: near, r: base * (1 + 0.55 * (1 - Math.sin(Math.PI * fly) * Math.min(1, far * 1.5))) };
      } else if (plan) {
        const i = Math.min(g.rows.length - 1, Math.floor((at - 300) / (citBoard(g.rows.length).row(1) - 700)));
        want = { at: i < 0 ? from : slerp(from, vec(g.rows[i].at), 0.6), r: base };
      } else if (g.ways.length) want = { at: mix([[from, 1.4], ...g.ways.map((x) => [vec(x.to), 1 / g.ways.length] as [Vec, number])]), r: base };
      else want = { at: from, r: base * (g.phase === "answer" ? 1 : 1.5) };
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const following = g.phase === "intro" || trip !== null || fly > 0;
      const k = calm || !cam ? 1 : 1 - Math.exp(-dt * (following ? 6 : 2.4));
      cam = cam ? { at: angle(cam.at, want.at) < 1e-4 ? want.at : slerp(cam.at, want.at, k), r: Math.abs(cam.r - want.r) < 0.5 ? want.r : cam.r + (want.r - cam.r) * k } : want;
      eye.x = free / 2;
      eye.y = eye.top + tall * (home ? 0.5 : 0.48);
      eye.aim(cam.at, cam.r);

      // ---------- Нерухомий шар ----------
      const visited = new Set(g.visited);
      const key = [cam.at.map((v) => v.toFixed(4)).join(), cam.r.toFixed(1), visited.size, !!data, g.area].join("|");
      if (key !== painted) {
        const moving = painted.split("|")[0] !== key.split("|")[0];
        drawGlobe(still.getContext("2d")!, data, eye, { area: g.area, visited, moving });
        painted = key;
      }

      // ---------- Рейси ----------
      const ctx = over.getContext("2d")!;
      ctx.clearRect(0, 0, w, h);
      if (g.phase === "answer" || g.phase === "turn" || g.phase === "steal") drawDots(ctx, data, eye, g.letter, g.area, 0.95);
      else if (g.phase === "letter") drawDots(ctx, data, eye, g.letter, g.area, cut((p - 0.35) * 4));

      const legs = trip !== null ? trip : (landed ? g.trail.length - 2 : g.trail.length - 1);
      const stops = g.trail.map((s) => vec(s.at));
      const wide = trip !== null ? 0.62 * u : 0.5 * u;
      for (let i = 0; i < Math.min(stops.length - 1, Math.ceil(legs)); i++) {
        const till = cut(legs - i);
        const tip = drawArc(ctx, eye, stops[i], stops[i + 1], till, { color: trip !== null ? color(g.trail[i + 1].by) : "#ffffff", width: wide, casing: INK.ink, dash: trip === null ? [u * 1.3, u * 0.9] : undefined, flat: home });
        if (trip !== null && till < 1 && tip) drawPlane(ctx, tip.x, tip.y, tip.dir, 5 * u, "#fff");
      }
      for (let i = 0; i <= Math.floor(legs); i++) {
        const s = eye.see(stops[i]);
        if (s) drawStop(ctx, s, 0.6 * u, "#fff");
      }

      const show = (id: string | null, to: Vec, t: number, thick = 0.85) => {
        const tip = drawArc(ctx, eye, from, to, t, { color: color(id), width: thick * u, casing: INK.ink, flat: home });
        if (t < 1) tip && drawPlane(ctx, tip.x, tip.y, tip.dir, 5.4 * u, color(id));
        else {
          const s = eye.see(to);
          if (s) drawStop(ctx, s, 1 * u, color(id));
        }
      };
      if (g.phase === "answer")
        for (const x of g.ways) {
          const b = `${g.round}-${x.id}`;
          if (!born.has(b)) born.set(b, now);
          show(x.id, vec(x.to), calm ? 1 : ease(cut((now - born.get(b)!) / 2000)));
        }
      if (plan) {
        g.rows.forEach((r, i) => {
          if (at < plan.row(i) || (r.win && fly > 0) || (fly > 0.5 && !r.win)) return;
          show(r.by, vec(r.at), 1, r.win ? 1 : 0.7);
        });
        const i = g.rows.filter((_, k) => at >= plan.row(k)).length - 1;
        if (i >= 0 && fly === 0) {
          const s = eye.see(vec(g.rows[i].at));
          if (s) drawTag(ctx, eye, s, g.rows[i].name, 3.1 * u, INK.been, INK.ink, free);
        }
      }
      if (win && (fly > 0 || g.phase === "landed")) {
        show(win.by, vec(win.at), fly, 1);
        const s = eye.see(vec(win.at));
        if (s && fly > 0.93) drawTag(ctx, eye, s, win.name, 3.8 * u, INK.been, INK.ink, free);
      } else if (g.phase !== "intro" && trip === null && !(plan && g.rows.length && at >= plan.row(0))) {
        const s = eye.see(from);
        if (s) {
          if (!calm && (g.phase === "answer" || g.phase === "turn")) {
            const t = (now / 1600) % 1;
            ctx.beginPath();
            ctx.arc(s[0], s[1], (1.2 + t * 3.4) * u, 0, 7);
            ctx.strokeStyle = INK.been;
            ctx.globalAlpha = 1 - t;
            ctx.lineWidth = 0.4 * u;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          drawStop(ctx, s, 1.1 * u, INK.been);
          drawTag(ctx, eye, s, head.name, 3.3 * u, INK.been, INK.ink, free);
        }
      }
      if (trip !== null) {
        const i = Math.round(trip);
        const s = eye.see(stops[i]);
        if (s && Math.abs(trip - i) < 0.4) drawTag(ctx, eye, s, g.trail[i].name, 3.4 * u, INK.been, INK.ink, free);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div ref={box} className="tv-stage-box">
      <canvas ref={back} className="absolute inset-0 h-full w-full" />
      <canvas ref={front} className="absolute inset-0 h-full w-full" data-testid="cit-globe" />
    </div>
  );
}
