import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CIT, CIT_RARE, CIT_TWISTS, citKm, GameMsg, type HallPrivate, type CitAction, type CitPrivate, type CitPublic } from "@vechirka/shared";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import "./cities.css";

interface Props {
  g: CitPublic;
  priv: CitPrivate;
  me: PlayerView;
  name: (id: string | null | undefined) => string;
  send: (a: CitAction) => void;
}
const up = (s: string) => s.toLocaleUpperCase("uk");

export function CitiesPlayer({ room, state, players, me, priv }: PlayerGameProps<CitPrivate>) {
  const g = useGamePublic<CitPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <div className="ct ct-ph" />;
  const send = (a: CitAction) => {
    buzz(15);
    room.send(GameMsg.Action, a);
  };
  const p: Props = { g, priv, me, name: (id) => players.find((x) => x.id === id)?.name ?? "Автопілот", send };
  return (
    <div className="ct ct-ph" data-testid="cit-phone">
      {priv.canWrite ? <Write key={`${g.round}-${g.phase}`} {...p} /> : <Wait {...p} />}
      {/* Під карткою ставки на малому екрані місця на реакції вже нема */}
      {!priv.canWrite && g.phase !== "turn" && !(priv as { hall?: HallPrivate }).hall?.myBet && (
        <div className="mt-auto">
          <ReactionBar room={room} />
        </div>
      )}
    </div>
  );
}

function Clock({ g }: { g: CitPublic }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  if (!active) return null;
  return (
    <b className="shrink-0 tabular-nums" style={{ fontSize: 30, color: seconds <= 5 ? "#ff8a6b" : "#fff" }}>
      {seconds}
    </b>
  );
}

/** Усе потрібне — у верхніх 280 пікселях: нижче лежить клавіатура */
function Write({ g, priv, send }: Props) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const note = priv.note;
  useEffect(() => {
    if (note) buzz(note.kind === "maybe" ? 30 : [40, 40, 40]);
  }, [note?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const { seconds } = useCountdown({ endsAt: priv.helpAt, duration: 1 }, g.serverNow);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send({ t: "name", text });
    input.current?.focus();
  };
  const bonus = g.twist ? CIT_TWISTS[g.twist] : null;
  return (
    <>
      <div className="flex items-center gap-3">
        <span className="ct-sign shrink-0" style={{ width: 66, height: 66, fontSize: 50 }} data-testid="cit-ph-letter">
          {up(g.letter)}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <b className="block text-xl">{g.phase === "steal" ? "Перехоплюй рейс!" : `Місто на «${up(g.letter)}»`}</b>
          <span className="ct-s block truncate">Летимо з: {g.from?.name}</span>
        </div>
        <Clock g={g} />
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <input
          ref={input}
          className="ct-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`${up(g.letter)}…`}
          maxLength={CIT.maxText}
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          data-testid="cit-input"
        />
        <button className="ct-go shrink-0" style={{ width: 104 }} disabled={!text.trim()} data-testid="cit-send">
          Летіти
        </button>
      </form>
      {note &&
        (note.kind === "maybe" ? (
          <button className="ct-maybe" onClick={() => send({ t: "maybe" })} data-testid="cit-maybe">
            <span>Може, це {note.maybe}?</span>
            <b>Так, летіти</b>
          </button>
        ) : (
          <p className="ct-warn" key={note.n} data-testid="cit-note">
            {note.text}
          </p>
        ))}
      {(bonus || g.double) && (
        <p className="ct-s">
          <b style={{ color: "#ffc814" }}>{bonus ? bonus.title : g.mode === "chain" ? "Останнє коло" : "Останній рейс"}.</b> {bonus ? (g.area === "ukraine" && bonus.ua) || bonus.text : "Усі бали подвійні"}
        </p>
      )}
      {g.phase !== "steal" &&
        (priv.help ? (
          <div className="flex flex-col gap-2">
            <span className="ct-s">Готові квитки, але за півціни:</span>
            {priv.help.map((h, i) => (
              <button key={h.name} className="ct-ticket" onClick={() => send({ t: "ticket", i })} data-testid="cit-ticket">
                <b>{h.name}</b>
                <span>{h.place}</span>
              </button>
            ))}
          </div>
        ) : (
          <button className="ct-soft" disabled={seconds > 0} onClick={() => send({ t: "help" })} data-testid="cit-help">
            {seconds > 0 ? `Готові квитки за ${seconds} с` : "Нічого не спадає на думку"}
          </button>
        ))}
    </>
  );
}

function Middle({ title, text, children, big }: { title: string; text?: ReactNode; children?: ReactNode; big?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <h2 className="ct-h" style={{ fontSize: big ? 56 : 28 }}>
        {title}
      </h2>
      {text && <p className="ct-s max-w-xs">{text}</p>}
      {children}
    </div>
  );
}

/** Посадковий талон: що назвалося і скільки це кілометрів */
function Pass({ g, priv, points }: { g: CitPublic; priv: CitPrivate; points?: number }) {
  const m = priv.mine;
  if (!m) return null;
  return (
    <div className="ct-pass" data-testid="cit-pass">
      <span className="ct-pass-top">Посадковий талон</span>
      <b style={{ fontSize: m.name.length > 16 ? 21 : m.name.length > 11 ? 26 : 34, lineHeight: 1.05 }}>{m.name}</b>
      <span>{m.place}</span>
      <div className="grid w-full grid-cols-2 gap-2 border-t-2 border-dashed border-[#16202b55] pt-3 text-left text-sm">
        <span>
          Відстань
          <br />
          <b className="text-lg">{citKm(m.km)}</b>
        </span>
        <span>
          {points === undefined ? "Рідкісність" : "Бали"}
          <br />
          <b className="text-lg">{points === undefined ? CIT_RARE[m.rare - 1] : `+${points}`}</b>
        </span>
      </div>
      {(m.half || g.bird) && points === undefined && <span className="text-sm">{m.half ? "Готовий квиток: половина балів" : ""}</span>}
    </div>
  );
}

function Wait({ g, priv, me, name }: Props) {
  const row = g.rows.find((r) => r.by === me.id);
  switch (g.phase) {
    case "intro":
      return <Middle title="Міста" text={g.mode === "chain" ? "Коли твоя черга, назви місто на останню літеру попереднього. Не встигнеш, і рейс перехоплять." : g.mode === "ukraine" ? "Назви українське місто чи селище на останню літеру попереднього. Що далі й рідкісніше, то більше балів." : "Назви місто на останню літеру попереднього. Що далі й рідкісніше, то більше балів."} />;
    case "letter":
      return (
        <Middle title={`Далі на «${up(g.letter)}»`} text={`Ми тут: ${g.from?.name}, ${g.from?.place}`}>
          <span className="ct-sign" style={{ width: 132, height: 132, fontSize: 100 }}>
            {up(g.letter)}
          </span>
          {(g.twist || g.double) && (
            <p className="ct-s max-w-xs">
              <b style={{ color: "#ffc814" }}>{g.twist ? CIT_TWISTS[g.twist].title : "Останній рейс"}.</b> {g.twist ? (g.area === "ukraine" && CIT_TWISTS[g.twist].ua) || CIT_TWISTS[g.twist].text : "Усі бали подвійні"}
            </p>
          )}
        </Middle>
      );
    case "answer":
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <Pass g={g} priv={priv} />
          <p className="ct-s">{g.bird === me.id ? "Птах у двигуні! Рейс летить, але коштує на сотню менше." : "Твій рейс у небі. Назву решта побачить на табло."}</p>
        </div>
      );
    case "board":
      return priv.mine && row ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <Pass g={g} priv={priv} points={row.points} />
          <p className="ct-s">
            {row.twins > 1 ? "Крісло на двох: бали навпіл. " : ""}Штампів у паспорті: {priv.stamps}
          </p>
        </div>
      ) : (
        <Middle title="Рейс не відбувся" text="Цього разу без балів. Наступна літера буде добріша." />
      );
    case "turn":
      return (
        <Middle title={g.next === me.id ? "Готуйся: далі ти" : `Черга: ${name(g.turn)}`} text={`Місто на «${up(g.letter)}». Якщо час вийде, рейс можна перехопити.`}>
          <Clock g={g} />
        </Middle>
      );
    case "steal":
      return <Middle title="Рейс пішов без тебе" text="Тепер його можуть перехопити інші." />;
    case "landed": {
      const r = g.rows[0];
      if (r && row)
        return (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <Pass g={g} priv={priv} points={r.points} />
          </div>
        );
      return <Middle title={r?.name ?? ""} text={r ? `${r.by ? name(r.by) : "Автопілот"}. ${r.place}, ${citKm(r.km)}` : ""} />;
    }
    case "trip":
      return <Middle title={citKm(g.totalKm)} text={`Ось такий маршрут. ${g.area === "world" ? "Країн" : "Областей"} у твоєму паспорті: ${priv.stamps}`} />;
    default:
      return null;
  }
}
