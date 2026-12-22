import { useState } from "react";
import { motion } from "framer-motion";
import {
  GameMsg,
  SEA_CARDS,
  SEA_DIRS,
  SEA_EVENTS,
  SEA_MODES,
  SEA_MOVE_STEPS,
  seaArea,
  seaCanPlace,
  seaPattern,
  seaShipCells,
  type SeaAction,
  type SeaCardKind,
  type SeaMode,
  type SeaPrivate,
  type SeaPublic,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import type { PlayerView } from "../../lib/types";
import { SeaMap, cellName, seaColor } from "./SeaMap";
import { shipIndex } from "./art";
import { RESULT_EMOJI, RESULT_TEXT } from "./SeaHost";

type Send = (a: SeaAction) => void;

export function SeaPlayer({ room, state, players, me, priv }: PlayerGameProps<SeaPrivate>) {
  const g = useGamePublic<SeaPublic>(state);
  if (!g || !priv) return null;
  const send: Send = (a) => room.send(GameMsg.Action, a);
  const color = seaColor(g.colors, me.id);

  switch (g.phase) {
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    case "intro":
      return <Watch room={room} emoji="🚢" title="Морський бій" text="Дивись на екран: зараз пояснимо, що тут і до чого" />;
    case "place":
      return <Place g={g} priv={priv} send={send} color={color} meId={me.id} />;
    case "event": {
      const e = SEA_EVENTS[g.event!];
      // Освітлений шматок моря видно й на телефоні — може, там твій корабель
      if (g.flare)
        return (
          <div className="flex flex-1 flex-col gap-3 text-center">
            <p className="font-display text-2xl font-black text-sun">
              {e.emoji} {e.title}
            </p>
            <SeaMap {...sea(g)} ships={priv.ships} myColor={color} />
            <p className="font-bold">{priv.ships.some((s) => s.cells.some((c) => g.flare!.decks.includes(c))) ? "Освітило й твій корабель! Може, маневр?" : e.text}</p>
          </div>
        );
      return <Watch room={room} emoji={e.emoji} title={e.title} text={e.text} />;
    }
    case "aim":
      return <Aim key={g.round} g={g} priv={priv} send={send} color={color} players={players} meId={me.id} />;
    case "resolve":
      return <Resolve g={g} priv={priv} meId={me.id} players={players} color={color} />;
  }
}

/** Спільне для всіх мап на телефоні */
const sea = (g: SeaPublic) => ({ size: g.size, cells: g.cells, owners: g.owners, colors: g.colors, near: g.near, sunk: g.sunk, merchant: g.merchant, flare: g.flare });

/** Розстановка: торкнись корабля, тоді — моря; ще раз по кораблю — повернути */
function Place({ g, priv, send, color, meId }: { g: SeaPublic; priv: SeaPrivate; send: Send; color: string; meId: string }) {
  const vote = g.votes[meId];
  const [picked, setPicked] = useState<number | null>(null);
  const [refused, setRefused] = useState(false);
  const ship = picked !== null ? priv.ships[picked] : undefined;
  const upright = !!ship && ship.cells.length > 1 && Math.max(...ship.cells) - Math.min(...ship.cells) >= g.size;

  const put = (cell: number, vertical: boolean) => {
    if (picked === null || !ship) return;
    // Упирається в край — підсуваємо, щоб уліз
    const len = ship.cells.length;
    const r = Math.min(Math.floor(cell / g.size), vertical ? g.size - len : g.size - 1);
    const c = Math.min(cell % g.size, vertical ? g.size - 1 : g.size - len);
    const cells = seaShipCells(g.size, r * g.size + c, len, vertical);
    if (!cells || !seaCanPlace(g.size, priv.ships, picked, cells)) {
      buzz([60, 40, 60]);
      setRefused(true);
      return;
    }
    buzz(15);
    setRefused(false);
    send({ type: "place", ship: picked, cell: cells[0], vertical });
  };
  const tap = (cell: number) => {
    const i = shipIndex(priv.ships, cell);
    if (i >= 0 && i !== picked) {
      buzz(10);
      setRefused(false);
      return setPicked(i);
    }
    if (i >= 0) return put(Math.min(...ship!.cells), !upright);
    if (picked !== null) put(cell, upright);
  };

  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(SEA_MODES) as SeaMode[]).map((m) => (
          <button
            key={m}
            data-mode={m}
            onClick={() => {
              buzz(10);
              send({ type: "mode", mode: m });
            }}
            className={`sticker-sm px-2 py-1.5 text-center ${vote === m ? "bg-sun text-[#1d120a]" : "bg-night-3 text-cream"}`}
          >
            <span className="font-display text-base font-black">
              {SEA_MODES[m].emoji} {SEA_MODES[m].title}
            </span>
            <span className="block text-xs leading-tight font-bold opacity-80">{m === "rounds" ? "хто набере більше" : "останній на плаву"}</span>
          </button>
        ))}
      </div>
      <SeaMap {...sea(g)} spare={345} ships={priv.ships} myColor={color} picked={priv.ready ? null : picked} onTap={priv.ready ? undefined : tap} />
      <p className={`min-h-10 text-center text-sm leading-tight font-bold ${refused ? "text-buoy" : "text-cream/75"}`} data-testid="place-hint">
        {priv.ready
          ? "⚓ Готово! Чекаємо на інших…"
          : refused
            ? "Не стане: свої кораблі не мають торкатися один одного"
            : picked === null
              ? "Торкнись корабля, щоб переставити. Чужих тут не видно — десь поруч є й вони"
              : "Торкнись моря — корабель стане туди. Ще раз по кораблю — повернеться"}
      </p>
      {!priv.ready && (
        <div className="mt-auto grid grid-cols-2 gap-3">
          <button
            disabled={priv.rerolls <= 0}
            onClick={() => {
              buzz(15);
              setPicked(null);
              setRefused(false);
              send({ type: "reroll" });
            }}
            className="btn-secondary px-2 py-3 text-base whitespace-nowrap"
          >
            🔀 Навмання ({priv.rerolls})
          </button>
          <button data-ready onClick={() => send({ type: "ready" })} className="btn-primary py-3">
            ⚓ Готово
          </button>
        </div>
      )}
    </div>
  );
}

function Aim({ g, priv, send, color, players, meId }: { g: SeaPublic; priv: SeaPrivate; send: Send; color: string; players: PlayerView[]; meId: string }) {
  const [card, setCard] = useState<SeaCardKind | null>(priv.aim?.card ?? null);
  const [cell, setCell] = useState<number | null>(null);
  const [cell2, setCell2] = useState<number | null>(null);
  const [vertical, setVertical] = useState(false);
  const [target, setTarget] = useState<string | null>(priv.aim?.target ?? null);
  // «Маневр»: замість пострілу обираємо свій цілий корабель і напрям
  const [moving, setMoving] = useState(false);
  const intact = priv.ships.filter((s) => !s.hits.length);
  const ship = moving && cell !== null ? intact.find((s) => s.cells.includes(cell)) : undefined;
  const toggleMove = () => {
    buzz(10);
    setMoving(!moving);
    setCard(null);
    setCell(null);
    setCell2(null);
  };
  // Флот на дні: привид стріляє двічі
  const ghost = priv.ships.every((s) => s.hits.length >= s.cells.length);
  const two = card === "double" || (ghost && !card);
  const info = card && !moving ? SEA_CARDS[card] : null;
  const nasty = info?.target === "player";
  const blind = priv.inked;
  const shape: SeaCardKind | null = card && !nasty ? card : null;

  const tap = (c: number) => {
    buzz(10);
    if (moving) return setCell(intact.some((s) => s.cells.includes(c)) ? c : null);
    if (two && cell !== null && cell2 === null && c !== cell) return setCell2(c);
    setCell(c);
    setCell2(null);
  };

  const preview = new Map<number, string>();
  if (moving) for (const c of (ship ? [ship] : intact).flatMap((s) => s.cells)) preview.set(c, ship ? "#ffc53d" : "#5cdbd3");
  else if (cell !== null) {
    const cells = two ? seaPattern(g.size, cell, "double", { cell2: cell2 ?? undefined }) : shape === "radar" ? seaArea(g.size, cell) : seaPattern(g.size, cell, shape === "torpedo" ? null : shape, { cell2: cell2 ?? undefined, vertical });
    if (shape === "torpedo") seaPattern(g.size, cell, "torpedo").forEach((c) => preview.set(c, "#ffc53d"));
    for (const c of cells) preview.set(c, "#ffc53d");
  } else if (priv.aim) for (const c of priv.aim.cells) preview.set(c, "#5cdbd3");

  const marks = new Map<number, string>();
  for (const r of priv.radar) marks.set(r.center, `📡${r.count}`);

  const ready = cell !== null && (card !== "double" || cell2 !== null) && (!nasty || target);
  const fire = () => {
    if (cell === null) return;
    buzz([20, 40, 20]);
    send({ type: "aim", cell, card: card ?? undefined, cell2: cell2 ?? undefined, vertical, target: target ?? undefined });
    setCell(null);
    setCell2(null);
  };

  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex min-h-5 items-center justify-between gap-2 text-sm leading-tight font-bold">
        <span>
          {g.totalRounds ? `Раунд ${g.round}/${g.totalRounds}` : `Раунд ${g.round} · 🔥 до талого`}
          {g.supply && " · 📦 +фішечка"}
          {g.event && ` · ${SEA_EVENTS[g.event].emoji} ${SEA_EVENTS[g.event].title}`}
        </span>
        <span className="shrink-0">{ghost ? "👻 два постріли" : priv.shield ? "🛡️ щит" : g.bounty === meId ? "👑 за тебе нагорода!" : ""}</span>
      </div>
      {priv.nudged && <p className="sticker-sm bg-sky px-3 py-1 text-center text-sm font-bold text-white">Місце було зайняте: твій корабель зсунуло поруч</p>}
      {blind && <p className="sticker-sm bg-ink px-3 py-1 text-center font-bold">🦑 Чорнило! Море не видно — стріляй наосліп</p>}
      {g.whirled.includes(meId) && <p className="sticker-sm bg-grape px-3 py-1 text-center font-bold">🌀 Вир: твій постріл віднесе вбік</p>}
      <SeaMap {...sea(g)} spare={345} lane ships={priv.ships} myColor={color} highlight={moving ? undefined : preview} picked={ship ? priv.ships.indexOf(ship) : null} cross={moving || (card && !two) ? null : (cell2 ?? cell)} marks={blind ? undefined : marks} blind={blind} onTap={tap} />
      <p className="text-center text-sm font-bold text-cream/70">
        {moving
          ? ship
            ? "Куди пливемо?"
            : intact.length
              ? "Торкнись свого цілого корабля"
              : "Цілих кораблів не лишилось"
          : priv.move
            ? `✔ Маневр обрано: ${SEA_DIRS[priv.move.dir].emoji}. Можна змінити, поки йде час`
            : two && cell !== null && cell2 === null
          ? `Ціль: ${cellName(g.size, cell)}. А друга?`
          : cell !== null
            ? `Ціль: ${cellName(g.size, cell)}${cell2 !== null ? ` і ${cellName(g.size, cell2)}` : ""}`
            : priv.aim
              ? "✔ Ціль обрано. Можна змінити, поки йде час"
              : g.round === 1
                ? "Торкнись моря — туди й стрілятимеш"
                : "Число — скільки палуб у сусідніх клітинках"}
      </p>
      {moving && (
        <button data-testid="sea-shoot" onClick={toggleMove} className="sticker-sm bg-sun px-3 py-1.5 text-sm font-black text-ink">
          🔥 Повернутись до стрільби
        </button>
      )}
      {ship && (
        <>
          <div className="grid grid-cols-4 gap-2">
            {SEA_DIRS.map((d, i) => (
              <button
                key={d.title}
                data-dir={i}
                aria-label={d.title}
                onClick={() => {
                  buzz([20, 40, 20]);
                  send({ type: "move", cell: cell!, dir: i });
                  setMoving(false);
                  setCell(null);
                }}
                className="sticker-sm bg-night-3 py-2 text-3xl transition active:scale-95"
              >
                {d.emoji}
              </button>
            ))}
          </div>
          <p className="text-center text-xs font-bold text-cream/70">До {SEA_MOVE_STEPS} клітинок. Скарб дорогою — твій, а міна — теж твоя.</p>
        </>
      )}
      {!moving && (priv.hand.length > 0 || (priv.moves > 0 && intact.length > 0)) && (
        <div className="flex gap-2">
          {priv.moves > 0 && intact.length > 0 && (
            <button data-testid="sea-move" onClick={toggleMove} className="sticker-sm flex flex-1 flex-col items-center bg-sky px-1 py-1 text-ink">
              <span className="text-2xl">⛵</span>
              <span className="text-xs font-black">Маневр ×{priv.moves}</span>
            </button>
          )}
          {priv.hand.map((k, i) => (
            <button
              key={`${k}-${i}`}
              data-card={k}
              onClick={() => {
                buzz(10);
                setCard(card === k ? null : k);
                setCell2(null);
                setTarget(null);
              }}
              className={`sticker-sm flex flex-1 flex-col items-center px-1 py-1 ${card === k ? "bg-sun text-ink" : SEA_CARDS[k].nasty ? "bg-buoy/80" : "bg-night-3"}`}
            >
              <span className="text-2xl">{SEA_CARDS[k].emoji}</span>
              <span className="text-xs font-black">{SEA_CARDS[k].title}</span>
            </button>
          ))}
        </div>
      )}
      {info && <p className="text-center text-xs font-bold text-cream/70">{info.text}</p>}
      {!moving && card === "salvo" && (
        <button onClick={() => setVertical(!vertical)} className="btn-secondary">
          ↻ {vertical ? "Вертикально" : "Горизонтально"}
        </button>
      )}
      {nasty && (
        <div className="flex flex-wrap justify-center gap-2">
          {players
            .filter((p) => p.id !== meId)
            .map((p) => (
              <button
                key={p.id}
                data-target={p.id}
                onClick={() => setTarget(p.id)}
                className={`sticker-sm px-3 py-1 font-black ${target === p.id ? "bg-sun text-ink" : "bg-night-3"}`}
                style={{ borderLeft: `6px solid ${seaColor(g.colors, p.id)}` }}
              >
                {p.name}
              </button>
            ))}
        </div>
      )}
      {!moving && <motion.button data-fire disabled={!ready} onClick={fire} whileTap={{ scale: 0.92 }} className="btn-primary mt-auto text-2xl">
        {card === "radar" ? "📡 Сканувати" : "🔥 Вогонь!"}
      </motion.button>}
    </div>
  );
}

function Resolve({ g, priv, meId, players, color }: { g: SeaPublic; priv: SeaPrivate; meId: string; players: PlayerView[]; color: string }) {
  const mine = g.shots.find((s) => s.by === meId);
  const myCells = new Set(priv.ships.flatMap((s) => s.cells));
  const hitMe = g.shots.filter((s) => s.by !== meId && s.cells.some((c, i) => myCells.has(c) && ["hit", "sunk", "shield"].includes(s.results[i])));
  const byId = new Map(players.map((p) => [p.id, p]));
  const radar = mine?.card === "radar" ? priv.radar[priv.radar.length - 1] : null;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <SeaMap {...sea(g)} ships={priv.ships} myColor={color} highlight={new Map(mine?.cells.map((c) => [c, "#ffe27a"]))} />
      {mine ? (
        <div className="sticker bg-cream p-3 text-ink">
          {mine.move && (
            <p className="font-display text-xl font-black">
              {priv.moved?.mine ? "💥 Маневр просто на міну!" : priv.moved?.steps ? `⛵ Маневр: корабель пройшов ${priv.moved.steps} кл.` : "⛵ Пливти нікуди — корабель лишився на місці"}
            </p>
          )}
          {priv.moved?.found && <p className="font-bold">🎁 Дорогою знайдено: {SEA_CARDS[priv.moved.found].emoji} {SEA_CARDS[priv.moved.found].title}</p>}
          {radar ? (
            <p className="font-display text-xl font-black">
              📡 Біля {cellName(g.size, radar.center)}: {radar.count} {radar.count === 1 ? "палуба" : radar.count >= 2 && radar.count <= 4 ? "палуби" : "палуб"}
            </p>
          ) : (
            mine.cells.map((c, i) => (
              <p key={c} className="font-display text-xl font-black">
                {RESULT_EMOJI[mine.results[i]]} {cellName(g.size, c)} — {RESULT_TEXT[mine.results[i]]}
              </p>
            ))
          )}
          {mine.found && <p className="font-bold">🎁 Знахідка: {SEA_CARDS[mine.found].emoji} {SEA_CARDS[mine.found].title}</p>}
          {mine.stolen && <p className="font-bold">🪝 Вкрадено: {SEA_CARDS[mine.stolen].emoji} {SEA_CARDS[mine.stolen].title}</p>}
          {!!mine.bounty && <p className="font-bold">👑 Нагорода за лідера: +{mine.bounty}</p>}
          {!!mine.streak && <p className="font-bold">🔥 Серія влучань: {mine.streak} поспіль</p>}
          {mine.points !== 0 && <p className="font-display text-2xl font-black">{mine.points > 0 ? `+${mine.points}` : mine.points}</p>}
        </div>
      ) : (
        <p className="text-center font-bold text-cream/70">Цього раунду без пострілу</p>
      )}
      {hitMe.length > 0 && (
        <p className="sticker-sm bg-buoy px-3 py-2 text-center font-black text-white">💥 По твоєму флоту стріляли: {hitMe.map((s) => byId.get(s.by)?.name).join(", ")}</p>
      )}
    </div>
  );
}
