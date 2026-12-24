// Camera lens: depth of field and motion blur in one gather pass.
// Anything nearer than uKeep travels with the camera (the falling hero), so it stays sharp.
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const SHUTTER = 0.011; // seconds the virtual shutter stays open

export function createLens() {
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, tDepth: { value: null },
      uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() },
      uNear: { value: 0.1 }, uFar: { value: 900 }, uAspect: { value: 1.7 },
      uFocus: { value: 4 }, uAperture: { value: 0 }, uKeep: { value: 0 }, uShutter: { value: 0 }, uTaps: { value: 24 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D tDiffuse; uniform highp sampler2D tDepth; uniform mat4 uInv, uPrev;
      uniform float uNear, uFar, uAspect, uFocus, uAperture, uKeep, uShutter; uniform int uTaps;
      float dist(float z){ return uNear*uFar/(uFar-z*(uFar-uNear)); }
      float blurAt(float d){ return min(uAperture*abs(1./uFocus-1./d), .012); }
      void main(){
        float z = texture2D(tDepth,vUv).r, d = dist(z);
        vec4 w = uInv*vec4(vec3(vUv,z)*2.-1.,1.);
        vec4 p = uPrev*vec4(w.xyz/w.w,1.);
        vec2 vel = d < uKeep ? vec2(0.) : (vUv-(p.xy/p.w*.5+.5))*uShutter;
        vel *= min(1., .05/max(length(vel),1e-5));
        float coc = blurAt(d);
        vec3 sum = texture2D(tDiffuse,vUv).rgb; float total = 1.;
        if(coc > .0006 || length(vel) > .0008){
          float n = float(uTaps);
          sum *= .4; total = .4;
          for(int i=0;i<24;i++){
            if(i>=uTaps) break;
            float k = (float(i)+.5)/n, a = float(i)*2.39996, r = sqrt(k);
            vec2 disc = vec2(cos(a)/uAspect,sin(a))*r*coc;
            vec2 uv = vUv+disc+vel*(fract(float(i)*.618034)-.5);
            float sd = dist(texture2D(tDepth,uv).r);
            // Keep sharp nearby things from smearing into the blur behind them
            float ok = sd < d*.8 ? smoothstep(r*coc*.5,r*coc,blurAt(sd))*step(uKeep,sd) : 1.;
            vec3 c = texture2D(tDiffuse,uv).rgb;
            // Bright points hold together and open up into discs of light
            float g = ok*(1.+min(dot(c,vec3(.33)),3.)*coc*160.);
            sum += c*g; total += g;
          }
        }
        gl_FragColor = vec4(sum/total,1.);
      }`,
  });
  const u = pass.uniforms;
  const now = new THREE.Matrix4(), last = new THREE.Matrix4(), at = new THREE.Vector3(), was = new THREE.Vector3();
  let camera = null, shot;
  const matrixOf = (cam, out) => {
    cam.updateMatrixWorld();
    return out.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  };
  pass.remember = (cam) => { shot = cam.userData.shot; matrixOf(cam, last); was.setFromMatrixPosition(cam.matrixWorld); camera = cam; };
  pass.aim = (cam, dt, { focus, aperture, keep }) => {
    matrixOf(cam, now);
    at.setFromMatrixPosition(cam.matrixWorld);
    // A cut is not a movement
    const cut = cam !== camera || cam.userData.shot !== shot || at.distanceTo(was) > 9 || !(dt > 0);
    u.uPrev.value.copy(cut ? now : last);
    u.uInv.value.copy(now).invert();
    u.uNear.value = cam.near; u.uFar.value = cam.far; u.uAspect.value = cam.aspect;
    u.uShutter.value = cut ? 0 : Math.min(SHUTTER / dt, 1.5);
    u.uFocus.value = focus; u.uAperture.value = aperture; u.uKeep.value = keep;
    last.copy(now); was.copy(at); camera = cam;
  };
  const draw = pass.render.bind(pass);
  pass.render = (r, write, read, ...rest) => {
    u.tDepth.value = read.depthTexture;
    draw(r, write, read, ...rest);
  };
  return pass;
}
