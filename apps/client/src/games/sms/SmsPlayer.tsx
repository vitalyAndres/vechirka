import { useEffect, useState } from "react";
import { GameMsg, SMS_MAX, type SmsAction, type SmsPrivate, type SmsPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useGamePublic } from "../../lib/useGame";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Bubble } from "./Chat";
import "./sms.css";

type Send = (a: SmsAction) => void;

export function SmsPlayer({ room, state, players, me, priv }: PlayerGameProps<SmsPrivate>) {
  const g = useGamePublic<SmsPublic>(state);
  if (!g) return null;
  const send: Send = (a) => {
    buzz(20);
    room.send(GameMsg.Action, a);
  };
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const others = players.filter((p) => p.id !== me.id);
  if (priv && g.story) {
    if (g.phase === "write") return <Write key={`${g.chat}-${g.turn}`} g={g} priv={priv} others={others} send={send} />;
    if (g.phase === "pick") return <Pick g={g} priv={priv} send={send} />;
    if (g.phase === "guess") return <Guess g={g} priv={priv} others={others} send={send} />;
    if (g.phase === "reveal") return <Reveal g={g} me={me} players={players} />;
  }
  if (g.phase === "read") return <Watch room={room} emoji="🎙️" title="Слухай, що ви наробили" text="Ведучий читає всю переписку вголос" />;
  return <Watch room={room} emoji="🌙" title="Дивись на екран" text={g.phase === "brief" ? "Повідомлення вже полетіло. Не туди" : "Зараз пояснимо правила"} />;
}

function Head({ g, small, title }: { g: SmsPublic; small: string; title: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="nc-soft text-sm">{small}</div>
        <div className="nc-title text-xl">{title}</div>
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={52} />
    </div>
  );
}

function Write({ g, priv, others, send }: { g: SmsPublic; priv: SmsPrivate; others: PlayerView[]; send: Send }) {
  const [text, setText] = useState(priv.text ?? "");
  const [edit, setEdit] = useState(!priv.text);
  useEffect(() => {
    if (!priv.error) return;
    buzz([60, 40, 60]);
    setEdit(true);
  }, [priv.error]);
  // Показуємо останнє написане й усе, що чат підкинув після нього
  const from = g.messages.map((m) => m.kind).lastIndexOf("text");
  const who = g.story![g.side];
  return (
    <div className="nc nc-ph" data-testid="sms-write">
      <Head g={g} small="Пишеш за цю людину" title={who.name} />
      {edit && (
        <div className="flex flex-col gap-1.5 rounded-xl p-2" style={{ background: "#26365b" }}>
          {g.messages.slice(from).map((m) => (
            <Bubble key={m.n} m={m} />
          ))}
        </div>
      )}
      {edit ? (
        <form
          className="flex flex-col gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            send({ t: "text", text });
            setEdit(false);
          }}
        >
          <textarea data-alb="text" data-testid="sms-input" className="nc-area" maxLength={SMS_MAX} placeholder={`Спробуй ${priv.mood}…`} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="nc-soft -mt-1 flex justify-between gap-2 text-xs">
            <span>Настрій: {priv.mood}</span>
            <span>
              {text.length}/{SMS_MAX}
            </span>
          </div>
          {priv.error && <p className="text-center font-bold text-[#ffb3a1]">{priv.error}</p>}
          <button className="nc-btn text-lg" data-on="true" disabled={!text.trim()} data-testid="sms-send">
            Надіслати
          </button>
        </form>
      ) : (
        <>
          <button className="nc-btn text-left" onClick={() => setEdit(true)}>
            <small className="block opacity-70">Твоє повідомлення, натисни, щоб змінити</small>
            {priv.text ?? text}
          </button>
          <div className="mt-1">
            <div className="nc-title text-lg">На кого звалити?</div>
            <div className="nc-soft text-sm">Подумають саме на цю людину, матимеш бонус</div>
          </div>
          <People list={others} on={priv.frame} testid="sms-frame" pick={(id) => send({ t: "frame", on: priv.frame === id ? null : id })} />
        </>
      )}
    </div>
  );
}

function People({ list, on, pick, testid }: { list: PlayerView[]; on: string | null; pick: (id: string) => void; testid: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {list.map((p) => (
        <button key={p.id} className="nc-btn flex min-w-0 items-center gap-2 !px-2" data-on={on === p.id} data-testid={testid} onClick={() => pick(p.id)}>
          <Avatar avatar={p.avatar} size={32} />
          <span className="truncate">{p.name}</span>
        </button>
      ))}
    </div>
  );
}

function Pick({ g, priv, send }: { g: SmsPublic; priv: SmsPrivate; send: Send }) {
  return (
    <div className="nc nc-ph" data-testid="sms-pick">
      <Head g={g} small="Найкраще полетить у чат" title="Що надсилаємо?" />
      {g.drafts.map((d, i) => (
        <button key={d.id} className="nc-btn text-left text-base leading-snug break-words" data-alb={`opt-${i}`} data-draft={d.id} data-on={priv.vote === d.id} disabled={priv.own === d.id} onClick={() => send({ t: "vote", id: d.id })}>
          {d.text}
          {priv.own === d.id && <small className="block font-black">Твоє, за нього не можна</small>}
        </button>
      ))}
    </div>
  );
}

function Guess({ g, priv, others, send }: { g: SmsPublic; priv: SmsPrivate; others: PlayerView[]; send: Send }) {
  const m = g.messages.at(-1)!;
  return (
    <div className="nc nc-ph" data-testid="sms-guess">
      <Head g={g} small={priv.mine ? "Твоє. Тицяй у будь-кого для вигляду" : "Дивись людям в очі й тицяй"} title="Хто це писав?" />
      <div className="rounded-xl p-2" style={{ background: "#26365b" }}>
        <Bubble m={m} />
      </div>
      <People list={others} on={priv.guess} testid="sms-suspect" pick={(on) => send({ t: "guess", on })} />
    </div>
  );
}

function Reveal({ g, me, players }: { g: SmsPublic; me: PlayerView; players: PlayerView[] }) {
  const got = g.gained[me.id] ?? 0;
  return (
    <div className="nc nc-ph" data-testid="sms-reveal">
      <div className="text-center">
        <div className="nc-title text-4xl">{got ? `+${got.toLocaleString("uk")}` : "Без балів"}</div>
        <div className="nc-soft text-sm">Хто що писав</div>
      </div>
      {[...g.drafts]
        .sort((a, b) => b.votes - a.votes)
        .map((d) => {
          const p = players.find((x) => x.id === d.author);
          return (
            <div key={d.id} className="nc-card flex items-start gap-2 p-2 text-sm">
              {p && <Avatar avatar={p.avatar} size={30} />}
              <div className="min-w-0 flex-1 break-words">
                <b className="font-black">{p?.name}</b>
                {d.votes > 0 && <span className="opacity-70">, голосів: {d.votes}</span>}
                <div>{d.text}</div>
              </div>
            </div>
          );
        })}
    </div>
  );
}
