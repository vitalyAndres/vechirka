import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CLOSER_MODES, CLOSER_TWISTS, formatNumber, formatWithUnit, isYearUnit, type CloserMode, type CloserPublic, type CloserTwist } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, DoneRow, Scores } from "../common";
import { closerLine } from "../narration";
import type { HostGameProps } from "../types";
import { NumberLine } from "./NumberLine";

export function CloserHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<CloserPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? closerLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "scores") return <Scores gained={g.gained} players={players} title={`Рахунок після ${g.index} з ${g.total} питань`} />;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={g.phase === "question" || g.phase === "reveal" ? `q${g.index}` : `${g.phase}-${g.index}`}
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="flex min-h-0 flex-1 flex-col"
      >
        {g.phase === "intro" && <Intro g={g} />}
        {g.phase === "vote" && <Vote g={g} byId={byId} />}
        {g.phase === "twist" && g.twist && <TwistCard twist={g.twist} />}
        {g.phase === "sabotage" && <Sabotage g={g} byId={byId} />}
        {(g.phase === "question" || g.phase === "reveal") && <Play g={g} players={players} byId={byId} />}
      </motion.div>
    </AnimatePresence>
  );
}

function useHostSounds(g: CloserPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.index}-${g.victim ?? ""}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "twist") sfx.fanfare();
    if (g.phase === "sabotage" && g.victim) sfx.boing();
    if (g.phase === "question") sfx.whoosh();
    if (g.phase === "reveal") sfx.drumroll(1.6);
  }, [g]);
}

function Big({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">{children}</div>;
}

function Intro({ g }: { g: CloserPublic }) {
  const rules = [
    ["❓", "На екрані — питання, відповідь на яке є числом"],
    ["📱", "Усі одночасно вводять число на телефонах"],
    ["👑", "Найближчий отримує корону. Більше корон — перемога!"],
  ] as const;
  // Режим обирають одразу після вступу
  const modes = (Object.keys(CLOSER_MODES) as CloserMode[]).map((m) => `${CLOSER_MODES[m].emoji} ${CLOSER_MODES[m].title}`).join(" чи ");
  return (
    <Big>
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <div className="animate-wiggle inline-block text-8xl">🎯</div>
        <h1 className="font-display text-outline mt-2 text-7xl font-black text-sun">Ближче до правди</h1>
      </motion.div>
      <div className="grid max-w-5xl grid-cols-3 gap-6">
        {rules.map(([emoji, text], i) => (
          <motion.div
            key={i}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1, rotate: [-2, 1.5, -1][i] }}
            transition={{ delay: 0.3 + i * 0.25 }}
            className="sticker p-5 text-xl font-bold text-ink"
            style={{ background: ["var(--color-sun)", "var(--color-pink)", "var(--color-mint)"][i] }}
          >
            <div className="mb-2 text-5xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} className="flex flex-col items-center gap-3">
        <div className="font-display text-2xl font-black text-cream/80">Зараз оберете режим: {modes}</div>
        <div className="font-display text-3xl font-black">😈 Іноді трапляються фішечки й підлянки…</div>
        <div className="flex gap-3">
          {(Object.keys(CLOSER_TWISTS) as CloserTwist[]).map((t, i) => (
            <motion.div
              key={t}
              initial={{ scale: 0, rotate: -30 }}
              animate={{ scale: 1, rotate: i % 2 ? 6 : -6 }}
              transition={{ delay: 1.4 + i * 0.1, type: "spring" }}
              className="sticker-sm flex h-16 w-16 items-center justify-center bg-night-2 text-4xl"
              title={CLOSER_TWISTS[t].title}
            >
              {CLOSER_TWISTS[t].emoji}
            </motion.div>
          ))}
        </div>
      </motion.div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </Big>
  );
}

/** Голосування за режим: два режими, під кожним — хто за нього */
function Vote({ g, byId }: { g: CloserPublic; byId: Map<string, PlayerView> }) {
  return (
    <Big>
      <div className="sticker bg-sun px-6 py-2 font-display text-4xl font-black text-ink">🗳️ Обирайте режим на телефонах!</div>
      <div className="grid max-w-5xl grid-cols-2 gap-6">
        {(Object.keys(CLOSER_MODES) as CloserMode[]).map((m, i) => {
          const voters = Object.entries(g.votes)
            .filter(([, v]) => v === m)
            .map(([id]) => byId.get(id));
          return (
            <motion.div
              key={m}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1, rotate: i ? 1.5 : -1.5 }}
              transition={{ delay: i * 0.2 }}
              className="card flex flex-col items-center gap-2 p-6"
            >
              <div className="text-7xl">{CLOSER_MODES[m].emoji}</div>
              <div className="font-display text-5xl font-black text-sun">{CLOSER_MODES[m].title}</div>
              <p className="text-xl font-bold text-cream/80">{CLOSER_MODES[m].text}</p>
              <div className="flex min-h-14 gap-2">
                {voters.map((p) => p && <Avatar key={p.id} avatar={p.avatar} size={52} bob />)}
              </div>
            </motion.div>
          );
        })}
      </div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </Big>
  );
}

function TwistCard({ twist }: { twist: CloserTwist }) {
  const t = CLOSER_TWISTS[twist];
  const sneaky = twist === "sabotage" || twist === "theft" || twist === "sniper";
  useEffect(() => {
    burst({ x: 0.5, y: 0.4, power: 1 });
  }, []);
  return (
    <Big>
      <motion.div
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className={`font-display rounded-full px-8 py-2 text-3xl font-black tracking-widest uppercase ${sneaky ? "bg-buoy text-white" : "bg-grape text-cream"}`}
      >
        {sneaky ? "😈 Підлянка!" : "⚡ Фішечка!"}
      </motion.div>
      <motion.div
        initial={{ scale: 0, rotate: 200 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 160, damping: 12, delay: 0.2 }}
        className="text-[9rem] leading-none"
      >
        {t.emoji}
      </motion.div>
      <motion.h2
        initial={{ scale: 2, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="font-display text-outline text-7xl font-black text-sun"
      >
        {t.title}
      </motion.h2>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="max-w-3xl text-3xl font-bold">
        {t.text}
      </motion.p>
    </Big>
  );
}

function Sabotage({ g, byId }: { g: CloserPublic; byId: Map<string, PlayerView> }) {
  const s = g.saboteur ? byId.get(g.saboteur) : null;
  const v = g.victim ? byId.get(g.victim) : null;
  if (!s) return null;
  return (
    <Big>
      <div className="text-8xl">🪤</div>
      <div className="flex items-center gap-10">
        <div className="flex flex-col items-center gap-2">
          <Avatar avatar={s.avatar} size={130} seed={s.joinedAt} bob />
          <span className="font-display text-4xl font-black">{s.name}</span>
          <span className="text-lg font-bold text-cream/60">поки останнє місце</span>
        </div>
        <motion.div animate={{ x: [0, 12, 0] }} transition={{ repeat: Infinity, duration: 0.8 }} className="text-7xl">
          👉
        </motion.div>
        <AnimatePresence mode="wait">
          {v ? (
            <motion.div
              key="v"
              initial={{ scale: 0, rotate: -40 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", damping: 8 }}
              className="flex flex-col items-center gap-2"
            >
              <div className="animate-shake">
                <Avatar avatar={v.avatar} size={130} seed={v.joinedAt} />
              </div>
              <span className="font-display text-4xl font-black text-buoy">{v.name}</span>
              <span className="text-lg font-bold text-cream/60">цифри перемішано 😵‍💫</span>
            </motion.div>
          ) : (
            <motion.div key="q" animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 1 }} className="sticker-sm flex h-[130px] w-[130px] items-center justify-center bg-night-2 text-7xl">
              ❓
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="font-display text-4xl font-black">
        {v ? `😈 Жертва пастки — ${v.name}!` : `${s.name} обирає жертву на телефоні…`}
      </div>
      {!v && (
        <div className="w-full max-w-xl">
          <TimerBar timer={g.timer} serverNow={g.serverNow} />
        </div>
      )}
    </Big>
  );
}

function unitHint(unit: string) {
  if (!unit) return "🔢 Відповідь — число";
  if (isYearUnit(unit)) return "📅 Відповідь — рік";
  if (unit === "%") return "📊 Відповідь у відсотках";
  return `📏 Відповідь у: ${unit}`;
}

function Play({ g, players, byId }: { g: CloserPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const q = g.question;
  const r = g.reveal;
  if (!q) return null;
  const twist = q.twist ? CLOSER_TWISTS[q.twist] : null;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Chip>
          Питання {q.index}/{q.total}
        </Chip>
        {g.mode && (
          <Chip>
            {CLOSER_MODES[g.mode].emoji} {CLOSER_MODES[g.mode].title}
          </Chip>
        )}
        <Chip className="bg-grape text-cream">{q.category}</Chip>
        {twist && (
          <Chip className="bg-sun text-ink">
            {twist.emoji} {twist.title}
          </Chip>
        )}
        {q.twist === "sabotage" && g.victim && <Chip className="bg-buoy text-white">😵‍💫 {byId.get(g.victim)?.name}</Chip>}
        <div className="ml-auto">{(g.phase === "question" || g.phase === "bets") && <Timer timer={g.timer} serverNow={g.serverNow} size={84} sound />}</div>
      </div>

      <motion.p
        layout
        className={`text-center leading-tight font-black text-balance ${r ? "text-3xl text-cream/80" : "text-6xl"}`}
        data-testid="question"
      >
        {q.text}
      </motion.p>

      {g.phase === "bets" ? (
        <div className="flex flex-1 flex-col justify-center gap-4">
          <h2 className="font-display text-outline text-center text-5xl font-black text-sun">🎟️ На чию відповідь ставите?</h2>
          <NumberLine
            points={Object.entries(g.live ?? {}).flatMap(([id, value]) => (byId.get(id) ? [{ player: byId.get(id)!, value }] : []))}
            answer={null}
            showAnswer={false}
            unit={q.unit}
            height={300}
          />
        </div>
      ) : g.phase === "question" ? (
        <Asking g={g} players={players} byId={byId} />
      ) : r ? (
        <Reveal g={g} players={players} byId={byId} />
      ) : null}
    </div>
  );
}

function Asking({ g, players, byId }: { g: CloserPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const q = g.question!;
  const live = g.live;
  return (
    <>
      <div className="flex justify-center">
        <span className="sticker-sm bg-night-2 px-4 py-1 text-2xl font-black">{unitHint(q.unit)}</span>
      </div>
      {live && (
        <div className="flex flex-col gap-1">
          <div className="text-center text-xl font-black text-sun">🕵️ Відповіді наживо — можна змінювати до кінця!</div>
          <NumberLine
            points={Object.entries(live).flatMap(([id, value]) => (byId.get(id) ? [{ player: byId.get(id)!, value }] : []))}
            answer={null}
            showAnswer={false}
            unit={q.unit}
            height={220}
          />
        </div>
      )}
      <AnimatePresence>
        {q.compass && (
          <motion.div
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: -2 }}
            transition={{ type: "spring", damping: 10 }}
            className="sticker mx-auto flex items-center gap-4 bg-mint px-8 py-4 text-ink"
            data-testid="compass"
          >
            <motion.span animate={{ y: q.compass.direction === "higher" ? [0, -10, 0] : [0, 10, 0] }} transition={{ repeat: Infinity, duration: 0.8 }} className="text-6xl">
              {q.compass.direction === "higher" ? "⬆️" : q.compass.direction === "lower" ? "⬇️" : "🎯"}
            </motion.span>
            <span className="font-display text-3xl font-black">
              {q.compass.direction === "exact"
                ? `Середня відповідь (${formatWithUnit(q.compass.median, q.unit)}) — в точку!`
                : `Правда ${q.compass.direction === "higher" ? "ВИЩЕ" : "НИЖЧЕ"}, ніж середня відповідь (${formatWithUnit(q.compass.median, q.unit)})`}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      <DoneRow done={g.done} players={players} label={live || q.twist === "compass" ? "Відповіли (можна передумати):" : "Відповіли:"} />
    </>
  );
}

function Reveal({ g, players, byId }: { g: CloserPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const r = g.reveal!;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    setShown(false);
    const t = setTimeout(() => {
      setShown(true);
      if (r.winners.length && !r.burned) {
        sfx.ding();
        burst({ x: 0.5, y: 0.55, power: r.exact.length ? 1.4 : 0.8 });
      } else sfx.boing();
    }, 1700);
    return () => clearTimeout(t);
  }, [r.index]); // eslint-disable-line react-hooks/exhaustive-deps

  const points = Object.entries(r.guesses).flatMap(([id, value]) => (byId.get(id) ? [{ player: byId.get(id)!, value }] : []));
  const rows = [...players].sort((a, b) => {
    const da = r.guesses[a.id] === undefined ? Infinity : Math.abs(r.guesses[a.id] - r.answer);
    const db = r.guesses[b.id] === undefined ? Infinity : Math.abs(r.guesses[b.id] - r.answer);
    return da - db;
  });
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[1fr_340px] gap-6">
      <div className="flex flex-col justify-center gap-3">
        <NumberLine points={points} answer={r.answer} showAnswer={shown} winners={r.burned ? [] : r.winners} unit={r.unit} height={300} />
        <AnimatePresence>
          {shown && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="flex flex-col items-center gap-2 text-center">
              {r.exact.length > 0 && (
                <div className="sticker font-display bg-pink px-6 py-2 text-4xl font-black text-ink">
                  🎯 В яблучко: {r.exact.map((id) => byId.get(id)?.name).join(", ")}!
                </div>
              )}
              {r.burned && <div className="sticker font-display bg-buoy px-6 py-2 text-3xl font-black text-white">🔥 Помилка понад 10% — корона згоріла!</div>}
              {r.theft && (
                <div className="sticker font-display bg-tangerine px-6 py-2 text-3xl font-black text-ink">
                  🦝 {byId.get(r.theft.to)?.name} краде {r.theft.amount} балів у лідера ({byId.get(r.theft.from)?.name})!
                </div>
              )}
              {!r.winners.length && <div className="text-3xl font-black">🙈 Ніхто не відповів</div>}
              {r.note && <div className="max-w-4xl text-xl font-bold text-cream/70">📎 {r.note}</div>}
              {r.median !== null && Object.keys(r.guesses).length >= 3 && (
                <div className="text-lg font-bold text-mint">🧠 Мудрість натовпу (середня відповідь): {formatWithUnit(r.median, r.unit)}</div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="flex flex-col gap-2">
        <div className="font-display text-xl font-black text-cream/60">Хто ближче</div>
        {rows.map((p, i) => {
          const v = r.guesses[p.id];
          const win = shown && !r.burned && r.winners.includes(p.id);
          const pts = r.gained[p.id] ?? 0;
          return (
            <motion.div
              layout
              key={p.id}
              initial={{ x: 60, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: shown ? 0.1 * i : 0 }}
              className={`sticker-sm flex items-center gap-2 py-1.5 pr-3 pl-2 ${win ? "bg-sun text-ink" : "bg-night-2"}`}
            >
              <Avatar avatar={p.avatar} size={34} offline={!p.connected} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">
                  {win && "👑 "}
                  {p.name}
                </span>
                <span className={`block text-sm font-bold ${win ? "text-ink/70" : "text-cream/60"}`}>
                  {v === undefined ? "—" : formatNumber(v, r.unit)}
                  {shown && v !== undefined && ` · ${Math.abs(v - r.answer) < 1e-9 ? "точно!" : `±${formatNumber(Math.abs(v - r.answer))}`}`}
                </span>
              </span>
              {shown && pts !== 0 && (
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className={`font-display text-lg font-black ${pts < 0 ? "text-buoy" : ""}`}>
                  {pts > 0 ? "+" : ""}
                  {pts}
                </motion.span>
              )}
              {shown && <span className="text-sm font-black opacity-70">👑{g.crowns[p.id] ?? 0}</span>}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
