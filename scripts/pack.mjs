// Repacks public/hero.bin so it downloads faster. Nothing is lost: the same corners, the same triangles.
// Corners are put in the order the triangles use them, then stored as small steps, which the server's gzip squeezes well.
// The matching reader is unpack() in src/intro/unpack.js. Run by `npm run hero`, after Blender has written hero.bin.
import fs from 'node:fs';
import { unpack } from '../src/intro/unpack.js';

const file = new URL('../public/hero.bin', import.meta.url), raw = fs.readFileSync(file);
const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const [n, count] = new Uint32Array(buf, 0, 2);
if (count === 0) { console.log('hero.bin is already packed'); process.exit(); }
const P = new Int16Array(buf, 8, n * 4), UV = new Uint16Array(buf, 8 + n * 8, n * 2), N = new Int8Array(buf, 8 + n * 12, n * 4);
const I = new (n > 65535 ? Uint32Array : Uint16Array)(buf, 8 + n * 16, count), T = count / 3;

// Walk the triangles neighbour by neighbour, which also suits the graphics chip's memory
const uses = Array.from({ length: n }, () => []);
for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) uses[I[t * 3 + k]].push(t);
const done = new Uint8Array(T), tris = [], recent = [];
let from = 0;
while (tris.length < T) {
  let next = -1;
  for (let r = recent.length - 1; r >= 0 && next < 0; r--) next = uses[recent[r]].find((t) => !done[t]) ?? -1;
  if (next < 0) { while (done[from]) from++; next = from; }
  done[next] = 1;
  tris.push(next);
  for (let k = 0; k < 3; k++) { const v = I[next * 3 + k], at = recent.indexOf(v); if (at >= 0) recent.splice(at, 1); recent.push(v); }
  while (recent.length > 24) recent.shift();
}
const place = new Int32Array(n).fill(-1), order = [];
const zig = (d) => (d << 1) ^ (d >> 31);
const steps = [];
for (const t of tris) for (let k = 0; k < 3; k++) {
  const v = I[t * 3 + k];
  if (place[v] < 0) { place[v] = order.length; order.push(v); steps.push(0); } else steps.push(order.length - place[v]); // 0: a new corner
}
for (let v = 0; v < n; v++) if (place[v] < 0) { place[v] = order.length; order.push(v); }

const out = [];
const plane = (get, wide) => {
  const lo = Buffer.alloc(n), hi = Buffer.alloc(wide ? n : 0);
  let p = 0;
  order.forEach((v, i) => {
    const x = get(v), d = wide ? zig(((x - p) << 16) >> 16) : zig(((x - p) << 24) >> 24);
    p = x; lo[i] = d & 255; if (wide) hi[i] = (d >> 8) & 255;
  });
  out.push(lo, hi);
};
for (let j = 0; j < 4; j++) plane((v) => P[v * 4 + j], true);
for (let j = 0; j < 2; j++) plane((v) => UV[v * 2 + j], true);
for (let j = 0; j < 4; j++) plane((v) => N[v * 4 + j], false);
for (let k = 0; k < 3; k++) out.push(Buffer.from(steps.map((s) => (s >> (8 * k)) & 255)));
const packed = Buffer.concat([Buffer.from(new Uint32Array([n, 0, count]).buffer), ...out]);

// Read it back and compare every triangle before replacing anything
const b = unpack(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length));
tris.forEach((t, i) => {
  for (let k = 0; k < 3; k++) {
    const v = I[t * 3 + k], w = b.index[i * 3 + k];
    for (let j = 0; j < 4; j++) if (P[v * 4 + j] !== b.P[w * 4 + j] || N[v * 4 + j] !== b.N[w * 4 + j] || (j < 2 && UV[v * 2 + j] !== b.UV[w * 2 + j])) throw new Error('The packed model does not match. hero.bin was left alone.');
  }
});
fs.writeFileSync(file, packed);
console.log(`hero.bin packed: ${n} corners, ${T} triangles, all identical`);
