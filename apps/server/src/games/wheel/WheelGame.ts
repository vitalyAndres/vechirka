import {
  WHEEL_ALPHABET,
  WHEEL_FINAL_MULT,
  WHEEL_POINTS,
  WHEEL_SECTORS,
  WHEEL_SOLVE_MAX,
  editDistance,
  getGame,
  isWheelLetter,
  normalizeWheel,
  type WheelAward,
  type WheelLast,
  type WheelPrivate,
  type WheelPhase,
  type WheelPublic,
  type WheelTaskView,
  type WheelWordData,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { WHEEL_WORDS } from "./content.ts";

/** Тривалості, мс */
export const WHEEL_TIMING = {
  intro: 9000,
  roundIntro: 6000,
  /** На рішення: крутити чи називати слово */
  spin: 15_000,
  /** Барабан крутиться */
  spinning: 4200,
  event: 3800,
  letter: 15_000,
  blitz: 6000,
  lantern: 15_000,
  /** Завдання-покарання */
  task: 25_000,
  /** Після «Готово» — ще трохи, щоб інші встигли проголосувати */
  taskGrace: 4000,
  solve: 25_000,
  result: 3000,
  roundEnd: 6500,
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
      this.stats.set(id, { letters: 0, solved: 0, bankrupts: 0, tasks: 0, spins: 0 });
      this.roundPts.set(id, 0);
    }
    this.enter("intro", WHEEL_TIMING.intro, () => this.nextRound());
  }

  dispose() {
    this.cancelTimer?.();
  }

  onAction(playerId: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.stats.has(playerId)) return;
    const a = raw as { t?: unknown; letter?: unknown; index?: unknown; text?: unknown; ok?: unknown; power?: unknown };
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
    if (playerId !== this.turn) return;
    if (a.t === "spin" && this.phase === "spin") return this.spin();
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
    if (p && !p.connected && this.turn === playerId && (this.phase === "spin" || this.phase === "letter" || this.phase === "lantern" || this.phase === "solve")) {
      this.enter(this.phase, WHEEL_TIMING.skipOffline, () => this.passTurn());
    }
    if (this.phase === "task") this.maybeEndTask();
  }

  // ---------- Раунд ----------

  private mult() {
    return this.roundNo >= WHEEL_ROUNDS ? WHEEL_FINAL_MULT : 1;
  }

  private nextRound() {
    this.roundNo++;
    this.card = this.draw();
    this.word = [...this.card.data.word.toUpperCase()];
    this.pockets.clear();
    this.pocketResults = [];
    this.open = this.word.map((ch) => !isWheelLetter(ch));
    this.used = [];
    this.gift = null;
    if (this.blind) this.giveLetter();
    this.task = null;
    this.last = null;
    this.winner = null;
    this.sector = null;
    this.gained = new Map();
    for (const id of this.order) this.roundPts.set(id, 0);
    // Хто починає: перший раунд — жереб (розсадка перемішана), далі — той, у кого найменше балів
    if (this.roundNo === 1) this.turn = this.order[0];
    else {
      const score = (id: string) => this.total.get(id) ?? 0;
      this.turn = [...this.order].sort((a, b) => score(a) - score(b))[0];
    }
    this.enter("roundIntro", WHEEL_TIMING.roundIntro, () => this.beginTurn(this.turn!));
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
    this.sector = null;
    this.task = null;
    this.enter("spin", this.online(id) ? WHEEL_TIMING.spin : WHEEL_TIMING.skipOffline, () => (this.online(id) ? this.spin() : this.passTurn()));
  }

  private passTurn() {
    const n = this.order.length;
    const i = this.order.indexOf(this.turn!);
    for (let k = 1; k <= n; k++) {
      const id = this.order[(i + k) % n];
      if (this.online(id)) return this.beginTurn(id);
    }
    this.beginTurn(this.order[(i + 1) % n]);
  }

  /** Той самий гравець крутить ще раз */
  private again() {
    this.beginTurn(this.turn!);
  }

  // ---------- Барабан ----------

  private spin() {
    const n = WHEEL_SECTORS.length;
    let sector = Math.floor(this.ctx.random() * n);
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
        return this.enter("letter", WHEEL_TIMING.letter, () => this.letterTimeout());
      case "blitz":
        return this.enter("letter", WHEEL_TIMING.blitz, () => this.letterTimeout());
      case "lantern":
        return this.enter("lantern", WHEEL_TIMING.lantern, () => this.lanternTimeout());
      case "bankrupt": {
        const lost = this.roundPts.get(by) ?? 0;
        add(by, -lost);
        this.stats.get(by)!.bankrupts++;
        return event(lost ? `Мінус ${lost}! Усе нажите — за вітром.` : "Втрачати нічого — і на тому спасибі.", () => this.passTurn());
      }
      case "zero":
        return event("Пусто. Хід переходить далі.", () => this.passTurn());
      case "thief": {
        const victims = this.order.filter((id) => id !== by && (this.roundPts.get(id) ?? 0) > 0);
        if (!victims.length) return event("Красти нема в кого — крути ще раз!", () => this.again());
        const rich = victims.sort((a, b) => (this.roundPts.get(b) ?? 0) - (this.roundPts.get(a) ?? 0))[0];
        const take = Math.min(WHEEL_POINTS.thief * m, this.roundPts.get(rich) ?? 0);
        add(rich, -take);
        add(by, take);
        return event(`Поцуплено ${take} очок! Крути ще раз.`, () => this.again());
      }
      case "gift": {
        const mine = this.roundPts.get(by) ?? 0;
        const others = this.order.filter((id) => id !== by);
        if (!mine || !others.length) return event("Дарувати нічого — пощастило. Крути ще раз!", () => this.again());
        const poor = others.sort((a, b) => (this.roundPts.get(a) ?? 0) - (this.roundPts.get(b) ?? 0))[0];
        const give = Math.min(WHEEL_POINTS.gift * m, mine);
        add(by, -give);
        add(poor, give);
        return event(`${give} очок ідуть найбіднішому. Крути ще раз.`, () => this.again());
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

  private guessLetter(raw: string) {
    const letter = raw.trim().toUpperCase().normalize("NFC");
    if (!WHEEL_ALPHABET.includes(letter) || this.used.includes(letter)) return;
    const s = WHEEL_SECTORS[this.sector!];
    const by = this.turn!;
    this.used.push(letter);
    let count = 0;
    this.word.forEach((ch, i) => {
      if (ch === letter && !this.open[i]) {
        this.open[i] = true;
        count++;
      }
    });
    let gained = 0;
    const double = s.kind === "double";
    if (count) {
      this.stats.get(by)!.letters += count;
      // Подвоєння: якщо подвоювати нічого — хоч по 200 за літеру
      if (double) gained = Math.max(this.roundPts.get(by) ?? 0, 200 * count * this.mult());
      else gained = (s.value ?? 0) * count * this.mult();
      this.roundPts.set(by, (this.roundPts.get(by) ?? 0) + gained);
    }
    this.last = { kind: "letter", by, letter, count, gained, double };
    if (count && this.solvedAll()) return this.enter("result", WHEEL_TIMING.result, () => this.endRound(by));
    this.enter("result", WHEEL_TIMING.result, () => (count ? this.again() : this.passTurn()));
  }

  private letterTimeout() {
    this.last = { kind: "letter", by: this.turn!, letter: null, count: 0, gained: 0, double: false };
    this.enter("result", WHEEL_TIMING.result, () => this.passTurn());
  }

  private solvedAll() {
    return this.open.every(Boolean);
  }

  // ---------- Ліхтарик ----------

  private lantern(index: number) {
    if (!Number.isInteger(index) || index < 0 || index >= this.word.length || this.open[index]) return;
    const letter = this.word[index];
    const by = this.turn!;
    let count = 0;
    this.word.forEach((ch, i) => {
      if (ch === letter && !this.open[i]) {
        this.open[i] = true;
        count++;
      }
    });
    if (!this.used.includes(letter)) this.used.push(letter);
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
    const lost = this.roundPts.get(by) ?? 0;
    this.roundPts.set(by, 0);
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
    if (!["spin", "spinning", "event", "letter", "lantern", "task", "solve"].includes(this.phase)) return;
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
    this.task = null;
    this.turn = null;
    this.open = this.open.map(() => true);
    this.roundPts.set(winner, (this.roundPts.get(winner) ?? 0) + WHEEL_POINTS.roundWin * this.mult());
    this.pocketResults = [...this.pockets].map(([id, p]) => {
      const ok = this.matches(p.text);
      if (ok) this.roundPts.set(id, (this.roundPts.get(id) ?? 0) + p.points);
      return { id, text: p.text, ok, gained: ok ? p.points : 0 };
    });
    // У загальний рахунок ідуть очки раунду всіх гравців; переможцеві — ще й бонус
    this.gained = new Map();
    for (const [id, p] of this.roundPts) {
      if (p > 0) {
        this.ctx.addScore(id, p);
        this.total.set(id, (this.total.get(id) ?? 0) + p);
      }
      this.gained.set(id, p);
    }
    const last = this.roundNo >= WHEEL_ROUNDS;
    this.enter("roundEnd", WHEEL_TIMING.roundEnd, () =>
      this.enter("scores", WHEEL_TIMING.scores, () => (last ? this.finish() : this.nextRound())),
    );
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
    const tasks = best("tasks", 1);
    if (tasks) out.push({ id: "tasks", emoji: "🏋️", title: "Спортсмен і артист", playerId: tasks[0], text: `завдань зараховано: ${tasks[1]}` });
    const bankrupts = best("bankrupts", 1);
    if (bankrupts) out.push({ id: "bankrupts", emoji: "💸", title: "Магніт для банкрутства", playerId: bankrupts[0], text: `банкрутств: ${bankrupts[1]}` });
    return out;
  }

  /** Слово раунду: без повторів у кімнаті; що далі раунд — то довше слово */
  private draw(): Card {
    const all = WHEEL_WORDS.map(({ id, ...data }) => ({ id, data }));
    let pool = all.filter((c) => !this.usedCards.has(c.id) && !this.ctx.usedContent.has(c.id));
    if (!pool.length) pool = all.filter((c) => !this.usedCards.has(c.id));
    if (!pool.length) pool = all;
    const len = (c: Card) => normalizeWheel(c.data.word).length;
    // Раунд 1 — до 10 літер, 2 — від 8, фінал — найдовші (від 10)
    const fit = pool.filter((c) => (this.roundNo === 1 ? len(c) <= 10 : this.roundNo === 2 ? len(c) >= 8 : len(c) >= 10));
    const list = fit.length ? fit : pool;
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
      wheel: { angle: Math.round(this.angle * 10) / 10, sector: this.sector, spin: this.spinNo },
      roundPts: Object.fromEntries(this.roundPts),
      task: this.task ? { ...this.task, up: [...this.task.up], down: [...this.task.down] } : null,
      last: this.last,
      answer: this.phase === "roundEnd" || this.phase === "scores" ? this.word.join("") : null,
      pockets: [...this.pockets.keys()],
      pocketResults: this.phase === "roundEnd" || this.phase === "scores" ? this.pocketResults : [],
      winner: this.winner,
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
    for (const id of this.order) this.ctx.setPrivate(id, { pocket: this.pockets.get(id) ?? null });
  }
}

export const wheelGame: GameDefinition = {
  info: getGame("wheel")!,
  create: (ctx) => new WheelGame(ctx),
};
