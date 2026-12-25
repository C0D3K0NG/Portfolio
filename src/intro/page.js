// The reading sections: a thread that follows the scroll, the menu, and the small helpers around them.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.add('js');

const seen = new IntersectionObserver((list) => {
  for (const e of list) {
    if (e.isIntersecting) e.target.classList.add('seen');
  }
}, { threshold: 0.3 });
document.querySelectorAll('.path li, .before').forEach((el) => seen.observe(el));

const root = document.documentElement, $ = (s) => document.querySelector(s);
const path = $('.path'), menu = $('#menu'), links = [...menu.querySelectorAll('a')], cut = $('#cut');
const parts = links.map((a) => $(a.hash));
const topOf = (el) => el.getBoundingClientRect().top + scrollY;

// Where each menu entry lands. Skills opens with the web already spun; the last one is the end of the page.
function places() {
  const end = root.scrollHeight - innerHeight;
  return parts.map((el) => {
    let y = topOf(el);
    if (el.id === 'skills' && root.matches('.web-on:not(.no-gl)') && !still) y += (el.offsetHeight - innerHeight * 2) * (el.classList.contains('solo') ? 0.11 : 0.385);
    return el.id === 'contact' ? end : Math.min(y, end);
  });
}

const wordsRead = [...document.querySelectorAll('.lines span')], slider = $('.slider');
if (still) wordsRead.forEach((w) => w.classList.add('lit'));
const buttons = $('#controls');
let queued = false, before = scrollY, calmDown = 0, turned = scrollY;
const draw = () => {
  queued = false;
  const r = path.getBoundingClientRect(), y = scrollY, stops = places();
  if (r.bottom > 0 && r.top < innerHeight) path.style.setProperty('--drawn', still ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.72 - r.top) / r.height)).toFixed(4));
  if (r.bottom > 0 && r.top < innerHeight && !still) {
    // The first words are lit on arrival, the last just before the story leaves
    const box = $('.origin').getBoundingClientRect(), read = (innerHeight * 0.55 - box.top) / Math.max(1, Math.min(box.height - innerHeight * 0.7, innerHeight * 0.9));
    wordsRead.forEach((w, k) => w.classList.toggle('lit', k / wordsRead.length < read));
    slider.style.setProperty('--sway', `${Math.max(-32, Math.min(32, (y - before) * 0.35)).toFixed(1)}deg`);
    clearTimeout(calmDown);
    calmDown = setTimeout(() => slider.style.setProperty('--sway', '0deg'), 90);
  }
  // Phones: 'down' after a steady scroll down, gone after a small scroll up or at the very end
  const down = root.classList.contains('down');
  if (down ? y > turned : y < turned) turned = y;
  if (y >= stops[stops.length - 1] - 60 || (down && y < turned - 24)) { root.classList.remove('down'); turned = y; }
  else if (!down && y > turned + 90) { root.classList.add('down'); turned = y; }
  before = y;
  let i = stops.length - 2;
  while (i > 0 && y < stops[i]) i--;
  const along = Math.min(1, Math.max(0, (y - stops[i]) / Math.max(1, stops[i + 1] - stops[i])));
  menu.style.setProperty('--at', ((i + along) / (stops.length - 1)).toFixed(4));
  // The section filling the middle of the screen is the current one
  let now = 0;
  parts.forEach((el, k) => { if (el.getBoundingClientRect().top <= innerHeight * 0.5) now = k; });
  links.forEach((a, k) => (k === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  // The buttons float over the city, and step aside once a page of text slides in behind them
  const row = buttons.getBoundingClientRect().bottom;
  const text = (line) => {
    let at = 0;
    parts.forEach((el, k) => { if (el.getBoundingClientRect().top <= line) at = k; });
    return !['top', 'skills'].includes(parts[at].id);
  };
  root.classList.toggle('reading', text(56)); // the menu gets a dark backing
  root.classList.toggle('aside', text(row));
};
const soon = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
addEventListener('scroll', soon, { passive: true });
addEventListener('resize', soon);
new ResizeObserver(soon).observe($('main'));
draw();

// A jump is a film cut: a blink of black, then the new scene. No rushing past ten screens.
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let jump = 0;
async function go(i, quick) {
  const id = ++jump;
  cut.classList.add('on');
  await pause(quick ? 0 : 210);
  if (id !== jump) return;
  scrollTo({ top: places()[i], behavior: 'instant' });
  parts[i].focus({ preventScroll: true });
  root.classList.remove('down');
  turned = scrollY;
  await pause(140);
  if (id === jump) cut.classList.remove('on');
}
const find = (hash) => links.findIndex((a) => a.hash === hash);
const bare = () => location.pathname + location.search;
links.forEach((a, i) => a.addEventListener('click', (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  if (location.hash !== a.hash) history.pushState(null, '', i ? a.hash : bare());
  go(i);
}));
// 1 to 5 jump to the sections
addEventListener('keydown', (e) => {
  const i = '12345'.indexOf(e.key);
  if (i < 0 || e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (!root.classList.contains('ready') || root.matches('.gaming, .tuning') || $('dialog[open]') || e.target.matches?.('input, textarea')) return;
  links[i].click();
});
links.forEach((a, i) => a.setAttribute('aria-keyshortcuts', i + 1));
addEventListener('popstate', () => { if (root.classList.contains('ready')) go(Math.max(0, find(location.hash))); });

// A link such as /#projects goes straight there, without the film
const asked = find(location.hash);
if (asked > 0) {
  const watch = new MutationObserver(() => {
    if (!root.classList.contains('ready')) return;
    watch.disconnect();
    go(asked, true);
  });
  watch.observe(root, { attributeFilter: ['class'] });
  setTimeout(() => $('#skip').click());
}
$('#replay').addEventListener('click', () => history.replaceState(null, '', bare()));

// The quick view. Its own address, #quick, can be sent to someone directly.
const brief = $('#brief');
const openBrief = () => { if (!brief.open) { brief.showModal(); root.classList.add('brief'); skipFilm(); } };
const skipFilm = () => { if (!root.classList.contains('ready')) $('#skip').click(); };
document.querySelectorAll('.quick').forEach((b) => b.addEventListener('click', openBrief));
brief.querySelector('.shut').addEventListener('click', () => brief.close());
brief.addEventListener('close', () => {
  root.classList.remove('brief');
  if (location.hash === '#quick') history.replaceState(null, '', bare());
});
if (location.hash === '#quick') setTimeout(openBrief);
addEventListener('hashchange', () => { if (location.hash === '#quick') openBrief(); });

// Trying to scroll during the film points to the way out
const skip = $('#skip');
const nudge = () => { if (root.classList.contains('playing')) skip.classList.add('nudge'); };
addEventListener('wheel', nudge, { passive: true });
addEventListener('touchmove', nudge, { passive: true });
skip.addEventListener('animationend', () => skip.classList.remove('nudge'));

const copy = $('#copy'), said = copy.firstElementChild, words = said.textContent;
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('.mail').textContent);
    said.textContent = 'Copied';
  } catch {
    getSelection().selectAllChildren($('.mail'));
    said.textContent = 'Selected, now press copy';
  }
  setTimeout(() => (said.textContent = words), 2500);
});

// Phones open their own share sheet; elsewhere the link is copied
const share = $('#share'), told = share.firstElementChild, label = told.textContent;
share.hidden = false;
share.addEventListener('click', async () => {
  const url = $('link[rel=canonical]').href;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: document.title, url });
    await navigator.clipboard.writeText(url);
    told.textContent = 'Link copied';
  } catch (e) {
    if (e.name === 'AbortError') return; // they closed the sheet
    told.textContent = 'Could not share';
  }
  setTimeout(() => (told.textContent = label), 2500);
});

// The time where he lives, so nobody has to work it out before writing
const clock = $('.clock'), hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });
const tick = () => { clock.textContent = `It's ${hour.format(new Date())} here.`; setTimeout(tick, 60000 - (Date.now() % 60000) + 50); };
tick();
