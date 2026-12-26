import { useEffect, useRef, type ReactNode } from "react";
import {
  GameMsg,
  QUIZ_BETS,
  QUIZ_JOKERS,
  QUIZ_OPTION_STYLES,
  QUIZ_TWISTS,
  STROOP_COLORS,
  type QuizAction,
  type QuizBetLevel,
  type QuizPrivate,
  type QuizPublic,
  type QuizQuestionView,
  type StroopColor,
} from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { Avatar } from "../../components/Avatar";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useGamePublic } from "../../lib/useGame";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { useFrame, useServerClock } from "./clock";
import { TRAP_TITLES } from "./lines";
import { Figure, type FigureState } from "./Storm";
import { KiteArt, Thing, TwistIcon } from "./Things";
import "./quiz.css";

type Send = (a: QuizAction) => void;

const COLORS = QUIZ_OPTION_STYLES.map((_, i) => `var(--ans-${i + 1})`);

export function QuizPlayer({ room, state, players, me, priv }: PlayerGameProps<QuizPrivate>) {
  useWakeLock();
  const g = useGamePublic<QuizPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const send: Send = (a) => room.send(GameMsg.Action, a);
  return (
    <div className="qz qz-ph" data-testid="quiz-phone" data-phase={g.phase}>
      <Screen g={g} priv={priv} me={me} players={players} send={send} room={room} />
    </div>
  );
}

function Screen({ g, priv, me, players, send, room }: { g: QuizPublic; priv: QuizPrivate | null; me: PlayerView; players: PlayerView[]; send: Send; room: Room }) {
  switch (g.phase) {
    case "twist": {
      const t = QUIZ_TWISTS[g.twist!];
      return <Look me={me} room={room} title={t.title} text={t.text} art={<TwistIcon id={g.twist!} className="h-32" />} />;
    }
    case "bet":
      return <Bet priv={priv} send={send} />;
    case "question":
      if (priv?.pick !== null && priv?.pick !== undefined) return <Answered g={g} pick={priv.pick} me={me} />;
      return <Answer g={g} q={g.question!} priv={priv} send={send} players={players} />;
    case "reveal":
    case "trapReveal":
      return <Result key={`${g.round.number}-${g.question?.index}-${g.trapIndex?.index}`} last={priv?.last ?? null} g={g} me={me} room={room} />;
    case "trap":
      return <Trap g={g} priv={priv} me={me} send={send} />;
    case "scores": {
      const rank = [...players].sort((a, b) => b.score - a.score).findIndex((p) => p.id === me.id) + 1;
      return <Look me={me} room={room} title={`Місце ${rank}`} text={`Балів: ${me.score.toLocaleString("uk")}`} state={rank === 1 ? "dry" : "wait"} />;
    }
    case "roundIntro":
      return g.round.kind === "trap" ? (
        <Look me={me} room={room} title="Пастка!" text="Дивись на ТВ, а палець тримай над кнопкою. Але не поспішай" art={<Thing id="cat:a" className="h-32" />} />
      ) : (
        <Look me={me} room={room} title={g.round.title} text={g.round.multiplier > 1 ? `Бали ×${g.round.multiplier}` : "Тримай парасолю напоготові"} />
      );
    default:
      return <Look me={me} room={room} title="Бліц-квіз" text="Питання — на ТВ, відповіді — тут. Знаєш — тисни хутко. Не знаєш — теж тисни, але тихо молись" />;
  }
}

/** Екран, де нічого тиснути: дивимось на ТВ */
function Look({ me, room, title, text, art, state = "wait" }: { me: PlayerView; room: Room; title: string; text: string; art?: ReactNode; state?: FigureState }) {
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        {art ?? <PhoneFigure me={me} state={state} />}
        <h2 className="text-3xl">{title}</h2>
        <p className="max-w-[30ch] text-base leading-snug">{text}</p>
      </div>
      <ReactionBar room={room} />
    </>
  );
}

function PhoneFigure({ me, state, size = 150, zapAt = 0 }: { me: PlayerView; state: FigureState; size?: number; zapAt?: number }) {
  return (
    <div style={{ "--u": "1px", height: size, marginTop: state === "ready" ? 26 : 0 } as React.CSSProperties}>
      <Figure avatar={me.avatar} state={state} size={size} zapAt={zapAt} />
    </div>
  );
}

// ---------- Ставка ----------

function Bet({ priv, send }: { priv: QuizPrivate | null; send: Send }) {
  const mine = priv?.bet ?? null;
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <h2 className="text-center text-3xl">Твоя ставка</h2>
      <p className="qz-note">Фінальне питання. Скільки не шкода спалити?</p>
      {([1, 2, 3] as QuizBetLevel[]).map((lvl) => (
        <button
          key={lvl}
          onClick={() => {
            buzz(20);
            send({ t: "bet", level: lvl });
          }}
          aria-pressed={mine === lvl}
          className="qz-btn flex items-center justify-between px-4 py-4 text-left"
          style={{ "--c": COLORS[[3, 2, 0][lvl - 1]], opacity: mine && mine !== lvl ? 0.45 : 1 } as React.CSSProperties}
        >
          <span className="text-2xl">{QUIZ_BETS[lvl].title}</span>
          <span className="text-right text-sm leading-tight">
            виграш ×{QUIZ_BETS[lvl].win}
            <br />
            {QUIZ_BETS[lvl].lose ? `помилка ${QUIZ_BETS[lvl].lose}` : "без ризику"}
          </span>
        </button>
      ))}
      <p className="qz-note opacity-80">{mine ? "Можна передумати, поки йде час" : "\u00a0"}</p>
    </div>
  );
}

// ---------- Відповідь ----------

const ansSize = (n: number) => (n <= 10 ? 23 : n <= 22 ? 19 : n <= 36 ? 16.5 : 15);

function Answer({ g, q, priv, send, players }: { g: QuizPublic; q: QuizQuestionView; priv: QuizPrivate | null; send: Send; players: PlayerView[] }) {
  const pick = (option: number) => {
    buzz(25);
    send({ t: "answer", option });
  };
  const order = priv?.order ?? [0, 1, 2, 3];
  const now = useServerClock(g.serverNow);
  const memory = q.twist === "memory" && q.hideAt !== null;
  useFrame(memory && now() < (q.hideAt ?? 0));
  const hidden = memory && now() >= (q.hideAt ?? 0);

  if (q.twist === "runaway") return <Runaway q={q} pick={pick} cut={priv?.cut ?? []} below={<Jokers priv={priv} send={send} />} />;

  const shuffled = q.twist === "shuffle";
  const handicap = !!priv?.handicap;
  return (
    <>
      <p className="qz-note">
        {q.crowd ? "Обирай те, що обере більшість" : handicap ? "Ти попереду всіх. Тримайся!" : shuffled ? "Кнопки перемішано — читай!" : hidden ? "Пам'ятаєш, де що?" : "На який дах стрибаєш?"}
      </p>
      <div className={`qz-grid ${handicap ? "qz-shaky" : ""}`} style={{ rotate: handicap ? "180deg" : undefined }}>
        {order.map((i) => {
          // Альбатрос тримає цей варіант у дзьобі — на його місці лише порожня рамка
          if (priv?.stolen === i) return <div key={i} data-alb={`quiz-opt-${i}`} className="qz-hole text-sm">вкрадено</div>;
          if (priv?.cut.includes(i)) return <div key={i} className="qz-hole text-sm opacity-70">вирізано</div>;
          const seen = priv?.peek?.[i] ?? 0;
          const o = q.options[i];
          const who = q.crowd ? players.find((p) => p.name === o) : undefined;
          return (
            <button key={i} data-alb={`quiz-opt-${i}`} data-testid="quiz-answer" data-option={i} onClick={() => pick(i)} className="qz-btn qz-ans" style={{ "--c": shuffled ? "#e4dcf4" : COLORS[i], fontSize: ansSize(o.length) } as React.CSSProperties}>
              {who ? <Avatar avatar={who.avatar} size={46} /> : !shuffled && <i>{QUIZ_OPTION_STYLES[i].shape}</i>}
              {!hidden && <span>{o}</span>}
              {seen > 0 && <b className="qz-peek">обрали: {seen}</b>}
            </button>
          );
        })}
      </div>
      <Jokers priv={priv} send={send} />
    </>
  );
}

/** Підказки: по одній кожного виду на гру */
function Jokers({ priv, send }: { priv: QuizPrivate | null; send: Send }) {
  if (!priv?.jokers.length) return null;
  return (
    <div className="qz-jokers" data-testid="quiz-jokers">
      {priv.jokers.map((j) => (
        <button
          key={j}
          aria-label={QUIZ_JOKERS[j].text}
          className="qz-btn"
          onClick={() => {
            buzz([15, 25, 15]);
            send({ t: "joker", joker: j });
          }}
        >
          {j === "half" ? "Прибрати два" : "Підглянути"}
        </button>
      ))}
    </div>
  );
}

/** Відповіді-втікачі: кульки, що відбиваються від стінок */
function Runaway({ q, pick, cut, below }: { q: QuizQuestionView; pick: (i: number) => void; cut: number[]; below: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    const area = box.current!;
    const W = () => area.clientWidth;
    const H = () => area.clientHeight;
    const balls = [0, 1, 2, 3].map((i) => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 90;
      return { x: (i % 2) * 0.5 * W() + 10, y: Math.floor(i / 2) * 0.45 * H() + 10, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
    });
    let last = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      // Що далі — то швидше
      const boost = 1 + dt * 0.25;
      balls.forEach((b, i) => {
        const el = els.current[i];
        if (!el) return;
        b.vx *= boost;
        b.vy *= boost;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const maxX = W() - el.offsetWidth;
        const maxY = H() - el.offsetHeight;
        if (b.x < 0 || b.x > maxX) {
          b.vx = -b.vx;
          b.x = Math.max(0, Math.min(maxX, b.x));
        }
        if (b.y < 0 || b.y > maxY) {
          b.vy = -b.vy;
          b.y = Math.max(0, Math.min(maxY, b.y));
        }
        el.style.transform = `translate(${b.x}px, ${b.y}px)`;
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <>
      <p className="qz-note">Відповіді здуло вітром. Лови правильну!</p>
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border-[3px] border-[#14102a] bg-[#14102a66]" data-testid="runaway">
        {q.options.map((o, i) => (
          <button
            key={i}
            ref={(el) => {
              els.current[i] = el;
            }}
            onPointerDown={() => pick(i)}
            data-testid="quiz-answer"
            className={`qz-btn qz-ans !absolute top-0 left-0 w-[44%] !rounded-full !py-3 !transition-none ${cut.includes(i) ? "invisible" : ""}`}
            style={{ "--c": COLORS[i], fontSize: Math.min(17, ansSize(o.length)) } as React.CSSProperties}
          >
            <span>{o}</span>
          </button>
        ))}
      </div>
      {below}
    </>
  );
}

function Answered({ g, pick, me }: { g: QuizPublic; pick: number; me: PlayerView }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
      <PhoneFigure me={me} state="ready" />
      <h2 className="text-2xl">Парасолю розкрито</h2>
      <p className="qz-btn px-4 py-2 text-lg" style={{ "--c": COLORS[pick] } as React.CSSProperties}>
        {g.question?.twist === "memory" ? QUIZ_OPTION_STYLES[pick].shape : g.question?.options[pick]}
      </p>
      <p className="qz-note opacity-85">{g.question?.crowd ? "Сподівайся, що інші думають так само" : "Тепер головне — щоб не довелося ховатись"}</p>
    </div>
  );
}

// ---------- Пастки ----------

function Trap({ g, priv, me, send }: { g: QuizPublic; priv: QuizPrivate | null; me: PlayerView; send: Send }) {
  const t = g.trap!;
  const pressed = priv?.pressed ?? "none";
  const now = useServerClock(g.serverNow);
  useFrame(now() < t.startAt);
  const started = now() >= t.startAt;

  if (pressed !== "none") {
    const text = { early: "Зарано! −300", wrong: "Не той колір!", ok: t.kind === "kite" ? "Змотано. Тепер дивись, як горять інші" : "Є! Чекаємо решту", late: "Запізно", fried: "Підсмажило!" }[pressed];
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <PhoneFigure me={me} state={pressed === "ok" ? "dry" : pressed === "late" ? "wait" : "fried"} />
        <h2 className="max-w-[16ch] text-3xl">{text}</h2>
      </div>
    );
  }

  if (t.kind !== "stroop") {
    const kite = t.kind === "kite";
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <div className="flex items-center gap-3">
          {kite ? <KiteArt color="#f2545b" className="h-20" /> : <Thing id={t.target} className="h-20" />}
          <p className="max-w-[17ch] text-left text-lg leading-tight">{kite ? "Змотай раніше, ніж ударить блискавка" : `Тисни, лише коли побачиш на ТВ ${t.hint}`}</p>
        </div>
        <button
          disabled={kite && !started}
          onPointerDown={() => {
            buzz(30);
            send({ t: "press" });
          }}
          data-testid="quiz-press"
          className="qz-btn qz-round disabled:opacity-50"
          style={{ "--c": kite ? "var(--ans-4)" : "var(--ans-1)" } as React.CSSProperties}
        >
          {kite ? "Змотуй!" : "Тисни!"}
        </button>
        <p className="qz-note opacity-85">{kite ? "Що довше чекаєш, то більше балів" : "Дивись на ТВ, а не сюди"}</p>
      </div>
    );
  }

  return (
    <>
      <h2 className="text-center text-xl">{started ? "Яким кольором світиться вивіска?" : TRAP_TITLES.stroop}</h2>
      <div className="qz-grid">
        {(Object.keys(STROOP_COLORS) as StroopColor[]).map((c) => (
          <button
            key={c}
            disabled={!started}
            onPointerDown={() => {
              buzz(25);
              send({ t: "color", color: c });
            }}
            className="qz-btn disabled:opacity-30"
            style={{ "--c": STROOP_COLORS[c].hex } as React.CSSProperties}
            aria-label={STROOP_COLORS[c].word}
          />
        ))}
      </div>
    </>
  );
}

// ---------- Результат ----------

function Result({ last, g, me, room }: { last: QuizPrivate["last"]; g: QuizPublic; me: PlayerView; room: Room }) {
  const pts = last?.points ?? 0;
  const r = g.reveal;
  const trap = g.phase === "trapReveal";
  // На ТВ блискавка б'є трохи згодом — телефон не поспішає з новиною
  const wait = trap ? 0 : 1.3;
  useEffect(() => {
    const id = setTimeout(() => buzz(pts > 0 ? [40, 30, 40] : last?.correct === false && !(trap && !pts) ? [200, 60, 120] : 0), wait * 1000);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const picked = r ? r.picks[me.id] !== undefined : true;
  const burnt = trap ? !!g.trapResult?.failed.includes(me.id) : picked && !last?.correct;
  const right = r && g.question ? r.right.map((i) => g.question!.options[i]).join(" / ") : "";
  const notes = [
    (r?.streaks[me.id] ?? 0) >= 2 && `Серія: ${r!.streaks[me.id]} поспіль`,
    r?.theft?.to === me.id && `Найхутчіше! Вкрадено ${r.theft.amount}`,
    r?.theft?.from === me.id && `У тебе вкрали ${r.theft.amount}`,
  ].filter(Boolean);
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <PhoneFigure me={me} state={burnt ? "fried" : last?.correct ? "dry" : "wait"} zapAt={wait} />
        <div className="qz-late flex flex-col items-center gap-3" style={{ animationDelay: `${wait}s` }}>
          <div className="qz-pts" style={{ color: pts > 0 ? "var(--ans-4)" : pts < 0 ? "#ff8b90" : "var(--paper)" }}>
            {pts > 0 ? `+${pts}` : pts}
          </div>
          {r && <p className="qz-bubble">{right ? <>Правильно: <b className="text-[#fff]">{right}</b></> : "Компанія не змовилась"}</p>}
          {notes.map((n) => (
            <p key={String(n)} className="text-lg text-[var(--hot)]">
              {n}
            </p>
          ))}
        </div>
      </div>
      <ReactionBar room={room} />
    </>
  );
}
