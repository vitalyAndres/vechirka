import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  seaArea,
  AD_ACTORS,
  AD_PER_AD,
  AD_MUSIC,
  AD_VOICES,
  ALIAS_MODE_ORDER,
  EMOJI_PALETTE,
  golfCourse,
  golfPinAt,
  LT,
  LT_SPOTS,
  TT,
  type TtCard,
  type TtFighter,
  ltPocketX,
  ltSlotX,
  type LtCard,
  type LtPart,
  type LtPocket,
  TEL_H,
  TEL_W,
  WHEEL_ALPHABET,
  WHEEL_SECTORS,
  duelRule,
  whoDeck,
  wordsAdjacent,
} from "@vechirka/shared";
import { commonWords } from "../games/words/dictionary.ts";
import { chapaevBotShot } from "../games/chapaev/bot.ts";
import { golfBotShot } from "../games/golf/bot.ts";
import { mafiaBotClaim, mafiaBotPick, mafiaBotPoint, mafiaBotVote, mafiaSuspicion, type MafiaBotView } from "../games/mafia/bot.ts";
import { maskTitle } from "../games/emoji/EmojiGame.ts";
import { PP_CHOSEN, curseBombProblem } from "@vechirka/shared";
import { PP_QUESTIONS } from "../games/powerpointer/content.ts";
import { EMOJI_TITLES, EMOJI_TITLES_ADULT } from "../games/emoji/content.ts";
import { WHO_PEOPLE, WHO_THINGS, deckAnswer, type WhoCard } from "../games/whoami/content.ts";
import { whoMatches } from "../games/whoami/WhoamiGame.ts";
import { BARKS, DIRT, POISON, SNAPS, autoCurse } from "../games/curse/content.ts";
import { GM_BOT_TEXT } from "../games/gradus/content.ts";
import { REVIEW_NIGHTS, REVIEW_REPLIES } from "../games/review/content.ts";
import { MANUAL_PROBLEMS, MANUAL_PROBLEMS_ADULT, MANUAL_SECRETS, MANUAL_SECRETS_ADULT, MANUAL_SOLUTIONS, MANUAL_SOLUTIONS_ADULT } from "../games/manual/content.ts";
import { TALE_ENDINGS, TALE_ENDINGS_ADULT, TALE_GOALS, TALE_GOALS_ADULT, TALE_HEROES, TALE_HEROES_ADULT } from "../games/tale/content.ts";
import { SMS_BOT } from "../games/sms/content.ts";
import { normalizeAnswer } from "../games/util.ts";
import {
  BOT_AWARDS,
  BOT_COMMENTS,
  BOT_DESCRIBE,
  BOT_FILLS,
  BOT_EDITS,
  BOT_FINE,
  BOT_GUESSES,
  BOT_LIES,
  BOT_BUBBLES,
  BOT_QUIPS,
  BOT_RAP_WORDS,
  BOT_SLOGANS,
  BOT_STEPS,
  BOT_TALE,
  BOT_WISDOM,
} from "./texts.ts";
import { RAP_FACTS, RAP_NO_RHYME, RAP_OPENERS } from "../games/rap/bars.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Пам'ять бота в межах гри; wait — через скільки мс подивитися знову */
export interface BotMem {
  wait?: number;
  [key: string]: any;
}

export interface BotView {
  me: string;
  /** Публічний стан гри — як на телефоні */
  pub: any;
  /** Приватний стан бота (або null, поки гра нічого не надіслала) */
  priv: any;
  players: { id: string; name: string; bot: boolean }[];
  now: number;
  rnd: () => number;
  adult: boolean;
  mem: BotMem;
}

/** Мізки бота для однієї гри: дивиться на стан і повертає дію (або null — нічого не робити) */
export type Brain = (v: BotView) => unknown;

const pick = <T>(v: BotView, arr: readonly T[]): T | undefined => (arr.length ? arr[Math.floor(v.rnd() * arr.length)] : undefined);
const others = (v: BotView) => v.players.filter((p) => p.id !== v.me);
const lowerFirst = (s: string) => s.charAt(0).toLocaleLowerCase("uk") + s.slice(1);
const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase("uk") + s.slice(1);

/**
 * «Подумав» достатньо: бот відповідає не миттєво, а в якийсь момент між lo і hi частками таймера фази
 * (свій момент для кожного бота й кожної фази). Без таймера — за секунду-дві.
 */
function ready(v: BotView, lo = 0.1, hi = 0.35): boolean {
  const t = v.pub.timer as { endsAt: number; duration: number } | null;
  const key = `${v.pub.phase}|${t?.endsAt ?? ""}`;
  if (v.mem.readyKey !== key) {
    v.mem.readyKey = key;
    v.mem.readyAt = t ? t.endsAt - t.duration + t.duration * (lo + v.rnd() * (hi - lo)) : v.now + 800 + v.rnd() * 1500;
  }
  return v.now >= v.mem.readyAt;
}

/** Один раз на ключ (наприклад, лайк на кожен ланцюжок) */
function once(v: BotView, key: string): boolean {
  const seen: Set<string> = (v.mem.once ??= new Set<string>());
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
}

/** Рядок, якого цей бот ще не казав; різні боти починають з різних місць списку */
function fresh(v: BotView, list: readonly string[]): string {
  const at = Math.floor((v.pub.timer?.endsAt ?? 0) / 1000) + v.players.findIndex((p) => p.id === v.me) * 3;
  const said: Set<string> = (v.mem.said ??= new Set<string>());
  let text = list[((at % list.length) + list.length) % list.length];
  for (let i = 0; i < list.length && said.has(text); i++) text = list[(list.indexOf(text) + 1) % list.length];
  said.add(text);
  return text;
}

// ---------- Словник для «Слів» і «Еліаса» ----------

let wordList: string[] | null = null;
function allWords(): string[] {
  if (wordList) return wordList;
  const file = join(dirname(fileURLToPath(import.meta.url)), "../../assets/uk-common-words.txt");
  wordList = readFileSync(file, "utf8")
    .split("\n")
    .map((l) => l.trim().toLocaleLowerCase("uk"))
    .filter((l) => l && !l.startsWith("#"));
  return wordList;
}

/** Усі слова в сітці «Слів» разом зі шляхами клітинок */
function gridWords(grid: string[]): { word: string; cells: number[] }[] {
  const size = Math.round(Math.sqrt(grid.length));
  const dict = commonWords();
  const out = new Map<string, number[]>();
  const used = new Array(grid.length).fill(false);
  const path: number[] = [];
  const dfs = (i: number, prefix: string) => {
    const s = prefix + grid[i].toLocaleLowerCase("uk");
    if (!dict.hasPrefix(s)) return;
    used[i] = true;
    path.push(i);
    if (s.length >= 3 && dict.has(s) && !out.has(s)) out.set(s, [...path]);
    for (let j = 0; j < grid.length; j++) if (!used[j] && wordsAdjacent(i, j, size)) dfs(j, s);
    path.pop();
    used[i] = false;
  };
  for (let i = 0; i < grid.length; i++) dfs(i, "");
  return [...out].map(([word, cells]) => ({ word, cells }));
}

// ---------- Малюнок для «Зіпсованого телефона» ----------

/**
 * «Градус маразму»: бот малює градус буквально. Пика тим більша, червоніша й щасливіша, чим він вищий;
 * у гібриді кола — перша річ, квадрати — друга (на одну фігуру може збрехати).
 */
function gradusDoodle(v: BotView, target: number, mix: boolean) {
  const ring = (rx: number, ry: number, x: number, y: number, from = 0, to = Math.PI * 2) =>
    Array.from({ length: 25 }, (_, k) => from + ((to - from) * k) / 24).flatMap((a) => [Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry)]);
  if (mix) {
    const n = Math.min(10, Math.max(0, Math.round(target / 10) + (v.rnd() < 0.5 ? 0 : v.rnd() < 0.5 ? 1 : -1)));
    return Array.from({ length: 10 }, (_, i) => {
      const x = 130 + (i % 5) * 185;
      const y = 240 + Math.floor(i / 5) * 270;
      return i < n ? { c: 1, w: 2, p: ring(62, 62, x, y) } : { c: 5, w: 2, p: [x - 60, y - 60, x + 60, y - 60, x + 60, y + 60, x - 60, y + 60, x - 60, y - 60] };
    });
  }
  const k = target / 100;
  const r = 90 + k * 200;
  const smile = (k - 0.45) * r;
  const strokes = [
    { c: k < 0.3 ? 5 : k < 0.5 ? 4 : k < 0.7 ? 3 : k < 0.9 ? 2 : 1, w: 2, p: ring(r, r, 500, 375) },
    { c: 0, w: 2, p: ring(r * 0.07, r * 0.07, 500 - r * 0.36, 375 - r * 0.25) },
    { c: 0, w: 2, p: ring(r * 0.07, r * 0.07, 500 + r * 0.36, 375 - r * 0.25) },
    { c: 0, w: 1, p: [-1, -0.5, 0, 0.5, 1].flatMap((x) => [Math.round(500 + x * r * 0.5), Math.round(375 + r * 0.32 + smile * 0.5 * (1 - x * x * 2) * 0.6)]) },
  ];
  // Що вищий градус, то більше іскор навколо
  for (let i = 0; i < Math.round(k * 9); i++) {
    const a = (i / 9) * Math.PI * 2 + v.rnd() * 0.4;
    const at = (q: number) => [Math.round(500 + Math.cos(a) * r * q * 1.2), Math.round(375 + Math.sin(a) * Math.min(340, r * q))];
    strokes.push({ c: 1 + (i % 7), w: 1, p: [...at(1.12), ...at(1.35)] });
  }
  return strokes;
}

/** Каракуля: коло-голова, очі, усмішка і пара рисок — «я художник, я так бачу» */
function doodle(v: BotView) {
  const cx = 300 + v.rnd() * 400;
  const cy = 250 + v.rnd() * 250;
  const r = 90 + v.rnd() * 80;
  const ring = (rx: number, ry: number, x: number, y: number, from = 0, to = Math.PI * 2) => {
    const p: number[] = [];
    for (let k = 0; k <= 24; k++) {
      const a = from + ((to - from) * k) / 24;
      p.push(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry));
    }
    return p;
  };
  const color = 1 + Math.floor(v.rnd() * 8);
  const strokes = [
    { c: color, w: 1, p: ring(r, r * (0.8 + v.rnd() * 0.4), cx, cy) },
    { c: 0, w: 2, p: ring(8, 8, cx - r * 0.35, cy - r * 0.2) },
    { c: 0, w: 2, p: ring(8, 8, cx + r * 0.35, cy - r * 0.2) },
    { c: 0, w: 1, p: ring(r * 0.45, r * 0.3, cx, cy + r * 0.1, 0.2, Math.PI - 0.2) },
  ];
  for (let i = 0; i < 3; i++) {
    const x = Math.round(v.rnd() * TEL_W);
    const y = Math.round(v.rnd() * TEL_H);
    strokes.push({ c: Math.floor(v.rnd() * 9), w: 1, p: [x, y, Math.round(x + (v.rnd() - 0.5) * 300), Math.round(y + (v.rnd() - 0.5) * 300)] });
  }
  return strokes;
}

// ---------- Мізки ----------

/** Зал (для всіх ігор): бот ставить навмання й інколи сміється */
export function hallBrain(v: BotView): unknown {
  const bet = v.pub?.hall?.bet;
  const laugh = v.pub?.hall?.laugh;
  const mine = v.priv?.hall;
  if (!mine) return null;
  // Рішення «коли» — своє на кожну ставку й кожен жарт
  const at = (key: string, lo: number, hi: number) => {
    const m: Record<string, number> = (v.mem.hallAt ??= {});
    m[key] ??= v.now + lo + v.rnd() * (hi - lo);
    return v.now >= m[key];
  };
  if (mine.canBet && !mine.myBet && bet && at(`bet-${bet.key}`, 700, 2600)) return { type: "hallBet", key: bet.key, option: pick(v, bet.options as { id: string }[])?.id };
  if (mine.canLaugh && !mine.laughed && laugh && at(`laugh-${laugh.key}`, 900, 2600) && once(v, `laugh-${laugh.key}`) && v.rnd() < 0.35) return { type: "hallLaugh", key: laugh.key };
  return null;
}

/** «Пиріг із сюрпризом»: їдок зважує ризик і вирішує, грати карту чи кусати */
function pieEater(v: BotView): unknown {
  const { pub, priv } = v;
  const can = (c: string) => (priv.playable as string[]).includes(c);
  const has = (c: string) => (priv.hand as string[]).includes(c);
  const play = (c: string) => ({ type: "play", card: c });
  const next = priv.known[0] as string | undefined;
  const risk = next ? (next === "cracker" ? 1 : 0) : pub.crackers / Math.max(1, pub.left);
  const steal = () => {
    const rich = others(v)
      .filter((p) => !pub.out.includes(p.id) && (pub.hands[p.id] ?? 0) > 0)
      .sort((a, b) => pub.hands[b.id] - pub.hands[a.id] || v.rnd() - 0.5)[0];
    return rich ? { type: "play", card: "steal", target: rich.id } : null;
  };
  const eat = { type: "eat" };
  if (risk === 0) return eat;
  // Без вогнегасника страшно вже від 15%, з ним — хіба що петарда точно наступна
  const scared = risk > (has("ext") ? 0.45 : 0.15);
  if (scared && !next && can("peek")) return play("peek");
  if (scared) {
    const outs = shuffleIds(v, ["pass", "shuffle", "spoon"].filter(can));
    if (outs.length) return play(outs[0]);
    if (can("steal")) return steal() ?? eat;
  }
  if (can("pepper") && v.rnd() < 0.35) return play("pepper");
  if (can("steal") && v.rnd() < 0.3) return steal() ?? eat;
  return eat;
}

const shuffleIds = (v: BotView, a: string[]) => a.map((x) => [v.rnd(), x] as const).sort((p, q) => p[0] - q[0]).map(([, x]) => x);

/** Жарт бота для дуелі з умовою: підганяємо готовий або беремо запасний */
function ruledQuip(v: BotView, rule: string | null): string {
  const quip = pick(v, BOT_QUIPS)!;
  const r = duelRule(rule);
  if (!r || r.ok(quip)) return quip;
  const spare: Record<string, string[]> = {
    two: ["Кіт винен", "Борщ", "Податкова", "Чергова нарада"],
    long: ["Кажуть, так робив ще мій дід і нічого", "Спершу сісти, потім лягти, потім уже подумати"],
    question: ["А що, так можна було?", "Може, просто поспати?"],
    noO: ["Кіт, лише кіт", "Дід на даху", "Все через Wi-Fi"],
    digit: ["37 котів", "Борщ, 5 літрів", "2 роки без сну"],
    caps: [quip.toLocaleUpperCase("uk")],
  };
  return pick(v, spare[r.id] ?? [quip])!;
}

export const BRAINS: Record<string, Brain> = {
  bluff(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "write" && !priv.myLie && ready(v)) return { type: "lie", text: pick(v, BOT_LIES) };
    if (pub.phase === "choose" && !priv.myChoice && ready(v, 0.15, 0.45)) {
      const o = pick(v, (pub.options as { id: string }[]).filter((o) => o.id !== priv.myOptionId));
      return o && { type: "choose", optionId: o.id, sure: priv.sureLeft > 0 && v.rnd() < 0.25 };
    }
    // Регоче з чогось іншого, ніж обрано
    if (pub.phase === "choose" && priv.myChoice && !priv.myLaugh && ready(v, 0.15, 0.45)) {
      const o = pick(v, (pub.options as { id: string }[]).filter((o) => o.id !== priv.myOptionId && o.id !== priv.myChoice));
      return o && { type: "laugh", optionId: o.id };
    }
    return null;
  },

  duel(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if ((pub.phase === "write" || pub.phase === "showdownWrite") && ready(v)) {
      const p = (priv.prompts as { id: string; answer: string | null }[]).find((p) => !p.answer) as { id: string; rule?: string | null; scene?: string | null } | undefined;
      if (p) return { type: "answer", promptId: p.id, text: (p.scene && pick(v, BOT_BUBBLES[p.scene] ?? [])) || ruledQuip(v, p.rule ?? null) };
    }
    const m = pub.matchup;
    if (pub.phase === "vote" && m && !m.result && m.voters.includes(v.me) && priv.myVote == null && ready(v, 0.15, 0.45)) {
      const sides = [0, 1].filter((i) => m.answers[i] !== null);
      return { type: "vote", choice: String(pick(v, sides.length ? sides : [0, 1])), super: priv.superLeft && v.rnd() < 0.2 };
    }
    if (pub.phase === "vote" && m && !m.result && !m.voters.includes(v.me) && v.rnd() < 0.12) return { type: "antic", kind: pick(v, ["jump", "wave", "spin"]) };
    if (pub.phase === "showdownVote" && pub.showdown && priv.myVote == null && ready(v, 0.15, 0.45)) {
      const o = pick(v, (pub.showdown.options as { id: string }[]).filter((o) => o.id !== priv.myOptionId));
      return o && { type: "vote", choice: o.id };
    }
    return null;
  },

  ad(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "invent" && priv.invention && !priv.invention.product && ready(v, 0.15, 0.5)) return { type: "invent", product: pick(v, priv.invention.ideas as string[]) };
    if ((pub.phase === "relay" || pub.phase === "write") && priv.brief && !priv.draft && ready(v, 0.15, 0.4)) {
      const product = String(priv.brief.product);
      const line = pick(v, BOT_SLOGANS)!;
      const ideas = priv.ideas as string[];
      const own = line.startsWith("{p}") ? line.replace("{p}", product) : line.replace("{p}", lowerFirst(product));
      const slogans = pub.phase === "relay" || pub.format === "finale" ? ideas : [];
      return {
        type: "submit",
        problem: ideas[0],
        slogan: slogans.length && v.rnd() < 0.7 ? pick(v, slogans) : own,
        fine: pub.phase === "relay" && pub.step === 2 ? ideas[0] : pick(v, BOT_FINE),
        voice: pick(v, AD_VOICES)!.id,
        music: pick(v, AD_MUSIC)!.id,
        actor: pick(v, AD_ACTORS)!.id,
        genre: pick(v, priv.genres as string[]) ?? null,
      };
    }
    if (pub.phase === "edit" && priv.edit && !priv.edit.sent && ready(v, 0.2, 0.6)) {
      const words = priv.edit.words as string[];
      const long = words.map((w, i) => ({ w, i })).filter((x) => x.w.replace(/[^\p{L}]/gu, "").length > 4);
      const word = pick(v, long)?.i ?? null;
      return { type: "edit", word, to: pick(v, BOT_EDITS)! };
    }
    const canPay = (i: number) => priv.wallet > 0 && (priv.spent[i] ?? 0) < AD_PER_AD && !(priv.closed as number[]).includes(i);
    if (pub.phase === "show") {
      // Щоразу кидаємо щось різне: 0–2 купюри, врозкид за часом ролика
      const key = `pay-${pub.round}-${pub.showIndex}`;
      if (v.mem[key] === undefined) v.mem[key] = v.rnd() < 0.35 ? 0 : 1 + Math.floor(v.rnd() * 2);
      const n = priv.spent[pub.showIndex] ?? 0;
      if (n < v.mem[key] && canPay(pub.showIndex) && ready(v, 0.45 + n * 0.12, 0.7 + n * 0.12)) return { type: "pay", index: pub.showIndex };
    }
    if (pub.phase === "sale" && !pub.done.includes(v.me) && ready(v, 0.1, 0.4)) {
      const ad = pick(v, (pub.ads as { index: number }[]).filter((a) => canPay(a.index)));
      return ad ? { type: "pay", index: ad.index } : { type: "leave" };
    }
    return null;
  },

  whoami(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "write" && priv.write && !priv.write.text && ready(v, 0.1, 0.35)) return { type: "write", text: pick(v, WHO_PEOPLE)!.name };
    if (pub.phase === "answer" && priv.role === "answerer" && !priv.myVote && pub.current && ready(v, 0.1, 0.45)) {
      const card = priv.secret?.id ? whoCard(priv.secret.id) : null;
      let vote = card && pub.current.deck ? deckAnswer(card, pub.current.deck) : "unknown";
      if (priv.liar && (vote === "yes" || vote === "no")) vote = vote === "yes" ? "no" : "yes";
      return { type: "answer", vote };
    }
    if (pub.phase === "judge" && priv.role === "answerer" && priv.myJudge == null && pub.judge && priv.secret && ready(v, 0.1, 0.4)) {
      const words = (s: string) => normalizeAnswer(s).split(" ").filter((w) => w.length >= 4);
      const target = words(priv.secret.name);
      const ok = whoMatches([priv.secret.name], pub.judge.guess) || words(pub.judge.guess).some((w) => target.includes(w));
      return { type: "judge", ok };
    }
    if (pub.phase === "ask" && priv.role === "guesser" && ready(v, 0.06, 0.22)) return whoGuesser(v);
    return null;
  },

  pie(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (priv.ghost) {
      if (priv.canBoo && once(v, `boo-${pub.round}-${pub.bite?.n ?? 0}`) && v.rnd() < 0.08) return { type: "boo" };
      if (pub.phase === "turn" && !priv.bet && ready(v, 0.05, 0.2)) return { type: "bet", bet: pub.crackers / Math.max(1, pub.left) > 0.25 ? "boom" : "safe" };
      return null;
    }
    if (pub.phase === "react" && priv.canNope) {
      if (!ready(v, 0.25, 0.7) || !once(v, `nope-${pub.timer?.endsAt}`)) return null;
      const p = pub.play;
      const mine = p.by === v.me;
      const cancelled = p.nopes.length % 2 === 1;
      // Свою скасовану карту рятуємо; чужу б'ємо, якщо вона проти нас
      const want = mine ? (cancelled ? 0.5 : 0) : cancelled ? 0.05 : p.target === v.me ? 0.65 : 0.08;
      return v.rnd() < want ? { type: "nope" } : null;
    }
    if (pub.phase === "defuse" && priv.hideMax != null && ready(v, 0.15, 0.4)) {
      // Ще їсти самому — ховаємо глибше; інакше часто підкладаємо найближчим сусідам
      const near = pub.eatsLeft > 1 ? 0 : 0.5;
      const pos = v.rnd() < near ? Math.floor(v.rnd() * 3) : Math.floor(v.rnd() * (priv.hideMax + 1));
      return { type: "hide", pos: Math.max(pub.eatsLeft > 1 ? 2 : 0, pos) };
    }
    if (pub.phase === "slice" && priv.canMore && ready(v, 0.25, 0.6) && once(v, `more-${pub.bite?.n}`)) {
      // Знає, що далі безпечно, — бере; інакше ризикує, коли петард мало, а вогнегасник є
      const next = priv.known[0];
      const risk = pub.crackers / Math.max(1, pub.left);
      const want = next ? (next === "cracker" ? 0 : 0.95) : priv.hand.includes("ext") ? 0.35 - risk : 0.12 - risk;
      return { type: v.rnd() < want ? "more" : "enough" };
    }
    if (pub.phase === "turn" && priv.canEat && ready(v, 0.08, 0.3)) return pieEater(v);
    return null;
  },

  tale(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "cast" && !priv.hero && ready(v, 0.15, 0.45)) {
      // Спільне зерно — кінець таймера: два боти не вигадають того самого героя
      const list = v.adult ? [...TALE_HEROES_ADULT, ...TALE_HEROES] : TALE_HEROES;
      const at = Math.floor((pub.timer?.endsAt ?? 0) / 1000) + v.players.findIndex((p) => p.id === v.me);
      const h = list[((at % list.length) + list.length) % list.length];
      return { type: "hero", name: h.name, secret: h.secret };
    }
    if (pub.phase === "write" && priv.task && priv.task.text == null && pub.kind !== "blind" && ready(v, 0.15, 0.45)) {
      const wish = pub.kind === "open" ? [...TALE_GOALS, ...TALE_GOALS_ADULT].find((g) => g.text === priv.goal) : undefined;
      if (wish && v.rnd() < 0.5) return { type: "line", text: wish.line };
      const list = pub.kind === "ending" ? (v.adult ? [...TALE_ENDINGS, ...TALE_ENDINGS_ADULT] : TALE_ENDINGS) : BOT_TALE.map(upperFirst);
      return { type: "line", text: fresh(v, list) };
    }
    if (pub.phase === "judge" && !pub.done.includes(v.me) && ready(v, 0.1, 0.4)) {
      const text = (pub.books[0]?.lines as { text: string }[] | undefined)?.map((l) => l.text.toLocaleLowerCase("uk")).join(" ") ?? "";
      const g = (pub.goals as { playerId: string; text: string }[]).find((g) => g.playerId !== v.me && priv.judged[g.playerId] === undefined);
      return g && { type: "judge", id: g.playerId, ok: !![...TALE_GOALS, ...TALE_GOALS_ADULT].find((x) => x.text === g.text)?.key.test(text) };
    }
    if (pub.phase === "write" && priv.task && priv.task.text == null && ready(v, 0.15, 0.4)) {
      const twist = String(priv.task.prompt ?? "").replace(/[….]+$/u, "").trim();
      const end = pick(v, BOT_TALE)!;
      // Підкинуту річ бот інколи вплітає — просто дописує в кінець
      const item = priv.task.item && v.rnd() < 0.6 ? `, а поруч — ${priv.task.item}` : "";
      return { type: "line", text: `${twist ? `${twist} ${end}` : upperFirst(end)}`.replace(/([.!?…]*)$/u, `${item}$1`) };
    }
    if (pub.phase === "write" && priv.toss && !priv.toss.picked && !(priv.task && priv.task.text == null) && ready(v, 0.1, 0.5)) return { type: "toss", word: pick(v, priv.toss.options as string[]) };
    if (pub.phase === "vote" && !pub.done.includes(v.me) && priv.myVotes.length < pub.votesEach && ready(v, 0.1, 0.35)) {
      const lines = pub.cards as { id: number; auto: boolean }[];
      const l = pick(
        v,
        lines.filter((l) => !l.auto && !priv.mine.includes(l.id) && !priv.myVotes.includes(l.id)),
      );
      return l && { type: "vote", id: l.id };
    }
    return null;
  },

  tote(v) {
    const { pub, priv } = v;
    if (!priv || priv.seat < 0) return null;
    if (pub.phase === "bet" && !priv.ready) {
      if (!ready(v, 0.08, 0.4)) return null;
      if (priv.bets.reduce((a: number, b: number) => a + b, 0) === TT.tickets) return { t: "ready" };
      // Два квитки на улюбленця, третій куди заманеться
      const bets = [0, 0, 0, 0];
      const main = Math.floor(v.rnd() * bets.length);
      bets[main] = v.rnd() < 0.35 ? 3 : 2;
      if (bets[main] === 2) bets[Math.floor(v.rnd() * bets.length)]++;
      return { t: "bet", bets };
    }
    if (pub.phase === "fight" && priv.hand.length && v.now >= priv.nextAt) {
      const go = (v.mem.tote ??= { round: 0, at: 0 });
      if (go.round !== pub.round) Object.assign(go, { round: pub.round, at: v.now + 2500 + v.rnd() * 5000 });
      if (v.now < go.at) return null;
      go.at = v.now + 5000 + v.rnd() * 4000;
      const alive = pub.fighters.map((f: TtFighter, i: number) => i).filter((i: number) => !pub.fighters[i].out) as number[];
      const mine = [...alive].sort((a, b) => priv.bets[b] - priv.bets[a]).find((i) => priv.bets[i] > 0);
      const foe = pick(v, alive.filter((i) => i !== mine).sort((a, b) => pub.fighters[b].hp - pub.fighters[a].hp).slice(0, 2));
      const card = pick(v, priv.hand as TtCard[]);
      const to = card && (card.kind === "wrench" || card.kind === "energy" ? (mine ?? foe) : foe);
      if (!card || to === undefined) return null;
      const [x, y] = pub.dots[to];
      return { t: "toss", card: card.id, x: x + (v.rnd() - 0.5) * 90, y: y + (v.rnd() - 0.5) * 90 };
    }
    return null;
  },

  lototron(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "build" && !priv.ready) {
      if (!ready(v, 0.06, 0.3)) return null;
      const step = (v.mem.lotto ??= {});
      if (step.round !== pub.round) Object.assign(step, { round: pub.round, slot: false });
      if (!step.slot) {
        step.slot = true;
        // Частіше сипле над найдорожчою лункою, та не завжди: інакше всі боти стояли б в одному жолобі
        const best = pub.pockets.findIndex((p: LtPocket) => p.value === 150);
        const near = Math.max(0, Math.min(LT.slots - 1, Math.round((ltPocketX(best) - ltSlotX(0)) / 150)));
        return { t: "slot", slot: v.rnd() < 0.55 ? near : Math.floor(v.rnd() * LT.slots) };
      }
      if (priv.placed.length < priv.picks) {
        const used = new Set([...priv.placed.map((p: { spot: number }) => p.spot), ...pub.parts.filter((p: LtPart) => p.seat === priv.seat).map((p: LtPart) => p.spot)]);
        const card = pick(v, priv.hand.filter((c: LtCard) => !priv.placed.some((p: { card: string }) => p.card === c.id)) as LtCard[]);
        const spot = pick(v, LT_SPOTS.map((_, i) => i).filter((i) => !used.has(i)));
        return card && spot !== undefined ? { t: "put", card: card.id, spot } : null;
      }
      return { t: "ready" };
    }
    if (pub.phase === "drop" && priv.canNudge && ready(v, 0.08, 0.32)) return { t: "nudge", dir: v.rnd() < 0.5 ? 1 : -1 };
    return null;
  },

  review(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "write" && !priv.sent && ready(v, 0.12, 0.4)) {
      const n = REVIEW_NIGHTS.find((x) => x.text === priv.night);
      if (!n) return null;
      // Один рядок про ніч, другий про товар: інакше бота впізнавали б надто легко
      const own = v.rnd() < 0.5;
      return { t: "write", plus: own ? n.plus : pick(v, priv.phrases), minus: own ? pick(v, priv.phrases) : n.minus, stars: n.stars };
    }
    if (pub.phase === "reply" && priv.ticket && !priv.reply && ready(v, 0.15, 0.45)) {
      const used: Set<string> = (v.mem.review ??= new Set<string>());
      const text = pick(v, REVIEW_REPLIES.filter((r) => !used.has(r))) ?? REVIEW_REPLIES[0];
      used.add(text);
      return { t: "reply", text };
    }
    if (pub.phase === "guess" && pub.actors.includes(v.me)) {
      if (!priv.answer && ready(v, 0.15, 0.5)) return { t: "answer", i: Math.floor(v.rnd() * pub.options.length) };
      if (priv.answer && priv.answer.stars === null) return { t: "stars", n: 1 + Math.floor(v.rnd() * 5) };
    }
    return null;
  },

  /** Озвучує бота сама гра, тут він лише вгадує */
  noise(v) {
    const { pub, priv } = v;
    if (pub.phase !== "guess" || !priv || priv.answer !== null || priv.secret || !pub.actors.includes(v.me) || !ready(v, 0.25, 0.7)) return null;
    return { type: "answer", i: v.rnd() < 0.35 ? pub.options.length - 1 : Math.floor(v.rnd() * pub.options.length) };
  },

  curse(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    const d = pub.duels[pub.duel];
    const mine = d && [d.a.id, d.b.id].includes(v.me);
    if (pub.phase === "dirt" && !priv.dirtDone && ready(v, 0.15, 0.45)) {
      const q = (priv.dirt as { id: number; q: string; text: string }[]).find((x) => !x.text);
      return q ? { t: "dirt", id: q.id, text: pick(v, DIRT.find((x) => x.q === q.q)?.bots ?? []) } : { t: "dirtDone" };
    }
    if (pub.phase === "poison" && !priv.poisoned && ready(v, 0.1, 0.4)) return { t: "poison", text: pick(v, POISON) };
    if (pub.phase === "write" && !priv.ready && ready(v, 0.15, 0.5)) return { t: "ready", ...autoCurse(v.rnd, priv), manner: pick(v, ["market", "otaman", "news", "love"]) };
    if (pub.phase === "fight" && mine) {
      if (d.a.id === v.me ? v.rnd() < 0.05 : v.rnd() < 0.03) return { t: "gust" };
      const own = d.a.id === v.me ? d.a : d.b;
      if (own.hat && ready(v, 0.4, 1.6)) return { t: "hat" };
    }
    if (pub.phase === "snap" && mine && !priv.snapDone && ready(v, 0.25, 0.75)) {
      const w = pick(v, priv.whispers as { text: string }[]);
      return { t: "snap", text: w && v.rnd() < 0.6 ? w.text : fresh(v, SNAPS) };
    }
    if (pub.phase === "snap" && !mine && !priv.whispered && ready(v, 0.1, 0.5) && v.rnd() < 0.5) return { t: "whisper", on: pick(v, [d.a.id, d.b.id]), text: fresh(v, SNAPS) };
    if (pub.phase === "clash" && mine && pub.clash.winner === null) {
      const n = pub.clash.runes[d.a.id === v.me ? 0 : 1] as number;
      const key = `${pub.round}-${pub.duel}-${n}`;
      if (v.mem.runeKey !== key) {
        v.mem.runeKey = key;
        v.mem.runeAt = v.now + 1700 + v.rnd() * 1600;
      }
      return v.now >= v.mem.runeAt ? { t: "rune", n, acc: 0.5 + v.rnd() * 0.45 } : null;
    }
    if (pub.phase === "bomb") {
      const b = pub.bomb as { holder: string; letter: string; lines: { text: string }[]; gas: string[] };
      if (b.holder === v.me) {
        const key = `${pub.round}-${pub.duel}-${b.lines.length}-${b.letter}`;
        if (v.mem.barkKey !== key) {
          v.mem.barkKey = key;
          v.mem.barkAt = v.now + 3500 + v.rnd() * 5500;
        }
        if (v.now < v.mem.barkAt) return null;
        const free = BARKS[b.letter].filter((x) => !curseBombProblem(x, b.letter, b.lines.map((l) => l.text)));
        return free.length ? { t: "bomb", text: pick(v, free) } : { t: "letter" };
      }
      if (mine) return null;
      const n = b.lines.length - 1;
      if (n >= 0 && once(v, `hit-${pub.round}-${pub.duel}-${n}`) && v.rnd() < 0.45) return { t: "react", n, good: true };
      if (!b.gas.includes(v.me) && v.rnd() < 0.008) return { t: "gas" };
      return null;
    }
    if (pub.phase === "vote" && !priv.vote && pub.actors.includes(v.me) && ready(v, 0.1, 0.4)) return { t: "vote", on: pick(v, [d.a.id, d.b.id]) };
    return null;
  },

  sms(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "write" && !priv.text && ready(v, 0.12, 0.4)) {
      // Двічі за вечір те саме не пишемо
      const used: Set<string> = (v.mem.sms ??= new Set<string>());
      const pool = SMS_BOT[pub.side as "me" | "them"];
      const text = pick(v, pool.filter((t) => !used.has(t))) ?? pick(v, pool)!;
      used.add(text);
      return { t: "text", text };
    }
    if (pub.phase === "write" && priv.text && !priv.frame && once(v, `frame-${pub.chat}-${pub.turn}`) && v.rnd() < 0.6) return { t: "frame", on: pick(v, others(v))?.id };
    if (pub.phase === "pick" && priv.vote === null && ready(v, 0.15, 0.4)) return { t: "vote", id: pick(v, (pub.drafts as { id: number }[]).filter((d) => d.id !== priv.own))?.id };
    if (pub.phase === "guess" && !priv.guess && ready(v, 0.1, 0.45)) return { t: "guess", on: pick(v, others(v))?.id };
    return null;
  },

  manual(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "gift" && priv.gift && !priv.gift.picked && ready(v, 0.15, 0.5)) return { type: "gift", word: pick(v, priv.gift.options as string[]) };
    if (pub.phase === "write" && ready(v, 0.1, 0.3)) {
      const s = (priv.slots as { index: number; word: string; text: string | null }[]).find((s) => s.text == null);
      if (s) return { type: "step", index: s.index, text: pick(v, BOT_STEPS)!.replace("{w}", s.word) };
    }
    if (pub.phase === "problem" || pub.phase === "solution") {
      const f = (priv.faults as { index: number; text: string | null }[]).find((f) => f.text == null);
      if (!f || !ready(v, 0.12, 0.4)) return null;
      const problem = pub.phase === "problem";
      const own = problem ? MANUAL_PROBLEMS : MANUAL_SOLUTIONS;
      const grown = problem ? MANUAL_PROBLEMS_ADULT : MANUAL_SOLUTIONS_ADULT;
      return { type: "fault", index: f.index, text: fresh(v, v.adult ? [...grown, ...own] : own) };
    }
    if (pub.phase === "describe" && priv.secret && !priv.secret.steps && ready(v, 0.15, 0.4)) {
      const thing = [...MANUAL_SECRETS, ...MANUAL_SECRETS_ADULT].find((x) => x.title === priv.secret.title);
      return thing && { type: "describe", steps: thing.steps };
    }
    if (pub.phase === "vote" && !pub.done.includes(v.me) && priv.myVotes.length < pub.votesEach && ready(v, 0.1, 0.35)) {
      const s = pick(
        v,
        ((pub.kind === "faults" ? pub.faults : pub.steps) as { index: number; auto: boolean }[]).filter((s) => !s.auto && !priv.mine.includes(s.index) && !priv.myVotes.includes(s.index)),
      );
      return s && { type: "vote", index: s.index };
    }
    return null;
  },

  wisdom(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "write" && !priv.myAnswer && ready(v)) {
      const mood = pub.round?.mood;
      let text = pick(v, BOT_WISDOM)!;
      if (mood === "three") text = pick(v, ["борщ усе вирішить", "сусід знову свердлить", "кіт це схвалив", "а гроші потім"])!;
      if (mood === "question") text = `${text.replace(/[.!?…]+$/u, "")}?`;
      return { t: "answer", text };
    }
    if (pub.phase === "vote" && pub.cards && !priv.myVote && ready(v, 0.15, 0.45)) {
      const c = pick(
        v,
        (pub.cards as { key: string }[]).filter((c) => c.key !== priv.myKey),
      );
      return c && { t: "vote", key: c.key };
    }
    return null;
  },

  quiz(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "bet" && priv.bet == null && ready(v, 0.1, 0.5)) return { t: "bet", level: 1 + Math.floor(v.rnd() * 3) };
    if (pub.phase === "question" && pub.question && priv.pick == null && ready(v, 0.1, 0.6)) {
      if (priv.jokers.length && once(v, `joker-${pub.round.number}-${pub.question.index}`) && v.rnd() < 0.2) return { t: "joker", joker: pick(v, priv.jokers) };
      const opts = (pub.question.options as string[]).map((_, i) => i).filter((i) => i !== priv.stolen && !priv.cut.includes(i));
      return { t: "answer", option: pick(v, opts) };
    }
    const t = pub.trap;
    if (pub.phase === "trap" && t && priv.pressed === "none") {
      v.mem.wait = 60;
      if (v.mem.trapKey !== t.startAt) {
        v.mem.trapKey = t.startAt;
        if (t.kind === "flash") {
          const target = (t.sequence as { at: number; item: string }[]).find((s) => s.item === t.target);
          const base = target && v.rnd() < 0.7 ? target.at : (pick(v, t.sequence as { at: number }[])?.at ?? 0);
          v.mem.pressAt = t.startAt + base + 250 + v.rnd() * 450;
        } else if (t.kind === "kite") {
          // Хтось обережний, хтось жадібний
          v.mem.pressAt = t.startAt + t.fullMs * (0.12 + v.rnd() * 0.6);
        } else {
          v.mem.pressAt = t.startAt + 600 + v.rnd() * 1400;
          v.mem.color = v.rnd() < 0.75 ? t.ink : pick(v, ["red", "blue", "green", "yellow"]);
        }
      }
      if (v.now >= v.mem.pressAt) return t.kind !== "stroop" ? { t: "press" } : { t: "color", color: v.mem.color };
    }
    return null;
  },

  closer(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "vote" && !priv.vote && ready(v, 0.1, 0.5)) return { t: "vote", mode: pick(v, ["stat", "wunder"]) };
    if (pub.phase === "sabotage" && priv.saboteur && !pub.victim && ready(v, 0.2, 0.5)) {
      const o = pick(v, others(v));
      return o && { t: "sabotage", target: o.id };
    }
    if (pub.phase === "question" && pub.question && priv.myGuess == null && ready(v, 0.15, 0.6)) {
      const unit = String(pub.question.unit ?? "");
      if (pub.mode === "stat" || /%|відсот/u.test(unit)) return { t: "guess", value: Math.round(5 + v.rnd() * 90) };
      const live = Object.values((pub.live ?? {}) as Record<string, number>)
        .filter((n) => Number.isFinite(n))
        .sort((a, b) => a - b);
      if (live.length) return { t: "guess", value: Math.max(0, Math.round(live[Math.floor(live.length / 2)] * (0.6 + v.rnd() * 0.9))) };
      return { t: "guess", value: Math.round(10 ** (1 + v.rnd() * 3)) };
    }
    return null;
  },

  alias(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "intro" && !priv.myVote && ready(v, 0.2, 0.6)) return { t: "vote", mode: pick(v, ALIAS_MODE_ORDER) };
    if (pub.phase !== "word" || !pub.word || priv.guessed) return null;
    // Без шаблону вгадувати нема з чого — чекаємо, поки гра покаже довжину слова
    const pattern = pub.word.pattern as string | null;
    v.mem.wait = 3500 + v.rnd() * 4500;
    if (!pattern) return null;
    const tokens = pattern.split(" ").filter(Boolean);
    if (tokens.some((t) => t.length !== 1)) return null;
    const re = new RegExp(`^${tokens.map((t) => (t === "_" ? "." : t.toLocaleLowerCase("uk").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("")}$`, "u");
    const tried = new Set((priv.attempts as { text: string }[]).map((a) => a.text.toLocaleLowerCase("uk")));
    const w = pick(
      v,
      allWords().filter((w) => re.test(w) && !tried.has(w)),
    );
    return w && { t: "guess", text: w };
  },

  emoji(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "compose" && priv.title && !priv.ready && ready(v, 0.15, 0.4)) {
      const all = EMOJI_PALETTE.flatMap((g) => g.items);
      const n = 3 + Math.floor(v.rnd() * 3);
      return { type: "compose", emojis: Array.from({ length: n }, () => pick(v, all)), done: true };
    }
    if (pub.phase !== "guess" || pub.author === v.me || priv.solved || !ready(v, 0.15, 0.4)) return null;
    v.mem.wait = 4000 + v.rnd() * 5000;
    // Бот перебирає відомі назви, що збігаються з маскою (довжина, відкриті літери)
    const mask = String(pub.mask ?? "");
    const titles = [...EMOJI_TITLES, ...(v.adult ? EMOJI_TITLES_ADULT : [])].filter(
      (t) => (!pub.kind || t.kind === pub.kind) && mask && maskTitle(t.title, 0).length === mask.length && [...mask].every((ch, i) => ch === "_" || ch.toLocaleLowerCase("uk") === [...t.title][i]?.toLocaleLowerCase("uk")),
    );
    const tried: Set<string> = (v.mem.emojiTried ??= new Set<string>());
    if (v.mem.emojiTurn !== pub.turn) {
      v.mem.emojiTurn = pub.turn;
      tried.clear();
    }
    const fresh = titles.filter((t) => !tried.has(t.title));
    const title = pick(v, fresh)?.title ?? pick(v, BOT_GUESSES)!;
    tried.add(title);
    return { type: "guess", text: title };
  },

  words(v) {
    const { pub } = v;
    if (pub.phase !== "play") return null;
    const key = (pub.grid as string[]).join("");
    if (v.mem.gridKey !== key) {
      v.mem.gridKey = key;
      v.mem.gridWords = gridWords(pub.grid);
      v.mem.wait = 3000 + v.rnd() * 3000;
      return null;
    }
    v.mem.wait = 2500 + v.rnd() * 4500;
    const found = new Set((pub.found as { word: string }[]).map((f) => f.word.toLocaleLowerCase("uk")));
    // Боти тяжіють до коротких слів, щоб не забирати в людей усю сітку
    // Полювання: бот іноді встигає першим
    if (pub.hunt && !pub.hunt.by && v.mem.hunted !== pub.hunt.word && v.rnd() < 0.3) {
      v.mem.hunted = pub.hunt.word;
      const prey = (v.mem.gridWords as { word: string; cells: number[] }[]).find((w) => w.word === pub.hunt.word.toLocaleLowerCase("uk"));
      if (prey && v.rnd() < 0.4) return { type: "word", cells: prey.cells };
    }
    const cands = (v.mem.gridWords as { word: string; cells: number[] }[]).filter((w) => !found.has(w.word) && (w.word.length <= 5 || v.rnd() < 0.3));
    const w = pick(v, cands);
    return w && { type: "word", cells: w.cells };
  },

  gradus(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "make" && priv.task && !priv.submitted && ready(v, 0.15, 0.4)) {
      if (pub.info.medium === "draw") return { type: "submit", drawing: gradusDoodle(v, priv.task.target, pub.info.mix) };
      const t = priv.task;
      const mix = t.target <= 30 ? `Здебільшого ${t.other}, але звідкись стирчить ${t.what}` : t.target >= 70 ? `Справжнісінький ${t.what}, лише пахне інакше: ${t.other}` : `Навпіл: зліва ${t.what}, справа ${t.other}, посередині жаль`;
      return { type: "submit", text: pub.info.mix ? mix : pick(v, GM_BOT_TEXT[t.target <= 30 ? "low" : t.target >= 70 ? "high" : "mid"]) };
    }
    if (pub.phase === "guess" && priv.hunch !== undefined && !priv.guess?.locked && ready(v, 0.2, 0.6)) return { type: "guess", at: priv.hunch, sure: priv.chips > 0 && v.rnd() < 0.15 };
    return null;
  },

  telephone(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if ((pub.phase === "write" || pub.phase === "draw" || pub.phase === "describe") && priv.task && !priv.submitted && ready(v, 0.15, 0.4)) {
      if (priv.task.kind === "drawing") {
        const ch = priv.task.challenge;
        if (ch && !ch.accepted && once(v, `ch-${priv.key}`) && v.rnd() < 0.35) return { t: "accept" };
        const d = doodle(v);
        if (!ch?.accepted) return { t: "submit", drawing: d };
        if (ch.id === "one") return { t: "submit", drawing: d.slice(0, 1) };
        return { t: "submit", drawing: d.map((s) => ({ ...s, c: ch.id === "mono" ? ch.color : s.c, w: ch.id === "fat" ? 3 : s.w })) };
      }
      const sug = priv.task.suggestions as string[];
      const text = priv.task.kind === "phrase" && sug?.length ? pick(v, sug) : pick(v, BOT_DESCRIBE);
      return { t: "submit", text };
    }
    if (pub.phase === "reveal" && pub.reveal && !priv.liked && !priv.mine && once(v, `like-${pub.reveal.chain}`) && v.rnd() < 0.4) {
      v.mem.wait = 1500;
      return { t: "like" };
    }
    return null;
  },

  powerpointer(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    const talking = () => {
      // Бот-доповідач каже свою репліку, тримає паузу, як справжній оратор, і гортає
      const key = `${pub.phase}-${pub.talk}-${pub.slideIndex}`;
      if (v.mem.slideKey !== key) {
        v.mem.slideKey = key;
        v.mem.slideAt = v.now + 3800 + String(pub.say ?? "").length * 75 + v.rnd() * 1500;
      }
      return v.now >= v.mem.slideAt && (pub.phase === "relay" || pub.nextReady || !PP_CHOSEN.includes(pub.kinds[pub.slideIndex + 1])) ? { type: "next" } : null;
    };
    const watching = () => {
      v.mem.wait = 1200 + v.rnd() * 2600;
      return { type: "react", up: v.rnd() < 0.8 };
    };
    switch (pub.phase) {
      case "titles": {
        if (!ready(v, 0.05, 0.25)) return null;
        const s = (priv.slots as { index: number; fill: string | null }[]).find((s) => !s.fill);
        return s && { type: "fill", index: s.index, text: pick(v, BOT_FILLS) };
      }
      case "pick": {
        if (pub.speaker !== v.me || !priv.titleOptions.length || !ready(v, 0.3, 0.5)) return null;
        return { type: "pickTitle", id: pick(v, priv.titleOptions as { id: string }[])!.id };
      }
      case "present": {
        if (pub.speaker === v.me) {
          if (priv.tools.toss && pub.slideIndex === 3 && once(v, `toss-${pub.talk}`) && v.rnd() < 0.5) return { type: "toss" };
          return talking();
        }
        if (pub.assistant === v.me) {
          if (priv.optionsFor == null || priv.chosen != null || !priv.options.length) {
            // Нудно — бот тисне кнопки на пульті
            v.mem.wait = 2500 + v.rnd() * 4000;
            if (v.rnd() < 0.3) return { type: "sound", id: pick(v, ["claps", "drum", "tada", "fail", "bell", "gasp"]) };
            if (v.rnd() < 0.3) {
              const [x, y, r] = [250 + v.rnd() * 500, 300 + v.rnd() * 400, 60 + v.rnd() * 70];
              return { type: "ink", c: 0, p: Array.from({ length: 21 }, (_, i) => [x + r * Math.cos(i / 3), y + r * 1.4 * Math.sin(i / 3)]).flat() };
            }
            return null;
          }
          if (v.mem.optKey !== `${pub.talk}-${priv.optionsFor}`) {
            v.mem.optKey = `${pub.talk}-${priv.optionsFor}`;
            v.mem.optAt = v.now + 1000 + v.rnd() * 2500;
          }
          return v.now >= v.mem.optAt ? { type: "choose", index: Math.floor(v.rnd() * priv.options.length) } : null;
        }
        if (priv.canAsk && pub.slideIndex >= 2 && once(v, `ask-${pub.talk}`) && v.rnd() < 0.7) return { type: "ask", text: pick(v, PP_QUESTIONS) };
        if (priv.canStand && pub.meter >= 85 && once(v, `stand-${pub.talk}`) && v.rnd() < 0.5) return { type: "stand" };
        return watching();
      }
      case "relay":
        return pub.speaker === v.me ? talking() : watching();
      case "comments":
        return pub.actors.includes(v.me) && !priv.comment && ready(v, 0.15, 0.45) ? { type: "comment", text: BOT_COMMENTS[(pub.talk * pub.actors.length + pub.actors.indexOf(v.me)) % BOT_COMMENTS.length] } : null; // за порядком, щоб двоє ботів не написали те саме
      case "review": {
        const by = pub.speaker === v.me && !pub.result?.favourite && ready(v, 0.4, 0.6) ? pick(v, (pub.result?.comments ?? []) as { by: string }[])?.by : null;
        return by ? { type: "favourite", by } : null;
      }
      case "awardsWrite":
        return !priv.award && priv.awardTargets.length && ready(v, 0.15, 0.45) ? { type: "award", name: pick(v, BOT_AWARDS), to: pick(v, priv.awardTargets) } : null;
    }
    return null;
  },

  rap(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if (pub.phase === "nick") {
      if (priv.nickOptions && !pub.nicks[v.me]) {
        const o = priv.nickOptions;
        return ready(v, 0.1, 0.3) ? { type: "nick", prefix: pick(v, o.prefixes as { id: string }[])!.id, suffix: pick(v, o.suffixes) } : null;
      }
      if (priv.facts) return { type: "facts", facts: (priv.facts as { id: string }[]).map((f) => pick(v, RAP_FACTS.find((q) => q.id === f.id)!.bots)) };
      return null;
    }
    if (pub.phase === "write" && priv.blanks.length) {
      const filled = (priv.blanks as { value: string | null }[]).every((b) => b.value);
      if (!filled && ready(v, 0.15, 0.4)) return { type: "words", words: priv.blanks.map(() => pick(v, BOT_RAP_WORDS)) };
      if (filled && priv.feat && !priv.feat.word && once(v, `feat-${pub.round}`)) return { type: "feat", word: pick(v, BOT_RAP_WORDS) };
      if (filled && !priv.mode) return { type: "mode", mode: "tts" };
      return null;
    }
    if (pub.phase === "write" && priv.tasks.length && !pub.done.includes(v.me) && ready(v, 0.15, 0.45)) {
      // Місце в списку гравців своє в кожного бота — тож і закінчення різні
      const seat = Math.max(0, v.players.findIndex((p) => p.id === v.me));
      return {
        type: "lines",
        mode: "tts",
        lines: (priv.tasks as { options: { id: string }[] }[]).map((t, k) => {
          const at = Math.floor(v.rnd() * t.options.length);
          const o = RAP_OPENERS.get(t.options[at].id)!;
          return { pick: at, text: o.finish[seat] ?? RAP_NO_RHYME[(seat + k * 3) % RAP_NO_RHYME.length] };
        }),
      };
    }
    const perf = pub.performance;
    if (pub.phase === "perform" && perf && !perf.performers.includes(v.me)) {
      const key = `${pub.round}-${perf.index}`;
      if (v.mem.rapKey !== key) {
        v.mem.rapKey = key;
        // Хтось чує ритм, а хтось — не дуже
        v.mem.rapEar = 0.25 + v.rnd() * 0.6;
      }
      if (perf.kind === "battle") {
        if (priv.ohoLeft <= 0) return null;
        v.mem.wait = 1500 + v.rnd() * 3500;
        return v.rnd() < 0.35 ? { type: "oho" } : null;
      }
      v.mem.wait = perf.beatMs;
      return v.rnd() < v.mem.rapEar ? { type: "groove" } : null;
    }
    if (pub.phase === "vote" && pub.actors.includes(v.me)) {
      const ballot = (pub.ballot as { id: string }[]).filter((b) => !priv.own.includes(b.id));
      if (priv.myVotes.length >= Math.min(pub.votesEach, ballot.length) || !ready(v, 0.1, 0.35)) return null;
      const b = pick(
        v,
        ballot.filter((b) => !priv.myVotes.includes(b.id)),
      );
      return b && { type: "vote", id: b.id };
    }
    return null;
  },

  sea(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    if ((pub.phase === "intro" || pub.phase === "place") && !pub.votes[v.me] && ready(v, 0.2, 0.6)) return { type: "mode", mode: pick(v, ["rounds", "last"]) };
    if (pub.phase === "place" && !priv.ready && ready(v, 0.1, 0.3)) return { type: "ready" };
    if (pub.phase === "aim" && !priv.aim && !pub.done.includes(v.me) && ready(v, 0.1, 0.4)) {
      const cells = pub.cells as string[];
      const size = pub.size as number;
      const own = new Set((priv.ships as { cells: number[] }[]).flatMap((s) => s.cells));
      const free = (i: number) => i >= 0 && i < cells.length && cells[i] === "" && !own.has(i);
      // Іноді тікаємо: цілий корабель, біля якого вже стріляли
      const scared = (priv.ships as { cells: number[]; hits: number[] }[]).find((s) => !s.hits.length && s.cells.some((c) => [c - 1, c + 1, c - size, c + size].some((x) => cells[x] === "m")));
      if (scared && priv.moves > 0 && v.rnd() < 0.15) return { type: "move", cell: scared.cells[0], dir: Math.floor(v.rnd() * 4) };
      // Ракета освітила чиїсь палуби — гріх не скористатися
      const lit = ((pub.flare?.decks ?? []) as number[]).filter(free);
      if (lit.length && v.rnd() < 0.75) return { type: "aim", cell: pick(v, lit) };
      // Купець: вгадуємо, куди він допливе
      if (pub.merchant?.cells.length && v.rnd() < 0.3) {
        const cell = pick(v, pub.merchant.cells as number[])! + pub.merchant.dir * (1 + Math.floor(v.rnd() * 3));
        if (Math.floor(cell / size) === Math.floor(pub.merchant.cells[0] / size)) return { type: "aim", cell };
      }
      // Гідрофон: де довкола промаху чути палуби, там і шукаємо; сусіди влучань — ще певніше
      const around = (i: number) => seaArea(size, i).filter((c) => c !== i);
      const heat = new Map<number, number>();
      const quiet = new Set<number>();
      for (const [k, heard] of Object.entries(pub.near as Record<string, number>)) {
        const at = around(+k);
        const foreign = heard - at.filter((c) => own.has(c) && cells[c] !== "h" && cells[c] !== "s").length;
        const open = at.filter(free);
        for (const c of open) foreign > 0 ? heat.set(c, (heat.get(c) ?? 0) + foreign / open.length) : quiet.add(c);
      }
      cells.forEach((c, i) => {
        if (c === "h" && !own.has(i)) for (const x of [i % size ? i - 1 : -1, (i + 1) % size ? i + 1 : -1, i - size, i + size]) if (free(x)) heat.set(x, (heat.get(x) ?? 0) + 0.5);
      });
      const hot = [...heat].filter(([c]) => !quiet.has(c)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c]) => c);
      const rest = cells.map((_, i) => i).filter((c) => free(c) && !quiet.has(c));
      const choose = () => pick(v, hot.length && v.rnd() < 0.7 ? hot : rest.length ? rest : cells.map((_, i) => i).filter(free));
      const cell = choose();
      if (cell === undefined) return null;
      const second = choose();
      const hand = priv.hand as string[];
      const card = v.rnd() < 0.45 ? pick(v, hand) : undefined;
      const rivals = Object.keys(pub.colors).filter((id) => id !== v.me);
      return { type: "aim", cell, cell2: second === cell ? undefined : second, card: card === "double" && second === cell ? undefined : card, target: pick(v, rivals), vertical: v.rnd() < 0.5 };
    }
    return null;
  },

  wheel(v) {
    const { pub } = v;
    const mine = pub.turn === v.me;
    const board = pub.board as (string | null)[];
    if (pub.phase === "task" && pub.task) {
      const t = pub.task;
      if (t.by === v.me) return !t.done && ready(v, 0.15, 0.35) ? { t: "done" } : null;
      return !t.up.includes(v.me) && !t.down.includes(v.me) && ready(v, 0.2, 0.5) ? { t: "vote", ok: v.rnd() < 0.8 } : null;
    }
    if (pub.phase === "super") {
      if (v.priv?.superPoints != null || (v.priv?.lockedUntil ?? 0) > v.now || !ready(v, 0.05, 0.12) || v.rnd() > 0.06) return null;
      const closed = board.filter((c) => c === null).length;
      const cands = wheelCandidates(board, []);
      return cands.length && cands.length <= 2 && closed <= board.length * 0.6 ? { t: "word", text: pick(v, cands) } : null;
    }
    if (pub.phase === "rush") return !v.priv?.own && ready(v, 0.15, 0.5) ? { t: "own", letter: wheelLetter(v, board, pub.used) } : null;
    if (pub.phase === "box" && pub.box) {
      if (mine) return ready(v, 0.25, 0.5) ? { t: "box", open: v.rnd() < 0.6 } : null;
      return !pub.box.take.includes(v.me) && !pub.box.open.includes(v.me) && ready(v, 0.05, 0.25) ? { t: "box", open: v.rnd() < 0.65 } : null;
    }
    if (!mine) {
      // Чужий хід: готуємо свою літеру на перехоплення
      if (pub.phase === "spinning" && !v.priv?.own && ready(v, 0.2, 0.7)) return { t: "own", letter: wheelLetter(v, board, pub.used) };
      // Слово вже майже видно — ховаємо відгадку в кишеню
      if (pub.phase !== "letter" || v.priv?.pocket || !once(v, `pocket-${pub.wheel.spin}`)) return null;
      const cands = wheelCandidates(board, pub.used);
      return cands.length > 0 && cands.length <= 3 && v.rnd() < 0.5 ? { t: "pocket", text: pick(v, cands) } : null;
    }
    if (pub.phase === "spin" && ready(v, 0.1, 0.3)) {
      // Слово майже відкрите і словник знає лише один варіант — ризикуємо назвати
      const closed = board.filter((c) => c === null).length;
      const tried: Set<string> = (v.mem.wheelTried ??= new Set<string>());
      const cands = wheelCandidates(board, pub.used).filter((w) => !tried.has(w));
      if (cands.length === 1 && (closed <= 3 || v.rnd() < 0.5)) {
        v.mem.wheelWord = cands[0];
        return { t: "solve" };
      }
      // Назбиралося чимало — іноді обережність перемагає
      const loose = pub.roundPts[v.me] ?? 0;
      if (loose >= 900 && v.rnd() < 0.4) return { t: "safe" };
      const greedy = WHEEL_SECTORS.map((s, i) => (s.kind === "jackpot" || (s.value ?? 0) >= 500 || s.tone === "bonus" ? i : -1)).filter((i) => i >= 0);
      return { t: "spin", aim: pick(v, greedy) };
    }
    if (pub.phase === "solve" && ready(v, 0.1, 0.3)) {
      const word = v.mem.wheelWord ?? pick(v, wheelCandidates(board, pub.used)) ?? "БАРАБАН";
      v.mem.wheelWord = undefined;
      // Не вгадали — вдруге те саме слово не називаємо
      (v.mem.wheelTried ??= new Set<string>()).add(word);
      return { t: "word", text: word };
    }
    if (pub.phase === "letter" && ready(v, 0.1, 0.35)) {
      const letter = wheelLetter(v, board, pub.used);
      return letter && { t: "letter", letter };
    }
    if (pub.phase === "lantern" && ready(v, 0.1, 0.35)) {
      const idx = pick(
        v,
        board.map((c, i) => (c === null ? i : -1)).filter((i) => i >= 0),
      );
      return idx === undefined ? null : { t: "lantern", index: idx };
    }
    return null;
  },

  golf(v) {
    const { pub } = v;
    if (pub.phase !== "aim" || !pub.hole) return null;
    const b = (pub.balls as { id: string; x: number; y: number; shot: boolean; done: boolean }[]).find((b) => b.id === v.me);
    if (!b || b.shot || b.done || !ready(v, 0.1, 0.45)) return null;
    const shot = golfBotShot(pub, v.me, v.rnd);
    if (!shot) return null;
    const left = (pub.tricksLeft?.[v.me] ?? []) as string[];
    const [hx, hy] = golfPinAt(golfCourse(pub.hole.course), pub.clock ?? 0, pub.pin);
    const dist = Math.hypot(hx - b.x, hy - b.y);
    // Близько — магніт, у «Сумо» — чавун чи бомба, решта — під настрій. «Турбо» й «Стрибок» збивають приціл, їх — зрідка
    const want = pub.hole.rule === "sumo" ? ["heavy", "bomb"] : dist < 420 && !pub.hole.rule ? ["magnet"] : v.rnd() < 0.3 ? ["ghost", "ring", "jump", "bomb", "turbo"] : [];
    const trick = v.rnd() < 0.35 ? pick(v, left.filter((t) => want.includes(t))) : undefined;
    return { t: "shoot", ...shot, trick };
  },

  mafia(v) {
    const { pub, priv } = v;
    if (!priv) return null;
    const b: MafiaBotView = { me: v.me, pub, priv, rnd: v.rnd, mem: (v.mem.mafia ??= {}) };
    // Газету бот читає навіть мовчки
    if (pub.phase === "paper") mafiaSuspicion(b);
    const pocket = priv.pocket && !priv.pocket.used ? priv.pocket : null;
    switch (pub.phase) {
      case "roles":
        return !priv.seen && ready(v, 0.08, 0.35) ? { type: "seen" } : null;
      case "night": {
        const g = priv.ghost;
        if (g) return g.targets.length && !g.haunt && !g.roles && ready(v, 0.15, 0.5) && once(v, `haunt-${pub.day}`) ? { type: "haunt", target: pick(v, g.targets) } : null;
        if (!priv.task || priv.task.pick || !ready(v, 0.08, 0.32)) return null;
        if (priv.smear?.left && !priv.smear.target && once(v, `smear-${pub.day}`) && v.rnd() < 0.45) return { type: "smear", target: pick(v, priv.smear.targets) };
        if (pocket && pocket.id !== "bell" && !pocket.armed && pub.day > 1 && once(v, `arm-${pub.day}`) && v.rnd() < 0.4) return { type: "arm", on: true };
        return mafiaBotPick(b);
      }
      case "dawn":
        if (!priv.dying || priv.dying.pick || !ready(v, 0.35, 0.7)) return null;
        return { type: "note", target: mafiaBotVote(b, priv.dying.targets) ?? pick(v, priv.dying.targets) };
      case "talk": {
        if (priv.ghost || !ready(v, 0.06, 0.4)) return null;
        if (once(v, `claim-${pub.day}`)) {
          const role = mafiaBotClaim(b);
          if (role) return { type: "claim", role };
        }
        // Спершу здогад, а згодом, коли показали інші, — чи не передумати
        if (once(v, `point-${pub.day}`)) {
          v.mem.mafiaAgain = v.now + (pub.timer.duration * (0.15 + v.rnd() * 0.3));
          return mafiaBotPoint(b);
        }
        if (v.now >= v.mem.mafiaAgain && once(v, `again-${pub.day}`)) {
          const a = mafiaBotPoint(b);
          const old = pub.points.find((p: { by: string; target: string }) => p.by === v.me);
          if (a && a.type === "point" && a.target !== old?.target) return a;
        }
        if (v.now >= v.mem.mafiaAgain && !pub.done.includes(v.me) && once(v, `ready-${pub.day}`)) return { type: "ready" };
        return null;
      }
      case "vote":
      case "revote": {
        if (priv.ghost || priv.voted || !ready(v, 0.1, 0.5)) return null;
        if (pub.phase === "revote" && pub.accused.includes(v.me)) return null;
        const target = mafiaBotVote(b, pub.phase === "revote" ? pub.accused : undefined);
        if (target && pocket?.id === "bell" && !pocket.armed && pub.day > 1 && once(v, `bell-${pub.day}`) && v.rnd() < 0.4) return { type: "arm", on: true };
        return { type: "vote", target };
      }
    }
    return null;
  },

  chapaev(v) {
    const { pub } = v;
    if (pub.phase !== "aim" || pub.ready.includes(v.me) || (pub.turn && pub.turn !== v.me)) return null;
    const key = `${pub.round.number}|${pub.shot}|${pub.timer.endsAt - pub.timer.duration}`;
    if (v.mem.chapaevKey !== key) {
      v.mem.chapaevKey = key;
      v.mem.chapaevAim = null;
    }
    // Спершу прицілюється (стрілку видно на ТВ), а згодом б'є
    if (!v.mem.chapaevAim) {
      if (!ready(v, 0.08, 0.3)) return null;
      const aim = chapaevBotShot(pub, v.me, v.rnd);
      if (!aim) return null;
      v.mem.chapaevAim = aim;
      v.mem.chapaevAt = v.now + 900 + v.rnd() * 2500;
      return { t: "aim", ...aim };
    }
    if (v.now < v.mem.chapaevAt) return null;
    v.mem.chapaevAt = v.now + 1500;
    return { t: "shoot", ...v.mem.chapaevAim };
  },
};

/** Частотність українських літер — запасний план, коли словник не допоміг */
const UK_FREQ = [..."ОАНІИТЕРВСЛКУДМПЗЯЬГБЧХЙЖЦШЮЄФЩЇҐ"];

/** Слова зі словника, що підходять під табло «Крути-верти» (закриті клітинки — не названі літери) */
// ---------- «Хто я?» ----------

function whoCard(id: string): WhoCard | undefined {
  return WHO_PEOPLE.find((c) => c.id === id) ?? WHO_THINGS.find((c) => c.id === id);
}

/** Бот у кріслі: відкидає персонажів, що не сходяться з відповідями залу, і питає те, що ділить решту навпіл */
function whoGuesser(v: BotView): unknown {
  const { pub } = v;
  const library = pub.mode === "things" ? WHO_THINGS : WHO_PEOPLE;
  const log = pub.log as any[];
  const wrong = log.filter((l) => l.type === "guess").map((l) => l.text as string);
  const before = new Set((pub.history as { name: string }[]).map((h) => h.name));
  let cands = library.filter((c) => !before.has(c.name) && !wrong.some((w) => whoMatches([c.name], w)));
  for (const l of log) {
    if (l.type !== "q" || !l.deck || (l.verdict !== "yes" && l.verdict !== "no")) continue;
    cands = cands.filter((c) => {
      const a = deckAnswer(c, l.deck);
      return l.verdict === "yes" ? a !== "no" : a !== "yes";
    });
  }
  if (pub.hints[0]) {
    const byArea = cands.filter((c) => c.area === pub.hints[0]);
    if (byArea.length) cands = byArea;
  }
  // Брехун у залі: викликаємо того, хто найчастіше йде проти залу
  if (pub.twist?.id === "liar" && !pub.accused && log.filter((l) => l.type === "q").length >= 2 && once(v, `who-acc-${pub.turn}`)) {
    const odd = new Map<string, number>();
    for (const l of log) if (l.type === "q") for (const [id, vote] of Object.entries(l.votes as Record<string, string>)) if (vote !== l.verdict) odd.set(id, (odd.get(id) ?? 0) + 1);
    const target = [...odd].sort((a, b) => b[1] - a[1])[0]?.[0] ?? pick(v, pub.answerers as string[]);
    if (target) return { type: "accuse", target };
  }
  const left = pub.questionsLeft as number;
  if (cands.length > 8 && pub.hintsLeft > 1 && left <= 6 && once(v, `who-hint-${pub.turn}`)) return { type: "hint" };
  if (!cands.length) return { type: "guess", text: pick(v, library)!.name };
  // Як і люди, бот інколи ризикує й стріляє навмання, коли лишилося кілька варіантів
  const risky = cands.length <= 4 && once(v, `who-risk-${pub.turn}-${log.length}`) && v.rnd() < 0.3;
  if (cands.length === 1 || left <= 1 || cands.length === 2 || risky) return { type: "guess", text: pick(v, cands)!.name };
  const asked = new Set(log.filter((l) => l.type === "q" && l.deck).map((l) => l.deck as string));
  let best: { id: string; score: number } | null = null;
  for (const q of whoDeck(pub.mode)) {
    if (asked.has(q.id)) continue;
    let yes = 0;
    let no = 0;
    for (const c of cands) {
      const a = deckAnswer(c, q.id);
      if (a === "yes") yes++;
      else if (a === "no") no++;
    }
    const score = Math.min(yes, no) + v.rnd() * 0.5;
    if (!best || score > best.score) best = { id: q.id, score };
  }
  if (!best || best.score < 1) return { type: "guess", text: pick(v, cands)!.name };
  return { type: "ask", deck: best.id };
}

/** Найімовірніша літера за словником; іноді бот «гарячкує» й називає навмання */
function wheelLetter(v: BotView, board: (string | null)[], usedList: string[]): string | undefined {
  const used = new Set(usedList);
  const counts = new Map<string, number>();
  for (const w of wheelCandidates(board, usedList).slice(0, 400))
    for (const ch of new Set([...w].filter((_, i) => board[i] === null))) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
  // Не завжди найчастіша: інакше всі боти готували б ту саму літеру
  const best = top.length ? pick(v, top)?.[0] : undefined;
  return best && v.rnd() < 0.8 ? best : (UK_FREQ.find((l) => !used.has(l) && v.rnd() < 0.5) ?? UK_FREQ.find((l) => !used.has(l)));
}

function wheelCandidates(board: (string | null)[], used: string[]): string[] {
  if (board.some((c) => c !== null && !WHEEL_ALPHABET.includes(c))) return [];
  const usedSet = new Set(used);
  const len = board.length;
  return allWords()
    .filter((w) => w.length === len)
    .map((w) => w.toLocaleUpperCase("uk"))
    .filter((w) => [...w].every((ch, i) => (board[i] === null ? !usedSet.has(ch) && WHEEL_ALPHABET.includes(ch) : board[i] === ch)));
}

