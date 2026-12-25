// What the endless swing looks like: a repeating avenue, the hurdles and the stars.
import * as THREE from 'three';
import { avenue, parts, ROW, ROWS } from './run.js';
import { topOff, capMeshes, mark } from './roofs.js';
import { seeded } from './util.js';

const LENGTH = ROW * ROWS, MAX = 72, MAX_STARS = 48;
// The billboards. Three short lines each: small, big, small.
const SIGNS = [
  ['#e2323f', '#fff', 'OPEN ALL NIGHT', 'COFFEE', 'he never sleeps'],
  ['#10204a', '#8fd0ff', 'ERROR', '404', 'sleep not found'],
  ['#ffa630', '#14100a', 'WARNING', 'PORT 22', 'is still open'],
  ['#e9eef7', '#14233c', 'THREAD & CO.', 'RED + BLUE', 'stronger together'],
  ['#5b1420', '#ffd3a0', 'BY ORDER OF THE CITY', 'NO SWINGING', 'yes, you'],
  ['#1b4a3b', '#e6ffe9', 'PATCH NOTES', 'v2.0.22', 'fixed: everything'],
  ['#3b6cff', '#fff', 'RAIN AGAIN?', 'UMBRELLAS', 'you will need one'],
  ['#f2dfc0', '#5b1420', 'LOST', 'ONE SHADOW', 'last seen on a roof'],
];
function atlas() {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 2048; c.height = 1024;
  g.textAlign = 'center';
  SIGNS.forEach(([back, ink, a, b, d], i) => {
    g.save();
    g.translate((i % 4) * 512, Math.floor(i / 4) * 512);
    g.fillStyle = back; g.fillRect(0, 0, 512, 512);
    g.fillStyle = ink;
    const say = (text, size, y, weight) => {
      g.font = `${weight} ${size}px 'Archivo Variable', sans-serif`;
      const w = g.measureText(text).width, k = Math.min(1, 430 / w);
      g.font = `${weight} ${size * k}px 'Archivo Variable', sans-serif`;
      g.fillText(text, 256, y);
    };
    say(a, 44, 130, 600); say(b, 170, 300, 850); say(d, 46, 400, 500);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createRunway(low, u, cityMat, haze, streetPlan) {
  const group = new THREE.Group(), rnd = seeded(41), boxes = [];
  for (const b of avenue()) boxes.push(b);
  const wide = low ? 3 : 5;
  for (let r = 0; r < ROWS; r++) for (let gx = -wide; gx <= wide; gx++) {
    if (Math.abs(gx) < 2) continue;
    boxes.push({ x: gx * ROW + (rnd() - 0.5) * 2, z: r * ROW, w: 18 + rnd() * 7, d: 19 + rnd() * 7, h: 60 + rnd() * 66 + Math.abs(gx) * 6 });
  }
  boxes.sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
  for (const b of boxes.slice(0, ROWS * (low ? 2 : 4))) {
    boxes.push({ x: b.x, z: b.z, w: b.w * 0.6, d: b.d * 0.6, h: b.h + 8 + rnd() * 10 });
    boxes.push({ x: b.x, z: b.z, w: b.w + 1, d: b.d + 1, h: 1.1, y: b.h - 0.4, plain: true });
    boxes.push({ x: b.x, z: b.z, w: b.w + 0.7, d: b.d + 0.7, h: 0.6, y: 9 + rnd() * 5, plain: true });
    if (rnd() > 0.5) boxes.push({ x: b.x + b.w * 0.2, z: b.z, w: 0.18, d: 0.18, h: 7 + rnd() * 9, y: b.h, plain: true });
  }
  const caps = topOff(boxes, seeded(78));
  const geo = new THREE.BoxGeometry(1, 1, 1), m4 = new THREE.Matrix4();
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(boxes.map((b) => mark(b, rnd))), 1));
  const blocks = [0, 1, 2].map((i) => {
    const m = new THREE.InstancedMesh(geo, cityMat, i ? 0 : boxes.length);
    m.frustumCulled = false;
    m.renderOrder = i; // nearest first
    m.add(...capMeshes(caps, cityMat));
    group.add(m);
    return m;
  });
  boxes.forEach((b, i) => blocks[0].setMatrixAt(i, m4.makeScale(b.w, b.h, b.d).setPosition(b.x, (b.y || 0) + b.h / 2, b.z)));
  for (const m of blocks.slice(1)) { m.instanceMatrix = blocks[0].instanceMatrix; m.count = boxes.length; }

  // Hurdles: one draw call. look: 0 billboard, 1 steel boom, 2 cable, 3 crate, 4 bridge, 5 drone, 6 rotor
  const hg = new THREE.BoxGeometry(1, 1, 1), look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
  look.setUsage(THREE.DynamicDrawUsage);
  hg.setAttribute('look', look);
  const things = new THREE.InstancedMesh(hg, new THREE.ShaderMaterial({
    uniforms: { ...u, uSigns: { value: atlas() } },
    vertexShader: `
      attribute vec2 look; varying vec3 vL, vN, vW, vS; flat varying vec2 vK;
      void main(){
        vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = (position+.5)*vS; vN = normal; vK = look;
        vec4 w = modelMatrix*instanceMatrix*vec4(position,1.); vW = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      varying vec3 vL, vN, vW, vS; flat varying vec2 vK; uniform float uTime, uFlash; uniform sampler2D uSigns;
      ${haze}
      void main(){
        float k = vK.x, front = step(.5,-vN.z);
        vec3 c = vec3(.05,.062,.08)*(.6+.4*vN.y+.3*front)+uFlash*.12;
        float across = abs(vN.x) > .5 ? vL.z : vL.x;
        float stripe = smoothstep(-.12,.12,sin((across+vL.y)*3.4));
        vec3 warn = mix(vec3(.05,.035,.02), vec3(1.7,.78,.12), stripe);
        float rim = min(min(vL.x, vS.x-vL.x), min(vL.y, vS.y-vL.y));
        if(k < .5){
          if(front > .5){
            vec2 q = vec2(1.-vL.x/vS.x, vL.y/vS.y), cell = vec2(mod(vK.y,4.), 1.-floor(vK.y/4.));
            c = texture2D(uSigns, (cell+clamp((q-.5)*1.06+.5,.004,.996))/vec2(4.,2.)).rgb*(1.05+.06*sin(uTime*40.));
            if(rim < .55) c = warn;
          }
        } else if(k < 1.5){
          // Lattice: cut the triangles out of the boom
          vec2 g = vec2(abs(fract(across/1.6)-.5)*1.6, vL.y);
          if(abs(vN.y) < .5 && min(vL.y,vS.y-vL.y) > .24 && abs(g.y-g.x*2.) > .3) discard;
          c = vec3(1.25,.62,.1)*(.55+.45*front);
        } else if(k < 2.5) c = vec3(.3,.34,.4);
        else if(k < 3.5) c = rim < .5 && abs(vN.y) < .5 ? warn : vec3(.42,.09,.07)*(.7+.5*front)*(.8+.2*step(.12,abs(fract(vL.x/.9)-.5)));
        else if(k < 4.5){
          float win = step(1.4,vL.y)*step(vL.y,3.5)*step(.14,fract(vL.x/2.1));
          if(front > .5) c = mix(c, vec3(1.15,.74,.38)*(.55+.45*step(.35,fract(sin(floor(vL.x/2.1)*91.7)*437.5))), win);
          if(min(vL.y,vS.y-vL.y) < .8) c = warn;
        } else if(k < 5.5){
          vec2 d = vec2(vL.x-vS.x*.5, vL.y-vS.y*.5);
          c = vec3(.09,.1,.13)*(.8+.6*vN.y+.5*front);
          if(front > .5) c += vec3(3.,.1,.07)*smoothstep(.36,.12,length(d))*(.6+.4*sin(uTime*9.));
          if(front > .5 && abs(d.x) > .95) c = warn;
        } else c = vec3(.55,.62,.72);
        float dist = distance(cameraPosition,vW);
        c = haze(c, dist*.6, vW.y);
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), MAX);
  things.frustumCulled = false;
  group.add(things);

  // A four-pointed star like the brooch on his chest
  const shape = new THREE.Shape();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.27 : 0.85; shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
  const starGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.1, bevelSegments: 1, steps: 1 });
  starGeo.translate(0, 0, -0.06);
  const stars = new THREE.InstancedMesh(starGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.5, 0.35) }), MAX_STARS);
  stars.frustumCulled = false;
  group.add(stars);

  const q = new THREE.Quaternion(), axis = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), size = new THREE.Vector3();
  group.visible = false;
  things.count = stars.count = 0;
  return {
    group, plan: streetPlan(boxes, ROW, ROWS, 0),
    update(run, time) {
      const first = Math.floor((run.b.z - 70) / LENGTH);
      blocks.forEach((m, i) => { m.position.z = (first + i) * LENGTH; m.updateMatrixWorld(); });
      let n = 0;
      const put = (kind, face, x, y, z, w, h, d) => {
        if (n >= MAX) return;
        things.setMatrixAt(n, m4.makeScale(w, h, d).setPosition(x, y, z));
        look.setXY(n++, kind, face);
      };
      for (const h of run.hurdles) {
        const [a, b] = parts(h, run.b.t);
        if (h.kind === 'sign') {
          put(0, h.face, ...a);
          for (const dy of [-0.32, 0.32]) put(2, 0, h.side * 14, h.y + h.tall * dy, h.z + 1.2, 16, 0.4, 0.4); // brackets back to the wall
        } else if (h.kind === 'bridge') put(4, 0, ...a);
        else if (h.kind === 'crane') {
          put(1, 0, ...a);
          put(2, 0, b[0], (h.y + b[1]) / 2 + 1, h.z, 0.14, h.y - b[1] - 2, 0.14);
          put(3, 0, ...b);
        } else {
          put(5, 0, ...a);
          for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) put(6, 0, a[0] + sx * 1.5, a[1] + 0.6, a[2] + sz * 1.5, 1.7, 0.06, 0.16 + 0.5 * Math.abs(Math.sin(time * 31 + sx)));
        }
      }
      things.count = n;
      things.instanceMatrix.needsUpdate = look.needsUpdate = true;
      n = 0;
      for (const s of run.stars) {
        if (n >= MAX_STARS) break;
        const k = s.got ? (run.b.t - s.got) / 0.25 : 0;
        if (k >= 1) continue;
        q.setFromAxisAngle(axis, time * 2.6 + s.z);
        stars.setMatrixAt(n++, m4.compose(pos.set(s.x, s.y + k * 1.5, s.z), q, size.setScalar(1 + k * 1.2 - k * k * 2)));
      }
      stars.count = n;
      stars.instanceMatrix.needsUpdate = true;
    },
  };
}
