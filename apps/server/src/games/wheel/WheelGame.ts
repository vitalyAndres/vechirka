import {
  WHEEL_ALPHABET,
  WHEEL_DRIFT,
  WHEEL_FINAL_MULT,
  WHEEL_KEEP,
  WHEEL_POINTS,
  WHEEL_SECTORS,
  WHEEL_SOLVE_MAX,
  editDistance,
  getGame,
  isWheelLetter,
  normalizeWheel,
  type WheelAward,
  type WheelBoxPrize,
  type WheelBoxView,
  type WheelLast,
  type WheelPrivate,
  type WheelPhase,
  type WheelPublic,
  type WheelTaskView,
  type WheelWordData,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { WHEEL_WORDS } from "./content.ts";
import { unseen } from "../seen.ts";

/** Тривалості, мс */
export const WHEEL_TIMING = {
  intro: 11_000,
  roundIntro: 6000,
  /** На рішення: крутити чи називати слово */
  spin: 15_000,
  /** Барабан крутиться */
  spinning: 3600,
  event: 3400,
  letter: 13_000,
  blitz: 6000,
  lantern: 12_000,
  box: 14_000,
  rush: 12_000,
  /** Після останньої літери «Гуртом» — мить, щоб передумати */
  rushGrace: 700,
  /** Завдання-покарання */
  task: 25_000,
  /** Після «Готово» — ще трохи, щоб інші встигли проголосувати */
  taskGrace: 4000,
  solve: 22_000,
  result: 2600,
  /** Повз, але хтось уже перехоплює */
  miss: 1700,
  rushResult: 4200,
  twist: 8000,
  /** Супергра: щокроку відкривається одна клітинка */
  superStep: 2400,
  /** Супергра: пауза після хибної відповіді */
  superLock: 4000,
  superEnd: 7500,
  roundEnd: 7000,
  scores: 6000,
  /** Хід гравця без зв'язку */
  skipOffline: 1500,
};

const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(WHEEL_TIMING) as (keyof typeof WHEEL_TIMING)[]) WHEEL_TIMING[k] /= speed;

export const WHEEL_ROUNDS = 3;

/** Завдання-покарання. Наказовий спосіб — без роду. */
export const WHEEL_TASKS = {
  sport: [
    "10 присідань! Рахуйте вголос разом.",
    "20 секунд планки. Таймер пішов!",
    "15 присідань, руки за головою.",
    "5 віджимань. Можна від стіни, але чесно!",
    "15 стрибків на місці, як на зарядці в таборі.",
    "Стій на одній нозі із заплющеними очима, поки всі рахують до 15.",
    "По 5 випадів на кожну ногу.",
    "Пройдися гусячим кроком через усю кімнату й назад.",
    "10 присідань із вигуком «Я вгадаю це слово!» на кожному.",
    "Покажи «велосипед» лежачи на спині — 15 секунд.",
    "Присідай, поки інші називають 10 будь-яких фруктів.",
    "Обійди кімнату навприсядки.",
  ],
  art: [
    "Заспівай приспів будь-якої пісні — з душею!",
    "Станцюй 15 секунд під уявну музику.",
    "Розкажи віршик з дитинства — з виразом!",
    "Скажи щирий комплімент гравцеві праворуч.",
    "Зобрази тварину без звуків — хай інші вгадають, яку.",
    "Прорекламуй пральну машину голосом диктора новин.",
    "Зроби найстрашнішу гримасу й тримай 10 секунд.",
    "Проспівай свою наступну літеру оперним голосом.",
    "Покажи, як ти виходиш на сцену за «Оскаром», — з промовою.",
    "Зобрази робота, що вперше побачив кота.",
    "Протанцюй гопак сидячи.",
    "Прочитай прогноз погоди, як спортивний коментатор.",
  ],
} as const;

/** Скринька: що всередині й з якою вагою */
const BOX: [WheelBoxPrize, number][] = [
  ["money", 26],
  ["letter", 22],
  ["double", 14],
  ["all", 10],
  ["junk", 28],
];
const JUNK = [
  "Гарбуз. Без коментарів.",
  "Одна шкарпетка. Друга — в іншій скриньці.",
  "Пульт від чужого телевізора.",
  "Торішній календар. Майже новий.",
  "Дванадцять кришечок без жодної банки.",
  "Абонемент у спортзал. Прострочений.",
  "Шнур від телефона, якого вже не випускають.",
  "Записка: «Треба було брати очки».",
  "Пів батона і чиєсь надкушене яблуко.",
  "Ключ. Від чого — ніхто не знає.",
];

interface Card {
  id: string;
  data: WheelWordData;
}

interface Stats {
  letters: number;
  solved: number;
  bankrupts: number;
  tasks: number;
  spins: number;
  steals: number;
  jackpots: number;
  saved: number;
}

export class WheelGame implements GameInstance {
  private phase: WheelPhase = "intro";
  private timer: { endsAt: number; duration: number } | null = null;
  private cancelTimer: (() => void) | null = null;

  private order: string[] = [];
  private roundNo = 0;
  private card: Card | null = null;
  private word: string[] = [];
  private open: boolean[] = [];
  private used: string[] = [];
  private turn: string | null = null;
  private angle = 0;
  private sector: number | null = null;
  private spinNo = 0;
  private aim: number | null = null;
  /** Чия зараз черга за списком: після перехоплення хід вертається до наступного за цим гравцем */
  private queue: string | null = null;
  private safe = new Map<string, number>();
  private jackpot: number = WHEEL_POINTS.jackpot;
  /** Приготовані літери: перехоплення й «Гуртом» */
  private own = new Map<string, { letter: string; at: number }>();
  private box: WheelBoxView | null = null;
  private junk: string[] = [];
  private inSuper = false;
  private superSolved: { id: string; points: number }[] = [];
  private superMisses = new Map<string, number>();
  private locked = new Map<string, number>();
  private roundPts = new Map<string, number>();
  private task: WheelTaskView | null = null;
  private taskDeck: Record<"sport" | "art", string[]> = { sport: [], art: [] };
  private last: WheelLast | null = null;
  private winner: string | null = null;
  private gained = new Map<string, number>();
  /** Загальний рахунок у цій грі */
  private total = new Map<string, number>();
  private stats = new Map<string, Stats>();
  private awards: WheelAward[] = [];
  private usedCards = new Set<string>();
  /** Режим «Без загадки»: загадку не показуємо, зате на старті раунду відкриваємо одну літеру */
  private blind = false;
  private gift: string | null = null;
  private pockets = new Map<string, { text: string; points: number }>();
  private pocketResults: WheelPublic["pocketResults"] = [];
  /** Примусові сектори (для перевірок): WHEEL_SECTORS=bankrupt,sport,… — по черзі на кожне обертання */
  private forced = (process.env.WHEEL_SECTORS ?? "").split(",").map((x) => x.trim()).filter(Boolean);

  constructor(private ctx: GameContext<WheelPublic, WheelPrivate>) {}

  start() {
    this.blind = this.ctx.mode === "blind";
    const players = this.ctx.players();
    this.order = players.map((p) => p.id);
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = Math.floor(this.ctx.random() * (i + 1));
      [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    }
    for (const id of this.order) {
      this.stats.set(id, { letters: 0, solved: 0, bankrupts: 0, tasks: 0, spins: 0, steals: 0, jackpots: 0, saved: 0 });
      this.roundPts.set(id, 0);
    }
    this.enter("intro", WHEEL_TIMING.intro, () => this.nextRound());
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelStep?.();
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.stats.has(playerId)) return;
    const a = raw as { t?: unknown; letter?: unknown; index?: unknown; text?: unknown; ok?: unknown; aim?: unknown; open?: unknown };
    // Голос за завдання — від усіх, крім виконавця
    if (a.t === "vote") {
      const t = this.task;
      if (this.phase !== "task" || !t || playerId === t.by) return;
      t.up = t.up.filter((id) => id !== playerId);
      t.down = t.down.filter((id) => id !== playerId);
      (a.ok ? t.up : t.down).push(playerId);
      this.publish();
      this.maybeEndTask();
      return;
    }
    if (a.t === "pocket") return this.pocket(playerId, String(a.text ?? ""));
    if (a.t === "own") return this.prepare(playerId, String(a.letter ?? ""));
    if (a.t === "word" && this.phase === "super") return this.superAnswer(playerId, String(a.text ?? ""));
    if (a.t === "box" && this.phase === "box") return this.boxAction(playerId, a.open === true);
    if (playerId !== this.turn) return;
    if (a.t === "spin" && this.phase === "spin") return this.spin(typeof a.aim === "number" && WHEEL_SECTORS[a.aim] ? a.aim : null);
    if (a.t === "safe" && this.phase === "spin") return this.hide();
    if (a.t === "solve" && this.phase === "spin") return this.enter("solve", WHEEL_TIMING.solve, () => this.solveTimeout());
    if (a.t === "word" && this.phase === "solve") return this.solve(String(a.text ?? ""));
    if (a.t === "letter" && this.phase === "letter") return this.guessLetter(String(a.letter ?? ""));
    if (a.t === "lantern" && this.phase === "lantern") return this.lantern(Number(a.index));
    if (a.t === "done" && this.phase === "task" && this.task && !this.task.done) {
      this.task.done = true;
      const left = this.timer ? this.timer.endsAt - this.ctx.now() : 0;
      if (left > WHEEL_TIMING.taskGrace) this.enter("task", WHEEL_TIMING.taskGrace, () => this.endTask());
      else this.publish();
      this.maybeEndTask();
    }
  }

  onConnectionChange(playerId: string) {
    const p = this.ctx.players().find((x) => x.id === playerId);
    if (p && !p.connected && this.turn === playerId && ["spin", "letter", "lantern", "solve", "box"].includes(this.phase)) {
      this.enter(this.phase, WHEEL_TIMING.skipOffline, () => this.passTurn());
    }
    if (this.phase === "task") this.maybeEndTask();
    if (this.phase === "rush") this.maybeEndRush();
    if (this.phase === "super") this.maybeEndSuper();
  }

  // ---------- Раунд ----------

  private mult() {
    return this.roundNo === WHEEL_ROUNDS ? WHEEL_FINAL_MULT : 1;
  }

  /** Нове слово: чисте табло й нічиї руки */
  private deal() {
    this.roundNo++;
    this.card = this.draw();
    this.word = [...this.card.data.word.toUpperCase()];
    this.pockets.clear();
    this.pocketResults = [];
    this.open = this.word.map((ch) => !isWheelLetter(ch));
    this.used = [];
    this.own.clear();
    this.gift = null;
    this.task = null;
    this.box = null;
    this.aim = null;
    this.last = null;
    this.winner = null;
    this.sector = null;
    this.gained = new Map();
    for (const id of this.order) {
      this.roundPts.set(id, 0);
      this.safe.set(id, 0);
    }
  }

  private nextRound() {
    this.deal();
    if (this.blind) this.giveLetter();
    // Хто починає: перший раунд — жереб (розсадка перемішана), далі — той, у кого найменше балів
    if (this.roundNo === 1) this.turn = this.order[0];
    else {
      const score = (id: string) => this.total.get(id) ?? 0;
      this.turn = [...this.order].sort((a, b) => score(a) - score(b))[0];
    }
    this.enter("roundIntro", WHEEL_TIMING.roundIntro, () => this.startTurn(this.turn!));
  }

  /** Подарунок ведучого: відкриває всі входження однієї випадкової літери (не найчастішої, щоб не роздати пів слова) */
  private giveLetter() {
    const counts = new Map<string, number>();
    for (const ch of this.word) if (isWheelLetter(ch)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    const letters = [...counts.keys()];
    if (letters.length < 4) return;
    const min = Math.min(...counts.values());
    const pool = letters.filter((l) => counts.get(l) === min);
    const letter = pool[Math.floor(this.ctx.random() * pool.length)];
    this.gift = letter;
    this.used.push(letter);
    this.word.forEach((ch, i) => {
      if (ch === letter) this.open[i] = true;
    });
  }

  private online(id: string) {
    return this.ctx.players().find((p) => p.id === id)?.connected ?? false;
  }

  private beginTurn(id: string) {
    this.turn = id;
    this.own.delete(id);
    this.sector = null;
    this.aim = null;
    this.task = null;
    this.box = null;
    this.enter("spin", this.online(id) ? WHEEL_TIMING.spin : WHEEL_TIMING.skipOffline, () => (this.online(id) ? this.spin() : this.passTurn()));
  }

  private passTurn() {
    const n = this.order.length;
    // Після перехоплення черга не збивається: далі — наступний за тим, хто крутив за списком
    const i = this.order.indexOf(this.queue ?? this.turn!);
    for (let k = 1; k <= n; k++) {
      const id = this.order[(i + k) % n];
      if (this.online(id)) return this.startTurn(id);
    }
    this.startTurn(this.order[(i + 1) % n]);
  }

  private startTurn(id: string) {
    this.queue = id;
    this.beginTurn(id);
  }

  /** Той самий гравець крутить ще раз */
  private again() {
    this.beginTurn(this.turn!);
  }

  // ---------- Барабан ----------

  /** Сховати нажите: з сейфа не дістане ні банкрут, ні злодюжка, ні помилка. Ціна — хід */
  private hide() {
    const by = this.turn!;
    const amount = this.roundPts.get(by) ?? 0;
    if (!amount) return;
    this.roundPts.set(by, 0);
    this.safe.set(by, (this.safe.get(by) ?? 0) + amount);
    this.stats.get(by)!.saved += amount;
    this.last = { kind: "safe", by, amount };
    this.enter("result", WHEEL_TIMING.result, () => this.passTurn());
  }

  /** Очки згоріли — але не зникли: вони тепер у джекпоті */
  private burn(id: string) {
    const lost = this.roundPts.get(id) ?? 0;
    this.roundPts.set(id, 0);
    this.jackpot += lost;
    return lost;
  }

  /** Куди спинитися: біля прицілу, але з похибкою. Без прицілу (час вийшов) — будь-куди */
  private pickSector(aim: number | null) {
    const n = WHEEL_SECTORS.length;
    if (aim === null) return Math.floor(this.ctx.random() * n);
    let x = this.ctx.random();
    for (const [d, p] of WHEEL_DRIFT) if ((x -= p) < 0) return (aim + d + n) % n;
    return aim;
  }

  private spin(aim: number | null = null) {
    const n = WHEEL_SECTORS.length;
    let sector = this.pickSector(aim);
    this.aim = aim;
    const want = this.forced.shift();
    if (want && want !== "none") {
      const idx = WHEEL_SECTORS.map((s, i) => (s.kind === want || s.label === want ? i : -1)).filter((i) => i >= 0);
      if (idx.length) sector = idx[Math.floor(this.ctx.random() * idx.length)];
    }
    const step = 360 / n;
    // Сектор i займає [i·step, (i+1)·step) за годинниковою стрілкою від стрілки вгорі.
    // Щоб він став під стрілку, барабан має бути повернутий на −(центр сектора) — плюс трохи вбік у межах сектора.
    const jitter = (this.ctx.random() - 0.5) * step * 0.6;
    const target = (((-(sector + 0.5) * step + jitter) % 360) + 360) % 360;
    const cur = ((this.angle % 360) + 360) % 360;
    const turns = 4 + Math.floor(this.ctx.random() * 3);
    this.angle += turns * 360 + ((target - cur + 360) % 360);
    this.sector = sector;
    this.spinNo++;
    this.stats.get(this.turn!)!.spins++;
    this.enter("spinning", WHEEL_TIMING.spinning, () => this.landed());
  }

  private landed() {
    const s = WHEEL_SECTORS[this.sector!];
    const by = this.turn!;
    const m = this.mult();
    const delta: Record<string, number> = {};
    const add = (id: string, d: number) => {
      const before = this.roundPts.get(id) ?? 0;
      const after = Math.max(0, before + d);
      this.roundPts.set(id, after);
      if (after !== before) delta[id] = (delta[id] ?? 0) + after - before;
    };
    const event = (text: string, then: () => void) => {
      this.last = { kind: "sector", by, sector: this.sector!, delta, text };
      this.enter("event", WHEEL_TIMING.event, then);
    };
    switch (s.kind) {
      case "points":
      case "double":
      case "jackpot":
        return this.enter("letter", WHEEL_TIMING.letter, () => this.letterTimeout());
      case "blitz":
        return this.enter("letter", WHEEL_TIMING.blitz, () => this.letterTimeout());
      case "lantern":
        return this.enter("lantern", WHEEL_TIMING.lantern, () => this.lanternTimeout());
      case "bankrupt": {
        const lost = this.burn(by);
        if (lost) delta[by] = -lost;
        this.stats.get(by)!.bankrupts++;
        const kept = this.safe.get(by) ?? 0;
        return event(lost ? `Мінус ${lost} — усе в джекпот.${kept ? ` У сейфі вціліло ${kept}.` : ""}` : "Втрачати нічого — і на тому спасибі.", () => this.passTurn());
      }
      case "box":
        this.box = { by, offer: WHEEL_POINTS.boxOffer * m, take: [], open: [] };
        return this.enter("box", WHEEL_TIMING.box, () => this.openBox(false));
      case "rush":
        this.own.clear();
        return this.enter("rush", WHEEL_TIMING.rush, () => this.endRush());
      case "thief": {
        const victims = this.order.filter((id) => id !== by && (this.roundPts.get(id) ?? 0) > 0);
        if (!victims.length) return event("Красти нема в кого — крути ще раз!", () => this.again());
        const rich = victims.sort((a, b) => (this.roundPts.get(b) ?? 0) - (this.roundPts.get(a) ?? 0))[0];
        const take = Math.min(WHEEL_POINTS.thief * m, this.roundPts.get(rich) ?? 0);
        add(rich, -take);
        add(by, take);
        return event(`Поцуплено ${take} очок! Крути ще раз.`, () => this.again());
      }
      case "bomb": {
        for (const id of this.order) if (id !== by) add(id, -WHEEL_POINTS.bomb * m);
        const hit = Object.keys(delta).length;
        return event(hit ? "Бабах! Суперники втрачають очки. Крути ще раз!" : "Бомба розірвалась у порожньому полі. Крути ще раз!", () => this.again());
      }
      case "sport":
      case "art": {
        const deck = this.taskDeck[s.kind];
        if (!deck.length) {
          deck.push(...WHEEL_TASKS[s.kind]);
          for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(this.ctx.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
          }
        }
        const text = deck.pop()!;
        this.task = { by, kind: s.kind, emoji: s.emoji, text, up: [], down: [], done: false };
        return this.enter("task", WHEEL_TIMING.task, () => this.endTask());
      }
    }
  }

  // ---------- Літера ----------

  /** Відкрити всі такі літери; повертає, скільки відкрилося */
  private reveal(letter: string) {
    let count = 0;
    this.word.forEach((ch, i) => {
      if (ch === letter && !this.open[i]) {
        this.open[i] = true;
        count++;
      }
    });
    if (!this.used.includes(letter)) this.used.push(letter);
    // Приготовані літери, які вже прозвучали, більше нікому не потрібні
    if (this.phase !== "rush") for (const [id, o] of this.own) if (o.letter === letter) this.own.delete(id);
    return count;
  }

  private gain(id: string, pts: number) {
    this.roundPts.set(id, (this.roundPts.get(id) ?? 0) + pts);
  }

  private guessLetter(raw: string) {
    const letter = raw.trim().toUpperCase().normalize("NFC");
    if (!WHEEL_ALPHABET.includes(letter) || this.used.includes(letter)) return;
    const s = WHEEL_SECTORS[this.sector!];
    const by = this.turn!;
    const same = [...this.own].filter(([id, o]) => id !== by && o.letter === letter).map(([id]) => id);
    const count = this.reveal(letter);
    if (!count) return this.missed(letter);
    let gained = (s.value ?? 0) * count * this.mult();
    // Подвоєння: якщо подвоювати нічого — хоч по 200 за літеру
    if (s.kind === "double") gained = Math.max(this.roundPts.get(by) ?? 0, 200 * count * this.mult());
    if (s.kind === "jackpot") {
      gained = this.jackpot;
      this.jackpot = WHEEL_POINTS.jackpot;
      this.stats.get(by)!.jackpots++;
    }
    this.stats.get(by)!.letters += count;
    this.gain(by, gained);
    for (const id of same) this.gain(id, WHEEL_POINTS.unison * this.mult());
    this.last = { kind: "letter", by, letter, count, gained, double: s.kind === "double", jackpot: s.kind === "jackpot", unison: same };
    this.enter("result", WHEEL_TIMING.result, () => (this.solvedAll() ? this.endRound(by) : this.again()));
  }

  private letterTimeout() {
    this.missed(null);
  }

  /** Повз: джекпот росте, а хід забирає той, хто раніше за всіх приготував правильну літеру */
  private missed(letter: string | null) {
    const by = this.turn!;
    this.jackpot += WHEEL_POINTS.jackpotMiss;
    this.last = { kind: "letter", by, letter, count: 0, gained: 0, double: false, jackpot: false, unison: [] };
    const thief = [...this.own]
      .filter(([id, o]) => id !== by && this.online(id) && this.word.some((ch, i) => ch === o.letter && !this.open[i]))
      .sort((a, b) => a[1].at - b[1].at)[0];
    if (!thief) return this.enter("result", WHEEL_TIMING.result, () => this.passTurn());
    this.enter("result", WHEEL_TIMING.miss, () => this.steal(thief[0], thief[1].letter, by));
  }

  private steal(id: string, letter: string, from: string) {
    const s = WHEEL_SECTORS[this.sector!];
    const count = this.reveal(letter);
    const gained = (s.value ? s.value / 2 : WHEEL_POINTS.steal) * count * this.mult();
    this.gain(id, gained);
    this.stats.get(id)!.letters += count;
    this.stats.get(id)!.steals++;
    this.turn = id;
    this.last = { kind: "steal", by: id, from, letter, count, gained };
    this.enter("result", WHEEL_TIMING.result, () => (this.solvedAll() ? this.endRound(id) : this.beginTurn(id)));
  }

  /** Приготувати свою літеру: поки крутить хтось інший або коли випало «Гуртом» */
  private prepare(id: string, raw: string) {
    const letter = raw.trim().toUpperCase().normalize("NFC");
    if (!WHEEL_ALPHABET.includes(letter) || this.used.includes(letter)) return;
    const rush = this.phase === "rush";
    if (!rush && (id === this.turn || !["spin", "spinning", "letter"].includes(this.phase))) return;
    if (this.own.get(id)?.letter === letter) return;
    this.own.set(id, { letter, at: this.ctx.now() });
    this.publish();
    if (rush) this.maybeEndRush();
  }

  // ---------- «Гуртом» ----------

  private maybeEndRush() {
    const online = this.ctx.players().filter((p) => p.connected);
    if (online.length && online.every((p) => this.own.has(p.id)) && this.timer && this.timer.endsAt - this.ctx.now() > WHEEL_TIMING.rushGrace)
      this.enter("rush", WHEEL_TIMING.rushGrace, () => this.endRush());
  }

  private endRush() {
    const by = this.turn!;
    const picks = [...this.own].sort((a, b) => a[1].at - b[1].at).map(([id, o]) => ({ id, letter: o.letter, count: 0, gained: 0 }));
    const counts = new Map<string, number>();
    for (const p of picks) {
      if (!counts.has(p.letter)) counts.set(p.letter, this.reveal(p.letter));
      p.count = counts.get(p.letter)!;
      p.gained = WHEEL_POINTS.rush * p.count * this.mult();
      if (!p.count) continue;
      this.gain(p.id, p.gained);
      this.stats.get(p.id)!.letters += p.count;
    }
    this.own.clear();
    this.last = { kind: "rush", by, picks };
    const best = picks.find((p) => p.count)?.id ?? by;
    this.enter("result", WHEEL_TIMING.rushResult, () => (this.solvedAll() ? this.endRound(best) : this.again()));
  }

  // ---------- Скринька ----------

  private boxAction(id: string, open: boolean) {
    const b = this.box!;
    if (id === b.by) return this.openBox(open);
    b.take = b.take.filter((x) => x !== id);
    b.open = b.open.filter((x) => x !== id);
    (open ? b.open : b.take).push(id);
    this.publish();
  }

  private openBox(open: boolean) {
    const { by, offer } = this.box!;
    const m = this.mult();
    const delta: Record<string, number> = {};
    const give = (id: string, pts: number) => {
      this.gain(id, pts);
      delta[id] = (delta[id] ?? 0) + pts;
    };
    const done = (prize: WheelBoxPrize | null, text: string, letter: string | null = null) => {
      this.last = { kind: "box", by, opened: open, prize, delta, letter, text };
      this.enter("event", WHEEL_TIMING.event, () => (this.solvedAll() ? this.endRound(by) : prize === "junk" ? this.passTurn() : this.again()));
    };
    if (!open) {
      give(by, offer);
      return done(null, "Скринька так і лишилася зачиненою. Що там було — вже не дізнатися.");
    }
    const forced = process.env.WHEEL_BOX as WheelBoxPrize | undefined;
    let x = this.ctx.random() * BOX.reduce((n, [, w]) => n + w, 0);
    const prize = BOX.find(([k]) => k === forced)?.[0] ?? (BOX.find(([, w]) => (x -= w) < 0) ?? BOX[0])[0];
    switch (prize) {
      case "money":
        give(by, WHEEL_POINTS.boxMoney * m);
        return done(prize, "Скринька повна очок! Крути ще раз.");
      case "double":
        give(by, Math.max(this.roundPts.get(by) ?? 0, 400 * m));
        return done(prize, "Усе, що на руках, подвоєно. Крути ще раз!");
      case "all":
        for (const id of this.order) give(id, WHEEL_POINTS.boxAll * m);
        return done(prize, "Частування для всієї компанії! Крути ще раз.");
      case "letter": {
        const closed = this.open.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
        const letter = this.word[closed[Math.floor(this.ctx.random() * closed.length)]];
        const count = this.reveal(letter);
        give(by, WHEEL_POINTS.steal * count * m);
        return done(prize, `Усередині — літера «${letter}». Крути ще раз!`, letter);
      }
      case "junk": {
        if (!this.junk.length) this.junk = [...JUNK].sort(() => this.ctx.random() - 0.5);
        return done(prize, this.junk.pop()!);
      }
    }
  }

  private solvedAll() {
    return this.open.every(Boolean);
  }

  // ---------- Ліхтарик ----------

  private lantern(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= this.word.length || this.open[index]) return;
    const letter = this.word[index];
    const by = this.turn!;
    const count = this.reveal(letter);
    const gained = WHEEL_POINTS.lantern * count * this.mult();
    this.roundPts.set(by, (this.roundPts.get(by) ?? 0) + gained);
    this.stats.get(by)!.letters += count;
    this.last = { kind: "lantern", by, letter, count, gained };
    this.enter("result", WHEEL_TIMING.result, () => (this.solvedAll() ? this.endRound(by) : this.again()));
  }

  /** Не обрав клітинку — ліхтарик сам світить на випадкову */
  private lanternTimeout() {
    const closed = this.open.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    if (!closed.length) return this.passTurn();
    this.lantern(closed[Math.floor(this.ctx.random() * closed.length)]);
  }

  // ---------- Слово цілком ----------

  private solve(raw: string) {
    const text = raw.trim().slice(0, WHEEL_SOLVE_MAX);
    if (!text) return;
    const by = this.turn!;
    const ok = this.matches(text);
    if (ok) {
      const closed = this.open.filter((o) => !o).length;
      const gained = WHEEL_POINTS.solveLetter * closed * this.mult();
      this.roundPts.set(by, (this.roundPts.get(by) ?? 0) + gained);
      this.open = this.open.map(() => true);
      this.stats.get(by)!.solved++;
      this.last = { kind: "solve", by, text, ok, gained };
      return this.enter("result", WHEEL_TIMING.result, () => this.endRound(by));
    }
    const lost = this.burn(by);
    this.last = { kind: "solve", by, text, ok, gained: -lost };
    this.enter("result", WHEEL_TIMING.result, () => this.passTurn());
  }

  private matches(text: string) {
    const target = normalizeWheel(this.word.join(""));
    const guess = normalizeWheel(text);
    // Одна описка пробачається лише довгим словам
    return guess === target || (target.length >= 10 && editDistance(guess, target) <= 1);
  }

  /** Поки крутить хтось інший — можна таємно сховати відгадку. Що раніше, то дорожча */
  private pocket(id: string, raw: string) {
    const text = raw.trim().slice(0, WHEEL_SOLVE_MAX).toUpperCase();
    if (!text || id === this.turn || this.pockets.has(id)) return;
    if (!["spin", "spinning", "event", "letter", "lantern", "box", "rush", "task", "solve"].includes(this.phase)) return;
    const closed = this.open.filter((o) => !o).length;
    if (closed) this.pockets.set(id, { text, points: WHEEL_POINTS.pocket * closed * this.mult() });
    this.publish();
  }

  private solveTimeout() {
    this.last = { kind: "solve", by: this.turn!, text: "", ok: false, gained: 0 };
    this.enter("result", WHEEL_TIMING.result, () => this.passTurn());
  }

  // ---------- Завдання ----------

  /** Усі, хто онлайн (крім виконавця), проголосували, і виконавець сказав «Готово» — підсумок */
  private maybeEndTask() {
    const t = this.task;
    if (this.phase !== "task" || !t || !t.done) return;
    const judges = this.ctx.players().filter((p) => p.connected && p.id !== t.by);
    if (judges.every((p) => t.up.includes(p.id) || t.down.includes(p.id))) this.enter("task", 600, () => this.endTask());
  }

  private endTask() {
    const t = this.task;
    if (!t) return this.passTurn();
    // Без голосів — віримо на слово
    const ok = t.up.length >= t.down.length;
    const before = this.roundPts.get(t.by) ?? 0;
    const after = ok ? before + WHEEL_POINTS.taskOk * this.mult() : Math.max(0, before - WHEEL_POINTS.taskFail * this.mult());
    this.roundPts.set(t.by, after);
    if (ok) this.stats.get(t.by)!.tasks++;
    this.last = { kind: "task", by: t.by, ok, up: t.up.length, down: t.down.length, delta: after - before };
    this.enter("result", WHEEL_TIMING.result, () => (ok ? this.again() : this.passTurn()));
  }

  // ---------- Кінець ----------

  private endRound(winner: string) {
    this.winner = winner;
    this.own.clear();
    this.task = null;
    this.turn = null;
    this.open = this.open.map(() => true);
    this.roundPts.set(winner, (this.roundPts.get(winner) ?? 0) + WHEEL_POINTS.roundWin * this.mult());
    this.pocketResults = [...this.pockets].map(([id, p]) => {
      const ok = this.matches(p.text);
      if (ok) this.roundPts.set(id, (this.roundPts.get(id) ?? 0) + p.points);
      return { id, text: p.text, ok, gained: ok ? p.points : 0 };
    });
    // Сейф зберігається весь. Що лишилося на руках, переможець забирає повністю, решта — половину
    this.gained = new Map();
    for (const [id, loose] of this.roundPts) {
      const lucky = this.pocketResults.find((x) => x.id === id)?.gained ?? 0;
      const p = (this.safe.get(id) ?? 0) + (id === winner ? loose : lucky + Math.round(((loose - lucky) * WHEEL_KEEP) / 10) * 10);
      if (p > 0) {
        this.ctx.addScore(id, p);
        this.total.set(id, (this.total.get(id) ?? 0) + p);
      }
      this.gained.set(id, p);
    }
    const last = this.roundNo >= WHEEL_ROUNDS;
    this.enter("roundEnd", WHEEL_TIMING.roundEnd, () =>
      this.enter("scores", WHEEL_TIMING.scores, () => (last ? this.superIntro() : this.nextRound())),
    );
  }

  // ---------- Супергра ----------

  private superIntro() {
    this.deal();
    this.inSuper = true;
    this.enter("twist", WHEEL_TIMING.twist, () => {
      this.enter("super", WHEEL_TIMING.superStep * this.open.filter((o) => !o).length, () => this.endSuper());
      this.superNext();
    });
  }

  /** Щокроку відкривається одна випадкова клітинка — відповідь дешевшає */
  private superNext() {
    this.cancelStep = this.ctx.schedule(WHEEL_TIMING.superStep, () => {
      const closed = this.open.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
      if (this.phase !== "super" || closed.length <= 1) return;
      this.open[closed[Math.floor(this.ctx.random() * closed.length)]] = true;
      this.publish();
      this.superNext();
    });
  }
  private cancelStep: (() => void) | null = null;

  private worth() {
    return WHEEL_POINTS.superLetter * this.open.filter((o) => !o).length;
  }

  private superAnswer(id: string, raw: string) {
    const text = raw.trim().slice(0, WHEEL_SOLVE_MAX);
    if (!text || this.superSolved.some((x) => x.id === id) || (this.locked.get(id) ?? 0) > this.ctx.now()) return;
    if (!this.matches(text)) {
      this.superMisses.set(id, (this.superMisses.get(id) ?? 0) + 1);
      this.locked.set(id, this.ctx.now() + WHEEL_TIMING.superLock);
      return this.publish();
    }
    const points = this.worth() + (this.superSolved.length ? 0 : WHEEL_POINTS.superFirst);
    this.superSolved.push({ id, points });
    this.stats.get(id)!.solved++;
    this.publish();
    this.maybeEndSuper();
  }

  private maybeEndSuper() {
    const online = this.ctx.players().filter((p) => p.connected);
    if (this.phase === "super" && online.length && online.every((p) => this.superSolved.some((x) => x.id === p.id))) this.endSuper();
  }

  private endSuper() {
    this.cancelStep?.();
    this.open = this.open.map(() => true);
    this.winner = this.superSolved[0]?.id ?? null;
    for (const { id, points } of this.superSolved) {
      this.gained.set(id, points);
      this.ctx.addScore(id, points);
    }
    this.enter("superEnd", WHEEL_TIMING.superEnd, () => this.finish());
  }

  private finish() {
    this.awards = this.computeAwards();
    this.enter("final", null);
  }

  private computeAwards(): WheelAward[] {
    const best = (key: keyof Stats, min: number) => {
      let top: [string, number] | null = null;
      for (const [id, s] of this.stats) if (s[key] >= min && (!top || s[key] > top[1])) top = [id, s[key]];
      return top;
    };
    const out: WheelAward[] = [];
    const solved = best("solved", 1);
    if (solved) out.push({ id: "solved", emoji: "🧠", title: "Ерудит", playerId: solved[0], text: `слів названо цілком: ${solved[1]}` });
    const letters = best("letters", 3);
    if (letters) out.push({ id: "letters", emoji: "🔤", title: "Літерний снайпер", playerId: letters[0], text: `відкрито літер: ${letters[1]}` });
    const steals = best("steals", 1);
    if (steals) out.push({ id: "steals", emoji: "🎣", title: "Гроза чужих ходів", playerId: steals[0], text: `перехоплень: ${steals[1]}` });
    const jackpots = best("jackpots", 1);
    if (jackpots) out.push({ id: "jackpots", emoji: "💎", title: "Мисливець на джекпот", playerId: jackpots[0], text: jackpots[1] > 1 ? `джекпотів зірвано: ${jackpots[1]}` : "джекпот зірвано" });
    const saved = best("saved", 1000);
    if (saved) out.push({ id: "saved", emoji: "🔒", title: "Швейцарський банк", playerId: saved[0], text: `сховано в сейф: ${saved[1]}` });
    const tasks = best("tasks", 1);
    if (tasks) out.push({ id: "tasks", emoji: "🏋️", title: "Спортсмен і артист", playerId: tasks[0], text: `завдань зараховано: ${tasks[1]}` });
    const bankrupts = best("bankrupts", 1);
    if (bankrupts) out.push({ id: "bankrupts", emoji: "💸", title: "Магніт для банкрутства", playerId: bankrupts[0], text: `банкрутств: ${bankrupts[1]}` });
    return out;
  }

  /** Слово раунду: без повторів у кімнаті; що далі раунд — то довше слово */
  private draw(): Card {
    const all = WHEEL_WORDS.map(({ id, ...data }) => ({ id, data }));
    let pool = all.filter((c) => !this.usedCards.has(c.id));
    if (!pool.length) pool = all;
    const len = (c: Card) => normalizeWheel(c.data.word).length;
    // Раунд 1 — до 10 літер, 2 — від 8, фінал — найдовші (від 10)
    const fit = pool.filter((c) => (this.roundNo === 1 ? len(c) <= 10 : this.roundNo === 2 ? len(c) >= 8 : len(c) >= 10));
    const list = unseen(this.ctx.usedContent, fit.length ? fit : pool, 1, this.ctx.random);
    const pick = list[Math.floor(this.ctx.random() * list.length)];
    this.usedCards.add(pick.id);
    this.ctx.usedContent.add(pick.id);
    return pick;
  }

  // ---------- Службове ----------

  private enter(phase: WheelPhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.phase = phase;
    const now = this.ctx.now();
    this.timer = ms === null ? null : { endsAt: now + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    const c = this.card;
    this.ctx.setPublic({
      phase: this.phase,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: c ? { number: this.roundNo, total: WHEEL_ROUNDS, category: c.data.category, clue: this.blind ? null : c.data.clue, gift: this.gift, mult: this.mult() } : null,
      board: this.word.map((ch, i) => (this.open[i] ? ch : null)),
      used: [...this.used],
      turn: this.turn,
      wheel: { angle: Math.round(this.angle * 10) / 10, sector: this.sector, spin: this.spinNo, aim: this.aim },
      roundPts: Object.fromEntries(this.roundPts),
      safe: Object.fromEntries(this.safe),
      jackpot: this.jackpot,
      ready: [...this.own.keys()],
      box: this.box ? { ...this.box, take: [...this.box.take], open: [...this.box.open] } : null,
      super: this.inSuper ? { worth: this.worth(), solved: this.superSolved, misses: Object.fromEntries(this.superMisses) } : null,
      task: this.task ? { ...this.task, up: [...this.task.up], down: [...this.task.down] } : null,
      last: this.last,
      answer: ["roundEnd", "scores", "superEnd"].includes(this.phase) ? this.word.join("") : null,
      pockets: [...this.pockets.keys()],
      pocketResults: this.phase === "roundEnd" || this.phase === "scores" ? this.pocketResults : [],
      winner: this.winner,
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
    for (const id of this.order) 
      this.ctx.setPrivate(id, {
        pocket: this.pockets.get(id) ?? null,
        own: this.own.get(id)?.letter ?? null,
        lockedUntil: this.locked.get(id) ?? 0,
        superPoints: this.superSolved.find((x) => x.id === id)?.points ?? null,
      });
  }
}

export const wheelGame: GameDefinition = {
  info: getGame("wheel")!,
  create: (ctx) => new WheelGame(ctx),
  library: () => WHEEL_WORDS.map((w) => w.id),
};
