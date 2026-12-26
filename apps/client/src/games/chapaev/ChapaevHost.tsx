import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { CHAPAEV_ARENAS, CHAPAEV_COLORS, CHAPAEV_FX, CHAPAEV_KINDS, CHAPAEV_PICKUPS, CHAPAEV_POINTS, chapaevClassicRules, chapaevSeatOf, chapaevTeam, getChapaevArena, type ChapaevPickupKind, type ChapaevPublic, type ChapaevSeat, type ChapaevShotRow } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { chapaevLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { BoardCanvas, DiscIcon, Sketch, seatColor, seatName } from "./Board";
import { paintAim, paintBall, paintCannon, paintDisc, paintPickup, star, type G } from "./paint";

/** Місце під дошкою, px */
const BELOW = 34;
type Names = Map<string, PlayerView>;

export function ChapaevHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<ChapaevPublic>(state);
  const byId: Names = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? chapaevLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  if (g.phase === "intro") return g.mode === "classic" ? <ClassicIntro g={g} byId={byId} /> : <Intro turns={g.mode === "turns"} />;

  const names = Object.fromEntries([...players.map((p) => [p.id, p.name]), ...g.seats.map((s) => [s.id, seatName(s, byId)])]);
  return (
    <div className="flex min-h-0 flex-1 gap-5">
      <FitSquare>
        <BoardCanvas room={room} g={g} names={names} dim={g.phase === "roundEnd"} />
        {g.phase === "roundIntro" && (g.mode === "classic" ? <FrontCard g={g} byId={byId} /> : <ArenaCard g={g} />)}
        {g.phase === "roundEnd" && <RoundEnd g={g} byId={byId} />}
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
      const room = el.parentElement!.getBoundingClientRect().width - 340;
      setSize(Math.max(300, Math.min(room, window.innerHeight - r.top - BELOW)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el.parentElement!);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return (
    <div ref={outer} className="[container-type:inline-size] relative shrink-0 self-start" style={{ width: size, height: size }}>
      {children}
    </div>
  );
}

function useHostSounds(g: ChapaevPublic | null) {
  const prev = useRef("");
  const ready = useRef(0);
  useEffect(() => {
    if (!g) return;
    if (g.ready.length > ready.current) sfx.pop();
    ready.current = g.ready.length;
    const key = `${g.phase}-${g.round?.number}-${g.shot}-${g.ring}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "roundIntro") sfx.gong();
    if (g.phase === "aim" && g.cracked) sfx.creak();
    if (g.phase === "result" && g.last && g.last.knocked >= 3) sfx.applause();
    if (g.phase === "roundEnd") {
      sfx.fanfare();
      if (g.roundWinner) setTimeout(() => celebrate(1500), 300);
    }
  }, [g]);
}

// ---------- Бічна панель ----------

function SidePanel({ g, byId }: { g: ChapaevPublic; byId: Names }) {
  const r = g.round!;
  if (r.goal)
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Chip>Раунд {r.number}</Chip>
          <Chip className="bg-sun text-[#1d120a]">Класика · до {r.goal} перемог</Chip>
        </div>
        <Status g={g} byId={byId} />
        <div className="flex flex-col gap-2.5">
          {g.seats.map((s) => (
            <ArmyRow key={s.id} g={g} seat={s} byId={byId} />
          ))}
        </div>
      </div>
    );
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Chip>
          Раунд {r.number}/{r.total}
        </Chip>
        <Chip className="bg-sun text-[#1d120a]">{getChapaevArena(r.arena).title}</Chip>
        {g.seats.length <= 4 && <p className="w-full text-lg leading-snug font-bold text-cream/75">{getChapaevArena(r.arena).text}</p>}
      </div>
      <Status g={g} byId={byId} />
      <div className={`flex flex-col ${g.seats.length > 6 ? "gap-1.5" : "gap-2"}`}>
        {g.seats.map((s) => (
          <SeatRow key={s.id} g={g} seat={s} p={byId.get(s.id)} rows={g.seats.length} />
        ))}
      </div>
    </div>
  );
}

/** Що відбувається просто зараз */
function Status({ g, byId }: { g: ChapaevPublic; byId: Names }) {
  const turn = byId.get(g.turn ?? "");
  const box = "card relative flex min-h-[120px] flex-col justify-center gap-0.5 px-4 py-3";
  if (g.phase === "aim") {
    const seat = chapaevSeatOf(g.seats, g.turn);
    return (
      <div className={box}>
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <div className="font-display truncate text-3xl leading-tight font-black" style={turn ? { color: seatColor(seat) } : undefined}>
              {turn ? turn.name : "Усі цілять!"}
            </div>
            <div className="text-lg leading-tight font-bold text-cream/75">
              {turn ? (g.bonus ? (g.mode === "classic" ? `Влучання! Удар ${g.streak} з ${g.round!.series}` : "Друге дихання: ще один удар") : "б'є просто зараз") : "Стрілки видно всім. Хтось уже цілить у тебе"}
            </div>
          </div>
          <Timer timer={g.timer} serverNow={g.serverNow} size={76} sound />
        </div>
        {g.cracked && <div className="mt-1 rounded-lg bg-buoy px-3 py-1 text-lg font-black text-white">Край тріснув — упаде після цього удару!</div>}
        {g.wind && !g.cracked && <Wind g={g} />}
        {g.left !== null && <div className="mt-1 text-lg font-black text-sun">Ударів до кінця раунду: {g.left}</div>}
      </div>
    );
  }
  if (g.phase === "crumble")
    return (
      <motion.div {...phaseIn} className={`${box} !bg-buoy text-white`}>
        <div className="font-display text-3xl leading-tight font-black">Край обсипався!</div>
        <div className="text-lg leading-tight font-bold">{g.crumbled.length ? `У ямі шашки: ${g.crumbled.map((id) => byId.get(id)?.name).join(", ")}` : "Цього разу всі встигли відсунутись"}</div>
      </motion.div>
    );
  if (g.phase === "result" && g.last) return <ShotSummary g={g} byId={byId} className={box} />;
  return (
    <div className={box}>
      <div className="font-display text-3xl font-black">{g.phase === "rolling" ? "Вогонь!" : g.phase === "roundIntro" ? (turn ? `Починає ${turn.name}` : "До зброї!") : "Раунд зіграно"}</div>
      {g.phase === "rolling" && <div className="text-lg font-bold text-cream/75">Тримайте свої шашки поглядом</div>}
    </div>
  );
}

function Wind({ g }: { g: ChapaevPublic }) {
  const a = (Math.atan2(g.wind!.y, g.wind!.x) * 180) / Math.PI;
  return (
    <div className="mt-1 flex items-center gap-2 text-lg font-black">
      <svg viewBox="0 0 40 40" className="h-8 w-8 shrink-0" style={{ transform: `rotate(${a}deg)` }}>
        <path d="M4 20h24M20 9l13 11-13 11" fill="none" stroke="var(--color-mint)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Вітер дме сюди
    </div>
  );
}

const plural = (n: number, one: string, few: string, many: string) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
const discsWord = (n: number) => `${n} ${plural(n, "шашка", "шашки", "шашок")}`;

function rowText(r: ChapaevShotRow) {
  const parts = [];
  if (r.captains) parts.push(r.captains > 1 ? `командирів: ${r.captains}` : "командир");
  if (r.knocked > r.captains) parts.push(discsWord(r.knocked - r.captains));
  if (!r.knocked) parts.push(r.lost ? "своя ж шашка в ямі" : "мимо");
  return parts.join(" і ") + (r.cannon && r.knocked ? " з гармати" : "");
}

function ShotSummary({ g, byId, className }: { g: ChapaevPublic; byId: Names; className: string }) {
  const l = g.last!;
  const good = l.rows.filter((r) => r.knocked);
  const rows = (good.length ? good : l.rows.filter((r) => r.lost)).slice(0, g.seats.length > 6 ? 2 : 3);
  return (
    <motion.div {...phaseIn} className={className} data-testid="shot-result">
      <div className="font-display text-2xl leading-tight font-black">
        {l.eliminated.length ? `Вибуває: ${l.eliminated.map((id) => seatName(g.seats.find((s) => s.id === id), byId)).join(", ")}` : l.knocked ? `Збито: ${l.knocked}` : rows.length ? "Лише власні втрати" : "Усі повз. Оце стрільці!"}
      </div>
      {rows.map((r) => (
        <div key={r.id} className="flex items-baseline gap-2 text-lg leading-tight font-bold">
          <span className="truncate font-black" style={{ color: seatColor(chapaevSeatOf(g.seats, r.id)) }}>
            {byId.get(r.id)?.name}
          </span>
          <span className="min-w-0 flex-1 truncate text-cream/75">{rowText(r)}</span>
          {r.points > 0 && <span className="font-display font-black text-sun">+{r.points}</span>}
        </div>
      ))}
      {l.taken.length > 0 && rows.length < 3 && (
        <div className="truncate text-base font-bold text-cream/75">{l.taken.map((t) => `${byId.get(t.id)?.name}: ${CHAPAEV_PICKUPS[t.kind].title.toLowerCase()}`).join(" · ")}</div>
      )}
    </motion.div>
  );
}

const Crown = () => (
  <svg viewBox="0 0 24 20" className="h-5 w-6">
    <path d="M3 17L1.5 4l6 5L12 1l4.5 8 6-5L21 17z" fill="#ffcf3f" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
  </svg>
);

/** «Класика»: військо з усіма шашками, коронами за раунди й тими, хто за нього б'є */
function ArmyRow({ g, seat, byId }: { g: ChapaevPublic; seat: ChapaevSeat; byId: Names }) {
  const color = seatColor(seat);
  const team = chapaevTeam(seat.id);
  const mine = !!g.turn && seat.crew.includes(g.turn);
  const discs = g.discs.filter((d) => d.owner === seat.id);
  const wins = g.wins[seat.id] ?? 0;
  const solo = team ? undefined : byId.get(seat.id);
  return (
    <div className={`sticker-sm relative overflow-hidden bg-night-2 pr-3 pl-5 ${team ? "py-1.5" : "py-2.5"}`} data-testid="army">
      <i className="absolute inset-y-0 left-0 transition-all" style={{ background: color, width: mine ? "100%" : 9, opacity: mine ? 0.24 : 1 }} />
      <div className="relative flex items-center gap-3">
        {solo && <Avatar avatar={solo.avatar} size={46} offline={!solo.connected} />}
        <span className="font-display min-w-0 flex-1 truncate text-2xl leading-tight font-black">{seatName(seat, byId)}</span>
        <span className="flex shrink-0 gap-0.5" title={`Виграно раундів: ${wins}`}>
          {Array.from({ length: g.round!.goal! }, (_, i) => (
            <span key={i} className={i < wins ? "" : "opacity-20 grayscale"}>
              <Crown />
            </span>
          ))}
        </span>
        {solo && <span className="font-display w-16 text-right text-xl font-black tabular-nums">{solo.score}</span>}
      </div>
      <div className="relative mt-1 -ml-1 flex">
        {discs.map((d, i) => {
          // Поки шашки котяться, показуємо стан до удару
          const there = g.phase === "rolling" ? i < seat.discs : d.alive;
          return (
            <span key={d.id} className={there ? "" : "opacity-20 grayscale"}>
              <DiscIcon size={team ? 28 : 32} color={color} kind="plain" />
            </span>
          );
        })}
      </div>
      {team && (
        <div className="relative mt-0.5 grid grid-cols-2 gap-x-3 gap-y-0.5">
          {seat.crew.map((id) => {
            const p = byId.get(id);
            if (!p) return null;
            return (
              <div key={id} className={`flex min-w-0 items-center gap-1.5 rounded-lg px-1 py-0.5 ${g.turn === id ? "bg-cream/20" : ""}`}>
                <Avatar avatar={p.avatar} size={26} offline={!p.connected} />
                <span className="min-w-0 flex-1 truncate text-base leading-tight font-black">{p.name}</span>
                <span className="font-display text-base font-black tabular-nums">{p.score}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SeatRow({ g, seat, p, rows }: { g: ChapaevPublic; seat: ChapaevSeat; p?: PlayerView; rows: number }) {
  if (!p) return null;
  const color = seatColor(seat);
  const roomy = rows <= 4;
  const discs = g.discs.filter((d) => d.owner === seat.id);
  const ready = g.phase === "aim" && g.ready.includes(seat.id);
  const wins = g.wins[seat.id] ?? 0;
  const mine = g.turn === seat.id;
  // Поки шашки котяться, не видаємо, котра впала
  const kept = g.phase === "rolling" ? null : discs;
  return (
    <div className={`sticker-sm relative flex items-center gap-3 overflow-hidden bg-night-2 pr-3 pl-5 ${roomy ? "h-[76px]" : rows > 6 ? "h-[43px]" : "h-[58px]"}`}>
      <i className="absolute inset-y-0 left-0 transition-all" style={{ background: color, width: mine ? "100%" : 9, opacity: mine ? 0.28 : 1 }} />
      <Avatar avatar={p.avatar} size={roomy ? 48 : rows > 6 ? 30 : 36} offline={!p.connected} />
      <div className="relative min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`truncate leading-tight font-black ${roomy ? "text-xl" : "text-lg"}`}>{p.name}</span>
          {wins > 0 && (
            <span className="flex shrink-0 gap-0.5" title={`Виграно раундів: ${wins}`}>
              {Array.from({ length: wins }, (_, i) => (
                <svg key={i} viewBox="0 0 24 20" className="h-4 w-5">
                  <path d="M3 17L1.5 4l6 5L12 1l4.5 8 6-5L21 17z" fill="#ffcf3f" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
                </svg>
              ))}
            </span>
          )}
        </div>
        {!seat.discs ? (
          <div className="text-base leading-tight font-bold text-cream/70">{g.phase === "roundEnd" ? "вибито" : g.mode === "all" ? "стріляє з гармати" : "вболіває"}</div>
        ) : roomy && kept ? (
          <div className="-ml-1 flex">
            {kept.map((d) => (
              <span key={d.id} className={d.alive ? "" : "opacity-20 grayscale"}>
                <DiscIcon size={30} color={color} kind={d.kind} armor={d.armor} bomb={d.bomb} />
              </span>
            ))}
          </div>
        ) : (
          <div className={`flex gap-1 ${roomy ? "h-[30px] items-center" : ""}`}>
            {discs.map((d, i) => (
              <span key={d.id} className="h-3 w-3 rounded-full border-2 border-ink" style={{ background: i < seat.discs ? color : "transparent", opacity: i < seat.discs ? 1 : 0.35 }} />
            ))}
          </div>
        )}
      </div>
      {ready ? (
        <motion.svg initial={{ scale: 0 }} animate={{ scale: 1 }} viewBox="0 0 30 30" className="relative h-8 w-8 shrink-0">
          <circle cx="15" cy="15" r="13" fill="var(--color-mint)" stroke="var(--color-ink)" strokeWidth="2.5" />
          <path d="M8.5 15.5l4.5 4.5 8.5-9.5" fill="none" stroke="#120a1f" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </motion.svg>
      ) : (
        <span className="font-display relative text-xl font-black tabular-nums">{p.score}</span>
      )}
    </div>
  );
}

// ---------- Картки на дошці ----------

function ArenaCard({ g }: { g: ChapaevPublic }) {
  const a = getChapaevArena(g.round!.arena);
  return (
    <motion.div {...phaseIn} className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="sticker w-[40cqw] bg-sun px-[1.6cqw] py-[1.8cqw] text-center text-[#1d120a]" data-testid="arena-card">
        <div className="font-display text-[4.2cqw] leading-tight font-black text-balance">{a.title}</div>
        <div className="mt-1 text-[2.6cqw] leading-snug font-bold text-balance">{a.text}</div>
      </div>
    </motion.div>
  );
}

/** «Класика»: хто наступає і хто починає */
function FrontCard({ g, byId }: { g: ChapaevPublic; byId: Names }) {
  const last = g.seats.filter((s) => s.rank > 0);
  const first = byId.get(g.turn ?? "")?.name;
  return (
    <motion.div {...phaseIn} className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="sticker w-[46cqw] bg-sun px-[1.6cqw] py-[1.8cqw] text-center text-[#1d120a]" data-testid="arena-card">
        <div className="font-display text-[4.6cqw] leading-tight font-black">Раунд {g.round!.number}</div>
        <div className="mt-1 text-[2.7cqw] leading-snug font-bold text-balance">
          {last.length ? "Хто виграє раунд, той стає на ряд ближче до ворога" : "Вибийте всі чужі шашки, а свої вбережіть"}
        </div>
        <div className="mt-1 text-[2.7cqw] leading-snug font-black">Перший удар: {first}</div>
      </div>
    </motion.div>
  );
}

function RoundEnd({ g, byId }: { g: ChapaevPublic; byId: Names }) {
  const w = g.roundWinner;
  const seats = [...g.seats].sort((a, b) => (a.place ?? 9) - (b.place ?? 9));
  return (
    <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-8">
      <div className="card flex max-h-full w-full max-w-[520px] flex-col gap-3 p-6 text-center" data-testid="round-end">
        {w ? (
          <>
            <div className="text-xl font-bold text-cream/75">{g.champion ? "Війну виграно!" : g.round!.goal ? "Раунд виграно, ряд наступає" : "Дошка лишається за гравцем"}</div>
            <div className="flex items-center justify-center gap-4">
              <DiscIcon size={84} color={seatColor(g.seats.find((s) => s.id === w))} kind="captain" />
              <span className="font-display truncate text-5xl leading-tight font-black text-sun">{seatName(g.seats.find((s) => s.id === w), byId)}</span>
            </div>
            {g.champion && (
              <div className="text-xl leading-tight font-black" data-testid="war-bonus">
                {g.seats.some((s) => s.crew.length > 1) ? "Кожному в команді" : "За перемогу"} +{g.champion.bonus}
              </div>
            )}
          </>
        ) : (
          <div className="font-display text-5xl font-black text-sun">Нічия</div>
        )}
        <div className="flex flex-col gap-1.5 border-t-2 border-dashed border-cream/25 pt-3">
          {seats.map((s) => (
            <div key={s.id} className="flex items-center gap-3 text-left text-xl leading-tight font-bold">
              <span className="font-display w-7 text-right font-black text-cream/60">{s.place}</span>
              <span className="h-5 w-5 shrink-0 rounded-full border-2 border-ink" style={{ background: seatColor(s) }} />
              <span className="min-w-0 flex-1 truncate">{seatName(s, byId)}</span>
              <span className="text-lg text-cream/70">{s.discs ? `вціліло: ${s.discs}` : s.id === w ? "влучань більше" : "вибито"}</span>
              <span className="font-display w-16 text-right font-black text-sun">{s.id === w ? `+${CHAPAEV_POINTS.roundWin}` : s.place === 2 && !g.round!.duo ? `+${CHAPAEV_POINTS.second}` : ""}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

// ---------- Пояснення ----------

const [RED, BLUE, SUN, GREEN] = CHAPAEV_COLORS;

/** Шматок дошки під сценкою */
function ground(g: G, cols: number, rows: number) {
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      g.fillStyle = (r + c) % 2 ? "#9c5d35" : "#efd3a0";
      g.fillRect(c * 90, r * 90, 90, 90);
    }
  g.strokeStyle = "#120a1f";
  g.lineWidth = 6;
  g.strokeRect(0, 0, cols * 90, rows * 90);
}

function sceneAim(g: G, now: number, target: "captain" | "plain" = "captain") {
  g.save();
  g.scale(0.62, 0.62);
  g.translate(8, 8);
  ground(g, 5, 4);
  const pull = 0.5 - 0.5 * Math.cos(now / 700);
  paintDisc(g, 370, 70, { color: BLUE, kind: target, label: "3" });
  paintAim(g, 235, 180, 40, 0.775, -0.632, 20 + pull * 90, RED, false, now);
  paintDisc(g, 235, 180, { color: RED, kind: "plain", label: "1" });
  // Телефон із рогаткою
  g.translate(82, 230);
  g.rotate(-0.12);
  g.fillStyle = "#f4efe4";
  g.strokeStyle = "#120a1f";
  g.lineWidth = 7;
  g.beginPath();
  g.roundRect(-66, -100, 132, 215, 20);
  g.fill();
  g.stroke();
  g.fillStyle = "#1f1636";
  g.beginPath();
  g.arc(0, 0, 50, 0, 7);
  g.fill();
  g.strokeStyle = SUN;
  g.lineWidth = 9;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(-30 * pull - 6, 26 * pull + 5);
  g.stroke();
  g.fillStyle = RED;
  g.beginPath();
  g.arc(0, 0, 13, 0, 7);
  g.fill();
  g.fillStyle = "#ff4d4f";
  g.beginPath();
  g.roundRect(-46, 66, 92, 30, 9);
  g.fill();
  g.restore();
}

function sceneVolley(g: G, now: number) {
  g.save();
  g.scale(0.62, 0.62);
  g.translate(8, 8);
  ground(g, 5, 4);
  const t = (now % 2600) / 2600;
  const go = t < 0.5 ? 0 : Math.min(1, (t - 0.5) / 0.16);
  const men: [number, number, string][] = [
    [70, 70, RED],
    [380, 75, BLUE],
    [75, 290, SUN],
    [385, 285, GREEN],
  ];
  for (const [x, y, color] of men) {
    const dx = 228 - x;
    const dy = 180 - y;
    const len = Math.hypot(dx, dy);
    const px = x + dx * go * 0.62;
    const py = y + dy * go * 0.62;
    if (!go) paintAim(g, x, y, 40, dx / len, dy / len, 40, color, t > 0.3, now);
    paintDisc(g, px, py, { color, kind: "plain", label: "2" });
  }
  if (go === 1 && t < 0.9) star(g, 228, 180, 62 * (1 - (t - 0.66) / 0.24), "#fff3c0", 9);
  g.restore();
}

function sceneCrumble(g: G, now: number) {
  g.save();
  g.scale(0.62, 0.62);
  g.translate(8, 8);
  g.fillStyle = "#170c2b";
  g.fillRect(0, 0, 450, 360);
  const t = (now % 3000) / 3000;
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 5; c++) {
      const edge = c === 0 || r === 3;
      const u = edge ? Math.max(0, Math.min(1, (t - 0.25 - ((r * 3 + c) % 5) * 0.04) / 0.3)) : 0;
      if (u >= 1) continue;
      g.save();
      g.globalAlpha = 1 - u;
      g.translate(c * 90 + 45, r * 90 + 45 + u * 30);
      g.rotate(u * 0.5);
      g.scale(1 - u * 0.6, 1 - u * 0.6);
      g.fillStyle = (r + c) % 2 ? "#9c5d35" : "#efd3a0";
      g.fillRect(-45, -45, 90, 90);
      g.strokeStyle = "#120a1f";
      g.lineWidth = 4;
      g.strokeRect(-45, -45, 90, 90);
      g.restore();
    }
  const fall = Math.max(0, Math.min(1, (t - 0.3) / 0.25));
  if (fall < 1) paintDisc(g, 48, 130 + fall * 26, { color: BLUE, kind: "plain", label: "4", scale: 1 - fall * 0.7, alpha: 1 - fall });
  paintDisc(g, 340, 90, { color: GREEN, kind: "rider", label: "1" });
  const shot = Math.max(0, Math.min(1, (t - 0.68) / 0.2));
  if (shot && shot < 1) paintBall(g, 90 + shot * 220, 300 - shot * 185, CHAPAEV_FX.wall * 2, BLUE);
  paintCannon(g, 70, 312, -0.7, BLUE, 1.25);
  g.restore();
}

function Intro({ turns }: { turns: boolean }) {
  const steps = [
    { title: "Цілься", text: "Обери шашку за номером, відтягни на телефоні, як рогатку, і тисни «Удар!»", scene: sceneAim },
    turns
      ? { title: "По черзі", text: "Один удар — і хід далі. Хто сильно відстає, б'є двічі поспіль", scene: sceneVolley }
      : { title: "Усі разом!", text: "Усі б'ють водночас. Стрілки видно на екрані: встигни передумати", scene: sceneVolley },
    turns
      ? { title: "Не лови ґав", text: "Дошка обсипається з країв. Лишатись на крайньому ряду — кепська думка", scene: sceneCrumble }
      : { title: "Стережись!", text: "Дошка обсипається з країв, а вибулі стріляють по решті з гармати", scene: sceneCrumble },
  ];
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col justify-center gap-4">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-3 gap-5">
        {steps.map((s, i) => (
          <div key={s.title} className="card flex flex-col items-center p-5 text-center">
            <Sketch w={290} h={234} paint={s.scene} animated />
            <h3 className="font-display mt-2 text-3xl font-black text-sun">
              {i + 1}. {s.title}
            </h3>
            <p className="mt-1 text-xl leading-snug font-bold text-balance">{s.text}</p>
          </div>
        ))}
      </div>
      <div className="card mx-auto grid w-full max-w-6xl grid-cols-5 items-center gap-3 px-4 py-3">
        {(["captain", "rider"] as const).map((k) => (
          <Legend key={k} icon={<DiscIcon size={50} color={RED} kind={k} />} title={CHAPAEV_KINDS[k].title} text={CHAPAEV_KINDS[k].text} />
        ))}
        {(["medkit", "bomb", "armor"] as ChapaevPickupKind[]).map((k) => (
          <Legend key={k} icon={<PickupIcon kind={k} size={46} />} title={CHAPAEV_PICKUPS[k].title} text={CHAPAEV_PICKUPS[k].text} />
        ))}
      </div>
      <p className="text-center text-lg font-bold text-cream/70">Дошок у запасі {CHAPAEV_ARENAS.length}, і щораунду інша</p>
    </motion.div>
  );
}

/** Влучив — б'єш ще: одна шашка по черзі збиває дві */
function sceneSeries(g: G, now: number) {
  g.save();
  g.scale(0.62, 0.62);
  g.translate(8, 8);
  g.fillStyle = "#170c2b";
  g.fillRect(0, 0, 450, 360);
  ground(g, 4, 4);
  const t = (now % 3400) / 3400;
  const move = (from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)));
  const a = move(0.12, 0.24);
  const b = move(0.5, 0.62);
  const flyA = move(0.24, 0.42);
  const flyB = move(0.62, 0.8);
  // Спершу верхня, потім нижня
  const x = 60 + a * 190;
  const y = 90 + b * 170;
  if (t < 0.12) paintAim(g, 60, 90, 40, 1, 0, 60, RED, false, now);
  if (t > 0.42 && t < 0.5) paintAim(g, x, y, 40, 0, 1, 60, RED, false, now);
  if (flyA < 1) paintDisc(g, 325 + flyA * 95, 90, { color: BLUE, kind: "plain", label: "1", scale: 1 - Math.max(0, flyA - 0.5) * 1.4, alpha: 1 - Math.max(0, flyA - 0.5) * 2 });
  if (flyB < 1) paintDisc(g, 250, 325 + flyB * 30, { color: BLUE, kind: "plain", label: "2", scale: 1 - flyB * 0.7, alpha: 1 - flyB });
  paintDisc(g, x, y, { color: RED, kind: "plain", label: "4" });
  if (t > 0.24 && t < 0.32) star(g, 290, 90, 46, "#fff3c0", 8);
  if (t > 0.62 && t < 0.7) star(g, 250, 292, 46, "#fff3c0", 8);
  g.restore();
}

/** Виграв раунд — ряд стає ближче */
function sceneMarch(g: G, now: number) {
  g.save();
  g.scale(0.62, 0.62);
  g.translate(8, 8);
  ground(g, 5, 4);
  const t = (now % 3000) / 3000;
  const go = Math.max(0, Math.min(1, (t - 0.3) / 0.2));
  const ease = go * go * (3 - 2 * go);
  for (let i = 0; i < 5; i++) {
    paintDisc(g, 45 + i * 90, 45, { color: BLUE, kind: "plain", label: String(i + 1) });
    const hop = Math.sin(Math.max(0, Math.min(1, go * 1.6 - i * 0.12)) * Math.PI) * 14;
    paintDisc(g, 45 + i * 90, 315 - ease * 90 - hop, { color: RED, kind: "plain", label: String(i + 1) });
  }
  g.restore();
}

function ClassicIntro({ g, byId }: { g: ChapaevPublic; byId: Names }) {
  const teams = g.seats.some((s) => s.crew.length > 1);
  const { goal, series } = chapaevClassicRules(g.seats.flatMap((s) => s.crew).length);
  const steps = [
    { title: "Цілься", text: "Обери шашку за номером, відтягни на телефоні, як рогатку, і тисни «Удар!»", scene: (q: G, now: number) => sceneAim(q, now, "plain") },
    { title: "Влучай", text: `Збив чужу, а своїх не втратив — бий ще. Найбільше ${series === 2 ? "два удари" : "три удари"} поспіль`, scene: sceneSeries },
    { title: "Наступай", text: `Хто виграв раунд, стає на ряд ближче. Воюємо до ${goal === 2 ? "двох" : "трьох"} перемог`, scene: sceneMarch },
  ];
  return (
    <motion.div {...phaseIn} className="flex min-h-0 flex-1 flex-col justify-center gap-4" data-testid="classic-intro">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-3 gap-5">
        {steps.map((s, i) => (
          <div key={s.title} className="card flex flex-col items-center p-5 text-center">
            <Sketch w={290} h={234} paint={s.scene} animated />
            <h3 className="font-display mt-2 text-3xl font-black text-sun">
              {i + 1}. {s.title}
            </h3>
            <p className="mt-1 text-xl leading-snug font-bold text-balance">{s.text}</p>
          </div>
        ))}
      </div>
      {teams ? (
        <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-5">
          {g.seats.map((s) => (
            <div key={s.id} className="card flex items-center gap-4 px-4 py-3">
              <DiscIcon size={58} color={seatColor(s)} kind="plain" />
              <div className="min-w-0 flex-1">
                <div className="font-display text-2xl leading-tight font-black">{seatName(s, byId)}</div>
                <div className="line-clamp-2 text-lg leading-tight font-bold text-cream/80">{s.crew.map((id) => byId.get(id)?.name).join(", ")}</div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-center text-xl font-bold text-cream/75">Жодних бомб, командирів і хитрих дощок: лише шашки, рука й око</p>
      )}
    </motion.div>
  );
}

function Legend({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="flex items-center gap-2 text-left">
      {icon}
      <div className="min-w-0 leading-tight">
        <div className="text-lg leading-tight font-black">{title}</div>
        <div className="text-sm leading-tight font-bold text-cream/70">{text}</div>
      </div>
    </div>
  );
}

export function PickupIcon({ kind, size }: { kind: ChapaevPickupKind; size: number }) {
  return (
    <Sketch
      w={size}
      h={size}
      paint={(g) => {
        g.scale(size / 92, size / 92);
        paintPickup(g, kind, 46, 47);
      }}
    />
  );
}
