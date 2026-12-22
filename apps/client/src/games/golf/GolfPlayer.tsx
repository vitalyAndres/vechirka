import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AVATARS, GOLF_TRICKS, GOLF_TRICK_LIST, GOLF_TWISTS, GOLF_TWIST_FX, GameMsg, golfCourse, type GolfBall, type GolfPublic, type GolfTrick } from "@vechirka/shared";
import { useGamePublic, useCountdown } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { ballColor } from "./Course";
import { AimPad } from "../AimPad";
import { strokesWord } from "./GolfHost";


export function GolfPlayer({ room, state, players, me }: PlayerGameProps) {
  const g = useGamePublic<GolfPublic>(state);
  useWakeLock();
  const ball = g?.balls.find((b) => b.id === me.id);
  const canShoot = g?.phase === "aim" && !!ball && !ball.done && !ball.shot;
  const turnKey = canShoot ? `${g!.hole?.number}-${g!.stroke}` : "";
  useEffect(() => {
    if (turnKey) buzz([40, 60, 40]);
  }, [turnKey]);
  const [trick, setTrick] = useState<GolfTrick | null>(null);
  useEffect(() => setTrick(null), [turnKey]);

  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro" || !ball || !g.hole) {
    return <Watch room={room} emoji="⛳" title="Міні-гольф!" text="Дивись на ТВ, а телефон — це пульт: тягни від центру назад, як рогатку, і тисни «Удар!»." />;
  }
  const total = (g.card[me.id] ?? []).reduce((s, n) => s + n, 0);
  const mineTwist = canShoot && g.twist?.player === me.id ? g.twist.kind : null;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="h-5 w-5 shrink-0 rounded-full border-[3px] border-ink" style={{ background: ballColor(ball.color) }} />
        <span className="flex-1 text-sm font-bold text-cream/80">
          Лунка {g.hole.number}/{g.hole.total} · ударів: {ball.strokes} · за гру: {total}
        </span>
      </div>
      <Banner g={g} me={me} ball={ball} byId={new Map(players.map((p) => [p.id, p]))} />
      <div className="flex flex-1 flex-col items-center justify-center" data-player={me.id}>
        <AimPad
          color={ballColor(ball.color)}
          label={AVATARS[me.avatar]?.emoji}
          resetKey={`${g.hole.number}-${g.stroke}`}
          initial={towardHole(g, ball)}
          enabled={canShoot}
          flip={mineTwist === "mirror"}
          maxPower={mineTwist === "weak" ? GOLF_TWIST_FX.weak : 1}
          onAim={(a) => room.send(GameMsg.Action, { t: "aim", dx: a.dx, dy: a.dy, power: a.power })}
          onShoot={(a) => room.send(GameMsg.Action, { t: "shoot", dx: a.dx, dy: a.dy, power: a.power, trick: trick ?? undefined })}
        />
        {canShoot && (
          <div className="mt-2 w-full max-w-[340px]" data-testid="golf-tricks">
            <div className="flex gap-2">
              {GOLF_TRICK_LIST.map((t) => {
                const left = g.tricksLeft[me.id]?.includes(t);
                return (
                  <button
                    key={t}
                    disabled={!left}
                    aria-pressed={trick === t}
                    onClick={() => {
                      buzz(20);
                      setTrick(trick === t ? null : t);
                    }}
                    className={`sticker-sm flex min-w-0 flex-1 flex-col items-center py-1 text-xs font-black transition active:scale-95 ${trick === t ? "bg-sun text-ink" : left ? "bg-night-2" : "bg-night-3 opacity-35 grayscale"}`}
                  >
                    <span className="text-2xl">{GOLF_TRICKS[t].emoji}</span>
                    {GOLF_TRICKS[t].title}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 min-h-5 text-center text-sm font-bold text-sun">{trick ? GOLF_TRICKS[trick].text : <span className="text-cream/60">Прийоми: кожен — раз на гру</span>}</p>
          </div>
        )}
        <p className="mt-2 text-center text-sm font-bold text-cream/60">
          {mineTwist === "mirror" ? "🙃 Цього разу м'яч полетить навпаки — стрілка показує, куди насправді" : "Свій м'яч шукай на ТВ за кольором і аватаркою"}
        </p>
      </div>
    </div>
  );
}

function Banner({ g, me, ball, byId }: { g: GolfPublic; me: PlayerView; ball: GolfBall; byId: Map<string, PlayerView> }) {
  const { seconds } = useCountdown(g.phase === "aim" ? g.timer : null, g.serverNow);
  // Підсумок показуємо, коли м'ячі вже доїхали на ТВ
  let text = "";
  let cls = "bg-night-2 text-cream";
  const course = golfCourse(g.hole!.course);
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


/** Початковий напрям — на лунку */
function towardHole(g: GolfPublic, b: GolfBall) {
  const [hx, hy] = golfCourse(g.hole!.course).hole;
  const d = Math.hypot(hx - b.x, hy - b.y) || 1;
  return { dx: (hx - b.x) / d, dy: (hy - b.y) / d, power: 0 };
}
