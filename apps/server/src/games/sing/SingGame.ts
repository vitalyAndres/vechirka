import { getGame, SING, SING_GRADES, SING_POINTS, type SingAct, type SingAward, type SingHit, type SingNoteKind, type SingPhase, type SingPrivate, type SingPublic, type SingSongData, type SingWrong } from "@vechirka/shared";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { unseen } from "../seen.ts";
import { cleanText, shuffle } from "../util.ts";
import { singArtistsShared, singBones, singIndex, singMatch, singSound, type SingIndex } from "./match.ts";
import { SING_HITS, SING_SONGS, singSongs, type SingSong } from "./songs.ts";

/** Тривалості, мс */
export const SING_TIMING = {
  intro: 24_000,
  act: 10_500,
  /** Сходинка: подумати й написати, плюс час на прочитання кожної літери */
  step: 13_000,
  letter: 85,
  bones: 14_000,
  /** Усі вгадали або всі просять далі */
  soon: 900,
  reveal: 10_000,
  /** Спершу всі роздивляться відповідь, тоді вихід на сцену */
  walk: 4500,
  sing: 25_000,
  /** Оцінювати можна не раніше, ніж пролунає хоч щось */
  ear: 3000,
  clap: 5500,
  /** Пауза після хибної спроби */
  cool: 2500,
  bot: 2000,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(SING_TIMING) as (keyof typeof SING_TIMING)[]) SING_TIMING[k] /= speed;

interface Act {
  kind: SingAct;
  songs: number;
  lang?: "en" | "uk";
}
const PLANS: Record<string, Act[]> = {
  full: [{ kind: "literal", songs: 4 }, { kind: "english", songs: 4 }, { kind: "paper", songs: 4 }],
  short: [{ kind: "literal", songs: 2 }, { kind: "english", songs: 2 }, { kind: "paper", songs: 2 }],
  en: [{ kind: "literal", songs: 6 }, { kind: "paper", songs: 4, lang: "en" }],
  uk: [{ kind: "english", songs: 6 }, { kind: "paper", songs: 4, lang: "uk" }],
};

interface Stats {
  hits: number;
  fast: number;
  by: number;
  miss: number;
  sang: number;
  clap: number;
}

export const singKey = (id: string) => `sing:${id}`;
const fits = (a: Act, s: SingSong) => !!(a.kind === "paper" ? s.doc && (!a.lang || s.lang === a.lang) : s.say && s.lang === (a.kind === "literal" ? "en" : "uk"));

/** Дії вечора: коли для режиму нема жодної ввімкненої пісні (вимкнено всі українські), граємо звичайну програму */
const planFor = (mode: string, songs: SingSong[]): Act[] => {
  const plan = PLANS[mode] ?? PLANS.full;
  return songs.some((s) => plan.some((a) => fits(a, s))) ? plan : PLANS.full;
};
const five = (n: number) => Math.round(n / 5) * 5;

export class SingGame implements GameInstance {
  private phase: SingPhase = "intro";
  private timer: SingPublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private side: (() => void)[] = [];
  private over = false;

  private ids: string[] = [];
  private acts: (Act & { list: SingSong[] })[] = [];
  private index: SingIndex = new Map();
  private actAt = 0;
  private inAct = 0;
  private no = 0;
  private song: SingSong | null = null;
  private step = 0;

  private hits: SingHit[] = [];
  private byDone = new Set<string>();
  private next = new Set<string>();
  private wrong: SingWrong[] = [];
  private notes = new Map<string, { n: number; kind: SingNoteKind; text: string }>();
  private cool = new Map<string, number>();
  private noteNo = 0;

  private singer: string | null = null;
  private sangAt = 0;
  private shownAt = 0;
  private grades = new Map<string, number>();
  private clap: SingPublic["clap"] = null;
  private stats = new Map<string, Stats>();
  private total: Record<string, number> = {};
  private awards: SingAward[] = [];
  private sent = new Map<string, string>();

  constructor(private ctx: GameContext<SingPublic, SingPrivate>) {}

  private rnd = () => this.ctx.random();
  private get act() {
    return this.acts[this.actAt];
  }
  /** Остання дія подвійна */
  private get mult() {
    return this.act.kind === "paper" ? 2 : 1;
  }
  private get lines(): readonly string[] {
    return (this.act.kind === "paper" ? this.song?.doc?.lines : this.song?.say) ?? [];
  }

  start() {
    this.ids = this.ctx.players().slice(0, SING.maxPlayers).map((p) => p.id);
    for (const id of this.ids) {
      this.stats.set(id, { hits: 0, fast: 0, by: 0, miss: 0, sang: 0, clap: 0 });
      this.total[id] = 0;
    }
    this.pickSongs();
    this.enter("intro", SING_TIMING.intro, () => this.openAct(0));
  }

  dispose() {
    this.over = true;
    this.cancelTimer?.();
    this.side.forEach((f) => f());
  }

  /** Пісні на весь вечір. Дії добирають по черзі, тож коли ввімкнено мало пісень, кожна дія коротшає, а порожня зникає */
  private pickSongs() {
    const songs = singArtistsShared(singSongs(this.ctx.content<SingSongData>()), SING_SONGS);
    const ids = new Set(songs.map((s) => s.id));
    this.index = singIndex([...songs, ...SING_SONGS.filter((s) => !ids.has(s.id))]);
    const acts = planFor(this.ctx.mode ?? "", songs).map((a) => ({ ...a, list: [] as SingSong[] }));
    const free = new Set(songs);
    for (let more = true; more; ) {
      more = false;
      for (const a of acts) {
        if (a.list.length >= a.songs) continue;
        const mine = [...free].filter((s) => fits(a, s));
        if (!mine.length) continue;
        // У папірцях чергуємо мови, щоб не пішли підряд лише англійські
        const last = a.list.at(-1)?.lang;
        const other = a.kind === "paper" && !a.lang ? mine.filter((s) => s.lang !== last) : mine;
        const s = shuffle(unseen(this.ctx.usedContent, other.length ? other : mine, 1, this.rnd, (x) => singKey(x.id)), this.rnd)[0];
        a.list.push(s);
        free.delete(s);
        more = true;
      }
    }
    this.acts = acts.filter((a) => a.list.length).map((a) => ({ ...a, songs: a.list.length }));
  }

  private openAct(i: number) {
    this.actAt = i;
    this.inAct = 0;
    this.song = null;
    this.enter("act", SING_TIMING.act, () => this.deal());
  }

  private deal() {
    const s = this.act.list[this.inAct];
    this.ctx.usedContent.add(singKey(s.id));
    this.song = s;
    this.no++;
    this.inAct++;
    this.hits = [];
    this.wrong = [];
    this.byDone.clear();
    this.notes.clear();
    this.cool.clear();
    this.grades.clear();
    this.singer = null;
    this.clap = null;
    this.climb(0);
  }

  // ---------- Пісня ----------

  private climb(step: number) {
    this.step = step;
    this.notes.clear();
    // Хто вгадав і відмовився називати виконавця, той уже не передумає
    if (!step) this.next.clear();
    else for (const id of this.next) if (!this.hit(id)) this.next.delete(id);
    const ms = step < SING.lines ? SING_TIMING.step + SING_TIMING.letter * this.lines[step].length : SING_TIMING.bones;
    this.enter("song", ms, () => (step < SING.lines ? this.climb(step + 1) : this.reveal()));
    const song = this.no;
    for (const id of this.ids)
      if (this.auto(id) && !this.hit(id)) {
        const at = SING_TIMING.letter * (this.lines[step]?.length ?? 0) + SING_TIMING.bot * (1 + this.rnd() * 4);
        const luck = [0.1, 0.18, 0.28, 0.35][step];
        this.later(at, () => {
          if (this.phase !== "song" || this.no !== song || !this.auto(id) || this.hit(id)) return;
          const r = this.rnd();
          if (r < luck) this.score(id);
          else if (r < luck + 0.16) this.miss(id, shuffle(SING_HITS.filter((s) => s.title !== this.song!.title && s.lang === this.song!.lang), this.rnd)[0].title, "miss");
          else this.next.add(id);
          this.publish();
          this.maybe();
        });
      }
  }

  private hit(id: string) {
    return this.hits.find((h) => h.id === id);
  }

  private gain(id: string, n: number) {
    this.ctx.addScore(id, n);
    this.total[id] += n;
  }

  private score(id: string) {
    const st = this.stats.get(id)!;
    const points = (SING_POINTS.steps[this.step] + (this.hits.length ? 0 : SING_POINTS.first)) * this.mult;
    this.hits.push({ id, step: this.step, points, by: this.byDone.has(id) });
    st.hits++;
    if (!this.step) st.fast++;
    this.gain(id, points);
    this.next.delete(id);
  }

  private note(id: string, kind: SingNoteKind, text: string) {
    this.notes.set(id, { n: ++this.noteNo, kind, text });
  }

  private miss(id: string, text: string, kind: SingNoteKind) {
    this.stats.get(id)!.miss++;
    this.cool.set(id, this.ctx.now() + SING_TIMING.cool);
    this.note(id, kind, text);
    const same = singSound(text);
    if (kind !== "translated" && same && !this.wrong.some((w) => singSound(w.text) === same)) this.wrong.push({ by: id, text });
  }

  private guess(id: string, raw: string) {
    const text = cleanText(raw, SING.guess);
    if (!text || this.ctx.now() < (this.cool.get(id) ?? 0)) return;
    const v = singMatch(text, this.song!, this.index);
    const got = this.hit(id);
    if (v === "title" && !got) {
      this.score(id);
      this.note(id, "title", text);
    } else if (v === "by" && !this.byDone.has(id)) {
      this.byDone.add(id);
      if (got) got.by = true;
      this.stats.get(id)!.by++;
      this.gain(id, SING_POINTS.by * this.mult);
      this.note(id, "by", text);
    } else if (got && v !== "title") {
      // Назву вже вгадано, шукають виконавця: хиба не йде до «Чулося й таке»
      if (this.byDone.has(id) || !this.song!.by) return;
      this.cool.set(id, this.ctx.now() + SING_TIMING.cool);
      this.note(id, "nobody", text);
    } else if (!got && v !== "title" && v !== "by") this.miss(id, text, v);
    else return;
    this.publish();
    this.maybe();
  }

  /** Усі вгадали або всі, хто ще думає, просять далі */
  private maybe() {
    if (this.phase === "song") {
      // Ботів не чекаємо: щойно люди впорались, їдемо далі
      const all = this.ids.filter((id) => this.online(id));
      const people = all.filter((id) => !this.auto(id));
      const live = people.length ? people : all;
      const think = live.filter((id) => !this.hit(id));
      if (!think.length) {
        // Хто ще може дописати виконавця, той має на це кілька секунд
        const open = this.song!.by && people.some((id) => !this.byDone.has(id) && !this.next.has(id));
        this.shorten(open ? SING_TIMING.cool * 3 : SING_TIMING.soon, () => this.reveal());
      } else if (think.every((id) => this.next.has(id))) this.shorten(SING_TIMING.soon, () => (this.step < SING.lines ? this.climb(this.step + 1) : this.reveal()));
    } else if (this.phase === "sing") {
      const judges = this.ids.filter((id) => id !== this.singer && this.online(id));
      if (judges.every((id) => this.grades.has(id))) this.shorten(SING_TIMING.soon, () => this.applaud());
    }
  }

  private reveal() {
    this.shownAt = this.ctx.now();
    this.enter("reveal", SING_TIMING.reveal, () => this.onward());
  }

  private volunteers() {
    return this.phase === "reveal" && !this.singer ? this.hits.map((h) => h.id).filter((id) => !this.auto(id) && this.online(id) && this.stats.get(id)!.sang < SING.sings) : [];
  }

  // ---------- Спів ----------

  private volunteer(id: string) {
    this.singer = id;
    const left = Math.max(SING_TIMING.soon, SING_TIMING.walk - (this.ctx.now() - this.shownAt));
    this.cancelTimer?.();
    this.timer = { endsAt: this.ctx.now() + left, duration: left };
    this.cancelTimer = this.ctx.schedule(left, () => this.sing(id));
    this.publish();
  }

  private sing(id: string) {
    this.stats.get(id)!.sang++;
    this.grades.clear();
    this.sangAt = this.ctx.now();
    this.enter("sing", SING_TIMING.sing, () => this.applaud());
    for (const j of this.ids)
      if (j !== id && this.auto(j))
        this.later(SING_TIMING.ear + SING_TIMING.bot * (2 + this.rnd() * 3), () => {
          if (this.phase !== "sing" || this.grades.has(j) || !this.auto(j)) return;
          this.grades.set(j, 1 + Math.floor(this.rnd() * 3));
          this.publish();
          this.maybe();
        });
  }

  private applaud() {
    const vs = [...this.grades.values()];
    const avg = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : 0;
    const points = five((avg / (SING_GRADES.length - 1)) * SING_POINTS.sing);
    this.clap = { avg, points };
    this.stats.get(this.singer!)!.clap += avg;
    this.gain(this.singer!, points);
    this.enter("clap", SING_TIMING.clap, () => this.onward());
  }

  private onward() {
    if (this.inAct < this.act.songs) this.deal();
    else if (this.actAt + 1 < this.acts.length) this.openAct(this.actAt + 1);
    else {
      this.awards = this.makeAwards();
      this.enter("final", null);
    }
  }

  private makeAwards(): SingAward[] {
    const out: SingAward[] = [];
    const add = (id: string, emoji: string, title: string, score: (s: Stats) => number, least: number, text: (s: Stats) => string) => {
      const top = [...this.ids].sort((a, b) => score(this.stats.get(b)!) - score(this.stats.get(a)!))[0];
      if (top && score(this.stats.get(top)!) >= least) out.push({ id, emoji, title, playerId: top, text: text(this.stats.get(top)!) });
    };
    add("star", "🎤", "Живий караоке-бар", (s) => s.hits, 2, (s) => `Вгаданих пісень: ${s.hits} з ${this.no}`);
    add("fast", "⚡", "З пів фрази", (s) => s.fast, 1, (s) => `З першого ж рядка: ${s.fast}`);
    add("voice", "🏟️", "Голос під'їзду", (s) => (s.sang ? s.clap / s.sang : -1), 1, (s) => `Середня оцінка за спів: ${(s.clap / s.sang).toFixed(1).replace(".", ",")} з 3`);
    add("fan", "📼", "Ходяча касета", (s) => s.by, 2, (s) => `Названих виконавців: ${s.by}`);
    add("wild", "👂", "Чує своє", (s) => s.miss, 3, (s) => `Пісень, яких тут не було: ${s.miss}`);
    const seen = new Set<string>();
    return [...out.filter((a) => !seen.has(a.playerId) && seen.add(a.playerId)), ...out.filter((a, i) => out.findIndex((b) => b.playerId === a.playerId) !== i)].slice(0, 5);
  }

  // ---------- Дії ----------

  onAction(id: string, action: unknown) {
    if (this.over || !this.ids.includes(id) || typeof action !== "object" || !action) return;
    const a = action as { t?: unknown; n?: unknown; v?: unknown };
    if (this.phase === "song" && a.n === this.no) {
      if (a.t === "guess" && typeof a.v === "string") this.guess(id, a.v);
      else if (a.t === "next" && !this.next.has(id)) {
        this.next.add(id);
        this.publish();
        this.maybe();
      }
    } else if (this.phase === "reveal" && a.t === "sing" && a.n === this.no && this.volunteers().includes(id)) this.volunteer(id);
    else if (this.phase === "sing") {
      if (a.t === "enough" && id === this.singer && this.ctx.now() - this.sangAt >= SING_TIMING.ear) this.shorten(SING_TIMING.ear, () => this.applaud());
      else if (a.t === "grade" && id !== this.singer && typeof a.v === "number" && Number.isInteger(a.v) && a.v >= 0 && a.v < SING_GRADES.length && this.ctx.now() - this.sangAt >= SING_TIMING.ear) {
        if (this.grades.get(id) === a.v) return;
        this.grades.set(id, a.v);
        this.publish();
        this.maybe();
      }
    }
  }

  onConnectionChange(id: string) {
    if (this.over || !this.ids.includes(id)) return;
    this.maybe();
    this.publish();
  }

  // ---------- Службове ----------

  private online(id: string) {
    return this.ctx.players().some((p) => p.id === id && p.connected);
  }
  private auto(id: string) {
    return this.ctx.players().every((p) => p.id !== id || p.bot);
  }
  private later(ms: number, fn: () => void) {
    this.side.push(this.ctx.schedule(ms, () => !this.over && fn()));
  }
  private shorten(ms: number, then: () => void) {
    if ((this.timer?.endsAt ?? 0) - this.ctx.now() <= ms) return;
    this.cancelTimer?.();
    this.timer = { endsAt: this.ctx.now() + ms, duration: this.timer?.duration ?? ms };
    this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private enter(phase: SingPhase, ms: number | null, then?: () => void) {
    if (this.over) return;
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.side.forEach((f) => f());
    this.side = [];
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
  }

  private publish() {
    if (this.over) return;
    const s = this.song;
    const open = this.phase === "reveal" || this.phase === "sing" || this.phase === "clap";
    const on = !!s && (this.phase === "song" || open);
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.ctx.mode ?? "",
      timer: this.timer,
      serverNow: this.ctx.now(),
      order: this.ids,
      act: this.act.kind,
      actNo: this.actAt + 1,
      acts: this.acts.length,
      mult: this.mult,
      song: this.no,
      songs: this.acts.reduce((n, a) => n + a.songs, 0),
      say: this.act.kind === "english" ? "en" : "uk",
      step: this.step,
      kind: on && this.act.kind === "paper" ? s.doc!.kind : null,
      lines: on ? this.lines.slice(0, open ? SING.lines : this.step + 1) : [],
      bones: on && this.phase === "song" && this.step >= SING.lines ? singBones(s.title) : null,
      hasBy: on && !!s.by,
      hits: on ? this.hits : [],
      next: this.phase === "song" ? [...this.next] : [],
      answer: on && open ? { title: s.title, by: s.by, year: s.year ?? null, lang: s.lang, id: s.id } : null,
      wrong: on && open ? this.wrong.slice(0, 6) : [],
      volunteers: this.volunteers(),
      singer: open ? this.singer : null,
      graded: this.phase === "sing" ? [...this.grades.keys()] : [],
      clap: this.phase === "clap" ? this.clap : null,
      scores: this.total,
      awards: this.awards,
    });
    for (const id of this.ids) this.sendPrivate(id);
  }

  private sendPrivate(id: string) {
    const view: SingPrivate = {
      got: this.hit(id)?.points ?? null,
      by: this.byDone.has(id),
      note: this.phase === "song" ? (this.notes.get(id) ?? null) : null,
      coolUntil: this.phase === "song" ? (this.cool.get(id) ?? 0) : 0,
      next: this.next.has(id),
      canSing: this.volunteers().includes(id),
      grade: this.phase === "sing" ? (this.grades.get(id) ?? null) : null,
    };
    const key = JSON.stringify(view);
    if (this.sent.get(id) === key) return;
    this.sent.set(id, key);
    this.ctx.setPrivate(id, view);
  }
}

export const singGame: GameDefinition = {
  info: getGame("sing")!,
  library: ({ mode, items }) => {
    const songs = singSongs(items?.<SingSongData>() ?? []);
    const plan = planFor(mode, songs);
    return songs.filter((s) => plan.some((a) => fits(a, s))).map((s) => singKey(s.id));
  },
  create: (ctx) => new SingGame(ctx),
};
