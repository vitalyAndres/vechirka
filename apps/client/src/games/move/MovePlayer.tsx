import { useCallback, useEffect, useRef, useState } from "react";
import { GameMsg, MV_GAIN, MV_TURN, MV_TWISTS, MV_X, mvAngle, mvItem, mvRoll, type MvAction, type MvPublic, type MvThing, type MvTurn } from "@vechirka/shared";
import { buzz } from "../../lib/sfx";
import { carryUrl } from "../../lib/carry";
import { useGamePublic } from "../../lib/useGame";
import { useWakeLock } from "../../lib/useWakeLock";
import type { PlayerView } from "../../lib/types";
import { MiniScores, Watch } from "../common";
import { FinalPlayer } from "../Final";
import { useTilt } from "../hockey/useTilt";
import { useSecurePort } from "../reverse/MicChoice";
import type { PlayerGameProps } from "../types";
import { money } from "./MoveHost";
import { drawIcon } from "./paint";
import { ThingPic } from "./Scene";
import "./move.css";

type Send = (a: MvAction) => void;
type Tilt = ReturnType<typeof useTilt>;
/** Чи дозвіл на датчик уже є: iPhone без натискання відмовляє, решта браузерів зазвичай погоджується одразу */
async function allowed() {
  if (!window.isSecureContext || !("DeviceOrientationEvent" in window)) return false;
  const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
  return !ask || (await ask.call(DeviceOrientationEvent).catch(() => "")) === "granted";
}
const roll = (t: Tilt) => (t.status === "on" && t.raw.current ? mvRoll(t.raw.current.beta, t.raw.current.gamma) : null);

export function MovePlayer({ room, state, players, me }: PlayerGameProps) {
  const g = useGamePublic<MvPublic>(state);
  const tilt = useTilt();
  const { enable } = tilt;
  // Де дозволу питати не треба, нахил вмикається сам
  useEffect(() => {
    let gone = false;
    void allowed().then((ok) => {
      if (ok && !gone) void enable();
    });
    return () => void (gone = true);
  }, [enable]);
  if (!g) return null;
  const send: Send = (a) => room.send(GameMsg.Action, a);
  const mine = g.things.find((t) => t.state === "fly" && t.by.includes(me.id));
  switch (g.phase) {
    case "intro":
      return (
        <Watch room={room} emoji={<ThingPic kind="sofa" className="mx-auto h-28 w-28" />} title="Твоя річ — у твоїх руках" text="Крути телефоном, як кермом, а пальцем веди річ убік">
          <TiltAsk tilt={tilt} code={state.code} me={me} />
        </Watch>
      );
    case "brief":
      return (
        <div className="mv mv-ph" data-testid="move-brief">
          <Twist g={g} />
          <Next g={g} me={me} send={send} short={!!g.twist} />
          <TiltAsk tilt={tilt} code={state.code} me={me} />
        </div>
      );
    case "load":
      if (mine) return <Steer key={mine.id} g={g} t={mine} me={me} tilt={tilt} players={players} paused={!!state.paused} send={send} />;
      return (
        <div className="mv mv-ph">
          <Mine g={g} me={me} />
          <Next g={g} me={me} send={send} />
        </div>
      );
    case "drive":
      return <Lean tilt={tilt} send={send} />;
    case "bill": {
      const n = g.gained[me.id] ?? 0;
      const fines = g.bills.filter((b) => b.who.includes(me.id));
      return (
        <Watch
          room={room}
          emoji={<ThingPic kind={fines.length ? fines[fines.length - 1].kind : (g.delivered[me.id]?.[0] ?? "carpet")} className="mx-auto h-28 w-28" />}
          title={money(n)}
          text={`Доїхало твоїх речей: ${g.delivered[me.id]?.length ?? 0}. ${fines.some((b) => b.why === "collapse") ? "Завал на твоєму рахунку, сервант теж" : fines.length ? `Рядків у рахунку: ${fines.length}` : "Рахунок чистий"}`}
        >
          <MiniScores players={players} />
        </Watch>
      );
    }
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  }
}

/** Нахил: дозвіл на iPhone або перехід на захищену сторінку. Без нього гра теж іде — кнопками */
function TiltAsk({ tilt, code, me }: { tilt: Tilt; code: string; me: PlayerView }) {
  const port = useSecurePort();
  const [open, setOpen] = useState(false);
  if (tilt.status === "on") return <p className="mv mv-pill self-center px-4 py-1 !bg-[#c9f0a8]" data-testid="tilt-on">Нахил працює</p>;
  if (window.isSecureContext) {
    if (tilt.status === "denied" || tilt.status === "nosensor") return <p className="mv mv-pill self-center px-4 py-1">Нахилу немає, крутитимеш кнопками</p>;
    return (
      <button className="mv mv-d mv-btn w-full" onClick={() => void tilt.enable()} data-testid="tilt-ask">
        Увімкнути нахил
      </button>
    );
  }
  if (!port) return <p className="mv mv-pill self-center px-4 py-1">Крутитимеш кнопками</p>;
  if (!open)
    return (
      <button className="mv mv-d mv-btn w-full" onClick={() => setOpen(true)} data-testid="tilt-ask">
        Хочу крутити нахилом
      </button>
    );
  return (
    <div className="mv mv-box !fixed inset-x-3 bottom-3 z-50 flex flex-col gap-3 p-4 text-left text-[15px] leading-snug" data-testid="tilt-help">
      Датчик працює лише на захищеній сторінці. Браузер попередить про сертифікат: це ваш власний комп'ютер. Натисни «Додатково» й «Перейти на сайт» (на iPhone «Показати подробиці» й «відвідати»). Гра не перерветься.
      <a className="mv-d mv-btn text-center" href={carryUrl(port, code, me.name)} data-testid="tilt-secure">
        Перейти
      </a>
      <button className="py-1 underline underline-offset-4" onClick={() => setOpen(false)}>
        Лишуся з кнопками
      </button>
    </div>
  );
}

function Twist({ g }: { g: MvPublic }) {
  const t = g.twist && MV_TWISTS[g.twist];
  return (
    <div className="mv-carton px-3 py-2">
      <b className="mv-d block text-xl leading-tight">
        Ходка {g.round} з {g.rounds}
        {g.mult > 1 && ", усе ×2"}
      </b>
      <span className="text-[15px] leading-snug">{t ? `${t.title}. ${t.text}` : "Без сюрпризів. Поки що"}</span>
    </div>
  );
}

/** Що з моїми речами, поки чекаю */
function Mine({ g, me }: { g: MvPublic; me: PlayerView }) {
  const list = g.things.filter((t) => t.by.includes(me.id));
  const fines = g.bills.filter((b) => b.who.includes(me.id)).reduce((s, b) => s + Math.round(b.sum / b.who.length), 0);
  return (
    <div className="mv-box flex min-h-[4.5rem] items-center gap-1 px-3 py-2">
      {list.map((t) => (
        <span key={t.id} className="relative">
          <ThingPic kind={t.kind} px={96} className={`h-11 w-11 ${t.state === "lost" ? "opacity-30 grayscale" : ""}`} />
          {t.state === "lost" && <b className="mv-d absolute inset-0 grid place-items-center text-2xl text-[var(--mr)]">×</b>}
        </span>
      ))}
      {!list.length && <span className="text-[15px]">Твого в кузові поки нічого</span>}
      {fines > 0 && <b className="mv-d ml-auto text-xl text-[var(--mr)]">−{fines}</b>}
    </div>
  );
}

function Next({ g, me, send, short }: { g: MvPublic; me: PlayerView; send: Send; short?: boolean }) {
  const i = g.turns.findIndex((t) => t.by.includes(me.id));
  const t: MvTurn | undefined = g.turns[i];
  if (!t)
    return (
      <div className="mv-box flex flex-1 flex-col items-center justify-center gap-1 p-4 text-center">
        <ThingPic kind="goose" className="h-28 w-28" />
        <b className="mv-d text-2xl leading-tight">Твоє вже скинуто</b>
        <p className="leading-snug">Стеж за купою. Зараз поїдемо, і хилити доведеться всім</p>
      </div>
    );
  const lead = t.by[0] === me.id;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2" data-testid="move-next-mine">
      <b className="mv-d text-center text-xl leading-tight text-[var(--mi)]">{t.offers.length > 1 && lead ? "Котру скидати?" : "Дісталося тобі"}</b>
      <div className="flex min-h-0 flex-1 gap-2">
        {t.offers.map((k, n) => {
          const it = mvItem(k);
          return (
            <button
              key={k}
              className="mv-pick"
              data-on={t.pick === n}
              data-testid={`move-pick-${n}`}
              disabled={!lead || t.offers.length < 2}
              onClick={() => {
                buzz(12);
                send({ t: "pick", n: t.n, i: n });
              }}
            >
              <ThingPic kind={k} px={200} className="min-h-0 w-full max-w-32 flex-1 object-contain" />
              <b className="mv-d text-[17px] leading-tight">{it.name}</b>
              <span className="mv-d text-lg text-[#1d7a34]">+{it.price * g.mult}</span>
              {!short && <span className="text-[13px] leading-tight">{it.tip}</span>}
            </button>
          );
        })}
      </div>
      <p className="mv-pill justify-center px-3 py-1 text-[15px]">{g.phase === "brief" ? (i === 0 ? "Летить першою!" : `Перед тобою речей: ${i}`) : i === 0 ? "Готуйся, твоя наступна" : `Перед тобою речей: ${i}`}</p>
    </div>
  );
}

// ---------- Річ у повітрі ----------

function Steer({ g, t, me, tilt, players, paused, send }: { g: MvPublic; t: MvThing; me: PlayerView; tilt: Tilt; players: PlayerView[]; paused: boolean; send: Send }) {
  useWakeLock();
  const role = t.by.indexOf(me.id);
  const mover = role === 0;
  const turner = role === t.by.length - 1;
  const other = players.find((p) => p.id === t.by[1 - role]);
  const it = mvItem(t.kind);
  const cv = useRef<HTMLCanvasElement>(null);
  const mark = useRef<HTMLElement>(null);
  const s = useRef({ x: t.x0, a: t.a0, spin: 0, drag: null as null | { id: number; x: number; from: number }, flat: false });
  const [flat, setFlat] = useState(false);
  const tilts = tilt.status === "on" && turner;

  useEffect(() => buzz([40, 40, 40]), []);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let sent = "";
    let sentAt = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const q = s.current;
      let lean = 0;
      if (tilts) {
        const r = roll(tilt);
        if ((r === null) !== q.flat) setFlat((q.flat = r === null));
        if (r !== null) {
          q.a = mvAngle(r, t.a0);
          lean = r;
        }
      } else if (q.spin) q.a = Math.max(t.a0 - MV_TURN, Math.min(t.a0 + MV_TURN, q.a + q.spin * dt * 2.6));
      const el = cv.current;
      if (el?.clientWidth) {
        const dpr = Math.min(2, devicePixelRatio || 1);
        const [w, h] = [Math.round(el.clientWidth * dpr), Math.round(el.clientHeight * dpr)];
        if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
        const c = el.getContext("2d")!;
        c.clearRect(0, 0, w, h);
        // Телефон уже повернуто рукою, тож на екрані докручуємо лише різницю: перед очима річ така, як на ТВ
        drawIcon(c, t.kind, w / 2, h / 2, Math.min(w, h) * 0.86, q.a + lean, now / 1000);
      }
      if (mark.current) mark.current.style.left = `${((q.x - MV_X[0]) / (MV_X[1] - MV_X[0])) * 100}%`;
      if (now - sentAt < 40 || paused) return;
      const msg: MvAction = { t: "c", id: t.id, ...(mover ? { x: Math.round(q.x * 100) / 100 } : {}), ...(turner ? { a: Math.round(q.a * 1000) / 1000 } : {}) };
      const key = JSON.stringify(msg);
      if (key === sent) return;
      sent = key;
      sentAt = now;
      send(msg);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [tilts, paused, t.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = (e: React.PointerEvent) => {
    const q = s.current;
    if (!q.drag || q.drag.id !== e.pointerId) return;
    // Уся ширина телефона — трохи більше, ніж увесь кузов
    const k = ((MV_X[1] - MV_X[0]) * 1.15) / Math.max(200, e.currentTarget.clientWidth);
    q.x = Math.max(MV_X[0], Math.min(MV_X[1], q.drag.from + (e.clientX - q.drag.x) * k));
  };
  const hold = useCallback(
    (dir: number) => ({
      onPointerDown: (e: React.PointerEvent) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        s.current.spin = dir;
        buzz(8);
      },
      onPointerUp: () => (s.current.spin = 0),
      onPointerCancel: () => (s.current.spin = 0),
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    }),
    [],
  );
  return (
    <div className="mv mv-ph select-none" data-testid="move-steer" data-id={t.id} data-role={mover && turner ? "both" : mover ? "move" : "turn"}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <b className="mv-d block truncate text-xl leading-tight">{it.name}</b>
          <span className="block text-[14px] leading-tight">{other ? (mover ? `Ти ведеш, ${other.name} крутить` : `Ти крутиш, ${other.name} веде`) : it.tip}</span>
        </div>
        <b className="mv-d shrink-0 text-xl text-[#1d5a2a]">+{it.price * g.mult}</b>
      </div>
      <div className="relative mx-3 h-5 shrink-0">
        {/* Де річ над кузовом */}
        <div className="absolute inset-x-[-0.4rem] top-1/2 h-2.5 -translate-y-1/2 rounded-full border-2 border-[var(--mi)] bg-[var(--mb)]" />
        <i ref={mark} className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[var(--mi)] bg-[var(--my)]" />
      </div>
      <div
        className="mv-pad"
        data-testid="move-pad"
        onPointerDown={(e) => {
          if (!mover) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          s.current.drag = { id: e.pointerId, x: e.clientX, from: s.current.x };
        }}
        onPointerMove={move}
        onPointerUp={() => (s.current.drag = null)}
        onPointerCancel={() => (s.current.drag = null)}
      >
        <canvas ref={cv} className="absolute inset-0 h-full w-full" />
        <span className="mv-pill absolute bottom-0 left-1/2 -translate-x-1/2 px-3 py-0.5 text-center text-[14px] whitespace-nowrap">
          {flat ? "Підніми телефон: плазом він не бачить нахилу" : mover && turner ? (tilts ? "Крути телефоном, веди пальцем" : "Веди пальцем ліворуч і праворуч") : mover ? "Веди пальцем ліворуч і праворуч" : tilts ? "Крути телефоном, як кермом" : "Крути кнопками"}
        </span>
      </div>
      <div className="flex shrink-0 gap-2">
        {turner && !tilts && (
          <button className="mv-btn flex-1" data-kind="soft" data-testid="move-left" aria-label="Крутити проти годинникової" {...hold(1)}>
            <Turn dir={-1} />
          </button>
        )}
        {mover && (
          <button
            className="mv-d mv-btn flex-[2]"
            data-testid="move-cut"
            onClick={() => {
              buzz(30);
              send({ t: "cut", id: t.id });
            }}
          >
            Кидай!
          </button>
        )}
        {turner && !tilts && (
          <button className="mv-btn flex-1" data-kind="soft" data-testid="move-right" aria-label="Крутити за годинниковою" {...hold(-1)}>
            <Turn dir={1} />
          </button>
        )}
      </div>
    </div>
  );
}
const Turn = ({ dir }: { dir: number }) => (
  <svg viewBox="0 0 48 40" className="mx-auto h-9" style={{ transform: `scaleX(${dir})` }} fill="none" stroke="#1d1a26" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M10 30A16 16 0 1 1 38 26M46 18L38 27 28 20" />
  </svg>
);

// ---------- Дорога ----------

function Lean({ tilt, send }: { tilt: Tilt; send: Send }) {
  useWakeLock();
  const push = useRef(0);
  const dial = useRef<HTMLDivElement>(null);
  const on = tilt.status === "on";
  useEffect(() => {
    let sent = 9;
    const id = setInterval(() => {
      const r = on ? roll(tilt) : null;
      const v = Math.round(Math.max(-1, Math.min(1, push.current || (r === null ? 0 : r * MV_GAIN * 0.9))) * 20) / 20;
      if (dial.current) dial.current.style.transform = `rotate(${v * 24}deg)`;
      if (v !== sent) send({ t: "lean", v: (sent = v) });
    }, 50);
    return () => clearInterval(id);
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  const hold = (dir: number) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      push.current = dir;
      buzz(8);
    },
    onPointerUp: () => (push.current = 0),
    onPointerCancel: () => (push.current = 0),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  return (
    <div className="mv mv-ph select-none" data-testid="move-lean">
      <div className="mv-carton px-3 py-2 text-center">
        <b className="mv-d block text-2xl leading-tight">Хили машину!</b>
        <span className="text-[15px] leading-snug">ТВ скаже, куди. Усі разом, бо поодинці кузов не слухається</span>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div ref={dial} className="transition-transform duration-75">
          <svg viewBox="0 0 220 110" className="w-64 max-w-full" stroke="#1d1a26" strokeWidth={6} strokeLinejoin="round" aria-hidden>
            <path d="M14 34h8v34h124V20h8v66H14z" fill="#3b83cf" />
            <path d="M160 24h24l14 26 14 8v28h-52z" fill="#3b83cf" />
            <path d="M170 32h11l9 18h-20z" fill="#cfeaf2" strokeWidth={4} />
            <path d="M34 66V44h40v22zM78 66V30h26v36zM108 66V50h30v16z" fill="#dba566" strokeWidth={5} />
            <circle cx="46" cy="88" r="15" fill="#2a2833" />
            <circle cx="82" cy="88" r="15" fill="#2a2833" />
            <circle cx="180" cy="88" r="15" fill="#2a2833" />
          </svg>
        </div>
      </div>
      {on && <p className="mv-pill self-center px-3 py-1 text-[15px]">Хили телефон, як кермо, або тисни</p>}
      <div className="flex shrink-0 gap-3">
        {([-1, 1] as const).map((d) => (
          <button key={d} className="mv-btn flex-1 !py-5" data-kind="soft" data-testid={d < 0 ? "lean-left" : "lean-right"} aria-label={d < 0 ? "Хилити ліворуч" : "Хилити праворуч"} {...hold(d)}>
            <svg viewBox="0 0 90 40" className="mx-auto h-11" style={{ transform: `scaleX(${d})` }} aria-hidden>
              <path d="M4 14h48V4l34 16-34 16V26H4z" fill="#d8342c" stroke="#1d1a26" strokeWidth={4} strokeLinejoin="round" />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}
