import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { GameMsg, MEM, MEM_GRADES, MEM_LEN, MEM_POINTS, memTemplate, type MemAction, type MemPrivate, type MemPublic, type MemView } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { TimerBar } from "../../components/Timer";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import { FitColumn, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { PickPhoto } from "../where/PhotoPin";
import { RISE, strength } from "./MemHost";
import { Meme, memeBlob } from "./Meme";
import { Flask, Grade, Mug, Vat } from "./shop";
import { STARTERS, YEAST } from "./yeast";

type Send = (a: MemAction) => void;
interface Props {
  g: MemPublic;
  p: MemPrivate;
  me: string;
  send: Send;
}

export function MemPlayer({ room, state, players, me, priv }: PlayerGameProps<MemPrivate>) {
  const g = useGamePublic<MemPublic>(state);
  const [cellar, setCellar] = useState(false);
  useWakeLock();
  const brewing = g?.phase === "brew";
  useEffect(() => {
    if (brewing) buzz([60, 40, 120]);
  }, [brewing]);
  if (!g) return null;
  if (g.phase === "final") {
    if (cellar) return <Gallery g={g} me={me.id} players={players} onBack={() => setCellar(false)} />;
    return (
      <>
        {g.album.length > 0 && (
          <button className="btn-secondary mb-3 w-full py-2.5 text-lg" onClick={() => setCellar(true)} data-testid="mem-open-cellar">
            Зберегти меми
          </button>
        )}
        <FinalPlayer players={players} me={me} room={room} awards={g.awards} />
      </>
    );
  }
  if (!g.order.includes(me.id) || !priv) return <Watch room={room} emoji="🍺" title="Дивись на екран" text="Варка вже йде. До наступної гри встигнеш!" />;
  const props: Props = { g, p: priv, me: me.id, send: (a) => room.send(GameMsg.Action, a) };
  switch (g.phase) {
    case "snap":
      return <Snap {...props} />;
    case "brew":
      return priv.tpl ? <Brew key={`${g.round}-${priv.tpl}-${priv.url}`} {...props} /> : null;
    case "taste":
      return priv.mine ? <Mine g={g} /> : <Taste key={g.meme?.n} {...props} />;
    case "pour":
      return <Pour key={g.meme?.n} {...props} />;
    case "round": {
      const gain = g.gained[me.id] ?? 0;
      const mine = g.results.find((m) => m.author === me.id);
      return (
        <Center>
          <Mug k={(mine?.avg ?? 0) / 3} className="h-52" />
          <p className="font-display text-5xl font-black text-sun" data-testid="mem-gain">
            +{gain}
          </p>
          <p className="max-w-[28ch] text-lg font-bold text-cream/80">
            {!mine ? "Твій чан цього разу порожній. Бали лише за смак" : mine.best ? "Мем варки! Найміцніше з усього, що тут варили" : `Міцність твого мему: ${strength(mine.avg)} з 3`}
          </p>
        </Center>
      );
    }
    case "cellar":
      return <Gallery g={g} me={me.id} players={players} />;
    default:
      return (
        <Center>
          <Vat k={0.6} className="h-60" />
          <h2 className="font-display text-3xl leading-tight font-black">Чан уже гріється</h2>
          <p className="max-w-[28ch] text-lg leading-snug font-bold text-cream/75">{g.mode === "photos" ? "Подивись довкола: зараз знадобиться щось кумедне для фото" : "Зараз сюди прийде картинка. З тебе — підпис, від якого зала пирсне"}</p>
        </Center>
      );
  }
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

// ---------- Свої фото ----------

function Snap({ g, p, me, send }: Props) {
  const n = g.photos[me] ?? 0;
  const [photo, setPhoto] = useState<{ base64: string; url: string } | null>(null);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    setPhoto(null);
    setWaiting(false);
  }, [n]);
  useEffect(() => {
    if (p.error) setWaiting(false);
  }, [p.error]);
  // Сервер міг не взяти фото (обрив зв'язку): за кілька секунд кнопка оживає
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setWaiting(false), 9000);
    return () => clearTimeout(id);
  }, [waiting]);
  if (g.done.includes(me))
    return (
      <Center>
        <Vat k={n / MEM.photosEach} done className="h-60" />
        <h2 className="font-display text-3xl font-black">{n ? `Здано фото: ${n}` : "Без фото так без фото"}</h2>
        <p className="max-w-[28ch] text-lg font-bold text-cream/75">Чекаємо решту. Свої знімки нікому не показуй</p>
      </Center>
    );
  return (
    <FitColumn>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <p className="text-lg leading-snug font-bold">Щось кумедне довкола або з галереї. Підпише це хтось інший</p>
      <PickPhoto url={photo?.url ?? null} onPick={setPhoto} className="min-h-0 flex-1" />
      {p.error && <p className="text-center font-bold text-buoy">{p.error}</p>}
      <button
        data-testid="mem-give"
        disabled={!photo || waiting}
        onClick={() => {
          setWaiting(true);
          send({ t: "photo", img: photo!.base64 });
        }}
        className="btn-primary py-3 text-xl disabled:opacity-60"
      >
        {waiting ? "Надсилаю…" : photo ? `Здати фото (${n + 1} з ${MEM.photosEach})` : "Спершу обери фото"}
      </button>
      <button data-testid="mem-enough" className="btn-sm bg-night-2 py-2.5 text-base" onClick={() => send({ t: "enough" })}>
        {n ? "У мене все" : "Без моїх фото"}
      </button>
    </FitColumn>
  );
}

// ---------- Варка ----------

/** Чернетка живе на телефоні й доганяє сервер, щойно пальці спинились */
function useDraft(g: MemPublic, p: MemPrivate, send: Send) {
  const [texts, setTexts] = useState(p.texts);
  const now = useRef(texts);
  const sent = useRef([...p.texts]);
  const round = useRef(g.round);
  const out = useRef(send);
  out.current = send;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    now.current.forEach((v, i) => {
      if (v === sent.current[i]) return;
      sent.current[i] = v;
      out.current({ t: "text", n: round.current, i, v });
    });
  }, []);
  // Екран зникає (час вийшов, пішли в інший застосунок) — досилаємо недописане
  useEffect(() => {
    document.addEventListener("visibilitychange", flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      flush();
    };
  }, [flush]);
  const set = (i: number, v: string) => {
    now.current = now.current.map((t, j) => (j === i ? v : t));
    setTexts(now.current);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 250);
  };
  return { texts, set, flush };
}

function Brew({ g, p, send }: Props) {
  const slots = memTemplate(p.tpl)!.slots;
  const { texts, set, flush } = useDraft(g, p, send);
  const [at, setAt] = useState(0);
  const [yeast, setYeast] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const slot = slots[at];
  const max = MEM_LEN[slot.kind];
  const any = texts.some((t) => t.trim());
  const go = (i: number) => {
    setAt(i);
    input.current?.focus();
  };
  const cork = (on: boolean) => {
    flush();
    send({ t: "ready", on });
    buzz(on ? [20, 40, 20] : 20);
  };
  if (p.ready)
    return (
      <Center>
        <Meme m={{ tpl: p.tpl!, url: p.url, texts }} className="w-full rounded-lg border-[3px] border-ink" />
        <h2 className="font-display text-3xl font-black" data-testid="mem-corked">
          Закорковано
        </h2>
        <p className="text-lg font-bold text-cream/75">
          Готово {g.done.length} з {g.order.length}. Мем нікому не показуй
        </p>
        <button className="btn-sm bg-night-2 px-5 py-3 text-lg" onClick={() => cork(false)} data-testid="mem-uncork">
          Відкоркувати й дописати
        </button>
      </Center>
    );
  return (
    <FitColumn>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      {g.ingredient ? (
        <p className="flex items-center gap-2 text-lg leading-tight font-bold">
          <Flask className="h-9 shrink-0" />
          <span>
            Сховай у підписі <b className="mm-plate px-1.5 font-black">{g.ingredient}</b> +{MEM_POINTS.ingredient * g.mult}
          </span>
        </p>
      ) : null}
      <div className="mm-fit" data-testid="mem-write">
        <Meme m={{ tpl: p.tpl!, url: p.url, texts }} edit={at} onSlot={go} className="rounded-lg border-[3px] border-ink" />
      </div>
      {slots.length > 1 && (
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}>
          {slots.map((s, i) => (
            <button key={i} data-testid="mem-slot" aria-pressed={i === at} onClick={() => go(i)} className={`btn-sm min-h-11 px-1.5 py-1 text-sm leading-tight ${i === at ? "bg-sun text-ink" : "bg-night-2"}`}>
              {i + 1}. {s.hint}
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        <input
          ref={input}
          data-alb="text"
          data-testid="mem-text"
          className="input w-full pr-12 text-lg"
          autoComplete="off"
          enterKeyHint={at < slots.length - 1 ? "next" : "done"}
          placeholder={slot.hint}
          maxLength={max}
          value={texts[at]}
          onChange={(e) => set(at, e.target.value)}
          onBlur={flush}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (at < slots.length - 1) setAt(at + 1);
            else e.currentTarget.blur();
          }}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm font-bold text-cream/60 tabular-nums">{max - texts[at].length}</span>
      </div>
      {slot.kind === "cap" && !texts[at] ? (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" style={{ scrollbarWidth: "none" }}>
          {STARTERS.map((s) => (
            <button key={s} data-testid="mem-starter" className="btn-sm shrink-0 bg-night-2 px-3 py-1.5 text-base whitespace-nowrap" onClick={() => (set(at, s), input.current?.focus())}>
              {s.trim()}
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-sm min-h-12 bg-night-2 px-2 py-1.5 text-base leading-tight" onClick={() => setYeast((y) => ((y ?? Math.floor(Math.random() * YEAST.length)) + 11) % YEAST.length)} data-testid="mem-yeast">
          {yeast === null ? "Не бродить? Дай тему" : <span className="rounded bg-sun px-1.5 text-ink">{YEAST[yeast]}</span>}
        </button>
        <button className="btn-sm min-h-12 bg-night-2 px-2 py-1.5 text-base leading-tight disabled:opacity-50" disabled={!p.swaps} onClick={() => send({ t: "swap" })} data-testid="mem-swap">
          {g.kind === "same" ? "Картинка спільна" : p.swaps ? "Інша картинка" : "Обмін вичерпано"}
        </button>
      </div>
      <button className="btn-primary py-3 text-xl" disabled={!any} onClick={() => cork(true)} data-testid="mem-ready">
        {any ? "Закоркувати" : "Спершу підпиши"}
      </button>
    </FitColumn>
  );
}

// ---------- Дегустація ----------

const Mine = ({ g }: { g: MemPublic }) => (
  <Center>
    {g.meme && <Meme m={g.meme} className="w-full rounded-lg border-[3px] border-ink" />}
    <h2 className="font-display text-3xl leading-tight font-black" data-testid="mem-mine">
      Це твоє
    </h2>
    <p className="max-w-[28ch] text-lg font-bold text-cream/80">Зроби байдуже обличчя й дивись, хто пирсне. Себе не оцінюють</p>
  </Center>
);

function Taste({ g, p, send }: Props) {
  const m = g.meme;
  if (!m) return null;
  return (
    <FitColumn>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <div className="mm-fit">
        <Meme m={m} className="rounded-lg border-[3px] border-ink" />
      </div>
      <h2 className="font-display text-center text-xl font-black">{p.grade === null ? "Яка міцність?" : "Можна передумати"}</h2>
      <div className="grid shrink-0 grid-cols-2 gap-2.5" data-testid="mem-grades">
        {MEM_GRADES.map((x, v) => (
          <button
            key={x.title}
            data-testid={`mem-grade-${v}`}
            aria-pressed={p.grade === v}
            onClick={() => {
              buzz(20 + v * 20);
              send({ t: "grade", n: m.n, v });
            }}
            className={`btn-sm flex min-h-16 items-center justify-start gap-2 px-2.5 py-2 text-left ${p.grade === v ? "bg-sun text-ink" : "bg-night-2"} ${p.grade !== null && p.grade !== v ? "opacity-55" : ""}`}
          >
            <Grade v={v} size={40} />
            <span className="min-w-0 leading-tight">
              <span className="font-display block text-lg font-black">{x.title}</span>
              <span className="block text-sm font-bold opacity-80">{x.text}</span>
            </span>
          </button>
        ))}
      </div>
    </FitColumn>
  );
}

/** Телефон мовчить, доки піна на ТВ не підніметься */
function Pour({ g, p, me }: Props) {
  const [open, setOpen] = useState(false);
  const m = g.meme;
  useEffect(() => {
    const id = setTimeout(() => {
      setOpen(true);
      if (p.mine) buzz((m?.avg ?? 0) >= 2 ? [60, 40, 60, 40, 200] : 60);
    }, RISE * 1000 + 200);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return null;
  if (!open)
    return (
      <Center>
        <Mug k={0.4} className="h-56" />
        <h2 className="font-display text-3xl font-black">Піна росте…</h2>
      </Center>
    );
  if (p.mine)
    return (
      <Center>
        <Mug k={m.avg / 3} slow={0.4} className="h-56" />
        <p className="font-display text-5xl font-black text-sun">+{m.points}</p>
        <p className="max-w-[28ch] text-lg font-bold text-cream/80">
          Міцність {strength(m.avg)} з 3{m.used ? ". Інгредієнт знайдено!" : ""}
        </p>
      </Center>
    );
  const vs = Object.values(m.grades ?? {});
  const same = (v: number) => vs.filter((x) => x === v).length;
  const mine = m.grades?.[me];
  const hit = mine !== undefined && same(mine) >= 2 && same(mine) === Math.max(...vs.map(same));
  return (
    <Center>
      {mine === undefined ? <Mug k={m.avg / 3} slow={0.4} className="h-48" /> : <Grade v={mine} size={150} />}
      <h2 className="font-display text-3xl leading-tight font-black">{mine === undefined ? "Без твоєї оцінки" : hit ? `Смак більшості: +${MEM_POINTS.taste}` : "Смак у тебе свій"}</h2>
      <p className="text-lg font-bold text-cream/80">Міцність мему: {strength(m.avg)} з 3</p>
    </Center>
  );
}

// ---------- Погріб ----------

const slug = (n: number) => `memarnia-${n}.png`;

function Gallery({ g, me, players, onBack }: { g: MemPublic; me: string; players: PlayerView[]; onBack?: () => void }) {
  const [mine, setMine] = useState(true);
  const own = g.album.filter((m) => m.author === me);
  const list = mine && own.length ? own : g.album;
  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="mem-gallery">
      <div className="flex items-center gap-2">
        {onBack && (
          <button className="btn-sm bg-night-2 px-3 py-2 text-base" onClick={onBack} data-testid="mem-back">
            Назад
          </button>
        )}
        <h2 className="font-display text-2xl font-black">Погріб</h2>
      </div>
      {own.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {[true, false].map((v) => (
            <button key={String(v)} aria-pressed={mine === v} onClick={() => setMine(v)} className={`btn-sm py-2 text-base ${mine === v ? "bg-sun text-ink" : "bg-night-2"}`} data-testid={v ? "mem-own" : "mem-all"}>
              {v ? `Мої (${own.length})` : `Усі (${g.album.length})`}
            </button>
          ))}
        </div>
      )}
      {list.map((m) => (
        <Card key={m.n} m={m} name={players.find((p) => p.id === m.author)?.name ?? "Хтось"} />
      ))}
    </div>
  );
}

function Card({ m, name }: { m: MemView; name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let href = "";
    let on = true;
    void memeBlob(m).then((b) => {
      if (!b || !on) return;
      href = URL.createObjectURL(b);
      setUrl(href);
    });
    return () => {
      on = false;
      if (href) URL.revokeObjectURL(href);
    };
  }, [m.n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="card flex flex-col gap-2 p-2.5" data-testid="mem-card">
      {/* Справжня картинка, а не полотно: її можна зберегти й довгим натиском */}
      {url ? <img src={url} alt={m.texts.filter(Boolean).join(". ")} className="aspect-[4/3] w-full rounded-md" /> : <div className="aspect-[4/3] w-full rounded-md bg-night-2" />}
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-base font-bold">
          {name}, міцність {strength(m.avg)}
        </span>
        {url && (
          <a href={url} download={slug(m.n)} className="btn-sm shrink-0 bg-sun px-4 py-2 text-base text-ink" data-testid="mem-save">
            Зберегти
          </a>
        )}
      </div>
    </div>
  );
}
