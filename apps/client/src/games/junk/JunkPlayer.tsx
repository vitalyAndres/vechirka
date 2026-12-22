import { useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { GameMsg, JK_KINDS, JUNK, jkIcon, jkNodes, jkPrepare, jkSnap, type JkKind, type JkPrivate, type JkPt, type JkPublic, type JkTask } from "@vechirka/shared";

const WATCH: Record<JkTask, string> = {
  bridge: "Візок рушає — дивись на екран!",
  tower: "Сейф падає — дивись на екран!",
  shelter: "Летить каміння — дивись на екран!",
  deliver: "М'яч котиться — дивись на екран!",
};
import { useGamePublic } from "../../lib/useGame";
import { buzz, sfx } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { TimerBar } from "../../components/Timer";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { colorOf, drawBuildZone, drawCargoIdle, drawGround, drawItemStatic, drawSky, drawWater, setView } from "./draw";

const KIND_ORDER: JkKind[] = ["beam", "spring", "crate", "tyre", "fan", "balloon"];
const STEP: Partial<Record<JkKind, number>> = { crate: Math.PI / 12, fan: Math.PI / 4 };

export function JunkPlayer({ room, state, players, me, priv }: PlayerGameProps<JkPrivate>) {
  const g = useGamePublic<JkPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <Watch room={room} emoji="👀" title="Дивись на екран" text="Будують до восьми гравців — наступна гра твоя!" />;

  switch (g.phase) {
    case "intro":
      return (
        <Watch room={room} emoji="🏗️" title="Будуємо з мотлоху" text="Зараз отримаєш набір деталей. Ставиш їх на полігон просто з телефона — разом з усіма.">
          <ColorBadge color={priv.color} />
        </Watch>
      );
    case "level":
      return (
        <Watch
          room={room}
          emoji={g.attempt > 1 ? "🔧" : jkIcon(g.level)}
          title={g.attempt > 1 ? "Друга спроба!" : g.level.title}
          text={g.attempt > 1 ? "Конструкція лишається — у тебе є ще кілька деталей, щоб її полатати." : g.level.hint}
        >
          <ColorBadge color={priv.color} />
        </Watch>
      );
    case "build":
      return <Builder room={room} g={g} priv={priv} />;
    case "sim":
      return (
        <Watch room={room} emoji="👀" title="Перевірка!" text={WATCH[g.level.kind]}>
          <button
            data-testid="jk-tape"
            disabled={!priv.tape}
            onClick={() => {
              buzz([30, 30, 60]);
              sfx.clank();
              room.send(GameMsg.Action, { t: "tape" });
            }}
            className={`sticker w-full px-4 py-6 font-display text-3xl font-black transition active:scale-95 ${priv.tape ? "bg-sun text-ink" : "bg-night-3 opacity-60"}`}
          >
            🩹 {priv.tape ? "Скотч!" : "Скотч скінчився"}
          </button>
          <p className="text-center text-base font-bold text-cream/70">
            {priv.tape ? "Один раз за перевірку: обмотує вузол, що на екрані блимає колом. Він стане вдвічі міцнішим." : "Вузол обмотано. Далі — лише надія."}
          </p>
        </Watch>
      );
    case "result": {
      const o = g.outcome;
      const mine = o?.weak === me.id;
      return (
        <Watch
          room={room}
          emoji={o?.ok ? "🎉" : "💥"}
          title={o?.ok ? "Встояло!" : "Розвалилося!"}
          text={o?.ok ? "Тріумф інженерії — бали всім будівельникам." : mine ? "Перша тріщина — у твоєму вузлі. Буває!" : g.attempt < g.attempts ? "Зараз буде друга спроба." : "Нічого, наступний рівень вийде!"}
        />
      );
    }
    default:
      return <Watch room={room} emoji="🏁" title="Будівництво завершено" text="Дивись підсумки на екрані" />;
  }
}

function ColorBadge({ color }: { color: string }) {
  return (
    <div className="sticker-sm flex items-center gap-2 bg-night-2 px-4 py-2 font-bold">
      Твій колір: <span className="inline-block h-5 w-10 rounded-full border-2 border-ink" style={{ background: color }} />
    </div>
  );
}

interface Draft {
  a: JkPt;
  b?: JkPt;
}

function Builder({ room, g, priv }: { room: Room; g: JkPublic; priv: JkPrivate }) {
  useWakeLock();
  const [sel, setSel] = useState<JkKind | null>(priv.hand[0] ?? null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [angle, setAngle] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const handLen = useRef(priv.hand.length);

  // Вибрана деталь закінчилась — беремо іншу
  useEffect(() => {
    if (!sel || !priv.hand.includes(sel)) setSel(priv.hand[0] ?? null);
  }, [priv.hand, sel]);
  // Деталь поставлено — чернетку прибираємо
  useEffect(() => {
    if (priv.hand.length < handLen.current) {
      setDraft(null);
      sfx.clank();
      buzz(30);
    }
    handLen.current = priv.hand.length;
  }, [priv.hand.length]);
  useEffect(() => {
    if (!priv.error) return;
    setToast(priv.error.text);
    buzz([60, 40, 60]);
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [priv.error?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const prep = draft && sel ? jkPrepare(g.level, g.items, { kind: sel, a: draft.a, b: draft.b, angle }) : null;
  const valid = !!prep && "item" in prep;
  const counts = KIND_ORDER.map((k) => [k, priv.hand.filter((h) => h === k).length] as const).filter(([, n]) => n > 0);
  const two = sel === "beam" || sel === "spring";

  const place = () => {
    if (!draft || !sel || !valid) return;
    room.send(GameMsg.Action, { t: "place", kind: sel, a: draft.a, b: draft.b, angle });
  };

  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="inline-block h-4 w-4 shrink-0 rounded-full border-2 border-ink" style={{ background: priv.color }} />
        <div className="font-display truncate text-lg font-black">
          {jkIcon(g.level)} {g.level.title}
          {g.attempt > 1 && " · 🔧"}
        </div>
      </div>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <div className="relative">
        <BuildCanvas g={g} sel={sel} draft={draft} prep={prep} angle={angle} color={priv.color} onDraft={setDraft} />
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ y: -10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ opacity: 0 }}
              className="sticker-sm absolute inset-x-2 top-2 bg-buoy px-3 py-2 text-center font-bold text-white"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {sel && draft ? (
        <div className="flex gap-2">
          <button className="btn flex-1 bg-night-2 text-cream" onClick={() => setDraft(null)}>
            ✖
          </button>
          {STEP[sel] && (
            <>
              <button className="btn flex-1 bg-night-2 text-cream" onClick={() => setAngle((a) => a + STEP[sel]!)}>
                ↺
              </button>
              <button className="btn flex-1 bg-night-2 text-cream" onClick={() => setAngle((a) => a - STEP[sel]!)}>
                ↻
              </button>
            </>
          )}
          <button data-testid="jk-place" className="btn flex-[2] bg-lime text-ink disabled:opacity-40" disabled={!valid} onClick={place}>
            ✅ Поставити
          </button>
        </div>
      ) : (
        <p className="min-h-12 text-sm font-bold text-cream/80">
          {sel ? `${JK_KINDS[sel].emoji} ${JK_KINDS[sel].hint}` : priv.ready ? "Усе поставлено! Чекаємо на інших." : "Деталі скінчились."}
          {sel && two && " Можна тягнути одразу з болта."}
        </p>
      )}
      {prep && "error" in prep && draft && <p className="text-center text-sm font-bold text-buoy">⚠️ {prep.error}</p>}

      <div className="flex flex-wrap gap-2">
        {counts.map(([k, n]) => (
          <button
            key={k}
            data-testid={`jk-kind-${k}`}
            className={`sticker-sm flex items-center gap-1 px-3 py-2 font-bold ${sel === k ? "bg-sun text-ink" : "bg-night-2"}`}
            onClick={() => {
              setSel(k);
              setDraft(null);
              setAngle(0);
            }}
          >
            <span className="text-2xl">{JK_KINDS[k].emoji}</span>
            <span>{JK_KINDS[k].title}</span>
            <span className="opacity-70">×{n}</span>
          </button>
        ))}
      </div>

      <div className="mt-auto flex gap-2">
        <button className="btn flex-1 bg-night-2 text-cream" data-testid="jk-undo" onClick={() => room.send(GameMsg.Action, { t: "undo" })}>
          ↩ Забрати
        </button>
        <button
          data-testid="jk-ready"
          className={`btn flex-1 ${priv.ready ? "bg-night-3 text-cream" : "bg-sun text-ink"}`}
          onClick={() => room.send(GameMsg.Action, { t: "ready", on: !priv.ready })}
        >
          {priv.ready ? "⏳ Ще будую" : "✅ Готово"}
        </button>
      </div>
    </div>
  );
}

function BuildCanvas({
  g,
  sel,
  draft,
  prep,
  angle,
  color,
  onDraft,
}: {
  g: JkPublic;
  sel: JkKind | null;
  draft: Draft | null;
  prep: ReturnType<typeof jkPrepare> | null;
  angle: number;
  color: string;
  onDraft: (d: Draft | null) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const props = useRef({ g, sel, draft, prep, angle, color });
  props.current = { g, sel, draft, prep, angle, color };
  const dragging = useRef(false);
  const view = g.level.view;
  const ratio = (view[2] - view[0]) / (view[3] - view[1]);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { g, sel, draft, prep, angle, color } = props.current;
      const rect = g.level.view;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) {
        el.width = Math.round(cw * dpr);
        el.height = Math.round(ch * dpr);
      }
      if (!el.width) return;
      const s = cw / (rect[2] - rect[0]);
      const now = performance.now();
      setView(ctx, rect, s, dpr);
      drawSky(ctx, [0, 0, JUNK.w, JUNK.h]);
      drawGround(ctx, g.level, 0, now);
      drawBuildZone(ctx, rect);
      for (const it of g.items) drawItemStatic(ctx, it, colorOf(g.order, it.owner), now);
      drawCargoIdle(ctx, g.level);
      drawWater(ctx, g.level, now);

      // Точки прилипання для балок і пружин
      const two = sel === "beam" || sel === "spring";
      if (two || sel === "balloon") {
        const nodes = two ? jkNodes(g.level, g.items) : g.items.flatMap((it) => (it.kind === "beam" && it.b ? [it.a, it.b] : []));
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = 2 / s;
        for (const [x, y] of nodes) {
          ctx.beginPath();
          ctx.arc(x, y, 0.32 + Math.sin(now / 300) * 0.05, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      if (draft && sel) {
        if (prep && "item" in prep) {
          drawItemStatic(ctx, prep.item, color, now, 0.85);
          // Прилиплі кінці — зелені кільця
          if (prep.item.b)
            [prep.item.a, prep.item.b].forEach((p, i) => {
              if (!prep.snaps[i]) return;
              ctx.strokeStyle = "#95de64";
              ctx.lineWidth = 4 / s;
              ctx.beginPath();
              ctx.arc(p[0], p[1], 0.38, 0, Math.PI * 2);
              ctx.stroke();
            });
        } else {
          ctx.globalAlpha = 0.7;
          if (draft.b) {
            ctx.strokeStyle = "#ff4d4f";
            ctx.lineWidth = 0.25;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(draft.a[0], draft.a[1]);
            ctx.lineTo(draft.b[0], draft.b[1]);
            ctx.stroke();
          } else {
            drawItemStatic(ctx, { kind: sel, a: draft.a, angle }, "#ff4d4f", now, 0.6);
          }
          ctx.globalAlpha = 1;
        }
        // Довжина балки
        if (draft.b && prep && "item" in prep && prep.item.b) {
          const [ax, ay] = prep.item.a;
          const [bx, by] = prep.item.b;
          const len = Math.hypot(bx - ax, by - ay);
          ctx.save();
          ctx.translate((ax + bx) / 2, (ay + by) / 2 + 0.6);
          ctx.scale(1, -1);
          ctx.font = `900 ${0.6}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.fillStyle = len >= JUNK.beamMax - 0.01 ? "#ffc53d" : "#fff";
          ctx.fillText(`${len.toFixed(1)} м${len >= JUNK.beamMax - 0.01 ? " (макс.)" : ""}`, 0, 0);
          ctx.restore();
        }
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const toWorld = (e: PointerEvent<HTMLCanvasElement>): JkPt => {
    const r = e.currentTarget.getBoundingClientRect();
    const s = r.width / (view[2] - view[0]);
    return [view[0] + (e.clientX - r.left) / s, view[3] - (e.clientY - r.top) / s];
  };

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!sel) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
    const p = toWorld(e);
    if (sel === "beam" || sel === "spring") {
      // Початок одразу прилипає — так видно, звідки тягнемо
      const a = jkSnap(jkNodes(g.level, g.items), p).p;
      onDraft({ a, b: a });
    } else onDraft({ a: p });
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragging.current || !draft) return;
    const p = toWorld(e);
    if (sel === "beam" || sel === "spring") onDraft({ a: draft.a, b: p });
    else onDraft({ a: p });
  };
  const up = () => {
    dragging.current = false;
    if (draft?.b && Math.hypot(draft.b[0] - draft.a[0], draft.b[1] - draft.a[1]) < 0.3) onDraft(null);
  };

  return (
    <canvas
      ref={canvas}
      data-testid="jk-canvas"
      className="sticker-sm block w-full touch-none !rounded-xl"
      style={{ aspectRatio: `${ratio}` }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    />
  );
}
