import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { RapLine, RapPerformanceView, RapPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { speak, useNarration } from "../../lib/speech";
import { useMusicPlaylist } from "../../lib/music";
import { rapLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip, DoneRow, RotatingHint, Scores } from "../common";
import type { HostGameProps } from "../types";

type ById = Map<string, PlayerView>;

/** Скільки мс минуло від початку фази — за годинником сервера */
export function usePhaseClock(g: RapPublic, key: string) {
  const startLocal = useRef(0);
  const [, tick] = useState(0);
  useEffect(() => {
    const startServer = g.timer ? g.timer.endsAt - g.timer.duration : g.serverNow;
    startLocal.current = Date.now() - (g.serverNow - startServer);
    let raf = 0;
    const loop = () => {
      tick((x) => x + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return Date.now() - startLocal.current;
}

/** Номер рядка, який зараз звучить */
export function currentLine(p: RapPerformanceView, elapsed: number) {
  let i = -1;
  for (let k = 0; k < p.lineAt.length; k++) if (elapsed >= p.lineAt[k]) i = k;
  return i;
}

/** Рядок вірша: слова гравця — жовті наліпки, псевдоніми — рожеві */
export function VerseLine({ line, active = true, big }: { line: RapLine; active?: boolean; big?: boolean }) {
  return (
    <span className={big ? "leading-[1.5]" : "leading-relaxed"}>
      {line.map((s, i) =>
        s.w ? (
          <span key={i} className={`mx-0.5 inline-block -rotate-1 rounded-lg px-1.5 font-black ${s.f ? (active ? "bg-pink text-ink" : "bg-pink/40 text-ink/80") : active ? "bg-sun text-ink" : "bg-sun/40 text-ink/80"}`}>
            {s.t}
            {s.f && " 🤝"}
          </span>
        ) : s.n ? (
          <span key={i} className="font-black text-pink">
            {s.t}
          </span>
        ) : (
          <span key={i}>{s.t}</span>
        ),
      )}
    </span>
  );
}

export function RapHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<RapPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  // Хіп-хоп біти; коли гра читає вірш, біт лише трохи тихішає
  useMusicPlaylist("hiphop", g?.phase === "perform" ? 0.75 : 0.3);
  useNarration(g ? rapLine(g, byId) : null);
  if (!g) return null;
  const nick = (id: string) => g.nicks[id] ?? byId.get(id)?.name ?? "";

  return (
    <div className="flex flex-1 flex-col gap-5">
      {!["intro", "final", "roundIntro", "nick"].includes(g.phase) && (
        <div className="flex items-center gap-3">
          <Chip>
            Раунд {g.round}/{g.totalRounds}
          </Chip>
          {g.roundInfo && (
            <Chip className="bg-cream text-ink">
              {g.roundInfo.emoji} {g.roundInfo.title}
            </Chip>
          )}
          {g.multiplier > 1 && <Chip className="-rotate-3 bg-buoy text-white">🔥 Очки ×{g.multiplier}</Chip>}
          {g.performance && (
            <Chip>
              Трек {g.performance.index}/{g.performance.total}
            </Chip>
          )}
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={g.performance ? `p-${g.round}-${g.performance.index}` : `${g.phase}-${g.round}`}
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -40, scale: 0.97 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "nick" && <Nicks g={g} players={players} />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "write" && <Write g={g} players={players} nick={nick} />}
          {(g.phase === "stage" || g.phase === "perform") && g.performance && <Stage g={g} p={g.performance} byId={byId} nick={nick} />}
          {g.phase === "vote" && <Vote g={g} players={players} byId={byId} nick={nick} />}
          {g.phase === "result" && <Results g={g} byId={byId} nick={nick} />}
          {g.phase === "scores" && (
            <Scores gained={g.gained} players={players} title={g.round === g.totalRounds ? "Підсумок батлу 📊" : `Рахунок після раунду ${g.round} 📊`} />
          )}
          {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ---------- Вступ ----------

function Intro({ g }: { g: RapPublic }) {
  useEffect(() => once(`rap-intro-${g.serverNow}`, sfx.horn), [g.serverNow]);
  const rules = [
    ["🧢", "Обери реп-псевдонім з двох половинок: «MC» + «Пінопласт»", "var(--color-sun)", -3],
    ["✍️", "Впиши слова за підказками «Хто?», «Чим?», «Який?» — вони самі складуться в трек", "var(--color-pink)", 2],
    ["🎤", "Зачитай власним голосом або довір це грі", "var(--color-mint)", -1.5],
    ["🏆", "Зал голосує за найсмішніший трек", "var(--color-sky)", 2.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">🎙️</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-sun">Енімем</h1>
        <p className="mt-2 text-2xl font-bold text-cream/70">реп-батл зі слів, яких ти навіть не бачиш</p>
      </motion.div>
      <div className="grid max-w-6xl grid-cols-4 gap-6">
        {rules.map(([emoji, text, color, tilt], i) => (
          <motion.div
            key={i}
            initial={{ y: 80, opacity: 0, rotate: 0 }}
            animate={{ y: 0, opacity: 1, rotate: tilt }}
            transition={{ delay: 0.4 + i * 0.35, type: "spring", damping: 12 }}
            className="sticker relative p-5 text-xl font-bold text-ink"
            style={{ background: color }}
          >
            <span className="sticker-sm font-display absolute -top-4 -left-4 flex h-10 w-10 items-center justify-center bg-cream text-xl font-black">
              {i + 1}
            </span>
            <div className="mb-3 text-6xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <div className="flex gap-4 text-2xl font-black">
        <span className="sticker-sm rotate-2 bg-cream px-4 py-2 text-ink">🗳️ +500 за голос</span>
        <span className="sticker-sm -rotate-2 bg-buoy px-4 py-2 text-white">🎙️ +200 за живий звук</span>
        <span className="sticker-sm rotate-1 bg-grape px-4 py-2 text-cream">🥊 Другий раунд — батл, очки ×2</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

// ---------- Псевдоніми ----------

function Nicks({ g, players }: { g: RapPublic; players: PlayerView[] }) {
  const count = Object.keys(g.nicks).length;
  const prev = useRef(count);
  useEffect(() => {
    if (count > prev.current) sfx.pop();
    prev.current = count;
  }, [count]);
  return (
    <div className="flex flex-1 flex-col items-center gap-8">
      <div className="flex w-full items-center justify-between">
        <div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">Хто ти на сцені? 🧢</h2>
          <p className="mt-2 text-2xl font-bold text-cream/70">Склейте псевдонім з двох половинок на телефоні</p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={110} sound />
      </div>
      <div className="grid w-full max-w-6xl grid-cols-2 gap-5 xl:grid-cols-4">
        {players.map((p, i) => {
          const n = g.nicks[p.id];
          return (
            <motion.div
              key={p.id}
              layout
              className={`sticker flex flex-col items-center gap-2 p-5 text-center ${n ? "bg-cream text-ink" : "bg-night-2 text-cream"}`}
              style={{ rotate: `${[-2, 1.5, -1, 2][i % 4]}deg` }}
            >
              <Avatar avatar={p.avatar} size={72} seed={p.joinedAt} bob={!!n} dimmed={!n} />
              <div className="text-lg font-bold opacity-60">{p.name}</div>
              <AnimatePresence mode="wait">
                {n ? (
                  <motion.div
                    key="n"
                    initial={{ scale: 0, rotate: -15 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", damping: 8 }}
                    className="font-display text-2xl leading-tight font-black break-words text-grape"
                  >
                    {n}
                  </motion.div>
                ) : (
                  <motion.div key="w" className="font-display animate-pulse text-2xl font-black text-cream/50">
                    обирає…
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Раунд ----------

function RoundIntro({ g }: { g: RapPublic }) {
  useEffect(() => once(`rap-round-${g.round}-${g.serverNow}`, sfx.gong), [g.round, g.serverNow]);
  const r = g.roundInfo!;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 8 }} className="text-[10rem]">
        {r.emoji}
      </motion.div>
      <div className="font-display text-3xl font-black text-cream/60">
        Раунд {g.round} з {g.totalRounds}
      </div>
      <h2 className="font-display text-outline text-8xl font-black text-sun">{r.title}</h2>
      <p className="text-3xl font-bold">{r.text}</p>
    </div>
  );
}

// ---------- Пишемо ----------

const WRITE_HINTS = [
  "Пишіть перше, що спаде на думку — так смішніше",
  "Ви не бачите вірш, лише питання. У цьому вся магія",
  "Відмінок підказує питання: «Чим?» — то «холодцем», а не «холодець»",
  "Живий звук — +200 балів за сміливість",
];

function Write({ g, players, nick }: { g: RapPublic; players: PlayerView[]; nick: (id: string) => string }) {
  const actors = players.filter((p) => g.actors.includes(p.id));
  const diss = g.roundInfo?.kind === "diss";
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">Пишемо треки ✍️</h2>
          <p className="mt-2 text-2xl font-bold text-cream/70">Слова — на телефонах. Що з них вийде — дізнаємось на сцені</p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={120} sound />
      </div>
      {diss && (
        <div className="flex flex-wrap justify-center gap-4">
          {Object.entries(g.rivals).map(([a, r], i) => (
            <motion.div
              key={a}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: i * 0.15 }}
              className="sticker-sm flex items-center gap-3 bg-night-2 px-4 py-2 text-xl font-black"
            >
              <span className="text-sun">{nick(a)}</span>
              <span>🥊</span>
              <span className="text-pink">{nick(r)}</span>
            </motion.div>
          ))}
        </div>
      )}
      <RotatingHint lines={WRITE_HINTS} />
      <DoneRow done={g.done} players={actors} label="Готові:" />
    </div>
  );
}

// ---------- Сцена ----------

function Stage({ g, p, byId, nick }: { g: RapPublic; p: RapPerformanceView; byId: ById; nick: (id: string) => string }) {
  const author = byId.get(p.author);
  const performing = g.phase === "perform";
  const key = `${g.round}-${p.index}-${g.phase}`;
  const elapsed = usePhaseClock(g, key);
  const cur = performing ? currentLine(p, elapsed) : -1;

  useEffect(() => {
    if (!performing) return once(`rap-stage-${key}`, sfx.drumroll);
    if (p.mode === "tts") speak(p.say.join(" "));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-1 gap-8">
      <div className="flex w-80 shrink-0 flex-col items-center gap-4 pt-6 text-center">
        <motion.div animate={performing ? { y: [0, -10, 0], rotate: [0, -4, 4, 0] } : {}} transition={{ repeat: Infinity, duration: 0.9 }}>
          {author && <Avatar avatar={author.avatar} size={150} seed={author.joinedAt} vip={false} />}
        </motion.div>
        <div className="font-display text-outline text-4xl font-black text-pink">{nick(p.author)}</div>
        <span className={`sticker-sm px-3 py-1 text-xl font-black ${p.mode === "self" ? "bg-buoy text-white" : "bg-sky text-ink"}`}>
          {p.mode === "self" ? "🎤 Живий звук" : "🤖 Читає гра"}
        </span>
        {p.feat && (
          <span className="font-display text-2xl leading-tight font-black">
            <span className="text-cream/60">{p.rival ? "диверсія —" : "feat."}</span> <span className="text-pink">{nick(p.feat)}</span>
          </span>
        )}
        <Equalizer on={performing} />
        <Hype count={p.hype} />
      </div>

      <div className="flex flex-1 flex-col justify-center">
        <div className="font-display mb-4 text-2xl font-black text-cream/60">🎵 «{p.title}»</div>
        {performing ? (
          <div className="sticker bg-night-2 p-8 text-4xl font-bold">
            {p.lines.map((line, i) => (
              <motion.div
                key={i}
                animate={{ opacity: i === cur ? 1 : i < cur ? 0.45 : 0.25, x: i === cur ? 12 : 0, scale: i === cur ? 1.03 : 1 }}
                transition={{ duration: 0.25 }}
                className="origin-left py-1"
              >
                <VerseLine line={line} active={i <= cur} big />
              </motion.div>
            ))}
          </div>
        ) : (
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", damping: 10 }}
            className="flex flex-col items-start gap-4"
          >
            <div className="text-4xl font-bold text-cream/70">На сцену виходить…</div>
            <div className="font-display text-outline text-8xl font-black text-sun">{nick(p.author)}</div>
            {p.rival && (
              <div className="text-3xl font-bold">
                з дисом на <span className="font-black text-pink">{nick(p.rival)}</span> 🥊
              </div>
            )}
            <div className="text-2xl font-bold text-cream/60">
              {p.mode === "self" ? "Зачитує власним голосом — підтримайте оплесками!" : "Голос гри вже розминається 🤖"}
            </div>
            <div className="text-xl font-bold text-cream/50">Тисніть 🔥 на телефонах, якщо качає!</div>
          </motion.div>
        )}
        {performing && (
          <div className="mt-6">
            <TimerBar timer={g.timer} serverNow={g.serverNow} />
          </div>
        )}
      </div>
    </div>
  );
}

function Equalizer({ on }: { on: boolean }) {
  return (
    <div className="flex h-16 items-end gap-1.5">
      {Array.from({ length: 9 }, (_, i) => (
        <motion.div
          key={i}
          className="w-3 rounded-t bg-sun"
          animate={on ? { height: ["20%", `${40 + ((i * 37) % 60)}%`, "30%", "90%", "20%"] } : { height: "12%" }}
          transition={{ repeat: Infinity, duration: 0.8 + (i % 3) * 0.17, ease: "easeInOut" }}
        />
      ))}
    </div>
  );
}

/** Лічильник вогників і вогники, що злітають на кожен новий дотик */
function Hype({ count }: { count: number }) {
  const [flames, setFlames] = useState<{ id: number; x: number }[]>([]);
  const prev = useRef(count);
  const nextId = useRef(0);
  useEffect(() => {
    const add = Math.min(8, count - prev.current);
    prev.current = count;
    if (add <= 0) return;
    const born = Array.from({ length: add }, () => ({ id: nextId.current++, x: Math.random() * 220 - 110 }));
    setFlames((f) => [...f.slice(-30), ...born]);
    if (count % 10 === 0) sfx.reaction();
  }, [count]);
  return (
    <div className="relative mt-2">
      <div className="sticker-sm bg-cream px-4 py-1 text-3xl font-black text-ink">🔥 {count}</div>
      {flames.map((f) => (
        <motion.span
          key={f.id}
          className="pointer-events-none absolute top-0 left-1/2 text-4xl"
          initial={{ x: f.x, y: 0, opacity: 1, scale: 0.6 }}
          animate={{ y: -320, opacity: 0, scale: 1.4 }}
          transition={{ duration: 1.6, ease: "easeOut" }}
          onAnimationComplete={() => setFlames((all) => all.filter((x) => x.id !== f.id))}
        >
          🔥
        </motion.span>
      ))}
    </div>
  );
}

// ---------- Голосування ----------

function Vote({ g, players, byId, nick }: { g: RapPublic; players: PlayerView[]; byId: ById; nick: (id: string) => string }) {
  const actors = players.filter((p) => g.actors.includes(p.id));
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">Чий трек найсмішніший? 🗳️</h2>
          <p className="mt-2 text-2xl font-bold text-cream/70">
            {g.votesEach > 1 ? `У кожного ${g.votesEach} голоси` : "У кожного один голос"} — за себе не можна
          </p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={110} sound />
      </div>
      <div className={`grid gap-5 ${g.ballot.length <= 4 ? "grid-cols-2" : "grid-cols-2 xl:grid-cols-4"}`}>
        {g.ballot.map((b, i) => {
          const a = byId.get(b.author);
          return (
            <motion.div
              key={b.author}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1, rotate: [-1.5, 1, -0.5, 1.5][i % 4] }}
              transition={{ delay: i * 0.1 }}
              className="sticker flex flex-col gap-2 bg-cream p-4 text-ink"
            >
              <div className="flex items-center gap-2">
                {a && <Avatar avatar={a.avatar} size={44} seed={a.joinedAt} />}
                <div className="min-w-0">
                  <div className="font-display truncate text-xl font-black text-grape">{nick(b.author)}</div>
                  <div className="truncate text-sm font-bold opacity-60">
                    {b.mode === "self" ? "🎤" : "🤖"} «{b.title}»
                  </div>
                </div>
              </div>
              <div className={`font-bold ${g.ballot.length <= 4 ? "text-2xl" : "text-lg"}`}>
                <VerseLine line={b.preview} />
              </div>
            </motion.div>
          );
        })}
      </div>
      <DoneRow done={g.done} players={actors} label="Проголосували:" />
    </div>
  );
}

// ---------- Результати ----------

function Results({ g, byId, nick }: { g: RapPublic; byId: ById; nick: (id: string) => string }) {
  useEffect(
    () =>
      once(`rap-result-${g.round}`, () => {
        sfx.fanfare();
        if (g.results.some((r) => r.winner)) celebrate(1800);
      }),
    [g.round], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <div className="flex flex-1 flex-col gap-5">
      <h2 className="font-display text-outline text-6xl font-black text-sun">Хіт-парад раунду 🏆</h2>
      <div className="flex flex-col gap-3">
        {g.results.map((r, i) => {
          const a = byId.get(r.author);
          return (
            <motion.div
              key={r.author}
              initial={{ x: -80, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: (g.results.length - i) * 0.35 }}
              onAnimationComplete={() => r.winner && burst({ power: 0.6 })}
              className={`sticker flex items-center gap-4 px-5 py-3 ${r.winner ? "bg-sun text-ink" : "bg-night-2"}`}
            >
              <span className="font-display w-10 text-3xl font-black">{r.winner ? "👑" : `#${i + 1}`}</span>
              {a && <Avatar avatar={a.avatar} size={56} seed={a.joinedAt} />}
              <div className="min-w-0 flex-1">
                <div className="font-display truncate text-3xl font-black">{nick(r.author)}</div>
                <div className="truncate text-lg font-bold opacity-70">
                  «{r.title}»{r.feat && ` · 🤝 ${nick(r.feat.by)}${r.feat.points ? ` +${r.feat.points.toLocaleString("uk")}` : ""}`}
                </div>
              </div>
              <div className="flex -space-x-3">
                {r.voters.map((v) => {
                  const p = byId.get(v);
                  return p ? <Avatar key={v} avatar={p.avatar} size={40} seed={p.joinedAt} /> : null;
                })}
              </div>
              <div className="flex flex-col items-end">
                <span className="font-display text-3xl font-black">+{r.points.toLocaleString("uk")}</span>
                {r.brave > 0 && <span className="text-sm font-black">🎙️ +{r.brave} за живий звук</span>}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
