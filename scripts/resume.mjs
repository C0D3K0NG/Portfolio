// Makes public/rajdeep-saha-resume.pdf from src/content.js, so it can only say what the site says. Run: npm run resume
// Uses the Chrome or Edge already on this computer.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { content } from '../src/content.js';

const root = fileURLToPath(new URL('..', import.meta.url)), { share, origin, projects, skills, quick, contact } = content;
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));
if (!chrome) throw new Error('Chrome was not found. Set CHROME to its full path.');
const safe = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const font = pathToFileURL(path.join(root, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2')).href;
const link = (url, text) => `<a href="${safe(url)}">${safe(text)}</a>`;
const place = 'https://c0d3k0ng.github.io/Portfolio/';
const bare = (u) => u.replace(/^https:\/\/(www\.)?|\/$/g, '');
const jobs = origin.path.filter((s) => s.art === 'stage'), school = origin.path.filter((s) => s.art !== 'stage');
const step = (s) => `<article><h3>${safe(s.what)}<time>${safe(s.when)}</time></h3><p>${safe(s.more)}</p></article>`;

const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${safe(share.title)}, résumé</title><style>
@font-face { font-family: Archivo; src: url('${font}'); font-weight: 100 900; font-stretch: 62% 125%; }
@page { size: A4; margin: 11mm 15mm; }
* { margin: 0; box-sizing: border-box; }
body { font: 9.6pt/1.36 Archivo, sans-serif; color: #1a2233; }
h1 { font-size: 27pt; font-weight: 800; font-stretch: 118%; line-height: 1.1; letter-spacing: -0.01em; color: #0c1424; }
.reach { margin-top: 2mm; display: flex; flex-wrap: wrap; gap: 0 4mm; font-size: 9.2pt; font-weight: 550; }
a { color: inherit; text-decoration-color: #c98322; text-underline-offset: 2px; }
.about { margin-top: 3.5mm; padding-top: 3.5mm; border-top: 1.2pt solid #c98322; font-size: 10.8pt; }
h2 { margin: 4mm 0 1.4mm; font-size: 13pt; font-weight: 750; font-stretch: 108%; color: #a51d28; }
h3 { display: flex; justify-content: space-between; gap: 6mm; font-size: 10.8pt; font-weight: 700; color: #0c1424; }
h3 time { font-weight: 500; color: #4a566e; white-space: nowrap; }
article + article { margin-top: 2mm; } ul { padding-left: 4.5mm; margin-top: 0.8mm; }
.used { color: #4a566e; } .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 8mm; } .pair article { margin: 0; } .also { margin-top: 3mm; } dl { display: grid; grid-template-columns: 42mm 1fr; gap: 0.3mm 4mm; } dt { font-weight: 700; } dd { margin: 0; }
</style><body>
<h1>${safe(share.title)}</h1>
<p class="reach">${link(`mailto:${contact.email}`, contact.email)}${link(place, bare(place))}${contact.links.map((l) => link(l.url, bare(l.url))).join('')}</p>
<p class="about">${safe(origin.story.join(' '))}</p>
<h2>${safe(projects.title)}</h2>
<div class="pair">${projects.items.map((p) => `<article><h3>${link(p.links.at(-1).url, p.name)}</h3><p>${safe(p.text)}</p><ul>${p.points.map((t) => `<li>${safe(t)}</li>`).join('')}</ul><p class="used">Used: ${safe(p.tools.join(', '))}</p></article>`).join('')}</div>
<article class="also"><h3>${safe(projects.more.title)}</h3>${projects.more.items.map((p) => `<p><b>${safe(p.name)}.</b> ${safe(p.text)}</p>`).join('')}</article>
<h2>Experience</h2>${jobs.map(step).join('')}
<h2>Education</h2>${school.map(step).join('')}
<h2>${safe(skills.title)}</h2><dl>${skills.groups.map((g) => `<dt>${safe(g.name)}</dt><dd>${safe(g.items.join(', '))}</dd>`).join('')}</dl>
</body></html>`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'resume-')), page = path.join(dir, 'resume.html'), fresh = path.join(dir, 'resume.pdf'), out = path.join(root, 'public', 'rajdeep-saha-resume.pdf');
fs.writeFileSync(page, html);
execFileSync(chrome, ['--headless=new', `--user-data-dir=${path.join(dir, 'profile')}`, '--no-pdf-header-footer', '--virtual-time-budget=3000', `--print-to-pdf=${fresh}`, pathToFileURL(page).href], { stdio: 'ignore' });
if (!fs.existsSync(fresh)) throw new Error('Chrome did not make the PDF. The old one is unchanged.');
fs.copyFileSync(fresh, out);
try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the browser is still closing */ }
console.log(`Made ${path.relative(root, out)}, ${Math.round(fs.statSync(out).size / 1024)} KB`);
const pages = fs.readFileSync(out, 'latin1').match(/\/Type\s*\/Page\b/g)?.length;
if (pages !== 1) { console.error(`It should be one page but is ${pages}. Shorten something in src/content.js, or tighten the spacing in this script.`); process.exitCode = 1; }
