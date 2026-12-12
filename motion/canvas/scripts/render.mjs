// Render a Motion Canvas project headlessly: node scripts/render.mjs <project> [--keep-server]
// Starts the Vite editor, opens it in the pre-installed Chromium, waits for the brand fonts,
// presses Render and waits for output/<project>.mp4 (video only; add sound with ../remotion/scripts/finish.py).
import {createRequire} from 'node:module';
import {existsSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = process.argv[2];
if (!project) throw new Error('usage: node scripts/render.mjs <project>');
const {chromium} = createRequire(import.meta.url)('playwright');

const server = await (await createServer({root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'warn'})).listen();
const port = server.config.server.port;
const browser = await chromium.launch(process.env.CHROME ? {executablePath: process.env.CHROME} : {});
const t0 = Date.now();
try {
  // a desktop-sized window keeps the Video Settings panel (with the Render button) open
  const page = await browser.newPage({viewport: {width: 1400, height: 900}});
  // the editor's version check (npm registry) and a code-highlight stylesheet (unpkg) are blocked here; harmless
  page.on('pageerror', e => { if (!/Failed to fetch/.test(e.message)) console.error('page error:', e.message); });
  // the editor serves each project at its path without the extension
  await page.goto(`http://localhost:${port}/src/projects/${project}`);
  await page.waitForSelector('#render', {timeout: 120000});
  await page.evaluate(() => Promise.all([
    document.fonts.load('400 64px Newsreader'), document.fonts.load('600 64px Newsreader'),
    document.fonts.load('500 40px Hanken'), document.fonts.load('700 40px Hanken'), document.fonts.load('800 40px Hanken'),
  ]));
  await page.click('#render');
  await page.waitForSelector('#render[data-rendering="true"]', {timeout: 30000});
  await page.waitForSelector('#render:not([data-rendering="true"])', {timeout: 2 * 3600 * 1000});
  // the exporter names the file after the project's url unless its .meta sets a name
  const out = [path.join(root, 'output', `${project}.mp4`), path.join(root, 'output', 'src', 'projects', `${project}.mp4`)].find(existsSync);
  if (!out) throw new Error(`no output for ${project} in ${path.join(root, 'output')}`);
  console.log(`${out} ${(statSync(out).size / 1e6).toFixed(1)} MB in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
} finally {
  await browser.close();
  await server.close();
}
