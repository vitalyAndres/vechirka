import { useEffect, useRef, useState, type ReactNode } from "react";
import { AVATARS, CLAW_POINTS, CLAW_TWISTS, type ClawPublic } from "@vechirka/shared";
import { motion } from "framer-motion";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { clawLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, FitColumn } from "../common";
import type { HostGameProps } from "../types";
import { ClawArena, ClawDoll, FingerDoll, ToyDoll } from "./Arena";

/** Гравці й боти разом — щоб за id знайти будь-чиє ім'я */
export function withClawBots(players: PlayerView[], g: ClawPublic | null): Map<string, PlayerView> {
  const map = new Map(players.map((p) => [p.id, p]));
  for (const b of g?.bots ?? []) map.set(b.id, { id: b.id, name: b.name, avatar: -1, isVip: false, connected: true, score: 0, joinedAt: 0 });
  return map;
}
const headOf = (g: ClawPublic, byId: Map<string, PlayerView>, id: string) => g.bots.find((b) => b.id === id)?.emoji ?? AVATARS[byId.get(id)?.avatar ?? 0]?.emoji ?? "🙂";

export function ClawHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<ClawPublic>(state);
  const byId = withClawBots(players, g);
  useNarration(g ? clawLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const names = new Map(g.reveal.map(([n, id]) => [n, byId.get(id)?.name ?? ""]));
  return (
    <FitColumn>
      <div className="sticker relative min-h-0 flex-1 overflow-hidden !rounded-2xl">
        <ClawArena room={room} twist={g.twist} curtain={g.phase === "intro" || g.phase === "hide"} screws={[g.screws, g.screwsNeed]} names={names} />
        <Hud g={g} byId={byId} />
        {g.phase === "intro" && (
          <Over>
            <Intro />
          </Over>
        )}
        {g.phase === "hide" && (
          <Over>
            <Hide g={g} byId={byId} />
          </Over>
        )}
        {g.phase === "roundEnd" && g.result && <Result g={g} byId={byId} />}
      </div>
      <Roster g={g} byId={byId} />
    </FitColumn>
  );
}

function Over({ children }: { children: ReactNode }) {
  return (
    <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-4">
      {children}
    </motion.div>
  );
}

function Hud({ g, byId }: { g: ClawPublic; byId: Map<string, PlayerView> }) {
  if (g.phase === "intro") return null;
  const twist = g.twist && CLAW_TWISTS[g.twist];
  const live = g.phase === "round";
  return (
    <div className="pointer-events-none absolute inset-x-4 top-3 flex items-start gap-2">
      <Chip>
        Раунд {g.round}/{g.rounds}
      </Chip>
      {twist && (
        <Chip className="bg-grape text-cream">
          {twist.emoji} {twist.title}
        </Chip>
      )}
      {live && g.op && (
        <Chip className="max-w-72 truncate bg-buoy text-white">
          🪝 {headOf(g, byId, g.op)} {byId.get(g.op)?.name}
        </Chip>
      )}
      <div className="ml-auto flex items-start gap-2">
        {live && (
          <>
            <Chip className={g.coins <= 2 ? "bg-buoy text-white" : "bg-sun text-ink"}>
              <span className="tabular-nums" data-testid="claw-coins">
                🪙 {g.coins}
              </span>
            </Chip>
            <Chip className={g.door ? "bg-lime text-ink" : undefined}>{g.door ? `🚪 ще пролізе: ${g.spots}` : g.screws >= g.screwsNeed ? "🚪 заклинило" : `🔩 ${g.screws}/${g.screwsNeed}`}</Chip>
            <Timer timer={g.timer} serverNow={g.serverNow} size={64} sound />
          </>
        )}
      </div>
    </div>
  );
}

function Intro() {
  const steps = [
    {
      title: "Не ворушись",
      text: "Ти — одна з однакових іграшок. Стоїш — не відрізнити. За великим ведмедем тебе не видно зовсім.",
      art: (
        <>
          <ToyDoll look={0} size={92} className="-mr-7" />
          <ToyDoll look={0} size={92} walk className="z-10 -mr-7" />
          <ToyDoll look={0} size={92} />
        </>
      ),
    },
    {
      title: "Відкрути дверцята",
      text: "Збирайте гвинтики. Вистачить — дверцята впадуть, але пролізе лише половина.",
      art: <ToyDoll look={3} size={122} walk />,
    },
    {
      title: "Борсайся",
      text: "Клешня вхопила — тисни кнопку щосили. Не вирвешся до лотка — кінець.",
      art: (
        <span className="relative block h-32 w-28">
          <ToyDoll look={2} held size={98} className="absolute bottom-0 left-2" />
          <ClawDoll open={0.45} size={96} className="absolute -top-6 left-2" />
        </span>
      ),
    },
    {
      title: "Здавай друзів",
      text: "Після лотка ти по той бік скла. Тицяй пальцем, де ховаються інші. Або бреши.",
      art: <FingerDoll color="#3478f6" size={124} />,
    },
  ];
  return (
    <div className="card flex max-w-6xl flex-col gap-3 p-5">
      <div className="grid grid-cols-4 gap-5">
        {steps.map((s) => (
          <div key={s.title} className="flex flex-col items-center text-center">
            <div className="flex h-32 items-end justify-center">{s.art}</div>
            <h3 className="font-display mt-2 text-xl leading-tight font-black text-sun">{s.title}</h3>
            <p className="mt-1 text-base leading-snug font-bold text-balance">{s.text}</p>
          </div>
        ))}
      </div>
      <p className="border-t-2 border-dashed border-cream/25 pt-3 text-center text-base font-bold text-cream/80">За клешнею щораунду хтось новий. Жетонів обмаль, а двічі можна гупнути по автомату: хто ворухнеться — писне</p>
    </div>
  );
}

function useSecondsTo(g: ClawPublic) {
  const [, tick] = useState(0);
  const offset = useRef(0);
  useEffect(() => {
    offset.current = g.serverNow - Date.now();
  }, [g.serverNow]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);
  return g.timer ? Math.max(0, Math.ceil((g.timer.endsAt - (Date.now() + offset.current)) / 1000)) : 0;
}

function Hide({ g, byId }: { g: ClawPublic; byId: Map<string, PlayerView> }) {
  const s = useSecondsTo(g);
  const prev = useRef(s);
  useEffect(() => {
    if (s !== prev.current && s > 0 && s <= 3) sfx.tickUrgent();
    prev.current = s;
  }, [s]);
  const twist = g.twist && CLAW_TWISTS[g.twist];
  return (
    <div className="flex items-center gap-6">
      <div className="card flex max-w-3xl flex-col gap-4 p-6">
        <div className="flex items-center gap-4">
          <ClawDoll size={112} className="-my-2" />
          <div className="min-w-0">
            <div className="text-xl font-bold text-cream/75">За клешнею цього раунду</div>
            <div className="font-display truncate text-4xl leading-tight font-black text-sun">
              {g.op && headOf(g, byId, g.op)} {g.op && byId.get(g.op)?.name}
            </div>
            <div className="mt-1 text-lg font-bold">Решта — ховайтеся! Мапа у вас на телефонах</div>
          </div>
        </div>
        {twist && (
          <div className="sticker-sm flex items-center gap-4 bg-cream px-5 py-3 text-ink" data-testid="claw-twist">
            <span className="text-5xl">{twist.emoji}</span>
            <span>
              <span className="font-display block text-2xl font-black">{twist.title}</span>
              <span className="block max-w-[44ch] text-lg leading-tight font-bold">{twist.text}</span>
            </span>
          </div>
        )}
      </div>
      <motion.div key={s} initial={{ scale: 1.35, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.18 }} className="font-display text-outline w-40 text-center text-9xl leading-none font-black text-white">
        {s}
      </motion.div>
    </div>
  );
}

function Result({ g, byId }: { g: ClawPublic; byId: Map<string, PlayerView> }) {
  const r = g.result!;
  const op = g.op!;
  const n = r.caught.length;
  const all = r.stayed.length + r.escaped.length === 0;
  const title = all ? "Автомат порожній!" : !n ? "Жодної живої іграшки" : `Спіймано: ${n} з ${g.toys.length}`;
  const rows = g.order.filter((id) => !id.startsWith("bot:")).sort((a, b) => (r.gained[b] ?? 0) - (r.gained[a] ?? 0));
  const tag = (id: string) => (id === op ? "🪝" : r.escaped.includes(id) ? "🚪" : r.caught.includes(id) ? "🕳️" : "🧸");
  return (
    <motion.div {...phaseIn} className="absolute inset-x-0 top-0 flex justify-center p-3">
      <div className="card flex max-w-full items-center gap-5 px-6 py-3" data-testid="claw-result">
        <ClawDoll size={92} open={n ? 0.4 : 1} className="-my-2" />
        <div className="min-w-0">
          <div className="max-w-72 truncate text-lg font-bold text-cream/75">За клешнею: {byId.get(op)?.name}</div>
          <div className="font-display text-3xl leading-tight font-black text-sun">{title}</div>
          {all && <div className="text-base font-bold">Усіх до одного: ще +{CLAW_POINTS.sweep}</div>}
        </div>
        <div className={`grid gap-x-5 gap-y-0.5 border-l-2 border-dashed border-cream/25 pl-5 ${rows.length > 4 ? "grid-cols-2" : ""}`}>
          {rows.map((id) => (
            <div key={id} className="flex items-center gap-2 text-lg font-bold">
              <span>{tag(id)}</span>
              <span className="max-w-36 min-w-20 flex-1 truncate">{byId.get(id)?.name}</span>
              <span className="font-display font-black text-sun tabular-nums">+{r.gained[id] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

/** Хто ще в автоматі, хто в лотку, хто на волі. Котра іграшка чия — таємниця */
function Roster({ g, byId }: { g: ClawPublic; byId: Map<string, PlayerView> }) {
  const st = new Map(g.toys.map((t) => [t.id, t.state]));
  return (
    <div className="flex h-12 shrink-0 gap-2">
      {g.order.map((id) => {
        const s = st.get(id);
        const op = id === g.op;
        return (
          <div key={id} className={`sticker-sm flex min-w-0 flex-1 items-center gap-1.5 px-2 transition-opacity ${op ? "bg-buoy text-white" : s === "out" ? "bg-lime text-ink" : "bg-night-2"} ${s === "caught" ? "opacity-55" : ""}`}>
            <span className="text-2xl leading-none">{headOf(g, byId, id)}</span>
            <span className={`min-w-0 flex-1 truncate font-black ${g.order.length > 6 ? "text-sm" : "text-base"}`}>{byId.get(id)?.name}</span>
            <span className="shrink-0 text-lg leading-none">{op ? "🪝" : s === "caught" ? "👉" : s === "out" ? "🚪" : ""}</span>
          </div>
        );
      })}
    </div>
  );
}

function useHostSounds(g: ClawPublic | null) {
  const prev = useRef("");
  const caught = g?.toys.filter((t) => t.state === "caught").length ?? 0;
  const was = useRef(0);
  useEffect(() => {
    if (caught > was.current && g?.phase === "round") sfx.sneaky();
    was.current = caught;
  }, [caught, g?.phase]);
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "hide") sfx.gong();
    if (g.phase === "round") sfx.horn();
    if (g.phase === "roundEnd" && g.result) {
      sfx.fanfare();
      if (!g.result.caught.length || g.result.caught.length === g.toys.length) burst({ x: 0.5, y: 0.3, power: 1 });
    }
  }, [g]);
}
