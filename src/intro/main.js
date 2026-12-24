import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { createRoom } from './room.js';
import { createCity } from './city.js';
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

/* ---------- Renderer ---------- */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: el.canvas, antialias: low, powerPreference: 'high-performance' });
} catch {
  // No WebGL: go straight to a readable title over a plain night gradient
  root.classList.add('no-gl', 'ready');
}
if (renderer) start();

async function start() {
  requestAnimationFrame(drawLoader);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  let dpr = Math.min(devicePixelRatio, low ? 1.25 : 1.6);

  mark('start');
  progress = 0.25;
  await wait(30);
  const room = createRoom();
  mark('room');
  progress = 0.45;
  await wait(30);
  const city = createCity(low);
  mark('city');
  progress = 0.6;

  let composer, renderPass, grade;
  if (!low) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
    renderPass = new RenderPass(room.scene, room.camera);
    grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uSplit: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`,
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uTime, uSplit;
        void main(){
          vec2 d = vUv-.5; float r = dot(d,d);
          vec3 c = vec3(texture2D(tDiffuse,vUv-d*r*uSplit).r, texture2D(tDiffuse,vUv).g, texture2D(tDiffuse,vUv+d*r*uSplit).b);
          float n = fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453)-.5;
          c = c*(1.-r*.9) + n*.035;
          gl_FragColor = vec4(c,1.);
        }`,
    });
    composer.addPass(renderPass);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 0.72));
    composer.addPass(new OutputPass());
    composer.addPass(grade);
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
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
  let t = 0, time = 0, playing = false, last = 0, scroll = 0, finished = false;
  const cues = [
    [3.9, 'thunder'], [4.5, 'wind'], [6.5, 'drone'], [8.5, 'rush'], [10.2, 'heart'], [10.8, 'heart'],
    [11.28, 'whip'], [12.05, 'hit'],
  ];

  function render() {
    const inRoom = t < CUT;
    const shot = inRoom ? room : city;
    shot.update(t, time, scroll);
    // Lift exposure while the city is only visible through the letters
    renderer.toneMappingExposure = inRoom ? 1.25 : t < TITLE ? 1.25 : lerp(4.2, 1.3, ramp(t, 13.1, 14.3));
    if (composer) {
      renderPass.scene = shot.scene;
      renderPass.camera = shot.camera;
      grade.uniforms.uTime.value = time;
      grade.uniforms.uSplit.value = t > 9.1 && t < 10 ? 0.07 : 0.012;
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
    finished = false;
    playing = true;
    root.classList.remove('ready');
    root.classList.add('playing');
  }

  // Lower the resolution if a device cannot hold a smooth rate
  // If that brings no gain, the rate is capped elsewhere, so the sharpness is restored.
  let sum = 0, frames = 0, tried = null, settled = false;
  function watch(dt) {
    if (settled || dt > 0.1) return;
    sum += dt;
    if (++frames < 45) return;
    const avg = sum / frames;
    sum = frames = 0;
    if (tried && avg > tried.avg * 0.9) {
      dpr = tried.dpr;
      settled = true;
      resize();
    } else if (avg > 1 / 45 && dpr > 0.75) {
      tried = { avg, dpr };
      dpr = Math.max(0.75, dpr * 0.75);
      resize();
    } else tried = null;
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
    render();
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
  t = 0;
  progress = 1;

  let skipped = false;
  el.skip.onclick = () => {
    skipped = true;
    if (playing) finish();
  };
  addEventListener('keydown', (e) => e.key === 'Escape' && el.skip.click());
  el.sound.onclick = () => {
    const on = audio.toggle();
    el.sound.setAttribute('aria-pressed', on);
    el.sound.textContent = on ? 'Sound on' : 'Sound off';
  };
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
  if (skipped || reduced) finish();
  else play(store.get() ? TITLE : 0);
  requestAnimationFrame(frame);

  if (import.meta.env.DEV) {
    // Freeze on any moment while tuning shots: __intro.seek(8.2)
    window.__intro = {
      seek(s) { playing = false; finished = false; t = s; time = s; root.classList.remove('ready'); root.classList.add('playing'); },
      play,
      // Real cost of one frame in ms, independent of any refresh-rate cap
      cost(s, n = 40) {
        const gl = renderer.getContext(), px = new Uint8Array(4), keep = t;
        t = s;
        const t0 = performance.now();
        for (let i = 0; i < n; i++) { time += 0.016; render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
        t = keep;
        return +((performance.now() - t0) / n).toFixed(2);
      },
      get state() { return { t, dpr, low, scroll, finished, calls: renderer.info.render.calls }; },
    };
  }
}
