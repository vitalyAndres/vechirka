import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { TALE_POINTS, type TaleBookView, type TaleCard, type TaleKind, type TalePublic } from "@vechirka/shared";
import { useGamePublic } from "../../lib/useGame";
import { onSpeaking, useNarration } from "../../lib/speech";
import { useReading, type ReadLine } from "../../lib/reading";
import { phaseIn } from "../../lib/phase";
import { once } from "../../lib/once";
import { sfx } from "../../lib/sfx";
import { burst } from "../../lib/confetti";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { TvStage } from "../../components/TvStage";
import { CutSvg, cutById, findCuts } from "../../components/cutouts";
import { FinalHost } from "../Final";
import { Row, Side, Spread, Tally, fitSize } from "../pages";
import { TALE_KINDS, taleLine } from "../narration";
import type { HostGameProps } from "../types";
import { Cat, Hut, type CatMood } from "./hut";
import { Pop } from "./Pop";
import "./tale.css";

type Get = (id: string | null | undefined) => PlayerView | undefined;
interface Props {
  g: TalePublic;
  who: Get;
}

const pts = (n: number) => `+${n.toLocaleString("uk")}`;

export function TaleHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<TalePublic>(state);
  const byId = new Map(players.map((p) => [p.id, p]));
  const [talk, setTalk] = useState(false);
  useNarration(g ? taleLine(g, byId) : null);
  useSounds(g);
  useEffect(() => {
    const off = onSpeaking(setTalk);
    return () => void off();
  }, []);

  const book = g?.books[g.bookIndex] ?? g?.books[0];
  const reading = g?.phase === "read" || g?.phase === "show";
  const read = useReading({
    on: !!g && reading,
    id: g ? `${g.phase}-${g.round}-${g.bookIndex}` : "",
    timer: g?.timer ?? null,
    serverNow: g?.serverNow ?? 0,
    lineAt: g?.lineAt ?? [],
    lines: () => (g && book ? spoken(g, book) : []),
    onBegin: () => (g?.phase === "show" ? sfx.drumroll() : sfx.chime(2)),
  });

  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  const who: Get = (id) => (id ? byId.get(id) : undefined);
  const lost = g.kind === "ending" && (g.phase === "roundIntro" || g.phase === "write");
  const mood: CatMood = talk ? "talk" : lost ? "lost" : g.phase === "write" || g.phase === "cast" ? "nap" : reading ? "talk" : "calm";
  const p: Props = { g, who };

  return (
    <TvStage name="tale" scene={<Hut />}>
      <div className="absolute top-[100px] left-0 h-[322px] w-[212px]">
        <Cat mood={mood} />
      </div>
      <div className="sk-book top-[14px] left-[218px] h-[490px] w-[878px]" data-testid="tale-book">
        <div className="sk-paper">
        <motion.div key={`${g.phase === "show" || g.phase === "read" ? "read" : g.phase}-${g.round}-${g.phase === "read" ? g.bookIndex : ""}`} {...phaseIn} className="sk-pages">
          {g.phase === "intro" && <Intro g={g} />}
          {g.phase === "cast" && <Cast />}
          {g.phase === "roundIntro" && <RoundIntro g={g} />}
          {g.phase === "write" && (g.kind === "blind" ? <WriteBlind g={g} /> : book && <Told g={g} book={book} read={99} />)}
          {g.phase === "read" && book && <Told g={g} book={book} read={read} />}
          {g.phase === "show" && book && <Show g={g} book={book} read={read} />}
          {g.phase === "vote" && <Vote {...p} />}
          {g.phase === "result" && <Result {...p} />}
          {g.phase === "judge" && <Goals {...p} />}
          {g.phase === "verdict" && <Goals {...p} open />}
          {g.phase === "scores" && <Tally title="Хто як набрехав" gained={g.gained} players={players} className="sk-wide" />}
        </motion.div>
        </div>
      </div>
      <Side timer={["read", "show"].includes(g.phase) ? null : g.timer} serverNow={g.serverNow} sound={["cast", "write", "vote", "judge"].includes(g.phase)} plan={g.plan.map((k) => TALE_KINDS[k].short)} round={g.round} />
      <Row actors={g.actors} done={g.done} players={players} />
    </TvStage>
  );
}

const end = (t: string) => (/[.!?…»]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);

/** Що і як читає кіт */
function spoken(g: TalePublic, book: TaleBookView): ReadLine[] {
  if (g.phase === "show") return g.cards.map((c) => ({ text: end(c.text) }));
  return [{ text: `Казка «${book.title}». ${end(book.opener)}` }, ...book.lines.map((l) => ({ text: end(l.text) }))];
}

const Page = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`sk-page flex flex-col ${className}`}>{children}</div>;
const H = ({ children, size = 34 }: { children: ReactNode; size?: number }) => (
  <h2 className="pg-h" style={{ fontSize: size }}>
    {children}
  </h2>
);
const Cuts = ({ ids, className = "" }: { ids: string; className?: string }) => (
  <div className={`flex items-end justify-center ${className}`}>
    {ids.split(" ").map((id) => (
      <CutSvg key={id} cut={cutById(id)!} className="min-w-0 flex-1" />
    ))}
  </div>
);

function Intro({ g }: { g: TalePublic }) {
  return (
    <>
      <Page className="justify-center gap-4 text-center">
        <Cuts ids="grandpa hen granny" className="mx-auto h-[150px] w-[330px]" />
        <H size={52}>Склади казку</H>
        <p className="text-[23px] leading-snug font-bold">Кіт читає, ви вигадуєте. Про що напишете, те й виросте на сторінці</p>
      </Page>
      <Page className="justify-center gap-3.5">
        {g.plan.map((k, i) => (
          <div key={i} className="pg-card items-start" data-testid="tale-chapter">
            <span className="pg-num">{i + 1}</span>
            <div>
              <div className="text-[24px] leading-tight font-black">{TALE_KINDS[k].title}</div>
              <p className="text-[19px] leading-snug font-semibold">{TALE_KINDS[k].text}</p>
            </div>
          </div>
        ))}
      </Page>
    </>
  );
}

const EXAMPLES: [string, string, string][] = [
  ["horse", "кінь у пальті", "це двоє козлів"],
  ["vacuum", "робот-пилосос", "закоханий у пральну машину"],
  ["granny", "бабця Параска", "веде блог про криптовалюту"],
  ["ghost", "привид бухгалтера", "досі шукає одну копійку"],
];

function Cast() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => x + 1), 5500);
    return () => clearInterval(id);
  }, []);
  const [cut, name, secret] = EXAMPLES[i % EXAMPLES.length];
  return (
    <>
      <Page className="justify-center gap-5">
        <H size={42}>Вигадайте героя</H>
        <p className="text-[25px] leading-snug font-bold">Хто це і яка в нього таємниця. Пишіть на телефонах</p>
        <p className="text-[21px] leading-snug font-semibold">Герої розійдуться по казках. У чию потрапить ваш, не знає навіть кіт</p>
      </Page>
      <Page className="items-center justify-center gap-3 text-center">
        <motion.div key={i} {...phaseIn} className="flex flex-col items-center">
          <CutSvg cut={cutById(cut)!} className="h-[230px]" />
          <div className="mt-1 text-[28px] leading-tight font-black">{name}</div>
          <div className="mt-1 text-[21px] font-bold text-[#a8281c]">Таємниця: {secret}</div>
        </motion.div>
      </Page>
    </>
  );
}

const PAY: Record<TaleKind, (g: TalePublic) => [string, number][]> = {
  blind: () => [
    ["кожен голос за рядок", TALE_POINTS.vote.blind],
    ["найкращий рядок казки", TALE_POINTS.best.blind],
    ["підкинуту річ вплели (обом)", TALE_POINTS.item],
  ],
  ending: () => [
    ["кожен голос за кінець", TALE_POINTS.vote.ending],
    ["кінець, який піде в книжку", TALE_POINTS.best.ending],
  ],
  open: () => [
    ["ваше речення стало в казку", TALE_POINTS.best.open],
    ["кожен голос", TALE_POINTS.vote.open],
    ["таємне бажання справдилось", TALE_POINTS.goal],
  ],
};
const PICS: Record<TaleKind, string> = { blind: "book key cat", ending: "door ghost clock", open: "fish crown pants" };

function RoundIntro({ g }: { g: TalePublic }) {
  const k = TALE_KINDS[g.kind];
  return (
    <>
      <Page className="justify-center gap-4">
        <p className="text-[21px] font-bold text-[#8a7355]">
          Розділ {g.round} з {g.totalRounds}
        </p>
        <H size={44}>{k.title}</H>
        <p className="text-[25px] leading-snug font-bold">{k.rule}</p>
      </Page>
      <Page className="justify-center gap-5">
        <Cuts ids={PICS[g.kind]} className="h-[130px] px-4" />
        <div className="flex flex-col gap-2.5">
          {PAY[g.kind](g).map(([t, n]) => (
            <div key={t} className="pg-card items-center justify-between py-2">
              <span className="text-[20px] leading-tight font-bold">{t}</span>
              <span className="text-[24px] font-black text-[#a8281c]">{pts(n)}</span>
            </div>
          ))}
        </div>
      </Page>
    </>
  );
}

const HINTS = ["Видно лише попереднє речення. Решту почуєте, коли читатиме кіт", "Хто вільний, підкидає річ у наступне речення. Вплетуть — бонус обом", "Хто не встигне, за того допише кіт. Він пише нудно", "Останнє речення — кінець казки. Мораль вітається"];

function WriteBlind({ g }: { g: TalePublic }) {
  const [i, setI] = useState(g.turn);
  useEffect(() => {
    const id = setInterval(() => setI((x) => x + 1), 8000);
    return () => clearInterval(id);
  }, []);
  const many = g.books.length > 2;
  return (
    <>
      <Page className="justify-center gap-6">
        <H size={40}>{g.turn === g.totalTurns - 1 ? "Останнє речення" : `Речення ${g.turn + 1} з ${g.totalTurns}`}</H>
        <motion.p key={i} {...phaseIn} className="min-h-[104px] text-[25px] leading-snug font-bold">
          {HINTS[i % HINTS.length]}
        </motion.p>
        <div className="flex gap-3">
          {Array.from({ length: g.totalTurns }, (_, k) => (
            <span key={k} className="h-4 flex-1 rounded-sm border-3 border-[#2a1a12]" style={{ background: k < g.turn ? "#a8281c" : k === g.turn ? "#ffc72e" : "#fffaf0" }} />
          ))}
        </div>
      </Page>
      <Page className={`justify-center ${many ? "" : "px-12"}`}>
        <div className={`grid gap-3 ${many ? "grid-cols-2" : "grid-cols-1"}`} data-testid="tale-covers">
          {g.books.map((b) => (
            <div key={b.index} className="pg-card flex-col items-center gap-1 text-center" style={{ height: many ? 206 : 190 }}>
              <CutSvg cut={findCuts(b.title, 1)[0] ?? findCuts(b.opener, 1)[0] ?? cutById("book")!} className="min-h-0 flex-1" />
              <div className="line-clamp-2 text-[18px] leading-tight font-black text-balance">{b.title}</div>
              <div className="line-clamp-2 text-[15px] leading-tight font-bold text-[#a8281c]">і {b.heroes.join(", ")}</div>
            </div>
          ))}
        </div>
      </Page>
    </>
  );
}

/** Рядки казки, які вже прозвучали, для сцени */
const told = (book: TaleBookView, n = 99) => [`${book.title}. ${book.opener}`, ...book.lines.slice(0, Math.max(0, n - 1)).map((l) => l.text)];

/** Ліворуч текст, праворуч сцена. read — скільки рядків уже прозвучало (1 — зачин) */
function Told({ g, book, read }: { g: TalePublic; book: TaleBookView; read: number }) {
  const box = useRef<HTMLDivElement>(null);
  const lines = book.lines.slice(0, Math.max(0, read - 1));
  const writing = g.phase === "write";
  const now = lines.length;
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [now]);
  const shown = told(book, read);
  return (
    <>
      <Page className="gap-1">
        <H size={book.title.length > 26 ? 23 : 27}>{book.title}</H>
        <div ref={box} className="sk-scroll text-[24px] leading-snug font-bold" data-testid="tale-text">
          {read > 0 && (
            <p className="sk-line" data-now={now === 0}>
              {book.opener}
            </p>
          )}
          {lines.map((l, i) => (
            <p key={l.id} className="sk-line mt-2" data-now={i + 1 === now}>
              {i + 1 === now && !writing ? <mark>{l.text}</mark> : l.text}
            </p>
          ))}
        </div>
        {writing && (
          <p className="mt-2 border-t-3 border-[#2a1a12] pt-2 text-[22px] leading-tight font-black text-[#a8281c]">
            {g.kind === "ending" ? "А далі кіт не пам'ятає. Чим усе скінчилося?" : g.turn === g.totalTurns - 1 ? "Лишилось останнє речення" : `Речення ${g.turn + 1} з ${g.totalTurns}: що далі?`}
          </p>
        )}
      </Page>
      <Page className="items-center justify-center !p-3 !pl-6">
        <Pop texts={read > 0 ? shown : [book.title]} heroes={book.heroes} className="h-full w-full" />
      </Page>
    </>
  );
}

/** Кіт приміряє до казки кінець за кінцем */
function Show({ g, book, read }: { g: TalePublic; book: TaleBookView; read: number }) {
  const i = Math.min(g.cards.length, read) - 1;
  const c = g.cards[i];
  const last = book.lines.at(-1)?.text ?? book.opener;
  return (
    <>
      <Page className="justify-between gap-3">
        <p className="text-[20px] leading-snug font-bold text-[#8a7355]">{last}</p>
        {c ? (
          <motion.p key={c.id} {...phaseIn} className="font-black" style={{ fontSize: c.text.length > 100 ? 27 : 32, lineHeight: 1.22, overflowWrap: "anywhere" }} data-testid="tale-ending">
            {c.text}
          </motion.p>
        ) : (
          <H>Кінців вигадано: {g.cards.length}</H>
        )}
        <div className="flex gap-2">
          {g.cards.map((x, k) => (
            <span key={x.id} className="pg-num" style={k === i ? undefined : { background: k < i ? "#8a6a45" : "#e2d2a6", color: k < i ? "#fff" : "#2a1a12" }}>
              {k + 1}
            </span>
          ))}
        </div>
      </Page>
      <Page className="items-center justify-center !p-3 !pl-6">
        <Pop texts={[`${book.title}. ${book.opener}`, last, ...(c ? [c.text] : [])]} heroes={book.heroes} className="h-full w-full" />
      </Page>
    </>
  );
}

const ASK: Record<TaleKind, string> = { blind: "Який рядок найкращий?", ending: "Чим скінчиться казка?", open: "Яке речення беремо в казку?" };

function Vote({ g }: Props) {
  const n = g.cards.length;
  const texts = g.cards.map((c) => c.text);
  const half = Math.ceil(n / 2);
  const size = fitSize([texts.slice(0, half), texts.slice(half)], 286, 372, 25);
  return (
    <div className="sk-wide flex min-h-0 flex-col gap-2" data-testid="tale-vote">
      <div className="grid grid-cols-2 items-baseline gap-14">
        <H size={23}>{ASK[g.kind]}</H>
        <span className="text-right text-[19px] font-bold">{g.votesEach > 1 ? "По два голоси, за себе не можна" : "Один голос, за себе не можна"}</span>
      </div>
      <Spread n={n}>
        {(i) => {
          const c = g.cards[i];
          return (
            <div key={c.id} className="pg-card" data-auto={c.auto} data-alb={`opt-${i}`}>
              <span className="pg-num">{i + 1}</span>
              <p className="min-w-0 self-center leading-[1.2] font-bold" style={{ fontSize: size, overflowWrap: "anywhere" }}>
                {c.text}
              </p>
            </div>
          );
        }}
      </Spread>
    </div>
  );
}

const TITLE: Record<TaleKind, string> = { blind: "Золотий рядок", ending: "Отак воно й скінчилося", open: "Так і запишемо" };

function Item({ c, who }: { c: TaleCard; who: Get }) {
  if (!c.item) return null;
  return (
    <span className="text-[16px] leading-tight font-bold">
      {who(c.item.giver)?.name} підкидає: {c.item.word}. {c.item.used ? <b className="text-[#3f7a35]">Вплетено, {pts(TALE_POINTS.item)} обом</b> : "Не вплетено"}
    </span>
  );
}

function Result({ g, who }: Props) {
  const best = g.cards.filter((c) => c.best);
  const top = best.length ? best.slice(0, 2) : [];
  const rest = g.cards.filter((c) => !top.includes(c)).sort((a, b) => b.points - a.points);
  const long = Math.max(0, ...top.map((c) => c.text.length));
  return (
    <>
      <Page className="justify-center gap-4">
        <H size={top.length > 1 ? 26 : 34}>{top.length ? TITLE[g.kind] : "Жодного голосу"}</H>
        {!top.length && <p className="text-[24px] leading-snug font-bold">Кіт вдає, що все сподобалось. Виходить погано</p>}
        {top.map((c) => (
          <div key={c.id} className="flex flex-col gap-2.5" data-testid="tale-best">
            <p className="font-black" style={{ fontSize: top.length > 1 ? (long > 110 ? 18.5 : long > 80 ? 21 : 24) : long > 90 ? 27 : 32, lineHeight: 1.2, overflowWrap: "anywhere" }}>
              {c.text}
            </p>
            {c.author ? (
              <div className="flex items-center gap-3">
                <Avatar avatar={who(c.author)?.avatar ?? 0} size={top.length > 1 ? 46 : 60} />
                <span className="min-w-0 truncate text-[25px] font-black">{who(c.author)?.name}</span>
                <span className="pg-stamp ml-auto text-[30px] font-black text-[#a8281c]">{pts(c.points)}</span>
              </div>
            ) : (
              <span className="text-[21px] font-bold">Автор — кіт. Бали з'їдено</span>
            )}
            {top.length === 1 && <Item c={c} who={who} />}
          </div>
        ))}
      </Page>
      <Page className="justify-center gap-2">
        {rest.length ? (
          rest.map((c) => (
            <div key={c.id} className="pg-card items-center !py-1.5" data-auto={c.auto}>
              {c.author && <Avatar avatar={who(c.author)?.avatar ?? 0} size={40} />}
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="line-clamp-2 text-[17px] leading-[1.18] font-bold">{c.text}</p>
                {rest.length <= 4 && <Item c={c} who={who} />}
              </div>
              <span className="text-[19px] font-black text-[#a8281c]">{c.author ? pts(c.points) : "кіт"}</span>
            </div>
          ))
        ) : (
          <Cuts ids="cat book" className="mx-auto h-[190px] w-[300px]" />
        )}
      </Page>
    </>
  );
}

function Goals({ g, who, open }: Props & { open?: boolean }) {
  const n = g.goals.length;
  return (
    <div className="sk-wide flex min-h-0 flex-col gap-2" data-testid={open ? "tale-verdict" : "tale-judge"}>
      <div className="grid grid-cols-2 items-baseline gap-14">
        <H size={22}>{open ? "Чиє бажання справдилось" : "Хто чого хотів"}</H>
        <span className="text-right text-[20px] font-bold">{open ? `Справдилось — ${pts(TALE_POINTS.goal)}` : "Розсудіть на телефонах: було чи ні"}</span>
      </div>
      <Spread n={n}>
        {(i) => {
          const t = g.goals[i];
          const p = who(t.playerId);
          return (
            <div key={t.playerId} className="pg-card items-center" data-best={open && t.ok}>
              <Avatar avatar={p?.avatar ?? 0} size={n > 6 ? 54 : 64} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[17px] font-bold text-[#8a7355]">{p?.name}</div>
                <div className="leading-[1.15] font-black" style={{ fontSize: n > 6 ? 20 : 23 }}>
                  {t.text}
                </div>
              </div>
              {open && (
                <div className={`text-right ${t.ok ? "pg-stamp" : ""}`} style={{ animationDelay: `${0.3 + i * 0.25}s` }}>
                  <div className={`text-[21px] leading-tight font-black ${t.ok ? "text-[#3f7a35]" : "text-[#a8281c]"}`}>{t.ok ? "Було!" : "Ні"}</div>
                  <div className="text-[15px] font-bold">
                    {t.yes.length} за, {t.no.length} проти
                  </div>
                </div>
              )}
            </div>
          );
        }}
      </Spread>
    </div>
  );
}

function useSounds(g: TalePublic | null) {
  useEffect(() => {
    if (!g) return;
    const id = `tale-${g.phase}-${g.round}-${g.turn}-${g.bookIndex}-${g.timer?.endsAt}`;
    once(id, () => {
      if (g.phase === "intro") sfx.gong();
      else if (g.phase === "roundIntro") sfx.whoosh();
      else if (g.phase === "write") sfx.pencil();
      else if (g.phase === "vote" || g.phase === "judge") sfx.card();
      else if (g.phase === "result") {
        const hit = g.cards.some((c) => c.best && c.author);
        (hit ? sfx.fanfare : sfx.trombone)();
        if (hit && g.kind !== "open") burst({ x: 0.45, y: 0.35, power: 0.7 });
      } else if (g.phase === "verdict") g.goals.some((t) => t.ok) ? sfx.victory() : sfx.trombone();
    });
  }, [g?.phase, g?.round, g?.turn, g?.bookIndex]); // eslint-disable-line react-hooks/exhaustive-deps
}

