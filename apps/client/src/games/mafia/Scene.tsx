import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MAFIA_ROLES, MAFIA_WHY, type MafiaPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { once } from "../../lib/once";
import { sfx } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { createTown, HOUSE_LOOKS, layoutHouses, PORTRAIT_Y, STREET_H, TOWN_W, type Sky, type Town, type TownHouse, type TownView } from "./town";

export type ById = Map<string, PlayerView>;

/** Одиниці світу сцени → CSS */
export const v = (n: number) => `calc(var(--v) * ${n})`;
/** Точка над землею в шарі підписів */
const at = (x: number, y: number): CSSProperties => ({ left: v(x), bottom: v(STREET_H + y) });

export const useCalm = () => useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);

const SKY: Partial<Record<MafiaPublic["phase"], Sky>> = { intro: "night", roles: "dusk", dusk: "dusk", night: "night", dawn: "dawn", vote: "dusk", count: "dusk", plea: "dusk", revote: "dusk", exile: "dusk", truth: "night" };

export function skyOf(g: MafiaPublic): Sky {
  return SKY[g.phase] ?? "day";
}

export function useHouses(g: MafiaPublic): TownHouse[] {
  const key = g.order.join() + Object.entries(g.gone).map(([id, x]) => id + x.how).join();
  // Втрата стає видна не одразу: спершу світанок і камера біля дому
  const [late, setLate] = useState(true);
  const fresh = g.phase === "dawn" || g.phase === "exile";
  useEffect(() => {
    if (!fresh) return setLate(true);
    setLate(false);
    const t = setTimeout(() => setLate(true), g.phase === "dawn" ? 3200 : 5200);
    return () => clearTimeout(t);
  }, [fresh, g.phase, g.day]);
  return useMemo(() => {
    const spots = layoutHouses(g.order.length);
    const now = g.phase === "dawn" ? g.morning?.victim : g.phase === "exile" ? g.accused[0] : null;
    return g.order.map((id, i) => {
      const gone = g.gone[id];
      const hold = id === now && !late;
      return { id, kind: i % HOUSE_LOOKS.length, x: spots[i].x, state: !gone || hold ? "home" : gone.how === "killed" ? "dead" : "exiled" };
    });
  }, [key, late, g.phase]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Полотно вулиці та шар, що рухається разом із камерою */
export function Scene({ g, houses, byId, clock, children }: { g: MafiaPublic; houses: TownHouse[]; byId: ById; clock: number; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const town = useRef<Town | null>(null);
  const calm = useCalm();
  const victim = g.phase === "dawn" ? g.morning?.victim ?? null : null;
  const exiled = g.phase === "exile" ? g.accused[0] : null;
  const night = g.phase === "night";
  const view: TownView = {
    sky: skyOf(g),
    houses,
    focus: victim ? { id: victim, zoom: 1.75 } : exiled ? { id: exiled, zoom: 1.45 } : null,
    rain: g.event === "rain" || (g.day % 3 === 2 && (night || g.phase === "dusk")),
    lit: night ? "none" : g.phase === "dusk" ? "none" : g.phase === "plea" || g.phase === "revote" ? g.accused : "all",
    alarm: victim,
    clock,
    bigMoon: night || g.phase === "intro",
    far: night && g.mode !== "classic" ? 0.25 + 0.7 * (g.asleep / Math.max(1, g.alive.length)) : 0,
    calm,
  };
  useLayoutEffect(() => {
    const el = canvas.current!;
    const t = createTown(el, view, (m) => {
      if (layer.current) layer.current.style.transform = m;
    });
    town.current = t;
    const fit = () => t.resize(el.clientWidth, el.clientHeight, parseFloat(getComputedStyle(box.current!).paddingTop));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => {
      ro.disconnect();
      t.dispose();
      town.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => town.current?.set(view));

  // Нічне життя: перехожий, чорне авто; на вигнання — потяг
  useEffect(() => {
    const T = town.current;
    if (!T || calm) return;
    const ts: ReturnType<typeof setTimeout>[] = [];
    if (g.phase === "night") {
      ts.push(setTimeout(() => T.play("walker"), 1500));
      ts.push(
        setTimeout(() => {
          T.play("car");
          sfx.motor();
        }, 15_500),
      );
    }
    if (g.phase === "exile") {
      ts.push(
        setTimeout(() => {
          T.play("train");
          sfx.train();
        }, 3600),
      );
    }
    if (g.phase === "dawn" && g.morning?.victim) ts.push(setTimeout(() => T.play("flash"), 2900));
    return () => ts.forEach(clearTimeout);
  }, [g.phase, g.day, g.turn]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div ref={box} className="tv-stage-box">
        <canvas ref={canvas} className="mf-canvas" aria-hidden />
      </div>
      <div ref={layer} className="mf-layer">
        {g.phase !== "truth" && houses.map((h) => (
          <Resident key={h.id} g={g} h={h} p={byId.get(h.id)} room={Math.min(290, 1720 / houses.length)} />
        ))}
        {children}
      </div>
    </>
  );
}

/** Мешканець у круглому вікні й табличка під будинком */
function Resident({ g, h, p, room }: { g: MafiaPublic; h: TownHouse; p?: PlayerView; room: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(50);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const asleep = g.phase === "night" || g.phase === "dusk";
  const gone = g.gone[h.id];
  const claim = g.claims[h.id];
  const role = gone && h.state !== "home" ? gone.role : null;
  const checks = ["roles", "vote", "revote", "talk"].includes(g.phase) && g.done.includes(h.id);
  return (
    <>
      <div ref={box} className="absolute -translate-x-1/2 translate-y-1/2" style={{ ...at(h.x, PORTRAIT_Y), width: v(76), height: v(76), transition: "opacity 1.2s", opacity: h.state === "home" ? (asleep ? 0.34 : 1) : 0 }}>
        {p && <Avatar avatar={p.avatar} size={size} offline={!p.connected} />}
      </div>
      <div className="mf-plate" style={{ left: v(h.x), top: `calc(100% - ${v(STREET_H - 12)})`, opacity: h.state === "home" ? 1 : 0.72 }}>
        <span className="mf-name" style={{ maxWidth: v(room - 8), fontSize: v(room < 230 ? 25 : 28), textDecoration: h.state === "home" ? undefined : "line-through" }}>
          {p?.name ?? "?"}
        </span>
        {role ? (
          <span className="font-bold" style={{ fontSize: v(23), color: MAFIA_ROLES[role].team === "mafia" ? "#ff9c82" : "#e9dcc0", textShadow: "0 1px 4px #000", marginTop: v(4) }}>
            {MAFIA_ROLES[role].title}
          </span>
        ) : claim && !["night", "dusk", "truth"].includes(g.phase) ? (
          <span className="font-bold" style={{ fontSize: v(21), marginTop: v(4), background: "#ece0c4", color: "#1c1512", borderRadius: 3, padding: "0.05em 0.45em 0.12em" }} data-testid="mafia-claim">
            «Я — {MAFIA_ROLES[claim].title}»
          </span>
        ) : checks ? (
          <span className="font-bold" style={{ fontSize: v(22), color: "#a9e6b9", marginTop: v(4), textShadow: "0 1px 4px #000" }}>
            {{ roles: "роль є", vote: "голос є", revote: "голос є", talk: "до голосування!" }[g.phase as "roles"]}
          </span>
        ) : null}
      </div>
    </>
  );
}

/** Червоні нитки підозр: від вікна до вікна, з реплікою над тим, хто підозрює */
export function Strings({ g, houses }: { g: MafiaPublic; houses: TownHouse[] }) {
  const pos = new Map(houses.map((h) => [h.id, h.x]));
  const top = 560;
  return (
    <>
      <svg viewBox={`0 0 ${TOWN_W} ${top}`} className="absolute left-0 w-full" style={{ bottom: v(STREET_H), height: v(top) }} aria-hidden>
        {g.points.map((p) => {
          const [a, b] = [pos.get(p.by), pos.get(p.target)];
          if (a === undefined || b === undefined) return null;
          const y = top - PORTRAIT_Y;
          const side = Math.sign(b - a);
          const x1 = a + side * 34;
          const x2 = b - side * 40;
          const lift = 70 + Math.abs(b - a) * 0.17;
          const d = `M${x1} ${y - 34}Q${(x1 + x2) / 2} ${y - 34 - lift} ${x2} ${y - 30}`;
          return (
            <g key={`${p.by}-${p.target}`}>
              <path d={d} fill="none" stroke="#000" strokeOpacity={0.45} strokeWidth={8} />
              <path d={d} fill="none" stroke="#e0303d" strokeWidth={5} strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ animation: "mf-string .5s ease-out" }} />
              <circle cx={x1} cy={y - 34} r={7} fill="#f3d9a0" stroke="#1a1014" strokeWidth={2.5} />
              <path d={`M${x2 + side * 13} ${y - 21}l${-side * 21} -3 ${side * 7} -17z`} fill="#e0303d" stroke="#1a1014" strokeWidth={2.500} />
            </g>
          );
        })}
      </svg>
      <Bubbles g={g} pos={pos} />
    </>
  );
}

/** Репліки: найсвіжіші три, щоб не закрити вулицю */
function Bubbles({ g, pos }: { g: MafiaPublic; pos: Map<string, number> }) {
  const last = g.points.slice(-3);
  const key = last.map((p) => p.by + p.target + p.why).join();
  const [, tick] = useState(0);
  const born = useRef(new Map<string, number>());
  for (const p of last) {
    const k = `${g.day}-${p.by}-${p.target}-${p.why}`;
    if (!born.current.has(k)) born.current.set(k, Date.now());
  }
  useEffect(() => {
    const t = setTimeout(() => tick((n) => n + 1), 6200);
    return () => clearTimeout(t);
  }, [key]);
  return (
    <>
      {last
        .filter((p) => Date.now() - (born.current.get(`${g.day}-${p.by}-${p.target}-${p.why}`) ?? 0) < 6000)
        .map((p) => (
          <div key={p.by + p.target} className="mf-bubble" style={at(Math.max(130, Math.min(TOWN_W - 130, pos.get(p.by) ?? 0)), PORTRAIT_Y + 60)}>
            {MAFIA_WHY.find((w) => w.id === p.why)?.text}
          </div>
        ))}
    </>
  );
}

/** Голоси лягають під вікна одне за одним */
export function Ballots({ g, houses, byId, shown }: { g: MafiaPublic; houses: TownHouse[]; byId: ById; shown: number }) {
  const votes = g.tally?.votes.slice(0, shown) ?? [];
  const last = votes[votes.length - 1];
  useEffect(() => {
    if (last) once(`mf-vote-${g.day}-${g.phase}-${g.tally?.again}-${shown}`, () => sfx.thud(0.4));
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {houses.map((h) => {
        const mine = votes.filter((x) => x.target === h.id);
        const sum = mine.reduce((a, x) => a + x.weight, 0);
        if (!sum) return null;
        return (
          <div key={h.id} className="absolute flex flex-col items-center" style={{ ...at(h.x, PORTRAIT_Y + 54), transform: "translateX(-50%)" }} data-testid="mafia-votes">
            <span className="mf-h1 mf-shade tabular-nums" style={{ fontSize: v(78), color: "#ffd9c9" }}>
              {sum}
            </span>
            <Voters votes={mine} byId={byId} />
          </div>
        );
      })}
    </>
  );
}

export function Voters({ votes, byId }: { votes: { by: string; weight: number }[]; byId: ById }) {
  const calm = useCalm();
  return (
    <span className="flex flex-wrap justify-center" style={{ maxWidth: v(210), gap: v(3) }}>
      {votes.map((x, i) => {
        const p = byId.get(x.by);
        return (
          <span key={x.by || i} className={calm ? "" : "animate-pop"} style={{ position: "relative", display: "inline-flex" }}>
            {p ? <Avatar avatar={p.avatar} size={30} /> : <Mask />}
            {x.weight > 1 && <span className="absolute -right-1 -bottom-1 rounded-full bg-[#e2b765] px-1 text-xs font-black text-[#1c120a]">×2</span>}
          </span>
        );
      })}
    </span>
  );
}

const Mask = () => (
  <svg viewBox="0 0 40 40" width={30} height={30} aria-hidden>
    <circle cx="20" cy="20" r="19" fill="#2c2433" stroke="#e2b765" strokeWidth="2" />
    <path d="M6 16q14-8 28 0-1 12-9 12-3 0-5-4-2 4-5 4-8 0-9-12z" fill="#e2b765" />
    <path d="M11 18q4-3 7 1-4 3-7-1zM22 19q3-4 7-1-3 4-7 1z" fill="#2c2433" />
  </svg>
);
