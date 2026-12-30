import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  GameMsg,
  TALE_HERO_MAX,
  TALE_ITEM_MAX,
  TALE_LINE_MAX,
  TALE_POINTS,
  TALE_SECRET_MAX,
  type TaleAction,
  type TalePrivate,
  type TalePublic,
  type TaleTask,
  type TaleToss,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { TimerBar } from "../../components/Timer";
import { Avatar } from "../../components/Avatar";
import { CutSvg, DOLL, cutById, findCuts } from "../../components/cutouts";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import { TALE_KINDS } from "../narration";
import type { PlayerGameProps } from "../types";
import { Cat } from "./hut";
import "./tale.css";

interface Props {
  g: TalePublic;
  p: TalePrivate;
  me: string;
  players: PlayerView[];
  send: (a: TaleAction) => void;
}

const pts = (n: number) => `+${n.toLocaleString("uk")}`;

export function TalePlayer({ room, state, players, me, priv }: PlayerGameProps<TalePrivate>) {
  const g = useGamePublic<TalePublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "scores")
    return (
      <Watch room={room} emoji={<Pic cut="money" />} title="Рахунок">
        <MiniScores players={players} />
      </Watch>
    );
  if (!priv) return <Msg cut="cat" title="Сідай ближче" text="Казка вже почалась. Кіт не любить, коли запізнюються" />;
  const props: Props = { g, p: priv, me: me.id, players, send: (a) => room.send(GameMsg.Action, a) };
  switch (g.phase) {
    case "cast":
      return <Hero {...props} />;
    case "roundIntro":
      return (
        <Msg cut={g.kind === "open" ? "fish" : g.kind === "ending" ? "door" : "book"} title={TALE_KINDS[g.kind].title} text={g.kind === "open" ? undefined : TALE_KINDS[g.kind].rule}>
          {priv.goal && <Goal text={priv.goal} big />}
        </Msg>
      );
    case "write":
      if (priv.task) return <Write key={`${g.round}-${g.turn}`} {...props} task={priv.task} />;
      return priv.toss ? (
        <Column g={g} title="Цей хід пишуть інші">
          <Toss {...props} toss={priv.toss} />
        </Column>
      ) : (
        <Msg cut="tea" title="Цей хід пишуть інші" text="Відпочинь. Наступне речення може бути твоїм" />
      );
    case "read":
    case "show":
      return (
        <Msg cut="cat" title={g.phase === "show" ? "Кіт приміряє кінці" : "Кіт читає"} text={g.phase === "show" ? "Свій не видавай обличчям" : "Дивись на екран"}>
          {priv.goal && g.kind === "open" && <Goal text={priv.goal} />}
        </Msg>
      );
    case "vote":
      return <Vote {...props} />;
    case "result":
      return <Result {...props} />;
    case "judge":
      return <Judge {...props} />;
    case "verdict": {
      const t = g.goals.find((x) => x.playerId === me.id);
      return <Msg cut={t?.ok ? "fish" : "onion"} title={t?.ok ? `Справдилось! ${pts(TALE_POINTS.goal)}` : "Не справдилось"} text={t ? `За: ${t.yes.length}, проти: ${t.no.length}` : undefined} />;
    }
    default:
      return <Msg cut="cat" title="Влаштовуйся" text="Кіт зараз усе пояснить на екрані" />;
  }
}

const Pic = ({ cut, className = "h-24" }: { cut: string; className?: string }) => <CutSvg cut={cutById(cut) ?? DOLL} className={`${className} inline-block`} />;

function Msg({ cut, title, text, children }: { cut: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      {cut === "cat" ? (
        <div className="h-44">
          <Cat mood="talk" />
        </div>
      ) : (
        <Pic cut={cut} className="h-32" />
      )}
      <h2 className="font-display text-3xl leading-tight font-black text-balance">{title}</h2>
      {text && <p className="max-w-[28ch] text-lg leading-snug font-bold text-balance text-cream/80">{text}</p>}
      {children}
    </div>
  );
}

const Goal = ({ text, big }: { text: string; big?: boolean }) => (
  <div className="card flex w-full max-w-sm items-center gap-3 px-3 py-2 text-left" data-testid="tale-goal">
    <Pic cut="fish" className={big ? "h-14 shrink-0" : "h-10 shrink-0"} />
    <div className="min-w-0">
      <div className="text-xs font-bold text-cream/65">Твоє таємне бажання</div>
      <div className={`${big ? "text-xl" : "text-base"} leading-tight font-black`}>{text}</div>
    </div>
  </div>
);

function Column({ g, title, sub, children }: { g: TalePublic; title: ReactNode; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <div>
        <h2 className="font-display text-xl leading-tight font-black">{title}</h2>
        {sub && <p className="text-sm leading-snug font-bold text-cream/70">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

const Err = ({ p }: { p: TalePrivate }) => {
  useEffect(() => {
    if (p.error) buzz([60, 40, 60]);
  }, [p.error]);
  return p.error ? <p className="text-center font-bold text-buoy">{p.error}</p> : null;
};

function Hero({ g, p, send }: Props) {
  const [name, setName] = useState(p.hero?.name ?? "");
  const [secret, setSecret] = useState(p.hero?.secret ?? "");
  const [edit, setEdit] = useState(!p.hero);
  useEffect(() => {
    if (p.hero) setEdit(false);
  }, [p.hero?.name, p.hero?.secret]);
  if (!edit && p.hero)
    return (
      <Msg cut={findCuts(p.hero.name, 1)[0]?.id ?? "doll"} title={p.hero.name} text={`Таємниця: ${p.hero.secret}`}>
        <button className="btn-secondary px-5 py-2 font-black" onClick={() => setEdit(true)}>
          Змінити
        </button>
      </Msg>
    );
  const cut = findCuts(name, 1)[0] ?? DOLL;
  return (
    <Column g={g} title="Вигадай героя" sub="Він потрапить у казку. Може, навіть не в твою">
      <form
        className="flex flex-col gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          send({ type: "hero", name, secret });
          buzz(25);
          if (p.hero && name.trim() === p.hero.name && secret.trim() === p.hero.secret) setEdit(false);
        }}
      >
        <div className="flex items-end gap-3">
          <CutSvg cut={cut} className="h-24 shrink-0" />
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-bold">
            Хто це?
            <input className="input w-full text-lg font-bold" maxLength={TALE_HERO_MAX} placeholder="кінь у пальті" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" data-testid="tale-hero" />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm font-bold">
          Яка таємниця?
          <input className="input w-full text-lg font-bold" maxLength={TALE_SECRET_MAX} placeholder="боїться гусей" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" data-testid="tale-secret" />
        </label>
        <Err p={p} />
        <button className="btn-primary py-3 text-xl" disabled={!name.trim() || !secret.trim()} data-testid="tale-hero-ok">
          Відправити в казку
        </button>
      </form>
    </Column>
  );
}

/** Підкинь річ у наступне речення чужої казки */
function Toss({ p, toss, send }: Props & { toss: TaleToss }) {
  const [own, setOwn] = useState("");
  const give = (word: string) => {
    buzz(25);
    send({ type: "toss", word });
  };
  return (
    <section className="card flex flex-col gap-2 p-3" data-testid="tale-toss">
      <div>
        <div className="font-display text-lg leading-tight font-black">Підкинь річ у казку</div>
        <div className="text-sm leading-snug font-bold text-cream/70">
          «{toss.title}», наступне речення. Вплетуть — {pts(TALE_POINTS.item)} вам обом
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {toss.options.map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => give(w)}
            className={`sticker-sm flex min-h-12 flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 text-[13px] leading-tight font-black text-ink active:scale-95 ${toss.picked === w ? "bg-sun" : "bg-cream"} ${toss.picked && toss.picked !== w ? "opacity-45" : ""}`}
          >
            {findCuts(w, 1)[0] && <CutSvg cut={findCuts(w, 1)[0]} className="h-10" />}
            <span className="max-w-full" style={{ overflowWrap: "anywhere", fontSize: w.length > 13 ? 9.5 : w.length > 11 ? 11 : undefined }}>
              {w}
            </span>
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (own.trim()) give(own);
        }}
      >
        <input className="input min-w-0 flex-1 py-2" autoComplete="off" placeholder="…або своя річ" maxLength={TALE_ITEM_MAX} value={own} onChange={(e) => setOwn(e.target.value)} />
        <button className="btn-primary px-3 py-2 text-base" disabled={!own.trim()}>
          Кинути
        </button>
      </form>
      <Err p={p} />
      {toss.picked && <p className="text-center text-sm font-black">У казку летить: {toss.picked}</p>}
    </section>
  );
}

function Write({ task, ...props }: Props & { task: TaleTask }) {
  const { g, p, send } = props;
  const [editing, setEditing] = useState(!task.text);
  const [text, setText] = useState(task.text ?? "");
  const hint = task.prompt.replace(/…$/, "").trim();
  const starter = task.prompt.endsWith("…");
  const ending = task.kind === "ending";
  const cuts = findCuts(text, 5);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    send({ type: "line", text });
    setEditing(false);
    buzz([20, 40, 20]);
  }
  if (!editing)
    return (
      <Column g={g} title="Записано. Чекаємо інших">
        <button className="card px-3 py-2 text-left" onClick={() => setEditing(true)}>
          <div className="text-xs font-bold text-cream/65">{ending ? "Твій кінець" : "Твоє речення"}. Торкнись, щоб змінити</div>
          <div className="leading-snug font-bold">{task.text ?? text}</div>
        </button>
        {p.toss && <Toss {...props} toss={p.toss} />}
      </Column>
    );
  return (
    <Column g={g} title={task.title} sub={ending ? "Чим усе скінчилося?" : task.last ? "Останнє речення" : `Речення ${g.turn + 1} з ${g.totalTurns}`}>
      <div className="sticker-sm bg-cream px-3 py-2 text-ink" data-testid="tale-prev">
        <div className="text-xs font-bold opacity-70">{task.kind === "blind" ? (task.prevIsOpener ? "Зачин казки" : "Попереднє речення") : "Казка зупинилась тут"}</div>
        <div className="leading-snug font-bold">{task.prev}</div>
      </div>
      {task.item && (
        <div className="sticker-sm flex items-center justify-center gap-2 bg-mint px-3 py-1.5 leading-tight font-bold text-ink" data-testid="tale-item">
          {findCuts(task.item, 1)[0] && <CutSvg cut={findCuts(task.item, 1)[0]} className="h-9" />}
          <span>
            Тобі підкинули: <b className="font-black">{task.item}</b>. Вплети — {pts(TALE_POINTS.item)}
          </span>
        </div>
      )}
      {p.goal && <Goal text={p.goal} />}
      <form onSubmit={submit} className="flex flex-col gap-2">
        <textarea
          data-alb="text"
          className="input min-h-24 resize-none text-lg leading-snug font-bold"
          autoFocus
          maxLength={TALE_LINE_MAX}
          placeholder={ending || task.last ? "І жили вони довго, але…" : "Що було далі?"}
          value={text}
          onChange={(e) => setText(e.target.value)}
          data-testid="tale-input"
        />
        <div className="-mt-1 flex h-9 items-center justify-between gap-2 text-sm font-bold">
          {cuts.length ? (
            <span className="flex h-9 gap-1" aria-label="Що виросте на сторінці">
              {cuts.map((c) => (
                <CutSvg key={c.id} cut={c} className="h-9" />
              ))}
            </span>
          ) : starter && !text.trim() ? (
            <button type="button" className="sticker-sm bg-sun px-2 py-1 font-black text-ink" onClick={() => setText(`${hint} `)} data-testid="tale-hint">
              {task.prompt}
            </button>
          ) : (
            <span className="text-cream/70">{text.trim() ? "" : task.prompt}</span>
          )}
          <span className="text-cream/60">
            {text.length}/{TALE_LINE_MAX}
          </span>
        </div>
        <Err p={p} />
        <button className="btn-primary py-2.5 text-xl" disabled={!text.trim()} data-testid="tale-ok">
          {ending || task.last ? "Кінець!" : "Дописати"}
        </button>
      </form>
    </Column>
  );
}

const ASK = { blind: "Який рядок найкращий?", ending: "Який кінець беремо?", open: "Що йде в казку?" };

function Vote({ g, p, me, send }: Props) {
  if (!g.actors.includes(me)) return <Msg cut="chest" title="Голосують інші" text="Обирати з себе самого нечесно" />;
  const mine = new Set(p.mine);
  return (
    <Column g={g} title={ASK[g.kind]} sub={g.votesEach > 1 ? `Голосів: ${p.myVotes.length} з ${g.votesEach}` : undefined}>
      <div className={`flex flex-col ${g.cards.length > 5 ? "gap-1.5" : "gap-2"}`}>
        {g.cards.map((c, i) => {
          const own = mine.has(c.id);
          const on = p.myVotes.includes(c.id);
          return (
            <button
              key={c.id}
              disabled={own || c.auto}
              data-line={c.id}
              data-alb={`opt-${i}`}
              aria-pressed={on}
              onClick={() => {
                buzz(20);
                send({ type: "vote", id: c.id });
              }}
              className={`sticker-sm flex items-start gap-2 px-3 text-left text-ink ${g.cards.length > 5 ? "py-1 text-sm leading-[1.15]" : "py-1.5 leading-snug"} ${on ? "bg-sun" : "bg-cream"} ${own || c.auto ? "opacity-50" : ""}`}
            >
              <span className="font-black">{i + 1}.</span>
              <span className="min-w-0 flex-1 font-bold" style={{ overflowWrap: "anywhere" }}>
                {c.text}
              </span>
              {(own || c.auto || on) && <span className="text-sm font-black">{own ? "твоє" : c.auto ? "кіт" : "так!"}</span>}
            </button>
          );
        })}
      </div>
    </Column>
  );
}

function Result({ g, me }: Props) {
  const mine = g.cards.filter((c) => c.author === me);
  const given = g.cards.filter((c) => c.item?.giver === me && c.item.used);
  const sum = mine.reduce((s, c) => s + c.points, 0) + given.length * TALE_POINTS.item;
  const votes = mine.reduce((s, c) => s + c.voters.length, 0);
  const best = mine.some((c) => c.best);
  if (!mine.length && !given.length) return <Msg cut="tea" title="Цього разу без тебе" text="У наступній казці буде й твоє" />;
  return (
    <Msg
      cut={best ? "crown" : votes ? "heart" : "bucket"}
      title={sum ? pts(sum) : "Нуль"}
      text={best ? "Найкраще! Решті зараз трохи гірко" : votes ? `Голосів: ${votes}` : given.length ? `Твою річ вплели: ${given[0].item!.word}` : "Жодного голосу. Кіту сподобалось, але він не голосує"}
    />
  );
}

function Judge({ g, p, me, players, send }: Props) {
  const list = g.goals.filter((t) => t.playerId !== me);
  return (
    <Column g={g} title="Чи було це в казці?" sub={list.length > 5 ? undefined : "Суди чесно. Або як завжди"}>
      <div className={`flex flex-col ${list.length > 5 ? "gap-1" : "gap-2"}`}>
        {list.map((t) => {
          const who = players.find((x) => x.id === t.playerId);
          const v = p.judged[t.playerId];
          return (
            <div key={t.playerId} className="card flex items-center gap-2 px-2.5 py-1" data-testid="tale-judge-row">
              <Avatar avatar={who?.avatar ?? 0} size={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold text-cream/65">{who?.name}</div>
                <div className="text-[14px] leading-[1.1] font-black">{t.text}</div>
              </div>
              {[true, false].map((ok) => (
                <button
                  key={String(ok)}
                  aria-pressed={v === ok}
                  onClick={() => {
                    buzz(20);
                    send({ type: "judge", id: t.playerId, ok });
                  }}
                  className={`sticker-sm min-h-10 min-w-12 px-2 font-black text-ink ${v === ok ? (ok ? "bg-mint" : "bg-pink") : "bg-cream"} ${v !== undefined && v !== ok ? "opacity-50" : ""}`}
                >
                  {ok ? "Так" : "Ні"}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </Column>
  );
}
