// Four small working demos, one for each project. Each follows what the real app does, and only runs while on screen.
// Nothing here uses the camera, sends anything or keeps anything.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, still ? 0 : ms));
const inView = (el, change) => new IntersectionObserver((list) => change(list.at(-1).isIntersecting), { threshold: 0.35 }).observe(el);
const make = (tag, props) => Object.assign(document.createElement(tag), props);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* ---------- Neuromo: a face it can read, eyes first ---------- */
// The same limits the real app uses
const EAR = 0.26, SLEEP = 0.7, AWAY = 4;
function face() {
  const at = [], lines = [], ROWS = 13, COLS = 11, id = (r, c) => r * COLS + c;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const v = r / (ROWS - 1), y = v * 2 - 1, turn = ((c / (COLS - 1)) * 2 - 1) * 1.35;
    // Wide at the cheekbones, narrowing to a chin
    const wide = Math.sqrt(Math.max(0, 1 - (Math.abs(y) * 0.97) ** 2.6)) * (y > 0 ? 1 - 0.3 * y ** 1.8 : 1 - 0.06 * y * y);
    const nose = Math.exp(-(((turn / 0.2) ** 2))) * Math.exp(-(((y - 0.12) / 0.24) ** 2)) * 0.24;
    at.push([Math.sin(turn) * wide * 0.76, y, Math.cos(turn) * wide * 0.72 + nose]);
    if (c) lines.push([id(r, c - 1), id(r, c)]);
    if (r) { lines.push([id(r - 1, c), id(r, c)]); if (c) lines.push(r % 2 ? [id(r - 1, c - 1), id(r, c)] : [id(r - 1, c), id(r, c - 1)]); }
  }
  return { at, lines };
}
function watch(root) {
  const canvas = root.querySelector('canvas'), x = canvas.getContext('2d'), mesh = face();
  const say = root.querySelector('.say'), state = root.querySelector('.state'), ratio = root.querySelector('.ratio'), clock = root.querySelector('.timer'), phase = root.querySelector('.phase');
  const [shut, away, rest] = root.querySelectorAll('.desk button');
  const past = [];
  let W = 1, H = 1, live = false, last = 0, open = 1, yaw = 0, tilt = 0, aim = [0, 0], shutFor = 0, awayFor = 0, left = 25 * 60, resting = false, blink = 2, now = '', shown = 1;
  const on = (b) => b.getAttribute('aria-pressed') === 'true';
  const press = (b, v) => b.setAttribute('aria-pressed', v);
  const tell = (key, title, text) => { if (now === key) return; now = key; root.dataset.state = key; state.textContent = title; say.textContent = text; };

  function paint(ear) {
    x.clearRect(0, 0, W, H);
    const s = Math.min(H * 0.35, W * 0.36), cx = W / 2, cy = H * (W < 420 ? 0.5 : 0.45), sy = Math.sin(yaw), ky = Math.cos(yaw), st = Math.sin(tilt), kt = Math.cos(tilt);
    const put = ([px, py, pz]) => { const a = px * ky + pz * sy, b = pz * ky - px * sy, y2 = py * kt - b * st; return [cx + a * s, cy + y2 * s, b * kt + py * st]; };
    const spots = mesh.at.map(put), tone = now === 'asleep' || now === 'lost' ? '255 92 104' : now === 'tired' || now === 'away' ? '255 190 92' : '120 160 245';
    x.globalAlpha = shown;
    x.lineWidth = 1;
    // Two passes, so the side turned away is fainter
    for (const near of [false, true]) {
      x.strokeStyle = `rgb(${tone} / ${near ? 0.42 : 0.1})`;
      x.beginPath();
      for (const [a, b] of mesh.lines) { const p = spots[a], q = spots[b]; if ((p[2] + q[2] > 0.25) === near) { x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); } }
      x.stroke();
    }
    x.fillStyle = `rgb(${tone})`;
    for (const p of spots) if (p[2] > 0.12) x.fillRect(p[0] - 1.2, p[1] - 1.2, 2.4, 2.4);
    // Each eye is the six points the ratio is measured from
    const lid = 0.16 * ear;
    for (const e of [-1, 1]) {
      const six = [[-0.17, 0], [-0.07, -lid], [0.07, -lid], [0.17, 0], [0.07, lid], [-0.07, lid]].map(([a, b]) => put([e * 0.29 + a, -0.2 + b * 1.6, 0.68 - Math.abs(e * 0.29 + a) * 0.24]));
      x.fillStyle = '#060b16'; x.strokeStyle = '#ffc25e'; x.lineWidth = 2.5; x.lineJoin = 'round';
      x.beginPath(); six.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fill();
      const iris = put([e * 0.29, -0.2, 0.64]);
      x.save(); x.clip(); x.fillStyle = `rgb(${tone} / 0.85)`; x.beginPath(); x.arc(iris[0], iris[1], s * 0.075, 0, 7); x.fill(); x.fillStyle = '#060b16'; x.beginPath(); x.arc(iris[0], iris[1], s * 0.033, 0, 7); x.fill(); x.restore();
      x.beginPath(); six.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.stroke();
      x.fillStyle = '#fff'; for (const p of six) { x.beginPath(); x.arc(p[0], p[1], 2.6, 0, 7); x.fill(); }
    }
    x.strokeStyle = `rgb(${tone})`; x.lineWidth = 2;
    x.beginPath(); [[-0.2, 0.5], [-0.07, 0.47], [0, 0.485], [0.07, 0.47], [0.2, 0.5], [0.08, 0.56], [-0.08, 0.56], [-0.2, 0.5]].forEach(([a, b], i) => { const p = put([a, b, 0.72]); i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); }); x.stroke();
    x.globalAlpha = 1;
    // The last seconds of the reading, with the line it must stay above
    const top = H * 0.87, high = H * 0.11, line = (v) => top + high * (1 - clamp(v / 0.4));
    x.strokeStyle = '#8496b8'; x.lineWidth = 1; x.setLineDash([5, 6]); x.beginPath(); x.moveTo(0, line(EAR)); x.lineTo(W, line(EAR)); x.stroke(); x.setLineDash([]);
    x.strokeStyle = `rgb(${tone})`; x.lineWidth = 2.5; x.beginPath(); past.forEach((v, i) => { const px = W - (past.length - 1 - i) * (W / 150); i ? x.lineTo(px, line(v)) : x.moveTo(px, line(v)); }); x.stroke();
  }
  function tick(t) {
    if (!live) return;
    requestAnimationFrame(tick);
    const dt = clamp((t - last) / 1000, 0, 0.1), sec = t / 1000;
    last = t;
    blink -= dt; if (blink < 0) blink = 2.4 + Math.random() * 3;
    const lids = on(shut) ? 0 : blink < 0.13 && !still ? 0.1 : 1;
    open += (lids - open) * (1 - Math.exp(-dt * 22));
    const turn = on(away) ? 1.05 : aim[0] * 0.5;
    yaw += (turn - yaw) * (1 - Math.exp(-dt * 6)); tilt += (aim[1] * 0.25 + (on(shut) ? 0.22 : 0) - tilt) * (1 - Math.exp(-dt * 5));
    shown += ((resting ? 0 : 1) - shown) * (1 - Math.exp(-dt * 7));
    const ear = 0.07 + 0.26 * open + (still ? 0 : Math.sin(sec * 3.1) * 0.006);
    past.push(resting ? 0 : ear); if (past.length > 151) past.shift();
    if (resting) tell('rest', 'Camera off', 'On a break, so nobody is watching.');
    else if (ear < EAR && on(shut)) {
      awayFor = 0; shutFor += dt;
      if (shutFor > SLEEP) tell('asleep', 'Sleeping', 'Alarm! The eyes stayed shut too long.');
      else tell('tired', 'Drowsy?', 'The eyes are closing.');
    } else if (on(away)) {
      shutFor = 0; awayFor += dt;
      if (awayFor > AWAY) tell('lost', 'Distracted', 'Alarm! Looked away for too long.');
      else tell('away', 'Looking away', 'A short glance is fine. A long one is not.');
    } else { shutFor = awayFor = 0; tell('ok', 'Focused', 'Eyes open and facing the work.'); }
    left = Math.max(0, left - dt);
    const m = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    if (clock.textContent !== m) { clock.textContent = m; ratio.textContent = resting ? '' : `Eye ratio ${ear.toFixed(2)}`; }
    if (now !== 'ok' && !resting) ratio.textContent = `Eye ratio ${ear.toFixed(2)}`;
    paint(ear);
  }
  for (const [b, other] of [[shut, away], [away, shut]]) b.addEventListener('click', () => { press(b, !on(b)); press(other, false); });
  rest.addEventListener('click', () => {
    resting = !resting; left = (resting ? 5 : 25) * 60;
    phase.textContent = resting ? 'Break' : 'Focus'; rest.textContent = resting ? 'Back to work' : 'Take a break';
    press(shut, false); press(away, false); shut.disabled = away.disabled = resting;
  });
  root.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); aim = [clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1)]; }, { passive: true });
  root.addEventListener('pointerleave', () => { aim = [0, 0]; });
  new ResizeObserver(() => {
    const r = Math.min(devicePixelRatio, 2);
    W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * r; canvas.height = H * r; x.setTransform(r, 0, 0, r, 0, 0);
    paint(0.33);
  }).observe(canvas);
  inView(root, (seen) => { if (seen && !live) { live = true; last = performance.now(); requestAnimationFrame(tick); } else if (!seen) live = false; });
}

/* ---------- Packet Store: a code at the door, then notes ---------- */
const COLOURS = ['plain', 'teal', 'purple', 'amber', 'rose', 'blue'];
const NOTES = [['Rooftop at 3 am. Bring coffee.', 'amber', true], ['Learn one new thing about networks today.', 'teal'], ['Thread: gold, with a little red and blue.', 'rose'], ['Feed the cat on the ledge.', 'purple'], ['Count the seconds between the flash and the thunder.', 'blue']];
function notes(root) {
  const gate = root.querySelector('.gate'), boxes = [...root.querySelectorAll('.code i')], code = root.querySelector('.mailed'), wall = root.querySelector('.wall');
  const say = root.querySelector('.say'), go = root.querySelector('.run');
  let inside = false;
  const fresh = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000);
  let secret = fresh();
  code.textContent = secret;
  // Pinned notes always sit first
  const sort = () => wall.prepend(...wall.querySelectorAll('.pinned'));
  function add(text, colour = 'plain', pinned = false) {
    const card = make('article', { className: `note-card${pinned ? ' pinned' : ''}` }), area = make('textarea', { value: text, rows: 3, maxLength: 160, ariaLabel: 'Note' }), bar = make('div', { className: 'jobs' });
    const tool = (name, d, act) => { const b = make('button', { type: 'button', ariaLabel: name, title: name, innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>` }); b.addEventListener('click', act); bar.append(b); return b; };
    card.dataset.colour = colour;
    const pin = tool('Pin', 'M9 4h6l-1 6 4 4H6l4-4zM12 14v6', () => { const on = card.classList.toggle('pinned'); pin.ariaPressed = on; sort(); say.textContent = on ? 'Pinned to the top.' : 'Unpinned.'; pin.focus({ preventScroll: true }); });
    pin.ariaPressed = pinned;
    tool('Change colour', 'M12 4c5 6 6 8 6 10a6 6 0 0 1-12 0c0-2 1-4 6-10z', () => { card.dataset.colour = COLOURS[(COLOURS.indexOf(card.dataset.colour) + 1) % COLOURS.length]; say.textContent = `Now ${card.dataset.colour}.`; });
    tool('Delete', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', () => { const next = card.nextElementSibling ?? card.previousElementSibling; card.remove(); go.disabled = false; say.textContent = 'Note deleted.'; (next?.querySelector('textarea') ?? go).focus({ preventScroll: true }); });
    card.append(area, bar);
    wall.append(card);
    if (pinned) sort();
    return area;
  }
  async function enter() {
    go.disabled = true;
    say.textContent = 'Checking the code…';
    for (let i = 0; i < 6; i++) { boxes[i].textContent = secret[i]; boxes[i].classList.add('in'); await wait(110); }
    await wait(350);
    inside = true; gate.hidden = true; wall.hidden = false; go.disabled = false; go.textContent = 'New note';
    wall.replaceChildren(); NOTES.forEach((n) => add(...n));
    say.textContent = 'You are in. Edit, pin, colour or delete any note.';
  }
  go.addEventListener('click', () => {
    if (!inside) return enter();
    const area = add('', COLOURS[1 + (wall.children.length % 5)]);
    area.placeholder = 'Write something'; area.focus({ preventScroll: true }); area.parentElement.scrollIntoView({ block: 'nearest' });
    go.disabled = wall.children.length >= 8;
    say.textContent = go.disabled ? 'That is enough for a demo. Delete one to add another.' : 'A new note.';
  });
}

/* ---------- SecureShare: really encrypted, here in the browser ---------- */
async function keyFrom(word, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(word), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
function vault(root) {
  const text = root.querySelector('textarea'), word = root.querySelector('input'), sealed = root.querySelector('.sealed'), log = root.querySelector('.seen'), what = root.querySelector('.what');
  const say = root.querySelector('.say'), go = root.querySelector('.run'), first = text.value, pass = word.value;
  let box = null, stage = 'write';
  const note = (line) => { log.prepend(make('li', { textContent: `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}  ${line}` })); while (log.children.length > 3) log.lastChild.remove(); };
  const to = (name, label, line) => { stage = root.dataset.stage = name; go.textContent = label; say.textContent = line; text.hidden = name === 'locked'; sealed.hidden = name !== 'locked'; };
  async function lock() {
    if (!text.value.trim() || !word.value) { say.textContent = 'Write a message and a password first.'; return; }
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(word.value, salt), new TextEncoder().encode(text.value)));
    box = { salt, iv, data };
    to('locked', 'Open it', 'Locked. This is all anyone else would see.');
    what.textContent = 'What gets stored';
    text.value = ''; word.value = ''; text.readOnly = true;
    note('Locked. 1 view allowed');
    // It scrambles into place
    const end = btoa(String.fromCharCode(...data)), glyph = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789+/';
    for (let k = still ? 12 : 0; k <= 12; k++) { sealed.textContent = [...end].map((c, i) => (i / end.length < k / 12 ? c : glyph[Math.floor(Math.random() * glyph.length)])).join(''); await wait(32); }
    word.focus({ preventScroll: true });
  }
  async function unlock() {
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, await keyFrom(word.value, box.salt), box.data);
      box = null;
      text.value = new TextDecoder().decode(plain); what.textContent = 'Message';
      to('opened', 'Start again', 'Opened. That was its one view, so the link is gone.');
      note('Opened. The link has expired');
    } catch { say.textContent = word.value ? 'Wrong password. It stays locked.' : 'Type the password you chose.'; word.focus({ preventScroll: true }); }
  }
  go.addEventListener('click', async () => {
    go.disabled = true;
    if (stage === 'write') await lock();
    else if (stage === 'locked') await unlock();
    else { text.value = first; word.value = pass; text.readOnly = false; log.replaceChildren(); to('write', 'Lock it', 'Change the message if you like, then lock it.'); }
    go.disabled = false;
  });
  word.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
}

/* ---------- Morphy: a mood in, a film out ---------- */
// A short list stands in for the AI. The line pictures are drawn for this page, 100 units square.
const FILMS = [
  ['Action', 'Mad Max: Fury Road', '2015', 'George Miller', 'One long chase that never lets go.', '#ff9a3c', 'M8 74h84M30 40a20 20 0 0 1 40 0M50 6v8M22 16l5 7M78 16l-5 7M40 74l8-26M60 74l-8-26M50 56v6M50 68v6'],
  ['Action', 'RRR', '2022', 'S. S. Rajamouli', 'Two friends, fire and water, everything at full volume.', '#ff6a4d', 'M34 74c-16-8-12-26 0-36-2 10 8 10 6-6 14 12 18 34 4 42zM72 34c12 16 14 24 14 30a14 14 0 0 1-28 0c0-6 2-14 14-30z'],
  ['Comedy', 'The Grand Budapest Hotel', '2014', 'Wes Anderson', 'A perfect hotel and a very bad week.', '#ff8fb3', 'M14 80V38h72v42zM26 38V24h48v14M50 24V10M50 10h12v7H50M24 48h8v9h-8zM46 48h8v9h-8zM68 48h8v9h-8zM44 80V66h12v14'],
  ['Comedy', '3 Idiots', '2009', 'Rajkumar Hirani', 'For anyone who has ever feared an exam.', '#ffd166', 'M10 50L88 18 62 80 44 58zM88 18L44 58v22l11-14'],
  ['Horror', 'A Quiet Place', '2018', 'John Krasinski', 'You will hold your breath too.', '#8fb2ff', 'M8 50h10l5-10 7 24 8-44 9 62 8-46 7 28 6-14h24'],
  ['Horror', 'Tumbbad', '2018', 'Rahi Anil Barve', 'Rain, greed and something under the house.', '#e2b04a', 'M50 20a30 30 0 1 0 0 60 30 30 0 1 0 0-60M50 28a22 22 0 1 0 0 44 22 22 0 1 0 0-44M50 38v24M42 44h16M42 56h16'],
  ['Sci-Fi', 'Arrival', '2016', 'Denis Villeneuve', 'First contact, treated as a language lesson.', '#9fd0d8', 'M50 16c22-2 36 14 35 33S70 84 50 84 15 70 15 50 28 17 46 17M50 24c-15 0-27 11-27 26s12 26 27 26 27-12 27-26M85 49l9-5M22 28l-8-8M40 84l-3 9'],
  ['Sci-Fi', 'Interstellar', '2014', 'Christopher Nolan', 'Far away, and all about home.', '#ffb566', 'M50 32a18 18 0 1 0 0 36 18 18 0 1 0 0-36M4 50c20-7 72-7 92 0-20 7-72 7-92 0M26 50c0-34 48-34 48 0'],
  ['Drama', 'Pather Panchali', '1955', 'Satyajit Ray', 'Two children run through a field to see a train.', '#d9e2ef', 'M6 60h88M14 60V44h20v16M40 60V40h20v20M66 60V34h14v26M73 34v-8M76 18c8-6 12 2 20-4M12 82c2-10 0-14-4-18M28 84c2-12 2-14-2-20M46 82c0-10 4-14 6-18M64 84c0-10-2-14-4-20M84 82c0-10 4-12 8-18'],
  ['Drama', 'The Pursuit of Happyness', '2006', 'Gabriele Muccino', 'A hard year, one suit, and no giving up.', '#7ee0a6', 'M50 12l34 18v40L50 88 16 70V30zM16 30l34 18 34-18M50 48v40M27 36v40M39 42v40M61 42v40M73 36v40M16 50l34 18 34-18M33 21l34 18M67 21L33 39'],
];
function films(root) {
  const $ = (s) => root.querySelector(s), moods = [...root.querySelectorAll('.moods button')], poster = $('.poster'), art = $('.poster path'), kept = $('.kept'), heart = $('.keep');
  const saved = new Set(), say = $('.say');
  let at = -1, turn = 0;
  const list = () => { kept.textContent = saved.size ? `Favourites: ${[...saved].join(', ')}` : ''; };
  async function show(i, line) {
    const id = ++turn, [mood, name, year, by, why, ink, d] = FILMS[i];
    at = i;
    moods.forEach((b) => b.setAttribute('aria-pressed', b.textContent === mood));
    poster.classList.add('out');
    await wait(170);
    if (id !== turn) return;
    $('.field').style.setProperty('--ink', ink);
    art.setAttribute('d', d);
    $('.poster b').textContent = name; $('.film h4').textContent = name; $('.film .by').textContent = `${year}, directed by ${by}`; $('.film .why').textContent = why;
    heart.setAttribute('aria-pressed', saved.has(name)); heart.textContent = saved.has(name) ? 'In favourites' : 'Add to favourites';
    say.textContent = line;
    poster.classList.remove('out');
  }
  const pick = (ok) => { const c = FILMS.map((f, i) => i).filter((i) => i !== at && ok(FILMS[i])); return c[Math.floor(Math.random() * c.length)]; };
  for (const b of moods) b.addEventListener('click', () => show(pick((f) => f[0] === b.textContent), `Something with ${b.textContent.toLowerCase()} in it.`));
  $('.like').addEventListener('click', () => show(pick((f) => f[0] === FILMS[at][0]), 'If you liked that one, try this.'));
  $('.any').addEventListener('click', () => show(pick((f) => f[0] !== FILMS[at][0]), 'A surprise, then.'));
  heart.addEventListener('click', () => { const n = FILMS[at][1], on = !saved.has(n); on ? saved.add(n) : saved.delete(n); heart.setAttribute('aria-pressed', on); heart.textContent = on ? 'In favourites' : 'Add to favourites'; list(); });
  show(6, 'Pick a mood. The real app asks an AI; this demo has a short list.');
}

// The light on a card follows the mouse
document.querySelectorAll('.project').forEach((card) => {
  const shine = card.querySelector('.shine');
  let at = null;
  card.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!at) requestAnimationFrame(() => { const r = card.getBoundingClientRect(); shine.style.setProperty('--x', `${at[0] - r.left}px`); shine.style.setProperty('--y', `${at[1] - r.top}px`); at = null; });
    at = [e.clientX, e.clientY];
  }, { passive: true });
});
for (const [name, start] of Object.entries({ watch, notes, vault, films })) document.querySelectorAll(`.demo.${name}`).forEach(start);
