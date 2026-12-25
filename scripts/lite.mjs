// Makes public/hero-lite.bin: the same body with about a quarter of the triangles, for when he is far from the lens.
// The fine surface and the shading are read from his textures and kept in the corners, so it needs no textures of its own.
// Its corners are corners of hero.bin, so shape and skeleton come from there. The reader is unpackLite() in src/intro/unpack.js. Part of `npm run hero`.
import fs from 'node:fs';
import sharp from 'sharp';
import { MeshoptSimplifier as M } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { unpack, unpackLite } from '../src/intro/unpack.js';

const ERROR = 0.003; // metres
const read = (name) => fs.readFileSync(new URL(`../public/${name}`, import.meta.url)), cut = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const h = unpack(cut(read('hero.bin')));
const image = async (name) => { const { data, info } = await sharp(read(name)).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return (u, v, c) => data[(Math.min(info.height - 1, Math.floor((1 - v) * info.height)) * info.width + Math.min(info.width - 1, Math.floor(u * info.width))) * info.channels + c] / 255; };
const tn = await image('hero-normal-s.webp'), ta = await image('hero-ao.webp');

// Join the corners that share a place and a material, wherever the surface does not fold sharply there
const spots = new Map(), of = new Uint32Array(h.n), first = [], N = [], A = [];
for (let i = 0; i < h.n; i++) {
  const [x, y, z] = h.P.subarray(i * 4), u = h.UV[i * 2] / 65535, v = h.UV[i * 2 + 1] / 65535;
  let n = [0, 1, 2].map((c) => tn(u, v, c) * 2 - 1);
  const g = [0, 1, 2].map((c) => h.N[i * 4 + c] / 127), dot = n[0] * g[0] + n[1] * g[1] + n[2] * g[2];
  if (dot < 0.35) n = g; // a stray dot at the edge of a texture piece
  const key = `${x},${y},${z},${h.N[i * 4 + 3]}`, list = spots.get(key) ?? spots.set(key, []).get(key);
  let at = list.find((k) => (N[k][0] * n[0] + N[k][1] * n[1] + N[k][2] * n[2]) / Math.hypot(...N[k]) > 0.45);
  if (at === undefined) { at = first.length; first.push(i); N.push([0, 0, 0]); A.push([0, 0]); list.push(at); }
  for (let c = 0; c < 3; c++) N[at][c] += n[c];
  A[at][0] += ta(u, v, 0); A[at][1]++;
  of[i] = at;
}
const n = first.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
for (let i = 0; i < n; i++) { const l = Math.hypot(...N[i]); for (let c = 0; c < 3; c++) { pos[i * 3 + c] = (h.P[first[i] * 4 + c] / 32767) * 2; nor[i * 3 + c] = N[i][c] / l; } }
await M.ready;
M.useExperimentalFeatures = true;
const [tris] = M.simplifyWithAttributes(Uint32Array.from(h.index, (i) => of[i]), pos, 3, nor, 3, [0.004, 0.004, 0.004], null, 3000, ERROR, ['ErrorAbsolute', 'Permissive']);

// Corners in the order they are first used, each stored as a step from the one before
const order = [], place = new Map(), steps = [];
for (const v of tris) { if (!place.has(v)) { place.set(v, order.length); order.push(v); steps.push(0); } else steps.push(order.length - place.get(v)); }
const zig = (d) => ((d << 1) ^ (d >> 31)) >>> 0, bytes = (list, size) => Array.from({ length: size }, (_, k) => Buffer.from(list.map((s) => (s >>> (8 * k)) & 255)));
const step = (list) => { let p = 0; return list.map((x) => { const d = zig(x - p); p = x; return d; }); };
const out = Buffer.concat([Buffer.from(new Uint32Array([order.length, tris.length]).buffer), ...bytes(step(order.map((v) => first[v])), 3),
  ...[0, 1, 2].flatMap((c) => bytes(step(order.map((v) => Math.round(nor[v * 3 + c] * 127))), 2)), ...bytes(order.map((v) => Math.round((A[v][0] / A[v][1]) * 255)), 1), ...bytes(steps, 2)]);
if (Math.max(...steps) > 65535) throw new Error('Too many corners');
const back = unpackLite(cut(out));
tris.forEach((v, i) => { if (back.from[back.index[i]] !== first[v]) throw new Error('The packed model does not match'); });
fs.writeFileSync(new URL('../public/hero-lite.bin', import.meta.url), out);
console.log(`hero-lite.bin: ${h.index.length / 3} triangles to ${tris.length / 3}, ${h.n} corners to ${order.length}, ${(out.length / 1024).toFixed(0)} KB`);
