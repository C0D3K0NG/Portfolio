// Threadline: an original hero. Peaked hood, short charcoal jacket, wrapped forearms,
// a smooth mask with one angled line of light, and a long amber scarf.
// The body is sculpted by scripts/build-hero.mjs; the suit's detail is drawn in the shader.
import * as THREE from 'three';
import { REST, BONES } from './rig.js';
import { lerp } from './util.js';

export const AMBER = new THREE.Color('#ffa630');

// Joint targets in metres, facing +z. Missing right-side joints mirror the left.
// point: 0 keeps the feet flat, 1 points the toes.
const pose = (p) => {
  for (const j of ['el', 'ha', 'kn', 'ft']) p[j + 'R'] ??= [-p[j + 'L'][0], p[j + 'L'][1], p[j + 'L'][2]];
  return p;
};
export const POSES = {
  seated: pose({
    pelvis: [0, 0.55, 0], chest: [0, 0.83, 0.03], neck: [0, 1.08, 0.09], pitch: 0.2, point: 0,
    elL: [0.34, 0.78, 0.12], haL: [0.15, 0.82, 0.38], knL: [0.16, 0.6, 0.5], ftL: [0.15, 0.09, 0.4],
  }),
  crouch: pose({
    pelvis: [0, 0.36, -0.16], chest: [0, 0.6, 0.0], neck: [0, 0.8, 0.17], pitch: 0.16, point: 0,
    elL: [0.42, 0.62, 0.3], haL: [0.3, 0.53, 0.5],
    elR: [-0.36, 0.44, 0.26], haR: [-0.13, 0.15, 0.4],
    knL: [0.36, 0.7, 0.34], ftL: [0.22, 0.085, 0.1],
    knR: [-0.4, 0.42, 0.36], ftR: [-0.2, 0.085, -0.02],
  }),
  dive: pose({
    pelvis: [0, 0, 0], chest: [0, -0.27, 0.07], neck: [0, -0.5, 0.19], pitch: 1.2, point: 1,
    elL: [0.48, -0.4, -0.02], haL: [0.62, -0.16, -0.06],
    knL: [0.18, 0.36, 0.16], ftL: [0.18, 0.74, -0.04],
    knR: [-0.16, 0.24, 0.32], ftR: [-0.17, 0.56, 0.02],
  }),
  reach: pose({
    pelvis: [0, 0, 0], chest: [0, -0.26, 0.1], neck: [0, -0.47, 0.24], pitch: 1.0, point: 1,
    elL: [0.5, -0.4, -0.04], haL: [0.68, -0.18, -0.1],
    elR: [-0.32, -0.56, 0.36], haR: [-0.2, -0.74, 0.62],
    knL: [0.2, 0.34, 0.2], ftL: [0.21, 0.7, -0.02],
    knR: [-0.16, 0.16, 0.36], ftR: [-0.18, 0.46, 0.1],
  }),
};

let body;
export async function loadHero(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load the hero (${res.status})`);
  const buf = await res.arrayBuffer();
  const [nv, ni] = new Uint32Array(buf, 0, 2);
  const packed = new Int16Array(buf, 8, nv * 4);
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = (packed[i * 4 + k] / 32767) * 2;
  let o = 8 + nv * 8;
  const g = new THREE.BufferGeometry();
  const bytes = (name, Type, normalized) => {
    g.setAttribute(name, new THREE.BufferAttribute(new Type(buf, o, nv * 4), 4, normalized));
    o += nv * 4;
  };
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  bytes('normal', Int8Array, true);
  bytes('region', Uint8Array, true);
  bytes('skinIndex', Uint8Array, false);
  bytes('skinWeight', Uint8Array, true);
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, ni), 1));
  body = g;
}

const v3 = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(',')})`;
function suitMaterial(glow, rim) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = glow;
    s.uniforms.uRim = rim;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 region; varying vec3 vR; varying vec4 vReg;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position; vReg = region;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vR; varying vec4 vReg; uniform float uGlow; uniform vec3 uRim;
        float sh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
        float sn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(sh(i),sh(i+vec3(1,0,0)),f.x),mix(sh(i+vec3(0,1,0)),sh(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(sh(i+vec3(0,0,1)),sh(i+vec3(1,0,1)),f.x),mix(sh(i+vec3(0,1,1)),sh(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
        float ln(float d, float w){ float e = fwidth(d); return 1.-smoothstep(w-e, w+e, abs(d)); }
        float groove(float d){ return -smoothstep(.0045,.0,abs(d)); }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 q = vec3(abs(vR.x), vR.yz);
        vec4 rw = fwidth(vReg)*.8+.001;
        vec4 rg = smoothstep(.5-rw, .5+rw, vReg);
        float jk = 1.-max(max(rg.x,rg.y),max(rg.z,rg.w));
        // Fades fine detail out before it can shimmer at a distance
        float near = 1.-smoothstep(.0012,.004,length(fwidth(vR)));
        float grain = sn(vR*vec3(420.));
        float weave = sin(vR.x*1500.)*sin(vR.y*1500.);
        float wear = sn(vR*9.)*.6+sn(vR*27.)*.4;

        // Jacket: matte shell, lighter yoke and side panels, sewn seams
        vec3 ax = normalize(${v3(REST.elL)}-${v3(REST.shL)});
        float up = dot(q-${v3(REST.shL)}, ax);
        float arm = step(.2, q.x);
        float yoke = q.y-(1.395-q.x*.32-(vR.z<0.?.03:0.));
        float side = q.x-(.098+.05*smoothstep(1.0,1.36,q.y));
        float hoodOn = smoothstep(1.51,1.53,vR.y);
        float torso = (1.-arm)*(1.-hoodOn);
        vec3 col = vec3(.021,.023,.028);
        col = mix(col, vec3(.05,.053,.061), torso*smoothstep(-.001,.001,yoke));
        col = mix(col, vec3(.034,.036,.043), torso*smoothstep(-.001,.001,side)*step(yoke,0.));
        col = mix(col, vec3(.04,.043,.05), arm*step(.105,up)*step(up,.2));
        float bump = groove(yoke)*torso + groove(side)*torso*step(yoke,0.) + groove(vR.x)*(1.-hoodOn*step(0.,vR.z))*(1.-arm);
        bump += arm*(groove(up-.105)+groove(up-.2)) + groove(vR.y-1.052)*torso;
        bump += step(vR.y,1.05)*(1.-arm)*sin(atan(vR.x,vR.z)*110.)*.35*near;
        bump += (sn(vR*vec3(30.,60.,30.))-.5)*.5 + weave*.28*near;
        float rough = .62+.2*wear;

        // Trousers, boots, wraps and mask
        vec3 tc = vec3(.019,.02,.023);
        float tb = groove(q.x-.165+.05*(vR.y-.5))*step(.5,vR.y) + groove(vR.y-.585) + groove(vR.y-.42)
                 + (sn(vR*vec3(26.,70.,26.))-.5)*.8 + weave*.14*near;
        col = mix(col, tc, rg.x); bump = mix(bump, tb, rg.x); rough = mix(rough, .86, rg.x);
        float strap = sin(vR.y*150.);
        vec3 bc = mix(vec3(.012), vec3(.045,.04,.036), smoothstep(.2,.4,strap)*step(.1,vR.y)*step(vR.y,.29));
        col = mix(col, bc, rg.y); rough = mix(rough, .34+.2*wear, rg.y);
        bump = mix(bump, smoothstep(.1,.5,strap)*step(.09,vR.y)*1.2+(grain-.5)*.3*near, rg.y);
        vec3 fx = ${v3(REST.haL)}-${v3(REST.elL)};
        float fl = length(fx); vec3 fd = fx/fl; vec3 fp = q-${v3(REST.elL)};
        float ft = dot(fp,fd)/fl;
        vec3 fo = fp-fd*ft*fl;
        float turn = fract(ft*9.+atan(fo.z,dot(fo,vec3(-fd.y,fd.x,0.)))/6.2832);
        vec3 wc = mix(vec3(.115,.104,.09), vec3(.2,.183,.158), turn)*(.75+.4*wear);
        float palm = smoothstep(1.,1.04,ft);
        wc = mix(wc, vec3(.028,.028,.031), palm);
        col = mix(col, wc, rg.z); rough = mix(rough, .92-.3*palm, rg.z);
        bump = mix(bump, mix(turn*1.5+weave*.35*near, (grain-.5)*.4*near, palm), rg.z);
        col = mix(col, vec3(.006,.007,.009), rg.w); rough = mix(rough, .2, rg.w); bump = mix(bump, 0., rg.w);
        // Rain: darkened cloth with small beads that catch the light
        float bead = smoothstep(.7,.82,sn(vR*230.))*near*(1.-rg.w);
        float soaked = smoothstep(.35,.75,sn(vR*vec3(11.,5.,11.)+4.));
        rough = mix(rough, rough*.55, soaked*.8); rough = mix(rough, .08, bead);
        bump += bead*1.3;
        col *= (.75+.5*wear)*(1.-.25*soaked);
        diffuseColor.rgb = col;

        // Threads of light: mask line, three crossing threads on the chest, forearm coils, side seams
        float lit = 0.;
        lit += rg.w*step(.05,vR.z)*(1.-smoothstep(.0033,.0052,seg(vR.xy,vec2(-.057,1.668),vec2(.057,1.634))))*1.5;
        float front = jk*step(.03,vR.z)*torso;
        float knot = min(seg(vR.xy,vec2(-.056,1.375),vec2(.048,1.292)), min(seg(vR.xy,vec2(.056,1.375),vec2(-.048,1.292)), seg(vR.xy,vec2(-.064,1.318),vec2(.064,1.342))));
        lit += front*ln(knot,.0022);
        lit += jk*ln(yoke,.0011)*torso*.35;
        for(int i=0;i<3;i++) lit += rg.z*(1.-palm)*ln(ft-.3-float(i)*.2-.03*sin(atan(fo.z,fo.y)),.0085);
        lit += jk*arm*ln(up-.205,.0016)*.6;
        lit += rg.x*step(.09,q.x)*ln(vR.z-.004,.0018)*step(.36,vR.y)*step(vR.y,.86)*.7;`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float hgt = bump*.0011;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy,normal), r2 = cross(normal,sx);
          float det = dot(sx,r1);
          vec3 gr = sign(det)*(dFdx(hgt)*r1+dFdy(hgt)*r2);
          normal = normalize(max(abs(det),1e-9)*normal-gr);
        }`
      )
      .replace(
        '#include <opaque_fragment>',
        `float fres = pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.5);
        outgoingLight += uRim*fres*(.35+.65*smoothstep(-.4,.7,normal.y));
        outgoingLight += vec3(1.,.44,.1)*lit*uGlow;
        #include <opaque_fragment>`
      );
  };
  return m;
}

/* ---------- Skeleton maths ---------- */
const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const restV = Object.fromEntries(Object.entries(REST).map(([k, v]) => [k, new THREE.Vector3(...v)]));
const dist = (a, b) => restV[a].distanceTo(restV[b]);
const m4 = new THREE.Matrix4(), bx = V(), by = V(), bz = V(), d1 = V(), d2 = V(), swing = Q(), flat = Q();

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
  q.copy(parent).premultiply(swing.setFromUnitVectors(d1, d2));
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

const UP = new THREE.Vector3(0, 1, 0);
const dir = V();
export function stretch(mesh, a, b, r = 1) {
  dir.subVectors(b, a);
  const len = Math.max(dir.length(), 1e-4);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.divideScalar(len));
  mesh.scale.set(r, len, r);
}

const SEG = 56, WIDE = 6;
export function createHero({ masked = true, shadows = false } = {}) {
  const group = new THREE.Group();
  const glow = { value: masked ? 2.4 : 0 };
  const rim = { value: new THREE.Color('#3b5a60') };
  const mesh = new THREE.SkinnedMesh(body, suitMaterial(glow, rim));
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = shadows;
  const bones = BONES.map(() => new THREE.Bone());
  const B = Object.fromEntries(BONES.map((b, i) => [b.name, bones[i]]));
  mesh.add(...bones);
  mesh.bind(
    new THREE.Skeleton(bones, BONES.map((b) => new THREE.Matrix4().makeTranslation(restV[b.from].clone().negate()))),
    new THREE.Matrix4()
  );
  group.add(mesh);

  // Scarf: a wrapped collar plus one long ribbon with folds across its width
  let ribbon, collar;
  if (masked) {
    const cloth = new THREE.MeshStandardMaterial({ color: '#b5772a', roughness: 0.92, side: THREE.DoubleSide, emissive: '#4a2c08', emissiveIntensity: 0.12 });
    ribbon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, WIDE, SEG), cloth);
    ribbon.frustumCulled = false;
    const t = new THREE.TorusGeometry(0.112, 0.036, 22, 96);
    const p = t.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x);
      const fold = 1 + 0.035 * Math.sin(a * 3 + z * 130) + 0.02 * Math.sin(a * 7 - z * 190);
      p.setXYZ(i, x * fold * 1.02, y * fold * 0.94, z * 1.35 + 0.012 * Math.sin(a * 2 + 0.6));
    }
    t.rotateX(Math.PI / 2);
    t.computeVertexNormals();
    collar = new THREE.Mesh(t, cloth);
    ribbon.castShadow = collar.castShadow = collar.receiveShadow = shadows;
    group.add(ribbon, collar);
  }

  const T = Object.fromEntries(['pelvis', 'chest', 'neck', 'elL', 'elR', 'haL', 'haR', 'knL', 'knR', 'ftL', 'ftR'].map((k) => [k, V()]));
  const joints = { haR: V(), neck: V() };
  const right = new THREE.Vector3(1, 0, 0);
  const sh = V(), el = V(), ha = V(), tmp = V(), e = new THREE.Euler();
  const PARTS = ['upper', 'fore', 'hand', 'thigh', 'shin', 'foot'];

  return {
    group, joints,
    setGlow: (v) => (glow.value = v),
    setRim: (hex, k) => rim.value.set(hex).multiplyScalar(k),
    // wind: direction the scarf streams; time: drives its flutter
    update(from, to, k, wind, time, flutter = 1) {
      for (const n in T) T[n].set(lerp(from[n][0], to[n][0], k), lerp(from[n][1], to[n][1], k), lerp(from[n][2], to[n][2], k));
      const pitch = lerp(from.pitch, to.pitch, k), point = lerp(from.point, to.point, k);

      B.pelvis.position.copy(T.pelvis);
      frameFrom(B.pelvis.quaternion, right, tmp.subVectors(T.chest, T.pelvis));
      B.chest.position.subVectors(restV.chest, restV.pelvis).applyQuaternion(B.pelvis.quaternion).add(T.pelvis);
      frameFrom(B.chest.quaternion, right, tmp.subVectors(T.neck, T.chest));
      B.head.position.subVectors(restV.neck, restV.chest).applyQuaternion(B.chest.quaternion).add(B.chest.position);
      B.head.quaternion.setFromEuler(e.set(pitch, 0, 0));
      joints.neck.copy(B.head.position);

      for (const s of ['L', 'R']) {
        const [ua, fa, hd, th, sn, fo] = PARTS.map((n) => B[n + s]);
        sh.subVectors(restV['sh' + s], restV.chest).applyQuaternion(B.chest.quaternion).add(B.chest.position);
        reachTo(sh, T['ha' + s], T['el' + s], dist('sh' + s, 'el' + s), dist('el' + s, 'ha' + s), el, ha);
        ua.position.copy(sh); fa.position.copy(el); hd.position.copy(ha);
        aim(ua.quaternion, B.chest.quaternion, 'sh' + s, 'el' + s, sh, el);
        aim(fa.quaternion, ua.quaternion, 'el' + s, 'ha' + s, el, ha);
        hd.quaternion.copy(fa.quaternion);
        if (s === 'R') joints.haR.copy(ha);

        sh.subVectors(restV['hip' + s], restV.pelvis).applyQuaternion(B.pelvis.quaternion).add(T.pelvis);
        reachTo(sh, T['ft' + s], T['kn' + s], dist('hip' + s, 'kn' + s), dist('kn' + s, 'ft' + s), el, ha);
        th.position.copy(sh); sn.position.copy(el); fo.position.copy(ha);
        aim(th.quaternion, B.pelvis.quaternion, 'hip' + s, 'kn' + s, sh, el);
        aim(sn.quaternion, th.quaternion, 'kn' + s, 'ft' + s, el, ha);
        flat.setFromEuler(e.set(0, s === 'L' ? 0.35 : -0.35, 0));
        fo.quaternion.copy(sn.quaternion).multiply(swing.setFromAxisAngle(right, 0.75)).slerp(flat, 1 - point);
      }
      if (!ribbon) return;

      collar.position.set(0, -0.012, 0.004).applyQuaternion(B.chest.quaternion).add(B.head.position);
      collar.quaternion.copy(B.chest.quaternion).slerp(B.head.quaternion, 0.35);
      tmp.set(0.035, 0, -0.115).applyQuaternion(collar.quaternion).add(collar.position);
      const p = ribbon.geometry.attributes.position;
      for (let i = 0; i <= SEG; i++) {
        const s = i / SEG;
        const amp = 0.22 * s * flutter;
        const cx = tmp.x + wind.x * s + Math.sin(time * 7 - s * 8) * amp;
        const cy = tmp.y + wind.y * s + Math.sin(time * 5.3 - s * 6 + 1) * amp * 0.75;
        const cz = tmp.z + wind.z * s + Math.cos(time * 6.1 - s * 7) * amp * 0.5;
        const twist = 0.5 + Math.sin(time * 3 - s * 5) * 0.8 * s;
        const ct = Math.cos(twist), st = Math.sin(twist);
        const half = lerp(0.05, 0.095, Math.min(1, s * 3)) * (1 - s * 0.25);
        for (let j = 0; j <= WIDE; j++) {
          const u = (j / WIDE) * 2 - 1;
          const fold = Math.sin(u * 5.2 + s * 9 + time * 2) * 0.016 * (1 - s * 0.4);
          // Frayed end: strips finish at different lengths
          const cut = i > SEG - 5 ? (((j * 37) % 7) / 7) * 0.06 * ((i - SEG + 5) / 5) : 0;
          p.setXYZ(i * (WIDE + 1) + j, cx + ct * u * half - st * fold - wind.x * cut, cy + st * u * half + ct * fold - wind.y * cut, cz + fold * 0.8 - wind.z * cut);
        }
      }
      p.needsUpdate = true;
      ribbon.geometry.computeVertexNormals();
    },
  };
}
