// Shared world shading: drifting cloud shadows and a warm atmospheric grade, injected into standard materials.
export const worldUniforms = { uTime: { value: 0 }, uCloud: { value: 1 } };

export function patchWorld(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uTime = worldUniforms.uTime; sh.uniforms.uCloud = worldUniforms.uCloud;
    if (!sh.vertexShader.includes('varying vec3 vWPos;')) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 wp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wp = instanceMatrix * wp;\n#endif\n vWPos = (modelMatrix * wp).xyz; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;');
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime; uniform float uCloud;
float ch21(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
float cvn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(ch21(i),ch21(i+vec2(1,0)),f.x), mix(ch21(i+vec2(0,1)),ch21(i+vec2(1,1)),f.x), f.y); }
float cloudShade(vec2 p){
  p = p * 0.022 + vec2(uTime * 0.012, uTime * 0.007);
  float n = cvn(p) * 0.55 + cvn(p * 2.3 + 7.1) * 0.3 + cvn(p * 5.1 - 3.3) * 0.15;
  return 1.0 - smoothstep(0.52, 0.72, n) * 0.32 * uCloud;
}`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
gl_FragColor.rgb *= cloudShade(vWPos.xz);`);
  };
  mat.customProgramCacheKey = () => 'world-' + (mat.userData.key || mat.type);
  return mat;
}
