// What makes one tower different from the next above the walls: stepped tops, pointed roofs, a great dome, water tanks, lit crowns and warning lights.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Seeds below zero have no rooms: -1 plain, -2 lit gold from below, -3 a red light that blinks, -4 helipad, -5 limestone, -6 lit spire, -7 weathered wood, -8 old copper, -9 the great dome.
// b.of: the tower a piece stands on, so one building is one material from the pavement to the point
const STONE = (r) => (Math.floor(r * 22) + 0.52 + 0.16 * r) / 23; // a seed the walls read as limestone
const stony = (s) => s >= 0 && (s * 23) % 1 > 0.5 && (s * 23) % 1 <= 0.7;
export function mark(b, rnd = () => 0) {
  if (b.seed !== undefined) return b.seed;
  const r = rnd(), under = b.of ? mark(b.of, () => r) : -1;
  b.seed = b.as ?? (b.light ? -3 : b.gold ? -2 : b.plain ? (stony(under) ? -5 : -1) : b.stone ? STONE(r) : b.of ? under : r);
  return b.seed;
}
export const PAD = 13; // every helipad is this wide, which is what its painted lines are measured from

function shapes() {
  const flat = (g) => { g = g.toNonIndexed(); g.computeVertexNormals(); g.deleteAttribute('uv'); return g; };
  const point = flat(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4));
  // A wooden tank on four braced legs, one unit tall and wide, held by iron hoops
  const box = (w, h, d, x, y, z, turn = 0) => flat(new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z));
  const leg = (x, z) => box(0.06, 0.34, 0.06, x, -0.33, z);
  const hoop = (y) => flat(new THREE.CylinderGeometry(0.475, 0.475, 0.022, 14, 1, true).translate(0, y, 0));
  const tank = mergeGeometries([
    flat(new THREE.CylinderGeometry(0.44, 0.46, 0.5, 14).translate(0, 0.05, 0)), flat(new THREE.ConeGeometry(0.52, 0.2, 14).translate(0, 0.4, 0)),
    leg(-0.28, -0.28), leg(0.28, -0.28), leg(-0.28, 0.28), leg(0.28, 0.28), hoop(-0.12), hoop(0.04), hoop(0.2),
    box(0.62, 0.025, 0.03, 0, -0.33, 0.28, 0.45), box(0.62, 0.025, 0.03, 0, -0.33, -0.28, -0.45), box(0.7, 0.03, 0.7, 0, -0.2, 0),
  ]);
  // Art deco: eight sides, drawn in step by step until only a needle is left
  const spire = flat(new THREE.LatheGeometry([[0.5, -0.5], [0.5, -0.36], [0.41, -0.345], [0.41, -0.2], [0.31, -0.185], [0.31, -0.06], [0.21, -0.04], [0.19, 0.06], [0.1, 0.09], [0.07, 0.2], [0.025, 0.24], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 8).rotateY(Math.PI / 8));
  const pad = flat(new THREE.CylinderGeometry(0.5, 0.44, 1, 24));
  // The dome: a round hall, sixteen ribs drawn up to a lantern, and a needle on top
  const round = [];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * 1.45; round.push(new THREE.Vector2(0.485 * Math.cos(a), -0.5 + 0.74 * Math.sin(a))); }
  const shell = new THREE.LatheGeometry([...round, new THREE.Vector2(0.075, 0.25), new THREE.Vector2(0.075, 0.34), new THREE.Vector2(0.09, 0.345), new THREE.Vector2(0.03, 0.4), new THREE.Vector2(0.008, 0.42), new THREE.Vector2(0, 0.5)], 48);
  const at = shell.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i), k = Math.round((Math.atan2(z, x) / Math.PI) * 24) % 3 === 0 && at.getY(i) < 0.24 ? 1.03 : 1;
    at.setX(i, x * k); at.setZ(i, z * k);
  }
  const dome = flat(shell), drum = flat(new THREE.CylinderGeometry(0.5, 0.5, 1, 48));
  return { point, tank, spire, pad, dome, drum };
}

// Adds to the list of boxes, and gives back the shapes that are not boxes
export function topOff(boxes, rnd) {
  const caps = { point: [], tank: [], spire: [], pad: [], dome: [], drum: [] }, ground = boxes.filter((b) => !b.plain && !b.y), crowns = ground.filter((b) => b.w < 15.5);
  const cell = (b) => `${Math.round(b.x / 29)},${Math.round(b.z / 29)}`, base = new Map();
  for (const b of ground) if (b.w > 16 && b.w < 30) base.set(cell(b), b);
  const tall = new Set(crowns.map(cell));
  const roof = (b, top, high, gold) => caps.point.push({ x: b.x, z: b.z, w: b.w + 0.8, d: b.d + 0.8, h: high, y: top, as: gold ? -2 : -8 });
  const lamp = (x, y, z) => boxes.push({ x, z, w: 0.34, d: 0.34, h: 0.34, y, light: true, plain: true });
  const mast = (b, y, h) => { boxes.push({ x: b.x, z: b.z, w: 0.26, d: 0.26, h, y, plain: true }); lamp(b.x, y + h, b.z); };
  // One step back: a smaller storey block with its own cornice. Gives back the block to build on
  const step = (b, top, k, h, gold) => {
    const up = { x: b.x, z: b.z, w: b.w * k, d: b.d * k, h, y: top, of: b };
    boxes.push(up, { ...up, w: up.w + 0.7, d: up.d + 0.7, h: 0.7, y: top + h - 0.1, plain: true, gold, of: b });
    return up;
  };
  // Upright fins at the corners, as on the towers of the thirties
  const fins = (b, top, h) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) boxes.push({ x: b.x + (x * b.w) / 2, z: b.z + (z * b.d) / 2, w: 0.9, d: 0.9, h, y: top, plain: true, as: -5 });
  };
  const helipad = (b, top) => {
    boxes.push({ x: b.x, z: b.z, w: PAD * 0.5, d: PAD * 0.5, h: 1.6, y: top, plain: true });
    caps.pad.push({ x: b.x, z: b.z, w: PAD, d: PAD, h: 0.6, y: top + 1.6, as: -4 });
  };
  const barrel = (b, x, z, s) => caps.tank.push({ x: b.x + x * b.w, z: b.z + z * b.d, w: s, d: s, h: s * 1.35, y: b.h + 0.6, as: -7 });
  for (const b of crowns) {
    const kind = rnd(), gold = rnd() > 0.45, foot = base.get(cell(b));
    if (foot) {
      b.of = foot;
      if (kind < 0.7 && rnd() < 0.75) step(foot, foot.h, 0.8, Math.min(b.h - foot.h - 2, 3.5 + rnd() * 5), false); // a shoulder between the walls and the crown
    }
    if (kind < 0.3) {
      // Limestone, stepped in twice, then a spire
      if (foot) foot.stone = true;
      const one = step(b, b.h, 0.76, 6 + rnd() * 6, gold), top = one.y + one.h;
      fins(b, b.h, 3.2);
      fins(one, top, 2.4);
      const w = Math.min(one.w, one.d) * 0.92, h = 24 + rnd() * 16;
      caps.spire.push({ x: b.x, z: b.z, w, d: w, h, y: top + 0.5, as: -6 });
      lamp(b.x, top + h + 0.4, b.z);
    } else if (kind < 0.48) {
      const up = step(b, b.h, 0.62, 7 + rnd() * 9, gold), top = up.y + up.h;
      roof(up, top + 0.6, 6 + rnd() * 7, gold);
      mast(b, top + 4.4, 8 + rnd() * 5);
    } else if (kind < 0.62) { roof(b, b.h + 0.6, 5 + rnd() * 6, gold); mast(b, b.h + 5, 7); }
    else if (kind < 0.78) {
      // A flat crown behind a lit screen
      for (const s of [-1, 1]) {
        boxes.push({ x: b.x + (s * b.w) / 2, z: b.z, w: 0.5, d: b.d, h: 4.5, y: b.h, plain: true, gold: true });
        boxes.push({ x: b.x, z: b.z + (s * b.d) / 2, w: b.w, d: 0.5, h: 4.5, y: b.h, plain: true, gold: true });
      }
      mast(b, b.h, 12 + rnd() * 6);
    } else if (kind < 0.94) helipad(b, b.h);
    else { barrel(b, 0, 0, 5); lamp(b.x + b.w * 0.4, b.h + 0.7, b.z); }
  }
  for (const b of base.values()) {
    if (tall.has(cell(b))) continue;
    const kind = rnd();
    if (kind < 0.36) {
      // Steps back once, twice or three times
      let on = b, top = b.h;
      for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) { on = step(on, top, 0.72 + rnd() * 0.1, 4 + rnd() * 9, false); top = on.y + on.h; }
      if (rnd() < 0.4) mast(b, top, 6 + rnd() * 6);
      else if (rnd() < 0.5) barrel({ ...on, h: top }, 0, 0, 3.6 + rnd());
    } else if (kind < 0.46) helipad(b, b.h + 1.4);
    else if (kind < 0.9) {
      const side = rnd() < 0.5 ? -1 : 1, s = 4 + rnd() * 1.8;
      barrel(b, side * 0.24, (rnd() - 0.5) * 0.5, s);
      if (rnd() < 0.35) barrel(b, side * -0.2, (rnd() - 0.5) * 0.5, s * 0.8);
    }
  }
  // The tower that closes the avenue carries the dome, on a drum lit from its foot
  for (const b of boxes.filter((v) => v.dome)) {
    boxes.push({ x: b.x, z: b.z, w: b.w + 2.4, d: b.d + 2.4, h: 2, y: b.h - 1, plain: true, as: -5 });
    const w = b.w * 0.94, d = b.d * 0.94, top = b.h + 1;
    caps.drum.push({ x: b.x, z: b.z, w, d, h: 9, y: top, as: -9 }, { x: b.x, z: b.z, w: w * 1.05, d: d * 1.05, h: 1.4, y: top + 9, as: -5 });
    caps.dome.push({ x: b.x, z: b.z, w, d, h: 38, y: top + 10.4, as: -9 });
    lamp(b.x, top + 48.4, b.z);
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
