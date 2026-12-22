import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { BLURRY, BLURRY_EFFECTS, BLURRY_KINDS, BLURRY_TWISTS, blurryPoints, type BlurryPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { FinalHost } from "../Final";
import { Chip, FitColumn } from "../common";
import { blurryLine } from "../narration";
import type { HostGameProps } from "../types";
import { Frame, useProgress } from "./Frame";

type ById = Map<string, PlayerView>;

export function BlurryHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<BlurryPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? blurryLine(g, byId) : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <FitColumn>
      {g.phase === "intro" && <Intro g={g} />}
      {g.phase === "collect" && <Collect g={g} players={players} />}
      {/* Картка, показ і відповідь — один екран: кадр не зникає й не перемальовується */}
      {g.frame && <Round key={g.round} g={g} players={players} byId={byId} paused={!!state.paused} />}
    </FitColumn>
  );
}

function useSounds(g: BlurryPublic | null) {
  const prev = useRef<{ key: string; n: number; right: number; wrong: number; fog: string | null; hint: string | null }>({ key: "", n: 0, right: 0, wrong: 0, fog: null, hint: null });
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round}`;
    const right = g.answers.filter((a) => a.state === "right").length;
    const wrong = g.answers.filter((a) => a.state === "wrong").length;
    const was = prev.current;
    if (key !== was.key) {
      if (g.phase === "card") (g.twist ? sfx.surprise : sfx.whoosh)();
      if (g.phase === "reveal" && g.reveal) {
        const got = g.reveal.rows.some((r) => r.right);
        (got ? sfx.ding : sfx.sneaky)();
        if (got) burst({ x: 0.36, y: 0.5, power: 0.6 });
      }
      prev.current = { key, n: g.answers.length, right, wrong, fog: g.fog, hint: g.hint };
      return;
    }
    if (g.phase === "show") {
      if (g.answers.length > was.n) sfx.pop();
      if (right > was.right) sfx.ding();
      if (wrong > was.wrong) sfx.wrong();
      if (g.fog && !was.fog) sfx.hiss();
      if (g.hint && !was.hint) sfx.knock();
    }
    prev.current = { key, n: g.answers.length, right, wrong, fog: g.fog, hint: g.hint };
  }, [g]);
}

// ---------- Вступ ----------

const STEPS: Record<string, string[]> = {
  mix: ["Кадр поволі проявляється. Упізнали — тисніть «Знаю!»", "Відповідь — на телефоні. Описки пробачаємо", "Раніше натисли — більше балів. Схибили — чекайте наступного кадру"],
  easy: ["Кадр поволі проявляється. Упізнали — тисніть «Знаю!»", "Після цього з'являться шість варіантів. Правильний — один", "Раніше натисли — більше балів. Схибили — чекайте наступного кадру"],
  photos: ["Фотографуєте щось навколо й підписуєте, що це", "Кадр поволі проявляється, решта вгадує", "Автор заробляє, коли впізнали. Що пізніше, то краще"],
};

function Intro({ g }: { g: BlurryPublic }) {
  const steps = STEPS[g.mode] ?? STEPS.mix;
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 items-center gap-12" data-testid="blurry-intro">
      <Glasses />
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-6xl leading-none font-black text-balance">Сліпошарий еліас</h1>
        <ol className="mt-6 flex flex-col gap-4">
          {steps.map((s, i) => (
            <li key={s} className="flex items-start gap-4 text-2xl leading-snug font-bold">
              <span className="font-display grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sun text-xl font-black text-ink">{i + 1}</span>
              <span className="max-w-[34ch]">{s}</span>
            </li>
          ))}
        </ol>
        <p className="mt-5 max-w-[46ch] text-xl leading-snug font-bold text-cream/70">Ще є «Підглянути» — на телефоні видно трохи більше. І туман: хто вже відповів, може зіпсувати кадр решті.</p>
        <div className="mt-6 max-w-xl">
          <TimerBar timer={g.timer} serverNow={g.serverNow} />
        </div>
      </div>
    </motion.div>
  );
}

/** Таблиця окуліста: рядки поволі стають різкими */
function Glasses() {
  const rows = ["С", "ЛІ", "ПОШ", "АРИЙ", "ЕЛІАС"];
  return (
    <div className="sticker w-[21rem] shrink-0 bg-[#fbf7ec] px-6 pt-5 pb-7 text-center text-[#1c1626]" aria-hidden>
      {rows.map((r, i) => (
        <motion.div key={r} initial={{ filter: `blur(${16 - i}px)` }} animate={{ filter: "blur(0px)" }} transition={{ duration: 2.2 + i * 1.6, ease: "easeOut" }} className="font-display leading-[1.12] font-black" style={{ fontSize: `${7.4 - i * 1.25}rem`, letterSpacing: "0.12em" }}>
          {r}
        </motion.div>
      ))}
    </div>
  );
}

function Collect({ g, players }: { g: BlurryPublic; players: PlayerView[] }) {
  const n = Object.values(g.photos).reduce((a, b) => a + b, 0);
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col gap-5" data-testid="blurry-collect">
      <div className="flex items-start gap-6">
        <div className="flex-1">
          <h2 className="font-display text-5xl leading-tight font-black">Клацніть щось навколо</h2>
          <p className="mt-2 max-w-[46ch] text-2xl leading-snug font-bold text-cream/75">Капець, пательню, кота, вміст холодильника. Підпишіть одним словом і нікому не показуйте.</p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={96} sound />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-4 content-center gap-4">
        {players.map((p) => {
          const c = g.photos[p.id] ?? 0;
          return (
            <div key={p.id} className="sticker flex items-center gap-3 bg-night-2 p-3">
              <Avatar avatar={p.avatar} size={56} offline={!p.connected} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xl font-black">{p.name}</div>
                <div className="text-lg font-bold text-cream/70">{p.bot ? "без камери" : g.ready.includes(p.id) ? `готово, кадрів: ${c}` : c ? `кадрів: ${c}` : "шукає жертву…"}</div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-center text-2xl font-black">
        Кадрів у грі: {n}
        {n < BLURRY.framesPhotos && <span className="text-cream/60"> · решту доберемо зі своїх</span>}
      </p>
    </motion.div>
  );
}

// ---------- Кадр ----------

function Round({ g, players, byId, paused }: { g: BlurryPublic; players: PlayerView[]; byId: ById; paused: boolean }) {
  const f = g.frame!;
  const kind = BLURRY_KINDS[f.kind];
  const fx = BLURRY_EFFECTS[f.effect];
  const t = g.twist && BLURRY_TWISTS[g.twist];
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 gap-5" data-testid={`blurry-${g.phase}`}>
      <div className="relative flex min-h-0 min-w-0 flex-1" data-alb="blurry-frame">
        <Frame g={g} paused={paused} className="h-full w-full" testid="blurry-frame" />
        {g.phase === "card" && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="sticker max-w-[30rem] bg-cream px-9 py-6 text-center text-ink">
              <div className="text-6xl">{t ? t.emoji : kind.emoji}</div>
              <div className="font-display mt-2 text-4xl leading-tight font-black">{t ? t.title : fx.title}</div>
              <p className="mt-2 text-xl leading-snug font-bold">{t ? t.text : fx.text}</p>
              {g.final && !t && <p className="mt-2 text-xl font-black text-buoy">Останній кадр: усі бали ×2</p>}
            </div>
          </div>
        )}
        {g.reveal?.credit && <span className="absolute right-3 bottom-3 max-w-[85%] truncate rounded-md bg-[#14101d]/80 px-2 py-0.5 text-sm font-bold text-white">{g.reveal.credit}</span>}
        {g.fog && (
          <motion.div {...phaseIn} className="sticker-sm absolute bottom-4 left-1/2 -translate-x-1/2 bg-cream px-5 py-2 text-2xl font-black whitespace-nowrap text-ink">
            💨 Туман напускає {byId.get(g.fog)?.name}
          </motion.div>
        )}
      </div>
      <div className="flex w-[20rem] shrink-0 flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Chip>
              {g.round} з {g.total}
            </Chip>
            {(g.final || g.twist === "double") && <Chip className="bg-buoy text-white">бали ×2</Chip>}
            {t && g.twist !== "double" && (
              <Chip className="bg-grape text-cream">
                {t.emoji} {t.title}
              </Chip>
            )}
          </div>
          {g.phase === "show" && <Timer timer={g.timer} serverNow={g.serverNow} size={84} sound />}
        </div>
        {g.phase === "reveal" && g.reveal ? <Answer g={g} byId={byId} /> : <Ask g={g} players={players} paused={paused} ask={kind.ask} />}
      </div>
    </motion.div>
  );
}

function Ask({ g, players, paused, ask }: { g: BlurryPublic; players: PlayerView[]; paused: boolean; ask: string }) {
  const by = new Map(g.answers.map((a) => [a.id, a]));
  const slim = players.length > 6;
  return (
    <>
      <h2 className="font-display text-4xl leading-tight font-black text-balance" data-testid="blurry-ask">
        {ask}
      </h2>
      <Meter g={g} paused={paused} />
      {g.hint && (
        <motion.div {...phaseIn} className="sticker-sm bg-sun px-4 py-2 text-lg leading-snug font-black text-ink" data-testid="blurry-hint">
          🤥 {g.hint}
        </motion.div>
      )}
      <div className={`flex min-h-0 flex-col ${slim ? "gap-1.5" : "gap-2"}`}>
        {players.map((p) => {
          const a = by.get(p.id);
          const text = !a ? (g.phase === "card" ? "" : "придивляється") : a.state === "typing" ? "відповідає…" : a.state === "right" ? "вгадано" : "мимо";
          const tone = a?.state === "right" ? "bg-[#1f9d6b] text-white" : a?.state === "wrong" ? "bg-buoy text-white" : a ? "bg-sun text-ink" : "bg-night-2";
          return (
            <div key={p.id} className={`sticker-sm flex items-center gap-2.5 px-2.5 ${slim ? "py-0.5" : "py-1.5"} ${tone}`} data-testid={`blurry-row-${a?.state ?? "look"}`}>
              <Avatar avatar={p.avatar} size={slim ? 28 : 34} offline={!p.connected} />
              <span className="min-w-0 flex-1 truncate text-lg font-black">{p.name}</span>
              <span className={`text-base font-bold ${a ? "" : "text-cream/60"}`}>{text}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Скільки зараз коштує «Знаю!» */
function Meter({ g, paused }: { g: BlurryPublic; paused: boolean }) {
  const progress = useProgress(g, paused);
  const [p, setP] = useState(0);
  const read = useRef(progress);
  read.current = progress;
  useEffect(() => {
    const id = setInterval(() => setP(read.current()), 150);
    return () => clearInterval(id);
  }, []);
  const double = g.final || g.twist === "double";
  return (
    <div className="sticker-sm overflow-hidden bg-night-2" data-testid="blurry-meter">
      <div className="flex items-baseline justify-between px-4 pt-2">
        <span className="text-lg font-bold text-cream/75">«Знаю!» зараз</span>
        <span className="font-display text-3xl font-black text-sun tabular-nums">{blurryPoints(p, double)}</span>
      </div>
      <div className="mt-1.5 h-2.5 bg-ink/50">
        <div className="h-full bg-sun" style={{ width: `${100 - p * 80}%` }} />
      </div>
    </div>
  );
}

function Answer({ g, byId }: { g: BlurryPublic; byId: ById }) {
  const r = g.reveal!;
  const author = r.author && byId.get(r.author.id);
  const slim = r.rows.length > 5;
  return (
    <>
      <div className="sticker bg-cream px-4 py-3 text-ink">
        <div className={`font-display leading-tight font-black text-balance ${r.answer.length > 34 ? "text-xl" : r.answer.length > 18 ? "text-2xl" : "text-3xl"}`} data-testid="blurry-answer">
          {r.answer}
        </div>
        {r.note && <div className="mt-1 text-base leading-snug font-bold">{r.note}</div>}
        {r.lied !== null && <div className="mt-1 text-base font-black text-buoy">{r.lied ? "Підказка брехала" : "Підказка була чесна"}</div>}
      </div>
      {author && (
        <div className="sticker-sm flex items-center gap-2.5 bg-grape px-2.5 py-1.5 text-cream">
          <Avatar avatar={author.avatar} size={34} />
          <span className="min-w-0 flex-1 truncate text-lg font-black">Фото: {author.name}</span>
          <span className="font-display text-xl font-black">+{r.author!.points}</span>
        </div>
      )}
      <div className={`flex min-h-0 flex-col ${slim ? "gap-1.5" : "gap-2"}`} data-testid="blurry-rows">
        {!r.rows.length && <p className="text-xl leading-snug font-bold text-cream/75">Жодного «Знаю!». Кадр виграє в усіх.</p>}
        {r.rows.map((x) => {
          const p = byId.get(x.id);
          if (!p) return null;
          return (
            <div key={x.id} className={`sticker-sm flex items-center gap-2.5 bg-night-2 px-2.5 ${slim ? "py-0.5" : "py-1.5"}`} style={{ borderColor: x.right ? "#2bb673" : undefined }}>
              <Avatar avatar={p.avatar} size={slim ? 28 : 34} offline={!p.connected} />
              <span className={`min-w-0 flex-1 leading-tight ${slim ? "flex items-baseline gap-2" : ""}`}>
                <span className={`block truncate text-lg font-black ${slim && !x.right ? "max-w-[55%] shrink-0" : ""}`}>{p.name}</span>
                {!x.right && <span className={`block truncate font-bold text-cream/70 ${slim ? "text-sm" : "text-base"}`}>{x.text ? `«${x.text}»` : "мовчить"}</span>}
              </span>
              {x.right ? (
                <span className="font-display text-xl font-black text-sun">
                  {x.first && "⚡"}+{x.points}
                </span>
              ) : x.appeal ? (
                <span className="text-base font-black whitespace-nowrap text-cream/85">
                  👍 {x.appeal.yes}/{x.appeal.need}
                </span>
              ) : (
                <span className="text-lg font-black text-buoy">мимо</span>
              )}
            </div>
          );
        })}
      </div>
      {r.rows.length < 5 && r.rows.some((x) => x.appeal && !x.appeal.done) && <p className="text-base leading-snug font-bold text-cream/70">Відповідь майже та сама? Зарахуйте її з телефонів: треба більшість.</p>}
    </>
  );
}
