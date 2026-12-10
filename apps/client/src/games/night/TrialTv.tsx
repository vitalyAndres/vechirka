/** Випробування на ТВ: що бачить уся компанія */
import { motion } from "framer-motion";
import {
  NIGHT_KEY_EMOJI,
  NIGHT_PATHS,
  NIGHT_SPIDER_GRID,
  nightBroomX,
  type NightPublic,
  type NightTrialPublic,
} from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { useFrame, useServerClock } from "../quiz/clock";

type ById = Map<string, PlayerView>;

export function TrialStage({ g, byId }: { g: NightPublic; byId: ById }) {
  const t = g.trial!;
  const now = useServerClock(g.serverNow);
  const live = ["mirror", "broom", "keys", "candle", "cats", "spiders"].includes(t.kind);
  useFrame(live && g.phase === "trial");
  const showing = now() < t.inputAt;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6">
      <Body t={t} g={g} byId={byId} now={now()} showing={showing} />
    </div>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="font-display text-outline text-center text-4xl font-black text-sun">{children}</p>;
}

function Body({ t, g, byId, now, showing }: { t: NightTrialPublic; g: NightPublic; byId: ById; now: number; showing: boolean }) {
  switch (t.kind) {
    case "candle":
      return (
        <>
          <Candle lit={false} size={220} />
          <Hint>Свічку задуто! Рахуйте подумки до 7…</Hint>
          <p className="text-2xl font-bold text-cream/70">…і тисніть «Задути» на телефоні</p>
        </>
      );
    case "chest":
      return (
        <>
          <div className="flex flex-wrap justify-center gap-4">
            {Array.from({ length: t.max ?? 5 }, (_, i) => (
              <motion.div
                key={i}
                initial={{ y: 30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: i * 0.06 }}
                className="sticker flex h-32 w-28 flex-col items-center justify-center bg-[#6b3a1f]"
              >
                <span className="text-5xl">🧰</span>
                <span className="font-display text-4xl font-black text-sun">{i + 1}</span>
              </motion.div>
            ))}
          </div>
          <Hint>Оберіть скриню, яку не обере ніхто інший</Hint>
          <p className="text-2xl font-bold text-cream/70">Гапка теж уже щось задумала 😏</p>
        </>
      );
    case "mirror": {
      const step = 900;
      const start = t.inputAt - (t.seq?.length ?? 5) * step - step;
      const idx = Math.floor((now - start - step) / step);
      const sym = showing && t.seq && idx >= 0 && idx < t.seq.length ? t.seq[idx] : null;
      return (
        <>
          <Mirror>
            {showing ? (
              <motion.span key={idx} initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-[10rem]">
                {sym ?? "👁️"}
              </motion.span>
            ) : (
              <span className="text-8xl opacity-40">🌫️</span>
            )}
          </Mirror>
          <div className="flex gap-3">
            {Array.from({ length: t.seq?.length ?? 5 }, (_, i) => (
              <span key={i} className={`h-5 w-5 rounded-full border-2 border-ink ${showing && i <= idx ? "bg-sun" : "bg-night-3"}`} />
            ))}
          </div>
          <Hint>{showing ? "Запам'ятовуйте!" : "Повторіть символи на телефоні"}</Hint>
        </>
      );
    }
    case "fortune":
      return (
        <>
          <div className="text-9xl">🔮</div>
          <div className="card max-w-5xl bg-[#3a1d5c] text-center">
            <p className="font-display text-5xl leading-tight font-black">{t.question?.text}</p>
            {t.question?.unit && <p className="mt-3 text-2xl font-bold text-cream/60">Відповідь у: {t.question.unit}</p>}
          </div>
          <Hint>Назвіть число на телефоні</Hint>
        </>
      );
    case "court":
      return (
        <>
          <div className="text-9xl">🐈‍⬛</div>
          <div className="flex flex-wrap justify-center gap-6">
            {g.victims.map((id) => (
              <Who key={id} id={id} byId={byId} />
            ))}
          </div>
          <Hint>{g.victims.length === 1 ? "Помилувати чи віддати коту?" : "Кого віддати коту на вечерю?"}</Hint>
          <p className="text-2xl font-bold text-cream/70">Голосують: {(t.voters ?? []).map((id) => byId.get(id)?.name).join(", ")}</p>
        </>
      );
    case "cats":
      return (
        <>
          {showing && t.scene ? (
            <Scene cells={t.scene} />
          ) : (
            <div className="flex h-[52vh] w-[min(80vw,900px)] items-center justify-center rounded-3xl border-[3px] border-ink bg-black text-8xl">🌑</div>
          )}
          <Hint>{showing ? "Рахуйте чорних котів!" : "Скільки було котів? Відповідайте на телефоні"}</Hint>
        </>
      );
    case "spin": {
      const counts = t.counts ?? {};
      const max = Math.max(30, ...Object.values(counts));
      return (
        <>
          <motion.div animate={{ rotate: showing ? 0 : 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} className="text-9xl">
            🧶
          </motion.div>
          {showing ? (
            <Hint>Приготуйтеся… Тиснути треба часто-часто!</Hint>
          ) : (
            <div className="flex w-full max-w-4xl flex-col gap-3">
              {g.victims.map((id) => (
                <div key={id} className="flex items-center gap-3">
                  <Avatar avatar={byId.get(id)?.avatar ?? 0} size={52} />
                  <span className="font-display w-40 truncate text-2xl font-black">{byId.get(id)?.name}</span>
                  <div className="h-8 flex-1 overflow-hidden rounded-full border-[3px] border-ink bg-night-3">
                    <motion.div className="h-full bg-sun" animate={{ width: `${((counts[id] ?? 0) / max) * 100}%` }} />
                  </div>
                  <span className="font-display w-16 text-right text-3xl font-black">{counts[id] ?? 0}</span>
                </div>
              ))}
            </div>
          )}
        </>
      );
    }
    case "broom":
      return (
        <>
          <Roof broom={t.broom!} now={now} />
          <Hint>{showing ? "Стежте за мітлою…" : "Тисніть «Скинути», коли мітла над димарем!"}</Hint>
        </>
      );
    case "backwards":
      return (
        <>
          <div className="sticker bg-cream px-12 py-6">
            <span className="font-display text-9xl font-black tracking-widest text-ink">{t.word}</span>
          </div>
          <Hint>Напишіть це слово задом наперед</Hint>
          <p className="text-2xl font-bold text-cream/70">
            Наприклад: КІТ → ТІК. Слово на телефоні не показуємо — дивіться сюди!
          </p>
        </>
      );
    case "paths":
      return (
        <>
          <div className="grid w-full max-w-5xl grid-cols-3 gap-6">
            {NIGHT_PATHS.map((p) => (
              <div key={p} className="sticker flex h-56 flex-col items-center justify-center gap-3 bg-[#1f3b2a]">
                <span className="text-7xl">{p.split(" ")[0]}</span>
                <span className="font-display text-3xl font-black">{p.split(" ")[1]} стежка</span>
              </div>
            ))}
          </div>
          <Hint>Оберіть стежку. Кіт перебіжить найлюднішу!</Hint>
          <p className="text-2xl font-bold text-cream/70">Гапка теж іде однією з них 🧹</p>
        </>
      );
    case "spiders":
      return (
        <>
          <Web cells={showing ? (t.spiders ?? []) : []} />
          <Hint>{showing ? "Запам'ятайте, де павуки!" : "Позначте павуків на телефоні"}</Hint>
        </>
      );
    case "keys": {
      const k = t.keys!;
      const round = Math.floor((now - k.at[0]) / k.window);
      const lit = !showing && round >= 0 && round < k.lit.length ? k.lit[round] : -1;
      return (
        <>
          <div className="grid grid-cols-3 gap-6">
            {NIGHT_KEY_EMOJI.map((e, i) => (
              <motion.div
                key={i}
                animate={{ scale: lit === i ? 1.15 : 1 }}
                className={`sticker flex h-36 w-36 items-center justify-center text-7xl transition-colors ${lit === i ? "bg-sun" : "bg-night-3 opacity-60"}`}
              >
                {e}
              </motion.div>
            ))}
          </div>
          <Hint>{showing ? "Приготуйтеся: ключі зараз засвітяться!" : `Ключ ${Math.min(round + 1, k.lit.length)}/${k.lit.length}: тисніть такий самий!`}</Hint>
        </>
      );
    }
  }
}

function Who({ id, byId }: { id: string; byId: ById }) {
  const p = byId.get(id);
  return (
    <div className="flex flex-col items-center gap-1">
      <Avatar avatar={p?.avatar ?? 0} size={84} />
      <span className="font-display text-2xl font-black">{p?.name}</span>
    </div>
  );
}

export function Candle({ lit, size = 120 }: { lit: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 60 120" width={size / 2} height={size} className="drop-shadow-[3px_4px_0_var(--color-ink)]">
      {lit ? (
        <g className="animate-flicker">
          <ellipse cx="30" cy="26" rx="13" ry="22" fill="#ffc53d" opacity="0.35" />
          <path d="M30 6 C40 22 40 34 30 40 C20 34 20 22 30 6 Z" fill="#ff9c3a" stroke="#0d0720" strokeWidth="2" />
          <path d="M30 18 C35 27 35 33 30 36 C25 33 25 27 30 18 Z" fill="#fff8ec" />
        </g>
      ) : (
        <path d="M30 38 C26 30 34 24 29 14 M33 36 C37 28 30 22 36 12" stroke="#b9b2c8" strokeWidth="3" fill="none" opacity="0.7" strokeLinecap="round" />
      )}
      <line x1="30" y1="40" x2="30" y2="46" stroke="#0d0720" strokeWidth="3" />
      <rect x="14" y="46" width="32" height="70" rx="5" fill="#fff8ec" stroke="#0d0720" strokeWidth="3" />
      <path d="M18 52 C18 62 22 62 22 70" stroke="#e8dcc6" strokeWidth="4" fill="none" />
    </svg>
  );
}

function Mirror({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-[48vh] w-[min(40vw,480px)] items-center justify-center rounded-[50%] border-[14px] border-[#8a5a2b] bg-gradient-to-b from-[#c8d6e5] to-[#5a6b85] shadow-[8px_10px_0_var(--color-ink)] outline-[3px] outline-ink">
      {children}
    </div>
  );
}

function Scene({ cells }: { cells: string[] }) {
  return (
    <div className="grid h-[52vh] w-[min(80vw,900px)] grid-cols-7 grid-rows-6 gap-1 rounded-3xl border-[3px] border-ink bg-[#3b2a55] p-3">
      {cells.map((c, i) => (
        <div key={i} className="flex items-center justify-center text-5xl" style={{ transform: `rotate(${((i * 37) % 30) - 15}deg)` }}>
          {c}
        </div>
      ))}
    </div>
  );
}

export function Web({ cells, hits }: { cells: number[]; hits?: number[] }) {
  const n = NIGHT_SPIDER_GRID;
  return (
    <div className="grid h-[50vh] w-[50vh] gap-2 rounded-3xl border-[3px] border-ink bg-[#241a36] p-3" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
      {Array.from({ length: n * n }, (_, i) => (
        <div
          key={i}
          className={`flex items-center justify-center rounded-xl border-2 border-cream/20 text-6xl ${hits?.includes(i) ? "bg-mint/40" : "bg-[radial-gradient(circle,#ffffff14_1px,transparent_2px)] bg-[length:14px_14px]"}`}
        >
          {cells.includes(i) ? "🕷️" : "🕸️"}
        </div>
      ))}
    </div>
  );
}

function Roof({ broom, now }: { broom: NonNullable<NightTrialPublic["broom"]>; now: number }) {
  const x = nightBroomX(broom, now);
  return (
    <div className="relative h-[50vh] w-[min(85vw,1100px)] overflow-hidden rounded-3xl border-[3px] border-ink bg-gradient-to-b from-[#0b1d3a] to-[#2a1a52]">
      <span className="absolute top-4 right-8 text-7xl">🌕</span>
      {/* Хата з димарем */}
      <div className="absolute bottom-0 h-[42%] w-full">
        <div className="absolute bottom-0 h-[55%] w-full border-t-[3px] border-ink bg-[#6b4a2b]" />
        <div className="absolute bottom-[55%] h-0 w-full border-x-[40vw] border-b-[18vh] border-x-transparent border-b-[#3d2a1a]" />
        <div className="absolute bottom-[50%] h-[75%] w-[5%] -translate-x-1/2 border-[3px] border-ink bg-[#8c3b2a]" style={{ left: `${broom.chimney * 100}%` }}>
          <motion.span className="absolute -top-14 left-1/2 -translate-x-1/2 text-4xl opacity-70" animate={{ y: [0, -10, 0], opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 2 }}>
            💨
          </motion.span>
        </div>
      </div>
      <div className="absolute top-[18%] -translate-x-1/2 text-8xl" style={{ left: `${x * 100}%`, transform: `translateX(-50%) scaleX(${Math.cos((2 * Math.PI * (now - broom.startAt)) / broom.period) > 0 ? -1 : 1})` }}>
        🧹
      </div>
    </div>
  );
}
