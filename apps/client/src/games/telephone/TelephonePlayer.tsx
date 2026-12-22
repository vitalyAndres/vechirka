import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { GameMsg, TEL_CHALLENGES, TEL_POINTS, TEL_TEXT_MAX, type TelAction, type TelDrawing, type TelPrivate, type TelPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Drawing } from "./Drawing";
import { Sketchpad } from "./Sketchpad";

const send = (room: Room, a: TelAction) => room.send(GameMsg.Action, a);

export function TelephonePlayer({ room, state, players, me, priv }: PlayerGameProps<TelPrivate>) {
  const g = useGamePublic<TelPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro")
    return <Watch room={room} emoji="📞" title="Зіпсований телефон" text="Напиши фразу → сусід її намалює → наступний опише малюнок… А що вийде в кінці?" />;
  if (g.phase === "reveal") return <Reveal room={room} g={g} priv={priv} players={players} />;
  if (!priv?.task) return <Watch room={room} emoji="👀" title="Дивись на екран" />;
  if (priv.submitted)
    return (
      <Watch room={room} emoji="✅" title="Готово!" text={`Чекаємо на інших: ${g.done.length} з ${players.length} уже здали`} />
    );
  // key — щоб на новому кроці поля очистилися
  if (priv.task.kind === "drawing") return <Draw key={priv.key} room={room} g={g} priv={priv} />;
  return <Write key={priv.key} room={room} g={g} priv={priv} />;
}

function Seconds({ g }: { g: TelPublic }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  if (!active) return null;
  return <span className={`font-display text-2xl font-black ${seconds <= 5 ? "animate-shake text-buoy" : "text-sun"}`}>⏱ {seconds}</span>;
}

/**
 * Коли час вийшов — здаємо те, що є.
 * Нове завдання (приватне повідомлення) приходить раніше за новий таймер (патч стану): на повільних
 * телефонах (часто Android) екран встигав намалюватися зі старим таймером на нулі й одразу здавав
 * порожній малюнок. Тому здаємо, лише якщо самі бачили, як цей таймер ішов.
 */
export function useAutoSubmit(g: Pick<TelPublic, "timer" | "serverNow">, submit: () => void) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  const armed = useRef(false);
  const fired = useRef(false);
  const cb = useRef(submit);
  cb.current = submit;
  useEffect(() => {
    if (!active) return;
    if (seconds > 0) armed.current = true;
    else if (armed.current && !fired.current) {
      fired.current = true;
      cb.current();
    }
  }, [seconds, active]);
}

function Draw({ room, g, priv }: { room: Room; g: TelPublic; priv: TelPrivate }) {
  const drawing = useRef<TelDrawing>([]);
  const lastDraft = useRef(0);
  const prev = priv.task!.prev;
  const offer = priv.task!.challenge;
  const challenge = TEL_CHALLENGES.find((c) => c.id === offer?.id);
  const accepted = !!offer?.accepted;
  const [started, setStarted] = useState(false);
  const submit = () => send(room, { t: "submit", drawing: drawing.current });
  useAutoSubmit(g, submit);
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-black text-cream/60 uppercase">Намалюй (без букв!)</span>
        <Seconds g={g} />
      </div>
      <div className="sticker bg-cream px-3 py-1.5 text-ink" data-testid="tel-prompt">
        <div className="text-xl leading-tight font-black">«{prev?.text}»</div>
      </div>
      {challenge && (accepted || !started) && (
        <div className={`sticker-sm flex items-center gap-2 px-2.5 py-1.5 ${accepted ? "bg-mint text-ink" : "bg-night-2"}`} data-testid="tel-challenge">
          <span className="text-2xl">{challenge.emoji}</span>
          <span className="min-w-0 flex-1 text-sm leading-tight font-bold">
            <b className="font-display block font-black">
              {accepted ? "Виклик" : "Виклик?"} {challenge.title}
            </b>
            {challenge.hint}
          </span>
          {!accepted && (
            <button
              type="button"
              className="sticker-sm font-display shrink-0 bg-sun px-3 py-2 font-black text-ink active:scale-95"
              onClick={() => {
                buzz([20, 30, 20]);
                send(room, { t: "accept" });
              }}
            >
              Беру! +{TEL_POINTS.challenge}
            </button>
          )}
        </div>
      )}
      <Sketchpad
        key={accepted ? "challenge" : "free"}
        challenge={accepted ? offer!.id : null}
        color={offer?.color}
        onChange={(d) => {
          drawing.current = d;
          setStarted(d.length > 0);
          // Чернетка на сервер — не частіше ніж раз на секунду
          const now = Date.now();
          if (now - lastDraft.current > 1000) {
            lastDraft.current = now;
            send(room, { t: "draft", drawing: d });
          }
        }}
      />
      <button
        className="btn-primary font-display mt-auto py-2.5 text-2xl"
        data-testid="tel-send"
        onClick={() => {
          buzz(30);
          submit();
        }}
      >
        Готово ✓
      </button>
    </div>
  );
}

function Write({ room, g, priv }: { room: Room; g: TelPublic; priv: TelPrivate }) {
  const task = priv.task!;
  const [text, setText] = useState("");
  const t = text.trim();
  const timer = useRef<number | undefined>(undefined);
  const submit = () => t && send(room, { t: "submit", text: t });
  useAutoSubmit(g, () => {
    if (t) submit();
  });
  const change = (v: string) => {
    setText(v);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => send(room, { t: "draft", text: v }), 500);
  };
  const phrase = task.kind === "phrase";
  return (
    <form
      className="flex flex-1 flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-black text-cream/60 uppercase">{phrase ? "Почни ланцюжок" : "Що тут намальовано?"}</span>
        <Seconds g={g} />
      </div>
      {phrase ? (
        <p className="font-bold text-cream/70">Напиши смішну фразу, яку наступний гравець малюватиме. Або візьми підказку:</p>
      ) : task.prev?.drawing ? (
        <div className="overflow-hidden rounded-xl border-[3px] border-ink" data-testid="tel-picture">
          <Drawing drawing={task.prev.drawing} />
        </div>
      ) : null}
      {phrase && (
        <div className="flex flex-col gap-2">
          {task.suggestions.map((s) => (
            <button key={s} type="button" data-testid="tel-suggestion" className="sticker-sm bg-night-2 px-3 py-2 text-left font-bold" onClick={() => change(s)}>
              🎲 {s}
            </button>
          ))}
        </div>
      )}
      <textarea
        data-alb="text"
        className="input min-h-24 resize-none text-xl font-bold"
        maxLength={TEL_TEXT_MAX}
        placeholder={phrase ? "Наприклад: кіт керує літаком" : "Опиши одним реченням"}
        value={text}
        onChange={(e) => change(e.target.value.replace(/\n/g, " "))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        data-testid="tel-input"
      />
      <button className="btn-primary font-display py-3 text-2xl" disabled={!t} data-testid="tel-send">
        Надіслати ➤
      </button>
    </form>
  );
}

function Reveal({ room, g, priv, players }: { room: Room; g: TelPublic; priv: TelPrivate | null; players: PlayerView[] }) {
  const r = g.reveal!;
  const idx = r.entries.length - 1;
  const entry = r.entries[idx];
  const author = players.find((p) => p.id === entry.author);
  const can = !priv?.mine && !priv?.liked;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="text-sm font-black text-cream/60 uppercase">
        Ланцюжок {r.chain + 1} з {r.chains} · крок {idx + 1}
      </div>
      <div className="font-display text-outline text-3xl font-black">{priv?.mine ? "Це твоє! 🙈" : `Автор — ${author?.name ?? "?"}`}</div>
      <motion.button
        key={`${r.chain}-${idx}`}
        whileTap={{ scale: 0.85 }}
        initial={{ scale: 0.6 }}
        animate={{ scale: 1 }}
        disabled={!can}
        data-testid="tel-like"
        onClick={() => {
          buzz(40);
          send(room, { t: "like" });
        }}
        className={`sticker flex h-44 w-44 flex-col items-center justify-center rounded-full text-ink ${can ? "bg-sun" : "bg-night-3 text-cream/60"}`}
      >
        <span className="text-7xl">😂</span>
        <span className="font-display text-lg font-black">{priv?.liked ? "Зараховано!" : priv?.mine ? "Не можна собі" : "Смішно!"}</span>
      </motion.button>
      <p className="font-bold text-cream/60">Тисни на найсмішніших кроках — автор отримає бали</p>
    </div>
  );
}
