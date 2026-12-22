import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { WHEEL_ALPHABET, WHEEL_POINTS, WHEEL_SECTORS, isWheelLetter, type WheelPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, Scores } from "../common";
import { wheelLine } from "../narration";
import type { HostGameProps } from "../types";
import { Board, Wheel, sectorColor } from "./WheelView";

export function WheelHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<WheelPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? wheelLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "scores") return <Scores gained={g.gained} players={players} title={`Раунд ${g.round?.number}: підсумки`} />;
  if (g.phase === "intro") return <Intro g={g} />;
  return <Play g={g} players={players} byId={byId} />;
}

function useHostSounds(g: WheelPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round?.number}-${g.wheel.spin}`;
    if (key === prev.current) return;
    prev.current = key;
    const l = g.last;
    if (g.phase === "roundIntro") sfx.gong();
    if (g.phase === "event" && l?.kind === "sector") {
      const s = WHEEL_SECTORS[l.sector];
      if (s.kind === "bankrupt" || s.kind === "bomb") sfx.boom();
      else if (s.tone === "sneaky") sfx.sneaky();
      else sfx.ding();
    }
    if (g.phase === "task") sfx.horn();
    if (g.phase === "result" && l) {
      const good = (l.kind === "letter" && l.count > 0) || l.kind === "lantern" || ((l.kind === "solve" || l.kind === "task") && l.ok);
      (good ? sfx.ding : sfx.wrong)();
      if (l.kind === "solve" && l.ok) burst({ x: 0.7, y: 0.4, power: 1 });
    }
    if (g.phase === "roundEnd") sfx.fanfare();
  }, [g]);
}

function Big({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">{children}</div>;
}

function Intro({ g }: { g: WheelPublic }) {
  const rules = [
    ["🎡", "Крути барабан з телефона й називай літеру. Є така — очки за кожну, і крутиш ще раз"],
    ["🔦🦝💣", "Бонуси: подвоєння, бліц, ліхтарик, злодюжка й бомба для суперників"],
    ["💸🏋️", "Підлянки й покарання: банкрут, щедрість, присідання, планка й пісні — інші оцінюють"],
    ["💡", "Знаєш слово — називай цілком! Вгадаєш — раунд твій, помилишся — очки згорять"],
    ["🤫", "Чужий хід? Сховай відгадку в кишеню: що раніше, то дорожча. Одна на раунд"],
  ] as const;
  return (
    <Big>
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: -3 }} transition={{ type: "spring", damping: 9 }}>
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 6, ease: "linear" }} className="inline-block text-8xl">
          🎡
        </motion.div>
        <h1 className="font-display text-outline mt-2 text-7xl font-black text-sun">Крути-верти</h1>
      </motion.div>
      <div className="grid max-w-7xl grid-cols-5 gap-4">
        {rules.map(([emoji, text], i) => (
          <motion.div
            key={i}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1, rotate: [-2, 1.5, -1, 2, -1.5][i] }}
            transition={{ delay: 0.3 + i * 0.25 }}
            className="sticker p-5 text-xl font-bold text-ink"
            style={{ background: ["var(--color-sun)", "var(--color-mint)", "var(--color-pink)", "var(--color-sky)", "var(--color-tangerine)"][i] }}
          >
            <div className="mb-2 text-5xl">{emoji}</div>
            {text}
          </motion.div>
        ))}
      </div>
      <div className="text-2xl font-black text-cream/80">3 раунди · у фіналі всі ставки вдвічі · слова — складні 😈</div>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </Big>
  );
}

/** Барабан — за розміром екрана: на 1280×720 повний не вміщається поруч зі словом */
function useWheelSize() {
  const measure = () => Math.round(Math.max(300, Math.min(540, window.innerWidth * 0.38, window.innerHeight - 250)));
  const [size, setSize] = useState(measure);
  useEffect(() => {
    const on = () => setSize(measure());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

function Play({ g, players, byId }: { g: WheelPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const r = g.round;
  const spinMs = g.phase === "spinning" && g.timer ? g.timer.duration : 4000;
  const size = useWheelSize();
  const landed = g.phase !== "spinning" && g.phase !== "spin" && g.wheel.sector !== null ? g.wheel.sector : null;
  const flash = g.phase === "result" && (g.last?.kind === "letter" || g.last?.kind === "lantern") ? g.last.letter : null;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[auto_minmax(0,1fr)] gap-8">
      <div className="flex flex-col items-center justify-center gap-4" style={{ width: size + 20 }}>
        <Wheel angle={g.wheel.angle} spin={g.wheel.spin} duration={spinMs} size={size} highlight={landed} />
        <Players g={g} players={players} />
      </div>
      <div className="flex min-h-0 flex-col gap-4">
        {r && (
          <div className="flex flex-wrap items-center gap-3">
            <Chip>
              Раунд {r.number}/{r.total}
            </Chip>
            <Chip className="bg-cream text-ink">📚 {r.category}</Chip>
            {r.mult > 1 && <Chip className="bg-buoy text-white">🔥 Фінал: ставки ×{r.mult}</Chip>}
            <div className="ml-auto">{g.timer && !["roundIntro", "spinning", "event", "result", "roundEnd"].includes(g.phase) && <Timer timer={g.timer} serverNow={g.serverNow} size={72} sound />}</div>
          </div>
        )}
        {r && (
          <motion.div key={r.number} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="sticker bg-night-2 px-6 py-4">
            {r.clue !== null ? (
              <>
                <div className="text-sm font-black tracking-wider text-cream/50 uppercase">Загадка</div>
                <div className="text-3xl font-bold" data-testid="clue">
                  {r.clue}
                </div>
              </>
            ) : (
              <>
                <div className="text-sm font-black tracking-wider text-cream/50 uppercase">🙈 Без загадки</div>
                <div className="text-3xl font-bold" data-testid="no-clue">
                  Лише тема «{r.category}» і клітинки.
                  {r.gift && (
                    <>
                      {" "}
                      Ведучий дарує літеру <span className="sticker-sm bg-sun px-2 text-ink">{r.gift}</span>
                    </>
                  )}
                </div>
              </>
            )}
          </motion.div>
        )}
        <div className="py-2">
          <Board board={g.board} max={820} flash={flash} />
        </div>
        <Letters g={g} />
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <Status key={`${g.phase}-${g.wheel.spin}-${g.last?.kind ?? ""}`} g={g} byId={byId} />
        </div>
      </div>
    </div>
  );
}

function Letters({ g }: { g: WheelPublic }) {
  const shown = new Set(g.board.filter(Boolean) as string[]);
  return (
    <div className="flex flex-wrap justify-center gap-1">
      {WHEEL_ALPHABET.map((l) => {
        const used = g.used.includes(l);
        const hit = used && shown.has(l);
        return (
          <span
            key={l}
            className={`font-display flex h-8 w-8 items-center justify-center rounded-lg text-lg font-black ${
              !used ? "bg-night-2 text-cream/70" : hit ? "bg-mint text-ink" : "bg-buoy/70 text-white line-through"
            }`}
          >
            {l}
          </span>
        );
      })}
    </div>
  );
}

function Players({ g, players }: { g: WheelPublic; players: PlayerView[] }) {
  return (
    <div className="flex w-full flex-wrap justify-center gap-2">
      {players.map((p) => {
        const on = g.turn === p.id;
        const pts = g.roundPts[p.id] ?? 0;
        return (
          <motion.div
            layout
            key={p.id}
            animate={{ y: on ? -6 : 0, scale: on ? 1.06 : 1 }}
            className={`sticker-sm flex items-center gap-2 py-1 pr-3 pl-1 ${on ? "bg-sun text-ink" : "bg-night-2"}`}
          >
            <Avatar avatar={p.avatar} size={38} offline={!p.connected} bob={on} />
            <div className="flex flex-col leading-tight">
              <span className="max-w-28 truncate text-sm font-bold">
                {g.pockets.includes(p.id) && "🤫 "}
                {p.name}
              </span>
              <motion.span key={pts} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className="font-display text-xl font-black">
                {pts}
              </motion.span>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

function Card({ children, className = "bg-cream text-ink" }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0, rotate: -4 }}
      animate={{ scale: 1, opacity: 1, rotate: -1 }}
      transition={{ type: "spring", damping: 12 }}
      className={`sticker flex max-w-3xl flex-col items-center gap-2 px-8 py-5 text-center ${className}`}
    >
      {children}
    </motion.div>
  );
}

function Status({ g, byId }: { g: WheelPublic; byId: Map<string, PlayerView> }) {
  const who = byId.get(g.turn ?? "")?.name ?? "";
  const name = (id: string) => byId.get(id)?.name ?? "";
  const sector = g.wheel.sector !== null ? WHEEL_SECTORS[g.wheel.sector] : null;
  const l = g.last;
  switch (g.phase) {
    case "roundIntro":
      return (
        <Card className="bg-sun text-ink">
          <div className="font-display text-6xl font-black">Раунд {g.round?.number}</div>
          <div className="text-2xl font-bold">
            Букв у слові: {g.board.filter((c) => c === null || isWheelLetter(c)).length}
            {g.round?.gift ? `, одну вже подаровано` : ""}. Хто розгадає?
          </div>
        </Card>
      );
    case "spin":
      return (
        <Card className="bg-night-2 text-cream">
          <div className="text-6xl">📱</div>
          <div className="font-display text-4xl font-black">{who}, крути барабан!</div>
          <div className="text-xl text-cream/70">…або називай слово цілком</div>
        </Card>
      );
    case "spinning":
      return (
        <Card className="bg-night-2 text-cream">
          <div className="font-display text-4xl font-black">🎡 Крутиться…</div>
        </Card>
      );
    case "letter":
    case "lantern":
      if (!sector) return null;
      return (
        <Card className="text-ink" key="sec">
          <div className="font-display text-5xl font-black" style={{ color: "#0d0720" }}>
            <span className="sticker-sm px-4" style={{ background: sectorColor(sector, g.wheel.sector!) }}>
              {sector.kind === "points" ? `${(sector.value ?? 0) * (g.round?.mult ?? 1)}` : `${sector.emoji} ${sector.title}`}
            </span>
          </div>
          <div className="text-2xl font-bold">
            {g.phase === "lantern" ? `${who} обирає клітинку, яку підсвітити` : `${who} називає літеру…`}
          </div>
          {sector.kind !== "points" && <div className="text-lg text-ink/70">{sector.text}</div>}
        </Card>
      );
    case "event": {
      if (!l || l.kind !== "sector") return null;
      const s = WHEEL_SECTORS[l.sector];
      return (
        <Card className={s.kind === "bankrupt" ? "bg-ink text-cream" : s.tone === "sneaky" ? "bg-buoy text-white" : "bg-lime text-ink"}>
          <div className="text-7xl">{s.emoji}</div>
          <div className="font-display text-5xl font-black">{s.title}!</div>
          <div className="text-2xl font-bold">{l.text}</div>
          <div className="flex flex-wrap justify-center gap-2">
            {Object.entries(l.delta).map(([id, d]) => (
              <span key={id} className={`sticker-sm px-3 py-1 text-lg font-black ${d > 0 ? "bg-mint text-ink" : "bg-night-2 text-cream"}`}>
                {name(id)} {d > 0 ? "+" : ""}
                {d}
              </span>
            ))}
          </div>
        </Card>
      );
    }
    case "task": {
      const t = g.task;
      if (!t) return null;
      return (
        <Card className="bg-grape text-cream">
          <div className="text-sm font-black tracking-wider uppercase opacity-70">
            {t.kind === "sport" ? "🏋️ Фізкульт-привіт" : "🎤 Артист"} · {name(t.by)}
          </div>
          <div className="font-display text-4xl font-black" data-testid="task">
            {t.text}
          </div>
          <div className="text-lg font-bold opacity-80">
            Зараховано: +{WHEEL_POINTS.taskOk * (g.round?.mult ?? 1)} і ще обертання. Халтура: −{WHEEL_POINTS.taskFail * (g.round?.mult ?? 1)} і хід далі.
          </div>
          <div className="flex gap-6 text-3xl font-black">
            <span>👍 {t.up.length}</span>
            <span>👎 {t.down.length}</span>
          </div>
          {t.done && <div className="sticker-sm bg-sun px-3 text-lg font-black text-ink">✅ Виконано! Голосуйте на телефонах</div>}
        </Card>
      );
    }
    case "solve":
      return (
        <Card className="bg-pink text-ink">
          <div className="text-6xl">💡</div>
          <div className="font-display text-4xl font-black">{who} називає слово цілком!</div>
          <div className="text-xl font-bold">Помилка — і всі очки раунду згорять…</div>
        </Card>
      );
    case "result": {
      if (!l) return null;
      if (l.kind === "letter") {
        if (!l.letter)
          return (
            <Card className="bg-night-2 text-cream">
              <div className="font-display text-4xl font-black">⌛ Час вийшов — хід далі</div>
            </Card>
          );
        return l.count ? (
          <Card className="bg-mint text-ink">
            <div className="font-display text-5xl font-black">
              ✅ Є «{l.letter}»{l.count > 1 ? ` ×${l.count}` : ""}!
            </div>
            <div className="text-2xl font-bold">
              {name(l.by)} +{l.gained}
              {l.double ? " (подвоєння!)" : ""} · крутить ще раз
            </div>
          </Card>
        ) : (
          <Card className="bg-buoy text-white">
            <div className="font-display text-5xl font-black">❌ Літери «{l.letter}» немає</div>
            <div className="text-2xl font-bold">Хід переходить далі</div>
          </Card>
        );
      }
      if (l.kind === "lantern")
        return (
          <Card className="bg-lime text-ink">
            <div className="font-display text-5xl font-black">
              🔦 «{l.letter}»{l.count > 1 ? ` ×${l.count}` : ""}
            </div>
            <div className="text-2xl font-bold">
              {name(l.by)} +{l.gained} · крутить ще раз
            </div>
          </Card>
        );
      if (l.kind === "solve")
        return l.ok ? (
          <Card className="bg-sun text-ink">
            <div className="font-display text-5xl font-black">🎉 Правильно!</div>
            <div className="text-2xl font-bold">
              {name(l.by)} +{l.gained} за закриті літери
            </div>
          </Card>
        ) : (
          <Card className="bg-buoy text-white">
            <div className="font-display text-4xl font-black">{l.text ? `❌ «${l.text}» — ні!` : "⌛ Не встигли"}</div>
            <div className="text-2xl font-bold">{l.gained < 0 ? `Згоріло ${-l.gained} очок. ` : ""}Хід далі</div>
          </Card>
        );
      if (l.kind === "task")
        return l.ok ? (
          <Card className="bg-mint text-ink">
            <div className="font-display text-5xl font-black">👍 Зараховано!</div>
            <div className="text-2xl font-bold">
              {name(l.by)} +{l.delta} · крутить ще раз ({l.up}:{l.down})
            </div>
          </Card>
        ) : (
          <Card className="bg-buoy text-white">
            <div className="font-display text-5xl font-black">👎 Халтура!</div>
            <div className="text-2xl font-bold">
              {name(l.by)} {l.delta} · хід далі ({l.up}:{l.down})
            </div>
          </Card>
        );
      return null;
    }
    case "roundEnd":
      return (
        <Card className="bg-sun text-ink">
          <div className="text-xl font-bold">Слово розгадано!</div>
          <div className="font-display text-6xl font-black" data-testid="answer">
            {g.answer}
          </div>
          {g.winner && (
            <div className="flex items-center gap-3 text-3xl font-black">
              <Avatar avatar={byId.get(g.winner)?.avatar ?? 0} size={56} bob />
              {name(g.winner)} виграє раунд!
            </div>
          )}
          {g.pocketResults.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2" data-testid="pocket-results">
              {g.pocketResults.map((p) => (
                <span key={p.id} className={`sticker-sm px-3 py-1 text-lg font-bold text-ink ${p.ok ? "bg-mint" : "bg-pink"}`}>
                  🤫 {name(p.id)}: {p.text} {p.ok ? `+${p.gained}` : "✖"}
                </span>
              ))}
            </div>
          )}
        </Card>
      );
    default:
      return null;
  }
}
