#!/usr/bin/env node
/**
 * Builds the DETAILED narrated walkthrough (separate from the short one in ../walkthrough):
 *   website/assets/hanarad-detailed-walkthrough.mp4        (video + voice)
 *   website/assets/hanarad-detailed-walkthrough-captions.vtt
 *   website/assets/hanarad-detailed-walkthrough-poster.jpg
 *
 * Narration + on-screen text live in data.json. Chapter length = length of that chapter's spoken audio,
 * so voice and screen always stay in sync (nothing is cut off).
 *
 * Setup (outside the project):  mkdir -p $WT && cd $WT && npm init -y && npm i playwright-core ffmpeg-static
 * Run (from project root):      NODE_PATH=$WT/node_modules node website/tools/walkthrough-detailed/build.mjs
 * Optional: VOICE="Rishi" (en_IN, default) · "Samantha" · "Daniel"   RATE=165   CHROME_PATH=...
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const ffmpeg = require('ffmpeg-static');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, '../..');
const OUT = path.join(SITE, 'assets');
const NAME = process.env.NAME || 'hanarad-detailed-walkthrough';
const VOICE = process.env.VOICE || 'Rishi';
const RATE = process.env.RATE || '165';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'hanarad-detail-'));
const LEAD = +(process.env.LEAD || 0.5), TAIL = +(process.env.TAIL || 1.4); // silence before / after each chapter's speech

const data = JSON.parse(fs.readFileSync(path.join(HERE, 'data.json'), 'utf8'));
const run = (c, a) => spawnSync(c, a, { encoding: 'utf8' });
const dur = (f) => { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(run(ffmpeg, ['-i', f]).stderr); return +m[1] * 3600 + +m[2] * 60 + +m[3]; };

// 1) voice for each chapter
console.log(`Voice "${VOICE}" @ ${RATE} wpm …`);
data.forEach((c, i) => {
  const aiff = path.join(TMP, `c${i}.aiff`); c.wav = path.join(TMP, `c${i}.wav`);
  execFileSync('say', ['-v', VOICE, '-r', RATE, '-o', aiff, c.say]);
  execFileSync(ffmpeg, ['-y', '-i', aiff, ...(process.env.TRIM ? ['-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5'] : []), '-ar', '44100', '-ac', '1', c.wav], { stdio: 'ignore' });
  c.speech = dur(c.wav);
  c.dur = +(LEAD + c.speech + TAIL).toFixed(2);
});
fs.writeFileSync(path.join(HERE, 'data.generated.json'), JSON.stringify(data.map(({ wav, ...r }) => r), null, 1));

// 2) record the stage
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const f = path.join(SITE, decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/tools/walkthrough-detailed/index.html`;
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: TMP, size: { width: 1280, height: 720 } } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.warn('page error:', e.message));
const t0 = Date.now();
await page.goto(url);
await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
const lead = (Date.now() - t0) / 1000;
const total = await page.evaluate(() => window.__total);
console.log(`Recording ${total.toFixed(0)}s of video in real time …`);
await page.waitForFunction(() => window.__done, null, { timeout: (total + 60) * 1000 });
await ctx.close(); await browser.close(); server.close();

const webm = fs.readdirSync(TMP).find((f) => f.endsWith('.webm'));
const silent = path.join(TMP, 'silent.mp4');
execFileSync(ffmpeg, ['-y', '-ss', lead.toFixed(2), '-i', path.join(TMP, webm), '-t', total.toFixed(1),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-an', silent], { stdio: 'ignore' });

// 3) mix voice at each chapter start
let at = 0; const clips = data.map((c) => { const s = { wav: c.wav, start: at + LEAD, d: c.speech, c }; at += c.dur; return s; });
const inputs = clips.flatMap((c) => ['-i', c.wav]);
const delays = clips.map((c, i) => `[${i + 1}:a]adelay=${Math.round(c.start * 1000)}|${Math.round(c.start * 1000)}[a${i}]`).join(';');
const mix = clips.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${clips.length}:normalize=0:dropout_transition=0,volume=1.6,alimiter=limit=0.95[a]`;
const mp4 = path.join(OUT, `${NAME}.mp4`);
execFileSync(ffmpeg, ['-y', '-i', silent, ...inputs, '-filter_complex', `${delays};${mix}`, '-map', '0:v', '-map', '[a]',
  '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', mp4], { stdio: 'ignore' });
execFileSync(ffmpeg, ['-y', '-ss', String(clips[4].start + 8), '-i', mp4, '-frames:v', '1', '-q:v', '3', path.join(OUT, `${NAME}-poster.jpg`)], { stdio: 'ignore' });

// 4) captions: split each chapter's text into sentences, timed by length
const ts = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = (s % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x}`; };
const cues = [];
for (const k of clips) {
  const parts = k.c.cap.match(/[^.?!]+[.?!]+/g) || [k.c.cap]; const len = parts.reduce((a, p) => a + p.length, 0); let t = k.start;
  for (const p of parts) { const d = (p.length / len) * k.d; cues.push(`${ts(t)} --> ${ts(t + d)}\n${p.trim()}\n`); t += d; }
}
fs.writeFileSync(path.join(OUT, `${NAME}-captions.vtt`), 'WEBVTT\n\n' + cues.join('\n'));
fs.rmSync(TMP, { recursive: true, force: true });
console.log(`✓ website/assets/${NAME}.mp4  (${total.toFixed(0)}s, ${clips.length} chapters)`);
