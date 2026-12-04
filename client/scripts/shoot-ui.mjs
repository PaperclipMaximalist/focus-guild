/**
 * Photograph the running app (any dev server) in headless Chrome or Edge, so a
 * coder or a tester can look at what they built.
 *
 *   node scripts/shoot-ui.mjs <spec.json>
 *
 * The spec:
 *   {
 *     "base": "http://127.0.0.1:5188",        // the dev server
 *     "out": "C:/somewhere/shots",            // folder for the PNGs (created)
 *     "css": ["https://..."],                 // optional: stylesheets added to every page, for a face not in the bundle yet (a shot may have its own)
 *     "tz": "Europe/London",                  // optional: the timezone the page lives in (a shot may have its own). Use it to be at another time of day: the page and the plan both follow it
 *     "shots": [
 *       { "name": "hall-phone", "path": "/", "w": 390, "h": 844,
 *         "scale": 2,                          // device pixels per CSS pixel (default 2 on a phone width, 1 otherwise)
 *         "storage": { "fg:ui": "guild" },    // localStorage, set before the app starts (cleared first unless "keep": true)
 *         "reduce": true,                      // prefers-reduced-motion: stills, no blinks
 *         "js": "document.querySelector('button')?.click()",   // run after the page loads (may be async: wrap in an async IIFE)
 *         "wait": 1500,                        // ms after load before js (default 2500)
 *         "after": 800,                        // ms after js before the picture (default 800)
 *         "clip": [0, 0, 390, 300] }           // optional: x, y, width, height in CSS pixels
 *     ]
 *   }
 *
 * Prints one line per shot, with any console errors or uncaught exceptions the
 * page raised, and exits 1 if any shot raised one. `#root` is the app's
 * scroller: to see below the fold, give a tall "h" or scroll in "js"
 * (document.getElementById('root').scrollTo(0, 600)).
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const specPath = process.argv[2];
if (!specPath) {
  console.error('Usage: node scripts/shoot-ui.mjs <spec.json>');
  process.exit(2);
}
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const out = resolve(spec.out);
mkdirSync(out, { recursive: true });

const browser = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p));
if (!browser) {
  console.error('No Chrome or Edge found. Set CHROME to the browser executable.');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = join(tmpdir(), `fg-shoot-ui-${process.pid}`);
const port = 9500 + (process.pid % 400);
const chrome = spawn(browser, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio',
  `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, 'about:blank',
], { stdio: 'ignore' });

async function wsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const p = tabs.find((t) => t.type === 'page');
      if (p) return p.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('The browser did not open its debugging port.');
}

let failed = 0;
try {
  const ws = new WebSocket(await wsUrl());
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let seq = 0;
  const waiting = new Map();
  let problems = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) {
      const { ok, no } = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) no(new Error(m.error.message)); else ok(m.result);
      return;
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      problems.push(`exception: ${d.exception?.description?.split('\n')[0] ?? d.text}`);
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      problems.push(`console.error: ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300)}`);
    }
  };
  const send = (method, params = {}) => new Promise((ok, no) => {
    seq++;
    waiting.set(seq, { ok, no });
    ws.send(JSON.stringify({ id: seq, method, params }));
  });

  await send('Page.enable');
  await send('Runtime.enable');
  let seedId = null;

  for (const shot of spec.shots) {
    const w = shot.w ?? 390;
    const h = shot.h ?? 844;
    const scale = shot.scale ?? (w < 768 ? 2 : 1);
    problems = [];
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: w < 768 });
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: shot.reduce ? 'reduce' : 'no-preference' }],
    });
    // The page's clock zone: the app sends its offset with every request, so the server plans for that local day too.
    await send('Emulation.setTimezoneOverride', { timezoneId: shot.tz ?? spec.tz ?? '' });
    if (seedId) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seedId });
    const storage = JSON.stringify(shot.storage ?? {});
    const source = `try { ${shot.keep ? '' : 'localStorage.clear();'} const s = ${storage}; for (const k in s) localStorage.setItem(k, s[k]); } catch {}`;
    const sheets = JSON.stringify(shot.css ?? spec.css ?? []);
    const addSheets = `document.addEventListener('DOMContentLoaded', () => { for (const href of ${sheets}) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); } });`;
    seedId = (await send('Page.addScriptToEvaluateOnNewDocument', { source: `${source}
${addSheets}` })).identifier;
    await send('Page.navigate', { url: (shot.base ?? spec.base) + (shot.path ?? '/') });
    await sleep(shot.wait ?? 2500);
    let said = '';
    if (shot.js) {
      const r = await send('Runtime.evaluate', { expression: shot.js, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) problems.push(`js: ${r.exceptionDetails.exception?.description?.split('\n')[0] ?? r.exceptionDetails.text}`);
      else if (r.result?.value !== undefined) said = ` js -> ${JSON.stringify(r.result.value).slice(0, 400)}`;
    }
    await sleep(shot.after ?? 800);
    const params = { format: 'png' };
    if (shot.clip) {
      const [x, y, cw, ch] = shot.clip;
      params.clip = { x, y, width: cw, height: ch, scale: 1 };
    }
    const png = await send('Page.captureScreenshot', params);
    const file = join(out, `${shot.name}.png`);
    writeFileSync(file, Buffer.from(png.data, 'base64'));
    console.log(`${problems.length ? 'PROBLEM' : 'ok'}  ${file}${said}`);
    for (const p of problems) console.log(`    ${p}`);
    if (problems.length) failed++;
  }
  ws.close();
} finally {
  chrome.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold it */ }
}
process.exit(failed ? 1 : 0);
