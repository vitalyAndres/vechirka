import {
  ALB_CONTACT_MS,
  getGame,
  isMafia,
  MAFIA_EVENTS,
  MAFIA_MAX_DAYS,
  MAFIA_POINTS,
  MAFIA_ROLES,
  MAFIA_WHY,
  mafiaWinner,
  type AlbPlan,
  type MafiaAction,
  type MafiaClue,
  type MafiaEvent,
  type MafiaLog,
  type MafiaMode,
  type MafiaNote,
  type MafiaPhase,
  type MafiaPocket,
  type MafiaPrivate,
  type MafiaPublic,
  type MafiaRole,
  type MafiaTaskKind,
  type MafiaVote,
  type MafiaWinner,
} from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance, HallWager } from "../types.ts";
import { albHasTime } from "../albatross.ts";
import { shuffle } from "../util.ts";
import { mafiaClue, mafiaFake, mafiaPockets, mafiaSetup } from "./setup.ts";

const SPEED = Number(process.env.GAME_SPEED ?? 1) || 1;
const t = (ms: number) => Math.round(ms / SPEED);

export const MAFIA_TIMING = {
  intro: t(15_000),
  roles: t(30_000),
  dusk: t(7_000),
  night: t(32_000),
  /** Раніше ніч не скінчиться: щоб ніхто не рахував, хто скільки думає */
  nightMin: t(11_000),
  turn: t(16_000),
  turnMin: t(7_000),
  dawn: t(10_000),
  paper: t(12_000),
  talkBase: t(35_000),
  talkEach: t(9_000),
  vote: t(25_000),
  countBase: t(4_500),
  countEach: t(650),
  plea: t(13_000),
  revote: t(15_000),
  exile: t(10_500),
  truth: t(20_000),
  after: t(900),
} as const;

type Turn = NonNullable<MafiaPublic["turn"]>;

interface Night {
  picks: Map<string, string>;
  /** Чия дрібничка спрацьовує цієї ночі */
  armed: Set<string>;
  smear: string | null;
  haunts: Map<string, string>;
  startedAt: number;
}

export class MafiaGame implements GameInstance {
  private phase: MafiaPhase = "intro";
  private timer: MafiaPublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private cancelSoon: (() => void) | null = null;
  private mode: MafiaMode;

  private order: string[] = [];
  private roles = new Map<string, MafiaRole>();
  private setup: MafiaRole[] = [];
  private pockets = new Map<string, { id: MafiaPocket; used: boolean }>();
  private gone: MafiaPublic["gone"] = {};
  private seen = new Set<string>();

  private day = 0;
  private night: Night = this.newNight();
  private turn: Turn | null = null;
  private lastHeal: string | null = null;
  private smearLeft = true;
  private notes = new Map<string, MafiaNote[]>();
  private log: MafiaLog[] = [];
  private fakes: number[] = [];
  private printed = new Set<string>();

  private event: MafiaEvent | null = null;
  private events: MafiaEvent[] = [];
  private morning: MafiaPublic["morning"] = null;
  private points = new Map<string, { target: string; why: MafiaPublic["points"][number]["why"] }>();
  private claims: MafiaPublic["claims"] = {};
  private ready = new Set<string>();
  private votes = new Map<string, string | null>();
  private bells = new Set<string>();
  private accused: string[] = [];
  private tally: MafiaPublic["tally"] = null;
  private peeked = new Set<string>();
  /** Черга «Заплющених очей» на цю ніч */
  private queue: Turn[] = [];

  /** Бали таємні до кінця: інакше рахунок викаже ролі */
  private purse = new Map<string, number>();
  private stats = { checks: new Map<string, number>(), saves: new Map<string, number>(), guesses: new Map<string, number>(), votes: new Map<string, number>(), points: new Map<string, number>() };
  private truth: MafiaPublic["truth"] = null;
  private awards: MafiaPublic["awards"] = [];

  constructor(private ctx: GameContext<MafiaPublic, MafiaPrivate>) {
    this.mode = (["main", "classic", "wild"] as const).find((m) => m === ctx.mode) ?? "main";
  }

  start() {
    const ids = this.ctx.players().map((p) => p.id);
    const rnd = () => this.ctx.random();
    this.order = shuffle(ids, rnd);
    this.setup = mafiaSetup(ids.length, this.mode, rnd);
    const forced = (process.env.MAFIA_ROLES ?? "").split(",").filter((r): r is MafiaRole => r in MAFIA_ROLES);
    // Для перевірок: ролі за порядком входу
    const deck = forced.length ? [...forced, ...this.setup].slice(0, ids.length) : shuffle(this.setup, rnd);
    if (forced.length) this.setup = [...deck];
    ids.forEach((id, i) => this.roles.set(id, deck[i]));
    if (this.mode !== "classic") {
      const plain = ids.filter((id) => this.roles.get(id) === "citizen");
      mafiaPockets(plain.length, rnd).forEach((p, i) => this.pockets.set(plain[i], { id: p, used: false }));
    }
    const only = (process.env.MAFIA_EVENTS ?? "").split(",").filter((e): e is MafiaEvent => e in MAFIA_EVENTS);
    this.events = only.length ? only : shuffle(Object.keys(MAFIA_EVENTS) as MafiaEvent[], rnd);
    this.enter("intro", MAFIA_TIMING.intro, () => this.enter("roles", MAFIA_TIMING.roles, () => this.toDusk()));
  }

  dispose() {
    this.cancelTimer?.();
    this.cancelSoon?.();
    this.cancelTimer = this.cancelSoon = null;
  }

  onConnectionChange() {
    this.sweep();
    this.maybeNext();
    this.publish();
  }

  private newNight(): Night {
    return { picks: new Map(), armed: new Set(), smear: null, haunts: new Map(), startedAt: 0 };
  }

  private enter(phase: MafiaPhase, duration: number, next: () => void) {
    this.dispose();
    this.phase = phase;
    this.timer = { endsAt: this.ctx.now() + duration, duration };
    this.cancelTimer = this.ctx.schedule(duration, next);
    this.publish();
  }

  /** Усі відповіли: закінчуємо трохи згодом, щоб останній устиг побачити свій вибір */
  private soon(ms: number, next: () => void) {
    if (this.cancelSoon || (this.timer && this.timer.endsAt - this.ctx.now() <= ms)) return;
    this.cancelSoon = this.ctx.schedule(ms, () => {
      this.cancelSoon = null;
      next();
    });
  }

  // ---------- Мешканці ----------

  private isAlive(id: string) {
    return !this.gone[id] && this.roles.has(id);
  }

  private get alive() {
    return this.order.filter((id) => this.isAlive(id));
  }

  /** Живі й на зв'язку: лише на них чекаємо */
  private present() {
    const on = new Set(this.ctx.players().filter((p) => p.connected).map((p) => p.id));
    return this.alive.filter((id) => on.has(id));
  }

  /** Хто зовсім вийшов із кімнати, той виїжджає з міста */
  private sweep() {
    if (this.truth) return;
    const here = new Set(this.ctx.players().map((p) => p.id));
    for (const id of this.alive) if (!here.has(id)) this.bury(id, "left");
  }

  private bury(id: string, how: "killed" | "exiled" | "left") {
    this.gone[id] = { how, day: this.day, role: this.roles.get(id)! };
    this.points.delete(id);
    for (const [by, p] of this.points) if (p.target === id) this.points.delete(by);
    this.votes.delete(id);
    this.ready.delete(id);
  }

  private winner(): MafiaWinner | null {
    return mafiaWinner(this.alive.map((id) => this.roles.get(id)!));
  }

  private mafia() {
    const rank: MafiaRole[] = ["don", "goon", "editor"];
    return this.alive.filter((id) => isMafia(this.roles.get(id))).sort((a, b) => rank.indexOf(this.roles.get(a)!) - rank.indexOf(this.roles.get(b)!));
  }

  private pay(id: string | null | undefined, n: number) {
    if (id) this.purse.set(id, (this.purse.get(id) ?? 0) + n);
  }

  private bump(m: Map<string, number>, id: string) {
    m.set(id, (m.get(id) ?? 0) + 1);
  }

  private note(id: string, n: MafiaNote) {
    this.notes.set(id, [...(this.notes.get(id) ?? []), n]);
  }

  // ---------- Ніч ----------

  private toDusk() {
    this.sweep();
    const w = this.winner();
    if (w || this.day >= MAFIA_MAX_DAYS) return this.toTruth(w ?? "mafia");
    this.day++;
    this.night = this.newNight();
    this.morning = null;
    this.tally = null;
    this.accused = [];
    this.points.clear();
    this.votes.clear();
    this.bells.clear();
    this.ready.clear();
    this.event = null;
    this.turn = null;
    this.enter("dusk", MAFIA_TIMING.dusk, () => this.toNight());
  }

  private toNight() {
    this.night.startedAt = this.ctx.now();
    if (this.mode === "classic") {
      this.queue = (["mafia", "cop", "doctor"] as Turn[]).filter((x) => x === "mafia" || this.setup.includes(x));
      return this.nextTurn();
    }
    this.enter("night", MAFIA_TIMING.night, () => this.toDawn());
  }

  /** «Заплющені очі»: ведучий будить наступних. Роль, якої вже нема, теж кличемо — інакше всі зрозуміють */
  private nextTurn() {
    const next = this.queue.shift();
    if (!next) return this.toDawn();
    this.turn = next;
    this.night.startedAt = this.ctx.now();
    const real = this.present().some((id) => this.awake(id));
    this.enter("night", real ? MAFIA_TIMING.turn : Math.round(MAFIA_TIMING.turnMin * (1 + this.ctx.random() * 0.7)), () => this.nextTurn());
  }

  private awake(id: string) {
    if (!this.turn) return true;
    const r = this.roles.get(id);
    return this.turn === "mafia" ? isMafia(r) : r === this.turn;
  }

  private taskOf(id: string): { kind: MafiaTaskKind; targets: string[] } | null {
    if (this.phase !== "night" || !this.isAlive(id) || !this.awake(id)) return null;
    const role = this.roles.get(id)!;
    const others = this.alive.filter((x) => x !== id);
    const outsiders = others.filter((x) => !(isMafia(role) && isMafia(this.roles.get(x))));
    if (isMafia(role)) return { kind: this.day === 1 ? "scout" : "kill", targets: outsiders };
    if (role === "cop") {
      const known = new Set((this.notes.get(id) ?? []).flatMap((n) => (n.kind === "check" ? [n.target] : [])));
      const fresh = others.filter((x) => !known.has(x));
      return { kind: "check", targets: fresh.length ? fresh : others };
    }
    if (role === "doctor" && this.day > 1) return { kind: "heal", targets: this.alive.filter((x) => x !== this.lastHeal) };
    if (role === "barman") return { kind: "pour", targets: others };
    if (role === "watch") return { kind: "watch", targets: others };
    if (this.night.armed.has(id) && this.pockets.get(id)?.id === "lamp") return { kind: "lamp", targets: others };
    return this.mode === "classic" ? null : { kind: "guess", targets: others };
  }

  private toDawn() {
    const n = this.night;
    const role = (r: MafiaRole) => this.alive.find((id) => this.roles.get(id) === r);
    const picked = (id: string | undefined) => (id ? n.picks.get(id) : undefined);
    const pockets = (id: MafiaPocket) => this.alive.filter((x) => n.armed.has(x) && this.pockets.get(x)?.id === id);

    const barman = role("barman");
    const drunk = picked(barman) ?? null;
    const sober = (id: string | undefined): id is string => !!id && id !== drunk;

    // Мафія: слово Дона головне, але йде той, хто тверезий
    const gang = this.mafia();
    const killer = this.day > 1 ? gang.find((id) => sober(id)) : undefined;
    const order = picked(gang.find((id) => this.roles.get(id) === "don" && sober(id))) ?? gang.filter(sober).map(picked).find(Boolean);
    const target = killer && order && this.isAlive(order) ? order : null;

    const doctor = role("doctor");
    const healed = sober(doctor) && this.day > 1 ? picked(doctor) ?? null : null;
    this.lastHeal = this.day > 1 ? picked(doctor) ?? null : null;
    const locked = pockets("lock");

    // Хто куди ходить цієї ночі
    const walks = new Map<string, string>();
    if (killer && target) walks.set(killer, target);
    if (this.day === 1) {
      const scout = gang.find((id) => sober(id) && n.picks.has(id));
      if (scout) walks.set(scout, n.picks.get(scout)!);
    }
    for (const id of [role("cop"), this.day > 1 ? doctor : undefined, barman, role("watch")]) if (sober(id) && n.picks.has(id)) walks.set(id, n.picks.get(id)!);
    const lamps = pockets("lamp").filter((id) => sober(id) && n.picks.has(id));
    for (const id of lamps) walks.set(id, n.picks.get(id)!);

    const saved = !!target && healed === target;
    const shut = !!target && locked.includes(target);
    const victim = target && !saved && !shut ? target : null;

    // Нотатки кожному
    if (drunk) {
      this.note(drunk, { night: this.day, kind: "drunk" });
      const gangPicked = gang.length === 1 && gang[0] === drunk && this.day > 1 && n.picks.has(drunk);
      this.note(barman!, { night: this.day, kind: "pour", target: drunk, stopped: gangPicked });
      this.log.push({ night: this.day, kind: "pour", by: barman!, target: drunk, ok: gangPicked });
      if (gangPicked) {
        this.pay(barman, MAFIA_POINTS.pour);
        this.bump(this.stats.saves, barman!);
      }
    }
    const cop = role("cop");
    const checked = sober(cop) ? picked(cop) : undefined;
    if (cop && checked) {
      const bad = isMafia(this.roles.get(checked));
      this.note(cop, { night: this.day, kind: "check", target: checked, mafia: bad });
      this.log.push({ night: this.day, kind: "check", by: cop, target: checked, ok: bad });
      if (bad) {
        this.pay(cop, MAFIA_POINTS.check);
        this.bump(this.stats.checks, cop);
      }
    }
    const watch = role("watch");
    const guarded = sober(watch) ? picked(watch) : undefined;
    if (watch && guarded) this.note(watch, { night: this.day, kind: "watch", target: guarded, visitors: this.alive.filter((id) => id !== watch && walks.get(id) === guarded) });
    for (const id of lamps) this.note(id, { night: this.day, kind: "lamp", target: n.picks.get(id)!, out: walks.has(n.picks.get(id)!) });
    if (this.day === 1)
      for (const id of gang.filter((x) => sober(x) && n.picks.has(x))) {
        const x = n.picks.get(id)!;
        this.note(id, { night: 1, kind: "scout", target: x, active: !["citizen", "jester"].includes(this.roles.get(x)!) });
      }
    if (doctor && healed) this.note(doctor, { night: this.day, kind: "heal", target: healed, saved });
    for (const id of locked) this.note(id, { night: this.day, kind: "lock", saved: target === id });
    for (const id of n.armed) {
      const p = this.pockets.get(id);
      if (p) p.used = true;
    }
    if (saved) {
      this.pay(doctor, MAFIA_POINTS.save);
      this.bump(this.stats.saves, doctor!);
      this.log.push({ night: this.day, kind: "saved", by: doctor!, target });
    } else if (shut) {
      this.pay(target, MAFIA_POINTS.save);
      this.bump(this.stats.saves, target!);
      this.log.push({ night: this.day, kind: "locked", by: null, target });
    } else if (victim) this.log.push({ night: this.day, kind: "kill", by: killer!, target: victim });
    else this.log.push({ night: this.day, kind: "quiet", by: null, target: null });
    // Влучні сни рахуємо відразу, але покажемо лише наприкінці
    for (const [id, x] of n.picks)
      if (this.isAlive(id) && !lamps.includes(id) && this.roles.get(id) !== "jester" && this.idle(id) && isMafia(this.roles.get(x))) {
        this.pay(id, MAFIA_POINTS.guess);
        this.bump(this.stats.guesses, id);
      }

    const out = new Set(walks.keys());
    if (victim) this.bury(victim, "killed");
    for (const id of this.alive) this.pay(id, MAFIA_POINTS.night);

    this.turn = null;
    this.event = this.mode === "wild" ? this.events[(this.day - 1) % this.events.length] : null;
    this.morning = { victim, saved: saved || shut, clues: this.papers(out), knock: this.knock(), note: null };
    this.enter("dawn", MAFIA_TIMING.dawn, () => this.toPaper());
  }

  /** Хто вночі лише бачить сни */
  private idle(id: string) {
    const r = this.roles.get(id);
    return r === "citizen" || (r === "doctor" && this.day === 1);
  }

  private papers(out: Set<string>): MafiaClue[] {
    if (this.mode === "classic" || this.event === "rain" || this.winner()) return [];
    const input = { alive: this.alive, roles: this.roles, out, seen: this.printed, rnd: () => this.ctx.random() };
    const list: MafiaClue[] = [];
    for (let i = 0; i < (this.event === "extra" ? 2 : 1); i++) {
      const c = mafiaClue(input);
      if (c && !list.some((x) => x.kind === c.kind)) list.push(c);
    }
    const editor = this.alive.find((id) => this.roles.get(id) === "editor");
    const smear = this.night.smear;
    if (editor && smear && this.isAlive(smear) && this.smearLeft) {
      this.smearLeft = false;
      this.fakes.push(this.day);
      const i = Math.floor(this.ctx.random() * Math.max(1, list.length));
      list[Math.min(i, list.length)] = mafiaFake(smear, input);
      this.note(editor, { night: this.day, kind: "fake", target: smear });
      this.log.push({ night: this.day, kind: "fake", by: editor, target: smear });
    }
    return list;
  }

  /** Дім, у який стукає найбільше привидів */
  private knock() {
    const n = new Map<string, number>();
    for (const x of this.night.haunts.values()) if (this.isAlive(x)) n.set(x, (n.get(x) ?? 0) + 1);
    const top = Math.max(0, ...n.values());
    const best = [...n].filter(([, c]) => c === top).map(([id]) => id);
    return best.length ? best[Math.floor(this.ctx.random() * best.length)] : null;
  }

  // ---------- День ----------

  private toPaper() {
    this.sweep();
    const w = this.winner();
    // Записка звучить і тоді, коли все вже скінчилось: вона коротка
    if (w) return this.toTruth(w);
    this.enter("paper", MAFIA_TIMING.paper, () => this.toTalk());
  }

  private toTalk() {
    this.ready.clear();
    const ms = MAFIA_TIMING.talkBase + MAFIA_TIMING.talkEach * this.alive.length;
    this.enter("talk", this.event === "curfew" ? Math.round(ms / 2) : ms, () => this.toVote());
  }

  private toVote() {
    this.sweep();
    this.votes.clear();
    this.tally = null;
    this.accused = [];
    this.enter("vote", MAFIA_TIMING.vote, () => this.toCount());
  }

  private voters() {
    return this.phase === "revote" ? this.alive.filter((id) => !this.accused.includes(id) || this.alive.length <= this.accused.length) : this.alive;
  }

  private ballots(): MafiaVote[] {
    return [...this.votes].filter(([by]) => this.isAlive(by)).map(([by, target]) => ({ by, target, weight: this.bells.has(by) ? 2 : 1 }));
  }

  private toCount() {
    const again = this.phase === "revote";
    const votes = this.ballots();
    const sum = new Map<string | null, number>();
    for (const v of votes) sum.set(v.target, (sum.get(v.target) ?? 0) + v.weight);
    const skip = sum.get(null) ?? 0;
    sum.delete(null);
    const top = Math.max(0, ...sum.values());
    const best = [...sum].filter(([, n]) => n === top).map(([id]) => id!) as string[];
    const nobody = !top || skip > top || (skip === top && best.length === 1) || (again && best.length > 1);
    const tie = !nobody && best.length > 1;
    const exiled = !nobody && best.length === 1 ? best[0] : null;
    this.accused = tie ? this.order.filter((id) => best.includes(id)) : [];
    this.tally = { votes: shuffle(votes, () => this.ctx.random()), hidden: this.event === "masks", exiled, tie, again };
    for (const by of this.bells) {
      const p = this.pockets.get(by);
      if (p && this.votes.has(by)) p.used = true;
    }
    this.enter("count", MAFIA_TIMING.countBase + MAFIA_TIMING.countEach * votes.length, () => {
      if (tie) return this.enter("plea", MAFIA_TIMING.plea * Math.min(3, best.length), () => this.toRevote());
      if (exiled) return this.toExile(exiled);
      this.log.push({ night: this.day, kind: "exile", by: null, target: null });
      this.toDusk();
    });
  }

  private toRevote() {
    this.votes.clear();
    this.tally = null;
    this.phase = "revote";
    this.enter("revote", MAFIA_TIMING.revote, () => this.toCount());
  }

  private toExile(id: string) {
    if (!this.isAlive(id)) return this.toDusk();
    const bad = isMafia(this.roles.get(id));
    if (bad)
      for (const v of this.tally!.votes)
        if (v.target === id && !isMafia(this.roles.get(v.by))) {
          this.pay(v.by, MAFIA_POINTS.vote);
          this.bump(this.stats.votes, v.by);
        }
    this.log.push({ night: this.day, kind: "exile", by: null, target: id, ok: bad });
    this.bury(id, "exiled");
    this.accused = [id];
    this.enter("exile", MAFIA_TIMING.exile, () => this.toDusk());
  }

  // ---------- Правда ----------

  private toTruth(winner: MafiaWinner) {
    const jester = Object.entries(this.gone).find(([, g]) => g.how === "exiled" && g.role === "jester")?.[0] ?? null;
    for (const [id, r] of this.roles) {
      const team = MAFIA_ROLES[r].team;
      if (team === winner) this.pay(id, winner === "town" ? MAFIA_POINTS.town : MAFIA_POINTS.mafia);
      if (id === jester) this.pay(id, MAFIA_POINTS.jester);
    }
    const here = new Set(this.ctx.players().map((p) => p.id));
    const points: Record<string, number> = {};
    for (const [id, n] of this.purse) {
      points[id] = n;
      if (here.has(id)) this.ctx.addScore(id, n);
    }
    this.truth = { winner, jester, roles: Object.fromEntries(this.roles), log: this.log, fakes: this.fakes, points };
    this.enter("truth", MAFIA_TIMING.truth, () => this.finish());
  }

  private finish() {
    this.dispose();
    this.phase = "final";
    this.timer = null;
    const best = (m: Map<string, number>, min = 1) => [...m].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1])[0];
    const add = (m: Map<string, number>, emoji: string, title: string, text: (n: number) => string, min = 1) => {
      const b = best(m, min);
      if (b) this.awards.push({ id: title, playerId: b[0], emoji, title, text: text(b[1]) });
    };
    add(this.stats.votes, "⚖️", "Голос правди", (n) => `голосів проти мафії: ${n}`);
    add(this.stats.checks, "🔎", "Нюх", (n) => `знайдено мафії: ${n}`);
    add(this.stats.saves, "🛡️", "Янгол-охоронець", (n) => `врятовано життів: ${n}`);
    add(this.stats.guesses, "🌙", "Віщі сни", (n) => `влучних снів: ${n}`, 2);
    if (this.truth?.jester) this.awards.push({ id: "jester", playerId: this.truth.jester, emoji: "🃏", title: "Мрія здійснилась", text: "місто саме на це проголосувало" });
    if (this.truth?.winner === "mafia") {
      const alive = this.mafia()[0];
      if (alive) this.awards.push({ id: "boss", playerId: alive, emoji: "🎩", title: "Хазяїн міста", text: "ніхто нічого не доведе" });
    }
    this.awards = this.awards.slice(0, 4);
    this.publish();
  }

  // ---------- Дії ----------

  onAction(id: string, raw: unknown) {
    const a = raw as MafiaAction | null;
    if (!a || typeof a !== "object" || !this.roles.has(id)) return;
    if (!this.act(id, a)) return;
    this.maybeNext();
    this.publish();
  }

  private act(id: string, a: MafiaAction): boolean {
    const alive = this.isAlive(id);
    switch (a.type) {
      case "seen":
        if (this.phase !== "roles" || this.seen.has(id)) return false;
        this.seen.add(id);
        return true;
      case "pick": {
        const task = this.taskOf(id);
        if (!task?.targets.includes(a.target)) return false;
        this.night.picks.set(id, a.target);
        return true;
      }
      case "arm": {
        const p = this.pockets.get(id);
        if (!alive || !p || p.used) return false;
        if (p.id === "bell") {
          if (this.phase !== "vote" && this.phase !== "revote") return false;
          if (a.on) this.bells.add(id);
          else this.bells.delete(id);
          return true;
        }
        if (this.phase !== "night") return false;
        if (a.on) this.night.armed.add(id);
        else this.night.armed.delete(id);
        return true;
      }
      case "smear":
        if (this.phase !== "night" || !alive || this.roles.get(id) !== "editor" || !this.smearLeft) return false;
        if (a.target !== null && (!this.isAlive(a.target) || isMafia(this.roles.get(a.target)))) return false;
        this.night.smear = a.target;
        return true;
      case "note": {
        const m = this.morning;
        if (this.phase !== "dawn" || !m || m.victim !== id || !this.isAlive(a.target)) return false;
        if (!m.note && isMafia(this.roles.get(a.target)) && !isMafia(this.roles.get(id))) this.pay(id, MAFIA_POINTS.note);
        else if (m.note) return false;
        m.note = a.target;
        return true;
      }
      case "point": {
        if (this.phase !== "talk" || !alive) return false;
        if (a.target === null) return this.points.delete(id);
        if (a.target === id || !this.isAlive(a.target)) return false;
        const why = MAFIA_WHY.find((w) => w.id === a.why)?.id ?? "eyes";
        this.points.delete(id);
        this.points.set(id, { target: a.target, why });
        this.bump(this.stats.points, a.target);
        return true;
      }
      case "claim":
        if (this.phase !== "talk" || !alive) return false;
        if (a.role === null) delete this.claims[id];
        else if (this.setup.includes(a.role) || a.role === "citizen") this.claims[id] = a.role;
        else return false;
        return true;
      case "ready":
        if (this.phase !== "talk" || !alive) return false;
        if (this.ready.has(id)) this.ready.delete(id);
        else this.ready.add(id);
        return true;
      case "vote":
        if ((this.phase !== "vote" && this.phase !== "revote") || !this.voters().includes(id)) return false;
        if (a.target !== null) {
          if (a.target === id || !this.isAlive(a.target)) return false;
          if (this.phase === "revote" && !this.accused.includes(a.target)) return false;
        }
        this.votes.set(id, a.target);
        return true;
      case "haunt":
        if (this.phase !== "night" || alive || this.peeked.has(id) || !this.isAlive(a.target)) return false;
        this.night.haunts.set(id, a.target);
        return true;
      case "peek":
        if (alive || this.peeked.has(id)) return false;
        this.peeked.add(id);
        this.night.haunts.delete(id);
        return true;
    }
    return false;
  }

  /** Усі на зв'язку вже відповіли — не чекаємо таймера */
  private maybeNext() {
    const all = (ok: (id: string) => boolean, list = this.present()) => list.length > 0 && list.every(ok);
    switch (this.phase) {
      case "roles":
        if (all((id) => this.seen.has(id))) this.soon(MAFIA_TIMING.after * 2, () => this.toDusk());
        return;
      case "night": {
        const workers = this.present().filter((id) => this.taskOf(id));
        if (!workers.length || !workers.every((id) => this.night.picks.has(id) || (this.night.armed.has(id) && this.pockets.get(id)?.id === "lock"))) return;
        const min = this.turn ? MAFIA_TIMING.turnMin : MAFIA_TIMING.nightMin;
        const spent = this.ctx.now() - this.night.startedAt;
        this.soon(Math.max(MAFIA_TIMING.after * 2, min - spent) + this.ctx.random() * MAFIA_TIMING.after * 2, () => (this.turn ? this.nextTurn() : this.toDawn()));
        return;
      }
      case "talk": {
        const here = this.present();
        // Боти згодні голосувати, коли згодні люди
        const people = here.filter((id) => !this.ctx.players().find((p) => p.id === id)?.bot);
        const list = people.length ? people : here;
        if (list.filter((id) => this.ready.has(id)).length * 2 > list.length) this.soon(MAFIA_TIMING.after * 2, () => this.toVote());
        else {
          this.cancelSoon?.();
          this.cancelSoon = null;
        }
        return;
      }
      case "vote":
      case "revote": {
        const list = this.present().filter((id) => this.voters().includes(id));
        if (all((id) => this.votes.has(id), list)) this.soon(MAFIA_TIMING.after * 2, () => this.toCount());
        return;
      }
    }
  }

  /** Западліст краде час розмов */
  albatross(): AlbPlan | null {
    if (this.phase !== "talk" || !albHasTime(this.ctx, this.timer, 25_000 / SPEED)) return null;
    const day = this.day;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      if (this.phase !== "talk" || this.day !== day || !this.timer) return;
      const left = this.timer.endsAt - this.ctx.now() - t(12_000);
      if (left < 3000) return;
      this.cancelTimer?.();
      this.timer = { endsAt: this.ctx.now() + left, duration: this.timer.duration };
      this.cancelTimer = this.ctx.schedule(left, () => this.toVote());
      this.publish();
    });
    return { kind: "grab", phone: null, el: "mafia-clock", loot: "🕐", say: "Западліст краде дванадцять секунд із ваших розмов! Говоріть швидше." };
  }

  wager(): HallWager | null {
    if (!["talk", "vote", "count", "plea", "revote", "exile"].includes(this.phase)) return null;
    const ghosts = Object.keys(this.gone).filter((id) => this.ctx.players().some((p) => p.id === id));
    if (!ghosts.length) return null;
    const done = this.tally && !this.tally.tie ? [this.tally.exiled ?? "none"] : null;
    const who = this.tally?.exiled;
    return {
      key: `mafia-${this.day}`,
      title: "Кого виженуть сьогодні?",
      options: [
        ...this.order.filter((id) => this.isAlive(id) || id === who).map((id) => ({ id, label: this.ctx.players().find((p) => p.id === id)?.name ?? "?", emoji: "" })),
        { id: "none", label: "Нікого", emoji: "" },
      ],
      bettors: ghosts.filter((id) => id !== who),
      points: 60,
      quiet: true,
      open: this.phase === "talk",
      timer: null,
      // Результат — лише коли його вже видно на ТВ
      result: this.phase === "exile" || (this.phase === "count" && !who) ? done : null,
    };
  }

  // ---------- Стан ----------

  private publish() {
    const now = this.ctx.now();
    const working = this.phase === "night" ? this.alive.filter((id) => this.night.picks.has(id) || this.night.armed.has(id)).length : 0;
    const done: Partial<Record<MafiaPhase, () => string[]>> = {
      roles: () => [...this.seen],
      talk: () => [...this.ready],
      vote: () => [...this.votes.keys()],
      revote: () => [...this.votes.keys()],
    };
    const live = this.event === "open" && (this.phase === "vote" || this.phase === "revote");
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      serverNow: now,
      timer: this.timer,
      day: this.day,
      order: this.order,
      alive: this.alive,
      gone: this.gone,
      setup: [...this.setup].sort((a, b) => Object.keys(MAFIA_ROLES).indexOf(a) - Object.keys(MAFIA_ROLES).indexOf(b)),
      turn: this.turn,
      asleep: this.mode === "classic" ? 0 : working,
      done: done[this.phase]?.() ?? [],
      event: this.event,
      morning: this.morning && (this.phase === "dawn" ? { ...this.morning, clues: [], note: null } : this.morning),
      points: [...this.points].map(([by, p]) => ({ by, ...p })),
      claims: this.claims,
      accused: this.accused,
      tally: live ? { votes: this.ballots(), hidden: false, exiled: null, tie: false, again: false } : this.tally && this.event === "masks" ? { ...this.tally, votes: this.tally.votes.map((v) => ({ ...v, by: "" })) } : this.tally,
      truth: this.truth,
      awards: this.awards,
    });
    for (const p of this.ctx.players()) if (this.roles.has(p.id)) this.ctx.setPrivate(p.id, this.view(p.id));
  }

  private view(id: string): MafiaPrivate {
    const role = this.roles.get(id)!;
    const alive = this.isAlive(id);
    const task = this.taskOf(id);
    const pocket = this.pockets.get(id);
    const m = this.morning;
    const awakeMafia = this.phase === "night" && isMafia(role) && this.awake(id);
    return {
      role,
      mates: isMafia(role) ? this.order.filter((x) => x !== id && isMafia(this.roles.get(x))).map((x) => ({ id: x, role: this.roles.get(x)!, pick: awakeMafia && this.isAlive(x) ? this.night.picks.get(x) ?? null : null })) : [],
      seen: this.seen.has(id),
      task: task && { ...task, pick: this.night.picks.get(id) ?? null },
      pocket: pocket ? { ...pocket, armed: this.night.armed.has(id) || this.bells.has(id) } : null,
      smear: role === "editor" && alive ? { left: this.smearLeft, target: this.night.smear, targets: this.alive.filter((x) => !isMafia(this.roles.get(x))) } : null,
      notes: this.notes.get(id) ?? [],
      dying: this.phase === "dawn" && m?.victim === id ? { targets: this.alive, pick: m.note } : null,
      vote: this.votes.get(id) ?? null,
      voted: this.votes.has(id),
      ghost: alive ? null : { roles: this.peeked.has(id) ? Object.fromEntries(this.roles) : null, targets: this.alive, haunt: this.night.haunts.get(id) ?? null },
    };
  }
}

export const mafiaGame: GameDefinition = {
  info: getGame("mafia")!,
  create: (ctx) => new MafiaGame(ctx),
};
