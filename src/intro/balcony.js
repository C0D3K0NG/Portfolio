// Balconies up the avenue: a slab, an open rail you can see through, and tall glass doors with curtains, a lit room or the street mirrored in them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { twin } from './easy.js';
import { LIT } from './light.js';
import { seeded } from './util.js';

const FLOOR = 3.4, DEEP = 1.2, HIGH = 1.05, DOOR = 2.74;
// blocks: the towers that may have them. path: points he and the camera pass, to be left clear
function places(low, blocks, path) {
  const rnd = seeded(733), out = [];
  const clear = (x, y, z) => path.every((p) => Math.abs(p.z - z) > 11 || Math.hypot(p.x - x, p.y - y, p.z - z) > 5);
  for (const b of blocks) {
    const kind = (b.seed * 23) % 1, brick = kind > 0.84;
    if (!(kind <= 0.32 || brick)) continue; // people live in the plain and the brick ones; the rest are offices
    const s = Math.sign(b.x), face = b.x - (s * b.w) / 2, cell = 1.7 + ((b.seed * 7) % 1), across = Math.floor(b.d / cell), z0 = b.z - b.d / 2;
    // Two windows wide, one above the other, as they are built: near one end and, on wide fronts, near the other
    const rows = [1 + Math.floor(rnd() * 2)];
    if (!brick && across >= 8) rows.push(across - 3 - Math.floor(rnd() * 2));
    const style = brick ? 0 : rnd() > 0.5 ? 1 : 0, every = rnd() > 0.6 ? 2 : 1, top = Math.min(low ? 24 : 32, Math.floor(b.h / FLOOR) - 2);
    for (const i of rows) for (let j = 3; j < top; j += every) {
      const y = j * FLOOR, z = z0 + (i + 1) * cell, k = rnd();
      if (clear(face - s * 0.7, y + 1, z)) out.push({ at: [face, y, z, -s], form: [cell, style, k] });
    }
  }
  return out;
}

// Every vertex: position.xy in metres out from the wall and up, z metres from the end it belongs to. part: material, and which end (-1, 0, 1)
function shapes(low, plain) {
  const part = (g, k, end) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 2), P = g.attributes.position; for (let i = 0; i < n; i++) a.set([k, end === 'span' ? Math.sign(P.getZ(i)) : end], i * 2); if (end === 'span') for (let i = 0; i < n; i++) P.setZ(i, 0); g.setAttribute('part', new THREE.BufferAttribute(a, 2)); return g; };
  const box = (k, end, x, y, z, w, h, d) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), k, end);
  const span = (k, x, y, w, h) => box(k, 'span', x, y, 0, w, h, 1);
  const solid = [span(0, DEEP / 2, -0.09, DEEP, 0.18), span(1, DEEP - 0.06, HIGH, 0.07, 0.05)];
  if (!plain) solid.push(span(0, DEEP - 0.05, -0.12, 0.14, 0.26), span(1, DEEP - 0.06, 0.09, 0.04, 0.04));
  for (const e of plain ? [] : [-1, 1]) {
    solid.push(box(1, e, DEEP / 2, HIGH, -e * 0.05, DEEP, 0.05, 0.06), box(1, e, DEEP / 2, 0.09, -e * 0.05, DEEP, 0.04, 0.04), box(1, e, DEEP - 0.06, 0.5, -e * 0.05, 0.07, 1.05, 0.07));
    if (!low) solid.push(box(0, e, 0.35, -0.3, -e * 0.5, 0.7, 0.26, 0.16)); // brackets that carry it
  }
  // A trough of green at one end of the rail
  if (!plain) solid.push(box(3, -1, DEEP - 0.27, 0.2, 0.75, 0.3, 0.36, 1.1));
  if (!plain) for (let i = 0; i < 6; i++) solid.push(part(new THREE.IcosahedronGeometry(0.2 + 0.05 * (i % 3), 0).scale(1, 1.1 + 0.5 * (i % 2), 1).translate(DEEP - 0.27, 0.5 + 0.08 * (i % 2), 0.3 + i * 0.18), 4, -1));
  const flat = (pts, k, ends) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flat()), 3)); g.computeVertexNormals(); g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(ends.flatMap((e) => [k, e])), 2)); return g; };
  const front = (x, y0, y1, k) => { const g = flat([[x, y0, 0], [x, y1, 0], [x, y1, 0], [x, y0, 0], [x, y1, 0], [x, y0, 0]], k, [1, 1, -1, 1, -1, -1]); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Array(6).fill([1, 0, 0]).flat()), 3)); return g; };
  solid.push(front(0.05, 0, DOOR, 2));
  const rail = [front(0.02, -2.2, 0, 1), front(DEEP - 0.06, 0.09, HIGH, 0)];
  for (const e of [-1, 1]) { const z = -e * 0.05, a = 0.02, b = DEEP - 0.06; const g = flat([[a, 0.09, z], [b, 0.09, z], [b, HIGH, z], [a, 0.09, z], [b, HIGH, z], [a, HIGH, z]], 0, Array(6).fill(e)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Array(6).fill([0, 0, e]).flat()), 3)); rail.push(g); }
  return [mergeGeometries(solid), mergeGeometries(rail)];
}

const VERT = `
  attribute vec4 at; attribute vec3 form; attribute vec2 part;
  varying vec3 vN, vW, vL; flat varying float vP; flat varying vec4 vF;
  void main(){
    float cell = form.x, doorway = step(1.5,part.x)*step(part.x,2.5);
    vec3 p = position; p.z += part.y*cell*(doorway > .5 ? .88 : .97);
    if(part.x > 2.5 && form.z < .55) p = vec3(0.); // no plants on this one
    vL = p; vN = vec3(normal.x*at.w,normal.yz); vP = part.x; vF = vec4(form,cell*.88);
    vec4 w = modelMatrix*vec4(at.x+p.x*at.w, at.y+p.y, at.z+p.z, 1.); vW = w.xyz;
    gl_Position = projectionMatrix*viewMatrix*w;
  }`;
const LIGHTS = `
  varying vec3 vN, vW, vL; flat varying float vP; flat varying vec4 vF; uniform vec3 uBounce;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  vec3 lights(vec3 N, out float sun, out float street){
    street = exp(-max(vW.y,0.)/26.); sun = sunAt(vW,N);
    vec3 l = uBounce*(.6+.45*N.y+.3*abs(N.x))+vec3(.13,.055,.02)*street*(1.-.5*N.y)+neonOn(vW,N);
    l += uSunInk*max(dot(N,uSunDir),0.)*sun;
    return l+uFlash*(vec3(.035,.045,.06)+vec3(.42,.52,.68)*max(0.,dot(N,uStrikeDir)*.8+.2)*strikeOn(vW,N));
  }`;
const SOLID = (haze) => `
  uniform float uTime, uFlash;
  ${haze} ${LIT} ${LIGHTS}
  void main(){
    vec3 V = normalize(cameraPosition-vW), N = normalize(vN); float sun, street, far = distance(cameraPosition,vW), px = max(length(fwidth(vW)),.001);
    vec3 l = lights(N,sun,street), c;
    if(vP < .5) c = l*1.25*(.85+.3*h(floor(vW.zy*vec2(9.,30.))))*(N.y < -.5 ? .45 : 1.)*(1.-.45*smoothstep(.5,0.,vL.x)*step(.5,N.y));
    else if(vP < 1.5) c = l*vec3(.34,.36,.4)+uSunInk*sun*shine(N,V,uSunDir,.35)*.4;
    else if(vP < 2.5){
      // Four tall panes. What is behind them differs from home to home
      float half_ = vF.w, a = max(fwidth(vL.z),.002), k = vF.z, k2 = fract(k*17.3), k3 = fract(k*41.7), pane = vL.z/half_*2., e = (.5-abs(fract(pane)-.5))*half_*.5, id = floor(pane);
      float frame = max(smoothstep(.05+a,.05,e), max(smoothstep(${(DOOR - 0.09).toFixed(2)}-a,${(DOOR - 0.09).toFixed(2)},vL.y), smoothstep(.12+a,.12,vL.y)));
      float on = step(.45,k2), warm = .35+.65*k3;
      vec3 ink = mix(vec3(1.,.66,.36),vec3(1.,.86,.66),k3)*on;
      // The room, seen past the edge of the door: it slides against the frame as he goes by
      vec3 T = -V; float in_ = max(abs(T.x),.15); vec2 deep = vec2(vL.z,vL.y)+T.zy/in_*2.6;
      float wallk = smoothstep(half_*1.5,half_*.9,abs(deep.x)), up = clamp(deep.y/2.7,0.,1.);
      vec3 room = ink*warm*(.16+.5*up*wallk+.9*exp(-dot((deep-vec2(half_*(k3-.5),1.75))*vec2(1.6,2.2),(deep-vec2(half_*(k3-.5),1.75))*vec2(1.6,2.2))));
      room *= 1.-.8*smoothstep(.04,-.04,max(abs(deep.x-half_*(k-.5))-.95,deep.y-.85)); // a sofa
      // Curtains: drawn right across, or gathered at the sides
      float open = k3 < .4 ? 0. : .35+.4*k, s = abs(vL.z)/half_, fold = sin(vL.z*21.+sin(vL.y*1.3+k*20.)*.7), deepFold = mix(.62,1.,.5+.5*fold)*(.8+.2*sin(vL.z*47.));
      deepFold = mix(deepFold,.8,smoothstep(.03,.12,a));
      float cloth = smoothstep(open-.02,open+.02,s+.03*fold*(1.-vL.y/${DOOR}));
      vec3 dye = k < .3 ? vec3(.95,.86,.72) : k < .6 ? vec3(.62,.7,.78) : k < .8 ? vec3(.8,.42,.3) : vec3(.5,.62,.5);
      vec3 fabric = dye*deepFold*(ink*warm*(.32+.3*vL.y/${DOOR})+l*.55);
      vec3 glass = mix(room+l*.03,fabric,cloth*(on > .5 || k < .7 ? 1. : 0.));
      #ifndef LIGHT
      vec3 m = normalize(vec3(sign(N.x),(h(vec2(id,k))-.5)*.03,(h(vec2(id,k+3.))-.5)*.04)), r = reflect(-V,m);
      float F = fresnel(on > .5 ? .07 : .3,abs(dot(V,m)))*smoothstep(150.,105.,far);
      glass = glass*(1.-F)+mirror(vW,r,37./max(abs(r.x),.03),1.,px/far,far)*F*1.2;
      glass += uSunInk*sun*min(shine(m,V,uSunDir,.2),6.)*.2;
      #else
      glass += pow(1.-abs(dot(V,N)),4.)*vec3(.05,.12,.14);
      #endif
      glass *= .55+.45*smoothstep(0.,.35,${DOOR}-vL.y); // the slab above keeps the top in shade
      c = mix(glass, l*(k2 > .75 ? vec3(1.3,1.25,1.15) : vec3(.4,.42,.46)), frame);
    }
    else if(vP < 3.5) c = l*vec3(1.2,.62,.42);
    else c = l*vec3(.3,.56,.26)*(.5+.6*h(floor(vW.zy*11.)))*(.6+.5*N.y+.4);
    gl_FragColor = vec4(haze(c,far,vW.y),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const RAIL = (haze) => `
  uniform float uTime, uFlash;
  ${haze} ${LIT} ${LIGHTS}
  void main(){
    float far = distance(cameraPosition,vW), a = 0., sun, street; vec3 c = vec3(0.);
    if(vP > .5) a = .5*exp(vL.y*1.7)*smoothstep(1.02,.85,abs(vL.z)/(vF.x*.97)); // its shadow on the wall below
    else {
      vec3 N = normalize(vN), V = normalize(cameraPosition-vW); if(dot(N,V) < 0.) N = -N;
      vec3 l = lights(N,sun,street);
      float along = abs(vN.x) > .5 ? vL.z : vL.x, px = max(fwidth(along),.0005);
      if(vF.y < .5){
        // Iron bars, each a rounded rod. Far off they melt into an even veil instead of flickering
        float d = abs(fract(along/.13)-.5)*.13, bar = clamp((.012-d)/px+.5,0.,1.);
        a = mix(bar,.19,smoothstep(.05,.13,px)); c = l*vec3(.36,.38,.42)*(1.25-.6*d/.012*step(d,.012));
      } else {
        float F = fresnel(.08,abs(dot(N,V)));
        #ifndef LIGHT
        vec3 r = reflect(-V,N); c = mirror(vW,r,37./max(abs(r.x),.05),1.,length(fwidth(vW))/far,far)*F;
        #else
        c = vec3(.05,.12,.14)*F;
        #endif
        a = .16+F*.8; c = c/a+l*vec3(.3,.5,.48)*.5;
        float edge = smoothstep(.02+px,.02,abs(vL.y-${(HIGH - 0.05).toFixed(2)})); c += l*edge; 
      }
    }
    gl_FragColor = vec4(haze(c,far,vW.y),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

let made = null;
const STRETCH = 44;
// Gives back a function that makes a set of them, to put in the world or under a stretch of the avenue that repeats.
// They are kept in stretches of the avenue: what is out of view is skipped, and far off a plain shape will do.
export function createBalconies(low, u, haze, blocks, path = []) {
  made ??= (() => {
    const mat = (fragmentShader, more, light) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader, side: THREE.DoubleSide, ...more, ...(light && { defines: { LIGHT: 1 } }) });
    const see = { transparent: true, depthWrite: false };
    return { full: shapes(low), plain: shapes(low, true), solid: twin(mat(SOLID(haze)), mat(SOLID(haze), {}, true)), rail: twin(mat(RAIL(haze), see), mat(RAIL(haze), see, true)) };
  })();
  const groups = new Map();
  for (const b of places(low, blocks, path)) { const k = `${Math.floor(b.at[2] / STRETCH)},${b.at[3]}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); }
  const sets = [...groups.values()].map((list) => {
    const mean = (i) => (Math.min(...list.map((b) => b.at[i])) + Math.max(...list.map((b) => b.at[i]))) / 2, mid = new THREE.Vector3(mean(0), mean(1), mean(2));
    const reach = Math.max(...list.map((b) => Math.hypot(b.at[0] - mid.x, b.at[1] - mid.y, b.at[2] - mid.z))) + 4;
    const at = new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(({ at: [x, y, z, s] }) => [x - mid.x, y - mid.y, z - mid.z, s])), 4), form = new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => b.form)), 3);
    const dress = (g) => { const i = new THREE.InstancedBufferGeometry().copy(g); i.setAttribute('at', at); i.setAttribute('form', form); i.instanceCount = list.length; i.boundingSphere = new THREE.Sphere(new THREE.Vector3(), reach); return i; };
    return { mid, full: made.full.map(dress), plain: made.plain.map(dress) };
  });
  return () => {
    const all = new THREE.Group();
    for (const set of sets) {
      const lod = new THREE.LOD(), level = (geos) => { const g = new THREE.Group(); geos.forEach((geo, i) => { const m = new THREE.Mesh(geo, i ? made.rail : made.solid); if (i) m.renderOrder = 11; g.add(m); }); return g; };
      lod.position.copy(set.mid);
      lod.addLevel(level(set.full), 0).addLevel(level(set.plain), 74);
      all.add(lod);
    }
    return all;
  };
}
