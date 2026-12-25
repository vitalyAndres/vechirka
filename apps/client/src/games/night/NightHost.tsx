import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { AVATARS, NIGHT_HOURS, NIGHT_POINTS, type NightPublic } from "@vechirka/shared";
import { motion } from "framer-motion";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { nightLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip, FitColumn } from "../common";
import type { HostGameProps } from "../types";
import { useNightAmbience } from "./ambience";
import { Hut, Visitor, type Guest } from "./Hut";

export function guestsOf(g: NightPublic, players: PlayerView[]): Guest[] {
  return g.order.map((id) => {
    const p = players.find((q) => q.id === id);
    return { id, name: p?.name ?? "", color: AVATARS[p?.avatar ?? 0]?.color ?? "#d8733f" };
  });
}

export function NightHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<NightPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? nightLine(g, byId) : null);
  useNightAmbience(!!g && g.phase !== "final");
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const r = g.riddle;
  return (
    <FitColumn>
      <div className="sticker relative min-h-0 flex-1 overflow-hidden !rounded-2xl">
        <Hut room={room} guests={guestsOf(g, players)} sets={g.sets} wish={g.phase === "hour" ? g.wish : null} dawn={g.phase === "crow"} right={r?.correct ?? null}>
          {r && <Riddle g={g} />}
        </Hut>
        {g.phase !== "intro" && <Hud g={g} />}
        {g.phase === "intro" && (
          <Over>
            <Intro />
          </Over>
        )}
        {g.phase === "enter" && (
          <Over key={g.hour}>
            <Enter g={g} />
          </Over>
        )}
        {g.phase === "after" && <After g={g} byId={byId} />}
        {g.phase === "crow" && <Crow g={g} byId={byId} />}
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

/** Усе по боках: хата стоїть посередині, і під написами ніхто не ховається */
function Hud({ g }: { g: NightPublic }) {
  const live = g.phase === "hour";
  return (
    <>
      <div className="pointer-events-none absolute top-2.5 left-2.5 flex w-[5.4rem] flex-col items-center gap-5">
        <Chip className="bg-night-2 text-cream">
          <span className="font-display text-lg font-black tabular-nums" data-testid="night-clock">
            {g.clock}
          </span>
        </Chip>
        {live && !g.riddle && g.kinds.map((k) => <Visitor key={k} kind={k} size={g.kinds.length > 1 ? 66 : 78} />)}
        {live && g.riddle && (
          <Chip className="bg-grape text-cream">
            {g.riddle.n} з {g.riddle.of}
          </Chip>
        )}
      </div>
      {live && g.riddle?.correct == null && (
        <div className="pointer-events-none absolute top-2.5 right-3">
          <Timer timer={g.timer} serverNow={g.serverNow} size={66} sound />
        </div>
      )}
    </>
  );
}

function Intro() {
  const steps = [
    { art: "guest" as const, title: "Носи зілля в котел", text: "Свічка — твої очі. Торба вміщає три речі: принесеш усі разом — балів удвічі більше." },
    { art: "covered" as const, title: "Затуляй вогник", text: "На світло йде нечисть. Тримай кнопку — і тебе не видно. Недовго: долоню пече." },
    { art: "ghost" as const, title: "Згасла свічка — ти дух", text: "Ходиш крізь стіни. Підкрадись до живого, дмухни — і його вогник уже твій." },
    { art: "mara" as const, title: "Щогодини — нова гостя", text: "У кожної нечисті своє правило. Слухайте Гапку: вона скаже його лише раз." },
  ];
  return (
    <div className="card flex max-w-6xl flex-col gap-3 p-5">
      <div className="grid grid-cols-4 gap-5">
        {steps.map((s) => (
          <div key={s.title} className="flex flex-col items-center text-center">
            <Visitor kind={s.art} size={140} />
            <h3 className="font-display mt-2 text-xl leading-tight font-black text-sun">{s.title}</h3>
            <p className="mt-1 text-base leading-snug font-bold text-balance">{s.text}</p>
          </div>
        ))}
      </div>
      <p className="border-t-2 border-dashed border-cream/25 pt-3 text-center text-base font-bold text-cream/80">Під ранок утече півень. Хто триматиме його, коли він заспіває, забере найбільше</p>
    </div>
  );
}

function Enter({ g }: { g: NightPublic }) {
  return (
    <div className="card flex max-w-5xl flex-col gap-3 px-7 py-5" data-testid="night-enter">
      <div className="text-lg font-bold text-cream/75">
        {g.clock}. Година {g.hour} з {g.hours}
        {g.hour === g.hours && " — остання"}
      </div>
      <div className={`grid gap-6 ${g.kinds.length > 1 ? "grid-cols-2" : ""}`}>
        {g.kinds.map((k) => (
          <div key={k} className="flex items-center gap-5">
            <Visitor kind={k} size={g.kinds.length > 1 ? 150 : 200} className="-my-1" />
            <div className="min-w-0">
              <div className="font-display text-4xl leading-tight font-black text-sun">{NIGHT_HOURS[k].title}</div>
              <div className="mt-1 max-w-[30ch] text-xl leading-snug font-bold">{NIGHT_HOURS[k].rule}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Чотири кімнати — чотири відповіді */
function Riddle({ g }: { g: NightPublic }) {
  const r = g.riddle!;
  const spots = [
    { left: "1.5%", top: "10.5%" },
    { right: "1.5%", top: "10.5%" },
    { left: "1.5%", bottom: "2.5%" },
    { right: "1.5%", bottom: "2.5%" },
  ];
  return (
    <>
      <div key={r.n} className="card absolute top-[12%] left-1/2 w-[35%] -translate-x-1/2 p-4 text-center" data-testid="night-question">
        <div className="text-sm font-bold text-cream/70">{r.category}</div>
        <div className={`font-display leading-tight font-black text-balance ${r.text.length > 70 ? "text-xl" : "text-2xl"}`}>{r.text}</div>
      </div>
      {r.options.map((o, i) => (
        <div
          key={i}
          className={`sticker-sm absolute flex min-h-14 w-[28%] items-center justify-center px-3 py-1.5 text-center leading-tight font-black ${o.length > 26 ? "text-lg" : "text-2xl"} ${r.correct === i ? "bg-lime text-ink" : "bg-cream text-ink"} ${r.correct !== null && r.correct !== i ? "opacity-35" : ""}`}
          style={spots[i]}
          data-testid={`night-option-${i}`}
        >
          {o}
        </div>
      ))}
    </>
  );
}

function After({ g, byId }: { g: NightPublic; byId: Map<string, PlayerView> }) {
  const rows = [...g.order].sort((a, b) => (g.gained[b] ?? 0) - (g.gained[a] ?? 0));
  const lit = g.order.filter((id) => g.alive[id]).length;
  return (
    <Over>
      <div className="card flex items-center gap-6 px-7 py-4" data-testid="night-after">
        <div>
          <div className="text-lg font-bold text-cream/75">{g.clock} минула</div>
          <div className="font-display text-3xl leading-tight font-black text-sun">
            Свічок горить: {lit} з {g.order.length}
          </div>
          <div className="text-base font-bold">Кожному живому +{NIGHT_POINTS.alive}</div>
        </div>
        <div className={`grid gap-x-6 gap-y-0.5 border-l-2 border-dashed border-cream/25 pl-6 ${rows.length > 4 ? "grid-cols-2" : ""}`}>
          {rows.map((id) => (
            <div key={id} className="flex items-center gap-2 text-xl font-bold">
              <Wick on={g.alive[id]} color={AVATARS[byId.get(id)?.avatar ?? 0].color} />
              <span className="max-w-40 min-w-24 flex-1 truncate">{byId.get(id)?.name}</span>
              <span className="font-display font-black text-sun tabular-nums">+{g.gained[id] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
    </Over>
  );
}

function Crow({ g, byId }: { g: NightPublic; byId: Map<string, PlayerView> }) {
  return (
    <Over>
      <div className="flex flex-col items-center gap-2 text-center" data-testid="night-crow">
        <Visitor kind="rooster" size={210} />
        <div className="font-display mt-8 text-8xl leading-none font-black" style={{ color: "#ffcb45", WebkitTextStroke: "14px #14222b", paintOrder: "stroke fill" }}>
          Ку-ку-рі-ку!
        </div>
        <div className="card px-6 py-3 text-2xl font-black">
          {g.holder ? `Півень у руках: ${byId.get(g.holder)?.name}. Це +${NIGHT_POINTS.crowHolder}` : "Півень так нікому й не дався"}
        </div>
      </div>
    </Over>
  );
}

/** Свічечка гравця: горить чи чадить */
export function Wick({ on, color, size = 30 }: { on: boolean; color: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 34" width={(size * 24) / 34} height={size} aria-hidden className="shrink-0 overflow-visible" strokeLinejoin="round" strokeLinecap="round">
      <path d="M6 16h12v16H6z" fill={color} stroke="#14222b" strokeWidth="2.6" />
      {on ? (
        <>
          <path d="M12 1c6 7 5 13 0 14c-5-1-6-7 0-14z" fill="#f2902b" stroke="#14222b" strokeWidth="2" />
          <path d="M12 7c2.500 3 2 6 0 6.500c-2-.500-2.500-3.500 0-6.500z" fill="#fff2bd" />
        </>
      ) : (
        <path d="M12 15c-4-4 4-5 1-9c-2-2 0-4 1-5" fill="none" stroke="#8fa09b" strokeWidth="2.4" />
      )}
    </svg>
  );
}

function Roster({ g, byId }: { g: NightPublic; byId: Map<string, PlayerView> }) {
  return (
    <div className="flex h-12 shrink-0 gap-2">
      {g.order.map((id) => {
        const p = byId.get(id);
        const on = g.alive[id];
        return (
          <div key={id} className={`sticker-sm flex min-w-0 flex-1 items-center gap-1.5 px-2 ${g.holder === id ? "bg-sun text-ink" : on ? "bg-night-2 text-cream" : "bg-night-3 text-cream/70"}`} data-testid="night-roster" data-alive={on ? 1 : 0}>
            <Wick on={on} color={AVATARS[p?.avatar ?? 0].color} size={32} />
            <span className={`min-w-0 flex-1 truncate font-black ${g.order.length > 6 ? "text-sm" : "text-base"}`}>{p?.name}</span>
            {on && g.phase === "hour" && g.wish !== null && (
              <span className="flex shrink-0 gap-0.5" aria-label={`у торбі: ${g.bags[id]}`}>
                {[0, 1, 2].map((i) => (
                  <i key={i} className={`h-2.5 w-2.5 rounded-full border-2 border-ink ${i < (g.bags[id] ?? 0) ? "bg-lime" : "bg-transparent"}`} />
                ))}
              </span>
            )}
            {!on && g.order.length < 7 && <span className="shrink-0 text-xs font-bold">дух</span>}
          </div>
        );
      })}
    </div>
  );
}

function useHostSounds(g: NightPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.hour}-${g.riddle?.n ?? 0}-${g.riddle?.correct ?? ""}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "enter") sfx.toll();
    if (g.phase === "hour" && !g.riddle) sfx.howl();
    if (g.phase === "hour" && g.riddle && g.riddle.correct === null) sfx.gong();
    if (g.phase === "crow") {
      sfx.rooster();
      burst({ x: 0.5, y: 0.35, power: 1.2 });
    }
  }, [g]);
}
