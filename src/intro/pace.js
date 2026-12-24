// The film is cut to the music. Shots are written on the film's own clock; each pair here ties a film
// moment to a second in public/music.mp3 (110 beats a minute, a bar every 2.18 s). Spread two pairs
// further apart to slow that part down.
import { integrate } from './util.js';

const BEATS = [
  [0, 1.0], // the room
  [4.36, 8.5], // black, then the empty chair
  [6.45, 11.77], // cut to the rooftop, on a bar
  [8.46, 15.05], // the leap
  [9.2, 16.14], // looking down, on a bar
  [9.66, 16.95], // slow motion
  [9.95, 17.5], // the music falls away just after this
  [11.6, 19.95], // black
  [12.05, 20.5], // his name, on the biggest hit
  [14.8, 24.3],
];
const span = (t) => {
  let i = 1;
  while (i < BEATS.length - 1 && t >= BEATS[i][0]) i++;
  const [a, u] = BEATS[i - 1], [b, v] = BEATS[i];
  return { a, u, rate: (v - u) / (b - a) };
};
// Real seconds that one film second takes at this moment
export const slow = (t) => span(t).rate;
// Film time to seconds in the music
export const real = (t) => { const { a, u, rate } = span(t); return u + (t - a) * rate; };
export const HIT = 20.5;
// Distance covered by a speed curve, in real seconds: rain keeps its true speed while the film lingers
export const paced = (keys, t) => {
  let sum = 0;
  for (let i = 1; i < BEATS.length; i++) {
    const a = BEATS[i - 1][0], b = i === BEATS.length - 1 ? t : Math.min(t, BEATS[i][0]);
    if (b > a) sum += (integrate(keys, b) - integrate(keys, a)) * slow(a);
  }
  return sum;
};
