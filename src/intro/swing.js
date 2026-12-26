// The hero's flight down the avenue, solved as real motion: gravity, momentum, a rope that
// can only pull, a reel that takes in line, and a release at the top of each arc.
// It is solved once at load into a table, so scrolling can scrub it both ways.
import * as THREE from 'three';
import { clamp, ramp } from './util.js';

const HZ = 120, G = 9.81, FIRE = 0.2;
// The nearest real wall to a wished-for point: lines only ever hold on to a building
export function grab(walls, side, y, z, out) {
  let best = null, cost = Infinity;
  for (const w of walls) {
    if (w.side !== side) continue;
    const at = clamp(z, w.z - w.d / 2 + 1.2, w.z + w.d / 2 - 1.2), top = Math.min(y, w.h - 1.5);
    const c = Math.abs(at - z) + Math.abs(top - y);
    if (c < cost) { cost = c; best = w; out.set(w.face, top, at); }
  }
  return best;
}
export function solveSwing(walls, endZ) {
  const p = new THREE.Vector3(1.5, 86, 14), v = new THREE.Vector3(-0.4, 1, 15);
  const anchor = new THREE.Vector3(), d = new THREE.Vector3(), eye = new THREE.Vector3(0, 74, 6), ev = new THREE.Vector3(), aim = new THREE.Vector3(), tgt = new THREE.Vector3();
  const frames = [], lines = [];
  let rope = 0, side = 1, line = null, t = 0, load = 0;
  while (p.z < endZ && t < 40) {
    const dt = 1 / HZ;
    v.y -= G * dt;
    v.multiplyScalar(1 - 0.012 * dt * v.length() * 0.35); // air
    v.z += clamp(24 - v.z, 0, 5) * 0.55 * dt; // he leans into the fall to keep his pace
    v.x += (-p.x * 0.5 - v.x * 0.55) * dt;
    if (!line && v.y < -2 && p.y < 77) {
      side = -side;
      // Pick a point on the wall ahead, high enough that the arc clears the traffic
      // The first line goes out ahead of him; later ones alternate from wall to wall
      grab(walls, side, p.y + 27, p.z + (lines.length ? 21 : 31) + v.z * 0.35, anchor);
      line = { a: anchor.clone(), side, fired: t, caught: t + FIRE, end: Infinity };
      lines.push(line);
    }
    p.addScaledVector(v, dt);
    load *= 1 - 6 * dt;
    if (line && t >= line.caught) {
      d.subVectors(p, anchor);
      const len = d.length();
      if (!rope) rope = len * 0.995;
      rope -= 2.6 * dt * ramp(t, line.caught, line.caught + 0.5); // the spool winds in
      if (len > rope) {
        d.divideScalar(len);
        const out = v.dot(d);
        // Rope stretch absorbs the first jolt instead of stopping him dead
        const give = 1 - Math.exp(-13 * dt);
        if (out > 0) { v.addScaledVector(d, -out * give); }
        p.addScaledVector(d, -(len - rope) * give);
        load = Math.max(load, (v.lengthSq() / rope + G) / G);
      }
      const past = Math.atan2(p.z - anchor.z, anchor.y - p.y);
      if ((past > 0.62 && v.y > 3) || (v.y < 1 && past > 0.9)) {
        line.end = t;
        line.off = p.clone();
        v.y += 0.9; // a last pull at the top
        rope = 0;
        line = null;
      }
    }
    // Chase camera on a damped spring: it lags on the drop and swings wide in the turns
    tgt.set(p.x * 0.8 - side * 0.5, p.y + 0.8 - v.y * 0.035, p.z - 3.1);
    ev.addScaledVector(d.subVectors(tgt, eye), 46 * dt).multiplyScalar(Math.exp(-11.5 * dt)).addScaledVector(d.set(v.x * 0.5, v.y * 0.7, v.z), 11.5 * dt * 0.92);
    eye.addScaledVector(ev, dt);
    aim.lerp(d.set(p.x * 0.98, p.y + v.y * 0.08 + 0.08, p.z + 5), frames.length ? 1 - Math.exp(-9 * dt) : 1);
    frames.push({ t, p: p.clone(), v: v.clone(), eye: eye.clone(), aim: aim.clone(), line, load, bank: v.x });
    t += dt;
  }
  const length = t;
  // Where scrolling almost stops time: the top of the first free flight, half way through his somersault
  const slow = (at) => ramp(at, 4.68, 4.92) * (1 - ramp(at, 5.24, 5.5));
  const spent = [0];
  for (let i = 1; i < frames.length; i++) spent.push(spent[i - 1] + (1 + 3.6 * slow(i / HZ)) / HZ);
  const whole = spent.at(-1);
  const out = { p: new THREE.Vector3(), v: new THREE.Vector3(), eye: new THREE.Vector3(), aim: new THREE.Vector3() };
  return {
    length, lines, frames, slow,
    // The second of flight at a point of the scroll, 0 to 1, and the other way round
    when(s) {
      const want = clamp(s) * whole;
      let lo = 0, hi = spent.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (spent[m] <= want) lo = m; else hi = m; }
      return (lo + (want - spent[lo]) / (spent[hi] - spent[lo])) / HZ;
    },
    scrollAt: (at) => spent[Math.min(spent.length - 1, Math.round(at * HZ))] / whole,
    at(time) {
      const f = clamp(time * HZ, 0, frames.length - 1.001), i = Math.floor(f), k = f - i, a = frames[i], b = frames[i + 1];
      for (const key of ['p', 'v', 'eye', 'aim']) out[key].lerpVectors(a[key], b[key], k);
      out.line = a.line; out.load = a.load; out.bank = a.bank; out.time = time;
      out.loose = lines.findLast((l) => l.end <= time && time - l.end < 1.1);
      out.next = lines.find((l) => l.fired > time);
      out.last = lines.findLast((l) => l.end <= time);
      return out;
    },
  };
}
