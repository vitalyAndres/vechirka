import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "framer-motion";
import { isMafia, MAFIA_EVENTS, MAFIA_ROLES, mafiaClueText, type MafiaPublic, type MafiaRole } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { once } from "../../lib/once";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import { mafiaLine } from "../narration";
import type { HostGameProps } from "../types";
import { useNightTown } from "./ambience";
import { CardBack, RoleArt } from "./art";
import { Ballots, Scene, Strings, useCalm, useHouses, v, Voters, type ById } from "./Scene";
import { MOON_Y, sideOf, STREET_H, type TownHouse } from "./town";
import "./mafia.css";

const u = (n: number) => `calc(var(--u) * ${n})`;

export function MafiaHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<MafiaPublic>(state);
  const byId: ById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  // Підсумок голосування ведучий каже, коли всі голоси вже лягли
  const [told, setTold] = useState(false);
  const counting = g?.phase === "count" ? g.tally?.votes.length ?? 0 : -1;
  useEffect(() => {
    setTold(false);
    if (counting < 0) return;
    const t = setTimeout(() => setTold(true), 1500 + counting * 600);
    return () => clearTimeout(t);
  }, [counting, g?.day, g?.tally?.again]);
  useNarration(g ? mafiaLine(g, byId, told) : null);
  const night = !!g && ["dusk", "night", "dawn"].includes(g.phase);
  useNightTown(night, !!g && g.day % 3 === 2);
  useSounds(g);
  useStage(g && g.phase !== "final" ? "mafia" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return <Stage g={g} byId={byId} />;
}

function useSounds(g: MafiaPublic | null) {
  const key = g ? `${g.phase}-${g.day}-${g.turn}-${g.tally?.again}` : "";
  useEffect(() => {
    if (!g) return;
    once(`mf-snd-${key}-${g.timer?.endsAt}`, () => {
      if (g.phase === "roles") sfx.sneaky();
      if (g.phase === "dusk") sfx.toll(2);
      if (g.phase === "night" && g.turn) sfx.creak();
      if (g.phase === "dawn") {
        sfx.rooster();
        if (g.morning?.victim) setTimeout(() => sfx.crack(), 2900);
      }
      if (g.phase === "paper") sfx.whoosh();
      if (g.phase === "vote" || g.phase === "revote") sfx.gong();
      if (g.phase === "count") sfx.drumroll(1.2);
      if (g.phase === "truth") sfx.stamp();
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Stage({ g, byId }: { g: MafiaPublic; byId: ById }) {
  const houses = useHouses(g);
  const { seconds, fraction } = useCountdown(g.timer, g.serverNow);
  const beat = useRef(0);
  const timed = ["talk", "vote", "revote", "plea"].includes(g.phase);
  useEffect(() => {
    if (timed && seconds !== beat.current && seconds > 0 && seconds <= 5) sfx.heartbeat(0.25);
    beat.current = seconds;
  }, [seconds, timed]);
  const passed = useElapsed(g);
  const shown = g.phase === "count" ? Math.max(0, Math.floor((passed - 1400) / 600)) : g.tally ? 99 : 0;
  return (
    <div className="mf tv-stage" data-testid="mafia" data-phase={g.phase}>
      <div className="mf-in">
        <Scene g={g} houses={houses} byId={byId} clock={1 - fraction}>
          {g.phase === "talk" && <Strings g={g} houses={houses} />}
          {["vote", "revote", "count"].includes(g.phase) && <Ballots g={g} houses={houses} byId={byId} shown={shown} />}
        </Scene>
        <div className="tv-stage-top">
          <motion.div key={`${g.phase}-${g.day}-${g.turn}`} {...phaseIn} className="absolute inset-0">
            <Overlay g={g} byId={byId} passed={passed} shown={shown} houses={houses} />
          </motion.div>
          {timed && <Clock seconds={seconds} fraction={fraction} />}
        </div>
      </div>
    </div>
  );
}

/** Скільки триває фаза, мс */
function useElapsed(g: MafiaPublic) {
  const { fraction } = useCountdown(g.timer, g.serverNow);
  return g.timer ? (1 - fraction) * g.timer.duration : 0;
}

/** Кишеньковий годинник у кутку */
function Clock({ seconds, fraction }: { seconds: number; fraction: number }) {
  const hot = seconds <= 5;
  const a = fraction * Math.PI * 2;
  return (
    <div className="absolute" style={{ right: u(3), top: u(3), width: u(17), height: u(17) }} data-alb="mafia-clock" data-testid="mafia-clock">
      <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-lg">
        <circle cx="50" cy="50" r="47" fill="#c99b45" />
        <circle cx="50" cy="50" r="41" fill={hot ? "#f6d2c4" : "#f3e9d0"} stroke="#5d3f12" strokeWidth="2" />
        <path d={fraction > 0.999 ? "M50 50m-36 0a36 36 0 1 0 72 0a36 36 0 1 0 -72 0" : `M50 50V14A36 36 0 ${fraction > 0.5 ? 1 : 0} 1 ${50 + Math.sin(a) * 36} ${50 - Math.cos(a) * 36}Z`} fill={hot ? "#b32432" : "#1c1512"} opacity={hot ? 0.35 : 0.13} />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M50 11v6" stroke="#1c1512" strokeWidth="2.5" transform={`rotate(${i * 30} 50 50)`} />
        ))}
        <text x="50" y="52" textAnchor="middle" dominantBaseline="central" fontSize="38" fontWeight="900" fontFamily="'Playfair Display Variable', serif" fill={hot ? "#b32432" : "#1c1512"} style={{ fontVariantNumeric: "lining-nums tabular-nums" }}>
          {seconds}
        </text>
      </svg>
    </div>
  );
}

/** Заголовок ліворуч угорі — там завжди небо */
function Head({ title, text, children, width = 92 }: { title: ReactNode; text?: ReactNode; children?: ReactNode; width?: number }) {
  return (
    <div className="absolute" style={{ left: u(4.5), top: u(3.4), maxWidth: u(width) }}>
      <h2 className="mf-h1 mf-shade" style={{ fontSize: u(8.4) }}>
        {title}
      </h2>
      {text && (
        <p className="mf-shade font-bold" style={{ fontSize: u(3.3), lineHeight: 1.25, marginTop: u(0.8) }}>
          {text}
        </p>
      )}
      {children}
    </div>
  );
}

function Overlay({ g, byId, passed, shown, houses }: { g: MafiaPublic; byId: ById; passed: number; shown: number; houses: TownHouse[] }) {
  /** Картка стає з протилежного боку від будинку */
  const side = (id: string | null | undefined) => sideOf(houses.find((h) => h.id === id)?.x ?? 9999);
  const names = (ids: string[]) => ids.map((id) => byId.get(id)?.name ?? "?").join(" і ");
  switch (g.phase) {
    case "intro":
      return <Intro g={g} />;
    case "roles":
      return <Roles g={g} />;
    case "dusk":
      return (
        <div className="absolute inset-x-0 text-center" style={{ top: u(9) }}>
          <h2 className="mf-h1 mf-shade" style={{ fontSize: u(15) }}>
            Місто засинає
          </h2>
          <p className="mf-shade font-bold" style={{ fontSize: u(3.8) }}>
            {g.day === 1 ? "Перша ніч. Сьогодні ще без жертв" : `Ніч ${g.day}`}
          </p>
        </div>
      );
    case "night":
      return <Night g={g} />;
    case "dawn":
      return <Dawn g={g} byId={byId} passed={passed} side={side(g.morning?.victim)} />;
    case "paper":
      return <Paper g={g} byId={byId} />;
    case "talk":
      return (
        <>
          <Head title={`День ${g.day}`} text={g.event && g.event !== "rain" && g.event !== "extra" ? `${MAFIA_EVENTS[g.event].title}. ${MAFIA_EVENTS[g.event].text}` : "Говоріть. Нитки тягніть із телефонів"} />
          <Facts g={g} byId={byId} />
        </>
      );
    case "vote":
      return (
        <>
          <Head title="Кого виженемо?" text={g.event === "masks" ? "Маскарад: хто як голосує, не дізнається ніхто" : g.event === "open" ? "Кожен голос видно одразу" : "Голосуйте в телефонах. Голоси відкриємо разом"} />
          <Facts g={g} byId={byId} />
        </>
      );
    case "revote":
      return <Head title={`${names(g.accused)}?`} text="Друге голосування. Знову порівну — і ніхто не їде" />;
    case "count":
      return <Count g={g} byId={byId} shown={shown} />;
    case "plea":
      return (
        <Head title="Останнє слово" text="Голосів порівну. Переконайте місто, що це не ви" width={100}>
          <div className="flex" style={{ gap: u(2), marginTop: u(2) }}>
            {g.accused.map((id) => {
              const p = byId.get(id);
              return p ? (
                <span key={id} className="mf-panel flex items-center font-bold" style={{ gap: u(1.4), padding: `${u(1)} ${u(2.4)}`, fontSize: u(4) }}>
                  <Avatar avatar={p.avatar} size={44} />
                  {p.name}
                </span>
              ) : null;
            })}
          </div>
        </Head>
      );
    case "exile":
      return <Exile g={g} byId={byId} passed={passed} side={side(g.accused[0])} />;
    case "truth":
      return <Truth g={g} byId={byId} />;
    default:
      return null;
  }
}

function Card({ role, style, title = true }: { role: MafiaRole; style?: CSSProperties; title?: boolean }) {
  return (
    <div className="relative overflow-hidden" style={{ borderRadius: u(1.2), boxShadow: "inset 0 0 0 2px #e2b76580, 0 8px 26px #000a", ...style }}>
      <RoleArt role={role} className="h-full w-full" />
      {title && (
        <span className="mf-h1 absolute inset-x-0 text-center" style={{ bottom: u(1), fontSize: u(2.7), textShadow: "0 1px 6px #000" }}>
          {MAFIA_ROLES[role].title}
        </span>
      )}
    </div>
  );
}

function Intro({ g }: { g: MafiaPublic }) {
  const steps = [
    { art: <CardBack className="h-full w-full" />, title: "Роль", text: "Телефон таємно скаже, хто ти. Екран не показуй нікому" },
    { art: <RoleArt role="don" className="h-full w-full" />, title: "Ніч", text: g.mode === "classic" ? "Заплющте очі. Ведучий будить ролі по черзі" : "Усі роблять вибір у телефонах, мафія обирає жертву" },
    { art: <RoleArt role="cop" className="h-full w-full" />, title: "День", text: g.mode === "classic" ? "Говоріть, звинувачуйте й голосуйте, кого вигнати" : "Читайте докази в газеті, сперечайтесь і голосуйте" },
  ];
  return (
    <div className="mf-full flex flex-col items-center" style={{ padding: `calc(var(--bar) + ${u(2)}) ${u(6)} ${u(4)}`, background: "linear-gradient(180deg, #070a16a0, #070a16e6 70%)" }} data-testid="mafia-intro">
      <h2 className="mf-h1 mf-shade" style={{ fontSize: u(12) }}>
        Мафія
      </h2>
      <p className="font-bold" style={{ fontSize: u(3.4), color: "var(--gold)" }}>
        Вулиця Ліхтарна. Населення: {g.order.length}. Поки що
      </p>
      <div className="flex min-h-0 flex-1 items-stretch justify-center" style={{ gap: u(4), marginTop: u(3), width: "100%" }}>
        {steps.map((s, i) => (
          <motion.div key={s.title} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.3 }} className="mf-panel flex flex-col items-center text-center" style={{ width: u(54), padding: u(2) }}>
            <div className="min-h-0 flex-1 overflow-hidden" style={{ borderRadius: u(1), aspectRatio: "4 / 5" }}>
              {s.art}
            </div>
            <h3 className="mf-h1" style={{ fontSize: u(5.4), marginTop: u(1.4), color: "var(--gold)" }}>
              {i + 1}. {s.title}
            </h3>
            <p className="font-bold" style={{ fontSize: u(3), lineHeight: 1.28, minHeight: "3.9em" }}>
              {s.text}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

const uniq = (setup: MafiaRole[]) => [...new Set(setup)].map((r) => ({ role: r, n: setup.filter((x) => x === r).length }));

function Roles({ g }: { g: MafiaPublic }) {
  const list = uniq(g.setup);
  return (
    <div className="absolute inset-x-0 flex flex-col items-center" style={{ top: u(3) }} data-testid="mafia-roles">
      <h2 className="mf-h1 mf-shade" style={{ fontSize: u(8) }}>
        Хто ти, дізнайся в телефоні
      </h2>
      <div className="flex justify-center" style={{ gap: u(1.8), marginTop: u(1.8) }}>
        {list.map((x, i) => (
          <motion.div key={x.role} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.22 }} className="relative">
            <Card role={x.role} style={{ width: u(21), height: u(27) }} />
            {x.n > 1 && (
              <span className="mf-h1 absolute" style={{ right: u(1), top: u(0.6), fontSize: u(4), color: "var(--gold)", textShadow: "0 2px 6px #000" }}>
                ×{x.n}
              </span>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

const CALL: Record<NonNullable<MafiaPublic["turn"]>, { title: string; text: string; role: MafiaRole }> = {
  mafia: { title: "Прокидається мафія", text: "Решта спить. Ні, підглядати не можна", role: "don" },
  cop: { title: "Прокидається Комісар", text: "Кого перевіримо цієї ночі?", role: "cop" },
  doctor: { title: "Прокидається Лікар", text: "Чий дім рятуємо?", role: "doctor" },
};

/** Ніч: на місяці по черзі проходять силуети. Це не підказка — вони йдуть просто за списком ролей */
function Night({ g }: { g: MafiaPublic }) {
  const calm = useCalm();
  const [i, setI] = useState(0);
  const list = useMemo(() => uniq(g.setup).map((x) => x.role), [g.setup]);
  useEffect(() => {
    if (g.turn) return;
    const t = setInterval(() => setI((x) => x + 1), 3600);
    return () => clearInterval(t);
  }, [g.turn]);
  const role = g.turn ? CALL[g.turn].role : list[i % list.length];
  const call = g.turn && CALL[g.turn];
  return (
    <>
      <div className="absolute overflow-hidden rounded-full" style={{ left: "50%", bottom: v(STREET_H + MOON_Y), width: v(300), height: v(300), transform: "translate(-50%, 50%)" }} data-testid="mafia-moon">
        <motion.div key={`${role}-${i}`} initial={{ opacity: 0, x: calm ? 0 : "-34%" }} animate={{ opacity: 0.9, x: 0 }} transition={{ duration: calm ? 0.2 : 1.3, ease: "easeOut" }} className="absolute inset-x-0 bottom-0" style={{ height: "84%" }}>
          <RoleArt role={role} shadow className="h-full w-full" />
        </motion.div>
      </div>
      <Head title={call ? call.title : `Ніч ${g.day}`} text={call ? call.text : "Телефони ведуть кожного. Тицяють усі, тож за руками не вгадаєш"} width={64}>
        {!call && (
          <p className="mf-shade font-bold" style={{ fontSize: u(3.3), color: "var(--gold)", marginTop: u(1) }} data-testid="mafia-asleep">
            {g.asleep < g.alive.length ? `Уже впорались: ${g.asleep} з ${g.alive.length}` : "Усі впорались. Світає"}
          </p>
        )}
      </Head>
    </>
  );
}

/** Табличка внизу: хто це й ким виявляється */
function Reveal({ p, role, open, title, note, side }: { p?: PlayerView; role: MafiaRole; open: boolean; title: string; note?: ReactNode; side: 1 | -1 }) {
  return (
    <>
    <div className="mf-full" style={{ background: `linear-gradient(${side === 1 ? 90 : 270}deg, #0a0810eb 0%, #0a0810c4 42%, #0a081000 64%)` }} />
    <div className="absolute flex items-center" style={{ [side === 1 ? "left" : "right"]: u(5), width: "52%", top: "46%", transform: "translateY(-50%)", gap: u(4) }}>
      <div className="mf-flip shrink-0" data-open={open} style={{ width: u(46), height: u(57) }} data-testid="mafia-reveal">
        <div>
          <div className="mf-face">
            <CardBack className="h-full w-full" />
          </div>
          <div className="mf-face mf-face-front">
            <RoleArt role={role} className="h-full w-full" />
            <span className="mf-h1 absolute inset-x-0 text-center" style={{ bottom: u(2), fontSize: u(5.6), textShadow: "0 2px 10px #000" }}>
              {MAFIA_ROLES[role].title}
            </span>
          </div>
        </div>
      </div>
      <div className="min-w-0">
        <p className="mf-shade font-bold" style={{ fontSize: u(3.8), color: "var(--gold)" }}>
          {title}
        </p>
        <h2 className="mf-h1 mf-shade" style={{ fontSize: u(10), overflowWrap: "anywhere" }}>
          {p?.name ?? "?"}
        </h2>
        <div style={{ opacity: open ? 1 : 0, transition: "opacity .4s", marginTop: u(1.5) }}>{note}</div>
      </div>
    </div>
    </>
  );
}

function Dawn({ g, byId, passed, side }: { g: MafiaPublic; byId: ById; passed: number; side: 1 | -1 }) {
  const m = g.morning;
  if (!m) return null;
  if (m.victim) {
    const role = g.gone[m.victim]?.role ?? "citizen";
    const open = passed > 5200;
    return (
      <>
        {passed > 2900 ? (
          <Reveal
            p={byId.get(m.victim)}
            role={role}
            side={side}
            open={open}
            title="Цей дім більше не прокинеться"
            note={
              <span className="mf-shade font-bold" style={{ fontSize: u(3.6) }}>
                Пише останню записку…
              </span>
            }
          />
        ) : (
          <Head title="Світає" text="Одне вікно не світиться" />
        )}
      </>
    );
  }
  return (
    <div className="absolute inset-x-0 text-center" style={{ top: u(8) }}>
      <h2 className="mf-h1 mf-shade" style={{ fontSize: u(13) }}>
        Усі живі
      </h2>
      <p className="mf-shade font-bold" style={{ fontSize: u(3.8) }}>
        {m.saved ? "Хоча вночі сюди приходять. І йдуть ні з чим" : g.day === 1 ? "Перший ранок. Придивіться одне до одного" : "Навіть мафія не розуміє чому"}
      </p>
    </div>
  );
}

const QUIET = ["Ніч без пригод. Поки що", "Мафія десь тут, сусіди тривожаться", "Місто прокидається повним складом"];
const SAVED = ["Незваним гостям зачиняють двері", "Мафія йде ні з чим", "Диво на Ліхтарній: усі дихають"];
const LOST = ["{n}: порожній дім, холодний чай", "Чорна стрічка на дверях. Дім: {n}", "{n} не виходить по ранкову газету"];

/** «Ліхтарний вісник» */
function Paper({ g, byId }: { g: MafiaPublic; byId: ById }) {
  const m = g.morning;
  const calm = useCalm();
  if (!m) return null;
  const name = (id: string) => byId.get(id)?.name ?? "?";
  const pool = m.victim ? LOST : m.saved ? SAVED : QUIET;
  const head = pool[(g.day - 1) % pool.length].replace("{n}", m.victim ? name(m.victim) : "");
  const role = m.victim ? g.gone[m.victim]?.role : null;
  const clues = m.clues.map((c) => mafiaClueText(c, name));
  return (
    <div className="mf-full flex items-center justify-center" style={{ background: "#0a0810a6", paddingTop: "var(--bar)" }} data-testid="mafia-paper">
      <motion.article
        initial={calm ? { opacity: 0 } : { rotate: -200, scale: 0.15, opacity: 0 }}
        animate={{ rotate: calm ? 0 : -1.2, scale: 1, opacity: 1 }}
        transition={{ duration: calm ? 0.2 : 0.75, ease: [0.2, 0.9, 0.3, 1] }}
        className="mf-paper flex flex-col"
        style={{ width: u(142), maxWidth: "94%", height: u(90), padding: `${u(2.6)} ${u(5)}` }}
      >
        <header className="flex items-end justify-between" style={{ fontSize: u(2.4) }}>
          <span className="font-bold">Ранок {g.day}</span>
          <h2 className="mf-h1" style={{ fontSize: u(8.6) }}>
            Ліхтарний вісник
          </h2>
          <span className="font-bold">Ціна: ваш спокій</span>
        </header>
        <hr className="mf-rule" style={{ margin: `${u(0.8)} 0 ${u(1.8)}` }} />
        <div className="flex min-h-0 flex-1" style={{ gap: u(4) }}>
          <div className="flex min-h-0 flex-1 flex-col">
            <h3 className="mf-h1" style={{ fontSize: u(7.2) }}>
              {head}
            </h3>
            <p className="font-semibold" style={{ fontSize: u(2.8), lineHeight: 1.3, marginTop: u(1) }}>
              {m.victim ? "Сусіди нічого не чули. Сусіди ніколи нічого не чують. Слідство просить не торкатися чаю." : m.saved ? "Сліди на порозі є, а господар живий. Редакція вітає й радить змінити замок." : "Кіт на даху бачить усе, але коментарів не дає. Мешканців просять замикати двері."}
            </p>
            {clues.length ? (
              <div className="flex flex-1 flex-col justify-center" style={{ gap: u(2) }}>
                {clues.map((c, i) => (
                  <motion.div key={c.title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 + i * 0.7 }} style={{ border: "3px solid #1c1512", padding: `${u(1.2)} ${u(2.4)} ${u(1.8)}` }} data-testid="mafia-clue">
                    <p className="font-bold" style={{ fontSize: u(3), color: "var(--blood)" }}>
                      {c.title}
                    </p>
                    <p className="mf-h1" style={{ fontSize: u(clues.length > 1 ? 4.6 : 5.8), lineHeight: 1.12 }}>
                      {c.text}
                    </p>
                  </motion.div>
                ))}
              </div>
            ) : (
              <p className="flex flex-1 items-center font-bold" style={{ fontSize: u(3.8), lineHeight: 1.3 }}>
                {g.event === "rain" ? "Злива змиває всі сліди. Сьогодні доказів нема, доведеться думати." : "Редакція нічого не знає напевне. Зате підозрює всіх."}
              </p>
            )}
            <footer className="flex flex-col font-bold" style={{ fontSize: u(3), gap: u(0.6) }}>
              {m.note && (
                <span data-testid="mafia-note">
                  Записка жертви: «Це <b style={{ color: "var(--blood)" }}>{name(m.note)}</b>». Доказ це чи образа — вирішуйте.
                </span>
              )}
              {m.knock && <span>Уночі привид стукає в шибку. Адреса: {name(m.knock)}.</span>}
              {g.event && (
                <span>
                  {MAFIA_EVENTS[g.event].title}. {MAFIA_EVENTS[g.event].text}.
                </span>
              )}
            </footer>
          </div>
          <figure className="flex flex-col" style={{ width: u(38) }}>
            <div className="relative min-h-0 flex-1 overflow-hidden" style={{ border: "3px solid #1c1512", filter: "sepia(.85) contrast(1.1) saturate(.5)" }}>
              {role ? <RoleArt role={role} className="h-full w-full" /> : <RoleArt role="don" shadow className="h-full w-full" style={{ background: "#d6c290" }} />}
            </div>
            <figcaption className="text-center font-bold" style={{ fontSize: u(2.8), marginTop: u(0.8) }}>
              {m.victim ? `${name(m.victim)}, ${MAFIA_ROLES[role!].title}` : "Розшукується. Прикмети: капелюх"}
            </figcaption>
          </figure>
        </div>
      </motion.article>
    </div>
  );
}

/** Під час розмови: сьогоднішні докази й хто ще в грі */
function Facts({ g, byId }: { g: MafiaPublic; byId: ById }) {
  const name = (id: string) => byId.get(id)?.name ?? "?";
  const out = Object.values(g.gone).map((x) => x.role);
  const left = uniq(g.setup).map((x) => ({ ...x, n: x.n - out.filter((r) => r === x.role).length, all: x.n }));
  const m = g.morning;
  return (
    <div className="absolute flex flex-col items-end" style={{ right: u(23), top: u(3.4), gap: u(1.2), maxWidth: u(98) }}>
      <div className="mf-panel flex flex-wrap justify-end font-bold" style={{ padding: `${u(0.9)} ${u(2)}`, fontSize: u(2.7), columnGap: u(2) }} data-testid="mafia-setup">
        {left.map((x) => (
          <span key={x.role} style={{ color: !x.n ? "#8d8a95" : isMafia(x.role) ? "#ff9c82" : "var(--bone)", textDecoration: x.n ? undefined : "line-through" }}>
            {MAFIA_ROLES[x.role].title}
            {x.n > 1 && ` ×${x.n}`}
          </span>
        ))}
      </div>
      {m?.clues.map((c) => {
        const t = mafiaClueText(c, name);
        return (
          <div key={t.title} className="mf-paper text-right" style={{ padding: `${u(0.7)} ${u(2)} ${u(1)}`, transform: "rotate(.6deg)" }}>
            <p className="font-bold" style={{ fontSize: u(2.4), color: "var(--blood)" }}>
              {t.title}
            </p>
            <p className="mf-h1" style={{ fontSize: u(3.7), lineHeight: 1.12 }}>
              {t.text}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function Count({ g, byId, shown }: { g: MafiaPublic; byId: ById; shown: number }) {
  const t = g.tally;
  if (!t) return null;
  const done = shown > t.votes.length;
  const nobody = t.votes.slice(0, shown).filter((x) => !x.target);
  const name = (id: string | null) => (id ? byId.get(id)?.name ?? "?" : "");
  const title = !done ? "Рахуємо голоси" : t.tie ? "Порівну!" : t.exiled ? `Виганяємо. Валіза вже зібрана: ${name(t.exiled)}` : "Сьогодні ніхто не їде";
  return (
    <>
      <Head title={title} width={104} text={done && !t.exiled && !t.tie ? "Мафія полегшено видихає. Або ні" : done && t.tie ? "Далі останнє слово" : undefined} />
      {nobody.length > 0 && (
        <div className="mf-panel absolute flex items-center" style={{ right: u(4), top: u(4), gap: u(1.6), padding: `${u(1)} ${u(2.4)}` }}>
          <span className="font-bold" style={{ fontSize: u(3) }}>
            «Нікого»
          </span>
          <Voters votes={nobody} byId={byId} />
        </div>
      )}
    </>
  );
}

function Exile({ g, byId, passed, side }: { g: MafiaPublic; byId: ById; passed: number; side: 1 | -1 }) {
  const id = g.accused[0];
  const role = g.gone[id]?.role;
  if (!role) return null;
  const open = passed > 3000;
  const team = MAFIA_ROLES[role].team;
  return (
    <Reveal
      p={byId.get(id)}
      role={role}
      side={side}
      open={open}
      title="Потяг в один бік"
      note={
        <span className="mf-stamp" style={{ fontSize: u(5.6), background: "#f1e7d2", color: team === "mafia" ? "#b32432" : team === "self" ? "#5c2d6b" : "#1c3a4c" }}>
          {team === "mafia" ? "Мафія!" : team === "self" ? "Цього й хотілось!" : "Не мафія. Ой"}
        </span>
      }
    />
  );
}

/** Хроніка: що робилося насправді */
function Truth({ g, byId }: { g: MafiaPublic; byId: ById }) {
  const tr = g.truth;
  if (!tr) return null;
  const name = (id: string | null) => (id ? byId.get(id)?.name ?? "?" : "?");
  const lines = tr.log
    .filter((l) => l.kind !== "quiet" && !(l.kind === "check" && !l.ok) && !(l.kind === "pour" && !l.ok) && !(l.kind === "exile" && !l.target))
    .slice(-9);
  const say = (l: (typeof lines)[number]) =>
    ({
      kill: `Ніч ${l.night}. ${name(l.by)} приходить у дім: ${name(l.target)}`,
      saved: `Ніч ${l.night}. ${name(l.by)} рятує життя: ${name(l.target)}`,
      locked: `Ніч ${l.night}. Засув тримається. Живе далі ${name(l.target)}`,
      check: `Ніч ${l.night}. ${name(l.by)} знаходить мафію: ${name(l.target)}`,
      pour: `Ніч ${l.night}. ${name(l.by)} присипляє вбивцю. Це ${name(l.target)}`,
      fake: `Ранок ${l.night}. У газеті брехня. Замовник: ${name(l.by)}`,
      exile: `День ${l.night}. Їде з міста ${name(l.target)}${l.ok ? ". Це мафія" : ". Даремно"}`,
      quiet: "",
    })[l.kind];
  const order = [...g.order].sort((a, b) => Object.keys(MAFIA_ROLES).indexOf(tr.roles[a]) - Object.keys(MAFIA_ROLES).indexOf(tr.roles[b]));
  return (
    <div className="mf-full flex flex-col" style={{ background: "#0a0810d9", padding: `calc(var(--bar) + ${u(2)}) ${u(5)} ${u(3)}`, gap: u(2) }} data-testid="mafia-truth">
      <h2 className="mf-h1 text-center" style={{ fontSize: u(9), color: tr.winner === "mafia" ? "#ff8a6b" : "var(--gold)" }}>
        {tr.winner === "mafia" ? "Місто належить мафії" : "Місто перемагає"}
      </h2>
      <div className="flex min-h-0 flex-1" style={{ gap: u(4) }}>
        <div className="grid min-h-0 flex-[1.35] content-center" style={{ gap: u(1.6), gridTemplateColumns: `repeat(${Math.ceil(order.length / 2)}, 1fr)` }}>
          {order.map((id, i) => (
            <motion.div key={id} initial={{ opacity: 0, rotateY: 90 }} animate={{ opacity: 1, rotateY: 0 }} transition={{ delay: 0.3 + i * 0.2 }} className="flex flex-col items-center">
              <Card role={tr.roles[id]} style={{ width: u(20), height: u(25) }} />
              <span className="max-w-full truncate font-bold" style={{ fontSize: u(3), marginTop: u(0.5) }}>
                {name(id)}
              </span>
              <span className="mf-h1 tabular-nums" style={{ fontSize: u(3.2), color: "var(--gold)" }}>
                +{tr.points[id] ?? 0}
              </span>
            </motion.div>
          ))}
        </div>
        <div className="mf-paper flex min-h-0 flex-1 flex-col self-center" style={{ padding: `${u(2)} ${u(3)} ${u(2.6)}` }}>
          <h3 className="mf-h1" style={{ fontSize: u(5) }}>
            Як усе було насправді
          </h3>
          <hr className="mf-rule" style={{ margin: `${u(0.8)} 0 ${u(1.2)}` }} />
          <ul className="flex flex-col font-bold" style={{ fontSize: u(2.8), gap: u(0.9), lineHeight: 1.22 }}>
            {lines.map((l, i) => (
              <motion.li key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.8 + i * 0.6 }} style={{ color: ["kill", "fake"].includes(l.kind) ? "var(--blood)" : undefined }}>
                {say(l)}
              </motion.li>
            ))}
            {tr.jester && <li style={{ color: "#5c2d6b" }}>Блазень теж святкує: {name(tr.jester)}</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
