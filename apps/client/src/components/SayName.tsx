import type { Room } from "@colyseus/sdk";
import { ACUTE, Msg, normalizeSay, SAY_MAX_LENGTH } from "@vechirka/shared";
import { useEffect, useState } from "react";
import { buzz } from "../lib/sfx";
import { lastSay } from "../lib/storage";
import type { PlayerView } from "../lib/types";
import { spoken } from "../lib/voice/spoken";

const VOWEL = /[аеєиіїоуюя]/i;

/** Чи є на сервері голос, що розуміє наголоси (Supertonic) */
let stressReady: Promise<boolean> | null = null;
const canStress = () =>
  (stressReady ??= fetch("/api/tts/engines")
    .then((r) => r.json())
    .then((d: { engines: { id: string; voices: unknown[] }[] }) => d.engines.some((e) => e.id === "supertonic" && e.voices.length > 0))
    .catch(() => {
      stressReady = null;
      return false;
    }));

/** «Як тебе вимовляти»: наголос на потрібну голосну або ім'я, записане так, як воно звучить */
export function SayName({ room, me }: { room: Room; me: PlayerView }) {
  const [open, setOpen] = useState(false);
  const [stress, setStress] = useState(false);
  const say = me.say || spoken(me.name).replace(/(?<![а-щьюяєіїґ'])[а-щьюяєіїґ]/giu, (c) => c.toUpperCase());
  const plain = say.replaceAll(ACUTE, "");
  const [draft, setDraft] = useState(plain);
  const bad = normalizeSay(draft) === null;

  useEffect(() => void canStress().then(setStress), []);
  useEffect(() => setDraft(plain), [plain]);
  // Нова кімната, те саме ім'я — вимову вже налаштовано минулого разу
  useEffect(() => {
    const old = lastSay.get();
    if (!me.say && old?.name === me.name) room.send(Msg.SetSay, old.say);
  }, [room]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = (next: string) => {
    buzz(15);
    room.send(Msg.SetSay, next);
    lastSay.set({ name: me.name, say: next });
  };

  /** Місця голосних у слові, де їх принаймні дві: в однієї голосної вибору немає */
  const marks: boolean[] = [...plain].map(() => false);
  for (const w of plain.matchAll(/[^\s-]+/g)) {
    const at = [...w[0]].flatMap((c, i) => (VOWEL.test(c) ? [w.index + i] : []));
    if (at.length > 1) for (const i of at) marks[i] = true;
  }
  /** Котрі літери зараз наголошені */
  const on = new Set<number>();
  let n = 0;
  for (const c of say) if (c === ACUTE) on.add(n - 1); else n++;

  const tap = (i: number) => {
    const from = Math.max(plain.lastIndexOf(" ", i), plain.lastIndexOf("-", i)) + 1;
    const rest = plain.slice(i).search(/[\s-]/);
    const to = rest < 0 ? plain.length : i + rest;
    const next = new Set([...on].filter((k) => k < from || k >= to));
    if (!on.has(i)) next.add(i);
    send([...plain].map((c, k) => (next.has(k) ? c + ACUTE : c)).join(""));
  };

  if (!open)
    return (
      <button type="button" data-testid="say-open" onClick={() => setOpen(true)} className="-mt-1 self-center px-2 py-1 text-sm text-cream/60 underline decoration-dotted underline-offset-4">
        Ведучий перекручує твоє ім'я?
      </button>
    );
  return (
    <section className="card flex flex-col gap-3 p-4" data-testid="say">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-display text-lg leading-tight font-black">Як тебе вимовляти?</h2>
        <button type="button" onClick={() => setOpen(false)} className="btn-ghost -mt-1 px-2 text-sm">
          Готово
        </button>
      </div>
      {stress && marks.includes(true) && (
        <>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1" role="group" aria-label="Літери імені">
            {[...plain.matchAll(/\S+/g)].map((w) => (
              // Слово не розриваємо між рядками; завелике — стискається
              <span key={w.index} className="flex max-w-full gap-0.5">
                {[...w[0]].map((c, k) => {
                  const i = w.index + k;
                  return marks[i] ? (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={on.has(i)}
                      data-testid={`say-${i}`}
                      onClick={() => tap(i)}
                      className={`font-display h-12 w-10 min-w-6 shrink rounded-lg border-2 border-ink text-2xl font-black transition active:scale-90 ${on.has(i) ? "bg-sun text-ink" : "bg-night-2 text-cream"}`}
                    >
                      {on.has(i) ? c + ACUTE : c}
                    </button>
                  ) : (
                    <span key={i} className="font-display flex h-12 shrink-0 items-center justify-center text-2xl font-black text-cream/55">
                      {c}
                    </span>
                  );
                })}
              </span>
            ))}
          </div>
          <p className="text-center text-sm leading-snug text-cream/60">Торкнись наголошеної голосної — і ведучий одразу скаже ім'я з екрана</p>
        </>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!bad) send(normalizeSay(draft)!);
        }}
      >
        <input
          className="input min-w-0 flex-1 text-base"
          aria-label="Як звучить ім'я"
          data-testid="say-text"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={SAY_MAX_LENGTH}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button className="btn-primary px-4 text-base" disabled={bad}>
          Сказати
        </button>
      </form>
      <p className="text-xs leading-snug text-cream/50">{bad ? "Лише українські літери, щоб голос зміг прочитати" : "Можна записати так, як чується. На екрані ім'я не зміниться"}</p>
    </section>
  );
}
