import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WISDOM_MOODS, WISDOM_SAGES, type WisdomPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, DoneRow, Scores } from "../common";
import { wisdomLine } from "../narration";
import type { HostGameProps } from "../types";

const CARD_COLORS = ["#ffc53d", "#5cdbd3", "#f759ab", "#40a9ff", "#a0d911", "#ff9c3a", "#b37feb", "#ff7875"];

export function WisdomHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<WisdomPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? wisdomLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "scores") return <Scores gained={g.gained} players={players} title={`Рахунок після ${g.round?.number} раундів`} />;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={`${g.phase}-${g.round?.number ?? 0}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="flex min-h-0 flex-1 flex-col"
      >
        {g.phase === "intro" && <Intro g={g} />}
        {g.phase === "roundIntro" && <RoundIntro g={g} />}
        {g.phase === "write" && <Write g={g} players={players} />}
        {g.phase === "vote" && <Vote g={g} players={players} />}
        {g.phase === "reveal" && <Reveal g={g} byId={byId} />}
      </motion.div>
    </AnimatePresence>
  );
}

function useHostSounds(g: WisdomPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round?.number}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "roundIntro") sfx.gong();
    if (g.phase === "write" || g.phase === "vote") sfx.whoosh();
  }, [g]);
}

function Big({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">{children}</div>;
}

function Intro({ g }: { g: WisdomPublic }) {
  const rules = [
    ["📜", "Мудрець Водопоя починає приказку…"],
    ["✍️", "…а ти дописуєш кінцівку. Чим безглуздіше — тим краще!"],
    ["🗳️", "Усі голосують за найсмішнішу. Більше голосів — більше мудрості"],
  ] as const;
  return (
    <Big>
      <div className="flex gap-4 text-7xl">
        {WISDOM_SAGES.map((s, i) => (
          <motion.span
            key={s.name}
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: [0, -14, 0], opacity: 1 }}
            transition={{ y: { repeat: Infinity, duration: 1.6, delay: i * 0.15 }, opacity: { delay: i * 0.1 } }}
            title={s.name}
          >
            {s.emoji}
          </motion.span>
        ))}
      </div>
      <motion.h1
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: -2 }}
        transition={{ type: "spring", damping: 9 }}
        className="font-display text-outline text-7xl font-black text-sun"
      >
        Цитати мудрєців Водопоя
      </motion.h1>
      <div className="grid max-w-5xl grid-cols-3 gap-6">
        {rules.map(([emoji, text], i) => (
          <motion.div
            key={i}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1, rotate: [-2, 1.5, -1][i] }}
            transition={{ delay: 0.5 + i * 0.25 }}
            className="sticker p-5 text-xl font-bold text-ink"
            style={{ background: ["var(--color-sun)", "var(--color-pink)", "var(--color-mint)"][i] }}
          >
            <div className="mb-2 text-5xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <p className="text-2xl font-bold text-cream/70">
        Наприклад: «Краще синиця в руці, ніж… <span className="text-sun">кредит у банку</span>»
      </p>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </Big>
  );
}

function RoundIntro({ g }: { g: WisdomPublic }) {
  const r = g.round!;
  const sage = WISDOM_SAGES[r.sage];
  return (
    <Big>
      <motion.h1
        initial={{ scale: 4, rotate: 10, opacity: 0 }}
        animate={{ scale: 1, rotate: -2, opacity: 1 }}
        transition={{ type: "spring", damping: 10 }}
        className="font-display text-outline text-9xl font-black"
      >
        {r.final ? "Фінальна мудрість" : `Раунд ${r.number}`}
      </motion.h1>
      {r.final && <div className="sticker font-display bg-buoy px-6 py-2 text-4xl font-black text-white">Голоси ×2!</div>}
      <MoodCard id={r.mood} />
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1, rotate: [0, -8, 8, 0] }} transition={{ delay: 0.4, rotate: { repeat: Infinity, duration: 1.5 } }} className="text-[8rem] leading-none">
        {sage.emoji}
      </motion.div>
      <p className="font-display text-4xl font-black text-sun">{sage.name} промовляє…</p>
    </Big>
  );
}

/** Настрій мудреця: у якому тоні писати цього раунду */
function MoodCard({ id }: { id: string | null }) {
  const mood = WISDOM_MOODS.find((m) => m.id === id);
  if (!mood) return null;
  return (
    <motion.div
      initial={{ scale: 0, rotate: 12 }}
      animate={{ scale: 1, rotate: 1 }}
      transition={{ delay: 0.5, type: "spring", damping: 10 }}
      className="sticker flex max-w-3xl items-center gap-5 bg-mint px-6 py-3 text-left text-ink"
      data-testid="mood"
    >
      <span className="text-6xl">{mood.emoji}</span>
      <span>
        <span className="font-display block text-3xl leading-tight font-black">Настрій: {mood.title}</span>
        <span className="text-xl font-bold">{mood.hint}</span>
      </span>
    </motion.div>
  );
}

/** Мудрець із бульбашкою, у якій приказка */
function Saying({ g, small, ending }: { g: WisdomPublic; small?: boolean; ending?: ReactNode }) {
  const sage = WISDOM_SAGES[g.round!.sage];
  return (
    <div className={`flex items-center gap-6 ${small ? "" : "py-4"}`}>
      <motion.div animate={{ rotate: [0, -5, 5, 0] }} transition={{ repeat: Infinity, duration: 2.5 }} className={small ? "text-7xl" : "text-[9rem] leading-none"}>
        {sage.emoji}
      </motion.div>
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1, rotate: -1 }}
        transition={{ type: "spring", damping: 12 }}
        className="sticker relative flex-1 bg-cream px-8 py-5 text-left text-ink"
      >
        <span className="absolute top-1/2 -left-4 h-6 w-6 -translate-y-1/2 rotate-45 border-b-[3px] border-l-[3px] border-ink bg-cream" />
        <div className="text-sm font-black tracking-widest text-ink/50 uppercase">{sage.name} каже:</div>
        <div className={`font-black text-balance ${small ? "text-3xl" : "text-6xl"} leading-tight`} data-testid="saying">
          «{g.start}… {ending}»
        </div>
      </motion.div>
    </div>
  );
}

function Header({ g, label }: { g: WisdomPublic; label: string }) {
  const r = g.round!;
  return (
    <div className="flex items-center gap-3">
      <Chip>{r.final ? "Фінальна мудрість" : `Раунд ${r.number}/${r.total}`}</Chip>
      {r.multiplier > 1 && <Chip className="bg-buoy text-white">Голоси ×{r.multiplier}</Chip>}
      <Chip className="bg-grape text-cream">{label}</Chip>
      <div className="ml-auto">{g.timer && <Timer timer={g.timer} serverNow={g.serverNow} size={84} sound />}</div>
    </div>
  );
}

function Write({ g, players }: { g: WisdomPublic; players: PlayerView[] }) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <Header g={g} label="✍️ Допишіть на телефонах" />
      <div className="flex flex-1 items-center">
        <Saying g={g} ending={<span className="inline-block w-40 translate-y-1 border-b-[5px] border-dashed border-ink/40" />} />
      </div>
      <div className="flex justify-center">
        <MoodCard id={g.round!.mood} />
      </div>
      <DoneRow done={g.done} players={players} label="Написали:" />
    </div>
  );
}

function Vote({ g, players }: { g: WisdomPublic; players: PlayerView[] }) {
  const cards = g.cards ?? [];
  const many = cards.length > 4;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Header g={g} label="🗳️ Голосуйте за найсмішніше" />
      <Saying g={g} small />
      <div className={`grid flex-1 content-center gap-4 ${many ? "grid-cols-4" : "grid-cols-2"}`}>
        {cards.map((c, i) => (
          <motion.div
            key={c.key}
            initial={{ scale: 0, rotate: -15 }}
            animate={{ scale: 1, rotate: i % 2 ? 1.5 : -1.5 }}
            transition={{ delay: i * 0.12, type: "spring", damping: 12 }}
            className="sticker flex min-h-28 items-start gap-3 p-4 text-left text-ink"
            style={{ background: CARD_COLORS[i % CARD_COLORS.length] }}
            data-testid="card"
          >
            <span className="font-display text-4xl font-black opacity-50">{c.key}</span>
            <span className={`font-black ${many ? "text-2xl" : "text-4xl"} leading-tight`}>…{c.text}</span>
          </motion.div>
        ))}
      </div>
      {cards.length < 2 && <div className="text-center text-3xl font-black">🙈 Голосувати нема за що…</div>}
      <DoneRow done={g.done} players={players} label="Проголосували:" />
    </div>
  );
}

function Reveal({ g, byId }: { g: WisdomPublic; byId: Map<string, PlayerView> }) {
  const r = g.reveal!;
  const total = r.cards.length;
  const [step, setStep] = useState(0);
  // Відкриваємо картки по одній — від найменше до найбільше голосів, потім справжня кінцівка
  const stepMs = Math.min(1300, Math.max(600, ((g.timer?.duration ?? 10_000) - 4000) / Math.max(1, total)));
  useEffect(() => {
    setStep(0);
    const ids: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i <= total + 1; i++)
      ids.push(
        setTimeout(() => {
          setStep(i);
          if (i === total && r.best.length) {
            sfx.ding();
            burst({ x: 0.5, y: 0.5, power: r.unanimous ? 1.5 : 1 });
          } else if (i <= total) sfx.pop();
          else sfx.whoosh();
        }, 400 + i * stepMs),
      );
    return () => ids.forEach(clearTimeout);
  }, [g.round?.number]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = r.cards.slice(0, step).reverse();
  return (
    <div className="flex flex-1 flex-col gap-3">
      <Header g={g} label="😂 Результати" />
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_420px] gap-6">
        <div className="flex flex-col gap-2 overflow-hidden">
          <AnimatePresence initial={false}>
            {shown.map((c) => {
              const p = byId.get(c.author);
              const best = step >= total && r.best.includes(c.author);
              return (
                <motion.div
                  layout
                  key={c.key}
                  initial={{ x: -120, opacity: 0, scale: 0.8 }}
                  animate={{ x: 0, opacity: 1, scale: best ? 1.02 : 1 }}
                  transition={{ type: "spring", damping: 14 }}
                  className={`sticker flex items-center gap-4 px-4 py-2 ${best ? "bg-sun text-ink" : "bg-night-2"}`}
                  data-testid="result"
                >
                  {p && <Avatar avatar={p.avatar} size={52} seed={p.joinedAt} />}
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-black ${best ? "text-ink/60" : "text-cream/50"}`}>
                      {best && "🏆 "}
                      {p?.name ?? "?"}
                    </div>
                    <div className={`font-black leading-tight ${total > 5 ? "text-xl" : "text-2xl"}`}>…{c.text}</div>
                  </div>
                  <div className="flex max-w-40 flex-wrap justify-end gap-0.5">
                    {c.voters.map((v) => {
                      const vp = byId.get(v);
                      return vp ? <Avatar key={v} avatar={vp.avatar} size={26} /> : null;
                    })}
                  </div>
                  <div className="font-display w-20 text-right text-2xl font-black">{c.points ? `+${c.points}` : "0"}</div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          {step >= total && r.unanimous && (
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1, rotate: -2 }} className="sticker font-display self-center bg-pink px-6 py-2 text-3xl font-black text-ink">
              🤯 Одностайно! +бонус
            </motion.div>
          )}
          {total === 0 && <div className="text-3xl font-black">🙈 Мудреці мовчали цього разу</div>}
        </div>
        <AnimatePresence>
          {step > total && (
            <motion.div initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="flex flex-col justify-center gap-3" data-testid="real-ending">
              <div className="font-display text-2xl font-black text-cream/60">А насправді мудреці кажуть:</div>
              <div className="sticker bg-cream p-5 text-ink">
                <div className="text-2xl leading-tight font-black">
                  {g.start}… <span className="text-buoy">{r.ending}</span>
                </div>
              </div>
              {r.note && <div className="text-lg font-bold text-cream/70">📎 {r.note}</div>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
