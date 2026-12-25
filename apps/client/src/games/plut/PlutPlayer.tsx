import { useEffect, useMemo, useState } from "react";
import { GameMsg, PL_COLORS, PL_POINTS, PL_SIDES, type PlAction, type PlPublic, type PlSide } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import { useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { MiniScores, Watch } from "../common";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { askLine, Cutlery, ChefIcon, Hand, PhoneIcon, Plate, SIDE_BG, TwoHands } from "./parts";
import { outText } from "./PlutHost";
import { Touch } from "./Touch";
import "./plut.css";

/** Стільки телефон на столі показує, хто впав: пальці ще на екрані, і кнопки під ними натиснулися б самі */
const FALL_MS = 2200;

const full = {
  on: () => void document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {}),
  off: () => void (document.fullscreenElement && document.exitFullscreen().catch(() => {})),
};

export function PlutPlayer({ room, state, players, me }: PlayerGameProps) {
  const g = useGamePublic<PlPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const t = g?.tables.find((x) => x.ids.includes(me.id));
  const out = !!t?.out;
  const [fallen, setFallen] = useState(false);
  useEffect(() => {
    if (!out) return setFallen(false);
    const id = setTimeout(() => setFallen(true), FALL_MS);
    return () => clearTimeout(id);
  }, [out, g?.round]);
  const onTable = g?.phase === "play" && t?.device === me.id && !(out && fallen);
  useEffect(() => {
    if (onTable) return full.off;
  }, [onTable]);
  if (!g) return null;
  const send = (a: PlAction) => room.send(GameMsg.Action, a);
  switch (g.phase) {
    case "intro":
      return <Watch room={room} emoji={<Icon><TwoHands /></Icon>} title="Пальцеплут" text="Телефон ляже між вами двома. Ставте пальці, куди скаже ведучий, і не відпускайте" />;
    case "seat":
      return <Seat g={g} me={me} byId={byId} send={send} />;
    case "play":
      if (onTable && t) return <Touch key={g.round} g={g} t={t} byId={byId} paused={!!state.paused} send={send} />;
      if (t && !t.out) return <Mate g={g} me={me} byId={byId} />;
      return <Order g={g} me={me} byId={byId} send={send} />;
    case "result":
      return (
        <Watch room={room} emoji={<Icon>{t ? <TwoHands /> : <ChefIcon />}</Icon>} title={g.gained[me.id] ? `+${g.gained[me.id]}` : "Цього разу без балів"} text={t?.out ? outText(g, t, byId) : "Кухня зачинена до наступного раунду"}>
          <MiniScores players={players} />
        </Watch>
      );
    case "final":
      return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  }
}

const Icon = ({ children }: { children: React.ReactNode }) => <div className="plt !bg-transparent h-28 w-44 [&>svg]:mx-auto">{children}</div>;

const Side = ({ s }: { s: PlSide }) => (
  <span className="plt-pill px-3 py-0.5" style={{ background: SIDE_BG[s] }}>
    <span className="h-6 w-3">
      <Cutlery side={s} />
    </span>
    {PL_SIDES[s]}
  </span>
);

interface P {
  g: PlPublic;
  me: PlayerView;
  byId: Map<string, PlayerView>;
}

// ---------- Розсадка ----------

function Seat({ g, me, byId, send }: P & { send: (a: PlAction) => void }) {
  const t = g.tables.find((x) => x.ids.includes(me.id));
  if (!t)
    return (
      <div className="plt plt-cloth plt-ph items-center justify-center text-center">
        <div className="plt-box flex flex-col items-center gap-2 p-4">
          <div className="h-20 w-20">
            <ChefIcon />
          </div>
          <b className="plt-d text-2xl">Кухня твоя</b>
          <p className="leading-snug">Цього раунду пари не вистачило, тож кольори замовляєш ти. Стіл посипався на твоєму замовленні — бали твої</p>
        </div>
      </div>
    );
  const s = (t.ids[0] === me.id ? 0 : 1) as PlSide;
  const mate = byId.get(t.ids[1 - s]);
  const mine = t.device === me.id;
  return (
    <div className="plt plt-cloth plt-ph" data-testid="plut-seat">
      <div className="plt-box flex items-center gap-3 p-3">
        <Avatar avatar={mate?.avatar ?? 0} size={56} seed={mate?.joinedAt} />
        <div className="min-w-0 flex-1">
          <div className="text-sm">{g.duet ? "Твоя пара" : "Навпроти тебе"}</div>
          <b className="plt-d block truncate text-xl leading-tight">{mate?.name}</b>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={52} />
      </div>
      <div className="plt-box flex flex-1 flex-col items-center justify-center gap-2 p-3 text-center">
        <div className="h-20 w-20">
          <PhoneIcon />
        </div>
        {mine ? (
          <>
            <b className="plt-d text-2xl leading-tight">Поклади телефон на стіл між вами</b>
            <p className="leading-snug">Низом до того, хто грає за Ложки. Грає одна рука, друга відпочиває</p>
          </>
        ) : (
          <>
            <b className="plt-d text-2xl leading-tight">Телефон кладе {byId.get(t.device ?? "")?.name}</b>
            <p className="leading-snug">Свій прибери подалі й сідай навпроти</p>
          </>
        )}
        <div className="flex items-center gap-2">
          Твій бік: <Side s={s} />
        </div>
      </div>
      {t.ready ? (
        <div className="plt-box plt-d p-3 text-center text-xl">Готово, чекаємо на решту</div>
      ) : mine ? (
        <button
          type="button"
          className="plt-btn plt-d"
          data-testid="plut-ready"
          onClick={() => {
            buzz(30);
            full.on();
            send({ type: "ready" });
          }}
        >
          Сіли, граємо
        </button>
      ) : (
        <button type="button" className="plt-btn plt-d !bg-[var(--pc)] !text-base !text-[var(--pi)]" data-testid="plut-device" onClick={() => send({ type: "device" })}>
          Краще на моєму телефоні
        </button>
      )}
    </div>
  );
}

// ---------- Напарник: гра на чужому телефоні ----------

function Mate({ g, me, byId }: P) {
  const t = g.tables.find((x) => x.ids.includes(me.id))!;
  const s = (t.ids[0] === me.id ? 0 : 1) as PlSide;
  const ask = g.call?.asks[s];
  const a = ask ? askLine(ask) : null;
  return (
    <div className="plt plt-cloth plt-ph items-center justify-center text-center" data-testid="plut-mate">
      <div className="plt-box flex w-full flex-col items-center gap-3 p-4">
        <Side s={s} />
        {ask && a && t.need[s] ? (
          <>
            <div className="flex items-center gap-2">
              <span className="h-24 w-24">
                <Hand finger={ask.finger} was={ask.was} />
              </span>
              <Plate color={ask.color} className="h-24 w-24" />
            </div>
            <b className="plt-d text-3xl leading-tight">
              {a.finger} на {a.color.on}
            </b>
          </>
        ) : (
          <b className="plt-d text-2xl leading-tight">Тримай, не відпускай</b>
        )}
        <p>Стіл — телефон, який лежить між вами: {byId.get(t.device ?? "")?.name}</p>
      </div>
    </div>
  );
}

// ---------- Кухня: замовити колір на наступну команду ----------

function Order({ g, me, byId, send }: P & { send: (a: PlAction) => void }) {
  const chef = g.chef === me.id;
  const mine = g.orders[me.id];
  const alive = g.tables.some((t) => !t.out);
  const last = g.call && !g.call.by.includes(me.id) ? null : g.call;
  const names = g.tables.filter((t) => !t.out).map((t) => t.ids.map((id) => byId.get(id)?.name).join(" і "));
  return (
    <div className="plt plt-cloth plt-ph" data-testid="plut-order">
      <div className="plt-box flex items-center gap-3 p-3">
        <span className="h-12 w-12 shrink-0">
          <ChefIcon />
        </span>
        <div className="min-w-0 leading-tight">
          <b className="plt-d block text-xl">{alive ? "Замов наступний колір" : "Столи прибрано"}</b>
          <span className="text-sm">
            {!alive ? "Дивись на екран" : last ? "Твоє замовлення вже на столі!" : chef ? `Стіл посиплеться на твоєму кольорі: до +${PL_POINTS.chef * g.mult}` : `Стіл посиплеться на твоєму кольорі: +${PL_POINTS.cook * g.mult}`}
          </span>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        {PL_COLORS.map((c, i) => (
          <button
            key={c.id}
            type="button"
            disabled={!alive}
            className="plt-order disabled:opacity-50"
            data-on={mine === i}
            data-testid={`plut-order-${i}`}
            onClick={() => {
              buzz(20);
              send({ type: "order", color: i });
            }}
          >
            <Plate color={i} className="h-20 w-20" />
            <b className="plt-d text-lg leading-none">{c.on}</b>
            <span className="px-1 text-center text-xs leading-tight">{c.food}</span>
          </button>
        ))}
      </div>
      {alive && <p className="plt-pill justify-center px-3 py-1 text-center text-sm">За столом: {names.join("; ")}</p>}
    </div>
  );
}
