import { HALL_LAUGH_POINTS, type HallAction, type HallBet, type HallPrivate, type HallPublic } from "@vechirka/shared";
import type { GameContext, GameInstance, HallWager } from "./types.ts";

/** Скільки тримати на екрані результат ставки, мс */
const RESULT_MS = 4500 / (Number(process.env.GAME_SPEED) || 1);

type View = Record<string, unknown>;

interface Bet {
  spec: HallWager;
  picks: Map<string, string>;
  won: Record<string, number> | null;
}

/**
 * «Зал» — обгортка над контекстом гри. Гра публікує свій стан як завжди, а зал домішує до нього
 * поле `hall` (ставки й сміх), приймає дії hallBet / hallLaugh і сам нараховує бали.
 */
export class Hall {
  private game: GameInstance | null = null;
  private pub: View | null = null;
  private priv = new Map<string, View | null>();
  private bet: Bet | null = null;
  private cancelHide: (() => void) | null = null;
  /** Ставки, що вже зіграли: гра може ще довго повертати той самий опис */
  private settled = new Set<string>();
  private stopPolling: (() => void) | null = null;
  private laugh: { key: string; authors: string[]; by: Set<string> } | null = null;
  /** Бали за сміх: нараховуємо, коли читання скінчилось, щоб рахунок не видав автора */
  private owed = new Map<string, number>();
  private laughs = new Map<string, number>();
  private hits = new Map<string, number>();

  constructor(private base: GameContext<unknown, unknown>) {}

  readonly ctx: GameContext<unknown, unknown> = new Proxy({} as GameContext<unknown, unknown>, {
    get: (_, key: keyof GameContext<unknown, unknown>) => {
      if (key === "setPublic") return this.setPublic;
      if (key === "setPrivate") return this.setPrivate;
      return this.base[key];
    },
  });

  /** Підключає гру: перехоплює дії залу, решту передає далі */
  wrap<T extends GameInstance>(game: T): T {
    this.game = game;
    // Гра може змінити «що зараз смішне» і без публікації (читання вголос іде за годинником)
    this.stopPolling = this.base.every(250, () => {
      const before = this.stamp();
      this.sync();
      if (this.stamp() !== before) this.refresh();
    });
    const act = game.onAction.bind(game);
    game.onAction = (id, action) => {
      if (!this.onAction(id, action)) act(id, action);
    };
    const dispose = game.dispose.bind(game);
    game.dispose = () => {
      this.cancelHide?.();
      this.stopPolling?.();
      dispose();
    };
    return game;
  }

  // ---------- Публікація ----------

  private setPublic = (view: unknown) => {
    this.pub = view as View;
    this.sync();
    if ((view as { phase?: string } | null)?.phase === "final") this.pub = { ...this.pub, awards: this.awards() };
    this.emitPublic();
    this.emitPrivate();
  };

  private setPrivate = (id: string, view: unknown) => {
    this.priv.set(id, view as View);
    this.base.setPrivate(id, { ...(view as View), hall: this.privateOf(id) });
  };

  private emitPublic() {
    if (!this.pub) return;
    const { bet, laugh } = this;
    const hall: HallPublic = {
      now: this.base.now(),
      bet: bet && this.publicBet(bet),
      laugh: laugh && { key: laugh.key, by: [...laugh.by] },
    };
    this.base.setPublic({ ...this.pub, hall });
  }

  private emitPrivate() {
    if (this.game?.publicOnly) for (const p of this.base.players()) this.base.setPrivate(p.id, { hall: this.privateOf(p.id) });
    for (const [id, view] of this.priv) this.base.setPrivate(id, { ...view, hall: this.privateOf(id) });
  }

  /** Зал змінився без участі гри. serverNow гри не чіпаємо: на ньому тримаються її звуки й анімації */
  private refresh() {
    this.emitPublic();
    this.emitPrivate();
  }

  private publicBet({ spec, picks, won }: Bet): HallBet {
    return {
      key: spec.key,
      title: spec.title,
      options: spec.options,
      points: spec.points,
      timer: spec.open ? (spec.timer ?? null) : null,
      open: spec.open && !won,
      done: [...picks.keys()],
      picks: spec.quiet || (spec.open && !won) ? {} : Object.fromEntries(picks),
      result: won ? (spec.result ?? null) : null,
      won: won ?? {},
      ...(spec.quiet && { quiet: true }),
    };
  }

  private privateOf(id: string): HallPrivate {
    const { bet, laugh } = this;
    return {
      canBet: !!bet && bet.spec.open && !bet.won && bet.spec.bettors.includes(id),
      myBet: bet?.picks.get(id) ?? null,
      canLaugh: !!laugh && !laugh.authors.includes(id),
      laughed: !!laugh?.by.has(id),
    };
  }

  // ---------- Стан ----------

  /** Коротко про стан залу — щоб помітити зміну */
  private stamp() {
    return `${this.laugh?.key}|${this.bet?.spec.key}|${this.bet?.spec.open}|${this.bet?.spec.bettors.length}|${!!this.bet?.won}`;
  }

  /** Звіряємося з грою: що зараз смішне й на що ставимо */
  private sync() {
    const target = this.game?.laughable?.() ?? null;
    if (target?.key !== this.laugh?.key) {
      this.laugh = target && { key: target.key, authors: target.authors, by: new Set() };
      if (!target) this.payLaughs();
    }

    const spec = this.game?.wager?.() ?? null;
    if (spec && !this.settled.has(spec.key)) {
      if (this.bet?.spec.key !== spec.key) {
        this.cancelHide?.();
        this.cancelHide = null;
        this.bet = { spec, picks: new Map(), won: null };
      } else this.bet!.spec = spec;
      if (spec.result) this.settle(this.bet!);
    } else if (!spec && this.bet && !this.bet.won) {
      // Гра передумала (наприклад, суперник вийшов) — ставки згоряють без наслідків
      this.bet = null;
    }
  }

  private settle(bet: Bet) {
    const right = bet.spec.result ?? [];
    this.settled.add(bet.spec.key);
    const present = new Set(this.base.players().map((p) => p.id));
    const picks = [...bet.picks].filter(([id]) => present.has(id));
    const wrong = picks.filter(([, o]) => !right.includes(o)).length;
    // Що більше людей помилилось, то солодший виграш
    const prize = Math.round((bet.spec.points * (1 + 0.25 * wrong)) / 10) * 10;
    bet.won = {};
    for (const [id, o] of picks) {
      if (!right.includes(o)) continue;
      bet.won[id] = prize;
      this.base.addScore(id, prize);
      this.hits.set(id, (this.hits.get(id) ?? 0) + 1);
    }
    if (!picks.length) {
      this.bet = null;
      return;
    }
    this.cancelHide = this.base.schedule(RESULT_MS, () => {
      this.cancelHide = null;
      this.bet = null;
      this.refresh();
    });
  }

  private payLaughs() {
    for (const [id, pts] of this.owed) this.base.addScore(id, pts);
    this.owed.clear();
  }

  private awards(): unknown[] {
    this.payLaughs();
    const own = Array.isArray(this.pub?.awards) ? (this.pub.awards as unknown[]) : [];
    const best = (m: Map<string, number>, min: number) =>
      this.base
        .players()
        .map((p) => [p.id, m.get(p.id) ?? 0] as const)
        .filter(([, v]) => v >= min)
        .sort((a, b) => b[1] - a[1])[0];
    const joker = best(this.laughs, 2);
    const seer = best(this.hits, 2);
    return [
      ...own,
      ...(joker ? [{ id: "hallJoker", emoji: "😂", title: "Душа компанії", playerId: joker[0], text: `сміху в залі: ${joker[1]}` }] : []),
      ...(seer ? [{ id: "hallSeer", emoji: "🔮", title: "Ясновидець", playerId: seer[0], text: `влучних ставок: ${seer[1]}` }] : []),
    ];
  }

  // ---------- Дії ----------

  /** true — це була дія залу */
  private onAction(id: string, raw: unknown): boolean {
    const a = raw as HallAction | null;
    if (a?.type === "hallBet") {
      const bet = this.bet;
      if (!bet || bet.spec.key !== a.key || !this.privateOf(id).canBet) return true;
      if (!bet.spec.options.some((o) => o.id === a.option) || bet.picks.get(id) === a.option) return true;
      bet.picks.set(id, a.option);
      this.game?.onWager?.([...bet.picks.keys()]);
      this.refresh();
      return true;
    }
    if (a?.type === "hallLaugh") {
      const l = this.laugh;
      if (!l || l.key !== a.key || l.authors.includes(id) || l.by.has(id)) return true;
      if (!this.base.players().some((p) => p.id === id)) return true;
      l.by.add(id);
      for (const author of l.authors) {
        this.owed.set(author, (this.owed.get(author) ?? 0) + HALL_LAUGH_POINTS);
        this.laughs.set(author, (this.laughs.get(author) ?? 0) + 1);
      }
      this.refresh();
      return true;
    }
    return false;
  }
}
