import * as THREE from 'three';
import { patchWorld } from './fx.js';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const WHITE = new THREE.Color(1, 1, 1);

export class Pool {
  constructor(scene, geo, mat, { cast = true, receive = true, cap = 64 } = {}) {
    this.scene = scene; this.geo = geo; this.mat = mat; this.cast = cast; this.receive = receive;
    this.cap = 0; this.count = 0; this.free = []; this.mats = []; this.cols = [];
    this.grow(cap);
  }
  grow(cap) {
    const old = this.mesh;
    const m = new THREE.InstancedMesh(this.geo, this.mat, cap);
    m.castShadow = this.cast; m.receiveShadow = this.receive;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    for (let i = 0; i < cap; i++) { m.setMatrixAt(i, i < this.count ? this.mats[i] : ZERO); m.setColorAt(i, this.cols[i] || WHITE); }
    m.count = this.count;
    if (old) { this.scene.remove(old); old.dispose(); }
    this.scene.add(m); this.mesh = m; this.cap = cap;
  }
  add(mat4, color) {
    let id;
    if (this.free.length) id = this.free.pop();
    else { if (this.count >= this.cap) this.grow(this.cap * 2); id = this.count++; this.mesh.count = this.count; }
    this.mats[id] = mat4.clone();
    this.cols[id] = color ? color.clone() : WHITE;
    this.mesh.setMatrixAt(id, mat4); this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.setColorAt(id, this.cols[id]); this.mesh.instanceColor.needsUpdate = true;
    return id;
  }
  set(id, mat4) { this.mats[id].copy(mat4); this.mesh.setMatrixAt(id, mat4); this.mesh.instanceMatrix.needsUpdate = true; }
  remove(id) { this.mats[id] = ZERO.clone(); this.mesh.setMatrixAt(id, ZERO); this.mesh.instanceMatrix.needsUpdate = true; this.free.push(id); }
}

export class Pools {
  constructor(scene) {
    this.scene = scene; this.pools = {};
    this.mat = patchWorld(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.0 }));
  }
  get(key, geo, opts) {
    if (!this.pools[key]) this.pools[key] = new Pool(this.scene, geo, this.mat, opts);
    return this.pools[key];
  }
}
