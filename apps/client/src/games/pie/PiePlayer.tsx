import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  GameMsg,
  PIE_BET_BOOM,
  PIE_BET_SAFE,
  PIE_CARDS,
  PIE_CHERRY_POINTS,
  PIE_PLAYABLE,
  type PieAction,
  type PieCardId,
  type PiePrivate,
  type PiePublic,
  type PieSlice,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer, TimerBar } from "../../components/Timer";
import { Avatar } from "../../components/Avatar";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { crackersWord, slicesWord } from "../narration";
import { CardFace } from "./PieArt";

type Send = (action: PieAction) => void;
type ById = Map<string, PlayerView>;

const ORDER = Object.keys(PIE_CARDS) as PieCardId[];

export function PiePlayer({ room, state, players, me, priv }: PlayerGameProps<PiePrivate>) {
  const g = useGamePublic<PiePublic>(state);
  const myTurn = !!priv?.canEat;
  const blown = g?.phase === "boom" && g.bite?.by === me.id;
  useEffect(() => {
    if (myTurn) buzz([60, 50, 60]);
  }, [myTurn]);
  useEffect(() => {
    if (blown) buzz([300, 80, 500]);
  }, [blown]);
  useEffect(() => {
    if (priv?.canNope) buzz(40);
  }, [priv?.canNope]);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);
  const byId: ById = new Map(players.map((p) => [p.id, p]));

  if (g.phase === "intro") return <Watch room={room} emoji="🥧" title="Дивись на екран" text="Зараз пояснимо правила — і до столу!" />;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "roundEnd")
    return (
      <Watch room={room} emoji={g.winner === me.id ? "🏆" : "🍽️"} title={g.winner === me.id ? "Пиріг твій!" : "Пиріг скінчився"} text={g.gained[me.id] ? `+${g.gained[me.id].toLocaleString("uk")} за цей пиріг` : undefined}>
        <MiniScores players={players} />
      </Watch>
    );
  if (!priv || !g.order.includes(me.id)) return <Watch room={room} emoji="🪑" title="Стілець уже несуть" text="Сядеш за стіл на наступному пирозі" />;
  if (blown) return <Blown />;
  if (priv.ghost) return <Ghost g={g} priv={priv} byId={byId} room={room} send={send} />;
  if (priv.hideMax !== null) return <Hide key={g.bite?.n} g={g} max={priv.hideMax} byId={byId} send={send} />;
  return <Eater g={g} priv={priv} me={me} players={players} byId={byId} send={send} />;
}

function Blown() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center" data-testid="pie-blown">
      <motion.div className="fixed inset-0 z-40 bg-buoy" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.9 }} style={{ pointerEvents: "none" }} />
      <motion.div initial={{ scale: 0 }} animate={{ scale: [0, 1.6, 1], rotate: [0, -20, 0] }} className="text-9xl">
        💥
      </motion.div>
      <div className="font-display text-outline text-5xl font-black text-buoy">Бабах!</div>
      <p className="text-xl font-bold text-cream/80">Це був не ізюм. Зараз станеш привидом кухні 👻</p>
    </div>
  );
}

// ---------- За столом ----------

function statusLine(g: PiePublic, me: string, byId: ById): string {
  const who = byId.get(g.current ?? "")?.name ?? "";
  if (g.phase === "deal") return "Твої карти. Нікому не показуй 🤫";
  if (g.bite && ["eat", "slice", "defuse", "boom"].includes(g.phase)) {
    const by = byId.get(g.bite.by)?.name ?? "";
    if (g.phase === "eat") return g.bite.by === me ? "Кусаєш… 😬" : `${by} кусає… 😬`;
    if (g.phase === "defuse") return `${by} ховає петарду 🧨`;
    if (g.phase === "boom") return `${by} вибуває 💥`;
    return g.bite.what === "cherry" ? "Вишенька 🍒" : "Пронесло 😮‍💨";
  }
  if (g.play) {
    const by = g.play.by === me ? "Ти" : (byId.get(g.play.by)?.name ?? "");
    return `${by}: ${PIE_CARDS[g.play.card].emoji} ${PIE_CARDS[g.play.card].title}`;
  }
  if (g.current === me) return g.eatsLeft > 1 ? `Твій хід! З'їсти ще ${slicesWord(g.eatsLeft)}` : "Твій хід!";
  return g.next === me ? `Їсть ${who}. Далі ти!` : `Їсть ${who}`;
}

function Eater({ g, priv, me, players, byId, send }: { g: PiePublic; priv: PiePrivate; me: PlayerView; players: PlayerView[]; byId: ById; send: Send }) {
  const [sel, setSel] = useState<PieCardId | null>(null);
  const myTurn = priv.canEat;
  const counts = ORDER.map((id) => [id, priv.hand.filter((c) => c === id).length] as const).filter(([, n]) => n > 0);
  const selected = sel && priv.hand.includes(sel) ? sel : null;
  const danger = g.left ? Math.round((g.crackers / g.left) * 100) : 0;
  const burning = g.pepper === me.id;

  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="pie-eater-screen" data-my-turn={myTurn || undefined}>
      <div className={`sticker-sm flex items-center justify-between gap-3 px-4 py-2 ${myTurn ? "bg-sun text-ink" : "bg-night-2"}`}>
        <div className="font-display text-xl leading-tight font-black">{statusLine(g, me.id, byId)}</div>
        {myTurn && <Timer timer={g.timer} serverNow={g.serverNow} size={52} />}
      </div>

      {burning && <div className="sticker-sm bg-pink px-3 py-1.5 text-center font-black text-ink">🌶️ Рот горить: цього ходу без карт</div>}
      {priv.known.length > 0 && <Known known={priv.known} />}

      <AnimatePresence>
        {priv.gotCard && (
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="sticker-sm flex items-center justify-center gap-2 bg-mint px-3 py-1.5 font-black text-ink" data-testid="pie-got">
            Нова карта: {PIE_CARDS[priv.gotCard].emoji} {PIE_CARDS[priv.gotCard].title}
          </motion.div>
        )}
        {g.phase === "slice" && g.bite?.by === me.id && g.bite.what === "cherry" && (
          <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="sticker-sm bg-pink px-3 py-1.5 text-center font-black text-ink">
            🍒 Вишенька! +{PIE_CHERRY_POINTS}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-3 gap-x-2.5 gap-y-2.5 pt-1" data-testid="pie-hand">
        {counts.map(([id, n]) => (
          <button
            key={id}
            className={`text-left transition ${selected === id ? "-translate-y-1.5 scale-105" : ""}`}
            data-card={id}
            aria-pressed={selected === id}
            onClick={() => setSel(selected === id ? null : id)}
          >
            <CardFace id={id} size="sm" count={n} dim={myTurn && !priv.playable.includes(id) && selected !== id} />
          </button>
        ))}
      </div>
      {!counts.length && <p className="py-6 text-center text-lg font-bold text-cream/60">Карт немає. Лишаються віра й шлунок.</p>}

      {selected && <CardSheet key={selected} id={selected} g={g} priv={priv} me={me} players={players} send={send} close={() => setSel(null)} />}

      <div className="mt-auto flex flex-col gap-2 pt-2">
        {priv.canMore && g.offer !== null && (
          <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="sticker flex flex-col gap-2 bg-night-2 p-3" data-testid="pie-more">
            <TimerBar timer={g.timer} serverNow={g.serverNow} />
            <p className="text-center text-sm font-bold">Ризик {danger}%. Бахне без вогнегасника — і ти привид</p>
            <div className="flex gap-2">
              <button
                className="btn-primary font-display flex-[2] py-4 text-xl"
                onClick={() => {
                  send({ type: "more" });
                  buzz([30, 30, 60]);
                }}
              >
                😋 Ще шматочок! +{g.offer}
              </button>
              <button className="btn-secondary flex-1 py-4 text-lg" onClick={() => send({ type: "enough" })}>
                Досить
              </button>
            </div>
          </motion.div>
        )}
        {g.phase === "react" && g.play && (
          <>
            {priv.canNope ? (
              <button
                className="btn-primary font-display w-full text-3xl"
                data-testid="pie-nope"
                onClick={() => {
                  send({ type: "nope" });
                  buzz([20, 30, 60]);
                }}
              >
                ✋ Відмовка!
              </button>
            ) : (
              <p className="text-center font-bold text-cream/60">{g.play.by === me.id ? "Чекаємо, чи хтось скаже «ні»…" : "Скасувати можна лише Відмовкою ✋"}</p>
            )}
            <TimerBar timer={g.timer} serverNow={g.serverNow} />
          </>
        )}
        {myTurn && (
          <button
            className="btn-primary font-display w-full py-5 text-3xl"
            data-testid="pie-bite"
            onClick={() => {
              setSel(null);
              send({ type: "eat" });
              buzz(50);
            }}
          >
            🍴 Відкусити
          </button>
        )}
        <div className="flex justify-center gap-4 text-base font-black text-cream/80">
          <span>🥧 {g.left}</span>
          <span>🧨 {g.crackers}</span>
          <span>Бахне: {danger}%</span>
        </div>
      </div>
    </div>
  );
}

const SLICE_LOOK = (s: PieSlice) => (s === "cracker" ? { emoji: "🧨", title: "Петарда!" } : s === "cherry" ? { emoji: "🍒", title: "Вишенька" } : PIE_CARDS[s]);

function Known({ known }: { known: PieSlice[] }) {
  return (
    <div className="sticker-sm bg-sky p-2 text-ink" data-testid="pie-known">
      <div className="mb-1 text-center text-sm font-black">👀 Наступні шматки знаєш лише ти</div>
      <div className="flex justify-center gap-2">
        {known.map((s, i) => {
          const l = SLICE_LOOK(s);
          return (
            <div key={i} className={`flex-1 rounded-xl border-2 border-ink px-1 py-1 text-center ${s === "cracker" ? "bg-buoy text-white" : "bg-cream"}`}>
              <div className="text-2xl leading-none">{l.emoji}</div>
              <div className="text-xs font-black">
                {i + 1}. {l.title}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Опис обраної карти й кнопка «Зіграти» */
function CardSheet({ id, g, priv, me, players, send, close }: { id: PieCardId; g: PiePublic; priv: PiePrivate; me: PlayerView; players: PlayerView[]; send: Send; close: () => void }) {
  const c = PIE_CARDS[id];
  const can = priv.playable.includes(id);
  const why = can
    ? null
    : id === "ext"
      ? "Грається сам"
      : id === "nope"
        ? "Кнопка з'явиться, коли хтось зіграє карту"
        : g.current !== me.id
          ? "Зіграєш у свій хід"
          : g.pepper === me.id
            ? "Рот горить: цього ходу без карт"
            : "Зараз не можна";
  const victims = g.order.filter((o) => o !== me.id && !g.out.includes(o) && (g.hands[o] ?? 0) > 0);
  function play(target?: string) {
    send({ type: "play", card: id, target });
    buzz([20, 40, 20]);
    close();
  }
  return (
    <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="sticker-sm flex flex-col gap-2 bg-night-3 p-3" data-testid="pie-sheet">
      <div className="text-lg leading-snug font-bold">
        <span className="font-display font-black">
          {c.emoji} {c.title}.
        </span>{" "}
        {c.text}
      </div>
      {can && PIE_PLAYABLE.includes(id) && id !== "steal" && (
        <button className="btn-secondary font-display w-full bg-mint text-xl text-ink" data-testid="pie-play-card" onClick={() => play()}>
          Зіграти
        </button>
      )}
      {can && id === "steal" && (
        <div className="grid grid-cols-2 gap-2">
          {victims.map((v) => {
            const p = players.find((x) => x.id === v);
            return (
              p && (
                <button key={v} className="btn-secondary flex items-center gap-2 px-2 py-2 text-base" data-victim={v} onClick={() => play(v)}>
                  <Avatar avatar={p.avatar} size={34} />
                  <span className="min-w-0 truncate">{p.name}</span>
                  <span className="ml-auto shrink-0 whitespace-nowrap text-sun">🃏{g.hands[v]}</span>
                </button>
              )
            );
          })}
        </div>
      )}
      {why && <div className="text-sm font-black text-cream/65">{why}</div>}
    </motion.div>
  );
}

// ---------- Ховаємо петарду ----------

function Hide({ g, max, byId, send }: { g: PiePublic; max: number; byId: ById; send: Send }) {
  const [pos, setPos] = useState(() => Math.floor(max / 2));
  const place = pos === 0 ? "Наступний шматок" : pos === max ? "Найдальший шматок" : `Перед нею ще ${slicesWord(pos)}`;
  const mine = g.eatsLeft > 1;
  function hide(p: number) {
    send({ type: "hide", pos: p });
    buzz([20, 40, 20]);
  }
  return (
    <div className="flex flex-1 flex-col gap-3 text-center" data-testid="pie-hide">
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-2xl font-black">Вогнегасник спрацював! 🧯</div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <p className="text-lg font-bold text-cream/80">Сховай петарду назад у пиріг. Ніхто не дізнається куди.</p>
      <div className="sticker flex flex-col items-center gap-2 bg-sun p-4 text-ink">
        <motion.div animate={{ rotate: [-6, 6, -6] }} transition={{ repeat: Infinity, duration: 1.2 }} className="text-5xl">
          🧨
        </motion.div>
        <div className="font-display text-2xl font-black" data-testid="pie-hide-place">
          {place}
        </div>
        <input type="range" min={0} max={max} value={pos} onChange={(e) => setPos(Number(e.target.value))} className="h-12 w-full accent-[var(--color-buoy)]" aria-label="Куди сховати петарду" />
        <div className="flex w-full justify-between text-sm font-black opacity-70">
          <span>близько</span>
          <span>далеко</span>
        </div>
      </div>
      <p className="font-bold text-cream/70">{mine ? "Обережно: наступний шматок теж їси ти!" : `Наступний шматок їсть ${byId.get(g.next ?? "")?.name ?? ""} 😈`}</p>
      <div className="mt-auto flex flex-col gap-2">
        <button className="btn-primary font-display w-full py-4 text-2xl" data-testid="pie-hide-ok" onClick={() => hide(pos)}>
          Сховати тут
        </button>
        <button className="btn-secondary font-display w-full" onClick={() => hide(Math.floor(Math.random() * (max + 1)))}>
          🎲 Навмання, не хочу знати
        </button>
      </div>
    </div>
  );
}

// ---------- Привид кухні ----------

function Ghost({ g, priv, byId, room, send }: { g: PiePublic; priv: PiePrivate; byId: ById; room: PlayerGameProps["room"]; send: Send }) {
  const danger = g.left ? Math.round((g.crackers / g.left) * 100) : 0;
  const open = ["turn", "react", "act", "eat"].includes(g.phase);
  const who = byId.get(g.bite?.by ?? g.current ?? "")?.name ?? "";
  return (
    <div className="flex flex-1 flex-col gap-4 text-center" data-testid="pie-ghost">
      <motion.div animate={{ y: [0, -12, 0], opacity: [0.75, 1, 0.75] }} transition={{ repeat: Infinity, duration: 2.8 }} className="text-6xl">
        👻
      </motion.div>
      <div className="font-display text-outline text-3xl font-black">Ти привид кухні</div>
      <p className="text-lg font-bold text-cream/75">
        {who && `Їсть ${who}. `}
        {crackersWord(g.crackers)} на {slicesWord(g.left)}, це {danger}%. Що буде?
      </p>
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ["boom", "💥", "Бахне", PIE_BET_BOOM, "var(--color-buoy)"],
            ["safe", "😮‍💨", "Пронесе", PIE_BET_SAFE, "var(--color-mint)"],
          ] as const
        ).map(([bet, emoji, title, pts, color]) => (
          <button
            key={bet}
            data-bet={bet}
            disabled={!open}
            aria-pressed={priv.bet === bet}
            className={`sticker flex flex-col items-center gap-1 p-4 text-ink transition ${!open ? "opacity-50" : priv.bet && priv.bet !== bet ? "opacity-55" : ""} ${priv.bet === bet ? "scale-105 ring-4 ring-sun" : ""}`}
            style={{ background: color }}
            onClick={() => {
              send({ type: "bet", bet });
              buzz(25);
            }}
          >
            <span className="text-5xl">{emoji}</span>
            <span className="font-display text-2xl font-black">{title}</span>
            <span className="text-base font-black opacity-75">+{pts}</span>
          </button>
        ))}
      </div>
      <button
        className="btn-secondary font-display w-full text-2xl disabled:opacity-40"
        data-testid="pie-boo"
        disabled={!priv.canBoo}
        onClick={() => {
          send({ type: "boo" });
          buzz([80, 40, 80]);
        }}
      >
        👻 Бу!
      </button>
      <p className="text-sm font-bold text-cream/60">«Бу!» лишає їдокові 5 секунд на роздуми. Лише раз на пиріг.</p>
      <div className="mt-auto">
        <ReactionBar room={room} />
      </div>
    </div>
  );
}
