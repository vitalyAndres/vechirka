import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PL_COLORS, PL_COLS, PL_FINGERS, PL_ROWS, PL_SIDES, PlGrip, type GripEvent, type PlAction, type PlPublic, type PlSide, type PlTable } from "@vechirka/shared";
import { buzz } from "../../lib/sfx";
import { useElapsed } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { askLine, cap, Cutlery, Hand, Lives, Plate, SIDE_BG, skinOf } from "./parts";
import { INK, Painter, spot, type Layout } from "./paint";

/** Коротко, щоб влізло між рукою й тарілкою */
const TWIST_SHORT = { dark: "кришки", both: "разом", swap: "заміна", rush: "бігом!" } as const;
const WRONG = { color: "Не той колір", empty: "Порожня тарілка", busy: "Тут уже палець", lift: "Спершу підніми старий" } as const;

/**
 * Телефон-стіл: усі дотики йдуть у хват (PlGrip), а він каже серверові, хто куди став і хто відпустив.
 * Екран на весь телефон, без жестів браузера; написи видно з обох боків.
 */
export function Touch({ g, t, byId, paused, send }: { g: PlPublic; t: PlTable; byId: Map<string, PlayerView>; paused: boolean; send: (a: PlAction) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layout = useRef<Layout>({ land: false, ox: 0, oy: 0, cw: 1, ch: 1 });
  const size = useRef({ W: 0, H: 0 });
  const [strip, setStrip] = useState(64);
  const [hint, setHint] = useState<{ text: string; at: number } | null>(null);
  const flash = useRef<{ cell: number; at: number } | null>(null);
  const human: [boolean, boolean] = [!byId.get(t.ids[0])?.bot, !byId.get(t.ids[1])?.bot];
  const elapsed = useElapsed(g, paused);
  const live = useRef({ g, t, elapsed, send });
  live.current = { g, t, elapsed, send };

  const grip = useRef<PlGrip>(null as unknown as PlGrip);
  grip.current ??= new PlGrip(g.board, (e: GripEvent) => {
    if (e.type === "wrong") {
      buzz([40, 30, 40]);
      if (e.cell !== null) flash.current = { cell: e.cell, at: performance.now() };
      return setHint({ text: WRONG[e.why], at: Date.now() });
    }
    buzz(e.type === "put" ? 25 : e.type === "slip" ? [200, 60, 200] : e.type === "lift" ? 90 : e.type === "break" ? [60, 40, 60] : 15);
    live.current.send(e);
  });

  // Новий стан сервера — до першого кадру, щоб жоден дотик не лишився без команди
  const first = useRef(true);
  useLayoutEffect(() => {
    grip.current.sync(t, g.call, human);
    if (first.current) grip.current.recover();
    first.current = false;
  }, [t, g.call]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => grip.current.freeze(paused), [paused]);
  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(null), 1300);
    return () => clearTimeout(id);
  }, [hint]);

  useEffect(() => {
    const el = box.current!;
    const cv = canvas.current!;
    const c = cv.getContext("2d")!;
    const ratio = Math.min(2, devicePixelRatio || 1);
    const painter = new Painter(c, matchMedia("(prefers-reduced-motion: reduce)").matches);
    const fit = () => {
      const W = el.clientWidth;
      const H = el.clientHeight;
      size.current = { W, H };
      const s = Math.round(Math.min(92, Math.max(50, H * 0.105)));
      setStrip(s);
      // Від країв екрана відступаємо: там живуть жести самого телефона
      const side = Math.max(10, W * 0.035);
      const cw = (W - side * 2) / PL_COLS;
      const ch = Math.min((H - s * 2 - 8) / PL_ROWS, cw * 1.3);
      layout.current = { land: false, cw, ch, ox: side, oy: (H - ch * PL_ROWS) / 2 };
      el.dataset.layout = JSON.stringify(layout.current);
      cv.width = Math.round(W * ratio);
      cv.height = Math.round(H * ratio);
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);

    const at = (e: Touch) => {
      const r = el.getBoundingClientRect();
      const l = layout.current;
      return { col: (e.clientX - r.left - l.ox) / l.cw - 0.5, row: (e.clientY - r.top - l.oy) / l.ch - 0.5 };
    };
    const on = (type: string, fn: (t: Touch, now: number) => void) => {
      const h = (e: Event) => {
        if (e.cancelable) e.preventDefault();
        for (const x of (e as TouchEvent).changedTouches) fn(x, performance.now());
      };
      el.addEventListener(type, h, { passive: false });
      return () => el.removeEventListener(type, h);
    };
    const off = [
      on("touchstart", (x) => grip.current.start(x.identifier, at(x))),
      on("touchmove", (x, now) => grip.current.move(x.identifier, at(x), now)),
      on("touchend", (x, now) => grip.current.end(x.identifier, now)),
    ];
    const cancel = () => grip.current.cancel();
    const stop = (e: Event) => e.preventDefault();
    el.addEventListener("touchcancel", cancel);
    el.addEventListener("contextmenu", stop);
    // iOS: щипок двома пальцями не має збільшувати сторінку
    document.addEventListener("gesturestart", stop, { passive: false });

    let raf = 0;
    let prev = performance.now();
    const frame = (now: number) => {
      const { g, t } = live.current;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      grip.current.tick(performance.now());
      const l = layout.current;
      const { W, H } = size.current;
      if (W && l.cw > 1) {
        // Свій бік малюємо з хвата: він знає про пальці раніше за сервер
        const spots = ([0, 1] as const).map((s) => (human[s] ? grip.current.sides[s].map((f) => ({ finger: f.finger, cell: f.cell })) : t.spots[s])) as PlTable["spots"];
        const skin: [string, string] = [skinOf(byId.get(t.ids[0])?.avatar), skinOf(byId.get(t.ids[1])?.avatar)];
        const eaten = [...new Set([...t.eaten, ...([0, 1] as const).flatMap((s) => t.spots[s].map((x) => x.cell)).filter((x) => !spots.flat().some((y) => y.cell === x))])];
        painter.draw({ table: { ...t, spots, eaten }, board: g.board, call: g.call, skin, hands: [!human[0], !human[1]] }, l, W, H, dt, ratio);
        rings(c, l, grip.current, human, skin, now, t);
        const f = flash.current;
        if (f && now - f.at < 500) {
          const p = spot(l, f.cell);
          const r = Math.min(l.cw, l.ch) * 0.34;
          c.lineCap = "round";
          for (const [w, col] of [[r * 0.5, INK], [r * 0.28, "#ff4d3d"]] as const) {
            c.lineWidth = w;
            c.strokeStyle = col;
            c.beginPath();
            c.moveTo(p.x - r, p.y - r);
            c.lineTo(p.x + r, p.y + r);
            c.moveTo(p.x + r, p.y - r);
            c.lineTo(p.x - r, p.y + r);
            c.stroke();
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      off.forEach((f) => f());
      el.removeEventListener("touchcancel", cancel);
      el.removeEventListener("contextmenu", stop);
      document.removeEventListener("gesturestart", stop);
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={box} className="plt plt-cloth plt-touch !fixed" data-testid="plut-touch" data-n={g.call?.n ?? 0}>
      <Strip g={g} t={t} side={1} name={byId.get(t.ids[1])?.name} h={strip} hint={hint?.text} elapsed={elapsed} />
      <div className="min-h-0 flex-1" />
      <Strip g={g} t={t} side={0} name={byId.get(t.ids[0])?.name} h={strip} hint={hint?.text} elapsed={elapsed} />
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}

/** Обідки там, де стоять живі пальці; загублений палець — червоний обідок із підписом */
function rings(c: CanvasRenderingContext2D, l: Layout, grip: PlGrip, human: [boolean, boolean], skin: [string, string], now: number, t: PlTable) {
  const r = Math.min(l.cw, l.ch) * 0.47;
  for (const s of [0, 1] as const) {
    if (!human[s]) continue;
    grip.sides[s].forEach((f, i) => {
      const p = spot(l, f.cell);
      const gone = f.touch === null && !grip.moving(s, i) && !t.out;
      const k = gone ? 1.12 + Math.sin(now / 60) * 0.08 : 1.04;
      c.beginPath();
      c.arc(p.x, p.y, r * k, 0, Math.PI * 2);
      c.lineWidth = r * 0.3;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = r * 0.17;
      c.strokeStyle = gone ? "#ff3b2d" : skin[s];
      c.stroke();
      if (!gone) return;
      c.save();
      c.translate(p.x, p.y);
      if (s === 1) c.rotate(Math.PI);
      c.font = `800 ${Math.round(r * 0.44)}px "Rubik Variable", sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineWidth = r * 0.2;
      c.lineJoin = "round";
      c.strokeStyle = "#fff";
      c.strokeText(PL_FINGERS[f.finger].title, 0, 0);
      c.fillStyle = INK;
      c.fillText(PL_FINGERS[f.finger].title, 0, 0);
      c.restore();
    });
  }
}

function Strip({ g, t, side, name, h, hint, elapsed }: { g: PlPublic; t: PlTable; side: PlSide; name?: string; h: number; hint?: string; elapsed: () => number }) {
  const ask = t.need[side] ? g.call?.asks[side] : null;
  const lost = t.spots[side].some((x) => x.lost);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!ask) return;
    let raf = 0;
    const f = () => {
      if (bar.current) bar.current.style.width = `${Math.max(0, 1 - elapsed() / (g.timer?.duration || 1)) * 100}%`;
      raf = requestAnimationFrame(f);
    };
    f();
    return () => cancelAnimationFrame(raf);
  }, [g.timer, !!ask]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = ask ? askLine(ask) : null;
  const icon = { height: h * 0.78, width: h * 0.78 };
  return (
    <div className="plt-strip shrink-0" style={{ height: h, transform: side ? "rotate(180deg)" : undefined, borderTop: `3px solid ${INK}`, fontSize: h * 0.3 }} data-hot={!!ask} data-alarm={lost} data-testid={`plut-strip-${side}`}>
      {t.out ? (
        <b className="plt-d text-[1.15em]">{t.out.side === null ? "Нічия!" : t.out.side === side ? "Стіл перекинуто" : g.duet ? "Дует розпався" : "Перемога!"}</b>
      ) : t.broken ? (
        <b className="text-center text-[0.86em] leading-tight">Телефон збився. Поверніть пальці на червоні обідки</b>
      ) : lost ? (
        <b className="plt-d text-[1.3em]">Поверни палець!</b>
      ) : ask && a ? (
        <>
          <span className="shrink-0" style={icon}>
            <Hand finger={ask.finger} was={ask.was} fill="#d8342c" />
          </span>
          <span className="min-w-0 leading-[1.08]">
            <b className="plt-d block text-[1.12em]">{a.finger}</b>
            <span className="block text-[0.92em] whitespace-nowrap">{hint ?? (a.was ? `${a.was} на ${a.color.on}` : `на ${a.color.on}${g.call!.twist ? ` · ${TWIST_SHORT[g.call!.twist]}` : ""}`)}</span>
          </span>
          <Plate color={ask.color} className="shrink-0" style={icon} />
        </>
      ) : (
        <>
          <span className="shrink-0 rounded-lg border-2 border-[var(--pi)] p-0.5" style={{ height: h * 0.66, width: h * 0.42, background: SIDE_BG[side] }}>
            <Cutlery side={side} />
          </span>
          <span className="min-w-0 leading-[1.1]">
            <b className="plt-d block truncate">{name}</b>
            <span className="block text-[0.82em]">{t.spots[side].length ? "Тримай, не відпускай" : `${cap(PL_SIDES[side].toLocaleLowerCase("uk"))}: руку над столом`}</span>
          </span>
          <Lives left={t.lives[side]} className="h-[1.3em]" />
        </>
      )}
      {ask && !t.out && <i ref={bar} style={{ background: PL_COLORS[ask.color].dark }} />}
    </div>
  );
}
