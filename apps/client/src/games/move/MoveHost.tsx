import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { mvItem, MV_POINTS, MV_TWISTS, type MvBill, type MvPublic } from "@vechirka/shared";
import { Avatar } from "../../components/Avatar";
import { Odometer } from "../../components/Odometer";
import { Timer } from "../../components/Timer";
import { burst } from "../../lib/confetti";
import { sfx } from "../../lib/sfx";
import { speak, useNarration } from "../../lib/speech";
import { useElapsed, useGamePublic } from "../../lib/useGame";
import { phaseIn } from "../../lib/phase";
import type { PlayerView } from "../../lib/types";
import { useStage } from "../../lib/stage";
import { FinalHost } from "../Final";
import { moveLine, moveShout } from "../narration";
import type { HostGameProps } from "../types";
import { Scene, ThingPic } from "./Scene";
import "../../stages.css";
import "./move.css";

type Names = Map<string, PlayerView>;
const VIEW = { w: 1180, h: 600 };
export const money = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toLocaleString("uk")}`;

export function MoveHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<MvPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? moveLine(g, byId) : null);
  useShouts(g, byId);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <Stage g={g} room={room} byId={byId} players={players} paused={!!state.paused} />
  );
}

/** Вигуки посеред навантаження: завал, розбите, сервант у повітрі. Не частіше, ніж раз на кілька секунд */
function useShouts(g: MvPublic | null, byId: Names) {
  const seen = useRef({ round: 0, bills: 0, things: 0, at: 0 });
  useEffect(() => {
    if (!g || g.phase !== "load") return;
    const s = seen.current;
    if (s.round !== g.round) Object.assign(s, { round: g.round, bills: 0, things: 0 });
    const text = moveShout(g, byId, g.bills.slice(s.bills), g.things.slice(s.things));
    if (g.bills.length > s.bills) sfx.coin();
    s.bills = g.bills.length;
    s.things = g.things.length;
    if (!text || Date.now() - s.at < 3500) return;
    s.at = Date.now();
    speak(text, { wait: 900 });
  }, [g, byId]);
}

function Stage({ g, room, byId, players, paused }: { g: MvPublic; room: HostGameProps["room"]; byId: Names; players: PlayerView[]; paused: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(0);
  useStage("move");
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
    <div className="tv-stage tv-ui" data-testid="move" data-phase={g.phase}>
      <div className="tv-stage-box">
        <Scene room={room} g={g} byId={byId} />
      </div>
      <div ref={box} className="tv-stage-top">
        <div className="mv h-full" style={{ fontSize: 16 * u }}>
      {u > 0 && (
        <motion.div key={g.phase} className="absolute inset-0" {...phaseIn}>
          {g.phase === "intro" && <Intro g={g} elapsed={elapsed} />}
          {g.phase === "brief" && <Brief g={g} u={u} byId={byId} />}
          {g.phase === "load" && <Load g={g} u={u} byId={byId} />}
          {g.phase === "drive" && <Drive g={g} elapsed={elapsed} />}
          {g.phase === "bill" && <Bill g={g} u={u} byId={byId} players={players} />}
        </motion.div>
      )}
        </div>
      </div>
    </div>
  );
}

// ---------- Вступ ----------

const STEPS = [
  { kind: "piano", a: 0.5, title: "Крути телефоном", text: "Як кермом: річ повертається разом із ним. Пальцем веди її вбік" },
  { kind: "sofa", a: 0, title: "Кузов один на всіх", text: "Складайте щільно: усе, що вище червоної лінії, зніме міст" },
  { kind: "goose", a: 0, title: "Потім їдемо", text: "Газ і гальма трусять купу. Хиліть телефони проти неї, усі разом" },
  { kind: "servant", a: -0.35, title: "Хто завалив, той платить", text: "Гра бачить, хто штовхнув. Дві речі за борт — і рахунок за сервант" },
];

function Intro({ g, elapsed }: { g: MvPublic; elapsed: () => number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 200);
    return () => clearInterval(id);
  }, []);
  const k = elapsed() / (g.timer?.duration || 1);
  return (
    <div className="flex h-full flex-col">
      <h2 className="mv-d mv-title mt-[0.05em] text-center text-[6em] leading-[1.15]">Переїзд</h2>
      <div className="mt-auto mb-[1.4em] grid grid-cols-4 gap-[0.9em] px-[1.4em]">
        {STEPS.map((s, i) => (
          <motion.div key={s.kind} className="mv-box flex flex-col items-center px-[0.8em] py-[0.7em] text-center" initial={false} animate={k > 0.04 + i * 0.2 ? { opacity: 1, y: 0 } : { opacity: 0, y: 50 }}>
            <ThingPic kind={s.kind} a={s.a} className="h-[7.5em] w-[7.5em]" />
            <b className="mv-d mt-[0.2em] text-[1.5em] leading-tight">{s.title}</b>
            <span className="mt-[0.2em] text-[1.18em] leading-snug">{s.text}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ---------- Перед ходкою ----------

function Brief({ g, u, byId }: { g: MvPublic; u: number; byId: Names }) {
  const tw = g.twist && MV_TWISTS[g.twist];
  const first = g.turns.slice(0, 4);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[1em] px-[3em]">
      <div className="mv-carton w-[46em] max-w-full px-[1.6em] py-[1.1em]">
        <div className="flex items-center justify-between gap-[1em]">
          <h2 className="mv-d text-[3em] leading-none">
            Ходка {g.round} з {g.rounds}
            {g.mult > 1 && <span className="ml-[0.4em] inline-block rotate-[-3deg] rounded-[0.2em] bg-[var(--mr)] px-[0.3em] text-white">усе ×2</span>}
          </h2>
          <Timer timer={g.timer} serverNow={g.serverNow} size={74 * u} />
        </div>
        <div className="mv-box mt-[0.8em] px-[1em] py-[0.7em]" data-testid="move-twist">
          <b className="mv-d block text-[2em] leading-tight">{tw ? tw.title : "Без сюрпризів"}</b>
          <span className="block text-[1.4em] leading-snug">{tw ? tw.text : "Гріємо руки. Далі буде весело"}</span>
        </div>
        <p className="mt-[0.7em] text-[1.25em]">Речей: {g.total}. Серед них — бабусин сервант і живий гусак</p>
      </div>
      <div className="mv-box flex items-center gap-[1.2em] px-[1.1em] py-[0.5em]">
        <b className="mv-d text-[1.3em]">Першими ловлять:</b>
        {first.map((t) => (
          <span key={t.n} className="flex items-center gap-[0.4em] text-[1.25em]">
            {t.by.map((id) => (
              <Avatar key={id} avatar={byId.get(id)?.avatar ?? 0} size={38 * u} seed={byId.get(id)?.joinedAt} />
            ))}
            {t.by.map((id) => byId.get(id)?.name).join(" і ")}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------- Навантаження ----------

const WHY: Record<MvBill["why"], (kind: string) => string> = {
  fell: (k) => `за ${mvItem(k).bill}`,
  broke: (k) => `розбито: ${mvItem(k).bill}`,
  collapse: () => "завал: сервант",
};

function BillRow({ b, byId, u }: { b: MvBill; byId: Names; u: number }) {
  return (
    <div className="flex items-center gap-[0.4em] text-[1.12em] leading-tight">
      {b.who.length ? b.who.map((id) => <Avatar key={id} avatar={byId.get(id)?.avatar ?? 0} size={26 * u} seed={byId.get(id)?.joinedAt} />) : <ThingPic kind="goose" px={64} className="h-[1.700em] w-[1.700em]" />}
      <span className="min-w-0 flex-1 truncate">{WHY[b.why](b.kind)}</span>
      <b className="mv-d" style={{ color: b.who.length ? "var(--mr)" : undefined }}>
        {b.who.length ? `−${b.sum}` : "винен гусак"}
      </b>
    </div>
  );
}

function Load({ g, u, byId }: { g: MvPublic; u: number; byId: Names }) {
  const left = g.turns.length;
  const last = g.bills[g.bills.length - 1];
  const [big, setBig] = useState<MvBill | null>(null);
  useEffect(() => {
    if (!last || (last.why !== "collapse" && last.kind !== "servant")) return;
    setBig(last);
    const id = setTimeout(() => setBig(null), 2600);
    return () => clearTimeout(id);
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const wind = useWind(g.twist === "wind");
  return (
    <>
      <div className="absolute top-[0.8em] left-[0.8em] flex w-[15em] flex-col gap-[0.6em]">
        <div className="mv-carton px-[0.8em] py-[0.45em]">
          <b className="mv-d block text-[1.35em] leading-tight">
            Ходка {g.round} з {g.rounds}
            {g.mult > 1 && " · ×2"}
          </b>
          <span className="text-[1.1em] leading-tight">{left ? `Ще летітиме: ${left}` : "Останнє в повітрі"}</span>
        </div>
        {g.twist && <span className="mv-pill mv-d self-start !bg-[var(--my)] px-[0.7em] text-[1.1em]">{MV_TWISTS[g.twist].title}{wind !== 0 && <Arrow dir={wind > 0 ? 1 : -1} power={Math.abs(wind)} />}</span>}
        {left > 0 && (
          <div className="mv-box flex flex-col gap-[0.3em] px-[0.6em] py-[0.45em]" data-testid="move-next">
            <span className="text-[1.05em] leading-none">Далі:</span>
            {g.turns.slice(0, 3).map((t) => (
              <div key={t.n} className="mv-in flex items-center gap-[0.4em]">
                {t.by.map((id) => (
                  <Avatar key={id} avatar={byId.get(id)?.avatar ?? 0} size={28 * u} seed={byId.get(id)?.joinedAt} />
                ))}
                <span className="min-w-0 flex-1 truncate text-[1.1em]">{t.by.map((id) => byId.get(id)?.name).join(", ")}</span>
                <ThingPic kind={t.offers[t.pick]} px={96} className="h-[2.6em] w-[2.6em]" />
              </div>
            ))}
          </div>
        )}
      </div>
      {g.bills.length > 0 && (
        <div className="mv-bill absolute top-0 right-[1em] flex w-[16.500em] flex-col gap-[0.3em] px-[0.7em] pt-[0.5em]" data-testid="move-bills">
          <b className="mv-d text-[1.25em] leading-tight">Рахунок</b>
          {g.bills.slice(-6).map((b) => (
            <div key={b.id} className="mv-in">
              <BillRow b={b} byId={byId} u={u} />
            </div>
          ))}
        </div>
      )}
      {big && (
        <div className="absolute inset-x-0 top-[24%] flex justify-center" data-testid="move-collapse">
          <div key={big.id} className="mv-stamp mv-box !bg-[var(--mr)] px-[1em] py-[0.4em] text-center text-white">
            <b className="mv-d block text-[3em] leading-[1.05]">{big.why === "collapse" ? "Завал!" : big.why === "broke" ? "Прощавай, серванте!" : "Сервант за бортом!"}</b>
            <span className="text-[1.6em] leading-tight">{big.who.length ? `Платить ${big.who.map((id) => byId.get(id)?.name).join(" і ")}: −${big.sum}` : "Винен гусак. З гусака взяти нічого"}</span>
          </div>
        </div>
      )}
    </>
  );
}

/** Вітер приходить кадрами, а не станом: стрілку оновлюємо кілька разів на секунду */
function useWind(on: boolean) {
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!on) return setW(0);
    const id = setInterval(() => setW(Math.round((((window as unknown as { __move?: { w?: number } }).__move?.w ?? 0) / 340) * 5) / 5), 200);
    return () => clearInterval(id);
  }, [on]);
  return w;
}
const Arrow = ({ dir, power }: { dir: number; power: number }) => (
  <svg viewBox="0 0 90 40" className="h-[2em] w-[4.5em]" style={{ transform: `scaleX(${dir})` }}>
    <path d="M4 14h48V4l34 16-34 16V26H4z" fill="#d8342c" fillOpacity={0.35 + power * 0.65} stroke="#1d1a26" strokeWidth={4} strokeLinejoin="round" />
  </svg>
);

// ---------- Дорога ----------

const CUE = {
  gas: { title: "Газ!", dir: 1 },
  brake: { title: "Гальма!", dir: -1 },
  bump: { title: "Яма!", dir: 0 },
  bridge: { title: "Міст! Пригнутися", dir: 0 },
} as const;

function Drive({ g, elapsed }: { g: MvPublic; elapsed: () => number }) {
  const [ms, setMs] = useState(0);
  const needle = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = setInterval(() => {
      setMs(elapsed());
      const l = (window as unknown as { __move?: { d?: number[] } }).__move?.d?.[1] ?? 0;
      if (needle.current) needle.current.style.left = `${50 + l * 0.44}%`;
    }, 80);
    return () => clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cue = g.ride.find((r) => ms > r.at - 1200 && ms < r.at + Math.min(r.len, 1500));
  const key = cue ? `${cue.cue}-${cue.at}` : "";
  useEffect(() => {
    if (!cue) return;
    const c = CUE[cue.cue];
    speak(c.dir ? `${c.title} Хиліть ${c.dir > 0 ? "праворуч" : "ліворуч"}!` : c.title, { wait: 700 });
    if (cue.cue === "brake") sfx.squeak();
    else if (cue.cue === "gas") sfx.motor();
    else sfx.horn();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = cue && CUE[cue.cue];
  return (
    <div className="flex h-full flex-col items-center gap-[0.6em] pt-[0.8em]">
      <div className={`mv-box flex h-[6.200em] items-center gap-[1em] px-[1.4em] ${c?.dir ? "!bg-[var(--my)]" : ""}`} data-testid="move-cue">
        {c?.dir === -1 && <Arrow dir={-1} power={1} />}
        <span key={key} className="mv-in text-center">
          <b className="mv-d block text-[3em] leading-none">{c ? c.title : "Поїхали!"}</b>
          <span className="text-[1.5em] leading-tight">{c ? (c.dir ? `Хиліть ${c.dir > 0 ? "праворуч" : "ліворуч"}, усі разом` : cue.cue === "bridge" ? "Усе, що вище лінії, лишиться тут" : "Тримайтеся за повітря") : "Стежте за командами, телефони напоготові"}</span>
        </span>
        {c?.dir === 1 && <Arrow dir={1} power={1} />}
      </div>
      {/* Спільний нахил: повзунок у рівень */}
      <div className="mv-box relative h-[2em] w-[24em] !rounded-full">
        <i className="absolute inset-y-0 left-1/2 w-[0.16em] -translate-x-1/2 bg-[var(--mi)] opacity-40" />
        <div ref={needle} className="absolute top-1/2 left-1/2 h-[1.3em] w-[2.6em] -translate-x-1/2 -translate-y-1/2 rounded-full border-[0.16em] border-[var(--mi)] bg-[#9ad86f] transition-[left] duration-100" />
      </div>
    </div>
  );
}

// ---------- Рахунок за ходку ----------

function Bill({ g, u, byId, players }: { g: MvPublic; u: number; byId: Names; players: PlayerView[] }) {
  const ok = g.things.filter((t) => Object.values(g.delivered).some((l) => l.includes(t.kind)));
  const list = [...players].filter((p) => p.id in g.gained).sort((a, b) => (g.gained[b.id] ?? 0) - (g.gained[a.id] ?? 0));
  const count = Object.values(g.delivered).flat().length / (g.twist === "pair" && list.length > 1 ? 2 : 1);
  useEffect(() => {
    sfx.applause();
    if (ok.length > g.total / 2) burst({ y: 0.5 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const fines = (id: string) => g.bills.filter((b) => b.who.includes(id));
  return (
    <div className="flex h-full items-center justify-center p-[1em]">
      <div className="mv-bill w-[56em] max-w-full px-[1.6em] pt-[0.8em]" data-testid="move-bill">
        <div className="flex items-end justify-between border-b-[0.16em] border-dashed border-[var(--mi)] pb-[0.4em]">
          <b className="mv-d text-[2.3em] leading-none">Накладна № {g.round}</b>
          <span className="text-[1.4em] leading-none">
            Доїхало речей: <b className="mv-d">{Math.round(count)}</b> з {g.total}
          </span>
        </div>
        <div className={list.length > 5 ? "py-[0.2em]" : "py-[0.5em]"}>
          {list.map((p) => (
            <div key={p.id} className={`flex items-center gap-[0.7em] border-b border-[#1d1a2633] ${list.length > 5 ? "py-[0.14em]" : "py-[0.4em]"}`}>
              <Avatar avatar={p.avatar} size={(list.length > 5 ? 38 : 48) * u} seed={p.joinedAt} offline={!p.connected} />
              <b className="w-[7em] shrink-0 truncate text-[1.3em]">{p.name}</b>
              <span className="flex min-w-0 flex-1 items-center gap-[0.15em]">
                {(g.delivered[p.id] ?? []).map((k, i) => (
                  <ThingPic key={i} kind={k} px={96} className="h-[2.8em] w-[2.8em] shrink" />
                ))}
                {!g.delivered[p.id]?.length && <span className="text-[1.1em] opacity-70">нічого не довезено</span>}
              </span>
              <span className="flex shrink-0 flex-col items-end text-[1em] leading-tight">
                {g.leaned.includes(p.id) && <span className="text-[#1d7a34]">нахил +{MV_POINTS.lean}</span>}
                {fines(p.id).length > 0 && <span className="text-[var(--mr)]">рахунок −{fines(p.id).reduce((s, b) => s + Math.round(b.sum / b.who.length), 0)}</span>}
              </span>
              <b className="mv-d w-[4em] text-right text-[1.5em]" style={{ color: g.gained[p.id] < 0 ? "var(--mr)" : "#1d7a34" }}>
                {money(g.gained[p.id])}
              </b>
              <b className="mv-d w-[4em] text-right text-[1.5em]">
                <Odometer value={p.score} />
              </b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
