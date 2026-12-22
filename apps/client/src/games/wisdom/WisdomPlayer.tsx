import { useEffect, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { GameMsg, WISDOM_ANSWER_MAX, WISDOM_MOODS, WISDOM_RESCUE, WISDOM_SAGES, type WisdomPrivate, type WisdomPublic } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";

export function WisdomPlayer({ room, state, players, me, priv }: PlayerGameProps<WisdomPrivate>) {
  const g = useGamePublic<WisdomPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro") return <Watch room={room} emoji="🦛" title="Цитати мудрєців Водопоя" text="Допиши приказку смішніше за всіх — і стань наймудрішим!" />;
  if (g.phase === "roundIntro" && g.round) {
    const sage = WISDOM_SAGES[g.round.sage];
    return <Watch room={room} emoji={sage.emoji} title={g.round.final ? "Фінальна мудрість ×2!" : `Раунд ${g.round.number}`} text={`${sage.name} готується промовити мудрість…`} />;
  }
  if (g.phase === "scores") return <Watch room={room} emoji="📜" title="Рахунок — на екрані" text={`У тебе ${me.score.toLocaleString("uk")} балів мудрості`} />;
  if (g.phase === "write") return <Write room={room} g={g} priv={priv} />;
  if (g.phase === "vote") return <Vote room={room} g={g} priv={priv} />;
  if (g.phase === "reveal") return <Result room={room} g={g} me={me} />;
  return null;
}

function Seconds({ g }: { g: WisdomPublic }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  return <span className={`font-display text-2xl font-black tabular-nums ${seconds <= 10 ? "text-buoy" : ""}`}>{seconds}с</span>;
}

function Write({ room, g, priv }: { room: Room; g: WisdomPublic; priv: WisdomPrivate | null }) {
  const [text, setText] = useState("");
  useEffect(() => setText(priv?.myAnswer ?? ""), [priv?.roundKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const sent = priv?.myAnswer ?? null;
  const mood = WISDOM_MOODS.find((m) => m.id === g.round?.mood);
  useEffect(() => {
    if (priv?.error) buzz([60, 40, 60]);
  }, [priv?.error]);
  const t = text.trim();
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!t || t === sent) return;
    buzz([20, 30, 40]);
    room.send(GameMsg.Action, { t: "answer", text: t });
  };
  const rescue = () => {
    buzz(15);
    const options = WISDOM_RESCUE.filter((r) => r !== text);
    setText(options[Math.floor(Math.random() * options.length)].replace(/^…/, ""));
  };
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-black text-cream/60 uppercase">Допиши приказку</span>
        <Seconds g={g} />
      </div>
      <div className="sticker bg-cream p-4 text-ink">
        <div className="text-2xl leading-tight font-black" data-testid="phone-saying">
          {g.start}…
        </div>
      </div>
      {mood && (
        <div className="sticker-sm flex items-center gap-3 bg-mint px-3 py-2 text-ink" data-testid="phone-mood">
          <span className="text-3xl">{mood.emoji}</span>
          <span className="min-w-0 text-sm leading-tight font-bold">
            <b className="font-display block text-base font-black">{mood.title}</b>
            {mood.hint}
          </span>
        </div>
      )}
      <textarea
        data-alb="text"
        className="input min-h-28 resize-none text-2xl font-bold"
        autoFocus
        maxLength={WISDOM_ANSWER_MAX}
        placeholder="…твоя мудрість"
        value={text}
        onChange={(e) => setText(e.target.value.replace(/\n/g, " "))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        data-testid="answer-input"
      />
      <div className="flex items-center justify-between text-sm font-bold text-cream/50">
        <button type="button" onClick={rescue} className="sticker-sm bg-night-2 px-3 py-1 text-cream" data-testid="rescue">
          🎲 Нічого не спадає на думку
        </button>
        <span>
          {t.length}/{WISDOM_ANSWER_MAX}
        </span>
      </div>
      {priv?.error && <p className="sticker-sm bg-buoy px-3 py-2 text-center font-bold text-white">{priv.error}</p>}
      <button className="btn-primary font-display py-4 text-2xl" disabled={!t || t === sent} data-testid="send">
        {sent === null ? "Надіслати ➤" : t === sent ? "✓ Надіслано" : "Змінити ➤"}
      </button>
      {sent !== null && <p className="text-center font-bold text-cream/60">Можна змінити, поки інші пишуть</p>}
    </form>
  );
}

function Vote({ room, g, priv }: { room: Room; g: WisdomPublic; priv: WisdomPrivate | null }) {
  const cards = g.cards ?? [];
  const mine = priv?.myKey;
  if (cards.filter((c) => c.key !== mine).length === 0) return <Watch room={room} emoji="🙈" title="Голосувати нема за що" text="Дивись на екран" />;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="font-display text-2xl font-black">Що найсмішніше?</span>
        <Seconds g={g} />
      </div>
      <p className="text-sm font-bold text-cream/60">«{g.start}…»</p>
      <div className="flex flex-col gap-2">
        {cards.map((c, i) => {
          const own = c.key === mine;
          const on = priv?.myVote === c.key;
          return (
            <motion.button
              key={c.key}
              data-alb={`opt-${i}`}
              whileTap={{ scale: 0.96 }}
              disabled={own}
              onClick={() => {
                buzz(25);
                room.send(GameMsg.Action, { t: "vote", key: c.key });
              }}
              className={`sticker flex items-start gap-3 p-3 text-left ${on ? "bg-sun text-ink" : own ? "bg-night-3 opacity-50" : "bg-night-2"}`}
              data-testid={own ? "own-card" : "vote-card"}
            >
              <span className="font-display text-2xl font-black opacity-60">{c.key}</span>
              <span className="flex-1 text-lg leading-snug font-bold">…{c.text}</span>
              {own && <span className="text-xs font-black">твоя</span>}
              {on && <span className="text-2xl">✓</span>}
            </motion.button>
          );
        })}
      </div>
      {priv?.myVote && <p className="text-center text-sm font-bold text-cream/60">Голос можна змінити, поки йде час</p>}
    </div>
  );
}

function Result({ room, g, me }: { room: Room; g: WisdomPublic; me: PlayerView }) {
  const r = g.reveal!;
  const card = r.cards.find((c) => c.author === me.id);
  const best = r.best.includes(me.id);
  // Не випереджаємо ТВ: там картки відкриваються по одній
  const [shown, setShown] = useState(false);
  useEffect(() => {
    setShown(false);
    const total = r.cards.length;
    const stepMs = Math.min(1300, Math.max(600, ((g.timer?.duration ?? 10_000) - 4000) / Math.max(1, total)));
    const t = setTimeout(() => {
      setShown(true);
      buzz(best ? [40, 40, 120] : 25);
    }, 400 + total * stepMs);
    return () => clearTimeout(t);
  }, [g.round?.number]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown) return <Watch room={room} emoji="🥁" title="Дивись на екран!" text="Зараз дізнаємось, хто наймудріший" />;
  if (!card) return <Watch room={room} emoji="🤐" title="Цього разу без мудрості" text="Наступного разу натисни 🎲, якщо нічого не спадає на думку" />;
  const n = card.voters.length;
  return (
    <Watch
      room={room}
      emoji={best ? "🏆" : n ? "😄" : "🦗"}
      title={best ? "Найсмішніше!" : n ? `Голосів: ${n}` : "Тиша… 🦗"}
      text={card.points ? `+${card.points} балів мудрості` : "Ніхто не оцінив — їхня втрата"}
    >
      <div className="sticker bg-cream px-4 py-2 font-bold text-ink">…{card.text}</div>
    </Watch>
  );
}
