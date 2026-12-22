import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  GameMsg,
  isMafia,
  MAFIA_EVENTS,
  MAFIA_POCKETS,
  MAFIA_ROLE_ORDER,
  MAFIA_ROLES,
  MAFIA_TASKS,
  MAFIA_WHY,
  mafiaClueText,
  type MafiaAction,
  type MafiaNote,
  type MafiaPrivate,
  type MafiaPublic,
  type MafiaRole,
  type MafiaWhy,
} from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { ReactionBar } from "../../components/Reactions";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FinalPlayer } from "../Final";
import type { PlayerGameProps } from "../types";
import { CardBack, RoleArt } from "./art";
import type { ById } from "./Scene";
import "./mafia.css";

interface Props {
  g: MafiaPublic;
  priv: MafiaPrivate;
  me: PlayerView;
  byId: ById;
  send: (a: MafiaAction) => void;
}

export function MafiaPlayer({ room, state, players, me, priv }: PlayerGameProps<MafiaPrivate>) {
  const g = useGamePublic<MafiaPublic>(state);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv?.role) return <div className="mf mf-ph items-center justify-center font-bold">Роль уже в дорозі…</div>;
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  const send = (a: MafiaAction) => {
    buzz(15);
    room.send(GameMsg.Action, a);
  };
  const ghost = !!priv.ghost && !priv.dying;
  const nightly = ["intro", "roles", "dusk", "night"].includes(g.phase);
  const props: Props = { g, priv, me, byId, send };
  const quiet = ["intro", "dusk", "dawn", "count", "plea", "exile", "truth"].includes(g.phase);
  return (
    <div className="mf mf-ph" data-mood={ghost ? "ghost" : nightly ? "night" : "day"} data-testid="mafia-phone">
      {g.phase !== "intro" && g.phase !== "roles" && <Status {...props} ghost={ghost} />}
      {ghost ? <Ghost {...props} /> : <Screen {...props} />}
      {quiet && !priv.dying && g.phase !== "dusk" && (
        <div className="mt-auto">
          <ReactionBar room={room} />
        </div>
      )}
    </div>
  );
}

function Screen(p: Props) {
  const { g, priv, byId } = p;
  const name = (id: string | null | undefined) => (id ? byId.get(id)?.name ?? "?" : "?");
  switch (g.phase) {
    case "intro":
      return (
        <Center>
          <CardBack className="h-44 w-36 rounded-xl" />
          <h2 className="mf-t">Зараз прийде твоя роль</h2>
          <p className="mf-s">Сядь так, щоб екран бачили лише твої очі. Нікому його не показуй до самого кінця.</p>
        </Center>
      );
    case "roles":
      return <RoleCard {...p} />;
    case "dusk":
      return (
        <Center>
          <h2 className="mf-t">Місто засинає</h2>
          <p className="mf-s">{g.mode === "classic" ? "Заплющ очі. Коли ведучий назве твою роль, розплющ і зроби вибір." : "Зараз телефон запитає, що робиш уночі."}</p>
          <Notes {...p} />
        </Center>
      );
    case "night":
      return priv.task ? (
        <NightTask key={g.day} {...p} />
      ) : (
        <Center>
          <h2 className="mf-t">Заплющ очі</h2>
          <p className="mf-s">Твоя черга ще не настала або її сьогодні нема. Слухай ведучого.</p>
        </Center>
      );
    case "dawn":
      return priv.dying ? <Dying {...p} /> : <Morning {...p} />;
    case "paper":
      return (
        <>
          <h2 className="mf-t">Свіжа газета</h2>
          <News {...p} />
          <Notes {...p} />
        </>
      );
    case "talk":
      return <Talk {...p} />;
    case "vote":
    case "revote":
      return <Vote {...p} />;
    case "count":
      return (
        <Center>
          <h2 className="mf-t">Рахуємо голоси</h2>
          <p className="mf-s">Дивись на екран. І на обличчя.</p>
        </Center>
      );
    case "plea":
      return g.accused.includes(p.me.id) ? (
        <Center>
          <h2 className="mf-t">Говори!</h2>
          <p className="mf-s">Голосів порівну. Є кілька секунд, щоб переконати місто: це не ти.</p>
        </Center>
      ) : (
        <Center>
          <h2 className="mf-t">Останнє слово</h2>
          <p className="mf-s">Говорять {g.accused.map(name).join(" і ")}. Слухай уважно: зараз голосуєш лише за них.</p>
        </Center>
      );
    case "exile":
      return (
        <Center>
          <h2 className="mf-t">Їде {name(g.accused[0])}</h2>
          <p className="mf-s">Хто це насправді — на екрані.</p>
        </Center>
      );
    case "truth":
      return <Truth {...p} />;
    default:
      return null;
  }
}

function Center({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;
}

/** Роль під рукою, але прихована: відкривається торком і сама ховається */
function Status({ g, priv, ghost }: Props & { ghost: boolean }) {
  const [open, setOpen] = useState(false);
  const { seconds } = useCountdown(g.timer, g.serverNow);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setOpen(false), 4000);
    return () => clearTimeout(t);
  }, [open]);
  const timed = ["night", "talk", "vote", "revote", "dawn"].includes(g.phase);
  return (
    <div className="relative flex items-center justify-between gap-2">
      <button className="mf-chip" onClick={() => setOpen((o) => !o)} data-on={open} data-testid="mafia-role">
        {open ? MAFIA_ROLES[priv.role].title : ghost ? "Ким це все було?" : "Моя роль"}
      </button>
      {timed && (
        <span className="mf-t tabular-nums" style={{ color: seconds <= 5 ? "#ff8a6b" : "#e2b765" }}>
          {seconds}
        </span>
      )}
      {open && <p className="absolute top-12 left-0 z-10 rounded-xl bg-[#ece0c4] p-3 text-[15px] leading-snug font-bold text-[#1c1512] shadow-xl">{MAFIA_ROLES[priv.role].text}. {pocketLine(priv)}</p>}
    </div>
  );
}

const pocketLine = (priv: MafiaPrivate) => (priv.pocket ? `${MAFIA_POCKETS[priv.pocket.id].title}: ${priv.pocket.used ? "уже ні" : "ще в кишені"}.` : "");

// ---------- Роль ----------

function RoleCard({ priv, byId, send }: Props) {
  const [open, setOpen] = useState(false);
  const [saw, setSaw] = useState(priv.seen);
  useEffect(() => {
    if (!open) return;
    setSaw(true);
    const t = setTimeout(() => setOpen(false), 9000);
    return () => clearTimeout(t);
  }, [open]);
  const r = MAFIA_ROLES[priv.role];
  return (
    <div className="flex flex-1 flex-col items-center gap-3 text-center">
      <button className="mf-flip min-h-0 w-full max-w-[270px] flex-1" style={{ minHeight: 230, maxHeight: 340 }} data-open={open} onClick={() => setOpen((o) => !o)} aria-label="Перевернути картку" data-testid="mafia-card">
        <div>
          <div className="mf-face">
            <CardBack className="h-full w-full" />
          </div>
          <div className="mf-face mf-face-front">
            {/* Поки картка закрита, ролі нема навіть у розмітці */}
            {open && <RoleArt role={priv.role} className="h-full w-full" />}
          </div>
        </div>
      </button>
      {open ? (
        <div data-testid="mafia-role-text">
          <h2 className="mf-t" style={{ color: isMafia(priv.role) ? "#ff9c82" : "#e2b765" }}>
            {r.title}
          </h2>
          <p className="mf-s">{r.text}.</p>
          {priv.mates.length > 0 && <p className="mf-s font-bold">З тобою: {priv.mates.map((m) => `${byId.get(m.id)?.name ?? "?"} (${MAFIA_ROLES[m.role].title})`).join(", ")}</p>}
          {priv.pocket && (
            <p className="mf-s">
              <b className="text-[#e2b765]">{MAFIA_POCKETS[priv.pocket.id].title}.</b> {MAFIA_POCKETS[priv.pocket.id].text}.
            </p>
          )}
          <p className="mf-s">
            <b>Мета:</b> {r.goal.charAt(0).toLocaleLowerCase("uk") + r.goal.slice(1)}.
          </p>
        </div>
      ) : (
        <div>
          <h2 className="mf-t">{saw ? "Роль сховано" : "Торкнись картки"}</h2>
          <p className="mf-s">{saw ? "Можеш глянути ще раз." : "Спершу перевір, чи ніхто не дивиться у твій екран."}</p>
        </div>
      )}
      <button className="mf-btn mt-auto w-full" disabled={!saw || priv.seen} onClick={() => (setOpen(false), send({ type: "seen" }))} data-testid="mafia-seen">
        {priv.seen ? "Чекаємо на решту" : "Роль зрозуміла"}
      </button>
    </div>
  );
}

// ---------- Вибір людини ----------

function People({ ids, byId, on, pick, tone, mark, disabled, me }: { ids: string[]; byId: ById; on: string | null; pick: (id: string) => void; tone?: "blood"; mark?: (id: string) => ReactNode; disabled?: boolean; me?: string }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {ids.map((id) => {
        const p = byId.get(id);
        if (!p) return null;
        const m = mark?.(id);
        return (
          <button key={id} className="mf-pick" data-on={on === id} data-tone={tone} disabled={disabled} onClick={() => pick(id)} data-testid="mafia-person" data-id={id}>
            <Avatar avatar={p.avatar} size={30} offline={!p.connected} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="line-clamp-2 [overflow-wrap:anywhere]">{id === me ? "Твій дім" : p.name}</span>
              {m && <span className="block truncate text-[13px] font-semibold text-[#e2b765]">{m}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function NightTask({ g, priv, me, byId, send }: Props) {
  const task = priv.task!;
  const info = MAFIA_TASKS[task.kind];
  const [smear, setSmear] = useState(false);
  const order = g.order.filter((id) => (smear ? priv.smear!.targets : task.targets).includes(id));
  const pocket = priv.pocket && priv.pocket.id !== "bell" && !priv.pocket.used ? priv.pocket : null;
  const mate = (id: string) => {
    const who = priv.mates.filter((m) => m.pick === id).map((m) => MAFIA_ROLES[m.role].title);
    return who.length ? `${who.join(", ")} за` : null;
  };
  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="mafia-task" data-kind={task.kind}>
      <div>
        <h2 className="mf-t">{smear ? "Про кого збрехати?" : info.title}</h2>
        <p className="mf-s">{smear ? "Уранці «Вісник» надрукує доказ проти цієї людини. Раз за гру" : `${info.text}.`}</p>
      </div>
      {smear ? (
        <People ids={order} byId={byId} on={priv.smear!.target} tone="blood" pick={(id) => (send({ type: "smear", target: priv.smear!.target === id ? null : id }), setSmear(false))} />
      ) : (
        <People ids={order} byId={byId} me={me.id} on={task.pick} tone={task.kind === "kill" ? "blood" : undefined} pick={(target) => send({ type: "pick", target })} mark={mate} />
      )}
      {pocket && (
        <button className="mf-pick" data-on={pocket.armed} onClick={() => send({ type: "arm", on: !pocket.armed })} data-testid="mafia-pocket">
          <Thing id={pocket.id} />
          <span className="leading-tight">
            {MAFIA_POCKETS[pocket.id].title}: {pocket.armed ? "сьогодні в ділі" : "приберегти"}
            <span className="block text-[13px] font-semibold text-[#cfd3dd]">{pocket.id === "lamp" && pocket.armed ? "Тепер обери дім вище" : MAFIA_POCKETS[pocket.id].text}</span>
          </span>
        </button>
      )}
      {priv.smear?.left && (
        <button className="mf-pick" data-on={!!priv.smear.target} onClick={() => setSmear((s) => !s)} data-testid="mafia-smear">
          <Thing id="paper" />
          <span className="leading-tight">
            {smear ? "Назад до справ" : priv.smear.target ? `Брехня про: ${byId.get(priv.smear.target)?.name ?? "?"}` : "Надрукувати брехню"}
            <span className="block text-[13px] font-semibold text-[#cfd3dd]">Замість доказу в ранковій газеті</span>
          </span>
        </button>
      )}
      <p className="mf-s mt-auto text-center" data-testid="mafia-night-state">
        {task.pick || (pocket?.id === "lock" && pocket.armed) ? "Вибір є. До світанку можна передумати." : "Обери, доки не світає."}
      </p>
    </div>
  );
}

function Thing({ id }: { id: "lock" | "lamp" | "bell" | "paper" }) {
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0" aria-hidden>
      {id === "lock" && (
        <>
          <path d="M4 14h32v12H4z" fill="#b9a27a" stroke="#1c1512" strokeWidth="2.500" />
          <path d="M8 10h6v20H8zM26 10h6v20h-6z" fill="#7a5a30" stroke="#1c1512" strokeWidth="2.500" />
          <circle cx="20" cy="20" r="4" fill="#1c1512" />
        </>
      )}
      {id === "lamp" && (
        <>
          <path d="M22 14L38 4v32L22 26z" fill="#ffe9a0" opacity=".7" />
          <path d="M4 16h13v8H4zM17 12h6v16h-6z" fill="#8b97a8" stroke="#1c1512" strokeWidth="2.500" />
        </>
      )}
      {id === "bell" && (
        <>
          <path d="M8 29q4-3 4-11 0-9 8-9t8 9q0 8 4 11z" fill="#e2b765" stroke="#1c1512" strokeWidth="2.500" />
          <circle cx="20" cy="33" r="3.500" fill="#e2b765" stroke="#1c1512" strokeWidth="2" />
          <path d="M20 9V4" stroke="#e2b765" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      {id === "paper" && (
        <>
          <path d="M5 6h30v28H5z" fill="#ece0c4" stroke="#1c1512" strokeWidth="2.500" />
          <path d="M9 12h22" stroke="#1c1512" strokeWidth="4" />
          <path d="M9 19h10M9 24h10M9 29h10" stroke="#1c1512" strokeWidth="2" />
          <path d="M23 18h8v11h-8z" fill="#b32432" />
        </>
      )}
    </svg>
  );
}

// ---------- Нотатки ----------

function noteText(n: MafiaNote, name: (id: string) => string): { text: string; hot?: boolean } {
  switch (n.kind) {
    case "check":
      return { text: `${name(n.target)}: ${n.mafia ? "це мафія!" : "не мафія"}`, hot: n.mafia };
    case "watch":
      return { text: n.visitors.length ? `У дім «${name(n.target)}» приходять: ${n.visitors.map(name).join(", ")}` : `До «${name(n.target)}» ніхто не приходить`, hot: n.visitors.length > 0 };
    case "lamp":
      return { text: `${name(n.target)}: ${n.out ? "виходить з дому вночі" : "спить цілу ніч"}`, hot: n.out };
    case "scout":
      return { text: `${name(n.target)}: ${n.active ? "має нічну роботу" : "ночами нічого не робить"}`, hot: n.active };
    case "heal":
      return { text: n.saved ? `Врятовано! ${name(n.target)} живе завдяки тобі` : `${name(n.target)}: допомога не знадобилась`, hot: n.saved };
    case "pour":
      return { text: `${name(n.target)} спить до ранку${n.stopped ? ". А ще тієї ночі ніхто не гине…" : ""}`, hot: n.stopped };
    case "lock":
      return { text: n.saved ? "Уночі хтось смикає двері. Засув тримає!" : "Засув зачинено, ніхто не приходить", hot: n.saved };
    case "drunk":
      return { text: "Бармен пригощає. Решти ночі ти не бачиш" };
    case "fake":
      return { text: `Брехню надруковано. Герой новин: ${name(n.target)}` };
  }
}

function Notes({ g, priv, byId }: Props) {
  const name = (id: string) => byId.get(id)?.name ?? "?";
  if (!priv.notes.length) return null;
  const list = [...priv.notes].reverse().slice(0, 5);
  return (
    <section className="w-full rounded-xl bg-[#ece0c4] p-3 text-left text-[#1c1512]" data-testid="mafia-notes">
      <h3 className="text-[15px] font-extrabold">Твій записник</h3>
      <ul className="mt-1 flex flex-col gap-1 text-[16px] leading-snug font-semibold">
        {list.map((n, i) => {
          const t = noteText(n, name);
          return (
            <li key={i} style={{ color: t.hot ? "#b32432" : undefined, opacity: n.night === g.day ? 1 : 0.72 }}>
              Ніч {n.night}. {t.text}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Morning(p: Props) {
  const { g, priv, byId } = p;
  const mine = priv.notes.filter((n) => n.night === g.day);
  const hot = mine.some((n) => noteText(n, (id) => id).hot);
  const rang = useRef(false);
  useEffect(() => {
    if (!rang.current) buzz(hot ? [40, 60, 90] : 25);
    rang.current = true;
  }, [hot]);
  return (
    <Center>
      <h2 className="mf-t">{mine.length ? "Ось що ти знаєш" : "Світає"}</h2>
      {mine.map((n, i) => {
        const t = noteText(n, (id) => byId.get(id)?.name ?? "?");
        return (
          <p key={i} className="w-full rounded-xl bg-[#ece0c4] p-4 text-[20px] leading-snug font-extrabold" style={{ color: t.hot ? "#b32432" : "#1c1512" }} data-testid="mafia-result">
            {t.text}
          </p>
        );
      })}
      <p className="mf-s">{mine.length ? "Кому про це казати, вирішуєш ти." : "Ніч минає без новин для тебе. Дивись на екран."}</p>
    </Center>
  );
}

function Dying({ priv, byId, send, g }: Props) {
  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="mafia-dying">
      <div>
        <h2 className="mf-t" style={{ color: "#ff9c82" }}>
          Мафія приходить по тебе
        </h2>
        <p className="mf-s">Встигни нашкрябати записку: хто це? Ім'я надрукують у ранковій газеті.</p>
      </div>
      <People ids={g.order.filter((id) => priv.dying!.targets.includes(id))} byId={byId} on={priv.dying!.pick} tone="blood" disabled={!!priv.dying!.pick} pick={(target) => send({ type: "note", target })} />
      {priv.dying!.pick && <p className="mf-s text-center">Записка на столі. Далі ти привид.</p>}
    </div>
  );
}

// ---------- День ----------

function News({ g, byId }: Props) {
  const name = (id: string) => byId.get(id)?.name ?? "?";
  const m = g.morning;
  if (!m) return null;
  return (
    <section className="rounded-xl bg-[#ece0c4] p-3 text-[#1c1512]" data-testid="mafia-news">
      {m.clues.map((c) => {
        const t = mafiaClueText(c, name);
        return (
          <p key={t.title} className="mb-1 leading-snug">
            <span className="block text-[14px] font-bold text-[#b32432]">{t.title}</span>
            <span className="text-[18px] font-extrabold">{t.text}</span>
          </p>
        );
      })}
      {!m.clues.length && <p className="text-[16px] font-bold">Доказів сьогодні нема.</p>}
      {m.note && <p className="text-[15px] font-semibold">Записка жертви: «Це {name(m.note)}».</p>}
      {m.knock && <p className="text-[15px] font-semibold">Привид стукає в дім: {name(m.knock)}.</p>}
      {g.event && <p className="text-[15px] font-semibold">{MAFIA_EVENTS[g.event].title}. {MAFIA_EVENTS[g.event].text}.</p>}
    </section>
  );
}

function Talk(p: Props) {
  const { g, me, byId, send } = p;
  const mine = g.points.find((x) => x.by === me.id);
  const [claim, setClaim] = useState(false);
  const ready = g.done.includes(me.id);
  const myClaim = g.claims[me.id];
  const roles = MAFIA_ROLE_ORDER.filter((r) => g.setup.includes(r));
  const heat = (id: string) => {
    const n = g.points.filter((x) => x.target === id).length;
    return g.claims[id] ? `каже: ${MAFIA_ROLES[g.claims[id]].title}` : n ? `підозр: ${n}` : null;
  };
  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="mafia-talk">
      <div>
        <h2 className="mf-t">{g.event === "silence" ? "Мовчки показуй" : "Кого підозрюєш?"}</h2>
        {!mine && <p className="mf-s">Торкнись імені, і на екрані натягнеться червона нитка.</p>}
      </div>
      <People ids={g.order.filter((id) => id !== me.id && g.alive.includes(id))} byId={byId} on={mine?.target ?? null} tone="blood" mark={heat} pick={(id) => send(mine?.target === id ? { type: "point", target: null } : { type: "point", target: id, why: mine?.why ?? MAFIA_WHY[Math.floor(Math.random() * 4)].id })} />
      {mine && (
        <div className="-mx-1 flex shrink-0 gap-1.5 overflow-x-auto px-1 pb-1 whitespace-nowrap [scrollbar-width:none] [&>*]:shrink-0" data-testid="mafia-why">
          {MAFIA_WHY.map((w) => (
            <button key={w.id} className="mf-chip" data-on={mine.why === w.id} onClick={() => send({ type: "point", target: mine.target, why: w.id as MafiaWhy })}>
              {w.text}
            </button>
          ))}
        </div>
      )}
      <Notes {...p} />
      {claim ? (
        <div className="rounded-xl bg-[#ffffff12] p-3" data-testid="mafia-claims">
          <p className="mf-s mb-2">Назвись перед усіма. Правду чи ні — твоя справа.</p>
          <div className="flex flex-wrap gap-2">
            {roles.map((r: MafiaRole) => (
              <button key={r} className="mf-chip" data-on={myClaim === r} onClick={() => (send({ type: "claim", role: myClaim === r ? null : r }), setClaim(false))}>
                {MAFIA_ROLES[r].title}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="sticky bottom-2 z-[1] mt-auto grid grid-cols-2 gap-2 rounded-2xl bg-[#17121a] shadow-[0_0_0_8px_#17121a]">
        <button className="mf-btn" data-kind="ghost" onClick={() => setClaim((c) => !c)} data-testid="mafia-claim-open">
          {myClaim ? `Я — ${MAFIA_ROLES[myClaim].title}` : "Назватися"}
        </button>
        <button className="mf-btn" data-on={ready} onClick={() => send({ type: "ready" })} data-testid="mafia-ready">
          {ready ? "Чекаю решту" : "Голосуймо!"}
        </button>
      </div>
    </div>
  );
}

function Vote(p: Props) {
  const { g, priv, me, byId, send } = p;
  const again = g.phase === "revote";
  if (again && g.accused.includes(me.id))
    return (
      <Center>
        <h2 className="mf-t">Вирішують без тебе</h2>
        <p className="mf-s">Зроби чесні очі. Це все, що лишається.</p>
      </Center>
    );
  const ids = g.order.filter((id) => id !== me.id && (again ? g.accused : g.alive).includes(id));
  const bell = priv.pocket?.id === "bell" && !priv.pocket.used ? priv.pocket : null;
  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="mafia-vote">
      <div>
        <h2 className="mf-t">{again ? "Хто з них?" : "Кого вигнати?"}</h2>
        <p className="mf-s">{priv.voted ? "Голос є. Можна передумати, доки йде час." : "Голос таємний, доки всі не проголосують."}</p>
      </div>
      <People ids={ids} byId={byId} on={priv.vote ?? null} tone="blood" pick={(target) => send({ type: "vote", target })} mark={(id) => (g.claims[id] ? `каже: ${MAFIA_ROLES[g.claims[id]].title}` : null)} />
      <button className="mf-btn" data-kind="ghost" data-on={priv.voted && priv.vote === null} onClick={() => send({ type: "vote", target: null })} data-testid="mafia-nobody">
        Нікого
      </button>
      {bell && (
        <button className="mf-pick" data-on={bell.armed} onClick={() => send({ type: "arm", on: !bell.armed })} data-testid="mafia-pocket">
          <Thing id="bell" />
          <span className="leading-tight">
            Дзвоник: {bell.armed ? "голос за два" : "приберегти"}
            <span className="block text-[13px] font-semibold text-[#cfd3dd]">Працює раз за гру</span>
          </span>
        </button>
      )}
      <Notes {...p} />
    </div>
  );
}

// ---------- По той бік ----------

function Ghost(p: Props) {
  const { g, priv, me, byId, send } = p;
  const gh = priv.ghost!;
  const gone = g.gone[me.id];
  const name = (id: string) => byId.get(id)?.name ?? "?";
  if (g.phase === "truth") return <Truth {...p} />;
  const night = g.phase === "night";
  return (
    <div className="flex flex-1 flex-col gap-3" data-testid="mafia-ghost">
      <div>
        <h2 className="mf-t">{gone?.how === "exiled" ? "Ти за межами міста" : "Ти привид"}</h2>
        <p className="mf-s">Уголос ані слова про гру! {gh.roles ? "Тепер ти знаєш усе й мовчиш." : night ? "Постукай у шибку: уранці газета скаже, чий це дім." : "Уночі зможеш постукати в чиюсь шибку, а вдень — зробити ставку."}</p>
      </div>
      {gh.roles ? (
        <ul className="flex flex-col gap-1.5" data-testid="mafia-all">
          {g.order.map((id) => (
            <li key={id} className="mf-pick justify-between" style={{ opacity: g.alive.includes(id) ? 1 : 0.5, minHeight: 44 }}>
              <span className="truncate">{name(id)}</span>
              <span style={{ color: isMafia(gh.roles![id]) ? "#ff9c82" : "#e2b765" }}>{MAFIA_ROLES[gh.roles![id]].title}</span>
            </li>
          ))}
        </ul>
      ) : (
        <>
          {night && <People ids={g.order.filter((id) => gh.targets.includes(id))} byId={byId} on={gh.haunt} pick={(target) => send({ type: "haunt", target })} />}
          <button className="mf-btn mt-auto" data-kind="ghost" onClick={() => send({ type: "peek" })} data-testid="mafia-peek">
            Дізнатись усі ролі
            <span className="block text-[13px] font-semibold opacity-80">Але стукати в шибки вже не можна</span>
          </button>
        </>
      )}
    </div>
  );
}

function Truth({ g, priv, me }: Props) {
  const tr = g.truth;
  if (!tr) return null;
  const team = MAFIA_ROLES[priv.role].team;
  const won = tr.jester === me.id || team === tr.winner;
  return (
    <Center>
      <RoleArt role={priv.role} className="h-56 w-44 rounded-xl" />
      <h2 className="mf-t">{won ? "Це перемога!" : tr.winner === "mafia" ? "Місто падає" : team === "self" ? "Ніхто не клюнув" : "Вас викрито"}</h2>
      <p className="mf-s">
        Твоя роль: {MAFIA_ROLES[priv.role].title}. Бали: <b className="text-[#e2b765]">+{tr.points[me.id] ?? 0}</b>
      </p>
    </Center>
  );
}
