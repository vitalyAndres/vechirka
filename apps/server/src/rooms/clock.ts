/**
 * Годинник гри з паузою та перемотуванням.
 *
 * Ігри бачать «віртуальний» час (ctx.now) і ставлять таймери через ctx.schedule.
 * Пауза зупиняє віртуальний час і всі таймери; після паузи вони продовжують рівно з того місця.
 * «Пропустити» перемотує віртуальний час уперед до потрібної миті, по черзі запускаючи
 * таймери, що настали, — тож гра сама переходить до наступної фази, нічого не знаючи про паузу.
 */
interface Pending {
  due: number;
  seq: number;
  fn: () => void;
  handle: ReturnType<typeof setTimeout> | null;
}

export class GameClock {
  /** Скільки мс віртуальний час відстає від реального (паузи мінус перемотування) */
  private lag = 0;
  private pausedAt: number | null = null;
  private pending = new Set<Pending>();
  private seq = 0;

  constructor(private realNow: () => number = Date.now) {}

  get paused() {
    return this.pausedAt !== null;
  }

  now() {
    return (this.pausedAt ?? this.realNow()) - this.lag;
  }

  schedule(ms: number, fn: () => void): () => void {
    const p: Pending = { due: this.now() + Math.max(0, ms), seq: this.seq++, fn, handle: null };
    this.pending.add(p);
    this.arm(p);
    return () => this.cancel(p);
  }

  /** Повторюваний виклик: на паузі пропускає тики */
  wrapTick(fn: () => void) {
    return () => {
      if (!this.paused) fn();
    };
  }

  pause() {
    if (this.paused) return;
    this.pausedAt = this.realNow();
    for (const p of this.pending) this.disarm(p);
  }

  resume() {
    if (this.pausedAt === null) return;
    this.lag += this.realNow() - this.pausedAt;
    this.pausedAt = null;
    for (const p of this.pending) this.arm(p);
  }

  /** Коли настане найближчий таймер (віртуальний час) */
  nextDue(): number | null {
    let best: number | null = null;
    for (const p of this.pending) if (best === null || p.due < best) best = p.due;
    return best;
  }

  /**
   * Перемотати віртуальний час до target: таймери, що настали, спрацьовують по черзі
   * (ті, що вони ставлять, теж — якщо встигають до target).
   */
  skipTo(target: number) {
    for (let guard = 0; guard < 500; guard++) {
      const next = this.earliest();
      if (!next || next.due > target) break;
      this.advance(next.due);
      this.cancel(next);
      next.fn();
    }
    this.advance(target);
    for (const p of this.pending) {
      this.disarm(p);
      this.arm(p);
    }
  }

  /** Скасувати все (гра завершилась) і зняти паузу */
  reset() {
    for (const p of this.pending) this.disarm(p);
    this.pending.clear();
    this.pausedAt = null;
  }

  private earliest() {
    let best: Pending | null = null;
    for (const p of this.pending) if (!best || p.due < best.due || (p.due === best.due && p.seq < best.seq)) best = p;
    return best;
  }

  private advance(to: number) {
    const d = to - this.now();
    if (d > 0) this.lag -= d;
  }

  private arm(p: Pending) {
    if (this.paused || p.handle) return;
    p.handle = setTimeout(() => {
      p.handle = null;
      if (!this.pending.has(p)) return;
      this.pending.delete(p);
      p.fn();
    }, Math.max(0, p.due - this.now()));
  }

  private disarm(p: Pending) {
    if (p.handle) clearTimeout(p.handle);
    p.handle = null;
  }

  private cancel(p: Pending) {
    this.disarm(p);
    this.pending.delete(p);
  }
}
