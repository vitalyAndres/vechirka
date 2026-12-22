import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Room } from "@colyseus/sdk";
import { AVATARS, GameMsg, WHERE, WHERE_TWISTS, whereDistance, type LatLon, type WhereAction, type WherePrivate, type WherePublic } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { FinalPlayer } from "../Final";
import { FitColumn, MiniScores, Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { AtlasMap } from "./AtlasMap";
import { drawFlag, drawPin } from "./atlas";
import { PhotoPinForm } from "./PhotoPinForm";
import { useTruth } from "./useTruth";

const NORTH = ["північ", "північний схід", "схід", "південний схід", "південь", "південний захід", "захід", "північний захід"];

export function WherePlayer({ room, state, players, me, priv }: PlayerGameProps<WherePrivate>) {
  const g = useGamePublic<WherePublic>(state);
  const truth = useTruth(g, 450);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return <Watch room={room} emoji="🗺️" title="Дивись на екран" text="Літак уже в повітрі. Наступний рейс — твій" />;
  if (g.phase === "scores")
    return (
      <Watch room={room} emoji="🧭" title="Рахунок — на екрані" text={`Позаду раундів: ${g.round} з ${g.total}`}>
        <MiniScores players={players} />
      </Watch>
    );
  if (g.phase === "intro")
    return (
      <Center>
        <div className="text-8xl">📍</div>
        <h2 className="font-display text-3xl leading-tight font-black">Мапа буде тут</h2>
        <p className="max-w-[30ch] text-lg leading-snug font-bold text-cream/75">Тягни пальцем, наближай двома, торкнися — і мітка стоїть. Підписів немає: сподівайся на географію.</p>
      </Center>
    );
  if (g.phase === "collect") return <Collect room={room} g={g} meId={me.id} avatar={me.avatar} />;
  if (g.phase === "twist" && g.twist) {
    const t = WHERE_TWISTS[g.twist];
    const guide = priv.role === "guide";
    return (
      <Center>
        <div className="text-8xl">{t.emoji}</div>
        <h2 className="font-display text-3xl font-black">{guide ? "Гід — це ти!" : t.title}</h2>
        <p className="max-w-[30ch] text-lg leading-snug font-bold text-cream/80">
          {guide ? `Знатимеш відповідь лише ти. Постав прапорець на екрані — чесно чи ні. За кожного, хто заблукає, ${WHERE.fooled}. За правду — ${WHERE.fooled * 1.5}` : t.text}
        </p>
      </Center>
    );
  }
  if (g.phase === "guess") {
    if (priv.role === "author") return <Watch room={room} emoji="📸" title="Це твоє фото" text="Не підказуй. Найвигідніше, коли впізнав хтось один" />;
    return <Guess key={g.round} room={room} g={g} priv={priv} avatar={me.avatar} />;
  }
  if (g.phase === "reveal" && g.reveal) return <Result g={g} meId={me.id} truth={truth} room={room} />;
  return null;
}

const Center = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">{children}</div>;

function Clock({ g }: { g: WherePublic }) {
  const { seconds, active } = useCountdown(g.timer, g.serverNow);
  const hot = active && seconds <= 5;
  useEffect(() => {
    if (hot && seconds > 0) buzz(18);
  }, [hot, seconds]);
  return <span className={`sticker-sm font-display grid h-11 min-w-14 shrink-0 place-items-center px-2 text-xl font-black ${hot ? "bg-buoy text-white" : "bg-cream text-ink"}`}>{seconds}</span>;
}

function Guess({ room, g, priv, avatar }: { room: Room; g: WherePublic; priv: WherePrivate; avatar: number }) {
  useWakeLock();
  const send = (a: WhereAction) => room.send(GameMsg.Action, a);
  const guide = priv.role === "guide";
  const server = guide ? priv.flag : priv.pin;
  // Мітка стає під палець одразу, не чекаючи сервера; далі правий сервер (Западліст теж рухає мітку)
  const [mine, setMine] = useState<LatLon | null>(server);
  useEffect(() => setMine(server), [server?.[0], server?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const f = AVATARS[avatar] ?? AVATARS[0];
  const locked = priv.locked;

  const put = (at: LatLon) => {
    if (locked) return;
    buzz(12);
    setMine(at);
    send(guide ? { t: "flag", at } : { t: "pin", at });
  };

  const head = guide
    ? { t: priv.secret ? `Це ${priv.secret.name}` : "", s: "Зелений прапорець бачиш лише ти. Рожевий — побачать усі" }
    : locked
      ? { t: "Мітку зафіксовано", s: "Чекаємо решту. Удавай упевненість" }
      : g.wind
        ? { t: `Вітер: ${g.wind.word}, ${whereDistance(g.wind.km)}`, s: "Мітку знесе. Став із поправкою" }
        : g.hint
          ? { t: "Підказка", s: g.hint }
          : { t: mine ? "Можна пересунути" : "Торкнися мапи", s: g.twist === "flip" ? "Мапа догори дриґом: південь угорі" : `Влучна мітка до підказки — ще +${WHERE.early}` };

  return (
    <FitColumn>
      <div className="flex items-center gap-2.5" data-testid="where-head">
        {g.wind && !guide && (
          <svg viewBox="-50 -50 100 100" className="h-11 w-11 shrink-0" style={{ transform: `rotate(${g.wind.deg + (g.twist === "flip" ? 180 : 0)}deg)` }} role="img" aria-label={`Вітер на ${NORTH[Math.round(g.wind.deg / 45) % 8]}`}>
            <path d="M0-44L26-6H10V42H-10V-6H-26Z" fill="var(--color-sky)" stroke="var(--color-ink)" strokeWidth={7} strokeLinejoin="round" />
          </svg>
        )}
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-display text-lg leading-tight font-black">{head.t}</div>
          <div className="mt-0.5 text-sm leading-snug font-bold text-cream/75">{head.s}</div>
        </div>
        <Clock g={g} />
      </div>
      <div data-alb="where-map" className={`sticker relative min-h-0 flex-1 overflow-hidden !rounded-xl ${locked ? "opacity-90" : ""}`}>
        <AtlasMap
          map={g.map}
          box={g.box}
          flip={g.twist === "flip"}
          onTap={put}
          testid="where-map"
          className="h-full w-full"
          paint={(ctx, v) => {
            if (guide && priv.secret) {
              const [x, y] = v.project(priv.secret.at);
              drawFlag(ctx, x, y, 13, "#2f9e6b", "!");
            }
            if (!mine) return;
            const [x, y] = v.project(mine);
            if (guide) drawFlag(ctx, x, y, 13, "#e2559b", "?");
            else drawPin(ctx, x, y, 19, f.color, f.emoji);
          }}
        />
      </div>
      <div className="flex gap-2.5">
        {!guide && (
          <button
            data-testid="where-dare"
            disabled={locked || priv.dare === "used"}
            onClick={() => {
              buzz(20);
              send({ t: "dare" });
            }}
            className={`sticker-sm font-display w-[40%] px-2 py-2 text-base leading-tight font-black active:translate-y-0.5 disabled:opacity-50 ${priv.dare === "on" ? "bg-buoy text-white" : "bg-night-2"}`}
          >
            Ва-банк
            <span className="block text-xs font-bold">{priv.dare === "on" ? "×2 або мінус 300" : priv.dare === "used" ? "вже зіграно" : "раз за гру"}</span>
          </button>
        )}
        <button
          data-testid="where-lock"
          disabled={!mine || locked}
          onClick={() => {
            buzz([20, 40, 60]);
            send({ t: "lock" });
          }}
          className="btn-primary min-w-0 flex-1 px-3 py-3 text-xl disabled:opacity-50"
        >
          {locked ? "Стоїть" : guide ? "Так і лишити" : "Це тут!"}
        </button>
      </div>
    </FitColumn>
  );
}

function Collect({ room, g, meId, avatar }: { room: Room; g: WherePublic; meId: string; avatar: number }) {
  const n = g.photos[meId] ?? 0;
  const ready = g.ready.includes(meId);
  const send = (a: WhereAction) => room.send(GameMsg.Action, a);
  const f = AVATARS[avatar] ?? AVATARS[0];
  const [sent, setSent] = useState(0);
  const waiting = sent > n;
  // Сервер міг не взяти фото (обрив зв'язку): за кілька секунд форма повертається
  const back = useRef(0);
  useEffect(() => {
    clearTimeout(back.current);
    if (waiting) back.current = window.setTimeout(() => setSent(n), 9000);
    return () => clearTimeout(back.current);
  }, [waiting, n]);

  if (ready)
    return (
      <Center>
        <div className="text-7xl">🎞️</div>
        <h2 className="font-display text-3xl font-black">{n ? `Твоїх фото: ${n}` : "Без фото так без фото"}</h2>
        <p className="text-lg font-bold text-cream/70">Чекаємо решту</p>
        {n < WHERE.photosEach && (
          <button className="btn-sm mt-2 bg-night-2 px-5 py-3 text-lg" onClick={() => send({ t: "ready" })}>
            Додати ще
          </button>
        )}
      </Center>
    );
  return (
    <FitColumn>
      <PhotoPinForm
        key={n}
        face={f.emoji}
        color={f.color}
        busy={waiting}
        action={`Додати (${n + 1} з ${WHERE.photosEach})`}
        onDone={(p) => {
          setSent(n + 1);
          send({ t: "photo", img: p.base64, at: p.at, text: p.text });
        }}
      />
      <button data-testid="where-ready" className="btn-sm bg-night-2 py-2.5 text-base" onClick={() => send({ t: "ready" })}>
        {n ? "У мене все" : "Без моїх фото"}
      </button>
    </FitColumn>
  );
}

const PRAISE = (km: number, scale: number) => {
  const r = km / scale;
  if (km === 0) return "Просто в ціль";
  if (r < 0.1) return "Підозріло точно";
  if (r < 0.5) return "Майже місцевий рівень";
  if (r < 1.2) return "Напрямок правильний. Майже";
  if (r < 3) return "Далекувато, але тепло";
  return "Планета та сама — вже добре";
};

function Result({ g, meId, truth, room }: { g: WherePublic; meId: string; truth: boolean; room: Room }) {
  const r = g.reveal!;
  useEffect(() => {
    if (truth) buzz([30, 40, 80]);
  }, [truth]);
  if (!truth) return <Watch room={room} emoji="🥁" title="Мітки падають" text="Дивись на екран" />;
  const i = r.marks.findIndex((m) => m.id === meId);
  const m = r.marks[i];
  const fade = g.map === "world" ? 2000 : g.map === "ukraine" ? 170 : 1.5;
  const points = m?.points ?? (r.guide?.id === meId ? r.guide.points : r.author?.id === meId ? r.author.points : 0);
  const title = m ? (m.km === 0 ? "0 км" : whereDistance(m.km)) : r.guide?.id === meId ? (r.guide.fooled.length ? `Заблукало: ${r.guide.fooled.length}` : r.guide.points ? "Чесний гід" : "Ніхто не повірив") : r.author?.id === meId ? (points ? "Впізнали!" : "Не впізнав ніхто") : "Мітки немає";
  return (
    <Center>
      <div className="text-7xl">{i === 0 ? "🎯" : r.guide?.id === meId ? "🧳" : r.author?.id === meId ? "📸" : m ? "📍" : "💤"}</div>
      <h2 className="font-display text-5xl leading-tight font-black" data-testid="where-km">
        {title}
      </h2>
      {m && <p className="text-xl font-bold text-cream/75">{PRAISE(m.km, fade)}</p>}
      <p className={`font-display text-4xl font-black ${points < 0 ? "text-buoy" : "text-sun"}`}>
        {points > 0 ? "+" : ""}
        {points.toLocaleString("uk")}
      </p>
      {m && (
        <p className="text-lg font-bold text-cream/70">
          Місце {i + 1} з {r.marks.length}
          {m.dare === "win" && " · ва-банк зіграв"}
          {m.dare === "lose" && " · ва-банк згорів"}
        </p>
      )}
      <p className="mt-2 max-w-[28ch] text-base font-bold text-cream/60">
        {r.name}
        {r.place && `, ${r.place}`}
      </p>
    </Center>
  );
}
