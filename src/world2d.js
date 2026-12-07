// The isometric 2D world: a painted terrain + water shader underneath, and depth-sorted
// pre-rendered sprites (buildings, trees, walls, ships) on top. Only what is on screen
// is drawn, and the scene is re-sorted only when the view or the world changes.
import { Application, Container, Sprite, Assets, Mesh, Geometry, Shader, Texture, Graphics, Rectangle } from 'pixi.js';
import { TW, TH, isoX, isoY, fromIso } from './iso.js';
import { buildGround, paintOwnership } from './terrain2d.js';
import { view } from './view.js';

const CELL = 8;
const dim = c => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255, l = (r * 0.3 + g * 0.59 + b * 0.11); const f = (v, k) => Math.round((v * 0.55 + l * 0.45) * k); return (f(r, 0.55) << 16) | (f(g, 0.57) << 8) | f(b, 0.63); };

const VERT = `
in vec2 aPosition;
out vec2 vPos;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vPos = aPosition;
}`;

const FRAG = `
in vec2 vPos;
out vec4 finalColor;
uniform sampler2D uCol;
uniform sampler2D uDat;
uniform sampler2D uOwn;
uniform sampler2D uFog;
uniform float uTime;
uniform vec2 uMap;
uniform vec4 uRing;
uniform vec3 uGrid;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float wav(vec2 p){ float t=uTime;
  return vn(p*1.3+vec2(t*0.35,t*0.22))*0.5 + vn(p*2.9-vec2(t*0.3,-t*0.41))*0.3 + vn(p*7.0+vec2(-t*0.6,t*0.5))*0.2; }
void main(){
  vec2 t = vec2(vPos.y/${TH.toFixed(1)} + vPos.x/${TW.toFixed(1)}, vPos.y/${TH.toFixed(1)} - vPos.x/${TW.toFixed(1)});
  vec2 uv = t / uMap;
  vec2 cuv = clamp(uv, 0.0, 1.0);
  vec2 outside = max(vec2(0.0), max(-uv, uv - 1.0)) * uMap;
  vec4 d = texture(uDat, cuv);
  float sd = d.g*32.0 - 16.0 - length(outside)*0.7;
  vec2 px = 1.0 / uMap;
  float hx = (texture(uDat, cuv + vec2(px.x,0.0)).r - texture(uDat, cuv - vec2(px.x,0.0)).r) * 8.0;
  float hy = (texture(uDat, cuv + vec2(0.0,px.y)).r - texture(uDat, cuv - vec2(0.0,px.y)).r) * 8.0;
  vec3 n = normalize(vec3(-hx*1.4, 1.0, -hy*1.4));
  vec3 L = normalize(vec3(-1.0, 1.25, -0.35));
  float shade = clamp(dot(n, L) / L.y, 0.5, 1.4);
  vec3 col = texture(uCol, cuv).rgb;
  // painted ground detail
  float dn = vn(t*3.1)*0.5 + vn(t*9.7)*0.3 + vn(t*23.0)*0.2;
  col *= 0.86 + dn*0.28;
  float land0 = smoothstep(0.3, 0.8, sd);
  // grass clumps and blades
  float cl = vn(t*38.0) * vn(t*11.0 + 7.0);
  col = mix(col, col*vec3(1.12,1.14,0.92), smoothstep(0.35, 0.7, cl)*0.5*land0);
  col *= 1.0 - smoothstep(0.62, 0.92, vn(t*14.0 + 3.0))*0.12;
  col *= 1.0 - smoothstep(0.75, 0.95, vn(t*60.0))*0.1*land0;
  float forest = d.b;
  col *= 1.0 - forest*0.18*vn(t*5.0);
  col *= shade;
  // ownership: land you don't own is cooler and paler, a tapped region glows
  vec4 o = texture(uOwn, cuv);
  float land = smoothstep(-0.2, 0.3, sd);
  float lum = dot(col, vec3(0.3,0.59,0.11));
  col = mix(col, mix(vec3(lum), col, 0.5)*vec3(0.86,0.9,0.98), (1.0-o.r)*0.65*land);
  col = mix(col, col*vec3(1.28,1.14,0.74), o.g*land);
  if (uRing.w > 0.5) {
    float dd = length(t - uRing.xy);
    float inside = 1.0 - smoothstep(uRing.z - 0.1, uRing.z, dd);
    float edge = smoothstep(uRing.z - 0.45, uRing.z - 0.05, dd) * (1.0 - smoothstep(uRing.z - 0.05, uRing.z + 0.1, dd));
    col = mix(col, col*vec3(1.12,1.08,0.9), inside*0.8);
    col = mix(col, vec3(1.0,0.86,0.42), edge*0.85);
  }
  if (uGrid.z > 0.5) {
    vec2 g = abs(fract(t) - 0.5);
    float line = smoothstep(0.455, 0.5, max(g.x, g.y));
    float near = 1.0 - smoothstep(4.0, 11.0, length(t - uGrid.xy));
    col = mix(col, vec3(1.0,0.96,0.82), line*0.35*land*o.r*near);
  }
  // water
  if (sd < 0.4) {
    float depth = clamp(-sd/7.0, 0.0, 1.0);
    vec2 p = t;
    float e = 0.08;
    float h0 = wav(p), wx = wav(p+vec2(e,0.0)), wz = wav(p+vec2(0.0,e));
    vec3 wn = normalize(vec3((h0-wx)*1.8, 1.0, (h0-wz)*1.8));
    vec3 V = normalize(vec3(0.61, 0.5, 0.61));
    vec3 base = mix(vec3(0.25,0.62,0.62), vec3(0.09,0.29,0.42), smoothstep(0.0,1.0,depth));
    base *= 0.86 + 0.24*max(dot(wn, L), 0.0);
    vec3 wcol = mix(base, vec3(0.66,0.78,0.86), 0.12 + (1.0-wn.y)*3.0);
    vec3 Hh = normalize(L + V);
    wcol += vec3(1.0,0.88,0.7) * (pow(max(dot(wn,Hh),0.0),160.0)*1.6 + pow(max(dot(wn,Hh),0.0),20.0)*0.08);
    float shore = 1.0 - smoothstep(0.0, 0.9, -sd);
    float band = sin(-sd*7.0 - uTime*1.8 + vn(p*2.0)*4.0)*0.5 + 0.5;
    float foam = shore*(0.55+0.45*band)*smoothstep(0.35,0.75, vn(p*4.0+uTime*0.2)*0.6 + shore*0.6);
    wcol = mix(wcol, vec3(0.94,0.96,0.94), clamp(foam*0.8, 0.0, 0.75));
    wcol += vec3(1.0,0.92,0.78) * smoothstep(0.93, 1.0, wav(p*3.0+13.0)) * 0.12 * (1.0-depth*0.5);
    float a = smoothstep(0.4, -0.25, sd) * mix(0.72, 1.0, smoothstep(0.0, 0.5, depth));
    col = mix(col, wcol, a);
  }
  // fog of war: black where unexplored, dimmed where not currently seen
  vec4 fg = texture(uFog, cuv);
  float exn = smoothstep(0.15, 0.85, fg.g) * (1.0 - smoothstep(0.0, 3.0, length(outside)));
  float vsb = smoothstep(0.2, 0.8, fg.r);
  float fl = dot(col, vec3(0.3,0.59,0.11));
  col = mix(mix(vec3(fl), col, 0.55) * vec3(0.52,0.54,0.6), col, vsb);
  col = mix(vec3(0.045,0.05,0.06) + vn(t*0.7)*0.02, col, exn);
  // gentle warm grade, like late afternoon
  col = pow(col, vec3(0.94)) * vec3(1.02, 1.01, 0.97);
  finalColor = vec4(col, 1.0);
}`;

class Obj {
  constructor(name, x, y, depth, o = {}) {
    this.name = name; this.x = x; this.y = y; this.depth = depth;
    this.sx = isoX(x, y); this.sy = isoY(x, y);
    this.scale = o.scale || 1; this.tint = o.tint ?? 0xffffff; this.flip = o.flip || false;
    this.over = o.over || null; this.grow = o.grow ? 0 : 1;
    this.sprite = null; this.overSprite = null; this.cell = null;
  }
}

export class World2D {
  async init(canvas, map, base) {
    this.map = map;
    this.res = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 2 : 2);
    const app = this.app = new Application();
    await app.init({ canvas, width: view.W, height: view.H, resolution: this.res, autoDensity: false, antialias: false,
      background: '#173f57', preference: 'webgl', autoStart: false, powerPreference: 'high-performance' });
    // sprites
    this.tex = {};
    // atlas0-4: our own baked sprites; atlas9: free CC0 sprites (see sprites/CREDITS.txt)
    const sheets = await Promise.all([0, 1, 2, 3, 4, 9].map(i => Assets.load(base + `sprites/atlas${i}.json`).catch(() => null)));
    for (const sheet of sheets) if (sheet?.textures) Object.assign(this.tex, sheet.textures);
    // layers
    this.world = new Container();
    this.ground = new Container();
    this.marks = new Graphics();
    this.selG = new Graphics();
    this.boatsLayer = new Container();
    this.objLayer = new Container();
    this.top = new Container();
    this.world.addChild(this.ground, this.marks, this.selG, this.boatsLayer, this.objLayer, this.top);
    app.stage.addChild(this.world);
    this.buildTerrain();
    this.grid = new Map(); this.dirty = true; this.lastKey = '';
  }

  buildTerrain() {
    const { W, H } = this.map, M = 90;
    const g = buildGround(this.map); this.groundCv = g;
    const mk = cv => { const t = Texture.from(cv); t.source.style.scaleMode = 'linear'; t.source.style.addressMode = 'clamp-to-edge'; return t; };
    this.colTex = mk(g.col); this.datTex = mk(g.dat); this.ownTex = mk(g.own);
    this.fogCv = document.createElement('canvas'); this.fogCv.width = W; this.fogCv.height = H;
    this.fogCtx = this.fogCv.getContext('2d'); this.fogImg = this.fogCtx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { this.fogImg.data[i * 4] = 255; this.fogImg.data[i * 4 + 1] = 255; this.fogImg.data[i * 4 + 3] = 255; }
    this.fogCtx.putImageData(this.fogImg, 0, 0); this.fogTex = mk(this.fogCv);
    const x0 = isoX(-M, H + M), x1 = isoX(W + M, -M), y0 = isoY(-M, -M), y1 = isoY(W + M, H + M);
    const geometry = new Geometry({ attributes: { aPosition: [x0, y0, x1, y0, x1, y1, x0, y1] }, indexBuffer: [0, 1, 2, 0, 2, 3] });
    this.tu = { uTime: { value: 0, type: 'f32' }, uMap: { value: new Float32Array([W, H]), type: 'vec2<f32>' },
      uRing: { value: new Float32Array(4), type: 'vec4<f32>' }, uGrid: { value: new Float32Array(3), type: 'vec3<f32>' } };
    const shader = Shader.from({ gl: { vertex: VERT, fragment: FRAG },
      resources: { uCol: this.colTex.source, uDat: this.datTex.source, uOwn: this.ownTex.source, uFog: this.fogTex.source, tu: this.tu } });
    this.terrain = new Mesh({ geometry, shader });
    this.ground.addChild(this.terrain);
  }
  setFog(vis, ex) {
    const d = this.fogImg.data;
    for (let i = 0, n = vis.length; i < n; i++) { d[i * 4] = vis[i] * 255; d[i * 4 + 1] = ex[i] * 255; }
    this.fogCtx.putImageData(this.fogImg, 0, 0); this.fogTex.source.update();
    this.fogVis = vis; this.fogEx = ex; this.dirty = true;
  }
  // construction: show only the lower part of the sprite, rising as work progresses
  setProgress(ob, p) {
    const base = this.tex[ob.name]; if (!base) return;
    const step = Math.max(0.12, Math.round(p * 25) / 25);
    if (ob.pstep === step) return; ob.pstep = step;
    let tex = base;
    if (step < 1) {
      const f = base.frame, cut = f.height * (1 - step), a = base.defaultAnchor;
      tex = new Texture({ source: base.source, frame: new Rectangle(f.x, f.y + cut, f.width, f.height - cut) });
      tex.defaultAnchor = { x: a.x, y: (a.y * f.height - cut) / (f.height - cut) };
    }
    ob.ptex = tex;
    if (ob.sprite) { ob.sprite.texture = tex; ob.sprite.anchor.set(tex.defaultAnchor.x, tex.defaultAnchor.y); ob.sprite.alpha = step < 1 ? 0.92 : 1; }
  }
  setOwnership(isOwned, highlight) { paintOwnership(this.groundCv.own, this.map, isOwned, highlight); this.ownTex.source.update(); }
  setRing(r) { const u = this.terrain.shader.resources.tu.uniforms.uRing; u[0] = r ? r.x : 0; u[1] = r ? r.z : 0; u[2] = r ? r.r : 0; u[3] = r ? 1 : 0; }
  setGrid(on, x = 0, y = 0) { const u = this.terrain.shader.resources.tu.uniforms.uGrid; u[0] = x; u[1] = y; u[2] = on ? 1 : 0; }

  resize() { this.app.renderer.resize(view.W, view.H, this.res); }

  // ---- objects ----
  add(name, x, y, depth, o) {
    if (!this.tex[name]) { console.warn('missing sprite', name); return null; }
    const ob = new Obj(name, x, y, depth, o);
    const key = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
    let c = this.grid.get(key); if (!c) { c = new Set(); this.grid.set(key, c); }
    c.add(ob); ob.cell = c;
    this.dirty = true;
    return ob;
  }
  remove(ob) {
    if (!ob) return;
    ob.cell?.delete(ob);
    if (ob.sprite) { ob.sprite.destroy(); ob.sprite = null; }
    if (ob.overSprite) { ob.overSprite.destroy(); ob.overSprite = null; }
    this.dirty = true;
  }
  move(ob, x, y, depth, lift = 0) {
    const key = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
    let c = this.grid.get(key); if (!c) { c = new Set(); this.grid.set(key, c); }
    if (c !== ob.cell) { ob.cell?.delete(ob); c.add(ob); ob.cell = c; }
    ob.x = x; ob.y = y; ob.depth = depth; ob.sx = isoX(x, y); ob.sy = isoY(x, y);
    if (ob.sprite) ob.sprite.position.set(ob.sx, ob.sy + lift);
    this.moved = true;
  }
  setTexture(ob, name) { if (ob.name === name) return; ob.name = name; ob.ptex = null; ob.pstep = null; if (ob.sprite) { const t = this.tex[name]; ob.sprite.texture = t; ob.sprite.anchor.set(t.defaultAnchor.x, t.defaultAnchor.y); } }
  setOver(ob, name) { ob.over = name; if (ob.overSprite) ob.overSprite.texture = this.tex[name]; }
  spriteOf(ob) {
    if (!ob.sprite) {
      const s = ob.sprite = new Sprite(ob.ptex || this.tex[ob.name]);
      if (ob.ptex) { s.anchor.set(ob.ptex.defaultAnchor.x, ob.ptex.defaultAnchor.y); s.alpha = ob.pstep < 1 ? 0.92 : 1; }
      s.position.set(ob.sx, ob.sy); s.scale.set(ob.flip ? -ob.scale : ob.scale, ob.scale * ob.grow); s.tint = ob.dimmed ? dim(ob.tint) : ob.tint;
      if (ob.over) { const o = ob.overSprite = new Sprite(this.tex[ob.over]); o.position.set(ob.sx, ob.sy); }
    }
    return ob.sprite;
  }

  // rebuild the depth-sorted list of what is on screen
  refresh(cam) {
    const z = cam.zoom, hw = view.W / 2 / z, hh = view.H / 2 / z;
    const l = cam.x - hw - 200, r = cam.x + hw + 200, t = cam.y - hh - 60, b = cam.y + hh + 420;
    const corners = [fromIso(l, t), fromIso(r, t), fromIso(l, b), fromIso(r, b)];
    const tx0 = Math.min(...corners.map(c => c[0])), tx1 = Math.max(...corners.map(c => c[0]));
    const ty0 = Math.min(...corners.map(c => c[1])), ty1 = Math.max(...corners.map(c => c[1]));
    const list = [];
    for (let cy = Math.floor(ty0 / CELL); cy <= Math.floor(ty1 / CELL); cy++) for (let cx = Math.floor(tx0 / CELL); cx <= Math.floor(tx1 / CELL); cx++) {
      const c = this.grid.get(cx + ',' + cy); if (!c) continue;
      for (const ob of c) {
        if (!(ob.sx > l && ob.sx < r && ob.sy > t && ob.sy < b)) continue;
        if (this.fogEx) {
          const k = (ob.y | 0) * this.map.W + (ob.x | 0);
          if (!this.fogEx[k] && !ob.always) continue;
          const seen = this.fogVis[k] || ob.always;
          if (ob.unit && !seen) continue;
          if (ob.dimmed !== !seen) { ob.dimmed = !seen; if (ob.sprite) ob.sprite.tint = seen ? ob.tint : dim(ob.tint); }
        }
        list.push(ob);
      }
    }
    list.sort((a, b2) => a.depth - b2.depth);
    const kids = [];
    for (const ob of list) { kids.push(this.spriteOf(ob)); if (ob.overSprite) kids.push(ob.overSprite); }
    this.objLayer.removeChildren();
    if (kids.length) this.objLayer.addChild(...kids);
    this.visible = list;
  }

  render(cam, time) {
    this.world.scale.set(cam.zoom);
    this.world.position.set(Math.round(view.W / 2 - cam.x * cam.zoom), Math.round(view.H / 2 - cam.y * cam.zoom));
    this.terrain.shader.resources.tu.uniforms.uTime = time;
    const key = Math.round(cam.x / 48) + ',' + Math.round(cam.y / 48) + ',' + cam.zoom.toFixed(2);
    const now = performance.now();
    // moving units only need re-sorting a few times a second
    if (this.dirty || key !== this.lastKey || (this.moved && now - (this.lastRef || 0) > 110)) { this.moved = false; this.refresh(cam); this.dirty = false; this.lastKey = key; this.lastRef = now; }
    this.app.render();
  }
}
