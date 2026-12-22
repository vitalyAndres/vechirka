import { isMafia, type MafiaAction, type MafiaPrivate, type MafiaPublic, type MafiaRole, type MafiaWhy } from "@vechirka/shared";

/**
 * Розум бота в «Мафії». Бачить лише те, що й телефон гравця: газету, підозри на ТВ, свої нотатки.
 * Місто складає докази докупи, мафія підспівує більшості й береже своїх.
 */
export interface MafiaBotView {
  me: string;
  pub: MafiaPublic;
  priv: MafiaPrivate | null;
  rnd: () => number;
  /** Пам'ять бота на гру */
  mem: { hunch?: Record<string, number>; day?: number; trust?: Record<string, number>; read?: string };
}

/** Наскільки кожен схожий на мафію */
export function mafiaSuspicion(v: MafiaBotView): Map<string, number> {
  const { pub, me } = v;
  const priv = v.priv!;
  const hunch = (v.mem.hunch ??= Object.fromEntries(pub.order.map((id) => [id, v.rnd() * 0.9])));
  const trust = (v.mem.trust ??= {});
  // Газету й голоси запам'ятовуємо: назавтра їх на екрані вже не буде
  const read = `${pub.day}-${pub.morning ? "m" : ""}${pub.morning?.clues.length ?? 0}${pub.morning?.note ?? ""}`;
  if (pub.phase === "paper" && v.mem.read !== read) {
    v.mem.read = read;
    const add = (id: string, n: number) => (trust[id] = (trust[id] ?? 0) + n);
    for (const c of pub.morning!.clues) {
      if (c.kind === "among") c.ids.forEach((id) => add(id, 1.2));
      if (c.kind === "diff") c.ids.forEach((id) => add(id, 1.4));
      if (c.kind === "same") c.ids.forEach((id) => add(id, -0.8));
      if (c.kind === "safe") c.ids.forEach((id) => add(id, -0.4));
      if (c.kind === "boots") c.ids.forEach((id) => add(id, 0.4));
    }
    if (pub.morning!.note) add(pub.morning!.note, 1.2);
    if (pub.morning!.knock) add(pub.morning!.knock, 0.7);
  }
  const out = new Map<string, number>();
  for (const id of pub.alive) if (id !== me) out.set(id, (hunch[id] ?? 0) + (trust[id] ?? 0));
  const bump = (id: string, n: number) => out.has(id) && out.set(id, out.get(id)! + n);
  for (const n of priv.notes) {
    if (n.kind === "check") bump(n.target, n.mafia ? 100 : -100);
    if (n.kind === "watch" && (pub.gone[n.target]?.day === n.night && pub.gone[n.target]?.how === "killed")) n.visitors.forEach((id) => bump(id, 9));
    if (n.kind === "lamp" && n.out) bump(n.target, 0.5);
  }
  const cops = Object.entries(pub.claims).filter(([id, r]) => r === "cop" && pub.alive.includes(id));
  for (const p of pub.points) {
    const cop = cops.some(([id]) => id === p.by);
    // Слову Комісара з доказами вірять, якщо Комісар один
    bump(p.target, cop && p.why === "proof" ? (cops.length === 1 ? 5 : 1.5) : p.why === "proof" ? 0.9 : 0.35);
  }
  for (const [id, r] of Object.entries(pub.claims)) bump(id, r === priv.role && r !== "citizen" && !priv.mates.length ? 40 : -0.3);
  for (const m of priv.mates) bump(m.id, -1000);
  return out;
}

const topOf = (m: Map<string, number>, allowed?: string[]) => {
  const list = [...m].filter(([id]) => !allowed || allowed.includes(id)).sort((a, b) => b[1] - a[1]);
  return list[0] ?? null;
};

export function mafiaBotPick(v: MafiaBotView): MafiaAction | null {
  const { pub, me } = v;
  const task = v.priv?.task;
  if (!task) return null;
  const rank = mafiaSuspicion(v);
  const any = task.targets[Math.floor(v.rnd() * task.targets.length)];
  switch (task.kind) {
    case "kill": {
      const mate = v.priv!.mates.find((m) => m.pick && m.role === "don");
      if (mate?.pick && task.targets.includes(mate.pick)) return { type: "pick", target: mate.pick };
      // Хто назвався Комісаром, той довго не живе
      const loud = task.targets.find((id) => pub.claims[id] === "cop");
      return { type: "pick", target: loud && v.rnd() < 0.7 ? loud : any };
    }
    case "heal": {
      const cop = task.targets.find((id) => pub.claims[id] === "cop" && id !== me);
      return { type: "pick", target: cop && v.rnd() < 0.75 ? cop : any };
    }
    case "watch": {
      const cop = task.targets.find((id) => pub.claims[id] === "cop");
      return { type: "pick", target: cop && v.rnd() < 0.5 ? cop : any };
    }
    case "scout":
      return { type: "pick", target: any };
    default:
      return { type: "pick", target: topOf(rank, task.targets)?.[0] ?? any };
  }
}

/** Кого бот хоче вигнати; null — нікого */
export function mafiaBotVote(v: MafiaBotView, allowed?: string[]): string | null {
  const { pub, me } = v;
  const priv = v.priv!;
  const rank = mafiaSuspicion(v);
  if (isMafia(priv.role)) {
    // Мафія тисне туди, куди вже показує більшість, лише не на своїх
    const heat = new Map<string, number>();
    for (const id of pub.alive) if (id !== me && !priv.mates.some((m) => m.id === id)) heat.set(id, (rank.get(id) ?? 0) * 0.5 + pub.points.filter((p) => p.target === id).length);
    return topOf(heat, allowed)?.[0] ?? null;
  }
  const best = topOf(rank, allowed);
  if (!best) return null;
  return best[1] < (pub.day === 1 && !allowed ? 0.95 : 0.6) ? null : best[0];
}

const SOFT: MafiaWhy[] = ["quiet", "loud", "eyes", "laugh", "votes"];

export function mafiaBotPoint(v: MafiaBotView): MafiaAction | null {
  const priv = v.priv!;
  const target = priv.role === "jester" ? v.pub.alive.filter((id) => id !== v.me)[Math.floor(v.rnd() * (v.pub.alive.length - 1))] : mafiaBotVote(v);
  if (!target) return null;
  const sure = priv.notes.some((n) => (n.kind === "check" && n.target === target && n.mafia) || (n.kind === "watch" && n.visitors.includes(target) && v.pub.gone[n.target]?.how === "killed"));
  const why = sure ? "proof" : SOFT[Math.floor(v.rnd() * (v.pub.day > 1 ? 5 : 4))];
  return { type: "point", target, why };
}

/** Чи пора назватися */
export function mafiaBotClaim(v: MafiaBotView): MafiaRole | null {
  const priv = v.priv!;
  if (v.pub.claims[v.me]) return null;
  if (priv.role === "cop" && priv.notes.some((n) => n.kind === "check" && n.mafia && v.pub.alive.includes(n.target))) return "cop";
  if (isMafia(priv.role) && v.pub.day > 1 && v.rnd() < 0.12) return v.pub.setup.includes("cop") && v.rnd() < 0.5 ? "cop" : "citizen";
  if (priv.role === "jester" && v.rnd() < 0.3) return "don";
  return null;
}
