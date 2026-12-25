import { MOVE, MV_TURN, MV_X, mvSpan } from "@vechirka/shared";
import type { Thing, TruckWorld } from "./world.ts";

/** Бот дивиться на обрис купи й шукає, куди річ ляже найнижче. Рука в нього трохи тремтить */
export class MoveBot {
  private plan: { id: number; x: number; a: number; err: number; thinkAt: number; cutAt: number } | null = null;
  constructor(
    readonly id: string,
    private rnd: () => number,
    /** 0 — рівна рука, 1 — після весілля */
    private shake = 0.35,
  ) {}

  update(w: TruckWorld, t: Thing, roles: { move: boolean; turn: boolean }): boolean {
    if (this.plan?.id !== t.id) this.plan = { id: t.id, x: t.x0, a: t.a0, err: (this.rnd() - 0.5) * 2 * this.shake, thinkAt: w.time + 0.6 + this.rnd() * 0.5, cutAt: this.rnd() < 0.3 && !t.item.fragile ? 0 : Infinity };
    const p = this.plan;
    if (w.time > p.thinkAt) {
      p.thinkAt = w.time + 1.3;
      const best = this.choose(w, t);
      p.x = best.x + p.err * 2.2;
      p.a = best.a + p.err * 0.45;
    }
    if (roles.move) t.tx += Math.max(-0.12, Math.min(0.12, p.x - t.tx));
    if (roles.turn) t.ta += Math.max(-0.05, Math.min(0.05, p.a - t.ta));
    const pos = t.body.getPosition();
    if (roles.move && Math.abs(pos.x - p.x) < 0.3 && Math.abs(t.body.getAngle() - p.a) < 0.08 && w.time > p.thinkAt - 0.9) {
      if (p.cutAt === 0) p.cutAt = w.time + 0.4 + this.rnd();
      if (w.time > p.cutAt) return true;
    }
    return false;
  }

  private choose(w: TruckWorld, t: Thing) {
    const sky = w.skyline();
    const n = sky.length;
    const dx = (MOVE.bedR - MOVE.bedL) / (n - 1);
    let best = { x: t.x0, a: t.a0, cost: Infinity };
    for (let q = -2; q <= 2; q++) {
      const a = (q * Math.PI) / 2;
      if (Math.abs(a - t.a0) > MV_TURN) continue;
      const [l, r, d, u] = mvSpan(t.item, a, w.scale);
      for (let x = Math.max(MV_X[0], MOVE.bedL + l + 0.1); x <= Math.min(MV_X[1], MOVE.bedR - r - 0.1); x += dx) {
        const i0 = Math.max(0, Math.floor((x - l - MOVE.bedL) / dx));
        const i1 = Math.min(n - 1, Math.ceil((x + r - MOVE.bedL) / dx));
        let top = 0;
        let sum = 0;
        for (let i = i0; i <= i1; i++) {
          top = Math.max(top, sky[i]);
          sum += sky[i];
        }
        const gap = top - sum / (i1 - i0 + 1);
        // Ніжки вниз і догори дном однаково високі, але стоїть краще те, що ширше
        const cost = top + d + u + gap * 1.4 + (q === 0 ? 0 : 0.15) + ((d + u) / (l + r)) * 0.5 + Math.abs(x - t.tx) * 0.02;
        if (cost < best.cost) best = { x, a, cost };
      }
    }
    return best;
  }
}
