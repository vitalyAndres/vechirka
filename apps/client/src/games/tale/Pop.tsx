/** Розкладна сторінка: зі сторінки виростає паперова сцена з того, що є в тексті */
import { useMemo } from "react";
import { CUT_INK, CutArt, DOLL, findCuts, type Cut } from "../../components/cutouts";

type Ground = "field" | "night" | "forest" | "sea" | "town" | "space" | "palace" | "room";

interface Item {
  key: string;
  cut: Cut;
  label?: string;
  slot: number;
  /** Останній рядок, у якому про фігурку згадали */
  last: number;
}

export interface Scene {
  ground: Ground;
  floor: Item[];
  back: Item[];
  sky: Item[];
}

const GROUND_BY: [Ground, string][] = [
  ["space", "rocket ufo alien astronaut"],
  ["sea", "ship"],
  ["palace", "castle king princess crown knight"],
  ["night", "moon ghost witch"],
  ["town", "bus car shop phone boss train cop"],
  ["forest", "tree wolf bear fox hedgehog goose snow"],
  ["room", "fridge stove sofa toilet tv door bottle pot"],
];
const ANY: Ground[] = ["field", "forest", "night", "town", "palace"];

const low = (s: string) => s.toLocaleLowerCase("uk");
const FLOOR = 6;

/** Сцена за рядками казки. Герої мають підписи й лишаються на сцені, решта поступається місцем новим */
export function sceneOf(texts: string[], heroes: string[]): Scene {
  const start = findCuts(texts.slice(0, 2).join(" "), 12).map((c) => c.id);
  const seed = [...(texts[0] ?? "")].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const ground = GROUND_BY.find(([, ids]) => ids.split(" ").some((id) => start.includes(id)))?.[0] ?? ANY[seed % ANY.length];
  const scene: Scene = { ground, floor: [], back: [], sky: [] };
  const put = (list: Item[], max: number, key: string, cut: Cut, at: number, label?: string) => {
    const old = list.find((x) => x.key === key);
    if (old) return void (old.last = at);
    let slot = Array.from({ length: max }, (_, i) => i).find((i) => !list.some((x) => x.slot === i));
    if (slot === undefined) {
      const out = list.filter((x) => !x.label && x.last < at).sort((a, b) => a.last - b.last)[0];
      if (!out) return;
      slot = out.slot;
      list.splice(list.indexOf(out), 1);
    }
    list.push({ key, cut, label, slot, last: at });
  };
  texts.forEach((text, at) => {
    let rest = text;
    for (const h of heroes) {
      const i = low(rest).indexOf(low(h));
      if (i < 0) continue;
      rest = rest.slice(0, i) + rest.slice(i + h.length);
      put(scene.floor, FLOOR, `h-${h}`, findCuts(h, 1)[0] ?? DOLL, at, h);
    }
    for (const c of findCuts(rest, 7)) {
      // Про героя можуть згадати й коротко: «кіт», а не «кіт Василь»
      const hero = scene.floor.find((x) => x.label && x.cut === c);
      if (hero) hero.last = at;
      else if (c.kind === "place") put(scene.back, 2, c.id, c, at);
      else if (c.kind === "sky") put(scene.sky, 3, c.id, c, at);
      else put(scene.floor, FLOOR, c.id, c, at);
    }
  });
  return scene;
}

/** Де стоїть фігурка: x — середина, y — ноги, s — розмір */
const SLOTS = [
  { x: 88, y: 392, s: 128 },
  { x: 352, y: 392, s: 128 },
  { x: 220, y: 400, s: 108 },
  { x: 156, y: 326, s: 88 },
  { x: 290, y: 326, s: 88 },
  { x: 222, y: 292, s: 76 },
];
const BACK = [
  { x: 92, y: 306, s: 176 },
  { x: 352, y: 306, s: 176 },
];
const SKY = [
  { x: 82, y: 132, s: 84 },
  { x: 356, y: 124, s: 84 },
  { x: 220, y: 108, s: 78 },
];

const LOOK: Record<Ground, { sky: string; far: string; mid: string; floor: string }> = {
  field: { sky: "#bfe3ea", far: "#a9cf8c", mid: "#87b765", floor: "#6b9c4c" },
  night: { sky: "#2b3b66", far: "#3f5583", mid: "#35614f", floor: "#28503f" },
  forest: { sky: "#d6e8c4", far: "#8fb98a", mid: "#5d8f5c", floor: "#7a6a3e" },
  sea: { sky: "#c9e8f0", far: "#7cc0dc", mid: "#4aa3c8", floor: "#e6cf95" },
  town: { sky: "#f3ddb6", far: "#d6a98a", mid: "#b98a78", floor: "#8b8790" },
  space: { sky: "#23284a", far: "#4d4a7d", mid: "#8a86a8", floor: "#b9b4c4" },
  palace: { sky: "#f6d8c8", far: "#d99a9a", mid: "#b06a78", floor: "#8a3b4c" },
  room: { sky: "#f0dcae", far: "#e2c684", mid: "#c08a52", floor: "#94603a" },
};

function Backdrop({ ground }: { ground: Ground }) {
  const c = LOOK[ground];
  const dark = ground === "night" || ground === "space";
  return (
    <g stroke={CUT_INK} strokeWidth="3" strokeLinejoin="round">
      <path d="M14 30Q14 14 30 14H410Q426 14 426 30V330H14Z" fill={c.sky} />
      {dark && [[60, 60], [130, 40], [190, 150], [270, 46], [300, 150], [390, 70], [40, 180], [400, 200]].map(([x, y]) => <path key={x} d={`M${x} ${y - 6}l2 4 4 2-4 2-2 4-2-4-4-2 4-2z`} fill="#ffe28a" stroke="none" />)}
      {ground === "town" && <path d="M14 250V170H60V120H104V190H140V150H190V210H236V130H290V180H330V110H372V160H426V260H14Z" fill={c.far} />}
      {ground === "palace" && <path d="M14 260V150L40 110 66 150V200H120V140L150 90 180 140V200H260V140L290 90 320 140V200H374V150L400 110 426 150V260Z" fill={c.far} />}
      {ground === "forest" && <path d="M14 260L50 130 78 210 108 110 142 220 178 140 212 230 250 120 284 220 322 130 352 214 388 120 426 240V280H14Z" fill={c.far} />}
      {ground === "sea" && <path d="M14 200Q48 184 82 200T150 200 218 200 286 200 354 200 426 200V280H14Z" fill={c.far} />}
      {ground === "room" && (
        <>
          <path d="M160 60H280V170H160Z" fill="#bfe3ea" />
          <path d="M220 60V170M160 114H280" />
          <path d="M14 230H426" strokeWidth="6" stroke={c.mid} />
        </>
      )}
      {(ground === "field" || ground === "night" || ground === "space") && <path d="M14 230Q90 150 180 220 270 150 426 210V290H14Z" fill={c.far} />}
      <path d="M14 280Q120 236 220 272 330 300 426 250V340H14Z" fill={c.mid} />
      {/* Нижній аркуш — складка, з якої все виростає */}
      <path d="M4 322H436L426 424H14Z" fill={c.floor} />
      <path d="M220 322V424" strokeDasharray="7 7" opacity="0.4" />
    </g>
  );
}

function Tag({ text }: { text: string }) {
  const words = text.split(" ");
  const lines: string[] = [""];
  for (const w of words) {
    const last = lines.at(-1)!;
    if (last && (last + w).length > 14 && lines.length < 2) lines.push(w);
    else lines[lines.length - 1] = last ? `${last} ${w}` : w;
  }
  const cut = lines.map((l) => (l.length > 17 ? `${l.slice(0, 16)}…` : l));
  const w = Math.max(...cut.map((l) => l.length)) * 9 + 16;
  return (
    <g>
      <rect x={-w / 2} y="-4" width={w} height={cut.length * 17 + 7} rx="3" fill="#fffaf0" stroke={CUT_INK} strokeWidth="2.4" />
      {cut.map((l, i) => (
        <text key={i} y={11 + i * 17} textAnchor="middle" fontSize="15.500" fontWeight="800" fill={CUT_INK} fontFamily="'Rubik Variable', sans-serif">
          {l}
        </text>
      ))}
    </g>
  );
}

function Figure({ it, at, now }: { it: Item; at: { x: number; y: number; s: number }; now: boolean }) {
  const k = at.s / 100;
  return (
    <g transform={`translate(${at.x} ${at.y})`} data-cut={it.cut.id}>
      <g className="sk-pop">
        <g className={now ? "sk-wig" : undefined}>
          <g transform={`scale(${k}) translate(-50 -98)`}>
            {/* Білий край, як у вирізаної з паперу */}
            <g stroke="#fffaf0" strokeWidth="11" strokeLinejoin="round" strokeLinecap="round">
              {it.cut.art}
            </g>
            <CutArt cut={it.cut} />
          </g>
        </g>
      </g>
      {it.label && (
        <g transform="translate(0 4)">
          <Tag text={it.label} />
        </g>
      )}
    </g>
  );
}

export function Pop({ texts, heroes, className = "" }: { texts: string[]; heroes: string[]; className?: string }) {
  const key = texts.join("|");
  const scene = useMemo(() => sceneOf(texts, heroes), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = texts.length - 1;
  const draw = (list: Item[], slots: typeof SLOTS) =>
    [...list].sort((a, b) => slots[a.slot].y - slots[b.slot].y).map((it) => <Figure key={it.key} it={it} at={slots[it.slot]} now={it.last === now} />);
  return (
    <svg viewBox="0 0 440 440" className={className} data-testid="tale-pop" aria-hidden>
      <Backdrop ground={scene.ground} />
      {draw(scene.sky, SKY)}
      {draw(scene.back, BACK)}
      {draw(scene.floor, SLOTS)}
    </svg>
  );
}
