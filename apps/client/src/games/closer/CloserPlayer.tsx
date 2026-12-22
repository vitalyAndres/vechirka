import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CLOSER_INPUT_MAX,
  CLOSER_MODES,
  CLOSER_TWISTS,
  GameMsg,
  formatWithUnit,
  isYearUnit,
  parseNumber,
  type CloserMode,
  type CloserPrivate,
  type CloserPublic,
  type AlbAct,
} from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";

export function CloserPlayer({ room, state, players, me, priv }: PlayerGameProps<CloserPrivate>) {
  const g = useGamePublic<CloserPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro" || g.phase === "vote") return <VoteScreen room={room} g={g} priv={priv} />;
  if (g.phase === "twist" && g.twist) {
    const t = CLOSER_TWISTS[g.twist];
    return <Watch room={room} emoji={t.emoji} title={t.title} text={t.text} />;
  }
  if (g.phase === "sabotage") return <Sabotage room={room} g={g} players={players} me={me} priv={priv} />;
  if (g.phase === "scores")
    return <Watch room={room} emoji="👑" title={`Корон: ${g.crowns[me.id] ?? 0}`} text="Дивись рахунок на екрані" />;
  if (g.phase === "reveal") return <Result g={g} me={me} priv={priv} />;
  if (g.phase === "bets")
    return <Watch room={room} emoji="🎟️" title="Ставки!" text={priv?.myGuess == null ? "Обери, чия відповідь найближча до правди" : "Віриш у свою відповідь чи в чужу? Обирай"} />;
  if (g.phase === "question") return <Entry room={room} g={g} priv={priv} />;
  return null;
}

function Sabotage({ room, g, players, me, priv }: { room: Room; g: CloserPublic; players: PlayerView[]; me: PlayerView; priv: CloserPrivate | null }) {
  const saboteur = players.find((p) => p.id === g.saboteur);
  if (g.victim === me.id) return <Watch room={room} emoji="😵‍💫" title="Тебе підставили!" text="Цифри на клавіатурі буде перемішано. Тримайся!" />;
  if (g.victim) {
    const v = players.find((p) => p.id === g.victim);
    return <Watch room={room} emoji="😈" title={`Жертва — ${v?.name ?? "?"}`} text="Готуйся до питання!" />;
  }
  if (!priv?.saboteur) return <Watch room={room} emoji="🪤" title={`${saboteur?.name ?? "Хтось"} обирає жертву…`} text="Головне — щоб не тебе 🙏" />;
  const others = players.filter((p) => p.id !== me.id);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="text-center">
        <div className="text-6xl">🪤</div>
        <h2 className="font-display text-outline text-3xl font-black">Кому зіпсувати клавіатуру?</h2>
        <p className="text-cream/60">Ти поки останній у рахунку — час помститися 😈</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {others.map((p) => (
          <button
            key={p.id}
            onClick={() => {
              buzz([30, 30, 60]);
              room.send(GameMsg.Action, { t: "sabotage", target: p.id });
            }}
            className="sticker flex flex-col items-center gap-1 bg-night-2 p-3 active:bg-buoy"
            data-testid="victim"
          >
            <Avatar avatar={p.avatar} size={56} />
            <span className="w-full truncate font-bold">{p.name}</span>
            <span className="text-sm text-cream/60">{p.score.toLocaleString("uk")} балів</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const NORMAL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

/** Як показати введене: групуємо тисячі (крім років) */
function display(text: string, unit: string) {
  if (!text) return "";
  const neg = text.startsWith("-");
  const body = neg ? text.slice(1) : text;
  const [int, frac] = body.split(",");
  const grouped = isYearUnit(unit) ? int : int.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${neg ? "−" : ""}${grouped}${frac !== undefined ? "," + frac : ""}`;
}

/** Голос за режим (можна ще під час вступу) */
function VoteScreen({ room, g, priv }: { room: Room; g: CloserPublic; priv: CloserPrivate | null }) {
  const vote = (m: CloserMode) => {
    buzz(15);
    room.send(GameMsg.Action, { t: "vote", mode: m });
  };
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="text-center text-6xl">🎯</div>
      <div className="font-display text-outline text-center text-3xl font-black">Який режим?</div>
      <div className="flex flex-col gap-3">
        {(Object.keys(CLOSER_MODES) as CloserMode[]).map((m) => (
          <button
            key={m}
            data-testid={`mode-${m}`}
            onClick={() => vote(m)}
            className={`sticker flex items-center gap-3 px-4 py-4 text-left transition ${priv?.vote === m ? "bg-sun text-ink" : "bg-night-2"}`}
          >
            <span className="text-5xl">{CLOSER_MODES[m].emoji}</span>
            <span>
              <span className="font-display block text-2xl font-black">
                {CLOSER_MODES[m].title} {priv?.vote === m && "✔"}
              </span>
              <span className="text-sm font-bold opacity-80">{CLOSER_MODES[m].text}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="text-center text-sm font-bold text-cream/60">
        {g.phase === "intro" ? "Голосування вже відкрите — можна обрати заздалегідь." : "Більшість вирішує, нічия — жереб."}
      </p>
    </div>
  );
}

function Entry({ room, g, priv }: { room: Room; g: CloserPublic; priv: CloserPrivate | null }) {
  const q = g.question!;
  const [text, setText] = useState("");
  const [presses, setPresses] = useState(0);
  const { seconds } = useCountdown(g.timer, g.serverNow);

  // Нове питання — чисте поле
  useEffect(() => {
    setText("");
    setPresses(0);
  }, [priv?.qKey]);

  // Западліст дописав нуль до надісланої відповіді — показуємо те саме в полі
  useEffect(() => {
    const onAlb = (e: Event) => {
      if ((e as CustomEvent<AlbAct>).detail.fx !== "digit") return;
      setText((t) => (/[1-9]/.test(t) ? t.replace(/(\d)(\D*)$/, (_, d: string, rest: string) => `${d}0${rest}`) : t));
    };
    window.addEventListener("vk-alb", onAlb);
    return () => window.removeEventListener("vk-alb", onAlb);
  }, []);

  // Жертва підлянки: цифри перемішані, і після кожного натискання ще й «їдуть»
  const digits = priv?.keypad ? priv.keypad.map((_, i, a) => a[(i + presses * 3) % a.length]) : NORMAL;
  const press = (fn: (t: string) => string) => {
    buzz(8);
    setPresses((n) => n + 1);
    setText((t) => fn(t));
  };
  // «Статист»: відповідь від 0 до 100 — більше ввести не дасть
  const stat = g.mode === "stat";
  const typeDigit = (d: number) =>
    press((t) => {
      if (t.replace(/\D/g, "").length >= CLOSER_INPUT_MAX) return t;
      const next = t === "0" ? String(d) : t === "-0" ? `-${d}` : t + d;
      const v = parseNumber(next);
      if (stat && v !== null && v > 100) return t;
      return next;
    });
  const value = parseNumber(text);
  const sent = priv?.myGuess ?? null;
  const changed = value !== null && value !== sent;
  const submit = () => {
    if (value === null) return;
    buzz([20, 30, 40]);
    room.send(GameMsg.Action, { t: "guess", value });
  };
  const flexible = q.twist === "spy" || q.twist === "compass";

  const key = "sticker-sm font-display flex h-14 items-center justify-center bg-night-2 text-3xl font-black active:translate-y-px active:bg-night-3";
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-lg leading-snug font-black" data-testid="phone-question">
          {q.text}
        </p>
        <span className={`font-display text-2xl font-black tabular-nums ${seconds <= 5 ? "text-buoy" : ""}`}>{seconds}с</span>
      </div>
      {q.twist && (
        <div className="sticker-sm self-start bg-sun px-3 py-0.5 text-sm font-black text-ink">
          {CLOSER_TWISTS[q.twist].emoji} {CLOSER_TWISTS[q.twist].title}
          {q.twist === "spy" && " — твою відповідь бачать усі"}
          {priv?.keypad && " — тобі перемішали цифри! 😵‍💫"}
        </div>
      )}
      {q.compass && (
        <div className="sticker-sm bg-mint px-3 py-1 text-center font-black text-ink">
          🧭 Правда {q.compass.direction === "higher" ? "⬆️ ВИЩЕ" : q.compass.direction === "lower" ? "⬇️ НИЖЧЕ" : "🎯 дорівнює"} за середню ({formatWithUnit(q.compass.median, q.unit)})
        </div>
      )}

      <div className="flex items-stretch gap-2">
        <div className="input font-display flex min-h-16 flex-1 items-center justify-end gap-2 overflow-hidden text-4xl font-black" data-testid="number-display" data-alb="number">
          <span className="truncate">{display(text, q.unit) || <span className="text-ink/30">?</span>}</span>
          {q.unit && !isYearUnit(q.unit) && <span className="shrink-0 text-2xl text-ink/50">{q.unit}</span>}
        </div>
        <button className="btn-secondary px-4 text-2xl" onClick={() => press((t) => t.slice(0, -1))} aria-label="Стерти">
          ⌫
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2" data-testid="keypad">
        {digits.slice(0, 9).map((d, i) => (
          <motion.button layout key={`k${i}`} className={key} onClick={() => typeDigit(d)} data-key={d}>
            {d}
          </motion.button>
        ))}
        {stat ? (
          <span className="flex items-center justify-center font-display text-2xl font-black text-cream/40">0–100</span>
        ) : (
          <button className={key} onClick={() => press((t) => (t.startsWith("-") ? t.slice(1) : `-${t}`))} aria-label="Мінус">
            ±
          </button>
        )}
        <motion.button layout className={key} onClick={() => typeDigit(digits[9])} data-key={digits[9]}>
          {digits[9]}
        </motion.button>
        <button className={key} onClick={() => press((t) => (t.includes(",") ? t : `${t.replace(/^-?$/, (m) => m + "0")},`))} aria-label="Кома">
          ,
        </button>
      </div>

      <button className="btn-primary font-display py-4 text-2xl" disabled={value === null || !changed} onClick={submit} data-testid="send">
        {sent === null ? "Відповісти ➤" : changed ? "Змінити відповідь ➤" : "✓ Надіслано"}
      </button>
      <AnimatePresence>
        {sent !== null && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center font-bold text-cream/70" data-testid="sent">
            Твоя відповідь: <b className="text-sun">{formatWithUnit(sent, q.unit)}</b>
            {flexible ? " · можна передумати до кінця" : " · можна змінити, поки йде час"}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function Result({ g, me, priv }: { g: CloserPublic; me: PlayerView; priv: CloserPrivate | null }) {
  const r = g.reveal;
  const crown = !!r && !r.burned && r.winners.includes(me.id);
  // Не випереджаємо ТВ: там спершу барабанний дріб
  const [shown, setShown] = useState(false);
  useEffect(() => {
    setShown(false);
    const t = setTimeout(() => {
      setShown(true);
      buzz(crown ? [40, 40, 120] : 30);
    }, 1700);
    return () => clearTimeout(t);
  }, [r?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return null;
  const mine = r.guesses[me.id];
  const last = priv?.last && priv.last.index === r.index ? priv.last : null;
  const pts = r.gained[me.id] ?? 0;
  if (!shown)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <motion.div animate={{ rotate: [0, -10, 10, 0] }} transition={{ repeat: Infinity, duration: 0.4 }} className="text-8xl">
          🥁
        </motion.div>
        <div className="font-display text-outline text-3xl font-black">Дивись на екран!</div>
        {mine !== undefined && <div className="font-bold text-cream/70">Твоя відповідь: {formatWithUnit(mine, r.unit)}</div>}
      </div>
    );
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 9 }} className="text-8xl">
        {crown ? "👑" : mine === undefined ? "🙈" : last?.place === 2 ? "🥈" : last?.place === 3 ? "🥉" : "🎯"}
      </motion.div>
      <div className="font-display text-outline text-3xl font-black">
        {crown ? (r.exact.includes(me.id) ? "В яблучко!" : "Найближче!") : mine === undefined ? "Без відповіді" : last?.place ? `Місце: ${last.place}` : "Мимо"}
      </div>
      <div className="card flex w-full flex-col gap-1">
        <div className="text-sm font-bold text-cream/60 uppercase">Правильна відповідь</div>
        <div className="font-display text-5xl font-black text-sun" data-testid="phone-answer">
          {formatWithUnit(r.answer, r.unit)}
        </div>
        {mine !== undefined && (
          <div className="font-bold">
            Твоя: {formatWithUnit(mine, r.unit)} · помилка {formatWithUnit(Math.abs(mine - r.answer), isYearUnit(r.unit) ? "" : r.unit)}
          </div>
        )}
      </div>
      {r.burned && r.winners.includes(me.id) && <div className="font-black text-buoy">🔥 Але помилка понад 10% — корона згоріла</div>}
      {pts !== 0 && (
        <div className={`sticker-sm px-4 py-1 text-2xl font-black ${pts > 0 ? "bg-mint text-ink" : "bg-buoy text-white"}`}>
          {pts > 0 ? "+" : ""}
          {pts}
        </div>
      )}
      <div className="font-bold text-cream/70">👑 Корон за гру: {g.crowns[me.id] ?? 0}</div>
    </div>
  );
}
