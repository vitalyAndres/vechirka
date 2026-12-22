import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { Room } from "@colyseus/sdk";
import { BLURRY, BLURRY_KINDS, BLURRY_TWISTS, GameMsg, blurryPoints, type BlurryAction, type BlurryPrivate, type BlurryPublic } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import { FitColumn, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { PickPhoto } from "../where/PhotoPin";
import { Frame, useProgress } from "./Frame";

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

export function BlurryPlayer({ room, state, players, me, priv }: PlayerGameProps<BlurryPrivate>) {
  const g = useGamePublic<BlurryPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <Watch room={room} emoji="👓" title="Дивись на екран" text="Гра вже триває. У наступну сідаєш разом з усіма" />;
  const send = (a: BlurryAction) => room.send(GameMsg.Action, a);
  if (g.phase === "intro")
    return (
      <Center>
        <div className="text-8xl">👓</div>
        <h2 className="font-display text-3xl leading-tight font-black">Протри екран</h2>
        <p className="max-w-[30ch] text-lg leading-snug font-bold text-cream/75">{g.mode === "photos" ? "Зараз треба буде щось сфотографувати. Озирнись, що там цікавого" : "Дивись на ТВ. Тут буде одна велика кнопка: «Знаю!»"}</p>
      </Center>
    );
  if (g.phase === "collect") return <Collect g={g} meId={me.id} send={send} />;
  if (g.phase === "card") {
    const t = g.twist && BLURRY_TWISTS[g.twist];
    const k = BLURRY_KINDS[g.kind!];
    return (
      <Center>
        <div className="text-8xl">{t ? t.emoji : k.emoji}</div>
        <h2 className="font-display text-3xl leading-tight font-black">{priv.role === "author" ? "Твій кадр!" : t ? t.title : k.ask}</h2>
        <p className="max-w-[28ch] text-lg leading-snug font-bold text-cream/75">{priv.role === "author" ? "Зроби обличчя людини, яка нічого не знає" : t ? t.text : "Кадр от-от з'явиться на ТВ"}</p>
      </Center>
    );
  }
  if (g.phase === "reveal" && g.reveal) return <Result g={g} priv={priv} meId={me.id} players={players} send={send} />;
  if (priv.role === "author") return <Watch room={room} emoji="🤫" title="Це твій кадр" text="Не підказуй. Що пізніше впізнають, то більше тобі" />;
  return <Pult key={g.round} g={g} priv={priv} paused={!!state.paused} send={send} />;
}

// ---------- Пульт ----------

function Pult({ g, priv, paused, send }: { g: BlurryPublic; priv: BlurryPrivate; paused: boolean; send: (a: BlurryAction) => void }) {
  useWakeLock();
  const choosing = g.kind === "scene" || (g.mode === "easy" && g.kind !== "photo");
  // Поле відкриваємо в самому дотику: інакше Android не покаже клавіатуру
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const state = priv.state;
  const typing = state === "typing" || (open && !state);
  // Сервер не прийняв натискання (час вийшов): кнопка повертається
  useEffect(() => {
    if (!open || state) return;
    const id = setTimeout(() => setOpen(false), 1500);
    return () => clearTimeout(id);
  }, [open, state]);
  useEffect(() => {
    if (state === "right") buzz([30, 40, 80]);
    if (state === "wrong") buzz([120, 60, 120]);
  }, [state]);

  const know = () => {
    if (typing || state) return;
    buzz(35);
    send({ t: "know" });
    flushSync(() => setOpen(true));
    input.current?.focus();
  };
  const answer = (v: string) => {
    const s = v.trim();
    if (!s || sent) return;
    setSent(true);
    buzz(20);
    send({ t: "answer", text: s });
  };

  if (typing)
    return (
      <div className="flex flex-1 flex-col gap-3" data-testid="blurry-answering">
        <div className="flex items-center justify-between gap-3">
          <div className="leading-tight">
            <div className="font-display text-xl font-black">{BLURRY_KINDS[g.kind!].ask}</div>
            <div className="mt-0.5 text-base font-bold text-cream/75">
              Влучиш — <span className="font-black text-sun">+{priv.stake || "…"}</span>. Спроба одна
            </div>
          </div>
          <Clock until={priv.until} total={choosing ? 9 : 15} g={g} />
        </div>
        {choosing ? (
          <div className="flex flex-col gap-2.5">
            {(priv.options ?? []).map((o, i) => (
              <button key={o} data-alb={`opt-${i}`} data-testid="blurry-option" disabled={sent} onClick={() => answer(o)} className="sticker-sm bg-night-2 px-4 py-3 text-left text-lg leading-snug font-black active:translate-y-0.5 disabled:opacity-50">
                {o}
              </button>
            ))}
          </div>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              answer(text);
            }}
          >
            <input
              ref={input}
              data-alb="text"
              data-testid="blurry-text"
              className="input text-2xl"
              value={text}
              maxLength={BLURRY.answerMax}
              onChange={(e) => setText(e.target.value)}
              placeholder="Пиши сюди"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="send"
              aria-label="Твоя відповідь"
            />
            <button type="submit" data-testid="blurry-send" disabled={!text.trim() || sent} className="btn-primary px-3 py-4 text-2xl disabled:opacity-50">
              Це воно
            </button>
          </form>
        )}
      </div>
    );

  if (state) {
    const right = state === "right";
    const canFog = priv.fog && !g.fog;
    return (
      <Center>
        <div className="text-8xl">{right ? "🎯" : "🙈"}</div>
        <h2 className="font-display text-4xl leading-tight font-black" data-testid={`blurry-${state}`}>
          {right ? `+${priv.gained}` : "Мимо"}
        </h2>
        <p className="max-w-[28ch] text-lg leading-snug font-bold text-cream/75">{right ? "Тепер мовчи й дивись на решту зверхньо" : `${priv.text ? `«${priv.text}» — ні. ` : "Час вийшов. "}До наступного кадру лише дивишся`}</p>
        <button data-testid="blurry-fog" disabled={!canFog} onClick={() => (buzz(25), send({ t: "fog" }))} className="sticker mt-3 w-full max-w-xs bg-grape px-4 py-3 text-cream active:translate-y-0.5 disabled:opacity-45">
          <span className="font-display block text-xl font-black">💨 Напустити туману</span>
          <span className="block text-sm font-bold">{g.fog ? "у цьому кадрі вже є" : priv.fog ? "решті знову нічого не видно · раз за гру" : "уже використано"}</span>
        </button>
      </Center>
    );
  }

  return (
    <FitColumn>
      <Peek g={g} priv={priv} paused={paused} send={send} />
      <button data-testid="blurry-know" onClick={know} disabled={paused} className="sticker min-h-0 flex-1 bg-sun text-ink active:translate-y-1">
        <span className="font-display block text-5xl font-black">Знаю!</span>
        <Stake g={g} paused={paused} />
      </button>
    </FitColumn>
  );
}

function Stake({ g, paused }: { g: BlurryPublic; paused: boolean }) {
  const progress = useProgress(g, paused);
  const read = useRef(progress);
  read.current = progress;
  const [p, setP] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setP(read.current()), 200);
    return () => clearInterval(id);
  }, []);
  return <span className="mt-1 block text-xl font-bold tabular-nums">зараз +{blurryPoints(p, g.final || g.twist === "double")}</span>;
}

/** Підглядання: на три секунди телефон показує кадр трохи чіткішим, ніж ТВ */
function Peek({ g, priv, paused, send }: { g: BlurryPublic; priv: BlurryPrivate; paused: boolean; send: (a: BlurryAction) => void }) {
  const { active, seconds } = useCountdown(priv.peekUntil ? { endsAt: priv.peekUntil, duration: 3000 } : null, g.serverNow);
  const on = active && seconds > 0;
  return (
    <div className="flex h-[38%] flex-col">
      {on ? (
        <Frame g={g} paused={paused} ahead={BLURRY.peekAhead} className="h-full w-full" testid="blurry-peek-frame" />
      ) : (
        <button data-testid="blurry-peek" disabled={!priv.peeks} onClick={() => (buzz(15), send({ t: "peek" }))} className="sticker flex h-full w-full flex-col items-center justify-center gap-1 bg-night-2 px-4 active:translate-y-0.5 disabled:opacity-50">
          <span className="text-5xl">🔍</span>
          <span className="font-display text-xl font-black">Підглянути</span>
          <span className="text-base leading-snug font-bold text-cream/75">{priv.peeks ? `тут на 3 секунди буде видно більше · лишилось: ${priv.peeks}` : "більше не можна: лупа скінчилась"}</span>
        </button>
      )}
    </div>
  );
}

function Clock({ until, total, g }: { until: number; total: number; g: BlurryPublic }) {
  const { seconds, active } = useCountdown(until ? { endsAt: until, duration: total * 1000 } : null, g.serverNow);
  const hot = active && seconds <= 5;
  return <span className={`sticker-sm font-display grid h-12 min-w-14 shrink-0 place-items-center px-2 text-2xl font-black ${hot ? "bg-buoy text-white" : "bg-cream text-ink"}`}>{active ? seconds : total}</span>;
}

// ---------- Відповідь ----------

function Result({ g, priv, meId, players, send }: { g: BlurryPublic; priv: BlurryPrivate; meId: string; players: PlayerView[]; send: (a: BlurryAction) => void }) {
  const r = g.reveal!;
  const mine = r.rows.find((x) => x.id === meId);
  const author = r.author?.id === meId;
  const open = r.rows.filter((x) => x.id !== meId && x.appeal && !x.appeal.done);
  const title = author ? (r.author!.points ? "Впізнали!" : "Не впізнав ніхто") : !mine ? "Без спроби" : mine.right ? (mine.first ? "Перше місце в кадрі" : "Є!") : "Мимо";
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <div className="text-6xl">{author ? "📸" : !mine ? "🥱" : mine.right ? "🎯" : "🙈"}</div>
      <h2 className="font-display text-3xl leading-tight font-black">{title}</h2>
      {priv.gained > 0 && <p className="font-display text-4xl font-black text-sun">+{priv.gained}</p>}
      <p className="max-w-[28ch] text-lg leading-snug font-bold text-cream/80" data-testid="blurry-truth">
        {r.answer}
      </p>
      {mine && !mine.right && mine.appeal && <p className="max-w-[30ch] text-base leading-snug font-bold text-cream/65">Сперечайся вголос: решта може зарахувати ({mine.appeal.yes} з {mine.appeal.need})</p>}
      {open.length > 0 && (
        <div className="mt-2 flex w-full flex-col gap-2">
          <p className="text-base font-bold text-cream/75">Майже те саме? Можеш зарахувати</p>
          {open.map((x) => {
            const on = priv.votes.includes(x.id);
            return (
              <button key={x.id} data-testid="blurry-count" onClick={() => (buzz(15), send({ t: "count", id: x.id }))} className={`sticker-sm flex items-center gap-3 px-3 py-2.5 text-left active:translate-y-0.5 ${on ? "bg-[#1f9d6b] text-white" : "bg-night-2"}`}>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-lg font-black">«{x.text}»</span>
                  <span className="block truncate text-sm font-bold opacity-75">{players.find((p) => p.id === x.id)?.name}</span>
                </span>
                <span className="text-base font-black">{on ? "👍 за" : "зарахувати"}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- Свої кадри ----------

function Collect({ g, meId, send }: { g: BlurryPublic; meId: string; send: (a: BlurryAction) => void }) {
  const n = g.photos[meId] ?? 0;
  const ready = g.ready.includes(meId);
  const [photo, setPhoto] = useState<{ base64: string; url: string; w: number; h: number } | null>(null);
  const [text, setText] = useState("");
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    setPhoto(null);
    setText("");
    setWaiting(false);
  }, [n]);
  // Сервер міг не взяти фото (обрив зв'язку): за кілька секунд кнопка оживає
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setWaiting(false), 9000);
    return () => clearTimeout(id);
  }, [waiting]);

  if (ready)
    return (
      <Center>
        <div className="text-7xl">🎞️</div>
        <h2 className="font-display text-3xl font-black">{n ? `Твоїх кадрів: ${n}` : "Без кадрів так без кадрів"}</h2>
        <p className="text-lg font-bold text-cream/70">Чекаємо решту. Екран нікому не показуй</p>
        {n < BLURRY.photosEach && (
          <button className="btn-sm mt-2 bg-night-2 px-5 py-3 text-lg" onClick={() => send({ t: "ready" })}>
            Додати ще
          </button>
        )}
      </Center>
    );
  const missing = !photo ? "Спершу зроби фото" : !text.trim() ? "Підпиши, що це" : null;
  return (
    <FitColumn>
      <PickPhoto
        url={photo?.url ?? null}
        onPick={(p) => {
          const im = new Image();
          im.onload = () => setPhoto({ ...p, w: im.naturalWidth, h: im.naturalHeight });
          im.src = p.url;
        }}
        className="min-h-0 flex-1"
      />
      <label className="flex flex-col gap-1.5">
        <span className="text-base leading-snug font-bold text-cream/80">Що це? Одним-двома словами. Можна кілька назв через кому</span>
        <input data-testid="blurry-caption" className="input text-xl" value={text} maxLength={BLURRY.answerMax} onChange={(e) => setText(e.target.value)} placeholder="капець, тапок" />
      </label>
      <button
        data-testid="blurry-add"
        disabled={!!missing || waiting}
        onClick={() => {
          if (!photo) return;
          setWaiting(true);
          send({ t: "photo", img: photo.base64, text, w: photo.w, h: photo.h });
        }}
        className="btn-primary px-3 py-3 text-xl disabled:opacity-60"
      >
        {waiting ? "Надсилаю…" : (missing ?? `Додати (${n + 1} з ${BLURRY.photosEach})`)}
      </button>
      <button data-testid="blurry-ready" className="btn-sm bg-night-2 py-2.5 text-base" onClick={() => send({ t: "ready" })}>
        {n ? "У мене все" : "Без моїх кадрів"}
      </button>
    </FitColumn>
  );
}
