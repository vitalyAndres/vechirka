import { JARS, jarWild, type JarTaste } from "@vechirka/shared";

/** Якого смаку на полиці найбільше: його бот і замовляє */
export function jarBotTaste(hand: number[], random: () => number): JarTaste {
  const n = [0, 0, 0, 0];
  for (const c of hand) if (JARS[c].taste !== null) n[JARS[c].taste]++;
  const best = Math.max(...n);
  const top = ([0, 1, 2, 3] as JarTaste[]).filter((t) => n[t] === best);
  return top[Math.floor(random() * top.length)];
}

/** Що ставити. next — скільки банок у наступного, most — скільки в найповнішої полиці */
export function jarBotPlay(can: number[], hand: number[], next: number, most: number, random: () => number): number {
  const rest = (c: number) => hand.filter((x) => x !== c);
  const score = (c: number) => {
    const { taste, n } = JARS[c];
    // Банки без смаку бережемо, доки можна
    let s = jarWild(c) ? -4 : 0;
    // Після ходу краще лишитися зі своїм смаком на столі
    if (taste !== null) s += rest(c).filter((x) => JARS[x].taste === taste).length * 0.7;
    if (n === "skip" || n === "turn" || n === "two" || n === "treat") s += 1;
    // Наступний ось-ось виграє: шкодимо чим є
    if (next <= 2 && (n === "skip" || n === "two" || n === "gran" || n === "turn")) s += 7;
    // Протяг добрий, коли своя полиця повна, а чужа ні
    if (n === "draft") s += hand.length - 1 > next ? 6 : -9;
    if (hand.length === 1) s += 50;
    if (n === "treat" && most <= 3) s += 2;
    return s + random() * 1.6;
  };
  return can.map((c) => ({ c, s: score(c) })).sort((a, b) => b.s - a.s)[0].c;
}
