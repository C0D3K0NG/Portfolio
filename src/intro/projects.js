// Two small working demos: a network to scan and mend, and a board to draw on together.
// They only run while on screen.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const inView = (el, change) => new IntersectionObserver((list) => change(list.at(-1).isIntersecting), { threshold: 0.35 }).observe(el);

/* ---------- The network ---------- */
function lab(root) {
  const hosts = [...root.querySelectorAll('.host')], beam = root.querySelector('.beam');
  const say = root.querySelector('.say'), run = root.querySelector('.run');
  const set = (h, state, note) => { h.dataset.state = state; h.querySelector('small').textContent = note; h.disabled = state !== 'weak'; };
  const left = () => hosts.filter((h) => h.dataset.state === 'weak').length;
  let busy = false;
  const found = (h) => (h.dataset.flaw ? set(h, 'weak', h.dataset.flaw) : set(h, 'ok', 'Looks good'));
  const report = () => {
    const n = left();
    root.classList.toggle('clear', !n);
    say.textContent = n ? `${n} weak ${n === 1 ? 'spot' : 'spots'} found. Press a flagged machine to fix it.` : 'All fixed. The network is safe.';
  };
  async function scan() {
    if (busy) return;
    busy = run.disabled = true;
    root.classList.remove('clear');
    hosts.forEach((h) => set(h, 'new', 'Not checked'));
    say.textContent = 'Scanning the network…';
    if (!still) {
      const start = performance.now(), wide = root.querySelector('.field');
      beam.style.opacity = 1;
      for (let k = 0; k < 1;) {
        await new Promise(requestAnimationFrame);
        k = Math.min(1, (performance.now() - start) / 2600);
        beam.style.transform = `translateX(${k * wide.clientWidth}px)`;
        for (const h of hosts) if (h.dataset.state === 'new' && k * 100 > +h.dataset.x) found(h);
      }
      beam.style.opacity = 0;
    } else hosts.forEach(found);
    busy = run.disabled = false;
    run.textContent = 'Scan again';
    report();
  }
  for (const h of hosts) h.addEventListener('click', () => {
    if (h.dataset.state !== 'weak' || busy) return;
    set(h, 'fixed', h.dataset.fix);
    report();
    // Keep the keyboard going: on to the next one, or back to the scan button
    (hosts.find((o) => o.dataset.state === 'weak') ?? run).focus({ preventScroll: true });
  });
  run.addEventListener('click', scan);
  let begun = false;
  inView(root, (on) => { if (on && !begun) { begun = true; scan(); } });
}

/* ---------- The board ---------- */
// His hood, the opening of it, two eyes, and the cloak over his shoulders
const FACE = [
  'M8 96C10 82 20 77 29 74 21 60 20 40 30 25 36 16 44 9 50 2 56 9 64 16 70 25 80 40 79 60 71 74 80 77 90 82 92 96',
  'M50 17C38 26 32 38 33 52 34 65 41 74 50 78 59 74 66 65 67 52 68 38 62 26 50 17Z',
  'M47 59C40 58 37 52 37 46 43 48 47 52 47 59Z', 'M53 59C60 58 63 52 63 46 57 48 53 52 53 59Z',
  'M29 74C36 84 43 88 50 89 57 88 64 84 71 74',
];
const touch = matchMedia('(pointer: coarse)').matches;
const MINE = '#ff4657', THEIRS = '#5b8dff';

function board(root) {
  const canvas = root.querySelector('canvas'), x = canvas.getContext('2d');
  const say = root.querySelector('.say'), wipe = root.querySelector('.run'), may = root.querySelector('.may'), draw = root.querySelector('.draw');
  const tags = { me: root.querySelector('.tag.me'), them: root.querySelector('.tag.them') };
  let W = 1, H = 1, strokes = [], mine = null, live = false, queued = false, turn = 0;

  const paint = () => {
    queued = false;
    x.clearRect(0, 0, W, H);
    x.lineCap = x.lineJoin = 'round';
    x.lineWidth = Math.max(3, W / 170);
    for (const s of strokes) {
      if (s.at.length < 2) continue;
      x.strokeStyle = s.ink;
      x.beginPath();
      s.at.forEach(([u, v], i) => (i ? x.lineTo(u * W, v * H) : x.moveTo(u * W, v * H)));
      x.stroke();
    }
  };
  const soon = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  const point = (tag, u, v) => { tag.style.opacity = 1; tag.style.transform = `translate(${u * W}px, ${v * H}px)`; tag.classList.toggle('flip', u * W > W - 96); };
  const add = (ink) => { const s = { ink, at: [] }; strokes.push(s); if (strokes.length > 60) strokes.shift(); return s; };
  new ResizeObserver(() => {
    const r = Math.min(devicePixelRatio, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * r; canvas.height = H * r;
    x.setTransform(r, 0, 0, r, 0, 0);
    paint();
  }).observe(canvas);

  // Points along a drawing 100 units square, placed on the board and kept in proportion
  const trace = (d, cu, cv, size) => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    const long = p.getTotalLength(), n = Math.ceil(long / 3), k = Math.min(size * H, W * 0.66) / 100;
    return Array.from({ length: n + 1 }, (_, i) => { const q = p.getPointAtLength((long * i) / n); return [cu + ((q.x - 50) * k) / W, cv + ((q.y - 50) * k) / H]; });
  };
  // Your teammate sketches a face you may know
  async function sketch() {
    const id = ++turn;
    say.textContent = `Your teammate is drawing. ${touch && !root.classList.contains('drawing') ? 'Press Draw to join in.' : 'Join in anywhere on the board.'}`;
    for (const d of FACE) {
      const s = add(THEIRS), path = trace(d, W > H * 1.2 ? 0.3 : 0.5, 0.5, 0.8);
      for (const [u, v] of path) {
        while (!live && id === turn) await wait(200);
        if (id !== turn || !may.checked) { if (id === turn) tags.them.style.opacity = 0.35; return; }
        s.at.push([u, v]);
        if (!still) { point(tags.them, u, v); soon(); await wait(16); }
      }
      soon();
    }
  }
  // Every line you draw is answered in blue a moment later, mirrored, as if across the table
  const answer = async (u, v, s) => {
    const id = turn;
    await wait(still ? 0 : 260);
    if (id !== turn || !may.checked) return;
    s.echo ??= add(THEIRS);
    s.echo.at.push([1 - u, v]);
    point(tags.them, 1 - u, v);
    soon();
  };
  const where = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || (e.pointerType === 'touch' && !root.classList.contains('drawing'))) return;
    canvas.setPointerCapture(e.pointerId);
    if (strokes.length && !mine) turn++; // the sketch stops so you have the floor
    mine = add(MINE);
    say.textContent = may.checked ? 'You are both drawing, live.' : 'Only you can draw now.';
    const [u, v] = where(e);
    mine.at.push([u, v], [u + 0.001, v]);
    answer(u, v, mine);
    soon();
  });
  canvas.addEventListener('pointermove', (e) => {
    const [u, v] = where(e);
    if (e.pointerType === 'mouse' || mine) point(tags.me, u, v);
    if (!mine) return;
    mine.at.push([u, v]);
    answer(u, v, mine);
    soon();
  });
  const lift = () => { mine = null; };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', () => { if (!mine) tags.me.style.opacity = 0; });
  wipe.addEventListener('click', () => { turn++; strokes = []; mine = null; soon(); if (may.checked) sketch(); else say.textContent = 'A clean board, all yours.'; });
  may.addEventListener('change', () => {
    tags.them.classList.toggle('locked', !may.checked);
    tags.them.style.opacity = may.checked ? 1 : 0.35;
    say.textContent = may.checked ? 'Your teammate can draw again.' : 'Your teammate can only watch now.';
  });
  // On a touch screen a finger scrolls the page until you choose to draw
  draw.addEventListener('click', () => {
    const on = root.classList.toggle('drawing');
    draw.textContent = on ? 'Done drawing' : 'Draw';
    say.textContent = on ? 'Draw with your finger.' : 'You can scroll past the board again.';
  });
  let begun = false;
  inView(root, (on) => { live = on; if (on && !begun) { begun = true; sketch(); } });
}

document.querySelectorAll('.lab').forEach(lab);
document.querySelectorAll('.board').forEach(board);
