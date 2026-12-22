/** Випробування на ТВ: що бачить уся компанія */
import { useEffect, useRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  NIGHT_HIDEOUTS,
  NIGHT_KEY_EMOJI,
  NIGHT_PATHS,
  NIGHT_SPIDER_GRID,
  nightBroomX,
  type NightPublic,
  type NightTrialPublic,
} from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";
import { sfx } from "../../lib/sfx";
import { useFrame, useServerClock } from "../quiz/clock";
import { Cat, Eyes, Face, Hideout, u } from "./art";

export type ById = Map<string, PlayerView>;

export function TrialStage({ g, byId, players }: { g: NightPublic; byId: ById; players: PlayerView[] }) {
  const t = g.trial!;
  const now = useServerClock(g.serverNow);
  useFrame(["mirror", "broom", "keys", "cats", "spiders", "hide"].includes(t.kind));
  const props = { t, g, byId, players, now: now(), showing: now() < t.inputAt };
  switch (t.kind) {
    case "hush":
      return <Hush {...props} />;
    case "hide":
      return <Hide {...props} />;
    default:
      return (
        <div className="nt-center">
          <Body {...props} />
        </div>
      );
  }
}

interface StageProps {
  t: NightTrialPublic;
  g: NightPublic;
  byId: ById;
  players: PlayerView[];
  now: number;
  showing: boolean;
}

const Say = ({ children }: { children: ReactNode }) => <p className="nt-h3">{children}</p>;
const Hint = ({ children }: { children: ReactNode }) => <p className="nt-s nt-dim">{children}</p>;

function Body({ t, g, byId, players, now, showing }: StageProps) {
  switch (t.kind) {
    case "candle":
      return (
        <>
          <div className="nt-h1 nt-dim">…</div>
          <Say>Рахуйте подумки. Рівно сім.</Say>
          <Hint>На телефоні лише одна кнопка. Годинника тут немає.</Hint>
        </>
      );
    case "chest":
      return (
        <>
          <div className="grid justify-center" style={{ gridTemplateColumns: `repeat(${Math.ceil((t.max ?? 6) / 2)}, auto)`, gap: u(2.4) }}>
            {Array.from({ length: t.max ?? 6 }, (_, i) => (
              <div key={i} className="nt-plank relative flex items-end justify-center" style={{ width: u(19), height: u(18), borderRadius: `${u(8)} ${u(8)} ${u(0.8)} ${u(0.8)}` }}>
                <span className="absolute inset-x-0" style={{ top: "42%", height: u(0.7), background: "#120c07" }} />
                <span className="absolute" style={{ top: "35%", width: u(3.4), height: u(4), background: "#a5834f", borderRadius: u(0.4) }} />
                <span className="nt-h3" style={{ color: "#e3c48b", paddingBottom: u(1) }}>
                  {i + 1}
                </span>
              </div>
            ))}
          </div>
          <Say>Оберіть скриню, яку не обере більше ніхто</Say>
        </>
      );
    case "mirror": {
      const step = 900;
      const n = t.seq?.length ?? 5;
      const idx = Math.floor((now - (t.inputAt - n * step)) / step);
      const sym = showing && t.seq && idx >= 0 && idx < n ? t.seq[idx] : null;
      return (
        <>
          <div className="relative flex items-center justify-center" style={{ width: u(42), height: u(50), borderRadius: "50%", border: `${u(2.2)} solid #5a412b`, background: "radial-gradient(ellipse at 35% 25%, #6f8a86, #22302f 60%, #0c1212)", boxShadow: `inset 0 0 ${u(8)} #000c` }}>
            {/* Рушник на дзеркалі */}
            <span className="absolute" style={{ left: u(-5), top: u(-3), width: u(9), height: u(40), background: "linear-gradient(180deg,#e9dfc8 72%,#a3271f 72% 76%,#e9dfc8 76% 80%,#a3271f 80% 84%,#e9dfc8 84%)", transform: "rotate(5deg)", opacity: 0.9 }} />
            {sym ? (
              <motion.span key={idx} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.18 }} style={{ fontSize: u(22), lineHeight: 1 }}>
                {sym}
              </motion.span>
            ) : (
              <svg viewBox="0 0 60 40" style={{ width: u(24) }} opacity={showing ? 0.9 : 0.3}>
                <Eyes x={30} y={20} s={1.2} />
              </svg>
            )}
          </div>
          <Say>{showing ? `Запам'ятовуйте: ${Math.max(0, Math.min(idx + 1, n))} з ${n}` : "Повторіть на телефоні в тому ж порядку"}</Say>
        </>
      );
    }
    case "fortune":
      return (
        <>
          <div className="nt-paper" style={{ padding: `${u(6)} ${u(9)}`, maxWidth: u(140) }}>
            <p className="nt-h2" style={{ fontSize: u(6.4) }}>{t.question?.text}</p>
            {t.question?.unit && <p className="nt-p nt-dim" style={{ marginTop: u(2) }}>Одиниця: {t.question.unit}</p>}
          </div>
          <Say>Назвіть число на телефоні</Say>
        </>
      );
    case "court": {
      const living = players.filter((p) => g.flames[p.id] > 0);
      return (
        <>
          <svg viewBox="0 0 220 74" style={{ width: u(78) }} aria-hidden>
            <path d="M20 74Q12 34 48 28L44 2L74 18Q110 10 146 18L176 2L172 28Q208 34 200 74z" fill="#020303" stroke="#2f3b38" strokeWidth="1.4" />
            <Eyes x={110} y={44} s={2.6} delay={2} />
          </svg>
          <Say>Кому погасити вогник?</Say>
          <div className="flex flex-wrap justify-center" style={{ gap: u(4) }}>
            {living.map((p) => (
              <Who key={p.id} p={p} />
            ))}
          </div>
        </>
      );
    }
    case "cats":
      return (
        <>
          <div className="grid grid-cols-7 grid-rows-6" style={{ width: u(118), height: u(56), padding: u(1.5), background: showing && t.scene ? "radial-gradient(ellipse, #6c5a37, #2a2417 75%)" : "#020303", border: `${u(0.6)} solid #2a1d13` }}>
            {showing &&
              t.scene?.map((c, i) => (
                <span key={i} className="flex items-center justify-center" style={{ fontSize: u(6), lineHeight: 1, transform: `rotate(${((i * 37) % 24) - 12}deg)` }}>
                  {c === "🐈‍⬛" ? <Cat style={{ width: u(8.6) }} /> : c}
                </span>
              ))}
          </div>
          <Say>{showing ? "Рахуйте чорних котів" : "Скільки їх було?"}</Say>
        </>
      );
    case "spin": {
      const counts = t.counts ?? {};
      const max = Math.max(30, ...Object.values(counts));
      return (
        <div className="flex items-center" style={{ gap: u(8) }}>
          <svg viewBox="-60 -60 120 120" className={showing ? "" : "animate-[spin_1.1s_linear_infinite]"} style={{ width: u(46) }} aria-hidden>
            <circle r="50" fill="none" stroke="#6a4f37" strokeWidth="8" />
            <circle r="9" fill="#a5834f" />
            {Array.from({ length: 8 }, (_, i) => (
              <path key={i} d="M0 9V47" stroke="#6a4f37" strokeWidth="4" transform={`rotate(${i * 45})`} />
            ))}
          </svg>
          <div className="flex flex-col text-left" style={{ gap: u(1.3), width: u(92) }}>
            <Say>{showing ? "Приготуйтеся. Тиснути часто" : "Крутіть!"}</Say>
            {players
              .filter((p) => p.connected)
              .map((p) => (
                <div key={p.id} className="flex items-center" style={{ gap: u(1.6) }}>
                  <Face p={p} size={5.4} ghost={!g.flames[p.id]} />
                  <span className="nt-s truncate" style={{ width: u(22) }}>
                    {p.name}
                  </span>
                  <span className="h-full flex-1" style={{ height: u(1.6), background: "#ffffff12" }}>
                    <span className="block h-full" style={{ width: `${((counts[p.id] ?? 0) / max) * 100}%`, background: "var(--wax)", transition: "width .25s linear" }} />
                  </span>
                  <span className="nt-p nt-flame text-right font-bold tabular-nums" style={{ width: u(8) }}>
                    {counts[p.id] ?? 0}
                  </span>
                </div>
              ))}
          </div>
        </div>
      );
    }
    case "broom": {
      const b = t.broom!;
      const x = nightBroomX(b, now);
      const back = Math.cos((2 * Math.PI * (now - b.startAt)) / b.period) < 0;
      return (
        <>
          <svg viewBox="0 0 1000 420" style={{ width: u(138), height: u(58) }} aria-hidden>
            <path d="M0 0H1000V420H0z" fill="#0d1a24" />
            <circle cx="850" cy="80" r="46" fill="#e6dcb6" />
            <path d="M0 420V330Q180 290 360 330T760 320T1000 334V420z" fill="#05090c" />
            <g transform={`translate(${b.chimney * 1000} 0)`}>
              <path d="M-27 330V226H27V330z" fill="#6e2a22" stroke="#0a0d0e" strokeWidth="4" />
              <path d="M-34 226H34V210H-34z" fill="#8c3b2f" stroke="#0a0d0e" strokeWidth="4" />
              <path className="nt-smoke" d="M0 200c-14 -20 14 -34 0 -60" stroke="#9fb0a8" strokeWidth="7" strokeLinecap="round" fill="none" />
            </g>
            <path d="M40 420L150 296H850L960 420z" fill="#2b2117" stroke="#0a0d0e" strokeWidth="5" />
            <path d="M180 320L120 400M300 320L260 400M420 320L400 400M560 320L570 400M700 320L740 400M820 320L880 400" stroke="#4a3826" strokeWidth="5" />
            <g transform={`translate(${x * 1000} 122) scale(${back ? -1 : 1} 1)`}>
              <path d="M-92 6L52 -8" stroke="#a5834f" strokeWidth="9" strokeLinecap="round" />
              <path d="M-92 6l-58 -18l10 18l-14 8l16 8l-6 14z" fill="#c9a263" />
              <path d="M-14 -2Q-18 -46 8 -54Q34 -46 26 -6z" fill="#050606" />
              <circle cx="12" cy="-62" r="15" fill="#7f1b15" />
              <path d="M26 -62l12 4l-12 5z" fill="#c9a980" />
            </g>
          </svg>
          <Say>{showing ? "Стежте за мітлою" : "Скидайте рівно над димарем!"}</Say>
        </>
      );
    }
    case "backwards":
      return (
        <>
          <div className="nt-paper" style={{ padding: `${u(5)} ${u(12)}` }}>
            <span className="nt-h1" style={{ letterSpacing: "0.12em", fontSize: u(15) }}>{t.word}</span>
          </div>
          <Say>Напишіть задом наперед</Say>
          <Hint>Кіт → тік. На телефоні слова немає, дивіться сюди.</Hint>
        </>
      );
    case "paths":
      return (
        <>
          <svg viewBox="0 0 900 340" style={{ width: u(132) }} aria-hidden>
            <circle cx="450" cy="70" r="42" fill="#e6dcb6" />
            <path d="M0 340V170Q225 110 450 150T900 160V340z" fill="#0b1311" />
            {[-1, 0, 1].map((k) => (
              <path key={k} d={`M${430 + k * 40} 340Q${440 + k * 120} 240 ${444 + k * 270} 160L${456 + k * 270} 160Q${470 + k * 130} 240 ${476 + k * 40} 340z`} fill="#8a7a55" opacity="0.75" />
            ))}
            {[60, 120, 300, 340, 560, 610, 790, 850].map((x, i) => (
              <path key={x} d={`M${x} ${190 + (i % 3) * 14}V${70 + (i % 4) * 16}M${x} ${120 + (i % 3) * 10}l-24 -26M${x} ${140 + (i % 3) * 8}l26 -30`} stroke="#050909" strokeWidth="9" strokeLinecap="round" />
            ))}
            <Eyes x={320} y={176} s={0.9} delay={1} />
            <Eyes x={704} y={186} s={0.7} delay={4} />
            {NIGHT_PATHS.map((p, i) => (
              <text key={p} x={180 + i * 270} y={i === 1 ? 262 : 232} textAnchor="middle" fontFamily="var(--serif)" fontWeight="900" fontSize="34" fill="#e9dfc8">
                {p}
              </text>
            ))}
          </svg>
          <Say>Кіт перебіжить найлюднішу</Say>
        </>
      );
    case "spiders": {
      const n = NIGHT_SPIDER_GRID;
      return (
        <>
          <svg viewBox={`0 0 ${n * 100} ${n * 100}`} style={{ width: u(56), background: "#0c1112" }} aria-hidden>
            <g stroke="#7f938c" strokeWidth="1.500" fill="none" opacity="0.55">
              {Array.from({ length: 12 }, (_, i) => (
                <path key={i} d={`M200 200L${200 + 300 * Math.cos((i * Math.PI) / 6)} ${200 + 300 * Math.sin((i * Math.PI) / 6)}`} />
              ))}
              {[40, 80, 120, 160, 200, 240].map((r) => (
                <path key={r} d={Array.from({ length: 13 }, (_, i) => `${i ? "Q" + (200 + r * 0.86 * Math.cos(((i - 0.5) * Math.PI) / 6)) + " " + (200 + r * 0.86 * Math.sin(((i - 0.5) * Math.PI) / 6)) : "M"} ${200 + r * Math.cos((i * Math.PI) / 6)} ${200 + r * Math.sin((i * Math.PI) / 6)}`).join("")} />
              ))}
            </g>
            <path d={Array.from({ length: n + 1 }, (_, i) => `M${i * 100} 0V${n * 100}M0 ${i * 100}H${n * 100}`).join("")} stroke="#e9dfc8" strokeWidth="2" opacity="0.35" />
            {showing && (t.spiders ?? []).map((c) => <Spider key={c} x={(c % n) * 100 + 50} y={Math.floor(c / n) * 100 + 50} />)}
          </svg>
          <Say>{showing ? "Запам'ятайте, де вони" : "Позначте павуків на телефоні"}</Say>
        </>
      );
    }
    case "keys": {
      const k = t.keys!;
      const round = Math.floor((now - k.at[0]) / k.window);
      const lit = !showing && round >= 0 && round < k.lit.length ? k.lit[round] : -1;
      return (
        <>
          <div className="grid grid-cols-3" style={{ gap: u(2.4) }}>
            {NIGHT_KEY_EMOJI.map((e, i) => (
              <span
                key={i}
                className="flex items-center justify-center"
                style={{ width: u(24), height: u(22), fontSize: u(12), lineHeight: 1, background: lit === i ? "radial-gradient(circle, #ffd98a, #f2a93b 55%, #8a4c12)" : "#0d1213", border: `${u(0.4)} solid ${lit === i ? "#ffe7b5" : "#2b2016"}`, filter: lit === i ? "none" : "grayscale(1) brightness(.55)" }}
              >
                {e}
              </span>
            ))}
          </div>
          <Say>{showing ? "Зараз один із них спалахне" : `Тисніть такий самий. ${Math.min(Math.max(round, 0) + 1, k.lit.length)} з ${k.lit.length}`}</Say>
        </>
      );
    }
    case "double":
      return <Double t={t} g={g} byId={byId} players={players} />;
  }
  return null;
}

export function Spider({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {[-1, 1].map((k) => (
        <path key={k} transform={`scale(${k} 1)`} d="M8 -8Q26 -30 36 -14M10 -2Q30 -14 40 6M10 4Q28 4 36 24M8 10Q20 18 22 36" stroke="#050606" strokeWidth="5" fill="none" strokeLinecap="round" />
      ))}
      <ellipse cy="6" rx="15" ry="18" fill="#050606" stroke="#a3271f" strokeWidth="2" />
      <circle cy="-14" r="9" fill="#050606" />
      <circle cx="-3" cy="-16" r="1.800" fill="#e0563a" />
      <circle cx="3" cy="-16" r="1.800" fill="#e0563a" />
      <path d="M-4 0L4 0L-4 12L4 12z" fill="#a3271f" />
    </g>
  );
}

function Who({ p }: { p: PlayerView }) {
  return (
    <span className="flex flex-col items-center" style={{ gap: u(1) }}>
      <Face p={p} size={10} />
      <span className="nt-p truncate" style={{ maxWidth: u(22) }}>
        {p.name}
      </span>
    </span>
  );
}

// ---------- Завмри ----------

function Hush({ t, g, players, showing }: StageProps) {
  const h = t.hush!;
  const eyes = showing ? "shut" : h.eyes;
  const caught = useRef<string[]>([]);
  const last = useRef(eyes);
  useEffect(() => {
    if (h.caught.some((id) => !caught.current.includes(id))) sfx.growl();
    caught.current = h.caught;
    if (eyes !== last.current) {
      if (eyes === "creak") sfx.creak();
      last.current = eyes;
    }
  });
  const folk = players.filter((p) => p.id in h.at);
  const crowd = folk.length > 5;
  const lid = eyes === "open" ? 50 : eyes === "creak" ? 11 : 0;
  return (
    <div className="flex flex-1 flex-col" style={{ minHeight: 0 }}>
      <svg viewBox="0 0 1200 250" className="w-full" style={{ height: u(crowd ? 25 : 35), overflow: "visible" }} aria-hidden>
        {/* Воно на всю стіну: видно лише обрис голови */}
        <path d="M120 330Q170 -70 600 -76Q1030 -70 1080 330z" fill="url(#nt-beast)" />
        <path d="M250 40Q300 -40 380 -52M950 40Q900 -40 820 -52M180 170Q190 110 214 76M1020 170Q1010 110 986 76" stroke="#26322f" strokeWidth="6" fill="none" strokeLinecap="round" />
        {[-1, 1].map((k) => (
          <g key={k} transform={`translate(${600 + k * 190} 128)`}>
            <path d={`M-130 0Q0 ${-lid * 2.1} 130 0Q0 ${lid * 1.9} -130 0z`} fill="#f4ead0" style={{ transition: "d .16s" }} />
            {eyes === "open" && (
              <>
                <circle r="37" fill="#a3271f" />
                <ellipse rx="8" ry="31" fill="#050606" />
                <path d="M-122 0q34 -14 60 -6M122 0q-34 14 -60 6M-90 12q20 4 34 0" stroke="#a3271f" strokeWidth="2.500" fill="none" />
              </>
            )}
            {eyes !== "open" && <path d="M-130 0Q0 18 130 0" stroke="#7f938c" strokeWidth="7" strokeLinecap="round" fill="none" />}
          </g>
        ))}
      </svg>
      <p className={`nt-h2 text-center ${eyes === "open" ? "nt-red" : eyes === "creak" ? "nt-flame" : ""}`} style={{ marginBottom: u(crowd ? 0.8 : 1.6), ...(crowd ? { fontSize: u(6) } : {}) }}>
        {showing ? "Воно ще спить. Готуйтеся" : eyes === "open" ? "Не рухайся" : eyes === "creak" ? "Скрипнуло…" : "Ідіть"}
      </p>
      <div className="flex flex-1 flex-col justify-evenly" style={{ minHeight: 0, padding: `0 ${u(14)} 0 ${u(4)}`, position: "relative" }}>
        <svg viewBox="0 0 60 100" preserveAspectRatio="none" className="absolute" style={{ right: u(2), top: 0, height: "100%", width: u(10) }} aria-hidden>
          <path d="M4 100V22Q30 -8 56 22V100z" fill="#3a2a1b" stroke="#5a412b" strokeWidth="3" />
          <path d="M10 100V26Q30 2 50 26V100z" fill="#f2a93b" opacity="0.55" />
        </svg>
        {folk.map((p) => {
          const bad = h.caught.includes(p.id);
          const on = h.walking.includes(p.id);
          return (
            <div key={p.id} className="relative" style={{ height: u(crowd ? 4.2 : 5.4), borderBottom: "1px solid #ffffff14" }}>
              <span className="absolute flex items-center" style={{ left: `calc(${h.at[p.id] * 100}% - ${u(2.7)})`, transition: "left .22s linear", gap: u(1), bottom: 0 }}>
                <Face p={p} size={crowd ? 4.1 : 5.2} ghost={!g.flames[p.id]} style={{ outline: bad ? `${u(0.6)} solid var(--ember)` : on ? `${u(0.35)} solid var(--flame)` : undefined }} />
                <span className={`nt-s whitespace-nowrap ${bad ? "nt-red" : "nt-dim"}`}>{bad ? "помічено!" : p.name}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Сховайся ----------

function Hide({ t, g, byId, players, now }: StageProps) {
  const h = t.hide!;
  const search = t.stage === "search";
  const opened = h.checks.filter((c) => now >= c.at);
  const going = search ? (h.checks.find((c) => now < c.at) ?? null) : null;
  const count = opened.length;
  useEffect(() => {
    if (!count) return;
    sfx.creak();
    if (opened[count - 1].found.length) sfx.growl();
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  const place = going?.place;
  useEffect(() => {
    if (place !== undefined) sfx.heartbeat(0.4);
  }, [place]);
  return (
    <div className="flex flex-1 flex-col items-center" style={{ minHeight: 0, gap: u(2) }}>
      <p className="nt-h2">{!search ? "Ховайтеся. Воно вже в сінях" : going ? "Кроки…" : "Пішло. Здається"}</p>
      <div className="grid w-full flex-1 grid-cols-3" style={{ minHeight: 0, gap: u(1.8), gridTemplateRows: "1fr 1fr", maxWidth: u(150) }}>
        {NIGHT_HIDEOUTS.slice(0, h.places).map((name, i) => {
          const c = opened.find((x) => x.place === i);
          const now_ = going?.place === i;
          return (
            <div
              key={name}
              className={`relative flex items-center overflow-hidden ${now_ ? "nt-shake" : ""}`}
              style={{ padding: u(2.4), gap: u(2.4), background: c ? (c.found.length ? "linear-gradient(120deg,#5d1510,#1a0b09)" : "#1d2624") : "#0c1112", border: `${u(0.35)} solid ${now_ ? "#e0563a" : c ? "#6a4f37" : "#2b3835"}`, color: c?.found.length ? "#f3c9b8" : "#93a59e" }}
            >
              <Hideout i={i} size={13} />
              <div className="min-w-0 flex-1 text-left">
                <p className="nt-h3" style={{ color: "var(--bone)" }}>{name}</p>
                {c &&
                  (c.found.length ? (
                    <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.2 }} className="flex flex-wrap" style={{ gap: u(0.8), marginTop: u(1) }}>
                      {c.found.map((id) => (
                        <Face key={id} p={byId.get(id)} size={6.6} />
                      ))}
                    </motion.div>
                  ) : (
                    <p className="nt-s nt-dim">порожньо</p>
                  ))}
                {now_ && <p className="nt-s nt-red">стоїть тут</p>}
              </div>
              {now_ && (
                <svg viewBox="0 0 60 30" className="absolute" style={{ right: u(1), top: u(1), width: u(13) }} aria-hidden>
                  <Eyes x={30} y={15} s={1.1} red />
                </svg>
              )}
            </div>
          );
        })}
      </div>
      <p className="nt-p nt-dim" style={{ minHeight: u(4.6) }}>
        {!search
          ? `Кожному шепнули щось правдиве. Радьтеся вголос. Сховалось: ${players.filter((p) => g.flames[p.id] > 0 && g.done.includes(p.id)).length} з ${players.filter((p) => g.flames[p.id] > 0).length}`
          : ""}
      </p>
    </div>
  );
}

// ---------- Двійник ----------

function Double({ t, g, byId, players }: { t: NightTrialPublic; g: NightPublic; byId: ById; players: PlayerView[] }) {
  if (t.stage === "write")
    return (
      <>
        <div className="relative flex" style={{ gap: u(5) }}>
          <DoubleFace />
          <DoubleFace odd />
        </div>
        <Say>Одне слово на всіх. Майже на всіх</Say>
        <Hint>
          Напишіть асоціацію так, щоб свої впізнали, а чужий не здогадався. Готово: {g.done.length} з {players.filter((p) => p.connected).length}
        </Hint>
      </>
    );
  const entries = t.double!.entries;
  return (
    <>
      <Say>Хто з них двійник?</Say>
      <Papers entries={entries} byId={byId} g={g} />
      <Hint>Поговоріть. Поставте незручні питання. Тоді голосуйте</Hint>
    </>
  );
}

function DoubleFace({ odd }: { odd?: boolean }) {
  return (
    <svg viewBox="0 0 90 110" style={{ width: u(26), transform: odd ? "scaleX(-1)" : undefined }} aria-hidden>
      <path d="M8 110Q12 78 34 72Q18 58 20 36Q26 8 48 8Q72 10 74 38Q74 60 58 72Q80 78 84 110z" fill="#0b0f10" stroke={odd ? "#a3271f" : "#7f938c"} strokeWidth="2" />
      <Eyes x={47} y={38} s={0.9} red={odd} delay={odd ? 1 : 3} />
      {odd && <path d="M30 52Q47 66 64 52" stroke="#e0563a" strokeWidth="2.500" fill="none" />}
    </svg>
  );
}

export function Papers({ entries, byId, g, who }: { entries: { id: string; text: string }[]; byId: ById; g: NightPublic; who?: string }) {
  const cols = entries.length < 2 ? 1 : entries.length > 6 ? 4 : entries.length > 4 || entries.length === 3 ? 3 : 2;
  return (
    <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, ${u(cols === 4 ? 40 : 48)})`, gap: u(2) }}>
      {entries.map((e, i) => (
        <div key={e.id} className="nt-paper flex items-center text-left" style={{ padding: u(2.2), gap: u(1.8), transform: `rotate(${((i * 53) % 5) - 2}deg)`, background: who === e.id ? "#d98a72" : undefined }}>
          <Face p={byId.get(e.id)} size={8} ghost={!g.flames[e.id]} />
          <div className="min-w-0">
            <p className="nt-s nt-dim truncate font-bold">{byId.get(e.id)?.name}</p>
            <p className="nt-h3" style={{ fontSize: u(e.text.length > 14 ? 3.4 : 4.4), overflowWrap: "anywhere" }}>
              {e.text}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
