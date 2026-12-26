// The storm: rain that moves by real speeds, splashes, drifting sheets, and branching lightning.
import * as THREE from 'three';
import { seeded } from './util.js';
import { real } from './pace.js';

const BOX = 26;
export function createRain(low, uFlash) {
  const rnd = seeded(77), group = new THREE.Group();
  const quad = (attrs, count) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, size] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * size }, rnd), size));
    g.instanceCount = count;
    return g;
  };
  const U = {
    uCam: { value: new THREE.Vector3() }, uShift: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3(0, -9, 0) },
    uTime: { value: 0 }, uSlow: { value: 0 }, uBead: { value: 1 }, uPix: { value: 0.0015 }, uFlash,
  };
  U.uSnow = { value: 0 };
  const make = (geo, vertexShader, fragmentShader, extra) => {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...extra }));
    m.frustumCulled = false;
    m.renderOrder = 20;
    group.add(m);
    return m;
  };
  // Falling drops. Each streak points along the drop's speed relative to the camera.
  const DROPS = low ? 1700 : 6500;
  const drops = make(
    quad([['seed', 4]], DROPS),
    `attribute vec4 seed; uniform vec3 uCam, uShift, uRel; uniform float uSlow, uBead, uPix, uSnow, uTime; varying vec2 vQ; varying float vA, vWarm, vDrop;
    void main(){
      float size = .55+seed.w*seed.w*.9;
      vec3 c = mod(seed.xyz*${BOX}.+uShift*(.86+.28*seed.w)-uCam, ${BOX}.)-${BOX / 2}.+uCam;
      vec3 rel = uRel*(.9+.2*seed.w);
      float speed = length(rel);
      vec3 dir = speed > .01 ? rel/speed : vec3(0.,-1.,0.);
      float len = clamp(speed*.021, .008, 1.1);
      float dist = distance(c,cameraPosition);
      float real = .0011*size, w = max(real, uPix*dist*.62);
      vec3 side = normalize(cross(dir, c-cameraPosition)+vec3(1e-5));
      // In slow motion the streak shrinks into a hanging, trembling drop
      len = mix(len, .0085*uBead*size*(1.+.25*sin(seed.x*60.+uSlow*3.)), step(.5,uSlow));
      w = mix(w, max(.0036*uBead*size, uPix*dist*.6), step(.5,uSlow));
      if(uSnow > .5){
        c += vec3(sin(uTime*.9+seed.x*40.),0.,cos(uTime*.7+seed.y*40.))*.35;
        real = .017*size; w = max(real, uPix*dist*1.1); len = max(w*2., speed*.011);
      }
      vec3 p = c+side*position.x*w-dir*(position.y-.5)*len;
      vQ = vec2(position.x, position.y); vDrop = step(.5,uSlow);
      vA = min(1.,real*2.4/w)*smoothstep(${BOX / 2}.,${BOX / 2 - 5}.,dist)*smoothstep(.25,.9,dist);
      vA = mix(vA, min(1.,.0036*uBead*size/w)*smoothstep(4.+5.*uBead,4.,dist)*smoothstep(.2,.6,dist), vDrop);
      if(uSnow > .5) vA = min(1.,real*1.6/w)*smoothstep(13.,8.,dist)*smoothstep(.5,1.6,dist);
      vWarm = exp(-max(p.y,0.)/34.);
      gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    `varying vec2 vQ; varying float vA, vWarm, vDrop; uniform float uFlash, uSnow;
    void main(){
      if(uSnow > .5){ float f = smoothstep(1.,.15,length(vec2(vQ.x,vQ.y*2.-1.)))*vA*.95; gl_FragColor = vec4(mix(vec3(.72,.8,.9),vec3(1.,.8,.6),vWarm)*f, f*.8); }
      else {
      vec3 sky = mix(vec3(.34,.44,.5), vec3(.85,.55,.3), vWarm)+uFlash*vec3(1.3,1.5,1.8);
      // Water bends light: bright rim, dark middle, soft tail
      float x = abs(vQ.x), line = (1.-x*x)*(.5+.7*smoothstep(.2,.75,x));
      float tail = smoothstep(0.,.18,vQ.y)*smoothstep(1.,.45,vQ.y);
      vec2 d = vec2(vQ.x, vQ.y*2.-1.); float r = length(d);
      float ball = smoothstep(1.,.86,r)*(.16+.75*pow(r,4.)*smoothstep(.8,-.8,d.y)+1.9*smoothstep(.34,.08,length(d-vec2(-.32,-.42))));
      float a = mix(line*tail, ball, vDrop)*vA;
      gl_FragColor = vec4(sky*a, a*.25);
      }
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
  );
  // Splashes on the ledge and roof: a spreading ring and a few thrown droplets
  const splash = make(
    quad([['seed', 4]], low ? 160 : 620),
    `attribute vec4 seed; uniform float uTime, uPix; varying vec2 vQ; varying float vAge, vKind, vFade;
    float h(float n){ return fract(sin(n*127.1)*43758.5453); }
    void main(){
      float life = uTime*(2.2+seed.w)+seed.x*17., turn = floor(life); vAge = fract(life);
      vec2 r = vec2(h(turn+seed.y*311.), h(turn*1.7+seed.z*173.));
      bool ledge = seed.w < .5;
      vec3 c = ledge ? vec3((r.x-.5)*8., 120.004, -.59+r.y*.78) : vec3((r.x-.5)*18., 119.006, -1.-r.y*11.);
      vKind = step(.5,fract(seed.x*7.));
      float dist = distance(c,cameraPosition);
      vec3 p; vQ = vec2(position.x, position.y*2.-1.);
      if(vKind < .5){ float s = .006+.034*sqrt(vAge)*(.6+seed.y); p = c+vec3(vQ.x*s,0.,vQ.y*s); }
      else {
        vec2 a = vec2(cos(seed.z*40.),sin(seed.z*40.))*(.02+.05*seed.y);
        vec3 o = c+vec3(a.x*vAge,(.32+.4*seed.y)*vAge*.3-.45*vAge*vAge*.35,a.y*vAge);
        float s = max(.0016, uPix*dist*.6);
        vec3 rt = normalize(cross(vec3(0.,1.,0.),cameraPosition-o));
        p = o+rt*vQ.x*s+vec3(0.,vQ.y*s*1.6,0.);
      }
      vFade = smoothstep(13.,5.,dist);
      gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    `varying vec2 vQ; varying float vAge, vKind, vFade; uniform float uFlash;
    void main(){
      float r = length(vQ), ring = smoothstep(.62,.84,r)*smoothstep(1.,.88,r)*(1.-vAge)*(1.-vAge)*.3, dot_ = smoothstep(1.,.2,r)*(1.-vAge*.7);
      float a = mix(ring,dot_,vKind)*vFade;
      gl_FragColor = vec4((vec3(.42,.54,.6)+uFlash*1.4)*a, a*.2);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
  );
  // Distant rain blowing past in sheets
  let sheets;
  if (!low) {
    sheets = make(
      new THREE.CylinderGeometry(34, 34, 90, 40, 1, true),
      `varying vec2 vP; void main(){ vP = vec2(atan(position.x,position.z)*34., position.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      `varying vec2 vP; uniform float uTime, uFlash; uniform vec3 uShift;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 p = vec2(vP.x+vP.y*.09, vP.y-uShift.y);
        float gust = smoothstep(.42,.85, n(vec2(p.x*.05-uTime*.33, vP.y*.018+uTime*.08))*.7+n(vec2(p.x*.16-uTime*.6,vP.y*.04))*.4);
        float st = n(vec2(p.x*7.,p.y*.32))*n(vec2(p.x*15.+4.,p.y*.5));
        float a = gust*(.02+.11*st*st*2.)*smoothstep(45.,20.,abs(vP.y));
        gl_FragColor = vec4((vec3(.32,.42,.47)+uFlash*vec3(.9,1.,1.2))*a, a*.5);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
      { side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }
    );
    sheets.renderOrder = 15;
  }
  let kind = 'storm', few = false; // few: smooth mode, a third of the drops and no far-off sheets
  const FALL = new THREE.Vector3(1.5, -9.2, -0.7), was = new THREE.Vector3(), vel = new THREE.Vector3(), step = new THREE.Vector3();
  let last = null, shot;
  return {
    group,
    thin(on) { few = on; splash.geometry.instanceCount = Math.round((low ? 160 : 620) * (on ? 0.4 : 1)); this.weather(kind); },
    weather(k) {
      kind = k;
      drops.geometry.instanceCount = Math.round(DROPS * { storm: 1, drizzle: 0.3, clear: 0, snow: 0.8 }[k] * (few ? 0.35 : 1));
      drops.visible = k !== 'clear';
      U.uSnow.value = k === 'snow' ? 1 : 0;
      if (sheets) sheets.visible = k === 'storm' && !few;
      if (k === 'snow') FALL.set(0.9, -1.7, -0.5); else FALL.set(1.5, -9.2, -0.7);
    },
    // time runs slower during slow motion; clock is real seconds
    update(camera, time, clock, slow, roof, bead = 1) {
      U.uBead.value = bead; // how big the hanging drops are
      const dt = last === null ? 0 : clock - last;
      last = clock;
      U.uTime.value = time;
      U.uShift.value.copy(FALL).multiplyScalar(time);
      U.uShift.value.x += Math.sin(time * 0.7) * 0.8;
      step.subVectors(camera.position, was);
      was.copy(camera.position);
      if (camera.userData.shot !== shot || step.length() >= 6) vel.set(0, camera.userData.speed ?? 0, 0);
      else if (dt > 0.001) vel.lerp(step.divideScalar(dt), 0.5);
      shot = camera.userData.shot;
      U.uRel.value.copy(FALL).sub(vel);
      U.uSlow.value = slow ? 1 + clock : 0;
      U.uCam.value.copy(camera.position);
      U.uPix.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(400, innerHeight);
      splash.visible = roof && (kind === 'storm' || kind === 'drizzle');
      if (sheets) sheets.position.copy(camera.position);
    },
  };
}

/* ---------- Lightning ---------- */
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
// A strike is a faint leader, then several return strokes down the same channel
export function strikeAt(age, id) {
  if (age < 0 || age > 1.6) return 0;
  let sum = age < 0.05 ? 0.12 * (age / 0.05) : 0, at = 0.05;
  const strokes = 2 + Math.floor(hash(id) * 3);
  for (let i = 0; i < strokes; i++) {
    if (age >= at) sum += (i ? 0.45 + 0.4 * hash(id + i * 3) : 1) * Math.exp(-(age - at) / (i === strokes - 1 ? 0.17 : 0.035));
    at += 0.05 + 0.09 * hash(id * 2 + i);
  }
  return Math.min(1.25, sum);
}
const FILM = [[6.5, 101], [8.52, 104]];
// Which strike is happening now: scripted ones in the film, then the storm rolls on by itself
export function storm(t, clock) {
  if (t < 11.75) {
    for (const [at, id] of FILM) if (t >= at && t < at + 1.6) return { id, power: strikeAt(real(t) - real(at), id), near: id === 104 ? 1 : 0.75 };
    return { id: 0, power: 0, near: 0 };
  }
  const n = Math.floor(clock / 9), near = 0.2 + 0.8 * hash(n + 0.7);
  const age = clock - n * 9 - 0.6 - 6 * hash(n + 0.3);
  return age >= 0 && age < 1.6 ? { id: 1000 + n, power: strikeAt(age, n) * (0.35 + 0.5 * near), near } : { id: 0, power: 0, near: 0 };
}

export function createBolts() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 info; varying vec2 vI; void main(){ vI = info; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vI; uniform float uPower;
      void main(){
        float x = abs(vI.x), core = smoothstep(.16,.05,x), halo = pow(1.-x,3.)*.16;
        gl_FragColor = vec4((vec3(1.,1.,1.)*core*5.+vec3(.42,.55,1.)*halo)*uPower*vI.y, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const shapes = [3, 8, 21, 34, 55].map((s) => {
    const rnd = seeded(s), P = [], I = [], F = [];
    const ribbon = (pts, w, bright) => {
      pts.forEach(([x, y], i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, k = w * (1 - (i / pts.length) * 0.55), n = P.length / 3;
        P.push(x - (dy / l) * k, y + (dx / l) * k, 0, x + (dy / l) * k, y - (dx / l) * k, 0);
        const v = bright * (1 - (i / pts.length) * 0.3);
        F.push(-1, v, 1, v);
        if (i) I.push(n - 2, n - 1, n, n, n - 1, n + 1);
      });
    };
    const grow = (x, y, lean, length, w, bright, depth) => {
      const pts = [[x, y]];
      let a = lean;
      for (let left = length; left > 0; ) {
        const s2 = 2.5 + rnd() * 7;
        a += (lean - a) * 0.35 + (rnd() - 0.5) * 1.25;
        x += Math.sin(a) * s2; y -= Math.cos(a) * s2; left -= s2;
        pts.push([x, y]);
        if (depth < 3 && rnd() < (depth ? 0.08 : 0.13)) grow(x, y, a + (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.5), left * (0.2 + rnd() * 0.35), w * 0.5, bright * 0.4, depth + 1);
      }
      ribbon(pts, w, bright);
    };
    grow(0, 190, (rnd() - 0.5) * 0.3, 250, 5.5, 1, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('info', new THREE.Float32BufferAttribute(F, 2));
    g.setIndex(I);
    return g;
  });
  const mesh = new THREE.Mesh(shapes[0], material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  const dir = new THREE.Vector3(0, 0.3, 1);
  let current = 0;
  return {
    mesh, dir,
    update(camera, s) {
      if (s.id && s.id !== current) {
        current = s.id;
        mesh.geometry = shapes[s.id % shapes.length];
        // Film strikes have fixed places, in the gap beside the tower and past the ledge;
        // later ones land over the avenue
        const yaw = s.id === 101 ? 3.46 : s.id === 104 ? 3.28 : (hash(s.id + 5) < 0.5 ? -1 : 1) * (0.03 + 0.09 * hash(s.id + 9));
        dir.set(Math.sin(yaw), 0.22, Math.cos(yaw)).normalize();
      }
      mesh.visible = s.power > 0.02;
      material.uniforms.uPower.value = s.power;
      const far = 560 - 130 * s.near;
      mesh.position.set(camera.position.x + dir.x * far, 110, camera.position.z + dir.z * far);
      mesh.rotation.y = Math.atan2(-dir.x, -dir.z);
    },
  };
}

/* ---------- Chain lightning ---------- */
// After a near strike the charge hops down the avenue, from one wall to the one across, each arc lit a moment after the last.
const HOPS = 7, BITS = 16, GAP = 0.055;
// faceAt(side, z): how far from the middle of the avenue the wall stands there
export function createChain(low) {
  const forks = low ? 1 : 3, strips = HOPS * (1 + forks), n = strips * (BITS + 1) * 2;
  const P = new Float32Array(n * 3), T = new Float32Array(n * 3), I = new Float32Array(n * 3), idx = [];
  for (let s = 0; s < strips; s++) for (let i = 0; i < BITS; i++) {
    const v = (s * (BITS + 1) + i) * 2;
    idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, a] of [['position', P], ['along', T], ['info', I]]) g.setAttribute(name, new THREE.BufferAttribute(a, 3));
  g.setIndex(idx);
  const u = { uAge: { value: 9 }, uPower: { value: 1 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 along, info; varying float vX; varying vec2 vI;
      void main(){
        vec4 p = viewMatrix*vec4(position,1.); vec3 t = mat3(viewMatrix)*along;
        vec2 s = normalize(vec2(-t.y,t.x)+1e-5);
        // Never thinner than a pixel or two far off, and wide enough to carry its own halo
        p.xy += s*info.x*max(.5,-p.z*.0085)*info.z;
        vX = info.x; vI = info.yz; gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: `varying float vX; varying vec2 vI; uniform float uAge, uPower;
      void main(){
        float a = uAge-vI.x*${GAP}; if(a < 0.) discard;
        // Lit hard, then two weaker flickers as the channel dies
        float life = exp(-a*9.)+.5*exp(-abs(a-.19)*38.)+.35*exp(-abs(a-.33)*30.);
        float x = abs(vX), core = smoothstep(.2,.06,x), halo = pow(max(1.-x,0.),3.)*.2;
        gl_FragColor = vec4((vec3(1.,.98,1.)*core*5.+vec3(.4,.52,1.)*halo)*life*uPower*vI.y,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 13;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), lift = new THREE.Vector3();
  let current = 0, born = -9;
  const strip = (s, hop, from, to, rough, bright, rnd) => {
    const pts = [], span = from.distanceTo(to);
    side.subVectors(to, from).normalize();
    lift.set(0, 1, 0).addScaledVector(side, -side.y).normalize();
    side.cross(lift);
    let x = 0, y = 0;
    for (let i = 0; i <= BITS; i++) {
      const k = i / BITS, pin = Math.sin(k * Math.PI) ** 0.6;
      x += (rnd() - 0.5) * rough; y += (rnd() - 0.5) * rough;
      pts.push(new THREE.Vector3().lerpVectors(from, to, k).addScaledVector(side, x * pin * span).addScaledVector(lift, (y + 0.09 * Math.sin(k * Math.PI)) * pin * span));
    }
    pts.forEach((p, i) => {
      d.subVectors(pts[Math.min(BITS, i + 1)], pts[Math.max(0, i - 1)]);
      for (const e of [0, 1]) {
        const v = (s * (BITS + 1) + i) * 2 + e, thin = bright < 1 ? 1 - (i / BITS) * 0.8 : 1;
        p.toArray(P, v * 3); d.toArray(T, v * 3);
        I[v * 3] = e ? 1 : -1; I[v * 3 + 1] = hop + (i / BITS) * 0.8; I[v * 3 + 2] = bright * thin;
      }
    });
    return pts;
  };
  return {
    mesh,
    // s: the strike happening now. at: where he is
    update(time, s, at, faceAt) {
      if (s.id && s.id !== current) {
        current = s.id;
        if (s.near > 0.3) {
          const rnd = seeded(s.id * 7 + 3);
          let way = rnd() < 0.5 ? 1 : -1, z = at.z + 46 + rnd() * 14;
          born = time;
          const node = (v) => v.set(way * (faceAt(way, z) - 0.3), at.y + 8 + rnd() * 26, z);
          node(a);
          for (let h = 0; h < HOPS; h++) {
            way = rnd() < 0.82 ? -way : way;
            z += 24 + rnd() * 20;
            node(b);
            const pts = strip(h * (1 + forks), h, a, b, 0.075, 1, rnd);
            for (let k = 0; k < forks; k++) {
              const from = pts[3 + Math.floor(rnd() * (BITS - 6))];
              c.set((rnd() - 0.5) * 16, (rnd() - 0.65) * 18, 4 + rnd() * 14).add(from);
              strip(h * (1 + forks) + 1 + k, h + 0.3, from, c, 0.12, 0.42, rnd);
            }
            a.copy(b);
          }
          for (const name of ['position', 'along', 'info']) g.attributes[name].needsUpdate = true;
        }
      }
      const age = time - born;
      mesh.visible = age >= 0 && age < 1.1;
      u.uAge.value = age - 0.05;
    },
  };
}
