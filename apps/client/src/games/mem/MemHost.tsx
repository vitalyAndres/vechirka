import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { MEM, MEM_GRADES, MEM_POINTS, type MemKind, type MemPublic, type MemView } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { TvStage } from "../../components/TvStage";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import type { HostGameProps } from "../types";
import { memLine } from "../narration";
import { Meme } from "./Meme";
import { Flask, Grade, Hall, Mug, Vat } from "./shop";
import { YEAST } from "./yeast";
import "./mem.css";

type Get = (id: string | null | undefined) => PlayerView | undefined;
interface Props {
  g: MemPublic;
  who: Get;
}
export const KIND: Record<MemKind, { title: string; text: string }> = {
  own: { title: "Кожному своє", text: "У кожного своя картинка. Не бродить — раз можна поміняти" },
  same: { title: "З одного чана", text: "Картинка одна на всіх. Чий підпис міцніший?" },
  strong: { title: "Міцна", text: "Бали подвійні" },
};
/** Скільки росте піна, перш ніж назвати автора, с */
export const RISE = 1.9;
export const strength = (n: number) => n.toFixed(1).replace(".", ",");

export function MemHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<MemPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? memLine(g, byId) : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const who: Get = (id) => (id ? byId.get(id) : undefined);
  const busy = g.phase === "brew" || g.phase === "snap" || g.phase === "taste";
  return (
    <TvStage name="mem" foot={20} scene={<Hall dark={g.phase === "cellar"} />}>
      {busy && (
        <div className="absolute top-3 right-4 z-10">
          <Timer timer={g.timer} serverNow={g.serverNow} size={72} sound={g.phase !== "taste"} />
        </div>
      )}
      {g.phase === "intro" && <Intro g={g} />}
      {g.phase === "snap" && <Snap g={g} who={who} />}
      {g.phase === "brew" && <Brew g={g} who={who} />}
      {(g.phase === "taste" || g.phase === "pour") && g.meme && <Taste key={g.meme.n} g={g} m={g.meme} who={who} />}
      {g.phase === "round" && <Shelf g={g} who={who} />}
      {g.phase === "cellar" && <Cellar g={g} who={who} />}
    </TvStage>
  );
}

function Intro({ g }: { g: MemPublic }) {
  const sample: Pick<MemView, "tpl" | "url" | "texts"> = { tpl: "dumpling", url: null, texts: ["Понеділок", "Ми всі"] };
  const steps: { title: string; text: string; art: ReactNode }[] = [
    { title: "Варіть", text: g.mode === "photos" ? "Здайте по два фото. Вони дістануться іншим, а вам прийде чужий знімок" : "Кожному приходить випадкова картинка. Поки йде час, вигадайте до неї підписи", art: <Vat k={0.7} className="h-60" /> },
    { title: "Коштуйте", text: "Меми виходять на екран без імені. Усі, крім автора, ставлять міцність від «Води» до «Вибуху»", art: <Meme m={sample} className="w-72 rounded-lg border-4 border-[#1c1a26]" /> },
    { title: "Рахуйте піну", text: `Що міцніше, то більше балів, до ${MEM_POINTS.full} за мем. Збігся смак із більшістю — ще ${MEM_POINTS.taste} дегустаторові`, art: <Mug k={0.9} className="h-60" /> },
  ];
  return (
    <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-4">
      <div className="card grid max-w-6xl grid-cols-3 gap-8 p-7" data-testid="mem-intro">
        {steps.map((s) => (
          <div key={s.title} className="flex flex-col items-center text-center">
            <div className="grid h-62 place-items-center">{s.art}</div>
            <h3 className="font-display mt-3 text-3xl leading-tight font-black text-sun">{s.title}</h3>
            <p className="mt-1.5 text-xl leading-snug font-bold text-balance">{s.text}</p>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

/** Чани в ряд: по одному на гравця */
function Vats({ g, who, fill, note }: Props & { fill: (id: string) => number; note: (id: string) => string }) {
  const n = g.order.length;
  return (
    <div className="absolute inset-x-6 bottom-0 flex items-end justify-center gap-2">
      {g.order.map((id) => {
        const p = who(id);
        const done = g.done.includes(id);
        return (
          <div key={id} className="flex min-w-0 flex-col items-center" style={{ width: `${Math.min(17, 98 / n)}%` }} data-testid="mem-vat" data-done={done}>
            <div className="relative">
              <Vat k={fill(id)} done={done} className="h-66" />
              <span className={`absolute bottom-8 ${n > 6 ? "-right-1" : "-right-3"}`}>
                <Avatar avatar={p?.avatar ?? 0} size={54} offline={p && !p.connected} />
              </span>
            </div>
            <span className="mm-plate -mt-1 max-w-full truncate px-2.5 text-lg leading-snug font-black">{p?.name ?? "Хтось"}</span>
            <span className="mt-0.5 h-6 text-base leading-tight font-bold text-white/90">{note(id)}</span>
          </div>
        );
      })}
    </div>
  );
}

function Snap({ g, who }: Props) {
  return (
    <motion.div {...phaseIn} className="absolute inset-0" data-testid="mem-snap">
      <div className="absolute inset-x-0 top-8 flex justify-center">
        <div className="card max-w-3xl px-8 py-5 text-center">
          <h2 className="font-display text-4xl font-black text-sun">Здавайте сировину</h2>
          <p className="mt-2 text-2xl leading-snug font-bold text-balance">По {MEM.photosEach} фото з телефона: щось кумедне навколо або з галереї. Підписувати їх будуть інші, а після гри вони зникнуть</p>
        </div>
      </div>
      <Vats g={g} who={who} fill={(id) => (g.photos[id] ?? 0) / MEM.photosEach} note={(id) => (who(id)?.bot ? "без камери" : `${g.photos[id] ?? 0} з ${MEM.photosEach}`)} />
    </motion.div>
  );
}

function Brew({ g, who }: Props) {
  const k = KIND[g.kind];
  return (
    <motion.div {...phaseIn} className="absolute inset-0" data-testid="mem-brew">
      <div className="absolute inset-x-28 top-3 flex h-66 items-center justify-center gap-6">
        {g.common && <Meme m={{ ...g.common, texts: [] }} className="h-full rounded-lg border-4 border-[#1c1a26]" />}
        <div className="card flex min-w-0 max-w-2xl flex-col items-center px-8 py-4 text-center">
          <p className="text-xl font-black text-cream/80">
            Варка {g.round} з {g.rounds}
          </p>
          <h2 className="font-display text-4xl leading-tight font-black text-sun">{k.title}</h2>
          {g.ingredient ? (
            <div className="mt-2 flex items-center gap-4">
              <Flask className="h-24 shrink-0" />
              <div className="text-left">
                <p className="text-xl leading-snug font-bold">Бали подвійні. Таємний інгредієнт, +{MEM_POINTS.ingredient * g.mult}:</p>
                <p className="font-display text-5xl leading-tight font-black" data-testid="mem-ingredient">
                  {g.ingredient}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-2xl leading-snug font-bold text-balance">{k.text}</p>
          )}
          <Yeast />
        </div>
      </div>
      <Vats g={g} who={who} fill={(id) => Math.min(1, 0.08 + (g.brewed[id] ?? 0) / 60) * (g.brewed[id] ? 1 : 0)} note={(id) => (g.done.includes(id) ? "закорковано" : g.brewed[id] ? "бродить" : "порожньо")} />
    </motion.div>
  );
}

/** Тема-підказка на дошці, поки думають */
function Yeast() {
  const [i, setI] = useState(() => Math.floor(Math.random() * YEAST.length));
  useEffect(() => {
    const id = setInterval(() => setI((x) => (x + 7) % YEAST.length), 7000);
    return () => clearInterval(id);
  }, []);
  return (
    <p className="mt-3 border-t-2 border-dashed border-cream/30 pt-2 text-xl font-bold text-cream/85">
      Не бродить? Подумайте про це: <b className="text-cream">{YEAST[i]}</b>
    </p>
  );
}

function Taste({ g, m, who }: Props & { m: MemView }) {
  const pour = g.phase === "pour";
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!pour) return;
    const id = setTimeout(() => {
      setOpen(true);
      if (m.avg >= 2.4) sfx.boom(), burst({ x: 0.75, y: 0.4, power: 1.2 });
      else if (m.avg >= 1.4) sfx.applause();
      else if (m.avg > 0) sfx.ding();
      else sfx.trombone();
    }, RISE * 1000);
    return () => clearTimeout(id);
  }, [pour]); // eslint-disable-line react-hooks/exhaustive-deps
  const author = who(m.author);
  return (
    <motion.div {...phaseIn} className="absolute inset-0 flex items-center justify-center gap-7 px-6 pb-3" data-testid={pour ? "mem-pour" : "mem-taste"}>
      <div className="mm-frame">
        <Meme m={m} className="w-174" />
        <span className="mm-plate mm-tag truncate px-5 text-xl font-black" data-testid="mem-author">
          {open && author ? `Варить ${author.name}` : `Мем ${g.at + 1} з ${g.total}`}
        </span>
      </div>
      <div className="card flex h-126 w-100 flex-col items-center px-6 py-5 text-center">
        {pour ? (
          <>
            <Mug k={m.avg / 3} slow={RISE - 0.2} className="h-60" />
            <div className="flex h-28 flex-col items-center justify-center">
              {open && (
                <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 12 }} className="flex flex-col items-center">
                  <p className="font-display text-5xl leading-none font-black text-sun" data-testid="mem-points">
                    +{m.points}
                  </p>
                  <p className="mt-1.5 text-xl leading-tight font-bold">
                    Міцність {strength(m.avg)} з 3{m.used ? `, інгредієнт на місці` : ""}
                  </p>
                </motion.div>
              )}
            </div>
            <div className="mt-auto grid w-full grid-cols-4 gap-x-1 gap-y-2" style={{ opacity: open ? 1 : 0 }}>
              {g.order
                .filter((id) => m.grades?.[id] !== undefined)
                .sort((a, b) => m.grades![b] - m.grades![a])
                .map((id) => (
                  <span key={id} className="flex items-center justify-center" title={who(id)?.name}>
                    <Avatar avatar={who(id)?.avatar ?? 0} size={42} />
                    <Grade v={m.grades![id]} size={36} className="-ml-2" />
                  </span>
                ))}
            </div>
          </>
        ) : (
          <>
            <h2 className="font-display text-3xl leading-tight font-black text-sun">Яка міцність?</h2>
            <p className="text-lg font-bold text-cream/85">Оцініть на телефонах</p>
            <div className="mt-4 grid w-full gap-2.5">
              {MEM_GRADES.map((x, v) => (
                <div key={x.title} className="flex items-center gap-4 text-left">
                  <Grade v={v} size={52} />
                  <span className="leading-tight">
                    <span className="font-display block text-2xl font-black">{x.title}</span>
                    <span className="text-lg font-bold text-cream/85">{x.text}</span>
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-auto flex justify-center" data-testid="mem-voted">
              {g.order.map((id) => (
                <span key={id} className="-ml-1 transition-opacity duration-300" style={{ opacity: g.done.includes(id) ? 1 : 0.3 }}>
                  <Avatar avatar={who(id)?.avatar ?? 0} size={44} />
                </span>
              ))}
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}

/** Табличка на рамі: довге ім'я скорочуємо, число лишаємо цілим */
const Tag = ({ name = "Хтось", more, className = "" }: { name?: string; more: string; className?: string }) => (
  <span className="mm-tag">
    <span className={`mm-plate flex gap-1.5 font-black ${className}`}>
      <span className="truncate">{name}</span>
      <span className="shrink-0">{more}</span>
    </span>
  </span>
);

/** Полиця варки: найміцніший великий, решта рядом */
function Shelf({ g, who }: Props) {
  const [top, ...rest] = g.results;
  if (!top)
    return (
      <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center">
        <div className="card flex flex-col items-center px-12 py-8 text-center" data-testid="mem-round">
          <Vat k={0} className="h-60" />
          <h2 className="font-display mt-3 text-4xl font-black text-sun">Чани порожні</h2>
          <p className="mt-1 text-2xl font-bold">Жодного мему. Мемарня працює собі у збиток</p>
        </div>
      </motion.div>
    );
  const cols = rest.length > 4 ? 3 : 2;
  const gains = Object.entries(g.gained).sort((a, b) => b[1] - a[1]);
  return (
    <motion.div {...phaseIn} className="absolute inset-0 flex items-start justify-center gap-6 px-5 pt-4" data-testid="mem-round">
      <div className="flex w-124 flex-col items-center">
        <h2 className="mm-plate font-display mb-3 px-5 text-2xl font-black">{top.best ? "Мем варки" : "Найміцніше з цього"}</h2>
        <div className="mm-frame w-full">
          <Meme m={top} className="w-full" />
          <Tag name={who(top.author)?.name} more={`+${top.points}`} className="px-4 text-xl" />
        </div>
        <div className="card mt-4 grid w-full grid-cols-2 gap-x-4 gap-y-0.5 px-4 py-2" data-testid="mem-gains">
          {gains.map(([id, n]) => (
            <div key={id} className="flex items-center gap-1.5 text-base font-bold">
              <Avatar avatar={who(id)?.avatar ?? 0} size={26} />
              <span className="min-w-0 flex-1 truncate">{who(id)?.name}</span>
              <span className="font-display font-black text-sun tabular-nums">+{n}</span>
            </div>
          ))}
        </div>
      </div>
      {rest.length > 0 && (
        <div className="grid gap-x-3.5 gap-y-3" style={{ gridTemplateColumns: `repeat(${cols}, ${rest.length > 6 ? 200 : cols === 3 ? 226 : 330}px)` }}>
          {rest.map((m) => (
            <div key={m.n} className="mm-frame mm-thin">
              <Meme m={m} className="w-full" />
              <Tag name={who(m.author)?.name} more={`+${m.points}`} className="px-3 text-base leading-tight" />
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

function Cellar({ g, who }: Props) {
  const three = [g.album[1], g.album[0], g.album[2]];
  return (
    <motion.div {...phaseIn} className="absolute inset-0 flex flex-col items-center px-5 pt-4" data-testid="mem-cellar">
      <h2 className="mm-plate font-display px-6 text-3xl font-black">Витримані в погребі</h2>
      <div className="mt-6 flex w-full items-end justify-center gap-7">
        {three.map((m, i) =>
          m ? (
            <div key={m.n} className="mm-frame" style={{ width: i === 1 ? 500 : 330 }}>
              <Meme m={m} className="w-full" />
              <Tag name={who(m.author)?.name} more={`${strength(m.avg)} з 3`} className={`px-4 ${i === 1 ? "text-xl" : "text-lg"}`} />
            </div>
          ) : (
            <span key={`x${i}`} style={{ width: i === 1 ? 0 : 330 }} />
          ),
        )}
      </div>
      <p className="card mt-6 px-7 py-2.5 text-2xl font-bold">Усі меми вечора чекають на телефонах: будь-який можна зберегти</p>
    </motion.div>
  );
}

function useSounds(g: MemPublic | null) {
  const prev = useRef("");
  const done = useRef(0);
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}-${g.meme?.n ?? 0}`;
    if (key !== prev.current) {
      prev.current = key;
      done.current = 0;
      if (g.phase === "brew") sfx.clank(), sfx.pour(2.4, 0.5);
      if (g.phase === "snap") sfx.pickup();
      if (g.phase === "taste") sfx.cup();
      if (g.phase === "pour") sfx.pour(RISE, Math.max(0.2, (g.meme?.avg ?? 0) / 3));
      if (g.phase === "round") {
        if (g.results[0]?.best) sfx.fanfare(), burst({ x: 0.25, y: 0.4, power: 1 });
        else sfx.trombone();
      }
      if (g.phase === "cellar") sfx.gong();
    }
    if (g.done.length > done.current) {
      if (g.phase === "brew" || g.phase === "snap") sfx.thud(0.5);
      else if (g.phase === "taste") sfx.plop();
    }
    done.current = g.done.length;
  }, [g]);
}
