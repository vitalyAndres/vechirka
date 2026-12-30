import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Готові репліки на диску (DATA_DIR/tts-cache). Те, що ведучий уже казав, наступного разу звучить миттєво,
 * навіть після перезапуску й без інтернету. Найдавніші записи видаляються, щойно тека переростає ліміт.
 */

export interface Clip {
  body: Buffer;
  type: string;
}

const EXT: Record<string, string> = { "audio/mpeg": "mp3", "audio/wav": "wav" };
const LIMIT = 300 * 1024 * 1024;

export class ClipCache {
  private writes = 0;
  private dir: string;
  private limit: number;

  constructor(dir: string, limit = LIMIT) {
    this.dir = dir;
    this.limit = limit;
  }

  private base(key: string) {
    return path.join(this.dir, createHash("sha1").update(key).digest("hex"));
  }

  async get(key: string): Promise<Clip | null> {
    const base = this.base(key);
    for (const [type, ext] of Object.entries(EXT)) {
      const file = `${base}.${ext}`;
      const body = await fs.promises.readFile(file).catch(() => null);
      if (!body?.length) continue;
      // Час доступу: за ним вирішуємо, що давно не звучало
      const now = new Date();
      fs.promises.utimes(file, now, now).catch(() => {});
      return { body, type };
    }
    return null;
  }

  async put(key: string, clip: Clip): Promise<void> {
    const ext = EXT[clip.type];
    if (!ext || !clip.body.length) return;
    try {
      await fs.promises.mkdir(this.dir, { recursive: true });
      const file = `${this.base(key)}.${ext}`;
      // Спершу поруч, тоді перейменувати: обірваний запис не стане «готовою реплікою»
      const tmp = `${file}.${process.pid}-${this.writes++}.tmp`;
      await fs.promises.writeFile(tmp, clip.body);
      await fs.promises.rename(tmp, file);
      if (this.writes % 100 === 1) await this.prune();
    } catch (e) {
      console.warn(`🔇 Кеш озвучки: ${(e as Error).message}`);
    }
  }

  /** Видаляє найдавніші записи, доки тека не вміститься в ліміт */
  async prune(): Promise<void> {
    const names = (await fs.promises.readdir(this.dir).catch(() => [] as string[])).filter((n) => /^[0-9a-f]{40}\.(mp3|wav)$/.test(n));
    const files = (await Promise.all(names.map((n) => fs.promises.stat(path.join(this.dir, n)).then((s) => ({ n, size: s.size, at: s.mtimeMs }), () => null)))).filter((x) => x !== null);
    let total = files.reduce((s, x) => s + x.size, 0);
    for (const x of files.sort((a, b) => a.at - b.at)) {
      if (total <= this.limit) break;
      await fs.promises.rm(path.join(this.dir, x.n), { force: true });
      total -= x.size;
    }
  }
}
