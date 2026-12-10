// node tools/render-og.mjs [html] [out.png] [width] [height] — renders an HTML template to PNG with local Chrome/Edge.
// Defaults: tools/og.html → src/public/og.png at 1200×630.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const browsers = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
];
const bin = browsers.find(b => fs.existsSync(b));
if (!bin) throw new Error('No Chrome or Edge found');
const [html = 'tools/og.html', outFile = 'src/public/og.png', w = '1200', h = '630'] = process.argv.slice(2);
const src = 'file:///' + path.resolve(html).replace(/\\/g, '/');
const out = path.resolve(outFile);
fs.mkdirSync(path.dirname(out), { recursive: true });
execFileSync(bin, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  `--user-data-dir=${fs.mkdtempSync(path.join(os.tmpdir(), 'og-'))}`, `--window-size=${w},${h}`,
  '--virtual-time-budget=6000', `--screenshot=${out}`, src], { stdio: 'ignore' });
console.log('wrote', out, fs.statSync(out).size, 'bytes');
