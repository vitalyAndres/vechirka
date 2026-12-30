/** Випробувач Толік: манекен, що виконує інструкції, і картинка до кожного кроку */
import { memo } from "react";
import { CUT_INK as INK, CutArt, findCuts, type Cut } from "../../components/cutouts";

type P2 = [number, number];
interface Pose {
  /** Точки тіла в квадраті 100×110, ноги на y = 106 */
  head: P2;
  neck: P2;
  hip: P2;
  armL: [P2, P2];
  armR: [P2, P2];
  legL: [P2, P2];
  legR: [P2, P2];
  /** Куди ставимо річ і наскільки велику */
  prop: { x: number; y: number; s: number; r?: number };
  mark?: "speak" | "zzz" | "run" | "arrow" | "hit" | "drops" | "up" | "heart" | "look" | "press";
}

const stand = { legL: [[42, 84], [38, 106]], legR: [[58, 84], [62, 106]] } as Pick<Pose, "legL" | "legR">;
const body = { head: [50, 20], neck: [50, 36], hip: [50, 66] } as Pick<Pose, "head" | "neck" | "hip">;

const POSES: Record<string, Pose> = {
  hold: { ...body, ...stand, armL: [[34, 52], [62, 56]], armR: [[66, 50], [82, 50]], prop: { x: 102, y: 58, s: 0.62 }, mark: "arrow" },
  put: { head: [58, 26], neck: [55, 41], hip: [44, 68], legL: [[36, 86], [34, 106]], legR: [[56, 84], [52, 106]], armL: [[60, 60], [80, 68]], armR: [[70, 54], [86, 66]], prop: { x: 112, y: 106, s: 0.72 }, mark: "arrow" },
  toss: { ...body, legL: [[40, 84], [30, 104]], legR: [[62, 82], [68, 106]], armL: [[34, 46], [24, 58]], armR: [[70, 32], [80, 14]], prop: { x: 116, y: 36, s: 0.52, r: 24 }, mark: "up" },
  eat: { ...body, ...stand, armL: [[36, 54], [44, 66]], armR: [[74, 48], [70, 30]], prop: { x: 82, y: 42, s: 0.46, r: -12 }, mark: "arrow" },
  run: { head: [62, 20], neck: [58, 36], hip: [48, 64], armL: [[38, 46], [28, 34]], armR: [[74, 48], [88, 40]], legL: [[32, 78], [14, 78]], legR: [[66, 80], [78, 100]], prop: { x: 122, y: 106, s: 0.6 }, mark: "run" },
  sleep: { head: [18, 88], neck: [34, 90], hip: [64, 92], armL: [[42, 78], [54, 82]], armR: [[46, 100], [58, 102]], legL: [[80, 84], [94, 100]], legR: [[82, 98], [98, 104]], prop: { x: 116, y: 76, s: 0.62 }, mark: "zzz" },
  speak: { ...body, ...stand, armL: [[34, 54], [38, 68]], armR: [[70, 44], [66, 28]], prop: { x: 116, y: 106, s: 0.7 }, mark: "speak" },
  look: { ...body, ...stand, armL: [[34, 52], [38, 66]], armR: [[72, 38], [62, 18]], prop: { x: 116, y: 100, s: 0.66 }, mark: "look" },
  hit: { ...body, legL: [[38, 82], [28, 104]], legR: [[62, 82], [70, 106]], armL: [[38, 44], [56, 20]], armR: [[66, 34], [66, 10]], prop: { x: 112, y: 106, s: 0.72 }, mark: "hit" },
  pour: { ...body, ...stand, armL: [[40, 50], [66, 44]], armR: [[70, 44], [84, 32]], prop: { x: 112, y: 106, s: 0.68 }, mark: "drops" },
  jump: { head: [50, 8], neck: [50, 24], hip: [50, 52], armL: [[32, 18], [18, 4]], armR: [[68, 18], [82, 4]], legL: [[34, 66], [38, 84]], legR: [[66, 66], [62, 84]], prop: { x: 116, y: 106, s: 0.62 }, mark: "up" },
  hug: { head: [58, 24], neck: [54, 38], hip: [48, 66], legL: [[42, 86], [38, 106]], legR: [[58, 84], [58, 106]], armL: [[66, 60], [92, 62]], armR: [[74, 42], [98, 44]], prop: { x: 90, y: 104, s: 0.76 }, mark: "heart" },
  press: { ...body, ...stand, armL: [[34, 54], [38, 68]], armR: [[70, 48], [88, 44]], prop: { x: 116, y: 100, s: 0.74 }, mark: "press" },
  sit: { head: [44, 42], neck: [44, 57], hip: [44, 86], armL: [[34, 74], [52, 82]], armR: [[60, 70], [72, 80]], legL: [[66, 88], [70, 106]], legR: [[72, 84], [84, 104]], prop: { x: 118, y: 106, s: 0.62 }, mark: undefined },
  wear: { ...body, ...stand, armL: [[32, 36], [34, 14]], armR: [[68, 36], [66, 14]], prop: { x: 50, y: 14, s: 0.5 }, mark: "arrow" },
};

/** Що робить Толік: перше дієслово, яке впізнали */
const VERBS: [string, string][] = [
  ["sleep", "засн|спіть|поспіть|спати|ляж|приляж|чекай|зачекай|відпочин|медит|полеж|не спі"],
  ["run", "біж|тіка|втеч|втіка|обійд|пройд|піді|підіть|ідіть|йдіть|вийд|крок|ход|марш|танцю|доганя|поїд|переїд"],
  ["toss", "кин|кида|викин|метн|жбурн|підкин|запуст|розсип|посип"],
  ["eat", "з'їж|їжте|їсти|випий|пий|ковт|кус|куш|лизн|полиж|скуштуй|жуй|закус"],
  ["hit", "вдар|бий|розб|стук|забий|ламай|злама|копн|рубай|рубн|молот|штовх|тисн(?:іть)? сильн|плесн"],
  ["pour", "налий|лийте|залий|облий|полий|помішай|мішай|перемішай|розмішай|додай|вар|помий|мийте|намаж|змаст|змаж|промий|зваріть|замоч"],
  ["speak", "скаж|кажіть|говор|крич|закрич|клич|поклич|поясн|пошеп|співа|заспіва|спитай|запитай|розкаж|зателеф|подзвон|дзвон|вибач|повтор|шепо|чит|прочит|попрос|просіть|обіця"],
  ["look", "див|глян|поглян|перевір|знайд|шукай|пошук|сфот|фотог|огляд|прислух|понюх|нюх"],
  ["jump", "стриб|підстриб|радій|святку|кружля"],
  ["hug", "обій|поціл|цілуй|люб|полюб|притис|погладь|гладь|приголуб|одруж"],
  ["press", "натис|увімкн|ввімкн|вимкн|торкн|клац|поверн|крут|закрут|відкрут|викрут|приклей|клей|прикрут"],
  ["sit", "сядь|сідай|присяд|сидіть|плач|поплач|подумай|думай"],
  ["wear", "одягн|вдягн|надягн|надінь|одяг|загорн|накри|обмот|замот"],
  ["put", "поклад|постав|клад|став|помісти|розміст|сховай|закоп|засунь|засунь|посад|встром|вставт|залиш|опуст|кладіть"],
  ["hold", "візьм|бер|тримай|вруч|дай|віддай|подар|принес|діста|підніми|вийм|запрос|купіть|купи"],
];
const RES = VERBS.map(([pose, stems]) => [pose, new RegExp(`(?:^|[^\\p{L}])(?:${stems})`, "u")] as const);
const IDLE = ["hold", "speak", "look", "put", "press"];
const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 5);

export function poseOf(text: string): string {
  const t = text.toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'");
  const hit = RES.map(([pose, re]) => ({ pose, at: t.search(re) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)[0];
  return hit?.pose ?? IDLE[hash(text) % IDLE.length];
}

const BODY = "#f0b43c";
const Limb = ({ from, via, to }: { from: P2; via: P2; to: P2 }) => {
  const d = `M${from[0]} ${from[1]}L${via[0]} ${via[1]}L${to[0]} ${to[1]}`;
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={INK} strokeWidth="12" />
      <path d={d} stroke={BODY} strokeWidth="6.500" />
      <circle cx={via[0]} cy={via[1]} r="3.600" fill="#4a4553" stroke={INK} strokeWidth="2" />
    </g>
  );
};

const Target = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g transform={`translate(${x} ${y})`} stroke="none">
    <circle r={r} fill="#fff" />
    <path d={`M0 0V${-r}A${r} ${r} 0 0 1 ${r} 0ZM0 0V${r}A${r} ${r} 0 0 1 ${-r} 0Z`} fill={INK} />
    <circle r={r} fill="none" stroke={INK} strokeWidth="2.200" />
  </g>
);

/** Манекен у позі: полотно 100×110. hurt 0…4 — скільки вже на ньому пластирів */
export function Dummy({ pose = "hold", hurt = 0 }: { pose?: string; hurt?: number }) {
  const p = POSES[pose] ?? POSES.hold;
  const lying = pose === "sleep";
  return (
    <g>
      <Limb from={p.neck} via={p.armL[0]} to={p.armL[1]} />
      <Limb from={p.hip} via={p.legL[0]} to={p.legL[1]} />
      <Limb from={p.hip} via={p.legR[0]} to={p.legR[1]} />
      <path d={`M${p.neck[0]} ${p.neck[1]}L${p.hip[0]} ${p.hip[1]}`} stroke={INK} strokeWidth="27" strokeLinecap="round" />
      <path d={`M${p.neck[0]} ${p.neck[1]}L${p.hip[0]} ${p.hip[1]}`} stroke={BODY} strokeWidth="20.500" strokeLinecap="round" />
      <Target x={(p.neck[0] + p.hip[0]) / 2} y={(p.neck[1] + p.hip[1]) / 2} r={7} />
      <Limb from={p.neck} via={p.armR[0]} to={p.armR[1]} />
      <g transform={`translate(${p.head[0]} ${p.head[1]}) rotate(${lying ? -78 : 0})`}>
        <ellipse rx="14" ry="16" fill={BODY} stroke={INK} strokeWidth="3.400" />
        <Target x={-9} y={5} r={4.4} />
        {lying ? <path d="M-3-3h7M6-3h5" stroke={INK} strokeWidth="2.600" strokeLinecap="round" /> : <path d="M0-4v3M8-4v3" stroke={INK} strokeWidth="4" strokeLinecap="round" />}
        <path d={hurt > 2 ? "M-1 8q5-5 9 0" : "M0 6h8"} fill="none" stroke={INK} strokeWidth="2.600" strokeLinecap="round" />
        {hurt > 0 && <path d="M-14-8Q0-14 14-8L13-2Q0-8-13-2Z" fill="#fff" stroke={INK} strokeWidth="2.400" />}
        {hurt > 1 && <path d="M4 2l8 5M6 8l5-7" stroke="#e88a9a" strokeWidth="4" strokeLinecap="round" />}
      </g>
      {hurt > 2 && <path d={`M${p.armL[0][0] - 6} ${p.armL[0][1] - 4}l12 8M${p.legR[0][0] - 6} ${p.legR[0][1] - 4}l12 8M${p.legR[0][0] - 6} ${p.legR[0][1] + 4}l12-8`} stroke="#fff" strokeWidth="4.500" strokeLinecap="round" />}
    </g>
  );
}

const RED = "#d1361f";
function Mark({ kind, p }: { kind: Pose["mark"]; p: Pose }) {
  const [hx, hy] = p.head;
  const s = { fill: "none", stroke: RED, strokeWidth: 4, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  switch (kind) {
    case "arrow":
      return <path {...s} d="M96 20Q120 6 134 26M134 26l-2-11M134 26l-11-1" />;
    case "up":
      return <path {...s} d="M136 66V34M136 34l-7 8M136 34l7 8" />;
    case "run":
      return <path {...s} d="M8 40H26M2 54H20M8 92H22M112 26H140M140 26l-8-7M140 26l-8 7" />;
    case "zzz":
      return <path {...s} d={`M${hx + 14} ${hy - 26}h10l-10 11h10M${hx + 30} ${hy - 48}h14l-14 15h14`} />;
    case "speak":
      return <path {...s} d={`M${hx + 24} ${hy - 8}l12-6M${hx + 26} ${hy + 2}h13M${hx + 24} ${hy + 11}l12 6`} />;
    case "look":
      return <path {...s} strokeDasharray="6 7" d="M72 22L134 34" />;
    case "hit":
      return <path {...s} d="M94 26l8 8M112 18v11M130 26l-8 8M90 44h9M134 44h-9" />;
    case "drops":
      return <path {...s} stroke="#3c8fd0" d="M96 34q8 2 12 14M104 30q10 4 13 18M90 40q6 2 9 12" />;
    case "heart":
      return <path d="M96 24Q82 10 90 4 96 2 98 9 102 2 108 5 114 12 96 24Z" fill={RED} stroke={INK} strokeWidth="2.600" />;
    case "press":
      return <path {...s} d="M88 24l6 8M100 20v9M112 24l-6 8" />;
    default:
      return null;
  }
}

/** Картинка до кроку: Толік робить те, що написано, з тим, про що написано. Полотно 150×112 */
export const StepArt = memo(function StepArt({ text, word, className = "", hurt = 0 }: { text: string; word?: string; className?: string; hurt?: number }) {
  const pose = poseOf(text);
  const p = POSES[pose];
  const cuts: Cut[] = [];
  for (const c of [...(word ? findCuts(word, 1) : []), ...findCuts(text, 4)]) if (!cuts.includes(c)) cuts.push(c);
  const [main, second] = cuts;
  return (
    <svg viewBox="-8 -10 166 122" className={className} aria-hidden data-testid="manual-art" data-pose={pose}>
      <path d="M-2 107H152" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      {second && (
        <g transform="translate(-4 74) scale(.32)" opacity="0.95">
          <CutArt cut={second} />
        </g>
      )}
      <Dummy pose={pose} hurt={hurt} />
      {main ? (
        <g transform={`translate(${p.prop.x} ${p.prop.y}) rotate(${p.prop.r ?? 0}) scale(${p.prop.s}) translate(-50 -98)`}>
          <CutArt cut={main} />
        </g>
      ) : (
        <g transform={`translate(${p.prop.x} ${p.prop.y}) rotate(${p.prop.r ?? 0}) scale(${p.prop.s * 0.8}) translate(-50 -98)`} stroke={INK} strokeWidth="4.500" strokeLinejoin="round">
          <path d="M14 46L50 32 86 46V84L50 98 14 84Z" fill="#cfd8dc" />
          <path d="M14 46L50 60 86 46M50 60V98" fill="none" />
        </g>
      )}
      <Mark kind={p.mark} p={p} />
    </svg>
  );
});

/** Живий Толік ліворуч від аркуша */
export function Tolik({ pose, hurt, talk }: { pose: string; hurt: number; talk: boolean }) {
  return (
    <svg viewBox="-14 -14 128 134" className="h-full w-full overflow-visible" aria-hidden data-testid="manual-tolik" data-hurt={hurt}>
      <ellipse cx="50" cy="108" rx="46" ry="8" fill="#000" opacity="0.25" />
      <g className={talk ? "ab-talk" : "ab-idle"}>
        <Dummy pose={pose} hurt={hurt} />
      </g>
    </svg>
  );
}

/** Випробувальний цех на весь екран, 1280×720 */
export const Shop = memo(function Shop() {
  return (
    <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <rect width="1280" height="720" fill="#7fa9b3" />
      <rect y="380" width="1280" height="230" fill="#5c8b98" />
      <g stroke="#4c7884" strokeWidth="2.500">
        {Array.from({ length: 22 }, (_, i) => (
          <path key={i} d={`M${i * 60} 380V610`} />
        ))}
        <path d="M0 438H1280M0 496H1280M0 554H1280" />
      </g>
      <path d="M0 376H1280" stroke={INK} strokeWidth="5" />
      {/* Труби й вентиль */}
      <g stroke={INK} strokeWidth="5" strokeLinejoin="round">
        <path d="M1112 0V150H1290V178H1084V0Z" fill="#c9ced2" />
        <path d="M1076 96H1120V120H1076Z" fill="#a9b0b6" />
        <path d="M0 92H190V0H218V120H0Z" fill="#d98f3a" />
        <path d="M182 60H226V82H182Z" fill="#b5702a" />
        <circle cx="96" cy="106" r="28" fill="none" stroke={INK} strokeWidth="13" />
        <circle cx="96" cy="106" r="28" fill="none" stroke="#d1361f" strokeWidth="7" />
        <path d="M96 78V134M68 106H124" stroke="#d1361f" strokeWidth="6" />
      </g>
      {/* Щиток і плакат */}
      <g stroke={INK} strokeWidth="4.500" strokeLinejoin="round">
        <path d="M1128 400H1262V560H1128Z" fill="#e9e4d2" />
        <path d="M1195 418L1240 500H1150Z" fill="#ffcf3a" />
        <path d="M1195 444V472M1195 484V486" strokeWidth="8" strokeLinecap="round" />
        <path d="M1146 520H1244M1146 536H1220" strokeWidth="4" />
      </g>
      {/* Смугаста межа й підлога */}
      <path d="M0 604H1280V632H0Z" fill="#ffcf3a" stroke={INK} strokeWidth="5" />
      {Array.from({ length: 28 }, (_, i) => (
        <path key={i} d={`M${i * 48 + 4} 606h22l-18 24h-22z`} fill={INK} />
      ))}
      <path d="M0 632H1280V720H0Z" fill="#3a5a64" />
      <path d="M0 664H1280M160 634L120 720M460 634L440 720M820 634L840 720M1120 634L1160 720" stroke="#2c4750" strokeWidth="4" />
    </svg>
  );
});
