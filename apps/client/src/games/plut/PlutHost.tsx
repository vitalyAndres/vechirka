import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "framer-motion";
import { PL_COLORS, PL_FINGERS, PL_POINTS, PL_SIDES, plCallText, type PlAsk, type PlCall, type PlPublic, type PlSide, type PlTable } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { Odometer } from "../../components/Odometer";
import { Timer } from "../../components/Timer";
import { burst } from "../../lib/confetti";
import { sfx } from "../../lib/sfx";
import { speak, useNarration } from "../../lib/speech";
import { useStage } from "../../lib/stage";
import { useElapsed, useGamePublic } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { FinalHost } from "../Final";
import { plutLine } from "../narration";
import type { HostGameProps } from "../types";
import { askLine, Board, callOf, ChefIcon, Cutlery, demoScene, Hand, Lives, PhoneIcon, Plate, SIDE_BG, skinOf, TWIST_TITLE, TwoHands } from "./parts";
import { tvLayout } from "./paint";
import "../../stages.css";
import "./plut.css";

type Names = Map<string, PlayerView>;
const VIEW = { w: 1180, h: 600 };

export function PlutHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<PlPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? plutLine(g, byId) : null);
  useCalls(g);
  useSounds(g);
  useStage(g && g.phase !== "final" ? "plut" : null);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return <Stage g={g} byId={byId} paused={!!state.paused} />;
}

/** Команду вигукуємо чистою, без підколів: на жарти тут немає часу */
function useCalls(g: PlPublic | null) {
  const call = g ? callOf(g) : null;
  const key = call ? `${g!.round}-${call.n}` : "";
  useEffect(() => {
    if (call) speak(plCallText(call), { wait: 1500 });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

function useSounds(g: PlPublic | null) {
  const old = useRef<PlPublic | null>(null);
  useEffect(() => {
    const a = old.current;
    old.current = g;
    if (!a || !g || g.phase !== "play") {
      if (g?.phase === "result" && a?.phase === "play") sfx.applause();
      return;
    }
    if (g.call && g.call.n !== a.call?.n) (g.call.twist ? sfx.surprise : sfx.pop)();
    g.tables.forEach((t, i) => {
      const o = a.tables[i];
      if (!o || a.round !== g.round) return;
      const cells = (x: PlTable) => x.spots.flat().map((s) => s.cell).join();
      if (t.out && !o.out) {
        if (t.out.side === null) sfx.gong();
        else {
          sfx.splash();
          sfx.wrong();
        }
      } else if (cells(t) !== cells(o)) sfx.plop();
      else if (t.spots.flat().some((s, k) => s.lost && !o.spots.flat()[k]?.lost)) sfx.squeak();
    });
  }, [g]);
}

function Stage({ g, byId, paused }: { g: PlPublic; byId: Names; paused: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(0);
  const elapsed = useElapsed(g, paused);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setU(Math.min(el.clientWidth / VIEW.w, el.clientHeight / VIEW.h));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="plt plt-cloth tv-stage" data-testid="plut" data-phase={g.phase}>
      {/* Рушник під панеллю: вишивка саме нижче кнопок */}
      <div className="plt-towel" />
      <div ref={box} className="tv-stage-top flex flex-col overflow-hidden" style={{ fontSize: 16 * u }}>
      <div className="plt-hem shrink-0" />
      {u > 0 && (
        <motion.div key={g.phase === "result" ? "play" : g.phase} className="flex min-h-0 flex-1 flex-col" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
          {g.phase === "intro" && <Intro g={g} elapsed={elapsed} />}
          {g.phase === "seat" && <Seats g={g} byId={byId} u={u} />}
          {(g.phase === "play" || g.phase === "result") && (
            <div className="flex min-h-0 flex-1 flex-col gap-[0.7em] px-[1.2em] py-[0.8em]">
              {g.phase === "play" ? <Caller g={g} byId={byId} u={u} elapsed={elapsed} paused={paused} /> : <ResultHead g={g} byId={byId} u={u} />}
              <Tables g={g} byId={byId} u={u} />
            </div>
          )}
        </motion.div>
      )}
      <div className="plt-hem shrink-0" />
      </div>
    </div>
  );
}

// ---------- Вступ ----------

const steps = (g: PlPublic): { icon: ReactNode; title: string; text: string }[] => [
  { icon: <PhoneIcon />, title: "Телефон між вами", text: "Один телефон на двох, лежить на столі. Знизу Ложки, згори Виделки" },
  { icon: <Hand finger={4} />, title: "Слухайте екран", text: "«Ложки, мізинець на червоне!» Поставили — і вже не відпускайте" },
  { icon: <TwoHands />, title: "Тарілки порожніють", text: "Палець переїхав — тарілка порожня. Далі тягнутися через чужі руки" },
  g.duet
    ? { icon: <Plate color={1} className="h-full w-full" />, title: "Тримайтеся вдвох", text: `Чий палець зіскочить, той підведе обох. Найдовший стіл бере +${PL_POINTS.duetBest}` }
    : { icon: <Plate color={0} className="h-full w-full" />, title: "Хто зісковзне", text: `Програє той, чий палець зірвався або не встиг. Перемога +${PL_POINTS.win}` },
];

function Intro({ g, elapsed }: { g: PlPublic; elapsed: () => number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 200);
    return () => clearInterval(id);
  }, []);
  const k = elapsed() / (g.timer?.duration || 1);
  return (
    <div className="flex min-h-0 flex-1 gap-[1.5em] px-[1.8em] py-[1em]">
      <div className="flex w-[56%] flex-col">
        <h2 className="plt-d plt-title text-center text-[5em] leading-[1.15]">Пальцеплут</h2>
        <div className="min-h-0 flex-1">
          <TableView scene={demoScene(Math.floor(Math.min(1, k * 1.15) * 8.4))} />
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-center gap-[0.8em]">
        {steps(g).map((s, i) => (
          <motion.div key={s.title} className="plt-box flex items-center gap-[0.9em] px-[0.9em] py-[0.6em]" initial={false} animate={k > 0.05 + i * 0.18 ? { opacity: 1, x: 0 } : { opacity: 0, x: 40 }}>
            <span className={`h-[3.7em] shrink-0 ${i === 2 ? "w-[5.4em]" : "w-[3.7em]"}`}>{s.icon}</span>
            <span>
              <b className="plt-d block text-[1.45em] leading-tight">{s.title}</b>
              <span className="block text-[1.15em] leading-snug">{s.text}</span>
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/** Застелений стіл і руки над ним */
function TableView({ scene, alb }: { scene: Parameters<typeof Board>[0]["scene"]; alb?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<CSSProperties>({});
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => {
      const l = tvLayout(el.clientWidth, el.clientHeight);
      setBox({ left: l.ox - l.cw * 0.12, top: l.oy - l.ch * 0.1, width: l.cw * 6.24, height: l.ch * 4.2, fontSize: l.cw * 0.2 });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden">
      <div className="plt-board" style={box} data-alb={alb} />
      <Board scene={scene} />
    </div>
  );
}

// ---------- Розсадка ----------

function Seats({ g, byId, u }: { g: PlPublic; byId: Names; u: number }) {
  const chef = byId.get(g.chef ?? "");
  const one = g.tables.length === 1;
  const few = g.tables.length < 3;
  const Seat = ({ t, s }: { t: PlTable; s: PlSide }) => {
    const p = byId.get(t.ids[s]);
    return (
      <div className={`flex min-w-0 flex-1 flex-col items-center gap-[0.3em] ${s ? "order-3" : ""}`}>
        <Avatar avatar={p?.avatar ?? 0} size={(one ? 118 : few ? 100 : 74) * u} seed={p?.joinedAt} offline={!p?.connected} />
        <b className="plt-d max-w-full truncate text-[1.5em] leading-tight">{p?.name}</b>
        <span className="plt-pill px-[0.7em] text-[1.05em]" style={{ background: SIDE_BG[s] }}>
          <span className="h-[1.3em] w-[0.7em]">
            <Cutlery side={s} />
          </span>
          {PL_SIDES[s]}
        </span>
      </div>
    );
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[1em] px-[2em] py-[1.2em]">
      <div className="flex items-center justify-between gap-[2em]">
        <div>
          <h2 className="plt-d plt-title text-[3.4em] leading-[1.15]">{g.duet ? "Дуети, по місцях" : g.mult > 1 ? "Вирішальний раунд ×2" : "Сідайте одне навпроти одного"}</h2>
          <p className="plt-pill mt-[0.4em] px-[0.9em] py-[0.15em] text-[1.35em]">
            Раунд {g.round} з {g.rounds} · телефон кладемо на стіл між вами, грає одна рука
          </p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={96 * u} />
      </div>
      <div className={`grid min-h-0 flex-1 content-center gap-[1em] ${one ? "mx-auto w-[70%]" : "grid-cols-2"}`}>
        {g.tables.map((t) => (
          <div key={t.id} className={`plt-box plt-hit flex items-center gap-[0.8em] px-[1em] ${few ? "py-[1.8em]" : "py-[0.8em]"}`}>
            <Seat t={t} s={0} />
            <div className="order-2 flex w-[9.500em] shrink-0 flex-col items-center gap-[0.2em] text-center">
              <span className={few ? "h-[7em] w-[7em]" : "h-[5em] w-[5em]"}>
                <PhoneIcon />
              </span>
              <span className="text-[1.05em] leading-tight">{t.device ? <>Телефон: {byId.get(t.device)?.name}</> : "Боти впораються самі"}</span>
              <span className="plt-pill plt-d px-[0.8em] text-[1.05em]" style={{ background: t.ready ? "#9ad86f" : undefined }}>
                {t.ready ? "На місці" : "Сідають…"}
              </span>
            </div>
            <Seat t={t} s={1} />
          </div>
        ))}
      </div>
      {chef && (
        <p className="plt-pill mx-auto px-[1em] py-[0.3em] text-[1.35em]">
          <span className="h-[1.700em] w-[1.700em]">
            <ChefIcon />
          </span>
          {chef.name} — на кухні: замовляє кольори всім столам
        </p>
      )}
    </div>
  );
}

// ---------- Команда ----------

function Ask({ side, ask, call, big }: { side: PlSide; ask: PlAsk; call: PlCall; big: boolean }) {
  const a = askLine(ask);
  return (
    <div className="flex min-w-0 items-center gap-[0.7em]">
      <span className="flex shrink-0 flex-col items-center rounded-[0.7em] border-[0.16em] border-[var(--pi)] px-[0.7em] py-[0.25em]" style={{ background: SIDE_BG[side] }}>
        <span className={big ? "h-[2.6em] w-[1.4em]" : "h-[2em] w-[1em]"}>
          <Cutlery side={side} />
        </span>
        <b className={`plt-d ${big ? "text-[1.35em]" : "text-[1.05em]"} leading-none`}>{PL_SIDES[side]}</b>
      </span>
      <span className={`shrink-0 ${big ? "h-[5.4em] w-[5.4em]" : "h-[4em] w-[4em]"}`}>
        <Hand finger={ask.finger} was={ask.was} />
      </span>
      <span className="min-w-0">
        <b className={`plt-d block leading-[1.05] ${big ? "text-[2.7em]" : "text-[1.55em]"}`}>{a.finger}</b>
        <span className={`plt-d block leading-[1.1] whitespace-nowrap ${big ? "text-[2.1em]" : "text-[1.3em]"}`} style={{ color: a.color.dark }}>
          на {a.color.on}
        </span>
        {a.was && <span className="block text-[1.05em] leading-tight">{a.was}</span>}
      </span>
      <Plate color={ask.color} className={`shrink-0 ${big ? "h-[5.6em] w-[5.6em]" : "h-[3.8em] w-[3.8em]"}`} key={call.n} />
    </div>
  );
}

function Caller({ g, byId, u, elapsed, paused }: { g: PlPublic; byId: Names; u: number; elapsed: () => number; paused: boolean }) {
  const c = callOf(g);
  const over = g.tables.every((t) => t.out);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    let raf = 0;
    const f = () => {
      if (bar.current) bar.current.style.width = `${Math.max(0, 1 - elapsed() / (g.timer?.duration || 1)) * 100}%`;
      raf = requestAnimationFrame(f);
    };
    f();
    return () => cancelAnimationFrame(raf);
  }, [g.timer, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  const cooks = [...new Set([...(g.chef ? [g.chef] : []), ...g.tables.flatMap((t) => (t.out ? t.ids : []))])].flatMap((id) => {
    const p = byId.get(id);
    return p && !p.bot ? [p] : [];
  });
  const two = !!(c?.asks[0] && c.asks[1]);
  return (
    <div className="flex h-[8em] shrink-0 gap-[0.8em]">
      <div className="plt-box plt-call min-w-0 flex-1 px-[1em]" data-testid="plut-call">
        {over ? (
          <b className="plt-d mx-auto text-[2.8em]">Розплутуйтесь!</b>
        ) : !c ? (
          <b className="plt-d mx-auto text-[2.8em]">Руки над столом!</b>
        ) : (
          <div key={c.n} className={`plt-hit flex w-full items-center ${two ? "justify-between" : "justify-center"} gap-[1em]`}>
            {([0, 1] as const).map((s) => c.asks[s] && <Ask key={s} side={s} ask={c.asks[s]!} call={c} big={!two} />)}
          </div>
        )}
        {c && !over && <i ref={bar} />}
        {c && !over && (c.twist || c.refill) && (
          <span key={`t${c.n}`} className={`plt-pill plt-d plt-stamp absolute top-[0.35em] ${two ? "left-[43%]" : "right-[0.5em]"} !bg-[var(--py)] px-[0.7em] text-[1.15em]`}>
            {c.refill ? "Добавка!" : TWIST_TITLE[c.twist!]}
          </span>
        )}
      </div>
      <div className="plt-box flex w-[14em] shrink-0 flex-col items-center justify-center gap-[0.35em] px-[0.6em] text-center">
        {cooks.length ? (
          <>
            <span className="flex items-center gap-[0.4em] text-[1.1em]">
              <span className="h-[1.700em] w-[1.700em]">
                <ChefIcon />
              </span>
              Замовляють
            </span>
            <span className="flex flex-wrap justify-center gap-[0.3em]">
              {cooks.slice(0, 7).map((p) => (
                <span key={p.id} className="rounded-full border-[0.25em]" style={{ borderColor: g.orders[p.id] === undefined ? "transparent" : PL_COLORS[g.orders[p.id]].hex }}>
                  <Avatar avatar={p.avatar} size={(cooks.length > 3 ? 30 : 42) * u} seed={p.joinedAt} />
                </span>
              ))}
            </span>
          </>
        ) : (
          <>
            <span className="text-[1.1em] leading-tight">
              Раунд {g.round} з {g.rounds}
              {g.mult > 1 && ", бали ×2"}
            </span>
            <b className="plt-d text-[2.6em] leading-none">{c?.n ?? 0}</b>
            <span className="text-[1.05em] leading-none">команда</span>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- Столи ----------

const FAIL: Record<"slip" | "late", string[]> = {
  slip: ["зісковзує", "не втримався", "поїхав"],
  late: ["не встиг", "заблукав", "запізнився"],
};
export function outText(g: PlPublic, t: PlTable, byId: Names): string {
  const o = t.out!;
  if (o.why === "full") return "Витримали все меню!";
  if (o.why === "stop") return "Стіл прибрано";
  if (o.why === "void") return "Телефон збився. Нічия";
  if (o.side === null) return "Обидва не встигли. Нічия";
  const list = FAIL[o.why];
  const f = o.finger === null ? "палець" : PL_FINGERS[o.finger].title;
  return `${byId.get(t.ids[o.side])?.name}: ${f} ${list[(o.n + t.id + g.round) % list.length]}`;
}

function Tables({ g, byId, u }: { g: PlPublic; byId: Names; u: number }) {
  const n = g.tables.length;
  return (
    <div className={`grid min-h-0 flex-1 gap-x-[1em] gap-y-[0.6em] ${n === 1 ? "" : "grid-cols-2"} ${n > 2 ? "grid-rows-2" : ""}`}>
      {g.tables.map((t, i) => (
        <div key={t.id} className={`relative flex min-h-0 min-w-0 flex-col ${n === 3 && i === 2 ? "col-span-2 mx-auto w-1/2" : ""}`} data-testid={`plut-table-${t.id}`} data-out={t.out?.why ?? ""}>
          {/* Коли столів багато, імена стають по кутах, щоб столи були більші */}
          <div className={`z-[1] flex shrink-0 justify-between gap-[0.6em] ${n > 2 ? "absolute inset-x-0 top-0" : ""}`}>
            {([0, 1] as const).map((s) => (
              <Tag key={s} g={g} t={t} s={s} p={byId.get(t.ids[s])} u={u} big={n === 1} tight={n > 2} />
            ))}
          </div>
          <div className="relative min-h-0 flex-1">
            <TableView alb={`plut-${t.id}`} scene={{ table: t, board: g.board, call: g.call, skin: [skinOf(byId.get(t.ids[0])?.avatar), skinOf(byId.get(t.ids[1])?.avatar)], hands: [true, true] }} />
            {t.out && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className={`plt-box plt-d plt-stamp max-w-[90%] px-[0.8em] py-[0.35em] text-center leading-tight ${n > 2 ? "text-[1.3em]" : "text-[1.9em]"}`} style={{ background: t.out.side === null ? undefined : "var(--py)" }}>
                  {outText(g, t, byId)}
                </span>
              </div>
            )}
            {t.broken && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="plt-box px-[0.9em] py-[0.35em] text-[1.35em]">Телефон збився: поверніть пальці на місця</span>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function Tag({ g, t, s, p, u, big, tight }: { g: PlPublic; t: PlTable; s: PlSide; p?: PlayerView; u: number; big: boolean; tight: boolean }) {
  const lost = t.spots[s].some((x) => x.lost);
  const gained = g.phase === "result" ? (g.gained[t.ids[s]] ?? 0) : null;
  const hot = t.need[s] || lost;
  const tail = gained === null ? <Lives left={t.lives[s]} /> : <b className="plt-d" style={{ color: "#1d7a34" }}>+{gained}</b>;
  // Чотири столи: ім'я над рукавом у два рядки, щоб не накривати тарілок
  if (tight)
    return (
      <span className={`flex max-w-[27%] items-center gap-[0.35em] rounded-[0.6em] border-[0.16em] border-[var(--pi)] px-[0.4em] py-[0.1em] text-[1.02em] leading-[1.15] ${s ? "flex-row-reverse text-right" : ""}`} style={{ background: lost ? "var(--pr)" : hot ? "var(--py)" : "var(--pc)", color: lost ? "#fff" : undefined }}>
        <Avatar avatar={p?.avatar ?? 0} size={26 * u} seed={p?.joinedAt} offline={!p?.connected} />
        <span className="min-w-0">
          <b className="block truncate">{p?.name}</b>
          {tail}
        </span>
      </span>
    );
  return (
    <span className={`plt-pill min-w-0 px-[0.5em] py-[0.12em] ${big ? "text-[1.500em]" : "text-[1.15em]"} ${s ? "flex-row-reverse" : ""}`} style={{ background: lost ? "var(--pr)" : hot ? "var(--py)" : undefined, color: lost ? "#fff" : undefined }}>
      <span className="h-[1.4em] w-[0.75em] shrink-0 rounded-[0.2em]">
        <Cutlery side={s} />
      </span>
      <Avatar avatar={p?.avatar ?? 0} size={(big ? 34 : 26) * u} seed={p?.joinedAt} offline={!p?.connected} />
      <b className="truncate">{p?.name}</b>
      {tail}
    </span>
  );
}

// ---------- Підсумок раунду ----------

function ResultHead({ g, byId, u }: { g: PlPublic; byId: Names; u: number }) {
  const list = [...byId.values()].sort((a, b) => b.score - a.score);
  useEffect(() => {
    if (g.tables.some((t) => t.out?.side !== null || t.out?.why === "full")) burst({ y: 0.6 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="plt-box flex h-[8em] shrink-0 items-center gap-[1.2em] px-[1.2em]" data-testid="plut-result">
      <b className="plt-d shrink-0 text-[2em] leading-[1.05]">
        Раунд {g.round}:<br />
        рахунок
      </b>
      <div className="flex min-w-0 flex-1 justify-around gap-[0.5em]">
        {list.map((p) => (
          <div key={p.id} className="flex min-w-0 flex-col items-center">
            <Avatar avatar={p.avatar} size={44 * u} seed={p.joinedAt} offline={!p.connected} />
            <span className="max-w-[7em] truncate text-[1.05em] leading-tight">{p.name}</span>
            <b className="plt-d text-[1.35em] leading-tight">
              <Odometer value={p.score} />
            </b>
            <span className="text-[0.95em] leading-none" style={{ color: "#1d7a34" }}>
              {g.gained[p.id] ? `+${g.gained[p.id]}` : "\u00a0"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
