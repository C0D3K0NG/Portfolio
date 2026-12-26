// What the powers look like: glowing orbs on his way, web wings under his arms, and the shield around him.
import * as THREE from 'three';
import { POWERS, KINDS } from './powers.js';

const MAX = 6, COLS = 11, ROWS = 8;
function icons() {
  const c = document.createElement('canvas'), g = c.getContext('2d'), S = 128;
  c.width = S * KINDS.length; c.height = S;
  KINDS.forEach((k, i) => { g.setTransform(4.4, 0, 0, 4.4, i * S + 20, 20); g.fillStyle = '#fff'; g.fill(new Path2D(POWERS[k].path)); });
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  return t;
}
export function createOrbs(u) {
  const geo = new THREE.PlaneGeometry(2, 2), info = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2), seat = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  geo.setAttribute('info', info); geo.setAttribute('seat', seat);
  const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    uniforms: { uTime: u.uTime, uIcons: { value: icons() }, uInks: { value: KINDS.map((k) => new THREE.Vector3(...POWERS[k].ink)) } },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec2 info; attribute vec3 seat; varying vec2 vP; flat varying vec2 vI;
      void main(){ vP = position.xy; vI = info; vec4 p = viewMatrix*vec4(seat,1.); p.xy += position.xy*2.7*(1.+info.y*1.6); gl_Position = projectionMatrix*p; }`,
    fragmentShader: `varying vec2 vP; flat varying vec2 vI; uniform float uTime; uniform sampler2D uIcons; uniform vec3 uInks[${KINDS.length}];
      void main(){
        float r = length(vP), a = atan(vP.y,vP.x), t = uTime; vec3 ink = uInks[int(vI.x+.5)];
        float ball = smoothstep(.66,.63,r), rim = smoothstep(.36,.66,r)*ball;
        float ring = smoothstep(.035,.0,abs(r-.74))*step(.3,fract(a*.9549+t*.35))+smoothstep(.022,.0,abs(r-.83))*step(.55,fract(a*.4775-t*.5));
        float halo = pow(max(1.-r,0.),2.)*.55*(.85+.15*sin(t*5.));
        vec2 q = clamp(vP*vec2(1.,-1.)*.62+.5,0.,1.); q.y = 1.-q.y;
        float mark = texture2D(uIcons,vec2((q.x+vI.x)/${KINDS.length}.,q.y)).a*ball;
        float gone = 1.-vI.y;
        vec3 c = ink*ink*(rim*rim*.7+ring*.95+halo*.45)+vec3(.012,.02,.035)*ball+mix(vec3(1.),ink,.6)*mark*.75;
        gl_FragColor = vec4(c*gone, max(ball*.82,mark)*gone);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), MAX);
  mesh.frustumCulled = false;
  mesh.renderOrder = 14;
  mesh.count = 0;
  return {
    mesh,
    update(run) {
      let n = 0;
      for (const p of run.powers) {
        const k = p.got ? (run.b.t - p.got) / 0.3 : 0;
        if (n >= MAX || k >= 1) continue;
        seat.setXYZ(n, p.x, p.y + Math.sin(run.b.t * 2 + p.z) * 0.35, p.z);
        info.setXY(n++, KINDS.indexOf(p.kind), k);
      }
      mesh.count = n;
      seat.needsUpdate = info.needsUpdate = true;
    },
  };
}

// A web stretched from each wrist to the hip. He holds it open; the air fills it
export function createWings(u, dye) {
  const n = COLS * ROWS, P = new Float32Array(n * 6), U = new Float32Array(n * 6), idx = [];
  for (const s of [0, 1]) for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const v = s * n + j * COLS + i;
    U.set([i / (COLS - 1), j / (ROWS - 1), s], v * 3);
    if (i < COLS - 1 && j < ROWS - 1) idx.push(v, v + COLS, v + 1, v + 1, v + COLS, v + COLS + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('at', new THREE.BufferAttribute(U, 3));
  g.setIndex(idx);
  const open = { value: 0 };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uOpen: open, uTime: u.uTime, uA: dye.uA, uB: dye.uB }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec3 at; varying vec3 vA; void main(){ vA = at; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vA; uniform float uOpen, uTime; uniform vec3 uA, uB;
      void main(){
        float s = vA.x, t = vA.y;
        float rib = abs(fract(t*6.+.5)-.5)/6./max(fwidth(t),1e-4)*1., sag = s+.045*sin(fract(t*6.)*3.1416), arc = abs(fract(sag*8.)-.5)/8./max(fwidth(s),1e-4);
        float line = max(smoothstep(1.7,.4,rib), smoothstep(1.5,.3,arc)*.8*step(.06,s)), hem = smoothstep(.95,.985,s);
        vec3 cloth = mix(uB,uA,smoothstep(.2,.8,t))*.34, gold = vec3(1.,.6,.2)*(.75+.7*smoothstep(.75,1.,sin(s*9.-uTime*7.)));
        float a = (.8+.2*max(line,hem))*uOpen;
        gl_FragColor = vec4(mix(cloth,gold,max(line,hem)),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  const top = new THREE.Vector3(), hip = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), out = new THREE.Vector3();
  return {
    mesh,
    // k: how far open. Follows his hands, in his own space
    update(k, joints, time) {
      mesh.visible = k > 0.01;
      open.value = k;
      if (!mesh.visible) return;
      for (const s of [0, 1]) {
        const x = s ? -1 : 1, hand = joints[s ? 'haR' : 'haL'];
        top.copy(joints.neck).add(a.set(0.17 * x, -0.1, -0.07)); hip.set(0.16 * x, -0.3, -0.05);
        for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
          const t = j / (ROWS - 1), w = (i / (COLS - 1)) * (1 - 0.14 * Math.sin(Math.PI * t)) * k, full = Math.sin(Math.PI * t) * w;
          a.lerpVectors(top, hand, w); b.lerpVectors(top, hip, i / (COLS - 1));
          out.lerpVectors(a, b, t);
          out.z -= full * (0.15 + 0.025 * Math.sin(time * 17 + t * 6 + s * 2));
          out.toArray(P, (s * n + j * COLS + i) * 3);
        }
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}

export function createShield(u) {
  const k = { value: 0 };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.12, 28, 18), new THREE.ShaderMaterial({
    uniforms: { uOn: k, uTime: u.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN, vP, vV; void main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 p = modelViewMatrix*vec4(position,1.); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
    fragmentShader: `varying vec3 vN, vP, vV; uniform float uOn, uTime;
      void main(){
        float rim = pow(1.-max(dot(normalize(vN),normalize(vV)),0.),2.4), run = smoothstep(.93,1.,sin(vP.y*4.-uTime*4.));
        vec2 g = vec2(atan(vP.x,vP.z)*2.55,vP.y*4.6); g.x += .5*step(1.,mod(g.y,2.)); vec2 e = abs(fract(g)-.5); float net = smoothstep(.44,.5,max(e.x,e.y));
        gl_FragColor = vec4(vec3(.3,1.,.6)*(rim*.5+net*(.018+rim*.3)+run*.05)*uOn,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 15;
  mesh.visible = false;
  return { mesh, update(on, dt) { k.value += (on - k.value) * Math.min(1, dt * (on ? 9 : 16)); mesh.visible = k.value > 0.02; mesh.scale.setScalar(1.35 - 0.35 * Math.min(1, k.value)); } };
}
