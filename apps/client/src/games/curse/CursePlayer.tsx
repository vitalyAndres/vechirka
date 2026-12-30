import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  CURSE_FX,
  CURSE_MANNERS,
  CURSE_MAX,
  CURSE_NPC,
  CURSE_POINTS,
  GameMsg,
  curseBombProblem,
  curseHas,
  curseHurts,
  curseProblem,
  curseText,
  type CurseAction,
  type CurseDraft,
  type CurseManner,
  type CursePrivate,
  type CursePublic,
} from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useElapsed, useGamePublic } from "../../lib/useGame";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Dynamite } from "./Dynamite";
import { Target, fighterName } from "./Field";
import { HatKeeper } from "./Hat";
import { FxIcon } from "./Magic";
import { RunePad } from "./Rune";
import "./curse.css";

type Send = (a: CurseAction) => void;
type ById = Map<string, PlayerView>;

export function CursePlayer({ room, state, players, me, priv }: PlayerGameProps<CursePrivate>) {
  const g = useGamePublic<CursePublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  if (!g) return null;
  const send: Send = (a) => room.send(GameMsg.Action, a);
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const d = g.duels[g.duel];
  const inDuel = !!d && [d.a.id, d.b.id].includes(me.id);
  const m = g.magic;
  const wait = (title: string, text?: string) => <Watch room={room} emoji={m ? "🪄" : "🎩"} title={title} text={text} />;
  if (!priv) return wait("Дивись на екран");
  const rival = priv.rival ? fighterName(priv.rival, byId) : "";
  switch (g.phase) {
    case "dirt":
      if (priv.dirtDone) return wait("Компромат здано", "Чекаємо решту донощиків");
      return priv.dirt.length ? <Dirt g={g} priv={priv} byId={byId} send={send} /> : wait("Дивись на екран");
    case "roundIntro":
      if (!priv.rival) return wait("Дивись на екран");
      return wait(rival, g.kind === "bomb" ? `Твоя пара. ${m ? "Кипляче зілля" : "Динаміт"} уже в дорозі` : `Твоя пара ${m ? "цієї ночі" : "на цей світанок"}${priv.weak ? `. Болюче місце: ${priv.weak.text}` : ""}`);
    case "poison":
      return priv.rival ? <Poison key={g.round} g={g} priv={priv} rival={rival} send={send} /> : wait("Дивись на екран");
    case "write":
      return priv.rival ? <Write key={g.round} g={g} priv={priv} rival={rival} send={send} /> : wait("Дивись на екран");
    case "fight":
      return inDuel ? <Barrier key={g.duel} g={g} me={me} rival={rival} send={send} /> : wait("Слухай уважно", m ? "Потім скажеш, чиї чари дужчі" : "Зараз комусь доведеться відгавкуватись. Готуй підказку");
    case "snap":
      return inDuel ? <Snap key={`${g.round}-${g.duel}`} g={g} priv={priv} me={me} rival={rival} send={send} /> : <Whisper key={`${g.round}-${g.duel}`} g={g} priv={priv} byId={byId} send={send} wait={wait} />;
    case "echo":
      return wait(inDuel ? "Тримай удар" : "Слухай відповіді");
    case "clash":
      return inDuel ? <Clash g={g} priv={priv} me={me} rival={rival} send={send} /> : <Cheer g={g} byId={byId} send={send} wait={wait} />;
    case "bomb":
      return inDuel ? <Bomb key={`${g.round}-${g.duel}`} g={g} priv={priv} me={me} rival={rival} send={send} /> : <Crowd g={g} me={me} byId={byId} send={send} />;
    case "vote":
      return inDuel ? wait("Стій рівно", m ? "Зала вирішує, чиї чари дужчі" : "Зала вирішує, хто поліг") : <Vote g={g} priv={priv} byId={byId} send={send} />;
    case "fall": {
      const down = g.fall?.down.includes(me.id);
      const got = g.gained[me.id] ?? 0;
      const points = got ? `+${got} балів` : "";
      if (!inDuel) return wait("Дивись на екран", points || undefined);
      const by = d.a.id === me.id ? d.b.spell : d.a.spell;
      if (g.fall?.by === "bomb") return <Watch room={room} emoji={down ? "💥" : "🎩"} title={down ? "Бабах" : "Пронесло"} text={points || (down ? "Капелюх шукають" : undefined)} />;
      return <Watch room={room} emoji={down ? (m ? "💫" : "🪦") : m ? "🪄" : "🎩"} title={down ? (m ? "Тебе зачаровано" : "Лежимо") : m ? "Чари вдалися" : "Стоїмо"} text={[points, m && down && by && g.round < g.totalRounds ? `Наступної ночі: ${CURSE_FX[by.fx].hex}` : ""].filter(Boolean).join(". ") || undefined} />;
    }
    default:
      return wait("Дивись на екран", "Зараз пояснимо правила");
  }
}

function Head({ g, small, title }: { g: CursePublic; small: string; title: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-bold text-white/85">{small}</div>
        <div className="cu-title truncate text-xl">{title}</div>
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={52} />
    </div>
  );
}

/** Надсилає чернетку, щойно пальці перепочинуть: недописане теж рахується */
function useDraft(value: string, push: () => void, ms = 500) {
  const first = useRef(true);
  const fn = useRef(push);
  fn.current = push;
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => fn.current(), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
}

function Dirt({ g, priv, byId, send }: { g: CursePublic; priv: CursePrivate; byId: ById; send: Send }) {
  const [texts, setTexts] = useState<Record<number, string>>(() => Object.fromEntries(priv.dirt.map((d) => [d.id, d.text])));
  const flush = () => priv.dirt.forEach((d) => texts[d.id] !== d.text && send({ t: "dirt", id: d.id, text: texts[d.id] }));
  useDraft(JSON.stringify(texts), flush);
  const n = priv.dirt.filter((d) => (texts[d.id] ?? "").trim().length >= 3).length;
  return (
    <form
      className="cu cu-ph"
      data-testid="curse-dirt"
      data-magic={g.magic}
      onSubmit={(e) => {
        e.preventDefault();
        flush();
        buzz(30);
        send({ t: "dirtDone" });
      }}
    >
      <Head g={g} small="Суперник цілитиме саме сюди" title="Здай компромат" />
      {priv.dirt.map((d) => {
        const p = byId.get(d.about);
        return (
          <label key={d.id} className="cu-out flex flex-col gap-2">
            <span className="flex items-center gap-2">
              {p && <Avatar avatar={p.avatar} size={38} />}
              <span className="min-w-0">
                <b className="cu-title block truncate text-lg">{p?.name}</b>
                <span className="block text-[15px] leading-tight">{d.q}</span>
              </span>
            </span>
            <input className="cu-in" data-testid="dirt-input" autoComplete="off" maxLength={CURSE_MAX.dirt} placeholder="Правда або щось гірше" value={texts[d.id] ?? ""} onChange={(e) => setTexts((t) => ({ ...t, [d.id]: e.target.value }))} />
          </label>
        );
      })}
      <button className="cu-btn text-lg" data-on={n > 0} data-testid="dirt-done">
        {n === priv.dirt.length ? "Здати з тельбухами" : n ? "Здати, решту вигадайте самі" : "Не знаю, вигадайте самі"}
      </button>
    </form>
  );
}

function Poison({ g, priv, rival, send }: { g: CursePublic; priv: CursePrivate; rival: string; send: Send }) {
  const [word, setWord] = useState("");
  const ok = /^[а-щьюяґєії'’-]{3,}$/iu.test(word.trim());
  return (
    <form
      className="cu cu-ph"
      data-magic={g.magic}
      data-testid="curse-poison"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        buzz(30);
        send({ t: "poison", text: word.trim() });
        setWord("");
      }}
    >
      <Head g={g} small="Без цього слова до бар'єра не пустять" title={rival} />
      {priv.poisoned ? (
        <>
          <div className="cu-out text-center" data-testid="poison-sent">
            <span className="block text-sm opacity-80">Підкинуто</span>
            <b className="cu-title text-3xl">{priv.poisoned}</b>
          </div>
          <p className="text-center font-bold">Чекаємо решту. Нехай мучаться</p>
        </>
      ) : (
        <>
          <input className="cu-in text-center !text-2xl" data-testid="poison-input" autoFocus autoComplete="off" autoCapitalize="none" maxLength={CURSE_MAX.poison} placeholder="одне слово" value={word} onChange={(e) => setWord(e.target.value)} />
          <p className="text-center text-sm font-bold text-white/85">{word.trim() && !ok ? "Лише одне слово, українською, від трьох літер" : "Що важче вплести в лайку, то веселіше"}</p>
          <button className="cu-btn text-lg" data-on={ok} disabled={!ok} data-testid="poison-go">
            Підкинути
          </button>
        </>
      )}
    </form>
  );
}

function Check({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span className="cu-check" data-on={on}>
      {children}
    </span>
  );
}

function Write({ g, priv, rival, send }: { g: CursePublic; priv: CursePrivate; rival: string; send: Send }) {
  const [d, setD] = useState<CurseDraft>(priv.draft);
  const [manner, setManner] = useState<CurseManner>(priv.manner);
  const [spark, setSpark] = useState({ who: 0, wish: 0, spell: 0 });
  useDraft(JSON.stringify([d, manner]), () => !priv.ready && send({ t: "draft", ...d, manner }));
  const problem = curseProblem(d, { magic: g.magic, mustHave: priv.mustHave });
  const said = `${d.who} ${d.wish}`;
  const own = said.trim().length > 7 && !["who", "wish"].some((k) => priv.sparks[k as "who"].some((s) => said.toLowerCase().includes(s.toLowerCase())));
  if (priv.ready)
    return (
      <div className="cu cu-ph" data-magic={g.magic} data-testid="curse-ready">
        <Head g={g} small="Прокляття заряджено" title={rival} />
        <div className="cu-out">{curseText(d, priv.hex)}</div>
        <p className="text-center font-bold">{CURSE_MANNERS[manner].title}. Чекаємо решту</p>
        <button className="cu-btn" onClick={() => send({ t: "edit" })}>
          Переробити
        </button>
      </div>
    );
  const field = (k: "who" | "wish" | "spell", label: ReactNode, hint: string, alb?: boolean) => (
    <label className="block">
      <span className="mb-1 flex items-end justify-between gap-2">
        <b className="cu-title text-lg">{label}</b>
        {priv.sparks[k].length > 0 && (
          <button
            type="button"
            className="cu-spk"
            data-testid={`spark-${k}`}
            onClick={() => {
              buzz(12);
              setD((x) => ({ ...x, [k]: priv.sparks[k][spark[k] % priv.sparks[k].length].slice(0, CURSE_MAX[k]) }));
              setSpark((x) => ({ ...x, [k]: x[k] + 1 }));
            }}
          >
            Іскра
          </button>
        )}
      </span>
      {k === "spell" ? (
        <input className="cu-in" data-testid={`curse-${k}`} autoComplete="off" maxLength={CURSE_MAX[k]} placeholder={hint} value={d[k]} onChange={(e) => setD((x) => ({ ...x, [k]: e.target.value }))} />
      ) : (
        <textarea className="cu-in" rows={2} data-testid={`curse-${k}`} data-alb={alb ? "text" : undefined} maxLength={CURSE_MAX[k]} placeholder={hint} value={d[k]} onChange={(e) => setD((x) => ({ ...x, [k]: e.target.value }))} />
      )}
    </label>
  );
  return (
    <div className="cu cu-ph" data-magic={g.magic} data-testid="curse-write">
      <Head g={g} small={g.magic ? "Закляття для" : "Прокляття для"} title={rival} />
      {priv.hex && (
        <div className="cu-note" data-testid="curse-hex-note">
          <FxIcon fx={priv.hex} /> Тебе ще не відпустило: {CURSE_FX[priv.hex].hex}
        </div>
      )}
      {priv.weak && (
        <div className="cu-dirty" data-testid="curse-weak">
          <Target /> <span className="opacity-80">{priv.weak.q}</span> <b>{priv.weak.text}</b>
        </div>
      )}
      {g.magic && priv.fx && field("spell", <><FxIcon fx={priv.fx} /> Закляття: {CURSE_FX[priv.fx].title}</>, "вигадай назву")}
      {field("who", "Ти, …", "кого або що ти бачиш перед собою")}
      {field("wish", "Щоб …", "тобі… тебе… у тебе… чого бажаєш?", true)}
      <div className="flex flex-wrap gap-1.5">
        {priv.mustHave && <Check on={curseHas(said, priv.mustHave)}>є слово «{priv.mustHave}»</Check>}
        {priv.weak && <Check on={curseHurts(said, priv.weak.text)}>по болючому +{CURSE_POINTS.weak}</Check>}
        <Check on={own}>без іскор +{CURSE_POINTS.own}</Check>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {(Object.keys(CURSE_MANNERS) as CurseManner[]).map((m) => (
          <button key={m} className="cu-btn cu-word" data-on={manner === m} onClick={() => setManner(m)}>
            {CURSE_MANNERS[m].title}
          </button>
        ))}
      </div>
      <button className="cu-btn text-lg" data-on={!problem} disabled={!!problem} data-testid="curse-go" onClick={() => (buzz(30), send({ t: "ready", ...d, manner }))}>
        {problem ?? (g.magic ? "Змахнути паличкою" : "До бар'єра")}
      </button>
    </div>
  );
}

/** Біля бар'єра: поки клянуть тебе, тримаєш капелюх; поки клянеш ти, дмухаєш на чужий */
function Barrier({ g, me, rival, send }: { g: CursePublic; me: PlayerView; rival: string; send: Send }) {
  const elapsed = useElapsed(g, false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTurn(g.lineAt.filter((x) => elapsed() >= x).length), 150);
    return () => clearInterval(t);
  }); // elapsed щоразу новий, але рахує від того самого
  const d = g.duels[g.duel];
  const i = d.a.id === me.id ? 1 : 2;
  const [own, his] = i === 1 ? [d.a, d.b] : [d.b, d.a];
  if (!turn)
    return (
      <div className="cu cu-ph cu-mid" data-magic={g.magic}>
        <div className="cu-title text-3xl">Ти біля бар'єра</div>
        <p className="text-lg font-bold">Зараз {i === 1 ? `прозвучить твоє. Дмухай, хай злетить чужий ${g.magic ? "ковпак" : "капелюх"}!` : `клястимуть тебе. Тримай ${g.magic ? "ковпак" : "капелюх"}!`}</p>
      </div>
    );
  if (turn === i)
    return (
      <div className="cu cu-ph cu-mid" data-magic={g.magic} data-testid="curse-blow">
        <div className="cu-title text-2xl">{his.hat ? "Дмухай!" : "Злетів! Чиста робота"}</div>
        <p className="font-bold">{his.hat ? `${rival} ледве тримає ${g.magic ? "ковпак" : "капелюх"}` : "Тепер просто насолоджуйся"}</p>
        <button
          className="cu-blow"
          disabled={!his.hat || his.id === CURSE_NPC}
          data-testid="curse-gust"
          onPointerDown={() => {
            buzz(12);
            send({ t: "gust" });
          }}
        >
          <svg viewBox="0 0 120 80" aria-hidden>
            <path d="M8 26h66q18 0 18-12T78 4M8 42h92q14 0 14 14t-16 12M8 58h52q12 0 12 10t-12 9" fill="none" stroke="#1d1a26" strokeWidth="9" strokeLinecap="round" />
          </svg>
          {his.id === CURSE_NPC ? "Тітка Зоя пришпилила шпилькою" : "Фу-у-у"}
        </button>
      </div>
    );
  return (
    <div className="cu cu-ph cu-mid" data-magic={g.magic} data-testid="curse-keep">
      <div className="cu-title text-2xl">{own.hat ? `Тримай ${g.magic ? "ковпак" : "капелюх"}!` : "Полетів у туман"}</div>
      <p className="font-bold">{own.hat ? `Хилиться ліворуч — тисни праворуч. Втримаєш, матимеш +${CURSE_POINTS.hat}` : "Гідність там само"}</p>
      <HatKeeper me={me} magic={g.magic} gusts={g.gusts} lost={!own.hat} onLost={() => send({ t: "hat" })} />
    </div>
  );
}

function Snap({ g, priv, me, rival, send }: { g: CursePublic; priv: CursePrivate; me: PlayerView; rival: string; send: Send }) {
  const [text, setText] = useState(priv.snap);
  useDraft(text, () => !priv.snapDone && send({ t: "type", text }), 350);
  const d = g.duels[g.duel];
  const his = d.a.id === me.id ? d.b : d.a;
  const ok = text.trim().length >= 2;
  if (priv.snapDone)
    return (
      <div className="cu cu-ph" data-magic={g.magic} data-testid="snap-sent">
        <Head g={g} small="Відгавкнулись" title={rival} />
        <div className="cu-out">{priv.snap}</div>
      </div>
    );
  return (
    <form
      className="cu cu-ph"
      data-magic={g.magic}
      data-testid="curse-snap"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        buzz(30);
        send({ t: "snap", text });
      }}
    >
      <Head g={g} small={`${rival} каже тобі`} title="Відгавкнись!" />
      <div className="cu-dirty !text-[15px]">{his.text}</div>
      <textarea className="cu-in" rows={2} data-testid="snap-input" autoFocus maxLength={CURSE_MAX.snap} placeholder="Коротко й боляче" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="cu-btn text-lg" data-on={ok} disabled={!ok} data-testid="snap-go">
        Гавкнути
      </button>
      {priv.whispers.length > 0 && (
        <div className="flex flex-col gap-1.5" data-testid="curse-whispers">
          <b className="text-sm text-white/90">Зала шепоче, торкнись, щоб узяти</b>
          {priv.whispers.map((w) => (
            <button key={w.id} type="button" className="cu-btn cu-word text-left" data-testid="take-whisper" onClick={() => (buzz(12), setText(w.text))}>
              {w.text}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

type Wait = (title: string, text?: string) => ReactNode;

function Whisper({ g, priv, byId, send, wait }: { g: CursePublic; priv: CursePrivate; byId: ById; send: Send; wait: Wait }) {
  const d = g.duels[g.duel];
  const sides = [d.a, d.b].filter((f) => f.id !== CURSE_NPC);
  const [on, setOn] = useState(sides[0]?.id);
  const [text, setText] = useState("");
  if (priv.whispered) return wait("Шепнули", `Якщо це прозвучить уголос, матимеш +${CURSE_POINTS.whisper}`);
  const to = sides.find((f) => f.id === on) ?? sides[0];
  const heard = [d.a, d.b].find((f) => f !== to)?.text;
  return (
    <form
      className="cu cu-ph"
      data-magic={g.magic}
      data-testid="curse-whisper"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim().length < 2 || !to) return;
        buzz(20);
        send({ t: "whisper", on: to.id, text });
      }}
    >
      <Head g={g} small={`Прозвучить — +${CURSE_POINTS.whisper}`} title="Шепни відповідь" />
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${sides.length}, minmax(0, 1fr))` }}>
        {sides.map((f) => (
          <button key={f.id} type="button" className="cu-btn truncate" data-on={to?.id === f.id} data-testid="whisper-to" onClick={() => setOn(f.id)}>
            {fighterName(f.id, byId)}
          </button>
        ))}
      </div>
      <div className="cu-dirty !text-[15px]">{heard}</div>
      <input className="cu-in" data-testid="whisper-input" autoComplete="off" maxLength={CURSE_MAX.whisper} placeholder="Чим на це відповісти?" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="cu-btn text-lg" data-on={text.trim().length > 1} disabled={text.trim().length < 2} data-testid="whisper-go">
        Шепнути
      </button>
    </form>
  );
}

function Clash({ g, priv, me, rival, send }: { g: CursePublic; priv: CursePrivate; me: PlayerView; rival: string; send: Send }) {
  const d = g.duels[g.duel];
  const i = d.a.id === me.id ? 0 : 1;
  const c = g.clash!;
  // Не чекаємо сервера: наступна руна з'являється одразу
  const [n, setN] = useState(c.runes[i]);
  const at = Math.max(n, c.runes[i]);
  if (c.winner !== null)
    return (
      <div className="cu cu-ph cu-mid" data-magic="true">
        <div className="cu-title text-3xl">{c.winner === me.id ? "Твій промінь дужчий" : c.winner ? "Промінь гасне" : "Рівно посередині"}</div>
      </div>
    );
  return (
    <div className="cu cu-ph" data-magic="true" data-testid="curse-clash">
      <Head g={g} small={`Проти тебе ${rival}`} title="Обводь руни!" />
      <Beam v={i ? -c.beam : c.beam} />
      {priv.runes[at] && (
        <RunePad
          id={priv.runes[at]}
          next={priv.runes[at + 1]}
          onDraw={(acc) => {
            send({ t: "rune", n: at, acc });
            setN(at + 1);
          }}
        />
      )}
    </div>
  );
}

/** Хто кого тисне: заповнене — наше */
const Beam = ({ v }: { v: number }) => (
  <div className="cu-bar" aria-hidden>
    <i style={{ width: `${50 + v * 50}%` }} />
  </div>
);

function Cheer({ g, byId, send, wait }: { g: CursePublic; byId: ById; send: Send; wait: Wait }) {
  const d = g.duels[g.duel];
  if (g.clash?.winner !== null) return wait("Дивись на екран");
  return (
    <div className="cu cu-ph" data-magic="true" data-testid="curse-cheer">
      <Head g={g} small="Тицяй, поки не скінчиться сила" title="Підживи промінь" />
      {[d.a, d.b].map((f) => (
        <button key={f.id} className="cu-btn flex-1 text-2xl" style={{ minHeight: 120, background: f.spell ? CURSE_FX[f.spell.fx].color : undefined }} data-testid="cheer" onPointerDown={() => (buzz(10), send({ t: "cheer", on: f.id }))}>
          {f.spell && <FxIcon fx={f.spell.fx} />} {fighterName(f.id, byId)}
        </button>
      ))}
    </div>
  );
}

function Bomb({ g, priv, me, rival, send }: { g: CursePublic; priv: CursePrivate; me: PlayerView; rival: string; send: Send }) {
  const b = g.bomb!;
  const mine = b.holder === me.id;
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const mineLines = b.lines.filter((l) => l.by === me.id && !l.bad).length;
  // Чистимо поле лише коли лайка полетіла: набране наперед не пропадає
  useEffect(() => setText(""), [mineLines]);
  useEffect(() => {
    if (!mine) return;
    buzz([60, 40, 60]);
    input.current?.focus();
  }, [mine]);
  useEffect(() => setNote(null), [text, b.letter, mine]);
  const last = b.lines.at(-1);
  return (
    <form
      className="cu cu-ph cu-hot"
      data-magic={g.magic}
      data-mine={mine}
      data-stage={b.stage}
      data-testid="curse-bomb"
      onSubmit={(e) => {
        e.preventDefault();
        if (!mine) return setNote(`Зачекай, ${g.magic ? "зілля" : "динаміт"} ще не в тебе`);
        const bad = curseBombProblem(text, b.letter, b.lines.map((l) => l.text));
        if (bad) return setNote(bad);
        buzz(30);
        send({ t: "bomb", text });
      }}
    >
      <div className="flex items-center gap-3">
        <span className="w-20 shrink-0">
          <Dynamite stage={b.stage} magic={g.magic} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="cu-title text-2xl leading-tight">{mine ? (last?.bad ? "Халтура! Ще раз" : "У тебе в руках!") : "Пронесло!"}</div>
          <div className="truncate font-bold text-white/90">{mine ? "Лайка на літеру" : `Зараз думає ${rival}`}</div>
        </div>
        {mine && (
          <span className="cu-letter" data-testid="curse-letter" data-letter={b.letter}>
            {b.letter.toUpperCase()}
          </span>
        )}
      </div>
      {last && !mine && <div className="cu-dirty !text-[15px]">{last.text}</div>}
      <input ref={input} className="cu-in !text-xl" data-testid="bomb-input" autoFocus autoComplete="off" enterKeyHint="send" maxLength={CURSE_MAX.bomb} placeholder={mine ? `на «${b.letter.toUpperCase()}»` : "тримай палець напоготові"} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="min-h-5 text-center text-sm font-bold text-[#ffd9cc]">{note ?? (mine ? priv.bombError : null)}</p>
      <button className="cu-btn text-xl" data-on={mine} data-testid="bomb-go">
        Кинути
      </button>
      {mine && (
        <button type="button" className="py-1 text-sm font-bold text-white underline" data-testid="bomb-letter" onClick={() => send({ t: "letter" })}>
          Інша літера, але гніт покоротшає
        </button>
      )}
    </form>
  );
}

/** Зала під час динаміту: хвалить, бракує й підливає гасу */
function Crowd({ g, me, byId, send }: { g: CursePublic; me: PlayerView; byId: ById; send: Send }) {
  const b = g.bomb!;
  const [seen, setSeen] = useState<number[]>([]);
  const shown = b.lines.map((l, n) => ({ ...l, n })).slice(-3).reverse();
  return (
    <div className="cu cu-ph" data-magic={g.magic} data-testid="curse-crowd">
      <div className="flex items-center gap-3">
        <span className="w-16 shrink-0">
          <Dynamite stage={b.stage} magic={g.magic} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-white/85">{g.magic ? "Зілля" : "Динаміт"} тримає</div>
          <div className="cu-title truncate text-xl">{fighterName(b.holder, byId)}</div>
        </div>
        <span className="cu-letter">{b.letter.toUpperCase()}</span>
      </div>
      {!shown.length && <p className="py-4 text-center font-bold">Щойно хтось лайнеться, оціни: «Влучило» дає автору +{CURSE_POINTS.hit}, а «Халтура» від більшості вертає {g.magic ? "зілля" : "динаміт"}</p>}
      {shown.map((l, i) => {
        const done = l.hits.includes(me.id) || seen.includes(l.n) || l.bad;
        return (
          <div key={`${l.n}-${l.bad}`} className="cu-out !min-h-0" data-old={i > 0}>
            <div className="text-xs font-bold opacity-75">{fighterName(l.by, byId)}</div>
            <div className="text-lg leading-tight">{l.text}</div>
            {l.bad ? (
              <b className="text-sm text-[#b5483c]">Халтура, перероблює</b>
            ) : (
              <div className="mt-2 flex gap-2">
                <button className="cu-btn cu-word flex-1" data-on={l.hits.includes(me.id)} disabled={done} data-testid="react-good" onClick={() => (buzz(15), send({ t: "react", n: l.n, good: true }))}>
                  Влучило
                </button>
                {i === 0 && (
                  <button className="cu-btn cu-word flex-1" disabled={done} data-testid="react-bad" onClick={() => (buzz(15), setSeen((s) => [...s, l.n]), send({ t: "react", n: l.n, good: false }))}>
                    Халтура
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      <button className="cu-btn mt-auto text-lg" style={{ background: "#ff9a3c" }} disabled={b.gas.includes(me.id)} data-testid="curse-gas" onClick={() => (buzz([20, 20, 60]), send({ t: "gas" }))}>
        {b.gas.includes(me.id) ? (g.magic ? "Перцю вже підсипано" : "Гас уже підлито") : g.magic ? "Підсипати перцю (раз на дуель)" : "Підлити гасу (раз на дуель)"}
      </button>
    </div>
  );
}

function Vote({ g, priv, byId, send }: { g: CursePublic; priv: CursePrivate; byId: ById; send: Send }) {
  const d = g.duels[g.duel];
  return (
    <div className="cu cu-ph" data-magic={g.magic} data-testid="curse-vote">
      <Head g={g} small={g.magic ? "Голосуй за закляття" : "Голосуй за прокляття"} title={g.magic ? "Чиї чари дужчі?" : "Хто болючіше?"} />
      {[d.a, d.b].map((f) => (
        <button key={f.id} className="cu-btn py-3 text-left" data-testid="curse-pick" data-on={priv.vote === f.id} onClick={() => (buzz(20), send({ t: "vote", on: f.id }))}>
          <b className="cu-title block text-lg">{fighterName(f.id, byId)}</b>
          <span className="break-words">{f.text}</span>
          {f.snap && <span className="mt-1.5 block border-l-4 border-[#b5483c] pl-2 text-[15px] break-words">{f.snap}</span>}
        </button>
      ))}
    </div>
  );
}
