import { useEffect, useRef, useState } from "react";
import { RAP_BEATS, type RapBar, type RapLine, type RapPerformanceView, type RapPublic } from "@vechirka/shared";
import type { PlayerView } from "../../lib/types";
import { Avatar } from "../../components/Avatar";
import { useStrict } from "../../lib/theme";
import { sfx } from "../../lib/sfx";
import { Cap, Circle, Club, Crowd, Garland, Mic } from "./art";
import { currentBar, useTick } from "./flow";

type ById = Map<string, PlayerView>;

const CAPS = ["#ff4d6d", "#43d9c8", "#b18cff"];

/** Розмір 1em сцени в пікселях — для аватарок */
function useEm() {
  const ref = useRef<HTMLDivElement>(null);
  const [em, setEm] = useState(0);
  useEffect(() => {
    const el = ref.current!;
    const measure = () => setEm(parseFloat(getComputedStyle(el).fontSize));
    measure();
    const o = new ResizeObserver(measure);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return { ref, em };
}

/** Рядок, де слова з'являються разом із голосом. part — яку частку рядка вже прочитано */
export function Words({ line, part = 1 }: { line: RapLine; part?: number }) {
  const total = line.reduce((n, s) => n + s.t.length, 0);
  let seen = 0;
  return (
    <>
      {line.map((s, i) => (
        <span key={i} className={s.w ? "mc-own" : s.n ? "mc-nick" : undefined} data-guest={s.f || undefined}>
          {(s.t.match(/\s*\S+|\s+/g) ?? []).map((w, k) => {
            const on = part >= 1 || seen / total < part;
            seen += w.length;
            return (
              <span key={k} className="mc-word" data-on={on}>
                {w}
              </span>
            );
          })}
        </span>
      ))}
    </>
  );
}

function Performer({ id, g, byId, em, on, i, style }: { id: string; g: RapPublic; byId: ById; em: number; on: boolean; i: number; style: React.CSSProperties }) {
  const a = byId.get(id);
  const p = g.performance!;
  const mode = p.bars.find((b) => b.by === id)?.mode;
  return (
    <div className="mc-mc" data-on={on} data-trio={p.performers.length === 3} style={style}>
      <div className="mc-body">
        {a && em > 0 && <Avatar avatar={a.avatar} size={em * (p.performers.length > 2 ? 6.7 : 8.4)} seed={a.joinedAt} />}
        <Cap className="mc-cap" color={CAPS[i % CAPS.length]} />
        <Mic className="mc-mic" />
      </div>
      <div className="mc-name">{g.nicks[id] ?? a?.name}</div>
      <div className="mc-sub">{mode === "self" ? "живий звук" : "голосом ведучого"}</div>
    </div>
  );
}

/** Рядки, що звучать: попередні тьмяні, поточний великий. Майбутніх не показуємо — у них уся сіль */
function Lyrics({ p, cur, t, old }: { p: RapPerformanceView; cur: number; t: number; old: number }) {
  const b = p.bars[cur];
  if (!b) return null;
  // Дис читаємо парами: зачин лишається перед очима, поки звучить панч
  const from = p.kind === "blind" ? Math.max(0, cur - old) : b.role === "punch" ? (p.kind === "cypher" ? 0 : cur - 1) : cur;
  const before = p.bars.slice(from, cur).filter((x, k) => p.kind !== "cypher" || k === 0);
  return (
    <>
      {before.map((x) => (
        <div key={x.at} className="mc-old">
          <Words line={x.line} />
        </div>
      ))}
      {/* key: новий рядок починається з чистого аркуша, інакше слова попереднього на мить показали б його весь */}
      <div key={b.at} className="mc-now relative" data-role={b.role} data-testid="rap-now">
        <Words line={b.line} part={Math.min(1, (t - b.at) / (b.ms * 0.86) + 0.04)} />
        <Bang bar={b} />
      </div>
    </>
  );
}

function Bang({ bar }: { bar: RapBar }) {
  const n = bar.oho;
  useEffect(() => {
    if (n) sfx.reaction();
  }, [n]);
  return n ? (
    <span key={n} className="mc-bang">
      Ого!{n > 1 ? ` ×${n}` : ""}
    </span>
  ) : null;
}

export function Scene({ g, byId, elapsed }: { g: RapPublic; byId: ById; elapsed: () => number }) {
  const p = g.performance!;
  const live = g.phase === "perform";
  const strict = useStrict();
  const { ref, em } = useEm();
  useTick(live, 80);
  const t = live ? elapsed() : -1;
  const cur = live ? currentBar(p, t) : -1;
  const speaking = p.bars[cur]?.by ?? null;
  const nick = (id: string | null) => (id ? (g.nicks[id] ?? byId.get(id)?.name ?? "") : "");

  // Удар біту: колонки, промені й зал рухаються без перемальовування React
  useEffect(() => {
    if (!live) return;
    let raf = 0;
    const loop = () => {
      const beat = elapsed() / p.beatMs;
      ref.current?.style.setProperty("--b", String(Math.max(0, 1 - (beat - Math.floor(beat)) * 2.2) * (strict ? 0.4 : 1)));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [live, p.index, strict]); // eslint-disable-line react-hooks/exhaustive-deps

  const trio = p.performers.length === 3;
  const spots: React.CSSProperties[] = p.performers.length === 1 ? [{ left: "9em" }] : [{ left: trio ? "10.5em" : "7.6em" }, { right: trio ? "10.5em" : "7.6em" }, { left: "calc(50% - 6.75em)" }];
  const box: React.CSSProperties =
    p.kind === "blind" ? { left: "25em", right: "9.5em" } : p.kind === "cypher" ? { left: "10em", right: "10em" } : trio ? { left: "9.5em", right: "9.5em", top: "3.4em", bottom: "18.4em" } : { left: "21.5em", right: "21.5em" };
  const beatNo = Math.floor(Math.max(0, t) / p.beatMs);
  const beat = RAP_BEATS.find((b) => b.id === p.beat)!;

  return (
    <div className="mc-wrap" data-testid="rap-stage">
      <div ref={ref} className="mc-stage">
        <Club />
        <Garland lights={p.kind === "battle" ? 1 : 0.15 + (p.hype / 100) * 0.85} />
        {p.performers.map((id, i) => (
          <Performer key={id} id={id} g={g} byId={byId} em={em} i={i} on={cur < 0 || speaking === id} style={spots[i]} />
        ))}
        <div className="mc-text" style={box}>
          {!live ? (
            <Announce p={p} nick={nick} />
          ) : cur < 0 ? (
            <div className="mc-count">{Math.min(4, beatNo + 1)}</div>
          ) : (
            <Lyrics p={p} cur={cur} t={t} old={2} />
          )}
        </div>
        <Crowd level={p.kind === "battle" ? Math.min(1, p.bars.reduce((s, b) => s + b.oho, 0) / 6 + 0.2) : p.hype / 100} />
        <div className="mc-foot">
          <span className="mc-plate">
            <span className="mc-dots">
              {[0, 1, 2, 3].map((k) => (
                <i key={k} data-on={live && beatNo % 4 === k} />
              ))}
            </span>
            {beat.title}
          </span>
          {p.kind !== "battle" && (
            <span className="mc-plate" data-testid="rap-hype">
              Зал у ритмі
              <span className="mc-vu">
                {Array.from({ length: 14 }, (_, k) => (
                  <i key={k} data-on={(k + 0.5) / 14 < p.hype / 100} />
                ))}
              </span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function Announce({ p, nick }: { p: RapPerformanceView; nick: (id: string | null) => string }) {
  if (p.kind === "cypher")
    return (
      <div className="flex flex-col items-center gap-[1em] text-center">
        <Circle className="w-[12em]" />
        <div className="mc-title text-[3.4em] text-[#ffc53d]">Сайфер, коло {p.index}</div>
        <div className="text-[1.6em] font-bold">Один рядок від гри, а далі кожен закінчує по-своєму. Хто є хто — після голосування</div>
      </div>
    );
  if (p.kind === "battle")
    return (
      <div className="text-center">
        <div className="mc-title text-[3em] text-[#ffc53d]">Батл {p.index} з {p.total}</div>
        {p.performers.length === 2 && <div className="mt-[.4em] text-[1.6em] font-bold">Дис, дис у відповідь — і слово за залом</div>}
      </div>
    );
  return (
    <div>
      <div className="text-[1.7em] font-bold text-[#cfc3e6]">На сцені</div>
      <div className="mc-title text-[3.6em] text-[#ffc53d]">{nick(p.performers[0])}</div>
      <div className="mt-[.5em] text-[1.9em] font-bold">«{p.title}»</div>
      {p.feat && (
        <div className="mt-[.4em] text-[1.5em] font-bold text-[#ff7fb0]">
          {p.rival ? "у тексті диверсія:" : "фіт:"} {nick(p.feat)}
        </div>
      )}
    </div>
  );
}
