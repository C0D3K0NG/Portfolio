// The dressing room: he stands on his ledge while the visitor picks his colours, the weather and the hour.
import { SUITS, TRIMS, WEATHERS, TIMES, FIRST, wear, saved } from './look.js';
import { secrets } from './secrets.js';

const root = document.documentElement, box = document.querySelector('#tune'), form = box.querySelector('form'), cut = document.querySelector('#cut');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function createTune(city, audio, calm) {
  let look = saved.get(), busy = false, angle = 0.55, spin = 0, drag = null, opener = null;
  const show = { angle };
  const LISTS = { suit: SUITS, trim: TRIMS, weather: WEATHERS, time: TIMES };
  const apply = () => { wear(look); city.setting(look); audio.weather(look.weather); };
  const fill = () => {
    for (const k of Object.keys(LISTS)) form.elements[k].value = look[k];
    form.elements.a.value = look.a;
    form.elements.b.value = look.b;
  };
  const change = (next) => { look = { ...look, ...next }; apply(); saved.set(look); if (look.suit === 'ghost' && look.weather === 'snow') secrets.find('ghost'); };
  apply();

  form.addEventListener('input', (e) => change({ [e.target.name]: e.target.value }));
  form.addEventListener('submit', (e) => { e.preventDefault(); leave(); });
  box.querySelector('.first').onclick = () => { change(FIRST); fill(); };
  box.querySelector('.lucky').onclick = () => {
    const any = (o) => { const k = Object.keys(o).filter((id) => id !== 'aurora' || secrets.all); return k[Math.floor(Math.random() * k.length)]; };
    // Two threads from different sides of the colour wheel
    const h = Math.random() * 360, hex = (hue) => { const f = (n) => { const k = (n + hue / 30) % 12; return Math.round(255 * (0.58 - 0.4 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
    change({ suit: any(SUITS), trim: any(TRIMS), weather: any(WEATHERS), time: any(TIMES), a: hex(h), b: hex((h + 90 + Math.random() * 150) % 360) });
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
    fill();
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
    get look() { return look; },
    frame(dt) {
      spin += dt;
      if (!calm && drag === null && spin > 0) angle += dt * 0.22 * Math.min(1, spin);
      show.angle = angle;
      return calm ? 0 : dt;
    },
  };
}
