import type { GameDefinition } from "./types.ts";
import { bluffGame } from "./bluff/BluffGame.ts";
import { duelGame } from "./duel/DuelGame.ts";

export const GAME_DEFINITIONS: Record<string, GameDefinition> = {
  [bluffGame.info.id]: bluffGame,
  [duelGame.info.id]: duelGame,
};
