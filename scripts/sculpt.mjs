// Step 1 of `npm run hero`: sculpts the hero's volumes from the character sheet, as OBJ parts.
// Step 2 (scripts/hero.py) adds jewellery and pouches, bakes detail and exports from Blender.
import fs from 'node:fs';
import { REST as R } from '../src/intro/rig.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const clamp = (x) => Math.min(1, Math.max(0, x));
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const cap = (a, b, ra, rb, flat = 1) => (p) => {
  const pa = sub(p, a), ba = sub(b, a), h = clamp(dot(pa, ba) / dot(ba, ba));
  return (Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h, (pa[2] - ba[2] * h) / flat) - (ra + (rb - ra) * h)) * Math.min(1, flat);
};
const ell = (c, r) => (p) => {
  const q = sub(p, c);
  const k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]), k1 = Math.hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2);
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};
const blend = (k, ...f) => (p) => f.reduce((d, g) => smin(d, g(p), k), 1e3);
const both = (f) => (p) => f(p[0] < 0 ? [-p[0], p[1], p[2]] : p);
const at = (a, b, k, off = [0, 0, 0]) => mix(R[a], R[b], k).map((v, i) => v + off[i]);

// Heroic, athletic build under a close-fitting suit
const torso = blend(0.05,
  cap([0, 0.98, 0], [0, 1.12, 0.004], 0.116, 0.106, 0.76), cap([0, 1.12, 0.004], [0, 1.36, 0], 0.108, 0.168, 0.68),
  both(ell([0.083, 1.352, 0.062], [0.1, 0.072, 0.056])), both(ell([0.106, 1.29, -0.026], [0.07, 0.19, 0.072])),
  both(ell([0.075, 1.37, -0.07], [0.08, 0.1, 0.045])),
  both(cap([0.035, 1.505, -0.018], R.shL, 0.056, 0.056)), cap([0, 1.42, -0.005], [0, 1.56, 0.0], 0.074, 0.056));
const abs_ = both(blend(0.012, ...[1.075, 1.14, 1.205].map((y) => ell([0.036, y, 0.066 + (y - 1.075) * 0.1], [0.033, 0.031, 0.022]))));
const sleeve = both(blend(0.03,
  ell([R.shL[0] + 0.016, R.shL[1] - 0.016, R.shL[2]], [0.066, 0.078, 0.07]),
  cap(R.shL, at('shL', 'elL', 0.95), 0.056, 0.044), cap(at('shL', 'elL', 0.35, [0.005, 0, 0.018]), at('shL', 'elL', 0.72, [0, 0, 0.016]), 0.048, 0.04),
  cap(at('shL', 'elL', 0.4, [0, 0, -0.018]), at('shL', 'elL', 0.75, [0, 0, -0.014]), 0.044, 0.038),
  cap(at('shL', 'elL', 0.94), at('elL', 'haL', 0.35), 0.043, 0.045), cap(at('elL', 'haL', 0.25), at('elL', 'haL', 0.95), 0.045, 0.03)));
const leg = blend(0.04,
  cap(R.hipL, at('hipL', 'knL', 0.94), 0.088, 0.051), ell(at('hipL', 'knL', 0.42, [0.012, 0, 0.026]), [0.062, 0.165, 0.058]),
  ell(at('hipL', 'knL', 0.45, [-0.012, 0, -0.03]), [0.052, 0.15, 0.05]), ell(at('hipL', 'knL', 1, [0, 0.004, 0.012]), [0.047, 0.058, 0.046]),
  cap(at('knL', 'ftL', 0), at('knL', 'ftL', 0.95), 0.048, 0.037), ell(at('knL', 'ftL', 0.3, [0.004, 0, -0.026]), [0.048, 0.115, 0.047]));
const legs = blend(0.04, cap([0, 1.0, 0], [0, 0.94, 0], 0.112, 0.108, 0.8), both(ell([0.07, 0.925, -0.052], [0.08, 0.09, 0.072])), both(leg));
// Creases gather where the suit bends
const crease = (p, c, size, dir, f, amp) => {
  const q = sub(p, c), k = Math.exp(-dot(q, q) / (size * size));
  if (k < 0.02) return 0;
  const s1 = Math.sin(dot(q, dir) * f + 1.6 * Math.sin(q[0] * 26 + q[1] * 11) + 1.3 * Math.sin(q[2] * 31 + q[1] * 7));
  return amp * k * (Math.abs(s1) - 0.55);
};
const dA = mix([0, 0, 0], sub(R.elL, R.shL), 3.4);
const creases = both((p) =>
  crease(p, R.elL, 0.085, dA, 95, 0.0055) + crease(p, at('shL', 'elL', 0.4), 0.09, dA, 60, 0.003) + crease(p, [0.15, 1.36, 0.01], 0.075, [0.7, 0.7, 0], 85, 0.005) +
  crease(p, [0.05, 1.05, 0.02], 0.12, [0.25, 1, 0.1], 80, 0.0042) + crease(p, [0.06, 0.88, 0.06], 0.1, [0.75, 0.65, 0], 78, 0.0055) +
  crease(p, at('hipL', 'knL', 0.88), 0.11, [0.3, 1, 0], 76, 0.0055) + crease(p, at('knL', 'ftL', 0.12, [0, 0, -0.02]), 0.09, [0.2, 1, 0.3], 88, 0.0055) + crease(p, at('knL', 'ftL', 0.85), 0.08, [0, 1, 0.2], 100, 0.005));
const smooth = (p) => smin(smin(smin(torso(p), abs_(p), 0.02), sleeve(p), 0.04), legs(p), 0.045);
// A cloth wrap crosses the hips under the belt
const wrapped = (p) => Math.min(...[[[0.5, 1, 0], 0.925], [[-0.42, 1, 0], 0.945], [[0.2, 1, 0], 0.95]].map(([n, y]) => Math.abs(dot(p, n) - y) / Math.hypot(...n) - 0.013));
const clothes = (p) => {
  const b = smooth(p);
  if (b > 0.04 || b < -0.04) return b;
  return smin(b + creases(p), smax(b - 0.0065, Math.max(wrapped(p), Math.abs(p[1] - 0.94) - 0.05), 0.004), 0.004);
};

// Face: a smooth mask with large almond eyes
const face = blend(0.03, ell([0, 1.672, 0.004], [0.079, 0.112, 0.097]), ell([0, 1.603, 0.028], [0.056, 0.062, 0.063]), ell([0, 1.632, 0.092], [0.013, 0.036, 0.014]), cap([0, 1.47, -0.004], [0, 1.6, -0.004], 0.06, 0.056));
const eyeShape = (p) => {
  const x = Math.abs(p[0]), h = 0.0525, M = [0.0415, 1.664], n = [0.842, -0.54];
  const arc = (b, s) => { const r = (h * h + b * b) / (2 * b), k = s * (b - r); return Math.hypot(x - M[0] - n[0] * k, p[1] - M[1] - n[1] * k) - r; };
  return Math.max(arc(0.033, 1), arc(0.0135, -1));
};
const eyes = (p) => smax(smax(face(p) - 0.0045, -(face(p) + 0.008), 0.001), Math.max(eyeShape(p), 0.02 - p[2]), 0.0015);

// Hood: a tall pointed cowl with a wide arched opening
const hoodShell = (p) => blend(0.045, ell([0, 1.685, -0.02], [0.123, 0.158, 0.146]), ell([0, 1.69, 0.036], [0.115, 0.146, 0.112]),
  cap([0, 1.775, 0.02], [0, 1.862, -0.018], 0.07, 0.012), cap([0, 1.6, -0.018], [0, 1.5, -0.02], 0.121, 0.128, 0.95))(p) + 0.0028 * Math.sin(p[1] * 60 + Math.abs(p[0]) * 45 - p[2] * 30) * 1.7 * clamp((0.03 - p[2]) * 12) * clamp((1.72 - p[1]) * 9);
const opening = (p) => {
  const y = p[1], up = clamp((1.825 - y) / 0.2), w = y > 1.625 ? 0.103 * (up * (2 - up)) ** 0.62 : 0.103 - (1.625 - y) ** 2 * 4.2;
  return Math.max((Math.abs(p[0]) - w) * 0.8, 0.0 - p[2], 1.49 - y);
};
const cavity = (p, grow = 0) => Math.min(smin(opening(p), ell([0, 1.668, 0.0], [0.105, 0.138, 0.118])(p), 0.012), cap([0, 1.6, -0.01], [0, 1.4, -0.01], 0.09, 0.09)(p)) - grow;
const hood = (p) => smax(hoodShell(p), -cavity(p, 0.003), 0.006);
const lining = (p) => smax(smax(hoodShell(p) + 0.005, -cavity(p), 0.003), cavity(p) - 0.009, 0.002);

// Mantle: draped over the shoulders, gathered at the brooch on his right, hem cut to points
const HEM = [[-180, 1.212], [-138, 1.33], [-95, 1.3], [-62, 1.352], [-38, 1.42], [-10, 1.352], [15, 1.262], [48, 1.352], [95, 1.3], [138, 1.33], [180, 1.212]];
const hemAt = (deg) => { for (let i = 1; i < HEM.length; i++) if (deg <= HEM[i][0]) { const [a, y] = HEM[i - 1], [b, z] = HEM[i]; return y + ((z - y) * (deg - a)) / (b - a); } return 1.212; };
const drape = (p) => {
  const a = Math.atan2(p[0], p[2]), front = clamp(p[2] * 9 + 0.35);
  // Folds sweep from his left shoulder toward the brooch in front, and hang straight behind
  const sweep = Math.sin((p[1] * 1.0 - p[0] * 0.55) * 92 + 1.1 * Math.sin(p[0] * 17)), hang = Math.sin(a * 11 + p[1] * 9);
  const fold = (0.0115 * (Math.abs(sweep) ** 0.7 * Math.sign(sweep)) * front + 0.0095 * hang * (1 - front) * clamp(Math.abs(p[0]) * 9 - 0.55)) * clamp((1.54 - p[1]) * 7) * clamp((p[1] - 1.24) * 7);
  return blend(0.075, torso, sleeve)(p) - 0.018 - fold;
};
const hemLine = (p) => (hemAt((Math.atan2(p[0], p[2]) * 180) / Math.PI) - p[1]) * 0.86;
const mantle = (p) => {
  const a = Math.atan2(p[0], p[2]), r = Math.hypot(p[0], (p[2] + 0.01) * 1.12), body = drape(p);
  const roll = (R0, y0, w, h) => Math.hypot((r - R0 - 0.007 * Math.sin(a * 4 + y0 * 50)) / 1, (p[1] - y0 - 0.02 * Math.cos(a) * -1 - 0.01 * Math.sin(a * 2 + y0 * 30)) * h) - w - 0.004 * Math.sin(a * 5 + p[1] * 120);
  const skirt = smax(smax(body, -(body + 0.014), 0.004), hemLine(p), 0.005);
  return smin(smin(smax(skirt, 0.085 - r, 0.02), roll(0.128, 1.512, 0.034, 0.8), 0.014), roll(0.156, 1.462, 0.027, 0.85), 0.016);
};
const boots = both((p) => {
  const shaft = smax(cap(at('knL', 'ftL', 0.5), at('knL', 'ftL', 1), 0.05, 0.047)(p), p[1] - 0.2 - 0.025 * clamp(p[2] * 14), 0.006);
  const foot = blend(0.035, cap([R.ftL[0], 0.066, -0.035], [R.toL[0], 0.048, R.toL[2]], 0.049, 0.039), ell([R.ftL[0], 0.064, -0.045], [0.044, 0.058, 0.052]))(p);
  // Overlapping plates across the instep
  const plates = 0.0035 * Math.abs(Math.sin((p[2] * 0.8 - p[1]) * 48)) * clamp((p[1] - 0.045) * 40);
  const sole = smax(foot - 0.008, Math.max(p[1] - 0.024, 0.002 - p[1]), 0.004);
  return smin(smin(shaft + 0.003 * Math.sin(p[1] * 120), smax(foot - plates, 0.003 - p[1], 0.005), 0.03), sole, 0.003);
});
const d = sub(R.haL, R.elL), len = Math.hypot(...d), u = d.map((v) => v / len), side = [-u[1], u[0], 0];
const along = (o, s, z) => [0, 1, 2].map((i) => R.haL[i] + u[i] * o + side[i] * s + (i === 2 ? z : 0));
const palm = blend(0.022, cap(along(-0.05, 0, 0), along(0.01, 0, 0), 0.036, 0.029), cap(along(0.02, 0, 0.012), along(0.075, 0, 0.012), 0.027, 0.029), cap(along(0.02, 0, -0.016), along(0.075, 0, -0.018), 0.024, 0.024));
const digits = [-0.0345, -0.0115, 0.0115, 0.0345].flatMap((z, i) => {
  const l = [0.028, 0.037, 0.04, 0.035][i];
  return [cap(along(0.083, 0.002, z), along(0.083 + l, -0.005, z * 1.1), 0.0092, 0.0088), cap(along(0.083 + l, -0.005, z * 1.1), along(0.083 + l * 1.8, -0.024, z * 1.16), 0.0088, 0.007)];
}).concat([cap(along(0.02, -0.006, 0.033), along(0.066, -0.017, 0.06), 0.0135, 0.0115), cap(along(0.066, -0.017, 0.06), along(0.098, -0.028, 0.058), 0.0115, 0.009)]);
const gloves = both((p) => smin(palm(p), digits.reduce((m, f) => smin(m, f(p), 0.005), 1e3), 0.011));

/* ---------- Gear: every piece is a slice of a shell that follows the body ---------- */
const slab = (n, c, w) => { const l = Math.hypot(...n); return (p) => Math.abs(dot(sub(p, c), n)) / l - w; };
const plate = (b, off, shape, soft = 0.002) => smax(smax(b - off, -(b + 0.007), 0.002), shape, soft);
const star = (x, y, a, b) => (Math.sqrt(Math.abs(x) / a) + Math.sqrt(Math.abs(y) / b) - 1) * Math.min(a, b) * 0.62;
const diamond = (x, y, a, b) => (Math.abs(x) / a + Math.abs(y) / b - 1) * Math.min(a, b) * 0.8;
const outward = side[1] < 0 ? side.map((v) => -v) : side; // back of the forearm
const arm = (p) => { const q = sub(p, R.haL), t = dot(q, u); return { t, w: q[2], f: dot(q, outward) }; };
const L = (p) => [Math.abs(p[0]), p[1], p[2]];
const kneeC = at('hipL', 'knL', 1, [0, 0.004, 0]);
const kneeShape = (q) => { const x = Math.abs(q[0] - kneeC[0]), y = Math.abs(q[1] - kneeC[1] - 0.004); return Math.max(x - 0.043, (x * 0.8 + y - 0.082) * 0.78, 0.012 - q[2]); };

const straps = (p) => {
  const b = smooth(p), q = L(p);
  if (b > 0.06) return b - 0.012;
  const t = torso(p), up = p[1] > 1.02 && p[1] < 1.47;
  const baldric = up ? plate(t, 0.014, slab([0.86, 1, 0], [0, 1.225, 0], 0.021)(p)) : 1;
  const second = up && p[2] > 0 && p[0] < 0.02 ? plate(t, 0.011, Math.max(slab([-0.55, 1, 0], [-0.08, 1.215, 0], 0.012)(p), p[0] - 0.0)) : 1;
  const belt = plate(smin(t, legs(p), 0.04), 0.015, Math.abs(p[1] - 1.0) - 0.0215);
  const lg = leg(q), low = Math.min(plate(lg, 0.0095, Math.max(Math.min(slab([0.5, 1, 0.2], [kneeC[0], 0.33, 0], 0.0095)(q), slab([-0.5, 1, 0.2], [kneeC[0], 0.315, 0], 0.0095)(q), slab([0.45, 1, 0], [kneeC[0], 0.245, 0], 0.009)(q), slab([-0.45, 1, 0], [kneeC[0], 0.255, 0], 0.009)(q)), q[1] - 0.4)),
    plate(lg, 0.0105, slab([0.12, 1, 0], [kneeC[0], 0.392, 0], 0.012)(q)));
  const thigh = p[0] < 0 ? plate(lg, 0.0105, Math.min(slab([0.12, 1, 0], [0.1, 0.775, 0], 0.0125)(q), slab([0.12, 1, 0], [0.1, 0.735, 0], 0.0085)(q))) : plate(lg, 0.0095, Math.max(slab([0.95, 1, 0], [0.1, 0.7, 0], 0.0095)(q), Math.abs(q[1] - 0.7) - 0.1));
  const upper = plate(sleeve(p), 0.0085, slab(sub(R.elL, R.shL), at('shL', 'elL', 0.62), 0.0125)(q));
  const boot = plate(boots(p), 0.0055, Math.max(slab([0, 1, 0.55], [0, 0.118, 0.02], 0.0105)(q), 0.05 - q[1]));
  return Math.min(baldric, second, belt, low, thigh, upper, boot);
};
// Dark hard plates: bracers and knee guards
const plates = (p) => {
  const q = L(p), a = arm(q);
  const bracer = plate(sleeve(p), 0.0095 + 0.0025 * Math.abs(Math.sin(a.t * 62)), Math.max(-0.205 - a.t, a.t + 0.03));
  const knee = plate(leg(q), 0.0165, kneeShape(q), 0.005);
  const deltoid = plate(sleeve(p), 0.0075, Math.max(slab(sub(R.elL, R.shL), at('shL', 'elL', 0.8), 0.016)(q), -a.f - 0.02));
  return Math.min(bracer, knee, deltoid);
};
const gold = (p) => {
  const q = L(p);
  let m = 1;
  if (p[1] > 1.52 && q[0] < 0.2) {
    const s = hoodShell(p), o = opening(p);
    m = Math.min(m, Math.max(Math.hypot(s + 0.001, o) - 0.0062, -p[2] + 0.004));                       // opening
    m = Math.min(m, Math.max(Math.hypot(s, p[0]) - 0.0046, 1.6 - p[1], 0.004 - o));    // centre seam
    m = Math.min(m, Math.max(plate(s, 0.0095, star(p[0], p[1] - 1.822, 0.024, 0.058)), 0.02 - p[2]));  // brow crest
    m = Math.min(m, Math.max(Math.abs(plate(s, 0.006, diamond(p[0], p[1] - 1.615, 0.03, 0.034)) + 0.004) - 0.0045, p[2] + 0.02)); // nape
    m = Math.min(m, Math.max(Math.hypot(face(p) - 0.003, eyeShape(p)) - 0.0042, 0.02 - p[2]));         // eye rims
  }
  if (p[1] > 1.2 && p[1] < 1.47) {
    const b = drape(p), h = hemLine(p);
    m = Math.min(m, Math.hypot(b + 0.006, h - 0.001) - 0.0082);
  }
  if (q[0] > 0.3) {
    const a = arm(q), b = sleeve(p);
    const ends = Math.min(Math.abs(a.t + 0.203), Math.abs(a.t + 0.032)) - 0.0062, mid = Math.abs(a.t + 0.1) - 0.0045;
    m = Math.min(m, plate(b, 0.0135, Math.min(ends, mid)));
    m = Math.min(m, Math.max(plate(b, 0.0205, Math.min(star(a.w, a.t + 0.195, 0.062, 0.095), star(a.w, a.t + 0.05, 0.046, 0.062))), -a.f));
    m = Math.min(m, Math.max(plate(b, 0.0145, Math.max(Math.abs(Math.abs(a.w) - 0.018 - (a.t + 0.12) * 0.06) - 0.0038, Math.abs(a.t + 0.12) - 0.08)), -a.f));
  }
  if (p[1] < 0.62) {
    const b = leg(q), k = kneeShape(q), x = q[0] - kneeC[0], y = q[1] - kneeC[1] - 0.004;
    m = Math.min(m, Math.max(Math.hypot(b - 0.0135, k) - 0.0062, 0.01 - q[2]), Math.max(plate(b, 0.0245, star(x, y, 0.034, 0.066)), 0.01 - q[2]));
    m = Math.min(m, plate(b, 0.0115, Math.min(Math.max(slab([0.1, 1, 0], [kneeC[0], 0.43, 0], 0.0095)(q), q[2] + 0.012), slab([0.1, 1, 0], [kneeC[0], 0.205, 0], 0.0095)(q))));
    if (p[1] < 0.16) {
      const f = boots(p), toe = Math.max(q[1] - 0.052, 0.118 - q[2] - 0.8 * Math.abs(q[0] - R.toL[0] + 0.004)), heel = Math.max(q[1] - 0.075 + Math.abs(q[0] - R.ftL[0]) * 0.9, q[2] + 0.055);
      m = Math.min(m, plate(f, 0.0048, Math.min(toe, heel, Math.abs(q[1] - 0.026) - 0.0045)), plate(f, 0.0062, Math.max(slab([0, 1, 0.55], [0, 0.135, 0.02], 0.0028)(q), 0.05 - q[1])));
    }
  }
  return m;
};

/* ---------- Emblem: Rajdeep's logo, traced as outlines (right half) and raised off the cloth ---------- */
const LOGO = {
  gold: [
    [[620, 68], [626, 68], [641, 215], [652, 258], [670, 286], [648, 296], [638, 278], [624, 262], [620, 262]],
    [[620, 262], [624, 262], [733, 441], [690, 520], [660, 600], [648, 700], [638, 900], [625, 1143], [620, 1143], [620, 620], [624, 620], [655, 540], [698, 441], [624, 312], [620, 312]],
    [[716, 200], [840, 296], [877, 408], [790, 446], [716, 496], [772, 430], [846, 400], [820, 306]],
    [[826, 219], [973, 312], [1050, 512], [940, 476], [912, 436], [925, 420], [998, 454], [946, 322], [902, 288]],
    [[726, 522], [850, 504], [982, 631], [816, 984], [944, 645], [838, 541]],
  ],
  black: [
    [[620, 312], [624, 312], [698, 441], [655, 540], [624, 620], [620, 620]],
    [[803, 302], [820, 306], [846, 400], [772, 430], [728, 466], [734, 438], [806, 390]],
    [[900, 290], [946, 322], [994, 450], [926, 420], [946, 414], [918, 326]],
    [[838, 541], [944, 645], [848, 905], [918, 645], [850, 572]],
  ],
  blue: [[[912, 434], [938, 457], [766, 493]], [[753, 551], [803, 569], [872, 646], [704, 975], [845, 653]]],
  red: [[[731, 546], [808, 621], [827, 650], [685, 1019], [802, 651]]],
};
const poly = (P, x, y) => {
  let d = 1e9, s = 1;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[i], [bx, by] = P[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, h = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
    d = Math.min(d, (wx - ex * h) ** 2 + (wy - ey * h) ** 2);
    if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) s = -s;
  }
  return s * Math.sqrt(d);
};
// [centre x, top y, metres per pixel, facing]
const PLACED = [[0, 1.462, 0.000212, -1], [0.036, 1.45, 0.000146, 1]];
const emblem = (kind) => (p) => {
  const [cx, top, k] = PLACED[p[2] < 0 ? 0 : 1], x = 624 + Math.abs(p[0] - cx) / k, y = 68 + (top - p[1]) / k;
  if (x > 1090 || y < 20 || y > 1190) return 0.03;
  // Fine tips are thickened slightly so they survive at this size
  const d = Math.min(...LOGO[kind].map((P) => poly(P, x, y))) * k - (kind === 'gold' ? 0.0007 : 0.0002);
  if (d > 0.02) return d;
  const b = blend(0.075, torso, sleeve)(p) - 0.018, ridge = Math.min(0.0045, Math.max(0, -d) * 1.1);
  return smax(smax(b - (kind === 'black' ? 0.0085 : 0.0105) - ridge, -(b + 0.004), 0.001), d, 0.0008);
};

function mesh(name, field, cell, lo, hi) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1);
  const id = (x, y, z) => x + n[0] * (y + n[1] * z);
  const pos = (x, y, z) => [lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell];
  const g = new Float32Array(n[0] * n[1] * n[2]).fill(1), B = 6;
  for (let z = 0; z < n[2]; z += B) for (let y = 0; y < n[1]; y += B) for (let x = 0; x < n[0]; x += B) {
    const mid = field(pos(x + B / 2, y + B / 2, z + B / 2)), far = Math.abs(mid) > B * cell * 2;
    for (let k = z; k < Math.min(z + B, n[2]); k++) for (let j = y; j < Math.min(y + B, n[1]); j++) for (let i = x; i < Math.min(x + B, n[0]); i++) g[id(i, j, k)] = far ? mid : field(pos(i, j, k));
  }
  const vert = new Map(), out = [], P = [];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => g[id(x + (c & 1), y + ((c >> 1) & 1), z + (c >> 2))]);
    const inside = v.filter((q) => q < 0).length;
    if (!inside || inside === 8) continue;
    const s = [0, 0, 0];
    let c = 0;
    for (let a = 0; a < 8; a++) for (const e of [1, 2, 4]) {
      if (a & e || v[a] < 0 === v[a | e] < 0) continue;
      const t = v[a] / (v[a] - v[a | e]);
      s[0] += (a & 1) + (e === 1 ? t : 0); s[1] += ((a >> 1) & 1) + (e === 2 ? t : 0); s[2] += (a >> 2) + (e === 4 ? t : 0);
      c++;
    }
    P.push(pos(x + s[0] / c, y + s[1] / c, z + s[2] / c));
    vert.set(id(x, y, z), P.length);
  }
  for (const p of P) out.push(`v ${p.map((q) => q.toFixed(5)).join(' ')}`);
  const st = [1, n[0], n[0] * n[1]];
  let faces = 0;
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) for (let a = 0; a < 3; a++) {
    const i = id(x, y, z), d0 = g[i], d1 = g[i + st[a]];
    if (d0 < 0 === d1 < 0) continue;
    const e = st[(a + 1) % 3], w = st[(a + 2) % 3], q = [i - e - w, i - w, i, i - e].map((k) => vert.get(k));
    if (q.includes(undefined)) continue;
    out.push(`f ${(d0 < 0 ? q : q.reverse()).join(' ')}`);
    faces++;
  }
  fs.writeFileSync(`.sculpt/${name}.obj`, out.join('\n'));
  console.log(name, P.length, 'verts', faces, 'faces');
}
fs.mkdirSync('.sculpt', { recursive: true });
const jobs = {
  suit: [clothes, 0.0065, [-0.62, 0.05, -0.22], [0.62, 1.62, 0.22]],
  hood: [hood, 0.005, [-0.17, 1.44, -0.22], [0.17, 1.92, 0.2]],
  lining: [lining, 0.0045, [-0.15, 1.48, -0.18], [0.15, 1.88, 0.2]],
  mantle: [mantle, 0.0055, [-0.42, 1.2, -0.26], [0.42, 1.6, 0.26]],
  boots: [boots, 0.0055, [-0.26, -0.02, -0.16], [0.26, 0.28, 0.22]],
  gloves: [gloves, 0.0045, [-0.75, 0.8, -0.12], [0.75, 1.24, 0.14]],
  face: [face, 0.005, [-0.11, 1.44, -0.13], [0.11, 1.82, 0.15]],
  eyes: [eyes, 0.003, [-0.1, 1.6, 0.0], [0.1, 1.74, 0.14]],
  straps: [straps, 0.0046, [-0.42, 0.04, -0.2], [0.42, 1.5, 0.22]],
  plates: [plates, 0.0046, [-0.62, 0.38, -0.14], [0.62, 1.4, 0.16]],
  logo_gold: [emblem('gold'), 0.0021, [-0.105, 1.2, -0.25], [0.105, 1.475, 0.23]],
  logo_black: [emblem('black'), 0.0021, [-0.105, 1.2, -0.25], [0.105, 1.475, 0.23]],
  logo_blue: [emblem('blue'), 0.0021, [-0.105, 1.2, -0.25], [0.105, 1.475, 0.23]],
  logo_red: [emblem('red'), 0.0021, [-0.105, 1.2, -0.25], [0.105, 1.475, 0.23]],
  gold: [gold, 0.0032, [-0.62, -0.01, -0.24], [0.62, 1.92, 0.24]],
};
for (const [n, [f, cell, lo, hi]] of Object.entries(jobs)) if (!process.argv[2] || process.argv[2].split(',').includes(n)) mesh(n, f, cell, lo, hi);
