import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { GameMsg, ROBOTS, ROB_COLORS, ROB_COLOR_NAMES, ROB_KINDS, ROB_PARTS, ROB_TEAMS, ROB_TWISTS, type RobAction, type RobKind, type RobPrivate, type RobPublic } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { Joystick } from "../../components/Joystick";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { robotPic, withRobots } from "./RobotsHost";
import "./robots.css";

const act = (room: Room, a: RobAction) => room.send(GameMsg.Action, a);

export function RobotsPlayer({ room, state, players, me, priv }: PlayerGameProps<RobPrivate>) {
  const g = useGamePublic<RobPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv || !g.order.includes(me.id)) return <Watch room={room} emoji="🤖" title="Дивись на екран" text="Арена вже зайнята — наступна гра твоя!" />;
  const color = ROB_COLORS[priv.color];
  const shell = (children: ReactNode, mood = "") => (
    <div className="rb rb-ph" data-mood={mood} data-testid="robots-phone" style={{ ["--c" as string]: color }}>
      {children}
    </div>
  );

  if (g.phase === "intro")
    return shell(
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <img src={robotPic(priv.kind, priv.color)} alt="" className="w-[70%] max-w-64" />
        <h2 className="rb-t">Твій колір — {ROB_COLOR_NAMES[priv.color]}</h2>
        <p className="rb-s">Зараз обереш машину. Далі просто: джойстик веде, велика кнопка б'є, ривок таранить.</p>
      </div>,
    );
  if (g.phase === "garage") return shell(<Garage key={g.round} room={room} g={g} priv={priv} team={g.teams ? g.teams[priv.color] : null} />);
  if (g.phase === "roundEnd" && g.result) {
    const r = g.result;
    const won = r.winners.includes(me.id);
    const best = r.team !== null ? ROB_TEAMS[r.team].title : withRobots(players, g).get(r.winners[0])?.name;
    return shell(
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
        <img src={robotPic(priv.kind, priv.color)} alt="" className="w-[62%] max-w-60" style={{ filter: won ? undefined : "grayscale(.8) brightness(.6)" }} />
        <h2 className="rb-t">{won ? "Арена твоя!" : g.alive.includes(me.id) ? "Живцем, але не першим номером" : "Цього разу — на запчастини"}</h2>
        {!won && <p className="rb-s">Раунд забирає {best}</p>}
        <p className="rb-t" style={{ fontSize: 40, color: "var(--sun)" }}>
          +{r.gained[me.id] ?? 0}
        </p>
      </div>,
    );
  }
  return shell(<Controller room={room} g={g} priv={priv} color={color} />, priv.state === "gone" ? "sky" : priv.state === "back" ? "back" : priv.hp < priv.maxHp * 0.3 ? "low" : "");
}

// ---------- Гараж ----------

function Garage({ room, g, priv, team }: { room: Room; g: RobPublic; priv: RobPrivate; team: number | null }) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const parts = priv.offer.length > 0;
  const [tab, setTab] = useState<"part" | "kind">(parts ? "part" : "kind");
  const s = ROBOTS[priv.kind];
  // На телефоні вибір видно одразу, не чекаючи відповіді сервера
  const [mine, setMine] = useState<RobKind>(priv.kind);
  useEffect(() => setMine(priv.kind), [priv.kind]);
  if (priv.ready)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
        <img src={robotPic(priv.kind, priv.color)} alt="" className="w-[70%] max-w-64" />
        <h2 className="rb-t">{s.title} — на старт!</h2>
        <p className="rb-s">{s.how}</p>
        {priv.picked && <p className="rb-s">Прикручено: {ROB_PARTS[priv.picked].title.toLowerCase()}</p>}
        <p className="rb-s opacity-70">Чекаємо на решту: {seconds} с</p>
      </div>
    );
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="rb-t">{tab === "part" ? "Бери запчастину" : "Обери машину"}</h2>
        <span className="rb-t tabular-nums" style={{ color: seconds <= 5 ? "#ff6a4a" : "var(--sun)" }}>
          {seconds}
        </span>
      </div>
      {team !== null && (
        <p className="rb-s">
          Твоя команда — <b style={{ color: ROB_TEAMS[team].color }}>{ROB_TEAMS[team].title}</b>
        </p>
      )}
      {tab === "part" ? (
        <>
          <button className="rb-mine" onClick={() => setTab("kind")} data-testid="rob-change">
            <img src={robotPic(mine, priv.color)} alt="" />
            <span className="min-w-0 flex-1 text-left">
              <b className="block">{ROBOTS[mine].title}</b>
              <small>{ROBOTS[mine].weapon}</small>
            </span>
            <em>Змінити</em>
          </button>
          <div className="flex flex-1 flex-col gap-2">
            {priv.offer.map((p) => (
              <button key={p} className="rb-part" data-on={priv.picked === p} data-testid="rob-part" onClick={() => (buzz(15), act(room, { t: "part", part: p }))}>
                <b>{ROB_PARTS[p].title}</b>
                <span>{ROB_PARTS[p].text}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {ROB_KINDS.map((k) => (
              <button key={k} className="rb-kind" data-on={mine === k} data-testid={`rob-kind-${k}`} onClick={() => (buzz(15), setMine(k), act(room, { t: "kind", kind: k }))}>
                <img src={robotPic(k, priv.color)} alt="" />
                <span>{ROBOTS[k].title}</span>
              </button>
            ))}
          </div>
          <div className="rb-show">
            <img src={robotPic(mine, priv.color)} alt="" />
            <b className="rb-t">{ROBOTS[mine].weapon}</b>
            <p className="rb-s">{ROBOTS[mine].text}</p>
            <div className="rb-bars">
              {(["armor", "speed", "damage"] as const).map((b) => (
                <span key={b}>
                  {{ armor: "Броня", speed: "Швидкість", damage: "Шкода" }[b]}
                  <i>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <em key={n} className={n <= ROBOTS[mine].bars[b] ? "on" : ""} />
                    ))}
                  </i>
                </span>
              ))}
            </div>
          </div>
        </>
      )}
      <button
        className="rb-go"
        disabled={parts && !priv.picked && tab === "part"}
        data-testid="rob-ready"
        onClick={() => {
          buzz(20);
          if (parts && tab === "kind") setTab("part");
          else act(room, { t: "ready" });
        }}
      >
        {parts && tab === "kind" ? "До запчастин" : parts && !priv.picked ? "Спершу запчастина" : "Готово"}
      </button>
    </div>
  );
}

// ---------- Бій ----------

function Controller({ room, g, priv, color }: { room: Room; g: RobPublic; priv: RobPrivate; color: string }) {
  useWakeLock();
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (p.state !== "gone" && priv.state === "gone") buzz([250, 60, 350]);
    else if (p.state !== "air" && priv.state === "air") buzz([40, 30, 40, 30, 120]);
    else if (p.state === "air" && priv.state !== "air") buzz(120);
    else if (priv.hits > p.hits) buzz(p.hp - priv.hp > 14 ? 130 : 60);
    else if (priv.landed > p.landed) buzz([18, 20, 18]);
    else if (!p.rage && priv.rage) buzz([20, 30, 20, 30, 60]);
    prev.current = priv;
  }, [priv]);

  const s = ROBOTS[priv.kind];
  const twist = g.twist && ROB_TWISTS[g.twist];
  const gone = priv.state === "gone";
  const hp = Math.max(0, priv.hp / priv.maxHp);
  const note = !g.live
    ? { t: twist ? twist.title : `${s.title}, на позицію`, s: twist ? twist.text : `${s.how}. Твій колір — ${ROB_COLOR_NAMES[priv.color]}` }
    : gone
      ? { t: "Ти на дроні", s: "Наводь приціл і скидай гайку. Влучання дає бали" }
      : priv.state === "back"
        ? { t: "Колеса догори!", s: "Тисни велику кнопку, щоб перевернутися швидше" }
        : priv.rage
          ? { t: "Лють!", s: "Кілька секунд б'єш у півтора раза дужче" }
          : hp < 0.3
            ? { t: "Тримається на болтах", s: "Білий ящик із хрестом лагодить" }
            : { t: s.title, s: s.how };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <div className="rb-note" data-testid="rob-note">
        <img src={robotPic(priv.kind, priv.color)} alt="" style={{ filter: gone ? "grayscale(1) brightness(.5)" : undefined }} />
        <div className="min-w-0 flex-1">
          <b className="rb-t block" style={{ fontSize: 19 }}>
            {note.t}
          </b>
          <span className="rb-s block" style={{ fontSize: 13.5, lineHeight: 1.25 }}>
            {note.s}
          </span>
          {!gone && (
            <span className="rb-hp">
              <i style={{ width: `${hp * 100}%`, background: hp > 0.55 ? "#7be08a" : hp > 0.28 ? "#ffc21a" : "#ff4b3e" }} />
            </span>
          )}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-end justify-between gap-2.5 pb-[min(2.5rem,5dvh)]">
        <Joystick room={room} color={color} label={<span className="block h-3 w-3 rounded-full bg-black/40" />} className="w-[54%] max-w-[min(19rem,50dvh)]" />
        <div className="flex w-[43%] flex-col items-center gap-3">
          <Weapon room={room} live={g.live} priv={priv} />
          {!gone && (
            <button
              className="rb-dash"
              data-testid="rob-dash"
              data-on={priv.dash && priv.state === "on"}
              disabled={!g.live}
              onPointerDown={() => {
                if (priv.dash) buzz(20);
                act(room, { t: "dash" });
              }}
              onContextMenu={(e) => e.preventDefault()}
            >
              Ривок
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const LABEL: Record<RobKind, [string, string]> = { flip: ["Підкинути", "Качаю…"], saw: ["Тримай", "Різати!"], fire: ["Тримай", "Охолонь…"], hammer: ["Гупнути", "Підіймаю…"] };

/** Велика кнопка: кільце показує готовність зброї */
function Weapon({ room, live, priv }: { room: Room; live: boolean; priv: RobPrivate }) {
  const [down, setDown] = useState(false);
  const held = useRef(false);
  const up = () => {
    if (!held.current) return;
    held.current = false;
    setDown(false);
    act(room, { t: "release" });
  };
  useEffect(() => () => void (held.current && act(room, { t: "release" })), [room]);
  const gone = priv.state === "gone";
  const back = priv.state === "back";
  const k = back ? priv.right : priv.charge;
  const tap = priv.kind === "flip" || priv.kind === "hammer";
  const label = back
    ? "Перевернись!"
    : gone
      ? k >= 100
        ? "Скинути гайку"
        : "Шукаю гайку…"
      : priv.kind === "saw"
        ? LABEL.saw[k >= 70 ? 1 : 0]
        : priv.kind === "fire"
          ? priv.empty
            ? LABEL.fire[1]
            : down
              ? "Смажу!"
              : LABEL.fire[0]
          : LABEL[priv.kind][k >= 100 ? 0 : 1];
  const full = back || (gone || tap ? k >= 100 : priv.kind === "saw" ? k >= 70 : !priv.empty);
  return (
    <button
      className="rb-fire"
      data-testid="rob-weapon"
      data-on={full}
      data-down={down}
      disabled={!live}
      style={{ ["--k" as string]: `${k * 3.6}deg` }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        held.current = true;
        setDown(true);
        buzz(12);
        act(room, { t: "hold" });
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span>{label}</span>
    </button>
  );
}
