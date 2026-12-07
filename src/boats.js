import { Sprite } from 'pixi.js';
import { isoX, isoY } from './iso.js';
import { mulberry32 } from './noise.js';

// Ambient sea traffic: caiques and galleys sailing the Bosphorus, Golden Horn and Marmara.
export class Boats {
  constructor(game, scene) {
    this.map = game.map;
    const r = this.r = mulberry32(5);
    const map = this.map;
    this.sea = [];
    for (let y = 2; y < map.H - 2; y += 2) for (let x = 2; x < map.W - 2; x += 2) if (map.sd[y * map.W + x] < -1.6) this.sea.push([x + 0.5, y + 0.5]);
    this.list = [];
    this.layer = game.world.boatsLayer; this.tex = game.world.tex;
    const mk = (kind, n, speed) => {
      for (let i = 0; i < n; i++) {
        const [x, z] = this.pickNear(null);
        const b = { kind, x, z, hd: r() * 6.28, speed: speed * (0.7 + r() * 0.6), ph: r() * 6, sp: new Sprite(this.tex[kind + '_0']) };
        b.tg = this.pickNear(b);
        this.layer.addChild(b.sp);
        this.list.push(b);
      }
    };
    mk('boat', 70, 0.9);
    mk('galley', 14, 1.4);
  }
  pickNear(b) {
    const r = this.r;
    for (let k = 0; k < 40; k++) {
      let p;
      if (!b) {
        // spawn: 70% around the Golden Horn mouth / Bosphorus
        if (r() < 0.7) { const c = this.map.meta.landmarks.maidenstower; p = [c[0] + (r() - 0.5) * 120, c[1] + (r() - 0.5) * 120]; if (!this.isSea(p[0], p[1], 1.5)) continue; }
        else p = this.sea[(r() * this.sea.length) | 0];
        return p;
      }
      const a = r() * 6.28, d = 6 + r() * 30;
      p = [b.x + Math.cos(a) * d, b.z + Math.sin(a) * d];
      if (this.isSea(p[0], p[1], 1.5) && this.clear(b.x, b.z, p[0], p[1])) return p;
    }
    return [b ? b.x : 200, b ? b.z : 400];
  }
  isSea(x, z, m = 1) {
    const ix = Math.floor(x), iz = Math.floor(z);
    if (ix < 1 || iz < 1 || ix >= this.map.W - 1 || iz >= this.map.H - 1) return false;
    return this.map.sd[iz * this.map.W + ix] < -m;
  }
  clear(x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    for (let t = 0; t <= L; t += 0.7) if (!this.isSea(x0 + (x1 - x0) * t / L, z0 + (z1 - z0) * t / L, 0.8)) return false;
    return true;
  }
  update(dt, time) {
    for (const b of this.list) {
      const dx = b.tg[0] - b.x, dz = b.tg[1] - b.z, d = Math.hypot(dx, dz);
      if (d < 1) b.tg = this.pickNear(b);
      const want = Math.atan2(dx, dz);
      let diff = want - b.hd; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      b.hd += Math.max(-1, Math.min(1, diff)) * dt * 0.9;
      const sp = b.speed * (Math.abs(diff) > 1 ? 0.4 : 1);
      const nx = b.x + Math.sin(b.hd) * sp * dt, nz = b.z + Math.cos(b.hd) * sp * dt;
      if (this.isSea(nx, nz, 0.6)) { b.x = nx; b.z = nz; } else { b.hd += dt * 2; b.tg = this.pickNear(b); }
      // the baked sprites face 8 headings; pick the nearest one
      const k = ((Math.round((b.hd + Math.PI) / (Math.PI / 4)) % 8) + 8) % 8;
      const name = b.kind + '_' + k;
      if (b.name !== name) { b.sp.texture = this.tex[name]; b.name = name; }
      b.sp.position.set(isoX(b.x, b.z), isoY(b.x, b.z) + Math.sin(time * 1.7 + b.ph) * 0.8);
      b.sp.zIndex = b.x + b.z;
    }
    this.layer.sortableChildren = true;
  }
}
