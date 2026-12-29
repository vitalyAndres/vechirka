import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { GameMsg, PP_INKS, PP_PHOTOS, PP_POINTS, type AlbAct, type PPFx, type PPPublic, type PPSound, type PPStream } from "@vechirka/shared";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { onSpeaking, useNarration } from "../../lib/speech";
import { phaseIn } from "../../lib/phase";
import { once } from "../../lib/once";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import { useMusicDuck } from "../../lib/music";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer } from "../../components/Timer";
import { TvStage } from "../../components/TvStage";
import { FinalHost } from "../Final";
import type { HostGameProps } from "../types";
import { powerpointerLine } from "../narration";
import { Assistant, Gauge, Hall, MoodGraph, Seat, Speaker } from "./hall";
import { KIND_NAMES, Slide } from "./Slide";

type Get = (id: string | null | undefined) => PlayerView | undefined;
interface Props {
  g: PPPublic;
  who: Get;
}
type Ink = { key: string; c: number; p: number[] };
type Beat = Record<string, { n: number; up: boolean }>;

export const PP_SOUND_PLAY: Record<PPSound, () => void> = {
  claps: () => sfx.applause(),
  drum: () => sfx.drumroll(),
  tada: () => sfx.fanfare(),
  fail: () => sfx.trombone(),
  bell: () => sfx.ding(),
  gasp: () => sfx.gasp(),
};

export function PowerpointerHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<PPPublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  const [ink, setInk] = useState<Ink[]>([]);
  const [beat, setBeat] = useState<Beat>({});
  const [talk, setTalk] = useState(false);
  const live = g?.phase === "present" || g?.phase === "relay";
  useNarration(g ? powerpointerLine(g, byId) : null);
  useSounds(g);
  useMusicDuck(live ? 0.45 : 1);

  useEffect(() => {
    let n = 0;
    const off = room.onMessage(GameMsg.Frame, (e: PPStream) => {
      if (e.t === "ink") setInk((list) => [...(list[0]?.key.startsWith(`${e.s}|`) ? list : []), { key: `${e.s}|${e.id}`, c: e.c, p: e.p }]);
      else if (e.t === "wipe") setInk([]);
      else if (e.t === "sound") PP_SOUND_PLAY[e.id]?.();
      else {
        n++;
        const up = e.t === "stand" || e.up;
        const k = n;
        setBeat((b) => ({ ...b, [e.by]: { n: k, up } }));
        if (e.t === "stand") sfx.applause();
      }
    });
    return () => void off();
  }, [room]);
  useEffect(() => {
    const off = onSpeaking(setTalk);
    return () => void off();
  }, []);

  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const who: Get = (id) => (id ? byId.get(id) : undefined);
  const talking = ["pick", "ready", "present"].includes(g.phase);
  const stage = talking || g.phase === "relayIntro" || g.phase === "relay";
  const wild = live && g.boost;

  return (
    <TvStage name="powerpointer" foot={0} scene={<Hall talk={stage} wild={wild} />}>
      {stage ? (
        <>
          <div className="pw-screen top-[18px] left-[224px] h-[464px] w-[816px] overflow-hidden" data-testid="pp-screen">
            {g.phase === "pick" && <Pick g={g} who={who} />}
            {g.phase === "ready" && <Ready g={g} />}
            {live && <LiveSlide g={g} who={who} ink={ink} />}
            {g.phase === "relayIntro" && <RelayIntro g={g} />}
          </div>
          <Wing g={g} who={who} talk={talk} />
        </>
      ) : (
        <div className="pw-screen top-[18px] left-[76px] h-[490px] w-[1128px]" data-testid="pp-screen">
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "snap" && <Snap g={g} />}
          {g.phase === "titles" && <Titles g={g} />}
          {g.phase === "comments" && <Comments g={g} who={who} />}
          {g.phase === "review" && <Review g={g} who={who} />}
          {g.phase === "relayEnd" && <RelayEnd g={g} who={who} />}
          {g.phase === "awardsWrite" && <AwardsWrite g={g} />}
          {g.phase === "awardsShow" && <AwardsShow g={g} who={who} />}
        </div>
      )}
      <Row g={g} players={players} beat={beat} />
    </TvStage>
  );
}

/** Вікно програми для презентацій: у ньому живуть усі екрани, крім самих слайдів */
function Win({ title, g, children, timer = true }: { title: string; g: PPPublic; children: ReactNode; timer?: boolean }) {
  return (
    <motion.div {...phaseIn} className="pw-win">
      <div className="pw-winbar">
        <span className="truncate">{title}</span>
        <b aria-hidden>
          <i>
            <svg viewBox="0 0 12 12" className="w-3">
              <path d="M2 10H8" stroke="#1c1a17" strokeWidth="2" />
            </svg>
          </i>
          <i>
            <svg viewBox="0 0 12 12" className="w-3">
              <path d="M2 3H10V10H2Z" stroke="#1c1a17" strokeWidth="1.6" fill="none" />
            </svg>
          </i>
          <i>
            <svg viewBox="0 0 12 12" className="w-3">
              <path d="M2 2L10 10M10 2L2 10" stroke="#1c1a17" strokeWidth="2" />
            </svg>
          </i>
        </b>
      </div>
      <div className="relative min-h-0 flex-1">
        {children}
        {timer && g.timer && (
          <div className="absolute top-3 right-4">
            <Timer timer={g.timer} serverNow={g.serverNow} size={74} sound={g.phase !== "review" && g.phase !== "intro"} />
          </div>
        )}
      </div>
    </motion.div>
  );
}

const Head = ({ children, className = "" }: { children: ReactNode; className?: string }) => <h2 className={`font-display leading-tight font-black text-balance ${className || "text-[42px]"}`}>{children}</h2>;

function Intro({ g }: { g: PPPublic }) {
  useEffect(() => once(`pp-intro-${g.totalTalks}-${g.timer?.endsAt}`, sfx.gong), []); // eslint-disable-line react-hooks/exhaustive-deps
  const steps = [
    { title: "Спікер", text: "Обирає чужу тему й роль, а слайди бачить уперше, разом із залою" },
    { title: "Асистент", text: "Підсовує слайди, малює маркером і тисне на звуки. Бере половину балів спікера" },
    { title: "Зала", text: "Плескає або позіхає, ловить спікера на слові й питає незручне" },
  ];
  return (
    <Win title="Щорічна конференція. Остаточна версія (3).ppt" g={g} timer={false}>
      <div className="flex h-full flex-col justify-center gap-6 px-12" data-testid="pp-intro">
        <div className="text-center">
          <Head className="text-6xl text-[#1f5a5c]">Паверпоінтер</Head>
          <p className="mt-1 text-2xl font-bold">Доповідь на тему, про яку ніхто нічого не знає. Доповідач теж</p>
        </div>
        <div className="grid grid-cols-3 gap-6">
          {steps.map((s, i) => (
            <div key={s.title} className="pw-badge relative px-5 pt-8 pb-5" style={{ transform: `rotate(${[-1.2, 0.8, -0.6][i]}deg)` }}>
              <span className="absolute top-2.5 left-1/2 h-3 w-14 -translate-x-1/2 rounded-full border-3 border-[#1c1a17] bg-[#cfc39c]" />
              <h3 className="font-display text-3xl font-black text-[#a8281c]">{s.title}</h3>
              <p className="mt-1 text-[23px] leading-snug font-bold">{s.text}</p>
            </div>
          ))}
        </div>
        <p className="text-center text-2xl font-bold">
          {g.mode === "short" ? "Сьогодні коротка програма: по чотири слайди на доповідь, і до кави" : "Наприкінці спільна доповідь, слайд вечора й нагороди, які вигадаєте самі"}
        </p>
      </div>
    </Win>
  );
}

function Snap({ g }: { g: PPPublic }) {
  const total = Object.values(g.photos).reduce((s, n) => s + n, 0);
  return (
    <Win title="Вставка — Рисунок — З телефона" g={g}>
      <div className="flex h-full flex-col justify-center gap-5 px-14" data-testid="pp-snap">
        <Head className="max-w-[800px] text-[46px]">Здайте фото для слайдів, до {PP_PHOTOS} від кожного</Head>
        <p className="max-w-[34ch] text-3xl leading-snug font-bold">Вміст холодильника, дивна шухляда, старий скриншот. Пояснювати це доведеться комусь іншому</p>
        <p className="text-3xl font-black">
          Уже здано: <span className="font-display text-5xl text-[#a8281c]">{total}</span>
        </p>
      </div>
    </Win>
  );
}

const EXAMPLES: [string, string, string][] = [
  ["Чому я більше ніколи не ", "позичатиму дриль", ""],
  ["П'ять ознак того, що ваш сусід — ", "переодягнений гусак", ""],
  ["", "Мокрий светр", " як модель сучасного бізнесу"],
];
function Titles({ g }: { g: PPPublic }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => x + 1), 6500);
    return () => clearInterval(id);
  }, []);
  const [a, fill, b] = EXAMPLES[i % EXAMPLES.length];
  return (
    <Win title="Теми доповідей.doc" g={g}>
      <div className="flex h-full flex-col justify-center gap-7 px-14" data-testid="pp-titles">
        <Head className="max-w-[860px] text-[46px]">Допишіть на телефонах дві теми й один факт</Head>
        <motion.p key={i} {...phaseIn} className="pw-plate px-8 py-6 text-center text-[34px] leading-snug font-black text-balance">
          {a}
          <span className="bg-[#ffd65a] px-2">{fill}</span>
          {b}
        </motion.p>
        <p className="text-[26px] leading-snug font-bold">Свою тему ви не отримаєте, її захищатиме хтось інший. Факт може потрапити на слайд: автору +{PP_POINTS.fact}</p>
      </div>
    </Win>
  );
}

function Pick({ g, who }: Props) {
  return (
    <Win title={`Доповідь ${g.talk} з ${g.totalTalks}`} g={g}>
      <div className="flex h-full flex-col justify-center gap-5 px-10" data-testid="pp-pick">
        <Head className="max-w-[600px] text-[40px]">{who(g.speaker)?.name} обирає, про що говорити</Head>
        <p className="text-[27px] leading-snug font-bold">
          Слайди підкладає {who(g.assistant)?.name}. Дякувати чи скаржитись — туди ж
        </p>
        <p className="pw-plate px-5 py-3 text-2xl leading-snug font-bold">
          Зала, ставте на три фрази, які точно прозвучать. Почуєте — тисніть, за кожну +{PP_POINTS.hunch}
        </p>
      </div>
    </Win>
  );
}

function Ready({ g }: { g: PPPublic }) {
  return (
    <motion.div {...phaseIn} className="relative h-full" data-testid="pp-ready">
      <Slide slide={{ kind: "title", text: g.title ?? "" }} look={g.look} genre={g.genre?.title} />
      <div className="absolute inset-x-0 bottom-0 border-t-4 border-[#1c1a17] bg-[#fffdf5] px-6 py-2.5 text-center text-2xl leading-snug font-bold text-balance">
        У ролі: {g.genre?.role}. {g.genre?.brief}
      </div>
    </motion.div>
  );
}

/** Слайд на полотні: ефект появи, маркер, неполадки */
function LiveSlide({ g, who, ink }: Props & { ink: Ink[] }) {
  const s = g.slide;
  if (!s) return null;
  const key = `${g.phase}-${g.talk}-${g.slideIndex}`;
  const pen = `${g.talk}-${g.slideIndex}|`;
  const relay = g.phase === "relay";
  return (
    <CrookedByAlbatross>
      <Enter key={key} fx={g.fx} still={s.kind === "title" && !relay}>
        <Slide
          slide={s}
          look={g.look}
          title={g.title}
          genre={g.genre?.title}
          speaker={who(g.speaker)?.name}
          byName={who(s.by)?.name}
          number={relay ? (g.relay?.at ?? 0) + 1 : g.slideIndex + 1}
          total={relay ? g.relay?.total : g.kinds.length}
        />
        {!relay && (
          <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" data-testid="pp-ink" aria-hidden>
            {ink
              .filter((i) => i.key.startsWith(pen))
              .map((i) => (
                <polyline key={i.key} points={i.p.join(" ")} fill="none" stroke={PP_INKS[i.c]} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              ))}
          </svg>
        )}
      </Enter>
      {g.glitch && (
        <motion.div {...phaseIn} className="absolute inset-0 grid place-items-center bg-[#14306e] text-white" data-testid="pp-glitch">
          <div className="flex max-w-[640px] flex-col items-center gap-6 text-center">
            <svg viewBox="0 0 100 100" className="w-28" aria-hidden>
              <g className="pw-gear" fill="#ffd65a" stroke="#1c1a17" strokeWidth="3.5">
                {Array.from({ length: 8 }, (_, i) => (
                  <rect key={i} x="43" y="6" width="14" height="20" rx="2" transform={`rotate(${i * 45} 50 50)`} />
                ))}
                <circle cx="50" cy="50" r="30" />
                <circle cx="50" cy="50" r="11" fill="#14306e" />
              </g>
            </svg>
            <Head className="text-4xl">{g.glitch.text}</Head>
            <p className="text-2xl font-bold">Доповідач тим часом розважає залу</p>
          </div>
        </motion.div>
      )}
    </CrookedByAlbatross>
  );
}

function Enter({ fx, still, children }: { fx: PPFx; still: boolean; children: ReactNode }) {
  const tiles = fx === "blinds" ? [1, 9] : fx === "checker" ? [12, 7] : null;
  const [n, m] = tiles ?? [0, 0];
  return (
    <div className={`relative ${still || tiles ? "" : `pw-fx-${fx}`}`}>
      {children}
      {!still && tiles && (
        <div className="pw-tiles" data-fx={fx} style={{ gridTemplateColumns: `repeat(${n}, 1fr)`, gridTemplateRows: `repeat(${m}, 1fr)` }}>
          {Array.from({ length: n * m }, (_, i) => (
            <i key={i} style={{ animationDelay: `${fx === "blinds" ? 0 : ((i % n) + Math.floor(i / n)) * 0.03}s` }} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Крила сцени: трибуна, пульт, оплескомір, репліка бота */
function Wing({ g, who, talk }: Props & { talk: boolean }) {
  const live = g.phase === "present" || g.phase === "relay";
  const timer = useMemo(() => (live && g.slideEndsAt ? { endsAt: g.slideEndsAt, duration: 15_000 } : null), [live, g.slideEndsAt]);
  const { fraction } = useCountdown(timer, g.serverNow);
  const speaker = who(g.speaker);
  const relay = g.phase === "relay" || g.phase === "relayIntro";
  return (
    <>
      <div className="absolute top-[198px] left-[8px]">
        <Speaker p={speaker} talking={live && (!g.say || talk)} lamp={timer ? Math.min(1, fraction) : null} />
      </div>
      {speaker && (
        <div className="pw-plate absolute top-[482px] left-[14px] z-3 max-w-[205px] truncate px-3 py-0.5 text-lg font-black" data-testid="pp-name">
          {speaker.name}
        </div>
      )}
      {g.genre && live && !relay && (
        <div className="pw-chip absolute top-[116px] left-[12px] w-[196px] px-2 py-1 text-center text-base leading-tight font-black text-balance" data-testid="pp-genre">
          {g.genre.title}
        </div>
      )}
      <div className="absolute top-[18px] right-[12px] w-[200px]">
        <Gauge meter={live ? g.meter : 50} boost={live && g.boost} className="w-full" />
        {live && g.slide && (
          <p className="pw-plate mt-2 px-2 py-1 text-center text-base leading-tight font-black" data-testid="pp-kind">
            {KIND_NAMES[g.slide.kind]}
            <span className="block text-sm font-bold">{relay ? `${(g.relay?.at ?? 0) + 1} з ${g.relay?.total}` : `слайд ${g.slideIndex + 1} з ${g.kinds.length}`}</span>
          </p>
        )}
      </div>
      {!relay && (
        <>
          <div className="absolute top-[300px] right-[14px]">
            <Assistant p={who(g.assistant)} busy={g.phase === "present" && !g.nextReady} />
          </div>
          <div className="pw-plate absolute top-[482px] right-[14px] z-3 max-w-[205px] truncate px-3 py-0.5 text-lg font-black">{who(g.assistant)?.name}</div>
        </>
      )}
      {live && g.say && !g.glitch && !g.spot && (
        <div key={g.say} className="pw-bubble top-[492px] left-[250px] z-4 max-w-[780px] px-4 py-1 text-xl leading-tight" data-testid="pp-say">
          {g.say}
        </div>
      )}
      {g.spot && (
        <div className="absolute inset-x-0 top-[490px] z-4 flex justify-center">
          <p className="pw-chip pw-pop max-w-[800px] px-5 py-1 text-center text-[22px] leading-tight font-black text-balance" data-testid="pp-spot">
            {g.spot.say ? `${who(g.spot.id)?.name}: ${g.spot.say}` : `Питання переходить у залу. Відповідає ${who(g.spot.id)?.name}!`}
          </p>
        </div>
      )}
      <Heard g={g} who={who} />
    </>
  );
}

/** Хтось із зали почув свою фразу: стрічка на кілька секунд */
function Heard({ g, who }: Props) {
  const [show, setShow] = useState<PPPublic["heard"][number] | null>(null);
  const n = g.heard.length;
  useEffect(() => {
    if (!n || g.phase !== "present") return setShow(null);
    setShow(g.heard[n - 1]);
    sfx.coin();
    const id = setTimeout(() => setShow(null), 3200);
    return () => clearTimeout(id);
  }, [n, g.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!show || g.spot || g.say) return null;
  return (
    <div className="absolute inset-x-0 top-[492px] z-4 flex justify-center">
      <p key={n} className="pw-plate pw-pop max-w-[800px] px-5 py-1 text-center text-xl leading-tight font-black text-balance" data-testid="pp-heard">
        {who(show.by)?.name}: ставка «{show.text.replace(/«(.+?)»/g, "„$1“")}» зіграла!
      </p>
    </div>
  );
}

function Comments({ g, who }: Props) {
  return (
    <Win title="Зворотний зв'язок" g={g}>
      <div className="flex h-full flex-col justify-center gap-4 px-14" data-testid="pp-comments">
        <Head className="max-w-[900px] text-[42px]">Пишіть відгуки. Чесні або добрі, оберіть одне</Head>
        <MoodGraph history={g.history} marks={[]} className={`self-start ${g.heard.length > 4 ? "h-[96px]" : "h-[136px]"}`} />
        {g.heard.length > 0 ? (
          <div>
            <p className="text-xl font-bold">Почуто за доповідь. {who(g.speaker)?.name} може заперечити щось одне:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {g.heard.slice(0, 7).map((h, i) => (
                <span key={i} className={`pw-plate max-w-[480px] truncate px-3 py-1 text-lg font-bold ${h.struck ? "line-through opacity-50" : ""}`}>
                  {who(h.by)?.name}: {h.text}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-2xl font-bold">Найкращий відгук обере {who(g.speaker)?.name}: автору +{PP_POINTS.favourite}</p>
        )}
      </div>
    </Win>
  );
}

function Review({ g, who }: Props) {
  const r = g.result;
  if (!r) return null;
  const many = r.comments.length > 4;
  const crowd = r.comments.length > 5;
  return (
    <Win title={`Звіт: ${r.title}`} g={g} timer={false}>
      <div className={`grid h-full px-8 py-4 ${crowd ? "grid-cols-[340px_1fr] gap-6" : "grid-cols-[430px_1fr] gap-7"}`} data-testid="pp-review">
        <div className="flex min-h-0 flex-col justify-center gap-3">
          <div className="flex items-center gap-4">
            <Avatar avatar={who(r.speaker)?.avatar ?? 0} size={72} />
            <div className="min-w-0">
              <p className="truncate text-2xl font-black">{who(r.speaker)?.name}</p>
              <p className="font-display text-5xl leading-none font-black text-[#2c8a45]" data-testid="pp-total">
                +{r.total.toLocaleString("uk")}
              </p>
            </div>
          </div>
          <MoodGraph history={g.history} marks={r.marks} className="w-full" />
          <p className="text-lg leading-snug font-bold text-balance">
            Середній рівень {r.avg}, пік {r.peak}
            {r.ovations.length > 0 && `, стоячи аплодували: ${r.ovations.length}`}
          </p>
          <p className="flex items-center gap-2 text-xl font-black">
            <Avatar avatar={who(r.assistant)?.avatar ?? 0} size={36} />
            <span className="truncate">{who(r.assistant)?.name}</span>
            <span className="text-[#2c8a45]">+{r.assistantPoints.toLocaleString("uk")}</span>
          </p>
        </div>
        <div className={`flex min-h-0 flex-col justify-center ${crowd ? "gap-1.5" : "gap-2.5"}`}>
          {r.comments.length === 0 && <p className="text-center text-3xl font-black text-balance">Жодного відгуку. Мовчання теж рецензія</p>}
          {r.comments.map((c, i) => (
            <motion.div
              key={c.by}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3 + i * 0.35 }}
              className={`pw-plate relative flex items-center gap-3 px-4 ${crowd ? "py-0.5" : many ? "py-1.5" : "py-3"}`}
              style={r.favourite === c.by ? { background: "#ffd65a" } : undefined}
              data-testid="pp-review-comment"
            >
              <Avatar avatar={who(c.by)?.avatar ?? 0} size={many ? 36 : 48} />
              <span className={`min-w-0 flex-1 font-bold ${crowd ? "text-[17px] leading-[1.15]" : many ? "text-xl leading-tight" : "text-[26px] leading-tight text-balance"}`}>{c.text}</span>
              {r.favourite === c.by && <span className="pw-stamp font-display shrink-0 px-2 text-xl font-black">+{PP_POINTS.favourite}</span>}
            </motion.div>
          ))}
        </div>
      </div>
    </Win>
  );
}

function RelayIntro({ g }: { g: PPPublic }) {
  return (
    <Win title="Спільна доповідь" g={g}>
      <div className="flex h-full flex-col justify-center gap-4 px-10" data-testid="pp-relay-intro">
        <p className="text-2xl font-bold">Одна тема на всіх:</p>
        <Head className="max-w-[640px] text-[42px] text-[#a8281c]">{g.title}</Head>
        <p className="text-[26px] leading-snug font-bold">Кожному дістанеться один слайд із чужої доповіді. Виходьте по черзі й починайте зі слова «Отже»</p>
      </div>
    </Win>
  );
}

function RelayEnd({ g, who }: Props) {
  const turns = [...(g.relay?.turns ?? [])].sort((a, b) => b.points - a.points);
  const max = Math.max(1, ...turns.map((t) => t.points));
  return (
    <Win title={`Спільна доповідь: ${g.title}`} g={g} timer={false}>
      <div className="flex h-full flex-col justify-center gap-4 px-14" data-testid="pp-relay-end">
        <Head>Хто витягнув спільну доповідь</Head>
        <div className="flex flex-col gap-2">
          {turns.map((t, i) => (
            <div key={t.id} className="flex items-center gap-4">
              <Avatar avatar={who(t.id)?.avatar ?? 0} size={36} />
              <span className="w-52 truncate text-2xl font-black">{who(t.id)?.name}</span>
              <span className="h-7 min-w-0 flex-1">
                <span className="block h-full border-3 border-[#1c1a17]" style={{ width: `${(t.points / max) * 100}%`, background: i ? "#7fb0c9" : "#ffd65a" }} />
              </span>
              <span className="font-display w-24 text-right text-2xl font-black">+{t.points}</span>
            </div>
          ))}
        </div>
      </div>
    </Win>
  );
}

function AwardsWrite({ g }: { g: PPPublic }) {
  return (
    <Win title="Дипломи.doc" g={g}>
      <div className="flex h-full flex-col justify-center gap-6 px-14" data-testid="pp-awards-write">
        <Head className="max-w-[860px] text-[46px]">Вигадайте нагороду й вручіть її комусь</Head>
        <p className="max-w-[40ch] text-3xl leading-snug font-bold">«За впевненість без підстав», «Найдовша пауза», «Приз за лебедя». Собі не можна</p>
        <p className="text-3xl font-black">
          Кожна нагорода: <span className="text-[#2c8a45]">+{PP_POINTS.award}</span>
        </p>
      </div>
    </Win>
  );
}

function AwardsShow({ g, who }: Props) {
  // Спершу слайд вечора, далі дипломи по одному
  const steps = (g.best ? 1 : 0) + g.awards.length;
  const total = (g.timer?.duration ?? 1) - 3000;
  const { fraction } = useCountdown(g.timer, g.serverNow);
  const first = g.best ? 5500 / (5500 + g.awards.length * 3500) : 0;
  const past = ((1 - fraction) * (g.timer?.duration ?? 1)) / Math.max(1, total);
  const shown = g.best && past < first ? 0 : Math.min(steps, Math.floor(((past - first) / Math.max(0.001, 1 - first)) * g.awards.length) + 1);
  const best = g.best && shown === 0;
  useEffect(() => {
    if (best) sfx.fanfare(), burst({ x: 0.5, y: 0.4, power: 1 });
    else if (shown > 0 && shown <= g.awards.length) sfx.stamp(), burst({ x: 0.5, y: 0.5, power: 0.5 });
  }, [shown, best]); // eslint-disable-line react-hooks/exhaustive-deps
  if (best && g.best) {
    const b = g.best;
    return (
      <Win title="Слайд вечора" g={g} timer={false}>
        <div className="grid h-full grid-cols-[640px_1fr] items-center gap-8 px-8" data-testid="pp-best">
          <div className="border-5 border-[#1c1a17]">
            <Slide slide={b.slide} look={b.look} byName={who(b.slide.by)?.name} />
          </div>
          <div>
            <Head className="text-[44px] text-[#a8281c]">Слайд вечора</Head>
            <p className="mt-2 text-2xl leading-snug font-bold text-balance">{b.title}</p>
            {[b.speaker, b.assistant].map((id) => (
              <p key={id} className="mt-3 flex items-center gap-3 text-2xl font-black">
                <Avatar avatar={who(id)?.avatar ?? 0} size={48} />
                <span className="truncate">{who(id)?.name}</span>
                <span className="text-[#2c8a45]">+{PP_POINTS.best}</span>
              </p>
            ))}
          </div>
        </div>
      </Win>
    );
  }
  const few = g.awards.length <= 3;
  return (
    <Win title="Церемонія нагородження" g={g} timer={false}>
      <div className="flex h-full flex-wrap content-center justify-center gap-5 px-6" data-testid="pp-awards">
        {g.awards.slice(0, Math.max(1, shown)).map((a, i) => (
          <motion.div
            key={a.id}
            initial={{ scale: 1.6, opacity: 0, rotate: 0 }}
            animate={{ scale: 1, opacity: 1, rotate: ((i * 37) % 5) - 2 }}
            transition={{ type: "spring", damping: 13 }}
            className={`pw-diploma flex flex-col items-center justify-center px-5 text-center ${few ? "h-[300px] w-[320px] gap-3" : "h-[196px] w-[252px] gap-1.5"}`}
            data-testid="pp-award"
          >
            <p className="text-sm font-bold">Диплом</p>
            <p className={`font-display leading-tight font-black text-balance text-[#a8281c] ${few ? "text-3xl" : "text-xl"}`}>{a.title}</p>
            <p className="flex max-w-full items-center gap-2 text-xl font-black">
              <Avatar avatar={who(a.playerId)?.avatar ?? 0} size={few ? 52 : 38} />
              <span className="truncate">{who(a.playerId)?.name}</span>
            </p>
            <p className="text-sm font-bold">{a.text}</p>
          </motion.div>
        ))}
      </div>
    </Win>
  );
}

/** Перший ряд: глядачі, а між доповідями — усі, з тим, хто вже впорався */
function Row({ g, players, beat }: { g: PPPublic; players: PlayerView[]; beat: Beat }) {
  const talking = ["pick", "ready", "present"].includes(g.phase);
  const off = talking ? [g.speaker, g.assistant] : g.phase === "relay" ? [g.speaker] : [];
  const row = players.filter((p) => !off.includes(p.id));
  const small = row.length > 6;
  const busy = g.actors.length > 0;
  const n = useRef(0);
  useEffect(() => {
    if (g.done.length > n.current) sfx.pop();
    n.current = g.done.length;
  }, [g.done.length]);
  return (
    <div className="absolute inset-x-6 bottom-0 flex justify-center gap-3" data-testid="pp-row">
      {row.map((p) => (
        <Seat
          key={p.id}
          p={p}
          mood={g.crowd[p.id] ?? 0}
          up={g.standing.includes(p.id) && (g.crowd[p.id] ?? 0) > 1}
          beat={beat[p.id]}
          small={small}
          spot={g.spot?.id === p.id}
          foot={
            busy && g.actors.includes(p.id)
              ? g.done.includes(p.id)
                ? "готово"
                : g.phase === "snap"
                  ? `фото: ${g.photos[p.id] ?? 0}`
                  : "пише…"
              : g.phase === "comments" && p.id === g.speaker
                ? "хвилюється"
                : null
          }
        />
      ))}
    </div>
  );
}

function CrookedByAlbatross({ children }: { children: ReactNode }) {
  const [tilt, setTilt] = useState(0);
  useEffect(() => {
    const onAlb = (e: Event) => {
      if ((e as CustomEvent<AlbAct>).detail.el === "pp-slide") setTilt(Math.random() < 0.5 ? -8 : 7);
    };
    window.addEventListener("vk-alb", onAlb);
    return () => window.removeEventListener("vk-alb", onAlb);
  }, []);
  return (
    <motion.div data-alb="pp-slide" className="relative" animate={{ rotate: tilt, y: tilt ? 18 : 0 }} transition={{ type: "spring", stiffness: 260, damping: 7 }} style={{ transformOrigin: tilt < 0 ? "15% 0%" : "85% 0%" }}>
      {children}
    </motion.div>
  );
}

/** Звуки зали: оплески, коли шкала злітає, хропіння, коли падає */
function useSounds(g: PPPublic | null) {
  const prev = useRef("");
  const zone = useRef(0);
  const last = useRef(0);
  const flags = useRef("");
  useEffect(() => {
    if (!g) return;
    const live = g.phase === "present" || g.phase === "relay";
    const key = `${g.phase}-${g.talk}-${g.slideIndex}`;
    if (key !== prev.current) {
      const old = prev.current;
      prev.current = key;
      if (live) (g.slideIndex ? sfx.whoosh : sfx.press)();
      else if (g.phase === "ready") sfx.drumroll();
      else if (g.phase === "comments" && old) sfx.applause();
      else if (g.phase === "review") ((g.result?.avg ?? 0) >= 55 ? sfx.fanfare : sfx.trombone)();
      else if (g.phase === "relayIntro") sfx.gong();
      else if (g.phase === "relayEnd") sfx.applause(), burst({ x: 0.5, y: 0.3, power: 0.6 });
    }
    const f = `${g.boost}|${g.glitch?.text ?? ""}|${g.spot?.id ?? ""}`;
    if (f !== flags.current) {
      const [b, gl, sp] = flags.current.split("|");
      flags.current = f;
      if (g.boost && b !== "true") sfx.applause(), sfx.victory(), burst({ x: 0.5, y: 0.6, power: 1.1 });
      if (g.glitch && !gl) sfx.zap();
      if (g.spot && !sp) sfx.gasp();
    }
    if (!live) return void (zone.current = 0);
    const z = g.meter >= 80 ? 1 : g.meter <= 22 ? -1 : g.meter > 35 && g.meter < 65 ? 0 : zone.current;
    if (z !== zone.current) {
      zone.current = z;
      if (z && Date.now() - last.current > 5000) {
        last.current = Date.now();
        (z > 0 ? sfx.applause : () => sfx.snore())();
      }
    }
  }, [g]);
}
