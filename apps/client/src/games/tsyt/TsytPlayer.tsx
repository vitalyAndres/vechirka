import { useEffect, useRef, useState, type ReactNode } from "react";
import { GameMsg, TSYT_COLORS, TSYT_TWISTS, type TsytAction, type TsytPrivate, type TsytPublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { Joystick } from "../../components/Joystick";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Doll } from "./Doll";
import { paintMouse, paintSlipper, type MouseLook } from "./paint";

export function TsytPlayer({ room, state, players, me, priv }: PlayerGameProps<TsytPrivate>) {
  const g = useGamePublic<TsytPublic>(state);
  const send = (a: TsytAction) => room.send(GameMsg.Action, a);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!g.order.includes(me.id)) return <Watch room={room} emoji="🤫" title="Дивись на екран" text="Миші крадуть сир у велетня. Наступна гра твоя!" />;
  const color = TSYT_COLORS[g.order.indexOf(me.id) % 8];

  if (g.phase === "night" && priv) return <Night g={g} priv={priv} color={color} room={room} send={send} />;
  if (g.phase === "morning") {
    const r = g.results[g.results.length - 1];
    const won = !!r && r.cheese >= r.quota;
    return (
      <Center>
        <Mouse color={color} size={170} carry={won ? 2 : -1} />
        <h2 className="font-display text-3xl font-black">{won ? "Комора повна!" : r?.how === "up" ? "Велетень устав…" : "Сиру замало"}</h2>
        <p className="text-lg font-bold text-cream/75">Твоя здобич: {priv?.brought ?? 0}</p>
        <p className="font-display text-4xl font-black text-sun">+{r?.gained[me.id] ?? 0}</p>
        {r?.loud === me.id && <p className="text-base font-bold text-cream/75">Найгучніші лапи — твої. Наступної ночі навшпиньки!</p>}
      </Center>
    );
  }
  const t = g.phase === "prep" && g.twist ? TSYT_TWISTS[g.twist] : null;
  return (
    <Center>
      <Mouse color={color} size={t ? 120 : 140} carry={g.phase === "intro" ? 0 : -1} />
      <h2 className="font-display text-3xl leading-tight font-black">{t ? t.title : "Твоя миша — ось ця"}</h2>
      {t ? (
        <p className="max-w-[32ch] text-lg leading-snug font-bold text-cream/75">{t.text}</p>
      ) : (
        <ul className="flex max-w-[34ch] flex-col gap-2 text-left text-base leading-snug font-bold">
          <Tip name="Джойстик">легенько — навшпиньки, до краю — бігом. Донизу — злізти з полиці</Tip>
          <Tip name="Стрибок">натисни й тримай — опустишся тихо, на хустці</Tip>
          <Tip name="Кинути">сир летить туди, куди джойстик. Товариш упіймає</Tip>
        </ul>
      )}
    </Center>
  );
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;
const Tip = ({ name, children }: { name: string; children: ReactNode }) => (
  <li>
    <b className="font-black">{name}:</b> {children}
  </li>
);

export const Mouse = ({ color, size, carry = -1, look = {} }: { color: string; size: number; carry?: number; look?: Partial<MouseLook> }) => {
  const tall = carry >= 0 || look.glide;
  return <Doll size={size} box={[-78, tall ? -165 : -118, 146, tall ? 173 : 126]} paint={(g) => paintMouse(g, { color, walk: 0, left: false, carry, stun: false, freeze: false, turbo: false, t: 0, ...look })} label="твоя миша" />;
};

function Night({ g, priv, color, room, send }: { g: TsytPublic; priv: TsytPrivate; color: string; room: PlayerGameProps["room"]; send: (a: TsytAction) => void }) {
  useWakeLock();
  const alert = priv.mood === "wake" || priv.mood === "look";
  const prev = useRef(priv);
  useEffect(() => {
    const p = prev.current;
    if (p.mood !== priv.mood && priv.mood === "wake") buzz([260, 80, 260]);
    else if (!p.stun && priv.stun) buzz([40, 40, 200]);
    else if (p.brought < priv.brought) buzz([20, 30, 60]);
    else if (!p.hiccup && priv.hiccup) buzz([50, 50, 50, 50, 50]);
    else if (p.carry < 0 && priv.carry >= 0) buzz(25);
    else if (p.loud < 3 && priv.loud === 3) buzz(90);
    prev.current = priv;
  }, [priv]);

  const [title, text, cls] =
    priv.mood === "up"
      ? ["Він устав!", "Тікати вже нікуди", "bg-buoy text-white"]
      : alert && priv.nest
        ? ["Сиди тихо", "Тут тебе не видно", "bg-lime text-ink"]
        : alert
          ? ["ЗАВМРИ!", "Не рухай мишу й не стрибай", "bg-buoy text-white"]
          : priv.stun
            ? ["Ой!", "Зараз отямишся", "bg-night-2 text-cream"]
            : priv.hiccup
              ? ["Гик!", "Біжи до когось: хай налякає", "bg-grape text-cream"]
              : priv.helpers
                ? ["Пхаєш голову сиру", priv.helpers > 1 ? `Пхаєте разом: ${priv.helpers}` : "Самотужки повільно. Клич когось", "bg-sun text-ink"]
                : priv.carry >= 0
                  ? [priv.carry === 2 ? "Золотий сир!" : priv.carry === 3 ? "Сир-косичка!" : "Є шматок!", "Неси в нору, вниз і ліворуч", "bg-sun text-ink"]
                  : priv.nest
                    ? ["Ти в схованці", "Тут не помітить", "bg-lime text-ink"]
                    : priv.turbo
                      ? ["Ноги самі несуть", "Нагорода за порятунок: біжи!", "bg-lime text-ink"]
                      : ["Шукай сир", "Він нагорі. Стрибай меблями", "bg-night-2 text-cream"];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 select-none">
      <div className={`sticker-sm flex min-h-24 items-center gap-3 py-2 pr-4 pl-2 ${cls}`} data-testid="tsyt-note" data-mood={priv.mood}>
        {priv.nest ? <Doll size={66} box={[-100, -96, 208, 136]} paint={(c) => paintSlipper(c, true, 400)} className="-mr-2" /> : <Mouse color={color} size={76} carry={priv.carry} look={{ freeze: alert, stun: priv.stun }} />}
        <div className="min-w-0 flex-1">
          <div className={`font-display leading-tight font-black ${alert && !priv.nest ? "text-3xl" : "text-xl"}`}>{title}</div>
          <div className="mt-0.5 text-[15px] leading-snug font-bold">{text}</div>
        </div>
        {!alert && (
          <div className="shrink-0 text-center">
            <div className="font-display text-2xl leading-none font-black tabular-nums">{priv.brought}</div>
            <div className="text-xs font-bold">сиру</div>
          </div>
        )}
      </div>
      {!alert && priv.mood !== "up" && (
        <div className={`sticker-sm flex items-center justify-between gap-2 px-3 py-1.5 text-base font-black ${priv.cover ? "bg-lime text-ink" : "bg-cream text-ink"}`} data-testid="tsyt-cover" data-cover={priv.cover}>
          <span>{priv.cover ? "Можна бігти" : "Слухає: навшпиньки"}</span>
          <span className="flex items-center gap-1" aria-label={`Твій шум: ${priv.loud} з 3`}>
            {[1, 2, 3].map((i) => (
              <i key={i} className="w-3 rounded-sm border-2 border-ink" style={{ height: 8 + i * 5, background: i <= priv.loud ? (priv.loud === 3 ? "#e5484d" : priv.loud === 2 ? "#f2762e" : "#f5b81f") : "transparent" }} />
            ))}
          </span>
        </div>
      )}
      <div className="flex min-h-0 flex-1 items-center justify-between gap-3">
        <Joystick room={room} color={color} label="" className="w-[56%] max-w-[min(20rem,48dvh)]" />
        <div className="flex w-[40%] flex-col items-center gap-4">
          <button
            data-testid="tsyt-throw"
            disabled={priv.carry < 0 || priv.stun}
            onPointerDown={() => {
              buzz(14);
              send({ t: "throw" });
            }}
            onContextMenu={(e) => e.preventDefault()}
            className={`btn w-full touch-none bg-sun px-2 py-3 text-lg text-ink ${priv.carry < 0 || priv.stun ? "opacity-40" : ""}`}
          >
            Кинути
          </button>
          <Jump key={g.night} color={color} send={send} disabled={priv.stun} />
        </div>
      </div>
    </div>
  );
}

/** Стрибок: шлемо і натиск, і відпускання — від цього залежать висота й м'якість */
function Jump({ color, send, disabled }: { color: string; send: (a: TsytAction) => void; disabled: boolean }) {
  const [down, setDown] = useState(false);
  const held = useRef(false);
  const latest = useRef(send);
  latest.current = send;
  const set = (on: boolean) => {
    if (held.current === on) return;
    held.current = on;
    setDown(on);
    latest.current({ t: "jump", on });
  };
  useEffect(
    () => () => {
      if (held.current) latest.current({ t: "jump", on: false });
    },
    [],
  );
  return (
    <button
      data-testid="tsyt-jump"
      onPointerDown={(e) => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Палець уже відпустили
        }
        buzz(14);
        set(true);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative grid aspect-square w-full max-w-[min(14rem,32dvh)] touch-none place-items-center rounded-full border-[5px] border-ink text-white select-none ${disabled ? "opacity-45" : ""} ${down ? "translate-y-1" : "shadow-[0_7px_0_var(--color-ink)]"}`}
      style={{ background: color }}
    >
      <span className="font-display px-1 text-center text-lg leading-tight font-black [text-shadow:0_2px_0_#14222b,1px_0_0_#14222b,-1px_0_0_#14222b,0_-1px_0_#14222b]">{down ? "Тримай!" : "Стрибок"}</span>
    </button>
  );
}
