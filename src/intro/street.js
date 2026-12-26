// Things that stand in the street: lamp posts, fire escapes, air conditioners, and steam rising from the gratings.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mark } from './roofs.js';
import { seeded } from './util.js';

const GAP = 28.56; // the road paints its pools of light this far apart

// Posts follow the camera down an endless street, so one draw call is enough for any length of it
export function createLamps(low, u, haze) {
  const part = (g, k) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); return g; };
  const box = (k, x, y, z, w, h, d) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), k);
  const pole = (r0, r1, h, x, y) => part(new THREE.CylinderGeometry(r0, r1, h, 6).translate(x, y, 0), 0);
  const list = [pole(0.07, 0.12, 8.2, 0, 4.1), pole(0.2, 0.26, 0.9, 0, 0.45), box(0, -0.95, 8.15, 0, 2, 0.1, 0.1), box(0, -1.75, 8.1, 0, 0.95, 0.16, 0.42), box(1, -1.75, 7.9, 0, 0.86, 0.3, 0.5)];
  if (low) { const g = new THREE.PlaneGeometry(2, 2).toNonIndexed(); g.deleteAttribute('uv'); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(6).fill(2), 1)); list.push(g); } // phones have no glow pass, so the halo is drawn
  const rows = low ? 15 : 21, slot = [], geo = new THREE.InstancedBufferGeometry().copy(mergeGeometries(list));
  for (let i = 0; i < rows; i++) slot.push(1, i - 2, -1, i - 2);
  geo.instanceCount = slot.length / 2;
  geo.setAttribute('slot', new THREE.InstancedBufferAttribute(new Float32Array(slot), 2));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, side: low ? THREE.DoubleSide : THREE.FrontSide,
    ...(low && { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }),
    vertexShader: `
      attribute float part; attribute vec2 slot; varying vec3 vN, vW; varying vec2 vQ; flat varying float vP;
      void main(){
        vP = part; vQ = position.xy;
        float s = slot.x, z = (floor(cameraPosition.z/${GAP})+slot.y+.5)*${GAP};
        vec3 p = vec3(position.x*s, position.y, position.z*s);
        vN = vec3(normal.x*s, normal.y, normal.z*s);
        vec4 w = vec4(p.x+s*12.75, p.y, p.z+z, 1.);
        if(part > 1.5){
          vec3 c = vec3(s*11.,8.,z), v = normalize(cameraPosition-c), x = normalize(cross(vec3(0.,1.,0.),v));
          w.xyz = c+v*.4+(x*position.x+cross(v,x)*position.y)*1.7;
        }
        vW = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      varying vec3 vN, vW; varying vec2 vQ; flat varying float vP; uniform float uFlash; uniform vec3 uBounce;
      ${haze}
      void main(){
        if(vP > 1.5){ float f = max(1.-length(vQ),0.); gl_FragColor = vec4(vec3(1.,.55,.24)*f*f*f*.75*exp(-distance(cameraPosition,vW)*.0062),0.); }
        else {
          vec3 c = vP > .5 ? vec3(3.1,1.85,.85) : (vec3(.03,.034,.036)+uBounce*.6+uFlash*.1)*(.6+.4*vN.y)+vec3(.12,.06,.025)*smoothstep(8.6,5.,vW.y)*(.5+.5*abs(vN.x));
          gl_FragColor = vec4(haze(c, distance(cameraPosition,vW), vW.y),1.);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

// Small things fixed to the walls, set on the same grid as the painted windows. path: points he and the camera pass, to be left clear.
export function createFittings(low, blocks, path, material) {
  const rnd = seeded(319), out = [], put = (x, y, z, w, h, d) => out.push({ x, y: y - h / 2, z, w, h, d, plain: true });
  const clear = (x, y, z, r) => path.every((p) => Math.abs(p.z - z) > r + 6 || Math.hypot(p.x - x, p.y - y, p.z - z) > r);
  for (const b of blocks) {
    const kind = (b.seed * 23) % 1, brick = kind > 0.84;
    if (!(kind <= 0.32 || brick)) continue; // glass, stone and band buildings stay smooth
    const s = Math.sign(b.x), face = b.x - (s * b.w) / 2, wide = 1.7 + ((b.seed * 7) % 1), across = Math.floor(b.d / wide), z0 = b.z - b.d / 2;
    const steps = brick && across > 6 ? 2 + Math.floor(rnd() * (across - 5)) : -9;
    for (let j = 3; j < Math.min(26, b.h / 3.4 - 2); j++) {
      const sill = (j + (brick ? 0.2 : 0.22)) * 3.4;
      if (steps > 0 && j < 21) {
        // An iron landing two windows wide, its rail, and a ladder down to the next
        const z = z0 + (steps + 1) * wide, l = wide * 2 - 0.2, x = face - s * 0.55, y = sill - 0.28;
        if (clear(x, y, z, 4.2)) {
          put(x, y, z, 1.1, 0.1, l);
          put(face - s * 1.06, y + 0.95, z, 0.08, 0.08, l);
          put(face - s * 1.06, y + 0.5, z, 0.05, 0.05, l);
          for (const e of [-1, 0, 1]) put(face - s * 1.06, y + 0.48, z + (e * (l - 0.08)) / 2, 0.08, 0.95, 0.08);
          const at = z + (j % 2 ? 1 : -1) * l * 0.28;
          for (const e of [-0.24, 0.24]) put(face - s * 0.75, y - 1.7, at + e, 0.06, 3.4, 0.06);
        }
      }
      for (let i = 0; i < across; i++) {
        if (rnd() > (low ? 0.05 : 0.085) || (steps > 0 && i >= steps - 1 && i <= steps + 2)) continue;
        const z = z0 + (i + 0.5) * wide;
        if (clear(face, sill, z, 2.4)) put(face - s * 0.24, sill + 0.26, z, 0.5, 0.52, 0.78);
      }
    }
  }
  const geo = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4(), mesh = new THREE.InstancedMesh(geo, material, out.length);
  out.forEach((b, i) => mesh.setMatrixAt(i, m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y + b.h / 2, b.z)));
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(out.map((b) => mark(b))), 1));
  mesh.frustumCulled = false;
  return mesh;
}

// Steam: a few gratings, each with a column of soft puffs that rise, widen and drift off in the wind
export function createSteam(low, u, haze) {
  const VENTS = low ? 7 : 12, PUFFS = low ? 5 : 8, geo = new THREE.InstancedBufferGeometry(), seed = [];
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  for (let v = 0; v < VENTS; v++) for (let p = 0; p < PUFFS; p++) seed.push(v, p / PUFFS);
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 2));
  geo.instanceCount = seed.length / 2;
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec2 seed; uniform float uTime; varying vec2 vQ; varying vec3 vW; varying float vA; flat varying float vS;
      float r1(float n){ return fract(sin(n*91.7)*43758.5453); }
      void main(){
        float n = floor(cameraPosition.z/41.)+seed.x-1., k = r1(n), age = fract(uTime*.085+seed.y+k), rise = age*(2.-age);
        vS = seed.y*37.+n*5.;
        vec3 c = vec3((k > .5 ? 1. : -1.)*(9.+4.6*r1(n+3.)), .3+15.*rise, (n+.2+.6*r1(n+7.))*41.);
        c.xz += vec2(2.6,1.4)*rise*rise*(.6+k)+vec2(sin(vS+uTime*.5),cos(vS*1.7+uTime*.4))*.5*rise;
        float size = 1.+5.2*age, a = vS+uTime*.12*(k-.5);
        vec3 v = normalize(cameraPosition-c), x = normalize(cross(vec3(0.,1.,0.),v)), y = cross(v,x);
        vec2 q = mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
        vQ = position.xy; vW = c+(x*q.x+y*q.y)*size;
        vA = smoothstep(0.,.12,age)*pow(1.-age,1.6)*smoothstep(3.,14.,distance(cameraPosition,c));
        gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.);
      }`,
    fragmentShader: `
      varying vec2 vQ; varying vec3 vW; varying float vA; flat varying float vS; uniform float uFlash, uTime;
      ${haze}
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float r = dot(vQ,vQ); if(r > 1.) discard;
        vec2 p = vQ*1.7+vS;
        float a = (1.-r)*smoothstep(.2,.68,n(p)*.65+n(p*2.3-uTime*.15)*.35)*vA*.95;
        // Lit from below by the lamps and the traffic
        vec3 c = mix(vec3(.62,.35,.17), vec3(.13,.17,.19), smoothstep(1.,17.,vW.y))+uFlash*vec3(.3,.36,.45);
        gl_FragColor = vec4(haze(c, distance(cameraPosition,vW), vW.y)*a, a*.8);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 14;
  return mesh;
}

// The light under each lamp, made visible by the rain falling through it
export function createBeams(u, haze) {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.CylinderGeometry(0.42, 3.3, 7.6, 28, 1, true).translate(0, 3.95, 0)), slot = [];
  for (let i = 0; i < 13; i++) slot.push(1, i - 1, -1, i - 1);
  geo.instanceCount = slot.length / 2;
  geo.setAttribute('slot', new THREE.InstancedBufferAttribute(new Float32Array(slot), 2));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec2 slot; varying vec3 vN, vW, vQ;
      void main(){
        vQ = position; vN = normal;
        vec3 p = position+vec3(slot.x*11., 0., (floor(cameraPosition.z/${GAP})+slot.y+.5)*${GAP});
        vW = p; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 vN, vW, vQ; uniform float uFlash, uTime, uWet;
      ${haze}
      float h(float x){ return fract(sin(x*91.7)*43758.5453); }
      void main(){
        vec3 V = cameraPosition-vW; float d = length(V), face = abs(dot(normalize(vN),V/d));
        float down = clamp(vQ.y/7.7,0.,1.);
        // Rain: short bright strokes, each lane falling at its own pace
        float a = atan(vQ.x,vQ.z)*14., lane = floor(a), y = vQ.y*.55+uTime*(4.+2.*h(lane+3.))+h(lane)*9.;
        float drop = smoothstep(.5,.1,abs(fract(a)-.5))*smoothstep(.75,1.,fract(y))*step(.45,h(floor(y)+lane*7.))*smoothstep(60.,20.,d);
        float k = pow(face,1.7)*(.12+.88*down*down)*smoothstep(0.,.12,down)*(.3+.7*min(uWet,1.)+drop*uWet*1.5);
        gl_FragColor = vec4(vec3(1.,.58,.27)*k*.17*exp(-d*.0075)*smoothstep(3.,9.,d),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  return mesh;
}
