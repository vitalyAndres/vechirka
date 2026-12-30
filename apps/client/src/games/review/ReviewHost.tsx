import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { REVIEW_GOODS, REVIEW_POINTS, reviewLines, type ReviewPublic } from "@vechirka/shared";
import { burst } from "../../lib/confetti";
import { phaseIn } from "../../lib/phase";
import { useReading } from "../../lib/reading";
import { sfx } from "../../lib/sfx";
import { useNarration } from "../../lib/speech";
import type { PlayerView } from "../../lib/types";
import { useCountdown, useGamePublic } from "../../lib/useGame";
import { FitColumn } from "../common";
import { Face } from "../curse/CurseHost";
import { FinalHost } from "../Final";
import { reviewLine } from "../narration";
import type { HostGameProps } from "../types";
import { Box, Star } from "./Goods";
import "./review.css";

type ById = Map<string, PlayerView>;
interface Part {
  g: ReviewPublic;
  byId: ById;
}

export function ReviewHost({ room, state, players }: HostGameProps) {
  const g = useGamePublic<ReviewPublic>(state);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  useNarration(g ? reviewLine(g) : null);
  useSounds(g);
  if (!g) return null;
  if (g.phase === "final") return <FinalHost players={players} room={room} awards={g.awards} />;
  return (
    <FitColumn>
      <Shop g={g} byId={byId} />
    </FitColumn>
  );
}

function useSounds(g: ReviewPublic | null) {
  const key = g ? `${g.round}-${g.phase}-${g.turn}` : "";
  const done = useRef(0);
  useEffect(() => {
    if (!g) return;
    if (g.phase === "roundIntro") sfx.motor();
    if (g.phase === "reveal" && g.reveal) {
      sfx.crack();
      const hits = Object.values(g.reveal.guesses).filter((x) => x.i === g.reveal!.right).length;
      const t = setTimeout(() => {
        if (!hits) return sfx.wrong();
        sfx.surprise();
        burst();
      }, 450);
      return () => clearTimeout(t);
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = g?.done.length ?? 0;
  useEffect(() => {
    if (n > done.current) (g?.phase === "guess" ? sfx.pop : sfx.stamp)();
    done.current = n;
  }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Shop({ g, byId }: Part) {
  const box = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setU(Math.min(el.clientWidth / 1180, el.clientHeight / 520));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const heard = useReviewReading(g);
  return (
    <div ref={box} className="pvz sticker min-h-0 flex-1 overflow-hidden !rounded-2xl" data-testid="review" data-phase={g.phase} style={{ fontSize: 16 * (u || 1) }}>
      <Shelves />
      <motion.div key={`${g.phase}-${g.round}-${g.turn}`} {...phaseIn} className="absolute inset-0 flex flex-col" style={{ padding: "1.1em 1.8em 1.4em", gap: ".8em" }}>
        {g.phase === "intro" ? (
          <Intro />
        ) : (
          <>
            <Top g={g} byId={byId} />
            {(g.phase === "roundIntro" || g.phase === "write" || g.phase === "reply") && <Belt g={g} byId={byId} />}
            {g.phase === "read" && <Read g={g} byId={byId} heard={heard} />}
            {(g.phase === "guess" || g.phase === "reveal") && <Guess g={g} byId={byId} />}
          </>
        )}
      </motion.div>
    </div>
  );
}

/** Стіна пункту видачі: стелажі з чужими замовленнями й підлога */
function Shelves() {
  const row = (y: number, seed: number) =>
    Array.from({ length: 13 }, (_, i) => {
      const n = (i * 7 + seed * 5) % 11;
      const w = 54 + n * 4;
      const h = 34 + ((n * 13) % 5) * 9;
      return n === 3 ? null : <path key={i} d={`M${i * 94 + 8} ${y - h}h${w}v${h}h-${w}zM${i * 94 + 8 + w / 2 - 7} ${y - h}v${h * 0.4}h14v-${h * 0.4}`} />;
    });
  return (
    <svg className="pvz-room" viewBox="0 0 1180 520" preserveAspectRatio="none" aria-hidden>
      <g>
        <path d="M0 0h1180v520H0z" fill="#2b4f9e" />
      </g>
      <g fill="#345cb0" stroke="#264791" strokeWidth="3">
        {row(118, 1)}
        {row(252, 2)}
        {row(386, 4)}
      </g>
      <path d="M0 118h1180v9H0zM0 252h1180v9H0zM0 386h1180v9H0z" fill="#1f3c80" />
      <path d="M0 448h1180v72H0z" fill="#1b2f63" />
    </svg>
  );
}

function Top({ g, byId }: Part) {
  const { seconds } = useCountdown(g.timer, g.serverNow);
  const busy = ["write", "reply", "guess"].includes(g.phase);
  const last = useRef(0);
  useEffect(() => {
    if (busy && seconds <= 5 && seconds > 0 && seconds !== last.current) sfx.tick();
    last.current = seconds;
  }, [busy, seconds]);
  return (
    <div className="flex flex-none items-center" style={{ gap: ".6em", height: "2.4em" }}>
      {g.totalRounds > 1 && (
        <span className="pvz-tag">
          Замовлення {g.round} з {g.totalRounds}
        </span>
      )}
      {g.card && (
        <span className="pvz-tag">
          Відгук {g.turn + 1} з {g.orders.length}
        </span>
      )}
      {g.multiplier > 1 && (
        <span className="pvz-tag" data-hot="true">
          Бали ×{g.multiplier}
        </span>
      )}
      {g.phase === "guess" && (
        <span className="ml-auto flex" style={{ gap: ".35em" }}>
          {g.actors.map((id) => (
            <span key={id} style={{ opacity: g.done.includes(id) ? 1 : 0.35 }}>
              <Face id={id} byId={byId} em={2.2} />
            </span>
          ))}
        </span>
      )}
      {busy && (
        <span className="pvz-tag pvz-title tabular-nums" data-hot={seconds <= 10} style={{ fontSize: "1.5em", marginLeft: g.phase === "guess" ? 0 : "auto" }}>
          {seconds}
        </span>
      )}
    </div>
  );
}

function Intro() {
  const n = REVIEW_POINTS;
  const rules = [
    ["Кожному випадає товар і таємна ніч", "Товар бачать усі, ніч видно лише на своєму телефоні"],
    ["Пишете чесний відгук", "Начебто на пилосос. Насправді про ту саму ніч. Слова, що її видають, заборонено"],
    ["Зала вгадує, що то було", "І скільки зірок сховано у відгуку"],
    ["Натякайте тонко", "Найбільше балів, коли впізнали, але не всі"],
  ];
  return (
    <div className="flex flex-1 items-center" style={{ gap: "3em", padding: "0 1em" }}>
      <div className="flex flex-col items-center text-center" style={{ width: "25em", gap: ".7em" }}>
        <div style={{ width: "17em", height: "15em" }}>
          <Box goods="washer" state="taped" wobble />
        </div>
        <div className="pvz-title" style={{ fontSize: "3.3em" }}>
          Відгук на одну ніч
        </div>
        <div className="pvz-soft" style={{ fontSize: "1.35em" }}>
          Товар поверненню не підлягає
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col" style={{ gap: ".9em" }}>
        {rules.map(([t, text], i) => (
          <motion.div key={t} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.35 }} className="pvz-review" style={{ padding: ".65em 1.1em" }}>
            <b className="pvz-title block" style={{ fontSize: "1.4em" }}>
              {t}
            </b>
            <span style={{ fontSize: "1.2em", fontWeight: 600 }}>{text}</span>
          </motion.div>
        ))}
        <div className="flex flex-wrap" style={{ gap: ".5em" }}>
          <span className="pvz-tag">
            Упізнати ніч: {n.slow}–{n.fast}
          </span>
          <span className="pvz-tag">Зірки: {n.stars}</span>
          <span className="pvz-tag">Тонкий натяк: {n.subtle}</span>
        </div>
      </div>
    </div>
  );
}

function Belt({ g, byId }: Part) {
  const [title, text] =
    g.phase === "roundIntro"
      ? ["Замовлення прибули", g.withReply ? "Цього разу за кожен відгук виправдовуватиметься магазин" : "Кожному товар на люди й ніч по секрету"]
      : g.phase === "write"
        ? ["Пишемо відгуки", "Усі довкола думають, що це про товар. Нехай думають"]
        : ["Магазин відповідає", "Кожному дістався чужий відгук. Виправдовуйтесь ввічливо й нахабно"];
  return (
    <>
      <div className="flex-none">
        <div className="pvz-title" style={{ fontSize: "2.7em" }}>
          {title}
        </div>
        <div className="pvz-soft" style={{ fontSize: "1.3em" }}>
          {text}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-end">
        <div className="pvz-belt">
          {g.orders.map((o, i) => {
            const ready = g.done.includes(o.id);
            return (
              <motion.div key={o.id} className="pvz-lot" initial={g.phase === "roundIntro" ? { x: "90em" } : false} animate={{ x: 0 }} transition={{ duration: 0.9, delay: i * 0.12, ease: "easeOut" }}>
                <span className="pvz-tag" data-hot={ready} style={{ maxWidth: "100%", paddingLeft: ".25em" }}>
                  <Face id={o.id} byId={byId} em={1.8} />
                  <span className="truncate">{byId.get(o.id)?.name}</span>
                </span>
                <Box goods={o.goods} state={g.phase === "write" && !ready ? "open" : "taped"} />
              </motion.div>
            );
          })}
        </div>
        <div className="pvz-rollers" />
        <div className="flex justify-center" style={{ gap: ".8em", padding: ".5em .6em 0", height: "3em" }}>
          {g.orders.map((o) => (
            <span key={o.id} className="min-w-0 flex-1 text-center" style={{ maxWidth: "15em", fontWeight: 800, fontSize: g.orders.length > 5 ? "1em" : "1.15em", lineHeight: 1.1 }}>
              {REVIEW_GOODS[o.goods].title}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

/** Картка відгуку. shown — скільки рядків уже прочитано; stars — null, поки їх сховано */
function Review({ g, byId, shown, stars, size }: Part & { shown: number; stars: number | null; size: string }) {
  const c = g.card!;
  return (
    <div className="pvz-review flex flex-none flex-col" data-testid="review-card" style={{ fontSize: size, gap: ".6em" }}>
      <div className="flex items-center" style={{ gap: ".6em" }}>
        <Face id={c.author} byId={byId} em={2.6} />
        <div className="min-w-0 flex-1">
          <b className="pvz-title block truncate" style={{ fontSize: "1.2em" }}>
            {byId.get(c.author)?.name ?? "Покупець"}
          </b>
          <span style={{ fontSize: ".9em", fontWeight: 700 }}>{c.auto ? "Відгук дописала гра" : `Відгук на ${REVIEW_GOODS[c.goods].on}`}</span>
        </div>
        {stars === null ? (
          <span className="pvz-hidden" style={{ fontSize: ".8em" }}>
            Зірки сховано
          </span>
        ) : (
          <span className="pvz-stars" data-testid="review-stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <motion.span key={n} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.5 + n * 0.12 }}>
                <Star on={n <= stars} />
              </motion.span>
            ))}
          </span>
        )}
      </div>
      {reviewLines(c).map((l, i) => (
        <div key={l.label} className={l.who === "shop" ? "pvz-reply" : ""} style={{ visibility: i < shown ? "visible" : "hidden" }}>
          <span className="pvz-label" data-k={l.label}>
            {l.label}
            {l.who === "shop" && c.reply && byId.get(c.reply.by) ? `, ${byId.get(c.reply.by)!.name}` : ""}
          </span>
          <span style={{ fontWeight: 700 }}>{l.text}</span>
        </div>
      ))}
    </div>
  );
}

function Read({ g, byId, heard }: Part & { heard: number }) {
  const c = g.card!;
  return (
    <div className="flex min-h-0 flex-1 items-center" style={{ gap: "2.4em" }}>
      <div className="flex flex-none flex-col items-center" style={{ width: "24em", gap: ".8em" }}>
        <div style={{ width: "22em", height: "19.5em" }}>
          <Box goods={c.goods} state="taped" wobble />
        </div>
        <div className="pvz-title text-center" style={{ fontSize: "2em" }}>
          {REVIEW_GOODS[c.goods].title}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <Review g={g} byId={byId} shown={heard} stars={null} size="1.5em" />
      </div>
    </div>
  );
}

function Guess({ g, byId }: Part) {
  const r = g.reveal;
  const c = g.card!;
  const lines = reviewLines(c);
  const long = lines.reduce((n, l) => n + l.text.length, 0) > 190;
  return (
    <div className="flex min-h-0 flex-1" style={{ gap: "1.8em" }}>
      <div className="flex min-h-0 flex-col" style={{ width: "34em", gap: "1em" }}>
        <Review g={g} byId={byId} shown={9} stars={r ? r.stars : null} size={long ? "1.08em" : "1.2em"} />
        <div className="relative flex min-h-0 flex-1 items-end justify-center">
          <Box goods={c.goods} state={r ? "burst" : "taped"} wobble={!r} />
          {r && (
            <motion.div className="pvz-note pvz-title" data-testid="review-note" data-small={long} initial={{ x: "-50%", y: "3em", scale: 0.2, rotate: 8 }} animate={{ x: "-50%", y: 0, scale: 1, rotate: -2 }} transition={{ type: "spring", stiffness: 260, damping: 15, delay: 0.35 }}>
              {g.options[r.right]}
            </motion.div>
          )}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col" style={{ gap: ".55em" }}>
        <div className="pvz-title flex-none" style={{ fontSize: "2.1em" }}>
          {r ? "Ось що то було" : "Що то була за ніч?"}
        </div>
        {g.options.map((o, i) => (
          <div key={o} className="pvz-option" data-alb={`opt-${i}`} data-testid="review-option" data-right={r ? i === r.right : undefined}>
            <span className="min-w-0 flex-1" style={{ fontSize: "1.3em" }}>
              {o}
            </span>
            {r && (
              <span className="flex flex-none" style={{ gap: ".15em" }}>
                {Object.entries(r.guesses)
                  .filter(([, x]) => x.i === i)
                  .map(([id]) => (
                    <Face key={id} id={id} byId={byId} em={1.9} />
                  ))}
              </span>
            )}
          </div>
        ))}
        <div className="flex flex-none flex-wrap items-center" style={{ gap: ".45em", minHeight: "2.4em" }}>
          {r && <Gained g={g} byId={byId} />}
        </div>
      </div>
    </div>
  );
}

function Gained({ g, byId }: Part) {
  const r = g.reveal!;
  const c = g.card!;
  const mine = r.gained[c.author];
  return (
    <>
      <span className="pvz-tag" data-hot={r.subtle}>
        {c.auto ? "Без автора, без балів" : r.subtle ? `Тонкий натяк. ${byId.get(c.author)?.name}: +${mine}` : mine ? `Упізнали всі. ${byId.get(c.author)?.name}: +${mine}` : "Ніхто не впізнав"}
      </span>
      {Object.values(r.guesses).some((x) => x.stars === r.stars) && <span className="pvz-tag">Зірки вгадано, разів: {Object.values(r.guesses).filter((x) => x.stars === r.stars).length}</span>}
    </>
  );
}

function useReviewReading(g: ReviewPublic) {
  return useReading({
    on: g.phase === "read",
    id: `review-${g.round}-${g.turn}`,
    timer: g.timer,
    serverNow: g.serverNow,
    lineAt: g.lineAt,
    lines: () => {
      const c = g.card!;
      return reviewLines(c).map((l, i) => ({
        text: `${i ? "" : `Відгук на ${REVIEW_GOODS[c.goods].on}. `}${l.label}: ${l.text}`,
        style: l.who === "shop" ? { pitch: 0.9, rate: 0.97, size: 0.9, gender: "m", fx: "phone", st: "M2" } : undefined,
      }));
    },
  });
}
