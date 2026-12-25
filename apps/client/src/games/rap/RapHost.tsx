import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { phaseIn } from "../../lib/phase";
import { RAP_BRAVE_BONUS, RAP_CYPHER_VOTE, RAP_RHYME_BONUS, RAP_VOTE_POINTS, type RapPublic, type RapResultItem } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { useNarration } from "../../lib/speech";
import { useMusicDuck, useMusicHold } from "../../lib/music";
import { rapLine } from "../narration";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { Timer, TimerBar } from "../../components/Timer";
import { sfx } from "../../lib/sfx";
import { celebrate } from "../../lib/confetti";
import { once } from "../../lib/once";
import { FinalHost } from "../Final";
import { Chip, DoneRow, RotatingHint, Scores } from "../common";
import type { HostGameProps } from "../types";
import { Cap, Circle, Crown, Fist, Mic, Pen, Vinyl } from "./art";
import { useElapsed, usePerformance } from "./flow";
import { Scene, Words } from "./Scene";
import "./rap.css";

type ById = Map<string, PlayerView>;
type Nick = (id: string) => string;

export const ROUND_ART = { blind: Pen, cypher: Circle, battle: Fist };

export function RapHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<RapPublic>(state);
  if (!g) return null;
  return <Show g={g} room={room} state={state} players={players} />;
}

function Show({ g, room, state, players }: HostGameProps & { g: RapPublic }) {
  const byId: ById = new Map(players.map((p) => [p.id, p]));
  const nick: Nick = (id) => g.nicks[id] ?? byId.get(id)?.name ?? "";
  const elapsed = useElapsed(g, !!state.paused);
  usePerformance(g, g.performance, elapsed, !!state.paused);
  // На виступі ТВ грає власний біт, тож фонова музика мовчить
  useMusicHold(g.phase === "perform");
  useMusicDuck(0.3);
  useNarration(rapLine(g, byId));
  const live = g.phase === "stage" || g.phase === "perform";
  const kind = g.roundInfo?.kind;

  return (
    <div className="flex flex-1 flex-col gap-4">
      {["write", "vote", "result"].includes(g.phase) && (
        <div className="flex items-center gap-3">
          <Chip>
            Раунд {g.round}/{g.totalRounds}
          </Chip>
          {g.roundInfo && <Chip className="bg-cream text-ink">{g.roundInfo.title}</Chip>}
        </div>
      )}
      <motion.div key={live ? `p-${g.round}-${g.performance?.index}` : `${g.phase}-${g.round}-${g.step}`} {...phaseIn} className="flex flex-1 flex-col">
        {g.phase === "intro" && <Intro g={g} />}
        {g.phase === "nick" && <Nicks g={g} players={players} />}
        {g.phase === "roundIntro" && <RoundIntro g={g} byId={byId} nick={nick} />}
        {g.phase === "write" && <Write g={g} players={players} byId={byId} nick={nick} />}
        {live && g.performance && <Scene g={g} byId={byId} elapsed={elapsed} />}
        {g.phase === "vote" && <Vote g={g} players={players} byId={byId} nick={nick} />}
        {g.phase === "result" && (kind === "blind" ? <HitParade g={g} byId={byId} nick={nick} /> : <Verdict g={g} byId={byId} nick={nick} />)}
        {g.phase === "scores" && <Scores gained={g.gained} players={players} title={`Рахунок після раунду «${g.roundInfo?.title ?? ""}»`} />}
        {g.phase === "final" && <FinalHost players={players} room={room} awards={g.awards} />}
      </motion.div>
    </div>
  );
}

function Head({ title, text, g, sound = true }: { title: string; text: string; g: RapPublic; sound?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div>
        <h2 className="font-display text-outline text-5xl font-black text-sun">{title}</h2>
        <p className="mt-1 text-xl font-bold text-cream/70">{text}</p>
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={100} sound={sound} />
    </div>
  );
}

// ---------- Вступ ----------

function Intro({ g }: { g: RapPublic }) {
  useEffect(() => once(`rap-intro-${g.serverNow}`, sfx.horn), [g.serverNow]);
  const rounds = [
    [Pen, "Наосліп", "Впиши слова за підказками. Трек складеться сам, а що вийшло — почуєш на сцені", "var(--color-sun)", -2],
    [Circle, "Сайфер", "Гра кидає рядок, а кожен закінчує його в риму. Голосуємо, не знаючи, де чий", "var(--color-mint)", 1.5],
    [Fist, "Батл", "Один на один. Зброя — зізнання суперника, тож пильнуй, у чому зізнаєшся", "var(--color-pink)", -1],
  ] as const;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-7 text-center">
      <motion.div initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: -2 }} transition={{ type: "spring", damping: 11 }} className="flex items-center gap-6">
        <Mic className="h-32 w-32" />
        <div className="text-left">
          <h1 className="font-display text-outline text-8xl font-black text-sun">Енімем</h1>
          <p className="mt-1 text-2xl font-bold text-cream/70">рими під біт і батл на особисте</p>
        </div>
      </motion.div>
      <div className="grid max-w-6xl grid-cols-3 gap-6">
        {rounds.map(([Art, title, text, color, tilt], i) => (
          <motion.div
            key={title}
            initial={{ y: 60, opacity: 0, rotate: 0 }}
            animate={{ y: 0, opacity: 1, rotate: tilt }}
            transition={{ delay: 0.4 + i * 0.35, type: "spring", damping: 13 }}
            className="sticker flex flex-col items-center gap-2 p-5 text-ink"
            style={{ background: color }}
          >
            <Art className="h-20 w-20" />
            <span className="font-display text-3xl font-black">{title}</span>
            <span className="text-xl leading-snug font-bold">{text}</span>
          </motion.div>
        ))}
      </div>
      <p className="text-2xl font-bold">Не на сцені? Плескай у долю на телефоні: зал у ритмі приносить бали і тобі, і виконавцю</p>
      <div className="w-full max-w-xl">
        <TimerBar timer={g.timer} serverNow={g.serverNow} />
      </div>
    </div>
  );
}

// ---------- Псевдоніми й досьє ----------

function Nicks({ g, players }: { g: RapPublic; players: PlayerView[] }) {
  const count = Object.keys(g.nicks).length;
  const prev = useRef(count);
  useEffect(() => {
    if (count > prev.current) sfx.pop();
    prev.current = count;
  }, [count]);
  return (
    <div className="flex flex-1 flex-col gap-7">
      <Head g={g} title="Хто ви на сцені?" text="Склейте псевдонім із двох половинок і чесно дайте відповідь на два питання. У батлі знадобиться" />
      <div className={`mx-auto grid w-full max-w-6xl gap-5 ${players.length > 4 ? "grid-cols-4" : "grid-cols-2 xl:grid-cols-4"}`}>
        {players.map((p, i) => {
          const n = g.nicks[p.id];
          const done = g.done.includes(p.id);
          return (
            <div
              key={p.id}
              className={`sticker flex flex-col items-center gap-1.5 p-4 text-center ${n ? "bg-cream text-ink" : "bg-night-2 text-cream"}`}
              style={{ rotate: `${[-1.5, 1, -1, 1.5][i % 4]}deg` }}
            >
              <div className="relative">
                <Avatar avatar={p.avatar} size={64} seed={p.joinedAt} bob={!!n} dimmed={!n} />
                {n && <Cap className="absolute -top-4 left-1 w-14 -rotate-6" color={["#ff4d6d", "#43d9c8", "#b18cff", "#ffc53d"][i % 4]} />}
              </div>
              <div className="text-base font-bold opacity-60">{p.name}</div>
              <div className={`font-display text-xl leading-tight font-black break-words ${n ? "" : "text-cream/50"}`}>{n ?? "обирає…"}</div>
              {n && <div className="text-sm font-bold opacity-70">{done ? "досьє закрито" : "зізнається…"}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Раунд ----------

function RoundIntro({ g, byId, nick }: { g: RapPublic; byId: ById; nick: Nick }) {
  useEffect(() => once(`rap-round-${g.round}-${g.serverNow}`, sfx.gong), [g.round, g.serverNow]);
  const r = g.roundInfo!;
  const Art = ROUND_ART[r.kind];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 10 }}>
        <Art className={r.kind === "battle" ? "h-28 w-28" : "h-44 w-44"} />
      </motion.div>
      <div className="font-display text-2xl font-black text-cream/60">
        Раунд {g.round} з {g.totalRounds}
      </div>
      <h2 className="font-display text-outline text-7xl font-black text-sun">{r.title}</h2>
      <p className="text-3xl font-bold">{r.text}</p>
      {r.kind === "battle" && <Pairs g={g} byId={byId} nick={nick} />}
    </div>
  );
}

/** Хто з ким у батлі */
function Pairs({ g, byId, nick }: { g: RapPublic; byId: ById; nick: Nick }) {
  return (
    <div className={`mt-2 grid gap-4 ${g.battles.length > 1 ? "grid-cols-2" : ""}`} data-testid="rap-pairs">
      {g.battles.map((b, i) => (
        <motion.div key={i} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.15 }} className="sticker flex items-center justify-center gap-3 bg-night-2 px-5 py-3 text-xl font-black">
          {b.map((id, k) => {
            const p = byId.get(id);
            return (
              <span key={id} className="flex items-center gap-3">
                {k > 0 && <Fist className="h-9 w-9" />}
                {p && <Avatar avatar={p.avatar} size={44} seed={p.joinedAt} />}
                <span className="max-w-52 text-left leading-tight">{nick(id)}</span>
              </span>
            );
          })}
        </motion.div>
      ))}
    </div>
  );
}

// ---------- Пишемо ----------

const HINTS = {
  blind: [
    "Пишіть перше, що спаде на думку, — так смішніше",
    "Відмінок підказує питання: «Чим?» — то «холодцем», а не «холодець»",
    `Живий звук — +${RAP_BRAVE_BONUS} за сміливість`,
  ],
  cypher: [`Рима дає +${RAP_RHYME_BONUS}, навіть якщо за рядок ніхто не проголосує`, "Застрягли? Торкніться слова-підказки", "Коротко краще: рядок має лягти в такт"],
  battle: ["Банк батлу ділиться за голосами залу", "«Ого!» від залу — теж бали", "Живий звук у батлі так само дає бонус"],
};

function Write({ g, players, byId, nick }: { g: RapPublic; players: PlayerView[]; byId: ById; nick: Nick }) {
  const actors = players.filter((p) => g.actors.includes(p.id));
  const kind = g.roundInfo!.kind;
  const [title, text] =
    kind === "blind"
      ? ["Пишемо наосліп", "Слова — на телефонах. Що з них вийде, дізнаємось на сцені"]
      : kind === "cypher"
        ? ["Закінчіть рядок", "Двічі, в риму, на телефоні. Автори — таємниця до кінця голосування"]
        : g.step === 1
          ? ["Готуйте диси", "На телефоні — три зачини про суперника. Оберіть один і добийте в риму"]
          : ["Час відповіді", "На телефоні — що про вас щойно написали. Не мовчіть"];
  return (
    <div className="flex flex-1 flex-col gap-6">
      <Head g={g} title={title} text={text} />
      <div className="flex flex-1 flex-col items-center justify-center gap-5">
        {kind === "blind" && <Vinyl className="h-52 w-52 motion-safe:animate-spin [animation-duration:4s]" />}
        {kind === "cypher" &&
          g.openers.map((o, i) => (
            <motion.div key={o} initial={{ x: i ? 60 : -60, opacity: 0 }} animate={{ x: 0, opacity: 1, rotate: i ? 0.8 : -0.8 }} className="sticker w-full max-w-5xl bg-cream px-8 py-5 text-3xl font-black text-ink">
              {o}
              <div className="mt-3 h-1.5 w-2/3 rounded-full bg-ink/25" />
            </motion.div>
          ))}
        {kind === "battle" && <Pairs g={g} byId={byId} nick={nick} />}
        <RotatingHint key={kind} lines={HINTS[kind]} />
      </div>
      <DoneRow done={g.done} players={actors} label="Готові:" />
    </div>
  );
}

// ---------- Голосування ----------

/** Хто вже проголосував: дрібно, коли варіантів багато й місця мало */
function Voted({ g, actors }: { g: RapPublic; actors: PlayerView[] }) {
  if (g.ballot.length <= 4) return <DoneRow done={g.done} players={actors} label="Проголосували:" />;
  return (
    <div className="flex items-center gap-2 text-lg font-bold text-cream/70">
      Проголосували: {g.done.length} з {actors.length}
      {actors.map((p) => (
        <Avatar key={p.id} avatar={p.avatar} size={30} seed={p.joinedAt} dimmed={!g.done.includes(p.id)} />
      ))}
    </div>
  );
}

function Vote({ g, players, byId, nick }: { g: RapPublic; players: PlayerView[]; byId: ById; nick: Nick }) {
  const actors = players.filter((p) => g.actors.includes(p.id));
  const kind = g.roundInfo!.kind;
  const many = g.ballot.length > 4;
  const [title, text] =
    kind === "blind"
      ? ["Чий трек найкращий?", `${g.votesEach > 1 ? "У кожного два голоси" : "У кожного один голос"}, +${RAP_VOTE_POINTS} за голос. За себе не можна`]
      : kind === "cypher"
        ? ["Чия рима найкраща?", `Голосуйте за рядок: +${RAP_CYPHER_VOTE} за голос. Чий він — скажемо потім`]
        : ["Хто бере батл?", g.ballot.length > 2 ? "Голосують усі, але не за себе" : "Вирішує зал: дуелянти мовчать"];
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Head g={g} title={title} text={text} />
      {g.opener && <div className="sticker-sm self-start bg-cream px-5 py-2 text-2xl font-black text-ink">{g.opener}</div>}
      <div className={`grid flex-1 content-center gap-3 ${kind === "battle" && g.ballot.length > 2 ? "grid-cols-3" : "grid-cols-2"}`} data-testid="rap-ballot">
        {g.ballot.map((b, i) => {
          const a = b.author ? byId.get(b.author) : null;
          return (
            <motion.div key={b.id} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.06 }} className={`sticker flex flex-col justify-center bg-night-2 px-4 ${many ? "py-1.5" : "gap-1.5 py-3"}`}>
              {a && (
                <div className="flex items-center gap-2">
                  <Avatar avatar={a.avatar} size={many ? 30 : 38} seed={a.joinedAt} />
                  <span className="font-display min-w-0 truncate text-xl font-black text-sun">{nick(a.id)}</span>
                  {b.title && <span className="min-w-0 truncate text-base font-bold text-cream/60">«{b.title}»</span>}
                </div>
              )}
              {b.lines.map((l, k) => (
                <div key={k} className={`leading-snug font-bold ${kind === "cypher" ? (many ? "text-xl" : "text-2xl") : "text-lg"} ${kind === "battle" && k % 2 === 0 ? "text-cream/60" : ""}`}>
                  <Words line={kind === "cypher" ? l.map((s) => ({ t: s.t })) : l.map((s) => ({ t: s.t, n: false }))} />
                </div>
              ))}
            </motion.div>
          );
        })}
      </div>
      <Voted g={g} actors={actors} />
    </div>
  );
}

// ---------- Результати ----------

function useFanfare(g: RapPublic) {
  useEffect(
    () =>
      once(`rap-result-${g.timer?.endsAt}`, () => {
        sfx.fanfare();
        if (g.results.some((r) => r.winner)) celebrate(1500);
      }),
    [g.timer?.endsAt], // eslint-disable-line react-hooks/exhaustive-deps
  );
}

function Voters({ r, byId, size = 36 }: { r: RapResultItem; byId: ById; size?: number }) {
  return (
    <div className="flex -space-x-2">
      {r.voters.map((v) => {
        const p = byId.get(v);
        return p ? <Avatar key={v} avatar={p.avatar} size={size} seed={p.joinedAt} /> : null;
      })}
    </div>
  );
}

const bonuses = (r: RapResultItem) =>
  [r.rhyme && `рима +${r.rhyme}`, r.oho && `«Ого!» +${r.oho}`, r.crowd && `зал у ритмі +${r.crowd}`, r.brave && `живий звук +${r.brave}`].filter(Boolean).join(" · ");

function HitParade({ g, byId, nick }: { g: RapPublic; byId: ById; nick: Nick }) {
  useFanfare(g);
  const tight = g.results.length > 5;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <h2 className="font-display text-outline text-5xl font-black text-sun">Хіт-парад раунду</h2>
      <div className={`grid gap-3 ${tight ? "grid-cols-2" : ""}`}>
        {g.results.map((r, i) => {
          const a = byId.get(r.author);
          return (
            <motion.div
              key={r.id}
              initial={{ x: -60, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: (g.results.length - i) * 0.25 }}
              className={`sticker flex items-center gap-3 px-4 py-2.5 ${r.winner ? "bg-sun text-ink" : "bg-night-2"}`}
            >
              <span className="font-display flex w-10 shrink-0 justify-center text-2xl font-black">{r.winner ? <Crown className="w-10" /> : i + 1}</span>
              {a && <Avatar avatar={a.avatar} size={48} seed={a.joinedAt} />}
              <div className="min-w-0 flex-1">
                <div className="font-display truncate text-2xl font-black">{nick(r.author)}</div>
                <div className="truncate text-base font-bold opacity-75">
                  {[`«${r.title}»`, r.feat && `фіт ${nick(r.feat.by)}${r.feat.points ? ` +${r.feat.points}` : ""}`, bonuses(r)].filter(Boolean).join(" · ")}
                </div>
              </div>
              <Voters r={r} byId={byId} />
              <span className="font-display text-2xl font-black">+{r.points.toLocaleString("uk")}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/** Сайфер і батл: автори розкриваються разом із балами */
function Verdict({ g, byId, nick }: { g: RapPublic; byId: ById; nick: Nick }) {
  useFanfare(g);
  const battle = g.roundInfo!.kind === "battle";
  const many = g.results.length > 4;
  const wins = g.results.filter((r) => r.winner);
  const title = !wins.length ? "Зал мовчить" : wins.length > 1 ? "Нічия!" : battle ? `Батл бере ${nick(wins[0].author)}` : `Коло бере ${nick(wins[0].author)}`;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <h2 className="font-display text-outline text-5xl leading-tight font-black text-sun" data-testid="rap-verdict">
        {title}
      </h2>
      {g.opener && <div className="sticker-sm self-start bg-cream px-5 py-2 text-2xl font-black text-ink">{g.opener}</div>}
      <div className={`grid flex-1 content-center gap-3 ${battle && g.results.length > 2 ? "grid-cols-3" : "grid-cols-2"}`}>
        {g.results.map((r, i) => {
          const a = byId.get(r.author);
          return (
            <motion.div key={r.id} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.12 }} className={`sticker flex flex-col px-4 ${many ? "py-1.5" : "gap-1.5 py-3"} ${r.winner ? "bg-sun text-ink" : "bg-night-2"}`}>
              <div className="flex items-center gap-2">
                {a && <Avatar avatar={a.avatar} size={battle ? 64 : many ? 30 : 40} seed={a.joinedAt} />}
                <span className="font-display min-w-0 flex-1 truncate text-xl font-black">{nick(r.author)}</span>
                {many && <Voters r={r} byId={byId} size={26} />}
                {r.winner && <Crown className="w-9 shrink-0" />}
                <span className="font-display text-2xl font-black">+{r.points.toLocaleString("uk")}</span>
              </div>
              {(battle ? [r.lines[1], r.lines[3]].filter(Boolean) : r.lines).map((l, k) => (
                <div key={k} className={`leading-snug font-bold ${many ? "text-lg" : "text-xl"}`}>
                  {l.map((s) => s.t).join("")}
                  {many && r.rhyme > 0 && <span className="text-base opacity-75"> · рима +{r.rhyme}</span>}
                </div>
              ))}
              {!many && (
                <div className="flex min-h-9 items-center justify-between gap-3">
                  <span className="text-base font-bold opacity-75">{bonuses(r)}</span>
                  <Voters r={r} byId={byId} size={34} />
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
