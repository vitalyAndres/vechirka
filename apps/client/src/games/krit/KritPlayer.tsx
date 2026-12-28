import { useEffect, useMemo, useState, type ReactNode } from "react";
import { GameMsg, KR, KR_BEASTS, KR_POINTS, krKey, krRotate, krSpots, type KrAction, type KrCard, type KrPrivate, type KrPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { TimerBar } from "../../components/Timer";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Doll } from "../tsyt/Doll";
import { beastColor, beastOf, paintBeast, paintMole } from "./beasts";
import { HandCard, MineMap } from "./Cards";
import { paintCan } from "./ground";
import { Head, molesText } from "./KritHost";

type Send = (a: KrAction) => void;
interface Props {
  g: KrPublic;
  priv: KrPrivate;
  me: string;
  name: (id: string | null | undefined) => string;
  send: Send;
}

export function KritPlayer({ room, state, players, me, priv }: PlayerGameProps<KrPrivate>) {
  const g = useGamePublic<KrPublic>(state);
  useWakeLock();
  const myTurn = !!g && g.turn === me.id && (g.phase === "turn" || g.phase === "excuse");
  useEffect(() => {
    if (myTurn) buzz([60, 40, 120]);
  }, [myTurn]);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const i = g.order.indexOf(me.id);
  if (i < 0 || !priv) return <Watch room={room} emoji="⛏️" title="Дивись на екран" text="Бригада вже під землею. Придивляйся, хто кріт: наступна зміна твоя!" />;
  const send: Send = (a) => room.send(GameMsg.Action, a);
  const name = (id: string | null | undefined) => players.find((p) => p.id === id)?.name ?? "Хтось";
  const p: Props = { g, priv, me: me.id, name, send };
  const mine = g.turn === me.id;

  switch (g.phase) {
    case "intro":
      return (
        <Center>
          <Beast i={i} size={190} />
          <h2 className="font-display text-3xl leading-tight font-black">Твій звір — {KR_BEASTS[beastOf(i)]}</h2>
          <p className="max-w-[30ch] text-lg leading-snug font-bold text-cream/75">Зараз на цей екран прийде роль. Прикрий його від сусідів</p>
        </Center>
      );
    case "roles":
      return <Role {...p} i={i} />;
    case "excuse":
      return mine ? <Excuse {...p} /> : <Idle {...p} title={`${name(g.turn)} шукає виправдання`} />;
    case "judge":
      return mine ? (
        <Center>
          <Beast i={i} size={170} mood="smug" />
          <h2 className="font-display text-3xl font-black">Бригада вирішує</h2>
          <p className="max-w-[28ch] text-lg font-bold text-cream/75">Дивись усім в очі й не кліпай</p>
        </Center>
      ) : (
        <Judge {...p} />
      );
    case "verdict":
      return (
        <Center>
          <Beast i={g.order.indexOf(g.excuse?.who ?? "")} size={170} mood={g.excuse?.ok ? "joy" : "sad"} />
          <h2 className="font-display text-4xl font-black text-sun">{g.excuse?.ok ? "Повірили!" : "Брехня!"}</h2>
          <p className="text-lg font-bold text-cream/75">{g.excuse?.ok ? `Хід лишається${mine ? `, ще й +${KR_POINTS.excuse}` : ""}` : "Хід пропав"}</p>
        </Center>
      );
    case "peek":
      return mine && priv.peek !== null ? <Peek {...p} hatch={priv.peek} /> : <Idle {...p} title={`${name(g.turn)} дивиться за люк ${(g.act?.hatch ?? 0) + 1}`} />;
    case "turn":
      return mine ? <Turn {...p} /> : <Idle {...p} title={`Копає ${name(g.turn)}`} />;
    case "show":
      return <Idle {...p} title={g.act?.opened !== undefined ? "Люк відчиняється!" : "Дивись на екран"} />;
    case "night":
      return <Night key={g.night.n} {...p} />;
    case "dawn":
      return (
        <Center>
          <Beast i={i} size={150} mood={g.night.fell ? "fear" : "ok"} />
          <h2 className="font-display text-3xl leading-tight font-black">{g.night.fell ? "Уночі щось гупнуло" : "Тиха ніч"}</h2>
          <Report {...p} />
        </Center>
      );
    case "council":
      return <Council {...p} />;
    case "sentence":
      return (
        <Center>
          <Beast i={g.sentence?.who ? g.order.indexOf(g.sentence.who) : i} size={170} mood={g.sentence?.who ? "sad" : "ok"} />
          <h2 className="font-display text-3xl leading-tight font-black">{!g.sentence?.who ? "Догани нема" : g.sentence.who === me.id ? "Догана тобі" : `Догана: ${name(g.sentence.who)}`}</h2>
          {g.sentence?.who === me.id && <p className="max-w-[28ch] text-lg font-bold text-cream/75">Перед наступним ходом доведеться писати пояснювальну</p>}
        </Center>
      );
    case "accuse":
      return <Accuse key={g.round} {...p} />;
    case "reveal": {
      const r = g.results[g.results.length - 1];
      const mole = priv.role === "mole";
      const won = r && (r.win === "mole") === mole;
      const right = (r?.marks[me.id] ?? []).filter((q) => r!.moles.includes(q)).length;
      return (
        <Center>
          {mole ? <Doll size={190} box={[-95, -140, 190, 165]} paint={(c) => paintMole(c, { i, t: 1, open: 1, joy: won })} /> : <Beast i={i} size={180} mood={won ? "joy" : "sad"} />}
          <h2 className="font-display text-3xl leading-tight font-black">{r?.win === "crew" ? "Згущик у бригади!" : "Кроти святкують!"}</h2>
          <p className="font-display text-5xl font-black text-sun" data-testid="krit-gain">
            +{r?.gained[me.id] ?? 0}
          </p>
          {!mole && <p className="text-lg font-bold text-cream/75">{right ? `Вгадано кротів: ${right}` : "Кротів цього разу не вгадано"}</p>}
        </Center>
      );
    }
    default:
      return null;
  }
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

const Beast = ({ i, size, mood }: { i: number; size: number; mood?: Parameters<typeof paintBeast>[1]["mood"] }) => <Doll size={size} box={[-82, -190, 164, 202]} paint={(c) => paintBeast(c, { i, mood, t: 1, hold: "pick" })} label={KR_BEASTS[beastOf(i)]} />;

function Role({ g, priv, name, i }: Props & { i: number }) {
  const mole = priv.role === "mole";
  return (
    <Center>
      {mole ? <Doll size={210} box={[-95, -160, 190, 190]} paint={(c) => paintMole(c, { i, t: 1, open: 1 })} /> : <Beast i={i} size={200} />}
      <h2 className={`font-display text-4xl leading-tight font-black ${mole ? "text-buoy" : "text-lime"}`} data-testid="krit-role" data-role={priv.role}>
        {mole ? "Твоя роль — кріт" : "Твоя роль — чесна бригада"}
      </h2>
      <p className="max-w-[30ch] text-lg leading-snug font-bold">{mole ? "Зроби так, щоб згущик ніхто не знайшов. І щоб на тебе не подумали" : `Докопай до згущика й вистеж, хто заважає. Десь поруч ${molesText(g.moles)}`}</p>
      {mole && g.moles > 1 && <p className="text-lg font-bold text-sun">Свої: {priv.mates.map(name).join(", ")}</p>}
    </Center>
  );
}

/** Роль видно, поки тримаєш */
function Badge({ priv, name }: { priv: KrPrivate; name: Props["name"] }) {
  const [on, setOn] = useState(false);
  return (
    <button
      type="button"
      onPointerDown={() => setOn(true)}
      onPointerUp={() => setOn(false)}
      onPointerLeave={() => setOn(false)}
      onPointerCancel={() => setOn(false)}
      onContextMenu={(e) => e.preventDefault()}
      data-testid="krit-badge"
      className="sticker-sm shrink-0 touch-none bg-night-2 px-2.5 py-1 text-sm font-black select-none"
    >
      {on ? (priv.role === "mole" ? `Кріт${priv.mates.length ? ` + ${priv.mates.map(name).join(", ")}` : ""}` : "Чесна бригада") : "Хто я?"}
    </button>
  );
}

const Top = ({ title, p }: { title: string; p: Props }) => (
  <div className="flex items-center justify-between gap-2">
    <h2 className="font-display min-w-0 truncate text-xl leading-tight font-black">{title}</h2>
    <Badge priv={p.priv} name={p.name} />
  </div>
);

function Turn(p: Props) {
  const { g, priv, me, name, send } = p;
  const [id, setId] = useState<number | null>(null);
  const [at, setAt] = useState<{ x: number; y: number; r: number } | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [hatch, setHatch] = useState<number | null>(null);
  const card = priv.hand.find((c) => c.id === id) ?? null;
  const spots = useMemo(() => (card?.kind === "tile" ? krSpots(g, card.e) : []), [card, g]);
  const reset = (next: KrCard | null) => {
    setId(next && next.id !== id ? next.id : null);
    setAt(null);
    setWho(null);
    setHatch(null);
    buzz(10);
  };
  const keys = useMemo(() => {
    if (!card) return undefined;
    if (card.kind === "tile") return new Set(spots.map((s) => krKey(s.x, s.y)));
    if (card.kind === "blast") return new Set(g.cells.filter((c) => c.by >= 0).map((c) => krKey(c.x, c.y)));
    if (card.kind === "xray") return new Set(g.hatches.map((h, i) => (h === null ? krKey(KR.hatchX[i], KR.hatchY) : -1)).filter((k) => k >= 0));
    return undefined;
  }, [card, spots, g]);
  const here = at && card?.kind === "tile" ? spots.find((s) => s.x === at.x && s.y === at.y) : null;

  const aim = (x: number, y: number, r: number) => {
    setAt({ x, y, r });
    buzz(14);
    if (card?.kind === "tile") send({ t: "aim", card: card.id, x, y, r });
  };
  const pick = (x: number, y: number) => {
    if (!card) return;
    if (card.kind === "xray") return setHatch((KR.hatchX as readonly number[]).indexOf(x)), buzz(14);
    if (card.kind === "blast") return setAt({ x, y, r: 0 }), buzz(14);
    const s = spots.find((q) => q.x === x && q.y === y);
    if (!s) return;
    // Тицьнув у ту саму клітинку — крутимо
    if (at?.x === x && at.y === y) return turn();
    aim(x, y, s.rs[0]);
  };
  const turn = () => {
    if (!at || !here) return;
    aim(at.x, at.y, here.rs[(here.rs.indexOf(at.r) + 1) % here.rs.length]);
  };
  const go = () => {
    if (!card) return;
    buzz([20, 30, 50]);
    if (card.kind === "tile" && at) send({ t: "tile", card: card.id, ...at });
    if (card.kind === "blast" && at) send({ t: "blast", card: card.id, x: at.x, y: at.y });
    if (card.kind === "scold" && who) send({ t: "scold", card: card.id, who });
    if (card.kind === "xray" && hatch !== null) send({ t: "xray", card: card.id, hatch });
  };
  const ready = !!card && (card.kind === "tile" || card.kind === "blast" ? !!at : card.kind === "scold" ? !!who : hatch !== null);
  const stuck = card?.kind === "tile" && !spots.length;
  const hint = !card
    ? "Обери картку"
    : stuck
      ? "Цей тюбінг нікуди не стає"
      : card.kind === "tile"
        ? at
          ? here && here.rs.length > 1
            ? "Можна покрутити"
            : "Стає лише так"
          : card.dead
            ? "Завал: пройти крізь нього не можна"
            : "Торкнись жовтої клітинки"
        : card.kind === "blast"
          ? "Який тюбінг підірвати?"
          : card.kind === "scold"
            ? "Кому писати пояснювальну?"
            : "За який люк глянути?";
  const others = g.order.filter((q) => q !== me);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 select-none" data-testid="krit-turn">
      <Top title="Твій хід!" p={p} />
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      {card?.kind === "scold" ? (
        <People list={others} g={g} name={name} picked={who ? [who] : []} off={g.blocked} onPick={(q) => (setWho(q), buzz(14))} note={(q) => (g.blocked.includes(q) ? "вже з доганою" : "")} />
      ) : (
        <MineMap g={g} spots={keys} onPick={pick} picked={at ? krKey(at.x, at.y) : hatch !== null ? krKey(KR.hatchX[hatch], KR.hatchY) : null} ghost={card?.kind === "tile" && at ? { x: at.x, y: at.y, e: krRotate(card.e, at.r), dead: card.dead } : null} known={priv.known} />
      )}
      <p className="text-center text-base leading-tight font-bold" aria-live="polite">
        {hint}
      </p>
      <div className="mt-auto flex justify-center gap-1.5 pt-1">
        {priv.hand.map((c) => (
          <HandCard key={c.id} card={c} on={c.id === id} r={c.id === id && at ? at.r : 0} onClick={() => reset(c)} />
        ))}
      </div>
      <div className="flex gap-2">
        <button className="btn min-h-13 flex-1 bg-night-2 px-2 text-base leading-tight" disabled={!card} onClick={() => card && (buzz(20), send({ t: "drop", card: card.id }))} data-testid="krit-drop">
          Здати картку
        </button>
        {card?.kind === "tile" && (
          <button className="btn min-h-13 flex-1 bg-cream px-2 text-base leading-tight text-ink" disabled={!here || here.rs.length < 2} onClick={turn} data-testid="krit-rotate">
            Крутити
          </button>
        )}
        <button className="btn min-h-13 flex-[1.3] bg-sun px-2 text-lg leading-tight text-ink" disabled={!ready} onClick={go} data-testid="krit-go">
          {!card || card.kind === "tile" ? "Класти" : card.kind === "blast" ? "Підірвати" : card.kind === "scold" ? "Вручити" : "Глянути"}
        </button>
      </div>
    </div>
  );
}

function People({ list, g, name, picked, off = [], onPick, note, small }: { list: string[]; g: KrPublic; name: Props["name"]; picked: string[]; off?: string[]; onPick: (id: string) => void; note?: (id: string) => string; small?: boolean }) {
  return (
    <div className={`grid gap-1.5 ${small ? (list.length > 6 ? "grid-cols-5" : "grid-cols-3") : list.length > 6 ? "grid-cols-3" : "grid-cols-2"}`}>
      {list.map((id) => {
        const i = g.order.indexOf(id);
        const on = picked.includes(id);
        return (
          <button
            key={id}
            type="button"
            data-testid="krit-person"
            data-id={id}
            aria-pressed={on}
            disabled={off.includes(id)}
            onClick={() => onPick(id)}
            className={`sticker-sm flex min-w-0 items-center gap-1 text-ink disabled:opacity-45 ${small || list.length > 6 ? "flex-col px-1 pt-0.5 pb-1" : "px-1.5 py-1"} ${on ? "bg-sun" : "bg-cream"}`}
            style={{ borderColor: on ? undefined : beastColor(i) }}
          >
            <Head i={i} size={small ? 32 : list.length > 6 ? 34 : 44} />
            <span className={`w-full min-w-0 truncate font-black ${small ? "text-[13px] leading-tight" : "text-[15px] leading-tight"}`}>
              {name(id)}
              {note?.(id) ? <small className="block truncate text-xs font-bold">{note(id)}</small> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Не твій хід: мапа, підозри, рука */
function Idle({ title, ...p }: Props & { title: string }) {
  const { g, priv, me, name, send } = p;
  // Телефон не випереджає екран: що за люком, видно лише там
  const veiled = g.phase === "show" && g.act?.opened !== undefined ? { ...g, hatches: g.hatches.map((h, i) => (i === g.act!.opened ? null : h)) } : g;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 select-none" data-testid="krit-idle">
      <Top title={title} p={p} />
      <MineMap g={veiled} known={priv.known} />
      <p className="text-sm leading-tight font-bold text-cream/80">Познач підозрілих: ТВ покаже лише кількість</p>
      <People small list={g.order.filter((q) => q !== me)} g={g} name={name} picked={priv.sus} onPick={(q) => (buzz(10), send({ t: "sus", who: q }))} />
      <div className="mt-auto flex justify-center gap-1.5">
        {priv.hand.map((c) => (
          <HandCard key={c.id} card={c} disabled />
        ))}
      </div>
    </div>
  );
}

function Peek({ g, priv, hatch, send }: Props & { hatch: number }) {
  const good = !!priv.known[hatch];
  return (
    <Center>
      <Doll size={150} box={[-60, -78, 120, 90]} paint={(c) => (good ? [[-28, 0], [0, 0], [28, 0], [-14, -30], [14, -30]].forEach(([x, y]) => (c.save(), c.translate(x, y), paintCan(c, 1.1), c.restore())) : paintNothing(c))} />
      <h2 className={`font-display text-3xl leading-tight font-black ${good ? "text-sun" : ""}`} data-testid="krit-peek">
        За люком {hatch + 1} — {good ? "ЗГУЩИК!" : "порожньо"}
      </h2>
      <p className="max-w-[30ch] text-lg leading-snug font-bold text-cream/75">Це видно лише тобі. Що скажеш бригаді? Можна й збрехати</p>
      <div className="grid w-full grid-cols-2 gap-2">
        <button className="btn min-h-14 bg-sun px-2 text-lg text-ink" onClick={() => send({ t: "claim", say: "yes" })} data-testid="krit-say-yes">
          «Там згущик»
        </button>
        <button className="btn min-h-14 bg-cream px-2 text-lg text-ink" onClick={() => send({ t: "claim", say: "no" })} data-testid="krit-say-no">
          «Там порожньо»
        </button>
        <button className="btn col-span-2 min-h-12 bg-night-2 px-2 text-base" onClick={() => send({ t: "claim", say: "mute" })}>
          Загадково промовчати
        </button>
      </div>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
    </Center>
  );
}
function paintNothing(c: CanvasRenderingContext2D) {
  c.strokeStyle = "#fdf6e4";
  c.lineWidth = 7;
  c.lineCap = c.lineJoin = "round";
  c.strokeRect(-44, -66, 88, 68);
  c.beginPath();
  c.moveTo(-18, -50);
  c.lineTo(18, -14);
  c.moveTo(18, -50);
  c.lineTo(-18, -14);
  c.stroke();
}

function Excuse({ g, priv, send }: Props) {
  return (
    <div className="flex flex-1 flex-col justify-center gap-3" data-testid="krit-excuse-pick">
      <h2 className="font-display text-center text-3xl leading-tight font-black">Пояснювальна</h2>
      <p className="text-center text-lg leading-snug font-bold text-cream/75">Обери виправдання. Повірять — ходиш далі</p>
      {priv.excuses.map((s, i) => (
        <button key={s} className="btn bg-cream px-4 py-3 text-left text-lg leading-snug text-ink" onClick={() => (buzz(20), send({ t: "excuse", i }))} data-testid="krit-excuse-option">
          {s}
        </button>
      ))}
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
    </div>
  );
}

function Judge({ g, priv, name, send }: Props) {
  const e = g.excuse!;
  return (
    <Center>
      <Beast i={g.order.indexOf(e.who)} size={140} mood="smug" />
      <p className="font-display text-2xl leading-tight font-black text-balance">«{e.text}»</p>
      <p className="text-lg font-bold text-cream/75">Пояснення дає {name(e.who)}. Віриш?</p>
      <div className="grid w-full grid-cols-2 gap-2">
        <button aria-pressed={priv.vote === "yes"} className={`btn min-h-16 text-2xl text-ink ${priv.vote === "yes" ? "bg-sun" : "bg-lime"}`} onClick={() => (buzz(20), send({ t: "judge", ok: true }))} data-testid="krit-believe">
          Вірю
        </button>
        <button aria-pressed={priv.vote === "no"} className={`btn min-h-16 text-2xl ${priv.vote === "no" ? "bg-sun text-ink" : "bg-buoy text-white"}`} onClick={() => (buzz(20), send({ t: "judge", ok: false }))} data-testid="krit-doubt">
          Брехня
        </button>
      </div>
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
    </Center>
  );
}

/** Екран однаковий у всіх, щоб сусід не вгадав крота з першого погляду */
function Night(p: Props) {
  const { g, priv, me, name, send } = p;
  const [fake, setFake] = useState<string | null>(null);
  const tiles = useMemo(() => new Set(g.cells.filter((c) => c.by >= 0).map((c) => krKey(c.x, c.y))), [g.cells]);
  const hit = priv.chosen.includes(",") ? priv.chosen.split(",").map(Number) : null;
  const picked = priv.lead ? fake : g.order.includes(priv.chosen) ? priv.chosen : null;
  const mole = priv.role === "mole";
  const text = priv.lead ? "Торкнись тюбінга, який обвалити" : mole ? "Псує інший кріт. Вдай, що слухаєш" : "Підслухай когось: спить чи ні";
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 select-none" data-testid="krit-night" data-lead={priv.lead}>
      <Top title="Ніч" p={p} />
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <MineMap g={g} known={priv.known} spots={priv.lead ? tiles : undefined} picked={hit ? krKey(hit[0], hit[1]) : null} onPick={(x, y) => (buzz(14), send({ t: "hit", x, y }))} />
      <p className="text-center text-base leading-tight font-bold">{text}</p>
      <People
        small
        list={g.order.filter((q) => q !== me)}
        g={g}
        name={name}
        picked={picked ? [picked] : []}
        onPick={(q) => {
          buzz(14);
          if (priv.lead) setFake(q);
          else send({ t: "watch", who: q });
        }}
      />
      <button aria-pressed={priv.chosen === "sleep"} className={`btn mt-auto min-h-13 px-3 text-lg text-ink ${priv.chosen === "sleep" ? "bg-sun" : "bg-cream"}`} onClick={() => (setFake(null), buzz(14), send({ t: "sleep" }))} data-testid="krit-sleep">
        {priv.chosen === "sleep" ? "Хр-р-р…" : `Спати, +${KR_POINTS.sleep}`}
      </button>
    </div>
  );
}

function Report({ priv, name }: Props) {
  if (!priv.report && !priv.spied) return <p className="text-lg font-bold text-cream/75">Тобі нічого не чути</p>;
  return (
    <div className="flex w-full flex-col gap-2">
      {priv.report && (
        <p className={`sticker-sm px-3 py-2 text-lg leading-snug font-black ${priv.report.awake ? "bg-buoy text-white" : "bg-lime text-ink"}`} data-testid="krit-report">
          {priv.report.awake ? `${name(priv.report.who)} не спить: за стіною кроки. Псує чи підслуховує?` : `${name(priv.report.who)} хропе до ранку`}
        </p>
      )}
      {priv.spied && <p className="sticker-sm bg-cream px-3 py-2 text-base leading-snug font-black text-ink">А за тобою вночі хтось стежить</p>}
    </div>
  );
}

function Council(p: Props) {
  const { g, priv, me, name, send } = p;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="krit-council-vote">
      <Top title="Кому догана?" p={p} />
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <Report {...p} />
      <People list={g.order.filter((q) => q !== me)} g={g} name={name} picked={priv.vote ? [priv.vote] : []} onPick={(q) => (buzz(14), send({ t: "vote", who: q }))} note={(q) => (g.blocked.includes(q) ? "вже з доганою" : "")} />
      <button aria-pressed={priv.vote === ""} className={`btn mt-auto min-h-13 px-3 text-lg ${priv.vote === "" ? "bg-sun text-ink" : "bg-night-2"}`} onClick={() => (buzz(14), send({ t: "vote", who: null }))} data-testid="krit-nobody">
        Нікому
      </button>
    </div>
  );
}

function Accuse(p: Props) {
  const { g, priv, me, name, send } = p;
  const [list, setList] = useState<string[]>([]);
  const sent = g.done.includes(me);
  const toggle = (id: string) => {
    buzz(14);
    setList((l) => (l.includes(id) ? l.filter((q) => q !== id) : [...l, id].slice(-g.moles)));
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="krit-accuse-pick">
      <Top title={g.moles === 1 ? "Хто кріт?" : `Хто кроти? Їх ${g.moles}`} p={p} />
      <TimerBar timer={g.timer} serverNow={g.serverNow} />
      <p className="text-base leading-snug font-bold text-cream/80">{priv.role === "mole" ? "Покажи на когось іншого й тримай обличчя" : `За кожного вгаданого +${KR_POINTS.guess}`}</p>
      <People list={g.order.filter((q) => q !== me)} g={g} name={name} picked={sent ? priv.marks : list} off={sent ? g.order : []} onPick={toggle} />
      <button className="btn mt-auto min-h-14 bg-sun px-3 text-xl text-ink" disabled={sent || !list.length} onClick={() => (buzz([20, 30, 50]), send({ t: "marks", who: list }))} data-testid="krit-marks">
        {sent ? "Чекаємо решту…" : g.moles === 1 ? "Це кріт!" : "Це вони!"}
      </button>
    </div>
  );
}
