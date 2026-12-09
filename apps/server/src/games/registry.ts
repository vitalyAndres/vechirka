import type { GameDefinition } from "./types.ts";
import { bluffGame } from "./bluff/BluffGame.ts";
import { duelGame } from "./duel/DuelGame.ts";
import { hockeyGame } from "./hockey/HockeyGame.ts";
import { quizGame } from "./quiz/QuizGame.ts";
import { chapaevGame } from "./chapaev/ChapaevGame.ts";
import { aliasGame } from "./alias/AliasGame.ts";

export const GAME_DEFINITIONS: Record<string, GameDefinition> = {
  [bluffGame.info.id]: bluffGame,
  [duelGame.info.id]: duelGame,
  [hockeyGame.info.id]: hockeyGame,
  [quizGame.info.id]: quizGame,
  [chapaevGame.info.id]: chapaevGame,
  [aliasGame.info.id]: aliasGame,
};
