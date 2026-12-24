import { useRef, useState } from "react";
import { GameMsg, REVIEW_GOODS, REVIEW_MAX, REVIEW_REPLY_MAX, reviewBanned, reviewLines, reviewProblem, type ReviewAction, type ReviewPrivate, type ReviewPublic } from "@vechirka/shared";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useGamePublic } from "../../lib/useGame";
import { Watch } from "../common";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { GoodsArt, Star } from "./Goods";
import "./review.css";

interface Part {
  g: ReviewPublic;
  priv: ReviewPrivate;
  send: (a: ReviewAction) => void;
}

export function ReviewPlayer({ room, state, players, me, priv }: PlayerGameProps<ReviewPrivate>) {
  const g = useGamePublic<ReviewPublic>(state);
  if (!g) return null;
  const send = (a: ReviewAction) => {
    buzz(20);
    room.send(GameMsg.Action, a);
  };
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const mine = g.card?.author === me.id;
  if (priv) {
    if (g.phase === "write" && priv.goods) return <Write key={g.round} g={g} priv={priv} send={send} />;
    if (g.phase === "reply" && priv.ticket) return <Reply key={g.round} g={g} priv={priv} send={send} players={players} />;
    if (g.phase === "guess" && g.actors.includes(me.id)) return <Guess g={g} priv={priv} send={send} />;
    if (g.phase === "reveal" && g.reveal) return <Reveal g={g} priv={priv} me={me} mine={mine} />;
  }
  if (g.phase === "read") return <Watch room={room} emoji="📦" title={mine ? "Читають твоє" : "Слухай відгук"} text={mine ? "Роби обличчя людини, яка справді купила цю річ" : "Ведучий читає вголос. Про що це насправді?"} />;
  if (g.phase === "guess") return <Watch room={room} emoji="🤐" title="Мовчи й не червоній" text="Зала вгадує твою ніч" />;
  return <Watch room={room} emoji="📦" title="Дивись на екран" text={g.phase === "roundIntro" ? "Замовлення вже їде. З нічною доплатою" : "Зараз пояснимо правила"} />;
}

function Head({ g, small, title, children }: { g: ReviewPublic; small: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      {children}
      <div className="min-w-0 flex-1">
        <div className="pvz-soft text-[13px]">{small}</div>
        <div className="pvz-title text-xl">{title}</div>
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={48} />
    </div>
  );
}

function Stars({ value, pick }: { value: number; pick: (n: number) => void }) {
  return (
    <div className="pvz-pick">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" data-testid="review-star" aria-label={`Зірок: ${n}`} onClick={() => pick(n)}>
          <Star on={n <= value} />
        </button>
      ))}
    </div>
  );
}

function Write({ g, priv, send }: Part) {
  const [plus, setPlus] = useState(priv.sent?.plus ?? "");
  const [minus, setMinus] = useState(priv.sent?.minus ?? "");
  const [stars, setStars] = useState(priv.sent?.stars ?? 0);
  // Куди дописувати готову фразу: в останнє поле, якого торкались
  const [at, setAt] = useState<"plus" | "minus">("plus");
  const bad = reviewBanned(`${plus} ${minus}`, priv.ban);
  const problem = reviewProblem(plus, minus, stars, priv.ban);
  const goods = REVIEW_GOODS[priv.goods!];
  const secret = (
    <div className="pvz-secret">
      <div className="text-[13px] font-bold">Твоя таємна ніч. Нікому не показуй</div>
      <div className="pvz-title text-lg" data-testid="review-night">
        {priv.night}
      </div>
    </div>
  );
  if (priv.sent)
    return (
      <div className="pvz pvz-ph" data-testid="review-ready">
        <Head g={g} small="Відгук надіслано" title="Запечатано скотчем" />
        {secret}
        <div className="pvz-review !shadow-none text-base">
          {reviewLines({ ...priv.sent, author: "", goods: priv.goods!, auto: false, reply: null }).map((l) => (
            <div key={l.label} className="mb-1.5">
              <span className="pvz-label" data-k={l.label}>
                {l.label}
              </span>
              <b>{l.text}</b>
            </div>
          ))}
          <span className="pvz-stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} on={n <= priv.sent!.stars} />
            ))}
          </span>
        </div>
        <button className="pvz-btn" onClick={() => send({ t: "edit" })}>
          Переписати
        </button>
      </div>
    );
  const field = (id: "plus" | "minus", label: string, value: string, set: (s: string) => void) => (
    <label className="pvz-field">
      <span>
        {label}
        <i className="pvz-soft not-italic">
          {value.length}/{REVIEW_MAX}
        </i>
      </span>
      <textarea
        data-alb="text"
        data-testid={`review-${id}`}
        className="pvz-area"
        data-bad={!!reviewBanned(value, priv.ban)}
        maxLength={REVIEW_MAX}
        value={value}
        placeholder={id === "plus" ? "Хоч щось хороше було?" : "Не стримуйся"}
        onFocus={() => setAt(id)}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
  const add = (phrase: string) => {
    const [value, set] = at === "plus" ? [plus, setPlus] : [minus, setMinus];
    const next = value.trim() ? `${value.trim().replace(/[.,!?…]*$/, (x) => x || ".")} ${phrase}` : phrase;
    if (next.length <= REVIEW_MAX) return set(next);
    buzz([40, 30, 40]);
  };
  return (
    <form
      className="pvz pvz-ph"
      data-testid="review-write"
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem) send({ t: "write", plus, minus, stars });
      }}
    >
      <Head g={g} small="Начебто відгук на" title={goods.on}>
        <span className="grid h-12 w-12 flex-none place-items-center rounded-lg border-[3px] border-[#22160f] bg-[#fffdf6] p-0.5">
          <GoodsArt id={priv.goods!} />
        </span>
      </Head>
      {secret}
      <div className="text-[13px] leading-tight font-bold">
        <span className="pvz-soft">Не кажи: </span>
        {priv.ban.map((b) => b.word).join(", ")}
      </div>
      {field("plus", "Сподобалось", plus, setPlus)}
      {field("minus", "Не сподобалось", minus, setMinus)}
      <div className="pvz-phrases" data-testid="review-phrases">
        {priv.phrases.map((p) => (
          <button key={p} type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => add(p)}>
            {p}
          </button>
        ))}
      </div>
      <Stars value={stars} pick={setStars} />
      <button className="pvz-btn text-lg" data-on={!problem} disabled={!!problem} data-testid="review-send">
        {bad || (plus + minus).trim() ? (problem ?? "Надіслати відгук") : "Напиши відгук про ніч"}
      </button>
    </form>
  );
}

function Reply({ g, priv, send, players }: Part & { players: PlayerView[] }) {
  const t = priv.ticket!;
  const [text, setText] = useState(priv.reply ?? "");
  const [edit, setEdit] = useState(!priv.reply);
  const area = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="pvz pvz-ph" data-testid="review-reply">
      <Head g={g} small="Тепер ти служба підтримки" title="Відповідай клієнтові" />
      <div className="pvz-review !shadow-none text-base">
        <b className="pvz-title block text-lg">{players.find((p) => p.id === t.author)?.name ?? "Покупець"}</b>
        <div className="mb-1.5 text-sm font-bold">Відгук на {REVIEW_GOODS[t.goods].on}</div>
        {reviewLines({ ...t, auto: false, reply: null }).map((l) => (
          <div key={l.label} className="mb-1.5">
            <span className="pvz-label" data-k={l.label}>
              {l.label}
            </span>
            <b>{l.text}</b>
          </div>
        ))}
      </div>
      {edit ? (
        <form
          className="flex flex-col gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim().length < 2) return;
            send({ t: "reply", text });
            setEdit(false);
          }}
        >
          <textarea ref={area} data-testid="review-answer" className="pvz-area !h-[92px]" maxLength={REVIEW_REPLY_MAX} placeholder="Шановний клієнте…" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="pvz-btn text-lg" data-on={text.trim().length > 1} disabled={text.trim().length < 2} data-testid="review-reply-send">
            Відповісти від магазину
          </button>
        </form>
      ) : (
        <button className="pvz-btn text-left" onClick={() => setEdit(true)}>
          <small className="block">Твоя відповідь, натисни, щоб змінити</small>
          {text}
        </button>
      )}
    </div>
  );
}

function Guess({ g, priv, send }: Part) {
  const a = priv.answer;
  return (
    <div className="pvz pvz-ph" data-testid="review-guess">
      <Head g={g} small={a ? "Ніч обрано" : `Швидше значить більше: ${g.worth * g.multiplier}`} title={a ? (a.stars === null ? "А скільки зірок?" : "Чекаємо решту") : "Що то була за ніч?"} />
      {a && (
        <div className="py-2">
          <Stars value={a.stars ?? 0} pick={(n) => a.stars === null && send({ t: "stars", n })} />
        </div>
      )}
      {g.options.map(
        (o, i) =>
          (!a || a.i === i) && (
            <button key={o} className="pvz-btn text-left text-base" data-alb={`opt-${i}`} data-testid="review-pick" data-on={a?.i === i} onClick={() => !a && send({ t: "answer", i })}>
              {o}
            </button>
          ),
      )}
    </div>
  );
}

function Reveal({ g, priv, me, mine }: { g: ReviewPublic; priv: ReviewPrivate; me: PlayerView; mine: boolean }) {
  const r = g.reveal!;
  const got = r.gained[me.id] ?? 0;
  const hits = Object.values(r.guesses).filter((x) => x.i === r.right).length;
  const note = mine
    ? g.card!.auto
      ? "Відгук дописала гра, тож без балів"
      : r.subtle
        ? "Зрозуміли не всі. Саме так і треба"
        : hits
          ? "Упізнали всі. Можна було тонше"
          : "Ніхто не впізнав. Забагато таємниць"
    : !priv.answer
      ? "Цього разу без відповіді"
      : priv.answer.i === r.right
        ? "Ніч упізнано!"
        : "Ні, то була інша ніч";
  return (
    <div className="pvz pvz-ph justify-center text-center" data-testid="review-result">
      <div className="pvz-title text-5xl">{got ? `+${got.toLocaleString("uk")}` : "Без балів"}</div>
      <div className="text-lg font-bold">{note}</div>
      <div className="pvz-secret">
        <div className="text-sm font-bold">Насправді це було</div>
        <div className="pvz-title text-2xl">{g.options[r.right]}</div>
      </div>
      <div className="mx-auto">
        <span className="pvz-stars text-2xl">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} on={n <= r.stars} />
          ))}
        </span>
      </div>
    </div>
  );
}
