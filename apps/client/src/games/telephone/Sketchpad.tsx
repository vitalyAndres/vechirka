import { useEffect, useRef, useState, type ReactNode } from "react";
import { type AlbAct, TEL_COLORS, TEL_ERASER, TEL_H, TEL_MAX_POINTS, TEL_MAX_STROKES, TEL_W, TEL_WIDTHS, type TelDrawing, type TelStroke } from "@vechirka/shared";
import { buzz } from "../../lib/sfx";
import { paint, strokePath, useCanvas } from "./Drawing";

/** Полотно для малювання пальцем: кольори, товщина, гумка, «назад» і «очистити» */
export function Sketchpad({ onChange, challenge = null, color: forced = 0, initial, over, padWidth }: { onChange: (d: TelDrawing) => void; challenge?: string | null; color?: number; /** З чого почати: чернетка після перезавантаження */ initial?: TelDrawing; /** Поверх аркуша, дотиків не ловить */ over?: ReactNode; /** Ширина полотна, px, коли під ним мало місця; кольори й пензлі лишаються на всю ширину */ padWidth?: number }) {
  const blind = challenge === "blind";
  const mono = challenge === "mono";
  const fat = challenge === "fat";
  const strokes = useRef<TelDrawing>(initial ?? []);
  const cur = useRef<TelStroke | null>(null);
  const view = useRef({ ctx: null as CanvasRenderingContext2D | null, w: 0 });
  const [color, setColor] = useState(mono ? forced : 0);
  const [width, setWidth] = useState(fat ? TEL_WIDTHS.length - 1 : 1);
  const [count, setCount] = useState(initial?.length ?? 0);
  const ref = useCanvas((ctx, w) => {
    view.current = { ctx, w };
    paint(ctx, blind ? [] : strokes.current, w);
  });

  const points = () => strokes.current.reduce((s, x) => s + x.p.length / 2, 0);
  const redraw = () => view.current.ctx && paint(view.current.ctx, blind ? [] : strokes.current, view.current.w);
  const changed = () => {
    setCount(strokes.current.length);
    onChange(strokes.current.map((s) => ({ ...s, p: [...s.p] })));
  };

  // Западліст топчеться по малюнку: два сліди трипалих лап
  const onChangeRef = useRef(changed);
  onChangeRef.current = changed;
  useEffect(() => {
    const onAlb = (e: Event) => {
      const act = (e as CustomEvent<AlbAct>).detail;
      // На виклику лапи не заважають: інакше «одну лінію» не втримати
      if (act.fx !== "scribble" || challenge) return;
      const [fx, fy] = act.at ?? [0.5, 0.5];
      for (let k = 0; k < 2; k++) {
        const cx = Math.round(fx * TEL_W + (k ? 70 : -40));
        const cy = Math.round(fy * TEL_H + (k ? -50 : 40));
        const turn = k ? 0.3 : -0.2;
        // Три пальці вперед і один короткий назад
        for (const [a, l] of [[-0.6, 62], [0, 78], [0.6, 62], [Math.PI, 26]] as const) {
          if (strokes.current.length >= TEL_MAX_STROKES) break;
          const ang = -Math.PI / 2 + a + turn;
          strokes.current.push({ c: 0, w: 1, p: [cx, cy, Math.round(cx + Math.cos(ang) * l), Math.round(cy + Math.sin(ang) * l)] });
        }
      }
      redraw();
      onChangeRef.current();
    };
    window.addEventListener("vk-alb", onAlb);
    return () => window.removeEventListener("vk-alb", onAlb);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * TEL_W);
    return [challenge === "mirror" ? TEL_W - x : x, Math.round(((e.clientY - r.top) / r.height) * TEL_H)] as const;
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (challenge === "one" && strokes.current.length) return buzz(80);
    if (strokes.current.length >= TEL_MAX_STROKES || points() >= TEL_MAX_POINTS) return buzz(80);
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = toPoint(e);
    cur.current = { c: color, w: width, p: [x, y] };
    strokes.current.push(cur.current);
    const { ctx, w } = view.current;
    if (ctx && !blind) strokePath(ctx, cur.current, w / TEL_W);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = cur.current;
    if (!s) return;
    const [x, y] = toPoint(e);
    const n = s.p.length;
    if (Math.hypot(x - s.p[n - 2], y - s.p[n - 1]) < 4) return;
    s.p.push(x, y);
    const { ctx, w } = view.current;
    if (!ctx || blind) return;
    // Домальовуємо лише останній відрізок
    strokePath(ctx, { ...s, p: s.p.slice(-4) }, w / TEL_W);
  };
  const up = () => {
    if (!cur.current) return;
    cur.current = null;
    changed();
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative mx-auto w-full max-w-full" style={{ width: padWidth }}>
      {blind && <div className="pointer-events-none absolute inset-0 grid place-items-center text-center text-2xl font-black text-black/25">🙈 Малюй — ми все бачимо</div>}
      <canvas
        ref={ref}
        data-testid="sketchpad"
        data-alb="draw"
        className="block aspect-[4/3] w-full touch-none rounded-xl border-[3px] border-ink bg-white shadow-[3px_4px_0_var(--color-ink)]"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={up}
      />
      {over && <div className="pointer-events-none absolute inset-[3px] overflow-hidden rounded-[0.55rem]">{over}</div>}
      </div>
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex flex-1 justify-between">
        {TEL_COLORS.map((c, i) => mono && i !== forced ? null : (
          <button
            key={c}
            aria-label={i === TEL_ERASER ? "Гумка" : `Колір ${i + 1}`}
            onClick={() => setColor(i)}
            className={`flex h-[7.5vw] max-h-9 w-[7.5vw] max-w-9 items-center justify-center rounded-full border-[3px] text-sm transition ${color === i ? "scale-125 border-sun" : "border-ink"}`}
            style={{ background: i === TEL_ERASER ? "#fff8ec" : c }}
          >
            {i === TEL_ERASER ? "🧽" : ""}
          </button>
        ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {[0, 1, 2, 3].filter((w) => !fat || w === TEL_WIDTHS.length - 1).map((w) => (
            <button
              key={w}
              aria-label={`Товщина ${w + 1}`}
              onClick={() => setWidth(w)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border-[3px] bg-cream ${width === w ? "border-sun" : "border-ink"}`}
            >
              <span className="rounded-full" style={{ width: 4 + w * 6, height: 4 + w * 6, background: TEL_COLORS[color === TEL_ERASER ? 0 : color] }} />
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <button
            className="btn-sm bg-night-3 whitespace-nowrap text-cream"
            disabled={!count}
            onClick={() => {
              strokes.current.pop();
              redraw();
              changed();
            }}
          >
            ↶ Назад
          </button>
          <button
            className="btn-sm bg-night-3 whitespace-nowrap text-cream"
            disabled={!count}
            onClick={() => {
              strokes.current = [];
              redraw();
              changed();
            }}
          >
            🗑
          </button>
        </div>
      </div>
    </div>
  );
}
