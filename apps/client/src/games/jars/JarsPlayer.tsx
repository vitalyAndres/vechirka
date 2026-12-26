import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, GRAN_MOODS, JAR, JAR_KINDS, JAR_TASTES, JARS, jarName, jarWild, type JarAction, type JarPrivate, type JarPublic, type JarTaste } from "@vechirka/shared";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { Clock } from "./Clock";
import { Fruit, GranHead, Jar, WrappedJar } from "./JarArt";
import "./jars.css";

type Name = (id: string | null) => string;

export function JarsPlayer({ room, state, players, me, priv }: PlayerGameProps<JarPrivate>) {
  useWakeLock();
  const g = useGamePublic<JarPublic>(state);
  const step = priv?.step ?? null;
  useEffect(() => {
    if (step === "shout" || step === "catch") buzz([60, 40, 60, 40, 120]);
    else if (step && step !== "drawn") buzz([30, 40, 60]);
  }, [step, g?.turn]);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const seat = g.seats.find((s) => s.id === me.id);
  if (!priv || !seat) return <div className="zk zk-ph" />;
  const name: Name = (id) => players.find((p) => p.id === id)?.name ?? "?";
  const send = (a: JarAction) => {
    buzz(15);
    room.send(GameMsg.Action, a);
  };

  if (g.phase === "intro")
    return (
      <div className="zk zk-ph items-center justify-center text-center" data-testid="jars-phone">
        <div className="flex h-32 justify-center">
          {[0, 1, 2].map((k) => (
            <WrappedJar key={k} tint={k} className="-mx-2 h-full" />
          ))}
        </div>
        <h2 className="text-2xl">Твоя полиця буде тут</h2>
        <p className="max-w-[30ch] text-base leading-snug">На телефоні видно твої банки, на ТВ вони загорнуті в газету. Лишиться одна — одразу тисни «Остання!»</p>
      </div>
    );
  if (g.phase === "round") return <Result g={g} me={me} name={name} room={room} />;
  if (g.phase === "shout" && g.shout)
    return (
      <div className="zk zk-ph" data-testid="jars-phone" data-step={step ?? ""}>
        {step === "shout" ? (
          <button className="zk-btn zk-btn-hot zk-big" onClick={() => send({ t: "shout" })} data-testid="jars-shout">
            Остання!
            <span className="font-sans text-lg font-bold">Тисни, поки не спіймали</span>
          </button>
        ) : (
          <button className={`zk-btn zk-big ${step === "catch" ? "zk-btn-hot" : "opacity-60"}`} disabled={step !== "catch"} onClick={() => send({ t: "catch" })} data-testid="jars-catch">
            <span className="max-w-full truncate px-3 text-3xl">{name(g.shout.id)}</span>
            {step === "catch" ? "Спіймати!" : "Мовчить?"}
            <span className="font-sans text-lg font-bold">Остання банка на полиці</span>
          </button>
        )}
      </div>
    );
  return <Shelf key={g.round} g={g} priv={priv} me={me} name={name} send={send} />;
}

function Timer({ g }: { g: JarPublic }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  return active ? <Clock g={g} seconds={seconds} /> : null;
}

/** Що написати вгорі */
function heading(g: JarPublic, priv: JarPrivate, me: PlayerView, name: Name): [string, string] {
  const t = JAR_TASTES[g.taste];
  const top = JARS[g.top!];
  const fits = `${t.title[0].toUpperCase()}${t.title.slice(1)}${typeof top.n === "number" ? ` або ${top.n}` : top.taste === null ? "" : ` або «${JAR_KINDS[top.n].title}»`}`;
  if (g.phase === "gran" && g.gran) return [GRAN_MOODS[g.gran.mood].title, "Бабуся зайшла. Дивись на ТВ"];
  if (g.phase === "deal") return ["Твої банки", g.round > 1 ? "Другий раунд, бали подвійні" : "Спекайся їх першим"];
  switch (priv.step) {
    case "move":
      return priv.can.length ? ["Твій хід", fits] : ["Схожої нема", "Бери банку з комори"];
    case "answer":
      return [`Тобі несуть: ${g.owed}`, priv.can.length ? "Перекинь далі або бери" : "Відбити нічим"];
    case "drawn":
      return ["Пасує!", "Став одразу або лиши собі"];
    default: {
      const e = g.event;
      if (priv.jump.length) return ["Така сама!", "Лізь без черги, поки не пізно"];
      if (!g.timer && e?.by === me.id && e.kind === "caught") return [`${name(e.to)} ловить тебе`, `Штраф, банок: ${e.count}`];
      if (!g.timer && e?.by === me.id && e.kind === "take") return [e.count > 1 ? `Береш банок: ${e.count}` : "Береш банку", fits];
      if (!g.timer && e?.to === me.id && e.jar !== null && JARS[e.jar].n === "skip") return ["Кришка!", "Цей хід минає без тебе"];
      return [`Ходить ${name(g.turn)}`, fits];
    }
  }
}

function Shelf({ g, priv, me, name, send }: { g: JarPublic; priv: JarPrivate; me: PlayerView; name: Name; send: (a: JarAction) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState({ c: 4, w: 70 });
  /** Банка без смаку, що чекає на вибір */
  const [wild, setWild] = useState<number | null>(null);
  const n = priv.hand.length;
  const mine = priv.step === "move" || priv.step === "answer" || priv.step === "drawn";
  useEffect(() => {
    if (!mine || (wild !== null && !priv.can.includes(wild))) setWild(null);
  }, [mine, wild, priv.can]);
  // Розмір банки — найбільший, з яким уся полиця вміщається без гортання
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const [W, H] = [el.clientWidth, el.clientHeight];
      let best = { c: 10, w: 26 };
      for (let c = 3; c <= 10; c++) {
        const rows = Math.ceil(n / c);
        const w = Math.min(104, (W - (c - 1) * 5) / c, (H - 10 - (rows - 1) * 5) / rows / 1.3);
        if (w > best.w) best = { c, w };
      }
      setGrid({ c: best.c, w: Math.floor(best.w) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [n]);
  const t = JAR_TASTES[g.taste];
  const [title, sub] = heading(g, priv, me, name);
  const tap = (c: number) => (jarWild(c) && n > 1 ? setWild(c) : send({ t: "play", jar: c }));
  return (
    <div className="zk zk-ph" style={{ "--taste-light": t.light } as CSSProperties} data-testid="jars-phone" data-step={priv.step ?? ""}>
      <div className="zk-head" data-mine={mine}>
        {g.phase === "gran" ? (
          <svg viewBox="0 0 300 300" className="h-[70px] shrink-0" aria-hidden>
            <GranHead mood={g.gran?.mood === "hurry" || g.gran?.mood === "share" ? "stern" : "happy"} />
          </svg>
        ) : (
          g.top !== null && <Jar jar={g.top} className="h-[72px] shrink-0" tag={JARS[g.top].taste === null ? g.taste : null} />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-xl">{title}</h2>
          <p className="text-base leading-snug font-bold">{sub}</p>
        </div>
        {mine && <Timer g={g} />}
      </div>
      {wild !== null ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2" data-testid="jars-tastes">
          <h2 className="text-center text-xl">{JAR_KINDS[JARS[wild].n as "mix"].title}: який смак замовиш?</h2>
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-2.5">
            {JAR_TASTES.map((x, i) => (
              <button
                key={x.id}
                className="zk-btn flex min-h-0 flex-col items-center justify-center gap-1 text-lg"
                style={{ background: x.light }}
                onClick={() => {
                  send({ t: "play", jar: wild, taste: i as JarTaste });
                  setWild(null);
                }}
              >
                <Fruit taste={i as JarTaste} className="min-h-0 w-16 shrink" />
                {x.title}
                <span className="text-sm opacity-75">у тебе: {priv.hand.filter((c) => JARS[c].taste === i).length}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div ref={box} className="flex min-h-0 flex-1 flex-col justify-center overflow-hidden">
          <div className="zk-hand" style={{ gridTemplateColumns: `repeat(${Math.min(grid.c, n)}, ${grid.w}px)` }} data-testid="jars-hand">
            {priv.hand.map((c) => {
              const jump = priv.jump.includes(c);
              return (
                <button key={c} data-can={mine ? priv.can.includes(c) : undefined} data-jump={jump || undefined} disabled={!jump && !(mine && priv.can.includes(c))} onClick={() => tap(c)} aria-label={jarName(c)}>
                  <Jar jar={c} />
                </button>
              );
            })}
          </div>
        </div>
      )}
      <button
        className="zk-btn shrink-0 py-2.5 text-lg"
        style={{ visibility: mine ? "visible" : "hidden" }}
        onClick={() => (wild !== null ? setWild(null) : send({ t: priv.step === "drawn" ? "keep" : "take" }))}
        data-testid={wild !== null ? "jars-back" : "jars-take"}
      >
        {wild !== null ? "Інша банка" : priv.step === "drawn" ? "Лишити собі" : priv.step === "answer" ? `Узяти ${g.owed}` : "Узяти банку"}
      </button>
    </div>
  );
}

function Result({ g, me, name, room }: { g: JarPublic; me: PlayerView; name: Name; room: Room }) {
  const mine = g.board.find((b) => b.id === me.id);
  const win = mine?.left === 0;
  useEffect(() => {
    if (win) buzz([60, 40, 60, 40, 200]);
  }, [win]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="zk zk-ph items-center justify-center text-center" data-testid="jars-phone">
        <svg viewBox="0 0 300 300" className="h-36" aria-hidden>
          <GranHead mood={win ? "happy" : "stern"} />
        </svg>
        <h2 className="text-3xl text-[var(--hot)]">{win ? "Полиця порожня!" : `Лишилось банок: ${mine?.left ?? 0}`}</h2>
        <p className="max-w-[28ch] text-lg leading-snug">{win ? "Бабуся пишається. І вже миє нові банки" : g.board[0]?.left === 0 ? `Першою спорожніла полиця, де хазяйнує ${name(g.board[0].id)}` : "Бабуся зачиняє комору"}</p>
        <b className="text-4xl">+{mine?.points ?? 0}</b>
        {g.round < JAR.top.length && <p className="text-base">Далі бали подвійні</p>}
      </div>
      <ReactionBar room={room} />
    </div>
  );
}
