import { slobRank, slobSuit, type SlobCard, type SlobSuit } from "@vechirka/shared";
import type { SlobPlayer } from "./SlobGame.ts";

/** Куди класти: дрібноту — комусь (бажано тому, в кого й так багато), картинки — собі */
export function slobBotPut(card: SlobCard, to: SlobPlayer[], me: SlobPlayer, random: () => number): SlobPlayer {
  const own = to.includes(me);
  const others = to.filter((s) => s !== me);
  if (own && (!others.length || slobRank(card) >= 12 || random() < 0.12)) return me;
  return others.reduce((a, b) => (b.stack.length > a.stack.length ? b : a));
}

/** Ціна карти: козирі бережемо наостанок */
const cost = (c: SlobCard, trump: SlobSuit | null) => slobRank(c) + (trump !== null && slobSuit(c) === trump ? 20 : 0);

/** Чим ходити чи крити; null — забрати. random = () => 1 — без витівок: крити, щойно є чим */
export function slobBotMove(hand: SlobCard[], can: SlobCard[], top: SlobCard | null, trump: SlobSuit | null, random: () => number): SlobCard | null {
  if (!can.length) return null;
  const cheap = can.reduce((a, b) => (cost(b, trump) < cost(a, trump) ? b : a));
  if (top === null) return cheap;
  // Старший козир на дрібну карту шкода, поки рука ще повна; а сильну карту зі столу часом і взяти приємно
  const dear = cost(cheap, trump) >= 32 && hand.length > 4;
  const tasty = cost(top, trump) >= 26 && hand.length > 3;
  if ((dear && random() < 0.5) || (tasty && random() < 0.3)) return null;
  return cheap;
}
