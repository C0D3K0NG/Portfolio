// Recorded webs and thunder. Like the music, they are only downloaded once the sound is turned on.
const WEBS = ['web-1', 'web-2', 'web-3', 'web-4', 'web-5', 'web-6'];

export function createShots(ctx, out) {
  const clips = {};
  let bag = [], last = null;
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'sfx/';
  for (const name of [...WEBS, 'thunder']) {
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
  function start({ buffer, from }, nodes, rate, at = ctx.currentTime) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    [src, ...nodes, out].reduce((a, b) => a.connect(b));
    src.onended = () => nodes.at(-1).disconnect();
    src.start(at, from);
  }

  return {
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
      gain.gain.value = 0.9;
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
