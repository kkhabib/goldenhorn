// Procedural low-poly Ottoman architecture. Each model is one merged BufferGeometry with vertex colours,
// so the whole city renders with a handful of instanced draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './noise.js';

const P = {
  lime: '#efe7d6', lime2: '#e6dcc6', ochre: '#e3c48e', sand: '#d8c7a5', stone: '#d3c3a3', stoneD: '#a99a80',
  oxblood: '#a6483a', yellow: '#d8ad5e', blue: '#7f9aa6', green: '#8a9b6a', pink: '#d99f88',
  roof: '#b5523a', roof2: '#c2683f', roofD: '#8f3f2e', lead: '#8b96a0', leadD: '#6f7a85',
  wood: '#86592f', woodD: '#5e3e22', gold: '#d9aa45', dark: '#3a2f28', white: '#f6f2ea',
  field: '#d6b04f', field2: '#b8963f', grass: '#7f9a4a', leaf: '#4d6b2d', cypress: '#2d4627', olive: '#8c9a5c',
  cloth1: '#b8333a', cloth2: '#2f6f8f', cloth3: '#d9a441', water: '#4aa3b5', sheep: '#efe9dc',
};

class B {
  constructor() { this.parts = []; }
  add(g, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    this.parts.push(g); return this;
  }
  box(w, h, d, x, y, z, color, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, ry); }
  cyl(rt, rb, h, x, y, z, color, seg = 10) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y + h / 2, z); }
  cone(r, h, x, y, z, color, seg = 10, ry = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), color, x, y + h / 2, z, ry); }
  hip(w, d, h, x, y, z, color) { // 4-sided pyramid roof stretched to w x d
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(w, h, d);
    return this.add(g, color, x, y + h / 2, z);
  }
  gable(w, d, h, x, y, z, color, ry = 0) {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2);
    return this.add(g, color, x, y, z, ry);
  }
  dome(r, x, y, z, color, seg = 14, squash = 1) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg / 2 | 0), 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, squash, 1);
    return this.add(g, color, x, y, z);
  }
  sphere(r, x, y, z, color, sx = 1, sy = 1, sz = 1, det = 1) {
    const g = new THREE.IcosahedronGeometry(r, det); g.scale(sx, sy, sz); return this.add(g, color, x, y, z);
  }
  minaret(x, y, z, h, r = 0.06) {
    this.cyl(r * 1.25, r * 1.4, h * 0.12, x, y, z, P.stone, 8);
    this.cyl(r, r * 1.1, h * 0.62, x, y + h * 0.12, z, P.lime, 10);
    this.cyl(r * 1.7, r * 1.3, h * 0.04, x, y + h * 0.74, z, P.stone, 10); // şerefe balcony
    this.cyl(r * 0.85, r * 0.9, h * 0.1, x, y + h * 0.78, z, P.lime, 10);
    this.cone(r * 1.05, h * 0.2, x, y + h * 0.88, z, P.lead, 10);
    this.cyl(0.006, 0.006, h * 0.05, x, y + h * 1.08, z, P.gold, 4);
    return this;
  }
  build(ao = 0.32) {
    const g = mergeGeometries(this.parts, false);
    // fake ambient occlusion: darken near the ground
    const pos = g.attributes.position, col = g.attributes.color;
    for (let i = 0; i < pos.count; i++) {
      const k = 1 - ao * Math.max(0, 1 - pos.getY(i) / 0.35);
      col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
    }
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

function plinth(b, w, d, color = P.stoneD) { b.box(w, 0.6, d, 0, -0.55, 0, color); return b; }

// ---------- residences ----------
function house0(v) {
  const r = mulberry32(v * 31 + 1), b = new B();
  const w = 0.62 + r() * 0.1, d = 0.52 + r() * 0.1, hh = 0.3 + r() * 0.06;
  const wall = [P.lime, P.ochre, P.lime2, P.sand][v % 4];
  plinth(b, 0.86, 0.86, '#8f7f62');
  b.box(0.86, 0.03, 0.86, 0, 0, 0, '#b8a67c'); // yard
  b.box(w, hh, d, -0.08, 0.03, -0.05, wall);
  b.hip(w + 0.1, d + 0.1, 0.26, -0.08, hh + 0.03, -0.05, v % 2 ? P.roof : P.roof2);
  b.box(0.26, 0.2, 0.24, 0.26, 0.03, 0.26, P.lime2); b.hip(0.3, 0.28, 0.12, 0.26, 0.23, 0.26, P.roofD);
  b.box(0.04, 0.12, 0.04, -0.2, hh + 0.12, -0.12, P.lime2); // chimney
  b.box(0.86, 0.09, 0.03, 0, 0.03, 0.415, P.stone); b.box(0.03, 0.09, 0.86, 0.415, 0.03, 0, P.stone);
  if (v % 2) b.sphere(0.12, 0.25, 0.2, -0.25, P.leaf, 1, 1.1, 1);
  return b.build();
}
function house1(v) {
  const r = mulberry32(v * 17 + 5), b = new B();
  const wall = [P.oxblood, P.yellow, P.blue, P.ochre][v % 4];
  const w = 0.62, d = 0.55, h1 = 0.26, h2 = 0.26;
  plinth(b, 0.9, 0.9, '#8f7f62');
  b.box(0.9, 0.03, 0.9, 0, 0, 0, '#bcaa82');
  b.box(w, h1, d, 0, 0.03, -0.05, P.lime);
  b.box(w + 0.1, h2, d + 0.12, 0, 0.03 + h1, -0.02, wall); // projecting upper floor (cumba)
  b.box(0.2, h2 * 0.8, 0.1, 0.1, 0.03 + h1 + 0.02, 0.3, wall);
  b.box(w + 0.12, 0.025, d + 0.14, 0, 0.03 + h1 + h2, -0.02, P.woodD);
  b.hip(w + 0.24, d + 0.26, 0.24, 0, 0.055 + h1 + h2, -0.02, v % 2 ? P.roof : P.roof2);
  for (let i = -1; i <= 1; i++) b.box(0.07, 0.1, 0.01, i * 0.18, 0.03 + h1 + 0.09, d / 2 + 0.05, P.dark);
  b.box(0.04, 0.14, 0.04, 0.2, 0.03 + h1 + h2 + 0.14, -0.15, P.lime2);
  if (r() > 0.5) b.sphere(0.13, -0.32, 0.22, 0.3, P.leaf);
  return b.build();
}
function house2(v) {
  const b = new B();
  const wall = [P.pink, P.lime, P.yellow, P.blue][v % 4];
  plinth(b, 0.94, 0.94, '#8f7f62');
  b.box(0.94, 0.03, 0.94, 0, 0, 0, '#c4b08a');
  b.box(0.78, 0.28, 0.7, 0, 0.03, -0.06, P.stone);
  b.box(0.86, 0.26, 0.8, 0, 0.31, -0.04, wall);
  b.box(0.9, 0.24, 0.84, 0, 0.57, -0.02, wall);
  b.box(0.3, 0.42, 0.12, 0, 0.38, 0.42, wall); // bay window
  b.box(0.94, 0.03, 0.88, 0, 0.81, -0.02, P.woodD);
  b.hip(1.04, 0.98, 0.3, 0, 0.84, -0.02, P.roof);
  for (let f = 0; f < 2; f++) for (let i = -1; i <= 1; i += 2) b.box(0.08, 0.12, 0.01, i * 0.28, 0.39 + f * 0.26, 0.38, P.dark);
  b.box(0.05, 0.16, 0.05, 0.3, 1.0, -0.2, P.lime2); b.box(0.05, 0.16, 0.05, -0.3, 1.0, -0.2, P.lime2);
  b.sphere(0.09, 0.36, 0.2, 0.36, P.leaf);
  return b.build();
}

// ---------- infrastructure ----------
// mask bits: 1 = -z, 2 = +x, 4 = +z, 8 = -x
export function road(mask = 0) {
  const b = new B(), W = 0.46, C1 = '#a89a7e', C2 = '#9a8b70';
  b.box(W, 0.6, W, 0, -0.57, 0, C1);
  const arm = (dx, dz) => { const L = (1 - W) / 2, o = W / 2 + L / 2; b.box(dx ? L + 0.01 : W, 0.6, dz ? L + 0.01 : W, dx * o, -0.57, dz * o, C1); };
  if (mask & 1) arm(0, -1); if (mask & 2) arm(1, 0); if (mask & 4) arm(0, 1); if (mask & 8) arm(-1, 0);
  for (let i = 0; i < 4; i++) b.box(0.09, 0.012, 0.09, -0.12 + (i % 2) * 0.24, 0.03, -0.12 + (i >> 1) * 0.24, C2);
  return b.build(0);
}
function garden() {
  const b = new B(); plinth(b, 0.98, 0.98, '#8f7f62');
  b.box(0.98, 0.04, 0.98, 0, 0, 0, '#86a04f');
  b.cyl(0.14, 0.16, 0.06, 0, 0.04, 0, P.stone, 8); b.cyl(0.11, 0.11, 0.02, 0, 0.09, 0, P.water, 8);
  b.cyl(0.02, 0.03, 0.14, 0, 0.04, 0, P.stone, 6);
  for (const [x, z] of [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]]) { b.cyl(0.02, 0.02, 0.05, x, 0.04, z, P.woodD, 5); b.cone(0.07, 0.55, x, 0.08, z, P.cypress, 7); }
  b.sphere(0.08, 0, 0.1, 0.35, '#c4485a', 1, 0.6, 1, 0); b.sphere(0.08, 0.35, 0.1, 0, '#d9a441', 1, 0.6, 1, 0);
  return b.build(0.15);
}
function fishery() { // pier toward +z (sea)
  const b = new B(); plinth(b, 0.9, 0.9);
  b.box(0.9, 0.03, 0.9, 0, 0, 0, '#b8a67c');
  b.box(0.5, 0.24, 0.4, -0.1, 0.03, -0.15, P.wood); b.gable(0.58, 0.48, 0.18, -0.1, 0.27, -0.15, P.roof2, Math.PI / 2);
  b.box(0.18, 0.03, 1.2, 0.18, 0.02, 0.75, P.woodD);
  for (let i = 0; i < 4; i++) { b.cyl(0.02, 0.02, 0.6, 0.1, -0.5, 0.3 + i * 0.32, P.woodD, 5); b.cyl(0.02, 0.02, 0.6, 0.26, -0.5, 0.3 + i * 0.32, P.woodD, 5); }
  // boat
  b.box(0.12, 0.06, 0.42, 0.42, -0.04, 0.9, P.wood); b.cyl(0.01, 0.01, 0.35, 0.42, 0.0, 0.9, P.woodD, 4);
  b.add(triangle(0.22, 0.28), P.white, 0.43, 0.04, 0.9, Math.PI / 2);
  // drying nets
  b.box(0.3, 0.14, 0.01, 0.18, 0.04, 0.2, '#6d6a58'); b.box(0.02, 0.18, 0.02, 0.03, 0.03, 0.2, P.woodD); b.box(0.02, 0.18, 0.02, 0.33, 0.03, 0.2, P.woodD);
  return b.build();
}
function triangle(w, h) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(0, h); s.lineTo(0, 0);
  const g = new THREE.ShapeGeometry(s); const g2 = g.clone(); g2.rotateY(Math.PI); return mergeGeometries([g.toNonIndexed(), g2.toNonIndexed()]);
}
function lumber() {
  const b = new B(); plinth(b, 0.9, 0.9);
  b.box(0.9, 0.03, 0.9, 0, 0, 0, '#9d8a5c');
  b.box(0.42, 0.22, 0.36, -0.15, 0.03, -0.18, P.wood); b.gable(0.5, 0.44, 0.16, -0.15, 0.25, -0.18, P.woodD, 0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) b.add(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 7), '#a8774a', 0.18, 0.08 + i * 0.075, 0.12 + (j - 1 + i * 0.5) * 0.09, 0, 0, Math.PI / 2);
  b.cyl(0.07, 0.08, 0.08, -0.25, 0.03, 0.25, '#b48a5c', 8);
  return b.build();
}
function quarry() {
  const b = new B(); plinth(b, 1.9, 1.9, '#8d8270');
  b.box(1.9, 0.05, 1.9, 0, 0, 0, '#b9ae98');
  const r = mulberry32(3);
  for (let i = 0; i < 10; i++) b.sphere(0.18 + r() * 0.18, (r() - 0.5) * 1.3, 0.05, (r() - 0.6) * 1.2, i % 2 ? '#a79c88' : '#c3b8a2', 1.2, 0.7, 1, 0);
  for (let i = 0; i < 5; i++) b.box(0.18, 0.12, 0.18, 0.45 + (i % 3) * 0.2, 0.05 + (i > 2 ? 0.12 : 0), 0.55, '#d6ccb4');
  b.box(0.5, 0.25, 0.35, -0.55, 0.05, 0.6, P.wood); b.gable(0.58, 0.43, 0.15, -0.55, 0.3, 0.6, P.roof2, 0);
  b.cyl(0.03, 0.03, 0.9, 0.1, 0.05, 0.1, P.woodD, 5); b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 5), P.woodD, 0.3, 0.9, 0.1, 0, 0, Math.PI / 2.6);
  return b.build();
}
function grainfarm() {
  const b = new B(); plinth(b, 2.9, 2.9, '#8d7a55');
  b.box(2.9, 0.03, 2.9, 0, 0, 0, '#9a8a55');
  for (let i = 0; i < 9; i++) {
    const x = -0.95 + (i % 3) * 0.95, z = -0.95 + Math.floor(i / 3) * 0.95;
    if (i === 8) continue;
    for (let k = 0; k < 5; k++) b.box(0.85, 0.07, 0.12, x, 0.03, z - 0.34 + k * 0.17, k % 2 ? P.field : P.field2);
  }
  b.box(0.55, 0.28, 0.45, 0.95, 0.03, 0.85, P.lime); b.hip(0.65, 0.55, 0.2, 0.95, 0.31, 0.85, P.roof);
  b.cone(0.16, 0.3, 0.7, 0.03, 1.2, '#d9b75c', 8); b.cone(0.13, 0.25, 1.25, 0.03, 1.25, '#d9b75c', 8);
  return b.build(0.15);
}
function mill() {
  const b = new B(); plinth(b, 0.8, 0.8);
  b.box(0.85, 0.03, 0.85, 0, 0, 0, '#b8a67c');
  b.cyl(0.25, 0.31, 0.8, 0, 0.03, 0, P.lime, 12);
  b.cone(0.31, 0.3, 0, 0.83, 0, P.woodD, 12);
  b.box(0.12, 0.18, 0.02, 0, 0.03, 0.3, P.dark);
  for (let i = 0; i < 3; i++) b.box(0.15, 0.1, 0.15, 0.3, 0.03 + i * 0.1, -0.3 + (i % 2) * 0.05, '#e9dfc8');
  return b.build();
}
export function millSails() {
  const b = new B();
  b.cyl(0.03, 0.03, 0.12, 0, -0.06, 0, P.woodD, 6);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const g = new THREE.BoxGeometry(0.11, 0.5, 0.01); g.translate(0.035, 0.27, 0); g.rotateZ(a);
    b.add(g, i % 2 ? P.white : '#e8dcc0');
  }
  const g = b.build(0); g.rotateX(Math.PI / 2); return g;
}
function sheep() {
  const b = new B(); plinth(b, 1.9, 1.9, '#8d7a55');
  b.box(1.9, 0.03, 1.9, 0, 0, 0, '#8fa556');
  const f = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); b.box(L, 0.04, 0.02, (x0 + x1) / 2, 0.1, (z0 + z1) / 2, P.wood, -Math.atan2(z1 - z0, x1 - x0)); };
  f(-0.85, -0.85, 0.85, -0.85); f(0.85, -0.85, 0.85, 0.85); f(0.85, 0.85, -0.85, 0.85); f(-0.85, 0.85, -0.85, -0.85);
  b.box(0.6, 0.3, 0.45, -0.45, 0.03, -0.5, P.wood); b.gable(0.7, 0.55, 0.2, -0.45, 0.33, -0.5, P.roof2, 0);
  const r = mulberry32(9);
  for (let i = 0; i < 9; i++) { const x = (r() - 0.3) * 1.2, z = (r() - 0.3) * 1.2; b.sphere(0.07, x, 0.1, z, P.sheep, 1.4, 0.9, 1, 0); b.sphere(0.03, x + 0.1, 0.12, z, P.dark, 1, 1, 1, 0); }
  return b.build(0.15);
}
function bakery() {
  const b = new B(); plinth(b, 0.9, 0.9);
  b.box(0.9, 0.03, 0.9, 0, 0, 0, '#bfae86');
  b.box(0.62, 0.32, 0.5, -0.05, 0.03, -0.1, P.ochre); b.hip(0.72, 0.6, 0.2, -0.05, 0.35, -0.1, P.roof);
  b.dome(0.18, 0.25, 0.03, 0.28, P.lime2, 10, 0.9); b.box(0.06, 0.35, 0.06, 0.2, 0.3, -0.2, P.stone);
  b.box(0.3, 0.02, 0.18, -0.2, 0.18, 0.2, P.cloth1);
  return b.build();
}
function weaver() {
  const b = new B(); plinth(b, 0.9, 0.9);
  b.box(0.9, 0.03, 0.9, 0, 0, 0, '#bfae86');
  b.box(0.55, 0.42, 0.45, -0.12, 0.03, -0.15, P.blue); b.hip(0.68, 0.58, 0.2, -0.12, 0.45, -0.15, P.roof2);
  for (let i = 0; i < 3; i++) b.box(0.02, 0.32, 0.02, -0.3 + i * 0.3, 0.03, 0.3, P.woodD);
  b.box(0.62, 0.02, 0.02, 0, 0.33, 0.3, P.woodD);
  b.box(0.2, 0.22, 0.01, -0.15, 0.1, 0.3, P.cloth1); b.box(0.2, 0.22, 0.01, 0.13, 0.1, 0.3, P.cloth3);
  b.box(0.18, 0.2, 0.01, 0.3, 0.12, 0.2, P.cloth2);
  return b.build();
}
function olivegrove() {
  const b = new B(); plinth(b, 1.9, 1.9, '#8d7a55');
  b.box(1.9, 0.03, 1.9, 0, 0, 0, '#a99c66');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if (i > 2 && j > 2) continue;
    const x = -0.7 + i * 0.45, z = -0.7 + j * 0.45;
    b.cyl(0.02, 0.03, 0.12, x, 0.03, z, P.woodD, 5); b.sphere(0.14, x, 0.22, z, P.olive, 1, 0.75, 1, 0);
  }
  b.box(0.35, 0.22, 0.3, 0.7, 0.03, 0.7, P.lime); b.hip(0.42, 0.38, 0.14, 0.7, 0.25, 0.7, P.roof);
  return b.build(0.15);
}
function soapery() {
  const b = new B(); plinth(b, 0.9, 0.9);
  b.box(0.9, 0.03, 0.9, 0, 0, 0, '#bfae86');
  b.box(0.65, 0.34, 0.5, 0, 0.03, -0.12, P.stone); b.gable(0.75, 0.6, 0.2, 0, 0.37, -0.12, P.roof, Math.PI / 2);
  b.cyl(0.12, 0.13, 0.14, -0.22, 0.03, 0.28, '#7a6a55', 10); b.cyl(0.12, 0.13, 0.14, 0.12, 0.03, 0.28, '#7a6a55', 10);
  for (let i = 0; i < 4; i++) b.box(0.08, 0.05, 0.08, 0.33, 0.03 + i * 0.05, 0.25, '#e8e2a6');
  b.box(0.06, 0.3, 0.06, 0.22, 0.4, -0.25, P.stoneD);
  return b.build();
}
function port() { // pier toward +z
  const b = new B(); plinth(b, 1.9, 1.9);
  b.box(1.9, 0.04, 1.9, 0, 0, 0, '#b8a67c');
  b.box(1.2, 0.4, 0.6, -0.2, 0.04, -0.55, P.stone); b.gable(1.3, 0.7, 0.25, -0.2, 0.44, -0.55, P.roof, Math.PI / 2);
  for (let i = 0; i < 6; i++) b.box(0.14, 0.12, 0.14, 0.4 + (i % 3) * 0.16, 0.04 + Math.floor(i / 3) * 0.12, 0.1, i % 2 ? '#8a5a35' : '#6b3f22');
  b.box(0.35, 0.04, 2.2, -0.3, 0.02, 1.9, P.woodD);
  for (let i = 0; i < 6; i++) b.cyl(0.03, 0.03, 0.8, -0.45 + (i % 2) * 0.3, -0.75, 1.1 + Math.floor(i / 2) * 0.6, P.woodD, 5);
  // galleon
  const s = new B();
  s.box(0.32, 0.22, 1.3, 0, -0.12, 0, '#5e3e22'); s.box(0.34, 0.08, 0.3, 0, 0.1, -0.5, '#6e4a2a');
  s.cyl(0.02, 0.02, 1.0, 0, 0.1, 0.1, P.woodD, 5); s.cyl(0.02, 0.02, 0.8, 0, 0.1, -0.3, P.woodD, 5);
  s.box(0.5, 0.36, 0.01, 0, 0.5, 0.1, P.white); s.box(0.4, 0.28, 0.01, 0, 0.45, -0.3, P.white);
  s.box(0.06, 0.04, 0.01, 0, 1.12, 0.1, P.cloth1);
  b.parts.push(...s.parts.map(g => g.clone().translate(0.15, 0, 2.0)));
  return b.build();
}
function roaster() {
  const b = new B(); plinth(b, 0.9, 0.9);
  b.box(0.9, 0.03, 0.9, 0, 0, 0, '#bfae86');
  b.box(0.6, 0.36, 0.5, -0.05, 0.03, -0.1, P.oxblood); b.hip(0.72, 0.62, 0.22, -0.05, 0.39, -0.1, P.roofD);
  b.box(0.07, 0.4, 0.07, 0.15, 0.45, -0.2, P.stone);
  for (let i = 0; i < 3; i++) b.cyl(0.06, 0.07, 0.14, -0.25 + i * 0.17, 0.03, 0.3, '#c2a77a', 7);
  b.box(0.36, 0.02, 0.2, 0.2, 0.25, 0.22, P.cloth2);
  return b.build();
}

// ---------- public ----------
function market() {
  const b = new B(); plinth(b, 1.95, 1.95);
  b.box(1.95, 0.04, 1.95, 0, 0, 0, '#cbb894');
  b.box(1.5, 0.32, 0.6, 0, 0.04, -0.55, P.stone);
  for (let i = 0; i < 4; i++) b.dome(0.17, -0.55 + i * 0.37, 0.36, -0.55, P.lead, 10, 0.9);
  const cl = [P.cloth1, P.cloth2, P.cloth3, '#6c8f3a'];
  for (let i = 0; i < 4; i++) {
    const x = -0.6 + i * 0.4;
    b.box(0.3, 0.12, 0.25, x, 0.04, 0.45, P.wood);
    b.add(new THREE.BoxGeometry(0.36, 0.015, 0.34), cl[i], x, 0.26, 0.45, 0, -0.25);
    b.box(0.015, 0.22, 0.015, x - 0.16, 0.04, 0.6, P.woodD); b.box(0.015, 0.22, 0.015, x + 0.16, 0.04, 0.6, P.woodD);
  }
  b.cyl(0.13, 0.15, 0.08, 0, 0.04, 0.05, P.stone, 8); b.cyl(0.02, 0.02, 0.14, 0, 0.1, 0.05, P.stone, 6);
  return b.build();
}
function mescit() {
  const b = new B(); plinth(b, 1.95, 1.95);
  b.box(1.95, 0.04, 1.95, 0, 0, 0, '#cfc0a0');
  b.box(1.0, 0.6, 1.0, 0, 0.04, -0.15, P.lime);
  b.cyl(0.42, 0.45, 0.1, 0, 0.64, -0.15, P.lime2, 16);
  b.dome(0.42, 0, 0.74, -0.15, P.lead, 18, 0.95); b.cyl(0.01, 0.01, 0.12, 0, 1.13, -0.15, P.gold, 4);
  b.box(1.0, 0.36, 0.34, 0, 0.04, 0.53, P.stone);
  for (let i = -1; i <= 1; i++) b.dome(0.13, i * 0.32, 0.4, 0.53, P.lead, 10);
  b.minaret(0.62, 0.04, 0.45, 1.7);
  for (let i = -1; i <= 1; i += 2) b.cone(0.08, 0.55, i * 0.82, 0.04, -0.8, P.cypress, 7);
  b.box(0.12, 0.2, 0.01, -0.2, 0.18, 0.36, P.dark); b.box(0.12, 0.2, 0.01, 0.2, 0.18, 0.36, P.dark);
  return b.build();
}
function hamam() {
  const b = new B(); plinth(b, 1.95, 1.95);
  b.box(1.95, 0.04, 1.95, 0, 0, 0, '#cfc0a0');
  b.box(1.4, 0.36, 1.2, 0, 0.04, 0, P.stone);
  b.cyl(0.36, 0.38, 0.1, -0.25, 0.4, 0, P.stone, 8); b.dome(0.36, -0.25, 0.5, 0, P.lead, 16);
  for (const [x, z] of [[0.4, -0.35], [0.4, 0.35], [0.4, 0], [-0.62, 0.45]]) b.dome(0.14, x, 0.4, z, P.lead, 10);
  b.box(0.06, 0.25, 0.06, 0.6, 0.4, -0.5, P.stoneD); b.box(0.06, 0.25, 0.06, -0.62, 0.4, -0.5, P.stoneD);
  b.box(0.5, 0.26, 0.3, 0, 0.04, 0.72, P.lime); b.hip(0.58, 0.38, 0.14, 0, 0.3, 0.72, P.roof);
  return b.build();
}
function fountain() {
  const b = new B(); plinth(b, 0.95, 0.95);
  b.box(0.95, 0.04, 0.95, 0, 0, 0, '#d8cbae');
  b.cyl(0.3, 0.32, 0.36, 0, 0.04, 0, P.white, 8);
  b.cyl(0.38, 0.38, 0.03, 0, 0.4, 0, P.stone, 8);
  b.dome(0.24, 0, 0.43, 0, P.lead, 12); b.cyl(0.008, 0.008, 0.1, 0, 0.66, 0, P.gold, 4);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; b.box(0.09, 0.2, 0.01, Math.cos(a) * 0.31, 0.1, Math.sin(a) * 0.31, P.gold, -a + Math.PI / 2); }
  return b.build();
}

// ---------- monuments & landmarks ----------
function topkapi() {
  const b = new B(); plinth(b, 4.9, 3.9);
  b.box(4.9, 0.05, 3.9, 0, 0, 0, '#9fae6a');
  const wall = (w, d, x, z) => { b.box(w, 0.22, d, x, 0.05, z, P.stone); };
  wall(4.8, 0.1, 0, -1.9); wall(4.8, 0.1, 0, 1.9); wall(0.1, 3.8, -2.4, 0); wall(0.1, 3.8, 2.4, 0);
  wall(0.08, 3.6, -0.8, 0); wall(0.08, 3.6, 0.8, 0);
  // Gate of Salutation
  b.box(0.5, 0.45, 0.3, -2.4, 0.05, 0, P.lime); b.cyl(0.12, 0.12, 0.5, -2.4, 0.05, -0.25, P.lime, 8); b.cyl(0.12, 0.12, 0.5, -2.4, 0.05, 0.25, P.lime, 8);
  b.cone(0.14, 0.38, -2.4, 0.55, -0.25, P.lead, 8); b.cone(0.14, 0.38, -2.4, 0.55, 0.25, P.lead, 8);
  // Divan & tower of justice
  b.box(0.9, 0.35, 0.5, -0.4, 0.05, -1.2, P.lime); b.hip(1.0, 0.6, 0.18, -0.4, 0.4, -1.2, P.lead);
  b.box(0.24, 1.2, 0.24, 0.05, 0.05, -1.25, P.lime); b.cyl(0.13, 0.13, 0.2, 0.05, 1.25, -1.25, P.lime, 8); b.cone(0.16, 0.42, 0.05, 1.45, -1.25, P.lead, 8);
  // kitchens with chimneys
  b.box(1.3, 0.3, 0.3, -1.6, 0.05, -1.55, P.stone);
  for (let i = 0; i < 6; i++) { b.dome(0.08, -2.1 + i * 0.2, 0.35, -1.55, P.lead, 8); b.cyl(0.03, 0.04, 0.22, -2.1 + i * 0.2, 0.38, -1.55, P.stoneD, 6); }
  // inner pavilions (köşk) with wide eaves
  const kosk = (x, z, w, d, c) => { b.box(w, 0.3, d, x, 0.05, z, c); b.hip(w + 0.24, d + 0.24, 0.16, x, 0.35, z, P.lead); };
  kosk(1.5, -1.0, 0.8, 0.6, P.lime); kosk(1.6, 0.4, 0.6, 0.6, P.white); kosk(1.3, 1.3, 0.7, 0.5, P.lime2); kosk(0.1, 0.9, 0.9, 0.6, P.lime);
  b.dome(0.25, 1.6, 0.35, 0.4, P.lead, 12);
  for (let i = 0; i < 10; i++) b.cone(0.06, 0.45, -1.8 + (i % 5) * 0.25, 0.05, 0.6 + Math.floor(i / 5) * 0.7, P.cypress, 6);
  for (let i = 0; i < 6; i++) b.sphere(0.14, -0.2 + (i % 3) * 0.35, 0.2, 1.55 - Math.floor(i / 3) * 0.4, P.leaf);
  return b.build(0.2);
}
function suleymaniye() {
  const b = new B(); plinth(b, 4.9, 4.9);
  b.box(4.9, 0.05, 4.9, 0, 0, 0, '#d4c7a8');
  b.box(2.2, 0.9, 2.2, 0, 0.05, -0.6, P.lime);
  b.cyl(0.85, 0.9, 0.35, 0, 0.95, -0.6, P.lime2, 20);
  b.dome(0.88, 0, 1.3, -0.6, P.lead, 24, 0.85);
  b.cyl(0.015, 0.015, 0.3, 0, 2.05, -0.6, P.gold, 4);
  for (const [x, z] of [[0, -1.5], [0, 0.3]]) b.dome(0.62, x, 0.95, z, P.lead, 18, 0.8);
  for (const [x, z] of [[-0.85, -1.45], [0.85, -1.45], [-0.85, 0.25], [0.85, 0.25]]) { b.cyl(0.16, 0.16, 0.25, x, 0.9, z, P.lime, 8); b.cone(0.18, 0.25, x, 1.15, z, P.lead, 8); }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.dome(0.17, s * 1.0, 0.85, -1.4 + i * 0.55, P.lead, 10);
  // courtyard with portico domes
  b.box(2.2, 0.38, 0.12, 0, 0.05, 2.25, P.lime); b.box(0.12, 0.38, 1.7, -1.05, 0.05, 1.45, P.lime); b.box(0.12, 0.38, 1.7, 1.05, 0.05, 1.45, P.lime);
  for (let i = 0; i < 5; i++) { b.dome(0.12, -0.8 + i * 0.4, 0.43, 2.2, P.lead, 8); }
  for (let i = 0; i < 3; i++) { b.dome(0.12, -1.0, 0.43, 0.9 + i * 0.45, P.lead, 8); b.dome(0.12, 1.0, 0.43, 0.9 + i * 0.45, P.lead, 8); }
  b.cyl(0.18, 0.2, 0.1, 0, 0.05, 1.4, P.stone, 8); b.dome(0.16, 0, 0.15, 1.4, P.lead, 8);
  b.minaret(-1.2, 0.05, 0.5, 3.6, 0.09); b.minaret(1.2, 0.05, 0.5, 3.6, 0.09);
  b.minaret(-1.2, 0.05, 2.3, 2.9, 0.08); b.minaret(1.2, 0.05, 2.3, 2.9, 0.08);
  for (let i = 0; i < 12; i++) b.cone(0.07, 0.5, -2.2 + (i % 6) * 0.2, 0.05, -2.2 + Math.floor(i / 6) * 0.3, P.cypress, 6);
  return b.build(0.18);
}
export function hagiaSophia() {
  const b = new B(); plinth(b, 4.2, 3.4, '#8f7f62');
  b.box(4.2, 0.05, 3.4, 0, 0, 0, '#a9a273');
  const W = P.pink;
  b.box(2.6, 0.75, 2.4, 0, 0.05, 0, W);
  b.box(0.5, 0.95, 0.3, -0.9, 0.05, -1.3, W); b.box(0.5, 0.95, 0.3, 0.9, 0.05, -1.3, W); b.box(0.5, 0.95, 0.3, -0.9, 0.05, 1.3, W); b.box(0.5, 0.95, 0.3, 0.9, 0.05, 1.3, W);
  b.box(1.2, 0.55, 2.0, 0, 0.8, 0, W);
  b.cyl(0.82, 0.86, 0.22, 0, 1.35, 0, W, 24);
  b.dome(0.84, 0, 1.55, 0, P.lead, 28, 0.55);
  b.cyl(0.012, 0.012, 0.25, 0, 2.0, 0, P.gold, 4);
  for (const s of [-1, 1]) { b.add(new THREE.SphereGeometry(0.75, 16, 8, Math.PI / 2 + (s < 0 ? Math.PI : 0), Math.PI, 0, Math.PI / 2).scale(1, 0.6, 1), P.lead, s * 0.6, 0.8, 0); }
  for (const s of [-1, 1]) b.dome(0.38, s * 1.35, 0.8, 0, P.lead, 14, 0.7);
  b.box(0.6, 0.5, 2.2, -1.6, 0.05, 0, W); // narthex
  b.minaret(-1.85, 0.05, -1.45, 2.8, 0.08); b.minaret(-1.85, 0.05, 1.45, 2.8, 0.08);
  b.minaret(1.85, 0.05, -1.45, 2.6, 0.09); b.minaret(1.85, 0.05, 1.45, 2.6, 0.09);
  return b.build(0.18);
}
export function galataTower() {
  const b = new B(); plinth(b, 0.95, 0.95);
  b.box(0.95, 0.04, 0.95, 0, 0, 0, '#bfae86');
  b.cyl(0.3, 0.34, 1.9, 0, 0.04, 0, '#c9b99a', 14);
  b.cyl(0.36, 0.33, 0.08, 0, 1.94, 0, P.stone, 14);
  b.cyl(0.3, 0.3, 0.2, 0, 2.02, 0, '#c9b99a', 14);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.box(0.08, 0.12, 0.01, Math.cos(a) * 0.3, 2.05, Math.sin(a) * 0.3, P.dark, -a + Math.PI / 2); }
  b.cone(0.34, 0.7, 0, 2.22, 0, P.lead, 14);
  return b.build();
}
export function rumeliHisari() {
  const b = new B(); plinth(b, 3.2, 3.2, '#8d8270');
  const S = '#cdbb98';
  b.box(2.8, 0.4, 0.14, 0, 0, -1.2, S); b.box(0.14, 0.4, 2.6, -1.3, 0, 0, S); b.box(2.8, 0.4, 0.14, 0, 0, 1.2, S);
  b.cyl(0.45, 0.48, 1.4, -1.1, 0, -1.0, S, 14); b.cone(0.5, 0.7, -1.1, 1.4, -1.0, P.lead, 14);
  b.cyl(0.42, 0.45, 1.3, 1.1, 0, 1.0, S, 14); b.cone(0.47, 0.65, 1.1, 1.3, 1.0, P.lead, 14);
  b.cyl(0.32, 0.35, 0.9, -1.2, 0, 1.1, S, 12); b.cone(0.36, 0.5, -1.2, 0.9, 1.1, P.lead, 12);
  for (let i = 0; i < 5; i++) b.box(0.18, 0.5, 0.18, 1.3, 0, -1.2 + i * 0.5, S);
  return b.build(0.2);
}
export function maidenTower() {
  const b = new B();
  b.sphere(0.6, 0, -0.35, 0, '#9a8d78', 1, 0.6, 0.8, 1);
  b.box(0.7, 0.3, 0.55, 0, 0, 0, '#d8cbb0');
  b.box(0.3, 0.7, 0.3, 0, 0.3, 0, P.lime);
  b.cyl(0.13, 0.13, 0.25, 0, 1.0, 0, P.lime, 8); b.cone(0.15, 0.35, 0, 1.25, 0, P.lead, 8);
  return b.build(0);
}
export function wallSegment() { // unit length along x, crenellated
  const b = new B(); const S = '#cdbb98';
  b.box(1, 0.9, 0.3, 0, -0.4, 0, S);
  for (let i = 0; i < 4; i++) b.box(0.13, 0.07, 0.3, -0.375 + i * 0.25, 0.5, 0, S);
  return b.build(0.25);
}
export function wallTower() {
  const b = new B(); const S = '#c9b48e';
  b.box(0.48, 1.3, 0.48, 0, -0.5, 0, S);
  for (let i = 0; i < 4; i++) { b.box(0.1, 0.08, 0.1, -0.19 + i * 0.127, 0.8, -0.19, S); b.box(0.1, 0.08, 0.1, -0.19 + i * 0.127, 0.8, 0.19, S); }
  return b.build(0.25);
}

// ---------- nature & boats ----------
export function treeCypress() { const b = new B(); b.cyl(0.02, 0.03, 0.08, 0, 0, 0, P.woodD, 5); b.cone(0.09, 0.62, 0, 0.06, 0, P.cypress, 7); return b.build(0.25); }
export function treeRound() { const b = new B(); b.cyl(0.025, 0.035, 0.16, 0, 0, 0, P.woodD, 5); b.sphere(0.2, 0, 0.3, 0, '#56762f', 1, 0.85, 1, 0); return b.build(0.35); }
export function treePine() { const b = new B(); b.cyl(0.02, 0.03, 0.3, 0, 0, 0, '#6b4a2f', 5); b.sphere(0.22, 0, 0.36, 0, '#476328', 1, 0.45, 1, 0); return b.build(0.2); }
export function boat() {
  const b = new B();
  const s = new THREE.Shape(); s.moveTo(0, -0.28); s.quadraticCurveTo(0.09, -0.05, 0.07, 0.2); s.lineTo(-0.07, 0.2); s.quadraticCurveTo(-0.09, -0.05, 0, -0.28);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, 0.04, 0);
  b.add(g, '#7a4e2a');
  b.cyl(0.008, 0.008, 0.36, 0, 0.03, -0.02, P.woodD, 4);
  b.add(triangle(0.18, 0.3), '#f3ece0', 0.0, 0.07, -0.02, Math.PI / 2);
  return b.build(0);
}
export function galley() {
  const b = new B();
  const s = new THREE.Shape(); s.moveTo(0, -0.7); s.quadraticCurveTo(0.17, -0.2, 0.15, 0.5); s.lineTo(-0.15, 0.5); s.quadraticCurveTo(-0.17, -0.2, 0, -0.7);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, 0.07, 0);
  b.add(g, '#5a3a20');
  b.box(0.26, 0.1, 0.25, 0, 0.07, 0.35, '#6e4a2a');
  b.cyl(0.012, 0.012, 0.65, 0, 0.07, -0.1, P.woodD, 4);
  b.add(triangle(0.42, 0.55), '#f3ece0', 0, 0.15, -0.1, Math.PI / 2);
  b.box(0.08, 0.05, 0.005, 0, 0.72, -0.1, P.cloth1);
  for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) b.add(new THREE.BoxGeometry(0.3, 0.008, 0.012), P.woodD, sd * 0.25, 0.04, -0.35 + i * 0.13, 0, 0, sd * 0.2);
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
