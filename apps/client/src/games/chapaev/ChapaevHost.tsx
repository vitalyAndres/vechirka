import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CHAPAEV_COMEBACK_GAP, CHAPAEV_TWISTS, type ChapaevPublic, type ChapaevSeat, type ChapaevTwist } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { chapaevLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { BoardCanvas, seatColor } from "./Board";

/** Місце під дошкою, px */
const BELOW = 28;

export function ChapaevHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<ChapaevPublic>(state);
  useNarration(g ? chapaevLine(g, new Map(players.map((p) => [p.id, p]))) : null);
  const byId = new Map(players.map((p) => [p.id, p]));
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;

  const avatars = Object.fromEntries(players.map((p) => [p.id, p.avatar]));
  const dim = g.phase === "intro" || g.phase === "roundIntro" || g.phase === "roundEnd" || g.phase === "twist";
  const overlayKey = g.phase === "result" ? `result-${g.shot}` : g.phase === "twist" ? `twist-${g.shot}-${g.twist?.kind}` : `${g.phase}-${g.round?.number}`;

  return (
    <div className="flex min-h-0 flex-1 gap-6">
      <FitSquare>
        <BoardCanvas room={room} discs={g.discs} seats={g.seats} avatars={avatars} turn={g.phase === "aim" ? g.turn : null} volley={g.phase === "volley"} aim={g.phase === "aim" ? g.aim : null} dim={dim} twist={g.twist} />
        <AnimatePresence mode="wait">
          <motion.div
            key={overlayKey}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-10"
          >
            {g.phase === "intro" && <Intro g={g} count={players.length} />}
            {g.phase === "roundIntro" && <RoundIntro g={g} byId={byId} />}
            {g.phase === "twist" && g.twist && <TwistCard twist={g.twist} byId={byId} />}
            {g.phase === "result" && <ShotToast g={g} byId={byId} />}
            {g.phase === "roundEnd" && <RoundEnd g={g} byId={byId} />}
          </motion.div>
        </AnimatePresence>
      </FitSquare>
      <SidePanel g={g} byId={byId} />
    </div>
  );
}

/** Квадрат максимального розміру у вільному місці */
function FitSquare({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const el = outer.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize(Math.max(300, Math.min(r.width, window.innerHeight - r.top - BELOW)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return (
    <div ref={outer} className="flex min-w-0 flex-[1.6] items-start justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        {children}
      </div>
    </div>
  );
}

function useHostSounds(g: ChapaevPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.round?.number}-${g.shot}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "roundIntro") sfx.gong();
    if (g.phase === "volley") sfx.drumroll();
    if (g.phase === "twist") {
      if (g.twist && CHAPAEV_TWISTS[g.twist.kind].sneaky) sfx.sneaky();
      else sfx.drumroll();
    }
    if (g.phase === "result" && g.last?.knocked) {
      sfx.ding();
      if (g.last.knocked >= 2) burst({ x: 0.35, y: 0.45, power: 1.2 });
    }
    if (g.phase === "roundEnd") {
      sfx.fanfare();
      if (g.roundWinner) setTimeout(() => celebrate(1500), 300);
    }
  }, [g]);
}

function SidePanel({ g, byId }: { g: ChapaevPublic; byId: Map<string, PlayerView> }) {
  const r = g.round;
  const turn = byId.get(g.turn ?? "");
  const turnSeat = g.seats.find((s) => s.id === g.turn);
  const seats = [...g.seats].sort((a, b) => (a.place ?? 0) - (b.place ?? 0));
  return (
    <div className="flex min-w-[300px] flex-1 flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {r && (
          <Chip>
            Раунд {r.number}/{r.total}
          </Chip>
        )}
        {r && <Chip className="bg-cream text-ink">{r.mode === "duo" ? "⚔️ Дуель" : "🌀 Усі проти всіх"}</Chip>}
        {r && (
          <Chip className={r.shotsLeft <= 5 ? "bg-buoy text-white" : "bg-night-2 text-cream"}>
            Ударів лишилось: {r.shotsLeft}
          </Chip>
        )}
      </div>

      <AnimatePresence mode="wait">
        {g.phase === "aim" && turn && (
          <motion.div
            key={`${g.turn}-${g.shot}`}
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            className="card flex items-center gap-4 p-4"
            style={{ borderColor: seatColor(turnSeat) }}
          >
            <Avatar avatar={turn.avatar} size={72} offline={!turn.connected} bob />
            <div className="min-w-0 flex-1">
              <div className={`text-sm font-bold ${g.bonus ? "text-sun" : "text-cream/60"}`}>{g.bonus ? "💨 Друге дихання — ще удар!" : "Б'є"}</div>
              <div className="font-display truncate text-3xl font-black" style={{ color: seatColor(turnSeat) }}>
                {turn.name}
              </div>
            </div>
            <Timer timer={g.timer} serverNow={g.serverNow} size={72} />
          </motion.div>
        )}
        {g.phase === "volley" && (
          <motion.div key="volley" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0 }} className="sticker flex items-center gap-4 bg-buoy p-4 text-white" data-testid="volley">
            <span className="text-5xl">🎺</span>
            <div className="min-w-0 flex-1">
              <div className="font-display text-3xl font-black">Залп!</div>
              <div className="text-base leading-tight font-bold">Усі цілять потай і б'ють одночасно</div>
            </div>
            <Timer timer={g.timer} serverNow={g.serverNow} size={72} />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {g.twist && (g.phase === "aim" || g.phase === "rolling") && (
          <motion.div
            key={`tw-${g.shot}-${g.twist.kind}`}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`sticker-sm flex items-center gap-3 px-4 py-2 ${CHAPAEV_TWISTS[g.twist.kind].sneaky ? "bg-buoy text-white" : "bg-grape text-cream"}`}
          >
            <span className="text-3xl">{CHAPAEV_TWISTS[g.twist.kind].emoji}</span>
            <span className="font-display text-xl font-black">{CHAPAEV_TWISTS[g.twist.kind].title}</span>
          </motion.div>
        )}
        {g.phase === "rolling" && (
          <motion.div key="rolling" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="card p-4 text-center font-display text-2xl font-black">
            💨 Летить!
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-col gap-2">
        {seats.map((s) => (
          <SeatRow key={s.id} seat={s} p={byId.get(s.id)} wins={g.wins[s.id] ?? 0} active={g.turn === s.id && g.phase === "aim"} loaded={!!g.volley?.includes(s.id)} duo={r?.mode === "duo"} />
        ))}
      </div>
    </div>
  );
}

function SeatRow({ seat, p, wins, active, loaded, duo }: { loaded: boolean; seat: ChapaevSeat; p?: PlayerView; wins: number; active: boolean; duo: boolean }) {
  if (!p) return null;
  const color = seatColor(seat);
  const out = seat.discs === 0;
  return (
    <motion.div
      layout
      className={`sticker-sm flex items-center gap-3 py-2 pr-3 pl-2 ${active ? "bg-night-3" : "bg-night-2"} ${out ? "opacity-45" : ""}`}
      style={{ borderColor: active ? color : undefined }}
    >
      <Avatar avatar={p.avatar} size={40} offline={!p.connected} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-black" style={{ color }}>
          {p.name}
        </div>
        <div className="flex gap-1">
          {out ? (
            <span className="text-xs font-bold text-cream/60">{duo ? "без шашок" : seat.place ? `вибув · ${seat.place} місце` : "вибув"}</span>
          ) : (
            Array.from({ length: seat.discs }, (_, i) => <span key={i} className="h-3.5 w-3.5 rounded-full border-2 border-ink" style={{ background: color }} />)
          )}
        </div>
      </div>
      {loaded && <span className="text-xl">🎯</span>}
      {wins > 0 && <span className="font-display text-lg font-black text-sun">{duo ? "🏆".repeat(wins) : `🏆${wins}`}</span>}
    </motion.div>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card max-w-2xl p-8 text-center ${className}`}>{children}</div>;
}

function Intro({ g, count }: { g: ChapaevPublic; count: number }) {
  const duo = count <= 2;
  return (
    <Card>
      <div className="mb-2 text-7xl">⚫</div>
      <h1 className="font-display text-outline mb-5 text-5xl font-black text-sun">Чапаєв</h1>
      <ul className="flex flex-col gap-3 text-left text-xl font-bold">
        <li>📱 Телефон — це пульт: обери шашку за номером (номери — над шашками на екрані), тягни від центру назад, як рогатку, і тисни «Удар!». Вгору на телефоні — вгору на екрані.</li>
        <li>💥 Збий чужі шашки з дошки. Б'ємо по черзі: один удар — і хід переходить далі.</li>
        <li>🎲 Перший раунд починає жереб, далі — той, кому в минулому раунді пощастило найменше.</li>
        <li>💨 Друге дихання: хто відстає від лідера на {CHAPAEV_COMEBACK_GAP}+ шашки, б'є ще раз поспіль.</li>
        {duo ? (
          <li>⚔️ Дуель, по 8 шашок: перемагає, хто першим виграє два раунди.</li>
        ) : (
          <li>🌀 Усі проти всіх, по {g.discs.length ? Math.round(g.discs.length / count) : count <= 4 ? 5 : count <= 6 ? 4 : 3} шашки. Останній на дошці виграє раунд.</li>
        )}
        <li>🎺 Час від часу лунає «Залп»: усі цілять потай і б'ють одночасно. А на чужий удар можна поставити.</li>
        <li>😈 Іноді перед ударом трапляються фішечки й підлянки: лід, протяг, бомба…</li>
        <li>⏱ Ударів у раунді обмаль — якщо скінчаться, перемагає той, у кого більше шашок.</li>
      </ul>
    </Card>
  );
}

function RoundIntro({ g, byId }: { g: ChapaevPublic; byId: Map<string, PlayerView> }) {
  const r = g.round!;
  const first = byId.get(g.turn ?? "");
  return (
    <div className="flex flex-col items-center gap-3">
      <motion.div initial={{ scale: 3 }} animate={{ scale: 1 }} className="font-display text-outline text-8xl font-black text-sun">
        Раунд {r.number}
      </motion.div>
      <Chip className="bg-cream text-ink">{r.mode === "duo" ? "⚔️ Дуель" : "🌀 Усі проти всіх"} · {r.shotsLeft} ударів</Chip>
      {first && (
        <div className="font-display text-outline text-3xl font-black text-cream">
          {r.number === 1 ? "🎲 Жереб: " : "🔄 Реванш: "}починає {first.name}
        </div>
      )}
    </div>
  );
}

function ShotToast({ g, byId }: { g: ChapaevPublic; byId: Map<string, PlayerView> }) {
  const l = g.last;
  if (!l) return null;
  if (l.volley)
    return (
      <motion.div initial={{ y: 40 }} animate={{ y: 0 }} className="flex flex-col items-center gap-2 self-end" data-testid="volley-result">
        <div className="sticker bg-sun px-6 py-2 text-3xl font-black text-ink">🎺 Залп: збито шашок — {l.knocked}</div>
        <div className="flex flex-wrap justify-center gap-2">
          {l.volley.map((r) => (
            <span key={r.id} className={`sticker-sm px-3 py-1 text-xl font-black ${r.knocked ? "bg-mint text-ink" : "bg-night-3"}`}>
              {byId.get(r.id)?.name}: {r.knocked ? `${r.knocked} · +${r.points}` : r.lost ? "сам собі ворог" : "мимо"}
            </span>
          ))}
        </div>
        {l.eliminated.length > 0 && <div className="sticker-sm bg-night-3 px-4 py-2 text-xl font-black">☠️ Вибуває: {l.eliminated.map((id) => byId.get(id)?.name).join(", ")}</div>}
      </motion.div>
    );
  const who = byId.get(l.by)?.name ?? "";
  const out = l.eliminated.map((id) => byId.get(id)?.name).filter(Boolean);
  let text: string;
  let cls = "bg-cream text-ink";
  if (l.knocked >= 3) {
    text = `🔥 ${who}: ${l.knocked} шашки одним ударом! +${l.points}`;
    cls = "bg-sun text-ink";
  } else if (l.knocked === 2) {
    text = `💥 ${who}: дуплет! +${l.points}`;
    cls = "bg-sun text-ink";
  } else if (l.knocked === 1) {
    text = `🎯 ${who} збиває шашку! +${l.points}`;
    cls = "bg-mint text-ink";
  } else if (l.lost) text = `🙃 ${who}: шашка за бортом`;
  else text = `💨 ${who}: мимо`;
  return (
    <motion.div initial={{ y: 40 }} animate={{ y: 0 }} className="flex flex-col items-center gap-3 self-end">
      <div className={`sticker px-6 py-3 text-3xl font-black ${cls}`}>{text}</div>
      {l.twist === "golden" && l.knocked > 0 && <div className="sticker-sm bg-grape px-4 py-2 text-xl font-black text-cream">💰 Золотий удар: бали ×3</div>}
      {out.length > 0 && <div className="sticker-sm bg-night-3 px-4 py-2 text-xl font-black">☠️ Вибуває: {out.join(", ")}</div>}
    </motion.div>
  );
}

function RoundEnd({ g, byId }: { g: ChapaevPublic; byId: Map<string, PlayerView> }) {
  const w = byId.get(g.roundWinner ?? "");
  const r = g.round!;
  const decided = Object.values(g.wins).some((x) => x >= 2) && r.mode === "duo";
  const last = decided || r.number >= r.total;
  return (
    <Card className="flex flex-col items-center gap-3">
      <div className="text-6xl">{w ? "🏆" : "🤝"}</div>
      {w && <Avatar avatar={w.avatar} size={110} bob />}
      <h2 className="font-display text-outline text-5xl font-black text-sun">{w ? `${w.name} виграє раунд!` : "Нічия"}</h2>
      {g.roundByShots && <p className="text-xl font-bold text-cream/80">Удари скінчились — {w ? "у переможця найбільше шашок" : "шашок і збитих порівну"}</p>}
      <p className="text-xl font-bold text-cream/70">{last ? "Це був останній раунд — рахуємо бали…" : "Розставляємо шашки заново…"}</p>
    </Card>
  );
}

function TwistCard({ twist, byId }: { twist: ChapaevTwist; byId: Map<string, PlayerView> }) {
  const t = CHAPAEV_TWISTS[twist.kind];
  const p = byId.get(twist.player);
  const victim = byId.get(twist.victim ?? "");
  useEffect(() => {
    burst({ x: 0.35, y: 0.4, power: 1 });
  }, []);
  return (
    <Card className="flex flex-col items-center gap-3">
      <motion.div
        initial={{ y: -30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className={`font-display rounded-full px-6 py-1.5 text-2xl font-black tracking-widest uppercase ${t.sneaky ? "bg-buoy text-white" : "bg-grape text-cream"}`}
      >
        {t.sneaky ? "😈 Підлянка!" : "⚡ Фішечка!"}
      </motion.div>
      <motion.div
        initial={{ scale: 0, rotate: 200 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 160, damping: 12, delay: 0.2 }}
        className="text-[7rem] leading-none"
      >
        {t.emoji}
      </motion.div>
      <motion.h2 initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.45 }} className="font-display text-outline text-6xl font-black text-sun">
        {t.title}
      </motion.h2>
      <p className="text-2xl font-bold">{t.text}</p>
      {twist.kind === "target" && victim && <p className="text-xl font-black text-cream/80">Мішень — шашка гравця {victim.name}</p>}
      {p && (
        <div className="mt-1 flex items-center gap-3">
          <Avatar avatar={p.avatar} size={56} bob />
          <span className="font-display text-2xl font-black">Б'є {p.name}</span>
        </div>
      )}
    </Card>
  );
}
