import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PIE_BET_BOOM, PIE_BET_SAFE, PIE_CARDS, PIE_CHERRY_POINTS, PIE_MORE_POINTS, PIE_SLICE_POINTS, type PieLogItem, type PiePublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { crackersWord, pieLine, slicesWord } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip, Scores } from "../common";
import type { HostGameProps } from "../types";
import { CardFace, PieArt, SliceArt } from "./PieArt";

type ById = Map<string, PlayerView>;

export const PIE_MODE_CHIP = { classic: "🥧 Домашній", hot: "🌶️ Гостра кухня", quick: "🧁 Кексик" } as const;

export function PieHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<PiePublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? pieLine(g, byId) : null);
  usePieSounds(g);
  if (!g) return null;
  const table = g.phase !== "intro" && g.phase !== "roundEnd" && g.phase !== "final";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4" data-testid="pie-host">
      {g.phase !== "intro" && g.phase !== "final" && (
        <div className="flex items-center gap-3">
          <Chip>{PIE_MODE_CHIP[g.mode]}</Chip>
          {g.totalRounds > 1 && (
            <Chip>
              Пиріг {g.round}/{g.totalRounds}
            </Chip>
          )}
        </div>
      )}
      {table ? (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_330px] gap-6">
          <Table g={g} byId={byId} />
          <Side g={g} byId={byId} />
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={g.phase}
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -40, scale: 0.97 }}
            transition={{ duration: 0.3 }}
            className="flex flex-1 flex-col"
          >
            {g.phase === "intro" && <Intro g={g} />}
            {g.phase === "roundEnd" && (
              <Scores gained={g.gained} players={players} title={g.winner ? `🍴 ${byId.get(g.winner)?.name ?? ""} доїдає пиріг!` : "Пиріг скінчився! 🍽️"} />
            )}
            {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

/** Звуки стежать за подіями, а не за компонентами: кожна звучить один раз */
function usePieSounds(g: PiePublic | undefined | null) {
  const key = g ? `${g.phase}-${g.timer?.endsAt ?? 0}` : "";
  useEffect(() => {
    if (!g) return;
    once(`pie-${key}`, () => {
      switch (g.phase) {
        case "intro":
        case "deal":
          return sfx.gong();
        case "react":
          return g.play!.nopes.length ? sfx.boing() : sfx.whoosh();
        case "act":
          if (g.play && g.play.nopes.length % 2 === 0) {
            if (g.play.card === "shuffle") return sfx.flaps(1, 0.12);
            return sfx.pickup();
          }
          return;
        case "eat":
          return sfx.drumroll(1.7);
        case "slice":
          return g.bite?.what === "cherry" ? sfx.ding() : sfx.pop();
        case "defuse":
          return sfx.hiss();
        case "boom":
          sfx.boom();
          setTimeout(sfx.crack, 180);
          return burst({ x: 0.4, y: 0.5, power: 1.3 });
        case "roundEnd":
          return sfx.fanfare();
      }
    });
  }, [key]);
}

function Intro({ g }: { g: PiePublic }) {
  const rules = [
    ["🍴", "По черзі відкушуєш шматок. Усередині карта, вишенька… або петарда", "var(--color-sun)", -3],
    ["🧨", "Петарда без вогнегасника — і ти вибуваєш. З ним ховаєш її назад у пиріг", "var(--color-pink)", 2],
    ["🃏", "Перед шматком грай карти з телефона: підглянь, поцупи, передай тарілку", "var(--color-mint)", -1.5],
    ["😋", "Пронесло? Можна одразу взяти ще шматочок: до трьох, і кожен дорожчий", "var(--color-tangerine)", -2],
    ["👻", "Хто вибув, той привид: лякає їдоків і ставить, бахне чи пронесе", "var(--color-sky)", 2.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">🥧</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-sun">Пиріг із сюрпризом</h1>
        <div className="mt-2 text-2xl font-black text-cream/70">{PIE_MODE_CHIP[g.mode]}</div>
      </motion.div>
      <div className="grid max-w-7xl grid-cols-5 gap-5">
        {rules.map(([emoji, text, color, tilt], i) => (
          <motion.div
            key={i}
            initial={{ y: 80, opacity: 0, rotate: 0 }}
            animate={{ y: 0, opacity: 1, rotate: tilt }}
            transition={{ delay: 0.4 + i * 0.35, type: "spring", damping: 12 }}
            className="sticker relative p-5 text-xl font-bold text-ink"
            style={{ background: color }}
          >
            <div className="mb-3 text-6xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <div className="flex gap-4 text-2xl font-black">
        <span className="sticker-sm rotate-2 bg-cream px-4 py-2 text-ink">🏆 +1000 останньому за столом</span>
        <span className="sticker-sm -rotate-1 bg-sun px-4 py-2 text-ink">🍒 +{PIE_CHERRY_POINTS} за вишеньку</span>
        <span className="sticker-sm -rotate-2 bg-mint px-4 py-2 text-ink">🍰 +{PIE_SLICE_POINTS} за шматок</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

// ---------- Стіл ----------

/** Приблизні пропорції столу: щоб шматок дивився саме на їдока */
const ASPECT = 1.55;
const RX = 41;
const RY = 38;

function seat(i: number, n: number) {
  const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
  return { x: 50 + Math.cos(a) * RX, y: 49 + Math.sin(a) * RY, aim: Math.atan2(Math.sin(a) * RY, Math.cos(a) * RX * ASPECT) };
}

function Table({ g, byId }: { g: PiePublic; byId: ById }) {
  const n = g.order.length;
  const eater = g.bite?.by ?? g.current;
  const at = eater ? g.order.indexOf(eater) : 0;
  const aim = seat(Math.max(0, at), n).aim;
  const spins = useSpins(g);
  const danger = g.left ? g.crackers / g.left : 0;
  const boom = g.phase === "boom";
  return (
    <motion.div
      className="card relative min-h-0 overflow-hidden p-0"
      animate={boom ? { x: [0, -18, 16, -12, 9, -5, 0], y: [0, 10, -12, 8, -6, 3, 0] } : { x: 0, y: 0 }}
      transition={{ duration: 0.7 }}
      style={{
        backgroundImage:
          "radial-gradient(ellipse at center, transparent 40%, color-mix(in srgb, var(--color-night) 75%, transparent) 100%), repeating-linear-gradient(0deg, color-mix(in srgb, var(--color-buoy) 22%, transparent) 0 34px, transparent 34px 68px), repeating-linear-gradient(90deg, color-mix(in srgb, var(--color-buoy) 22%, transparent) 0 34px, transparent 34px 68px)",
      }}
      data-testid="pie-table"
    >
      <div className="absolute top-[49%] left-1/2 aspect-square h-[56%] -translate-x-1/2 -translate-y-1/2">
        <PieArt left={g.left} total={g.total} aim={aim} spins={spins} eating={g.phase === "eat"} danger={danger} />
      </div>
      {g.order.map((id, i) => {
        const p = byId.get(id);
        const s = seat(i, n);
        return (
          <div key={id} className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: `${s.x}%`, top: `${s.y}%` }}>
            <Seat g={g} p={p} id={id} />
          </div>
        );
      })}
      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
        <AnimatePresence mode="wait">
          <Center key={centerKey(g)} g={g} byId={byId} />
        </AnimatePresence>
      </div>
      {boom && (
        <motion.div
          className="pointer-events-none absolute inset-0 z-30"
          initial={{ opacity: 0.95 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.7 }}
          style={{ background: "radial-gradient(circle, #fff7d6 0%, #ffb13d 45%, #ff4d2e 100%)" }}
        />
      )}
      {g.phase === "turn" && (
        <div className="absolute right-4 bottom-4 z-20">
          <Timer timer={g.timer} serverNow={g.serverNow} size={92} sound />
        </div>
      )}
    </motion.div>
  );
}

/** Скільки разів за пиріг подіяло «Перемішати» */
function useSpins(g: PiePublic) {
  const ref = useRef({ key: "", n: 0 });
  if (g.phase === "act" && g.play?.card === "shuffle" && g.play.nopes.length % 2 === 0) {
    const key = `${g.timer?.endsAt}`;
    if (ref.current.key !== key) ref.current = { key, n: ref.current.n + 1 };
  }
  return ref.current.n;
}

function Seat({ g, p, id }: { g: PiePublic; p?: PlayerView; id: string }) {
  const out = g.out.includes(id);
  const eater = (g.bite?.by ?? g.current) === id && g.phase !== "deal";
  const hand = g.hands[id] ?? 0;
  const many = g.order.length > 6;
  const size = many ? 70 : 84;
  if (!p) return null;
  return (
    <div className="relative flex w-56 flex-col items-center" data-testid="pie-seat" data-out={out || undefined}>
      <div className="relative">
        {eater && !out && (
          <motion.div
            layoutId="pie-eater"
            className="absolute -inset-2.5 rounded-full border-[5px] border-sun shadow-[0_0_28px_var(--color-sun)]"
            transition={{ type: "spring", damping: 20, stiffness: 160 }}
          />
        )}
        <motion.div animate={out ? { y: [0, -7, 0], opacity: 0.6 } : { y: 0, opacity: 1 }} transition={out ? { repeat: Infinity, duration: 2.6 } : undefined}>
          <Avatar avatar={p.avatar} size={size} dimmed={out} offline={!p.connected} bob={!out && eater} seed={p.joinedAt} />
        </motion.div>
        {out && <span className="absolute -right-3 -bottom-1 text-4xl">👻</span>}
        {g.pepper === id && !out && (
          <motion.span animate={{ rotate: [-12, 12, -12], scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 0.7 }} className="absolute -top-4 -left-5 text-5xl">
            🌶️
          </motion.span>
        )}
        {eater && g.eatsLeft > 1 && !out && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1, rotate: 8 }} className="sticker-sm font-display absolute -top-3 -right-9 bg-buoy px-2 text-2xl font-black text-white">
            ×{g.eatsLeft}
          </motion.span>
        )}
      </div>
      <div className="sticker-sm font-display mt-2 flex max-w-52 items-center gap-2 bg-night-2 px-2.5 py-0.5 text-lg font-black">
        <span className="truncate">{p.name}</span>
        {!out && <span className="shrink-0 text-sun">🃏{hand}</span>}
        {out && g.bets.includes(id) && <span className="shrink-0">🤞</span>}
      </div>
      {out && g.betWinners.includes(id) && (g.phase === "slice" || g.phase === "boom" || g.phase === "defuse") && (
        <motion.span initial={{ y: 0, scale: 0 }} animate={{ y: -26, scale: 1 }} className="sticker-sm font-display absolute top-0 bg-mint px-2 text-lg font-black text-ink">
          +{g.phase === "slice" ? PIE_BET_SAFE : PIE_BET_BOOM}
        </motion.span>
      )}
    </div>
  );
}

// ---------- Те, що відбувається просто над пирогом ----------

function centerKey(g: PiePublic): string {
  if (g.phase === "react" || g.phase === "act") return `play-${g.play?.by}-${g.play?.card}`;
  if (g.phase === "eat" || g.phase === "slice" || g.phase === "defuse" || g.phase === "boom") return `bite-${g.bite?.n}-${g.phase === "eat" ? "wait" : "open"}`;
  return g.phase;
}

function Center({ g, byId }: { g: PiePublic; byId: ById }) {
  const pop = {
    initial: { scale: 0.3, opacity: 0, rotate: -14 },
    animate: { scale: 1, opacity: 1, rotate: 0 },
    exit: { scale: 0.7, opacity: 0, transition: { duration: 0.12 } },
    transition: { type: "spring" as const, damping: 14, stiffness: 220 },
  };
  const banner = "sticker font-display max-w-[640px] px-6 py-2 text-center text-3xl font-black";

  if (g.phase === "deal")
    return (
      <motion.div {...pop} className={`${banner} bg-sun text-ink`} data-testid="pie-deal">
        <div className="text-5xl">
          {g.round > 1 ? "Другий пиріг!" : "Пиріг на столі!"}
        </div>
        <div className="mt-1 text-2xl">
          {slicesWord(g.left)}, у них {crackersWord(g.crackers)} 🧨
        </div>
      </motion.div>
    );

  if ((g.phase === "react" || g.phase === "act") && g.play) {
    const p = g.play;
    const cancelled = p.nopes.length % 2 === 1;
    const lastNope = p.nopes[p.nopes.length - 1];
    const by = byId.get(p.by)?.name;
    const target = p.target ? byId.get(p.target)?.name : null;
    return (
      <motion.div {...pop} className="flex flex-col items-center gap-3" data-testid="pie-play">
        <div className="relative">
          <CardFace id={p.card} size="md" dim={cancelled} />
          <AnimatePresence>
            {p.nopes.map((id, i) => (
              <motion.div
                key={`${id}-${i}`}
                initial={{ x: 300, y: -120, rotate: 60, opacity: 0 }}
                animate={{ x: 78 + i * 34, y: 14 + i * 14, rotate: 10 + i * 7, opacity: 1 }}
                transition={{ type: "spring", damping: 15 }}
                className="absolute top-0 left-0"
              >
                <CardFace id="nope" size="md" />
              </motion.div>
            ))}
          </AnimatePresence>
          {g.phase === "act" && cancelled && (
            <motion.div initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1, rotate: -12 }} className="sticker font-display absolute top-1/3 -left-12 bg-buoy px-5 py-2 text-4xl font-black whitespace-nowrap text-white">
              Скасовано!
            </motion.div>
          )}
        </div>
        <div className={`${banner} ${cancelled ? "bg-buoy text-white" : "bg-cream text-ink"}`}>
          {lastNope && g.phase === "react" ? (
            <>
              ✋ {byId.get(lastNope)?.name}: «{cancelled ? "Ні!" : "А от і так!"}»
            </>
          ) : (
            <>
              {by}
              {target && <span className="opacity-70"> → {target}</span>}
            </>
          )}
          {g.phase === "react" && (
            <div className="mt-1.5 flex flex-col gap-1 text-xl opacity-90">
              Хто скаже «ні»?
              <TimerBar timer={g.timer} serverNow={g.serverNow} />
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  const b = g.bite;
  if (!b) return null;
  const who = byId.get(b.by)?.name;
  if (g.phase === "eat")
    return (
      <motion.div {...pop} className="flex flex-col items-center gap-2" data-testid="pie-eat">
        <motion.div
          animate={{ rotate: [-4, 4, -5, 5, -4], scale: [1, 1.04, 1.1, 1.16, 1.24] }}
          transition={{ duration: 2.1, ease: "easeIn" }}
          className="relative drop-shadow-[0_18px_18px_rgb(0_0_0/0.55)]"
        >
          <SliceArt size={280} />
          <span className="absolute -right-14 -bottom-4 text-8xl">{b.spoon ? "🥄" : "🍴"}</span>
          <span className="font-display text-outline absolute inset-0 flex items-center justify-center text-8xl font-black text-cream">?</span>
        </motion.div>
        <div className={`${banner} bg-night-2`}>{who} кусає…</div>
      </motion.div>
    );
  if (g.phase === "slice")
    return (
      <motion.div {...pop} className="flex flex-col items-center gap-3" data-testid="pie-slice">
        {b.what === "cherry" ? (
          <motion.span animate={{ y: [0, -26, 0], rotate: [0, 12, 0] }} transition={{ duration: 0.8 }} className="text-[11rem] leading-none">
            🍒
          </motion.span>
        ) : (
          <motion.div initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} className="sticker flex h-60 w-44 items-center justify-center bg-grape text-8xl">
            🃏
          </motion.div>
        )}
        <div className={`${banner} bg-mint text-ink`}>
          {b.what === "cherry" ? `Вишенька! +${PIE_CHERRY_POINTS}` : `Карта! +${PIE_SLICE_POINTS}`}
          {g.more > 0 && ` · нахабство +${PIE_MORE_POINTS[g.more - 1]}`}
        </div>
        {g.offer !== null && (
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5, type: "spring", damping: 10 }} className="sticker-sm bg-sun px-4 py-1 text-2xl font-black text-ink" data-testid="pie-offer">
            😋 Ще шматочок? +{g.offer}
          </motion.div>
        )}
      </motion.div>
    );
  if (g.phase === "defuse")
    return (
      <motion.div {...pop} className="flex flex-col items-center gap-3" data-testid="pie-defuse">
        <div className="relative text-[10rem] leading-none">
          🧨
          <motion.span initial={{ x: 160, rotate: 40 }} animate={{ x: 84, rotate: -14 }} className="absolute top-0 left-0">
            🧯
          </motion.span>
          {Array.from({ length: 9 }, (_, i) => (
            <motion.span
              key={i}
              className="absolute rounded-full bg-white"
              style={{ left: 40, top: 70, width: 26 + (i % 3) * 14, height: 26 + (i % 3) * 14 }}
              initial={{ scale: 0, x: 60, y: 0 }}
              animate={{ scale: [0, 1.2, 0.9], x: 40 - i * 21, y: Math.sin(i * 2) * 46, opacity: [1, 1, 0.75] }}
              transition={{ duration: 0.9, delay: 0.15 + i * 0.05 }}
            />
          ))}
        </div>
        <div className={`${banner} bg-sky text-ink`}>
          Пронесло! {who} ховає петарду назад
          <div className="mt-1.5">
            <TimerBar timer={g.timer} serverNow={g.serverNow} />
          </div>
        </div>
      </motion.div>
    );
  if (g.phase === "boom")
    return (
      <motion.div initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: [0.2, 1.5, 1], opacity: 1 }} exit={{ opacity: 0, scale: 1.4, transition: { duration: 0.2 } }} transition={{ duration: 0.5 }} className="flex flex-col items-center gap-2" data-testid="pie-boom">
        <span className="text-[14rem] leading-none">💥</span>
        <div className={`${banner} -mt-8 bg-buoy text-5xl text-white`}>{who} вибуває!</div>
      </motion.div>
    );
  return null;
}

// ---------- Бічна панель: небезпека й хроніка ----------

function Side({ g, byId }: { g: PiePublic; byId: ById }) {
  const danger = g.left ? Math.round((g.crackers / g.left) * 100) : 0;
  const color = danger >= 50 ? "var(--color-buoy)" : danger >= 25 ? "var(--color-tangerine)" : "var(--color-mint)";
  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="card flex flex-col gap-3 bg-night-2/90 p-5" data-testid="pie-danger">
        <div className="font-display text-lg font-black text-cream/70">Шанс, що бахне</div>
        <div className="flex items-end justify-between">
          <motion.div key={danger} initial={{ scale: 1.35 }} animate={{ scale: 1 }} className="font-display text-7xl leading-none font-black" style={{ color }}>
            {danger}%
          </motion.div>
          <div className="text-right text-xl leading-tight font-black">
            🥧 {g.left}
            <br />🧨 {g.crackers}
          </div>
        </div>
        <div className="h-5 overflow-hidden rounded-full border-3 border-ink bg-night">
          <motion.div className="h-full rounded-full" animate={{ width: `${danger}%`, background: color }} transition={{ duration: 0.5 }} />
        </div>
      </div>
      <div className="card flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-night-2/90 p-5" data-testid="pie-log">
        <div className="font-display text-lg font-black text-cream/70">Кухонна хроніка</div>
        {!g.log.length && <div className="text-lg font-bold text-cream/60">Поки тихо. Усі гарно поводяться.</div>}
        <AnimatePresence initial={false}>
          {[...g.log].reverse().map((l, i) => (
            <motion.div key={g.log.length - i} initial={i === 0 ? { opacity: 0, x: 40 } : false} animate={{ opacity: Math.max(0.45, 1 - i * 0.09), x: 0 }} className="text-lg leading-snug font-bold">
              <LogRow l={l} byId={byId} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function LogRow({ l, byId }: { l: PieLogItem; byId: ById }) {
  const n = (id: string | null) => (id ? (byId.get(id)?.name ?? "?") : "");
  switch (l.type) {
    case "card": {
      const c = PIE_CARDS[l.card];
      return (
        <span className={l.cancelled ? "line-through opacity-60" : ""}>
          {c.emoji} {n(l.by)}: {c.title.toLocaleLowerCase("uk")}
          {l.target && ` → ${n(l.target)}`}
        </span>
      );
    }
    case "slice":
      return (
        <span>
          {l.what === "cherry" ? "🍒" : "🍰"} {n(l.by)}: {l.what === "cherry" ? "вишенька" : "смачно"}
        </span>
      );
    case "defuse":
      return <span className="text-sky">🧯 {n(l.by)}: петарду загашено</span>;
    case "boom":
      return <span className="text-buoy">💥 {n(l.by)} вибуває</span>;
    case "boo":
      return (
        <span>
          👻 {n(l.by)}: «Бу!» → {n(l.target)}
        </span>
      );
  }
}
