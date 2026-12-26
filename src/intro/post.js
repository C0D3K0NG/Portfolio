// Everything between the 3D scene and the screen, in as few full-size passes as possible:
// scene -> lens blur at half size -> glow at quarter size and below -> one final pass that
// joins them and grades the colour -> edge smoothing on the finished picture. Built so an integrated graphics chip keeps up.
import * as THREE from 'three';
import { lut, LOOKUP } from './grade.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const SHUTTER = 0.005; // seconds the virtual shutter stays open
const GLOW = [0.28, 0.42, 0.6, 0.64, 0.68, 0.4]; // how much each blur size adds, small to large
// One impossible pixel would be spread by the glow into a black block across the picture
// (read from the bits themselves: compilers throw isnan() away)
const SOUND = 'vec3 sound(vec3 c){ return any(equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))) ? vec3(0.) : c; }';
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }';
// Depth of field and motion blur share these. Anything nearer than uKeep moves with the camera.
const OPTICS = `
  uniform highp sampler2D tDepth; uniform mat4 uInv, uPrev;
  uniform float uNear, uFar, uFocus, uAperture, uKeep, uShutter;
  float dist(float z){ return uNear*uFar/(uFar-z*(uFar-uNear)); }
  float blurAt(float d){ return min(uAperture*abs(1./uFocus-1./d), .012); }
  vec2 moved(vec2 uv, float z, float d){
    if(d < uKeep || uShutter <= 0.) return vec2(0.);
    vec4 w = uInv*vec4(vec3(uv,z)*2.-1.,1.), p = uPrev*vec4(w.xyz/w.w,1.);
    vec2 v = (uv-(p.xy/p.w*.5+.5))*uShutter;
    return v*min(1., .05/max(length(v),1e-5));
  }`;

// Rain on the lens. Each drop is a tiny lens of its own: sharp, upside down, gone again in a moment. Few in the middle, more toward the edges.
const DROPS = `
  uniform float uDrops, uClock, uWide; varying vec2 vUv;
  float dh(vec2 p){ return fract(sin(dot(p,vec2(41.31,289.7)))*24634.6345); }
  vec3 layer(vec2 uv, float n, float slide){
    vec2 g = uv*n, id = floor(g); float k = dh(id+n), beat = uClock*(.35+.3*k)+k*7., turn = floor(beat), age = beat-turn;
    vec2 at = vec2(dh(id+turn),dh(id+turn*1.7+3.))*.5+.25; at.y -= slide*age*age*.35;
    float R = (.06+.13*dh(id-turn))*smoothstep(0.,.06,age)*smoothstep(1.,.75,age), on = step(1.-.34*uDrops*smoothstep(.2,.7,length(uv/vec2(uWide,1.)-.5)),dh(id*1.3+turn*2.1));
    vec2 d = (fract(g)-at)*vec2(1.,.82); float r = length(d);
    float m = on*smoothstep(R,R*.82,r);
    return vec3(-d*m*2.1/n/vec2(uWide,1.), m*(smoothstep(R*.55,R,r)*-.35+smoothstep(R*.4,0.,length(d-vec2(-.35,.4)*R))*.5));
  }
  vec3 lensRain(){ if(uDrops < .01) return vec3(0.); vec2 uv = vUv*vec2(uWide,1.); return layer(uv,6.,1.)+layer(uv+3.3,10.,.3); }`;

// Where two surfaces meet, less light gets in. Worked out from depth alone, at half size, and laid over everything that does not glow by itself
const SOFT = `
  uniform sampler2D tSoft; uniform float uSoft;
  float corner(vec2 uv, vec3 c){ return uSoft < .5 ? 1. : mix(texture2D(tSoft,uv).r, 1., smoothstep(.3,1.3,max(c.r,max(c.g,c.b)))); }`;

export function createPost(renderer) {
  // Packed colour is half the size of the usual float format, which is what slow memory needs
  const packed = renderer.extensions.has('EXT_color_buffer_float');
  const kind = packed ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType };
  const scene = new THREE.WebGLRenderTarget(1, 1, { ...kind, samples: 0 });
  scene.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const soft = () => new THREE.WebGLRenderTarget(1, 1, { ...kind, depthBuffer: false });
  const done = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }); // the finished picture, before smoothing
  const pairOf = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false });
  const nook = pairOf(), calm = pairOf(), streak = soft();
  const half = soft(), down = GLOW.map(soft), up = GLOW.slice(1).map(soft);

  const optics = {
    tDepth: { value: scene.depthTexture }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() },
    uNear: { value: 0.1 }, uFar: { value: 900 }, uFocus: { value: 4 }, uAperture: { value: 0 }, uKeep: { value: 0 }, uShutter: { value: 0 },
  };
  const drops = { uDrops: { value: 0 }, uClock: { value: 0 }, uWide: { value: 1 } };
  const book = { tLut: { value: lut('classic') } }; // which film stock is loaded
  const make = (fragmentShader, uniforms) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false }));

  const corners = { tSoft: { value: calm.texture }, uSoft: { value: 0 } };
  const occlude = make(`
    varying vec2 vUv; uniform vec2 uTan, uTexel; uniform highp sampler2D tDepth; uniform float uNear, uFar;
    float dist(float z){ return uNear*uFar/(uFar-z*(uFar-uNear)); }
    vec3 at(vec2 uv){ float d = dist(texture2D(tDepth,uv).r); return vec3((uv*2.-1.)*uTan*d,-d); }
    void main(){
      vec3 P = at(vUv); float d = -P.z;
      if(d > 170.){ gl_FragColor = vec4(1.,d,0.,1.); return; }
      // The flatter of the two sides each way, so an edge does not bend the surface
      vec3 l = P-at(vUv-vec2(uTexel.x,0.)), r = at(vUv+vec2(uTexel.x,0.))-P, b = P-at(vUv-vec2(0.,uTexel.y)), t = at(vUv+vec2(0.,uTexel.y))-P;
      vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t)+vec3(0.,0.,1e-7));
      float R = clamp(d*.075,.16,4.5), wide = R/(d*uTan.y*2.), sum = 0.;
      // A different turn for each of sixteen neighbours, which the next pass averages away
      ivec2 k = ivec2(gl_FragCoord.xy)&3; float turn = float((k.x*5+k.y*7+k.x*k.y*3)&15)*.3927;
      for(int i=0;i<9;i++){
        float f = (float(i)+.6)/9., a = turn+float(i)*2.39996;
        vec3 v = at(vUv+vec2(cos(a)*uTan.y/uTan.x,sin(a))*f*wide)-P; float q = dot(v,v);
        sum += max(dot(N,v)/sqrt(q+1e-6)-.07,0.)*smoothstep(R*R*1.6,0.,q);
      }
      float shut = clamp(1.-sum/9.*3.4,0.,1.);
      gl_FragColor = vec4(mix(shut,1.,smoothstep(90.,170.,d)),d,0.,1.);
    }`, { tDepth: optics.tDepth, uNear: optics.uNear, uFar: optics.uFar, uTan: { value: new THREE.Vector2(1, 1) }, uTexel: { value: new THREE.Vector2() } });
  const settle = make(`
    varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uTexel;
    void main(){
      float d = texelFetch(tIn,ivec2(gl_FragCoord.xy),0).g, sum = 0., all = 1e-4;
      for(int i=0;i<4;i++){ vec2 s = texture2D(tIn,vUv+(vec2(float(i&1),float(i>>1))*2.-.5)*uTexel).rg; float w = exp(-abs(s.g-d)/(d*.035+.01))+1e-3; sum += s.r*w; all += w; }
      gl_FragColor = vec4(sum/all,d,0.,1.);
    }`, { tIn: { value: nook.texture }, uTexel: { value: new THREE.Vector2() } });

  // Anamorphic flare: the brightest points stretch into long thin lines, as they do through a cinema lens
  const smear = make(`
    varying vec2 vUv; uniform sampler2D tIn; uniform float uStep, uCut; uniform vec3 uTint;
    void main(){
      vec3 sum = vec3(0.); float all = 0.;
      for(int i=-9;i<=9;i++){ float k = float(i), w = exp(-abs(k)*.26); vec3 c = texture2D(tIn,vUv+vec2(k*uStep,0.)).rgb;
        if(uCut > 0.) c *= smoothstep(uCut,uCut*2.,max(c.r,max(c.g,c.b)));
        sum += min(c,vec3(9.))*w; all += w; }
      gl_FragColor = vec4(sum/all*uTint,1.);
    }`, { tIn: { value: null }, uStep: { value: 0.01 }, uCut: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } });
  const flare = smear.material.clone();
  flare.uniforms = { tIn: { value: streak.texture }, uStep: { value: 0.05 }, uCut: { value: 0 }, uTint: { value: new THREE.Vector3(2.2, 3.8, 7.5) } };
  Object.assign(flare, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const throwLine = new FullScreenQuad(flare);

  const lens = make(`
    varying vec2 vUv; uniform sampler2D tScene; uniform vec2 uTexel; uniform float uAspect; uniform int uTaps; ${OPTICS} ${SOUND}
    void main(){
      // Stand on the farthest pixel nearby, so nothing sharp leaks into the blur beside it
      vec2 at = vUv; float z = -1.;
      for(int i=0;i<4;i++){ vec2 q = vUv+(vec2(float(i&1),float(i>>1))-.5)*3.*uTexel; float k = texture2D(tDepth,q).r; if(k > z){ z = k; at = q; } }
      float d = dist(z), coc = blurAt(d); vec2 vel = moved(at,z,d);
      vec3 sum = sound(texture2D(tScene,at).rgb); float total = 1.;
      if(uTaps > 0 && (coc > .0006 || length(vel) > .0008)){
        float n = float(uTaps);
        sum *= .4; total = .4;
        for(int i=0;i<24;i++){
          if(i>=uTaps) break;
          float k = (float(i)+.5)/n, a = float(i)*2.39996, r = sqrt(k);
          vec2 uv = at+vec2(cos(a)/uAspect,sin(a))*r*coc+vel*(fract(float(i)*.618034)-.5);
          float sd = dist(texture2D(tDepth,uv).r);
          // Keep sharp nearby things from smearing into the blur behind them
          float ok = sd < d*.8 ? smoothstep(r*coc*.5,r*coc,blurAt(sd))*step(uKeep,sd) : 1.;
          vec3 c = sound(texture2D(tScene,uv).rgb);
          // Bright points hold together and open up into discs of light
          float g = ok*(1.+min(dot(c,vec3(.33)),3.)*coc*160.);
          sum += c*g; total += g;
        }
      }
      gl_FragColor = vec4(sum/total,1.);
    }`, { ...optics, tScene: { value: scene.texture }, uTexel: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uTaps: { value: 14 } });

  // With the lens off, the half-size picture only feeds the glow: one look per pixel is enough
  const plain = make(`varying vec2 vUv; uniform sampler2D tIn; ${SOUND} void main(){ gl_FragColor = vec4(sound(texture2D(tIn,vUv).rgb),1.); }`, { tIn: { value: scene.texture } });

  // Glow: shrink step by step, then grow back, adding each size on the way
  const shrink = make(`
    varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uTexel; uniform float uFirst;
    vec3 s(float x, float y){ return texture2D(tIn,vUv+vec2(x,y)*uTexel).rgb; }
    void main(){
      vec3 c = s(0.,0.)*.5+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125;
      if(uFirst > .5) c *= smoothstep(.85,.95,dot(c,vec3(.2126,.7152,.0722)));
      gl_FragColor = vec4(c,1.);
    }`, { tIn: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
  const grow = make(`
    varying vec2 vUv; uniform sampler2D tIn, tSame; uniform vec2 uTexel; uniform float uSame, uIn;
    vec3 s(float x, float y){ return texture2D(tIn,vUv+vec2(x,y)*uTexel).rgb; }
    void main(){
      vec3 c = s(0.,0.)*.25+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*.125+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.0625;
      gl_FragColor = vec4(c*uIn+texture2D(tSame,vUv).rgb*uSame,1.);
    }`, { tIn: { value: null }, tSame: { value: null }, uTexel: { value: new THREE.Vector2() }, uSame: { value: 0 }, uIn: { value: 1 } });

  const final = make(`
    uniform sampler2D tScene, tHalf, tGlow; ${DROPS} ${LOOKUP} ${SOFT}
    uniform float uSplit, uExposure, uLens; ${OPTICS}
    vec3 S(vec2 uv){ return texture2D(tScene,uv).rgb; }
    void main(){
      vec3 wet = lensRain(); vec2 at = vUv+wet.xy; vec2 e = vUv-.5; float r = dot(e,e); vec2 off = e*r*uSplit;
      vec3 c = vec3(S(at-off).r,S(at).g,S(at+off).b);
      if(uLens > .5){
        float z = texture2D(tDepth,at).r, d = dist(z);
        float soft = smoothstep(.0011,.003,max(blurAt(d),length(moved(at,z,d))*.5));
        if(soft > 0.) c = mix(c, vec3(texture2D(tHalf,at-off).r,texture2D(tHalf,at).g,texture2D(tHalf,at+off).b), soft);
      }
      c *= corner(at,c);
      c = max(c,0.)+texture2D(tGlow,vUv).rgb*.42;
      c *= 1.+wet.z;
      c *= uExposure*(1.-r*.75);
      c = clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14), 0., 1.);
      c = pow(c, vec3(1./2.2));
      c = grade(c);
      gl_FragColor = vec4(c,1.);
    }`, {
    ...optics, tScene: { value: scene.texture }, tHalf: { value: half.texture }, tGlow: { value: null },
    uSplit: { value: 0 }, uExposure: { value: 1 }, uLens: { value: 1 }, ...drops, ...book, ...corners,
  });
  // Edge smoothing along each edge's own direction (after FXAA), then film grain over the top
  const smooth = make(`
    varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uTexel; uniform float uTime;
    vec3 S(vec2 uv){ return texture2D(tIn,uv).rgb; }
    float Y(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
    void main(){
      vec3 c = S(vUv); float m = Y(c);
      float a = Y(S(vUv+vec2(-1.,-1.)*uTexel)), b = Y(S(vUv+vec2(1.,-1.)*uTexel)), d = Y(S(vUv+vec2(-1.,1.)*uTexel)), e = Y(S(vUv+uTexel));
      float lo = min(m,min(min(a,b),min(d,e))), hi = max(m,max(max(a,b),max(d,e)));
      if(hi-lo > max(.028,hi*.1)){
        vec2 dir = vec2((d+e)-(a+b),(a+d)-(b+e));
        dir = clamp(dir/(min(abs(dir.x),abs(dir.y))+max((a+b+d+e)*.03125,.0078)),-8.,8.)*uTexel;
        vec3 A = .5*(S(vUv-dir/6.)+S(vUv+dir/6.)), B = A*.5+.25*(S(vUv-dir*.5)+S(vUv+dir*.5));
        float l = Y(B); c = l < lo || l > hi ? A : B;
      }
      c += clamp((Y(c)-(a+b+d+e)*.25)*.45,-.07,.07); // bring back fine detail
      float n = fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453)-.5;
      gl_FragColor = vec4(c+n*.02,1.);
    }`, { tIn: { value: done.texture }, uTexel: { value: new THREE.Vector2() }, uTime: { value: 0 } });

  // Grading and edge smoothing in one go, for when the lens is off: same sums, but one full-size picture less to write and read back
  const swift = make(`
    uniform sampler2D tScene, tGlow; ${DROPS} ${LOOKUP} ${SOFT} uniform vec2 uTexel; uniform float uTime, uSplit, uExposure;
    vec3 glow; float gain, nookAt;
    vec3 film(vec3 c){ c = (max(c,0.)*nookAt+glow)*gain; return sqrt(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.)); }
    vec3 S(vec2 uv){ return film(texture2D(tScene,uv).rgb); }
    float Y(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
    void main(){
      vec3 wet = lensRain(); vec2 at = vUv+wet.xy; vec2 o = vUv-.5; float r = dot(o,o); vec2 off = o*r*uSplit;
      glow = texture2D(tGlow,vUv).rgb*.42; gain = uExposure*(1.+wet.z)*(1.-r*.75);
      vec3 mid = texture2D(tScene,at).rgb; nookAt = corner(at,mid); vec3 c = film(mid); float m = Y(c);
      float a = Y(S(at+vec2(-1.,-1.)*uTexel)), b = Y(S(at+vec2(1.,-1.)*uTexel)), d = Y(S(at+vec2(-1.,1.)*uTexel)), e = Y(S(at+uTexel));
      float lo = min(m,min(min(a,b),min(d,e))), hi = max(m,max(max(a,b),max(d,e)));
      vec3 tint = film(vec3(texture2D(tScene,at-off).r,mid.g,texture2D(tScene,at+off).b))-c;
      if(hi-lo > max(.028,hi*.1)){
        vec2 dir = vec2((d+e)-(a+b),(a+d)-(b+e));
        dir = clamp(dir/(min(abs(dir.x),abs(dir.y))+max((a+b+d+e)*.03125,.0078)),-8.,8.)*uTexel;
        vec3 A = .5*(S(at-dir/6.)+S(at+dir/6.)), B = A*.5+.25*(S(at-dir*.5)+S(at+dir*.5));
        float l = Y(B); c = l < lo || l > hi ? A : B;
      }
      c = max(c+tint,0.);
      c = clamp(c+clamp((Y(c)-(a+b+d+e)*.25)*.45,-.07,.07),0.,1.);
      c = pow(c,vec3(2./2.2));
      c = grade(c);
      float n = fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453)-.5;
      gl_FragColor = vec4(c+n*.02,1.);
    }`, {
    tScene: { value: scene.texture }, tGlow: final.material.uniforms.tGlow, uTexel: smooth.material.uniforms.uTexel, uTime: smooth.material.uniforms.uTime,
    uSplit: final.material.uniforms.uSplit, uExposure: final.material.uniforms.uExposure, ...drops, ...book, ...corners,
  });

  // Shafts of light: walk from each point toward the source, counting how much open sky lies on the way. The towers cut the gaps
  const rays = make(`
    varying vec2 vUv; uniform highp sampler2D tDepth; uniform vec2 uAt; uniform vec3 uInk; uniform float uWide;
    void main(){
      vec2 step_ = (uAt-vUv)*.055; float j = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), sum = 0., k = 1.;
      for(int i=0;i<16;i++){
        vec2 p = vUv+step_*(float(i)+j);
        if(p.x > 0. && p.y > 0. && p.x < 1. && p.y < 1.) sum += step(.99999,texture2D(tDepth,p).r)*k*exp(-length((p-uAt)*vec2(uWide,1.))*1.7);
        k *= .94;
      }
      float away = length((vUv-uAt)*vec2(uWide,1.)), own = step(.99999,texture2D(tDepth,vUv).r);
      gl_FragColor = vec4(uInk*sum*.34*exp(-away*.7)*(1.-.7*own),1.);
    }`, { tDepth: optics.tDepth, uAt: { value: new THREE.Vector2() }, uInk: { value: new THREE.Vector3() }, uWide: drops.uWide });
  rays.material.blending = THREE.CustomBlending;
  rays.material.blendSrc = rays.material.blendDst = THREE.OneFactor;
  rays.material.transparent = true;
  const beam = new THREE.Vector3(), Y = rays.material.uniforms;
  const L = lens.material.uniforms, D = shrink.material.uniforms, G = grow.material.uniforms, F = final.material.uniforms, E = smooth.material.uniforms;
  const pass = (quad, target) => { renderer.setRenderTarget(target); quad.render(renderer); };
  const now = new THREE.Matrix4(), last = new THREE.Matrix4(), at = new THREE.Vector3(), was = new THREE.Vector3();
  let fine = false, simple = false; // the soft corners and the flares
  let camera = null, shot, wide = GLOW.length; // how many sizes of glow are drawn
  const matrixOf = (cam, out) => {
    cam.updateMatrixWorld();
    return out.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  };
  return {
    target: scene, grade: F, grain: E.uTime,
    set film(name) { book.tLut.value = lut(name); },
    set easy(on) { wide = on ? 4 : GLOW.length; corners.uSoft.value = !on && fine ? 1 : 0; simple = on; }, // the widest, faintest halos go
    // sheen: rain on the lens. source: { dir, ink } of what throws the shafts of light
    air(cam, time, sheen, source) {
      drops.uClock.value = time; drops.uDrops.value = sheen;
      Y.uInk.value.set(0, 0, 0);
      if (!source || source.ink.lengthSq() < 1e-5) return;
      beam.copy(source.dir).applyQuaternion(cam.quaternion.clone().invert());
      if (beam.z > -0.05) return; // behind us
      beam.multiplyScalar(100).applyMatrix4(cam.projectionMatrix);
      const off = Math.max(Math.abs(beam.x), Math.abs(beam.y));
      Y.uAt.value.set(beam.x * 0.5 + 0.5, beam.y * 0.5 + 0.5);
      Y.uInk.value.copy(source.ink).multiplyScalar(Math.max(0, Math.min(1, (2.2 - off) / 1.1)));
    },
    setSize(w, h, samples, taps, best) {
      fine = best && packed;
      corners.uSoft.value = fine && !simple ? 1 : 0;
      if (scene.samples !== samples) { scene.samples = samples; scene.dispose(); }
      scene.setSize(w, h);
      done.setSize(taps ? w : 1, taps ? h : 1);
      const by = (rt, k) => rt.setSize(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)));
      by(half, 2);
      for (const rt of [nook, calm]) by(rt, fine ? 2 : 64);
      streak.setSize(Math.max(1, Math.round(w / 16)), Math.max(1, Math.round(h / 8)));
      occlude.material.uniforms.uTexel.value.set(1 / nook.width, 1 / nook.height);
      settle.material.uniforms.uTexel.value.set(1 / nook.width, 1 / nook.height);
      down.forEach((rt, i) => by(rt, 4 << i));
      up.forEach((rt, i) => by(rt, 4 << i));
      L.uTexel.value.set(1 / w, 1 / h); E.uTexel.value.set(1 / w, 1 / h);
      L.uAspect.value = drops.uWide.value = w / h;
      L.uTaps.value = taps;
      F.uLens.value = taps ? 1 : 0;
    },
    remember(cam) { shot = cam.userData.shot; matrixOf(cam, last); was.setFromMatrixPosition(cam.matrixWorld); camera = cam; },
    aim(cam, dt, { focus, aperture, keep }) {
      matrixOf(cam, now);
      at.setFromMatrixPosition(cam.matrixWorld);
      // A cut is not a movement
      const cut = cam !== camera || cam.userData.shot !== shot || at.distanceTo(was) > 9 || !(dt > 0);
      optics.uPrev.value.copy(cut ? now : last);
      optics.uInv.value.copy(now).invert();
      optics.uNear.value = cam.near; optics.uFar.value = cam.far;
      optics.uShutter.value = cut ? 0 : Math.min(SHUTTER / dt, 1.5);
      optics.uFocus.value = focus; optics.uAperture.value = aperture; optics.uKeep.value = keep;
      const tan = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom;
      occlude.material.uniforms.uTan.value.set(tan * cam.aspect, tan);
      last.copy(now); was.copy(at); camera = cam; shot = cam.userData.shot;
    },
    // Draw every pass once, for the target it is really used with, so a later change of quality has nothing left to build
    warm() { F.tGlow.value = up[1].texture; pass(rays, up[0]); pass(occlude, nook); pass(settle, calm); smear.material.uniforms.tIn.value = down[0].texture; pass(smear, streak); pass(throwLine, up[0]); F.tGlow.value = up[0].texture; pass(lens, half); pass(plain, half); pass(final, done); pass(smooth, null); pass(swift, null); },
    render(world, cam) {
      renderer.setRenderTarget(scene);
      renderer.render(world, cam);
      renderer.autoClear = false; // every pass below paints its whole target
      if (corners.uSoft.value) { pass(occlude, nook); pass(settle, calm); }
      pass(F.uLens.value ? lens : plain, half);
      let from = half;
      down.slice(0, wide).forEach((rt, i) => {
        D.tIn.value = from.texture; D.uTexel.value.set(1 / from.width, 1 / from.height); D.uFirst.value = i ? 0 : 1;
        pass(shrink, rt);
        from = rt;
      });
      for (let i = wide - 2; i >= 0; i--) {
        G.tIn.value = from.texture; G.uTexel.value.set(1 / from.width, 1 / from.height); G.uIn.value = i === wide - 2 ? (wide < GLOW.length ? 1.3 : GLOW[i + 1]) : 1;
        G.tSame.value = down[i].texture; G.uSame.value = GLOW[i];
        pass(grow, up[i]);
        from = up[i];
      }
      if (Y.uInk.value.lengthSq() > 1e-6) pass(rays, from);
      if (!simple) {
        const m = smear.material.uniforms;
        m.tIn.value = down[0].texture; m.uStep.value = 0.0075; m.uCut.value = 0.9;
        pass(smear, streak);
        pass(throwLine, from);
      }
      F.tGlow.value = from.texture;
      if (F.uLens.value) { pass(final, done); pass(smooth, null); } else pass(swift, null);
      renderer.autoClear = true;
    },
  };
}
