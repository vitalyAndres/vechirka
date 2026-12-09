import type { GameViews } from "./types";
import { BluffHost } from "./bluff/BluffHost";
import { BluffPlayer } from "./bluff/BluffPlayer";

export const GAME_VIEWS: Record<string, GameViews> = {
  bluff: { Host: BluffHost, Player: BluffPlayer },
};
