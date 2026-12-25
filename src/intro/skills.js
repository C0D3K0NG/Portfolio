// The words on the skills web: real page text, each one hung from a crossing.
import * as THREE from 'three';
import { SPUN } from './web.js';
import { plucked } from './secrets.js';
import { ramp, clamp, lerp, seeded } from './util.js';

const TOUR = [SPUN + 0.03, 0.94]; // each group lights in turn over this stretch of scroll

export function createSkills(root, web, camera, audio, still) {
  const pin = root.querySelector('.pin'), hint = root.querySelector('.hint');
  const groups = [...root.querySelectorAll('.group')].map((el, g) => ({ el, g, title: el.querySelector('h3') }));
  const items = groups.flatMap(({ el, g }) => [...el.querySelectorAll('li')].map((li) => ({ li, g, n: 0, tilt: 0, spin: 0 })));
  const total = items.length;
  // Each group owns a slice of the web as wide as its share of the skills, clockwise from the top
  let turn = Math.PI / 2;
  for (const s of groups) {
    const wide = (Math.PI * 2 * (items.filter((i) => i.g === s.g).length + 0.6)) / (total + 0.6 * groups.length);
    s.half = wide / 2;
    s.mid = turn - s.half;
    turn -= wide;
  }
  const apart = (x, y) => Math.abs(((x - y + Math.PI * 5) % (Math.PI * 2)) - Math.PI);

  const steps = [...root.querySelectorAll('.steps button')];
  let solo = false; // phones show one group at a time

  // Give every word a crossing in its own slice, with none overlapping
  function layout() {
    const W = root.clientWidth, H = innerHeight, round = (W / H < 1.1 || H <= 500) && !still, v = web.fit(W / H, round), rnd = seeded(7), gap = 5;
    solo = web.alone = round; // upright, or a phone on its side
    web.stops = solo ? groups.length : 0; // a new web for each
    root.classList.toggle('solo', solo);
    const px = web.nodes.map((n) => [(v.cx + n.x * v.rx + 1) * W / 2, (1 - v.cy - n.y * v.ry) * H / 2]);
    for (const i of items) { i.w = i.li.offsetWidth; i.h = i.li.offsetHeight; }
    const walls = ['#menu', '#controls'].map((s) => document.querySelector(s).getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom]);
    const box = (i, n) => [px[n][0] - i.w / 2, px[n][1] - 6, px[n][0] + i.w / 2, px[n][1] + i.h];
    const clash = (p, q) => p[0] < q[2] + gap && q[0] < p[2] + gap && p[1] < q[3] + gap && q[1] < p[3] + gap;
    for (const i of items) {
      i.can = web.nodes.map((_, n) => n).filter((n) => {
        const b = box(i, n), node = web.nodes[n];
        return node.r > 0.15 && b[0] > 6 && b[2] < W - 6 && b[3] < H - 6 && !walls.some((w) => clash(b, w));
      });
      i.own = i.can.filter((n) => apart(web.nodes[n].a, groups[i.g].mid) <= groups[i.g].half);
    }
    if (solo) return spread(W, H, px, box, clash);
    let best = null;
    for (let t = 0; t < 500; t++) {
      const put = [], order = [...items].sort((p, q) => q.w - p.w + (rnd() - 0.5) * 60);
      let bad = 0, room = 0;
      for (const i of order) {
        const free = (list) => list.filter((n) => { const b = box(i, n); return !put.some((o) => clash(b, o.b)); });
        let open = free(i.own);
        if (!open.length) { bad += 1; open = free(i.can).sort((p, q) => apart(web.nodes[p].a, groups[i.g].mid) - apart(web.nodes[q].a, groups[i.g].mid)).slice(0, 2); }
        if (!open.length) { bad += 50; open = i.own.length ? i.own : i.can; }
        const n = open[Math.floor(rnd() * open.length)];
        put.push({ i, n, b: box(i, n) });
      }
      // Of the ones that fit, keep the most evenly spread
      for (const p of put) room += Math.min(...put.map((q) => (p === q ? 1e9 : Math.hypot((px[p.n][0] - px[q.n][0]) * 0.6, px[p.n][1] - px[q.n][1])))) ** 0.5;
      const score = room - bad * 100;
      if (!best || score > best.score) best = { score, put, bad };
    }
    for (const { i, n } of best.put) i.n = n;
    web.hang(items.map((i) => i.n));
    root.dataset.misfits = best.bad;
  }

  // One group at a time: down the web in reading order, stepping from side to side
  function spread(W, H, px, box, clash) {
    const bars = steps[0].getBoundingClientRect().top - root.querySelector('.pin').getBoundingClientRect().top + 22, upright = web.view.tall;
    const top = upright ? bars : 60, foot = H * (upright ? 0.76 : 0.8), sides = upright ? [0.33, 0.67] : [0.55, 0.8];
    const him = upright ? [0, H * 0.7, W * 0.42, H] : [0, 0, W * 0.4, H]; // where he hangs
    let bad = 0;
    for (const { g } of groups) {
      const mine = items.filter((i) => i.g === g), put = [];
      mine.forEach((i, k) => {
        const y = lerp(top + 20, foot - i.h, mine.length > 1 ? k / (mine.length - 1) : 0.5), x = W * sides[(mine.length - k) % 2];
        const far = (n) => Math.hypot(px[n][0] - x, (px[n][1] - y) * 1.6);
        const open = i.can.filter((n) => { const b = box(i, n); return b[1] > top && !clash(b, him) && !put.some((o) => clash(b, o)); });
        if (!open.length) bad++;
        i.n = (open.length ? open : i.can).reduce((a, n) => (far(n) < far(a) ? n : a));
        put.push(box(i, i.n));
      });
    }
    web.hang(items.map((i) => i.n));
    root.dataset.misfits = bad;
  }
  // Scrolls to a group in time for him to swing there. The page stays the only thing that decides what is shown
  let trip = 0;
  function visit(g) {
    g = clamp(g, 0, groups.length - 1);
    const id = ++trip, run = Math.max(1, root.offsetHeight - innerHeight * 2), top = root.getBoundingClientRect().top + scrollY;
    const to = top + ((g + 0.66) / groups.length) * run, gap = (1.1 * run) / groups.length;
    // From far away he skips ahead, so it is always one swing and never five in a blur
    const from = Math.abs(to - scrollY) > gap ? to - Math.sign(to - scrollY) * gap : scrollY, began = performance.now();
    const step = (now) => {
      if (id !== trip) return;
      const k = clamp((now - began) / 1700);
      scrollTo({ top: from + (to - from) * (k * k * (3 - 2 * k)), behavior: 'instant' });
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  for (const e of ['wheel', 'touchstart', 'keydown']) addEventListener(e, () => { trip++; }, { passive: true }); // the visitor always wins
  steps.forEach((b, g) => { b.onclick = () => visit(g); });
  let from = null;
  root.addEventListener('pointerdown', (e) => { from = solo && e.pointerType !== 'mouse' ? { x: e.clientX, y: e.clientY } : null; });
  root.addEventListener('pointerup', (e) => {
    if (!from || lit < 0) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y;
    from = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) visit(lit + (dx < 0 ? 1 : -1));
  });

  /* ---------- Touch ---------- */
  let held = null, lit = -1, p = 0;
  const nudge = { x: 0, y: 0 }, want = { x: 0, y: 0 };
  let last = null;
  const play = (i) => {
    const k = items.indexOf(i), side = Math.sin(k * 7) > 0 ? 1 : -1;
    web.pluck(i.n, side * 1.1, 0.7, -2.6);
    web.glow(i.n);
    i.spin += side * 5;
    audio.pluck(k);
    plucked(k);
    if (solo) navigator.vibrate?.(9); // a tiny buzz, on the phones that can
  };
  for (const i of items) {
    i.li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { held = i; play(i); } });
    // A finger covers the word, so it stays lit a moment after the touch
    i.li.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') { if (held === i) held = null; } else setTimeout(() => { if (held === i) held = null; }, 700);
    });
    i.li.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') held = i; play(i); });
  }
  root.addEventListener('pointerdown', (e) => { if (!e.target.closest('li')) held = null; });
  // Brushing past the threads drags them along
  root.addEventListener('pointermove', (e) => {
    const v = web.view, x = (e.clientX / root.clientWidth) * 2 - 1, y = 1 - (e.clientY / innerHeight) * 2;
    want.x = x; want.y = y;
    const at = { x: (x - v.cx) / v.rx, y: (y - v.cy) / v.ry };
    if (last && web.grow > 0.9 && Math.hypot(at.x, at.y) < 1.05) {
      const dx = clamp(at.x - last.x, -0.2, 0.2), dy = clamp(at.y - last.y, -0.2, 0.2);
      let n = 0, near = 9;
      web.nodes.forEach((q, k) => { const d = Math.hypot(q.x - at.x, q.y - at.y); if (d < near) { near = d; n = k; } });
      web.pluck(n, dx * 4, dy * 4, -Math.hypot(dx, dy) * 7, 0.13);
    }
    last = at;
  });

  const at = new THREE.Vector3();
  let glow = 0, mid = groups[0].mid, half = groups[0].half;
  return {
    layout, nudge,
    active: (k) => lit < 0 || items[k].g === lit,
    // Before the scene is drawn: which part is lit
    aim(scroll, dt) {
      p = scroll;
      const k = (p - TOUR[0]) / (TOUR[1] - TOUR[0]);
      const was = lit;
      if (solo) lit = clamp(Math.floor(p * groups.length), 0, groups.length - 1);
      else lit = held ? held.g : k >= 0 && k < 1 ? Math.floor(k * groups.length) : -1;
      if (solo && was !== lit) {
        steps.forEach((b, g) => { b.classList.toggle('past', g < lit); if (g === lit) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      }
      const soft = dt > 0 ? 1 - Math.exp(-dt * 9) : 1;
      glow = lerp(glow, lit < 0 || solo ? 0 : 1, soft);
      if (lit >= 0) { mid = groups[lit].mid; half = groups[lit].half; }
      web.sector(mid, half, glow);
      nudge.x = lerp(nudge.x, want.x, soft * 0.35);
      nudge.y = lerp(nudge.y, want.y, soft * 0.35);
      for (const s of groups) s.title.classList.toggle('on', s.g === lit && (!solo || p > 0.02));
      root.classList.toggle('named', p > 0.02);
      hint.classList.toggle('on', lit < 0 && p > SPUN);
      root.classList.toggle('arrived', p > 0.0);
    },
    // After it: put each word under its crossing
    place(dt, time) {
      camera.updateMatrixWorld();
      const wide = root.clientWidth; // the picture stops at the scrollbar, so the words must too
      for (const i of items) {
        const node = web.nodes[i.n], on = ramp(web.grow, node.born, node.born + 0.05);
        i.li.classList.toggle('on', on > 0.5);
        i.li.classList.toggle('dim', lit >= 0 && i.g !== lit);
        i.li.classList.toggle('held', i === held);
        if (!on) continue;
        web.at(i.n, at).project(camera);
        // It hangs on a short thread and swings when the web moves
        if (dt > 0) {
          i.spin += (-i.tilt * 90 - i.spin * 3.2 - web.drift(i.n) * 60) * Math.min(dt, 0.03);
          i.tilt = clamp(i.tilt + i.spin * Math.min(dt, 0.03), -0.5, 0.5);
        }
        const sway = dt > 0 ? i.tilt + Math.sin(time * 1.1 + i.n) * 0.018 : 0;
        i.li.style.transform = `translate(${((at.x + 1) * wide / 2 - i.w / 2).toFixed(1)}px, ${((1 - at.y) * innerHeight / 2).toFixed(1)}px) rotate(${sway.toFixed(3)}rad)`;
      }
    },
    items, pin,
  };
}
