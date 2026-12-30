import { useEffect, useLayoutEffect, useRef } from "react";
import { motion } from "framer-motion";
import { GameMsg, Msg } from "@vechirka/shared";
import type { Room } from "@colyseus/sdk";
import type { PlayerView } from "../lib/types";
import { Avatar } from "../components/Avatar";
import { Odometer } from "../components/Odometer";
import { celebrate, burst } from "../lib/confetti";
import { sfx, buzz } from "../lib/sfx";
import { once } from "../lib/once";
import { speak } from "../lib/speech";
import { useStrict } from "../lib/theme";

export interface Award {
  id: string;
  emoji: string;
  title: string;
  playerId: string;
  text: string;
}

/** Командна гра: перемагає команда, тож і на подіумі стоять гуртом */
export interface FinalTeam {
  title: string;
  color: string;
  ids: string[];
  score: number;
}

function ranked(players: PlayerView[]) {
  return [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
}

/** Місце з урахуванням нічиїх */
export function placeOf(players: PlayerView[], id: string): number {
  const me = players.find((p) => p.id === id);
  if (!me) return 0;
  return players.filter((p) => p.score > me.score).length + 1;
}

const AWARD_COLORS = ["var(--color-pink)", "var(--color-mint)", "var(--color-sky)", "var(--color-tangerine)"];

/** «Оля», «Оля і Петро», «Оля, Петро і Марта» */
function joinNames(names: string[]) {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} і ${names[names.length - 1]}`;
}

/** Нижній відступ сторінки ведучого, px */
const PAGE_BOTTOM = 32;

/**
 * Екран ТВ гортати нікому, тож фінал має влізти цілком: якщо вищий за вікно — рівномірно зменшуємо,
 * а на великому екрані, навпаки, збільшуємо — щоб читалося з дивана.
 * Міряємо обгортку (у неї немає zoom), масштабуємо вміст.
 */
function useFitHeight(key: string) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const b = box.current;
      const c = content.current;
      if (!b || !c) return;
      c.style.zoom = "1";
      c.style.minHeight = "0";
      if (window.innerWidth < 1024) return;
      // offsetTop, а не getBoundingClientRect: екран у цю мить ще в'їжджає з трансформацією
      let top = 0;
      for (let e: HTMLElement | null = b; e; e = e.offsetParent as HTMLElement | null) top += e.offsetTop;
      const room = window.innerHeight - top - PAGE_BOTTOM;
      let k = Math.max(1, Math.min(2.5, Math.floor((window.innerWidth / 1280) * 50) / 50));
      c.style.zoom = String(k);
      while (k > 0.5 && b.offsetHeight > room) c.style.zoom = String((k = Math.round((k - 0.02) * 100) / 100));
      c.style.minHeight = `${Math.floor(room / k)}px`;
    };
    fit();
    let alive = true;
    void document.fonts?.ready.then(() => alive && fit());
    window.addEventListener("resize", fit);
    return () => {
      alive = false;
      window.removeEventListener("resize", fit);
    };
  }, [key]);
  return { box, content };
}

/** Сходинка подіуму — за місцем: при нічиїй переможці стоять нарівно */
const STEPS = [
  { height: "h-40", color: "var(--color-sun)" },
  { height: "h-28", color: "#d9d9d9" },
  { height: "h-20", color: "#d48806" },
];

/** Фінальний екран на ТВ: подіум ліворуч, нагороди праворуч, салют усюди */
export function FinalHost({ players, room, awards = [], teams }: { players: PlayerView[]; room: Room; awards?: Award[]; teams?: FinalTeam[] }) {
  const strict = useStrict();
  const list = ranked(players);
  const podium = [list[1], list[0], list[2]];
  const top = teams ? Math.max(...teams.map((t) => t.score)) : 0;
  const best = teams?.filter((t) => t.score === top) ?? [];
  const inTeam = (id: string) => !!teams?.some((t) => t.ids.includes(id));
  const rest = teams ? list.filter((p) => !inTeam(p.id)) : list.slice(3);
  const winners = list.filter((p) => placeOf(players, p.id) === 1);
  const lead = teams ? (best.length > 1 ? "Нічия! Перемагають" : "Перемагає команда") : winners.length > 1 ? "Нічия! Перемагають" : "Перемагає";
  const title = teams ? joinNames(best.map((t) => `«${t.title}»`)) : winners.length > 2 && winners.length === list.length ? "усі" : joinNames(winners.map((w) => w.name));
  const prizes = awards.flatMap((a) => {
    const p = players.find((x) => x.id === a.playerId);
    return p ? [{ ...a, p }] : [];
  });
  const { box, content } = useFitHeight(`${list.map((p) => p.name).join()}|${prizes.length}|${winners.length}|${strict}`);

  useEffect(() => {
    once(`final-${list.map((p) => p.score).join("-")}`, () => {
      sfx.victory();
      setTimeout(() => celebrate(3000), 1300);
      const said = prizes.map((a) => `Нагорода «${a.title}» — ${a.p.name}.`).join(" ");
      setTimeout(() => speak(`${lead}… ${title}! ${said}`, { mood: "final" }), 1300);
    });
  }, [list]);

  return (
    <div className="flex-1">
      <div ref={box}>
        <div ref={content} className="flex flex-col items-center gap-4">
          <motion.h1
            initial={{ scale: 0, rotate: -15 }}
            animate={{ scale: 1, rotate: strict || title.length > 24 ? 0 : title.length > 8 ? -1 : -2 }}
            transition={{ delay: 1.3, type: "spring", damping: 9 }}
            className={`font-display text-outline text-center font-black text-balance ${title.length > 48 ? "text-3xl" : title.length > 24 ? "text-4xl" : "text-5xl"}`}
          >
            🏆 {lead} <span className="text-sun">{title}</span>!
          </motion.h1>

          <div className={`my-auto flex w-full flex-col items-center justify-center gap-6 ${prizes.length ? "lg:flex-row lg:gap-10" : ""}`}>
            <div className="flex shrink-0 items-end gap-4">
              {teams?.map((t, i) => (
                <motion.div key={t.title} initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: t.score === top ? 1.1 : 0.4, type: "spring", damping: 12 }} className="flex w-64 flex-col items-center gap-2" data-testid="final-team">
                  <div className="flex flex-wrap justify-center gap-1">
                    {t.ids.map((id, k) => {
                      const p = players.find((x) => x.id === id);
                      return p && <Avatar key={id} avatar={p.avatar} size={t.ids.length > 3 ? 60 : 72} bob={t.score === top} seed={i * 5 + k} />;
                    })}
                  </div>
                  <div className="line-clamp-2 text-center text-lg leading-tight font-bold">{t.ids.map((id) => players.find((x) => x.id === id)?.name).filter(Boolean).join(", ")}</div>
                  <div className="sticker-sm font-display bg-night-2 px-3 text-xl font-black text-sun">
                    <Odometer from={0} value={t.score} delay={1.4} />
                  </div>
                  <div className={`${STEPS[t.score === top ? 0 : 1].height} sticker font-display flex w-full items-start justify-center rounded-b-none pt-3 text-3xl font-black text-ink`} style={{ background: t.color }}>
                    {t.title}
                  </div>
                </motion.div>
              ))}
              {!teams && podium.map((p, i) => {
                if (!p) return null;
                const place = placeOf(players, p.id);
                const step = STEPS[place - 1];
                return (
                  <motion.div
                    key={p.id}
                    initial={{ y: 120, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: [0.5, 1.1, 0.1][i], type: "spring", damping: 12 }}
                    className="flex w-44 flex-col items-center gap-2"
                  >
                    {place === 1 && <span className="animate-bob text-4xl">👑</span>}
                    <Avatar avatar={p.avatar} size={place === 1 ? 96 : 76} bob seed={i} />
                    <div className={`font-display max-w-full truncate leading-8 font-black ${p.name.length > 13 ? "text-sm" : p.name.length > 9 ? "text-lg" : "text-2xl"}`}>{p.name}</div>
                    <div className="sticker-sm font-display bg-night-2 px-3 text-xl font-black text-sun">
                      <Odometer from={0} value={p.score} delay={[0.5, 1.1, 0.1][i] + 0.35} />
                    </div>
                    <div
                      className={`${step.height} sticker font-display flex w-full items-start justify-center rounded-b-none pt-3 text-6xl font-black text-ink`}
                      style={{ background: step.color }}
                    >
                      {place}
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {(prizes.length > 0 || rest.length > 0) && (
              <div className={`flex min-w-0 flex-col gap-5 ${prizes.length > 3 ? "lg:max-w-3xl lg:flex-1" : "lg:max-w-lg"}`}>
                {prizes.length > 0 && (
                  <div className={`grid gap-4 ${prizes.length > 3 ? "grid-cols-2" : "grid-cols-1"}`} data-testid="final-awards">
                    {prizes.map((a, i) => (
                      <motion.div
                        key={a.id}
                        initial={{ scale: 0, rotate: 20 }}
                        animate={{ scale: 1, rotate: strict ? 0 : i % 2 ? 1 : -1 }}
                        transition={{ delay: 2 + i * 0.4, type: "spring", damping: 10 }}
                        className="sticker award flex items-center gap-3 px-4 py-3 text-ink"
                        style={{ backgroundColor: AWARD_COLORS[i % AWARD_COLORS.length] }}
                      >
                        <span className="text-4xl">{a.emoji}</span>
                        <div className="min-w-0 flex-1 text-left">
                          <div className="font-display text-lg leading-tight font-black">{a.title}</div>
                          <div className="mt-1 flex items-center gap-2">
                            <Avatar avatar={a.p.avatar} size={30} />
                            <span className="min-w-0 truncate text-base font-black">{a.p.name}</span>
                          </div>
                          <div className="mt-0.5 text-sm leading-snug font-bold opacity-80">{a.text}</div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
                {rest.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-x-3 gap-y-2 text-lg font-bold text-cream/70">
                    {rest.map((p) => (
                      <span key={p.id} className="sticker-sm bg-night-2 px-3 py-1">
                        {placeOf(players, p.id)}. {p.name} — {p.score.toLocaleString("uk")}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex gap-5 pt-1">
            <button className="btn-primary font-display px-10 text-2xl" onClick={() => room.send(GameMsg.PlayAgain)}>
              🔁 Ще раз!
            </button>
            <button className="btn-secondary font-display px-10 text-2xl" onClick={() => room.send(GameMsg.BackToLobby)}>
              🎲 Інша гра
            </button>
            <button
              className="btn-secondary font-display px-8 text-2xl"
              data-testid="final-evening"
              onClick={() => {
                room.send(GameMsg.BackToLobby);
                room.send(Msg.ShowEvening, true);
              }}
            >
              🏆 Підсумки вечора
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Фінал на телефоні */
export function FinalPlayer({ players, me, room, awards = [], teams }: { players: PlayerView[]; me: PlayerView; room: Room; awards?: Award[]; teams?: FinalTeam[] }) {
  const team = teams?.find((t) => t.ids.includes(me.id));
  const place = team ? teams!.filter((t) => t.score > team.score).length + 1 : placeOf(players, me.id);
  const emoji = place === 1 ? "🏆" : place === 2 ? "🥈" : place === 3 ? "🥉" : "🎈";
  const line = team ? `Команда «${team.title}»` :
    place === 1 ? "Ти — легенда вечірки!" : place <= 3 ? "Майже! Ще трохи — і корона твоя" : "Головне — участь… ну і реванш 😏";
  const mine = awards.filter((a) => a.playerId === me.id);

  useEffect(() => {
    once(`final-phone-${me.score}`, () => {
      buzz(place === 1 ? [80, 60, 80, 60, 200] : 60);
      if (place === 1) burst({ y: 0.4, power: 0.8 });
    });
  }, [place, me.score]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <motion.div initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 8 }} className="text-8xl">
        {emoji}
      </motion.div>
      <div className="font-display text-outline text-4xl font-black">{place} місце</div>
      <div className="sticker-sm font-display bg-sun px-4 py-1 text-xl font-black text-ink">
        <Odometer from={0} value={me.score} delay={0.35} /> балів
      </div>
      <p className="font-bold text-cream/70">{line}</p>
      {mine.map((a) => (
        <div key={a.id} className="sticker flex -rotate-1 items-center gap-3 bg-pink px-4 py-2 text-ink">
          <span className="text-3xl">{a.emoji}</span>
          <div className="text-left">
            <div className="font-display font-black">{a.title}</div>
            <div className="text-sm font-bold">{a.text}</div>
          </div>
        </div>
      ))}
      {me.isVip ? (
        <div className="mt-4 flex w-full flex-col gap-3">
          <button className="btn-primary font-display w-full" onClick={() => room.send(GameMsg.PlayAgain)}>
            🔁 Ще раз!
          </button>
          <button className="btn-secondary font-display w-full" onClick={() => room.send(GameMsg.BackToLobby)}>
            🎲 Інша гра
          </button>
        </div>
      ) : (
        <p className="mt-4 text-cream/60">VIP вирішує, що далі 👑</p>
      )}
    </div>
  );
}
