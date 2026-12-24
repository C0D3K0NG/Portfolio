// Threadline: an original hero. Hooded short jacket, wrapped forearms, a smooth
// mask with one angled line of light, and a long torn amber scarf.
import * as THREE from 'three';
import { lerp } from './util.js';

export const AMBER = new THREE.Color('#ffa630');

// Joint positions in metres, facing +z. Missing right-side joints mirror the left.
const pose = (p) => {
  for (const j of ['sh', 'el', 'ha', 'hip', 'kn', 'ft'])
    p[j + 'R'] ??= [-p[j + 'L'][0], p[j + 'L'][1], p[j + 'L'][2]];
  return p;
};
export const POSES = {
  seated: pose({
    pelvis: [0, 0.5, 0], chest: [0, 0.95, 0.03], neck: [0, 1.13, 0.06], head: [0, 1.29, 0.1], pitch: 0.12,
    shL: [0.2, 1.04, 0.04], elL: [0.3, 0.78, 0.18], haL: [0.15, 0.79, 0.46],
    hipL: [0.1, 0.5, 0], knL: [0.15, 0.52, 0.44], ftL: [0.15, 0.06, 0.42],
  }),
  crouch: pose({
    pelvis: [0, 0.4, -0.14], chest: [0, 0.78, 0.1], neck: [0, 0.94, 0.21], head: [0, 1.08, 0.29], pitch: 0.3,
    shL: [0.2, 0.86, 0.13], elL: [0.36, 0.66, 0.34], haL: [0.3, 0.5, 0.56],
    elR: [-0.31, 0.5, 0.32], haR: [-0.12, 0.08, 0.4],
    hipL: [0.1, 0.4, -0.12], knL: [0.32, 0.58, 0.3], ftL: [0.24, 0.06, 0.08],
    knR: [-0.28, 0.42, 0.3], ftR: [-0.24, 0.06, -0.06],
  }),
  dive: pose({
    pelvis: [0, 0, 0], chest: [0, -0.42, 0.1], neck: [0, -0.6, 0.18], head: [0, -0.74, 0.27], pitch: 1.15,
    shL: [0.2, -0.5, 0.1], elL: [0.45, -0.34, -0.02], haL: [0.6, -0.08, -0.06],
    hipL: [0.1, 0.02, 0], knL: [0.16, 0.42, 0.12], ftL: [0.17, 0.82, -0.08],
    knR: [-0.14, 0.34, 0.22], ftR: [-0.16, 0.66, -0.06],
  }),
  reach: pose({
    pelvis: [0, 0, 0], chest: [0, -0.4, 0.14], neck: [0, -0.56, 0.24], head: [0, -0.68, 0.34], pitch: 0.95,
    shL: [0.2, -0.47, 0.12], elL: [0.47, -0.36, -0.04], haL: [0.66, -0.12, -0.12],
    elR: [-0.3, -0.66, 0.36], haR: [-0.16, -0.86, 0.6],
    hipL: [0.1, 0.02, 0], knL: [0.18, 0.4, 0.16], ftL: [0.2, 0.78, -0.06],
    knR: [-0.14, 0.26, 0.28], ftR: [-0.17, 0.58, 0.02],
  }),
};

// Adds a coloured edge light so the figure reads against a dark city
function rimMaterial(color, rim, power = 2.6) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1 });
  const uRim = { value: new THREE.Color(rim) };
  m.userData.rim = uRim;
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = uRim;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight += uRim * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), ${power.toFixed(1)});
        #include <opaque_fragment>`
      );
  };
  return m;
}

const UP = new THREE.Vector3(0, 1, 0);
const dir = new THREE.Vector3();
export function stretch(mesh, a, b, r = 1) {
  dir.subVectors(b, a);
  const len = Math.max(dir.length(), 1e-4);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.divideScalar(len));
  mesh.scale.set(r, len, r);
}

export function createHero({ masked = true, scarf = true } = {}) {
  const group = new THREE.Group();
  const cloth = rimMaterial('#15161a', '#50545e');
  const jacket = rimMaterial('#24262b', '#666b76');
  const wrap = rimMaterial('#494a4e', '#666b76');
  const skin = rimMaterial('#3a2a22', '#50545e');
  const glow = new THREE.MeshBasicMaterial({ color: AMBER.clone().multiplyScalar(2.6) });

  const J = {};
  for (const k in POSES.crouch) if (k !== 'pitch') J[k] = new THREE.Vector3();

  // Limbs: tapered unit-height cylinders stretched between joints, with ball joints
  const parts = [];
  const limb = (a, b, r0, r1, mat) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 1, 14), mat);
    group.add(mesh);
    parts.push([mesh, a, b]);
  };
  const balls = [];
  const ball = (j, r, mat, sx = 1, sy = 1, sz = 1) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat);
    mesh.scale.set(sx, sy, sz);
    group.add(mesh);
    balls.push([mesh, j]);
  };
  limb('pelvis', 'chest', 0.135, 0.19, jacket);
  limb('chest', 'neck', 0.18, 0.075, jacket);
  limb('chest', 'pelvis', 0.175, 0.225, jacket); // flared jacket hem
  ball('neck', masked ? 0.1 : 0.115, jacket, 1.15, 0.8, 1);
  ball('chest', 0.19, jacket, 1.08, 0.85, 0.85);
  ball('pelvis', 0.145, cloth);
  for (const s of ['L', 'R']) {
    limb('chest', 'sh' + s, 0.13, 0.08, jacket);
    limb('sh' + s, 'el' + s, 0.076, 0.056, jacket);
    limb('el' + s, 'ha' + s, 0.058, 0.04, masked ? wrap : jacket);
    limb('hip' + s, 'kn' + s, 0.098, 0.068, cloth);
    limb('kn' + s, 'ft' + s, 0.07, 0.046, cloth);
    ball('sh' + s, 0.082, jacket);
    ball('el' + s, 0.057, jacket);
    ball('ha' + s, 0.05, masked ? wrap : skin);
    ball('kn' + s, 0.069, cloth);
    ball('ft' + s, 0.066, cloth, 0.8, 0.65, 1.7);
  }

  // Glowing threads: two coils per forearm and one seam down each thigh
  const coils = [];
  const seams = [];
  if (masked) {
    for (const s of ['L', 'R']) {
      for (const k of [0.3, 0.48, 0.66]) {
        const c = new THREE.Mesh(new THREE.TorusGeometry(lerp(0.062, 0.046, k), 0.0045, 6, 24), glow);
        group.add(c);
        coils.push([c, 'el' + s, 'ha' + s, k]);
      }
      const seam = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1, 6), glow);
      group.add(seam);
      seams.push([seam, 'hip' + s, 'kn' + s, s === 'L' ? 1 : -1]);
    }
  }

  // Head
  const head = new THREE.Group();
  group.add(head);
  if (masked) {
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 18), rimMaterial('#07080a', '#30343c', 3.2));
    face.scale.set(0.88, 1.18, 0.98);
    head.add(face);
    // Hood: a sphere shell left open at the front, drawn to a soft point at the back
    const g = new THREE.SphereGeometry(0.137, 32, 22, Math.PI * 0.5 + 0.72, Math.PI * 2 - 1.44, 0, Math.PI * 0.82);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), z = p.getZ(i);
      // Deep brim in front, long peak behind
      p.setZ(i, z < 0 ? z * (1.2 + Math.max(0, y + 0.03) * 7) : z * 1.12);
      p.setX(i, p.getX(i) * (y < 0 ? 1.12 : 1));
      if (y > 0.04) p.setY(i, y * 1.2 - Math.max(0, -z) * 0.25);
    }
    g.computeVertexNormals();
    jacket.side = THREE.DoubleSide;
    head.add(new THREE.Mesh(g, jacket));
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.0085, 0.012), glow);
    line.position.set(0, 0.018, 0.098);
    line.rotation.z = -0.3;
    head.add(line);
  } else {
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 18), skin);
    skull.scale.set(0.88, 1.15, 1);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.113, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.58), cloth);
    hair.position.set(0, 0.018, -0.012);
    hair.rotation.x = -0.35;
    head.add(skull, hair);
  }

  // Scarf ribbon with a ragged end
  const N = 30;
  let ribbon;
  if (scarf) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3));
    const idx = [];
    for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({
      color: '#e3a030', emissive: '#93620f', emissiveIntensity: 0.5, roughness: 0.85, side: THREE.DoubleSide,
    });
    ribbon = new THREE.Mesh(g, mat);
    ribbon.frustumCulled = false;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.04, 10, 24), mat);
    group.add(ribbon, collar);
    balls.push([collar, 'neck']);
    collar.rotation.x = Math.PI / 2 - 0.5;
  }

  const tmp = new THREE.Vector3();
  return {
    group,
    joints: J,
    setGlow: (v) => glow.color.copy(AMBER).multiplyScalar(v),
    setRim: (hex, k) => [cloth, jacket, wrap, skin].forEach((m) => m.userData.rim.value.set(hex).multiplyScalar(k)),
    // wind: direction the scarf streams; time: drives its flutter
    update(from, to, k, wind, time, flutter = 1) {
      for (const n in J) J[n].set(...from[n].map((v, i) => lerp(v, to[n][i], k)));
      for (const [m, a, b] of parts) stretch(m, J[a], J[b]);
      for (const [m, j] of balls) m.position.copy(J[j]);
      for (const [m, a, b, f] of coils) {
        m.position.lerpVectors(J[a], J[b], f);
        dir.subVectors(J[b], J[a]).normalize();
        m.quaternion.setFromUnitVectors(tmp.set(0.22, 0, 0.97).normalize(), dir);
      }
      for (const [m, a, b, side] of seams) {
        stretch(m, J[a], J[b]);
        m.position.x += side * 0.082;
      }
      head.position.copy(J.head);
      head.rotation.x = lerp(from.pitch, to.pitch, k);
      if (!ribbon) return;
      const p = ribbon.geometry.attributes.position;
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        const w = 0.075 * (1 - s * 0.35) * (i === N ? 0.25 : 1) + (i > N - 9 ? Math.sin(i * 2.7) * 0.018 : 0);
        const amp = 0.24 * s * flutter;
        const x = J.neck.x + wind.x * s + Math.sin(time * 7 - s * 8) * amp;
        const y = J.neck.y + wind.y * s + Math.sin(time * 5.3 - s * 6 + 1) * amp * 0.75;
        const z = J.neck.z - 0.08 + wind.z * s + Math.cos(time * 6.1 - s * 7) * amp * 0.5;
        const twist = Math.sin(time * 3 - s * 5) * 0.9 * s;
        p.setXYZ(i * 2, x - Math.cos(twist) * w, y - Math.sin(twist) * w, z);
        p.setXYZ(i * 2 + 1, x + Math.cos(twist) * w, y + Math.sin(twist) * w, z);
      }
      p.needsUpdate = true;
      ribbon.geometry.computeVertexNormals();
    },
  };
}
