// Ground data for the 2D terrain shader: colour, height/coast and ownership maps (one texel per tile).
import { fbm2, vnoise } from './noise.js';

const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const SAND = hex('#d9c08a'), WETSAND = hex('#b49a6a'), GRASS1 = hex('#62953c'), GRASS2 = hex('#7ea245'), DRY = hex('#b0a45e'),
  MEADOW = hex('#a8b553'), DARKG = hex('#57823a'), ROCK = hex('#9c8f7b'), SEABED = hex('#6f8c78'), DEEP = hex('#2e4d58'), FOREST = hex('#4f7a33');
const lerp = (a, b, t) => { t = Math.max(0, Math.min(1, t)); a[0] += (b[0] - a[0]) * t; a[1] += (b[1] - a[1]) * t; a[2] += (b[2] - a[2]) * t; return a; };

function canvas(W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }

export function buildGround(map) {
  const { W, H } = map;
  const hc = (x, y) => (map.cornerH(x, y) + map.cornerH(x + 1, y) + map.cornerH(x, y + 1) + map.cornerH(x + 1, y + 1)) / 4;
  const col = canvas(W, H), dat = canvas(W, H), own = canvas(W, H);
  const ci = col.getContext('2d').createImageData(W, H), di = dat.getContext('2d').createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, v = hc(x, y);
    const gx = hc(Math.min(W - 1, x + 1), y) - hc(Math.max(0, x - 1), y), gy = hc(x, Math.min(H - 1, y + 1)) - hc(x, Math.max(0, y - 1));
    const slope = Math.hypot(gx, gy) / 2;
    const n1 = fbm2(x * 0.08, y * 0.08, 3, 21), n2 = vnoise(x * 0.5, y * 0.5, 9);
    let c;
    if (v <= 0.02) c = lerp(lerp(SAND.slice(), SEABED, -v * 2.2), DEEP, -v / 3);
    else if (v < 0.3) c = lerp(WETSAND.slice(), SAND, v / 0.2);
    else {
      c = lerp(GRASS1.slice(), GRASS2, n1);
      const pch = vnoise(x * 0.18 + 7, y * 0.18, 4);
      if (pch > 0.62) lerp(c, MEADOW, (pch - 0.62) * 4 * 0.6); else if (pch < 0.3) lerp(c, DARKG, (0.3 - pch) * 2.5);
      const td = map.treeDensity[i];
      if (td > 0.1) lerp(c, FOREST, Math.min(0.75, td));
      lerp(c, DRY, Math.max(0, Math.min(0.6, (v - 1.6) * 0.5 + (n2 - 0.5) * 0.3)));
      if (v < 0.42) lerp(c, SAND, (0.42 - v) / 0.12);
      lerp(c, ROCK, Math.max(0, Math.min(0.8, (slope - 0.25) * 2.5)));
    }
    ci.data[i * 4] = c[0] * 255; ci.data[i * 4 + 1] = c[1] * 255; ci.data[i * 4 + 2] = c[2] * 255; ci.data[i * 4 + 3] = 255;
    di.data[i * 4] = Math.max(0, Math.min(255, (v + 8) / 16 * 255));
    di.data[i * 4 + 1] = Math.max(0, Math.min(255, (Math.max(-16, Math.min(16, map.sd[i])) + 16) / 32 * 255));
    di.data[i * 4 + 2] = map.treeDensity[i] * 255;
    di.data[i * 4 + 3] = 255;
  }
  col.getContext('2d').putImageData(ci, 0, 0); dat.getContext('2d').putImageData(di, 0, 0);
  return { col, dat, own };
}

export function paintOwnership(own, map, isOwned, highlight) {
  const { W, H } = map, ctx = own.getContext('2d'), im = ctx.createImageData(W, H);
  const cache = new Map();
  for (let i = 0; i < W * H; i++) {
    const r = map.region[i];
    let o = cache.get(r); if (o === undefined) { o = r && isOwned(r) ? 255 : 0; cache.set(r, o); }
    im.data[i * 4] = o; im.data[i * 4 + 1] = r && r === highlight ? 255 : 0; im.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
}
