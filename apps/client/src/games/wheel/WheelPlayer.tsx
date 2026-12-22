import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { GameMsg, WHEEL_ALPHABET, WHEEL_SECTORS, WHEEL_POINTS, WHEEL_SOLVE_MAX, type WheelPrivate, type WheelPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { AimBelt, Board } from "./WheelView";
import "./wheel.css";

/** Ширина табла на телефоні: без полів сторінки */
const boardMax = () => Math.min(360, window.innerWidth - 32);
const send = (room: Room, action: object) => room.send(GameMsg.Action, action);

export function WheelPlayer({ room, state, players, me, priv }: PlayerGameProps<WheelPrivate>) {
  const g = useGamePublic<WheelPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro")
    return <Watch room={room} emoji="🎡" title="Крути-верти!" text="У свій хід — ціль і крути. У чужий — готуй літеру: названа буде повз — хід твій." />;
  if (g.phase === "twist") return <Watch room={room} emoji="⚡" title="Супергра!" text="Слово відкривається саме. Впізнаєш — одразу пиши: що раніше, то дорожче." />;
  if (g.phase === "super") return <SuperForm g={g} room={room} priv={priv} />;
  if (g.phase === "superEnd") {
    const pts = priv?.superPoints;
    return <Watch room={room} emoji={g.winner === me.id ? "🏆" : pts ? "💰" : "🙈"} title={pts ? `Супергра: +${pts}` : "Цього разу без балів"} text={`Слово: ${g.answer}`} />;
  }
  if (g.phase === "scores" || g.phase === "roundEnd") {
    const n = g.gained[me.id] ?? 0;
    const pocket = g.pocketResults.find((p) => p.id === me.id);
    const about = pocket ? (pocket.ok ? ` · 🤫 Кишеня спрацювала: +${pocket.gained}!` : " · 🤫 У кишені було не те слово") : "";
    return (
      <Watch room={room} emoji={g.winner === me.id ? "🏆" : n ? "💰" : "🙈"} title={g.winner === me.id ? "Раунд твій!" : `За раунд: +${n}`} text={g.answer ? `Слово: ${g.answer}${about}` : undefined} />
    );
  }
  const mine = g.turn === me.id;
  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <div className="flex flex-1 flex-col gap-3">
      {g.round && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm font-bold text-cream/70">
            <span>
              {g.round.number}/{g.round.total} · {g.round.category}
            </span>
            <span className="sticker-sm flex gap-3 bg-night-2 px-3 py-1 font-black" data-testid="purse">
              <span className="text-sun">💰 {g.roundPts[me.id] ?? 0}</span>
              <span>🔒 {g.safe[me.id] ?? 0}</span>
            </span>
          </div>
          <div className="text-center text-sm font-bold text-cream/80">{g.round.clue ?? `🙈 Без загадки${g.round.gift ? ` · подарована літера ${g.round.gift}` : ""}`}</div>
          {g.phase !== "lantern" || !mine ? <Board board={g.board} max={boardMax()} /> : null}
        </div>
      )}
      <Action g={g} room={room} me={me} mine={mine} byId={byId} own={priv?.own ?? null} />
      {!mine && g.phase !== "roundIntro" && g.phase !== "result" && g.phase !== "task" && g.phase !== "rush" && g.phase !== "box" && <Pocket key={g.round?.number} g={g} room={room} mine={priv?.pocket ?? null} />}
    </div>
  );
}

function Action({ g, room, me, mine, byId, own }: { g: WheelPublic; room: Room; me: PlayerView; mine: boolean; byId: Map<string, PlayerView>; own: string | null }) {
  const who = byId.get(g.turn ?? "")?.name ?? "…";
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const sector = g.wheel.sector !== null ? WHEEL_SECTORS[g.wheel.sector] : null;

  if (g.phase === "task" && g.task) {
    const t = g.task;
    if (t.by === me.id)
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <div className="text-6xl">{t.emoji}</div>
          <div className="font-display text-outline text-3xl font-black">{t.text}</div>
          <div className="font-bold text-cream/70">Виконуй! Інші вирішать, чи зараховано.</div>
          <button
            className="btn-primary font-display w-full py-5 text-3xl"
            disabled={t.done}
            onClick={() => {
              buzz(30);
              send(room, { t: "done" });
            }}
            data-testid="task-done"
          >
            {t.done ? "⏳ Чекаємо оцінок…" : "✅ Готово!"}
          </button>
          <span className="font-display text-xl font-black tabular-nums">{seconds} с</span>
        </div>
      );
    const vote = t.up.includes(me.id) ? true : t.down.includes(me.id) ? false : null;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div className="text-sm font-bold text-cream/60">{who} виконує:</div>
        <div className="font-display text-2xl font-black">
          {t.emoji} {t.text}
        </div>
        <div className="grid w-full grid-cols-2 gap-3">
          <button
            className={`sticker py-6 text-2xl font-black ${vote === true ? "bg-mint text-ink" : "bg-night-2"}`}
            onClick={() => {
              buzz(20);
              send(room, { t: "vote", ok: true });
            }}
            data-testid="vote-up"
          >
            👍
            <br />
            Зараховано
          </button>
          <button
            className={`sticker py-6 text-2xl font-black ${vote === false ? "bg-buoy text-white" : "bg-night-2"}`}
            onClick={() => {
              buzz(20);
              send(room, { t: "vote", ok: false });
            }}
            data-testid="vote-down"
          >
            👎
            <br />
            Халтура
          </button>
        </div>
      </div>
    );
  }

  if (g.phase === "rush")
    return <Letters g={g} room={room} seconds={seconds} title="📣 Гуртом: твоя літера" hint={own ? `Обрано «${own}». Можна змінити` : "Вгадаєш — відкриється всім, очки тобі"} picked={own} action="own" />;
  if (g.phase === "box" && g.box) return <Box g={g} room={room} mine={mine} me={me} who={who} seconds={seconds} />;
  if (!mine && (g.phase === "spin" || g.phase === "spinning" || g.phase === "letter"))
    return (
      <Letters
        g={g}
        room={room}
        seconds={null}
        title="🎣 Літера на перехоплення"
        hint={own ? `Готово: «${own}». ${who} схибить — хід твій!` : `Грає ${who}. Схибить — хід забере найшвидша правильна літера`}
        picked={own}
        action="own"
      />
    );

  if (!mine) {
    const text =
      g.phase === "lantern"
              ? `${who} обирає клітинку`
              : g.phase === "solve"
                ? `${who} називає слово!`
                : g.phase === "roundIntro"
                  ? "Новий раунд! Читай загадку"
                  : "Дивись на екран";
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
        <motion.div animate={{ rotate: g.phase === "spinning" ? 360 : 0 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} className="text-6xl">
          🎡
        </motion.div>
        <div className="font-display text-2xl font-black">{text}</div>
      </div>
    );
  }

  if (g.phase === "spin") return <SpinPanel room={room} seconds={seconds} loose={g.roundPts[me.id] ?? 0} />;
  if (g.phase === "letter" && sector)
    return (
      <Letters
        g={g}
        room={room}
        seconds={seconds}
        title={sector.kind === "points" ? `${(sector.value ?? 0) * (g.round?.mult ?? 1)} за літеру` : sector.kind === "jackpot" ? `💎 Джекпот ${g.jackpot}` : `${sector.emoji} ${sector.title}`}
        hint={g.ready.length ? `🎣 На твій промах чекають: ${g.ready.length}` : undefined}
        picked={null}
        action="letter"
      />
    );
  if (g.phase === "lantern")
    return (
      <div className="flex flex-1 flex-col gap-3 text-center">
        <div className="font-display text-2xl font-black">🔦 Торкнись клітинки, яку відкрити</div>
        <Board board={g.board} max={boardMax()} onPick={(i) => send(room, { t: "lantern", index: i })} />
        <span className="font-display text-xl font-black tabular-nums">{seconds} с</span>
      </div>
    );
  if (g.phase === "solve") return <SolveForm room={room} seconds={seconds} />;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
      <div className="text-6xl">{g.phase === "spinning" ? "🎡" : "📺"}</div>
      <div className="font-display text-2xl font-black">{g.phase === "spinning" ? "Крутиться… дивись на екран!" : "Дивись на екран"}</div>
    </div>
  );
}

/** Чужий хід: відгадку можна сховати в кишеню — одну на раунд */
function Pocket({ g, room, mine }: { g: WheelPublic; room: Room; mine: WheelPrivate["pocket"] }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const worth = WHEEL_POINTS.pocket * g.board.filter((c) => c === null).length * (g.round?.mult ?? 1);
  if (mine)
    return (
      <p className="sticker-sm bg-night-2 px-3 py-2 text-center text-sm font-bold" data-testid="pocketed">
        🤫 У кишені: <b className="text-sun">{mine.text}</b> · якщо правильно, +{mine.points}
      </p>
    );
  if (!open)
    return (
      <button className="btn-secondary mt-auto py-2 text-base" onClick={() => setOpen(true)} data-testid="pocket-open">
        🤫 Знаю слово! Сховати в кишеню · <b className="text-sun">+{worth}</b>
      </button>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        buzz([20, 40]);
        send(room, { t: "pocket", text: text.trim() });
      }}
      className="sticker flex flex-col gap-2 bg-night-2 p-3"
      data-testid="pocket"
    >
      <span className="text-sm font-bold">
        🤫 Одна відгадка на раунд. Розкриється в кінці, зараз дає <b className="text-sun">+{worth}</b>
      </span>
      <div className="flex gap-2">
        <input
          className="input min-w-0 flex-1 py-2 text-lg"
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          maxLength={WHEEL_SOLVE_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Слово цілком"
        />
        <button className="btn-primary px-4 py-2 text-lg" disabled={!text.trim()}>
          Сховати
        </button>
      </div>
    </form>
  );
}

/** Свій хід: спинити вогник біля потрібного сектора, сховати нажите або назвати слово */
function SpinPanel({ room, seconds, loose }: { room: Room; seconds: number; loose: number }) {
  const [sent, setSent] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  useEffect(() => {
    if (box.current) setWidth(box.current.clientWidth);
  }, []);
  const sector = useRef(0);
  const onSector = useCallback((i: number) => (sector.current = i), []);
  const act = (action: object) => {
    setSent(true);
    send(room, action);
  };
  return (
    <div ref={box} className="flex flex-1 flex-col justify-center gap-2.5">
      <div className="flex items-baseline justify-between font-bold">
        <span className="font-display text-xl font-black">Твій хід!</span>
        <span className={`font-display text-xl font-black tabular-nums ${seconds <= 3 ? "text-buoy" : ""}`}>{seconds} с</span>
      </div>
      <AimBelt width={width} stopped={sent} onSector={onSector} />
      <motion.button
        whileTap={{ scale: 0.95 }}
        className="btn-primary font-display py-4 text-2xl font-black"
        disabled={sent}
        onClick={() => {
          buzz([30, 30, 60]);
          act({ t: "spin", aim: sector.current });
        }}
        data-testid="spin"
      >
        Крутити сюди!
      </motion.button>
      <p className="text-center text-sm font-bold text-cream/70">Барабан стане під міткою або за крок-два поруч</p>
      <div className="grid grid-cols-2 gap-3">
        <button
          className="btn-secondary flex-col px-2 py-3 text-base leading-tight font-black disabled:opacity-40"
          disabled={sent || !loose}
          onClick={() => {
            buzz(30);
            act({ t: "safe" });
          }}
          data-testid="safe"
        >
          🔒 {loose || "Очки"} у сейф
          <span className="block text-xs font-bold opacity-70">хід піде далі</span>
        </button>
        <button
          className="btn-secondary flex-col px-2 py-3 text-base leading-tight font-black"
          disabled={sent}
          onClick={() => {
            buzz(20);
            act({ t: "solve" });
          }}
          data-testid="solve"
        >
          💡 Знаю слово!
          <span className="block text-xs font-bold opacity-70">{loose ? `помилка спалить ${loose}` : "назвати цілком"}</span>
        </button>
      </div>
    </div>
  );
}

/** Клавіатура з усіх літер: назвати свою, приготувати на перехоплення або «Гуртом» */
function Letters({ g, room, seconds, title, hint, picked, action }: { g: WheelPublic; room: Room; seconds: number | null; title: string; hint?: string; picked: string | null; action: "letter" | "own" }) {
  const [sent, setSent] = useState<string | null>(null);
  const mine = action === "letter";
  const chosen = mine ? sent : picked;
  const shown = new Set(g.board.filter(Boolean) as string[]);
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-lg leading-tight font-black text-sun">{title}</span>
        {seconds !== null && <span className={`font-display text-2xl font-black tabular-nums ${seconds <= 3 ? "text-buoy" : ""}`}>{seconds} с</span>}
      </div>
      {hint && <p className="text-sm leading-tight font-bold text-cream/75">{hint}</p>}
      <div className={mine ? "grid grid-cols-6 gap-1.5" : "wheel-keys"} data-testid={mine ? "keyboard" : "own-keyboard"}>
        {WHEEL_ALPHABET.map((l) => {
          const used = g.used.includes(l);
          return (
            <button
              key={l}
              disabled={used || (mine && !!sent)}
              onClick={() => {
                if (mine) setSent(l);
                buzz(25);
                send(room, { t: action, letter: l });
              }}
              className={`font-display rounded-lg border-2 border-ink font-black ${mine ? "py-2 text-2xl" : "py-2 text-lg"} ${
                used ? (shown.has(l) ? "bg-mint/40 text-cream/60" : "bg-night-3 text-cream/25") : chosen === l ? "bg-sun text-[#1d120a]" : "bg-[#fff8e9] text-[#1d120a] active:bg-sun"
              }`}
              data-letter={l}
            >
              {l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Скринька: гравець вирішує, решта радить */
function Box({ g, room, mine, me, who, seconds }: { g: WheelPublic; room: Room; mine: boolean; me: PlayerView; who: string; seconds: number }) {
  const b = g.box!;
  const [sent, setSent] = useState(false);
  const vote = b.take.includes(me.id) ? "take" : b.open.includes(me.id) ? "open" : null;
  const act = (open: boolean) => {
    buzz([20, 30, 20]);
    if (mine) setSent(true);
    send(room, { t: "box", open });
  };
  return (
    <div className="flex flex-1 flex-col justify-center gap-4 text-center">
      <div className="text-7xl">🎁</div>
      <div className="font-display text-2xl font-black">{mine ? "Очки чи скринька?" : `Що порадиш? Вирішує ${who}`}</div>
      <p className="text-sm font-bold text-cream/70">Усередині — тисяча, подвоєння, літера, частування для всіх… або мотлох, і хід піде далі.</p>
      <div className="grid grid-cols-2 gap-3">
        <button className={`sticker py-5 text-xl font-black ${vote === "take" ? "bg-mint text-night" : "bg-night-2"}`} disabled={sent} onClick={() => act(false)} data-testid="box-take">
          💰 {mine ? `Беру ${b.offer}` : "Бери!"}
          <span className="block text-sm font-bold opacity-70">радять: {b.take.length}</span>
        </button>
        <button className={`sticker py-5 text-xl font-black ${vote === "open" ? "bg-sun text-[#1d120a]" : "bg-night-2"}`} disabled={sent} onClick={() => act(true)} data-testid="box-open">
          🎁 {mine ? "Відкриваю" : "Відкривай!"}
          <span className="block text-sm font-bold opacity-70">радять: {b.open.length}</span>
        </button>
      </div>
      <span className="font-display text-xl font-black tabular-nums">{seconds} с</span>
    </div>
  );
}

/** Супергра: відповідають усі, кожен у своєму телефоні */
function SuperForm({ g, room, priv }: { g: WheelPublic; room: Room; priv: WheelPrivate | null }) {
  const [text, setText] = useState("");
  const { seconds: lock } = useCountdown(priv?.lockedUntil ? { endsAt: priv.lockedUntil, duration: 1 } : null, g.serverNow);
  if (priv?.superPoints != null)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <div className="text-7xl">🤐</div>
        <div className="font-display text-3xl font-black text-sun">+{priv.superPoints}</div>
        <p className="font-bold">Правильно! Тільки не підказуй уголос.</p>
      </div>
    );
  return (
    <form
      className="flex flex-1 flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim() || lock > 0) return;
        buzz(30);
        send(room, { t: "word", text: text.trim() });
        setText("");
      }}
    >
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-bold text-cream/70">Супергра · {g.round?.category}</span>
        <span className="font-display text-2xl font-black text-sun">{g.super?.worth}</span>
      </div>
      {g.round?.clue && <p className="text-center text-sm font-bold">{g.round.clue}</p>}
      <Board board={g.board} max={boardMax()} />
      <input
        className="input text-center text-2xl"
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="send"
        maxLength={WHEEL_SOLVE_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Слово цілком"
        data-testid="super-input"
      />
      <button className="btn-primary font-display py-4 text-2xl" disabled={!text.trim() || lock > 0} data-testid="super-send">
        {lock > 0 ? `❌ Ні. Чекай ${lock} с` : "Це воно!"}
      </button>
    </form>
  );
}

function SolveForm({ room, seconds }: { room: Room; seconds: number }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sent) return;
    setSent(true);
    send(room, { t: "word", text: text.trim() });
  };
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col justify-center gap-3">
      <div className="font-display text-center text-2xl font-black">💡 Яке це слово?</div>
      <input
        className="input text-center text-2xl"
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="characters"
        spellCheck={false}
        enterKeyHint="send"
        maxLength={WHEEL_SOLVE_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Пиши слово цілком"
        data-testid="solve-input"
      />
      <button className="btn-primary font-display py-4 text-2xl" disabled={!text.trim() || sent} data-testid="solve-send">
        Відповісти · {seconds} с
      </button>
      <p className="text-center text-sm text-cream/50">Помилишся — усе, що не в сейфі, полетить у джекпот.</p>
    </form>
  );
}
