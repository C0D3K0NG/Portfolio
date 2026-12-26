// Real-looking timber without a single picture file: rings, pores, a varnish that wears unevenly, and what it mirrors.
import * as THREE from 'three';
import { seeded } from './util.js';

const N = 256, r1 = seeded(5), dots = Float32Array.from({ length: N * N }, r1), grid = new Uint8Array(N * N * 4);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const i = y * N + x;
  grid[i * 4] = dots[i] * 255;
  grid[i * 4 + 1] = dots[((y + 17) % N) * N + ((x + 37) % N)] * 255;
}
const noise = new THREE.DataTexture(grid, N, N);
noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
noise.minFilter = noise.magFilter = THREE.LinearFilter;
noise.needsUpdate = true;

// along: the axis the grain runs (0 x, 1 y, 2 z). plank: width of the boards in metres, 0 for one solid piece. mirror: from createMirror, for a polished top at that height
export function wood({ color, dark, along = 0, plank = 0, gloss = 0.35, mirror = null, height = 0 }) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1 });
  const inks = { uDark: { value: new THREE.Color(dark) }, uNoise: { value: noise } };
  m.customProgramCacheKey = () => `wood ${along} ${plank} ${gloss} ${!!mirror} ${height}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, inks, mirror?.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt, vWood;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 atW = vec4(transformed,1.);\n#ifdef USE_INSTANCING\natW = instanceMatrix*atW;\n#endif\nvAt = (modelMatrix*atW).xyz; vWood = vAt;');
    const swap = ['p.xyz', 'p.yxz', 'p.zyx'][along];
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAt, vWood; uniform vec3 uDark;
      ${mirror ? 'uniform sampler2D uMirror; uniform mat4 uMirrorTo; uniform float uMirrorOn;' : ''}
      float wh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      uniform sampler2D uNoise; // two neighbouring slices sit in red and green, so one look-up is a whole 3D noise
      float wn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); vec2 v=texture2D(uNoise,(i.xy+vec2(37.,17.)*i.z+f.xy+.5)/256.).rg; return mix(v.x,v.y,f.z); }`)
      .replace('#include <color_fragment>', `
        vec3 p = vWood; p = ${swap}; // the grain now runs along x
        float gap = 0., tint = .5;
        ${plank ? `
        float row = floor(p.z/${plank.toFixed(3)}), shift = wh(vec3(row,3.,1.))*1.7, seat = floor((p.x+shift)/1.7);
        vec2 edge = vec2(abs(fract((p.x+shift)/1.7)-.5)*1.7, abs(fract(p.z/${plank.toFixed(3)})-.5)*${plank.toFixed(3)});
        gap = max(smoothstep(.0035,.0008,.85-edge.x),smoothstep(.0035,.0008,${(plank / 2).toFixed(4)}-edge.y));
        tint = wh(vec3(row,seat,7.)); p += vec3(seat*3.7,row*1.9,tint*5.);` : ''}
        float sway = wn(p*vec3(.8,2.6,2.6))*.9+wn(p*vec3(2.2,8.,8.))*.22;
        float ring = fract((length(p.yz*vec2(1.,1.)+vec2(.31,.17))+sway*.2)*12.);
        ring = smoothstep(0.,.75,ring)*smoothstep(1.,.88,ring);
        float fibre = wn(p*vec3(9.,260.,260.)), pore = smoothstep(.7,.86,wn(p*vec3(26.,420.,420.)));
        diffuseColor.rgb = mix(uDark,diffuseColor.rgb,clamp(ring*.5+fibre*.32+wn(p*vec3(1.2,30.,30.))*.28,0.,1.))*(.75+.5*tint);
        diffuseColor.rgb *= (1.-.45*pore)*(1.-.85*gap);
        // Varnish: smooth where it still lies thick, dull where years of use have rubbed it off
        float worn = smoothstep(.35,.8,wn(p*vec3(1.6,4.,4.)+9.)*.7+wn(p*vec3(6.,14.,14.))*.3);
        float rub = clamp(${gloss.toFixed(2)}+.3*worn+.22*pore+.14*(1.-ring)*fibre+.4*gap,0.,1.), high = ring*.35+fibre*.25-pore*.8-gap*3.;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rub;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float near = 1.-smoothstep(.0012,.004,length(fwidth(vWood))); float hg = high*.00022*near; vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
          vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
          normal = normalize(max(abs(det),1e-9)*normal-sign(det)*(dFdx(hg)*r1+dFdy(hg)*r2)); }`)
      .replace('#include <opaque_fragment>', `${mirror ? `
        if(uMirrorOn > .5 && abs(vAt.y-${height.toFixed(4)}) < .004){
          vec4 at = uMirrorTo*vec4(vAt,1.); vec2 uv = at.xy/at.w, spread = vec2(.0045,.011)*(rub*1.6)+vec2(high*.0006);
          vec3 seen = vec3(0.);
          for(int i=0;i<6;i++){ float k = float(i), a = k*2.39996; seen += min(texture2D(uMirror,uv+vec2(cos(a),sin(a))*sqrt((k+.5)/6.)*spread).rgb,vec3(4.)); }
          float graze = 1.-saturate(normalize(cameraPosition-vAt).y), g2 = graze*graze;
          outgoingLight += seen/6.*(.05+.62*g2*g2*graze)*(1.-.75*smoothstep(.3,.95,rub))*(1.-gap);
        }` : ''}
        #include <opaque_fragment>`);
  };
  return m;
}
