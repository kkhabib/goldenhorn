import { BUILDINGS, TIERS, ERAS, QUESTS, REGION_COST, GOODS } from './data.js';
import { mulberry32 } from './noise.js';

export const SAVE_VERSION = 1;
const TIER_UNLOCK = [null, { reaya: 80 }, { era: 1 }];

export class Sim {
  constructor(map) {
    this.map = map;
    this.listeners = [];
    this.occ = new Int32Array(map.W * map.H); // building id, -1 blocked
  }
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { for (const f of this.listeners) f(type, data); }

  // ---------- state ----------
  newGame() {
    this.s = {
      v: SAVE_VERSION, t: 0, real: Date.now(), akce: 3000,
      goods: { wood: 40, stone: 20, fish: 25 }, b: [], nextId: 1,
      owned: ['peninsula'], quests: [], era: 0, maxPop: { reaya: 0, esnaf: 0, tuccar: 0 }, flags: {},
    };
    for (const k of Object.keys(GOODS)) this.s.goods[k] ??= 0;
    this.index();
  }
  load(data) {
    this.s = data;
    for (const k of Object.keys(GOODS)) this.s.goods[k] ??= 0;
    this.index();
  }
  index() {
    this.occ.fill(0);
    this.byId = new Map();
    for (const b of this.s.b) { this.byId.set(b.id, b); this.stamp(b, b.id); }
    this.dirty = true;
  }
  blockCell(x, y) { if (this.map.inside(x, y)) this.occ[y * this.map.W + x] = -1; }
  stamp(b, v) { for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) this.occ[(b.y + j) * this.map.W + b.x + i] = v; }

  owned(key) { return this.s.owned.includes(key); }
  ownedId(rid) { const r = this.map.regionById[rid]; return r && this.s.owned.includes(r.key); }
  count(type) { let n = 0; for (const b of this.s.b) if (b.type === type && this.ownedId(b.r)) n++; return n; }
  get era() { return this.s.era; }
  get pop() { return this.popCache || { reaya: 0, esnaf: 0, tuccar: 0 }; }
  cap() { return 60 + 40 * this.count('market'); }

  isUnlocked(type) {
    const d = BUILDINGS[type];
    if (d.era && this.s.era < d.era) return false;
    if (d.unlock) for (const [k, v] of Object.entries(d.unlock)) if ((this.s.maxPop[k] || 0) < v) return false;
    return true;
  }
  tierUnlocked(t) {
    const u = TIER_UNLOCK[t]; if (!u) return true;
    if (u.era !== undefined) return this.s.era >= u.era;
    return Object.entries(u).every(([k, v]) => (this.s.maxPop[k] || 0) >= v);
  }
  affordable(cost) {
    for (const [k, v] of Object.entries(cost)) { if (k === 'akce' ? this.s.akce < v : (this.s.goods[k] || 0) < v) return false; }
    return true;
  }
  pay(cost, sign = -1, frac = 1) {
    for (const [k, v] of Object.entries(cost)) { const a = Math.floor(v * frac) * sign; if (k === 'akce') this.s.akce += a; else this.s.goods[k] = (this.s.goods[k] || 0) + a; }
  }

  // ---------- placement ----------
  dims(type, rot) { const [w, d] = BUILDINGS[type].size; return rot % 2 ? [d, w] : [w, d]; }
  check(type, x, y, rot = 0, opts = {}) {
    const def = BUILDINGS[type];
    const [w, d] = this.dims(type, rot);
    const m = this.map;
    if (x < 0 || y < 0 || x + w > m.W || y + d > m.H) return { ok: false, why: 'Outside the map' };
    const fp = m.footprint(x, y, w, d);
    if (!fp.land) return { ok: false, why: 'Must be on land' };
    if (!fp.sameRegion) return { ok: false, why: 'Crosses a region border' };
    if (!opts.ignoreOwner && !this.ownedId(fp.region)) return { ok: false, why: 'Claim this region first', claim: fp.region };
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (this.occ[(y + j) * m.W + x + i]) return { ok: false, why: 'Space is taken' };
    const slope = fp.max - fp.min;
    if (slope > (def.steep ? 1.8 : (w * d > 1 ? 1.2 : 1.0))) return { ok: false, why: 'Ground is too steep here' };
    if (fp.min < -0.7) return { ok: false, why: 'Too far out in the water' };
    let sea = null;
    if (def.coast) { sea = m.touchesSea(x, y, w, d); if (!sea) return { ok: false, why: 'Must stand on the shore' }; }
    if (def.island && !m.islandIds.has(fp.region)) return { ok: false, why: 'Only on the Princes\' Islands' };
    if (def.unique && this.s.b.some(b => b.type === type)) return { ok: false, why: 'Already built' };
    if (def.trees && !opts.ignoreTrees && this.treesNear(x, y, 3) < 4) return { ok: false, why: 'Needs forest nearby' };
    if (!opts.free && !this.affordable(def.cost)) return { ok: false, why: 'Not enough resources', poor: true };
    return { ok: true, sea, y0: fp.max, region: fp.region };
  }
  treesNear(x, y, r) {
    let n = 0; const m = this.map;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const cx = x + i, cy = y + j; if (!m.inside(cx, cy)) continue;
      const k = cy * m.W + cx; if (m.treeDensity[k] > 0.25 && !this.occ[k]) n++;
    }
    return n;
  }
  place(type, x, y, rot = 0, opts = {}) {
    const c = this.check(type, x, y, rot, opts);
    if (!c.ok) return c;
    const def = BUILDINGS[type];
    if (!opts.free) this.pay(def.cost);
    // coastal buildings face the sea automatically
    if (c.sea) rot = c.sea[1] === 1 ? 0 : c.sea[0] === 1 ? 1 : c.sea[1] === -1 ? 2 : 3;
    const [w, d] = this.dims(type, rot);
    const b = { id: this.s.nextId++, type, x, y, w, d, rot, r: c.region, p: 0, v: (Math.random() * 4) | 0 };
    if (type === 'house') { b.tier = opts.tier || 0; b.res = opts.res ?? 1; b.up = 0; }
    this.s.b.push(b); this.byId.set(b.id, b); this.stamp(b, b.id);
    this.dirty = true;
    this.emit('add', b);
    return { ok: true, b };
  }
  demolish(b) {
    const def = BUILDINGS[b.type];
    this.stamp(b, 0);
    this.s.b.splice(this.s.b.indexOf(b), 1); this.byId.delete(b.id);
    this.pay(def.cost, 1, 0.5);
    this.dirty = true;
    this.emit('remove', b);
  }
  claim(key) {
    const cost = REGION_COST[key] ?? 5000;
    if (this.owned(key) || this.s.akce < cost) return false;
    this.s.akce -= cost; this.s.owned.push(key); this.dirty = true;
    this.emit('claim', key);
    return true;
  }

  // ---------- coverage ----------
  coverage() {
    const houses = [], providers = [];
    for (const b of this.s.b) {
      if (!this.ownedId(b.r)) continue;
      if (b.type === 'house') houses.push(b);
      const def = BUILDINGS[b.type];
      if (def.radius) providers.push(b);
    }
    for (const h of houses) {
      h.cov = {};
      const hx = h.x + 0.5, hy = h.y + 0.5;
      for (const p of providers) {
        const def = BUILDINGS[p.type];
        const px = p.x + p.w / 2, py = p.y + p.d / 2;
        if ((hx - px) ** 2 + (hy - py) ** 2 <= def.radius ** 2) {
          if (p.type === 'market') h.cov.market = 1;
          if (def.service) h.cov[def.service] = 1;
          if (def.beauty) h.cov.beauty = (h.cov.beauty || 0) + 1;
        }
      }
    }
    this.houses = houses;
    this.dirty = false;
  }

  // ---------- simulation ----------
  step(dt) {
    const s = this.s;
    if (this.dirty) this.coverage();
    s.t += dt;
    const pop = { reaya: 0, esnaf: 0, tuccar: 0 };
    for (const h of this.houses) pop[TIERS[h.tier].key] += h.res;
    this.popCache = pop;
    for (const k in pop) if (pop[k] > (s.maxPop[k] || 0)) {
      const before = s.maxPop[k] || 0; s.maxPop[k] = pop[k];
      this.checkUnlocks(k, before, pop[k]);
    }
    const bankrupt = s.akce < 0;
    const cap = this.cap();

    // workforce
    const demand = { reaya: 0, esnaf: 0, tuccar: 0 };
    const prods = [];
    for (const b of s.b) {
      const def = BUILDINGS[b.type];
      if (!def.cycle || !this.ownedId(b.r)) continue;
      prods.push(b);
      for (const [k, v] of Object.entries(def.workers || {})) demand[k] += v;
    }
    const wf = {}; for (const k in demand) wf[k] = demand[k] ? Math.min(1, pop[k] / demand[k]) : 1;
    this.workforce = { demand, wf };

    let upkeep = 0;
    for (const b of s.b) if (this.ownedId(b.r)) upkeep += BUILDINGS[b.type].upkeep || 0;

    for (const b of prods) {
      const def = BUILDINGS[b.type];
      let eff = 1; for (const k of Object.keys(def.workers || {})) eff = Math.min(eff, wf[k]);
      if (def.trees) eff *= Math.min(1, this.treesNear(b.x, b.y, 3) / 10);
      if (bankrupt) eff *= 0.5;
      b.eff = eff;
      b.p = Math.min(1, b.p + dt * eff / def.cycle);
      b.st = eff < 0.05 ? 'workers' : 'ok';
      if (b.p >= 1) {
        const ins = def.in || {};
        const outFull = Object.keys(def.out).some(g => s.goods[g] >= cap);
        const missing = Object.entries(ins).some(([g, n]) => s.goods[g] < n);
        const cantBuy = def.buy && s.akce < def.buy.akce;
        if (outFull) b.st = 'full';
        else if (missing) b.st = 'input';
        else if (cantBuy) b.st = 'money';
        else {
          for (const [g, n] of Object.entries(ins)) s.goods[g] -= n;
          for (const [g, n] of Object.entries(def.out)) s.goods[g] = Math.min(cap, s.goods[g] + n);
          if (def.buy) s.akce -= def.buy.akce;
          b.p = 0; b.made = (b.made || 0) + 1;
        }
      }
    }

    // consumption by covered homes
    const need = {};
    for (const h of this.houses) {
      if (!h.cov.market) continue;
      for (const [g, r] of Object.entries(TIERS[h.tier].goods)) need[g] = (need[g] || 0) + h.res * r * dt / 60;
    }
    const sup = {};
    for (const [g, n] of Object.entries(need)) {
      const have = s.goods[g];
      sup[g] = n > 0 ? Math.min(1, have / n) : 1;
      s.goods[g] = Math.max(0, have - n);
    }
    this.supply = sup;

    const taxBonus = (this.count('topkapi') ? 0.15 : 0);
    const happyBonus = this.count('suleymaniye') ? 0.1 : 0;
    let taxes = 0;
    for (const h of this.houses) {
      const T = TIERS[h.tier];
      let sat = 0, n = 0;
      const goodSat = {};
      for (const g of Object.keys(T.goods)) { const v = h.cov.market ? (sup[g] ?? 0) : 0; goodSat[g] = v; sat += v; n++; }
      for (const sv of T.services) { sat += h.cov[sv] ? 1 : 0; n++; }
      let happy = n ? sat / n : 1;
      happy = Math.min(1, happy + (h.cov.beauty ? 0.05 : 0) + happyBonus);
      h.h = h.h === undefined ? happy : h.h + (happy - h.h) * Math.min(1, dt / 20);
      const food = Object.keys(T.goods)[0];
      const fed = goodSat[food] > 0.5;
      const target = Math.max(1, Math.round(T.max * (fed ? 0.4 + 0.6 * h.h : 0.3)));
      h.ga = (h.ga || 0) + dt;
      if (h.ga >= 8) { h.ga = 0; if (h.res < target) h.res++; else if (h.res > target) h.res--; }
      taxes += h.res * T.tax * (0.4 + 0.6 * h.h);
      // upgrade
      const next = h.tier + 1;
      if (happy > 0.97 && TIERS[next] && this.tierUnlocked(next) && h.res >= T.max - 1) {
        h.up = (h.up || 0) + dt;
        if (h.up > 25 && this.affordable(T.upgrade || {})) {
          this.pay(T.upgrade || {}); h.tier = next; h.up = 0; h.v = (Math.random() * 4) | 0;
          this.emit('upgrade', h);
        }
      } else h.up = 0;
    }
    taxes *= 1 + taxBonus;
    this.rates = { taxes, upkeep, net: taxes - upkeep };
    s.akce += (taxes - upkeep) * dt / 60;

    // era
    const nextEra = ERAS[s.era + 1];
    if (nextEra && nextEra.need && Object.entries(nextEra.need).every(([k, v]) => pop[k] >= v)) {
      s.era++; this.emit('era', s.era);
    }
    // quests
    for (const q of QUESTS) {
      if (s.quests.includes(q.id)) continue;
      if (q.check(this)) { s.quests.push(q.id); this.pay(q.reward, 1); this.emit('quest', q); }
      break; // quests run in order
    }
  }
  get year() { return 1453 + Math.floor(this.s.t / 3600); }
  activeQuest() { return QUESTS.find(q => !this.s.quests.includes(q.id)); }

  checkUnlocks(k, before, now) {
    for (const [type, def] of Object.entries(BUILDINGS)) {
      if (!def.unlock || def.unlock[k] === undefined) continue;
      if (before < def.unlock[k] && now >= def.unlock[k]) this.emit('unlock', type);
    }
    if (k === 'reaya' && before < 80 && now >= 80) this.emit('tier', 1);
  }

  // offline catch-up: coarse steps
  catchUp(seconds) {
    const before = { akce: this.s.akce, goods: { ...this.s.goods }, pop: { ...this.pop } };
    const cap = Math.min(seconds, 24 * 3600);
    const stepSize = cap > 3600 ? 10 : 5;
    let left = cap;
    this.silent = true;
    while (left > 0) { const d = Math.min(stepSize, left); this.step(d); left -= d; }
    this.silent = false;
    return { seconds: cap, before, after: { akce: this.s.akce, goods: { ...this.s.goods }, pop: { ...this.pop } } };
  }

  // ---------- world seeding ----------
  seedVillage(cx, cy, radius, houses, tierMix, seed) {
    const r = mulberry32(seed), m = this.map;
    // streets
    const streets = [];
    for (let k = 0; k < (radius < 5 ? 2 : 4); k++) {
      const horiz = k % 2 === 0, off = Math.round((r() - 0.5) * radius * 0.9), len = Math.round(radius * (0.8 + r() * 0.5));
      let jog = 0;
      for (let t = -len; t <= len; t++) {
        if (r() < 0.12) { jog += r() < 0.5 ? -1 : 1; streets.push(horiz ? [cx + t, cy + off + jog] : [cx + off + jog, cy + t]); }
        streets.push(horiz ? [cx + t, cy + off + jog] : [cx + off + jog, cy + t]);
      }
    }
    for (const [x, y] of streets) this.place('road', x, y, 0, { free: true, ignoreOwner: true });
    let placed = 0, tries = 0;
    while (placed < houses && tries < houses * 30) {
      tries++;
      const ang = r() * Math.PI * 2, dist = Math.sqrt(r()) * radius;
      const x = Math.round(cx + Math.cos(ang) * dist), y = Math.round(cy + Math.sin(ang) * dist);
      // prefer cells next to a road
      let nearRoad = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const id = m.inside(x + dx, y + dy) ? this.occ[(y + dy) * m.W + x + dx] : 0; if (id > 0 && this.byId.get(id)?.type === 'road') nearRoad = true; }
      if (!nearRoad && r() < 0.8) continue;
      const tier = r() < tierMix ? 1 : 0;
      const res = this.place('house', x, y, 0, { free: true, ignoreOwner: true, tier, res: TIERS[tier].max });
      if (res.ok) placed++;
    }
  }
}
