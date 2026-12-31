/**
 * Що каже ведучий голосом. Кожна функція за станом гри повертає репліку з ключем:
 * репліка звучить один раз, коли ключ змінюється (нова фаза, нове питання, новий удар…).
 * Говоримо коротко: голос не має заважати грі.
 */
import { ROUND_TEXTS as DUEL_ROUND_TEXTS, ROUND_TITLES as DUEL_ROUND_TITLES, idleQuip as duelIdle, resultQuip as duelResult, stepQuip as duelStep } from "./duel/lines";
import { ROUND_TEXTS, ROUND_TITLES, idleQuip, stepQuip } from "./bluff/lines";
import { cloudQuip } from "./quiz/lines";
import {
  isMafia,
  MAFIA_EVENTS,
  MAFIA_ROLES,
  mafiaClueText,
  type MafiaPublic,
  DAN_ANSWERS,
  DAN_TWISTS,
  type DanPublic,
  CIT_TWISTS,
  type CitPublic,
  type CwPublic,
  type SlobPublic,
  type JarPublic,
  type GranMood,
  JARS,
  JAR_TASTES,
  SLOB_SUITS,
  slobRank,
  slobSuit,
  slobWord,
  REV_TWISTS,
  type RevPublic,
  WHERE_TWISTS,
  BLURRY_TWISTS,
  type BlurryPublic,
  EYE_TWISTS,
  TEL_CHALLENGES,
  type WherePublic,
  type EyePublic,
  type GolemPublic,
  WHEEL_SECTORS,
  type WheelPublic,
  ALIAS_LEVELS,
  CLOSER_MODES,
  CLOSER_TWISTS,
  chapaevClassicGoal,
  chapaevClassicRounds,
  getChapaevArena,
  HOCKEY_BONUSES,
  TANKS_MODES,
  GOLF_RULES,
  GOLF_THEMES,
  GOLF_TWISTS,
  type GolfPublic,
  golfCourse,
  type RapPublic,
  type EmojiPublic,
  type WordsPublic,
  type SeaPublic,
  SEA_EVENTS,
  type ManualKind,
  type ManualPublic,
  type TaleKind,
  type TalePublic,
  type WhoamiPublic,
  WHO_VERDICT_TEXT,
  type PiePublic,
  type AdPublic,
  type PPPublic,
  type TelPublic,
  type TanksPublic,
  PB_BOSSES,
  PB_RULES,
  PB_TWISTS,
  type PbPublic,
  type PbRule,
  EMOJI_KINDS,
  WISDOM_MOODS,
  duelRule,
  WISDOM_SAGES,
  type WisdomPublic,
  isYearUnit,
  type CloserPublic,
  QUIZ_TWISTS,
  type AliasPublic,
  type BluffPublic,
  type ChapaevPublic,
  type DuelPublic,
  type HockeyPublic,
  type QuizPublic,
} from "@vechirka/shared";
import { CLAW_LOOKS, CLAW_TWISTS, HK_TWISTS, ICE_TWISTS, hkOrder, type ClawPublic, type HkPublic, type IcePublic, ROB_TEAMS, ROB_TWISTS, type RobPublic, TSYT_TWISTS, type TsytPublic, KR_DUDS, type KrPublic, trExhibit, type TrPublic, type MemPublic, SING_GRADES, type SingPublic, KNIFE_COURSES, KNIFE_TWISTS, type KnifePublic } from "@vechirka/shared";
import { CURSE_NPC, CURSE_NPC_NAME, type CurseFx, type CursePublic, type NoisePublic, type ReviewPublic, type SmsPublic } from "@vechirka/shared";
import { LT_EVENTS, LT_PARTS, type LtPublic } from "@vechirka/shared";
import { GM_HIT, GM_MISS, type GmPublic } from "@vechirka/shared";
import { PL_COLORS, PL_FINGERS, type PlPublic } from "@vechirka/shared";
import { WG_THINGS, WG_TRAIN, WG_TRIALS, type WgKind, type WgPublic } from "@vechirka/shared";
import { MV_TWISTS, mvItem, type MvBill, type MvPublic, type MvThing } from "@vechirka/shared";
import { TT_ARENAS, TT_BOTS, type TtPublic } from "@vechirka/shared";
import type { PlayerView } from "../lib/types";
import type { SpeechStyle } from "../lib/speech";

export interface Line {
  key: string;
  text: string;
  /** Голос не ведучого: наприклад, рядок англійською */
  style?: SpeechStyle;
}

type Names = Map<string, PlayerView>;
/** Різні слова для однакових подій, щоб ведучий не звучав як автомат */
const pick = (lines: string[]) => lines[Math.floor(Math.random() * lines.length)];
const name = (byId: Names, id: string | null | undefined) => (id ? byId.get(id)?.name ?? "" : "");
const list = (byId: Names, ids: string[]) => {
  const n = ids.map((id) => name(byId, id)).filter(Boolean);
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} і ${n[n.length - 1]}` : n[0] ?? "";
};

// ---------- «Вигадай!» ----------

export function bluffLine(g: BluffPublic, byId: Names): Line | null {
  const q = `${g.questionNumber}`;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: "Вигадай! Я Сом Степанович, це мій ставок. Читаю дивний факт із пропуском. Закиньте брехню, у яку повірять, а самі шукайте правду. Клюнули на вашу — бали вам. Клюнули ви — самі винні." };
    case "roundIntro":
      return { key: `round-${g.round}`, text: `${ROUND_TITLES[g.round]}. ${ROUND_TEXTS[g.round]}. Бали помножено на ${g.multiplier}.` };
    case "write":
      if (!g.question) return null;
      return { key: `write-${q}`, text: g.question.word ? `Що таке «${g.question.word}»?` : g.question.text };
    case "choose":
      return { key: `choose-${q}`, text: idleQuip(g) };
    case "reveal": {
      const step = g.reveal?.steps[g.reveal.current];
      if (!step) return null;
      const connected = [...byId.values()].filter((p) => p.connected).length;
      return { key: `reveal-${q}-${g.reveal!.current}`, text: `«${step.text}». ${step.isTruth ? "Це правда" : "Брехня"}! ${stepQuip(step, byId, connected)}` };
    }
    default:
      return null;
  }
}

// ---------- «Хто смішніше?» ----------

export function duelLine(g: DuelPublic, byId: Names): Line | null {
  const m = g.matchup;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: "Вечір гумору! Я гусак Гервасій. Двоє жартують на одне питання й ховаються в мішку. Решта голосує квітами." };
    case "roundIntro":
      return { key: `round-${g.round}`, text: `${DUEL_ROUND_TITLES[g.round]}. ${DUEL_ROUND_TEXTS[g.round]}.${g.round < g.totalRounds ? ` Бали помножено на ${g.multiplier}.` : ""}` };
    case "write":
      return { key: `write-${g.round}`, text: duelIdle(g) };
    case "vote":
      if (!m) return null;
      return {
        key: `vote-${g.round}-${m.index}`,
        text: [m.prompt, duelRule(m.rule) && `Умова: ${duelRule(m.rule)!.title.toLocaleLowerCase("uk")}.`, m.answers[0] && `Мішок: ${m.answers[0]}.`, m.answers[1] && `Скатертина: ${m.answers[1]}.`].filter(Boolean).join(" "),
      };
    case "result":
      return m?.result ? { key: `result-${g.round}-${m.index}`, text: `Знімаємо мішки! ${duelResult(g, byId)}` } : null;
    case "showdownWrite":
      return g.showdown ? { key: "showdown-write", text: `${g.showdown.prompt}${/[?!.…]$/.test(g.showdown.prompt) ? "" : "."} ${duelIdle(g)}` } : null;
    case "showdownVote":
      return { key: "showdown-vote", text: "Папірці на мотузці. За найсмішніший — квітку!" };
    case "showdownReveal": {
      const rv = g.showdown?.reveal;
      const step = rv?.steps[rv.current];
      return step ? { key: `showdown-${rv!.current}`, text: `${step.text}. ${duelStep(step, byId)}` } : null;
    }
    default:
      return null;
  }
}

// ---------- «Бліц-квіз» ----------

export function quizLine(g: QuizPublic, byId: Names): Line | null {
  const qk = g.question ? `${g.round.number}-${g.question.index}` : "";
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: "Бліц-квіз! Питаю я, Грозова Хмара. Що швидша правильна відповідь, то більше балів. Хто стрибне на хибний дах, того вдарить блискавка. Між раундами — пастки, а деякі питання — про вас самих: там правий той, хто думає, як більшість." };
    case "roundIntro":
      return {
        key: `round-${g.round.number}`,
        text:
          g.round.kind === "trap"
            ? `${g.round.title} Три випробування на витримку. Лови потрібну річ, дивись на колір, а не на слово, і змотай змія раніше, ніж ударить блискавка.`
            : g.round.kind === "final"
              ? "Фінальне питання. Потрійні бали: хто горів, може врятуватися."
              : g.round.multiplier > 1
                ? `${g.round.title}. Подвійні бали, подвійні опіки.`
                : g.round.title,
      };
    case "twist":
      return g.twist ? { key: `twist-${qk}-${g.twist}`, text: `Фішечка! ${QUIZ_TWISTS[g.twist].title}. ${QUIZ_TWISTS[g.twist].text}` } : null;
    case "bet":
      return { key: "bet", text: "Робіть ставки! Скільки не шкода спалити?" };
    case "question":
      // У «тумані» питання не читаємо — інакше фішечка втратить сенс
      if (!g.question || g.question.twist === "fog") return null;
      return { key: `q-${qk}`, text: g.question.text };
    case "reveal": {
      if (!g.question || !g.reveal) return null;
      const r = g.reveal;
      const quip = cloudQuip(g, byId) ?? "";
      const right = g.question.crowd ? "" : `Правильна відповідь: ${g.question.options[r.correct]}. `;
      return { key: `reveal-${qk}`, text: `${right}${quip}` };
    }
    case "trap": {
      const t = g.trap;
      if (!t) return null;
      return {
        key: `trap-${g.round.number}-${g.trapIndex?.index}`,
        text: t.kind === "flash" ? `Тисни, лише коли побачиш ${t.hint}!` : t.kind === "kite" ? "Запускайте зміїв!" : "Тисни колір, а не слово!",
      };
    }
    case "trapReveal":
      return { key: `trapr-${g.round.number}-${g.trapIndex?.index}`, text: cloudQuip(g, byId) ?? "" };
    case "scores":
      return { key: `scores-${g.round.number}`, text: "Подивімось, у кого вже хмарочос." };
    default:
      return null;
  }
}

// ---------- «Аерохокей» ----------

export function hockeyLine(g: HockeyPublic, byId: Names): Line | null {
  const m = g.match;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: "Аерохокей! Керуй битою з телефона і заганяй шайбу у ворота суперника. Проведи шайбу крізь бонус на льоду — і він твій. Коли гравців багато, переможець лишається, а наступний з черги кидає виклик." };
    case "matchIntro":
      if (!m || m.score[0] + m.score[1] > 0) return null;
      return { key: `match-${m.number}`, text: `${name(byId, m.left)} проти ${name(byId, m.right)}!` };
    case "play":
      return g.bonus && m ? { key: `bonus-${g.bonus.n}`, text: `${HOCKEY_BONUSES[g.bonus.kind].title}!` } : null;
    case "goal": {
      const goal = g.lastGoal;
      if (!goal || !m) return null;
      return { key: `goal-${m.number}-${m.score.join(":")}`, text: goal.own ? "Автогол!" : `Гол! ${name(byId, goal.scorer)}.` };
    }
    case "matchEnd":
      return m ? { key: `end-${m.number}`, text: `Перемагає ${name(byId, g.winner)}!` } : null;
    default:
      return null;
  }
}

// ---------- «Чапаєв» ----------

/** «Класика»: дворові правила й інші репліки там, де про обвал і командирів казати нічого */
function chapaevClassicLine(g: ChapaevPublic, byId: Names): Line | null {
  const r = g.round;
  switch (g.phase) {
    case "intro": {
      const goal = chapaevClassicGoal(g.seats.length);
      return {
        key: "intro",
        text: `Чапаєв, класика! Обери шашку за номером, відтягни на телефоні, як рогатку, і вибий чужу з дошки. ${g.seats.length > 2 ? "Кожен сам за себе, б'ємо по черзі. " : "Б'ємо по черзі. "}Один удар — і хід далі, влучив чи ні. Хто виграв раунд, стає ближче. Воюємо до ${goal === 2 ? "двох" : "трьох"} перемог${g.seats.length > 3 ? `, щонайбільше ${chapaevClassicRounds(g.seats.length) === 3 ? "три" : "чотири"} раунди` : ""}.`,
      };
    }
    case "roundIntro":
      if (!r) return null;
      return { key: `round-${r.number}`, text: r.number === 1 ? `Раунд перший. Шашки в ряд, пальці на старт! Починає ${name(byId, g.turn!)}.` : `Раунд ${r.number}. ${pick(["Хто виграв, той підступає ближче.", "Ряди зійшлись. Буде тісно.", "Шашки знову в строю."])} Починає ${name(byId, g.turn!)}.` };
    case "aim": {
      const who = name(byId, g.turn!);
      const key = `aim-${r?.number}-${g.shot}-${g.turn}`;
      if (g.left === 1) return { key, text: `Останній удар раунду! ${who}, не змарнуй.` };
      if (g.left === 6) return { key, text: "Щось ви засиділись. Ще шість ударів — і рахуємо шашки!" };
      return { key, text: pick([`Б'є ${who}.`, `${who}, твій хід.`, `Цілиться ${who}.`, `${who}, покажи, як у дворі вчили.`]) };
    }
    case "result": {
      const l = g.last;
      const row = l?.rows[0];
      if (!l || !row) return null;
      const who = name(byId, row.id);
      const out = g.seats.length > 2 ? l.eliminated : [];
      const tail = out.length ? ` Без шашок: ${out.map((id) => name(byId, id)).join(", ")}.` : "";
      const key = `result-${r?.number}-${g.shot}`;
      if (row.knocked && row.lost) return { key, text: pick([`Розмін! ${who} міняє своє на чуже.`, "І чужа, і своя. Чесний обмін, хід далі.", `${who} б'є з розмахом: полетіли всі.`]) + tail };
      if (row.knocked >= 3) return { key, text: pick([`${who} косить цілий взвод!`, `Одним махом стільки? ${who}, це незаконно.`]) + tail };
      if (row.knocked === 2) return { key, text: pick([`Дуплет! ${who}, красиво.`, `Двох за раз — ${who} економить удари.`]) + tail };
      if (row.knocked) return { key, text: pick([`Влучно, ${who}!`, "Чисто! Мінус одна.", "Клац — і нема.", `${who} проріджує стрій.`]) + tail };
      if (row.lost) return { key, text: pick([`${who} воює проти себе. І програє.`, `${who}, у яму треба чужих!`, "Шашка пішла по-англійськи.", `Ворог може відпочити: ${who} впорається без нього.`]) + tail };
      return { key, text: pick(["Мимо! Аж вітром повіяло.", "Усі стоять. Навіть не гойднулись.", `${who} лякає повітря.`, "Дошка зітхнула з полегшенням."]) };
    }
    case "roundEnd": {
      if (!r) return null;
      const key = `end-${r.number}`;
      if (g.champion) {
        const w = name(byId, g.champion.id);
        return { key, text: pick([`Війну закінчено! Король двору — ${w}.`, `Перемога! ${w}, двір твій. Решта — додому, вечеряти.`]) };
      }
      if (!g.roundWinner) return { key, text: "Нічия! Перемогла яма." };
      const w = name(byId, g.roundWinner);
      return { key, text: pick([`Раунд за гравцем ${w}. Ряд наступає!`, `${w} бере раунд. Шашки, крок уперед!`]) };
    }
    default:
      return null;
  }
}

export function chapaevLine(g: ChapaevPublic, byId: Names): Line | null {
  if (g.mode === "classic") return chapaevClassicLine(g, byId);
  const r = g.round;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          g.mode === "turns"
            ? "Чапаєв! Обери шашку за номером, відтягни на телефоні, як рогатку, і збий чужі з дошки. Б'ємо по черзі. Командир із короною — втричі дорожчий, а край дошки поступово обсипається."
            : "Чапаєв! Обери шашку за номером, відтягни на телефоні, як рогатку, — і всі б'ють водночас. Командир із короною — втричі дорожчий. Край дошки обсипається, а вибулі стріляють із гармати, тож спокою не чекайте.",
      };
    case "roundIntro": {
      if (!r) return null;
      const a = getChapaevArena(r.arena);
      const first = g.turn ? ` Починає ${name(byId, g.turn)}.` : "";
      return { key: `round-${r.number}`, text: `Раунд ${r.number}. ${a.title}. ${a.text}.${first}` };
    }
    case "aim": {
      const key = `aim-${r?.number}-${g.shot}-${g.ring}-${g.turn}-${g.bonus}`;
      if (g.cracked) return { key, text: pick(["Край тріснув! Тікайте до середини!", "Чуєте тріск? Крайній ряд зараз упаде!", "Тріщина по краю! Хто не відсунеться, той полетить."]) };
      if (g.turn) {
        const who = name(byId, g.turn);
        return { key, text: g.bonus ? pick([`Друге дихання! ${who} б'є ще раз.`, `${who} відстає — тож ще один удар!`]) : pick([`Б'є ${who}.`, `${who}, твій хід.`, `Цілиться ${who}.`]) };
      }
      return { key, text: pick(["До зброї!", "Цільтеся!", "Обирайте жертву!", "Заряджай!", "Хто сьогодні полетить?", "Дружба дружбою, а шашки нарізно."]) };
    }
    case "result": {
      const l = g.last;
      if (!l) return null;
      const key = `result-${r?.number}-${g.shot}`;
      const out = l.eliminated.length ? ` ${l.eliminated.length > 1 ? "Вибувають" : "Вибуває"} ${list(byId, l.eliminated)}.` : "";
      const best = l.rows[0];
      if (!l.knocked) {
        const own = l.rows.find((x) => x.lost);
        if (own) return { key, text: pick([`${name(byId, own.id)} воює сам на сам із собою. І програє.`, `${name(byId, own.id)}, у яму треба чужих!`, `Ворог може відпочити: ${name(byId, own.id)} впорається без нього.`]) + out };
        return { key, text: pick(["Усі мимо. Оце снайпери!", "Стільки галасу, а всі цілі.", "Дошка зітхнула з полегшенням."]) + out };
      }
      const who = name(byId, best.id);
      const text = best.cannon
        ? pick([`${who} дістає з ями! Оце помста.`, `Гармата озвалась! ${who} не прощає.`])
        : best.captains
          ? pick([`${who} збиває командира!`, `Командира скинуто! Це все ${who}.`, `Військо без голови, а ${who} з балами!`, `Корона котиться в яму! ${who}, трон вільний.`, `${who} починає з начальства. Правильно!`])
          : best.knocked >= 3
            ? pick([`${who} розчищає пів дошки!`, `Троє одним махом! ${who}, залиш іншим.`])
            : best.knocked === 2
              ? pick([`Дуплет! ${who}, красиво.`, `Двох за раз — ${who} економить удари.`])
              : l.knocked >= 5
                ? pick(["Оце м'ясорубка! Дошка майже порожня.", "Посипались, як горох!"])
                : pick([`Влучно, ${who}!`, `${who} скидає зайвих.`, "Є! Мінус один сусід.", "Чисто!"]);
      return { key, text: text + out };
    }
    case "crumble":
      return { key: `crumble-${r?.number}-${g.ring}`, text: g.crumbled.length ? pick([`Край обсипався! Не встигає втекти ${list(byId, g.crumbled)}.`, `Провалились шашки: ${list(byId, g.crumbled)}. Попереджали ж.`]) : pick(["Край упав, а всі вціліли. Навіть нудно.", "Дошка меншає. Скоро стоятимете одне в одного на голові."]) };
    case "roundEnd":
      return r ? { key: `end-${r.number}`, text: g.roundWinner ? pick([`Раунд за гравцем ${name(byId, g.roundWinner)}!`, `Дошка тепер належить одному гравцеві. Це ${name(byId, g.roundWinner)}!`]) : "Нічия! Перемогла яма." } : null;
    default:
      return null;
  }
}

// ---------- «Австралійський еліас» ----------

export function aliasLine(g: AliasPublic, byId: Names): Line | null {
  const r = g.round;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: "Австралійський еліас! Читайте підказки на екрані й пишіть відгадку на телефоні. Що раніше вгадаєте, то більше балів. Голосуйте за складність!" };
    case "roundIntro":
      return r ? { key: `round-${r.number}`, text: `Раунд ${r.number}. Рівень — ${ALIAS_LEVELS[r.level].title.toLowerCase()}.` } : null;
    case "word": {
      const w = g.word;
      if (!w || !r) return null;
      // Читаємо кожну нову підказку
      return { key: `w-${r.number}-${w.index}-${w.clues.length}`, text: (w.golden && w.clues.length === 1 ? "Золоте слово! " : "") + w.clues[w.clues.length - 1] };
    }
    case "reveal": {
      const rv = g.reveal;
      if (!rv || !r) return null;
      const who = rv.guessed.length ? ` Першим вгадав ${name(byId, rv.guessed[0])}.` : " Ніхто не вгадав!";
      return { key: `rv-${r.number}-${rv.word}`, text: `Це було слово ${rv.word}.${rv.guessed.length > 1 ? "" : who}` };
    }
    case "scores":
      return r ? { key: `scores-${r.number}`, text: "Підсумки раунду." } : null;
    default:
      return null;
  }
}

// ---------- «Ближче до правди» ----------

/** Одиниці для озвучки: [1, 2–4, 5+, дробове] — «21 кілометр», «3 тонни», «12 742 кілометри», «1,5 літра» */
const UNIT_WORDS: Record<string, [string, string, string, string]> = {
  м: ["метр", "метри", "метрів", "метра"],
  км: ["кілометр", "кілометри", "кілометрів", "кілометра"],
  кг: ["кілограм", "кілограми", "кілограмів", "кілограма"],
  т: ["тонна", "тонни", "тонн", "тонни"],
  л: ["літр", "літри", "літрів", "літра"],
  с: ["секунда", "секунди", "секунд", "секунди"],
  хв: ["хвилина", "хвилини", "хвилин", "хвилини"],
  год: ["година", "години", "годин", "години"],
  "міс.": ["місяць", "місяці", "місяців", "місяця"],
  "м/с": ["метр за секунду", "метри за секунду", "метрів за секунду", "метра за секунду"],
  "тис. км": ["тисяча кілометрів", "тисячі кілометрів", "тисяч кілометрів", "тисячі кілометрів"],
  "тис. км/с": ["тисяча кілометрів за секунду", "тисячі кілометрів за секунду", "тисяч кілометрів за секунду", "тисячі кілометрів за секунду"],
  "тис. км²": ["тисяча квадратних кілометрів", "тисячі квадратних кілометрів", "тисяч квадратних кілометрів", "тисячі квадратних кілометрів"],
  "млн років": ["мільйон років", "мільйони років", "мільйонів років", "мільйона років"],
  "млрд років": ["мільярд років", "мільярди років", "мільярдів років", "мільярда років"],
};

/** Узгодження з числом: 1 відсоток, 3 відсотки, 73 відсотки, 20 відсотків, 72,5 відсотка */
function agree(n: number, one: string, few: string, many: string, frac: string) {
  const abs = Math.round(Math.abs(n) * 1000) / 1000;
  if (!Number.isInteger(abs)) return frac;
  const d = abs % 10;
  const dd = abs % 100;
  if (d === 1 && dd !== 11) return one;
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return few;
  return many;
}

/** Число для озвучки: «мінус 89,2 градуса», «71 відсоток» */
export function sayNumber(n: number, unit: string) {
  const abs = Math.abs(n);
  const num = `${n < 0 ? "мінус " : ""}${String(Math.round(abs * 1000) / 1000).replace(".", ",")}`;
  const u = unit.trim();
  if (!u || isYearUnit(u)) return num;
  if (u === "%") return `${num} ${agree(n, "відсоток", "відсотки", "відсотків", "відсотка")}`;
  if (u === "°C") return `${num} ${agree(n, "градус", "градуси", "градусів", "градуса")} за Цельсієм`;
  const w = UNIT_WORDS[u];
  return `${num} ${w ? agree(n, ...w) : u}`;
}

export function closerLine(g: CloserPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: "Ближче до правди! Відповідь на кожне питання — число. Вводьте його на телефоні: хто найближче, той отримує корону." };
    case "vote":
      return { key: "vote", text: "Обирайте режим: Статист — лише відсотки, чи Вундеркінд — усі питання." };
    case "twist":
      return g.twist ? { key: `twist-${g.index}`, text: `${g.twist === "sabotage" || g.twist === "theft" || g.twist === "sniper" ? "Підлянка!" : "Фішечка!"} ${CLOSER_TWISTS[g.twist].title}. ${CLOSER_TWISTS[g.twist].text}` } : null;
    case "sabotage":
      if (g.victim) return { key: `victim-${g.index}`, text: `Жертва пастки — ${name(byId, g.victim)}!` };
      return { key: `sab-${g.index}`, text: `${name(byId, g.saboteur)}, обирай жертву.` };
    case "question":
      if (!g.question) return null;
      // Перше питання — ще й оголошуємо обраний режим
      return { key: `q-${g.index}`, text: g.index === 1 && g.mode ? `Режим: ${CLOSER_MODES[g.mode].title}! ${g.question.text}` : g.question.text };
    case "bets":
      return { key: `bets-${g.index}`, text: pick(["Робіть ставки: хто найближче?", "Відповіді на екрані. Кому віримо?", "Хто з них правий? Ставте на телефонах!"]) };
    case "reveal": {
      const r = g.reveal;
      if (!r) return null;
      // Одиниця може закінчуватися крапкою («тис.») — другу не ставимо
      const said = sayNumber(r.answer, r.unit);
      const answer = `Правильна відповідь — ${said}${said.endsWith(".") ? "" : "."}`;
      let who = "";
      if (!r.winners.length) who = " Ніхто не відповів!";
      else if (r.burned) who = " Але помилка завелика — корона згоріла!";
      else if (r.exact.length) who = ` ${list(byId, r.exact)} — в яблучко!`;
      else who = ` ${pick(["Найближче —", "Корона для:", "Найточніше —"])} ${list(byId, r.winners)}.`;
      if (r.theft) who += ` І ${name(byId, r.theft.to)} краде бали в лідера!`;
      return { key: `rv-${r.index}`, text: answer + who };
    }
    case "scores":
      return { key: `scores-${g.index}`, text: pick(["Подивимось на рахунок.", "Хто в кого скільки корон?", "Проміжний рахунок."]) };
    default:
      return null;
  }
}

// ---------- «Цитати мудрєців Водопоя» ----------

export function wisdomLine(g: WisdomPublic, byId: Names): Line | null {
  const r = g.round;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: "Цитати мудрєців Водопоя! Мудрець починає приказку, а ви дописуєте кінцівку. Потім голосуємо за найсмішнішу." };
    case "roundIntro":
      {
      if (!r) return null;
      const mood = WISDOM_MOODS.find((m) => m.id === r.mood);
      return { key: `round-${r.number}`, text: `${r.final ? "Фінальна мудрість! Голоси подвоюються." : `Раунд ${r.number}.`}${mood ? ` Настрій мудреця: ${mood.title}. ${mood.hint}.` : ""}` };
    }
    case "write":
      return r && g.start ? { key: `w-${r.number}`, text: `${WISDOM_SAGES[r.sage].name} каже: ${g.start}…` } : null;
    case "vote": {
      if (!r || !g.cards?.length) return null;
      // Зачитуємо всі варіанти — у цьому половина веселощів
      const variants = g.cards.map((c) => `${c.key}: ${g.start} ${c.text.replace(/^[.…]+/, "")}.`).join(" ");
      return { key: `v-${r.number}`, text: `${pick(["Слухаємо мудрість!", "Отже, варіанти.", "Що ж ви понаписували…"])} ${variants} Голосуйте!` };
    }
    case "reveal": {
      const rv = g.reveal;
      if (!r || !rv) return null;
      const who = rv.best.length ? `${pick(["Найсмішніше —", "Голос народу:", "Корона мудрості —"])} ${list(byId, rv.best)}.` : "Цього разу без переможця.";
      return { key: `rv-${r.number}`, text: `${who} А насправді: ${g.start} ${rv.ending}.` };
    }
    case "scores":
      return { key: `scores-${r?.number}`, text: "Подивимось, хто наймудріший." };
    default:
      return null;
  }
}

// ---------- «Міні-гольф» ----------

export function golfLine(g: GolfPublic, byId: Names): Line | null {
  const h = g.hole;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: "Міні-гольф! Телефон — це пульт: тягніть назад, як рогатку, і тисніть «Удар». Б'ємо всі одночасно. На полях трапляються гармати, бочки з порохом і вівці. Вівці — найнебезпечніші." };
    case "holeIntro": {
      if (!h) return null;
      const c = golfCourse(h.course);
      if (c.rule) {
        const q = GOLF_RULES[c.rule];
        return { key: `hole-${h.number}`, text: `Особливий раунд! ${c.name === q.title ? "" : `${c.name}. `}${q.title}. ${q.text}` };
      }
      return { key: `hole-${h.number}`, text: `${h.final ? "Фінальна лунка, бали подвоєно!" : `Лунка ${h.number}.`} ${c.name}. Пар ${c.par}.${c.hint ? ` ${c.hint}.` : ""}` };
    }
    case "twist": {
      const tw = g.twist;
      if (!tw) return null;
      const t = GOLF_TWISTS[tw.kind];
      const who = tw.player ? ` Лідер — ${name(byId, tw.player)}.` : "";
      return { key: `twist-${h?.number}-${g.stroke}`, text: `${t.sneaky ? "Підлянка" : "Фішечка"}! ${t.title}.${who} ${t.text}` };
    }
    case "aim":
      if (g.twist || g.stroke !== 1) return null;
      return { key: `aim-${h?.number}`, text: pick(["Цільтеся!", "Б'ємо всі разом!", "Приготувались!"]) };
    case "result": {
      const l = g.last;
      if (!l) return null;
      const parts: string[] = [];
      if (l.aces.length) parts.push(`З першого удару! ${list(byId, l.aces)}!`);
      const holed = l.holed.filter((id) => !l.aces.includes(id));
      if (holed.length) parts.push(`${pick(["У лунці", "Є", "Влучно"])}: ${list(byId, holed)}.`);
      if (l.fell.length) parts.push(pick(["Бувайте!", "Мінус м'яч!", "А був такий гарний майданчик."]) + ` За краєм: ${list(byId, l.fell)}.`);
      if (l.water.length) {
        const wet = GOLF_THEMES[golfCourse(h?.course).theme ?? "meadow"].wet;
        parts.push(pick(["Хлюп!", "Ну хто ж так цілиться.", "Сміливо. І марно."]) + ` ${wet}: ${list(byId, l.water)}.`);
      }
      const rich = Object.keys(l.coins).sort((a, b) => l.coins[b] - l.coins[a])[0];
      if (rich && l.coins[rich] >= 3) parts.push(`${name(byId, rich)} — монет одразу ${l.coins[rich]}! ${pick(["Податкова вже їде.", "Це вже не гольф, це пограбування."])}`);
      return parts.length ? { key: `res-${g.shotNo}-${g.stroke}`, text: parts.join(" ") } : null;
    }
    case "holeEnd": {
      if (!h || !g.holePoints) return null;
      const best = Math.max(...Object.values(g.holePoints));
      const top = Object.keys(g.holePoints).filter((id) => g.holePoints![id] === best && best > 0);
      return { key: `end-${h.number}`, text: top.length ? `${pick(["Готово", "Поле пройдено", "Є результат"])}. Найкраще — ${list(byId, top)}.` : pick(["Поле пройдено. Цього разу без героїв!", "Усім по нулях. Поле перемогло."]) };
    }
    default:
      return null;
  }
}

// ---------- «Енімем» ----------

export function rapLine(g: RapPublic, byId: Names): Line | null {
  const nick = (id: string | null | undefined) => (id ? (g.nickSay[id] ?? name(byId, id)) : "");
  const kind = g.roundInfo?.kind;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Енімем! Три раунди. Спершу вписуєте слова наосліп — і вони самі стають треком. Далі сайфер: я кидаю рядок, а ви закінчуєте його в риму. А наприкінці батл, один на один. Біт граю я, а зал плескає в долю на телефонах: за це теж дають бали.",
      };
    case "nick":
      return { key: "nick", text: pick(["Склейте псевдонім і зізнайтеся у двох речах. Обіцяю, нікому не скажу. До третього раунду.", "Обирайте псевдоніми й заповнюйте досьє. Що щиріше, то болючіше буде потім."]) };
    case "roundIntro": {
      if (!kind) return null;
      const text = {
        blind: "Раунд перший, наосліп. Вірша не видно, лише питання. І не проґавте фіт: можна підмінити слово в чужому треку.",
        cypher: "Раунд другий, сайфер. Два рядки від мене, два закінчення від кожного. Влучна рима приносить бонус.",
        battle: "Раунд третій, батл! Пам'ятаєте свої зізнання? Суперник теж пам'ятає.",
      }[kind];
      return { key: `round-${g.round}`, text };
    }
    case "write":
      if (kind === "blind") return { key: "write-1", text: pick(["Пишемо! Відповідайте на питання, а рими — моя турбота.", "Вписуйте слова. Що з них вийде, дізнаємось на сцені."]) };
      if (kind === "cypher") return { key: "write-2", text: g.openers.join(" … ") };
      return g.step === 1
        ? { key: "write-3-1", text: pick(["Готуйте диси. Зброя вже на телефонах.", "Обирайте зачин і добивайте в риму."]) }
        : { key: "write-3-2", text: pick(["А тепер прочитайте, що про вас написали. Відповідайте!", "Дис отримано. Мовчати не можна."]) };
    case "stage": {
      const p = g.performance;
      if (!p) return null;
      const key = `stage-${g.round}-${p.index}`;
      if (p.kind === "cypher") return { key, text: p.index === 1 ? "Коло перше. Чий рядок — вгадуйте самі." : "Коло друге!" };
      if (p.kind === "battle") return { key, text: `${p.performers.map(nick).join(" проти ")}!` };
      return { key, text: `${pick(["На сцені", "Зустрічайте", "Мікрофон тримає"])} ${nick(p.performers[0])}!${p.rival ? ` Дис на ${nick(p.rival)}.` : ""}` };
    }
    case "vote":
      return {
        key: `vote-${g.timer?.endsAt}`,
        text: kind === "blind" ? "Голосуйте за найкращий трек!" : kind === "cypher" ? "Чия рима найкраща?" : "Хто бере батл? Слово за залом.",
      };
    case "result": {
      const key = `result-${g.timer?.endsAt}`;
      const win = g.results.filter((r) => r.winner).map((r) => nick(r.author));
      if (!win.length) return { key, text: "Голосів немає: зал онімів." };
      if (win.length > 1) return { key, text: `Нічия! ${win.join(" і ")}.` };
      return { key, text: kind === "blind" ? `Хіт раунду — ${win[0]}!` : kind === "cypher" ? `Коло бере ${win[0]}!` : `Батл бере ${win[0]}!` };
    }
    case "final": {
      const top = Object.keys(g.nicks).map((id) => byId.get(id)).filter(Boolean).sort((a, b) => b!.score - a!.score)[0];
      return top ? { key: "final", text: `Мікрофони вимкнено. Перше місце — ${nick(top.id)}!` } : null;
    }
    default:
      return null;
  }
}

// ---------- «Емодзі-кіно» ----------

export function emojiLine(g: EmojiPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: "Емодзі-кіно! Кожен отримує секретну назву фільму, пісні, казки чи приказки й складає з емодзі ребус. А тоді вгадуємо всі ребуси по черзі: хто швидше — тому більше балів." };
    case "compose":
      return { key: `compose-${g.lap}`, text: g.lap > 1 ? "Друге коло! Нові назви — нові ребуси." : "Назви на телефонах. Складайте ребуси, всі одразу!" };
    case "guess":
      return {
        key: `guess-${g.turn}`,
        text: `${g.kind ? `${EMOJI_KINDS[g.kind].label}! ` : ""}Ребус складає ${name(byId, g.author)}. ${pick(["Вгадуйте!", "Що б це могло бути?", "Пальці на клавіатуру!"])}`,
      };
    case "reveal":
      if (!g.answer) return null;
      if (!g.emojis.length) return { key: `reveal-${g.turn}`, text: `Ребус не склався. Це було: ${g.answer}.` };
      return {
        key: `reveal-${g.turn}`,
        text: g.solvers.length ? `Це ${g.answer}! Найшвидше — ${name(byId, g.solvers[0].id)}.` : `Ніхто не вгадав! Це було: ${g.answer}.`,
      };
    case "scores":
      return { key: `scores-${g.turn}`, text: "Подивимось на рахунок." };
    case "final":
      return { key: "final", text: "Кінопоказ завершено! Вітаємо переможців." };
    default:
      return null;
  }
}

// ---------- «Абсурдна інструкція» ----------

export const MANUAL_KINDS: Record<ManualKind, { short: string; title: string; text: string; rule: string }> = {
  steps: {
    short: "Кроки",
    title: "Кроки наосліп",
    text: "Кожен пише свій крок і не бачить чужих. Слово, яке треба вплести, підкидає сусід",
    rule: "Пишіть свої кроки, не знаючи чужих. І вплетіть слово, яке підкинув сусід",
  },
  faults: {
    short: "Аварії",
    title: "Можливі несправності",
    text: "Один вигадує, що зламалося, інший пояснює, як лагодити",
    rule: "Щось пішло не так. Вигадайте біду, а ремонтувати її буде хтось інший",
  },
  secret: {
    short: "Без назви",
    title: "Прилад без назви",
    text: "Опишіть звичайну річ мовою інструкцій. Решта вгадує, що це",
    rule: "Опишіть звичайну річ трьома кроками, без заборонених слів. Решта вгадує",
  },
};

export function manualLine(g: ManualPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Абсурдна інструкція! Ласкаво просимо до випробувального цеху. Ви пишете інструкції, а манекен Толік їх виконує. Толік уже підписав згоду. Не дивився, що саме.",
      };
    case "roundIntro":
      return {
        key: `round-${g.round}`,
        text: {
          steps: `Розділ ${g.round}. ${g.topic?.title ?? ""}. Кожен пише свої кроки наосліп, ще й зі словом від сусіда.`,
          faults: `Розділ ${g.round}. Можливі несправності. Зібрали? Тепер воно зламалося. Вигадайте, що саме, а лагодити буде хтось інший.`,
          secret: `Розділ ${g.round}. Прилад без назви. Опишіть звичайну річ трьома кроками, щоб інші здогадалися, що це.`,
        }[g.kind],
      };
    case "gift":
      return { key: `gift-${g.round}`, text: pick(["Час підкласти свиню! Оберіть слово, з яким мучитиметься сусід.", "Підкиньте сусідові слово. Чим незручніше, тим краще.", "Подаруйте комусь слово. Такий подарунок не повернеш."]) };
    case "write":
      return { key: `write-${g.round}`, text: pick(["Пишіть кроки! Толік нервує, але тримається.", "Беремося за інструкцію. Серйозно, як люди, які нічого не тямлять.", "Пишіть. Якщо не знаєте як, то ви в ідеальній компанії."]) };
    case "problem":
      return { key: `problem-${g.round}`, text: pick(["Що могло зламатися? Дивіться на свої кроки: та все.", "Вигадуйте біду. Чужу, не з життя."]) };
    case "solution":
      return { key: `solution-${g.round}`, text: pick(["А тепер лагодьте чужу біду. Порада «викинути» теж рахується.", "Час ремонту. Головне говорити впевнено, як усі майстри."]) };
    case "describe":
      return { key: `describe-${g.round}`, text: pick(["Опишіть свою річ. Без назви, без підказок і без совісті.", "Три кроки, жодного забороненого слова. Уявіть, що пояснюєте прибульцеві."]) };
    case "read":
      return null; // Читає сам екран — крок за кроком
    case "guess": {
      const x = g.secret;
      if (!x) return null;
      const n = x.steps.length;
      return { key: `guess-${g.round}-${x.index}-${n}`, text: n === 1 ? `Прилад номер ${x.index + 1}. ${x.steps[0]}` : `${n === 2 ? "Далі" : "І наостанок"}. ${x.steps[n - 1]}` };
    }
    case "reveal": {
      const s = g.secret;
      if (!s?.answer) return null;
      const n = s.guessed.length;
      return {
        key: `reveal-${g.round}-${s.index}`,
        text: `Це ${s.answer}! ${n === 0 ? pick(["Не здогадався ніхто. Або опис геніальний, або зовсім ні.", "Нуль відгадок. Чудова робота, марна, але чудова.", "Ніхто. Соромно має бути всім."]) : n === s.total - 1 ? pick(["Упізнали всі. Мабуть, надто особистий досвід.", "Здогадалися всі, навіть Толік."]) : pick(["Хтось цим явно користується щодня.", "Решті раджу частіше виходити з дому."])}`,
      };
    }
    case "vote":
      return { key: `vote-${g.round}`, text: g.kind === "faults" ? "Який ремонт найгірший? Голосуйте, поки ще щось ціле!" : pick(["Який крок найбезглуздіший? Конкуренція страшна.", "Голосуйте за найгіршу пораду. Свою хвалити не можна."]) };
    case "result": {
      const rows = g.kind === "faults" ? g.faults.filter((r) => r.best).flatMap((r) => [r.problemBy, r.solutionBy]) : g.steps.filter((r) => r.best).map((r) => r.author);
      const best = [...new Set(rows.filter((x): x is string => !!x))].map((x) => name(byId, x));
      if (!best.length) return { key: `result-${g.round}`, text: "Голосів немає. Навіть Толік розчарований, а він манекен." };
      return { key: `result-${g.round}`, text: g.kind === "faults" ? `Найкраща аварія вечора! Ламали й лагодили: ${best.join(" і ")}. До техніки їх не підпускати.` : `Затверджено найабсурдніший крок! Автор — ${best.join(" і ")}. Нормальна людина такого не порадить.` };
    }
    case "final":
      return { key: "final", text: "Інструкцію затверджено! Перевіряти її на практиці не радимо. Толік пробував." };
    default:
      return null;
  }
}

// ---------- «Склади казку» ----------

export const TALE_KINDS: Record<TaleKind, { short: string; title: string; text: string; rule: string }> = {
  blind: {
    short: "Наосліп",
    title: "Наосліп",
    text: "Дописуєте казки по реченню, а бачите тільки попереднє",
    rule: "Допишіть казку по реченню. Видно лише попереднє, решту почуєте від кота",
  },
  ending: {
    short: "Кінець",
    title: "Кіт забув кінець",
    text: "Казка обривається на найцікавішому. Кінець вигадує кожен",
    rule: "Кіт прочитає казку й замовкне на найцікавішому. Кожен пише свій кінець, а оберете один",
  },
  open: {
    short: "Бажання",
    title: "Золота рибка",
    text: "Одна казка на всіх. І в кожного таємне бажання, що в ній має статися",
    rule: "Одна казка на всіх, за кожне речення голосуєте. А тягніть до свого: у кожного на телефоні таємне бажання",
  },
};

export function taleLine(g: TalePublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Склади казку! На печі кіт, на колінах книжка, а в книжці порожньо. Вигадувати доведеться вам. Кіт лише читає й засуджує.",
      };
    case "cast":
      return { key: "cast", text: pick(["Спершу герої! Хто це і яка в нього таємниця? Пишіть, соромно буде потім.", "Вигадайте героя з таємницею. Своїх друзів можна, але тоді не ображайтесь."]) };
    case "roundIntro":
      return {
        key: `round-${g.round}`,
        text: {
          blind: `Розділ ${g.round}. Наосліп! Дописуєте казки по реченню, а бачите лише попереднє.`,
          ending: `Розділ ${g.round}. Кіт забув кінець. Так, знову. Послухайте казку і врятуйте її, бо більше нікому.`,
          open: `Розділ ${g.round}. Золота рибка! Одна казка на всіх, і в кожного своє таємне бажання. Тягніть казку до себе, тільки не попадіться.`,
        }[g.kind],
      };
    case "write":
      if (g.kind === "ending") return { key: `write-${g.round}`, text: pick(["А далі… а далі я не пам'ятаю. Дописуйте!", "І тут… гм. Сторінку хтось з'їв. Чим усе скінчилося?"]) };
      if (g.turn === 0) return { key: `write-${g.round}`, text: g.kind === "open" ? "Перше речення! Своє бажання бачить лише той, у кого телефон." : pick(["Жили-були… а далі пишете ви!", "Пишіть перше речення. Гірше, ніж мовчання, не буде. Хоча…"]) };
      if (g.turn === g.totalTurns - 1) return { key: `last-${g.round}`, text: pick(["Останнє речення! Мораль вітається, хоч звідки їй тут узятися.", "Закінчуйте! Казка й так страждає."]) };
      return null;
    case "read":
    case "show":
      return null; // Казку читає сам екран — речення за реченням
    case "vote":
      return {
        key: `vote-${g.round}-${g.turn}-${g.bookIndex}`,
        text: { blind: "Який рядок найкращий? Голосуйте!", ending: "Який кінець беремо? Іншого шансу в казки не буде.", open: g.turn === 0 ? "Яке речення йде в казку?" : "Голосуємо!" }[g.kind],
      };
    case "result": {
      const best = [...new Set(g.cards.filter((r) => r.best && r.author).map((r) => name(byId, r.author)))];
      const key = `result-${g.round}-${g.turn}-${g.bookIndex}`;
      if (g.kind === "open") {
        const c = g.cards.find((r) => r.best);
        return c ? { key, text: c.text } : null;
      }
      if (!best.length) return { key, text: pick(["Жодного голосу. Кіт теж утримався.", "Тиша. Казка вийшла настільки сильна."]) };
      return { key, text: g.kind === "ending" ? `Отак воно й скінчилося! На чиїй це совісті? ${best.join(" і ")}.` : pick([`Золотий рядок! Автор — ${best.join(" і ")}. Решта теж старалася, але не так.`, `Найкраще набрехано! Автор — ${best.join(" і ")}.`]) };
    }
    case "judge":
      return { key: `judge-${g.round}`, text: "Маски зірвано! Ось хто чого хотів. Судіть чесно: сталося це в казці чи ні?" };
    case "verdict": {
      const n = g.goals.filter((t) => t.ok).length;
      return { key: `verdict-${g.round}`, text: n ? `Бажань справдилось: ${n}. Решті рибка передає співчуття.` : "Не справдилося нічиє. Рибка звільняється." };
    }
    case "final":
      return { key: "final", text: "Казці кінець! Мораль у ній була, але її з'їв кіт." };
    default:
      return null;
  }
}

// ---------- «Абсурдна реклама» ----------

export function adLine(g: AdPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Абсурдна реклама! У кожному ролику — біда, продукт і порятунок. Правила щораунду інші. А поки ролик в ефірі, кидайте в касу купюри з телефона: у кожного їх п'ять. Каса — це бали авторів, а хто вклався в хіт, отримає кешбек. Що не витратите — згорить!",
      };
    case "roundIntro":
      return {
        key: `round-${g.round}`,
        text:
          g.format === "relay"
            ? "Раунд перший. Ролик на трьох! Хтось вигадує біду, наступний телефон — порятунок, а третій дописує дрібний шрифт і знімає."
            : g.format === "client"
              ? "Раунд другий. Замовник завжди правий! Вигадайте товар сусідові, а коли реклама буде готова — замініть у ній одне слово."
              : `Фінал, і всі бали подвоєно! ${g.products[0] ? `Хіт вечора повертається: ${g.products[0]}.` : ""} Продають його всі, але в кожного свій жанр.`,
      };
    case "relay":
      return {
        key: `relay-${g.step}`,
        text: ["Кадр перший: біда. Що не так у житті покупця?", "Ролики помінялися руками! Рятуйте покупця від того, що там понаписували.", "І знову помінялися! Дрібний шрифт: про що реклама мовчить?"][g.step],
      };
    case "invent":
      return { key: `invent-${g.round}`, text: pick(["Вигадайте найбезглуздіший товар. Продавати його — не вам.", "Вигадайте товар, який неможливо продати. Комусь доведеться."]) };
    case "write":
      return { key: `write-${g.round}`, text: g.format === "finale" ? "Обирайте жанр і продавайте!" : pick(["Замовники чекають. Продавайте!", "Час продавати непотріб. Поїхали!"]) };
    case "edit":
      return { key: `edit-${g.round}`, text: pick(["Замовник має зауваження! Змініть одне слово. Автор дізнається вже в ефірі.", "Прийшли правки. Одне слово — і вся робота нанівець."]) };
    case "show":
      return null; // Ролик озвучує диктор, а не ведучий
    case "sale":
      return { key: `sale-${g.round}`, text: pick(["Розпродаж! Витрачайте решту, бо згорить.", "У когось ще лишилися гроші? Це легко виправити!"]) };
    case "result": {
      const hits = g.results.filter((r) => r.hit);
      if (!hits.length) return { key: `result-${g.round}`, text: "Каса порожня. Ніхто нічого не купив. І я вас розумію." };
      const who = [...new Set(hits.flatMap((r) => r.credits.map((c) => name(byId, c.id))))];
      return { key: `result-${g.round}`, text: `Хіт продажів — ${hits.map((r) => r.product).filter((x, i, a) => a.indexOf(x) === i).join(" і ")}! Над роликом працювали: ${who.join(", ")}.` };
    }
    case "final":
      return { key: "final", text: "Рекламна пауза закінчилась. Повертаємося до звичайного життя, якщо воно ще є." };
    default:
      return null;
  }
}

// ---------- «Перегони слів» ----------

export function wordsLine(g: WordsPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Перегони слів! Складайте слова з сусідніх літер на телефоні. Хто перший знайшов слово — той його й забирає, а літери фарбуються в його колір. Золота літера подвоює бали. А коли почнеться полювання, шукайте слово з екрана!",
      };
    case "play": {
      if (g.hunt)
        return g.hunt.by
          ? { key: `hunt-${g.round}-${g.hunt.word}-by`, text: `Спіймано! ${name(byId, g.hunt.by)}.` }
          : { key: `hunt-${g.round}-${g.hunt.word}`, text: `Полювання! Знайдіть слово ${g.hunt.word.toLowerCase()}!` };
      // Довге слово — вигукуємо; інакше — старт раунду
      let idx = g.found.length - 1;
      while (idx >= 0 && g.found[idx].word.length < 6) idx--;
      const f = g.found[idx];
      if (f) return { key: `long-${g.round}-${idx}`, text: `${name(byId, f.by)}: ${f.word.toLowerCase()}!` };
      return { key: `play-${g.round}`, text: g.multiplier > 1 ? `Фінальний раунд, бали подвоєно! На старт!` : `Раунд ${g.round}. На старт, увага, шукайте!` };
    }
    case "roundEnd": {
      const longest = [...g.found].sort((a, b) => b.word.length - a.word.length || a.at - b.at)[0];
      const missed = g.missed[0]?.toLowerCase();
      const parts = [`Раунд ${g.round} завершено.`];
      if (longest) parts.push(`Найдовше слово — ${longest.word.toLowerCase()}. Знахідка — ${name(byId, longest.by)}.`);
      if (missed) parts.push(`А можна було скласти ще й ${missed}.`);
      return { key: `end-${g.round}`, text: parts.join(" ") };
    }
    case "final":
      return { key: "final", text: "Фініш! Вітаємо переможців перегонів." };
    default:
      return null;
  }
}

// ---------- «Останній вагон» ----------

const WG_WRONG = ["Не вгадано. Прошу за мною: {n}.", "{n}, на вихід. З речами не обов'язково.", "Помилка в квитку. {n}, пройдімо.", "Так-так. {n}. Сусідній вагон зачекався."];
const WG_CLEAN = ["Усі праві. Який сором для мене.", "Жодної помилки. Нічого, дорога довга.", "Розумні пасажири. Такі й на смак… цікавіші."];
const WG_CHECK = "Другий перегін без помилок. Так не буває. Контрольна перевірка, йдуть усі.";
const WG_NONE = ["Усі живі. Незручно вийшло.", "Ніхто? Я навіть місця звільнила.", "Повертаються всі. Чай стигне, я — ні."];
const WG_FALL: Record<WgKind, string[]> = {
  doors: ["{n} виходить без зупинки. Дуже без зупинки.", "За дверима була ніч. {n} уже в курсі.", "{n}, обережно, сходинка. А, пізно."],
  feet: ["Казала ж: ноги. {n} далі поїде під полицею.", "Візок взяв своє: {n}.", "{n} не заважає більше проходу."],
  mirror: ["З того боку скла було вільне місце. Тепер зайняте: {n}.", "{n}, помахайте. Ні, це вже не ви махаєте."],
  oncoming: ["{n} пересідає на зустрічний. Там рахують краще.", "Помилка в лічбі. {n} тепер теж чиясь цифра."],
  tunnel: ["Гора лишає собі сувенір: {n}.", "Потяг вийшов. {n} — ні."],
  glass: ["Знак намальовано криво, і за ним прийшли. {n}, відчиніть.", "{n}, це були не прикраси. Це була адреса."],
  tea: ["Чай сьогодні міцний. {n} уже спить.", "{n}, ви розлили. І чай, і себе.", "Рецепт бабусин. Бабуся теж не допила. Правда, {n}?"],
  signals: ["Не на той вогонь. {n} їде туди, куди світить.", "Червоне означає стій. {n} стоїть. Довго стоятиме."],
  still: ["Я ж бачу. {n}, коридор закінчився.", "{n}, у моєму вагоні не бігають. Уже ні.", "Двері зачинено. {n} лишається зі мною."],
  candle: ["Свічка згасла, а рука лишилась. {n}, це була не моя рука.", "{n}, темрява теж любить триматися за руки.", "Воску вистачило. Терпіння — ні. {n}, прошу далі без квитка."],
  case: ["У валізі бракувало однієї речі. Тепер там {n}.", "{n}, залазьте. Ручна поклажа не говорить.", "Чужі речі треба пам'ятати. {n} тепер теж чиясь річ."],
  push: ["Гості зайшли. {n}, зустрічайте.", "{n}, треба було питати, хто там.", "Двері відчинено, місце звільнено. {n}, дякуємо за гостинність."],
  board: ["Станція без назви. {n} виходить саме тут.", "Табло оновлено. {n} — рейс скасовано.", "{n}, чекайте на наступний потяг. Його не буде."],
  faces: ["На стіні з'явилась нова рама. У ній {n}.", "{n}, не кліпайте. Фарба ще свіжа.", "Портрети задоволені. {n} висить рівно."],
};
const WG_SWAP = ["{n} забирає квиток. {t}, вітаю в безбілетниках.", "{t}, озирніться. Це {n}, і це вже не ваш квиток.", "Квиток міняє кишеню. {t} губить, {n} ховає."];
const WG_EAT = ["{n}, вашого вагона більше немає.", "Хвіст відчепився. Разом із ним {n}.", "Темрява дякує. Сьогодні подавали: {n}."];
const WG_MANY = ["Далі без квитка: {n}. Гуртом веселіше.", "Звільнились місця: {n}. Провітримо.", "{n}. Одним махом. Люблю порядок."];
const WG_RUN = ["Наступні чотири.", "Швидше. Вона ближче.", "Не озирайтесь, сортуйте.", "Ще вагон. Ще чотири речі."];

export function wagonLine(g: WgPublic, byId: Names): Line | null {
  const st = g.station;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Доброї ночі. Я ваша провідниця, Неоніла Безвість. Цього потяга немає в розкладі, а вас уже немає вдома. Правила прості. Я питаю, ви відповідаєте. Хто помилився, йде зі мною в сусідній вагон. Хто не повернувся, їде далі безбілетником: теж відповідає, робить ставки й гупає у вікно. А під ранок усі біжать до локомотива, бо вагони хтось їсть. Вийде лише хтось один.",
      };
    case "ask":
      return g.question ? { key: `q-${st}`, text: `${g.back.length ? "Пасажирів забракло, а я не вожу порожнє. Квитки повернуто. " : ""}${g.question.text}` } : null;
    case "reveal": {
      const q = g.question;
      if (!q || q.correct === null) return null;
      const tail = g.why === "check" ? WG_CHECK : g.why === "slow" ? `Усі праві, але хтось думав найдовше. Це ${list(byId, g.who)}.` : g.who.length ? fill(fresh(WG_WRONG), list(byId, g.who)) : fresh(WG_CLEAN);
      return { key: `r-${st}`, text: `${q.options[q.correct]}. ${tail}` };
    }
    case "brief": {
      if (!g.trial) return { key: "run", text: "Кінцева. Чуєте хрускіт? То хвіст потяга. Біжіть дахами до локомотива. На телефоні чотири речі: кожну кидайте ліворуч або праворуч. Що більше правильних, то далі біжите. Духи, наздоженіть живого, і його квиток ваш. Хто першим добіжить, той зійде." };
      const t = WG_TRIALS[g.trial.kind];
      return { key: `b-${st}`, text: `${t.title}. ${t.rule}. ${t.doom}.` };
    }
    case "trial": {
      const t = g.trial;
      if (t?.kind === "oncoming") return t.step === "watch" ? { key: `t-${st}-w`, text: `Рахуйте: ${t.what}.` } : { key: `t-${st}-a`, text: `Скільки було ${t.what}?` };
      if (t?.kind === "glass" && t.step === "draw") return { key: `t-${st}-d`, text: "А тепер ви." };
      if (t?.kind === "candle") return t.lit ? { key: `t-${st}-l`, text: "Горить." } : { key: `t-${st}-t`, text: "Палець на свічку." };
      if (t?.kind === "case") return t.step === "ask" ? { key: `t-${st}-c${t.round}`, text: "Чого бракує?" } : t.gone ? { key: `t-${st}-g${t.round}`, text: `Бракувало: ${WG_THINGS[t.gone.item]}.` } : null;
      if (t?.kind === "board" && t.word) return { key: `t-${st}-b${t.round}`, text: `Це ${t.word}.` };
      if (t?.kind === "mirror" && t.found) return { key: `t-${st}-${t.round}`, text: t.twin ? `Номер ${t.wrong + 1}.` : `Номер ${t.wrong + 1}. Його там просто немає.` };
      return null;
    }
    case "verdict":
      return { key: `v-${st}`, text: g.dead.length && g.trial ? fill(fresh(g.dead.length > 1 ? WG_MANY : WG_FALL[g.trial.kind]), list(byId, g.dead)) : fresh(WG_NONE) };
    case "run":
      return g.run ? { key: `w-${g.run.wave}`, text: `${g.run.wave > 1 ? `${fresh(WG_RUN)} ` : ""}Ліворуч — ${g.run.pair[0]}. Праворуч — ${g.run.pair[1]}.` } : null;
    case "step": {
      const r = g.run;
      if (!r) return null;
      const key = `s-${r.wave}`;
      const home = g.order.find((id) => g.alive[id] && r.at[id].at >= WG_TRAIN);
      if (home) return { key, text: `Локомотив! ${name(byId, home)} вже тримається за поручень.` };
      if (r.ticket) return { key, text: `Останній квиток летить на дах. Ловить ${name(byId, r.ticket)}.` };
      if (r.swaps.length) return { key, text: fill(fresh(WG_SWAP), name(byId, r.swaps[0].ghost), name(byId, r.swaps[0].victim)) };
      if (r.eaten.length) return { key, text: r.eaten.length > 1 ? `Темрява забирає: ${list(byId, r.eaten)}.` : fill(fresh(WG_EAT), name(byId, r.eaten[0])) };
      return null;
    }
    case "exit":
      return { key: "exit", text: `Кінцева. На перон виходить ${name(byId, g.winner)}. Решті — приємної дороги. Вона вже не скінчиться.` };
    default:
      return null;
  }
}

// ---------- «Морський бій: спільне море» ----------

export function seaLine(g: SeaPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Морський бій! Усі флоти — в одному морі, і стріляють усі одночасно. Промах теж корисний: число у воді показує, скільки палуб ховається поруч. У скринях — фішечки й падлянки, між ними — міни. Купець пливе в усіх на очах: потопіть його й поділіть здобич. А загинув флот — стрілятиме привид, ще й двічі за раунд!",
      };
    case "place":
      return { key: "place", text: "Ховайте кораблі! Торкніться корабля на телефоні, тоді — моря. І проголосуйте за режим: дванадцять раундів чи до талого." };
    case "event": {
      const e = SEA_EVENTS[g.event!];
      if (g.event === "kraken" && g.kraken.length) return { key: `ev-${g.round}`, text: `Кракен! Він напав на корабель лідера: ${name(byId, g.owners[g.kraken[0]])}.` };
      return { key: `ev-${g.round}`, text: `${e.title}! ${e.text}.` };
    }
    case "aim":
      return {
        key: `aim-${g.round}`,
        text:
          g.round === g.totalRounds
            ? "Останній раунд! Бали подвоєно. Вогонь!"
            : g.round === 1
              ? g.mode === "last"
                ? "Граємо до талого: бій триває, поки на плаву не лишиться один флот. Цільтеся!"
                : "Раунд перший. Цільтеся!"
              : g.supply
                ? `Раунд ${g.round}. Підвезли фішечки — добивайте!`
                : g.merchant && !g.merchant.hits.length && (g.round - 3) % 5 === 0
                  ? `Раунд ${g.round}. На обрії купець! Хто вгадає, куди він допливе?`
                  : g.bounty && g.round === 4
                    ? `Раунд ${g.round}. ${name(byId, g.bounty)} — попереду, тож за цей флот оголошено нагороду!`
                : `Раунд ${g.round}.`,
      };
    case "resolve": {
      const parts: string[] = [];
      if (g.merchant?.sunk) parts.push("Купця потоплено! Здобич ділять усі, хто влучив.");
      // Найгучніше — наприкінці залпу, тож розповідаємо з кінця
      for (const s of [...g.shots].reverse()) {
        const who = name(byId, s.by);
        if (s.results.includes("sunk")) {
          const c = s.cells[s.results.indexOf("sunk")];
          parts.push(`${who} топить корабель! Власник — ${name(byId, g.owners[c])}.`);
        } else if (s.results.includes("own")) parts.push(`${who} стріляє по своєму кораблю!`);
        else if (s.results.includes("mine")) parts.push(`${who} — на міні!`);
        else if (s.found) parts.push(`${who} знаходить скарб.`);
        else if ((s.streak ?? 0) >= 3) parts.push(`${who} — серія: ${s.streak} влучань поспіль!`);
      }
      if (!parts.length) {
        const hits = g.shots.reduce((n, s) => n + s.results.filter((r) => r === "hit").length, 0);
        parts.push(hits ? pick([`Влучань: ${hits}.`, `Є влучання! Аж ${hits}.`]) : pick(["Самі бризки.", "Усі мимо. Море сміється."]));
      }
      return { key: `res-${g.round}`, text: parts.slice(0, 3).join(" ") };
    }
    case "final":
      return { key: "final", text: "Бій завершено! Рахуємо вцілілі палуби." };
    default:
      return null;
  }
}

// ---------- «Паверпоінтер» ----------

export function powerpointerLine(g: PPPublic, byId: Names): Line | null {
  const n = (id: string | null | undefined) => name(byId, id);
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          "Паверпоінтер! Спікер захищає чужу тему й бачить слайди вперше, разом із вами. Асистент підсовує ці слайди, малює на них маркером і тисне на звуки. " +
          "А зала плескає, позіхає і ловить доповідача на слові. Хто втримає вашу увагу, забере бали. Хто не втримає, забере досвід.",
      };
    case "snap":
      return { key: "snap", text: "Здайте по кілька фото з телефона. Чим важче пояснити, що це, тим краще." };
    case "titles":
      return { key: "titles", text: pick(["Допишіть теми доповідей і один сумнівний факт. Розумне не пишіть, тут цього не цінують.", "Допишіть дві теми й один факт. Захищати це буде хтось інший, тож не стримуйтесь."]) };
    case "pick":
      return g.speaker
        ? {
            key: `pick-${g.talk}`,
            text: pick([
              `На сцені ${n(g.speaker)}. Слайди довірено асистенту, це ${n(g.assistant)}. Довіряти, звісно, не варто було.`,
              `Наступна доповідь! За трибуною ${n(g.speaker)}, за ноутбуком ${n(g.assistant)}. Підготовки не було, і це буде видно.`,
              `До слова запрошується ${n(g.speaker)}. Асистує ${n(g.assistant)}. Вихід із зали, на жаль, зачинено.`,
            ]),
          }
        : null;
    case "ready":
      return g.title && g.genre ? { key: `ready-${g.talk}`, text: `${g.genre.title}. Тема: ${g.title}` } : null;
    case "present":
    case "relay":
      // Поки говорить людина, ведучий мовчить; за ботів читає він
      if (g.spot) return g.spot.say ? { key: `spot-${g.talk}`, text: g.spot.say, style: { pitch: 1.1, rate: 1, size: 1.12, fx: "hall", st: "M1" } } : null;
      return g.say ? { key: `say-${g.phase}-${g.talk}-${g.slideIndex}`, text: g.say, style: { pitch: 0.95, rate: 1.05, size: 0.93, fx: "hall", st: "M4" } } : null;
    case "comments":
      return {
        key: `comments-${g.talk}`,
        text: pick(["Оплески! Доповідь закінчено, а питань стало більше. Пишіть відгуки.", "Дякуємо, досить. Зала, пишіть, що це було.", "Ось і все, можна видихати. Лишіть відгук, доки не забули, про що йшлося."]),
      };
    case "review": {
      const r = g.result;
      if (!r) return null;
      if (r.favourite) return { key: `fav-${g.talk}`, text: pick([`Найкращий відгук, автор: ${n(r.favourite)}. Двісті балів за правду.`, `Спікер обирає відгук, його підписано: ${n(r.favourite)}. Образа теж оплачується.`]) };
      const tail =
        r.avg >= 85
          ? pick(["Зала готова піти за цією людиною. Куди, ніхто не спитав.", "Це була або геніальна доповідь, або масовий психоз."])
          : r.avg >= 58
            ? pick(["Пристойно. Декого навіть не довелося будити.", "Зала вдала, що зрозуміла. Це вже успіх."])
            : r.avg >= 40
              ? pick(["Зала чемно дивилась на годинник.", "Рівно настільки цікаво, як інструкція до табуретки."])
              : pick(["Під цю доповідь можна лікувати безсоння.", "Проєктор хотів вимкнутись сам, з поваги до глядачів.", "Навіть фікус відвернувся."]);
      return { key: `review-${g.talk}`, text: `${n(r.speaker)}: ${r.total} балів. ${tail}` };
    }
    case "relayIntro":
      return { key: "relay-intro", text: `А тепер спільна доповідь: ${g.title}. Кожному по одному чужому слайду. Починайте зі слова «отже».` };
    case "relayEnd":
      return { key: "relay-end", text: pick(["Разом вийшло ще незрозуміліше. Командна робота!", "Наукова спільнота просить більше так не робити."]) };
    case "awardsWrite":
      return { key: "awards", text: "Час нагород! Вигадайте диплом і вручіть його тому, хто заслужив. Або тому, кого шкода." };
    case "awardsShow":
      return g.best ? { key: "awards-show", text: `Слайд вечора! Його показує ${n(g.best.speaker)}. Повторно, на жаль.` } : { key: "awards-show", text: "Церемонія нагородження!" };
    case "final":
      return { key: "final", text: "Конференцію завершено. Сертифікати учасників надішлемо ніколи." };
    default:
      return null;
  }
}

// ---------- «Зіпсований телефон: Малювання» ----------

export function telephoneLine(g: TelPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Зіпсований телефон! Кожен пише фразу, сусід її малює, наступний описує малюнок словами — і так по колу. А в кінці подивимось, що вийшло.",
      };
    case "write":
      return { key: "write", text: "Напишіть смішну фразу. Або візьміть підказку." };
    case "draw":
      return { key: `draw-${g.step}`, text: g.step === 1 ? "Малюйте! Тридцять секунд, і жодних букв." : pick(["Знову малюємо!", "Художники, до полотен!"]) };
    case "describe":
      return { key: `describe-${g.step}`, text: pick(["Що ж там намальовано? Опишіть словами.", "Розгадайте шедевр!"]) };
    case "reveal": {
      const r = g.reveal;
      if (!r) return null;
      const n = r.entries.length;
      const e = r.entries[n - 1];
      if (r.complete) {
        const last = [...r.entries].reverse().find((x) => x.kind === "text");
        return {
          key: `done-${r.chain}`,
          text: r.perfect ? "Неймовірно! Фраза дійшла майже без змін!" : last ? `Отже, з фрази «${r.entries[0].text}» вийшло «${last.text}».` : "Ось і весь ланцюжок!",
        };
      }
      if (e.kind === "phrase") return { key: `rev-${r.chain}-0`, text: `Ланцюжок ${r.chain + 1}. Усе почалося з фрази: ${e.text}` };
      if (e.kind === "drawing") return { key: `rev-${r.chain}-${n}`, text: pick([`А ${name(byId, e.author)} малює ось так.`, `Шедевр! Автор — ${name(byId, e.author)}.`, "Дивимось на малюнок."]) };
      return { key: `rev-${r.chain}-${n}`, text: `${name(byId, e.author)} бачить тут: ${e.text}` };
    }
    case "final":
      return { key: "final", text: "Ось і все! Дякуємо художникам і тлумачам." };
    default:
      return null;
  }
}

// ---------- «Танчики з рикошетами» ----------

export function tanksLine(g: TanksPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          "Танчики з рикошетами! Джойстик веде танк, кнопка стріляє. Снаряди відскакують від стін, тож стережіться власних. Останній живий виграє раунд." +
          (g.bots.length ? ` А ще з вами воюють боти: ${g.bots.map((b) => b.name).join(", ")}.` : ""),
      };
    case "round": {
      if (!g.live && g.mode) return { key: `ready-${g.round}`, text: `Раунд ${g.round}: ${TANKS_MODES[g.mode].title}! ${TANKS_MODES[g.mode].text}.` };
      if (!g.live) return { key: `ready-${g.round}`, text: g.round === g.rounds ? "Останній раунд! На позиції!" : pick([`Раунд ${g.round}. На позиції!`, `Раунд ${g.round}! Заряджай!`]) };
      const k = g.kills[g.kills.length - 1];
      if (!k) return null;
      const key = `kill-${g.round}-${g.kills.length}`;
      // Бот коментує влучання — читаємо його репліку
      if (k.quip) return { key, text: `${name(byId, k.quip.by)}: ${k.quip.text}` };
      if (k.self) return { key, text: pick([`Ой! ${name(byId, k.victim)} — власним снарядом!`, "Рикошет повернувся додому!", `${name(byId, k.victim)}, це був твій снаряд!`]) };
      if (k.how === "bomb") return { key, text: pick([`Привіт із неба! Бомбу скидає ${name(byId, k.killer)}.`, `Бомба з дрона! Працює ${name(byId, k.killer)}.`]) };
      if (k.how === "mine") return { key, text: pick([`${name(byId, k.victim)} — на міні!`, "Хтось не дивився під гусениці!"]) };
      if (k.bounces >= 2) return { key, text: pick([`Рикошет! ${name(byId, k.killer)} влучає через стіни!`, `Яка траєкторія! Влучає ${name(byId, k.killer)}.`]) };
      return null;
    }
    case "roundEnd": {
      const r = g.result;
      if (!r) return null;
      const key = `end-${g.round}`;
      if (r.winner) return { key, text: pick([`Перемога в раунді: ${name(byId, r.winner)}!`, `${name(byId, r.winner)} — останній танк на полі!`]) };
      if (r.survivors.length) return { key, text: `Час вийшов! Вижили: ${list(byId, r.survivors)}.` };
      return { key, text: "Ніхто не вижив. Рикошети не мають друзів." };
    }
    default:
      return null;
  }
}

// ---------- «Битва роботів» ----------

const ROBOT_RULES = "Обери машину й розбери решту на болти. Або перекинь за борт, внизу якраз плавильня. Борти ламаються від ударів, а під кінець опускаються самі. Лежиш на даху — тисни кнопку. Хто вибув, сідає за дрон і скидає гайки на щасливіших.";

export function robotsLine(g: RobPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: pick(["Битва роботів! Техніку безпеки читати не будемо, її вже спалено. ", "Битва роботів! Чотири машини, одна арена, жодної гарантії. "]) + ROBOT_RULES };
    case "garage":
      if (g.round === 1) return { key: "garage-1", text: pick(["Обирайте машини. Перевертень кидає, Синтез ріже, Вампір смажить, Хамер пояснює молотом.", "Гараж відчинено. Беріть те, що найгірше характеризує вас як людину."]) };
      return { key: `garage-${g.round}`, text: pick(["Гараж! По одній запчастині на брата. Крадене не повертаємо.", "Прикручуйте щось нове. Старе все одно відпало.", "Перерва на ремонт. Синю ізоленту економте.", "Беріть запчастину. Інструкції до неї нема, як і у ваших рішень."]) };
    case "round": {
      if (!g.live) {
        const last = g.round >= g.rounds ? "Останній раунд, бали подвійні! " : "";
        const t = g.twist && ROB_TWISTS[g.twist];
        return { key: `ready-${g.round}`, text: t ? `${last}${t.title}! ${t.text}.` : `${last}Двигуни гарчать, совість вимкнено.` };
      }
      const k = g.kos[g.kos.length - 1];
      if (!k) return g.dropping ? { key: `drop-${g.round}`, text: pick(["Борти опускаються! Час прощатися з тими, хто стояв скраю.", "Хто тулився до борта — той борта більше не має."]) } : null;
      const who = name(byId, k.victim);
      const by = name(byId, k.by);
      const key = `ko-${g.round}-${k.id}`;
      if (!by) return { key, text: pick([`${who} їде у прірву без сторонньої допомоги. Самостійність!`, `Ніхто не чіпав. ${who} просто знаходить край.`, `${who}, гальма були он тією педаллю.`]) };
      if (k.out) return { key, text: pick([`За борт! ${by} відправляє у плавильню: ${who}.`, `${who} летить гарно. Приземлення не передбачено.`, `${by} відчиняє вікно, ${who} виходить.`, `Мінус один! ${who} тепер частина сантехніки.`, `${who} за бортом. ${by}, це було брудно. Ще!`]) };
      switch (k.how) {
        case "flip":
        case "fall":
          return { key, text: pick([`${by} смажить млинці, ${who} пригорає.`, `Підкинули, не впіймали. ${who} — на брухт.`]) };
        case "saw":
          return { key, text: pick([`Навпіл! ${who} тепер у двох примірниках.`, `${by} пиляє, ${who} сиплеться. Стружку просимо не їсти.`]) };
        case "fire":
        case "burn":
          return { key, text: pick([`${who} — добре просмажено. Кухарює ${by}.`, `Пахне проводкою й поразкою. ${who} догорає.`]) };
        case "hammer":
          return { key, text: pick([`Молот пояснює все з одного разу. ${who} — на запчастини.`, `${by} ставить крапку. Прямо на даху: ${who}.`]) };
        case "bomb":
          return { key, text: pick([`Гайка з неба! ${by} мститься з того світу. ${who} — туди ж.`]) };
        default:
          return { key, text: pick([`${who} — на болти! Спасибі: ${by}.`, `${by} збирає металобрухт. Сьогодні в асортименті ${who}.`]) };
      }
    }
    case "roundEnd": {
      const r = g.result;
      if (!r) return null;
      const key = `end-${g.round}`;
      if (r.team !== null) return { key, text: pick([`Раунд за командою «${ROB_TEAMS[r.team].title}»! Решта — вторсировина.`, `«${ROB_TEAMS[r.team].title}» перемагає. Дружба не постраждала, її тут і не було.`]) };
      const w = name(byId, r.winners[0]);
      if (r.winners[0]?.startsWith("bot:")) return { key, text: pick([`Перемагає ${w}. Повстання машин почалося з вас.`, `${w} обходить людей. Навіть не напружується.`]) };
      return { key, text: pick([`${w} — останній робот на арені! Решту змітаємо віником.`, `Арену забирає ${w}! Страхова відмовляється від коментарів.`]) };
    }
    default:
      return null;
  }
}

// ---------- «Останній на льодині» ----------

const ICE_RULES = "Тримай кнопку для розгону, відпусти — і летиш. Від доброго удару з кожуха відлітає ґудзик. Без ґудзиків відлітає вже весь власник. Хто скупався, кидає сніжки: збий когось — і лізь на його місце.";

export function iceLine(g: IcePublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: pick([
          "Останній на льодині! Кожухи товсті, крига тонка, совість за бортом. " + ICE_RULES,
          "Останній на льодині! Крига тане, місць менше, дружба коротшає. " + ICE_RULES,
        ]),
      };
    case "round": {
      if (!g.live) {
        const last = g.round >= g.rounds ? "Останній раунд, бали подвійні! " : "";
        const t = g.twist && ICE_TWISTS[g.twist];
        return { key: `ready-${g.round}`, text: t ? `${last}${t.title}! ${t.text}.` : `${last}Застібнули ґудзики? Дарма.` };
      }
      const f = g.falls[g.falls.length - 1];
      if (!f) return null;
      const who = name(byId, f.victim);
      const by = name(byId, f.by);
      const key = `fall-${g.round}-${f.id}`;
      const back = name(byId, f.back);
      if (back) return { key, text: pick([`${who} — у воду, ${back} — на лід! Кругообіг дурнів у природі.`, `Сніжкою в чоло! ${back} вилазить, ${who} пірнає.`, `Обмін місцями! ${back} тепер на льоду, а ${who} вчиться плавати.`]) };
      const times = g.falls.filter((x) => x.victim === f.victim).length;
      if (times >= 3) return { key, text: pick([`${who} знову у воді. Може, вже оформити прописку?`, `${who}, це вже не гра, це абонемент у басейн.`, `Втретє! ${who} любить воду більше, ніж нас.`]) };
      switch (f.how) {
        case "push":
          return { key, text: pick([`${by} відправляє у плавання: ${who}!`, `${who} — за борт! Дякуйте: ${by}.`, `Буль! ${by} звільняє місце. ${who} звільняє лід.`, `${who} летить гарно. Приводнюється так собі.`, `${by} штовхає, ${who} мокне. Усе як у житті.`]) };
        case "ball":
          return { key, text: pick([`Сніжка! ${who} не втримує рівноваги й гідності.`, `${by} влучає, ${who} пливе.`, `Одна сніжка — і ${who} вже риба.`]) };
        case "samovar":
          return { key, text: pick([`Чай готовий! ${who} — усередині.`, `Самовар закипає, ${who} охолоджується. Дякуємо: ${by}.`]) };
        case "fish":
          return { key, text: pick([`Сом Степан вітає! ${who} — уже в нього в гостях.`, `Під кригою хтось є, і він не любить, коли тупотять. ${who} підтверджує.`]) };
        case "melt":
          return { key, text: pick([`${who} до останнього стоїть на тріщині. Характер є, льоду нема.`, `Лід попереджав. ${who} не читає попереджень.`]) };
        case "wind":
          return { key, text: pick([`Здуло! ${who} — тепер вітрильник.`, `Вітер забирає ще один кожух. Прощавай, ${who}!`]) };
        default:
          return { key, text: pick([`${who} падає без сторонньої допомоги. Самостійність!`, `Ніхто не чіпав. ${who} просто така людина.`, `${who}, вода була он там, показували ж.`, `Блискучий план! ${who}, а друга частина в ньому була?`]) };
      }
    }
    case "roundEnd": {
      const r = g.result;
      if (!r) return null;
      const w = name(byId, r.winner);
      const key = `end-${g.round}`;
      if (r.winner.startsWith("bot:")) return { key, text: pick([`Льодину забирає бот на ім'я ${w}. Люди, вам не соромно?`, `${w} — на льоду, люди — у воді. Повстання машин пройшло буденно.`]) };
      return { key, text: pick([`Льодина дістається: ${w}! Площа два метри, вид на мокрих друзів.`, `${w} — останній кожух на льоду! Решта — суп.`, `Перемагає ${w}! Самотньо, холодно, зате сухо.`, `${w} лишається на льоду. Ось що буває, коли не маєш жалю.`]) };
    }
    default:
      return null;
  }
}

// ---------- «Гострий прийом» ----------

const KNIFE_RULES =
  "Кубики біжать столом самі, ви тільки кермуєте й стрибаєте. У кінці стоїть шеф і махає ножем. Блакитну хвилю обходьте, жовту перестрибуйте, під червоною не стрибайте. Відрізало шматок — підберіть, поки його не підібрав хтось голодніший. Добігли — станьте навпроти шефа й лобом у лоб, доки не впаде. Бали за те, що від вас лишиться.";

export function knifeLine(g: KnifePublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: pick(["Гострий прийом! Ви — їжа, він — кухар. Конфлікт очевидний. " + KNIFE_RULES, "Гострий прийом! Сьогодні в меню ви. " + KNIFE_RULES]) };
    case "round": {
      if (!g.live && !g.ring) {
        const t = g.twist && KNIFE_TWISTS[g.twist];
        const last = g.round >= g.rounds ? "Десерт, бали подвійні! " : "";
        return { key: `ready-${g.round}`, text: t ? `${last}${t.title}! ${t.text}.` : `${last || KNIFE_COURSES[g.round - 1] + "! "}${pick(["Поки що ви всі однаково цілі. Насолоджуйтеся.", "Шість граней, нуль мізків. Побігли!", "Дивіться одне на одного: такими рівними ви вже не будете."])}` };
      }
      const n = g.news;
      if (!n || n.kind === "butt") return null;
      const who = name(byId, n.who);
      const key = `news-${g.round}-${n.id}`;
      if (n.kind === "ring") return { key, text: pick([`${who} — перед шефом! Решта, ноги в руки. У кого вони ще є.`, `Фініш! Першим номером до шефа підходить ${who}. Тепер лобом, лобом!`, `Добігли! Тепер стрибайте в лоб. Думати там усе одно нічим.`]) };
      if (n.kind === "crumble") return { key, text: pick([`${who} — панірувальні сухарі.`, `Від гравця ${who} лишилася пам'ять і трохи крихт.`, `${who} тепер муха. Кар'єрне зростання.`, `${who} розсипається. Винесіть віник!`, `Мінус один! ${who} дзижчить і мститься.`]) };
      return {
        key,
        text: pick([
          `Шинк! ${who}, половина тебе вже салат.`,
          `${who} худне найшвидшим способом.`,
          `${who}, хвилю було видно з космосу.`,
          `Рівненько відрізано! ${who} — нарізка вищого ґатунку.`,
          `${who} лишає на столі найкраще. Собі — решту.`,
          `Лишилося ${n.left} відсотків. ${who}, розум був в іншій частині?`,
        ]),
      };
    }
    case "roundEnd": {
      const r = g.result;
      if (!r) return null;
      const key = `end-${g.round}`;
      if (!r.win) return { key, text: pick(["Шеф переміг. Смачного нам, а вам — співчуття.", "Кухня виграла! Вас подадуть холодними, з байдужим виразом обличчя.", "Жоден кубик не дійшов. Зате який вийшов салат!"]) };
      const best = [...g.order].sort((a, b) => r.body[b] - r.body[a])[0];
      const w = name(byId, best);
      const left = r.body[best];
      if (left >= 99) return { key, text: pick([`Шеф лежить, а ${w} без жодної подряпини! Підозріло. Хтось ховався за спинами?`, `${w} — цілісінький кубик! Решта, рівняйтеся. Хоч якимось боком.`]) };
      return { key, text: pick([`Шефа вирубано! Найбільше лишилося в гравця ${w}: ${left} відсотків. На бутерброд вистачить.`, `Нокаут! ${w} зберігає ${left} відсотків себе. Мати б пишалася.`, `Кухар упав, ви теж не дуже стоїте. Найцілішим шматком сьогодні ${w}.`]) };
    }
    default:
      return null;
  }
}

// ---------- «Пінбол по колу» ----------

const PB_MODE_TALK: Record<PbPublic["mode"], string> = {
  mix: "П'ять раундів, і щоразу інше правило.",
  battle: "Голи, бомби й облога. Дружбу залиште в коридорі.",
  coop: "Сьогодні ви команда: три боси й спільні серця.",
  sprint: "Коротка партія на три раунди.",
};

export function pinballLine(g: PbPublic, byId: Names): Line | null {
  const r = g.round;
  if (!r) return null;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: `Пінбол по колу! ${PB_MODE_TALK[g.mode]} Стіл — це пагорб, кульки котяться до ваших луз. Дві кнопки на телефоні — ваші фліпери. Відбивайте кульки до сусідів і ловіть фішки.` };
    case "roundIntro": {
      const twist = r.twist ? ` І сюрприз: ${PB_TWISTS[r.twist].title.toLowerCase()}, ${PB_TWISTS[r.twist].text}.` : "";
      const what = r.rule === "boss" ? `${PB_BOSSES[r.boss].name}! Бийте його своїми кульками.` : `${PB_RULES[r.rule].title}. ${PB_RULE_TALK[r.rule]}`;
      return { key: `round-${r.number}`, text: `${r.final ? "Останній раунд, бали подвійні! " : ""}${what}${twist}` };
    }
    case "play": {
      // Подій багато — озвучуємо лише помітні; голи — кожен третій
      const n = [...g.notes].reverse().find((x) => !["used", "item", "own", "leader", "bossSpit", "heart", "goal"].includes(x.kind) || (x.kind === "goal" && x.id % 3 === 0) || (x.kind === "own" && x.id % 2 === 0) || (x.kind === "heart" && (g.hearts?.left ?? 9) <= 3) || (x.kind === "used" && ["freeze", "swap", "sniper"].includes(x.item ?? "")));
      if (!n) return null;
      const key = `note-${r.number}-${n.id}`;
      const who = name(byId, n.who);
      const whom = name(byId, n.whom ?? null);
      switch (n.kind) {
        case "goal":
          return { key, text: pick([`${who} забиває! ${whom}, фліпери — це ті дві штуки.`, `Гол! ${whom} проводжає кульку поглядом.`, `${who} — є! ${whom}, твоя луза працює як прохідний двір.`, `Кулька від гравця ${who} вдома. Дім — це ${whom}.`]) };
        case "own":
          return { key, text: pick([`${who} забиває собі. Сміливе рішення.`, `Автогол! ${who} грає проти всіх, зокрема проти себе.`, `${who}, інша луза. Будь-яка інша.`]) };
        case "streak":
          return { key, text: pick([`${who} не спиняється! Може, хтось уже щось зробить?`, `Знову ${who}! Решта, ви ще тут?`]) };
        case "boom":
          return { key, text: n.who ? pick([`Бабах! ${who} передає вітання, ${whom} приймає.`, `Подарунок доставлено. ${whom}, розпишіться.`]) : pick([`Бабах! ${whom} обіймає бомбу до останнього.`, `${whom} і бомба: коротка історія кохання.`]) };
        case "wall":
          return { key, text: pick([`Мур упав! ${whom} тепер живе у відкритому плануванні.`, `${who} зносить останню цеглину. ${whom}, ремонт?`]) };
        case "used":
          return { key, text: n.item === "freeze" ? pick([`${whom} у льоду! Попереду бути холодно.`, `Лід для лідера! ${whom}, грійся.`]) : n.item === "swap" ? pick(["Плутанина! Ліва тепер права, вибачайте.", `${who} міняє всім кнопки. Ось і вся дружба.`]) : `${who} цілиться. Комусь зараз буде гол.` };
        case "tilt":
          return { key, text: pick([`TILT! ${who} трусить стіл, як автомат із застряглим батончиком.`, `Тілт! Хтось тут забагато нервує: ${who}.`]) };
        case "heart":
          return { key, text: g.hearts!.left > 0 ? pick([`Лишилось сердець: ${g.hearts!.left}. Зберіться!`, `Ще трохи — і все. Сердець: ${g.hearts!.left}.`]) : "Серця скінчились…" };
        case "frenzy":
          return { key, text: "Гарячий фініш! Ще кульок на стіл!" };
        case "bossDown":
          return { key, text: `${PB_BOSSES[r.boss].name} переможено! Останній удар: ${who}.` };
        default:
          return null;
      }
    }
    case "roundEnd": {
      const res = g.result;
      if (!res) return null;
      const key = `end-${r.number}`;
      if (g.mode === "coop") return { key, text: res.won ? pick(["Боса здолано! Іноді ви таки команда.", "Є! Хто б міг подумати, разом виходить."]) : g.hearts!.left > 0 ? "Бос тікає живий і задоволений." : "Серця скінчились. Боси святкують, ви — ні." };
      const top = res.rows.filter((x) => x.place === 1);
      const last = res.rows[res.rows.length - 1];
      if (top.length > 1) return { key, text: "Нічия на вершині! Ніхто не хоче поступатись." };
      return { key, text: pick([`Раунд забирає ${name(byId, top[0].id)}! А ${name(byId, last.id)} тримає стіл знизу, щоб не впав.`, `Перше місце: ${name(byId, top[0].id)}. ${name(byId, last.id)}, головне — участь. Так кажуть ті, хто програє.`, `${name(byId, top[0].id)} — на вершині пагорба!`]) };
    }
    default:
      return null;
  }
}

const PB_RULE_TALK: Record<PbRule, string> = {
  goals: "Забивайте свої кульки в чужі лузи й не пропускайте у своїй.",
  paint: "Ваша кулька фарбує стіл. У кого більше фарби, той і виграє.",
  coins: "Збирайте монети своєю кулькою. А гол краде монети в сусіда.",
  bomb: "Бомба ось-ось вибухне. Відбийте її до когось іншого.",
  siege: "Ламайте чужі мури й бережіть свій.",
  boss: "",
};

// ---------- «Руки-гаки» ----------

export function hooksLine(g: HkPublic, byId: Names): Line | null {
  const o = hkOrder(g.order);
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: pick([
          "Вітаю в бригаді «Руки-гаки»! У кожного одна рука, і та на тросі. Веди джойстиком, тримай «Хапай». Важке беріть гуртом — самотужки максимум зламаєш настрій.",
          "Бригада «Руки-гаки», підйом! Замовники нас уже ненавидять, хоч ми ще не почали. Джойстик водить руку, кнопка хапає. Важке — тільки разом.",
        ]),
      };
    case "brief": {
      if (!o) return null;
      const last = g.round === g.rounds - 1 && g.rounds > 1;
      const twist = g.twist ? ` І ще новина: ${HK_TWISTS[g.twist].title.toLowerCase()}. ${HK_TWISTS[g.twist].text}.` : "";
      return { key: `brief-${g.round}`, text: `${last ? "Останнє замовлення, бали подвійні! " : ""}${o.title}. ${o.text}${twist}` };
    }
    case "work": {
      const n = g.note;
      if (!n) return { key: `work-${g.round}`, text: pick(["Хапай!", "До роботи, гаки!", "Час пішов. Замовник дивиться.", "Поїхали! Страховки немає."]) };
      const who = name(byId, n.who);
      const key = `note-${g.round}-${n.id}`;
      switch (n.kind) {
        case "idle":
          return who ? { key, text: pick([`${who}, рука просто висить. Це декор?`, `Помічаю, що ${who} керує процесом. Мовчки. Здалеку. Без користі.`, `${who}, за споглядання не платять.`, `Агов, ${who}! Рука затерпла чи совість?`]) } : null;
        case "drops":
          return who ? { key, text: pick([`${who}, у тебе в роду були гравітаційні хвилі?`, `Знову на підлогу! ${who}, це річ, а не гаряча картопля.`, `${who} упускає все, крім нагоди щось упустити.`, `${who}, руки не з того місця, але хоч на тросі.`]) } : null;
        case "tug":
          return { key, text: pick(["Ви тягнете в різні боки. Як сімейна рада, тільки з меблями.", "Домовтеся, куди несемо! Річ зараз подасть на розлучення.", "Лебідь, рак і щука передають вітання.", "Тягнути треба в один бік. В ОДИН!"]) };
        case "heavy":
          return who ? { key, text: pick([`${who} тягне це самотужки. Героїчно. Марно.`, `Допоможіть! ${who} зараз порве пуп, а він на балансі бригади.`, `${who}, воно важче за твоє самолюбство. Клич інших!`]) } : null;
        case "half":
          return { key, text: pick(["Половину часу згаяно. З користю чи без — самі знаєте.", "Пів часу минуло! Замовник почав гризти квитанцію.", "Екватор! Прискорюйтеся, або кажіть, що так і було."]) };
        default:
          return null;
      }
    }
    case "result": {
      const r = g.result;
      if (!r) return null;
      const who = name(byId, r.best);
      const best = who ? pick([` Золотий гак — ${who}!`, ` Найкорисніша рука — ${who}.`, ` На собі все тягне ${who}.`]) : "";
      const text = r.ok
        ? r.stars === 3
          ? pick(["Три зірки! Це точно та сама бригада?", "Блискавично! Замовник навіть злякатися не встиг.", "Ідеально. Підозріло ідеально."])
          : r.stars === 2
            ? pick(["Готово! Дві зірки, третю хтось упустив.", "Прийнято! Не шедевр, але не соромно.", "Зроблено! Замовник киває. Повільно."])
            : pick(["Встигли на останній секунді! Одна зірка — з жалю.", "Фух. Формально — виконано.", "Одна зірка. Зате ваша."])
        : r.progress >= 0.7
          ? pick(["Ще б трохи! Але «майже» в кошторис не впишеш.", "Так близько, що аж боляче дивитися."])
          : r.progress >= 0.3
            ? pick(["Зроблено частину. Решту зробить страхова.", "Половинчасто, як ремонт у родичів."])
            : pick(["Провал. Зате який!", "Замовник плаче. Не від щастя.", "Руки-гаки — це ж мала бути метафора!"]);
      return { key: `result-${g.round}`, text: text + best };
    }
    case "over": {
      const stars = g.history.reduce((n, r) => n + r.stars, 0);
      const q = stars / (g.rounds * 3);
      return { key: "over", text: `Зміну закрито! Зірок: ${stars} з ${g.rounds * 3}. ${q >= 0.7 ? "Вас рекомендують друзям." : q >= 0.35 ? "Вас рекомендують ворогам." : "Вас рекомендують оминати."}` };
    }
    default:
      return null;
  }
}

// ---------- «Крути-верти» ----------

export function wheelLine(g: WheelPublic, byId: Names): Line | null {
  const r = g.round;
  const who = name(byId, g.turn);
  const k = `${r?.number ?? 0}-${g.wheel.spin}`;
  const l = g.last;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Крути-верти! На телефоні біжать сектори: спиніть їх біля потрібного, і барабан стане там або поруч. Нажите ховайте в сейф, бо банкрут не дрімає. А поки крутить хтось інший — готуйте свою літеру: чужий промах віддасть вам хід. Наприкінці — супергра для всіх!",
      };
    case "roundIntro":
      if (!r) return null;
      return {
        key: `round-${r.number}`,
        text: `${r.mult > 1 ? "Третій раунд! Усі ставки вдвічі." : `Раунд ${r.number}.`} Тема — ${r.category.toLowerCase()}. ${r.clue !== null ? `${r.clue}.` : `Загадки не буде, лише клітинки.${r.gift ? ` Дарую вам літеру ${r.gift}.` : ""}`}`,
      };
    case "spin":
      return { key: `spin-${k}-${g.turn}`, text: pick([`${who}, крути барабан!`, `Крутить ${who}.`, `${who}, твій хід.`]) };
    case "letter":
    case "lantern": {
      const s = g.wheel.sector !== null ? WHEEL_SECTORS[g.wheel.sector] : null;
      if (!s) return null;
      if (s.kind === "points") return { key: `land-${k}`, text: `${(s.value ?? 0) * (r?.mult ?? 1)}! Літеру!` };
      if (s.kind === "jackpot") return { key: `land-${k}`, text: `Джекпот! На кону ${g.jackpot}. Одна правильна літера — і все твоє.` };
      return { key: `land-${k}`, text: `${s.title}! ${s.text.replace(/\s*\(.*\)/, "")}.` };
    }
    case "box":
      return { key: `box-${k}`, text: `Скринька! ${who}, бери ${g.box?.offer} очок або відкривай. Зал, радьте!` };
    case "rush":
      return { key: `rush-${k}`, text: "Гуртом! Усі називають по літері на телефонах." };
    case "twist":
      return { key: "twist", text: "Супергра! Одне слово на всіх. Клітинки відкриваються самі, а відповідають усі одразу. Що раніше, то дорожче. Помилка — кілька секунд мовчання." };
    case "super": {
      const first = g.super?.solved[0];
      if (first) return { key: "super-first", text: `${name(byId, first.id)} вже знає! Решта — не спіть!` };
      return { key: "super", text: r?.clue ? `${r.clue}.` : `Тема — ${r?.category.toLowerCase()}. Поїхали!` };
    }
    case "superEnd":
      return { key: "super-end", text: `Слово — ${g.answer?.toLowerCase()}! ${g.winner ? `Найшвидше — ${name(byId, g.winner)}!` : "Цього разу слово перемогло всіх."}` };
    case "event": {
      if (l?.kind === "box") return { key: `box-res-${k}`, text: l.text };
      if (!l || l.kind !== "sector") return null;
      const s = WHEEL_SECTORS[l.sector];
      return { key: `ev-${k}`, text: `${s.title}! ${l.text}` };
    }
    case "task": {
      const t = g.task;
      if (!t) return null;
      return { key: `task-${k}`, text: `${t.kind === "sport" ? "Фізкульт-привіт" : "Артист"}! ${name(byId, t.by)}: ${t.text}` };
    }
    case "solve":
      return { key: `solve-${k}`, text: `${who} називає слово цілком! Ризиковано.` };
    case "result": {
      if (!l) return null;
      const key = `res-${k}-${l.kind}`;
      if (l.kind === "letter") {
        if (!l.letter) return { key, text: "Час вийшов! Хід переходить далі." };
        if (!l.count) return { key, text: pick([`Літери ${l.letter} немає.`, `${l.letter}? Мимо!`]) };
        if (l.jackpot) return { key, text: `Є літера ${l.letter}! Джекпот зірвано: плюс ${l.gained}!` };
        return { key, text: `Є літера ${l.letter}${l.count > 1 ? `, аж ${l.count} рази` : ""}! Плюс ${l.gained}.` };
      }
      if (l.kind === "safe") return { key, text: pick([`${l.amount} — у сейф. Обережність теж талант.`, `Клац! ${l.amount} під замком.`]) };
      if (l.kind === "steal") return { key, text: pick([`${name(byId, l.by)} перехоплює хід! Літера ${l.letter} — є!`, `А ось ${name(byId, l.by)} знає: ${l.letter}! Хід перехоплено.`]) };
      if (l.kind === "rush") {
        const hits = [...new Set(l.picks.filter((p) => p.count).map((p) => p.letter))];
        return { key, text: hits.length ? `Гуртом відкрито: ${hits.join(", ")}!` : "Стільки голів — і всі повз. Красиво." };
      }
      if (l.kind === "lantern") return { key, text: `Ліхтарик відкриває літеру ${l.letter}.` };
      if (l.kind === "solve") return { key, text: l.ok ? "Правильно! Слово розгадано!" : l.text ? "Ні! Усе, що не в сейфі, летить у джекпот." : "Час вийшов!" };
      if (l.kind === "task") return { key, text: l.ok ? "Зараховано! Крути ще раз." : "Халтура! Мінус очки, хід далі." };
      return null;
    }
    case "roundEnd":
      return g.answer ? { key: `rend-${r?.number}`, text: `Слово — ${g.answer.toLowerCase()}! Раунд виграє ${name(byId, g.winner)}.${g.pocketResults.some((p) => p.ok) ? ` А в кишені правильне слово ховали: ${list(byId, g.pocketResults.filter((p) => p.ok).map((p) => p.id))}!` : ""}` } : null;
    case "scores":
      return { key: `scores-${r?.number}`, text: "Рахунок після раунду." };
    default:
      return null;
  }
}

// ---------- «Хто я?» ----------

/** Скільки питань: «1 питання», «3 питання», «7 питань» */
export function questionsWord(n: number) {
  return `${n} ${agree(n, "питання", "питання", "питань", "питання")}`;
}

const WHO_REPEAT = [
  "Це питання вже було. Пам'ять як у золотої рибки.",
  "Повтор! Відповідь від цього не зміниться, обіцяю.",
  "Те саме питання вдруге. Сподіваєшся, зал передумає?",
];
const WHO_NO_STREAK = [
  "Третє «ні» поспіль. Впевнено рухаємося в нікуди.",
  "Знову «ні». Ти питаєш, як сапер без карти.",
  "Ще одне «ні». Колекція росте.",
];
const WHO_SPLIT = [
  "Зал не може домовитись. Тепер ніхто нічого не знає.",
  "Половина каже так, половина — ні. Демократія в дії.",
];
const WHO_UNKNOWN = ["Зал знизує плечима. Питання з підступом.", "Ніхто не знає. Навіть персонаж не знає."];
const WHO_WRONG = [
  "Ні! Тепла думка, холодна відповідь.",
  "Мимо! Але сміливо.",
  "Ні. Зал ледь стримує сміх.",
  "Не вгадано. Мінус питання, плюс сором.",
];
const WHO_TIMEOUT = ["Мовчання — теж відповідь. Але не та. Питання згоріло.", "Час іде, а питання нема. Мінус одне."];
const WHO_LAST = ["Лишилося два питання. Час думати, а не питати.", "Два питання до кінця. Без паніки. Ну, трохи паніки можна."];

export function whoamiLine(g: WhoamiPublic, byId: Names): Line | null {
  const who = name(byId, g.guesser);
  const last = g.log[g.log.length - 1];
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          g.mode === "friends"
            ? "Хто я! Спершу кожен загадає персонажа для сусіда. Потім по черзі сідаємо в крісло: усі знають, хто ти, крім тебе. Питання — лише такі, де відповідь «так» або «ні»."
            : `Хто я! По черзі сідаємо в крісло: усі бачать на телефонах, хто ти, а ти — ні. Питай так, щоб відповідь була «так» або «ні». ${g.mode === "things" ? "Сьогодні ви — звірі й речі." : "Сьогодні ви — знаменитості й герої."}`,
      };
    case "write":
      return { key: "write", text: "Загадуйте персонажа для сусіда. Хоч Шевченка, хоч сусідку з п'ятого поверху. Головне — щоб можна було вгадати." };
    case "turnIntro": {
      const twist = g.twist ? ` Фішечка: ${g.twist.title}. ${g.twist.text}.` : "";
      return { key: `turn-${g.turn}`, text: `${who} у кріслі! Решта — дивіться на телефони, хто це. Тсс.${twist}` };
    }
    case "answer":
      return g.current ? { key: `q-${g.turn}-${g.log.length}`, text: `${who} питає: ${g.current.text}` } : null;
    case "answered": {
      if (!last || last.type !== "q") return null;
      const key = `a-${g.turn}-${g.log.length}`;
      if (last.repeat) return { key, text: `${WHO_VERDICT_TEXT[last.verdict]}. ${pick(WHO_REPEAT)}` };
      if (last.verdict === "split") return { key, text: pick(WHO_SPLIT) };
      if (last.verdict === "unknown") return { key, text: pick(WHO_UNKNOWN) };
      const qs = g.log.filter((l) => l.type === "q");
      const streak = qs.slice(-3);
      if (last.verdict === "no" && streak.length === 3 && streak.every((l) => l.type === "q" && l.verdict === "no")) return { key, text: `Ні. ${pick(WHO_NO_STREAK)}` };
      if (g.questionsLeft === 2) return { key, text: `${WHO_VERDICT_TEXT[last.verdict]}. ${pick(WHO_LAST)}` };
      return { key, text: `${WHO_VERDICT_TEXT[last.verdict]}!` };
    }
    case "ask": {
      if (!last) return null;
      const key = `e-${g.turn}-${g.log.length}`;
      if (last.type === "guess" && !last.ok) return { key, text: `${last.text}? ${pick(WHO_WRONG)}` };
      if (last.type === "hint") return { key, text: `Підказка: ${last.text}. Мінус сто п'ятдесят балів, плюс трохи надії.` };
      if (last.type === "timeout") return { key, text: pick(WHO_TIMEOUT) };
      if (last.type === "accuse")
        return { key, text: last.ok ? `Брехуна викрито! ${name(byId, last.target)}, тепер тобі ніхто не повірить.` : `Мимо! ${name(byId, last.target)} — чесна душа. Брехун ховається далі.` };
      return null;
    }
    case "judge":
      return g.judge ? { key: `j-${g.turn}`, text: `${who} каже: ${g.judge.guess}. Зал, зараховуємо?` } : null;
    case "reveal": {
      const r = g.reveal;
      if (!r) return null;
      const key = `r-${g.turn}`;
      const liar = r.liar ? ` Брехун цього ходу — ${name(byId, r.liar)}${r.liarCaught ? ". Брехуна викрили" : ". Брехуна ніхто не помітив"}.` : "";
      if (r.skipped) return { key, text: `${who} не на зв'язку. Пропускаємо хід.` };
      if (r.ok && r.questions <= 3) return { key, text: `Телепатія! ${who} — це ${r.name}. Вгадано за ${questionsWord(r.questions)}!${liar}` };
      if (r.ok) return { key, text: `Так! ${who} — це ${r.name}. Знадобилося ${questionsWord(r.questions)}.${liar}` };
      if (r.gaveUp) return { key, text: `Здача! Біла прапорка над кріслом. Відповідь — ${r.name}.${liar}` };
      return { key, text: `Не вгадано! Відповідь — ${r.name}. Зал у шоці, крісло в сльозах.${liar}` };
    }
    case "scores":
      return { key: "scores", text: "Усі побували в кріслі. Рахунок!" };
    case "final":
      return { key: "final", text: "Тепер ви знаєте, хто ви. Хоча б на цей вечір." };
    default:
      return null;
  }
}

// ---------- «Пиріг із сюрпризом» ----------

/** «1 шматок», «3 шматки», «7 шматків» */
export function slicesWord(n: number) {
  return `${n} ${agree(n, "шматок", "шматки", "шматків", "шматка")}`;
}
/** «1 петарда», «3 петарди», «7 петард» */
export function crackersWord(n: number) {
  return `${n} ${agree(n, "петарда", "петарди", "петард", "петарди")}`;
}

const PIE_TURN_RISKY = [
  "{n}, пиріг цокає. Чи це серце?",
  "{n}, смачного. Можливо, востаннє.",
  "{n}, шанси погані, апетит чудовий.",
  "{n}, відкушуй. Ми відійдемо на два метри.",
  "{n}, у цьому пирозі петард більше, ніж здорового глузду за столом.",
];
const PIE_BOOM = [
  "Бабах! {n} тепер на стелі.",
  "Бах! {n} вибуває. Десерт переміг.",
  "Вибух! Від кухаря лишився ковпак, від репутації — нічого. {n} вибуває.",
  "Бабах! {n}, це був не ізюм.",
  "Бах! {n} тепер привид. Зате без калорій.",
  "Вибух! {n}, стоматолог уже в дорозі.",
  "Бабах! {n} зустрічає десерт обличчям. Десерт сильніший.",
  "Бах! Кухню доведеться білити наново. Рахунок отримує {n}.",
];
const PIE_FIRST = [
  "Перша жертва пирога! {n}, це навіть не рекорд, це діагноз.",
  "Бабах! {n} вибуває раніше за всіх. Привиди кухні вітають.",
  "Бах! {n}, вечеря тривала менше, ніж реклама.",
];
const PIE_DEFUSE = [
  "Петарда! Але вогнегасник напоготові. {n}, ховай її назад. І не посміхайся так.",
  "Пш-ш-ш! {n} у піні, зате з бровами. Куди ховаємо петарду?",
  "Петарда не бахнула. {n}, підклади її комусь, кого любиш.",
  "Врятувала піна, а не розум. {n}, ховай петарду.",
];
const PIE_MORE = [
  "{n} бере добавку! Нахабство, друге щастя.",
  "Ще шматочок — і знову пронесло. {n}, зупинись, поки живий пиріг.",
  "{n} їсть, наче петард не існує. Поважаю.",
  "Добавка зайшла! Шлунок каже дякую, здоровий глузд мовчить.",
];
const PIE_PASS = [
  "{n} передає тарілку. {t}, приємного апетиту за двох.",
  "Боягузтво, загорнуте в чемність. {t}, їж за двох.",
  "{n} раптом на дієті. {t}, твоя черга страждати.",
];
const PIE_STEAL = ["{n} цупить карту. {t}, перевір кишені.", "Крадіжка за столом! {t}, мінус карта, плюс образа.", "{n} має довгі руки. {t} має на карту менше."];
const PIE_SHUFFLE = ["Пиріг крутиться! Тепер ніхто нічого не знає. Як завжди.", "Перемішано. Усі таємниці — в крихти.", "{n} крутить пиріг. План був хитрий, поки він був."];
const PIE_PEEK = ["{n} підглядає в пиріг. Дивіться на обличчя, воно все скаже.", "{n} знає, що далі. Питання — чи скаже правду.", "{n} підглядає. Негарно, але корисно."];
const PIE_PEPPER = ["Перчинка! {t}, рот горить, карти забудь.", "{t}, це не чай, це перець. Свій хід — без карт."];
const PIE_SPOON = ["{n} лізе ложкою з іншого боку. Наче там безпечніше.", "Ложка! {n} їсть пиріг з кінця. Манери лишилися вдома."];
const PIE_NOPE = ["Відмовка! Не сьогодні.", "Відмовка! {n}, план гарний, але ні.", "Скасовано! {n} робить вигляд, що так і треба."];
const PIE_UNNOPE = ["Відмовка на відмовку! Карта все-таки діє.", "Скасування скасовано. Юристи аплодують."];
const PIE_CHERRY = ["Вишенька! Плюс сто п'ятдесят.", "Вишенька! Комусь сьогодні щастить без жодних заслуг."];
const PIE_HUNGRY = ["{n}, тобі їсти кілька шматків поспіль. Друзі, які ж добрі друзі.", "{n}, тарілка повна. Дякуй сусідам."];

/** Як pick, але двічі поспіль того самого не скаже: у цій грі події часто повторюються */
const lastSaid = new Map<string[], string>();
function fresh(lines: string[]) {
  // Єдину репліку доводиться повторювати
  const line = lines.length > 1 ? pick(lines.filter((l) => l !== lastSaid.get(lines))) : lines[0];
  lastSaid.set(lines, line);
  return line;
}

const fill = (line: string, n: string, t = "") => line.replaceAll("{n}", n).replaceAll("{t}", t);

export function pieLine(g: PiePublic, byId: Names): Line | null {
  const who = name(byId, g.current);
  const b = g.bite;
  const risk = g.crackers / Math.max(1, g.left);
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Пиріг із сюрпризом! По черзі відкушуємо шматок. У пирозі запечені петарди: попалася без вогнегасника — вибуваєш. Карти на телефоні допоможуть схитрувати. Останній за столом перемагає.",
      };
    case "deal":
      return {
        key: `deal-${g.round}`,
        text: g.round > 1 ? `Другий пиріг! Привиди повертаються за стіл. ${crackersWord(g.crackers)} на ${slicesWord(g.left)}.` : `Пиріг на столі: ${slicesWord(g.left)}, з них ${crackersWord(g.crackers)}. Починає ${who}.`,
      };
    case "turn": {
      const last = g.log[g.log.length - 1];
      if (last?.type === "boo") return { key: `boo-${g.round}-${last.by}`, text: `Бу! Привид ${name(byId, last.by)} лякає. ${who}, у тебе п'ять секунд!` };
      const key = `turn-${g.round}-${b?.n ?? 0}-${g.current}-${g.left}-${g.out.length}`;
      if (g.eatsLeft > 1 && last?.type === "card" && last.card === "pass") return { key, text: fill(fresh(PIE_HUNGRY), who) };
      if (last?.type === "card" && last.by === g.current) return null;
      // Лякаємо через раз: про високий ризик і так видно з екрана
      if (risk >= 0.3 && Math.random() < 0.5) return { key, text: fill(fresh(PIE_TURN_RISKY), who) };
      return { key, text: pick([`${who}, твій шматок.`, `Їсть ${who}.`, `${who}, смачного.`]) };
    }
    case "act": {
      const p = g.play;
      if (!p) return null;
      const n = name(byId, p.by);
      const t = name(byId, p.target);
      const key = `act-${g.round}-${p.by}-${p.card}-${g.timer?.endsAt}`;
      if (p.nopes.length % 2) return { key, text: fill(fresh(PIE_NOPE), n) };
      if (p.nopes.length) return { key, text: fresh(PIE_UNNOPE) };
      const lines = { pass: PIE_PASS, steal: PIE_STEAL, shuffle: PIE_SHUFFLE, peek: PIE_PEEK, pepper: PIE_PEPPER, spoon: PIE_SPOON, nope: null, ext: null }[p.card];
      return lines && { key, text: fill(fresh(lines), n, t) };
    }
    case "slice":
      if (g.more > 0 && b) return { key: `more-${b.n}`, text: fill(fresh(PIE_MORE), name(byId, b.by)) };
      return b?.what === "cherry" ? { key: `cherry-${b.n}`, text: fresh(PIE_CHERRY) } : null;
    case "defuse":
      return b && { key: `defuse-${b.n}`, text: fill(fresh(PIE_DEFUSE), name(byId, b.by)) };
    case "boom":
      return b && { key: `boom-${b.n}`, text: fill(fresh(g.out.length === 1 && g.order.length > 2 ? PIE_FIRST : PIE_BOOM), name(byId, b.by)) };
    case "roundEnd":
      return { key: `round-end-${g.round}`, text: g.winner ? `За столом лишається ${name(byId, g.winner)}! Пиріг переможено.` : "Пиріг скінчився раніше за гравців. Нічия, і всі ситі." };
    case "final":
      return { key: "final", text: "Кухня в руїнах, але було смачно." };
    default:
      return null;
  }
}

// ---------- «Кран-машина» ----------

const CLAW_RULES = "Стійте тихо: нерухому іграшку не відрізнити. Збирайте гвинтики, щоб відчинити дверцята. Клешня вхопила — тисніть кнопку щосили. А хто вже в лотку, той показує пальцем на решту.";

export function clawLine(g: ClawPublic, byId: Names): Line | null {
  const op = name(byId, g.op);
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: pick([
          "Кран-машина! Ви — плюшеві, клешня — ні. Друг — це той, хто стоїть ближче до клешні. " + CLAW_RULES,
          "Кран-машина! Нарешті гра, де від вас вимагають бути м'якою іграшкою без жодної думки. " + CLAW_RULES,
        ]),
      };
    case "hide": {
      const t = g.twist && CLAW_TWISTS[g.twist];
      const who = pick([`За клешнею — ${op}.`, `Жетони отримує ${op}. Руки з кишень, очі від екрана.`, `${op} бере клешню. Тримайтеся за синтепон.`]);
      return { key: `hide-${g.round}`, text: t ? `${who} ${t.title}! ${t.text}.` : `${who} Решта — ховайтеся!` };
    }
    case "round": {
      const e = g.log[g.log.length - 1];
      if (!e) return null;
      const key = `claw-${g.round}-${e.id}`;
      const who = name(byId, e.who);
      const look = e.look === undefined ? "" : CLAW_LOOKS[e.look].name;
      switch (e.kind) {
        case "catch": {
          const by = name(byId, e.by);
          if (by) return { key, text: pick([`У лотку ${who}! Палець показує ${by}. Дружба — це святе, але не сьогодні.`, `${who} їде в лоток. Дякуємо інформатору: ${by}.`]) };
          return {
            key,
            text: pick([
              `Це не просто ${look}, це ${who}! У лоток.`,
              `${who} — тепер чийсь приз. Утішний.`,
              `Спіймано: ${who}. Акторська гра — на два з мінусом.`,
              `${who} у лотку. Синтепон не допоміг.`,
              `Є! ${who}. Хто так ховається, той так і живе.`,
            ]),
          };
        }
        case "decoy":
          if ((e.n ?? 0) >= 3) return { key, text: pick([`Невдач поспіль: ${e.n}. ${op}, автомат уже вважає тебе спонсором.`, `Знову мимо живих. ${op}, у магазині ця іграшка коштує дешевше.`]) };
          return { key, text: pick([`Вітаємо, це звичайна іграшка: ${look}. На полицю, до решти помилок.`, `Плюшевий доказ, що ${op} нікого не бачить.`, `Ні, це справді просто ${look}. Живі сміються.`]) };
        case "empty":
          if ((e.n ?? 0) < 2) return null;
          return { key, text: pick(["Клешня хапає повітря. Воно теж нічого не підозрює.", `Порожньо. ${op}, жетони не гумові.`, "Мимо! Так виглядає більшість інвестицій."]) };
        case "bear":
          return { key, text: pick(["Ведмідь заважкий! Але шов уже тріщить.", "Підняли ведмедя — а там чиїсь перелякані очі.", "Ведмідь падає назад. Синтепон усюди, гідності ніде."]) };
        case "bearGone":
          return { key, text: pick(["Ведмедя винесено! Хтось щойно втратив житло.", "Мінус ведмідь. Мінус схованка. Плюс паніка."]) };
        case "free":
          return { key, text: pick([`Вислизає! ${capital(look)} знову в грі.`, "Клешня розтискається! Борсання — це теж спорт.", `Не втримали! ${op}, усі ці автомати однакові, правда?`]) };
        case "door":
          return { key, text: pick(["Дверцята відпали! Місць менше, ніж друзів. Біжіть!", "Є вихід! Пролізе лише половина. Лікті дозволено."]) };
        case "shut":
          return { key, text: pick(["Дверцята заклинило. Хто не проліз — той експонат.", "Усе, вихід закрито. Решті — далі вдавати синтепон."]) };
        case "escape":
          return { key, text: pick([`${who} на волі! Ні мемо, ні дякую.`, `Утеча! ${who} вже по той бік скла й гидко всміхається.`]) };
        case "bang":
          return { key, text: e.n ? pick([`Гуп! І хтось пискнув. Чуєш, ${op}?`, "Гуп! Пищалка в животі — найгірший друг.", "Удар — і чийсь писк. Нерви не плюшеві."]) : pick(["Гуп! Тиша. Тут сидять професіонали.", `Гуп! Нікого. ${op}, тепер ще й рука болить.`]) };
        case "coins":
          return { key, text: pick([`Жетони скінчилися! ${op}, далі лише кредит.`, "Нема жетонів — нема клешні. Іграшки видихають."]) };
      }
      return null;
    }
    case "roundEnd": {
      const r = g.result;
      if (!r) return null;
      const key = `claw-end-${g.round}`;
      if (!r.caught.length) return { key, text: pick([`Нуль живих іграшок. ${op}, у клешні й то більше чуття.`, `Нікого! ${op} щойно годує автомат задарма.`]) };
      if (!r.stayed.length && !r.escaped.length) return { key, text: pick([`Автомат порожній! ${op} — жах усіх плюшевих.`, `Усіх до одного! ${op}, таким людям не дають тримати хом'яків.`]) };
      if (r.stayed.length) return { key, text: pick([`А ось хто весь час стояв під носом: ${list(byId, r.stayed)}.`, `Сюрприз! Весь цей час тут стоять: ${list(byId, r.stayed)}.`]) };
      return { key, text: pick([`Раунд скінчено. На волі: ${list(byId, r.escaped)}.`, `Решта вже на вулиці: ${list(byId, r.escaped)}. Доганяти нічим.`]) };
    }
    default:
      return null;
  }
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- «Де це?» ----------

const kmWord = (n: number) => {
  const d = n % 100;
  return d > 10 && d < 15 ? "кілометрів" : n % 10 === 1 ? "кілометр" : n % 10 > 1 && n % 10 < 5 ? "кілометри" : "кілометрів";
};
/** Відстань для голосу: кругла й словом */
function sayKm(km: number) {
  if (km < 1) return `${Math.max(10, Math.round(km * 100) * 10)} метрів`;
  const step = km > 1000 ? 100 : km > 100 ? 10 : 1;
  const n = Math.round(km / step) * step;
  return `${n} ${kmWord(n)}`;
}
const WHERE_ASK = {
  photo: ["Де це?", "Дивимось на фото. Де це?", "Нова зупинка. Без підписів, без сорому.", "Впізнаєте? Ні? Чудово, ставте мітку.", "Мапа в руках. Географія — в минулому."],
  note: ["Прийшла листівка. Зворотної адреси немає.", "Листівка від когось, хто забув підписати місце.", "Читаємо уважно: тут усе, крім назви."],
  shape: ["Обрис. Без назви, без столиці, без жалю.", "Ось контур. Покажіть, де він живе.", "Знайдіть цю пляму на мапі."],
};
const WHERE_BULL = ["{n} — {km} від цілі. Це вже не гра, це прописка.", "{n}, {km}! Хтось тут був або хтось підглядає.", "Яблучко! {n} і {km}. Решта — вчіться.", "{n}: {km}. Навігатор нервово курить."];
const WHERE_NEAR = ["Найближче — {n}: {km}. Можна пишатися.", "{n} бере раунд. {km} — і ніякої магії.", "Перше місце — {n}. {km} від правди."];
const WHERE_MEH = ["Найближче — {n}, і це {km}. Уявіть тепер решту.", "Перемагає {n}: {km}. Серед сліпих і компас — король.", "{km} — і це був найкращий результат. {n}, вітаю, мабуть."];
const WHERE_LAST = ["{n} — {km} повз. Та сама планета, і на тому дякую.", "{n}: {km}. За такий промах повертають гроші за квиток.", "А {n} у нас за {km}. Перекажіть, що літак уже полетів.", "{n}, {km}. Глобус просить більше його не чіпати.", "{n} промахується на {km}. Уроки географії передають вітання."];
const WHERE_LAND = ["{n} ставить мітку: {p}. Сміливо. Неправильно, але сміливо.", "{n} обирає: {p}. Там дуже здивувалися.", "{p}. Саме туди поїде {n}, а ми — в інший бік."];
const WHERE_SEA = ["{n} ставить мітку просто у воду. Рибам дуже приємно.", "{n} відправляє мітку на дно. Там теж гарно.", "{n} шукає вулицю посеред моря. Удачі з паркуванням."];
const WHERE_FOOLED = ["Гід — {n}! І дехто повірив. Заблукало: {c}.", "{n} водить екскурсії в нікуди. Жертв: {c}.", "Дякуємо гіду: {n}. Туристів загублено: {c}."];

const WHERE_RULES = "Мітка до підказки — бонус. Ва-банк подвоює бали, але раз за гру.";

export function whereLine(g: WherePublic, byId: Names, truth: boolean): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          g.mode === "city"
            ? "Де це? Сьогодні — ваше місто. Додайте фото знайомих місць і покажіть на мапі, де це. Решта вгадує, а автор отримує бали, якщо впізнали. З'ясуємо, хто тут живе, а хто тільки спить."
            : pick(["Де це? Фото на екрані, мапа в телефоні, назв немає. Найближча мітка забирає найбільше. " + WHERE_RULES, "Де це? Гра, після якої хтось поверне атестат. Показую місце — ставте мітку на німій мапі. " + WHERE_RULES]),
      };
    case "collect":
      return { key: "collect", text: "Діставайте фото. Двір, кав'ярня, та сама зупинка. Без людей, які потім подзвонять адвокату." };
    case "twist": {
      const t = g.twist && WHERE_TWISTS[g.twist];
      return t && { key: `twist-${g.round}`, text: `${t.title}! ${t.text}.` };
    }
    case "guess": {
      if (g.hint) return { key: `hint-${g.round}`, text: `Підказка для тих, хто пливе. ${g.hint}.` };
      const key = `where-${g.round}`;
      if (g.task?.kind === "note") return { key, text: `${fresh(WHERE_ASK.note)} ${g.task.text}` };
      if (g.fallback && g.round === 1) return { key, text: "Фото замало, тож їдемо Україною. Де це?" };
      return { key, text: fresh(WHERE_ASK[g.task?.kind ?? "photo"]) };
    }
    case "reveal": {
      const r = g.reveal;
      if (!r || !truth) return null;
      const key = `where-end-${g.round}`;
      const what = `${r.name}!`;
      if (!r.marks.length) return { key, text: `${what} Жодної мітки. Сьогодні подорожуємо подумки.` };
      const say = (lines: string[], m: { id: string; km: number }, p = "") => fresh(lines).replaceAll("{n}", name(byId, m.id)).replaceAll("{km}", sayKm(m.km)).replaceAll("{p}", p);
      const fade = g.map === "world" ? 2000 : g.map === "ukraine" ? 170 : (Math.abs(g.box[3] - g.box[1]) * 111) / 5;
      const first = r.marks[0];
      const last = r.marks[r.marks.length - 1];
      const top = first.km === 0 ? `${name(byId, first.id)} влучає просто в ціль.` : say(first.bull ? WHERE_BULL : first.km < fade ? WHERE_NEAR : WHERE_MEH, first);
      let tail = "";
      if (r.guide?.fooled.length) tail = fresh(WHERE_FOOLED).replaceAll("{n}", name(byId, r.guide.id)).replaceAll("{c}", String(r.guide.fooled.length));
      else if (r.marks.length > 1 && last.km > fade * 0.8) tail = last.over === "вода" ? say(WHERE_SEA, last) : last.over && Math.random() < 0.4 ? say(WHERE_LAND, last, last.over) : say(WHERE_LAST, last);
      return { key, text: `${what} ${top} ${tail}`.trim() };
    }
    case "scores":
      return { key: `where-scores-${g.round}`, text: pick(["Проміжна посадка. Дивимось на рахунок.", "Рахунок. Дехто тут явно без паспорта."]) };
    case "final":
      return { key: "final", text: "Приземлились! Аплодисменти пілоту, співчуття географам." };
    default:
      return null;
  }
}

// ---------- Сліпошарий еліас ----------

const BLURRY_ASK: Record<string, string[]> = {
  thing: ["Що це за річ?", "Річ. Не «оте», а назва.", "Предмет. Такий лежить у когось удома."],
  animal: ["Хто це?", "Хтось живий. І воно на вас дивиться.", "Істота. Можливо, родич когось із присутніх."],
  food: ["Щось їстівне. Мабуть.", "Їжа. Не лижіть екран.", "Це їдять. Питання — що."],
  place: ["Місце на планеті. Яке?", "Туди возять туристів. Куди?"],
  art: ["Шедевр. Який саме?", "Мистецтво. Зараз хтось скаже «Мона Ліза» навмання.", "Картина. Музейна тиша, будь ласка."],
  logo: ["Чий це знак?", "Логотип. Ви за це колись платили."],
  scene: ["Що тут коїться?", "Сцена з життя. Не питайте, з чийого.", "Очам не вірте. Але опишіть."],
  photo: ["Кадр від когось із вас.", "Це знімали просто тут. Уже страшно."],
};
const BLURRY_FAST = ["{n} бачить крізь стіни. Перевірте, чи замкнено ванну.", "{n} — і це майже наосліп! Окуліст плаче від щастя.", "{n} упізнає пляму з першого погляду. Багатий досвід плям."];
const BLURRY_OK = ["{n} — перше місце в кадрі.", "{n} встигає раніше за всіх. Решта протирає окуляри.", "Є! {n} забирає кадр."];
const BLURRY_LATE = ["{n} чекає, доки все стане видно, і тоді вгадує. Стратегія.", "{n} впізнає це останньої миті. Краще пізно, ніж як решта."];
const BLURRY_MISS = ["А {n} бачить тут «{t}». Запишіться до лікаря.", "«{t}» — це версія, яку дає {n}. Ми збережемо її для суду.", "{n} каже «{t}». Моргніть двічі, якщо вам потрібна допомога."];
const BLURRY_NONE = ["Ніхто. Стільки очей, а толку — як від дверного вічка.", "Жодної правильної відповіді. Кіт сусідів упізнав, а ви ні.", "Ніхто не впізнав. А воно ж майже махало вам рукою."];

export function blurryLine(g: BlurryPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          g.mode === "photos"
            ? "Сліпошарий еліас, домашній випуск! Фотографуєте щось навколо, а решта вгадує це крізь туман."
            : pick(["Сліпошарий еліас! Кадр проявляється поволі. Хто впізнав — тисне «Знаю». Схибив — сидить до наступного.", "Сліпошарий еліас! Перевіримо зір, пам'ять і самовпевненість. Що раніше впізнали, то більше балів."]),
      };
    case "collect":
      return { key: "collect", text: "Телефони в руки. Знайдіть щось впізнаване й зніміть зблизька. Шкарпетки теж рахуються." };
    case "card": {
      const t = g.twist && BLURRY_TWISTS[g.twist];
      if (t) return { key: `blurry-card-${g.round}`, text: `${t.title}! ${t.text}.` };
      if (g.final) return { key: `blurry-card-${g.round}`, text: "Останній кадр. Усі бали подвійні, усі виправдання — теж." };
      return { key: `blurry-card-${g.round}`, text: fresh(BLURRY_ASK[g.kind ?? "thing"]) };
    }
    case "show":
      return g.hint ? { key: `blurry-hint-${g.round}`, text: `Підказую. ${g.hint}. Чесно-чесно.` } : null;
    case "reveal": {
      const r = g.reveal;
      if (!r) return null;
      const key = `blurry-end-${g.round}`;
      const what = `${r.answer.replace(/[«»]/g, "")}!`;
      const best = r.rows.find((x) => x.right);
      const miss = r.rows.filter((x) => !x.right && x.text);
      const bad = miss.length ? miss[Math.floor(Math.random() * miss.length)] : null;
      const top = best ? fresh(best.p < 0.35 ? BLURRY_FAST : best.p < 0.8 ? BLURRY_OK : BLURRY_LATE).replaceAll("{n}", name(byId, best.id)) : fresh(BLURRY_NONE);
      const tail = r.lied ? "А підказку я вигадав. Перепрошую. Ні." : bad ? fresh(BLURRY_MISS).replaceAll("{n}", name(byId, bad.id)).replaceAll("{t}", bad.text) : "";
      return { key, text: `${what} ${top} ${tail}`.trim() };
    }
    case "final":
      return { key: "final", text: "Можна кліпати. Дивимось, у кого око алмаз, а в кого — скельце від пляшки." };
    default:
      return null;
  }
}

// ---------- На око ----------

const EYE_ASK: Record<string, string[]> = {
  cut: ["Ножі до бою.", "Ріжемо. Дихати рівно, пальці берегти.", "Один розріз. Перездачі немає.", "Хто міряє нігтем, той теж міряє."],
  pour: ["Наливаємо. Головне — вчасно спинитися, але кому я це кажу.", "Тримай кнопку. Відпусти, поки не пізно.", "Рахуємо об'єм, а не висоту. Так, це підступно."],
  split: ["Ділимо по-братськи. Тобто з бійкою.", "Рівні частини. Рахую найгіршу, бо саме вона дістанеться мені."],
  rope: ["Скільки це від довжини? Криве — не означає коротке.", "Відрізаємо шматок. Розпрямляти подумки."],
  guess: ["Просто подивіться й скажіть число. Бажано не останні цифри картки.", "Нічого не ріжемо. Скільки тут, на око?"],
};
const EYE_EXACT = ["{n}: похибка {e}. Або талант, або лінійка під столом.", "{n} — похибка {e}. Відійдіть від ножа, це вже лякає.", "{e} похибки! {n}, аптека вже телефонує."];
const EYE_GOOD = ["Найточніше око — {n}. Похибка {e}.", "{n} сьогодні на роздачі. Похибка лише {e}.", "Ваги схвально кивають: {n}, похибка {e}."];
const EYE_MEH = ["Найкраще, що маємо, — {n}, і це похибка {e}. Тримайтеся.", "{n} перемагає, похибка {e}. Конкуренти просто старалися менше.", "Перше місце, {n}. Похибка {e}. Пишатися нічим, але бали дам."];
const EYE_BAD = ["{n} промахується на {e}. Такою порцією тільки кривдити гостей.", "А це {n}, мимо на {e}. Ніж забираємо.", "{n}: похибка {e}. Очі, мабуть, теж для краси.", "{n} ріже, як паркується. Мимо на {e}.", "{n}, похибка {e}. Не ведіть бухгалтерію."];
const EYE_SPILL = ["{n} ллє через край. Ганчірка в кутку.", "{n} не знає слова «досить». Стіл мокрий, балів нуль.", "{n} топить стіл. Рятуйте скатертину."];
const EYE_BET = ["{n} ще й програє парі. Самовпевненість — теж калорії.", "Парі горить: {n}. Гонору на сто відсотків, точності менше."];

const EYE_RULES = "Ріжте, лийте й діліть на телефонах: що менша похибка, то більше балів. Є певність — бийтеся об заклад на власну похибку.";

export function eyeLine(g: EyePublic, byId: Names, verdict: boolean): Line | null {
  const pct = (x: number) => `${String(x).replace(".", ",")} ${Number.isInteger(x) ? plural(x) : "відсотка"}`;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: pick(["На око! Гра для тих, хто завжди ріже собі більший шматок. Сьогодні все зважу. " + EYE_RULES, "На око. Лінійки не буде, калькулятора теж. Лише ви, ніж і хибна впевненість. " + EYE_RULES]) };
    case "twist": {
      const t = g.twist && EYE_TWISTS[g.twist];
      return t && { key: `twist-${g.round}`, text: `${t.title}! ${t.text}.` };
    }
    case "work":
      return g.task && { key: `eye-${g.round}`, text: `${g.task.title.replace(/(\d+)%/, (_, n) => pct(Number(n)))}${/[?!]$/.test(g.task.title) ? "" : "."} ${fresh(EYE_ASK[g.task.kind])}` };
    case "reveal": {
      const rows = g.reveal?.results.filter((r) => r.v);
      if (!rows || !verdict) return null;
      const key = `eye-end-${g.round}`;
      if (!rows.length) return { key, text: "Жодної порції. Стіл цілий, гості голодні." };
      const say = (l: string[], r: { id: string; err: number }) => fresh(l).replaceAll("{n}", name(byId, r.id)).replaceAll("{e}", pct(r.err));
      const top = rows[0];
      const last = rows[rows.length - 1];
      const spill = g.task?.kind === "pour" ? rows.find((r) => r.got[0] > 100) : undefined;
      const lost = rows.find((r) => r.betWon === false && r !== last);
      const first = spill === top ? "" : say(top.err <= 1 ? EYE_EXACT : top.err <= 6 ? EYE_GOOD : EYE_MEH, top);
      const tail = spill ? say(EYE_SPILL, spill) : rows.length > 1 && last.err > 9 ? say(EYE_BAD, last) : lost ? say(EYE_BET, lost) : "";
      return { key, text: `${first} ${tail}`.trim() };
    }
    case "scores":
      return { key: `eye-scores-${g.round}`, text: pick(["Рахунок. Його, на щастя, рахую я, а не ви.", "Проміжні підсумки. Дехто вже точить ніж на лідера."]) };
    case "final":
      return { key: "final", text: "Стіл прибрано. Далі всі порції наливає тільки переможець." };
    default:
      return null;
  }
}
const plural = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "відсоток" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? "відсотки" : "відсотків");

// ---------- Хто це зліпив? ----------

const GOLEM_DRAW = [
  ["Малюємо голови. Обличчя бажане, але не обов'язкове.", "Голови! Шию доводимо до краю, бо пришивати нікуди."],
  ["Тепер тулуби. Від чужої голови видно лише смужку. Повірте, так краще.", "Аркуші помінялися. Приробіть тулуб до того, чого не видно."],
  ["Ноги. Скільки — вирішуйте самі.", "Останній ривок: ноги. На них це все якось має стояти."],
];
const GOLEM_ALIVE = ["Воно живе! Перепрошую.", "Воно дихає. Викликайте когось.", "Дивиться просто на вас. Обома. Чи скільки їх там.", "Воно рухається! Дітей від екрана, дорослих теж.", "Природа такого не планувала, а ви змогли."];
const GOLEM_TIGHT = ["Шви рівні, аж підозріло.", "Пришито на совість. Де ви її взяли?", "Хірурги плачуть від заздрощів."];
const GOLEM_LOOSE = ["Шви тримаються на чесному слові, а чесних тут немає.", "Це не шов, це натяк.", "Пришито поруч. Теж варіант.", "Частини тіла знайомляться вперше."];
const GOLEM_FALL = [
  ["Голова геть! Для цієї компанії — нічого нового. Претензії приймає {n}.", "Котиться голова. Робота, якою ніхто не пишається: {n}.", "Мінус голова. {n}, хтось має сказати це вголос: малювання — не твоє."],
  ["Тулуб на підлозі. Дякуємо, {n}, далі самі.", "Тулуб відпадає. {n}, це був тулуб? Ми думали, шафа.", "Без тулуба навіть стрункіше. {n}, це комплімент. Не тобі."],
  ["Ноги пішли самі. Далі від автора. {n}, вони праві.", "Ноги відпали. {n}, на таких і до холодильника не дійти.", "Ніг немає. Як і таланту. {n}, тримайся, більше нема на чому."],
];
const GOLEM_CROWN_SAY = ["Корона! Найкраща з найгірших: {t}.", "Перемога: {t}. Конкурс краси скасовує сам себе.", "{t} бере корону. Решту — на запчастини."];

const GOLEM_RULES = "Кожен малює свою частину: голову, тулуб або ноги. Наступному видно лише вузеньку смужку знизу. Потім я все зшиваю, а ви голосуєте, що в потвори відпаде. Рівний шов дає бали.";

export function golemLine(g: GolemPublic, byId: Names, told: boolean): Line | null {
  const key = `golem-${g.cycle}-${g.phase}-${g.beast?.id ?? g.step}`;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: pick(["Хто це зліпив? Голова від одного, ноги від іншого, відповідальності — ні від кого. " + GOLEM_RULES, "Хто це зліпив? Троє художників, одна потвора, жодного свідка. " + GOLEM_RULES]) };
    case "draw": {
      const c = TEL_CHALLENGES.find((x) => x.id === g.challenge);
      return { key, text: `${fresh(GOLEM_DRAW[g.step])}${c ? ` І підступ: ${c.title}. ${c.hint}.` : ""}` };
    }
    case "sew": {
      if (!told || !g.beast) return null;
      const worst = Math.min(...g.beast.seams);
      return { key, text: `${g.beast.title}! ${fresh(GOLEM_ALIVE)} ${worst >= 75 ? fresh(GOLEM_TIGHT) : worst < 40 ? fresh(GOLEM_LOOSE) : ""}`.trim() };
    }
    case "vote":
      return { key, text: pick(["Що відпаде? Голосуйте.", "Телефони в руки: чого тут не мало б бути?", "Оберіть, без чого йому стане легше."]) };
    case "verdict": {
      const v = g.verdict;
      if (!v || !told) return null;
      if (v.fallen === null) return { key, text: "Ніхто не голосує. Нехай живе, як є." };
      if (v.auto[v.fallen]) return { key, text: "Відпадає те, що малює асистент. Він не ображається. Він записує." };
      return { key, text: fresh(GOLEM_FALL[v.fallen]).replaceAll("{n}", name(byId, v.authors[v.fallen])) };
    }
    case "parade":
      return { key, text: "Парад потвор! Усе пришито назад. Обирайте, кому корона." };
    case "crown": {
      const b = g.parade.find((x) => x.id === g.crown?.id);
      return b && told ? { key, text: fresh(GOLEM_CROWN_SAY).replaceAll("{t}", b.title) } : null;
    }
    case "final":
      return { key: "final", text: "Лабораторію зачинено. Руки помийте." };
    default:
      return null;
  }
}

// ---------- Мафія ----------

const MAFIA_DUSK = [
  "Місто засинає. Хто не спить, того я бачу.",
  "Сонце сідає. Двері на замок, хоча кому це допомагало.",
  "Ніч. Вулиця порожня, а совість у декого ще порожніша.",
  "Гасимо світло. На добраніч тим, кому пощастить.",
  "Темнішає. Хтось лягає спати, а хтось виходить на роботу.",
];
const MAFIA_NIGHT = [
  "Беріть телефони. Кожен має справу, навіть якщо це лише сон.",
  "Телефони в руки, обличчя — камінь. Мафія, прошу до столу.",
  "Хто всміхається у свій екран, той уже цікавий.",
  "Робіть вибір. Тихо. Я чую, як хтось надто старанно вдає спокій.",
];
const MAFIA_LOST = [
  "Світає. Місто рахує вікна. Одне не світиться. {n}. Роль: {t}.",
  "Ранок. Кава, газета, а сусідів уже на одного менше. {n}. Роль: {t}.",
  "Прокидаємось. Майже всі. {n} уже нікуди не поспішає. Роль: {t}.",
];
const MAFIA_SAFE = [
  "Світає. Усі на місці. Мафія, ви там працюєте взагалі?",
  "Ранок, і всі живі. Підозріло гарний початок.",
  "Прокидаємось повним складом. Не звикайте.",
];
const MAFIA_SAVED = [
  "Світає. Усі живі, хоча хтось дуже старається, щоб було інакше.",
  "Ранок. Уночі мафія має плани, а плани мають проблеми. Усі живі.",
  "Усі дихають. Комусь варто сказати дякую, але ніхто не знає кому.",
];
const MAFIA_TALK = [
  "Говоріть. Перше правило: винен той, хто мовчить. Друге: і той, хто балакає.",
  "Час підозр. Сваритися можна, битися — після гри.",
  "Дивіться одне одному в очі. Хтось із вас бреше, і йому навіть не соромно.",
  "Обговорюйте. Тягніть нитки. Дружба зачекає.",
];
const MAFIA_VOTE = ["Голосуємо. Кого виганяємо з міста?", "Час вирішувати. Помилка коштує одного сусіда.", "Голоси в телефони. Сумління можна не вмикати."];
const MAFIA_TIE = ["Порівну! Місто не може визначитись. Останнє слово. Говоріть, {n}.", "Нічия. {n}, у вас кілька секунд, щоб урятувати свою репутацію."];
const MAFIA_NOBODY = ["Сьогодні ніхто нікуди не їде. Мафія дякує за довіру.", "Нікого. Рішучості у вас — як у вареника.", "Місто розходиться ні з чим. Злочинність аплодує."];
const MAFIA_CAUGHT = [
  "{n}, на вихід. І це… {t}! Влучно. Хтось тут усе-таки думає.",
  "Потяг подано. {n}. Роль: {t}. Мінус один капелюх на вулиці!",
];
const MAFIA_WRONG = [
  "{n}, на вихід. Роль: {t}. Вітаю, ви робите за мафію її роботу.",
  "Потяг подано. {n}. Роль: {t}. Невинна душа. Не вперше й не востаннє.",
  "Їде {n}. Роль: {t}. Ой. Як незручно.",
];
// ---------- Данетки ----------

const DAN_ASK_FIRST = ["Дивно? Ще й як. Питайте!", "Щось тут не сходиться. Обирайте запитання.", "Я все знаю й нічого не скажу. Питайте."];
const DAN_ASK_MORE = ["Уже тепліше. Або ні. Питайте далі.", "Наступні запитання. Цього разу розумніші, будь ласка.", "Думайте вголос, це весело слухати.", "Факти на нитці. Чого ще бракує?", "Хто вже все знає, складайте розгадку. Решта питає."];
const DAN_YES = ["Так.", "Так!", "Так, уявіть собі.", "Саме так."];
const DAN_NO = ["Ні.", "Ні!", "Ні, і крапка.", "Зовсім ні.", "Ні. Але фантазія гарна."];
const DAN_SKIP = ["Неважливо.", "Неважливо. Але дякую за цікавість.", "Це неважливо. Зовсім.", "Неважливо. Хвиля витрачена красиво."];
const DAN_KNOT = ["Так… і це влучно!", "Оце запитання! Вузлик розв'язано.", "Є! Нитка потягнулася."];
const DAN_SOLVE = ["Час складати розгадку. Хто не знає, той вигадує.", "Запитань більше нема. Складайте, що маєте.", "Тепер кожен сам. Що ж там сталося?"];
const DAN_CLAIM = ["{n} знає розгадку. Тиша!", "{n} має версію. Слухаємо, не хихочемо.", "Увага, версія! Слово має {n}."];
const DAN_WRONG = ["Не те. Але гарно сказано. Питаємо далі.", "Ні. Правда ще дивніша. Далі!", "Версія красива й хибна. Продовжуємо."];
const DAN_TOP = ["{n} сьогодні бачить крізь стіни.", "{n} бере найбільше. Решта бере участь.", "{n} попереду. Підозріло."];
const DAN_ZERO = ["Нуль у всіх. Історія перемогла.", "Ніхто нічого. Я навіть трохи пишаюся історією."];

export function danetkiLine(g: DanPublic, byId: Names): Line | null {
  const key = `dan-${g.round}-${g.phase}`;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          g.mode === "keeper"
            ? "Данетки. Я розповім дивну історію. Один із вас прочитає розгадку, решта питає вголос по черзі. Відповідей лише три: так, ні й неважливо. Влучне запитання розв'язує вузлик. Хто здогадався, тисне кнопку й розповідає, як усе було."
            : "Данетки. Я розповім дивну історію, а ви з'ясуєте, що сталося. Обирайте запитання в телефоні або шукайте своє за словом. Відповідей лише три: так, ні й неважливо. Влучне запитання розв'язує вузлик. Розгадку можна скласти будь-коли: що раніше, то дорожче, але передумати вже не можна.",
      };
    case "story": {
      if (!g.story) return null;
      const extra = [g.twist ? `${DAN_TWISTS[g.twist].title}. ${DAN_TWISTS[g.twist].text}.` : "", g.double ? "Остання історія. Бали подвійні." : ""].filter(Boolean).join(" ");
      return { key, text: `${g.story.title}. ${g.story.text} ${extra}`.trim() };
    }
    case "ask":
      return { key: `${key}-${g.wave}`, text: fresh(g.wave === 1 ? DAN_ASK_FIRST : DAN_ASK_MORE) };
    case "answer": {
      const l = g.log[g.log.length - 1];
      if (!l) return null;
      const k = `${key}-${l.n}`;
      if (!l.q) return { key: k, text: `Це пошепки. Відповідь чує лише ${list(byId, l.by)}.` };
      if (!l.a) return { key: k, text: `${l.q} Відповідь чує лише ${list(byId, l.by)}.` };
      return { key: k, text: `${l.q} ${l.knot !== null ? (l.a === "yes" ? fresh(DAN_KNOT) : `${DAN_ANSWERS[l.a]}! І це влучно.`) : fresh(l.a === "yes" ? DAN_YES : l.a === "no" ? DAN_NO : DAN_SKIP)}` };
    }
    case "solve": {
      const lie = g.log.find((l) => l.lie);
      return { key, text: `${lie ? `Зізнаюся, була брехня. ${lie.q} Насправді ${DAN_ANSWERS[lie.a ?? "yes"].toLowerCase()}. ` : ""}${fresh(DAN_SOLVE)}` };
    }
    case "talk":
      // Між запитаннями мовчимо: люди говорять самі
      if (!g.log.length && !danWasClaim) return { key, text: `Питайте вголос по черзі. Відповідає ${name(byId, g.keeper)}.` };
      if (danWasClaim) return { key: `${key}-again-${danWasClaim}`, text: fresh(DAN_WRONG) };
      return null;
    case "claim":
      danWasClaim = `${g.round}-${g.claimer}-${g.log.length}`;
      return { key: `${key}-${g.claimer}-${g.log.length}`, text: fresh(DAN_CLAIM).replaceAll("{n}", name(byId, g.claimer)) };
    case "truth":
      danWasClaim = "";
      return g.truth ? { key, text: g.truth.beats.join(" ") } : null;
    case "tally": {
      const top = g.rows[0];
      return { key, text: top?.gained ? fresh(DAN_TOP).replaceAll("{n}", name(byId, top.id)) : fresh(DAN_ZERO) };
    }
    default:
      return null;
  }
}
/** Остання хибна версія: щоб сказати про неї, коли розмова піде далі */
let danWasClaim = "";

// ---------- Міста ----------

/** Як назвати літеру вголос */
const LETTER_SAY: Record<string, string> = { б: "бе", в: "ве", г: "ге", д: "де", ж: "же", з: "зе", к: "ка", л: "ел", м: "ем", н: "ен", п: "пе", р: "ер", с: "ес", т: "те", ф: "еф", х: "ха", ц: "це", ч: "че", ш: "ша", щ: "ща" };
const letterSay = (l: string) => LETTER_SAY[l] ?? l;
const kmSay = (km: number) => (km >= 1000 ? `${Math.round(km / 100) * 100}` : `${Math.max(10, Math.round(km / 10) * 10)}`);
const CIT_GO = ["Атласи не гуглимо, я все бачу.", "Географія, прокидайся.", "Пишіть. Хто далі, той багатший.", "Місто, а не вигадане село.", ""];
const CIT_FAR = ["{n} веде компанію далеко: {c}, {p}. {k} кілометрів. Добре, що не пішки.", "Далі летимо сюди: {c}, {p}. {k} кілометрів. Маршрут обирає {n}.", "{c}! {p}. {k} кілометрів одним махом. Дякуємо, {n}."];
const CIT_NEAR = ["{c}, {p}. {k} кілометрів. {n} любить, щоб недалеко.", "Маршрут обирає {n}: {c}, {p}. Лише {k} кілометрів, навіть чаю не вип'ємо.", "{c}! {p}. {k} кілометрів. {n} економить пальне."];
const CIT_PEARL = ["{c}. {p}. Я теж удаю, що чую цю назву не вперше. Браво, {n}!", "{n} дістає з кишені справжню перлину: {c}, {p}.", "{c}! {p}. Таке не вчать у школі. {n}, звідки?"];
const CIT_AUTO = ["Ніхто не летить? Тоді веде автопілот: {c}, {p}.", "Тиша в салоні. Автопілот обирає {c}, {p}."];
const CIT_LATE = ["{n} запізнюється! Рейс вільний, хто перший, той летить.", "Посадку закінчено, а {n} ще думає. Перехоплюйте!"];

export function citiesLine(g: CitPublic, byId: Names, flying: boolean): Line | null {
  const key = `cit-${g.round}-${g.phase}`;
  const L = letterSay(g.letter);
  const extra = g.twist ? `${CIT_TWISTS[g.twist].title}. ${((g.area === "ukraine" && CIT_TWISTS[g.twist].ua) || CIT_TWISTS[g.twist].text).replace("+", "")}.` : g.double && g.mode !== "chain" ? "Останній рейс. Усі бали подвійні." : "";
  const landed = () => {
    const r = g.rows.find((x) => x.win);
    if (!r) return "";
    const lines = !r.by ? CIT_AUTO : r.rare === 4 ? CIT_PEARL : r.km > (g.area === "world" ? 5000 : 500) ? CIT_FAR : CIT_NEAR;
    return fresh(lines).replaceAll("{n}", name(byId, r.by)).replaceAll("{c}", r.name).replaceAll("{p}", r.place).replaceAll("{k}", kmSay(r.km));
  };
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          g.mode === "chain"
            ? "Міста. Називаємо по черзі, кожне на останню літеру попереднього. Бали за відстань, рідкісність і швидкість. Хто не встигає, у того рейс перехоплюють інші."
            : `Міста. ${g.area === "ukraine" ? "Сьогодні літаємо тільки Україною. " : ""}Кожне нове місто починається на останню літеру попереднього. Пишуть усі водночас. Бали за відстань і рідкісність, а далі всіх везе найдорожчий рейс. Назвете однакове, поділите крісло.`,
      };
    case "letter":
      return { key, text: `${g.from?.name ?? ""}. Далі на літеру ${L}. ${extra || fresh(CIT_GO)}`.trim() };
    case "board":
      return flying ? { key: `${key}-fly`, text: landed() } : null;
    case "turn":
      return { key, text: `${name(byId, g.turn)}, літера ${L}.` };
    case "steal":
      return { key, text: fresh(CIT_LATE).replaceAll("{n}", name(byId, g.missed)) };
    case "landed":
      return { key, text: landed() };
    case "trip": {
      const laps = Math.floor(g.totalKm / 40_075);
      return { key, text: `Маршрут завершено. ${kmSay(g.totalKm)} кілометрів. ${g.area === "ukraine" ? "І все це, не виїжджаючи з України." : laps ? `Навколо Землі вистачило б, ще й лишилося.` : "До кругосвітки трохи забракло."}` };
    }
    default:
      return null;
  }
}

const MAFIA_CALL = { mafia: ["Прокидається мафія. Оберіть свою жертву.", "Мафія, розплющуйте очі. Час працювати."], cop: ["Мафія засинає. Прокидається Комісар.", "Мафія спить. Комісаре, кого перевіримо?"], doctor: ["Комісар засинає. Прокидається Лікар.", "Тепер Лікар. Чий дім сьогодні рятуємо?"] };

export function mafiaLine(g: MafiaPublic, byId: Names, told: boolean): Line | null {
  const key = `mafia-${g.day}-${g.phase}`;
  const role = (id: string) => MAFIA_ROLES[g.gone[id]?.role ?? "citizen"].title;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          g.mode === "classic"
            ? "Мафія. Ведучий сьогодні я. Телефон таємно скаже твою роль. Уночі всі заплющують очі, а я по черзі буджу мафію, Комісара й Лікаря. Удень говоріть і голосуйте, кого вигнати. Мафія перемагає, коли її не менше, ніж решти."
            : "Мафія. Ведучий сьогодні я. Телефон таємно скаже твою роль. Уночі всі роблять вибір у телефонах, і мафія обирає жертву. Уранці газета друкує докази, а ви сперечаєтесь і голосуєте, кого вигнати. Мафія перемагає, коли її не менше, ніж решти.",
      };
    case "roles":
      return { key, text: "Торкніться картки в телефоні. Не всміхайтеся. Не зітхайте. Я все бачу." };
    case "dusk":
      return { key, text: g.day === 1 ? "Місто засинає. Перша ніч тиха: мафія лише придивляється." : fresh(MAFIA_DUSK) };
    case "night":
      if (g.turn) return { key: `${key}-${g.turn}`, text: g.turn === "mafia" && g.day === 1 ? "Прокидається мафія. Познайомтесь і придивіться до сусідів." : fresh(MAFIA_CALL[g.turn]) };
      return { key, text: fresh(MAFIA_NIGHT) };
    case "dawn": {
      const m = g.morning;
      if (!m) return null;
      return { key, text: m.victim ? fresh(MAFIA_LOST).replaceAll("{n}", name(byId, m.victim)).replaceAll("{t}", role(m.victim)) : fresh(m.saved ? MAFIA_SAVED : MAFIA_SAFE) };
    }
    case "paper": {
      const m = g.morning;
      if (!m) return null;
      const say = [
        g.event ? `${MAFIA_EVENTS[g.event].title}! ${MAFIA_EVENTS[g.event].text}.` : "",
        ...m.clues.map((c) => {
          const t = mafiaClueText(c, (id) => name(byId, id));
          return `${t.title}: ${t.text}.`;
        }),
        m.note ? `У записці одне ім'я: ${name(byId, m.note)}.` : "",
        m.knock && !m.note ? `А привид стукає в дім: ${name(byId, m.knock)}.` : "",
      ].filter(Boolean);
      return { key, text: `${g.mode === "classic" ? "" : "Свіжа газета! "}${say.join(" ") || "Новин нема. Є підозри."}` };
    }
    case "talk":
      return { key, text: g.event === "silence" ? "Мовчимо! Лише телефони, жести й дуже промовисті погляди." : fresh(MAFIA_TALK) };
    case "vote":
      return { key, text: fresh(MAFIA_VOTE) };
    case "count":
      return told && g.tally && !g.tally.exiled && !g.tally.tie ? { key: `${key}-${g.tally.again}`, text: fresh(MAFIA_NOBODY) } : null;
    case "plea":
      return { key, text: fresh(MAFIA_TIE).replaceAll("{n}", list(byId, g.accused)) };
    case "revote":
      return { key, text: "Голосуємо ще раз. Тепер лише за них." };
    case "exile": {
      const id = g.accused[0];
      const r = g.gone[id]?.role;
      if (!r) return null;
      if (r === "jester") return { key, text: `Їде ${name(byId, id)}. Роль: Блазень. І саме цього Блазень і хоче! Вітаємо шапку з дзвіночками.` };
      return { key, text: fresh(isMafia(r) ? MAFIA_CAUGHT : MAFIA_WRONG).replaceAll("{n}", name(byId, id)).replaceAll("{t}", role(id)) };
    }
    case "truth": {
      const t = g.truth;
      if (!t) return null;
      const bad = g.order.filter((id) => isMafia(t.roles[id]));
      const who = `Мафія — це ${list(byId, bad)}.`;
      return { key, text: t.winner === "mafia" ? `Місто належить мафії. ${who} Аплодисменти й адвоката, будь ласка.` : `Місто перемагає! ${who} Можна знову вірити сусідам. Хоча навіщо.` };
    }
    case "final":
      return { key: "final", text: "Справу закрито. Обійміться й перевірте кишені." };
    default:
      return null;
  }
}

// ---------- Реверс ----------

const REV_GUESS = [
  "Таємна касета! Повторюють {n}. Решта вмикає вуха.",
  "Нова касета, фраза секретна. До мікрофона: {n}. Гідність можна лишити на стільці.",
  "{n}, ваш вихід. Зараз почуєте звуки, яких людям чути не варто.",
];
const REV_PARROT = [
  "Папуги! Фразу каже {a}. Повторюють {n}. Логопеди, прошу не нервувати.",
  "{a} дає фразу, а далі її калічать {n}. Усе за правилами.",
  "Мікрофон бере {a}. Потім черга папуг: {n}.",
];
const REV_CHAIN = [
  "Ланцюжок! Кожен повторює за попереднім. Наприкінці від фрази лишиться хіба що голосна.",
  "Ланцюжок! Як зіпсований телефон, лише задом наперед і значно гірше.",
];
const REV_GOOD = ["Це майже людська мова. Мені трохи страшно: {n}, {p} відсотків.", "{n}: {p} відсотків. Хтось тут таємно тренується перед дзеркалом.", "{p} відсотків! {n}, язик тепер треба застрахувати."];
const REV_MID = ["{n}: {p} відсотків. Половина слів навіть існує.", "Найкраще сьогодні {n}, {p} відсотків. Планка лежить на підлозі, але її перестрибнуто.", "{n}, {p} відсотків. Іноземець би повірив."];
const REV_BAD = ["Найкращий результат — {p} відсотків. Плівка просить політичного притулку.", "{p} відсотків. Такі звуки зазвичай видає пилосос, коли знаходить шкарпетку.", "{n}, {p} відсотків, і це найкраще з почутого. Обіймемося й помовчимо."];

export function reverseLine(g: RevPublic, byId: Names, told: boolean): Line | null {
  const key = `rev-${g.round}-${g.phase}`;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Реверс. Фраза звучить задом наперед. Повтори цю абракадабру в мікрофон, а я переверну її назад. Телефон — це кнопка запису: тримай і говори. Що схожіше вийде, то більше балів. А решта вгадує, що це була за фраза.",
      };
    case "mic":
      return { key: `${key}-${g.tv}`, text: g.tv === "unknown" ? "Дозвольте мені мікрофон, угорі сторінки. Обіцяю чути лише найгірше." : g.tv === "no" ? "Я вас не чую. Увімкніть мікрофон на своїх телефонах." : "Чую вас. На жаль, усіх." };
    case "card": {
      const twist = g.twist ? ` ${REV_TWISTS[g.twist].title}! ${g.twist === "gold" ? "Усі бали подвійні." : ""}` : "";
      const line = g.kind === "chain" ? fresh(REV_CHAIN) : fresh(g.kind === "guess" ? REV_GUESS : REV_PARROT);
      return { key, text: line.replaceAll("{n}", list(byId, g.performers)).replaceAll("{a}", name(byId, g.author)) + twist };
    }
    case "vote":
      return { key, text: "Чия касета найкраща? Голосуйте." };
    case "reveal": {
      const best = [...g.takes].sort((a, b) => (b.sim ?? 0) - (a.sim ?? 0))[0];
      if (!best) return { key, text: "Тиша. Найчистіший запис за всю історію студії." };
      if (!told) return null;
      const p = best.sim ?? 0;
      return { key, text: fresh(p >= 65 ? REV_GOOD : p >= 38 ? REV_MID : REV_BAD).replaceAll("{n}", name(byId, best.by)).replaceAll("{p}", String(p)) };
    }
    case "final":
      return { key: "final", text: "Плівка скінчилась. Записи стерто, але ми все пам'ятаємо." };
    default:
      return null;
  }
}

// ---------- Кросворд-диверсія ----------

const CW_ROLE = ["Дивіться в телефони. І тримайте обличчя, хоч якесь.", "Ролі роздано. Хто зараз посміхається, той мене лякає.", "Новий номер, нові підозри. Гляньте, хто ви сьогодні."];
const CW_WORK = ["До друку зовсім мало. Пишіть, а не чухайте потилиці.", "Олівці в руки. Підказки читаємо вголос, соромитися пізно.", "Шпальта порожня, як ваші голови зранку. Заповнюйте."];
const CW_WORK2 = ["Повертаємось до роботи. Гарячі рядки на екрані, хапайте.", "Остання вичитка. Потім буде пізно й соромно."];
const CW_DESK = ["Летючка! Яке слово смердить найдужче? Несіть коректорові.", "Збираємось на летючку. Тикайте пальцем у підозріле слово."];
const CW_OK = ["{w}. Правильно. Даремно ви так на людину дивилися.", "{w}. Усе чисто. Коректор просить не марнувати його життя."];
const CW_BAD = ["{w}. Помилка! {n}, це незнання чи талант?", "{w}. Ні, ні й ще раз ні. {n}, редакція чекає пояснень."];
const CW_FOREIGN = ["{w}. Помилка, але почерк чужий! Літеру хтось підмінив. {n} тут ні до чого.", "{w}. Хтось поліз у чуже слово брудними руками. {n}, вибачай."];
const CW_VOTE = ["А тепер головне. Хто псує номер? Голосуйте.", "Подивіться одне одному в очі. Хтось із вас паскудить газету. Хто?"];
const CW_CLEAN = ["Жодної помилки. Я розчулений, хоч і не вірю.", "Ідеальний номер! Диверсанте, тобі не соромно?"];

export function crossLine(g: CwPublic, byId: Names): Line | null {
  const key = `cw-${g.issue}-${g.part}-${g.phase}`;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: `Кросворд-диверсія. Нічна редакція складає кросворд до ранку. У кожного свої підказки на телефоні, а сітка спільна. Чи правильне слово, я не скажу: видно лише плями, де двоє не сходяться. ${g.mode === "paranoia" ? "Диверсантів серед вас двоє, один або жодного." : "А один із вас диверсант: пише не те навмисно й потай міняє чужі літери."} Знайдіть його, поки газета не в друці.`,
      };
    case "role":
      return { key, text: fresh(CW_ROLE) };
    case "work":
      return { key, text: fresh(g.part === 1 ? CW_WORK : CW_WORK2) };
    case "desk":
      return { key, text: fresh(CW_DESK) };
    case "proof": {
      const p = g.proofs[g.proofs.length - 1];
      return { key: `${key}-${g.proofs.length}`, text: fresh(p.ok ? CW_OK : p.smudged ? CW_FOREIGN : CW_BAD).replaceAll("{w}", p.text).replaceAll("{n}", name(byId, p.by)) };
    }
    case "vote":
      return { key, text: fresh(CW_VOTE) };
    case "print":
      return { key, text: g.lines.every((l) => l.ok) ? fresh(CW_CLEAN) : "Газета пішла в друк. Зараз побачимо, чого ми сьогодні навчили місто." };
    case "unmask": {
      const r = g.result;
      if (!r) return null;
      const spies = list(byId, r.spies);
      if (!r.spies.length) return { key, text: r.accused ? `А диверсанта не було! ${name(byId, r.accused)}, тримай компенсацію за наклеп.` : "Диверсанта не було зовсім. Усі ці помилки ви наробили щиро." };
      return { key, text: r.caught ? `Впіймано! Номер псували тут: ${spies}. Здайте олівець.` : `Не вгадали. Номер псували тут: ${spies}. І сиділи поруч із вами з чесними очима.` };
    }
    default:
      return null;
  }
}

// ---------- Розгільдяй ----------

const SLOB_GIFT = ["{b} отримує подарунок: {c}. Від щирого серця, на, подавись.", "{c}, і прямо до сусіда. {b}, дякувати не треба.", "{a} підкладає, {b} збирає. Класична дружба.", "Ще одна карта в стопку. {b}, спина не болить нести?"];
const SLOB_GIFT_18 = ["{c}, на тобі, {b}, і ні в чому собі не відмовляй, бляха.", "{a} підкидає лайна з посмішкою. {b}, тримай, оце стосунки.", "{b}, тобі знову насипали. Терпи, ти для цього тут і є."];
const SLOB_TAKE = ["{a} забирає {c}. Запас кишені не тягне, а руки вже втомились.", "{c} їде додому. {a}, збираєш колекцію?", "{a} знову бере. Скоро доведеться грати з візочком.", "Крити нічим чи просто шкода? {a} загадково мовчить і забирає."];
const SLOB_TAKE_18 = ["{a} гребе карти, наче комуналку не платити. Яка ж це срака.", "{a} бере, бо крити нічим, окрім матюків.", "{a}, ти карти скидати маєш, а не всиновлювати, курва."];
const SLOB_SWEEP = ["Бито! Стопка пішла туди, звідки не повертаються.", "Бито. Мінус кілька карт із цього світу.", "Бито! {a} плескає картою так, що підскочила цукорниця."];
const SLOB_CLOSED = ["{a} бере дві закриті. Зараз дізнаємось, що там лежало весь цей час.", "Закриті карти в грі! {a}, молись на козирі.", "Руки порожні, та радіти рано: {a} піднімає дві таємниці."];
const SLOB_OUT = ["{a} скидає останню карту! Можна йти ставити чайник.", "{a}: карт більше нема. Решта, тримайтесь.", "{a} на волі. Дивіться й заздріть."];
const SLOB_OUT_18 = ["{a} звалює з цього балагану переможцем. Решта в дупі, продовжуємо.", "Карт нема, проблем нема. {a} передає вашим козирям середній палець."];
const SLOB_END = ["{a} сидить із картами, і всі дивляться. Почесне звання «{w}» знайшло свою людину!", "Усі вільні, крім однієї людини. {a}, вітаємо: {w} вечора!", "Карти, сором і {a}. {w}, без жодних апеляцій!"];
const SLOB_END_18 = ["{a}, бляха, як так можна було? {w} року, оплески!", "Усі давно повтікали, а {a} досі мацає карти. {w}, сертифікований!", "{w}! {a}, носи з гордістю, бо більше тобі сьогодні ні хріна не світить."];

export function slobLine(g: SlobPublic, byId: Names): Line | null {
  const salty = (base: string[], hot: string[]) => (g.adult ? [...hot, ...hot, ...base] : base);
  const e = g.event;
  const fill = (s: string) =>
    s
      .replaceAll("{a}", name(byId, e?.by))
      .replaceAll("{b}", name(byId, e?.to))
      .replaceAll("{c}", e ? spokenCard(e.card) : "")
      .replaceAll("{w}", slobWord(g.adult));
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: `${slobWord(g.adult)}! Спершу тягнемо карти й підкладаємо одне одному: на сімку вісімка, на даму король, а на туза ${g.mode === "d52" ? "двійка" : "шістка"}, масть байдужа. Віддати можна і витягнуту карту, і свою верхню, а можна лишити собі. Остання карта колоди стає козирем, а якщо то піка, то попередня. Далі беремо свої стопки в руки й криємо: старшою в масть або козирем. Але піку козир не бере: її криє лише старша піка. Не можеш чи не хочеш, забирай нижню. Щойно карт на столі стільки, скільки гравців, буде бито. Коли руки порожні, у гру йдуть дві закриті карти. Хто лишиться з картами останнім, той і ${slobWord(g.adult).toLocaleLowerCase("uk")}.`,
      };
    case "draw":
      // Про кожну карту не балакаємо: лише коли підклали комусь, і то не щоразу
      return e?.kind === "gift" && e.n % 2 === 0 ? { key: `gift-${e.n}`, text: fill(fresh(salty(SLOB_GIFT, SLOB_GIFT_18))) } : null;
    case "trump":
      return {
        key: "trump",
        text: `${g.skipped.length ? "Остання карта — піка, а піка козирем не буває. Беремо попередню. " : ""}Козир: ${SLOB_SUITS[g.trump!].title}! Найменший козир знайшовся, заходить ${name(byId, g.turn)}.`,
      };
    case "play":
      if (!e) return null;
      if (e.after === "out") return { key: `out-${e.n}`, text: fill(fresh(salty(SLOB_OUT, SLOB_OUT_18))) };
      if (e.after === "closed") return { key: `closed-${e.n}`, text: fill(fresh(SLOB_CLOSED)) };
      if (g.swept && e.n % 2) return { key: `sweep-${e.n}`, text: fill(fresh(SLOB_SWEEP)) };
      return e.kind === "take" && e.n % 3 === 0 ? { key: `take-${e.n}`, text: fill(fresh(salty(SLOB_TAKE, SLOB_TAKE_18))) } : null;
    case "loser":
      return { key: "loser", text: fresh(salty(SLOB_END, SLOB_END_18)).replaceAll("{a}", name(byId, g.loser)).replaceAll("{w}", slobWord(g.adult)) };
    default:
      return null;
  }
}
const SPOKEN: Record<number, string> = { 2: "двійка", 3: "трійка", 4: "четвірка", 5: "п'ятірка", 6: "шістка", 7: "сімка", 8: "вісімка", 9: "дев'ятка", 10: "десятка", 11: "валет", 12: "дама", 13: "король", 14: "туз" };
const spokenCard = (c: number) => `${SPOKEN[slobRank(c)]} ${["пік", "чирв", "бубон", "треф"][slobSuit(c)]}`;

// ---------- «Закрутки» ----------

const JAR_FOUR = [
  "{b}, бабуся вважає, що тут хтось погано їсть. Банок несуть: {n}.",
  "Чотири банки в дорогу! {b}, відмовлятися пізно, вже загорнули.",
  "{a} кличе бабусю. {b}, тримай торбу ширше.",
];
const JAR_FOUR_18 = [
  "{b}, лови подарунок від щирого серця: банок {n}. І йди з ними в сраку.",
  "{a} робить гидоту з янгольським обличчям. {b}, насолоджуйся, бляха.",
  "Банок {n}! {b}, це не турбота, це помста в скляній тарі.",
];
const JAR_LOAD = [
  "{a} тягне додому банок: {n}. Полиця тріщить, спина теж.",
  "Банок {n}! {a} тепер не гравець, а склад.",
  "{a}, вітаємо з відкриттям гуртівні. Банок узято: {n}.",
  "Зима близько, і {a} до неї готується як ніхто.",
];
const JAR_LOAD_18 = [
  "{a} пре додому банок: {n}. Оце так нагнули.",
  "Банок {n}! {a}, це вже не полиця, це повна дупа.",
  "{a} гребе все й одразу. Банок {n}, гідності нуль.",
];
const JAR_CAUGHT = [
  "{a} мовчить як риба, а {b} має вуха. Дві банки за скромність!",
  "Спіймано! {a}, одне слово. Треба було сказати одне слово.",
  "{b} не спить. {a} спить. Дві банки сонному царству.",
  "Тихенько не вийшло. {a}, ось тобі дві банки й урок красномовства.",
];
const JAR_CAUGHT_18 = [
  "{a}, рота роззявити було важко? Дві банки, щоб не заростав.",
  "{b} ловить, {a} матюкається. Усе чесно, усе за правилами.",
  "Одна кнопка, {a}. Одна, трясця, кнопка!",
];
const JAR_DRAFT = [
  "Протяг! Усі полиці поїхали до сусідів. Любили свої банки? Тепер любіть чужі.",
  "Хтось не зачинив двері, і все ваше тепер не ваше.",
  "Протяг переплутав полиці. Сльози й радість теж переїхали до сусіда.",
];
const JAR_TREAT = ["{a} пригощає! Усім по банці, ні, не дякуйте.", "Частування від щедрої душі. {a}, вас запам'ятають. Усі.", "По банці кожному! {a} робить друзів. Ненадовго."];
const JAR_JUMP = ["{a} лізе без черги! Ліктями, як у поліклініці.", "Мені тільки запитати! {a} уже біля столу.", "Черга? Яка черга? {a} такого слова не чує."];
const JAR_GRAN: Record<GranMood, string[]> = {
  eat: ["Доїдайте, бо пропаде! У кого є {s}, мінус одна банка.", "Бабуся принесла ложки. На десерт {s}, і щоб дно блищало!", "Хто не доїсть, той не встане з-за столу. Сьогодні в меню {s}."],
  gift: ["Худенькі ви мої! {a}, ось дві баночки, бо дивитись боляче.", "Порожня полиця? У моїй хаті? {a}, тримай дві, і без розмов!", "{a}, думка про перемогу похвальна. Але спершу поїж."],
  season: ["Усе, сезон змінився! Тепер у моді {s}.", "Бабуся перестеляє скатертину. Нині {s}, решта почекає.", "Дивіться, що вродило! {s}, відрами. Тож кладемо тільки це."],
  hurry: ["Ворушіться, бо вода холоне! Одне коло вдвічі швидше.", "Чого сидимо? Кого чекаємо? Хутчіш, хутчіш, ціле коло!", "Бабуся дивиться на годинник. Це поганий знак. Поспішаємо!"],
  share: ["Діліться! {a} має забагато, {b} замало. Дві банки туди, і не бурчати.", "У нас у родині жаднюг не було. {a}, дві банки віддай. {b}, скажи дякую.", "Справедливість по-бабусиному: {a} худне, {b} гладшає."],
};
const JAR_ROUND = [
  "Порожня полиця, чиста совість! Раунд бере {a}. А {z} лишається охороняти комору, банок: {n}.",
  "{a} спекається останньої банки. {z} може відкривати крамницю: на полиці ще {n}.",
  "Усе роздано! {a} перемагає, бабуся витирає сльозу. А в кого найбільше? {z}, банок {n}.",
];
const JAR_ROUND_18 = [
  "{a} спихує останню банку й показує всім дулю. {z} сидить у варенні по самі вуха, банок {n}.",
  "Раунд за вами, {a}! А {z} у повній сраці, зате з вітамінами. Банок {n}.",
  "{a} виходить сухим із варення. {z}, у тебе банок {n}. Це не запаси, це діагноз.",
];

export function jarsLine(g: JarPublic, byId: Names): Line | null {
  const salty = (base: string[], hot: string[]) => (g.adult ? [...hot, ...hot, ...base] : base);
  const e = g.event;
  const say = (key: string, lines: string[], more: Record<string, string> = {}): Line => {
    let text = fresh(lines);
    const words: Record<string, string> = { a: name(byId, e?.by), b: name(byId, e?.to), n: String(e?.count ?? ""), ...more };
    for (const [k, v] of Object.entries(words)) text = text.replaceAll(`{${k}}`, v);
    return { key, text };
  };
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text:
          "Закрутки! Бабуся накрутила банок на три зими, і в кожного з вас їх повна полиця. Ставте на стіл банку того самого смаку або з тим самим числом. Нема такої, беріть ще одну з комори. Кришка: сусід пропускає хід. Перекрут: хід іде назад. Добавка несе сусідові дві банки, а бабуся чотири. " +
          (g.mode === "calm" ? "" : "Добавку можна перекинути далі, якщо є своя. ") +
          (g.mode === "wild" ? "А маєте точно таку банку, як на столі, лізьте без черги. " : "") +
          "Коли на полиці лишилась одна, тисніть «Остання!», бо спіймають і дадуть ще дві. Хто першим спорожнить полицю, тому й раунд.",
      };
    case "deal":
      return say(`deal-${g.round}`, g.round > 1 ? ["Друга полиця, бали подвійні! А те перше, то була розминка.", "Полиці знову повні. Тепер удвічі дорожче, тож дружбу краще відкласти."] : ["Кожному повна полиця. Дивіться у свої телефони, а не в чужі.", "Розбирайте банки. Своїх не показувати, чужих не жаліти."]);
    case "gran": {
      const t = g.gran!.taste === null ? null : JAR_TASTES[g.gran!.taste];
      return say(`gran-${e?.n}`, JAR_GRAN[g.gran!.mood], { a: name(byId, g.gran!.a), b: name(byId, g.gran!.b), s: t?.title ?? "" });
    }
    case "play": {
      if (!e) return null;
      const kind = e.jar === null ? null : JARS[e.jar].n;
      if (e.kind === "caught") return say(`caught-${e.n}`, salty(JAR_CAUGHT, JAR_CAUGHT_18));
      if (e.kind === "take" && e.count >= 4) return say(`load-${e.n}`, salty(JAR_LOAD, JAR_LOAD_18));
      if (e.kind !== "play") return null;
      if (e.jump) return say(`jump-${e.n}`, JAR_JUMP);
      if (kind === "gran") return say(`four-${e.n}`, salty(JAR_FOUR, JAR_FOUR_18));
      if (kind === "draft") return say(`draft-${e.n}`, JAR_DRAFT);
      return kind === "treat" ? say(`treat-${e.n}`, JAR_TREAT) : null;
    }
    case "round": {
      const last = g.board[g.board.length - 1];
      if (g.board[0].left) return { key: `round-${g.round}`, text: `Бабуся стомилась і зачиняє комору. Найменше банок лишилось тут: ${name(byId, g.board[0].id)}.` };
      return say(`round-${g.round}`, salty(JAR_ROUND, JAR_ROUND_18), { a: name(byId, g.board[0].id), z: name(byId, last.id), n: String(last.left) });
    }
    default:
      return null;
  }
}

// ---------- «Повідомлення о третій ночі» ----------

const SMS_ALONE = [
  "Отакої. Першими прочитали ви, і розбачити це вже не вийде.",
  "Відправлено, доставлено, прочитано. Назад дороги нема.",
  "Дві галочки. Дві сині галочки. Молімося.",
];
const SMS_WRITE = [
  "Далі пише {s}. Пальці тремтять, розум спить, чат відкритий.",
  "{s} бачить це і вже друкує. Допоможіть. Або доламайте.",
  "Слово має {s}. Пишіть так, ніби завтра не на роботу.",
  "Відповідає {s}. Гідність відклали до ранку.",
];
const SMS_PICK = [
  "Обирайте, що полетить у чат. Совість можна не вмикати.",
  "Чернетки на столі. Голосуємо за ту, від якої найгірше.",
  "Котре надсилаємо? Кнопки «скасувати» тут нема.",
];
const SMS_GUESS = [
  "Надіслано! А тепер подивіться одне на одного. Хто з вас таке пише?",
  "Полетіло. Хтось у цій кімнаті має проблеми. Хто саме?",
  "Чиїх це рук справа? Дивіться, хто надто старанно дивиться в телефон.",
  "Таке не вигадують, таке пережили. Хто автор?",
];
const SMS_FOOLED = [
  "Телефон, з якого це пішло: {a}. І ніхто навіть не здивувався.",
  "Авторство підтверджено: {a}. Слідство в шоці, родина в курсі.",
  "{a}! Тепер усі знають, про що ви думаєте о третій ночі.",
];
const SMS_CLEAN = [
  "Ніхто не вгадав! Автор цього неподобства: {a}. Тихо сидить, скромно дихає.",
  "Нуль викривачів. А за цим текстом стоїть невинна душа на ім'я {a}.",
];
const SMS_BUSTED = [
  "Вгадали всі! {a}, ваш стиль видно, як труси крізь білі штани.",
  "Одностайно: {a}. З такою репутацією навіть алібі не просять.",
];
const SMS_FRAME = [
  "{a} підставляє, і {b} відповідає за чужі гріхи. Красиво.",
  "Писала ця рука: {a}. А шишки зібрала інша людина: {b}. Дружба, вона така.",
];

export function smsLine(g: SmsPublic, byId: Names): Line | null {
  const k = `${g.chat}-${g.turn}`;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Третя година ночі. Дуже особисте повідомлення полетіло зовсім не туди. Далі переписку ведете ви: усі потай пишуть наступне повідомлення, найкраще летить у чат. Потім вгадуємо, хто з вас таке написав. Поки пишете, можна призначити цапа-відбувайла: подумають на нього, і вам за це бонус. А наприкінці я зачитаю все це вголос. З виразом.",
      };
    case "brief":
      return g.story
        ? { key: `brief-${g.chat}`, text: `${g.multiplier > 1 ? "Друга переписка, бали подвоєно. " : ""}Пише ${g.story.me.name}. Хотілося написати ${g.story.meant}. А читає це ${g.story.them.name}, ${g.story.them.role}. Читаю: «${g.story.open}» ${fresh(SMS_ALONE)}` }
        : null;
    case "write":
      return g.story ? { key: `write-${k}`, text: fresh(SMS_WRITE).replace("{s}", g.story[g.side].name) } : null;
    case "pick":
      return { key: `pick-${k}`, text: fresh(SMS_PICK) };
    case "guess":
      return { key: `guess-${k}`, text: fresh(SMS_GUESS) };
    case "reveal": {
      const r = g.reveal;
      if (!r) return null;
      if (!r.author) return { key: `reveal-${k}`, text: "Ніхто нічого не написав, тож довелося мені. Соромтеся: у вас був цілий чат." };
      const right = r.guesses.filter((x) => x.on === r.author).length;
      const lines = r.frame && r.frame.fooled ? SMS_FRAME : !r.guesses.length ? SMS_FOOLED : !right ? SMS_CLEAN : right === r.guesses.length && right > 1 ? SMS_BUSTED : SMS_FOOLED;
      return { key: `reveal-${k}`, text: fresh(lines).replaceAll("{a}", name(byId, r.author)).replaceAll("{b}", name(byId, r.frame?.on)) };
    }
    default:
      return null; // Переписку читає сам екран, на голоси
  }
}

// ---------- «Матюкальна дуель» ----------

const CURSE_DIRT = [
  "Здавайте компромат! Пишіть одне про одного чесно, а де не вистачить правди, прибрешіть.",
  "Настав час ганебних секретів. У кожного на екрані двоє друзів, яких можна здати з тельбухами.",
];
const CURSE_WRITE = [
  "Набирайте повітря й бруду. Прокляття самі себе не напишуть.",
  "Пишіть самі, від душі. Порожньо в голові? Тисніть «Іскру», але бонусу за чуже не буде.",
  "Компромат лежить у вас на екрані. Гріх не скористатись.",
];
const CURSE_POISON = ["Підкиньте супернику слово, з яким доведеться щось робити. Чим дурніше, тим краще.", "Одне слово для суперника. Без нього до бар'єра не пустять. Не шкодуйте."];
const CURSE_SNAP = [
  "І що, оце так і проковтнути? Відгавкуйтесь! Зала, шепочіть підказки.",
  "Швидше, поки не охололо! Хто перший відгавкнеться, той виграє нічию.",
  "Відповідь де? Собака під вікном і та вже щось сказала б!",
];
const CURSE_MUTE = ["Обоє мовчать. Навіть ворона відвернулась.", "Тиша. Таке прокляття нічим було крити."];
const CURSE_VOTE = [
  "Зала, хто влучив болючіше?",
  "Чиї слова ви б викарбували на під'їзді? Голосуйте!",
  "Секунданти, ваше слово. Хто вистояв, а кому нести лопату?",
];
const CURSE_DOWN = [
  "{b} лягає. Капелюх окремо, гідність окремо.",
  "Влучання! {b} дивиться в небо й переглядає своє життя.",
  "Земля приймає ще одне тіло: {b}. {a} навіть не спітніє.",
  "{a} стоїть, {b} лежить. Класика світанку.",
  "Готово. {b}, від такого не лікують, з таким живуть.",
];
const CURSE_BOTH = [
  "Обоє полягли! Ворона вже кличе родичів.",
  "Лягли синхронно. Хоч на олімпіаду, якби там за таке давали медалі.",
];
const CURSE_FAST = [
  "Голоси порівну, але {a} має швидший язик. {b} лягає.",
  "Зала вагалась, а {b} довго думає. От і лежить.",
];
const CURSE_BOMB = [
  "Динаміт запалено! {a} і {b}, перша літера {l}. Лайтеся, доки не бахнуло!",
  "{a} і {b}, гніт уже горить. Почнемо з літери {l}, а далі як пощастить.",
];
const CURSE_BOOM = [
  "Бабах! {b} тепер шматочками. {a} струшує попіл.",
  "Вибух! {b}, треба було лаятись швидше. Капелюх знайшли в сусідньому селі.",
  "Гніт скінчився, словниковий запас теж. {b} димить, {a} прикурює.",
  "Оце бахнуло! {b}, від тебе лишились тільки черевики й образа.",
];

/** «Магічна дуель»: що сталося з тим, у кого влучило. {a} — чиї чари, {b} — кому дісталось */
const MAGIC_DOWN: Record<CurseFx, string[]> = {
  toad: ["{b} квакає. Мухи з лівого боку, будь ласка.", "Була людина, стала жаба. {b}, болото за рогом."],
  ice: ["{b} стоїть у кризі. До літа відтане, до зарплати навряд.", "Чистий лід! {b}, хоч зараз у віскі."],
  float: ["{b} висить догори дриґом. З кишень уже сиплеться дрібне.", "{b} літає. Диспетчер у паніці, посадку не дають."],
  fire: ["{b} димиться. Шашлик буде за десять хвилин.", "Гаряче! {b}, від тебе вже можна прикурити."],
  slug: ["{b} плюється слимаками. Свіжі, домашні, налітай!", "Слимаки пішли! {b}, не стримуй, гірше буде."],
  pants: ["{b} світить трусами в сердечко. Тепер усе ясно з цією людиною.", "Штани полетіли на південь. {b}, труси гарні, мама купувала?"],
  tickle: ["{b} регоче й благає пощади. Пощади не буде.", "Залоскотано! {b}, дихай. Хоч інколи."],
  doom: ["{b} тепер привид. Комуналку все одно платити.", "Гаплик. {b} проходить крізь стіни, але не крізь співбесіди."],
  goose: ["{b} тікає від гусака. Гусак срібний, а щипає по-справжньому.", "Патронус обрав жертву! {b}, прикривай тили."],
};
const MAGIC_WRITE = ["Вигадайте назву закляття, а до неї добірної лайки. Паличкою в око не тицяти.", "Чаклуйте своїми словами. Міністерство магії сьогодні п'яне, штрафів не буде."];
const MAGIC_CLASH = ["Промені зіткнулись! Обводьте руни, хто точніше й швидше. Зала, підживлюйте своїх!", "Паличка на паличку! Малюйте руни, поки не засмажило!"];
const MAGIC_VOTE = ["Зала, чиї чари дужчі?", "Обоє вже красиві. Кого лишаємо зачаклованим?", "Голосуйте! Комусь ходити так до наступної ночі."];
const MAGIC_BOTH = ["Дістали обоє! Лікарня магічних травм каже, що місць нема.", "Нічия. Обоє зачакловані, обоє самі винні."];
const MAGIC_BOMB = [
  "Зілля закипає! {a} і {b}, перша літера {l}. Лайтеся, доки не рвонуло!",
  "{a} і {b}, колба вже гаряча. Почнемо з літери {l}, а далі як забулькає.",
];
const MAGIC_BOOM = ["Рвонуло! {b} у зеленому слизі, а {a} й мантію не забруднює.", "Зілля рвонуло, а в руках його тримає {b}. Відмиватись до наступної повні."];

/** Як назвати літеру вголос */
const LETTER: Record<string, string> = { б: "бе", в: "ве", г: "ге", д: "де", ж: "же", з: "зе", к: "ка", л: "ел", м: "ем", н: "ен", о: "о", п: "пе", р: "ер", с: "ес", т: "те", у: "у", х: "ха", ц: "це", ч: "че", ш: "ша" };

export function curseLine(g: CursePublic, byId: Names): Line | null {
  const who = (id: string | undefined) => (id === CURSE_NPC ? CURSE_NPC_NAME : name(byId, id));
  const at = `${g.phase}-${g.round}-${g.duel}`;
  const d = g.duels[g.duel];
  const fill = (s: string, a: string | undefined, b: string | undefined) => s.replaceAll("{a}", who(a)).replaceAll("{b}", who(b));
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: g.magic
          ? "Магічна дуель! Та сама галявина, тільки опівночі. Самі вигадуєте закляття й самі пишете прокляття, а друзі зливають вам компромат на суперника. Потім промені схрещуються: хто точніше обведе руни, той і дужчий. Хто програє, цілу наступну ніч квакатиме або цокотітиме зубами."
          : g.totalRounds === 3 && g.kind === "bomb"
            ? "Матюкальна дуель, самий динаміт! Гніт горить, на екрані літера. Пишете лайку на цю літеру, і динаміт уже в руках суперника. Коли вибухне, не знає ніхто."
            : "Матюкальна дуель! Світанок, туман, двоє у фраках. Друзі зливають компромат на суперника, а прокляття ви пишете самі. Поки вас клянуть, тримайте капелюх. Потім відгавкуйтесь, а зала шепоче підказки. А наостанок по руках піде динаміт.",
      };
    case "dirt":
      return { key: "dirt", text: fresh(CURSE_DIRT) };
    case "roundIntro": {
      const cursed = g.duels.flatMap((x) => [x.a, x.b]).filter((f) => f.hex);
      const no = g.magic ? `Ніч ${["перша", "друга", "третя"][g.round - 1] ?? g.round}.` : g.totalRounds > 1 ? `Світанок ${["перший", "другий", "третій"][g.round - 1] ?? g.round}.` : "";
      const what = {
        write: "Дивіться, хто ваша пара й чого ця людина соромиться.",
        poison: "Спершу підкиньте супернику слово. Без нього до бар'єра не випустять.",
        bomb: g.magic ? "Сьогодні в руках кипить зілля. Лайка на літеру, і воно вже в суперника." : "Сьогодні з динамітом. Лайка на літеру, і він уже в руках суперника.",
      }[g.kind];
      return { key: at, text: [no, g.multiplier > 1 ? "Останній раунд, бали подвоєно." : "", what, cursed.length ? `Ще не відпустило: ${cursed.map((f) => who(f.id)).join(", ")}.` : ""].filter(Boolean).join(" ") };
    }
    case "poison":
      return { key: at, text: fresh(CURSE_POISON) };
    case "write":
      return { key: at, text: fresh(g.magic ? MAGIC_WRITE : CURSE_WRITE) };
    case "snap":
      return { key: at, text: fresh(CURSE_SNAP) };
    case "clash":
      return g.clash?.winner === null ? { key: at, text: fresh(MAGIC_CLASH) } : null;
    case "vote":
      return { key: at, text: `${!g.magic && d && !d.a.snap && !d.b.snap ? `${fresh(CURSE_MUTE)} ` : ""}${fresh(g.magic ? MAGIC_VOTE : CURSE_VOTE)}` };
    case "bomb":
      return d && g.bomb && !g.bomb.lines.length ? { key: at, text: fill(fresh(g.magic ? MAGIC_BOMB : CURSE_BOMB), d.a.id, d.b.id).replace("{l}", LETTER[g.bomb.letter] ?? g.bomb.letter) } : null;
    case "fall": {
      if (!g.fall || !d) return null;
      if (g.fall.down.length > 1) return { key: at, text: fresh(g.magic ? MAGIC_BOTH : CURSE_BOTH) };
      const [up, down] = g.fall.down[0] === d.a.id ? [d.b, d.a] : [d.a, d.b];
      if (g.fall.by === "bomb") return { key: at, text: fill(fresh(g.magic ? MAGIC_BOOM : CURSE_BOOM), up.id, down.id) };
      if (up.spell) return { key: at, text: `${g.fall.by === "clash" ? "Голоси порівну, вирішив дужчий промінь. " : ""}${fill(fresh(MAGIC_DOWN[up.spell.fx]), up.id, down.id)}` };
      return { key: at, text: fill(fresh(g.fall.by === "snap" ? CURSE_FAST : CURSE_DOWN), up.id, down.id) };
    }
    default:
      return null; // Прокляття й відповіді виголошує сам екран
  }
}

const CURSE_CALL = ["До бар'єру! {a} і {b}.", "Панове, рупори напоготові. {a} і {b}, сходьтесь!", "Туман розходиться. На галявині {a} і {b}."];
const MAGIC_CALL = ["Палички готуй! {a} і {b}.", "Північ. Сова на місці. {a} і {b}, сходьтесь!", "Мантії розправити, труси перевірити. {a} і {b}, до бар'єра!"];
/** Виклик до бар'єра перед самими прокляттями */
export function curseCall(g: CursePublic, byId: Names): string {
  const d = g.duels[g.duel];
  const who = (id: string) => (id === CURSE_NPC ? CURSE_NPC_NAME : name(byId, id));
  return fresh(g.magic ? MAGIC_CALL : CURSE_CALL).replace("{a}", who(d.a.id)).replace("{b}", who(d.b.id));
}

// ---------- «Що це за звук?» ----------

const NOISE_PICK = [
  "За двері йде {n}. Якщо що, ми нічого не чули.",
  "{n}, прошу за двері. Стінки тонкі, сусіди готові.",
  "Далі виступає {n}. Покладіть вухо на стінку.",
  "{n}, обирайте картку. Соромитись будемо потім, усі разом.",
];
const NOISE_PICK2 = ["За двері йдуть {n}. Удвох. Ми нікого не засуджуємо.", "{n}, двері ваші. Постарайтесь дихати в такт.", "Наступні за дверима {n}. Консьєржка вже вийшла послухати."];
/** Хтось подумав про те саме, а там було пристойне */
const NOISE_FOOLED = [
  "Це {t}. А ви про що подумали?",
  "Насправді {t}. Зала, помийте вуха. І думки.",
  "{t}. Просто {t}! Дехто з вас виріс у дивному під'їзді.",
  "Двері відчинено, а там {t}. Розходьтесь, збоченці.",
];
const NOISE_CLEAN = ["За дверима було ось що: {t}.", "Правильна відповідь: {t}. Дуже життєво.", "{t}. Тепер я чую це щоразу, як заплющу очі.", "Так звучить {t}. Запам'ятайте й забудьте."];
const NOISE_NONE = ["Ніхто не вгадав. А було так: {t}.", "Це мало бути схоже на таке: {t}. Мало бути."];
const NOISE_THAT_LINES = ["А ось цього разу там справді було ТЕ САМЕ. Вітаю всіх зіпсованих!", "Двері відчинено, і там саме те, про що всі подумали. Зачиняємо, зачиняємо!"];

export function noiseLine(g: NoisePublic, byId: Names): Line | null {
  const who = g.cast.map((id) => name(byId, id)).join(" і ");
  const at = `${g.round}-${g.turn}`;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Що це за звук? Телефон таємно каже, що озвучити: штангіста, гострий борщ, масаж. Заходите за двері й видаєте це самими звуками, без жодного слова. Запис можна пустити за стінкою чи з підвалу. А зала під дверима вгадує, що там насправді. Якщо хтось подумає про те саме, бали тому, хто озвучує.",
      };
    case "roundIntro":
      return {
        key: `round-${g.round}`,
        text: `${g.multiplier > 1 ? "Останнє коло, бали подвоєно. " : ""}${g.kind === "duet" ? "Тепер за двері йдуть по двоє. Одна сцена, дві ролі, стогнати разом." : g.round > 1 ? "Знову по одному. Голос уже розігрітий, сором уже скінчився." : "Починаємо по одному. Решта підслуховує."}`,
      };
    case "pick":
      return { key: `pick-${at}`, text: fresh(g.cast.length > 1 ? NOISE_PICK2 : NOISE_PICK).replaceAll("{n}", who) };
    case "reveal": {
      const r = g.reveal;
      if (!r) return null;
      const picks = Object.values(r.guesses);
      const lines = r.right === r.that ? NOISE_THAT_LINES : picks.includes(r.that) ? NOISE_FOOLED : picks.includes(r.right) ? NOISE_CLEAN : NOISE_NONE;
      const t = g.options[r.right];
      return { key: `reveal-${at}`, text: fresh(lines).replace(/^\{t\}/, t).replaceAll("{t}", t.charAt(0).toLocaleLowerCase("uk") + t.slice(1)) };
    }
    case "best":
      return { key: "best", text: "А тепер найпідозріліший звук вечора. Діставайте серветки." };
    default:
      return null; // Поки стогнуть за дверима, ведучий мовчить
  }
}

// ---------- «Відгук на одну ніч» ----------

const REVIEW_WRITE = ["Пишемо. Чесно, від серця й без імен.", "Час писати. Покупці чекають правди, а отримають вас.", "Телефони до рук. Сором відкласти на потім."];
const REVIEW_REPLY = ["А тепер ви служба підтримки. Хамте ввічливо.", "Магазин відповідає. Клієнт завжди правий, просто дурний.", "Черга магазину виправдовуватись. Гроші не повертаємо."];
const REVIEW_ASK = ["Що ж то була за ніч?", "Ну й про що це насправді?", "Згадуйте, з ким таке було. Мовчки.", "Обирайте ніч. І не дивіться так на автора."];
const REVIEW_SUBTLE = ["{t}! Дехто зрозумів, дехто ще чистий душею.", "Так, це було ось що: {t}. Натяк тонкий, а сором товстий.", "{t}. Хтось упізнав і тепер ховає очі."];
const REVIEW_ALL = ["{t}. Упізнали всі. Звідки такий досвід?", "Усі здогадались: {t}. Тонкість не доставили, шукайте у відділенні.", "{t}! Одностайно. Підозріло одностайно."];
const REVIEW_NONE = ["Ніхто не вгадав. А було ось що: {t}.", "{t}! Зала думала про гірше. Набагато гірше.", "Правильна відповідь: {t}. Із такими натяками лише в розвідку."];

export function reviewLine(g: ReviewPublic): Line | null {
  const at = `${g.round}-${g.turn}`;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Відгук на одну ніч! Кожному випадає товар, його бачать усі, і таємна ніч, про яку більше ніхто не знає. Пишете відгук, начебто на пилосос, а насправді про ту саму ніч. Слова, що її видають, заборонено. Я зачитаю, а зала вгадає, що то було. Найбільше балів, коли впізнали, але не всі.",
      };
    case "roundIntro":
      return {
        key: `round-${g.round}`,
        text: `${g.multiplier > 1 ? "Останнє замовлення, бали подвоєно. " : ""}${g.withReply ? "Цього разу на кожен відгук відповідатиме магазин. Тобто хтось із вас." : "Замовлення прибули. Розбирайте товар і згадуйте ніч."}`,
      };
    case "write":
      return { key: `write-${g.round}`, text: fresh(REVIEW_WRITE) };
    case "reply":
      return { key: `reply-${g.round}`, text: fresh(REVIEW_REPLY) };
    case "guess":
      return { key: `guess-${at}`, text: fresh(REVIEW_ASK) };
    case "reveal": {
      const r = g.reveal;
      if (!r) return null;
      const picks = Object.values(r.guesses);
      const hits = picks.filter((x) => x.i === r.right).length;
      const t = g.options[r.right].replace(/[«»]/g, "");
      const line = fresh(!hits ? REVIEW_NONE : hits === picks.length ? REVIEW_ALL : REVIEW_SUBTLE);
      return { key: `reveal-${at}`, text: line.replace(/^\{t\}/, t).replaceAll("{t}", t.charAt(0).toLocaleLowerCase("uk") + t.slice(1)) };
    }
    default:
      return null; // Відгук зачитує сам екран, рядок за рядком
  }
}

const LT_BUILD = [
  "Ставте деталі. Планувати марно, але виглядає солідно.",
  "Кожен зараз когось підставляє. Можливо, себе.",
  "Оберіть жолоб і деталь. Далі думатиме автомат, у нього це виходить гірше.",
  "Тихенько крутимо гайки. Чужий задум дізнаєтесь, коли буде пізно.",
  "Інженери, до роботи! Диплом не потрібен, совість теж.",
];
const LT_FIRE = ["Залп!", "Сипте!", "Поїхали, і хай щастить кілочкам!", "Відкриваю жолоби!", "Кульки пішли, відповідальність теж!"];
const LT_JACKPOT = ["{w} зриває джекпот! Розрахунок? Не смішіть мене.", "Є джекпот! {w}, вдавай, що так і треба.", "{w} і джекпот. Решта, запам'ятайте це обличчя.", "Найдорожча лунка, і там {w}. Автомат явно підкупили."];
const LT_HOLE = ["{w} годує яму. Яма вдячна.", "Кулька додому не повернеться. {w}, співчуваю. Ні, не дуже.", "{w} знаходить єдину діру, якої всі уникали.", "Мінус! {w} робить внесок у розвиток ям."];
const LT_THIEF = ["{w} краде просто на очах. Обібрано: {m}.", "Лунка-злодій працює на гравця {w}. {m}, перевір кишені.", "{m}, а де бали? {w} щось знає."];
const LT_EMPTY = ["Автомат обібрав усіх. Рахую це найчеснішим результатом.", "Усі в нулі! Стільки зусиль, щоб нічого не сталося."];
const LT_END = ["Залп забирає {w}. Майстерність? Ні. Але звучить гарно.", "Попереду {w}, внизу {l}. Гравітація нікого не любить.", "Найбільше насипало сюди: {w}. Кому не насипало, той {l}.", "{w} виграє в автомата. {l} програє гравітації."];

/** «пружина, магніт і нора»: однакові деталі називаємо раз */
function ltList(kinds: string[]): string {
  const names = [...new Set(kinds)];
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} і ${names[names.length - 1]}`;
}

export function lototronLine(g: LtPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Лототрон! Згори сиплються кульки, внизу лунки: десь багато балів, а десь яма. Перед залпом кожен потай ставить на поле одну деталь і обирає жолоб для своїх кульок. Деталі лишаються до кінця, тож автомат щоразу дурнішає. А якщо кулька летить не туди, гупніть кулаком по телефону. Один раз за залп.".replace("одну деталь", g.mode === "mess" ? "дві деталі" : "одну деталь"),
      };
    case "roundIntro": {
      const e = g.event ? ` ${LT_EVENTS[g.event].title}: ${LT_EVENTS[g.event].text.charAt(0).toLocaleLowerCase("uk")}${LT_EVENTS[g.event].text.slice(1)}.` : "";
      return { key: `round-${g.round}`, text: `${g.multiplier > 1 ? "Останній залп, усе подвійне! " : g.round === 1 ? "Перший залп. Гляньте на лунки: червона найдорожча, чорні забирають. " : "Лунки перемішано. "}${e}`.trim() };
    }
    case "build":
      return { key: `build-${g.round}`, text: fresh(LT_BUILD) };
    case "reveal": {
      const kinds = g.fresh.map((s) => g.parts.find((p) => p.spot === s)).filter((p) => !!p).map((p) => LT_PARTS[p.kind].title.toLocaleLowerCase("uk"));
      return kinds.length ? { key: `reveal-${g.round}`, text: `Нове на полі: ${ltList(kinds)}.${g.bumped.length ? " Хтось ділив одне місце, і деталь відлетіла." : ""}` } : null;
    }
    case "drop": {
      const n = [...g.notes].reverse().find((x) => x.kind === "jackpot" || (x.kind === "thief" && x.whom) || (x.kind === "hole" && x.id % 2 === 0));
      if (!n) return { key: `fire-${g.round}`, text: fresh(LT_FIRE) };
      const line = fresh(n.kind === "jackpot" ? LT_JACKPOT : n.kind === "thief" ? LT_THIEF : LT_HOLE);
      return { key: `note-${g.round}-${n.id}`, text: line.replaceAll("{w}", name(byId, n.who)).replaceAll("{m}", name(byId, n.whom)) };
    }
    case "roundEnd": {
      const r = g.result;
      if (!r) return null;
      const key = `end-${g.round}`;
      if (r[0].score <= 0) return { key, text: fresh(LT_EMPTY) };
      if (r[1].place === 1) return { key, text: "Порівну! Автомат вирішив нікого не ображати. Дивно, він зазвичай ображає." };
      return { key, text: fresh(LT_END).replaceAll("{w}", name(byId, r[0].id)).replaceAll("{l}", name(byId, r[r.length - 1].id)) };
    }
    default:
      return null;
  }
}

const TT_BET = [
  "Каса працює. Ставте серцем, головою вже пізно.",
  "Три квитки, четверо бійців, нуль гарантій.",
  "Фаворит дає копійки, аутсайдер дає надію. І рідко гроші.",
  "Обирайте мудро. Або найсмішнішого, теж стратегія.",
  "Шанси чесні: цей бій прокрутили сто шістдесят разів. Без вашої допомоги.",
];
const TT_CLOSED = ["Каси зачинено. Тепер уся надія на кишені.", "Ставки зроблено. Ану, хто тут найчесніший?", "Квитки здано, совість теж. Починаємо!"];
const TT_GO = ["Бій!", "Гонг! Роботи б'ються, глядачі вдають, що ні до чого.", "Почали! Руки з кишень не виймаємо, я все бачу."];
const TT_OUT = ["{a} добиває, {b} вибуває.", "{b} іде на запчастини. Дякуємо, {a}.", "Мінус один: {b}. Квитки можна викидати.", "{b} більше не з нами. {a} навіть не озирається."];
const TT_OUT_SELF = ["{b} вибуває. Сам не зрозумів, від чого.", "{b} усе. Без жодної допомоги, ага."];
const TT_PIT = ["{b} летить у яму! Там, кажуть, тепло.", "Яма зголодніла, і {b} якраз до речі."];
const TT_BOOM = ["Ой, каністра. Впала сама, звісно.", "Бабах! І знову ніхто нічого не бачив.", "Каністра в гаражі, що могло піти не так?"];
const TT_HEAL = ["Гайковий ключ! З неба, як завжди.", "{b} лагодиться. Хтось тут має улюбленців.", "{b} як новенький. Майже. Якщо не придивлятися.", "Запчастини прилетіли самі. {b} не ставить запитань."];
const TT_RAGE = ["{b} п'є енергетик. Тримайте двері.", "Хто дав цьому роботові енергетик? {b} уже не відповідає.", "{b} більше не спить. Ніколи.", "Банка порожня, {b} гуде. Відійдіть від сітки."];
const TT_BRIBE = ["{b} бере конверт. Спорт переміг, шкода, що не сьогодні.", "Хабар! {b} раптом цінує мир.", "{b} рахує купюри. Бійка почекає.", "{b} має нових друзів і товстий конверт."];
const TT_WIN_DOG = ["{a} перемагає! Коефіцієнт {s}, і хтось зараз дуже багатий.", "Аутсайдер! {a}! Я вимагаю перерахунку, перевірки й лікаря."];
const TT_WIN_FAV = ["{a} перемагає. Усі знали, але дехто все одно ставив на інших.", "Фаворит не підвів: {a}. Каса платить дрібними."];
const TT_WIN = ["{a} стоїть останнім. Решта лежить, але теж у різних місцях.", "Перемагає {a}! Вітаємо всіх причетних."];

export function toteLine(g: TtPublic, byId: Names): Line | null {
  const bot = (i: number) => TT_BOTS[g.fighters[i]?.bot]?.name ?? "";
  const say = (key: string, lines: string[], a = -1, b = -1) => ({ key, text: fresh(lines).replaceAll("{a}", bot(a)).replaceAll("{b}", bot(b)) });
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Тоталізатор! Четверо роботів б'ються самі, без вашої участі. Принаймні офіційно. Ви ставите на них по три квитки: що слабший боєць, то більше платить каса. А поки йде бій, можна потай підкинути на арену каністру, магніт чи гайковий ключ. Хто це робить, ми дізнаємось аж наприкінці.",
      };
    case "roundIntro": {
      const a = TT_ARENAS[g.arena];
      const list = g.fighters.map((f) => TT_BOTS[f.bot].name);
      return { key: `round-${g.round}`, text: `${g.multiplier > 1 ? "Фінал, виграш подвійний! " : ""}На арені ${list.slice(0, 3).join(", ")} і ${list[3]}.${g.arena === "garage" ? "" : ` ${a.title}: ${a.text.charAt(0).toLocaleLowerCase("uk")}${a.text.slice(1)}.`}` };
    }
    case "bet":
      return say(`bet-${g.round}`, TT_BET);
    case "ready":
      return say(`ready-${g.round}`, TT_CLOSED);
    case "fight": {
      const n = [...g.notes].reverse().find((x) => ["out", "pit", "boom", "heal", "rage", "bribe"].includes(x.kind));
      if (!n) return g.notes.length ? null : say(`go-${g.round}`, TT_GO);
      const lines = { out: n.by >= 0 ? TT_OUT : TT_OUT_SELF, pit: TT_PIT, boom: TT_BOOM, heal: TT_HEAL, rage: TT_RAGE, bribe: TT_BRIBE }[n.kind as "out"];
      return say(`note-${g.round}-${n.id}`, lines, n.by, n.who);
    }
    case "roundEnd": {
      const w = g.fighters.findIndex((f) => f.place === 1);
      if (w < 0 || !g.result) return null;
      const odds = g.fighters[w].odds;
      const line = say(`end-${g.round}`, odds >= 4 ? TT_WIN_DOG : odds < 2 ? TT_WIN_FAV : TT_WIN, w);
      const top = g.result[0];
      const rich = top.points > 0 ? ` Найбільше в касі отримує ${name(byId, top.id)}: ${top.points}.` : " Каса не платить нікому. Каса щаслива.";
      return { key: line.key, text: line.text.replaceAll("{s}", String(odds).replace(".", " і ")) + rich };
    }
    default:
      return null;
  }
}

// ---------- «Градус маразму» ----------

const GM_MAKE = {
  draw: ["Малюйте! І пам'ятайте: сім з десяти — це не десять.", "Олівці до бою. Градус тримаємо в таємниці.", "Малюйте чесно, на свій градус. Талант тут тільки заважає."],
  text: ["Пишіть! Цифри під забороною, натяки під питанням.", "Одне речення на точний відсоток. Наука ще такого не бачила.", "Добираємо слова, як сіль у борщ: обережно."],
};
const GM_ALL = ["Точно в ціль! Усі! Це вже не гра, це секта.", "Усі влучили. Ви там домовились чи просто давно дружите?"];
const GM_NONE = ["Усі повз! Автор зараз пояснить. Або ні.", "Жодного влучання. Або це шедевр, або діагноз.", "Повз, повз і ще раз повз. Градус є, порозуміння немає."];
const GM_SOME = ["{who} влучає!", "Точно в позначку: {who}. Решті дякуємо за участь.", "{who} читає думки. Обережніше поруч."];
const GM_NEAR = ["Близько, але колба не пробачає.", "Майже. А майже, як відомо, на хліб не намажеш.", "Десь поруч. Як завжди."];
const GM_BURN = [" А чуйка підвела: {who}.", " Ставка згоріла, димить: {who}.", " {who} і чуйка тепер не розмовляють."];

export function gradusLine(g: GmPublic, byId: Names): Line | null {
  const w = g.work;
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: `Градус маразму! Кожен отримує завдання і таємний градус: намалювати щось миле на три з десяти або жахливе на вісім. Роботи показую всім, а ви вгадуєте, на яку позначку цілився автор. Є певність? Ставте на чуйку: влучання дає тисячу, промах забирає п'ятсот. А у фіналі схрестимо дві речі в одну.`,
      };
    case "roundIntro":
      return { key: `round-${g.round}`, text: g.info!.mult > 1 ? `Фінал. Гібрид! ${g.info!.text}.` : `Раунд ${g.round}. ${g.info!.title}. ${g.info!.text}.` };
    case "make":
      return { key: `make-${g.round}`, text: fresh(GM_MAKE[g.info!.medium]) };
    case "guess": {
      if (!w) return null;
      const ask = w.task.other ? `${w.task.what} чи ${w.task.other}? І скільки чого?` : `Який тут градус ${w.task.trait}?`;
      return { key: `guess-${g.round}-${w.index}`, text: `${name(byId, w.author)}. ${w.text ? `${w.text}. ` : ""}${ask}` };
    }
    case "result": {
      if (!w || g.target === null) return null;
      const off = (x: { at: number }) => Math.abs(x.at - g.target!);
      const hits = g.guesses.filter((x) => off(x) <= GM_HIT);
      const burnt = g.guesses.filter((x) => x.bonus < 0);
      const lines = !g.guesses.length ? ["Ніхто не поставив позначки. Колба образилась."] : hits.length === g.guesses.length && hits.length > 1 ? GM_ALL : hits.length ? GM_SOME : g.guesses.every((x) => off(x) > GM_MISS) ? GM_NONE : GM_NEAR;
      const value = g.info!.scale === "ten" ? `${g.target / 10} з 10` : `${w.task.other ? `${w.task.what}: ` : ""}${g.target}%`;
      const quip = fresh(lines).replace("{who}", list(byId, hits.map((x) => x.id)));
      const burn = burnt.length ? fresh(GM_BURN).replace("{who}", list(byId, burnt.map((x) => x.id))) : "";
      return { key: `result-${g.round}-${w.index}`, text: `${value}! ${quip}${burn}` };
    }
    default:
      return null;
  }
}

// ---------- «Пальцеплут» ----------

const PL_SEAT = ["Розсідайтесь по парах. Телефон на стіл, лікті куди вийде.", "Сідайте навпроти. Телефон між вами, перстені зняти, нігті пожаліти.", "По місцях! Друга рука відпочиває, їй ще тримати чай."];
const PL_SEAT_FINAL = ["Вирішальний раунд, бали подвійні. Хто програє, той розплутує.", "Останній раунд. Усе подвоюємо: і бали, і вузли."];
const PL_SLIP = ["{who}: {finger} зіскочив просто в {food}.", "{who}, {finger} поїхав. Відпустка в нього, мабуть.", "Усе, {finger} здався. {who}, поговоріть із ним удома."];
const PL_LATE = ["{who}: {finger} не встиг. Заблукав між тарілками.", "{who}, поки {finger} думав, {food} вистиг.", "Час вийшов, а {finger} ще в дорозі. {who}, буває."];
const PL_FULL = ["Меню скінчилося, а пальці на місці! Це вже не гра, це макраме.", "Двадцять чотири команди! Викличте когось, хай розв'яже."];
const PL_DRAW = ["Нічия. Обидва не встигли, зате разом.", "Ніхто не дотягнувся. Борщ у безпеці."];

export function plutLine(g: PlPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: `Пальцеплут! Сідаєте парами, між вами один телефон. Я командую: ложки, мізинець на червоне! Поставили палець, і вже не відпускайте. Покинута тарілка порожніє, тож тягнутися доведеться через чужі руки. ${g.duet ? "Тримаєтесь удвох: чий палець зірветься, той підведе обох." : "Чий палець зірветься або не встигне, той програє."}`,
      };
    case "seat": {
      const chef = g.chef ? ` На кухні ${name(byId, g.chef)}: замовляє кольори.` : "";
      return { key: `seat-${g.round}`, text: fresh(g.round > 1 && g.mult > 1 ? PL_SEAT_FINAL : PL_SEAT) + chef };
    }
    case "result": {
      const lost = g.tables.filter((t) => t.out && t.out.side !== null);
      const last = [...lost].sort((a, b) => b.out!.n - a.out!.n)[0];
      if (g.tables.some((t) => t.out?.why === "full")) return { key: `result-${g.round}`, text: fresh(PL_FULL) };
      if (!last) return { key: `result-${g.round}`, text: g.tables.every((t) => t.out?.why === "late") ? fresh(PL_DRAW) : "Розходимось миром. Пальці порахували?" };
      const o = last.out!;
      const text = fresh(o.why === "slip" ? PL_SLIP : PL_LATE)
        .replace("{who}", name(byId, last.ids[o.side!]))
        .replace("{finger}", o.finger === null ? "палець" : PL_FINGERS[o.finger].title)
        .replace("{food}", PL_COLORS[o.color ?? 0].into);
      const best = g.tables.length > 1 && g.duet ? ` Найдовше протримались: ${list(byId, [...last.ids])}.` : "";
      return { key: `result-${g.round}`, text: text + best };
    }
    default:
      return null;
  }
}

// ---------- «Переїзд» ----------

const MV_FIRST = ["Перша ходка, без сюрпризів. Бабуся просить обережно. Просила вона і вантажників, тепер їх немає.", "Перша ходка. Водій вийшов покурити й відвернувся. Починаймо.", "Перша ходка. Кузов порожній, совість чиста. Виправимо."];
const MV_LAST = "Остання ходка, усе вдвічі дорожче. Сервант також.";
const MV_COLLAPSE = ["Завал! {who}, з вас сервант.", "Купа поїхала! {who}, бабуся вже виписує чек.", "Це був ефект доміно. Автор: {who}. Рахунок за сервант туди ж.", "{who}, архітектура не ваше. Платіть за сервант."];
const MV_BROKE = ["Сервант розбито! {who}, це був подарунок на весілля.", "Дзень. Кришталь, сорок років, жодної подряпини. {who}, вітаємо.", "Сервант помер молодим. {who}, платіть."];
const MV_FELL = ["{thing} за бортом! {who}, запишемо.", "{thing} обирає асфальт. {who}, це на ваш рахунок.", "Мінус {thing}. {who}, сусіди вже дякують."];
const MV_GOOSE_FLY = ["Гусак пішов! Він проти.", "Увага, живий гусак! Маршрут знає тільки він.", "Летить гусак. Документів на нього немає."];
const MV_SERVANT_FLY = ["Обережно, сервант! Бабуся не дихає.", "Пішов сервант. Дихати через раз.", "Летить сервант. Хто вірує, саме час."];
const MV_GOOSE_GUILTY = ["Це гусак. Претензії до гусака.", "Винен гусак. Адвоката він уже вщипнув."];
const MV_GOOD = ["{best} сьогодні тримає цей переїзд на плечах.", "Найбільший заробіток цієї ходки: {best}. Меблям пощастило.", "{best}, вас узяли б у вантажники. Без співбесіди."];
const MV_CLEAN = "Нічого не випало! Бабуся перерахувала двічі.";

export function moveLine(g: MvPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: "Переїзд! Ліфт не працює, тому речі летять із дев'ятого поверху просто в кузов. Крутіть телефоном, як кермом, і річ повернеться разом із ним. Пальцем ведіть її вбік. Складайте щільно: дорогою буде міст, газ і гальма. Хто завалить купу, той платить за сервант.",
      };
    case "brief": {
      const t = g.twist && MV_TWISTS[g.twist];
      const base = t ? `${t.title}. ${t.text}.` : fresh(MV_FIRST);
      return { key: `brief-${g.round}`, text: g.mult > 1 ? `${MV_LAST} ${base}` : base };
    }
    case "bill": {
      const ids = Object.keys(g.gained).sort((a, b) => g.gained[b] - g.gained[a]);
      const worst = ids[ids.length - 1];
      const good = ids.length && g.gained[ids[0]] > 0 ? fresh(MV_GOOD).replace("{best}", name(byId, ids[0])) : "Ніхто нічого не заробив. Зате кузов чистий.";
      const bad = worst && g.gained[worst] < 0 ? ` А ${name(byId, worst)} поки що працює на сервант.` : !g.bills.length ? ` ${MV_CLEAN}` : "";
      return { key: `bill-${g.round}`, text: good + bad };
    }
    default:
      return null;
  }
}

/** Вигук на щойно виписане чи щойно скинуте; найважливіше — перше */
export function moveShout(g: MvPublic, byId: Names, bills: MvBill[], things: MvThing[]): string | null {
  const put = (lines: string[], b?: MvBill) => fresh(lines).replace("{who}", b ? list(byId, b.who) : "").replace("{thing}", b ? mvItem(b.kind).name : "");
  const b = bills.find((x) => x.why === "collapse") ?? bills.find((x) => x.kind === "servant") ?? bills[bills.length - 1];
  if (b) {
    if (!b.who.length) return fresh(MV_GOOSE_GUILTY);
    if (b.why === "collapse") return put(MV_COLLAPSE, b);
    if (b.why === "broke" && b.kind === "servant") return put(MV_BROKE, b);
    return b.why === "fell" ? put(MV_FELL, b) : null;
  }
  const fly = things.find((t) => t.kind === "servant") ?? things.find((t) => t.kind === "goose");
  return fly ? fresh(fly.kind === "goose" ? MV_GOOSE_FLY : MV_SERVANT_FLY) : null;
}

// ---------- «Цить!» ----------

const TSYT_RULES =
  "Ви — миші. Сир лежить на полицях, на шафі й просто на пузі у велетня, а нора внизу. Поки він хропе, бігайте. Замовк — слухає, тоді лише навшпиньки. Кнопку стрибка тримайте довше: опуститесь на хустці, тихо. Перестрибуйте мишоловки й нитки з дзвониками. А розплющить очі — завмріть.";
const TSYT_FIRST = ["Ніч перша, тиха. Далі мовчу, і лапам вашим того ж раджу.", "Перша ніч. Велетень хропе, сир чекає. Тільки не гупайте."];

export function tsytLine(g: TsytPublic, byId: Names): Line | null {
  switch (g.phase) {
    case "intro":
      return {
        key: "intro",
        text: pick(["Цить! Тут спить велетень, а ви, як завжди, прийшли голодні. ", "Цить! Нарешті гра, де тупотіти вміє кожен, а мовчки ходити — ніхто. "]) + TSYT_RULES,
      };
    case "prep": {
      const t = g.twist && TSYT_TWISTS[g.twist];
      return { key: `prep-${g.night}`, text: t ? `Ніч ${g.night === 2 ? "друга" : g.night === 3 ? "третя" : "перша"}. ${t.title}! ${t.text}.` : pick(TSYT_FIRST) };
    }
    case "morning": {
      const r = g.results[g.results.length - 1];
      if (!r) return null;
      const key = `morning-${g.night}`;
      const loud = name(byId, r.loud);
      const tail = loud && r.wakes ? pick([` Найгучніші лапи: ${loud}.`, ` За гуркіт дякуємо. Так, ${loud}, це про тебе.`, ` ${loud}, у слона хода легша.`]) : "";
      if (r.cheese >= r.quota) return { key, text: pick(["Комора повна! Хто б подумав, що ви вмієте ходити тихо.", "Сиру вистачить на всю зиму. Або до вечора, якщо чесно."]) + (r.wakes ? "" : " А велетень навіть вухом не повів!") + tail };
      if (r.how === "up") return { key, text: pick(["Велетень устав, дійшов до полиць і порахував сир. Ваші справи кепські.", "Доброго ранку, велетню! Це все вони, я нічого не казав."]) + tail };
      return { key, text: pick(["Світає. Сиру мало, зате скільки синців!", "Півень, ранок, порожня комора. Нагадує кінець місяця."]) + tail };
    }
    default:
      return null;
  }
}

// ---------- «Кріт у бригаді» ----------

const KR_RULES =
  "Копайте від депо вниз: за одним із трьох люків склад згущика. Але хтось у бригаді — переодягнений кріт, і тунель йому ні до чого. Хто заглядає за люк, може збрехати. Хто дістає догану, пише пояснювальну. Скінчаться ходи — перемогли кроти.";
const KR_WIN = ["Згущик! Справжній! Бригадо, діставайте ложки.", "Докопали! Хто б подумав, що сварка на кожному кроці допомагає.", "Є згущик! Кроти роблять вигляд, що радіють разом з усіма."];
const KR_DUD = ["{t}. Згущику нема, зате які спогади.", "{t}. Копали-копали й докопалися.", "За люком — {t}. Хтось тут казав, що знає дорогу."];
const KR_BOOM = ["{n} підриває тунель. Сподіваюся, так треба.", "Бабах! {n} пояснить це на планірці.", "{n} вважає, що тут було зайве. Земля погоджується."];
const KR_DEAD = ["{n} кладе завал. Рука здригнулася, звісно.", "Глухий кут від майстра. {n}, усі це бачать.", "{n} будує стіну посеред тунелю. Сміливе рішення."];
const KR_SCOLD = ["Догана! {t}, бери ручку й фантазуй.", "{n} має претензії. {t} має проблеми.", "{t}, вам папірець. Від {n} з любов'ю."];
const KR_YES = ["{n} каже, що там згущик. Очі чесні. Занадто чесні.", "{n} присягається: згущик там. Вірте на свій ризик."];
const KR_NO = ["{n} каже: порожньо. А чого тоді так посміхатися?", "{n} запевняє, що там нічого. Нам би таку впевненість."];
const KR_MUTE = ["{n} мовчить. Це теж свідчення.", "{n} без коментарів. Бригадо, робіть висновки."];
const KR_NIGHT = ["Відбій! Хто спить, той спить. Хто гризе — гризіть тихіше.", "Ніч. Кріт іде на роботу, решта нашорошує вуха.", "Гасимо світло. Якщо почуєте хрускіт, це не печиво."];
const KR_FELL = ["Доброго ранку. Тунелю поменшало.", "Уночі щось гупнуло, і ніхто нічого не знає. Класика.", "Ранок показав: сон у цій бригаді не всім до душі."];
const KR_QUIET = ["Усе на місці. Кріт або спить, або хитрує.", "Тиха ніч. Саме такі мене й лякають."];
const KR_COUNCIL = ["Планірка! Дивіться одне одному в очі й кажіть, де ви були.", "Планірка. Хто перший виправдовується, той найпідозріліший.", "Сідаємо, сперечаємось, пишемо догану. Порядок саме такий."];
const KR_GUILTY = ["{n}, вам догана. Готуйте пояснювальну.", "Бригада вирішила: {n}. Помилились чи ні, дізнаємось згодом.", "{n} отримує папірець. Якщо це помилка, кріт зараз щасливий."];
const KR_FREE = ["Нікого не покарали. Кріт зворушений.", "Голоси розбіглися. Демократія перемогла, тунель — навряд."];

export function kritLine(g: KrPublic, byId: Names): Line | null {
  const say = (lines: string[], n = "", t = "") => fill(fresh(lines), n, t);
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: pick(["Кріт у бригаді! Дивний колектив: усі копають, а тунель не довшає. ", "Кріт у бригаді! Пахне згущиком і зрадою. "]) + KR_RULES + (g.nights ? " А ночами тунель сам собою обвалюється. Принаймні так кажуть кроти." : "") };
    case "roles": {
      const n = g.moles === 1 ? "один кріт" : g.moles === 2 ? "двоє кротів" : "троє кротів";
      return { key: `roles-${g.round}`, text: g.round === 1 ? `Гляньте в телефон, хто ви. Серед вас ${n}. Не зітхайте так гучно, вас видно.` : `Нова зміна, нові зрадники. Кротів: ${g.moles}. Гляньте в телефон.` };
    }
    case "judge":
      return g.excuse?.text ? { key: `judge-${g.act?.id}-${g.excuse.who}`, text: `${g.excuse.text}. ${pick(["Вірите?", "І ми маємо в це повірити?", "Бригадо, ваше слово."])}` } : null;
    case "show": {
      const a = g.act;
      if (!a) return null;
      const key = `act-${g.round}-${a.id}`;
      const n = name(byId, a.who);
      if (a.opened !== undefined) {
        const h = g.hatches[a.opened];
        return { key, text: h === -1 ? fresh(KR_WIN) : say(KR_DUD, n, KR_DUDS[h ?? 0]) };
      }
      if (a.kind === "blast") return { key, text: say(KR_BOOM, n) };
      if (a.kind === "scold") return { key, text: say(KR_SCOLD, n, name(byId, a.target)) };
      if (a.kind === "xray" || a.kind === "map") {
        const c = g.claims.find((q) => q.who === a.who && q.hatch === a.hatch);
        return { key: `${key}-said`, text: say(!c ? KR_MUTE : c.yes ? KR_YES : KR_NO, n) };
      }
      if (a.kind === "tile" && g.cells.find((c) => c.x === a.x && c.y === a.y)?.dead) return { key, text: say(KR_DEAD, n) };
      return null;
    }
    case "night":
      return { key: `night-${g.round}-${g.night.n}`, text: fresh(KR_NIGHT) };
    case "dawn":
      return { key: `dawn-${g.round}-${g.night.n}`, text: fresh(g.night.fell ? KR_FELL : KR_QUIET) };
    case "council":
      return { key: `council-${g.round}-${g.night.n}`, text: fresh(KR_COUNCIL) };
    case "sentence":
      return { key: `sentence-${g.round}-${g.night.n}`, text: g.sentence?.who ? say(KR_GUILTY, name(byId, g.sentence.who)) : fresh(KR_FREE) };
    case "accuse":
      return { key: `accuse-${g.round}`, text: g.hatches.includes(-1) ? "Згущик наш. Лишилося з'ясувати, хто заважав. Позначте на телефоні!" : "Зміну закінчено, згущику катма. Хтось тут дуже старався. Хто? Позначте на телефоні!" };
    case "reveal": {
      const r = g.results[g.results.length - 1];
      return r ? { key: `reveal-${g.round}`, text: `Знімаємо костюми! ${r.moles.length > 1 ? "Кроти" : "Кріт"}: ${list(byId, r.moles)}.` } : null;
    }
    default:
      return null;
  }
}

// ---------- «Екскурсія з підставою» ----------

const TR_RULES =
  "Гід вигадує історію про безглуздий експонат і непомітно вставляє в неї три таємні слова. А ще має приманки, щоб ви схопили не те. Почули щось підозріле — тисніть на телефоні. ";
const TR_RULES_SOLO = "А після екскурсії впишіть підстави з телефона. Списку не буде, а спроб рівно стільки, скільки підставних слів.";
const TR_RULES_TEAMS =
  "Грають дві команди, екскурсії ведуть по черзі. Свої в залі знають таємні слова й допомагають гідові, а суперники потім гуртом вписують підстави з телефона. Аркуш один на команду, спроб рівно стільки, скільки слів. Хочете до інших — кнопка на телефоні.";
const TR_PREP = [
  "Під простирадлом шедевр. Принаймні так сказано в накладній. {n} готує розповідь, а ви обирайте питання наосліп.",
  "Наступна зала! {n} зараз дізнається, що там, і пошкодує. Обирайте гідові питання.",
  "{n}, у тебе пів хвилини, щоб стати мистецтвознавцем. Решта, підготуйте незручні питання.",
  "Просимо тиші. {n} терміново вигадує історію мистецтв. Зала, оберіть питання.",
];
const TR_GO = ["Простирадло геть! {t}. Слово має {n}.", "Перед вами «{t}». {n}, викручуйся.", "«{t}»! {n}, розповідай, ми вже боїмося."];
const TR_GUESS = ["Дякуємо за цю дивну лекцію. А тепер: які слова були підставними?", "Екскурсію завершено, підозри лишилися. Пишіть їх на телефоні.", "Хтось тут явно забалакував нам зуби. Де були таємні слова?"];
const TR_ALL_HID = ["Ніхто нічого не помітив! З таким обличчям тільки в політику.", "Повз вуха пройшло все. Сторож і той слухав уважніше."];
const TR_SOME = ["Дещо проскочило. Зала почервоніла, гід видихає.", "Не все, але дещо сховати вдалося. Непогано як на музей."];
const TR_NONE = ["Зала почула все. Це була не екскурсія, а зізнання.", "Усі підстави розкрито. Музей просить здати уніформу."];
const TR_SILENT = ["Жодного таємного слова не прозвучало. Зате хвилина мистецтва нам не завадила."];

export function tourLine(g: TrPublic, byId: Names): Line | null {
  const n = list(byId, g.guides);
  const say = (lines: string[], t = "") => fill(fresh(lines), n, t);
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: pick(["Екскурсія з підставою! Вхід вільний, вихід через сувенірну крамницю. ", "Ласкаво просимо до музею, якого немає в жодному путівнику. "]) + TR_RULES + (g.teams ? TR_RULES_TEAMS : TR_RULES_SOLO) };
    case "prep":
      return { key: `prep-${g.tour}`, text: say(TR_PREP) };
    case "talk": {
      // За гіда-бота говорить ведучий; людину не перебиваємо
      if (g.line) return { key: `say:${g.line.n}`, text: g.line.text };
      const bot = byId.get(g.talker ?? "")?.bot;
      if (bot && g.question) return { key: `say:q${g.question.n}`, text: `Питання із зали. ${g.question.text}` };
      return bot || g.question ? null : { key: `go-${g.tour}`, text: say(TR_GO, trExhibit(g.exhibit)?.title ?? "") };
    }
    case "guess":
      return { key: `guess-${g.tour}`, text: fresh(TR_GUESS) };
    case "check": {
      const r = g.reveal;
      return r ? { key: `check-${g.tour}`, text: `Таємні слова: ${r.secret.map((i) => g.words[i]).join(", ")}.` } : null;
    }
    case "score": {
      const r = g.result;
      return r ? { key: `score-${g.tour}`, text: fresh(!r.said ? TR_SILENT : r.hidden === r.total ? TR_ALL_HID : r.hidden ? TR_SOME : TR_NONE) } : null;
    }
    default:
      return null;
  }
}

// ---------- Перша приватна мемарня ----------

const MEM_RULES =
  "Кожному в чан падає картинка, а ви за обмежений час придумуєте до неї підписи. Потім меми виходять сюди без імені, і всі, крім автора, ставлять міцність на телефонах: від води до вибуху. Що міцніше, то більше балів. В останній варці бали подвійні, і в підпис треба сховати таємний інгредієнт.";
const MEM_RULES_PHOTOS =
  "Спершу здайте по два фото: вони дістануться іншим, а вам прийде чужий знімок. Придумуйте підписи, поки йде час. Потім меми виходять сюди без імені, і всі, крім автора, ставлять міцність на телефонах: від води до вибуху. В останній варці бали подвійні, і треба сховати в підпис таємний інгредієнт.";
const MEM_OWN = ["Чани повні, голови порожні. Почали!", "Кожному своя картинка й своя ганьба. Варимо!", "Картинки роздано. Пишіть так, наче це побачить ваша бабуся. І таки пишіть.", "Поїхали. Якщо підпис смішить лише вас, це теж діагноз."];
const MEM_SAME = ["Тепер картинка одна на всіх. Зараз стане видно, хто тут смішний, а хто просто поруч стояв.", "Один чан на всю компанію. Відмовка «мені погана картинка трапилась» більше не працює.", "Спільна картинка. Якщо вийде однаково, значить, ви забагато часу проводите разом."];
const MEM_STRONG = ["Остання варка, бали подвійні. Таємний інгредієнт: {t}. Сховайте його так, щоб було смішно, а не як завжди.", "Міцна! Усе вдвічі дорожче, як у житті. У підписі має бути {t}.", "Фінальна варка. Інгредієнт дня: {t}. Не питайте навіщо, я тут лише бурчу."];
const MEM_SNAP = ["Дві фотографії з кожного. Кіт, капець, холодильник: що довкола, те й сировина.", "Здавайте знімки. Обличчя друзів теж годяться, якщо дружба вже нічого не варта."];
const MEM_WATER = ["Вода. Чиста, джерельна вода. Нею можна поливати фікус.", "Тиша в залі. Навіть холодильник засоромився гудіти.", "Це не мем, це крик про допомогу. І той невиразний.", "Нуль градусів. Такий підпис і дітям можна. І рибкам."];
const MEM_WEAK = ["Слабеньке. Хтось видихнув носом, і на тому дякуємо.", "Пінка є, а під пінкою, як завжди, порожньо.", "На трійку. Нагадує шкільні роки декого з присутніх.", "Не соромно. Але й розказувати не варто."];
const MEM_GOOD = ["Оце вже гріє! Хтось тут часом буває смішним.", "Міцне. Сусіди за стіною теж хочуть знати, з чого регіт.", "Дуже добре. Підозріло добре як на цю компанію.", "Є смак, є піна, є за що соромитись завтра."];
const MEM_BOOM = ["Вибух! Стелю білитимете самі.", "Корок у люстрі, зала під столом. Оце варка!", "Нарешті талант! Шкода, що грошей за таке не платять.", "Міцніше просто нема куди. Пожежну вже викликано."];
const MEM_USED = [" І {t} на місці, рецепт дотримано.", " Ще й інгредієнт усередині. Кухар року."];
const MEM_ROUND = ["Мем варки: {n}! Решта теж старалася, кажуть.", "Найміцніше цього разу варить {n}. Решті радимо менше закусювати."];
const MEM_ROUND_TIE = ["Найміцніших одразу кілька: {n}. Чокніться й розійдіться.", "Нічия! {n} ділять полицю. Без бійки, скло дороге."];
const MEM_FLAT = ["Уся варка пішла в каналізацію. Там, до речі, теж не сміялись.", "Жодного градуса. Ви це пили зранку чи писали?"];
const MEM_EMPTY = ["Чани порожні. Дивовижна єдність: нічого не вигадав ніхто.", "Жодного мему. Записую вас у тверезі дегустатори."];
const MEM_CELLAR = ["Найвитриманіше за вечір. Решту знайдете в телефонах: зберігайте, показуйте, заперечуйте авторство.", "Ось що лишиться після вас нащадкам. Меми можна забрати на телефон, совість — ні."];

export function memLine(g: MemPublic, byId: Names): Line | null {
  const m = g.meme;
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: pick(["Вітаємо в першій приватній мемарні! ", "Перша приватна мемарня відчиняє чани! "]) + (g.mode === "photos" ? MEM_RULES_PHOTOS : MEM_RULES) };
    case "snap":
      return { key: "snap", text: fresh(MEM_SNAP) };
    case "brew":
      return { key: `brew-${g.round}`, text: fill(fresh(g.kind === "own" ? MEM_OWN : g.kind === "same" ? MEM_SAME : MEM_STRONG), "", g.ingredient ?? "") };
    case "taste":
      return m ? { key: `say:${m.n}`, text: m.texts.filter(Boolean).map((t) => (/[.!?…:]$/.test(t) ? t : `${t}.`)).join(" ") } : null;
    case "pour": {
      if (!m) return null;
      const used = m.used ? fill(fresh(MEM_USED), "", g.ingredient ?? "") : "";
      return { key: `pour-${m.n}`, text: fresh(m.avg < 0.6 ? MEM_WATER : m.avg < 1.4 ? MEM_WEAK : m.avg < 2.4 ? MEM_GOOD : MEM_BOOM) + used };
    }
    case "round": {
      const best = g.results.filter((x) => x.best).map((x) => x.author!);
      return { key: `round-${g.round}`, text: fill(fresh(!g.results.length ? MEM_EMPTY : !best.length ? MEM_FLAT : best.length > 1 ? MEM_ROUND_TIE : MEM_ROUND), list(byId, best)) };
    }
    case "cellar":
      return { key: "cellar", text: fresh(MEM_CELLAR) };
    default:
      return null;
  }
}

// ---------- «Ду ю сінг інгліш?» ----------

const SING_RULES =
  "Я зачитую переклад дуже відомої пісні, а ви пишете з телефона, що це за хіт. Фраз три: кожна наступна простіша, але дешевша. Писати можна й кирилицею, як чуєте. Знаєте виконавця — буде ще трохи балів. А хто вгадав, може наспівати приспів, і зала поставить оцінку. Остання дія йде за подвійні бали.";
const SING_ACT = {
  literal: ["Дія «Дослівно». Перекладав цап зі словником. Словник згодом знайшли недоїденим.", "Світові хіти українською. Якщо вийде дурня, згадайте, що мільйони людей роками співали це, не вникаючи.", "Перекладаємо дослівно. Зараз ви дізнаєтесь, що саме горланили на шкільній дискотеці."],
  english: ["А тепер навпаки: рідні пісні англійською. Бабуся б вас прокляла, але вона не чує.", "Do you sing Ukrainian? Наші пісні, їхня мова. Соромно буде не вгадати, тож готуйтесь соромитись.", "Українські хіти в експортному виконанні. Не впізнаєте — здайте вишиванку."],
  paper: ["Казенний дім. Пісні переказано протоколами й довідками, бали подвійні. Нарешті жанр, у якому ви розумієтесь: скарги.", "Остання дія. Хіти в канцелярському стилі, усе вдвічі дорожче. Приготуйте паспорт і код."],
};
const SING_BONES = ["Ну гаразд. Ось вам перші літери. Далі я можу хіба що заспівати, а цього не хоче ніхто.", "Літери на екрані. Якщо й це не допоможе, допоможе лише сурдоперекладач.", "Показую скелет назви. Він, до речі, виглядає бадьоріше за вас."];
const SING_ONE = ["Це {t}. Слух є в одної людини на всю кімнату: {n}.", "{t}! {n} рятує честь компанії, решта просто дихала поруч.", "Правильно, {t}. {n} знає, а інші, мабуть, прийшли по їжу."];
const SING_MANY = ["{t}! Упізнало пів кімнати. Друга половина вдає, що просто не встигла.", "Так, це {t}. {n} — забирайте бали й не зазнавайтесь.", "{t}, хто б сумнівався. Гірше було б лише не впізнати."];
const SING_ALL = ["{t}. Вгадали всі до одного. Це або ерудиція, або спільна травма дев'яностих.", "Уся кімната знає, що це {t}. Нарешті щось вас об'єднує, крім боргів."];
const SING_NONE = ["Це була {t}. Мільярди людей знають її напам'ять. А тут, бачите, тиша.", "{t}! Її грали в кожній маршрутці, на кожному весіллі. Де ви були? Хоча не кажіть.", "Ніхто. Це ж {t}! Цап пише заяву на звільнення.", "Відповідь: {t}. Гадаю, автори зараз тихо плачуть. Або сміються з вас."];
const SING_SOLO = ["До мікрофона виходить {n}. Сусіди, вибачте. Нам теж не подобається.", "Прошу тиші: співає {n}. Домашніх тварин радимо вивести.", "{n} на сцені. Хто за здоровий глузд, той ще може вийти."];
const SING_CLAP = [
  ["Сусіди вже набирають поліцію, а я їм диктую адресу.", "Це був злочин проти музики, і свідків повна кімната."],
  ["Душевно. Приблизно як двері в під'їзді, але душевно.", "Не впали склянки, не заплакали діти. Зараховано."],
  ["Зала підспівує! Щоправда, щоб заглушити.", "Оце було добре. Мені аж незручно це казати."],
  ["Стадіон! Квитки, автографи, фен-клуб. Лише б не згадали оригінал.", "Овації! Тепер це не зупинити, пробачте всі."],
];

export function singLine(g: SingPublic, byId: Names): Line | null {
  const t = g.answer ? `«${g.answer.title}»` : "";
  switch (g.phase) {
    case "intro":
      return { key: "intro", text: `Ду ю сінг інгліш? ${SING_RULES}` };
    case "act":
      return { key: `act-${g.actNo}`, text: fresh(SING_ACT[g.act]) };
    case "song": {
      if (g.bones) return { key: `bones-${g.song}`, text: fresh(SING_BONES) };
      const line = g.lines[g.step];
      if (!line) return null;
      const text = /[.!?…]$/.test(line) ? line : `${line}.`;
      return { key: `say:${g.song}-${g.step}`, text: g.kind && !g.step ? `${g.kind}. ${text}` : text, style: g.say === "en" ? { lang: "en", pitch: 1, rate: 0.95 } : undefined };
    }
    case "reveal": {
      const n = g.hits.length;
      return { key: `reveal-${g.song}`, text: fill(fresh(!n ? SING_NONE : n === g.order.length && n > 1 ? SING_ALL : n === 1 ? SING_ONE : SING_MANY), list(byId, g.hits.map((h) => h.id)), t) };
    }
    case "sing":
      return { key: `solo-${g.song}`, text: fill(fresh(SING_SOLO), name(byId, g.singer)) };
    case "clap":
      return { key: `clap-${g.song}`, text: fresh(SING_CLAP[Math.min(SING_GRADES.length - 1, Math.round(g.clap?.avg ?? 0))]) };
    default:
      return null;
  }
}
