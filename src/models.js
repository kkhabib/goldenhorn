// Procedural Ottoman architecture. Each model is one merged BufferGeometry with vertex colours,
// so the whole city renders with a handful of instanced draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';

export const P = {
  lime: '#ebe2cf', lime2: '#e0d3b8', ochre: '#d9b47e', sand: '#cbb592', stone: '#cdbd9c', stoneD: '#9a8a6e', ashlar: '#d8caad',
  oxblood: '#94412f', mustard: '#c4974c', slate: '#6c8590', sage: '#879572', rose: '#c48c78', umber: '#8a6446',
  roof: '#9a4632', roof2: '#a8573a', roofD: '#743425', lead: '#8794a0', leadL: '#a4afb9',
  wood: '#74502f', woodD: '#4b331f', gold: '#c9a13f', dark: '#2a231f', glass: '#34404a', white: '#f2ede2',
  field: '#d2ab4b', field2: '#b18d3b', leaf: '#4a6a2b', leaf2: '#5d7d34', cypress: '#28402a', olive: '#8a9862',
  cloth1: '#a8302f', cloth2: '#2a5f86', cloth3: '#d2a03d', cloth4: '#3f7a52', water: '#4c9fb0', sheep: '#ece6d8', earth: '#8f7c5c',
};

export class B {
  constructor() { this.parts = []; }
  add(g, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    this.parts.push(g); return this;
  }
  box(w, h, d, x, y, z, color, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, ry); }
  cyl(rt, rb, h, x, y, z, color, seg = 12) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y + h / 2, z); }
  cone(r, h, x, y, z, color, seg = 12, ry = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z, ry); }
  hip(w, d, h, x, y, z, color) {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(w, h, d);
    return this.add(g, color, x, y + h / 2, z);
  }
  // hipped roof with ridge (for long buildings) + eave board
  roof(w, d, h, x, y, z, color, eave = 0.06) {
    this.box(w + eave * 2, 0.022, d + eave * 2, x, y - 0.01, z, P.woodD);
    let rot = 0;
    if (d > w) { [w, d] = [d, w]; rot = Math.PI / 2; }
    const ridge = (w - d) * 0.5;
    const hw = (w + eave * 2) / 2, hd = (d + eave * 2) / 2;
    if (ridge < 0.01) return this.hip(w + eave * 2, d + eave * 2, h, x, y + 0.012, z, color);
    const v = [[-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd], [-ridge, h, 0], [ridge, h, 0]];
    const f = [[0, 4, 5], [0, 5, 1], [1, 5, 2], [2, 5, 4], [2, 4, 3], [3, 4, 0]];
    const pos = [];
    for (const [a, b2, c] of f) {
      const A = new THREE.Vector3(...v[a]), Bv = new THREE.Vector3(...v[b2]), Cv = new THREE.Vector3(...v[c]);
      const n = new THREE.Vector3().subVectors(Bv, A).cross(new THREE.Vector3().subVectors(Cv, A));
      const cen = A.clone().add(Bv).add(Cv).divideScalar(3); cen.y -= h * 0.3;
      if (n.dot(cen) < 0) pos.push(...v[a], ...v[c], ...v[b2]); else pos.push(...v[a], ...v[b2], ...v[c]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    this.add(g, color, x, y + 0.012, z, rot);
    this.add(new THREE.BoxGeometry(ridge * 2 + 0.02, 0.018, 0.025), P.roofD, x, y + h + 0.013, z, rot);
    return this;
  }
  gable(w, d, h, x, y, z, color, ry = 0) {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
    return this.add(g, color, x, y, z, ry);
  }
  dome(r, x, y, z, color, seg = 20, squash = 1) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(5, seg / 2 | 0), 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, squash, 1);
    return this.add(g, color, x, y, z);
  }
  sphere(r, x, y, z, color, sx = 1, sy = 1, sz = 1, det = 1) {
    const g = new THREE.IcosahedronGeometry(r, det); g.scale(sx, sy, sz); return this.add(g, color, x, y, z);
  }
  alem(x, y, z, s = 1) { // finial with crescent
    this.cyl(0.006 * s, 0.006 * s, 0.07 * s, x, y, z, P.gold, 5);
    this.sphere(0.012 * s, x, y + 0.03 * s, z, P.gold, 1, 1, 1, 0);
    const t = new THREE.TorusGeometry(0.022 * s, 0.005 * s, 4, 10, Math.PI * 1.25); t.rotateZ(Math.PI * 0.62);
    return this.add(t, P.gold, x, y + 0.085 * s, z);
  }
  // dome on a windowed drum
  bigDome(r, x, y, z, drumH = 0.1, seg = 24, wins = 12, squash = 0.92, wall = P.lime) {
    if (drumH > 0) {
      this.cyl(r * 0.98, r * 1.02, drumH, x, y, z, wall, seg);
      for (let i = 0; i < wins; i++) {
        const a = i / wins * Math.PI * 2;
        this.add(new THREE.BoxGeometry(r * 0.16, drumH * 0.55, 0.012), P.glass, x + Math.sin(a) * r * 1.0, y + drumH * 0.5, z + Math.cos(a) * r * 1.0, a);
        this.add(new THREE.BoxGeometry(0.02, drumH * 1.02, 0.03), wall, x + Math.sin(a + Math.PI / wins) * r * 1.02, y + drumH * 0.5, z + Math.cos(a + Math.PI / wins) * r * 1.02, a);
      }
      this.cyl(r * 1.05, r * 1.05, 0.012, x, y + drumH, z, P.stone, seg);
    }
    this.dome(r, x, y + drumH + 0.01, z, P.lead, seg, squash);
    return this.alem(x, y + drumH + r * squash + 0.005, z, Math.max(0.8, r * 2.4));
  }
  minaret(x, y, z, h, r = 0.055, balconies = 1) {
    this.box(r * 2.9, h * 0.1, r * 2.9, x, y, z, P.ashlar);
    this.cyl(r * 1.15, r * 1.35, h * 0.04, x, y + h * 0.1, z, P.stone, 12);
    const shaftTop = 0.74;
    this.cyl(r, r * 1.08, h * (shaftTop - 0.14), x, y + h * 0.14, z, P.white, 12);
    for (let i = 0; i < balconies; i++) {
      const by = y + h * (shaftTop - 0.06 - i * 0.16);
      this.cyl(r * 1.65, r * 1.05, h * 0.03, x, by, z, P.stone, 12);
      const tr = new THREE.TorusGeometry(r * 1.6, 0.005, 3, 14); tr.rotateX(Math.PI / 2);
      this.add(tr, P.stone, x, by + h * 0.05, z);
    }
    this.cyl(r * 0.85, r * 0.92, h * 0.09, x, y + h * shaftTop, z, P.white, 12);
    this.cone(r * 1.02, h * 0.2, x, y + h * (shaftTop + 0.09), z, P.lead, 12);
    return this.alem(x, y + h * (shaftTop + 0.29), z, 0.9);
  }
  // windows (and a door) on the faces of a w x d box standing at y0
  windows(x, z, w, d, y0, h, { rows = 1, color = P.glass, frame = P.white, door = true, arched = false, shutters = null, front = true, sides = true, s: sc = 1 } = {}) {
    const faces = [];
    if (front) faces.push([0, d / 2, w, 0]);
    faces.push([0, -d / 2, w, Math.PI]);
    if (sides) { faces.push([w / 2, 0, d, Math.PI / 2]); faces.push([-w / 2, 0, d, -Math.PI / 2]); }
    const ww = 0.065 * sc, wh = Math.min(0.11 * sc, h / rows * 0.45);
    faces.forEach(([fx, fz, len, ry], fi) => {
      const n = Math.max(1, Math.floor(len / (0.2 * sc)));
      for (let row = 0; row < rows; row++) {
        const wy = y0 + h * (row + 0.55) / rows - wh / 2;
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n - 0.5;
          if (door && front && fi === 0 && row === 0 && i === Math.floor(n / 2)) continue;
          const ox = Math.cos(ry) * t * len, oz = -Math.sin(ry) * t * len;
          const nx = Math.sin(ry) * 0.006, nz = Math.cos(ry) * 0.006;
          this.add(new THREE.BoxGeometry(ww + 0.022, wh + 0.022, 0.01), frame, x + fx + ox + nx, wy + wh / 2, z + fz + oz + nz, ry);
          this.add(new THREE.BoxGeometry(ww, wh, 0.012), color, x + fx + ox + nx * 1.8, wy + wh / 2, z + fz + oz + nz * 1.8, ry);
          if (arched) this.add(new THREE.CylinderGeometry(ww / 2, ww / 2, 0.012, 8, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), color, x + fx + ox + nx * 1.8, wy + wh, z + fz + oz + nz * 1.8, ry);
          if (shutters) for (const s of [-1, 1]) this.add(new THREE.BoxGeometry(ww * 0.5, wh, 0.01), shutters, x + fx + ox + nx * 2 + Math.cos(ry) * s * ww * 0.8, wy + wh / 2, z + fz + oz + nz * 2 - Math.sin(ry) * s * ww * 0.8, ry);
        }
      }
    });
    if (door && front) {
      this.add(new THREE.BoxGeometry(0.1, 0.15, 0.014), P.woodD, x, y0 + 0.075, z + d / 2 + 0.008);
      this.add(new THREE.CylinderGeometry(0.05, 0.05, 0.014, 8, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), P.woodD, x, y0 + 0.15, z + d / 2 + 0.008);
    }
    return this;
  }
  build(ao = 0.32, aoH = 0.35) {
    const g = mergeGeometries(this.parts, false);
    const pos = g.attributes.position, col = g.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const k = 1 - ao * Math.max(0, 1 - pos.getY(i) / aoH);
      col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
    }
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

function plinth(b, w, d, color = P.stoneD, top = '#a8996f') {
  b.box(w, 1.6, d, 0, -1.58, 0, color);
  b.box(w, 0.03, d, 0, 0, 0, top);
  return b;
}
function shrub(b, x, z, s = 1, c = P.leaf) { b.sphere(0.07 * s, x, 0.07 * s, z, c, 1, 0.85, 1, 0); b.sphere(0.05 * s, x + 0.05 * s, 0.05 * s, z + 0.02, P.leaf2, 1, 0.9, 1, 0); }
function tree(b, x, z, s = 1) { b.cyl(0.018 * s, 0.026 * s, 0.16 * s, x, 0.03, z, P.woodD, 5); foliage(b, x, 0.25 * s, z, 0.12 * s, 0.1 * s, 0.12 * s, 12, 0.05 * s, ['#43642a', P.leaf, P.leaf2, '#6e923c'], Math.abs((x * 977 + z * 131) * 1000 | 0) + 7); }
function cypress(b, x, z, s = 1) { b.cyl(0.012 * s, 0.018 * s, 0.06 * s, x, 0.03, z, P.woodD, 5); b.cone(0.07 * s, 0.5 * s, x, 0.07 * s, z, P.cypress, 8); b.cone(0.055 * s, 0.25 * s, x, 0.42 * s, z, '#2f4a30', 8); }
function fence(b, x0, z0, x1, z1, c = P.wood, h = 0.06) {
  const L = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0);
  b.box(L, 0.012, 0.012, (x0 + x1) / 2, h, (z0 + z1) / 2, c, a); b.box(L, 0.012, 0.012, (x0 + x1) / 2, h * 0.45, (z0 + z1) / 2, c, a);
  const n = Math.max(2, Math.round(L / 0.15));
  for (let i = 0; i <= n; i++) b.box(0.015, h + 0.02, 0.015, x0 + (x1 - x0) * i / n, 0.03, z0 + (z1 - z0) * i / n, P.woodD);
}
function wallRun(b, x0, z0, x1, z1, c = P.stone, h = 0.09, t = 0.035) {
  const L = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0);
  b.box(L, h, t, (x0 + x1) / 2, 0.03, (z0 + z1) / 2, c, a);
  b.box(L, 0.014, t + 0.014, (x0 + x1) / 2, 0.03 + h, (z0 + z1) / 2, P.roofD, a);
}

// ---------- residences ----------
// Peasants: small whitewashed stone cottage with tiled roof, yard wall, garden.
function house0(v) {
  const r = mulberry32(v * 31 + 1), b = new B();
  plinth(b, 0.94, 0.94, '#8a7a5e', '#b3a27a');
  const wall = [P.lime, P.ochre, P.lime2, P.sand][v % 4];
  const w = 0.56 + r() * 0.08, d = 0.44 + r() * 0.06, h = 0.28;
  const hx = -0.1, hz = -0.12;
  b.box(w + 0.02, 0.035, d + 0.02, hx, 0.03, hz, P.stoneD);
  b.box(w, h, d, hx, 0.03, hz, wall);
  b.windows(hx, hz, w, d, 0.03, h, { rows: 1, shutters: [P.slate, P.woodD, P.sage, P.oxblood][v % 4], frame: P.white });
  b.roof(w, d, 0.2, hx, 0.03 + h, hz, v % 2 ? P.roof : P.roof2);
  b.box(0.05, 0.13, 0.05, hx + w * 0.3, 0.03 + h + 0.08, hz - d * 0.2, P.lime2); b.box(0.065, 0.015, 0.065, hx + w * 0.3, 0.03 + h + 0.21, hz - d * 0.2, P.roofD);
  b.box(0.22, 0.17, 0.2, 0.3, 0.03, 0.26, P.wood); b.gable(0.26, 0.24, 0.08, 0.3, 0.2, 0.26, P.roofD, Math.PI / 2);
  wallRun(b, -0.45, 0.44, 0.1, 0.44, P.stone, 0.07); wallRun(b, 0.44, 0.44, 0.44, -0.45, P.stone, 0.07);
  b.box(0.18, 0.02, 0.12, -0.12, 0.03, 0.27, '#9a8358');
  for (let i = 0; i < 3; i++) b.sphere(0.025, -0.18 + i * 0.06, 0.06, 0.27, P.leaf2, 1, 0.7, 1, 0);
  if (v % 2) tree(b, 0.28, -0.3, 0.9); else shrub(b, 0.3, -0.3, 1.2);
  return b.build();
}
// Artisans: two-storey timber house with projecting upper floor (cumba) on brackets.
function house1(v) {
  const b = new B();
  plinth(b, 0.96, 0.96, '#8a7a5e', '#b8a882');
  const wall = [P.oxblood, P.mustard, P.slate, P.rose][v % 4];
  const w = 0.66, d = 0.56, h1 = 0.27, h2 = 0.27, z0 = -0.08;
  b.box(w, h1, d, 0, 0.03, z0, P.ashlar);
  b.windows(0, z0, w, d, 0.03, h1, { rows: 1, frame: P.stone, arched: true });
  b.box(w + 0.1, 0.02, d + 0.12, 0, 0.03 + h1, z0 + 0.03, P.woodD);
  for (let i = -2; i <= 2; i++) b.add(new THREE.BoxGeometry(0.02, 0.07, 0.08), P.woodD, i * 0.15, 0.03 + h1 - 0.03, z0 + d / 2 + 0.02, 0, -0.6, 0);
  b.box(w + 0.1, h2, d + 0.12, 0, 0.05 + h1, z0 + 0.03, wall);
  for (let i = -3; i <= 3; i++) b.box(0.014, h2, 0.008, i * (w + 0.1) / 6.5, 0.05 + h1, z0 + 0.03 + (d + 0.12) / 2 + 0.004, P.woodD);
  b.box(w + 0.1, 0.014, 0.008, 0, 0.05 + h1 + h2 * 0.5, z0 + 0.03 + (d + 0.12) / 2 + 0.004, P.woodD);
  b.windows(0, z0 + 0.03, w + 0.1, d + 0.12, 0.05 + h1, h2, { rows: 1, door: false, frame: P.white, shutters: P.woodD });
  b.box(0.26, h2 * 0.85, 0.1, 0.12, 0.07 + h1, z0 + 0.03 + (d + 0.12) / 2 + 0.05, wall);
  for (let i = 0; i < 3; i++) b.box(0.05, 0.1, 0.008, 0.04 + i * 0.08, 0.13 + h1, z0 + 0.03 + (d + 0.12) / 2 + 0.105, P.glass);
  b.hip(0.3, 0.14, 0.06, 0.12, 0.07 + h1 + h2 * 0.85, z0 + 0.03 + (d + 0.12) / 2 + 0.05, P.roofD);
  b.roof(w + 0.1, d + 0.12, 0.24, 0, 0.05 + h1 + h2, z0 + 0.03, v % 2 ? P.roof : P.roof2, 0.08);
  b.box(0.05, 0.14, 0.05, 0.22, 0.05 + h1 + h2 + 0.1, z0 - 0.12, P.lime2); b.box(0.065, 0.015, 0.065, 0.22, 0.05 + h1 + h2 + 0.24, z0 - 0.12, P.roofD);
  wallRun(b, -0.46, 0.46, 0.46, 0.46, P.ashlar, 0.08); b.box(0.12, 0.12, 0.05, -0.25, 0.03, 0.46, P.woodD);
  if (v % 2) tree(b, -0.33, 0.34, 0.8); else cypress(b, 0.38, 0.36, 0.9);
  shrub(b, 0.25, 0.36, 0.9, '#7a8f3a');
  return b.build();
}
// Merchants: three-storey konak, stone ground floor, wide eaves, bay window, walled garden with fountain.
function house2(v) {
  const b = new B();
  plinth(b, 0.98, 0.98, '#8a7a5e', '#c0ae86');
  const wall = [P.rose, P.lime, P.mustard, P.slate][v % 4];
  const w = 0.74, d = 0.62, z0 = -0.1;
  b.box(w, 0.26, d, 0, 0.03, z0, P.ashlar);
  b.windows(0, z0, w, d, 0.03, 0.26, { rows: 1, frame: P.stone, arched: true });
  b.box(w + 0.08, 0.02, d + 0.08, 0, 0.29, z0, P.stone);
  b.box(w + 0.08, 0.5, d + 0.08, 0, 0.31, z0, wall);
  b.windows(0, z0, w + 0.08, d + 0.08, 0.31, 0.5, { rows: 2, door: false, frame: P.white, shutters: P.woodD });
  for (const s of [-1, 1]) b.box(0.016, 0.5, 0.016, s * (w + 0.08) / 2, 0.31, z0 + (d + 0.08) / 2, P.woodD);
  b.box(w + 0.08, 0.016, 0.01, 0, 0.56, z0 + (d + 0.08) / 2 + 0.005, P.woodD);
  b.box(0.32, 0.4, 0.12, 0, 0.36, z0 + (d + 0.08) / 2 + 0.06, wall);
  for (let r2 = 0; r2 < 2; r2++) for (let i = 0; i < 3; i++) b.box(0.06, 0.1, 0.008, -0.09 + i * 0.09, 0.4 + r2 * 0.18, z0 + (d + 0.08) / 2 + 0.122, P.glass);
  for (let i = -1; i <= 1; i += 2) b.add(new THREE.BoxGeometry(0.02, 0.08, 0.1), P.woodD, i * 0.13, 0.33, z0 + (d + 0.08) / 2 + 0.05, 0, -0.6, 0);
  b.roof(w + 0.08, d + 0.08, 0.28, 0, 0.81, z0, P.roof, 0.12);
  for (const s of [-1, 1]) { b.box(0.05, 0.16, 0.05, s * 0.24, 0.98, z0 - 0.15, P.lime2); b.box(0.068, 0.015, 0.068, s * 0.24, 1.14, z0 - 0.15, P.roofD); }
  wallRun(b, -0.48, 0.47, 0.48, 0.47, P.lime, 0.1); wallRun(b, -0.48, 0.47, -0.48, 0.26, P.lime, 0.1); wallRun(b, 0.48, 0.47, 0.48, 0.26, P.lime, 0.1);
  b.box(0.16, 0.15, 0.06, 0.28, 0.03, 0.47, P.woodD); b.cone(0.11, 0.06, 0.28, 0.2, 0.47, P.roofD, 4, Math.PI / 4);
  b.cyl(0.07, 0.08, 0.04, -0.2, 0.03, 0.36, P.stone, 8); b.cyl(0.055, 0.055, 0.01, -0.2, 0.068, 0.36, P.water, 8);
  cypress(b, -0.4, 0.37, 0.8); shrub(b, 0.05, 0.38, 0.9, '#b04a5a'); shrub(b, 0.4, 0.37, 0.8);
  return b.build();
}

// ---------- infrastructure ----------
// mask bits: 1 = -z, 2 = +x, 4 = +z, 8 = -x
export function road(mask = 0) {
  const b = new B(), W = 0.46, C1 = '#a69878', C2 = '#958668', K = '#8a7c60';
  b.box(W, 1.6, W, 0, -1.58, 0, C1);
  const arm = (dx, dz) => {
    const L = (1 - W) / 2, o = W / 2 + L / 2;
    b.box(dx ? L + 0.01 : W, 1.6, dz ? L + 0.01 : W, dx * o, -1.58, dz * o, C1);
    for (const s of [-1, 1]) b.box(dx ? L + 0.01 : 0.03, 0.012, dz ? L + 0.01 : 0.03, dx * o + (dz ? s * W / 2 : 0), 0.02, dz * o + (dx ? s * W / 2 : 0), K);
  };
  if (mask & 1) arm(0, -1); if (mask & 2) arm(1, 0); if (mask & 4) arm(0, 1); if (mask & 8) arm(-1, 0);
  const r = mulberry32(mask + 3);
  for (let i = 0; i < 6; i++) b.box(0.06 + r() * 0.05, 0.008, 0.05 + r() * 0.05, (r() - 0.5) * 0.34, 0.02, (r() - 0.5) * 0.34, r() > 0.5 ? C2 : '#b0a284');
  return b.build(0);
}
function garden() {
  const b = new B(); plinth(b, 0.98, 0.98, '#8a7a5e', '#7f9a48');
  for (const [x0, z0, x1, z1] of [[-0.47, -0.47, 0.47, -0.47], [0.47, -0.47, 0.47, 0.47], [0.47, 0.47, -0.47, 0.47], [-0.47, 0.47, -0.47, -0.47]]) wallRun(b, x0, z0, x1, z1, P.lime, 0.05, 0.03);
  b.box(0.9, 0.012, 0.12, 0, 0.03, 0, '#c9b893'); b.box(0.12, 0.012, 0.9, 0, 0.03, 0, '#c9b893');
  b.cyl(0.15, 0.17, 0.06, 0, 0.03, 0, P.white, 12); b.cyl(0.13, 0.13, 0.012, 0, 0.08, 0, P.water, 12);
  b.cyl(0.02, 0.03, 0.14, 0, 0.03, 0, P.white, 8); b.dome(0.035, 0, 0.17, 0, P.white, 8);
  for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) cypress(b, x, z, 1.05);
  const fl = ['#c0384d', '#d9a13a', '#e7e0d0', '#8e4fa3'];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.sphere(0.035, Math.cos(a) * 0.22, 0.05, Math.sin(a) * 0.22, fl[i % 4], 1, 0.7, 1, 0); }
  return b.build(0.15);
}
function fishery() { // pier toward +z (sea)
  const b = new B(); plinth(b, 0.94, 0.94, '#8a7a5e', '#b3a27a');
  b.box(0.5, 0.25, 0.38, -0.12, 0.03, -0.18, P.wood);
  for (let i = -2; i <= 2; i++) b.box(0.012, 0.25, 0.008, -0.12 + i * 0.1, 0.03, -0.18 + 0.194, P.woodD);
  b.windows(-0.12, -0.18, 0.5, 0.38, 0.03, 0.25, { frame: P.woodD, shutters: P.slate, sides: false });
  b.gable(0.58, 0.46, 0.18, -0.12, 0.28, -0.18, P.roof2, Math.PI / 2);
  b.box(0.2, 0.025, 1.3, 0.2, 0.0, 0.8, '#7c5a36');
  for (let i = 0; i < 9; i++) b.box(0.2, 0.006, 0.02, 0.2, 0.025, 0.2 + i * 0.15, P.woodD);
  for (let i = 0; i < 5; i++) for (const s of [0.11, 0.29]) b.cyl(0.018, 0.02, 1.4, s, -1.4, 0.25 + i * 0.28, P.woodD, 6);
  const hull = new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(0.55, 0.5, 2.4);
  b.add(hull, '#7a4e2a', 0.45, 0.02, 0.95); b.box(0.09, 0.012, 0.4, 0.45, 0.018, 0.95, '#b8743a');
  b.cyl(0.006, 0.006, 0.3, 0.45, 0.02, 0.9, P.woodD, 4);
  for (const s of [-0.38, -0.02]) b.box(0.015, 0.2, 0.015, s, 0.03, 0.22, P.woodD);
  b.add(new THREE.PlaneGeometry(0.34, 0.15, 4, 2), '#5e5c4a', -0.2, 0.15, 0.22);
  b.add(new THREE.PlaneGeometry(0.34, 0.15, 4, 2).rotateY(Math.PI), '#5e5c4a', -0.2, 0.15, 0.22);
  for (let i = 0; i < 3; i++) b.cyl(0.04, 0.045, 0.08, 0.28 + (i % 2) * 0.09, 0.03, -0.3 + i * 0.07, '#8a6238', 8);
  b.box(0.12, 0.05, 0.1, -0.32, 0.03, 0.35, '#c7c0a8');
  return b.build();
}
function triangle(w, h) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(0, h); s.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(s); const g2 = g.clone(); g2.rotateY(Math.PI); return mergeGeometries([g.toNonIndexed(), g2.toNonIndexed()]);
}
function lumber() {
  const b = new B(); plinth(b, 0.94, 0.94, '#8a7a5e', '#8f8358');
  b.box(0.44, 0.24, 0.36, -0.18, 0.03, -0.2, P.wood);
  for (let i = 0; i < 6; i++) b.box(0.445, 0.008, 0.365, -0.18, 0.05 + i * 0.04, -0.2, P.woodD);
  b.windows(-0.18, -0.2, 0.44, 0.36, 0.03, 0.24, { frame: P.woodD, sides: false });
  b.gable(0.52, 0.44, 0.16, -0.18, 0.27, -0.2, P.roofD, 0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - i; j++) b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 8), '#9c6c40', 0.2, 0.08 + i * 0.068, (j - 1.5 + i * 0.5) * 0.08, 0, 0, Math.PI / 2);
  b.cyl(0.07, 0.08, 0.07, -0.22, 0.03, 0.26, '#a77d50', 10); b.add(new THREE.BoxGeometry(0.012, 0.12, 0.04), '#999999', -0.2, 0.14, 0.26, 0, 0, 0.5);
  b.box(0.3, 0.012, 0.25, 0.1, 0.03, 0.3, '#c8a97a');
  b.box(0.18, 0.05, 0.12, 0.3, 0.03, -0.32, '#b89a6a');
  return b.build();
}
function quarry() {
  const b = new B(); plinth(b, 1.94, 1.94, '#8d8270', '#a59a83');
  const r = mulberry32(3);
  for (let i = 0; i < 3; i++) b.box(1.5 - i * 0.3, 0.16, 0.5, -0.1 + i * 0.05, 0.03 + i * 0.16, -0.55 + i * 0.12, i % 2 ? '#c3b79d' : '#b4a88d');
  for (let i = 0; i < 8; i++) b.sphere(0.12 + r() * 0.12, (r() - 0.5) * 1.5, 0.05, -0.7 + r() * 0.2, i % 2 ? '#a79c88' : '#bdb29b', 1.3, 0.8, 1, 0);
  for (let i = 0; i < 9; i++) b.box(0.15, 0.1, 0.15, 0.25 + (i % 3) * 0.17, 0.03 + Math.floor(i / 3) * 0.1, 0.45, i % 2 ? '#e0d6bd' : '#d3c8ad');
  b.box(0.5, 0.26, 0.34, -0.55, 0.03, 0.55, P.wood); b.gable(0.58, 0.42, 0.15, -0.55, 0.29, 0.55, P.roof2, 0);
  b.windows(-0.55, 0.55, 0.5, 0.34, 0.03, 0.26, { frame: P.woodD, sides: false });
  b.cyl(0.025, 0.03, 0.85, -0.05, 0.03, 0.05, P.woodD, 6);
  b.add(new THREE.CylinderGeometry(0.018, 0.018, 0.7, 5), P.wood, 0.18, 0.78, 0.05, 0, 0, Math.PI / 2.8);
  b.cyl(0.003, 0.003, 0.45, 0.42, 0.42, 0.05, '#3a3a3a', 3); b.box(0.12, 0.08, 0.1, 0.42, 0.34, 0.05, '#ddd2b8');
  b.box(0.22, 0.04, 0.16, 0.0, 0.03, 0.75, P.wood); for (const s of [-1, 1]) b.cyl(0.04, 0.04, 0.02, s * 0.1, 0.04, 0.75, P.woodD, 8);
  return b.build();
}
function grainfarm() {
  const b = new B(); plinth(b, 2.94, 2.94, '#8d7a55', '#8b8550');
  const r = mulberry32(5);
  for (let i = 0; i < 9; i++) {
    const x = -0.97 + (i % 3) * 0.97, z = -0.97 + Math.floor(i / 3) * 0.97;
    if (i === 8) continue;
    const ripe = r();
    for (let k = 0; k < 7; k++) b.box(0.86, 0.06 + r() * 0.02, 0.09, x, 0.03, z - 0.38 + k * 0.125, k % 2 ? (ripe > 0.3 ? P.field : '#9bab4e') : P.field2);
  }
  for (let i = 0; i < 2; i++) { fence(b, -1.45, -0.485 + i * 0.97, 1.45, -0.485 + i * 0.97, P.woodD, 0.04); fence(b, -0.485 + i * 0.97, -1.45, -0.485 + i * 0.97, 1.45, P.woodD, 0.04); }
  b.box(0.56, 0.28, 0.42, 0.95, 0.03, 0.9, P.lime); b.windows(0.95, 0.9, 0.56, 0.42, 0.03, 0.28, { shutters: P.slate });
  b.roof(0.56, 0.42, 0.2, 0.95, 0.31, 0.9, P.roof);
  b.box(0.36, 0.24, 0.3, 1.1, 0.03, 1.28, P.wood); b.gable(0.42, 0.36, 0.14, 1.1, 0.27, 1.28, P.roofD, Math.PI / 2);
  for (const [x, z] of [[0.62, 1.25], [0.78, 1.33]]) { b.cyl(0.11, 0.12, 0.14, x, 0.03, z, '#d9b85e', 10); b.cone(0.12, 0.14, x, 0.17, z, '#cfa94e', 10); }
  tree(b, 1.35, 0.62, 1.1);
  return b.build(0.15);
}
function mill() {
  const b = new B(); plinth(b, 0.9, 0.9, '#8a7a5e', '#b3a27a');
  b.cyl(0.24, 0.3, 0.82, 0, 0.03, 0, P.lime, 16);
  for (let i = 0; i < 3; i++) b.cyl(0.25 + i * 0.02, 0.25 + i * 0.02, 0.012, 0, 0.25 + i * 0.25, 0, P.lime2, 16);
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; b.add(new THREE.BoxGeometry(0.05, 0.08, 0.01), P.glass, Math.sin(a) * 0.275, 0.35 + i * 0.15, Math.cos(a) * 0.275, a); }
  b.add(new THREE.BoxGeometry(0.1, 0.18, 0.01), P.woodD, 0, 0.12, 0.3);
  b.cone(0.3, 0.32, 0, 0.85, 0, P.woodD, 16); b.cyl(0.31, 0.31, 0.02, 0, 0.84, 0, P.wood, 16);
  for (let i = 0; i < 4; i++) b.box(0.13, 0.09, 0.13, 0.3, 0.03 + Math.floor(i / 2) * 0.09, -0.28 + (i % 2) * 0.15, '#e8dec6');
  fence(b, -0.42, 0.42, 0.42, 0.42, P.wood, 0.05);
  return b.build();
}
export function millSails() {
  const b = new B();
  b.cyl(0.035, 0.035, 0.14, 0, -0.07, 0, P.woodD, 8);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const spar = new THREE.BoxGeometry(0.014, 0.55, 0.014); spar.translate(0, 0.29, 0); spar.rotateZ(a); b.add(spar, P.woodD);
    const sail = new THREE.BufferGeometry();
    sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.08, 0.004, 0.14, 0.42, 0.004, 0, 0.55, 0.004, 0, 0.08, -0.004, 0, 0.55, -0.004, 0.14, 0.42, -0.004], 3));
    sail.computeVertexNormals(); sail.rotateZ(a); b.add(sail, i % 2 ? P.white : '#e6dabd');
  }
  const g = b.build(0); g.rotateX(Math.PI / 2); return g;
}
function sheep() {
  const b = new B(); plinth(b, 1.94, 1.94, '#8d7a55', '#86a250');
  fence(b, -0.9, -0.9, 0.9, -0.9); fence(b, 0.9, -0.9, 0.9, 0.9); fence(b, 0.9, 0.9, -0.9, 0.9); fence(b, -0.9, 0.9, -0.9, -0.9);
  b.box(0.62, 0.3, 0.44, -0.45, 0.03, -0.5, P.wood);
  for (let i = -3; i <= 3; i++) b.box(0.01, 0.3, 0.45, -0.45 + i * 0.09, 0.03, -0.5, P.woodD);
  b.gable(0.72, 0.54, 0.22, -0.45, 0.33, -0.5, P.roof2, 0);
  b.box(0.2, 0.2, 0.01, -0.45, 0.03, -0.275, '#3a2a1c');
  b.box(0.16, 0.05, 0.06, 0.4, 0.03, -0.6, P.wood); b.box(0.13, 0.01, 0.04, 0.4, 0.075, -0.6, P.water);
  b.cyl(0.12, 0.13, 0.12, 0.55, 0.03, -0.3, '#d6b85a', 10); b.cone(0.13, 0.1, 0.55, 0.15, -0.3, '#c9aa4c', 10);
  const r = mulberry32(9);
  for (let i = 0; i < 12; i++) {
    const x = (r() - 0.35) * 1.3, z = (r() - 0.25) * 1.2, a = r() * 6.28;
    b.sphere(0.065, x, 0.1, z, P.sheep, 1.45, 0.95, 1, 1);
    b.sphere(0.03, x + Math.cos(a) * 0.09, 0.115, z + Math.sin(a) * 0.09, '#2a2420', 1.3, 1, 1, 0);
    for (const [dx, dz] of [[0.04, 0.03], [-0.04, 0.03], [0.04, -0.03], [-0.04, -0.03]]) b.box(0.012, 0.06, 0.012, x + dx, 0.03, z + dz, '#2a2420');
  }
  return b.build(0.15);
}
function bakery() {
  const b = new B(); plinth(b, 0.94, 0.94, '#8a7a5e', '#b8a882');
  b.box(0.6, 0.34, 0.5, -0.06, 0.03, -0.12, P.ochre);
  b.windows(-0.06, -0.12, 0.6, 0.5, 0.03, 0.34, { frame: P.white, shutters: P.oxblood, arched: true });
  b.roof(0.6, 0.5, 0.2, -0.06, 0.37, -0.12, P.roof);
  b.dome(0.17, 0.26, 0.03, 0.27, P.lime2, 12, 0.85); b.box(0.08, 0.06, 0.02, 0.26, 0.03, 0.43, '#2a1d14');
  b.cyl(0.035, 0.045, 0.32, 0.15, 0.32, -0.24, P.ashlar, 8);
  b.add(new THREE.BoxGeometry(0.34, 0.012, 0.18), P.cloth1, -0.2, 0.26, 0.24, 0, -0.3, 0);
  b.box(0.28, 0.08, 0.12, -0.2, 0.03, 0.24, P.wood);
  for (let i = 0; i < 5; i++) b.sphere(0.022, -0.3 + i * 0.05, 0.12, 0.24, '#c8873a', 1.4, 0.7, 1, 0);
  b.box(0.12, 0.08, 0.12, -0.38, 0.03, 0.35, '#efe5cd');
  return b.build();
}
function weaver() {
  const b = new B(); plinth(b, 0.94, 0.94, '#8a7a5e', '#b8a882');
  b.box(0.54, 0.26, 0.44, -0.12, 0.03, -0.16, P.ashlar); b.windows(-0.12, -0.16, 0.54, 0.44, 0.03, 0.26, { arched: true, frame: P.stone });
  b.box(0.6, 0.24, 0.5, -0.12, 0.29, -0.16, P.slate); b.windows(-0.12, -0.16, 0.6, 0.5, 0.29, 0.24, { door: false, shutters: P.woodD });
  b.roof(0.6, 0.5, 0.2, -0.12, 0.53, -0.16, P.roof2);
  for (let i = 0; i < 3; i++) b.box(0.02, 0.34, 0.02, -0.32 + i * 0.3, 0.03, 0.3, P.woodD);
  b.box(0.64, 0.016, 0.016, -0.02, 0.36, 0.3, P.woodD);
  const cl = [P.cloth1, P.cloth3, P.cloth2, P.cloth4];
  for (let i = 0; i < 4; i++) b.box(0.13, 0.22, 0.006, -0.26 + i * 0.15, 0.13, 0.3, cl[i]);
  for (let i = 0; i < 3; i++) b.cyl(0.035, 0.035, 0.1, 0.33, 0.03, -0.3 + i * 0.09, '#ebe3d3', 8);
  return b.build();
}
function olivegrove() {
  const b = new B(); plinth(b, 1.94, 1.94, '#8d7a55', '#a39b6a');
  const r = mulberry32(11);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if (i > 2 && j > 2) continue;
    const x = -0.72 + i * 0.44 + (r() - 0.5) * 0.06, z = -0.72 + j * 0.44 + (r() - 0.5) * 0.06;
    b.cyl(0.02, 0.035, 0.14, x, 0.03, z, '#5d4a35', 6);
    b.sphere(0.13, x, 0.22, z, P.olive, 1, 0.7, 1, 1); b.sphere(0.08, x + 0.06, 0.26, z - 0.03, '#9aa776', 1, 0.7, 1, 0);
  }
  b.box(0.36, 0.22, 0.3, 0.72, 0.03, 0.72, P.lime); b.windows(0.72, 0.72, 0.36, 0.3, 0.03, 0.22, { sides: false, shutters: P.slate });
  b.roof(0.36, 0.3, 0.14, 0.72, 0.25, 0.72, P.roof);
  for (let i = 0; i < 3; i++) b.cyl(0.05, 0.04, 0.1, 0.5 + i * 0.1, 0.03, 0.45, '#b1683e', 8);
  return b.build(0.15);
}
function soapery() {
  const b = new B(); plinth(b, 0.94, 0.94, '#8a7a5e', '#b8a882');
  b.box(0.66, 0.36, 0.48, 0, 0.03, -0.14, P.ashlar); b.windows(0, -0.14, 0.66, 0.48, 0.03, 0.36, { arched: true, frame: P.stone });
  b.roof(0.66, 0.48, 0.18, 0, 0.39, -0.14, P.roof);
  for (const x of [-0.22, 0.1]) { b.cyl(0.11, 0.12, 0.14, x, 0.03, 0.28, '#6f5f4a', 12); b.cyl(0.095, 0.095, 0.01, x, 0.165, 0.28, '#c9c27a', 12); }
  for (let i = 0; i < 6; i++) b.box(0.07, 0.04, 0.07, 0.33, 0.03 + Math.floor(i / 2) * 0.04, 0.2 + (i % 2) * 0.08, '#e6e0a6');
  b.cyl(0.04, 0.05, 0.36, 0.24, 0.4, -0.28, P.stoneD, 8);
  return b.build();
}
function port() { // pier toward +z
  const b = new B(); plinth(b, 1.94, 1.94, '#8a7a5e', '#b3a27a');
  b.box(1.3, 0.44, 0.62, -0.25, 0.03, -0.55, P.ashlar); b.windows(-0.25, -0.55, 1.3, 0.62, 0.03, 0.44, { rows: 2, arched: true, frame: P.stone });
  b.roof(1.3, 0.62, 0.24, -0.25, 0.47, -0.55, P.roof);
  for (let i = 0; i < 9; i++) b.box(0.13, 0.11, 0.13, 0.35 + (i % 3) * 0.15, 0.03 + Math.floor(i / 3) * 0.11, 0.05, i % 2 ? '#8a5a35' : '#6b3f22');
  for (let i = 0; i < 4; i++) b.cyl(0.05, 0.06, 0.11, -0.6 + i * 0.12, 0.03, 0.25, '#9a6a3a', 8);
  b.box(0.36, 0.04, 2.4, -0.3, 0.0, 2.0, '#7c5a36');
  for (let i = 0; i < 8; i++) for (const s of [-0.46, -0.14]) b.cyl(0.025, 0.028, 1.5, s, -1.5, 1.0 + i * 0.3, P.woodD, 6);
  const s = new B();
  const hull = new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(1, 1.1, 4);
  s.add(hull, '#5a3a20', 0, 0.04, 0); s.box(0.36, 0.03, 1.4, 0, 0.03, 0, '#8a6238');
  s.box(0.34, 0.12, 0.35, 0, 0.05, -0.55, '#6e4a2a'); s.box(0.36, 0.015, 0.37, 0, 0.17, -0.55, P.gold);
  for (const [z, h] of [[0.35, 1.25], [-0.15, 1.05], [-0.55, 0.7]]) {
    s.cyl(0.018, 0.022, h, 0, 0.05, z, P.woodD, 6);
    s.add(new THREE.PlaneGeometry(0.5, h * 0.32, 3, 2), P.white, 0, 0.05 + h * 0.5, z + 0.02);
    s.add(new THREE.PlaneGeometry(0.5, h * 0.32, 3, 2).rotateY(Math.PI), P.white, 0, 0.05 + h * 0.5, z + 0.02);
    s.add(new THREE.PlaneGeometry(0.4, h * 0.25, 3, 2), P.white, 0, 0.05 + h * 0.82, z + 0.02);
    s.add(new THREE.PlaneGeometry(0.4, h * 0.25, 3, 2).rotateY(Math.PI), P.white, 0, 0.05 + h * 0.82, z + 0.02);
  }
  s.box(0.1, 0.06, 0.006, 0, 1.3, 0.35, P.cloth1);
  b.parts.push(...s.parts.map(g => g.clone().translate(0.28, 0, 2.0)));
  return b.build();
}
function roaster() {
  const b = new B(); plinth(b, 0.94, 0.94, '#8a7a5e', '#b8a882');
  b.box(0.6, 0.36, 0.5, -0.06, 0.03, -0.12, P.oxblood); b.windows(-0.06, -0.12, 0.6, 0.5, 0.03, 0.36, { arched: true, frame: P.white, shutters: P.woodD });
  b.roof(0.6, 0.5, 0.22, -0.06, 0.39, -0.12, P.roofD);
  b.cyl(0.04, 0.05, 0.4, 0.15, 0.45, -0.25, P.ashlar, 8);
  b.add(new THREE.BoxGeometry(0.4, 0.012, 0.2), P.cloth2, -0.1, 0.27, 0.24, 0, -0.3, 0);
  for (let i = 0; i < 3; i++) b.cyl(0.055, 0.065, 0.12, -0.25 + i * 0.13, 0.03, 0.3, '#b59a6c', 8);
  b.cyl(0.07, 0.07, 0.12, 0.3, 0.03, 0.28, '#5a4232', 10);
  return b.build();
}

// ---------- public ----------
function market() {
  const b = new B(); plinth(b, 1.96, 1.96, '#8a7a5e', '#c8b48e');
  b.box(1.5, 0.34, 0.58, 0, 0.03, -0.56, P.ashlar);
  b.windows(0, -0.56, 1.5, 0.58, 0.03, 0.34, { arched: true, frame: P.stone, rows: 1 });
  for (let i = 0; i < 4; i++) b.bigDome(0.15, -0.54 + i * 0.36, 0.37, -0.56, 0.0, 14, 0, 0.85);
  const cl = [[P.cloth1, P.white], [P.cloth2, P.white], [P.cloth3, P.oxblood], [P.cloth4, P.white]];
  for (let i = 0; i < 4; i++) {
    const x = -0.62 + i * 0.41;
    b.box(0.3, 0.1, 0.22, x, 0.03, 0.42, P.wood);
    for (let k = 0; k < 4; k++) b.add(new THREE.BoxGeometry(0.09, 0.012, 0.32), cl[i][k % 2], x - 0.135 + k * 0.09, 0.27, 0.44, 0, -0.3, 0);
    for (const s of [-1, 1]) b.box(0.014, 0.24, 0.014, x + s * 0.17, 0.03, 0.57, P.woodD);
    for (let k = 0; k < 3; k++) b.sphere(0.03, x - 0.08 + k * 0.08, 0.15, 0.42, [P.cloth3, '#c9542f', '#7d9a3a'][(i + k) % 3], 1, 0.8, 1, 0);
  }
  b.cyl(0.14, 0.16, 0.07, 0, 0.03, 0.02, P.white, 10); b.cyl(0.12, 0.12, 0.01, 0, 0.1, 0.02, P.water, 10); b.cyl(0.02, 0.02, 0.14, 0, 0.1, 0.02, P.white, 6);
  for (let i = 0; i < 4; i++) b.box(0.1, 0.08, 0.1, 0.72, 0.03 + (i > 1 ? 0.08 : 0), -0.1 + (i % 2) * 0.12, '#9a6a3a');
  cypress(b, -0.82, 0.0, 0.8);
  return b.build();
}
function mescit() {
  const b = new B(); plinth(b, 1.96, 1.96, '#8a7a5e', '#cbbb98');
  b.box(1.0, 0.56, 1.0, 0, 0.03, -0.2, P.white);
  b.windows(0, -0.2, 1.0, 1.0, 0.03, 0.56, { rows: 2, arched: true, frame: P.stone, door: false, s: 1.2 });
  b.box(1.04, 0.04, 1.04, 0, 0.58, -0.2, P.stone);
  for (let i = 0; i < 4; i++) b.cone(0.1, 0.14, (i % 2 ? 1 : -1) * 0.4, 0.62, -0.2 + (i > 1 ? 1 : -1) * 0.4, P.lead, 4, Math.PI / 4);
  b.bigDome(0.43, 0, 0.62, -0.2, 0.12, 24, 12, 0.92, P.white);
  b.box(1.0, 0.05, 0.36, 0, 0.03, 0.5, P.stone);
  for (let i = 0; i < 4; i++) b.cyl(0.025, 0.03, 0.3, -0.45 + i * 0.3, 0.08, 0.66, P.white, 8);
  b.box(1.0, 0.06, 0.36, 0, 0.38, 0.5, P.white);
  for (let i = -1; i <= 1; i++) b.bigDome(0.13, i * 0.32, 0.44, 0.5, 0, 12, 0, 0.9);
  b.add(new THREE.BoxGeometry(0.16, 0.24, 0.012), P.woodD, 0, 0.18, 0.305);
  b.minaret(0.64, 0.03, 0.38, 1.9, 0.055, 1);
  wallRun(b, -0.95, 0.95, 0.95, 0.95, P.lime, 0.08); wallRun(b, -0.95, 0.95, -0.95, -0.95, P.lime, 0.08); wallRun(b, 0.95, 0.95, 0.95, -0.95, P.lime, 0.08);
  b.cyl(0.08, 0.1, 0.05, -0.55, 0.03, 0.78, P.white, 8); b.dome(0.07, -0.55, 0.12, 0.78, P.lead, 8);
  for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.82, 0.3], [0.82, -0.25]]) cypress(b, x, z, 1.15);
  return b.build();
}
function hamam() {
  const b = new B(); plinth(b, 1.96, 1.96, '#8a7a5e', '#cbbb98');
  b.box(1.45, 0.36, 1.25, 0, 0.03, -0.05, P.ashlar);
  for (let i = 0; i < 6; i++) b.box(1.46, 0.012, 1.26, 0, 0.06 + i * 0.055, -0.05, i % 2 ? '#b8a684' : P.ashlar);
  b.box(1.5, 0.03, 1.3, 0, 0.39, -0.05, P.stone);
  b.bigDome(0.36, -0.28, 0.42, -0.05, 0.08, 20, 0, 0.9);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.sphere(0.014, -0.28 + Math.cos(a) * 0.2, 0.75, -0.05 + Math.sin(a) * 0.2, '#e9f1ee', 1, 0.6, 1, 0); }
  for (const [x, z] of [[0.42, -0.4], [0.42, 0.3], [0.42, -0.05], [-0.65, 0.42], [-0.65, -0.5]]) b.bigDome(0.13, x, 0.42, z, 0, 12, 0, 0.9);
  b.cyl(0.04, 0.05, 0.3, 0.62, 0.42, -0.55, P.stoneD, 8); b.cyl(0.04, 0.05, 0.3, -0.62, 0.42, -0.58, P.stoneD, 8);
  b.box(0.6, 0.3, 0.32, 0.1, 0.03, 0.72, P.lime); b.windows(0.1, 0.72, 0.6, 0.32, 0.03, 0.3, { frame: P.woodD, arched: true });
  b.roof(0.6, 0.32, 0.16, 0.1, 0.33, 0.72, P.lead);
  b.box(0.3, 0.012, 0.12, -0.55, 0.03, 0.78, '#9ab6bf');
  for (let i = 0; i < 4; i++) b.box(0.08, 0.04, 0.2, -0.7 + i * 0.1, 0.03, 0.66, i % 2 ? P.cloth2 : P.white);
  cypress(b, 0.85, 0.85, 0.9);
  return b.build();
}
function fountain() {
  const b = new B(); plinth(b, 0.96, 0.96, '#8a7a5e', '#d5c8aa');
  b.box(0.9, 0.012, 0.9, 0, 0.03, 0, '#c9bc9c');
  b.cyl(0.29, 0.31, 0.06, 0, 0.03, 0, P.stone, 8);
  b.cyl(0.26, 0.27, 0.34, 0, 0.09, 0, P.white, 8);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 8;
    b.add(new THREE.BoxGeometry(0.15, 0.22, 0.01), '#7a6d5a', Math.sin(a) * 0.255, 0.22, Math.cos(a) * 0.255, a);
    b.add(new THREE.BoxGeometry(0.02, 0.34, 0.03), P.gold, Math.sin(a + Math.PI / 8) * 0.27, 0.26, Math.cos(a + Math.PI / 8) * 0.27, a);
  }
  b.cyl(0.4, 0.36, 0.035, 0, 0.43, 0, P.woodD, 8);
  b.bigDome(0.24, 0, 0.46, 0, 0, 14, 0, 0.9);
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; b.cyl(0.04, 0.04, 0.012, Math.sin(a) * 0.34, 0.03, Math.cos(a) * 0.34, P.water, 8); }
  cypress(b, -0.38, -0.38, 0.8); cypress(b, 0.38, -0.38, 0.8);
  return b.build();
}

// ---------- monuments & landmarks ----------
function topkapi() {
  const b = new B(); plinth(b, 4.94, 3.94, '#8a7a5e', '#94a660');
  const wall = (x0, z0, x1, z1) => wallRun(b, x0, z0, x1, z1, P.stone, 0.24, 0.08);
  wall(-2.42, -1.92, 2.42, -1.92); wall(-2.42, 1.92, 2.42, 1.92); wall(-2.42, -1.92, -2.42, 1.92); wall(2.42, -1.92, 2.42, 1.92);
  wall(-0.85, -1.9, -0.85, 1.9); wall(0.85, -1.9, 0.85, 1.9);
  b.box(1.6, 0.012, 3.7, -1.65, 0.03, 0, '#a8b56c'); b.box(1.6, 0.012, 3.7, 1.65, 0.03, 0, '#93a65c');
  b.box(0.42, 0.42, 0.5, -2.42, 0.03, 0, P.white);
  for (const s of [-1, 1]) { b.cyl(0.13, 0.14, 0.62, -2.42, 0.03, s * 0.3, P.white, 8); b.cone(0.16, 0.45, -2.42, 0.65, s * 0.3, P.lead, 8); b.alem(-2.42, 1.1, s * 0.3, 0.9); }
  b.roof(0.42, 0.5, 0.12, -2.42, 0.45, 0, P.lead);
  b.box(0.9, 0.34, 0.52, -0.4, 0.03, -1.25, P.white); b.windows(-0.4, -1.25, 0.9, 0.52, 0.03, 0.34, { arched: true, frame: P.gold });
  b.roof(0.9, 0.52, 0.18, -0.4, 0.37, -1.25, P.lead, 0.12);
  b.box(0.26, 1.15, 0.26, 0.12, 0.03, -1.3, P.white); b.windows(0.12, -1.3, 0.26, 0.26, 0.6, 0.5, { door: false, arched: true, rows: 2 });
  b.cyl(0.15, 0.15, 0.22, 0.12, 1.18, -1.3, P.white, 12);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.add(new THREE.BoxGeometry(0.04, 0.12, 0.01), P.glass, 0.12 + Math.sin(a) * 0.152, 1.29, -1.3 + Math.cos(a) * 0.152, a); }
  b.cone(0.19, 0.45, 0.12, 1.4, -1.3, P.lead, 12); b.alem(0.12, 1.85, -1.3, 1);
  b.box(1.4, 0.3, 0.32, -1.6, 0.03, -1.6, P.ashlar);
  for (let i = 0; i < 7; i++) { b.dome(0.085, -2.18 + i * 0.19, 0.33, -1.6, P.lead, 10); b.cyl(0.03, 0.04, 0.22, -2.18 + i * 0.19, 0.38, -1.6, P.stoneD, 8); b.cone(0.045, 0.06, -2.18 + i * 0.19, 0.6, -1.6, P.lead, 8); }
  const kosk = (x, z, w, d, c, dome) => { b.box(w, 0.3, d, x, 0.03, z, c); b.windows(x, z, w, d, 0.03, 0.3, { arched: true, frame: P.gold }); b.roof(w, d, 0.15, x, 0.33, z, P.lead, 0.14); if (dome) b.bigDome(0.16, x, 0.42, z, 0.06, 14, 8); };
  kosk(1.5, -1.0, 0.8, 0.6, P.white, true); kosk(1.6, 0.45, 0.6, 0.6, P.lime, true); kosk(1.3, 1.35, 0.7, 0.45, P.lime2, false); kosk(0.1, 0.95, 0.95, 0.6, P.white, false);
  b.box(0.7, 0.42, 0.9, -0.1, 0.03, -0.1, P.lime); b.windows(-0.1, -0.1, 0.7, 0.9, 0.03, 0.42, { rows: 2, shutters: P.woodD, door: false });
  b.roof(0.7, 0.9, 0.2, -0.1, 0.45, -0.1, P.roof);
  for (let i = 0; i < 12; i++) cypress(b, -1.95 + (i % 6) * 0.22, 0.45 + Math.floor(i / 6) * 0.8, 1.1);
  for (let i = 0; i < 6; i++) tree(b, 2.1 - (i % 2) * 0.3, -0.4 + Math.floor(i / 2) * 0.5, 1.2);
  b.cyl(0.15, 0.17, 0.05, -1.5, 0.03, 0.85, P.white, 10); b.cyl(0.13, 0.13, 0.01, -1.5, 0.08, 0.85, P.water, 10);
  return b.build(0.2);
}
function suleymaniye() {
  const b = new B(); plinth(b, 4.94, 4.94, '#8a7a5e', '#d0c3a2');
  const W = P.white;
  b.box(2.3, 0.85, 2.2, 0, 0.03, -0.7, W);
  b.windows(0, -0.7, 2.3, 2.2, 0.03, 0.85, { rows: 2, arched: true, frame: P.stone, door: false, s: 1.7 });
  b.box(2.36, 0.04, 2.26, 0, 0.88, -0.7, P.stone);
  for (const [x, z] of [[-0.95, -1.65], [0.95, -1.65], [-0.95, 0.25], [0.95, 0.25]]) { b.box(0.26, 1.15, 0.26, x, 0.03, z, W); b.cyl(0.12, 0.12, 0.12, x, 1.18, z, W, 8); b.cone(0.14, 0.2, x, 1.3, z, P.lead, 8); }
  b.add(new THREE.SphereGeometry(0.6, 18, 8, Math.PI / 2, Math.PI, 0, Math.PI / 2).scale(1, 0.85, 1), P.lead, 0, 0.92, -1.45);
  b.add(new THREE.SphereGeometry(0.6, 18, 8, -Math.PI / 2, Math.PI, 0, Math.PI / 2).scale(1, 0.85, 1), P.lead, 0, 0.92, 0.05);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.bigDome(0.17, s * 0.98, 0.9, -1.35 + i * 0.45, 0.04, 12, 6, 0.9);
  b.bigDome(0.86, 0, 1.2, -0.7, 0.24, 32, 24, 0.86, W);
  b.box(2.3, 0.012, 1.9, 0, 0.03, 1.4, '#e3d7bb');
  wallRun(b, -1.15, 2.35, 1.15, 2.35, W, 0.38, 0.14); wallRun(b, -1.15, 0.45, -1.15, 2.35, W, 0.38, 0.14); wallRun(b, 1.15, 0.45, 1.15, 2.35, W, 0.38, 0.14);
  for (let i = 0; i < 6; i++) b.bigDome(0.11, -0.85 + i * 0.34, 0.45, 2.27, 0, 10, 0, 0.9);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.bigDome(0.11, s * 1.07, 0.45, 0.7 + i * 0.34, 0, 10, 0, 0.9);
  for (let i = 0; i < 6; i++) b.bigDome(0.11, -0.85 + i * 0.34, 0.45, 0.52, 0, 10, 0, 0.9);
  b.cyl(0.2, 0.22, 0.1, 0, 0.03, 1.4, P.stone, 8); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b.cyl(0.01, 0.01, 0.2, Math.sin(a) * 0.18, 0.13, 1.4 + Math.cos(a) * 0.18, W, 4); }
  b.roof(0.42, 0.42, 0.12, 0, 0.33, 1.4, P.lead, 0.04);
  b.minaret(-1.2, 0.03, 0.42, 3.8, 0.08, 3); b.minaret(1.2, 0.03, 0.42, 3.8, 0.08, 3);
  b.minaret(-1.2, 0.03, 2.38, 3.0, 0.07, 2); b.minaret(1.2, 0.03, 2.38, 3.0, 0.07, 2);
  b.cyl(0.2, 0.2, 0.3, 0.9, 0.03, -2.15, W, 8); b.bigDome(0.2, 0.9, 0.33, -2.15, 0.02, 14, 8);
  for (let i = 0; i < 14; i++) cypress(b, -2.2 + (i % 7) * 0.2, -2.25 + Math.floor(i / 7) * 0.35, 1.1);
  for (let i = 0; i < 6; i++) cypress(b, -2.25, -1.0 + i * 0.5, 1.1);
  return b.build(0.18);
}
export function hagiaSophia() {
  const b = new B(); plinth(b, 4.2, 3.4, '#8f7f62', '#a6a06c');
  const W = '#d39a82', W2 = '#c58a73', F = '#e8cdb8';
  b.box(2.6, 0.75, 2.4, 0, 0.03, 0, W);
  b.windows(0, 0, 2.6, 2.4, 0.03, 0.75, { rows: 2, arched: true, frame: F, door: false, s: 1.5 });
  for (const [x, z] of [[-0.9, -1.3], [0.9, -1.3], [-0.9, 1.3], [0.9, 1.3]]) b.box(0.5, 0.98, 0.32, x, 0.03, z, W2);
  b.box(1.2, 0.55, 2.0, 0, 0.78, 0, W);
  b.windows(0, 0, 1.2, 2.0, 0.78, 0.55, { arched: true, frame: F, door: false });
  b.bigDome(0.84, 0, 1.33, 0, 0.18, 32, 40, 0.5, W);
  b.add(new THREE.SphereGeometry(0.74, 20, 8, Math.PI, Math.PI, 0, Math.PI / 2).scale(1, 0.6, 1), P.lead, -0.6, 0.8, 0);
  b.add(new THREE.SphereGeometry(0.74, 20, 8, 0, Math.PI, 0, Math.PI / 2).scale(1, 0.6, 1), P.lead, 0.6, 0.8, 0);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.dome(0.3, s * 1.0, 0.8, t * 0.55, P.lead, 14, 0.65);
  b.box(0.58, 0.5, 2.3, -1.6, 0.03, 0, W2); b.roof(0.58, 2.3, 0.12, -1.6, 0.53, 0, P.lead);
  b.windows(-1.6, 0, 0.58, 2.3, 0.03, 0.5, { arched: true, door: false, frame: F });
  b.minaret(-1.85, 0.03, -1.45, 2.9, 0.08, 2); b.minaret(-1.85, 0.03, 1.45, 2.9, 0.08, 2);
  b.minaret(1.85, 0.03, -1.45, 2.6, 0.09, 1); b.minaret(1.85, 0.03, 1.45, 2.6, 0.09, 1);
  for (let i = 0; i < 6; i++) cypress(b, 1.9, -0.8 + i * 0.32, 1.1);
  return b.build(0.18);
}
export function galataTower() {
  const b = new B(); plinth(b, 0.96, 0.96, '#8a7a5e', '#b8a882');
  b.cyl(0.32, 0.36, 0.2, 0, 0.03, 0, '#a99a80', 16);
  b.cyl(0.3, 0.33, 1.75, 0, 0.23, 0, '#c5b597', 16);
  for (let r = 0; r < 5; r++) for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + r; b.add(new THREE.BoxGeometry(0.04, 0.08, 0.01), P.glass, Math.sin(a) * 0.315, 0.45 + r * 0.3, Math.cos(a) * 0.315, a); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; b.add(new THREE.BoxGeometry(0.03, 0.06, 0.06), P.stone, Math.sin(a) * 0.34, 1.95, Math.cos(a) * 0.34, a); }
  b.cyl(0.37, 0.34, 0.06, 0, 1.98, 0, P.stone, 16);
  b.cyl(0.3, 0.3, 0.24, 0, 2.04, 0, '#c5b597', 16);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.add(new THREE.BoxGeometry(0.06, 0.15, 0.01), P.glass, Math.sin(a) * 0.302, 2.15, Math.cos(a) * 0.302, a); }
  b.cone(0.35, 0.75, 0, 2.28, 0, P.lead, 16); b.alem(0, 3.0, 0, 1);
  return b.build();
}
export function rumeliHisari() {
  const b = new B(); plinth(b, 3.2, 3.2, '#8d8270', '#8f9a5a');
  const S = '#cbb894';
  const wall = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0);
    b.box(L, 0.42, 0.14, (x0 + x1) / 2, 0.03, (z0 + z1) / 2, S, a);
    const n = Math.round(L / 0.12);
    for (let i = 0; i < n; i += 2) b.box(0.06, 0.06, 0.14, x0 + (x1 - x0) * (i + 0.5) / n, 0.45, z0 + (z1 - z0) * (i + 0.5) / n, S, a);
  };
  wall(-1.1, -1.0, 1.3, -1.2); wall(1.3, -1.2, 1.2, 1.0); wall(1.2, 1.0, -1.2, 1.1); wall(-1.2, 1.1, -1.1, -1.0);
  const tower = (x, z, r, h) => {
    b.cyl(r, r * 1.08, h, x, 0.03, z, S, 18);
    for (let i = 0; i < 18; i += 2) { const a = i / 18 * Math.PI * 2; b.add(new THREE.BoxGeometry(0.07, 0.07, 0.07), S, x + Math.sin(a) * r, h + 0.06, z + Math.cos(a) * r, a); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.add(new THREE.BoxGeometry(0.03, 0.08, 0.01), P.dark, x + Math.sin(a) * r * 1.0, h * 0.6, z + Math.cos(a) * r * 1.0, a); }
    b.cone(r * 1.1, r * 1.5, x, h + 0.03, z, P.lead, 18); b.alem(x, h + r * 1.5, z, 1);
  };
  tower(-1.1, -1.0, 0.46, 1.4); tower(1.2, 1.0, 0.42, 1.3); tower(-1.2, 1.1, 0.3, 0.95);
  for (let i = 0; i < 4; i++) b.box(0.18, 0.55, 0.18, 1.3 - i * 0.02, 0.03, -1.0 + i * 0.6, S);
  b.box(0.3, 0.3, 0.3, 0, 0.03, 0, P.white); b.cyl(0.04, 0.05, 0.6, 0.15, 0.03, 0.15, P.white, 8); b.cone(0.05, 0.15, 0.15, 0.63, 0.15, P.lead, 8);
  for (let i = 0; i < 5; i++) tree(b, -0.4 + i * 0.25, 0.55, 1);
  return b.build(0.2);
}
export function maidenTower() {
  const b = new B();
  b.sphere(0.62, 0, -0.38, 0, '#8f8571', 1.1, 0.6, 0.85, 1);
  b.box(0.75, 0.25, 0.6, 0, -0.02, 0, '#d4c6a8');
  for (let i = 0; i < 8; i++) b.box(0.05, 0.05, 0.6, -0.33 + i * 0.094, 0.23, 0, '#d4c6a8');
  b.box(0.3, 0.72, 0.3, 0, 0.23, 0, P.white); b.windows(0, 0, 0.3, 0.3, 0.3, 0.6, { rows: 2, arched: true, door: false });
  b.cyl(0.14, 0.14, 0.28, 0, 0.95, 0, P.white, 12);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.add(new THREE.BoxGeometry(0.04, 0.1, 0.01), P.glass, Math.sin(a) * 0.142, 1.08, Math.cos(a) * 0.142, a); }
  b.cone(0.17, 0.36, 0, 1.23, 0, P.lead, 12); b.alem(0, 1.59, 0, 0.9);
  b.box(0.08, 0.14, 0.08, 0.28, 0.23, 0.2, P.white); b.cone(0.07, 0.14, 0.28, 0.37, 0.2, P.lead, 8);
  return b.build(0);
}
export function wallSegment() {
  const b = new B(); const S = '#cbb894', S2 = '#b5a27e';
  b.box(1, 1.1, 0.34, 0, -0.6, 0, S);
  for (let i = 0; i < 4; i++) b.box(1.01, 0.03, 0.35, 0, -0.45 + i * 0.22, 0, S2);
  b.box(1, 0.06, 0.4, 0, 0.5, 0, S2);
  for (let i = 0; i < 5; i++) b.box(0.11, 0.09, 0.34, -0.4 + i * 0.2, 0.56, 0, S);
  return b.build(0.25, 0.6);
}
export function wallTower() {
  const b = new B(); const S = '#c7b28c', S2 = '#a8956f';
  b.box(0.52, 1.45, 0.52, 0, -0.55, 0, S);
  for (let i = 0; i < 5; i++) b.box(0.53, 0.03, 0.53, 0, -0.4 + i * 0.25, 0, S2);
  b.add(new THREE.BoxGeometry(0.06, 0.12, 0.01), P.dark, 0, 0.55, 0.265);
  b.box(0.58, 0.05, 0.58, 0, 0.9, 0, S2);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { b.box(0.1, 0.1, 0.1, -0.2 + i * 0.2, 0.95, s * 0.24, S); b.box(0.1, 0.1, 0.1, s * 0.24, 0.95, -0.2 + i * 0.2, S); }
  return b.build(0.25, 0.6);
}

// ---------- nature & boats ----------
// Leafy trees made of many small clumps, so the baked sprites read as foliage rather than cones.
function foliage(b, cx, cy, cz, rx, ry, rz, n, rs, cols, seed) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    let u = rnd() * 2 - 1, v = rnd() * 2 - 1, w = rnd() * 2 - 1; const L = Math.hypot(u, v, w) || 1;
    const k = (0.55 + 0.45 * Math.pow(rnd(), 0.5)) / L;
    const top = (v * k + 1) / 2;
    const ci = Math.min(cols.length - 1, Math.floor(top * cols.length * 0.8 + rnd() * cols.length * 0.4));
    b.sphere(rs * (0.7 + rnd() * 0.6), cx + u * k * rx, cy + v * k * ry, cz + w * k * rz, cols[ci], 1, 0.8 + rnd() * 0.3, 1, 0);
  }
}
export function treeCypress(seed = 3) {
  const b = new B(); b.cyl(0.014, 0.02, 0.1, 0, 0, 0, P.woodD, 5);
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cols = ['#24402a', '#2c4b2d', '#345834', '#3e6538'];
  for (let i = 0; i < 13; i++) {
    const t = i / 12, y = 0.07 + t * 0.6, r = 0.075 * (1 - t * 0.78) + 0.012;
    for (let j = 0; j < 4; j++) { const a = rnd() * 6.28; b.sphere(r * (0.75 + rnd() * 0.4), Math.cos(a) * r * 0.45, y, Math.sin(a) * r * 0.45, cols[Math.min(3, (t * 2.2 + rnd() * 1.8) | 0)], 1, 1.3, 1, 0); }
  }
  return b.build(0.35, 0.5);
}
export function treeRound(seed = 5) {
  const b = new B();
  b.cyl(0.02, 0.034, 0.26, 0, 0, 0, '#5a4330', 6);
  b.cyl(0.01, 0.016, 0.12, 0.05, 0.2, 0, '#5a4330', 5);
  foliage(b, 0, 0.36, 0, 0.2, 0.15, 0.2, 26, 0.075, ['#3f5f25', '#4b6e2a', '#587d31', '#6b8f3a'], seed);
  return b.build(0.45, 0.5);
}
export function treePine(seed = 9) { // umbrella (stone) pine, typical of the Bosphorus shores
  const b = new B();
  b.cyl(0.013, 0.024, 0.42, 0, 0, 0, '#6b4a2f', 6);
  b.cyl(0.008, 0.012, 0.12, 0.05, 0.36, 0.02, '#6b4a2f', 5);
  foliage(b, 0.02, 0.47, 0, 0.23, 0.065, 0.21, 30, 0.062, ['#34501f', '#3f5d24', '#4b6c2a', '#5a7c31'], seed);
  return b.build(0.3, 0.45);
}
// ground decoration: bushes, rocks, wildflowers
export function bush(seed = 3) { const b = new B(); foliage(b, 0, 0.06, 0, 0.11, 0.06, 0.1, 10, 0.045, ['#4a6d2a', '#587d30', '#6a9038', '#7da043'], seed); return b.build(0.35, 0.12); }
export function rock(seed = 5) {
  const b = new B(); let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 3; i++) {
    const g = new THREE.IcosahedronGeometry(0.05 + rnd() * 0.05, 0); const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (0.8 + rnd() * 0.4), p.getY(k) * (0.5 + rnd() * 0.3), p.getZ(k) * (0.8 + rnd() * 0.4));
    b.add(g, ['#9a9284', '#8a8476', '#a8a090'][i], (rnd() - 0.5) * 0.12, 0.02, (rnd() - 0.5) * 0.12, rnd() * 6);
  }
  return b.build(0.3, 0.1);
}
export function flowers(seed = 7) {
  const b = new B(); let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cols = ['#e8d24a', '#f2f0e6', '#c0443a', '#b26ad0'], c = cols[(rnd() * 4) | 0];
  for (let i = 0; i < 14; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 0.16; b.sphere(0.012, Math.cos(a) * r, 0.02, Math.sin(a) * r, rnd() < 0.7 ? c : '#5d8a34', 1, 1, 1, 0); }
  return b.build(0, 0.1);
}
// townsfolk for the streets (kaftan, sash, turban)
export function person(robe, sash, turban = '#f1ebdf') {
  const b = new B();
  b.cyl(0.024, 0.036, 0.1, 0, 0, 0, robe, 8);
  b.cyl(0.025, 0.025, 0.014, 0, 0.068, 0, sash, 8);
  b.cyl(0.017, 0.023, 0.036, 0, 0.094, 0, robe, 8);
  b.sphere(0.016, 0, 0.142, 0, '#d9a882', 1, 1, 1, 1);
  b.sphere(0.021, 0, 0.16, 0, turban, 1, 0.75, 1, 1);
  return b.build(0.12, 0.1);
}
// far-distance versions of the trees: a handful of triangles each
export function treeCypressLo() { const b = new B(); const g = new THREE.ConeGeometry(0.08, 0.66, 5, 1); g.translate(0, 0.39, 0); b.add(g, P.cypress, 0, 0, 0); return b.build(0.3, 0.5); }
export function treeRoundLo() { const b = new B(); const g = new THREE.IcosahedronGeometry(0.19, 0); g.scale(1, 0.85, 1); g.translate(0, 0.32, 0); b.add(g, '#56762f', 0, 0, 0); return b.build(0.4, 0.45); }
export function treePineLo() { const b = new B(); const g = new THREE.IcosahedronGeometry(0.2, 0); g.scale(1, 0.45, 1); g.translate(0, 0.4, 0); b.add(g, '#456126', 0, 0, 0); return b.build(0.25, 0.4); }
export function boat() {
  const b = new B();
  const hull = new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(0.75, 0.55, 2.8);
  b.add(hull, '#7a4e2a', 0, 0.035, 0); b.box(0.13, 0.01, 0.5, 0, 0.03, 0, '#b8743a');
  b.cyl(0.006, 0.007, 0.38, 0, 0.03, -0.03, P.woodD, 4);
  b.add(triangle(0.2, 0.32), '#f1eadc', 0.0, 0.07, -0.03, Math.PI / 2);
  return b.build(0);
}
export function galley() {
  const b = new B();
  const hull = new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(0.85, 0.7, 3.4);
  b.add(hull, '#5a3a20', 0, 0.07, 0); b.box(0.3, 0.012, 1.2, 0, 0.06, 0, '#9a6e40');
  b.box(0.28, 0.1, 0.25, 0, 0.06, 0.45, '#6e4a2a'); b.box(0.3, 0.012, 0.27, 0, 0.16, 0.45, P.gold);
  b.cyl(0.012, 0.014, 0.75, 0, 0.06, -0.1, P.woodD, 5);
  b.add(triangle(0.46, 0.6), '#f1eadc', 0, 0.16, -0.1, Math.PI / 2);
  b.box(0.08, 0.05, 0.005, 0, 0.82, -0.1, P.cloth1);
  for (let i = 0; i < 7; i++) for (const sd of [-1, 1]) b.add(new THREE.BoxGeometry(0.32, 0.008, 0.012), P.woodD, sd * 0.26, 0.04, -0.4 + i * 0.12, 0, 0, sd * 0.25);
  return b.build(0);
}

export const MODELS = {
  house0: [0, 1, 2, 3].map(house0), house1: [0, 1, 2, 3].map(house1), house2: [0, 1, 2, 3].map(house2),
  road: Array.from({ length: 16 }, (_, m) => road(m)), garden: [garden()], fishery: [fishery()], lumber: [lumber()], quarry: [quarry()],
  grainfarm: [grainfarm()], mill: [mill()], sheep: [sheep()], bakery: [bakery()], weaver: [weaver()],
  olivegrove: [olivegrove()], soapery: [soapery()], port: [port()], roaster: [roaster()],
  market: [market()], mescit: [mescit()], hamam: [hamam()], fountain: [fountain()],
  topkapi: [topkapi()], suleymaniye: [suleymaniye()],
};
