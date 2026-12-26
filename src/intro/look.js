// The visitor's own version of the hero and his night. The first choice in every list is the original.
import * as THREE from 'three';

const v = (...n) => new THREE.Vector3(...n);
// cloth: how much lighter or tinted the black cloth becomes. metal: dark and bright end of the trim.
export const SUITS = { shadow: ['Shadow', '#1b1c22', v(1, 1, 1)], midnight: ['Midnight', '#1c2c63', v(0.75, 1.2, 4.6)], crimson: ['Crimson', '#6d1420', v(6.5, 0.75, 1)], moss: ['Moss', '#24482f', v(1.1, 3.2, 1.5)], ghost: ['Ghost', '#d5dae4', v(23, 24, 26)], aurora: ['Aurora', 'linear-gradient(120deg, #2fd6a3, #3f7bff, #b04dff)', v(2, 9, 8)] };
export const TRIMS = { gold: ['Gold', '#e0a040', v(0.5, 0.27, 0.075), v(0.86, 0.55, 0.2)], silver: ['Silver', '#c8d0dd', v(0.4, 0.43, 0.48), v(0.78, 0.82, 0.88)], copper: ['Copper', '#d0714c', v(0.45, 0.15, 0.08), v(0.86, 0.4, 0.26)], jade: ['Jade', '#4fc795', v(0.06, 0.33, 0.2), v(0.27, 0.78, 0.52)] };
export const WEATHERS = { storm: ['Storm'], drizzle: ['Drizzle'], clear: ['Clear'], snow: ['Snow'] };
// How the picture is developed: see grade.js
export const STOCK = { classic: ['Classic'], noir: ['Noir'], neon: ['Neon'], golden: ['Golden'] };
export const TIMES = { night: ['3 AM'], dusk: ['Dusk'], dawn: ['Dawn'] };
// In stars caught in the game. What is not listed is free: the look he arrives in, Ghost, the weather and the hour.
// Aurora is not for sale; the seven secrets unlock it. A new thread colour costs the web price each time.
export const PRICES = { suit: { moss: 5, midnight: 7, crimson: 10 }, trim: { silver: 3, copper: 4, jade: 5 }, web: 2 };
export const FIRST = { suit: 'shadow', trim: 'gold', a: '#e2323f', b: '#3b6cff', weather: 'storm', time: 'night', film: 'classic' };

// Shared by every material that wears his colours. uDyed 0 keeps the exact original reds and blues.
export const dye = { uSuit: { value: v(1, 1, 1) }, uMetalA: { value: v(0.5, 0.27, 0.075) }, uMetalB: { value: v(0.86, 0.55, 0.2) }, uA: { value: v(1, 0.05, 0.07) }, uB: { value: v(0.1, 0.2, 1) }, uDyed: { value: 0 } };
export const DYE = 'uniform vec3 uSuit, uMetalA, uMetalB, uA, uB; uniform float uDyed;';

// Night air and sky. Night holds the film's own values.
export const AIR = {
  night: { hazeA: [0.105, 0.07, 0.048], hazeB: [0.034, 0.058, 0.072], hazeC: [0.009, 0.018, 0.029], low: [0.036, 0.06, 0.074], high: [0.007, 0.014, 0.024], cloudA: [0.075, 0.05, 0.036], cloudB: [0.02, 0.035, 0.045], bounce: [0.016, 0.034, 0.042], ambient: '#2f5058', sun: [0.07, 0.115, 0.135], key: '#cfe0e6', edge: '#a9e2f2' },
  dusk: { hazeA: [0.2, 0.085, 0.05], hazeB: [0.135, 0.06, 0.075], hazeC: [0.045, 0.026, 0.065], low: [0.36, 0.115, 0.06], high: [0.026, 0.02, 0.07], cloudA: [0.42, 0.12, 0.075], cloudB: [0.075, 0.035, 0.085], bounce: [0.05, 0.03, 0.048], ambient: '#7a4a5c', sun: [0.46, 0.17, 0.1], key: '#ffd0b0', edge: '#ffb08a' },
  dawn: { hazeA: [0.15, 0.115, 0.09], hazeB: [0.115, 0.12, 0.145], hazeC: [0.055, 0.08, 0.13], low: [0.33, 0.235, 0.2], high: [0.045, 0.08, 0.16], cloudA: [0.33, 0.22, 0.2], cloudB: [0.11, 0.13, 0.18], bounce: [0.05, 0.062, 0.08], ambient: '#6b8298', sun: [0.4, 0.31, 0.23], key: '#fff0dc', edge: '#ffe6cc' },
};

const colour = new THREE.Color();
// A picked colour at full strength, so dark picks still read as thread
const pure = (hex, out) => { colour.set(hex); const top = Math.max(colour.r, colour.g, colour.b, 0.02); out.set(colour.r / top, colour.g / top, colour.b / top); };
export function wear(look) {
  dye.uSuit.value.copy(SUITS[look.suit][2]);
  dye.uMetalA.value.copy(TRIMS[look.trim][2]);
  dye.uMetalB.value.copy(TRIMS[look.trim][3]);
  pure(look.a, dye.uA.value);
  pure(look.b, dye.uB.value);
  dye.uDyed.value = look.a === FIRST.a && look.b === FIRST.b ? 0 : 1;
}

// The Aurora suit never holds one colour for long
export function drift(look, time) {
  if (look.suit !== 'aurora') return;
  const c = (at) => 0.8 + 11 * (0.5 + 0.5 * Math.sin(time * 0.55 + at)) ** 2;
  dye.uSuit.value.set(c(3.6) * 0.75, c(0.4) * 0.8, c(1.9) * 1.25);
}

const HEX = /^#[0-9a-f]{6}$/i;
// Only known choices are accepted, whatever is in storage
export function tidy(raw) {
  const out = { ...FIRST };
  for (const [key, list] of [['suit', SUITS], ['trim', TRIMS], ['weather', WEATHERS], ['time', TIMES], ['film', STOCK]]) if (Object.hasOwn(list, raw?.[key] ?? '')) out[key] = raw[key];
  for (const key of ['a', 'b']) if (HEX.test(raw?.[key])) out[key] = raw[key].toLowerCase();
  return out;
}
export const saved = {
  get: () => { try { return tidy(JSON.parse(localStorage.getItem('look'))); } catch { return { ...FIRST }; } },
  set: (look) => { try { localStorage.setItem('look', JSON.stringify(look)); } catch { /* private mode */ } },
};
