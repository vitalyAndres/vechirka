/** Знімок стану кімнати (toJSON від серверного стану). */
export interface PlayerView {
  id: string;
  name: string;
  avatar: number;
  isVip: boolean;
  connected: boolean;
  score: number;
  joinedAt: number;
}

export interface PartyView {
  code: string;
  phase: "lobby" | "playing";
  selectedGame: string;
  /** JSON публічного стану гри */
  game: string;
  hostConnected: boolean;
  players: Record<string, PlayerView>;
}

export function sortedPlayers(state: PartyView): PlayerView[] {
  return Object.values(state.players).sort((a, b) => a.joinedAt - b.joinedAt);
}
