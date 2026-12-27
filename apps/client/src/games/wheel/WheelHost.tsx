import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { WHEEL_ALPHABET, WHEEL_POINTS, WHEEL_SECTORS, isWheelLetter, type WheelPublic, type WheelSectorKind } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { Backdrop, StageColumn } from "../../components/StageFit";
import { TvStage } from "../../components/TvStage";
import { FinalHost } from "../Final";
import { Chip, Scores } from "../common";
import { wheelLine } from "../narration";
import type { HostGameProps } from "../types";
import { phaseIn } from "../../lib/phase";
import { Board, Wheel, sectorPaint } from "./WheelView";
import { GlyphIcon } from "./glyphs";
import { paintStudio } from "./backdrop";
import "./wheel.css";

export function WheelHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<WheelPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? wheelLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <TvStage name="wheel" scene={<Backdrop paint={paintStudio} />} data-phase={g.phase}>
      <div className="flex h-full flex-col px-5 pt-1 pb-4">
        {g.phase === "scores" ? (
          <StageColumn className="w-full max-w-4xl">
            <Scores gained={g.gained} players={players} title={`Раунд ${g.round?.number}: підсумки`} />
          </StageColumn>
        ) : g.phase === "intro" ? (
          <Intro g={g} />
        ) : g.phase === "twist" || g.phase === "super" || g.phase === "superEnd" ? (
          <Super g={g} players={players} byId={byId} />
        ) : (
          <Play g={g} players={players} byId={byId} />
        )}
      </div>
    </TvStage>
  );
}

function useHostSounds(g: WheelPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round?.number}-${g.wheel.spin}-${g.last?.kind ?? ""}`;
    if (key === prev.current) return;
    prev.current = key;
    const l = g.last;
    if (g.phase === "roundIntro") sfx.gong();
    if (g.phase === "event" && l?.kind === "sector") {
      const kind = WHEEL_SECTORS[l.sector].kind;
      if (kind === "bankrupt" || kind === "bomb") sfx.boom();
      else sfx.sneaky();
    }
    if (g.phase === "event" && l?.kind === "box") {
      if (l.prize === "junk") sfx.boing();
      else if (l.opened) sfx.surprise();
      else sfx.coin();
    }
    if (g.phase === "box") sfx.creak();
    if (g.phase === "rush" && g.timer && g.timer.duration > 2000) sfx.horn();
    if (g.phase === "task") sfx.horn();
    if (g.phase === "letter" && g.wheel.sector !== null && WHEEL_SECTORS[g.wheel.sector].kind === "jackpot") sfx.drumroll(1.6);
    if (g.phase === "twist") sfx.gong();
    if (g.phase === "superEnd") sfx.victory();
    if (g.phase === "result" && l) {
      if (l.kind === "safe") sfx.clank();
      else if (l.kind === "steal") sfx.surprise();
      else {
        const good =
          (l.kind === "letter" && l.count > 0) || l.kind === "lantern" || (l.kind === "rush" && l.picks.some((p) => p.count)) || ((l.kind === "solve" || l.kind === "task") && l.ok);
        (good ? sfx.ding : sfx.wrong)();
        if (l.kind === "letter" && l.jackpot) sfx.fanfare();
        if ((l.kind === "solve" && l.ok) || (l.kind === "letter" && l.jackpot)) burst({ x: 0.7, y: 0.4, power: 1 });
      }
    }
    if (g.phase === "roundEnd") sfx.fanfare();
  }, [g]);
}

const n = (x: number) => x.toLocaleString("uk");

function Rule({ kind, title, text }: { kind: WheelSectorKind; title: string; text: string }) {
  const paint = sectorPaint(WHEEL_SECTORS.find((s) => s.kind === kind)!);
  return (
    <div className="flex items-center gap-4 text-left">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl" style={{ background: paint.bg, color: paint.fg }}>
        {kind === "points" ? <span className="font-display text-xl font-black">300</span> : <GlyphIcon kind={kind} size={34} />}
      </span>
      <p className="text-xl leading-snug font-bold">
        <b className="font-display text-sun">{title}</b> {text}
      </p>
    </div>
  );
}

function Intro({ g }: { g: WheelPublic }) {
  const { ref, box } = useBox();
  const size = Math.min(box.h, 620);
  const [angle, setAngle] = useState(0);
  useEffect(() => {
    const id = setTimeout(() => setAngle(1300), 400);
    return () => clearTimeout(id);
  }, []);
  return (
    <div ref={ref} className="grid min-h-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-10">
      <div className="wheel-stage h-full" style={{ width: size * 0.74, marginLeft: -box.left }}>
        {box.h > 0 && <Wheel angle={angle} spin={angle ? 1 : 0} duration={9000} size={size} highlight={null} aim={null} jackpot={g.jackpot} />}
      </div>
      <div className="tv-plate flex flex-col gap-4 !px-7 !py-6">
        <h1 className="font-display text-outline text-6xl font-black text-sun">Крути-верти</h1>
        <Rule kind="points" title="Ціль і крути." text="На телефоні біжать сектори — спини їх біля потрібного. Барабан стане там або поруч." />
        <Rule kind="jackpot" title="Джекпот росте" text="від кожної літери повз і від чужих банкрутств. Він між двома банкрутами." />
        <Rule kind="bankrupt" title="Сейф." text="Нажите можна сховати й віддати хід. Що не в сейфі — згорить у банкрута." />
        <Rule kind="thief" title="Перехоплення." text="Чужий хід? Приготуй свою літеру: якщо названа — повз, твоя забирає хід." />
        <Rule kind="blitz" title="Знаєш слово?" text="Називай цілком або ховай відгадку в кишеню. Після трьох раундів — супергра для всіх." />
        <div className="w-full max-w-xl">
          <TimerBar timer={g.timer} serverNow={g.serverNow} />
        </div>
      </div>
    </div>
  );
}

/** Відступ сцени ліворуч, px: барабан має дійти до самого краю */
const LEFT = 20;

/** Місце під гру */
function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ h: 0, left: LEFT, w: 1280 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setBox({ h: el.clientHeight, left: LEFT, w: el.clientWidth + LEFT * 2 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, box };
}

function Play({ g, players, byId }: { g: WheelPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const r = g.round;
  const { ref, box } = useBox();
  const spinMs = g.phase === "spinning" && g.timer ? g.timer.duration : 3600;
  const size = Math.min(box.h, box.w * 0.52, 860);
  const idle = g.phase === "spinning" || g.phase === "spin" || g.phase === "roundIntro" || g.phase === "roundEnd";
  const landed = !idle && g.wheel.sector !== null ? g.wheel.sector : null;
  const flash = g.phase === "result" && g.last && "letter" in g.last ? g.last.letter : null;
  const visible = size * 0.76;
  const col = box.w - visible - box.left - 24 - 36;
  return (
    <div ref={ref} className="grid min-h-0 flex-1 grid-cols-[auto_minmax(0,1fr)] gap-6">
      <div className="wheel-stage" style={{ width: visible, marginLeft: -box.left }}>
        {box.h > 0 && <Wheel angle={g.wheel.angle} spin={g.wheel.spin} duration={spinMs} size={size} highlight={landed} aim={g.phase === "spinning" ? g.wheel.aim : null} jackpot={g.jackpot} />}
      </div>
      <div className="tv-plate flex min-h-0 flex-col gap-3">
        {r && (
          <div className="flex h-[68px] shrink-0 items-center gap-3">
            <Chip>
              Раунд {r.number}/{r.total}
            </Chip>
            <Chip>{r.category}</Chip>
            {r.mult > 1 && <Chip className="bg-buoy text-white">Ставки ×{r.mult}</Chip>}
            <div className="ml-auto">{g.timer && ["spin", "letter", "lantern", "box", "rush", "task", "solve"].includes(g.phase) && <Timer timer={g.timer} serverNow={g.serverNow} size={66} sound />}</div>
          </div>
        )}
        {r && (
          <div className={`shrink-0 leading-snug font-bold ${box.h > 700 ? "text-3xl" : "text-2xl"}`}>
            {r.clue !== null ? (
              <span data-testid="clue">{r.clue}</span>
            ) : (
              <span data-testid="no-clue">
                Загадки немає — лише тема й клітинки.
                {r.gift && (
                  <>
                    {" "}
                    Подарована літера: <b className="text-sun">{r.gift}</b>
                  </>
                )}
              </span>
            )}
          </div>
        )}
        <Board board={g.board} max={col} flash={flash} />
        <Letters g={g} />
        <div className="flex min-h-0 flex-1 items-center">
          <motion.div key={`${g.phase}-${g.wheel.spin}-${g.last?.kind ?? ""}`} {...phaseIn} className="w-full">
            <Status g={g} byId={byId} />
          </motion.div>
        </div>
        <Players g={g} players={players} />
      </div>
    </div>
  );
}

function Letters({ g }: { g: WheelPublic }) {
  const shown = new Set(g.board.filter(Boolean) as string[]);
  return (
    <div className="flex shrink-0 gap-[3px]">
      {WHEEL_ALPHABET.map((l) => {
        const used = g.used.includes(l);
        const hit = used && shown.has(l);
        return (
          <span
            key={l}
            className={`font-display flex h-8 min-w-0 flex-1 items-center justify-center rounded text-[15px] font-black ${!used ? "bg-night-2" : hit ? "bg-mint text-night" : "text-cream/25 line-through"}`}
          >
            {l}
          </span>
        );
      })}
    </div>
  );
}

function Players({ g, players }: { g: WheelPublic; players: PlayerView[] }) {
  const cols = players.length <= 4 ? players.length : Math.ceil(players.length / 2);
  return (
    <div className="grid shrink-0 gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {players.map((p) => {
        const on = g.turn === p.id;
        const pts = g.roundPts[p.id] ?? 0;
        const safe = g.safe[p.id] ?? 0;
        return (
          <div key={p.id} className={`sticker-sm flex min-w-0 items-center gap-2 px-2 py-1.5 ${on ? "bg-sun text-[#1d120a]" : "bg-night-2"}`} data-alb={`wheel-${p.id}`}>
            <Avatar avatar={p.avatar} size={36} offline={!p.connected} bob={on} />
            <div className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-sm font-bold">{p.name}</span>
              <span className="flex items-baseline gap-2">
                <motion.span key={pts} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="font-display origin-left text-lg font-black">
                  {n(pts)}
                </motion.span>
                {safe > 0 && <span className="truncate text-sm font-black opacity-80">🔒{n(safe)}</span>}
              </span>
            </div>
            <span className="flex shrink-0 flex-col items-center text-base leading-none">
              {g.ready.includes(p.id) && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}>🎣</motion.span>}
              {g.pockets.includes(p.id) && <span>🤫</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

type Tone = "plain" | "good" | "bad" | "gold" | "task";
const EDGE: Record<Tone, string> = { plain: "var(--color-sky)", good: "var(--color-mint)", bad: "var(--color-buoy)", gold: "var(--color-sun)", task: "var(--color-grape)" };

/** Одне місце для всього, що відбувається: ліворуч знак, далі — головне й подробиці */
function Say({ tone = "plain", mark, title, children, testid }: { tone?: Tone; mark?: ReactNode; title: ReactNode; children?: ReactNode; testid?: string }) {
  return (
    <div className="flex items-center gap-5 border-l-[8px] py-1 pl-5" style={{ borderColor: EDGE[tone] }}>
      {mark && <span className="flex h-20 w-20 shrink-0 items-center justify-center text-6xl">{mark}</span>}
      <div className="min-w-0">
        <div className="font-display text-4xl leading-tight font-black" data-testid={testid}>
          {title}
        </div>
        {children && <div className="mt-1 text-xl font-bold opacity-80">{children}</div>}
      </div>
    </div>
  );
}

function SectorMark({ index }: { index: number }) {
  const s = WHEEL_SECTORS[index];
  const { bg, fg } = sectorPaint(s);
  return (
    <span className="flex h-20 w-20 items-center justify-center rounded-xl" style={{ background: bg, color: fg }}>
      {s.kind === "points" ? <span className="font-display text-2xl font-black">{s.value}</span> : s.kind === "double" ? <span className="font-display text-3xl font-black">×2</span> : <GlyphIcon kind={s.kind} size={52} />}
    </span>
  );
}

function Deltas({ delta, byId }: { delta: Record<string, number>; byId: Map<string, PlayerView> }) {
  return (
    <span className="flex flex-wrap gap-x-5">
      {Object.entries(delta).map(([id, d]) => (
        <span key={id} className={d > 0 ? "text-mint" : "text-buoy"}>
          {byId.get(id)?.name} {d > 0 ? "+" : "−"}
          {n(Math.abs(d))}
        </span>
      ))}
    </span>
  );
}

function Status({ g, byId }: { g: WheelPublic; byId: Map<string, PlayerView> }) {
  const name = (id: string) => byId.get(id)?.name ?? "";
  const who = name(g.turn ?? "");
  const idx = g.wheel.sector;
  const sector = idx !== null ? WHEEL_SECTORS[idx] : null;
  const l = g.last;
  const m = g.round?.mult ?? 1;
  switch (g.phase) {
    case "roundIntro":
      return (
        <Say tone="gold" title={`Раунд ${g.round?.number}`}>
          Літер у слові: {g.board.filter((c) => c === null || isWheelLetter(c)).length}. Починає {who}.{m > 1 ? " Усе вдвічі дорожче!" : ""}
        </Say>
      );
    case "spin":
      return (
        <Say title={`${who}, твій хід!`}>
          {(g.roundPts[g.turn!] ?? 0) > 0 ? "Крутити далі, сховати нажите в сейф чи назвати слово?" : "Ціль на телефоні й крути барабан"}
        </Say>
      );
    case "spinning":
      return (
        <Say title="Крутиться…">
          {g.wheel.aim !== null ? <>Приціл — {WHEEL_SECTORS[g.wheel.aim].kind === "points" ? WHEEL_SECTORS[g.wheel.aim].label : `«${WHEEL_SECTORS[g.wheel.aim].title}»`}. А решта — готуйте свою літеру!</> : "Решта — готуйте свою літеру на перехоплення!"}
        </Say>
      );
    case "letter":
    case "lantern":
      if (!sector) return null;
      return (
        <Say tone={sector.kind === "jackpot" ? "gold" : "plain"} mark={<SectorMark index={idx!} />} title={g.phase === "lantern" ? `${who} обирає клітинку` : `${who} називає літеру`}>
          {sector.kind === "points" ? `${n((sector.value ?? 0) * m)} за кожну таку в слові` : sector.kind === "jackpot" ? `Одна правильна літера — і ${n(g.jackpot)} твої!` : sector.text}
          {g.phase === "letter" && g.ready.length > 0 && <span className="text-sun"> · 🎣 {g.ready.length} чекає на промах</span>}
        </Say>
      );
    case "box":
      return (
        <Say tone="gold" mark={<SectorMark index={idx!} />} title={`${who}: ${n(g.box?.offer ?? 0)} чи скринька?`} testid="box">
          Зал радить: брати — <b className="text-cream">{g.box?.take.length}</b>, відкривати — <b className="text-sun">{g.box?.open.length}</b>
        </Say>
      );
    case "rush":
      return (
        <Say tone="gold" mark={<SectorMark index={idx!} />} title="Гуртом! Кожен — свою літеру" testid="rush">
          {n(WHEEL_POINTS.rush * m)} за кожну відкриту. Готово: {g.ready.length} з {[...byId.values()].filter((p) => p.connected).length}
        </Say>
      );
    case "event": {
      if (l?.kind === "box")
        return (
          <Say tone={l.prize === "junk" ? "bad" : "good"} mark={l.prize === "junk" ? "🥫" : l.opened ? "🎁" : "💰"} title={!l.opened ? `${name(l.by)} бере очки` : l.prize === "junk" ? "Мотлох!" : "Скринька відкрита!"} testid="box-result">
            {l.text} <Deltas delta={l.delta} byId={byId} />
          </Say>
        );
      if (l?.kind !== "sector") return null;
      const s = WHEEL_SECTORS[l.sector];
      return (
        <Say tone={s.tone === "sneaky" ? "bad" : "good"} mark={<SectorMark index={l.sector} />} title={`${s.title}!`}>
          {l.text} <Deltas delta={l.delta} byId={byId} />
        </Say>
      );
    }
    case "task": {
      const t = g.task;
      if (!t) return null;
      return (
        <Say tone="task" mark={<SectorMark index={idx!} />} title={<span className="text-3xl">{t.text}</span>} testid="task">
          {name(t.by)}: зараховано — +{WHEEL_POINTS.taskOk * m} і ще обертання, халтура — −{WHEEL_POINTS.taskFail * m}. 👍 {t.up.length} · 👎 {t.down.length}
          {t.done && <span className="text-sun"> · Виконано, голосуйте!</span>}
        </Say>
      );
    }
    case "solve":
      return (
        <Say tone="gold" mark="💡" title={`${who} називає слово!`}>
          Помилка — і все, що не в сейфі, летить у джекпот
        </Say>
      );
    case "result": {
      if (!l) return null;
      if (l.kind === "safe")
        return (
          <Say tone="good" mark="🔒" title={`${n(l.amount)} — у сейфі`}>
            {name(l.by)} віддає хід, зате цього вже не забрати
          </Say>
        );
      if (l.kind === "steal")
        return (
          <Say tone="good" mark="🎣" title={`${name(l.by)} перехоплює хід!`} testid="steal">
            Літера «{l.letter}»{l.count > 1 ? ` ×${l.count}` : ""} — є. +{n(l.gained)}
          </Say>
        );
      if (l.kind === "rush") {
        const hits = l.picks.filter((p) => p.count);
        return (
          <Say tone={hits.length ? "good" : "bad"} title={hits.length ? "Гуртом вийшло!" : "Гуртом — і всі повз"}>
            <span className="flex flex-wrap gap-x-5 gap-y-1">
              {l.picks.map((p) => (
                <span key={p.id} className={p.count ? "text-mint" : "opacity-60"}>
                  {name(p.id)}: {p.letter} {p.count ? `+${n(p.gained)}` : "—"}
                </span>
              ))}
            </span>
          </Say>
        );
      }
      if (l.kind === "letter") {
        if (!l.letter)
          return (
            <Say tone="bad" mark="⌛" title="Час вийшов">
              Джекпот росте до {n(g.jackpot)}
            </Say>
          );
        return l.count ? (
          <Say tone={l.jackpot ? "gold" : "good"} mark={<LetterMark ch={l.letter} ok />} title={l.jackpot ? `Джекпот! +${n(l.gained)}` : `Є${l.count > 1 ? `, аж ${l.count}` : ""}! +${n(l.gained)}`}>
            {name(l.by)} крутить ще раз{l.double ? " · подвоєння" : ""}
            {l.unison.length > 0 && <span className="text-sun"> · В унісон: {l.unison.map(name).join(", ")} +{WHEEL_POINTS.unison * m}</span>}
          </Say>
        ) : (
          <Say tone="bad" mark={<LetterMark ch={l.letter} />} title="Такої літери немає">
            Джекпот росте до {n(g.jackpot)}
          </Say>
        );
      }
      if (l.kind === "lantern")
        return (
          <Say tone="good" mark={<LetterMark ch={l.letter} ok />} title={`Світло є! +${n(l.gained)}`}>
            {name(l.by)} крутить ще раз
          </Say>
        );
      if (l.kind === "solve")
        return l.ok ? (
          <Say tone="gold" mark="🎉" title="Правильно!">
            {name(l.by)} +{n(l.gained)} за закриті літери
          </Say>
        ) : (
          <Say tone="bad" mark="❌" title={l.text ? `«${l.text}» — ні!` : "Час вийшов"}>
            {l.gained < 0 ? `${n(-l.gained)} очок летять у джекпот. ` : ""}Хід далі
          </Say>
        );
      if (l.kind === "task")
        return (
          <Say tone={l.ok ? "good" : "bad"} mark={l.ok ? "👍" : "👎"} title={l.ok ? "Зараховано!" : "Халтура!"}>
            {name(l.by)} {l.delta >= 0 ? "+" : "−"}
            {n(Math.abs(l.delta))} · {l.ok ? "крутить ще раз" : "хід далі"} ({l.up}:{l.down})
          </Say>
        );
      return null;
    }
    case "roundEnd":
      return (
        <div data-testid="round-end">
          <Say tone="gold" mark={g.winner ? <Avatar avatar={byId.get(g.winner)?.avatar ?? 0} size={76} bob /> : undefined} title={`${name(g.winner ?? "")} бере раунд!`}>
            Слово — <b data-testid="answer">{g.answer}</b>. Решті лишається сейф і половина з рук.
            {g.pocketResults.length > 0 && (
              <span className="mt-1 flex flex-wrap gap-x-5" data-testid="pocket-results">
                {g.pocketResults.map((p) => (
                  <span key={p.id} className={p.ok ? "text-mint" : "opacity-60"}>
                    🤫 {name(p.id)}: {p.text} {p.ok ? `+${n(p.gained)}` : "✖"}
                  </span>
                ))}
              </span>
            )}
          </Say>
        </div>
      );
    default:
      return null;
  }
}

function LetterMark({ ch, ok }: { ch: string; ok?: boolean }) {
  return <span className={`font-display flex h-20 w-16 items-center justify-center rounded-lg text-5xl font-black ${ok ? "bg-[#fff8e9] text-[#1d120a]" : "bg-buoy text-white line-through"}`}>{ch}</span>;
}

// ---------- Супергра ----------

function Super({ g, players, byId }: { g: WheelPublic; players: PlayerView[]; byId: Map<string, PlayerView> }) {
  const s = g.super!;
  const end = g.phase === "superEnd";
  const total = g.board.filter((c) => c === null || isWheelLetter(c)).length;
  const closed = g.board.filter((c) => c === null).length;
  const ticks = useRef(closed);
  useEffect(() => {
    if (g.phase === "super" && closed < ticks.current) sfx.flaps(0.25);
    ticks.current = closed;
  }, [closed, g.phase]);
  const solved = useRef(0);
  useEffect(() => {
    if (g.phase === "super" && s.solved.length > solved.current) sfx.coin();
    solved.current = s.solved.length;
  }, [s.solved.length, g.phase]);
  return (
    <motion.div {...phaseIn} key={g.phase} className="tv-plate m-auto flex min-w-[70%] flex-col items-center justify-center gap-6 !px-9 !py-7 text-center">
      <div className="flex items-center gap-4">
        <h2 className="font-display text-outline text-5xl font-black text-sun">Супергра</h2>
        <Chip>{g.round?.category}</Chip>
      </div>
      {g.phase === "twist" ? (
        <p className="max-w-4xl text-3xl leading-snug font-bold">
          Одне слово на всіх. Клітинки відкриваються самі, а відповідають усі одразу — з телефонів. Що раніше, то дорожче. Помилка — кілька секунд мовчання.
        </p>
      ) : (
        <>
          {g.round?.clue && (
            <p className="max-w-5xl text-3xl font-bold" data-testid="clue">
              {g.round.clue}
            </p>
          )}
          <Board board={g.board} max={1120} />
          {!end && (
            <div className="w-full max-w-3xl">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-xl font-bold opacity-70">Відповідь зараз коштує</span>
                <motion.span key={s.worth} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="font-display text-5xl font-black text-sun" data-testid="worth">
                  {n(s.worth)}
                </motion.span>
              </div>
              <div className="flex gap-1">
                {Array.from({ length: total }, (_, i) => (
                  <i key={i} className="h-4 flex-1 rounded-sm transition-colors" style={{ background: i < closed ? "var(--color-sun)" : "var(--color-night-3)" }} />
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            {players.map((p) => {
              const i = s.solved.findIndex((x) => x.id === p.id);
              const ok = i >= 0;
              return (
                <div key={p.id} className={`sticker-sm flex items-center gap-2 px-3 py-2 ${ok ? "bg-mint text-night" : "bg-night-2"}`}>
                  <Avatar avatar={p.avatar} size={44} offline={!p.connected} bob={ok} />
                  <div className="text-left leading-tight">
                    <div className="max-w-36 truncate text-base font-bold">{p.name}</div>
                    <div className="font-display text-xl font-black">{ok ? `+${n(s.solved[i].points)}` : s.misses[p.id] ? "✖".repeat(Math.min(5, s.misses[p.id])) : "…"}</div>
                  </div>
                </div>
              );
            })}
          </div>
          {end && (
            <p className="font-display text-3xl font-black" data-testid="super-end">
              {g.winner ? `Найшвидше — ${byId.get(g.winner)?.name}!` : "Ніхто не встиг. Слово перемогло."}
            </p>
          )}
        </>
      )}
    </motion.div>
  );
}
