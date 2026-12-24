import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { createRoom } from './room.js';
import { createCity } from './city.js';
import { loadHero } from './hero.js';
import { createLens } from './lens.js';
import { createAudio } from './audio.js';
import { ramp, clamp, lerp } from './util.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const el = {
  canvas: $('#stage'), loader: $('#loader'), black: $('#black'), knock: $('#knock'), title: $('#title'),
  skip: $('#skip'), sound: $('#sound'), replay: $('#replay'), left: $('#thread-l'), right: $('#thread-r'), svg: $('#thread'),
};
const words = [...document.querySelectorAll('#loader .w')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const low = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = {
  get: () => { try { return localStorage.getItem('intro-seen'); } catch { return null; } },
  set: () => { try { localStorage.setItem('intro-seen', '1'); } catch { /* private mode */ } },
};

const CUT = 6.45; // room to rooftop
const TITLE = 11.6; // cut to black before the name
const END = 14.8;
const audio = createAudio();

// The buttons are on screen from the first moment, so they must work while loading too
let skipped = false, skipNow = null;
el.skip.onclick = () => {
  skipped = true;
  if (skipNow) skipNow();
  else el.skip.textContent = 'Skipping…';
};
el.sound.onclick = () => {
  const on = audio.toggle();
  el.sound.setAttribute('aria-pressed', on);
  el.sound.textContent = on ? 'Sound on' : 'Sound off';
};
addEventListener('keydown', (e) => e.key === 'Escape' && el.skip.click());

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/* ---------- Loader: the thread is the progress bar ---------- */
let progress = 0, shown = 0, snapAt = 0, loaderDone = false, drawnAt = 0;
const mark = (n) => performance.mark('intro:' + n);
function drawLoader(now) {
  if (loaderDone) return;
  const W = innerWidth, H = 120, y = 60;
  el.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (!snapAt) {
    // At least 2.4 seconds end to end, so the line can be read
    shown = Math.min(progress, shown + Math.min(now - (drawnAt || now), 300) / 2400);
    drawnAt = now;
    const x = W * shown;
    // Pulls tight and trembles just before it breaks
    const tremble = shown > 0.93 ? Math.sin(now * 0.09) * 3 * ((shown - 0.93) / 0.07) : 0;
    const sag = 16 * (1 - shown);
    el.left.setAttribute('d', `M0 ${y} Q${x / 2} ${y + sag + tremble} ${x} ${y}`);
    el.right.setAttribute('d', '');
    words.forEach((w, i) => w.classList.toggle('lit', shown > (i + 0.5) / (words.length + 0.6)));
  } else {
    const k = clamp((now - snapAt) / 420), e = 1 - (1 - k) ** 3;
    const reach = (W / 2) * (1 - e), whip = Math.sin(k * 9) * 46 * (1 - k);
    el.left.setAttribute('d', `M0 ${y} Q${reach * 0.6} ${y + whip} ${reach} ${y - whip}`);
    el.right.setAttribute('d', `M${W} ${y} Q${W - reach * 0.6} ${y - whip} ${W - reach} ${y + whip}`);
  }
  requestAnimationFrame(drawLoader);
}

/* ---------- Image-based light: a dark sky over a glowing city ---------- */
function nightLight(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec3 c = mix(vec3(.5,.2,.07), vec3(.05,.13,.16), smoothstep(-.5,.12,vP.y));
        c = mix(c, vec3(.03,.075,.1), smoothstep(.1,.9,vP.y));
        c += vec3(.75,1.1,1.2)*smoothstep(.75,.98,dot(vP,normalize(vec3(-.6,.65,.5))));
        vec2 g = vec2(atan(vP.x,vP.z)*7., vP.y*13.);
        float win = step(.7,h(floor(g)))*step(abs(vP.y),.42);
        c += win*mix(vec3(2.2,1.1,.42), vec3(.7,1.3,1.4), step(.7,h(floor(g)+3.)));
        gl_FragColor = vec4(c,1.);
      }`,
  })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(scene, 0.03).texture;
  pmrem.dispose();
  return map;
}

/* ---------- Renderer ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: low, powerPreference: 'high-performance' });
} catch {
  // No WebGL: go straight to a readable title over a plain night gradient
  root.classList.add('no-gl', 'ready');
}
if (renderer) start().catch((e) => {
  // Never leave a visitor stuck on the loader
  console.error(e);
  loaderDone = true;
  root.classList.add('no-gl', 'ready');
  root.classList.remove('playing');
});

async function start() {
  requestAnimationFrame(drawLoader);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // Quality steps: pixels per frame, edge smoothing samples, glow, lens blur samples
  const LEVELS = [[2.3e6, 4, true, 24], [1.5e6, 2, true, 14], [0.95e6, 0, true, 8], [0.6e6, 0, false, 0]];
  let level = low ? 2 : 0;

  mark('start');
  progress = 0.25;
  await loadHero(import.meta.env.BASE_URL);
  const env = nightLight(renderer);
  const room = createRoom(low, env);
  mark('room');
  progress = 0.45;
  await wait(30);
  const city = createCity(low, env);
  renderer.shadowMap.enabled = !low;
  city.onStrike = (near) => audio.thunder(near);
  mark('city');
  progress = 0.6;

  let composer, renderPass, grade, bloom, lens;
  if (!low) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    for (const rt of [composer.renderTarget1, composer.renderTarget2]) rt.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    renderPass = new RenderPass(room.scene, room.camera);
    grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uSplit: { value: 0 }, uExposure: { value: 1 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`,
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uSplit, uExposure;
        void main(){
          vec2 d = vUv-.5; float r = dot(d,d);
          vec3 c = vec3(texture2D(tDiffuse,vUv-d*r*uSplit).r, texture2D(tDiffuse,vUv).g, texture2D(tDiffuse,vUv+d*r*uSplit).b);
          c *= uExposure*(1.-r*.75);
          c = clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14), 0., 1.);
          c = pow(c, vec3(1./2.2));
          // Film grade: teal shadows, amber highlights, gentle contrast, richer midtones
          float l = dot(c, vec3(.2126,.7152,.0722));
          c += (1.-smoothstep(0.,.45,l))*vec3(-.012,.008,.014)*smoothstep(0.,.08,l);
          c *= mix(vec3(1.), vec3(1.06,1.,.9), smoothstep(.35,.95,l));
          c = mix(c, c*c*(3.-2.*c), .3);
          c = mix(vec3(dot(c, vec3(.2126,.7152,.0722))), c, .9);
          float n = fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453)-.5;
          c += n*.028;
          gl_FragColor = vec4(c,1.);
        }`,
    });
    composer.addPass(renderPass);
    lens = createLens();
    composer.addPass(lens);
    // Glow is soft by nature, so half resolution looks the same at a quarter of the cost
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.6, 0.85);
    const size = bloom.setSize.bind(bloom);
    bloom.setSize = (w, h) => size(w / 2, h / 2);
    composer.addPass(bloom);
    composer.addPass(grade);
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    const [budget, samples, glow, taps] = LEVELS[level];
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(budget / (w * h)));
    if (composer) {
      bloom.enabled = glow;
      lens.enabled = taps > 0;
      lens.uniforms.uTaps.value = taps;
      for (const rt of [composer.renderTarget1, composer.renderTarget2]) if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); }
    }
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(dpr);
    composer?.setSize(w, h);
    for (const s of [room, city]) s.camera.aspect = w / h;
    room.camera.fov = w < h ? 58 : 38;
    room.camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  /* ---------- One clock drives every shot ---------- */
  let frozen = false, t = 0, time = 0, playing = false, last = 0, scroll = 0, finished = false;
  const cues = [
    [3.9, 'thunder'], [4.5, 'wind'], [6.5, 'drone'], [8.5, 'rush'], [10.2, 'heart'], [10.8, 'heart'],
    [11.2, 'whip'], [12.05, 'hit'],
  ];

  // Where each shot focuses, how shallow it is, and what moves along with the camera
  function focusPull() {
    if (t < 4.4) return { focus: lerp(3.4, 5.6, ramp(t, 2.6, 3.7)), aperture: 0.032, keep: 0 };
    if (t < CUT) return { focus: room.subject, aperture: lerp(0.032, 0.012, ramp(t, 4.95, 5.95)), keep: 0 };
    // In the air, stay on him: the city streaks past while he holds still
    if (t < TITLE) return { focus: city.subject, aperture: 0.021 * (1 - ramp(t, 11.18, 11.3)), keep: city.camera.userData.shot > 1 ? city.subject + 1.3 : 0 };
    // Ease from the skyline onto him as the ride begins
    return { focus: lerp(90, 6.2, ramp(scroll, 0.01, 0.08)), aperture: lerp(0.03, 0.017, ramp(scroll, 0.01, 0.08)), keep: 7.6 };
  }

  function render(dt = 0) {
    const inRoom = t < CUT;
    const shot = inRoom ? room : city;
    shot.update(t, time, scroll);
    // Lift exposure while the city is only visible through the letters
    renderer.toneMappingExposure = inRoom ? 1.25 : t < TITLE ? 1.25 : lerp(4.2, 1.3, ramp(t, 13.1, 14.3));
    if (composer) {
      lens.aim(shot.camera, dt, focusPull());
      renderPass.scene = shot.scene;
      renderPass.camera = shot.camera;
      grade.uniforms.uTime.value = time;
      grade.uniforms.uExposure.value = renderer.toneMappingExposure;
      grade.uniforms.uSplit.value = t > 9.1 && t < 10 ? 0.026 : 0.01;
      composer.render();
    } else renderer.render(shot.scene, shot.camera);
  }

  function overlays() {
    let black = 1 - ramp(t, 0.5, 1.6);
    if (t > 4.36 && t < 4.78) black = 1;
    if (t >= 4.78 && t < 5.1) black = 1 - ramp(t, 4.78, 5.1);
    if (t >= TITLE && t < 12.05) black = 1;
    el.black.style.opacity = black;

    // White letters on black, multiplied: the city shows only inside the name
    const on = t >= 12.05 && t < 14.35;
    el.knock.style.visibility = on ? 'visible' : 'hidden';
    if (on) {
      const open = Math.round(255 * ramp(t, 13.1, 14.3));
      el.knock.style.backgroundColor = `rgb(${open},${open},${open})`;
      el.knock.firstElementChild.style.transform = `scale(${1 + 0.16 * Math.exp(-(t - 12.05) * 7) + (t - 12.05) * 0.012})`;
    }
    const leave = clamp(scroll * 9);
    el.title.style.opacity = ramp(t, 13.2, 14.3) * (1 - leave);
    el.title.style.transform = `scale(${1 + leave * 0.12 + Math.min(t - 12.05, 2.3) * 0.012})`;
    el.title.style.visibility = t > 13.1 && leave < 1 ? 'visible' : 'hidden';
  }

  function finish() {
    if (finished) return;
    finished = true;
    playing = false;
    t = END;
    store.set();
    audio.hush(false);
    root.classList.remove('playing');
    root.classList.add('ready');
  }
  function play(from) {
    scrollTo(0, 0);
    scroll = 0;
    t = from;
    finished = frozen = false;
    playing = true;
    el.skip.textContent = 'Skip intro';
    root.classList.remove('ready');
    root.classList.add('playing');
  }

  // Step quality down if a device cannot hold a smooth rate. If a step brings no gain,
  // the rate is capped elsewhere, so go back up and look again later.
  let sum = 0, frames = 0, tried = 0, rest = 0;
  function watch(dt) {
    if (dt > 0.25) return;
    if ((rest -= dt) > 0) return;
    sum += dt;
    if (++frames < 30) return;
    const avg = sum / frames;
    sum = frames = 0;
    if (tried && avg > tried * 0.92) {
      level--;
      tried = 0;
      rest = 12;
      resize();
    } else if (avg > 1 / 50 && level < LEVELS.length - 1) {
      tried = avg;
      level++;
      rest = 0.2;
      resize();
    } else tried = 0;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    if (document.hidden) return;
    const dt = Math.min(raw, 0.05);
    watch(raw);
    if (!reduced) time += dt;
    if (playing) {
      const before = t;
      t += dt;
      for (const [at, name] of cues) if (before < at && t >= at) audio.play(name);
      if (before < 9.95 && t >= 9.95) audio.hush(true);
      if (before < 11.3 && t >= 11.3) audio.hush(false);
      if (t >= END) finish();
    }
    if (finished) {
      const target = clamp(scrollY / (innerHeight * 3.4));
      scroll = reduced ? 0 : scroll + (target - scroll) * (1 - Math.exp(-dt * 7));
      if (scrollY > innerHeight * 4.6) return; // stage is fully covered
    }
    overlays();
    if (reduced && finished && frame.drawn === innerWidth + innerHeight * 1e5) return;
    frame.drawn = finished ? innerWidth + innerHeight * 1e5 : 0;
    audio.follow(t, finished);
    if (frozen) {
      // Dev only: replay the instant before, so a frozen frame still shows its motion blur
      (t < CUT ? room : city).update(t - 0.016, time - 0.016, scroll);
      lens?.remember((t < CUT ? room : city).camera);
    }
    render(frozen ? 0.016 : dt);
  }

  // Compile and draw every shot once behind the loader, so no cut stutters
  await Promise.all([
    renderer.compileAsync(room.scene, room.camera),
    renderer.compileAsync(city.scene, city.camera),
    document.fonts.ready,
  ]);
  mark('compiled');
  progress = 0.85;
  for (const warm of [2, 4, 8, 11.4, 14]) {
    t = warm;
    render();
    mark('warm-' + warm);
    await wait(16);
  }
  // Time the heaviest shots on this machine and start at a quality it can hold
  const probe = (s, n) => {
    const gl = renderer.getContext(), px = new Uint8Array(4), keep = t;
    t = s;
    render();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // Best frame, not the average: the first few run cold and would mislead
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      time += 0.016;
      render(0.016);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      best = Math.min(best, performance.now() - t0);
    }
    t = keep;
    return +best.toFixed(2);
  };
  while (level < LEVELS.length - 1 && Math.max(probe(3, 6), probe(7.5, 6)) > 9) {
    level++;
    resize();
    await wait(16);
  }
  time = 0;
  mark('probed');
  t = 0;
  progress = 1;

  el.replay.onclick = () => play(0);

  while (shown < 1 && !skipped) await wait(30);
  if (!skipped) await wait(550);
  snapAt = performance.now();
  mark('snap');
  audio.play('snap');
  el.loader.classList.add('gone');
  await wait(450);
  loaderDone = true;
  el.loader.remove();

  last = performance.now();
  skipNow = () => { frozen = false; finish(); };
  if (skipped || reduced) finish();
  else play(store.get() ? TITLE : 0);
  requestAnimationFrame(frame);

  if (import.meta.env.DEV) {
    // Freeze on any moment while tuning shots: __intro.seek(8.2)
    window.__intro = {
      seek(s) { frozen = true; playing = false; finished = false; t = s; time = s; root.classList.remove('ready'); root.classList.add('playing'); },
      play(s) { frozen = false; play(s); },
      cost: (s) => probe(s, 25), // real ms per frame, ignoring any refresh-rate cap
      setLevel(n) { level = n; resize(); rest = 1e9; },
      get state() { return { t, level, low, scroll, finished, calls: renderer.info.render.calls }; },
    };
  }
}
