// The rooftop, the fall and the avenue the visitor swings through when scrolling.
import * as THREE from 'three';
import { createHero, stretch, mixPose, POSES } from './hero.js';
import { solveSwing } from './swing.js';
import { faceAt } from './run.js';
import { createRain, createBolts, createChain, storm, strikeAt } from './weather.js';
import { createFinds } from './finds.js';
import { createThread, createSplat, createBurst } from './thread.js';
import { createWeb, createWebShot } from './web.js';
import { CAR, createCars } from './cars.js';
import { topOff, capMeshes, mark } from './roofs.js';
import { createImpact } from './impact.js';
import { createRunway } from './runway.js';
import { createSigns, place, SIGN_LIGHT } from './signs.js';
import { ramp, lerp, clamp, integrate, seeded, END } from './util.js';
import { paced } from './pace.js';
import { AIR } from './look.js';
import { easy, twin } from './easy.js';
import { LIT, lightUniforms, createShade } from './light.js';
import { createBalconies } from './balcony.js';
import { createLamps, createFittings, createSteam, createBeams } from './street.js';
import { createOrbs, createWings, createShield } from './gear.js';
import { createShatter } from './shatter.js';
import { dye } from './look.js';
import { createHolograms } from './holo.js';
import { createTrails } from './trail.js';
import { createPeople } from './people.js';
import { createMirror } from './mirror.js';

const TOP = 120;
const LEAP = 8.5; // his feet leave the ledge
const FIRE = 11.12, HIT = 11.32; // the first web leaves his wrist, and lands on the lens
const FALL = [[9.2, 0], [9.201, 26], [9.95, 46], [10.15, 3], [11.3, 3], [11.55, 30]];
const RAIN = [[0, 1], [9.95, 1], [10.1, 0.035], [11.3, 0.035], [11.6, 1], [99, 1]];

const FOG = `
  uniform vec3 uHazeA, uHazeB, uHazeC, uFogLow, uFogTop; uniform float uLand;
  // The fog itself, by how high one looks. The sky wears it too, so whatever sinks into it leaves no outline
  vec3 fogAt(float up){
    return mix(mix(uHazeA*.9, uFogLow, smoothstep(-.32,.02,up)), uFogTop, smoothstep(.0,.42,up))+uFlash*vec3(.12,.17,.28);
  }
  float clearing(float d){ return 1.-smoothstep(${(END * 0.3).toFixed(1)},${END.toFixed(1)},d); }
  vec3 haze(vec3 c, float d, float y, float up){
    // Sodium glow rising off the streets into deep teal air
    vec3 f = mix(uHazeA, uHazeB, smoothstep(-8.,70.,y));
    f = mix(f, uHazeC, smoothstep(45.,190.,y));
    f += uFlash*vec3(.12,.17,.28);
    f = mix(f, fogAt(up), smoothstep(40.,170.,d));
    return mix(f, c, clearing(d)*exp(-d*(.0062+.0024*exp(-max(y,0.)/38.)))); // mist lies thickest low between the blocks
  }
  // For reflections, where nobody can tell: the near air only
  vec3 thin(vec3 c, float d, float y){ return mix(mix(uHazeA,uHazeB,smoothstep(-8.,70.,y)), c, exp(-d*.0075)); }
  vec3 haze(vec3 c, float d, float y){ return haze(c, d, y, clamp((y-cameraPosition.y)/max(d,1.),-1.,1.)); }`;

// Shops at street level. The walls and the pavement in front of them ask the same question, so the light on the ground matches the window
const SHOP = `
  float sh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  vec3 shop(float along, float seed){
    float id = floor(along/5.5), k = sh(vec2(id*3.1,seed*57.));
    vec3 w = k > .86 ? vec3(.35,.75,1.) : k > .72 ? vec3(1.,.3,.2) : mix(vec3(1.,.6,.28), vec3(1.,.85,.62), fract(k*7.));
    return w*step(.4,k);
  }`;
// Where every building stands: one dot of a tiny picture for each block, holding its shift, half width, half depth and seed
export function streetPlan(boxes, cell, rows, from) {
  const COLS = 17, data = new Float32Array(COLS * rows * 4);
  for (const b of boxes) {
    const gx = Math.round(b.x / cell), gz = Math.round(b.z / cell) - from, i = ((gz * COLS) + gx + 8) * 4;
    if (b.y || b.plain || !gx || Math.abs(gx) > 8 || gz < 0 || gz >= rows || data[i + 1] >= b.w / 2) continue; // the widest one is the one that meets the ground
    data.set([b.x - gx * cell, b.w / 2, b.d / 2, b.seed], i);
  }
  const t = new THREE.DataTexture(data, COLS, rows, THREE.RGBAFormat, THREE.FloatType);
  t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return { map: t, grid: new THREE.Vector3(cell, rows, from) };
}

export function createCity(low, env) {
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 900);
  const u = { uTime: { value: 0 }, uFlash: { value: 0 }, uBolt: { value: new THREE.Vector3(0, 0.3, 1) }, uClear: { value: 0 }, uCell: { value: 1 }, uSeat: { value: 0 }, uLand: { value: 1 }, uFogLow: { value: new THREE.Vector3() }, uFogTop: { value: new THREE.Vector3() } };
  for (const k of ['HazeA', 'HazeB', 'HazeC', 'Low', 'High', 'CloudA', 'CloudB', 'Bounce']) u['u' + k] = { value: new THREE.Vector3().fromArray(AIR.night[k[0].toLowerCase() + k.slice(1)]) };

  lightUniforms(u);

  // Sky
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(700, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: u,
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
        varying vec3 vP; uniform float uTime, uFlash, uClear, uCell, uSeat; uniform vec3 uBolt, uLow, uHigh, uCloudA, uCloudB;
        ${FOG}
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          float open_ = smoothstep(.13,.5,vP.y); vec3 veil = fogAt(vP.y); // fog up to there: no cloud to work out behind it
          float moon = uClear > .5 ? dot(vP,normalize(vec3(.035,.25,1.))) : 0.;
          if(open_ <= 0. && moon < .9){ gl_FragColor = vec4(veil,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            return; }
          vec2 q = vP.xz/(abs(vP.y)+.18)*1.6 + uTime*.015;
          // Low storm cloud, folded over itself so it boils instead of sliding
          vec2 fold = vec2(n(q*.8+uTime*.02), n(q*.8+7.-uTime*.017));
          vec2 k = q+fold*1.7;
          float c = n(k)*.46 + n(k*2.1+fold)*.27 + n(k*4.3)*.15 + n(k*9.)*.08 + n(k*18.)*.04;
          vec3 col = mix(uLow, uHigh, smoothstep(-.02,.5,vP.y));
          col += mix(uCloudA, uCloudB, smoothstep(-.05,.35,vP.y))*smoothstep(.35+.3*uClear,.85+.2*uClear,c);
          if(uClear > .5){
            // Stars, and a moon at the end of the avenue
            vec3 g = vP*150., cell = floor(g); float s = fract(sin(dot(cell,vec3(127.1,311.7,74.7)))*43758.5453);
            col += vec3(.75,.85,1.)*step(.9965,s)*smoothstep(.5,.1,length(fract(g)-.5))*(.6+.4*sin(uTime*2.+s*900.))*smoothstep(.05,.3,vP.y)*smoothstep(.75,.4,c);
            float m = dot(vP,normalize(vec3(.035,.25,1.)));
            col += vec3(.95,.93,.85)*smoothstep(.99885,.99905,m)*(.75+.25*n(vP.xy*60.))+vec3(.1,.13,.18)*pow(max(m,0.),160.);
          }
          // The supercell: one huge turning column at the end of the avenue, banded like stacked plates, spreading into an anvil
          float az = mod(atan(vP.x,vP.z)-uSeat+9.42478,6.28318)-3.14159, up = vP.y, body = 0.;
          if(uCell > 0. && abs(az) < 1.7 && up > .01 && up < .95){
            float wide = .3+1.25*smoothstep(.2,.66,up)+.16*smoothstep(.17,.05,up), a = az/wide;
            float edge = abs(a)+.24*(n(vec2(az*7.,up*16.-uTime*.03))-.5)+.1*(n(vec2(az*19.,up*40.))-.5);
            body = smoothstep(1.,.74,edge)*smoothstep(.03,.12,up)*smoothstep(.95,.6,up)*uCell;
            if(body > 0.){
              float phi = asin(clamp(a,-.97,.97))+uTime*.045, round_ = sqrt(max(1.-a*a,0.));
              float tilt = up+.035*sin(phi*1.+.6), band = n(vec2(phi*1.6,tilt*34.))*.5+n(vec2(phi*4.+9.,tilt*70.))*.27+n(vec2(phi*11.,tilt*46.+4.))*.23;
              band = smoothstep(.22,.8,band);
              vec3 cell = (uLow*.5+uCloudB*1.1)*(.16+1.15*band)*(.3+.7*round_);
              cell += uCloudA*1.5*band*exp(-up*6.); // the city lights its underside
              // It never stops flickering inside
              float spark = n(vec2(uTime*2.7,3.)); spark *= spark; spark *= spark;
              vec2 seat = vec2((n(vec2(floor(uTime*1.4),5.))-.5)*1.2, .2+.35*n(vec2(floor(uTime*1.4),11.)));
              cell += vec3(.3,.36,.7)*spark*1.3*exp(-dot(vec2(a,up)-seat,vec2(a,up)-seat)*16.)*(.3+band);
              col = mix(col, cell, body*.94);
              c = mix(c, .25+.6*band, body);
            }
          }
          // Lightning lives inside the cloud: brightest at the strike, spilling outward
          float toward = max(0.,dot(vP,uBolt));
          float inside = pow(toward,18.)*1.5+pow(toward,3.)*.35+.07;
          col += uFlash*inside*mix(vec3(.2,.27,.5), vec3(.85,.93,1.1), smoothstep(.3,.75,c))*smoothstep(.12,.7,c);
          col = mix(veil, col, max(open_, .85*smoothstep(.985,1.,moon)));
          gl_FragColor = vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  sky.renderOrder = 10; // drawn last, so hidden sky costs nothing
  scene.add(sky);

  // Buildings: one instanced draw call, windows drawn in the shader
  const rnd = seeded(11), high = seeded(67);
  const boxes = [{ x: 0, z: -15.5, w: 22, d: 30, h: TOP - 1 }]; // the hero's own building
  const reach = low ? 5 : 8;
  for (let gx = -reach; gx <= reach; gx++) {
    for (let gz = -3; gz <= (low ? 12 : 17); gz++) {
      if (gx === 0) continue; // the avenue
      const w = 17 + rnd() * 8, d = 18 + rnd() * 8;
      let h = 34 + rnd() * 62 + Math.min(Math.abs(gx), 5) * 6;
      if (rnd() > 0.86) h += 60;
      // Towers on the avenue are tall enough to swing from
      if (Math.abs(gx) === 1 && gz > 1) h = Math.max(h, 102 + high() ** 1.5 * 44);
      else if (Math.abs(gx) > 1) h *= 0.72 + high() * 0.7; // no two roofs in a row at one height
      boxes.push({ x: gx * 29 + (rnd() - 0.5) * 2, z: gz * 29, w, d, h });
      if (h > 80) boxes.push({ x: gx * 29, z: gz * 29, w: w * 0.6, d: d * 0.6, h: h + 9 + rnd() * 12 });
    }
  }
  boxes.push({ x: 0, z: 540, w: 44, d: 30, h: 186, dome: true }); // tower closing the avenue
  // Nearest first, so the graphics chip can skip whatever is hidden behind
  boxes.sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z));
  if (low) {
    const more = seeded(23);
    for (let gz = 13; gz <= 17; gz++) for (let gx = -3; gx <= 3; gx++) if (gx) boxes.push({ x: gx * 29, z: gz * 29, w: 17 + more() * 8, d: 18 + more() * 8, h: Math.abs(gx) === 1 ? 102 + more() * 24 : 50 + more() * 75 });
  }
  // Rooftop clutter, cornices and setbacks. A seed of -1 means "no windows".
  const towers = boxes.length;
  const walls = boxes.filter((b) => b.w >= 17 && Math.abs(b.x) > 20 && Math.abs(b.x) < 35)
    .map((b) => ({ side: Math.sign(b.x), face: b.x - Math.sign(b.x) * b.w / 2, z: b.z, d: b.d, h: b.h }));
  for (const b of boxes.slice(1, low ? 150 : 300)) {
    boxes.push({ x: b.x, z: b.z, w: b.w + 1, d: b.d + 1, h: 1.1, y: b.h - 0.4, plain: true });
    if (b.w < 14) continue;
    boxes.push({ x: b.x, z: b.z, w: b.w + 0.7, d: b.d + 0.7, h: 0.6, y: 9 + rnd() * 5, plain: true });
    const bare = b.w < 15.5; // a crown, which carries a roof of its own
    for (let i = 0; i < 3; i++) {
      const w = 1.5 + rnd() * 3.5, thing = { x: b.x + (rnd() - 0.5) * b.w * 0.7, z: b.z + (rnd() - 0.5) * b.d * 0.7, w, d: 1.5 + rnd() * 3, h: 1.2 + rnd() * 2.6, y: b.h + 0.7, plain: true };
      if (!bare) boxes.push(thing);
    }
    if (rnd() > 0.55 && !bare) boxes.push({ x: b.x + b.w * 0.2, z: b.z, w: 0.18, d: 0.18, h: 7 + rnd() * 9, y: b.h, plain: true });
  }
  const caps = topOff(boxes, seeded(77));
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const cityMat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: `
      varying vec3 vL, vN, vW; flat varying float vS; attribute float seed; uniform float uLand;
      void main(){
        vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = (position+.5)*s; vN = normal; vS = seed;
        vec4 w = modelMatrix*instanceMatrix*vec4(position,1.); vW = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
        // A block wholly inside the fog is not drawn at all
        vec3 mid = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        if(length(max(abs(cameraPosition-mid)-s*.5,0.)) > ${END.toFixed(1)} && !(uLand > .5 && mid.z > 515.)) gl_Position = vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      varying vec3 vL, vN, vW; flat varying float vS; uniform float uTime, uFlash; uniform vec3 uBounce;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      ${FOG}
      ${LIT}
      ${SHOP}
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      #ifndef LIGHT
      // How far each spot of a wall stands out, in hand widths: the grain, then the joints, bolt holes, bricks or blocks it is made of
      float relief(vec2 p, float type, float mid, float fine){
        float g = n(p*8.)*.5*mid; if(fine > 0.) g += n(p*23.)*.3*fine;
        if(type < .5){
          vec2 s = vec2(1.7,1.7), k = p/s, e = abs(fract(k)-.5)*s;
          g -= mid*1.1*max(smoothstep(.825,.843,e.x),smoothstep(.825,.843,e.y));
          g -= fine*1.6*smoothstep(.045,.03,length(e-vec2(.5,.5)));
          g -= mid*.9*smoothstep(.70,.735,n(p*.55)*.8+n(p*3.1)*.2); // plaster that has come away
        } else {
          vec2 k = type < 1.5 ? vec2(p.x/.62+.5*step(.5,fract(p.y/.62)),p.y/.31) : vec2(p.x/1.5+.5*step(.5,fract(p.y/1.5)),p.y/.75), s = type < 1.5 ? vec2(.62,.31) : vec2(1.5,.75), e = (.5-abs(fract(k)-.5))*s;
          g += mid*(1.3*smoothstep(.008,.035,min(e.x,e.y))+.5*h(floor(k)+3.));
        }
        return g;
      }
      #endif
      void main(){
        // All but lost in the fog: only its colour is left to paint
        float gone = distance(cameraPosition,vW);
        if(gone > 225. && !(uLand > .5 && vW.z > 515.)){
          gl_FragColor = vec4(fogAt((vW.y-cameraPosition.y)/gone),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
        vec3 V = normalize(cameraPosition-vW);
        float street = exp(-max(vW.y,0.)/26.);
        // Teal sky light from above, warm bounce from the street below
        vec3 light = uBounce*(.55+.45*vN.y+.3*vN.x) + vec3(.13,.055,.02)*street;
        // Moonlight over the roofs, and lightning, both stopped by whatever stands in the way
        float sun = sunAt(vW,vN);
        vec3 neon = neonOn(vW,vN);
        light += uSunInk*max(dot(vN,uSunDir),0.)*sun+neon;
        light += uFlash*(vec3(.035,.045,.06)+vec3(.42,.52,.68)*max(0.,dot(vN,uStrikeDir)*.8+.2)*strikeOn(vW,vN));
        vec2 p = abs(vN.y)>.5 ? vL.xz : vec2(abs(vN.x)>.5 ? vL.z : vL.x, vL.y);
        float px = length(fwidth(p));
        float close = 1.-smoothstep(.05,.4,px);
        #ifdef LIGHT
        float hand = 1.-smoothstep(.02,.06,px);
        #else
        float hand = 1.-smoothstep(.035,.12,px); // near enough for sills, frames and pipes
        #endif
        #ifdef LIGHT
        float stain = .92;
        #else
        float stain = .72+.4*n(p*vec2(.5,.09)+vS*30.) + (close > 0. ? (n(p*5.)-.5)*.3*close : 0.);
        #endif
        vec3 tint = mix(vec3(1.,.93,.86), vec3(.8,.96,1.05), fract(vS*5.3));
        // Five kinds of building: plain, glass, stone with tall slots, long bands of window, and brick
        float kind = fract(vS*23.); bool glassy = vS>=0. && kind>.32 && kind<=.5, deco = kind>.5 && kind<=.7, band = kind>.7 && kind<=.84, brick = vS>=0. && kind>.84;
        if(glassy) tint *= vec3(.62,.8,.92);
        if(brick){
          tint *= vec3(1.36,.8,.64);
          if(close>0.){ vec2 k = vec2(p.x/.62+.5*step(.5,fract(p.y/.62)),p.y/.31); vec2 e = abs(fract(k)-.5); tint *= 1.+close*(.3*(h(floor(k))-.5)-.35*smoothstep(.42,.5,max(e.x,e.y))); }
        }
        if(deco || (vS<-4.5 && vS>-6.5)){
          // Limestone: pale blocks laid in courses, each a little different, darker where rain has run off the ledges
          tint = vec3(1.62,1.46,1.2);
          if(close>0.){
            vec2 k = vec2(p.x/1.5+.5*step(.5,fract(p.y/1.5)),p.y/.75), e = abs(fract(k)-.5), t = fwidth(k);
            tint *= 1.+close*(.16*(h(floor(k))-.5)-.38*max(smoothstep(.485-t.x,.495,e.x),smoothstep(.47-t.y,.49,e.y)));
          }
        }
        if(vS<-7.5){
          // Copper gone green: raised seams from eave to point, sheets lapped every few metres, streaks where rain runs
          float seam = abs(fract(p.x/.95)-.5), lap = fract(p.y/2.6), a = max(length(fwidth(p)),.02);
          tint = mix(vec3(.5,.98,.84),vec3(.95,.62,.42),smoothstep(.45,.85,n(vec2(p.x*1.1,p.y*.16)+3.)))*(.8+.35*h(vec2(floor(p.x/.95),floor(p.y/2.6))));
          tint *= .42;
          tint *= 1.+(1.-smoothstep(.1,.6,a))*(.55*smoothstep(.41,.46,seam)-.6*smoothstep(.36,.4,seam)*smoothstep(.42,.4,seam)-.35*smoothstep(.05,.0,lap));
        } else if(vS<-6.5) tint = vec3(1.5,.92,.55)*(.72+.5*h(vec2(floor(p.x*3.2),3.))); // staves of old wood
        #ifndef LIGHT
        float mid = vS<-1.5 && vS>-4.5 || vS<-5.5 ? 0. : 1.-smoothstep(.022,.06,px), fine = 1.-smoothstep(.007,.02,px);
        if(mid > 0. && !glassy){
          float type = brick ? 1. : deco || vS<-4.5 ? 2. : 0.;
          // Lit from above and one side: whatever leans that way is brighter, whatever leans away is in shade
          vec2 up = vec2(.55,.83)*max(px*1.3,.011);
          float lean = relief(p,type,mid,fine)-relief(p+up,type,mid,fine);
          stain *= clamp(1.+lean*.95,.35,1.9)*(1.+.4*mid*(type < 1.5 ? 1. : 0.)); // and near enough to read, even in the shade
          if(type < .5){
            float bare = smoothstep(.70,.735,n(p*.55)*.8+n(p*3.1)*.2)*mid;
            vec2 k = vec2(p.x/.5+.5*step(.5,fract(p.y/.5)),p.y/.25), e = abs(fract(k)-.5);
            tint = mix(tint, vec3(1.05,.66,.52)*(1.+.3*(h(floor(k))-.5))*(1.-.45*max(smoothstep(.44,.48,e.x),smoothstep(.4,.46,e.y))), bare*.85);
            tint *= .93+.14*h(floor(p/1.7)+vS*7.); // no two panels were cast on the same day
          }
          // Hairline cracks, wandering up from the joints
          float w = abs(n(p*.9+vS*50.+.25*n(p*5.))-.5), on = smoothstep(.55,.7,n(p*.23+vS*11.));
          tint *= 1.-.55*mid*on*smoothstep(.011+px*.6,.003,w);
        }
        #endif
        vec3 c = light*stain*tint;
        // Stone and brick are rough, but rain runs down them in smoother streaks
        float rough = vS<0. ? .62 : brick ? .78 : deco ? .5 : .56;
        #ifndef LIGHT
        if(sun*close > 0.){
          rough -= uWet*.24*smoothstep(.5,.8,n(vec2(p.x*1.3+vS*9.,p.y*.05)));
          c += uSunInk*sun*shine(vN,V,uSunDir,rough)*.5*close;
        }
        #endif
        if(vS<-8.5){
          // The great dome: lamps behind its columns, washing up between the ribs
          float turn = atan(vN.z,vN.x)*3.8197, lane = abs(fract(turn)-.5);
          c = c*1.3+vec3(1.5,.82,.32)*(.1+.95*exp(-vL.y*.13))*(.35+.65*smoothstep(.46,.3,lane))*step(abs(vN.y),.98);
        } else if(vS<-5.5 && vS>-6.5){
          // Zigzags of light climbing the spire
          float z = fract(vL.y/3.4), w = 1.-2.*abs(fract(p.x/2.2)-.5), a = max(length(fwidth(p))*.7,.03);
          float tri = smoothstep(z-a,z+a,w*.95)*smoothstep(.02,.1,z);
          { float side = .45+.55*abs(vN.z+.35*vN.x); c = c*.9+vec3(1.05,.56,.2)*(tri*.5+.045)*side*step(abs(vN.y),.6)*(.6+.4*exp(-fract(vL.y/6.8)*2.)); }
        } else if(vS<-4.5) c *= 1.05;
        else if(vS<-3.5){
          // Helipad: a painted ring and a letter, with lamps around the rim
          if(vN.y>.5){
            vec2 m = vL.xz-6.5; float r = length(m), a = max(px,.02);
            float ink = smoothstep(.22+a,.22-a,abs(r-4.7));
            ink = max(ink, smoothstep(.32+a,.32-a,abs(abs(m.x)-1.35))*step(abs(m.y),2.3));
            ink = max(ink, smoothstep(.3+a,.3-a,abs(m.y))*step(abs(m.x),1.5));
            c = mix(c*.6, (light+.05)*vec3(3.4,3.1,2.4), ink);
            float turn = fract(atan(m.y,m.x)*16./6.28318);
            c += vec3(.25,1.9,.75)*smoothstep(.28,.05,length(vec2((turn-.5)*2.4,r-6.1)))*(.7+.3*sin(uTime*3.));
          } else c *= .7;
        }
        else if(vS<-2.5) c = vec3(2.6,.16,.08)*(.25+.75*smoothstep(.2,.9,sin(uTime*2.2+vW.x*.31+vW.z*.17)));
        else if(vS<-1.5) c += vec3(.62,.33,.12)*(.16+.6*exp(-vL.y*.3))*(1.-.85*step(.8,vN.y))*(.35+.65*smoothstep(.12,.3,abs(fract(p.x/1.3)-.5))); // lamps along the foot of the crown, between its ribs
        if(vS>=0. && abs(vN.y)<.5 && vW.y<5.){
          // The ground floor: shop windows under a canopy, on a dark stone foot
          float f = fract(p.x/5.5)*5.5, a = max(fwidth(p.x),.02), b = max(fwidth(p.y),.02);
          float win = smoothstep(.35-a,.35+a,f)*smoothstep(5.15+a,5.15-a,f)*smoothstep(.55-b,.55+b,p.y)*smoothstep(3.5+b,3.5-b,p.y);
          vec3 w = shop(p.x,vS);
          float bars = 1.-.7*close*smoothstep(.07,.03,abs(abs(f-2.75)-.8));
          c *= .5+.5*smoothstep(0.,1.4,p.y);
          c = mix(c, (w*(.5+.4*smoothstep(.4,3.4,p.y))+vec3(.012,.02,.024))*bars, win);
          c += w*.5*smoothstep(3.75-b,3.75+b,p.y)*smoothstep(4.35+b,4.35-b,p.y)*smoothstep(.7,1.,f)*smoothstep(4.8,4.5,f); // the sign above
          c *= 1.-.6*smoothstep(4.6-b,4.6+b,p.y);
        } else if(vS>=0. && abs(vN.y)<.5){
          vec2 cell = vec2(mix(1.7,2.7,fract(vS*7.)), 3.4);
          if(glassy) cell.x = 1.55;
          vec2 g = p/cell, id = floor(g), f = fract(g), aa = fwidth(g);
          vec2 lo = vec2(.15,.22), hi = vec2(.85,.8);
          if(glassy){ lo = vec2(.035,.05); hi = vec2(.965,.9); }
          else if(deco){ lo = vec2(.29,.14); hi = vec2(.71,.9); }
          else if(band){ lo = vec2(-.2,.36); hi = vec2(1.2,.82); }
          else if(brick){ lo = vec2(.27,.2); hi = vec2(.73,.72); }
          vec2 e = smoothstep(lo-aa,lo+aa,f)*(1.-smoothstep(hi-aa,hi+aa,f));
          float mask = mix(e.x*e.y, min((min(hi.x,1.)-max(lo.x,0.))*(hi.y-lo.y),.5), clamp(max(aa.x,aa.y)*1.4-.3,0.,1.));
          // Piers between windows, a lip above each and a shadow line under the slab
          float pier = smoothstep(.12,.03,min(f.x,1.-f.x)), lip = smoothstep(.06,.0,abs(f.y-.84));
          if(glassy) c *= .8+.5*close*pier;
          else if(deco) c *= mix(.62,1.4,smoothstep(.3-aa.x,.22,min(f.x,1.-f.x))*(1.-clamp(aa.x*1.5-.2,0.,1.))); // stone ribs that run the full height
          else if(band) c *= 1.+close*lip*.9;
          else {
            // Flat piers that stand proud of the wall, and a moulding at every floor with its own shadow
            float ax_ = min(f.x,1.-f.x), rib = smoothstep(.095+aa.x,.095,ax_), run = smoothstep(.028+aa.y,.028,abs(f.y-.9));
            c *= 1.+close*(rib*.2-.35*smoothstep(.095,.1,ax_)*smoothstep(.125+aa.x,.1,ax_)+run*.55*(.6+.8*smoothstep(.875,.92,f.y))-.5*smoothstep(.835-aa.y,.868,f.y)*smoothstep(.872+aa.y,.87,f.y));
          }
          vec2 room_ = (hi-lo)*cell, q = (f-lo)/(hi-lo); vec3 wall = c, V_ = abs(vN.x)>.5 ? vec3(V.z,V.y,abs(V.x)) : vec3(V.x,V.y,abs(V.z));
          float reveal = 0.;
          if(hand > 0. && !glassy){
            // Rain leaves dark streaks under both ends of a sill
            float under = smoothstep(lo.y+aa.y,lo.y-aa.y,f.y)*e.x;
            #ifndef LIGHT
            c *= 1.-hand*.42*under*smoothstep(.35,.8,n(vec2(p.x*7.,p.y*.5+vS*9.))+.35*smoothstep(.25,.0,min(q.x,1.-q.x)));
            #endif
            // The sill itself: a stone lip that catches the light and throws a shadow
            float drop = (lo.y-f.y)*cell.y, wideOf = band ? 1. : smoothstep(-.06,-.02,q.x)*smoothstep(1.06,1.02,q.x);
            c = mix(c, light*1.5*mix(vec3(1.),tint,.5), hand*wideOf*smoothstep(-.005,.005+aa.y,drop)*smoothstep(.13+aa.y,.13,drop));
            c *= 1.-.55*hand*wideOf*smoothstep(.12,.14,drop)*smoothstep(.34,.14,drop);
            // The glass sits a hand's length back in the wall, so its edges show on the side he sees it from
            vec2 past = q-V_.xy/max(V_.z,.22)*.2/room_, o = max(-past,past-1.); if(band) o.x = -1.;
            reveal = hand*max(smoothstep(0.,.004+fwidth(q.x)*.7,o.x),smoothstep(0.,.004+fwidth(q.y)*.7,o.y));
            wall = wall*(o.y > o.x ? (past.y < 0. ? 1.25 : .3) : .55);
            q = mix(q,clamp(past,0.,1.),hand);
          }
          #ifndef LIGHT
          // A drain pipe down some of the joints, clipped to the wall at every floor
          if(hand > 0. && (brick || kind <= .32)){
            float k = floor(g.x+.5), dx = (g.x-k)*cell.x, a = max(aa.x*cell.x,.004);
            if(mod(k+floor(vS*70.),6.) < .5){
              float on = smoothstep(.085+a,.085,abs(dx))*hand, clip = smoothstep(.03,.02,abs(f.y-.5)-.0);
              c *= 1.-.45*hand*smoothstep(.26,.08,abs(dx-.07));
              c = mix(c, light*vec3(.5,.55,.58)*(.45+1.1*sqrt(max(1.-dx*dx/.0075,0.))*smoothstep(-.09,.05,-dx+.02))*(1.+.5*clip), on);
            }
          }
          #endif
          float r = h(id+vS*91.);
          // Lights go on by the room and by the floor: two or three windows side by side, whole storeys asleep, one house livelier than the next
          bool office = glassy || band; float floor_ = h(vec2(id.y,vS*37.)), alive = .55+.9*fract(vS*61.);
          float flat_ = h(vec2(floor((id.x+floor(floor_*9.))/(office ? 5. : 2.)),id.y*1.7+vS*53.));
          float dens = (office ? step(.62,floor_)*.55 : step(.3,floor_)*.24)*alive;
          #ifdef LIGHT
          dens *= .6; // half as many people still up
          #endif
          float lit = step(1.-dens,flat_)*step(.16,r);
          // A little room behind the glass: ceiling light, blinds, someone's furniture
          vec3 glow = vec3(0.);
          if(lit*mask > 0.){ // only where a lit window can be seen
            vec3 w = mix(vec3(1.,.66,.36), vec3(1.,.86,.66), h(id*1.7+vS));
            if(h(id+9.1) > .78) w = vec3(.5,.82,.9);
            vec3 inside = vec3(.62);
            #ifdef LIGHT
            inside = vec3(1.)*mix(.62, .34+.5*q.y*q.y+.12*q.y, close); // just the ceiling light
            #else
            if(close > 0.){
              // A real room: the line of sight carries on through the glass until it meets a wall, the floor or the ceiling
              vec3 T = abs(vN.x)>.5 ? vec3(V.z,V.y,abs(V.x)) : vec3(V.x,V.y,abs(V.z));
              vec3 d = vec3(-T.xy/((hi-lo)*cell), max(T.z,.04)/4.2);
              vec2 R0 = vec2(-.3,-.45), R1 = vec2(1.3,1.16), tw = (mix(R0,R1,step(0.,d.xy))-q)/(d.xy+sign(d.xy)*1e-4+1e-6);
              float tz = 1./d.z, tm = min(min(tw.x,tw.y),tz), k1 = h(id*2.3+vS), k2 = h(id+31.+vS);
              vec3 at = vec3(q,0.)+d*tm; vec2 b = (at.xy-R0)/(R1-R0);
              vec3 paint = k1 < .4 ? vec3(1.,.86,.7) : k1 < .6 ? vec3(.62,.85,.8) : k1 < .8 ? vec3(1.,.62,.5) : vec3(.78,.8,1.);
              float lampAt = length(vec2(b.x-.5,(at.z-.5)*1.2)); vec3 s3;
              if(tm == tz){ // the far wall, with a picture or a doorway on it
                s3 = paint*(.42+.5*b.y);
                vec2 pic = abs(b-vec2(.3+.4*k2,.6))-vec2(.13,.1); float in_ = max(pic.x,pic.y);
                s3 = in_ < 0. ? (in_ < -.02 ? mix(vec3(.2,.3,.36),vec3(.75,.4,.2),h(floor(b*14.)+id)) : vec3(.1)) : s3;
                if(k1 > .55 && abs(b.x-.85+.7*step(.5,k2)) < .1 && b.y < .72) s3 = vec3(.16,.1,.07);
              } else if(tm == tw.x) s3 = paint*(.3+.42*b.y)*(1.-.35*at.z); // side walls
              else if(d.y > 0.) s3 = vec3(.8)+1.6*smoothstep(.2,.1,lampAt); // the lamp overhead
              else s3 = vec3(.42,.25,.14)*(.75+.25*step(.5,fract(at.x*6.)));
              // Someone's things halfway in: a sofa or a table, a plant, now and then a person
              vec2 m = q+d.xy*(.55/d.z); m = (m-R0)/(R1-R0);
              if(.55 < tm*d.z){
                float thing = step(m.y,.2+.1*step(abs(m.x-.5),.27*step(.4,k2)+.1))*step(abs(m.x-.5),.38);
                vec2 w2 = (m-vec2(.18+.6*k2,.42))*vec2(2.1,1.);
                float who = step(.72,k1)*max(step(length(w2-vec2(0.,.2+.004*sin(uTime+k2*9.))),.065),step(length(w2*vec2(1.,.5)),.115)*step(w2.y,.12));
                s3 = mix(s3, vec3(.13,.1,.09)*(1.+k1), max(thing,who));
              }
              vec3 full = s3*(.8-.3*at.z);
              full *= 1.-.8*step(1.-h(id+6.)*.55,q.y)*(.8+.2*sin(q.y*90.)); // the blind
              full *= 1.-.55*smoothstep(.16,.13,min(q.x,1.-q.x)+.02*sin(q.y*3.+k1*6.))*step(.5,k2); // curtains
              inside = mix(inside, full, close);
            }
            #endif
            // Distant windows burn hotter, so they open into discs of light when out of focus
            glow = w*(.2+.8*h(id+4.))*.95*inside*(1.+1.3*smoothstep(35.,190.,distance(cameraPosition,vW)));
          }
          // Too small to draw one by one, they melt into the glow of the whole floor instead of flickering
          float melt = smoothstep(.4,1.1,max(aa.x,aa.y));
          if(melt > 0.) glow = mix(glow, vec3(.8,.6,.42)*dens*.62, melt);
          vec3 glass = vec3(.008,.02,.026)+street*vec3(.05,.022,.01)+neon*.12;
          #ifndef LIGHT
          if(lit < .5 && hand > 0. && !glassy && h(id+77.+vS) > .4){
            // Nobody up, but the curtains or the blind still show through the glass
            float k = h(id+13.+vS), x = min(q.x,1.-q.x);
            float cloth = k < .35 ? smoothstep(.0,.02,q.y-.25-.5*k) : 1.-smoothstep(.1+.5*k-.01,.1+.5*k+.01,x+.012*sin(q.y*5.+k*30.));
            float fold = k < .35 ? .8+.2*sin(q.y*room_.y*44.) : .68+.32*sin(q.x*room_.x*30.+sin(q.y*3.)*.6);
            glass += light*mix(vec3(.62,.56,.46),vec3(.42,.5,.56),h(id+41.))*mix(.75,fold,1.-smoothstep(.02,.06,px))*cloth*hand*.55;
          }
          #endif
          float far = distance(cameraPosition,vW), traced = 0.;
          #ifndef LIGHT
          traced = smoothstep(115.,80.,far);
          if(mask*traced > .01){
            // Each pane hangs a hair out of true, so the street breaks up from one to the next
            float facing = abs(dot(V,vN)), base = glassy ? .2 : band ? .15 : .09;
            vec2 lean = (vec2(h(id+5.3),h(id*1.3+8.1))-.5)*.05*(1.-smoothstep(.25,1.,max(aa.x,aa.y)));
            vec3 m = normalize(vN+(abs(vN.x)>.5 ? vec3(0.,lean.y,lean.x) : vec3(lean.x,lean.y,0.))), r = reflect(-V,m);
            float F = fresnel(base,facing), side_ = step(.5,abs(vN.x));
            glass += mirror(vW,r,37./max(abs(dot(r,vN)),.03),side_,px/far,far)*F*traced;
            glow *= 1.-F*traced;
            // The frame throws a shadow on the top and one side of the pane
            glass *= mix(1.,smoothstep(0.,.1,1.-q.y)*smoothstep(-.02,.09,q.x),close*.7);
            glass += uSunInk*sun*min(shine(m,V,uSunDir,.2),6.)*.25*traced;
          }
          #endif
          if(traced < 1.) glass += pow(1.-min(abs(dot(V,vN)),1.),4.)*vec3(.05,.12,.14)*(1.-traced); // far off, a plain sheen will do
          float mull = 1.-(glassy ? 0. : .75)*close*smoothstep(.022+aa.x*.7,max(.022-aa.x*.7,0.),abs(q.x-.5))*min(1.,.045/max(aa.x,.001)); // fades when finer than the screen can draw
          vec3 pane = (glow+glass)*mull;
          if(hand > 0. && !glassy){
            // Painted frame round the glass, and a rail across it
            vec2 rim = min(q,1.-q)*room_; if(band) rim.x = min(abs(q.x*1.4-.2-.5),.5)*room_.x; float a = max(px*.8,.004);
            float frame = max(smoothstep(.065+a,.065,min(rim.x,rim.y)), band ? 0. : smoothstep(.03+a,.03,abs(q.y-.62)*room_.y));
            pane = mix(pane, light*mix(vec3(.3,.33,.36),vec3(1.05,1.,.92),step(.5,fract(vS*31.))), frame*hand*.9);
            pane = mix(pane, wall, reveal);
          }
          c = mix(c, pane, mask);
        }
        float off = distance(cameraPosition,vW);
        c = haze(c, uLand > .5 && vW.z > 515. ? min(off,${(END * 0.66).toFixed(1)}) : off, vW.y, clamp((vW.y-cameraPosition.y)/off,-1.,1.)); // the domed tower always looms through
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const { vertexShader, fragmentShader } = cityMat;
  twin(cityMat, new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader, defines: { LIGHT: 1 } }));
  const city = new THREE.InstancedMesh(geo, cityMat, boxes.length);
  const m4 = new THREE.Matrix4();
  boxes.forEach((b, i) => {
    m4.makeScale(b.w, b.h, b.d).setPosition(b.x, (b.y || 0) + b.h / 2, b.z);
    city.setMatrixAt(i, m4);
  });
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(boxes.map((b) => mark(b, rnd))), 1));
  city.frustumCulled = false;
  city.add(...capMeshes(caps, cityMat));
  scene.add(city);
  const runway = createRunway(low, u, cityMat, FOG, streetPlan);
  scene.add(runway.group);
  const shade = createShade(low, u, city, { mesh: runway.block, length: runway.length });

  // Wet street: kerbs, pavements that meet every wall, and traffic smeared into reflections
  const plan = streetPlan(boxes, 29, 21, -3);
  u.uPlan = { value: plan.map };
  u.uGrid = { value: plan.grid };
  const street = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 1200),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `
        varying vec3 vW; uniform float uTime, uFlash; uniform sampler2D uPlan; uniform vec3 uGrid;
        ${FOG}
        ${LIT}
        ${SHOP}
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(sh(i),sh(i+vec2(1,0)),f.x), mix(sh(i+vec2(0,1)),sh(i+vec2(1,1)),f.x), f.y); }
        ${CAR}
        #ifndef LIGHT
        // Rings spreading from raindrops: one drop at a time in each square of a loose grid
        vec2 rings(vec2 p, float scale, float t){
          p *= scale; vec2 i = floor(p), s = vec2(0.);
          for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
            vec2 k = i+vec2(x,y); float turn = t*(.8+.5*lh(k))+lh(k+7.), n0 = floor(turn), age = turn-n0;
            vec2 d = p-k-.2-.6*vec2(lh(k+n0),lh(k*1.7+n0*3.)); float l = length(d), w = l-age*1.05;
            s += d/max(l,.001)*sin(w*30.)*smoothstep(.17,0.,abs(w))*(1.-age)*(1.-age);
          }
          return s;
        }
        #endif
        void main(){
        // All but lost in the fog: only its colour is left to paint
        float gone = distance(cameraPosition,vW);
        if(gone > 225.){
          gl_FragColor = vec4(fogAt((vW.y-cameraPosition.y)/gone),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          return;
        }
          float ax = abs(vW.x), side = sign(vW.x), px = max(length(fwidth(vW.xz)),.01), fine = 1.-smoothstep(.12,.7,px);
          #ifdef LIGHT
          float worn = .95;
          #else
          float worn = .7+.55*n(vW.xz*.35)*(.75+.5*n(vW.xz*2.1));
          #endif
          // Street lamps along both kerbs: round pools that spill over road and pavement alike
          float zl = (fract(vW.z/28.56)-.5)*28.56;
          vec3 lamp = vec3(.27,.13,.05)*(exp(-dot(vec2((ax-11.)/6.5,zl/6.5),vec2((ax-11.)/6.5,zl/6.5)))+.12);
          vec3 c, V = normalize(cameraPosition-vW), up = vec3(0.,1.,0.); float dry = 1.;
          if(ax<12.){
            c = vec3(.024,.021,.021)*worn+lamp*worn;
            // Lane lines, and a pair down the middle
            float lx = abs(fract(vW.x/3.+.5)-.5)*3., line = smoothstep(.09+px,.09,lx)*step(1.5,ax)*step(ax,10.5)*step(.55,fract(vW.z/7.));
            line = max(line, smoothstep(.07+px,.07,abs(ax-.22)));
            c += vec3(.1,.085,.06)*line*fine;
            c *= 1.-.55*smoothstep(11.2,12.,ax); // water in the gutter
            // Each car: a dark body with its lamps at one end, throwing light along the wet road
            float lane = floor(vW.x/3.), z = vW.z/16.+carFlow(lane,uTime), go = step(abs(lane+.5),3.);
            if(carOn(floor(z),lane)>.5){
              float f = fract(z)-.42, x = abs(fract(vW.x/3.)-.5)*3., m = (f+.14)*16.; // metres from the middle of the car
              float kind = carKind(floor(z),lane), bike = step(5.5,kind); vec2 size = carSize(kind);
              f -= (size.y-2.2)/16.; // where its light begins
              vec3 tail = vec3(1.9,.2,.07), head = vec3(1.5,1.2,.85), ink = side>0. ? tail : head;
              float in1 = smoothstep(px+.05,0.,max(x-size.x,abs(m)-size.y))*(1.-.65*bike), under = exp(-max(max(x-size.x+.02,abs(m)-size.y),0.)*2.2);
              c *= 1.-.7*under; dry = 1.-in1;
              float glass = smoothstep(px+.05,0.,max(x-.7,abs(abs(m+.15*side)-1.15)-.32))*step(kind,4.5);
              float drawn = smoothstep(120.,140.,abs(vW.z-cameraPosition.z)); // nearer than this a real car stands here, so only its shadow is painted
              vec3 body = carPaint(floor(z),lane)*(.6+3.*lamp.r)*drawn;
              c = mix(c, mix(body, vec3(.012,.016,.02)*(.3+.7*drawn), glass), in1);
              float beam = smoothstep(.75,.0,abs(x-.55*(1.-bike)))*smoothstep(.0,.03,f)*exp(-f*7.);
              c += ink*beam*go;
              float dots = smoothstep(.3+px*.5,.1,abs(x-(size.x-.3)*(1.-bike)));
              dots *= go*drawn;
              c += ink*1.3*dots*smoothstep(.22+px,.08,abs(m-size.y+.05));
              c += (side>0. ? head*.7 : tail*.6)*dots*smoothstep(.18+px,.06,abs(m+size.y-.05));
            }
            // and the headlamps of whatever is coming the other way, on the road before it
            float who = floor(z), next = carKind(who,lane), before = 4.48-fract(z)*16.-carSize(next).y; // metres to the nose of the next one
            if(before < 0.){ who++; next = carKind(who,lane); before = (who-z)*16.+4.48-carSize(next).y; }
            if(side>0. && go>.5 && before<9.) c += vec3(.5,.4,.27)*carOn(who,lane)*exp(-before*.42)*smoothstep(1.3,.2,abs(abs(fract(vW.x/3.)-.5)*3.-.5*step(next,5.5)));
          } else {
            // Pavement, right up to the wall of whichever building stands here
            vec2 cell = vec2(max(floor(ax/uGrid.x+.5),1.)*side, floor(vW.z/uGrid.x+.5));
            vec4 b = texture2D(uPlan, vec2((clamp(cell.x,-8.,8.)+8.5)/17., (cell.y-uGrid.z+.5)/uGrid.y));
            vec2 q = vW.xz-cell*uGrid.x-vec2(b.x,0.), e = abs(q)-b.yz;
            float d = max(max(e.x,e.y),0.), away = length(max(e,0.));
            float along = e.x>e.y ? q.y+b.z : q.x+b.y;
            vec2 slab = abs(fract(vW.xz/1.5)-.5)*1.5;
            float joint = smoothstep(.05+px,.05,.75-max(slab.x,slab.y))*fine;
            c = vec3(.062,.053,.047)*worn*(1.-.45*joint)*(.9+.2*sh(floor(vW.xz/1.5))*fine)+lamp*1.15*worn;
            c = mix(vec3(.12,.1,.085)+lamp, c, smoothstep(12.3,12.3+px+.05,ax)); // the kerb stone catches the light
            c *= mix(1., .32+.68*smoothstep(0.,3.6,away), step(.1,b.y)); // the wall keeps the sky off the ground beside it
            float mid = smoothstep(0.,.7,fract(along/5.5))*smoothstep(1.,.3,fract(along/5.5))*1.6;
            c += shop(along,b.w)*step(.1,b.y)*step(0.,max(e.x,e.y))*mid*exp(-d*.55)*.34*worn;
          }
          float sun = sunAt(vW,up), hit = strikeOn(vW,up);
          c += (uSunInk*sun*.09+uFlash*vec3(.05,.062,.08)*hit)*worn*dry;
          if(uWet*dry > 0.){
            // Water: a film over everything, gathering in the gutters, the wheel tracks and the low places
            float low_ = n(vW.xz*vec2(.17,.075)+3.)*.68+n(vW.xz*vec2(.55,.4)+11.)*.32;
            float pool = smoothstep(.465,.55,low_+.17*smoothstep(9.8,11.9,ax)*step(ax,12.)-.05*step(12.,ax)+.09*(uWet-1.))*dry;
            vec3 m = up; float far = distance(cameraPosition,vW);
            #ifndef LIGHT
            float near = 1.-smoothstep(.02,.09,px);
            m.xz += (vec2(n(vW.xz*1.9+uTime*.7),n(vW.xz*1.9+31.-uTime*.6))-.5)*mix(.16,.035,pool);
            if(near*pool > 0.) m.xz += rings(vW.xz,1.3,uTime)*.16*near*step(.4,uWet);
            m = normalize(m);
            #endif
            // Every lamp draws a long streak toward the eye
            vec3 L = normalize(vec3(side*11.-vW.x,7.9,-zl)); float ll = length(vec3(ax-11.,7.9,zl));
            #ifdef LIGHT
            float spot = shine(m,V,L,mix(.45,.36,pool)); // still water without ripples would show a hard-edged disc
            #else
            float spot = shine(m,V,L,mix(.42,.2,pool));
            #endif
            c += vec3(1.,.55,.24)*9.*spot/(9.+spot)*mix(.17,.5,pool)*uWet/(1.+ll*ll*.012)*smoothstep(14.28,8.,abs(zl)); // gone by the time the next lamp takes over
            #ifndef LIGHT
            if(pool > 0.){
              vec3 r = reflect(-V,m); r.y = abs(r.y);
              float F = fresnel(.13,max(dot(m,V),0.))*pool, t = (17.-ax*sign(r.x)*side)/max(abs(r.x),.03);
              float seen = smoothstep(150.,110.,far); // further off the fog has the last word
              c = mix(c*(1.-.35*pool), seen > 0. ? mix(fogAt(-.1),mirror(vW,r,t,1.,max(px/far,.011),far)*1.35,seen) : fogAt(-.1), min(F*1.7,.9));
            }
            #endif
          }
          gl_FragColor = vec4(haze(c, distance(cameraPosition,vW), 0.),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  const road = street.material;
  twin(road, new THREE.ShaderMaterial({ uniforms: u, vertexShader: road.vertexShader, fragmentShader: road.fragmentShader, defines: { LIGHT: 1 } }));
  street.rotation.x = -Math.PI / 2;
  street.position.z = 250;
  scene.add(street);
  const cars = createCars(low, u, FOG);
  for (const [full, light] of cars.kinds) twin(full, light);
  scene.add(cars.mesh);
  const lamps = createLamps(low, u, FOG), steam = createSteam(low, u, FOG);
  const people = createPeople(low, u, FOG), mirror = low ? null : createMirror(TOP);
  const beams = low ? null : createBeams(u, FOG), trails = createTrails();
  scene.add(lamps, steam, people.mesh, trails.mesh);
  if (beams) scene.add(beams);

  // Rooftop: parapet and a few silhouettes behind the hero
  const concrete = (light) => {
  const m = new THREE.MeshStandardMaterial({ color: '#2a2c2e', roughness: 1 });
  m.customProgramCacheKey = () => (light ? 'light concrete' : 'concrete');
  const wetTop = mirror && !light;
  m.onBeforeCompile = (s) => {
    if (wetTop) Object.assign(s.uniforms, mirror.uniforms, { uTime: u.uTime, uWet: u.uWet });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp;
      ${wetTop ? 'uniform sampler2D uMirror; uniform mat4 uMirrorTo; uniform float uMirrorOn, uTime, uWet;' : ''}
      float rh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
      float rn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(rh(i),rh(i+vec3(1,0,0)),f.x),mix(rh(i+vec3(0,1,0)),rh(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(rh(i+vec3(0,0,1)),rh(i+vec3(1,0,1)),f.x),mix(rh(i+vec3(0,1,1)),rh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Weathered concrete: stains, pitting, joints and rain pooling in the low spots
        float big = rn(vWp*1.3)*.6+rn(vWp*4.)*.4, fine = ${light ? '.5' : 'rn(vWp*38.)'};
        float wet = smoothstep(.42,.62,big);
        float joint = smoothstep(.014,.004,abs(fract(vWp.x/1.6)-.5)*1.6);
        diffuseColor.rgb *= (.55+.7*big)*(.85+.3*fine)*(1.-.45*wet)*(1.-.7*joint);
        float cb = ${light ? '' : '(fine*.5+rn(vWp*95.)*.35)*(1.-wet*.92)'}-joint*1.6;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.88,.5,wet);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hg = cb*.0035; vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
          vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
          normal = normalize(max(abs(det),1e-9)*normal-sign(det)*(dFdx(hg)*r1+dFdy(hg)*r2)); }`)
      .replace('#include <opaque_fragment>', `${wetTop ? `
        // Standing water on the ledge mirrors him and the sky, broken by the rain
        if(uMirrorOn > .5 && uWet > 0. && abs(vWp.y-${TOP.toFixed(1)}) < .01){
          vec2 bend = vec2(rn(vec3(vWp.xz*7.,uTime*1.3)),rn(vec3(vWp.zx*7.,9.-uTime*1.1)))-.5;
          vec2 cell = floor(vWp.xz*6.); float beat = uTime*1.4+rh(vec3(cell,2.)), n0 = floor(beat), age = beat-n0;
          vec2 off = vWp.xz*6.-cell-.3-.4*vec2(rh(vec3(cell,n0)),rh(vec3(cell,n0+5.))); float ring = length(off)-age*.3;
          bend = bend*.25+off/max(length(off),.01)*sin(ring*60.)*smoothstep(.09,0.,abs(ring))*(1.-age)*step(.4,uWet)*.5;
          vec4 at = uMirrorTo*vec4(vWp,1.);
          vec3 seen = min(texture2D(uMirror,at.xy/at.w+bend*.045).rgb,vec3(3.));
          float film = smoothstep(.36,.6,big)*uWet*(1.-.8*joint), graze = 1.-saturate(normalize(cameraPosition-vWp).y);
          outgoingLight = mix(outgoingLight, outgoingLight*.35+seen*(.3+.7*graze*graze), film*.8);
        }` : ''}
        #include <opaque_fragment>`);
  };
  return m;
  };
  const roofMat = twin(concrete(false), concrete(true));
  const add = (g, x, y, z) => {
    const m = new THREE.Mesh(g, roofMat);
    m.position.set(x, y, z);
    m.receiveShadow = !low;
    scene.add(m);
    return m;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const ledge = add(B(22.6, 1.3, 0.8), 0, TOP - 0.65, -0.2);
  add(B(0.7, 1, 30), -10.8, TOP - 0.5, -15);
  add(B(0.7, 1, 30), 10.8, TOP - 0.5, -15);
  add(B(3, 1.6, 2.4), 5, TOP - 0.2, -7);
  add(B(4, 3, 4), -5.5, TOP + 0.5, -13);
  add(new THREE.CylinderGeometry(1.5, 1.5, 2.8, 20), 6, TOP + 2.6, -14);
  add(new THREE.ConeGeometry(1.7, 1, 20), 6, TOP + 4.5, -14);
  for (const [x, z] of [[5, -13], [7, -13], [5, -15], [7, -15]]) add(B(0.14, 2.4, 0.14), x, TOP, z);
  add(new THREE.CylinderGeometry(0.03, 0.05, 7, 6), -8.6, TOP + 5, -12);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff3a20' }));
  beacon.position.set(-8.6, TOP + 8.5, -12);
  scene.add(beacon);

  const rain = createRain(low, u.uFlash);
  const bolts = createBolts(), chain = createChain(low);
  // The wall beside the avenue here, for the arcs to land on
  const wallAt = (side, z) => { const w = walls.reduce((p, q) => (q.side === side && Math.abs(q.z - z) < Math.abs(p.z - z) ? q : p), { z: 1e6, face: side * 18 }); return Math.abs(w.face); };
  scene.add(rain.group, bolts.mesh, chain.mesh);

  // Hero and light
  const hero = createHero({ shadows: !low, low });
  hero.setRim('#7fa3b4', 0.95);
  scene.add(hero.group);
  const casters = [];
  hero.group.traverse((o) => { if (o.castShadow) casters.push(o); });
  const ambient = new THREE.AmbientLight('#2f5058', 0.55);
  const key = new THREE.DirectionalLight('#cfe0e6', 2);
  // Warm city glow from below and behind separates the figure from the night
  const warm = new THREE.DirectionalLight('#ffa566', 1.25);
  if (!low) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -2.1, right: 2.1, top: 2.4, bottom: -1.8, near: 1, far: 22 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.012;
    key.shadow.radius = 4;
  }
  // Edge light: always opposite the camera, so the hero is cut out against the dark
  const edge = new THREE.DirectionalLight('#a9e2f2', 3.2);
  scene.add(ambient, key, key.target, warm, warm.target, edge, edge.target);

  // The thread: first fired at the camera, later the line the visitor swings on
  const thread = createThread(low), loose = createThread(true);
  const splat = createSplat(), burst = createBurst(), hub = new THREE.Vector3(), turn = new THREE.Quaternion(), ahead = new THREE.Vector3(0, 0, 1), spot = new THREE.Vector3(), c = new THREE.Vector3();
  scene.add(thread, loose, splat, burst);

  const flight = solveSwing(walls, low ? 330 : 400);
  const still = [new THREE.Vector3(0, 74, 24), new THREE.Vector3(0, 69, 84)]; // the title view
  const pos = new THREE.Vector3(), wind = new THREE.Vector3(), look = new THREE.Vector3(), pull = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), rt = new THREE.Vector3();
  const lean = new THREE.Quaternion(), basis = new THREE.Matrix4(), flip = new THREE.Quaternion(), P1 = {}, P2 = {};
  const finds = createFinds(city, walls, flight, low);
  const signs = createSigns(walls, flight, u, FOG);
  // Holograms hang where the neon does not, clear of his path in the same way
  const holos = createHolograms(place(walls, flight, 8, 8).filter((s) => signs.userData.spots.every((n) => Math.abs(n.z - s.z) > 13 || n.side !== s.side)).map((s) => ({ ...s, size: 3 })), u);
  const above = createHolograms([0, 1, 2, 3, 4].map((i) => ({ x: i % 2 ? 9.5 : -9.5, y: 94 + (i % 3) * 5, z: (i * runway.length) / 5 + 14, size: 4 })), u, runway.length); // over the game, too high to be taken for a hurdle
  scene.add(holos, above);
  for (const m of [holos, above]) m.material.uniforms.uDim = { value: low ? 0.5 : 1 }; // phones add light without the film curve, so it piles up faster
  const orbs = createOrbs(u), wings = createWings(u, dye), shield = createShield(u), shatter = createShatter(low, u);
  scene.add(orbs.mesh, shield.mesh, shatter.mesh);
  hero.group.add(wings.mesh);
  const impact = createImpact(low);
  scene.add(impact.group);
  let spreadOut = 0, aloft = 0, broke = null, gearAt = 0;
  scene.add(signs);
  const clearOf = [];
  for (let i = 0; i <= 500; i++) { const f = flight.at((flight.length * i) / 500); clearOf.push(f.p.clone(), f.eye.clone()); }
  const lined = boxes.slice(0, towers).filter((b) => b.w >= 17 && Math.abs(b.x) > 20 && Math.abs(b.x) < 35);
  const fittings = createFittings(lined, clearOf, cityMat), homes = createBalconies(low, u, FOG, lined, clearOf)();
  scene.add(fittings, homes);
  // Neon that reaches the walls, and him: the nearest signs that are lit
  const inkOf = SIGN_LIGHT.map((c) => new THREE.Vector3(...c)), neonLight = new THREE.Color(), plainWarm = warm.color.clone();
  function neons(on, t) {
    const near = on ? signs.userData.spots.map((s) => ({ s, ahead: s.z - camera.position.z })).filter((v) => v.ahead > -14 && v.ahead < 88).sort((p, q) => p.ahead - q.ahead) : [];
    u.uNeon.value.forEach((n, i) => {
      const v = near[i];
      if (!v) return void (n.w = 0);
      n.set(v.s.x, v.s.y, v.s.z - 0.6, clamp((88 - v.ahead) / 22) * clamp((v.ahead + 14) / 10) * (0.97 + 0.03 * Math.sin(t * 31 + v.s.i * 9)));
      u.uNeonInk.value[i].copy(inkOf[v.s.i % inkOf.length]);
    });
  }
  const halo = new THREE.Vector3(), haloDir = new THREE.Vector3();
  const hands = [0, 1, 2].map(() => new THREE.Vector3());
  let onLedge = false, struck = 0, called = -9, calls = 0, clock = 0, held = 0;

  function lightHero() {
    key.target.position.copy(pos);
    warm.position.set(pos.x + 5, pos.y - 3.5, pos.z - 2);
    warm.target.position.copy(pos);
    edge.position.subVectors(pos, camera.position).normalize().multiplyScalar(5).add(pos);
    edge.position.y += 4.5;
    edge.target.position.copy(pos);
    // Passing a sign, he takes its colour
    const n = u.uNeon.value[0], k = n.w ? n.w * clamp(1.15 - Math.hypot(n.x - pos.x, n.y - pos.y, n.z - pos.z) / 24) : 0;
    warm.color.copy(plainWarm);
    warm.intensity = 1.25 + 3.2 * k;
    if (k > 0) {
      const ink = u.uNeonInk.value[0];
      warm.color.lerp(neonLight.setRGB(ink.x, ink.y, ink.z), Math.min(1, k * 1.4));
      warm.position.lerp(a.set(n.x, n.y, n.z), Math.min(1, k * 1.4));
    }
    for (const l of [key, warm, edge]) l.target.updateMatrixWorld();
    // An edge of light all the way along the street: the sky's own colour, taken over by whichever sign is closest
    camera.lookAt(look);
    halo.set(edge.color.r, edge.color.g, edge.color.b).multiplyScalar(onLedge ? 0 : camera.aspect < 1 ? 0.62 : 0.42);
    haloDir.set(-0.55, 0.75, 0.35);
    if (!onLedge) for (const s of signs.visible ? signs.userData.spots : []) {
      const near = 1 - ramp(Math.hypot(s.x - pos.x, s.y - pos.y, s.z - pos.z), 14, 46);
      if (!near) continue;
      halo.lerp(c.copy(inkOf[s.i % inkOf.length]).multiplyScalar(1.35), near);
      haloDir.lerp(a.set(s.x - pos.x, s.y - pos.y, s.z - pos.z).normalize().transformDirection(camera.matrixWorldInverse), near);
    }
    haloDir.z = Math.min(haloDir.z, 0.05); // from the side or behind: from the front it would wash his suit out
    hero.setHalo(halo, haloDir.normalize());
  }

  const web = createWeb(low);
  scene.add(web.group);
  const webShot = createWebShot(web, { walls, camera, hero, thread, loose, key, pos, look, lightHero });

  // The dressing room: he stands on his ledge and the camera walks round him
  function rooftop(show, time) {
    const tall = camera.aspect < 1, r = tall ? 5.4 : 2.75, s = Math.sin(show.angle), c = Math.cos(show.angle);
    pos.set(0, TOP, 0);
    hero.group.position.copy(pos);
    wind.set(2.4 + Math.sin(time * 0.8) * 1.2, 0.5, -2.8);
    hero.update(POSES.stand, POSES.stand, 0, { wind, gravity: pull.set(0, -9.81, 0), time });
    hero.setGlow(2.6);
    camera.position.set(s * r, TOP + 1.3, c * r);
    look.set(0, TOP + 0.9, 0);
    key.position.set(s * 5 - c * 4, TOP + 6, c * 5 + s * 4);
    camera.fov = 42;
    // Slide the picture over, so the panel never covers him
    camera.setViewOffset(innerWidth, innerHeight, tall ? 0 : Math.min(innerWidth * 0.16, 230), tall ? innerHeight * 0.25 : 0, innerWidth, innerHeight);
    camera.userData.shot = 6;
    camera.userData.speed = 0;
    lightHero();
  }

  // The last scene: he drops out of the sky onto his own ledge, and the night goes on
  function landing(end, time) {
    const DOWN = 0.62, tall = camera.aspect < 1, age = end.age, since = age - DOWN;
    const drop = clamp(age / DOWN), calm = end.calm;
    const x = tall ? -0.15 : -1.45;
    pos.set(x, TOP + (calm ? 0 : 11 * (1 - drop * drop)), calm ? 0 : -1.6 * (1 - drop));
    hero.group.position.copy(pos);
    hero.group.visible = calm || age > 0;
    const settle = calm ? 1 : ramp(since, 0.12, 0.95);
    if (since < 0 && !calm) mixPose(POSES.leap, POSES.load, ramp(drop, 0.55, 1), P1);
    else mixPose(POSES.load, POSES.perch, settle, P1);
    const gust = 0.5 + 0.5 * Math.sin(time * 0.7);
    if (since < 0 && !calm) wind.set(0.5, 10, 0.5); else wind.set(2.6 + gust * 1.6, 0.6 + 13 * Math.exp(-Math.max(since, 0) * 2.6), -1.4 - gust); // his cape is thrown up, and sinks slowly around him
    hero.update(P1, P1, 0, { wind, gravity: pull.set(0, -9.81, 0), time });
    hero.setGlow(2.6 + (since > 0 ? 3 * Math.exp(-since * 3) : 0));
    // Behind his shoulder with the avenue ahead. He stands to the right, the words to the left
    const thud = since > 0 && !calm ? Math.exp(-since * 7) * Math.sin(since * 46) * 0.085 : 0, creep = calm ? 0 : Math.sin(time * 0.21) * 0.12;
    if (tall) { camera.position.set(-0.9 + creep, TOP + 1.75 + thud, -4.3); look.set(0.1, TOP + 1.5, 1); }
    else { camera.position.set(-1.75 + creep, TOP + 1.3 + thud, -3.5); look.set(0.95, TOP + 0.62, 1.2); }
    camera.fov = tall ? 52 : 44;
    key.position.set(4, TOP + 5, -4);
    impact.update(a.set(x, TOP, 0), since, calm, camera);
    camera.userData.shot = 7;
    camera.userData.speed = 0;
    lightHero();
    return camera.position.distanceTo(a.set(x, TOP + 0.6, 0));
  }

  // Tenebrism: little light that comes from everywhere, and more from one side, so forms step out of the dark
  const DARK = { bounce: 0.6, hazeB: 0.8, hazeC: 0.8 };
  let clouds = 'storm', hour = 'night';
  function setting({ weather, time }) {
    const air = AIR[time];
    for (const k of ['hazeA', 'hazeB', 'hazeC', 'low', 'high', 'cloudA', 'cloudB', 'bounce']) u['u' + k[0].toUpperCase() + k.slice(1)].value.fromArray(air[k]).multiplyScalar(DARK[k] ?? 1);
    u.uFogLow.value.copy(u.uHazeB.value).lerp(u.uLow.value, 0.4);
    u.uFogTop.value.copy(u.uLow.value).lerp(u.uHigh.value, 0.7).addScaledVector(u.uCloudB.value, 0.45);
    ambient.color.set(air.ambient);
    key.color.set(air.key);
    u.uSunInk.value.fromArray(air.sun).multiplyScalar({ storm: 0.85, drizzle: 0.95, clear: 1.2, snow: 1 }[weather] * 1.6);
    u.uCell.value = { storm: 1, drizzle: 0.55, clear: 0, snow: 0 }[weather];
    u.uWet.value = { storm: 1, drizzle: 0.8, clear: 0.3, snow: 0 }[weather];
    edge.color.set(air.edge);
    clouds = weather;
    u.uClear.value = weather === 'clear' ? 1 : 0;
    hour = time;
    hero.setRain(u.uWet.value);
    rain.weather(weather);
  }

  // A spray of sparks at a point, seen square on
  function spray(at, age, size) {
    burst.position.copy(at);
    burst.quaternion.copy(camera.quaternion);
    burst.scale.setScalar(size);
    burst.userData.uAge.value = age;
    // Never thinner than a line the screen can draw
    burst.userData.uFat.value = Math.max(1, (camera.position.distanceTo(at) * Math.tan((camera.fov * Math.PI) / 360) * 0.003) / (0.0034 * size));
    burst.visible = true;
  }

  // Three times on the way the camera leaves his back. First to his side, where time hangs still in the middle of a somersault,
  // then twice right round to meet his eyes: he lets go, flies free and fires the next web past the lens.
  // Seconds of flight: starts round, is there, starts back, is behind him again. Then how far round, how close, and how high to look
  const MEET = [[4.5, 4.96, 5.2, 5.72, 0.95, 3.3, 0], [7.1, 8.35, 9.65, 10.65, 2.72, 3.5, 0.42], [20.3, 21.5, 22.4, 23.4, -2.72, 3.5, 0.42]];

  // Third person flight: body, line and camera all read from the solved motion
  // live: the same picture, steered by the visitor in the endless swing
  function ride(s, time, live) {
    const f = live ?? flight.at(flight.when(s)), { p, v, line } = f, now = f.time;
    pos.copy(p);
    hero.group.position.copy(p);
    fwd.copy(v).setY(0).normalize();
    const on = line && now >= line.caught;
    let past = 0;
    up.set(0, 1, 0);
    if (line) {
      up.subVectors(line.a, p).normalize();
      past = Math.atan2(p.z - line.a.z, line.a.y - p.y);
    }
    const hold = line ? ramp(now, line.caught - 0.08, line.caught + 0.4) : f.last ? 1 - ramp(now, f.last.end, f.last.end + 0.45) : 0;
    if (!line && f.last) {
      up.subVectors(f.last.a, p).normalize();
      past = Math.atan2(p.z - f.last.a.z, f.last.a.y - p.y); // hold the shape he let go in
    }
    up.lerp(a.set(0, 1, 0), 1 - hold * 0.85).normalize();
    // Lean into the sideways pull, like a rider in a turn
    rt.crossVectors(up, fwd).normalize();
    fwd.crossVectors(rt, up);
    hero.group.quaternion.setFromRotationMatrix(basis.makeBasis(rt, up, fwd));
    // With enough time in the air he turns a somersault, closed tight, and opens out for the next line
    let ball = 0;
    if (!live && f.last && !line && f.next) {
      const from = f.last.end + 0.12, to = f.next.fired - 0.05;
      if (to - from > 0.55 && flight.lines.indexOf(f.last) % 3 === 0) {
        const k = ramp(now, from, to);
        ball = Math.sin(Math.PI * k) ** 0.7;
        hero.group.quaternion.multiply(flip.setFromAxisAngle(b.set(1, 0, 0), k * Math.PI * 2));
      }
    }
    // Flying or gliding he lies along the wind, not upright
    const gone = clamp(time - gearAt, 0, 0.1);
    gearAt = time;
    aloft += ((live?.fly ? 1 : 0) - aloft) * Math.min(1, gone * 6);
    spreadOut += ((live?.glide && !live.fly && !line && v.y < 3 ? 1 : 0) - spreadOut) * Math.min(1, gone * 7);
    if (aloft > 0.01 || spreadOut > 0.01) hero.group.quaternion.multiply(flip.setFromAxisAngle(b.set(1, 0, 0), aloft * clamp(1.32 - v.y * 0.035, 0.5, 1.45) + spreadOut * 1.05));
    const side = (line || f.last)?.side > 0 ? 'L' : '';
    // In the air: arch open while rising, tuck over the top, then reach for the next wall
    const air = f.last ? now - f.last.end : now + 0.4;
    mixPose(POSES.soar, POSES.tuck, ramp(air, 0.35, 0.7) * (1 - ramp(air, 0.95, 1.35)), P1);
    if (ball) mixPose(P1, POSES.tuck, ball, P1);
    const soon = f.next && !line ? 1 - ramp(f.next.fired - now, 0.02, 0.6) : 0;
    const casting = line ? 1 : soon;
    const castSide = line ? side : f.next?.side > 0 ? 'L' : '';
    mixPose(P1, POSES['cast' + castSide], casting, P1);
    // Down into the arc with the legs streaming behind, knees up through the bottom, then a kick forward to climb
    mixPose(POSES['sweep' + side], POSES['hang' + side], ramp(past, -0.65, -0.12), P2);
    mixPose(P2, POSES['drive' + side], ramp(past, -0.02, 0.45), P2);
    mixPose(P1, P2, hold, P1);
    if (spreadOut > 0.01) mixPose(P1, POSES.spread, spreadOut, P1);
    if (aloft > 0.01) mixPose(P1, POSES.fly, aloft, P1);
    // Wind is simply his own speed, felt from his own point of view
    lean.copy(hero.group.quaternion).invert();
    wind.copy(v).multiplyScalar(-0.42).add(a.set(1, 0, 0)).clampLength(0, 11).applyQuaternion(lean);
    pull.set(0, -9.81, 0).applyQuaternion(lean).multiplyScalar(on ? Math.min(f.load, 2.2) : 0.5);
    hero.update(P1, P1, 0, { wind, gravity: pull, time: time - held });
    wings.update(spreadOut, hero.joints, time);
    shield.mesh.position.copy(p).add(a.set(0, 0.2, 0).applyQuaternion(hero.group.quaternion));
    shield.update(live?.shield ? 1 : 0, gone);
    hero.setGlow(2.4 + 3 * aloft + (line ? 1.6 + 2.5 * Math.exp(-(now - line.fired) * 9) : 0));
    let shot = -1, size = 1, tug = 0; // sparks: how long ago, and how big

    if (line) {
      // Fired from the wrist, then held in the closed fist
      const which = line.side > 0 ? 'L' : 'R';
      a.lerpVectors(hero.joints['ha' + which], hero.joints['grip' + which], ramp(now, line.caught - 0.08, line.caught + 0.12)).applyQuaternion(hero.group.quaternion).add(p);
      const out = clamp((now - line.fired) / (line.caught - line.fired)), since = now - line.caught;
      b.lerpVectors(a, line.a, out ** 1.7);
      stretch(thread, a, b, 0.015);
      Object.assign(thread.material.uniforms.uWhip, { value: (1 - out) * 1.2 });
      thread.material.uniforms.uSag.value = out < 1 ? 1.4 * out : 1.4 * Math.exp(-since * 14);
      thread.material.uniforms.uHum.value = since > 0 ? 0.35 * Math.exp(-since * 4.5) : 0;
      thread.visible = true;
      // Every hold is far above the picture, so the catch is seen in the line: a pulse runs down it into his fist
      const back = since / 0.2;
      thread.material.uniforms.uZing.value = out < 1 ? 1 : back < 1 ? (1 - back) ** 2.4 : -9;
      const felt = since - 0.17;
      tug = felt > 0 ? Math.exp(-felt * 11) * Math.min(1, felt / 0.03) : 0;
      spot.copy(a);
      if (felt > 0) { shot = felt; size = 0.8; } else { shot = now - line.fired; size = 1; }
      if (out < 1) {
        // The tip is a small net that opens as it flies
        const S = splat.userData, wide = 0.12 + 1.5 * Math.min(1, out * 1.7);
        splat.position.copy(b);
        splat.quaternion.setFromUnitVectors(ahead, c.subVectors(b, a).normalize()).multiply(turn.setFromAxisAngle(ahead, out * 5));
        splat.scale.setScalar(wide);
        S.uShut.value = 1 - Math.min(1, out * 1.5) * 0.8;
        S.uAge.value = -1;
        S.uThick.value = clamp((b.distanceTo(f.eye) * 0.0021) / (0.0019 * wide), 1, 9);
        splat.visible = true;
      }
    }
    if (f.loose) {
      // Let go: the line swings back to the wall under its own weight and burns out
      const age = now - f.loose.end, L = f.loose.off.distanceTo(f.loose.a) - 1 /* it ended in his raised hand */, drop = ramp(age, 0, 1.3);
      a.subVectors(f.loose.off, f.loose.a).normalize().lerp(b.set(0, -1, 0), drop).normalize().multiplyScalar(L * (1 - 0.15 * drop)).add(f.loose.a);
      stretch(loose, f.loose.a, a, 0.011);
      loose.material.uniforms.uSag.value = 3.2 * Math.sin(drop * Math.PI * 0.8);
      loose.material.uniforms.uWhip.value = 0.35 * (1 - drop);
      loose.material.uniforms.uFade.value = 1 - ramp(age, 0.25, 1.05);
      loose.visible = true;
      if (!line && age < 0.4) { spot.copy(hero.joints['ha' + (f.loose.side > 0 ? 'L' : 'R')]).applyQuaternion(hero.group.quaternion).add(p); shot = age; size = 0.6; }
    }
    // Ease from the title view into the chase
    const join = live ? 1 : ramp(s, 0, 0.075);
    camera.position.lerpVectors(still[0], f.eye, join);
    look.lerpVectors(still[1], f.aim, join);
    // A narrow screen sees less to the sides, so there the camera follows him across
    const slim = join * clamp((1.25 - camera.aspect) / 0.6);
    if (live) look.lerp(p, slim * 0.3);
    else if (slim) {
      // and stands further back, straight behind him, so the street and the skyline stay in the picture and not just the nearest wall
      camera.position.lerp(a.set(p.x * 0.975, f.eye.y + 1.1, f.eye.z - 3.3), slim);
      look.lerp(a.set(p.x * 0.95, p.y + v.y * 0.05 - 0.3, p.z + 12), slim);
    }
    let facing = 0;
    if (!live) for (const [from, there, back, home, round, close, lift] of MEET) {
      const k = ramp(now, from, there) * (1 - ramp(now, back, home));
      if (!k) continue;
      facing = k;
      const o = a.subVectors(camera.position, p), far = Math.hypot(o.x, o.z), angle = Math.atan2(o.x, o.z) + round * k * (round < 1 && camera.aspect < 1 ? 0.2 : 1), R = far + (close - far) * k;
      camera.position.set(p.x + Math.sin(angle) * R, p.y + o.y + (0.3 - o.y) * k, p.z + Math.cos(angle) * R);
      look.lerp(b.set(p.x, p.y + lift, p.z), Math.min(1, k * (camera.aspect < 1 ? 6 : 3)));
    }
    camera.position.y += Math.sin(time * 0.6) * 0.3 * (1 - join);
    if (live) camera.fov = 60 + (live.calm ? 0 : clamp((v.length() - 22) / 22) * 9 + 5 * aloft) + (camera.aspect < 1 ? 12 : 0);
    else camera.fov = 52 + join * (2 + clamp((v.length() - 16) / 16) * 11) + (camera.aspect < 1 ? 10 * join : 0) - 14 * facing;
    if (!live?.calm) { camera.fov += 1.8 * tug * join; camera.position.y -= 0.05 * tug * join; }
    if (shot >= 0 && shot < 0.45) { camera.lookAt(look); spray(spot, shot, size); }
    key.position.set(pos.x - 4, pos.y + 6, pos.z - 5);
    lightHero();
    ['haR', 'haL', 'neck'].forEach((j, i) => hands[i].copy(hero.joints[j]).applyQuaternion(hero.group.quaternion).add(p));
    trails.update(time, hands, camera, live?.calm || live?.blink ? 0 : live ? (live.fly || live.boost ? 1 : 0.55) : join) /* fainter in the game, where the web must stand out */;
    return live?.calm ? 0 : clamp(-f.bank * 0.035, -0.16, 0.16) * join * (live ? 0.6 : 1);
  }

  return {
    scene, camera, flight, web, setting, finds, signs,
    // One strike on demand, never closer together than two seconds
    strike() { if (clock - called > 2) { called = clock; calls++; } },
    onStrike: null,
    rays: { dir: new THREE.Vector3(), ink: new THREE.Vector3() }, // what throws shafts of light between the towers
    subject: 3, // distance from lens to hero, for focus
    // craft: { p, dt, active, nudge } while the skills web is on screen
    // stage: { flight, run } while the endless swing is open, { show } in the dressing room, { end } behind the last section
    thin(on) { rain.thin(on); people.thin(on); cars.thin(on); fittings.visible = !on; steam.visible = !on; if (beams) beams.visible = !on; },
    // The shadows of the towers, drawn before the picture when they are out of date. forget: the graphics chip lost them
    shade(renderer) {
      shade.prepare(renderer, runway.group.visible, u.uFlash.value > 0.01 ? struck || 1 : 0, u.uBolt.value);
      mirror?.draw(renderer, scene, camera, [ledge, street, cars.mesh, lamps, beams, trails.mesh, steam, people.mesh, fittings, homes, rain.group], !easy.value && onLedge);
    },
    forget: () => shade.forget(),
    update(t, time, scroll, craft, stage) {
      const game = stage?.run ? stage : null, show = stage?.show, end = stage?.end, posed = show || end;
      // In the air his shadow only ever falls on himself, so smooth mode does without it there
      const bare = easy.value > 0 && t >= 11.75 && !posed;
      this.cleared = bare && !this.bare; // drawn once more, now empty, and then left alone
      if (bare !== !!this.bare) for (const m of casters) m.castShadow = !bare;
      this.bare = bare;
      if (!show && camera.view) camera.clearViewOffset();
      city.visible = !game;
      runway.group.visible = !!game;
      if (game) runway.update(game.run, time);
      orbs.mesh.visible = !!game;
      if (game) {
        orbs.update(game.run);
        const hit = game.run.broken;
        if (hit && hit !== broke) {
          broke = hit;
          const b = game.run.b, [x, y, z, w, h, d] = hit.part;
          // A small part of something bigger only loses what he struck
          if (hit.whole) shatter.burst(b.t, [x, y, z], [w, h, d], [b.vx, b.vy, b.vz], hit.kind === 'firewall' ? [1.6, 0.14, 0.08] : hit.kind === 'drone' ? [0.09, 0.1, 0.13] : [0.75, 0.6, 0.42]);
          else shatter.burst(b.t, [clamp(b.x, x - w / 2, x + w / 2), clamp(b.y, y - h / 2, y + h / 2), z - d / 2], [2.5, 2.5, 0.5], [b.vx, b.vy, -b.vz * 0.3], null, 0.55);
        }
        shatter.update(game.run.b.t);
      } else { shatter.mesh.visible = shield.mesh.visible = wings.mesh.visible = false; spreadOut = aloft = 0; }
      street.position.z = game ? game.run.b.z + 450 : 250;
      u.uLand.value = game ? 0 : 1;
      const under = game ? runway.plan : plan; // the pavement follows whichever buildings are showing
      u.uPlan.value = under.map;
      u.uGrid.value = under.grid;
      const strike = storm(show ? 99 : t, time), free = t >= 11.75 && !posed && !game && !craft;
      // Time hangs: rain stands in the air, his cloak floats, and a bolt of lightning stays where it struck
      this.slow = free ? flight.slow(flight.when(scroll)) : 0;
      held += clamp(time - clock, 0, 0.1) * 0.97 * this.slow;
      if ((t >= 11.75 || show) && clouds !== 'storm') strike.id = strike.power = 0;
      clock = time;
      if (time - called < 1.6 && t >= 11.75) Object.assign(strike, { id: 3000 + calls, power: strikeAt(time - called, 3000 + calls), near: 1 });
      if (this.slow > 0.02 && clouds === 'storm') Object.assign(strike, { id: 3504, power: 0.95 * this.slow, near: 1 });
      const flash = strike.power * (strike.id === 104 ? 0.55 : strike.id === 3504 ? 0.4 : 1);
      u.uTime.value = time;
      u.uFlash.value = flash;
      u.uSeat.value = t < 8.42 ? -1.75 : t < 9.3 ? -2.6 : 0; // the supercell stands where each shot can see it, and at the end of the avenue from then on
      ambient.intensity = 0.55 + flash * 1.5;
      key.intensity = 2 + flash * 5;
      beacon.visible = Math.sin(time * 3) > -0.2;
      const riding = t >= 11.75 && !posed;
      onLedge = !!posed || t < LEAP;
      if (riding) camera.userData.shot = 5;
      signs.visible = riding && !game && !craft;
      holos.visible = signs.visible && !easy.value;
      above.visible = !!game && !easy.value;
      fittings.visible = !game && !easy.value;
      homes.visible = !game;
      hero.group.visible = game ? !game.flight.blink : !riding || scroll > 0.004;
      hero.group.quaternion.identity();
      thread.visible = loose.visible = splat.visible = burst.visible = false;
      thread.material.uniforms.uSag.value = thread.material.uniforms.uHum.value = 0;
      thread.material.uniforms.uZing.value = -9;
      loose.material.uniforms.uTime.value = time;
      let roll = 0;
      thread.material.uniforms.uTime.value = time;
      thread.material.uniforms.uWhip.value = 0;
      thread.material.uniforms.uTaper.value = riding ? 0 : 0.78;
      thread.material.uniforms.uFade.value = 1;
      web.group.visible = false;
      impact.group.visible = false;

      neons(signs.visible, time);
      const fall = integrate(FALL, t);
      const slowTime = riding || posed ? time - held : paced(RAIN, Math.max(t, 0));

      if (show) rooftop(show, time);
      else if (end) this.subject = landing(end, time);
      else if (!riding) {
        // Wind up, burst off the ledge wide open, lie flat out over the street, then corkscrew down head first
        const load = ramp(t, 8.08, 8.36), push = ramp(t, 8.38, 8.62), air = Math.max(0, Math.min(t, 9.2) - LEAP);
        const high = 4.9 * air - 7.4 * air * air, drop = ramp(t, 9.34, 9.66);
        const spin = t < 9.2 ? 1.05 * ramp(t, 8.74, 9.24) : t < 9.66 ? 1.3 + 0.55 * drop : 0;
        const screw = t < 9.66 ? 0 : -2.7 * (1 - clamp((t - 9.66) / 0.92)) ** 2;
        // Draw the fist to the ribs, then drive it out: shoulder, elbow, and last the wrist
        const draw = ramp(t, 10.2, 10.74), thrust = ramp(t, 10.72, FIRE - 0.01), snap = ramp(t, 10.9, FIRE + 0.01);
        const kick = t > FIRE ? Math.exp(-(t - FIRE) * 9) * Math.sin(Math.min(1, (t - FIRE) / 0.06) * Math.PI * 0.5) : 0;
        const reach = ramp(t, 10.5, FIRE + 0.02);
        const rise = ramp(t, 7.05, 7.95); // he waits crouched on the ledge, then stands to leap
        pos.set(0, TOP - fall + push * 0.93 + high, air * 4.1 + ramp(t, 9.2, 11.2) * 1.3);
        hero.group.position.copy(pos);
        if (screw) hero.group.quaternion.setFromAxisAngle(b.set(0, 1, 0), screw);
        else hero.group.quaternion.setFromAxisAngle(b.set(1, 0, 0), spin);
        lean.copy(hero.group.quaternion).invert();
        // Gusting from behind on the roof, past him in the leap, straight up in the fall
        if (t < LEAP) wind.set(3.4, 0.5, -3.2);
        else if (t < 9.2) wind.set(1.2, 1 + air * 5, -5.5);
        else wind.set(0.7, 9, -1.4);
        const flow = { wind: wind.applyQuaternion(lean), gravity: pull.set(0, -9.81, 0).applyQuaternion(lean), time: slowTime, firm: 0.85 * ramp(t, 10.2, 10.5) };
        if (thrust > 0) {
          mixPose(POSES.draw, POSES.reach, thrust * (1 - 0.09 * kick), P1);
          P1.exR = lerp(POSES.draw.exR, POSES.reach.exR, snap) + 0.12 * kick;
          P1.cuR = lerp(POSES.draw.cuR, POSES.reach.cuR, snap);
          hero.update(P1, P1, 0, flow);
        } else if (draw > 0) hero.update(POSES.arrow, POSES.draw, draw, flow);
        else if (t >= 9.66) hero.update(POSES.arrow, POSES.arrow, 0, flow);
        else if (t >= 9.2) hero.update(POSES.spread, POSES.dart, drop, flow);
        else if (t > 8.9) hero.update(POSES.open, POSES.spread, ramp(t, 8.9, 9.2), flow);
        else if (push > 0) hero.update(mixPose(mixPose(POSES.load, POSES.spring, push, P1), mixPose(POSES.spring, POSES.launch, push, P2), push, P1), POSES.open, ramp(t, 8.54, 8.8), flow);
        else if (load > 0) hero.update(POSES.stand, POSES.load, load, flow);
        else {
          // The back foot is lifted and set down at the edge; the other never leaves its spot
          const step = ramp(t, 7.1, 7.55), A = POSES.perch.ftL, Z = POSES.stand.ftL;
          mixPose(POSES.perch, POSES.stand, rise, P1);
          P1.ftL = [lerp(A[0], Z[0], step), A[1] + 0.13 * Math.sin(Math.PI * step), lerp(A[2], Z[2], step)];
          hero.update(P1, P1, 0, flow);
        }
        hero.setGlow(2.6 + reach * 2 + kick * 3);

        const tall = camera.aspect < 1; // phones: wider lens, hero centred
        const shot = t < 8.46 ? 1 : t < 9.2 ? 2 : t < 9.66 ? 3 : 4;
        camera.userData.shot = shot;
        camera.userData.speed = shot > 2 ? -40 : 0;
        if (shot === 1) {
          // Circle from three-quarter front to behind, then peer over the edge
          const k = ramp(t, 5.9, 8.8);
          const ang = lerp(0.42, 2.72, k), r = lerp(2.3, 3.7, k);
          camera.position.set(Math.sin(ang) * r, TOP + lerp(0.42, 2.35, k), Math.cos(ang) * r);
          look.set(0, TOP + lerp(0.6, 0.85, k), lerp(0, tall ? 0.3 : 0.9, k));
          key.position.set(-5, TOP + 7, 6);
          camera.fov = tall ? 62 : 42;
        } else if (shot === 2) {
          // Out over the street, looking back up: he clears the ledge and passes overhead
          const k = (t - 8.46) / 0.74;
          camera.position.set(lerp(0.85, 0.35, k), TOP + lerp(-0.3, 0.1, k), lerp(2.7, 4.15, k));
          look.set(pos.x, pos.y + lerp(0.3, 0.22, k), pos.z);
          roll = lerp(0.1, -0.12, k);
          key.position.set(pos.x + 4, pos.y + 2, pos.z + 6);
          camera.fov = tall ? 76 : 60;
        } else if (shot === 3) {
          // Straight down after him, the whole drop beneath
          const k = (t - 9.2) / 0.46;
          camera.position.set(0.25 + Math.sin(time * 41) * 0.02, pos.y + lerp(2.25, 3.3, k * k), pos.z - 0.6 + Math.sin(time * 53) * 0.02);
          look.set(pos.x + 0.05, pos.y - 1, pos.z + 0.24);
          key.position.set(-4, pos.y + 6, pos.z - 2);
          camera.fov = tall ? 78 : 64;
          roll = lerp(0.5, 0.1, k);
        } else {
          // Below and in front, falling with the hero
          const k = ramp(t, 9.8, 11.0), z = 1 - k;
          const shake = t < 10 ? 0.045 : 0.004;
          const side = lerp(1.95, 0.16, k); // his whole length first, then round until he is falling straight at the lens
          camera.position.set(
            side + Math.sin(time * 41) * shake,
            pos.y + lerp(-0.9, -1.55, k) - 0.5 * k * z + Math.sin(time * 53) * shake,
            pos.z + lerp(1.45, 1.8, k)
          );
          look.set(pos.x, pos.y + lerp(0.12, -0.27, k), pos.z + lerp(0, 0.22, k));
          key.position.set(lerp(5, -5, k), pos.y + lerp(0.5, -2.2, k), pos.z + lerp(2.5, 6, k)); // drops low to light his open hand
          camera.fov = lerp(54, 47, k) + (tall ? lerp(12, 28, k) : 0);
          // The lens leans in as he takes aim, and is knocked back when the web lands on it
          const jolt = t > HIT ? Math.exp(-(t - HIT) * 15) : 0;
          camera.fov += -3.5 * ramp(t, 10.8, FIRE) + 5 * jolt;
          camera.position.z += 0.05 * jolt;
          camera.position.y += 0.03 * jolt * Math.sin((t - HIT) * 95);
          roll = 0.035 * jolt * Math.cos((t - HIT) * 80);
          const out = clamp((t - FIRE) / (HIT - FIRE));
          if (out > 0) {
            a.copy(hero.joints.web).add(pos);
            // Straight at us. It lands low and to the side of his face, so the line can be seen all the way
            camera.lookAt(look);
            if (roll) camera.rotateZ(roll);
            const half = Math.tan((camera.fov * Math.PI) / 360), size = half * (tall ? 1.55 : 2.05);
            hub.set((tall ? -0.2 : -0.13) * half * camera.aspect, (tall ? -0.24 : -0.36) * half, -1).multiplyScalar(0.5);
            b.copy(hub).applyQuaternion(camera.quaternion).add(camera.position);
            const since = (t - HIT) * 1.48, grown = 0.05 + 0.95 * out ** 2.2, S = splat.userData;
            splat.position.lerpVectors(a, b, out ** 0.85);
            stretch(thread, a, splat.position, 0.0075);
            thread.material.uniforms.uTaper.value = 0.62;
            thread.material.uniforms.uWhip.value = 0.35 * (1 - out);
            thread.material.uniforms.uHum.value = since > 0 ? 0.05 * Math.exp(-since * 6) : 0;
            thread.visible = splat.visible = true;
            splat.quaternion.copy(camera.quaternion).multiply(turn.setFromAxisAngle(ahead, 0.31 + 2.4 * (1 - out) ** 1.4));
            // It overshoots as it lands, then keeps creeping outward
            splat.scale.setScalar(size * (grown + (since > 0 ? 0.16 * Math.sin(Math.min(1, since / 0.16) * Math.PI) * Math.exp(-since * 4) + since * 0.12 : 0)));
            S.uShut.value = (1 - out) ** 0.8;
            S.uAge.value = since;
            S.uThick.value = Math.min(9, (0.5 / Math.max(0.5, splat.position.distanceTo(camera.position))) ** -0.9 / grown ** 0.75);
            if (since > 0) spray(b, since, half * 0.95); else spray(a, (t - FIRE) * 1.48, 0.42);
          }
        }
        lightHero();
        this.subject = camera.position.distanceTo(pos);
      } else if (game) roll = ride(1, time, game.flight);
      else if (craft) { this.subject = webShot(craft.p, craft.dt, time, craft); roll = web.roll; }
      else roll = ride(clamp(scroll), time);
      if (!riding || craft) trails.clear();
      const { dir, ink } = this.rays;
      ink.set(0, 0, 0);
      if (flash > 0.02) { dir.copy(u.uBolt.value); ink.set(0.5, 0.64, 1).multiplyScalar(flash * 0.5); }
      else if (hour !== 'night') { dir.set(0, 0.09, 1); ink.copy(u.uCloudA.value).multiplyScalar(0.55); }
      else if (u.uClear.value) { dir.set(0.035, 0.25, 1); ink.set(0.13, 0.15, 0.18); }
      dir.normalize();
      camera.lookAt(look);
      if (roll) camera.rotateZ(roll);
      camera.updateProjectionMatrix();
      hero.fit(camera, camera.position.distanceTo(hero.group.position));
      finds.update(camera, time, riding && !game && !craft, scroll, !!craft && web.stops > 0, hero.group.position);
      rain.update(camera, slowTime, time, (t > 10.02 && t < 11.42) || this.slow > 0.5, t < 9.4 || !!posed, this.slow > 0.5 ? 2.6 : 1);
      bolts.update(camera, strike);
      chain.update(time - held, riding && !craft ? strike : { id: 0 }, camera.position, game ? faceAt : wallAt);
      u.uBolt.value.copy(bolts.dir);
      if (strike.id && strike.id !== struck) this.onStrike?.(strike.near);
      struck = strike.id;
      sky.position.copy(camera.position);
    },
  };
}
