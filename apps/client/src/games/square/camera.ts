/** Камера над двором: без повороту вбік, тож рядок екрана — це рядок землі, і текстуру можна класти смужками */
const EYE = { y: 15.6, z: 10 };
const LOOK = { y: 0.2, z: 0.4 };
const len = Math.hypot(LOOK.y - EYE.y, LOOK.z - EYE.z);
const FY = (LOOK.y - EYE.y) / len;
const FZ = (LOOK.z - EYE.z) / len;

export interface Spot {
  x: number;
  y: number;
  /** Пікселів у метрі на цій відстані */
  s: number;
}

export class Camera {
  private f = 1000;
  private cx = 0;
  private cy = 0;
  w = 0;
  h = 0;

  private raw(x: number, y: number, z: number) {
    const dy = y - EYE.y;
    const dz = z - EYE.z;
    const depth = dy * FY + dz * FZ;
    return { x: x / depth, y: (dz * FY - dy * FZ) / depth, d: depth };
  }

  /** Поле з запасом має вміститися: унизу — підписи, угорі — м'яч у польоті */
  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    const near = this.raw(8.6, 6, 0);
    const far = this.raw(0, -5, 3.7);
    const up = Math.min(far.y, near.y);
    const down = Math.max(far.y, near.y);
    this.f = Math.min((w * 0.96) / (near.x * 2), (h * 0.97) / (down - up));
    this.cx = w / 2;
    this.cy = h * 0.985 - down * this.f;
  }

  at(x: number, y: number, z = 0): Spot {
    const r = this.raw(x, y, z);
    return { x: this.cx + r.x * this.f, y: this.cy + r.y * this.f, s: this.f / r.d };
  }

  /** Який рядок землі видно на цьому рядку екрана (null — вище за обрій) */
  ground(sy: number): { y: number; s: number } | null {
    const k = (this.cy - sy) / this.f;
    // (dy·FZ − dz·FY) = k·(dy·FY + dz·FZ), де dz = −EYE.z
    const dz = -EYE.z;
    const dy = (dz * (k * FZ + FY)) / (FZ - k * FY);
    const depth = dy * FY + dz * FZ;
    if (!(depth > 0) || depth > 200) return null;
    return { y: dy + EYE.y, s: this.f / depth };
  }
}
