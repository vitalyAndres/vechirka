import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  GameMsg,
  MANUAL_FAULT_MAX,
  MANUAL_GIFT_MAX,
  MANUAL_GUESS_MAX,
  MANUAL_POINTS,
  MANUAL_SECRET_MAX,
  MANUAL_STEP_MAX,
  type ManualAction,
  type ManualPrivate,
  type ManualPublic,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { TimerBar } from "../../components/Timer";
import { CutSvg, findCuts } from "../../components/cutouts";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import { MANUAL_KINDS } from "../narration";
import type { PlayerGameProps } from "../types";
import { StepArt } from "./Tolik";
import "./manual.css";

interface Props {
  g: ManualPublic;
  p: ManualPrivate;
  me: string;
  players: PlayerView[];
  send: (a: ManualAction) => void;
}

const pts = (n: number) => `+${n.toLocaleString("uk")}`;

export function ManualPlayer({ room, state, players, me, priv }: PlayerGameProps<ManualPrivate>) {
  const g = useGamePublic<ManualPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "scores")
    return (
      <Watch room={room} emoji={<Card art="Візьміть гроші" className="h-24 w-36" />} title="Рахунок">
        <MiniScores players={players} />
      </Watch>
    );
  if (!priv) return <Msg art="Сядьте й зачекайте" title="Зміна вже почалась" text="Толік помахав би тобі, але зайнятий" />;
  const props: Props = { g, p: priv, me: me.id, players, send: (a) => room.send(GameMsg.Action, a) };
  switch (g.phase) {
    case "roundIntro":
      return <Msg art={{ steps: "Візьміть бегемота", faults: "Тікайте від вогню", secret: "Дивіться на парасолю" }[g.kind]} title={g.topic?.title ?? MANUAL_KINDS[g.kind].title} text={g.topic ? `Далі: ${MANUAL_KINDS[g.kind].title.toLocaleLowerCase("uk")}` : MANUAL_KINDS[g.kind].rule} />;
    case "gift":
      return priv.gift ? <Gift key={g.round} {...props} /> : <Msg art="Чекайте" title="Підкидають слова" />;
    case "write":
      return <Write {...props} />;
    case "problem":
    case "solution":
      return <Fault key={g.phase} {...props} />;
    case "describe":
      return priv.secret ? <Describe {...props} /> : <Msg art="Чекайте" title="Інші описують" />;
    case "guess":
    case "reveal":
      return <Guess key={g.secret?.index} {...props} />;
    case "read":
      return <Msg art="Слухайте і кричіть" title="Толік виконує" text="Дивись на екран і не признавайся" />;
    case "vote":
      return <Vote {...props} />;
    case "result":
      return <Result {...props} />;
    default:
      return <Msg art="Скажіть привіт" title="Добрий день, це Толік" text="Правила на екрані. Він їх уже підписав" />;
  }
}

/** Картинка з Толіком на білому папірці: чорний контур має бути видно в будь-якій темі */
const Card = ({ art, className = "h-36 w-52" }: { art: string; className?: string }) => (
  <span className={`inline-block rounded-sm border-3 border-[#1b1b1f] bg-[#fdfbf3] p-1.5 ${className}`}>
    <StepArt text={art} className="h-full w-full" />
  </span>
);

function Msg({ art, title, text, children }: { art: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <Card art={art} />
      <h2 className="font-display text-3xl leading-tight font-black text-balance">{title}</h2>
      {text && <p className="max-w-[28ch] text-lg leading-snug font-bold text-balance text-cream/80">{text}</p>}
      {children}
    </div>
  );
}

function Column({ g, title, sub, children }: { g: ManualPublic; title: ReactNode; sub?: ReactNode; children: ReactNode }) {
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

const Err = ({ p }: { p: ManualPrivate }) => {
  useEffect(() => {
    if (p.error) buzz([60, 40, 60]);
  }, [p.error]);
  return p.error ? <p className="text-center font-bold text-buoy">{p.error}</p> : null;
};

/** Обери слово сусідові — готове або своє */
function Gift({ g, p, players, send }: Props) {
  const [own, setOwn] = useState("");
  const gift = p.gift!;
  const to = players.find((x) => x.id === gift.to);
  const give = (word: string) => {
    buzz(25);
    send({ type: "gift", word });
  };
  return (
    <Column g={g} title="Підкинь слово" sub={`Не вплете — ${pts(MANUAL_POINTS.gift)} тобі. Вплете — авторові кроку`}>
      <div className="card flex items-center gap-3 px-3 py-2">
        <Avatar avatar={to?.avatar ?? 0} size={44} />
        <div className="min-w-0">
          <div className="text-xs font-bold text-cream/65">Мучитиметься</div>
          <div className="font-display truncate text-xl font-black">{to?.name}</div>
        </div>
      </div>
      {gift.options.map((w) => {
        const cut = findCuts(w, 1)[0];
        return (
          <button
            key={w}
            data-testid="gift-word"
            onClick={() => give(w)}
            className={`sticker-sm flex min-h-14 items-center justify-center gap-3 px-3 py-1.5 text-xl font-black text-ink active:scale-95 ${gift.picked === w ? "bg-sun" : "bg-cream"} ${gift.picked && gift.picked !== w ? "opacity-45" : ""}`}
          >
            {cut && <CutSvg cut={cut} className="h-11" />}
            {w}
          </button>
        );
      })}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (own.trim()) give(own);
        }}
      >
        <input className="input min-w-0 flex-1" autoComplete="off" placeholder="…або своє слово" maxLength={MANUAL_GIFT_MAX} value={own} onChange={(e) => setOwn(e.target.value)} data-testid="gift-own" />
        <button className="btn-primary px-3 text-base" disabled={!own.trim()}>
          Підкинути
        </button>
      </form>
      <Err p={p} />
      {gift.picked && !gift.options.includes(gift.picked) && <p className="text-center font-black">Підкинуто: {gift.picked}</p>}
    </Column>
  );
}

/** Поле, де рядок заповнюється по одному; уже здані можна змінити */
function Filler({ items, max, placeholder, head, button, p, onSend }: { items: { index: number; text: string | null }[]; max: number; placeholder: string; head: (index: number) => ReactNode; button: string; p: ManualPrivate; onSend: (index: number, text: string) => void }) {
  const [edit, setEdit] = useState<number | null>(null);
  const [text, setText] = useState("");
  const open = items.find((s) => s.index === edit) ?? items.find((s) => !s.text) ?? null;
  useEffect(() => {
    setText(open?.index === edit ? (open?.text ?? "") : "");
  }, [open?.index]); // eslint-disable-line react-hooks/exhaustive-deps

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!open || !text.trim()) return;
    onSend(open.index, text);
    setEdit(null);
    buzz([20, 40, 20]);
  }
  if (!open)
    return (
      <div className="flex flex-col gap-2">
        <p className="text-lg font-black">Здано. Чекаємо інших</p>
        {items.map((s) => (
          <button key={s.index} className="card px-3 py-2 text-left" onClick={() => setEdit(s.index)}>
            <div className="text-xs font-bold text-cream/65">Торкнись, щоб змінити</div>
            <div className="leading-snug font-bold">{s.text}</div>
          </button>
        ))}
      </div>
    );
  return (
    <form onSubmit={submit} className="flex flex-col gap-2.5" key={open.index}>
      {head(open.index)}
      {/* Що намалює Толік: видно ще до відправки */}
      <Card art={text.trim() || "Сядьте і думайте"} className="h-28 w-40 self-center" />
      <textarea data-alb="text" className="input min-h-20 resize-none text-lg leading-snug font-bold" autoFocus maxLength={max} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} data-testid="step-input" />
      <Err p={p} />
      <button className="btn-primary py-2.5 text-xl" disabled={!text.trim()} data-testid="step-ok">
        {button}
      </button>
    </form>
  );
}

function Write({ g, p, send }: Props) {
  if (!p.slots.length) return <Msg art="Чекайте" title="Зачекай" text="Інші пишуть кроки" />;
  return (
    <Column g={g} title={g.topic?.title}>
      <Filler
        items={p.slots}
        max={MANUAL_STEP_MAX}
        p={p}
        placeholder="Обережно покладіть кота на верхню полицю"
        button="Записати крок"
        onSend={(index, text) => send({ type: "step", index, text })}
        head={(i) => {
          const s = p.slots.find((x) => x.index === i)!;
          return (
            <div className="card px-3 py-2">
              <div className="text-xs font-bold text-cream/65">
                Крок {s.index + 1} з {s.total}
              </div>
              <div className="font-display text-lg leading-tight font-black">{s.label}</div>
              <div className="mt-0.5 leading-snug font-bold" data-testid="step-word">
                {s.gifted ? "Тобі підкинули: " : "Вплети слово: "}
                <span className="ab-word text-[#1b1b1f]">{s.word}</span> {pts(s.gifted ? MANUAL_POINTS.gift : MANUAL_POINTS.word)}
              </div>
            </div>
          );
        }}
      />
    </Column>
  );
}

function Fault({ g, p, send }: Props) {
  const problem = g.phase === "problem";
  if (!p.faults.length) return <Msg art="Чекайте" title="Зачекай" text="Інші розбираються з бідою" />;
  return (
    <Column g={g} title={problem ? "Що зламалося?" : "Як це полагодити?"} sub={problem ? `${g.topic?.title}. Ремонтуватиме хтось інший` : "Біда чужа, а порада твоя"}>
      <Filler
        items={p.faults}
        max={MANUAL_FAULT_MAX}
        p={p}
        placeholder={problem ? "Димить і просить їсти" : "Погодуйте й накрийте рушником"}
        button={problem ? "Повідомити про біду" : "Полагодити"}
        onSend={(index, text) => send({ type: "fault", index, text })}
        head={(i) => {
          const f = p.faults.find((x) => x.index === i)!;
          return f.problem ? (
            <div className="sticker-sm bg-cream px-3 py-2 text-ink" data-testid="fault-problem">
              <div className="text-xs font-bold opacity-70">Несправність</div>
              <div className="text-lg leading-snug font-black">{f.problem}</div>
            </div>
          ) : null;
        }}
      />
    </Column>
  );
}

const HINTS = ["Туманно: щоб засумнівались", "Трохи ясніше", "Майже підказка"];

function Describe({ g, p, send }: Props) {
  const s = p.secret!;
  const [steps, setSteps] = useState<string[]>(s.steps ?? ["", "", ""]);
  const [edit, setEdit] = useState(!s.steps);
  const sent = s.steps?.join("|");
  useEffect(() => {
    if (sent) setEdit(false);
  }, [sent]);
  const cut = findCuts(s.title, 1)[0];
  return (
    <Column g={g} title={edit ? "Опиши це, не називаючи" : "Здано. Чекаємо інших"}>
      <div className="sticker-sm flex items-center gap-3 bg-cream px-3 py-1.5 text-ink" data-testid="secret-title">
        {cut && <CutSvg cut={cut} className="h-12 shrink-0" />}
        <div className="min-w-0">
          <div className="text-xl leading-tight font-black">{s.title}</div>
          <div className="text-xs leading-tight font-bold">Не можна: {s.banned.map((b) => `${b}…`).join(", ")}</div>
        </div>
      </div>
      {edit ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send({ type: "describe", steps });
            buzz([20, 40, 20]);
            if (sent === steps.join("|")) setEdit(false);
          }}
        >
          {steps.map((t, i) => (
            <label key={i} className="flex flex-col gap-0.5 text-xs font-bold">
              Крок {i + 1}. {HINTS[i]}
              <textarea
                data-alb={i === 0 ? "text" : undefined}
                rows={2}
                className="input min-h-0 w-full resize-none py-1.5 text-base leading-snug font-bold"
                maxLength={MANUAL_SECRET_MAX}
                value={t}
                onChange={(e) => setSteps(steps.map((x, k) => (k === i ? e.target.value : x)))}
                data-testid="secret-step"
              />
            </label>
          ))}
          <Err p={p} />
          <button className="btn-primary py-2.5 text-xl" disabled={steps.some((t) => t.trim().length < 2)} data-testid="secret-ok">
            Здати опис
          </button>
        </form>
      ) : (
        <button className="card flex flex-col gap-1 px-3 py-2 text-left" onClick={() => setEdit(true)}>
          <span className="text-xs font-bold text-cream/65">Торкнись, щоб змінити</span>
          {s.steps?.map((t, i) => (
            <span key={i} className="leading-snug font-bold">
              {i + 1}. {t}
            </span>
          ))}
        </button>
      )}
    </Column>
  );
}

function Guess({ g, p, me, players, send }: Props) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const s = g.secret;
  if (!s) return <Msg art="Чекайте" title="Зачекай" />;
  const author = players.find((x) => x.id === s.author);
  const mine = s.author === me;
  const got = s.guessed.find((x) => x.playerId === me);
  if (s.answer !== null)
    return (
      <Msg art={s.answer} title={s.answer} text={mine ? (s.authorPoints ? `Відгадали: ${s.guessed.length}` : "Не відгадав ніхто. Зате загадково") : got ? undefined : "Не твій прилад"}>
        {(mine ? s.authorPoints : got?.points) ? <p className="font-display text-4xl font-black">{pts(mine ? s.authorPoints : got!.points)}</p> : null}
      </Msg>
    );
  if (mine) return <Msg art="Сядьте й мовчіть" title="Це твій прилад" text={`Мовчи й не показуй пальцем. Відгадали: ${s.guessed.length}`} />;
  if (got) return <Msg art="Стрибайте від радості" title={pts(got.points)} text="Відгадано! Тепер мовчи, хай мучаться" />;
  const last = s.misses.filter((m) => m.playerId === me).at(-1);
  return (
    <Column g={g} title="Що це за прилад?" sub={`Опис склали: ${author?.name ?? ""}. Зараз дають ${pts(s.worth)}`}>
      <ol className="flex flex-col gap-1.5">
        {s.steps.map((t, i) => (
          <li key={i} className="sticker-sm bg-cream px-3 py-1.5 leading-snug font-bold text-ink">
            {i + 1}. {t}
          </li>
        ))}
      </ol>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          send({ type: "guess", text });
          buzz(20);
          setText("");
          input.current?.focus();
        }}
      >
        <input ref={input} className="input w-full text-xl font-bold" autoFocus autoComplete="off" maxLength={MANUAL_GUESS_MAX} placeholder="Твоя відгадка" value={text} onChange={(e) => setText(e.target.value)} data-testid="guess-input" />
        <button className="btn-primary py-2.5 text-xl" disabled={!text.trim()} data-testid="guess-ok">
          Відгадати
        </button>
      </form>
      <p className="h-6 truncate text-center font-bold text-cream/70">{last ? `Не ${last.text}. Думай далі` : ""}</p>
      <Err p={p} />
    </Column>
  );
}

function Vote({ g, p, me, send }: Props) {
  if (!g.actors.includes(me)) return <Msg art="Чекайте" title="Голосують інші" />;
  const faults = g.kind === "faults";
  const rows = faults ? g.faults.map((f) => ({ index: f.index, text: f.problem, more: f.solution, auto: f.auto })) : g.steps.map((s) => ({ index: s.index, text: s.text, more: "", auto: s.auto }));
  const mine = new Set(p.mine);
  return (
    <Column g={g} title={faults ? "Найкраща аварія?" : "Найабсурдніший крок?"} sub={g.votesEach > 1 ? `Голосів: ${p.myVotes.length} з ${g.votesEach}` : undefined}>
      <div className={`flex flex-col ${rows.length > 5 ? "gap-1.5" : "gap-2"}`}>
        {rows.map((r, i) => {
          const own = mine.has(r.index);
          const on = p.myVotes.includes(r.index);
          return (
            <button
              key={r.index}
              disabled={own || r.auto}
              data-step={r.index}
              data-alb={`opt-${i}`}
              aria-pressed={on}
              onClick={() => {
                buzz(20);
                send({ type: "vote", index: r.index });
              }}
              className={`sticker-sm flex items-start gap-2 px-3 text-left text-ink ${rows.length > 5 ? "py-1 text-sm leading-[1.15]" : "py-1.5 leading-snug"} ${on ? "bg-sun" : "bg-cream"} ${own || r.auto ? "opacity-50" : ""}`}
            >
              <span className="font-black">{r.index + 1}.</span>
              <span className="min-w-0 flex-1 font-bold" style={{ overflowWrap: "anywhere" }}>
                {r.text}
                {r.more && <span className={`block text-[#a8281c] ${rows.length > 5 ? "" : "text-sm"}`}>{r.more}</span>}
              </span>
              {(own || r.auto || on) && <span className="text-sm font-black">{own ? "твоє" : r.auto ? "Толік" : "так!"}</span>}
            </button>
          );
        })}
      </div>
    </Column>
  );
}

function Result({ g, me }: Props) {
  const faults = g.kind === "faults";
  const mine = faults ? g.faults.filter((f) => f.problemBy === me || f.solutionBy === me) : g.steps.filter((s) => s.author === me);
  const trap = faults ? 0 : g.steps.filter((s) => s.giver === me && !s.used).length;
  const sum = mine.reduce((n, r) => n + r.points, 0) + trap * MANUAL_POINTS.gift;
  const best = mine.some((r) => r.best);
  return (
    <Msg
      art={best ? "Стрибайте з короною" : sum ? "Візьміть гроші" : "Сядьте і плачте"}
      title={sum ? pts(sum) : "Нуль"}
      text={best ? "Найкраще! Комісія в захваті, Толік у гіпсі" : trap ? "Твоє слово так і не вплели" : sum ? "Щось таки сподобалось" : "Комісія не оцінила. Толік теж"}
    />
  );
}
