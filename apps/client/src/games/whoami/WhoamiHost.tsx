import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WHO_VERDICT_TEXT, type WhoLogItem, type WhoVerdict, type WhoVote, type WhoamiPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { whoamiLine, questionsWord } from "../narration";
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

/** Колір штампа відповіді */
export const VERDICT_COLOR: Record<WhoVerdict, string> = {
  yes: "var(--color-mint)",
  no: "var(--color-pink)",
  partly: "var(--color-sun)",
  unknown: "var(--color-sky)",
  split: "var(--color-grape)",
};

const MODE_CHIP = { stars: "🌟 Знаменитості й герої", things: "🐘 Звірі й речі", friends: "🎁 Від друзів" } as const;

export function WhoamiHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<WhoamiPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? whoamiLine(g, byId) : null);
  if (!g) return null;
  const inTurn = ["turnIntro", "ask", "answer", "answered", "judge", "reveal"].includes(g.phase);
  const guesser = g.guesser ? byId.get(g.guesser) : undefined;

  return (
    <div className="flex flex-1 flex-col gap-5" data-testid="whoami-host">
      {g.phase !== "intro" && g.phase !== "final" && (
        <div className="flex items-center gap-3">
          <Chip>{MODE_CHIP[g.mode]}</Chip>
          {inTurn && (
            <Chip>
              Хід {g.turn + 1}/{g.totalTurns}
            </Chip>
          )}
          {inTurn && g.twist && (
            <Chip className="-rotate-2 bg-buoy text-white">
              {g.twist.emoji} {g.twist.title}
            </Chip>
          )}
        </div>
      )}
      {inTurn && guesser ? (
        <div className="grid min-h-0 flex-1 grid-cols-[340px_minmax(0,1fr)_360px] gap-6">
          <Chair g={g} p={guesser} />
          <div className="flex min-h-0 flex-col">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${g.phase}-${g.turn}-${g.log.length}`}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -30 }}
                transition={{ duration: 0.25 }}
                className="flex flex-1 flex-col"
              >
                {g.phase === "turnIntro" && <TurnIntro g={g} p={guesser} />}
                {g.phase === "ask" && <Asking g={g} p={guesser} byId={byId} />}
                {g.phase === "answer" && <Question g={g} players={players} />}
                {g.phase === "answered" && <Answered g={g} byId={byId} />}
                {g.phase === "judge" && <Judge g={g} players={players} p={guesser} />}
                {g.phase === "reveal" && <Reveal g={g} p={guesser} byId={byId} />}
              </motion.div>
            </AnimatePresence>
          </div>
          <Dossier g={g} byId={byId} />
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
            {g.phase === "write" && <Write g={g} players={players} />}
            {g.phase === "scores" && <Scores gained={g.gained} players={players} title="Усі побували в кріслі 📊" />}
            {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}

function Intro({ g }: { g: WhoamiPublic }) {
  useEffect(() => once(`who-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rules = [
    ["🪑", "По черзі сідаєш у крісло. Усі бачать на телефонах, хто ти. Крім тебе", "var(--color-sun)", -3],
    ["❓", "Питай своє або бери з колоди. Зал відповідає «так», «ні» чи «частково»", "var(--color-pink)", 2],
    ["🎯", "Вгадав — бали. Що менше питань, то більше. Хибна здогадка коштує питання", "var(--color-mint)", -1.5],
    ["🃏", "Фішечки: підказки, бліц, подвійні бали й брехун у залі", "var(--color-sky)", 2.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">🎭</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-sun">Хто я?</h1>
        <div className="mt-2 text-2xl font-black text-cream/70">{MODE_CHIP[g.mode]}</div>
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
            <div className="mb-3 text-6xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <div className="flex gap-4 text-2xl font-black">
        <span className="sticker-sm rotate-2 bg-cream px-4 py-2 text-ink">🎯 до 1000 за вгадування</span>
        <span className="sticker-sm -rotate-1 bg-sun px-4 py-2 text-ink">🔮 +300 за 3 питання</span>
        <span className="sticker-sm -rotate-2 bg-mint px-4 py-2 text-ink">🤝 +100 залу, якщо вгадали</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

function Write({ g, players }: { g: WhoamiPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <div className="text-8xl">🎁</div>
      <h2 className="font-display text-outline text-7xl font-black text-sun">Загадайте персонажа для сусіда</h2>
      <p className="max-w-3xl text-3xl font-bold text-cream/80">Кому загадуєш — підказує телефон. Знаменитість, герой мультика чи вчителька фізики — головне, щоб усі знали.</p>
      <Timer timer={g.timer} serverNow={g.serverNow} size={110} sound />
      <DoneRow done={g.done} players={players.filter((p) => g.answerers.includes(p.id))} label="Загадали:" />
    </div>
  );
}

/** Ліва колонка: хто в кріслі, з карткою-знаком питання над головою */
function Chair({ g, p }: { g: WhoamiPublic; p: PlayerView }) {
  const revealed = g.phase === "reveal" && g.reveal;
  return (
    <div className="card flex flex-col items-center gap-4 bg-night-2/90 p-5 text-center" data-testid="whoami-chair">
      <div className="font-display text-lg font-black text-cream/60">У кріслі</div>
      <div className="relative mt-28">
        <motion.div
          className="sticker absolute -top-24 left-1/2 flex h-24 w-36 items-center justify-center text-ink"
          style={{ x: "-50%", background: revealed ? (g.reveal!.ok ? "var(--color-mint)" : "var(--color-pink)") : "var(--color-sun)", transformStyle: "preserve-3d" }}
          animate={revealed ? { rotateY: [0, 90, 0], rotate: [-4, 0, 3] } : { rotate: [-5, 4, -5] }}
          transition={revealed ? { duration: 0.8 } : { repeat: Infinity, duration: 3, ease: "easeInOut" }}
          data-testid="whoami-card"
        >
          {revealed ? <span className="text-6xl">{g.reveal!.emoji}</span> : <span className="font-display text-6xl font-black">?</span>}
        </motion.div>
        <Avatar avatar={p.avatar} size={150} bob />
      </div>
      <div className="font-display text-4xl font-black">{p.name}</div>
      {revealed && <div className="font-display text-3xl font-black text-sun">{g.reveal!.name}</div>}
      <div className="flex flex-wrap justify-center gap-1.5" title="Питання">
        {Array.from({ length: g.maxQuestions }, (_, i) => (
          <span
            key={i}
            className={`h-4 w-4 rounded-full border-2 border-ink ${i < g.maxQuestions - g.questionsLeft ? "bg-night-3" : "bg-sun shadow-[0_0_10px_var(--color-sun)]"}`}
          />
        ))}
      </div>
      <div className="text-lg font-bold text-cream/70">Питань лишилось: {g.questionsLeft}</div>
      {g.hints.length > 0 && (
        <div className="flex w-full flex-col gap-2">
          {g.hints.map((h, i) => (
            <motion.div key={i} initial={{ scale: 0 }} animate={{ scale: 1, rotate: i % 2 ? 2 : -2 }} className="sticker-sm bg-sky px-3 py-1.5 text-lg font-black text-ink">
              💡 {h}
            </motion.div>
          ))}
        </div>
      )}
      {(g.phase === "ask" || g.phase === "answer" || g.phase === "judge") && (
        <div className="mt-auto">
          <Timer timer={g.timer} serverNow={g.serverNow} size={90} sound />
        </div>
      )}
    </div>
  );
}

function TurnIntro({ g, p }: { g: WhoamiPublic; p: PlayerView }) {
  useEffect(() => once(`who-turn-${g.turn}-${g.serverNow}`, () => sfx.drumroll(1)), [g.turn, g.serverNow]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <h2 className="font-display text-outline text-7xl font-black text-sun">{p.name} у кріслі!</h2>
      <p className="text-4xl font-bold">Решта — дивіться на телефони, хто це. Тсс 🤫</p>
      {g.twist && (
        <motion.div
          initial={{ rotateY: 180, scale: 0.5 }}
          animate={{ rotateY: 0, scale: 1, rotate: -3 }}
          transition={{ delay: 0.6, type: "spring", damping: 10 }}
          className="sticker max-w-xl bg-buoy p-6 text-white"
          data-testid="whoami-twist"
        >
          <div className="text-7xl">{g.twist.emoji}</div>
          <div className="font-display text-4xl font-black">{g.twist.title}</div>
          <div className="mt-2 text-2xl font-bold">{g.twist.text}</div>
        </motion.div>
      )}
    </div>
  );
}

const WAIT_LINES = [
  "Питай так, щоб відповідь була «так» або «ні»",
  "Спершу широкі питання: людина? реальна? з України?",
  "Хибна здогадка коштує одне питання",
  "Підказка — мінус 150 балів, зате гордість ціла",
  "Вгадаєш за 3 питання — +300 за телепатію",
];

function Asking({ g, p, byId }: { g: WhoamiPublic; p: PlayerView; byId: ById }) {
  const last = g.log[g.log.length - 1];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      {last?.type === "guess" && !last.ok && (
        <motion.div initial={{ scale: 2, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }} className="sticker bg-pink px-8 py-4 text-ink">
          <div className="font-display text-5xl font-black">«{last.text}» — ні!</div>
        </motion.div>
      )}
      {last?.type === "accuse" && (
        <motion.div initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1, rotate: 3 }} className={`sticker px-8 py-4 text-ink ${last.ok ? "bg-mint" : "bg-pink"}`}>
          <div className="font-display text-4xl font-black">
            {last.ok ? "🤥 Брехуна викрито" : "🙅 Мимо"}: {byId.get(last.target)?.name}
          </div>
        </motion.div>
      )}
      <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} className="text-9xl">
        🤔
      </motion.div>
      <h2 className="font-display text-outline text-6xl font-black text-sun">{p.name} думає над питанням…</h2>
      <RotatingHint lines={WAIT_LINES} />
    </div>
  );
}

function Question({ g, players }: { g: WhoamiPublic; players: PlayerView[] }) {
  useEffect(() => once(`who-q-${g.turn}-${g.log.length}`, sfx.pop), [g.turn, g.log.length]);
  if (!g.current) return null;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <div className="font-display text-2xl font-black text-cream/60">{g.current.deck ? "🃏 Питання з колоди" : "✍️ Своє питання"}</div>
      <motion.div
        initial={{ scale: 0.6, rotate: -6 }}
        animate={{ scale: 1, rotate: -1.5 }}
        transition={{ type: "spring", damping: 10 }}
        className="sticker relative max-w-4xl bg-cream px-10 py-8 text-ink"
        data-testid="whoami-question"
      >
        <div className="font-display text-6xl leading-tight font-black">{g.current.text}</div>
        <span className="absolute -bottom-5 left-16 h-10 w-10 rotate-45 border-r-[var(--ui-bw)] border-b-[var(--ui-bw)] border-ink bg-cream" />
      </motion.div>
      <div className="flex gap-4 text-2xl font-black">
        {(["yes", "no", "partly"] as const).map((v) => (
          <span key={v} className="sticker-sm px-4 py-1 text-ink" style={{ background: VERDICT_COLOR[v] }}>
            {WHO_VERDICT_TEXT[v]}
          </span>
        ))}
      </div>
      <DoneRow done={g.done} players={players.filter((p) => g.answerers.includes(p.id))} label="Відповіли:" />
    </div>
  );
}

const VOTE_EMOJI: Record<WhoVote, string> = { yes: "👍", no: "👎", partly: "🤏", unknown: "🤷" };

function Answered({ g, byId }: { g: WhoamiPublic; byId: ById }) {
  const last = g.log[g.log.length - 1];
  const verdict = last?.type === "q" ? last.verdict : null;
  useEffect(() => {
    if (!verdict) return;
    once(`who-a-${g.turn}-${g.log.length}`, () => (verdict === "yes" ? sfx.ding() : verdict === "no" ? sfx.boing() : sfx.sting()));
  }, [verdict, g.turn, g.log.length]);
  if (!last || last.type !== "q") return null;
  const columns = (["yes", "no", "partly", "unknown"] as const).map((v) => [v, Object.entries(last.votes).filter(([, x]) => x === v).map(([id]) => id)] as const);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <div className="font-display max-w-4xl text-4xl font-black text-cream/80">{last.text}</div>
      <motion.div
        initial={{ scale: 3, rotate: -25, opacity: 0 }}
        animate={{ scale: 1, rotate: -8, opacity: 1 }}
        transition={{ type: "spring", damping: 9, stiffness: 200 }}
        className="sticker px-12 py-5 text-ink"
        style={{ background: VERDICT_COLOR[last.verdict] }}
        data-testid="whoami-verdict"
      >
        <div className={`font-display font-black uppercase ${last.verdict === "split" ? "text-5xl" : "text-7xl"}`}>{WHO_VERDICT_TEXT[last.verdict]}</div>
      </motion.div>
      {last.repeat && <div className="sticker-sm rotate-2 bg-buoy px-4 py-1 text-2xl font-black text-white">🔁 Це вже питали!</div>}
      <div className="flex gap-6">
        {columns
          .filter(([, ids]) => ids.length)
          .map(([v, ids]) => (
            <div key={v} className="flex flex-col items-center gap-2">
              <div className="text-4xl">{VOTE_EMOJI[v]}</div>
              <div className="flex gap-2">
                {ids.map((id, i) => {
                  const p = byId.get(id);
                  return p ? (
                    <motion.div key={id} initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.1 }}>
                      <Avatar avatar={p.avatar} size={56} />
                    </motion.div>
                  ) : null;
                })}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}

function Judge({ g, players, p }: { g: WhoamiPublic; players: PlayerView[]; p: PlayerView }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 text-center">
      <div className="text-8xl">⚖️</div>
      <h2 className="font-display text-outline text-5xl font-black text-sun">Суд залу</h2>
      <div className="sticker -rotate-1 bg-cream px-10 py-6 text-ink">
        <div className="text-2xl font-bold">{p.name} каже:</div>
        <div className="font-display text-6xl font-black">«{g.judge?.guess}»</div>
      </div>
      <p className="text-3xl font-bold">Зараховуємо? Голосуйте на телефонах</p>
      <DoneRow done={g.done} players={players.filter((x) => g.answerers.includes(x.id))} label="Вирішили:" />
    </div>
  );
}

function Reveal({ g, p, byId }: { g: WhoamiPublic; p: PlayerView; byId: ById }) {
  const r = g.reveal;
  useEffect(() => {
    if (!r) return;
    once(`who-reveal-${g.turn}`, () => {
      if (r.ok) {
        sfx.fanfare();
        r.questions <= 3 ? celebrate() : burst();
      } else sfx.sting();
    });
  }, [r, g.turn]);
  if (!r) return null;
  const title = r.skipped ? "Хід пропущено" : r.ok ? (r.questions <= 3 ? "Телепатія! 🔮" : "Вгадано! 🎉") : r.gaveUp ? "Здача 🏳️" : "Не вгадано 😵";
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center" data-testid="whoami-reveal">
      <div className="font-display text-4xl font-black text-cream/70">{title}</div>
      <motion.div
        initial={{ rotateY: 180, scale: 0.4 }}
        animate={{ rotateY: 0, scale: 1, rotate: -2 }}
        transition={{ type: "spring", damping: 11 }}
        className="sticker flex flex-col items-center gap-2 px-14 py-8 text-ink"
        style={{ background: r.ok ? "var(--color-mint)" : "var(--color-pink)" }}
      >
        <div className="text-9xl">{r.emoji}</div>
        <div className="font-display text-6xl font-black">{r.name}</div>
        {r.author && <div className="text-2xl font-bold">загадка від {byId.get(r.author)?.name}</div>}
      </motion.div>
      {!r.skipped && (
        <div className="text-3xl font-bold">
          {p.name}: {questionsWord(r.questions)}
          {r.points > 0 && <span className="text-sun"> · +{r.points.toLocaleString("uk")}</span>}
        </div>
      )}
      {r.liar && (
        <div className="sticker-sm rotate-1 bg-grape px-5 py-2 text-2xl font-black text-cream">
          🤥 Брехун: {byId.get(r.liar)?.name} {r.liarCaught ? "— викрито!" : "— ніхто не помітив"}
        </div>
      )}
    </div>
  );
}

/** Права колонка: усе, що вже відомо про персонажа */
function Dossier({ g, byId }: { g: WhoamiPublic; byId: ById }) {
  const items = g.log;
  const from = Math.max(0, items.length - 11);
  return (
    <div className="card flex min-h-0 flex-col gap-2 bg-night-2/90 p-4" data-testid="whoami-dossier">
      <div className="font-display text-2xl font-black">🗂️ Досьє</div>
      {items.length === 0 && <div className="mt-6 text-center text-lg font-bold text-cream/50">Поки нічого не відомо</div>}
      <div className="flex min-h-0 flex-col gap-1.5 overflow-hidden">
        <AnimatePresence initial={false}>
          {items.slice(from).map((l, i) => (
            <motion.div key={`${g.turn}-${from + i}`} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} layout>
              <LogRow l={l} byId={byId} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function LogRow({ l, byId }: { l: WhoLogItem; byId: ById }) {
  if (l.type === "q")
    return (
      <div className="flex items-center gap-2 rounded-xl bg-night-3 px-3 py-1.5">
        <span className="flex-1 text-left text-base leading-tight font-bold">{l.text}</span>
        <span className="sticker-sm shrink-0 px-2 text-sm font-black whitespace-nowrap text-ink" style={{ background: VERDICT_COLOR[l.verdict] }}>
          {WHO_VERDICT_TEXT[l.verdict]}
        </span>
      </div>
    );
  if (l.type === "guess")
    return (
      <div className={`rounded-xl px-3 py-1.5 text-left text-base font-black text-ink ${l.ok ? "bg-mint" : "bg-pink"}`}>
        🎯 «{l.text}» — {l.ok ? "так!" : "ні"}
      </div>
    );
  if (l.type === "hint") return <div className="rounded-xl bg-sky px-3 py-1.5 text-left text-base font-black text-ink">💡 {l.text}</div>;
  if (l.type === "accuse")
    return (
      <div className="rounded-xl bg-grape px-3 py-1.5 text-left text-base font-black text-cream">
        🤥 {byId.get(l.target)?.name}? — {l.ok ? "викрито" : "мимо"}
      </div>
    );
  return <div className="rounded-xl bg-night-3 px-3 py-1.5 text-left text-base font-bold text-cream/50">⌛ Мовчання — питання згоріло</div>;
}
