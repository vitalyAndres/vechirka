import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { SMS_POINTS, type SmsMsg, type SmsPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { burst } from "../../lib/confetti";
import { once } from "../../lib/once";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { speak, useNarration, type SpeechStyle } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FitColumn } from "../common";
import { FinalHost } from "../Final";
import { smsLine } from "../narration";
import type { HostGameProps } from "../types";
import { ChatPhone, Window, Yard, isCrowd } from "./Chat";
import "./sms.css";

type ById = Map<string, PlayerView>;

export function SmsHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<SmsPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? smsLine(g, byId) : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <FitColumn>
      <Night g={g} byId={byId} players={players} />
    </FitColumn>
  );
}

function Night({ g, byId, players }: { g: SmsPublic; byId: ById; players: PlayerView[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setU(Math.min(el.clientWidth / 1180, el.clientHeight / 520));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const heard = useReading(g);
  const shown = g.phase === "read" ? g.messages.slice(0, heard) : g.messages;
  const s = g.story;
  return (
    <div ref={box} className="nc sticker min-h-0 flex-1 overflow-hidden !rounded-2xl" data-testid="sms" data-phase={g.phase} style={{ fontSize: 16 * (u || 1) }}>
      <Yard />
      <div className="absolute inset-0 flex" style={{ padding: "1.2em 1.6em 0", gap: "1.8em" }}>
        {g.phase === "intro" || !s ? (
          <Intro />
        ) : (
          <>
            <div className="flex flex-none flex-col" style={{ width: "25em" }}>
              <div className="flex min-h-0 flex-1 flex-col [&>*]:min-h-0 [&>*]:flex-1">
                <ChatPhone
                  story={s}
                  messages={shown}
                  typing={g.phase === "write" && g.side === "them"}
                  fresh={shown.at(-1)?.n ?? -1}
                  corner={(m) => g.phase === "read" && m.author && byId.get(m.author) && <Avatar avatar={byId.get(m.author)!.avatar} size={30 * (u || 1)} />}
                />
              </div>
            </div>
            <motion.div key={`${g.phase}-${g.chat}-${g.turn}`} {...phaseIn} className="flex min-w-0 flex-1 flex-col" style={{ gap: ".8em", paddingBottom: "1.2em" }}>
              <Top g={g} />
              {g.phase === "brief" && <Brief g={g} />}
              {g.phase === "write" && <Write g={g} players={players} />}
              {g.phase === "pick" && <Pick g={g} players={players} />}
              {g.phase === "guess" && <Guess g={g} players={players} />}
              {g.phase === "reveal" && <Reveal g={g} byId={byId} />}
              {g.phase === "read" && <Read g={g} now={shown.at(-1)} byId={byId} />}
            </motion.div>
          </>
        )}
      </div>
    </div>
  );
}

function Top({ g }: { g: SmsPublic }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const busy = ["write", "pick", "guess"].includes(g.phase);
  const last = useRef(0);
  useEffect(() => {
    if (busy && seconds <= 5 && seconds > 0 && seconds !== last.current) sfx.tick();
    last.current = seconds;
  }, [busy, seconds]);
  return (
    <div className="flex items-center" style={{ gap: ".6em", height: "2.4em" }}>
      {g.totalChats > 1 && (
        <span className="nc-tag">
          Переписка {g.chat} з {g.totalChats}
        </span>
      )}
      {!["brief", "read"].includes(g.phase) && (
        <span className="nc-tag">
          Повідомлення {g.turn} з {g.totalTurns}
        </span>
      )}
      {g.multiplier > 1 && (
        <span className="nc-tag" data-hot="true">
          Бали ×{g.multiplier}
        </span>
      )}
      {busy && (
        <span className="nc-tag nc-title ml-auto tabular-nums" data-hot={seconds <= 10} style={{ fontSize: "1.5em" }}>
          {seconds}
        </span>
      )}
    </div>
  );
}

function Intro() {
  const rules = [
    ["Пишуть усі", "Кожен потай дописує наступне повідомлення. Найкраще за голосами летить у чат"],
    ["Хто це писав?", "Вгадуєте автора. Автор сидить поруч і старанно дивується"],
    ["Цап-відбувайло", "Поки пишеш, признач винного. Подумають на нього, матимеш бонус"],
    ["Читання вголос", "Наприкінці ведучий зачитує всю переписку на голоси"],
  ];
  const n = SMS_POINTS;
  return (
    <div className="flex flex-1 items-center" style={{ gap: "3em", padding: "0 2em 1.2em" }}>
      <div style={{ width: "24em" }}>
        <div className="nc-title" style={{ fontSize: "6.1em", color: "#ffd166" }}>
          03:07
        </div>
        <div className="nc-title" style={{ fontSize: "2.5em" }}>
          Повідомлення о третій ночі
        </div>
        <p className="nc-soft" style={{ marginTop: ".6em", fontSize: "1.35em" }}>
          Не той чат. Зовсім не той
        </p>
      </div>
      <div className="flex flex-1 flex-col" style={{ gap: ".9em" }}>
        {rules.map(([t, text], i) => (
          <motion.div
            key={t}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 + i * 0.35 }}
            className="nc-bubble"
            data-side={i % 2 ? "me" : "them"}
            style={{ alignSelf: i % 2 ? "flex-end" : "flex-start", padding: ".7em 1.1em" }}
          >
            <b className="nc-title block" style={{ fontSize: "1.35em" }}>
              {t}
            </b>
            <span style={{ fontSize: "1.2em" }}>{text}</span>
          </motion.div>
        ))}
        <div className="flex flex-wrap" style={{ gap: ".5em", fontSize: ".95em" }}>
          <span className="nc-tag">Голос +{n.vote}</span>
          <span className="nc-tag">Вгаданий автор +{n.guess}</span>
          <span className="nc-tag">Збити зі сліду +{n.fooled}</span>
          <span className="nc-tag">Підстава +{n.frame}</span>
        </div>
      </div>
    </div>
  );
}

function Windows({ g, talk, both }: { g: SmsPublic; talk?: boolean; both?: boolean }) {
  const s = g.story!;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-2" style={{ gap: "1.6em" }}>
      <Window p={s.them} crowd={isCrowd(s)} on={!!both || g.side === "them"} talk={talk && g.side === "them"} title={s.them.name} note={s.them.role} />
      <Window p={s.me} other={s.them} on={!!both || g.side === "me"} talk={talk && g.side === "me"} title={s.me.name} note={`хотілося написати ${s.meant}`} />
    </div>
  );
}

function Brief({ g }: { g: SmsPublic }) {
  const s = g.story!;
  return (
    <>
      <div className="nc-title" style={{ fontSize: "2.5em" }}>
        Мало прийти {s.meant}. Прийшло не туди
      </div>
      <Windows g={g} both />
    </>
  );
}

function Write({ g, players }: { g: SmsPublic; players: PlayerView[] }) {
  return (
    <>
      <div>
        <div className="nc-soft" style={{ fontSize: "1.25em" }}>
          Усі потай пишуть за одну людину
        </div>
        <div className="nc-title" style={{ fontSize: "2.5em" }}>
          Далі пише {g.story![g.side].name}
        </div>
      </div>
      <Windows g={g} />
      <Crew ids={g.actors} done={g.done} players={players} />
    </>
  );
}

/** Хто вже впорався */
function Crew({ ids, done, players }: { ids: string[]; done: string[]; players: PlayerView[] }) {
  const prev = useRef(done.length);
  useEffect(() => {
    if (done.length > prev.current) sfx.pop();
    prev.current = done.length;
  }, [done.length]);
  return (
    <div className="flex flex-wrap" style={{ gap: ".5em" }}>
      {players
        .filter((p) => ids.includes(p.id))
        .map((p) => (
          <span key={p.id} className="nc-tag" data-hot={done.includes(p.id)} style={{ maxWidth: "10em", paddingLeft: ".25em" }}>
            <Face p={p} em={1.7} />
            <span className="truncate">{p.name}</span>
          </span>
        ))}
    </div>
  );
}

function Face({ p, em }: { p: PlayerView | undefined; em: number }) {
  // Аватар у пікселях, а сцена масштабується шрифтом: міряємо літеру
  const ref = useRef<HTMLSpanElement>(null);
  const [px, setPx] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => setPx(el.clientWidth);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <span ref={ref} className="inline-grid flex-none" style={{ width: `${em}em`, height: `${em}em` }}>
      {p && px > 0 && <Avatar avatar={p.avatar} size={px} />}
    </span>
  );
}

function Pick({ g, players }: { g: SmsPublic; players: PlayerView[] }) {
  const n = g.drafts.length;
  return (
    <>
      <div className="nc-title" style={{ fontSize: "2.3em" }}>
        Що надсилаємо?
      </div>
      <div className="grid min-h-0 flex-1 content-start" data-testid="sms-drafts" style={{ gap: ".7em", gridTemplateColumns: n > 3 ? "1fr 1fr" : "1fr", fontSize: n > 6 ? "1.02em" : n > 4 ? "1.15em" : "1.3em" }}>
        {g.drafts.map((d, i) => (
          <motion.div key={d.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.12 }} className="nc-card" style={{ padding: ".5em .8em", overflowWrap: "anywhere" }}>
            {d.text}
          </motion.div>
        ))}
      </div>
      <Crew ids={g.actors} done={g.done} players={players} />
    </>
  );
}

function Sent({ g, size }: { g: SmsPublic; size: string }) {
  const m = g.messages.at(-1)!;
  return (
    <div className="nc-bubble self-start" data-side={m.side} style={{ maxWidth: "100%", padding: ".6em 1em", fontSize: size }}>
      {m.text}
      {m.typo && (
        <small className="block" style={{ fontSize: ".6em", opacity: 0.75 }}>
          Автозаміна: було «{m.typo.was}», полетіло «{m.typo.now}»
        </small>
      )}
    </div>
  );
}

function Guess({ g, players }: { g: SmsPublic; players: PlayerView[] }) {
  const cols = players.length > 4 ? 4 : players.length;
  return (
    <>
      <Sent g={g} size="1.6em" />
      <div className="nc-title" style={{ fontSize: "2.6em" }}>
        Хто це писав?
      </div>
      <div className="grid min-h-0 flex-1 content-start" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: ".8em" }}>
        {players
          .filter((p) => g.actors.includes(p.id))
          .map((p) => (
            <div key={p.id} className="nc-tag flex-col" data-hot={g.done.includes(p.id)} style={{ padding: ".6em .4em", gap: ".3em" }}>
              <Face p={p} em={cols > 3 ? 4 : 6.5} />
              <b className="w-full truncate text-center" style={{ fontSize: "1.15em" }}>
                {p.name}
              </b>
            </div>
          ))}
      </div>
    </>
  );
}

function Reveal({ g, byId }: { g: SmsPublic; byId: ById }) {
  const r = g.reveal!;
  const a = byId.get(r.author ?? "");
  const right = r.guesses.filter((x) => x.on === r.author);
  const wrong = r.guesses.filter((x) => x.on !== r.author);
  const votes = g.drafts.find((d) => d.author === r.author)?.votes ?? 0;
  if (!r.author)
    return (
      <>
        <Sent g={g} size="1.6em" />
        <div className="nc-title" style={{ fontSize: "2.4em" }}>
          Ніхто не встиг. Дописала гра
        </div>
      </>
    );
  const Suspect = ({ by, on }: { by: string; on: string }) => (
    <span className="nc-tag" data-hot={on === r.author} style={{ paddingLeft: ".25em" }}>
      <Face p={byId.get(by)} em={1.8} />
      <span className="truncate" style={{ maxWidth: "6em" }}>
        {byId.get(by)?.name}
      </span>
      <Arrow />
      <Face p={byId.get(on)} em={1.8} />
      <span className="truncate" style={{ maxWidth: "6em" }}>
        {byId.get(on)?.name}
      </span>
    </span>
  );
  const list = (title: string, items: typeof wrong): ReactNode =>
    items.length > 0 && (
      <div>
        <div className="nc-soft" style={{ fontSize: "1.15em", marginBottom: ".35em" }}>
          {title}
        </div>
        <div className="flex flex-wrap" style={{ gap: ".5em" }}>
          {items.map((x) => (
            <Suspect key={x.by} {...x} />
          ))}
        </div>
      </div>
    );
  return (
    <>
      <Sent g={g} size="1.35em" />
      <motion.div initial={{ scale: 0.7 }} animate={{ scale: 1 }} className="nc-card flex items-center self-start" data-testid="sms-author" style={{ gap: "1em", padding: ".6em 1.4em .6em .8em", maxWidth: "100%" }}>
        <Face p={a} em={5} />
        <div className="min-w-0">
          <div style={{ fontSize: "1.1em" }}>Чиїх це рук справа</div>
          <div className="nc-title truncate" style={{ fontSize: "2.6em" }}>
            {a?.name}
          </div>
          <div style={{ fontSize: "1.1em" }}>
            {votes > 0 && `Голосів: ${votes}. `}
            {(g.gained[r.author] ?? 0) > 0 && `Разом +${g.gained[r.author]}`}
          </div>
        </div>
      </motion.div>
      {list("Вгадали", right)}
      {list("Повелися", wrong)}
      {r.frame && (
        <div className="nc-tag self-start" style={{ fontSize: "1.15em" }}>
          Цап-відбувайло: {byId.get(r.frame.on)?.name}. {r.frame.fooled ? `Спрацювало, разів: ${r.frame.fooled}` : "Не спрацювало"}
        </div>
      )}
    </>
  );
}

const Arrow = () => (
  <svg viewBox="0 0 20 12" style={{ width: "1.2em" }} aria-hidden>
    <path d="M1 6h16M12 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function Read({ g, now, byId }: { g: SmsPublic; now: SmsMsg | undefined; byId: ById }) {
  const s = g.story!;
  const side = now?.side;
  const a = byId.get(now?.author ?? "");
  return (
    <>
      <div className="grid min-h-0 flex-1 grid-cols-2" style={{ gap: "1.6em" }}>
        <Window p={s.them} crowd={isCrowd(s)} on={side === "them"} talk={side === "them" && now?.kind === "text"} title={s.them.name} note={s.them.role} />
        <Window p={s.me} other={s.them} on={side === "me"} talk={side === "me" && now?.kind === "text"} title={s.me.name} note={`хотілося написати ${s.meant}`} />
      </div>
      <div className="flex flex-col justify-end" style={{ height: "9.6em", gap: ".4em" }}>
        {now && (
          <motion.div key={now.n} {...phaseIn} className="nc-bubble" data-side={now.side} data-kind={now.kind} style={{ alignSelf: now.side === "me" ? "flex-end" : "flex-start", maxWidth: "100%", padding: ".6em 1em", fontSize: "1.45em" }}>
            {now.text}
          </motion.div>
        )}
        <div className="nc-soft flex items-center" style={{ height: "1.8em", gap: ".4em", fontSize: "1.1em", justifyContent: side === "me" ? "flex-end" : "flex-start" }}>
          {a && (
            <>
              <Face p={a} em={1.6} />
              {a.name}
            </>
          )}
        </div>
      </div>
    </>
  );
}

const ASIDE: Record<Exclude<SmsMsg["kind"], "text">, string> = { photo: "Фото", voice: "Голосове", geo: "Геолокація", pay: "Переказ", call: "Дзвінок", deleted: "", file: "Файл" };

/**
 * Скільки повідомлень уже показано під час читання. Титри йдуть за голосом: кожне з'являється, щойно
 * ведучий його почав. Голосу нема або він відстав — рахуємо за часом сервера.
 */
function useReading(g: SmsPublic) {
  const [n, setN] = useState(0);
  const on = g.phase === "read";
  useEffect(() => {
    if (!on || !g.timer) return;
    const { messages: list, story, lineAt } = g;
    const start = Date.now() - (g.serverNow - (g.timer.endsAt - g.timer.duration));
    let heard = 0;
    let voiced = false;
    setN(0);
    const same = story!.me.g === story!.them.g;
    const style: Record<SmsMsg["side"], SpeechStyle> = {
      me: { pitch: story!.me.g === "f" ? 1.25 : 1, rate: 1.05, gender: story!.me.g },
      them: { pitch: (story!.them.g === "f" ? 1.15 : 0.85) - (same ? 0.25 : 0), rate: 0.94, gender: story!.them.g },
    };
    once(`sms-read-${g.chat}-${g.timer.endsAt - g.timer.duration}`, () => {
      sfx.drumroll();
      list.forEach((m, i) => {
        const text = m.kind === "text" ? m.text : `${ASIDE[m.kind]}. ${m.text.replace(/\.(docx|pdf)$/, "").replaceAll("_", " ")}`;
        speak(/[.!?…]$/.test(text) ? text : `${text}.`, {
          queue: i > 0,
          wait: 120_000,
          style: m.kind === "text" ? style[m.side] : undefined,
          onStart: () => {
            voiced = true;
            heard = i + 1;
          },
        });
      });
    });
    const t = setInterval(() => {
      const ms = Date.now() - start;
      const byTime = lineAt.filter((x) => ms >= x).length;
      // Голос є: чекаємо на нього, але не довше ніж 12 с на повідомлення
      const late = lineAt.filter((x) => ms >= x + 12_000).length;
      setN((v) => Math.max(v, voiced ? Math.max(heard, late) : ms < (lineAt[0] ?? 0) + 900 ? 0 : byTime));
    }, 120);
    return () => clearInterval(t);
  }, [on, g.chat]); // eslint-disable-line react-hooks/exhaustive-deps
  return n;
}

function useSounds(g: SmsPublic | null) {
  const prev = useRef<SmsPublic | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = g;
    if (!g || !p || g.phase === "read") return;
    if (g.messages.length > p.messages.length) sfx.ding();
    if (g.phase !== p.phase) {
      if (g.phase === "brief") sfx.sneaky();
      if (g.phase === "reveal" && g.reveal?.author) {
        sfx.surprise();
        if (!g.reveal.guesses.some((x) => x.on === g.reveal!.author)) burst({ x: 0.6, y: 0.4, power: 0.6 });
      }
    }
  }, [g]);
}
