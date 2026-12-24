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
    hiss('lowpass', 110, 0.22, true); // city hum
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
  const sounds = {
    snap: () => { burst('highpass', 5000, 1200, 0.5, 0.12); tone('triangle', 900, 90, 0.3, 0.25); },
    thunder: () => { burst('lowpass', 900, 50, 1.6, 2.6, 0.02); tone('sine', 70, 28, 0.7, 2); },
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
