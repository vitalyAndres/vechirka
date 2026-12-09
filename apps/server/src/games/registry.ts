import type { GameDefinition } from "./types.ts";
import { bluffGame } from "./bluff/BluffGame.ts";

export const GAME_DEFINITIONS: Record<string, GameDefinition> = {
  [bluffGame.info.id]: bluffGame,
};
