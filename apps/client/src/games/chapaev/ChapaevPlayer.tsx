import { useEffect, useRef, useState } from "react";
import type { Room } from "@colyseus/sdk";
import {
  BOARD,
  CHAPAEV_KINDS,
  CHAPAEV_PICKUPS,
  GameMsg,
  chapaevCannon,
  chapaevSeatOf,
  type ChapaevDisc,
  type ChapaevPublic,
  type ChapaevSeat,
} from "@vechirka/shared";
import { useGamePublic, useCountdown } from "../../lib/useGame";
import type { PlayerView } from "../../lib/types";
import { buzz } from "../../lib/sfx";
import { useWakeLock } from "../../lib/useWakeLock";
import { AimPad, type PadAim } from "../AimPad";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { DiscIcon, Sketch, seatColor, seatName } from "./Board";
import { paintCannon } from "./paint";

export function ChapaevPlayer({ room, state, players, me }: PlayerGameProps) {
  const g = useGamePublic<ChapaevPublic>(state);
  useWakeLock();
  const seat = g ? chapaevSeatOf(g.seats, me.id) : undefined;
  const locked = !!g?.ready.includes(me.id);
  const canShoot = !!seat && g?.phase === "aim" && !locked && (g.turn ? g.turn === me.id : true);
  // Вібрація: пора цілитись; і ще одна — коли твою шашку збито
  const key = canShoot ? `${g!.round?.number}-${g!.shot}-${g!.ring}-${g!.bonus}` : "";
  useEffect(() => {
    if (key) buzz([40, 60, 40]);
  }, [key]);
  const left = seat?.discs ?? 0;
  const was = useRef(left);
  useEffect(() => {
    if (left < was.current) buzz([160, 50, 160]);
    was.current = left;
  }, [left]);

  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (g.phase === "intro")
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <DiscIcon size={150} color={seatColor(seat)} kind={g.mode === "classic" ? "plain" : "captain"} />
        <h2 className="font-display text-4xl font-black">До зброї!</h2>
        <p className="max-w-[30ch] text-lg leading-snug font-bold text-cream/75">Дошка — на великому екрані, а тут твоя рогатка. Обери шашку, відтягни від центру назад і бий.</p>
      </div>
    );
  if (!seat) return <Watch room={room} emoji="♟️" title="Дивись на екран" text="Шашки вже роздано — наступна гра твоя!" />;

  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      <Banner g={g} me={me} seat={seat} byId={byId} canShoot={canShoot} locked={locked} />
      {g.phase === "roundEnd" ? <RoundResult g={g} seat={seat} byId={byId} /> : <Controller key={g.round?.number} room={room} g={g} me={me} seat={seat} canShoot={canShoot} locked={locked} />}
    </div>
  );
}

function Banner({ g, me, seat, byId, canShoot, locked }: { g: ChapaevPublic; me: PlayerView; seat: ChapaevSeat; byId: Map<string, PlayerView>; canShoot: boolean; locked: boolean }) {
  const { seconds } = useCountdown(g.phase === "aim" ? g.timer : null, g.serverNow);
  const turn = byId.get(g.turn ?? "")?.name ?? "";
  let text = "Дивись на великий екран";
  let cls = "bg-night-2 text-cream";
  if (g.phase === "roundIntro") {
    text = g.turn ? (g.turn === me.id ? "Починаєш ти!" : `Починає ${turn}`) : "Знайди свої шашки на екрані";
  } else if (g.phase === "aim") {
    if (canShoot) {
      text = `${g.cracked ? "Край падає! Тікай" : g.bonus ? "Друге дихання: ще удар" : g.turn ? "Твій хід" : "Цілься"} · ${seconds} с`;
      cls = g.cracked ? "bg-buoy text-white" : "bg-sun text-[#1d120a]";
    } else text = locked ? "Заряджено! Чекаємо решту" : `Б'є ${turn}`;
  } else if (g.phase === "rolling") text = "Вогонь! Дивись на екран";
  else if (g.phase === "crumble") {
    const hit = g.crumbled.includes(me.id);
    text = hit ? "Твої шашки впали разом із краєм" : "Край обсипався";
    if (hit) cls = "bg-buoy text-white";
  } else if (g.phase === "result" && g.last) {
    const r = g.last.rows.find((x) => x.id === me.id);
    const got = g.last.taken.find((t) => t.id === me.id);
    if (g.last.eliminated.includes(seat.id)) {
      text = g.mode === "all" ? "Вибито! Зате тепер є гармата" : "Твої шашки вибито";
      cls = "bg-buoy text-white";
    } else if (r?.knocked) {
      text = `Збито: ${r.knocked} · +${r.points}`;
      cls = "bg-mint text-[#120a1f]";
    } else if (got) {
      text = `Знахідка: ${CHAPAEV_PICKUPS[got.kind].title.toLowerCase()}!`;
      cls = "bg-mint text-[#120a1f]";
    } else if (r) text = r.lost ? "Своя ж шашка в ямі. Буває" : "Мимо";
    else text = g.last.by ? `${byId.get(g.last.by)?.name}: ${g.last.knocked ? "є влучання" : "мимо"}` : "Без пострілу цього разу";
  } else if (g.phase === "roundEnd") {
    const w = g.seats.find((s) => s.id === g.roundWinner);
    const hero = g.seats.find((s) => s.id === g.champion?.id);
    if (g.champion) text = g.champion.id === seat.id ? `Війну виграно! +${g.champion.bonus}` : `Війну виграє ${seatName(hero, byId)}`;
    else text = w === seat ? "Раунд твій!" : w ? `Раунд забирає ${seatName(w, byId)}` : "Нічия";
    if ((hero ?? w) === seat) cls = "bg-sun text-[#1d120a]";
  }
  return (
    <div className={`sticker-sm px-4 py-2 text-center font-display text-lg leading-tight font-black ${cls}`} data-testid="banner">
      {text}
    </div>
  );
}

function RoundResult({ g, seat, byId }: { g: ChapaevPublic; seat: ChapaevSeat; byId: Map<string, PlayerView> }) {
  const won = (g.champion?.id ?? g.roundWinner) === seat.id;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <DiscIcon size={140} color={seatColor(seat)} kind={won ? "captain" : "plain"} />
      <div className="font-display text-5xl font-black text-sun">{g.mode === "classic" ? classicScore(g, seat) : `${seat.place} місце`}</div>
      <p className="max-w-[28ch] text-lg leading-snug font-bold text-cream/75">{g.mode === "classic" ? classicMood(g, won) : won ? "Дошка твоя. Ненадовго" : seat.discs ? "Дехто вцілів, та цього замало" : `Реванш уже близько. Придивись до гравця ${byId.get(g.roundWinner ?? "")?.name ?? "навпроти"}`}</p>
    </div>
  );
}

const classicScore = (g: ChapaevPublic, seat: ChapaevSeat) => {
  const mine = g.wins[seat.id] ?? 0;
  const foe = g.seats.find((s) => s.id !== seat.id);
  return g.seats.length === 2 ? `${mine} : ${g.wins[foe!.id] ?? 0}` : `Перемог: ${mine} з ${g.round!.goal}`;
};
const classicMood = (g: ChapaevPublic, won: boolean) => {
  if (g.champion) return won ? "Дворова слава твоя. Шашки можна складати в коробку" : "Війну програно. Зате є кому винести шахівницю";
  if (won) return "Твій ряд наступає: далі стоїш ближче";
  return g.roundWinner && g.seats.length === 2 ? "Наступний раунд починає твій бік. Нагода відігратись" : "Попереду ще раунд. Нагода відігратись";
};

/** Напрям на найближчу чужу шашку — з нього починається приціл */
function towardFoe(g: ChapaevPublic, me: string, from: { x: number; y: number }): PadAim {
  const c = BOARD.size / 2;
  let to = { x: c, y: c };
  let best = Infinity;
  for (const d of g.discs) {
    const dist = Math.hypot(d.x - from.x, d.y - from.y);
    if (d.alive && d.owner !== me && dist < best) [best, to] = [dist, d];
  }
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { dx: (to.x - from.x) / len, dy: (to.y - from.y) / len, power: 0 };
}

/** «Класика»: скільки ударів до мого (вибулих минають) */
function untilTurn(g: ChapaevPublic, me: string) {
  if (g.mode !== "classic") return "Скоро твоя черга. А поки — став на удар";
  const at = (id: string | null) => g.seats.findIndex((s) => s.id === id);
  let n = 0;
  for (let i = at(g.turn); i !== at(me); i = (i + 1) % g.seats.length) if (g.seats[i].discs) n++;
  return n <= 1 ? "Наступний удар — твій. Придивись, кого бити" : `До твого ходу ударів: ${n}`;
}

/**
 * Пульт: поля на телефоні немає, дивимося на ТВ. Обери шашку за номером (на ТВ ті самі номери)
 * і цілься: вгору на телефоні = вгору на ТВ. Вибулі так само наводять гармату.
 */
function Controller({ room, g, me, seat, canShoot, locked }: { room: Room; g: ChapaevPublic; me: PlayerView; seat: ChapaevSeat; canShoot: boolean; locked: boolean }) {
  const discs = g.discs.filter((d) => d.owner === seat.id);
  const alive = discs.filter((d) => d.alive);
  const [sel, setSel] = useState<number | null>(null);
  const chosen: ChapaevDisc | undefined = alive.find((d) => d.id === sel) ?? alive[0];
  const cannon = !seat.discs;
  const color = seatColor(seat);
  const turnKey = `${g.shot}-${g.ring}-${canShoot || locked}`;

  const send = (t: "aim" | "shoot", disc: number, a: PadAim) => room.send(GameMsg.Action, { t, disc, dx: a.dx, dy: a.dy, power: a.power });
  // «По черзі»: одразу показуємо на ТВ вибрану шашку
  useEffect(() => {
    if (canShoot && g.turn && chosen) send("aim", chosen.id, towardFoe(g, seat.id, chosen));
  }, [turnKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (cannon && g.mode !== "all")
    return <div className="flex flex-1 items-center justify-center text-center text-xl font-black text-cream/70">Лишається вболівати й робити ставки</div>;

  const pick = (d: ChapaevDisc) => {
    setSel(d.id);
    buzz(15);
    if (canShoot) send("aim", d.id, towardFoe(g, seat.id, d));
  };
  const about = g.mode !== "classic" && chosen && (chosen.bomb ? CHAPAEV_KINDS.bomb : chosen.armor ? CHAPAEV_KINDS.armor : CHAPAEV_KINDS[chosen.kind]);
  const from = cannon ? chapaevCannon(seat.home, g.ring) : chosen;
  const disc = cannon ? -1 : (chosen?.id ?? -1);
  return (
    <div className="flex flex-1 flex-col items-center gap-2.5" data-player={me.id}>
      {cannon ? (
        <div className="flex w-full max-w-[340px] items-center gap-3">
          <Sketch w={92} h={76} paint={(q) => (q.scale(0.8, 0.8), paintCannon(q, 54, 46, -0.35, color, 1))} />
          <p className="flex-1 text-base leading-snug font-bold text-cream/80">Гармата стоїть з твого краю дошки. Кожна збита — ще й з надбавкою</p>
        </div>
      ) : (
        <div className="w-full max-w-[340px]">
          <div className={`grid gap-1.5 ${discs.length > 6 ? "grid-cols-8" : discs.length > 5 ? "grid-cols-6" : "grid-cols-5"}`}>
            {discs.map((d, i) => (
              <button
                key={d.id}
                disabled={!d.alive || !canShoot}
                onClick={() => pick(d)}
                data-disc-btn={d.id}
                aria-label={`Шашка ${i + 1}`}
                className={`flex aspect-square items-center justify-center rounded-xl border-[3px] transition ${!d.alive ? "border-transparent opacity-25 grayscale" : chosen?.id === d.id ? "border-cream bg-night-3" : "border-transparent"}`}
              >
                <DiscIcon size={discs.length > 6 ? 36 : 46} color={color} kind={d.kind} armor={d.armor} bomb={d.bomb} label={String(i + 1)} />
              </button>
            ))}
          </div>
          {about && (
            <div className="mt-1 truncate text-center text-sm font-bold text-cream/75">
              <b className="text-cream">{about.title}</b> · {about.text}
            </div>
          )}
        </div>
      )}
      {/* Компанією по черзі: поки б'є інший, пульт поступається місцем ставкам */}
      {g.turn && g.turn !== me.id && g.seats.length > 2 ? (
        <p className="py-3 text-center text-xl leading-snug font-black text-cream/75" data-testid="wait-turn">
          {untilTurn(g, me.id)}
        </p>
      ) : from && (
        <AimPad
          color={color}
          resetKey={`${turnKey}-${disc}`}
          initial={towardFoe(g, seat.id, from)}
          enabled={canShoot}
          compact
          action={cannon ? "Вогонь!" : "Удар!"}
          onAim={(a) => send("aim", disc, a)}
          onShoot={(a) => send("shoot", disc, a)}
        />
      )}
    </div>
  );
}
