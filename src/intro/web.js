// The skills web: strung across the avenue by one shot from the hero.
// Every crossing is a small weight on springs, so a pluck really travels along the threads.
import * as THREE from 'three';
import { mixPose, stretch, POSES } from './hero.js';
import { ramp, lerp, clamp, seeded } from './util.js';

const SPOKES = 16, RINGS = 9, HUB = SPOKES * RINGS, STEP = 1 / 120;
const DEPTH = 7; // metres from the lens to the web
const BASE = new THREE.Vector3(0, 60, 150); // where the camera stands in the avenue
export const HIT = 0.135, SPUN = 0.36; // scroll at which the shot lands, and the web is complete

export function createWeb(low) {
  const rnd = seeded(41);
  const angle = Array.from({ length: SPOKES }, (_, i) => ((i + (rnd() - 0.5) * 0.4) / SPOKES) * Math.PI * 2);
  // Crossings in web units: the outer ring is at 1
  const nodes = [];
  for (let i = 0; i < SPOKES; i++) for (let j = 0; j < RINGS; j++) {
    const r = 0.1 + 0.9 * ((j / (RINGS - 1)) ** 0.9) * (0.97 + 0.06 * rnd());
    nodes.push({ i, j, a: angle[i], x: Math.cos(angle[i]) * r, y: Math.sin(angle[i]) * r, r, born: 0.3 + (0.66 * (j + i / SPOKES)) / RINGS });
  }
  nodes.push({ i: 0, j: -1, a: 0, x: 0, y: 0, r: 0, born: 0 });
  const id = (i, j) => (j < 0 ? HUB : ((i + SPOKES) % SPOKES) * RINGS + j);

  /* ---------- Threads: ribbons that always face the lens ---------- */
  const pts = [], tan = [], info = [], look = [], idx = [];
  // each point: position, the two crossings it hangs between, and how far along
  const run = (steps, at, link, width, born) => {
    let len = rnd() * 9, px, py;
    for (let s = 0; s <= steps; s++) {
      const k = s / steps, [x, y] = at(k), [x1, y1] = at(Math.min(1, k + 0.01)), [x0, y0] = at(Math.max(0, k - 0.01));
      if (s) len += Math.hypot(x - px, y - py);
      px = x; py = y;
      const [a, b, m, hold = 1] = link(k), n = pts.length;
      for (const e of [-1, 1]) {
        pts.push({ x, y, a, b, m, hold });
        tan.push(x1 - x0, y1 - y0);
        info.push(e, width, len, born(k));
        look.push(x, y);
      }
      if (s) idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
  };
  for (let i = 0; i < SPOKES; i++) {
    let last = nodes[HUB];
    for (let j = 0; j < RINGS; j++) {
      const from = last, to = nodes[id(i, j)];
      run(low ? 3 : 5, (k) => [lerp(from.x, to.x, k), lerp(from.y, to.y, k)], (k) => [id(i, j - 1), id(i, j), k], 0.0085, (k) => lerp(from.r, to.r, k) * 0.4);
      last = to;
    }
    // On out to the buildings, past the edge of the picture
    run(12, (k) => [last.x * (1 + 4 * k), last.y * (1 + 4 * k)], () => [id(i, RINGS - 1), HUB, 0, 0], 0.0085, (k) => 0.4 + 0.1 * k);
  }
  for (let j = 0; j < RINGS; j++) for (let i = 0; i < SPOKES; i++) {
    const p = nodes[id(i, j)], q = nodes[id(i + 1, j)], next = 0.66 / RINGS / SPOKES;
    run(low ? 5 : 8, (k) => { const s = 1 - 0.09 * Math.sin(k * Math.PI); return [lerp(p.x, q.x, k) * s, lerp(p.y, q.y, k) * s]; },
      (k) => [id(i, j), id(i + 1, j), k], 0.0055, (k) => p.born + next * k);
  }
  const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(pts.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('tan', new THREE.Float32BufferAttribute(tan, 2));
  geo.setAttribute('info', new THREE.Float32BufferAttribute(info, 4));
  geo.setAttribute('spot', new THREE.Float32BufferAttribute(look, 2));
  geo.setIndex(idx);
  const u = {
    uTime: { value: 0 }, uGrow: { value: 0 }, uPix: { value: 0.001 }, uSize: { value: new THREE.Vector2(1, 1) },
    uSector: { value: new THREE.Vector3(0, 0, 0) }, uPulse: { value: new THREE.Vector3(0, 0, 9) },
  };
  const threads = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec2 tan, spot; attribute vec4 info; uniform vec2 uSize; uniform float uPix;
      varying float vSide, vLen, vBorn, vThin; varying vec2 vSpot;
      void main(){
        vec4 v = modelViewMatrix*vec4(position,1.);
        vec2 t = normalize(tan*uSize);
        // Never thinner than the screen can draw: it dims instead, so it does not shimmer
        float least = uPix*-v.z*.75, w = max(info.y,least);
        v.xy += vec2(-t.y,t.x)*info.x*w;
        vThin = info.y/w; vSide = info.x; vLen = info.z*uSize.y; vBorn = info.w; vSpot = spot;
        gl_Position = projectionMatrix*v;
      }`,
    fragmentShader: `
      uniform float uTime, uGrow; uniform vec2 uSize; uniform vec3 uSector, uPulse;
      varying float vSide, vLen, vBorn, vThin; varying vec2 vSpot;
      void main(){
        if(vBorn > uGrow) discard;
        // Two strands wound round each other
        float a = vLen*95., s1 = sin(a)*.5, front = cos(a);
        float d1 = abs(vSide-s1), d2 = abs(vSide+s1), near = front > 0. ? d1 : d2;
        float body = max(smoothstep(.62,.1,near), smoothstep(.55,.1,min(d1,d2))*.55);
        vec3 c = mix(vec3(.12,.06,.014), vec3(.86,.49,.13), body);
        // Red and blue glints slide along the gold
        float g = fract(vLen*.42-uTime*.07), turn = mod(floor(vLen*.42-uTime*.07),2.);
        vec3 dye = turn < .5 ? vec3(1.9,.07,.1) : vec3(.12,.36,2.1);
        c = mix(c, dye, smoothstep(.1,.05,abs(g-.5))*.85);
        // The chosen part of the web lights up
        float ang = atan(vSpot.y,vSpot.x), off = abs(mod(ang-uSector.x+3.14159,6.28318)-3.14159);
        float in_ = smoothstep(uSector.y+.04,uSector.y-.04,off)*step(length(vSpot),1.06)*uSector.z;
        c *= mix(1.-.5*uSector.z, 2.1, in_);
        // Light runs outward from a plucked crossing, and along the growing tip
        float ring = length((vSpot-uPulse.xy)*uSize)-uPulse.z*3.4;
        c += vec3(1.6,.85,.3)*exp(-ring*ring*26.)*exp(-uPulse.z*3.2);
        c += vec3(2.2,1.15,.25)*smoothstep(.035,0.,uGrow-vBorn)*step(uGrow,1.);
        gl_FragColor = vec4(c*mix(.45,1.,vThin),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  threads.frustumCulled = false;

  // Rain caught where a skill hangs
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial(), 48);
  beads.frustumCulled = false;
  beads.count = 0;
  // A veil of dark air behind the web, so words read over the city lights
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: '#03070d', transparent: true, depthWrite: false }));
  veil.renderOrder = 16;
  veil.position.z = -0.8;

  const group = new THREE.Group(); // local x is right on screen, y is up, z is toward the lens
  group.rotation.y = Math.PI;
  group.add(threads, beads, veil);
  group.visible = false;

  /* ---------- The springs ---------- */
  const N = nodes.length, D = new Float32Array(N * 3), S = new Float32Array(N * 3), F = new Float32Array(N * 3);
  const links = [];
  for (let i = 0; i < SPOKES; i++) for (let j = 0; j < RINGS; j++) links.push([id(i, j), id(i, j - 1), j ? 1 : 0.35], [id(i, j), id(i + 1, j), 0.7]);
  // Flat lists: these are walked thousands of times a second
  const LA = Uint16Array.from(links, (l) => l[0] * 3), LB = Uint16Array.from(links, (l) => l[1] * 3), LK = Float32Array.from(links, (l) => l[2] * 780);
  const HOLD = Float32Array.from({ length: N * 3 }, (_, k) => (nodes[(k / 3) | 0].r > 0.97 ? 420 : 34));
  const PX = Float32Array.from(pts, (p) => p.x), PY = Float32Array.from(pts, (p) => p.y), PM = Float32Array.from(pts, (p) => p.m);
  const PA = Uint16Array.from(pts, (p) => p.a * 3), PB = Uint16Array.from(pts, (p) => p.b * 3), PH = Float32Array.from(pts, (p) => (p.hold ? 1 : 0));
  let carry = 0;
  function settle(dt, time) {
    carry = Math.min(carry + dt, 0.05);
    while (carry >= STEP) {
      carry -= STEP;
      for (let k = 0; k < N * 3; k++) F[k] = -HOLD[k] * D[k];
      for (let l = 0; l < LA.length; l++) {
        const p = LA[l], q = LB[l], k = LK[l];
        const x = (D[q] - D[p]) * k, y = (D[q + 1] - D[p + 1]) * k, z = (D[q + 2] - D[p + 2]) * k;
        F[p] += x; F[p + 1] += y; F[p + 2] += z;
        F[q] -= x; F[q + 1] -= y; F[q + 2] -= z;
      }
      const slow = Math.exp(-2.1 * STEP);
      for (let n = 0; n < N; n++) {
        F[n * 3 + 2] += Math.sin(time * 0.9 + nodes[n].x * 2.2) * 1.5 + Math.sin(time * 2.3 + nodes[n].y * 3) * 0.7; // wind
        for (let c = 0; c < 3; c++) { const q = n * 3 + c; S[q] = (S[q] + F[q] * STEP) * slow; D[q] = clamp(D[q] + S[q] * STEP, -0.5, 0.5); }
      }
    }
  }

  let view = { fov: 45, cx: 0, cy: 0, rx: 1, ry: 1 }, hung = [], shown = 0, pulse = 9;
  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), tint = new THREE.Color();
  return {
    group, nodes, alone: false, // alone: only the chosen words are shown
    get view() { return view; },
    get grow() { return u.uGrow.value; },
    // Fit the web to the window. cx, cy, rx, ry are in screen units from -1 to 1
    fit(aspect) {
      const tall = aspect < 1.1, fov = tall ? 58 : 45, half = Math.tan((fov * Math.PI) / 360) * DEPTH;
      const wide = clamp((aspect - 1.1) / 0.5);
      view = tall ? { tall, fov, half, aspect, cx: 0, cy: 0.06, rx: 0.86, ry: 0.56 } : { tall, fov, half, aspect, cx: lerp(0.36, 0.34, wide), cy: 0.04, rx: 0.56, ry: 0.8 };
      u.uSize.value.set(view.rx * half * aspect, view.ry * half);
      group.position.set(BASE.x - view.cx * half * aspect, BASE.y + view.cy * half, BASE.z + DEPTH);
      return view;
    },
    hang: (list) => { hung = list; beads.count = list.length; },
    // A push at a crossing, in metres per second
    pluck(n, x, y, z, reach = 0.16) {
      for (let k = 0; k < N; k++) {
        const w = Math.exp(-((nodes[k].x - nodes[n].x) ** 2 + (nodes[k].y - nodes[n].y) ** 2) / (reach * reach));
        if (w > 0.02) { S[k * 3] += x * w; S[k * 3 + 1] += y * w; S[k * 3 + 2] += z * w; }
      }
    },
    glow(n) { u.uPulse.value.set(nodes[n].x, nodes[n].y, 0); pulse = 0; },
    sector(mid, half, on) { u.uSector.value.set(mid, half, on); },
    // World position and sideways speed of a crossing
    at(n, out) {
      out.set(nodes[n].x * u.uSize.value.x + D[n * 3], nodes[n].y * u.uSize.value.y + D[n * 3 + 1], D[n * 3 + 2]);
      return group.localToWorld(out);
    },
    drift: (n) => S[n * 3],
    update(grow, dt, time, camera, active) {
      if (shown <= 0 && grow > 0 && dt > 0) this.pluck(HUB, 0, 0, -5, 0.3); // the shot lands
      shown = grow;
      settle(dt, time);
      pulse += dt;
      u.uPulse.value.z = pulse;
      u.uTime.value = time;
      u.uGrow.value = grow * 1.04;
      u.uPix.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, innerHeight);
      veil.material.opacity = (this.alone ? 0.74 : 0.62) * ramp(grow, 0, 0.5);
      const { x: sx, y: sy } = u.uSize.value, P = pos.array;
      for (let i = 0, k = 0; i < PX.length; i++, k += 3) {
        const A = PA[i], B = PB[i], m = PM[i], on = PH[i];
        P[k] = PX[i] * sx + (D[A] + (D[B] - D[A]) * m) * on;
        P[k + 1] = PY[i] * sy + (D[A + 1] + (D[B + 1] - D[A + 1]) * m) * on;
        P[k + 2] = (D[A + 2] + (D[B + 2] - D[A + 2]) * m) * on;
      }
      pos.needsUpdate = true;
      hung.forEach((n, i) => {
        const on = ramp(u.uGrow.value, nodes[n].born, nodes[n].born + 0.05), lit = active(i);
        const r = Math.max(0.0001, on * (lit ? 0.042 : this.alone ? 0 : 0.03) * (view.tall ? 0.85 : 1));
        beads.setMatrixAt(i, m4.makeScale(r, r * 1.15, r).setPosition(v3.set(nodes[n].x * sx + D[n * 3], nodes[n].y * sy + D[n * 3 + 1], D[n * 3 + 2])));
        beads.setColorAt(i, lit ? tint.setRGB(2.4, 1.15, 0.3) : tint.setRGB(0.42, 0.5, 0.6));
      });
      beads.instanceMatrix.needsUpdate = true;
      if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
    },
  };
}

/* ---------- The shot: he swings in on a line, fires, and stays to watch ---------- */
export function createWebShot(web, { camera, hero, thread, loose, key, pos, look, lightHero }) {
  const up = new THREE.Vector3(), fwd = new THREE.Vector3(), rt = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  const basis = new THREE.Matrix4(), lean = new THREE.Quaternion(), wind = new THREE.Vector3(), pull = new THREE.Vector3(), P = {}, eye = new THREE.Vector3();
  const ROPE = 9, SHOULDER = new THREE.Vector3(-0.19, 0.42, 0.04);
  let was = 0;
  return (p, dt, time, { active = () => false, nudge = { x: 0, y: 0 } } = {}) => {
    const v = web.view, near = v.tall ? 6.5 : 5.3, half = Math.tan((v.fov * Math.PI) / 360) * near;
    // He arrives on the end of his line and settles, still swaying a little
    const come = 1 - ramp(p, -0.2, 0.06);
    const swing = come * 0.62 - 0.1 * Math.sin(ramp(p, 0, 0.2) * Math.PI) * (1 - come) + Math.sin(time * 0.95) * 0.022;
    const hx = (v.tall ? -0.6 : -0.5) * half * v.aspect, hy = (v.tall ? -0.79 : -0.42) * half;
    // On a narrow screen the line leans away to the wall, clear of the title and the web
    const tilt = v.tall ? 0.26 : 0;
    const pivot = a.set(BASE.x - hx + Math.sin(tilt) * ROPE, BASE.y + hy + Math.cos(tilt) * ROPE, BASE.z + near);
    pos.set(pivot.x - Math.sin(tilt - swing) * ROPE, pivot.y - Math.cos(tilt - swing) * ROPE, pivot.z);
    up.subVectors(pivot, pos).normalize();
    const yaw = 0.62 + Math.sin(time * 0.5) * 0.07 - come * 0.5;
    fwd.set(-Math.sin(yaw), 0, Math.cos(yaw));
    rt.crossVectors(up, fwd).normalize();
    fwd.crossVectors(rt, up);
    hero.group.position.copy(pos);
    hero.group.quaternion.setFromRotationMatrix(basis.makeBasis(rt, up, fwd));
    lean.copy(hero.group.quaternion).invert();

    // Right arm: up to the web, fire, a small kick, then rest
    mixPose(POSES.hangL, POSES.driveL, clamp(come * 1.2 + 0.25 + 0.12 * Math.sin(time * 0.95)), P);
    const aim = ramp(p, 0.035, 0.1) * (1 - ramp(p, 0.27, 0.36));
    web.at(web.nodes.length - 1, b);
    const kick = p > 0.1 ? Math.exp(-(p - 0.1) * 60) * ramp(p, 0.1, 0.106) : 0;
    d.copy(b).sub(pos).applyQuaternion(lean).sub(SHOULDER).normalize();
    const to = (x, k, i) => lerp(x[i], [SHOULDER.x, SHOULDER.y, SHOULDER.z][i] + d.getComponent(i) * k, aim);
    const elbow = [0, 1, 2].map((i) => to(P.elR, 0.25, i) + aim * [-0.09, -0.1, 0][i]);
    P.haR = [0, 1, 2].map((i) => to(P.haR, 0.53 - 0.07 * kick, i));
    P.elR = elbow;
    P.roR = lerp(P.roR, 1.2, aim); P.exR = lerp(P.exR, 0.7, aim); P.cuR = lerp(P.cuR, 1, aim); P.fiR = lerp(P.fiR, 0, aim);
    const speed = dt > 0 ? clamp((swing - was) / dt, -1.5, 1.5) : 0;
    was = swing;
    wind.set(1.4 - speed * 5, 0.5, -1.2).applyQuaternion(lean);
    hero.update(P, P, 0, { wind, gravity: pull.set(0, -9.81, 0).applyQuaternion(lean), time });
    hero.setGlow(2.6 + aim * 1.8);
    hero.group.visible = true;

    // The line he hangs from, and the one he fires
    d.copy(hero.joints.gripL).applyQuaternion(hero.group.quaternion).add(pos);
    stretch(loose, d, pivot, 0.012);
    Object.assign(loose.material.uniforms.uFade, { value: 1 });
    loose.material.uniforms.uSag.value = loose.material.uniforms.uWhip.value = 0;
    loose.visible = true;
    const out = clamp((p - 0.1) / (HIT - 0.1)), gone = ramp(p, 0.27, 0.35), T = thread.material.uniforms;
    T.uFade.value = 1 - gone;
    if (out > 0 && gone < 1) {
      a.copy(hero.joints.web).applyQuaternion(hero.group.quaternion).add(pos);
      stretch(thread, a, d.lerpVectors(a, b, 1 - (1 - out) ** 2), 0.012);
      T.uWhip.value = 0.7 * (1 - out);
      T.uSag.value = 0.5 * gone;
      thread.visible = true;
    }

    web.group.visible = p > -0.05;
    if (web.group.visible || web.grow > 0) web.update(clamp((p - HIT) / (SPUN - HIT)), dt, time, camera, active); // unseen, it can rest

    // Over his shoulder at first, then back to take in the whole web
    const back = ramp(p, 0.02, 0.32);
    eye.set(lerp(-0.62 * half * v.aspect * 0.55, 0, back), lerp(v.tall ? -1.1 : -0.35, 0, back), lerp(v.tall ? 0.9 : 1.5, 0, back));
    camera.userData.shot = 6;
    camera.userData.speed = 0;
    camera.position.set(BASE.x - eye.x - nudge.x * 0.22 + Math.sin(time * 0.4) * 0.04, BASE.y + eye.y + nudge.y * 0.14 + Math.sin(time * 0.53) * 0.03, BASE.z + eye.z);
    look.copy(camera.position); look.z += 10;
    camera.fov = v.fov;
    key.position.set(pos.x - 4, pos.y + 5, pos.z - 5);
    lightHero();
    return lerp(near, DEPTH, 0.45 + 0.35 * back) - eye.z; // focus distance
  };
}
