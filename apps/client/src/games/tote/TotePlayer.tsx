import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, TT, TT_BOTS, TT_COOLDOWN, TT_ITEMS, ttOdds, type TtAction, type TtPrivate, type TtPublic } from "@vechirka/shared";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { BotArt, BotPic, INK, ItemPic, TT_NUM } from "./Bots";
import "./tote.css";

/** Мапу витягнуто вгору, щоб палець не промахувався */
const MAP = 1.45;

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

export function TotePlayer({ room, state, players, me, priv }: PlayerGameProps<TtPrivate>) {
  const g = useGamePublic<TtPublic>(state);
  useWakeLock();
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv || priv.seat < 0) return <Watch room={room} emoji="👀" title="Дивись на екран" text="Каса вже працює. Наступна гра — твоя!" />;
  const send = (a: TtAction) => {
    buzz(12);
    room.send(GameMsg.Action, a);
  };
  if (g.phase === "bet") return <Bet key={g.round} g={g} priv={priv} send={send} />;
  if (g.phase === "ready" || g.phase === "fight") return <Fight g={g} priv={priv} send={send} />;
  if (g.phase === "roundEnd") return <Result g={g} meId={me.id} room={room} />;
  return <Pocket g={g} priv={priv} />;
}

const Num = ({ i, size = 14 }: { i: number; size?: number }) => (
  <span className="tt-num" style={{ background: TT_NUM[i], fontSize: size }}>
    {i + 1}
  </span>
);

/** До ставок: що лежить за пазухою */
function Pocket({ g, priv }: { g: TtPublic; priv: TtPrivate }) {
  return (
    <div className="tt tt-ph justify-center text-center" data-testid="tt-pocket">
      <h2 className="text-2xl leading-tight">{g.phase === "intro" ? "Боротися будеш не ти" : "У тебе за пазухою"}</h2>
      {g.phase === "intro" ? (
        <p className="tt-sub mx-auto max-w-[30ch] text-lg">Роботи впораються самі. Твоя справа — вдало поставити й непомітно допомогти.</p>
      ) : (
        <ul className="flex flex-col gap-1.5 text-left">
          {priv.hand.map((c) => (
            <li key={c.id} className="tt-item flex items-center gap-3 px-3 py-1.5">
              <ItemPic kind={c.kind} className={`shrink-0 ${priv.hand.length > 3 ? "h-9 w-11" : "h-12 w-14"}`} />
              <span className="min-w-0 leading-tight">
                <span className="block text-base">{TT_ITEMS[c.kind].title}</span>
                <span className="tt-sub text-sm">{TT_ITEMS[c.kind].text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Bet({ g, priv, send }: { g: TtPublic; priv: TtPrivate; send: (a: TtAction) => void }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  // Свій стан, щоб швидкі дотики не чекали відповіді сервера
  const [bets, setBets] = useState(priv.bets);
  const left = TT.tickets - sum(bets);
  const put = (i: number, d: 1 | -1) => {
    if (priv.ready || (d > 0 && !left) || (d < 0 && !bets[i])) return;
    const next = bets.map((n, k) => (k === i ? n + d : n));
    setBets(next);
    send({ t: "bet", bets: next });
  };
  return (
    <div className="tt tt-ph" data-testid="tt-bet">
      <div className="flex items-center justify-between leading-tight">
        <span className="text-lg">{priv.ready ? "Квитки здано" : left ? `Квитків лишилось: ${left}` : "Усі квитки при ділі"}</span>
        {active && <b className="text-2xl tabular-nums">{seconds}</b>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1.5">
        {g.fighters.map((f, i) => (
          <div key={f.bot} className="tt-card flex min-h-[64px] flex-1 items-center gap-1.5 !border-[3px] px-1.5 text-[16px]" style={{ maxHeight: 104, opacity: priv.ready && !bets[i] ? 0.55 : 1 }}>
            <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 self-stretch text-left" disabled={priv.ready} onClick={() => put(i, 1)} data-testid={`tt-bot-${i}`}>
              <span className="relative shrink-0">
                <BotPic bot={f.bot} className="h-[56px] w-[58px]" />
                <span className="absolute -top-1 -left-0.5 leading-none">
                  <Num i={i} size={10} />
                </span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[12px] leading-tight tracking-tight">{TT_BOTS[f.bot].name}</span>
                <span className="block text-2xl leading-tight tabular-nums">{ttOdds(f.odds)}</span>
              </span>
            </button>
            <button type="button" aria-label="Забрати квиток" className="tt-btn grid h-11 w-9 place-items-center text-2xl leading-none" disabled={priv.ready || !bets[i]} onClick={() => put(i, -1)}>
              −
            </button>
            <b className="w-6 text-center text-2xl tabular-nums">{bets[i]}</b>
            <button type="button" aria-label="Додати квиток" className="tt-btn grid h-11 w-9 place-items-center text-2xl leading-none" disabled={priv.ready || !left} onClick={() => put(i, 1)} data-testid={`tt-plus-${i}`}>
              +
            </button>
          </div>
        ))}
      </div>
      <p className="tt-sub min-h-5 text-center text-sm" data-testid="tt-hope">
        {sum(bets) ? `Якщо пощастить: до ${Math.round(Math.max(...bets.map((n, i) => n * TT.price * g.fighters[i].odds)) * g.multiplier)}` : "Квиток коштує 100. Друге місце повертає ставку"}
      </p>
      <button type="button" className="tt-btn py-3 text-xl" disabled={!priv.ready && left > 0} onClick={() => send({ t: priv.ready ? "edit" : "ready" })} data-testid="tt-ready">
        {priv.ready ? "Передумати" : left ? "Розклади квитки" : "Здати в касу"}
      </button>
    </div>
  );
}

function Fight({ g, priv, send }: { g: TtPublic; priv: TtPrivate; send: (a: TtAction) => void }) {
  const live = g.phase === "fight";
  const [sel, setSel] = useState<string | null>(null);
  const [mark, setMark] = useState<{ x: number; y: number; id: number } | null>(null);
  const { seconds: wait, active: cooling } = useCountdown(priv.nextAt > g.serverNow ? { endsAt: priv.nextAt, duration: TT_COOLDOWN[g.mode] } : null, g.serverNow);
  const card = priv.hand.find((c) => c.id === sel) ?? priv.hand[0];
  const can = live && !!card && !(cooling && wait > 0);
  useEffect(() => {
    if (!mark) return;
    const t = setTimeout(() => setMark(null), 1200);
    return () => clearTimeout(t);
  }, [mark]);
  const busy = useRef(0);
  const toss = (e: PointerEvent<SVGSVGElement>) => {
    if (!can || Date.now() - busy.current < 400) return;
    busy.current = Date.now();
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * TT.w;
    const y = ((e.clientY - r.top) / r.height) * TT.h;
    send({ t: "toss", card: card.id, x, y });
    setMark({ x, y, id: Date.now() });
    setSel(null);
  };
  return (
    <div className="tt tt-ph" data-testid="tt-fight">
      <div className="flex items-center justify-center gap-x-4 gap-y-1 text-base">
        <span className="tt-sub">Твої квитки:</span>
        {priv.bets.map((n, i) => n > 0 && (
          <span key={i} className="flex items-center gap-1" style={{ opacity: g.fighters[i].out ? 0.45 : 1 }}>
            <Num i={i} size={12} />
            <b>×{n}</b>
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${TT.w} ${TT.h * MAP}`} className="tt-map w-full shrink-0" style={{ aspectRatio: `${TT.w}/${TT.h * MAP}`, opacity: live ? 1 : 0.6 }} onPointerDown={toss} data-testid="tt-map">
        {g.arena === "pit" && <ellipse cx={TT.pit.x} cy={TT.pit.y * MAP} rx={TT.pit.rx} ry={TT.pit.ry * MAP} fill="#14110f" stroke="#d99a1c" strokeWidth={16} />}
        {g.arena === "wheel" && <ellipse cx={TT.wheel.x} cy={TT.wheel.y * MAP} rx={TT.wheel.r} ry={TT.wheel.r * MAP} fill="#c0a070" stroke="#8c4a3a" strokeWidth={14} />}
        {g.dots.map(([x, y], i) => {
          const f = g.fighters[i];
          if (f.out) return null;
          const mine = priv.bets[i] > 0;
          return (
            <g key={f.bot} className="tt-dot" style={{ transform: `translate(${x}px, ${y * MAP}px)` }}>
              <circle r={78} fill={mine ? "#f3e6c4" : "#f3e6c466"} stroke={TT_NUM[i]} strokeWidth={14} />
              <g transform="translate(-5 54) scale(1.02)">
                <BotArt bot={f.bot} />
              </g>
              <circle cx={62} cy={-62} r={33} fill={TT_NUM[i]} stroke={INK} strokeWidth={6} />
              <text x={62} y={-47} textAnchor="middle" fontSize={42} fontWeight={900} fill="#fff">
                {i + 1}
              </text>
            </g>
          );
        })}
        {mark && <path key={mark.id} d={`M${mark.x - 40} ${mark.y * MAP - 40}l80 80M${mark.x + 40} ${mark.y * MAP - 40}l-80 80`} stroke="#c8322b" strokeWidth={16} strokeLinecap="round" />}
      </svg>
      <p className="tt-sub min-h-10 text-center text-base" data-testid="tt-hint">
        {!live ? "Обери річ. Як почнеться бій, торкнися арени" : !card ? "Кишені порожні. Далі тільки віра" : cooling && wait > 0 ? `Озирнись, чи ніхто не бачить… ${wait}` : `${TT_ITEMS[card.kind].text}. Торкнися арени`}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {priv.hand.map((c) => (
          <button key={c.id} type="button" className="tt-item flex flex-col items-center gap-0.5 px-1 py-1.5" data-on={c === card} style={{ opacity: can || !live ? 1 : 0.6 }} onClick={() => setSel(c.id)} data-testid="tt-item">
            <ItemPic kind={c.kind} className={priv.hand.length > 3 ? "h-8 w-12" : "h-14 w-16"} />
            <span className="text-[11px] leading-tight tracking-tight">{TT_ITEMS[c.kind].title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Result({ g, meId, room }: { g: TtPublic; meId: string; room: Room }) {
  const row = g.result?.find((r) => r.id === meId);
  const w = g.fighters.findIndex((f) => f.place === 1);
  if (!row || w < 0) return null;
  const won = row.bets[w] > 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="tt-result">
    <div className="tt tt-ph items-center justify-center text-center">
      <div className="tt-card w-44 p-2">
        <BotPic bot={g.fighters[w].bot} className="w-full" />
        <div className="text-base leading-tight">{TT_BOTS[g.fighters[w].bot].name}</div>
      </div>
      <h2 className="text-2xl leading-tight">{won ? "Твій квиток грає!" : row.points ? "Ставку повернули" : "Квитки на смітник"}</h2>
      <div className="text-5xl tabular-nums" style={{ color: "var(--gold)" }}>
        {row.points ? `+${row.points}` : "0"}
      </div>
      <p className="tt-sub text-base">{won ? `Коефіцієнт ${ttOdds(g.fighters[w].odds)}` : row.points ? "Друге місце теж чогось варте" : "Наступного разу підкидай влучніше"}</p>
    </div>
      <ReactionBar room={room} />
    </div>
  );
}
