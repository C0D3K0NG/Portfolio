// Reads the packed hero model written by scripts/pack.mjs: every number is stored as the step from the one before.
export function unpack(buf) {
  const [n, , count] = new Uint32Array(buf, 0, 3), B = new Uint8Array(buf, 12);
  const P = new Int16Array(n * 4), UV = new Uint16Array(n * 2), N = new Int8Array(n * 4), index = new (n > 65535 ? Uint32Array : Uint16Array)(count);
  let at = 0;
  const plane = (to, size, j, wide) => {
    for (let i = 0, p = 0; i < n; i++) {
      const z = wide ? B[at + i] | (B[at + n + i] << 8) : B[at + i];
      p += (z >>> 1) ^ -(z & 1);
      to[i * size + j] = p; // wraps round to the array's own size, as it did when packed
    }
    at += wide ? n * 2 : n;
  };
  for (let j = 0; j < 4; j++) plane(P, 4, j, true);
  for (let j = 0; j < 2; j++) plane(UV, 2, j, true);
  for (let j = 0; j < 4; j++) plane(N, 4, j, false);
  for (let i = 0, next = 0; i < count; i++) {
    const back = B[at + i] | (B[at + count + i] << 8) | (B[at + count * 2 + i] << 16);
    index[i] = back ? next - back : next++;
  }
  return { n, count, P, UV, N, index };
}
