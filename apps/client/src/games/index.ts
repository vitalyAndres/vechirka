import type { GameViews } from "./types";
import { BluffHost } from "./bluff/BluffHost";
import { BluffPlayer } from "./bluff/BluffPlayer";
import { DuelHost } from "./duel/DuelHost";
import { DuelPlayer } from "./duel/DuelPlayer";
import { HockeyHost } from "./hockey/HockeyHost";
import { HockeyPlayer } from "./hockey/HockeyPlayer";
import { QuizHost } from "./quiz/QuizHost";
import { QuizPlayer } from "./quiz/QuizPlayer";
import { ChapaevHost } from "./chapaev/ChapaevHost";
import { ChapaevPlayer } from "./chapaev/ChapaevPlayer";
import { AliasHost } from "./alias/AliasHost";
import { AliasPlayer } from "./alias/AliasPlayer";
import { CloserHost } from "./closer/CloserHost";
import { CloserPlayer } from "./closer/CloserPlayer";
import { WisdomHost } from "./wisdom/WisdomHost";
import { WisdomPlayer } from "./wisdom/WisdomPlayer";
import { GolfHost } from "./golf/GolfHost";
import { GolfPlayer } from "./golf/GolfPlayer";
import { RapHost } from "./rap/RapHost";
import { RapPlayer } from "./rap/RapPlayer";
import { EmojiHost } from "./emoji/EmojiHost";
import { EmojiPlayer } from "./emoji/EmojiPlayer";
import { ManualHost } from "./manual/ManualHost";
import { ManualPlayer } from "./manual/ManualPlayer";
import { WordsHost } from "./words/WordsHost";
import { WordsPlayer } from "./words/WordsPlayer";
import { NightHost } from "./night/NightHost";
import { NightPlayer } from "./night/NightPlayer";
import { SeaHost } from "./sea/SeaHost";
import { SeaPlayer } from "./sea/SeaPlayer";
import { PowerpointerHost } from "./powerpointer/PowerpointerHost";
import { PowerpointerPlayer } from "./powerpointer/PowerpointerPlayer";
import { ShproterHost } from "./shproter/ShproterHost";
import { ShproterPlayer } from "./shproter/ShproterPlayer";
import { TelephoneHost } from "./telephone/TelephoneHost";
import { TelephonePlayer } from "./telephone/TelephonePlayer";
import { TanksHost } from "./tanks/TanksHost";
import { TanksPlayer } from "./tanks/TanksPlayer";
import { PinballHost } from "./pinball/PinballHost";
import { PinballPlayer } from "./pinball/PinballPlayer";
import { JunkHost } from "./junk/JunkHost";
import { JunkPlayer } from "./junk/JunkPlayer";

export const GAME_VIEWS: Record<string, GameViews> = {
  bluff: { Host: BluffHost, Player: BluffPlayer },
  duel: { Host: DuelHost, Player: DuelPlayer },
  hockey: { Host: HockeyHost, Player: HockeyPlayer },
  quiz: { Host: QuizHost, Player: QuizPlayer },
  chapaev: { Host: ChapaevHost, Player: ChapaevPlayer },
  alias: { Host: AliasHost, Player: AliasPlayer },
  closer: { Host: CloserHost, Player: CloserPlayer },
  wisdom: { Host: WisdomHost, Player: WisdomPlayer },
  golf: { Host: GolfHost, Player: GolfPlayer },
  rap: { Host: RapHost, Player: RapPlayer },
  emoji: { Host: EmojiHost, Player: EmojiPlayer },
  manual: { Host: ManualHost, Player: ManualPlayer },
  words: { Host: WordsHost, Player: WordsPlayer },
  night: { Host: NightHost, Player: NightPlayer },
  sea: { Host: SeaHost, Player: SeaPlayer },
  powerpointer: { Host: PowerpointerHost, Player: PowerpointerPlayer },
  shproter: { Host: ShproterHost, Player: ShproterPlayer },
  telephone: { Host: TelephoneHost, Player: TelephonePlayer },
  tanks: { Host: TanksHost, Player: TanksPlayer },
  pinball: { Host: PinballHost, Player: PinballPlayer },
  junk: { Host: JunkHost, Player: JunkPlayer },
};
