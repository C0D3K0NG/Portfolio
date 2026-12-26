// Opening shot: a desk by a rainy window. The glass shows a true mirror position,
// so the masked reflection shifts naturally as the camera moves.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createHero, POSES } from './hero.js';
import { createScreen } from './screen.js';
import { strikeAt } from './weather.js';
import { ramp, lerp, clamp } from './util.js';
import { real } from './pace.js';
import { easy } from './easy.js';
import { createMirror } from './mirror.js';
import { createProps } from './props.js';
import { wood } from './wood.js';

const GLASS_Z = -1.5, DESK = 0.765; // the window, and the top of the desk

const windowShader = {
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `
    varying vec2 vUv; uniform float uTime, uFlash, uOpen;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*43758.5453); }
    vec2 drops(vec2 uv, float n, float sp){
      vec2 g = uv*vec2(n, n*.5); float col = floor(g.x);
      g.y += uTime*sp*(.4+h(vec2(col,3.)));
      vec2 id = floor(g), f = fract(g)-.5;
      float r = h(id);
      vec2 o = f - vec2((r-.5)*.6, sin(r*40.)*.2);
      float d = smoothstep(.2,.0,length(o*vec2(1.,.55)));
      return o*d*step(.45,r);
    }
    vec3 bokeh(vec2 uv, float n, float seed){
      vec2 g = uv*n, id = floor(g), f = fract(g)-.5;
      float r = h(id+seed);
      float d = smoothstep(.3,.14,length(f-(vec2(h(id+seed+7.),h(id+seed+9.))-.5)*.3));
      vec3 c = r > .74 ? mix(vec3(1.,.42,.1),vec3(1.,.68,.36),h(id+2.)) : mix(vec3(.12,.42,.48), vec3(.6,.82,.84), h(id+2.));
      float skyline = smoothstep(.72,.42, uv.y/1.0 + (h(vec2(floor(uv.x*7.),seed))-.5)*.35);
      return c*d*step(.62,r)*skyline;
    }
    void main(){
      vec2 uv = vUv*vec2(1.8,1.);
      vec2 off = (drops(uv,13.,.5)+drops(uv+3.7,24.,.28)*.6)*(1.-uOpen);
      vec2 q = uv + off*.9;
      vec3 c = mix(vec3(.004,.013,.018), vec3(.07,.052,.04), smoothstep(1.,.1,vUv.y));
      c += bokeh(q,17.,1.)*.42 + bokeh(q+.4,29.,5.)*.3;
      c += length(off)*vec3(.3,.38,.5);
      float bolt = abs(uv.x-1.32+sin(uv.y*17.)*.025+sin(uv.y*43.)*.012);
      c += uFlash*(vec3(.13,.17,.25)*(.2+vUv.y) + vec3(.8,.9,1.)*smoothstep(.012,.0,bolt)*step(.35,vUv.y)*2.);
      gl_FragColor = vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function createRoom(low, env) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#010204');
  scene.environment = env;
  scene.environmentIntensity = 0.22;
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 30);
  const mat = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
  const box = (w, h, d, m, x, y, z, parent = scene) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.22), m);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = !low;
    parent.add(b);
    return b;
  };

  // View outside, set well behind the glass
  const uniforms = { uTime: { value: 0 }, uFlash: { value: 0 }, uOpen: { value: 0 } };
  const view = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.6), new THREE.ShaderMaterial({ ...windowShader, uniforms }));
  view.position.set(0, 2.1, -6);
  scene.add(view);

  // Wall around a 3.2 x 1.9 window whose sill sits at 0.95
  const wall = mat('#2b3436');
  wall.shadowSide = THREE.FrontSide; // cast from the outer face, or lightning creeps in along everything that touches the wall
  box(6, 6, 0.16, wall, -4.6, 2, GLASS_Z);
  box(6, 6, 0.16, wall, 4.6, 2, GLASS_Z);
  box(3.2, 0.95, 0.16, wall, 0, 0.475, GLASS_Z);
  box(3.2, 2, 0.16, wall, 0, 3.85, GLASS_Z);
  // Floorboards and a polished desk: both show what stands on them
  const shine = low ? null : { floor: createMirror(0), desk: createMirror(DESK) };
  const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.1, 9), wood({ color: '#6b4429', dark: '#2a180d', along: 2, plank: 0.14, gloss: 0.28, mirror: shine?.floor, height: 0 }));
  floor.position.set(0, -0.05, 2);
  floor.receiveShadow = !low;
  scene.add(floor);
  const frame = mat('#07090c', 0.5);
  box(12, 0.16, 0.05, mat('#1b2224', 0.5), 0, 0.06, GLASS_Z + 0.095); // skirting
  box(3.4, 0.07, 0.2, frame, 0, 0.95, GLASS_Z + 0.06);
  box(3.3, 0.06, 0.2, frame, 0, 2.86, GLASS_Z);

  // Two casements that swing outward
  const sashes = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 1.6, 1.9, GLASS_Z);
    scene.add(g);
    for (const y of [-0.93, 0.93]) box(1.6, 0.05, 0.05, frame, -s * 0.8, y, 0, g);
    for (const x of [0.025, 1.575]) box(0.05, 1.86, 0.05, frame, -s * x, 0, 0, g);
    return [g, s];
  });

  // Curtains
  const curtainMat = new THREE.MeshStandardMaterial({ color: '#5a4a3c', roughness: 1, side: THREE.DoubleSide });
  const curtains = [-1, 1].map((s) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.5, 22, 14), curtainMat);
    m.position.set(s * 1.72, 1.75, GLASS_Z + 0.2);
    m.userData.base = m.geometry.attributes.position.array.slice();
    scene.add(m);
    return [m, s];
  });

  // Desk, monitor, lamp-free clutter
  const oak = { color: '#8a5530', dark: '#3a1f10' }, side = wood({ ...oak, along: 1, gloss: 0.4 }), timber = wood({ color: '#5d3b24', dark: '#26150b', along: 0, gloss: 0.42 });
  const desk = box(1.9, 0.05, 0.75, wood({ ...oak, along: 0, gloss: 0.2, mirror: shine?.desk, height: DESK }), 0, DESK - 0.025, -0.72);
  for (const x of [-0.88, 0.88]) box(0.05, 0.72, 0.65, side, x, 0.36, -0.72);
  box(0.5, 0.14, 0.6, side, 0.6, 0.64, -0.72); // a drawer
  box(0.12, 0.012, 0.02, mat('#b98a3c', 0.3), 0.6, 0.64, -0.41);
  const editor = createScreen();
  const monitor = new THREE.Group();
  monitor.position.set(-0.24, 1.08, -0.9);
  monitor.rotation.y = 0.16;
  scene.add(monitor);
  box(0.8, 0.48, 0.035, frame, 0, 0, 0, monitor);
  box(0.05, 0.3, 0.04, frame, 0, -0.25, -0.03, monitor);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.44), new THREE.MeshBasicMaterial({ map: editor.texture }));
  screen.position.z = 0.02;
  monitor.add(screen);
  box(0.44, 0.02, 0.14, frame, 0, 0.775, -0.5);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.1, 18), mat('#a65a18', 0.5));
  mug.position.set(0.52, 0.815, -0.62);
  scene.add(mug);

  // Desk lamp, books and a shelf
  const metal = mat('#1b1c1e', 0.35);
  box(0.16, 0.02, 0.12, metal, 0.72, 0.775, -0.86);
  const arm = box(0.018, 0.42, 0.018, metal, 0.68, 0.97, -0.86);
  arm.rotation.z = 0.22;
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.085, 0.11, 40, 1, true), new THREE.MeshStandardMaterial({ color: '#8a5a1c', roughness: 0.4, side: THREE.DoubleSide, emissive: '#ff9a3c', emissiveIntensity: 0.5 }));
  shade.position.set(0.6, 1.16, -0.86);
  shade.rotation.z = -0.35;
  scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.9, 1.2) }));
  bulb.position.set(0.59, 1.13, -0.86);
  scene.add(bulb);
  box(0.95, 0.03, 0.2, timber, 2.3, 1.72, GLASS_Z + 0.2);
  const props = createProps(scene, { low, box, mat, timber, upright: wood({ color: '#5d3b24', dark: '#26150b', along: 1, gloss: 0.42 }), back: GLASS_Z });

  // Chair
  const chair = new THREE.Group();
  scene.add(chair);
  const chairMat = mat('#1a1d23', 0.6);
  box(0.5, 0.07, 0.48, chairMat, 0, 0.43, 0, chair);
  box(0.46, 0.52, 0.05, chairMat, 0, 0.76, 0.27, chair);
  box(0.05, 0.38, 0.05, frame, 0, 0.23, 0, chair);
  for (let i = 0; i < 5; i++) {
    const leg = box(0.3, 0.035, 0.045, frame, Math.cos(i * 1.257) * 0.15, 0.05, Math.sin(i * 1.257) * 0.15, chair);
    leg.rotation.y = -i * 1.257;
  }

  // The developer, facing the window, and both versions of the reflection
  const dev = createHero({ masked: false, shadows: !low });
  dev.group.rotation.y = Math.PI;
  const plain = createHero({ masked: false });
  const masked = createHero({ masked: true });
  for (const r of [plain, masked]) r.group.position.z = GLASS_Z * 2;
  dev.setRim('#7fb6bd', 0.35);
  plain.setRim('#2c4a50', 0.4);
  masked.setRim('#b8d4d8', 0.7);
  scene.add(dev.group, plain.group, masked.group);

  const ambient = new THREE.AmbientLight('#2b4a50', 0.7);
  const glow = new THREE.PointLight('#8fd0d8', 1.1, 5, 1.8);
  glow.position.set(-0.2, 1.15, -0.55);
  const sky = new THREE.DirectionalLight('#b4dfe6', 0.5);
  sky.position.set(1.2, 3, -5);
  const lamp = new THREE.SpotLight('#ff9c48', 6.4, 5, 1.05, 0.7, 1.7);
  lamp.position.set(0.6, 1.17, -0.86);
  lamp.target.position.set(0.42, 0.7, -0.6);
  if (!low) {
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.camera.near = 0.08;
    lamp.shadow.bias = -0.002;
    lamp.shadow.radius = 9;
    // Lightning throws the window's own shape across the room
    sky.castShadow = true;
    sky.shadow.mapSize.set(1024, 1024);
    Object.assign(sky.shadow.camera, { left: -3.4, right: 3.4, top: 3.2, bottom: -3.2, near: 1, far: 12 });
    sky.shadow.bias = -0.002;
    sky.shadow.normalBias = 0.02;
    sky.shadow.radius = 5;
  }
  const spill = new THREE.PointLight('#ff8f3c', 0.7, 3.5, 1.8);
  spill.position.set(0.62, 1.1, -0.7);
  scene.add(ambient, glow, sky, lamp, lamp.target, spill);

  const eye = new THREE.Vector3(), aim = new THREE.Vector3();
  let tick = -1;
  return {
    scene, camera,
    subject: 3, // distance from lens to whatever is in focus
    // What the floor and the desk mirror, drawn before the picture
    shade(renderer) {
      if (!shine) return;
      const seen = !easy.value, under = [floor, props.steam];
      // Turn and turn about: neither changes enough between two frames to notice
      if (!seen || tick % 2 === 0) shine.floor.draw(renderer, scene, camera, under, seen);
      if (!seen || tick % 2 === 1 || !tick) shine.desk.draw(renderer, scene, camera, [desk, ...under], seen);
    },
    update(t, time) {
      const flash = lightning(t);
      const gone = t > 4.5;
      tick++;
      // He barely moves, so his shadows are redrawn now and then; the spinning chair needs every frame
      if (!low) [lamp, sky].forEach((l, i) => { l.shadow.autoUpdate = false; if (gone || tick < 2 || tick % 3 === i) l.shadow.needsUpdate = true; });
      const push = ramp(t, 0.6, 6.6);
      camera.position.set(lerp(1.75, 1.25, push), lerp(2.02, 1.42, push), lerp(3.9, 2.25, push));
      aim.set(lerp(0.1, 0.16, push), lerp(0.98, 1.25, push), -1.5);
      // He has gone: move in on the screen he left running
      const close = ramp(t, 4.95, 5.95);
      if (close > 0) {
        const d = (camera.aspect < 1 ? 1.62 : 1.24) - 0.06 * ramp(t, 5.9, 6.6);
        eye.set(monitor.position.x + 0.2 * d, monitor.position.y + 0.12, monitor.position.z + 0.98 * d);
        camera.position.lerp(eye, close);
        aim.lerp(monitor.position, close);
      }
      camera.lookAt(aim);
      this.subject = lerp(3, camera.position.distanceTo(monitor.position), close);
      editor.update(t);
      props.update(time, camera);

      uniforms.uTime.value = time;
      uniforms.uFlash.value = flash;
      uniforms.uOpen.value = gone ? 1 : 0;
      ambient.intensity = 0.7 + flash * 2;
      sky.intensity = 0.5 + flash * 7;
      glow.intensity = 1.1 + Math.sin(time * 13) * 0.05;

      dev.group.visible = !gone;
      const showMask = flash > 0.12 && !gone;
      masked.group.visible = showMask;
      plain.group.visible = !gone && !showMask;
      // Typing stops when the thunder hits
      const type = t < 4 ? Math.sin(time * 21) * 0.008 : 0;
      dev.update(POSES.seated, POSES.seated, 0);
      dev.group.position.y = type * 0.35;
      // Dim, behind wet glass: the light body will do sooner
      for (const r of [plain, masked]) r.fit(camera, camera.position.distanceTo(r.group.position) * 1.6);
      plain.update(POSES.seated, POSES.seated, 0);
      if (showMask) masked.update(POSES.seated, POSES.seated, 0, { time });

      // Chair keeps spinning, slowing down
      chair.rotation.y = gone ? 2.2 + 5.2 * (1 - Math.exp(-(t - 4.5) * 1.1)) : 0;
      chair.position.set(gone ? 0.24 : 0, 0, gone ? 0.16 : 0);

      const swing = gone ? 1.35 + Math.sin(time * 3) * 0.06 : 0;
      for (const [g, s] of sashes) g.rotation.y = -s * -swing;
      const blow = gone ? 1 : 0.03;
      for (const [m, s] of curtains) {
        const p = m.geometry.attributes.position;
        const b = m.userData.base;
        for (let i = 0; i < p.count; i++) {
          const x = b[i * 3], y = b[i * 3 + 1];
          const drop = clamp((1.25 - y) / 2.5);
          const wave = Math.sin(time * 5 - drop * 5 + x * 3 + s) * 0.16;
          p.setX(i, x - s * blow * drop * (0.22 + wave * 0.5));
          p.setY(i, y + blow * drop * drop * 0.42);
          p.setZ(i, Math.sin(x * 34) * 0.035 + blow * drop * (0.75 + wave));
        }
        p.needsUpdate = true;
        m.geometry.computeVertexNormals();
      }
    },
  };
}

// Two quick strikes, the second one longer
export function lightning(t) {
  return Math.min(1.2, strikeAt(real(t) - real(3.93), 7));
}
