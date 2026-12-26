// Small position-based cloth: used for the hero's cape and ribbons.
import * as THREE from 'three';

const STEP = 1 / 100;
export class Cloth {
  // rest(c, r) gives a resting point; cut(c, r) is true where column c is split from c + 1
  constructor({ cols, rows, rest, cut = () => false, drag = 1.6, lift = 5, loops = 5 }) {
    Object.assign(this, { cols, rows, drag, lift, loops, last: null, carry: 0 });
    const n = (this.n = cols * rows);
    this.p = new Float32Array(n * 3);
    this.q = new Float32Array(n * 3);
    this.rest = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) rest(c, r, v).toArray(this.rest, (r * cols + c) * 3);
    const A = [], B = [], L = [], S = [];
    const link = (c, r, c2, r2, stiff) => {
      if (c2 < 0 || c2 >= cols || r2 >= rows) return;
      for (let k = Math.min(c, c2); k < Math.max(c, c2); k++) if (cut(k, Math.max(r, r2))) return;
      const a = r * cols + c, b = r2 * cols + c2, R = this.rest;
      A.push(a); B.push(b); S.push(stiff);
      L.push(Math.hypot(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2]));
    };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      link(c, r, c + 1, r, 1); link(c, r, c, r + 1, 1);
      link(c, r, c + 1, r + 1, 0.4); link(c, r, c - 1, r + 1, 0.4);
      link(c, r, c + 2, r, 0.12); link(c, r, c, r + 2, 0.12);
    }
    this.A = Uint16Array.from(A); this.B = Uint16Array.from(B); this.L = Float32Array.from(L); this.S = Float32Array.from(S);
    const g = (this.geometry = new THREE.BufferGeometry());
    const uv = new Float32Array(n * 2), idx = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      uv.set([c / (cols - 1), r / (rows - 1)], (r * cols + c) * 2);
      if (c < cols - 1 && r < rows - 1 && !cut(c, r + 1)) {
        const i = r * cols + c;
        idx.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
      }
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
  }
  // matrix places the resting shape; pinned rows follow it exactly, or follow seam: their places on the clothing they are sewn to
  update(time, matrix, pinned, wind, gravity, colliders, seam = null) {
    let dt = this.last === null ? 9 : time - this.last;
    this.last = time;
    const e = matrix.elements, { rest: R, p, q, n, cols } = this;
    const place = (i, k) => {
      const j = i * 3, x = R[j], y = R[j + 1], z = R[j + 2];
      if (seam && j < seam.length) { p[j] = seam[j]; p[j + 1] = seam[j + 1]; p[j + 2] = seam[j + 2]; return; }
      const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      p[j] += (X - p[j]) * k; p[j + 1] += (Y - p[j + 1]) * k; p[j + 2] += (Z - p[j + 2]) * k;
    };
    if (Math.abs(dt) > 0.3) {
      // First use or a cut: start from the resting shape and settle
      for (let i = 0; i < n; i++) place(i, 1);
      q.set(p);
      this.geometry.computeVertexNormals();
      dt = 0.45;
    }
    this.carry = Math.min(this.carry + Math.max(dt, 0), 0.5);
    const N = this.geometry.attributes.normal.array, { A, B, L, S } = this, first = pinned * cols;
    const eddy = Math.hypot(wind.x, wind.y, wind.z) * 0.38;
    // How far each point may ever be from where its column hangs: cloth folds, it does not stretch
    if (!this.reach) {
      this.reach = new Float32Array(n);
      for (let i = first; i < n; i++) {
        const j = i * 3, h = j - cols * 3;
        this.reach[i] = this.reach[i - cols] + Math.hypot(R[j] - R[h], R[j + 1] - R[h + 1], R[j + 2] - R[h + 2]) * 1.02;
      }
    }
    const reach = this.reach;
    while (this.carry >= STEP) {
      this.carry -= STEP;
      const now = time - this.carry, hh = STEP * STEP;
      for (let i = 0; i < first; i++) { place(i, 1); q[i * 3] = p[i * 3]; q[i * 3 + 1] = p[i * 3 + 1]; q[i * 3 + 2] = p[i * 3 + 2]; }
      for (let i = first; i < n; i++) {
        const j = i * 3;
        const vx = p[j] - q[j], vy = p[j + 1] - q[j + 1], vz = p[j + 2] - q[j + 2];
        // Gusts roll along the cloth instead of pushing it all at once
        const g = 0.75 + 0.45 * Math.sin(now * 5.1 + p[j] * 5 + p[j + 1] * 4) + 0.3 * Math.sin(now * 11.7 + p[j + 2] * 9 - p[j + 1] * 7);
        // Eddies push across the wind, which makes loose cloth roll and twist
        const s1 = Math.sin(now * 4.3 + (i % cols) * 0.55 - p[j + 1] * 6 + p[j] * 5) * eddy, s2 = Math.sin(now * 6.1 - (i % cols) * 0.7 + p[j + 2] * 6) * eddy;
        const wx = wind.x * g + s2 - vx / STEP, wy = wind.y * g + s1 - vy / STEP, wz = wind.z * g - s1 - vz / STEP;
        const push = (N[j] * wx + N[j + 1] * wy + N[j + 2] * wz) * this.lift, d = this.drag;
        q[j] = p[j]; q[j + 1] = p[j + 1]; q[j + 2] = p[j + 2];
        p[j] += vx * 0.992 + (gravity.x + wx * d + N[j] * push) * hh;
        p[j + 1] += vy * 0.992 + (gravity.y + wy * d + N[j + 1] * push) * hh;
        p[j + 2] += vz * 0.992 + (gravity.z + wz * d + N[j + 2] * push) * hh;
      }
      for (let l = 0; l < this.loops; l++) {
        for (let k = 0; k < A.length; k++) {
          const a = A[k] * 3, b = B[k] * 3;
          const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
          const len = Math.sqrt(x * x + y * y + z * z) || 1e-6;
          const wa = A[k] < first ? 0 : 1, wb = B[k] < first ? 0 : 1;
          if (!(wa + wb)) continue;
          const f = ((len - L[k]) / len) * S[k] / (wa + wb);
          p[a] += x * f * wa; p[a + 1] += y * f * wa; p[a + 2] += z * f * wa;
          p[b] -= x * f * wb; p[b + 1] -= y * f * wb; p[b + 2] -= z * f * wb;
        }
        if (l % 2) for (const { a, b, r } of colliders) {
          const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, bb = bx * bx + by * by + bz * bz || 1e-6;
          for (let i = first; i < n; i++) {
            const j = i * 3, x = p[j] - a.x, y = p[j + 1] - a.y, z = p[j + 2] - a.z;
            const h = Math.min(1, Math.max(0, (x * bx + y * by + z * bz) / bb));
            const cx = x - bx * h, cy = y - by * h, cz = z - bz * h, d2 = cx * cx + cy * cy + cz * cz;
            if (d2 < r * r) {
              const s = r / Math.sqrt(d2 || 1e-6) - 1;
              p[j] += cx * s; p[j + 1] += cy * s; p[j + 2] += cz * s;
            }
          }
        }
        for (let i = first; i < n; i++) {
          const j = i * 3, h = (first - cols + (i % cols)) * 3, x = p[j] - p[h], y = p[j + 1] - p[h + 1], z = p[j + 2] - p[h + 2];
          const d2 = x * x + y * y + z * z;
          if (d2 > reach[i] * reach[i]) {
            const s = 1 - reach[i] / Math.sqrt(d2);
            p[j] -= x * s; p[j + 1] -= y * s; p[j + 2] -= z * s;
          }
        }
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }
}
