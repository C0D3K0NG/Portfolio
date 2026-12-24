// The soundtrack. It is only downloaded once the visitor turns the sound on.
const LOOP = [55, 89.9091]; // sixteen bars that repeat exactly

export function createMusic(ctx, out) {
  let buffer = null, now = null;
  const muffle = ctx.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = 20000;
  muffle.connect(out);
  fetch(import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'music.mp3')
    .then((r) => { if (!r.ok) throw new Error(`music: ${r.status}`); return r.arrayBuffer(); })
    .then((b) => ctx.decodeAudioData(b)).then((b) => (buffer = b))
    .catch((e) => console.warn('The music could not load', e)); // the rain and thunder still play

  return {
    get ready() { return !!buffer; },
    play(at, volume, fade) {
      this.stop(fade);
      const src = ctx.createBufferSource(), gain = ctx.createGain(), t = ctx.currentTime;
      src.buffer = buffer;
      src.loop = true;
      [src.loopStart, src.loopEnd] = LOOP;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + fade);
      src.connect(gain).connect(muffle);
      src.start(t, at);
      now = { src, gain: gain.gain };
    },
    stop(fade = 0.25) {
      if (!now) return;
      now.gain.cancelScheduledValues(ctx.currentTime);
      now.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
      now.src.stop(ctx.currentTime + fade * 2 + 0.05);
      now = null;
    },
    // Under the reading sections it steps back
    settle(volume) { now?.gain.setTargetAtTime(volume, ctx.currentTime + 1.5, 2.2); },
    dull(on) { muffle.frequency.setTargetAtTime(on ? 700 : 20000, ctx.currentTime, on ? 0.12 : 0.05); },
  };
}
