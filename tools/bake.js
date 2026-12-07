// Sprite baker: renders every 3D model to an isometric sprite (the way classic RTS art was made),
// packs them into atlases and hands them to the Playwright script that saves them.
import * as THREE from 'three';
import * as M from '../src/models.js';
import * as R from '../src/rtsmodels.js';
import { TW, BAKE } from '../src/iso.js';

const SS = 2;                                   // supersampling
const K = TW * BAKE / Math.SQRT2;               // output px per world unit (camera space)
const PITCH = Math.PI / 6, YAW = Math.PI / 4;
const camDir = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH));
const SUN = new THREE.Vector3(-1, 1.25, -0.35).normalize();   // light from the upper left of the screen

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#d6e4f2', '#8a7452', 1.35));
const sun = new THREE.DirectionalLight('#ffe3ba', 2.7); sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.01; sun.shadow.radius = 2;
scene.add(sun, sun.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.32, color: '#1a2030' }));
ground.receiveShadow = true; scene.add(ground);
// everything below the ground line (foundations, pier legs) is cut away
const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.0);
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, clippingPlanes: [clip], side: THREE.DoubleSide });
// Hand-painted surface detail: plaster blotches, roof-tile courses, grime near the ground.
mat.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
float h31(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
float vn3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x), f.y), f.z); }`)
  .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 c = diffuseColor.rgb;
  float n = vn3(vWP*9.0)*0.55 + vn3(vWP*27.0)*0.3 + vn3(vWP*70.0)*0.15;
  c *= 0.86 + n*0.28;
  float roof = smoothstep(0.08, 0.2, c.r - c.b) * smoothstep(0.25, 0.5, vWN.y) * step(vWN.y, 0.97) * step(0.25, c.r);
  if (roof > 0.0) {
    float row = fract(vWP.y * 38.0);
    float seam = fract((vWP.x - vWP.z) * 26.0 + floor(vWP.y * 38.0) * 0.5);
    float tile = (1.0 - smoothstep(0.7, 0.95, row)*0.38) * (1.0 - smoothstep(0.85, 1.0, seam)*0.25);
    c = mix(c, c * tile * (0.9 + h31(floor(vec3((vWP.x - vWP.z)*26.0, vWP.y*38.0, 0.0)))*0.22), roof);
  }
  float wall = (1.0 - abs(vWN.y)) * step(0.45, dot(c, vec3(0.33)));
  c *= 1.0 - wall * (1.0 - smoothstep(0.0, 0.12, vWP.y)) * 0.25;
  c *= 1.0 - wall * smoothstep(0.55, 0.8, vn3(vWP*5.0)) * 0.1;
  diffuseColor.rgb = c;
}`);
};
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
cam.position.copy(camDir).multiplyScalar(200); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();

function bake(obj, { shadow = true, groundY = 0 } = {}) {
  scene.add(obj); obj.updateMatrixWorld(true);
  obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  ground.visible = shadow; ground.position.y = groundY;
  const bb = new THREE.Box3().setFromObject(obj); bb.min.y = Math.max(bb.min.y, -0.02);
  const pts = [];
  for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
    const p = new THREE.Vector3(x, y, z); pts.push(p.clone());
    if (shadow && y > groundY) pts.push(p.clone().addScaledVector(SUN, -(y - groundY) / SUN.y)); // shadow tip on the ground
  }
  const inv = cam.matrixWorldInverse;
  let l = 1e9, r = -1e9, b = 1e9, t = -1e9;
  for (const p of pts) { const q = p.applyMatrix4(inv); l = Math.min(l, q.x); r = Math.max(r, q.x); b = Math.min(b, q.y); t = Math.max(t, q.y); }
  const pad = 3 / K;
  l = Math.floor((l - pad) * K) / K; r = Math.ceil((r + pad) * K) / K; b = Math.floor((b - pad) * K) / K; t = Math.ceil((t + pad) * K) / K;
  const w = Math.round((r - l) * K), h = Math.round((t - b) * K);
  cam.left = l; cam.right = r; cam.top = t; cam.bottom = b; cam.updateProjectionMatrix();
  // shadow camera fitted to the object
  const c = bb.getCenter(new THREE.Vector3()), rad = bb.getSize(new THREE.Vector3()).length() * 0.5 + 1;
  sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN, rad * 3);
  const sc = sun.shadow.camera; sc.left = -rad * 1.6; sc.right = rad * 1.6; sc.top = rad * 1.6; sc.bottom = -rad * 1.6; sc.near = 0.1; sc.far = rad * 8; sc.updateProjectionMatrix();
  renderer.setSize(w * SS, h * SS, false);
  renderer.render(scene, cam);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ctx = out.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(renderer.domElement, 0, 0, w, h);
  scene.remove(obj);
  // anchor: the world origin (footprint centre on the ground)
  const o = new THREE.Vector3(0, groundY, 0).applyMatrix4(inv);
  return { canvas: out, ax: (o.x - l) * K, ay: (t - o.y) * K };
}
const mesh = (geo, rotY = 0, s = 1) => { const m = new THREE.Mesh(geo, mat); m.rotation.y = rotY; m.scale.setScalar(s); return m; };
function trim(sp) { // crop fully transparent margins
  const { canvas } = sp, ctx = canvas.getContext('2d'), d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let x0 = canvas.width, y0 = canvas.height, x1 = -1, y1 = -1;
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) if (d[(y * canvas.width + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return sp;
  const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
  c.getContext('2d').drawImage(canvas, -x0, -y0);
  return { canvas: c, ax: sp.ax - x0, ay: sp.ay - y0 };
}

export async function run() {
  const S = {};
  const add = (name, sp) => { S[name] = trim(sp); };
  for (const t of [0, 1, 2]) for (let v = 0; v < 4; v++) add(`house${t}_${v}`, bake(mesh(M.MODELS['house' + t][v])));
  for (let m = 0; m < 16; m++) add(`road_${m}`, bake(mesh(M.MODELS.road[m]), { shadow: false }));
  for (const k of Object.keys(M.MODELS)) {
    if (k.startsWith('house') || k === 'road') continue;
    for (let r = 0; r < 4; r++) add(`${k}_${r}`, bake(mesh(M.MODELS[k][0], r * Math.PI / 2)));
  }
  // windmill sails, 6 frames per rotation, positioned like the 3D game did
  const sails = M.millSails();
  for (let r = 0; r < 4; r++) for (let f = 0; f < 6; f++) {
    const g = new THREE.Group(); const m = new THREE.Mesh(sails, mat);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r * Math.PI / 2);
    m.position.copy(new THREE.Vector3(0, 0.72, 0.33).applyQuaternion(q));
    m.quaternion.copy(q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), f / 6 * Math.PI / 2)));
    g.add(m); add(`sails_${r}_${f}`, bake(g, { shadow: false }));
  }
  add('hagiasophia', bake(mesh(M.hagiaSophia())));
  add('galata', bake(mesh(M.galataTower())));
  add('rumelihisari', bake(mesh(M.rumeliHisari(), 0.4)));
  add('maidentower', bake(mesh(M.maidenTower())));
  for (let k = 0; k < 8; k++) { const m = mesh(M.wallSegment(), -k * Math.PI / 8); m.scale.x = 1.06; add(`wall_${k}`, bake(m)); }
  add('wtower', bake(mesh(M.wallTower())));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const tf = { cy: M.treeCypress, rd: M.treeRound, pn: M.treePine };
  for (const k of Object.keys(tf)) for (let i = 0; i < 6; i++) add(`${k}_${i}`, bake(mesh(tf[k](11 + i * 7919), rnd() * 6.28, 1.15)));
  for (let h = 0; h < 8; h++) { add(`boat_${h}`, bake(mesh(M.boat(), h * Math.PI / 4, 1.4), { shadow: false })); add(`galley_${h}`, bake(mesh(M.galley(), h * Math.PI / 4, 1.5), { shadow: false })); }

  for (let i = 0; i < 4; i++) { add(`bush_${i}`, bake(mesh(M.bush(31 + i * 977), rnd() * 6.28, 1.2))); add(`rock_${i}`, bake(mesh(M.rock(53 + i * 571), rnd() * 6.28, 1.2))); add(`flw_${i}`, bake(mesh(M.flowers(71 + i * 311)), { shadow: false })); }
  const folk = [['#b8402f', '#e8c35a'], ['#3d6fb0', '#f0e6cc'], ['#6f9a4a', '#d0943a'], ['#c8964a', '#5a3a2a', '#c23a2e'], ['#f2ead8', '#2f5fa0'], ['#8a4f9a', '#f0cc60']];
  folk.forEach((f, i) => add(`walker_${i}`, bake(mesh(M.person(f[0], f[1], f[2]), 0.6, 1.25))));
  add('kervansaray_0', bake(mesh(R.kervansaray())));
  add('farm_0', bake(mesh(R.farmField()), { shadow: false }));
  for (let i = 0; i < 3; i++) { add(`berry_${i}`, bake(mesh(R.fruitBush(13 + i * 101), rnd() * 6.28, 1.3))); add(`stone_${i}`, bake(mesh(R.stonePile(17 + i * 211), rnd() * 6.28, 1.4))); add(`gold_${i}`, bake(mesh(R.goldPile(19 + i * 307), rnd() * 6.28, 1.4))); }
  for (const [pk, pose] of Object.entries(R.POSES)) for (let d = 0; d < 8; d++) add(`v_${d}_${pk}`, bake(mesh(R.villager('#e9dfc8', '#b8272a', pose), d * Math.PI / 4, 1.5)));
  // shelf-pack into 2048² atlases
  const names = Object.keys(S).sort((a, b) => S[b].canvas.height - S[a].canvas.height);
  const SZ = 2048, atlases = []; let cur = null, x = 0, y = 0, rowH = 0;
  const newAtlas = () => { const c = document.createElement('canvas'); c.width = SZ; c.height = SZ; cur = { c, frames: {} }; atlases.push(cur); x = 0; y = 0; rowH = 0; };
  newAtlas();
  for (const n of names) {
    const { canvas } = S[n], w = canvas.width, h = canvas.height;
    if (x + w + 2 > SZ) { x = 0; y += rowH + 2; rowH = 0; }
    if (y + h + 2 > SZ) newAtlas();
    cur.c.getContext('2d').drawImage(canvas, x, y);
    cur.frames[n] = { frame: { x, y, w, h }, sourceSize: { w, h }, spriteSourceSize: { x: 0, y: 0, w, h }, anchor: { x: S[n].ax / w, y: S[n].ay / h } };
    x += w + 2; rowH = Math.max(rowH, h);
  }
  const files = [];
  atlases.forEach((a, i) => {
    // crop unused bottom of the atlas
    let used = 0; for (const f of Object.values(a.frames)) used = Math.max(used, f.frame.y + f.frame.h);
    const c = document.createElement('canvas'); c.width = SZ; c.height = Math.min(SZ, 2 ** Math.ceil(Math.log2(used + 2)));
    c.getContext('2d').drawImage(a.c, 0, 0);
    files.push({ name: `atlas${i}.png`, data: c.toDataURL('image/png') });
    files.push({ name: `atlas${i}.json`, data: JSON.stringify({ frames: a.frames, meta: { image: `atlas${i}.png`, format: 'RGBA8888', size: { w: c.width, h: c.height }, scale: BAKE } }) });
  });
  // card thumbnails
  for (const n of names) {
    const m = n.match(/^(.*)_0$/); const key = n === 'house0_0' ? 'house' : n === 'road_15' ? 'road' : m && !n.startsWith('house') && !n.startsWith('road') && !n.startsWith('sails') ? m[1] : null;
    if (!key) continue;
    const src = S[n].canvas, tw = 152, th = 112, s = Math.min(tw / src.width, th / src.height, 1.2);
    const c = document.createElement('canvas'); c.width = tw; c.height = th; const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, (tw - src.width * s) / 2, (th - src.height * s) / 2, src.width * s, src.height * s);
    files.push({ name: `thumb_${key}.png`, data: c.toDataURL('image/png') });
  }
  return { count: names.length, atlases: atlases.length, files };
}
window.bakeRun = run;
