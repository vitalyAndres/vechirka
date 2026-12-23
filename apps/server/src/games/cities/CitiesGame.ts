import {
  ALB_CONTACT_MS,
  CIT,
  CIT_SCALE,
  citBoard,
  citDist,
  citEast,
  citKm,
  citLetter,
  getGame,
  whereKm,
  type AlbPlan,
  type CitAction,
  type CitArea,
  type CitMode,
  type CitNoteKind,
  type CitPhase,
  type CitPrivate,
  type CitPublic,
  type CitRow,
  type CitSkip,
  type CitStop,
  type CitTwist,
} from "@vechirka/shared";
import { albHasTime, albPick } from "../albatross.ts";
import type { GameContext, GameDefinition, GameInstance, HallWager } from "../types.ts";
import { cleanText, shuffle } from "../util.ts";
import { cityPool, findCity, placeOf, spotOf, type City } from "./atlas.ts";

/** Тривалості, мс */
export const CIT_TIMING = {
  intro: 12_000,
  letter: 5200,
  /** Якщо в раунді є умова, її треба прочитати */
  letterTwist: 8200,
  answer: 34_000,
  help: 9000,
  grace: 900,
  /** Ланцюжок: перший хід довгий, далі дедалі коротші */
  turn: 26_000,
  turnMin: 13_000,
  landed: 6800,
  steal: 10_000,
  tripStop: 520,
  trip: 6500,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(CIT_TIMING) as (keyof typeof CIT_TIMING)[]) CIT_TIMING[k] /= speed;

const WORLD_TWISTS: CitTwist[] = ["fog", "wild", "east", "west", "flag", "long", "capital"];
const forced = process.env.CITIES_TWISTS?.split(",").filter((t): t is CitTwist => WORLD_TWISTS.includes(t as CitTwist));

/** Скільки ходів у ланцюжку: порівну кожному, разом десь дванадцять-шістнадцять */
export const citTurns = (players: number) => players * Math.max(2, Math.ceil(12 / players));

interface Flight {
  city: City;
  half: boolean;
  /** Скільки мс лишалося: у ланцюжку це теж бали */
  left: number;
  bird: boolean;
}

interface Seat {
  id: string;
  flight: Flight | null;
  note: CitPrivate["note"];
  maybe: City | null;
  help: City[] | null;
  stamps: Set<string>;
  tries: number;
  stats: { far: number; farName: string; pearls: number; wins: number; helps: number; steals: number; km: number };
}

export class CitiesGame implements GameInstance {
  private mode: CitMode;
  private area: CitArea;
  private phase: CitPhase = "intro";
  private timer: CitPublic["timer"] = null;
  private cancel: (() => void) | null = null;
  private extra: (() => void)[] = [];
  private seats = new Map<string, Seat>();
  private order: string[] = [];
  private round = 0;
  private rounds: number = CIT.rounds;
  private twists: (CitTwist | null)[] = [];
  private used = new Set<City>();
  private freeBy = new Map<string, number>();
  private head!: City;
  private letter = "";
  private letterAt = 0;
  private skipped: CitSkip[] = [];
  private trail: CitStop[] = [];
  private visited: string[] = [];
  private rows: CitRow[] = [];
  private turnIndex = -1;
  private missed: string | null = null;
  private bird: string | null = null;
  private helpAt = 0;
  private noteN = 0;
  private awards: CitPublic["awards"] = [];

  constructor(private ctx: GameContext<CitPublic, CitPrivate>) {
    this.mode = ctx.mode === "chain" || ctx.mode === "ukraine" ? ctx.mode : "main";
    this.area = this.mode === "ukraine" ? "ukraine" : "world";
  }

  start() {
    this.order = shuffle(this.ctx.players(), this.ctx.random).map((p) => p.id);
    for (const id of this.order)
      this.seats.set(id, { id, flight: null, note: null, maybe: null, help: null, stamps: new Set(), tries: 0, stats: { far: 0, farName: "", pearls: 0, wins: 0, helps: 0, steals: 0, km: 0 } });
    this.rounds = this.mode === "chain" ? citTurns(this.order.length) : CIT.rounds;
    if (this.mode !== "chain") {
      const eastward = this.ctx.random() < 0.5;
      // Умови — через раз; перший раунд простий, останній і так подвійний
      const pool = forced?.length ? forced : shuffle(WORLD_TWISTS.filter((t) => t !== "capital" || this.area === "world"), this.ctx.random)
        // Вітер буває один за гру
        .filter((t) => t !== (eastward ? "west" : "east"));
      let k = 0;
      this.twists = Array.from({ length: this.rounds }, (_, i) => (i % 2 === 1 && i < this.rounds - 1 ? (pool[k++ % pool.length] ?? null) : null));
    }
    for (const c of cityPool(this.area)) this.freeBy.set(c.first, (this.freeBy.get(c.first) ?? 0) + 1);
    // Вилітаємо звідкись із дому
    const homes = cityPool("ukraine").filter((c) => c.rare <= 2);
    this.land(albPick(this.ctx, homes)!, null, 0);
    this.enter("intro", CIT_TIMING.intro, () => this.next());
  }

  dispose() {
    this.cancel?.();
    this.cancel = null;
    this.clearExtra();
  }
  private clearExtra() {
    for (const c of this.extra) c();
    this.extra = [];
  }
  private later(ms: number, fn: () => void) {
    this.extra.push(this.ctx.schedule(ms, fn));
  }
  private player(id: string | null) {
    return this.ctx.players().find((p) => p.id === id);
  }
  private active() {
    return this.order.filter((id) => this.player(id)?.connected);
  }
  private get twist() {
    return this.twists[this.round - 1] ?? null;
  }
  private get mult() {
    return this.round === this.rounds || (this.mode === "chain" && this.round > this.rounds - this.order.length) ? 2 : 1;
  }
  private get turn() {
    return this.mode === "chain" && this.turnIndex >= 0 ? this.order[this.turnIndex % this.order.length] : null;
  }

  private enter(phase: CitPhase, ms: number | null, then?: () => void) {
    this.cancel?.();
    this.cancel = null;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancel = this.ctx.schedule(ms, then);
    this.publish();
  }

  // ---------- Маршрут ----------

  private take(c: City) {
    if (this.used.has(c)) return;
    this.used.add(c);
    this.freeBy.set(c.first, (this.freeBy.get(c.first) ?? 1) - 1);
  }
  private free = (c: City) => !this.used.has(c);

  /** Маршрут дійшов до міста: воно стає новою точкою вильоту */
  private land(c: City, by: string | null, km: number) {
    this.take(c);
    this.head = c;
    this.trail.push({ name: c.name, at: c.at, place: placeOf(c, this.area), by, km: Math.round(km), rare: c.rare });
    const spot = spotOf(c, this.area);
    if (!this.visited.includes(spot)) this.visited.push(spot);
    const l = citLetter(c.name, this.letter || null, (ch) => this.freeBy.get(ch) ?? 0);
    if (l) [this.letter, this.letterAt, this.skipped] = [l.letter, l.at, l.skipped];
    else {
      // Такого майже не буває: у назві нема жодної придатної літери — беремо найбагатшу
      const rich = [...this.freeBy].filter(([ch]) => ch !== this.letter).sort((a, b) => b[1] - a[1])[0][0];
      [this.letter, this.letterAt, this.skipped] = [rich, -1, []];
    }
  }
  private km(c: City) {
    return whereKm(this.head.at, c.at);
  }

  private next() {
    if (this.round >= this.rounds) return this.toTrip();
    this.clearExtra();
    this.round++;
    this.rows = [];
    this.bird = null;
    this.missed = null;
    for (const s of this.seats.values()) Object.assign(s, { flight: null, note: null, maybe: null, help: null, tries: 0 });
    if (this.mode === "chain") return this.toTurn();
    this.enter("letter", this.twist || this.mult > 1 ? CIT_TIMING.letterTwist : CIT_TIMING.letter, () => this.toAnswer());
  }

  // ---------- Усі летять ----------

  private toAnswer() {
    this.helpAt = this.ctx.now() + CIT_TIMING.help;
    this.enter("answer", CIT_TIMING.answer, () => this.toBoard());
    this.wake("answer");
    for (const p of this.ctx.players()) if (p.bot) this.later((5500 + this.ctx.random() * 17_000) / speed, () => this.phase === "answer" && this.botFly(p.id));
  }

  /** Кнопка з квитками з'являється за часом: телефонам треба новий стан */
  private wake(phase: CitPhase) {
    const round = this.round;
    this.later(CIT_TIMING.help, () => this.phase === phase && this.round === round && this.publish());
  }

  private checkAll() {
    if (this.phase !== "answer") return;
    const on = this.active();
    if (!on.length || !on.every((id) => this.seats.get(id)!.flight)) return;
    const left = this.timer!.endsAt - this.ctx.now();
    if (left <= CIT_TIMING.grace) return;
    // Дрібна пауза: останній рейс має встигнути злетіти
    this.cancel?.();
    this.cancel = this.ctx.schedule(CIT_TIMING.grace, () => this.toBoard());
  }

  /** Скільки коштує рейс і чому */
  private price(id: string | null, f: Flight, twins: number): Pick<CitRow, "parts" | "points"> {
    const c = f.city;
    const km = this.km(c);
    const parts: CitRow["parts"] = [];
    const tw = this.twist;
    let dist = citDist(km, this.area);
    if (tw === "fog") dist = CIT.distMax - dist;
    if ((tw === "east" && citEast(this.head.at, c.at)) || (tw === "west" && !citEast(this.head.at, c.at))) dist *= 2;
    parts.push([tw === "fog" ? "близько" : "відстань", dist]);
    const rare = CIT.rare[c.rare - 1] * (tw === "wild" ? 2 : 1);
    if (rare) parts.push(["рідкісність", rare]);
    if (tw === "flag" && !this.visited.includes(spotOf(c, this.area))) parts.push(["нові землі", CIT.flag]);
    if (tw === "long") parts.push(["довга назва", CIT.longLetter * c.name.replace(/[^а-щьюяєіїґ]/gi, "").length]);
    if (tw === "capital" && c.capital) parts.push(["столиця", CIT.capital]);
    if (this.mode === "chain") parts.push(["швидкість", Math.min(100, Math.round((f.left * speed) / 1000) * 5)]);
    let sum = parts.reduce((a, p) => a + p[1], 0);
    const cut = (label: string) => {
      const minus = -Math.ceil(sum / 20) * 10;
      parts.push([label, minus]);
      sum += minus;
    };
    if (f.half) cut("готовий квиток");
    if (twins > 1) cut("крісло на двох");
    if (id && !this.seats.get(id)!.stamps.has(spotOf(c, this.area))) {
      parts.push(["штамп", CIT.stamp]);
      sum += CIT.stamp;
    }
    if (f.bird) {
      const minus = -Math.min(CIT.bird, sum);
      parts.push(["птах у двигуні", minus]);
      sum += minus;
    }
    if (this.mult > 1) {
      parts.push(["×2", sum]);
      sum *= 2;
    }
    return { parts: parts.filter((p) => p[1]), points: Math.max(0, sum) };
  }

  private row(id: string | null, f: Flight, twins: number): CitRow {
    const c = f.city;
    return { name: c.name, at: c.at, place: placeOf(c, this.area), by: id, km: Math.round(this.km(c)), rare: c.rare, twins, win: false, ...this.price(id, f, twins) };
  }

  private pay(r: CitRow) {
    if (!r.by) return;
    const s = this.seats.get(r.by)!;
    this.ctx.addScore(r.by, r.points);
    s.stamps.add(spotOf(s.flight!.city, this.area));
    s.stats.km += r.km;
    if (r.km > s.stats.far) [s.stats.far, s.stats.farName] = [r.km, r.name];
    if (r.rare === 4 && !s.flight!.half) s.stats.pearls++;
    if (r.win) s.stats.wins++;
  }

  private toBoard() {
    this.clearExtra();
    const flown = this.order.filter((id) => this.seats.get(id)!.flight).map((id) => [id, this.seats.get(id)!.flight!] as const);
    const count = new Map<City, number>();
    for (const [, f] of flown) count.set(f.city, (count.get(f.city) ?? 0) + 1);
    // Ніхто не злетів — веде автопілот, але без балів
    const rows = flown.length ? flown.map(([id, f]) => this.row(id, f, count.get(f.city)!)) : [{ ...this.row(null, { city: this.auto(), half: false, left: 0, bird: false }, 1), points: 0, parts: [] }];
    rows.sort((a, b) => a.points - b.points || a.km - b.km);
    const top = rows[rows.length - 1];
    for (const r of rows) r.win = r.name === top.name;
    this.rows = rows;
    for (const r of rows) this.pay(r);
    for (const [, f] of flown) this.take(f.city);
    const plan = citBoard(rows.length);
    this.enter("board", plan.total / speed, () => this.next());
    // Поки табло показує бали, маршрут на глобусі ще старий
    this.later(plan.fly / speed, () => {
      this.land([...cityPool(this.area)].find((c) => c.name === top.name)!, top.by, top.km);
      this.publish();
    });
  }

  /** Куди полетить автопілот: щось відоме на цю літеру */
  private auto(): City {
    const list = cityPool(this.area).filter((c) => c.first === this.letter && this.free(c) && c.cc !== "RU");
    const easy = list.filter((c) => c.rare <= 2);
    return albPick(this.ctx, easy.length ? easy : list.length ? list : cityPool(this.area).filter((c) => c.first === this.letter && this.free(c)))!;
  }

  // ---------- Ланцюжок ----------

  private toTurn() {
    // Хто вийшов з гри, того пропускаємо (але не нескінченно)
    for (let i = 0; i < this.order.length; i++) {
      this.turnIndex++;
      if (this.player(this.turn)?.connected) break;
    }
    const k = (this.round - 1) / Math.max(1, this.rounds - 1);
    const ms = CIT_TIMING.turn + (CIT_TIMING.turnMin - CIT_TIMING.turn) * k;
    this.helpAt = this.ctx.now() + CIT_TIMING.help;
    this.enter("turn", ms, () => this.toSteal());
    this.wake("turn");
    const id = this.turn!;
    if (this.player(id)?.bot && this.ctx.random() > 0.12) this.later(Math.min(ms * 0.9, (3500 + this.ctx.random() * 9000) / speed), () => this.phase === "turn" && this.botFly(id));
  }

  private toSteal() {
    this.clearExtra();
    this.missed = this.turn;
    const me = this.seats.get(this.missed!)!;
    me.note = null;
    me.maybe = null;
    this.enter("steal", CIT_TIMING.steal, () => {
      this.landChain(null, { city: this.auto(), half: false, left: 0, bird: false });
    });
    for (const p of this.ctx.players()) if (p.bot && p.id !== this.missed && this.ctx.random() < 0.6) this.later((3000 + this.ctx.random() * 7000) / speed, () => this.phase === "steal" && this.botFly(p.id));
  }

  private landChain(id: string | null, f: Flight) {
    this.clearExtra();
    const row = this.row(id, f, 1);
    row.win = true;
    if (!id) Object.assign(row, { points: 0, parts: [] });
    if (id && this.phase === "steal") this.seats.get(id)!.stats.steals++;
    this.rows = [row];
    this.pay(row);
    this.land(f.city, id, row.km);
    this.enter("landed", CIT_TIMING.landed, () => this.next());
  }

  // ---------- Дії ----------

  private canWrite(id: string) {
    const s = this.seats.get(id);
    if (!s || s.flight) return false;
    return this.phase === "answer" || (this.phase === "turn" && this.turn === id) || (this.phase === "steal" && this.missed !== id);
  }

  private say(s: Seat, kind: CitNoteKind, text: string, maybe: City | null = null) {
    s.note = { kind, text, maybe: maybe?.name ?? null, n: ++this.noteN };
    s.maybe = maybe;
    this.sendPrivate(s);
  }

  onAction(id: string, raw: unknown) {
    const a = raw as CitAction | null;
    const s = this.seats.get(id);
    if (!a || typeof a !== "object" || !s || !this.canWrite(id)) return;
    if (a.t === "name" && typeof a.text === "string") return this.tryName(s, cleanText(a.text, CIT.maxText));
    if (a.t === "maybe" && s.maybe) {
      if (this.free(s.maybe)) return this.fly(s, s.maybe, false);
      return this.say(s, "used", `${s.maybe.name}: тут маршрут уже був`);
    }
    if (a.t === "help" && !s.help && this.phase !== "steal" && this.ctx.now() >= this.helpAt) {
      s.help = this.tickets();
      s.stats.helps++;
      return this.sendPrivate(s);
    }
    if (a.t === "ticket" && s.help) {
      const c = s.help[Number(a.i)];
      if (c && this.free(c)) this.fly(s, c, true);
    }
  }

  /** Три відомі міста на цю літеру: одне ближче, інші як випаде */
  private tickets(): City[] {
    const list = cityPool(this.area)
      .filter((c) => c.first === this.letter && this.free(c) && c.cc !== "RU")
      .sort((a, b) => a.rare - b.rare);
    const easy = list.filter((c) => c.rare <= Math.max(2, list[CIT.helpCount - 1]?.rare ?? 4));
    return shuffle(easy, this.ctx.random).slice(0, CIT.helpCount);
  }

  private tryName(s: Seat, text: string) {
    if (!text) return;
    s.tries++;
    const L = this.letter.toLocaleUpperCase("uk");
    const f = findCity(text, this.area, this.letter, this.free);
    if (f.kind === "old") return this.say(s, "old", `Тепер це ${f.now}. Стара назва не літає`);
    if (f.kind === "country") return this.say(s, "country", "Це країна. Нам би місто");
    if (f.kind === "unknown") return this.say(s, "unknown", "Такого міста в моєму атласі нема");
    if (f.kind === "maybe") return this.say(s, "maybe", "Може, це", f.city);
    if (!f.firsts.includes(this.letter)) return this.say(s, "letter", `${f.city.name}: добре місто, але треба на «${L}»`);
    if (this.area === "ukraine" && f.city.cc !== "UA") return this.say(s, "area", `${f.city.name}: це не в Україні`);
    if (!this.free(f.city)) return this.say(s, "used", `${f.city.name}: тут маршрут уже був`);
    this.fly(s, f.city, false);
  }

  private fly(s: Seat, city: City, half: boolean) {
    const f: Flight = { city, half, left: this.phase === "turn" && this.timer ? this.timer.endsAt - this.ctx.now() : 0, bird: false };
    s.flight = f;
    s.note = null;
    s.maybe = null;
    if (this.mode === "chain") return this.landChain(s.id, f);
    this.publish();
    this.checkAll();
  }

  private botFly(id: string) {
    const s = this.seats.get(id)!;
    if (!this.canWrite(id)) return;
    const r = this.ctx.random();
    const max = r < 0.5 ? 2 : r < 0.85 ? 3 : 4;
    // Боти теж бачать, куди вже летять, і зрідка все одно сідають у чуже крісло
    const copy = this.ctx.random() < 0.2;
    const taken = new Set([...this.seats.values()].map((x) => x.flight?.city));
    const list = cityPool(this.area).filter((c) => c.first === this.letter && this.free(c) && c.cc !== "RU" && (copy || !taken.has(c)));
    const known = list.filter((c) => c.rare <= max);
    const three = shuffle(known.length ? known : list, this.ctx.random).slice(0, 3);
    if (!three.length) return;
    three.sort((a, b) => citDist(this.km(b), this.area) - citDist(this.km(a), this.area));
    this.fly(s, three[this.ctx.random() < 0.6 ? 0 : three.length - 1], false);
  }

  onConnectionChange() {
    this.publish();
    this.checkAll();
  }

  /** Ланцюжок: хто чекає, той вгадує, куди занесе того, чия черга */
  wager(): HallWager | null {
    if (this.mode !== "chain" || !["turn", "steal", "landed"].includes(this.phase)) return null;
    const far = CIT_SCALE[this.area].far;
    const r = this.rows[0];
    return {
      key: `cit-${this.round}`,
      title: `${this.player(this.turn)?.name ?? "?"}: куди занесе?`,
      options: [
        { id: "near", label: `Ближче ${far} км`, emoji: "" },
        { id: "far", label: `Далі ${far} км`, emoji: "" },
      ],
      bettors: this.active().filter((id) => id !== this.turn),
      points: CIT.bet,
      // На ТВ у кутку стоїть табло: ставка живе лише на телефонах
      quiet: true,
      open: this.phase === "turn",
      timer: null,
      // Рейс перехопили чи веде автопілот — ставки згоріли
      result: this.phase !== "landed" || !r ? null : r.by === this.turn ? [r.km > far ? "far" : "near"] : [],
    };
  }

  // ---------- Кінець ----------

  private toTrip() {
    this.clearExtra();
    this.rows = [];
    this.enter("trip", CIT_TIMING.trip + this.trail.length * CIT_TIMING.tripStop, () => this.finish());
  }

  private finish() {
    const best = (key: Exclude<keyof Seat["stats"], "farName">, min = 1) => {
      let top: Seat | null = null;
      for (const s of this.seats.values()) if (s.stats[key] >= min && (!top || s.stats[key] > top.stats[key])) top = s;
      return top;
    };
    const add = (id: string, emoji: string, title: string, s: Seat | null, text: (s: Seat) => string) => s && this.awards.push({ id, emoji, title, playerId: s.id, text: text(s) });
    add("far", "🛫", "Найдальший рейс", best("far"), (s) => `${s.stats.farName}: ${citKm(s.stats.far)} одним махом`);
    add("pearl", "🗺️", "Живий атлас", best("pearls"), (s) => `міст-перлин: ${s.stats.pearls}`);
    let stamps: Seat | null = null;
    for (const s of this.seats.values()) if (s.stamps.size > 1 && (!stamps || s.stamps.size > stamps.stamps.size)) stamps = s;
    add("stamps", "🛂", "Товстий паспорт", stamps, (s) => `${this.area === "world" ? "країн" : "областей"} у паспорті: ${s.stamps.size}`);
    if (this.mode === "chain") add("steal", "🪝", "Чуже крісло", best("steals"), (s) => `перехоплених рейсів: ${s.stats.steals}`);
    else add("wins", "🧭", "Штурман компанії", best("wins", 2), (s) => `разів маршрут летів сюди: ${s.stats.wins}`);
    add("helps", "🎫", "Турист із путівкою", best("helps", 2), (s) => `готових квитків: ${s.stats.helps}`);
    this.enter("final", null);
  }

  // ---------- Альбатрос ----------

  albatross(): AlbPlan | null {
    if (this.phase !== "answer" || this.bird || !albHasTime(this.ctx, this.timer, 3000)) return null;
    const id = albPick(
      this.ctx,
      this.order.filter((x) => this.seats.get(x)!.flight),
    );
    if (!id) return null;
    const round = this.round;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      const f = this.seats.get(id)?.flight;
      if (this.round !== round || this.phase !== "answer" || !f) return;
      f.bird = true;
      this.bird = id;
      this.publish();
    });
    return { kind: "peck", phone: null, el: `cit-seat-${id}`, pecks: 2, say: `Птах у двигуні! ${this.player(id)?.name ?? ""}: рейс летить, але коштує менше.` };
  }

  // ---------- Стан ----------

  private publish() {
    const chain = this.mode === "chain";
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      area: this.area,
      timer: this.timer,
      serverNow: this.ctx.now(),
      order: this.order,
      round: this.round,
      rounds: this.rounds,
      double: this.round > 0 && this.mult > 1,
      twist: this.round ? this.twist : null,
      from: this.trail[this.trail.length - 1] ?? null,
      letter: this.letter,
      letterAt: this.letterAt,
      skipped: this.skipped,
      ways: this.phase === "answer" ? this.order.filter((id) => this.seats.get(id)!.flight).map((id) => ({ id, to: this.seats.get(id)!.flight!.city.at, km: Math.round(this.km(this.seats.get(id)!.flight!.city)) })) : [],
      rows: this.rows,
      trail: this.trail,
      visited: this.visited,
      totalKm: this.trail.reduce((a, s) => a + s.km, 0),
      turn: this.turn,
      next: chain && this.round < this.rounds ? this.order[(this.turnIndex + 1) % this.order.length] : null,
      missed: this.missed,
      bird: this.bird,
      awards: this.awards,
    });
    for (const s of this.seats.values()) this.sendPrivate(s);
  }

  private sendPrivate(s: Seat) {
    const f = s.flight;
    // На табло голова маршруту вже могла пересунутись: беремо відстань із рядка
    const row = this.rows.find((r) => r.by === s.id);
    this.ctx.setPrivate(s.id, {
      note: s.note,
      mine: f ? { name: f.city.name, place: placeOf(f.city, this.area), km: row?.km ?? Math.round(this.km(f.city)), rare: f.city.rare, half: f.half } : null,
      help: s.help ? s.help.map((c) => ({ name: c.name, place: placeOf(c, this.area) })) : null,
      helpAt: this.helpAt,
      stamps: s.stamps.size,
      canWrite: this.canWrite(s.id),
    });
  }
}

export const citiesGame: GameDefinition = {
  info: getGame("cities")!,
  create: (ctx) => new CitiesGame(ctx),
};
