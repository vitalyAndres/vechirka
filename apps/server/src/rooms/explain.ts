import { explainKind, skipNeed, type ExplainKind, type ExplainView } from "@vechirka/shared";
import type { GameClock } from "./clock.ts";

/** За скільки до кінця екрана перевіряємо, чи договорив ведучий: стільки ж лишається тиші після його слів */
const TAIL = 400;
/** Довше не чекаємо ні за яких обставин, мс реального часу */
const MAX_HOLD = 60_000;

interface Deps {
  clock: GameClock;
  /** Люди з телефонами на зв'язку (без ботів) */
  people(): string[];
  publish(view: ExplainView | null): void;
  /** Більшість натиснула «Пропустити» */
  skip(): void;
  /** false — не чекати ведучого (перевірки) */
  enabled?: boolean;
}

/**
 * Тримає гру на екрані з поясненням, доки ведучий говорить: перед самим кінцем таймера зупиняє годинник гри.
 * Самі ігри про це не знають. Пауза кімнати — окрема причина зупинки, годинник іде, коли немає жодної.
 */
export class Explain {
  private kind: ExplainKind | null = null;
  private phase = "";
  private endsAt = 0;
  private cancelCheck: (() => void) | null = null;
  private cap: ReturnType<typeof setTimeout> | null = null;
  private voice = 0;
  private votes = new Set<string>();
  private shown = "";
  private paused = false;
  held = false;

  constructor(private d: Deps) {}

  get active() {
    return this.kind !== null;
  }

  /** Гра показала новий стан */
  onPublic(game: string, view: { phase?: string; timer?: { endsAt?: number } | null } | null) {
    const phase = view?.phase ?? "";
    if (phase !== this.phase) {
      this.leave();
      this.phase = phase;
      this.kind = explainKind(game, phase);
    }
    const endsAt = view?.timer?.endsAt ?? 0;
    if (this.kind && endsAt && endsAt !== this.endsAt) {
      this.endsAt = endsAt;
      this.cancelCheck?.();
      this.cancelCheck = this.d.clock.schedule(endsAt - TAIL - this.d.clock.now(), () => this.check());
    }
    this.publish();
  }

  /** Ведучий на ТВ: чи є ще що сказати */
  setVoice(level: number) {
    this.voice = level;
    if (this.held && !this.talking()) this.release();
  }

  vote(id: string) {
    if (!this.kind || !this.d.people().includes(id)) return;
    this.votes.add(id);
    this.refresh();
  }

  /** Хтось вийшов або повернувся: голосів уже може вистачати */
  refresh() {
    if (!this.kind) return;
    const people = this.d.people();
    const n = [...this.votes].filter((v) => people.includes(v)).length;
    if (n && n >= skipNeed(people.length)) return this.d.skip();
    this.publish();
  }

  setPaused(on: boolean) {
    this.paused = on;
    this.sync();
  }

  /** Етап пропускають: на цьому екрані ведучого вже не чекаємо */
  skipped() {
    this.cancelCheck?.();
    this.cancelCheck = null;
    this.release();
  }

  /** Відпустити годинник (договорив, пропустили, зник екран ведучого) */
  release() {
    if (this.cap) clearTimeout(this.cap);
    this.cap = null;
    if (!this.held) return;
    this.held = false;
    this.sync();
    this.publish();
  }

  /** Гру завершено */
  reset() {
    this.leave();
    this.phase = "";
    this.paused = false;
    this.publish();
  }

  private talking() {
    // Перед раундом чекаємо саме пояснення, а жарт наостанок можна й обірвати
    return this.voice >= (this.kind === "intro" ? 1 : 2);
  }

  private check() {
    this.cancelCheck = null;
    if (this.d.enabled === false || !this.kind || this.held || !this.talking()) return;
    this.held = true;
    this.cap = setTimeout(() => this.release(), MAX_HOLD);
    this.sync();
    this.publish();
  }

  private leave() {
    this.cancelCheck?.();
    this.cancelCheck = null;
    this.kind = null;
    this.endsAt = 0;
    this.votes.clear();
    this.release();
  }

  private sync() {
    if (this.paused || this.held) this.d.clock.pause();
    else this.d.clock.resume();
  }

  private publish() {
    // Перед раундом кнопка з'являється, лише коли справді є чого чекати: інакше вона блимала б на три секунди
    const on = this.kind && (this.kind === "intro" || this.held);
    const people = on ? this.d.people() : [];
    const view: ExplainView | null = on ? { kind: this.kind!, held: this.held, votes: [...this.votes], need: skipNeed(people.length) } : null;
    const json = JSON.stringify(view);
    if (json === this.shown) return;
    this.shown = json;
    this.d.publish(view);
  }
}
