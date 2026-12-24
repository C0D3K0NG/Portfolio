// Original score for the intro, played by synthesised instruments.
// Every note is placed on the film's own clock, so music and picture stay together.
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export const CUTOFF = 9.95; // the music stops dead when time slows

export function createScore(ctx, out) {
  const seconds = 3.4, rate = ctx.sampleRate;
  const impulse = ctx.createBuffer(2, rate * seconds, rate);
  for (let c = 0; c < 2; c++) {
    const d = impulse.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2;
  }
  const grit = ctx.createBuffer(1, rate, rate);
  const g = grit.getChannelData(0);
  for (let i = 0; i < g.length; i++) g[i] = Math.random() * 2 - 1;

  let bus = null;
  function open() {
    bus = ctx.createGain();
    const room = ctx.createConvolver(), wet = ctx.createGain();
    room.buffer = impulse;
    wet.gain.value = 0.5;
    bus.connect(out);
    bus.connect(room).connect(wet).connect(out);
    bus.tail = wet;
  }
  function envelope(at, dur, vol, attack, release) {
    const e = ctx.createGain();
    e.gain.setValueAtTime(0, at);
    e.gain.linearRampToValueAtTime(vol, at + attack);
    e.gain.setValueAtTime(vol, Math.max(at + attack, at + dur - release));
    e.gain.linearRampToValueAtTime(0, at + dur);
    e.connect(bus);
    return e;
  }
  // Strings and brass: detuned saws through a filter that opens and closes
  function bowed(note, at, dur, vol, { attack = 0.6, release = 0.8, dark = 300, bright = 1200, spread = 7 } = {}) {
    if (dur <= 0.02) return;
    attack = Math.min(attack, dur * 0.5);
    release = Math.min(release, dur * 0.5);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(dark, at);
    f.frequency.linearRampToValueAtTime(bright, at + attack);
    f.frequency.linearRampToValueAtTime(dark, at + dur);
    f.connect(envelope(at, dur, vol, attack, release));
    for (const d of [-spread, 0, spread]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(note);
      o.detune.value = d;
      o.connect(f);
      o.start(at);
      o.stop(at + dur + 0.05);
    }
  }
  function piano(note, at, vol) {
    [[1, 1, 2.8], [2, 0.42, 1.7], [3.01, 0.16, 0.9], [4.03, 0.07, 0.5]].forEach(([m, v, len]) => {
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.frequency.value = hz(note) * m;
      e.gain.setValueAtTime(0, at);
      e.gain.linearRampToValueAtTime(vol * v, at + 0.006);
      e.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(e).connect(bus);
      o.start(at);
      o.stop(at + len);
    });
  }
  function drum(at, vol, pitch = 1) {
    const o = ctx.createOscillator(), e = ctx.createGain();
    o.frequency.setValueAtTime(130 * pitch, at);
    o.frequency.exponentialRampToValueAtTime(42 * pitch, at + 0.16);
    e.gain.setValueAtTime(vol, at);
    e.gain.exponentialRampToValueAtTime(0.0001, at + 0.8);
    o.connect(e).connect(bus);
    o.start(at);
    o.stop(at + 0.8);
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), k = ctx.createGain();
    n.buffer = grit;
    f.type = 'lowpass';
    f.frequency.value = 900 * pitch;
    k.gain.setValueAtTime(vol * 0.5, at);
    k.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
    n.connect(f).connect(k).connect(bus);
    n.start(at);
    n.stop(at + 0.15);
  }

  const events = [];
  const on = (t, dur, play) => events.push([t, dur, play]);
  const pad = (t, dur, notes, vol, opt) => notes.forEach((n) => on(t, dur, (at, d) => bowed(n, at, d, vol, opt)));
  const key = (t, note, vol) => on(t, 0, (at) => piano(note, at, vol));
  const hit = (t, vol, pitch) => on(t, 0, (at) => drum(at, vol, pitch));

  // I. The room: a low C sharp minor bed under a lonely, uneven piano line
  pad(0.3, 3.65, [37, 44], 0.05, { attack: 1.6, dark: 160, bright: 420 });
  [[0.9, 68], [1.45, 63], [2.35, 66], [2.8, 61], [3.45, 64]].forEach(([t, n]) => key(t, n, 0.13));
  // The empty chair: one question left hanging
  pad(4.9, 1.7, [33, 40, 47], 0.05, { attack: 0.8, dark: 180, bright: 500 });
  key(5.2, 71, 0.12);
  key(5.85, 70, 0.1);

  // II. The rooftop: seven-beat string figure that keeps tightening
  const figure = [37, 49, 44, 37, 52, 44, 47], step = 0.196;
  for (let i = 0; 6.5 + i * step < 9.9; i++) {
    const t = 6.5 + i * step, grow = i / 17;
    on(t, step * 0.8, (at, d) => bowed(figure[i % 7], at, d, 0.05 + 0.1 * grow, { attack: 0.012, release: 0.07, dark: 260, bright: 700 + 1900 * grow, spread: 5 }));
    if (i % 7 === 0 || i % 7 === 4 || (t > 8.8 && i % 2 === 0)) hit(t, 0.28 + 0.3 * grow, 1 + (i % 7) * 0.04);
  }
  pad(6.9, 1.6, [68, 73], 0.028, { attack: 1.2, bright: 2200 });
  pad(8.45, 1.5, [69, 75], 0.05, { attack: 1.3, dark: 900, bright: 5200, spread: 14 });

  // III. Slow motion: near silence, one thin high note
  pad(10.25, 1.0, [92], 0.012, { attack: 0.4, release: 0.3, dark: 2500, bright: 4200, spread: 3 });

  // IV. The name: the harmony finally opens into A, then rises to E major
  const brass = { attack: 0.09, release: 0.7, dark: 340, bright: 2300, spread: 9 };
  hit(12.05, 0.85, 0.8);
  pad(12.05, 1.35, [33, 45, 52, 59, 61], 0.085, brass);
  hit(13.3, 0.5);
  pad(13.3, 1.05, [35, 47, 54, 57, 63], 0.08, brass);
  hit(14.25, 0.75, 0.8);
  pad(14.25, 5.2, [28, 40, 52, 59, 64, 68], 0.07, { ...brass, attack: 0.16, release: 3.6 });
  [[12.05, 1.2, 73], [13.3, 0.45, 71], [13.75, 0.5, 75], [14.25, 4.6, 80]].forEach(([t, d, n]) =>
    pad(t, d, [n], 0.055, { attack: 0.07, release: Math.min(2.5, d * 0.5), dark: 700, bright: 3600 }));

  // After the title: slow chords and stray piano notes for as long as the visitor stays
  const chords = [[40, 52, 59, 66], [37, 49, 56, 64], [33, 52, 57, 64], [35, 47, 54, 63]];
  const stray = [68, 71, 75, 76, 80, 83];

  const close = (fade) => {
    if (!bus) return;
    const old = bus;
    bus = null;
    old.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
    old.tail.gain.setTargetAtTime(0, ctx.currentTime, fade);
    setTimeout(() => { old.disconnect(); old.tail.disconnect(); }, fade * 6000 + 200);
  };
  return {
    stop: () => close(0.25),
    film(from) {
      close(0.1);
      open();
      const zero = ctx.currentTime + 0.03 - from;
      for (const [t, dur, play] of events) {
        if (t >= from) play(zero + t, dur);
        else if (t + dur > from + 0.4) play(zero + from, t + dur - from); // join long notes midway
      }
      if (from < CUTOFF) {
        bus.gain.setValueAtTime(1, zero + CUTOFF - 0.03);
        bus.gain.linearRampToValueAtTime(0, zero + CUTOFF);
        bus.gain.setValueAtTime(1, zero + CUTOFF + 0.2);
      }
    },
    drift(bar) {
      if (!bus) open();
      const at = ctx.currentTime + 0.05;
      chords[bar % 4].forEach((n) => bowed(n, at, 10, 0.02, { attack: 3.2, release: 4, dark: 180, bright: 620 }));
      for (let i = 0; i < 3; i++) piano(stray[(bar * 5 + i * 2 + (bar >> 1)) % 6], at + 1.4 + i * 2.1 + (bar % 3) * 0.3, 0.05);
    },
  };
}
