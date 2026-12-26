// The rules of the endless swing: an avenue that never ends, a rope that can only pull, and things in the way.
// No drawing in here, so the whole game can be played by a script as well as by a person.
import { clamp, ramp, seeded } from './util.js';
import { POWERS, KINDS } from './powers.js';

export const ROW = 29, ROWS = 12, HZ = 120, LIVES = 3, STARS_PER_LIFE = 12;
const G = 12.5, FIRE = 0.13, SNAP = 1.02; // a line lets go by itself past this angle
const HERO = 0.65, REACH = 2.7; // how wide he is to a hurdle, and how far he can grab a star
const CLOSE = 2.4, LOW = 13; // passing a hurdle this near, or the street this low, is worth something
export const DARE = 15;
const SKY = 87; // flight carries him over everything that hangs in the avenue
const BREAKS = ['sign', 'drone', 'firewall']; // nobody on board

// The buildings either side, in a pattern that repeats every ROWS rows. side: +1 is the left of the screen.
export function avenue() {
  const rnd = seeded(29), rows = [];
  for (let i = 0; i < ROWS; i++) for (const side of [1, -1]) {
    const w = 18 + rnd() * 7, d = 19 + rnd() * 7;
    rows.push({ side, row: i, x: side * ROW, z: i * ROW, w, d, h: 104 + Math.round(rnd() ** 1.6 * 58) });
  }
  return rows;
}
const LOTS = avenue();
const lot = (side, row) => LOTS[(((row % ROWS) + ROWS) % ROWS) * 2 + (side > 0 ? 0 : 1)];

// How far from the middle of the avenue the wall on one side stands
export const faceAt = (side, z) => ROW - lot(side, Math.round(z / ROW)).w / 2;

// The nearest real wall to a wished-for spot
function grab(side, y, z) {
  let best = null, cost = Infinity;
  const near = Math.round(z / ROW);
  for (let r = near - 1; r <= near + 1; r++) {
    const w = lot(side, r), at = clamp(z, r * ROW - w.d / 2 + 1.2, r * ROW + w.d / 2 - 1.2), c = Math.abs(at - z);
    if (c < cost) { cost = c; best = { ax: w.x - side * w.w / 2, ay: Math.min(y, w.h - 2), az: at, side }; }
  }
  return best;
}

// One small step of his body. hold: +1 or -1 while a side is held, 0 when it is let go.
export function move(b, hold, dt, pace) {
  if (hold !== b.held) { b.held = hold; b.ready = true; }
  let event = null;
  if (b.t < b.fly) {
    // Flying: the two sides steer, the height looks after itself
    if (b.line) { b.last = b.line; Object.assign(b.last, { end: b.t, ox: b.x, oy: b.y, oz: b.z }); b.line = null; b.rope = 0; event = 'free'; }
    b.vy += ((SKY - b.y) * 2.4 - b.vy * 2.7) * dt;
    b.vx += ((hold * 9 - b.x) * 5 - b.vx * 4) * dt;
    b.vz += (pace + 12 - b.vz) * 1.6 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.t += dt;
    b.lane = 0; b.load *= 1 - 6 * dt; b.ready = true;
    return event;
  }
  const drop = (kick) => {
    b.last = b.line;
    Object.assign(b.last, { end: b.t, ox: b.x, oy: b.y, oz: b.z });
    b.line = null;
    b.rope = 0;
    b.vy += kick;
    event = 'free';
  };
  if (b.line && hold !== b.line.side) {
    const past = Math.atan2(b.z - b.line.az, b.line.ay - b.y);
    // A well-timed release throws him upward, and more so when he is low: a plain rhythm keeps him in the air
    drop(b.t > b.line.caught ? (past > 0 ? 4 : 1.5) + clamp((52 - b.y) / 4.5, 0, 9) : 0);
  }
  if (hold && !b.line && b.ready) {
    b.ready = false;
    b.line = { ...grab(hold, Math.min(b.y + 27, 101), b.z + 10 + b.vz * 0.28), fired: b.t, caught: b.t + FIRE, end: Infinity };
    b.lane = hold * 7;
    event = 'fire';
  }
  b.vy -= G * dt;
  if (b.t < b.glide && !b.line && b.vy < 0) { b.vy += G * 0.7 * dt; if (b.vy < -5.5) b.vy += (-5.5 - b.vy) * 4 * dt; } // the wings hold him up
  const speed = Math.hypot(b.vx, b.vy, b.vz), air = 1 - 0.0042 * dt * speed;
  b.vx *= air; b.vy *= air; b.vz *= air;
  b.vz += clamp(pace - b.vz, -4, 10) * 1.3 * dt;
  b.vx += ((b.lane * (b.line ? 1 : 0.8) - b.x) * 2.6 - b.vx * 2.4) * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  b.load *= 1 - 6 * dt;
  const l = b.line;
  if (l && b.t >= l.caught) {
    let dx = b.x - l.ax, dy = b.y - l.ay, dz = b.z - l.az;
    const len = Math.hypot(dx, dy, dz);
    if (!b.rope) b.rope = len * 0.995;
    // The spool winds in, and hurries when the arc would end in the traffic
    b.rope -= (2.6 + clamp(b.rope - (l.ay - 13), 0, 9) * 1.5) * dt * ramp(b.t, l.caught, l.caught + 0.3);
    if (len > b.rope) {
      dx /= len; dy /= len; dz /= len;
      const out = b.vx * dx + b.vy * dy + b.vz * dz, give = 1 - Math.exp(-13 * dt), back = (len - b.rope) * give;
      if (out > 0) { b.vx -= dx * out * give; b.vy -= dy * out * give; b.vz -= dz * out * give; }
      b.x -= dx * back; b.y -= dy * back; b.z -= dz * back;
      b.load = Math.max(b.load, ((b.vx ** 2 + b.vy ** 2 + b.vz ** 2) / b.rope + G) / G);
    }
    if (Math.atan2(b.z - l.az, l.ay - b.y) > SNAP) drop(1.5 + clamp((52 - b.y) / 4.5, 0, 9));
  }
  if (b.x > 13 || b.x < -13) { b.x = clamp(b.x, -13, 13); b.vx *= -0.3; }
  b.t += dt;
  return event;
}

// Where each part of a hurdle is at a given moment. [x, y, z, width, height, depth]
export function parts(h, t) {
  if (h.kind === 'drone') return [[h.x + Math.sin(t * h.rate + h.phase) * h.span, h.y + Math.sin(t * 1.9 + h.phase) * 0.5, h.z, 2.6, 0.9, 2.6]];
  if (h.kind === 'crane') {
    const sway = Math.sin(t * 1.3 + h.phase) * 2;
    return [[h.side * 7, h.y, h.z, 26, 1.6, 1.6], [-h.side * 3 + sway, h.y - 11, h.z, 4.6, 4.6, 4.6]];
  }
  if (h.kind === 'lift') return [[h.side * 10.5, h.y + Math.sin(t * 0.75 + h.phase) * 8, h.z, 13, 2.2, 2.6]]; // window cleaners, up and down one wall
  if (h.kind === 'firewall') return [[Math.sin(t * 0.55 + h.phase) * 6.5, h.y, h.z, 7, 25, 0.8]]; // a sheet of light that slides from side to side
  if (h.kind === 'copter') {
    const x = Math.sin(t * 0.5 + h.phase) * 7, y = h.y + Math.sin(t * 1.1 + h.phase) * 1.2;
    return [[x, y, h.z, 6.4, 2.8, 2.6], [x, y + 2, h.z, 10, 0.3, 9]];
  }
  if (h.kind === 'bridge') return [[0, h.y, h.z, 42, 5, 6]];
  return [[h.side * 10.5, h.y, h.z, 19, h.tall, 1.2]]; // a billboard
}
// How much air there is between him and a hurdle
function gap(b, h, t) {
  if (Math.abs(h.z - b.z) > 6) return Infinity;
  return Math.sqrt(Math.min(...parts(h, t).map(([x, y, z, w, hi, d]) => Math.max(0, Math.abs(b.x - x) - w / 2) ** 2 + Math.max(0, Math.abs(b.y - y) - hi / 2) ** 2 + Math.max(0, Math.abs(b.z - z) - d / 2) ** 2)));
}
const strikes = (b, h, t) => gap(b, h, t) < HERO;

export function createRun(seed = 1) {
  const body = () => ({ x: 0, y: 74, z: 0, vx: 0, vy: 5, vz: 23, t: 0, rope: 0, line: null, last: null, lane: 0, load: 0, held: 0, ready: true, glide: 0, fly: 0, boost: 0, magnet: 0 });
  const g = { b: body(), hurdles: [], stars: [], powers: [], shield: false, used: 0, broken: null, from: 0, lives: LIVES, caught: 0, safe: 0, state: 'demo', slow: 1, near: 0, skims: 0, past: {}, knock: 0 };
  let rnd = seeded(seed), nextAt = 0, powerAt = 0, bag = [], before = '', plan = null, bank = 0, low = false;

  function begin(state, s) {
    rnd = seeded(s);
    Object.assign(g, { state, from: g.b.z, lives: LIVES, caught: 0, safe: g.b.t + 1.5, slow: 1, hurdles: [], stars: [], powers: [], shield: false, used: 0, broken: null, near: 0, skims: 0, past: {}, knock: g.b.z });
    Object.assign(g.b, { glide: 0, fly: 0, boost: 0, magnet: 0 });
    low = false;
    bag = [];
    powerAt = g.b.z + 170;
    nextAt = g.b.z + 125;
    before = '';
    plan = null;
  }
  const gone = () => g.b.z - g.from;
  const pace = () => 27 + Math.min(13, Math.max(0, gone()) / 150) + (g.b.t < g.b.boost ? 12 : 0);

  // Hurdles come one at a time, further apart than one swing needs, and never the same kind twice running
  function build() {
    while (nextAt < g.b.z + 460) {
      const far = nextAt - g.from, kinds = ['sign', 'sign', far > 150 && 'lift', far > 250 && 'drone', far > 340 && 'firewall', far > 480 && 'crane', far > 620 && 'bridge', far > 700 && 'copter'].filter((k) => k && (k !== before || k === 'sign'));
      const kind = kinds[Math.floor(rnd() * kinds.length)], side = rnd() < 0.5 ? 1 : -1;
      before = kind;
      g.hurdles.push({ kind, side, z: nextAt, y: { sign: 50, drone: 48, crane: 62, bridge: 38, lift: 48, firewall: 50, copter: 50 }[kind] + rnd() * { sign: 16, drone: 20, crane: 10, bridge: 9, lift: 14, firewall: 14, copter: 16 }[kind], tall: 17 + rnd() * 9,
        x: 0, span: 3 + rnd() * 4, rate: 0.9 + rnd() * 0.5, phase: rnd() * 6.28, face: Math.floor(rnd() * 8), hit: false, air: Infinity, gone: false });
      const gap = Math.max(64, 98 - far * 0.012) + rnd() * 18;
      // A string of stars between hurdles, along the line a good swing would take
      if (nextAt > powerAt) {
        // Something useful instead. Each kind comes round once before any comes twice
        if (!bag.length) bag = KINDS.map((k) => [rnd(), k]).sort((p, q) => p[0] - q[0]).map(([, k]) => k);
        g.powers.push({ kind: bag.pop(), x: (kind === 'sign' ? -side : rnd() < 0.5 ? 1 : -1) * (2.5 + rnd() * 3), y: 48 + rnd() * 10, z: nextAt + gap * 0.5, got: 0 });
        powerAt = nextAt + 230 + rnd() * 90;
      } else if (rnd() < 0.8) {
        const lane = (kind === 'sign' ? -side : rnd() < 0.5 ? 1 : -1) * (3 + rnd() * 3), low = 40 + rnd() * 12;
        for (let i = 0; i < 5; i++) g.stars.push({ x: lane, y: low + 9 * ((i - 2) / 2) ** 2, z: nextAt + gap * 0.5 + (i - 2) * 6, got: 0 });
      }
      nextAt += gap;
    }
    while (g.hurdles[0]?.z < g.b.z - 30) g.hurdles.shift();
    while (g.stars[0]?.z < g.b.z - 30) g.stars.shift();
    while (g.powers[0]?.z < g.b.z - 30) g.powers.shift();
  }
  function take(kind) {
    const b = g.b, { secs } = POWERS[kind];
    g.used++;
    if (kind === 'shield') { g.shield = true; return; }
    b[kind] = Math.max(b[kind], b.t) + secs;
    if (kind !== 'fly') return;
    // A row of stars up there, winding from side to side
    for (let i = 0; i < 6; i++) g.stars.push({ x: Math.sin(i * 0.9 + b.z) * 6, y: SKY - 1, z: b.z + 75 + i * 19, got: 0 });
    g.stars.sort((p, q) => p.z - q.z);
  }

  // The computer player: tries a few swings in its head and takes the one that ends best.
  // depth 2 also checks that another good swing can follow.
  const ANGLES = [0.3, 0.55, 0.85], WAITS = [0, 0.2, 0.4, 0.65, 0.95, 1.3];
  function options(b, ahead, stars) {
    const out = [];
    for (const wait of WAITS) for (const side of [1, -1]) for (const angle of ANGLES) {
      const c = { ...b, line: b.line && { ...b.line }, last: null };
      let loose = false, freeAt = 0, dead = 0, got = 0;
      for (let k = 0; k < 220 && !dead; k++) {
        const go = c.t >= b.t + wait && !loose;
        if (go && c.line && Math.atan2(c.z - c.line.az, c.line.ay - c.y) > angle) { loose = true; freeAt = c.t; }
        const had = c.line;
        move(c, go && !loose ? side : 0, 1 / 60, pace());
        if (had && !c.line && !freeAt) { loose = true; freeAt = c.t; }
        if (c.y < 9 || ahead.some((h) => strikes(c, h, c.t))) dead = k + 1;
        for (const s of stars) if (Math.abs(s.z - c.z) < 0.3 && Math.hypot(s.x - c.x, s.y - c.y) < REACH) got++;
        if (freeAt && c.t > freeAt + 0.12) break;
      }
      out.push({ end: c, fire: b.t + wait, side, angle, done: false, until: (freeAt || c.t) + 0.12, worth: dead ? dead - 1000 : 200 + got * 6 - Math.abs(c.y + c.vy * 0.8 - 62) - wait * 4 - (side === b.last?.side ? 5 : 0) });
    }
    return out.sort((p, q) => q.worth - p.worth);
  }
  function pilot(depth = 1) {
    const b = g.b;
    if (!plan || b.t >= plan.until) {
      const ahead = g.hurdles.filter((h) => h.z > b.z - 5 && h.z < b.z + 190), stars = [...g.stars, ...g.powers].filter((s) => !s.got && s.z > b.z && s.z < b.z + 120);
      const list = options(b, ahead, stars);
      plan = list[0];
      if (depth > 1) {
        let top = -Infinity;
        for (const o of list.slice(0, 14)) if (o.worth > 0) {
          const total = o.worth + options(o.end, ahead, stars)[0].worth;
          if (total > top) { top = total; plan = o; }
        }
      }
    }
    if (b.t < plan.fire) return 0;
    if (!plan.done && ((b.t > plan.fire + 0.05 && !b.line) || (b.line && Math.atan2(b.z - b.line.az, b.line.ay - b.y) > plan.angle))) plan.done = true;
    return plan.done ? 0 : plan.side;
  }

  // What is working right now, and how much of it is left
  const active = () => KINDS.filter((k) => (k === 'shield' ? g.shield : g.b.t < g.b[k])).map((k) => [k, k === 'shield' ? 1 : Math.min(1, (g.b[k] - g.b.t) / POWERS[k].secs)]);
  const smash = (h, at) => { g.broken = { t: g.b.t, kind: h.kind, side: h.side, part: at, whole: BREAKS.includes(h.kind) }; if (g.broken.whole) h.broke = true; };
  function step(hold, dt) {
    const events = [], b = g.b;
    const said = move(b, hold, dt, pace());
    if (said) events.push(said);
    if (g.state !== 'play') { if (b.y < 14) { b.y = 14; b.vy = 20; } return events; }
    for (const p of g.powers) if (!p.got && Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z) < 3.6) { p.got = b.t; take(p.kind); events.push(`power:${p.kind}`); }
    if (b.t < b.magnet) for (const s of g.stars) {
      const x = b.x - s.x, y = b.y - s.y, z = b.z - s.z, far = Math.hypot(x, y, z);
      if (!s.got && far < 24 && z < 6) { const k = Math.min(1, (60 * dt) / Math.max(far, 0.1)); s.x += x * k; s.y += y * k; s.z += z * k; }
    }
    for (const s of g.stars) if (!s.got && Math.abs(s.z - b.z) < REACH && Math.hypot(s.x - b.x, s.y - b.y, s.z - b.z) < REACH) {
      s.got = b.t;
      g.caught++;
      events.push('star');
      if (++bank >= STARS_PER_LIFE) { bank = 0; if (g.lives < LIVES) { g.lives++; events.push('life'); } }
    }
    for (const h of g.hurdles) {
      if (h.gone) continue;
      if (b.z - h.z <= 6) { h.air = Math.min(h.air, gap(b, h, b.t)); continue; }
      h.gone = true;
      if (h.hit) continue;
      g.past[h.kind] = (g.past[h.kind] ?? 0) + 1;
      if (h.air < CLOSE) { g.near++; events.push('near'); }
    }
    if (b.y < LOW && b.y > 5) low = true;
    else if (b.y > LOW + 2 && low) { low = false; g.skims++; events.push('skim'); }
    const street = b.y < 5, wall = b.t > g.safe && g.hurdles.find((h) => !h.hit && strikes(b, h, b.t));
    if (street || wall) {
      if (wall) {
        wall.hit = true;
        smash(wall, parts(wall, b.t).sort((p, q) => Math.hypot(p[0] - b.x, p[1] - b.y) - Math.hypot(q[0] - b.x, q[1] - b.y))[0]);
        if (g.shield) {
          // Straight through, and the swing goes on
          g.shield = false;
          g.safe = b.t + 0.9;
          events.push('smash');
          return events;
        }
      }
      low = false;
      g.knock = b.z;
      if (b.line) { b.last = { ...b.line, end: b.t, ox: b.x, oy: b.y, oz: b.z }; b.line = null; b.rope = 0; }
      b.ready = false;
      // Thrown clear, with a moment to recover
      if (street) { b.y = 5; b.vy = 29; } else { b.vy = Math.max(b.vy, 9); b.vz = Math.max(16, b.vz * 0.7); }
      if (b.t > g.safe || street) { g.lives--; events.push(street ? 'street' : 'hit'); }
      g.safe = b.t + 1.8;
      if (g.lives <= 0) { g.state = 'over'; events.push('over'); }
    }
    return events;
  }

  Object.assign(g, {
    start(s = (Math.random() * 1e9) | 0) { bank = 0; begin('play', s); },
    demo() { begin('demo', 7); g.hurdles = []; nextAt = Infinity; },
    pilot, build, step, pace, active, take,
  });
  const metres = () => Math.max(0, Math.floor(gone()));
  return Object.defineProperties(g, { metres: { get: metres }, clean: { get: () => Math.max(0, Math.floor(g.b.z - g.knock)) }, score: { get: () => metres() + g.caught * 25 + (g.near + g.skims) * DARE } });
}
