import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { GameMsg, NOISE_FX, NOISE_POINTS, type NoisePublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { burst } from "../../lib/confetti";
import { useMusicHold } from "../../lib/music";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { stopSpeech, useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FitColumn } from "../common";
import { FinalHost } from "../Final";
import { noiseLine } from "../narration";
import { askMic, reportMic, useRecorder } from "../reverse/mic";
import { usePlay } from "../reverse/player";
import type { HostGameProps } from "../types";
import { Door, Glass, Meter, Stairwell } from "./Stairwell";
import "./noise.css";

type ById = Map<string, PlayerView>;

export function NoiseHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<NoisePublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? noiseLine(g, byId) : null);
  // Поки стогнуть за дверима, музика й ведучий мовчать
  useMusicHold(!!g && ["rec", "guess", "best"].includes(g.phase));
  useTvMic(g?.studio);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <FitColumn>
      <Hall g={g} byId={byId} room={room} />
    </FitColumn>
  );
}

/** Спитати мікрофон екрана на самому початку. Не дадуть — граємо наживо або на телефон */
function useTvMic(studio: string | undefined) {
  useEffect(() => {
    if (!studio) return;
    let gone = false;
    void askMic().then((ok) => {
      if (!gone) void reportMic(studio, ok);
    });
    return () => {
      gone = true;
    };
  }, [studio]);
}

function Hall({ g, byId, room }: { g: NoisePublic; byId: ById; room: Room }) {
  const box = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setU(Math.min(el.clientWidth / 1180, el.clientHeight / 520));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const loud = useLoudness(g, byId, room, box);
  const open = g.phase === "reveal" || g.phase === "best";
  const cast = g.phase === "best" ? g.best!.cast : g.cast;
  return (
    <div ref={box} className="nz sticker min-h-0 flex-1 overflow-hidden !rounded-2xl" data-testid="noise" data-phase={g.phase} style={{ fontSize: 16 * (u || 1) }}>
      <Stairwell />
      <Door n={g.phase === "intro" || g.phase === "roundIntro" ? g.round || 1 : g.turn + 1} open={open} loud={loud}>
        {open &&
          cast.map((id) => (
            <div key={id} className="flex w-full flex-col items-center" style={{ gap: ".3em" }}>
              <Face id={id} byId={byId} em={cast.length > 1 ? 6 : 8} />
              <b className="nz-title w-full truncate text-center" style={{ fontSize: "1.2em", padding: "0 .3em" }}>
                {nameOf(byId, id)}
              </b>
              {(g.reveal?.gained[id] ?? 0) > 0 && (
                <span className="nz-tag nz-title" data-red style={{ fontSize: "1.2em" }}>
                  +{g.reveal!.gained[id]}
                </span>
              )}
            </div>
          ))}
      </Door>
      <motion.div key={`${g.phase}-${g.round}-${g.turn}`} {...phaseIn} className="absolute flex flex-col" style={{ inset: "1.2em 3.6em 1em 25em", gap: ".8em" }}>
        <Side g={g} byId={byId} loud={loud} />
      </motion.div>
    </div>
  );
}

const nameOf = (byId: ById, id: string | undefined) => (id ? (byId.get(id)?.name ?? "?") : "?");
const both = (byId: ById, ids: string[]) => ids.map((id) => nameOf(byId, id)).join(" і ");

/**
 * Гучність за дверима: мікрофон екрана, телефона чи сам запис. Пишемо прямо у --lvl, без перемальовок.
 * Повертає, чи зараз узагалі щось звучить.
 */
function useLoudness(g: NoisePublic, byId: ById, room: Room, box: RefObject<HTMLDivElement | null>) {
  const sound = usePlay(g.play);
  const broken = useCallback(() => void reportMic(g.studio, false), [g.studio]);
  const bot = !!byId.get(g.rec?.by ?? "")?.bot;
  const tap = useRecorder(g.rec, "tv", !bot, broken);
  const phone = useRef(0);
  useEffect(() => {
    const off = room.onMessage(GameMsg.Frame, (d: { level?: number }) => {
      if (typeof d?.level === "number") phone.current = d.level;
    });
    return () => void off();
  }, [room]);
  const [playing, setPlaying] = useState(false);
  const p = g.play;
  useEffect(() => {
    if (!p) return setPlaying(false);
    setPlaying(true);
    const t = setTimeout(() => setPlaying(false), p.clip.ms + 150);
    return () => clearTimeout(t);
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const on = g.rec?.state === "on";
  const loud = on || playing;
  const device = bot ? "bot" : g.rec?.device;
  useEffect(() => {
    const el = box.current;
    if (!el || !loud) return;
    let raf = 0;
    let soft = 0;
    const step = () => {
      raf = requestAnimationFrame(step);
      const fake = 0.35 + 0.4 * Math.abs(Math.sin(performance.now() / 170)) * Math.random();
      const v = !on ? (sound.current?.sound?.level() ?? 0) : device === "phone" ? phone.current : device === "tv" ? (tap.current?.level ?? 0) : fake;
      soft += (Math.min(1, v) - soft) * 0.4;
      el.style.setProperty("--lvl", soft.toFixed(2));
    };
    step();
    return () => {
      cancelAnimationFrame(raf);
      el.style.setProperty("--lvl", "0");
    };
  }, [loud, on, device]); // eslint-disable-line react-hooks/exhaustive-deps
  return loud;
}

/** Аватар у розмірі літер */
function Face({ id, byId, em }: { id: string; byId: ById; em: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [px, setPx] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => setPx(el.clientWidth);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const p = byId.get(id);
  return (
    <span ref={ref} className="nz-face" style={{ width: `${em}em`, height: `${em}em` }}>
      {p && px > 0 && <Avatar avatar={p.avatar} size={px} />}
    </span>
  );
}

function Clock({ g }: { g: NoisePublic }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const last = useRef(0);
  useEffect(() => {
    if (g.phase === "guess" && seconds <= 5 && seconds > 0 && seconds !== last.current) sfx.tick();
    last.current = seconds;
  }, [seconds, g.phase]);
  return (
    <span className="nz-tag nz-title tabular-nums" data-hot={seconds <= 10} style={{ fontSize: "1.6em" }} data-testid="noise-clock">
      {seconds}
    </span>
  );
}

function Head({ g, title, sub, clock }: { g: NoisePublic; title: string; sub?: string; clock?: boolean }) {
  return (
    <div className="flex items-start justify-between" style={{ gap: "1em" }}>
      <div className="min-w-0">
        {g.round > 0 && g.phase !== "best" && (
          <div className="flex" style={{ gap: ".5em", marginBottom: ".5em" }}>
            <span className="nz-tag">{g.kind === "duet" ? "Двоє за дверима" : "Соло за дверима"}</span>
            {g.multiplier > 1 && (
              <span className="nz-tag" data-red>
                Бали ×{g.multiplier}
              </span>
            )}
            {g.phase !== "roundIntro" && g.turns > 1 && (
              <span className="nz-tag">
                {g.turn + 1} з {g.turns}
              </span>
            )}
          </div>
        )}
        <h2 className="nz-title" style={{ fontSize: title.length > 34 ? "1.9em" : title.length > 15 ? "2.2em" : "2.6em", overflowWrap: "anywhere" }} data-testid="noise-head">
          {title}
        </h2>
        {sub && <p style={{ fontSize: "1.2em", fontWeight: 700, marginTop: ".2em" }}>{sub}</p>}
      </div>
      <div className="flex shrink-0 items-start" style={{ gap: ".7em" }}>
        {clock && <Clock g={g} />}
        {g.filth !== null && <Meter value={g.filth} />}
      </div>
    </div>
  );
}

function Side({ g, byId, loud }: { g: NoisePublic; byId: ById; loud: boolean }) {
  const who = both(byId, g.cast);
  switch (g.phase) {
    case "intro":
      return <Intro />;
    case "roundIntro":
      return (
        <>
          <Head g={g} title={g.kind === "duet" ? "Тепер по двоє" : g.multiplier > 1 ? "Останнє коло" : "По одному"} sub={g.kind === "duet" ? "Спільна сцена, у кожного своя роль. Починайте разом" : "Озвучуєш картку самими звуками. Слів не можна"} />
          <Notice title={g.kind === "duet" ? "Що чекає на зал" : "Пам'ятка сусідам"} lines={["За відповідь до трьохсот балів, хто швидше, тому більше", "Те саме, про що всі подумали, інколи й справді правда"]} />
        </>
      );
    case "pick":
      return (
        <>
          <Head g={g} title={g.cast.length > 1 ? `За дверима ${who}` : `За двері заходить ${who}`} sub="Обирає в телефоні, що зараз звучатиме" clock />
          <Ears g={g} byId={byId} loud={false} />
          <Micro g={g} byId={byId} />
        </>
      );
    case "rec": {
      const r = g.rec;
      const [title, sub] =
        r?.state === "on"
          ? ["Тихо! Слухаємо", "Вухо до дверей і не сміятися, бо не чути"]
          : r?.state === "busy" || r?.state === "done"
            ? ["Записано", "Зараз пролунає ще раз, і тоді вгадуємо"]
            : r?.error
              ? ["Нічого не чути", "Соромитись пізно. Ближче до мікрофона й голосніше"]
              : [`Готується ${who}`, "Кнопка в телефоні: тримати й озвучувати. Слів не можна"];
      return (
        <>
          <Head g={g} title={title} sub={sub} clock={r?.state === "ready"} />
          <Ears g={g} byId={byId} loud={loud} />
          {r?.state === "ready" && <Micro g={g} byId={byId} />}
        </>
      );
    }
    case "guess":
      return (
        <>
          <Head g={g} title="Що там насправді?" clock />
          <Options g={g} byId={byId} />
          <Crew g={g} byId={byId} />
        </>
      );
    case "reveal":
      return (
        <>
          <Head g={g} title={g.options[g.reveal!.right]} sub={g.reveal!.fx !== "none" ? `Звучало так: ${NOISE_FX[g.reveal!.fx].toLowerCase()}` : undefined} />
          <Options g={g} byId={byId} />
        </>
      );
    case "best":
      return (
        <>
          <Head g={g} title="Найпідозріліший звук вечора" sub={`Подумали про те саме: ${g.best!.fooled}`} />
          <Notice title="А насправді це було" lines={[g.best!.text]} big />
        </>
      );
    default:
      return null;
  }
}

function Intro() {
  const rules: [string, string][] = [
    ["Таємна картка", "Телефон каже, що озвучити. Штангіст, гострий борщ, масаж"],
    ["Самі звуки", "До шести секунд і жодного слова. Не соромся, двері зачинено"],
    ["Ефект", "Запис можна пустити за стінкою, у під'їзді чи з підвалу"],
    ["Те саме", "Усі думають про ЦЕ, а там пристойне? Бали тому, хто озвучує"],
  ];
  return (
    <>
      <div>
        <div className="nz-title" style={{ fontSize: "3.7em" }}>
          Що це за звук?
        </div>
        <div style={{ fontSize: "1.35em", fontWeight: 700 }}>Стогне весь під'їзд, а причина пристойна. Майже завжди</div>
      </div>
      <div className="my-auto grid grid-cols-2" style={{ gap: "1.1em .9em" }}>
        {rules.map(([t, text], i) => (
          <motion.div key={t} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.3 }} className="nz-card nz-note" style={{ padding: ".8em 1em" }}>
            <b className="nz-title block" style={{ fontSize: "1.4em" }}>
              {t}
            </b>
            <span style={{ fontSize: "1.15em", fontWeight: 600 }}>{text}</span>
          </motion.div>
        ))}
      </div>
      <div className="flex flex-wrap" style={{ gap: ".5em" }}>
        <span className="nz-tag">Відповідь до +{NOISE_POINTS.fast}</span>
        <span className="nz-tag">Тебе вгадали +{NOISE_POINTS.hit}</span>
        <span className="nz-tag" data-red>
          Подумали про те саме +{NOISE_POINTS.that}
        </span>
      </div>
    </>
  );
}

function Notice({ title, lines, big }: { title: string; lines: string[]; big?: boolean }) {
  return (
    <div className="nz-card nz-note my-auto self-start" style={{ padding: "1.1em 1.5em", maxWidth: "36em" }}>
      <b className="nz-title block" style={{ fontSize: "1.5em", marginBottom: ".4em" }}>
        {title}
      </b>
      {lines.map((l) => (
        <p key={l} className={big ? "nz-title" : undefined} style={{ fontSize: big ? "2.3em" : "1.25em", fontWeight: big ? 900 : 700, marginTop: ".3em" }}>
          {l}
        </p>
      ))}
    </div>
  );
}

/** Куди говорити */
function Micro({ g, byId }: { g: NoisePublic; byId: ById }) {
  const by = g.cast[0];
  if (byId.get(by)?.bot) return null;
  const device = g.rec?.device ?? (g.phones.includes(by) ? "phone" : g.tv === "ok" ? "tv" : "live");
  const text = device === "phone" ? `Пише телефон: ${nameOf(byId, by)}` : device === "tv" ? "Пише мікрофон біля екрана. Підходьте ближче" : "Мікрофона немає, тож слухаємо наживо. Гучніше!";
  return (
    <span className="nz-tag mt-auto self-start" style={{ fontSize: "1.15em" }} data-testid="noise-mic">
      {text}
    </span>
  );
}

/** Зала під дверима: кожен зі своєю склянкою */
function Ears({ g, byId, loud }: { g: NoisePublic; byId: ById; loud: boolean }) {
  return (
    <div className="nz-ears my-auto" data-loud={loud} data-testid="noise-ears">
      {[...byId.values()]
        .filter((p) => !g.cast.includes(p.id))
        .map((p) => (
          <div key={p.id} className="nz-ear">
            <Glass />
            <Face id={p.id} byId={byId} em={4.6} />
            <span className="nz-tag justify-center" style={{ maxWidth: "100%", marginTop: ".3em", padding: ".1em .5em", fontSize: ".95em" }}>
              <span className="truncate">{p.name}</span>
            </span>
          </div>
        ))}
    </div>
  );
}

function Options({ g, byId }: { g: NoisePublic; byId: ById }) {
  const r = g.reveal;
  const that = g.options.length - 1;
  return (
    <div className="my-auto grid grid-cols-2" style={{ gap: ".7em" }} data-testid="noise-options">
      {g.options.map((text, i) => {
        const on = r ? Object.keys(r.guesses).filter((id) => r.guesses[id] === i) : [];
        return (
          <div key={text} className="nz-card nz-opt" data-that={i === that} data-right={r ? r.right === i : undefined} data-dim={r ? r.right !== i && !on.length : undefined}>
            <b className="min-w-0 flex-1" style={{ fontSize: text.length > 34 ? "1.12em" : "1.28em", fontWeight: 800 }}>
              {text}
            </b>
            {on.length > 0 && (
              <span className="flex flex-wrap justify-end" style={{ gap: ".15em", maxWidth: "9em" }}>
                {on.map((id) => (
                  <span key={id} className="flex flex-col items-center">
                    <Face id={id} byId={byId} em={2} />
                    {(r!.gained[id] ?? 0) > 0 && <b style={{ fontSize: ".85em" }}>+{r!.gained[id]}</b>}
                  </span>
                ))}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Crew({ g, byId }: { g: NoisePublic; byId: ById }) {
  const prev = useRef(g.done.length);
  useEffect(() => {
    if (g.done.length > prev.current) sfx.pop();
    prev.current = g.done.length;
  }, [g.done.length]);
  return (
    <div className="flex flex-wrap" style={{ gap: ".4em" }}>
      {g.actors.map((id) => (
        <span key={id} className="nz-tag" data-hot={g.done.includes(id)} style={{ maxWidth: "10em", paddingLeft: ".25em" }}>
          <Face id={id} byId={byId} em={1.5} />
          <span className="truncate">{nameOf(byId, id)}</span>
        </span>
      ))}
    </div>
  );
}

function useSounds(g: NoisePublic | null) {
  const prev = useRef<NoisePublic | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = g;
    if (!g || !p) return;
    if (g.rec?.state === "on" && p.rec?.state !== "on") stopSpeech();
    if (g.phase === p.phase) return;
    if (g.phase === "pick") sfx.knock();
    if (g.phase === "guess") stopSpeech();
    if (g.phase === "reveal") {
      sfx.creak();
      const fooled = Object.values(g.reveal!.guesses).filter((i) => i === g.reveal!.that && i !== g.reveal!.right).length;
      setTimeout(() => (fooled ? sfx.sneaky() : sfx.surprise()), 450);
      if (Object.values(g.reveal!.guesses).includes(g.reveal!.right)) burst({ x: 0.2, y: 0.5, power: 0.5 });
    }
  }, [g]);
}
