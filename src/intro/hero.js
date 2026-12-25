// The hero, built from Rajdeep's own character sheet: black suit, gold-trimmed hood lined in red
// and blue, white almond eyes, star brooch, half-cape, bracers, knee guards and ribbons.
// scripts/sculpt.mjs and scripts/hero.py build the figure; cape and ribbons are live cloth.
import { twin } from './easy.js';
import * as THREE from 'three';
import { unpack } from './unpack.js';
import { REST, BONES } from './rig.js';
import { Cloth } from './cloth.js';
import { lerp } from './util.js';
import { dye, DYE } from './look.js';

// Joint targets in metres, facing +z. Missing right-side joints mirror the left.
// point: 0 keeps the feet flat, 1 points the toes.
// ro: forearm roll (+ turns the palm up), ex: wrist bent back, cu: middle two fingers folded in,
// fi: the whole hand closed into a fist.
const HANDS = ['roL', 'roR', 'exL', 'exR', 'cuL', 'cuR', 'fiL', 'fiR'];
const pose = (p) => {
  for (const j of ['el', 'ha', 'kn', 'ft']) p[j + 'R'] ??= [-p[j + 'L'][0], p[j + 'L'][1], p[j + 'L'][2]];
  for (const h of HANDS) p[h] ??= 0;
  return p;
};
const flip = (p) => {
  const o = { ...p };
  for (const j of ['el', 'ha', 'kn', 'ft']) for (const [a, b] of ['LR', 'RL']) o[j + a] = [-p[j + b][0], p[j + b][1], p[j + b][2]];
  for (const h of ['ro', 'ex', 'cu', 'fi']) for (const [a, b] of ['LR', 'RL']) o[h + a] = p[h + b];
  return o;
};
export const POSES = {
  seated: pose({
    pelvis: [0, 0.55, 0], chest: [0, 0.83, 0.03], neck: [0, 1.08, 0.09], pitch: 0.2, point: 0,
    elL: [0.34, 0.78, 0.12], haL: [0.15, 0.82, 0.38], knL: [0.16, 0.6, 0.5], ftL: [0.15, 0.09, 0.4],
  }),
  stand: pose({
    pelvis: [0.01, 0.93, -0.05], chest: [0, 1.21, -0.035], neck: [0, 1.47, 0.0], pitch: 0.2, point: 0,
    elL: [0.4, 1.16, -0.16], haL: [0.44, 0.92, -0.02], elR: [-0.38, 1.17, -0.17], haR: [-0.4, 0.92, -0.06],
    knL: [0.17, 0.5, 0.2], ftL: [0.16, 0.085, 0.06], knR: [-0.16, 0.5, 0.1], ftR: [-0.18, 0.085, -0.13],
  }),
  // One hand on the ledge, one arm across the knee
  perch: pose({
    pelvis: [0, 0.34, -0.26], chest: [0.01, 0.47, -0.01], neck: [0.01, 0.683, 0.14], pitch: 0.05, point: 0,
    elL: [0.34, 0.4, 0.12], haL: [0.15, 0.1, 0.15], elR: [-0.42, 0.52, 0.1], haR: [-0.17, 0.5, 0.27],
    knL: [0.42, 0.36, 0.06], ftL: [0.22, 0.085, -0.3], knR: [-0.27, 0.52, 0.16], ftR: [-0.18, 0.085, -0.13],
  }),
  // The leap: wind up on the ledge, spring open, tuck through the top
  load: pose({
    pelvis: [0, 0.6, -0.16], chest: [0, 0.83, 0.06], neck: [0, 1.02, 0.25], pitch: 0.05, point: 0,
    elL: [0.48, 0.92, -0.18], haL: [0.46, 0.72, -0.4],
    knL: [0.18, 0.5, 0.24], ftL: [0.16, 0.085, 0.06], knR: [-0.18, 0.5, 0.18], ftR: [-0.18, 0.085, -0.13],
  }),
  // Halfway through the push: the arms swing down past the hips on their way up
  spring: pose({
    pelvis: [0, 0.3, -0.08], chest: [0, 0.55, 0.08], neck: [0, 0.76, 0.22], pitch: 0, point: 0.5,
    elL: [0.44, 0.54, 0.12], haL: [0.4, 0.4, 0.36],
    knL: [0.16, 0.11, 0.26], ftL: [0.145, -0.27, 0.06], knR: [-0.15, 0.04, 0.06], ftR: [-0.155, -0.36, -0.17],
  }),
  launch: pose({
    pelvis: [0, 0, 0], chest: [0, 0.26, 0.1], neck: [0, 0.5, 0.2], pitch: -0.1, point: 1,
    elL: [0.34, 0.6, 0.3], haL: [0.38, 0.8, 0.5], elR: [-0.48, 0.46, 0.08], haR: [-0.66, 0.62, 0.16],
    knL: [0.14, -0.28, 0.28], ftL: [0.13, -0.62, 0.06], knR: [-0.12, -0.42, -0.06], ftR: [-0.13, -0.8, -0.22],
  }),
  leap: pose({
    pelvis: [0, 0, 0], chest: [0, 0.25, 0.12], neck: [0, 0.46, 0.27], pitch: 0.25, point: 1,
    elL: [0.44, 0.22, 0.12], haL: [0.56, 0.0, 0.3], elR: [-0.46, 0.44, -0.1], haR: [-0.7, 0.56, -0.16],
    knL: [0.18, -0.3, 0.3], ftL: [0.12, -0.6, -0.04], knR: [-0.26, 0.02, 0.4], ftR: [-0.15, -0.3, 0.18],
  }),
  dive: pose({
    pelvis: [0, 0, 0], chest: [0, -0.26, 0.09], neck: [0, -0.48, 0.21], pitch: 1.42, point: 1,
    elL: [0.5, -0.22, 0.12], haL: [0.62, -0.06, -0.12],
    knL: [0.15, 0.42, -0.1], ftL: [0.15, 0.82, -0.2], knR: [-0.14, 0.34, -0.24], ftR: [-0.15, 0.7, -0.08],
  }),
  // Fist drawn back to the ribs, elbow behind, before the arm fires
  draw: pose({
    pelvis: [0, 0, 0], chest: [0, -0.22, 0.15], neck: [0, -0.37, 0.32], pitch: 1.1, point: 1,
    elL: [0.46, -0.14, 0.24], haL: [0.68, -0.16, -0.02], elR: [-0.38, -0.12, 0.0], haR: [-0.36, -0.46, 0.13],
    knL: [0.16, 0.37, -0.16], ftL: [0.17, 0.74, -0.26], knR: [-0.15, 0.28, -0.32], ftR: [-0.17, 0.62, -0.18],
    roR: 0.9, exR: 0.1, cuR: 0.7, exL: 0.2,
  }),
  reach: pose({
    pelvis: [0, 0, 0], chest: [0, -0.2, 0.17], neck: [0, -0.32, 0.37], pitch: 1.0, point: 1,
    elL: [0.46, -0.1, 0.26], haL: [0.72, -0.18, 0.04], elR: [-0.29, -0.68, 0.3], haR: [-0.28, -0.79, 0.72],
    knL: [0.17, 0.33, -0.22], ftL: [0.18, 0.66, -0.36], knR: [-0.15, 0.22, -0.38], ftR: [-0.17, 0.54, -0.26],
    roR: 1.3, exR: 0.75, cuR: 1, exL: 0.35,
  }),
  // In the swing the body hangs below the line; +y runs up the rope
  hang: pose({
    pelvis: [0, 0, 0], chest: [-0.01, 0.27, 0.05], neck: [-0.01, 0.52, 0.09], pitch: 0.1, point: 1,
    elL: [0.42, 0.34, 0.1], haL: [0.46, 0.3, 0.36], elR: [-0.2, 0.74, 0.1], haR: [-0.1, 1.04, 0.12],
    knL: [0.24, -0.26, 0.32], ftL: [0.1, -0.5, 0.02], knR: [-0.16, -0.38, 0.12], ftR: [-0.13, -0.7, -0.16],
    fiR: 1, fiL: 0.3,
  }),
  drive: pose({
    pelvis: [0, 0, 0], chest: [-0.01, 0.27, -0.04], neck: [-0.01, 0.53, -0.05], pitch: -0.05, point: 1,
    elL: [0.34, 0.38, 0.2], haL: [0.34, 0.36, 0.48], elR: [-0.2, 0.74, 0.02], haR: [-0.1, 1.04, 0.02],
    knL: [0.3, -0.1, 0.36], ftL: [0.06, -0.34, 0.2], knR: [-0.22, -0.24, 0.34], ftR: [-0.12, -0.56, 0.16],
    fiR: 1, fiL: 0.3,
  }),
  soar: pose({
    pelvis: [0, 0, 0], chest: [0, 0.2, 0.18], neck: [0, 0.38, 0.36], pitch: 0.15, point: 1,
    elL: [0.44, 0.32, -0.02], haL: [0.7, 0.34, 0.0], knL: [0.14, -0.3, -0.24], ftL: [0.17, -0.5, -0.6],
    knR: [-0.14, -0.18, -0.02], ftR: [-0.15, -0.42, -0.36],
  }),
  tuck: pose({
    pelvis: [0, 0, 0], chest: [0, 0.23, 0.14], neck: [0, 0.42, 0.31], pitch: 0.35, point: 1,
    elL: [0.4, 0.2, 0.18], haL: [0.4, 0.02, 0.36], knL: [0.17, 0.0, 0.42], ftL: [0.16, -0.34, 0.2],
    knR: [-0.17, -0.08, 0.4], ftR: [-0.16, -0.42, 0.14],
  }),
  cast: pose({
    pelvis: [0, 0, 0], chest: [0, 0.25, 0.1], neck: [0, 0.47, 0.22], pitch: -0.15, point: 1,
    elL: [0.44, 0.3, -0.1], haL: [0.6, 0.14, -0.26], elR: [-0.3, 0.64, 0.24], haR: [-0.3, 0.84, 0.42],
    knL: [0.15, -0.3, 0.28], ftL: [0.16, -0.62, 0.02], knR: [-0.14, -0.38, -0.02], ftR: [-0.15, -0.68, -0.32],
    exR: 0.4, cuR: 1, fiL: 0.2,
  }),
};
for (const n of ['hang', 'drive', 'cast']) POSES[n + 'L'] = flip(POSES[n]);
const JOINTS = ['pelvis', 'chest', 'neck', 'elL', 'elR', 'haL', 'haR', 'knL', 'knR', 'ftL', 'ftR'];
export function mixPose(a, b, k, out) {
  for (const j of JOINTS) out[j] = [0, 1, 2].map((i) => lerp(a[j][i], b[j][i], k));
  out.pitch = lerp(a.pitch, b.pitch, k);
  out.point = lerp(a.point, b.point, k);
  for (const h of HANDS) out[h] = lerp(a[h], b[h], k);
  return out;
}

/* ---------- Joints beyond the sculpt's skeleton ---------- */
// Upper arm and forearm are split, so roll spreads along the limb as it does in a real arm
// instead of wringing the skin at one joint. The middle two fingers fold at two knuckles.
const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const restV = Object.fromEntries(Object.entries(REST).map(([k, v]) => [k, new THREE.Vector3(...v)]));
const HAND = {};
for (const s of ['L', 'R']) {
  const u = V().subVectors(restV['ha' + s], restV['el' + s]).normalize(), m = s === 'L' ? 1 : -1;
  const back = new THREE.Vector3(-u.y * m, u.x * m, 0); // back of the hand; the thumb points to +z
  const point = (o, b, z) => V().addScaledVector(u, o).addScaledVector(back, b).add({ x: 0, y: 0, z });
  HAND[s] = { u, back, m, grip: point(0.085, -0.03, 0) };
  restV['t1' + s] = point(0.02, -0.006, 0.033).add(restV['ha' + s]);
  restV['t2' + s] = point(0.066, -0.017, 0.06).add(restV['ha' + s]);
  // A closed thumb lies across the front of the curled fingers
  const line = (a, b) => V().subVectors(b, a).normalize(), T1 = point(0.02, -0.006, 0.033), T2 = point(0.066, -0.017, 0.06);
  HAND[s].thumb = [Q().setFromUnitVectors(line(T1, T2), point(0.055, -0.045, -0.002).normalize()), Q().setFromUnitVectors(point(0.032, -0.011, -0.002).normalize(), point(0.012, -0.006, -0.03).normalize())];
  restV['k1' + s] = restV['ha' + s].clone().addScaledVector(u, 0.083);
  restV['k2' + s] = restV['ha' + s].clone().addScaledVector(u, 0.121).addScaledVector(back, -0.004);
}
const SKIN = BONES.flatMap((b) => {
  const split = { upper: 'arm', fore: 'wrist' }[b.name.slice(0, -1)];
  if (!split) return [b];
  const mid = b.a.map((v, i) => (v + b.b[i]) / 2);
  return [{ ...b, b: mid }, { ...b, name: split + b.side, a: mid }];
}).concat(['L', 'R'].flatMap((s) => [{ name: 'k1' + s, from: 'k1' + s, side: s }, { name: 'k2' + s, from: 'k2' + s, side: s },
  { name: 'f1' + s, from: 'k1' + s, side: s }, { name: 'f2' + s, from: 'k2' + s, side: s }, { name: 't1' + s, from: 't1' + s, side: s }, { name: 't2' + s, from: 't2' + s, side: s }]));

/* ---------- Loading and skinning ---------- */
// Order set by scripts/hero.py
const [, HOOD, MANTLE, , , FACE, EYES, GOLD, GEM, , , LINING, TRINKETS, POUCHES] = Array(14).keys();
// Both start empty, so the scenes can be built and their shaders compiled while he is still downloading
const body = new THREE.BufferGeometry(), maps = { tN: { value: new THREE.Texture() }, tAO: { value: new THREE.Texture() } };
for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['region', 1], ['skinIndex', 4], ['skinWeight', 4]]) body.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
// Distance from a point to a segment, all in hand space
const near = (a, b, ...p) => {
  const d = b.map((v, i) => v - a[i]), e = p.map((v, i) => v - a[i]), k = Math.min(1, Math.max(0, (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  return Math.hypot(e[0] - d[0] * k, e[1] - d[1] * k, e[2] - d[2] * k);
};
// Asked for once this code is here, not in the page's head: there they slowed the code itself, and opened later
export async function loadHero(base) {
  const tex = new THREE.TextureLoader();
  const [res, normal, ao] = await Promise.all([fetch(base + 'hero.bin'), tex.loadAsync(base + 'hero-normal-s.webp'), tex.loadAsync(base + 'hero-ao.webp')]);
  if (!res.ok) throw new Error(`Could not load the hero (${res.status})`);
  const buf = await res.arrayBuffer();
  const { n, P, UV, N, index: corners } = unpack(buf);
  const pos = new Float32Array(n * 3), region = new Uint8Array(n), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  const index = Object.fromEntries(SKIN.map((b, i) => [b.name, i]));
  const w = new Float32Array(SKIN.length), smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < n; i++) {
    const x = (P[i * 4] / 32767) * 2, y = (P[i * 4 + 1] / 32767) * 2, z = (P[i * 4 + 2] / 32767) * 2, r = N[i * 4 + 3];
    pos.set([x, y, z], i * 3);
    region[i] = r;
    // Rigid parts ride on a single bone
    const rigid = r === HOOD || r === FACE || r === EYES || r === LINING || (r === GOLD && y > 1.475 && Math.abs(x) < 0.2) ? 'head'
      : r === TRINKETS || r === GEM ? (y > 1.2 ? 'chest' : 'pelvis')
      : r === POUCHES ? (y < 0.87 ? 'thighR' : 'pelvis') : null;
    if (rigid) { si[i * 4] = index[rigid]; sw[i * 4] = 255; continue; }
    // Middle and ring fingers: a gap either side separates them from the others
    const s = x > 0 ? 'L' : 'R', h = HAND[s], wr = restV['ha' + s];
    const o = (x - wr.x) * h.u.x + (y - wr.y) * h.u.y;
    const deep = (x - wr.x) * h.back.x + (y - wr.y) * h.back.y, across = z - wr.z;
    // Thumb: whatever lies nearer to it than to the index finger
    if (o > 0.015 && o < 0.13 && Math.abs(deep) < 0.05 && across > 0.02) {
      const th = Math.min(near([0.02, -0.006, 0.033], [0.066, -0.017, 0.06], o, deep, across), near([0.066, -0.017, 0.06], [0.098, -0.028, 0.058], o, deep, across)) / 0.0125;
      const ix = near([0.075, 0.002, 0.0345], [0.111, -0.005, 0.038], o, deep, across) / 0.0092;
      const on = th < ix ? smooth(-th, -1.9, -1.15) * smooth(across - 0.4 * (o - 0.02), 0.022, 0.04) * smooth(o, 0.02, 0.045) : 0;
      if (on > 0.02) {
        const a = Math.round(255 * on), c = Math.round(a * smooth(o, 0.058, 0.074));
        si.set([index['hand' + s], index['t1' + s], index['t2' + s], 0], i * 4);
        sw.set([255 - a, a - c, c, 0], i * 4);
        continue;
      }
    }
    if (o > 0.07 && o < 0.2 && Math.abs(deep) < 0.045) {
      const f = Math.abs(across) < 0.0232 ? 'k' : 'f'; // middle two, or index and little
      const a = Math.round(255 * smooth(o, 0.072, 0.092)), c = Math.round(a * smooth(o, 0.113, 0.129));
      si.set([index['hand' + s], index[f + '1' + s], index[f + '2' + s], 0], i * 4);
      sw.set([255 - a, a - c, c, 0], i * 4);
      continue;
    }
    SKIN.forEach((b, k) => {
      if (!b.a || (b.side === 'L' && x < -0.01) || (b.side === 'R' && x > 0.01)) { w[k] = 0; return; }
      const [ax, ay, az] = b.a, bx = b.b[0] - ax, by = b.b[1] - ay, bz = b.b[2] - az;
      const h = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz)));
      const d = Math.hypot(x - ax - bx * h, y - ay - by * h, z - az - bz * h) / b.r;
      w[k] = Math.exp(-((d * 1.9) ** 2)) + 1e-9;
      if (b.name === 'head') w[k] *= r === MANTLE ? 0.12 : 0.3; // cloth at the collar follows the chest
    });
    const top = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4), sum = top.reduce((s, k) => s + w[k], 0);
    let left = 255;
    top.forEach((k, j) => { const v = j === 3 ? left : Math.min(left, Math.round((w[k] / sum) * 255)); si[i * 4 + j] = k; sw[i * 4 + j] = v; left -= v; });
  }
  const set = (name, arr, size, norm) => body.setAttribute(name, new THREE.BufferAttribute(arr, size, norm));
  set('position', pos, 3); set('normal', N, 4, true); set('uv', UV, 2, true); set('region', region, 1);
  set('skinIndex', si, 4); set('skinWeight', sw, 4, true);
  body.setIndex(new THREE.BufferAttribute(corners, 1));
  for (const m of [normal, ao]) { m.anisotropy = 8; m.colorSpace = THREE.NoColorSpace; }
  maps.tN.value = normal;
  maps.tAO.value = ao;
}
// The film starts with a lighter surface texture; the full one follows and takes its place, for larger screens
export async function sharpenHero(base, renderer) {
  const full = await new THREE.TextureLoader().loadAsync(base + 'hero-normal.webp');
  await full.image.decode?.();
  full.anisotropy = 8; full.colorSpace = THREE.NoColorSpace;
  renderer.initTexture(full);
  const old = maps.tN.value;
  maps.tN.value = full;
  old.dispose();
}

/* ---------- Materials ---------- */
const NOISE = `
  float sh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
  float sn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(sh(i),sh(i+vec3(1,0,0)),f.x),mix(sh(i+vec3(0,1,0)),sh(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(sh(i+vec3(0,0,1)),sh(i+vec3(1,0,1)),f.x),mix(sh(i+vec3(0,1,1)),sh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
const BUMP = `
  vec3 bumped(vec3 n, vec3 pos, float h){
    vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy,n), r2 = cross(n,sx);
    float det = dot(sx,r1);
    return normalize(max(abs(det),1e-9)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2));
  }`;
const RIM = `
  float fres = pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.5);
  outgoingLight += uRim*fres*(.35+.65*smoothstep(-.4,.7,normal.y));`;

function suitMaterial(u, light) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.customProgramCacheKey = () => (light ? 'light suit' : 'suit');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, dye, u, maps);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float region; flat varying float vReg; varying vec3 vR; varying vec2 vT; varying mat3 vB;')
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvB = normalMatrix*mat3(skinMatrix);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position; vReg = region; vT = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        flat varying float vReg; varying vec3 vR; varying vec2 vT; varying mat3 vB;
        uniform sampler2D tN, tAO; uniform float uGlow, uCivil; uniform vec3 uRim; ${DYE} ${NOISE} ${BUMP}
        float groove(float d){ return -smoothstep(.0035,.0,abs(d)); }
        float stitch(float d, float along){ return smoothstep(.0016,.0006,abs(abs(d)-.006))*step(.35,fract(along*110.)); }`)
      .replace('#include <color_fragment>', `
        int id = int(vReg+.5);
        if(uCivil > .5 && (id==2||id>=5)) discard;
        vec3 q = vec3(abs(vR.x),vR.yz);
        float near = 1.-smoothstep(.0008,.003,length(fwidth(vR)));
        const bool full = ${!light}; // smooth mode leaves out the finest grain and the wet patches
        float wear = sn(vR*8.), fine = .5;
        if(full){ wear = wear*.6+sn(vR*29.)*.4; fine = sn(vR*340.); }
        float weave = sin((vR.x+vR.y)*1250.)*sin((vR.y-vR.x+vR.z)*1250.);
        bool bare = uCivil > .5 && id==0;
        float ao = bare ? 1. : texture2D(tAO,vT).r, bump = 0., rough = .85, metal = 0., wetk = .5, lit = 0.;
        vec3 col = vec3(.02);
        if(id==0){          // close-fitting suit with stitched panels
          col = vec3(.0135,.0135,.0155); rough = .84; wetk = .2;
          float a = q.x-(.092+.03*smoothstep(1.02,1.4,q.y)), b = q.y > 1. ? vR.x : q.x-.165+.05*smoothstep(.9,.5,q.y);
          float on = step(q.x,.22);
          bump = (groove(a)*step(1.,q.y)+groove(b)+groove(q.y-1.262-.4*max(0.,.07-q.x))*step(0.,vR.z)*step(1.,q.y))*on*1.5;
          float limb = q.x > .22 ? fract((q.x-q.y*.9)*17.) : .5; bump += groove((limb-.5+.5*step(limb,.0))*.05)*step(.22,q.x)*.8;
          col *= 1.+.5*(full ? smoothstep(.35,.65,sn(vR*vec3(5.,3.,5.))) : .5)*step(1.02,q.y); bump += weave*.3*near;
        } else if(id==1||id==2){ // hood and mantle: heavy cloth
          col = vec3(.0165,.016,.0185); bump = (fine*.8+weave*.6)*near; rough = .95; wetk = .18;
        } else if(id==3){ col = vec3(.014,.0135,.015); bump = fine*.4*near; rough = .5+.2*wear; wetk = .8; }
        else if(id==4){ col = vec3(.0125,.0125,.014); bump = (fine*.4+weave*.2)*near; rough = .55; wetk = .7; }
        else if(id==5){     // mask: fine cloth, panels radiating from the brow
          col = vec3(.0105,.0105,.0125); rough = .55; wetk = .25;
          vec2 f = vec2(vR.x,vR.y-1.638); float an = atan(f.x,f.y);
          float ray = abs(fract(an/.5236)-.5)*.5236*length(f);
          bump = -smoothstep(.0016,.0004,.2618*length(f)-ray)*smoothstep(.012,.03,length(f))*1.6+weave*.35*near;
        } else if(id==6){   // eyes: white honeycomb lenses, lit from within
          vec2 g = vR.xy*330.; vec2 r2 = vec2(1.,1.732), ga = mod(g,r2)-r2*.5, gb = mod(g-r2*.5,r2)-r2*.5;
          vec2 hx = dot(ga,ga) < dot(gb,gb) ? ga : gb; float cell = smoothstep(.36,.5,max(abs(hx.x),dot(abs(hx),vec2(.5,.866))));
          col = vec3(.6,.62,.65)*(1.-.25*cell*near); rough = .28; wetk = 0.; lit = .055*(1.-.35*cell*near); ao = max(ao,.8);
        } else if(id==7||id==12){ // gold, worn brighter on raised edges
          col = mix(uMetalA,uMetalB,wear); rough = .24+.24*wear; metal = 1.; wetk = .15; bump = (fine*.12+wear*.15)*near;
        } else if(id==8){ col = mix(vec3(.02,.07,.42),uB*.42,uDyed); rough = .08; lit = .12; wetk = 0.; }
        else if(id==9){ col = mix(vec3(.045,.021,.011),vec3(.1,.05,.025),wear); rough = .5+.2*wear; bump = fine*.4*near; wetk = .6; }
        else if(id==10){ col = vec3(.02,.02,.023); rough = .56+.15*wear; bump = fine*.15*near; wetk = .4; }
        else if(id==11){    // hood lining: red outside, blue inside
          col = mix(mix(vec3(.028,.032,.17),uB*.17,uDyed),mix(vec3(.23,.011,.018),uA*.23,uDyed),smoothstep(-.004,.004,vR.z-.055-.25*(vR.y-1.66))); rough = .7;
        } else if(id>=14){  // emblem: gold, black steel, blue and red enamel
          col = id==14 ? mix(uMetalA,uMetalB,wear)*1.06 : id==15 ? vec3(.022,.022,.026) : id==16 ? mix(vec3(.015,.045,.5),uB*.5,uDyed) : mix(vec3(.5,.01,.015),uA*.5,uDyed);
          metal = id==15 ? 0. : id==14 ? 1. : .55; rough = .24+.14*wear; wetk = .1; bump = fine*.1*near;
        } else { col = mix(vec3(.02,.016,.014),vec3(.045,.032,.025),wear); rough = .5; bump = fine*.4*near; wetk = .7; }
        if(uCivil < .5 && (id<=5||id==10)) col *= uSuit;
        // Rain: darkened cloth, shining patches and beads
        float soaked = .4, bead = 0.;
        if(full){ soaked = smoothstep(.35,.75,sn(vR*vec3(11.,5.,11.)+4.)); bead = smoothstep(.72,.83,sn(vR*230.))*near; }
        rough = mix(rough,rough*.5,soaked*wetk); rough = mix(rough,.08,bead*.8); bump += bead*1.2;
        col *= (.75+.5*wear)*(1.-.25*soaked*wetk);
        diffuseColor.rgb = col*mix(.35,1.,ao);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', `
        if(!bare) normal = normalize(vB*(texture2D(tN,vT).xyz*2.-1.));
        normal = bumped(normal,-vViewPosition,bump*.0009);`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*ao;')
      .replace('#include <opaque_fragment>', `${RIM.replace('uRim*fres', 'uRim*fres*ao')}
        outgoingLight = min(outgoingLight,vec3(2.2)); // no sparkle bright enough to flare in the glow
        outgoingLight += (id==8 ? mix(vec3(.08,.25,1.),uB,uDyed) : vec3(.86,.93,1.))*lit*uGlow;
        #include <opaque_fragment>`);
  };
  return m;
}
// kind: cape (black, gold edged, red and blue inside), under (its blue layer) or ribbon
function clothMaterial(u, kind, count = 1) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 1 });
  const size = { cape: '.25,1.04', under: '.13,1.08', ribbon: '.02,.24' }[kind];
  m.customProgramCacheKey = () => kind + count;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, dye, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vT; uniform vec3 uRim; ${DYE} ${NOISE} ${BUMP}`)
      .replace('#include <color_fragment>', `
        const vec2 S = vec2(${size});
        ${kind === 'ribbon'
          ? `float k = vT.x*${(count * 2 - 1).toFixed(1)}*.5, id = floor(k+.1); vec2 t = vec2(clamp((k-id)*2.,0.,1.),vT.y); float tip = 1.-.07*abs(t.x-mod(id,2.)); `
          : `vec2 t = vT; float tip = 1.-.34*abs(t.x-.72)/.72;`}
        if(t.y > tip) discard;
        vec2 m = t*S;
        float near = 1.-smoothstep(.0008,.003,length(fwidth(m)));
        float weave = sin((m.x+m.y)*1250.)*sin((m.y-m.x)*1250.), wear = sn(vec3(m*13.,1.)), soak = smoothstep(.3,.7,sn(vec3(m*vec2(16.,6.),7.)));
        float edge = min(min(t.x,1.-t.x)*S.x, (tip-t.y)*S.y*.62);
        vec3 red = mix(vec3(.27,.012,.02),uA*.27,uDyed), blue = mix(vec3(.03,.036,.21),uB*.21,uDyed), col; float metal = 0.;
        ${kind === 'cape' ? `
          col = gl_FrontFacing ? vec3(.0165,.016,.0185)*uSuit : (t.x < .42 ? blue : red);
          vec2 e = abs(m-vec2(.15,.66)); float d = e.x/.026+e.y/.048;
          float mark = gl_FrontFacing ? step(abs(d-1.),.11)+step(d,.38) : 0.;
          metal = clamp(smoothstep(.0115,.0095,edge)+mark,0.,1.);`
        : kind === 'under' ? `col = gl_FrontFacing ? blue : red; metal = smoothstep(.007,.0055,edge);`
        : `col = mod(id,2.) < .5 ? red : blue;`}
        col *= (.72+.5*wear)*(1.-.28*soak);
        col = mix(col, mix(uMetalA,uMetalB,wear), metal);
        float bump = weave*.4*near*(1.-metal)+metal*1.3+(sn(vec3(m*60.,3.))-.5)*.5;
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.88,.5,soak),.32,metal);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', 'normal = bumped(normal,-vViewPosition,bump*.0011);')
      .replace('#include <opaque_fragment>', `${RIM.replace('uRim*fres', 'uRim*fres*.22')}\noutgoingLight *= min(1.,.55/max(max(outgoingLight.r,outgoingLight.g),max(outgoingLight.b,.001)));\n#include <opaque_fragment>`);
  };
  return m;
}

/* ---------- Skeleton maths ---------- */
const dist = (a, b) => restV[a].distanceTo(restV[b]);
const m4 = new THREE.Matrix4(), bx = V(), by = V(), bz = V(), d1 = V(), d2 = V(), turn = Q(), flat = Q();
function frameFrom(q, right, up) {
  by.copy(up).normalize();
  bz.crossVectors(right, by).normalize();
  bx.crossVectors(by, bz);
  q.setFromRotationMatrix(m4.makeBasis(bx, by, bz));
}
// Carry the parent's rotation, then swing the bone onto its new direction
function aim(q, parent, a0, b0, a, b) {
  d1.subVectors(restV[b0], restV[a0]).normalize().applyQuaternion(parent);
  d2.subVectors(b, a).normalize();
  q.copy(parent).premultiply(turn.setFromUnitVectors(d1, d2));
}
// Turn a limb bone so its hinge, not just its direction, is right. back: where the elbow points.
const mRest = new THREE.Matrix4(), BACK = new THREE.Vector3(0, 0, -1);
function limbBasis(m, along, back) {
  bx.copy(along).normalize();
  by.copy(back).addScaledVector(bx, -back.dot(bx)).normalize();
  return m.makeBasis(bx, by, bz.crossVectors(bx, by));
}
function hinge(q, a0, b0, a, b, back) {
  limbBasis(mRest, d1.subVectors(restV[b0], restV[a0]), BACK).transpose();
  q.setFromRotationMatrix(limbBasis(m4, d1.subVectors(b, a), back).multiply(mRest));
}
// Two-bone reach: fixed limb lengths, bending toward the pole
function reachTo(root, target, pole, l1, l2, mid, end) {
  d1.subVectors(target, root);
  const d = Math.min(d1.length(), (l1 + l2) * 0.998);
  d1.normalize();
  d2.subVectors(pole, root);
  d2.addScaledVector(d1, -d2.dot(d1)).normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  mid.copy(root).addScaledVector(d1, along).addScaledVector(d2, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  end.copy(root).addScaledVector(d1, d);
}
const UP = new THREE.Vector3(0, 1, 0), dir = V();
export function stretch(mesh, a, b, r = 1) {
  dir.subVectors(b, a);
  const len = Math.max(dir.length(), 1e-4);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.divideScalar(len));
  mesh.scale.set(r, len, r);
}

/* ---------- The hero ---------- */
const CALM = { x: 0, y: 0, z: 0 }, DOWN = { x: 0, y: -9.81, z: 0 };
export function createHero({ masked = true, shadows = false, low = false } = {}) {
  const group = new THREE.Group();
  const u = { uGlow: { value: masked ? 2.4 : 0 }, uRim: { value: new THREE.Color('#3b5a60') }, uCivil: { value: masked ? 0 : 1 } };
  const mesh = new THREE.SkinnedMesh(body, twin(suitMaterial(u), suitMaterial(u, true)));
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = shadows;
  const bones = SKIN.map(() => new THREE.Bone());
  const B = Object.fromEntries(SKIN.map((b, i) => [b.name, bones[i]]));
  mesh.add(...bones);
  mesh.bind(new THREE.Skeleton(bones, SKIN.map((b) => new THREE.Matrix4().makeTranslation(restV[b.from].clone().negate()))), new THREE.Matrix4());
  group.add(mesh);

  // Cloth: each piece hangs from one bone
  const cloths = [];
  const hang = (bone, cloth, pinned, material, colliders) => {
    const m = new THREE.Mesh(cloth.geometry, material);
    m.castShadow = m.receiveShadow = shadows;
    m.frustumCulled = false;
    group.add(m);
    cloths.push({ bone: B[bone], from: restV[BONES.find((b) => b.name === bone).from], cloth, pinned, colliders });
  };
  const legs = ['L', 'R'].flatMap(() => [{ a: V(), b: V(), r: 0.102 }, { a: V(), b: V(), r: 0.072 }]);
  const torso = { a: V(), b: V(), r: 0.15 }, body3 = [torso, ...legs];
  if (masked) {
    // Half-cape from his left shoulder blade, with a blue layer beneath it
    const panel = (x0, x1, len, z, cols, rows) => new Cloth({
      cols, rows, drag: 1.7, lift: 4,
      rest: (c, r, v) => { const s = r / (rows - 1), x = lerp(x0, x1, c / (cols - 1)); return v.set(x + 0.02 * s, 1.335 - s * len, z + 0.35 * x * x - 0.03 * s); },
    });
    hang('chest', panel(0.285, 0.085, 1.0, -0.15, low ? 9 : 12, low ? 18 : 26), 2, clothMaterial(u, 'cape'), body3);
    hang('chest', panel(0.24, 0.13, 1.05, -0.143, 5, low ? 16 : 22), 2, clothMaterial(u, 'under'), body3);
    // Ribbons, in red and blue pairs
    const ribbons = (bone, at, len, rows, colliders) => hang(bone, new Cloth({
      cols: at.length * 2, rows, drag: 2.4, lift: 3, loops: 4, cut: (c) => c % 2 === 1,
      rest: (c, r, v) => { const [x, y, z] = at[c >> 1]; return v.set(x + (c % 2 ? 0.009 : -0.009), y - (r / (rows - 1)) * len, z + 0.004 * r); },
    }), 1, clothMaterial(u, 'ribbon', at.length), colliders);
    const pair = (x, y, z) => [[x - 0.006, y, z], [x + 0.008, y, z - 0.005]];
    ribbons('pelvis', [...pair(-0.129, 0.925, 0.108), ...pair(-0.068, 0.92, 0.125), ...pair(0.094, 0.925, 0.115)], 0.2, 8, legs);
    ribbons('foreR', pair(-0.42, 1.16, -0.03), 0.2, 7, []);
    ribbons('shinL', pair(0.178, 0.385, -0.02), 0.22, 7, []);
    ribbons('shinR', pair(-0.178, 0.385, -0.02), 0.22, 7, []);
  }

  const T = Object.fromEntries(JOINTS.map((k) => [k, V()]));
  const joints = { haR: V(), haL: V(), neck: V(), web: V(), gripL: V(), gripR: V() }; // web: inside of the right wrist
  const pole = V(), up = V(), full = Q(), roll = Q(), H = {}, thumb = new THREE.Vector3(0, 0, 1);
  const right = new THREE.Vector3(1, 0, 0), sh = V(), el = V(), ha = V(), tmp = V(), e = new THREE.Euler();
  const place = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
  const PARTS = ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot', 'arm', 'wrist', 'k1', 'k2', 'f1', 'f2', 't1', 't2'];

  return {
    group, joints,
    setGlow: (v) => (u.uGlow.value = v),
    setRim: (hex, k) => u.uRim.value.set(hex).multiplyScalar(k),
    // wind and gravity are in the hero's own space; time drives the cloth
    update(from, to, k, { wind = CALM, gravity = DOWN, time = 0 } = {}) {
      for (const n of JOINTS) T[n].set(lerp(from[n][0], to[n][0], k), lerp(from[n][1], to[n][1], k), lerp(from[n][2], to[n][2], k));
      const pitch = lerp(from.pitch, to.pitch, k), point = lerp(from.point, to.point, k);
      for (const h of HANDS) H[h] = lerp(from[h], to[h], k);
      B.pelvis.position.copy(T.pelvis);
      frameFrom(B.pelvis.quaternion, right, tmp.subVectors(T.chest, T.pelvis));
      B.chest.position.subVectors(restV.chest, restV.pelvis).applyQuaternion(B.pelvis.quaternion).add(T.pelvis);
      frameFrom(B.chest.quaternion, right, tmp.subVectors(T.neck, T.chest));
      B.head.position.subVectors(restV.neck, restV.chest).applyQuaternion(B.chest.quaternion).add(B.chest.position);
      B.head.quaternion.setFromEuler(e.set(pitch, 0, 0));
      joints.neck.copy(B.head.position);
      ['L', 'R'].forEach((s, n) => {
        const [ua, fa, hd, th, sn, fo, ar, wr, k1, k2, f1, f2, t1, t2] = PARTS.map((x) => B[x + s]);
        sh.subVectors(restV['sh' + s], restV.chest).applyQuaternion(B.chest.quaternion).add(B.chest.position);
        // The shoulder blade follows an arm raised overhead
        up.set(0, 1, 0).applyQuaternion(B.chest.quaternion);
        tmp.subVectors(T['ha' + s], sh);
        const far = Math.min(1, tmp.length() / 0.52);
        sh.addScaledVector(tmp.normalize(), 0.032 * far * far * Math.max(0, tmp.dot(up)));
        reachTo(sh, T['ha' + s], T['el' + s], dist('sh' + s, 'el' + s), dist('el' + s, 'ha' + s), el, ha);
        pole.copy(d2); // the way the elbow points
        ua.position.copy(sh); fa.position.copy(el); hd.position.copy(ha);
        aim(ua.quaternion, B.chest.quaternion, 'sh' + s, 'el' + s, sh, el);
        const { u: axis, back, m } = HAND[s];
        hinge(full, 'sh' + s, 'el' + s, sh, el, pole);
        ua.quaternion.slerp(full, 0.4);
        ar.position.copy(sh); ar.quaternion.copy(full);
        hinge(full, 'el' + s, 'ha' + s, el, ha, pole);
        const twist = (q, by) => q.copy(full).multiply(roll.setFromAxisAngle(axis, -m * H['ro' + s] * by));
        twist(fa.quaternion, 0.2);
        twist(wr.quaternion, 0.8); wr.position.copy(el);
        twist(hd.quaternion, 1).multiply(roll.setFromAxisAngle(thumb, m * H['ex' + s]));
        const fist = H['fi' + s], cu = H['cu' + s];
        const child = (b, name, parent, from) => b.position.subVectors(restV[name + s], restV[from + s]).applyQuaternion(parent.quaternion).add(parent === hd ? ha : parent.position);
        for (const [one, two, fold] of [[k1, k2, Math.max(fist, cu * 0.88)], [f1, f2, fist]]) {
          child(one, 'k1', hd, 'ha');
          one.quaternion.copy(hd.quaternion).multiply(roll.setFromAxisAngle(thumb, -m * 1.42 * fold));
          child(two, 'k2', one, 'k1');
          two.quaternion.copy(one.quaternion).multiply(roll.setFromAxisAngle(thumb, -m * 1.65 * fold));
        }
        child(t1, 't1', hd, 'ha');
        t1.quaternion.copy(hd.quaternion).multiply(roll.identity().slerp(HAND[s].thumb[0], fist));
        child(t2, 't2', t1, 't1');
        t2.quaternion.copy(t1.quaternion).multiply(roll.identity().slerp(HAND[s].thumb[1], fist));
        joints['grip' + s].copy(HAND[s].grip).applyQuaternion(hd.quaternion).add(ha);
        if (s === 'R') joints.web.copy(back).multiplyScalar(-0.034).applyQuaternion(wr.quaternion).add(ha);
        joints['ha' + s].copy(ha);
        sh.subVectors(restV['hip' + s], restV.pelvis).applyQuaternion(B.pelvis.quaternion).add(T.pelvis);
        reachTo(sh, T['ft' + s], T['kn' + s], dist('hip' + s, 'kn' + s), dist('kn' + s, 'ft' + s), el, ha);
        th.position.copy(sh); sn.position.copy(el); fo.position.copy(ha);
        aim(th.quaternion, B.pelvis.quaternion, 'hip' + s, 'kn' + s, sh, el);
        aim(sn.quaternion, th.quaternion, 'kn' + s, 'ft' + s, el, ha);
        flat.setFromEuler(e.set(0, s === 'L' ? 0.3 : -0.3, 0));
        fo.quaternion.copy(sn.quaternion).multiply(turn.setFromAxisAngle(right, 0.75)).slerp(flat, 1 - point);
        legs[n * 2].a.copy(sh); legs[n * 2].b.copy(el); legs[n * 2 + 1].a.copy(el); legs[n * 2 + 1].b.copy(ha);
      });
      if (!cloths.length) return;
      torso.a.copy(B.pelvis.position); torso.b.copy(B.chest.position);
      for (const c of cloths) {
        place.compose(c.bone.position, c.bone.quaternion, one).multiply(m4.makeTranslation(tmp.copy(c.from).negate()));
        c.cloth.update(time, place, c.pinned, wind, gravity, c.colliders);
      }
    },
  };
}
