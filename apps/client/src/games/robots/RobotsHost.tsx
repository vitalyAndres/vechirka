import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { GameMsg, ROBOTS, ROB_COLORS, ROB_EVENT, ROB_KINDS, ROB_PARTS, ROB_POINTS, ROB_TEAMS, ROB_TWISTS, ROB_WALLS, type RobFrame, type RobKind, type RobKo, type RobPublic } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import type { PlayerView } from "../../lib/types";
import { robotsLine } from "../narration";
import { FinalHost } from "../Final";
import type { HostGameProps } from "../types";
import type { Stage, StageEvent } from "./stage";
import type { FlatStage } from "./flat";
import { startEngine } from "./engine";
import "./robots.css";

type ById = Map<string, PlayerView>;
export const robotPic = (kind: RobKind, color: number) => `/robots/${kind}-${color % ROB_COLORS.length}.webp`;
const u = (n: number) => `calc(var(--u) * ${n})`;

/** Гравці й боти разом — щоб за id знайти будь-чиє ім'я */
export function withRobots(players: PlayerView[], g: RobPublic | null): ById {
  const map = new Map(players.map((p) => [p.id, p]));
  for (const b of g?.bots ?? []) map.set(b.id, { id: b.id, name: b.name, avatar: -1, isVip: false, connected: true, score: 0, joinedAt: 0 });
  return map;
}

export function RobotsHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<RobPublic>(state);
  const byId = withRobots(players, g);
  useNarration(g ? robotsLine(g, byId) : null);
  useHostSounds(g);
  useStage(g && g.phase !== "final" ? "robots" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const ready = g.phase === "round" && !g.live;
  return (
    <div className="rb tv-stage" data-testid="robots" data-phase={g.phase}>
      <div className="rb-in">
        <Arena room={room} g={g} byId={byId} />
        {g.phase === "intro" && (
          <Over>
            <Intro />
          </Over>
        )}
        {g.phase === "garage" && (
          <Over>
            <Garage g={g} byId={byId} />
          </Over>
        )}
        {ready && (
          <Over clear>
            <Countdown g={g} />
          </Over>
        )}
        {(g.phase === "round" || g.phase === "roundEnd") && (
          <div className="tv-stage-top pointer-events-none">
            <Hud g={g} />
            {g.phase === "round" && <Feed g={g} byId={byId} />}
            {g.phase === "round" && g.live && g.dropping && <Notice key={g.round}>Борти опускаються!</Notice>}
            {g.phase === "roundEnd" && g.result && <Result g={g} byId={byId} />}
            <Roster g={g} byId={byId} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Завіса сягає верху екрана, а написи тримаються нижче панелі */
function Over({ children, clear }: { children: ReactNode; clear?: boolean }) {
  return (
    <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center" style={{ paddingTop: "var(--bar)", background: clear ? undefined : "linear-gradient(#0b0d12d9, #0b0d12b8)" }}>
      {children}
    </motion.div>
  );
}

// ---------- Арена ----------

function Arena({ room, g, byId }: { room: Room; g: RobPublic; byId: ById }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stage, setStage] = useState<Stage | FlatStage | null>(null);
  const [flat, setFlat] = useState(false);
  const labels = useRef<(HTMLElement | null)[]>([]);
  const bars = useRef<(HTMLElement | null)[]>([]);
  const spots = useRef<(HTMLElement | null)[]>([]);
  const words = useRef<HTMLDivElement>(null);
  const colors = g.order.map((_, i) => ROB_COLORS[i % ROB_COLORS.length]);

  useEffect(() => {
    let gone = false;
    let raf = 0;
    let bar = 0;
    let s: Stage | FlatStage | null = null;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const engine = startEngine();
    const early: RobFrame[] = [];
    const off = room.onMessage(GameMsg.Frame, (f: RobFrame) => {
      (window as unknown as { __robots?: RobFrame }).__robots = f;
      if (s) s.push(f);
      else if (early.push(f) > 10) early.shift();
    });
    const size = () => {
      if (!box.current || !s) return;
      const r = box.current.getBoundingClientRect();
      bar = parseFloat(getComputedStyle(box.current).paddingTop) || 0;
      s.resize(Math.round(r.width), Math.round(r.height), Math.round(bar));
    };
    const ro = new ResizeObserver(size);
    void (async () => {
      try {
        if (flat) throw new Error("flat");
        const { Stage } = await import("./stage");
        if (gone) return;
        s = new Stage(canvas.current!, calm);
      } catch {
        if (gone) return;
        // Полотно, що вже пробувало WebGL, двовимірним не стане — беремо нове
        if (!flat) return setFlat(true);
        const { FlatStage } = await import("./flat");
        if (gone) return;
        s = new FlatStage(canvas.current!);
      }
      Object.assign(s, { labels: labels.current, bars: bars.current, spots: spots.current });
      s.onEvent = (e) => {
        play(e);
        if (words.current && s) shout(words.current, e, s.project(e[1], e[2], e[3] + 1.2), bar);
      };
      s.onSpin = (a, b) => engine.set(a, b);
      (window as unknown as { __stage?: unknown }).__stage = s;
      const q = localStorage.getItem("vk.robots.gfx");
      if (q && "quality" in s) {
        s.locked = true;
        s.quality = q === "low" ? { px: 0.55, bloom: false, shadow: false } : { px: 1, bloom: true, shadow: true };
      }
      ro.observe(box.current!);
      size();
      early.forEach((f) => s!.push(f));
      setStage(s);
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        s!.render(now);
      };
      raf = requestAnimationFrame(loop);
    })();
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      off();
      engine.stop();
      s?.dispose();
      setStage(null);
    };
  }, [room, flat]);

  const cast = JSON.stringify([g.kinds, g.parts, g.teams, g.round, g.twist]);
  useEffect(() => {
    stage?.setup({ key: String(g.round), kinds: g.kinds, colors, parts: g.parts, teams: g.teams, twist: g.twist });
  }, [stage, cast]); // eslint-disable-line react-hooks/exhaustive-deps
  const winner = g.result ? g.order.findIndex((id) => g.result!.winners.includes(id) && g.alive.includes(id)) : -1;
  const show = g.phase === "intro" || g.phase === "garage";
  useEffect(() => {
    stage?.setView(show ? { t: "show" } : g.phase === "roundEnd" && winner >= 0 ? { t: "win", who: winner } : { t: "fight" });
  }, [stage, show, g.phase, winner]);

  return (
    <div ref={box} className="tv-stage-box overflow-hidden" data-testid="robots-arena">
      <canvas key={flat ? "2d" : "3d"} ref={canvas} className="absolute inset-0 h-full w-full" />
      <div className={show || g.phase === "roundEnd" ? "invisible" : ""}>
        {g.order.map((id, i) => (
          <div key={id} ref={(el) => void (labels.current[i] = el)} className="rb-tag" style={{ ["--c" as string]: colors[i], ["--t" as string]: g.teams ? ROB_TEAMS[g.teams[i]].color : colors[i] }}>
            <span className="rb-tag-name">{byId.get(id)?.name}</span>
            <span className="rb-tag-hp">
              <i ref={(el) => void (bars.current[i] = el)} />
            </span>
          </div>
        ))}
      </div>
      <div ref={words} className="absolute inset-0" />
      {ROB_WALLS.map((_, i) => (
        <div key={i} ref={(el) => void (spots.current[i] = el)} data-alb={`rob-wall-${i}`} className="pointer-events-none absolute top-0 left-0 h-12 w-12" />
      ))}
    </div>
  );
}

/** Одне слово на найгучніші моменти: не частіше, ніж встигаєш прочитати */
let shoutAt = 0;
function shout(root: HTMLElement, [type, , , , v]: StageEvent, at: { x: number; y: number }, bar: number) {
  const now = performance.now();
  const list = type === ROB_EVENT.boom ? ["НА БРУХТ!", "РОЗІБРАНО!", "БА-БАХ!"] : type === ROB_EVENT.out ? ["ЗА БОРТ!", "ПОКА-ПОКА!", "У ПЕРЕПЛАВКУ!"] : type === ROB_EVENT.hit && v > 1.35 ? ["ХРЯСЬ!", "ДЗЕНЬ!", "ГУП!"] : null;
  if (!list || (type === ROB_EVENT.hit && now - shoutAt < 1400)) return;
  shoutAt = now;
  const el = document.createElement("div");
  el.className = `rb-shout ${type === ROB_EVENT.hit ? "" : "rb-shout-big"}`;
  el.textContent = list[Math.floor(Math.random() * list.length)];
  el.style.left = `${at.x}px`;
  el.style.top = `${Math.max(bar + 60, at.y)}px`;
  root.append(el);
  setTimeout(() => el.remove(), 1100);
}

const lastAt = new Map<number, number>();
function play([type, , , , v]: StageEvent) {
  const E = ROB_EVENT;
  const now = performance.now();
  if (now - (lastAt.get(type) ?? 0) < 70) return;
  lastAt.set(type, now);
  if (type === E.hit) sfx.metalHit(v / 1.5);
  else if (type === E.flip) sfx.piston();
  else if (type === E.land) sfx.metalDrop(v / 1.4);
  else if (type === E.slam) sfx.cannon();
  else if (type === E.boom) sfx.boom();
  else if (type === E.wall) sfx.metalDrop(1);
  else if (type === E.wallHit) sfx.clank();
  else if (type === E.bomb) sfx.cannon();
  else if (type === E.pickup) sfx.pickup();
  else if (type === E.out) sfx.growl();
  else if (type === E.spring) sfx.spring();
  else if (type === E.bump) sfx.clank();
  else if (type === E.dash) sfx.whoosh();
  else if (type === E.drop) sfx.whoosh();
}

// ---------- Написи поверх арени ----------

function Hud({ g }: { g: RobPublic }) {
  const { seconds, fraction } = useCountdown(g.timer, g.serverNow);
  const twist = g.twist && ROB_TWISTS[g.twist];
  const on = g.phase === "round" && g.live;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between" style={{ padding: `${u(2.4)} ${u(3)}` }}>
      <div className="flex items-center" style={{ gap: u(1.4) }}>
        <span className="rb-chip">
          Раунд {g.round} з {g.rounds}
        </span>
        {twist && <span className="rb-chip rb-chip-hot">{twist.title}</span>}
        {g.round >= g.rounds && <span className="rb-chip rb-chip-sun">Бали ×{ROB_POINTS.finalMult}</span>}
      </div>
      {on && (
        <span className={`rb-clock ${seconds <= 10 ? "rb-clock-hot" : ""}`}>
          {seconds}
          <i style={{ width: `${fraction * 100}%` }} />
        </span>
      )}
    </div>
  );
}

const HOW: Record<string, string> = { flip: "ліфт", saw: "пила", fire: "вогонь", hammer: "молот", fall: "падіння", ram: "таран", burn: "вогонь", trap: "пастка", bomb: "гайка з дрона", blast: "вибух" };

/** Хто кого: три останні події праворуч */
function Feed({ g, byId }: { g: RobPublic; byId: ById }) {
  const pic = (id: string) => {
    const i = g.order.indexOf(id);
    return <img src={robotPic(g.kinds[i], i)} alt="" />;
  };
  return (
    <div className="absolute right-0 flex flex-col items-end" style={{ top: u(13), right: u(3), gap: u(1) }} data-testid="robots-feed">
      {g.kos.slice(-3).map((k: RobKo) => (
        <motion.div key={`${g.round}-${k.id}`} {...phaseIn} className="rb-feed">
          {k.by && (
            <>
              {pic(k.by)}
              <b>{byId.get(k.by)?.name}</b>
            </>
          )}
          <span>{k.out ? "за борт" : HOW[k.how]}</span>
          {pic(k.victim)}
          <b className="line-through opacity-70">{byId.get(k.victim)?.name}</b>
        </motion.div>
      ))}
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 3.2, times: [0, 0.06, 0.85, 1] }} className="rb-notice">
      {children}
    </motion.div>
  );
}

function Bars({ kind }: { kind: RobKind }) {
  const b = ROBOTS[kind].bars;
  return (
    <div className="rb-bars">
      {(
        [
          ["Броня", b.armor],
          ["Швидкість", b.speed],
          ["Шкода", b.damage],
        ] as const
      ).map(([t, n]) => (
        <span key={t}>
          {t}
          <i>
            {[1, 2, 3, 4, 5].map((k) => (
              <em key={k} className={k <= n ? "on" : ""} />
            ))}
          </i>
        </span>
      ))}
    </div>
  );
}

function Intro() {
  return (
    <div className="flex w-full flex-col items-center" style={{ gap: u(3), padding: `0 ${u(4)}` }}>
      <h2 className="rb-h1" style={{ fontSize: u(8.4) }}>
        Розбери або викинь за борт
      </h2>
      <div className="grid w-full grid-cols-4" style={{ gap: u(2.4), maxWidth: u(180) }}>
        {ROB_KINDS.map((k, i) => (
          <div key={k} className="rb-card">
            <img src={robotPic(k, [0, 1, 4, 2][i])} alt="" className="mx-auto" style={{ height: u(24) }} />
            <h3 className="rb-h2">{ROBOTS[k].title}</h3>
            <p>{ROBOTS[k].text}</p>
          </div>
        ))}
      </div>
      <p className="rb-lead text-center">Борти ламаються від ударів, а під кінець опускаються самі. Лежиш на даху — тисни кнопку. Вибули — сідайте за дрон і скидайте гайки.</p>
    </div>
  );
}

/** Гараж: перед першим раундом — картки машин, далі — рядок гравців із запчастинами */
function Garage({ g, byId }: { g: RobPublic; byId: ById }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const first = g.round === 1;
  const twist = g.twist && ROB_TWISTS[g.twist];
  const ready = new Set(g.ready);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center" style={{ gap: u(2.6), padding: `${u(3)} ${u(4)}` }} data-testid="robots-garage">
      <div className="flex w-full items-center justify-between" style={{ maxWidth: u(184) }}>
        <div>
          <h2 className="rb-h1" style={{ fontSize: u(7.4) }}>
            {first ? "Обирайте машини" : "Гараж: беріть запчастину"}
          </h2>
          <p className="rb-lead">{first ? "На телефоні — чотири роботи. Міняти можна між раундами" : twist ? `Далі: ${twist.title}. ${twist.text}` : "Далі — звичайна бійка"}</p>
        </div>
        <span className={`rb-clock ${seconds <= 5 ? "rb-clock-hot" : ""}`}>{seconds}</span>
      </div>
      <div className="grid w-full" style={{ gap: u(2), maxWidth: u(184), gridTemplateColumns: `repeat(${g.order.length > 6 ? 4 : g.order.length > 4 ? 3 : g.order.length}, minmax(0, 1fr))` }}>
        {g.order.map((id, i) => {
          const many = g.order.length > 4;
          return (
            <div key={id} className="rb-card rb-slot" data-ready={ready.has(id)} style={{ ["--c" as string]: ROB_COLORS[i], flexDirection: many ? "row" : "column" }}>
              <img src={robotPic(g.kinds[i], i)} alt="" style={{ height: u(many ? 17 : 27) }} />
              <div className="min-w-0 flex-1" style={{ textAlign: many ? "left" : "center" }}>
                <b className="block truncate" style={{ fontSize: u(3.5) }}>
                  {byId.get(id)?.name}
                </b>
                <span className="block" style={{ color: "var(--dim)" }}>
                  {ROBOTS[g.kinds[i]].title}
                  {g.teams && <em style={{ color: ROB_TEAMS[g.teams[i]].color }}> · {ROB_TEAMS[g.teams[i]].title}</em>}
                </span>
                {!many && first && <Bars kind={g.kinds[i]} />}
                {!!g.parts[i].length && (
                  <span className="rb-parts">
                    {g.parts[i].map((p, n) => (
                      <em key={n}>{ROB_PARTS[p].title}</em>
                    ))}
                  </span>
                )}
                <span className="rb-ready">{ready.has(id) ? "Готово" : "Обирає…"}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function useSecondsTo(g: RobPublic, at: number | null) {
  const [, tick] = useState(0);
  const offset = useRef(0);
  useEffect(() => {
    offset.current = g.serverNow - Date.now();
  }, [g.serverNow]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  return at === null ? 0 : Math.ceil((at - (Date.now() + offset.current)) / 1000);
}

function Countdown({ g }: { g: RobPublic }) {
  const s = useSecondsTo(g, g.timer ? g.timer.endsAt - g.timer.duration : null);
  const prev = useRef(s);
  useEffect(() => {
    if (s !== prev.current && s > 0 && s <= 3) sfx.tickUrgent();
    prev.current = s;
  }, [s]);
  const twist = g.twist && ROB_TWISTS[g.twist];
  return (
    <div className="flex flex-col items-center" style={{ gap: u(2) }}>
      {twist && (
        <div className="rb-banner" data-testid="robots-twist">
          <b>{twist.title}</b>
          <span>{twist.text}</span>
        </div>
      )}
      <motion.div key={s} initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.16 }} className="rb-count">
        {s > 0 ? Math.min(s, 9) : "Бій!"}
      </motion.div>
    </div>
  );
}

function Result({ g, byId }: { g: RobPublic; byId: ById }) {
  const r = g.result!;
  const w = r.winners[0];
  const i = g.order.indexOf(w);
  const bot = r.winners.every((id) => id.startsWith("bot:"));
  const rows = g.order.filter((id) => !id.startsWith("bot:")).sort((a, b) => (r.gained[b] ?? 0) - (r.gained[a] ?? 0));
  return (
    <motion.div {...phaseIn} className="absolute inset-x-0 flex justify-center" style={{ top: u(12) }}>
      <div className="rb-result" data-testid="robots-result">
        {r.team === null && <img src={robotPic(g.kinds[i], i)} alt="" style={{ height: u(22) }} />}
        <div className="min-w-0">
          <span className="rb-lead">{r.team !== null ? "Раунд за командою" : bot ? "Ганьба, але виграє бот:" : g.alive.includes(w) ? "На арені лишається" : "Усі на брухт, але останнім —"}</span>
          <div className="rb-h1 truncate" style={{ fontSize: u(7), color: r.team !== null ? ROB_TEAMS[r.team].color : ROB_COLORS[i] }}>
            {r.team !== null ? ROB_TEAMS[r.team].title : byId.get(w)?.name}
          </div>
        </div>
        <div className="rb-gains" style={{ gridTemplateColumns: rows.length > 4 ? "1fr 1fr" : "1fr" }}>
          {rows.map((id) => (
            <span key={id}>
              <i style={{ background: ROB_COLORS[g.order.indexOf(id)] }} />
              <b className="truncate">{byId.get(id)?.name}</b>
              <em>+{r.gained[id] ?? 0}</em>
            </span>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

/** Унизу — склад: хто на ходу, хто вже з неба кидає гайки, у кого скільки раундів */
function Roster({ g, byId }: { g: RobPublic; byId: ById }) {
  const alive = new Set(g.alive);
  return (
    <div className="absolute inset-x-0 bottom-0 flex justify-center" style={{ gap: u(1), padding: `0 ${u(2)} ${u(1.6)}` }}>
      {g.order.map((id, i) => (
        <div key={id} className="rb-crew" data-out={!alive.has(id)} data-many={g.order.length > 6} style={{ ["--c" as string]: g.teams ? ROB_TEAMS[g.teams[i]].color : ROB_COLORS[i] }}>
          <img src={robotPic(g.kinds[i], i)} alt="" />
          <span className="min-w-0 flex-1">
            <b className="block truncate">{byId.get(id)?.name}</b>
            <small>{alive.has(id) ? ROBOTS[g.kinds[i]].title : "на дроні"}</small>
          </span>
          {!!g.wins[id] && <em title="Виграні раунди">{g.wins[id]}</em>}
        </div>
      ))}
    </div>
  );
}

function useHostSounds(g: RobPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}-${g.live}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "round") (g.live ? sfx.horn : sfx.gong)();
    if (g.phase === "roundEnd" && g.result) {
      if (g.result.winners.every((id) => id.startsWith("bot:"))) return sfx.wrong();
      sfx.fanfare();
      burst({ x: 0.5, y: 0.3, power: 1 });
      if (g.round >= g.rounds) setTimeout(() => celebrate(1500), 500);
    }
  }, [g]);
}
