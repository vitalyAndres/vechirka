import { useEffect, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  AD_CLIENT_POINTS,
  AD_FINE_MAX,
  AD_MASCOTS,
  AD_MUSIC,
  AD_PRODUCT_MAX,
  AD_SLOGAN_MAX,
  AD_VOICES,
  GameMsg,
  adSyllables,
  type AdBrief,
  type AdDraft,
  type AdMusicId,
  type AdPrivate,
  type AdPublic,
  type AdVoiceId,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { playJingle } from "../../lib/jingle";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";

type Send = (action: object) => void;

export function AdPlayer({ room, state, players, me, priv }: PlayerGameProps<AdPrivate>) {
  const g = useGamePublic<AdPublic>(state);
  if (!g) return null;
  const send: Send = (action) => room.send(GameMsg.Action, action);

  switch (g.phase) {
    case "roundIntro":
      return <Watch room={room} emoji="📋" title={`Раунд ${g.round}`} text="Зараз прийде бриф від замовника!" />;
    case "invent":
      if (!priv?.invention) return <Watch room={room} emoji="🧪" title="Вигадують продукти" />;
      return <Invent g={g} priv={priv} send={send} />;
    case "write":
      if (!priv?.brief) return <Watch room={room} emoji="⏳" title="Зачекай" text="Інші знімають ролики" />;
      return <Write key={g.round} g={g} brief={priv.brief} client={players.find((p) => p.id === priv.brief!.client)?.name} draft={priv.draft} error={priv.error} send={send} />;
    case "show": {
      const own = priv?.mine === g.showIndex;
      return <Watch room={room} emoji={own ? "🙈" : "📺"} title={own ? "Це твій ролик!" : "Рекламна пауза"} text={own ? "Тихо, не видавай себе 🤫" : `Ролик ${g.showIndex + 1} з ${g.ads.length}`} />;
    }
    case "vote":
      if (!g.actors.includes(me.id)) return <Watch room={room} emoji="🗳️" title="Голосують інші" />;
      return <Vote g={g} priv={priv} send={send} />;
    case "result": {
      const mine = g.results.find((r) => r.author === me.id);
      return (
        <Watch
          room={room}
          emoji={mine?.best ? "🏆" : mine?.voters.length ? "🎉" : "🫡"}
          title={`+${(mine?.points ?? 0).toLocaleString("uk")}`}
          text={mine ? `Голосів за твій ролик: ${mine.voters.length}` : undefined}
        />
      );
    }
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

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

/** Раунд «Замовники — ви»: вигадай продукт, який рекламуватиме хтось інший */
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
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-2xl leading-tight font-black">🧪 Вигадай продукт</div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <p className="font-bold text-cream/70">Рекламувати його буде хтось інший. Кожен голос за той ролик — +{AD_CLIENT_POINTS * g.multiplier} тобі як замовнику.</p>
      <input
        className="input text-xl font-black"
        autoFocus
        autoComplete="off"
        maxLength={AD_PRODUCT_MAX}
        placeholder="Парасолька для риб"
        value={text}
        onChange={(e) => setText(e.target.value)}
        data-testid="ad-invent"
      />
      <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
        <span className="text-cream/60">Немає ідей?</span>
        {inv.ideas.map((x) => (
          <button key={x} type="button" className="sticker-sm bg-night-2 px-2 py-1 font-black" onClick={() => setText(x)}>
            {x}
          </button>
        ))}
      </div>
      {priv.error && <p className="text-center font-bold text-buoy">{priv.error}</p>}
      <button className="btn-primary font-display py-3 text-2xl" disabled={!text.trim() || sent} data-testid="ad-invent-ok">
        {sent ? "✓ Замовлення прийнято" : "Замовити рекламу"}
      </button>
    </form>
  );
}

function Write({ g, brief, client, draft, error, send }: { g: AdPublic; brief: AdBrief; client?: string; draft: AdDraft | null; error: string | null; send: Send }) {
  const [editing, setEditing] = useState(!draft);
  const [slogan, setSlogan] = useState(draft?.slogan ?? "");
  const [fine, setFine] = useState(draft?.fine ?? "");
  const [voice, setVoice] = useState<AdVoiceId>(draft?.voice ?? pick(AD_VOICES).id);
  const [music, setMusic] = useState<AdMusicId>(draft?.music ?? pick(AD_MUSIC).id);
  const [mascot, setMascot] = useState(draft?.mascot ?? pick(AD_MASCOTS));
  const stopPreview = useRef<() => void>(() => {});
  useEffect(() => () => stopPreview.current(), []);
  useEffect(() => {
    if (error) buzz([60, 40, 60]);
  }, [error]);

  function preview(id: AdMusicId) {
    setMusic(id);
    stopPreview.current();
    stopPreview.current = playJingle(id, brief.product, { speechAt: 2400, outroAt: 2600, end: 5200 }, adSyllables(brief.product).length);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!slogan.trim()) return;
    stopPreview.current();
    send({ type: "submit", slogan, fine, voice, music, mascot });
    setEditing(false);
    buzz([20, 40, 20]);
  }

  const v = AD_VOICES.find((x) => x.id === voice)!;
  const m = AD_MUSIC.find((x) => x.id === music)!;

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="font-display text-xl font-black">📋 Бриф</div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      <div className="sticker relative -rotate-1 bg-cream px-4 pt-3 pb-3 text-ink" data-testid="ad-brief">
        <div className="text-xs font-black tracking-widest text-ink/50 uppercase">Продукт</div>
        <div className="font-display text-2xl leading-tight font-black">{brief.product}</div>
        {client && <div className="text-sm font-bold text-ink/65">Замовник: {client}</div>}
        <div className="mt-1 text-xs font-black tracking-widest text-ink/50 uppercase">Аудиторія</div>
        <div className="text-lg leading-tight font-black">{brief.audience}</div>
        {editing && brief.rerolls > 0 && !draft && (
          <button type="button" className="sticker-sm absolute -top-3 right-3 bg-sun px-2 py-0.5 text-sm font-black" onClick={() => send({ type: "reroll" })} data-testid="ad-reroll">
            🎲 Інший бриф
          </button>
        )}
      </div>
      {editing ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <textarea
            data-alb="text"
            className="input min-h-20 resize-none text-lg font-bold"
            maxLength={AD_SLOGAN_MAX}
            placeholder="Слоган: «Зуби — це вчорашній день!»"
            value={slogan}
            onChange={(e) => setSlogan(e.target.value)}
            data-testid="ad-slogan"
          />
          <input
            className="input text-sm font-bold"
            maxLength={AD_FINE_MAX}
            placeholder="*Дрібний шрифт (необов'язково): «Не їсти. Взагалі.»"
            value={fine}
            onChange={(e) => setFine(e.target.value)}
            data-testid="ad-fine"
          />
          <Picker title={`🎙️ Голос диктора: ${v.name}`}>
            {AD_VOICES.map((x) => (
              <Opt key={x.id} on={voice === x.id} onClick={() => setVoice(x.id)} testid={`ad-voice-${x.id}`}>
                {x.emoji} {x.name}
              </Opt>
            ))}
          </Picker>
          <Picker title={`🎵 Музика: ${m.name} (тисни — послухаєш)`}>
            {AD_MUSIC.map((x) => (
              <Opt key={x.id} on={music === x.id} onClick={() => preview(x.id)} testid={`ad-music-${x.id}`}>
                {x.emoji} {x.name}
              </Opt>
            ))}
          </Picker>
          <div className="flex flex-col gap-1">
            <div className="text-sm font-black text-cream/70">Талісман бренду</div>
            <div className="flex flex-wrap gap-1.5">
              {AD_MASCOTS.map((e) => (
                <button
                  type="button"
                  key={e}
                  onClick={() => setMascot(e)}
                  className={`grid h-11 w-11 place-items-center rounded-xl text-2xl ${mascot === e ? "bg-sun ring-4 ring-cream" : "bg-night-2"}`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
          {error && <div className="text-center font-bold text-buoy">{error}</div>}
          <button className="btn-primary sticky bottom-2 py-3 text-2xl" disabled={!slogan.trim()} data-testid="ad-ok">
            В ефір! 📺
          </button>
        </form>
      ) : (
        <motion.div initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="flex flex-col gap-2">
          <div className="text-center text-6xl">{draft?.mascot ?? mascot}</div>
          <div className="font-display text-center text-2xl font-black">Ролик здано! Чекаємо інших</div>
          <button className="sticker-sm bg-night-2 px-3 py-2 text-left" onClick={() => setEditing(true)}>
            <div className="text-xs font-black text-cream/60">Твій ролик · ✏️ змінити</div>
            <div className="font-bold">«{draft?.slogan ?? slogan}»</div>
            <div className="text-xs font-bold text-cream/60">
              {v.emoji} {v.name} · {m.emoji} {m.name}
            </div>
          </button>
        </motion.div>
      )}
    </div>
  );
}

function Picker({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="text-sm font-black text-cream/70">{title}</div>
      <div className="grid grid-cols-2 gap-1.5">{children}</div>
    </div>
  );
}

function Opt({ on, onClick, children, testid }: { on: boolean; onClick: () => void; children: React.ReactNode; testid: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        buzz(10);
        onClick();
      }}
      data-testid={testid}
      className={`sticker-sm px-2 py-1.5 text-left text-sm leading-tight font-black ${on ? "bg-sun text-ink ring-2 ring-cream" : "bg-night-2"}`}
    >
      {children}
    </button>
  );
}

function Vote({ g, priv, send }: { g: AdPublic; priv: AdPrivate | null; send: Send }) {
  const votes = priv?.myVotes ?? [];
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-display text-xl font-black">Найкращий ролик? 🗳️</div>
          <div className="text-sm font-bold text-cream/60">
            Голосів: {votes.length}/{g.votesEach}
          </div>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={56} />
      </div>
      {g.ads.map((a, i) => {
        const own = priv?.mine === a.index || a.auto;
        const on = votes.includes(a.index);
        return (
          <button
            key={a.index}
            disabled={own}
            data-ad={a.index}
            data-alb={`opt-${i}`}
            onClick={() => {
              buzz(20);
              send({ type: "vote", index: a.index });
            }}
            className={`sticker-sm flex items-start gap-2 px-3 py-2 text-left ${own ? "bg-night-3 opacity-50" : on ? "bg-sun text-ink ring-4 ring-cream" : "bg-cream text-ink"}`}
          >
            <span className="text-3xl">{a.mascot}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-black">{a.product}</span>
              <span className="block text-sm font-bold">«{a.slogan}»</span>
            </span>
            <span className="font-black">{a.auto ? "🤖" : own ? "твій" : on ? "✔" : ""}</span>
          </button>
        );
      })}
    </div>
  );
}
