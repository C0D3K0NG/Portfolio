// The endless swing as the visitor meets it: controls, score, lives and the cards between runs.
import * as THREE from 'three';
import { createRun, HZ, LIVES, DARE } from './run.js';
import { POWERS } from './powers.js';
import { createGoals } from './goals.js';
import { wallet, stars } from './wallet.js';

const $ = (s) => document.querySelector(s), root = document.documentElement;
const box = $('#game'), card = box.querySelector('.card'), go = box.querySelector('.go'), quit = box.querySelector('.quit');
const title = card.querySelector('h2'), tell = card.querySelector('.tell'), tally = card.querySelector('.tally'), shop = card.querySelector('.shop'), fund = card.querySelector('.fund');
const score = box.querySelector('.score b'), starred = box.querySelector('.stars b'), lives = box.querySelector('.lives'), pauseBtn = box.querySelector('.pause');
const todo = card.querySelector('.goals'), note = box.querySelector('.note'), gear = [...box.querySelectorAll('.gear svg')];
const touch = matchMedia('(pointer: coarse)').matches;
const HOW = touch
  ? 'Hold the left or right side of the screen to fire a web at that wall. Let go to fly.'
  : 'Hold the left or right arrow key to fire a web at that wall. Let go to fly. The mouse works too: hold it on either side.';
const best = {
  get: () => { try { return +localStorage.getItem('swing-best') || 0; } catch { return 0; } },
  set: (n) => { try { localStorage.setItem('swing-best', n); } catch { /* private mode */ } },
};
const showBest = () => document.querySelectorAll('.best').forEach((el) => (el.textContent = best.get() ? `Your best score: ${best.get().toLocaleString('en')}` : ''));
showBest();
const funds = () => (wallet.stars ? `You have ${stars(wallet.stars)} to spend in Customise.` : 'Stars you catch buy suits, trims and web colours in Customise.');

export function createGame(audio, calm) {
  const run = createRun(), goals = createGoals(), V = () => new THREE.Vector3();
  const was = V(), eye = V(), ev = V(), tgt = V();
  const flight = { game: true, calm, p: V(), v: V(), eye, aim: V(), line: null, last: null, loose: null, next: null, load: 0, bank: 0, time: 0, blink: false };
  const lines = new WeakMap();
  let mode = 'off', spare = 0, over = 0, opener = null, shown = {};
  const held = { left: false, right: false }, fingers = new Map();

  const line = (l) => {
    if (!l) return null;
    let o = lines.get(l);
    if (!o) lines.set(l, (o = { a: V().set(l.ax, l.ay, l.az), side: l.side, fired: l.fired, caught: l.caught, end: Infinity, off: V() }));
    if (l.end < Infinity) { o.end = l.end; o.off.set(l.ox, l.oy, l.oz); }
    return o;
  };
  // Both sides held: the newer one wins
  let newest = 0;
  const hold = () => {
    const l = held.left || [...fingers.values()].includes(1), r = held.right || [...fingers.values()].includes(-1);
    return l && r ? newest : l ? 1 : r ? -1 : 0;
  };
  const release = () => { held.left = held.right = false; fingers.clear(); };

  // Three small goals on the card, with how far this run has come
  function plan(played) {
    todo.replaceChildren(...goals.list(played ? run : null).map((g) => {
      const li = document.createElement('li'), pay = document.createElement('span');
      li.classList.toggle('done', g.done);
      li.textContent = g.text;
      pay.textContent = g.done ? 'Done' : g.at ? `${g.at.toLocaleString('en')} of ${g.need.toLocaleString('en')}` : `+${stars(g.pay)}`;
      li.append(pay);
      return li;
    }));
    todo.hidden = !todo.children.length;
  }
  // One short line near the top, gone in a moment. Important ones are never pushed aside: they wait for each other
  let until = 0;
  function say(text, big) {
    const wait = until - performance.now();
    if (!big && wait > 0) return;
    if (big) {
      until = performance.now() + Math.max(0, wait) + 1900;
      if (wait > 0) { setTimeout(() => { if (mode === 'play' && run.state === 'play') show(text, true); }, wait); return; }
    }
    show(text, big);
  }
  function show(text, big) {
    note.textContent = text;
    note.classList.remove('on', 'won');
    void note.offsetWidth;
    note.classList.add('on');
    note.classList.toggle('won', !!big);
  }

  function deal(name, heading, text, button, played) {
    plan(played);
    mode = name;
    release();
    note.classList.remove('on');
    title.textContent = heading;
    tell.textContent = text;
    go.textContent = button;
    fund.textContent = funds();
    card.hidden = false;
    pauseBtn.hidden = true;
    go.focus({ preventScroll: true });
  }
  function begin() {
    if (mode !== 'pause') { run.start(); goals.begin(); over = 0; until = 0; note.classList.remove('on'); }
    release();
    mode = 'play';
    tally.textContent = '';
    card.hidden = true;
    pauseBtn.hidden = false;
    box.classList.add('live');
    document.activeElement?.blur();
  }
  const pause = () => { if (mode === 'play') deal('pause', 'Paused', HOW, 'Carry on', true); };
  function finish() {
    const s = run.score, top = best.get(), n = run.caught;
    if (s > top) best.set(s);
    showBest();
    tally.textContent = `Score ${s.toLocaleString('en')}. ${s > top ? (top ? `That beats your old best of ${top.toLocaleString('en')}.` : 'Your first score to beat.') : `Your best is ${top.toLocaleString('en')}.`}`;
    deal('card', s > top && top ? 'New best' : 'Good run', `You swung ${run.metres.toLocaleString('en')} metres and caught ${n} ${n === 1 ? 'star' : 'stars'}.`, 'Swing again', true);
    run.demo();
  }

  const cut = $('#cut'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let busy = false;
  async function enter(e) {
    if (busy || mode !== 'off' || !root.classList.contains('ready')) return;
    busy = true;
    opener = e?.currentTarget ?? null;
    cut.classList.add('on');
    await sleep(calm ? 0 : 210);
    root.classList.add('gaming');
    for (const s of ['main', '#menu']) $(s).inert = true;
    box.hidden = false;
    box.classList.remove('live');
    Object.assign(run.b, { x: 0, y: 70, vx: 0, vy: 6, vz: 24, rope: 0, line: null, last: null, held: 0 });
    eye.set(0, 72, run.b.z - 7);
    ev.set(0, 0, 24);
    run.demo();
    goals.begin();
    tally.textContent = best.get() ? `Your best score is ${best.get().toLocaleString('en')}.` : '';
    deal('card', 'Endless swing', `${HOW} Fly through a glowing orb for a power.`, 'Start');
    await sleep(160);
    cut.classList.remove('on');
    busy = false;
  }
  async function leave() {
    if (busy || mode === 'off') return;
    busy = true;
    cut.classList.add('on');
    await sleep(calm ? 0 : 210);
    mode = 'off';
    release();
    root.classList.remove('gaming');
    for (const s of ['main', '#menu']) $(s).inert = false;
    box.hidden = true;
    opener?.focus({ preventScroll: true });
    await sleep(120);
    cut.classList.remove('on');
    busy = false;
  }

  go.onclick = begin;
  quit.onclick = leave;
  shop.onclick = async () => { await leave(); $('#controls .dress').click(); };
  pauseBtn.onclick = pause;
  document.querySelectorAll('.play').forEach((b) => b.addEventListener('click', enter));
  const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  addEventListener('keydown', (e) => {
    if (mode === 'off' || e.ctrlKey || e.metaKey || e.altKey) return;
    const side = KEYS[e.code];
    if (side) {
      e.preventDefault();
      if (!e.repeat && mode === 'play') { held[side] = true; newest = side === 'left' ? 1 : -1; }
    } else if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (e.code === 'Escape') leave(); else if (mode === 'pause') begin(); }
    else if (e.code === 'Tab' && !e.repeat) {
      // Keep the keyboard inside the game while it is open
      const stops = [...document.querySelectorAll('#game button, #sound')].filter((b) => b.offsetParent || b.getClientRects().length);
      const i = stops.indexOf(document.activeElement);
      e.preventDefault();
      stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
    }
  });
  addEventListener('keyup', (e) => { if (KEYS[e.code]) held[KEYS[e.code]] = false; });
  const pad = box.querySelector('.pad');
  pad.addEventListener('pointerdown', (e) => {
    if (mode !== 'play' || e.button) return;
    e.preventDefault();
    newest = e.clientX < innerWidth / 2 ? 1 : -1;
    fingers.set(e.pointerId, newest);
  });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => fingers.delete(e.pointerId));
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('blur', () => { release(); pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  const put = (key, value, el) => { if (shown[key] !== value) { shown[key] = value; el.textContent = value; } };
  function hud() {
    if (run.state === 'demo') return;
    put('score', run.score.toLocaleString('en'), score);
    put('stars', run.caught, starred);
    if (shown.lives !== run.lives) {
      shown.lives = run.lives;
      lives.setAttribute('aria-label', `${run.lives} of ${LIVES} lives left`);
      [...lives.children].forEach((el, i) => el.classList.toggle('lost', i >= run.lives));
    }
  }
  // Powers at work: one small icon each, its ring running out
  function gears() {
    const now = Object.fromEntries(mode === 'play' && !over ? run.active() : []);
    for (const el of gear) {
      const left = now[el.dataset.power], key = `g-${el.dataset.power}`, step = left === undefined ? -1 : Math.ceil(left * 50) / 50;
      if (shown[key] === step) continue;
      shown[key] = step;
      el.toggleAttribute('hidden', step < 0);
      if (step >= 0) el.style.setProperty('--left', step);
    }
  }
  const flash = (name) => { box.classList.remove('hurt', 'gain'); void box.offsetWidth; box.classList.add(name); };

  return {
    enter, leave,
    get on() { return root.classList.contains('gaming'); },
    get view() { return this.on ? { flight, run } : null; },
    get state() { return { mode, score: run.score, metres: run.metres, lives: run.lives, stars: run.caught, y: run.b.y, x: run.b.x, z: run.b.z, hurdles: run.hurdles.length, kinds: run.hurdles.map((h) => h.kind) }; },
    bot: false, run, // dev only: lets the computer player take the controls
    // Returns how much time passed in the game, which stops while it is paused
    frame(raw) {
      if (mode === 'pause') return 0;
      let dt = raw;
      if (over) dt *= 0.25; // the last moment, slowed down
      spare = Math.min(spare + dt, 0.15);
      while (spare >= 1 / HZ) {
        spare -= 1 / HZ;
        was.set(run.b.x, run.b.y, run.b.z);
        const want = mode !== 'play' || this.bot ? run.pilot(this.bot ? 2 : 1) : over ? 0 : hold();
        for (const e of run.step(want, 1 / HZ)) {
          if (mode !== 'play') continue;
          if (e === 'fire') audio.shot(-run.b.line.side);
          else if (e === 'star' || e === 'life') { audio.play(e); if (e === 'life') flash('gain'); else wallet.earn(); }
          else if (e.startsWith('power:')) { audio.play('power'); flash('gain'); say(POWERS[e.slice(6)].say, true); }
          else if (e === 'smash') { audio.play('glass'); say('Smashed it'); }
          else if (e === 'hit' || e === 'street') { audio.play('hit'); if (e === 'hit') audio.play('glass'); flash('hurt'); }
          else if (e === 'near' || e === 'skim') { audio.play('near'); say(`${e === 'near' ? 'Close call' : 'Street skim'} +${DARE}`); }
          else if (e === 'over') over = 0.45;
        }
      }
      if (run.state === 'play') run.build();
      if (mode === 'play' && run.state === 'play') for (const g of goals.check(run)) {
        wallet.earn(g.pay);
        audio.play('life');
        flash('gain');
        say(`${g.text}: done. +${stars(g.pay)}`, true);
      }
      const b = run.b, k = spare * HZ;
      flight.p.set(b.x, b.y, b.z);
      if (was.distanceToSquared(flight.p) < 4) flight.p.lerpVectors(was, flight.p, k);
      flight.v.set(b.vx, b.vy, b.vz);
      Object.assign(flight, { load: b.load, bank: b.vx, time: b.t - (1 - k) / HZ, line: line(b.line), last: line(b.last) });
      Object.assign(flight, { glide: b.t < b.glide, fly: b.t < b.fly, boost: b.t < b.boost, shield: run.shield });
      flight.loose = flight.last && b.t - flight.last.end < 1.1 ? flight.last : null;
      flight.blink = run.state === 'play' && b.t < run.safe && b.t - run.from > 0 && run.lives < LIVES && Math.sin(b.t * 38) > 0.35;
      // The camera hangs back further than in the film, so hurdles can be read in time
      const p = flight.p, v = flight.v;
      const tall = innerWidth < innerHeight, near = tall ? 0.9 : 0.7; // a narrow screen follows him more closely
      tgt.set(p.x * near, p.y + 1.7 - v.y * 0.03, p.z - 6.4);
      ev.addScaledVector(tgt.sub(eye), 46 * dt).multiplyScalar(Math.exp(-11.5 * dt)).addScaledVector(tgt.set(v.x * 0.4, v.y * 0.7, v.z), 11.5 * dt * 0.92);
      eye.addScaledVector(ev, dt);
      if (eye.distanceTo(p) > 14) eye.set(p.x * 0.7, p.y + 1.7, p.z - 6.4);
      flight.aim.lerp(tgt.set(p.x * (tall ? 0.94 : 0.8), p.y + v.y * 0.05 + 0.4, p.z + 13), 1 - Math.exp(-9 * dt));
      flight.aim.z = p.z + 13;
      hud();
      gears();
      if (over && (over -= raw * 0.4) <= 0) { over = 0; finish(); }
      return dt;
    },
  };
}
