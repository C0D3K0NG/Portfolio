// Things that break: glass, panels and sparks thrown out from one point. Each burst is worked out once; the graphics chip flies the pieces.
import * as THREE from 'three';

const SLOTS = 3;
export function createShatter(low, u) {
  const EACH = low ? 50 : 190, n = EACH * SLOTS;
  const g = new THREE.InstancedBufferGeometry(), tri = new Float32Array([-1, -0.7, 0, 1, -0.4, 0, 0.1, 1, 0]);
  g.setAttribute('position', new THREE.BufferAttribute(tri, 3));
  const A = { from: 4, go: 4, spin: 4, ink: 4 }, data = {};
  for (const [k, s] of Object.entries(A)) { data[k] = new Float32Array(n * s); g.setAttribute(k, new THREE.InstancedBufferAttribute(data[k], s)); }
  data.from.fill(-99);
  g.instanceCount = n;
  const now = { value: 0 };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uNow: now, uFlash: u.uFlash }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 from, go, spin, ink; uniform float uNow; varying vec3 vN, vV; varying vec4 vInk; varying float vAge;
      void main(){
        float a = uNow-from.w; vAge = a/go.w; vInk = ink; bool spark = ink.w > 1.5;
        if(a < 0. || vAge > 1.){ gl_Position = vec4(2.,2.,2.,1.); return; }
        float slow = spark ? 3. : 1.1, way = (1.-exp(-a*slow))/slow;
        vec3 at = from.xyz+go.xyz*way+vec3(0.,-(spark ? 3. : 6.5)*a*a,0.), p = position*spin.w*smoothstep(2.,11.,distance(cameraPosition,at)), N = vec3(0.,0.,1.);
        vec3 ax = normalize(spin.xyz+1e-4); float w = length(spin.xyz)*a, c = cos(w), s = sin(w);
        if(spark){
          // A spark is a short streak along its own flight
          vec3 dir = normalize(go.xyz*exp(-a*slow)-vec3(0.,6.*a,0.)), side = normalize(cross(dir,cameraPosition-at)+1e-5);
          p = dir*position.y*.55*(1.-vAge)+side*position.x*.035; N = side;
        } else { p = p*c+cross(ax,p)*s+ax*dot(ax,p)*(1.-c); N = N*c+cross(ax,N)*s+ax*dot(ax,N)*(1.-c); }
        vN = N; vec3 wp = at+p; vV = cameraPosition-wp;
        gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader: `varying vec3 vN, vV; varying vec4 vInk; varying float vAge; uniform float uFlash;
      void main(){
        vec3 V = normalize(vV), N = normalize(vN); float f = abs(dot(N,V)), glint = pow(max(abs(dot(reflect(-V,N),normalize(vec3(.4,.8,-.35)))),0.),18.);
        float fade = smoothstep(1.,.7,vAge);
        vec4 c = vInk.w > 1.5 ? vec4(vInk.rgb*3.2*(1.-vAge),1.) : vInk.w > .5 ? vec4(vec3(.05,.1,.13)+vec3(.35,.5,.6)*pow(1.-f,3.)+vec3(1.6,1.75,1.9)*glint, .3+.7*glint+.3*(1.-f)) : vec4(vInk.rgb*(.25+.75*f)+.5*glint,1.);
        gl_FragColor = vec4(c.rgb+uFlash*.2,c.a*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  let slot = 0, last = -9;
  const R = (k = 1) => (Math.random() - 0.5) * 2 * k;
  return {
    mesh,
    // at: middle. size: [w, h, d] of what broke. go: how he was moving. ink: its colour, or null for plain glass. much: 0 to 1
    burst(time, at, size, go, ink, much = 1) {
      last = time;
      const start = slot++ % SLOTS * EACH;
      for (let i = 0; i < EACH; i++) {
        const j = (start + i) * 4, off = i > EACH * much, spark = i % 4 === 0, glass = !ink || i % 3 === 0;
        const x = R(size[0] / 2), y = R(size[1] / 2), z = R(size[2] / 2), near = Math.exp(-Math.hypot(x, y) * 0.16);
        data.from.set([at[0] + x * (spark ? 0.3 : 1), at[1] + y * (spark ? 0.3 : 1), at[2] + z, off ? -99 : time], j);
        const push = spark ? 1.5 : 0.35 + 0.75 * near;
        data.go.set([go[0] * 0.5 * push + x * 0.9 + R(spark ? 13 : 4), go[1] * 0.35 * push + y * 0.7 + R(spark ? 11 : 4) + 2.5, go[2] * push + R(spark ? 12 : 5), spark ? 0.5 + Math.random() * 0.5 : 1.1 + Math.random() * 1.2], j);
        data.spin.set([R(9), R(9), R(9), (0.07 + Math.random() ** 3 * 0.62) * (size[0] > 6 ? 1 : 0.6)], j);
        const c = spark ? (Math.random() < 0.5 ? [1, 0.62, 0.22] : Math.random() < 0.5 ? [1, 0.2, 0.2] : [0.3, 0.45, 1]) : ink ?? [0, 0, 0];
        data.ink.set([...c, spark ? 2 : glass ? 1 : 0], j);
      }
      for (const k of Object.keys(A)) g.attributes[k].needsUpdate = true;
    },
    update(time) { now.value = time; mesh.visible = time - last < 2.4 && time >= last; },
  };
}
