import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GameMsg, WORDS_MIN, WORDS_SIZE, wordsAdjacent, type WordsPrivate, type WordsPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import type { PlayerView } from "../../lib/types";
import { WordsGrid, playerColor } from "./Grid";

type Send = (action: object) => void;

export function WordsPlayer({ room, state, players, me, priv }: PlayerGameProps<WordsPrivate>) {
  const g = useGamePublic<WordsPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);
  switch (g.phase) {
    case "play":
      return <Play key={g.round} g={g} me={me} priv={priv} players={players} send={send} />;
    case "roundEnd": {
      const pts = (g.wordPts[me.id] ?? 0) + (g.cellPts[me.id] ?? 0);
      return (
        <Watch room={room} emoji="🏁" title={`Раунд ${g.round} — фініш!`} text={`+${pts}: слова ${g.wordPts[me.id] ?? 0} і літери ${g.cellPts[me.id] ?? 0}`}>
          <MiniScores players={players} />
        </Watch>
      );
    }
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    default:
      return <Watch room={room} emoji="🏎️" title="Дивись на екран" text="Зараз пояснимо правила — і на старт!" />;
  }
}

const GAP = 0.025;
const CELL = (1 - GAP * (WORDS_SIZE - 1)) / WORDS_SIZE;

const VERDICT: Record<string, string> = {
  taken: "вже забрано",
  mine: "вже твоє",
  unknown: "такого слова немає в словнику",
  short: `щонайменше ${WORDS_MIN} літери`,
  path: "літери мають бути поруч",
};

function Play({ g, me, priv, players, send }: { g: WordsPublic; me: PlayerView; priv: WordsPrivate | null; players: PlayerView[]; send: Send }) {
  const [path, setPath] = useState<number[]>([]);
  const pathRef = useRef<number[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ active: boolean; moved: boolean }>({ active: false, moved: false });
  const color = playerColor(g.colors, me.id) ?? "#fff8ec";
  const set = (p: number[]) => {
    pathRef.current = p;
    setPath(p);
  };

  // Відповідь сервера на слово
  const [toast, setToast] = useState<{ seq: number; ok: boolean; text: string; word: string } | null>(null);
  const seen = useRef(priv?.last?.seq ?? 0);
  useEffect(() => {
    const l = priv?.last;
    if (!l || l.seq <= seen.current) return;
    seen.current = l.seq;
    if (l.verdict === "ok") {
      setToast({ seq: l.seq, ok: true, word: l.word, text: `+${l.points}${l.hunt ? " 🎯" : ""}${(l.combo ?? 1) > 1 ? ` 🔥×${l.combo}` : ""}` });
      buzz([20, 40, 20]);
    } else {
      const by = l.by ? players.find((p) => p.id === l.by)?.name : null;
      setToast({ seq: l.seq, ok: false, word: l.word, text: `${VERDICT[l.verdict] ?? "не вийшло"}${l.verdict === "taken" && by ? ` · ${by}` : ""}` });
      buzz(120);
    }
  }, [priv?.last, players]);

  const submit = (p = pathRef.current) => {
    if (p.length >= WORDS_MIN) send({ type: "word", cells: p });
    set([]);
  };

  /** Клітинка під пальцем — лише близько до центру, щоб по діагоналі не чіпляти сусідів */
  const cellAt = (x: number, y: number, strict: boolean) => {
    const r = gridRef.current?.getBoundingClientRect();
    if (!r) return -1;
    const fx = (x - r.left) / r.width;
    const fy = (y - r.top) / r.height;
    const col = Math.round((fx - CELL / 2) / (CELL + GAP));
    const row = Math.round((fy - CELL / 2) / (CELL + GAP));
    if (col < 0 || row < 0 || col >= WORDS_SIZE || row >= WORDS_SIZE) return -1;
    const cx = col * (CELL + GAP) + CELL / 2;
    const cy = row * (CELL + GAP) + CELL / 2;
    const lim = strict ? CELL * 0.42 : CELL * 0.6;
    return Math.hypot(fx - cx, fy - cy) <= lim ? row * WORDS_SIZE + col : -1;
  };

  const onDown = (e: React.PointerEvent) => {
    const i = cellAt(e.clientX, e.clientY, false);
    if (i < 0) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { active: true, moved: false };
    const p = pathRef.current;
    if (p.length && i === p[p.length - 1]) set(p.slice(0, -1));
    else if (p.length && !p.includes(i) && wordsAdjacent(p[p.length - 1], i)) set([...p, i]);
    else set([i]);
    buzz(8);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current.active) return;
    const i = cellAt(e.clientX, e.clientY, true);
    const p = pathRef.current;
    if (i < 0 || !p.length || i === p[p.length - 1]) return;
    if (p.length >= 2 && i === p[p.length - 2]) {
      set(p.slice(0, -1));
      drag.current.moved = true;
    } else if (!p.includes(i) && wordsAdjacent(p[p.length - 1], i)) {
      set([...p, i]);
      drag.current.moved = true;
      buzz(8);
    }
  };
  const onUp = () => {
    if (!drag.current.active) return;
    const moved = drag.current.moved;
    drag.current = { active: false, moved: false };
    // Провів пальцем — слово летить одразу; тицяв по літерах — чекаємо «Ок»
    if (moved && pathRef.current.length >= WORDS_MIN) submit();
  };

  const word = path.map((i) => g.grid[i]).join("");
  const mine = g.found.filter((f) => f.by === me.id);
  const pts = mine.reduce((s, f) => s + f.points, 0);

  return (
    <div className="flex flex-1 flex-col gap-3 select-none">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          {/* Полювання — на місці рядка раунду, щоб сітка не стрибала під пальцем */}
          {g.hunt ? (
            <motion.div
              key={g.hunt.word}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className={`inline-flex max-w-full items-center gap-2 rounded-lg px-2 text-sm leading-5 font-black text-ink ${g.hunt.by ? "bg-mint" : "bg-sun"}`}
              data-testid="words-hunt"
            >
              🎯 {g.hunt.by ? (g.hunt.by === me.id ? "Здобич твоя!" : "Уже спіймано") : "Полювання:"}
              <span className="font-display truncate tracking-wider">{g.hunt.word}</span>
            </motion.div>
          ) : (
            <div className="text-sm font-bold text-cream/60">
              Раунд {g.round}/{g.totalRounds}
              {g.multiplier > 1 ? ` · ×${g.multiplier}` : ""} · ⭐ — слово ×2
            </div>
          )}
          <div className="font-display text-2xl font-black">
            <span style={{ color }}>●</span> слів: {mine.length} · +{pts}
          </div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={60} />
      </div>
      <div className="relative flex h-16 items-center justify-center">
        <AnimatePresence mode="wait">
          {word ? (
            <motion.div key="w" initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="font-display text-outline text-5xl font-black tracking-wider" data-testid="current-word">
              {word}
            </motion.div>
          ) : toast ? (
            <motion.div
              key={toast.seq}
              initial={{ y: 10, opacity: 0, scale: 0.8 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className={`sticker-sm px-4 py-2 text-center text-lg font-black ${toast.ok ? "bg-mint text-ink" : "bg-buoy text-white"}`}
              data-testid="toast"
            >
              {toast.ok ? "✅ " : "✖ "}
              {toast.word} {toast.text}
            </motion.div>
          ) : g.hunt && !g.hunt.by ? (
            <motion.div key="hunt" initial={{ scale: 0.7 }} animate={{ scale: 1 }} className="sticker-sm bg-sun px-4 py-1.5 text-center font-black text-ink">
              <span className="font-display text-2xl tracking-wider">{g.hunt.word}</span> <span className="text-sm">— хто перший?</span>
            </motion.div>
          ) : (
            <motion.div key="hint" className="text-center text-lg font-bold text-cream/60">
              Веди пальцем по сусідніх літерах
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} className="mx-auto w-full max-w-[min(100%,56dvh)]">
        <WordsGrid ref={gridRef} grid={g.grid} owners={g.owners} gold={g.gold} colors={g.colors} path={path} pathColor={color} />
      </div>
      <div className="flex gap-3">
        <button className="btn-secondary flex-1 py-3 text-xl" onClick={() => set([])} disabled={!path.length} data-testid="word-clear">
          ✕ Стерти
        </button>
        <button className="btn-primary flex-[2] py-3 text-xl" onClick={() => submit()} disabled={path.length < WORDS_MIN} data-testid="word-ok">
          Ок ✓
        </button>
      </div>
      {mine.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid="my-words">
          {[...mine].reverse().map((f) => (
            <span key={f.word} className="rounded-lg px-2 py-0.5 text-sm font-black text-ink" style={{ background: color }}>
              {f.word}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
