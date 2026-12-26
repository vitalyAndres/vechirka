import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { DUEL_ANSWER_MAX, DUEL_ANTICS, DUEL_BUBBLE_MAX, GameMsg, duelRule, type DuelAntic, type DuelPrivate, type DuelPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { ReactionBar } from "../../components/Reactions";
import { once } from "../../lib/once";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { Goose, SIDES, Sack, Star, Trophy } from "./Club";
import { UNMASK } from "./DuelHost";
import { ROUND_TEXTS, ROUND_TITLES, gooseWord } from "./lines";
import { Scene, hasScene } from "./Scenes";
import "./duel.css";

type Send = (action: object) => void;

export function DuelPlayer({ room, state, players, me, priv }: PlayerGameProps<DuelPrivate>) {
  const g = useGamePublic<DuelPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const send: Send = (action) => room.send(GameMsg.Action, action);
  return (
    <div className="tz tz-ph" data-testid="duel-phone" data-phase={g.phase}>
      <Body g={g} priv={priv} me={me} players={players} room={room} send={send} />
    </div>
  );
}

function Body({ g, priv, me, players, room, send }: { g: DuelPublic; priv: DuelPrivate | null; me: PlayerView; players: PlayerView[]; room: Room; send: Send }) {
  switch (g.phase) {
    case "write":
    case "showdownWrite":
      if (!g.actors.includes(me.id) || !priv?.prompts.length) return <Look room={room} title="Антракт" text="Артисти ще пишуть. Займай місце ближче до сцени" art={<Goose w={30} mic={false} />} />;
      return <Write key={`${g.phase}-${g.round}`} g={g} priv={priv} me={me} send={send} />;
    case "vote":
      if (!g.matchup?.voters.includes(me.id)) return <Dance g={g} send={send} />;
      return <Vote key={`${g.round}-${g.matchup.index}`} g={g} priv={priv} send={send} />;
    case "result":
      return <Result key={`${g.round}-${g.matchup?.index}`} g={g} me={me} players={players} myVote={priv?.myVote ?? null} room={room} />;
    case "showdownVote":
      if (!g.actors.includes(me.id)) return <Look room={room} title="Голосує зал" text="Дивись на сцену" art={<Goose w={30} mic={false} />} />;
      return <Notes g={g} priv={priv} send={send} />;
    case "showdownReveal":
      return <Bow g={g} me={me} room={room} />;
    case "scores": {
      const place = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt).findIndex((p) => p.id === me.id) + 1;
      const gain = g.gained[me.id] ?? 0;
      return (
        <Look room={room} title={place === 1 ? "Твоє ім'я — найбільшими літерами" : `Рядок на афіші: ${place}`} text={`Балів: ${me.score.toLocaleString("uk")}`} art={<Star avatar={me.avatar} pose={place === 1 ? "win" : "idle"} size={32} />}>
          {gain > 0 && <b className="tz-big">+{gain.toLocaleString("uk")}</b>}
        </Look>
      );
    }
    case "roundIntro":
      return <Look room={room} title={ROUND_TITLES[g.round]} text={`${ROUND_TEXTS[g.round]}${g.round < g.totalRounds ? `. Бали ×${g.multiplier}` : ""}`} art={g.round === g.totalRounds ? <Trophy w={26} /> : <Goose mood="laugh" w={30} mic={false} />} />;
    default:
      return <Look room={room} title="Хто смішніше?" text="Пиши смішно, голосуй чесно, ухиляйся від помідорів" art={<Goose mood="sly" w={32} mic={false} />} />;
  }
}

function Look({ room, title, text, art, children }: { room: Room; title: string; text?: string; art: ReactNode; children?: ReactNode }) {
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center">
        {art}
        <h2 className="text-3xl">{title}</h2>
        {children}
        {text && <p className="max-w-[30ch] text-base leading-snug">{text}</p>}
      </div>
      <ReactionBar room={room} />
    </>
  );
}

function Seconds({ g }: { g: DuelPublic }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  return active ? <span className="float-right ml-2 tabular-nums">{seconds} с</span> : null;
}

// ---------- Пишемо ----------

function Write({ g, priv, me, send }: { g: DuelPublic; priv: DuelPrivate; me: PlayerView; send: Send }) {
  const { prompts, error } = priv;
  const [editId, setEditId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [word, setWord] = useState<string | null>(null);
  const current = prompts.find((p) => p.id === editId) ?? prompts.find((p) => !p.answer) ?? null;
  const index = current ? prompts.indexOf(current) : -1;
  const answered = prompts.filter((p) => p.answer).length;

  useEffect(() => {
    setText(current?.id === editId ? (current?.answer ?? "") : "");
    setWord(null);
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (answered > 0) buzz([20, 40, 20]);
  }, [answered]);
  useEffect(() => {
    if (error) buzz([60, 40, 60]);
  }, [error]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!current || !text.trim()) return;
    send({ type: "answer", promptId: current.id, text });
    setEditId(null);
  }

  if (!current)
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
        <Star avatar={me.avatar} pose="win" size={26} />
        <h2 className="text-2xl">Номер готовий</h2>
        {prompts.map((p) => (
          <button key={p.id} type="button" className="tz-ask w-full" data-small="" onClick={() => setEditId(p.id)} aria-label={`Змінити: ${p.answer}`}>
            <small>{p.text}</small>
            {p.answer}
          </button>
        ))}
        <p className="tz-note2">Торкнись відповіді, щоб переписати. Чекаємо на інших</p>
      </div>
    );

  const rule = duelRule(current.rule);
  const film = hasScene(current.scene);
  const max = current.scene ? DUEL_BUBBLE_MAX : DUEL_ANSWER_MAX;
  return (
    <form onSubmit={submit} className="flex min-h-0 flex-col gap-2.5">
      <div className="tz-ask" data-small={film ? "" : undefined} data-testid="duel-ask">
        <small>
          <Seconds g={g} />
          {g.phase === "showdownWrite" ? "Останній вихід" : `${film ? "Німе кіно" : "Питання"}: ${index + 1} з ${prompts.length}`}
        </small>
        {current.text}
      </div>
      {film && <Scene id={current.scene!} text={text} />}
      {rule && (
        <div className="tz-cond" data-testid="duel-rule">
          {rule.title}
        </div>
      )}
      <div className="relative">
        <input data-alb="text" className="tz-input" autoFocus autoComplete="off" enterKeyHint="send" placeholder={film ? "Репліка в бульбашку…" : "Щось дуже смішне…"} maxLength={max} value={text} onChange={(e) => setText(e.target.value)} />
        <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-[#231216] opacity-60">{max - text.length}</span>
      </div>
      {error && <p className="tz-err">{error}</p>}
      <button className="tz-btn text-xl" style={{ "--c": "var(--gold)" } as CSSProperties} disabled={!text.trim()}>
        {index < prompts.length - 1 && !prompts[index + 1].answer ? "Далі" : "На сцену!"}
      </button>
      <button
        type="button"
        className="tz-btn tz-quiet text-base"
        data-testid="duel-word"
        onClick={() => {
          buzz(20);
          setWord(gooseWord());
        }}
      >
        {word ? (
          <>
            Уплети слово «<b className="text-[var(--gold)]">{word}</b>»
          </>
        ) : (
          "Не пишеться? Гусак підкине слово"
        )}
      </button>
    </form>
  );
}

// ---------- У мішку ----------

const ANTIC_NAMES: Record<DuelAntic, string> = { jump: "Стрибок", wave: "Помахати", spin: "Дзиґа" };

function Dance({ g, send }: { g: DuelPublic; send: Send }) {
  // Котрий мішок мій, знає лише сцена: на телефоні обидва однаково загадкові
  const [mine, setMine] = useState<{ n: number; kind: DuelAntic }>({ n: 0, kind: "jump" });
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
      <Sack side={0} antic={mine} size={30} />
      <h2 className="text-2xl">Це твоя дуель!</h2>
      <p className="tz-note2">Зал не знає, де ти. Викаблучуйся, поки голосують: симпатія теж рахується</p>
      <div className="grid w-full grid-cols-3 gap-2">
        {DUEL_ANTICS.map((kind) => (
          <button
            key={kind}
            className="tz-btn px-1 py-4 text-[15px]"
            data-testid={`duel-antic-${kind}`}
            onClick={() => {
              buzz(20);
              setMine((m) => ({ n: m.n + 1, kind }));
              send({ type: "antic", kind });
            }}
          >
            {ANTIC_NAMES[kind]}
          </button>
        ))}
      </div>
      <p className="tz-note2">
        Проголосували: {g.done.length} з {g.actors.length}
      </p>
    </div>
  );
}

// ---------- Голосуємо ----------

function Vote({ g, priv, send }: { g: DuelPublic; priv: DuelPrivate | null; send: Send }) {
  const m = g.matchup!;
  const [boost, setBoost] = useState(false);
  const mine = priv?.myVote ?? null;
  const rule = duelRule(m.rule);
  useEffect(() => {
    once(`duel-buzz-${g.round}-${m.index}`, () => buzz(40));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="tz-ask" data-small="">
        <small>
          <Seconds g={g} />
          {rule ? rule.title : `Дуель ${m.index} з ${m.total}`}
        </small>
        {m.prompt}
      </div>
      <div className="tz-opts">
        {([0, 1] as const).map((s) => (
          <button
            key={s}
            data-alb={`opt-${s}`}
            data-testid={`duel-vote-${s}`}
            data-picked={mine === String(s)}
            className="tz-btn"
            style={{ "--c": SIDES[s].color, "--f": (m.answers[s]?.length ?? 0) > 34 ? "18px" : (m.answers[s]?.length ?? 0) > 16 ? "22px" : "27px" } as CSSProperties}
            disabled={mine !== null}
            onClick={() => {
              buzz(30);
              send({ type: "vote", choice: String(s), super: boost });
            }}
          >
            <small>{SIDES[s].name}</small>
            {m.answers[s]}
          </button>
        ))}
      </div>
      {mine !== null ? (
        <p className="tz-note2">{priv?.superVote ? "Соняшник полетить на сцену. Він за дві квітки" : "Квітка готова. Чекаємо на решту"}</p>
      ) : priv?.superLeft ? (
        <button role="switch" aria-checked={boost} className={`tz-btn text-base ${boost ? "" : "tz-quiet"}`} style={{ "--c": "var(--gold)" } as CSSProperties} onClick={() => setBoost((b) => !b)} data-testid="duel-super">
          {boost ? "Кидаю соняшник: рахується за дві" : "Соняшник замість квітки (раз на гру)"}
        </button>
      ) : (
        <p className="tz-note2">Торкнись смішнішого — полетить квітка</p>
      )}
    </>
  );
}

function Result({ g, me, players, myVote, room }: { g: DuelPublic; me: PlayerView; players: PlayerView[]; myVote: string | null; room: Room }) {
  const [bare, setBare] = useState(false);
  const r = g.matchup?.result;
  const side = r ? r.authors.indexOf(me.id) : -1;
  useEffect(() => {
    const t = setTimeout(() => {
      setBare(true);
      if (side >= 0) buzz(r?.winner === side ? [40, 40, 120] : [200]);
    }, UNMASK * 1000);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return null;
  if (!bare) return <Look room={room} title="Знімаємо мішки…" art={<Sack side={side === 1 ? 1 : 0} size={32} />} />;
  if (side >= 0) {
    const won = r.winner === side;
    const pts = r.points[side];
    return (
      <Look
        room={room}
        title={r.winner === null ? "Нічия" : won ? (r.knockout ? "Розгром!" : "Квіти твої!") : r.knockout ? "Просимо в люк" : "Помідори теж вітамін"}
        text={r.forfeit ? (won ? "Суперник забув слова" : "Відповіді не було") : `Квіток: ${r.votes[side].length} з ${r.votes[0].length + r.votes[1].length}`}
        art={<Star avatar={me.avatar} pose={r.winner === null ? "idle" : won ? "win" : "lose"} size={32} splat={r.winner !== null && !won ? 3 : 0} />}
      >
        {pts > 0 && <b className="tz-big">+{pts.toLocaleString("uk")}</b>}
      </Look>
    );
  }
  const star = players.find((p) => p.id === r.authors[r.winner ?? 0]);
  const got = myVote === "0" || myVote === "1" ? players.find((p) => p.id === r.authors[Number(myVote)]) : null;
  return (
    <Look
      room={room}
      title={r.winner === null ? "Нічия" : `Перемагає ${star?.name ?? "хтось"}`}
      text={got ? `Твоя квітка дісталась: ${got.name}` : undefined}
      art={r.winner === null ? <Goose mood="shock" w={30} mic={false} /> : <Star avatar={star?.avatar ?? 0} pose="win" size={32} />}
    />
  );
}

// ---------- Останній вихід ----------

function Notes({ g, priv, send }: { g: DuelPublic; priv: DuelPrivate | null; send: Send }) {
  const sd = g.showdown!;
  const mine = priv?.myVote ?? null;
  const many = sd.options.length > 5;
  return (
    <>
      <div className="tz-ask" data-small="">
        <small>
          <Seconds g={g} />
          Останній вихід
        </small>
        {sd.prompt}
      </div>
      <div className="tz-opts" style={{ gap: many ? 7 : undefined }}>
        {sd.options.map((o, i) => {
          const own = o.id === priv?.myOptionId;
          return (
            <button
              key={o.id}
              data-alb={`opt-${i}`}
              data-testid="duel-pick"
              data-picked={mine === o.id}
              className="tz-btn"
              style={{ padding: "2px 10px", "--f": `${o.text.length > 36 ? (many ? 13.5 : 15.5) : many ? 16 : 18}px` } as CSSProperties}
              disabled={own || mine !== null}
              onClick={() => {
                buzz(30);
                send({ type: "vote", choice: o.id });
              }}
            >
              {o.text}
              {own && " (твоє)"}
            </button>
          );
        })}
      </div>
      <p className="tz-note2">{mine ? "Квітка полетіла. Чекаємо на решту" : "За найсмішніше — квітку. За себе не можна"}</p>
    </>
  );
}

function Bow({ g, me, room }: { g: DuelPublic; me: PlayerView; room: Room }) {
  const rv = g.showdown!.reveal!;
  const step = rv.steps[rv.current];
  const mine = step.author === me.id;
  useEffect(() => {
    if (mine) buzz(step.winner ? [40, 40, 40, 40, 160] : [60]);
  }, [mine, step.winner]);
  if (!mine) return <Look room={room} title="Поклони" text="Автори виходять на сцену. Плескай або кидай, що є" art={<Goose mood="sly" w={30} mic={false} />} />;
  return (
    <Look room={room} title={step.winner ? "Банка твоя!" : step.voters.length ? "Твій вихід!" : "Тиша в залі"} text={step.text} art={step.winner ? <Trophy w={28} /> : <Star avatar={me.avatar} pose={step.voters.length ? "idle" : "lose"} size={32} splat={step.voters.length ? 0 : 3} />}>
      {step.points > 0 && <b className="tz-big">+{step.points.toLocaleString("uk")}</b>}
    </Look>
  );
}
