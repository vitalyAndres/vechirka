/**
 * Паперові фігурки, що виростають на сцені за словами гравців («Склади казку», «Абсурдна інструкція»).
 * Кожна намальована в квадраті 100×100, стоїть на y = 98 і дивиться праворуч або прямо.
 */
import type { ReactNode } from "react";

export const CUT_INK = "#2a1a12";

/** who — людина чи звір, thing — річ, sky — висить угорі, place — велике позаду */
export type CutKind = "who" | "thing" | "sky" | "place";

export interface Cut {
  id: string;
  kind: CutKind;
  art: ReactNode;
  re: RegExp;
}

const SKIN = "#f3cfa4";

/** Людина анфас: сукня або кафтан, голова, решту домальовує шапка */
const Man = ({ coat, hair, face, top, front, legs = "#3d3a4a", skin = SKIN, arms = true }: { coat: string; hair?: string; face?: ReactNode; top?: ReactNode; front?: ReactNode; legs?: string; skin?: string; arms?: boolean }) => (
  <>
    <path d="M40 80V97H34M60 80V97H66" fill="none" strokeWidth="9" />
    <path d="M40 80V97H34M60 80V97H66" fill="none" stroke={legs} strokeWidth="4" />
    {arms && <path d="M36 58L22 74M64 58L78 74" fill="none" strokeWidth="11" />}
    {arms && <path d="M36 58L22 74M64 58L78 74" fill="none" stroke={coat} strokeWidth="5" />}
    <path d="M36 54Q50 46 64 54L68 86H32Z" fill={coat} />
    {front}
    <circle cx="50" cy="34" r="17" fill={skin} />
    {hair && <path d="M32 36Q30 14 50 15 70 14 68 36 64 24 50 24 36 24 32 36Z" fill={hair} />}
    <path d="M44 34v3M56 34v3" strokeWidth="4" />
    {face ?? <path d="M44 43q6 5 12 0" fill="none" strokeWidth="2.6" />}
    {top}
  </>
);
const Lady = ({ dress, hair = "#7a4a22", top, front, skin = SKIN }: { dress: string; hair?: string; top?: ReactNode; front?: ReactNode; skin?: string }) => (
  <>
    <path d="M40 58L22 72M60 58L78 72" fill="none" strokeWidth="10" />
    <path d="M40 58L22 72M60 58L78 72" fill="none" stroke={skin} strokeWidth="4.5" />
    <path d="M33 34Q30 12 50 13 70 12 67 34L70 56H30Z" fill={hair} />
    <path d="M40 54Q50 48 60 54L62 66 76 97H24L38 66Z" fill={dress} />
    {front}
    <circle cx="50" cy="34" r="15.5" fill={skin} />
    <path d="M34 34Q36 18 50 19 64 18 66 34 58 24 50 24 42 24 34 34Z" fill={hair} />
    <path d="M44 34v3M56 34v3" strokeWidth="4" />
    <path d="M45 42q5 4 10 0" fill="none" stroke="#c0392b" strokeWidth="3" />
    {top}
  </>
);
const CROWN = <path d="M35 21L32 4 42 11 50 1 58 11 68 4 65 21Z" fill="#ffc72e" />;

/** Звір сидить анфас: форма вух і морди робить з нього кота, пса чи ведмедя */
const Beast = ({ fur, belly = "#fff3dc", ears, face, extra, tail }: { fur: string; belly?: string; ears: ReactNode; face: ReactNode; extra?: ReactNode; tail?: ReactNode }) => (
  <>
    {tail}
    <path d="M28 98Q24 58 50 56 76 58 72 98Z" fill={fur} />
    <path d="M39 98Q38 72 50 71 62 72 61 98Z" fill={belly} />
    {ears}
    <ellipse cx="50" cy="40" rx="25" ry="21" fill={fur} />
    <path d="M40 36v4M60 36v4" strokeWidth="4.5" />
    {face}
    {extra}
  </>
);
const NOSE = <path d="M45 45h10l-5 6zM50 51v3q-6 5-10 1M50 54q6 5 10 1" fill={CUT_INK} strokeWidth="2.6" />;
const muzzle = (fill: string, nose = CUT_INK) => (
  <>
    <ellipse cx="50" cy="49" rx="13" ry="9" fill={fill} />
    <ellipse cx="50" cy="45" rx="5" ry="3.5" fill={nose} />
    <path d="M50 49v4" strokeWidth="2.6" />
  </>
);

const wheel = (x: number, y: number, r = 9) => (
  <>
    <circle cx={x} cy={y} r={r} fill="#4a4553" />
    <circle cx={x} cy={y} r={r / 3} fill="#e8e0cf" strokeWidth="2" />
  </>
);

const ART: [id: string, kind: CutKind, stems: string, art: ReactNode][] = [
  // ---------- Люди ----------
  ["grandpa", "who", "дід|діда|діду|дідус|старий|пенсіонер|дядьк", <Man coat="#7c9a5e" face={<path d="M33 38Q34 62 50 64 66 62 67 38 60 45 50 42 40 45 33 38Z" fill="#fff" />} top={<path d="M30 25Q50 14 70 25L66 12Q50 2 34 12Z" fill="#a97b48" />} />],
  ["witch", "who", "відьм|чаклун|ворожк|яга|яги|ягу|ягою", <Lady dress="#4b3a72" hair="#5d8a4a" top={<path d="M22 24Q50 14 78 24L60 16 56-1 42 14Z" fill="#33264f" />} />],
  ["granny", "who", "баб(?:а|и|і|у|о|ою|ка|ку|ця|цю|ці|усі|уся|усю|усею|ин)(?![\\p{L}])|бабус|бабц|параск|тещ|свекр", <Lady dress="#c8453a" hair="#e9e4da" top={<><path d="M32 40Q28 12 50 11 72 12 68 40 64 22 50 21 36 22 32 40Z" fill="#e9a92c" /><path d="M42 51L50 47 58 51 50 58Z" fill="#e9a92c" /></>} front={<path d="M42 68H58L62 97H38Z" fill="#fff6e4" />} />],
  ["bride", "who", "наречен|весілл|одруж|шлюб|молода", <Lady dress="#fffaf2" top={<><path d="M34 24Q50 8 66 24L82 92 64 52 66 28Q50 18 34 28L36 52 18 92Z" fill="#fff" fillOpacity="0.75" /><path d="M38 20q12-9 24 0" fill="none" stroke="#f08aa6" strokeWidth="5" /></>} front={<g><circle cx="50" cy="66" r="7" fill="#f08aa6" /><circle cx="43" cy="70" r="5" fill="#ffd65a" /><circle cx="57" cy="70" r="5" fill="#e8553c" /></g>} />],
  ["princess", "who", "принцес|царівн|королев|цариц|попелюшк|русалк|білосніжк", <Lady dress="#f08aa6" hair="#f2c14e" top={<g transform="translate(20 6) scale(.6 .55)">{CROWN}</g>} />],
  ["king", "who", "цар(?!ств|івн|иц)|корол(?!ев|ів)|принц(?!ес)|маркіз|князь|князя", <Man coat="#b8322f" hair="#8a5a2a" face={<path d="M36 40Q40 56 50 57 60 56 64 40 56 45 50 42 44 45 36 40Z" fill="#8a5a2a" />} top={<g transform="translate(9 3) scale(.82)">{CROWN}</g>} front={<path d="M44 50H56V86H44Z" fill="#fff6e4" />} />],
  ["cossack", "who", "козак|козац|гетьман|богатир|кум(?:а|у|ом|ові|и|ів)?(?![\\p{L}])", <Man coat="#fffaf0" legs="#2f5fb3" face={<path d="M50 42Q40 42 36 54M50 42Q60 42 64 54" fill="none" strokeWidth="6" />} top={<path d="M50 18Q62 2 74 16 78 26 72 32" fill="none" strokeWidth="6" />} front={<><path d="M33 72H67L68 82H32Z" fill="#d8362a" /><path d="M46 52L50 62 54 52" fill="#d8362a" /></>} />],
  ["knight", "who", "лицар|кольчуг|обладун|кощі", <Man coat="#a9b4bf" legs="#8d99a5" skin="#c6d0d9" face={<path d="M36 32H64V38H36Z" fill={CUT_INK} />} top={<path d="M50 17Q46 0 62 2 56 8 56 18Z" fill="#d8362a" />} />],
  ["clown", "who", "клоун|цирк|скомор|блазн", <Man coat="#f2b632" hair="#e8553c" face={<><circle cx="50" cy="39" r="5" fill="#e8402f" /><path d="M40 45q10 8 20 0" fill="none" stroke="#e8402f" strokeWidth="4" /></>} front={<><circle cx="50" cy="62" r="4" fill="#3c8fd0" /><circle cx="50" cy="75" r="4" fill="#3c8fd0" /></>} />],
  ["doctor", "who", "лікар|доктор|медсест|хірург|стоматолог|дантист|швидк[аоу]|температур", <Man coat="#fff" top={<path d="M34 23Q50 14 66 23V10Q50 2 34 10ZM50 8v9M45.500 12.500h9" fill="#fff" stroke={CUT_INK} />} front={<path d="M47 60h6v6h6v6h-6v6h-6v-6h-6v-6h6z" fill="#e8402f" strokeWidth="2.500" />} />],
  ["cop", "who", "поліц|варт(?:а|у|ов)|слідч|охорон|в.язниц|тюрм|арешт|генерал|армі", <Man coat="#2f4f8f" top={<><path d="M32 24Q50 16 68 24L72 10Q50-2 28 10Z" fill="#2f4f8f" /><path d="M32 24Q50 17 68 24L66 28Q50 22 34 28Z" fill={CUT_INK} /><circle cx="50" cy="12" r="4" fill="#ffc72e" strokeWidth="2.500" /></>} />],
  ["boss", "who", "податков|начальник|директор|нотаріус|адвокат|інспектор|бухгалтер|чиновник|мер(?:а|у|ом)?(?![\\p{L}])|президент|банк|староста|юрист|нарад", <Man coat="#4a4f5c" hair="#3a2a20" face={<><circle cx="43" cy="36" r="6" fill="#fff" fillOpacity=".6" strokeWidth="2.500" /><circle cx="57" cy="36" r="6" fill="#fff" fillOpacity=".6" strokeWidth="2.500" /><path d="M45 46h10" strokeWidth="2.600" /></>} front={<><path d="M43 50L50 60 57 50Z" fill="#fff" /><path d="M47 60H53L55 78 50 83 45 78Z" fill="#d8362a" strokeWidth="2.500" /></>} />],
  ["alien", "who", "інопланет|прибул(?:ець|ьц)|марсіан", <Man coat="#8d99a5" skin="#8fd067" face={<><ellipse cx="42" cy="35" rx="6" ry="8" fill={CUT_INK} transform="rotate(-18 42 35)" /><ellipse cx="58" cy="35" rx="6" ry="8" fill={CUT_INK} transform="rotate(18 58 35)" /></>} top={<path d="M42 18L36 4M58 18L64 4" fill="none" />} />],
  ["astronaut", "who", "космонавт|астронавт|космос|космічн|скафандр", <Man coat="#eef1f4" legs="#d3dae0" skin="#9fd3ea" top={<><circle cx="50" cy="34" r="20" fill="none" stroke={CUT_INK} strokeWidth="10" /><circle cx="50" cy="34" r="20" fill="none" stroke="#eef1f4" strokeWidth="5" /></>} front={<path d="M42 62H58V74H42Z" fill="#e8553c" />} />],
  ["robot", "who", "робот(?![аиіую](?![\\p{L}]))|андроїд|термінатор", <><path d="M40 82V97M60 82V97M30 60L18 76M70 60L82 76" fill="none" strokeWidth="8" /><rect x="30" y="52" width="40" height="32" rx="4" fill="#9fb4c0" /><rect x="28" y="16" width="44" height="32" rx="6" fill="#c3d2da" /><path d="M50 16V6" /><circle cx="50" cy="5" r="4" fill="#e8402f" /><circle cx="41" cy="30" r="5" fill="#ffd65a" /><circle cx="59" cy="30" r="5" fill="#ffd65a" /><path d="M40 41H60M44 38v6M50 38v6M56 38v6" strokeWidth="2.400" /><path d="M38 62H62M38 70H54" strokeWidth="3" /></>],
  ["baby", "who", "дитин|дітей|діти|дітк|немовл|малюк|хлопч|дівчинк", <><path d="M30 97Q26 66 50 64 74 66 70 97Z" fill="#bfe0f2" /><circle cx="50" cy="42" r="24" fill={SKIN} /><path d="M50 18q-8-10 2-14 8 0 4 7" fill="none" /><path d="M41 40v3M59 40v3" strokeWidth="4.500" /><circle cx="50" cy="52" r="5" fill="#f08aa6" /></>],
  ["neighbor", "who", "сусід|сантехнік|майстер|майстр|ремонт|лісник|водій", <Man coat="#fff" hair="#5a4130" legs="#4a7fb5" front={<path d="M38 60H62V86H34L38 60ZM40 60L38 51M60 60L62 51" fill="#4a7fb5" />} top={<path d="M31 24Q50 8 69 24H82L76 19Q68 4 50 5 32 6 31 24Z" fill="#e8553c" />} />],
  ["dancer", "who", "танц(?:ю|ів|і|ем)|танець|стриптиз|дискотек|гоп[ао]к", <><path d="M46 78L30 97M54 78L74 90L70 98" fill="none" strokeWidth="9" /><path d="M38 54L20 34M62 54L84 38" fill="none" strokeWidth="10" /><path d="M38 54L20 34M62 54L84 38" fill="none" stroke={SKIN} strokeWidth="4.500" /><path d="M38 52Q50 46 62 52L66 82H34Z" fill="#e94f8a" /><circle cx="52" cy="32" r="16" fill={SKIN} /><path d="M36 32Q36 14 54 15 70 16 68 32 60 22 36 32Z" fill="#5a2a6e" /><path d="M46 32v3M59 32v3" strokeWidth="4" /><path d="M46 40q7 7 13 0Z" fill="#fff" strokeWidth="2.500" /></>],

  // ---------- Звірі ----------
  ["cat", "who", "кіт(?![\\p{L}])|кот(?:а|у|ом|и|ів|ик|ів)(?![\\p{L}])|котик|кицьк|кішк|кошен|мурч|нявк", <Beast fur="#f0923a" ears={<path d="M28 34L26 10 44 21M72 34L74 10 56 21" fill="#f0923a" />} face={<>{NOSE}<path d="M20 42l14 3M20 52l14-3M80 42l-14 3M80 52l-14-3" fill="none" strokeWidth="2.200" /></>} tail={<><path d="M70 92Q94 92 90 68" fill="none" strokeWidth="13" /><path d="M70 92Q94 92 90 68" fill="none" stroke="#f0923a" strokeWidth="6.500" /></>} extra={<path d="M42 22v7M50 20v8M58 22v7" strokeWidth="4" stroke="#b85f17" />} />],
  ["dog", "who", "пес(?![\\p{L}])|пса|псу|псом|собак|собач|цуцен|сірко|гавк|бульдог", <Beast fur="#c98f55" ears={<path d="M30 26Q10 24 14 52 24 58 32 40ZM70 26Q90 24 86 52 76 58 68 40Z" fill="#8a5a33" />} face={<>{muzzle("#fff3dc")}<path d="M46 57q4 12 9 0z" fill="#f08aa6" strokeWidth="2.500" /></>} tail={<><path d="M70 86Q88 82 90 66" fill="none" strokeWidth="12" /><path d="M70 86Q88 82 90 66" fill="none" stroke="#c98f55" strokeWidth="5.500" /></>} />],
  ["wolf", "who", "вовк|вовч|вовки", <Beast fur="#8d95a3" ears={<path d="M28 34L24 6 46 21M72 34L76 6 54 21" fill="#8d95a3" />} face={<><path d="M34 44L50 60 66 44 50 40Z" fill="#dfe3ea" /><path d="M44 44h12l-6 6z" fill={CUT_INK} /><path d="M42 53l3 6 3-4M58 53l-3 6-3-4" fill="#fff" strokeWidth="2" /></>} />],
  ["fox", "who", "лис(?![\\p{L}])|лиса|лисиц|лисичк|лиси", <Beast fur="#ea6a2a" ears={<path d="M28 34L24 6 46 21M72 34L76 6 54 21" fill="#ea6a2a" />} face={<><path d="M27 42Q40 44 50 60 60 44 73 42 70 60 50 61 30 60 27 42Z" fill="#fff" /><circle cx="50" cy="56" r="4" fill={CUT_INK} /></>} tail={<path d="M68 96Q100 92 90 56 72 70 70 88Z" fill="#ea6a2a" />} />],
  ["bear", "who", "ведмід|ведмед|ведмеж|барліг|барлог", <Beast fur="#8a5a33" belly="#c99a64" ears={<><circle cx="30" cy="22" r="9" fill="#8a5a33" /><circle cx="70" cy="22" r="9" fill="#8a5a33" /></>} face={muzzle("#d9b07c")} />],
  ["mouse", "who", "миш(?:а|і|ей|ка|ку|ки|ею|ам)|хом.як|щур|пацюк", <Beast fur="#b9b3bd" ears={<><circle cx="26" cy="22" r="14" fill="#f3b7c2" /><circle cx="74" cy="22" r="14" fill="#f3b7c2" /></>} face={<><circle cx="50" cy="48" r="5" fill="#f08aa6" /><path d="M50 53v4M22 48l14 0M78 48l-14 0" strokeWidth="2.400" /></>} tail={<path d="M70 94Q98 98 92 70" fill="none" strokeWidth="4" />} />],
  ["pig", "who", "свин|порос|кабан|льох|хрюк", <Beast fur="#f3a7b5" belly="#fbd3da" ears={<path d="M30 26L22 8 46 19M70 26L78 8 54 19" fill="#ec8a9d" />} face={<><ellipse cx="50" cy="49" rx="12" ry="8" fill="#ec8a9d" /><path d="M46 47v4M54 47v4" strokeWidth="4" /></>} />],
  ["cow", "who", "коров|бик(?:а|и|у|ом)?(?![\\p{L}])|теля|молок|сметан", <Beast fur="#fffaf0" ears={<><path d="M30 24Q16 20 16 6 28 8 38 20M70 24Q84 20 84 6 72 8 62 20" fill="#e8d6a8" /><path d="M28 32L10 34 24 42M72 32L90 34 76 42" fill="#fffaf0" /></>} face={<><path d="M60 22Q74 24 74 40 62 44 57 32Z" fill="#4a3a33" /><ellipse cx="50" cy="51" rx="15" ry="9" fill="#f3b7a8" /><path d="M44 50v3M56 50v3" strokeWidth="4" /></>} />],
  ["goat", "who", "коз(?:а|и|у|і|ою|ел|л|ен)|цап(?:а|и)?(?![\\p{L}])|баран|вівц|осел|осл", <Beast fur="#e9e2d2" ears={<><path d="M38 22Q30 4 16 4 20 14 32 26M62 22Q70 4 84 4 80 14 68 26" fill="#a58a64" /><path d="M28 34L10 38 26 44M72 34L90 38 74 44" fill="#e9e2d2" /></>} face={<>{muzzle("#fff")}<path d="M44 58L50 76 56 58Z" fill="#fff" /></>} />],
  ["hippo", "who", "бегемот|гіпопотам|слон", <Beast fur="#9a86b8" belly="#c4b3dc" ears={<><circle cx="32" cy="20" r="6" fill="#9a86b8" /><circle cx="68" cy="20" r="6" fill="#9a86b8" /></>} face={<><path d="M24 50Q24 38 50 40 76 38 76 50 76 66 50 66 24 66 24 50Z" fill="#b7a5d2" /><path d="M40 47v2M60 47v2" strokeWidth="5" /><path d="M36 57q14 6 28 0" fill="none" /><path d="M42 59v5h5v-4M58 59v5h-5v-4" fill="#fff" strokeWidth="2" /></>} />],
  ["rabbit", "who", "заєць|зайц|зайч|крол(?:я|і|ик)", <Beast fur="#e6dfd6" ears={<path d="M36 26Q24-2 36-1 46 2 46 22M64 26Q76-2 64-1 54 2 54 22" fill="#f3b7c2" />} face={<>{muzzle("#fff", "#f08aa6")}<path d="M46 56h8v7h-8z" fill="#fff" strokeWidth="2" /></>} />],
  ["frog", "who", "жаб(?:а|и|у|і|ою|к)|жабеня|болот", <><path d="M20 97Q8 70 28 66L72 66Q92 70 80 97Z" fill="#6fb04a" /><path d="M34 97Q36 78 50 78 64 78 66 97Z" fill="#d6ec9c" /><path d="M16 50Q18 30 50 30 82 30 84 50 82 72 50 72 18 72 16 50Z" fill="#6fb04a" /><circle cx="30" cy="28" r="12" fill="#fff" /><circle cx="70" cy="28" r="12" fill="#fff" /><circle cx="32" cy="29" r="4.500" fill={CUT_INK} /><circle cx="68" cy="29" r="4.500" fill={CUT_INK} /><path d="M26 52Q50 68 74 52" fill="none" /></>],
  ["goose", "who", "гус(?:ак|и|ей|ка|ку|ці|яч)|лебед|качк|кач(?:ур|ен)", <><path d="M44 84V97H54M58 84V97H68" fill="none" stroke="#f08a24" strokeWidth="5" /><path d="M62 30Q60 48 72 58 84 74 62 86 34 92 12 70 6 60 16 60 30 68 44 58 50 50 46 28 46 10 60 10 72 12 72 24Z" fill="#fffdf6" /><path d="M71 20L90 26 70 32Z" fill="#f08a24" /><circle cx="61" cy="21" r="3" fill={CUT_INK} /><path d="M26 68Q42 80 60 70" fill="none" /></>],
  ["hen", "who", "курк|куряч|кури(?![\\p{L}])|курей|курочк|курча|курятин|пів(?:ень|ня|ні)(?![\\p{L}])|яйц|яєц", <><path d="M44 84V97H54M58 84V97H68" fill="none" stroke="#f08a24" strokeWidth="5" /><path d="M58 24Q56 40 72 46 86 60 74 76 56 92 32 82 10 68 14 42 26 44 32 54 44 50 42 28Z" fill="#d9813a" /><path d="M42 16Q40 4 48 8 50-2 56 6 64 0 62 14Z" fill="#e8402f" /><circle cx="54" cy="24" r="13" fill="#d9813a" /><path d="M66 21L80 26 66 30Z" fill="#ffc72e" /><path d="M62 32q6 8 0 11-6-3 0-11z" fill="#e8402f" /><circle cx="56" cy="22" r="2.800" fill={CUT_INK} /><path d="M36 62Q48 76 62 62" fill="none" /></>],
  ["fish", "thing", "риб(?:а|и|у|і|ою|к|ал|ин)|щук|короп|оселед|карас|акул", <><path d="M8 56L28 70 8 86Q16 70 8 56Z" fill="#e8a02c" /><path d="M20 71Q40 44 68 50 90 56 94 72 88 88 66 92 40 94 20 71Z" fill="#f7bd3f" /><path d="M46 52L60 38 68 51" fill="#e8a02c" /><circle cx="78" cy="66" r="6" fill="#fff" /><circle cx="79" cy="66" r="2.500" fill={CUT_INK} /><path d="M66 56Q58 72 66 87M52 62q6 8 0 18M40 66q5 6 0 12M94 74l-10 3" fill="none" strokeWidth="2.800" /></>],
  ["hedgehog", "who", "їжа(?:к|ч)|їжак", <><path d="M8 90L14 78 4 72 18 66 12 52 28 52 28 36 42 44 52 30 60 46 76 40 72 58 84 90Z" fill="#7a5a44" /><path d="M56 92Q54 62 72 62 88 66 97 82 98 92 88 92Z" fill="#f0d2a8" /><circle cx="78" cy="75" r="3" fill={CUT_INK} /><circle cx="95" cy="82" r="4" fill={CUT_INK} /><path d="M20 97H34M64 97H80" strokeWidth="6" /></>],
  ["cactus", "thing", "кактус|колюч", <><path d="M38 78V26Q38 12 50 12 62 12 62 26V78Z" fill="#5a9e4b" /><path d="M38 58H28Q18 58 18 48V38Q18 32 23 32 28 32 28 38V46H38ZM62 50H70V34Q70 28 75 28 81 28 81 34V50Q81 62 70 62H62Z" fill="#5a9e4b" /><path d="M46 24V32M54 38V46M46 52V60M54 66V72" strokeWidth="3" /><path d="M28 76H72L66 97H34Z" fill="#d0703a" /></>],
  ["dryer", "thing", "фен(?:а|у|ом)?(?![\\p{L}])|зачіск", <><path d="M52 56L66 54 70 94H52Z" fill="#b8344e" /><path d="M40 26Q78 16 86 40 82 62 40 58Z" fill="#e8607a" /><path d="M40 24V60L24 54V30Z" fill="#4a4553" /><circle cx="68" cy="41" r="7" fill="#fff" /><path d="M6 32H16M2 42H16M6 52H16" strokeWidth="3" /></>],
  ["brush", "thing", "щітк|зуби|зубів|зубами|чистит", <><path d="M44 40H56V97H44Z" fill="#3c8fd0" /><path d="M40 10H58V42H40Z" fill="#3c8fd0" /><path d="M22 12H40V38H22Z" fill="#fff" /><path d="M22 20H40M22 29H40" strokeWidth="3" /></>],
  ["balloon", "sky", "кульк|повітрян", <><path d="M50 66Q42 80 52 97" fill="none" strokeWidth="3" /><path d="M50 60Q24 48 24 28 26 4 50 4 74 4 76 28 76 48 50 60Z" fill="#e0452f" /><path d="M44 68L50 58 56 68Z" fill="#e0452f" /><path d="M36 26Q36 16 45 14" fill="none" stroke="#fff" strokeWidth="4" /></>],
  ["candle", "thing", "свічк|свічечк", <><path d="M36 44H64V94H36Z" fill="#fff6dc" /><path d="M50 44V34" strokeWidth="3" /><path d="M50 6Q64 22 58 32 50 40 42 32 36 22 50 6Z" fill="#ffb52e" /><path d="M36 54Q42 72 46 54 50 46 64 50" fill="none" strokeWidth="3" /><path d="M22 92H78V98H22Z" fill="#c99a3b" /></>],
  ["scissors", "thing", "ножиц|стриж|постриг|голін|голит|вус(?:а|ів)|бород", <><path d="M30 66L70 8 74 14 42 72ZM70 66L30 8 26 14 58 72Z" fill="#cfd8dc" /><circle cx="30" cy="80" r="13" fill="none" strokeWidth="13" /><circle cx="30" cy="80" r="13" fill="none" stroke="#d8362a" strokeWidth="6" /><circle cx="70" cy="80" r="13" fill="none" strokeWidth="13" /><circle cx="70" cy="80" r="13" fill="none" stroke="#d8362a" strokeWidth="6" /></>],
  ["rod", "thing", "рибол|рибал|вудк|вудоч", <><path d="M8 96L70 8" strokeWidth="8" /><path d="M8 96L70 8" stroke="#c98b4a" strokeWidth="3.500" /><path d="M70 8Q90 30 84 66" fill="none" strokeWidth="3" /><path d="M66 78Q78 64 92 78L100 70V88L92 82Q78 94 66 78Z" fill="#6aa6c9" /><circle cx="74" cy="77" r="2.500" fill={CUT_INK} /></>],
  ["scarecrow", "who", "опудал|страшил", <><path d="M50 40V98M12 50H88" strokeWidth="8" /><path d="M50 40V98M12 50H88" stroke="#a8743c" strokeWidth="3.500" /><path d="M26 42H74V58H64V80H36V58H26Z" fill="#c2452f" /><path d="M44 62H56V74H44Z" fill="#ffc72e" /><circle cx="50" cy="28" r="14" fill="#f3d79a" /><path d="M24 20H76L62 14 58 2H42L38 14Z" fill="#8a6a3a" /><path d="M43 26l5 5M48 26l-5 5M54 26l5 5M59 26l-5 5M44 36H56" strokeWidth="2.500" /></>],
  ["swing", "place", "гойдал", <><path d="M8 97L24 8H76L92 97" fill="none" strokeWidth="8" /><path d="M8 97L24 8H76L92 97" fill="none" stroke="#c98b4a" strokeWidth="3.500" /><path d="M38 10V66M62 10V66" strokeWidth="3" /><path d="M30 66H70V74H30Z" fill="#d8362a" /></>],
  ["tie", "thing", "краватк|костюм(?![\\p{L}])|офіс", <><path d="M38 6H62L58 24H42Z" fill="#2f5fa8" /><path d="M42 24H58L70 78 50 97 30 78Z" fill="#3c78c8" /><path d="M39 40L62 48M36 56L66 66M33 72L58 82" stroke="#ffc72e" strokeWidth="4" /></>],
  ["horse", "who", "кінь|кон(?:я|ю|і|ем|ей)(?![\\p{L}])|кобил|верхи|поні", <><path d="M24 70V97M36 72V97M60 72V97M70 70V97" fill="none" strokeWidth="9" /><path d="M14 78Q4 60 20 54" fill="none" strokeWidth="7" /><path d="M18 56Q40 46 58 54L68 22 74 12 78 22 94 38Q96 48 86 48L78 44 76 66Q72 78 40 76 18 76 18 56Z" fill="#b5733c" /><path d="M68 20Q56 24 54 52L62 52Q62 34 72 24Z" fill="#5a3218" /><circle cx="80" cy="32" r="2.800" fill={CUT_INK} /></>],
  ["unicorn", "who", "єдиноріг|єдинорог|веселк|райдуг", <><path d="M24 70V97M36 72V97M60 72V97M70 70V97" fill="none" strokeWidth="9" /><path d="M14 80Q2 60 20 54" fill="none" stroke="#f08aa6" strokeWidth="8" /><path d="M18 56Q40 46 58 54L68 22 74 14 78 22 94 38Q96 48 86 48L78 44 76 66Q72 78 40 76 18 76 18 56Z" fill="#fffaf5" /><path d="M75 16L90-3 82 22Z" fill="#ffc72e" /><path d="M68 18Q54 24 52 52L62 52Q62 34 72 24Z" fill="#b48be0" /><circle cx="80" cy="32" r="2.800" fill={CUT_INK} /></>],
  ["dragon", "who", "дракон|змі(?:й|я|ю|єм|ї)(?![\\p{L}])|динозавр|ящір|ящер", <><path d="M30 60Q6 40 10 14 26 22 34 36 38 20 50 18 48 40 50 56Z" fill="#e8a02c" /><path d="M20 97Q4 96 6 80 20 90 30 78 34 58 56 58L58 34Q58 16 78 18L96 28Q98 40 84 40L74 42 76 70Q78 92 62 97Z" fill="#5da04c" /><path d="M74 46Q64 70 68 94" fill="none" stroke="#cfe59a" strokeWidth="6" /><path d="M66 18L60 6 74 17M58 34L48 32 57 44" fill="#5da04c" /><circle cx="76" cy="27" r="3" fill={CUT_INK} /><path d="M94 40q8 4 4 14 -8-2-10-13" fill="#f0602c" /></>],
  ["croc", "who", "крокодил|алігатор", <><path d="M24 84V96H34M62 84V96H72" fill="none" strokeWidth="7" /><path d="M2 90Q14 62 34 62H60Q62 50 72 52L74 60 98 66V74L62 78 98 80V86Q80 92 56 88L30 88Q14 88 2 90Z" fill="#5f9a4a" /><path d="M66 78l4-5 4 5 4-5 4 5 4-5 4 5 4-5" fill="#fff" strokeWidth="2.200" /><circle cx="68" cy="58" r="3" fill={CUT_INK} /><path d="M28 62l4-7 5 7 5-7 5 7 5-7 4 7" fill="#3f7a35" strokeWidth="2.800" /></>],
  ["penguin", "who", "пінгвін|антарктид", <><path d="M36 92L28 97H46M64 92L72 97H54" fill="#f08a24" /><path d="M26 60L12 78M74 60L88 78" strokeWidth="9" /><path d="M24 88Q18 20 50 14 82 20 76 88 62 96 50 95 38 96 24 88Z" fill="#33394a" /><path d="M33 86Q28 46 42 36 50 42 58 36 72 46 67 86 50 94 33 86Z" fill="#fff" /><path d="M43 32v4M57 32v4" stroke="#fff" strokeWidth="5" /><path d="M43 41H57L50 51Z" fill="#f08a24" /></>],
  ["bird", "sky", "сорок(?:а|и|у)(?![\\p{L}])|птах|пташ|голуб|ворон|дят(?:ел|л)|папуг|сов(?:а|у|и)(?![\\p{L}])", <><path d="M8 52L30 50Q40 28 62 34L74 30Q86 32 86 44 82 64 56 68 34 70 8 52Z" fill="#3c8fd0" /><path d="M36 50Q30 20 52 8 62 30 62 50Z" fill="#7dbce8" /><path d="M85 38L98 44 84 48Z" fill="#ffc72e" /><circle cx="76" cy="40" r="3" fill={CUT_INK} /></>],
  ["bug", "sky", "комар|мух(?:а|и|у|ою)(?![\\p{L}])|муха|бджол|жук|тарган|метелик", <><ellipse cx="36" cy="30" rx="14" ry="22" fill="#e3f1fa" transform="rotate(-28 36 30)" /><ellipse cx="64" cy="30" rx="14" ry="22" fill="#e3f1fa" transform="rotate(28 64 30)" /><ellipse cx="50" cy="62" rx="16" ry="24" fill="#ffc72e" /><path d="M35 58H65M35 70H65" strokeWidth="6" /><circle cx="50" cy="38" r="11" fill="#5a4636" /><path d="M46 36v2M54 36v2" stroke="#fff" strokeWidth="4" /></>],

  // ---------- Їжа ----------
  ["pot", "thing", "борщ|каструл|казан|горщик|суп(?:у|ом)?(?![\\p{L}])|каш(?:а|у|і|ею)(?![\\p{L}])|вари(?:ти|ть|в|ш)|юшк|компот|окріп|кип.ят|зілл", <><path d="M14 58H86L80 92Q78 97 70 97H30Q22 97 20 92Z" fill="#c8cfd6" /><path d="M14 62H6V72H18M86 62H94V72H82" fill="none" /><ellipse cx="50" cy="58" rx="37" ry="9" fill="#c0312b" /><path d="M38 57q6-5 12 0M54 59q5-4 9 0" stroke="#fff" fill="none" /><path d="M36 44q-6-8 0-15t0-15M56 44q-6-8 0-15t0-15" fill="none" stroke="#8a7a6a" /></>],
  ["dumpling", "thing", "варени|пельмен|тіст(?:о|а)(?![\\p{L}])|млин(?:ец|ці)|пиріж", <><path d="M4 76H96L84 95H16Z" fill="#3c8fd0" /><path d="M14 76Q18 52 42 54 60 58 60 76Z" fill="#fff6dc" /><path d="M42 74Q50 44 72 50 90 58 88 76Z" fill="#fff6dc" /><path d="M18 64l7 5M28 57l4 8M40 55l0 8M60 53l3 8M74 52l-3 9M84 62l-8 6" fill="none" strokeWidth="2.600" /></>],
  ["salo", "thing", "сал(?:о|а|ом)(?![\\p{L}])|ковбас|шинк|м.яс|котлет|шашлик|холодець|холодц", <><path d="M8 62L70 50 92 62V80L30 94 8 80Z" fill="#fff3ec" /><path d="M8 62L70 50 92 62 30 76Z" fill="#f7d5c9" /><path d="M30 76V94M8 70L30 84 92 70" fill="none" stroke="#e88a86" strokeWidth="5" /><path d="M8 62L70 50 92 62V80L30 94 8 80ZM30 76V94M30 76L92 62M30 76L8 62" fill="none" /></>],
  ["cake", "thing", "торт|тістечк|день народж|десерт|печив|булк|пиріг|пирог", <><path d="M10 64H90V94Q50 101 10 94Z" fill="#f3a7b5" /><path d="M10 64Q50 52 90 64 90 76 82 76 76 68 70 76 60 84 54 74 46 82 38 74 30 82 24 74 12 78 10 64Z" fill="#fffaf0" /><path d="M30 60V40M50 58V36M70 60V40" strokeWidth="7" stroke="#3c8fd0" /><path d="M30 38q-6-8 0-16 6 8 0 16zM50 34q-6-8 0-16 6 8 0 16zM70 38q-6-8 0-16 6 8 0 16z" fill="#ffc72e" /></>],
  ["bottle", "thing", "пляшк|горілк|самогон|вин(?:о|а|ом)(?![\\p{L}])|текіл|шампанськ|коньяк|пив(?:о|а|ом)(?![\\p{L}])|випи|напи(?:вс|лис|ти)|п.ян|похміл|бодун|чарк|тост|алкогол|розсіл|мінібар", <><path d="M34 12H50V34Q62 42 62 56V97H22V56Q22 42 34 34Z" fill="#6fae7a" /><path d="M22 60H62V82H22Z" fill="#fff6dc" /><path d="M30 68H54M30 75H48" strokeWidth="2.600" /><path d="M33 4H51V14H33Z" fill="#d8362a" /><path d="M72 70H92L88 92H76Z" fill="#dff0f7" /><path d="M75 80H90" /></>],
  ["jar", "thing", "майонез|варенн|банк(?:а|у|ою) |кетчуп|гірчиц|мед(?:у|ом)?(?![\\p{L}])|соус|крем|мастил|лубрикант", <><path d="M28 28H72V36Q82 42 82 54V90Q82 97 74 97H26Q18 97 18 90V54Q18 42 28 36Z" fill="#fff6d2" /><path d="M24 12H76V28H24Z" fill="#3c8fd0" /><path d="M18 54H82V80H18Z" fill="#ffc72e" /><path d="M34 60q16 14 32 0M34 74h32" fill="none" /></>],
  ["cucumber", "thing", "огір(?:ок|к)|кабач|банан", <><path d="M8 84Q4 70 18 66 56 66 74 30 82 18 92 26 98 36 90 50 66 94 22 96 10 96 8 84Z" fill="#6fae4a" /><path d="M24 80l4 3M42 76l4 3M58 62l4 3M72 48l4 3M46 88l3 2M66 74l3 2" stroke="#d6ec9c" strokeWidth="5" /></>],
  ["pumpkin", "thing", "гарбуз|кавун|диня|дині|ріпк|ріпу|буряк|помідор", <><path d="M50 40Q46 26 56 18" fill="none" strokeWidth="9" stroke="#4f7a35" /><path d="M10 68Q10 40 36 42 50 34 64 42 90 40 90 68 90 97 62 95 50 99 38 95 10 97 10 68Z" fill="#ef8a2c" /><path d="M36 42Q24 68 38 95M64 42Q76 68 62 95M50 40V97" fill="none" stroke="#b85f17" /></>],
  ["onion", "thing", "цибул|часник|картопл|бульб|гриб|печериц", <><path d="M50 44Q40 24 44 6M50 44Q56 26 62 10M50 44Q48 24 54 4" fill="none" stroke="#5f9a4a" strokeWidth="5" /><path d="M50 36Q90 54 82 80 74 97 50 97 26 97 18 80 10 54 50 36Z" fill="#d99a44" /><path d="M50 38Q34 66 44 96M50 38Q66 66 56 96" fill="none" strokeWidth="2.600" /></>],
  ["corn", "thing", "кукурудз|попкорн|морк(?:ва|ви|ву)", <><path d="M50 6Q70 20 66 62 60 86 50 88 40 86 34 62 30 20 50 6Z" fill="#ffc72e" /><path d="M42 20V80M50 10V86M58 20V80M35 34H65M34 48H66M36 62H64" fill="none" strokeWidth="2.200" stroke="#b57a10" /><path d="M50 97Q20 84 26 50 44 66 50 97 56 66 74 50 80 84 50 97Z" fill="#6fae4a" /></>],
  ["pizza", "thing", "піц(?:а|у|и|ою|і)(?![\\p{L}])|бутерброд|канапк|шаурм", <><path d="M8 40Q50 14 92 40L50 97Z" fill="#ffd25a" /><path d="M6 42Q50 10 94 42L88 50Q50 24 12 50Z" fill="#c9823c" /><circle cx="42" cy="52" r="7" fill="#d8362a" /><circle cx="62" cy="54" r="7" fill="#d8362a" /><circle cx="51" cy="74" r="6" fill="#d8362a" /></>],
  ["tea", "thing", "чай(?:у|ку|ок|ник|ем)?(?![\\p{L}])|кав(?:а|у|и|ою)(?![\\p{L}])|самовар|чашк|кружк|кальян", <><path d="M34 90H66L72 97H28Z" fill="#c78a2c" /><path d="M26 40H74Q84 64 66 88H34Q16 64 26 40Z" fill="#f0b43c" /><path d="M34 40Q36 26 50 26 64 26 66 40Z" fill="#f0b43c" /><path d="M50 26V14" /><circle cx="50" cy="11" r="5" fill="#d8362a" /><path d="M22 50Q8 52 12 66M78 50Q92 52 88 66M50 72V82M50 76H62" fill="none" strokeWidth="5" /><path d="M34 50Q32 62 38 74" stroke="#fff6dc" fill="none" /></>],

  // ---------- Речі ----------
  ["phone", "thing", "телефон|смартфон|дзвон|подзвон|селфі|інтернет|вайфай|соцмереж|тіндер|блог|повідомл|нюдс|фото|зум(?:і|у)?(?![\\p{L}])|чат(?:і|у)?(?![\\p{L}])|навігатор|сайт", <><rect x="26" y="8" width="48" height="89" rx="9" fill="#3b4252" /><rect x="32" y="18" width="36" height="64" fill="#8fd3ea" /><path d="M38 30H56V40H46L40 46V40H38ZM62 50H44V60H54L60 66V60H62Z" fill="#fff" strokeWidth="2.400" /><circle cx="50" cy="89" r="3.500" fill="#fff" strokeWidth="2" /></>],
  ["tv", "thing", "телевіз|серіал|пульт|екран|новин(?:и|ах|ам)|комп.ютер|ноутбук", <><path d="M36 24L22 4M58 24L74 2M26 88L20 97M74 88L80 97" fill="none" /><rect x="8" y="24" width="84" height="64" rx="8" fill="#a56f3e" /><rect x="16" y="32" width="54" height="48" rx="8" fill="#9fd3ea" /><path d="M16 66Q36 50 70 70V80H20Z" fill="#6fae4a" strokeWidth="2.600" /><circle cx="81" cy="42" r="5" fill="#ffc72e" /><path d="M76 58H86M76 66H86M76 74H86" strokeWidth="2.600" /></>],
  ["fridge", "thing", "холодильник|морозил", <><rect x="22" y="6" width="56" height="89" rx="6" fill="#dff0f2" /><path d="M22 36H78M30 16V28M30 44V64" fill="none" strokeWidth="4" /><path d="M54 48H70V60H54Z" fill="#ffd65a" strokeWidth="2.600" /><circle cx="66" cy="18" r="4" fill="#e8553c" strokeWidth="2.400" /><path d="M28 95V98M72 95V98" strokeWidth="6" /></>],
  ["stove", "thing", "мікрохвил|духовк|піч(?:чю)?(?![\\p{L}])|печі|плит(?:а|у|і)(?![\\p{L}])|батаре|сковор|смаж", <><rect x="8" y="34" width="84" height="58" rx="5" fill="#d3dae0" /><rect x="16" y="43" width="50" height="40" rx="4" fill="#4a4553" /><path d="M24 76Q30 58 41 66 52 52 58 76Z" fill="#f0923a" strokeWidth="2.600" /><path d="M74 46H85M74 54H85" /><circle cx="79" cy="70" r="6" fill="#e8553c" /><path d="M20 92V97M80 92V97" strokeWidth="6" /></>],
  ["vacuum", "thing", "пилосос|прибира|прання|пральн|швабр|вентилят", <><path d="M60 62Q50 18 28 24 12 30 20 82" fill="none" strokeWidth="9" /><path d="M60 62Q50 18 28 24 12 30 20 82" fill="none" stroke="#8d99a5" strokeWidth="3.500" /><path d="M6 82H34L38 95H2Z" fill="#8d99a5" /><path d="M46 88Q46 58 70 58 96 58 96 88Z" fill="#d8362a" /><circle cx="78" cy="74" r="6" fill="#ffc72e" />{wheel(56, 89, 8)}{wheel(86, 89, 8)}</>],
  ["sofa", "thing", "диван|кріс(?:ло|ла|лі)|ліжк|постіл|постел|спати|заспа|засну|проспа|снить|сон(?:у|ом)?(?![\\p{L}])|камасутр|матрац", <><path d="M14 40Q14 30 26 30H74Q86 30 86 40V66H14Z" fill="#5a8f8a" /><path d="M4 56Q4 46 14 46 22 46 22 56V70H78V56Q78 46 86 46 96 46 96 56V90H4Z" fill="#6faea8" /><path d="M50 32V68M22 78H78M14 90V97M86 90V97" fill="none" /></>],
  ["stool", "thing", "табурет|стілець|стільц|стіл(?![\\p{L}])|стол(?:і|у|ом|а)(?![\\p{L}])", <><path d="M24 48L14 97M76 48L86 97M40 48L38 97M60 48L62 97" fill="none" strokeWidth="7" /><path d="M20 78H80" fill="none" strokeWidth="5" /><path d="M10 38H90V50H10Z" fill="#c98f55" /></>],
  ["toilet", "thing", "туалет|унітаз|вбиральн|вантуз|какат|пісят|срат", <><path d="M58 8H84V50H58Z" fill="#fff" /><path d="M64 18H74" /><path d="M16 50H84V58Q80 74 64 76L68 97H34L38 76Q18 74 16 50Z" fill="#fff" /><path d="M12 42H62V51H12Z" fill="#dfe6ea" /></>],
  ["pants", "thing", "штан|труси|трусик|джинс|шорт", <><path d="M22 10H78L86 97H58L50 42 42 97H14Z" fill="#4a7fb5" /><path d="M22 10H78L79 22H21Z" fill="#a56f3e" /><path d="M50 22V42M30 22Q32 36 20 38M70 22Q68 36 80 38" fill="none" strokeWidth="2.800" /><rect x="45" y="11" width="10" height="10" fill="#ffc72e" strokeWidth="2.400" /></>],
  ["sock", "thing", "шкарпет|панчох|колгот", <><path d="M34 6H66V56L86 74Q94 88 80 95 66 98 54 90L34 72Z" fill="#f3f0e4" /><path d="M34 6H66V18H34ZM34 28H66V38H34Z" fill="#d8362a" /><path d="M72 95Q68 78 84 73 94 88 80 95Z" fill="#d8362a" /></>],
  ["boot", "thing", "чоб(?:іт|от)|черевик|взутт|туфл|тап(?:ок|к|оч)|капц|кросівк", <><path d="M30 8H64V52Q70 62 88 66 98 72 96 86H30Z" fill="#8a4a2a" /><path d="M28 86H97V95H60V91H50V97H28Z" fill="#4a3a33" /><path d="M30 20H64" /><path d="M52 36H64M52 46H64" stroke="#ffc72e" /></>],
  ["shirt", "thing", "светр|сорочк|футболк|пальт|шуб|одяг|халат|сукн|пеньюар|роздяг|рушник|ковдр", <><path d="M34 12Q50 24 66 12L94 34 82 52 74 46V95H26V46L18 52 6 34Z" fill="#c8453a" /><path d="M26 58H74V72H26Z" fill="#fff6e4" strokeWidth="2.600" /><path d="M30 65l6-5 6 10 6-10 6 10 6-10 6 10 5-6" fill="none" stroke="#2f6d70" /></>],
  ["hat", "thing", "шапк|капелюх|чепч|шолом|перук", <><path d="M4 74Q50 96 96 74 92 62 76 62L70 26Q50 14 30 26L24 62Q8 62 4 74Z" fill="#4a4f5c" /><path d="M25 58Q50 70 75 58L74 48Q50 58 26 48Z" fill="#d8362a" /></>],
  ["sword", "thing", "меч(?:а|ем|і)?(?![\\p{L}])|шабл|шпаг|ніж(?![\\p{L}])|нож(?:а|ем|і)(?![\\p{L}])|сокир|бійк|битв|війн|голк", <><path d="M44 62L42 14 50 1 58 14 56 62Z" fill="#dfe6ea" /><path d="M50 12V60" strokeWidth="2.600" /><path d="M26 60H74V70H26Z" fill="#ffc72e" /><path d="M45 70H55V88H45Z" fill="#8a4a2a" /><circle cx="50" cy="92" r="6" fill="#d8362a" /></>],
  ["crown", "thing", "корон|трон|влад", <><path d="M10 88L4 32 28 54 50 16 72 54 96 32 90 88Z" fill="#ffc72e" /><path d="M10 88H90V97H10Z" fill="#e8a02c" /><circle cx="50" cy="70" r="7" fill="#d8362a" /><circle cx="26" cy="74" r="5" fill="#3c8fd0" /><circle cx="74" cy="74" r="5" fill="#3c8fd0" /></>],
  ["heart", "sky", "кохан|кохат|закоха|любов|любит|серц|поціл|ціл(?:у|ув)|романтич|побачен|обійм|секс|засос|трах", <path d="M50 92Q6 58 10 32 16 10 36 12 46 14 50 28 54 14 64 12 84 10 90 32 94 58 50 92Z" fill="#e8405a" />],
  ["ring", "thing", "кільц|каблуч|персн|перстен|обручк|діамант", <><circle cx="50" cy="66" r="29" fill="none" strokeWidth="15" /><circle cx="50" cy="66" r="29" fill="none" stroke="#ffc72e" strokeWidth="8" /><path d="M34 12H66L76 24 50 46 24 24Z" fill="#9fe0f2" /><path d="M24 24H76M42 24L50 46 58 24" fill="none" strokeWidth="2.600" /></>],
  ["money", "thing", "грош|грив(?:ня|ні|ень)|золот|багат|скарб|мільйон|борг|зарплат|кредит|іпотек|пенсі|копійк|монет|купюр|долар|скарбничк", <><path d="M36 30Q26 16 34 8L42 14 50 6 58 14 66 8Q74 16 64 30Z" fill="#c98f55" /><path d="M36 30H64Q92 52 90 80 88 97 50 97 12 97 10 80 8 52 36 30Z" fill="#c98f55" /><path d="M34 32H66" stroke="#d8362a" strokeWidth="6" /><path d="M58 54Q42 48 42 58 42 64 58 68 58 80 42 76M36 62H64M36 70H64" fill="none" strokeWidth="4" /></>],
  ["doc", "thing", "документ|квитанц|декларац|паспорт|заповіт|договір|договор|лист(?:а|і|ом)?(?![\\p{L}])|заяв|папер|папір|рахун|інструкці|квит(?:ок|к)|довідк|іспит|лотере", <><path d="M18 4H66L84 22V97H18Z" fill="#fffdf5" /><path d="M66 4V22H84" fill="#dcd3bd" /><path d="M28 34H72M28 46H72M28 58H60" strokeWidth="3" /><circle cx="64" cy="78" r="12" fill="none" stroke="#d8362a" strokeWidth="4.500" /><path d="M58 78l5 5 8-9" fill="none" stroke="#d8362a" strokeWidth="4" /></>],
  ["book", "thing", "книг|книжк|бібліотек|читат|підручник|казк", <><path d="M50 26Q30 14 6 20V84Q30 78 50 92 70 78 94 84V20Q70 14 50 26Z" fill="#fffdf5" /><path d="M50 26V92" /><path d="M16 34Q30 32 40 38M16 48Q30 46 40 52M16 62Q30 60 40 66M84 34Q70 32 60 38M84 48Q70 46 60 52" fill="none" strokeWidth="2.800" /></>],
  ["key", "thing", "ключ|замок(?![\\p{L}])|замкн", <><path d="M38 50H94V62H88V74H78V62H70V70H62V62H38Z" fill="#ffc72e" /><circle cx="26" cy="56" r="21" fill="#ffc72e" /><circle cx="22" cy="56" r="7" fill="#fff6dc" /></>],
  ["cuffs", "thing", "наручник|кайдан|ланцюг", <><path d="M38 58q12-10 24 0" fill="none" strokeWidth="6" /><circle cx="24" cy="70" r="18" fill="none" strokeWidth="13" /><circle cx="24" cy="70" r="18" fill="none" stroke="#f08aa6" strokeWidth="7" /><circle cx="76" cy="70" r="18" fill="none" strokeWidth="13" /><circle cx="76" cy="70" r="18" fill="none" stroke="#f08aa6" strokeWidth="7" /></>],
  ["chest", "thing", "скрин(?:я|і|ю|ьк)|шаф|комод|сейф", <><path d="M8 52Q8 26 28 26H72Q92 26 92 52Z" fill="#a56f3e" /><path d="M8 52H92V95H8Z" fill="#c0834b" /><path d="M24 28V95M76 28V95" stroke="#ffc72e" strokeWidth="6" /><rect x="40" y="46" width="20" height="20" fill="#ffc72e" /><path d="M50 54V60" strokeWidth="4.500" /></>],
  ["case", "thing", "валіз|чемодан|рюкзак|відпуст|канікул|сумк", <><path d="M36 28V12H64V28" fill="none" strokeWidth="6" /><rect x="8" y="28" width="84" height="66" rx="8" fill="#b5622f" /><path d="M24 28V94M76 28V94" stroke="#7a3d18" strokeWidth="6" /><path d="M36 48H62V64H36Z" fill="#ffd65a" transform="rotate(-8 49 56)" /></>],
  ["umbrella", "thing", "парасол|дощ|зонт", <><path d="M50 50V88Q50 97 41 96 34 94 34 87" fill="none" strokeWidth="5" /><path d="M4 54Q8 12 50 10 92 12 96 54 88 46 80 54 72 46 65 54 58 46 50 54 42 46 35 54 28 46 20 54 12 46 4 54Z" fill="#d8362a" /><path d="M35 54Q36 26 50 10 64 26 65 54" fill="none" strokeWidth="2.600" /></>],
  ["accordion", "thing", "гармош|баян|акордеон|балалай|гітар|бандур|музик|музичн|оркестр|скрипк", <><path d="M4 34H26V90H4ZM74 34H96V90H74Z" fill="#c8453a" /><path d="M26 38L34 34V90L26 86ZM42 38L34 34V90L42 86ZM42 38L50 34V90L42 86ZM58 38L50 34V90L58 86ZM58 38L66 34V90L58 86ZM74 38L66 34V90L74 86Z" fill="#fff6e4" strokeWidth="2.600" /><circle cx="12" cy="46" r="2.500" /><circle cx="12" cy="58" r="2.500" /><circle cx="12" cy="70" r="2.500" /><path d="M82 44H90M82 54H90M82 64H90M82 74H90" stroke="#fff" /></>],
  ["mic", "thing", "мікрофон|караоке|співа|пісн|концерт|талант|тамад", <><path d="M44 52L56 52 60 97H40Z" fill="#4a4f5c" /><circle cx="50" cy="30" r="24" fill="#c3ccd4" /><path d="M28 22L64 52M36 11L72 40M72 22L36 52M64 10L28 40" fill="none" strokeWidth="2.400" /><path d="M30 50H70V58H30Z" fill="#ffc72e" /></>],
  ["shovel", "thing", "лопат|копа(?:є|ти|ли|в)|город(?:і|у|ом)?(?![\\p{L}])|закопа", <><path d="M46 14H54V60H46Z" fill="#c98f55" /><path d="M34 6H66V16H34Z" fill="#c98f55" /><path d="M28 56H72V74Q70 90 50 98 30 90 28 74Z" fill="#a9b4bf" /><path d="M50 60V84" /></>],
  ["ladle", "thing", "ополоник|ложк|друшляк|дуршлаг|виделк|посуд", <><path d="M58 56L78 6Q86 0 90 8" fill="none" strokeWidth="10" /><path d="M58 56L78 6Q86 0 90 8" fill="none" stroke="#c3ccd4" strokeWidth="4.500" /><path d="M10 56H70Q68 92 40 94 12 92 10 56Z" fill="#c3ccd4" /><path d="M26 68h.1M40 68h.1M54 68h.1M33 80h.1M47 80h.1" strokeWidth="6" /></>],
  ["tool", "thing", "молот|дрил|викрут|домкрат|гвинт|цвях|інструмент|рулетк|скотч|пилк", <><path d="M44 36H56V97H44Z" fill="#c98f55" /><path d="M22 12H62Q82 12 88 30L70 28 66 38H22Z" fill="#8d99a5" /><path d="M12 14H24V36H12Z" fill="#6b7580" /></>],
  ["clock", "thing", "годинник|будильник|час(?:у|ом)?(?![\\p{L}])|понеділ|опівноч|ранок|ранк", <><path d="M28 88L20 97M72 88L80 97" fill="none" strokeWidth="6" /><path d="M18 34Q12 18 28 14 38 14 40 22M82 34Q88 18 72 14 62 14 60 22" fill="#ffc72e" /><circle cx="50" cy="58" r="35" fill="#d8362a" /><circle cx="50" cy="58" r="26" fill="#fffdf5" /><path d="M50 58V40M50 58L62 66" fill="none" strokeWidth="4.500" /></>],
  ["bomb", "thing", "вибух|бомб|динаміт|підірв|бахн|феєрверк", <><path d="M62 32Q70 14 84 20" fill="none" /><path d="M84 6L87 15 97 14 90 21 95 30 86 26 79 33 80 23 72 17 82 16Z" fill="#ffc72e" /><path d="M54 26L72 36 66 46 48 36Z" fill="#6b7580" /><circle cx="44" cy="64" r="33" fill="#3b4252" /><path d="M24 58Q28 44 40 42" fill="none" stroke="#fff" strokeWidth="5" /></>],
  ["fire", "thing", "вогон|вогн|пожеж|полум|підпал|горить|згор|спал(?:и|ен)|кострищ|багатт", <><path d="M50 4Q56 26 72 38 92 60 78 82 68 97 50 97 28 97 20 80 12 58 32 42 34 54 42 54 36 28 50 4Z" fill="#ef6a24" /><path d="M50 48Q66 64 62 80 58 92 50 92 38 90 38 78 38 64 50 48Z" fill="#ffd21f" /></>],
  ["broom", "thing", "мітл|віник", <><path d="M46 2H54V52H46Z" fill="#a56f3e" /><path d="M36 50H64L78 97H22Z" fill="#e0b04a" /><path d="M34 60H66M40 66L34 96M50 64V96M60 66L66 96" fill="none" strokeWidth="2.800" /></>],
  ["gift", "thing", "подарун|подару|посилк|сюрприз|коробк|доставк", <><path d="M12 50H88V96H12Z" fill="#3c8fd0" /><path d="M6 34H94V50H6Z" fill="#5aa9e0" /><path d="M42 34H58V96H42Z" fill="#ffc72e" /><path d="M50 34Q22 30 26 14 40 6 50 34 60 6 74 14 78 30 50 34Z" fill="#ffc72e" /></>],
  ["mirror", "thing", "дзеркал", <><path d="M44 78H56V92L70 97H30L44 92Z" fill="#c98f55" /><ellipse cx="50" cy="42" rx="33" ry="39" fill="#ffc72e" /><ellipse cx="50" cy="42" rx="24" ry="30" fill="#cfeaf5" /><path d="M38 46L56 22M46 58L62 36" stroke="#fff" strokeWidth="5" /></>],
  ["door", "place", "двер(?:і|ей|ях|им)|поріг|порог|ліфт|під.їзд|постука", <><path d="M20 4H80V97H20Z" fill="#7a4a22" /><path d="M27 11H73V97H27Z" fill="#c0834b" /><path d="M34 20H66V46H34ZM34 58H66V88H34Z" fill="#a56f3e" /><circle cx="67" cy="54" r="4" fill="#ffc72e" /></>],
  ["bucket", "thing", "відр(?:о|а|ом)(?![\\p{L}])|вод(?:а|и|у|ою|і)(?![\\p{L}])|облий|помий|мий(?:те|ся)|ванн|басейн|сауна|лазн", <><path d="M18 44Q50-8 82 44" fill="none" strokeWidth="4.500" /><path d="M14 46H86L76 97H24Z" fill="#a9b4bf" /><ellipse cx="50" cy="46" rx="36" ry="9" fill="#5fb4e0" /><path d="M20 68H80" fill="none" /></>],
  ["hammock", "thing", "намет|парашут|сітк", <><path d="M50 14L96 97H4Z" fill="#e8893c" /><path d="M50 30L70 97H34Z" fill="#7a3d18" /><path d="M50 14V4M44 4H58" /></>],

  // ---------- Транспорт ----------
  ["bus", "thing", "маршрутк|автобус|тролейбус|трамва|їхал|поїха|їзд", <><path d="M4 34Q4 22 16 22H84Q96 24 96 44V84H4Z" fill="#ffc72e" /><path d="M12 32H30V52H12ZM36 32H54V52H36ZM60 32H88L90 52H60Z" fill="#bfe3f2" /><path d="M4 64H96" stroke="#d8362a" strokeWidth="5" />{wheel(26, 86, 11)}{wheel(74, 86, 11)}</>],
  ["car", "thing", "машин(?:а|у|і|ою|и)(?![\\p{L}])|авто(?![\\p{L}])|таксі|бульдозер|трактор|водінн|паркув|запарк", <><path d="M4 86V66L20 60 32 40H66L82 60 96 64V86Z" fill="#d8402f" /><path d="M36 46H48V60H28ZM54 46H63L74 60H54Z" fill="#bfe3f2" />{wheel(26, 86, 11)}{wheel(74, 86, 11)}</>],
  ["train", "thing", "потяг|поїзд|вагон|вокзал|паровоз|плацкарт", <><path d="M8 28H44V80H8Z" fill="#2f6d70" /><path d="M44 48H88Q96 56 94 80H44Z" fill="#3f8a8d" /><path d="M66 48L62 26H82L78 48Z" fill="#4a4553" /><path d="M14 36H38V54H14Z" fill="#ffe9a3" /><path d="M4 28H48V20H4Z" fill="#d8362a" /><path d="M76 20q10-14 20-10" fill="none" stroke="#8a7a6a" strokeWidth="6" />{wheel(22, 87, 10)}{wheel(50, 87, 10)}{wheel(78, 87, 10)}</>],
  ["rocket", "sky", "ракет|полет|летить|летіт|літа(?:є|ти|к|ю|ла|л)|злет|космодром|супутник|політ(?![\\p{L}])", <><path d="M34 66L18 88 36 84M66 66L82 88 64 84" fill="#d8362a" /><path d="M50 2Q72 24 68 78H32Q28 24 50 2Z" fill="#fffaf0" /><path d="M50 2Q62 14 65 30H35Q38 14 50 2Z" fill="#d8362a" /><circle cx="50" cy="46" r="10" fill="#8fd3ea" /><path d="M38 78H62L56 97 50 88 44 97Z" fill="#ffb01f" /></>],
  ["ship", "thing", "човен|човн|корабел|корабл|яхт|мор(?:е|я|і|ем|ськ)(?![\\p{L}])|море|річк|дніпр|острів|остров|пляж", <><path d="M48 8V62" strokeWidth="5" /><path d="M52 10L86 56H52Z" fill="#fffaf0" /><path d="M44 18L18 56H44Z" fill="#f0a24a" /><path d="M6 62H94L80 86H20Z" fill="#a5562f" /><path d="M0 90Q12 80 25 90T50 90 75 90 100 90V98H0Z" fill="#4aa3d8" /></>],

  // ---------- Небо й місця ----------
  ["moon", "sky", "місяц(?:ь|я|ю|ем|і)|ноч(?:і|ам)|ніч(?![\\p{L}])|ночі|вночі|уночі|зір(?:к|ок)|зор(?:і|я)", <><path d="M62 6Q24 12 22 50 24 88 64 94 94 92 96 78 66 82 56 52 52 26 62 6Z" fill="#ffe28a" /><path d="M36 44v4M44 62q-6 4-10 0" fill="none" strokeWidth="3.500" /><path d="M80 24l3 8 8 1-6 6 2 9-7-5-7 5 2-9-6-6 8-1z" fill="#ffc72e" strokeWidth="2.600" /></>],
  ["sun", "sky", "сонц|спек|літо(?![\\p{L}])|засмаг|сонячн", <><path d="M50 2V14M50 86V98M2 50H14M86 50H98M16 16L25 25M84 16L75 25M16 84L25 75M84 84L75 75" strokeWidth="6" stroke="#e8a02c" /><circle cx="50" cy="50" r="29" fill="#ffc72e" /><path d="M41 45v3M59 45v3M40 57q10 9 20 0" fill="none" strokeWidth="4" /></>],
  ["cloud", "sky", "хмар|туман|злив|гроз|блискав|вітер|вітр|завірюх", <><path d="M22 60Q2 58 6 40 14 26 30 32 38 10 60 16 78 20 78 36 98 38 94 54 88 62 76 60Z" fill="#eaf2f7" /><path d="M56 60L42 80H54L46 98 72 74H58L66 60Z" fill="#ffc72e" /></>],
  ["snow", "who", "сніг|снігов|зим(?:а|и|у|ов)|мороз|новий рік|новорічн|ялин", <><circle cx="50" cy="76" r="22" fill="#fff" /><circle cx="50" cy="44" r="16" fill="#fff" /><path d="M34 47L16 36M66 47L84 34" strokeWidth="4" stroke="#7a4a22" /><path d="M34 30H66V24H60L58 6H42L40 24H34Z" fill="#4a4f5c" /><path d="M44 42v2M56 42v2" strokeWidth="4.500" /><path d="M50 46L70 50 50 52Z" fill="#ef8a2c" strokeWidth="2.400" /><path d="M50 70v.1M50 80v.1" strokeWidth="6" /></>],
  ["ghost", "sky", "привид|примар|дух(?:а|и|ів|ом)(?![\\p{L}])|домовик|зомбі|вампір|помер|похорон|мертв|цвинтар", <><path d="M16 94V44Q16 8 50 8 84 8 84 44V94L73 84 62 95 50 84 38 95 27 84Z" fill="#f4f7fa" /><path d="M39 38v6M61 38v6" strokeWidth="7" /><ellipse cx="50" cy="60" rx="7" ry="10" fill={CUT_INK} /></>],
  ["ufo", "sky", "нло|літаюч\\p{L}+ тарілк|чужинц|портал", <><path d="M28 56L12 97H88L72 56Z" fill="#d9f2a0" fillOpacity=".6" stroke="none" /><path d="M30 38Q32 14 50 14 68 14 70 38Z" fill="#9fe0f2" /><ellipse cx="50" cy="46" rx="46" ry="15" fill="#a9b4bf" /><path d="M20 48h.1M40 54h.1M60 54h.1M80 48h.1" stroke="#ffc72e" strokeWidth="8" /></>],
  ["tree", "place", "дерев|ліс(?:і|у|ом|ов)?(?![\\p{L}])|дуб(?:а|і|ом)?(?![\\p{L}])|кущ|сад(?:у|ок|ку)?(?![\\p{L}])|квас", <><path d="M44 58H56L60 97H40Z" fill="#8a5a33" /><path d="M50 4Q76 6 76 26 94 32 88 50 80 68 50 66 20 68 12 50 6 32 24 26 24 6 50 4Z" fill="#5f9a4a" /><path d="M34 30q6 8 14 4M56 46q8 6 16-2" fill="none" strokeWidth="2.800" /></>],
  ["hut", "place", "хат(?:а|и|у|і|ою|ин|к)|будин|дім(?![\\p{L}])|дом(?:у|а|ом|ів)(?![\\p{L}])|додому|вдома|село|селі|села|селом|квартир|теремок|теремк|сара(?:й|ю|ї)", <><path d="M12 48H88V97H12Z" fill="#fffaf0" /><path d="M2 52Q26 16 50 8 74 16 98 52Q74 44 50 44 26 44 2 52Z" fill="#dba83f" /><path d="M58 62H76V97H58Z" fill="#8a5a33" /><path d="M22 60H44V80H22Z" fill="#ffd65a" /><path d="M33 60V80M22 70H44" strokeWidth="2.800" /></>],
  ["castle", "place", "замк(?:у|ом|и)(?![\\p{L}])|палац|вежа|вежі|вежу|королівств|царств|фортец", <><path d="M20 40H80V97H20Z" fill="#b8b3c4" /><path d="M6 26H16V32H22V26H32V97H6ZM68 26H78V32H84V26H94V97H68Z" fill="#cbc6d6" /><path d="M36 40V32H44V38H56V32H64V40Z" fill="#b8b3c4" /><path d="M40 97V72Q50 58 60 72V97Z" fill="#6b4324" /><path d="M50 32V6L68 13 50 20" fill="#d8362a" /><path d="M19 48V58M81 48V58" strokeWidth="5" /></>],
  ["shop", "place", "магазин|базар|ринк|ресторан|кафе|бар(?:і|у)?(?![\\p{L}])|аптек|супермаркет|ломбард|пекарн|готел|купи(?:в|л|т)", <><path d="M12 44H88V97H12Z" fill="#f4dfb8" /><path d="M6 20H94V38Q88 48 80 38 72 48 65 38 58 48 50 38 42 48 35 38 28 48 20 38 12 48 6 38Z" fill="#d8362a" /><path d="M20 20V38M35 20V38M50 20V38M65 20V38M80 20V38" stroke="#fff" strokeWidth="6" /><path d="M20 58H52V82H20Z" fill="#bfe3f2" /><path d="M60 58H80V97H60Z" fill="#8a5a33" /></>],
];

export const CUTS: Cut[] = ART.map(([id, kind, stems, art]) => ({ id, kind, art, re: new RegExp(`(?:^|[^\\p{L}])(?:${stems})`, "u") }));
const BY_ID = new Map(CUTS.map((c) => [c.id, c]));
export const cutById = (id: string) => BY_ID.get(id);

const clean = (s: string) => s.toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'");

/** Фігурки за словами тексту, у тому порядку, як слова трапляються */
export function findCuts(text: string, max = 6): Cut[] {
  const t = clean(text);
  return CUTS.map((c) => ({ c, at: t.search(c.re) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .slice(0, max)
    .map((x) => x.c);
}

/** Герой, якого не впізнати за словами: лялька з клаптиків */
export const DOLL: Cut = {
  id: "doll",
  kind: "who",
  re: /$^/,
  art: (
    <Man
      coat="#4f8f8a"
      hair="#c8453a"
      skin="#fff3dc"
      front={<path d="M44 62l8 8M52 62l-8 8M36 74H64" strokeWidth="3" />}
      face={<path d="M42 44h16M46 41v6M54 41v6" strokeWidth="2.600" />}
    />
  ),
};

/** Вміст фігурки для вкладення в чужий <svg>: квадрат 100×100 */
export function CutArt({ cut }: { cut: Cut }) {
  return (
    <g stroke={CUT_INK} strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
      {cut.art}
    </g>
  );
}

export function CutSvg({ cut, className = "" }: { cut: Cut; className?: string }) {
  return (
    <svg viewBox="-3 -6 106 108" className={className} aria-hidden data-cut={cut.id}>
      <CutArt cut={cut} />
    </svg>
  );
}
