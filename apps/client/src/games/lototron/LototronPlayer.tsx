import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, LT, LT_COLORS, LT_EVENTS, LT_PARTS, LT_SPOTS, ltBalls, ltSlotX, type LtAction, type LtPrivate, type LtPublic } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { BoardSvg, INK, LT_CROP, PartArt } from "./Board";
import { Fist } from "./LototronHost";

const num = (n: number) => String(n).replace("-", "−");

export function LototronPlayer({ room, state, players, me, priv }: PlayerGameProps<LtPrivate>) {
  const g = useGamePublic<LtPublic>(state);
  useWakeLock();
  const hits = priv?.hits ?? 0;
  const seen = useRef(hits);
  useEffect(() => {
    if (hits > seen.current) buzz(25);
    seen.current = hits;
  }, [hits]);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv || priv.seat < 0) return <Watch room={room} emoji="👀" title="Дивись на екран" text="Автомат уже запущено. Наступна гра — твоя!" />;
  const send = (a: LtAction) => {
    buzz(12);
    room.send(GameMsg.Action, a);
  };
  if (g.phase === "build") return <Build g={g} priv={priv} send={send} />;
  if (g.phase === "drop") return <Drop g={g} priv={priv} meId={me.id} send={send} />;
  if (g.phase === "roundEnd") return <Result g={g} meId={me.id} room={room} />;
  return <Wait g={g} priv={priv} />;
}

/** Мій колір і скільки кульок */
function MyBalls({ seat, n }: { seat: number; n: number }) {
  return (
    <span className="inline-flex gap-1 align-middle" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="inline-block h-5 w-5 rounded-full border-[3px] border-ink" style={{ background: LT_COLORS[seat] }} />
      ))}
    </span>
  );
}

function Wait({ g, priv }: { g: LtPublic; priv: LtPrivate }) {
  const e = g.event ? LT_EVENTS[g.event] : null;
  const flew = g.phase === "reveal" ? g.bumped.find((b) => b.seat === priv.seat) : null;
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center" data-testid="lt-wait">
      <div className="sticker w-full max-w-sm overflow-hidden !p-0">
        <BoardSvg pockets={g.pockets} parts={g.parts} small calm />
      </div>
      {g.phase === "reveal" ? (
        <p className="max-w-sm font-display text-2xl leading-tight font-black">{flew ? (flew.to === null ? "Місце зайняли, і твоя деталь випала з автомата" : "Місце зайняли, і твоя деталь відлетіла вбік") : "Деталі на місцях. Дивись на екран!"}</p>
      ) : (
        <>
          <div>
            <div className="font-display text-2xl leading-tight font-black">Твої кульки</div>
            <MyBalls seat={priv.seat} n={ltBalls(g.seats.length) + (g.event === "rain" ? 2 : 0)} />
          </div>
          {e ? (
            <div className="sticker-sm w-full max-w-sm bg-grape px-4 py-2 text-cream">
              <div className="font-display text-xl font-black">{e.title}</div>
              <div className="text-base leading-snug font-bold">{e.text}</div>
            </div>
          ) : (
            <p className="max-w-sm text-lg leading-snug font-bold text-cream/80">Зараз потай поставиш на поле деталь і обереш жолоб, звідки сипати.</p>
          )}
        </>
      )}
    </div>
  );
}

function Build({ g, priv, send }: { g: LtPublic; priv: LtPrivate; send: (a: LtAction) => void }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  const [sel, setSel] = useState<string | null>(null);
  const free = priv.hand.find((c) => !priv.placed.some((p) => p.card === c.id));
  const card = priv.hand.find((c) => c.id === sel) ?? (priv.placed.length < priv.picks ? free : priv.hand.find((c) => c.id === priv.placed[0]?.card));
  const mine = LT_COLORS[priv.seat];
  const full = priv.placed.length === priv.picks;
  const over = priv.placed.some((p) => g.parts.some((q) => q.spot === p.spot));
  const put = (spot: number) => {
    if (priv.ready || !card) return;
    send({ t: "put", card: card.id, spot });
    // Дві деталі: після першої рука вже тримає другу
    if (priv.picks > 1 && !priv.placed.some((p) => p.card === card.id)) setSel(null);
  };
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col gap-2" data-testid="lt-build">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-lg leading-tight font-black">{priv.ready ? "Чекаємо на решту" : "Обери жолоб і місце"}</span>
        {active && <b className="font-display text-2xl tabular-nums">{seconds}</b>}
      </div>
      <div className={`relative shrink-0 ${priv.ready ? "opacity-70" : ""}`} style={{ ["--mine" as string]: mine }}>
        <div className="relative h-11">
          {Array.from({ length: LT.slots }, (_, i) => (
            <button
              key={i}
              type="button"
              disabled={priv.ready}
              data-testid={`lt-slot-${i}`}
              aria-label={`Жолоб ${i + 1}`}
              className="lt-chute absolute top-0 grid h-10 -translate-x-1/2 place-items-center"
              data-on={priv.slot === i}
              style={{ left: `${(ltSlotX(i) / LT.w) * 100}%`, width: "11.6%" }}
              onClick={() => send({ t: "slot", slot: i })}
            >
              <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden>
                {priv.slot === i ? <circle cx="10" cy="10" r="7" fill="#fff" stroke={INK} strokeWidth="3" /> : <path d="M4 7l6 7 6-7" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />}
              </svg>
            </button>
          ))}
        </div>
        <div className="overflow-hidden rounded-xl border-[3px] border-ink" style={{ aspectRatio: `${LT.w}/${LT.h - LT_CROP}` }}>
          <BoardSvg pockets={g.pockets} parts={g.parts.filter((p) => !priv.placed.some((q) => q.spot === p.spot))} small calm>
            {LT_SPOTS.map(([x, y], i) => {
              const at = priv.placed.find((p) => p.spot === i);
              const c = at && priv.hand.find((h) => h.id === at.card);
              return (
                <g key={i}>
                  {c ? (
                    <g transform={`translate(${x} ${y}) scale(1.35)`}>
                      <circle r={42} fill="none" stroke="#fff" strokeWidth={7} />
                      <PartArt kind={c.kind} dir={c.dir} color={mine} />
                    </g>
                  ) : (
                    !priv.ready && !g.parts.some((p) => p.spot === i) && <circle className="lt-pick" cx={x} cy={y} r={30} fill="#fff" stroke={INK} strokeWidth={5} strokeDasharray="12 9" />
                  )}
                  <rect data-testid={`lt-spot-${i}`} x={x - 98} y={y - 64} width={196} height={128} fill="transparent" onClick={() => put(i)} />
                </g>
              );
            })}
          </BoardSvg>
        </div>
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${priv.hand.length}, minmax(0, 1fr))` }}>
        {priv.hand.map((c) => (
          <button key={c.id} type="button" disabled={priv.ready} className="lt-card flex flex-col items-center px-1 pt-1 pb-1.5" data-testid="lt-card" data-on={!priv.ready && c.id === card?.id} data-placed={priv.placed.some((p) => p.card === c.id)} onClick={() => setSel(c.id)}>
            <svg viewBox="-48 -42 96 84" className="h-11 w-13" aria-hidden>
              <PartArt kind={c.kind} dir={c.dir} color={mine} />
            </svg>
            <span className={`leading-tight font-black ${priv.hand.length > 3 ? "text-[11px] tracking-tight" : "text-sm"}`}>{LT_PARTS[c.kind].title}</span>
          </button>
        ))}
      </div>
      <p className="min-h-10 text-center text-base leading-tight font-bold text-cream/85" data-testid="lt-hint">
        {over && !priv.ready ? "Стара деталь звідти вилетить" : card ? `${LT_PARTS[card.kind].text}${card.kind === "fan" ? (card.dir > 0 ? ": праворуч" : ": ліворуч") : ""}` : ""}
      </p>
      <button type="button" data-testid="lt-ready" disabled={!full && !priv.ready} className={`${priv.ready ? "btn-secondary" : "btn-primary"} font-display mt-auto w-full py-3 text-xl`} onClick={() => send({ t: priv.ready ? "edit" : "ready" })}>
        {priv.ready ? "Переставити" : full ? "Готово" : priv.picks > 1 ? `Постав деталі: ${priv.placed.length} з ${priv.picks}` : "Торкнися поля"}
      </button>
    </div>
  );
}

function Drop({ g, priv, meId, send }: { g: LtPublic; priv: LtPrivate; meId: string; send: (a: LtAction) => void }) {
  const score = g.scores[meId] ?? 0;
  const place = 1 + Object.values(g.scores).filter((s) => s > score).length;
  const mine = LT_COLORS[priv.seat];
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col items-center gap-4 text-center" data-testid="lt-drop">
      <div className="sticker flex w-full items-center justify-between gap-3 bg-night-2 px-5 py-3" style={{ borderColor: mine }}>
        <span className="text-left text-lg leading-tight font-bold">
          За цей залп
          <br />
          {place}-е місце
        </span>
        <span className="font-display text-4xl font-black tabular-nums" data-testid="lt-score">
          {num(score)}
        </span>
      </div>
      {priv.canNudge ? (
        <>
          <p className="text-lg leading-snug font-bold">Гупнути можна раз за залп. Твої кульки відлетять найдалі, чужим теж дістанеться.</p>
          <div className="grid min-h-0 w-full flex-1 grid-cols-2 gap-3 pb-2">
            {([-1, 1] as const).map((dir) => (
              <button key={dir} type="button" data-testid={dir < 0 ? "lt-nudge-l" : "lt-nudge-r"} className="lt-fist sticker flex flex-col items-center justify-center gap-3 text-ink" style={{ background: mine }} onPointerDown={() => (buzz([60, 30, 90]), send({ t: "nudge", dir }))}>
                <svg viewBox="-50 -40 100 80" className="h-20 w-24" aria-hidden>
                  <path d="M34 0L-8 -32V-13H-36V13H-8V32z" transform={dir < 0 ? "scale(-1 1)" : undefined} fill="#fff" stroke={INK} strokeWidth={7} strokeLinejoin="round" />
                </svg>
                <span className="font-display text-lg leading-tight font-black">{dir < 0 ? "Ліворуч" : "Праворуч"}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <Fist color={mine} size={130} />
          <div className="font-display text-2xl leading-tight font-black">Кулак відпочиває</div>
          <p className="text-lg font-bold text-cream/80">Далі все вирішать кілочки. Дивись на екран!</p>
        </div>
      )}
    </div>
  );
}

function Result({ g, meId, room }: { g: LtPublic; meId: string; room: Room }) {
  const row = g.result?.find((r) => r.id === meId);
  if (!row) return null;
  return <Watch room={room} emoji={row.points ? (row.place === 1 ? "🏆" : "🎰") : "🕳️"} title={row.points ? (row.place === 1 ? "Залп твій!" : `${row.place}-е місце`) : "Автомат усе з'їв"} text={row.points ? `+${row.points}${g.multiplier > 1 ? ", уже подвоєно" : ""}` : `Вийшло ${num(row.score)}, рахуємо як нуль`} />;
}
