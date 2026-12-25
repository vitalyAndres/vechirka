/** Імена над головами: розсуває ті, що налізли одне на одне, і плавно, щоб не стрибали */
export class Tags {
  private at = new Map<string, { x: number; y: number }>();
  private lift = new Map<string, number>();
  private size = new Map<HTMLElement, [number, number]>();
  private n = 0;
  clear() {
    this.at.clear();
    // Розмір питаємо зрідка: він змінюється лише з вікном чи галочкою біля імені
    if (this.n++ % 40 === 0) this.size.clear();
  }
  /** Нова сцена: нікого не везти зі старого місця */
  reset() {
    this.at.clear();
    this.lift.clear();
  }
  put(id: string, x: number, y: number) {
    this.at.set(id, { x, y });
  }
  flush(labels: Map<string, HTMLElement>, width: number, dt: number, top = 0) {
    const soft = 1 - Math.exp(-9 * dt);
    const set: { l: number; r: number; t: number; b: number }[] = [];
    const list = [...this.at].filter(([id]) => labels.has(id)).sort((a, b) => b[1].y - a[1].y || a[1].x - b[1].x);
    for (const [id, p] of list) {
      const el = labels.get(id)!;
      let s = this.size.get(el);
      if (!s) this.size.set(el, (s = [el.offsetWidth, el.offsetHeight]));
      const [w, h] = s;
      const x = Math.min(width - w / 2 - 2, Math.max(w / 2 + 2, p.x));
      let y = Math.max(top + h, p.y);
      if (el.classList.contains("wg-tag"))
        for (let i = 0; i < 8; i++) {
          const hit = set.find((q) => x - w / 2 < q.r - 2 && x + w / 2 > q.l + 2 && y - h < q.b && y > q.t);
          if (!hit) break;
          y = hit.t - 1;
        }
      set.push({ l: x - w / 2, r: x + w / 2, t: y - h, b: y });
      const want = y - p.y;
      const was = this.lift.get(id) ?? want;
      const lift = was + (want - was) * soft;
      this.lift.set(id, lift);
      el.style.opacity = "1";
      el.style.transform = `translate(${x.toFixed(1)}px, ${(p.y + lift).toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const [id, el] of labels)
      if (!this.at.has(id)) {
        el.style.opacity = "0";
        this.lift.delete(id);
      }
  }
}
