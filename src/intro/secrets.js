// Seven small things hidden around the site. Finding them all unlocks the Aurora suit.
import { content } from '../content.js';

const list = content.secrets.list, total = Object.keys(list).length;
const box = document.querySelector('#found'), lock = document.querySelector('.locked'), KEY = 'secrets';
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v.filter((id) => Object.hasOwn(list, id)) : []; } catch { return []; } };
const got = new Set(read()), hear = [];
let hide = 0;

function show() {
  const all = got.size === total;
  lock.classList.toggle('open', all);
  lock.querySelector('input').disabled = !all;
  lock.querySelector('small').textContent = all ? '' : `${got.size} of ${total} secrets`;
}
show();

export const secrets = {
  list, total,
  has: (id) => got.has(id),
  get count() { return got.size; },
  get all() { return got.size === total; },
  onFind: (fn) => hear.push(fn),
  find(id) {
    if (got.has(id)) return false;
    got.add(id);
    try { localStorage.setItem(KEY, JSON.stringify([...got])); } catch { /* private mode */ }
    show();
    const says = `${list[id].found} ${got.size === total ? content.secrets.all : `Secret ${got.size} of ${total}.`}`;
    box.textContent = says;
    box.classList.add('on');
    clearTimeout(hide);
    hide = setTimeout(() => box.classList.remove('on'), got.size === total ? 9000 : 5000);
    for (const fn of hear) fn(says);
    return true;
  },
};

// The little mask on the menu thread winks back
const him = document.querySelector('#menu .him');
him.addEventListener('click', () => {
  him.classList.add('wink');
  setTimeout(() => him.classList.remove('wink'), 450);
  secrets.find('wink');
});

// Five different skills plucked in quick succession make a chord
let recent = [];
export function plucked(k) {
  const now = performance.now();
  recent = recent.filter((r) => now - r.at < 3000 && r.k !== k);
  recent.push({ k, at: now });
  if (recent.length >= 5) secrets.find('chord');
}
