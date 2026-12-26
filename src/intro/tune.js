// The dressing room: he stands on his ledge while the visitor picks his colours, the weather and the hour.
// Anything can be tried on. What costs stars only stays on if it is bought.
import { SUITS, TRIMS, WEATHERS, TIMES, STOCK, FIRST, wear, saved } from './look.js';
import { secrets } from './secrets.js';
import { wallet, stars } from './wallet.js';

const root = document.documentElement, box = document.querySelector('#tune'), form = box.querySelector('form'), cut = document.querySelector('#cut');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function createTune(city, audio, calm, develop) {
  const deal = box.querySelector('.deal'), note = box.querySelector('.note'), done = box.querySelector('.go'), purse = box.querySelector('.purse b');
  let look = wallet.allow(saved.get()), trying = {}, busy = false, angle = 0.55, spin = 0, drag = null, opener = null;
  const show = { angle };
  const LISTS = { suit: SUITS, trim: TRIMS, weather: WEATHERS, time: TIMES, film: STOCK };
  const worn = () => ({ ...look, ...trying });
  const apply = () => { const l = worn(); wear(l); city.setting(l); develop(l.film); audio.weather(l.weather); };
  const fill = () => {
    const l = worn();
    for (const k of Object.keys(LISTS)) form.elements[k].value = l[k];
    form.elements.a.value = l.a;
    form.elements.b.value = l.b;
  };
  const total = () => Object.entries(trying).reduce((n, [k, v]) => n + wallet.cost(k, v), 0);
  const NAMES = { suit: (v) => `the ${SUITS[v][0]} suit`, trim: (v) => `${TRIMS[v][0].toLowerCase()} trim`, a: () => 'a new first thread', b: () => 'a new second thread' };
  function count() {
    const due = total(), have = wallet.stars, short = due - have, what = Object.entries(trying).map(([k, v]) => NAMES[k](v));
    purse.textContent = have;
    for (const el of form.querySelectorAll('[data-item]')) el.hidden = !wallet.cost(...el.dataset.item.split(':'));
    deal.hidden = !due;
    deal.textContent = short > 0 ? `Play to earn ${stars(short)}` : `Buy for ${stars(due)}`;
    done.textContent = due ? 'Leave without it' : 'Done';
    const list = what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${what.at(-1)}` : what[0];
    const says = due ? `Trying on ${list}${short > 0 ? `, ${stars(due)}` : ''}.` : thanks || (have ? 'Try anything on. You only pay to keep it.' : 'Try anything on. Catch stars in the game to keep it.');
    if (note.textContent !== says) note.textContent = says;
  }
  let thanks = '';
  wallet.onChange(count);
  // Free and owned choices are kept at once; the rest is only tried on
  function change(next) {
    thanks = '';
    for (const [k, v] of Object.entries(next)) {
      delete trying[k];
      if (!wallet.can(k, v)) continue;
      if (wallet.cost(k, v)) trying[k] = v;
      else look = { ...look, [k]: v };
    }
    settle();
  }
  function settle() {
    apply();
    saved.set(look);
    count();
    if (look.suit === 'ghost' && look.weather === 'snow') secrets.find('ghost');
  }
  function buy() {
    const items = trying;
    if (!wallet.buy(items)) return count();
    trying = {};
    look = { ...look, ...items };
    thanks = 'It is yours.';
    audio.play('life');
    settle();
    done.focus({ preventScroll: true }); // the buy button has just gone
  }
  deal.onclick = async () => {
    if (total() <= wallet.stars) return buy();
    await leave();
    document.querySelector('#controls .play').click();
  };
  settle();

  form.addEventListener('input', (e) => change({ [e.target.name]: e.target.value }));
  form.addEventListener('submit', (e) => { e.preventDefault(); leave(); });
  box.querySelector('.first').onclick = () => { change(FIRST); fill(); };
  box.querySelector('.lucky').onclick = () => {
    const any = (o) => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; };
    // Only what the visitor owns or can pay for
    let left = wallet.stars;
    const within = (key, o) => { const id = any(Object.fromEntries(Object.entries(o).filter(([v]) => wallet.can(key, v) && wallet.cost(key, v) <= left))); left -= wallet.cost(key, id); return id; };
    const thread = (key, hex) => { const v = wallet.cost(key, hex) <= left ? hex : look[key]; left -= wallet.cost(key, v); return v; };
    // Two threads from different sides of the colour wheel
    const h = Math.random() * 360, hex = (hue) => { const f = (n) => { const k = (n + hue / 30) % 12; return Math.round(255 * (0.58 - 0.4 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
    change({ suit: within('suit', SUITS), trim: within('trim', TRIMS), weather: any(WEATHERS), time: any(TIMES), film: any(STOCK), a: thread('a', hex(h)), b: thread('b', hex((h + 90 + Math.random() * 150) % 360)) });
    fill();
  };

  async function enter(e) {
    if (busy || root.matches('.gaming, .tuning') || !root.classList.contains('ready')) return;
    busy = true;
    opener = e?.currentTarget ?? null;
    cut.classList.add('on');
    await sleep(calm ? 0 : 210);
    root.classList.add('tuning');
    for (const s of ['main', '#menu']) document.querySelector(s).inert = true;
    thanks = '';
    fill();
    count();
    box.hidden = false;
    angle = 0.55; spin = 0;
    form.querySelector('input:checked').focus({ preventScroll: true });
    await sleep(160);
    cut.classList.remove('on');
    busy = false;
  }
  async function leave() {
    if (busy || !root.classList.contains('tuning')) return;
    busy = true;
    cut.classList.add('on');
    await sleep(calm ? 0 : 210);
    root.classList.remove('tuning');
    trying = {}; // what was not bought stays behind
    settle();
    for (const s of ['main', '#menu']) document.querySelector(s).inert = false;
    box.hidden = true;
    opener?.focus({ preventScroll: true });
    await sleep(120);
    cut.classList.remove('on');
    busy = false;
  }
  document.querySelectorAll('.dress').forEach((b) => b.addEventListener('click', enter));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); });
  const pad = box.querySelector('.pad');
  pad.addEventListener('pointerdown', (e) => { drag = e.clientX; pad.setPointerCapture(e.pointerId); });
  pad.addEventListener('pointermove', (e) => { if (drag === null) return; spin = 0; angle -= (e.clientX - drag) * 0.009; drag = e.clientX; });
  for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, () => { drag = null; spin = -2.5; }); // then he waits before turning on

  return {
    enter, leave, set: change,
    get on() { return root.classList.contains('tuning'); },
    get view() { return this.on ? { show } : null; },
    get look() { return worn(); },
    frame(dt) {
      spin += dt;
      if (!calm && drag === null && spin > 0) angle += dt * 0.22 * Math.min(1, spin);
      show.angle = angle;
      return calm ? 0 : dt;
    },
  };
}
