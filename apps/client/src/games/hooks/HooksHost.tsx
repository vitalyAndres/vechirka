import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HK_COLORS, HK_POINTS, HK_TWISTS, HOOKS, hkOrder, type HkPublic, type HkResult } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { useTilt } from "../../lib/theme";
import { hooksLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { pick } from "../../lib/quips";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { HooksCanvas, useProgress } from "./Arena";
import { HK_WORDS } from "./texts";

/** Нижній відступ під полем, px */
const BELOW = 34;
const RATIO = HOOKS.w / HOOKS.h;

export function HooksHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<HkPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? hooksLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;

  const order = hkOrder(g.order);
  const hands = g.hands.map((h) => ({ color: h.color, name: byId.get(h.id)?.name ?? "?" }));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <TopBar room={room} g={g} />
      {g.phase === "intro" || g.phase === "over" ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">{g.phase === "intro" ? <Intro g={g} byId={byId} /> : <Over g={g} />}</div>
      ) : (
        <FitBox>
          <HooksCanvas room={room} scene={g.scene} order={g.order} scenery={order?.scenery ?? "yard"} hands={hands} pairs={g.pairs} windy={g.twist === "wind"} dim={g.phase !== "work"} />
          <AnimatePresence>
            {g.phase === "brief" && order && (
              <Overlay key={`brief-${g.round}`}>
                <Slip g={g} />
              </Overlay>
            )}
            {g.phase === "result" && g.result && (
              <Overlay key={`result-${g.round}`}>
                <Result r={g.result} g={g} byId={byId} />
              </Overlay>
            )}
          </AnimatePresence>
          <Start g={g} />
        </FitBox>
      )}
    </div>
  );
}

function TopBar({ room, g }: { room: HostGameProps["room"]; g: HkPublic }) {
  const order = hkOrder(g.phase === "over" ? null : g.order);
  const twist = g.twist && HK_TWISTS[g.twist];
  return (
    <div className="flex items-center gap-3">
      {!order && <h1 className="font-display text-outline shrink-0 text-4xl font-black text-sun">🪝 Руки-гаки</h1>}
      {order && (
        <>
          <Chip>
            {g.round + 1}/{g.rounds} · {order.emoji} {order.title}
          </Chip>
          {twist && (
            <Chip className="bg-grape text-cream">
              {twist.emoji} {twist.title}
            </Chip>
          )}
          {g.round === g.rounds - 1 && g.rounds > 1 && <Chip className="bg-sun text-ink">Бали ×{HK_POINTS.finalMult}</Chip>}
          {g.phase !== "brief" && <Progress room={room} g={g} />}
        </>
      )}
      <div className="ml-auto flex h-17 shrink-0 items-center gap-4">
        {g.history.length > 0 && g.phase !== "over" && (
          <span className="font-display text-2xl font-black text-sun" aria-label="Зірки зміни">
            ★ {g.history.reduce((n, r) => n + r.stars, 0)}
          </span>
        )}
        {g.phase === "work" && <Timer timer={g.timer} serverNow={g.serverNow} size={68} sound />}
      </div>
    </div>
  );
}

function FitBox({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = outer.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const height = Math.max(300, window.innerHeight - r.top - BELOW);
      const w = Math.min(r.width, height * RATIO);
      setSize({ w, h: w / RATIO });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return (
    <div ref={outer} className="flex flex-col items-center">
      <div className="sticker relative overflow-hidden !rounded-2xl" style={{ width: size.w, height: size.h }}>
        {children}
      </div>
    </div>
  );
}

/** Скільки вже зроблено */
function Progress({ room, g }: { room: HostGameProps["room"]; g: HkPublic }) {
  const { p, n } = useProgress(room, g.round);
  const done = g.phase === "result" ? (g.result?.progress ?? 0) : g.phase === "work" ? p : 0;
  return (
    <div className="relative h-9 min-w-24 max-w-md flex-1 overflow-hidden rounded-full border-[3px] border-ink bg-night-3" data-testid="hooks-progress">
      <div className={`h-full transition-[width] duration-200 ${done >= 1 ? "bg-lime" : "bg-sun"}`} style={{ width: `${done * 100}%` }} />
      <span className="font-display absolute inset-0 grid place-items-center text-lg font-black text-white [text-shadow:0_1px_0_#1b1035,1px_0_0_#1b1035,-1px_0_0_#1b1035,0_-1px_0_#1b1035,0_2px_3px_#1b1035]">
        {g.order === "soup" && n ? `🥟 ${n[0]} · ${Math.round(done * 100)}%` : n ? `${Math.min(n[0], n[1])} з ${n[1]}` : `${Math.round(done * 100)}%`}
      </span>
    </div>
  );
}

function Overlay({ children }: { children: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -30 }} transition={{ type: "spring", stiffness: 260, damping: 24 }} className="absolute inset-0 grid place-items-center p-6">
      {children}
    </motion.div>
  );
}

/** Квитанція замовлення */
function Slip({ g }: { g: HkPublic }) {
  const o = hkOrder(g.order)!;
  const twist = g.twist && HK_TWISTS[g.twist];
  const tilt = useTilt(-1.5);
  const stamp = useTilt(3);
  return (
    <div className="flex max-w-[90%] items-center gap-6">
      <div className="sticker w-[36rem] max-w-full bg-cream px-8 py-6 text-ink" style={{ rotate: `${tilt}deg` }} data-testid="hooks-slip">
        <div className="flex items-baseline justify-between border-b-2 border-dashed border-ink/40 pb-2 text-base font-black tracking-wide text-ink/60 uppercase">
          <span>Замовлення №{g.round + 1}</span>
          <span>{o.time} с</span>
        </div>
        <h2 className="font-display mt-3 text-4xl leading-tight font-black">
          {o.emoji} {o.title}
        </h2>
        <p className="mt-3 text-2xl leading-snug font-bold">«{o.text}»</p>
        <p className="mt-1 text-right text-lg font-bold text-ink/60">— {o.client}</p>
        <p className="mt-3 border-t-2 border-dashed border-ink/40 pt-3 text-xl font-black">💡 {o.tip}</p>
      </div>
      {twist && (
        <motion.div
          initial={{ scale: 1.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 1.6, type: "spring", stiffness: 320, damping: 18 }}
          className="sticker w-72 bg-grape p-5 text-center text-cream"
          style={{ rotate: `${stamp}deg` }}
          data-testid="hooks-twist"
        >
          <div className="text-6xl">{twist.emoji}</div>
          <div className="font-display mt-1 text-2xl leading-tight font-black">{twist.title}</div>
          <p className="mt-2 text-lg leading-snug font-bold">{twist.text}</p>
        </motion.div>
      )}
    </div>
  );
}

/** «Хапай!» на старті */
function Start({ g }: { g: HkPublic }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (g.phase !== "work") return setShow(false);
    setShow(true);
    const t = setTimeout(() => setShow(false), 900);
    return () => clearTimeout(t);
  }, [g.phase, g.round]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 1.4, opacity: 0 }} className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="font-display text-outline text-8xl font-black text-sun">Хапай!</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Stars({ n, size = "text-6xl" }: { n: number; size?: string }) {
  return (
    <span className={`inline-flex gap-1 ${size} leading-none`} aria-label={`Зірок: ${n} з 3`}>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          initial={i < n ? { scale: 0, rotate: -60 } : false}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: 0.35 + i * 0.28, type: "spring", stiffness: 300, damping: 14 }}
          className={i < n ? "text-sun [text-shadow:0_4px_0_var(--color-ink)]" : "text-ink/20"}
        >
          ★
        </motion.span>
      ))}
    </span>
  );
}

function Result({ r, g, byId }: { r: HkResult; g: HkPublic; byId: Map<string, PlayerView> }) {
  const o = hkOrder(r.order)!;
  const tilt = useTilt(-6);
  const best = r.best ? byId.get(r.best) : null;
  const color = HK_COLORS[g.hands.find((h) => h.id === r.best)?.color ?? 0];
  return (
    <div className="sticker relative w-[42rem] max-w-[92%] bg-cream px-8 py-6 text-center text-ink" data-testid="hooks-result">
      <motion.div
        initial={{ scale: 2.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 340, damping: 20 }}
        className={`font-display mx-auto w-fit rounded-xl border-[6px] px-5 py-1 text-4xl font-black uppercase ${r.ok ? "border-[#1f9d55] text-[#1f9d55]" : "border-[#d0312d] text-[#d0312d]"}`}
        style={{ rotate: `${tilt / 2}deg` }}
      >
        {r.ok ? "Виконано" : r.progress >= 0.5 ? "Майже" : "Не вийшло"}
      </motion.div>
      {r.ok ? (
        <div className="mt-4">
          <Stars n={r.stars} />
          <div className="text-lg font-bold text-ink/60">за {Math.round(r.took)} с</div>
        </div>
      ) : (
        <div className="font-display mt-4 text-3xl font-black text-ink/70">Зроблено на {Math.round(r.progress * 100)}%</div>
      )}
      <p className="mt-2 text-2xl leading-snug font-bold">«{pick(HK_WORDS[r.order][r.ok ? "ok" : "fail"], g.round)}»</p>
      <p className="text-lg font-bold text-ink/60">— {o.client}</p>
      <div className="mt-4 flex items-center justify-center gap-5 border-t-2 border-dashed border-ink/40 pt-4">
        <span className="font-display text-3xl font-black">Усім +{r.points}</span>
        {best && (
          <span className="flex items-center gap-2 rounded-full border-[3px] border-ink py-1 pr-4 pl-1 text-white" style={{ background: color }}>
            <Avatar avatar={best.avatar} size={44} />
            <span className="text-left leading-tight">
              <span className="block text-sm font-black">🪝 Золотий гак</span>
              <span className="font-display block text-xl font-black">{best.name}</span>
            </span>
          </span>
        )}
      </div>
    </div>
  );
}

function Intro({ g, byId }: { g: HkPublic; byId: Map<string, PlayerView> }) {
  const steps = [
    ["🕹️", "Джойстик веде твою руку", "Рука літає де завгодно — поки порожня"],
    ["✊", "Тримай «Хапай» — тримаєш річ", "Відпусти кнопку — відпустиш. На розгоні — кинеш"],
    ["🗣️", "Важке беруть гуртом", "«2/3 ✋» над річчю — кличте ще одну руку, вголос!"],
  ] as const;
  return (
    <div className="card w-full max-w-6xl p-6">
      <h2 className="font-display text-outline text-center text-4xl font-black text-sun">Бригада, яка береться за все</h2>
      <div className="mt-4 grid grid-cols-3 gap-5">
        {steps.map(([e, t, d], i) => (
          <motion.div key={t} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.5 }} className="sticker-sm bg-cream px-4 py-3 text-center text-ink">
            <div className="text-5xl">{e}</div>
            <div className="font-display mt-2 text-xl leading-tight font-black">{t}</div>
            <p className="mt-1 text-lg leading-snug font-bold text-ink/70">{d}</p>
          </motion.div>
        ))}
      </div>
      <p className="mt-4 text-center text-xl font-bold">
        Замовлень: {g.rounds}, і в половині треба ще й подумати. Що швидше — то більше зірок. Бали — спільні, «Золотий гак» — найпрацьовитішій руці.
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {g.hands.map((h) => {
          const p = byId.get(h.id);
          return (
            <span key={h.id} className="flex items-center gap-2 rounded-full border-[3px] border-ink py-1 pr-4 pl-1 text-white" style={{ background: HK_COLORS[h.color] }}>
              {p && <Avatar avatar={p.avatar} size={34} />}
              <span className="font-display text-lg font-black">{p?.name ?? "?"}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function Over({ g }: { g: HkPublic }) {
  const stars = g.history.reduce((n, r) => n + r.stars, 0);
  const max = g.rounds * 3;
  const q = stars / max;
  return (
    <div className="card w-full max-w-5xl p-7 text-center">
      <h2 className="font-display text-outline text-5xl font-black text-sun">Зміну закрито</h2>
      <p className="mt-2 text-2xl font-bold">
        ★ {stars} з {max} · {q >= 0.8 ? "Замовники плачуть від щастя" : q >= 0.5 ? "Замовники задоволені. Майже всі" : q >= 0.25 ? "Замовники просять не повертатися" : "Замовники подали до суду. Гуртом"}
      </p>
      <ul className={`mt-5 grid gap-2 text-left ${g.history.length > 5 ? "grid-cols-2" : "grid-cols-1"}`}>
        {g.history.map((r, i) => {
          const o = hkOrder(r.order)!;
          return (
            <motion.li key={i} initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.15 }} className="sticker-sm flex items-center gap-3 bg-cream px-4 py-2 text-ink">
              <span className="text-3xl">{o.emoji}</span>
              <span className="font-display min-w-0 flex-1 text-lg leading-tight font-black">{o.title}</span>
              {r.ok ? <Stars n={r.stars} size="text-2xl" /> : <span className="font-display text-xl font-black text-ink/50">{Math.round(r.progress * 100)}%</span>}
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

function useHostSounds(g: HkPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}`;
    if (key === prev.current) return;
    const first = !prev.current;
    prev.current = key;
    if (first && g.phase !== "intro") return;
    if (g.phase === "brief") sfx.gong();
    else if (g.phase === "work") sfx.horn();
    else if (g.phase === "result" && g.result) {
      if (g.result.ok) {
        sfx.ding();
        burst({ power: g.result.stars });
      } else sfx.wrong();
    } else if (g.phase === "over") {
      sfx.fanfare();
      if (g.history.filter((r) => r.ok).length * 2 >= g.rounds) celebrate(2500);
    }
  }, [g]);
}
