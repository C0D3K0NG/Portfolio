// A small command line that knows what is on this site. Press the ` key, or use the >_ button near the end.
import { content } from '../content.js';
import { secrets } from './secrets.js';
import { SUITS, WEATHERS, TIMES, STOCK } from './look.js';
import { wallet, stars } from './wallet.js';

const root = document.documentElement, $ = (s) => document.querySelector(s);
const box = $('#term'), log = box.querySelector('.log'), form = box.querySelector('form'), input = form.querySelector('input');
const { origin, skills, projects, contact, game } = content, first = content.share.title.split(' ')[0];
export const terminal = { scene: null, city: null }; // filled in once the 3D scene is running

const say = (text = '', kind = '') => {
  const p = document.createElement('p');
  if (kind) p.className = kind;
  // Text is always set as text; only our own links become links
  for (const part of [].concat(text)) {
    if (typeof part === 'string') p.append(part);
    else { const a = document.createElement('a'); a.href = part.url; a.textContent = part.text; if (/^https/.test(part.url)) { a.target = '_blank'; a.rel = 'me noopener'; } p.append(a); }
  }
  log.append(p);
};
const leave = (then) => { box.close(); then?.(); };
const press = (sel) => leave(() => $(sel)?.click());
const pick = (key, list) => (word) => {
  const name = word.toLowerCase(), id = Object.keys(list).find((k) => k === name || list[k][0].toLowerCase() === name), open = Object.keys(list).filter((k) => k !== 'aurora' || secrets.all);
  if (!terminal.scene) return say('The 3D city is not running here, so there is nothing to change.');
  if (!id || !open.includes(id)) return say(`${key} can be: ${open.join(', ')}. For example: ${key} ${open[1]}`);
  const price = wallet.cost(key, id);
  if (price) return say(`The ${id} ${key} costs ${stars(price)}, and you have ${wallet.stars}. Try it on in Customise, or type play to catch some.`);
  terminal.scene.set({ [key]: id });
  say(`${key} is now ${id}.`);
};
const FILES = { 'about.txt': 'about', 'skills.txt': 'skills', 'projects.txt': 'projects', 'path.txt': 'path', 'contact.txt': 'contact' };

const COMMANDS = {
  help: ['this list', () => {
    for (const [name, [about]] of Object.entries(COMMANDS)) if (about) say([name.padEnd(11), about], 'row');
    say('You can also just ask, like: what does he know about Linux?');
  }],
  about: [`who ${first} is`, () => origin.story.forEach((s) => say(s))],
  skills: ['languages and tools', () => skills.groups.forEach((g) => say([g.name.padEnd(22), g.items.join(', ')], 'row'))],
  projects: ['what he has built', () => projects.items.forEach((p) => { say(p.name, 'head'); say(p.text); p.points.forEach((t) => say(`- ${t}`)); }) ?? projects.more.items.forEach((p) => { say(p.name, 'head'); say(p.text); })],
  path: ['experience and education', () => origin.path.forEach((s) => { say(`${s.when}: ${s.what}`, 'head'); say(s.more); })],
  contact: ['how to reach him', () => { say(['Email: ', { text: contact.email, url: `mailto:${contact.email}` }]); contact.links.forEach((l) => say([`${l.text}: `, { text: l.url, url: l.url }])); }],
  quick: ['everything on one page', () => press('#title .quick')],
  play: [game.name, () => press('#controls .play')],
  suit: ['change his suit, e.g. suit ghost', pick('suit', SUITS)],
  stars: ['how many you can spend', () => say(`You have ${stars(wallet.stars)}. Catch them in the game, spend them in Customise.`)],
  weather: ['e.g. weather snow', pick('weather', WEATHERS)],
  time: ['e.g. time dawn', pick('time', TIMES)],
  film: ['e.g. film noir', pick('film', STOCK)],
  smooth: ['smooth on, off or auto', (want = '') => {
    if (!terminal.smooth) return say('The 3D city is not running here, so everything is smooth already.');
    if (want && !['on', 'off', 'auto'].includes(want)) return say('smooth can be: on, off, auto.');
    const { mode, on } = terminal.smooth(want);
    say(`Smooth mode is ${on ? 'on' : 'off'}${mode === 'auto' ? ', and comes on by itself if this computer needs it' : ''}.`);
  }],
  secrets: ['what you have found', () => {
    for (const [id, s] of Object.entries(secrets.list)) say(secrets.has(id) ? `[x] ${s.name}` : `[ ] ${s.hint}`);
    say(secrets.all ? content.secrets.all : `${secrets.count} of ${secrets.total} found.`);
  }],
  clear: ['empty the screen', () => log.replaceChildren()],
  exit: ['close the terminal', () => leave()],
  // Not listed in help
  whoami: ['', () => say('A visitor with good taste. For the owner, try: about')],
  ls: ['', () => say(Object.keys(FILES).join('  '))],
  cat: ['', (name) => {
    if (!name) { say('Mrrp. He blinks at you from his ledge.'); if (terminal.city) terminal.city.finds.touch('cat'); else secrets.find('cat'); return; }
    if (Object.hasOwn(FILES, name)) return COMMANDS[FILES[name]][1]('');
    say(`cat: ${name}: no such file. Try: ls`);
  }],
  pop: ['', () => { say('Pop.'); if (terminal.city) terminal.city.finds.touch('balloon'); else secrets.find('balloon'); }],
  thunder: ['', () => { say('Count the seconds.'); terminal.city?.strike(); secrets.find('name'); }],
  wink: ['', () => { say('He winks back.'); $('#menu .him').dispatchEvent(new MouseEvent('click')); }],
  chord: ['', () => { say('Five threads ring at once.'); secrets.find('chord'); }],
  sudo: ['', () => say('Nice try. This incident will be reported to the cat.')],
  coffee: ['', () => say('Refilled. See line 7 of secret-identity.js.')],
  pwd: ['', () => say('/rooftops/krishnagar/3am')],
  date: ['', () => say(new Date().toString())],
  echo: ['', (words) => say(words)],
};
const SAME = { wallet: 'stars', balance: 'stars', man: 'help', '?': 'help', commands: 'help', bio: 'about', experience: 'path', education: 'path', email: 'contact', hire: 'contact', resume: 'quick', cv: 'quick', game: 'play', dir: 'ls', cls: 'clear', quit: 'exit', q: 'exit', close: 'exit', balloon: 'pop', lightning: 'thunder' };

// A plain question: look for a skill by name first, then for what it is about
const ASK = [
  [/hire|contact|email|mail|reach|talk to|linkedin|github|social/, 'contact'],
  [/project|built|build|made|portfolio|syncboard|vulnerab|neuromo|packet|secure ?share|morphy/, 'projects'],
  [/stud|school|college|degree|educat|cgpa|grade|experience|work|job|ambassador|intern/, 'path'],
  [/skill|language|tool|tech|stack|know|code|program/, 'skills'],
  [/resume|cv|summary/, 'quick'], [/game|bored|fun/, 'play'], [/secret|hidden|easter/, 'secrets'],
  [/who|about|name|from|live|where|he like|interest|looking/, 'about'],
];
function answer(line) {
  const low = line.toLowerCase(), words = low.split(/[^a-z0-9+#/]+/);
  for (const g of skills.groups) for (const s of g.items) {
    const k = s.toLowerCase();
    if (k.includes(' ') || k.includes('/') ? low.includes(k) : words.includes(k)) {
      const used = [...projects.items, ...projects.more.items].filter((p) => [p.text, ...(p.points ?? []), ...(p.tools ?? [])].join(' ').toLowerCase().split(/[^a-z0-9+#]+/).includes(k)).map((p) => p.name);
      return say(`Yes, ${s} is one of his skills (${g.name.toLowerCase()}).${used.length ? ` He used it in: ${used.join(' and ')}.` : ''}`);
    }
  }
  const hit = ASK.find(([re]) => re.test(low));
  if (hit) return COMMANDS[hit[1]][1]('');
  say(`I don't know "${line}". Type help to see what I do know.`);
}

const past = [];
let back = 0;
function run(line) {
  say(`$ ${line}`, 'typed');
  const [head, ...rest] = line.split(/\s+/), key = head.toLowerCase(), name = Object.hasOwn(SAME, key) ? SAME[key] : key, words = rest.join(' ');
  // "time dawn" is a command, "time to talk about projects" is a sentence
  if (Object.hasOwn(COMMANDS, name) && !(rest.length > 1 && !['echo', 'sudo'].includes(name))) COMMANDS[name][1](words);
  else answer(line);
  log.scrollTop = log.scrollHeight;
}
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const line = input.value.trim().slice(0, 200);
  input.value = '';
  if (!line) return;
  past.push(line);
  back = past.length;
  run(line);
});
input.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    back = Math.max(0, Math.min(past.length, back + (e.key === 'ArrowUp' ? -1 : 1)));
    input.value = past[back] ?? '';
  } else if (e.key === 'Tab' && !e.shiftKey && input.value) {
    const fits = Object.keys(COMMANDS).filter((c) => COMMANDS[c][0] && c.startsWith(input.value.toLowerCase()));
    if (fits.length === 1 && fits[0] !== input.value) { e.preventDefault(); input.value = `${fits[0]} `; }
  }
});
secrets.onFind((says) => { if (box.open) { say(`* ${says}`, 'star'); log.scrollTop = log.scrollHeight; } });

export function openTerminal() {
  if (box.open || !root.classList.contains('ready') || root.matches('.gaming, .tuning, .brief')) return;
  box.showModal();
  input.focus();
  if (!log.childElementCount) say(content.secrets.hello);
  secrets.find('terminal');
}
document.querySelector('.prompt').addEventListener('click', openTerminal);
box.querySelector('.shut').addEventListener('click', () => box.close());
box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
addEventListener('keydown', (e) => {
  if (e.key !== '`' || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input, textarea')) return;
  e.preventDefault();
  openTerminal();
});
