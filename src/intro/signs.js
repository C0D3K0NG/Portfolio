// Neon signs on the avenue he swings through. Each is dark until he comes near, then flickers on.
import * as THREE from 'three';
import { content } from '../content.js';

const SIZE = 10.5, COLS = 4, CELL = 512;
export const SIGN_LIGHT = [[1, 0.5, 0.12], [0.2, 0.36, 1], [0.85, 0.11, 0.13]]; // the same three as light on a wall
const INK = [['#ffb347', '#fff3dc'], ['#6f9bff', '#eaf1ff'], ['#ff5a62', '#ffe9ea']]; // gold, blue, red

function atlas(signs) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = COLS * CELL; c.height = Math.ceil(signs.length / COLS) * CELL;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const draw = () => {
    g.clearRect(0, 0, c.width, c.height);
    g.textAlign = 'center';
    signs.forEach(({ small, big, note }, i) => {
      const [glow, bright] = INK[i % 3];
      g.save();
      g.translate((i % COLS) * CELL, Math.floor(i / COLS) * CELL);
      g.fillStyle = '#070a12'; g.fillRect(0, 0, CELL, CELL);
      g.shadowColor = glow;
      g.strokeStyle = glow; g.lineWidth = 9; g.shadowBlur = 26;
      g.strokeRect(30, 30, CELL - 60, CELL - 60);
      const say = (text, size, y, weight, ink) => {
        const font = (s) => { g.font = `${weight} ${s}px 'Archivo Variable', sans-serif`; };
        font(size);
        font(size * Math.min(1, 408 / g.measureText(text).width));
        g.fillStyle = ink;
        g.fillText(text, CELL / 2, y);
      };
      g.shadowBlur = 14;
      say(small, 42, 128, 600, glow);
      g.shadowBlur = 24;
      const lines = [].concat(big), step = 104;
      lines.forEach((l, k) => say(l, 128, 296 + (k - (lines.length - 1) / 2) * step, 850, bright));
      g.shadowBlur = 14;
      say(note, 42, 430, 600, glow);
      g.restore();
    });
    t.needsUpdate = true;
  };
  // The page's own lettering may still be on its way
  document.fonts.load("850 40px 'Archivo Variable'").then(draw, draw);
  return t;
}

// Where they hang: beside his path, clear of him, his threads and the camera
export function place(walls, flight, count, size = SIZE) {
  const path = [];
  for (let i = 0; i <= 420; i++) {
    const f = flight.at((flight.length * i) / 420);
    path.push({ p: f.p.clone(), eye: f.eye.clone(), a: f.line?.a.clone() ?? null });
  }
  const q = new THREE.Vector3(), half = size / 2;
  const gap = (x, y, z, v) => Math.hypot(Math.max(0, Math.abs(v.x - x) - half), Math.max(0, Math.abs(v.y - y) - half), v.z - z);
  const out = [], first = 142, last = path.at(-1).p.z - 24;
  for (let i = 0; i < count; i++) {
    const want = first + ((last - first) * i) / (count - 1), side = i % 2 ? 1 : -1;
    let best = null;
    for (const w of walls) for (const s of [side, -side]) for (const dz of [-0.4, -0.15, 0.1, 0.35]) {
      if (w.side !== s) continue;
      const z = w.z + dz * w.d, x = w.face - s * half;
      if (Math.abs(z - want) > 24) continue;
      const near = path.reduce((m, f) => (Math.abs(f.eye.z - (z - 26)) < Math.abs(m.eye.z - (z - 26)) ? f : m));
      for (const dy of [3, 7, -2, 11, -6]) {
        const y = near.eye.y + dy;
        if (y + half > w.h - 2) continue;
        let room = 99;
        for (const f of path) {
          room = Math.min(room, gap(x, y, z, f.p) - 1.2, gap(x, y, z, f.eye) - 1.5);
          if (f.a) for (let k = 0; k <= 12; k++) room = Math.min(room, gap(x, y, z, q.lerpVectors(f.p, f.a, k / 12)) - 0.2);
          if (room < 0.8) break;
        }
        if (room < 0.8) continue;
        const cost = Math.abs(z - want) + Math.abs(dy - 3) * 1.4 + (s === side ? 0 : 9);
        if (!best || cost < best.cost) best = { x, y, z, side: s, room, cost };
      }
    }
    if (best) out.push({ ...best, i });
  }
  return out;
}

export function createSigns(walls, flight, u, haze) {
  const signs = content.signs ?? [], spots = place(walls, flight, signs.length);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.setAttribute('slot', new THREE.InstancedBufferAttribute(new Float32Array(spots.map((s) => s.i)), 1));
  const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    uniforms: { ...u, uSigns: { value: signs.length ? atlas(signs) : null } },
    vertexShader: `
      attribute float slot; varying vec2 vU; varying vec3 vN, vW; flat varying vec3 vK;
      void main(){
        vU = position.xy+.5; vN = normal;
        vec4 w = modelMatrix*instanceMatrix*vec4(position,1.); vW = w.xyz;
        float ahead = instanceMatrix[3].z-cameraPosition.z;
        // On as he comes near, with a stutter on the way
        float on = smoothstep(88.,66.,ahead), stutter = step(.35,fract(sin(floor(ahead*.7)*12.9+slot)*437.5));
        vK = vec3(slot, on*mix(stutter,1.,smoothstep(.55,.95,on)), smoothstep(110.,92.,ahead)); // nothing to see behind the title
        gl_Position = projectionMatrix*viewMatrix*w;
        if(ahead < -.5) gl_Position = vec4(2.,2.,2.,1.); // looking back at him, no blank backs of signs already passed
      }`,
    fragmentShader: `
      varying vec2 vU; varying vec3 vN, vW; flat varying vec3 vK; uniform float uTime, uFlash; uniform sampler2D uSigns;
      ${haze}
      void main(){
        vec3 c = vec3(.03,.036,.05)*(.7+.4*vN.y)+uFlash*.08;
        if(vN.z < -.5){
          vec2 cell = vec2(mod(vK.x,${COLS}.), ${Math.max(1, Math.ceil(signs.length / COLS))}.-1.-floor(vK.x/${COLS}.));
          vec3 ink = texture2D(uSigns, (cell+clamp(vec2(1.-vU.x,vU.y),.004,.996))/vec2(${COLS}.,${Math.max(1, Math.ceil(signs.length / COLS))}.)).rgb;
          c = ink*mix(.07, 1.55+.05*sin(uTime*31.+vK.x*9.), vK.y)+uFlash*.05;
        }
        c = haze(c, distance(cameraPosition,vW)*.55, vW.y);
        gl_FragColor = vec4(c,vK.z);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
  }), spots.length);
  const m4 = new THREE.Matrix4();
  spots.forEach((s, i) => mesh.setMatrixAt(i, m4.makeScale(SIZE, SIZE, 0.5).setPosition(s.x, s.y, s.z)));
  mesh.frustumCulled = false;
  mesh.userData.spots = spots;
  return mesh;
}
