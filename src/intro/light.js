// How the city takes light: one shadow map for the whole avenue, glass and water that mirror the street, and neon that colours what hangs beside it.
// The towers never move, so their shadows are drawn once and kept. Only a lightning strike asks for new ones.
import * as THREE from 'three';

export const SUN = new THREE.Vector3(0.44, 0.82, 0.36).normalize(); // high over the roofs, so its edge falls across the walls he swings past
const NEONS = 2;

export function lightUniforms(u) {
  const none = { value: null };
  Object.assign(u, {
    uShade: { ...none }, uStrikeShade: { ...none }, uSun: { value: new THREE.Matrix4() }, uStrike: { value: new THREE.Matrix4() },
    uSunDir: { value: SUN }, uSunInk: { value: new THREE.Vector3() }, uStrikeDir: { value: new THREE.Vector3(0, 1, 0) }, uWrap: { value: 0 }, uWet: { value: 1 },
    uNeon: { value: Array.from({ length: NEONS }, () => new THREE.Vector4()) }, uNeonInk: { value: Array.from({ length: NEONS }, () => new THREE.Vector3()) },
  });
}

// For the walls and the road. Needs uFlash, uLow, uHigh and haze() above it.
export const LIT = `
  uniform highp sampler2DShadow uShade, uStrikeShade; uniform mat4 uSun, uStrike; uniform vec3 uSunDir, uSunInk, uStrikeDir, uLow, uHigh; uniform float uWrap, uWet;
  uniform vec4 uNeon[${NEONS}]; uniform vec3 uNeonInk[${NEONS}];
  float lh(vec2 p){ return fract(sin(dot(p,vec2(41.31,289.7)))*24634.6345); }
  // 1 in the light, 0 in shadow
  float shadeAt(highp sampler2DShadow map, mat4 to, vec3 at, vec3 n){
    vec3 p = at;
    if(uWrap > 0.) p.z -= floor(p.z/uWrap)*uWrap;
    vec3 s = (to*vec4(p+n*.8,1.)).xyz*.5+.5;
    if(s.x<0.||s.y<0.||s.x>1.||s.y>1.) return .5;
    #ifdef LIGHT
    return texture(map, s);
    #else
    if(distance(cameraPosition,at) > 90.) return texture(map, s); // too far off to see a softer edge
    // A soft edge: eight looks spread over a disc about a metre wide
    vec2 e = 2.3/vec2(textureSize(map,0)); float sum = 0.;
    for(int i=0;i<8;i++){ float k = float(i), a = k*2.39996+.4; sum += texture(map, s+vec3(vec2(cos(a),sin(a))*sqrt((k+.5)*.125)*e,0.)); }
    return sum*.125;
    #endif
  }
  float sunAt(vec3 p, vec3 n){ return dot(n,uSunDir) > 0. ? shadeAt(uShade,uSun,p,n) : 0.; }
  float strikeOn(vec3 p, vec3 n){ return uFlash > .01 && dot(n,uStrikeDir) > 0. ? shadeAt(uStrikeShade,uStrike,p,n) : 0.; }
  // The highlight of a surface with the given roughness (GGX)
  float shine(vec3 n, vec3 v, vec3 l, float rough){
    vec3 h = normalize(l+v); float a = rough*rough, a2 = a*a, d = max(dot(n,h),0.); d = d*d*(a2-1.)+1.;
    float nl = max(dot(n,l),0.), nv = max(dot(n,v),.05), k = (rough+1.)*(rough+1.)*.125;
    return a2/(3.1416*d*d)*nl/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k));
  }
  float fresnel(float base, float c){ c = 1.-c; float c2 = c*c; return base+(1.-base)*c2*c2*c; }
  // What a ray meets when it leaves a pane or a puddle: lit windows over the way, the glowing street, or the sky. along: which axis the far wall runs. ang: how wide one pixel sees
  vec3 mirror(vec3 p, vec3 r, float t, float alongZ, float ang, float from){
    vec3 q = p+r*t;
    if(q.y < 0.){ t *= p.y/max(p.y-q.y,.01); return thin(vec3(.21,.1,.042), t, 0.); }
    float top = 104.+34.*(lh(vec2(floor((alongZ > .5 ? q.z : q.x)/29.+.5),alongZ > .5 ? sign(r.x) : 7.))-.4);
    if(q.y > top) return mix(uLow, uHigh, smoothstep(0.,.6,r.y))*1.15;
    vec2 g = vec2(alongZ > .5 ? q.z : q.x, q.y)/vec2(2.3,3.4), id = floor(g), f = abs(fract(g)-.5), aa = vec2(ang*(from+t))/vec2(2.3,3.4)+.02;
    vec2 e = smoothstep(.34+aa,.34-aa,f);
    float far = clamp(max(aa.x,aa.y)*2.-.4,0.,1.), lit = step(.76,lh(id+sign(r.x)*17.));
    vec3 warm = mix(vec3(1.,.66,.36),vec3(.6,.85,.95),step(.8,lh(id+3.)))*(.35+.75*lh(id+9.));
    vec3 c = vec3(.012,.022,.027)+vec3(.1,.045,.016)*exp(-q.y/26.)+warm*mix(lit*e.x*e.y,.1,far)*1.5;
    return thin(c, t, q.y);
  }
  // Neon on the wall behind and around each sign
  vec3 neonOn(vec3 p, vec3 n){
    if(uNeon[0].w <= 0.) return vec3(0.);
    vec3 c = vec3(0.);
    #ifndef LIGHT
    for(int i=0;i<${NEONS};i++) if(uNeon[i].w > 0.){
      vec3 l = uNeon[i].xyz-p; float d2 = dot(l,l);
      if(d2 < 1600.){ l *= inversesqrt(d2+.01); c += uNeonInk[i]*uNeon[i].w*max(dot(n,l)*.85+.15,0.)*clamp(l.z*1.3+.35,0.,1.)*smoothstep(1600.,200.,d2)/(1.+d2*.024); }
    }
    #endif
    return c;
  }`;

// Shadow maps. casters: instanced meshes to copy. lots: the endless street, whose pattern repeats every wrap metres.
export function createShade(low, u, city, runway) {
  const size = low ? [512, 1024] : [1024, 2048], view = new THREE.OrthographicCamera(), scene = new THREE.Scene(), v = new THREE.Vector3(), depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const target = (k = 1) => {
    const [w, h] = size.map((n) => n * k), t = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: false });
    const d = (t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType));
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    return t;
  };
  const copy = (mesh, z = 0) => {
    const all = [];
    mesh.traverse((o) => {
      if (!o.isInstancedMesh) return;
      const m = new THREE.InstancedMesh(o.geometry, depth, 0);
      m.instanceMatrix = o.instanceMatrix; m.count = o.count; m.frustumCulled = false; m.position.z = z;
      all.push(m);
    });
    return all;
  };
  const sets = {
    city: { meshes: copy(city), box: new THREE.Box3(new THREE.Vector3(-110, 0, -105), new THREE.Vector3(110, 215, 560)), wrap: 0 },
    game: { meshes: [-1, 0, 1].flatMap((i) => copy(runway.mesh, i * runway.length)), box: new THREE.Box3(new THREE.Vector3(-90, 0, -12), new THREE.Vector3(90, 200, runway.length + 12)), wrap: runway.length },
  };
  const sun = target(), bolt = target(low ? 1 : 0.5);
  function bake(renderer, set, dir, to, matrix) {
    const { box, meshes } = sets[set], mid = box.getCenter(new THREE.Vector3());
    view.up.set(0, 0, 1); // the long side of the picture runs along the avenue
    view.position.copy(mid).addScaledVector(dir, 600);
    view.lookAt(mid);
    view.updateMatrixWorld();
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate();
    for (let i = 0; i < 8; i++) { v.set(...['x', 'y', 'z'].map((k, j) => box[(i >> j) & 1 ? 'max' : 'min'][k])).applyMatrix4(view.matrixWorldInverse); lo.min(v); hi.max(v); }
    Object.assign(view, { left: lo.x, right: hi.x, bottom: lo.y, top: hi.y, near: 1, far: 1400 });
    view.updateProjectionMatrix();
    matrix.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
    scene.clear();
    scene.add(...meshes);
    const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(to);
    renderer.clear();
    renderer.render(scene, view);
    renderer.setRenderTarget(was);
    renderer.shadowMap.autoUpdate = auto;
  }
  let have = '', struck = 0;
  u.uShade.value = sun.depthTexture;
  u.uStrikeShade.value = bolt.depthTexture;
  return {
    // Draws only what changed since the last frame
    prepare(renderer, game, strike, dir) {
      const set = game ? 'game' : 'city';
      if (have !== set) {
        // The lightning's map must exist before the first strike too, or nothing that reads it can be drawn
        if (!have) { u.uStrikeDir.value.copy(SUN); bake(renderer, set, SUN, bolt, u.uStrike.value); }
        bake(renderer, set, SUN, sun, u.uSun.value);
        have = set;
        struck = 0;
      }
      u.uWrap.value = sets[set].wrap;
      if (strike && strike !== struck) {
        struck = strike;
        u.uStrikeDir.value.copy(dir).setY(0.62).normalize(); // over the roofs, or the whole street would lie in shadow
        bake(renderer, set, u.uStrikeDir.value, bolt, u.uStrike.value);
      }
    },
    forget() { have = ''; struck = 0; },
  };
}
