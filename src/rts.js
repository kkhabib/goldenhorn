// Real-time strategy simulation: villagers, resource nodes, buildings, training, ages, fog of war.
import { BLD, UNITS, AGES, GATHER, NODE_RES, NODE_AMT, CARRY, RES, POP_MAX, GOALS } from './rts-data.js';
import { mulberry32 } from './noise.js';

export const SAVE_KEY_RTS = 'goldenhorn-rts-v1';
const NCELL = 8;
const DIRS8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export class RTS {
  constructor(map) {
    this.map = map; const N = map.W * map.H;
    this.occ = new Int32Array(N);
    this.vis = new Uint8Array(N); this.explored = new Uint8Array(N);
    this.listeners = [];
    // A* scratch
    this.g = new Float32Array(N); this.came = new Int32Array(N); this.seen = new Int32Array(N); this.epoch = 1;
  }
  on(f) { this.listeners.push(f); }
  emit(t, d) { if (!this.silent) for (const f of this.listeners) f(t, d); }

  // ---------- resource nodes (deterministic from the map) ----------
  genNodes(start) {
    const map = this.map, r = mulberry32(42), nodes = this.nodes = [];
    for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
      const i = y * map.W + x, d = map.treeDensity[i];
      let n = 0;
      if (d > 0.25) n = r() < d * 0.75 ? (d > 0.7 ? 2 : 1) : 0;
      else if (map.sd[i] > 1 && r() < 0.012) n = 1;
      for (let k = 0; k < n; k++) {
        const tx = x + 0.15 + r() * 0.7, tz = y + 0.15 + r() * 0.7, h = map.heightAt(tx, tz);
        const kind = r(), s = 0.8 + r() * 0.6, v = r(), t1 = r(), t2 = r(), vi = (r() * 6) | 0, flip = r() < 0.5;
        if (h < 0.2) continue;
        nodes.push({ kind: 'tree', x: tx, y: tz, amt: NODE_AMT.tree, sp: kind < 0.25 ? 'cy_' + vi : kind < 0.58 ? 'rd_' + vi : kind < 0.78 ? 'pn_' + vi : kind < 0.9 ? 'pf_' + (vi % 3) : 'bt_' + (vi % 3), s, v, t1, t2, flip });
      }
    }
    // stone, gold and fruit: guaranteed patches near the start, then scattered over the land
    const r2 = mulberry32(777);
    const land = (x, y, m = 1.5) => map.inside(x | 0, y | 0) && map.sd[(y | 0) * map.W + (x | 0)] > m && map.heightAt(x, y) > 0.3;
    const patch = (kind, cx, cy, n, spread) => {
      let made = 0;
      for (let t = 0; t < n * 12 && made < n; t++) {
        const a = r2() * 6.28, d = Math.sqrt(r2()) * spread, x = Math.floor(cx + Math.cos(a) * d) + 0.5, y = Math.floor(cy + Math.sin(a) * d) + 0.5;
        if (!land(x, y) || nodes.some(o => o.kind !== 'tree' && Math.abs(o.x - x) < 0.6 && Math.abs(o.y - y) < 0.6)) continue;
        nodes.push({ kind, x, y, amt: NODE_AMT[kind], sp: kind + '_' + ((r2() * 3) | 0), s: 1, flip: r2() < 0.5 }); made++;
      }
    };
    const ring = (dist) => { for (let t = 0; t < 60; t++) { const a = r2() * 6.28, x = start[0] + Math.cos(a) * dist, y = start[1] + Math.sin(a) * dist; if (land(x, y, 3)) return [x, y]; } return [start[0] + dist, start[1]]; };
    patch('berry', ...ring(7), 6, 1.8);
    patch('stone', ...ring(11), 5, 1.5);
    patch('gold', ...ring(13), 6, 1.6);
    patch('gold', ...ring(22), 6, 1.6);
    patch('stone', ...ring(24), 5, 1.5);
    patch('berry', ...ring(18), 5, 1.8);
    for (let k = 0; k < 220; k++) {
      const x = r2() * map.W, y = r2() * map.H; if (!land(x, y, 3)) continue;
      const q = r2(); patch(q < 0.35 ? 'stone' : q < 0.7 ? 'gold' : 'berry', x, y, q < 0.7 ? 5 : 5, 1.6);
    }
    // index
    this.ncell = new Map();
    nodes.forEach((o, i) => { o.i = i; const key = ((o.x / NCELL) | 0) + ',' + ((o.y / NCELL) | 0); let c = this.ncell.get(key); if (!c) this.ncell.set(key, c = []); c.push(i); });
  }
  nearestNode(x, y, kinds, maxR = 12, skip = -1) {
    let best = -1, bd = maxR * maxR;
    const cx0 = ((x - maxR) / NCELL) | 0, cx1 = ((x + maxR) / NCELL) | 0, cy0 = ((y - maxR) / NCELL) | 0, cy1 = ((y + maxR) / NCELL) | 0;
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const c = this.ncell.get(cx + ',' + cy); if (!c) continue;
      for (const i of c) {
        const o = this.nodes[i]; if (o.amt <= 0 || i === skip || !kinds.includes(o.kind)) continue;
        if (!this.explored[((o.y | 0) * this.map.W) + (o.x | 0)]) continue;
        const d = (o.x - x) ** 2 + (o.y - y) ** 2; if (d < bd) { bd = d; best = i; }
      }
    }
    return best;
  }
  nodeAt(x, y, r = 0.7) {
    const c = this.ncell.get(((x / NCELL) | 0) + ',' + ((y / NCELL) | 0));
    let best = -1, bd = r * r;
    for (const cx of [-1, 0, 1]) for (const cy of [-1, 0, 1]) {
      const cc = this.ncell.get((((x / NCELL) | 0) + cx) + ',' + (((y / NCELL) | 0) + cy)); if (!cc) continue;
      for (const i of cc) { const o = this.nodes[i]; if (o.amt <= 0) continue; const d = (o.x - x) ** 2 + (o.y - y) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    return best;
  }

  // ---------- state ----------
  newGame(start) {
    this.s = { v: 2, t: 0, real: Date.now(), res: { food: 200, wood: 250, stone: 150, gold: 100 }, age: 0, aging: null,
      units: [], b: [], nextId: 1, nodeAmt: {}, goal: 0, start };
    this.index();
    const tc = this.place('kervansaray', Math.round(start[0]) - 1, Math.round(start[1]) - 1, 0, { free: true, done: true, force: true });
    const b = tc.b;
    for (let k = 0; k < 4; k++) this.spawn('villager', b);
    this.updateFog(true);
  }
  load(data) {
    this.s = data;
    for (const [i, a] of Object.entries(data.nodeAmt || {})) if (this.nodes[i]) this.nodes[i].amt = a;
    this.index();
    if (data.explored) this.unpackExplored(data.explored);
    this.updateFog(true);
  }
  index() {
    this.occ.fill(0); this.byId = new Map();
    for (const k of this.blocked || []) this.occ[k] = -1;
    for (const b of this.s.b) { this.byId.set(b.id, b); this.stamp(b, BLD[b.type].field ? -2 - b.id : b.id); }
    for (const u of this.s.units) { this.byId.set(u.id, u); u.path = null; }
  }
  get units() { return this.s.units; }
  blockCell(x, y) { if (this.map.inside(x, y)) this.occ[y * this.map.W + x] = -1; }
  stamp(b, v) { for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) this.occ[(b.y + j) * this.map.W + b.x + i] = v; }
  countDone(type) { let n = 0; for (const b of this.s.b) if (b.type === type && b.done) n++; return n; }
  popCap() { let p = 0; for (const b of this.s.b) if (b.done) p += BLD[b.type].pop || 0; return Math.min(POP_MAX, p); }
  pop() { return this.s.units.length + this.s.b.reduce((n, b) => n + (b.queue?.length && b.queue[0].t > 0 ? 0 : 0), 0); }
  affordable(cost) { return Object.entries(cost).every(([k, v]) => this.s.res[k] >= v); }
  pay(cost, sign = -1) { for (const [k, v] of Object.entries(cost)) this.s.res[k] += v * sign; }
  unlocked(type) { return (BLD[type].age || 0) <= this.s.age; }

  // ---------- placement ----------
  dims(type, rot) { const [w, d] = BLD[type].size; return rot % 2 ? [d, w] : [w, d]; }
  check(type, x, y, rot = 0, opts = {}) {
    const def = BLD[type], [w, d] = this.dims(type, rot), m = this.map;
    if (x < 0 || y < 0 || x + w > m.W || y + d > m.H) return { ok: false, why: 'Outside the map' };
    if (!opts.force && !this.unlocked(type)) return { ok: false, why: `Needs the ${AGES[def.age].name}` };
    const fp = m.footprint(x, y, w, d);
    if (!fp.land) return { ok: false, why: 'Must be on land' };
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const k = (y + j) * m.W + x + i;
      if (this.occ[k]) return { ok: false, why: 'Space is taken' };
      if (!opts.force && !this.explored[k]) return { ok: false, why: 'Explore this land first' };
    }
    for (const n of this.nodesIn(x, y, w, d)) if (this.nodes[n].kind !== 'tree') return { ok: false, why: 'Resources are in the way' };
    if (fp.max - fp.min > (w * d > 1 ? 1.4 : 1.1)) return { ok: false, why: 'Ground is too steep here' };
    let sea = null;
    if (def.coast) { sea = m.touchesSea(x, y, w, d); if (!sea) return { ok: false, why: 'Must stand on the shore' }; }
    if (def.unique && this.s.b.some(b => b.type === type)) return { ok: false, why: 'Only one can be built' };
    if (!opts.free && !this.affordable(def.cost)) return { ok: false, why: 'Not enough resources', poor: true };
    return { ok: true, sea };
  }
  nodesIn(x, y, w, d) {
    const out = [];
    for (let cy = ((y - 1) / NCELL) | 0; cy <= ((y + d + 1) / NCELL | 0); cy++) for (let cx = ((x - 1) / NCELL) | 0; cx <= ((x + w + 1) / NCELL | 0); cx++) {
      const c = this.ncell.get(cx + ',' + cy); if (!c) continue;
      for (const i of c) { const o = this.nodes[i]; if (o.amt > 0 && o.x >= x && o.x < x + w && o.y >= y && o.y < y + d) out.push(i); }
    }
    return out;
  }
  place(type, x, y, rot = 0, opts = {}) {
    const c = this.check(type, x, y, rot, opts); if (!c.ok) return c;
    const def = BLD[type];
    if (!opts.free) this.pay(def.cost);
    if (c.sea) rot = c.sea[1] === 1 ? 0 : c.sea[0] === 1 ? 1 : c.sea[1] === -1 ? 2 : 3;
    const [w, d] = this.dims(type, rot);
    for (const n of this.nodesIn(x, y, w, d)) this.depleteNode(n);
    const b = { id: this.s.nextId++, type, x, y, w, d, rot, done: !!opts.done, prog: opts.done ? 1 : 0, v: (Math.random() * 4) | 0, queue: [] };
    if (def.food) b.food = def.food;
    if (def.fish) b.fish = def.fish;
    this.s.b.push(b); this.byId.set(b.id, b);
    if (!def.field) this.stamp(b, b.id); else this.stamp(b, -2 - b.id); // fields are walkable
    this.emit('badd', b);
    return { ok: true, b };
  }
  remove(b, refund = false) {
    this.stamp(b, 0);
    this.s.b.splice(this.s.b.indexOf(b), 1); this.byId.delete(b.id);
    if (refund && !b.done) this.pay(BLD[b.type].cost, 1);
    for (const u of this.s.units) if (u.task.bid === b.id) this.setIdle(u);
    this.emit('bremove', b);
  }
  depleteNode(i) { const o = this.nodes[i]; if (o.amt <= 0) return; o.amt = 0; this.s.nodeAmt[i] = 0; this.emit('node', o); }

  // ---------- units ----------
  spawn(type, from) {
    const spot = this.freeAround(from) || [from.x + from.w + 0.5, from.y + from.d + 0.5];
    const u = { id: this.s.nextId++, type, x: spot[0], y: spot[1], task: { k: 'idle' }, carry: null, dir: 1, anim: 'idle' };
    this.s.units.push(u); this.byId.set(u.id, u);
    this.emit('uadd', u);
    if (from.rally) this.command([u], from.rally);
    return u;
  }
  freeAround(b) {
    const r = mulberry32(this.s.nextId * 31 + 7);
    for (let ring = 0; ring < 4; ring++) {
      const cands = [];
      for (let i = -1 - ring; i <= b.w + ring; i++) for (let j = -1 - ring; j <= b.d + ring; j++) {
        if (i >= 0 && i < b.w && j >= 0 && j < b.d) continue;
        if (Math.max(i < 0 ? -i : i - b.w + 1, j < 0 ? -j : j - b.d + 1) !== ring + 1) continue;
        if (this.passable(b.x + i, b.y + j)) cands.push([b.x + i + 0.3 + r() * 0.4, b.y + j + 0.3 + r() * 0.4]);
      }
      // prefer the front (south-east) side
      cands.sort((a, c) => (c[0] + c[1]) - (a[0] + a[1]));
      if (cands.length) return cands[Math.min(cands.length - 1, (r() * 3) | 0)];
    }
    return null;
  }
  setIdle(u) { u.task = { k: 'idle' }; u.path = null; u.anim = 'idle'; }

  // a tap on the map with units selected: work out what they should do
  command(units, tgt) {
    const { x, y } = tgt;
    const tx = Math.floor(x), ty = Math.floor(y);
    const id = this.map.inside(tx, ty) ? this.occ[ty * this.map.W + tx] : 0;
    const b = id > 0 ? this.byId.get(id) : id < -1 ? this.byId.get(-2 - id) : null;
    const node = this.nodeAt(x, y, 0.75);
    let n = 0;
    for (const u of units) {
      if (u.type !== 'villager') continue;
      if (b && !b.done) this.assign(u, { k: 'build', bid: b.id });
      else if (b && BLD[b.type].field) this.assign(u, { k: 'gather', bid: b.id, res: 'food', kind: 'farm' });
      else if (b && b.type === 'fishery' && b.fish > 0 && !(u.carry?.n)) this.assign(u, { k: 'gather', bid: b.id, res: 'food', kind: 'fish' });
      else if (b && u.carry?.n && BLD[b.type].drop?.includes(u.carry.k)) this.assign(u, { k: 'gather', node: u.task.node ?? -1, bid: u.task.bid, res: u.carry.k, kind: u.task.kind, ph: 'return', dropAt: b.id });
      else if (node >= 0) { const o = this.nodes[node]; this.assign(u, { k: 'gather', node, res: NODE_RES[o.kind], kind: o.kind }); }
      else {
        // spread a group around the target point
        const a = n * 2.4, rr = n ? 0.5 + Math.sqrt(n) * 0.45 : 0;
        this.assign(u, { k: 'move', x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
      }
      n++;
    }
    return { b, node };
  }
  assign(u, task) {
    if (task.k === 'gather' && u.carry && u.carry.k !== task.res) u.carry = null;
    task.ph = task.ph || 'go';
    u.task = task; u.path = null; u.wait = 0;
  }

  // ---------- pathfinding (A* on tiles, 8 directions, then smoothed) ----------
  passable(x, y) {
    if (x < 0 || y < 0 || x >= this.map.W || y >= this.map.H) return false;
    const i = y * this.map.W + x;
    return this.map.region[i] > 0 && this.occ[i] <= 0 && this.occ[i] !== -1;
  }
  findPath(sx, sy, goal, gx, gy, limit = 9000) {
    const W = this.map.W, start = (sy | 0) * W + (sx | 0);
    const ep = ++this.epoch, g = this.g, came = this.came, seen = this.seen;
    const heap = [], push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const h = (x, y) => { const dx = Math.abs(x - gx), dy = Math.abs(y - gy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    seen[start] = ep; g[start] = 0; came[start] = -1; push(h(sx | 0, sy | 0), start);
    let n = 0, best = start, bestH = 1e9;
    while (heap.length && n++ < limit) {
      const [, cur] = pop();
      const cx = cur % W, cy = (cur / W) | 0;
      if (goal(cx, cy)) { best = cur; bestH = 0; break; }
      const hc = h(cx, cy); if (hc < bestH) { bestH = hc; best = cur; }
      for (const [dx, dy, c] of DIRS8) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.passable(nx, ny)) continue;
        if (dx && dy && (!this.passable(cx + dx, cy) || !this.passable(cx, cy + dy))) continue;
        const ni = ny * W + nx, road = this.isRoad(ni) ? 0.7 : 1, ng = g[cur] + c * road;
        if (seen[ni] === ep && ng >= g[ni]) continue;
        seen[ni] = ep; g[ni] = ng; came[ni] = cur; push(ng + h(nx, ny), ni);
      }
    }
    const path = [];
    for (let c = best; c !== -1 && c !== start; c = came[c]) path.push([c % W + 0.5, ((c / W) | 0) + 0.5]);
    path.reverse();
    return { path, reached: bestH === 0 };
  }
  isRoad(i) { const id = this.occ[i]; return id > 0 && this.byId.get(id)?.type === 'road'; }
  lineClear(x0, y0, x1, y1) {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(L / 0.35);
    for (let k = 1; k <= n; k++) { const t = k / n; if (!this.passable(Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t))) return false; }
    return true;
  }
  pathTo(u, tx, ty, near = 0) {
    const goal = near ? (x, y) => Math.abs(x + 0.5 - tx) <= near && Math.abs(y + 0.5 - ty) <= near : (x, y) => x === Math.floor(tx) && y === Math.floor(ty);
    const r = this.findPath(u.x, u.y, goal, Math.floor(tx), Math.floor(ty));
    u.path = r.path; u.pathOk = r.reached;
    if (r.reached && !near) { if (u.path.length) u.path[u.path.length - 1] = [tx, ty]; else u.path = [[tx, ty]]; }
  }
  pathToRect(u, b) {
    const goal = (x, y) => x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.d;
    const r = this.findPath(u.x, u.y, goal, Math.floor(b.x + b.w / 2), Math.floor(b.y + b.d / 2));
    u.path = r.path; u.pathOk = r.reached;
  }
  distRect(u, b) { const dx = Math.max(b.x - u.x, 0, u.x - (b.x + b.w)), dy = Math.max(b.y - u.y, 0, u.y - (b.y + b.d)); return Math.hypot(dx, dy); }
  // step along the path; returns true when it has arrived
  walk(u, dt) {
    if (!u.path || !u.path.length) return true;
    // look ahead and skip corners when there is a straight line
    while (u.path.length > 1 && this.lineClear(u.x, u.y, u.path[1][0], u.path[1][1])) u.path.shift();
    const [px, py] = u.path[0], dx = px - u.x, dy = py - u.y, d = Math.hypot(dx, dy);
    const ix = Math.floor(u.x), iy = Math.floor(u.y), onRoad = this.map.inside(ix, iy) && this.isRoad(iy * this.map.W + ix);
    const sp = UNITS[u.type].speed * (onRoad ? 1.35 : 1) * (this.bonus.speed || 1) * dt;
    if (d > 1e-4) u.dir = dirOf(dx, dy);
    if (d <= sp) { u.x = px; u.y = py; u.path.shift(); return !u.path.length; }
    u.x += dx / d * sp; u.y += dy / d * sp;
    return false;
  }

  // ---------- per-frame update ----------
  update(dt) {
    const s = this.s; s.t += dt;
    this.bonusCalc();
    for (const u of s.units) this.unitStep(u, dt);
    // buildings: training, ageing, income, fields
    const cap = this.popCap();
    for (const b of s.b) {
      if (!b.done) continue;
      const def = BLD[b.type];
      if (def.income) for (const [k, v] of Object.entries(def.income)) s.res[k] += v * dt;
      if (b.type === 'kervansaray' && s.aging && s.aging.bid === b.id) {
        s.aging.t += dt;
        if (s.aging.t >= AGES[s.age + 1].time) { s.age++; s.aging = null; this.emit('age', s.age); }
        continue;
      }
      const q = b.queue[0];
      if (q) {
        if (s.units.length >= cap) { q.blocked = true; continue; }
        q.blocked = false; q.t += dt;
        if (q.t >= UNITS[q.u].time) { b.queue.shift(); this.spawn(q.u, b); this.emit('trained', b); }
      }
    }
    // fog
    this.fogT = (this.fogT || 0) - dt;
    if (this.fogT <= 0) { this.fogT = 0.25; this.updateFog(); }
    // goals
    const gl = GOALS[s.goal];
    if (gl && gl.check(this)) { s.goal++; this.pay(gl.reward, 1); this.emit('goal', gl); }
  }
  bonusCalc() {
    this.bonus = { speed: this.countDone('hamam') ? 1.1 : 1, farm: this.countDone('bakery') ? 1.15 : 1 };
    this.auras = this.s.b.filter(b => b.done && BLD[b.type].aura);
  }
  rate(u, kind) {
    let r = GATHER[kind];
    if (kind === 'farm') r *= this.bonus.farm;
    for (const a of this.auras) if ((a.x + a.w / 2 - u.x) ** 2 + (a.y + a.d / 2 - u.y) ** 2 < BLD[a.type].aura ** 2) { r *= 1.1; break; }
    return r;
  }
  unitStep(u, dt) {
    const t = u.task;
    u.wait = Math.max(0, (u.wait || 0) - dt);
    if (t.k === 'idle') { u.anim = 'idle'; return; }
    if (t.k === 'move') {
      if (!u.path) this.pathTo(u, t.x, t.y);
      u.anim = 'walk';
      if (this.walk(u, dt)) this.setIdle(u);
      return;
    }
    if (t.k === 'build') {
      const b = this.byId.get(t.bid);
      if (!b) { this.setIdle(u); return; }
      if (b.done) { this.afterBuild(u, b); return; }
      if (this.distRect(u, b) < 0.75) {
        u.anim = 'build'; u.dir = dirOf(b.x + b.w / 2 - u.x, b.y + b.d / 2 - u.y);
        b.prog += dt / BLD[b.type].time;
        if (b.prog >= 1) { b.prog = 1; b.done = true; this.emit('bdone', b); this.afterBuild(u, b); }
        return;
      }
      if (!u.path) { this.pathToRect(u, b); if (!u.pathOk && !u.path.length) { this.setIdle(u); this.emit('msg', 'Villagers cannot reach that spot'); return; } }
      u.anim = 'walk';
      if (this.walk(u, dt)) u.path = null;
      return;
    }
    if (t.k === 'gather') return this.gatherStep(u, t, dt);
  }
  afterBuild(u, b) {
    const def = BLD[b.type];
    // keep building nearby foundations, then go to work like in classic RTS games
    const next = this.s.b.find(o => !o.done && Math.hypot(o.x - b.x, o.y - b.y) < 10);
    if (next) return this.assign(u, { k: 'build', bid: next.id });
    if (def.field) return this.assign(u, { k: 'gather', bid: b.id, res: 'food', kind: 'farm' });
    if (b.type === 'fishery') return this.assign(u, { k: 'gather', bid: b.id, res: 'food', kind: 'fish' });
    const kinds = b.type === 'lumber' ? ['tree'] : b.type === 'quarry' ? ['stone', 'gold'] : b.type === 'mill' ? ['berry'] : null;
    if (kinds) { const n = this.nearestNode(b.x + b.w / 2, b.y + b.d / 2, kinds, 10); if (n >= 0) { const o = this.nodes[n]; return this.assign(u, { k: 'gather', node: n, res: NODE_RES[o.kind], kind: o.kind }); } }
    this.setIdle(u);
  }
  gatherStep(u, t, dt) {
    const s = this.s;
    if (t.ph === 'go') {
      // the target: a node, or a field / pier building
      let tx, ty, b = null, o = null;
      if (t.bid !== undefined && (t.kind === 'farm' || t.kind === 'fish')) {
        b = this.byId.get(t.bid);
        if (!b || (t.kind === 'farm' && b.food <= 0) || (t.kind === 'fish' && b.fish <= 0)) { this.setIdle(u); return; }
        if (t.kind === 'farm' ? (u.x >= b.x && u.x <= b.x + b.w && u.y >= b.y && u.y <= b.y + b.d) : this.distRect(u, b) < 0.8) { t.ph = 'work'; u.path = null; return; }
        if (!u.path) {
          if (t.kind === 'farm') { const off = (u.id % 4); this.pathTo(u, b.x + 0.5 + (off % 2), b.y + 0.5 + (off >> 1)); }
          else this.pathToRect(u, b);
          if (!u.path.length && !u.pathOk) { this.setIdle(u); return; }
        }
      } else {
        o = this.nodes[t.node];
        if (!o || o.amt <= 0) {
          const n = this.nearestNode(t.lx ?? u.x, t.ly ?? u.y, [t.kind], 10, t.node);
          if (n < 0) { if (u.carry?.n) t.ph = 'return'; else this.setIdle(u); return; }
          t.node = n; u.path = null; return;
        }
        t.lx = o.x; t.ly = o.y;
        if (Math.hypot(o.x - u.x, o.y - u.y) < 0.62) { t.ph = 'work'; u.path = null; return; }
        if (!u.path) {
          // approach from the side facing the unit
          const a = Math.atan2(u.y - o.y, u.x - o.x) + ((u.id * 0.7) % 1 - 0.5);
          this.pathTo(u, o.x + Math.cos(a) * 0.4, o.y + Math.sin(a) * 0.4, 1);
          u.path.push([o.x + Math.cos(a) * 0.42, o.y + Math.sin(a) * 0.42]);
        }
      }
      u.anim = u.carry?.n ? 'carry' : 'walk';
      if (this.walk(u, dt)) { u.path = null; if (o && Math.hypot(o.x - u.x, o.y - u.y) >= 0.62) { u.x = o.x + (u.x - o.x) * 0.5; u.y = o.y + (u.y - o.y) * 0.5; } }
      return;
    }
    if (t.ph === 'work') {
      let amt = this.rate(u, t.kind) * dt;
      if (t.kind === 'farm' || t.kind === 'fish') {
        const b = this.byId.get(t.bid); if (!b) { this.setIdle(u); return; }
        const key = t.kind === 'farm' ? 'food' : 'fish';
        amt = Math.min(amt, b[key]); b[key] -= amt;
        u.dir = t.kind === 'fish' ? dirOf(b.x + b.w / 2 - u.x, b.y + b.d / 2 - u.y) : u.dir;
        if (b[key] <= 0) {
          if (t.kind === 'farm') {
            if (s.res.wood >= 60) { s.res.wood -= 60; b.food = BLD.farm.food; this.emit('msg', 'A farm was replanted (60 wood)'); }
            else { this.remove(b); this.emit('msg', 'A farm ran out. Build a new one.'); }
          }
          t.ph = 'return';
        }
      } else {
        const o = this.nodes[t.node];
        if (!o || o.amt <= 0) { t.ph = 'go'; return; }
        amt = Math.min(amt, o.amt); o.amt -= amt; s.nodeAmt[t.node] = o.amt;
        u.dir = dirOf(o.x - u.x, o.y - u.y);
        if (o.amt <= 0) { this.depleteNode(t.node); }
      }
      u.anim = t.kind === 'tree' ? 'chop' : t.kind === 'stone' || t.kind === 'gold' ? 'mine' : t.kind === 'farm' ? 'farm' : 'forage';
      if (!u.carry || u.carry.k !== t.res) u.carry = { k: t.res, n: 0 };
      u.carry.n += amt;
      if (u.carry.n >= CARRY) { u.carry.n = CARRY; t.ph = 'return'; u.path = null; }
      return;
    }
    if (t.ph === 'return') {
      let d = t.dropAt ? this.byId.get(t.dropAt) : null;
      if (!d || !d.done) { d = this.nearestDrop(u, t.res); t.dropAt = d?.id; u.path = null; }
      if (!d) { this.setIdle(u); this.emit('msg', `Build a place to drop ${t.res}`); return; }
      if (this.distRect(u, d) < 0.8) {
        if (u.carry) s.res[u.carry.k] += u.carry.n;
        this.emit('drop', { u, k: u.carry?.k, n: u.carry?.n });
        u.carry = null; t.ph = 'go'; t.dropAt = null; u.path = null;
        return;
      }
      if (!u.path) this.pathToRect(u, d);
      u.anim = 'carry';
      if (this.walk(u, dt)) u.path = null;
    }
  }
  nearestDrop(u, k) {
    let best = null, bd = 1e9;
    for (const b of this.s.b) {
      if (!b.done || !BLD[b.type].drop?.includes(k)) continue;
      const d = this.distRect(u, b); if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  // ---------- training and ages ----------
  train(b, type) {
    const def = UNITS[type];
    if (this.s.aging?.bid === b.id) return 'Busy advancing the age';
    if (b.queue.length >= 10) return 'Queue is full';
    if (!this.affordable(def.cost)) return 'Not enough food';
    this.pay(def.cost); b.queue.push({ u: type, t: 0 });
    return null;
  }
  cancel(b) { const q = b.queue.pop(); if (q) this.pay(UNITS[q.u].cost, 1); }
  ageReq() {
    const next = AGES[this.s.age + 1]; if (!next) return null;
    const pool = Object.entries(BLD).filter(([k, d]) => d.age === next.needFrom && !['house', 'road', 'garden', 'farm', 'kervansaray', 'fountain'].includes(k)).map(([k]) => k);
    const have = pool.filter(k => this.countDone(k) > 0);
    return { next, pool, have, ok: have.length >= 2 && this.affordable(next.cost) };
  }
  advance(b) {
    const r = this.ageReq(); if (!r) return 'Final age reached';
    if (this.s.aging) return 'Already advancing';
    if (r.have.length < 2) return 'Build two of: ' + r.pool.map(k => BLD[k].name).join(', ');
    if (!this.affordable(r.next.cost)) return 'Not enough resources';
    if (b.queue.length) return 'Finish training first';
    this.pay(r.next.cost); this.s.aging = { bid: b.id, t: 0 };
    return null;
  }

  // ---------- fog of war ----------
  updateFog(full) {
    const W = this.map.W, H = this.map.H, vis = this.vis, ex = this.explored;
    vis.fill(0);
    const mark = (cx, cy, r) => {
      const r2 = r * r;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++)
          if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r2) { const i = y * W + x; vis[i] = 1; ex[i] = 1; }
    };
    for (const u of this.s.units) mark(u.x, u.y, UNITS[u.type].los);
    for (const b of this.s.b) mark(b.x + b.w / 2, b.y + b.d / 2, (b.done ? (BLD[b.type].los || 3) + (b.type === 'tower' && this.s.age >= 2 ? 3 : 0) : 2) + Math.max(b.w, b.d) / 2);
    this.fogVersion = (this.fogVersion || 0) + 1;
  }
  packExplored() {
    // run-length encode explored tiles
    const ex = this.explored, out = []; let cur = 0, run = 0;
    for (let i = 0; i < ex.length; i++) { if (ex[i] === cur) run++; else { out.push(run); cur = ex[i]; run = 1; } }
    out.push(run); return out.join(',');
  }
  unpackExplored(str) {
    const runs = str.split(',').map(Number); let i = 0, v = 0;
    for (const r of runs) { this.explored.fill(v, i, i + r); i += r; v ^= 1; }
  }

  // ---------- saving and time away ----------
  serialize() {
    const s = this.s;
    return { ...s, units: s.units.map(({ path, pathOk, wait, ...u }) => u), explored: this.packExplored() };
  }
  catchUp(seconds) {
    const sec = Math.min(seconds, 4 * 3600), before = { ...this.s.res };
    // villagers keep working at a steady pace while you are away
    for (const u of this.s.units) {
      const t = u.task; if (t.k !== 'gather') continue;
      let amt = this.rate(u, t.kind) * 0.6 * sec;
      if (t.kind === 'farm' || t.kind === 'fish') {
        const b = this.byId.get(t.bid); if (!b) continue;
        const key = t.kind === 'farm' ? 'food' : 'fish';
        if (t.kind === 'farm') { const refills = Math.min(Math.floor(this.s.res.wood / 60), Math.floor(Math.max(0, amt - b.food) / BLD.farm.food) + 1); if (amt > b.food) { this.s.res.wood -= 60 * refills; amt = Math.min(amt, b.food + refills * BLD.farm.food); b.food = BLD.farm.food; } else b.food -= amt; }
        else { amt = Math.min(amt, b.fish); b.fish -= amt; }
      } else {
        let left = amt, n = t.node, got = 0;
        while (left > 0 && n >= 0) {
          const o = this.nodes[n]; const take = Math.min(left, o.amt); o.amt -= take; this.s.nodeAmt[n] = o.amt; left -= take; got += take;
          if (o.amt <= 0) { this.depleteNode(n); n = this.nearestNode(o.x, o.y, [t.kind], 10, n); t.node = n; }
        }
        amt = got;
        if (n < 0) this.setIdle(u);
      }
      this.s.res[t.res] += amt;
    }
    for (const b of this.s.b) if (b.done && BLD[b.type].income) for (const [k, v] of Object.entries(BLD[b.type].income)) this.s.res[k] += v * sec;
    return { seconds: sec, before, after: { ...this.s.res } };
  }
  get year() { return AGES[this.s.age].year + Math.floor(this.s.t / 600); }
}

export function dirOf(dx, dy) { return ((Math.round(Math.atan2(dx, dy) / (Math.PI / 4)) % 8) + 8) % 8; }
