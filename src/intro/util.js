export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
// Smooth 0..1 ramp between times a and b
export const ramp = (t, a, b) => {
  const k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
// Area under a piecewise-linear curve of [time, value] keys: speed in, distance out.
export const integrate = (keys, t) => {
  let sum = 0;
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t <= t0) break;
    const end = Math.min(t, t1);
    const vEnd = lerp(v0, v1, (end - t0) / (t1 - t0));
    sum += ((v0 + vEnd) / 2) * (end - t0);
  }
  return sum;
};
// Small seeded generator, so the city is identical on every visit
export const seeded = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let x = Math.imul(s ^ (s >>> 15), 1 | s);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

// Where the fog closes for good, in metres. Nothing further off is drawn, except the domed tower that ends the avenue
export const END = 260;
