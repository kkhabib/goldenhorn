// Touch and mouse camera for the isometric view: drag to pan (with a little glide),
// pinch or wheel to zoom around the fingers, tap to select. In build mode one finger
// moves the building instead of the map; two fingers still pan and zoom.
import { TW, TH, isoX, isoY, fromIso } from './iso.js';
import { view } from './view.js';

export class Camera2D {
  constructor(dom, map) {
    this.dom = dom; this.map = map;
    this.x = 0; this.y = 0;            // centre of the screen in iso pixels (zoom 1)
    this.zoom = 1; this.minZ = 0.32; this.maxZ = 2.4;
    this.vx = 0; this.vy = 0;
    this.pointers = new Map();
    this.onTap = null; this.onDrag = null; this.onHover = null; this.dragMode = false;
    this.bind();
  }
  // --- compatibility with the UI/minimap and saves: target in tile coords, dist ~ visible half-size in tiles
  get target() { const [tx, ty] = fromIso(this.x, this.y); return { x: tx, z: ty }; }
  get dist() { return view.W / this.zoom / TW; }
  flyTo(tx, ty, dist) {
    this.x = isoX(tx, ty); this.y = isoY(tx, ty);
    if (dist) this.zoom = this.clampZ(24 / dist);
    this.vx = this.vy = 0; this.clamp();
  }
  clampZ(z) { return Math.max(this.minZ, Math.min(this.maxZ, z)); }
  clamp() {
    const [tx, ty] = fromIso(this.x, this.y), m = 6;
    const cx = Math.max(m, Math.min(this.map.W - m, tx)), cy = Math.max(m, Math.min(this.map.H - m, ty));
    if (cx !== tx || cy !== ty) { this.x = isoX(cx, cy); this.y = isoY(cx, cy); }
  }
  toWorld(sx, sy) { return [(sx - view.W / 2) / this.zoom + this.x, (sy - view.H / 2) / this.zoom + this.y]; }
  pick(sx, sy) { const [ix, iy] = this.toWorld(sx, sy); const [x, z] = fromIso(ix, iy); return { x, z }; }
  moving() { return this.pointers.size > 0 || Math.abs(this.vx) + Math.abs(this.vy) > 2; }
  zoomAt(sx, sy, z) {
    const [wx, wy] = this.toWorld(sx, sy);
    this.zoom = this.clampZ(z);
    this.x = wx - (sx - view.W / 2) / this.zoom; this.y = wy - (sy - view.H / 2) / this.zoom;
    this.clamp();
  }
  update(dt) {
    if (this.pointers.size === 0 && Math.abs(this.vx) + Math.abs(this.vy) > 2) {
      this.x += this.vx * dt; this.y += this.vy * dt;
      const k = Math.pow(0.02, dt); this.vx *= k; this.vy *= k;
      this.clamp();
    }
  }
  bind() {
    const el = this.dom;
    for (const t of ['pointerdown', 'pointermove', 'wheel']) el.addEventListener(t, () => { this.lastInput = performance.now(); }, { passive: true });
    const L = (ev) => { const [x, y] = view.local(ev.clientX, ev.clientY); return { id: ev.pointerId, button: ev.button, type: ev.pointerType, x, y }; };
    const two = () => { const [a, b] = [...this.pointers.values()]; return { len: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
    el.addEventListener('pointerdown', ev => {
      el.setPointerCapture(ev.pointerId); const e = L(ev);
      this.pointers.set(e.id, { x: e.x, y: e.y, sx: e.x, sy: e.y, t: performance.now(), btn: e.button });
      this.vx = this.vy = 0;
      if (this.pointers.size === 1) {
        this.moved = false;
        if (this.dragMode && (e.type !== 'mouse' || e.button === 0)) this.onDrag?.('start', e.x, e.y);
        else {
          // hold still, then drag: box selection
          clearTimeout(this.lpT);
          const p0 = this.pointers.get(e.id);
          this.lpT = setTimeout(() => { if (this.pointers.size === 1 && !this.moved) { this.boxing = { x0: p0.sx, y0: p0.sy }; this.onBox?.('start', p0.sx, p0.sy, p0.x, p0.y); } }, 330);
        }
      } else if (this.pointers.size === 2) {
        clearTimeout(this.lpT); if (this.boxing) { this.onBox?.('cancel'); this.boxing = null; }
        this.onDrag?.('cancel');
        const g = two(); this.gesture = { len: g.len, zoom: this.zoom, mx: g.mx, my: g.my };
      }
    });
    el.addEventListener('pointermove', ev => {
      const e = L(ev);
      const p = this.pointers.get(e.id);
      if (!p) { this.onHover?.(e.x, e.y); return; }
      const lx = p.x, ly = p.y, now = performance.now();
      p.x = e.x; p.y = e.y;
      if (this.boxing && this.pointers.size === 1) { this.onBox?.('move', this.boxing.x0, this.boxing.y0, p.x, p.y); return; }
      if (Math.hypot(p.x - p.sx, p.y - p.sy) > 8) { this.moved = true; clearTimeout(this.lpT); }
      if (this.pointers.size === 1) {
        if (this.dragMode && (e.type !== 'mouse' || p.btn === 0)) { this.onDrag?.('move', e.x, e.y); return; }
        if (!this.moved) return;
        const dx = (p.x - lx) / this.zoom, dy = (p.y - ly) / this.zoom;
        this.x -= dx; this.y -= dy; this.clamp();
        const dt = Math.max(0.008, (now - (this.lastMoveT || now)) / 1000);
        this.vx = this.vx * 0.5 - dx / dt * 0.5; this.vy = this.vy * 0.5 - dy / dt * 0.5;
        this.lastMoveT = now;
      } else if (this.pointers.size === 2 && this.gesture) {
        const g = two(), G = this.gesture;
        // pan with the midpoint, zoom with the spread
        this.x -= (g.mx - G.mx) / this.zoom; this.y -= (g.my - G.my) / this.zoom;
        G.mx = g.mx; G.my = g.my;
        this.zoomAt(g.mx, g.my, G.zoom * g.len / Math.max(10, G.len));
      }
    });
    const end = ev => {
      const e = L(ev);
      const p = this.pointers.get(e.id);
      if (!p) return;
      this.pointers.delete(e.id);
      clearTimeout(this.lpT);
      if (this.boxing) { const b = this.boxing; this.boxing = null; if (!this.pointers.size) { this.onBox?.('end', b.x0, b.y0, p.x, p.y); return; } }
      if (this.pointers.size === 1) { const [q] = this.pointers.values(); q.sx = q.x; q.sy = q.y; this.gesture = null; this.wasMulti = true; return; }
      if (this.pointers.size === 0) {
        this.gesture = null;
        if (this.wasMulti) { this.wasMulti = false; this.vx = this.vy = 0; return; }
        if (this.dragMode && (e.type !== 'mouse' || p.btn === 0)) { this.onDrag?.('end', e.x, e.y); return; }
        if (performance.now() - (this.lastMoveT || 0) > 90) this.vx = this.vy = 0;
        const cap = 2600; const v = Math.hypot(this.vx, this.vy); if (v > cap) { this.vx *= cap / v; this.vy *= cap / v; }
        if (!this.moved && performance.now() - p.t < 450) this.onTap?.(e.x, e.y);
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', ev => ev.preventDefault());
    el.addEventListener('wheel', ev => {
      ev.preventDefault(); const [x, y] = view.local(ev.clientX, ev.clientY);
      this.zoomAt(x, y, this.zoom * Math.exp(-ev.deltaY * 0.0015));
    }, { passive: false });
  }
}
