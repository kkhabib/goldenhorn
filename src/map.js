// Map data: real Istanbul coastline (district boundaries, OSM-derived) rasterised to a tile grid.
import { mulberry32, fbm2 } from './noise.js';

export class GameMap {
  async load(base) {
    const [meta, bin] = await Promise.all([
      fetch(base + 'data/meta.json?v=1').then(r => r.json()),
      fetch(base + 'data/regions.png?v=1').then(r => r.blob()).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })),
    ]);
    this.meta = meta;
    this.W = meta.W; this.H = meta.H;
    const cv = document.createElement('canvas'); cv.width = this.W; cv.height = this.H;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(bin, 0, 0);
    const px = ctx.getImageData(0, 0, this.W, this.H).data;
    this.region = new Uint8Array(this.W * this.H);
    for (let i = 0; i < this.region.length; i++) this.region[i] = px[i * 4];
    this.regions = meta.regions;
    this.regionByKey = {}; this.regionById = {};
    for (const r of meta.regions) { this.regionByKey[r.key] = r; this.regionById[r.id] = r; }
    this.build();
  }

  idx(x, y) { return y * this.W + x; }
  inside(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  isLand(x, y) { return this.inside(x, y) && this.region[y * this.W + x] > 0; }
  regionAt(x, y) { return this.inside(x, y) ? this.region[y * this.W + x] : 0; }

  build() {
    const { W, H } = this;
    const N = W * H;
    // signed distance (cells): + inland, - at sea. two-pass chamfer on each side.
    const dl = chamfer(W, H, i => this.region[i] > 0);
    const ds = chamfer(W, H, i => this.region[i] === 0);
    const sd = new Float32Array(N);
    for (let i = 0; i < N; i++) sd[i] = this.region[i] > 0 ? dl[i] - 0.5 : -(ds[i] - 0.5);
    this.sd = sd;

    // islands region ids
    const islandKeys = ['kinaliada','burgazada','heybeliada','buyukada','sedefadasi','yassiada','sivriada','kasikadasi','tavsanadasi'];
    this.islandIds = new Set(islandKeys.map(k => this.regionByKey[k]?.id).filter(Boolean));

    // corner heights (W+1)x(H+1)
    const CW = W + 1, CH = H + 1;
    const h = new Float32Array(CW * CH);
    const cell = (x, y) => sd[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))];
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const s = (cell(x - 1, y - 1) + cell(x, y - 1) + cell(x - 1, y) + cell(x, y)) / 4;
      let v;
      if (s > 0) {
        const t = Math.min(s, 14) / 14;
        const hills = fbm2(x * 0.045, y * 0.045, 4, 11);           // seven hills-ish undulation
        const ridges = fbm2(x * 0.12 + 40, y * 0.12, 3, 5);
        v = 0.12 + Math.pow(t, 0.8) * (1.0 + hills * 2.4) + ridges * 0.35 * t + Math.min(s, 1.2) * 0.15;
        v = Math.max(0.12, v);
      } else {
        const d = Math.min(-s, 12);
        v = -0.25 - d * 0.32 - Math.max(0, d - 3) * 0.15;
      }
      h[y * CW + x] = v;
    }
    // smooth heights a little
    for (let pass = 0; pass < 2; pass++) {
      const c = h.slice();
      for (let y = 1; y < CH - 1; y++) for (let x = 1; x < CW - 1; x++) {
        const i = y * CW + x;
        const avg = (c[i - 1] + c[i + 1] + c[i - CW] + c[i + CW] + c[i] * 2) / 6;
        // keep coast crossing where sd says
        h[i] = (c[i] > 0) === (avg > 0) ? avg : c[i];
      }
    }
    this.CW = CW; this.CH = CH; this.h = h;

    // trees: forest density by noise, away from coast, not inside the walled city core
    this.treeDensity = new Float32Array(N);
    const rnd = mulberry32(7);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (sd[i] < 0.6) continue;
      const f = fbm2(x * 0.06 + 100, y * 0.06 - 30, 4, 3);
      let d = (f - 0.45) * 3 + (rnd() - 0.5) * 0.25;
      this.treeDensity[i] = Math.max(0, Math.min(1, d));
    }
  }

  cornerH(x, y) { return this.h[Math.min(this.CH - 1, Math.max(0, y)) * this.CW + Math.min(this.CW - 1, Math.max(0, x))]; }

  // bilinear terrain height at world position
  heightAt(wx, wz) {
    const x = Math.max(0, Math.min(this.W - 0.001, wx)), z = Math.max(0, Math.min(this.H - 0.001, wz));
    const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
    const a = this.cornerH(x0, z0), b = this.cornerH(x0 + 1, z0), c = this.cornerH(x0, z0 + 1), d = this.cornerH(x0 + 1, z0 + 1);
    return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
  }

  // footprint stats for a rect of tiles
  footprint(x, y, w, d) {
    let min = Infinity, max = -Infinity, land = true, region = -1, sameRegion = true;
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const v = this.cornerH(x + i, y + j); if (v < min) min = v; if (v > max) max = v;
    }
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const r = this.regionAt(x + i, y + j);
      if (!r) land = false;
      if (region === -1) region = r; else if (r !== region) sameRegion = false;
    }
    return { min, max, land, region, sameRegion };
  }

  touchesSea(x, y, w, d) {
    // returns direction to sea (dx, dy) or null
    const cands = [];
    for (let i = 0; i < w; i++) { cands.push([x + i, y - 1, 0, -1]); cands.push([x + i, y + d, 0, 1]); }
    for (let j = 0; j < d; j++) { cands.push([x - 1, y + j, -1, 0]); cands.push([x + w, y + j, 1, 0]); }
    for (const [cx, cy, dx, dy] of cands) if (this.inside(cx, cy) && !this.isLand(cx, cy)) return [dx, dy];
    return null;
  }
}

function chamfer(W, H, isSrc) {
  const N = W * H, INF = 1e6, d = new Float32Array(N);
  for (let i = 0; i < N; i++) d[i] = isSrc(i) ? INF : 0;
  const a = 1, b = Math.SQRT2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let v = d[i]; if (!v) continue;
    if (x > 0) v = Math.min(v, d[i - 1] + a);
    if (y > 0) { v = Math.min(v, d[i - W] + a); if (x > 0) v = Math.min(v, d[i - W - 1] + b); if (x < W - 1) v = Math.min(v, d[i - W + 1] + b); }
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; let v = d[i]; if (!v) continue;
    if (x < W - 1) v = Math.min(v, d[i + 1] + a);
    if (y < H - 1) { v = Math.min(v, d[i + W] + a); if (x < W - 1) v = Math.min(v, d[i + W + 1] + b); if (x > 0) v = Math.min(v, d[i + W - 1] + b); }
    d[i] = v;
  }
  return d;
}
