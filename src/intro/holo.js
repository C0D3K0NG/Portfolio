// Projected adverts between the towers: turning shapes made of light, with a beam below them, scan lines and the odd glitch. One draw call for all of them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const INKS = [[0.25, 0.8, 1], [1, 0.35, 0.55], [1, 0.68, 0.25]]; // blue, red, gold, a little paler than the neon
function shapes() {
  const box = (w, h, d, x, y, z = 0, turn = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(turn).translate(x, y, z);
  const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
  return [
    // A padlock
    [box(1.3, 0.95, 0.5, 0, -0.35), new THREE.TorusGeometry(0.42, 0.11, 10, 24, Math.PI).translate(0, 0.28, 0), box(0.22, 0.2, 0.2, -0.42, 0.2), box(0.22, 0.2, 0.2, 0.42, 0.2), new THREE.CylinderGeometry(0.13, 0.13, 0.56, 16).rotateX(Math.PI / 2).translate(0, -0.27, 0)],
    // A cup of coffee
    [lathe([[0, -0.62], [0.42, -0.62], [0.52, -0.5], [0.62, 0.42], [0.55, 0.42], [0.46, -0.45], [0, -0.5]]), new THREE.TorusGeometry(0.28, 0.07, 8, 20, Math.PI).rotateZ(-Math.PI / 2).translate(0.56, -0.05, 0), lathe([[0, -0.72], [0.85, -0.66], [0.85, -0.62], [0, -0.66]]),
      ...[-0.2, 0.05, 0.28].map((x, i) => new THREE.TorusGeometry(0.16, 0.03, 6, 14, Math.PI).rotateZ(i % 2 ? Math.PI / 2 : -Math.PI / 2).translate(x, 0.72, 0))],
    // Code: < / >
    [box(0.62, 0.15, 0.22, -0.68, 0.2, 0, 0.72), box(0.62, 0.15, 0.22, -0.68, -0.2, 0, -0.72), box(0.62, 0.15, 0.22, 0.68, 0.2, 0, -0.72), box(0.62, 0.15, 0.22, 0.68, -0.2, 0, 0.72), box(0.15, 1.2, 0.22, 0, 0, 0, -0.32)],
    // The mask: a hood with two eyes
    [lathe([[0.5, -0.8], [0.66, -0.4], [0.68, 0.05], [0.52, 0.5], [0.2, 0.8], [0, 0.92]], 20), new THREE.SphereGeometry(0.2, 12, 8).scale(1, 0.62, 0.4).rotateZ(-0.5).translate(0.26, 0.05, 0.62), new THREE.SphereGeometry(0.2, 12, 8).scale(1, 0.62, 0.4).rotateZ(0.5).translate(-0.26, 0.05, 0.62)],
  ].map((list) => mergeGeometries(list.map((g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; })));
}

// spots: [{ x, y, z, size }]. loop: how far the street runs before it repeats, for the game
export function createHolograms(spots, u, loop = 0) {
  const kinds = shapes(), all = [];
  spots.forEach((s, i) => {
    const ink = INKS[(i + 1) % 3], beam = new THREE.CylinderGeometry(0.75, 0.06, 1.1, 20, 1, true).toNonIndexed().translate(0, -1.45, 0);
    beam.deleteAttribute('uv');
    for (const [g, light] of [[kinds[i % kinds.length].clone(), 0], [beam, 1]]) {
      const n = g.attributes.position.count, fill = (k, v) => g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from({ length: n * v.length }, (_, j) => v[j % v.length]), v.length));
      fill('seat', [s.x, s.y, s.z, s.size]); fill('ink', [...ink, light + i * 2]);
      all.push(g);
    }
  });
  if (!all.length) return new THREE.Group();
  const mesh = new THREE.Mesh(mergeGeometries(all), new THREE.ShaderMaterial({
    uniforms: { ...u, uLoop: { value: loop } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 seat, ink; uniform float uTime, uLoop; varying vec3 vN, vW, vInk; varying float vY, vBeam, vLit;
      float h(float n){ return fract(sin(n*127.1)*43758.5453); }
      void main(){
        float id = floor(ink.w*.5+.01), beam = ink.w-id*2.; vec3 p = position, n = normal, at = seat.xyz;
        if(uLoop > 0.) at.z = cameraPosition.z-20.+mod(at.z-cameraPosition.z+20.,uLoop);
        float a = uTime*.7+id*1.9, c = cos(a), s = sin(a);
        if(beam < .5){
          p.y += .06*sin(uTime*1.3+id);
          p = vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x); n = vec3(c*n.x+s*n.z,n.y,c*n.z-s*n.x);
          // Now and then a slice slips sideways
          float beat = floor(uTime*11.+id*5.), slip = step(.88,h(beat*.13+id))*(h(floor(p.y*5.)+beat)-.5);
          p.x += slip*.7;
        }
        vN = n; vY = position.y; vBeam = beam; vInk = ink.rgb;
        vW = at+p*seat.w;
        float far = distance(vW,cameraPosition), drop = h(floor(uTime*17.)+id*3.1);
        vLit = smoothstep(170.,110.,far)*smoothstep(6.,16.,far)*(drop > .95 ? .25 : .85+.15*drop);
        gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.);
      }`,
    fragmentShader: `
      varying vec3 vN, vW, vInk; varying float vY, vBeam, vLit; uniform float uTime, uDim;
      void main(){
        if(vLit < .01) discard;
        vec3 V = normalize(cameraPosition-vW); float rim = 1.-abs(dot(normalize(vN),V));
        float fine = smoothstep(.55,.12,fwidth(vY*22.)), scan = mix(.75, .45+.55*step(.35,fract(vY*22.-uTime*1.6)), fine), sweep = smoothstep(.12,0.,abs(fract(vY*.35-uTime*.25)-.5));
        vec3 c = vBeam > .5 ? vInk*.07*smoothstep(-.95,-1.9,vY)*(.6+.4*rim) : vInk*(.045+.62*rim*rim+.16*sweep)*scan;
        gl_FragColor = vec4(c*vLit*uDim,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  return mesh;
}
