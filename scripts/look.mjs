/**
 * PLAY THE GAME AND LOOK AT IT: `npm run look`. Builds it, opens it in Chrome with no window, plays what you say, and leaves pictures in look/.
 *
 *   npm run look                                         the first screen, then a press of Space
 *   npm run look -- Space 500 ArrowRight:800 @640,360    keys by their code (`:` how long it is held, in ms), waits in ms, taps at x,y of 1280x720
 *   npm run look -- "=__game.boss()" 500                  a line of code run on the page
 *   npm run look -- --phone ...                          a phone on its side, with touch
 *
 * A picture after every step. Errors on the page are printed, and make it fail. Chrome is found by itself; somewhere else: CHROME_PATH=...
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';

const args = process.argv.slice(2), phone = args.includes('--phone'), steps = args.filter((a) => a !== '--phone');
if (!steps.length) steps.push('Space', '700');
const [W, H] = phone ? [844, 390] : [1280, 720], wait = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => p && existsSync(p));
if (!chrome) { console.error('There is no Chrome here. Say where it is with CHROME_PATH, or play it with `npm run dev`.'); process.exit(2); }

await build({ logLevel: 'error' });
const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 4310, strictPort: false } });
const home = mkdtempSync(join(tmpdir(), 'look-')), errors = [];
const browser = spawn(chrome, ['--headless=new', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', `--user-data-dir=${home}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const end = async (code) => { browser.kill(); await new Promise((r) => (browser.exitCode === null && browser.signalCode === null ? browser.once('exit', r) : r())); await server.close(); try { rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the system clears it */ } process.exit(code); };

try {
  const port = await new Promise((ok, no) => { let s = ''; browser.stderr.on('data', (d) => { s += d; const m = /ws:\/\/[^:]+:(\d+)\//.exec(s); if (m) ok(m[1]); }); browser.once('exit', () => no(new Error('Chrome stopped: ' + s.slice(-400)))); setTimeout(() => no(new Error('Chrome did not start')), 20000).unref(); });
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl), asked = new Map(); let n = 0;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  const send = (method, params = {}) => new Promise((ok, no) => { asked.set(++n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const a = asked.get(m.id); asked.delete(m.id); return m.error ? a.no(new Error(m.error.message)) : a.ok(m.result); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400 && !/favicon/.test(m.params.response.url)) errors.push(`${m.params.response.status} ${m.params.response.url}`);
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: phone });
  if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: server.resolvedUrls.local[0] }); await wait(2500);

  rmSync('look', { recursive: true, force: true }); mkdirSync('look'); let shot = 0;
  const picture = async (what) => { const { data } = await send('Page.captureScreenshot', { format: 'png' }), f = `look/${shot++}-${what.replace(/[^\w]+/g, '-').slice(0, 40)}.png`; writeFileSync(f, Buffer.from(data, 'base64')); console.log(f); };
  await picture('start');
  for (const step of steps) {
    if (/^\d+$/.test(step)) await wait(Number(step));
    else if (step.startsWith('=')) { const { exceptionDetails: e } = await send('Runtime.evaluate', { expression: step.slice(1), awaitPromise: true }); if (e) errors.push(`${step}: ${e.exception?.description ?? e.text}`); await wait(150); }
    else if (step.startsWith('@')) {
      const [x, y] = step.slice(1).split(',').map(Number), fit = Math.min(W / 1280, H / 720), at = { x: (W - 1280 * fit) / 2 + x * fit, y: (H - 720 * fit) / 2 + y * fit };
      if (phone) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await wait(90); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...at }); await wait(90); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...at }); }
      await wait(150);
    } else {
      const [code, held = '90'] = step.split(':'), key = code === 'Space' ? ' ' : code.replace(/^(Key|Digit)/, '');
      await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key }); await wait(Number(held)); await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key }); await wait(150);
    }
    await picture(step);
  }
  if (errors.length) console.error(`\n${errors.length} on the page:\n${[...new Set(errors)].slice(0, 10).join('\n')}`); else console.log('No errors on the page.');
  await end(errors.length ? 1 : 0);
} catch (e) { console.error(e.message); await end(1); }
