import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, GameMsg, WG_TRAIN, WG_LAMPS, WG_LAMP_NAMES, WG_TEA, WG_THINGS, WG_TRIALS, type WgAction, type WgMine, type WgPrivate, type WgPublic, type WgStroke } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Figure, Hand, Lantern, Thing } from "./Figure";
import { letter } from "./WagonHost";
import "./wagon.css";

type Act = (a: WgAction) => void;
type ById = Map<string, PlayerView>;
type Mine<K extends WgMine["kind"]> = Extract<WgMine, { kind: K }>;

export function WagonPlayer({ room, state, players, me, priv }: PlayerGameProps<WgPrivate>) {
  const g = useGamePublic<WgPublic>(state);
  useWakeLock();
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!g.order.includes(me.id)) return <Watch room={room} emoji="🚂" title="Дивись на екран" text="Цей потяг уже рушив. Наступного разу квиток буде!" />;
  const act: Act = (a) => room.send(GameMsg.Action, a);
  const byId = new Map(players.map((p) => [p.id, p]));
  const ghost = !g.alive[me.id] && !g.who.includes(me.id);
  return (
    <div className={`wg-ph ${ghost ? "wg-ph-ghost" : ""}`} data-testid="wg-phone" data-phase={g.phase}>
      {priv && <Body key={`${g.station}-${g.run?.wave ?? 0}`} room={room} g={g} me={me} priv={priv} act={act} byId={byId} ghost={ghost} />}
    </div>
  );
}

interface P {
  room: Room;
  g: WgPublic;
  me: PlayerView;
  priv: WgPrivate;
  act: Act;
  byId: ById;
  ghost: boolean;
}

function Body(p: P) {
  const { g, me, priv, ghost } = p;
  const n = g.order.indexOf(me.id);
  const color = AVATARS[me.avatar]?.color ?? "#d8733f";
  const inTrial = g.who.includes(me.id);
  switch (g.phase) {
    case "intro":
      return (
        <div className="wg-mid">
          <Figure n={n} color={color} height="min(42dvh, 22rem)" />
          <h2>Твій квиток. Поки що</h2>
          <p className="wg-note">Відповідай тут, дивись на ТВ. Себе впізнаєш за кольором пальта</p>
        </div>
      );
    case "ask":
      return <Ask {...p} />;
    case "reveal": {
      const right = g.question!.picks[me.id] === g.question!.correct;
      return (
        <State n={n} color={color} ghost={ghost} fear={inTrial} title={inTrial ? (right ? "Все одно йдеш" : "Не вгадано") : right ? "Правильно" : "Мимо, але тобі вже байдуже"} pts={g.gained[me.id]}>
          {inTrial ? "Провідниця вже встала" : ghost ? "Дивись, хто піде в сусідній вагон" : "Цього разу лишаєшся в купе"}
        </State>
      );
    }
    case "brief":
      if (!g.trial) return <State n={n} color={color} ghost={ghost} fear title="До локомотива!">{ghost ? "Кожна правильна річ — крок уперед. Наздожени живого й забери квиток" : "Чотири речі, дві купи. Одна помилка нічого не коштує, решта — кроки"}</State>;
      if (!inTrial) return <Bystander {...p} />;
      return (
        <div className="wg-mid">
          <Lantern height="min(26dvh, 13rem)" />
          <h2>Тебе кличуть: {WG_TRIALS[g.trial.kind].title}</h2>
          <p className="wg-note">{WG_TRIALS[g.trial.kind].tip}</p>
        </div>
      );
    case "trial":
      return inTrial && priv.me ? <Trial {...p} mine={priv.me} /> : <Bystander {...p} />;
    case "verdict": {
      const dead = g.dead.includes(me.id);
      if (inTrial)
        return (
          <State n={n} color={color} ghost={dead} title={dead ? "Далі — без квитка" : "Живемо!"} pts={g.gained[me.id]}>
            {g.marks[me.id]}
            {dead ? ". Тепер ти безбілетник: відповідай і мсти" : ""}
          </State>
        );
      const won = priv.bet && (priv.bet === "none" ? !g.dead.length : g.dead.includes(priv.bet));
      return (
        <State n={n} color={color} ghost={ghost} title={priv.bet ? (won ? "Ставка зіграла" : "Ставка згоріла") : "Подивились і досить"} pts={g.gained[me.id]}>
          {g.dead.length ? "Місце звільнилось" : "Усі повернулись. Дивно"}
        </State>
      );
    }
    case "run":
      return <Run {...p} />;
    case "step": {
      const r = priv.run;
      const at = g.run!.at[me.id];
      const took = g.run!.swaps.some((s) => s.ghost === me.id);
      const lost = g.run!.swaps.some((s) => s.victim === me.id);
      const eaten = g.run!.eaten.includes(me.id);
      return (
        <>
          <div className="wg-review-top" data-testid="wg-step">
            <h2>{took ? "Квиток твій!" : lost ? "Квиток забрали!" : eaten ? "Темрява наздогнала" : g.run!.ticket === me.id ? "Останній квиток у тебе" : !ghost && at.at >= WG_TRAIN ? "Локомотив твій!" : `Правильно: ${r?.right ?? 0} з ${g.run!.items.length}`}</h2>
            <p className="wg-note">{[`Кроків уперед: ${at.step}`, ghost && !took && "доганяй живих"].filter(Boolean).join(", ")}</p>
          </div>
          {r && <Review run={g.run!} mine={r.sides} />}
        </>
      );
    }
    case "exit":
      return g.winner === me.id ? <State n={n} color={color} title="Перон! Живемо!" pts={g.gained[me.id]}>Не озирайся</State> : <State n={n} color={color} ghost title="Їдемо далі">Вікно біля тебе. Назавжди</State>;
  }
  return null;
}

function State({ n, color, ghost, fear, title, children, pts }: { n: number; color: string; ghost?: boolean; fear?: boolean; title: string; children?: ReactNode; pts?: number }) {
  return (
    <div className="wg-mid">
      <Figure n={n} color={color} pose={ghost ? "ghost" : "stand"} mood={ghost ? "ghost" : fear ? "fear" : "calm"} height="min(38dvh, 20rem)" />
      <h2 data-testid="wg-state">{title}</h2>
      {children && <p className="wg-note">{children}</p>}
      {!!pts && <p style={{ fontFamily: "var(--title)", fontSize: "2.4rem", color: "var(--amber)", lineHeight: 1 }}>+{pts}</p>}
    </div>
  );
}

function Ask({ g, priv, act, ghost }: P) {
  const [mine, setMine] = useState<number | null>(null);
  const pick = priv.pick ?? mine;
  const q = g.question!;
  return (
    <>
      <p className="wg-note text-center">{pick !== null ? "Квиток прокомпостовано" : ghost ? "Безбілетники теж відповідають" : "Компостуй правильну відповідь"}</p>
      <div className="flex min-h-0 flex-1 flex-col gap-2.5" data-testid="wg-answers">
        {q.options.map((o, i) => (
          <button
            key={i}
            disabled={pick !== null}
            className={`wg-btn wg-ans ${pick === i ? "wg-btn-on" : ""}`}
            onClick={() => {
              setMine(i);
              buzz(25);
              act({ t: "answer", i });
            }}
          >
            <b>{letter(i)}</b>
            <span className={`flex-1 ${pick === i ? "pr-9" : ""}`} style={o.length > 34 ? { fontSize: ".86em" } : undefined}>
              {o}
            </span>
            {pick === i && <i className="wg-punch" />}
          </button>
        ))}
      </div>
    </>
  );
}

/** Хто не на випробуванні: ставка, пастки в тамбурі, один удар у шибку */
function Bystander({ g, priv, act, byId, ghost }: P) {
  const t = g.trial!;
  const doors = t.kind === "doors" ? t.doors : 0;
  return (
    <>
      <div className="text-center">
        <h2 style={{ fontSize: "1.6rem" }}>Хто не вийде?</h2>
        <p className="wg-note">{g.betting ? "Вгадаєш — плюс 50" : "Ставки зроблено"}</p>
      </div>
      <div className="wg-chips" data-testid="wg-bets">
        {g.who.map((id) => (
          <button key={id} disabled={!g.betting} className={`wg-btn ${priv.bet === id ? "wg-btn-on" : ""}`} style={{ "--c": AVATARS[byId.get(id)?.avatar ?? 0]?.color } as React.CSSProperties} onClick={() => (buzz(15), act({ t: "bet", id }))}>
            {byId.get(id)?.name}
          </button>
        ))}
        <button disabled={!g.betting} className={`wg-btn ${priv.bet === "none" ? "wg-btn-on" : ""}`} onClick={() => (buzz(15), act({ t: "bet", id: "none" }))}>
          Усі виживуть
        </button>
      </div>
      {doors > 0 && g.phase === "trial" && (
        <>
          <p className="text-center text-[1.05rem] leading-tight font-bold">За якими дверима буде ніч?</p>
          <div className="wg-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", maxHeight: "12rem" }} data-testid="wg-traps">
            {Array.from({ length: doors }, (_, i) => (
              <button key={i} className={`wg-btn ${priv.trap === i ? "wg-btn-red" : "wg-btn-dark"}`} onClick={() => (buzz(20), act({ t: "trap", i }))}>
                <span className="wg-big">{i + 1}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {ghost && g.phase === "trial" ? (
        <button data-testid="wg-knock" className="wg-btn wg-hold" style={{ background: "#1f4c4c" }} disabled={!priv.knock} onPointerDown={() => (buzz([60, 40, 90]), act({ t: "knock" }))}>
          <span className="grid justify-items-center gap-2">
            <span className="w-20">
              <Hand />
            </span>
            {priv.knock ? "Гупнути в шибку" : "Рука ще болить"}
          </span>
        </button>
      ) : (
        <div className="wg-mid">
          {(g.phase === "brief" || !doors) && <Lantern height="min(26dvh, 13rem)" />}
          {g.phase === "trial" && !doors && <p className="wg-note">Дивись на ТВ</p>}
        </div>
      )}
    </>
  );
}

// ---------- Випробування ----------

function Trial({ g, act, mine }: P & { mine: WgMine }) {
  switch (mine.kind) {
    case "doors":
      return <Doors g={g} act={act} m={mine} />;
    case "feet":
      return <Feet act={act} m={mine} />;
    case "mirror":
      return <Mirror g={g} act={act} m={mine} />;
    case "oncoming":
      return <Oncoming g={g} act={act} m={mine} />;
    case "tunnel":
      return <Tunnel act={act} m={mine} />;
    case "glass":
      return <Glass g={g} act={act} m={mine} />;
    case "tea":
      return <Tea g={g} act={act} m={mine} />;
    case "signals":
      return <Signals g={g} act={act} m={mine} />;
    case "still":
      return <Still act={act} m={mine} />;
    case "candle":
      return <Candle g={g} act={act} m={mine} />;
    case "case":
      return <Case g={g} act={act} m={mine} />;
    case "push":
      return <Push act={act} m={mine} />;
    case "board":
      return <Board key={g.trial?.kind === "board" ? g.trial.round : 0} g={g} act={act} m={mine} />;
    case "faces":
      return <Faces act={act} m={mine} />;
  }
}

function Doors({ g, act, m }: { g: WgPublic; act: Act; m: Mine<"doors"> }) {
  const n = g.trial?.kind === "doors" ? g.trial.doors : 4;
  const listening = m.ear === null;
  const [skip, setSkip] = useState(false);
  const ear = listening && !skip;
  const was = useRef(m.wind);
  useEffect(() => {
    if (m.ear !== null) buzz(m.wind ? [40, 30, 40, 30, 40] : 20);
    was.current = m.wind;
  }, [m.ear, m.wind]);
  return (
    <>
      <div className="text-center">
        <h2>{ear ? "До яких притулити вухо?" : m.pick === null ? "У які виходиш?" : `Твої двері: ${m.pick + 1}`}</h2>
        <p className="wg-note min-h-[2.7rem]" style={m.ear !== null ? { color: m.wind ? "#ff8a78" : "#a9dbb4", fontWeight: 800 } : undefined}>
          {ear ? "Послухати можна лише одні" : m.ear === null ? "Навмання теж можна" : `За дверима ${m.ear + 1} ${m.wind ? "виє вітер" : "тихо, дзенькає ложечка"}. ${m.pick === null ? "" : "Ще можна передумати"}`}
        </p>
      </div>
      <div className="wg-grid" style={{ gridTemplateColumns: "1fr 1fr" }} data-testid="wg-doors">
        {Array.from({ length: n }, (_, i) => (
          <button key={i} className={`wg-btn ${!ear && m.pick === i ? "wg-btn-on" : ear ? "wg-btn-dark" : ""}`} onClick={() => (buzz(20), act(ear ? { t: "ear", i } : { t: "pick", i }))}>
            <span className="wg-big">{i + 1}</span>
            {m.ear === i && <span className="text-sm font-extrabold">{m.wind ? "вітер" : "тиша"}</span>}
          </button>
        ))}
      </div>
      {ear && (
        <button className="wg-btn wg-btn-dark" onClick={() => setSkip(true)}>
          Не слухати, одразу обрати
        </button>
      )}
    </>
  );
}

/** Кнопка, яку тримають: відпускається, хоч би де опинився палець */
function Hold({ onDown, onUp, children, testid, disabled }: { onDown: () => void; onUp: () => void; children: ReactNode; testid: string; disabled?: boolean }) {
  const on = useRef(false);
  const up = () => {
    if (!on.current) return;
    on.current = false;
    onUp();
  };
  const last = useRef(up);
  last.current = up;
  useEffect(() => () => last.current(), []);
  return (
    <button
      data-testid={testid}
      disabled={disabled}
      className="wg-btn wg-hold"
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Палець уже підняли
        }
        on.current = true;
        buzz(14);
        onDown();
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

function Feet({ act, m }: { act: Act; m: Mine<"feet"> }) {
  useEffect(() => {
    if (m.caught) buzz([200, 60, 200]);
    else if (m.cramp) buzz([60, 40, 60]);
  }, [m.caught, m.cramp]);
  return (
    <>
      <div className="text-center">
        <h2>{m.caught ? "Зачепило!" : m.cramp ? "Судома!" : m.up ? "Тримаєш…" : "Ноги в проході"}</h2>
        <p className="wg-note min-h-[2.7rem]">{m.caught ? "Дивись на ТВ, як забирають решту" : m.cramp ? "Ноги самі впали. Мить — і знову зможеш" : "Дивись на ТВ. Тримай, доки візок не проїде"}</p>
      </div>
      <Hold testid="wg-legs" disabled={m.caught} onDown={() => act({ t: "legs", up: true })} onUp={() => act({ t: "legs", up: false })}>
        <i style={{ height: `${m.force * 100}%` }} />
        <span>{m.up ? "Тримай!" : "Підібрати ноги"}</span>
      </Hold>
    </>
  );
}

function Mirror({ g, act, m }: { g: WgPublic; act: Act; m: Mine<"mirror"> }) {
  const t = g.trial?.kind === "mirror" ? g.trial : null;
  const found = !!t?.found;
  const ok = found && m.pick === t!.wrong;
  return (
    <>
      <div className="text-center">
        <h2>{found ? (ok ? "Знайдено!" : `Це був номер ${t!.wrong + 1}`) : "Хто бреше?"}</h2>
        <p className="wg-note">{found ? "Дивись на шибку" : "Одне відображення не таке або його немає"}</p>
      </div>
      <div className="wg-grid" style={{ gridTemplateColumns: "1fr 1fr" }} data-testid="wg-picks">
        {Array.from({ length: 8 }, (_, i) => (
          <button key={`${t?.round}-${i}`} disabled={m.pick !== null || found} className={`wg-btn ${m.pick === i ? "wg-btn-on" : ""}`} onClick={() => (buzz(20), act({ t: "pick", i }))}>
            <span className="wg-big">{i + 1}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function Oncoming({ g, act, m }: { g: WgPublic; act: Act; m: Mine<"oncoming"> }) {
  const t = g.trial?.kind === "oncoming" ? g.trial : null;
  if (t?.step === "watch")
    return (
      <div className="wg-mid">
        <Lantern height="min(26dvh, 13rem)" />
        <p className="wg-note">Дивись на ТВ і рахуй</p>
        <h2 style={{ color: "var(--amber)" }}>{t.what}</h2>
      </div>
    );
  return (
    <>
      <h2 className="text-center">Скільки було {t?.what}?</h2>
      <div className="wg-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }} data-testid="wg-picks">
        {Array.from({ length: 12 }, (_, i) => (
          <button key={i} disabled={m.pick !== null} className={`wg-btn ${m.pick === i + 1 ? "wg-btn-on" : ""}`} onClick={() => (buzz(20), act({ t: "pick", i: i + 1 }))}>
            <span className="wg-big">{i + 1}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function Tunnel({ act, m }: { act: Act; m: Mine<"tunnel"> }) {
  return (
    <>
      <div className="text-center">
        <h2>{m.pulled ? "Смикнуто!" : "Стоп-кран"}</h2>
        <p className="wg-note min-h-[2.7rem]">{m.pulled ? "Тепер лишається тільки їхати" : "Смикни, коли потяг вийде з гори. Один раз"}</p>
      </div>
      <button data-testid="wg-pull" disabled={m.pulled} className={`wg-btn wg-btn-dark wg-crane ${m.pulled ? "wg-crane-on" : ""}`} onPointerDown={() => (buzz(90), act({ t: "pull" }))} aria-label="Смикнути стоп-кран">
        <svg viewBox="0 0 200 280">
          <path d="M100 0v60" stroke="#8a6a34" strokeWidth="16" />
          <circle cx="100" cy="62" r="26" fill="#d9a441" stroke="#0b0d12" strokeWidth="7" />
          <path d="M100 86v96" stroke="#c1272d" strokeWidth="26" />
          <path d="M34 176h132a18 18 0 0 1 18 18v14a18 18 0 0 1-18 18H34a18 18 0 0 1-18-18v-14a18 18 0 0 1 18-18z" fill="#c1272d" stroke="#0b0d12" strokeWidth="8" />
          <path d="M36 192h128" stroke="#ff9a86" strokeWidth="8" strokeLinecap="round" />
        </svg>
      </button>
    </>
  );
}

function Glass({ g, act, m }: { g: WgPublic; act: Act; m: Mine<"glass"> }) {
  const t = g.trial?.kind === "glass" ? g.trial : null;
  const ref = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<WgStroke[]>([]);
  const down = useRef(false);
  const [some, setSome] = useState(false);
  const paint = () => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, 600, 600);
    const gr = c.createLinearGradient(0, 0, 0, 600);
    gr.addColorStop(0, "#7f9f9b");
    gr.addColorStop(1, "#a6c0ba");
    c.fillStyle = gr;
    c.fillRect(0, 0, 600, 600);
    c.globalCompositeOperation = "destination-out";
    c.lineWidth = 34;
    c.lineCap = c.lineJoin = "round";
    for (const s of strokes.current) {
      c.beginPath();
      s.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](x * 600, y * 600));
      if (s.length === 1) c.lineTo(s[0][0] * 600 + 0.1, s[0][1] * 600);
      c.stroke();
    }
  };
  useEffect(paint, [t?.step]);
  if (t?.step === "show")
    return (
      <div className="wg-mid">
        <Lantern height="min(26dvh, 13rem)" />
        <h2>Запам'ятай знак</h2>
        <p className="wg-note">Він на ТВ. Зараз усе затягне пара</p>
      </div>
    );
  const at = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const send = (draft: boolean) => act({ t: "draw", strokes: strokes.current, draft });
  return (
    <>
      <h2 className="text-center">{m.sent ? "Уже видно з того боку" : "Повтори знак"}</h2>
      <div className="wg-pad">
        <canvas
          ref={ref}
          width={600}
          height={600}
          data-testid="wg-pad"
          onPointerDown={(e) => {
            if (m.sent) return;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Палець уже підняли
            }
            down.current = true;
            strokes.current.push([at(e)]);
            setSome(true);
            paint();
          }}
          onPointerMove={(e) => {
            if (!down.current) return;
            const s = strokes.current.at(-1)!;
            const p = at(e);
            const q = s[s.length - 1];
            if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.012) return;
            s.push(p);
            paint();
          }}
          onPointerUp={() => {
            if (!down.current) return;
            down.current = false;
            // Чернетка йде одразу: час вийде — малюнок не пропаде
            send(true);
          }}
          onPointerCancel={() => (down.current = false)}
        />
      </div>
      <div className="wg-sides">
        <button
          className="wg-btn wg-btn-dark"
          style={{ minHeight: "3.4rem" }}
          disabled={!some || m.sent}
          onClick={() => {
            strokes.current = [];
            setSome(false);
            paint();
            send(true);
          }}
        >
          Протерти
        </button>
        <button className="wg-btn" style={{ minHeight: "3.4rem" }} disabled={!some || m.sent} data-testid="wg-send" onClick={() => (buzz(25), send(false))}>
          Готово
        </button>
      </div>
    </>
  );
}

function Tea({ g, act, m }: { g: WgPublic; act: Act; m: Mine<"tea"> }) {
  const t = g.trial?.kind === "tea" ? g.trial : null;
  const wait = !!t?.told || m.out || m.dead;
  useEffect(() => {
    if (m.dead) buzz([200, 60, 300]);
  }, [m.dead]);
  return (
    <>
      <div className="text-center">
        <h2>{m.dead ? "Це був не чай" : m.out ? "Дякую, досить" : t?.told ? "До дна…" : m.pick !== null ? "Чекаємо на решту" : m.drunk ? "Ще склянку?" : "Обирай першу"}</h2>
        <p className="wg-note">Випито: {m.drunk}. Отруєна одна з {WG_TEA}</p>
      </div>
      <div className="wg-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }} data-testid="wg-cups">
        {m.left.map((on, i) => (
          <button key={i} disabled={!on || wait || m.pick !== null} className={`wg-btn ${m.pick === i ? "wg-btn-on" : "wg-btn-dark"}`} style={i === 6 ? { gridColumn: "2" } : undefined} onClick={() => (buzz(20), act({ t: "pick", i }))} aria-label={`Склянка ${i + 1}`}>
            <svg viewBox="0 0 64 72" className="h-full max-h-20 min-h-0">
              {on && <path d="M14 20h36v36H14z" fill="#c2611c" />}
              <path d="M12 6h40v54H12z" fill="none" stroke="#e9f2ea" strokeWidth="4" opacity={on ? 1 : 0.4} />
              <path d="M9 36h46v32H9z" fill="#aeb3a8" stroke="#0b0d12" strokeWidth="3" opacity={on ? 1 : 0.4} />
              <path d="M55 42c12 0 12 18 0 18" fill="none" stroke="#aeb3a8" strokeWidth="5" opacity={on ? 1 : 0.4} />
            </svg>
          </button>
        ))}
      </div>
      <button className={`wg-btn ${m.pick === -1 ? "wg-btn-on" : "wg-btn-red"}`} data-testid="wg-stop" disabled={wait || m.pick !== null || !m.drunk} onClick={() => (buzz(20), act({ t: "pick", i: -1 }))}>
        {m.drunk ? "Дякую, досить" : "Перша склянка — обов'язкова"}
      </button>
    </>
  );
}

function Signals({ g, act, m }: { g: WgPublic; act: Act; m: Mine<"signals"> }) {
  const t = g.trial?.kind === "signals" ? g.trial : null;
  const out = !m.inn;
  const play = t?.step === "input" && !out;
  const full = m.need > 0 && m.got.length >= m.need;
  const wrong = t && m.got.some((c, i) => t.seq[i] !== c);
  return (
    <>
      <div className="text-center">
        <h2>{out ? "Збилось" : wrong ? "Не той вогонь!" : t?.step === "play" ? "Дивись на ТВ" : full ? "Точно!" : t?.step === "input" ? "Повтори" : "Далі буде довше"}</h2>
        <div className="wg-dots mt-2">{t && Array.from({ length: t.seq.length }, (_, i) => <i key={i} style={m.got[i] !== undefined ? { background: WG_LAMPS[m.got[i]] } : undefined} />)}</div>
      </div>
      <div className="wg-grid" style={{ gridTemplateColumns: "1fr 1fr" }} data-testid="wg-lamps">
        {WG_LAMPS.map((c, i) => (
          <button key={i} aria-label={WG_LAMP_NAMES[i]} disabled={!play || full || !!wrong} className="wg-btn wg-light" style={{ "--l": c } as React.CSSProperties} onPointerDown={() => (buzz(18), act({ t: "lamp", i }))} />
        ))}
      </div>
    </>
  );
}

function Still({ act, m }: { act: Act; m: Mine<"still"> }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (m.caught) buzz([200, 60, 200]);
    else if (m.home) buzz([30, 40, 30]);
  }, [m.caught, m.home]);
  return (
    <>
      <div className="text-center">
        <h2>{m.caught ? "Тебе видно!" : m.home ? "За дверима!" : on ? "Ідеш…" : "Стоїш"}</h2>
        <p className="wg-note min-h-[2.7rem]">{m.caught ? "Тепер можна не ховатись" : m.home ? "Тут вона не дістане. Мабуть" : "Дивись на ТВ. Обертається — відпускай"}</p>
      </div>
      <Hold testid="wg-go" disabled={m.caught || m.home} onDown={() => (setOn(true), act({ t: "go", on: true }))} onUp={() => (setOn(false), act({ t: "go", on: false }))}>
        <i style={{ height: `${m.at * 100}%` }} />
        <span>{m.home ? "Двері зачинено" : on ? "Крок… крок…" : "Тримай, щоб іти"}</span>
      </Hold>
    </>
  );
}

function Candle({ g, act, m }: { g: WgPublic; act: Act; m: Mine<"candle"> }) {
  const lit = g.trial?.kind === "candle" && g.trial.lit;
  const [on, setOn] = useState(false);
  return (
    <>
      <div className="text-center">
        <h2>{m.out ? "Палець прибрано" : lit ? "Горить. Тримай" : m.on ? "Так і тримай" : "Палець на свічку"}</h2>
        <p className="wg-note min-h-[2.7rem]">{m.out ? "Нікому не кажи. На ТВ цього не видно" : lit ? "Відпустиш — назад уже не можна" : "Хто не торкнеться зараз, той відпускає першим"}</p>
      </div>
      <Hold testid="wg-wick" disabled={m.out} onDown={() => (setOn(true), act({ t: "touch", on: true }))} onUp={() => (setOn(false), act({ t: "touch", on: false }))}>
        <svg viewBox="0 0 200 300" className={`wg-wick ${on && !m.out ? "wg-wick-on" : ""}`}>
          <path className="wg-flame" d="M100 20C140 74 134 116 100 122 66 116 60 74 100 20Z" fill="#f6b13c" stroke="#0b0d12" strokeWidth="7" />
          <path d="M100 128v-22" stroke="#0b0d12" strokeWidth="8" />
          <path d="M58 146c26-18 58-18 84 0v128H58z" fill="#e9dfc4" stroke="#0b0d12" strokeWidth="8" />
          <path d="M60 156c8 44 20 40 22 8 6 60 24 52 28 0 6 26 24 24 30-4" fill="none" stroke="#b9a98c" strokeWidth="8" />
        </svg>
      </Hold>
    </>
  );
}

function Case({ g, act, m }: { g: WgPublic; act: Act; m: Mine<"case"> }) {
  const t = g.trial?.kind === "case" ? g.trial : null;
  if (!t || t.step === "show")
    return (
      <div className="wg-mid">
        <Lantern height="min(26dvh, 13rem)" />
        <h2>Запам'ятай речі</h2>
        <p className="wg-note">Вони на ТВ. Однієї зараз не стане</p>
      </div>
    );
  const right = t.gone ? t.options.indexOf(t.gone.item) : -1;
  return (
    <>
      <div className="text-center">
        <h2>{t.gone ? (m.pick === right ? "Саме це!" : "Не воно") : "Чого бракує?"}</h2>
        <p className="wg-note">{t.gone ? `Бракувало: ${WG_THINGS[t.gone.item]}` : m.pick !== null ? "Чекаємо на решту" : "Решти п'яти у валізі й не було"}</p>
      </div>
      <div className="wg-grid" style={{ gridTemplateColumns: "1fr 1fr" }} data-testid="wg-things">
        {t.options.map((x, i) => (
          <button key={`${t.round}-${i}`} aria-label={WG_THINGS[x]} disabled={m.pick !== null || !!t.gone} className={`wg-btn wg-thing ${right === i ? "wg-btn-on" : m.pick === i ? (t.gone ? "wg-btn-red" : "wg-btn-on") : ""}`} onClick={() => (buzz(20), act({ t: "pick", i }))}>
            <Thing i={x} />
          </button>
        ))}
      </div>
    </>
  );
}

function Push({ act, m }: { act: Act; m: Mine<"push"> }) {
  // Яка долоня б'є наступна: дві поспіль однією не рахуються
  const [last, setLast] = useState<0 | 1 | null>(null);
  const hot = m.gap >= 0.6;
  useEffect(() => {
    if (hot) buzz([50, 40, 50]);
  }, [hot]);
  return (
    <>
      <div className="text-center">
        <h2>{hot ? "Відчиняються!" : m.gap > 0.2 ? "Сильніше!" : "Тримаєш"}</h2>
        <p className="wg-note">Ліва, права, ліва, права</p>
      </div>
      <div className="wg-gap-bar">
        <i style={{ width: `${m.gap * 100}%`, background: hot ? "var(--blood)" : undefined }} />
      </div>
      <div className="wg-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }} data-testid="wg-palms">
        {([0, 1] as const).map((side) => (
          <button
            key={side}
            aria-label={side ? "Права долоня" : "Ліва долоня"}
            className={`wg-btn wg-palm ${last === side ? "" : "wg-palm-next"}`}
            onPointerDown={() => {
              if (last !== side) buzz(12);
              setLast(side);
              act({ t: "push", side });
            }}
          >
            <Hand flip={!!side} />
          </button>
        ))}
      </div>
    </>
  );
}

function Board({ g, act, m }: { g: WgPublic; act: Act; m: Mine<"board"> }) {
  const t = g.trial?.kind === "board" ? g.trial : null;
  const [order, setOrder] = useState<number[]>([]);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (!m.misses) return;
    // Не те слово: дати побачити й розсипати
    buzz([60, 40, 60]);
    setBad(true);
    const id = setTimeout(() => (setBad(false), setOrder([])), 550);
    return () => clearTimeout(id);
  }, [m.misses]);
  if (!t) return null;
  const told = t.step === "told";
  const n = t.letters.length;
  const tap = (i: number) => {
    if (bad || told || m.solved || order.includes(i)) return;
    buzz(14);
    const next = [...order, i];
    setOrder(next);
    if (next.length === n) act({ t: "spell", order: next });
  };
  return (
    <>
      <div className="text-center">
        <h2>{m.solved ? "Є слово!" : told ? "Не встигнуто" : bad ? "Немає такої станції" : "Яке це слово?"}</h2>
        <p className="wg-note">{m.solved ? "Чекаємо на решту" : told ? "Дивись на табло" : "Торкайся літер за порядком. Помилка — торкнись її вгорі"}</p>
      </div>
      <div className={`wg-word ${bad ? "wg-word-bad" : ""} ${m.solved ? "wg-word-ok" : ""}`} style={{ "--n": n } as React.CSSProperties} data-testid="wg-word">
        {Array.from({ length: n }, (_, k) => {
          const c = told ? t.word![k] : order[k] !== undefined ? t.letters[order[k]] : "";
          return (
            <button key={k} disabled={!c || told || m.solved || bad} aria-label={c ? `Прибрати ${c}` : "порожнє місце"} onClick={() => setOrder(order.slice(0, k))}>
              {c}
            </button>
          );
        })}
      </div>
      <div className="wg-tiles" data-testid="wg-letters">
        {t.letters.map((c, i) => (
          <button key={i} className="wg-btn" disabled={order.includes(i) || told || m.solved || bad} onPointerDown={() => tap(i)}>
            {c}
          </button>
        ))}
      </div>
    </>
  );
}

function Faces({ act, m }: { act: Act; m: Mine<"faces"> }) {
  const [tap, setTap] = useState<{ i: number; n: number } | null>(null);
  useEffect(() => {
    if (m.mark === "bad") buzz([80, 40, 80]);
    else if (m.mark === "ok") buzz(18);
  }, [m.mark, m.n]);
  return (
    <>
      <div className="text-center">
        <h2>{m.mark === "ok" ? "Спи далі" : m.mark === "bad" ? "Не того!" : "Дивись на стіну"}</h2>
        <p className="wg-note">Закрито очей: {Math.max(0, m.score)}</p>
      </div>
      <div className="wg-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }} data-testid="wg-faces">
        {Array.from({ length: 6 }, (_, i) => (
          <button key={i} className={`wg-btn wg-frame ${m.mark && tap?.i === i && tap.n === m.n ? (m.mark === "ok" ? "wg-btn-on" : "wg-btn-red") : ""}`} onPointerDown={() => (setTap({ i, n: m.n }), act({ t: "shut", i }))}>
            <span className="wg-big">{i + 1}</span>
          </button>
        ))}
      </div>
    </>
  );
}

// ---------- Утеча ----------

/** Після сортування: кожна річ лежить у своїй купі, власні помилки червоні */
function Review({ run, mine }: { run: NonNullable<WgPublic["run"]>; mine: (0 | 1 | null)[] }) {
  if (!run.sides) return null;
  return (
    <div className="wg-review" data-testid="wg-review">
      {([0, 1] as const).map((s) => (
        <div key={s} className={`wg-heap ${s ? "wg-rgt" : "wg-lft"}`}>
          <b>{run.pair[s]}</b>
          <ul>
            {run.items.map((t, i) => {
              if (run.sides![i] !== s) return null;
              const ok = mine[i] === s;
              return (
                <li key={i} className={ok ? "" : "wg-miss"} data-miss={ok ? undefined : ""}>
                  {t}
                  <small>{ok ? "✓ правильно" : mine[i] === null ? "✗ без відповіді" : "✗ не туди"}</small>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Run({ g, priv, act }: P) {
  const r = g.run!;
  const mine = priv.run;
  // Натиснуте враховуємо одразу, сервер підтвердить за мить
  const [sent, setSent] = useState<(0 | 1)[]>([]);
  const known = (mine?.sides.filter((s) => s !== null) ?? []) as (0 | 1)[];
  const got = sent.length > known.length ? sent : known;
  const n = got.length;
  const toss = (side: 0 | 1) => {
    if (n >= r.items.length) return;
    buzz(18);
    setSent([...got, side]);
    act({ t: "side", n, side });
  };
  return (
    <>
      <div className="wg-dots">
        {r.items.map((_, i) => (
          <i key={i} style={i < n ? { background: "var(--amber)" } : undefined} />
        ))}
      </div>
      <div className={`wg-card ${n >= r.items.length ? "wg-card-ok" : ""}`} data-testid="wg-item">
        {r.items[n] ?? "Біжиш!"}
      </div>
      <div className="wg-sides" data-testid="wg-sides">
        {([0, 1] as const).map((s) => (
          <button key={s} className={`wg-btn ${s ? "wg-rgt" : "wg-lft"}`} disabled={n >= r.items.length} onPointerDown={() => toss(s)}>
            <svg viewBox="0 0 24 24" className="wg-arrow" style={s ? { transform: "scaleX(-1)" } : undefined}>
              <path d="M2 12 13 3v5h9v8h-9v5z" fill="currentColor" />
            </svg>
            {r.pair[s]}
            {got.includes(s) && <small>{r.items.filter((_, i) => got[i] === s).join(", ")}</small>}
          </button>
        ))}
      </div>
    </>
  );
}
