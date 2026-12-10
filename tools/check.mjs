// node tools/check.mjs — static QA over dist/: internal links & assets resolve, one <h1> per page,
// unique titles/descriptions, every <img> has alt, valid JSON-LD. Exits 1 on any problem.
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'dist';
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const pages = walk(OUT).filter(f => f.endsWith('.html'));
const problems = [];
const seen = { title: {}, desc: {} };

function resolves(url) {
  const p = decodeURIComponent(url.split('#')[0].split('?')[0]);
  if (p === '' || p === '/') return fs.existsSync(`${OUT}/index.html`);
  const f = path.join(OUT, p);
  return fs.existsSync(f) && fs.statSync(f).isFile() || fs.existsSync(path.join(f, 'index.html'));
}

for (const file of pages) {
  const html = fs.readFileSync(file, 'utf8');
  const rel = file.replace(/\\/g, '/');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  for (const [, attr, url] of html.matchAll(/\s(href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|tel:|data:)/.test(url)) continue;
    if (url.startsWith('#')) { if (url.length > 1 && !ids.has(url.slice(1))) problems.push(`${rel}: missing anchor ${url}`); continue; }
    if (!resolves(url)) problems.push(`${rel}: broken ${attr} ${url}`);
  }
  for (const [, set] of html.matchAll(/\ssrcset="([^"]+)"/g))
    for (const u of set.split(',').map(s => s.trim().split(/\s+/)[0])) if (!resolves(u)) problems.push(`${rel}: broken srcset ${u}`);
  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) if (!/\salt="/.test(tag)) problems.push(`${rel}: <img> without alt`);
  const h1 = (html.match(/<h1\b/g) || []).length;
  if (h1 !== 1) problems.push(`${rel}: ${h1} <h1> elements`);
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  if (!title || !desc) problems.push(`${rel}: missing title or description`);
  if (seen.title[title]) problems.push(`${rel}: duplicate title with ${seen.title[title]}`); seen.title[title] = rel;
  if (seen.desc[desc]) problems.push(`${rel}: duplicate description with ${seen.desc[desc]}`); seen.desc[desc] = rel;
  if (desc && desc.length > 170) problems.push(`${rel}: description is ${desc.length} chars`);
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(json); } catch { problems.push(`${rel}: invalid JSON-LD`); }
  }
  if (/\{\{[\w-]+\}\}|@include/.test(html)) problems.push(`${rel}: unexpanded template token`);
}

if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`checked ${pages.length} pages — no problems`);
