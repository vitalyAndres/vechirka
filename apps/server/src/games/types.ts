import type { AlbPlan, GameInfo } from "@vechirka/shared";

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
  /** Ідентифікатори контенту, що вже траплявся в цій кімнаті (щоб не повторюватися) */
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

export interface GameInstance {
  start(): void;
  onAction(playerId: string, action: unknown): void;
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
  dispose(): void;
}

export interface GameDefinition {
  info: GameInfo;
  create(ctx: GameContext<any, any>): GameInstance;
}
