import { slobRank, slobSuit, type SlobCard, type SlobOffer, type SlobSuit } from "@vechirka/shared";
import type { SlobPlayer } from "./SlobGame.ts";

/** Що й кому віддати: дрібноту — тому, в кого й так багато; картинки лишаємо собі. null — нічого не віддавати */
export function slobBotGive(offers: SlobOffer[], seats: SlobPlayer[], random: () => number): { card: SlobCard; to: SlobPlayer } | null {
  for (const { card, to } of offers) {
    if (slobRank(card) >= 12 || random() < 0.12) continue;
    return { card, to: seats.filter((s) => to.includes(s.id)).reduce((a, b) => (b.stack.length > a.stack.length ? b : a)) };
  }
  return null;
}

/** Ціна карти: козирі бережемо наостанок */
const cost = (c: SlobCard, trump: SlobSuit | null) => slobRank(c) + (trump !== null && slobSuit(c) === trump ? 20 : 0);

/** Чим ходити чи крити; null — забрати. random = () => 1 — без витівок: крити, щойно є чим */
export function slobBotMove(hand: SlobCard[], can: SlobCard[], top: SlobCard | null, trump: SlobSuit | null, random: () => number): SlobCard | null {
  if (!can.length) return null;
  const cheap = can.reduce((a, b) => (cost(b, trump) < cost(a, trump) ? b : a));
  // Заходити щоразу найдешевшою — це ганяти по колу ту саму карту, яку ніхто не криє
  if (top === null) return random() < 0.4 ? can[Math.floor(random() * can.length)] : cheap;
  // Старший козир на дрібну карту шкода, поки рука ще повна; а сильну карту зі столу часом і взяти приємно
  const dear = cost(cheap, trump) >= 32 && hand.length > 4;
  const tasty = cost(top, trump) >= 26 && hand.length > 3;
  if ((dear && random() < 0.5) || (tasty && random() < 0.3)) return null;
  return cheap;
}
