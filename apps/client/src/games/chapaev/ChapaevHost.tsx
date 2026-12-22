import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { CHAPAEV_ARENAS, CHAPAEV_COLORS, CHAPAEV_FX, CHAPAEV_KINDS, CHAPAEV_PICKUPS, CHAPAEV_POINTS, getChapaevArena, type ChapaevPickupKind, type ChapaevPublic, type ChapaevSeat, type ChapaevShotRow } from "@vechirka/shared";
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
import { BoardCanvas, DiscIcon, Sketch, seatColor } from "./Board";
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
  if (g.phase === "intro") return <Intro turns={g.mode === "turns"} />;

  const names = Object.fromEntries(players.map((p) => [p.id, p.name]));
  return (
    <div className="flex min-h-0 flex-1 gap-5">
      <FitSquare>
        <BoardCanvas room={room} g={g} names={names} dim={g.phase === "roundEnd"} />
        {g.phase === "roundIntro" && <ArenaCard g={g} />}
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
    const seat = g.seats.find((s) => s.id === g.turn);
    return (
      <div className={box}>
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <div className="font-display truncate text-3xl leading-tight font-black" style={turn ? { color: seatColor(seat) } : undefined}>
              {turn ? turn.name : "Усі цілять!"}
            </div>
            <div className="text-lg leading-tight font-bold text-cream/75">
              {turn ? (g.bonus ? "Друге дихання: ще один удар" : "б'є просто зараз") : "Стрілки видно всім. Хтось уже цілить у тебе"}
            </div>
          </div>
          <Timer timer={g.timer} serverNow={g.serverNow} size={76} sound />
        </div>
        {g.cracked && <div className="mt-1 rounded-lg bg-buoy px-3 py-1 text-lg font-black text-white">Край тріснув — упаде після цього удару!</div>}
        {g.wind && !g.cracked && <Wind g={g} />}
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
        {l.eliminated.length ? `Вибуває: ${l.eliminated.map((id) => byId.get(id)?.name).join(", ")}` : l.knocked ? `Збито: ${l.knocked}` : rows.length ? "Лише власні втрати" : "Усі повз. Оце стрільці!"}
      </div>
      {rows.map((r) => (
        <div key={r.id} className="flex items-baseline gap-2 text-lg leading-tight font-bold">
          <span className="truncate font-black" style={{ color: seatColor(g.seats.find((s) => s.id === r.id)) }}>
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

function RoundEnd({ g, byId }: { g: ChapaevPublic; byId: Names }) {
  const w = g.roundWinner;
  const seats = [...g.seats].sort((a, b) => (a.place ?? 9) - (b.place ?? 9));
  return (
    <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center p-8">
      <div className="card flex max-h-full w-full max-w-[520px] flex-col gap-3 p-6 text-center" data-testid="round-end">
        {w ? (
          <>
            <div className="text-xl font-bold text-cream/75">Дошка лишається за гравцем</div>
            <div className="flex items-center justify-center gap-4">
              <DiscIcon size={84} color={seatColor(g.seats.find((s) => s.id === w))} kind="captain" />
              <span className="font-display truncate text-5xl leading-tight font-black text-sun">{byId.get(w)?.name}</span>
            </div>
          </>
        ) : (
          <div className="font-display text-5xl font-black text-sun">Нічия</div>
        )}
        <div className="flex flex-col gap-1.5 border-t-2 border-dashed border-cream/25 pt-3">
          {seats.map((s) => (
            <div key={s.id} className="flex items-center gap-3 text-left text-xl leading-tight font-bold">
              <span className="font-display w-7 text-right font-black text-cream/60">{s.place}</span>
              <span className="h-5 w-5 shrink-0 rounded-full border-2 border-ink" style={{ background: seatColor(s) }} />
              <span className="min-w-0 flex-1 truncate">{byId.get(s.id)?.name}</span>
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

function sceneAim(g: G, now: number) {
  g.save();
  g.scale(0.62, 0.62);
  g.translate(8, 8);
  ground(g, 5, 4);
  const pull = 0.5 - 0.5 * Math.cos(now / 700);
  paintDisc(g, 370, 70, { color: BLUE, kind: "captain", label: "3" });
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
