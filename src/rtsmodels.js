// Models for the real-time strategy layer: the caravanserai (town centre), villagers in
// every pose, resource deposits and farm fields. Only the sprite baker uses these.
import * as THREE from 'three';
import { B, P } from './models.js';

const rng = seed => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

export function kervansaray() {
  const b = new B();
  const wall = '#d8c8a4', wallD = '#bfae88', dome = '#8f9aa6', trim = '#a8956c';
  b.box(2.9, 0.05, 2.9, 0, -0.02, 0, '#9a8a68');                 // platform
  // outer ring of rooms
  const H = 0.36, T = 0.42;
  b.box(2.7, H, T, 0, 0.03, -1.14, wall); b.box(2.7, H, T, 0, 0.03, 1.14, wall);
  b.box(T, H, 1.86, -1.14, 0.03, 0, wall); b.box(T, H, 1.86, 1.14, 0.03, 0, wall);
  b.box(2.74, 0.03, 0.46, 0, 0.39, -1.14, trim); b.box(2.74, 0.03, 0.46, 0, 0.39, 1.14, trim);
  b.box(0.46, 0.03, 1.9, -1.14, 0.39, 0, trim); b.box(0.46, 0.03, 1.9, 1.14, 0.39, 0, trim);
  for (let i = 0; i < 5; i++) for (const [x, z, ry] of [[-0.8 + i * 0.4, -0.92, 0], [-0.8 + i * 0.4, 0.92, 0], [-0.92, -0.8 + i * 0.4, 1], [0.92, -0.8 + i * 0.4, 1]]) b.box(ry ? 0.03 : 0.16, 0.22, ry ? 0.16 : 0.03, x, 0.03, z, '#6a5236');
  // courtyard paving + fountain
  b.box(1.86, 0.02, 1.86, 0, 0.03, 0, '#cbb994');
  b.cyl(0.16, 0.18, 0.06, 0, 0.05, 0, '#e8e0cc', 12); b.cyl(0.13, 0.13, 0.01, 0, 0.11, 0, P.water, 12);
  b.cyl(0.06, 0.08, 0.1, 0, 0.11, 0, '#e8e0cc', 8); b.dome(0.05, 0, 0.21, 0, dome, 10);
  // rows of small domes over the cells
  for (let i = 0; i < 6; i++) {
    const t = -1.0 + i * 0.4;
    for (const [x, z] of [[t, -1.14], [t, 1.14], [-1.14, t], [1.14, t]]) {
      if (Math.abs(x) > 1.05 && Math.abs(z) > 1.05) continue;
      if (z > 1 && Math.abs(x) < 0.3) continue; // gate
      b.cyl(0.13, 0.13, 0.04, x, 0.4, z, wallD, 10); b.dome(0.12, x, 0.44, z, dome, 12, 0.9);
    }
  }
  // corner towers with big domes
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(0.5, 0.5, 0.5, sx * 1.15, 0.03, sz * 1.15, wallD);
    b.cyl(0.22, 0.22, 0.06, sx * 1.15, 0.53, sz * 1.15, trim, 12); b.dome(0.21, sx * 1.15, 0.59, sz * 1.15, dome, 16);
    b.alem(sx * 1.15, 0.79, sz * 1.15, 1.1);
  }
  // monumental gate (pishtaq) on the front
  b.box(0.7, 0.66, 0.24, 0, 0.03, 1.32, '#e3d5b4');
  b.box(0.74, 0.04, 0.27, 0, 0.69, 1.32, trim);
  b.box(0.34, 0.42, 0.06, 0, 0.03, 1.44, '#5a3e2a');
  const arch = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16, 1, false, -Math.PI / 2, Math.PI); arch.rotateX(Math.PI / 2); arch.rotateZ(Math.PI / 2);
  b.add(arch, '#5a3e2a', 0, 0.45, 1.44);
  for (const s of [-1, 1]) b.box(0.05, 0.6, 0.05, s * 0.28, 0.03, 1.45, P.stone);
  // flag
  b.cyl(0.012, 0.014, 0.75, 0.35, 0.69, 1.3, P.woodD, 6);
  b.box(0.012, 0.16, 0.26, 0.35, 1.25, 1.43, '#b8272a');
  b.sphere(0.03, 0.36, 1.33, 1.38, '#f2ead8', 0.3, 1, 1, 0);
  // camels resting by the gate
  for (const [x, z, r] of [[-0.8, 1.6, 0.4], [0.75, 1.62, -0.3]]) {
    b.sphere(0.08, x, 0.1, z, '#b48a5a', 1.6, 0.8, 0.9, 1); b.sphere(0.045, x, 0.18, z, '#a07a4c', 1, 1, 1, 0);
    b.sphere(0.03, x + 0.14 * Math.cos(r), 0.17, z + 0.14 * Math.sin(r), '#a07a4c', 1.3, 0.9, 1, 0);
  }
  b.box(0.12, 0.08, 0.1, 0.95, 0.03, 1.6, '#8a5a32'); b.box(0.1, 0.07, 0.1, 1.05, 0.03, 1.5, '#9a6a3a');
  return b.build(0.3, 0.5);
}

export function farmField() {
  const b = new B(); const r = rng(17);
  b.box(1.92, 0.03, 1.92, 0, -0.02, 0, '#8a6a42');
  for (let i = 0; i < 9; i++) {
    const z = -0.84 + i * 0.21;
    b.box(1.8, 0.02, 0.12, 0, 0.0, z, '#6e5232');
    for (let k = 0; k < 14; k++) { const x = -0.84 + k * 0.13 + (r() - 0.5) * 0.03; b.cone(0.035, 0.09 + r() * 0.04, x, 0.01, z, r() < 0.5 ? '#d8b44c' : '#c9a23e', 4); }
  }
  for (const s of [-1, 1]) { b.box(1.96, 0.05, 0.02, 0, 0.0, s * 0.97, P.wood); b.box(0.02, 0.05, 1.96, s * 0.97, 0.0, 0, P.wood); }
  return b.build(0.15, 0.1);
}

function fol(b, cx, cy, cz, rx, ry, rz, n, rs, cols, seed) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    let u = r() * 2 - 1, v = r() * 2 - 1, w = r() * 2 - 1; const L = Math.hypot(u, v, w) || 1; const k = (0.55 + 0.45 * Math.sqrt(r())) / L;
    b.sphere(rs * (0.7 + r() * 0.6), cx + u * k * rx, cy + v * k * ry, cz + w * k * rz, cols[(r() * cols.length) | 0], 1, 0.85, 1, 0);
  }
}
export function fruitBush(seed = 3) {
  const b = new B(); const r = rng(seed);
  fol(b, 0, 0.1, 0, 0.17, 0.1, 0.16, 16, 0.06, ['#3f6127', '#4c712d', '#5b8235'], seed);
  for (let i = 0; i < 16; i++) { const a = r() * 6.28, h = r(); b.sphere(0.018, Math.cos(a) * 0.15 * (1 - h * 0.4), 0.06 + h * 0.13, Math.sin(a) * 0.14 * (1 - h * 0.4), r() < 0.6 ? '#7a1f3a' : '#c23a4a', 1, 1, 1, 0); }
  return b.build(0.35, 0.15);
}
function boulders(b, cols, n, seed, spread = 0.32, size = 0.11) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const g = new THREE.IcosahedronGeometry(size * (0.6 + r() * 0.7), 0); const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (0.8 + r() * 0.4), p.getY(k) * (0.6 + r() * 0.35), p.getZ(k) * (0.8 + r() * 0.4));
    const a = r() * 6.28, d = Math.sqrt(r()) * spread;
    b.add(g, cols[(r() * cols.length) | 0], Math.cos(a) * d, 0.03 + r() * 0.03, Math.sin(a) * d, r() * 6, r(), r());
  }
}
export function stonePile(seed = 5) { const b = new B(); boulders(b, ['#a9a294', '#97907f', '#b8b2a4', '#8a8474'], 11, seed); return b.build(0.3, 0.15); }
export function goldPile(seed = 9) {
  const b = new B(); boulders(b, ['#6f6658', '#5f584c', '#7a7060'], 8, seed);
  const r = rng(seed + 1);
  for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.3; b.add(new THREE.OctahedronGeometry(0.03 + r() * 0.025, 0), r() < 0.7 ? '#e8b830' : '#f6d860', Math.cos(a) * d, 0.06 + r() * 0.08, Math.sin(a) * d, r() * 6, r()); }
  return b.build(0.25, 0.15);
}

// ---- villagers ----
// pose: { arms: [left, right] swing angles, tool, carry, bend }
const SKIN = '#d9a882';
function arm(b, side, ang, color, tool, spread = 0.18) {
  const L = 0.062;
  const g = new THREE.CylinderGeometry(0.009, 0.011, L, 6); g.translate(0, -L / 2, 0);
  const hand = new THREE.SphereGeometry(0.011, 6, 4); hand.translate(0, -L, 0);
  const parts = [[g, color], [hand, SKIN]];
  if (tool) for (const t of tool) parts.push(t);
  for (const [geo, col] of parts) {
    geo.rotateZ(side * spread); geo.rotateX(-ang); geo.translate(side * 0.031, 0.118, 0.0);
    b.add(geo, col);
  }
}
function toolGeo(kind) {
  const L = 0.062, out = [];
  const handle = (len) => { const h = new THREE.CylinderGeometry(0.005, 0.005, len, 5); h.rotateX(Math.PI / 2); h.translate(0, -L, len / 2 - 0.01); return h; };
  if (kind === 'axe') { out.push([handle(0.11), '#7a5534']); const hd = new THREE.BoxGeometry(0.006, 0.04, 0.03); hd.translate(0, -L - 0.012, 0.09); out.push([hd, '#c8ccd0']); }
  if (kind === 'pick') { out.push([handle(0.11), '#7a5534']); const hd = new THREE.BoxGeometry(0.008, 0.075, 0.01); hd.translate(0, -L, 0.095); out.push([hd, '#9aa0a8']); }
  if (kind === 'hammer') { out.push([handle(0.08), '#7a5534']); const hd = new THREE.BoxGeometry(0.02, 0.03, 0.02); hd.translate(0, -L, 0.065); out.push([hd, '#8a8f96']); }
  if (kind === 'basket') { const k = new THREE.CylinderGeometry(0.03, 0.022, 0.035, 8); k.translate(0, -L - 0.02, 0.01); out.push([k, '#b88a4a']); }
  return out;
}
export function villager(robe, sash, pose) {
  const b = new B();
  const bend = pose.bend || 0;
  b.cyl(0.024, 0.036, 0.1, 0, 0, 0, robe, 8);
  b.cyl(0.025, 0.025, 0.014, 0, 0.068, 0, sash, 8);
  const top = new B();
  top.cyl(0.018, 0.024, 0.038, 0, 0.092, 0, robe, 8);
  top.sphere(0.016, 0, 0.142, 0.002, SKIN, 1, 1, 1, 1);
  top.sphere(0.021, 0, 0.16, 0, '#f1ebdf', 1, 0.75, 1, 1);
  arm(top, -1, pose.arms[0], robe, pose.left ? toolGeo(pose.left) : null);
  arm(top, 1, pose.arms[1], robe, pose.tool ? toolGeo(pose.tool) : null);
  if (pose.carry === 'wood') for (let i = 0; i < 3; i++) { const l = new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6); l.rotateZ(Math.PI / 2); top.add(l, i % 2 ? '#8a5f36' : '#9e7042', -0.01, 0.15 + (i > 1 ? 0.02 : 0), -0.03 + i * 0.008 - (i > 1 ? 0.012 : 0)); }
  if (pose.carry && pose.carry !== 'wood') {
    top.sphere(0.034, 0, 0.13, -0.035, { stone: '#a8a294', gold: '#c9a040', food: '#b07a42' }[pose.carry] || '#c4a272', 1, 1.1, 0.8, 1);
    if (pose.carry === 'gold') top.sphere(0.012, 0, 0.165, -0.03, '#f2cf55', 1, 1, 1, 0);
  }
  const g = top.build(0, 1);   // upper body leans forward when working
  g.translate(0, -0.075, 0); g.rotateX(bend); g.translate(0, 0.075, 0);
  b.parts.push(g);
  return b.build(0.12, 0.1);
}
export const POSES = {
  idle: { arms: [0.05, 0.05] },
  wA: { arms: [0.5, -0.5] }, wB: { arms: [-0.5, 0.5] },
  chA: { arms: [0.4, 2.6], tool: 'axe', bend: 0.1 }, chB: { arms: [0.8, 0.9], tool: 'axe', bend: 0.25 },
  miA: { arms: [0.3, 2.4], tool: 'pick', bend: 0.1 }, miB: { arms: [0.9, 0.7], tool: 'pick', bend: 0.3 },
  buA: { arms: [0.6, 2.0], tool: 'hammer', bend: 0.2 }, buB: { arms: [0.6, 0.8], tool: 'hammer', bend: 0.35 },
  fgA: { arms: [1.0, 1.2], left: 'basket', bend: 0.45 }, fgB: { arms: [1.2, 0.9], left: 'basket', bend: 0.55 },
  cwA: { arms: [2.6, -0.4], carry: 'wood' }, cwB: { arms: [2.6, 0.4], carry: 'wood' },
  csA: { arms: [2.4, -0.4], carry: 'stone' }, csB: { arms: [2.4, 0.4], carry: 'stone' },
  cgA: { arms: [2.4, -0.4], carry: 'gold' }, cgB: { arms: [2.4, 0.4], carry: 'gold' },
  cfA: { arms: [2.4, -0.4], carry: 'food' }, cfB: { arms: [2.4, 0.4], carry: 'food' },
};
