import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  CONTENT_SPECS,
  type ImportReport,
  type ItemSource,
  type ItemStatus,
  type ItemView,
  type PackView,
} from "@vechirka/shared";
import { BLUFF_QUESTIONS, BLUFF_SEED_ADDED, BLUFF_SEED_REVISION, isBluffSeedId } from "../games/bluff/content.ts";
import { DUEL_PROMPTS, DUEL_SEED_ADDED, DUEL_SEED_REVISION, SHOWDOWN_PROMPTS } from "../games/duel/content.ts";
import { QUIZ_QUESTIONS, QUIZ_SEED_ADDED, QUIZ_SEED_REVISION } from "../games/quiz/content.ts";
import { WG_QUESTIONS, WG_SEED_REVISION } from "../games/wagon/content.ts";
import { ALIAS_WORDS } from "../games/alias/content.ts";
import { CLOSER_QUESTIONS, CLOSER_SEED_ADDED, CLOSER_SEED_REVISION } from "../games/closer/content.ts";
import { WISDOM_SAYINGS } from "../games/wisdom/content.ts";
import { SING_CLASSIC, SING_HITS, singSeed, type SingSong } from "../games/sing/songs.ts";
import { bundledImages } from "../games/powerpointer/images.ts";
import { Seen } from "../games/seen.ts";
import { ADULT_SEEDS } from "./adult.ts";
import { ADULT_HOT_SEEDS } from "./adultHot.ts";

export interface ContentItem<T = any> {
  id: string;
  data: T;
}

type Row = Record<string, any>;

const newId = () => randomBytes(6).toString("base64url");

/** Вбудовані набори «Ду ю сінг інгліш?»: хіти грають одразу, класику вмикають в адмінці */
const SING_PACKS = {
  en: {
    hits: { title: "Світові хіти", description: "Сучасні пісні з 2010 року: у грі звучать кострубатою українською." },
    classic: { title: "Світова класика", description: "Queen, ABBA, The Beatles і решта до 2010 року. Увімкніть, якщо компанія пам'ятає касети." },
  },
  uk: {
    hits: { title: "Українські хіти", description: "Сучасні наші пісні з 2010 року: у грі звучать кострубатою англійською." },
    classic: { title: "Українська класика й народні", description: "Від «Червоної рути» до «Несе Галя воду». Увімкніть, якщо за столом є дядько з баяном." },
  },
} as const;

/** Ключ для пошуку дублікатів у межах гри */
function dedupeKey(game: string, data: Record<string, unknown>): string {
  // Картинки — за ідентифікатором у бібліотеці
  if (game === "powerpointer") return `img:${String(data.id ?? "")}`;
  // Те саме фото вдруге не додаємо, а два різні фото одного місця — можна
  if (game === "where") return `photo:${String(data.img ?? "")}`;
  if (game === "sing") return `song:${[data.title, data.by].map((x) => String(x ?? "").toLocaleLowerCase("uk").replace(/[^\p{L}\p{N}]+/gu, " ").trim()).join("|")}`;
  const main = String(game === "bluff" ? data.text : data.text ?? "");
  return main
    .toLocaleLowerCase("uk")
    .replace(/[’ʼ`']/g, "'")
    .replace(/[^\p{L}\p{N}{}_]+/gu, " ")
    .trim();
}

export type ItemResult = { ok: true; item: ItemView } | { ok: false; error: string };

/**
 * Сховище контенту в SQLite (вбудований node:sqlite).
 * Дані: DATA_DIR/vechirka.db; ":memory:" — для тестів.
 */
const ppSeedId = (id: string) => `ppimg-${id.slice(0, 13)}`;

export class ContentStore {
  readonly db: DatabaseSync;

  constructor(file: string) {
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS packs (
        id TEXT PRIMARY KEY,
        game TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        adult INTEGER NOT NULL DEFAULT 0,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY,
        pack_id TEXT NOT NULL REFERENCES packs(id) ON DELETE CASCADE,
        data TEXT NOT NULL,
        status TEXT NOT NULL,
        source TEXT NOT NULL,
        dedupe TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS items_pack ON items(pack_id);
      CREATE INDEX IF NOT EXISTS items_dedupe ON items(dedupe);
      CREATE TABLE IF NOT EXISTS seen (
        n INTEGER PRIMARY KEY AUTOINCREMENT,
        game TEXT NOT NULL,
        key TEXT NOT NULL,
        at INTEGER NOT NULL,
        UNIQUE (game, key)
      );
    `);
    this.inherit("night", "wagon");
    this.seed();
  }

  close() {
    this.db.close();
  }

  private tx<T>(fn: () => T): T {
    this.db.exec("BEGIN");
    try {
      const r = fn();
      this.db.exec("COMMIT");
      return r;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  /** Гру замінила інша з такими самими питаннями: набори (і власні теж), прапорці заповнення й пам'ять про зігране переходять до неї */
  private inherit(from: string, to: string) {
    if (!this.db.prepare("SELECT 1 FROM packs WHERE game = ? UNION SELECT 1 FROM meta WHERE key = ? UNION SELECT 1 FROM seen WHERE game = ? LIMIT 1").get(from, `seeded:${from}`, from)) return;
    this.tx(() => {
      this.db.prepare("UPDATE packs SET game = ? WHERE game = ?").run(to, from);
      this.db.prepare("UPDATE OR IGNORE seen SET game = ? WHERE game = ?").run(to, from);
      this.db.prepare("UPDATE OR IGNORE meta SET key = replace(key, ?, ?) WHERE key LIKE ?").run(`:${from}`, `:${to}`, `%:${from}`);
    });
  }

  // ---------- Початкове наповнення ----------

  /**
   * Вбудовані питання кожної гри переносимо в базу як «Базовий набір» — один раз для кожної гри.
   * Так нова гра отримає стартові питання і в базі, створеній раніше.
   */
  private seed() {
    const done = (key: string) => !!this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key);
    // Бази до появи покрокового заповнення мали один прапорець для перших двох ігор
    const legacy = done("seeded");
    type SeedPack = { title?: string; description: string; enabled?: boolean; fill: (packId: string, now: number) => void };
    const songs = (list: SingSong[], lang: SingSong["lang"]) => (packId: string, now: number) => {
      // Список в адмінці йде від найновіших: додаємо з кінця, щоб порядок був як у файлі
      for (const s of [...list].reverse()) if (s.lang === lang) this.insertItem(packId, singSeed(s).data, "approved", "seed", singSeed(s).id, now);
    };
    const seeds: Record<string, SeedPack & { more?: SeedPack[] }> = {
      sing: {
        ...SING_PACKS.en.hits,
        fill: songs(SING_HITS, "en"),
        more: [
          { ...SING_PACKS.uk.hits, fill: songs(SING_HITS, "uk") },
          { ...SING_PACKS.en.classic, enabled: false, fill: songs(SING_CLASSIC, "en") },
          { ...SING_PACKS.uk.classic, enabled: false, fill: songs(SING_CLASSIC, "uk") },
        ],
      },
      bluff: {
        description: "Стартові питання. Факти варто перевірити перед грою.",
        fill: (packId, now) => {
          for (const q of BLUFF_QUESTIONS) {
            const { id, ...data } = q;
            this.insertItem(packId, { ...data, note: "" }, "approved", "seed", id, now);
          }
        },
      },
      duel: {
        description: "Стартові питання для дуелей і фінальної битви.",
        fill: (packId, now) => {
          for (const p of DUEL_PROMPTS) this.insertItem(packId, { text: p.text, kind: "duel" }, "approved", "seed", p.id, now);
          for (const p of SHOWDOWN_PROMPTS) this.insertItem(packId, { text: p.text, kind: "showdown" }, "approved", "seed", p.id, now);
        },
      },
      quiz: {
        description: "Стартові питання з варіантами відповідей.",
        fill: (packId, now) => {
          for (const q of QUIZ_QUESTIONS) {
            const { id, ...data } = q;
            this.insertItem(packId, { ...data, note: "" }, "approved", "seed", id, now);
          }
        },
      },
      wagon: {
        description: "Стартові питання для нічного потяга.",
        fill: (packId, now) => {
          for (const q of WG_QUESTIONS) {
            const { id, ...data } = q;
            this.insertItem(packId, { ...data, note: "" }, "approved", "seed", id, now);
          }
        },
      },
      alias: {
        description: "Стартові слова трьох рівнів складності з підказками.",
        fill: (packId, now) => {
          for (const w of ALIAS_WORDS) {
            const { id, ...data } = w;
            this.insertItem(packId, data, "approved", "seed", id, now);
          }
        },
      },
      closer: {
        description: "Стартові питання з відповіддю-числом. Відповіді варто перевірити перед грою.",
        fill: (packId, now) => {
          for (const q of CLOSER_QUESTIONS) {
            const { id, ...data } = q;
            this.insertItem(packId, data, "approved", "seed", id, now);
          }
        },
      },
      powerpointer: {
        description: "Дивні фото з вільними ліцензіями (суспільне надбання, CC0, CC BY). Додавайте свої через «Пошук картинок» (Pixabay).",
        fill: (packId, now) => {
          for (const img of bundledImages()) this.insertItem(packId, img, "approved", "seed", ppSeedId(img.id), now);
        },
      },
      wisdom: {
        description: "Стартові приказки й прислів'я з двох частин.",
        fill: (packId, now) => {
          for (const q of WISDOM_SAYINGS) {
            const { id, ...data } = q;
            this.insertItem(packId, data, "approved", "seed", id, now);
          }
        },
      },
    };
    for (const [game, seed] of Object.entries(seeds)) {
      const key = `seeded:${game}`;
      if (done(key) || (legacy && (game === "bluff" || game === "duel"))) continue;
      this.tx(() => {
        const now = Date.now();
        // Вбудовані елементи вже є (база без прапорця) — не дублюємо
        const seeded = this.db.prepare("SELECT 1 FROM items i JOIN packs p ON p.id = i.pack_id WHERE p.game = ? AND i.source = 'seed' AND p.adult = 0 LIMIT 1").get(game);
        if (seeded) return void this.db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)").run(key, String(now));
        for (const { title = "Базовий набір", description, enabled = true, fill } of [seed, ...(seed.more ?? [])]) fill(this.insertPack({ game, title, description, adult: false, enabled }).id, now);
        this.db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)").run(key, String(now));
      });
    }
    this.seedAdult();
    this.reseed();
    this.modernSongs();
  }

  /**
   * Перший список пісень був здебільшого з класики й народних. У базі, заповненій ним, класика переїздить
   * в окремі вимкнені набори, а на її місце стають сучасні хіти. Змінене редактором лишається, де було.
   */
  private modernSongs() {
    const key = "seedrev:sing";
    if (this.db.prepare("SELECT 1 FROM meta WHERE key = ?").get(key)) return;
    this.tx(() => {
      const now = Date.now();
      const has = this.db.prepare("SELECT 1 FROM items WHERE id = ?");
      // Набір одразу наповнено новим списком — переносити нічого
      if (!SING_HITS.some((s) => s.id === "despacito" && has.get(singSeed(s).id))) {
        const home = this.db.prepare(
          "SELECT i.pack_id AS id, COUNT(*) AS n FROM items i JOIN packs p ON p.id = i.pack_id WHERE p.game = 'sing' AND p.adult = 0 AND i.source = 'seed' AND json_extract(i.data, '$.lang') = ? GROUP BY i.pack_id ORDER BY n DESC LIMIT 1",
        );
        const move = this.db.prepare("UPDATE items SET pack_id = ? WHERE id = ? AND source = 'seed' AND updated_at = created_at AND status = 'approved'");
        const refresh = this.db.prepare("UPDATE items SET data = ? WHERE id = ? AND source = 'seed' AND updated_at = created_at");
        for (const lang of ["en", "uk"] as const) {
          const pack = home.get(lang) as Row | undefined;
          // Набір видалили — отже, він не потрібен
          if (!pack) continue;
          const { title, description } = SING_PACKS[lang].hits;
          this.db.prepare("UPDATE packs SET title = ?, description = ? WHERE id = ? AND title = ?").run(title, description, pack.id, lang === "en" ? "Світові хіти" : "Українські пісні");
          const classic = this.insertPack({ game: "sing", ...SING_PACKS[lang].classic, adult: false, enabled: false });
          for (const s of SING_CLASSIC) if (s.lang === lang) move.run(classic.id, singSeed(s).id);
          for (const s of [...SING_HITS].reverse()) {
            if (s.lang !== lang) continue;
            const { id, data } = singSeed(s);
            if (has.get(id)) refresh.run(JSON.stringify(data), id);
            else if (!this.findDuplicate("sing", dedupeKey("sing", data as unknown as Record<string, unknown>))) this.insertItem(String(pack.id), data, "approved", "seed", id, now);
          }
        }
      }
      this.db.prepare("INSERT INTO meta (key, value) VALUES (?, '2')").run(key);
    });
  }

  /** Вбудовані набори 18+ — окремо від базових, теж один раз для кожної гри (і для кожного з наборів 18+) */
  private seedAdult() {
    const sets = [
      { seeds: ADULT_SEEDS, prefix: "seeded18", title: "Після опівночі 🔞" },
      { seeds: ADULT_HOT_SEEDS, prefix: "seeded18hot", title: "Без гальм 🌶️🔞" },
    ];
    for (const { seeds, prefix, title } of sets) {
      for (const seed of seeds) {
        const key = `${prefix}:${seed.game}`;
        if (this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key)) continue;
        const spec = CONTENT_SPECS[seed.game];
        const exists = this.db.prepare("SELECT 1 FROM items WHERE id = ?");
        this.tx(() => {
          const now = Date.now();
          const mark = () => this.db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)").run(key, String(now));
          // Набір уже колись додано (база без прапорця) — не дублюємо
          if (seed.items.some(({ id }) => exists.get(id))) return void mark();
          const pack = this.insertPack({ game: seed.game, title, description: seed.description, adult: true, enabled: true });
          for (const { id, data } of seed.items) {
            const v = spec.validate(data);
            if (v.ok) this.insertItem(pack.id, v.data, "approved", "seed", id, now);
          }
          mark();
        });
      }
    }
  }

  /**
   * Коли вбудовані питання гри замінено (зросла версія), оновлюємо їх і в уже наповненій базі —
   * але лише ті, яких редактор не торкався (updated_at = created_at). Видалені й змінені лишаються як є.
   */
  private reseed() {
    const note = (items: { id: string }[]) => items.map(({ id, ...data }) => ({ id, data: { ...data, note: "" } }));
    const plain = (items: { id: string }[]) => items.map(({ id, ...data }) => ({ id, data }));
    /**
     * added: у якій версії з'явилися нові вбудовані елементи — їх дописуємо в базовий набір.
     * seedId: чи це id вбудованого елемента; ті, яких серед вбудованих уже нема, прибираємо і з бази (крім змінених редактором)
     */
    const revisions: Record<string, { rev: number; items: () => { id: string; data: Record<string, unknown> }[]; added?: Record<number, (id: string) => boolean>; seedId?: (id: string) => boolean }> = {
      bluff: { rev: BLUFF_SEED_REVISION, items: () => [...note(BLUFF_QUESTIONS), ...[...ADULT_SEEDS, ...ADULT_HOT_SEEDS].filter((s) => s.game === "bluff").flatMap((s) => s.items)], added: BLUFF_SEED_ADDED, seedId: isBluffSeedId },
      duel: {
        rev: DUEL_SEED_REVISION,
        items: () => [...DUEL_PROMPTS.map((p) => ({ id: p.id, data: { text: p.text, kind: "duel" } })), ...SHOWDOWN_PROMPTS.map((p) => ({ id: p.id, data: { text: p.text, kind: "showdown" } }))],
        added: DUEL_SEED_ADDED,
      },
      quiz: { rev: QUIZ_SEED_REVISION, items: () => note(QUIZ_QUESTIONS), added: QUIZ_SEED_ADDED },
      wagon: { rev: WG_SEED_REVISION, items: () => note(WG_QUESTIONS) },
      powerpointer: {
        rev: 2,
        items: () => bundledImages().map((img) => ({ id: ppSeedId(img.id), data: { ...img } })),
        // Друга поповнена добірка: фото Creative Commons BY
        added: { 2: ((fresh) => (id: string) => (fresh ??= new Set(bundledImages().filter((i) => i.license === "by").map((i) => ppSeedId(i.id)))).has(id))(null as Set<string> | null) },
      },
      closer: { rev: CLOSER_SEED_REVISION, items: () => plain(CLOSER_QUESTIONS), added: CLOSER_SEED_ADDED },
    };
    for (const [game, { rev, items, added, seedId }] of Object.entries(revisions)) {
      const key = `seedrev:${game}`;
      const row = this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as Row | undefined;
      const current = row ? Number(row.value) : 1;
      if (current >= rev) continue;
      this.tx(() => {
        const now = Date.now();
        const update = this.db.prepare(
          "UPDATE items SET data = ?, dedupe = ?, created_at = ?, updated_at = ? " +
            "WHERE id = ? AND source = 'seed' AND updated_at = created_at " +
            "AND pack_id IN (SELECT id FROM packs WHERE game = ?)",
        );
        for (const { id, data } of items()) update.run(JSON.stringify(data), dedupeKey(game, data), now, now, id, game);
        // Нові вбудовані елементи — у базовий набір (якщо він є), без дублікатів
        const base = this.db.prepare("SELECT p.id FROM packs p JOIN items i ON i.pack_id = p.id WHERE p.game = ? AND p.adult = 0 AND i.source = 'seed' LIMIT 1").get(game) as Row | undefined;
        const isNew = (id: string) => Object.entries(added ?? {}).some(([r, test]) => Number(r) > current && test(id));
        if (base || added)
          for (const { id, data } of items()) {
            if (!isNew(id) || this.db.prepare("SELECT 1 FROM items WHERE id = ?").get(id) || this.findDuplicate(game, dedupeKey(game, data))) continue;
            // Елементи 18+ — лише до свого набору 18+ (xb…, hb…); якщо його видалено, не додаємо
            const adult = /^[xh]b\d/.test(id);
            const home = adult ? (this.db.prepare("SELECT p.id FROM packs p JOIN items i ON i.pack_id = p.id WHERE p.game = ? AND p.adult = 1 AND i.source = 'seed' AND i.id LIKE ? LIMIT 1").get(game, `${id.slice(0, 2)}%`) as Row | undefined) : base;
            if (home) this.insertItem(String(home.id), data, "approved", "seed", id, now);
          }
        if (seedId) {
          const builtIn = new Set(items().map((i) => i.id));
          const seeded = this.db.prepare("SELECT id FROM items WHERE source = 'seed' AND updated_at = created_at AND pack_id IN (SELECT id FROM packs WHERE game = ?)").all(game) as Row[];
          const drop = this.db.prepare("DELETE FROM items WHERE id = ?");
          for (const { id } of seeded) if (seedId(String(id)) && !builtIn.has(String(id))) drop.run(id);
        }
        this.db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, String(rev));
      });
    }
  }

  // ---------- Набори ----------

  private toPack(r: Row): PackView {
    return {
      id: r.id,
      game: r.game,
      title: r.title,
      description: r.description,
      adult: !!r.adult,
      enabled: !!r.enabled,
      counts: { total: Number(r.total ?? 0), approved: Number(r.approved ?? 0), draft: Number(r.draft ?? 0) },
      createdAt: Number(r.created_at),
    };
  }

  private packQuery(where: string) {
    return `SELECT p.*,
        (SELECT COUNT(*) FROM items i WHERE i.pack_id = p.id) AS total,
        (SELECT COUNT(*) FROM items i WHERE i.pack_id = p.id AND i.status = 'approved') AS approved,
        (SELECT COUNT(*) FROM items i WHERE i.pack_id = p.id AND i.status = 'draft') AS draft
      FROM packs p ${where}`;
  }

  listPacks(game?: string): PackView[] {
    const rows = game
      ? this.db.prepare(this.packQuery("WHERE p.game = ? ORDER BY p.created_at")).all(game)
      : this.db.prepare(this.packQuery("ORDER BY p.created_at")).all();
    return rows.map((r) => this.toPack(r as Row));
  }

  getPack(id: string): PackView | null {
    const r = this.db.prepare(this.packQuery("WHERE p.id = ?")).get(id);
    return r ? this.toPack(r as Row) : null;
  }

  private insertPack(p: { game: string; title: string; description: string; adult: boolean; enabled: boolean }) {
    const id = newId();
    this.db
      .prepare("INSERT INTO packs (id, game, title, description, adult, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(id, p.game, p.title, p.description, p.adult ? 1 : 0, p.enabled ? 1 : 0, Date.now());
    return { id };
  }

  createPack(p: { game: string; title: string; description?: string; adult?: boolean; enabled?: boolean }): PackView {
    if (!CONTENT_SPECS[p.game]) throw new Error("Невідома гра");
    const { id } = this.insertPack({
      game: p.game,
      title: p.title,
      description: p.description ?? "",
      adult: !!p.adult,
      enabled: p.enabled ?? true,
    });
    return this.getPack(id)!;
  }

  updatePack(id: string, patch: Partial<Pick<PackView, "title" | "description" | "adult" | "enabled">>): PackView | null {
    const cur = this.getPack(id);
    if (!cur) return null;
    const next = { ...cur, ...patch };
    this.db
      .prepare("UPDATE packs SET title = ?, description = ?, adult = ?, enabled = ? WHERE id = ?")
      .run(next.title, next.description, next.adult ? 1 : 0, next.enabled ? 1 : 0, id);
    return this.getPack(id);
  }

  deletePack(id: string): boolean {
    return Number(this.db.prepare("DELETE FROM packs WHERE id = ?").run(id).changes) > 0;
  }

  // ---------- Елементи ----------

  private toItem(r: Row): ItemView {
    return {
      id: r.id,
      packId: r.pack_id,
      data: JSON.parse(r.data),
      status: r.status,
      source: r.source,
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
    };
  }

  listItems(packId: string): ItemView[] {
    return this.db
      .prepare("SELECT * FROM items WHERE pack_id = ? ORDER BY created_at DESC, rowid DESC")
      .all(packId)
      .map((r) => this.toItem(r as Row));
  }

  getItem(id: string): ItemView | null {
    const r = this.db.prepare("SELECT * FROM items WHERE id = ?").get(id);
    return r ? this.toItem(r as Row) : null;
  }

  private gameOfPack(packId: string): string | null {
    const r = this.db.prepare("SELECT game FROM packs WHERE id = ?").get(packId) as Row | undefined;
    return r?.game ?? null;
  }

  /** Чи є вже такий елемент у цій грі (будь-який набір) */
  private findDuplicate(game: string, key: string, exceptId?: string): string | null {
    const r = this.db
      .prepare("SELECT i.id FROM items i JOIN packs p ON p.id = i.pack_id WHERE p.game = ? AND i.dedupe = ? AND i.id != ? LIMIT 1")
      .get(game, key, exceptId ?? "") as Row | undefined;
    return r?.id ?? null;
  }

  private insertItem(packId: string, data: object, status: ItemStatus, source: ItemSource, id = newId(), now = Date.now()) {
    const game = this.gameOfPack(packId)!;
    this.db
      .prepare("INSERT INTO items (id, pack_id, data, status, source, dedupe, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, packId, JSON.stringify(data), status, source, dedupeKey(game, data as Record<string, unknown>), now, now);
    return id;
  }

  createItem(packId: string, raw: Record<string, unknown>, status: ItemStatus, source: ItemSource): ItemResult {
    const game = this.gameOfPack(packId);
    if (!game) return { ok: false, error: "Набір не знайдено" };
    const v = CONTENT_SPECS[game].validate(raw);
    if (!v.ok) return v;
    if (this.findDuplicate(game, dedupeKey(game, v.data))) return { ok: false, error: game === "sing" ? "Така пісня вже є" : "Таке питання вже є" };
    const id = this.insertItem(packId, v.data, status, source);
    return { ok: true, item: this.getItem(id)! };
  }

  updateItem(id: string, patch: { data?: Record<string, unknown>; status?: ItemStatus }): ItemResult {
    const cur = this.getItem(id);
    if (!cur) return { ok: false, error: "Не знайдено" };
    const game = this.gameOfPack(cur.packId)!;
    let data = cur.data;
    if (patch.data) {
      const v = CONTENT_SPECS[game].validate(patch.data);
      if (!v.ok) return v;
      if (this.findDuplicate(game, dedupeKey(game, v.data), id)) return { ok: false, error: game === "sing" ? "Така пісня вже є" : "Таке питання вже є" };
      data = v.data;
    }
    const status = patch.status ?? cur.status;
    this.db
      .prepare("UPDATE items SET data = ?, status = ?, dedupe = ?, updated_at = ? WHERE id = ?")
      .run(JSON.stringify(data), status, dedupeKey(game, data), Date.now(), id);
    return { ok: true, item: this.getItem(id)! };
  }

  setStatus(ids: string[], status: ItemStatus): number {
    const stmt = this.db.prepare("UPDATE items SET status = ?, updated_at = ? WHERE id = ?");
    return this.tx(() => ids.reduce((n, id) => n + Number(stmt.run(status, Date.now(), id).changes), 0));
  }

  deleteItems(ids: string[]): number {
    const stmt = this.db.prepare("DELETE FROM items WHERE id = ?");
    return this.tx(() => ids.reduce((n, id) => n + Number(stmt.run(id).changes), 0));
  }

  /** Масове додавання (імпорт CSV, ШІ). dryRun — лише перевірка. */
  addMany(packId: string, rows: Record<string, unknown>[], status: ItemStatus, source: ItemSource, dryRun = false): ImportReport {
    const game = this.gameOfPack(packId);
    if (!game) throw new Error("Набір не знайдено");
    const spec = CONTENT_SPECS[game];
    const report: ImportReport = { added: 0, errors: [], duplicates: 0 };
    const seen = new Set<string>();
    const valid: object[] = [];
    rows.forEach((raw, i) => {
      if (typeof raw.__error === "string") return report.errors.push({ line: i + 1, error: raw.__error });
      const v = spec.validate(raw);
      if (!v.ok) return report.errors.push({ line: i + 1, error: v.error });
      const key = dedupeKey(game, v.data);
      if (seen.has(key) || this.findDuplicate(game, key)) return report.duplicates++;
      seen.add(key);
      valid.push(v.data);
    });
    report.added = valid.length;
    if (!dryRun) this.tx(() => valid.forEach((d) => this.insertItem(packId, d, status, source)));
    return report;
  }

  // ---------- Для ігор ----------

  /** Схвалені елементи увімкнених наборів гри; дорослі — лише якщо дозволено */
  approvedContent<T>(game: string, adult: boolean): ContentItem<T>[] {
    return this.db
      .prepare(
        `SELECT i.id, i.data FROM items i JOIN packs p ON p.id = i.pack_id
         WHERE p.game = ? AND p.enabled = 1 AND i.status = 'approved' AND (p.adult = 0 OR ? = 1)`,
      )
      .all(game, adult ? 1 : 0)
      .map((r) => ({ id: String((r as Row).id), data: JSON.parse(String((r as Row).data)) as T }));
  }

  /**
   * Контент для гри. У режимі 18+ дорослих питань зазвичай набагато менше, ніж звичайних, —
   * тож звичайних беремо щонайбільше половину від кількості дорослих, щоб 18+ справді відчувалося.
   */
  gameContent<T>(game: string, adult: boolean, random: () => number = Math.random, fresh?: (id: string) => boolean): ContentItem<T>[] {
    // Пісні 18+ просто додаються до решти: інакше маленький набір лишив би гру без програми
    if (!adult || game === "sing") return this.approvedContent<T>(game, adult);
    const rows = this.db
      .prepare(
        `SELECT i.id, i.data, p.adult FROM items i JOIN packs p ON p.id = i.pack_id
         WHERE p.game = ? AND p.enabled = 1 AND i.status = 'approved'`,
      )
      .all(game) as Row[];
    const toItem = (r: Row) => ({ id: String(r.id), data: JSON.parse(String(r.data)) as T });
    const grown = rows.filter((r) => r.adult);
    const plain = rows.filter((r) => !r.adult);
    // Зіграні дорослі заміняємо новими звичайними, а не повторюємо
    const worn = fresh ? grown.filter((r) => !fresh(String(r.id))).length : 0;
    const keep = Math.ceil(grown.length / 2) + worn;
    if (grown.length === 0 || plain.length <= keep) return rows.map(toItem);
    for (let i = plain.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [plain[i], plain[j]] = [plain[j], plain[i]];
    }
    if (fresh) plain.sort((a, b) => Number(fresh(String(b.id))) - Number(fresh(String(a.id))));
    return [...grown, ...plain.slice(0, keep)].map(toItem);
  }

  // ---------- Пам'ять про зігране ----------

  private seenCache = new Map<string, Seen>();

  /**
   * Що в грі вже траплялось, від найдавнішого до найсвіжішого. Спільне для всіх кімнат сервера й переживає
   * перезапуск. Якщо база не пише (диск повний тощо), гра йде далі, а пам'ять тримається до вимкнення.
   */
  seen(game: string): Seen {
    let s = this.seenCache.get(game);
    if (!s) {
      const keys = this.db.prepare("SELECT key FROM seen WHERE game = ? ORDER BY n").all(game).map((r) => String((r as Row).key));
      const put = this.db.prepare("INSERT OR REPLACE INTO seen (game, key, at) VALUES (?, ?, ?)");
      const cut = this.db.prepare("DELETE FROM seen WHERE game = ? AND key = ?");
      s = new Seen(keys, {
        add: (key) => this.trySeen(() => put.run(game, key, Date.now())),
        remove: (key) => this.trySeen(() => cut.run(game, key)),
      });
      this.seenCache.set(game, s);
    }
    return s;
  }

  /** Нова компанія: забути зігране в одній грі або в усіх */
  forget(game?: string) {
    this.trySeen(() => (game ? this.db.prepare("DELETE FROM seen WHERE game = ?").run(game) : this.db.prepare("DELETE FROM seen").run()));
    for (const [id, s] of this.seenCache) if (!game || id === game) s.reset();
  }

  private seenBroken = false;
  private trySeen(fn: () => unknown) {
    try {
      fn();
    } catch (e) {
      if (!this.seenBroken) console.warn("Пам'ять про зігране не записується на диск:", (e as Error).message);
      this.seenBroken = true;
    }
  }

  /** Чи є в грі хоч один увімкнений дорослий набір зі схваленим контентом */
  hasAdultContent(game?: string): boolean {
    const r = this.db
      .prepare(
        `SELECT 1 FROM items i JOIN packs p ON p.id = i.pack_id
         WHERE p.adult = 1 AND p.enabled = 1 AND i.status = 'approved' ${game ? "AND p.game = ?" : ""} LIMIT 1`,
      )
      .get(...(game ? [game] : []));
    return !!r;
  }

  /** Ідентифікатори всіх картинок «Паверпоінтера» в будь-якому наборі */
  /** Налаштування адмінки (таблиця meta) */
  getSetting(key: string): string | null {
    const row = this.db.prepare("SELECT value FROM meta WHERE key = ?").get(`setting:${key}`) as { value: string } | undefined;
    return row?.value ?? null;
  }

  setSetting(key: string, value: string | null) {
    if (value === null) this.db.prepare("DELETE FROM meta WHERE key = ?").run(`setting:${key}`);
    else
      this.db
        .prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .run(`setting:${key}`, value);
  }

  /** Файли фото для «Де це?», на які посилається хоч один елемент */
  wherePhotoIds(): Set<string> {
    const rows = this.db.prepare("SELECT i.data FROM items i JOIN packs p ON p.id = i.pack_id WHERE p.game = 'where'").all() as Row[];
    return new Set(rows.map((r) => String(JSON.parse(String(r.data)).img)));
  }

  imageIds(): Set<string> {
    const rows = this.db.prepare("SELECT i.data FROM items i JOIN packs p ON p.id = i.pack_id WHERE p.game = 'powerpointer'").all() as Row[];
    return new Set(rows.map((r) => String(JSON.parse(String(r.data)).id)));
  }

  /** Приклади наявного контенту гри — для ШІ, щоб не повторювався */
  sampleSummaries(game: string, packId: string, limit: number): string[] {
    const spec = CONTENT_SPECS[game];
    const rows = this.db
      .prepare(
        `SELECT i.data FROM items i JOIN packs p ON p.id = i.pack_id WHERE p.game = ?
         ORDER BY (i.pack_id = ?) DESC, i.created_at DESC LIMIT ?`,
      )
      .all(game, packId, limit);
    return rows.map((r) => spec.summary(JSON.parse(String((r as Row).data))));
  }
}

let shared: ContentStore | null = null;

/** Спільне сховище процесу сервера */
export function contentStore(): ContentStore {
  if (!shared) {
    const dir = process.env.DATA_DIR ?? path.resolve(import.meta.dirname, "../../data");
    shared = new ContentStore(process.env.CONTENT_DB ?? path.join(dir, "vechirka.db"));
  }
  return shared;
}
