import { useCallback, useEffect, useMemo, type ReactNode } from "react";
import { GameMsg, NOISE_FX, type NoiseAction, type NoiseCard, type NoiseFx, type NoisePrivate, type NoisePublic } from "@vechirka/shared";
import { ReactionBar } from "../../components/Reactions";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useGamePublic } from "../../lib/useGame";
import { FinalPlayer } from "../Final";
import { useRecorder } from "../reverse/mic";
import { MicChoice } from "../reverse/MicChoice";
import { RecButton } from "../reverse/RecButton";
import type { PlayerGameProps } from "../types";
import "./noise.css";

interface Props {
  g: NoisePublic;
  priv: NoisePrivate;
  me: PlayerView;
  code: string;
  byId: Map<string, PlayerView>;
  send: (a: NoiseAction) => void;
}

export function NoisePlayer({ room, state, players, me, priv }: PlayerGameProps<NoisePrivate>) {
  const g = useGamePublic<NoisePublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const send = useCallback((a: NoiseAction) => room.send(GameMsg.Action, a), [room]);
  const broken = useCallback(() => send({ type: "mic", ok: false }), [send]);
  const tap = useRecorder(g?.rec ?? null, "phone", g?.rec?.by === me.id, broken);
  if (!g) return null;
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  if (!priv) return null;
  const p: Props = { g, priv, me, code: state.code, byId, send };
  const [title, text, mic] = quiet(p);
  const active = body(p, () => tap.current?.level ?? 0);
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="nz nz-ph" data-testid="noise-phone" data-phase={g.phase}>
        {active ?? (
          <div className="flex flex-1 flex-col justify-center gap-4 text-center">
            <Paper>
              <h2 className="nz-title text-2xl">{title}</h2>
              <p className="nz-s mt-2 font-semibold">{text}</p>
            </Paper>
            {mic && <Mic {...p} />}
          </div>
        )}
      </div>
      {!active && <ReactionBar room={room} />}
    </div>
  );
}

const Paper = ({ children }: { children: ReactNode }) => <div className="nz-card nz-note rounded-xl p-4">{children}</div>;

/** Мікрофон телефона вмикають, доки не дійшла черга */
function Mic(p: Props) {
  return (
    <div className="flex flex-col items-center gap-2 text-white [&_.nz-help]:text-[#1f1614]">
      <MicChoice {...p} css="nz" />
    </div>
  );
}

function body(p: Props, level: () => number): ReactNode {
  const { g, priv, me } = p;
  if (g.phase === "pick" && priv.cards.length) return <Pick {...p} />;
  if (g.phase === "rec" && g.rec?.by === me.id && priv.secret) return <Booth key={g.turn} {...p} level={level} secret={priv.secret} />;
  if (g.phase === "rec" && priv.secret) return <Partner {...p} secret={priv.secret} />;
  if (g.phase === "guess" && g.actors.includes(me.id)) return <Guess {...p} />;
  return null;
}

function quiet({ g, me, byId }: Props): [string, string, boolean?] {
  const name = (id: string | undefined) => byId.get(id ?? "")?.name ?? "?";
  const mine = g.cast.includes(me.id);
  switch (g.phase) {
    case "intro":
      return ["Готуй голос", "Озвучиш таємну картку без жодного слова. Червоніти можна.", true];
    case "roundIntro":
      return g.kind === "duet" ? ["Тепер по двоє", "Одні двері, дві ролі, спільна ганьба.", true] : ["По одному", "Дочекайся своєї черги за двері.", true];
    case "pick":
      return mine ? [`Кнопку тримає ${name(g.cast[0])}`, "Зараз дізнаєшся, що ви озвучуєте вдвох."] : [`За дверима ${g.cast.map(name).join(" і ")}`, "Стань ближче й дихай тихіше.", true];
    case "rec":
      return ["Слухай двері", "Варіанти з'являться, щойно все стихне."];
    case "guess":
      return ["Роби обличчя", "Зала вгадує. Не підказуй очима."];
    case "reveal": {
      const got = g.reveal?.gained[me.id] ?? 0;
      const i = g.reveal?.guesses[me.id];
      if (mine) return [got ? `+${got}` : "Ніхто не зрозумів", got ? "Під'їзд тебе запам'ятає." : "Такого звуку не існує в природі."];
      if (i === undefined) return ["Без відповіді", "Мовчання теж звук, але балів не дає."];
      if (i === g.reveal?.right) return [`+${got}`, "Вухо натреноване. Не питаємо, на чому."];
      return i === g.reveal?.that ? ["А ні, пристойне", "Думки твої почуто й пораховано."] : ["Мимо", `Насправді: ${g.options[g.reveal!.right]}`];
    }
    default:
      return ["Дивись на екран", "Згадуємо найпідозріліше за вечір."];
  }
}

function Head({ g, small, title }: { g: NoisePublic; small: string; title: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-bold">{small}</div>
        <div className="nz-title text-lg">{title}</div>
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={50} />
    </div>
  );
}

function Pick({ g, priv, send, byId }: Props) {
  useEffect(() => buzz([60, 60, 60]), []);
  const mate = g.cast[1] && byId.get(g.cast[1])?.name;
  return (
    <>
      <Head g={g} small={mate ? `За дверима з тобою ${mate}` : "Твоя черга за двері"} title="Що озвучуєш?" />
      <div className="my-auto flex flex-col gap-3">
        {priv.cards.map((c, i) => (
          <button key={c.id} className="nz-btn !flex-col !items-start !gap-1 !py-3 !text-left" data-testid="noise-card" onClick={() => (buzz(20), send({ type: "card", i }))}>
            <span className="text-lg">{c.text}</span>
            <span className="text-sm font-semibold opacity-80">{c.tip}</span>
            {c.roles && mate && (
              <span className="text-sm font-semibold opacity-80">
                Ти: {c.roles[0]}. {mate}: {c.roles[1]}
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="text-center text-sm font-bold text-white">Екран цього не покаже. Тримай телефон до себе</p>
    </>
  );
}

function Secret({ card, role }: { card: NoiseCard; role: string | null }) {
  return (
    <div className="nz-card rounded-xl p-3">
      <b className="nz-title block text-xl">{card.text}</b>
      {role && <p className="nz-s mt-1 font-bold">Твоя роль: {role}</p>}
      <p className="nz-s mt-1 font-semibold">{card.tip}</p>
    </div>
  );
}

function Partner({ g, priv, byId, secret }: Props & { secret: NoiseCard }) {
  useEffect(() => buzz([60, 60, 60]), []);
  const holder = byId.get(g.cast[0])?.name ?? "?";
  return (
    <>
      <Head g={g} small="Озвучуєте вдвох, без слів" title={g.rec?.state === "on" ? "Зараз!" : "Приготуйся"} />
      <Secret card={secret} role={priv.role} />
      <p className="my-auto text-center text-lg font-bold text-white" data-testid="noise-partner">
        Кнопку тримає {holder}. {g.rec?.device === "phone" ? "Сядьте поряд: пише той телефон." : "Починайте разом."}
      </p>
    </>
  );
}

function Booth({ g, priv, send, level, secret }: Props & { level: () => number; secret: NoiseCard }) {
  const r = g.rec!;
  if (r.state === "done")
    return (
      <>
        <Head g={g} small="Записано" title="Де це звучить?" />
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(NOISE_FX) as NoiseFx[]).map((fx) => (
            <button key={fx} className="nz-btn last:col-span-2" data-on={priv.fx === fx ? true : undefined} data-testid="noise-fx" onClick={() => (buzz(12), send({ type: "fx", fx }))}>
              {NOISE_FX[fx]}
            </button>
          ))}
        </div>
        <div className="mt-auto flex flex-col gap-3">
          <button className="nz-btn" data-kind="go" data-testid="noise-send" onClick={() => (buzz(20), send({ type: "send" }))}>
            Пустити на весь під'їзд
          </button>
          {r.redo > 0 && (
            <button className="nz-btn" onClick={() => send({ type: "redo" })}>
              Переписати, один раз
            </button>
          )}
        </div>
      </>
    );
  const wrong = r.error === "quiet" ? "Нічого не чути. Ближче й голосніше" : r.error === "lost" ? "Запис загубився. Спробуй ще раз" : null;
  const where = r.device === "phone" ? "Озвучуй у телефон" : r.device === "tv" ? "Озвучуй у мікрофон біля екрана" : "Мікрофона немає: озвучуй на всю кімнату";
  return (
    <>
      <Head g={g} small="Слів не можна" title={wrong ?? "Самі звуки"} />
      <Secret card={secret} role={priv.role} />
      <div className="flex flex-1 items-center justify-center py-3">
        <RecButton rec={r} send={send} level={level} className="nz-rec" idle="і звучи" live="Давай!" />
      </div>
      <div className={`items-center justify-between gap-2 text-sm font-bold text-white ${r.state === "ready" ? "flex" : "hidden"}`}>
        <span>{where}</span>
        <button className="shrink-0 px-1 py-2 underline underline-offset-4" disabled={r.state !== "ready"} onClick={() => send({ type: "pass" })}>
          Пропустити
        </button>
      </div>
    </>
  );
}

function Guess({ g, priv, send }: Props) {
  const mine = priv.answer;
  return (
    <>
      <Head g={g} small={mine === null ? "Що швидше, то дорожче" : "Відповідь прийнято"} title="Що там насправді?" />
      <div className="flex flex-1 flex-col justify-center gap-2">
        {g.options.map((text, i) => (
          <button
            key={text}
            className="nz-btn !justify-start !text-left"
            data-that={i === g.options.length - 1}
            data-on={mine === null ? undefined : mine === i}
            data-alb={`opt-${i}`}
            data-testid="noise-option"
            disabled={mine !== null && mine !== i}
            onClick={() => mine === null && (buzz(20), send({ type: "answer", i }))}
          >
            {text}
          </button>
        ))}
      </div>
    </>
  );
}
