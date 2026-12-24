import { useMemo, useState } from "react";
import { CURSE_FX, CURSE_MANNERS, CURSE_THEMES, GameMsg, curseAdj, curseProblem, curseText, type CurseAction, type CurseCard, type CurseManner, type CursePrivate, type CursePublic } from "@vechirka/shared";
import { Timer } from "../../components/Timer";
import { buzz } from "../../lib/sfx";
import type { PlayerView } from "../../lib/types";
import { useGamePublic } from "../../lib/useGame";
import { FinalPlayer } from "../Final";
import { Watch } from "../common";
import type { PlayerGameProps } from "../types";
import { Target, fighterName } from "./Field";
import { FxIcon } from "./Magic";
import "./curse.css";

type Send = (a: CurseAction) => void;
type ById = Map<string, PlayerView>;

export function CursePlayer({ room, state, players, me, priv }: PlayerGameProps<CursePrivate>) {
  const g = useGamePublic<CursePublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  if (!g) return null;
  const send: Send = (a) => {
    buzz(20);
    room.send(GameMsg.Action, a);
  };
  if (g.phase === "final") return <FinalPlayer players={players} me={me} room={room} awards={g.awards} />;
  const d = g.duels[g.duel];
  const inDuel = !!d && [d.a.id, d.b.id].includes(me.id);
  if (priv?.rival && g.phase === "poison") return <Poison g={g} priv={priv} rival={fighterName(priv.rival, byId)} send={send} />;
  if (priv?.rival && g.phase === "write" && priv.hand.length) return <Write key={priv.hand.map((c) => c.id).join()} g={g} priv={priv} rival={fighterName(priv.rival, byId)} send={send} />;
  if (priv && g.phase === "vote" && !inDuel) return <Vote g={g} priv={priv} byId={byId} send={send} />;
  const m = g.magic;
  if (g.phase === "vote") return <Watch room={room} emoji={m ? "🪄" : "🎩"} title="Стій рівно" text={m ? "Зала вирішує, чиї чари дужчі" : "Зала вирішує, хто поліг"} />;
  if (g.phase === "fight") return <Watch room={room} emoji={m ? "🪄" : "📣"} title={inDuel ? "Ти біля бар'єра" : "Слухай уважно"} text={inDuel ? "Тримай удар і капелюх" : m ? "Потім скажеш, чиї чари дужчі" : "Потім скажеш, хто влучив болючіше"} />;
  if (g.phase === "fall") {
    const down = g.fall?.down.includes(me.id);
    const got = g.gained[me.id] ?? 0;
    if (m && inDuel && d) {
      const by = d.a.id === me.id ? d.b.spell : d.a.spell;
      return <Watch room={room} emoji={down ? "💫" : "🪄"} title={down ? "Тебе зачаровано" : "Чари вдалися"} text={[got ? `+${got} балів` : "", down && by && g.round < g.totalRounds ? `Наступної ночі: ${CURSE_FX[by.fx].hex}` : ""].filter(Boolean).join(". ") || undefined} />;
    }
    return <Watch room={room} emoji={inDuel ? (down ? "🪦" : "🎩") : m ? "🦉" : "🐦‍⬛"} title={inDuel ? (down ? "Лежимо" : "Стоїмо") : "Дивись на екран"} text={inDuel && got ? `+${got} балів` : undefined} />;
  }
  if (g.phase === "roundIntro" && priv?.rival && priv.weak)
    return <Watch room={room} emoji={m ? "🌕" : "🌅"} title={fighterName(priv.rival, byId)} text={`Твоя пара для дуелі ${m ? "цієї ночі" : "на цей світанок"}. Болюче місце: ${CURSE_THEMES[priv.weak]}`} />;
  return <Watch room={room} emoji={m ? "🪄" : "🎩"} title="Дивись на екран" text="Зараз пояснимо правила" />;
}

function Head({ g, small, title }: { g: CursePublic; small: string; title: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm font-bold text-white/80">{small}</div>
        <div className="cu-title truncate text-xl">{title}</div>
      </div>
      <Timer timer={g.timer} serverNow={g.serverNow} size={52} />
    </div>
  );
}

/** Як слово виглядає в роздачі: прикметник показуємо в чоловічому роді, рід гра змінить сама */
const label = (c: CurseCard) => (c.kind === "wish" ? `щоб ${c.text}` : c.kind === "adj" ? curseAdj(c.text, "m") : c.text);

function Poison({ g, priv, rival, send }: { g: CursePublic; priv: CursePrivate; rival: string; send: Send }) {
  return (
    <div className="cu cu-ph" data-magic={g.magic} data-testid="curse-poison">
      <Head g={g} small="Підкинь слово, з яким доведеться жити" title={rival} />
      {priv.poison.map((c) => (
        <button key={c.id} className="cu-btn min-h-14 text-lg" data-on={priv.poisoned === c.id} data-testid="poison-word" onClick={() => send({ t: "poison", id: c.id })}>
          {c.text}
        </button>
      ))}
      <p className="text-center text-sm font-bold text-white/80">Це слово буде в чужому проклятті обов'язково</p>
    </div>
  );
}

const GROUPS: [CurseCard["kind"], string][] = [
  ["spell", "Заклинання, лише одне"],
  ["adj", "Який"],
  ["noun", "Хто або що"],
  ["tail", "Причепи збоку"],
  ["wish", "Побажання"],
];

function Write({ g, priv, rival, send }: { g: CursePublic; priv: CursePrivate; rival: string; send: Send }) {
  const poison = priv.hand.find((c) => c.poison);
  const [ids, setIds] = useState<string[]>(priv.picked.length ? priv.picked : poison ? [poison.id] : []);
  const [manner, setManner] = useState<CurseManner>(priv.manner);
  const cards = ids.map((id) => priv.hand.find((c) => c.id === id)!).filter(Boolean);
  const problem = curseProblem(cards, g.magic) ?? (poison && !ids.includes(poison.id) ? `Без отруєного слова не випустять: ${poison.text}` : null);
  const tap = (c: CurseCard) => {
    buzz(12);
    const spell = (id: string) => priv.hand.some((h) => h.id === id && h.kind === "spell");
    setIds((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : [...(c.kind === "spell" ? x.filter((y) => !spell(y)) : x), c.id]));
  };
  if (priv.ready)
    return (
      <div className="cu cu-ph" data-magic={g.magic} data-testid="curse-ready">
        <Head g={g} small="Прокляття заряджено" title={rival} />
        <div className="cu-out">{curseText(cards, priv.hex)}</div>
        <p className="text-center font-bold">{CURSE_MANNERS[priv.manner].title}. Чекаємо решту</p>
        <button className="cu-btn" onClick={() => send({ t: "edit" })}>
          Переробити
        </button>
      </div>
    );
  return (
    <div className="cu cu-ph" data-magic={g.magic} data-testid="curse-write">
      <Head g={g} small={g.magic ? "Закляття для" : "Прокляття для"} title={rival} />
      <div className="cu-out sticky top-2 z-10" data-testid="curse-out">
        {cards.length ? curseText(cards, priv.hex) : <span className="opacity-60">Тисни на слова, складеться само</span>}
      </div>
      {priv.hex && (
        <div className="cu-note" data-testid="curse-hex-note">
          <FxIcon fx={priv.hex} /> Тебе ще не відпустило: {CURSE_FX[priv.hex].hex}
        </div>
      )}
      {priv.weak && (
        <div className="flex items-center gap-1.5 text-sm font-bold">
          <Target /> Болюче місце: {CURSE_THEMES[priv.weak]}. Червоні слова б'ють туди
        </div>
      )}
      {GROUPS.filter(([kind]) => kind !== "spell" || g.magic).map(([kind, title]) => (
        <div key={kind}>
          <div className="mb-1 text-xs font-bold text-white/80">{title}</div>
          <div className="flex flex-wrap gap-1.5">
            {priv.hand.map(
              (c, i) =>
                c.kind === kind && (
                  <button key={c.id} className="cu-btn cu-word text-left" data-alb={`opt-${i}`} data-kind={kind} data-weak={c.theme === priv.weak} data-poison={!!c.poison} data-on={ids.includes(c.id)} onClick={() => tap(c)}>
                    {c.fx && <FxIcon fx={c.fx} />}
                    {label(c)}
                    {c.fx && <small className="block text-[11px]">{CURSE_FX[c.fx].title}</small>}
                    {c.poison && <small className="block text-[11px] opacity-80">підкинуто, обов'язкове</small>}
                  </button>
                ),
            )}
          </div>
        </div>
      ))}
      <div>
        <div className="mb-1 text-xs font-bold text-white/80">Яким голосом</div>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(CURSE_MANNERS) as CurseManner[]).map((m) => (
            <button key={m} className="cu-btn cu-word" data-on={manner === m} onClick={() => setManner(m)}>
              {CURSE_MANNERS[m].title}
            </button>
          ))}
        </div>
      </div>
      {problem && ids.length > 0 && <p className="text-center text-sm font-bold">{problem}</p>}
      <button className={`cu-btn text-lg ${problem ? "" : "sticky bottom-2 z-10"}`} data-on={!problem} disabled={!!problem} data-testid="curse-go" onClick={() => send({ t: "ready", ids, manner })}>
        {g.magic ? "Змахнути паличкою" : "До бар'єра"}
      </button>
      {priv.redeal && (
        <button className="py-1 text-sm font-bold text-white/85 underline" onClick={() => send({ t: "redeal" })}>
          Погані слова? Перероздати один раз
        </button>
      )}
    </div>
  );
}

function Vote({ g, priv, byId, send }: { g: CursePublic; priv: CursePrivate; byId: ById; send: Send }) {
  const d = g.duels[g.duel];
  return (
    <div className="cu cu-ph" data-magic={g.magic} data-testid="curse-vote">
      <Head g={g} small={g.magic ? "Голосуй за закляття" : "Голосуй за прокляття"} title={g.magic ? "Чиї чари дужчі?" : "Хто влучив болючіше?"} />
      {[d.a, d.b].map((f) => (
        <button key={f.id} className="cu-btn py-3 text-left" data-testid="curse-pick" data-on={priv.vote === f.id} onClick={() => send({ t: "vote", on: f.id })}>
          <b className="cu-title block text-lg">{fighterName(f.id, byId)}</b>
          {f.text}
        </button>
      ))}
    </div>
  );
}
