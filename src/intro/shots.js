// Recorded webs, thunder and the city below. Like the music, they are only downloaded once the sound is turned on.
const WEBS = ['web-1', 'web-2', 'web-3', 'web-4', 'web-5', 'web-6'];

export function createShots(ctx, out) {
  const clips = {};
  let bag = [], last = null;
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'sfx/';
  for (const name of [...WEBS, 'thunder', 'city']) {
    fetch(`${base}${name}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); })
      .then((b) => ctx.decodeAudioData(b)).then((buffer) => (clips[name] = { buffer, from: attack(buffer) }))
      .catch((e) => console.warn('A sound could not load', e)); // the browser-made version plays instead
  }
  // Some browsers leave a little silence at the start of an mp3; skip it so a shot lands on time
  function attack(buffer) {
    const d = buffer.getChannelData(0);
    return Math.max(0, d.findIndex((v) => Math.abs(v) > 0.02) / buffer.sampleRate - 0.003);
  }
  // The street: a 28-second loop with half a second to spare at each end, so it never clicks where it joins
  let city = null;
  function street() {
    const src = ctx.createBufferSource(), dull = ctx.createBiquadFilter(), gain = ctx.createGain(), duck = ctx.createGain();
    src.buffer = clips.city.buffer;
    src.loop = true;
    src.loopStart = 0.5; src.loopEnd = 28.5;
    dull.type = 'lowpass';
    gain.gain.value = 0;
    src.connect(dull).connect(gain).connect(duck).connect(out);
    src.start(0, 0.5 + Math.random() * 27);
    return { src, dull: dull.frequency, gain: gain.gain, duck: duck.gain, loud: 0, quiet: 0 };
  }
  function start({ buffer, from }, nodes, rate, at = ctx.currentTime) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    [src, ...nodes, out].reduce((a, b) => a.connect(b));
    src.onended = () => nodes.at(-1).disconnect();
    src.start(at, from);
  }

  return {
    // Called every frame. loud: 0 to 1. low: 0 high over the roofs, 1 down among the traffic, where it is louder and clearer
    city(loud, low) {
      if (!clips.city || (!city && !loud)) return;
      city ??= street();
      const v = loud * (0.24 + 0.34 * low), now = ctx.currentTime;
      if (Math.abs(v - city.loud) > 0.01 || (!v && city.loud)) { city.gain.setTargetAtTime(v, now, v > city.loud ? 0.35 : 0.5); city.dull.setTargetAtTime(1100 + 9000 * low * low, now, 0.3); city.loud = v; }
      // Silent for a while: let it go
      if (v) city.quiet = 0;
      else if (!city.quiet) city.quiet = now;
      else if (now - city.quiet > 4) { city.src.stop(); city = null; }
    },
    // All six are heard, in a shuffled order, before any comes round again, and never the same one twice in a row
    web(side) {
      if (!WEBS.every((n) => clips[n])) return false;
      if (!bag.length) {
        bag = [...WEBS];
        for (let i = bag.length - 1; i > 0; i--) {
          const k = Math.floor(Math.random() * (i + 1));
          [bag[i], bag[k]] = [bag[k], bag[i]];
        }
        if (bag.at(-1) === last) bag.reverse();
      }
      last = bag.pop();
      const pan = ctx.createStereoPanner(), gain = ctx.createGain();
      pan.pan.value = side * 0.45;
      gain.gain.value = 1.45;
      if (city) { // the street steps back for a moment, so every web is heard over it
        const now = ctx.currentTime;
        city.duck.cancelScheduledValues(now);
        city.duck.setTargetAtTime(0.35, now, 0.015);
        city.duck.setTargetAtTime(1, now + 0.45, 0.3);
      }
      start(clips[last], [gain, pan], 0.95 + Math.random() * 0.1);
      return true;
    },
    // Distant strikes are duller, softer and arrive late, as sound does
    thunder(near) {
      if (!clips.thunder) return false;
      const dull = ctx.createBiquadFilter(), gain = ctx.createGain();
      dull.type = 'lowpass';
      dull.frequency.value = 300 + 17000 * near ** 3;
      gain.gain.value = 0.3 + 0.7 * near;
      start(clips.thunder, [dull, gain], 0.92 + Math.random() * 0.12, ctx.currentTime + (1 - near) * 2.2 + 0.04);
      return true;
    },
  };
}
