import { createScore } from './score.js';

// All sound is synthesised in the browser: no files to download. Off until the visitor turns it on.
export function createAudio() {
  let ctx, master, noise, rainGain, score;
  let mode = null, zero = 0, bar = 0, next = 0;

  function init() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    master.connect(limiter).connect(ctx.destination);
    score = createScore(ctx, master);
    // Pause with the picture when the tab is hidden
    document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()));
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    rainGain = hiss('bandpass', 2400, 0.05, true).gain;
    hiss('lowpass', 110, 0.2, true); // city hum
    // Patter on stone close by, swelling with slow gusts
    const patter = hiss('highpass', 5200, 0.011, true), gust = ctx.createOscillator(), depth = ctx.createGain();
    gust.frequency.value = 0.13;
    depth.gain.value = 0.007;
    gust.connect(depth).connect(patter.gain);
    gust.start();
  }
  function hiss(type, freq, vol, loop, at = ctx.currentTime) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = loop;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(master);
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
  // Thunder in three parts: a torn crack, the boom, then rumble rolling off the buildings.
  // Distant strikes lose the crack and arrive late, as sound does.
  function storm(near) {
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
    drone: () => tone('sine', 55, 82, 0.2, 2.4, 1.8),
    rush: () => burst('bandpass', 300, 2600, 0.6, 1.3, 0.7),
    heart: () => { tone('sine', 62, 38, 0.9, 0.2); tone('sine', 56, 34, 0.7, 0.22, 0.005, 0.2); },
    whip: () => { burst('highpass', 1200, 7000, 0.7, 0.2, 0.08); tone('sawtooth', 1600, 120, 0.16, 0.2); },
    hit: () => { tone('sine', 85, 30, 1, 2.6); burst('lowpass', 500, 60, 1, 1.4); },
  };
  let on = false;
  return {
    get on() { return on; },
    toggle() {
      if (!ctx) init();
      ctx.resume();
      on = !on;
      master.gain.linearRampToValueAtTime(on ? 0.6 : 0, ctx.currentTime + 0.15);
      return on;
    },
    play(name) {
      if (on) sounds[name]();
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
    // Called every frame: keeps the score locked to the film, then drifts once it ends
    follow(t, ended) {
      if (!on) {
        if (mode) { score.stop(); mode = null; }
        return;
      }
      const now = ctx.currentTime;
      if (!ended) {
        if (mode !== 'film' || Math.abs(now - zero - t) > 0.35) {
          mode = 'film';
          zero = now - t;
          score.film(t);
        }
        return;
      }
      if (mode !== 'drift') {
        // Let the last chord ring if the film played through; cut it if it was skipped
        const through = mode === 'film' && now - zero > t - 0.5;
        if (!through) score.stop();
        mode = 'drift';
        bar = 0;
        next = now + (through ? 3.5 : 0.3);
      }
      if (now >= next) {
        score.drift(bar++);
        next = now + 7;
      }
    },
    hush(quiet) {
      if (ctx) rainGain.linearRampToValueAtTime(quiet ? 0.006 : 0.05, ctx.currentTime + 0.15);
    },
  };
}
