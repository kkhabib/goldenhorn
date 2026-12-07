import * as THREE from 'three';
import { view } from './view.js';

export class CameraRig {
  constructor(camera, dom, map) {
    this.cam = camera; this.dom = dom; this.map = map;
    this.target = new THREE.Vector3(200, 0, 300);
    this.dist = 34; this.yaw = -0.35; this.minD = 7; this.maxD = 140;
    this.vel = new THREE.Vector2(); this.ty = 0;
    this.pointers = new Map();
    this.ray = new THREE.Raycaster();
    this.onTap = null; this.onDrag = null; this.dragMode = false; // dragMode: one finger positions build ghost
    this.bind();
  }
  pitch() { const t = (this.dist - this.minD) / (this.maxD - this.minD); return THREE.MathUtils.lerp(0.6, 0.98, Math.pow(t, 0.6)); }
  update(dt) {
    if (this.pointers.size === 0 && this.vel.lengthSq() > 1e-4) {
      this.target.x += this.vel.x * dt; this.target.z += this.vel.y * dt;
      this.vel.multiplyScalar(Math.pow(0.03, dt));
    }
    this.clamp();
    const gh = Math.max(0, this.map.heightAt(this.target.x, this.target.z));
    this.ty += (gh - this.ty) * Math.min(1, dt * 6);
    this.target.y = this.ty;
    const p = this.pitch();
    const off = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(p), Math.sin(p), Math.cos(this.yaw) * Math.cos(p)).multiplyScalar(this.dist);
    this.cam.position.copy(this.target).add(off);
    this.cam.lookAt(this.target);
  }
  clamp() {
    const m = 10;
    this.target.x = THREE.MathUtils.clamp(this.target.x, m, this.map.W - m);
    this.target.z = THREE.MathUtils.clamp(this.target.z, m, this.map.H - m);
    this.dist = THREE.MathUtils.clamp(this.dist, this.minD, this.maxD);
  }
  groundAt(cx, cy, y = this.target.y) {
    const ndc = new THREE.Vector2(cx / view.W * 2 - 1, -(cy / view.H) * 2 + 1);
    this.ray.setFromCamera(ndc, this.cam);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const out = new THREE.Vector3();
    return this.ray.ray.intersectPlane(plane, out) ? out : null;
  }
  // precise terrain pick by marching along the ray
  pick(cx, cy) {
    const ndc = new THREE.Vector2(cx / view.W * 2 - 1, -(cy / view.H) * 2 + 1);
    this.ray.setFromCamera(ndc, this.cam);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    let t = 0, prev = null;
    const step = Math.max(0.1, this.dist / 200);
    for (let i = 0; i < 4000; i++) {
      const p = o.clone().addScaledVector(d, t);
      const h = Math.max(0, this.map.heightAt(p.x, p.z));
      if (p.y <= h) {
        if (prev) { // refine
          let a = t - step, b = t;
          for (let k = 0; k < 8; k++) { const m = (a + b) / 2, q = o.clone().addScaledVector(d, m); if (q.y <= Math.max(0, this.map.heightAt(q.x, q.z))) b = m; else a = m; }
          return o.clone().addScaledVector(d, b);
        }
        return p;
      }
      prev = p; t += step;
    }
    return null;
  }
  bind() {
    const el = this.dom;
    for (const t of ['pointerdown', 'pointermove', 'wheel']) el.addEventListener(t, () => { this.lastInput = performance.now(); }, { passive: true });
    const L = (e) => { const [x, y] = view.local(e.clientX, e.clientY); return { pointerId: e.pointerId, button: e.button, pointerType: e.pointerType, clientX: x, clientY: y }; };
    el.addEventListener('pointerdown', ev => {
      el.setPointerCapture(ev.pointerId); const e = L(ev);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), btn: e.button });
      this.vel.set(0, 0);
      if (this.pointers.size === 1) {
        this.panStart = this.groundAt(e.clientX, e.clientY);
        this.moved = false;
        if (this.dragMode && e.pointerType !== 'mouse' || this.dragMode && e.button === 0) this.onDrag?.('start', e.clientX, e.clientY);
      } else if (this.pointers.size === 2) {
        this.onDrag?.('cancel');
        this.gesture = this.twoState();
      }
    });
    el.addEventListener('pointermove', ev => {
      const e = L(ev);
      const p = this.pointers.get(e.pointerId);
      if (!p) { this.onHover?.(e.clientX, e.clientY); return; }
      const lastX = p.x, lastY = p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.sx, p.y - p.sy) > 8) this.moved = true;
      if (this.pointers.size === 1) {
        if (this.dragMode && (e.pointerType !== 'mouse' || p.btn === 0)) { this.onDrag?.('move', e.clientX, e.clientY); return; }
        if (p.btn === 2) { this.yaw -= (p.x - lastX) * 0.008; this.dist *= Math.exp((p.y - lastY) * 0.004); return; }
        if (!this.panStart) return;
        const now = this.groundAt(e.clientX, e.clientY, this.panStart.y);
        if (now) {
          const dx = this.panStart.x - now.x, dz = this.panStart.z - now.z;
          this.target.x += dx; this.target.z += dz;
          const dt = Math.max(1, performance.now() - (this.lastMoveT || 0)) / 1000;
          this.vel.set(dx / Math.max(dt, 0.016), dz / Math.max(dt, 0.016)).clampLength(0, this.dist * 3);
          this.lastMoveT = performance.now();
          this.update(0);
        }
      } else if (this.pointers.size === 2 && this.gesture) {
        const g = this.twoState();
        this.dist = this.gesture.dist0 * this.gesture.len / Math.max(10, g.len);
        this.yaw = this.gesture.yaw0 - (g.ang - this.gesture.ang);
        this.clamp(); this.update(0);
        const now = this.groundAt(g.mx, g.my, this.gesture.world.y);
        if (now) { this.target.x += this.gesture.world.x - now.x; this.target.z += this.gesture.world.z - now.z; }
      }
    });
    const end = ev => {
      const e = L(ev);
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 1) { // continue panning with the remaining finger
        const [q] = this.pointers.values(); q.sx = q.x; q.sy = q.y; this.panStart = this.groundAt(q.x, q.y); this.gesture = null;
        this.wasMulti = true; return;
      }
      if (this.pointers.size === 0) {
        if (this.wasMulti) { this.wasMulti = false; this.vel.set(0, 0); return; }
        if (this.dragMode && (e.pointerType !== 'mouse' || p.btn === 0)) { this.onDrag?.('end', e.clientX, e.clientY); return; }
        if (performance.now() - this.lastMoveT > 80) this.vel.set(0, 0);
        if (!this.moved && performance.now() - p.t < 400 && p.btn !== 2) this.onTap?.(e.clientX, e.clientY);
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); this.dist *= Math.exp(e.deltaY * 0.0012); this.clamp(); }, { passive: false });
  }
  twoState() {
    const [a, b] = [...this.pointers.values()];
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    return { len: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), mx, my, dist0: this.dist, yaw0: this.yaw, world: this.groundAt(mx, my) || this.target.clone() };
  }
  moving() { return this.pointers.size > 0 || this.vel.lengthSq() > 1e-4; }
  flyTo(x, z, dist) { this.target.x = x; this.target.z = z; if (dist) this.dist = dist; this.vel.set(0, 0); }
}
