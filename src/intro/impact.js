// Where he comes down in the last scene: the stone cracks, the water on it jumps outward, and chips fly.
import * as THREE from 'three';
import { seeded } from './util.js';

const WIDE = 5.2, HIGH = 1.3, DEEP = 0.8; // the stretch of ledge that can crack: as high and deep as the ledge itself
export function createImpact(low) {
  const u = { uAge: { value: -1 }, uPix: { value: 0.0015 } }, group = new THREE.Group(), rnd = seeded(41);
  const crackMat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      varying vec3 vP, vN; uniform float uAge;
      vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
      // How far a point is from the nearest crack, where the stone broke into pieces
      float split(vec2 p){
        vec2 i = floor(p), f = fract(p), near, off; float best = 9., edge = 9.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y), r = g+h2(i+g)*.9-f; float d = dot(r,r); if(d < best){ best = d; near = r; off = g; } }
        for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec2 g = off+vec2(x,y), r = g+h2(i+g)*.9-f; if(dot(near-r,near-r) > 1e-5) edge = min(edge, dot(.5*(near+r),normalize(r-near))); }
        return edge;
      }
      void main(){
        // The faces unfolded into one sheet, so a crack runs on over the edge
        vec2 p = abs(vN.y) > .5 ? vP.xz : vec2(vP.x, sign(vP.z)*(${(DEEP / 2).toFixed(2)}+${(HIGH / 2).toFixed(2)}-vP.y));
        if(vN.y < -.5 || abs(vN.x) > .5) discard;
        p += (vec2(sin(p.y*23.+sin(p.x*41.)*1.3),sin(p.x*19.+sin(p.y*37.)*1.3)))*.022+(h2(floor(p*70.))-.5)*.004; // broken, not drawn
        float r = length(p), turn = atan(p.y,p.x);
        // Broken small under his feet, in longer pieces further out
        float e = split(p*mix(5.5,2.4,smoothstep(.1,.9,r))+3.)/mix(5.5,2.4,smoothstep(.1,.9,r));
        float reach = 1.35+.65*sin(turn*5.+1.)*sin(turn*3.+.4), grown = smoothstep(0.,.25,min(reach,uAge*11.)-r);
        float w = (.0035+.009*exp(-r*2.2))*(.55+.9*h2(floor(p*3.)+7.).x)*grown, a = fwidth(e)*.8;
        float gap = smoothstep(w+a,w-a*.5,e)*grown, lip = smoothstep(w+.007+a,w+.002,e)*grown*(1.-gap);
        // Hot gold in the depths, going out
        vec3 c = mix(vec3(.004,.005,.007), vec3(2.6,1.15,.25), exp(-uAge*1.5)*smoothstep(1.1,.0,r));
        c = mix(vec3(.3,.36,.4), c, gap);
        gl_FragColor = vec4(mix(vec3(.02),c,step(.01,gap+lip)), max(gap*.95,lip*.28));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const crack = new THREE.Mesh(new THREE.BoxGeometry(WIDE, HIGH, DEEP), crackMat);
  crack.position.set(0, -HIGH / 2, -0.2);

  // A ring of water running out over the stone, and a second over the roof below
  const ringMat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.)).xyz-(modelMatrix*vec4(0.,0.,0.,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      varying vec3 vP; uniform float uAge;
      void main(){
        float r = length(vP.xz), t = atan(vP.z,vP.x), front = 5.4*(1.-exp(-uAge*2.6))+.06*sin(t*13.)+.05*sin(t*29.+2.);
        float d = r-front, wave = smoothstep(.02,.0,d)*exp(min(d,0.)*9.)+.5*smoothstep(.05,.0,abs(d+.42))+.3*smoothstep(.04,.0,abs(d+.75));
        gl_FragColor = vec4(vec3(.42,.6,.7)*wave*exp(-uAge*2.4)*step(0.,uAge)*.9, 1.);
      }`,
  });
  const over = new THREE.Mesh(new THREE.PlaneGeometry(9, DEEP).rotateX(-Math.PI / 2), ringMat), under = new THREE.Mesh(new THREE.PlaneGeometry(12, 6).rotateX(-Math.PI / 2).translate(0, 0, 0), ringMat);
  over.position.set(0, 0.012, -0.2);
  under.position.set(0, -0.985, -3.6);

  // Drops thrown up in a crown, and chips of stone among them
  const count = low ? 130 : 320, drops = new THREE.InstancedBufferGeometry();
  drops.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  drops.setIndex([0, 1, 2, 0, 2, 3]);
  drops.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, rnd), 4));
  drops.instanceCount = count;
  const dropMat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec4 seed; uniform float uAge, uPix; varying vec2 vQ; varying float vStone, vA;
      void main(){
        vStone = step(.8,seed.w); float a = seed.x*6.2832, out_ = 1.4+3.8*seed.y, up = 2.+3.4*seed.z*(1.-.3*seed.y);
        vec3 v = vec3(cos(a)*out_, up, sin(a)*out_), p = vec3(cos(a),0.,sin(a))*.22+v*uAge*exp(-uAge*.5)+vec3(0.,-4.9*uAge*uAge,0.);
        vec3 now = v+vec3(0.,-9.8*uAge,0.);
        vec4 m = modelViewMatrix*vec4(p,1.); vec2 along = normalize((modelViewMatrix*vec4(now,0.)).xy+1e-5);
        float size = mix(.0035+.0075*pow(fract(seed.w*7.),2.),.007+.02*fract(seed.w*31.),vStone), w = max(size,uPix*-m.z*.7), len = mix(w+.0065*length(now),w,vStone);
        vec2 turn = vStone > .5 ? vec2(cos(uAge*20.*(seed.y-.5)+a),sin(uAge*20.*(seed.y-.5)+a)) : along;
        m.xy += turn*position.y*len+vec2(-turn.y,turn.x)*position.x*w;
        vQ = position.xy; vA = min(1.,size/w)*step(0.,uAge)*smoothstep(1.7,1.1,uAge)*step(-1.2,p.y);
        gl_Position = projectionMatrix*m;
      }`,
    fragmentShader: `
      varying vec2 vQ; varying float vStone, vA;
      void main(){
        float r = length(vQ), drop = smoothstep(1.,.5,r)*(.35+.9*smoothstep(.5,0.,length(vQ-vec2(-.2,.3)))), a = mix(drop*.75,step(max(abs(vQ.x)*.9+abs(vQ.y)*.35,abs(vQ.y)),.8),vStone)*vA;
        gl_FragColor = vec4(mix(vec3(.62,.8,.92),vec3(.09,.1,.11)*(1.2+vQ.y),vStone), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const spray = new THREE.Mesh(drops, dropMat);
  for (const m of [crack, over, under, spray]) { m.frustumCulled = false; group.add(m); }
  crack.renderOrder = 1; over.renderOrder = under.renderOrder = 2; spray.renderOrder = 21;
  group.visible = false;
  return {
    group,
    // since: seconds after his feet touch. calm: only what is left behind
    update(at, since, calm, camera) {
      group.visible = calm || since > 0;
      group.position.copy(at);
      u.uAge.value = calm ? 30 : since;
      u.uPix.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(400, innerHeight);
      over.visible = under.visible = spray.visible = !calm && since < 2;
    },
  };
}
