// Townsfolk walking the streets between homes, the bazaar and work.
export class Walkers {
  constructor(game) { this.g = game; this.list = []; this.spawnT = 0; this.seed = 1; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  roads() {
    if (!this.cache || this.cacheN !== this.g.sim.s.b.length) {
      this.cache = this.g.sim.s.b.filter(b => b.type === 'road' && this.g.sim.ownedId(b.r)); this.cacheN = this.g.sim.s.b.length;
    }
    return this.cache;
  }
  next(w) {
    const g = this.g, opts = [];
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const x = w.tx + dx, y = w.ty + dy;
      if (g.isRoad(x, y) && !(x === w.px && y === w.py)) opts.push([x, y]);
    }
    if (!opts.length) { if (g.isRoad(w.px, w.py)) opts.push([w.px, w.py]); else return false; }
    const [x, y] = opts[(this.rnd() * opts.length) | 0];
    w.px = w.tx; w.py = w.ty; w.tx = x; w.ty = y; w.k = 0;
    return true;
  }
  update(dt) {
    const g = this.g, roads = this.roads();
    const target = Math.min(90, Math.floor(roads.length * 0.35));
    this.spawnT -= dt;
    if (this.list.length < target && this.spawnT <= 0 && roads.length) {
      this.spawnT = 0.25;
      const r = roads[(this.rnd() * roads.length) | 0];
      const w = { tx: r.x, ty: r.y, px: r.x, py: r.y, k: 1, steps: 8 + (this.rnd() * 25) | 0, sp: 0.55 + this.rnd() * 0.35,
        ox: (this.rnd() - 0.5) * 0.4, oy: (this.rnd() - 0.5) * 0.4, ph: this.rnd() * 6 };
      w.ob = g.world.add('walker_' + ((this.rnd() * 6) | 0), r.x + 0.5, r.y + 0.5, r.x + r.y + 1, { scale: 1.5 });
      if (w.ob) { w.ob.walker = true; this.list.push(w); }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i];
      w.k += dt * w.sp;
      if (w.k >= 1) {
        if (--w.steps <= 0 || !g.isRoad(w.tx, w.ty) || !this.next(w)) { g.world.remove(w.ob); this.list.splice(i, 1); continue; }
      }
      const x = w.px + (w.tx - w.px) * w.k + 0.5 + w.ox, y = w.py + (w.ty - w.py) * w.k + 0.5 + w.oy;
      g.world.move(w.ob, x, y, x + y, Math.abs(Math.sin(w.k * Math.PI * 2 + w.ph)) * -1.2);
      const dir = (w.tx - w.px) - (w.ty - w.py); if (dir) w.ob.flip = dir < 0;
      if (w.ob.sprite) w.ob.sprite.scale.x = (w.ob.flip ? -1 : 1) * w.ob.scale;
    }
  }
}
