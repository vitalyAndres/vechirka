import { type MafiaClue, type MafiaMode, type MafiaPocket, type MafiaRole, isMafia, MAFIA_ROLES } from "@vechirka/shared";
import { shuffle } from "../util.ts";

type Rnd = () => number;

/** Склад ролей: однаково чесний для міста й мафії (перевірено на тисячах партій ботів) */
export function mafiaSetup(count: number, mode: MafiaMode, rnd: Rnd): MafiaRole[] {
  const bad = count >= 7 ? 2 : 1;
  const out: MafiaRole[] = ["don"];
  if (bad > 1) out.push(mode === "classic" ? "goon" : "editor");
  if (mode === "classic") {
    out.push("cop");
    if (count >= 5) out.push("doctor");
  } else if (mode === "wild") {
    // Хоч одна роль, що шукає мафію, має бути завжди
    const seek = rnd() < 0.6 ? "cop" : "watch";
    const rest = shuffle<MafiaRole>(["cop", "doctor", "barman", "watch", "jester"].filter((r) => r !== seek) as MafiaRole[], rnd);
    out.push(seek, ...rest.slice(0, Math.min(count - bad - 1, count >= 7 ? 5 : 3) - 1));
  } else {
    // Ушістьох мафія одна, тож Комісар приходить не щоразу: інакше місту надто легко
    out.push(count === 6 && rnd() < 0.5 ? "watch" : "cop");
    if (count >= 5) out.push("doctor");
    if (count >= 7) out.push(rnd() < 0.5 ? "watch" : "barman");
    if (count === 6 || count >= 8) out.push("jester");
  }
  while (out.length < count) out.push("citizen");
  return out.slice(0, count);
}

/** Дрібнички містян: спершу всі різні */
export function mafiaPockets(n: number, rnd: Rnd): MafiaPocket[] {
  const deck: MafiaPocket[] = [];
  while (deck.length < n) deck.push(...shuffle<MafiaPocket>(["lock", "lamp", "bell"], rnd));
  return deck.slice(0, n);
}

interface ClueInput {
  alive: string[];
  roles: Map<string, MafiaRole>;
  /** Хто цієї ночі виходить з дому */
  out: Set<string>;
  /** Уже надруковані докази */
  seen: Set<string>;
  rnd: Rnd;
}

const keyOf = (c: MafiaClue) => `${c.kind}:${[...c.ids].sort().join(",")}`;

/** Правдивий доказ для ранкової газети */
export function mafiaClue({ alive, roles, out, seen, rnd }: ClueInput): MafiaClue | null {
  const bad = alive.filter((id) => isMafia(roles.get(id)));
  const good = alive.filter((id) => !isMafia(roles.get(id)));
  const pick = (a: string[], n: number) => shuffle(a, rnd).slice(0, n);
  const pool: MafiaClue[] = [];
  if (alive.length >= 5 && bad.length) pool.push({ kind: "among", ids: shuffle([...pick(bad, 1), ...pick(good, 2)], rnd) });
  const walkers = alive.filter((id) => out.has(id));
  if (walkers.length) pool.push({ kind: "boots", ids: pick(walkers, 1) });
  // Двоє з різних боків у маленькому місті — це вже майже вирок, тому лише коли людно
  if (alive.length >= 6 && bad.length) pool.push({ kind: "diff", ids: shuffle([...pick(bad, 1), ...pick(good, 1)], rnd) });
  if (alive.length >= 5 && good.length >= 2) pool.push({ kind: "same", ids: pick(good, 2) });
  if (good.length >= 2) pool.push({ kind: "safe", ids: shuffle([...pick(good, 1), ...pick(alive.filter((id) => id !== good[0]), 2)], rnd).slice(0, 2) });
  pool.push({ kind: "walkers", ids: [], n: walkers.length });
  const fits = pool.filter((c) => c.kind === "walkers" || (new Set(c.ids).size === c.ids.length && !seen.has(keyOf(c)) && (c.kind !== "safe" || c.ids.some((id) => !isMafia(roles.get(id))))));
  // Проти самотнього Дона місту вистачає натяків, проти двох потрібні міцніші докази
  const alone = [...roles.values()].filter(isMafia).length < 2;
  const hard = fits.filter((c) => c.kind === "among" || c.kind === "diff" || (!alone && c.kind === "same"));
  const soft = fits.filter((c) => !hard.includes(c));
  const list = hard.length && (alone ? rnd() < 0.2 || !soft.length : rnd() < 0.8) ? hard : soft;
  const c = list[Math.floor(rnd() * list.length)] ?? null;
  if (c) seen.add(keyOf(c));
  return c;
}

/** Брехня Редактора: доказ, що топить обрану людину */
export function mafiaFake(target: string, { alive, roles, out, rnd }: ClueInput): MafiaClue {
  const good = shuffle(alive.filter((id) => id !== target && !isMafia(roles.get(id))), rnd);
  const list: MafiaClue[] = [];
  if (good.length >= 2 && alive.length >= 5) list.push({ kind: "among", ids: shuffle([target, good[0], good[1]], rnd) });
  if (good.length && alive.length >= 5) list.push({ kind: "diff", ids: shuffle([target, good[0]], rnd) });
  if (!out.has(target)) list.push({ kind: "boots", ids: [target] });
  if (!list.length) list.push({ kind: "diff", ids: [target, good[0] ?? target].slice(0, good.length ? 2 : 1) });
  return list[Math.floor(rnd() * list.length)];
}

export const teamOf = (r: MafiaRole | undefined) => (r ? MAFIA_ROLES[r].team : "town");
