import * as THREE from 'three';
import { createRoom } from './room.js';
import { createCity } from './city.js';
import { firedBy } from './web.js';
import { loadHero, loadLite, sharpenHero } from './hero.js';
import { createPost } from './post.js';
import { createAudio } from './audio.js';
import { createSkills } from './skills.js';
import { createGame } from './game.js';
import { createTune } from './tune.js';
import { drift } from './look.js';
import { secrets } from './secrets.js';
import { terminal } from './terminal.js';
import { easy, prepare, dress } from './easy.js';
import { ramp, clamp, lerp } from './util.js';
import { slow } from './pace.js';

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
const FOLLOW = 17; // how closely the picture follows the scroll. Much lower is a pretty glide that feels like lag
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
  el.sound.classList.toggle('on', on);
  const says = on ? 'Mute' : 'Turn on sound';
  el.sound.lastElementChild.textContent = says;
  el.sound.setAttribute('aria-label', says);
};
addEventListener('keydown', (e) => e.key === 'Escape' && el.skip.click());

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/* ---------- Loader: the thread is the progress bar ---------- */
let frameKey = '', progress = 0, shown = 0, snapAt = 0, loaderDone = false, drawnAt = 0;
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
  root.classList.remove('playing');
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
  // Quality steps: pixels per frame, extra edge samples, lens blur samples.
  // Effects go first and sharpness last: a crisp plain picture beats a soft fancy one.
  const LEVELS = [[3.7e6, 4, 16], [2.1e6, 0, 10], [2.1e6, 0, 0], [1.4e6, 0, 0], [0.9e6, 0, 0]];
  const CRISP = 2; // the last step at full sharpness
  // What this machine managed last time, so a returning visitor skips most of the speed test
  const known = (() => { try { const v = localStorage.getItem('quality'); return /^[0-2]$/.test(v) ? +v : -1; } catch { return -1; } })();
  let level = low ? 3 : Math.max(0, known);
  // Smooth mode: 'auto' until the visitor chooses. It takes fine detail away and leaves the picture sharp
  const plainest = low ? 3 : CRISP;
  let mode = (() => { try { const v = localStorage.getItem('smooth'); return v === 'on' || v === 'off' ? v : 'auto'; } catch { return 'auto'; } })();
  let before = level; // the level to go back to when it is switched off

  mark('start');
  progress = 0.25;
  // Asked for here and not in the page head: the hero is big, and would hold up the code that makes the buttons work
  const arrived = loadHero(import.meta.env.BASE_URL).then(() => mark('hero'));
  arrived.catch(() => {}); // reported where it is awaited
  const env = nightLight(renderer);
  // If the graphics driver resets, the text stays readable and the scene returns once it is back
  let gone = 0;
  el.canvas.addEventListener('webglcontextlost', () => { gone = setTimeout(() => { if (finished) root.classList.add('no-gl'); else skipNow?.(); }, 1200); });
  el.canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(gone);
    root.classList.remove('no-gl');
    room.scene.environment = city.scene.environment = nightLight(renderer);
    city.forget();
    resize();
  });
  const room = createRoom(low, env);
  mark('room');
  progress = 0.45;
  await wait(30);
  const city = createCity(low, env);
  renderer.shadowMap.enabled = !low;
  city.onStrike = (near) => audio.thunder(near);
  mark('city');
  progress = 0.6;

  const post = low ? null : createPost(renderer);

  root.classList.add('web-on');
  await document.fonts.ready;
  const craftEl = $('#skills'), skills = createSkills(craftEl, city.web, city.camera, audio, reduced);
  const game = createGame(audio, reduced), tune = createTune(city, audio, reduced, (film) => {
    if (post) post.film = film;
    // Phones draw straight to the screen, so there the browser tints the finished picture
    else renderer.domElement.style.filter = { noir: 'grayscale(.92) contrast(1.18)', neon: 'saturate(1.5) hue-rotate(-10deg)', golden: 'sepia(.42) saturate(1.25)' }[film] ?? '';
    frameKey = '';
  });
  Object.assign(terminal, { scene: tune, city });
  secrets.onFind(() => audio.play('life'));
  // Knocking three times on the name brings the thunder
  let knocks = [];
  el.title.querySelector('h1').addEventListener('click', () => {
    const now = performance.now();
    knocks = [...knocks.filter((k) => now - k < 1500), now];
    if (knocks.length < 3) return;
    knocks = [];
    city.strike();
    secrets.find('name');
  });
  let craft = null, craftTop = 0, craftEnd = 0, craftRun = 1;
  const endEl = $('#contact');
  let endTop = 0, end = null, landed = false; // the last scene, behind the contact section

  const button = $('#smooth');
  const sets = [[room.scene, room.camera], [city.scene, city.camera]];
  let ready = null, wanted = false;
  async function smooth(on) {
    wanted = on;
    button.setAttribute('aria-pressed', on);
    if (on) {
      await (ready ??= prepare(renderer, sets, post?.target ?? null));
      if (!wanted) return; // changed their mind meanwhile
    }
    dress(sets, on);
    city.thin(on);
    if (post) post.easy = on;
    button.title = !on ? 'Smooth mode: less fine detail, smoother movement' : mode === 'auto' ? 'Smooth mode came on by itself to keep things moving' : 'Smooth mode is on';
    if (on && level < plainest) { before = level; level = plainest; resize(); }
    frameKey = '';
  }
  function choose(want) {
    mode = want;
    try { if (want === 'auto') localStorage.removeItem('smooth'); else localStorage.setItem('smooth', want); } catch { /* private mode */ }
    smooth(want === 'on');
    if (want !== 'on' && level === plainest && before < level) { level = before; resize(); }
    tried = extra = late = drawn = rough = 0;
    rest = 1.5;
    recent.length = 0;
  }
  button.onclick = () => choose(wanted ? 'off' : 'on');
  terminal.smooth = (want) => { if (want) choose(want); return { mode, on: wanted }; };

  function resize() {
    const w = innerWidth, h = innerHeight;
    const [budget, samples, taps] = LEVELS[level];
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(budget / (w * h)));
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    post?.setSize(renderer.domElement.width, renderer.domElement.height, samples, taps, level < 2);
    for (const s of [room, city]) s.camera.aspect = w / h;
    room.camera.fov = w < h ? 58 : 38;
    room.camera.updateProjectionMatrix();
    skills.layout();
    measure();
  }
  // Where the 3D sections begin on the page
  function measure() {
    const h = innerHeight;
    craftTop = craftEl.getBoundingClientRect().top + scrollY;
    craftEnd = craftTop + craftEl.offsetHeight - h; // by then the next section covers it
    craftRun = Math.max(1, craftEl.offsetHeight - h * 2);
    endTop = endEl.getBoundingClientRect().top + scrollY;
    frameKey = '';
  }
  addEventListener('resize', resize);
  resize();
  // The page grows and shrinks a little as pictures and fonts arrive
  new ResizeObserver(measure).observe($('main'));

  /* ---------- One clock drives every shot ---------- */
  let hanging = false;
  let frozen = false, t = 0, time = 0, playing = false, last = 0, scroll = 0, finished = false;
  const cues = [
    [3.9, 'thunder'], [4.5, 'wind'], [8.5, 'rush'],
  ];

  // Where each shot focuses, how shallow it is, and what moves along with the camera
  function focusPull() {
    if (tune.on) return { focus: 2.8, aperture: 0.004, keep: 5 };
    if (game.on) return { focus: 6.6, aperture: 0, keep: 9 }; // all sharp, and only the far city streaks
    if (end) return { focus: city.subject, aperture: 0.006, keep: 6 };
    if (craft) return { focus: city.subject, aperture: 0.006 * ramp(craft.p, 0.03, 0.14), keep: 0 }; // sharp as he arrives; only softly behind the words
    if (t < 4.4) return { focus: lerp(3.4, 5.6, ramp(t, 2.6, 3.7)), aperture: 0.014, keep: 0 };
    if (t < CUT) return { focus: room.subject, aperture: lerp(0.014, 0.004, ramp(t, 4.95, 5.95)), keep: 0 };
    // In the air, stay on him: the city streaks past while he holds still
    if (t < TITLE) return { focus: city.subject, aperture: 0.003 * (1 - ramp(t, 11.04, 11.14)), keep: city.camera.userData.shot > 1 ? city.subject + 1.3 : 0 };
    return { focus: 6.2, aperture: 0, keep: 7.6 }; // the whole city stays sharp
  }

  let black = 0, settled = 0, under = false;
  function render(dt = 0) {
    const inRoom = t < CUT;
    const shot = inRoom ? room : city;
    if (craft) { craft.dt = reduced ? 0 : dt; skills.aim(craft.p, craft.dt); }
    drift(tune.look, time);
    shot.update(t, time, scroll, craft, game.view ?? tune.view ?? (end && { end }));
    if (craft) skills.place(craft.dt, time);
    shot.shade(renderer);
    renderer.shadowMap.autoUpdate = inRoom || !city.bare;
    if (!inRoom && city.cleared) renderer.shadowMap.needsUpdate = true;
    if (black === 1) return; // unseen frames would only pile up and then stall the picture
    // Lift exposure while the city is only visible through the letters
    renderer.toneMappingExposure = inRoom ? (post ? 1.5 : 1.25) : t < TITLE ? 1.25 : lerp(4.2, 1.3, ramp(t, 13.1, 14.3));
    if (post) {
      post.aim(shot.camera, dt, focusPull());
      post.grain.value = time;
      post.air(shot.camera, time, inRoom || easy.value ? null : city.rays);
      post.grade.uExposure.value = renderer.toneMappingExposure;
      post.grade.uSplit.value = craft ? 0.002 : t > 9.1 && t < 10 ? 0.014 : 0.003; // fine threads would show it as tinting
      post.render(shot.scene, shot.camera);
    } else renderer.render(shot.scene, shot.camera);
  }

  function overlays() {
    black = 1 - ramp(t, 0.5, 1.6);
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
    const leave = clamp(scroll * 12);
    if (finished && under !== scroll > 0.008) document.documentElement.classList.toggle('off', (under = scroll > 0.008));
    el.title.style.opacity = ramp(t, 13.2, 14.3) * (1 - leave);
    el.title.style.transform = `scale(${1 + leave * 0.12 + Math.min(t - 12.05, 2.3) * 0.012})`;
    el.title.style.visibility = t > 13.1 && leave < 1 ? 'visible' : 'hidden';
    // Big letters with a soft shadow are slow to paint, so while they move they are one finished picture.
    // Once the film ends they are painted afresh at their resting size, to be perfectly sharp
    settled = finished ? settled + 1 : 0;
    el.title.style.willChange = settled > 0 && settled < 4 && !leave ? 'auto' : 'transform, opacity';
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
    audio.hush(false);
    scrollTo(0, 0);
    scroll = 0;
    t = from;
    finished = frozen = false;
    craft = end = null;
    playing = true;
    el.skip.textContent = 'Skip intro';
    root.classList.remove('ready');
    root.classList.add('playing');
  }

  // Step quality down if a device cannot hold a smooth rate. If a step brings no gain,
  // the rate is capped elsewhere, so go back up and look again later.
  let tried = 0, eased = false, rest = 1.5, retry = 12; // the first moments are always uneven
  const recent = [];
  function watch(dt) {
    if (dt > 0.25) return;
    if ((rest -= dt) > 0) return;
    if (recent.push(dt) < 45) return;
    const avg = recent.sort((a, b) => a - b)[22]; // the middle one, so a single hiccup costs nothing
    recent.length = 0;
    // With the effects gone, fine detail goes next, and sharpness only after that
    const spare = mode === 'auto' && !wanted && level === plainest;
    if (tried && avg > tried * 0.92 && !(eased && avg > 1 / 34)) {
      if (eased) smooth(false); else level--;
      eased = false;
      tried = 0;
      rest = retry;
      retry *= 3; // every change is a small hitch, so look again less and less often
      resize();
    } else if (avg > (level < CRISP || spare ? 1 / 50 : 1 / 34) && (spare || level < LEVELS.length - 1)) {
      tried = avg;
      eased = spare;
      if (spare) smooth(true); else level++;
      extra = late = drawn = rough = 0; // the lighter picture gets a fresh try at the faster beat
      rest = 0.2;
      if (!spare) resize();
    } else { tried = 0; eased = false; }
  }

  // An even beat. Drawing flat out on a fast screen makes frames land after one, two or three
  // refreshes at random, which looks like stutter, and leaves the browser no time to scroll the page.
  // So draw on every nth refresh, slow enough to be kept up: 72 a second on a 144 Hz screen, 60 on a 60 Hz one.
  let period = 0, every = 1, extra = 0, tick = 0, drawn = 0, late = 0, rough = 0, slower = 0, hold = 0, patience = 6;
  const ticks = [];
  function beat(now) {
    const gap = now - tick;
    tick = now;
    if (gap > 2 && gap < 60 && ticks.push(gap) >= 60) {
      ticks.sort((a, b) => a - b);
      // Late frames only ever make a gap longer, so believe a slower screen only when it lasts
      const seen = ticks[12];
      if (!period || seen < period * 1.1 || ++slower > 4) { period = seen; slower = 0; }
      ticks.length = 0;
      every = Math.max(1, Math.ceil(10.8 / period - 0.05));
      if (extra && period * (every + 1) > 25) extra = 0; // never below 40 a second by choice
    }
    if (!period) return true;
    const due = every + extra;
    if (now - last < (due - 0.5) * period) return false;
    if (now - last > 250) return true; // back from another tab
    drawn++;
    if (now - last > (due + 0.5) * period) late++;
    if (drawn * due * period > 1500) {
      // One rough moment, like the start of a scroll, is no reason to slow down. Several in a row are
      rough = late > drawn * 0.25 ? rough + 1 : 0;
      if (!extra && rough > 2 && period * (every + 1) <= 25) { extra = 1; hold = patience; patience *= 2; rough = 0; }
      else if (extra && (hold -= 1.5) <= 0 && late < drawn * 0.1) extra = 0;
      drawn = late = 0;
    }
    return true;
  }

  // The street is heard while he is in the air: in the intro, on the first swing down the avenue, and in the game
  const depth = () => clamp((95 - city.camera.position.y) / 75);
  function hearCity() {
    let loud = 0;
    if (game.on) loud = game.state.mode === 'play' ? 1 : 0.35;
    else if (tune.on || craft || end) loud = 0;
    else if (!finished) loud = ramp(t, 8.4, 9.4) * (t > 9.95 && t < 11.3 ? 0.35 : 1);
    else if (scrollY < innerHeight * 3.6) loud = clamp(scroll * 14);
    audio.city(loud, t < 11.5 ? 0.45 : depth());
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!beat(now)) return;
    const raw = (now - last) / 1000;
    last = now;
    if (document.hidden || root.classList.contains('brief')) return; // nothing to see, so rest the graphics chip
    const dt = Math.min(raw, 0.05);
    watch(raw);
    if (game.on || tune.on) {
      time += (game.on ? game : tune).frame(dt);
      overlays();
      frameKey = '';
      audio.follow(t, true);
      hearCity();
      craft = end = null;
      render(dt);
      return;
    }
    if (!reduced) time += dt;
    if (playing) {
      const before = t;
      t += Math.min(raw, 0.12) / slow(t); // keeps to the music even if a frame comes late
      for (const [at, name] of cues) if (before < at && t >= at) audio.play(name);
      if (before < 11.1 && t >= 11.1) audio.web('film');
      if (before < 9.95 && t >= 9.95) audio.hush(true);
      if (before < 11.3 && t >= 11.3) audio.hush(false);
      if (t >= END) finish();
    }
    if (finished) {
      const target = clamp(scrollY / (innerHeight * 3.4));
      const from = city.flight.when(scroll);
      scroll = reduced ? 0 : scroll + (target - scroll) * (1 - Math.exp(-dt * FOLLOW));
      // Swinging forward past the moment a line leaves his wrist, while he can be seen
      const now = city.flight.when(scroll);
      if (now > from && scrollY < innerHeight * 4.3) {
        const i = city.flight.lines.findLastIndex((l) => l.fired > from && l.fired <= now);
        if (i >= 0) audio.shot(-city.flight.lines[i].side); // the camera looks down the avenue, so sides are mirrored
      }
      const here = scrollY > craftTop - innerHeight && scrollY < craftEnd;
      if (here) {
        // Scroll through the skills web; before 0 it is still sliding into view
        const p = reduced ? 1 : clamp((scrollY - craftTop) / craftRun, -1, 1), old = craft?.p;
        craft ??= { p, active: skills.active, nudge: skills.nudge };
        craft.p = reduced ? 1 : craft.p + (p - craft.p) * (1 - Math.exp(-dt * FOLLOW));
        if (city.web.stops) {
          const shots = firedBy(craft.p, city.web.stops);
          if (old !== undefined && shots > firedBy(old, city.web.stops)) audio.web('skills ' + shots, 0.4);
        } else if (old < 0.1 && craft.p >= 0.1) audio.web('skills', 0.4);
        scroll = 1;
      } else craft = null;
      if (scrollY > endTop - innerHeight) {
        // He waits until the section is well in view, then comes down
        end ??= { age: 0, calm: reduced };
        if (end.age || scrollY > endTop - innerHeight * 0.45) end.age += dt;
        if (end.age > 0.62 && !landed) { landed = true; audio.play('land'); }
        scroll = 1;
      } else end = null;
      hearCity();
      const hung = !craft && !end && city.slow > 0.5;
      if (hung !== hanging) audio.hush((hanging = hung)); // the sound sinks with the picture, and snaps back with it
      if (!here && !end && scrollY > (reduced ? 1.2 : 4.6) * innerHeight) return; // stage is fully covered
    }
    overlays();
    const key = finished ? `${innerWidth} ${innerHeight} ${!!craft} ${!!end}` : '';
    if (reduced && key && frameKey === key) return;
    frameKey = key;
    audio.follow(t, finished);
    if (!finished) hearCity();
    if (frozen) {
      // Dev only: replay the instant before, so a frozen frame still shows its motion blur
      (t < CUT ? room : city).update(t - 0.016, time - 0.016, scroll);
      post?.remember((t < CUT ? room : city).camera);
    }
    render(frozen ? 0.016 : dt);
  }

  // The first section's lettering too: a browser prepares it on first sight, which froze the ride for a quarter of a second
  // Done while the loader's thread runs its last stretch, when the graphics chip is free
  const lettering = async () => {
    const from = scrollY, first = $('.origin');
    if (first && !from) {
      const top = first.getBoundingClientRect().top, covers = [$('#loader'), $('#black')];
      for (const c of covers) if (c) c.style.opacity = 0.997; // a solid cover would let the browser skip what is behind it
      for (const at of [0.7, 0.35, 0, -0.35]) { scrollTo(0, top - innerHeight * at); await wait(130); }
      scrollTo(0, from);
      for (const c of covers) if (c) c.style.opacity = '';
    }
  };
  // Compile and draw every shot once behind the loader, so no cut stutters
  // Compiled for where they are really drawn, or every shader would be built a second time
  renderer.setRenderTarget(post?.target ?? null);
  await Promise.all([
    renderer.compileAsync(room.scene, room.camera),
    renderer.compileAsync(city.scene, city.camera),
    document.fonts.ready,
  ]);
  renderer.setRenderTarget(null);
  mark('compiled');
  progress = 0.7;
  for (const warm of [2, 4, 8, 11.4, 14, 14.8]) {
    t = warm;
    if (warm === 14) root.classList.add('gaming'); else root.classList.remove('gaming'); // the game's scene once as well
    craft = warm === 14.8 ? { p: city.web.stops ? 0.11 : 0.5, active: skills.active, nudge: skills.nudge } : null;
    render();
    mark('warm-' + warm);
    await wait(16);
  }
  root.classList.remove('gaming');
  craft = null;
  post?.warm();
  // Everything but the hero is ready by now. He is drawn once in each scene, so his arrival causes no hitch
  await arrived;
  progress = 0.85;
  for (const warm of [2, 8]) { t = warm; render(); await wait(16); }
  mark('dressed');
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
  // The best level is only for chips with plenty to spare. This quick test may drop effects but never
  // sharpness: a busy moment while loading can fool it. Only real playback can do that.
  if (level < CRISP) {
    const woke = probe(3, 4); // wakes a sleeping graphics chip, which would otherwise look slow
    if (!level && woke > 14) { level = 1; resize(); await wait(16); } // nowhere near enough for the best level
  }
  while (level < CRISP) {
    const cost = Math.max(probe(3, 5), probe(7.5, 5));
    if (cost < (level ? 15 : 6.5)) break;
    level++;
    resize();
    await wait(16);
  }
  if (!low) try { localStorage.setItem('quality', level); } catch { /* private mode */ }
  before = level;
  if (mode === 'on') await smooth(true);
  else if (mode === 'auto' && level === plainest && Math.max(probe(3, 4), probe(7.5, 4)) > 15) await smooth(true); // no room to spare for 60 a second
  // Draw the first swing once, and the light materials in every scene, so neither hitches when first seen
  for (const s of easy.value ? [2, 8, END] : [END]) { t = s; scroll = s === END ? 0.3 : 0; render(); await wait(16); }
  scroll = 0;
  time = 0;
  mark('probed');
  t = 0;
  progress = 0.97;
  await lettering();
  progress = 1;
  loadLite(import.meta.env.BASE_URL).then(() => { frameKey = ''; mark('lite'); }).catch(() => {}); // without it he is drawn in full everywhere
  if (!matchMedia('(pointer: coarse)').matches) sharpenHero(import.meta.env.BASE_URL, renderer).then(() => { frameKey = ''; mark('sharp'); }).catch(() => {}); // the lighter one stays

  el.replay.onclick = () => play(0);

  while (shown < 1 && !skipped) await wait(30);
  if (!skipped) await wait(220);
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
      game, tune, city, room, post, renderer,
      smooth,
      get beat() { return { period, every, extra }; },
      setLevel(n) { level = n; resize(); rest = 1e9; },
      get state() { return { t, level, mode, easy: easy.value, low, scroll, finished, web: craft?.p, calls: renderer.info.render.calls }; },
    };
  }
}
