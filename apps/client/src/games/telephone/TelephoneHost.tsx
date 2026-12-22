import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TEL_CHALLENGES, type TelEntry, type TelPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { DoneRow, RotatingHint } from "../common";
import { telephoneLine } from "../narration";
import type { HostGameProps } from "../types";
import { Drawing } from "./Drawing";

export function TelephoneHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<TelPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? telephoneLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={g.phase === "reveal" ? `reveal-${g.reveal?.chain}` : `${g.phase}-${g.step}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="flex min-h-0 flex-1 flex-col"
      >
        {g.phase === "intro" && <Intro g={g} />}
        {(g.phase === "write" || g.phase === "draw" || g.phase === "describe") && <Work g={g} players={players} />}
        {g.phase === "reveal" && g.reveal && <Reveal g={g} byId={byId} />}
      </motion.div>
    </AnimatePresence>
  );
}

function useHostSounds(g: TelPublic | null) {
  const prev = useRef("");
  const likes = useRef(0);
  useEffect(() => {
    if (!g) return;
    const r = g.reveal;
    const key = `${g.phase}-${g.step}-${r?.chain}-${r?.entries.length}-${r?.complete}`;
    const total = r ? r.likes.reduce((s, x) => s + x, 0) : 0;
    if (key !== prev.current) {
      prev.current = key;
      likes.current = total;
      if (g.phase === "write" || g.phase === "draw" || g.phase === "describe") sfx.whoosh();
      if (r && !r.complete) r.entries.length === 1 ? sfx.gong() : sfx.pop();
      if (r?.complete) {
        sfx.fanfare();
        if (r.perfect) celebrate(3000);
      }
    } else if (total > likes.current) {
      likes.current = total;
      sfx.reaction();
    }
  }, [g]);
}

function Big({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">{children}</div>;
}

function Intro({ g }: { g: TelPublic }) {
  const steps = [
    ["✍️", "Фраза", "Кожен пише смішну фразу"],
    ["🎨", "Малюнок", "Сусід малює її за хвилину"],
    ["🔍", "Опис", "Наступний бачить лише малюнок і описує його"],
    ["🎨", "І знову малюнок", "…і так по колу, поки ланцюжок не обійде всіх"],
  ] as const;
  return (
    <Big>
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">📞</div>
        <h1 className="font-display text-outline mt-2 text-6xl font-black text-sun">Зіпсований телефон</h1>
        <div className="font-display text-3xl font-black text-cream/80">Малювання</div>
      </motion.div>
      <div className="flex max-w-6xl items-stretch gap-3">
        {steps.map(([emoji, title, text], i) => (
          <motion.div key={i} initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 + i * 0.3 }} className="flex items-center gap-3">
            {i > 0 && <span className="font-display text-4xl font-black text-sun">→</span>}
            <div
              className="sticker w-60 p-4 text-ink"
              style={{ background: ["var(--color-sun)", "var(--color-pink)", "var(--color-mint)", "var(--color-sky)"][i], rotate: `${[-2, 1.5, -1, 2][i]}deg` }}
            >
              <div className="text-5xl">{emoji}</div>
              <div className="font-display text-2xl font-black">{title}</div>
              <div className="text-lg font-bold">{text}</div>
            </div>
          </motion.div>
        ))}
      </div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.8 }} className="font-display text-3xl font-black">
        🎬 У фіналі — весь ланцюжок перетворень на екрані. Тисніть «😂» на найсмішніших!
      </motion.div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </Big>
  );
}

const WORK = {
  write: { emoji: "✍️", title: "Пишемо фрази", text: "Придумайте щось, що буде весело малювати", hints: ["Чим абсурдніше — тим краще", "Дія + персонаж = ідеальна фраза", "«Кіт керує літаком» — малюється легко, а описується по-різному"] },
  draw: { emoji: "🎨", title: "Малюємо!", text: "Хвилина. Без букв — лише малюнок. Сміливим — виклик на телефоні: +200", hints: ["Не вийшло? Не біда: наступному буде ще смішніше", "Головне — схопити суть", "Букви писати не можна! Тільки малюнок"] },
  describe: { emoji: "🔍", title: "Що ж тут намальовано?", text: "Опишіть малюнок одним реченням", hints: ["Описуйте те, що бачите, а не те, що мали на увазі", "Сміливо фантазуйте!", "Якщо незрозуміло — тим краще"] },
} as const;

function Work({ g, players }: { g: TelPublic; players: PlayerView[] }) {
  const w = WORK[g.phase as keyof typeof WORK];
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex items-center gap-4">
        <div className="sticker-sm font-display bg-night-2 px-4 py-1 text-2xl font-black">
          Крок <span className="text-sun">{g.step + 1}</span> з {g.steps}
        </div>
        <div className="ml-auto">
          <Timer timer={g.timer} serverNow={g.serverNow} sound />
        </div>
      </div>
      <Big>
        <motion.div
          animate={g.phase === "draw" ? { rotate: [-12, 12, -12], x: [-20, 20, -20] } : { scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: g.phase === "draw" ? 1.2 : 2 }}
          className="text-[9rem] leading-none"
        >
          {w.emoji}
        </motion.div>
        <h2 className="font-display text-outline text-7xl font-black text-sun">{w.title}</h2>
        <p className="font-display text-3xl font-black text-cream/80">{w.text}</p>
        <RotatingHint lines={[...w.hints]} />
      </Big>
      <DoneRow done={g.done} players={players} label="Готові:" />
    </div>
  );
}

const KIND = { phrase: "✍️ Фраза", drawing: "🎨 Малює", text: "🔍 Бачить тут" } as const;

function EntryCard({ e, author, likes, size, fresh }: { e: TelEntry; author?: PlayerView; likes: number; size: "lg" | "md" | "sm"; fresh?: boolean }) {
  const challenge = TEL_CHALLENGES.find((c) => c.id === e.challenge);
  const textSize = size === "lg" ? "text-5xl" : size === "md" ? "text-3xl" : "text-lg";
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className={`flex items-center gap-2 ${size === "sm" ? "text-sm" : "text-xl"} font-black`}>
        <Avatar avatar={author?.avatar ?? 0} size={size === "lg" ? 44 : size === "md" ? 34 : 22} />
        <span className="truncate">{author?.name ?? "?"}</span>
        <span className="text-cream/60">{KIND[e.kind]}</span>
        {challenge && (
          <span className={`sticker-sm bg-mint px-2 text-ink ${size === "sm" ? "" : "text-lg"}`}>
            {challenge.emoji}
            {size !== "sm" && ` ${challenge.title}`}
          </span>
        )}
        {likes > 0 && (
          <motion.span key={likes} initial={{ scale: 1.8 }} animate={{ scale: 1 }} className="sticker-sm ml-auto bg-sun px-2 text-ink">
            😂 {likes}
          </motion.span>
        )}
      </div>
      {e.kind === "drawing" ? (
        <div className="relative overflow-hidden rounded-2xl border-[3px] border-ink shadow-[4px_5px_0_var(--color-ink)]">
          <Drawing drawing={e.drawing ?? []} animateMs={fresh ? 3000 : 0} />
          {e.auto && <div className="absolute inset-0 flex items-center justify-center text-2xl font-black text-ink/40">(порожньо — час вийшов)</div>}
        </div>
      ) : (
        <div className={`sticker flex items-center justify-center p-5 text-center leading-tight font-black text-ink ${textSize} ${e.kind === "phrase" ? "bg-sun" : "bg-cream"}`}>
          «{e.text}»
        </div>
      )}
    </div>
  );
}

function Reveal({ g, byId }: { g: TelPublic; byId: Map<string, PlayerView> }) {
  const r = g.reveal!;
  const n = r.entries.length;
  const cur = r.entries[n - 1];
  const prev = n > 1 ? r.entries[n - 2] : null;
  const owner = byId.get(r.owner);
  useEffect(() => {
    if (r.complete && r.perfect) burst({ y: 0.4, power: 1 });
  }, [r.complete, r.perfect]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex items-center gap-4">
        <div className="sticker-sm font-display bg-grape px-4 py-1 text-2xl font-black text-cream">
          📞 Ланцюжок {r.chain + 1} з {r.chains}
        </div>
        <div className="font-display text-2xl font-black text-cream/70">автор фрази — {owner?.name}</div>
        <div className="ml-auto w-64">
          <TimerBar timer={g.timer} serverNow={g.serverNow} />
        </div>
      </div>

      {r.complete ? (
        <div className="flex min-h-0 flex-1 flex-col items-center gap-4">
          <motion.h2
            initial={{ scale: 0, rotate: -10 }}
            animate={{ scale: 1, rotate: -2 }}
            className={`font-display text-outline text-5xl font-black ${r.perfect ? "text-mint" : "text-sun"}`}
          >
            {r.perfect ? "📞 Ідеальний телефон! Дійшло майже без змін!" : "Ось як усе зіпсувалося 😂"}
          </motion.h2>
          <div className={`grid w-full gap-4 ${n <= 4 ? "grid-cols-4" : n <= 6 ? "grid-cols-3" : "grid-cols-4"}`}>
            {r.entries.map((e, i) => (
              <motion.div key={i} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.12 }}>
                <EntryCard e={e} author={byId.get(e.author)} likes={r.likes[i]} size="sm" />
              </motion.div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-8">
          {prev && (
            <div className="w-[26%] opacity-70">
              <div className="mb-1 text-sm font-black text-cream/50 uppercase">було</div>
              <EntryCard e={prev} author={byId.get(prev.author)} likes={r.likes[n - 2]} size="md" />
            </div>
          )}
          {prev && <div className="font-display text-7xl font-black text-sun">→</div>}
          <AnimatePresence mode="wait">
            <motion.div
              key={n}
              initial={{ scale: 0.4, rotate: 8, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: "spring", damping: 12 }}
              className={cur.kind === "drawing" ? "w-[48%]" : "w-[52%]"}
            >
              <div className="mb-1 text-sm font-black text-sun uppercase">стало</div>
              <EntryCard e={cur} author={byId.get(cur.author)} likes={r.likes[n - 1]} size="lg" fresh />
            </motion.div>
          </AnimatePresence>
        </div>
      )}

      {!r.complete && (
        <div className="flex items-center justify-center gap-2">
          {Array.from({ length: g.steps }, (_, i) => (
            <div key={i} className={`h-3 rounded-full transition-all ${i < n ? "w-10 bg-sun" : "w-3 bg-night-3"}`} />
          ))}
        </div>
      )}
    </div>
  );
}
