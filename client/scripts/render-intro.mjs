/**
 * Save the intro film as a video, frame by frame, from the same code the
 * website plays.
 *
 *   node scripts/render-intro.mjs --out intro.mp4 --audio ../design/intro/out/film.wav
 *     --size 1920x1080   --fps 30   --tabs 3   --quest "Reply to the wizard"
 *     --from 0 --to 178.8   only a part
 *     --parts dir           keep the pieces there, and carry on from them if stopped
 *     --check               no video: look at the words every fifth of a second and
 *                           report any that are cut off, covered or too quick to read
 *
 * Needs Playwright with a Chromium, and ffmpeg on the path. Neither is a
 * dependency of the client: this is run by hand when the film changes.
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
};
const check = process.argv.includes('--check');
const [width, height] = arg('size', '1920x1080').split('x').map(Number);
const fps = check ? 5 : Number(arg('fps', 30));
const tabs = Number(arg('tabs', 3));
const from = Number(arg('from', 0));
const to = Number(arg('to', 178.8));
const quest = arg('quest', 'Reply to the wizard');
const crf = arg('crf', '24');
const out = resolve(arg('out', 'intro.mp4'));
const audio = arg('audio');

const run = (cmd, args, stdin = 'ignore') => {
  const p = spawn(cmd, args, { stdio: [stdin, 'ignore', 'inherit'] });
  p.done = new Promise((ok, bad) => p.on('close', (code) => (code ? bad(new Error(`${cmd} stopped with ${code}`)) : ok())));
  return p;
};

const vite = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null, forwardConsole: false } });
await vite.listen();
const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
// A browser each: tabs of one browser share a single graphics thread, and wait for each other.
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function open() {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const told = new Set();
  page.on('pageerror', (e) => {
    if (!told.has(e.message)) console.error('page:', e.message);
    told.add(e.message);
  });
  await page.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }));
  await page.goto(`${base}/blank`);
  await page.evaluate(async ({ width, height, quest }) => {
    await import('/src/fonts.css');
    const { createFilm } = await import('/src/intro/film.ts');
    const stage = document.createElement('canvas'), words = document.createElement('canvas'), both = document.createElement('canvas');
    both.width = width;
    both.height = height;
    const ctx = both.getContext('2d', { alpha: false });
    const seen = [];
    const film = await createFilm({ stage, words, quest, quality: 'high', onText: (b) => seen.push(b) });
    film.resize(width, height);
    window.frame = (t) => {
      film.render(t);
      ctx.drawImage(stage, 0, 0);
      ctx.drawImage(words, 0, 0);
      return both.toDataURL('image/jpeg', 0.95).slice(23);
    };
    window.text = (t) => {
      seen.length = 0;
      film.render(t);
      return seen.slice();
    };
  }, { width, height, quest });
  return [page, browser];
}

const total = Math.round((to - from) * fps);
// Many short pieces, handed to whichever tab is free, so no tab sits idle at the end.
const piece = Math.ceil(total / Math.max(tabs, Math.min(24, Math.ceil(total / 60))));
const jobs = Array.from({ length: Math.ceil(total / piece) }, (_, i) => [i, i * piece, Math.min(total, (i + 1) * piece)]);
// With --parts the pieces are kept, and a render that was cut short carries on from them.
const keep = arg('parts');
const dir = keep ? resolve(keep) : join(tmpdir(), `intro-${process.pid}`);
mkdirSync(dir, { recursive: true });
const name = (n) => `${String(n).padStart(3, '0')}.mp4`;
const started = Date.now();
let made = 0;
const found = [];

await Promise.all(Array.from({ length: tabs }, async () => {
  const [page, browser] = await open();
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const [n, a, b] = job;
    if (keep && existsSync(join(dir, name(n)))) continue;
    if (check) {
      for (let i = a; i < b; i += 1) {
        const t = from + i / fps;
        found.push([t, await page.evaluate((at) => window.text(at), t)]);
      }
      continue;
    }
    const enc = run('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-threads', '2', '-crf', crf, '-maxrate', '12M', '-bufsize', '18M', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', join(dir, `making-${name(n)}`)], 'pipe');
    for (let i = a; i < b; i += 1) {
      const jpeg = Buffer.from(await page.evaluate((t) => window.frame(t), from + i / fps), 'base64');
      if (!enc.stdin.write(jpeg)) await new Promise((ok) => enc.stdin.once('drain', ok));
      made += 1;
      if (made % 300 === 0) console.log(`${made} of ${total} frames, ${Math.round((Date.now() - started) / 1000)} s`);
    }
    enc.stdin.end();
    await enc.done;
    renameSync(join(dir, `making-${name(n)}`), join(dir, name(n)));
  }
  await browser.close();
}));
await vite.close();

if (check) {
  let bad = 0;
  // Things slide in and drop into place: only what stays wrong for over half a second counts.
  const run = new Map();
  const report = (key, message, t) => {
    const r = run.get(key) ?? { last: -1, n: 0 };
    r.n = t - r.last < 1.5 / fps ? r.n + 1 : 1;
    r.last = t;
    run.set(key, r);
    if (r.n !== 4) return;
    bad += 1;
    console.log(message);
  };
  for (const [t, boxes] of found.sort((x, y) => x[0] - y[0])) {
    const own = boxes.filter((b) => !b.pile && b.text.trim());
    for (const b of own) {
      if (b.x < -1 || b.y < -1 || b.x + b.w > width + 1 || b.y + b.h > height + 1) report(`cut ${b.text}`, `${t.toFixed(1)} cut off: "${b.text}" at ${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)} wide`, t);
      for (const c of own) {
        if (c === b || own.indexOf(c) < own.indexOf(b)) continue;
        const ox = Math.min(b.x + b.w, c.x + c.w) - Math.max(b.x, c.x), oy = Math.min(b.y + b.h, c.y + c.h) - Math.max(b.y, c.y);
        if (ox > 4 && oy > Math.min(b.h, c.h) * 0.25) report(`over ${b.text}|${c.text}`, `${t.toFixed(1)} overlap: "${b.text}" and "${c.text}"`, t);
      }
    }
  }
  console.log(`${width}x${height}: ${found.length} moments, ${bad} problems`);
} else {
  const pieces = Array.from({ length: Math.ceil(total / piece) }, (_, i) => `file '${name(i)}'`);
  writeFileSync(join(dir, 'list.txt'), pieces.join('\n'));
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', join(dir, 'list.txt'), ...(audio ? ['-ss', String(from), '-t', String(to - from), '-i', audio, '-c:a', 'aac', '-b:a', '224k', '-shortest'] : []), '-c:v', 'copy', '-movflags', '+faststart', out]).done;
  console.log(`${out}: ${total} frames in ${Math.round((Date.now() - started) / 1000)} s`);
}
if (!keep) rmSync(dir, { recursive: true, force: true });
process.exit(0);
