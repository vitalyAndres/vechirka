import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { GameMsg, KNIFE_COURSES, KNIFE_EVENT as E, KNIFE_FOODS, KNIFE_TWISTS, type KnifeFrame, type KnifePublic } from "@vechirka/shared";
import { TvStage } from "../../components/TvStage";
import { Timer } from "../../components/Timer";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { stagePad } from "../../lib/stage";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import type { PlayerView } from "../../lib/types";
import { knifeLine } from "../narration";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { Cubelet } from "./Cubelet";
import type { FlatStage } from "./flat";
import type { Stage, StageEvent } from "./stage";
import "./knife.css";

type ById = Map<string, PlayerView>;

/** Гравці й кухонні боти разом — щоб за id знайти будь-чиє ім'я */
export function withKnifeBots(players: PlayerView[], g: KnifePublic | null): ById {
  const map = new Map(players.map((p) => [p.id, p]));
  for (const b of g?.bots ?? []) map.set(b.id, { id: b.id, name: b.name, avatar: -1, isVip: false, connected: true, score: 0, joinedAt: 0 });
  return map;
}

export function KnifeHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<KnifePublic>(state);
  const byId = withKnifeBots(players, g);
  const track = useRef<Track>({ dots: [], nerves: null });
  useNarration(g ? knifeLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <TvStage name="knife" foot={62} data-testid="knife" data-phase={g.phase} scene={<Arena room={room} g={g} byId={byId} track={track.current} />}>
      {g.phase !== "intro" && <Hud g={g} track={track.current} />}
      {g.phase === "intro" && (
        <Over>
          <Intro />
        </Over>
      )}
      {g.phase === "round" && !g.live && !g.result && (
        <Over>
          <Countdown g={g} />
        </Over>
      )}
      {g.phase === "roundEnd" && g.result && <Result g={g} byId={byId} />}
      <Roster g={g} byId={byId} />
    </TvStage>
  );
}

function Over({ children }: { children: ReactNode }) {
  return (
    <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-4 pb-18">
      {children}
    </motion.div>
  );
}

// ---------- Стіл ----------

interface Track {
  dots: (HTMLElement | null)[];
  nerves: HTMLElement | null;
}

function Arena({ room, g, byId, track }: { room: Room; g: KnifePublic; byId: ById; track: Track }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLElement | null)[]>([]);
  const bars = useRef<(HTMLElement | null)[]>([]);
  const bubble = useRef<HTMLDivElement>(null);
  const talk = useRef(chefTalk(bubble));
  const [stage, setStage] = useState<Stage | FlatStage | null>(null);
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    let gone = false;
    let raf = 0;
    let s: Stage | FlatStage | null = null;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const off = room.onMessage(GameMsg.Frame, (f: KnifeFrame) => {
      (window as unknown as { __knife?: KnifeFrame }).__knife = f;
      s?.push(f);
    });
    const size = () => {
      if (!box.current || !s) return;
      const r = box.current.getBoundingClientRect();
      const pad = stagePad(box.current);
      s.resize(Math.round(r.width), Math.round(r.height), Math.round(pad.top), Math.round(pad.bottom));
    };
    const ro = new ResizeObserver(size);
    void (async () => {
      const gfx = localStorage.getItem("vk.knife.gfx");
      try {
        if (flat || gfx === "flat") throw new Error("flat");
        const { Stage } = await import("./stage");
        if (gone) return;
        s = new Stage(canvas.current!, calm);
        if (gfx) {
          s.locked = true;
          s.quality = gfx === "low" ? { px: 0.55, bloom: false, shadow: false } : { px: 1, bloom: true, shadow: true };
        }
      } catch {
        if (gone) return;
        // Полотно, що вже пробувало WebGL, двовимірним не стане — беремо нове
        if (!flat) return setFlat(true);
        const { FlatStage } = await import("./flat");
        if (gone) return;
        s = new FlatStage(canvas.current!);
      }
      s.labels = labels.current;
      s.bars = bars.current;
      s.onEvent = (e) => {
        play(e);
        talk.current?.(e);
        if (words.current && s) shout(words.current, e, s.project(e[1], e[2] + 1.4, e[3]));
      };
      (window as unknown as { __stage?: unknown }).__stage = s;
      ro.observe(box.current!);
      size();
      setStage(s);
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        s!.render(now);
        const b = bubble.current;
        if (b?.dataset.on && s) {
          const p = s.headAt();
          if (p.ko) delete b.dataset.on;
          b.style.transform = `translate(${Math.max(20, Math.min(b.parentElement!.clientWidth - b.offsetWidth - 110, p.x)).toFixed(1)}px, ${Math.max(120, p.y).toFixed(1)}px)`;
        }
      };
      raf = requestAnimationFrame(loop);
    })();
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      off();
      s?.dispose();
      setStage(null);
    };
  }, [room, flat]);

  useEffect(() => {
    if (!stage) return;
    stage.setFoods(g.foods);
    stage.setup({ key: String(g.round), foods: g.foods, items: g.items, zones: g.zones, twist: g.twist });
  }, [stage, g.round]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!stage) return;
    stage.setView(g.phase === "intro" ? "show" : g.phase === "roundEnd" ? "end" : "run");
    // Лінійку перемальовує React, тож крапки щоразу віддаємо сцені заново
    stage.dots = track.dots;
    stage.nerves = track.nerves;
  });

  return (
    <div ref={box} className="tv-pad overflow-hidden" data-testid="knife-arena" data-flat={flat || undefined}>
      <canvas key={flat ? "2d" : "3d"} ref={canvas} />
      <div className={g.phase === "round" ? "" : "invisible"}>
        {g.order.map((id, i) => (
          <div key={id} ref={(el) => void (labels.current[i] = el)} className={`kf-tag ${id.startsWith("bot:") ? "kf-tag-bot" : ""}`} style={{ ["--c" as string]: KNIFE_FOODS[g.foods[i]].color }}>
            <span>{byId.get(id)?.name}</span>
            <b ref={(el) => void (bars.current[i] = el)}>100%</b>
          </div>
        ))}
      </div>
      <div ref={bubble} className={`kf-talk ${g.phase === "round" ? "" : "invisible"}`} data-testid="knife-talk" />
      <div ref={words} className="pointer-events-none absolute inset-0" />
    </div>
  );
}

/** Шеф не мовчить: коротка репліка біля голови, не частіше ніж раз на кілька секунд */
const TALK: Partial<Record<number, string[]>> = {
  [E.swing]: ["Куди, гарніре?", "Стояти, нарізко!", "Меню не втікає!", "Тонше, ще тонше!", "Хто випустив їжу?", "Я вас на пару!", "Не крутіться під ножем!", "Соус уже закипає!"],
  [E.butt]: ["Ай! Мій лоб!", "Їжа б'ється?!", "Та я вас у фарш!", "Де мій шолом?", "Скаржитимусь постачальнику!"],
  [E.miss]: ["Ха, повз!", "Окуляри вдягніть!", "Там каструля, йой!"],
  [E.slam]: ["Млинець!", "Мухобійка!", "Лежати, відбивна!"],
  [E.fall]: ["Зі столу впало — моє!", "Правило п'яти секунд!"],
  [E.crumble]: ["На панірування!", "Цього в сухарі!"],
};
function chefTalk(box: { current: HTMLDivElement | null }) {
  let next = 0;
  let last = "";
  let off = 0;
  return ([type]: StageEvent) => {
    const list = TALK[type];
    const now = performance.now();
    if (!list || !box.current || now < next || (type === E.swing && Math.random() < 0.5)) return;
    const free = list.filter((t) => t !== last);
    last = free[Math.floor(Math.random() * free.length)];
    next = now + 5200;
    box.current.textContent = last;
    box.current.dataset.on = "1";
    clearTimeout(off);
    off = window.setTimeout(() => delete box.current?.dataset.on, 2200);
  };
}

let shoutAt = 0;
function shout(root: HTMLElement, [type, , , , v]: StageEvent, at: { x: number; y: number }) {
  const now = performance.now();
  const list =
    type === E.cut && v > 0.12
      ? ["ШИНК!", "ВЖИК!", "ЧИК!", "ХРУМ!"]
      : type === E.crumble
        ? ["НА КРИХТИ!", "ФАРШ!"]
        : type === E.butt
          ? ["ДЗЕНЬ!", "ЛОБОМ!", "БАМ!"]
          : type === E.ko
            ? ["НОКАУТ!"]
            : type === E.stomp
              ? ["ПЛЮСЬ!"]
              : type === E.shield
                ? ["ДЗИНЬ!"]
                : type === E.miss
                  ? ["МИМО!", "ПОВЗ КАСУ!"]
                  : type === E.slam
                    ? ["ЛЯСЬ!"]
                    : type === E.fall
                      ? ["ОЙ!", "А ДЕ СТІЛ?"]
                      : type === E.pick && v === 3
                        ? ["ПРИРОСЛО!"]
                        : type === E.pick && v === 4
                          ? ["ТЕПЕР МОЄ!", "ДОБАВКА!"]
                          : null;
  if (!list || (type !== E.ko && type !== E.crumble && now - shoutAt < 260) || root.childElementCount > 5) return;
  shoutAt = now;
  const el = document.createElement("div");
  el.className = `kf-shout ${type === E.ko ? "kf-shout-big" : type === E.cut || type === E.crumble ? "kf-shout-cut" : ""}`;
  el.textContent = list[Math.floor(Math.random() * list.length)];
  el.style.left = `${Math.max(90, Math.min(root.clientWidth - 90, at.x))}px`;
  el.style.top = `${Math.max(150, Math.min(root.clientHeight - 120, at.y))}px`;
  root.append(el);
  setTimeout(() => el.remove(), 900);
}

const lastAt = new Map<number, number>();
function play([type, , , , v]: StageEvent) {
  const now = performance.now();
  if (now - (lastAt.get(type) ?? 0) < 80) return;
  lastAt.set(type, now);
  if (type === E.wave) sfx.whoosh();
  else if (type === E.cut) sfx.slap(), sfx.plop();
  else if (type === E.crumble) sfx.crack();
  else if (type === E.stomp) sfx.squeaky();
  else if (type === E.bump && v > 0.5) sfx.thud();
  else if (type === E.pick) v > 2 ? (sfx.squeak(), sfx.pop()) : (v ? sfx.pickup : sfx.jet)();
  else if (type === E.miss) sfx.pan();
  else if (type === E.slam) sfx.thud(), sfx.slap();
  else if (type === E.fall) sfx.tumble();
  else if (type === E.sizzle) sfx.hiss();
  else if (type === E.shield) sfx.clank();
  else if (type === E.butt) sfx.pan(), sfx.growl();
  else if (type === E.ko) sfx.boom();
  else if (type === E.fly) sfx.flyBuzz();
}

// ---------- Написи ----------

/** Угорі: яка подача, скільки до шефа (або скільки в нього нервів) і годинник */
function Hud({ g, track }: { g: KnifePublic; track: Track }) {
  const twist = g.twist && KNIFE_TWISTS[g.twist];
  return (
    <div className="pointer-events-none absolute inset-x-4 top-3 flex items-start gap-3">
      <div className="flex w-72 flex-wrap items-start gap-2">
        <Chip>
          {g.round >= g.rounds ? KNIFE_COURSES[3] : KNIFE_COURSES[g.round - 1]} · {g.round}/{g.rounds}
        </Chip>
        {twist && <Chip className="bg-buoy text-white">{twist.title}</Chip>}
        {g.mult > 1 && <Chip className="bg-sun text-ink">Бали ×{g.mult}</Chip>}
      </div>
      {g.phase === "round" && (
        <div className="kf-track mx-auto" data-testid="knife-track">
          <div className={g.ring ? "invisible" : ""}>
            <i className="kf-line" />
            {g.order.map((id, i) => (
              <span key={id} ref={(el) => void (track.dots[i] = el)} className="kf-dot" style={{ background: KNIFE_FOODS[g.foods[i]].color, top: 4 + (i % 4) * 7 }} />
            ))}
            <ChefMark />
          </div>
          {g.ring && (
            <div className="kf-nerves">
              <span>Нерви шефа</span>
              <div>
                <i ref={(el) => void (track.nerves = el)} />
              </div>
            </div>
          )}
        </div>
      )}
      <div className="ml-auto flex w-72 justify-end">{g.phase === "round" && g.live && <Timer timer={g.timer} serverNow={g.serverNow} size={64} sound />}</div>
    </div>
  );
}

export function ChefMark({ size = 40, className = "kf-chef" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 60 60" width={size} height={size} className={className} aria-hidden stroke="#1b1420" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round">
      <circle cx="30" cy="8" r="6" fill="#9c4420" />
      <circle cx="30" cy="34" r="22" fill="#e07a52" />
      <path d="M9 26C14 6 46 6 51 26Z" fill="#9c4420" />
      <path d="M8 22Q30 13 52 22L52 29Q30 20 8 29Z" fill="#f4e6c4" />
      <circle cx="21" cy="36" r="5" fill="#fff" />
      <circle cx="39" cy="36" r="5" fill="#fff" />
      <path d="M13 29L26 33M47 29L34 33" strokeWidth={4.5} />
      <path d="M30 45C24 40 16 44 12 50C20 52 27 51 30 47C33 51 40 52 48 50C44 44 36 40 30 45Z" fill="#9c4420" />
      <circle cx="30" cy="41" r="5" fill="#c8452b" />
      <circle cx="21" cy="37" r="1.5" fill="#1b1420" stroke="none" />
      <circle cx="39" cy="37" r="1.5" fill="#1b1420" stroke="none" />
    </svg>
  );
}

/** Як упізнати хвилю: кубик і лезо */
function Lesson({ kind }: { kind: 0 | 1 | 2 }) {
  const [food, color, line] = [
    [2, "#7fe9ff", "M118 6L96 116"],
    [0, "#ffd23f", "M8 92H132"],
    [1, "#ff5a4a", "M8 20H132"],
  ][kind] as [number, string, string];
  return (
    <div className="relative h-32 w-36">
      <Cubelet food={food} mood={kind === 1 ? "air" : "run"} size={kind === 0 ? 92 : 88} style={{ position: "absolute", left: kind === 0 ? 0 : 27, bottom: kind === 1 ? 46 : 0 }} />
      <svg viewBox="0 0 140 128" className="absolute inset-0" aria-hidden>
        <path d={line} stroke="#1b1420" strokeWidth={13} strokeLinecap="round" />
        <path d={line} stroke={color} strokeWidth={7} strokeLinecap="round" />
        {kind === 1 && <path d="M116 76V44M106 54L116 42L126 54" stroke="#fff6e0" strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
    </div>
  );
}

function Intro() {
  const steps = [
    { title: "Блакитну — обходьте", text: "Рубай або навскіс. На дошці видно смугу, де пройде лезо.", art: <Lesson kind={0} /> },
    { title: "Жовту — перестрибуйте", text: "Летить низько й підрізає знизу. Стрибок рятує.", art: <Lesson kind={1} /> },
    { title: "Під червоною — стійте", text: "Свистить над головою. Стрибнете — лишитеся без маківки.", art: <Lesson kind={2} /> },
  ];
  return (
    <div className="tv-plate flex max-w-5xl flex-col gap-4" data-testid="knife-intro">
      <div className="grid grid-cols-3 gap-5">
        {steps.map((s) => (
          <div key={s.title} className="flex flex-col items-center text-center">
            {s.art}
            <h3 className="font-display mt-2 text-2xl font-black text-sun">{s.title}</h3>
            <p className="mt-1 text-lg leading-snug font-bold text-balance">{s.text}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-4 border-t-2 border-dashed border-cream/25 pt-3 text-lg font-bold">
        <ChefMark size={52} className="shrink-0" />
        <span className="max-w-[62ch] leading-snug">Відрізало шматок — підберіть його, поки не підібрав хтось інший. Біля шефа станьте навпроти й стрибайте йому в лоб. Що більше від вас лишилося, то сильніший удар і то більше балів. Рис повертає відрізане, кришка ловить одну хвилю.</span>
      </div>
    </div>
  );
}

function Countdown({ g }: { g: KnifePublic }) {
  const { seconds } = useCountdown(g.timer ? { ...g.timer, endsAt: g.timer.endsAt - g.timer.duration } : null, g.serverNow);
  const prev = useRef(seconds);
  useEffect(() => {
    if (seconds !== prev.current && seconds > 0 && seconds <= 3) sfx.tickUrgent();
    prev.current = seconds;
  }, [seconds]);
  const twist = g.twist && KNIFE_TWISTS[g.twist];
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="tv-plate max-w-3xl px-8 text-center" data-testid="knife-ready">
        <div className="font-display text-4xl font-black text-sun">{twist ? twist.title : KNIFE_COURSES[g.round - 1]}</div>
        <div className="mt-1 text-2xl leading-tight font-bold">{twist ? twist.text : "Знайдіть себе на столі. Далі ноги самі понесуть"}</div>
      </div>
      <motion.div key={seconds} initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.18 }} className="font-display text-outline text-9xl leading-none font-black text-white">
        {seconds > 0 ? seconds : "Руш!"}
      </motion.div>
    </div>
  );
}

function Result({ g, byId }: { g: KnifePublic; byId: ById }) {
  const r = g.result!;
  const rows = [...g.order].sort((a, b) => r.body[b] - r.body[a]);
  return (
    <motion.div {...phaseIn} className="absolute inset-x-0 bottom-16 flex justify-center px-4">
      <div className="tv-plate flex max-w-full flex-col gap-2" data-testid="knife-result">
        <div className="flex items-baseline justify-center gap-4 text-center">
          <span className="font-display text-4xl font-black text-sun">{r.win ? "Шеф на підлозі" : "Шеф подає вас гарячими"}</span>
          <span className="text-xl font-bold">{r.win ? `Останній удар: ${byId.get(r.ko ?? "")?.name ?? ""}` : "Бали лише за пройдений шлях"}</span>
        </div>
        <div className="flex justify-center gap-2">
          {rows.map((id) => {
            const i = g.order.indexOf(id);
            const left = r.body[id];
            const bot = id.startsWith("bot:");
            return (
              <div key={id} className="flex w-32 min-w-0 flex-col items-center">
                {left ? <Cubelet food={g.foods[i]} cuts={r.cuts[id]} mood={r.win ? "win" : "hurt"} size={92} /> : <Crumbs food={g.foods[i]} />}
                <span className="w-full truncate text-center text-lg font-black">{byId.get(id)?.name}</span>
                <span className="font-display text-2xl leading-tight font-black tabular-nums">{left ? `${left}%` : "крихти"}</span>
                <span className="font-display text-xl leading-tight font-black text-sun tabular-nums">{bot ? "бот" : `+${r.gained[id] ?? 0}`}</span>
              </div>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}

export function Crumbs({ food, size = 92 }: { food: number; size?: number }) {
  const f = KNIFE_FOODS[food];
  return (
    <svg viewBox="0 0 92 92" width={size} height={size} className="shrink-0" aria-hidden stroke="#1b1420" strokeWidth={3} strokeLinejoin="round">
      {[[14, 74, 9], [34, 66, 13], [56, 72, 10], [74, 76, 7], [46, 82, 7], [24, 84, 5], [62, 58, 7]].map(([x, y, s], i) => (
        <path key={i} d={`M${x - s} ${y + s * 0.6}L${x - s * 0.5} ${y - s}L${x + s} ${y - s * 0.5}L${x + s * 0.6} ${y + s}Z`} fill={i % 2 ? f.inside : f.color} />
      ))}
    </svg>
  );
}

/** Рядок унизу: хто скільки ще важить */
function Roster({ g, byId }: { g: KnifePublic; byId: ById }) {
  const alive = new Set(g.alive);
  return (
    <div className="absolute inset-x-4 bottom-2.5 flex h-12 gap-2">
      {g.order.map((id, i) => {
        const out = g.phase === "round" && !alive.has(id);
        return (
          <div key={id} className={`sticker-sm flex min-w-0 flex-1 items-center gap-1.5 bg-night-2 pr-2 pl-1 ${out ? "opacity-60" : ""}`}>
            {out ? <Crumbs food={g.foods[i]} size={38} /> : <Cubelet food={g.foods[i]} size={42} />}
            <span className={`min-w-0 flex-1 truncate font-black ${g.order.length > 6 ? "text-sm" : "text-base"}`}>{byId.get(id)?.name}</span>
            {out && g.order.length <= 6 && <span className="text-sm font-black">муха</span>}
          </div>
        );
      })}
    </div>
  );
}

function useHostSounds(g: KnifePublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}-${g.live}-${g.ring}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "round" && g.ring) sfx.growl();
    else if (g.phase === "round") (g.live ? sfx.horn : sfx.gong)();
    if (g.phase === "roundEnd" && g.result) {
      if (!g.result.win) return sfx.trombone();
      sfx.fanfare();
      burst({ x: 0.5, y: 0.3, power: 1 });
      if (g.round >= g.rounds) setTimeout(() => celebrate(1500), 500);
    }
  }, [g]);
}
