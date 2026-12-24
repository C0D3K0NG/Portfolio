// The rooftop, the fall and the avenue the visitor swings through when scrolling.
import * as THREE from 'three';
import { createHero, stretch, POSES, AMBER } from './hero.js';
import { ramp, lerp, clamp, integrate, seeded } from './util.js';
import { lightning } from './room.js';

const TOP = 120;
const FALL = [[8.45, 0], [9.2, 32], [9.95, 48], [10.15, 3], [11.3, 3], [11.55, 30]];
const RAIN = [[0, 1], [9.95, 1], [10.15, 0.03], [11.3, 0.03], [11.6, 1], [9999, 1]];

const FOG = `
  vec3 haze(vec3 c, float d, float y){
    vec3 f = mix(vec3(.05,.085,.15), vec3(.012,.02,.042), smoothstep(0.,170.,y));
    f += uFlash*vec3(.12,.17,.28);
    return mix(f, c, exp(-d*.0062));
  }`;

export function createCity(low) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 900);
  const u = { uTime: { value: 0 }, uFlash: { value: 0 } };

  // Sky
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(700, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: u,
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
        varying vec3 vP; uniform float uTime, uFlash;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 q = vP.xz/(abs(vP.y)+.18)*1.6 + uTime*.015;
          float c = n(q)*.55 + n(q*2.3)*.3 + n(q*5.)*.15;
          vec3 col = mix(vec3(.05,.085,.15), vec3(.008,.014,.032), smoothstep(-.02,.55,vP.y));
          col += vec3(.035,.05,.085)*smoothstep(.42,.8,c);
          col += uFlash*vec3(.3,.42,.7)*smoothstep(.35,.85,c);
          gl_FragColor = vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  scene.add(sky);

  // Buildings: one instanced draw call, windows drawn in the shader
  const rnd = seeded(11);
  const boxes = [{ x: 0, z: -15.5, w: 22, d: 30, h: TOP - 1 }]; // the hero's own building
  const reach = low ? 5 : 8;
  for (let gx = -reach; gx <= reach; gx++) {
    for (let gz = -3; gz <= (low ? 12 : 17); gz++) {
      if (gx === 0) continue; // the avenue
      const w = 17 + rnd() * 8, d = 18 + rnd() * 8;
      let h = 34 + rnd() * 62 + Math.min(Math.abs(gx), 5) * 6;
      if (rnd() > 0.86) h += 60;
      boxes.push({ x: gx * 29 + (rnd() - 0.5) * 2, z: gz * 29, w, d, h });
      if (h > 80) boxes.push({ x: gx * 29, z: gz * 29, w: w * 0.6, d: d * 0.6, h: h + 9 + rnd() * 12 });
    }
  }
  boxes.push({ x: 0, z: low ? 400 : 540, w: 44, d: 30, h: 210 }); // tower closing the avenue
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const cityMat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `
      varying vec3 vL, vN, vW; flat varying float vS; attribute float seed;
      void main(){
        vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = (position+.5)*s; vN = normal; vS = seed;
        vec4 w = modelMatrix*instanceMatrix*vec4(position,1.); vW = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      varying vec3 vL, vN, vW; flat varying float vS; uniform float uTime, uFlash;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      ${FOG}
      void main(){
        vec3 base = vec3(.011,.015,.025)*(1.+.6*vN.x) + uFlash*vec3(.05,.07,.12)*(.4+max(0.,vN.y)+abs(vN.x)*.5);
        vec3 c = base;
        if(abs(vN.y)<.5){
          vec2 p = vec2(abs(vN.x)>.5 ? vL.z : vL.x, vL.y);
          vec2 g = p/vec2(mix(1.7,2.7,fract(vS*7.)), 3.4);
          vec2 id = floor(g), f = fract(g), aa = fwidth(g);
          vec2 e = smoothstep(vec2(.16,.24)-aa, vec2(.16,.24)+aa, f)*(1.-smoothstep(vec2(.84,.8)-aa, vec2(.84,.8)+aa, f));
          float mask = mix(e.x*e.y, .4, clamp(max(aa.x,aa.y)*1.4-.3,0.,1.));
          float r = h(id+vS*91.);
          float floorOn = step(.72, h(vec2(id.y, vS*13.)))*.25;
          float lit = step(.74-floorOn, r);
          vec3 w = mix(vec3(.32,.46,.7), vec3(.85,.88,.92), h(id*1.7+vS));
          if(r > .985) w = vec3(1.9,.88,.2);
          float bright = .25+.75*h(id+4.);
          c += mask*(lit*w*bright*.8 + .012*vec3(.5,.7,1.));
          c *= .75+.25*smoothstep(0.,30.,vW.y);
        }
        c = haze(c, distance(cameraPosition,vW), vW.y);
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const city = new THREE.InstancedMesh(geo, cityMat, boxes.length);
  const m4 = new THREE.Matrix4();
  boxes.forEach((b, i) => {
    m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.h / 2, b.z);
    city.setMatrixAt(i, m4);
  });
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(boxes.map(() => rnd())), 1));
  city.frustumCulled = false;
  scene.add(city);

  // Wet street with traffic smeared into reflections
  const street = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 1200),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
        varying vec3 vW; uniform float uTime, uFlash;
        float h(float p){ return fract(sin(p*91.7)*43758.5453); }
        ${FOG}
        void main(){
          vec3 c = vec3(.012,.018,.03);
          float lane = floor(vW.x/3.), side = sign(vW.x);
          if(abs(vW.x)<12.){
            float z = vW.z/16. + side*uTime*(.7+.3*h(lane)) + h(lane)*9.;
            float on = step(.45,h(floor(z)+lane*7.));
            float f = fract(z), x = abs(fract(vW.x/3.)-.5);
            float car = smoothstep(.34,.0,x)*smoothstep(.0,.04,f)*exp(-f*7.);
            c += on*car*(side>0. ? vec3(1.6,.22,.08) : vec3(1.2,1.15,1.));
            c += vec3(.05,.06,.08)*(.5+.5*sin(vW.z*.22));
          }
          gl_FragColor = vec4(haze(c, distance(cameraPosition,vW), 0.),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  street.rotation.x = -Math.PI / 2;
  street.position.z = 250;
  scene.add(street);

  // Rooftop: parapet and a few silhouettes behind the hero
  const roofMat = new THREE.MeshStandardMaterial({ color: '#1b212b', roughness: 0.45 });
  const add = (g, x, y, z) => {
    const m = new THREE.Mesh(g, roofMat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  add(B(22.6, 1.3, 0.8), 0, TOP - 0.65, -0.2);
  add(B(0.7, 1, 30), -10.8, TOP - 0.5, -15);
  add(B(0.7, 1, 30), 10.8, TOP - 0.5, -15);
  add(B(3, 1.6, 2.4), 5, TOP - 0.2, -7);
  add(B(4, 3, 4), -5.5, TOP + 0.5, -13);
  add(new THREE.CylinderGeometry(1.5, 1.5, 2.8, 20), 6, TOP + 2.6, -14);
  add(new THREE.ConeGeometry(1.7, 1, 20), 6, TOP + 4.5, -14);
  for (const [x, z] of [[5, -13], [7, -13], [5, -15], [7, -15]]) add(B(0.14, 2.4, 0.14), x, TOP, z);
  add(new THREE.CylinderGeometry(0.03, 0.05, 7, 6), -5, TOP + 5, -12);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff3a20' }));
  beacon.position.set(-5, TOP + 8.5, -12);
  scene.add(beacon);

  // Rain wraps around the camera, so a small number of streaks fills any view
  const count = low ? 900 : 2600;
  const rp = new Float32Array(count * 6), rs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const a = [rnd() * 44, rnd() * 44, rnd() * 44];
    rp.set([...a, ...a], i * 6);
    rs[i * 2 + 1] = 1;
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rg.setAttribute('end', new THREE.BufferAttribute(rs, 1));
  const ru = { uDrop: { value: 0 }, uLen: { value: 0.7 }, uCam: { value: new THREE.Vector3() }, uFlash: u.uFlash };
  const rain = new THREE.LineSegments(
    rg,
    new THREE.ShaderMaterial({
      uniforms: ru, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float end; uniform float uDrop, uLen; uniform vec3 uCam; varying float vA;
        void main(){
          vec3 p = position; p.y -= uDrop; p.x += uDrop*.06;
          p = mod(p-uCam, 44.)-22.+uCam;
          p.y += end*uLen; p.x -= end*uLen*.06;
          vec4 v = viewMatrix*vec4(p,1.);
          vA = smoothstep(22.,8.,-v.z)*smoothstep(.4,2.,-v.z);
          gl_Position = projectionMatrix*v;
        }`,
      fragmentShader: `varying float vA; uniform float uFlash; void main(){ gl_FragColor = vec4(vec3(.42,.56,.8)*(.38+uFlash), vA*.5); }`,
    })
  );
  rain.frustumCulled = false;
  scene.add(rain);

  // Hero and light
  const hero = createHero();
  scene.add(hero.group);
  const ambient = new THREE.AmbientLight('#565b64', 1.1);
  const key = new THREE.DirectionalLight('#cdd5e0', 1.8);
  scene.add(ambient, key, key.target);

  // The thread: first fired at the camera, later the line the visitor swings on
  const threadMat = new THREE.MeshBasicMaterial({ color: AMBER.clone().multiplyScalar(3) });
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), threadMat);
  thread.frustumCulled = false;
  scene.add(thread);

  // Scroll path: three swings down the avenue
  const path = new THREE.CatmullRomCurve3(
    [[0, 74, 24], [-3, 44, 75], [-6, 68, 128], [0, 38, 185], [6, 64, 240], [1, 36, 292], [0, 58, 340]].map((p) => new THREE.Vector3(...p))
  );
  const anchors = [[-17, 96, 80], [17, 92, 190], [-17, 92, 295]].map((p) => new THREE.Vector3(...p));

  const pos = new THREE.Vector3(), wind = new THREE.Vector3(), look = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3();

  return {
    scene, camera,
    update(t, time, scroll) {
      const flash = t < 7 ? lightning(t) : Math.max(0, Math.sin(time * 0.37) - 0.985) * 25;
      u.uTime.value = time;
      u.uFlash.value = flash;
      ambient.intensity = 1.1 + flash * 1.5;
      key.intensity = 1.6 + flash * 4;
      beacon.visible = Math.sin(time * 3) > -0.2;
      const riding = t >= 11.75;
      hero.group.visible = !riding;
      thread.visible = false;

      const fall = integrate(FALL, t);
      const slowTime = integrate(RAIN, Math.max(t, 0));

      if (!riding) {
        const go = ramp(t, 8.3, 9.05);
        const reach = ramp(t, 10.5, 11.25);
        pos.set(0, TOP - fall, go * 1.5 + ramp(t, 8.9, 11) * 2.4);
        hero.group.position.copy(pos);
        // Wind from behind on the roof, straight up once falling
        wind.set(lerp(0.85, 0.12, go), lerp(0.12, 1.75, go), lerp(-1.15, -0.25, go));
        if (reach > 0) hero.update(POSES.dive, POSES.reach, reach, wind, slowTime, 0.7);
        else hero.update(POSES.crouch, POSES.dive, go, wind, slowTime * 0.8, 0.8);
        hero.setGlow(2.2 + reach * 2.4);

        if (t < 9.2) {
          // Circle from three-quarter front to behind, then peer over the edge
          const k = ramp(t, 5.9, 8.8);
          const ang = lerp(0.62, 2.72, k), r = lerp(2.7, 3.7, k);
          camera.position.set(Math.sin(ang) * r, TOP + lerp(0.62, 1.75, k), Math.cos(ang) * r);
          const tall = camera.aspect < 1; // phones: wider lens, hero centred
          look.set(0, TOP + lerp(0.68, 0.45, k), lerp(0.1, tall ? 0.4 : 1.2, k));
          look.y -= Math.min(fall, 9) * 0.8;
          key.position.set(-6, TOP + 6, 8);
          key.target.position.set(0, TOP, 0);
          camera.fov = tall ? 62 : 42;
        } else {
          // Below and in front, falling with the hero
          const k = ramp(t, 9.2, 11.3);
          const shake = t < 10 ? 0.045 : 0.004;
          const side = lerp(2.2, 1.35, k);
          camera.position.set(
            side + Math.sin(time * 41) * shake,
            pos.y + lerp(-2.1, -1.35, k) + Math.sin(time * 53) * shake,
            pos.z + lerp(1.9, 1.7, k)
          );
          look.set(pos.x, pos.y - 0.05, pos.z + 0.1);
          key.position.set(-4, pos.y - 1, pos.z + 6);
          key.target.position.copy(pos);
          camera.fov = lerp(66, 50, ramp(t, 9.9, 10.3));
          const shot = clamp((t - 11.28) / 0.3);
          if (shot > 0) {
            a.copy(hero.joints.haR).add(pos);
            // Aim just past the lens so it streaks across the frame
            camera.lookAt(look);
            b.set(0.42, 0.16, -0.35).applyQuaternion(camera.quaternion).add(camera.position);
            stretch(thread, a, b.lerpVectors(a, b.clone(), shot * shot), 0.007);
            thread.visible = true;
          }
        }
        key.target.updateMatrixWorld();
      } else {
        const s = clamp(scroll);
        path.getPoint(s * 0.98, camera.position);
        camera.position.y += Math.sin(time * 0.6) * 0.35;
        path.getPoint(Math.min(1, s * 0.98 + 0.02), a).sub(camera.position).normalize();
        const drift = 1 - ramp(s, 0, 0.12);
        look.copy(camera.position).add(b.set(a.x * 26, lerp(a.y * 16 - 3, -5, drift), 60));
        camera.fov = 52 + ramp(s, 0, 0.1) * 10;
        // Swing line: a light thread tied to the nearest tower
        const swing = s * 3, i = Math.min(2, Math.floor(swing)), f = swing - i;
        const show = ramp(f, 0.08, 0.2) * (1 - ramp(f, 0.82, 0.95));
        if (show > 0.01 && s < 0.985) {
          b.copy(camera.position);
          b.x += Math.sign(anchors[i].x) * 1.6; b.y -= 3.2; b.z += 6;
          a.lerpVectors(b, anchors[i], show);
          stretch(thread, b, a, 0.018);
          thread.visible = true;
        }
      }
      camera.lookAt(look);
      if (riding) camera.rotateZ(Math.sin(clamp(scroll) * Math.PI * 6) * 0.07 * ramp(scroll, 0, 0.05));
      camera.updateProjectionMatrix();

      ru.uDrop.value = slowTime * 26;
      ru.uLen.value = t > 9.95 && t < 11.45 ? 0.05 : 0.75;
      ru.uCam.value.copy(camera.position);
      sky.position.copy(camera.position);
    },
  };
}
