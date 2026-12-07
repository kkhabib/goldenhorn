import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/600.css';
import './style.css';
import { Sprite } from 'pixi.js';
import { GameMap } from './map.js';
import { World2D } from './world2d.js';
import { Camera2D } from './controls2d.js';
import { Sim } from './sim.js';
import { BUILDINGS } from './data.js';
import { UI } from './ui.js';
import { mulberry32 } from './noise.js';
import { Boats } from './boats.js';
import { Walkers } from './walkers.js';
import { view } from './view.js';
import { isoX, isoY } from './iso.js';

const SAVE_KEY = 'goldenhorn-save-v1';
const BASE = import.meta.env.BASE_URL;
const lbar = document.getElementById('lbar');
const progress = p => { lbar.style.width = (p * 100) + '%'; return new Promise(r => setTimeout(r, 0)); };
const hash = (n, k) => ((n * k) >>> 0) / 4294967296;
const rgb = (r, g, b) => (Math.min(255, Math.round(r * 255)) << 16) | (Math.min(255, Math.round(g * 255)) << 8) | Math.min(255, Math.round(b * 255));

class Game {
  async start() {
    view.update();
    const canvas = document.getElementById('c');
    await progress(0.1);
    const map = this.map = new GameMap();
    await map.load(BASE);
    await progress(0.3);
    const world = this.world = new World2D();
    await world.init(canvas, map, BASE);
    await progress(0.5);
    this.rig = new Camera2D(canvas, map);
    this.sim = new Sim(map);
    this.ui = new UI(this);

    this.buildLandmarks();
    await progress(0.62);
    this.buildTrees();
    await progress(0.75);
    this.ents = new Map();
    this.anims = [];
    this.mills = new Map();
    this.sim.on((t, d) => this.onSim(t, d));

    let save = null;
    try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { }
    if (save && save.v === 1) { this.sim.load(save); this.loadingEnts = true; for (const b of this.sim.s.b) this.addEnt(b, false); this.loadingEnts = false; this.blockLandmarks(); }
    else { this.sim.newGame(); this.blockLandmarks(); this.seeding = true; this.seedWorld(); this.seeding = false; }
    this.updateOwnership();
    this.boats = new Boats(this);
    this.walkers = new Walkers(this);
    await progress(0.9);

    // open on the player's town
    const [sx, sz] = this.geo(41.0105, 28.9665);
    let st = this.sim.s.cam || { x: sx, z: sz };
    const mk = this.sim.s.b.find(b => b.type === 'market') || { x: sx, y: sz };
    const own = this.sim.s.b.filter(b => b.type === 'house' && Math.hypot(b.x - mk.x, b.y - mk.y) < 14);
    if (own.length) {
      const cx = own.reduce((a, b) => a + b.x + b.w / 2, 0) / own.length, cz = own.reduce((a, b) => a + b.y + b.d / 2, 0) / own.length;
      if (Math.hypot(st.x - cx, st.z - cz) > 40 || !st.z2) st = { x: cx, z: cz, zoom: 1.15 };
    }
    this.rig.flyTo(st.x, st.z); this.rig.zoom = this.rig.clampZ(st.zoom || 1.15);
    this.rig.onTap = (x, y) => this.tap(x, y);
    this.rig.onDrag = (ph, x, y) => this.drag(ph, x, y);
    this.rig.onHover = (x, y) => { if (this.mode) this.moveGhost(x, y); };

    this.ui.init();
    if (save) {
      const away = (Date.now() - (save.real || Date.now())) / 1000;
      if (away > 60) this.ui.offline(this.sim.catchUp(away));
    } else this.ui.welcome();
    this.sim.s.real = Date.now();

    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.save();
      else {
        const away = (Date.now() - this.sim.s.real) / 1000;
        if (away > 60) this.ui.offline(this.sim.catchUp(away));
        this.sim.s.real = Date.now();
      }
    });
    addEventListener('pagehide', () => this.save());
    setInterval(() => { if (view.changed()) this.resize(); }, 500);
    setInterval(() => this.save(), 15000);

    this.last = performance.now(); this.time = 0; this.acc = 0;
    const loop = () => { this.frame(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    await progress(1);
    const ld = document.getElementById('loading'); ld.style.opacity = 0; setTimeout(() => ld.remove(), 700);
  }

  save() {
    const s = this.sim.s;
    s.real = Date.now();
    const t = this.rig.target;
    s.cam = { x: t.x, z: t.z, zoom: this.rig.zoom, z2: 1 };
    const clean = { ...s, b: s.b.map(({ cov, h, ga, eff, st, ...rest }) => rest) };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(clean)); } catch (e) { }
  }
  resize() { view.update(); this.world.resize(); this.world.dirty = true; }

  // ---------- world ----------
  geo(lat, lon) {
    const [L0, L1, A0, A1] = this.map.meta.bbox;
    return [(lon - L0) / (L1 - L0) * this.map.W, (A1 - lat) / (A1 - A0) * this.map.H];
  }
  findSpot(cx, cy, w, d, maxR = 6) {
    for (let r = 0; r <= maxR; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const x = Math.round(cx - w / 2) + i, y = Math.round(cy - d / 2) + j;
      if (!this.map.inside(x, y) || !this.map.inside(x + w - 1, y + d - 1)) continue;
      const fp = this.map.footprint(x, y, w, d);
      if (fp.land && fp.min > 0.12 && fp.max - fp.min < 1.2) return { x, y };
    }
    return null;
  }
  buildLandmarks() {
    const lm = this.map.meta.landmarks, W = this.world;
    this.landmarks = [];
    const put = (name, key, w, d) => {
      const p = this.findSpot(lm[key][0], lm[key][1], w, d);
      if (!p) return;
      const cx = p.x + w / 2, cy = p.y + d / 2;
      W.add(name, cx, cy, cx + cy);
      this.landmarks.push({ x: p.x, y: p.y, w, d, key });
    };
    put('hagiasophia', 'hagiasophia', 4, 3);
    put('galata', 'galata', 1, 1);
    put('rumelihisari', 'rumelihisari', 3, 3);
    const mt = lm.maidenstower; W.add('maidentower', mt[0], mt[1], mt[0] + mt[1]);
    // Theodosian land walls
    const pts = this.map.meta.walls;
    this.wallCells = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / 1.0));
      let a = Math.atan2(y1 - y0, x1 - x0); a = ((a % Math.PI) + Math.PI) % Math.PI;
      const k = Math.round(a / (Math.PI / 8)) % 8;
      for (let s = 0; s < n; s++) {
        const t0 = s / n, t1 = (s + 1) / n;
        const ax = x0 + (x1 - x0) * t0, ay = y0 + (y1 - y0) * t0, bx = x0 + (x1 - x0) * t1, by = y0 + (y1 - y0) * t1;
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        W.add('wall_' + k, mx, my, mx + my);
        this.wallCells.push([Math.floor(mx), Math.floor(my)]);
        if (s % 3 === 0) W.add('wtower', ax, ay, ax + ay + 0.01);
      }
    }
  }
  blockLandmarks() {
    for (const l of this.landmarks) for (let j = 0; j < l.d; j++) for (let i = 0; i < l.w; i++) this.sim.blockCell(l.x + i, l.y + j);
    for (const [x, y] of this.wallCells) this.sim.blockCell(x, y);
  }
  buildTrees() {
    const map = this.map, r = mulberry32(42);
    this.treeCells = new Map();
    for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
      const i = y * map.W + x, d = map.treeDensity[i];
      let n = 0;
      if (d > 0.25) n = r() < d * 0.75 ? (d > 0.7 ? 2 : 1) : 0;
      else if (map.sd[i] > 1 && r() < 0.012) n = 1;
      if (!n) {
        // scatter bushes, rocks and wildflowers over open land
        if (map.sd[i] > 1.5 && r() < 0.09) {
          const tx = x + 0.2 + r() * 0.6, tz = y + 0.2 + r() * 0.6, h = map.heightAt(tx, tz), q = r();
          const name = (q < 0.5 ? 'bush_' : q < 0.72 ? 'rock_' : 'flw_') + ((r() * 4) | 0);
          if (h > 0.3) { const ob = this.world.add(name, tx, tz, q >= 0.72 ? tx + tz - 2 : tx + tz, { scale: 0.8 + r() * 0.5, flip: r() < 0.5 }); const arr = this.treeCells.get(i) || []; arr.push(ob); this.treeCells.set(i, arr); }
        }
        continue;
      }
      for (let k = 0; k < n; k++) {
        const tx = x + 0.15 + r() * 0.7, tz = y + 0.15 + r() * 0.7, h = map.heightAt(tx, tz);
        if (h < 0.2) continue;
        const kind = r(), s = 0.8 + r() * 0.6;
        const key = kind < 0.3 ? 'cy' : kind < 0.75 ? 'rd' : 'pn';
        const v = r(), tint = rgb(0.86 + v * 0.14, 0.88 + v * 0.1 + r() * 0.02, 0.84 + r() * 0.14);
        const ob = this.world.add(key + '_' + ((r() * 6) | 0), tx, tz, tx + tz, { scale: s / 1.15, tint, flip: r() < 0.5 });
        const arr = this.treeCells.get(i) || []; arr.push(ob); this.treeCells.set(i, arr);
      }
    }
  }
  clearTrees(b) {
    for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
      const k = (b.y + j) * this.map.W + b.x + i, arr = this.treeCells.get(k);
      if (!arr) continue;
      for (const ob of arr) this.world.remove(ob);
      this.treeCells.delete(k);
    }
  }

  seedWorld() {
    const sim = this.sim, lm = this.map.meta.landmarks;
    const [bx, by] = this.geo(41.0108, 28.9655); // Beyazıt, the old Forum of Theodosius
    sim.place('market', Math.round(bx) - 1, Math.round(by) - 1, 0, { free: true, ignoreOwner: true });
    sim.seedVillage(Math.round(bx), Math.round(by) + 3, 4, 6, 0, 11);
    for (const b of sim.s.b) if (b.type === 'house') b.res = 5;
    sim.seedVillage(Math.round(lm.galata[0]), Math.round(lm.galata[1]) + 2, 6, 70, 0.3, 21);
    const [ux, uy] = this.geo(41.0245, 29.0185); sim.seedVillage(Math.round(ux), Math.round(uy), 5, 40, 0.1, 31);
    sim.seedVillage(Math.round(lm.eyup[0]) + 2, Math.round(lm.eyup[1]) + 1, 4, 22, 0, 41);
    const [kx, ky] = this.geo(40.9905, 29.0275); sim.seedVillage(Math.round(kx), Math.round(ky), 4, 25, 0, 51);
    const [bk, bkk] = this.geo(40.8735, 29.126); sim.seedVillage(Math.round(bk), Math.round(bkk), 3, 12, 0, 61);
  }

  // ---------- entities ----------
  isRoad(x, y) { if (!this.map.inside(x, y)) return false; const id = this.sim.occ[y * this.map.W + x]; return id > 0 && this.sim.byId.get(id)?.type === 'road'; }
  roadMask(b) {
    let m = 0;
    if (this.isRoad(b.x, b.y - 1)) m |= 1; if (this.isRoad(b.x + 1, b.y)) m |= 2; if (this.isRoad(b.x, b.y + 1)) m |= 4; if (this.isRoad(b.x - 1, b.y)) m |= 8;
    return m;
  }
  refreshRoadsAround(b) {
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const x = b.x + dx, y = b.y + dy; if (!this.isRoad(x, y)) continue;
      const n = this.sim.byId.get(this.sim.occ[y * this.map.W + x]), e = this.ents.get(n.id);
      if (e) this.world.setTexture(e, 'road_' + this.roadMask(n));
    }
  }
  spriteName(b, rot = b.rot) {
    if (b.type === 'house') return `house${b.tier || 0}_${(b.v ?? 0) % 4}`;
    if (b.type === 'road') return 'road_' + (b.id ? this.roadMask(b) : 15);
    return `${b.type}_${rot || 0}`;
  }
  addEnt(b, animate = true) {
    const cx = b.x + b.w / 2, cy = b.y + b.d / 2;
    let tint = 0xffffff;
    if (b.type === 'house' || b.type === 'road') {
      const r = hash(b.id, 2654435761), r2 = hash(b.id, 1597334677);
      const k = b.type === 'road' ? 0.95 + r * 0.05 : 0.9 + r * 0.1;
      tint = rgb(k, k * (0.98 + r2 * 0.02), k * (0.95 + r2 * 0.05));
    }
    const flat = b.type === 'road';
    const ob = this.world.add(this.spriteName(b), cx, cy, flat ? cx + cy - 4 : cx + cy, { tint, grow: animate && !flat,
      over: b.type === 'mill' ? `sails_${b.rot || 0}_0` : null });
    if (!ob) return;
    ob.bid = b.id; ob.flat = flat;
    this.ents.set(b.id, ob);
    if (animate && !flat) this.anims.push({ ob, t: 0 });
    if (flat && !this.loadingEnts) this.refreshRoadsAround(b);
    this.clearTrees(b);
    if (b.type === 'mill') this.mills.set(b.id, { ob, b, a: Math.random() * 6 });
  }
  removeEnt(b) {
    const ob = this.ents.get(b.id); if (!ob) return;
    this.world.remove(ob); this.ents.delete(b.id); this.mills.delete(b.id);
  }
  onSim(type, d) {
    if (type === 'add') this.addEnt(d, !this.seeding);
    else if (type === 'remove') { this.removeEnt(d); if (d.type === 'road') this.refreshRoadsAround(d); }
    else if (type === 'upgrade') { this.removeEnt(d); this.addEnt(d, !this.sim.silent); }
    else if (type === 'claim') this.updateOwnership();
    this.ui.onSim(type, d);
  }
  updateOwnership() { this.world.setOwnership(r => this.sim.ownedId(r), this.highlight); }
  setHighlight(rid) { if (this.highlight !== rid) { this.highlight = rid; this.updateOwnership(); } }

  // ---------- interaction ----------
  cellAt(sx, sy) { const p = this.rig.pick(sx, sy); return { x: Math.floor(p.x), y: Math.floor(p.z), p }; }
  // buildings are tall: tapping a roof should select the building, not the ground behind it
  buildingAt(sx, sy) {
    const [wx, wy] = this.rig.toWorld(sx, sy), vis = this.world.visible || [];
    for (let i = vis.length - 1; i >= 0; i--) {
      const ob = vis[i]; if (!ob.bid || ob.flat || !ob.sprite) continue;
      const s = ob.sprite, tx = s.texture, a = tx.defaultAnchor || { x: 0.5, y: 1 };
      const w = tx.width * Math.abs(s.scale.x), h = tx.height * s.scale.y;
      const lx = wx - (ob.sx - a.x * w), ly = wy - (ob.sy - a.y * h);
      if (lx > w * 0.12 && lx < w * 0.88 && ly > h * 0.08 && ly < h * 0.92) return this.sim.byId.get(ob.bid);
    }
    return null;
  }
  tap(x, y) {
    if (this.mode) { this.moveGhost(x, y); this.tryPlace(); return; }
    const hit = this.buildingAt(x, y);
    if (hit) { this.select(hit); return; }
    const c = this.cellAt(x, y);
    if (!this.map.inside(c.x, c.y)) { this.select(null); return; }
    const id = this.sim.occ[c.y * this.map.W + c.x];
    if (id > 0) { this.select(this.sim.byId.get(id)); return; }
    const r = this.map.regionAt(c.x, c.y);
    if (r && !this.sim.ownedId(r)) { this.select(null); this.ui.showRegion(r); this.setHighlight(r); return; }
    this.select(null);
  }
  select(b) {
    this.selected = b;
    this.setHighlight(0);
    if (this.selOb) { if (this.selOb.sprite) this.selOb.sprite.tint = this.selOb.tint; this.selOb = null; }
    if (!b) { this.ui.hideInfo(); this.world.setRing(null); return; }
    const def = BUILDINGS[b.type];
    this.world.setRing(def.radius ? { x: b.x + b.w / 2, z: b.y + b.d / 2, r: def.radius } : null);
    const ob = this.ents.get(b.id); if (ob?.sprite) { ob.sprite.tint = 0xfff0c8; this.selOb = ob; }
    this.ui.showInfo(b);
  }
  enterBuild(type) {
    this.exitBuild(false);
    this.select(null);
    this.mode = { type, rot: 0, x: -1, y: -1 };
    this.ghost = new Sprite(this.world.tex[this.spriteName({ type, tier: 0, v: 0, id: 0 }, 0)]);
    this.ghost.alpha = 0.82;
    this.ghost.visible = false;
    this.world.top.addChild(this.ghost);
    this.rig.dragMode = true;
    this.moveGhost(view.W / 2, view.H / 2);
    this.ui.buildMode(true, type);
  }
  exitBuild(ui = true) {
    if (this.ghost) { this.ghost.destroy(); this.ghost = null; }
    this.world.marks.clear();
    this.mode = null; this.rig.dragMode = false; this.world.setGrid(false); this.world.setRing(null); this.setHighlight(0);
    if (ui) this.ui.buildMode(false);
  }
  rotateGhost() { if (!this.mode) return; this.mode.rot = (this.mode.rot + 1) % 4; this.updateGhost(); }
  moveGhost(sx, sy) {
    if (!this.mode) return;
    const c = this.cellAt(sx, sy);
    const [w, d] = this.sim.dims(this.mode.type, this.mode.rot);
    let gx = Math.round(c.p.x - w / 2), gy = Math.round(c.p.z - d / 2);
    // coastal buildings snap to the nearest valid shore spot
    if (BUILDINGS[this.mode.type].coast && !this.sim.check(this.mode.type, gx, gy, this.mode.rot, { free: true }).ok) {
      let best = null, bd = 1e9;
      for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
        const dd = i * i + j * j; if (dd >= bd) continue;
        if (this.sim.check(this.mode.type, gx + i, gy + j, this.mode.rot, { free: true }).ok) { best = [gx + i, gy + j]; bd = dd; }
      }
      if (best) [gx, gy] = best;
    }
    if (gx === this.mode.x && gy === this.mode.y && this.mode.chk) return;
    this.mode.x = gx; this.mode.y = gy;
    this.updateGhost();
  }
  updateGhost() {
    const { type, x, y, rot } = this.mode;
    const chk = this.sim.check(type, x, y, rot);
    this.mode.chk = chk;
    const [w, d] = this.sim.dims(type, rot);
    let r = rot;
    if (BUILDINGS[type].coast) { const sea = this.map.touchesSea(x, y, w, d); if (sea) r = sea[1] === 1 ? 0 : sea[0] === 1 ? 1 : sea[1] === -1 ? 2 : 3; }
    const cx = x + w / 2, cy = y + d / 2;
    const g = this.ghost;
    g.texture = this.world.tex[this.spriteName({ type, tier: 0, v: 0, id: 0 }, r)];
    g.position.set(isoX(cx, cy), isoY(cx, cy));
    g.visible = this.map.inside(x, y);
    g.tint = chk.ok ? 0xc8ffc0 : 0xff9a8a;
    // footprint diamond
    const m = this.world.marks; m.clear();
    const P = (a, b) => [isoX(a, b), isoY(a, b)];
    m.poly([P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)].flat())
      .fill({ color: chk.ok ? 0x7fdc6a : 0xe0553f, alpha: 0.28 }).stroke({ color: chk.ok ? 0xd8ffc8 : 0xffc0b0, width: 1.5, alpha: 0.9 });
    this.world.setGrid(true, cx, cy);
    const def = BUILDINGS[type];
    this.world.setRing(def.radius ? { x: cx, z: cy, r: def.radius } : null);
    this.setHighlight(chk.claim || 0);
    this.ui.hint(chk.ok ? null : chk.why, chk);
  }
  tryPlace() {
    const m = this.mode; if (!m) return false;
    const res = this.sim.place(m.type, m.x, m.y, m.rot);
    if (res.ok) { this.ui.sfx('place'); this.updateGhost(); return true; }
    return false;
  }
  drag(ph, x, y) {
    if (!this.mode) return;
    if (ph === 'start' || ph === 'move') {
      this.moveGhost(x, y);
      if (BUILDINGS[this.mode.type].paint && this.mode.chk?.ok) this.tryPlace();
    } else if (ph === 'end') {
      this.moveGhost(x, y);
      if (!BUILDINGS[this.mode.type].paint) this.tryPlace();
    }
  }

  // ---------- loop ----------
  frame() {
    const now = performance.now();
    // nothing under the finger: 30 fps is plenty and keeps the phone cool
    const busy = this.rig.moving() || this.mode || this.anims.length || now - (this.rig.lastInput || 0) < 1500;
    if (!busy && now - this.last < 31) return;
    const raw = (now - this.last) / 1000; this.last = now;
    const dt = Math.min(0.05, raw);
    const t = (this.time += dt);
    this.acc += Math.min(raw, 5);
    while (this.acc >= 1) { this.acc -= 1; this.sim.step(1); this.ui.tick(); }
    this.rig.update(dt);
    // construction: buildings rise out of the ground with a little bounce
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i]; a.t += dt / 0.6;
      const k = Math.min(1, a.t), s = k >= 1 ? 1 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      a.ob.grow = Math.max(0.02, s);
      if (a.ob.sprite) a.ob.sprite.scale.y = a.ob.scale * a.ob.grow;
      if (k >= 1) this.anims.splice(i, 1);
    }
    // windmill sails
    for (const m of this.mills.values()) {
      m.a += dt * 1.4 * (m.b.eff ?? 1);
      const f = Math.floor(((m.a % (Math.PI / 2)) / (Math.PI / 2)) * 6) % 6;
      if (f !== m.f) { m.f = f; this.world.setOver(m.ob, `sails_${m.b.rot || 0}_${f}`); }
    }
    this.boats.update(dt, t);
    this.walkers.update(dt);
    this.world.render(this.rig, t);
  }
}

const game = new Game();
window.game = game;
game.start().catch(e => { console.error(e); document.getElementById('loading').innerHTML = '<div style="padding:30px;color:#f6eedb">Failed to start: ' + e.message + '</div>'; });

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(BASE + 'sw.js').catch(() => {});
