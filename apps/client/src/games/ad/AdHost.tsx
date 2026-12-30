import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { phaseIn } from "../../lib/phase";
import { AD_BILL, AD_CASHBACK, AD_PER_AD, AD_SHOW, AD_WALLET, adScript, adShowPlan, adSyllables, getAdVoice, type AdVoiceId, type AdCredit, type AdPublic, type AdResult, type AdView } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import type { Fx, StVoice } from "../../lib/voice/cast";
import { speak, useNarration } from "../../lib/speech";
import { useMusicHold } from "../../lib/music";
import { playJingle } from "../../lib/jingle";
import { adLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { celebrate } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip, DoneRow, RotatingHint, Scores } from "../common";
import type { HostGameProps } from "../types";
import { Actor } from "./actors";
import { Film } from "./Film";
import { Pack, PackIcon } from "./Pack";

type ById = Map<string, PlayerView>;
/** Голос кожного диктора: зріст, висота й через що він звучить */
const AD_TIMBRE: Record<AdVoiceId, { pitch: number; size: number; fx: Fx; st: StVoice }> = {
  trailer: { pitch: 0.8, size: 0.78, fx: "arena", st: "M5" },
  shop: { pitch: 1.08, size: 1.03, fx: "phone", st: "F2" },
  chipmunk: { pitch: 1.2, size: 1.38, fx: "dry", st: "F4" },
  macho: { pitch: 0.85, size: 0.8, fx: "dry", st: "M2" },
  sleepy: { pitch: 0.85, size: 0.95, fx: "night", st: "M4" },
  robot: { pitch: 0.8, size: 0.98, fx: "robot", st: "F1" },
  granny: { pitch: 1.05, size: 1.05, fx: "old", st: "F5" },
  sport: { pitch: 1.15, size: 1.03, fx: "arena", st: "M3" },
};

const ROLE: Record<AdCredit["role"], string> = { problem: "біда", slogan: "порятунок", fine: "дрібний шрифт", author: "автор", client: "замовник" };
const money = (bills: number) => `${(bills * AD_BILL).toLocaleString("uk")} ₴`;

export function AdHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<AdPublic>(state);
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  useNarration(g ? adLine(g, byId) : null);
  useMusicHold(g?.phase === "show");
  if (!g) return null;

  return (
    <motion.div key={`${g.phase}-${g.round}-${g.step}`} {...phaseIn} className="flex flex-1 flex-col">
      {g.phase === "intro" && <Intro g={g} />}
      {g.phase === "roundIntro" && <RoundIntro g={g} />}
      {["relay", "invent", "write", "edit"].includes(g.phase) && <Studio g={g} players={players} />}
      {g.phase === "show" && <Show g={g} byId={byId} />}
      {g.phase === "sale" && <Sale g={g} players={players} byId={byId} />}
      {g.phase === "result" && <Result g={g} byId={byId} />}
      {g.phase === "scores" && <Scores gained={g.gained} players={players} title={`Рахунок після раунду ${g.round} 📊`} />}
      {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
    </motion.div>
  );
}

/** Скільки місця є для кадру 16:9: уся висота під шапкою, праворуч — каса */
function useFilmWidth(side: number, below = 24) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useLayoutEffect(() => {
    const measure = () => {
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      setW(Math.floor(Math.max(480, Math.min(box.width - side, ((window.innerHeight - box.top - window.scrollY - below) * 16) / 9))));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [side, below]);
  return { ref, w };
}

const SAMPLE: AdView = {
  index: 0,
  product: "Бетонні вафлі",
  audience: "для кротів-модників",
  problem: "Зуби знову надто цілі?",
  slogan: "Хрумтить не вафля. Хрумтите ви!",
  edit: null,
  fine: "",
  voice: "shop",
  music: "pop",
  actor: "granny",
  genre: null,
  cash: 0,
  credits: [],
};

/** Вступ: показуємо, а не розповідаємо — той самий ролик по кадрах */
function Intro({ g }: { g: AdPublic }) {
  useEffect(() => once(`ad-intro-${g.serverNow}`, sfx.gong), [g.serverNow]);
  const plan = adShowPlan(SAMPLE);
  const shots: [number, string][] = [
    [plan.speechAt + 1, "Біда"],
    [plan.productAt + 1, "Продукт"],
    [plan.fineAt - 1, "Порятунок"],
  ];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-7">
      <h1 className="font-display text-outline text-center text-6xl font-black text-sun">Абсурдна реклама</h1>
      <div className="grid w-full max-w-6xl grid-cols-3 gap-5">
        {shots.map(([t, title], i) => (
          <motion.div key={title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 + i * 0.9 }}>
            <Film ad={SAMPLE} plan={plan} t={t} still />
            <p className="font-display mt-2 text-center text-2xl font-black">
              {i + 1}. {title}
            </p>
          </motion.div>
        ))}
      </div>
      <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 3 }} className="flex max-w-5xl flex-col gap-2 text-2xl font-bold">
        <li>
          <b className="text-sun">Три раунди — три правила.</b> Ролик на трьох, примхливий замовник і битва жанрів.
        </li>
        <li>
          <b className="text-sun">У кожного {money(AD_WALLET)}.</b> Подобається ролик — кидай купюри з телефона, поки він іде. Не витратиш — згорять.
        </li>
        <li>
          <b className="text-sun">Каса — це бали авторів.</b> А хто вклався в хіт продажів, отримає кешбек.
        </li>
      </motion.ul>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

const FORMAT: Record<AdPublic["format"], { title: string; text: string }> = {
  relay: { title: "Ролик на трьох", text: "Хтось вигадує біду, наступний телефон — порятунок, а третій дописує дрібний шрифт і знімає" },
  client: { title: "Замовник завжди правий", text: "Вигадайте товар сусідові. Він зробить рекламу, а ви наостанок заміните в ній одне слово. Яке завгодно" },
  finale: { title: "Битва жанрів", text: "Хіт вечора продають усі. Але в кожного свій жанр: жахи, мильна опера, новини…" },
};

function RoundIntro({ g }: { g: AdPublic }) {
  useEffect(() => once(`ad-round-${g.round}-${g.serverNow}`, sfx.whoosh), [g.round, g.serverNow]);
  const f = FORMAT[g.format];
  return (
    <div className="flex flex-1 items-center justify-center gap-14">
      <svg viewBox="-10 -10 340 440" className="h-[46vh] shrink-0" aria-hidden>
        {g.products[0] ? (
          <g transform="translate(30 60) scale(1.1)">
            <Pack name={g.products[0]} />
          </g>
        ) : (
          <Actor id={g.format === "relay" ? "cat" : "boss"} mood="happy" />
        )}
      </svg>
      <div className="max-w-3xl">
        <div className="text-2xl font-black text-cream/70">
          Раунд {g.round} з {g.totalRounds}
          {g.multiplier > 1 ? ` · усі бали ×${g.multiplier}` : ""}
        </div>
        <h2 className="font-display text-outline mt-1 text-6xl font-black text-sun">{f.title}</h2>
        <p className="mt-4 text-3xl leading-snug font-bold">{f.text}</p>
      </div>
    </div>
  );
}

const HINTS = [
  "Пишіть серйозно, як справжні маркетологи, — так смішніше",
  "Дрібний шрифт диктор прочитає скоромовкою",
  "Музику можна послухати на телефоні, перш ніж вибрати",
  "Найкращий жарт — про когось у цій кімнаті",
];

function studioText(g: AdPublic): [string, string] {
  if (g.phase === "relay")
    return (
      [
        ["Кадр 1. Біда", "Що не так у житті покупця? Рятувати його буде хтось інший"],
        ["Кадр 2. Порятунок", "Ролики помінялися руками. Як цей товар виправить те, що написали до вас?"],
        ["Кадр 3. Дрібний шрифт", "Знову помінялися! Напишіть, про що реклама мовчить, і зніміть ролик"],
      ] as [string, string][]
    )[g.step];
  if (g.phase === "invent") return ["Замовники — ви!", "Вигадайте товар, який неможливо продати. Рекламувати його буде сусід"];
  if (g.phase === "edit") return ["Правки від замовника", "Одне слово в чужому слогані — ваше. Автор дізнається в прямому ефірі"];
  return g.format === "finale" ? ["Один товар — різні жанри", "Продайте хіт вечора так, як того вимагає ваш жанр"] : ["Знімаємо ролики", "Замовники вже чекають. І вже незадоволені"];
}

/** Поки всі пишуть: товари їдуть конвеєром повз камеру */
function Studio({ g, players }: { g: AdPublic; players: PlayerView[] }) {
  const [title, text] = studioText(g);
  const packs = g.phase === "invent" ? g.actors.map(() => "?") : g.products;
  const size = packs.length === 1 ? 215 : packs.length > 6 ? 165 : 190;
  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="flex items-start justify-between gap-6">
        <div>
          <Chip>
            Раунд {g.round}/{g.totalRounds} · {FORMAT[g.format].title}
          </Chip>
          <h2 className="font-display text-outline mt-3 text-5xl font-black text-sun">{title}</h2>
          <p className="mt-1 max-w-4xl text-2xl font-bold text-cream/80">{text}</p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={110} sound />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center">
        <div className="flex items-end justify-center gap-7">
          {packs.map((p, i) => (
            <motion.div key={`${p}-${i}`} initial={{ x: 300, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.07, type: "spring", damping: 17 }}>
              <PackIcon name={p} look={p === "?" ? `загадка ${i * 7}` : p} size={size} />
            </motion.div>
          ))}
        </div>
        <div className="mt-1 h-7 w-full max-w-6xl rounded-full border-[3px] border-ink bg-night-3" />
      </div>
      <RotatingHint lines={HINTS} />
      <DoneRow done={g.done} players={players.filter((p) => g.actors.includes(p.id))} label={g.phase === "edit" ? "Виправили:" : "Здали:"} />
    </div>
  );
}

function Bill({ p, w = 132 }: { p?: PlayerView; w?: number }) {
  return (
    <div className="relative flex items-center justify-center rounded-md border-[3px] border-[#123d2b] bg-[#7fd49b]" style={{ width: w, height: w * 0.42 }}>
      <span className="absolute inset-1 rounded-sm border-2 border-[#123d2b]/35" />
      <span className="absolute left-2 text-sm font-black text-[#123d2b]">{AD_BILL}</span>
      {p && <Avatar avatar={p.avatar} size={w * 0.32} seed={p.joinedAt} />}
      <span className="absolute right-2 text-sm font-black text-[#123d2b]">₴</span>
    </div>
  );
}

/** Каса ролика: купюри падають стосом, на кожній — хто платив */
function Till({ g, byId, width, height }: { g: AdPublic; byId: ById; width: number; height: number }) {
  const ad = g.ads[g.showIndex];
  const seen = useRef(0);
  const list = useRef<{ ad: string; by: string[]; n: number }>({ ad: "", by: [], n: 0 });
  const key = `${g.round}-${g.showIndex}`;
  if (list.current.ad !== key) list.current = { ad: key, by: [], n: list.current.n };
  for (const p of g.pays)
    if (p.n > list.current.n && p.ad === g.showIndex) {
      list.current.by.push(p.by);
      list.current.n = p.n;
    }
  const last = g.pays.at(-1)?.n ?? 0;
  useEffect(() => {
    if (last > seen.current && seen.current >= 0) sfx.coin();
    seen.current = last;
  }, [last]);
  const bills = list.current.by;
  const step = Math.min(34, (height - 190) / Math.max(1, bills.length));
  return (
    <div className="flex shrink-0 flex-col items-center justify-end" style={{ width, height }}>
      <div className="relative w-[132px] flex-1">
        <AnimatePresence>
          {bills.map((id, i) => (
            <motion.div key={`${key}-${i}`} initial={{ y: -260, x: 60, rotate: 40, opacity: 0 }} animate={{ y: 0, x: ((i * 37) % 13) - 6, rotate: ((i * 53) % 9) - 4, opacity: 1 }} transition={{ type: "spring", damping: 15, stiffness: 150 }} className="absolute left-0" style={{ bottom: i * step }}>
              <Bill p={byId.get(id)} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className="card mt-2 w-full bg-night-2 px-3 py-3 text-center">
        <div className="text-base font-black text-cream/70">Каса</div>
        <motion.div key={ad?.cash} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="font-display text-4xl font-black text-mint tabular-nums" data-testid="ad-cash">
          {money(ad?.cash ?? 0)}
        </motion.div>
      </div>
    </div>
  );
}

/** Ролик в ефірі */
function Show({ g, byId }: { g: AdPublic; byId: ById }) {
  const ad = g.ads[g.showIndex];
  const plan = g.plan;
  const start = useRef(Date.now());
  const [, tick] = useState(0);
  const { ref, w } = useFilmWidth(220, 62);

  useEffect(() => {
    if (!ad || !plan) return;
    const startServer = g.timer ? g.timer.endsAt - g.timer.duration : g.serverNow;
    start.current = Date.now() - (g.serverNow - startServer);
    const elapsed = Date.now() - start.current;
    let stop = () => {};
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, Math.max(0, ms - elapsed)));
    once(`ad-show-${g.round}-${g.showIndex}`, () => {
      stop = playJingle(ad.music, `${ad.product}|${ad.slogan}`, { speechAt: plan.speechAt - elapsed, outroAt: plan.outroAt - elapsed, end: plan.end - elapsed }, adSyllables(ad.product).length);
      const v = getAdVoice(ad.voice);
      const s = adScript(ad);
      const style = { ...AD_TIMBRE[ad.voice], rate: v.rate, gender: v.gender };
      at(plan.speechAt, () => {
        speak(`${s.problem} ${s.product} ${s.slogan}`, { style });
        if (s.fine) speak(s.fine, { queue: true, style: { ...style, rate: v.rate * AD_SHOW.fineRate } });
      });
      at(plan.productAt, sfx.whoosh);
      if (ad.edit) at(plan.sloganAt, sfx.sneaky);
    });
    const t = setInterval(() => tick((x) => x + 1), 80);
    return () => {
      clearInterval(t);
      timers.forEach(clearTimeout);
      stop();
    };
  }, [g.round, g.showIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ad || !plan) return null;
  return (
    <div ref={ref} className="flex flex-1 flex-col gap-3" data-testid="ad-show">
      <div className="flex items-start justify-center gap-6">
        <div className="shrink-0" style={{ width: w }}>
          <Film key={`${g.round}-${g.showIndex}`} ad={ad} plan={plan} t={Date.now() - start.current} />
        </div>
        <Till g={g} byId={byId} width={190} height={(w * 9) / 16} />
      </div>
      <div className="flex items-center justify-center gap-4 text-lg font-bold text-cream/75">
        <span className="font-black text-cream">
          Ролик {g.showIndex + 1} з {g.ads.length}
        </span>
        <span>
          Кидайте купюри з телефонів, до {AD_PER_AD} в один ролик
        </span>
      </div>
    </div>
  );
}

function Sale({ g, players, byId }: { g: AdPublic; players: PlayerView[]; byId: ById }) {
  const last = g.pays.at(-1)?.n ?? 0;
  const seen = useRef(last);
  useEffect(() => {
    if (last > seen.current) sfx.coin();
    seen.current = last;
  }, [last]);
  const cols = g.ads.length <= 4 ? g.ads.length : Math.ceil(g.ads.length / 2);
  const many = g.ads.length > 4;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center justify-between gap-6">
        <div>
          <h2 className="font-display text-outline text-5xl font-black text-sun">Розпродаж!</h2>
          <p className="mt-1 text-2xl font-bold text-cream/80">Остання нагода: що не витратите — згорить</p>
        </div>
        <Timer timer={g.timer} serverNow={g.serverNow} size={92} sound />
      </div>
      <div className="grid flex-1 content-center gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {g.ads.map((a) => (
          <div key={a.index} className={`card flex min-w-0 items-center gap-3 bg-night-2 p-3 ${many ? "" : "flex-col text-center"}`}>
            <PackIcon name={a.product} size={many ? 108 : 172} />
            <div className="min-w-0 flex-1">
              <p className={`line-clamp-3 leading-tight font-bold ${many ? "text-base" : "text-xl"}`}>«{a.slogan}»</p>
              <motion.div key={a.cash} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className={`font-display mt-1 font-black text-mint tabular-nums ${many ? "text-2xl" : "text-4xl"}`}>
                {money(a.cash)}
              </motion.div>
              <div className={`mt-1 flex h-7 gap-1 ${many ? "" : "justify-center"}`}>
                {g.pays
                  .filter((p) => p.ad === a.index)
                  .slice(-4)
                  .map((p) => {
                    const who = byId.get(p.by);
                    return who ? <Avatar key={p.n} avatar={who.avatar} size={26} seed={who.joinedAt} /> : null;
                  })}
              </div>
            </div>
          </div>
        ))}
      </div>
      <DoneRow done={g.done} players={players} label="Гаманець закрито:" />
    </div>
  );
}

function Credits({ list, byId, big, tiny }: { list: AdCredit[]; byId: ById; big?: boolean; tiny?: boolean }) {
  return (
    <div className={`flex flex-wrap ${big ? "gap-x-5 gap-y-2" : "gap-x-3 gap-y-1"}`}>
      {list.map((c) => {
        const p = byId.get(c.id);
        return p ? (
          <span key={c.role} className="flex items-center gap-2">
            <Avatar avatar={p.avatar} size={big ? 44 : tiny ? 22 : 30} seed={p.joinedAt} />
            <span className="leading-tight">
              <span className={`font-display block font-black ${big ? "text-xl" : "text-base"}`}>{p.name}</span>
              {!tiny && <span className={`block font-bold text-cream/70 ${big ? "text-base" : "text-sm"}`}>{ROLE[c.role]}</span>}
            </span>
          </span>
        ) : null;
      })}
    </div>
  );
}

/** Підсумок: хіт продажів — на великому екрані, решта — чеком поруч */
function Result({ g, byId }: { g: AdPublic; byId: ById }) {
  const sorted = [...g.results].sort((a, b) => b.cash - a.cash);
  const hit = sorted[0];
  useEffect(() => {
    once(`ad-result-${g.round}`, () => {
      if (hit?.hit) {
        sfx.fanfare();
        celebrate();
      } else sfx.wrong();
    });
  }, [g.round]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hit) return null;
  const plan = adShowPlan(hit);
  const rest = hit.hit ? sorted.slice(1) : sorted;
  return (
    <div className="flex flex-1 flex-col justify-center gap-5">
      <h2 className="font-display text-outline text-center text-5xl font-black text-sun">{hit.hit ? (sorted[1]?.hit ? "Хіти продажів!" : "Хіт продажів!") : "Каса порожня. Ринок не готовий"}</h2>
      <div className="flex items-center justify-center gap-8">
        {hit.hit && (
          <div className="w-[46%] shrink-0">
            <Film ad={hit} plan={plan} t={plan.fineAt - 1} still />
            <div className="mt-3 flex items-center justify-between gap-4">
              <Credits list={hit.credits} byId={byId} big />
              <span className="font-display shrink-0 text-4xl font-black text-mint">{money(hit.cash)}</span>
            </div>
            <Cashback r={hit} g={g} byId={byId} />
          </div>
        )}
        <div className="flex min-w-0 max-w-2xl flex-1 flex-col gap-2">
          {rest.map((r, i) => (
            <motion.div key={r.index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + i * 0.25 }} className={`card flex items-center gap-3 bg-night-2 px-3 ${rest.length > 5 ? "py-1" : "py-2"}`}>
              <PackIcon name={r.product} size={rest.length > 5 ? 48 : 74} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-bold">«{r.slogan}»</p>
                <Credits list={r.credits} byId={byId} tiny={rest.length > 5} />
              </div>
              <span className={`font-display shrink-0 text-2xl font-black tabular-nums ${r.hit ? "text-sun" : "text-mint"}`}>{money(r.cash)}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Cashback({ r, g, byId }: { r: AdResult; g: AdPublic; byId: ById }) {
  const list = Object.entries(r.buyers).filter(([id]) => byId.has(id));
  if (!list.length) return null;
  const items: ReactNode[] = list.map(([id, n]) => (
    <span key={id} className="whitespace-nowrap">
      {byId.get(id)!.name} <b className="text-mint">+{n * AD_CASHBACK * g.multiplier}</b>
    </span>
  ));
  return <p className="mt-2 flex flex-wrap gap-x-3 text-lg font-bold">Кешбек: {items}</p>;
}
