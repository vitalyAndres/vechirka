import type { AlbAct, AlbPlan } from "@vechirka/shared";
import type { GameInstance } from "../games/types.ts";

/**
 * Коли з'являється альбатрос Западліст.
 *  ALBATROSS=rare (типово): приблизно в кожній третій грі, раз за гру, не частіше ніж раз на 6 хвилин;
 *  ALBATROSS=often: за 8 с після старту і далі кожні 25 с (для перевірки й показу);
 *  ALBATROSS=off: ніколи.
 */
export interface AlbatrossDeps {
  game(): GameInstance | null;
  schedule(ms: number, fn: () => void): () => void;
  now(): number;
  random(): number;
  send(act: AlbAct): void;
}

export const ALB_RARE = {
  chance: 0.35,
  cooldownMs: 6 * 60_000,
  firstMinMs: 60_000,
  firstMaxMs: 240_000,
  retryMs: 12_000,
  retries: 15,
};

export class Albatross {
  private cancel: (() => void) | null = null;
  private lastAt = -Infinity;
  private nextId = 1;
  private tries = 0;

  constructor(
    private deps: AlbatrossDeps,
    private mode: string = process.env.ALBATROSS ?? "rare",
  ) {}

  /** Нова гра: вирішуємо, чи прилетить цього разу */
  onGameStart() {
    this.stop();
    this.tries = 0;
    if (this.mode === "off") return;
    if (this.mode === "often") return this.plan(8000);
    if (this.deps.now() - this.lastAt < ALB_RARE.cooldownMs) return;
    if (this.deps.random() >= ALB_RARE.chance) return;
    this.plan(ALB_RARE.firstMinMs + this.deps.random() * (ALB_RARE.firstMaxMs - ALB_RARE.firstMinMs));
  }

  stop() {
    this.cancel?.();
    this.cancel = null;
  }

  private plan(ms: number) {
    this.cancel?.();
    this.cancel = this.deps.schedule(ms, () => this.fly());
  }

  private fly() {
    this.cancel = null;
    const game = this.deps.game();
    if (!game) return;
    let plan: AlbPlan | null;
    if (game.albatross) {
      try {
        plan = game.albatross();
      } catch {
        plan = null;
      }
      // Зараз не час шкодити — спробуємо згодом, а як не вийде — хоч визирне
      if (!plan) {
        if (++this.tries < ALB_RARE.retries) return this.plan(this.mode === "often" ? 3000 : ALB_RARE.retryMs);
        plan = { kind: "peek", phone: null };
      }
    } else plan = { kind: "peek", phone: null };
    this.lastAt = this.deps.now();
    this.tries = 0;
    this.deps.send({ ...plan, id: this.nextId++ });
    if (this.mode === "often") this.plan(25_000);
  }
}
