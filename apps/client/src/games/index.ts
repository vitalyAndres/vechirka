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
import { WagonHost } from "./wagon/WagonHost";
import { WagonPlayer } from "./wagon/WagonPlayer";
import { SeaHost } from "./sea/SeaHost";
import { SeaPlayer } from "./sea/SeaPlayer";
import { PowerpointerHost } from "./powerpointer/PowerpointerHost";
import { PowerpointerPlayer } from "./powerpointer/PowerpointerPlayer";
import { TelephoneHost } from "./telephone/TelephoneHost";
import { TelephonePlayer } from "./telephone/TelephonePlayer";
import { RobotsHost } from "./robots/RobotsHost";
import { RobotsPlayer } from "./robots/RobotsPlayer";
import { SlobHost } from "./slob/SlobHost";
import { SlobPlayer } from "./slob/SlobPlayer";
import { JarsHost } from "./jars/JarsHost";
import { JarsPlayer } from "./jars/JarsPlayer";
import { CurseHost } from "./curse/CurseHost";
import { CursePlayer } from "./curse/CursePlayer";
import { NoiseHost } from "./noise/NoiseHost";
import { NoisePlayer } from "./noise/NoisePlayer";
import { ReviewHost } from "./review/ReviewHost";
import { ReviewPlayer } from "./review/ReviewPlayer";
import { LototronHost } from "./lototron/LototronHost";
import { LototronPlayer } from "./lototron/LototronPlayer";
import { ToteHost } from "./tote/ToteHost";
import { TotePlayer } from "./tote/TotePlayer";
import { GradusHost } from "./gradus/GradusHost";
import { GradusPlayer } from "./gradus/GradusPlayer";
import { PlutHost } from "./plut/PlutHost";
import { PlutPlayer } from "./plut/PlutPlayer";
import { MoveHost } from "./move/MoveHost";
import { MovePlayer } from "./move/MovePlayer";
import { SmsHost } from "./sms/SmsHost";
import { SmsPlayer } from "./sms/SmsPlayer";
import { IceHost } from "./ice/IceHost";
import { IcePlayer } from "./ice/IcePlayer";
import { ClawHost } from "./claw/ClawHost";
import { ClawPlayer } from "./claw/ClawPlayer";
import { TsytHost } from "./tsyt/TsytHost";
import { TsytPlayer } from "./tsyt/TsytPlayer";
import { KritHost } from "./krit/KritHost";
import { KnifeHost } from "./knife/KnifeHost";
import { KnifePlayer } from "./knife/KnifePlayer";
import { SingHost } from "./sing/SingHost";
import { SingPlayer } from "./sing/SingPlayer";
import { MemHost } from "./mem/MemHost";
import { MemPlayer } from "./mem/MemPlayer";
import { TourHost } from "./tour/TourHost";
import { TourPlayer } from "./tour/TourPlayer";
import { KritPlayer } from "./krit/KritPlayer";
import { BlurryHost } from "./blurry/BlurryHost";
import { BlurryPlayer } from "./blurry/BlurryPlayer";
import { CitiesHost } from "./cities/CitiesHost";
import { CitiesPlayer } from "./cities/CitiesPlayer";
import { CrossHost } from "./cross/CrossHost";
import { CrossPlayer } from "./cross/CrossPlayer";
import { DanetkiHost } from "./danetki/DanetkiHost";
import { DanetkiPlayer } from "./danetki/DanetkiPlayer";
import { MafiaHost } from "./mafia/MafiaHost";
import { MafiaPlayer } from "./mafia/MafiaPlayer";
import { ReverseHost } from "./reverse/ReverseHost";
import { ReversePlayer } from "./reverse/ReversePlayer";
import { EyeHost } from "./eye/EyeHost";
import { EyePlayer } from "./eye/EyePlayer";
import { GolemHost } from "./golem/GolemHost";
import { GolemPlayer } from "./golem/GolemPlayer";
import { WhereHost } from "./where/WhereHost";
import { WherePlayer } from "./where/WherePlayer";
import { TanksHost } from "./tanks/TanksHost";
import { TanksPlayer } from "./tanks/TanksPlayer";
import { PinballHost } from "./pinball/PinballHost";
import { PinballPlayer } from "./pinball/PinballPlayer";
import { HooksHost } from "./hooks/HooksHost";
import { HooksPlayer } from "./hooks/HooksPlayer";
import { WheelHost } from "./wheel/WheelHost";
import { WheelPlayer } from "./wheel/WheelPlayer";
import { TaleHost } from "./tale/TaleHost";
import { TalePlayer } from "./tale/TalePlayer";
import { AdHost } from "./ad/AdHost";
import { AdPlayer } from "./ad/AdPlayer";
import { WhoamiHost } from "./whoami/WhoamiHost";
import { WhoamiPlayer } from "./whoami/WhoamiPlayer";
import { PieHost } from "./pie/PieHost";
import { PiePlayer } from "./pie/PiePlayer";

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
  wagon: { Host: WagonHost, Player: WagonPlayer },
  sea: { Host: SeaHost, Player: SeaPlayer },
  powerpointer: { Host: PowerpointerHost, Player: PowerpointerPlayer },
  telephone: { Host: TelephoneHost, Player: TelephonePlayer },
  robots: { Host: RobotsHost, Player: RobotsPlayer },
  slob: { Host: SlobHost, Player: SlobPlayer },
  jars: { Host: JarsHost, Player: JarsPlayer },
  curse: { Host: CurseHost, Player: CursePlayer },
  noise: { Host: NoiseHost, Player: NoisePlayer },
  review: { Host: ReviewHost, Player: ReviewPlayer },
  lototron: { Host: LototronHost, Player: LototronPlayer },
  tote: { Host: ToteHost, Player: TotePlayer },
  gradus: { Host: GradusHost, Player: GradusPlayer },
  plut: { Host: PlutHost, Player: PlutPlayer },
  move: { Host: MoveHost, Player: MovePlayer },
  sms: { Host: SmsHost, Player: SmsPlayer },
  ice: { Host: IceHost, Player: IcePlayer },
  claw: { Host: ClawHost, Player: ClawPlayer },
  tsyt: { Host: TsytHost, Player: TsytPlayer },
  krit: { Host: KritHost, Player: KritPlayer },
  mem: { Host: MemHost, Player: MemPlayer },
  sing: { Host: SingHost, Player: SingPlayer },
  knife: { Host: KnifeHost, Player: KnifePlayer },
  tour: { Host: TourHost, Player: TourPlayer },
  where: { Host: WhereHost, Player: WherePlayer },
  blurry: { Host: BlurryHost, Player: BlurryPlayer },
  cities: { Host: CitiesHost, Player: CitiesPlayer },
  cross: { Host: CrossHost, Player: CrossPlayer },
  danetki: { Host: DanetkiHost, Player: DanetkiPlayer },
  mafia: { Host: MafiaHost, Player: MafiaPlayer },
  reverse: { Host: ReverseHost, Player: ReversePlayer },
  eye: { Host: EyeHost, Player: EyePlayer },
  golem: { Host: GolemHost, Player: GolemPlayer },
  tanks: { Host: TanksHost, Player: TanksPlayer },
  pinball: { Host: PinballHost, Player: PinballPlayer },
  hooks: { Host: HooksHost, Player: HooksPlayer },
  wheel: { Host: WheelHost, Player: WheelPlayer },
  tale: { Host: TaleHost, Player: TalePlayer },
  ad: { Host: AdHost, Player: AdPlayer },
  whoami: { Host: WhoamiHost, Player: WhoamiPlayer },
  pie: { Host: PieHost, Player: PiePlayer },
};
