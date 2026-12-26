// The two secrets that live in the city itself: a cat on a ledge and a balloon someone let go of.
import * as THREE from 'three';
import { secrets } from './secrets.js';

export function createFinds(scene, walls, flight, low) {
  const night = new THREE.MeshBasicMaterial({ color: '#04070b' }), eyes = new THREE.MeshBasicMaterial({ color: '#ffc861' });
  const cat = new THREE.Group(), balloon = new THREE.Group(), tail = new THREE.Group();
  const add = (to, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); to.add(m); return m; };
  const ball = new THREE.SphereGeometry(1, 20, 14), ear = new THREE.ConeGeometry(0.13, 0.28, 8);
  add(cat, ball, night, 0, 0.42, 0, 0.36, 0.48, 0.42);
  add(cat, ball, night, 0, 0.72, -0.08, 0.27, 0.4, 0.26);
  add(cat, ball, night, 0, 1.12, -0.12, 0.27, 0.24, 0.25);
  add(cat, ear, night, -0.15, 1.38, -0.1); add(cat, ear, night, 0.15, 1.38, -0.1);
  const pupils = [-0.1, 0.1].map((x) => add(cat, ball, eyes, x, 1.15, -0.345, 0.052, 0.062, 0.03));
  for (let i = 0; i < 9; i++) add(tail, ball, night, Math.sin(i * 0.33) * 0.32, -i * 0.11, 0, 0.065, 0.085, 0.065);
  tail.position.set(0.28, 0.08, -0.34);
  cat.add(tail);
  // He sits on a ledge that catches a little window light
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 5), new THREE.MeshBasicMaterial({ color: '#2b3a40' }));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.6), new THREE.MeshBasicMaterial({ color: '#8a6a40' }));
  for (const [w, h, y] of [[0.16, 4.6, 0], [4.4, 0.16, 0.5]]) add(glow, new THREE.PlaneGeometry(w, h), night, 0, y, 0.03);
  const wall = (z, side) => walls.filter((w) => w.side === side).sort((p, q) => Math.abs(p.z - z) - Math.abs(q.z - z))[0];
  scene.add(cat, shelf, glow, balloon);

  const skin = new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'varying vec3 vN, vV; void main(){ vec3 n = normalize(vN); float d = max(dot(n,vV),0.); vec3 c = mix(vec3(.42,.02,.022), vec3(.1,.004,.012), pow(1.-d,1.2)); c += vec3(.7,.6,.55)*pow(max(dot(n,normalize(vec3(-.4,.6,.7))),0.),40.); gl_FragColor = vec4(c,1.); }',
  });
  add(balloon, ball, skin, 0, 0, 0, 0.8, 0.98, 0.8);
  add(balloon, new THREE.ConeGeometry(0.12, 0.2, 10), skin, 0, -1.02, 0);
  add(balloon, new THREE.CylinderGeometry(0.014, 0.014, 2.6, 5), new THREE.MeshBasicMaterial({ color: '#c8d4e4' }), 0, -2.4, 0);
  // Between him and the open side of the avenue, half way through the ride
  const mid = flight.at(flight.length * 0.47).p, home = new THREE.Vector3(mid.x - (Math.sign(mid.x) || 1) * 4.5, mid.y + 2.5, mid.z);

  const from = flight.at(flight.length * 0.12).p.z, climb = (home.y - 3) / (home.z - from); // metres up for each metre he swings: off the street early in the ride, level with him as he passes

  const at = new THREE.Vector3(), tall = { v: null };
  const spots = [['cat', cat, 0.7], ['balloon', balloon, 0]].map(([id, thing, lift]) => {
    const el = document.querySelector(`#spots .${id}`);
    el.addEventListener('click', () => api.touch(id));
    return { id, thing, lift, el };
  });
  let popped = false, startled = -9, now = 0;
  const api = {
    touch(id) {
      if (id === 'balloon') popped = true; else startled = now;
      secrets.find(id);
    },
    // on: the title view or the ride is what the visitor is looking at
    update(camera, time, on, scroll, away, him) {
      now = time;
      if (tall.v !== camera.aspect < 1) {
        // Phones see a narrow strip, so there he sits further down the avenue and is a bigger cat
        tall.v = camera.aspect < 1;
        const z = tall.v ? 116 : 66, w = wall(z, 1), size = tall.v ? 3.2 : 1.9, zz = Math.min(w.z + w.d / 2 - 3, Math.max(w.z - w.d / 2 + 3, z));
        cat.scale.setScalar(size);
        cat.position.set(w.face - 1.5, tall.v ? 47.6 : 58, zz);
        shelf.position.set(w.face - 0.9, cat.position.y - 0.17, zz);
        glow.position.set(w.face - 0.12, cat.position.y + 2.3, zz);
        glow.rotation.y = -Math.PI / 2;
        cat.lookAt(2 * cat.position.x - 0, cat.position.y, 2 * zz - 24); // his face is on the -z side, toward the title camera
      }
      const wide = time - startled < 1.2;
      for (const p of pupils) p.scale.y = wide ? 0.1 : time % 5.3 < 0.13 ? 0.006 : 0.062;
      tail.rotation.z = Math.sin(time * 1.3) * 0.16 + (wide ? Math.sin(time * 16) * 0.3 : 0);
      const height = home.y + (him.z - home.z) * climb; // it rises exactly as fast as he swings, and waits when he does
      balloon.visible = !popped && !away && height > 0; // he swings right past it on phones, and it would loom behind the webs
      balloon.position.set(home.x + Math.sin(time * 0.5) * 0.35, height + Math.sin(time * 0.8) * 0.15, home.z);
      balloon.rotation.z = Math.sin(time * 0.7) * 0.08;
      camera.updateMatrixWorld();
      for (const s of spots) {
        at.copy(s.thing.position);
        at.y += s.lift * s.thing.scale.y;
        const far = at.distanceTo(camera.position);
        at.project(camera);
        const seen = on && s.thing.visible && at.z < 1 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1 && far < 140 && (s.id === 'balloon' ? scroll > 0.05 : scroll < 0.12);
        s.el.hidden = !seen;
        if (seen) s.el.style.transform = `translate(${((at.x + 1) * innerWidth / 2).toFixed(1)}px, ${((1 - at.y) * innerHeight / 2).toFixed(1)}px) translate(-50%, -50%)`;
      }
    },
    get where() { return { cat: cat.position.toArray(), balloon: home.toArray() }; },
  };
  return api;
}
