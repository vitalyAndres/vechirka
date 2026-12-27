import { useEffect, useMemo, type ReactNode } from "react";
import { motion } from "framer-motion";
import { AVATARS, cwBlots, cwName, type CwPublic, type CwWord } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { once } from "../../lib/once";
import { phaseIn } from "../../lib/phase";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import { crossLine } from "../narration";
import type { HostGameProps } from "../types";
import { Grid, Masthead, printed, u } from "./Sheet";
import "../../stages.css";
import "./cross.css";

type ById = Map<string, PlayerView>;
const up = (s: string) => s.toLocaleUpperCase("uk");
const nameOf = (byId: ById, id: string | null | undefined) => (id && byId.get(id)?.name) || "?";
export const mark = (w: Pick<CwWord, "n" | "dir">) => `${w.n}${w.dir === "h" ? "→" : "↓"}`;

export function CrossHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<CwPublic>(state);
  const byId: ById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const { fraction } = useCountdown(g?.timer ?? null, g?.serverNow ?? 0);
  useNarration(g ? crossLine(g, byId) : null);
  useStage(g && g.phase !== "final" ? "cross" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const at = 1 - fraction;
  const proof = g.phase === "proof" ? g.proofs[g.proofs.length - 1] : null;
  return (
    <div className="cw cw-tv tv-stage" data-testid="cross" data-phase={g.phase}>
      <div className="cw-in">
        <section className="cw-sheet">
          <Masthead g={g} />
          {g.phase === "intro" ? <Rules g={g} /> : g.phase === "unmask" ? <FrontPage g={g} byId={byId} /> : <Grid g={g} at={at} hot={proof?.i ?? null} />}
        </section>
        <aside className="cw-side">
          <Side g={g} byId={byId} at={at} />
        </aside>
      </div>
      <Sounds g={g} at={at} />
    </div>
  );
}

function Sounds({ g, at }: { g: CwPublic; at: number }) {
  const filled = g.words.filter((w) => w.text).length;
  const shown = printed(g, at);
  const key = `cw-${g.issue}-${g.part}-${g.phase}`;
  useEffect(() => {
    if (g.phase === "role") once(key, () => sfx.sneaky());
    if (g.phase === "desk") once(key, () => sfx.ding());
    if (g.phase === "proof") once(`${key}-${g.proofs.length}`, () => (sfx.stamp(), g.proofs[g.proofs.length - 1].ok ? sfx.ding() : sfx.wrong()));
    if (g.phase === "print") once(key, () => sfx.press());
    if (g.phase === "unmask") once(key, () => (g.result?.caught ? sfx.fanfare() : sfx.surprise()));
  }, [key, g.proofs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (g.phase === "work" && filled) once(`cw-${g.issue}-${g.part}-pen-${filled}`, () => sfx.pencil());
  }, [filled]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (g.phase === "print" && shown) once(`cw-${g.issue}-line-${shown}`, () => (g.lines[shown - 1].ok ? sfx.tapeKey() : sfx.stamp()));
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// ---------- Ліва сторінка ----------

const RULES: [string, string][] = [
  ["У кожного свої підказки", "Вони на телефонах. Впишіть слова, а сітка на екрані спільна. Читати підказки вголос можна й треба."],
  ["Гра не каже, що правильно", "Два слова не сходяться? На перетині з'явиться пляма. Хто з двох помиляється, з'ясовуйте самі."],
  ["Хтось пише не те навмисно", "Диверсант знає відповіді, підсовує схожі слова й потай міняє літери в чужих."],
];

function Rules({ g }: { g: CwPublic }) {
  return (
    <motion.article {...phaseIn} className="cw-article">
      <h1>{g.mode === "paranoia" ? "Диверсант у редакції. Або двоє. Або жодного" : "Диверсант у редакції! Кросворд під загрозою"}</h1>
      <div className="cw-cols">
        {RULES.map(([h, t], i) => (
          <motion.section key={h} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + i * 0.7 }}>
            <h2>{h}</h2>
            <p>{t}</p>
          </motion.section>
        ))}
      </div>
    </motion.article>
  );
}

function FrontPage({ g, byId }: { g: CwPublic; byId: ById }) {
  const r = g.result;
  if (!r) return null;
  const bad = g.lines.filter((l) => !l.ok).length;
  const title = !r.spies.length
    ? r.accused
      ? "Наклеп! Диверсанта не було"
      : "Усі чесні. Просто хтось не вчив слова"
    : r.caught
      ? r.spies.length > 1
        ? "Одного впіймано!"
        : "Диверсанта впіймано!"
      : "Диверсант і далі в редакції!";
  const faces = r.spies.length ? r.spies : r.accused ? [r.accused] : [];
  return (
    <motion.article {...phaseIn} className="cw-article" data-testid="cw-unmask">
      <h1>{title}</h1>
      <div className="flex min-h-0 flex-1 items-center" style={{ gap: u(faces.length > 1 ? 3.5 : 6) }}>
        {faces.map((id) => (
          <motion.figure key={id} initial={{ scale: 0.6, rotate: -5, opacity: 0 }} animate={{ scale: 1, rotate: -2, opacity: 1 }} transition={{ delay: 0.6, type: "spring", stiffness: 260, damping: 18 }} className="cw-photo">
            <Avatar avatar={byId.get(id)?.avatar ?? 0} size={Math.round(window.innerHeight * (faces.length > 1 ? 0.17 : 0.26))} />
            <figcaption>{nameOf(byId, id)}</figcaption>
          </motion.figure>
        ))}
        <div className="cw-facts" style={faces.length > 1 ? { fontSize: u(3.7) } : undefined}>
          <p>
            Слів із помилкою: <b>{bad}</b> з {g.lines.length}
          </p>
          {r.spies.length > 0 && (
            <p>
              Потай підмінених літер: <b>{r.smudges}</b>
            </p>
          )}
          <p>{r.accused ? `Редакція вказала: ${nameOf(byId, r.accused)}` : "Редакція не змогла домовитись"}</p>
        </div>
      </div>
    </motion.article>
  );
}

// ---------- Права колонка ----------

function Clock({ g, title }: { g: CwPublic; title: string }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  useEffect(() => {
    if (active && seconds <= 5 && seconds > 0 && g.phase !== "print") once(`cw-tick-${g.issue}-${g.part}-${g.phase}-${seconds}`, () => sfx.tickUrgent(seconds));
  }, [seconds]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex items-end justify-between" style={{ gap: u(2) }}>
      <h2 className="cw-title">{title}</h2>
      <b className="cw-clock tabular-nums" data-low={(active && seconds <= 10) || undefined}>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </b>
    </div>
  );
}

function Face({ p, size }: { p: PlayerView | undefined; size: number }) {
  const a = AVATARS[p?.avatar ?? 0];
  return (
    <span className="cw-face" style={{ background: a?.color, width: u(size), height: u(size), fontSize: u(size * 0.58) }}>
      {a?.emoji}
    </span>
  );
}

/** Редакція: у кого які слова, що вже вписано й де плями */
function Staff({ g, byId, room }: { g: CwPublic; byId: ById; room: number }) {
  const blots = new Set(cwBlots(g.words).flatMap((s) => s.at.map((a) => a[0])));
  const tall = Math.min(8, room / g.order.length - 0.7);
  return (
    <div className="flex flex-col" style={{ gap: u(0.7) }}>
      {g.order.map((id) => {
        const p = byId.get(id);
        if (!p) return null;
        return (
          <div key={id} className="cw-row" style={{ height: u(tall) }} data-done={g.done.includes(id) || undefined}>
            <Face p={p} size={tall - 1.8} />
            <b className="min-w-0 flex-1 truncate" style={{ fontSize: u(3) }}>
              {p.name}
            </b>
            {g.words.map((w, i) =>
              (w.owner ?? w.by) === id ? (
                <span key={i} className="cw-chip" data-on={!!w.text || undefined} data-blot={(w.text && blots.has(i)) || undefined} data-lock={w.lock || undefined}>
                  {mark(w)}
                </span>
              ) : null,
            )}
          </div>
        );
      })}
    </div>
  );
}

function Side({ g, byId, at }: { g: CwPublic; byId: ById; at: number }) {
  switch (g.phase) {
    case "intro":
      return (
        <motion.div {...phaseIn} className="flex h-full flex-col justify-center" style={{ gap: u(3) }}>
          <h2 className="cw-title">Сьогодні на зміні</h2>
          {g.order.map((id) => (
            <div key={id} className="flex items-center" style={{ gap: u(2), fontSize: u(3.6), fontWeight: 700 }}>
              <Face p={byId.get(id)} size={6} />
              <span className="truncate">{nameOf(byId, id)}</span>
            </div>
          ))}
        </motion.div>
      );
    case "role":
      return (
        <Middle title="Дивіться в телефони">
          <p>Там ваша роль на цей номер. Нікому не показуйте, навіть якщо дуже просять.</p>
          {g.mode === "paranoia" && <p>Диверсантів може бути двоє, один або жодного.</p>}
        </Middle>
      );
    case "work":
      return <Work g={g} byId={byId} />;
    case "desk":
      return (
        <motion.div {...phaseIn} className="flex h-full flex-col" style={{ gap: u(2.6) }}>
          <Clock g={g} title="Летючка" />
          <p className="cw-lead">Яке слово нести коректорові? Він скаже правду про {g.order.length >= 6 ? "два" : "одне"}.</p>
          <Voters g={g} byId={byId} />
        </motion.div>
      );
    case "proof":
      return <Proof key={g.proofs.length} g={g} byId={byId} />;
    case "vote":
      return (
        <motion.div {...phaseIn} className="flex h-full flex-col" style={{ gap: u(2.6) }}>
          <Clock g={g} title="Хто псує номер?" />
          <p className="cw-lead">{g.mode === "paranoia" ? "Голосуйте на телефонах. Можна сказати, що диверсанта нема." : "Сперечайтеся вголос, голосуйте на телефонах."}</p>
          <Voters g={g} byId={byId} />
        </motion.div>
      );
    case "print":
      return <Print g={g} at={at} byId={byId} />;
    case "unmask":
      return <Points g={g} byId={byId} />;
    default:
      return null;
  }
}

function Middle({ title, children }: { title: string; children: ReactNode }) {
  return (
    <motion.div {...phaseIn} className="cw-lead flex h-full flex-col justify-center" style={{ gap: u(3) }}>
      <h2 className="cw-title" style={{ fontSize: u(8) }}>
        {title}
      </h2>
      {children}
    </motion.div>
  );
}

function Work({ g, byId }: { g: CwPublic; byId: ById }) {
  const open = g.words.map((w, i) => ({ w, i })).filter(({ w }) => !w.text && w.clue);
  const show = open.slice(0, g.order.length > 6 ? 3 : 4);
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col" style={{ gap: u(2.4) }}>
      <Clock g={g} title="До друку" />
      <Staff g={g} byId={byId} room={show.length ? 46 : 64} />
      {show.length > 0 ? (
        <div className="cw-open" data-testid="cw-open">
          <h3>Гарячі рядки: хто перший, того й слово</h3>
          {show.map(({ w, i }) => (
            <p key={i}>
              <b>{mark(w)}</b> {w.clue} <span>({w.len})</span>
            </p>
          ))}
          {open.length > show.length && <p>І ще {open.length - show.length} на телефонах</p>}
        </div>
      ) : (
        <p className="cw-lead mt-auto">{g.part === 1 ? "Не знаєте слова? Прочитайте підказку вголос." : "Остання вичитка: виправте своє, поки не пізно."}</p>
      )}
    </motion.div>
  );
}

function Voters({ g, byId }: { g: CwPublic; byId: ById }) {
  return (
    <div className="flex flex-col" style={{ gap: u(0.8) }}>
      {g.order.map((id) => (
        <div key={id} className="cw-row" style={{ height: u(6.6) }} data-done={g.done.includes(id) || undefined}>
          <Face p={byId.get(id)} size={5} />
          <b className="min-w-0 flex-1 truncate" style={{ fontSize: u(3.2) }}>
            {nameOf(byId, id)}
          </b>
          <span style={{ fontSize: u(2.7), opacity: 0.8 }}>{g.done.includes(id) ? "голос є" : "думає"}</span>
        </div>
      ))}
    </div>
  );
}

function Proof({ g, byId }: { g: CwPublic; byId: ById }) {
  const p = g.proofs[g.proofs.length - 1];
  const w = g.words[p.i];
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col justify-center" style={{ gap: u(3) }} data-testid="cw-proof">
      <h2 className="cw-title">Коректор читає</h2>
      <p className="cw-lead">{cwName(w)}</p>
      <p className="cw-pen" style={{ fontSize: u(Math.min(13, 78 / p.text.length)), lineHeight: 1, color: "#fff8e6" }}>
        {up(p.text)}
      </p>
      <motion.b initial={{ scale: 2.2, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: -5 }} transition={{ delay: 0.9, duration: 0.22, ease: "easeIn" }} className="cw-stamp" data-ok={p.ok || undefined}>
        {p.ok ? "Правильно" : "Помилка"}
      </motion.b>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }} className="cw-lead flex flex-col" style={{ gap: u(1.6) }}>
        <p>
          Рука: <b>{nameOf(byId, p.by)}</b>
        </p>
        {p.smudged && (
          <p>
            <b style={{ color: "#ffb39f" }}>Чужий почерк!</b> Слово було правильне, але хтось потім підмінив літеру.
          </p>
        )}
        {!p.ok && w.clue && <p>Підказка тепер для всіх: «{w.clue}»</p>}
      </motion.div>
    </motion.div>
  );
}

function Print({ g, at, byId }: { g: CwPublic; at: number; byId: ById }) {
  const shown = printed(g, at);
  const bad = g.lines.slice(0, shown).filter((l) => !l.ok);
  const tall = Math.min(8, 74 / Math.max(6, g.lines.filter((l) => !l.ok).length) - 0.6);
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col" style={{ gap: u(2.4) }}>
      <div className="flex items-end justify-between">
        <h2 className="cw-title">Пішло в друк</h2>
        <b className="cw-clock tabular-nums">{bad.length}</b>
      </div>
      <p className="cw-lead">{bad.length ? "Помилки, які прочитає все місто:" : "Поки чисто"}</p>
      <div className="flex flex-col" style={{ gap: u(0.6) }}>
        {bad.map((l) => (
          <div key={l.i} className="cw-row" style={{ height: u(tall) }} data-testid="cw-bad">
            {l.by ? <Face p={byId.get(l.by)} size={Math.min(5, tall - 1.2)} /> : <span style={{ width: u(Math.min(5, tall - 1.2)) }} />}
            <span className="min-w-0 truncate" style={{ fontSize: u(Math.min(3, tall * 0.5)), color: "#ffb39f" }}>
              {l.text ? <s>{up(l.text)}</s> : "порожньо"}
            </span>
            <b className="ml-auto" style={{ fontSize: u(Math.min(3, tall * 0.5)) }}>
              {up(l.answer)}
            </b>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

function Points({ g, byId }: { g: CwPublic; byId: ById }) {
  const r = g.result;
  if (!r) return null;
  const rows = [...g.order].sort((a, b) => r.points[b] - r.points[a]);
  return (
    <motion.div {...phaseIn} className="flex h-full flex-col" style={{ gap: u(2.4) }}>
      <h2 className="cw-title">Гонорари</h2>
      <div className="flex flex-col" style={{ gap: u(0.8) }}>
        {rows.map((id) => {
          const v = r.votes[id];
          return (
            <div key={id} className="cw-row" style={{ height: u(8.6) }} data-spy={r.spies.includes(id) || undefined}>
              <Face p={byId.get(id)} size={6.2} />
              <span className="flex min-w-0 flex-1 flex-col" style={{ lineHeight: 1.15 }}>
                <b className="truncate" style={{ fontSize: u(3.2) }}>
                  {nameOf(byId, id)}
                </b>
                <span className="truncate" style={{ fontSize: u(2.4), opacity: 0.85 }}>
                  {r.spies.includes(id) ? "диверсант" : v === undefined ? "без голосу" : v === null ? "голос: нікого" : `голос: ${nameOf(byId, v)}`}
                </span>
              </span>
              <b className="tabular-nums" style={{ fontSize: u(4.2) }}>
                +{r.points[id]}
              </b>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
