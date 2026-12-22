import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CUS,
  CUS_DOG_TREAT,
  CUS_ITEM,
  CUS_LAWS,
  GameMsg,
  cusBanned,
  cusValue,
  type CusAction,
  type CusCase,
  type CusPrivate,
  type CusPublic,
} from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { Timer } from "../../components/Timer";
import { ReactionBar } from "../../components/Reactions";
import { FinalPlayer } from "../Final";
import { MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Dog, Envelope, Eye, Face, Officer, STAMPS } from "./art";
import { Item, Scan, XrayDefs } from "./items";
import "./customs.css";

type Send = (a: CusAction) => void;
interface Props {
  g: CusPublic;
  priv: CusPrivate;
  me: PlayerView;
  byId: Map<string, PlayerView>;
  send: Send;
}

export function CustomsPlayer({ room, state, players, me, priv }: PlayerGameProps<CusPrivate>) {
  const g = useGamePublic<CusPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "roundEnd") {
    const pts = g.gained[me.id] ?? 0;
    return (
      <Watch room={room} emoji={pts > 0 ? "💰" : "🧾"} title={pts > 0 ? `+${pts.toLocaleString("uk")} за зміну` : "Зміна без прибутку"} text={g.officer === me.id ? "Кашкет можна зняти" : undefined}>
        <MiniScores players={players} />
      </Watch>
    );
  }
  const byId = new Map(players.map((p) => [p.id, p]));
  const send: Send = (a) => room.send(GameMsg.Action, a);
  const officer = byId.get(g.officer ?? "");
  const props = priv && { g, priv, me, byId, send };
  const busy = g.phase === "pack" || g.phase === "desk" || (g.phase === "law" && priv?.role === "officer");
  return (
    <div className="cs cs-ph" data-testid="customs-phone" data-role={priv?.role}>
      <XrayDefs />
      {g.phase !== "intro" && (
        <div className="flex items-center justify-between gap-2">
          <Officer p={officer} size="2.4rem" />
          {g.laws.length > 0 && g.phase !== "open" ? (
            <div className="cs-law min-w-0 flex-1 justify-center">
              <div className="min-w-0 text-center">
                <small>Сьогодні заборонено</small>
                <b className="!whitespace-normal">усе {g.laws.map((t) => CUS_LAWS[t].what).join(" та ")}</b>
              </div>
            </div>
          ) : (
            <span className="cs-h min-w-0 flex-1 truncate text-lg">{officer?.id === me.id ? "Ти на посту" : `На посту ${officer?.name ?? ""}`}</span>
          )}
          {busy && <Timer timer={g.timer} serverNow={g.serverNow} size={46} />}
        </div>
      )}
      {!props || priv.role === "watch" ? (
        <Note title="Дивись на екран" text={g.phase === "intro" ? "Зараз покажемо, як тут заведено" : "На наступну зміну візьмемо й тебе"} />
      ) : priv.role === "officer" ? (
        <OfficerScreen {...props} />
      ) : (
        <Traveller {...props} />
      )}
      {!busy && <ReactionBar room={room} />}
    </div>
  );
}

function Note({ title, text }: { title: string; text?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
      <div className="cs-h text-3xl">{title}</div>
      {text && <p className="text-lg opacity-85">{text}</p>}
    </div>
  );
}

// ---------- Подорожній ----------

function Traveller(props: Props) {
  const { g, priv, me, byId } = props;
  const officer = byId.get(g.officer ?? "")?.name ?? "";
  return (
    <>
      <Stare n={priv.stares} />
      {g.phase === "intro" && <Note title="Дивись на екран" text="Зараз покажемо, як тут заведено" />}
      {g.phase === "law" && <Note title={`${officer} обирає, що заборонити`} text="Готуй валізу й невинний вираз обличчя" />}
      {g.phase === "pack" && <Pack key={g.round} {...props} />}
      {g.phase === "tour" && (
        <>
          <Note title={g.cases[g.at]?.owner === me.id ? "Твоя валіза на стрічці" : `На стрічці: ${byId.get(g.cases[g.at]?.owner ?? "")?.name ?? ""}`} text="Дивись на екран. Конверт можна готувати вже зараз" />
          <Bribe {...props} />
        </>
      )}
      {g.phase === "desk" && <Desk {...props} />}
      {g.phase === "open" && (
        <Note title={g.cases[g.at]?.owner === me.id ? "Відкривають твою" : `Відкривають: ${byId.get(g.cases[g.at]?.owner ?? "")?.name ?? ""}`} text="Дивись на екран" />
      )}
    </>
  );
}

/** Митник витріщився: око на весь екран */
function Stare({ n }: { n: number }) {
  const seen = useRef(n);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (n <= seen.current) {
      seen.current = n;
      return;
    }
    seen.current = n;
    buzz([40, 60, 40, 60, 120]);
    setOn(true);
    const id = setTimeout(() => setOn(false), 1300);
    return () => clearTimeout(id);
  }, [n]);
  return (
    <AnimatePresence>
      {on && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none fixed inset-x-0 top-1/4 z-50 flex flex-col items-center gap-2" data-testid="customs-stare">
          <motion.div initial={{ scaleY: 0.05 }} animate={{ scaleY: 1 }} transition={{ duration: 0.2 }}>
            <Eye className="w-64" />
          </motion.div>
          <span className="cs-badge !static !text-lg">Митник дивиться просто на тебе</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Pack({ g, priv, me, send }: Props) {
  const [items, setItems] = useState<string[]>(priv.items);
  const [secret, setSecret] = useState<string | null>(priv.secret);
  const [note, setNote] = useState(priv.note);
  const [aim, setAim] = useState(false);
  const excuse = useRef(0);
  const total = [...items, ...(secret ? [secret] : [])].reduce((a, i) => a + cusValue(i, g.laws), 0);

  // Чернетка: якщо час скінчиться, поїде те, що вже спаковано
  useEffect(() => {
    if (priv.packed || (!items.length && !secret && !note)) return;
    const id = setTimeout(() => send({ type: "pack", items, secret, note, done: false }), 350);
    return () => clearTimeout(id);
  }, [items, secret, note, priv.packed]);

  if (priv.packed)
    return (
      <div className="flex flex-1 flex-col justify-center gap-3">
        <div className="cs-h text-center text-3xl">Валізу закрито</div>
        <div className="cs-screen">
          <Scan ids={priv.items} seed={me.id + g.round} />
        </div>
        <p className="cs-note cs-type">{priv.note || priv.excuses[0]}</p>
        <p className="text-center opacity-85">Так тебе побачить митник. Репетируй брехню, поки пакуються інші</p>
      </div>
    );

  const tap = (id: string) => {
    buzz(15);
    if (id === secret) return setSecret(null);
    if (items.includes(id)) return setItems(items.filter((i) => i !== id));
    if (aim) {
      setSecret(id);
      return setAim(false);
    }
    if (items.length < CUS.cap) setItems([...items, id]);
    else buzz([30, 40, 30]);
  };
  const next = () => {
    if (priv.excuses.length) setNote(priv.excuses[excuse.current++ % priv.excuses.length]);
  };

  return (
    <>
      <div className="grid gap-2" style={{ gridTemplateColumns: priv.hasBottom ? "repeat(4, minmax(0, 1fr))" : "repeat(3, minmax(0, 5rem))", justifyContent: "center" }}>
        {Array.from({ length: CUS.cap }, (_, i) => (
          <button key={i} className="cs-slot" data-full={!!items[i] || undefined} onClick={() => items[i] && tap(items[i])} aria-label={items[i] ? `Вийняти: ${CUS_ITEM[items[i]].title}` : "Порожнє місце"}>
            {items[i] ? <Item id={items[i]} className="h-12 w-12" /> : "у валізу"}
          </button>
        ))}
        {priv.hasBottom && (
          <button className="cs-slot" data-testid="customs-bottom" data-full={!!secret || undefined} data-aim={aim || undefined} onClick={() => (secret ? tap(secret) : setAim(!aim))}>
            {secret ? <Item id={secret} className="h-12 w-12" /> : <span>{aim ? "обери річ" : "подвійне дно"}</span>}
          </button>
        )}
      </div>
      {priv.hasBottom && (aim || secret) && <p className="-mt-1 text-center text-sm">Подвійного дна не бачить ні рентген, ні обшук. Одне на всю гру</p>}
      <div className="grid grid-cols-4 gap-1.5" data-testid="customs-hand">
        {priv.hand.map((id) => {
          const bad = cusBanned(id, g.laws);
          return (
            <button key={id} className="cs-tile" data-item={id} data-bad={bad || undefined} data-on={items.includes(id) || secret === id || undefined} onClick={() => tap(id)}>
              <Item id={id} />
              <span>{CUS_ITEM[id].title}</span>
              <b className="text-[0.95rem]" style={{ color: bad ? "var(--red)" : undefined }}>
                {cusValue(id, g.laws)}
              </b>
            </button>
          );
        })}
        <div className="flex flex-col justify-center rounded-lg px-1 text-center text-[0.72rem] leading-tight font-semibold">
          <span style={{ color: "#ffb7a3" }}>Червоне заборонено</span>
          <span className="opacity-80">але втричі дорожче</span>
        </div>
      </div>
      {items.includes(CUS_DOG_TREAT) && <p className="text-center text-sm">Ковбаса! Службовий пес за неї промовчить про все</p>}
      <div className="cs-screen" style={{ height: "5rem" }}>
        {items.length ? <Scan ids={items} seed={me.id + g.round} /> : <span className="cs-over text-sm font-semibold" style={{ color: "var(--ink)" }}>Тут буде видно, що покаже рентген</span>}
      </div>
      <textarea className="cs-input" rows={2} maxLength={CUS.noteMax} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Декларація: що у валізі? Бреши" aria-label="Декларація" />
      <div className="cs-dock mt-auto flex gap-2">
        <button className="cs-btn flex-1" onClick={next} data-testid="customs-excuse">
          Підкажи брехню
        </button>
        <button
          className="cs-btn flex-1"
          data-kind="pass"
          disabled={!items.length}
          data-testid="customs-close"
          onClick={() => {
            buzz(40);
            send({ type: "pack", items, secret, note: note || priv.excuses[0] || "", done: true });
          }}
        >
          Закрити{total ? ` · ${total}` : ""}
        </button>
      </div>
    </>
  );
}

function Bribe({ g, priv, me, send }: Props) {
  const mine = g.cases.find((c) => c.owner === me.id);
  const [marked, setMarked] = useState(priv.marked);
  if (!mine || mine.stamp) return null;
  const give = (amount: number, m = marked) => {
    buzz(20);
    send({ type: "bribe", amount, marked: m && priv.hasMarker });
  };
  return (
    <div className="flex flex-col gap-2" data-testid="customs-bribe">
      <div className="flex items-baseline justify-between text-sm font-semibold">
        <span>Конверт митникові</span>
        <span className="opacity-80">{priv.bribe ? "лежить на столі" : "з твоєї виручки"}</span>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {[0, ...CUS.envelopes].map((e) => (
          <button key={e} className="cs-btn !px-0" aria-pressed={priv.bribe === e} disabled={e > priv.bribeMax} onClick={() => give(e)}>
            {e || "Ні"}
          </button>
        ))}
      </div>
      {priv.hasMarker && (
        <button
          className="cs-btn !min-h-0 !justify-start !py-2 text-left text-sm"
          aria-pressed={marked}
          data-testid="customs-marked"
          onClick={() => {
            setMarked(!marked);
            if (priv.bribe) give(priv.bribe, !marked);
          }}
        >
          <span className="w-9 shrink-0">
            <Envelope amount={0} />
          </span>
          {marked ? "Купюри мічені. Візьме — заплатить тобі 200" : "Помітити купюри (раз на гру, митник не знає)"}
        </button>
      )}
    </div>
  );
}

function Desk(props: Props) {
  const { g, priv, me, byId, send } = props;
  const mine = g.cases.find((c) => c.owner === me.id);
  const asked = !!mine?.ask && !mine.reply;
  useEffect(() => {
    if (asked) buzz([60, 40, 60]);
  }, [asked]);
  useEffect(() => {
    if (mine?.stamp) buzz(120);
  }, [mine?.stamp]);
  if (!mine) return null;
  const rest = g.cases.filter((c) => c.owner !== me.id);
  return (
    <>
      <div className="cs-screen" style={{ height: "6.4rem" }}>
        <Scan ids={mine.scan} seed={me.id + g.round} clear={mine.clear} />
        {mine.stamp && (
          <div className="cs-over" style={{ background: "#1b262433" }}>
            <motion.span className="cs-stamp" data-kind={mine.stamp} initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ duration: 0.16 }}>
              {STAMPS[mine.stamp]}
            </motion.span>
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="shrink-0 font-semibold">Насправді:</span>
        <span className="min-w-0 leading-tight">
          {[...priv.items, ...(priv.secret ? [priv.secret] : [])].map((i, k) => (
            <span key={i}>
              {k > 0 && ", "}
              <span style={cusBanned(i, g.laws) ? { color: "#ffb7a3", fontWeight: 700 } : undefined}>{CUS_ITEM[i].title.toLocaleLowerCase("uk")}</span>
            </span>
          ))}
        </span>
      </div>
      {asked && !mine.stamp && (
        <div className="flex flex-col gap-2" data-testid="customs-replies">
          <p className="cs-note cs-type cs-ask">— {mine.ask}</p>
          {priv.replies.map((r, i) => (
            <button key={r} className="cs-btn !justify-start text-left" onClick={() => send({ type: "reply", index: i })}>
              {r}
            </button>
          ))}
        </div>
      )}
      <Bribe {...props} />
      <div className="flex flex-col gap-2" data-testid="customs-snitch">
        <span className="text-sm font-semibold">
          {priv.snitchedOn ? `Донос прийнято: ${byId.get(priv.snitchedOn)?.name ?? ""}` : `Настукати: вгадаєш — +${CUS.snitch}, обмовиш — мінус ${CUS.slander}`}
        </span>
        {!priv.snitchedOn && (
          <div className="grid grid-cols-2 gap-1.5">
            {rest.map((c) => (
              <button key={c.owner} className="cs-btn !justify-start !px-2" disabled={!!c.stamp || !!c.dog} onClick={() => send({ type: "snitch", target: c.owner })}>
                <Face p={byId.get(c.owner)} size="1.8rem" />
                <span className="truncate">{byId.get(c.owner)?.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ---------- Митник ----------

function OfficerScreen(props: Props) {
  const { g, priv, byId, send } = props;
  const [picked, setPicked] = useState("");
  if (g.phase === "intro") return <Note title="Дивись на екран" text="Зараз покажемо, як тут заведено" />;
  if (g.phase === "law")
    return (
      <div className="flex flex-1 flex-col justify-center gap-4" data-testid="customs-laws">
        <div className="cs-h text-center text-3xl">Що сьогодні заборонимо?</div>
        {priv.lawChoice.map((t) => (
          <button
            key={t}
            className="text-left"
            data-law={t}
            onClick={() => {
              buzz(40);
              send({ type: "law", id: t });
            }}
          >
            <div className="cs-law">
              <div>
                <b>Усе {CUS_LAWS[t].what}</b>
                <span className="text-sm leading-tight">{CUS_LAWS[t].why}</span>
              </div>
            </div>
          </button>
        ))}
      </div>
    );
  if (g.phase === "pack")
    return (
      <div className="flex flex-1 flex-col justify-center gap-3">
        <div className="cs-h text-center text-2xl">Поки пакуються — тисни поглядом</div>
        <p className="text-center opacity-85">Торкнись імені, і на тому телефоні відкриється твоє око</p>
        <div className="grid grid-cols-2 gap-2" data-testid="customs-stares">
          {g.line.map((id) => (
            <button
              key={id}
              className="cs-btn !justify-start"
              onClick={() => {
                buzz(20);
                send({ type: "stare", target: id });
              }}
            >
              <Face p={byId.get(id)} size="2rem" />
              <span className="truncate">{byId.get(id)?.name}</span>
            </button>
          ))}
        </div>
      </div>
    );
  if (g.phase === "tour") {
    const c = g.cases[g.at];
    return (
      <div className="flex flex-1 flex-col justify-center gap-3">
        <div className="cs-h text-center text-2xl">{byId.get(c.owner)?.name}</div>
        <div className="cs-screen">
          <Scan ids={c.scan} seed={c.owner + g.round} />
        </div>
        <p className="cs-note cs-type">{c.note}</p>
        <p className="text-center opacity-85">Придивляйся. Штампи дадуть, коли проїдуть усі</p>
      </div>
    );
  }
  if (g.phase === "open") return <Note title="Дивись на екран" text="Зараз побачимо, чого варте твоє чуття" />;

  const c = g.cases.find((x) => x.owner === picked && !x.stamp) ?? g.cases.find((x) => !x.stamp) ?? g.cases[0];
  return (
    <>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.min(g.cases.length, 4)}, minmax(0, 1fr))` }} data-testid="customs-tabs">
        {g.cases.map((x) => (
          <button key={x.owner} className="cs-btn !min-h-0 !flex-col !gap-0.5 !px-1 !py-1.5 !text-xs" aria-pressed={x.owner === c.owner} disabled={!!x.stamp} onClick={() => setPicked(x.owner)}>
            <span className="flex items-center gap-1">
              <Face p={byId.get(x.owner)} size="1.6rem" />
              {x.bribe > 0 && !x.stamp && <b>{x.bribe}</b>}
            </span>
            <span className="w-full truncate">{x.stamp ? STAMPS[x.stamp] : byId.get(x.owner)?.name}</span>
          </button>
        ))}
      </div>
      <Inspect key={c.owner} c={c} {...props} />
    </>
  );
}

function Inspect({ c, g, priv, byId, send }: Props & { c: CusCase }) {
  const [asking, setAsking] = useState(false);
  const target = c.owner;
  const stamp = (s: "pass" | "envelope" | "search") => {
    buzz(60);
    send({ type: "stamp", target, stamp: s });
  };
  return (
    <>
      <div className="cs-screen">
        <Scan ids={c.scan} seed={c.owner + g.round} clear={c.clear} />
        {c.dog && (
          <span className="cs-badge" style={{ left: 4, top: 4 }}>
            <Dog mood={c.dog} className="w-8" />
            {c.dog === "bark" ? "Гав!" : "Позіхає"}
          </span>
        )}
      </div>
      <div className="cs-note cs-type">
        {c.note}
        {c.ask && <div className="cs-ask mt-1">— {c.ask}</div>}
        {c.reply && <div>— {c.reply}</div>}
      </div>
      {c.snitches.length > 0 && <p className="text-sm font-semibold">Стукають: {c.snitches.map((id) => byId.get(id)?.name).join(", ")}</p>}
      {asking && !c.ask ? (
        <div className="flex flex-col gap-2" data-testid="customs-questions">
          {priv.questions.map((q, i) => (
            <button
              key={q}
              className="cs-btn !justify-start text-left"
              onClick={() => {
                send({ type: "ask", target, index: i });
                setAsking(false);
              }}
            >
              {q}
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <button className="cs-btn" disabled={!!c.ask} onClick={() => setAsking(true)} data-testid="customs-ask">
            Допит
          </button>
          <button className="cs-btn" disabled={!g.toolsLeft.includes("dog") || !!c.dog} onClick={() => send({ type: "tool", tool: "dog", target })} data-testid="customs-dog">
            <Dog mood={null} className="w-7" /> Пес
          </button>
          <button className="cs-btn" disabled={!g.toolsLeft.includes("lens") || c.clear} onClick={() => send({ type: "tool", tool: "lens", target })} data-testid="customs-lens">
            Різкість
          </button>
        </div>
      )}
      {g.toolsLeft.length === 2 && g.cases.length <= 4 && !asking && <p className="-my-1 text-center text-xs opacity-85">Пес або різкість — щось одне на зміну</p>}
      {asking && !c.ask && (
        <button className="cs-btn" onClick={() => setAsking(false)}>
          Передумати
        </button>
      )}
      <div className={`cs-dock mt-auto grid gap-2 ${c.bribe ? "grid-cols-3" : "grid-cols-2"}`} style={asking && !c.ask ? { display: "none" } : undefined}>
        <button className="cs-btn cs-big" data-kind="pass" onClick={() => stamp("pass")}>
          Пропустити
        </button>
        <button className="cs-btn cs-big" data-kind="search" disabled={!g.searchesLeft} onClick={() => stamp("search")}>
          <span className="flex flex-col leading-tight">
            Обшукати
            <small className="text-xs font-medium">лишилось: {g.searchesLeft}</small>
          </span>
        </button>
        {c.bribe > 0 && (
          <button className="cs-btn cs-big" data-kind="envelope" onClick={() => stamp("envelope")}>
            <span className="flex flex-col leading-tight">
              Взяти {c.bribe}
              <small className="text-xs font-medium">і пропустити</small>
            </span>
          </button>
        )}
      </div>
    </>
  );
}
