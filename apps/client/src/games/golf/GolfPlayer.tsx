import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { AVATARS, GOLF_RULES, GOLF_TRICKS, GOLF_TWISTS, GOLF_TWIST_FX, GameMsg, golfCourse, golfPinAt, type GolfBall, type GolfPublic, type GolfTrick } from "@vechirka/shared";
import { useGamePublic, useCountdown } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { ballColor } from "./Course";
import { AimPad } from "../AimPad";
import { phaseIn } from "../../lib/phase";
import { coinsWord, strokesWord, wetOf } from "./GolfHost";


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
  // Прийоми, що випали: використані лишаються на місці, але гаснуть
  const hand = useRef<GolfTrick[]>([]);
  for (const t of g?.tricksLeft[me.id] ?? []) if (!hand.current.includes(t)) hand.current.push(t);

  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro" || !ball || !g.hole) {
    return <Watch room={room} emoji="⛳" title="Міні-гольф!" text="Дивись на ТВ, а телефон — це пульт: тягни від центру назад, як рогатку, і тисни «Удар!»." />;
  }
  const rule = g.hole.rule;
  const mineTwist = canShoot && g.twist?.player === me.id ? g.twist.kind : null;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Banner g={g} me={me} ball={ball} />
      <div className="flex flex-1 flex-col items-center justify-center" data-player={me.id}>
        <AimPad
          compact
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
              {hand.current.map((t) => {
                // Без лунки магніту нема що тягнути
                const left = g.tricksLeft[me.id]?.includes(t) && !(rule && t === "magnet");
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
            <p className="mt-1 min-h-5 text-center text-sm font-bold text-sun">{trick ? GOLF_TRICKS[trick].text : <span className="text-cream/60">Прийом — на один удар, раз на гру</span>}</p>
          </div>
        )}
        {(!canShoot || mineTwist === "mirror") && (
          <p className="mt-2 text-center text-sm font-bold text-cream/60">
          {mineTwist === "mirror" ? "Цього разу м'яч полетить навпаки — стрілка показує, куди насправді" : rule ? GOLF_RULES[rule].text : "Свій м'яч шукай на ТВ за кольором і аватаркою"}
        </p>
        )}
      </div>
    </div>
  );
}

function Banner({ g, me, ball }: { g: GolfPublic; me: PlayerView; ball: GolfBall }) {
  const { seconds } = useCountdown(g.phase === "aim" ? g.timer : null, g.serverNow);
  // Підсумок показуємо, коли м'ячі вже доїхали на ТВ
  let text = "";
  let cls = "bg-night-2 text-cream";
  const course = golfCourse(g.hole!.course);
  const tw = g.twist ? GOLF_TWISTS[g.twist.kind] : null;
  const mineTwist = g.twist?.player === me.id;
  const rule = course.rule ? GOLF_RULES[course.rule] : null;
  const coins = (n: number) => `${n} ${coinsWord(n)}`;
  if (g.phase === "holeIntro") {
    text = rule ? `${rule.emoji} ${rule.title}` : `${course.name}, пар ${course.par}`;
    cls = "bg-sun text-ink";
  } else if (g.phase === "twist" && tw) {
    text = mineTwist ? `${tw.emoji} Підлянка для тебе: ${tw.title}!` : `${tw.emoji} ${tw.sneaky ? "Підлянка" : "Фішечка"}: ${tw.title}!`;
    if (g.twist?.other === me.id) text = `${tw.emoji} Твій м'яч помінявся з м'ячем лідера!`;
    cls = tw.sneaky ? "bg-buoy text-white" : "bg-grape text-cream";
  } else if (g.phase === "aim") {
    if (ball.holed) text = "⛳ Ти в лунці! Вболівай";
    else if (ball.out) text = "Твій м'яч за краєм. Вболівай";
    else if (ball.done) text = "Удари на цій лунці скінчились";
    else if (ball.shot) text = "Удар готовий — чекаємо інших";
    else {
      text = `${mineTwist && tw ? `${tw.emoji} ${tw.title} · ` : `Удар ${g.stroke} з ${g.hole!.limit} · `}${seconds} с`;
      cls = "bg-sun text-ink";
    }
  } else if (g.phase === "rolling") text = "Летять! Дивись на ТВ";
  else if (g.phase === "result" && g.last) {
    const l = g.last;
    if (l.aces.includes(me.id)) [text, cls] = ["З першого удару!", "bg-sun text-ink"];
    else if (l.holed.includes(me.id)) [text, cls] = ["У лунці!", "bg-mint text-ink"];
    else if (l.fell.includes(me.id)) [text, cls] = ["За краєм! Далі без тебе", "bg-buoy text-white"];
    else if (l.pushes[me.id]) [text, cls] = [`Чужих м'ячів за краєм: ${l.pushes[me.id]}`, "bg-mint text-ink"];
    else if (l.water.includes(me.id)) [text, cls] = [rule ? `${wetOf(g)}! М'яч повертається` : `${wetOf(g)}: +1 удар`, "bg-sky text-ink"];
    else if (l.coins[me.id]) [text, cls] = [`Є ${coins(l.coins[me.id])}!`, "bg-sun text-ink"];
    else if (l.skipped.includes(me.id)) [text, cls] = ["Час вийшов — удар згорів", "bg-night-3 text-cream"];
    else if (l.out.includes(me.id)) [text, cls] = ["Удари скінчились", "bg-buoy text-white"];
    else text = ball.done ? (rule ? "Рахуємо бали" : "Вболівай!") : "Ще удар — готуйся!";
  } else if (g.phase === "holeEnd") {
    const pts = g.holePoints?.[me.id] ?? 0;
    const s = g.card[me.id]?.[g.hole!.index] ?? 0;
    text = rule ? (pts ? `+${pts} за поле` : "Цього разу без балів") : ball.holed ? `${s} ${strokesWord(s)} · +${pts}` : pts ? `Без лунки, зате монети: +${pts}` : "Цього разу без лунки";
    cls = pts ? "bg-sun text-ink" : "bg-night-3 text-cream";
  }
  return (
    <motion.div key={text.replace(/\d+ с$/, "")} {...phaseIn} className={`sticker-sm px-4 py-2 text-center font-display text-lg font-black ${cls}`} data-testid="banner">
      {text || " "}
    </motion.div>
  );
}

/** Початковий напрям — на лунку (або в центр мішені чи майданчика) */
function towardHole(g: GolfPublic, b: GolfBall) {
  const [hx, hy] = golfPinAt(golfCourse(g.hole!.course), g.clock, g.pin);
  const d = Math.hypot(hx - b.x, hy - b.y) || 1;
  return { dx: (hx - b.x) / d, dy: (hy - b.y) / d, power: 0 };
}
