// What a night owl keeps around him: books, plants, posters, a half-built gadget. Anything there is a lot of is one draw call.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { seeded } from './util.js';

const TAU = Math.PI * 2;
function picture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function web(g, x, y, r, inks, spokes = 12, rings = 7) {
  g.save(); g.translate(x, y);
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * TAU; g.strokeStyle = inks[0]; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
  for (let k = 1; k <= rings; k++) {
    g.strokeStyle = inks[k % inks.length]; g.beginPath();
    for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * TAU, b = ((i - 0.5) / spokes) * TAU, R = (r * k) / (rings + 0.4);
      if (i) g.quadraticCurveTo(Math.cos(b) * R * 0.84, Math.sin(b) * R * 0.84, Math.cos(a) * R, Math.sin(a) * R); else g.moveTo(R, 0);
    }
    g.stroke();
  }
  g.restore();
}

export function createProps(scene, { low, box, mat, timber, upright, back }) {
  const rnd = seeded(77), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3(), ink = new THREE.Color();
  const add = (g, m, x, y, z, parent = scene) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = !low; parent.add(o); return o; };
  // list: [x, y, z, w, h, d, turn about x, y, z, colour]
  const many = (geo, material, list) => {
    const o = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach(([x, y, z, w, h, d, rx, ry, rz, c], i) => {
      o.setMatrixAt(i, m4.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), size.set(w, h, d)));
      if (c) o.setColorAt(i, ink.set(c));
    });
    o.castShadow = o.receiveShadow = !low;
    scene.add(o);
    return o;
  };

  // A tall bookcase in the dark on the left, and the shelf on the right: every book in one go
  const X = -2.66, W = 1.36, Z = back + 0.24, covers = ['#7a3a22', '#2f4d50', '#8c7448', '#3a3f44', '#5d2b28', '#4d5a3c', '#1f2f4a', '#8a6a55', '#6b1f24', '#c0a87c'], books = [], floors = [0.1, 0.56, 1.0, 1.42, 1.84];
  for (const s of [-1, 1]) box(0.035, 2.3, 0.32, upright, X + (s * W) / 2, 1.15, Z);
  for (const y of [...floors, 2.28]) box(W, 0.032, 0.32, timber, X, y, Z);
  const row = (x0, x1, y, z, tall) => {
    for (let x = x0; x < x1;) {
      const w = 0.018 + rnd() * 0.03, h = tall * (0.72 + rnd() * 0.28), tip = rnd() > 0.93 && x > x0 + 0.1 ? 0.16 : 0;
      if (x + w > x1) break;
      books.push([x + w / 2 + (tip * h) / 2, y + h / 2, z + 0.02 - rnd() * 0.025, w, h, 0.17 + rnd() * 0.03, 0, 0, tip, covers[Math.floor(rnd() * covers.length)]]);
      x += w + 0.0015 + tip * h;
    }
  };
  const L = X - W / 2 + 0.03, R = X + W / 2 - 0.03;
  row(L, R, 0.116, Z, 0.36); row(L, R - 0.45, 0.576, Z, 0.34); row(L + 0.42, R, 1.016, Z, 0.32); row(L, R - 0.5, 1.436, Z, 0.32); row(L + 0.5, R, 1.856, Z, 0.32);
  for (let i = 0; i < 5; i++) books.push([R - 0.2, 0.592 + i * 0.034, Z, 0.24 - i * 0.012, 0.03, 0.18, 0, rnd() * 0.3 - 0.15, 0, covers[(i * 3) % 10]]); // a stack lying flat
  row(1.86, 2.5, 1.737, back + 0.2, 0.24);
  for (let i = 0; i < 6; i++) books.push([-0.76, 0.782 + i * 0.03, -0.7, 0.2 - (i % 3) * 0.015, 0.028, 0.14, 0, Math.sin(i * 2.3) * 0.16, 0, covers[i]]);
  many(new RoundedBoxGeometry(1, 1, 1, 2, 0.06), new THREE.MeshStandardMaterial({ roughness: 0.72 }), books);

  // Between the books: a globe, a camera, a cup he won, a small plant
  const brass = new THREE.MeshStandardMaterial({ color: '#b98a3c', roughness: 0.28, metalness: 1 }), black = mat('#0c0d10', 0.42), glossy = mat('#050608', 0.12);
  const globe = add(new THREE.SphereGeometry(0.095, 24, 16), new THREE.MeshStandardMaterial({ roughness: 0.4, map: picture(256, 128, (g, w, h) => {
    g.fillStyle = '#173a4c'; g.fillRect(0, 0, w, h); g.fillStyle = '#7d6a3c';
    for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(rnd() * w, h * (0.2 + rnd() * 0.6), 6 + rnd() * 24, 4 + rnd() * 13, rnd() * 3, 0, TAU); g.fill(); }
  }) }), L + 0.2, 1.175, Z);
  globe.rotation.z = 0.4;
  add(new THREE.TorusGeometry(0.112, 0.006, 8, 32, Math.PI * 1.15), brass, L + 0.2, 1.175, Z).rotation.z = -1.4;
  add(new THREE.CylinderGeometry(0.045, 0.06, 0.03, 20), brass, L + 0.2, 1.03, Z);
  const cam = new THREE.Group(); cam.position.set(R - 0.24, 1.5, Z); cam.rotation.y = 0.35; scene.add(cam);
  box(0.17, 0.1, 0.07, black, 0, 0, 0, cam); box(0.06, 0.035, 0.05, black, 0, 0.06, 0, cam);
  add(new THREE.CylinderGeometry(0.042, 0.046, 0.08, 24).rotateX(Math.PI / 2), black, 0, -0.004, 0.06, cam);
  add(new THREE.CylinderGeometry(0.034, 0.034, 0.004, 24).rotateX(Math.PI / 2), glossy, 0, -0.004, 0.102, cam);
  const cup = [[0, 0], [0.05, 0], [0.05, 0.02], [0.014, 0.035], [0.012, 0.09], [0.05, 0.13], [0.062, 0.2], [0.056, 0.2], [0.04, 0.14], [0, 0.12]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(cup, 24), brass, L + 0.16, 1.858, Z);
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.03, 0.005, 6, 16), brass, L + 0.16 + s * 0.068, 2.02, Z);

  // Plants: every leaf is the same leaf
  const leaf = new THREE.PlaneGeometry(1, 1, 4, 7).translate(0, 0.5, 0), lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i), w = Math.sin(Math.PI * Math.min(1, y * 0.92 + 0.05)) ** 0.8; lp.setXYZ(i, x * w, y - 0.22 * y * y, 0.55 * y * y - 0.35 * Math.abs(x) * w); }
  leaf.computeVertexNormals();
  const leaves = [];
  const plant = (x, y, z, n, long, wide) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + rnd() * 0.4, up = i / n; leaves.push([x + Math.sin(a) * 0.02, y + up * long * 0.5, z + Math.cos(a) * 0.02, wide * (1 - up * 0.3), long * (1 - up * 0.35), long, 0.75 - up * 0.65, a, 0, ['#1f4a2c', '#2c6238', '#17392a'][i % 3]]); } };
  plant(2.36, 0.36, -1.02, 26, 0.62, 0.17);
  plant(2.66, 1.8, back + 0.2, 14, 0.2, 0.05);
  many(leaf, new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide }), leaves);
  const clay = mat('#8a4a2c', 0.8), pot = [[0, 0], [0.11, 0], [0.15, 0.27], [0.165, 0.27], [0.165, 0.31], [0.145, 0.31], [0.13, 0.27], [0, 0.27]].map(([r, y]) => new THREE.Vector2(r, y));
  add(new THREE.LatheGeometry(pot, 28), clay, 2.36, 0.02, -1.02);
  add(new THREE.LatheGeometry(pot, 20).scale(0.3, 0.3, 0.3), clay, 2.66, 1.735, back + 0.2);

  // On the walls: a poster of a web, the drawing of the thing on his desk, and notes
  const hang = (map, x, y, w, h) => { box(w + 0.05, h + 0.05, 0.025, black, x, y, back + 0.1); add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.35 }), x, y, back + 0.114); };
  hang(picture(320, 460, (g, w, h) => {
    g.fillStyle = '#0b1224'; g.fillRect(0, 0, w, h); g.lineWidth = 2.4; g.lineCap = 'round';
    web(g, w * 0.5, h * 0.4, 138, ['#f0b24a', '#d8343c', '#3f6fe0'], 14, 8);
    g.fillStyle = '#e9e4d6'; g.textAlign = 'center'; g.font = "850 38px 'Archivo Variable', sans-serif"; g.fillText('HOLD ON', w / 2, h * 0.84);
    g.font = "500 17px 'Archivo Variable', sans-serif"; g.fillText('the line will carry you', w / 2, h * 0.9);
  }), 2.72, 1.24, 0.42, 0.6);
  hang(picture(400, 280, (g, w, h) => {
    g.fillStyle = '#14365c'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(190,220,255,.16)';
    for (let i = 0; i < w; i += 20) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
    g.strokeStyle = g.fillStyle = '#d6e8ff'; g.lineWidth = 2;
    g.strokeRect(70, 110, 190, 56); g.strokeRect(90, 88, 60, 22); g.beginPath(); g.arc(214, 138, 20, 0, TAU); g.arc(214, 138, 9, 0, TAU); g.stroke();
    g.beginPath(); g.moveTo(260, 138); g.lineTo(350, 100); g.moveTo(260, 138); g.lineTo(350, 138); g.moveTo(260, 138); g.lineTo(350, 176); g.stroke();
    g.font = "600 17px 'Archivo Variable', sans-serif"; g.fillText('wrist line, v7', 24, 34); g.fillText('do not test indoors (again)', 24, 254);
  }), 2.3, 1.1, 0.3, 0.21);
  const notes = ['#d8b44a', '#c96a4a', '#6fa0a8', '#d8b44a', '#b8a0c0', '#d8b44a', '#6fa0a8'];
  many(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), notes.map((c, i) => [2.2 + (i % 3) * 0.1 - (i > 5 ? -0.05 : 0), 1.52 - Math.floor(i / 3) * 0.105, back + 0.088, 0.076, 0.076, 1, -0.12, 0, Math.sin(i * 5) * 0.12, c]));

  // Warm bulbs on a wire along the top of the bookcase and down its side
  const wire = new THREE.CatmullRomCurve3([[-3.5, 2.36], [-3.1, 2.24], [-2.7, 2.35], [-2.35, 2.22], [-2.0, 2.33], [-1.93, 1.9], [-1.9, 1.4], [-1.95, 0.9]].map(([x, y]) => new THREE.Vector3(x, y, back + 0.43 - (x > -2.1 ? 0.2 : 0))));
  add(new THREE.TubeGeometry(wire, 90, 0.0035, 4), black, 0, 0, 0);
  many(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.86, 0.26) }), Array.from({ length: 26 }, (_, i) => { const p = wire.getPointAt((i + 0.5) / 26); return [p.x, p.y - 0.016, p.z, 0.0125, 0.017, 0.0125, 0, 0, 0]; })).castShadow = false;
  const bulbs = new THREE.PointLight('#ffa04c', 1.5, 3.2, 1.7);
  bulbs.position.set(-2.3, 1.95, back + 0.75);
  scene.add(bulbs);

  // On the desk: lit keys, a mouse, headphones, a notebook, and what he is really building
  const keys = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) { if (r === 4 && c > 3 && c < 10) { if (c === 6) keys.push([0.005, 0.789, -0.5 + 0.052, 0.15, 0.008, 0.021, 0, 0, 0, '#23262d']); continue; } keys.push([-0.2 + c * 0.0286, 0.789, -0.552 + r * 0.026, 0.024, 0.008, 0.021, 0, 0, 0, r === 1 && (c === 2 || c === 1) || r === 2 && c < 4 && c > 0 ? '#b98a3c' : '#23262d']); }
  many(new RoundedBoxGeometry(1, 1, 1, 1, 0.16), mat('#ffffff', 0.55), keys);
  add(new THREE.PlaneGeometry(0.43, 0.13).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.24, 0.5) }), 0, 0.7862, -0.5).castShadow = false;
  add(new THREE.SphereGeometry(1, 18, 10).scale(0.03, 0.022, 0.05), black, 0.32, 0.772, -0.47);
  const cans = new THREE.Group(); cans.position.set(-0.6, 0.79, -0.46); cans.rotation.set(-1.25, 0.2, 0.3); scene.add(cans);
  add(new THREE.TorusGeometry(0.085, 0.009, 8, 28, Math.PI), black, 0, 0, 0, cans);
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 22).rotateZ(Math.PI / 2), black, s * 0.085, -0.02, 0, cans); add(new THREE.TorusGeometry(0.03, 0.004, 6, 20).rotateY(Math.PI / 2), brass, s * 0.101, -0.02, 0, cans); }
  const pad = new THREE.Group(); pad.position.set(0.44, 0.772, -0.84); pad.rotation.y = -0.28; scene.add(pad);
  box(0.15, 0.014, 0.2, mat('#16181d', 0.7), 0, 0, 0, pad); box(0.142, 0.004, 0.192, mat('#6e6552', 0.95), 0, 0.009, 0, pad);
  add(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8).rotateZ(Math.PI / 2).rotateY(0.6), brass, 0.01, 0.016, 0.02, pad);
  const cuff = new THREE.Group(); cuff.position.set(0.72, 0.806, -0.52); cuff.rotation.set(0, 0.7, 0); scene.add(cuff);
  add(new THREE.TorusGeometry(0.036, 0.0075, 10, 30, Math.PI * 1.7).scale(1, 0.95, 2.4), black, 0, 0, 0, cuff);
  add(new THREE.CylinderGeometry(0.011, 0.014, 0.07, 14).rotateX(Math.PI / 2), brass, 0, 0.044, 0.004, cuff);
  add(new THREE.SphereGeometry(0.006, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.9, 2.4) }), 0, 0.058, -0.016, cuff);
  const spool = (x, z, c) => { add(new THREE.CylinderGeometry(0.02, 0.02, 0.036, 20), mat(c, 0.6), x, 0.789, z); for (const y of [0.769, 0.809]) add(new THREE.CylinderGeometry(0.027, 0.027, 0.005, 22), brass, x, y, z); };
  spool(0.85, -0.6, '#b3222c'); spool(0.86, -0.46, '#2b56c8'); spool(0.79, -0.42, '#d8a23c');

  // The computer beside the desk, its fans turning
  const tower = new THREE.Group(); tower.position.set(1.24, 0.25, -0.86); tower.rotation.y = 0.12; scene.add(tower);
  box(0.22, 0.46, 0.44, black, 0, 0, 0, tower);
  add(new THREE.PlaneGeometry(0.19, 0.43), glossy, 0, 0, 0.2215, tower);
  const fans = [['#d8343c', 0.14], ['#f0a03c', 0], ['#3f6fe0', -0.14]].map(([c, y]) => {
    add(new THREE.TorusGeometry(0.056, 0.0035, 8, 36), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2) }), 0, y, 0.225, tower).castShadow = false;
    const f = new THREE.Group(); f.position.set(0, y, 0.224); tower.add(f);
    for (let i = 0; i < 7; i++) { const b = add(new THREE.PlaneGeometry(0.016, 0.046).translate(0, 0.028, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(0.2) }), 0, 0, 0, f); b.rotation.z = (i / 7) * TAU; b.castShadow = false; }
    return f;
  });
  const hum = new THREE.PointLight('#7a5cff', 0.35, 1.3, 1.8);
  hum.position.set(1.3, 0.3, -0.35);
  scene.add(hum);

  // A round rug, woven like a web
  const rug = add(new THREE.CylinderGeometry(1.12, 1.12, 0.012, 56), [mat('#3a2320', 1), new THREE.MeshStandardMaterial({ roughness: 1, map: picture(512, 512, (g, w) => {
    g.fillStyle = '#231a1c'; g.fillRect(0, 0, w, w); g.lineWidth = 5; web(g, w / 2, w / 2, w * 0.47, ['#8a6a3c', '#6e2226', '#28406e'], 16, 9);
    g.lineWidth = 10; g.strokeStyle = '#8a6a3c'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.485, 0, TAU); g.stroke();
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.35})`; g.fillRect(rnd() * w, rnd() * w, 2, 2); }
  }) }), mat('#000000')], 0.05, 0.007, 0.15);
  rug.castShadow = false;

  // Steam over the mug
  const breath = { uTime: { value: 0 } };
  const steam = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.24).translate(0, 0.12, 0), new THREE.ShaderMaterial({
    uniforms: breath, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        float y = clamp(vUv.y,0.,1.), x = (vUv.x-.5)*2.+(n(vec2(y*3.-uTime*.5,2.))-.5)*1.3*y;
        float a = smoothstep(.62,0.,abs(x)-.16*y)*smoothstep(0.,.12,y)*pow(1.-y,1.4)*(.25+.75*n(vec2(x*2.4,y*5.-uTime*.9)));
        gl_FragColor = vec4(vec3(1.,.72,.46)*a*.17,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  steam.position.set(0.52, 0.86, -0.62);
  scene.add(steam);

  return {
    steam,
    update(time, camera) {
      breath.uTime.value = time;
      steam.rotation.y = Math.atan2(camera.position.x - steam.position.x, camera.position.z - steam.position.z);
      fans.forEach((f, i) => (f.rotation.z = -time * (5 + i)));
      bulbs.intensity = 1.5 + 0.05 * Math.sin(time * 2.1);
    },
  };
}
