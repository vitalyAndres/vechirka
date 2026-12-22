import { useEffect, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { NIGHT_ALIVE_START, NIGHT_TRACK, NIGHT_POINTS, NIGHT_TRIALS, QUIZ_OPTION_STYLES, type NightPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { nightLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { Candle, TrialStage, Web } from "./TrialTv";

type ById = Map<string, PlayerView>;

export function NightHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<NightPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? nightLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;

  return (
    <div className="relative -m-2 flex flex-1 flex-col gap-4 overflow-hidden rounded-3xl bg-[radial-gradient(ellipse_at_top,#3a2160_0%,#1a0f2e_55%,#0e0818_100%)] p-6">
      <div className="hutsul-band absolute inset-x-0 top-0" />
      <div className="flex items-center gap-3 pt-3">
        <Chip className="bg-[#3d2a1a] text-sun">🐓 До перших півнів</Chip>
        {g.question && (g.phase === "question" || g.phase === "reveal") && (
          <Chip>
            Питання {g.question.number}/{g.question.total}
          </Chip>
        )}
        {g.trial && <Chip className="bg-buoy text-white">{NIGHT_TRIALS[g.trial.kind].emoji} {NIGHT_TRIALS[g.trial.kind].title}</Chip>}
        {g.final && g.phase !== "finalIntro" && <Chip className="bg-sun text-ink">🌅 Утеча · раунд {g.final.round}</Chip>}
        {g.ghosts.length > 0 && <Chip className="bg-cream/20 text-cream">👻 Духів: {g.ghosts.length}</Chip>}
        <div className="ml-auto">
          {(g.phase === "question" || g.phase === "finalRound" || (g.phase === "trial" && g.trial?.kind !== "candle")) && (
            <Timer timer={g.timer} serverNow={g.serverNow} size={84} sound={g.phase !== "trial"} />
          )}
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={stageKey(g)}
          initial={{ opacity: 0, y: 30, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -30, scale: 0.97 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {g.phase === "intro" && <Intro />}
          {(g.phase === "question" || g.phase === "reveal") && <Question g={g} byId={byId} />}
          {g.phase === "trialIntro" && <TrialIntro g={g} byId={byId} />}
          {g.phase === "trial" && <TrialStage g={g} byId={byId} />}
          {g.phase === "trialResult" && <TrialResult g={g} byId={byId} />}
          {g.phase === "calm" && <Calm />}
          {g.phase === "finalIntro" && <FinalIntro g={g} players={players} />}
          {(g.phase === "finalRound" || g.phase === "finalReveal") && <Escape g={g} players={players} byId={byId} />}
        </motion.div>
      </AnimatePresence>
      {g.phase !== "finalRound" && g.phase !== "finalReveal" && g.phase !== "finalIntro" && <Company g={g} players={players} />}
    </div>
  );
}

function stageKey(g: NightPublic) {
  if (g.phase === "question" || g.phase === "reveal") return `q-${g.question?.number}`;
  if (g.phase === "finalRound" || g.phase === "finalReveal") return "escape";
  return `${g.phase}-${g.question?.number ?? ""}-${g.trial?.kind ?? ""}`;
}

function useHostSounds(g: NightPublic | null) {
  const key = g ? `${g.phase}-${g.question?.number}-${g.trial?.kind}-${g.final?.round}` : "";
  useEffect(() => {
    if (!g) return;
    once(`night-snd-${key}`, () => {
      if (g.phase === "question") sfx.whoosh();
      if (g.phase === "reveal" || g.phase === "finalReveal") sfx.ding();
      if (g.phase === "trialIntro") sfx.gong();
      if (g.phase === "trialResult") (g.losers.length ? sfx.boing() : sfx.fanfare());
      if (g.phase === "finalIntro") sfx.drumroll();
      if (g.phase === "finalReveal" && g.final?.winner) {
        sfx.fanfare();
        burst({ power: 1.4 });
      }
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Big({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">{children}</div>;
}

function Intro() {
  return (
    <Big>
      <div className="flex items-end gap-10">
        <Candle lit size={150} />
        <motion.div animate={{ y: [0, -12, 0], rotate: [0, -4, 4, 0] }} transition={{ repeat: Infinity, duration: 3 }} className="text-[9rem]">
          🧙‍♀️
        </motion.div>
        <Candle lit size={150} />
      </div>
      <h1 className="font-display text-outline text-7xl font-black text-sun">До перших півнів</h1>
      <div className="card flex max-w-4xl flex-col gap-3 bg-[#2b1638] p-8 text-left text-2xl font-bold">
        <p>🏚️ Ви ночуєте в хаті відьми Гапки. Вона гостинна… майже.</p>
        <p>❓ Відповідайте на питання. Хто помилився — йде на випробування.</p>
        <p>👻 Провалили випробування — станете духом. Духи грають далі, але за пів ціни.</p>
        <p>🌅 На світанку — утеча до млина. Живі стартують попереду, духи наздоганяють.</p>
      </div>
    </Big>
  );
}

function Question({ g, byId }: { g: NightPublic; byId: ById }) {
  const q = g.question!;
  const reveal = g.phase === "reveal";
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="card bg-[#2b1638] text-center">
        <Chip className="bg-grape text-cream">{q.category}</Chip>
        <p className="font-display mt-4 text-5xl leading-tight font-black">{q.text}</p>
      </div>
      <div className="grid flex-1 grid-cols-2 gap-5">
        {q.options.map((o, i) => {
          const st = QUIZ_OPTION_STYLES[i];
          const right = reveal && q.correct === i;
          const who = Object.entries(g.picks).filter(([, p]) => p === i).map(([id]) => id);
          return (
            <motion.div
              key={i}
              animate={{ scale: right ? 1.04 : 1, opacity: reveal && !right ? 0.45 : 1 }}
              className="sticker flex items-center gap-5 px-6 py-4"
              style={{ background: st.color }}
            >
              <span className="text-4xl text-ink/70">{st.shape}</span>
              <span className="font-display flex-1 text-4xl font-black text-ink">{o}</span>
              {right && <span className="text-5xl">✅</span>}
              <div className="flex -space-x-3">
                {who.map((id) => (
                  <div key={id} className={g.ghosts.includes(id) ? "opacity-60 grayscale" : ""}>
                    <Avatar avatar={byId.get(id)?.avatar ?? 0} size={48} />
                  </div>
                ))}
              </div>
            </motion.div>
          );
        })}
      </div>
      {g.haunts.length > 0 && (
        <div className="flex flex-wrap justify-center gap-3" data-testid="haunts">
          {g.haunts.map(([ghost, prey]) => (
            <motion.span key={ghost} initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: -1 }} className="sticker-sm bg-grape px-4 py-1 text-2xl font-black text-white">
              👻 {byId.get(ghost)?.name} → Бу! → {byId.get(prey)?.name}
              {reveal && g.victims.includes(prey) && ` · +${NIGHT_POINTS.haunt}`}
            </motion.span>
          ))}
        </div>
      )}
      {reveal && g.victims.length > 0 && (
        <motion.p initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.8 }} className="font-display text-outline text-center text-4xl font-black text-buoy">
          🕯️ На випробування: {g.victims.map((id) => byId.get(id)?.name).join(", ")}
        </motion.p>
      )}
    </div>
  );
}

function TrialIntro({ g, byId }: { g: NightPublic; byId: ById }) {
  const info = NIGHT_TRIALS[g.trial!.kind];
  return (
    <Big>
      <motion.div initial={{ scale: 0.2, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 180, damping: 11 }} className="text-[7rem] leading-none">
        {info.emoji}
      </motion.div>
      {/* Довга назва («Коти в темряві») переноситься — тримаємо заголовок компактним, щоб аватарки внизу не обрізались */}
      <h2 className="font-display text-outline text-6xl leading-tight font-black text-sun">Випробування: {info.title}</h2>
      <p className="card max-w-4xl bg-[#2b1638] text-3xl leading-snug font-bold">{info.rule}</p>
      <div className="flex flex-wrap justify-center gap-6">
        {g.victims.map((id) => (
          <motion.div key={id} animate={{ x: [0, -3, 3, 0] }} transition={{ repeat: Infinity, duration: 0.5 }} className="flex flex-col items-center gap-1">
            <Avatar avatar={byId.get(id)?.avatar ?? 0} size={80} />
            <span className="font-display text-2xl font-black">{byId.get(id)?.name}</span>
          </motion.div>
        ))}
      </div>
    </Big>
  );
}

function TrialResult({ g, byId }: { g: NightPublic; byId: ById }) {
  const t = g.trial!;
  const results = t.results ?? {};
  return (
    <Big>
      <h2 className="font-display text-outline text-6xl font-black text-sun">
        {g.losers.length === 0 ? "Усі вціліли! 🎉" : g.losers.length === g.victims.length ? "Ніхто не вцілів… 👻" : "Хтось уже не повернеться…"}
      </h2>
      {t.kind === "spiders" && t.spiders && <div className="scale-75"><Web cells={t.spiders} /></div>}
      {t.kind === "mirror" && t.seq && <div className="sticker bg-cream px-6 py-2 text-6xl">{t.seq.join(" ")}</div>}
      {t.kind === "backwards" && t.word && <div className="font-display text-5xl font-black">{t.word} →</div>}
      {t.note && <p className="sticker bg-cream px-6 py-3 text-3xl font-black text-ink">{t.note}</p>}
      <div className="flex flex-wrap justify-center gap-5">
        {g.victims.map((id, i) => {
          const dead = g.losers.includes(id);
          return (
            <motion.div
              key={id}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 + i * 0.25 }}
              className={`sticker flex min-w-52 flex-col items-center gap-2 px-5 py-4 ${dead ? "bg-[#3a3a4a]" : "bg-mint text-ink"}`}
            >
              <div className="relative">
                <motion.div animate={dead ? { opacity: [1, 0.45], y: [0, -8] } : {}} transition={{ delay: 1 + i * 0.25, duration: 1 }} className={dead ? "grayscale" : ""}>
                  <Avatar avatar={byId.get(id)?.avatar ?? 0} size={80} />
                </motion.div>
                <span className="absolute -right-4 -bottom-2 text-5xl">{dead ? "👻" : "💪"}</span>
              </div>
              <span className="font-display text-3xl font-black">{byId.get(id)?.name}</span>
              <span className="text-xl font-bold">{results[id]}</span>
              <span className="font-display text-2xl font-black">{dead ? "тепер дух" : g.pardoned === id ? "🙏 помилувано" : `+${g.gained[id] ?? 0}`}</span>
            </motion.div>
          );
        })}
      </div>
    </Big>
  );
}

function Calm() {
  return (
    <Big>
      <motion.div animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 2.5 }} className="text-[9rem]">
        😴
      </motion.div>
      <h2 className="font-display text-outline text-6xl font-black text-sun">Гапка позіхає…</h2>
      <p className="text-3xl font-bold text-cream/80">Живі не помилились — випробування цього разу не буде.</p>
    </Big>
  );
}

function FinalIntro({ g, players }: { g: NightPublic; players: PlayerView[] }) {
  const alive = players.filter((p) => !g.ghosts.includes(p.id)).length;
  return (
    <Big>
      <motion.div animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} className="text-[8rem]">
        🐓
      </motion.div>
      <h2 className="font-display text-outline text-7xl font-black text-sun">Світає! Тікаймо до млина!</h2>
      <div className="card flex max-w-4xl flex-col gap-3 bg-[#2b1638] p-8 text-left text-2xl font-bold">
        <p>📜 Буде тема й шість слів. Позначте на телефоні ті, що підходять.</p>
        <p>✅ Кожне влучне слово — крок уперед, ❌ кожне хибне — крок назад.</p>
        <p>🏃 Живі ({alive}) стартують на {NIGHT_ALIVE_START} кроки попереду. 👻 Духи — з початку.</p>
        <p>🫳 Дух, що наздогнав живого, краде в нього крок. Хто перший дійде до млина ({NIGHT_TRACK} кроків) — переможець!</p>
      </div>
    </Big>
  );
}

function Escape({ g, players, byId }: { g: NightPublic; players: PlayerView[]; byId: ById }) {
  const f = g.final!;
  const reveal = g.phase === "finalReveal";
  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="text-center">
        <p className="font-display text-outline text-5xl font-black text-sun">{f.category}</p>
      </div>
      <div className="grid grid-cols-3 gap-4">
        {f.words.map((w, i) => {
          const ok = f.correct?.includes(i);
          const who = Object.entries(f.picks).filter(([, p]) => p.includes(i)).map(([id]) => id);
          return (
            <motion.div
              key={`${f.round}-${i}`}
              initial={{ rotateX: 90 }}
              animate={{ rotateX: 0 }}
              transition={{ delay: i * 0.08 }}
              className={`sticker flex items-center gap-3 px-5 py-3 ${!reveal ? "bg-cream text-ink" : ok ? "bg-mint text-ink" : "bg-buoy/80 text-white"}`}
            >
              <span className="font-display flex-1 text-3xl font-black">{w}</span>
              {reveal && <span className="text-3xl">{ok ? "✅" : "❌"}</span>}
              {reveal && (
                <div className="flex -space-x-3">
                  {who.map((id) => (
                    <Avatar key={id} avatar={byId.get(id)?.avatar ?? 0} size={36} />
                  ))}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
      <Track g={g} players={players} />
      {reveal && f.grabs.length > 0 && (
        <p className="font-display text-center text-3xl font-black text-buoy">
          {f.grabs.map(([gh, v]) => `👻 ${byId.get(gh)?.name} хапає ${byId.get(v)?.name}!`).join(" ")}
        </p>
      )}
      {reveal && f.winner && (
        <motion.p initial={{ scale: 0.3 }} animate={{ scale: 1 }} className="font-display text-outline text-center text-6xl font-black text-sun">
          🏆 {(f.pos[f.winner] ?? 0) >= NIGHT_TRACK ? "Млин!" : "Світанок! Найдалі —"} {(f.pos[f.winner] ?? 0) >= NIGHT_TRACK ? `Перемога — ${byId.get(f.winner)?.name}` : byId.get(f.winner)?.name}!
        </motion.p>
      )}
    </div>
  );
}

function Track({ g, players }: { g: NightPublic; players: PlayerView[] }) {
  const f = g.final!;
  const reveal = g.phase === "finalReveal";
  return (
    <div className="card mt-auto flex flex-col gap-2 bg-[#1f2b1a] p-4">
      {players.map((p) => {
        const pos = f.pos[p.id] ?? 0;
        const ghost = g.ghosts.includes(p.id);
        const done = g.done.includes(p.id);
        const move = f.moves[p.id] ?? 0;
        return (
          <div key={p.id} className="flex items-center gap-3">
            <span className="font-display w-32 truncate text-xl font-black">
              {ghost ? "👻 " : ""}
              {p.name}
            </span>
            <div className="relative h-12 flex-1 rounded-full border-[3px] border-ink bg-[repeating-linear-gradient(90deg,#3d5a2a_0_calc(100%/12),#344d24_calc(100%/12)_calc(200%/12))]">
              <span className="absolute top-1/2 -right-2 -translate-y-1/2 text-4xl">🏚️</span>
              <motion.div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" animate={{ left: `${(pos / NIGHT_TRACK) * 96 + 2}%` }} transition={{ type: "spring", stiffness: 80, damping: 14 }}>
                <div className={ghost ? "opacity-60 grayscale" : ""}>
                  <Avatar avatar={p.avatar} size={44} />
                </div>
              </motion.div>
            </div>
            <span className="font-display w-20 text-right text-xl font-black">
              {reveal ? (move > 0 ? <span className="text-mint">+{move}</span> : move < 0 ? <span className="text-buoy">{move}</span> : "0") : done ? "✔" : "…"}
            </span>
          </div>
        );
      })}
      <p className="text-right text-sm font-bold text-cream/60">🏚️ — млин, {NIGHT_TRACK} кроків</p>
    </div>
  );
}

/** Компанія внизу: живі й духи, хто вже відповів */
function Company({ g, players }: { g: NightPublic; players: PlayerView[] }) {
  const done = new Set(g.done);
  return (
    <div className="mt-auto flex items-end justify-center gap-5">
      {players.map((p) => {
        const ghost = g.ghosts.includes(p.id);
        const ok = done.has(p.id);
        return (
          <div key={p.id} className="relative flex flex-col items-center">
            {(g.phase === "question" || (g.phase === "trial" && (g.trial?.voters ?? g.victims).includes(p.id))) && (
              <span className={`sticker-sm mb-1 px-2 text-base ${ok ? "bg-mint" : "bg-cream"}`}>{ok ? "✔" : p.connected ? "…" : "💤"}</span>
            )}
            <motion.div animate={ghost ? { y: [0, -6, 0] } : {}} transition={{ repeat: Infinity, duration: 2.4 }} className={ghost ? "opacity-55 grayscale" : ""}>
              <Avatar avatar={p.avatar} size={54} offline={!p.connected} />
            </motion.div>
            {ghost && <span className="absolute top-6 -right-3 text-3xl">👻</span>}
            <span className="mt-1 max-w-20 truncate text-sm font-bold">{p.name}</span>
          </div>
        );
      })}
    </div>
  );
}
