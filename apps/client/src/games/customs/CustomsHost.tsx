import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CUS, CUS_ITEM, CUS_LAWS, cusBanned, cusValue, type CusCase, type CusPublic, type CusReveal } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { once } from "../../lib/once";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import type { PlayerView } from "../../lib/types";
import { Timer } from "../../components/Timer";
import { FinalHost } from "../Final";
import { Scores } from "../common";
import { customsLine } from "../narration";
import type { HostGameProps } from "../types";
import { Dog, Envelope, Face, LawSign, Officer, STAMPS, colorOf, signed, u } from "./art";
import { Item, Scan, XrayDefs } from "./items";
import "./customs.css";

type ById = Map<string, PlayerView>;

/** Скільки валіза стоїть закритою, поки грає дріб */
const HOLD = 1500;

export function CustomsHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<CusPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  const shown = useShown(g);
  useNarration(g && (g.phase !== "open" || shown) ? customsLine(g, byId) : null);
  useCustomsSounds(g, shown);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "roundEnd") return <Scores gained={g.gained} players={players} title={g.round < g.rounds ? "Зміну здано" : "Митницю зачинено"} />;
  return (
    <div className="cs cs-tv -mx-6 -mb-6 lg:-mx-12 lg:-mb-8" data-testid="customs">
      <XrayDefs />
      <div className="cs-wall" />
      <div className="cs-in">
        {g.phase !== "intro" && <Top g={g} byId={byId} />}
        <motion.div key={`${g.phase}-${g.phase === "open" || g.phase === "tour" ? g.at : ""}`} {...phaseIn} className="cs-stage">
          {g.phase === "intro" && <Intro />}
          {g.phase === "law" && <Law g={g} byId={byId} />}
          {g.phase === "pack" && <Pack g={g} byId={byId} />}
          {g.phase === "tour" && <Tour g={g} byId={byId} />}
          {g.phase === "desk" && <Desk g={g} byId={byId} />}
          {g.phase === "open" && g.reveal && <Open g={g} r={g.reveal} byId={byId} shown={shown} />}
        </motion.div>
      </div>
    </div>
  );
}

/** Валіза відкривається не одразу: спершу дріб */
function useShown(g: CusPublic | null) {
  const key = g?.phase === "open" ? `${g.round}-${g.at}` : "";
  const [shown, setShown] = useState("");
  const hold = Math.min(HOLD, (g?.timer?.duration ?? HOLD * 4) / 4);
  useEffect(() => {
    if (!key) return;
    const id = setTimeout(() => setShown(key), hold);
    return () => clearTimeout(id);
  }, [key]);
  return !!key && shown === key;
}

function useCustomsSounds(g: CusPublic | null, shown: boolean) {
  const key = g ? `${g.round}-${g.phase}-${g.at}` : "";
  useEffect(() => {
    if (!g) return;
    once(`cus-${key}`, () => {
      if (g.phase === "intro" || g.phase === "law") sfx.gong();
      if (g.phase === "pack") sfx.stamp();
      if (g.phase === "tour") sfx.scan();
      if (g.phase === "desk") sfx.horn();
      if (g.phase === "open") sfx.drumroll(HOLD / 1000);
      if (g.phase === "roundEnd") sfx.fanfare();
    });
  }, [key]);
  useEffect(() => {
    const r = g?.reveal;
    if (!shown || !r) return;
    once(`cus-r-${g!.round}-${r.owner}`, () => {
      if (r.caught) return sfx.boing();
      if (r.marked) return sfx.sting();
      if (r.stamp === "search" || r.items.some((i) => cusBanned(i, g!.laws))) {
        sfx.ding();
        burst({ x: 0.5, y: 0.4, power: 0.8 });
      } else sfx.pop();
    });
  }, [shown, g?.at]);

  // Дрібні події торгів: конверт, печатка, пес, лінза, запитання
  const before = useRef<Record<string, CusCase>>({});
  useEffect(() => {
    const now = Object.fromEntries((g?.phase === "desk" || g?.phase === "tour" ? g.cases : []).map((c) => [`${g!.round}${c.owner}`, c]));
    for (const [k, c] of Object.entries(now)) {
      const b = before.current[k];
      if (!b) continue;
      if (c.stamp && !b.stamp) sfx.stamp();
      else if (c.dog && !b.dog) (c.dog === "bark" ? sfx.bark : sfx.creak)();
      else if (c.clear && !b.clear) sfx.scan();
      else if (c.bribe !== b.bribe) sfx.paper();
      else if (c.ask !== b.ask || c.reply !== b.reply || c.snitches.length !== b.snitches.length) sfx.pop();
    }
    before.current = now;
  }, [g?.cases]);
}

// ---------- Верхня смуга ----------

function Top({ g, byId }: { g: CusPublic; byId: ById }) {
  const officer = byId.get(g.officer ?? "");
  const work = g.phase === "desk" || g.phase === "tour";
  return (
    <div className="cs-top">
      <div className="flex min-w-0 items-center" style={{ gap: u(1.8), visibility: g.phase === "law" ? "hidden" : undefined }}>
        <Officer p={officer} size={u(11)} />
        <div className="min-w-0">
          <div style={{ fontSize: u(2.4), opacity: 0.8 }}>На посту</div>
          <div className="cs-h truncate" style={{ fontSize: u(4.6) }}>
            {officer?.name}
          </div>
          {work && (
            <div className="flex items-center" style={{ gap: u(1), fontSize: u(2.5), fontWeight: 700 }} data-testid="customs-left">
              Обшуків: {g.searchesLeft}
              {g.toolsLeft.includes("dog") && <Dog mood={null} style={{ width: u(4.4) }} />}
              {g.toolsLeft.includes("lens") && <Lens />}
            </div>
          )}
        </div>
      </div>
      <div className="flex" style={{ gap: u(2) }}>
        {g.phase !== "law" && g.phase !== "pack" && g.laws.map((t) => <LawSign key={t} tag={t} />)}
      </div>
      <div className="flex items-center justify-end" style={{ gap: u(2) }}>
        <span className="cs-chip">
          Зміна {g.round} з {g.rounds}
        </span>
        {(g.phase === "law" || g.phase === "pack" || g.phase === "desk") && <Timer timer={g.timer} serverNow={g.serverNow} size={76} sound={g.phase !== "law"} />}
      </div>
    </div>
  );
}

function Lens() {
  return (
    <svg viewBox="0 0 40 40" style={{ width: u(3.8) }} aria-hidden>
      <path d="M25 25l11 11" stroke="#1b2624" strokeWidth="8" strokeLinecap="round" />
      <circle cx="16" cy="16" r="12" fill="#bfe6f2" stroke="#1b2624" strokeWidth="4" />
    </svg>
  );
}

// ---------- Пам'ятка ----------

function Intro() {
  const rules = [
    { art: <Item id="melon" />, title: "Закон дня", text: "Щозміни заборонено щось нове. Наприклад, усе кругле" },
    { art: <Item id="sausage" />, title: "Валіза", text: "Візьми до трьох речей. Заборонене втричі дорожче — якщо довезеш" },
    { art: <Scan ids={["cat", "saw"]} seed="intro" />, title: "Рентген", text: "Митник бачить лише плями. Поясни вголос, що там ворушиться" },
    { art: <Envelope amount={100} />, title: "Конверт", text: "Митника можна вмовити. А можна підсунути мічений — і він заплатить сам" },
    { art: <Dog mood="bark" />, title: "Обшук", text: "На всіх обшуків не вистачить. Обшукали чесну валізу — перепросять балами" },
  ];
  return (
    <div className="cs-center" style={{ gap: u(4) }}>
      <motion.div initial={{ scale: 1.5, opacity: 0, rotate: -7 }} animate={{ scale: 1, opacity: 1, rotate: -3 }} transition={{ duration: 0.3, ease: "easeIn" }}>
        <span className="cs-stamp" data-kind="search" style={{ fontSize: u(13), borderWidth: u(1.2), padding: `${u(0.4)} ${u(4)}` }}>
          Контрабанда
        </span>
      </motion.div>
      <div className="grid w-full grid-cols-5" style={{ gap: u(2) }}>
        {rules.map((r, i) => (
          <motion.div
            key={r.title}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.5 + i * 0.25 }}
            className="cs-paper flex flex-col text-left"
            style={{ padding: u(2.4), gap: u(1.2) }}
          >
            <div className="grid place-items-center [&>svg]:h-full" style={{ height: u(17) }}>
              {r.art}
            </div>
            <div className="cs-h" style={{ fontSize: u(4.4) }}>
              {r.title}
            </div>
            <div style={{ fontSize: u(2.75), lineHeight: 1.3 }}>{r.text}</div>
          </motion.div>
        ))}
      </div>
      <div className="cs-chip" style={{ fontSize: u(3) }}>
        Митник щозміни новий. Брехати — вголос і впевнено
      </div>
    </div>
  );
}

// ---------- Закон і пакування ----------

function Law({ g, byId }: { g: CusPublic; byId: ById }) {
  const p = byId.get(g.officer ?? "");
  return (
    <div className="cs-center">
      <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
        <Officer p={p} size={u(28)} />
      </motion.div>
      <div>
        <div className="cs-h" style={{ fontSize: u(10) }}>
          {p?.name}
        </div>
        <div style={{ fontSize: u(3.8) }}>заступає на пост і обирає, що сьогодні заборонити</div>
      </div>
    </div>
  );
}

function Pack({ g, byId }: { g: CusPublic; byId: ById }) {
  const size = g.line.length > 5 ? 18 : 25;
  return (
    <div className="cs-center" style={{ justifyContent: "space-evenly" }}>
      <div className="flex justify-center" style={{ gap: u(5) }}>
        {g.laws.map((t, i) => (
          <motion.div key={t} initial={{ rotate: -14, y: -60, opacity: 0 }} animate={{ rotate: 0, y: 0, opacity: 1 }} transition={{ type: "spring", damping: 9, delay: i * 0.5 }} className="flex flex-col items-center" style={{ gap: u(2), maxWidth: u(82) }}>
            <LawSign tag={t} big />
            <div className="cs-type" style={{ fontSize: u(3) }}>
              {CUS_LAWS[t].why}.
            </div>
          </motion.div>
        ))}
      </div>
      <div className="flex justify-center" style={{ gap: u(3) }}>
        {g.line.map((id) => {
          const p = byId.get(id);
          const done = g.packed.includes(id);
          return (
            <div key={id} className="flex flex-col items-center" style={{ width: u(size + 2), gap: u(1) }} data-packed={done}>
              <motion.div animate={done ? { rotate: [0, -6, 5, 0], scale: [1, 1.12, 1] } : { rotate: 0 }} transition={{ duration: 0.35 }} style={{ width: u(size) }}>
                <ClosedBag color={colorOf(p)} open={!done} />
              </motion.div>
              <div className="cs-h w-full truncate" style={{ fontSize: u(3.4) }}>
                {p?.name}
              </div>
              <div style={{ fontSize: u(2.5), opacity: 0.85 }}>{done ? "валізу закрито" : "ще пакується"}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Валіза для дрібних місць: закрита або з відкинутою кришкою й шкарпеткою */
function ClosedBag({ color, open }: { color: string; open?: boolean }) {
  const body = `color-mix(in srgb, ${color} 62%, #55402c)`;
  return (
    <svg viewBox="0 0 120 100" className="block w-full" aria-hidden>
      <g stroke="#1b2624" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        {open ? (
          <>
            <path d="M14 44L26 8h68l12 36z" fill={body} />
            <path d="M22 44l9-28h58l9 28z" fill="#e4d4ae" />
            <path d="M40 46q-4-22 8-24t10 12 14-6 12 18z" fill="#fff" />
          </>
        ) : (
          <path d="M44 42V30q0-6 6-6h20q6 0 6 6v12" fill="none" strokeWidth="9" stroke="#3b2616" />
        )}
        <rect x="8" y="42" width="104" height="52" rx="8" fill={body} />
        <path d="M26 42v52M94 42v52" strokeWidth="9" stroke="#5b3a20" />
        <rect x="52" y={open ? 50 : 44} width="16" height="12" rx="2" fill="#dca73f" />
      </g>
    </svg>
  );
}

// ---------- Стрічка ----------

function Tour({ g, byId }: { g: CusPublic; byId: ById }) {
  const c = g.cases[g.at];
  const p = byId.get(c.owner);
  return (
    <>
      <div className="cs-belt" style={{ bottom: 0 }} />
      <div className="relative grid min-h-0 flex-1 items-center" style={{ gridTemplateColumns: "1.15fr 1fr", gap: u(5), paddingBottom: u(8) }}>
        <motion.div initial={{ x: "110%" }} animate={{ x: 0 }} transition={{ duration: 0.7, ease: [0.2, 0.7, 0.3, 1] }} className="cs-bag self-end" style={{ height: u(58), ["--c" as string]: colorOf(p) }}>
          <div className="cs-name" style={{ fontSize: u(5) }}>
            <Face p={p} size={u(7)} />
            <span>{p?.name}</span>
          </div>
          <div className="cs-screen">
            <Scan ids={c.scan} seed={c.owner + g.round} />
            <i className="cs-beam" />
          </div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 30, rotate: 3 }} animate={{ opacity: 1, y: 0, rotate: 1 }} transition={{ delay: 0.6 }} className="cs-paper cs-form text-left">
          <div className="cs-h" style={{ fontSize: u(3.4), color: "var(--red)" }}>
            Митна декларація
          </div>
          <div className="cs-type" style={{ fontSize: u(c.note.length > 55 ? 4.6 : 5.6), marginTop: u(1.6) }} data-testid="customs-note">
            {c.note}
          </div>
          <div className="cs-type" style={{ fontSize: u(2.6), marginTop: u(2.4), opacity: 0.7 }}>
            Валіза {g.at + 1} з {g.cases.length}. Правдивість підтверджую, підпис: {p?.name}
          </div>
        </motion.div>
      </div>
    </>
  );
}

// ---------- Торги ----------

/** Не більше n рядків, далі три крапки */
const clamp = (n: number): CSSProperties => ({ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: n, overflow: "hidden" });

function Desk({ g, byId }: { g: CusPublic; byId: ById }) {
  const n = g.cases.length;
  const cols = n <= 4 ? n : n <= 6 ? 3 : 4;
  return (
    <div className="cs-bags" data-wide={n === 5 || n === 6} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: "minmax(0, 1fr)", ...(n < 3 && { paddingInline: u(16) }) }}>
      {g.cases.map((c) => (
        <Bag key={c.owner} c={c} g={g} byId={byId} />
      ))}
      {n > 4 && n % cols > 0 && <DogPost g={g} />}
    </div>
  );
}

/** Вільна клітинка в другому ряду: тут сидить службовий пес */
function DogPost({ g }: { g: CusPublic }) {
  const used = !g.toolsLeft.includes("dog");
  return (
    <div className="flex min-h-0 flex-col items-center justify-end text-center" style={{ gap: u(1) }}>
      <Dog mood={used ? "yawn" : null} className="min-h-0" style={{ height: u(17) }} />
      <span className="cs-chip" style={{ fontSize: u(2.4), whiteSpace: "normal" }}>
        {used ? "Пес Протокол. Зміну закінчено" : "Пес Протокол. Ковбасу не пропонувати"}
      </span>
    </div>
  );
}

function Bag({ c, g, byId }: { c: CusCase; g: CusPublic; byId: ById }) {
  const p = byId.get(c.owner);
  const crowd = g.cases.length > 6;
  return (
    <div className="cs-bag" style={{ ["--c" as string]: colorOf(p) }} data-stamp={c.stamp ?? undefined}>
      <div className="cs-name" style={c.bribe ? { paddingRight: u(11) } : undefined}>
        <Face p={p} size={u(5)} />
        <span>{p?.name}</span>
      </div>
      <AnimatePresence>
        {c.bribe > 0 && (
          <motion.div key="env" className="cs-env" data-alb={`customs-env-${c.owner}`} initial={{ y: "-120%", rotate: 20, opacity: 0 }} animate={{ y: 0, rotate: 6, opacity: 1 }} exit={{ y: "-120%", opacity: 0 }}>
            <Envelope amount={c.bribe} />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="cs-screen">
        <Scan ids={c.scan} seed={c.owner + g.round} clear={c.clear} />
        {c.dog && (
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="cs-badge" style={{ left: u(0.8), top: u(0.8), color: c.dog === "bark" ? "var(--red)" : undefined }} data-dog={c.dog}>
            <Dog mood={c.dog} style={{ width: u(6) }} />
            {c.dog === "bark" ? "Гав!" : "Позіхає"}
          </motion.div>
        )}
        {c.snitches.length > 0 && (
          <div className="cs-badge" style={{ right: u(0.8), bottom: u(0.8) }}>
            Стукають
            {c.snitches.map((id) => (
              <Face key={id} p={byId.get(id)} size={u(3.4)} />
            ))}
          </div>
        )}
        <AnimatePresence>
          {c.stamp && (
            <div key="stamp" className="cs-over" style={{ background: "#1b262433" }}>
              <motion.span className="cs-stamp" data-kind={c.stamp} initial={{ scale: 2.4, opacity: 0, rotate: -18 }} animate={{ scale: 1, opacity: 1, rotate: -9 }} transition={{ duration: 0.16, ease: "easeIn" }}>
                {STAMPS[c.stamp]}
              </motion.span>
            </div>
          )}
        </AnimatePresence>
      </div>
      <div className="cs-note cs-type">
        {/* У великій черзі місця мало: відповідь заступає запитання */}
        <div style={clamp(crowd ? (c.ask ? 2 : 3) : c.ask ? 3 : 6)}>{c.note}</div>
        {c.ask && !(crowd && c.reply) && <div className="cs-ask" style={{ marginTop: u(0.6), ...clamp(crowd ? 2 : 3) }}>— {c.ask}</div>}
        {c.reply && <div style={clamp(crowd ? 2 : 3)}>— {c.reply}</div>}
      </div>
    </div>
  );
}

// ---------- Розкриття ----------

function verdict(r: CusReveal, bad: number, secretBad: boolean): [string, string] {
  if (r.caught) return ["Спіймано!", "var(--red)"];
  if (r.marked) return ["Конверт мічений!", "#8a5d0a"];
  if (r.stamp === "search") return [r.secret ? "Обшук нічого не знайшов" : "Обшукали дарма", "var(--ok)"];
  if (bad || secretBad) return ["Провезли!", "var(--ok)"];
  return ["Усе чесно. Аж нудно", "var(--ink)"];
}

function Open({ g, r, byId, shown }: { g: CusPublic; r: CusReveal; byId: ById; shown: boolean }) {
  const p = byId.get(r.owner);
  const c = g.cases[g.at];
  const bad = r.items.filter((i) => cusBanned(i, g.laws)).length;
  const [text, color] = verdict(r, bad, !!r.secret && cusBanned(r.secret, g.laws));
  if (!shown)
    return (
      <div className="cs-center">
        <motion.div animate={{ rotate: [0, -2, 2, -2, 2, 0], y: [0, -4, 0, -4, 0] }} transition={{ duration: 0.45, repeat: Infinity }} style={{ width: u(52) }}>
          <ClosedBag color={colorOf(p)} />
        </motion.div>
        <div className="flex items-center" style={{ gap: u(2) }}>
          <Face p={p} size={u(8)} />
          <span className="cs-h" style={{ fontSize: u(7) }}>
            {p?.name}
          </span>
          <span className="cs-stamp" data-kind={r.stamp}>
            {STAMPS[r.stamp]}
          </span>
        </div>
      </div>
    );
  return (
    <div className="cs-center" style={{ gap: u(2.4) }} data-testid="customs-open">
      <div className="cs-paper cs-type flex items-center text-left" style={{ padding: `${u(1.2)} ${u(2.4)}`, gap: u(1.8), fontSize: u(3.2), maxWidth: "88%" }}>
        <Face p={p} size={u(6)} />
        <span>
          У декларації: «{c?.note}»
        </span>
      </div>
      <div className="flex items-stretch justify-center" style={{ gap: u(2) }}>
        {[...r.items, ...(r.secret ? [r.secret] : [])].map((id, i) => {
          const banned = cusBanned(id, g.laws);
          const secret = i === r.items.length;
          const lost = banned && r.caught && !secret;
          return (
            <motion.div key={id} initial={{ y: 120, scale: 0.3, opacity: 0, rotate: (i - 1) * 12 }} animate={{ y: 0, scale: 1, opacity: 1, rotate: 0 }} transition={{ delay: i * 0.18 + (secret ? 0.7 : 0), type: "spring", damping: 11 }} className="cs-thing relative" data-bad={banned || undefined}>
              {secret && (
                <span className="cs-badge" style={{ top: u(-2.4), background: "var(--brass)", whiteSpace: "nowrap" }}>
                  Подвійне дно
                </span>
              )}
              <Item id={id} style={lost ? { filter: "grayscale(1)", opacity: 0.5 } : undefined} />
              <span>{CUS_ITEM[id].title}</span>
              <span className="cs-price" style={{ marginTop: "auto", color: banned ? "var(--red)" : undefined }}>
                {lost ? <s>{cusValue(id, g.laws)}</s> : cusValue(id, g.laws)}
                {banned ? (lost ? " вилучено" : ` = ${CUS_ITEM[id].value}×${CUS.banned}`) : ""}
              </span>
            </motion.div>
          );
        })}
      </div>
      <motion.div initial={{ scale: 1.8, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: -2 }} transition={{ delay: r.secret ? 1.5 : 0.9, duration: 0.18, ease: "easeIn" }}>
        <span className="cs-stamp" style={{ color, fontSize: u(7.4) }} data-testid="customs-verdict">
          {text}
        </span>
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: r.secret ? 1.9 : 1.3 }} className="flex flex-wrap justify-center" style={{ gap: u(1.6), position: "relative", zIndex: 1 }}>
        {Object.entries(r.points)
          .filter(([, n]) => n)
          .map(([id, n]) => (
            <span key={id} className="cs-chip" style={{ fontSize: u(3.4), background: n > 0 ? "var(--deep)" : "#6e1f17" }}>
              {id === g.officer ? <Officer p={byId.get(id)} size={u(5)} /> : <Face p={byId.get(id)} size={u(5)} />}
              {byId.get(id)?.name} <b>{signed(n)}</b>
            </span>
          ))}
      </motion.div>
    </div>
  );
}
