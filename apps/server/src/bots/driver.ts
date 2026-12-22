import { BOT_NAMES } from "./texts.ts";
import { BRAINS, hallBrain, type BotMem } from "./brains.ts";

export interface BotDeps {
  players(): { id: string; name: string; bot: boolean }[];
  /** Публічний стан гри (JSON), як його бачать телефони */
  pub(): string;
  /** Останній приватний стан гравця (JSON) */
  priv(id: string): string | undefined;
  act(id: string, action: unknown): void;
  now(): number;
  random(): number;
  adult: boolean;
}

/** Вільне ім'я для нового бота */
export function botName(taken: Set<string>, random: () => number): string {
  const free = BOT_NAMES.filter((n) => !taken.has(n.toLocaleLowerCase("uk")));
  if (free.length) return free[Math.floor(random() * free.length)];
  for (let i = 2; ; i++) {
    const n = `Бот №${i}`;
    if (!taken.has(n.toLocaleLowerCase("uk"))) return n;
  }
}

/**
 * Водій ботів: кілька разів на секунду дає кожному боту подивитися на свій стан
 * (той самий, що бачив би телефон) і, якщо треба, зробити хід через звичайний onAction.
 * Ігри з фізикою (хокей, пінбол, танки) керують ботами самі — їм тут потрібен лише зал (ставки).
 */
export class BotDriver {
  private mem = new Map<string, BotMem>();
  private nextAt = new Map<string, number>();
  private pubCache = { json: "", value: null as unknown };
  private privCache = new Map<string, { json: string; value: unknown }>();
  private brain;

  constructor(
    gameId: string,
    private deps: BotDeps,
  ) {
    this.brain = BRAINS[gameId];
  }

  tick() {
    const brain = this.brain;
    const json = this.deps.pub();
    if (!json) return;
    if (json !== this.pubCache.json) this.pubCache = { json, value: JSON.parse(json) };
    const now = this.deps.now();
    const players = this.deps.players();
    for (const p of players) {
      if (!p.bot || now < (this.nextAt.get(p.id) ?? 0)) continue;
      let mem = this.mem.get(p.id);
      if (!mem) this.mem.set(p.id, (mem = {}));
      const privJson = this.deps.priv(p.id) ?? "";
      let pc = this.privCache.get(p.id);
      if (!pc || pc.json !== privJson) this.privCache.set(p.id, (pc = { json: privJson, value: privJson ? JSON.parse(privJson) : null }));
      let action: unknown = null;
      try {
        const view = {
          me: p.id,
          pub: this.pubCache.value as never,
          priv: pc.value as never,
          players,
          now,
          rnd: this.deps.random,
          adult: this.deps.adult,
          mem,
        };
        action = hallBrain(view) ?? brain?.(view);
      } catch (e) {
        // Бот не має валити кімнату — просто пропускає хід
        console.error("bot brain error", e);
      }
      const wait = mem.wait;
      mem.wait = undefined;
      if (action) {
        this.deps.act(p.id, action);
        this.nextAt.set(p.id, now + (wait ?? 350 + this.deps.random() * 700));
      } else this.nextAt.set(p.id, now + (wait ?? 200));
    }
  }
}
