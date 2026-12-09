import type { GameViews } from "./types";
import { BluffHost } from "./bluff/BluffHost";
import { BluffPlayer } from "./bluff/BluffPlayer";
import { DuelHost } from "./duel/DuelHost";
import { DuelPlayer } from "./duel/DuelPlayer";
import { HockeyHost } from "./hockey/HockeyHost";
import { HockeyPlayer } from "./hockey/HockeyPlayer";

export const GAME_VIEWS: Record<string, GameViews> = {
  bluff: { Host: BluffHost, Player: BluffPlayer },
  duel: { Host: DuelHost, Player: DuelPlayer },
  hockey: { Host: HockeyHost, Player: HockeyPlayer },
};
