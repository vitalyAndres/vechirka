import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { GOLF, GOLF_TRICKS, GOLF_TWISTS, GameMsg, golfCourse, spinnerAngles, type GolfBall, type GolfCourse, type GolfPublic, type GolfTrack, type GolfTwist } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { golfLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { burst, celebrate } from "../../lib/confetti";
import { FinalHost } from "../Final";
import { Chip } from "../common";
import type { HostGameProps } from "../types";
import { BallArt, CourseArt, SpinnerArt, WindArt, ballColor, courseBox } from "./Course";


export function GolfHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<GolfPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? golfLine(g, byId) : null);
  useHostSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const course = golfCourse(g.hole?.course);
  const overlayKey = g.phase === "result" ? `result-${g.shotNo}-${g.stroke}` : `${g.phase}-${g.hole?.number}-${g.stroke}`;
  const dim = g.phase === "intro" || g.phase === "holeIntro" || g.phase === "twist" || g.phase === "holeEnd";

  return (
    <div className="flex min-h-0 flex-1 gap-6">
      <FitField aspect={courseBox(course).w / courseBox(course).h}>
        <Field room={room} g={g} players={players} course={course} dim={dim} />
        <AnimatePresence mode="wait">
          <motion.div
            key={overlayKey}
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-8"
          >
            {g.phase === "intro" && <Intro />}
            {g.phase === "holeIntro" && <HoleIntro g={g} />}
            {g.phase === "twist" && g.twist && <TwistCard twist={g.twist} byId={byId} />}
            {g.phase === "result" && <ResultToast g={g} byId={byId} />}
            {g.phase === "holeEnd" && <HoleEnd g={g} byId={byId} />}
          </motion.div>
        </AnimatePresence>
      </FitField>
      <SidePanel g={g} byId={byId} />
    </div>
  );
}

/** Поле максимального розміру з пропорціями 1600×1000 */
function FitField({ children, aspect }: { children: ReactNode; aspect: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = outer.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const maxH = window.innerHeight - r.top - 28;
      const w = Math.max(300, Math.min(r.width, maxH * aspect));
      setSize({ w, h: w / aspect });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [aspect]);
  return (
    <div ref={outer} className="flex min-w-0 flex-[3.2] items-start justify-center">
      <div className="relative" style={{ width: size.w, height: size.h }}>
        {children}
      </div>
    </div>
  );
}

interface Playing {
  track: GolfTrack;
  startedAt: number;
  hitIdx: number;
  holed: Set<number>;
  water: Set<number>;
}

/** Поле на ТВ: статичне — зі стану; під час удару м'ячі їдуть за траєкторією від сервера */
function Field({ room, g, players, course, dim }: { room: Room; g: GolfPublic; players: PlayerView[]; course: GolfCourse; dim: boolean }) {
  const ballRefs = useRef<(SVGGElement | null)[]>([]);
  const spinRefs = useRef<(SVGGElement | null)[]>([]);
  const courseRef = useRef(course);
  courseRef.current = course;
  const splashRefs = useRef<(SVGCircleElement | null)[]>([]);
  const playing = useRef<Playing | null>(null);
  const current = useRef(g);
  current.current = g;
  const avatars = new Map(players.map((p) => [p.id, p.avatar]));
  const names = new Map(players.map((p) => [p.id, p.name]));

  useEffect(() => {
    const off = room.onMessage(GameMsg.Frame, (track: GolfTrack) => {
      if (!track || !Array.isArray(track.frames)) return;
      playing.current = { track, startedAt: performance.now(), hitIdx: 0, holed: new Set(), water: new Set() };
      sfx.puck(0.8);
      (window as unknown as { __golf?: number }).__golf = track.shot;
    });
    return () => off();
  }, [room]);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const st = current.current;
      const p = playing.current;
      const now = performance.now();
      let fi = 0;
      if (p) {
        fi = (now - p.startedAt) / p.track.step;
        if (fi > p.track.frames.length - 1 + 700 / p.track.step) playing.current = null;
        else
          while (p.hitIdx < p.track.hits.length && p.track.hits[p.hitIdx][0] <= fi) {
            const [, power, kind] = p.track.hits[p.hitIdx++];
            if (kind === 1) sfx.puck(0.3 + power);
            else sfx.wall();
          }
      }
      const live = playing.current;
      // Млини: під час польоту — за годинником траєкторії, інакше — стоять на годиннику лунки
      const spinners = courseRef.current.spinners ?? [];
      if (spinners.length) {
        const clock = live ? live.track.clock + Math.min(fi, live.track.frames.length - 1) * live.track.frameT : st.clock;
        spinners.forEach((s, i) => {
          const el = spinRefs.current[i];
          if (el) el.setAttribute("transform", `rotate(${(spinnerAngles(s, clock)[0] * 180) / Math.PI} ${s.x} ${s.y})`);
        });
      }
      st.balls.forEach((b, i) => {
        const el = ballRefs.current[i];
        const splash = splashRefs.current[i];
        if (!el) return;
        let x = b.x;
        let y = b.y;
        let scale = 1;
        let visible = !b.holed;
        let splashT = -1;
        if (live) {
          const t = live.track;
          const total = t.frames.length - 1;
          const a = Math.min(total, Math.floor(fi));
          const c = Math.min(total, a + 1);
          const k = Math.min(1, fi - a);
          const fa = t.frames[a];
          const fb = t.frames[c];
          if (fa && fa.length > i * 2 + 1) {
            const jump = Math.hypot(fb[i * 2] - fa[i * 2], fb[i * 2 + 1] - fa[i * 2 + 1]) > 120;
            x = jump ? fa[i * 2] : fa[i * 2] + (fb[i * 2] - fa[i * 2]) * k;
            y = jump ? fa[i * 2 + 1] : fa[i * 2 + 1] + (fb[i * 2 + 1] - fa[i * 2 + 1]) * k;
          }
          const holedAt = t.holed[i] ?? -1;
          const waterAt = t.water[i] ?? -1;
          visible = holedAt >= 0 || !b.holed;
          if (holedAt >= 0 && fi >= holedAt) {
            if (!live.holed.has(i)) {
              live.holed.add(i);
              sfx.ding();
            }
            scale = Math.max(0, 1 - ((fi - holedAt) * t.step) / 300);
          }
          if (waterAt >= 0 && fi >= waterAt) {
            if (!live.water.has(i)) {
              live.water.add(i);
              sfx.whoosh();
            }
            splashT = ((fi - waterAt) * t.step) / 600;
            scale = Math.max(0, 1 - splashT * 2);
            if (splashT >= 1) splashT = -1;
          }
        }
        el.setAttribute("transform", `translate(${x} ${y}) scale(${scale})`);
        el.style.display = visible && scale > 0.02 ? "" : "none";
        if (splash) {
          splash.style.display = splashT >= 0 ? "" : "none";
          if (splashT >= 0) {
            splash.setAttribute("cx", String(x));
            splash.setAttribute("cy", String(y));
            splash.setAttribute("r", String(GOLF.ballR + splashT * 60));
            splash.setAttribute("opacity", String(1 - splashT));
          }
        }
      });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const showAims = g.phase === "aim" && !playing.current;
  const box = courseBox(course);
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="block h-full w-full" data-testid="golf-field">
      <CourseArt course={course} twist={g.phase === "intro" || g.phase === "holeIntro" ? null : g.twist} idPrefix="tv" />
      {(course.spinners ?? []).map((s, i) => (
        <SpinnerArt key={`${course.id}-${i}`} s={s} clock={g.clock ?? 0} gRef={(el) => void (spinRefs.current[i] = el)} />
      ))}
      {showAims &&
        g.balls.map((b) => {
          const a = g.aims[b.id];
          if (!a || b.done) return null;
          const len = 70 + a.power * 420;
          return (
            <line
              key={`aim-${b.id}`}
              x1={b.x + a.dx * (GOLF.ballR + 6)}
              y1={b.y + a.dy * (GOLF.ballR + 6)}
              x2={b.x + a.dx * len}
              y2={b.y + a.dy * len}
              stroke={ballColor(b.color)}
              strokeWidth={b.shot ? 10 : 7}
              strokeDasharray={b.shot ? undefined : "18 12"}
              strokeLinecap="round"
              opacity={0.9}
            />
          );
        })}
      {g.balls.map((b, i) => (
        <circle key={`sp-${b.id}`} ref={(el) => void (splashRefs.current[i] = el)} fill="none" stroke="#bfe6ff" strokeWidth={6} style={{ display: "none" }} />
      ))}
      {g.balls.map((b, i) => (
        <g key={b.id} ref={(el) => void (ballRefs.current[i] = el)} transform={`translate(${b.x} ${b.y})`} data-ball={b.id} data-alb={`golf-ball-${b.id}`}>
          <BallArt color={b.color} avatar={avatars.get(b.id) ?? -1} halo />
          {g.tricks[b.id] && (
            <g transform={`translate(0 ${-GOLF.ballR - 22})`} data-testid="golf-trick">
              <circle r={19} fill="#ffc53d" stroke="#0d0720" strokeWidth={4} />
              <text y={2} fontSize={22} textAnchor="middle" dominantBaseline="middle">
                {GOLF_TRICKS[g.tricks[b.id]].emoji}
              </text>
            </g>
          )}
          {showAims && b.shot && !b.done && (
            <g transform="translate(20 -26)">
              <circle r={14} fill="#73d13d" stroke="#0d0720" strokeWidth={3} />
              <text y={1} fontSize={16} textAnchor="middle" dominantBaseline="middle" fontWeight={900} fill="#0d0720">
                ✓
              </text>
            </g>
          )}
        </g>
      ))}
      {showAims &&
        g.balls.map((b) => {
          if (b.done) return null;
          const near = (fx: (o: (typeof g.balls)[number]) => boolean) => g.balls.some((o) => o !== b && !o.done && fx(o));
          const R = GOLF.ballR;
          let pos = { x: b.x + R + 10, y: b.y + 2, anchor: "start" as "start" | "middle" | "end" };
          if (near((o) => o.x - b.x > 0 && o.x - b.x < 170 && Math.abs(o.y - b.y) < 34)) {
            pos = near((o) => Math.abs(o.x - b.x) < 90 && b.y - o.y > 0 && b.y - o.y < 60)
              ? { x: b.x, y: b.y + R + 22, anchor: "middle" }
              : { x: b.x, y: b.y - R - 18, anchor: "middle" };
          }
          return (
            <text key={`tag-${b.id}`} x={pos.x} y={pos.y} textAnchor={pos.anchor} dominantBaseline="middle" fontSize={26} fontWeight={900} fill={ballColor(b.color)} stroke="#0d0720" strokeWidth={8} paintOrder="stroke">
              {names.get(b.id)}
            </text>
          );
        })}
      {g.twist?.kind === "wind" && g.twist.wind && (g.phase === "aim" || g.phase === "rolling") && <WindArt wind={g.twist.wind} />}
      {dim && <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={30} fill="#0d0720" opacity={0.55} />}
    </svg>
  );
}

function useHostSounds(g: GolfPublic | null) {
  const prev = useRef("");
  useEffect(() => {
    if (!g) return;
    const key = `${g.phase}-${g.hole?.number}-${g.stroke}-${g.shotNo}`;
    if (key === prev.current) return;
    prev.current = key;
    if (g.phase === "holeIntro") sfx.gong();
    if (g.phase === "twist" && g.twist) {
      if (GOLF_TWISTS[g.twist.kind].sneaky) sfx.boing();
      else sfx.drumroll();
    }
    if (g.phase === "result" && g.last?.aces.length) {
      sfx.fanfare();
      setTimeout(() => celebrate(1500), 200);
    } else if (g.phase === "result" && g.last?.holed.length) burst({ x: 0.35, y: 0.45, power: 1 });
    if (g.phase === "holeEnd") sfx.fanfare();
  }, [g]);
}

function SidePanel({ g, byId }: { g: GolfPublic; byId: Map<string, PlayerView> }) {
  const course = golfCourse(g.hole?.course);
  // Удари за гру: зіграні лунки + поточна (поки її не записано в картку)
  const total = (b: GolfBall) => (g.card[b.id] ?? []).reduce((s, n) => s + n, 0) + ((g.card[b.id]?.length ?? 0) > (g.hole?.index ?? 0) ? 0 : b.strokes);
  const rows = [...g.balls].sort((a, b) => total(a) - total(b));
  return (
    <div className="flex max-w-[380px] min-w-[270px] flex-1 flex-col gap-3">
      {g.hole && (
        <div className="flex flex-wrap gap-2">
          <Chip>
            Лунка {g.hole.number}/{g.hole.total}
          </Chip>
          <Chip className="bg-cream text-ink">«{course.name}» · пар {course.par}</Chip>
          {g.hole.final && <Chip className="bg-buoy text-white">Фінал ×2</Chip>}
        </div>
      )}
      {g.phase === "aim" && (
        <div className="card flex items-center gap-4 p-4">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-cream/60">Удар {g.stroke} з {GOLF.maxStrokes}</div>
            <div className="font-display text-2xl font-black">Цільтеся на телефонах!</div>
          </div>
          <Timer timer={g.timer} serverNow={g.serverNow} size={72} />
        </div>
      )}
      {g.phase === "rolling" && <div className="card p-4 text-center font-display text-2xl font-black">⛳ Полетіли!</div>}
      <AnimatePresence>
        {g.twist && (g.phase === "aim" || g.phase === "rolling") && (
          <motion.div
            key={`tw-${g.stroke}-${g.twist.kind}`}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`sticker-sm flex items-center gap-3 px-4 py-2 ${GOLF_TWISTS[g.twist.kind].sneaky ? "bg-buoy text-white" : "bg-grape text-cream"}`}
          >
            <span className="text-3xl">{GOLF_TWISTS[g.twist.kind].emoji}</span>
            <span className="font-display text-xl font-black">{GOLF_TWISTS[g.twist.kind].title}</span>
            {g.twist.player && <span className="truncate text-sm font-bold opacity-80">· {byId.get(g.twist.player)?.name}</span>}
          </motion.div>
        )}
      </AnimatePresence>
      <div className={rows.length > 4 ? "grid grid-cols-2 gap-1.5" : "flex flex-col gap-1.5"}>
        {rows.map((b) => (
          <BallRow key={b.id} b={b} p={byId.get(b.id)} total={total(b)} aiming={g.phase === "aim"} />
        ))}
      </div>
    </div>
  );
}

function BallRow({ b, p, total, aiming }: { b: GolfBall; p?: PlayerView; total: number; aiming: boolean }) {
  if (!p) return null;
  const status = b.holed ? "⛳" : b.done ? "✖" : aiming ? (b.shot ? "✅" : p.connected ? "⏳" : "📵") : "";
  return (
    <motion.div layout className={`sticker-sm flex items-center gap-2 bg-night-2 py-1 pr-2 pl-1.5 ${b.done ? "opacity-60" : ""}`} style={{ borderColor: ballColor(b.color) }}>
      <Avatar avatar={p.avatar} size={34} offline={!p.connected} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate font-black" style={{ color: ballColor(b.color) }}>
          {p.name}
        </div>
        <div className="truncate text-xs font-bold text-cream/60">
          лунка: {b.strokes} · гра: {total}
        </div>
      </div>
      <span className="text-2xl">{status}</span>
    </motion.div>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card max-w-3xl p-8 text-center ${className}`}>{children}</div>;
}

function Intro() {
  return (
    <Card>
      <div className="mb-2 text-7xl">⛳</div>
      <h1 className="font-display text-outline mb-5 text-5xl font-black text-sun">Міні-гольф</h1>
      <ul className="flex flex-col gap-3 text-left text-xl font-bold">
        <li>📱 Телефон — це пульт: тягни від центру назад, як рогатку, і тисни «Удар!». Вгору на телефоні — вгору на екрані. Цілимося всі одночасно.</li>
        <li>💥 Коли всі вдарили — м'ячі летять разом і штовхають один одного.</li>
        <li>🏖️ Пісок гальмує, вода — штрафний удар, портали переносять, пагорби зносять.</li>
        <li>🏆 Менше ударів — більше балів. Не більше {GOLF.maxStrokes} ударів на лунку, фінальна лунка — ×2.</li>
        <li>
          🎒 У кожного по одному прийому на гру:{" "}
          {Object.values(GOLF_TRICKS)
            .map((t) => `${t.emoji} ${t.title.toLowerCase()}`)
            .join(", ")}
          . Обирай на телефоні перед ударом.
        </li>
        <li>😈 Іноді — лід, вітер, магніт і підлянки для лідера.</li>
      </ul>
    </Card>
  );
}

function HoleIntro({ g }: { g: GolfPublic }) {
  const c = golfCourse(g.hole!.course);
  return (
    <div className="flex flex-col items-center gap-3">
      <motion.div initial={{ scale: 3 }} animate={{ scale: 1 }} className="font-display text-outline text-8xl font-black text-sun">
        Лунка {g.hole!.number}
      </motion.div>
      <div className="font-display text-outline text-5xl font-black">«{c.name}»</div>
      <Chip className="bg-cream text-ink">
        пар {c.par}
        {g.hole!.final ? " · фінал, бали ×2" : ""}
      </Chip>
      {c.hint && <div className="sticker-sm max-w-xl bg-grape px-5 py-2 text-center text-2xl font-black text-cream">{c.hint}</div>}
    </div>
  );
}

function TwistCard({ twist, byId }: { twist: GolfTwist; byId: Map<string, PlayerView> }) {
  const t = GOLF_TWISTS[twist.kind];
  const p = byId.get(twist.player ?? "");
  const other = byId.get(twist.other ?? "");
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
      {p && (
        <div className="mt-1 flex items-center gap-3">
          <Avatar avatar={p.avatar} size={56} bob />
          <span className="font-display text-2xl font-black">
            Лідер — {p.name}
            {other ? ` ⇄ ${other.name}` : ""}
          </span>
        </div>
      )}
    </Card>
  );
}

function ResultToast({ g, byId }: { g: GolfPublic; byId: Map<string, PlayerView> }) {
  const l = g.last;
  if (!l) return null;
  const names = (ids: string[]) => ids.map((id) => byId.get(id)?.name).filter(Boolean).join(", ");
  const lines: [string, string][] = [];
  if (l.aces.length) lines.push([`🏌️ З першого удару! ${names(l.aces)}`, "bg-sun text-ink"]);
  const holed = l.holed.filter((id) => !l.aces.includes(id));
  if (holed.length) lines.push([`⛳ У лунці: ${names(holed)}`, "bg-mint text-ink"]);
  if (l.water.length) lines.push([`💦 У воді (+1 удар): ${names(l.water)}`, "bg-sky text-ink"]);
  if (l.skipped.length) lines.push([`😴 Не встигли: ${names(l.skipped)}`, "bg-night-3 text-cream"]);
  if (l.out.length) lines.push([`✖ Удари скінчились: ${names(l.out)}`, "bg-buoy text-white"]);
  if (!lines.length) return null;
  return (
    <motion.div initial={{ y: 40 }} animate={{ y: 0 }} className="flex flex-col items-center gap-2 self-end">
      {lines.map(([text, cls]) => (
        <div key={text} className={`sticker px-5 py-2 text-2xl font-black ${cls}`}>
          {text}
        </div>
      ))}
    </motion.div>
  );
}

function HoleEnd({ g, byId }: { g: GolfPublic; byId: Map<string, PlayerView> }) {
  const c = golfCourse(g.hole!.course);
  const idx = g.hole!.index;
  const rows = [...g.balls].sort((a, b) => (g.holePoints?.[b.id] ?? 0) - (g.holePoints?.[a.id] ?? 0));
  return (
    <Card className="flex w-full max-w-2xl flex-col gap-3">
      <h2 className="font-display text-outline text-4xl font-black text-sun">
        Лунку «{c.name}» пройдено!
      </h2>
      <div className="flex flex-col gap-2">
        {rows.map((b, i) => {
          const p = byId.get(b.id);
          const strokes = g.card[b.id]?.[idx];
          const pts = g.holePoints?.[b.id] ?? 0;
          return (
            <motion.div
              key={b.id}
              initial={{ x: -30, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.15 * i }}
              className="flex items-center gap-3 rounded-2xl bg-night-2 px-3 py-1.5 text-left"
            >
              {p && <Avatar avatar={p.avatar} size={40} />}
              <span className="min-w-0 flex-1 truncate text-xl font-black" style={{ color: ballColor(b.color) }}>
                {p?.name}
              </span>
              <span className="text-lg font-bold text-cream/70">{b.holed ? `${strokes} ${strokesWord(strokes ?? 0)}` : "не в лунці"}</span>
              <span className={`font-display w-24 text-right text-2xl font-black ${pts ? "text-sun" : "text-cream/40"}`}>+{pts}</span>
            </motion.div>
          );
        })}
      </div>
    </Card>
  );
}

export function strokesWord(n: number) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "удар";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "удари";
  return "ударів";
}
