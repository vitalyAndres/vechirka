import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  AD_ACTORS,
  AD_BILL,
  AD_CASHBACK,
  AD_FINE_MAX,
  AD_MUSIC,
  AD_PER_AD,
  AD_PROBLEM_MAX,
  AD_PRODUCT_MAX,
  AD_RATE,
  AD_SLOGAN_MAX,
  AD_VOICES,
  AD_WORD_MAX,
  GameMsg,
  adSyllables,
  getAdGenre,
  type AdBrief,
  type AdCast,
  type AdMusicId,
  type AdPrivate,
  type AdPublic,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { playJingle } from "../../lib/jingle";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import type { PlayerView } from "../../lib/types";
import { ActorFace } from "./actors";
import { PackIcon } from "./Pack";

type Send = (action: object) => void;
const money = (bills: number) => `${(bills * AD_BILL).toLocaleString("uk")} ₴`;
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

export function AdPlayer({ room, state, players, me, priv }: PlayerGameProps<AdPrivate>) {
  const g = useGamePublic<AdPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);

  switch (g.phase) {
    case "roundIntro":
      return <Watch room={room} emoji="🎬" title={["Ролик на трьох", "Замовник завжди правий", "Битва жанрів"][g.round - 1] ?? "Новий раунд"} text="Дивись на екран: зараз пояснимо" />;
    case "invent":
      if (!priv?.invention) return <Watch room={room} emoji="🧪" title="Вигадують товари" />;
      return <Invent g={g} priv={priv} send={send} />;
    case "relay":
    case "write":
      if (!priv?.brief) return <Watch room={room} emoji="⏳" title="Зачекай" text="Інші знімають ролики" />;
      return <Write key={`${g.round}-${g.phase}-${g.step}`} g={g} brief={priv.brief} priv={priv} players={players} send={send} />;
    case "edit":
      if (!priv?.edit) return <Watch room={room} emoji="🖍️" title="Замовники правлять" />;
      return <Edit key={g.round} g={g} edit={priv.edit} error={priv.error} send={send} />;
    case "show":
      if (!priv) return <Watch room={room} emoji="📺" title="Рекламна пауза" />;
      return <Pay g={g} priv={priv} send={send} />;
    case "sale":
      if (!priv) return <Watch room={room} emoji="🛒" title="Розпродаж" />;
      return <Sale g={g} priv={priv} me={me} send={send} />;
    case "result":
      return <MyMoney g={g} me={me} room={room} />;
    case "scores":
      return (
        <Watch room={room} emoji="📊" title="Рахунок">
          <MiniScores players={players} />
        </Watch>
      );
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    default:
      return <Watch room={room} emoji="📺" title="Дивись на екран" text="Зараз пояснимо правила — і почнемо!" />;
  }
}

function Head({ g, title }: { g: AdPublic; title: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="font-display text-2xl leading-tight font-black">{title}</div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={52} />
    </div>
  );
}

function Err({ text }: { text: string | null }) {
  useEffect(() => {
    if (text) buzz([60, 40, 60]);
  }, [text]);
  return text ? <p className="text-center font-bold text-buoy">{text}</p> : null;
}

/** Готові ідеї: торкнись — і текст уже в полі */
function Ideas({ list, onPick, label = "Немає ідей?" }: { list: string[]; onPick: (t: string) => void; label?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-bold text-cream/70">{label}</span>
      {list.map((x) => (
        <button
          key={x}
          type="button"
          data-idea
          className="sticker-sm bg-night-2 px-3 py-2 text-left text-sm leading-tight font-bold"
          onClick={() => {
            buzz(10);
            onPick(x);
          }}
        >
          {x}
        </button>
      ))}
    </div>
  );
}

/** Раунд замовників: вигадай товар, який рекламуватиме хтось інший */
function Invent({ g, priv, send }: { g: AdPublic; priv: AdPrivate; send: Send }) {
  const inv = priv.invention!;
  const [text, setText] = useState(inv.product ?? "");
  const sent = !!inv.product && text.trim().toLocaleLowerCase("uk") === inv.product.toLocaleLowerCase("uk");
  return (
    <form
      className="flex flex-1 flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim() || sent) return;
        buzz([20, 40, 20]);
        send({ type: "invent", product: text });
      }}
    >
      <Head g={g} title="Вигадай товар" />
      <p className="leading-snug font-bold text-cream/80">Рекламуватиме його хтось інший. Кожна купюра в касу того ролика — ще й +{AD_RATE.client * g.multiplier} тобі.</p>
      <input className="input text-xl font-black" autoComplete="off" maxLength={AD_PRODUCT_MAX} placeholder="Парасолька для риб" value={text} onChange={(e) => setText(e.target.value)} data-testid="ad-invent" />
      {text.trim() && (
        <div className="flex justify-center">
          <PackIcon name={text.trim()} size={150} />
        </div>
      )}
      {!text.trim() && <Ideas list={inv.ideas} onPick={setText} />}
      <Err text={priv.error} />
      <button className="btn-primary mt-auto py-3 text-2xl" disabled={!text.trim() || sent} data-testid="ad-invent-ok">
        {sent ? "✓ Замовлення прийнято" : "Замовити рекламу"}
      </button>
    </form>
  );
}

/** Що про ролик уже відомо */
function Story({ brief, priv, players, children }: { brief: AdBrief; priv: AdPrivate; players: PlayerView[]; children?: ReactNode }) {
  const client = players.find((p) => p.id === brief.client)?.name;
  return (
    <div className="card relative flex gap-3 bg-night-2 p-3" data-testid="ad-brief">
      <PackIcon name={brief.product} size={96} />
      <div className="min-w-0 flex-1">
        <div className="font-display text-xl leading-tight font-black text-sun">{brief.product}</div>
        {brief.audience && <div className="leading-tight font-bold">{brief.audience}</div>}
        {client && <div className="text-sm font-bold text-cream/70">Замовник: {client}</div>}
        {priv.before.problem && (
          <p className="mt-1.5 text-sm leading-snug font-bold">
            <span className="text-cream/60">Біда:</span> {priv.before.problem}
          </p>
        )}
        {priv.before.slogan && (
          <p className="mt-1 text-sm leading-snug font-bold">
            <span className="text-cream/60">Порятунок:</span> {priv.before.slogan}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}

const TASK = [
  { title: "Кадр 1. Біда", hint: "Що не так у житті покупця? Товар усе це потім виправить", place: "Сусід знову сушить рибу на вашому балконі?", max: AD_PROBLEM_MAX, field: "problem" },
  { title: "Кадр 2. Порятунок", hint: "Як товар рятує від цієї біди? Або робить ще гірше", place: "Тепер сусід сушить вас!", max: AD_SLOGAN_MAX, field: "slogan" },
  { title: "Кадр 3. Дрібний шрифт", hint: "Про що реклама мовчить? Диктор прочитає це скоромовкою", place: "Може містити сліди сусіда", max: AD_FINE_MAX, field: "fine" },
] as const;

function Write({ g, brief, priv, players, send }: { g: AdPublic; brief: AdBrief; priv: AdPrivate; players: PlayerView[]; send: Send }) {
  const d = priv.draft;
  const relay = g.phase === "relay";
  const finale = !relay && g.format === "finale";
  const task = relay ? TASK[g.step] : null;
  const [editing, setEditing] = useState(!d);
  const [problem, setProblem] = useState(d?.problem ?? "");
  const [slogan, setSlogan] = useState(d?.slogan ?? "");
  const [fine, setFine] = useState(d?.fine ?? "");
  const [genre, setGenre] = useState<string | null>(d?.genre ?? priv.genres[0] ?? null);
  const [cast, setCast] = useState<AdCast>(() => (d ? { voice: d.voice, music: d.music, actor: d.actor } : { voice: pick(AD_VOICES).id, music: pick(AD_MUSIC).id, actor: pick(AD_ACTORS).id }));
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  const values = { problem, slogan, fine };
  const setters = { problem: setProblem, slogan: setSlogan, fine: setFine };
  const main = task ? values[task.field] : slogan;
  const shoots = !relay || g.step === 2;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!main.trim()) return;
    stop.current();
    send({ type: "submit", ...values, ...cast, genre });
    setEditing(false);
    buzz([20, 40, 20]);
  }

  if (!editing && d) {
    const text = task ? d[task.field] : d.slogan;
    return (
      <div className="flex flex-1 flex-col gap-4">
        <Head g={g} title={relay && g.step < 2 ? "Передано далі" : "Ролик знято!"} />
        <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="card flex flex-col items-center gap-3 bg-night-2 p-4 text-center">
          {shoots ? <ActorFace id={d.actor} size={150} /> : <PackIcon name={brief.product} size={140} />}
          <p className="text-xl leading-snug font-bold">«{text}»</p>
          <button className="btn-secondary px-4 py-2 text-base" onClick={() => setEditing(true)}>
            Змінити
          </button>
        </motion.div>
        <p className="text-center font-bold text-cream/70">Чекаємо на інших…</p>
      </div>
    );
  }

  const g2 = getAdGenre(genre);
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-3">
      <Head g={g} title={task?.title ?? (finale ? "Обери жанр" : "Зніми ролик")} />
      {finale ? (
        <div className="grid grid-cols-2 gap-2">
          {priv.genres.map((id) => {
            const x = getAdGenre(id)!;
            return (
              <button
                key={id}
                type="button"
                data-genre={id}
                onClick={() => {
                  buzz(10);
                  setGenre(id);
                }}
                className={`sticker-sm px-2 py-2 text-center leading-tight ${genre === id ? "bg-sun text-[#1d120a]" : "bg-night-3 text-cream"}`}
              >
                <span className="block text-2xl">{x.emoji}</span>
                <span className="font-display text-base font-black">{x.title}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <Story brief={brief} priv={priv} players={players}>
          {brief.rerolls > 0 && (
            <button type="button" className="sticker-sm mt-2 bg-sun px-2 py-1 text-sm font-black text-[#1d120a]" onClick={() => send({ type: "reroll" })} data-testid="ad-reroll">
              Інший товар
            </button>
          )}
        </Story>
      )}

      {/* Біда у власному ролику: торкнись готової або напиши свою */}
      {!relay && !finale && (
        <>
          <Field label="1. Біда покупця" value={problem} onChange={setProblem} max={AD_PROBLEM_MAX} placeholder="Напиши або обери нижче" testid="ad-problem" />
          {!problem.trim() && <Ideas list={priv.ideas} onPick={setProblem} label="Готові біди:" />}
        </>
      )}

      {finale && g2 ? (
        <div className="card flex flex-col gap-2 bg-night-2 p-3 leading-snug font-bold">
          <p>
            <span className="text-cream/70">{g2.before}</span> <span className="text-sun">{brief.product}!</span>
          </p>
          <textarea data-alb="text" className="input min-h-20 resize-none text-lg font-bold" maxLength={AD_SLOGAN_MAX} placeholder="…а далі твій текст" value={slogan} onChange={(e) => setSlogan(e.target.value)} data-testid="ad-slogan" />
          <p className="text-cream/70">{g2.after}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <label className="leading-snug font-bold text-cream/80">{task ? task.hint : "2. Як товар від неї рятує?"}</label>
          <textarea
            data-alb="text"
            className="input min-h-20 resize-none text-lg font-bold"
            maxLength={task?.max ?? AD_SLOGAN_MAX}
            placeholder={task?.place ?? "Слоган, після якого хочеться купити два"}
            value={main}
            onChange={(e) => (task ? setters[task.field] : setSlogan)(e.target.value)}
            data-testid={task && task.field !== "slogan" ? `ad-${task.field}` : "ad-slogan"}
          />
        </div>
      )}
      {(relay || finale) && !main.trim() && <Ideas list={priv.ideas} onPick={task ? setters[task.field] : setSlogan} />}
      {!relay && <Field label={finale ? "Дрібний шрифт (можна без нього)" : "3. Дрібний шрифт (можна без нього)"} value={fine} onChange={setFine} max={AD_FINE_MAX} placeholder="Не їсти. Взагалі" testid="ad-fine" />}
      {shoots && <CastPicker cast={cast} onChange={setCast} actorOnly={finale} product={brief.product} stop={stop} />}
      <Err text={priv.error} />
      <button className={`btn-primary mt-auto py-3 text-2xl ${main.trim() ? "sticky bottom-2 z-10" : ""}`} disabled={!main.trim()} data-testid="ad-ok">
        {relay && g.step < 2 ? "Передати далі" : "Знято! В ефір"}
      </button>
    </form>
  );
}

function Field({ label, value, onChange, max, placeholder, testid }: { label: string; value: string; onChange: (t: string) => void; max: number; placeholder: string; testid: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-bold text-cream/80">{label}</span>
      <input className="input text-base font-bold" autoComplete="off" maxLength={max} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid} />
    </label>
  );
}

function CastPicker({ cast, onChange, actorOnly, product, stop }: { cast: AdCast; onChange: (c: AdCast) => void; actorOnly?: boolean; product: string; stop: React.MutableRefObject<() => void> }) {
  const chip = (on: boolean) => `sticker-sm shrink-0 px-3 py-2 text-sm font-black whitespace-nowrap ${on ? "bg-sun text-[#1d120a]" : "bg-night-3 text-cream"}`;
  function music(id: AdMusicId) {
    onChange({ ...cast, music: id });
    stop.current();
    stop.current = playJingle(id, product, { speechAt: 2400, outroAt: 2600, end: 5200 }, adSyllables(product).length);
  }
  return (
    <div className="flex flex-col gap-2">
      <Row label="Актор">
        {AD_ACTORS.map((x) => (
          <button key={x.id} type="button" aria-label={x.name} data-actor={x.id} aria-pressed={cast.actor === x.id} onClick={() => onChange({ ...cast, actor: x.id })} className={`shrink-0 rounded-xl border-[3px] px-1 pt-1 ${cast.actor === x.id ? "border-ink bg-sun" : "border-transparent bg-night-3"}`}>
            <ActorFace id={x.id} size={66} />
          </button>
        ))}
      </Row>
      {!actorOnly && (
        <>
          <Row label="Диктор">
            {AD_VOICES.map((x) => (
              <button key={x.id} type="button" onClick={() => onChange({ ...cast, voice: x.id })} data-testid={`ad-voice-${x.id}`} aria-pressed={cast.voice === x.id} className={chip(cast.voice === x.id)}>
                {x.emoji} {x.name}
              </button>
            ))}
          </Row>
          <Row label="Музика й декорації (торкнись — послухаєш)">
            {AD_MUSIC.map((x) => (
              <button key={x.id} type="button" onClick={() => music(x.id)} data-testid={`ad-music-${x.id}`} aria-pressed={cast.music === x.id} className={chip(cast.music === x.id)}>
                {x.emoji} {x.name} · {x.place}
              </button>
            ))}
          </Row>
        </>
      )}
    </div>
  );
}

/** Рядок, що гортається вбік; обране саме заїжджає в кадр */
function Row({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    const on = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (el && on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
  }, []);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-bold text-cream/70">{label}</span>
      <div ref={box} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1.5">{children}</div>
    </div>
  );
}

/** Правка замовника: торкнись слова й заміни його */
function Edit({ g, edit, error, send }: { g: AdPublic; edit: NonNullable<AdPrivate["edit"]>; error: string | null; send: Send }) {
  const [word, setWord] = useState<number | null>(edit.word);
  const [to, setTo] = useState(edit.to);
  const input = useRef<HTMLInputElement>(null);
  if (edit.sent)
    return (
      <div className="flex flex-1 flex-col gap-4">
        <Head g={g} title="Правку прийнято" />
        <p className="card bg-night-2 p-4 text-center text-2xl leading-snug font-bold">
          {edit.word === null ? "На диво, замовникові все сподобалось" : edit.words.map((w, i) => <span key={i}>{i === edit.word ? <b className="text-buoy">{edit.to}</b> : w} </span>)}
        </p>
        <p className="text-center font-bold text-cream/70">Автор дізнається вже в ефірі. Тримай обличчя!</p>
      </div>
    );
  return (
    <form
      className="flex flex-1 flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (word === null || !to.trim()) return;
        buzz([20, 40, 20]);
        send({ type: "edit", word, to });
      }}
    >
      <Head g={g} title="Ти — замовник" />
      <p className="leading-snug font-bold text-cream/80">Слоган до товару «{edit.product}». Торкнись слова, яке тобі не до вподоби:</p>
      <div className="card flex flex-wrap gap-2 bg-night-2 p-3">
        {edit.words.map((w, i) => (
          <button
            key={i}
            type="button"
            data-word={i}
            onClick={() => {
              buzz(10);
              setWord(i);
              input.current?.focus();
            }}
            className={`rounded-lg border-2 px-2.5 py-1.5 text-lg font-black ${word === i ? "border-buoy text-buoy line-through" : "border-cream/25"}`}
          >
            {w}
          </button>
        ))}
      </div>
      <input ref={input} className="input text-xl font-black" autoComplete="off" maxLength={AD_WORD_MAX} placeholder={word === null ? "Спершу обери слово" : "А треба було…"} value={to} onChange={(e) => setTo(e.target.value)} data-testid="ad-edit" />
      <Err text={error} />
      <div className="mt-auto flex flex-col gap-2">
        <button className="btn-primary py-3 text-2xl" disabled={word === null || !to.trim()} data-testid="ad-edit-ok">
          Виправити
        </button>
        <button type="button" className="btn-secondary py-1.5 text-base" onClick={() => send({ type: "edit", word: null, to: "" })}>
          Хай буде як є
        </button>
      </div>
    </form>
  );
}

function Wallet({ left }: { left: number }) {
  return (
    <div className="flex items-center justify-between font-bold">
      <span>У гаманці</span>
      <span className="font-display text-2xl font-black text-mint tabular-nums" data-testid="ad-wallet">
        {money(left)}
      </span>
    </div>
  );
}

/** Ролик в ефірі: головна кнопка — кинути купюру */
function Pay({ g, priv, send }: { g: AdPublic; priv: AdPrivate; send: Send }) {
  const ad = g.ads[g.showIndex];
  if (!ad) return null;
  const own = priv.closed.includes(ad.index);
  const helped = priv.mine.includes(ad.index) && !own;
  const spent = priv.spent[ad.index] ?? 0;
  const can = !own && priv.wallet > 0 && spent < AD_PER_AD;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Wallet left={priv.wallet} />
      <div className="card flex items-center gap-3 bg-night-2 p-3">
        <PackIcon name={ad.product} size={92} />
        <div className="min-w-0">
          <div className="font-display text-xl leading-tight font-black text-sun">{ad.product}</div>
          <div className="text-sm font-bold text-cream/70">
            Ролик {g.showIndex + 1} з {g.ads.length}
          </div>
          {helped && <div className="mt-1 text-sm leading-tight font-bold">Тут є і твоя робота. Свої купюри підуть лише співавторам</div>}
        </div>
      </div>
      {own ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
          <div className="font-display text-3xl font-black">Це твій ролик!</div>
          <p className="text-lg font-bold text-cream/75">Дивись, хто платить, і не видавай себе</p>
        </div>
      ) : (
        <motion.button
          whileTap={{ scale: 0.95 }}
          disabled={!can}
          data-testid="ad-pay"
          onClick={() => {
            buzz([15, 30, 15]);
            send({ type: "pay", index: ad.index });
          }}
          className="btn-primary flex min-h-44 flex-1 flex-col gap-1"
        >
          <span className="text-4xl">{can ? `Кинути ${AD_BILL} ₴` : spent >= AD_PER_AD ? "Досить із них!" : "Гроші скінчились"}</span>
          <span className="text-lg opacity-85">{spent ? `Кинуто: ${money(spent)}` : `до ${money(AD_PER_AD)} в один ролик`}</span>
        </motion.button>
      )}
      {!own && <p className="text-center text-sm leading-snug font-bold text-cream/70">Стане хітом продажів — кешбек +{AD_CASHBACK * g.multiplier} за кожну твою купюру</p>}
    </div>
  );
}

function Sale({ g, priv, me, send }: { g: AdPublic; priv: AdPrivate; me: PlayerView; send: Send }) {
  const done = g.done.includes(me.id);
  /** Багато роликів — рядки нижчі, щоб менше гортати */
  const many = g.ads.length > 4;
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <Head g={g} title={done ? "Гаманець закрито" : "Розпродаж!"} />
      <Wallet left={priv.wallet} />
      {g.ads.map((a, i) => {
        const own = priv.closed.includes(a.index);
        const spent = priv.spent[a.index] ?? 0;
        return (
          <button
            key={a.index}
            disabled={done || own || priv.wallet <= 0 || spent >= AD_PER_AD}
            data-ad={a.index}
            data-alb={`opt-${i}`}
            onClick={() => {
              buzz([15, 30, 15]);
              send({ type: "pay", index: a.index });
            }}
            className="sticker-sm flex items-center gap-3 bg-night-2 px-3 py-2 text-left disabled:opacity-60"
          >
            <PackIcon name={a.product} size={many ? 38 : 54} />
            <span className="min-w-0 flex-1">
              <span className={`block leading-tight font-black ${many ? "truncate" : ""}`}>{a.product}</span>
              <span className={`text-sm leading-tight font-bold text-cream/75 ${many ? "block truncate" : "line-clamp-2"}`}>«{a.slogan}»</span>
            </span>
            <span className="shrink-0 text-right font-black text-mint">{own ? "твій" : spent ? `✓ ${money(spent)}` : `+${AD_BILL} ₴`}</span>
          </button>
        );
      })}
      {!done && (
        <button className="btn-secondary mt-auto py-2 text-base" onClick={() => send({ type: "leave" })} data-testid="ad-leave">
          Нічого більше не куплю
        </button>
      )}
    </div>
  );
}

/** Скільки заробив телефон цього раунду */
function MyMoney({ g, me, room }: { g: AdPublic; me: PlayerView; room: PlayerGameProps<AdPrivate>["room"] }) {
  const mine = g.results.filter((r) => r.credits.some((c) => c.id === me.id));
  const cash = mine.reduce((sum, r) => sum + r.cash - (r.buyers[me.id] ?? 0), 0);
  const back = g.results.filter((r) => r.hit).reduce((sum, r) => sum + (r.buyers[me.id] ?? 0) * AD_CASHBACK * g.multiplier, 0);
  const hit = mine.some((r) => r.hit);
  return (
    <Watch room={room} emoji={hit ? "🏆" : cash ? "💸" : "🫡"} title={hit ? "Твій ролик — хіт!" : cash ? `Каса: ${money(cash)}` : "Цього разу — слава"} text={hit ? `Каса: ${money(cash)}` : cash ? "Покупці є. Поліції немає" : "Геніїв ніколи не розуміли одразу"}>
      {back > 0 && <p className="text-xl font-black text-mint">Кешбек за хіт: +{back}</p>}
    </Watch>
  );
}
