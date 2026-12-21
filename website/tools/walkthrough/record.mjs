#!/usr/bin/env node
/**
 * Re-records the demo video:  website/assets/hanarad-walkthrough-silent.mp4 (+ walkthrough-poster.jpg). Run voiceover.mjs afterwards to make the with-voice version
 * from the animated stage in website/tools/walkthrough/index.html.
 *
 * One-time setup (installs outside the project, nothing is added to package.json):
 *   mkdir -p /tmp/wt && cd /tmp/wt && npm init -y && npm i playwright-core ffmpeg-static
 *   npx playwright-core install ffmpeg
 * Run (from the project root, pointing NODE_PATH at that folder):
 *   NODE_PATH=/tmp/wt/node_modules node website/tools/walkthrough/record.mjs
 * Optional: CHROME_PATH=/path/to/chrome  (defaults to macOS Google Chrome)
 *
 * After changing scene timings in index.html, update the chapter times (data-t) in
 * website/index.html — this script prints the new chapter start times.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const ffmpeg = require('ffmpeg-static');

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(SITE, 'assets');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'hanarad-rec-'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };

// Minimal static server (the stage loads the logo from ../../assets)
const server = http.createServer((req, res) => {
  const f = path.join(SITE, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/tools/walkthrough/index.html`;

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: TMP, size: { width: 1280, height: 720 } } });
const page = await ctx.newPage();
const t0 = Date.now();
await page.goto(url);
await page.waitForFunction(() => window.__ready);
const lead = (Date.now() - t0) / 1000; // time before the timeline starts, trimmed from the video
const chapters = await page.evaluate(() => window.__chapters);
const total = await page.evaluate(() => window.__total);
await page.waitForFunction(() => window.__done, null, { timeout: (total + 30) * 1000 });
await ctx.close();
await browser.close();
server.close();

const webm = fs.readdirSync(TMP).find((f) => f.endsWith('.webm'));
const mp4 = path.join(OUT, 'hanarad-walkthrough-silent.mp4');
execFileSync(ffmpeg, ['-y', '-ss', lead.toFixed(2), '-i', path.join(TMP, webm), '-t', total.toFixed(1),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4], { stdio: 'ignore' });
execFileSync(ffmpeg, ['-y', '-ss', '14', '-i', mp4, '-frames:v', '1', '-q:v', '3', path.join(OUT, 'walkthrough-poster.jpg')], { stdio: 'ignore' });
fs.rmSync(TMP, { recursive: true, force: true });

console.log('✓ website/assets/hanarad-walkthrough-silent.mp4 + walkthrough-poster.jpg');
console.log('Chapter start times (seconds):', chapters.map((c) => `${c.id}=${c.start}`).join('  '));
