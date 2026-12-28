import type { AlbPlan, GameInfo, HallBetOption } from "@vechirka/shared";

export interface GamePlayer {
  id: string;
  name: string;
  avatar: number;
  connected: boolean;
  /** Бот з лобі: ходить сам (через мізки в bots/ або вбудований ШІ гри) */
  bot?: boolean;
}

/** Що платформа надає грі. Гра не знає про Colyseus — це спрощує тести. */
export interface GameContext<Pub, Priv> {
  players(): GamePlayer[];
  /** Публічний стан: бачать ведучий і всі гравці */
  setPublic(view: Pub): void;
  /** Приватний стан: бачить лише цей гравець */
  setPrivate(playerId: string, view: Priv): void;
  addScore(playerId: string, points: number): void;
  /** Відкладений виклик; повертає функцію скасування */
  schedule(ms: number, fn: () => void): () => void;
  now(): number;
  random(): number;
  /**
   * Що в цій грі вже траплялось — і цього вечора, і раніше (див. seen.ts): від найдавнішого до найсвіжішого.
   * Додавати лише те, що гравці справді побачили. Ключ має пережити оновлення гри: id або сам текст, а не місце у списку.
   */
  usedContent: Set<string>;
  /** Повторюваний виклик (ігри реального часу); повертає функцію скасування */
  every(ms: number, fn: () => void): () => void;
  /** Часті дані лише для ведучого екрана (кадри фізики); не зберігаються в стані */
  stream(data: unknown): void;
  /** Схвалений контент гри з увімкнених наборів (з урахуванням «18+» кімнати) */
  content<T>(): { id: string; data: T }[];
  /** Чи ввімкнено режим 18+ (для вбудованого контенту ігор без бази) */
  adult?: boolean;
  /** Режим гри, обраний у лобі (id з GameInfo.modes); "" — у гри немає режимів */
  mode?: string;
}

/** Ставка залу: гра щоразу описує її заново зі свого стану, облік веде Hall */
export interface HallWager {
  /** Новий ключ — нова ставка */
  key: string;
  title: string;
  options: HallBetOption[];
  /** Хто може ставити */
  bettors: string[];
  points: number;
  open: boolean;
  timer?: { endsAt: number; duration: number } | null;
  /** Що справдилось (одне чи кілька); немає — ще невідомо */
  result?: string[] | null;
  /** Не показувати на ТВ і не казати, хто на що ставить */
  quiet?: boolean;
}

export interface GameInstance {
  start(): void;
  onAction(playerId: string, action: unknown): void;
  /** Дані від екрана ведучого: наприклад, що чує його мікрофон */
  onHost?(data: unknown): void;
  /** Гравець відключився або повернувся */
  onConnectionChange?(playerId: string): void;
  /**
   * Альбатрос хоче нашкодити: гра обирає пакість (і сама застосовує її через ALB_CONTACT_MS)
   * або повертає null, якщо зараз не час (тоді він спробує трохи згодом).
   */
  albatross?(): AlbPlan | null;
  /**
   * Ведучий натиснув «Пропустити», а в гри своя логіка (наприклад, годинник матчу замість таймера фази).
   * true — гра впоралась сама; false/немає — платформа перемотує до кінця таймера фази.
   */
  hostSkip?(): boolean;
  /** На що зал може поставити просто зараз (null — ні на що) */
  wager?(): HallWager | null;
  /** Гра ніколи не викликає setPrivate: тоді зал сам надсилає телефонам свої кнопки */
  publicOnly?: boolean;
  /** Хтось поставив: гра може не чекати таймера, коли поставили всі */
  onWager?(done: string[]): void;
  /** Що зараз може насмішити: бали за сміх отримають автори (і не можуть сміятися самі) */
  laughable?(): { key: string; authors: string[] } | null;
  dispose(): void;
}

export interface GameDefinition {
  info: GameInfo;
  /** Ключі всього, що гра може показати в цьому режимі (ті самі, що йдуть в usedContent): лобі рахує, скільки ще нового */
  library?(q: { mode: string; adult: boolean; stored: () => string[] }): string[];
  create(ctx: GameContext<any, any>): GameInstance;
}
