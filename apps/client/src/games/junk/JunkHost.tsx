import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { JK_KINDS, JK_TASKS, JK_TIERS, JUNK, jkIcon, jkLevel, type JkKind, type JkPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { junkLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { colorOf } from "./draw";
import { JunkScene, useLatestFrame } from "./Scene";

const BELOW = 112;
const RATIO = JUNK.w / JUNK.h;

export function JunkHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<JkPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? junkLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <TopBar g={g} />
      <FitBox
        footer={(w) => (
          <div className="flex flex-wrap justify-center gap-2" style={{ width: w }}>
            {g.order.map((id) => (
              <PlayerCard key={id} g={g} id={id} p={byId.get(id)} />
            ))}
          </div>
        )}
      >
        <JunkScene room={room} g={g} />
        {g.phase === "sim" && <SimStatus g={g} />}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${g.phase}-${g.round}-${g.attempt}`}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
          >
            {g.phase === "intro" && <Intro />}
            {g.phase === "level" && <LevelCard g={g} />}
            {g.phase === "build" && <BuildBanner g={g} />}
            {g.phase === "result" && <Result g={g} byId={byId} />}
            {g.phase === "over" && <Over g={g} />}
          </motion.div>
        </AnimatePresence>
      </FitBox>
    </div>
  );
}

function TopBar({ g }: { g: JkPublic }) {
  return (
    <div className="flex items-center gap-4">
      <h1 className="font-display text-outline text-4xl font-black text-sun">🏗️ Збудуй з мотлоху</h1>
      {g.phase !== "intro" && g.phase !== "over" && (
        <>
          <Chip>
            {tierOf(g).emoji} Раунд {g.round + 1}/{g.rounds} · {jkIcon(g.level)} {g.level.title}
          </Chip>
          {g.attempt > 1 && <Chip className="bg-tangerine text-ink">🔧 Друга спроба</Chip>}
        </>
      )}
      <div className="ml-auto">{g.phase === "build" && <Timer timer={g.timer} serverNow={g.serverNow} size={68} sound />}</div>
    </div>
  );
}

function FitBox({ children, footer }: { children: ReactNode; footer: (w: number) => ReactNode }) {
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
    <div ref={outer} className="flex flex-col items-center gap-2">
      <div className="sticker relative overflow-hidden !rounded-2xl" style={{ width: size.w, height: size.h }}>
        {children}
      </div>
      {footer(size.w)}
    </div>
  );
}

function PlayerCard({ g, id, p }: { g: JkPublic; id: string; p?: PlayerView }) {
  const color = colorOf(g.order, id);
  const h = g.hands[id];
  const building = g.phase === "build";
  return (
    <motion.div
      animate={{ opacity: p?.connected === false ? 0.5 : 1 }}
      className="sticker-sm flex items-center gap-2 bg-night-2 py-1 pr-3 pl-1"
      style={{ borderBottom: `6px solid ${color}` }}
    >
      {p && <Avatar avatar={p.avatar} size={40} offline={!p.connected} />}
      <div className="leading-tight">
        <div className="font-display text-xl font-black" style={{ color }}>
          {p?.name ?? "?"}
        </div>
        {h && (building || g.phase === "level") && (
          <div className="text-sm font-bold text-cream/80">
            🧰 {h.left} з {h.total} {building && h.ready && <span className="text-lime">· ✅ готово</span>}
          </div>
        )}
        {h && g.phase === "sim" && <div className="text-sm font-bold text-cream/80">{h.tape ? "🩹 скотч напоготові" : "🩹 вже обмотано"}</div>}
      </div>
    </motion.div>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card max-w-4xl p-7 text-center ${className}`}>{children}</div>;
}

function Intro() {
  return (
    <Card>
      <div className="mb-1 text-6xl">🏗️</div>
      <h2 className="font-display text-outline mb-4 text-5xl font-black text-sun">Збудуй міст / вежу з мотлоху</h2>
      <ul className="flex flex-col gap-2.5 text-left text-xl font-bold">
        <li>📱 Усі будують одночасно: у кожного на телефоні свій набір мотлоху.</li>
        <li>
          {(Object.keys(JK_KINDS) as JkKind[]).map((k) => JK_KINDS[k].emoji).join(" ")} Балки, пружини, ящики, шини, вентилятори й кульки з гелієм.
          Кінці балок прилипають до болтів і одна до одної.
        </li>
        <li>🌉 Міст має провезти візок з А в Б. 🗼 Вежа — утримати сейф над лінією {JUNK.hold} секунд.</li>
        <li>🩹 Під час перевірки не сиди склавши руки: у кожного є скотч — обмотай вузол, що ось-ось трісне.</li>
        <li>🔧 Розвалилося? Буде друга спроба: конструкція лишається, а деталей додається.</li>
        <li>🔺 Підказка: трикутники — найміцніші!</li>
      </ul>
    </Card>
  );
}

function LevelCard({ g }: { g: JkPublic }) {
  const repair = g.attempt > 1;
  return (
    <Card className="flex flex-col items-center gap-3">
      <div className="text-7xl">{repair ? "🔧" : jkIcon(g.level)}</div>
      <div className="font-display text-2xl font-black text-cream/70">
        {repair ? "Друга спроба" : `Раунд ${g.round + 1} з ${g.rounds} · ${tierOf(g).emoji} ${tierOf(g).title} · ${JK_TASKS[g.level.kind].title}`}
      </div>
      <h2 className="font-display text-outline text-6xl font-black text-sun">{g.level.title}</h2>
      <p className="max-w-2xl text-2xl font-bold">{repair ? "Конструкція лишається. У кожного ще кілька деталей — латайте слабкі місця!" : g.level.hint}</p>
    </Card>
  );
}

function BuildBanner({ g }: { g: JkPublic }) {
  const left = Object.values(g.hands).reduce((s, h) => s + h.left, 0);
  return (
    <div className="absolute top-3 left-1/2 -translate-x-1/2">
      <div className="sticker whitespace-nowrap bg-sun px-5 py-2 font-display text-2xl font-black text-ink">
        🔨 Будуємо з телефонів! У руках: {left} · на полі: {g.items.length}
      </div>
    </div>
  );
}

function tierOf(g: JkPublic) {
  return JK_TIERS.find((t) => t.id === g.level.tier) ?? JK_TIERS[0];
}

function SimStatus({ g }: { g: JkPublic }) {
  const f = useLatestFrame(g.round * 10 + g.attempt);
  if (!f) return null;
  if (g.level.kind === "shelter")
    return (
      <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2">
        <div className="sticker bg-night-2 px-6 py-2 text-center font-display text-3xl font-black">
          {f.p > 0 ? `🪨 Ще каменів: ${f.p}` : "🥚 Останні камені…"}
        </div>
      </div>
    );
  if (g.level.kind === "bridge" || g.level.kind === "deliver")
    return (
      <div className="pointer-events-none absolute top-3 left-1/2 w-[40%] -translate-x-1/2">
        <div className="sticker bg-night-2 p-2">
          <div className="mb-1 text-center font-display text-xl font-black">{g.level.kind === "bridge" ? `🚚 А → Б: ${f.p}%` : `🏀 До лунки: ${f.p}%`}</div>
          <div className="h-4 overflow-hidden rounded-full bg-night-3">
            <div className="h-full w-full origin-left rounded-full bg-lime" style={{ transform: `scaleX(${f.p / 100})` }} />
          </div>
        </div>
      </div>
    );
  return (
    <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2">
      <div className="sticker bg-night-2 px-6 py-2 text-center font-display text-3xl font-black">
        {f.p < 0 ? "🔒 Сейф падає…" : `⏱️ Тримаємо: ${(f.p / 10).toFixed(1)} с`}
      </div>
    </div>
  );
}

const REASON: Record<string, string> = {
  goal: "Візок доїхав до Б!",
  held: `Сейф протримався ${JUNK.hold} секунд!`,
  fell: "Візок полетів у прірву!",
  dropped: "Сейф упав нижче лінії!",
  stuck: "Візок застряг на півдорозі.",
  time: "Час вийшов.",
  sheltered: "Жоден камінь не влучив — яйця цілі!",
  hit: "Камінь влучив у кошик — яєчня!",
  scored: "М'яч у лунці!",
  lost: "М'яч проскочив повз лунку.",
};

function Result({ g, byId }: { g: JkPublic; byId: Map<string, PlayerView> }) {
  const o = g.outcome;
  if (!o) return null;
  const weak = o.weak ? byId.get(o.weak) : null;
  const retry = !o.ok && g.attempt < g.attempts;
  return (
    <motion.div initial={{ y: -40 }} animate={{ y: 0 }} className="mt-2 mb-auto">
      <div className={`sticker flex flex-col items-center gap-1 px-8 py-4 text-center ${o.ok ? "bg-lime text-ink" : "bg-buoy text-white"}`}>
        <div className="font-display text-4xl font-black">{o.ok ? "🎉 Тріумф!" : "💥 Епічний провал!"}</div>
        <div className="text-2xl font-bold">{REASON[o.reason]}</div>
        {!o.ok && o.progress > 0 && <div className="text-xl font-bold">Прогрес: {Math.round(o.progress * 100)}%</div>}
        {weak && <div className="text-xl font-bold">🧨 Перша тріщина — у вузлі: {weak.name}</div>}
        {retry && <div className="font-display text-2xl font-black">🔧 Зараз буде друга спроба!</div>}
      </div>
    </motion.div>
  );
}

function Over({ g }: { g: JkPublic }) {
  const ok = g.history.filter((h) => h.ok).length;
  return (
    <Card className="flex flex-col items-center gap-4">
      <div className="text-6xl">🏁</div>
      <h2 className="font-display text-outline text-5xl font-black text-sun">
        Вдалих конструкцій: {ok} з {g.rounds}
      </h2>
      <div className="flex flex-col gap-2">
        {g.history.map((h, i) => {
          const lvl = jkLevel(h.level);
          const tier = JK_TIERS.find((t) => t.id === lvl?.tier);
          return (
            <div key={i} className={`sticker-sm flex items-center gap-3 px-4 py-2 ${h.ok ? "bg-lime text-ink" : "bg-night-2"}`}>
              <span className="text-2xl">{tier?.emoji}</span>
              <span className="text-3xl">{lvl ? jkIcon(lvl) : ""}</span>
              <span className="font-display w-72 text-left text-2xl font-black">{lvl?.title}</span>
              <span className="font-display text-2xl font-black">{h.ok ? "✅ встояло" : `💥 ${Math.round(h.progress * 100)}%`}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function useHostSounds(g: JkPublic | null) {
  const prev = useRef("");
  const count = useRef(0);
  useEffect(() => {
    if (!g) return;
    if (g.phase === "build" && g.items.length > count.current) sfx.clank();
    count.current = g.items.length;
    const key = `${g.phase}-${g.round}-${g.attempt}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "level") sfx.gong();
    if (g.phase === "sim") sfx.whoosh();
    if (g.phase === "result" && g.outcome && !g.outcome.ok) sfx.boom();
    if (g.phase === "over") {
      sfx.fanfare();
      burst({ x: 0.5, y: 0.3, power: 1.2 });
      setTimeout(() => celebrate(1500), 500);
    }
  }, [g]);
}
