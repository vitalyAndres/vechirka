import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { GOLEM, GOLEM_CROWN, GOLEM_PARTS, GOLEM_VERDICT, GameMsg, TEL_CHALLENGES, TEL_H, TEL_W, golemEnds, hasInk, sanitizeDrawing, type GolemAction, type GolemPrivate, type GolemPublic, type TelDrawing } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { FitColumn, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Drawing, strokePath, useCanvas } from "../telephone/Drawing";
import { Sketchpad } from "../telephone/Sketchpad";
import { useAutoSubmit } from "../telephone/TelephonePlayer";
import { Puppet } from "./Puppet";
import { useSheets } from "./sheets";

const act = (room: Room, a: GolemAction) => room.send(GameMsg.Action, a);

export function GolemPlayer({ room, state, players, me, priv }: PlayerGameProps<GolemPrivate>) {
  const g = useGamePublic<GolemPublic>(state);
  const told = useTold(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <Watch room={room} emoji="🧟" title="Дивись на екран" text="Потвору вже зшивають. Наступна гра — твоя" />;
  if (g.phase === "intro") return <Watch room={room} emoji="🧟" title="Готуй палець" text="Малюєш частину тіла. Голову, тулуб чи ноги — гра скаже. Що далі з нею зробить решта — твоя біда" />;
  if (g.phase === "draw") {
    if (priv.submitted) return <Watch room={room} emoji="🪡" title="Здано!" text={`Чекаємо на решту: ${g.done.length} з ${players.length}`} />;
    if (!priv.task) return <Watch room={room} emoji="👀" title="Дивись на екран" />;
    return <Draw key={priv.key} room={room} g={g} priv={priv} task={priv.task} />;
  }
  if (g.phase === "sew") return <Watch room={room} emoji="🪡" title="Зшиваємо" text={priv.mine === null ? "Дивись на екран" : `Тут є і твоє: ${GOLEM_PARTS[priv.mine].toLowerCase()}`} />;
  if (g.phase === "vote" && g.beast) return <Vote room={room} g={g} priv={priv} />;
  if (g.phase === "parade") return <ParadeVote room={room} g={g} priv={priv} />;
  if (!told) return <Watch room={room} emoji="🥁" title={g.phase === "crown" ? "Рахуємо голоси" : "Зараз щось відпаде"} text="Дивись на екран" />;
  if (g.phase === "verdict" && g.verdict) return <Verdict g={g} meId={me.id} />;
  if (g.phase === "crown" && g.crown) {
    const k = g.crown.authors.indexOf(me.id);
    return (
      <Center>
        <div className="text-8xl">{k >= 0 ? "👑" : "👏"}</div>
        <h2 className="font-display text-4xl font-black">{k >= 0 ? "Корона твоя!" : "Корона — не твоя"}</h2>
        {k >= 0 && <p className="font-display text-4xl font-black text-sun">+{GOLEM.crown}</p>}
        <p className="max-w-[28ch] text-lg font-bold text-cream/70">{k >= 0 ? `Третина слави: ${GOLEM_PARTS[k].toLowerCase()} — твоя робота` : "Мистецтво суб'єктивне. Так усі кажуть, коли програють"}</p>
      </Center>
    );
  }
  return null;
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

/** Телефон розповідає підсумок на пів секунди пізніше за ТВ */
function useTold(g: GolemPublic | null): boolean {
  const key = g && (g.phase === "verdict" || g.phase === "crown") ? `${g.cycle}-${g.phase}-${g.beast?.id}` : "";
  const [done, setDone] = useState("");
  useEffect(() => {
    if (!key || !g?.timer) return;
    const [at, total] = g.phase === "verdict" ? [GOLEM_VERDICT.fall + 300, GOLEM_VERDICT.total] : [GOLEM_CROWN.show, GOLEM_CROWN.total];
    const passed = g.timer.duration - (g.timer.endsAt - g.serverNow);
    const id = setTimeout(() => setDone(key), Math.max(0, (at / total) * g.timer.duration - passed) + 450);
    return () => clearTimeout(id);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return !!key && done === key;
}

function Clock({ g }: { g: GolemPublic }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  const hot = active && seconds <= 5;
  return <span className={`sticker-sm font-display grid h-10 min-w-13 shrink-0 place-items-center px-2 text-xl font-black ${hot ? "bg-buoy text-white" : "bg-cream text-ink"}`}>{seconds}</span>;
}

// ---------- Малювання ----------

/** Смужка сусідньої частини поверх аркуша: з неї й починається твоя */
function Strip({ d }: { d: TelDrawing }) {
  const ref = useCanvas((ctx, w) => {
    const k = w / TEL_W;
    ctx.clearRect(0, 0, w, TEL_H * k);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, GOLEM.band * k);
    ctx.clip();
    ctx.fillStyle = "#ffe9a8";
    ctx.fillRect(0, 0, w, TEL_H * k);
    ctx.lineCap = ctx.lineJoin = "round";
    for (const s of d) strokePath(ctx, s, k);
    ctx.restore();
  });
  return <canvas ref={ref} className="absolute inset-x-0 top-0 aspect-[4/3] w-full" data-testid="golem-strip" />;
}

/** Ледь помітна підказка, де що має бути */
const GUIDE = [
  <path key={0} d="M500 90a220 250 0 0 1 0 500a220 250 0 0 1 0-500M430 575V750M570 575V750" />,
  <path key={1} d="M430 0V110L290 180L380 750M570 0V110L710 180L620 750" />,
  <path key={2} d="M380 0L350 690H260M500 160L480 690M620 0L650 690H740M500 160L520 690" />,
];

/** Найширше полотно 4:3, яке разом із кольорами й пензлями влазить у вільне місце */
function PadBox({ children }: { children: (width: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => setW(Math.round(Math.max(220, Math.min(el.clientWidth, ((el.clientHeight - TOOLS) * TEL_W) / TEL_H))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="min-h-0 flex-1">
      {w > 0 && children(w)}
    </div>
  );
}
/** Висота двох рядів під полотном, px */
const TOOLS = 100;

function Draw({ room, g, priv, task }: { room: Room; g: GolemPublic; priv: GolemPrivate; task: NonNullable<GolemPrivate["task"]> }) {
  useWakeLock();
  const saved = `vk.golem.${room.roomId}.${priv.key}`;
  const initial = useMemo(() => {
    try {
      return sanitizeDrawing(JSON.parse(sessionStorage.getItem(saved) ?? "[]"));
    } catch {
      return [];
    }
  }, [saved]);
  const drawing = useRef<TelDrawing>(initial);
  const lastDraft = useRef(0);
  const later = useRef(0);
  const [ink, setInk] = useState(hasInk(initial));
  const [ends, setEnds] = useState(!!golemEnds(initial));
  const c = TEL_CHALLENGES.find((x) => x.id === task.challenge?.id);
  const submit = () => {
    if (!hasInk(drawing.current)) return;
    clearTimeout(later.current);
    act(room, { t: "submit", drawing: drawing.current });
  };
  useAutoSubmit(g, submit);
  useEffect(() => () => clearTimeout(later.current), []);
  const draft = () => {
    lastDraft.current = Date.now();
    act(room, { t: "draft", drawing: drawing.current });
  };
  const open = task.part < 2 && ink && !ends;
  return (
    <FitColumn>
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1 leading-tight" data-testid="golem-task">
          <div className="font-display text-xl leading-tight font-black text-balance">{g.mode === "mix" ? task.order : `${GOLEM_PARTS[task.part]}: ${task.order}`}</div>
          {/* Завжди один рядок: інакше аркуш з'їжджає з-під пальця, коли підказка міняється */}
          <div className={`mt-0.5 truncate text-sm leading-snug font-bold ${open ? "text-sun" : "text-cream/75"}`}>
            {open && c?.id === "one" ? "Не дійшло до низу. Ще раз!" : open ? "Доведи лінії до самого низу" : task.part ? "Продовж лінії з жовтої смужки" : "Шия — до самого низу аркуша"}
          </div>
        </div>
        <Clock g={g} />
      </div>
      {c && (
        <div className="sticker-sm flex items-center gap-2 bg-grape px-2.5 py-1 text-sm leading-tight font-bold text-cream" data-testid="golem-challenge">
          <span className="text-xl">{c.emoji}</span>
          <span>
            <b className="font-display font-black">{c.title}.</b> {c.hint}
          </span>
        </div>
      )}
      {/* Аркуш займає ширину, але поступається висотою: кнопка має лишатися на екрані й з підступом */}
      <PadBox>{(width) => <Sketchpad
        padWidth={width}
        challenge={task.challenge?.id ?? null}
        color={task.challenge?.color}
        initial={initial}
        over={
          <>
            {!ink && (
              <svg viewBox={`0 0 ${TEL_W} ${TEL_H}`} className="absolute inset-0 h-full w-full" fill="none" stroke="#14222b" strokeOpacity={0.16} strokeWidth={9} strokeDasharray="4 26" strokeLinecap="round" aria-hidden>
                {GUIDE[task.part]}
              </svg>
            )}
            {task.part > 0 && <Strip d={task.strip} />}
          </>
        }
        onChange={(d) => {
          drawing.current = d;
          setInk(hasInk(d));
          setEnds(!!golemEnds(d));
          try {
            sessionStorage.setItem(saved, JSON.stringify(d));
          } catch {
            // Приватний режим або мало місця — обійдемося чернеткою на сервері
          }
          // Не частіше ніж раз на секунду, але останній штрих доходить завжди
          clearTimeout(later.current);
          const wait = lastDraft.current + 1000 - Date.now();
          if (wait <= 0) draft();
          else later.current = window.setTimeout(draft, wait);
        }}
      />}</PadBox>
      <button
        className="btn-primary font-display mt-auto py-2.5 text-2xl disabled:opacity-50"
        data-testid="golem-send"
        disabled={!ink}
        onClick={() => {
          buzz(30);
          submit();
        }}
      >
        Готово
      </button>
    </FitColumn>
  );
}

// ---------- Голосування ----------

function Vote({ room, g, priv }: { room: Room; g: GolemPublic; priv: GolemPrivate }) {
  const list = useSheets(g.beast!.parts);
  return (
    <FitColumn>
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-display text-2xl font-black">Що відпаде?</div>
          <div className="text-sm font-bold text-cream/75">{priv.vote === null ? "За своє голосувати не можна" : "Можна передумати"}</div>
        </div>
        <Clock g={g} />
      </div>
      {GOLEM_PARTS.map((name, i) => {
        const mine = priv.mine === i;
        const on = priv.vote === i;
        return (
          <button
            key={name}
            data-testid="golem-vote"
            disabled={mine}
            aria-pressed={on}
            onClick={() => {
              buzz(20);
              act(room, { t: "vote", i });
            }}
            className={`sticker flex min-h-0 flex-1 items-center gap-4 px-3 py-2 text-left ${on ? "bg-buoy text-white" : "bg-night-2"} ${mine ? "opacity-55" : ""}`}
          >
            <span className="grid h-full min-w-0 flex-1 place-items-center [container-type:size]">
              <span className="block w-[min(100cqw,133cqh)]">{list && <Drawing drawing={list[i]} />}</span>
            </span>
            <span className="font-display w-[38%] text-2xl leading-tight font-black">
              {name}
              <span className="block text-sm font-bold">{mine ? "твоя робота" : on ? "геть!" : i ? `шов ${g.beast!.seams[i - 1]}%` : ""}</span>
            </span>
          </button>
        );
      })}
    </FitColumn>
  );
}

function ParadeVote({ room, g, priv }: { room: Room; g: GolemPublic; priv: GolemPrivate }) {
  const n = g.parade.length;
  const cols = n > 4 ? 3 : 2;
  return (
    <FitColumn>
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-display text-2xl font-black">Кому корона?</div>
          <div className="text-sm font-bold text-cream/75">За ту, де голова твоя, не можна</div>
        </div>
        <Clock g={g} />
      </div>
      <div className="grid min-h-0 flex-1 gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.ceil(n / cols)}, minmax(0, 1fr))` }}>
        {g.parade.map((b, i) => {
          const mine = priv.mine === i;
          const on = priv.vote === i;
          return (
            <button
              key={b.id}
              data-testid="golem-vote"
              disabled={mine}
              aria-pressed={on}
              aria-label={`${i + 1}: ${b.title}`}
              onClick={() => {
                buzz(20);
                act(room, { t: "vote", i });
              }}
              className={`sticker relative min-h-0 overflow-hidden !rounded-xl ${on ? "outline-4 outline-sun" : ""} ${mine ? "opacity-50" : ""}`}
              style={{ background: on ? "#ffd75e" : "#cfe3e6" }}
            >
              <Puppet beast={b} still room={0.86} className="absolute inset-0 h-full w-full" />
              <span className="sticker-sm font-display absolute top-1.5 left-1.5 grid h-8 w-8 place-items-center bg-sun text-base font-black text-ink">{i + 1}</span>
              {on && <span className="absolute top-1 right-1.5 text-2xl">👑</span>}
            </button>
          );
        })}
      </div>
    </FitColumn>
  );
}

function Verdict({ g, meId }: { g: GolemPublic; meId: string }) {
  const v = g.verdict!;
  const part = v.authors.indexOf(meId);
  const pts = v.points[meId] ?? 0;
  useEffect(() => buzz(part >= 0 && part === v.fallen ? [80, 60, 160] : [30, 40, 60]), []); // eslint-disable-line react-hooks/exhaustive-deps
  const title = part < 0 ? (v.fallen === null ? "Усе тримається" : `Відпало: ${GOLEM_PARTS[v.fallen].toLowerCase()}`) : v.auto[part] ? "Тут працює асистент" : part === v.fallen ? "Твоє відпало" : "Твоє тримається";
  return (
    <Center>
      <div className="text-8xl">{part < 0 ? "🧟" : part === v.fallen ? "💥" : "🧱"}</div>
      <h2 className="font-display text-4xl leading-tight font-black" data-testid="golem-verdict">
        {title}
      </h2>
      {pts !== 0 && (
        <p className={`font-display text-4xl font-black ${pts < 0 ? "text-buoy" : "text-sun"}`}>
          {pts > 0 ? "+" : "−"}
          {Math.abs(pts)}
        </p>
      )}
      {part > 0 && !v.auto[part] && <p className="text-lg font-bold text-cream/70">Твій шов: {g.beast!.seams[part - 1]}%</p>}
    </Center>
  );
}
