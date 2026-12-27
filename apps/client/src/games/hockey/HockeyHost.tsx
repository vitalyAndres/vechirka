import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HOCKEY_BONUSES, RINK, type HockeyPublic, type HockeySide } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { hockeyLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { Backdrop, StageFit } from "../../components/StageFit";
import { TvStage } from "../../components/TvStage";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { RinkCanvas, SIDE_COLOR } from "./Rink";
import { paintArena } from "./backdrop";

const RATIO = (RINK.w + 140) / (RINK.h + 140);

export function HockeyHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<HockeyPublic>(state);
  useNarration(g ? hockeyLine(g, new Map(players.map((p) => [p.id, p]))) : null);
  const byId = new Map(players.map((p) => [p.id, p]));
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;

  const m = g.match;
  const left = m ? byId.get(m.left) : undefined;
  const right = m ? byId.get(m.right) : undefined;
  const dim = g.phase !== "play" && g.phase !== "goal";

  return (
    <TvStage name="hockey" scene={<Backdrop paint={paintArena} />} data-testid="hockey" data-phase={g.phase}>
      {g.phase !== "intro" && (
        <>
          <Clock g={g} />
          <Side p={left} side="left" score={m?.score[0]} champion={m?.champion} streak={m?.streak} />
          <Side p={right} side="right" score={m?.score[1]} champion={m?.champion} streak={m?.streak} />
          <QueueBar g={g} byId={byId} />
        </>
      )}
      <div className="absolute inset-x-[206px] top-[74px] bottom-[62px]">
      <StageFit ratio={RATIO}>
        <RinkCanvas room={room} leftAvatar={left?.avatar ?? null} rightAvatar={right?.avatar ?? null} dim={dim} />
        <BonusToast g={g} byId={byId} />
        <AnimatePresence mode="wait">
          <motion.div
            key={`${g.phase}-${m?.number}-${m?.score.join(":")}`}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-8"
          >
            {g.phase === "intro" && <Intro g={g} />}
            {g.phase === "matchIntro" && left && right && <Versus g={g} left={left} right={right} />}
            {g.phase === "goal" && <GoalFlash g={g} byId={byId} />}
            {g.phase === "paused" && <Paused who={byId.get(g.waitingFor ?? "")} g={g} />}
            {g.phase === "matchEnd" && <MatchEnd g={g} byId={byId} />}
          </motion.div>
        </AnimatePresence>
      </StageFit>
      </div>
    </TvStage>
  );
}

function useHostSounds(g: HockeyPublic | null) {
  const prev = useRef<string>("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.match?.number}-${g.match?.score.join(":")}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "goal" || (g.phase === "matchEnd" && !g.forfeit)) {
      sfx.horn();
      const side = g.lastGoal?.side;
      burst({ x: side === "left" ? 0.85 : 0.15, y: 0.5, power: 1.2 });
    }
    if (g.phase === "matchEnd") setTimeout(() => celebrate(1500), 600);
    if (g.phase === "matchIntro") sfx.whoosh();
  }, [g]);
}

/** Годинник матчу: тікає лише під час гри */
function MatchClock({ g }: { g: HockeyPublic }) {
  const [, tick] = useState(0);
  const base = useRef({ at: performance.now(), left: g.clockLeft });
  useEffect(() => {
    base.current = { at: performance.now(), left: g.clockLeft };
  }, [g.clockLeft, g.serverNow]);
  const running = g.phase === "play" && !g.match?.goldenGoal;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [running]);
  if (g.match?.goldenGoal)
    return (
      <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1 }} className="font-display text-3xl font-black text-sun">
        ⚡ Золотий гол
      </motion.div>
    );
  const left = Math.max(0, base.current.left - (running ? performance.now() - base.current.at : 0));
  const s = Math.ceil(left / 1000);
  return (
    <div className={`font-display text-5xl font-black tabular-nums ${s <= 10 && running ? "text-buoy" : ""}`}>
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </div>
  );
}

/** Табло над полем */
function Clock({ g }: { g: HockeyPublic }) {
  const m = g.match;
  if (!m) return null;
  return (
    <div className="absolute inset-x-0 top-1 flex justify-center">
      <div className="tv-plate flex items-center gap-4 !px-5 !py-2">
        <Chip>
          Матч {m.number}/{m.total}
        </Chip>
        <MatchClock g={g} />
        <Chip>до {m.target} голів</Chip>
      </div>
    </div>
  );
}

/** Гравець збоку від поля, на своїй трибуні */
function Side({ p, side, score, champion, streak }: { p?: PlayerView; side: HockeySide; score?: number; champion?: string | null; streak?: number }) {
  if (!p) return null;
  const isChamp = champion === p.id;
  return (
    <div className={`tv-plate absolute top-[74px] flex w-[186px] flex-col items-center gap-2 text-center ${side === "left" ? "left-3.5" : "right-3.5"}`} style={{ borderTop: `8px solid ${SIDE_COLOR[side]}` }}>
      <div className="relative mt-1">
        <Avatar avatar={p.avatar} size={84} offline={!p.connected} />
        {isChamp && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-3xl">👑</span>}
      </div>
      <div className="font-display line-clamp-2 w-full text-lg leading-tight font-black break-words">{p.name}</div>
      <motion.div
        key={score}
        initial={{ scale: 1.6 }}
        animate={{ scale: 1 }}
        className="sticker font-display grid h-24 w-24 shrink-0 place-items-center text-6xl font-black text-ink"
        style={{ background: SIDE_COLOR[side] }}
      >
        {score ?? 0}
      </motion.div>
      {isChamp && !!streak && <div className="text-base leading-tight font-bold text-sun">Перемог поспіль: {streak}</div>}
    </div>
  );
}

function QueueBar({ g, byId }: { g: HockeyPublic; byId: Map<string, PlayerView> }) {
  if (!g.queue.length) return null;
  return (
    <div className="tv-plate absolute bottom-2 left-3.5 flex items-center gap-2 !px-3 !py-1.5">
      <span className="font-display text-base font-black text-cream/75">Далі:</span>
      {g.queue.map((id, i) => {
        const p = byId.get(id);
        if (!p) return null;
        return (
          <motion.span
            layout
            key={id}
            className={`sticker-sm flex items-center gap-2 py-1 pr-3 pl-1 font-bold ${i === 0 ? "bg-sun text-ink" : "bg-night-2"}`}
          >
            <Avatar avatar={p.avatar} size={30} offline={!p.connected} />
            {p.name}
          </motion.span>
        );
      })}
    </div>
  );
}

/** Щойно підібраний бонус — коротка плашка вгорі поля */
function BonusToast({ g, byId }: { g: HockeyPublic; byId: Map<string, PlayerView> }) {
  const [shown, setShown] = useState<HockeyPublic["bonus"]>(null);
  const seen = useRef(g.bonus?.n ?? 0);
  useEffect(() => {
    if (!g.bonus || g.bonus.n <= seen.current) return;
    seen.current = g.bonus.n;
    setShown(g.bonus);
    const id = setTimeout(() => setShown(null), 2200);
    return () => clearTimeout(id);
  }, [g.bonus?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const b = shown && HOCKEY_BONUSES[shown.kind];
  return (
    <div className="pointer-events-none absolute inset-x-0 top-4 z-10 flex justify-center">
      <AnimatePresence>
        {b && g.phase === "play" && (
          <motion.div
            key={shown.n}
            initial={{ y: -60, opacity: 0, scale: 0.7 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -40, opacity: 0 }}
            className="sticker px-5 py-2 text-2xl font-black text-ink"
            style={{ background: b.color }}
            data-testid="hockey-bonus"
          >
            {b.emoji} {b.title}! {byId.get(shown.by)?.name}: {b.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card max-w-3xl p-8 text-center ${className}`}>{children}</div>;
}

function Intro({ g }: { g: HockeyPublic }) {
  const duo = g.queue.length <= 2 && !g.match;
  return (
    <Card>
      <div className="mb-2 text-7xl">🏒</div>
      <h1 className="font-display text-outline mb-5 text-5xl font-black text-sun">Аерохокей</h1>
      <ul className="flex flex-col gap-3 text-left text-xl font-bold">
        <li>👆 Керуй битою з телефона: веди пальцем по полю або 📱 нахиляй телефон, як тацю з кулькою.</li>
        <li>🦍 Проведи шайбу крізь бонус на льоду — він твій: велетенська бита, мур у воротах, мороз чи вогняна шайба.</li>
        <li>🥅 Заганяй шайбу у ворота суперника. Матч — до {duo ? 5 : 3} голів або поки не скінчиться час.</li>
        {duo ? (
          <li>🔁 Три матчі. Перемога поспіль приносить бонус!</li>
        ) : (
          <li>👑 Цар гори: переможець лишається на полі, наступний з черги кидає виклик. Серія перемог — бонус!</li>
        )}
      </ul>
    </Card>
  );
}

function Versus({ g, left, right }: { g: HockeyPublic; left: PlayerView; right: PlayerView }) {
  const left3 = useSecondsLeft(g);
  const resumed = g.match!.score[0] + g.match!.score[1] > 0;
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex items-center gap-8">
        {[left, right].flatMap((p, i) => [
          i === 1 && (
            <motion.div key="vs" initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.25 }} className="font-display text-outline text-7xl font-black text-sun">
              VS
            </motion.div>
          ),
          <motion.div
            key={p.id}
            initial={{ x: i ? 200 : -200, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 16 }}
            className="flex flex-col items-center gap-2"
          >
            <Avatar avatar={p.avatar} size={120} />
            <span className="sticker-sm font-display bg-night-2 px-4 py-1 text-2xl font-black" style={{ color: i ? "#8cc8ff" : "#ff9a94" }}>
              {p.name}
            </span>
          </motion.div>,
        ])}
      </div>
      {left3 > 0 && left3 <= 3 ? (
        <motion.div key={left3} initial={{ scale: 2.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-outline text-9xl font-black">
          {left3}
        </motion.div>
      ) : (
        <div className="sticker-sm bg-night-2 px-5 py-2 text-xl font-bold">
          {resumed ? "Продовжуємо!" : g.match!.champion ? "👑 Чемпіон проти претендента" : "📱 Беріть телефони — біти вже рухаються"}
        </div>
      )}
    </div>
  );
}

function useSecondsLeft(g: HockeyPublic) {
  const [, tick] = useState(0);
  const offset = useRef(0);
  useEffect(() => {
    offset.current = g.serverNow - Date.now();
  }, [g.serverNow]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  const s = g.timer ? Math.ceil((g.timer.endsAt - (Date.now() + offset.current)) / 1000) : 0;
  const prev = useRef(s);
  useEffect(() => {
    if (s !== prev.current && s > 0 && s <= 3) sfx.tickUrgent();
    prev.current = s;
  }, [s]);
  return s;
}

function GoalFlash({ g, byId }: { g: HockeyPublic; byId: Map<string, PlayerView> }) {
  const goal = g.lastGoal;
  if (!goal) return null;
  const scorer = goal.scorer ? byId.get(goal.scorer) : null;
  const against = byId.get(goal.against);
  return (
    <motion.div
      initial={{ scale: 0.3, rotate: -8 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 12 }}
      className="flex flex-col items-center gap-3"
    >
      <div className="font-display text-outline text-[9rem] leading-none font-black" style={{ color: SIDE_COLOR[goal.side] }}>
        ГОЛ!
      </div>
      <div className="sticker bg-cream px-6 py-3 text-2xl font-black text-ink">
        {goal.own ? `🙃 Автогол від ${against?.name ?? "…"}` : `🎯 ${scorer?.name ?? "…"} · +100`}
      </div>
    </motion.div>
  );
}

function Paused({ who, g }: { who?: PlayerView; g: HockeyPublic }) {
  const s = useSecondsLeft(g);
  return (
    <Card>
      <div className="mb-3 text-7xl">📵</div>
      <h2 className="font-display mb-2 text-4xl font-black">Пауза</h2>
      <p className="text-xl font-bold text-cream/80">
        У {who?.name ?? "гравця"} обірвався зв'язок. Чекаємо ще {Math.max(0, s)} с — потім технічна поразка.
      </p>
    </Card>
  );
}

function MatchEnd({ g, byId }: { g: HockeyPublic; byId: Map<string, PlayerView> }) {
  const w = byId.get(g.winner ?? "");
  const m = g.match!;
  const last = m.number >= m.total;
  const next = byId.get(g.queue[0] ?? "");
  const streak = m.champion === g.winner ? m.streak + 1 : 1;
  return (
    <Card className="flex flex-col items-center gap-3">
      <div className="text-6xl">🏆</div>
      {w && <Avatar avatar={w.avatar} size={110} bob />}
      <h2 className="font-display text-outline text-5xl font-black text-sun">{w?.name} перемагає!</h2>
      <div className="font-display text-3xl font-black">
        {m.score[0]} : {m.score[1]}
        {g.forfeit && <span className="ml-3 text-xl text-cream/60">(технічна перемога)</span>}
      </div>
      {streak > 1 && <Chip className="bg-buoy text-white">🔥 {streak} перемог поспіль · бонус!</Chip>}
      <p className="text-xl font-bold text-cream/70">
        {last ? "Це був останній матч — рахуємо бали…" : next ? `Наступний претендент: ${next.name}` : "Реванш!"}
      </p>
    </Card>
  );
}
