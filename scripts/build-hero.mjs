// Sculpts Threadline from smooth blended volumes and writes public/hero.bin.
// Run with: npm run hero   (only needed after changing the shapes below)
import fs from 'node:fs';
import { REST, BONES } from '../src/intro/rig.js';

const CELL = 0.011;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const clamp = (x) => Math.min(1, Math.max(0, x));
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);
const flip = (p) => [-p[0], p[1], p[2]];

// Tapered capsule, optionally flattened front to back
const cap = (a, b, ra, rb, flat = 1) => (p) => {
  const pa = sub(p, a), ba = sub(b, a);
  const h = clamp(dot(pa, ba) / dot(ba, ba));
  const d = [pa[0] - ba[0] * h, pa[1] - ba[1] * h, (pa[2] - ba[2] * h) / flat];
  return (Math.hypot(...d) - (ra + (rb - ra) * h)) * Math.min(1, flat);
};
const ell = (c, r) => (p) => {
  const q = sub(p, c);
  const k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]);
  const k1 = Math.hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2);
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
const blend = (k, ...f) => (p) => f.reduce((d, g) => smin(d, g(p), k), 1e3);
const both = (make) => {
  const f = make();
  return (p) => f(p[0] < 0 ? flip(p) : p);
};

const R = REST;
const at = (a, b, k, off = [0, 0, 0]) => mix(R[a], R[b], k).map((v, i) => v + off[i]);

/* ---------- Clothing volumes: 0 jacket, 1 trousers, 2 boots, 3 wraps, 4 mask ---------- */
const jacketBody = blend(
  0.07,
  cap([0, 1.05, 0.0], [0, 1.2, 0.005], 0.142, 0.15, 0.72),
  cap([0, 1.2, 0.005], [0, 1.36, 0], 0.158, 0.17, 0.72),
  both(() => ell([0.085, 1.335, 0.055], [0.1, 0.075, 0.066])),
  both(() => ell([0.1, 1.36, -0.055], [0.105, 0.12, 0.06])),
  both(() => cap([0.04, 1.47, -0.015], R.shL, 0.062, 0.066)),
  cap([0, 1.42, -0.005], [0, 1.52, 0.005], 0.085, 0.07)
);
// Bunched hem with a crisp lower edge
const hem = (p) => smax(cap([0, 1.0, 0], [0, 1.045, 0], 0.158, 0.156, 0.76)(p), Math.max(0.985 - p[1], p[1] - 1.05), 0.014);
const sleeve = both(() =>
  blend(
    0.035,
    ell([R.shL[0] + 0.012, R.shL[1] - 0.012, R.shL[2]], [0.074, 0.08, 0.074]),
    cap(R.shL, at('shL', 'elL', 0.95), 0.06, 0.05),
    cap(at('shL', 'elL', 0.3, [0.005, 0, 0.014]), at('shL', 'elL', 0.72, [0.002, 0, 0.014]), 0.048, 0.043),
    cap(at('shL', 'elL', 0.9), at('elL', 'haL', 0.14), 0.051, 0.05)
  )
);
const folds = (p) => 0.0028 * Math.sin(p[1] * 95 + Math.sin(p[0] * 26) * 2.4 + p[2] * 22) * clamp((1.24 - p[1]) * 6);
const jacket = (p) => smin(smin(jacketBody(p) + folds(p), hem(p), 0.012), sleeve(p), 0.045);

// Hood: a full cowl with a carved face opening, a crisp brim and a low peak at the back
const hood = (p) => {
  const shell = blend(0.05, ell([0, 1.655, -0.012], [0.115, 0.142, 0.132]), ell([0, 1.7, -0.085], [0.07, 0.075, 0.095]),
    ell([0, 1.54, -0.02], [0.118, 0.07, 0.105]))(p);
  const opening = ell([0, 1.625, 0.14], [0.083, 0.118, 0.15])(p);
  return smax(shell, -opening, 0.012);
};
const mask = blend(0.03, ell([0, 1.65, 0.008], [0.079, 0.108, 0.096]), ell([0, 1.587, 0.036], [0.05, 0.05, 0.056]), ell([0, 1.632, 0.092], [0.018, 0.034, 0.016]));

const trousers = (p) =>
  blend(
    0.045,
    cap([0, 0.99, 0], [0, 0.935, 0], 0.13, 0.12, 0.8),
    both(() => ell([0.072, 0.92, -0.052], [0.082, 0.09, 0.075])),
    both(() => cap(R.hipL, at('hipL', 'knL', 0.92), 0.089, 0.057)),
    both(() => ell(at('hipL', 'knL', 0.42, [0.012, 0, 0.024]), [0.062, 0.155, 0.06])),
    both(() => ell(at('hipL', 'knL', 1, [0, 0.008, 0.014]), [0.052, 0.062, 0.05])),
    both(() => cap(at('knL', 'ftL', 0.04), at('knL', 'ftL', 0.62), 0.054, 0.049)),
    both(() => ell(at('knL', 'ftL', 0.3, [0.004, 0, -0.026]), [0.047, 0.105, 0.046]))
  )(p) + 0.0022 * Math.sin(p[1] * 120 + p[0] * 40) * clamp(1 - Math.abs(p[1] - 0.47) * 11);

const boots = both(() => {
  const cuff = (p) => smax(cap(at('knL', 'ftL', 0.48), at('knL', 'ftL', 1), 0.062, 0.05)(p), p[1] - 0.31, 0.012);
  const foot = blend(0.035, cap([R.ftL[0], 0.062, -0.03], [R.toL[0], 0.047, R.toL[2]], 0.05, 0.042), ell([R.ftL[0], 0.06, -0.045], [0.045, 0.055, 0.05]));
  const sole = (p) => smax(foot(p) - 0.007, Math.max(p[1] - 0.028, 0.004 - p[1]), 0.005);
  return (p) => smin(smin(cuff(p), smax(foot(p), 0.004 - p[1], 0.006), 0.03), sole(p), 0.004);
});

const wraps = both(() => {
  const d = sub(R.haL, R.elL), len = Math.hypot(...d), u = d.map((v) => v / len);
  const side = [-u[1], u[0], 0]; // across the palm's thickness
  const along = (o, s, z) => [0, 1, 2].map((i) => R.haL[i] + u[i] * o + side[i] * s + (i === 2 ? z : 0));
  const parts = [
    cap(at('elL', 'haL', 0.1), at('elL', 'haL', 0.45), 0.049, 0.046),
    cap(at('elL', 'haL', 0.45), at('elL', 'haL', 0.97), 0.046, 0.032),
    cap(along(0.02, 0, 0.012), along(0.075, 0, 0.012), 0.031, 0.034),
    cap(along(0.02, 0, -0.016), along(0.075, 0, -0.018), 0.027, 0.028),
  ];
  const palm = blend(0.025, ...parts);
  // Fingers, slightly curled
  const fingers = [-0.032, -0.011, 0.01, 0.031].flatMap((z, i) => {
    const l = [0.03, 0.038, 0.041, 0.036][i];
    return [
      cap(along(0.085, 0.002, z), along(0.085 + l, -0.004, z * 1.08), 0.0115, 0.0108),
      cap(along(0.085 + l, -0.004, z * 1.08), along(0.085 + l * 1.75, -0.022, z * 1.1), 0.0108, 0.0092),
    ];
  });
  const thumb = [cap(along(0.02, -0.006, 0.035), along(0.068, -0.016, 0.062), 0.0145, 0.0125), cap(along(0.068, -0.016, 0.062), along(0.1, -0.026, 0.06), 0.0125, 0.01)];
  return (p) => {
    let digits = 1e3;
    for (const f of [...fingers, ...thumb]) digits = smin(digits, f(p), 0.006);
    const t = clamp(dot(sub(p, R.elL), u) / len);
    // Raised overlapping bandage turns
    const turns = t > 0.14 && t < 0.98 ? 0.002 * Math.abs(((t * 9 + Math.atan2(p[2], dot(sub(p, R.elL), side)) / 6.283 + 9) % 1) - 0.5) : 0;
    return smin(palm(p) - turns, digits, 0.012);
  };
});

const layers = [jacket, trousers, boots, wraps, mask];
const jacketAll = (p) => smin(jacket(p), hood(p), 0.03);
layers[0] = jacketAll;
const field = (p) => {
  let d = 1e3;
  for (const f of layers) d = smin(d, f(p), 0.007);
  return d;
};

/* ---------- Naive surface nets on a sparse grid ---------- */
const lo = [-0.72, -0.02, -0.24], hi = [0.72, 1.86, 0.27];
const n = lo.map((v, i) => Math.ceil((hi[i] - v) / CELL) + 1);
const id = (x, y, z) => x + n[0] * (y + n[1] * z);
const pos = (x, y, z) => [lo[0] + x * CELL, lo[1] + y * CELL, lo[2] + z * CELL];
const grid = new Float32Array(n[0] * n[1] * n[2]).fill(1);
const B = 5; // skip blocks that are clearly empty or solid
for (let z = 0; z < n[2]; z += B) for (let y = 0; y < n[1]; y += B) for (let x = 0; x < n[0]; x += B) {
  const mid = field(pos(x + B / 2, y + B / 2, z + B / 2));
  const far = Math.abs(mid) > B * CELL * 1.9;
  for (let k = z; k < Math.min(z + B, n[2]); k++) for (let j = y; j < Math.min(y + B, n[1]); j++) for (let i = x; i < Math.min(x + B, n[0]); i++)
    grid[id(i, j, k)] = far ? mid : field(pos(i, j, k));
}
const vert = new Map(), P = [], I = [];
const corners = [...Array(8).keys()].map((c) => [c & 1, (c >> 1) & 1, c >> 2]);
const edges = [];
for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);
for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
  const v = corners.map(([i, j, k]) => grid[id(x + i, y + j, z + k)]);
  const inside = v.filter((d) => d < 0).length;
  if (!inside || inside === 8) continue;
  const s = [0, 0, 0];
  let c = 0;
  for (const [a, b] of edges) if (v[a] < 0 !== v[b] < 0) {
    const t = v[a] / (v[a] - v[b]);
    for (let i = 0; i < 3; i++) s[i] += corners[a][i] + (corners[b][i] - corners[a][i]) * t;
    c++;
  }
  vert.set(id(x, y, z), P.length);
  P.push(pos(x + s[0] / c, y + s[1] / c, z + s[2] / c));
}
const step = [1, n[0], n[0] * n[1]];
for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
  const g = id(x, y, z);
  for (let a = 0; a < 3; a++) {
    const d0 = grid[g], d1 = grid[g + step[a]];
    if (d0 < 0 === d1 < 0) continue;
    const u = step[(a + 1) % 3], w = step[(a + 2) % 3];
    const q = [g - u - w, g - w, g, g - u].map((k) => vert.get(k));
    if (q.includes(undefined)) continue;
    if (d0 < 0) I.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    else I.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
}

// Make sure faces point outward
let volume = 0;
for (let i = 0; i < I.length; i += 3) {
  const [a, b, c] = [P[I[i]], P[I[i + 1]], P[I[i + 2]]];
  volume += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
}
if (volume < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];

/* ---------- Normals, materials and bone weights ---------- */
const N = P.map((p) => {
  const e = 0.003;
  const g = [0, 1, 2].map((i) => {
    const a = [...p], b = [...p];
    a[i] += e; b[i] -= e;
    return field(a) - field(b);
  });
  const l = Math.hypot(...g) || 1;
  return g.map((v) => v / l);
});
const segDist = (p, a, b) => cap(a, b, 0, 0)(p);
const skin = P.map((p) => {
  const w = BONES.map((b, i) => {
    if ((b.side === 'L' && p[0] < -0.01) || (b.side === 'R' && p[0] > 0.01)) return [0, i];
    // Keep torso and arms from tugging on each other
    const d = segDist(p, b.a, b.b) / b.r;
    return [Math.exp(-((d * 1.9) ** 2)) + 1e-9, i];
  }).sort((x, y) => y[0] - x[0]).slice(0, 4);
  const headward = p[1] > 1.575 && Math.abs(p[0]) < 0.14;
  if (headward) return [[1, BONES.findIndex((b) => b.name === 'head')], [0, 0], [0, 0], [0, 0]];
  const sum = w.reduce((s, x) => s + x[0], 0);
  return w.map(([v, i]) => [v / sum, i]);
});

const nv = P.length, wide = nv > 65535;
if (wide) throw new Error('Too many vertices for a 16-bit index: raise CELL');
const buf = Buffer.alloc(8 + nv * (8 + 4 + 4 + 4 + 4) + I.length * 2);
buf.writeUInt32LE(nv, 0);
buf.writeUInt32LE(I.length, 4);
let o = 8;
for (const p of P) { for (const v of p) { buf.writeInt16LE(Math.round((v / 2) * 32767), o); o += 2; } o += 2; }
for (const m of N) { for (const v of m) buf.writeInt8(Math.round(v * 127), o++); o++; }
for (const p of P) {
  const d = layers.map((f) => f(p));
  // Soft region weights whose 0.5 contour is the exact border between two garments
  for (const r of [1, 2, 3, 4]) {
    const rest = Math.min(...d.filter((_, i) => i !== r));
    buf.writeUInt8(Math.round(clamp(0.5 + (rest - d[r]) / 0.03) * 255), o++);
  }
}
for (const s of skin) for (const [, i] of s) buf.writeUInt8(i, o++);
for (const s of skin) {
  const q = s.map(([v]) => Math.round(v * 255));
  q[0] += 255 - q.reduce((a, b) => a + b, 0);
  for (const v of q) buf.writeUInt8(v, o++);
}
for (const i of I) { buf.writeUInt16LE(i, o); o += 2; }
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/hero.bin', buf);
console.log(`hero.bin: ${nv} vertices, ${I.length / 3} triangles, ${(buf.length / 1024).toFixed(0)} KB`);
