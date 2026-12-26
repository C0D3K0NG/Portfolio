// Traffic with real height. The road draws each car's shadow and the light it throws; this puts the car itself on top.
// Both ask CAR where the traffic is, so they always agree. Everything moves in the shader: no work per car for the processor.
import * as THREE from 'three';
import { END } from './util.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const CAR = `
  float carH(float p){ return fract(sin(p*91.7)*43758.5453); }
  // How far along its lane the traffic has moved. The lane by the kerb is parked
  float carFlow(float lane, float t){ return (abs(lane+.5)<3. ? sign(lane+.5)*t*(.7+.3*carH(lane)) : 0.)+carH(lane)*9.+.28; }
  #ifdef LIGHT
  float carOn(float n, float lane){ return step(abs(lane+.5)<3. ? .76 : .6,carH(n+lane*7.)); }
  #else
  float carOn(float n, float lane){ return step(abs(lane+.5)<3. ? .45 : .35,carH(n+lane*7.)); }
  #endif
  // 0 car, 1 taxi, 2 van, 3 small car, 4 big car, 5 truck, 6 motorbike. No trucks among the parked ones
  float carKind(float n, float lane){
    float k = carH(n*5.+lane*3.);
    return k>.87 ? 6. : k>.76 ? (abs(lane+.5)<3. ? 5. : 2.) : k>.69 ? 2. : k>.54 ? 1. : k>.38 ? 4. : k>.22 ? 3. : 0.;
  }
  // Half its width and half its length, in metres
  vec2 carSize(float kind){ return kind>5.5 ? vec2(.32,1.05) : kind>4.5 ? vec2(1.12,4.2) : kind>3.5 ? vec2(.98,2.42) : kind>2.5 ? vec2(.83,1.8) : vec2(.92,2.2); }
  vec3 carPaint(float n, float lane){
    float k = carH(n*3.+lane), kind = carKind(n,lane);
    if(kind>.5&&kind<1.5) return vec3(.34,.19,.025);
    if(kind>1.5&&kind<2.5) return vec3(.15,.155,.16);
    if(kind>4.5&&kind<5.5) return k>.6 ? vec3(.16,.025,.02) : k>.3 ? vec3(.025,.06,.14) : vec3(.16,.165,.17);
    if(kind>5.5) return k>.6 ? vec3(.2,.02,.02) : k>.35 ? vec3(.02,.05,.16) : vec3(.02);
    if(kind>2.5&&kind<3.5) return k>.7 ? vec3(.2,.05,.03) : k>.4 ? vec3(.04,.12,.13) : vec3(.17,.165,.15);
    return k>.86 ? vec3(.13,.02,.02) : k>.7 ? vec3(.025,.05,.11) : k>.45 ? vec3(.12,.125,.13) : vec3(.035,.036,.042);
  }`;

// One car, nose toward +z. part: 0 paint, 1 glass, 2 black, 3 headlamp, 4 tail lamp, 5 taxi sign
function plainShape() {
  const pos = [], part = [];
  const quad = (p, a, b, c, d) => { for (const v of [a, b, c, a, c, d]) pos.push(...v), part.push(p); };
  // Slices from tail to nose: how far along, half width, height of the bonnet line, and of the cabin with its half width
  const slices = [[-2.2, 0.8, 0.82], [-2.05, 0.9, 0.92], [-1.45, 0.92, 0.95], [1.0, 0.92, 0.92], [1.95, 0.88, 0.74], [2.2, 0.74, 0.6]];
  for (let i = 0; i < slices.length - 1; i++) {
    const [z, w, h] = slices[i], [Z, W, H] = slices[i + 1], sill = 0.28, e = 0.1;
    for (const s of [1, -1]) {
      const f = (a, b, c, d) => (s > 0 ? quad(0, d, c, b, a) : quad(0, a, b, c, d));
      f([s * w * 0.94, sill, z], [s * W * 0.94, sill, Z], [s * W, H - 0.24, Z], [s * w, h - 0.24, z]);
      f([s * w, h - 0.24, z], [s * W, H - 0.24, Z], [s * (W - e), H, Z], [s * (w - e), h, z]);
    }
    quad(0, [-(W - 0.1), H, Z], [W - 0.1, H, Z], [w - 0.1, h, z], [-(w - 0.1), h, z]);
  }
  for (const [i, s] of [[0, -1], [slices.length - 1, 1]]) {
    const [z, w, h] = slices[i], P = [[-w * 0.94, 0.28, z], [w * 0.94, 0.28, z], [w - 0.1, h, z], [-(w - 0.1), h, z]];
    quad(0, ...(s > 0 ? P : P.reverse()));
  }
  // Cabin: sloping glass all round under a painted roof
  const lo = [[-0.8, 0.9, -1.75], [0.8, 0.9, -1.75], [0.8, 0.9, 1.05], [-0.8, 0.9, 1.05]], hi = [[-0.62, 1.42, -1.1], [0.62, 1.42, -1.1], [0.62, 1.42, 0.3], [-0.62, 1.42, 0.3]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(1, lo[j], lo[i], hi[i], hi[j]); }
  quad(0, hi[3], hi[2], hi[1], hi[0]);
  const box = (p, x, y, z, w, h, d) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed().attributes.position.array;
    pos.push(...g); for (let i = 0; i < g.length / 3; i++) part.push(p);
  };
  for (const x of [-0.8, 0.8]) for (const z of [-1.35, 1.35]) box(2, x, 0.32, z, 0.26, 0.62, 0.62);
  for (const x of [-0.6, 0.6]) { box(3, x, 0.55, 2.16, 0.34, 0.16, 0.12); box(4, x, 0.68, -2.18, 0.4, 0.16, 0.08); }
  box(5, 0, 1.53, -0.4, 0.62, 0.2, 0.24);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  g.computeVertexNormals();
  return g;
}

// The same car up close: rounded shoulders, a curved roof, arched wheels
function fineShape() {
  const pos = [], part = [];
  const tri = (p, ...v) => { for (const q of v) pos.push(...q), part.push(p); };
  // Skins a row of half outlines (sill up to the middle line), and their mirror image. kind(i, j) names each patch
  const skin = (rows, kind) => {
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[i].length - 1; j++) for (const s of [1, -1]) {
      const m = ([x, y, z]) => [x * s, y, z], a = m(rows[i][j]), b = m(rows[i + 1][j]), c = m(rows[i + 1][j + 1]), d = m(rows[i][j + 1]), p = kind(i, j);
      if (s > 0) tri(p, a, c, b, a, d, c); else tri(p, a, b, c, a, c, d);
    }
  };
  const smooth = (list, z) => { let i = 1; while (i < list.length - 1 && list[i][0] < z) i++; const [a, b] = [list[i - 1], list[i]], k = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0]))), e = k * k * (3 - 2 * k); return a.map((v, n) => v + (b[n] - v) * (n ? e : k)); };
  const line = [[-2.24, 0.7, 0.76], [-2.0, 0.89, 0.93], [-1.3, 0.92, 0.96], [0.9, 0.92, 0.93], [1.9, 0.87, 0.77], [2.24, 0.68, 0.6]], body = [];
  for (const z of [-2.24, -2.18, -2.02, -1.75, -1.35, -0.95, 0, 0.95, 1.35, 1.75, 2.0, 2.16, 2.24]) {
    const [, w, h] = smooth(line, z), wheel = Math.max(0, 1 - ((Math.abs(z) - 1.35) / 0.42) ** 2), sill = 0.26 + 0.36 * Math.sqrt(wheel);
    body.push([[w * 0.93, sill, z], [w, Math.max(sill + 0.02, 0.5), z], [w * 0.995, h - 0.2, z], [w * 0.96, h - 0.08, z], [w * 0.86, h - 0.015, z], [w * 0.45, h + 0.015, z], [0, h + 0.02, z]]);
  }
  for (const end of [body[0], body[body.length - 1]]) { const z = end[0][2], c = [0, 0.4, z], s = Math.sign(z); for (let j = 0; j < end.length - 1; j++) for (const k of [1, -1]) { const a = [end[j][0] * k, end[j][1], z], b = [end[j + 1][0] * k, end[j + 1][1], z]; if (s * k > 0) tri(0, c, a, b); else tri(0, c, b, a); } }
  skin(body, () => 0);
  // Cabin: glass below, paint from the edge of the roof inward
  const cab = [[-1.78, 0.8, 0.9, 0], [-1.5, 0.79, 1.12, 0], [-1.12, 0.77, 1.35, 0.6], [-0.6, 0.76, 1.44, 1], [-0.1, 0.76, 1.45, 1], [0.32, 0.77, 1.38, 0.8], [0.72, 0.79, 1.14, 0], [1.08, 0.8, 0.9, 0]].map(([z, w, h]) => {
    const r = w - 0.17 * ((h - 0.9) / 0.55);
    return [[w, 0.88, z], [(w + r) / 2 + 0.02, 0.89 + (h - 0.9) * 0.5, z], [r, 0.9 + (h - 0.9) * 0.9, z], [r * 0.86, h, z], [r * 0.4, h + 0.02, z], [0, h + 0.025, z]];
  });
  skin(cab, (i, j) => (i > 1 && i < 5 && j > 1 ? 0 : 1));
  const solid = (p, g) => { const a = g.toNonIndexed().attributes.position.array; for (let i = 0; i < a.length; i++) pos.push(a[i]); for (let i = 0; i < a.length / 3; i++) part.push(p); };
  const box = (p, x, y, z, w, h, d) => solid(p, new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  for (const x of [-0.79, 0.79]) for (const z of [-1.35, 1.35]) solid(2, new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14).rotateZ(Math.PI / 2).translate(x, 0.33, z));
  box(2, 0, 0.36, 0, 1.5, 0.16, 4.1);
  for (const x of [-0.93, 0.93]) box(0, x, 0.98, 0.72, 0.16, 0.12, 0.1);
  for (const x of [-0.56, 0.56]) { box(3, x, 0.55, 2.19, 0.3, 0.13, 0.14); box(4, x, 0.7, -2.2, 0.36, 0.13, 0.1); }
  box(5, 0, 1.56, -0.3, 0.62, 0.2, 0.24);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  return mergeVertices(toCreasedNormals(g, 0.75), 1e-3);
}

// Parts with the box, tube and ball they are made of. More parts: 6 the load space, 7 the rider's clothes
function kit() {
  const list = [], put = (p, g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(p), 1)); list.push(g); };
  const box = (p, x, y, z, w, h, d, tilt = 0) => put(p, new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z));
  const wheel = (x, y, z, r, w, n) => put(2, new THREE.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2).translate(x, y, z));
  const ball = (p, x, y, z, w, h, d, tilt = 0, n = 8) => put(p, new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7)).scale(w, h, d).rotateX(tilt).translate(x, y, z));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const limb = (p, from, to, r0, r1, n = 5) => {
    a.fromArray(from); b.fromArray(to).sub(a);
    const l = b.length();
    put(p, new THREE.CylinderGeometry(r1, r0, l, n, 1, true).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, b.normalize())).translate(a.x, a.y, a.z));
  };
  return { box, wheel, ball, limb, done: () => mergeVertices(mergeGeometries(list), 1e-4) };
}
function truckShape(n) {
  const { box, wheel, done } = kit();
  box(6, 0, 2.15, -1.1, 2.3, 2.5, 6.1); // the box
  box(2, 0, 0.8, -0.4, 1.0, 0.3, 7.4);
  box(0, 0, 1.2, 3.15, 2.16, 1.25, 1.95); // cab, windscreen and roof
  box(1, 0, 2.2, 3.0, 2.04, 0.9, 1.55, -0.1);
  box(0, 0, 2.72, 2.85, 2.06, 0.16, 1.4);
  box(0, 0, 2.98, 2.6, 1.9, 0.42, 0.9, 0.35); // wind deflector
  box(2, 0, 0.62, 4.14, 2.2, 0.36, 0.16);
  box(2, 0, 1.12, 4.13, 1.3, 0.42, 0.06);
  box(2, 0, 0.6, -4.12, 2.1, 0.16, 0.1);
  for (const s of [-1, 1]) {
    wheel(s * 0.98, 0.48, 3.0, 0.48, 0.3, n); wheel(s * 0.92, 0.48, -1.9, 0.48, 0.46, n); wheel(s * 0.92, 0.48, -3.0, 0.48, 0.46, n);
    box(3, s * 0.82, 0.92, 4.15, 0.34, 0.2, 0.08); box(4, s * 0.88, 0.86, -4.16, 0.3, 0.16, 0.06);
    box(5, s * 0.7, 3.24, 2.75, 0.14, 0.07, 0.07); // marker lamps on the roof
    box(2, s * 1.22, 2.1, 3.75, 0.1, 0.5, 0.22);
    box(4, s * 1.16, 1.02, -1.1, 0.03, 0.06, 0.16);
  }
  return done();
}
function bikeShape(n) {
  const { box, wheel, ball, limb, done } = kit();
  for (const z of [-0.7, 0.72]) wheel(0, 0.32, z, 0.32, 0.13, n * 2);
  ball(0, 0, 0.82, 0.2, 0.17, 0.17, 0.34, 0.12, n); // tank
  ball(0, 0, 0.78, 0.58, 0.16, 0.24, 0.2, -0.3, n); // fairing
  ball(2, 0, 0.5, 0.04, 0.17, 0.22, 0.34, 0, n); // engine
  ball(2, 0, 0.8, -0.32, 0.14, 0.07, 0.36, 0.1, n); // seat
  ball(0, 0, 0.86, -0.72, 0.1, 0.07, 0.2, 0.3, n);
  limb(2, [0, 0.32, -0.7], [0, 0.5, 0], 0.05, 0.06); limb(2, [0.16, 0.36, -0.62], [0.14, 0.4, 0.1], 0.06, 0.04);
  for (const s of [-1, 1]) {
    limb(2, [s * 0.09, 0.32, 0.74], [s * 0.1, 0.92, 0.46], 0.03, 0.03);
    limb(7, [s * 0.12, 0.86, -0.26], [s * 0.2, 0.76, 0.16], 0.1, 0.07, n); limb(7, [s * 0.2, 0.76, 0.16], [s * 0.18, 0.38, -0.12], 0.07, 0.05, n); // legs
    limb(7, [s * 0.19, 1.34, 0.06], [s * 0.3, 1.1, 0.24], 0.06, 0.05, n); limb(7, [s * 0.3, 1.1, 0.24], [s * 0.28, 0.98, 0.5], 0.05, 0.04, n); // arms
    ball(2, s * 0.11, 0.38, -0.04, 0.05, 0.05, 0.13, 0, n);
  }
  box(2, 0, 0.98, 0.48, 0.66, 0.035, 0.035);
  ball(7, 0, 1.12, -0.12, 0.2, 0.36, 0.15, 0.42, n); // his back, leaning into it
  ball(8, 0, 1.56, 0.14, 0.13, 0.15, 0.15, 0, n + 2); // helmet and visor
  ball(9, 0, 1.56, 0.19, 0.115, 0.07, 0.125, 0, n);
  box(3, 0, 0.82, 0.76, 0.17, 0.13, 0.06); box(4, 0, 0.84, -0.92, 0.16, 0.06, 0.05);
  return done();
}

export function createCars(low, u, haze) {
  const LANES = [-4, -3, -2, -1, 0, 1, 2, 3], DEEP = low ? 13 : 20, BEHIND = 4, NEAR = low ? 0 : 10, slot = [];
  // Nearest first, so what is hidden behind costs nothing
  for (let i = 0; i < DEEP; i++) for (const l of LANES) slot.push(l, i - BEHIND);
  const crowd = (shape, from) => {
    const geo = new THREE.InstancedBufferGeometry().copy(shape), part = slot.slice(from * LANES.length * 2);
    geo.instanceCount = part.length / 2;
    geo.setAttribute('slot', new THREE.InstancedBufferAttribute(new Float32Array(part), 2));
    return geo;
  };
  const plain = plainShape(), every = crowd(plain, 0), far = NEAR ? crowd(plain, NEAR) : every;
  // SHAPE: 0 the cars and vans, 5 trucks, 6 motorbikes. Each mesh is handed every space in the road and draws only its own kind
  const make = (defines) => new THREE.ShaderMaterial({
    uniforms: u, defines,
    vertexShader: `
      attribute float part; attribute vec2 slot; uniform float uTime; flat varying float vP; flat varying vec3 vC; varying vec3 vN, vW; flat varying float vGo;
      ${CAR}
      void main(){
        float lane = slot.x, flow = carFlow(lane,uTime), n = floor(cameraPosition.z/16.+flow)+slot.y;
        float kind = carKind(n,lane), way = -sign(lane+.5), van = step(1.5,kind);
        #if SHAPE == 0
        float mine = step(kind,4.5);
        #else
        float mine = step(abs(kind-float(SHAPE)),.5);
        #endif
        vP = part; vC = carPaint(n,lane);
        float tone = carH(n*7.+lane*2.);
        if(part>5.5){ // the load, the rider's jacket and helmet: painted like the rest, in colours of their own
          vP = part>8.5 ? 1. : 0.;
          if(part<6.5) vC = tone>.7 ? vec3(.17,.1,.03) : tone>.45 ? vec3(.03,.075,.13) : tone>.3 ? vec3(.12,.03,.025) : vec3(.2,.2,.195);
          else if(part<7.5) vC = tone>.6 ? vec3(.022) : tone>.3 ? vec3(.05,.035,.022) : vec3(.03,.04,.06);
          else if(part<8.5) vC = tone>.5 ? vec3(.2,.2,.2) : tone>.25 ? vec3(.22,.03,.02) : vec3(.02);
        }
        vGo = step(abs(lane+.5),3.);
        vec3 p = position;
        #if SHAPE == 0
        if(p.y>.8 && part<1.5){ p.y = mix(p.y, .9+(p.y-.9)*2.5, van); if(p.y>1.) p.z = mix(p.z, p.z*1.25-.25, van); p.x *= 1.+.2*van*step(1.,p.y); } // a van is taller and squarer
        if(kind>2.5) p *= kind<3.5 ? vec3(.9,1.04,.81) : vec3(1.06,1.2,1.08); // the small car and the big one
        #endif
        vN = vec3(normal.x*way,normal.y,normal.z*way);
        p.xz *= way;
        float keep = carOn(n,lane)*mine*step(abs((n+.28-flow)*16.-cameraPosition.z),${END}.);
        #if SHAPE == 0
        if(part>4.5) keep *= step(.5,kind)*step(kind,1.5);
        #elif SHAPE == 6
        if(part>6.5) keep *= vGo; // a parked one has no rider
        #endif
        vec4 w = vec4(p.x+(lane+.5)*3., p.y, p.z+(n+.28-flow)*16., 1.);
        vW = w.xyz;
        gl_Position = keep>.5 ? projectionMatrix*viewMatrix*w : vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      flat varying float vP; flat varying vec3 vC; varying vec3 vN, vW; flat varying float vGo; uniform float uTime, uFlash; uniform vec3 uBounce;
      ${haze}
      void main(){
        vec3 V = normalize(cameraPosition-vW), N = normalize(vN);
        // The street lamps on both kerbs, passing overhead one after another
        float zl = (fract(vW.z/28.56)-.5)*28.56; vec3 L = vec3(sign(vW.x)*11.-vW.x,7.,-zl); float reach = 1./(1.+dot(L,L)*.012); L = normalize(L);
        vec3 lamp = vec3(1.,.55,.24)*reach, H = normalize(L+V);
        float gloss = pow(max(dot(N,H),0.),60.), fres = pow(1.-clamp(dot(N,V),0.,1.),4.);
        vec3 sky = vec3(.03,.055,.065)+uFlash*.25, c;
        if(vP<.5) c = vC*(lamp*(.35+1.1*max(dot(N,L),0.))+sky*3.*(.5+.5*N.y))+lamp*gloss*.7+sky*(fres+.12*max(N.y,0.));
        else if(vP<1.5) c = vec3(.006,.009,.012)+sky*(.25+1.4*fres)+lamp*(gloss*1.1+.05*max(N.y,0.));
        else if(vP<2.5) c = vec3(.008);
        else if(vP<3.5) c = mix(vec3(.12),vec3(2.1,1.75,1.3),vGo);
        else if(vP<4.5) c = mix(vec3(.09,.01,.008),vec3(2.1,.2,.08),vGo);
        else c = vec3(1.5,.95,.3);
        gl_FragColor = vec4(haze(c, distance(cameraPosition,vW), vW.y),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(far, make({ SHAPE: 0 })), near = NEAR ? new THREE.Mesh(crowd(fineShape(), 0), mesh.material) : null;
  mesh.frustumCulled = false;
  if (near) { near.geometry.instanceCount = NEAR * LANES.length; near.frustumCulled = false; mesh.add(near); }
  const kinds = [[mesh.material, make({ SHAPE: 0, LIGHT: 1 })]];
  const rows = (geo, n) => { geo.instanceCount = n * LANES.length; return geo; }, dressed = [];
  // [kind, up close, in smooth mode]. A bike is too small to see far off
  for (const [SHAPE, fine, light] of [[5, rows(crowd(truckShape(low ? 8 : 10), 0), low ? 13 : 16), rows(crowd(truckShape(6), 0), 10)], [6, rows(crowd(bikeShape(low ? 4 : 6), 0), low ? 7 : 9), rows(crowd(bikeShape(4), 0), 7)]]) {
    const m = new THREE.Mesh(fine, make({ SHAPE }));
    dressed.push([m, fine, light]);
    m.frustumCulled = false;
    mesh.add(m);
    kinds.push([m.material, make({ SHAPE, LIGHT: 1 })]);
  }
  // kinds: each material with its light twin. Smooth mode: the plain shape does for all the cars
  return { mesh, kinds, thin(on) { for (const [m, fine, light] of dressed) m.geometry = on ? light : fine; if (near) { near.visible = !on; mesh.geometry = on ? every : far; } } };
}
