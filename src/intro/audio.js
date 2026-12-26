import { createMusic } from './music.js';
import { createShots } from './shots.js';
import { real, HIT } from './pace.js';

const FILM = 0.8, AFTER = 0.3; // how loud the music is during the intro and after it

// Music, thunder and webs are recordings; rain and the rest are made in the browser. Off until the visitor turns it on.
export function createAudio() {
  const WET = { storm: 1, drizzle: 0.45, clear: 0, snow: 0 }; // how much rain is heard
  let ctx, master, noise, rainGain, music, shots, wet, sky = 'storm';
  let mode = null, zero = 0;

  function init() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    master.connect(limiter).connect(ctx.destination);
    music = createMusic(ctx, master);
    shots = createShots(ctx, master);
    // Pause with the picture when the tab is hidden
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    wet = ctx.createGain();
    wet.gain.value = WET[sky];
    wet.connect(master);
    rainGain = hiss('bandpass', 2400, 0.05, true, undefined, wet).gain;
    hiss('lowpass', 110, 0.2, true); // city hum
    // Patter on stone close by, swelling with slow gusts
    const patter = hiss('highpass', 5200, 0.011, true, undefined, wet), gust = ctx.createOscillator(), depth = ctx.createGain();
    gust.frequency.value = 0.13;
    depth.gain.value = 0.007;
    gust.connect(depth).connect(patter.gain);
    gust.start();
  }
  function hiss(type, freq, vol, loop, at = ctx.currentTime, to = master) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = loop;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(to);
    src.start(at);
    return { src, filter, gain: gain.gain };
  }
  function burst(type, f0, f1, vol, len, attack = 0.005) {
    const now = ctx.currentTime;
    const h = hiss(type, f0, 0, true);
    h.filter.frequency.exponentialRampToValueAtTime(f1, now + len);
    h.gain.linearRampToValueAtTime(vol, now + attack);
    h.gain.exponentialRampToValueAtTime(0.0001, now + len);
    h.src.stop(now + len);
  }
  function tone(type, f0, f1, vol, len, attack = 0.005, delay = 0) {
    const now = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, now);
    o.frequency.exponentialRampToValueAtTime(f1, now + len);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + len);
    o.connect(g).connect(master);
    o.start(now);
    o.stop(now + len);
  }
  // Stands in for the recording until it has loaded.
  // Thunder in three parts: a torn crack, the boom, then rumble rolling off the buildings.
  // Distant strikes lose the crack and arrive late, as sound does.
  function storm(near) {
    if (shots.thunder(near)) return;
    const at = ctx.currentTime + (1 - near) * 2.2 + 0.04, out = ctx.createGain();
    out.gain.value = 0.35 + 0.65 * near;
    const dull = ctx.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = 260 + 9000 * near ** 3;
    out.connect(dull).connect(master);
    const roar = (type, freq, start, len, points, vol) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise; src.loop = true;
      f.type = type; f.frequency.value = freq;
      g.gain.setValueAtTime(0, start);
      points.forEach(([t, v]) => g.gain.linearRampToValueAtTime(v * vol, start + t * len));
      src.connect(f).connect(g).connect(out);
      src.start(start, Math.random() * 2);
      src.stop(start + len + 0.05);
    };
    if (near > 0.5) {
      let t = at;
      for (let i = 0; i < 9; i++) {
        roar('highpass', 700 + Math.random() * 2600, t, 0.05 + Math.random() * 0.09, [[0.05, 1], [1, 0]], (0.95 - i * 0.07) * near);
        t += 0.012 + Math.random() * 0.045;
      }
    }
    roar('lowpass', 190, at + 0.06, 1.5, [[0.03, 1], [0.3, 0.45], [1, 0]], 1.9);
    const roll = [[0.04, 0.8]];
    for (let i = 1; i < 14; i++) roll.push([0.04 + i * 0.068, (0.25 + 0.75 * Math.random()) * (1 - i / 14) ** 1.3]);
    roll.push([1, 0]);
    roar('lowpass', 95, at + 0.15, 5.5 + 2 * (1 - near), roll, 2.6);
    roar('bandpass', 170, at + 0.3, 4.2, [...roll].map(([t, v], i) => [t, v * (i % 2 ? 1 : 0.4)]), 0.7);
    setTimeout(() => dull.disconnect(), 12000);
  }
  const sounds = {
    snap: () => { burst('highpass', 5000, 1200, 0.5, 0.12); tone('triangle', 900, 90, 0.3, 0.25); },
    thunder: () => storm(1),
    wind: () => burst('bandpass', 350, 900, 0.5, 2, 0.4),
    star: () => { tone('sine', 1174, 1180, 0.16, 0.35, 0.004); tone('sine', 1760, 1765, 0.1, 0.4, 0.004, 0.05); },
    near: () => tone('sine', 520, 880, 0.1, 0.22, 0.01),
    life: () => [587, 784, 1174].forEach((f, i) => tone('triangle', f, f, 0.16, 0.45, 0.005, i * 0.09)),
    hit: () => { burst('lowpass', 900, 70, 1.1, 0.35, 0.003); tone('triangle', 170, 45, 0.6, 0.3); },
    power: () => [392, 587, 880, 1174].forEach((f, i) => tone('triangle', f, f * 1.01, 0.13, 0.5, 0.005, i * 0.055)),
    // Glass: one hard crack, then pieces ringing as they fall
    glass: () => { burst('highpass', 2600, 900, 1, 0.18, 0.002); for (let i = 0; i < 9; i++) { const f = 2100 + Math.random() * 3600; tone('sine', f, f * 0.985, 0.05, 0.14 + Math.random() * 0.2, 0.002, 0.05 + Math.random() * 0.55); } },
    land: () => { burst('lowpass', 420, 55, 0.8, 0.4, 0.003); tone('sine', 96, 42, 0.5, 0.32); },
    rush: () => burst('bandpass', 300, 2600, 0.6, 1.3, 0.7),
  };
  // Stands in for the recorded shots until they have loaded.
  // A web leaving his wrist: a click, a tight rising hiss, then the line singing as it runs out.
  // It comes from the side he fires to, and no two are quite the same.
  function thwip(side) {
    if (shots.web(side)) return;
    const at = ctx.currentTime + 0.01, vary = 0.92 + Math.random() * 0.16;
    const out = ctx.createStereoPanner(), body = ctx.createGain();
    out.pan.value = side * 0.45;
    body.gain.value = 1.1;
    body.connect(out).connect(master);
    const air = (type, q, from, to, start, len, vol) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise;
      f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(from * vary, start);
      f.frequency.exponentialRampToValueAtTime(to * vary, start + len);
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(vol, start + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, start + len);
      src.connect(f).connect(g).connect(body);
      src.start(start, Math.random() * 2);
      src.stop(start + len);
    };
    air('highpass', 0.7, 3000, 3000, at, 0.03, 0.8);
    air('bandpass', 2.2, 900, 5600, at + 0.012, 0.13, 2.2);
    air('bandpass', 5, 5200, 1700, at + 0.09, 0.42, 0.9);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(420 * vary, at);
    o.frequency.exponentialRampToValueAtTime(95, at + 0.11);
    g.gain.setValueAtTime(0.5, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
    o.connect(g).connect(body);
    o.start(at);
    o.stop(at + 0.14);
    setTimeout(() => out.disconnect(), 900);
  }

  let on = false;
  const fired = new Set();
  return {
    get on() { return on; },
    weather(kind) {
      sky = kind;
      if (ctx) wet.gain.setTargetAtTime(WET[kind], ctx.currentTime, 0.3);
    },
    toggle() {
      if (!ctx) init();
      ctx.resume();
      on = !on;
      master.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, 0.05); // a short fade, so it never clicks
      return on;
    },
    play(name) {
      if (on) sounds[name]();
    },
    // The webs of the film and the skills are heard once per visit: scrolling back or replaying the film stays quiet.
    // With the sound off it does not count as heard.
    web(id, side = 0) {
      if (!on || ctx.state !== 'running' || fired.has(id)) return;
      fired.add(id);
      thwip(side);
    },
    // Swinging, every web is heard: down the avenue and in the game
    shot(side) {
      if (on && ctx.state === 'running') thwip(side);
    },
    // The skills web is strung like a harp: every thread has its own note
    pluck(k) {
      if (!on) return;
      const f = 196 * 2 ** ([0, 3, 5, 7, 10][k % 5] / 12 + (Math.floor(k / 5) % 3));
      tone('triangle', f, f * 0.995, 0.22, 1.5, 0.004);
      tone('sine', f * 2.01, f * 2, 0.07, 0.7, 0.003);
    },
    thunder(near) {
      if (on) storm(near);
    },
    // The city below him, while he is in the air
    city(loud, low) {
      if (ctx?.state === 'running') shots.city(on ? loud : 0, low);
    },
    // Called every frame: keeps the music locked to the film, then lets it run on quietly
    follow(t, ended) {
      if (!on) {
        if (mode) { music.stop(); mode = null; }
        return;
      }
      const now = ctx.currentTime;
      if (ctx.state !== 'running' || now < 0.05 || !music.ready) return; // still waking up or loading
      if (!ended) {
        if (mode !== 'film' || Math.abs(now - zero - real(t)) > 0.25) {
          zero = now - real(t);
          music.play(real(t), FILM, mode ? 0.05 : 0.3);
          mode = 'film';
        }
        return;
      }
      if (mode === 'after') return;
      // Played through: carry on from here. Skipped, or switched on later: come in on the big hit.
      if (mode === 'film' && now - zero > real(t) - 0.5) music.settle(AFTER);
      else music.play(HIT, AFTER, 0.4);
      mode = 'after';
    },
    hush(quiet) {
      if (!ctx) return;
      rainGain.setTargetAtTime(quiet ? 0.006 : 0.05, ctx.currentTime, 0.05);
      music.dull(quiet);
    },
  };
}
