// The web line: twisted gold strands with loose fibres, wound with one red and one blue
// strand that throw small sparks. All of it moves in the vertex shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seeded } from './util.js';
import { dye, DYE } from './look.js';

export function createThread(low) {
  const rnd = seeded(5);
  const rows = low ? 70 : 150;
  const strands = [];
  const strand = (sides, orbit, phase, thick, loose, tint = 0) => {
    const g = new THREE.CylinderGeometry(1, 1, 1, sides, rows, true);
    const s = new Float32Array(g.attributes.position.count * 4);
    for (let i = 0; i < s.length; i += 4) s.set([orbit, phase, thick, loose], i);
    g.setAttribute('strand', new THREE.BufferAttribute(s, 4));
    g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(tint), 1));
    strands.push(g);
  };
  for (let i = 0; i < 3; i++) strand(low ? 6 : 9, 0.5, (i / 3) * Math.PI * 2, 0.52, 0);
  for (let i = 0; i < (low ? 5 : 14); i++) strand(3, 0.95 + rnd() * 0.5, rnd() * 6.28, 0.05 + rnd() * 0.05, 0.4 + rnd());

  for (const t of [1, 2]) strand(low ? 5 : 7, 1.0, t * Math.PI + 0.5, 0.42, 0, t);

  const material = new THREE.ShaderMaterial({
    uniforms: { ...dye, uTime: { value: 0 }, uWhip: { value: 0 }, uSag: { value: 0 }, uHum: { value: 0 }, uFade: { value: 1 }, uTaper: { value: 0 }, uZing: { value: -9 } }, // uZing: where along the line a pulse of light is
    vertexShader: `
      attribute vec4 strand; attribute float tint; varying float vTint, vLoose, vFace, vY, vLen; uniform float uTime, uWhip, uSag, uHum, uTaper, uZing;
      void main(){
        float len = length(modelMatrix[1].xyz), rad = length(modelMatrix[0].xyz);
        float y = position.y+.5;
        // Spin about once every twenty widths, so the colours still read from afar, never tighter than the mesh can show
        float turns = min(len/(rad*20.), ${(rows / 9).toFixed(1)});
        float wild = sin(y*turns*1.7+strand.y*5.)*strand.w;
        float a = strand.y + y*turns*6.2832*(1.-.25*strand.w) + wild*.6;
        vec2 c = vec2(cos(a),sin(a))*(strand.x+wild*.35);
        // Fired at the lens, it thins toward us so perspective cannot turn it into a hose
        float zing = (y-uZing)*len;
        vec3 p = vec3((c+position.xz*strand.z)*(1.-uTaper*y)*(1.+1.1*exp(-zing*zing*2.)), position.y).xzy;
        // Fired slack straightens as the line pulls tight
        p.x += sin(y*13.-uTime*30.)*uWhip*y*(1.-y)*26.;
        p.z += cos(y*10.-uTime*24.)*uWhip*y*(1.-y)*18.;
        vec4 wp = modelMatrix*vec4(p,1.);
        float belly = 4.*y*(1.-y);
        wp.y -= uSag*belly;                                   // slack hangs in a curve
        wp.x += uHum*belly*sin(uTime*46.)*.5;                 // a taut line sings when it catches
        vec4 v = viewMatrix*wp;
        vec3 n = normalize(mat3(modelViewMatrix)*vec3(position.x,0.,position.z)+vec3(0.,0.,1e-6));
        vFace = max(0.,dot(n,normalize(-v.xyz)));
        vTint = tint; vLoose = step(.01,strand.w); vY = y; vLen = len;
        gl_Position = projectionMatrix*v;
      }`,
    fragmentShader: `
      varying float vTint, vLoose, vFace, vY, vLen; uniform float uTime, uFade, uZing; ${DYE}
      float h(float p){ return fract(sin(p*127.1)*43758.5453); }
      void main(){
        float grain = .75+.5*h(floor(vY*vLen*900.));
        float pulse = 1.+.9*pow(max(0.,.5+.5*sin(vY*vLen*1.3-uTime*9.)),12.);
        vec3 deep = vec3(.2,.095,.018), hot = vec3(1.15,.66,.17);
        vec3 c = mix(deep,hot,pow(max(0.,vFace),1.6))*grain*pulse;
        c = mix(c, vec3(.62,.36,.1)*grain, vLoose);
        if(vTint > .5){
          // Coloured strands glow softly, with bright glints racing along them
          vec3 dye = vTint < 1.5 ? mix(vec3(1.,.035,.05),uA,uDyed) : mix(vec3(.06,.17,1.),uB,uDyed);
          float run = pow(max(0.,sin(vY*vLen*2.1-uTime*11.+vTint*2.4)),24.);
          c = dye*(.45+.55*vFace)*grain+(dye*2.6+vec3(.4,.21,.04))*run;
        }
        // The jolt of the catch, running back down to his fist
        float zing = (vY-uZing)*vLen;
        c += vec3(1.7,1.,.36)*(exp(-zing*zing*2.)+.3*exp(-abs(zing)*.7))*(.4+.6*vFace);
        // A spent thread burns away from the loose end
        if(uFade < .999 && h(floor(vY*vLen*60.)+floor(vFace*4.)) > uFade*1.6-vY*.6) discard;
        gl_FragColor = vec4(c*mix(.5,1.,uFade),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(mergeGeometries(strands), material);
  mesh.frustumCulled = false;

  const n = low ? 45 : 130, seed = new Float32Array(n * 4).map(rnd), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const sparks = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: material.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 seed; uniform float uTime, uSag, uFade; ${DYE} varying vec3 vC;
      float h(float n){ return fract(sin(n*127.1)*43758.5453); }
      void main(){
        float len = length(modelMatrix[1].xyz), life = uTime*(1.1+seed.w)+seed.x*9., turn = floor(life), age = fract(life);
        // Most sparks are born near his hand, then get carried up the line
        float y = pow(h(turn+seed.y*91.),1.8), a = seed.z*6.28+turn*2.4;
        y = min(1., y+age*1.4/max(len,1.4));
        vec3 p = (modelMatrix*vec4(0.,y-.5,0.,1.)).xyz;
        p.y -= uSag*4.*y*(1.-y);
        float reach = min(1.,len*.12)*(.06+.3*seed.w);
        p += vec3(cos(a),sin(a*1.7)*.6+.3,sin(a))*reach*sqrt(age)-vec3(0.,.22*age*age,0.);
        vec4 v = viewMatrix*vec4(p,1.);
        float fade = (1.-age)*(1.-age)*step(.03,age)*uFade*step(.05,len);
        vC = (seed.y < .5 ? mix(vec3(1.,.05,.06),uA,uDyed) : mix(vec3(.08,.22,1.),uB,uDyed))*fade*3.2;
        gl_PointSize = clamp(${low ? '14.' : '24.'}/max(.4,-v.z)*(.6+.8*seed.z),1.6,9.);
        gl_Position = projectionMatrix*v;
      }`,
    fragmentShader: `varying vec3 vC; void main(){
      float r = length(gl_PointCoord-.5)*2.; float k = smoothstep(1.,.0,r);
      gl_FragColor = vec4(vC*k*k+vC.r*vC.b*k*k*k*2., 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  sparks.frustumCulled = false;
  sparks.renderOrder = 21;
  mesh.add(sparks);
  return mesh;
}

// The first web. It leaves his wrist as a spinning knot, opens like a thrown net on its way to the lens,
// slaps flat against it, stretches and settles. Lies in the camera's plane.
export function createSplat() {
  const rnd = seeded(23), P = [], O = [], C = [], I = [];
  const GOLD = [1.05, 0.5, 0.085], RED = [2.2, 0.08, 0.12], BLUE = [0.14, 0.4, 2.4];
  // Two strands wound round each other, gold over red and blue
  let twists = 0;
  const twist = (at, len, w) => {
    twists++;
    const steps = Math.max(6, Math.round(len / 0.007));
    for (let s = 0; s < 2; s++) for (let i = 0; i <= steps; i++) {
      const k = i / steps, [x, y] = at(k), [u, v] = at(Math.min(1, k + 0.01)), [m, q] = at(Math.max(0, k - 0.01));
      const dx = u - m, dy = v - q, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, a = (len * k) / 0.0065 + s * Math.PI;
      const off = Math.sin(a) * w * 0.8, h = w * (0.42 + 0.14 * Math.cos(a)), z = Math.cos(a) * 0.0004, n = P.length / 3;
      P.push(x, y, z, x, y, z);
      O.push(nx * (off - h), ny * (off - h), nx * (off + h), ny * (off + h));
      const spark = (len * k + twists * 0.037) % 0.11; // short glints of colour on a gold line
      const dye = s === 0 || spark > 0.03 ? GOLD : (Math.floor((len * k + twists * 0.037) / 0.11) + twists) % 2 ? RED : BLUE, lit = 0.6 + 0.4 * Math.cos(a);
      for (let e = 0; e < 2; e++) C.push(dye[0] * lit, dye[1] * lit, dye[2] * lit);
      if (i) I.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
  };
  const N = 11, spokes = Array.from({ length: N }, (_, i) => ((i + (rnd() - 0.5) * 0.55) / N) * Math.PI * 2);
  const point = (a, r) => [Math.cos(a) * r * 1.25, Math.sin(a) * r];
  for (const a of spokes) { const r = 0.62 + rnd() * 0.1; twist((k) => point(a, k * r), r, 0.0019); }
  for (const [ring, w] of [[0.035, 0.001], [0.085, 0.0012], [0.15, 0.0013], [0.235, 0.0014], [0.34, 0.0015], [0.47, 0.0016]]) {
    for (let i = 0; i < N; i++) {
      const a = spokes[i], b = i === N - 1 ? spokes[0] + Math.PI * 2 : spokes[i + 1], r1 = ring * (0.92 + 0.16 * ((i * 7) % 3) / 2), r2 = ring * (0.92 + 0.16 * (((i + 1) % N * 7) % 3) / 2);
      if (rnd() < 0.07 || (ring > 0.1 && ring < 0.4 && a < 0.785 && b > 0.785)) continue; // a few torn cells, and a gap his face looks through
      twist((k) => point(a + (b - a) * k, (r1 + (r2 - r1) * k) * (1 - 0.2 * Math.sin(k * Math.PI))), ring * (b - a), w);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('off', new THREE.Float32BufferAttribute(O, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  // uShut: 1 folded up, 0 flat. uAge: seconds since it struck. uThick keeps the strands solid while it is far away
  const own = { uShut: { value: 1 }, uAge: { value: -1 }, uThick: { value: 1 } };
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, dye, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 off; uniform float uShut, uAge, uThick; varying float vR;')
      .replace('#include <begin_vertex>', `
        vR = length(position.xy);
        float hit = step(0.,uAge), ring = hit*exp(-max(uAge,0.)*9.);
        // The rim trails behind the middle while it flies, then a wave runs out through the net as it lands
        vec2 at = position.xy*mix(1.,.55+.45*cos(vR*7.),uShut*.6);
        at *= 1.+ring*.11*sin(vR*15.-max(uAge,0.)*46.);
        vec3 transformed = vec3(at+off*uThick, position.z-uShut*vR*vR*1.5);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uAge; varying float vR;\n${DYE}`).replace('#include <color_fragment>', `#include <color_fragment>
      if(uDyed > .5){
        if(vColor.r > vColor.g*6.) diffuseColor.rgb = uA*vColor.r;
        else if(vColor.b > vColor.r*3.) diffuseColor.rgb = uB*vColor.b;
      }
      // Light races out along the strands from where it struck
      float front = uAge < 0. ? 0. : exp(-pow((vR-uAge*2.6)*9.,2.))*exp(-uAge*3.);
      diffuseColor.rgb = diffuseColor.rgb*(1.+2.2*front)+vec3(.5,.3,.1)*front;`);
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.userData = own;
  return mesh;
}

// Sharp little streaks thrown outward, gold with some red and blue: at his wrist as it fires, and on the lens as it lands
export function createBurst() {
  const rnd = seeded(61), n = 54, P = [], S = [], T = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + rnd()) / n) * Math.PI * 2, speed = 0.25 + 0.75 * rnd() ** 1.6, w = 0.5 + rnd(), tint = i % 5 === 1 ? 1 : i % 5 === 3 ? 2 : 0;
    for (const c of [-1, 1, 0, 1, -1, 2]) { P.push(Math.cos(a), Math.sin(a), 0); S.push(c, speed, w); T.push(tint); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('streak', new THREE.Float32BufferAttribute(S, 3));
  g.setAttribute('tint', new THREE.Float32BufferAttribute(T, 1));
  const own = { uAge: { value: 0 }, uFat: { value: 1 } }; // uFat keeps the needles solid from further off
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...dye, ...own }, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 streak; attribute float tint; uniform float uAge, uFat; varying vec3 vC; ${DYE}
      void main(){
        float go = 1.-exp(-uAge*9.), left = exp(-uAge*(7.+3.*streak.z));
        float head = streak.y*go, tail = max(.07*go, head-.5*streak.y*left);
        vec2 d = position.xy, side = vec2(-d.y,d.x);
        // A needle: widest near the front, drawn out to a point at both ends
        float tip = streak.x == 0. ? tail : streak.x > 1.5 ? head : mix(tail,head,.78);
        vec2 p = d*tip+side*(abs(streak.x) == 1. ? streak.x*.0034*uFat*streak.z*left : 0.);
        vec3 c = tint < .5 ? vec3(1.5,.8,.2) : tint < 1.5 ? mix(vec3(1.8,.06,.09),uA*1.8,uDyed) : mix(vec3(.12,.34,1.9),uB*1.9,uDyed);
        vC = c*left*(streak.x == 0. ? .15 : 1.7);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,0.,1.);
      }`,
    fragmentShader: `varying vec3 vC; void main(){ gl_FragColor = vec4(vC,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 22;
  mesh.userData = own;
  return mesh;
}
