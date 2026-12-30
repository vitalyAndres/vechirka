/**
 * Пояснення: екрани, на яких ведучий розповідає правила. Гра не йде далі, доки він не договорить,
 * а гравці можуть пропустити пояснення з телефонів.
 */

/** Пояснення до цілої гри */
const INTRO = new Set(["intro"]);
/** Коротка картка перед раундом: умова, фішка, замовлення */
const ROUND = new Set(["roundIntro", "holeIntro", "matchIntro", "turnIntro", "yardIntro", "twist", "card", "brief", "enter"]);

export type ExplainKind = "intro" | "round";

export function explainKind(game: string, phase: string | undefined): ExplainKind | null {
  if (!phase) return null;
  if (INTRO.has(phase)) return "intro";
  // У морському бою подія — це нова умова раунду; в інших іграх "event" — наслідок ходу.
  // Нічну переписку, прокляття й відгуки ведучий зачитує вголос, і гра чекає, доки він дочитає
  if (ROUND.has(phase) || (game === "sea" && phase === "event") || ((game === "sms" || game === "review") && phase === "read") || (game === "curse" && (phase === "fight" || phase === "echo")) || (game === "tsyt" && phase === "prep") || (game === "krit" && phase === "roles")) return "round";
  return null;
}

/** Стан кнопки «Пропустити» (JSON у PartyState.explain; "" — пропускати нічого) */
export interface ExplainView {
  kind: ExplainKind;
  /** Час екрана вийшов, гра чекає лише на ведучого */
  held: boolean;
}

/** Що ведучий ще має сказати: 0 — нічого, 1 — лише жарт наостанок, 2 — саме пояснення */
export type VoiceLevel = 0 | 1 | 2;
