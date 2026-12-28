import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, GameMsg, TSYT_COLORS, TSYT_SENSES, TSYT_TWISTS, type TsytHostData, type TsytPublic } from "@vechirka/shared";
import { motion } from "framer-motion";
import { useGamePublic } from "../../lib/useGame";
import { onSpeaking, stopSpeech, useNarration } from "../../lib/speech";
import { useMusicHold } from "../../lib/music";
import { phaseIn } from "../../lib/phase";
import type { PlayerView } from "../../lib/types";
import { Timer } from "../../components/Timer";
import { TvStage } from "../../components/TvStage";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import { micAllowed } from "../reverse/mic";
import type { HostGameProps } from "../types";
import { tsytLine } from "../narration";
import { Doll } from "./Doll";
import { useEar } from "./ear";
import { Hut } from "./Hut";
import { paintCat, paintGiant, paintGoose, paintMouse, paintPan, paintSlipper } from "./paint";

const mouse = (color: string, carry = -1, freeze = false) => (g: CanvasRenderingContext2D) => paintMouse(g, { color, walk: freeze ? 0 : 1.2, left: false, carry, stun: false, freeze, turbo: false, t: 0 });

export function TsytHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<TsytPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? tsytLine(g, byId) : null);
  // Під час гри в кімнаті має бути чути лише вас
  useMusicHold(!!g && (g.phase === "hush" || g.phase === "shout" || g.phase === "prep" || g.phase === "night"));
  useSounds(g);
  const retry = useHostEar(room, g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const names = g.order.map((id) => byId.get(id)?.name ?? "");
  return (
    <TvStage name="tsyt" foot={58} scene={<Hut room={room} g={g} names={names} />}>
      {g.phase !== "intro" && <Hud g={g} byId={byId} />}
      {g.phase === "intro" && (
        <Over>
          <Intro />
        </Over>
      )}
      {g.phase === "ears" && (
        <Over>
          <Ears g={g} byId={byId} retry={retry} />
        </Over>
      )}
      {(g.phase === "hush" || g.phase === "shout") && (
        <Over key={g.phase}>
          <Tune shout={g.phase === "shout"} />
        </Over>
      )}
      {g.phase === "prep" && (
        <Over>
          <Prep g={g} />
        </Over>
      )}
      {g.phase === "morning" && <Morning g={g} byId={byId} />}
      <Roster g={g} byId={byId} />
    </TvStage>
  );
}

/** Мікрофон біля екрана. Поки говорить сам велетень чи ведучий, сервер вуха не слухає */
function useHostEar(room: Room, g: TsytPublic | null) {
  const [attempt, setAttempt] = useState(0);
  const talk = useRef(false);
  const send = useCallback((d: TsytHostData) => room.send(GameMsg.Host, d), [room]);
  useEffect(() => {
    const off = onSpeaking((on) => {
      talk.current = on;
      send({ t: "ear", v: 0, talk: on });
    });
    return () => void off();
  }, [send]);
  useEar({
    on: !!g && g.phase !== "final",
    phase: g?.phase ?? null,
    attempt,
    chime: () => sfx.gong(),
    report: (ok) => send({ t: "mic", ok }),
    send: (v) => send({ t: "ear", v, talk: talk.current }),
  });
  return () => setAttempt((n) => n + 1);
}

const Over = ({ children }: { children: ReactNode }) => (
  <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-4 pb-18">
    {children}
  </motion.div>
);

function Hud({ g, byId }: { g: TsytPublic; byId: Map<string, PlayerView> }) {
  if (!g.night) return null;
  const night = g.phase === "night";
  return (
    <div className="pointer-events-none absolute inset-x-4 top-3 flex items-start gap-2">
      <div className="flex max-w-[27rem] flex-wrap gap-2">
        <Chip>
          Ніч {g.night}/{g.nights}
        </Chip>
        {(night || g.phase === "prep") && (
          <Chip className={g.cheese >= g.quota ? "bg-lime text-ink" : "bg-sun text-ink"}>
            <span className="tabular-nums" data-testid="tsyt-cheese">
              Сир: {g.cheese}/{g.quota}
            </span>
          </Chip>
        )}
        {night && g.twist && <Chip className="bg-grape text-cream">{TSYT_TWISTS[g.twist].title}</Chip>}
        {night && g.whisper && <Chip className="max-w-80 truncate bg-cream text-ink">Тсс! Шепоче {byId.get(g.whisper)?.name}</Chip>}
      </div>
      {night && (
        <div className="ml-auto flex items-start gap-2">
          <span className="sticker-sm flex items-center gap-1.5 bg-night-2 px-3 py-1.5" title="Скільки разів прокидався" data-testid="tsyt-wakes">
            {[0, 1, 2].map((i) => (
              <Eye key={i} open={i < g.wakes} />
            ))}
          </span>
          <Timer timer={g.timer} serverNow={g.serverNow} size={64} />
        </div>
      )}
    </div>
  );
}

const Eye = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 34 24" width={34} height={24} aria-hidden>
    {open ? (
      <>
        <path d="M2 12Q17-6 32 12Q17 30 2 12Z" fill="#fff" stroke="#14222b" strokeWidth={3} />
        <circle cx={17} cy={12} r={6} fill="#e5484d" />
      </>
    ) : (
      <path d="M3 9Q17 22 31 9M8 15l-3 5M17 17v5M26 15l3 5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" />
    )}
  </svg>
);

function Intro() {
  const steps = [
    { title: "Виносьте сир", text: "Ви — миші. Хапайте шматки й несіть у нору ліворуч. Голову сиру котіть гуртом.", art: <Doll size={128} box={[-75, -145, 150, 155]} paint={mouse(TSYT_COLORS[0], 0)} /> },
    { title: "Цить!", text: "Велетень чує вас насправді: регіт, балачки, стілець. Що голосніше, то швидше прокинеться.", art: <Doll size={128} box={[-190, -275, 380, 385]} paint={(g) => sleeper(g)} /> },
    { title: "Завмріть", text: "Розплющив очі — не ворушіться й не смійтеся. Або ховайтеся в капець.", art: <Doll size={128} box={[-110, -120, 260, 170]} paint={(g) => (g.translate(20, 6), paintSlipper(g, true, 400), g.translate(-20, -6))} /> },
    { title: "Не смійтеся", text: "А гра смішитиме. Комусь ще й на телефон прийде дурниця, яку треба прошепотіти.", art: <Doll size={128} box={[-85, -200, 190, 210]} paint={(g) => paintGoose(g, true, 0, 0)} /> },
  ];
  return (
    <div className="card flex max-w-6xl flex-col gap-3 p-5" data-testid="tsyt-intro">
      <div className="grid grid-cols-4 gap-5">
        {steps.map((s) => (
          <div key={s.title} className="flex flex-col items-center text-center">
            <div className="flex h-32 items-end justify-center">{s.art}</div>
            <h3 className="font-display mt-2 text-xl leading-tight font-black text-sun">{s.title}</h3>
            <p className="mt-1 text-base leading-snug font-bold text-balance">{s.text}</p>
          </div>
        ))}
      </div>
      <p className="border-t-2 border-dashed border-cream/25 pt-3 text-center text-base font-bold text-cream/80">Браузер попросить мікрофон — дозвольте. Голоси ніде не записуються: гра бере лише гучність</p>
    </div>
  );
}
/** Сама голова велетня: у грі вона лежить на (992, −58) */
function sleeper(g: CanvasRenderingContext2D, cold = false) {
  g.save();
  g.translate(-992, 58);
  g.beginPath();
  g.rect(790, -340, 400, 400);
  g.clip();
  paintGiant(g, { breath: 0, eyes: 0, look: 0, mood: "sleep", noise: 0, sneeze: 0, blast: 0, talk: false, gas: 0, t: 0, cold });
  g.restore();
}

function Ears({ g, byId, retry }: { g: TsytPublic; byId: Map<string, PlayerView>; retry: () => void }) {
  const ready = g.tv === "ok" || g.phones.length > 0;
  return (
    <div className="card flex max-w-4xl items-center gap-6 p-6" data-testid="tsyt-ears">
      <Doll size={190} box={[-190, -275, 380, 385]} paint={(c) => sleeper(c)} />
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-4xl leading-tight font-black text-sun">{ready ? "Чує!" : "Велетень вас не чує"}</h2>
        {ready ? (
          <p className="text-xl font-bold">
            Слухає{g.tv === "ok" ? " мікрофон біля екрана" : ""}
            {g.tv === "ok" && g.phones.length ? " і телефони: " : g.phones.length ? " через телефони: " : ""}
            {g.phones.map((id) => byId.get(id)?.name).join(", ")}
          </p>
        ) : (
          <>
            <p className="text-xl leading-snug font-bold">{micAllowed() ? "Дозвольте мікрофон у браузері на цьому екрані" : "На цій адресі браузер не дає мікрофон: відкрийте екран через localhost"} або увімкніть його на будь-якому телефоні.</p>
            <p className="text-lg leading-snug font-bold text-cream/75">Без мікрофона теж можна: тоді велетня будитимуть лише каструлі та ваш мишачий тупіт.</p>
            {micAllowed() && (
              <button className="btn self-start bg-sun px-5 py-2 text-lg text-ink" onClick={retry} data-testid="tsyt-retry">
                Увімкнути мікрофон
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Tune({ shout }: { shout: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center" data-testid={shout ? "tsyt-shout" : "tsyt-hush"}>
      <div className={`font-display text-outline font-black text-white ${shout ? "text-9xl" : "text-8xl"}`}>{shout ? "СИ-И-ИР!" : "Цить!"}</div>
      <div className="card px-6 py-3 text-2xl font-bold">{shout ? "Усі разом, на весь голос. Востаннє, коли можна" : "Помовчіть кілька секунд: слухаю, як тихо у вас буває"}</div>
    </div>
  );
}

function Prep({ g }: { g: TsytPublic }) {
  const t = g.twist && TSYT_TWISTS[g.twist];
  const art =
    g.twist === "cat" ? (
      <Doll size={170} box={[-110, -150, 240, 165]} paint={(c) => paintCat(c, true, 0, false)} />
    ) : g.twist === "dishes" ? (
      <Doll size={150} box={[-75, -75, 160, 100]} paint={(c) => paintPan(c, 0)} />
    ) : (
      <Doll size={170} box={[-190, -275, 380, 385]} paint={(c) => sleeper(c, g.twist === "cold")} />
    );
  return (
    <div className="card flex max-w-4xl items-center gap-6 p-6" data-testid="tsyt-prep">
      {art}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="text-xl font-bold text-cream/75">
          Ніч {g.night} з {g.nights}
        </div>
        <h2 className="font-display text-4xl leading-tight font-black text-sun">{t ? t.title : "Тиха ніч"}</h2>
        <p className="max-w-[40ch] text-xl leading-snug font-bold">{t ? t.text : "Велетень хропе, сир лежить. Що може піти не так?"}</p>
        <p className="mt-1 text-lg font-bold">
          Винесіть сиру: <b className="font-display text-2xl text-sun">{g.quota}</b>
          <span className="ml-4 text-cream/75">{g.deaf ? "Мікрофона нема: не тупайте й не гриміть" : `Слух: ${TSYT_SENSES[g.sense].toLowerCase()}`}</span>
        </p>
      </div>
    </div>
  );
}

function Morning({ g, byId }: { g: TsytPublic; byId: Map<string, PlayerView> }) {
  const r = g.results[g.results.length - 1];
  if (!r) return null;
  const won = r.cheese >= r.quota;
  const title = won ? "Комора повна!" : r.how === "up" ? "Велетень устав" : "Ранок. Сиру замало";
  const rows = [...g.order].sort((a, b) => (r.gained[b] ?? 0) - (r.gained[a] ?? 0));
  const loud = r.loud && byId.get(r.loud)?.name;
  return (
    <motion.div {...phaseIn} className="absolute inset-x-0 bottom-18 flex justify-center p-3">
      <div className="card flex max-w-full items-center gap-5 px-6 py-4" data-testid="tsyt-morning">
        <Doll size={130} box={[-75, -145, 150, 155]} paint={mouse(TSYT_COLORS[Math.max(0, g.order.indexOf(rows[0]))], won ? 2 : -1, !won)} />
        <div className="min-w-0">
          <div className="font-display text-4xl leading-tight font-black text-sun">{title}</div>
          <div className="mt-1 text-xl font-bold">
            Сиру: {r.cheese} з {r.quota}
          </div>
          <div className="text-lg font-bold text-cream/75">{r.wakes ? `Прокидався разів: ${r.wakes}` : "Не прокинувся жодного разу!"}</div>
          {loud && <div className="max-w-80 truncate text-lg font-bold text-cream/75">Найгучніше іржання: {loud}</div>}
        </div>
        <div className={`grid gap-x-6 gap-y-0.5 border-l-2 border-dashed border-cream/25 pl-5 ${rows.length > 4 ? "grid-cols-2" : ""}`}>
          {rows.map((id) => (
            <div key={id} className="flex items-center gap-2 text-lg font-bold">
              <span className="size-4 shrink-0 rounded-full border-2 border-ink" style={{ background: TSYT_COLORS[g.order.indexOf(id) % 8] }} />
              <span className="max-w-36 min-w-20 flex-1 truncate">{byId.get(id)?.name}</span>
              <span className="font-display font-black text-sun tabular-nums">+{r.gained[id] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function Roster({ g, byId }: { g: TsytPublic; byId: Map<string, PlayerView> }) {
  return (
    <div className="absolute inset-x-4 bottom-2 flex h-12 gap-2">
      {g.order.map((id, i) => {
        const p = byId.get(id);
        const on = g.whisper === id;
        return (
          <div key={id} className={`sticker-sm flex min-w-0 flex-1 items-center gap-2 px-2 ${on ? "bg-cream text-ink" : "bg-night-2"}`}>
            <span className="grid size-8 shrink-0 place-items-center rounded-full border-[3px] text-lg leading-none" style={{ borderColor: TSYT_COLORS[i % 8] }}>
              {AVATARS[p?.avatar ?? 0]?.emoji}
            </span>
            <span className={`min-w-0 flex-1 truncate font-black ${g.order.length > 6 ? "text-sm" : "text-base"}`}>{p?.name}</span>
            {on && <span className="text-sm font-black">шепоче</span>}
          </div>
        );
      })}
    </div>
  );
}

function useSounds(g: TsytPublic | null) {
  const prev = useRef("");
  const phase = g?.phase;
  // Тиша — то тиша: ведучий теж замовкає
  useEffect(() => {
    if (phase === "hush" || phase === "shout" || phase === "night") stopSpeech();
  }, [phase]);
  const task = g?.whisper ?? null;
  useEffect(() => {
    if (task) sfx.sneaky();
  }, [task]);
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.night}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "prep") sfx.creak();
    if (g.phase === "shout") sfx.whoosh();
    if (g.phase === "morning") {
      const r = g.results[g.results.length - 1];
      if (r?.how === "dawn") sfx.rooster();
      if (r && r.cheese >= r.quota) {
        setTimeout(() => sfx.fanfare(), r.how === "dawn" ? 1300 : 0);
        burst({ x: 0.5, y: 0.3, power: 1 });
      } else if (r?.how === "up") sfx.trombone();
    }
  }, [g]);
}
