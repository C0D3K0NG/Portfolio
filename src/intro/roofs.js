// What makes one tower different from the next above the walls: stepped tops, pointed roofs, water tanks, lit crowns and warning lights.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Seeds below zero have no windows: -1 plain, -2 lit gold from below, -3 a red light that blinks
export const mark = (b, rnd) => (b.seed = b.light ? -3 : b.gold ? -2 : b.plain ? -1 : rnd());

function shapes() {
  const flat = (g) => { g = g.toNonIndexed(); g.computeVertexNormals(); g.deleteAttribute('uv'); return g; };
  const point = flat(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4));
  // A wooden tank on four legs, one unit tall and wide
  const leg = (x, z) => flat(new THREE.BoxGeometry(0.07, 0.34, 0.07).translate(x, -0.33, z));
  const tank = mergeGeometries([
    flat(new THREE.CylinderGeometry(0.46, 0.46, 0.5, 12).translate(0, 0.05, 0)), flat(new THREE.ConeGeometry(0.52, 0.2, 12).translate(0, 0.4, 0)),
    leg(-0.28, -0.28), leg(0.28, -0.28), leg(-0.28, 0.28), leg(0.28, 0.28),
  ]);
  return { point, tank };
}

// Adds to the list of boxes, and gives back the pointed roofs and tanks, which are not boxes
export function topOff(boxes, rnd) {
  const caps = { point: [], tank: [] }, crowns = boxes.filter((b) => !b.plain && !b.y && b.w < 15.5);
  const tall = new Set(crowns.map((b) => `${Math.round(b.x / 29)},${Math.round(b.z / 29)}`));
  const roof = (b, top, high, gold) => caps.point.push({ x: b.x, z: b.z, w: b.w + 0.8, d: b.d + 0.8, h: high, y: top, plain: true, gold });
  const lamp = (x, y, z) => boxes.push({ x, z, w: 0.34, d: 0.34, h: 0.34, y, light: true, plain: true });
  const mast = (b, y, h) => { boxes.push({ x: b.x, z: b.z, w: 0.26, d: 0.26, h, y, plain: true }); lamp(b.x, y + h, b.z); };
  for (const b of crowns) {
    const kind = rnd(), gold = rnd() > 0.45;
    if (kind < 0.36) {
      // One more step, then a point
      const up = { x: b.x, z: b.z, w: b.w * 0.62, d: b.d * 0.62, h: 7 + rnd() * 9, y: b.h };
      boxes.push(up, { ...up, w: up.w + 0.7, d: up.d + 0.7, h: 0.7, y: b.h + up.h, plain: true, gold });
      roof(up, b.h + up.h + 0.7, 6 + rnd() * 7, gold);
      mast(b, b.h + up.h + 5, 8 + rnd() * 5);
    } else if (kind < 0.56) { roof(b, b.h + 0.6, 5 + rnd() * 6, gold); mast(b, b.h + 5, 7); }
    else if (kind < 0.8) {
      // A flat crown behind a lit screen
      for (const s of [-1, 1]) {
        boxes.push({ x: b.x + (s * b.w) / 2, z: b.z, w: 0.5, d: b.d, h: 4.5, y: b.h, plain: true, gold: true });
        boxes.push({ x: b.x, z: b.z + (s * b.d) / 2, w: b.w, d: 0.5, h: 4.5, y: b.h, plain: true, gold: true });
      }
      mast(b, b.h, 12 + rnd() * 6);
    } else lamp(b.x, b.h + 0.7, b.z);
  }
  for (const b of boxes.filter((v) => !v.plain && !v.y && v.w > 16 && v.w < 30)) {
    if (tall.has(`${Math.round(b.x / 29)},${Math.round(b.z / 29)}`) || rnd() < 0.45) continue;
    const s = 4 + rnd() * 1.8;
    caps.tank.push({ x: b.x + (rnd() < 0.5 ? -1 : 1) * b.w * 0.24, z: b.z + (rnd() - 0.5) * b.d * 0.5, w: s, d: s, h: s * 1.35, y: b.h + 0.6, plain: true });
  }
  return caps;
}

const m4 = new THREE.Matrix4();
export function capMeshes(caps, material) {
  const geo = shapes();
  return Object.keys(geo).filter((k) => caps[k].length).map((k) => {
    const list = caps[k], mesh = new THREE.InstancedMesh(geo[k], material, list.length);
    list.forEach((b, i) => mesh.setMatrixAt(i, m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y + b.h / 2, b.z)));
    geo[k].setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(list.map((b) => mark(b))), 1));
    mesh.frustumCulled = false;
    return mesh;
  });
}
