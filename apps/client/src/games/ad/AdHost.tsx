import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AD_CLIENT_POINTS, AD_SHOW, adShowPlan, adSpeech, adSyllables, getAdMusic, getAdVoice, type AdMusicId, type AdPublic, type AdResult, type AdView } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { speak, useNarration } from "../../lib/speech";
import { useMusicHold } from "../../lib/music";
import { jingleSyllableTimes, playJingle } from "../../lib/jingle";
import { adLine } from "../narration";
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

/** Фон ролика під стиль музики */
const BACKDROPS: Record<AdMusicId, string> = {
  pop: "linear-gradient(135deg,#ff5fa2,#ffb347 55%,#ffe066)",
  drama: "radial-gradient(circle at 50% 30%,#5b3a1a,#1a0f08 70%)",
  tv90: "linear-gradient(160deg,#2a5bd7,#7b2ff7 50%,#ff2fb9)",
  folk: "linear-gradient(180deg,#fff4d6,#ffd36b 60%,#e04a2b)",
  metal: "radial-gradient(circle at 50% 60%,#7a0000,#0b0b0b 70%)",
  lullaby: "linear-gradient(180deg,#b9d7ff,#e7d6ff 60%,#ffe3f1)",
  techno: "linear-gradient(135deg,#00e1ff,#1a1a6e 50%,#ff00c8)",
  jazz: "linear-gradient(160deg,#18324a,#2c5f6e 55%,#d6a85c)",
};
/** На світлих фонах текст темний */
const LIGHT: AdMusicId[] = ["pop", "folk", "lullaby"];

export function AdHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<AdPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? adLine(g, byId) : null);
  useMusicHold(g?.phase === "show");
  if (!g) return null;

  return (
    <div className="flex flex-1 flex-col gap-5">
      {!["intro", "final", "roundIntro", "show"].includes(g.phase) && (
        <div className="flex items-center gap-3">
          <Chip>
            Раунд {g.round}/{g.totalRounds}
          </Chip>
          {g.multiplier > 1 && <Chip className="-rotate-3 bg-buoy text-white">🔥 Очки ×{g.multiplier}</Chip>}
        </div>
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${g.phase}-${g.round}-${g.phase === "show" ? g.showIndex : ""}`}
          initial={{ opacity: 0, y: 40, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -40, scale: 0.97 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "invent" && <Invent g={g} players={players} />}
          {g.phase === "write" && <Write g={g} players={players} />}
          {g.phase === "show" && <Show g={g} />}
          {g.phase === "vote" && <Vote g={g} players={players} />}
          {g.phase === "result" && <Result g={g} byId={byId} />}
          {g.phase === "scores" && <Scores gained={g.gained} players={players} title={`Рахунок після раунду ${g.round} 📊`} />}
          {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Intro({ g }: { g: AdPublic }) {
  useEffect(() => once(`ad-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const rules = [
    ["📋", "Бриф: безглуздий продукт для ще безглуздішої аудиторії", "var(--color-sun)", -3],
    ["✍️", "Слоган і дрібний шрифт — від тебе. Музика, голос і талісман — на вибір", "var(--color-pink)", 2],
    ["📺", "Рекламна пауза: джингл складається на ходу, диктор читає ролик", "var(--color-mint)", -1.5],
    ["🗳️", "Голосуйте за найкращий ролик (за свій не можна)", "var(--color-sky)", 2.5],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">📺</div>
        <h1 className="font-display text-outline mt-2 text-8xl font-black text-sun">Абсурдна реклама</h1>
        <div className="mt-3 text-3xl font-bold text-cream/70">«Бетонні вафлі для пенсіонерів-екстремалів»</div>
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
        <span className="sticker-sm -rotate-1 bg-sun px-4 py-2 text-ink">🗳️ +500 за голос</span>
        <span className="sticker-sm rotate-2 bg-buoy px-4 py-2 text-white">🏆 +300 найкращому ролику</span>
        <span className="sticker-sm rotate-1 bg-grape px-4 py-2 text-cream">🔥 Раунд 2 — ×2</span>
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

function RoundIntro({ g }: { g: AdPublic }) {
  useEffect(() => once(`ad-round-${g.round}-${g.serverNow}`, sfx.whoosh), [g.round, g.serverNow]);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <div className="font-display text-3xl font-black text-cream/60">
        Раунд {g.round} з {g.totalRounds}
        {g.multiplier > 1 ? ` · очки ×${g.multiplier}` : ""}
      </div>
      <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 8 }} className="text-[9rem]">
        📋
      </motion.div>
      <h2 className="font-display text-outline text-7xl font-black text-sun">Замовники вже чекають!</h2>
      <p className="text-3xl font-bold">Брифи — на телефонах</p>
    </div>
  );
}

const WRITE_HINTS = [
  "Пишіть серйозно, як справжні маркетологи, — так смішніше",
  "Дрібний шрифт диктор прочитає скоромовкою. Користуйтеся",
  "Музику можна послухати на телефоні, перш ніж вибрати",
  "Бриф не подобається? Раз за раунд можна взяти інший 🎲",
  "Хто не встигне — ролик зробить гра. Нудний",
];

/** Раунд «Замовники — ви»: конвеєр, з якого з'їжджають коробки з невідомо чим */
function Invent({ g, players }: { g: AdPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-start justify-between gap-6">
        <div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">Замовники — ви!</h2>
          <p className="mt-2 max-w-4xl text-2xl font-bold text-cream/75">
            Вигадай продукт. Рекламувати його буде хтось інший, а кожен голос за той ролик — +{AD_CLIENT_POINTS * g.multiplier} тобі
          </p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={120} sound />
      </div>
      <div className="flex flex-1 items-center justify-center gap-6">
        {g.actors.map((id, i) => {
          const ready = g.done.includes(id);
          const p = players.find((x) => x.id === id);
          return (
            <motion.div
              key={id}
              animate={ready ? { y: 0, rotate: i % 2 ? 2 : -2, scale: 1.06 } : { y: [0, -8, 0], rotate: 0, scale: 1 }}
              transition={ready ? { type: "spring", damping: 9 } : { repeat: Infinity, duration: 1.8, delay: i * 0.2 }}
              className={`sticker flex h-40 w-36 flex-col items-center justify-center gap-2 text-ink ${ready ? "bg-mint" : "bg-cream"}`}
            >
              <span className="text-6xl">{ready ? "📦" : "🧪"}</span>
              {p && <Avatar avatar={p.avatar} size={40} seed={p.joinedAt} />}
            </motion.div>
          );
        })}
      </div>
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Замовили:" />
    </div>
  );
}

function Write({ g, players }: { g: AdPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-2xl font-bold text-cream/60">Рекламне агентство працює 💼</div>
          <h2 className="font-display text-outline text-6xl font-black text-sun">Знімаємо ролики!</h2>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={120} sound />
      </div>
      <div className="flex flex-1 items-center justify-center gap-8">
        {["🎬", "🎤", "🎹", "📹"].map((e, i) => (
          <motion.div
            key={e}
            animate={{ y: [0, -18, 0], rotate: [0, i % 2 ? 8 : -8, 0] }}
            transition={{ repeat: Infinity, duration: 1.6, delay: i * 0.25 }}
            className="sticker grid h-36 w-36 place-items-center bg-cream text-7xl"
          >
            {e}
          </motion.div>
        ))}
      </div>
      <RotatingHint lines={WRITE_HINTS} />
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Здали ролик:" />
    </div>
  );
}

/** Ролик в ефірі */
function Show({ g }: { g: AdPublic }) {
  const ad = g.ads[g.showIndex];
  const plan = g.plan;
  const startLocal = useRef(Date.now());
  const [, tick] = useState(0);
  const syl = ad ? adSyllables(ad.product) : [];

  useEffect(() => {
    if (!ad || !plan) return;
    const startServer = g.timer ? g.timer.endsAt - g.timer.duration : g.serverNow;
    startLocal.current = Date.now() - (g.serverNow - startServer);
    const elapsed = Date.now() - startLocal.current;
    let stop = () => {};
    const timers: ReturnType<typeof setTimeout>[] = [];
    once(`ad-show-${g.round}-${g.showIndex}`, () => {
      stop = playJingle(ad.music, `${ad.product}|${ad.slogan}`, { speechAt: plan.speechAt - elapsed, outroAt: plan.outroAt - elapsed, end: plan.end - elapsed }, syl.length);
      const v = getAdVoice(ad.voice);
      const { main, fine } = adSpeech(ad);
      timers.push(
        setTimeout(() => {
          speak(main, { style: { pitch: v.pitch, rate: v.rate, gender: v.gender } });
          if (fine) speak(fine, { queue: true, style: { pitch: v.pitch, rate: v.rate * AD_SHOW.fineRate, gender: v.gender } });
        }, Math.max(0, plan.speechAt - elapsed)),
      );
    });
    const t = setInterval(() => tick((x) => x + 1), 80);
    return () => {
      clearInterval(t);
      for (const x of timers) clearTimeout(x);
      stop();
    };
  }, [g.round, g.showIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ad || !plan) return null;
  const elapsed = Date.now() - startLocal.current;
  const speaking = elapsed >= plan.speechAt;
  const outro = elapsed >= plan.outroAt;
  const words = ad.slogan.split(/\s+/);
  // Слоган з'являється слово за словом приблизно в темпі диктора (k — прискорення гри для перевірок)
  const v = getAdVoice(ad.voice);
  const k = plan.end / adShowPlan(ad).end;
  const before = (v.before?.length ?? 0) + ad.product.length + ad.audience.length + 3;
  const sloganStart = plan.speechAt + ((before * AD_SHOW.perChar) / v.rate) * k;
  const perWord = ((AD_SHOW.perChar * 6) / v.rate) * k;
  const shownWords = speaking ? Math.min(words.length, Math.max(0, Math.floor((elapsed - sloganStart) / perWord) + 1)) : 0;
  const sylTimes = jingleSyllableTimes(ad.music, syl.length);
  const sylNow = outro ? sylTimes.filter((t) => elapsed - plan.outroAt >= t).length : 0;
  // Склади по словах: у фіналі слова «співаються» склад за складом
  let sylIdx = 0;
  const sylWords = ad.product.split(/\s+/).map((w) => adSyllables(w, 99).map((part) => ({ part, i: sylIdx++ })));
  const allLit = outro && sylNow >= syl.length;
  const titleSize = ad.product.length <= 14 ? "text-8xl" : ad.product.length <= 26 ? "text-7xl" : "text-6xl";
  const light = LIGHT.includes(ad.music);
  const music = getAdMusic(ad.music);
  const phone = `0-800-${String(1000 + ((ad.product.length * 7919 + ad.slogan.length * 131) % 9000)).slice(0, 3)}-${String(10 + (ad.slogan.length % 89))}`;

  return (
    <div className="sticker relative flex flex-1 flex-col overflow-hidden p-8" style={{ background: BACKDROPS[ad.music] }} data-testid="ad-show">
      {/* Смуги «телевізора» */}
      <div className="pointer-events-none absolute inset-0 opacity-15" style={{ background: "repeating-linear-gradient(0deg,#000 0 2px,transparent 2px 5px)" }} />
      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="sticker-sm flex items-center gap-2 bg-buoy px-3 py-1 text-xl font-black text-white">
            <motion.span animate={{ opacity: [1, 0.2, 1] }} transition={{ repeat: Infinity, duration: 1 }} className="inline-block h-3 w-3 rounded-full bg-white" />
            РЕКЛАМА
          </span>
          <span className="sticker-sm bg-ink/70 px-3 py-1 text-lg font-black text-cream">
            Ролик {g.showIndex + 1} з {g.ads.length}
          </span>
        </div>
        <div className="flex gap-2 text-lg font-black">
          <span className="sticker-sm bg-cream px-3 py-1 text-ink">
            {v.emoji} {v.name}
          </span>
          <span className="sticker-sm bg-cream px-3 py-1 text-ink">
            {music.emoji} {music.name}
          </span>
        </div>
      </div>

      <div className={`relative flex flex-1 items-center gap-10 ${light ? "text-ink" : "text-cream"}`}>
        <motion.div
          key={outro ? "outro" : "main"}
          animate={outro ? { scale: [1, 1.25, 1], rotate: [0, -12, 12, 0] } : { y: [0, -24, 0], rotate: [0, -6, 6, 0] }}
          transition={{ repeat: Infinity, duration: outro ? 0.6 : 1.4 }}
          className="shrink-0 text-[11rem] drop-shadow-[0_10px_0_rgba(0,0,0,0.25)]"
        >
          {ad.mascot}
        </motion.div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {!outro ? (
            <>
              <motion.h2 initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 10 }} className={`font-display text-outline leading-tight font-black text-sun ${ad.product.length <= 26 ? "text-7xl" : "text-6xl"}`}>
                {ad.product}
              </motion.h2>
              <div className="sticker-sm self-start -rotate-2 bg-ink px-4 py-1 text-3xl font-black text-cream">{ad.audience}</div>
              <div className="font-display min-h-[7rem] text-5xl leading-tight font-black">
                {shownWords > 0 && "«"}
                {words.slice(0, shownWords).map((w, i) => (
                  <motion.span key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`inline-block ${i < words.length - 1 ? "pr-3" : ""}`}>
                    {w}
                  </motion.span>
                ))}
                {shownWords === words.length && "»"}
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-4">
              <div className={`font-display flex flex-wrap items-end gap-x-6 gap-y-2 leading-tight font-black ${titleSize}`} data-testid="ad-syllables">
                {sylWords.map((w, wi) => (
                  <span key={wi} className="inline-flex">
                    {w.map(({ part, i }) => {
                      const lit = allLit || i < sylNow;
                      const now = !allLit && i === sylNow - 1;
                      return (
                        <motion.span key={i} animate={{ y: now ? -26 : 0, scale: now ? 1.15 : 1 }} className={`text-outline inline-block ${lit ? "text-sun" : "opacity-30"}`}>
                          {part}
                        </motion.span>
                      );
                    })}
                  </span>
                ))}
              </div>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="sticker-sm self-start rotate-1 bg-sun px-5 py-2 text-3xl font-black text-ink">
                ☎️ Дзвоніть: {phone}
              </motion.div>
            </div>
          )}
        </div>
      </div>

      {/* Еквалайзер */}
      <div className="relative flex h-10 items-end gap-1">
        {Array.from({ length: 32 }, (_, i) => (
          <motion.div
            key={i}
            animate={{ height: speaking && !outro ? ["15%", "45%", "20%"] : ["25%", "100%", "35%"] }}
            transition={{ repeat: Infinity, duration: 0.4 + ((i * 37) % 10) / 25, ease: "easeInOut" }}
            className={`w-full rounded-t ${light ? "bg-ink/40" : "bg-cream/50"}`}
          />
        ))}
      </div>
      {ad.fine && speaking && (
        <div className={`relative mt-2 text-sm leading-tight font-bold ${light ? "text-ink/70" : "text-cream/70"}`}>*{ad.fine}</div>
      )}
    </div>
  );
}

function AdCard({ ad, i, children }: { ad: AdView; i: number; children?: React.ReactNode }) {
  const light = LIGHT.includes(ad.music);
  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: ad.auto ? 0.6 : 1 }}
      transition={{ delay: i * 0.08 }}
      className={`sticker relative flex flex-col gap-1 overflow-hidden p-4 ${light ? "text-ink" : "text-cream"}`}
      style={{ background: BACKDROPS[ad.music] }}
    >
      <div className="flex items-start gap-3">
        <span className="text-5xl">{ad.mascot}</span>
        <div className="min-w-0">
          <div className="font-display text-outline text-2xl leading-tight font-black text-sun">{ad.product}</div>
          <div className="text-sm font-black opacity-80">{ad.audience}</div>
        </div>
      </div>
      <div className="text-lg leading-snug font-black">«{ad.slogan}»</div>
      <div className="mt-auto flex items-center gap-2 text-xs font-bold opacity-80">
        {getAdVoice(ad.voice).emoji} {getAdMusic(ad.music).emoji} {ad.auto && "· 🤖 ролик гри"}
      </div>
      {children}
    </motion.div>
  );
}

function Vote({ g, players }: { g: AdPublic; players: PlayerView[] }) {
  const cols = g.ads.length > 6 ? "grid-cols-4" : "grid-cols-3";
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-outline text-5xl font-black text-sun">Найкращий ролик? 🗳️</h2>
          <p className="mt-1 text-xl font-bold text-cream/70">
            {g.votesEach > 1 ? `У кожного ${g.votesEach} голоси` : "Один голос"} · голосуйте на телефонах · за свій не можна
          </p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={100} sound />
      </div>
      <div className={`grid ${cols} gap-4`}>
        {g.ads.map((a, i) => (
          <AdCard key={a.index} ad={a} i={i} />
        ))}
      </div>
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label="Проголосували:" />
    </div>
  );
}

function Result({ g, byId }: { g: AdPublic; byId: ById }) {
  useEffect(
    () =>
      once(`ad-result-${g.round}`, () => {
        sfx.fanfare();
        if (g.results.some((r) => r.best)) celebrate(1500);
      }),
    [g.round], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const sorted = [...g.results].sort((a, b) => b.voters.length - a.voters.length);
  const cols = g.results.length > 6 ? "grid-cols-4" : "grid-cols-3";
  return (
    <div className="flex flex-1 flex-col gap-4">
      <h2 className="font-display text-outline text-center text-5xl font-black text-sun">🏆 Каннські леви вечора</h2>
      <div className={`grid ${cols} gap-4`}>
        {sorted.map((r: AdResult, i) => {
          const a = r.author ? byId.get(r.author) : null;
          return (
            <AdCard key={r.index} ad={r} i={i}>
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.4 + i * 0.12 }}
                onAnimationComplete={() => r.best && burst({ power: 0.4 })}
                className="mt-1 flex items-center gap-2"
              >
                {a ? (
                  <span className="sticker-sm flex items-center gap-1 bg-cream py-0.5 pr-2 pl-0.5 text-sm font-black text-ink">
                    <Avatar avatar={a.avatar} size={26} seed={a.joinedAt} />
                    {a.name}
                  </span>
                ) : (
                  <span className="sticker-sm bg-cream px-2 text-sm font-black text-ink/60">🤖 гра</span>
                )}
                {r.voters.length > 0 && <span className="sticker-sm bg-sun px-2 font-black text-ink">🗳️ {r.voters.length}</span>}
                {r.best && <span className="text-3xl">👑</span>}
                {r.points > 0 && <span className="font-display ml-auto text-2xl font-black text-sun text-outline">+{r.points}</span>}
              </motion.div>
              {r.client && (
                <div className="mt-1 text-sm font-black text-cream/85">
                  🧪 Продукт: {byId.get(r.client)?.name ?? "?"}
                  {r.voters.length > 0 && !r.auto && ` +${r.voters.length * AD_CLIENT_POINTS * g.multiplier}`}
                </div>
              )}
            </AdCard>
          );
        })}
      </div>
    </div>
  );
}
