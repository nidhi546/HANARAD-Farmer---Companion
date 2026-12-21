#!/usr/bin/env node
/**
 * Reads website/assets/hanarad-walkthrough-silent.mp4 and writes website/assets/hanarad-walkthrough-with-voice.mp4 (narrated), plus
 * website/assets/walkthrough-captions.vtt from the same script.
 *
 * Voice: macOS built-in text-to-speech (`say`). It is a synthetic voice, not a human recording.
 * Run record.mjs first (it produces the silent video), then:
 *   NODE_PATH=/tmp/wt/node_modules node website/tools/walkthrough/voiceover.mjs
 * Optional: VOICE="Rishi" (en_IN, default) · "Samantha" (en_US) · "Daniel" (en_GB) …  see `say -v '?'`
 *
 * Narration is fitted to each chapter: if a line is too long it is spoken faster, never cut off.
 * Chapter timings must match website/tools/walkthrough/index.html (CH array).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ffmpeg = createRequire(import.meta.url)('ffmpeg-static');
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MP4 = path.join(SITE, 'assets/hanarad-walkthrough-silent.mp4');
const OUT_MP4 = path.join(SITE, 'assets/hanarad-walkthrough-with-voice.mp4');
const VTT = path.join(SITE, 'assets/walkthrough-captions.vtt');
const VOICE = process.env.VOICE || 'Rishi';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'hanarad-vo-'));

// [start seconds, available seconds, spoken text (spelled for the voice), caption text]
const LINES = [
  [0.3, 2.4, 'Welcome to HANARAD Farmer Companion.', 'Welcome to HANARAD Farmer-Companion.'],
  [2.8, 5.5, 'First, choose your language: English, Hindi, Gujarati, or Filipino.', 'First, choose your language: English, Hindi, Gujarati or Filipino.'],
  [8.3, 6.5, 'Sign in with your email. Enter the six digit code we send you. No password needed.', 'Sign in with your email. Enter the six-digit code we send you. No password needed.'],
  [14.8, 5.5, "The home screen shows today's weather, and every feature, one tap away.", "The home screen shows today's weather and every feature, one tap away."],
  [20.3, 6.0, 'Check the seven day forecast. Alerts warn you about heat, frost, heavy rain, and strong wind.', 'Check the 7-day forecast. Alerts warn you about heat, frost, heavy rain and strong wind.'],
  [26.3, 6.0, 'The crop advisor suggests crops for your climate, and the sowing calendar shows the best months.', 'The Crop Advisor suggests crops for your climate, and the sowing calendar shows the best months.'],
  [32.3, 7.0, 'Scan a leaf with your camera. The app shows the likely disease, treatment steps, and common medicines.', 'Scan a leaf with your camera. The app shows the likely disease, treatment steps and common medicines.'],
  [39.3, 5.5, 'Check mandi prices by market, with a seven day trend, before you sell.', 'Check mandi prices by market, with a 7-day trend, before you sell.'],
  [44.8, 6.5, 'Draw your farm boundary on the map, or walk it with G P S, to measure the area.', 'Draw your farm boundary on the map, or walk it with GPS, to measure the area.'],
  [51.3, 6.5, 'Smart tools include an E M I calculator, plus fertilizer, seed, and land converters.', 'Smart Tools include an EMI calculator, plus fertilizer, seed and land converters.'],
  [57.8, 6.0, 'Browse government schemes with official links, and call free helplines straight from the app.', 'Browse government schemes with official links, and call free helplines straight from the app.'],
  [63.9, 2.5, 'Get it free on Google Play.', 'Get it free on Google Play.']
];

const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
function duration(file) {
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(run(ffmpeg, ['-i', file]).stderr);
  return +m[1] * 3600 + +m[2] * 60 + +m[3];
}

const clips = [];
LINES.forEach(([start, avail, spoken], i) => {
  const aiff = path.join(TMP, `l${i}.aiff`), wav = path.join(TMP, `l${i}.wav`);
  let rate = 165, d;
  for (; rate <= 230; rate += 10) {
    execFileSync('say', ['-v', VOICE, '-r', String(rate), '-o', aiff, spoken]);
    execFileSync(ffmpeg, ['-y', '-i', aiff, '-ar', '44100', '-ac', '1', wav], { stdio: 'ignore' });
    d = duration(wav);
    if (d <= avail - 0.35) break; // leave a small breathing gap before the next chapter
  }
  if (d > avail - 0.1) console.warn(`! line ${i + 1} is ${d.toFixed(1)}s for a ${avail}s slot — shorten the text`);
  clips.push({ wav, start, d, rate });
});

// Mix: delay each clip to its start time, then combine. Video stream is copied untouched.
const inputs = clips.flatMap((c) => ['-i', c.wav]);
const delays = clips.map((c, i) => `[${i + 1}:a]adelay=${Math.round(c.start * 1000)}|${Math.round(c.start * 1000)}[a${i}]`).join(';');
const mix = clips.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${clips.length}:normalize=0:dropout_transition=0,volume=1.6,alimiter=limit=0.95[a]`;
const out = path.join(TMP, 'out.mp4');
execFileSync(ffmpeg, ['-y', '-i', MP4, ...inputs, '-filter_complex', `${delays};${mix}`, '-map', '0:v', '-map', '[a]',
  '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-shortest', out], { stdio: 'ignore' });
fs.copyFileSync(out, OUT_MP4);

// Captions (WebVTT) from the same script
const ts = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = (s % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x}`; };
fs.writeFileSync(VTT, 'WEBVTT\n\n' + clips.map((c, i) => `${ts(c.start)} --> ${ts(c.start + c.d + 0.2)}\n${LINES[i][3]}\n`).join('\n'));
fs.rmSync(TMP, { recursive: true, force: true });

console.log(`✓ voice "${VOICE}" added → website/assets/hanarad-walkthrough-with-voice.mp4`);
console.log('✓ website/assets/walkthrough-captions.vtt');
console.log(clips.map((c, i) => `  ${i + 1}: ${c.start}s +${c.d.toFixed(1)}s @${c.rate}wpm`).join('\n'));
