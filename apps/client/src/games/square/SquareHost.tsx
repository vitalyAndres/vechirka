import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import { AVATARS, SQ_CHARGES, SQ_LAST, SQ_SECTORS, SQ_TWISTS, SQ_WEIGHTS, type SqPoint, type SqPublic } from "@vechirka/shared";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { Chip, FitColumn } from "../common";
import { FinalHost } from "../Final";
import { squareLine } from "../narration";
import type { HostGameProps } from "../types";
import { SqDoll, Yard, type SqFigure } from "./Yard";

/** Дітвора з двору — кольори, яких нема в гостей */
const KID_COLORS = ["#9aa3b5", "#b59a86", "#86a89a"];

/** Гості й дітвора разом — щоб за id знайти будь-чиє ім'я */
export function withKids(players: PlayerView[], g: SqPublic | null): Map<string, PlayerView> {
  const map = new Map(players.map((p) => [p.id, p]));
  for (const k of g?.kids ?? []) map.set(k.id, { id: k.id, name: k.name, avatar: -1, isVip: false, connected: true, score: 0, joinedAt: 0 });
  return map;
}
export function figuresOf(g: SqPublic, players: PlayerView[]): Map<string, SqFigure> {
  const map = new Map<string, SqFigure>();
  for (const p of players) map.set(p.id, { name: p.name, color: AVATARS[p.avatar]?.color ?? "#888888", head: AVATARS[p.avatar]?.emoji ?? "🙂" });
  g.kids.forEach((k, i) => map.set(k.id, { name: k.name, color: KID_COLORS[i % KID_COLORS.length], head: k.emoji }));
  return map;
}

export function SquareHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<SqPublic>(state);
  const byId = withKids(players, g);
  useNarration(g ? squareLine(g, byId) : null);
  useSounds(g);
  const figures = useMemo(() => (g ? figuresOf(g, players) : new Map<string, SqFigure>()), [g?.kids, players]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <FitColumn>
      <div className="sticker relative min-h-0 flex-1 overflow-hidden !rounded-2xl" data-testid="square" data-phase={g.phase}>
        <Yard room={room} g={g} figures={figures} />
        {g.phase !== "intro" && <Hud g={g} />}
        {g.phase === "intro" && (
          <Over dim>
            <Intro g={g} figures={figures} />
          </Over>
        )}
        {g.phase === "ready" && (
          <Over low>
            <Ready g={g} byId={byId} />
          </Over>
        )}
        {g.phase === "point" && g.point && <Point p={g.point} g={g} byId={byId} figures={figures} />}
      </div>
      <Ladder g={g} byId={byId} figures={figures} />
    </FitColumn>
  );
}

function Over({ children, dim, low }: { children: ReactNode; dim?: boolean; low?: boolean }) {
  return (
    <motion.div {...phaseIn} className={`absolute inset-0 grid justify-items-center p-4 ${low ? "items-end" : "items-center"} ${dim ? "bg-[#120c1ab0]" : ""}`}>
      {children}
    </motion.div>
  );
}

function Hud({ g }: { g: SqPublic }) {
  return (
    <div className="pointer-events-none absolute inset-x-4 top-3 flex items-start gap-2">
      <Chip>
        Розіграш {g.rally}/{g.rallies}
      </Chip>
      {g.twist && g.phase !== "ready" && <Chip className="bg-grape text-cream">{SQ_TWISTS[g.twist].title}</Chip>}
      {g.rally > g.rallies - SQ_LAST && <Chip className="bg-sun text-ink">Бали ×2</Chip>}
    </div>
  );
}

function Intro({ g, figures }: { g: SqPublic; figures: Map<string, SqFigure> }) {
  const crew = [...g.seats].reverse();
  return (
    <div className="card flex w-full max-w-5xl flex-col gap-4 p-5" data-testid="sq-intro">
      <div className="grid grid-cols-4 gap-3">
        {crew.map((id, i) => {
          const rank = 3 - i;
          const f = figures.get(id);
          return (
            <motion.div key={id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.25 }} className="flex flex-col items-center text-center">
              <SqDoll size={132} pick={{ color: f?.color ?? "#888888", head: f?.head ?? "🙂", rank }} />
              <h3 className="font-display text-2xl leading-tight font-black" style={{ color: SQ_SECTORS[rank].color }}>
                {SQ_SECTORS[rank].title}
              </h3>
              <p className="max-w-full truncate text-lg font-bold">{f?.name}</p>
            </motion.div>
          );
        })}
      </div>
      <div className="grid grid-cols-3 gap-3 border-t-2 border-dashed border-cream/25 pt-3">
        {SQ_CHARGES.map((k, i) => (
          <motion.div key={k} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 + i * 0.4 }} className="flex items-center gap-3">
            <SqDoll size={76} pick={{ ball: i + 1 }} className="shrink-0" />
            <p className="text-lg leading-snug font-bold">
              <b className="font-display block text-xl font-black">{SQ_WEIGHTS[k].title}</b>
              {SQ_WEIGHTS[k].text}
            </p>
          </motion.div>
        ))}
      </div>
      <p className="border-t-2 border-dashed border-cream/25 pt-3 text-center text-xl leading-snug font-bold text-balance">
        Дайте м'ячу раз ударитись об землю й відбийте в чужий квадрат. Другий відскок у вас, і ви знову Гімно, а нижчі ростуть.
      </p>
    </div>
  );
}

function Ready({ g, byId }: { g: SqPublic; byId: Map<string, PlayerView> }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const fresh = g.twist && (g.timer?.duration ?? 0) > 0;
  const king = byId.get(g.seats[3])?.name;
  return (
    <div className="flex items-stretch gap-3 text-center">
      {fresh && g.twist && (
        <div className="sticker bg-cream px-6 py-3 text-ink" data-testid="sq-twist">
          <div className="font-display text-3xl font-black">{SQ_TWISTS[g.twist].title}</div>
          <div className="max-w-[36ch] text-xl leading-tight font-bold">{SQ_TWISTS[g.twist].text}</div>
        </div>
      )}
      <div className="sticker flex items-center bg-sun px-6 py-3 text-ink">
        <span className="font-display text-3xl font-black">Подає {king}</span>
        <span className="font-display ml-4 text-3xl font-black tabular-nums">{Math.max(1, seconds)}</span>
      </div>
    </div>
  );
}

/** Чим саме скінчився розіграш */
export function why(p: SqPoint): string {
  if (!p.loser) return "Розіграш скасовано, усі лишаються на місцях";
  if (p.smudge) return "Вагу змінив свист із лавки";
  if (p.leap) return "Пружина перестрибнула від сусіда";
  if (p.kind === "lead") return "Свинець не прощає спізнень";
  if (p.kind === "feather") return "Перо впало зовсім поруч, але не там";
  if (p.kind === "spring") return "Двох відскоків пружини забракло";
  return "М'яч летів чесно, а ноги ні";
}

function Point({ p, g, byId, figures }: { p: SqPoint; g: SqPublic; byId: Map<string, PlayerView>; figures: Map<string, SqFigure> }) {
  const f = p.loser ? figures.get(p.loser) : null;
  const drop = g.bench.length ? "на лавку" : p.sector ? "у Гімно" : "";
  return (
    <motion.div {...phaseIn} className={`absolute inset-x-0 bottom-0 flex p-3 ${g.bench.length ? "pr-[23rem]" : "justify-center"}`}>
      <div className="card flex max-w-full items-center gap-4 px-6 py-3" data-testid="sq-point">
        {f && <SqDoll size={104} pick={{ color: f.color, head: f.head, rank: p.sector, flags: 8 }} className="-my-3" />}
        <div className="min-w-0">
          <div className="font-display truncate text-3xl leading-tight font-black text-sun">
            {!p.loser ? "Перегравати не будемо" : drop ? `${byId.get(p.loser)?.name}: ${drop}!` : `${byId.get(p.loser)?.name}: нижче вже нікуди`}
          </div>
          <div className="text-xl leading-snug font-bold">
            {why(p)}
            {p.by && byId.get(p.by) ? `. Удар: ${byId.get(p.by)!.name}` : ""}
          </div>
        </div>
        <div className="shrink-0 border-l-2 border-dashed border-cream/25 pl-4 text-center">
          <div className="font-display text-3xl leading-none font-black tabular-nums">{p.hits}</div>
          <div className="text-base font-bold">ударів</div>
        </div>
      </div>
    </motion.div>
  );
}

/** Драбина звань під двором і лавка. Лавка стоїть там, де на мить вискакує картка ставок */
function Ladder({ g, byId, figures }: { g: SqPublic; byId: Map<string, PlayerView>; figures: Map<string, SqFigure> }) {
  const gained = g.phase === "point" ? (g.point?.gained ?? {}) : {};
  return (
    <div className="flex h-14 shrink-0 gap-2" data-testid="sq-ladder">
      {[3, 2, 1, 0].map((s) => {
        const id = g.seats[s];
        const p = byId.get(id);
        const kid = id.startsWith("bot:");
        return (
          <motion.div key={id} layout transition={{ duration: 0.45 }} className="sticker-sm flex min-w-0 flex-1 items-center gap-2 bg-night-2 px-2.5" style={{ borderBottom: `7px solid ${figures.get(id)?.color}` }}>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="font-display block truncate text-sm font-black" style={{ color: SQ_SECTORS[s].color }}>
                {SQ_SECTORS[s].title}
                {s === 3 && g.reign > 1 ? ` ×${g.reign}` : ""}
              </span>
              <span className="block truncate text-base font-bold">{p?.name}</span>
            </span>
            {!kid && <span className={`font-display shrink-0 text-lg font-black tabular-nums ${gained[id] ? "text-sun" : ""}`}>{gained[id] ? `+${gained[id]}` : p?.score}</span>}
          </motion.div>
        );
      })}
      {g.bench.length > 0 && (
        <div className="sticker-sm flex w-[22.3rem] shrink-0 items-center gap-2 bg-night px-3">
          <span className="font-display text-sm font-black">Лавка</span>
          {g.bench.map((id) => (
            <span key={id} className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink text-xl leading-none" style={{ background: figures.get(id)?.color }} title={byId.get(id)?.name}>
              {figures.get(id)?.head}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function useSounds(g: SqPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.rally}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "rally") sfx.whistle();
    if (g.phase === "point" && g.point?.sector === 3 && g.point.loser) {
      sfx.surprise();
      burst({ x: 0.5, y: 0.35, power: 0.8 });
    }
  }, [g]);
}
