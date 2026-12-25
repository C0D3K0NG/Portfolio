// Stars caught in the game are kept in this browser and spent on his clothes and web colours.
import { SUITS, TRIMS, FIRST, PRICES } from './look.js';
import { secrets } from './secrets.js';

const KEY = 'wallet', MOST = 9999, LISTS = { suit: SUITS, trim: TRIMS }, hear = [];
const HEX = /^#[0-9a-f]{6}$/;
// Only sensible values are accepted, whatever is in storage
function clean(raw) {
  const n = Math.floor(Number(raw?.stars)), tint = (k) => (HEX.test(raw?.[k]) ? raw[k] : FIRST[k]);
  return {
    stars: n > 0 ? Math.min(n, MOST) : 0,
    owned: Array.isArray(raw?.owned) ? [...new Set(raw.owned)].filter((id) => { const [k, v] = String(id).split(':'); return Object.hasOwn(PRICES[k] ?? {}, v ?? ''); }) : [],
    a: tint('a'), b: tint('b'), // the thread colours paid for last
  };
}
let kept = clean();
// Read again each time, so two open tabs never undo each other
const read = () => { try { const s = localStorage.getItem(KEY); if (s) kept = clean(JSON.parse(s)); } catch { /* private mode or damaged: carry on from memory */ } return kept; };
const write = (w) => { kept = w; try { localStorage.setItem(KEY, JSON.stringify(w)); } catch { /* private mode */ } tell(); };
const tell = () => { for (const fn of hear) fn(); };
addEventListener('storage', (e) => { if (e.key === KEY) tell(); });

export const stars = (n) => `${n} ${n === 1 ? 'star' : 'stars'}`;
export const wallet = {
  get stars() { return read().stars; },
  onChange: (fn) => hear.push(fn),
  earn(n = 1) { const w = read(); write({ ...w, stars: Math.min(w.stars + n, MOST) }); },
  // What one choice costs right now: 0 if it is free, already his, or the colour he wears
  cost(key, value) {
    const w = read();
    if (key === 'a' || key === 'b') return value === FIRST[key] || value === w[key] ? 0 : PRICES.web;
    return Object.hasOwn(PRICES[key] ?? {}, value) && !w.owned.includes(`${key}:${value}`) ? PRICES[key][value] : 0;
  },
  can: (key, value) => value !== 'aurora' || secrets.all,
  // Pays for everything in one go, or for nothing
  buy(items) {
    const w = read(), entries = Object.entries(items), total = entries.reduce((n, [k, v]) => n + this.cost(k, v), 0);
    if (total > w.stars || entries.some(([k, v]) => !this.can(k, v))) return false;
    const next = { ...w, owned: [...w.owned], stars: w.stars - total };
    for (const [k, v] of entries) if (this.cost(k, v)) { if (LISTS[k]) next.owned.push(`${k}:${v}`); else next[k] = v; }
    write(next);
    return true;
  },
  // A saved look may only hold what is his
  allow(look) {
    const out = { ...look };
    for (const k of ['suit', 'trim', 'a', 'b']) if (this.cost(k, out[k]) || !this.can(k, out[k])) out[k] = FIRST[k];
    return out;
  },
};
