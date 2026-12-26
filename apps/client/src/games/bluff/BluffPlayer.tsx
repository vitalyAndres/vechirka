import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { BLUFF_LIE_MAX, BLUFF_SURE_FINE, GameMsg, type BluffPrivate, type BluffPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { ReactionBar } from "../../components/Reactions";
import { once } from "../../lib/once";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { ROUND_TEXTS, ROUND_TITLES, names } from "./lines";
import { Fish, Fisher, LURE_COLORS, LaughIcon } from "./Pond";
import "./bluff.css";

type Send = (action: object) => void;

export function BluffPlayer({ room, state, players, me, priv }: PlayerGameProps<BluffPrivate>) {
  const g = useGamePublic<BluffPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const send: Send = (action) => room.send(GameMsg.Action, action);
  return (
    <div className="bf bf-ph" data-testid="bluff-phone" data-phase={g.phase}>
      {g.phase === "write" ? (
        <Write key={g.questionNumber} g={g} priv={priv} me={me} send={send} />
      ) : g.phase === "choose" ? (
        <Choose key={g.questionNumber} g={g} priv={priv} send={send} />
      ) : g.phase === "reveal" || g.phase === "scores" ? (
        <Result g={g} priv={priv} players={players} me={me} room={room} />
      ) : g.phase === "roundIntro" ? (
        <Look room={room} title={ROUND_TITLES[g.round]} text={`${ROUND_TEXTS[g.round]}. Бали ×${g.multiplier}`} art={<Fisher avatars={[me.avatar]} done size={26} />} />
      ) : (
        <Look room={room} title="Вигадай!" text="Бреши так, щоб клюнули. А на чужу брехню — не клюй" art={<Fisher avatars={[me.avatar]} size={26} />} />
      )}
    </div>
  );
}

function Look({ room, title, text, art }: { room: Room; title: string; text: string; art: ReactNode }) {
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        {art}
        <h2 className="text-3xl">{title}</h2>
        <p className="max-w-[30ch] text-base leading-snug">{text}</p>
      </div>
      <ReactionBar room={room} />
    </>
  );
}

function Seconds({ g }: { g: BluffPublic }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  return active ? <span className="float-right ml-2 tabular-nums">{seconds} с</span> : null;
}

// ---------- Брешемо ----------

function Write({ g, priv, me, send }: { g: BluffPublic; priv: BluffPrivate | null; me: PlayerView; send: Send }) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(true);
  const submitted = priv?.myLie ?? null;
  const hint = priv?.hint ?? null;

  useEffect(() => {
    if (!submitted) return;
    setEditing(false);
    buzz([20, 40, 20]);
  }, [submitted]);
  useEffect(() => {
    if (priv?.error) buzz([60, 40, 60]);
  }, [priv?.error]);
  // Позичена наживка одразу лягає в поле — можна закинути як є або підправити
  useEffect(() => {
    if (hint && !submitted) setText(hint);
  }, [hint]); // eslint-disable-line react-hooks/exhaustive-deps

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    if (submitted && text.trim() === submitted) return setEditing(false);
    send({ type: "lie", text });
  }

  const word = g.question?.word;
  return (
    <>
      <div className="bf-ask">
        <small>
          <Seconds g={g} />
          {g.question?.category}
        </small>
        {word ? (
          <>
            <b className="bf-title text-2xl">{word}</b> — що це таке?
          </>
        ) : (
          g.question?.text
        )}
      </div>
      {submitted && !editing ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <Fisher avatars={[me.avatar]} done size={26} />
          <p className="bf-btn px-5 text-xl" style={{ "--c": "var(--hot)" } as CSSProperties} data-testid="bluff-mine">
            {submitted}
          </p>
          <p className="bf-note">Закинуто. Тепер роби чесне обличчя</p>
          <button className="bf-btn text-base" onClick={() => (setText(submitted), setEditing(true))}>
            Перезакинути
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div className="relative">
            <input data-alb="text" className="bf-input" autoFocus autoComplete="off" enterKeyHint="send" placeholder={word ? "Це, мабуть…" : "Твоя брехня…"} maxLength={BLUFF_LIE_MAX} value={text} onChange={(e) => setText(e.target.value)} />
            <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-[#0d2029] opacity-60">{BLUFF_LIE_MAX - text.length}</span>
          </div>
          {priv?.error && <p className="bf-err">{priv.error}</p>}
          <button className="bf-btn text-xl" style={{ "--c": "var(--red)" } as CSSProperties} disabled={!text.trim()}>
            Закинути
          </button>
          {priv?.hintLeft && !submitted && (
            <button
              type="button"
              className="bf-btn text-base"
              data-testid="bluff-hint"
              onClick={() => {
                buzz(20);
                send({ type: "hint" });
              }}
            >
              Позичити наживку (раз на гру)
            </button>
          )}
          <p className="bf-note">{hint && !submitted ? "Наживка з коробки Сома. Можна підправити" : "Справжню відповідь не приймемо: треба збрехати"}</p>
        </form>
      )}
    </>
  );
}

// ---------- Клюємо ----------

function Choose({ g, priv, send }: { g: BluffPublic; priv: BluffPrivate | null; send: Send }) {
  const chosen = priv?.myChoice ?? null;
  const [sure, setSure] = useState(false);
  const left = priv?.sureLeft ?? 0;
  const whole = chosen ? !!priv?.sure : sure && left > 0;
  const many = g.options.length > 6;
  return (
    <>
      <div className="bf-ask" data-small>
        <Seconds g={g} />
        {g.question?.text}
      </div>
      <div className="bf-opts">
        {g.options.map((o, i) => {
          const mine = o.id === priv?.myOptionId;
          const picked = o.id === chosen;
          return (
            <div key={o.id} className="bf-opt" data-faded={mine || (!!chosen && !picked)} data-picked={picked} style={{ "--c": LURE_COLORS[i % LURE_COLORS.length], "--f": `${many ? (o.text.length > 30 ? 12.5 : o.text.length > 19 ? 14 : 16) : o.text.length > 24 ? 15 : 18}px` } as CSSProperties}>
              <button
                data-alb={`opt-${i}`}
                data-testid="bluff-choice"
                className="bf-btn"
                disabled={mine || !!chosen}
                onClick={() => {
                  buzz(35);
                  send({ type: "choose", optionId: o.id, sure: whole });
                }}
              >
                {o.text}
                {mine && " (твоя)"}
              </button>
              <button
                className="bf-ha"
                aria-label="Регочу!"
                aria-pressed={priv?.myLaugh === o.id}
                disabled={mine}
                onClick={() => {
                  buzz([10, 20, 10]);
                  send({ type: "laugh", optionId: o.id });
                }}
              >
                <LaughIcon />
              </button>
            </div>
          );
        })}
      </div>
      {!chosen && left > 0 && (
        <button
          type="button"
          role="switch"
          aria-checked={sure}
          data-testid="bluff-sure"
          onClick={() => {
            buzz(20);
            setSure((x) => !x);
          }}
          className="bf-btn bf-sure"
        >
          <span className="flex-1">
            {sure ? "Ковтаю цілком!" : "Заковтнути цілком?"}
            <small>
              Правда — бали ×2, брехня — −{BLUFF_SURE_FINE * g.multiplier}
            </small>
          </span>
          <b>×{left}</b>
        </button>
      )}
      <p className="bf-note">{chosen ? (priv?.myLaugh ? "Клюнуто й обсміяно. Чекаємо решту" : "Клюнуто! А котра найсмішніша? Тисни сміхун") : "Де правда? Сміхун — для найсмішнішої"}</p>
    </>
  );
}

// ---------- Підсумок ----------

function Result({ g, priv, players, me, room }: { g: BluffPublic; priv: BluffPrivate | null; players: PlayerView[]; me: PlayerView; room: Room }) {
  const r = priv?.result;
  const byId = new Map(players.map((p) => [p.id, p]));
  // Під час розкриття не випереджаємо ТВ: підсумок — лише коли там дійшло до правди
  const step = g.reveal?.steps[g.reveal.current];
  const [late, setLate] = useState(false);
  const truth = !!step?.isTruth;
  useEffect(() => {
    if (!truth) return setLate(false);
    const t = setTimeout(() => setLate(true), 1700);
    return () => clearTimeout(t);
  }, [truth]);
  const shown = g.phase === "scores" || late;

  useEffect(() => {
    if (!r || !shown) return;
    once(`bluff-res-${g.questionNumber}`, () => buzz(r.gained > 0 ? [40, 50, 40, 50, 120] : 120));
  }, [r, shown, g.questionNumber]);

  if (!r || !shown)
    return <Look room={room} title="Витягаємо вудки" text="Дивись на ТВ: там хтось зараз смикнеться" art={<Fish avatar={me.avatar} size={26} />} />;

  const notes: string[] = [];
  if (r.foundTruth) notes.push(r.sure ? "Правду заковтнуто цілком: бали ×2" : "Правду знайдено!");
  if (r.pickedAuthors.length) notes.push(`На гачку! Чия наживка: ${names(byId, r.pickedAuthors)}`);
  if (r.pickedHouse) notes.push("На гачку в самого Сома");
  if (r.sure && !r.foundTruth) notes.push("Ще й заковтнуто цілком. Боляче");
  if (r.fooledCount) notes.push(`На твою брехню клюнули: ${r.fooledCount}`);
  if (r.laughs) notes.push(`З твоєї брехні реготали: ${r.laughs}`);
  if (!notes.length) notes.push("Цього разу лише намочені штани");
  const hooked = !r.foundTruth && (r.pickedAuthors.length > 0 || r.pickedHouse);
  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div style={{ paddingTop: hooked ? 44 : 0 }}>
          <Fish avatar={me.avatar} size={24} state={hooked ? "hooked" : r.gained > 0 ? "happy" : "swim"} />
        </div>
        <div className="bf-pts" style={{ color: r.gained > 0 ? "var(--ok)" : r.gained < 0 ? "#ffab97" : "var(--paper)" }}>
          {r.gained > 0 ? `+${r.gained.toLocaleString("uk")}` : r.gained.toLocaleString("uk")}
        </div>
        {notes.map((n) => (
          <p key={n} className="text-lg leading-tight">
            {n}
          </p>
        ))}
        {g.phase === "scores" && <p className="text-[var(--hot)]">Місце {[...players].sort((a, b) => b.score - a.score).findIndex((p) => p.id === me.id) + 1}. Балів: {me.score.toLocaleString("uk")}</p>}
      </div>
      <ReactionBar room={room} />
    </>
  );
}
