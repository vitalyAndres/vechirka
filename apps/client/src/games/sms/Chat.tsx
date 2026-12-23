import { useMemo, type ReactNode } from "react";
import type { SmsMsg, SmsPerson, SmsStory } from "@vechirka/shared";

const INK = "#10172b";

/** Дрібні малюнки до вкладень */
function Pic({ kind }: { kind: Exclude<SmsMsg["kind"], "text" | "deleted"> }) {
  const p = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  return (
    <svg viewBox="0 0 120 64" className="nc-pic" aria-hidden>
      {kind === "photo" && (
        <>
          <rect width="120" height="64" fill="#5d6f8f" />
          <g style={{ filter: "blur(3px)" }}>
            <path d="M0 64V44q30-22 58-4t62-8v32z" fill="#c98f76" />
            <circle cx="42" cy="26" r="15" fill="#e8b592" />
            <path d="M66 12q26 6 20 34" fill="none" stroke="#3f8a5b" strokeWidth="11" strokeLinecap="round" />
          </g>
          <circle cx="60" cy="32" r="13" fill="#10172bb0" />
          <path d="M53 32q7-9 14 0-7 9-14 0z" fill="none" stroke="#fff" strokeWidth="2.6" />
          <path d="M52 40l16-16" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        </>
      )}
      {kind === "voice" && (
        <>
          <circle cx="16" cy="32" r="13" fill="#ff7a59" {...p} strokeWidth={3} />
          <path d="M12.5 25.5v13l11-6.5z" fill={INK} />
          {[6, 14, 24, 10, 30, 44, 26, 12, 34, 50, 38, 16, 8, 28, 12, 6].map((h, i) => (
            <rect key={i} x={37 + i * 5} y={32 - h / 2} width="2.8" height={h} rx="1.4" fill={i < 6 ? "#ff7a59" : INK} />
          ))}
        </>
      )}
      {kind === "geo" && (
        <>
          <rect width="120" height="64" fill="#cfe0c3" />
          <path d="M0 18h120M34 0v64M0 50l120-14M88 0l-14 64" stroke="#fff" strokeWidth="6" fill="none" />
          <path d="M0 64l24-10v10z" fill="#8fc1d8" />
          <path d="M60 48c-13-16-15-20-15-26a15 15 0 0 1 30 0c0 6-2 10-15 26z" fill="#e2503f" {...p} strokeWidth={3} />
          <circle cx="60" cy="21" r="5" fill="#fff" />
        </>
      )}
      {kind === "pay" && (
        <>
          <rect x="14" y="8" width="92" height="48" rx="8" fill="#7fb48a" {...p} />
          <circle cx="60" cy="32" r="14" fill="#dff0d8" {...p} strokeWidth={3} />
          <path d="M53 29h14M53 35h14M65 26c-2-3-9-2-9 1 0 5 9 4 9 9 0 3-7 4-10 1" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
        </>
      )}
      {kind === "call" && (
        <>
          <rect x="22" y="14" width="50" height="36" rx="7" fill="#e2503f" {...p} />
          <path d="M72 28l22-11v30l-22-11z" fill="#e2503f" {...p} />
          <path d="M37 24l20 16M57 24L37 40" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        </>
      )}
      {kind === "file" && (
        <>
          <path d="M40 5h28l14 14v40H40z" fill="#fff" {...p} />
          <path d="M68 5v14h14" fill="none" {...p} />
          <path d="M48 30h26M48 39h26M48 48h15" stroke="#8b93a8" strokeWidth="3.4" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

const LABEL: Record<Exclude<SmsMsg["kind"], "text" | "deleted">, string> = { photo: "Фото", voice: "Голосове", geo: "Геолокація", pay: "Переказ", call: "Дзвінок", file: "Файл" };

export function Bubble({ m, fresh, corner }: { m: SmsMsg; fresh?: boolean; corner?: ReactNode }) {
  return (
    <div className="nc-row" data-side={m.side} data-fresh={!!fresh}>
      <div className="nc-bubble" data-side={m.side} data-kind={m.kind}>
        {m.kind !== "text" && m.kind !== "deleted" && (
          <>
            <Pic kind={m.kind} />
            <small className="nc-kind">{LABEL[m.kind]}</small>
          </>
        )}
        <span className="nc-text">{m.text}</span>
        <small className="nc-at">
          {m.typo && <i title="Автозаміна">автозаміна · </i>}
          {m.at}
          {m.side === "me" && <Ticks />}
        </small>
      </div>
      {corner}
    </div>
  );
}

const Ticks = () => (
  <svg viewBox="0 0 22 12" className="nc-ticks" aria-hidden>
    <path d="M1 7l4 4L14 1M9 9l2 2L20 1" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Телефон із перепискою: низ сховано за краєм, останнє повідомлення завжди видно */
export function ChatPhone({ story, messages, typing, corner, fresh }: { story: SmsStory; messages: SmsMsg[]; typing: boolean; corner?: (m: SmsMsg) => ReactNode; fresh: number }) {
  return (
    <div className="nc-phone" data-testid="sms-chat">
      <div className="nc-status">
        <b>{messages.at(-1)?.at ?? "03:07"}</b>
        <i />
        <span>3%</span>
        <svg viewBox="0 0 26 12" aria-hidden>
          <rect x="1" y="1" width="21" height="10" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <rect x="3" y="3" width="3" height="6" rx="1" fill="#ff6a55" />
          <path d="M24.4 4v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
      <div className="nc-head">
        <span className="nc-ava">
          <Person p={story.them} crowd={isCrowd(story)} bare />
        </span>
        <div className="min-w-0">
          <b>{story.them.name}</b>
          <small>{typing ? "друкує…" : story.them.role}</small>
        </div>
      </div>
      <div className="nc-chat">
        {messages.map((m) => (
          <Bubble key={m.n} m={m} fresh={m.n === fresh} corner={corner?.(m)} />
        ))}
      </div>
      <div className="nc-input">
        <span>Повідомлення</span>
        <i />
      </div>
    </div>
  );
}

export const isCrowd = (s: SmsStory) => /учасни/.test(s.them.role);

const SKIN = ["#f0c39c", "#e6b088", "#f6d2b0", "#d79b74"];
const HAIR = ["#4a2f22", "#22242e", "#b9753a", "#8b8f9c", "#7a2f2a"];
const WEAR = ["#c8553f", "#3f7f86", "#d99b33", "#5f7d46", "#8a5a7e"];

const hash = (p: SmsPerson) => [...p.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const look = (n: number) => (n >>> 3) % 3;

/** Людина з телефоном у темряві. bare — лише голова для аватарки, other — співрозмовник, на якого не можна бути схожим */
export function Person({ p, other, crowd, bare, talk }: { p: SmsPerson; other?: SmsPerson; crowd?: boolean; bare?: boolean; talk?: boolean }) {
  const h = useMemo(() => {
    const own = hash(p);
    return other && other.g === p.g && look(own) === look(hash(other)) ? own + 8 : own;
  }, [p, other]);
  const st = { stroke: INK, strokeWidth: 5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const one = (k: number, x: number, y: number, s: number) => {
    const n = h + k * 7;
    const skin = SKIN[n % SKIN.length];
    const hair = HAIR[(n >>> 2) % HAIR.length];
    const wear = WEAR[(n >>> 4) % WEAR.length];
    const kind = look(n);
    return (
      <g key={k} transform={`translate(${x} ${y}) scale(${s})`} {...st}>
        {p.g === "f" && kind !== 1 && <path d="M-36 62q-12-96 36-98 48 2 36 98z" fill={hair} />}
        <path d="M-58 118q0-52 58-52t58 52z" fill={wear} />
        <path d="M-14 50v20q14 12 28 0V50z" fill={skin} />
        <path d="M-33 10q0-38 33-38t33 38q0 46-33 46T-33 10z" fill={skin} />
        {p.g === "m" ? (
          kind === 0 ? (
            <path d="M-35 8q-6-42 36-42 40 0 34 40-10-16-14-22-26 10-46 2-6 8-10 22z" fill={hair} />
          ) : kind === 1 ? (
            <path d="M-34 14q-6-14 0-22 4 6 4 14zM34 14q6-14 0-22-4 6-4 14z" fill={hair} />
          ) : (
            <path d="M-36 0q4-40 36-40t36 40q-36-14-72 0zM-36 0h72" fill={wear} />
          )
        ) : kind === 1 ? (
          <>
            <path d="M-36 14q-6-50 36-50t36 50q-14-26-36-28-22 2-36 28z" fill={hair} />
            <circle cx="0" cy="-44" r="15" fill={hair} />
          </>
        ) : (
          <>
            <path d="M-36 18q-4-54 36-54t36 54q-8-26-34-32-16 20-38 32z" fill={hair} />
            {kind === 2 && [-24, 0, 24].map((c) => <rect key={c} x={c - 10} y={c ? -38 : -46} width="20" height="13" rx="6" fill="#ff9d8a" strokeWidth={3.5} />)}
          </>
        )}
        <circle cx="-13" cy="13" r="8.5" fill="#fff" strokeWidth={3.5} />
        <circle cx="13" cy="13" r="8.5" fill="#fff" strokeWidth={3.5} />
        <circle cx="-11" cy="16" r="3" fill={INK} stroke="none" />
        <circle cx="11" cy="16" r="3" fill={INK} stroke="none" />
        <path d="M-22-2l14-3M22-2l-14-3" fill="none" strokeWidth={4} />
        {p.g === "m" && kind === 1 && <path d="M-15 33q15-14 30 0-15 5-30 0z" fill={hair} strokeWidth={3} />}
        <ellipse className={talk ? "nc-talk" : ""} cx="0" cy="40" rx="7" ry="4.5" fill="#7a2a2a" strokeWidth={3} />
        {!bare && (
          <>
            <path d="M-12 118q-20-22-6-36M44 112q-6-20-22-30" fill="none" stroke={skin} strokeWidth="13" />
            <rect x="-20" y="66" width="42" height="27" rx="5" fill="#1b2440" />
            <circle cx="1" cy="79" r="4" fill="#9fd8ff" stroke="none" />
          </>
        )}
      </g>
    );
  };
  return (
    <svg viewBox={bare ? "-52 -66 104 134" : "-100 -66 200 180"} className="nc-person" preserveAspectRatio={bare ? "xMidYMid slice" : "xMidYMax slice"} aria-hidden>
      {crowd ? [one(1, bare ? -26 : -56, 20, 0.62), one(2, bare ? 26 : 56, 20, 0.62), one(0, 0, bare ? 12 : 6, 0.82)] : one(0, 0, 0, 1)}
    </svg>
  );
}

/** Вікно, за яким не сплять */
export function Window({ p, other, crowd, on, talk, title, note }: { p: SmsPerson; other?: SmsPerson; crowd?: boolean; on: boolean; talk?: boolean; title: string; note: string }) {
  return (
    <figure className="nc-win" data-on={on}>
      <div className="nc-pane">
        <svg viewBox="0 0 200 150" preserveAspectRatio="none" className="nc-room" aria-hidden>
          <rect width="200" height="150" fill="currentColor" />
          <path d="M0 0h200v12H0zM40 150V96q60-26 120 0v54z" fill="#10172b" opacity=".16" />
          <path d="M0 0h34q4 70-20 150H0zM200 0h-34q-4 70 20 150h14z" fill="#b5503f" stroke={INK} strokeWidth="3" />
        </svg>
        <Person p={p} other={other} crowd={crowd} talk={talk} />
      </div>
      <figcaption>
        <b>{title}</b>
        <small>{note}</small>
      </figcaption>
    </figure>
  );
}

/** Нічний двір: місяць, панельки, кілька чужих вікон, де теж не сплять */
export function Yard() {
  const lit = new Set([3, 11, 24, 29, 38, 52, 61, 70]);
  return (
    <svg viewBox="0 0 1180 520" preserveAspectRatio="xMidYMax slice" className="nc-yard" aria-hidden>
      <rect width="1180" height="520" fill="#18233f" />
      <path d="M0 330q300-90 620-40t560-60v290H0z" fill="#1f2d4e" />
      <circle cx="1090" cy="66" r="34" fill="#f6e7bd" />
      <circle cx="1076" cy="58" r="30" fill="#18233f" />
      {[[60, 60], [210, 30], [520, 44], [640, 90], [760, 26], [930, 60], [1010, 130], [440, 120]].map(([x, y]) => (
        <path key={x} d={`M${x - 4} ${y}h8M${x} ${y - 4}v8`} stroke="#8fa0c8" strokeWidth="2" />
      ))}
      <path d="M430 520V170h330v350zM800 520V230h380v290z" fill="#121b33" />
      {Array.from({ length: 72 }, (_, i) => {
        const left = i < 40;
        const k = left ? i : i - 40;
        const x = left ? 452 + (k % 8) * 38 : 824 + (k % 8) * 43;
        const y = (left ? 190 : 252) + Math.floor(k / 8) * 62;
        return <rect key={i} x={x} y={y} width="22" height="30" fill={lit.has(i) ? "#5f5747" : "#1c2845"} />;
      })}
    </svg>
  );
}
