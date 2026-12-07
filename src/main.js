import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/600.css';
import './style.css';
import { Sprite, Graphics } from 'pixi.js';
import { GameMap } from './map.js';
import { World2D } from './world2d.js';
import { Camera2D } from './controls2d.js';
import { RTS, SAVE_KEY_RTS, dirOf } from './rts.js';
import { BLD } from './rts-data.js';
import { UI } from './ui-rts.js';
import { mulberry32 } from './noise.js';
import { Boats } from './boats.js';
import { view } from './view.js';
import { isoX, isoY } from './iso.js';

const BASE = import.meta.env.BASE_URL;
const lbar = document.getElementById('lbar');
const progress = p => { lbar.style.width = (p * 100) + '%'; return new Promise(r => setTimeout(r, 0)); };
const hash = (n, k) => ((n * k) >>> 0) / 4294967296;
const rgb = (r, g, b) => (Math.min(255, Math.round(r * 255)) << 16) | (Math.min(255, Math.round(g * 255)) << 8) | Math.min(255, Math.round(b * 255));
const CARRY_POSE = { wood: 'cw', stone: 'cs', gold: 'cg', food: 'cf' };
const WORK_POSE = { chop: 'ch', mine: 'mi', build: 'bu', farm: 'fg', forage: 'fg' };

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
    this.fx = new Graphics(); world.top.addChild(this.fx);
    await progress(0.5);
    this.rig = new Camera2D(canvas, map);
    const rts = this.rts = new RTS(map);
    this.start0 = this.geo(41.0108, 28.9655); // Beyazıt, the old Forum of Theodosius
    rts.genNodes(this.start0);
    this.ui = new UI(this);
    this.ents = new Map(); this.uobs = new Map(); this.nodeObs = new Map(); this.mills = new Map();
    this.sel = { units: new Set(), b: null }; this.flashes = [];

    this.buildLandmarks();
    rts.blocked = this.blocked;
    await progress(0.6);
    this.buildNodes();
    this.buildDecor();
    await progress(0.72);
    rts.on((t, d) => this.onEvent(t, d));

    let save = null;
    try { save = JSON.parse(localStorage.getItem(SAVE_KEY_RTS)); } catch (e) { }
    if (save && save.v === 2) {
      rts.load(save);
      for (const [i, a] of Object.entries(save.nodeAmt || {})) if (a <= 0) this.removeNode(+i);
      for (const b of rts.s.b) this.addB(b, false);
      for (const u of rts.s.units) this.addU(u);
    } else rts.newGame(this.start0);
    world.setFog(rts.vis, rts.explored); this.fogV = rts.fogVersion;
    this.boats = new Boats(this);
    await progress(0.9);

    const tc = rts.s.b.find(b => b.type === 'kervansaray');
    const st = rts.s.cam || (tc ? { x: tc.x + 1.5, z: tc.y + 2.5, zoom: 1.5 } : { x: this.start0[0], z: this.start0[1], zoom: 1.5 });
    this.rig.flyTo(st.x, st.z); this.rig.zoom = this.rig.clampZ(st.zoom || 1.25);
    this.rig.onTap = (x, y) => this.tap(x, y);
    this.rig.onDrag = (ph, x, y) => this.drag(ph, x, y);
    this.rig.onHover = (x, y) => { if (this.mode) this.moveGhost(x, y); };
    this.rig.onBox = (ph, x0, y0, x1, y1) => this.box(ph, x0, y0, x1, y1);

    this.ui.init();
    if (save) {
      const away = (Date.now() - (save.real || Date.now())) / 1000;
      if (away > 60) this.ui.offline(rts.catchUp(away));
    } else this.ui.welcome();
    rts.s.real = Date.now();

    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.save();
      else {
        const away = (Date.now() - rts.s.real) / 1000;
        if (away > 60) this.ui.offline(rts.catchUp(away));
        rts.s.real = Date.now();
      }
    });
    addEventListener('pagehide', () => this.save());
    setInterval(() => { if (view.changed()) this.resize(); }, 500);
    setInterval(() => this.save(), 15000);

    this.last = performance.now(); this.time = 0;
    const loop = () => { this.frame(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    await progress(1);
    const ld = document.getElementById('loading'); ld.style.opacity = 0; setTimeout(() => ld.remove(), 700);
  }

  save() {
    if (this.noSave) return;
    const s = this.rts.s; s.real = Date.now();
    const t = this.rig.target; s.cam = { x: t.x, z: t.z, zoom: this.rig.zoom };
    try { localStorage.setItem(SAVE_KEY_RTS, JSON.stringify(this.rts.serialize())); } catch (e) { }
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
    const lm = this.map.meta.landmarks, W = this.world, M = this.map.W;
    this.blocked = [];
    const put = (name, key, w, d) => {
      const p = this.findSpot(lm[key][0], lm[key][1], w, d);
      if (!p) return;
      const cx = p.x + w / 2, cy = p.y + d / 2;
      W.add(name, cx, cy, cx + cy);
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) this.blocked.push((p.y + j) * M + p.x + i);
    };
    put('hagiasophia', 'hagiasophia', 4, 3);
    put('galata', 'galata', 1, 1);
    put('rumelihisari', 'rumelihisari', 3, 3);
    const mt = lm.maidenstower; W.add('maidentower', mt[0], mt[1], mt[0] + mt[1]);
    const pts = this.map.meta.walls;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L));
      let a = Math.atan2(y1 - y0, x1 - x0); a = ((a % Math.PI) + Math.PI) % Math.PI;
      const k = Math.round(a / (Math.PI / 8)) % 8;
      for (let s = 0; s < n; s++) {
        const ax = x0 + (x1 - x0) * s / n, ay = y0 + (y1 - y0) * s / n;
        const mx = x0 + (x1 - x0) * (s + 0.5) / n, my = y0 + (y1 - y0) * (s + 0.5) / n;
        W.add('wall_' + k, mx, my, mx + my);
        this.blocked.push(Math.floor(my) * M + Math.floor(mx));
        if (s % 3 === 0) W.add('wtower', ax, ay, ax + ay + 0.01);
      }
    }
  }
  buildNodes() {
    this.rts.nodes.forEach((o, i) => {
      if (o.amt <= 0) return;
      let opt;
      if (o.kind === 'tree') opt = { scale: o.s / 1.15, flip: o.flip, tint: rgb(0.86 + o.v * 0.14, 0.88 + o.v * 0.1 + o.t1 * 0.02, 0.84 + o.t2 * 0.14) };
      else opt = { flip: o.flip };
      const ob = this.world.add(o.sp, o.x, o.y, o.x + o.y, opt);
      if (ob) { ob.node = i; this.nodeObs.set(i, ob); }
    });
  }
  removeNode(i) { const ob = this.nodeObs.get(i); if (ob) { this.world.remove(ob); this.nodeObs.delete(i); } }
  buildDecor() {
    const map = this.map, r = mulberry32(99);
    this.deco = new Map();
    for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
      const i = y * map.W + x;
      if (map.treeDensity[i] > 0.25 || map.sd[i] < 1.5 || r() > 0.07) continue;
      const tx = x + 0.2 + r() * 0.6, tz = y + 0.2 + r() * 0.6, q = r();
      if (map.heightAt(tx, tz) < 0.3 || this.rts.nodeAt(tx, tz, 0.8) >= 0) continue;
      const name = q < 0.3 ? 'bush_' + ((r() * 4) | 0) : q < 0.55 ? 'bsh_' + ((r() * 5) | 0) : (q < 0.75 ? 'rock_' : 'flw_') + ((r() * 4) | 0);
      const ob = this.world.add(name, tx, tz, q >= 0.75 ? tx + tz - 2 : tx + tz, { scale: 0.7 + r() * 0.4, flip: r() < 0.5 });
      if (ob) this.deco.set(i, ob);
    }
  }
  clearDeco(b) {
    for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
      const k = (b.y + j) * this.map.W + b.x + i, ob = this.deco.get(k);
      if (ob) { this.world.remove(ob); this.deco.delete(k); }
    }
  }

  // ---------- entities ----------
  isRoad(x, y) { if (!this.map.inside(x, y)) return false; const id = this.rts.occ[y * this.map.W + x]; return id > 0 && this.rts.byId.get(id)?.type === 'road'; }
  roadMask(b) {
    let m = 0;
    if (this.isRoad(b.x, b.y - 1)) m |= 1; if (this.isRoad(b.x + 1, b.y)) m |= 2; if (this.isRoad(b.x, b.y + 1)) m |= 4; if (this.isRoad(b.x - 1, b.y)) m |= 8;
    return m;
  }
  refreshRoadsAround(b) {
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const x = b.x + dx, y = b.y + dy; if (!this.isRoad(x, y)) continue;
      const n = this.rts.byId.get(this.rts.occ[y * this.map.W + x]), e = this.ents.get(n.id);
      if (e) this.world.setTexture(e, 'road_' + this.roadMask(n));
    }
  }
  spriteName(type, rot = 0, b = null) {
    if (type === 'house') return `fhouse_${(b?.v ?? 0) % 3}`;
    if (type === 'tower') return this.rts.s.age >= 2 ? 'wtowerB_0' : 'wtowerA_0';
    if (type === 'road') return 'road_' + (b?.id ? this.roadMask(b) : 15);
    if (type === 'kervansaray' || type === 'farm') return type + '_0';
    return `${type}_${rot || 0}`;
  }
  addB(b, animate = true) {
    const cx = b.x + b.w / 2, cy = b.y + b.d / 2, def = BLD[b.type];
    let tint = 0xffffff;
    if (b.type === 'road') {
      const r = hash(b.id, 2654435761), r2 = hash(b.id, 1597334677), k = 0.9 + r * 0.1;
      tint = rgb(k, k * (0.98 + r2 * 0.02), k * (0.95 + r2 * 0.05));
    }
    const flat = def.flat || def.field;
    const ob = this.world.add(this.spriteName(b.type, b.rot, b), cx, cy, flat ? b.x + b.y - 0.5 : cx + cy, { tint,
      over: b.type === 'mill' && b.done ? `sails_${b.rot || 0}_0` : null });
    if (!ob) return;
    ob.bid = b.id; ob.flat = flat; ob.always = true;
    this.ents.set(b.id, ob);
    if (!b.done) this.world.setProgress(ob, b.prog);
    if (b.type === 'road' && animate) this.refreshRoadsAround(b);
    this.clearDeco(b);
    if (b.type === 'mill' && b.done) this.mills.set(b.id, { ob, b, a: Math.random() * 6 });
  }
  removeB(b) {
    const ob = this.ents.get(b.id); if (!ob) return;
    this.world.remove(ob); this.ents.delete(b.id); this.mills.delete(b.id);
    if (b.type === 'road') this.refreshRoadsAround(b);
  }
  finishB(b) {
    const ob = this.ents.get(b.id); if (!ob) return;
    this.world.setProgress(ob, 1);
    if (b.type === 'mill') { this.removeB(b); this.addB(b, false); }
  }
  addU(u) {
    const ob = this.world.add(`v_${u.dir}_idle`, u.x, u.y, u.x + u.y);
    if (!ob) return;
    ob.unit = true; ob.always = true; ob.uid = u.id;
    this.uobs.set(u.id, ob);
  }
  onEvent(type, d) {
    if (type === 'badd') this.addB(d);
    else if (type === 'bremove') { this.removeB(d); if (this.sel.b?.id === d.id) this.select([], null); }
    else if (type === 'bdone') { this.finishB(d); if (this.ui.ready) { this.ui.sfx('done'); this.ui.toast(`<b>${BLD[d.type].name}</b> is finished`); } }
    else if (type === 'uadd') { this.addU(d); }
    else if (type === 'node') this.removeNode(d.i);
    if (this.ui.ready) this.ui.onEvent(type, d);
  }

  // ---------- selection ----------
  scr(x, y) { const r = this.rig; return [(isoX(x, y) - r.x) * r.zoom + view.W / 2, (isoY(x, y) - r.y) * r.zoom + view.H / 2]; }
  unitAt(sx, sy) {
    const z = this.rig.zoom; let best = null, bd = 1e9;
    for (const u of this.rts.units) {
      const [ux, uy] = this.scr(u.x, u.y);
      const dx = sx - ux, dy = sy - (uy - 16 * z);
      if (Math.abs(dx) > 11 * z + 9 || Math.abs(dy) > 20 * z + 9) continue;
      const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = u; }
    }
    return best;
  }
  buildingAt(sx, sy) {
    const [wx, wy] = this.rig.toWorld(sx, sy), vis = this.world.visible || [];
    for (let i = vis.length - 1; i >= 0; i--) {
      const ob = vis[i]; if (!ob.bid || ob.flat || !ob.sprite) continue;
      const s = ob.sprite, tx = s.texture, a = s.anchor;
      const w = tx.width * Math.abs(s.scale.x), h = tx.height * s.scale.y;
      const lx = wx - (ob.sx - a.x * w), ly = wy - (ob.sy - a.y * h);
      if (lx > w * 0.12 && lx < w * 0.88 && ly > h * 0.08 && ly < h * 0.95) return this.rts.byId.get(ob.bid);
    }
    const p = this.rig.pick(sx, sy), x = Math.floor(p.x), y = Math.floor(p.z);
    if (!this.map.inside(x, y)) return null;
    const id = this.rts.occ[y * this.map.W + x];
    return id > 0 ? this.rts.byId.get(id) : id < -1 ? this.rts.byId.get(-2 - id) : null;
  }
  select(units, b = null) {
    this.sel = { units: new Set(units.map(u => u.id)), b };
    if (!units.length && this.mode) this.exitBuild();
    this.world.setRing(null);
    if (b && BLD[b.type].aura && b.done) this.world.setRing({ x: b.x + b.w / 2, z: b.y + b.d / 2, r: BLD[b.type].aura });
    this.ui.selection();
  }
  selUnits() { const out = []; for (const id of this.sel.units) { const u = this.rts.byId.get(id); if (u) out.push(u); } return out; }
  tap(x, y) {
    this.ui.closeCards?.();
    if (this.mode) { this.moveGhost(x, y); this.placeGhost(); return; }
    const now = performance.now();
    const u = this.unitAt(x, y);
    if (u) {
      // double tap a villager: select every villager on screen
      if (this.lastTapU === u.id && now - this.lastTapT < 400) {
        const all = this.rts.units.filter(v => { const [px, py] = this.scr(v.x, v.y); return px > 0 && py > 0 && px < view.W && py < view.H; });
        this.select(all);
      } else this.select([u]);
      this.lastTapU = u.id; this.lastTapT = now; this.ui.sfx('sel');
      return;
    }
    const b = this.buildingAt(x, y);
    const units = this.selUnits();
    if (units.length) {
      const busy = b && (!b.done || BLD[b.type].field || b.type === 'fishery' || units.some(v => v.carry?.n && BLD[b.type].drop?.includes(v.carry.k)));
      if (!b || busy) {
        const p = this.rig.pick(x, y);
        const tgt = b && !BLD[b.type].field ? { x: b.x + b.w / 2, y: b.y + b.d / 2 } : { x: p.x, y: p.z };
        if (b && BLD[b.type].field) { tgt.x = b.x + 1; tgt.y = b.y + 1; }
        const r = this.rts.command(units, tgt);
        this.flash(tgt.x, tgt.y, r.b || r.node >= 0 ? 0xffd25a : 0x9cff8a);
        this.ui.sfx('ok');
        this.ui.selection();
        return;
      }
    }
    if (b) { this.select([], b); this.ui.sfx('sel'); return; }
    const p = this.rig.pick(x, y), n = this.rts.nodeAt(p.x, p.z, 0.8);
    if (n >= 0 && this.rts.explored[Math.floor(p.z) * this.map.W + Math.floor(p.x)]) { this.select([]); this.ui.showNode(this.rts.nodes[n]); return; }
    this.select([]);
  }
  flash(x, y, color) { this.flashes.push({ x, y, t: 0, color }); }
  box(ph, x0, y0, x1, y1) {
    if (this.mode) return;
    const el = this.ui.el('selbox');
    if (ph === 'cancel') { el.style.display = 'none'; return; }
    const l = Math.min(x0, x1), t = Math.min(y0, y1), w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
    if (ph === 'start' || ph === 'move') { Object.assign(el.style, { display: 'block', left: l + 'px', top: t + 'px', width: w + 'px', height: h + 'px' }); if (ph === 'start') navigator.vibrate?.(8); return; }
    el.style.display = 'none';
    const inside = this.rts.units.filter(u => { const [px, py] = this.scr(u.x, u.y); return px >= l - 6 && px <= l + w + 6 && py - 10 >= t - 10 && py - 10 <= t + h + 6; });
    if (inside.length) { this.select(inside); this.ui.sfx('sel'); }
  }
  selectIdle() {
    const idle = this.rts.units.filter(u => u.task.k === 'idle');
    if (!idle.length) { this.ui.toast('No idle villagers'); return; }
    this.idleIx = ((this.idleIx ?? -1) + 1) % idle.length;
    const u = idle[this.idleIx];
    this.select([u]); this.focus(u.x, u.y);
  }
  focus(x, y) { const z = this.rig.zoom; this.rig.flyTo(x, y); this.rig.zoom = z; }

  // ---------- building ----------
  enterBuild(type) {
    this.exitBuild(false);
    this.mode = { type, rot: 0, x: -1, y: -1 };
    this.ghost = new Sprite(this.world.tex[this.spriteName(type, 0)]);
    this.ghost.alpha = 0.8; this.ghost.visible = false;
    this.world.top.addChild(this.ghost);
    this.rig.dragMode = true;
    this.moveGhost(view.W / 2, view.H / 2);
    this.ui.buildMode(true, type);
  }
  exitBuild(ui = true) {
    if (this.ghost) { this.ghost.destroy(); this.ghost = null; }
    this.world.marks.clear();
    this.mode = null; this.rig.dragMode = false; this.world.setGrid(false);
    if (ui) this.ui.buildMode(false);
  }
  moveGhost(sx, sy) {
    if (!this.mode) return;
    const p = this.rig.pick(sx, sy), rts = this.rts, m = this.mode;
    const [w, d] = rts.dims(m.type, m.rot);
    let gx = Math.round(p.x - w / 2), gy = Math.round(p.z - d / 2);
    if (BLD[m.type].coast && !rts.check(m.type, gx, gy, m.rot, { free: true }).ok) {
      let best = null, bd = 1e9;
      for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
        const dd = i * i + j * j; if (dd >= bd) continue;
        if (rts.check(m.type, gx + i, gy + j, m.rot, { free: true }).ok) { best = [gx + i, gy + j]; bd = dd; }
      }
      if (best) [gx, gy] = best;
    }
    if (gx === m.x && gy === m.y && m.chk) return;
    m.x = gx; m.y = gy;
    this.updateGhost();
  }
  updateGhost() {
    const { type, x, y, rot } = this.mode, rts = this.rts;
    const chk = this.mode.chk = rts.check(type, x, y, rot);
    const [w, d] = rts.dims(type, rot);
    let r = rot;
    if (BLD[type].coast) { const sea = this.map.touchesSea(x, y, w, d); if (sea) r = sea[1] === 1 ? 0 : sea[0] === 1 ? 1 : sea[1] === -1 ? 2 : 3; }
    const cx = x + w / 2, cy = y + d / 2, g = this.ghost;
    g.texture = this.world.tex[this.spriteName(type, r)];
    g.anchor.set(g.texture.defaultAnchor.x, g.texture.defaultAnchor.y);
    g.position.set(isoX(cx, cy), isoY(cx, cy));
    g.visible = this.map.inside(x, y);
    g.tint = chk.ok ? 0xc8ffc0 : 0xff9a8a;
    const m = this.world.marks; m.clear();
    const P = (a, b) => [isoX(a, b), isoY(a, b)];
    m.poly([P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)].flat())
      .fill({ color: chk.ok ? 0x7fdc6a : 0xe0553f, alpha: 0.28 }).stroke({ color: chk.ok ? 0xd8ffc8 : 0xffc0b0, width: 1.5, alpha: 0.9 });
    this.world.setGrid(true, cx, cy);
    this.ui.hint(chk.ok ? null : chk.why);
  }
  placeGhost() {
    const m = this.mode; if (!m) return false;
    const res = this.rts.place(m.type, m.x, m.y, m.rot);
    if (!res.ok) { this.ui.toast(res.why); return false; }
    const units = this.selUnits();
    for (const u of units) this.rts.assign(u, { k: 'build', bid: res.b.id });
    this.ui.sfx('place');
    if (BLD[m.type].paint) { this.updateGhost(); return true; }
    this.exitBuild();
    this.ui.selection();
    return true;
  }
  drag(ph, x, y) {
    if (!this.mode) return;
    if (ph === 'start' || ph === 'move') {
      this.moveGhost(x, y);
      if (BLD[this.mode.type].paint && this.mode.chk?.ok) this.placeGhost();
    } else if (ph === 'end') {
      this.moveGhost(x, y);
      if (!BLD[this.mode.type].paint) this.placeGhost();
    }
  }

  // ---------- loop ----------
  frame() {
    const now = performance.now();
    const raw = (now - this.last) / 1000;
    if (raw < 0.02) return; // ~50 fps is plenty and keeps the phone cool
    this.last = now;
    const dt = Math.min(0.1, raw);
    const t = (this.time += dt);
    const rts = this.rts, W = this.world;
    rts.update(dt);
    this.rig.update(dt);
    if (rts.fogVersion !== this.fogV) { this.fogV = rts.fogVersion; W.setFog(rts.vis, rts.explored); }
    // villagers: position and pose
    for (const u of rts.units) {
      const ob = this.uobs.get(u.id); if (!ob) continue;
      let pose = 'idle';
      if (u.anim === 'walk' || u.anim === 'carry') {
        const p = u.anim === 'carry' && u.carry?.n ? CARRY_POSE[u.carry.k] : 'w';
        pose = p + (Math.floor(t * 5.5 + u.id * 0.37) % 2 ? 'A' : 'B');
      } else if (WORK_POSE[u.anim]) pose = WORK_POSE[u.anim] + (Math.floor(t * 2.6 + u.id * 0.53) % 2 ? 'A' : 'B');
      W.setTexture(ob, `v_${u.dir}_${pose}`);
      if (ob.x !== u.x || ob.y !== u.y) W.move(ob, u.x, u.y, u.x + u.y + 0.02);
    }
    // construction sites rise as they are built
    for (const b of rts.s.b) if (!b.done) { const ob = this.ents.get(b.id); if (ob) W.setProgress(ob, b.prog); }
    for (const m of this.mills.values()) {
      m.a += dt * 1.4;
      const f = Math.floor(((m.a % (Math.PI / 2)) / (Math.PI / 2)) * 6) % 6;
      if (f !== m.f) { m.f = f; W.setOver(m.ob, `sails_${m.b.rot || 0}_${f}`); }
    }
    this.boats.update(dt, t);
    if ((this.boatT = (this.boatT || 0) - dt) <= 0) {
      this.boatT = 0.3;
      for (const b of this.boats.list) { const k = Math.floor(b.z) * this.map.W + Math.floor(b.x); b.sp.visible = !!rts.vis[k]; }
    }
    this.drawSel(dt);
    W.render(this.rig, t);
    if ((this.uiT = (this.uiT || 0) - dt) <= 0) { this.uiT = 0.25; this.ui.tick(); }
  }
  drawSel(dt) {
    const g = this.world.selG, f = this.fx; g.clear(); f.clear();
    for (const u of this.selUnits()) {
      const x = isoX(u.x, u.y), y = isoY(u.x, u.y);
      g.ellipse(x, y, 9, 4.6).stroke({ color: 0xffffff, width: 1.6, alpha: 0.95 });
    }
    const b = this.sel.b;
    if (b && this.rts.byId.has(b.id)) {
      const P = (a, c) => [isoX(a, c), isoY(a, c)];
      g.poly([P(b.x, b.y), P(b.x + b.w, b.y), P(b.x + b.w, b.y + b.d), P(b.x, b.y + b.d)].flat()).stroke({ color: 0xffffff, width: 2, alpha: 0.9 });
    }
    // construction progress bars
    for (const o of this.rts.s.b) {
      if (o.done) continue;
      const cx = o.x + o.w / 2, cy = o.y + o.d / 2, x = isoX(cx, cy) - 16, y = isoY(cx, cy) - 8 - o.w * 6;
      f.rect(x - 1, y - 1, 34, 6).fill({ color: 0x1a120a, alpha: 0.75 });
      f.rect(x, y, 32 * o.prog, 4).fill({ color: 0xe9c15a });
    }
    // command markers
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const m = this.flashes[i]; m.t += dt;
      if (m.t > 0.6) { this.flashes.splice(i, 1); continue; }
      const k = 1 - m.t / 0.6, s = 0.25 + k * 0.4;
      const P = (a, c) => [isoX(m.x + a, m.y + c), isoY(m.x + a, m.y + c)];
      g.poly([P(0, -s), P(s, 0), P(0, s), P(-s, 0)].flat()).stroke({ color: m.color, width: 2, alpha: k });
    }
  }
}

const game = new Game();
window.game = game;
game.start().catch(e => { console.error(e); document.getElementById('loading').innerHTML = '<div style="padding:30px;color:#f6eedb">Failed to start: ' + e.message + '</div>'; });

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(BASE + 'sw.js').catch(() => {});
