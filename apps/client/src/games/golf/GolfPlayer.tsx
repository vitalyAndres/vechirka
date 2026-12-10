import { useEffect, useRef, useState, type PointerEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Room } from "@colyseus/sdk";
import { GOLF, GOLF_COURSES, GOLF_TWISTS, GOLF_TWIST_FX, GameMsg, type GolfBall, type GolfPublic } from "@vechirka/shared";
import { useGamePublic, useCountdown } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { BallArt, CourseArt, W, WindArt, ballColor, courseBox } from "./Course";
import { strokesWord } from "./GolfHost";

/** Відтягування для повної сили, од. поля */
const FULL_PULL = 520;
const DEAD_ZONE = 25;
const MIN_POWER = 0.05;

export function GolfPlayer({ room, state, players, me }: PlayerGameProps) {
  const g = useGamePublic<GolfPublic>(state);
  useWakeLock();
  const ball = g?.balls.find((b) => b.id === me.id);
  const canShoot = g?.phase === "aim" && !!ball && !ball.done && !ball.shot;
  const turnKey = canShoot ? `${g!.hole?.number}-${g!.stroke}` : "";
  useEffect(() => {
    if (turnKey) buzz([40, 60, 40]);
  }, [turnKey]);

  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro" || !ball || !g.hole) {
    return <Watch room={room} emoji="⛳" title="Міні-гольф!" text="Цільтеся всі одночасно: потягни пальцем назад, як рогатку, і відпусти." />;
  }
  const total = (g.card[me.id] ?? []).reduce((s, n) => s + n, 0);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="h-5 w-5 shrink-0 rounded-full border-[3px] border-ink" style={{ background: ballColor(ball.color) }} />
        <span className="flex-1 text-sm font-bold text-cream/80">
          Лунка {g.hole.number}/{g.hole.total} · ударів: {ball.strokes} · за гру: {total}
        </span>
      </div>
      <Banner g={g} me={me} ball={ball} byId={new Map(players.map((p) => [p.id, p]))} />
      <div className="relative flex min-h-0 flex-1 items-start justify-center">
        <PhoneField key={`${g.hole.number}`} room={room} g={g} me={me} interactive={canShoot} avatars={new Map(players.map((p) => [p.id, p.avatar]))} />
      </div>
    </div>
  );
}

function Banner({ g, me, ball, byId }: { g: GolfPublic; me: PlayerView; ball: GolfBall; byId: Map<string, PlayerView> }) {
  const { seconds } = useCountdown(g.phase === "aim" ? g.timer : null, g.serverNow);
  // Підсумок показуємо, коли м'ячі вже доїхали на ТВ
  let text = "";
  let cls = "bg-night-2 text-cream";
  const course = GOLF_COURSES[g.hole!.index];
  const tw = g.twist ? GOLF_TWISTS[g.twist.kind] : null;
  const mineTwist = g.twist?.player === me.id;
  if (g.phase === "holeIntro") {
    text = `Лунка ${g.hole!.number}: «${course.name}», пар ${course.par}`;
    cls = "bg-sun text-ink";
  } else if (g.phase === "twist" && tw) {
    text = mineTwist ? `${tw.emoji} Підлянка для тебе: ${tw.title}!` : `${tw.emoji} ${tw.sneaky ? "Підлянка" : "Фішечка"}: ${tw.title}!`;
    if (g.twist?.other === me.id) text = `${tw.emoji} Твій м'яч помінявся з м'ячем лідера!`;
    cls = tw.sneaky ? "bg-buoy text-white" : "bg-grape text-cream";
  } else if (g.phase === "aim") {
    if (ball.holed) text = "⛳ Ти в лунці! Вболівай";
    else if (ball.done) text = "✖ Удари на цій лунці скінчились";
    else if (ball.shot) text = "✅ Удар зроблено — чекаємо інших";
    else {
      text = `${mineTwist && tw ? `${tw.emoji} ${tw.title} · ` : "Твій удар! "}${seconds} с`;
      cls = "bg-sun text-ink";
    }
  } else if (g.phase === "rolling") text = "⛳ Полетіли — дивись на екран!";
  else if (g.phase === "result" && g.last) {
    const l = g.last;
    if (l.aces.includes(me.id)) [text, cls] = ["🏌️ З першого удару!", "bg-sun text-ink"];
    else if (l.holed.includes(me.id)) [text, cls] = ["⛳ У лунці!", "bg-mint text-ink"];
    else if (l.water.includes(me.id)) [text, cls] = ["💦 У воді: +1 удар", "bg-sky text-ink"];
    else if (l.skipped.includes(me.id)) [text, cls] = ["😴 Час вийшов — удар згорів", "bg-night-3 text-cream"];
    else if (l.out.includes(me.id)) [text, cls] = ["✖ Удари скінчились", "bg-buoy text-white"];
    else text = ball.done ? "Вболівай!" : "Ще удар — готуйся!";
  } else if (g.phase === "holeEnd") {
    const pts = g.holePoints?.[me.id] ?? 0;
    const s = g.card[me.id]?.[g.hole!.index] ?? 0;
    text = ball.holed ? `${s} ${strokesWord(s)} · +${pts}` : "Цього разу без лунки";
    cls = pts ? "bg-sun text-ink" : "bg-night-3 text-cream";
  }
  void byId;
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={text.replace(/\d+ с$/, "")}
        initial={{ y: -10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ opacity: 0 }}
        className={`sticker-sm px-4 py-2 text-center font-display text-lg font-black ${cls}`}
        data-testid="banner"
      >
        {text || " "}
      </motion.div>
    </AnimatePresence>
  );
}

interface Drag {
  sx: number;
  sy: number;
  dx: number;
  dy: number;
  power: number;
}

/**
 * Поле на телефоні, повернуте вертикально (ті внизу). Тягни будь-де по полю: напрям і сила — як у рогатки.
 */
function PhoneField({ room, g, me, interactive, avatars }: { room: Room; g: GolfPublic; me: PlayerView; interactive: boolean; avatars: Map<string, number> }) {
  const course = GOLF_COURSES[g.hole!.index];
  const group = useRef<SVGGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ppu, setPpu] = useState(0);
  const lastSent = useRef(0);
  const mine = g.balls.find((b) => b.id === me.id)!;
  const kind = interactive && g.twist?.player === me.id ? g.twist.kind : undefined;

  useEffect(() => {
    if (!interactive) setDrag(null);
  }, [interactive]);
  useEffect(() => {
    const m = group.current?.getScreenCTM();
    if (m) setPpu(Math.hypot(m.a, m.b));
  });

  const toField = (e: PointerEvent) => {
    const m = group.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return { x: p.x, y: p.y };
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    const p = toField(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    buzz(15);
    setDrag({ sx: p.x, sy: p.y, dx: 1, dy: 0, power: 0 });
  };

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const p = toField(e);
    const vx = drag.sx - p.x;
    const vy = drag.sy - p.y;
    const len = Math.hypot(vx, vy);
    const power = Math.min(1, Math.max(0, (len - DEAD_ZONE) / FULL_PULL));
    const next = { ...drag, power, dx: len ? vx / len : drag.dx, dy: len ? vy / len : drag.dy };
    if (Math.floor(next.power * 10) !== Math.floor(drag.power * 10) && next.power > 0) buzz(5);
    setDrag(next);
    const now = performance.now();
    if (now - lastSent.current > 150 && len > 0) {
      lastSent.current = now;
      room.send(GameMsg.Action, { t: "aim", dx: next.dx, dy: next.dy, power: Math.round(power * 100) / 100 });
    }
  };

  const up = () => {
    if (!drag) return;
    if (drag.power >= MIN_POWER) {
      room.send(GameMsg.Action, { t: "shoot", dx: drag.dx, dy: drag.dy, power: drag.power });
      buzz(40);
    }
    setDrag(null);
  };

  const flip = kind === "mirror" ? -1 : 1;
  const shown = drag ? { dx: drag.dx * flip, dy: drag.dy * flip, power: Math.min(kind === "weak" ? GOLF_TWIST_FX.weak : 1, drag.power) } : null;
  const hint = kind === "mirror" ? "🙃 Тягни В БІК лунки!" : kind === "weak" ? "🐌 Сила — до 50%" : "Тягни пальцем назад і відпусти";
  const twistShown = g.phase === "aim" || g.phase === "rolling" || g.phase === "twist" ? g.twist : null;
  // Поле повернуте: (x, y) → (y, W − x)
  const box = courseBox(course);

  return (
    <div className="flex w-full flex-col items-center gap-2">
    <svg
      viewBox={`${box.y} ${W - box.x - box.w} ${box.h} ${box.w}`}
      className={`h-[calc(100dvh-270px)] min-h-[300px] w-full touch-none select-none ${interactive ? "" : "opacity-85"}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
      data-testid="golf-phone"
      data-interactive={interactive ? "1" : "0"}
      data-twist={kind ?? ""}
      data-ppu={ppu.toFixed(4)}
    >
      {/* Поворот: x поля йде знизу вгору, тож ті — внизу */}
      <g ref={group} transform={`translate(0 ${W}) rotate(-90)`}>
        <CourseArt course={course} twist={twistShown} idPrefix="ph" />
        {twistShown?.kind === "wind" && twistShown.wind && <WindArt wind={twistShown.wind} />}
        {g.balls
          .filter((b) => !b.holed)
          .map((b) => (
            <g key={b.id} transform={`translate(${b.x} ${b.y}) rotate(90)`} data-ball={b.id} data-mine={b.id === me.id ? "1" : "0"}>
              {b.id === me.id && interactive && (
                <circle r={GOLF.ballR + 14} fill={ballColor(b.color)} opacity={0.35}>
                  <animate attributeName="r" values={`${GOLF.ballR + 6};${GOLF.ballR + 22};${GOLF.ballR + 6}`} dur="1.2s" repeatCount="indefinite" />
                </circle>
              )}
              <BallArt color={b.color} avatar={avatars.get(b.id) ?? -1} mine={b.id === me.id} />
            </g>
          ))}
        {shown && shown.power > 0 && !mine.holed && (
          <line
            x1={mine.x + shown.dx * (GOLF.ballR + 6)}
            y1={mine.y + shown.dy * (GOLF.ballR + 6)}
            x2={mine.x + shown.dx * (70 + shown.power * 420)}
            y2={mine.y + shown.dy * (70 + shown.power * 420)}
            stroke={shown.power > 0.8 ? "#ff4d4f" : shown.power > 0.5 ? "#ffc53d" : "#73d13d"}
            strokeWidth={14}
            strokeDasharray="26 16"
            strokeLinecap="round"
            pointerEvents="none"
          />
        )}
      </g>
    </svg>
      <div className="h-6 text-center text-base font-black text-cream/80">{interactive ? (drag && shown ? `Сила ${Math.round(shown.power * 100)}% · відпусти!` : hint) : ""}</div>
    </div>
  );
}
