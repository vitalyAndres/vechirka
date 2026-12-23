import { randomBytes } from "node:crypto";
import {
  ALB_CONTACT_MS,
  WHERE,
  WHERE_BOX,
  WHERE_SCALE,
  WHERE_TWISTS,
  getGame,
  whereKm,
  whereLon,
  whereMove,
  whereRevealPlan,
  type AlbPlan,
  type LatLon,
  type WhereBox,
  type WhereMode,
  type WherePhase,
  type WherePhotoData,
  type WherePrivate,
  type WherePublic,
  type WhereReveal,
  type WhereTask,
  type WhereTwist,
} from "@vechirka/shared";
import { albHasTime, albVictim } from "../albatross.ts";
import type { GameContext, GameDefinition, GameInstance } from "../types.ts";
import { cleanText, shuffle } from "../util.ts";
import { UKRAINE_NOTES, UKRAINE_PHOTOS, WORLD_NOTES, WORLD_PHOTOS, WORLD_SHAPES, type WhereNote, type WherePhoto } from "./content.ts";
import { areaAt, areaHeart, areaKm, areaShape, areas, type Area } from "./geo.ts";
import { adminPhoto, bundledPhoto, hasAdminPhoto, hidePhoto, photoCredit, showPhoto, stripJpeg } from "./photos.ts";
import { staleness } from "../seen.ts";

export const WHERE_TIMING = {
  intro: 10_000,
  /** «Своє місто»: гравці додають фото */
  collect: 180_000,
  twist: 5500,
  guess: 48_000,
  blitz: 17_000,
  /** Гід спершу має поставити прапорець */
  guideExtra: 12_000,
  allDone: 1200,
  scores: 6500,
};
const speed = Number(process.env.GAME_SPEED) || 1;
if (speed !== 1) for (const k of Object.keys(WHERE_TIMING) as (keyof typeof WHERE_TIMING)[]) WHERE_TIMING[k] /= speed;

const TWISTS = Object.keys(WHERE_TWISTS) as WhereTwist[];
const WINDS = ["північ", "північний схід", "схід", "південний схід", "південь", "південний захід", "захід", "північний захід"];

/** Одне питання: де відповідь, що показати й що сказати потім */
interface Spot {
  id: string;
  at: LatLon;
  name: string;
  fact: string;
  credit: string;
  area: Area | null;
  /** Хто сфотографував («Своє місто») */
  author: string | null;
  photo: boolean;
  task(): WhereTask;
}

interface Mark {
  at: LatLon;
  locked: boolean;
  early: boolean;
}

interface Stats {
  bulls: number;
  best: number;
  worst: number;
  worstName: string;
  wet: number;
  fooled: number;
  dare: number;
}

const validAt = (v: unknown): LatLon | null => {
  if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const [la, lo] = v as LatLon;
  return Math.abs(la) <= 86 ? [la, whereLon(lo)] : null;
};

export class WhereGame implements GameInstance {
  private phase: WherePhase = "intro";
  private timer: WherePublic["timer"] = null;
  private cancelTimer: (() => void) | null = null;
  private roundTimers: (() => void)[] = [];

  private mode: WhereMode = "world";
  private map: WherePublic["map"] = "world";
  private fallback = false;
  private box: WhereBox = WHERE_BOX.world;
  private scale: { fade: number; bull: number } = WHERE_SCALE.world;

  private members: string[] = [];
  private round = 0;
  private spots: Spot[] = [];
  private twists = new Map<number, WhereTwist>();
  private twist: WhereTwist | null = null;
  private wind: WherePublic["wind"] = null;
  private spot: Spot | null = null;
  private task: WhereTask | null = null;
  private marks = new Map<string, Mark>();
  private hint: string | null = null;
  private guide: string | null = null;
  private flag: LatLon | null = null;
  private dared = new Set<string>();
  private daring = new Set<string>();
  private reveal: WhereReveal | null = null;
  private gained = new Map<string, number>();
  private last = new Map<string, WherePrivate["last"]>();
  private stats = new Map<string, Stats>();
  private awards: WherePublic["awards"] = [];

  private uploads: Spot[] = [];
  private uploadCount = new Map<string, number>();
  private ready = new Set<string>();
  private stock: Spot[] = [];
  private urls: string[] = [];

  constructor(private ctx: GameContext<WherePublic, WherePrivate>) {}

  start() {
    this.members = this.ctx.players().map((p) => p.id);
    for (const id of this.members) this.stats.set(id, { bulls: 0, best: Infinity, worst: 0, worstName: "", wet: 0, fooled: 0, dare: 0 });
    const m = this.ctx.mode;
    this.mode = m === "ukraine" || m === "city" ? m : "world";
    if (this.mode === "city") {
      this.useMap("city");
      this.stock = this.adminSpots();
    } else this.plan(this.mode);
    this.enter("intro", WHERE_TIMING.intro, () => (this.mode === "city" ? this.enter("collect", WHERE_TIMING.collect, () => this.planCity()) : this.nextRound()));
  }

  dispose() {
    this.cancelTimer?.();
    this.clearRound();
    // Телефони й ТВ могли ще не встигнути завантажити картинку — але гра вже скінчилась, тож прибираємо все
    for (const u of this.urls) hidePhoto(u);
    this.uploads = [];
  }

  // ---------- Добір питань ----------

  private useMap(map: WherePublic["map"]) {
    this.map = map;
    if (map === "city") return;
    this.box = WHERE_BOX[map];
    this.scale = WHERE_SCALE[map];
  }

  private plan(map: "world" | "ukraine") {
    this.useMap(map);
    const world = map === "world";
    const photos = this.fresh(world ? WORLD_PHOTOS : UKRAINE_PHOTOS).map((p) => this.photoSpot(p));
    const notes = this.fresh(world ? WORLD_NOTES : UKRAINE_NOTES).map((n) => this.noteSpot(n));
    const list = areas(map).filter((a) => (world ? WORLD_SHAPES.includes(a.id) : a.group !== "сусід"));
    const shapes = this.fresh(list).map((a) => this.shapeSpot(a));
    // Починаємо з фото; дві листівки й обрис — серед решти, але не поспіль
    const order = this.ctx.random() < 0.5 ? "PNPSPPNP" : "PPNPSPNP";
    const from = { P: photos, N: notes, S: shapes };
    this.spots = [...order].map((k) => from[k as keyof typeof from].shift()!).filter(Boolean);
    this.planTwists();
  }

  /** Спершу те, чого ще не було */
  private fresh<T extends { id: string }>(list: T[]): T[] {
    const mixed = shuffle(list, () => this.ctx.random());
    const seen = staleness(this.ctx.usedContent, list, (x) => `where:${x.id}`);
    return mixed.sort((a, b) => seen(a) - seen(b));
  }

  private photoSpot(p: WherePhoto): Spot {
    return {
      id: p.id,
      at: p.at,
      name: p.name,
      fact: p.fact,
      credit: photoCredit(p.id),
      area: null,
      author: null,
      photo: true,
      task: () => ({ kind: "photo", src: this.show({ file: bundledPhoto(p.id) }), caption: "", by: null }),
    };
  }

  private noteSpot(n: WhereNote): Spot {
    return { id: n.id, at: n.at, name: n.name, fact: "", credit: "", area: null, author: null, photo: false, task: () => ({ kind: "note", text: n.text }) };
  }

  private shapeSpot(a: Area): Spot {
    return { id: a.id, at: areaHeart(a), name: a.name, fact: "", credit: "", area: a, author: null, photo: false, task: () => ({ kind: "shape", ...areaShape(a) }) };
  }

  private adminSpots(): Spot[] {
    return this.fresh(
      this.ctx
        .content<WherePhotoData>()
        .filter((c) => hasAdminPhoto(c.data.img))
        .map((c) => ({ id: c.id, data: c.data })),
    ).map(({ id, data }) => ({
      id,
      at: [data.lat, data.lon],
      name: data.name,
      fact: data.note,
      credit: "",
      area: null,
      author: null,
      photo: true,
      task: () => ({ kind: "photo", src: this.show({ file: adminPhoto(data.img) }), caption: "", by: null }),
    }));
  }

  private show(src: Parameters<typeof showPhoto>[0]) {
    const url = showPhoto(src);
    this.urls.push(url);
    return url;
  }

  /** Фото гравців — першими, решту добираємо з адмінки */
  private planCity() {
    const mine = shuffle(this.uploads, () => this.ctx.random());
    // Щоб один гравець не забрав собі всю гру: беремо по колу
    const byAuthor = new Map<string, Spot[]>();
    for (const s of mine) byAuthor.set(s.author!, [...(byAuthor.get(s.author!) ?? []), s]);
    const turns: Spot[] = [];
    for (let i = 0; turns.length < mine.length; i++) for (const list of byAuthor.values()) if (list[i]) turns.push(list[i]);
    this.spots = [...turns, ...this.stock].slice(0, WHERE.photosMax);
    if (this.spots.length < 3) {
      this.fallback = true;
      this.plan("ukraine");
      return this.nextRound();
    }
    const lat = this.spots.map((s) => s.at[0]);
    const lon = this.spots.map((s) => s.at[1]);
    const r = () => this.ctx.random();
    const h = Math.max(0.012, Math.max(...lat) - Math.min(...lat));
    const w = Math.max(0.02, Math.max(...lon) - Math.min(...lon));
    // Поля різні з кожного боку: інакше відповідь одразу видно за краєм мапи
    this.box = [
      Math.max(-179, Math.min(...lon) - w * (0.15 + r() * 0.3)),
      Math.max(-80, Math.min(...lat) - h * (0.15 + r() * 0.3)),
      Math.min(179, Math.max(...lon) + w * (0.15 + r() * 0.3)),
      Math.min(80, Math.max(...lat) + h * (0.15 + r() * 0.3)),
    ];
    // Масштаб балів — за типовою відстанню між фото, а не за найдальшим: одне фото з моря не зіпсує гру
    const gaps: number[] = [];
    this.spots.forEach((a, i) => this.spots.slice(i + 1).forEach((b) => gaps.push(whereKm(a.at, b.at))));
    gaps.sort((a, b) => a - b);
    const fade = Math.max(0.4, gaps[gaps.length >> 1] / 2);
    this.scale = { fade, bull: Math.max(0.06, fade / 12) };
    this.planTwists();
    this.nextRound();
  }

  /** Напасті — приблизно в половині раундів, перший завжди чистий. WHERE_TWISTS=wind,peep — примусово (для перевірок) */
  private planTwists() {
    this.twists.clear();
    const n = this.spots.length;
    const forced = process.env.WHERE_TWISTS?.split(",").map((t) => t.trim() as WhereTwist);
    if (forced) {
      forced.forEach((t, i) => TWISTS.includes(t) && this.fits(t, i + 1) && this.twists.set(i + 2, t));
      return;
    }
    const slots = shuffle(Array.from({ length: n - 1 }, (_, i) => i + 2), () => this.ctx.random())
      .slice(0, Math.floor(n / 2))
      .sort((a, b) => a - b);
    let pool = shuffle(TWISTS, () => this.ctx.random());
    for (const s of slots) {
      const t = pool.find((x) => this.fits(x, s - 1));
      if (!t) continue;
      pool = pool.filter((x) => x !== t);
      this.twists.set(s, t);
    }
  }

  private fits(t: WhereTwist, i: number) {
    const s = this.spots[i];
    if (!s) return false;
    if (t === "peep") return s.photo;
    if (t === "guide") return this.members.length >= 4;
    return true;
  }

  // ---------- Перебіг ----------

  private nextRound() {
    this.clearRound();
    this.round++;
    this.spot = this.spots[this.round - 1] ?? null;
    if (!this.spot) return this.finish();
    this.ctx.usedContent.add(`where:${this.spot.id}`);
    this.twist = this.twists.get(this.round) ?? null;
    if (this.twist === "guide") {
      const able = this.ctx.players().filter((p) => p.connected && !p.bot && this.members.includes(p.id) && p.id !== this.spot!.author);
      this.guide = able.length ? able[Math.floor(this.ctx.random() * able.length)].id : null;
      if (!this.guide) this.twist = null;
    }
    if (this.twist === "wind") {
      const i = Math.floor(this.ctx.random() * 8);
      const km = this.map === "world" ? 700 + Math.round(this.ctx.random() * 11) * 100 : this.map === "ukraine" ? 60 + Math.round(this.ctx.random() * 10) * 10 : Math.max(0.2, Math.round(this.scale.fade * (0.5 + this.ctx.random()) * 10) / 10);
      this.wind = { deg: i * 45, km, word: `на ${WINDS[i]}` };
    }
    if (this.twist) this.enter("twist", WHERE_TIMING.twist, () => this.ask());
    else this.ask();
  }

  private clearRound() {
    for (const c of this.roundTimers) c();
    this.roundTimers = [];
    this.twist = null;
    this.wind = null;
    this.task = null;
    this.marks = new Map();
    this.hint = null;
    this.guide = null;
    this.flag = null;
    this.daring = new Set();
    this.reveal = null;
  }

  private ask() {
    this.task = this.spot!.task();
    const ms = this.twist === "blitz" ? WHERE_TIMING.blitz : WHERE_TIMING.guess + (this.twist === "guide" ? WHERE_TIMING.guideExtra : 0);
    this.enter("guess", ms, () => this.judge());
    this.roundTimers.push(
      this.ctx.schedule(ms / 2, () => {
        this.hint = this.hintText();
        this.publish();
      }),
    );
    for (const p of this.ctx.players()) if (p.bot && this.plays(p.id)) this.roundTimers.push(this.ctx.schedule(ms * (0.2 + this.ctx.random() * 0.55), () => this.botMark(p.id)));
  }

  /** Хто ставить мітку в цьому раунді */
  private plays(id: string) {
    return this.members.includes(id) && id !== this.guide && id !== this.spot?.author;
  }

  private botMark(id: string) {
    if (this.phase !== "guess" || !this.spot || this.marks.get(id)?.locked) return;
    const r = () => this.ctx.random();
    const target = this.flag && r() < 0.4 ? this.flag : this.spot.at;
    let at = whereMove(target, r() * 360, this.scale.fade * (0.1 + r() * r() * 2.4));
    // Боти знають про буревій і трохи цілять із поправкою
    if (this.wind) at = whereMove(at, this.wind.deg + 180, this.wind.km * (0.4 + r() * 0.6));
    this.marks.set(id, { at, locked: true, early: !this.hint });
    this.publish();
    this.checkDone();
  }

  private hintText(): string {
    const t = this.hintWords();
    return t[0].toUpperCase() + t.slice(1);
  }
  private hintWords(): string {
    const s = this.spot!;
    if (this.map === "city") return s.at[0] > (this.box[1] + this.box[3]) / 2 ? "північніше від середини мапи" : "південніше від середини мапи";
    if (this.map === "ukraine") {
      const [la, lo] = s.at;
      const ns = la > 50.2 ? "північ" : la < 47.8 ? "південь" : "";
      const we = lo < 27.5 ? "захід" : lo > 35 ? "схід" : "";
      return ns && we ? `${ns === "північ" ? "північний" : "південний"} ${we} країни` : `${ns || we || "середина"} країни`;
    }
    const half = s.at[0] >= 0 ? "північна півкуля" : "південна півкуля";
    if (s.id === "moai" || s.id === "nemo") return `посеред Тихого океану, ${half}`;
    const a = s.area ?? areaAt("world", s.at, 200);
    return a?.group ? `${a.group}, ${half}` : half;
  }

  private checkDone() {
    if (this.phase !== "guess" || !this.timer) return;
    const here = this.ctx.players().filter((p) => p.connected && this.members.includes(p.id) && p.id !== this.spot?.author);
    if (!here.length || !here.every((p) => this.done().includes(p.id))) return;
    if (this.timer.endsAt - this.ctx.now() > WHERE_TIMING.allDone) this.enter("guess", WHERE_TIMING.allDone, () => this.judge());
  }

  private guideLocked = false;
  private done() {
    const out = [...this.marks].filter(([, m]) => m.locked).map(([id]) => id);
    if (this.guide && this.guideLocked) out.push(this.guide);
    return out;
  }

  private judge() {
    const s = this.spot!;
    for (const c of this.roundTimers) c();
    this.roundTimers = [];
    const rows = [...this.marks].map(([id, m]) => {
      const at = this.wind ? whereMove(m.at, this.wind.deg, this.wind.km) : m.at;
      return { id, m, at, km: s.area ? areaKm(at, s.area) : whereKm(at, s.at) };
    });
    rows.sort((a, b) => a.km - b.km);
    const n = rows.length;
    const marks: WhereReveal["marks"] = rows.map((r) => {
      const place = rows.findIndex((x) => x.km === r.km);
      const bull = r.km <= this.scale.bull;
      let points = place === 0 ? WHERE.best : Math.round((WHERE.rest * Math.exp(-r.km / this.scale.fade)) / 10) * 10;
      if (bull) points += WHERE.bullseye;
      // Тицьнути навмання й одразу зафіксувати — ще не сміливість
      const early = r.m.early && r.m.locked && points >= WHERE.early;
      if (early) points += WHERE.early;
      if (this.twist === "blitz") points = Math.round((points * 1.5) / 10) * 10;
      let dare: "win" | "lose" | null = null;
      if (this.daring.has(r.id)) {
        // Сам на сам із мапою треба хоча б непогано влучити
        dare = n === 1 ? (r.km <= this.scale.fade ? "win" : "lose") : place < Math.max(1, Math.floor(n / 2)) ? "win" : "lose";
        points = dare === "win" ? points * 2 : points - WHERE.dareLoss;
      }
      return { id: r.id, at: r.at, from: this.wind ? r.m.at : null, km: r.km, points, bull, early, dare, over: this.over(r.at) };
    });

    let guide: WhereReveal["guide"] = null;
    if (this.guide) {
      const f = this.flag;
      const off = f ? (s.area ? areaKm(f, s.area) : whereKm(f, s.at)) : Infinity;
      const honest = off <= this.scale.fade * 0.4;
      const fooled = f && !honest ? rows.filter((r) => whereKm(r.at, f) < whereKm(r.at, s.at)).map((r) => r.id) : [];
      guide = { id: this.guide, at: f, fooled, points: !f ? 0 : honest ? WHERE.fooled * 1.5 : Math.min(WHERE.fooledMax, fooled.length * WHERE.fooled) };
      this.stats.get(this.guide)!.fooled += fooled.length;
    }
    let author: WhereReveal["author"] = null;
    if (s.author && this.members.includes(s.author)) {
      const hit = marks.filter((m) => m.km <= this.scale.fade * 0.6).length;
      author = { id: s.author, points: hit ? WHERE.author + (n - hit) * WHERE.authorMiss : 0 };
    }

    this.reveal = {
      at: s.at,
      name: s.name,
      place: this.placeOf(s),
      fact: s.fact,
      credit: s.credit,
      area: s.area?.id ?? null,
      marks,
      guide,
      author,
      absent: this.members.filter((id) => this.plays(id) && !this.marks.has(id)),
    };
    this.last = new Map();
    marks.forEach((m, i) => {
      this.last.set(m.id, { km: m.km, points: m.points, place: i + 1 });
      const st = this.stats.get(m.id);
      if (!st) return;
      if (m.bull) st.bulls++;
      st.best = Math.min(st.best, m.km);
      if (m.km > st.worst) [st.worst, st.worstName] = [m.km, s.name];
      if (m.over === WATER) st.wet++;
      if (m.dare === "win") st.dare++;
    });
    // Рахунок на телефонах міняється разом із відповіддю на ТВ, а не раніше
    const plan = whereRevealPlan(marks.length);
    this.ctx.schedule(plan.truth / speed, () => {
      for (const m of marks) this.award(m.id, m.points);
      if (guide) this.award(guide.id, guide.points);
      if (author) this.award(author.id, author.points);
    });
    this.enter("reveal", plan.total / speed, () => this.afterReveal());
  }

  /** Країна чи область, якщо назва місця її не каже */
  private placeOf(s: Spot): string {
    if (this.map === "city" || s.area || ON_BORDER.has(s.id) || /США|Київ|Крим|щина|Шотландія|Англія|Вельс|Ірландія/.test(s.name)) return "";
    const a = areaAt(this.map, s.at, 40);
    const name = a ? (SHORT_NAME[a.id] ?? a.name) : "";
    return s.name.toLowerCase().includes(name.toLowerCase().slice(0, 6)) ? "" : name;
  }

  private over(at: LatLon): string {
    if (this.map === "city") return "";
    const a = areaAt(this.map, at);
    return a ? a.name : this.map === "ukraine" && (at[0] < 37 || at[0] > 60 || at[1] < 12 || at[1] > 51) ? "за краєм мапи" : WATER;
  }

  private award(id: string, points: number) {
    if (!points) return;
    this.ctx.addScore(id, points);
    this.gained.set(id, (this.gained.get(id) ?? 0) + points);
  }

  private afterReveal() {
    if (this.round >= this.spots.length) return this.finish();
    if (this.round % WHERE.scoresEvery === 0)
      this.enter("scores", WHERE_TIMING.scores, () => {
        this.gained = new Map();
        this.nextRound();
      });
    else this.nextRound();
  }

  private finish() {
    this.clearRound();
    this.spot = null;
    const top = (score: (s: Stats) => number, min: number) => {
      let best: [string, number] | null = null;
      for (const [id, s] of this.stats) if (score(s) >= min && (!best || score(s) > best[1])) best = [id, score(s)];
      return best;
    };
    const add = (hit: [string, number] | null, id: string, emoji: string, title: string, text: (n: number, s: Stats) => string) =>
      hit && this.awards.push({ id, emoji, title, playerId: hit[0], text: text(hit[1], this.stats.get(hit[0])!) });
    add(top((s) => s.bulls, 1), "bulls", "🎯", "Живий навігатор", (n) => `у яблучко: ${n}`);
    add(top((s) => s.fooled, 1), "fooled", "🧳", "Гід року", (n) => `заблукало через підказку: ${n}`);
    add(top((s) => s.wet, 1), "wet", "🌊", "Морський вовк", (n) => `міток просто у воді: ${n}`);
    add(top((s) => s.worst, this.scale.fade * 1.5), "worst", "🧭", "Компас не працює", (n, s) => `промах на ${Math.round(n).toLocaleString("uk")} км («${s.worstName}»)`);
    add(top((s) => s.dare, 1), "dare", "🎲", "Нерви з криці", (n) => `вдалих ва-банків: ${n}`);
    this.enter("final", null);
  }

  // ---------- Дії гравців ----------

  onAction(id: string, raw: unknown) {
    if (!raw || typeof raw !== "object" || !this.members.includes(id)) return;
    const a = raw as { t?: unknown; at?: unknown; img?: unknown; text?: unknown };
    if (this.phase === "collect") {
      if (a.t === "photo") this.addPhoto(id, a.img, a.at, a.text);
      else if (a.t === "ready") this.setReady(id);
      return;
    }
    if (this.phase !== "guess") return;
    if (id === this.guide) {
      const at = a.t === "flag" ? validAt(a.at) : null;
      if (at && !this.guideLocked) this.flag = at;
      else if (a.t === "lock" && this.flag) this.guideLocked = true;
      else return;
    } else {
      if (!this.plays(id)) return;
      const m = this.marks.get(id);
      if (a.t === "pin") {
        const at = validAt(a.at);
        if (!at || m?.locked) return;
        this.marks.set(id, { at, locked: false, early: false });
      } else if (a.t === "lock") {
        if (!m || m.locked) return;
        this.marks.set(id, { ...m, locked: true, early: !this.hint });
      } else if (a.t === "dare") {
        if (m?.locked) return;
        // Поки мітку не зафіксовано, можна й передумати
        if (this.daring.delete(id)) this.dared.delete(id);
        else if (this.dared.has(id)) return;
        else {
          this.daring.add(id);
          this.dared.add(id);
        }
      } else return;
    }
    // Поки мітка просто рухається, решті оновлювати нічого
    if (a.t === "lock" || a.t === "flag") this.publish();
    this.sendPrivate(id);
    if (a.t === "lock") this.checkDone();
  }

  private addPhoto(id: string, img: unknown, rawAt: unknown, text: unknown) {
    const at = validAt(rawAt);
    const count = this.uploadCount.get(id) ?? 0;
    if (!at || typeof img !== "string" || count >= WHERE.photosEach || img.length > WHERE.photoBytes * 1.4) return;
    const bytes = stripJpeg(Buffer.from(img, "base64"));
    if (!bytes) return;
    const name = cleanText(typeof text === "string" ? text : "", WHERE.captionMax);
    this.uploadCount.set(id, count + 1);
    const who = this.ctx.players().find((p) => p.id === id)?.name ?? "";
    this.uploads.push({
      id: `up-${randomBytes(4).toString("hex")}`,
      at,
      name: name || "Ось тут",
      fact: "",
      credit: who ? `Фото: ${who}` : "",
      area: null,
      author: id,
      photo: true,
      task: () => ({ kind: "photo", src: this.show({ bytes }), caption: "", by: id }),
    });
    if (count + 1 >= WHERE.photosEach) this.ready.add(id);
    this.publish();
    this.checkReady();
  }

  private setReady(id: string) {
    if (this.ready.has(id)) this.ready.delete(id);
    else this.ready.add(id);
    this.publish();
    this.checkReady();
  }

  private checkReady() {
    if (this.phase !== "collect" || !this.timer) return;
    const people = this.ctx.players().filter((p) => p.connected && !p.bot && this.members.includes(p.id));
    if (people.length && people.every((p) => this.ready.has(p.id)) && this.timer.endsAt - this.ctx.now() > WHERE_TIMING.allDone)
      this.enter("collect", WHERE_TIMING.allDone, () => this.planCity());
  }

  onConnectionChange() {
    this.checkDone();
    this.checkReady();
  }

  /** Западліст клює мапу: мітка з'їжджає вбік. Можна поставити знову */
  albatross(): AlbPlan | null {
    if (this.phase !== "guess" || this.twist === "blitz" || !albHasTime(this.ctx, this.timer, 7000)) return null;
    const open = (id: string) => {
      const m = this.marks.get(id);
      return !!m && !m.locked;
    };
    const v = albVictim(this.ctx, open);
    if (!v) return null;
    const round = this.round;
    this.ctx.schedule(ALB_CONTACT_MS, () => {
      const m = this.marks.get(v.id);
      if (this.phase !== "guess" || this.round !== round || !m || m.locked) return;
      m.at = whereMove(m.at, this.ctx.random() * 360, this.scale.fade * (0.5 + this.ctx.random() * 0.5));
      this.sendPrivate(v.id);
    });
    return { kind: "peck", phone: v.id, el: "where-map", pecks: 2, say: `Западліст клює мапу! ${v.name}, перевір, де тепер твоя мітка.` };
  }

  // ---------- Службове ----------

  private enter(phase: WherePhase, ms: number | null, then?: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = null;
    if (phase === "guess" && this.phase !== "guess") this.guideLocked = false;
    this.phase = phase;
    this.timer = ms === null ? null : { endsAt: this.ctx.now() + ms, duration: ms };
    if (ms !== null && then) this.cancelTimer = this.ctx.schedule(ms, then);
    this.publish();
    for (const id of this.members) this.sendPrivate(id);
  }

  private publish() {
    const asking = this.phase === "guess" || this.phase === "reveal";
    this.ctx.setPublic({
      phase: this.phase,
      mode: this.mode,
      fallback: this.fallback,
      serverNow: this.ctx.now(),
      timer: this.timer,
      round: this.round,
      total: this.spots.length,
      map: this.map,
      box: this.box,
      twist: this.twist,
      wind: this.wind,
      task: asking ? this.task : null,
      hint: this.phase === "guess" ? this.hint : null,
      flag: this.phase === "guess" ? this.flag : null,
      author: asking ? (this.spot?.author ?? null) : null,
      done: this.phase === "guess" ? this.done() : [],
      photos: Object.fromEntries(this.uploadCount),
      ready: [...this.ready],
      stock: this.stock.length,
      reveal: this.phase === "reveal" ? this.reveal : null,
      gained: Object.fromEntries(this.gained),
      awards: this.awards,
    });
  }

  private sendPrivate(id: string) {
    const m = this.marks.get(id);
    const guide = id === this.guide;
    this.ctx.setPrivate(id, {
      round: this.round,
      role: guide ? "guide" : id === this.spot?.author ? "author" : "player",
      pin: m?.at ?? null,
      locked: guide ? this.guideLocked : !!m?.locked,
      dare: this.daring.has(id) ? "on" : this.dared.has(id) ? "used" : "have",
      secret: guide && this.spot && this.phase === "guess" ? { name: this.spot.name, at: this.spot.at } : null,
      flag: guide ? this.flag : null,
      last: this.phase === "reveal" ? (this.last.get(id) ?? null) : null,
    });
  }
}

/** Як країну називають уголос, а не в атласі */
const SHORT_NAME: Record<string, string> = { US: "США", CN: "Китай", AE: "ОАЕ" };
/** Стоять просто на кордоні: одну країну чи область не назвати */
const ON_BORDER = new Set(["iguazu", "deadsea", "maho", "khunjerab", "chornohora"]);
const WATER = "вода";

export const whereGame: GameDefinition = {
  info: getGame("where")!,
  create: (ctx) => new WhereGame(ctx),
  library: ({ mode }) => (mode === "city" ? [] : (mode === "ukraine" ? [...UKRAINE_PHOTOS, ...UKRAINE_NOTES] : [...WORLD_PHOTOS, ...WORLD_NOTES]).map((x) => `where:${x.id}`)),
};
