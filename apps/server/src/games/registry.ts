import type { GameDefinition } from "./types.ts";
import { bluffGame } from "./bluff/BluffGame.ts";
import { duelGame } from "./duel/DuelGame.ts";
import { hockeyGame } from "./hockey/HockeyGame.ts";
import { quizGame } from "./quiz/QuizGame.ts";

export const GAME_DEFINITIONS: Record<string, GameDefinition> = {
  [bluffGame.info.id]: bluffGame,
  [duelGame.info.id]: duelGame,
  [hockeyGame.info.id]: hockeyGame,
  [quizGame.info.id]: quizGame,
};
