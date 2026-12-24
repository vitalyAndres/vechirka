import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, SLOB_SUITS, slobName, slobSuit, slobWord, type SlobAction, type SlobPrivate, type SlobPublic } from "@vechirka/shared";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { useWakeLock } from "../../lib/useWakeLock";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { CardBack, CardFace, Suit } from "./Card";
import "./slob.css";

export function SlobPlayer({ room, state, players, me, priv }: PlayerGameProps<SlobPrivate>) {
  useWakeLock();
  const g = useGamePublic<SlobPublic>(state);
  const mine = !!priv?.step;
  useEffect(() => {
    if (mine) buzz([30, 40, 60]);
  }, [mine, g?.turn]);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <div className="sl sl-ph" />;
  const name = (id: string | null) => players.find((p) => p.id === id)?.name ?? "?";
  const seat = g.seats.find((s) => s.id === me.id);
  const send = (a: SlobAction) => {
    buzz(15);
    room.send(GameMsg.Action, a);
  };
  if (!seat) return null;

  if (g.phase === "intro" || g.phase === "deal")
    return (
      <div className="sl sl-ph items-center justify-center text-center" data-testid="slob-phone">
        <div className="flex h-36 justify-center">
          {[0, 1].map((k) => (
            <div key={k} className="-mx-3 w-24" style={{ transform: `rotate(${k ? 8 : -8}deg)` }}>
              <CardBack />
            </div>
          ))}
        </div>
        <h2 className="text-2xl leading-tight font-black">Дві закриті чекають на фінал</h2>
        <p className="sl-sub max-w-[30ch] text-base">Навіть тобі їх видно не буде, поки руки не спорожніють. Лишитися з картами не можна: {slobWord(g.adult).toLocaleLowerCase("uk")} тут один.</p>
      </div>
    );
  if (g.phase === "loser" || seat.place !== null) return <Free g={g} me={me} name={name} room={room} place={seat.place} />;
  if (g.phase === "draw") return <Draw g={g} priv={priv} me={me} name={name} send={send} room={room} />;
  return <Hand g={g} priv={priv} me={me} name={name} send={send} />;
}

function Clock({ g }: { g: SlobPublic }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  return active ? <b className="shrink-0 text-2xl font-black tabular-nums">{seconds}</b> : null;
}

function Draw({ g, priv, me, name, send, room }: { g: SlobPublic; priv: SlobPrivate; me: PlayerView; name: (id: string | null) => string; send: (a: SlobAction) => void; room: Room }) {
  const top = (id: string) => g.seats.find((s) => s.id === id)!.stack.at(-1)!;
  const mine = g.seats.find((s) => s.id === me.id)!;
  if (priv.step === "put" && g.drawn !== null)
    return (
      <div className="sl sl-ph" data-testid="slob-phone">
        <div className="flex items-center gap-3">
          <div className="w-20 shrink-0">
            <CardFace card={g.drawn} />
          </div>
          <h2 className="min-w-0 flex-1 text-2xl leading-tight font-black">Кому підкладеш?</h2>
          <Clock g={g} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-2.5">
          {g.targets.map((id) => (
            <button key={id} className="sl-btn flex min-h-0 max-h-24 flex-1 items-center gap-3 px-3 py-1.5 text-left" onClick={() => send({ t: "put", to: id })} data-testid="slob-put">
              <span className="w-11 shrink-0">
                <CardFace card={top(id)} />
              </span>
              <span className="min-w-0 flex-1 truncate text-xl">{id === me.id ? "Собі" : name(id)}</span>
              <span className="text-sm opacity-70">карт: {g.seats.find((s) => s.id === id)!.stack.length}</span>
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
    <div className="sl sl-ph items-center text-center" data-testid="slob-phone">
      {priv.step === "pull" ? (
        <button className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-3" onClick={() => send({ t: "pull" })} data-testid="slob-pull">
          <span className="block w-36 drop-shadow-[0_6px_0_#231a1c]">
            <CardBack />
          </span>
          <span className="sl-btn sl-btn-hot px-8 py-3 text-2xl">Тягни карту</span>
        </button>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2">
          {g.drawn !== null && (
            <div className="w-24">
              <CardFace card={g.drawn} />
            </div>
          )}
          <h2 className="text-2xl leading-tight font-black">{g.turn === me.id ? "Твоя карта лягає" : `Ходить ${name(g.turn)}`}</h2>
        </div>
      )}
      <div className="flex w-full items-center gap-3 rounded-xl bg-[#1f3b36] p-2 text-left">
        <div className="w-10 shrink-0">
          <CardFace card={mine.stack.at(-1)!} />
        </div>
        <p className="sl-sub min-w-0 flex-1 text-sm">
          У твоїй стопці карт: <b>{mine.stack.length}</b>. У колоді лишилось: <b>{g.stock}</b>
        </p>
      </div>
    </div>
      {!priv.step && <ReactionBar room={room} />}
    </div>
  );
}

function Hand({ g, priv, me, name, send }: { g: SlobPublic; priv: SlobPrivate; me: PlayerView; name: (id: string | null) => string; send: (a: SlobAction) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(4);
  const [w, setW] = useState(70);
  const n = priv.hand.length;
  // Розмір карти — найбільший, з яким уся рука вміщається без гортання
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => {
      const [W, H] = [el.clientWidth, el.clientHeight];
      let best = { c: 8, w: 30 };
      for (let c = 3; c <= 9; c++) {
        const rows = Math.ceil(n / c);
        const cw = Math.min(104, (W - (c - 1) * 6) / c, ((H - 8 - (rows - 1) * 6) / rows / 140) * 100);
        if (cw > best.w) best = { c, w: cw };
      }
      setCols(best.c);
      setW(Math.floor(best.w));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [n]);
  const top = g.pile.at(-1);
  const mine = priv.step === "lead" || priv.step === "beat";
  const title =
    g.phase === "trump"
      ? g.trump === null
        ? "Без козирів"
        : `Козир: ${SLOB_SUITS[g.trump].title}`
      : priv.step === "lead"
        ? "Заходь із будь-якої"
        : priv.step === "beat"
          ? priv.can.length
            ? priv.forced
              ? "Крий, забрати вже не можна"
              : "Крий або забирай"
            : "Крити нічим"
          : g.swept
            ? "Бито!"
            : g.turn === me.id
              ? "Твій хід"
              : `Ходить ${name(g.turn)}`;
  return (
    <div className="sl sl-ph" data-testid="slob-phone" data-step={priv.step ?? ""}>
      <div className={`flex min-h-[84px] items-center gap-3 rounded-xl p-2 ${mine ? "bg-[var(--hot)] text-[var(--ink)]" : "bg-[#1f3b36]"}`}>
        {top ? (
          <div className="w-12 shrink-0">
            <CardFace card={top.card} />
          </div>
        ) : (
          g.trump !== null && <Suit suit={g.trump} className="h-12 w-11 shrink-0 rounded bg-[var(--paper)] p-1.5" />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-black text-balance">{title}</h2>
          <p className="sl-sub text-sm">
            {top && mine ? `На столі ${slobName(top.card)}. ` : ""}
            {g.trump === null ? "Козирів нема" : top && mine && slobSuit(top.card) === 0 ? "Козир піку не бере" : `Козир ${SLOB_SUITS[g.trump].sign}`}
          </p>
        </div>
        {mine && <Clock g={g} />}
      </div>
      <div ref={box} className="flex min-h-0 flex-1 flex-col justify-center overflow-hidden pt-1">
        <div className="sl-hand" style={{ gridTemplateColumns: `repeat(${Math.min(cols, n)}, ${w}px)` }} data-testid="slob-hand">
          {priv.hand.map((c) => (
            <button key={c} data-can={mine ? priv.can.includes(c) : undefined} disabled={!mine || !priv.can.includes(c)} onClick={() => send({ t: "play", card: c })} aria-label={slobName(c)}>
              <CardFace card={c} />
            </button>
          ))}
        </div>
      </div>
      <button className="sl-btn shrink-0 py-3 text-lg" style={{ visibility: priv.step === "beat" ? "visible" : "hidden" }} disabled={priv.forced} onClick={() => send({ t: "take" })} data-testid="slob-take">
        Забрати {top ? slobName(top.card) : ""}
      </button>
    </div>
  );
}

function Free({ g, me, name, room, place }: { g: SlobPublic; me: PlayerView; name: (id: string | null) => string; room: Room; place: number | null }) {
  const lost = g.loser === me.id;
  useEffect(() => {
    if (lost) buzz([200, 80, 300]);
  }, [lost]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="sl sl-ph items-center justify-center text-center" data-testid="slob-phone">
        {lost ? (
          <>
            <p className="sl-sub text-lg">Карти лишились у тебе. Вітаємо, ти</p>
            <h2 className="text-4xl leading-none font-black text-[var(--hot)]">{slobWord(g.adult)}</h2>
          </>
        ) : (
          <>
            <h2 className="text-4xl leading-none font-black text-[var(--hot)]">{place === 1 ? "Перше місце!" : `${place} місце`}</h2>
            <p className="sl-sub max-w-[28ch] text-lg">{g.phase === "loser" ? `Звання дістає ${name(g.loser)}` : "Карт більше нема. Сиди, дивись, як мучаться інші"}</p>
          </>
        )}
      </div>
      <ReactionBar room={room} />
    </div>
  );
}
