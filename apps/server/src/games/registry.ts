import type { GameDefinition } from "./types.ts";
import { bluffGame } from "./bluff/BluffGame.ts";
import { duelGame } from "./duel/DuelGame.ts";
import { hockeyGame } from "./hockey/HockeyGame.ts";
import { quizGame } from "./quiz/QuizGame.ts";
import { chapaevGame } from "./chapaev/ChapaevGame.ts";
import { aliasGame } from "./alias/AliasGame.ts";
import { closerGame } from "./closer/CloserGame.ts";
import { wisdomGame } from "./wisdom/WisdomGame.ts";
import { golfGame } from "./golf/GolfGame.ts";
import { rapGame } from "./rap/RapGame.ts";
import { emojiGame } from "./emoji/EmojiGame.ts";
import { manualGame } from "./manual/ManualGame.ts";
import { wordsGame } from "./words/WordsGame.ts";
import { wagonGame } from "./wagon/WagonGame.ts";
import { seaGame } from "./sea/SeaGame.ts";
import { powerpointerGame } from "./powerpointer/PowerpointerGame.ts";
import { telephoneGame } from "./telephone/TelephoneGame.ts";
import { tanksGame } from "./tanks/TanksGame.ts";
import { iceGame } from "./ice/IceGame.ts";
import { robotsGame } from "./robots/RobotsGame.ts";
import { tsytGame } from "./tsyt/TsytGame.ts";
import { kritGame } from "./krit/KritGame.ts";
import { memGame } from "./mem/MemGame.ts";
import { knifeGame } from "./knife/KnifeGame.ts";
import { singGame } from "./sing/SingGame.ts";
import { tourGame } from "./tour/TourGame.ts";
import { clawGame } from "./claw/ClawGame.ts";
import { pinballGame } from "./pinball/PinballGame.ts";
import { hooksGame } from "./hooks/HooksGame.ts";
import { wheelGame } from "./wheel/WheelGame.ts";
import { taleGame } from "./tale/TaleGame.ts";
import { adGame } from "./ad/AdGame.ts";
import { whoamiGame } from "./whoami/WhoamiGame.ts";
import { danetkiGame } from "./danetki/DanetkiGame.ts";
import { citiesGame } from "./cities/CitiesGame.ts";
import { slobGame } from "./slob/SlobGame.ts";
import { jarsGame } from "./jars/JarsGame.ts";
import { curseGame } from "./curse/CurseGame.ts";
import { noiseGame } from "./noise/NoiseGame.ts";
import { reviewGame } from "./review/ReviewGame.ts";
import { lototronGame } from "./lototron/LototronGame.ts";
import { toteGame } from "./tote/ToteGame.ts";
import { gradusGame } from "./gradus/GradusGame.ts";
import { plutGame } from "./plut/PlutGame.ts";
import { moveGame } from "./move/MoveGame.ts";
import { smsGame } from "./sms/SmsGame.ts";
import { crossGame } from "./cross/CrossGame.ts";
import { pieGame } from "./pie/PieGame.ts";
import { golemGame } from "./golem/GolemGame.ts";
import { blurryGame } from "./blurry/BlurryGame.ts";
import { mafiaGame } from "./mafia/MafiaGame.ts";
import { reverseGame } from "./reverse/ReverseGame.ts";
import { eyeGame } from "./eye/EyeGame.ts";
import { whereGame } from "./where/WhereGame.ts";

export const GAME_DEFINITIONS: Record<string, GameDefinition> = {
  [bluffGame.info.id]: bluffGame,
  [duelGame.info.id]: duelGame,
  [hockeyGame.info.id]: hockeyGame,
  [quizGame.info.id]: quizGame,
  [chapaevGame.info.id]: chapaevGame,
  [aliasGame.info.id]: aliasGame,
  [closerGame.info.id]: closerGame,
  [wisdomGame.info.id]: wisdomGame,
  [golfGame.info.id]: golfGame,
  [rapGame.info.id]: rapGame,
  [emojiGame.info.id]: emojiGame,
  [manualGame.info.id]: manualGame,
  [wordsGame.info.id]: wordsGame,
  [wagonGame.info.id]: wagonGame,
  [seaGame.info.id]: seaGame,
  [powerpointerGame.info.id]: powerpointerGame,
  [telephoneGame.info.id]: telephoneGame,
  [tanksGame.info.id]: tanksGame,
  [iceGame.info.id]: iceGame,
  [robotsGame.info.id]: robotsGame,
  [slobGame.info.id]: slobGame,
  [jarsGame.info.id]: jarsGame,
  [smsGame.info.id]: smsGame,
  [curseGame.info.id]: curseGame,
  [noiseGame.info.id]: noiseGame,
  [reviewGame.info.id]: reviewGame,
  [lototronGame.info.id]: lototronGame,
  [toteGame.info.id]: toteGame,
  [gradusGame.info.id]: gradusGame,
  [plutGame.info.id]: plutGame,
  [moveGame.info.id]: moveGame,
  [clawGame.info.id]: clawGame,
  [tsytGame.info.id]: tsytGame,
  [kritGame.info.id]: kritGame,
  [memGame.info.id]: memGame,
  [singGame.info.id]: singGame,
  [knifeGame.info.id]: knifeGame,
  [tourGame.info.id]: tourGame,
  [pinballGame.info.id]: pinballGame,
  [hooksGame.info.id]: hooksGame,
  [wheelGame.info.id]: wheelGame,
  [taleGame.info.id]: taleGame,
  [adGame.info.id]: adGame,
  [whoamiGame.info.id]: whoamiGame,
  [danetkiGame.info.id]: danetkiGame,
  [citiesGame.info.id]: citiesGame,
  [crossGame.info.id]: crossGame,
  [pieGame.info.id]: pieGame,
  [whereGame.info.id]: whereGame,
  [blurryGame.info.id]: blurryGame,
  [mafiaGame.info.id]: mafiaGame,
  [reverseGame.info.id]: reverseGame,
  [eyeGame.info.id]: eyeGame,
  [golemGame.info.id]: golemGame,
};
