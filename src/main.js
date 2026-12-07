import * as THREE from 'three';
import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/600.css';
import './style.css';
import { GameMap } from './map.js';
import { buildTerrain } from './terrain.js';
import { buildWater, buildSky } from './water.js';
import * as M from './models.js';
import { Pools } from './instances.js';
import { Sim } from './sim.js';
import { CameraRig } from './controls.js';
import { BUILDINGS } from './data.js';
import { UI } from './ui.js';
import { mulberry32 } from './noise.js';
import { Boats } from './boats.js';
import { view } from './view.js';
import { patchWorld, worldUniforms } from './fx.js';

const SAVE_KEY = 'goldenhorn-save-v1';
const BASE = import.meta.env.BASE_URL;
const lbar = document.getElementById('lbar');
const progress = p => { lbar.style.width = (p * 100) + '%'; return new Promise(r => setTimeout(r, 0)); };

class Game {
  async start() {
    view.update();
    const canvas = document.getElementById('c');
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // Phones: render below the 3x screen density and adapt it to the measured frame rate.
    this.mobile = matchMedia('(pointer: coarse)').matches;
    this.dprMax = Math.min(window.devicePixelRatio, this.mobile ? 1.6 : 2);
    this.dpr = this.dprMax;
    renderer.setPixelRatio(this.dpr);
    renderer.setSize(view.W, view.H, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#c8d5d9', 100, 600);
    const camera = this.camera = new THREE.PerspectiveCamera(38, view.W / view.H, 0.3, 5000);

    // warm late-afternoon light, Anno style
    this.sunDir = new THREE.Vector3(-0.6, 0.55, 0.42).normalize();
    const hemi = new THREE.HemisphereLight('#cfe0f2', '#8a7452', 1.25);
    scene.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight('#ffe1b5', 2.9);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(this.mobile ? 1024 : 2048);
    sun.shadow.autoUpdate = false;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);

    await progress(0.1);
    const map = this.map = new GameMap();
    await map.load(BASE);
    await progress(0.3);
    this.terrain = buildTerrain(map, scene);
    this.terrain.mat.userData.key = 'terrain'; patchWorld(this.terrain.mat);
    await progress(0.45);
    this.water = buildWater(map, scene, this.sunDir);
    this.sky = buildSky(scene);
    this.pools = new Pools(scene);
    this.sim = new Sim(map);
    this.rig = new CameraRig(camera, canvas, map);
    this.ui = new UI(this);
    await progress(0.55);

    this.buildLandmarks();
    await progress(0.65);
    this.buildTrees();
    await progress(0.75);
    this.ents = new Map();
    this.anims = [];
    this.mills = new Map();
    this.sim.on((t, d) => this.onSim(t, d));

    // load or create
    let save = null;
    try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { }
    if (save && save.v === 1) { this.sim.load(save); this.loadingEnts = true; for (const b of this.sim.s.b) this.addEnt(b, false); this.loadingEnts = false; this.blockLandmarks(); }
    else { this.sim.newGame(); this.blockLandmarks(); this.seeding = true; this.seedWorld(); this.seeding = false; }
    this.updateOwnership();
    this.boats = new Boats(this, scene);
    await progress(0.9);

    // camera start
    const [sx, sz] = this.geo(41.0105, 28.9665);
    // Open on the player's city: the middle of their buildings, at a close angled view.
    let st = this.sim.s.cam || { x: sx, z: sz + 2, d: 20, yaw: 0.5 };
    const mk = this.sim.s.b.find(b => b.type === 'market') || { x: sx, y: sz, w: 0, d: 0 };
    const own = this.sim.s.b.filter(b => b.type === 'house' && Math.hypot(b.x - mk.x, b.y - mk.y) < 45);
    if (own.length) {
      const cx = own.reduce((a, b) => a + b.x + b.w / 2, 0) / own.length, cz = own.reduce((a, b) => a + b.y + b.d / 2, 0) / own.length;
      if (Math.hypot(st.x - cx, st.z - cz) > 40 || st.d > 60) st = { x: cx, z: cz + 2, d: 20, yaw: st.yaw ?? 0.5 };
    }
    this.rig.flyTo(st.x, st.z, Math.min(st.d, 60)); this.rig.yaw = st.yaw;
    this.rig.onTap = (x, y) => this.tap(x, y);
    this.rig.onDrag = (ph, x, y) => this.drag(ph, x, y);
    this.rig.onHover = (x, y) => { if (this.mode) this.moveGhost(x, y); };

    this.ui.init();
    // offline progress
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

    this.last = performance.now(); this.time = 0;
    this.acc = 0;
    renderer.setAnimationLoop(() => this.frame());
    await progress(1);
    const ld = document.getElementById('loading'); ld.style.opacity = 0; setTimeout(() => ld.remove(), 700);
  }

  save() {
    const s = this.sim.s;
    s.real = Date.now();
    s.cam = { x: this.rig.target.x, z: this.rig.target.z, d: this.rig.dist, yaw: this.rig.yaw };
    const clean = { ...s, b: s.b.map(({ cov, h, ga, eff, st, ...rest }) => rest) };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(clean)); } catch (e) { }
  }

  adaptResolution(raw) {
    const a = this.perf || (this.perf = { n: 0, sum: 0 });
    if (raw > 0.2) return; // tab switch or hitch, not a real frame
    a.n++; a.sum += raw;
    if (a.n < 90) return;
    const avg = a.sum / a.n; a.n = 0; a.sum = 0;
    let d = this.dpr;
    if (avg > 0.021 && d > 0.75) d = Math.max(0.75, d - 0.2);
    else if (avg < 0.0175 && d < this.dprMax) d = Math.min(this.dprMax, d + 0.1);
    if (d !== this.dpr) { this.dpr = d; this.renderer.setPixelRatio(d); this.renderer.setSize(view.W, view.H, false); }
  }

  resize() {
    view.update();
    this.renderer.setSize(view.W, view.H, false);
    this.camera.aspect = view.W / view.H; this.camera.updateProjectionMatrix();
  }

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
      if (fp.land && fp.min > 0.12 && fp.max - fp.min < 1.2) return { x, y, y0: fp.max };
    }
    return null;
  }
  buildLandmarks() {
    const lm = this.map.meta.landmarks, s = this.scene;
    const mat = this.pools.mat;
    this.landmarks = [];
    const put = (geo, key, w, d, rot = 0) => {
      const p = this.findSpot(lm[key][0], lm[key][1], w, d);
      if (!p) return;
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
      m.position.set(p.x + w / 2, p.y0, p.y + d / 2); m.rotation.y = rot; s.add(m);
      this.landmarks.push({ x: p.x, y: p.y, w, d, key, mesh: m });
    };
    put(M.hagiaSophia(), 'hagiasophia', 4, 3);
    put(M.galataTower(), 'galata', 1, 1);
    put(M.rumeliHisari(), 'rumelihisari', 3, 3, 0.4);
    const mt = new THREE.Mesh(M.maidenTower(), mat); mt.castShadow = true;
    mt.position.set(lm.maidenstower[0], 0, lm.maidenstower[1]); s.add(mt);
    // Theodosian land walls
    const segGeo = M.wallSegment(), towGeo = M.wallTower();
    const pts = this.map.meta.walls;
    const segs = [], towers = [];
    this.wallCells = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / 1.0));
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const ax = x0 + (x1 - x0) * t0, ay = y0 + (y1 - y0) * t0, bx = x0 + (x1 - x0) * t1, by = y0 + (y1 - y0) * t1;
        const mx = (ax + bx) / 2, my = (ay + by) / 2, h = Math.max(0.1, this.map.heightAt(mx, my));
        const m = new THREE.Matrix4().compose(new THREE.Vector3(mx, h, my), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(by - ay, bx - ax)), new THREE.Vector3(L / n + 0.05, 1, 1));
        segs.push(m);
        this.wallCells.push([Math.floor(mx), Math.floor(my)]);
        if (k % 3 === 0) towers.push(new THREE.Matrix4().makeTranslation(ax, Math.max(0.1, this.map.heightAt(ax, ay)), ay));
      }
    }
    const mk = (geo, list) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; s.add(im); };
    mk(segGeo, segs); mk(towGeo, towers);
  }
  blockLandmarks() {
    for (const l of this.landmarks) for (let j = 0; j < l.d; j++) for (let i = 0; i < l.w; i++) this.sim.blockCell(l.x + i, l.y + j);
    for (const [x, y] of this.wallCells) this.sim.blockCell(x, y);
  }
  buildTrees() {
    const map = this.map, r = mulberry32(42);
    const lists = { cy: [], rd: [], pn: [] };
    this.treeCells = new Map();
    const q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
      const i = y * map.W + x, d = map.treeDensity[i];
      let n = 0;
      if (d > 0.25) n = r() < d * 0.75 ? (d > 0.7 ? 2 : 1) : 0;
      else if (map.sd[i] > 1 && r() < 0.012) n = 1;
      if (!n) continue;
      for (let k = 0; k < n; k++) {
        const tx = x + 0.15 + r() * 0.7, tz = y + 0.15 + r() * 0.7, h = map.heightAt(tx, tz);
        if (h < 0.2) continue;
        const kind = r(); const s = 0.8 + r() * 0.6;
        const key = kind < 0.3 ? 'cy' : kind < 0.75 ? 'rd' : 'pn';
        q.setFromAxisAngle(up, r() * 6.28); sc.set(s, s * (0.85 + r() * 0.3), s); p.set(tx, h - 0.02, tz);
        lists[key].push(new THREE.Matrix4().compose(p, q, sc));
        const arr = this.treeCells.get(i) || []; arr.push([key, lists[key].length - 1]); this.treeCells.set(i, arr);
      }
    }
    // Trees live in 48x48-tile chunks so the camera and the shadow pass only draw what is near,
    // and far chunks switch to a low-poly version.
    const geos = { cy: M.treeCypress(), rd: M.treeRound(), pn: M.treePine() };
    this.treeLo = { cy: M.treeCypressLo(), rd: M.treeRoundLo(), pn: M.treePineLo() };
    this.treeHi = geos;
    const CS = 48, ncx = Math.ceil(map.W / CS);
    const buckets = new Map();
    this.treeRef = { cy: [], rd: [], pn: [] };
    for (const k of Object.keys(lists)) lists[k].forEach((m, i) => {
      const x = m.elements[12], z = m.elements[14];
      const key = k + ':' + (Math.floor(z / CS) * ncx + Math.floor(x / CS));
      let bk = buckets.get(key); if (!bk) { bk = { k, cx: (Math.floor(x / CS) + 0.5) * CS, cz: (Math.floor(z / CS) + 0.5) * CS, list: [] }; buckets.set(key, bk); }
      this.treeRef[k][i] = [bk, bk.list.length]; bk.list.push(m);
    });
    this.treeChunks = [];
    const c = new THREE.Color();
    for (const bk of buckets.values()) {
      const im = new THREE.InstancedMesh(geos[bk.k], this.pools.mat, bk.list.length);
      bk.list.forEach((m, i) => { im.setMatrixAt(i, m); const v = r(); c.setRGB(0.82 + v * 0.3, 0.85 + v * 0.25 + r() * 0.06, 0.8 + r() * 0.2); im.setColorAt(i, c); });
      im.computeBoundingSphere();
      im.castShadow = true; im.receiveShadow = true;
      this.scene.add(im); bk.mesh = im; bk.lod = 0; this.treeChunks.push(bk);
    }
    this.treeCount = lists.cy.length + lists.rd.length + lists.pn.length;
  }
  updateTrees(tg, D, shadowExt) {
    const vis = D * 3.2 + 70, hi = D * 1.4 + 40, sh = shadowExt + 40;
    for (const ch of this.treeChunks) {
      const d = Math.hypot(ch.cx - tg.x, ch.cz - tg.z) - 34;
      const m = ch.mesh;
      m.visible = d < vis;
      if (!m.visible) continue;
      const lod = d < hi ? 0 : 1;
      if (lod !== ch.lod) { m.geometry = lod ? this.treeLo[ch.k] : this.treeHi[ch.k]; ch.lod = lod; }
      m.castShadow = d < sh && lod === 0;
    }
  }
  clearTrees(b) {
    const Z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
      const arr = this.treeCells.get((b.y + j) * this.map.W + b.x + i);
      if (!arr) continue;
      for (const [k, idx] of arr) { const [bk, j] = this.treeRef[k][idx]; bk.mesh.setMatrixAt(j, Z); bk.mesh.instanceMatrix.needsUpdate = true; }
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
  roadMask(b) {
    const W = this.map.W, occ = this.sim.occ; let m = 0;
    const isR = (x, y) => { if (!this.map.inside(x, y)) return false; const id = occ[y * W + x]; return id > 0 && this.sim.byId.get(id)?.type === 'road'; };
    if (isR(b.x, b.y - 1)) m |= 1; if (isR(b.x + 1, b.y)) m |= 2; if (isR(b.x, b.y + 1)) m |= 4; if (isR(b.x - 1, b.y)) m |= 8;
    return m;
  }
  refreshRoadsAround(b) {
    const W = this.map.W;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const x = b.x + dx, y = b.y + dy; if (!this.map.inside(x, y)) continue;
      const id = this.sim.occ[y * W + x]; const n = id > 0 && this.sim.byId.get(id);
      if (n && n.type === 'road' && this.ents.get(n.id)?.mask !== this.roadMask(n)) { this.removeEnt(n); this.addEnt(n, false); }
    }
  }
  modelKey(b) {
    if (b.type === 'house') return ['house' + b.tier, b.v % 4];
    if (b.type === 'road') return ['road', this.roadMask(b)];
    return [b.type, 0];
  }
  matFor(b, scaleY = 1) {
    const fp = this.map.footprint(b.x, b.y, b.w, b.d);
    const y0 = Math.max(0.18, b.type === 'road' ? (fp.min + fp.max) / 2 + 0.02 : fp.max);
    return new THREE.Matrix4().compose(new THREE.Vector3(b.x + b.w / 2, y0, b.y + b.d / 2),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.type === 'road' ? 0 : b.rot * Math.PI / 2), new THREE.Vector3(1, scaleY, 1));
  }
  addEnt(b, animate = true) {
    const [k, v] = this.modelKey(b);
    const pool = this.pools.get(k + ':' + v, M.MODELS[k][v], { cast: b.type !== 'road' });
    let tint = null;
    if (b.type === 'house' || b.type === 'road') {
      const r = ((b.id * 2654435761) >>> 0) / 4294967296, r2 = ((b.id * 1597334677) >>> 0) / 4294967296;
      const k = b.type === 'road' ? 0.94 + r * 0.1 : 0.9 + r * 0.14;
      tint = new THREE.Color(k, k * (0.98 + r2 * 0.04), k * (0.95 + r2 * 0.06));
    }
    const id = pool.add(this.matFor(b, animate && b.type !== 'road' ? 0.01 : 1), tint);
    const e = { pool, id, mask: b.type === 'road' ? v : undefined };
    this.ents.set(b.id, e);
    if (animate && b.type !== 'road') this.anims.push({ b, e, t: 0 });
    if (b.type === 'road' && !this.loadingEnts) this.refreshRoadsAround(b);
    this.clearTrees(b);
    if (b.type === 'mill') {
      const sp = this.pools.get('sails', M.millSails(), { cast: true });
      this.mills.set(b.id, { pool: sp, id: sp.add(new THREE.Matrix4()), b, a: Math.random() * 6 });
    }
  }
  removeEnt(b) {
    const e = this.ents.get(b.id); if (!e) return;
    e.pool.remove(e.id); this.ents.delete(b.id);
    const m = this.mills.get(b.id); if (m) { m.pool.remove(m.id); this.mills.delete(b.id); }
  }
  onSim(type, d) {
    if (type === 'add') this.addEnt(d, !this.seeding);
    else if (type === 'remove') { this.removeEnt(d); if (d.type === 'road') this.refreshRoadsAround(d); }
    else if (type === 'upgrade') { this.removeEnt(d); this.addEnt(d, !this.sim.silent); }
    else if (type === 'claim') this.updateOwnership();
    this.ui.onSim(type, d);
  }
  updateOwnership() {
    const { own, ownTex } = this.terrain, map = this.map;
    for (let i = 0; i < map.W * map.H; i++) {
      const r = map.region[i];
      own[i * 4] = r && this.sim.ownedId(r) ? 255 : 0;
      own[i * 4 + 1] = r && r === this.highlight ? 200 : 0;
    }
    ownTex.needsUpdate = true;
  }
  setHighlight(rid) { if (this.highlight !== rid) { this.highlight = rid; this.updateOwnership(); } }

  // ---------- interaction ----------
  cellAt(x, y) { const p = this.rig.pick(x, y); return p ? { x: Math.floor(p.x), y: Math.floor(p.z), p } : null; }
  tap(x, y) {
    if (this.mode) { this.moveGhost(x, y); this.tryPlace(); return; }
    const c = this.cellAt(x, y);
    if (!c || !this.map.inside(c.x, c.y)) { this.select(null); return; }
    const id = this.sim.occ[c.y * this.map.W + c.x];
    if (id > 0) { this.select(this.sim.byId.get(id)); return; }
    const r = this.map.regionAt(c.x, c.y);
    if (r && !this.sim.ownedId(r)) { this.select(null); this.ui.showRegion(r); this.setHighlight(r); return; }
    this.select(null);
  }
  select(b) {
    this.selected = b;
    this.setHighlight(0);
    if (!b) { this.ui.hideInfo(); this.setRing(null); return; }
    const def = BUILDINGS[b.type];
    this.setRing(def.radius ? { x: b.x + b.w / 2, z: b.y + b.d / 2, r: def.radius } : null);
    this.ui.showInfo(b);
  }
  setRing(r) {
    this.terrain.uniforms.uRing.value.set(r ? r.x : 0, r ? r.z : 0, r ? r.r : 0, r ? 1 : 0);
  }
  enterBuild(type) {
    this.exitBuild(false);
    this.select(null);
    this.mode = { type, rot: 0, x: -1, y: -1 };
    const [k, v] = type === 'house' ? ['house0', 0] : [type, 0];
    const gm = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.75, emissive: '#2a6a2a', emissiveIntensity: 0.6, roughness: 0.8 });
    this.ghost = new THREE.Mesh(M.MODELS[k][v], gm);
    this.ghost.visible = false;
    this.scene.add(this.ghost);
    this.rig.dragMode = true;
    this.terrain.uniforms.uGrid.value = 1;
    // start ghost at screen centre
    this.moveGhost(view.W / 2, view.H / 2);
    this.ui.buildMode(true, type);
  }
  exitBuild(ui = true) {
    if (this.ghost) { this.scene.remove(this.ghost); this.ghost.material.dispose(); this.ghost = null; }
    this.mode = null; this.rig.dragMode = false; this.terrain.uniforms.uGrid.value = 0; this.setRing(null); this.setHighlight(0);
    if (ui) this.ui.buildMode(false);
  }
  rotateGhost() { if (!this.mode) return; this.mode.rot = (this.mode.rot + 1) % 4; this.updateGhost(); }
  moveGhost(sx, sy) {
    if (!this.mode) return;
    // lift the ghost above the finger on touch so it is not hidden
    const c = this.cellAt(sx, sy - (this.touchLift || 0));
    if (!c) return;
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
    const fake = { x, y, w, d, rot: r, type };
    this.ghost.visible = this.map.inside(x, y);
    if (this.ghost.visible) this.ghost.matrixAutoUpdate = false, this.ghost.matrix.copy(this.matFor(fake));
    this.ghost.material.emissive.set(chk.ok ? '#3d8a3a' : '#a02a20');
    this.terrain.uniforms.uGhost.value.set(x + w / 2, y + d / 2);
    const def = BUILDINGS[type];
    this.setRing(def.radius ? { x: x + w / 2, z: y + d / 2, r: def.radius } : null);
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
    this.touchLift = 0;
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
    // Idle (nothing moving under the finger): 30 fps is plenty and keeps the phone cool.
    const busy = this.rig.moving() || this.mode || this.anims.length || now - (this.rig.lastInput || 0) < 1500;
    if (!busy && now - this.last < 31) return;
    const raw = (now - this.last) / 1000; this.last = now;
    if (busy) this.adaptResolution(raw);
    const dt = Math.min(0.05, raw);
    const t = (this.time += dt);
    this.acc += Math.min(raw, 5);
    while (this.acc >= 1) { this.acc -= 1; this.sim.step(1); this.ui.tick(); }
    this.rig.update(dt);
    // fog & shadows follow zoom
    const D = this.rig.dist;
    this.scene.fog.near = D * 1.6 + 20; this.scene.fog.far = D * 6 + 160;
    const tg = this.rig.target;
    const ext = Math.min(90, D * 1.7 + 10);
    const sc = this.sun.shadow.camera;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = ext * 7 + 120; sc.updateProjectionMatrix();
    this.sun.position.copy(tg).addScaledVector(this.sunDir, ext * 3 + 50);
    this.sun.target.position.copy(tg);
    this.sun.castShadow = D < 120;
    // The shadow map is a second full render: redo it only when the view or the city changes.
    const key = Math.round(tg.x * 4) + ',' + Math.round(tg.z * 4) + ',' + Math.round(D * 2);
    if (key !== this.shadowKey || this.anims.length || now - (this.shadowAt || 0) > 700) { this.sun.shadow.needsUpdate = true; this.shadowKey = key; this.shadowAt = now; }
    this.updateTrees(tg, D, ext);
    this.sky.position.copy(this.camera.position);
    this.water.uniforms.uTime.value = t; worldUniforms.uTime.value = t;
    // construction animations
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i]; a.t += dt / 0.7;
      const k = Math.min(1, a.t), s = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      if (this.ents.get(a.b.id) !== a.e) { this.anims.splice(i, 1); continue; }
      a.e.pool.set(a.e.id, this.matFor(a.b, Math.max(0.01, k >= 1 ? 1 : s)));
      if (k >= 1) this.anims.splice(i, 1);
    }
    // windmill sails
    const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), qs = new THREE.Quaternion();
    for (const m of this.mills.values()) {
      m.a += dt * 1.4 * (m.b.eff ?? 1);
      const base = this.matFor(m.b);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.b.rot * Math.PI / 2);
      qs.setFromAxisAngle(new THREE.Vector3(0, 0, 1), m.a);
      const off = new THREE.Vector3(0, 0.72, 0.33).applyQuaternion(q);
      const pos = new THREE.Vector3().setFromMatrixPosition(base).add(off);
      tmp.compose(pos, q.clone().multiply(qs), new THREE.Vector3(1, 1, 1));
      m.pool.set(m.id, tmp);
    }
    this.boats.update(dt, t);
    this.renderer.render(this.scene, this.camera);
  }
}

const game = new Game();
window.game = game; window.__M = M; window.__THREE = THREE;
game.start().catch(e => { console.error(e); document.getElementById('loading').innerHTML = '<div style="padding:30px;color:#f6eedb">Failed to start: ' + e.message + '</div>'; });

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(BASE + 'sw.js').catch(() => {});
