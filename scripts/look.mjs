/**
 * PLAY THE GAME AND LOOK AT IT: `npm run look`. Builds it, opens it in Chrome with no window, plays what you say, and leaves pictures in look/.
 *
 *   npm run look                                         the first screen, then a press of Space
 *   npm run look -- Space 500 ArrowRight:800 @640,360    keys by their code (`:` how long it is held, in ms), waits in ms, taps at x,y of 1280x720
 *   npm run look -- "=__game.boss()" 500                  a line of code run on the page. What it comes to is printed: "=__game.hero.x"
 *   npm run look -- --out=look/boss ...                  leaves the pictures there, so that several can run side by side
 *   npm run look -- --phone ...                          a phone on its side, with touch
 *   npm run look -- other.html ...                       another page than index.html
 *   npm run look -- --splash 300 300                     with the bonkjs logo first, which is left out otherwise
 *
 * TIME IS EXACT. The page's clock stands still but for what you ask, 60 frames a second, so `Space:650` is a hold of 650 ms on any machine, however slow,
 * and the same steps give the same pictures. (Only sound and workers keep their own time. `--live` lets the clock run as it does for players.)
 * A picture after every step. Errors on the page are printed, and make it fail. Chrome is found by itself; somewhere else: CHROME_PATH=...
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { build, preview } from 'vite';

const args = process.argv.slice(2), out = args.find((a) => a.startsWith('--out='))?.slice(6) || 'look', phone = args.includes('--phone'), live = args.includes('--live'), logo = args.includes('--splash'), html = args.find((a) => a.endsWith('.html')) ?? 'index.html', steps = args.filter((a) => !a.startsWith('--') && a !== html);
if (!steps.length) steps.push('Space', '700');
const [W, H] = phone ? [844, 390] : [1280, 720], pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** where it is installed, or where a test tool has put one */
function findChrome() {
  const names = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'], { env } = process;
  const fixed = [env.CHROME_PATH, env.PUPPETEER_EXECUTABLE_PATH, ...['/usr/bin', '/usr/local/bin', '/snap/bin', ...(env.PATH ?? '').split(delimiter)].flatMap((d) => names.map((n) => join(d, n))), '/opt/google/chrome/chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => p && existsSync(p));
  if (fixed) return fixed;
  const dig = (d, deep) => { let l = []; try { l = readdirSync(d, { withFileTypes: true }); } catch { return null; } const f = l.find((e) => !e.isDirectory() && /^(chrome|chromium|headless_shell|chrome-headless-shell|chrome\.exe|Google Chrome for Testing)$/.test(e.name)); if (f) return join(d, f.name); if (deep) for (const e of l) if (e.isDirectory()) { const x = dig(join(d, e.name), deep - 1); if (x) return x; } return null; };
  for (const d of [env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers', '/ms-playwright', join(homedir(), '.cache/ms-playwright'), join(homedir(), '.cache/puppeteer'), join(homedir(), 'Library/Caches/ms-playwright')]) { const x = d && dig(d, 6); if (x) return x; }
  return null;
}
const chrome = findChrome();
if (!chrome) { console.error('There is no Chrome here. Install one (npx playwright install chromium), or say where it is with CHROME_PATH.'); process.exit(2); }

/** Runs on the page before anything of the game. `__look.go(ms)` lets that much time pass, and nothing else does */
function clock() {
  const raf = window.requestAnimationFrame.bind(window), later = new MessageChannel(), waits = [], born = Date.now(); let t = 0, n = 0, skip = false, frames = new Map(); const timers = new Map();
  later.port1.onmessage = () => waits.shift()?.(); const breathe = () => new Promise((r) => { waits.push(r); later.port2.postMessage(0); }), run = (f, ...a) => { try { f(...a); } catch (e) { reportError(e); } };
  performance.now = () => t; Date.now = () => Math.floor(born + t);
  window.requestAnimationFrame = (f) => { frames.set(++n, f); return n; }; window.cancelAnimationFrame = (id) => { frames.delete(id); };
  const wait = (every) => (f, ms = 0, ...a) => { timers.set(++n, { at: t + Math.max(every ? 1 : 0, Number(ms) || 0), every: every ? Math.max(1, Number(ms) || 0) : 0, f: typeof f === 'function' ? f : () => (0, eval)(f), a }); return n; };
  window.setTimeout = wait(false); window.setInterval = wait(true); window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  // what is drawn on the canvas itself and never looked at is left out: on a machine without a graphics card that is most of the time a frame takes
  for (const G of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { if (!G) continue; const P = G.prototype, bind = P.bindFramebuffer; P.bindFramebuffer = function (k, f) { if (k !== 0x8ca8) this.__off = !!f; return bind.call(this, k, f); }; for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) { const draw = P[k]; if (draw) P[k] = function (...a) { if (!skip || this.__off) return draw.apply(this, a); }; } }
  const moved = (dt) => { for (const a of document.getAnimations()) { if (a.playState !== 'running' && !a.__held) continue; if (!a.__held) { a.__held = true; a.pause(); } const end = Number(a.effect?.getComputedTiming().endTime ?? 0), at = Number(a.currentTime ?? 0) + dt * a.playbackRate; if (at >= end) { a.__held = false; a.finish(); } else a.currentTime = at; } };
  const frame = async (dt) => {
    t += dt; moved(dt);
    for (let i = 0; i < 1000; i++) { const due = [...timers].filter(([, x]) => x.at <= t).sort((a, b) => a[1].at - b[1].at)[0]; if (!due) break; const [id, x] = due; if (x.every) x.at += x.every; else timers.delete(id); run(x.f, ...x.a); }
    const now = frames; frames = new Map(); for (const f of now.values()) run(f, t); await breathe();
  };
  window.__look = { get unseen() { return skip; }, async go(ms, seen = true) { const to = t + ms, step = 1000 / 60; while (to - t > 0.01) { const left = to - t; skip = !seen || left > step * 2.5; await frame(left < step * 1.01 ? left : step); } skip = false; if (seen) { await new Promise((r) => raf(() => raf(r))); } } };
}

const home = mkdtempSync(join(tmpdir(), 'look-')), errors = [], site = { outDir: join(home, 'site'), emptyOutDir: true };
await build({ logLevel: 'error', build: { ...site, rollupOptions: { input: html } } });
const server = await preview({ logLevel: 'error', build: site, preview: { host: '127.0.0.1', port: 4310, strictPort: false } });
const browser = spawn(chrome, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', `--user-data-dir=${join(home, 'chrome')}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const end = async (code) => { browser.kill(); await new Promise((r) => (browser.exitCode === null && browser.signalCode === null ? browser.once('exit', r) : r())); await server.close(); try { rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the system clears it */ } process.exit(code); };

try {
  const port = await new Promise((ok, no) => { let s = ''; browser.stderr.on('data', (d) => { s += d; const m = /ws:\/\/[^:]+:(\d+)\//.exec(s); if (m) ok(m[1]); }); browser.once('exit', () => no(new Error('Chrome stopped: ' + s.slice(-400)))); setTimeout(() => no(new Error('Chrome did not start')), 20000).unref(); });
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl), asked = new Map(), loading = new Set(); let n = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const send = (method, params = {}) => new Promise((ok, no) => { asked.set(++n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const a = asked.get(m.id); asked.delete(m.id); return m.error ? a.no(new Error(m.error.message)) : a.ok(m.result); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Network.requestWillBeSent' && /^http/.test(m.params.request.url)) loading.add(m.params.requestId); if (m.method === 'Network.loadingFinished' || m.method === 'Network.loadingFailed') loading.delete(m.params.requestId);
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400 && !/favicon/.test(m.params.response.url)) errors.push(`${m.params.response.status} ${m.params.response.url}`);
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: phone });
  if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const run = async (line) => { const { exceptionDetails: e } = await send('Runtime.evaluate', { expression: line, awaitPromise: true }); return e ? e.exception?.description ?? e.text : null; };
  /** a line of theirs, and what it comes to in words. Only plain values: an object of three.js goes round in circles */
  const ask = async (line) => { const { exceptionDetails: e, result } = await send('Runtime.evaluate', { expression: `(async () => { const v = await (0, eval)(${JSON.stringify(line)}); if (v === undefined || typeof v === 'function') return; try { return (JSON.stringify(v) ?? String(v)).slice(0, 2000); } catch { return String(v); } })()`, awaitPromise: true, returnByValue: true }); if (!e && result?.value !== undefined) console.log(`${line} -> ${result.value}`); return e ? e.exception?.description ?? e.text : null; };
  /** time passes on the page. What it is still loading is waited for first. `seen`: a picture comes next */
  const wait = async (ms, seen = true) => { if (live) return pause(ms); for (let i = 0; loading.size && i < 200; i++) await pause(25); const e = await run(`__look.go(${ms}, ${seen})`); if (e) throw new Error(e); };
  if (!logo) await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__nosplash = true' });
  if (!live) await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${clock})()` });
  const loaded = new Promise((ok) => { const was = ws.onmessage; ws.onmessage = (m) => { was(m); if (JSON.parse(m.data).method === 'Page.loadEventFired') ok(); }; });
  await send('Page.navigate', { url: new URL(html, server.resolvedUrls.local[0]).href }); await loaded; if (live) await pause(2500); else for (let i = 0; i < (logo ? 1 : 15); i++) { await wait(100, i === (logo ? 0 : 14)); await pause(20); }

  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); let shot = 0;
  const picture = async (what) => { const { data } = await send('Page.captureScreenshot', { format: 'png' }), f = `${out}/${shot++}-${what.replace(/[^\w]+/g, '-').slice(0, 40)}.png`; writeFileSync(f, Buffer.from(data, 'base64')); console.log(f); };
  await picture('start');
  for (const step of steps) {
    if (/^\d+$/.test(step)) await wait(Number(step));
    else if (step.startsWith('=')) { const e = await ask(step.slice(1)); if (e) errors.push(`${step}: ${e}`); await wait(150); }
    else if (step.startsWith('@')) {
      const [x, y] = step.slice(1).split(',').map(Number), fit = Math.min(W / 1280, H / 720), at = { x: (W - 1280 * fit) / 2 + x * fit, y: (H - 720 * fit) / 2 + y * fit };
      if (phone) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await wait(90, false); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...at }); await wait(90, false); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...at }); }
      await wait(150);
    } else {
      const [code, held = '90'] = step.split(':'), key = code === 'Space' ? ' ' : code.replace(/^(Key|Digit)/, '');
      await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key }); await wait(Number(held), false); await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key }); await wait(150);
    }
    await picture(step);
  }
  if (errors.length) console.error(`\n${errors.length} on the page:\n${[...new Set(errors)].slice(0, 10).join('\n')}`); else console.log('No errors on the page.');
  await end(errors.length ? 1 : 0);
} catch (e) { console.error(e.message); await end(1); }
