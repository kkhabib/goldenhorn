import * as THREE from 'three';
import { fbm2, vnoise } from './noise.js';

const C = (hex) => new THREE.Color(hex);
const SAND = C('#dcc48e'), WETSAND = C('#b59d6e'), GRASS1 = C('#5a8634'), GRASS2 = C('#7c9a3e'), DRY = C('#a59a58'), MEADOW = C('#98a24a'), DARKG = C('#4b7330'),
  ROCK = C('#9a8d7a'), SEABED = C('#5d7f73'), DEEP = C('#2e4d58'), FOREST = C('#566f33');

export function buildTerrain(map, scene) {
  const { W, H, CW, CH, h } = map;
  // normals for corners
  const nrm = new Float32Array(CW * CH * 3);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const hl = map.cornerH(x - 1, y), hr = map.cornerH(x + 1, y), hd = map.cornerH(x, y - 1), hu = map.cornerH(x, y + 1);
    const v = new THREE.Vector3(hl - hr, 2, hd - hu).normalize();
    const i = (y * CW + x) * 3; nrm[i] = v.x; nrm[i + 1] = v.y; nrm[i + 2] = v.z;
  }
  // colors for corners
  const col = new Float32Array(CW * CH * 3);
  const tmp = new THREE.Color();
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const i = y * CW + x, v = h[i];
    const slope = 1 - nrm[i * 3 + 1];
    const n1 = fbm2(x * 0.08, y * 0.08, 3, 21), n2 = vnoise(x * 0.5, y * 0.5, 9);
    if (v <= 0.02) {
      const d = Math.min(1, -v / 3);
      tmp.copy(SAND).lerp(SEABED, Math.min(1, -v * 2.2)).lerp(DEEP, d);
    } else if (v < 0.3) {
      tmp.copy(WETSAND).lerp(SAND, Math.min(1, v / 0.2));
    } else {
      tmp.copy(GRASS1).lerp(GRASS2, n1);
      const pch = vnoise(x * 0.18 + 7, y * 0.18, 4);
      if (pch > 0.62) tmp.lerp(MEADOW, Math.min(1, (pch - 0.62) * 4) * 0.6); else if (pch < 0.3) tmp.lerp(DARKG, (0.3 - pch) * 2.5);
      const cx = Math.min(W - 1, x), cy = Math.min(H - 1, y);
      const td = map.treeDensity[cy * W + cx];
      if (td > 0.1) tmp.lerp(FOREST, Math.min(0.7, td));
      tmp.lerp(DRY, Math.max(0, Math.min(0.6, (v - 1.6) * 0.5 + (n2 - 0.5) * 0.3)));
      if (v < 0.42) tmp.lerp(SAND, (0.42 - v) / 0.12);
      tmp.lerp(ROCK, Math.max(0, Math.min(0.85, (slope - 0.06) * 6)));
    }
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  map.cornerColor = col;

  // ownership / highlight texture
  const own = new Uint8Array(W * H * 4);
  const ownTex = new THREE.DataTexture(own, W, H, THREE.RGBAFormat);
  ownTex.magFilter = THREE.LinearFilter; ownTex.minFilter = THREE.LinearFilter; ownTex.needsUpdate = true;
  ownTex.flipY = false;

  const uniforms = {
    uOwn: { value: ownTex }, uMapSize: { value: new THREE.Vector2(W, H) },
    uGrid: { value: 0 }, uGhost: { value: new THREE.Vector2() }, uTime: { value: 0 }, uRing: { value: new THREE.Vector4() },
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWPos; uniform sampler2D uOwn; uniform vec2 uMapSize; uniform float uGrid; uniform vec4 uRing; uniform vec2 uGhost;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 p = vWPos.xz;
  float d = vn(p*3.1)*0.5 + vn(p*9.7)*0.3 + vn(p*23.0)*0.2;
  diffuseColor.rgb *= 0.8 + d*0.4;
  float landM = smoothstep(0.25, 0.45, vWPos.y);
  float hue = vn(p*0.33 + 17.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(1.08,1.04,0.8), vec3(0.85,1.0,0.95), hue), landM * 0.6);
  float tuft = smoothstep(0.6, 0.9, vn(p*14.0)) * landM;
  diffuseColor.rgb *= 1.0 - tuft * 0.18;
  vec4 own = texture2D(uOwn, p / uMapSize);
  float land = step(0.05, vWPos.y);
  // unowned land: cooler, desaturated
  float lum = dot(diffuseColor.rgb, vec3(0.3,0.59,0.11));
  vec3 unowned = mix(vec3(lum), diffuseColor.rgb, 0.45) * vec3(0.82,0.86,0.95);
  diffuseColor.rgb = mix(diffuseColor.rgb, unowned, land * (1.0 - own.r) * 0.8);
  // highlighted region
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.25,1.12,0.75), own.g * land);
  if (uRing.w > 0.5) {
    float dd = length(p - uRing.xy);
    float inside = 1.0 - smoothstep(uRing.z - 0.1, uRing.z, dd);
    float edge = smoothstep(uRing.z - 0.5, uRing.z - 0.05, dd) * (1.0 - smoothstep(uRing.z - 0.05, uRing.z + 0.1, dd));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.08, 0.9), inside * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.85, 0.4), edge * 0.85);
  }
  // build grid
  if (uGrid > 0.5) {
    vec2 g = abs(fract(p) - 0.5);
    float line = smoothstep(0.47, 0.5, max(g.x, g.y));
    float near = 1.0 - smoothstep(4.0, 10.0, length(p - uGhost));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0,0.95,0.8), line * 0.3 * land * own.r * near);
  }
}`);
  };

  const group = new THREE.Group();
  const CS = 64;
  for (let cy = 0; cy < H; cy += CS) for (let cx = 0; cx < W; cx += CS) {
    const w = Math.min(CS, W - cx), d = Math.min(CS, H - cy);
    const vw = w + 1, vd = d + 1;
    const pos = new Float32Array(vw * vd * 3), nr = new Float32Array(vw * vd * 3), cl = new Float32Array(vw * vd * 3);
    for (let j = 0; j < vd; j++) for (let i = 0; i < vw; i++) {
      const gi = (cy + j) * CW + (cx + i), k = (j * vw + i) * 3;
      pos[k] = cx + i; pos[k + 1] = h[gi]; pos[k + 2] = cy + j;
      nr[k] = nrm[gi * 3]; nr[k + 1] = nrm[gi * 3 + 1]; nr[k + 2] = nrm[gi * 3 + 2];
      cl[k] = col[gi * 3]; cl[k + 1] = col[gi * 3 + 1]; cl[k + 2] = col[gi * 3 + 2];
    }
    const idx = [];
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const a = j * vw + i, b = a + 1, c = a + vw, e = c + 1;
      // pick diagonal that follows the terrain better
      const ga = (cy + j) * CW + cx + i;
      if (Math.abs(h[ga] - h[ga + CW + 1]) < Math.abs(h[ga + 1] - h[ga + CW])) idx.push(a, c, e, a, e, b);
      else idx.push(a, c, b, b, c, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    g.setIndex(idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    group.add(m);
  }
  // skirt around map edge
  const skirt = [];
  const edge = (x0, y0, x1, y1) => {
    const a = map.cornerH(x0, y0), b = map.cornerH(x1, y1);
    skirt.push(x0, a, y0, x1, b, y1, x0, -6, y0, x1, b, y1, x1, -6, y1, x0, -6, y0);
  };
  for (let x = 0; x < W; x++) { edge(x + 1, 0, x, 0); edge(x, H, x + 1, H); }
  for (let y = 0; y < H; y++) { edge(0, y, 0, y + 1); edge(W, y + 1, W, y); }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(skirt, 3));
  sg.computeVertexNormals();
  group.add(new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: '#6d5a43', roughness: 1, side: THREE.DoubleSide })));
  scene.add(group);
  return { group, mat, uniforms, own, ownTex };
}
