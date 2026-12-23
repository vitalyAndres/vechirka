/**
 * Рівновага «Битви роботів»: ботів однакового вміння зводимо в тисячах боїв.
 * npx tsx scripts/robots-balance.ts [боїв=400] [вміння=0.65]
 * Друкує перемоги «один на один» (рядок проти стовпця, %), частку перемог у бійці на 4 й на 8 машин,
 * середню тривалість і чим вибивають. Числа зброї — ROB_TUNE у src/games/robots/world.ts, міцність і швидкість — ROBOTS у shared.
 */
import { ROB_KINDS, ROB_TWIST_LIST, type RobKind, type RobTwist } from "@vechirka/shared";
import { RobBrain } from "../src/games/robots/bot.ts";
import { RobWorld } from "../src/games/robots/world.ts";

const N = Number(process.argv[2] ?? 400);
const SKILL = Number(process.argv[3] ?? 0.65);
let seed = Number(process.env.SEED ?? 12345);
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const DT = 1 / 40;

function fight(kinds: RobKind[], twist: RobTwist | null, drones = false) {
  const w = new RobWorld(kinds.map((kind, i) => ({ id: `b${i}`, kind, team: -1 })), twist, rnd);
  const brains = w.robots.map((r) => new RobBrain(r.id, rnd, SKILL + (rnd() - 0.5) * 0.2));
  const kos = [];
  while (w.time < 75) {
    for (const b of brains) b.update(w, DT);
    for (const k of w.step(DT)) {
      kos.push({ ...k, at: w.time });
      if (drones) w.addDrone(k.victim);
    }
    if (w.alive.length <= 1) break;
  }
  const left = [...w.alive].sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp)[0] ?? w.robots.find((r) => r.id === kos.at(-1)?.victim)!;
  return { winner: left.i, kos, time: w.time, damages: w.damages };
}

const pct = (n: number) => String(Math.round(n * 100)).padStart(3);
console.log("один на один      " + ROB_KINDS.map((k) => k.padStart(7)).join(""));
for (const a of ROB_KINDS) {
  const row = ROB_KINDS.map((b) => {
    if (a === b) return "      ·";
    let win = 0;
    const n = Math.ceil(N / 4);
    for (let i = 0; i < n; i++) win += i % 2 ? Number(fight([a, b], null).winner === 0) : Number(fight([b, a], null).winner === 1);
    return `    ${pct(win / n)}`;
  });
  console.log(a.padEnd(18) + row.join(""));
}
for (const size of [4, 8]) {
  const wins: Record<string, number> = {};
  const how: Record<string, number> = {};
  const dmg: Record<string, number> = {};
  const byTwist: Record<string, Record<string, number>> = {};
  let time = 0;
  let out = 0;
  let kos = 0;
  let self = 0;
  const first: number[] = [];
  for (let i = 0; i < N; i++) {
    const kinds = [...ROB_KINDS, ...(size === 8 ? ROB_KINDS : [])].map((k) => ({ k, s: rnd() })).sort((x, y) => x.s - y.s).map((x) => x.k);
    const twist = [null, ...ROB_TWIST_LIST][i % (ROB_TWIST_LIST.length + 1)];
    const f = fight(kinds, twist, true);
    const k = kinds[f.winner];
    wins[k] = (wins[k] ?? 0) + 1;
    (byTwist[twist ?? "—"] ??= {})[k] = (byTwist[twist ?? "—"][k] ?? 0) + 1;
    time += f.time;
    if (f.kos[0]) first.push(f.kos[0].at);
    for (const q of f.kos) {
      kos++;
      if (q.out) out++;
      if (!q.by) self++;
      how[q.how] = (how[q.how] ?? 0) + 1;
    }
    for (const d of f.damages) dmg[kinds[Number(d.by.slice(1))]] = (dmg[kinds[Number(d.by.slice(1))]] ?? 0) + d.n;
  }
  first.sort((a, b) => a - b);
  console.log(`\n${size} машин: перемоги % ` + ROB_KINDS.map((k) => `${k} ${pct((wins[k] ?? 0) / N)}`).join("  ") + ` | бій ${(time / N).toFixed(0)} с, перший вибув на ${first[first.length >> 1]?.toFixed(0)} с`);
  console.log(`  за борт ${pct(out / kos)}% | без суперника ${pct(self / kos)}% | шкода за бій: ` + ROB_KINDS.map((k) => `${k} ${Math.round((dmg[k] ?? 0) / N / (size / 4))}`).join("  "));
  console.log("  чим: " + Object.entries(how).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${pct(n / kos)}%`).join("  "));
  if (N >= 300) for (const [t, r] of Object.entries(byTwist)) console.log(`    ${t.padEnd(7)}` + ROB_KINDS.map((k) => `${k} ${pct((r[k] ?? 0) / Object.values(r).reduce((x, y) => x + y, 0))}`).join("  "));
}
