// The colour of the finished picture. Each look is worked out once into a small cube of colours (a LUT),
// and the last pass only has to look its colour up there.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';

const N = 32;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const grey = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const each = (c, f) => c.map((v, i) => f(v, i));
const saturate = (c, k) => { const l = grey(c); return each(c, (v) => l + (v - l) * k); };
// Tenebrism: whatever the light does not reach sinks away, and what it does reach stays as it was
const sink = (c, k) => { const l = Math.max(grey(c), Math.max(...c) * 0.7); return each(c, (v) => v * lerp(1, ease(-0.09, 0.4, l), k)); };

function film(c) {
  // Teal shadows, amber highlights, gentle contrast, richer midtones
  const l = grey(c), low = (1 - ease(0, 0.45, l)) * ease(0, 0.08, l), high = ease(0.35, 0.95, l);
  c = each(c, (v, i) => (v + low * [-0.012, 0.008, 0.014][i]) * lerp(1, [1.06, 1, 0.9][i], high));
  c = each(c, (v) => lerp(v, v * v * (3 - 2 * v), 0.3));
  return sink(saturate(c, 0.9), 0.42);
}
export const FILMS = {
  classic: ['Classic', film],
  noir: ['Noir', (c) => {
    // Silver and ink. Only reds and the warm lamps keep a breath of colour
    const l = clamp(grey(c) * 1.12), hot = ease(0.05, 0.4, c[0] - Math.max(c[1], c[2]) * 0.92), s = lerp(l, l * l * (3 - 2 * l), 0.75);
    return sink(each(c, (v, i) => lerp(s * [1.02, 1, 0.97][i], v, hot * 0.8)), 0.65);
  }],
  neon: ['Neon', (c) => {
    // Violet shadows, electric blue and magenta lights
    const l = grey(c), low = 1 - ease(0, 0.5, l);
    c = saturate(film(c), 1.55);
    c = [c[0] * 1.06 + 0.035 * low * ease(0, 0.1, l), c[1] * 0.88, c[2] * 1.24 + 0.05 * low * ease(0, 0.1, l)];
    return each(c, (v) => lerp(v, v * v * (3 - 2 * v), 0.2));
  }],
  golden: ['Golden', (c) => {
    // Late sun on old film: warm all through, blacks a little faded
    const l = grey(c);
    c = saturate(film(c), 0.82);
    return each(c, (v, i) => (v * [1.2, 1.02, 0.7][i] + l * [0.08, 0.035, -0.02][i]) * 0.97 + [0.02, 0.012, 0.006][i]);
  }],
};

const half = THREE.DataUtils.toHalfFloat, made = {};
export function lut(name) {
  if (made[name]) return made[name];
  const make = (FILMS[name] ?? FILMS.classic)[1], data = new Uint16Array(N ** 3 * 4);
  for (let b = 0, i = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++, i += 4) {
    const c = make([r / (N - 1), g / (N - 1), b / (N - 1)]);
    for (let k = 0; k < 3; k++) data[i + k] = half(clamp(c[k]));
    data[i + 3] = half(1);
  }
  const t = new THREE.Data3DTexture(data, N, N, N);
  Object.assign(t, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  return (made[name] = t);
}
export const LOOKUP = `uniform highp sampler3D tLut; vec3 grade(vec3 c){ return texture(tLut, clamp(c,0.,1.)*${((N - 1) / N).toFixed(6)}+${(0.5 / N).toFixed(6)}).rgb; }`;
