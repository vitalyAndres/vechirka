import { useEffect, useRef, useState, type ReactNode } from "react";
import { KR_DUDS, type KrPublic } from "@vechirka/shared";
import { motion } from "framer-motion";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import type { PlayerView } from "../../lib/types";
import { Timer } from "../../components/Timer";
import { TvStage } from "../../components/TvStage";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import type { HostGameProps } from "../types";
import { kritLine } from "../narration";
import { Doll } from "../tsyt/Doll";
import { beastColor, paintBeast, paintHead, paintMole } from "./beasts";
import { paintHatch, paintTube } from "./ground";
import { Scene, UNMASK } from "./Scene";

export const molesText = (n: number) => (n === 1 ? "один кріт" : n === 2 ? "двоє кротів" : `${n === 3 ? "троє" : n} кротів`);
/** Скільки люк відчиняється на екрані */
export const OPEN_MS = 2500;
type Names = Map<string, PlayerView>;

export function KritHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<KrPublic>(state);
  const byId: Names = new Map(players.map((p) => [p.id, p]));
  // Що за люком, не кажемо, доки не роз'їдуться стулки
  const opening = g?.phase === "show" && g.act?.opened !== undefined ? g.act.id : 0;
  const [openId, setOpenId] = useState(0);
  useEffect(() => {
    if (!opening) return;
    const id = setTimeout(() => setOpenId(opening), OPEN_MS);
    return () => clearTimeout(id);
  }, [opening]);
  const secret = opening > 0 && openId !== opening;
  useNarration(g && !secret ? kritLine(g, byId) : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const name = (id: string | null | undefined) => (id && byId.get(id)?.name) || "Хтось";
  const mine = g.phase === "turn" || g.phase === "show" || g.phase === "peek" || g.phase === "night" || g.phase === "dawn";
  const timed = g.phase !== "intro" && g.phase !== "show" && g.phase !== "verdict" && g.phase !== "dawn" && g.phase !== "sentence" && g.phase !== "reveal";
  return (
    <TvStage name="krit" foot={58} scene={<Scene g={g} names={g.order.map((id) => name(id))} />}>
      {g.phase !== "intro" && (
        <div className="pointer-events-none absolute inset-x-4 top-3 flex items-start justify-between">
          <Shift g={g} />
          {timed && <Timer timer={g.timer} serverNow={g.serverNow} size={64} sound={g.phase !== "night"} />}
        </div>
      )}
      {g.phase === "intro" && (
        <Over>
          <Intro nights={g.nights} />
        </Over>
      )}
      <Card g={g} name={name} />
      {mine && g.phase !== "turn" ? <Caption key={`${g.phase}-${g.act?.id}-${secret}`} g={g} name={name} secret={secret} /> : <Roster g={g} byId={byId} />}
    </TvStage>
  );
}

const Over = ({ children }: { children: ReactNode }) => (
  <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-4 pb-18">
    {children}
  </motion.div>
);

/** Зміна: скільки ходів ще є в бригади */
function Shift({ g }: { g: KrPublic }) {
  const low = g.left <= Math.max(4, g.order.length);
  return (
    <div className="sticker-sm flex w-50 flex-col gap-1.5 bg-night-2 px-3 py-2">
      <div className="flex items-baseline justify-between text-[15px] leading-none font-black">
        <span>
          Зміна {g.round}/{g.rounds}
        </span>
        <span className={low ? "text-sun" : ""} data-testid="krit-left">
          Ходів: {g.left}
        </span>
      </div>
      <div className="h-3 overflow-hidden rounded-full border-2 border-ink bg-ink/50">
        <div className="h-full transition-[width] duration-500" style={{ width: `${(g.left / Math.max(1, g.total)) * 100}%`, background: low ? "#e5484d" : "#f7c93f" }} />
      </div>
    </div>
  );
}

function Intro({ nights }: { nights: boolean }) {
  const steps = [
    { title: "Копайте", text: "По черзі кладіть тюбінги від депо до люка. За одним із трьох — згущик.", art: <Doll size={126} box={[-52, -40, 104, 80]} paint={(c) => paintTube(c, 7, false, 52, 40)} /> },
    { title: "Стережіться", text: "Хтось у бригаді — кріт у костюмі. Йому треба, щоб зміна скінчилась ні з чим.", art: <Doll size={136} box={[-85, -160, 170, 185]} paint={(c) => paintMole(c, { i: 3, t: 1, open: 0.5 })} /> },
    { title: "Не вірте", text: "Хто глянув за люк, може збрехати. Хто дістав догану, пише пояснювальну.", art: <Doll size={136} box={[-80, -165, 160, 180]} paint={(c) => paintBeast(c, { i: 1, mood: "smug", hold: "paper", t: 1 })} /> },
    nights
      ? { title: "Слухайте ніч", text: "Поночі кріт обвалює тунель. Можна спати, а можна підслухати сусіда.", art: <Doll size={136} box={[-80, -165, 160, 180]} paint={(c) => paintBeast(c, { i: 5, mood: "sleep", t: 1 })} /> }
      : { title: "Встигніть", text: "Ходів обмаль. Скінчаться — святкують кроти.", art: <Doll size={126} box={[-52, -40, 104, 80]} paint={(c) => paintHatch(c, 1, 1, -1, 50, 38, 0)} /> },
  ];
  return (
    <div className="card flex max-w-6xl flex-col gap-3 p-5" data-testid="krit-intro">
      <div className="grid grid-cols-4 gap-5">
        {steps.map((s) => (
          <div key={s.title} className="flex flex-col items-center text-center">
            <div className="flex h-34 items-end justify-center">{s.art}</div>
            <h3 className="font-display mt-2 text-xl leading-tight font-black text-sun">{s.title}</h3>
            <p className="mt-1 text-base leading-snug font-bold text-balance">{s.text}</p>
          </div>
        ))}
      </div>
      <p className="border-t-2 border-dashed border-cream/25 pt-3 text-center text-base font-bold text-cream/80">Ролі прийдуть на телефони. Нікому не показуйте екран і сперечайтеся вголос</p>
    </div>
  );
}

/** Картка над бригадою в побутівці */
function Card({ g, name }: { g: KrPublic; name: (id: string | null | undefined) => string }) {
  const wrap = (children: ReactNode, id: string, wide = false) => (
    <motion.div key={`${g.phase}-${g.round}-${g.night.n}`} {...phaseIn} className="pointer-events-none absolute inset-x-0 top-24 flex justify-center px-64">
      <div className={`card flex flex-col items-center gap-1 px-8 py-4 text-center ${wide ? "max-w-2xl" : "max-w-xl"}`} data-testid={id}>
        {children}
      </div>
    </motion.div>
  );
  const title = (s: ReactNode) => <h2 className="font-display text-3xl leading-tight font-black text-balance text-sun">{s}</h2>;
  const line = (s: ReactNode) => <p className="text-xl leading-snug font-bold text-balance">{s}</p>;
  switch (g.phase) {
    case "roles":
      return wrap(
        <>
          {title(`Серед вас ${molesText(g.moles)}`)}
          {line("Гляньте в телефон, хто ви. І зробіть чесне обличчя")}
        </>,
        "krit-roles",
      );
    case "excuse":
      return wrap(
        <>
          {title("Пишемо пояснювальну")}
          {line("Не повірять — хід пропав")}
        </>,
        "krit-excuse",
      );
    case "judge":
    case "verdict":
      return wrap(
        <>
          <p className="font-display text-3xl leading-tight font-black text-balance">«{g.excuse?.text}»</p>
          {g.phase === "judge" ? <p className="mt-1 text-xl font-bold text-sun">Вірите? Відповідайте на телефоні</p> : <p className="mt-1 text-xl font-bold text-sun">{`Вірять: ${g.excuse?.yes}, не вірять: ${g.excuse?.no}`}</p>}
        </>,
        "krit-judge",
        true,
      );
    case "council":
      return wrap(
        <>
          {title("Планірка")}
          {line("Кому не спалося і чому? Сперечайтеся, а тоді голосуйте, кому догана")}
        </>,
        "krit-council",
      );
    case "sentence":
      return wrap(title(g.sentence?.who ? `Догана: ${name(g.sentence.who)}` : "Догани нема. Усі роблять вигляд, що так і треба"), "krit-sentence");
    case "accuse": {
      const won = g.hatches.includes(-1);
      return wrap(
        <>
          {title(won ? "Згущик знайдено!" : "Зміну закінчено, згущику нема")}
          {line(`А тепер викриваємо. Позначте на телефоні, хто тут ${g.moles === 1 ? "кріт" : "кроти"}`)}
        </>,
        "krit-accuse",
      );
    }
    case "reveal":
      return <Reveal key={`reveal-${g.round}`} g={g} name={name} />;
    default:
      return null;
  }
}

function Reveal({ g, name }: { g: KrPublic; name: (id: string) => string }) {
  const r = g.results[g.results.length - 1];
  const wait = (UNMASK.first + (r?.moles.length ?? 1) * UNMASK.step + UNMASK.fall) * 1000;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => {
      setOpen(true);
      if (r?.win === "crew") {
        sfx.fanfare();
        burst({ x: 0.5, y: 0.3, power: 1 });
      } else sfx.trombone();
    }, wait);
    return () => clearTimeout(id);
  }, [wait, r?.win]);
  if (!r) return null;
  if (!open)
    return (
      <div className="absolute inset-x-0 top-28 text-center">
        <span className="font-display text-outline text-5xl font-black text-white">Знімаємо костюми!</span>
      </div>
    );
  const rows = [...g.order].sort((a, b) => (r.gained[b] ?? 0) - (r.gained[a] ?? 0));
  return (
    <motion.div {...phaseIn} className="pointer-events-none absolute inset-x-0 top-20 flex justify-center px-4">
      <div className="card flex items-center gap-6 px-6 py-4" data-testid="krit-reveal">
        <div className="max-w-80">
          <h2 className="font-display text-3xl leading-tight font-black text-sun">{r.win === "crew" ? "Бригада при згущику!" : "Кроти святкують!"}</h2>
          <p className="mt-1 text-lg leading-snug font-bold">
            {r.moles.length > 1 ? "Кроти" : "Кріт"}: {r.moles.map(name).join(", ")}
          </p>
        </div>
        <div className={`grid gap-x-5 gap-y-0.5 border-l-2 border-dashed border-cream/25 pl-5 ${rows.length > 8 ? "grid-cols-3" : rows.length > 4 ? "grid-cols-2" : ""}`}>
          {rows.map((id) => (
            <div key={id} className="flex items-center gap-2 text-lg font-bold">
              <Head i={g.order.indexOf(id)} size={30} />
              <span className="max-w-32 min-w-16 flex-1 truncate">{name(id)}</span>
              <span className="font-display font-black text-sun tabular-nums">+{r.gained[id] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

export const Head = ({ i, size, className }: { i: number; size: number; className?: string }) => <Doll size={size} className={className} box={[-54, -62, 108, 108]} paint={(c) => paintHead(c, i)} />;

export function actText(g: KrPublic, name: (id: string | null | undefined) => string): string {
  const a = g.act;
  if (!a) return "";
  const who = name(a.who);
  switch (a.kind) {
    case "tile":
      if (a.opened !== undefined) return g.hatches[a.opened] === -1 ? `Люк ${a.opened + 1}: ЗГУЩИК!` : `Люк ${a.opened + 1}: ${KR_DUDS[g.hatches[a.opened] ?? 0]}. Не те`;
      if (a.find === "chest") return `${who} знаходить скарбничку й ховає в кишеню`;
      if (a.find === "coffee") return `Термос із кавою! ${who} ходить іще раз`;
      return g.cells.find((c) => c.x === a.x && c.y === a.y)?.dead ? `${who} кладе завал. Ой, мабуть, не навмисне` : `${who} кладе тюбінг`;
    case "blast":
      return `${who} підриває тюбінг`;
    case "scold":
      return `${who} пише догану. Отримує ${name(a.target)}`;
    case "xray":
      return `${who} світить рентгеном на люк ${(a.hatch ?? 0) + 1}`;
    case "map":
      return `Стара мапа! ${who} знає, що за люком ${(a.hatch ?? 0) + 1}`;
    case "late":
      return `${who} думає задовго: хід згорів`;
    default:
      return `${who} здає картку й не копає`;
  }
}

/** Рядок унизу: що сталося. Стоїть на місці списку гравців, щоб не затуляти люків */
function Caption({ g, name, secret }: { g: KrPublic; name: (id: string | null | undefined) => string; secret: boolean }) {
  let s = "";
  if (secret) s = `Докопали до люка ${(g.act?.opened ?? 0) + 1}! А там…`;
  else if (g.phase === "night") s = "Ніч. Хтось спить, хтось слухає, а хтось гризе опору";
  else if (g.phase === "dawn") s = g.night.fell ? "Уночі обвалився тюбінг. Саме собою, звісно" : "Тунель цілий. Підозріло тиха ніч";
  else if (g.phase === "peek") s = `${actText(g, name)}. Що почуємо: правду чи ні?`;
  else {
    s = actText(g, name);
    const c = g.act && (g.act.kind === "xray" || g.act.kind === "map") ? g.claims.find((q) => q.who === g.act!.who && q.hatch === g.act!.hatch) : null;
    if (g.act?.kind === "xray" || g.act?.kind === "map") s = c ? `${name(g.act.who)} каже: за люком ${c.hatch + 1} ${c.yes ? "ЗГУЩИК" : "порожньо"}` : `${name(g.act.who)} мовчить про люк ${(g.act.hatch ?? 0) + 1}`;
  }
  return (
    <motion.div {...phaseIn} className="absolute inset-x-4 bottom-2 flex h-12 items-center justify-center">
      <span className="sticker-sm truncate bg-cream px-6 py-1.5 text-2xl font-black text-ink" data-testid="krit-caption">
        {s}
      </span>
    </motion.div>
  );
}

function Roster({ g, byId }: { g: KrPublic; byId: Names }) {
  const tight = g.order.length > 7;
  return (
    <div className="absolute inset-x-4 bottom-2 flex h-12 gap-1.5">
      {g.order.map((id, i) => {
        const on = g.turn === id && g.phase === "turn";
        const ok = g.done.includes(id);
        return (
          <div key={id} className={`sticker-sm relative flex min-w-0 flex-1 items-center gap-1.5 pr-1.5 pl-0.5 ${on ? "bg-sun text-ink" : ok ? "bg-lime text-ink" : "bg-night-2"}`} style={{ boxShadow: `inset 0 -5px 0 ${beastColor(i)}` }}>
            <Head i={i} size={tight ? 36 : 42} className="-my-1" />
            <span className={`min-w-0 flex-1 truncate font-black ${tight ? "text-sm" : "text-base"}`}>{byId.get(id)?.name}</span>
            {g.sus[i] > 0 && (
              <span className="shrink-0 rounded-md border-2 border-ink bg-buoy px-1 text-sm leading-tight font-black text-white" title="Скільком підозріло">
                {g.sus[i]}?
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function useSounds(g: KrPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}-${g.night.n}-${g.turn}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "roles") sfx.gong();
    if (g.phase === "excuse") sfx.card();
    if (g.phase === "night") sfx.sneaky();
    if (g.phase === "dawn") sfx.rooster();
    if (g.phase === "council") sfx.tapeKey();
    if (g.phase === "accuse") sfx.drumroll();
  }, [g]);
}
