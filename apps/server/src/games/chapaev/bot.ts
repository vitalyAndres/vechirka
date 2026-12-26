import { CHAPAEV_BALL, chapaevCannon, chapaevSeatOf, discMass, discRadius, discSpeed, getChapaevArena, type ChapaevAim, type ChapaevPublic } from "@vechirka/shared";
import { simulateVolley, type Body } from "./physics.ts";

/**
 * Приціл бота: кілька прямих ударів по найближчих чужих шашках (і по знахідках) програє подумки
 * та бере найкращий — з невеликою похибкою руки.
 */
export function chapaevBotShot(pub: ChapaevPublic, me: string, rnd: () => number): ChapaevAim | null {
  const seat = chapaevSeatOf(pub.seats, me);
  if (!seat || !pub.round) return null;
  const n = pub.discs.length;
  const live = pub.discs.filter((d) => d.alive);
  const foes = live.filter((d) => d.owner !== seat.id);
  if (!foes.length) return null;
  const bodies: Body[] = pub.discs.map((d) => ({ x: d.x, y: d.y, r: discRadius(d), m: discMass(d), alive: d.alive, bomb: d.bomb }));
  const cannon = seat.discs === 0;
  if (cannon) bodies.push({ ...chapaevCannon(seat.home, pub.ring), r: CHAPAEV_BALL.r, m: CHAPAEV_BALL.m, alive: true });
  const from = cannon ? [{ disc: -1, ...bodies[n], speed: CHAPAEV_BALL.speed as number }] : live.filter((d) => d.owner === seat.id).map((d) => ({ disc: d.id, x: d.x, y: d.y, speed: discSpeed(d) }));
  const targets = [...foes, ...(cannon ? [] : pub.pickups)];
  const tries = from
    .flatMap((f) => targets.map((t) => ({ f, dist: Math.hypot(t.x - f.x, t.y - f.y), a: Math.atan2(t.y - f.y, t.x - f.x) })))
    .sort((p, q) => p.dist - q.dist)
    .slice(0, live.length > 20 ? 5 : 8);
  const opts = { arena: getChapaevArena(pub.round.arena), ring: pub.ring, wind: pub.wind, pickups: pub.pickups, ballsFrom: n };
  let best: { aim: ChapaevAim; score: number } | null = null;
  for (const t of tries) {
    const power = 0.5 + rnd() * 0.5;
    const body = t.f.disc < 0 ? n : t.f.disc;
    const v = t.f.speed * power;
    const res = simulateVolley(bodies, [{ body, vx: Math.cos(t.a) * v, vy: Math.sin(t.a) * v }], opts);
    let score = rnd() * 0.4 + res.taken.length * 0.8;
    for (const i of res.fell) if (i < n) score += pub.discs[i].owner === seat.id ? -1.1 : pub.discs[i].kind === "captain" ? 2 : 1;
    if (!best || score > best.score) {
      // Рука тремтить: чим далі ціль, тим частіше мимо
      const a = t.a + (rnd() - 0.5) * 0.16;
      best = { score, aim: { disc: t.f.disc, dx: Math.cos(a), dy: Math.sin(a), power: Math.min(1, power * (0.92 + rnd() * 0.16)) } };
    }
  }
  return best?.aim ?? null;
}
