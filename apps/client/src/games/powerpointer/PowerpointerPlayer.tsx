import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  GameMsg,
  PP_AWARD_MAX,
  PP_COMMENT_MAX,
  PP_FILL_MAX,
  PP_QUESTION_MAX,
  PP_QUESTION_POINTS,
  PP_SLIDES,
  type PPPrivate,
  type PPPublic,
  type PPTitleSlot,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { Avatar } from "../../components/Avatar";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import type { PlayerView } from "../../lib/types";
import { Meter, Photo, SLIDE_NAMES, Slide } from "./Slide";

type Send = (action: object) => void;

export function PowerpointerPlayer({ room, state, players, me, priv }: PlayerGameProps<PPPrivate>) {
  const g = useGamePublic<PPPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);
  const name = (id: string | null) => players.find((p) => p.id === id)?.name ?? "";
  const role = priv?.role ?? null;

  switch (g.phase) {
    case "titles":
      if (!priv?.slots.length) return <Watch room={room} emoji="⏳" title="Зачекай" text="Інші пишуть заголовки" />;
      return <Titles g={g} priv={priv} send={send} />;
    case "pick":
      if (role === "speaker" && priv) return <Pick g={g} priv={priv} send={send} />;
      return (
        <Watch
          room={room}
          emoji={role === "assistant" ? "🧑‍💻" : "🍿"}
          title={role === "assistant" ? "Ти — асистент!" : `Виступає ${name(g.speaker)}`}
          text={role === "assistant" ? `Підкидатимеш слайди, а виступає ${name(g.speaker)}` : `Асистент — ${name(g.assistant)}`}
        />
      );
    case "ready":
      return (
        <Watch
          room={room}
          emoji={role === "speaker" ? "🎤" : role === "assistant" ? "🧑‍💻" : "👍"}
          title={role === "speaker" ? "Твій вихід!" : role === "assistant" ? "Готуй слайди!" : "Готуй пальці!"}
          text={g.title ?? undefined}
        />
      );
    case "present":
      if (role === "speaker" && priv) return <Speaker g={g} priv={priv} send={send} />;
      if (role === "assistant" && priv) return <Assistant g={g} priv={priv} send={send} />;
      return <Audience priv={priv} g={g} send={send} speaker={name(g.speaker)} />;
    case "comments":
      if (!g.actors.includes(me.id)) return <Watch room={room} emoji="👏" title="Оплески!" text="Глядачі пишуть відгуки" />;
      return <Comment g={g} priv={priv} send={send} speaker={name(g.speaker)} />;
    case "review": {
      const r = g.result;
      const pts = r ? (r.speaker === me.id ? r.total : r.assistant === me.id ? r.assistantPoints : 0) : 0;
      return (
        <Watch room={room} emoji={pts ? "🎉" : "📈"} title={pts ? `+${pts.toLocaleString("uk")}` : "Підсумки виступу"} text={r && pts === 0 ? `Спікеру — +${r.total}` : undefined}>
          <MiniScores players={players} />
        </Watch>
      );
    }
    case "awardsWrite":
      if (!priv) return null;
      return <AwardWrite g={g} priv={priv} send={send} players={players} />;
    case "awardsShow": {
      const mine = g.awards.filter((a) => a.playerId === me.id);
      return <Watch room={room} emoji={mine.length ? "🏅" : "👏"} title={mine.length ? `Тобі ${mine.length > 1 ? `${mine.length} нагороди` : "нагорода"}!` : "Церемонія"} text={mine.map((a) => `«${a.title}»`).join(", ") || undefined} />;
    }
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
    default:
      return <Watch room={room} emoji="📺" title="Дивись на екран" text="Зараз пояснимо правила — і почнемо!" />;
  }
}

function TitleCard({ slot }: { slot: PPTitleSlot }) {
  const [a, b] = slot.template.split("____");
  return (
    <div className="sticker relative -rotate-1 bg-cream px-4 pt-5 pb-3 text-ink">
      <span className="sticker-sm font-display absolute -top-3 left-3 bg-grape px-2 text-xs font-black text-cream">Заголовок {slot.index + 1} з 3</span>
      <div className="font-display text-xl font-black">
        {a}
        <span className="rounded bg-sun px-1">____</span>
        {b}
      </div>
    </div>
  );
}

function Titles({ g, priv, send }: { g: PPPublic; priv: PPPrivate; send: Send }) {
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [text, setText] = useState("");
  const open = priv.slots.find((s) => s.index === editIdx) ?? priv.slots.find((s) => !s.fill) ?? null;
  useEffect(() => {
    setText(open?.index === editIdx ? (open?.fill ?? "") : "");
  }, [open?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (priv.error) buzz([60, 40, 60]);
  }, [priv.error]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!open || !text.trim()) return;
    send({ type: "fill", index: open.index, text });
    setEditIdx(null);
    buzz([20, 40, 20]);
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-xl font-black">Заповни пропуск ✍️</div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <AnimatePresence mode="wait">
        {open ? (
          <motion.form key={open.index} onSubmit={submit} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -60, opacity: 0 }} className="flex flex-col gap-3">
            <TitleCard slot={open} />
            <input
              data-alb="text"
              className="input text-xl"
              autoFocus
              maxLength={PP_FILL_MAX}
              placeholder="Що замість ____?"
              value={text}
              onChange={(e) => setText(e.target.value)}
              data-testid="fill-input"
            />
            {priv.error && <div className="text-center font-bold text-buoy">{priv.error}</div>}
            <button className="btn-primary py-3 text-2xl" disabled={!text.trim()} data-testid="fill-ok">
              Готово ✍️
            </button>
          </motion.form>
        ) : (
          <motion.div key="done" initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="flex flex-col gap-2">
            <div className="text-center text-6xl">📊</div>
            <div className="font-display text-center text-2xl font-black">Готово! Чекаємо інших</div>
            {priv.slots.map((s) => (
              <button key={s.index} className="sticker-sm bg-night-2 px-3 py-2 text-left" onClick={() => setEditIdx(s.index)}>
                <div className="text-xs font-black text-cream/60">Заголовок {s.index + 1} · ✏️ змінити</div>
                <div className="font-bold">{s.template.replace("____", s.fill ?? "____")}</div>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Pick({ g, priv, send }: { g: PPPublic; priv: PPPrivate; send: Send }) {
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-display text-2xl font-black">🎤 Ти виступаєш!</div>
          <div className="text-sm font-bold text-cream/60">Обери тему доповіді</div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      {priv.titleOptions.map((t, i) => (
        <motion.button
          key={t.id}
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: i * 0.1 }}
          className="sticker-sm bg-cream px-4 py-4 text-left text-lg font-black text-ink"
          data-testid="title-option"
          onClick={() => {
            buzz(30);
            send({ type: "pickTitle", id: t.id });
          }}
        >
          {t.text}
        </motion.button>
      ))}
    </div>
  );
}

/** Скільки мс лишилося до часу сервера at */
function useServerWait(at: number | null, serverNow: number) {
  const offset = useRef(0);
  useEffect(() => {
    offset.current = serverNow - Date.now();
  }, [serverNow]);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 150);
    return () => clearInterval(id);
  }, []);
  return at === null ? 0 : Math.max(0, at - (Date.now() + offset.current));
}

function Speaker({ g, priv, send }: { g: PPPublic; priv: PPPrivate; send: Send }) {
  const wait = useServerWait(priv.nextAt, g.serverNow);
  const last = g.slideIndex >= PP_SLIDES.length - 1;
  const nextKind = PP_SLIDES[g.slideIndex + 1];
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="font-display text-center text-xl font-black">🎤 Ти на сцені!</div>
      {g.slide && <Slide slide={g.slide} title={g.title} size="sm" number={g.slideIndex + 1} total={PP_SLIDES.length} />}
      <p className="text-center text-sm font-bold text-cream/70">
        {g.slide?.kind === "text" ? "Прочитай уголос і поясни 📝" : g.slide?.kind === "picture" ? "Поясни, що на картинці 🖼️" : g.slide?.kind === "question" ? "Зал чекає на відповідь. Викручуйся! 🙋" : "Говори впевнено 😎"}
      </p>
      <Meter meter={g.meter} boost={g.boost} vertical={false} />
      <button
        className="btn-primary mt-auto py-6 text-3xl"
        disabled={wait > 0}
        data-testid="next-slide"
        onClick={() => {
          buzz(30);
          send({ type: "next" });
        }}
      >
        {last ? "Завершити 🙏" : wait > 0 ? `Ще ${Math.ceil(wait / 1000)}…` : "Далі ▶"}
      </button>
      {!last && nextKind && (
        <div className="text-center text-sm font-bold text-cream/60">
          Далі: {SLIDE_NAMES[nextKind]}
          {(nextKind === "picture" || nextKind === "text" || nextKind === "question") && (g.nextReady ? " · асистент обрав ✅" : " · асистент обирає…")}
        </div>
      )}
    </div>
  );
}

function Assistant({ g, priv, send }: { g: PPPublic; priv: PPPrivate; send: Send }) {
  const nextKind = priv.optionsFor !== null ? PP_SLIDES[priv.optionsFor] : null;
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="font-display text-center text-xl font-black">🧑‍💻 Ти — асистент</div>
      <div className="flex items-center gap-3">
        <div className="w-2/5 shrink-0">{g.slide && <Slide slide={g.slide} title={g.title} size="xs" />}</div>
        <div className="text-sm font-black text-cream/60">← зараз на екрані</div>
      </div>
      {nextKind ? (
        <>
          <div className="font-display text-lg leading-tight font-black">Наступний слайд — {SLIDE_NAMES[nextKind]}. Обирай:</div>
          <div className="grid grid-cols-1 gap-2">
            {priv.options.map((o, i) => (
              <button
                key={`${g.slideIndex}-${i}`}
                data-testid="slide-option"
                onClick={() => {
                  buzz(20);
                  send({ type: "choose", index: i });
                }}
                className={`sticker-sm flex items-center justify-center overflow-hidden bg-cream text-ink ${
                  o.kind === "picture" ? "h-[17vh] p-1" : "px-3 py-3 text-left"
                } ${priv.chosen === i ? "ring-4 ring-sun brightness-110" : priv.chosen !== null ? "opacity-60" : ""}`}
              >
                {o.picture && <Photo picture={o.picture} credit={false} className="rounded-xl" />}
                {(o.kind === "text" || o.kind === "question") && (
                  <span className="font-display w-full text-lg leading-tight font-black">
                    {o.kind === "text" ? "▸" : o.by ? "🙋" : "🤖"} {o.text}
                  </span>
                )}
              </button>
            ))}
          </div>
          {priv.chosen !== null && <div className="text-center text-sm font-black text-mint">✅ Обрано! Можна передумати, доки спікер не горне</div>}
        </>
      ) : (
        <div className="mt-6 text-center text-lg font-bold text-cream/70">
          {g.slideIndex >= PP_SLIDES.length - 1 ? "Фінал виступу! 👏" : `Далі — ${SLIDE_NAMES[PP_SLIDES[g.slideIndex + 1]]}. Обирати нічого, відпочинь 😌`}
        </div>
      )}
    </div>
  );
}

/** Питання спікеру: найкраще асистент покаже передостаннім слайдом */
function Ask({ priv, send }: { priv: PPPrivate | null; send: Send }) {
  const [text, setText] = useState("");
  if (priv?.question) return <div className="sticker-sm bg-night-2 px-3 py-2 text-center text-sm font-bold text-cream/70">🙋 Питання надіслано: «{priv.question}»</div>;
  if (!priv?.canAsk) return null;
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        buzz([20, 40, 20]);
        send({ type: "ask", text });
      }}
    >
      <input
        className="input min-w-0 flex-1 !py-2 text-base"
        maxLength={PP_QUESTION_MAX}
        placeholder={`🙋 Підступне питання (+${PP_QUESTION_POINTS})`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
        enterKeyHint="send"
        data-testid="pp-ask"
      />
      <button className="btn-secondary shrink-0 px-4 text-xl" disabled={!text.trim()} aria-label="Надіслати питання">
        ➤
      </button>
    </form>
  );
}

function Audience({ g, send, speaker, priv }: { g: PPPublic; send: Send; speaker: string; priv: PPPrivate | null }) {
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const press = (up: boolean) => {
    buzz(up ? 15 : [30, 20, 30]);
    setFlash(up ? "up" : "down");
    setTimeout(() => setFlash(null), 150);
    send({ type: "react", up });
  };
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="text-center">
        <div className="text-sm font-bold text-cream/60">Виступає {speaker}</div>
        <div className="font-display text-lg font-black">Як тобі доповідь?</div>
      </div>
      <Meter meter={g.meter} boost={g.boost} vertical={false} />
      <Ask key={g.talk} priv={priv} send={send} />
      <div className="grid flex-1 grid-rows-2 gap-3">
        <button
          data-testid="react-up"
          onPointerDown={() => press(true)}
          className={`sticker flex items-center justify-center bg-mint text-8xl transition-transform active:scale-95 ${flash === "up" ? "scale-95 brightness-125" : ""}`}
        >
          👍
        </button>
        <button
          data-testid="react-down"
          onPointerDown={() => press(false)}
          className={`sticker flex items-center justify-center bg-buoy text-8xl transition-transform active:scale-95 ${flash === "down" ? "scale-95 brightness-125" : ""}`}
        >
          👎
        </button>
      </div>
      <div className="text-center text-xs font-bold text-cream/60">Усі тиснуть «вгору» — шкала росте понад норму 🔥</div>
    </div>
  );
}

function Comment({ g, priv, send, speaker }: { g: PPPublic; priv: PPPrivate | null; send: Send; speaker: string }) {
  const [text, setText] = useState(priv?.comment ?? "");
  const [editing, setEditing] = useState(!priv?.comment);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    send({ type: "comment", text });
    setEditing(false);
    buzz([20, 40, 20]);
  }
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-display text-xl font-black">Відгук про виступ 💬</div>
          <div className="text-sm font-bold text-cream/60">Спікер — {speaker}</div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      {editing || !priv?.comment ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <textarea
            data-alb="text"
            className="input min-h-24 resize-none text-xl"
            autoFocus
            maxLength={PP_COMMENT_MAX}
            placeholder="Наприклад: «Графік на третьому слайді змінив моє життя»"
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="comment-input"
          />
          <button className="btn-primary py-3 text-2xl" disabled={!text.trim()} data-testid="comment-ok">
            Надіслати 💬
          </button>
        </form>
      ) : (
        <button className="sticker-sm bg-night-2 px-3 py-3 text-left" onClick={() => setEditing(true)}>
          <div className="text-xs font-black text-cream/60">Твій відгук · ✏️ змінити</div>
          <div className="font-bold">«{priv.comment}»</div>
        </button>
      )}
    </div>
  );
}

function AwardWrite({ g, priv, send, players }: { g: PPPublic; priv: PPPrivate; send: Send; players: PlayerView[] }) {
  const [name, setName] = useState(priv.award?.name ?? "");
  const [to, setTo] = useState<string | null>(priv.award?.to ?? null);
  const [editing, setEditing] = useState(!priv.award);
  const targets = players.filter((p) => priv.awardTargets.includes(p.id));
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !to) return;
    send({ type: "award", name, to });
    setEditing(false);
    buzz([20, 40, 20]);
  }
  if (!editing && priv.award) {
    const p = players.find((x) => x.id === priv.award!.to);
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div className="text-8xl">🏅</div>
        <div className="font-display text-2xl font-black">«{priv.award.name}»</div>
        <div className="font-bold text-cream/70">отримує {p?.name}</div>
        <button className="btn-secondary" onClick={() => setEditing(true)}>
          ✏️ Змінити
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-xl font-black">🏅 Вигадай нагороду</div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <input
        data-alb="text"
        className="input text-xl"
        maxLength={PP_AWARD_MAX}
        placeholder="Наприклад: «Голос року»"
        value={name}
        onChange={(e) => setName(e.target.value)}
        data-testid="award-input"
      />
      <div className="text-sm font-black text-cream/60">Кому вручаєш?</div>
      <div className="grid grid-cols-2 gap-2">
        {targets.map((p) => (
          <button
            type="button"
            key={p.id}
            data-testid="award-to"
            onClick={() => setTo(p.id)}
            className={`sticker-sm flex items-center gap-2 px-2 py-2 font-black ${to === p.id ? "bg-sun text-ink ring-4 ring-cream" : "bg-night-2"}`}
          >
            <Avatar avatar={p.avatar} size={32} />
            <span className="truncate">{p.name}</span>
          </button>
        ))}
      </div>
      {priv.error && <div className="text-center font-bold text-buoy">{priv.error}</div>}
      <button className="btn-primary mt-auto py-3 text-2xl" disabled={!name.trim() || !to} data-testid="award-ok">
        Вручити 🏅
      </button>
    </form>
  );
}
