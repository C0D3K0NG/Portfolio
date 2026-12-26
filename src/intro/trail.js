// Ribbons of light he leaves in the air: red from one hand, blue from the other, gold from between. The faster he goes, the brighter they burn.
import * as THREE from 'three';
import { dye } from './look.js';
import { clamp } from './util.js';

const KEEP = 30, LIFE = 0.42;

export function createTrails() {
  const list = [], geo = new THREE.BufferGeometry(), index = [], n = KEEP * 3;
  const at = new Float32Array(n * 6), info = new Float32Array(n * 6);
  for (let k = 0; k < 3; k++) for (let i = 0; i < KEEP - 1; i++) { const a = (k * KEEP + i) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('info', new THREE.BufferAttribute(info, 3).setUsage(THREE.DynamicDrawUsage)); // across, strength, which ribbon
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uA: dye.uA, uB: dye.uB }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 info; varying vec3 vI; varying float vD; void main(){ vI = info; vec4 p = modelViewMatrix*vec4(position,1.); vD = -p.z; gl_Position = projectionMatrix*p; }',
    fragmentShader: `varying vec3 vI; varying float vD; uniform vec3 uA, uB;
      void main(){
        float x = min(abs(vI.x),1.), core = smoothstep(.35,0.,x);
        vec3 ink = vI.z < .5 ? uA : vI.z < 1.5 ? uB : vec3(1.,.62,.2);
        // Never across the lens
        gl_FragColor = vec4((ink*pow(1.-x,2.)*.8+(ink*.5+.5)*core*.5)*vI.y*smoothstep(1.4,3.6,vD),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  const p = new THREE.Vector3(), q = new THREE.Vector3(), side = new THREE.Vector3(), eye = new THREE.Vector3();
  return {
    mesh,
    speed: 0, // how fast he is really moving on screen, 0 to 1
    clear() { list.length = this.speed = 0; mesh.visible = false; },
    // hands: where the three ribbons start, in the world. force: 0 to 1
    update(time, hands, camera, force) {
      const last = list[0], gap = last ? time - last.time : 0;
      if (last && (gap < 0 || gap > 0.25 || last.at[2].distanceTo(hands[2]) > 9)) list.length = 0; // a cut, not a movement
      if (!list.length || gap > 0.007) {
        const fast = list.length ? clamp((list[0].at[2].distanceTo(hands[2]) / Math.max(gap, 0.001) - 9) / 17) : 0;
        const old = list.length >= KEEP ? list.pop() : { at: [0, 1, 2].map(() => new THREE.Vector3()) };
        hands.forEach((h, i) => old.at[i].copy(h));
        old.time = time; old.power = fast * force;
        this.speed = fast;
        list.unshift(old);
      } else hands.forEach((h, i) => list[0].at[i].copy(h));
      let seen = 0;
      for (let k = 0; k < 3; k++) for (let i = 0; i < KEEP; i++) {
        const s = list[Math.min(i, list.length - 1)], next = list[Math.min(i + 1, list.length - 1)], prev = list[Math.max(0, Math.min(i - 1, list.length - 1))];
        p.copy(s.at[k]);
        side.subVectors(prev.at[k], next.at[k]).cross(eye.subVectors(camera.position, p));
        const left = clamp(1 - (time - s.time) / LIFE), power = i < list.length ? s.power * left * left * Math.min(1, i / 2) : 0;
        side.setLength(side.lengthSq() > 1e-9 ? (k === 2 ? 0.018 : 0.03) * (0.35 + 0.65 * left) : 0);
        seen = Math.max(seen, power);
        for (const e of [0, 1]) {
          const j = ((k * KEEP + i) * 2 + e) * 3;
          q.copy(p).addScaledVector(side, e ? 1 : -1).toArray(at, j);
          info[j] = e ? 1 : -1; info[j + 1] = power; info[j + 2] = k;
        }
      }
      geo.attributes.position.needsUpdate = geo.attributes.info.needsUpdate = true;
      mesh.visible = seen > 0.01;
    },
  };
}
