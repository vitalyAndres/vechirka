import { useEffect, useRef, useState, type ReactNode } from "react";
import { GameMsg, SING, SING_GRADES, SING_POINTS, type SingAction, type SingPrivate, type SingPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { TimerBar } from "../../components/Timer";
import { FinalPlayer } from "../Final";
import { FitColumn, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { ACT, actHint, price } from "./SingHost";
import { Goat, Mic, Note, Sleeve } from "./hall";

type Send = (a: SingAction) => void;
interface Props {
  g: SingPublic;
  p: SingPrivate;
  me: string;
  send: Send;
}

export function SingPlayer({ room, state, players, me, priv }: PlayerGameProps<SingPrivate>) {
  const g = useGamePublic<SingPublic>(state);
  useWakeLock();
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!g.order.includes(me.id) || !priv) return <Watch room={room} emoji="🎤" title="Слухай і підспівуй" text="Концерт уже йде. До наступного встигнеш!" />;
  const props: Props = { g, p: priv, me: me.id, send: (a) => room.send(GameMsg.Action, a) };
  switch (g.phase) {
    case "song":
      return <Guess key={g.song} {...props} />;
    case "reveal":
      return <Reveal key={g.song} {...props} />;
    case "sing":
      return g.singer === me.id ? <Singer {...props} /> : <Judge name={players.find((x) => x.id === g.singer)?.name ?? "Хтось"} {...props} />;
    case "clap":
      return (
        <Center>
          <Note v={Math.min(3, Math.round(g.clap?.avg ?? 0))} size={130} />
          <h2 className="font-display text-3xl font-black">{SING_GRADES[Math.min(3, Math.round(g.clap?.avg ?? 0))].title}</h2>
          {g.singer === me.id && <p className="font-display text-5xl font-black" data-testid="sing-got">+{g.clap?.points}</p>}
        </Center>
      );
    default:
      return (
        <Center>
          <Goat className="h-72" />
          <h2 className="font-display text-3xl leading-tight font-black">{g.phase === "act" ? ACT[g.act].title : "Цап прокашлюється"}</h2>
          <p className="max-w-[28ch] text-lg leading-snug font-bold text-cream/80">{g.phase === "act" ? actHint(g) : "Зараз почує вся кімната. З тебе — назва пісні"}</p>
        </Center>
      );
  }
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

/** Чи минула пауза після хиби: рахуємо від годинника сервера */
function useCool(until: number, serverNow: number) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const left = Math.min(5000, until - serverNow);
    if (left <= 0) return setOn(false);
    setOn(true);
    const id = setTimeout(() => setOn(false), left);
    return () => clearTimeout(id);
  }, [until, serverNow]);
  return on;
}

const SAY = {
  miss: (t: string) => `«${t}» — ні, інша пісня`,
  near: () => "Дуже близько! Перевір літери",
  translated: () => "Це переклад, а треба назву в оригіналі",
  nobody: (t: string) => `«${t}» цього не співає`,
} as const;

function Guess({ g, p, me, send }: Props) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const cool = useCool(p.coolUntil, g.serverNow);
  const got = p.got !== null;
  const naming = got && g.hasBy && !p.by && !p.next;
  const n = p.note;
  useEffect(() => {
    if (!n) return;
    if (n.kind === "title") buzz([30, 40, 30, 40, 120]);
    else if (n.kind === "by") buzz([30, 40, 60]);
    else buzz(180);
    // «Дуже близько» лишаємо в полі: там виправити літеру
    if (n.kind !== "near") setText("");
  }, [n?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = () => {
    const v = text.trim();
    if (!v || cool) return;
    send({ t: "guess", n: g.song, v });
    input.current?.focus();
  };
  if (got && !naming)
    return (
      <Center>
        <Sleeve id={`${g.song}${me}`} className="w-64" />
        <h2 className="font-display text-3xl font-black">Впізнано!</h2>
        <p className="font-display text-5xl font-black" data-testid="sing-got">
          +{p.got! + (p.by ? SING_POINTS.by * g.mult : 0)}
        </p>
        <p className="text-lg font-bold text-cream/80">Чекаємо решту. Не підспівуй занадто голосно</p>
      </Center>
    );
  const msg = n && n.kind in SAY ? SAY[n.kind as keyof typeof SAY](n.text) : null;
  return (
    <FitColumn>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <div className="flex items-center justify-between gap-2 text-lg leading-tight font-black">
        <span>{naming ? "Є! А хто співає?" : g.bones ? "Остання підказка" : `Фраза ${g.step + 1} з ${SING.lines}`}</span>
        <span className="ka-chip shrink-0 px-3 py-0.5 tabular-nums">+{naming ? SING_POINTS.by * g.mult : price(g)}</span>
      </div>
      <div className="card flex min-h-0 flex-1 flex-col justify-center overflow-hidden px-4 py-3" style={{ maxHeight: 210 }}>
        {g.kind && !naming && <p className="text-base font-black text-cream/80">{g.kind}</p>}
        <p className={`leading-snug font-bold ${g.bones && !naming ? "font-mono text-xl tracking-wider" : "text-xl"}`} data-testid="sing-text">
          {naming ? `Назву вгадано, +${p.got}. Назвеш виконавця — буде ще` : (g.bones ?? g.lines[g.lines.length - 1])}
        </p>
      </div>
      <p key={n?.n ?? 0} className={`min-h-6 text-base leading-tight font-bold ${msg ? "ka-shake" : "text-cream/75"}`} data-testid="sing-note">
        {msg ?? (naming ? "Гурт або співак, можна кирилицею" : g.say === "en" ? "Назва пісні українською" : "Можна кирилицею, як чується")}
      </p>
      <input
        ref={input}
        data-alb="text"
        data-testid="sing-input"
        className="input w-full text-xl"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="send"
        maxLength={SING.guess}
        placeholder={naming ? "Виконавець" : "Назва пісні"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault(), go();
        }}
      />
      <button className="btn-primary py-3 text-xl disabled:opacity-60" disabled={!text.trim() || cool} onPointerDown={(e) => e.preventDefault()} onClick={go} data-testid="sing-send">
        {cool ? "Секунду, цап образився…" : "Це воно!"}
      </button>
      <button className="btn-sm bg-night-2 py-2.5 text-base disabled:opacity-60" disabled={p.next} onClick={() => send({ t: "next", n: g.song })} data-testid="sing-next">
        {naming ? "Не знаю, хто це" : p.next ? "Чекаємо, хто ще думає" : g.bones ? "Здаюсь" : "Не знаю, давай далі"}
      </button>
    </FitColumn>
  );
}

function Reveal({ g, p, me, send }: Props) {
  const a = g.answer!;
  return (
    <Center>
      <Sleeve id={a.id} className="w-60" />
      <h2 className="font-display text-2xl leading-tight font-black text-balance">{a.title}</h2>
      <p className="text-lg font-bold text-cream/80">{a.by || "народна"}</p>
      <p className="font-display text-4xl font-black" data-testid="sing-got">
        {p.got !== null ? `+${p.got + (p.by ? SING_POINTS.by * g.mult : 0)}` : "Не цього разу"}
      </p>
      {g.singer === me && <p className="text-xl font-black">Мікрофон твій! Набирай повітря</p>}
      {p.canSing && (
        <>
          <button className="btn-primary w-full py-3 text-xl" onClick={() => send({ t: "sing", n: g.song })} data-testid="sing-go">
            Наспіваю приспів!
          </button>
          <p className="text-base leading-snug font-bold text-cream/75">До {SING_POINTS.sing} балів від зали. Голос ніде не записується</p>
        </>
      )}
    </Center>
  );
}

/** Перші секунди слухаємо: сервер оцінок ще не бере */
function useEar() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setOpen(true), 3100);
    return () => clearTimeout(id);
  }, []);
  return open;
}

function Singer({ g, send }: Props) {
  const ready = useEar();
  return (
    <Center>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <Mic className="h-52" />
      <h2 className="font-display text-4xl font-black">Твій вихід!</h2>
      <p className="max-w-[26ch] text-xl leading-snug font-bold">{g.answer?.title}: приспів, голосно і без сорому</p>
      <button className="btn-secondary mt-2 w-full py-3 text-xl disabled:opacity-50" disabled={!ready} onClick={() => send({ t: "enough" })} data-testid="sing-enough">
        Дякую, досить
      </button>
    </Center>
  );
}

function Judge({ g, p, name, send }: Props & { name: string }) {
  const ready = useEar();
  return (
    <FitColumn>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <h2 className="font-display text-center text-2xl leading-tight font-black">Співає {name}</h2>
      <p className="text-center text-lg font-bold text-cream/80">{p.grade !== null ? "Можна передумати" : ready ? "Ну як воно?" : "Спершу послухай…"}</p>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-2.5" style={{ maxHeight: 420 }} data-testid="sing-grades">
        {SING_GRADES.map((x, v) => (
          <button
            key={x.title}
            aria-pressed={p.grade === v}
            disabled={!ready}
            onClick={() => (buzz(20), send({ t: "grade", v }))}
            data-testid={`sing-grade-${v}`}
            className={`btn-sm flex-col gap-1.5 px-2 text-center disabled:opacity-50 ${p.grade === v ? "bg-sun text-ink" : "bg-night-2"}`}
          >
            <Note v={v} size={62} />
            <span className="text-lg leading-tight font-black">{x.title}</span>
            <span className="text-sm leading-tight font-bold opacity-80">{x.text}</span>
          </button>
        ))}
      </div>
    </FitColumn>
  );
}
