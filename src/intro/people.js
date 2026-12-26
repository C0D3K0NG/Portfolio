// People on the pavements: one draw call, and every step is worked out by the graphics chip.
import * as THREE from 'three';
import { END } from './util.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const GAP = 6.5; // metres of pavement for each person in a lane

// One figure, 1.75 m, facing +z. part: 0 coat, 1 skin, 2 hair, 3 leg, 4 arm, 5 shoe, 6 umbrella, 7 its handle, 8 the shadow underfoot. side: -1 left, 1 right
function shape(n) {
  const list = [];
  const put = (g, part, side = 0) => {
    g.deleteAttribute('uv');
    const c = g.attributes.position.count;
    g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(c * 2).map((_, i) => (i % 2 ? side : part)), 2));
    list.push(g.index ? g : mergeVertices(g));
  };
  const turned = (points) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n);
  put(turned([[0.2, 0.74], [0.2, 0.9], [0.165, 1.08], [0.19, 1.26], [0.2, 1.38], [0.15, 1.46], [0.06, 1.5]]).scale(1.08, 1, 0.72), 0);
  put(turned([[0.045, 1.47], [0.05, 1.53], [0.082, 1.58], [0.094, 1.65], [0.08, 1.71], [0, 1.75]]).translate(0, 0, 0.012), 1);
  put(turned([[0.075, 1.56], [0.1, 1.62], [0.105, 1.69], [0.08, 1.75], [0, 1.775]]).translate(0, 0, -0.016), 2);
  for (const s of [-1, 1]) {
    put(turned([[0.052, 0.07], [0.058, 0.3], [0.066, 0.48], [0.085, 0.8]]).translate(s * 0.095, 0, 0), 3, s);
    put(new THREE.SphereGeometry(1, n, 4).scale(0.052, 0.045, 0.13).translate(s * 0.095, 0.045, 0.05), 5, s);
    put(turned([[0.036, 0.84], [0.045, 1.1], [0.058, 1.3], [0.05, 1.42], [0, 1.44]]).translate(s * 0.245, 0, 0), 4, s);
  }
  const dome = [[0.62, 1.94], [0.52, 2.06], [0.34, 2.16], [0.14, 2.21], [0, 2.225]];
  put(new THREE.LatheGeometry(dome.map(([r, y]) => new THREE.Vector2(r, y)), 8), 6);
  put(new THREE.CylinderGeometry(0.012, 0.012, 1.05, 4).translate(0, 1.72, 0), 7);
  put(new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2), 8);
  return mergeGeometries(list);
}

export function createPeople(low, u, haze) {
  const LANES = [-2, -1, 0, 1], ROWS = low ? 14 : 24, slot = [];
  // Every second row comes first, so smooth mode can leave the rest out
  for (const odd of [0, 1]) for (let r = odd; r < ROWS; r += 2) for (const l of LANES) slot.push(l, r - 3);
  const all = slot.length / 2, spots = new THREE.InstancedBufferAttribute(new Float32Array(slot), 2);
  const crowd = (sides, count) => {
    const g = new THREE.InstancedBufferGeometry().copy(shape(sides));
    g.instanceCount = count;
    g.setAttribute('slot', spots);
    return g;
  };
  const geo = crowd(low ? 5 : 7, all), few = crowd(5, all / 2);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec2 part, slot; uniform float uTime, uWet; varying vec3 vN, vW, vC; varying vec2 vQ; flat varying float vP;
      float r1(float n){ return fract(sin(n*78.233)*43758.5453); }
      vec2 turn(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(p.x*c-p.y*s, p.x*s+p.y*c); }
      void main(){
        // Two lanes on each pavement, one walking each way
        float side = slot.x < -.5 ? -1. : 1., inner = mod(slot.x+4.,2.), way = inner > .5 ? 1. : -1., pace = 1.25+.2*r1(slot.x+9.);
        float flow = way*pace*uTime, id = floor((cameraPosition.z-flow)/${GAP})+slot.y, k = r1(id+slot.x*31.), j = r1(id*1.7+slot.x*13.+4.);
        float z = (id+.15+.7*j)*${GAP}+flow, tall = .92+.14*r1(id*3.1+slot.x);
        vec3 p = position, n = normal; float P = part.x, step_ = (z*way/tall)*4.05+k*6.28; // feet keep to the ground they cover
        float swing = sin(step_)*part.y;
        if(P == 3. || P == 5.){
          // The knee folds as the leg comes forward, then the whole leg turns at the hip
          float fold = max(0.,cos(step_)*part.y)*.95, below = smoothstep(.56,.42,p.y);
          vec2 q = turn(vec2(p.z,p.y-.48),-fold*below); p.z = mix(p.z,q.x,below); p.y = mix(p.y,q.y+.48,below);
          q = turn(vec2(p.z,p.y-.84),swing*.46); p.z = q.x; p.y = q.y+.84;
          n.zy = turn(n.zy,swing*.46);
        } else if(P == 4.){
          float up = step(.5,part.y)*step(.4,uWet); // the right hand holds the umbrella
          float a = mix(-swing*.5, 0., up); vec2 q = turn(vec2(p.z,p.y-1.38),a); p.z = q.x; p.y = q.y+1.38;
          if(up > .5 && p.y < 1.14){ float d = 1.14-p.y; p.y = 1.14+d*.35; p.z += d*.75; p.x -= d*.35; }
        }
        if(P == 6. || P == 7.) p += vec3(.12,0.,.2);
        if(P != 8.) p.y += .022*cos(step_*2.)*step(.5,p.y);
        float here = step(.36,k)*((P == 6. || P == 7.) ? step(.4,uWet)*step(k,.36+.64*(.45+.4*uWet)) : 1.);
        here *= step(abs(z-cameraPosition.z),${END}.);
        p.y *= tall; p.xz *= way; n.xz *= way;
        vec4 w = vec4(p.x+side*(inner > .5 ? 14.6 : 13.55)+(j-.5)*.5, p.y+.03, p.z+z, 1.);
        vP = P; vQ = position.xz*2.; vN = n; vW = w.xyz;
        float c = r1(id*5.3+slot.x*7.);
        vec3 coat = c > .86 ? vec3(.2,.022,.02) : c > .74 ? vec3(.2,.13,.05) : c > .55 ? vec3(.03,.055,.11) : c > .3 ? vec3(.05,.052,.058) : vec3(.13,.12,.11);
        vec3 shade = c > .8 ? vec3(.26,.03,.03) : c > .6 ? vec3(.03,.07,.2) : c > .5 ? vec3(.3,.2,.04) : vec3(.03,.033,.04);
        vC = P == 0. || P == 4. ? coat : P == 1. ? mix(vec3(.2,.1,.06),vec3(.42,.26,.17),r1(id*9.1)) : P == 2. ? vec3(.02,.014,.011) : P == 3. ? mix(vec3(.016,.019,.028),vec3(.05,.045,.04),j) : P == 6. ? shade : vec3(.012);
        gl_Position = here > .5 ? projectionMatrix*viewMatrix*w : vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      varying vec3 vN, vW, vC; varying vec2 vQ; flat varying float vP; uniform float uFlash, uWet;
      ${haze}
      void main(){
        float d = distance(cameraPosition,vW);
        if(vP > 7.5){ float r = dot(vQ,vQ); gl_FragColor = vec4(0.,0.,0.,.55*max(1.-r,0.)*exp(-d*.0062)); return; }
        vec3 V = normalize(cameraPosition-vW), N = normalize(vN)*(gl_FrontFacing ? 1. : -1.);
        // The street lamps, the shop windows behind them and the open sky
        float zl = (fract(vW.z/28.56)-.5)*28.56; vec3 L = vec3(sign(vW.x)*11.-vW.x,7.9-vW.y,-zl); float reach = 1./(1.+dot(L,L)*.012); L = normalize(L);
        vec3 lamp = vec3(1.,.55,.24)*reach, shops = vec3(1.,.72,.45)*max(N.x*sign(vW.x),0.)*.55;
        vec3 c = vC*(lamp*(.4+1.6*max(dot(N,L),0.))+shops+vec3(.1,.17,.2)*(.5+.5*N.y)+uFlash*.8);
        c += lamp*pow(max(dot(N,normalize(L+V)),0.),vP == 6. ? 40. : 14.)*(vP == 6. ? .5*uWet : .05)+vec3(.05,.06,.065)*pow(1.-clamp(dot(N,V),0.,1.),3.);
        gl_FragColor = vec4(haze(c, d, vW.y),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return { mesh, thin(on) { mesh.geometry = on ? few : geo; } };
}
