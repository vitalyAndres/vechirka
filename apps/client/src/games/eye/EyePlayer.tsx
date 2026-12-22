import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { EYE_BETS, EYE_TWISTS, GameMsg, eyeClean, eyeLeft, eyeNearest, eyePct, type EyeAction, type EyeLine, type EyePrivate, type EyePublic, type EyeTask } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { FitColumn, MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Board, Dish, INK } from "./Dish";
import { useDark, useVerdict } from "./hooks";

export function EyePlayer({ room, state, players, me, priv }: PlayerGameProps<EyePrivate>) {
  const g = useGamePublic<EyePublic>(state);
  const verdict = useVerdict(g, 450);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <Watch room={room} emoji="🔪" title="Дивись на екран" text="Стіл уже накрито. Наступна порція — твоя" />;
  if (g.phase === "scores")
    return (
      <Watch room={room} emoji="⚖️" title="Рахунок — на екрані" text={`Позаду раундів: ${g.round} з ${g.total}`}>
        <MiniScores players={players} />
      </Watch>
    );
  if (g.phase === "intro")
    return (
      <Center>
        <div className="text-8xl">🔪</div>
        <h2 className="font-display text-3xl leading-tight font-black">Ніж буде тут</h2>
        <p className="max-w-[30ch] text-lg leading-snug font-bold text-cream/75">Ріж пальцем, підправляй за кінці лінії, фіксуй. Лінійку до екрана прикладати соромно.</p>
      </Center>
    );
  if (g.phase === "twist" && g.twist) {
    const t = EYE_TWISTS[g.twist];
    return (
      <Center>
        <div className="text-8xl">{t.emoji}</div>
        <h2 className="font-display text-3xl font-black">{t.title}</h2>
        <p className="max-w-[30ch] text-lg leading-snug font-bold text-cream/80">{t.text}</p>
      </Center>
    );
  }
  if (g.phase === "work" && g.task) return <Work key={g.round} room={room} g={g} task={g.task} priv={priv} />;
  if (g.phase === "reveal" && g.reveal) return <Result g={g} meId={me.id} verdict={verdict} room={room} />;
  return null;
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

function Clock({ g }: { g: EyePublic }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  const hot = active && seconds <= 5;
  useEffect(() => {
    if (hot && seconds > 0) buzz(18);
  }, [hot, seconds]);
  return <span className={`sticker-sm font-display grid h-11 min-w-14 shrink-0 place-items-center px-2 text-xl font-black ${hot ? "bg-buoy text-white" : "bg-cream text-ink"}`}>{seconds}</span>;
}

/** Лінія через усю дошку: ручки стоять на колі радіуса 480 довкола центру */
function stretch([x1, y1, x2, y2]: EyeLine): EyeLine {
  const l = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / l, (y2 - y1) / l];
  const t = (500 - x1) * ux + (500 - y1) * uy;
  const [mx, my] = [x1 + ux * t, y1 + uy * t];
  const half = Math.sqrt(Math.max(200 ** 2, 480 ** 2 - (mx - 500) ** 2 - (my - 500) ** 2));
  return [mx - ux * half, my - uy * half, mx + ux * half, my + uy * half];
}

/** Тремтіння рук: плавне, але без передбачуваного ритму */
const shake = (task: EyeTask, v: number[], ms: number): number[] => {
  const t = ms / 1000;
  const a = Math.sin(t * 3.1) * 0.6 + Math.sin(t * 5.3 + 1) * 0.4;
  const b = Math.sin(t * 2.3 + 2) * 0.6 + Math.sin(t * 4.7) * 0.4;
  if (task.kind === "rope") return [Math.max(0.01, Math.min(0.99, v[0] + a * 0.05))];
  return [v[0] + a * 55, v[1] + b * 55, v[2] - b * 55, v[3] + a * 55];
};

const HINT: Record<EyeTask["kind"], [string, string]> = {
  cut: ["Проведи лінію розрізу", "Тягни за кінці або за саму лінію, щоб підправити"],
  rope: ["Постав ніж на своє місце", "Веди ніж уздовж"],
  split: ["Крути розрізи пальцем", "Усі частини мають вийти однакові"],
  pour: ["Тримай кнопку — ллється", "Назад не виллєш, а через край — нуль"],
  guess: ["Скільки тут, на твоє око?", "Посунь повзунок"],
};

function Work({ room, g, task, priv }: { room: Room; g: EyePublic; task: EyeTask; priv: EyePrivate }) {
  useWakeLock();
  const send = (a: EyeAction) => room.send(GameMsg.Action, a);
  const [v, setV] = useState<number[] | null>(() => priv.v ?? (task.kind === "split" ? Array.from({ length: task.parts! }, (_, i) => 20 + (i * 360) / task.parts!) : null));
  const cur = useRef(v);
  const sent = useRef(new Set<string>());
  const lastSend = useRef(0);
  const locked = priv.locked;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const dark = useDark(g);
  const zoom = g.twist === "tiny" ? 2.7 : 1;
  const shaky = g.twist === "shaky" && !locked;
  const spin = g.twist === "spin" && !locked;

  const put = (next: number[]) => {
    cur.current = next;
    setV(next);
  };
  const push = (force = false) => {
    const now = performance.now();
    if (!cur.current || lockedRef.current || (!force && now - lastSend.current < 250)) return;
    const c = eyeClean(task, cur.current);
    if (!c) return;
    lastSend.current = now;
    sent.current.add(JSON.stringify(c));
    send({ t: "set", v: c });
  };
  // Чуже значення від сервера: або Западліст посунув, або телефон щойно повернувся в гру
  const server = JSON.stringify(priv.v);
  useEffect(() => {
    if (!priv.v || sent.current.has(server)) return;
    if (task.kind === "pour" && cur.current && cur.current[0] > priv.v[0]) return;
    put(priv.v);
  }, [server]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Годинник для крученого столу, тремтіння й наливання ----------
  const [now, setNow] = useState(0);
  const holding = useRef(false);
  const [pouring, setPouring] = useState(false);
  const moving = shaky || spin || pouring;
  useEffect(() => {
    if (!moving) return;
    let id = 0;
    let prev = performance.now();
    const step = (t: number) => {
      const dt = Math.min(80, t - prev) / 1000;
      prev = t;
      if (holding.current && task.kind === "pour" && !lockedRef.current) {
        const n = Math.min(110, (cur.current?.[0] ?? 0) + task.flow! * dt);
        put([n]);
        push();
        if (n >= 110) stop();
      }
      setNow(t);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [moving]); // eslint-disable-line react-hooks/exhaustive-deps
  const stop = () => {
    if (!holding.current) return;
    holding.current = false;
    setPouring(false);
    push(true);
  };
  useEffect(() => {
    // Згорнули браузер із натиснутою кнопкою — кран закривається
    window.addEventListener("blur", stop);
    return () => window.removeEventListener("blur", stop);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const angle = spin ? (now / 1000) * 16 : 0;
  const shown = v && shaky ? shake(task, v, now) : v;

  // ---------- Палець ----------
  const table = useRef<SVGGElement>(null);
  const drag = useRef<((x: number, y: number) => void) | null>(null);
  const at = (e: PointerEvent): [number, number] => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(table.current!.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (locked || drag.current || task.kind === "pour" || task.kind === "guess") return;
    const [x, y] = at(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (task.kind === "rope") {
      const move = (px: number, py: number) => put([eyeNearest(task.path!, px, py)]);
      move(x, y);
      drag.current = (px, py) => put([eyeNearest(task.path!, px, py, cur.current![0])]);
    } else if (task.kind === "split") {
      const [cx, cy] = task.center!;
      const deg = (px: number, py: number) => (Math.atan2(py - cy, px - cx) * 180) / Math.PI;
      const a = deg(x, y);
      const gap = (b: number) => Math.abs(((((b - a) % 360) + 540) % 360) - 180);
      const i = cur.current!.reduce((best, b, k) => (gap(b) < gap(cur.current![best]) ? k : best), 0);
      const off = cur.current![i] - a;
      drag.current = (px, py) => Math.hypot(px - cx, py - cy) > 40 && put(cur.current!.map((b, k) => (k === i ? deg(px, py) + off : b)));
    } else {
      const l = cur.current as EyeLine | null;
      const near = 85 * Math.min(2, zoom);
      if (l) {
        const end = [0, 2].find((i) => Math.hypot(l[i] - x, l[i + 1] - y) < near);
        const len = Math.hypot(l[2] - l[0], l[3] - l[1]);
        const off = Math.abs((l[2] - l[0]) * (y - l[1]) - (l[3] - l[1]) * (x - l[0])) / len;
        if (end !== undefined) {
          const [ox, oy] = [l[end] - x, l[end + 1] - y];
          drag.current = (px, py) => {
            const n = [...cur.current!];
            [n[end], n[end + 1]] = [px + ox, py + oy];
            if (Math.hypot(n[2] - n[0], n[3] - n[1]) > 120) put(n);
          };
        } else if (off < near * 0.55) drag.current = (px, py) => put([l[0] + px - x, l[1] + py - y, l[2] + px - x, l[3] + py - y]);
      }
      drag.current ??= (px, py) => Math.hypot(px - x, py - y) > 60 && put([x, y, px, py]);
    }
    buzz(8);
  };
  const move = (e: PointerEvent) => {
    if (!drag.current || locked) return;
    drag.current(...at(e));
    push();
  };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    if (task.kind === "cut" && cur.current) put(stretch(cur.current as EyeLine));
    push(true);
  };

  const side = task.kind === "cut" && shown ? eyeLeft(task.rings, shown as EyeLine) : 50;
  const miss = side < 0.05 || side > 99.95;
  const value = task.kind === "guess" ? Math.round(v?.[0] ?? 50) : 0;
  const lock = () => {
    const c = eyeClean(task, shown ?? (task.kind === "guess" ? [50] : null));
    if (!c) return;
    holding.current = false;
    setPouring(false);
    drag.current = null;
    put(c);
    sent.current.add(JSON.stringify(c));
    buzz([20, 40, 60]);
    send({ t: "lock", v: c });
  };
  const [h1, h2] = HINT[task.kind];
  const sub = locked ? "Чекаємо решту. Удавай упевненість" : miss ? "Лінія проходить повз" : dark ? "Світла немає. Згадуй, де воно лежало" : shaky && v ? "Руки ходять ходором — лови мить" : v ? h2 : h1;

  return (
    <FitColumn>
      <div className="flex items-center gap-2.5" data-testid="eye-head">
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-display text-xl leading-tight font-black text-balance">{task.title}</div>
          <div className="mt-0.5 text-sm leading-snug font-bold text-cream/75">{sub}</div>
        </div>
        <Clock g={g} />
      </div>
      <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
        <div
          data-alb="eye-board"
          data-testid="eye-board"
          className="sticker relative aspect-square w-[min(100cqw,100cqh)] touch-none overflow-hidden !rounded-xl select-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <Board className="h-full w-full" dark={dark} zoom={zoom}>
            <g ref={table} transform={`rotate(${angle} 500 500)`}>
              <Dish task={task} v={shown} dark={dark} live pouring={pouring} u={Math.max(1.5, zoom)} />
              {task.kind === "cut" && shown && !locked && !shaky && [0, 2].map((i) => <circle key={i} cx={shown[i]} cy={shown[i + 1]} r={27 * Math.min(1.8, zoom)} fill="#fff" stroke={INK} strokeWidth={10 * Math.min(1.8, zoom)} />)}
            </g>
          </Board>
        </div>
      </div>
      {task.kind === "guess" && (
        <div className="flex items-center gap-3">
          <Step label="Менше" sign="−" off={locked} onClick={() => (put([Math.max(0, value - 1)]), push(true))} />
          <div className="min-w-0 flex-1 text-center">
            <div className="font-display text-3xl leading-none font-black tabular-nums">{value}%</div>
            <input type="range" min={0} max={100} value={value} disabled={locked} aria-label="Скільки відсотків" data-testid="eye-range" onChange={(e) => (put([Number(e.target.value)]), push())} onPointerUp={() => push(true)} className="h-7 w-full accent-[var(--color-sun)]" />
          </div>
          <Step label="Більше" sign="+" off={locked} onClick={() => (put([Math.min(100, value + 1)]), push(true))} />
        </div>
      )}
      <Bets bet={priv.bet} locked={locked} onBet={(bet) => (buzz(14), send({ t: "bet", bet }))} />
      <div className="flex gap-2.5">
        {task.kind === "pour" && (
          <button
            data-testid="eye-pour"
            disabled={locked || (v?.[0] ?? 0) >= 110}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              holding.current = true;
              setPouring(true);
              buzz(20);
            }}
            onPointerUp={stop}
            onPointerCancel={stop}
            onContextMenu={(e) => e.preventDefault()}
            className={`sticker-sm font-display min-w-0 flex-[1.6] touch-none px-3 py-4 text-2xl font-black select-none disabled:opacity-50 bg-sun text-ink ${pouring ? "translate-y-0.5 brightness-90" : ""}`}
          >
            {pouring ? "Ллється…" : "Лий"}
          </button>
        )}
        <button data-testid="eye-lock" disabled={locked || miss || pouring || (!v && task.kind !== "guess")} onClick={lock} className="btn-primary min-w-0 flex-1 px-3 py-3 text-xl disabled:opacity-50">
          {locked ? "Готово" : task.kind === "cut" || task.kind === "rope" || task.kind === "split" ? "Ріжу!" : task.kind === "pour" ? "Досить" : "Так і є"}
        </button>
      </div>
    </FitColumn>
  );
}

const Step = ({ label, sign, off, onClick }: { label: string; sign: string; off: boolean; onClick: () => void }) => (
  <button aria-label={label} disabled={off} onClick={onClick} className="sticker-sm font-display h-14 w-14 shrink-0 bg-night-2 text-3xl font-black disabled:opacity-50">
    {sign}
  </button>
);

function Bets({ bet, locked, onBet }: { bet: number; locked: boolean; onBet: (b: number) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Парі на похибку" data-testid="eye-bets">
      {EYE_BETS.map((b, i) => (
        <button key={i} disabled={locked} aria-pressed={bet === i} onClick={() => onBet(i)} className={`sticker-sm font-display px-1 py-1.5 text-[0.95rem] leading-tight font-black whitespace-nowrap ${locked && bet !== i ? "opacity-40" : ""} ${bet === i ? `outline-4 outline-sun ${i ? "bg-buoy text-white" : "bg-cream text-ink"}` : "bg-night-2"}`}>
          {i ? `Парі: ${b.err}%` : "Без парі"}
          <span className="block text-xs font-bold">{i ? `+${b.win} / −${b.lose}` : "спокійно"}</span>
        </button>
      ))}
    </div>
  );
}

const PRAISE = (err: number) => (err <= 0.5 ? "Тобі б в аптеку" : err <= 2 ? "Підозріло точно" : err <= 5 ? "Гості не помітять" : err <= 12 ? "На око — і на совість" : err <= 25 ? "Різалося, мабуть, у темряві" : "Це вже інша страва");

function Result({ g, meId, verdict, room }: { g: EyePublic; meId: string; verdict: boolean; room: Room }) {
  useEffect(() => {
    if (verdict) buzz([30, 40, 80]);
  }, [verdict]);
  if (!verdict) return <Watch room={room} emoji="⚖️" title="Зважуємо" text="Дивись на екран" />;
  const r = g.reveal!.results.find((x) => x.id === meId);
  if (!r) return <Watch room={room} emoji="⚖️" title="Зважено" />;
  const spilled = g.task?.kind === "pour" && (r.got[0] ?? 0) > 100;
  return (
    <Center>
      <div className="text-7xl">{!r.v ? "💤" : r.place === 0 ? "🎯" : spilled ? "🧽" : "⚖️"}</div>
      <h2 className={`font-display leading-tight font-black ${r.got.length > 1 ? "text-3xl" : "text-6xl"}`} data-testid="eye-got">
        {r.v ? (spilled ? "Через край" : r.got.map((x) => eyePct(x)).join(" · ")) : "Порції немає"}
      </h2>
      {r.v && !spilled && (
        <p className="text-xl font-bold text-cream/75">
          {g.task?.kind === "split" ? "Найгірша частина схибила на" : `Треба ${eyePct(g.reveal!.target)}, похибка`} {eyePct(r.err)}
        </p>
      )}
      <p className={`font-display text-4xl font-black ${r.points < 0 ? "text-buoy" : "text-sun"}`}>
        {r.points > 0 ? "+" : ""}
        {r.points.toLocaleString("uk")}
      </p>
      {r.betWon !== null && <p className="text-lg font-bold text-cream/75">{r.betWon ? "Парі виграно" : "Парі програно"}</p>}
      {r.v && <p className="max-w-[28ch] text-lg font-bold text-cream/60">{PRAISE(r.err)}</p>}
    </Center>
  );
}
