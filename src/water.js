import * as THREE from 'three';

export function buildWater(map, scene, sunDir) {
  const { W, H, sd } = map;
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const v = Math.max(-16, Math.min(16, sd[i]));
    data[i * 4] = Math.round((v + 16) / 32 * 255);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uSd: { value: null }, uMapSize: { value: new THREE.Vector2(W, H) },
    uSun: { value: sunDir.clone() }, uSunCol: { value: new THREE.Color('#ffe0b0') },
    uSky: { value: new THREE.Color('#a9c6dc') }, uShallow: { value: new THREE.Color('#3aa3a0') },
    uDeep: { value: new THREE.Color('#174a6a') },
  }]);
  uniforms.uSd.value = tex;
  const mat = new THREE.ShaderMaterial({
    uniforms, fog: true, transparent: false,
    vertexShader: `
      varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){
        vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime; uniform sampler2D uSd; uniform vec2 uMapSize; uniform vec3 uSun; uniform vec3 uSunCol;
      uniform vec3 uSky; uniform vec3 uShallow; uniform vec3 uDeep;
      varying vec3 vW;
      #include <fog_pars_fragment>
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float wav(vec2 p){
        float t = uTime;
        return vn(p*1.3 + vec2(t*0.35, t*0.22))*0.5 + vn(p*2.9 - vec2(t*0.3, -t*0.41))*0.3 + vn(p*7.0 + vec2(-t*0.6, t*0.5))*0.2;
      }
      void main(){
        vec2 uv = vW.xz / uMapSize;
        float sd = texture2D(uSd, clamp(uv, 0.0, 1.0)).r * 32.0 - 16.0;
        vec2 outside = max(vec2(0.0), max(-uv, uv - 1.0)) * uMapSize;
        sd -= length(outside) * 0.5;
        float depth = clamp(-sd / 7.0, 0.0, 1.0);
        vec2 p = vW.xz;
        float e = 0.08;
        float h0 = wav(p), hx = wav(p + vec2(e,0.0)), hz = wav(p + vec2(0.0,e));
        vec3 n = normalize(vec3((h0-hx)*1.6, 1.0, (h0-hz)*1.6));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
        vec3 base = mix(uShallow, uDeep, smoothstep(0.0, 1.0, depth));
        base *= 0.85 + 0.25 * max(dot(n, uSun), 0.0);
        vec3 col = mix(base, uSky, 0.15 + fres * 0.55);
        vec3 Hh = normalize(uSun + V);
        float spec = pow(max(dot(n, Hh), 0.0), 180.0) * 2.2 + pow(max(dot(n, Hh), 0.0), 24.0) * 0.12;
        col += uSunCol * spec;
        // shore foam
        float shore = 1.0 - smoothstep(0.0, 0.8, -sd);
        float band = sin((-sd) * 7.0 - uTime * 1.8 + vn(p*2.0)*4.0) * 0.5 + 0.5;
        float foam = shore * (0.55 + 0.45 * band) * smoothstep(0.35, 0.75, vn(p*4.0 + uTime*0.2) * 0.6 + shore*0.6);
        col = mix(col, vec3(0.93,0.95,0.93), clamp(foam * 0.75, 0.0, 0.7));
        // sparkle
        col += vec3(1.0,0.9,0.75) * smoothstep(0.93, 1.0, wav(p*3.0 + 13.0)) * 0.12 * (1.0-depth*0.5);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const geo = new THREE.PlaneGeometry(W * 5, H * 5, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(W / 2, 0, H / 2);
  mesh.renderOrder = -1;
  scene.add(mesh);
  return { mesh, uniforms };
}

export function buildSky(scene) {
  const geo = new THREE.SphereGeometry(4000, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#6f9fd0') }, mid: { value: new THREE.Color('#d7e1e6') }, low: { value: new THREE.Color('#f2d7a8') } },
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;
      void main(){ float y = vP.y; vec3 c = y > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, y)) : mix(low, mid, smoothstep(-0.05, 0.08, y));
      gl_FragColor = vec4(c,1.0);
      #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  scene.add(m);
  return m;
}
