// The thread of light: twisted strands with loose fibres, spun in the vertex shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from './util.js';

export function createThread(low) {
  const rnd = seeded(5);
  const rows = low ? 70 : 150;
  const strands = [];
  const strand = (sides, orbit, phase, thick, loose) => {
    const g = new THREE.CylinderGeometry(1, 1, 1, sides, rows, true);
    const s = new Float32Array(g.attributes.position.count * 4);
    for (let i = 0; i < s.length; i += 4) s.set([orbit, phase, thick, loose], i);
    g.setAttribute('strand', new THREE.BufferAttribute(s, 4));
    strands.push(g);
  };
  for (let i = 0; i < 3; i++) strand(low ? 6 : 9, 0.5, (i / 3) * Math.PI * 2, 0.52, 0);
  for (let i = 0; i < (low ? 5 : 14); i++) strand(3, 0.95 + rnd() * 0.5, rnd() * 6.28, 0.05 + rnd() * 0.05, 0.4 + rnd());

  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uWhip: { value: 0 }, uSag: { value: 0 }, uHum: { value: 0 }, uFade: { value: 1 } },
    vertexShader: `
      attribute vec4 strand; varying float vLoose, vFace, vY, vLen; uniform float uTime, uWhip, uSag, uHum;
      void main(){
        float len = length(modelMatrix[1].xyz), rad = length(modelMatrix[0].xyz);
        float y = position.y+.5;
        // Spin about once every ten widths, never tighter than the mesh can show
        float turns = min(len/(rad*11.), ${(rows / 9).toFixed(1)});
        float wild = sin(y*turns*1.7+strand.y*5.)*strand.w;
        float a = strand.y + y*turns*6.2832*(1.-.25*strand.w) + wild*.6;
        vec2 c = vec2(cos(a),sin(a))*(strand.x+wild*.35);
        vec3 p = vec3(c+position.xz*strand.z, position.y).xzy;
        // Fired slack straightens as the line pulls tight
        p.x += sin(y*13.-uTime*30.)*uWhip*y*(1.-y)*26.;
        p.z += cos(y*10.-uTime*24.)*uWhip*y*(1.-y)*18.;
        vec4 wp = modelMatrix*vec4(p,1.);
        float belly = 4.*y*(1.-y);
        wp.y -= uSag*belly;                                   // slack hangs in a curve
        wp.x += uHum*belly*sin(uTime*46.)*.5;                 // a taut line sings when it catches
        vec4 v = viewMatrix*wp;
        vec3 n = normalize(mat3(modelViewMatrix)*vec3(position.x,0.,position.z)+vec3(0.,0.,1e-6));
        vFace = max(0.,dot(n,normalize(-v.xyz)));
        vLoose = step(.01,strand.w); vY = y; vLen = len;
        gl_Position = projectionMatrix*v;
      }`,
    fragmentShader: `
      varying float vLoose, vFace, vY, vLen; uniform float uTime, uFade;
      float h(float p){ return fract(sin(p*127.1)*43758.5453); }
      void main(){
        float grain = .75+.5*h(floor(vY*vLen*900.));
        float pulse = 1.+.9*pow(max(0.,.5+.5*sin(vY*vLen*1.3-uTime*9.)),12.);
        vec3 deep = vec3(.13,.16,.21), hot = vec3(.78,.86,.98);
        vec3 c = mix(deep,hot,pow(max(0.,vFace),1.6))*grain*pulse;
        c = mix(c, vec3(.42,.47,.55)*grain, vLoose);
        // A spent thread burns away from the loose end
        if(uFade < .999 && h(floor(vY*vLen*60.)+floor(vFace*4.)) > uFade*1.6-vY*.6) discard;
        gl_FragColor = vec4(c*mix(.5,1.,uFade),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(mergeGeometries(strands), material);
  mesh.frustumCulled = false;
  return mesh;
}
