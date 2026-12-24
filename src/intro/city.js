// The rooftop, the fall and the avenue the visitor swings through when scrolling.
import * as THREE from 'three';
import { createHero, stretch, POSES } from './hero.js';
import { createThread } from './thread.js';
import { ramp, lerp, clamp, integrate, seeded } from './util.js';
import { lightning } from './room.js';

const TOP = 120;
const FALL = [[8.45, 0], [9.2, 32], [9.95, 48], [10.15, 3], [11.3, 3], [11.55, 30]];
const RAIN = [[0, 1], [9.95, 1], [10.15, 0.03], [11.3, 0.03], [11.6, 1], [9999, 1]];

const FOG = `
  vec3 haze(vec3 c, float d, float y){
    // Sodium glow rising off the streets into deep teal air
    vec3 f = mix(vec3(.105,.07,.048), vec3(.034,.058,.072), smoothstep(-8.,70.,y));
    f = mix(f, vec3(.009,.018,.029), smoothstep(45.,190.,y));
    f += uFlash*vec3(.12,.17,.28);
    return mix(f, c, exp(-d*.0062));
  }`;

export function createCity(low, env) {
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentIntensity = 0.55;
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
          vec3 col = mix(vec3(.036,.06,.074), vec3(.007,.014,.024), smoothstep(-.02,.5,vP.y));
          col += mix(vec3(.075,.05,.036), vec3(.02,.035,.045), smoothstep(-.05,.35,vP.y))*smoothstep(.35,.85,c);
          col += uFlash*vec3(.3,.42,.7)*smoothstep(.35,.85,c);
          gl_FragColor = vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  sky.renderOrder = 10; // drawn last, so hidden sky costs nothing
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
  // Nearest first, so the graphics chip can skip whatever is hidden behind
  boxes.sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z));
  // Rooftop clutter, cornices and setbacks. A seed of -1 means "no windows".
  const towers = boxes.length;
  for (const b of boxes.slice(1, low ? 90 : 300)) {
    boxes.push({ x: b.x, z: b.z, w: b.w + 1, d: b.d + 1, h: 1.1, y: b.h - 0.4, plain: true });
    if (b.w < 14) continue;
    boxes.push({ x: b.x, z: b.z, w: b.w + 0.7, d: b.d + 0.7, h: 0.6, y: 9 + rnd() * 5, plain: true });
    for (let i = 0; i < 3; i++) {
      const w = 1.5 + rnd() * 3.5;
      boxes.push({ x: b.x + (rnd() - 0.5) * b.w * 0.7, z: b.z + (rnd() - 0.5) * b.d * 0.7, w, d: 1.5 + rnd() * 3, h: 1.2 + rnd() * 2.6, y: b.h + 0.7, plain: true });
    }
    if (rnd() > 0.55) boxes.push({ x: b.x + b.w * 0.2, z: b.z, w: 0.18, d: 0.18, h: 7 + rnd() * 9, y: b.h, plain: true });
  }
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
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec3 V = normalize(cameraPosition-vW);
        float street = exp(-max(vW.y,0.)/26.);
        // Teal sky light from above, warm bounce from the street below
        vec3 light = vec3(.016,.034,.042)*(.55+.45*vN.y+.3*vN.x) + vec3(.13,.055,.02)*street;
        light += uFlash*vec3(.1,.14,.19)*(.4+max(0.,vN.y)+abs(vN.x)*.5);
        vec2 p = abs(vN.y)>.5 ? vL.xz : vec2(abs(vN.x)>.5 ? vL.z : vL.x, vL.y);
        float px = length(fwidth(p));
        float close = 1.-smoothstep(.05,.4,px);
        float stain = .72+.4*n(p*vec2(.5,.09)+vS*30.) + (n(p*5.)-.5)*.3*close;
        vec3 tint = mix(vec3(1.,.93,.86), vec3(.8,.96,1.05), fract(vS*5.3));
        vec3 c = light*stain*tint;
        if(vS>=0. && abs(vN.y)<.5){
          vec2 cell = vec2(mix(1.7,2.7,fract(vS*7.)), 3.4);
          vec2 g = p/cell, id = floor(g), f = fract(g), aa = fwidth(g);
          vec2 lo = vec2(.15,.22), hi = vec2(.85,.8);
          vec2 e = smoothstep(lo-aa,lo+aa,f)*(1.-smoothstep(hi-aa,hi+aa,f));
          float mask = mix(e.x*e.y, .4, clamp(max(aa.x,aa.y)*1.4-.3,0.,1.));
          // Piers between windows, a lip above each and a shadow line under the slab
          float pier = smoothstep(.12,.03,min(f.x,1.-f.x)), lip = smoothstep(.06,.0,abs(f.y-.84));
          c *= 1.+close*(pier*.45+lip*.8-smoothstep(.1,.0,abs(f.y-.77))*.7);
          float r = h(id+vS*91.);
          float lit = step(.77-step(.76,h(vec2(id.y,vS*13.)))*.22, r);
          vec3 w = mix(vec3(1.,.66,.36), vec3(1.,.86,.66), h(id*1.7+vS));
          if(h(id+9.1) > .78) w = vec3(.5,.82,.9);
          // A little room behind the glass: ceiling light, blinds, someone's furniture
          vec2 q = (f-lo)/(hi-lo);
          vec3 T = abs(vN.x)>.5 ? vec3(V.z,V.y,abs(V.x)) : vec3(V.x,V.y,abs(V.z));
          vec2 back = q-T.xy/max(T.z,.25)*.32;
          float room = .45+.55*smoothstep(-.1,1.,back.y);
          room *= .55+.45*step(0.,back.x)*step(back.x,1.);
          room *= 1.-.6*step(back.y,.3*h(id+3.))*step(.5,h(id*2.+floor(back.x*3.)));
          room *= 1.-.72*step(1.-h(id+6.)*.75,q.y)*(.8+.2*sin(q.y*90.)*close);
          room = mix(.62, room, close);
          float bright = (.2+.8*h(id+4.))*.95;
          float fres = pow(1.-abs(dot(V,vN)),4.);
          vec3 glass = vec3(.008,.02,.026)+fres*vec3(.05,.12,.14)+street*vec3(.05,.022,.01);
          float mull = 1.-.75*close*smoothstep(.03,.015,abs(q.x-.5));
          // Distant windows burn hotter, so they open into discs of light when out of focus
          c = mix(c, (lit*w*bright*room*(1.+1.6*smoothstep(35.,190.,distance(cameraPosition,vW)))+glass)*mull, mask);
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
    m4.makeScale(b.w, b.h, b.d).setPosition(b.x, (b.y || 0) + b.h / 2, b.z);
    city.setMatrixAt(i, m4);
  });
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(boxes.map((b) => (b.plain ? -1 : rnd()))), 1));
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
          vec3 c = vec3(.03,.022,.018);
          float lane = floor(vW.x/3.), side = sign(vW.x);
          if(abs(vW.x)<12.){
            float z = vW.z/16. + side*uTime*(.7+.3*h(lane)) + h(lane)*9.;
            float on = step(.45,h(floor(z)+lane*7.));
            float f = fract(z), x = abs(fract(vW.x/3.)-.5);
            float car = smoothstep(.34,.0,x)*smoothstep(.0,.04,f)*exp(-f*7.);
            c += on*car*(side>0. ? vec3(1.9,.2,.07) : vec3(1.5,1.2,.85));
            c += vec3(.2,.095,.035)*pow(.5+.5*sin(vW.z*.22),3.)*(.4+.6*smoothstep(12.,7.,abs(vW.x)));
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
  const roofMat = new THREE.MeshStandardMaterial({ color: '#2a2c2e', roughness: 1 });
  roofMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp;
      float rh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      float rn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(rh(i),rh(i+vec3(1,0,0)),f.x),mix(rh(i+vec3(0,1,0)),rh(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(rh(i+vec3(0,0,1)),rh(i+vec3(1,0,1)),f.x),mix(rh(i+vec3(0,1,1)),rh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Weathered concrete: stains, pitting, joints and rain pooling in the low spots
        float big = rn(vWp*1.3)*.6+rn(vWp*4.)*.4, fine = rn(vWp*38.);
        float wet = smoothstep(.42,.62,big);
        float joint = smoothstep(.014,.004,abs(fract(vWp.x/1.6)-.5)*1.6);
        diffuseColor.rgb *= (.55+.7*big)*(.85+.3*fine)*(1.-.45*wet)*(1.-.7*joint);
        float cb = (fine*.5+rn(vWp*95.)*.35)*(1.-wet*.92)-joint*1.6;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.88,.5,wet);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hg = cb*.0035; vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
          vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
          normal = normalize(max(abs(det),1e-9)*normal-sign(det)*(dFdx(hg)*r1+dFdy(hg)*r2)); }`);
  };
  const add = (g, x, y, z) => {
    const m = new THREE.Mesh(g, roofMat);
    m.position.set(x, y, z);
    m.receiveShadow = !low;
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
      fragmentShader: `varying float vA; uniform float uFlash; void main(){ gl_FragColor = vec4(vec3(.5,.66,.7)*(.34+uFlash), vA*.5); }`,
    })
  );
  rain.frustumCulled = false;
  scene.add(rain);

  // Hero and light
  const hero = createHero({ shadows: !low });
  scene.add(hero.group);
  const ambient = new THREE.AmbientLight('#2f5058', 0.55);
  const key = new THREE.DirectionalLight('#cfe0e6', 2);
  // Warm city glow from below and behind separates the figure from the night
  const warm = new THREE.DirectionalLight('#ffa566', 1.25);
  if (!low) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 1, far: 22 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.012;
    key.shadow.radius = 4;
  }
  // Edge light: always opposite the camera, so the hero is cut out against the dark
  const edge = new THREE.DirectionalLight('#a9e2f2', 3.2);
  scene.add(ambient, key, key.target, warm, warm.target, edge, edge.target);

  // The thread: first fired at the camera, later the line the visitor swings on
  const thread = createThread(low);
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
      ambient.intensity = 0.55 + flash * 1.5;
      key.intensity = 2 + flash * 5;
      beacon.visible = Math.sin(time * 3) > -0.2;
      const riding = t >= 11.75;
      hero.group.visible = !riding;
      if (!low) key.castShadow = !riding;
      thread.visible = false;
      thread.material.uniforms.uTime.value = time;
      thread.material.uniforms.uWhip.value = 0;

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
        hero.setGlow(2.6 + reach * 2);

        if (t < 9.2) {
          // Circle from three-quarter front to behind, then peer over the edge
          const k = ramp(t, 5.9, 8.8);
          const ang = lerp(0.62, 2.72, k), r = lerp(2.7, 3.7, k);
          camera.position.set(Math.sin(ang) * r, TOP + lerp(0.62, 1.75, k), Math.cos(ang) * r);
          const tall = camera.aspect < 1; // phones: wider lens, hero centred
          look.set(0, TOP + lerp(0.68, 0.45, k), lerp(0.1, tall ? 0.4 : 1.2, k));
          look.y -= Math.min(fall, 9) * 0.8;
          key.position.set(-5, TOP + 7, 6);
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
          key.position.set(-5, pos.y + 1.5, pos.z + 6);
          key.target.position.copy(pos);
          camera.fov = lerp(66, 50, ramp(t, 9.9, 10.3));
          const shot = clamp((t - 11.28) / 0.3);
          if (shot > 0) {
            a.copy(hero.joints.haR).add(pos);
            // Aim just past the lens so it streaks across the frame
            camera.lookAt(look);
            b.set(0.42, 0.16, -0.35).applyQuaternion(camera.quaternion).add(camera.position);
            stretch(thread, a, b.lerpVectors(a, b.clone(), shot * shot), 0.0085);
            thread.material.uniforms.uWhip.value = 1 - shot;
            thread.visible = true;
          }
        }
        key.target.updateMatrixWorld();
        warm.position.set(pos.x + 5, pos.y - 3.5, pos.z - (t < 9.2 ? 3 : -1));
        warm.target.position.copy(pos);
        warm.target.updateMatrixWorld();
        edge.position.subVectors(pos, camera.position).normalize().multiplyScalar(5).add(pos);
        edge.position.y += 4.5;
        edge.target.position.copy(pos);
        edge.target.updateMatrixWorld();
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
          stretch(thread, b, a, 0.034);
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
