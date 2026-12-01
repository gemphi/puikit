#!/usr/bin/env node
// The pictures of Phiogy's help: each article's place of the running app, captured as help-shot.json says, in the
// dark look and the light one, into the media store (media/phi-media/phiogy/help/shot/<key>-<look>.png). A hand's
// moves are real pointer and key events (Chrome's debugging protocol), so the app answers them as it answers a person.
//   node help-shot.mjs [http://localhost:3118/phiogy/] [key ...]
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WORK = join(HERE, '..', '..', '..');
const OUT = join(HERE, '..', '..', 'media', 'phi-media', 'phiogy', 'help', 'shot');
const BASE = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:3118/phiogy/';
const only = process.argv.slice(process.argv[2]?.startsWith('http') ? 3 : 2);
const table = JSON.parse(readFileSync(join(HERE, 'help-shot.json'), 'utf8'));
const [W, H] = table.size;
const LOOKS = ['dark', 'light'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const PORT = 9411;
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${PORT}`, '--hide-scrollbars', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'help-shot-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let page;
// A minute at most: on a busy machine Chrome is slow to stand up.
for (let k = 0; k < 200 && !page; k++) { await sleep(300); try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch {} }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const wait = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
// Chrome gone, the run ends; an ask it never answers is given up after a minute, so one shot cannot hold the rest.
let ending = false;
ws.addEventListener('close', () => { if (ending) return; console.error('Chrome closed'); process.exit(1); });
const send = (method, params = {}) => new Promise((r) => {
  const n = ++id; const late = setTimeout(() => { wait.delete(n); console.warn('  no answer to', method); r({}); }, 60000);
  wait.set(n, (m) => { clearTimeout(late); r(m); }); ws.send(JSON.stringify({ id: n, method, params }));
});
const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

/** The page is drawn: the app's data in, no spinner turning, every drawing inlined. */
const ready = async () => {
  for (let k = 0; k < 90; k++) {
    await sleep(500);
    if (await run(`(() => { const m = document.querySelector('main'); if (!m || m.innerText.trim().length < 30) return false;
      if (document.querySelector('[class*="pinner"]')) return false;
      return [...document.querySelectorAll('span[aria-hidden]')].every((s) => s.style.display !== 'block' || s.querySelector('svg')); })()`)) return;
  }
};
/** The middle of the n-th element a selector finds, or of the n-th element whose own words are those (or begin so),
 *  brought into view. With a window open, only what is in it: what lies behind it a person cannot press, and a press
 *  there lands on the backdrop and closes the window. */
const spot = (how, what, n = 0) => run(`(() => {
  const words = (e) => (e.childElementCount <= 2 && e.innerText?.trim()) || '';
  const within = [...document.querySelectorAll('[role=dialog]')].filter((d) => d.getBoundingClientRect().width > 0).at(-1) ?? document.body;
  const all = ${how === 'css' ? `[...within.querySelectorAll(${JSON.stringify(what)})]`
    : `[...within.querySelectorAll('button, [role=tab], a, span, div')].filter((e) => ${how === 'from' ? `words(e)?.startsWith(${JSON.stringify(what)})` : `words(e) === ${JSON.stringify(what)}`})`};
  const e = all.filter((x) => x.getBoundingClientRect().width > 0).at(${n});
  if (!e) return { words: (within.innerText ?? '').replace(/\\s+/g, ' ').slice(0, 300) };
  // At once: the app scrolls smoothly, and a box measured mid-glide is pressed in the wrong place.
  e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
const mouse = (type, [x, y]) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
const act = async ([verb, a, b]) => {
  if (verb === 'wait') return sleep(a);
  const how = { clicktext: 'text', clickfrom: 'from' }[verb] ?? 'css';
  // [verb, what, n]: the n-th found (from the end when less than nought); a typing step's third is its words.
  // What the hand looks for may still be on its way (a list Phiora answers late on a busy machine): ten seconds at most.
  let at; for (let k = 0; k < 20 && !Array.isArray(at); k++) { if (k) await sleep(500); at = await spot(how, a, verb === 'type' ? 0 : b ?? 0); }
  if (!at || !Array.isArray(at)) return console.warn('  nothing at', verb, a, '- the page says:', at?.words);
  await mouse('mouseMoved', at);
  if (verb === 'hover') return sleep(300);
  await mouse('mousePressed', at); await mouse('mouseReleased', at); await sleep(250);
  if (verb === 'type') for (const ch of b) { await send('Input.insertText', { text: ch }); await sleep(30); }
};
/** The box a picture is cut to: every box the selectors find, with room round it (`pad`, and `grow` as
 *  [top, right, bottom, left] for what lies beside the step), inside the window. */
const box = async (crop, grow = [0, 0, 0, 0]) => {
  if (crop.includes('page')) return { x: 0, y: 0, width: W, height: H, scale: 1 };
  const r = await run(`(() => { const rs = ${JSON.stringify(crop)}.flatMap((s) => [...document.querySelectorAll(s)].slice(0, 1)).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    if (!rs.length) return null; return [Math.min(...rs.map((r) => r.left)), Math.min(...rs.map((r) => r.top)), Math.max(...rs.map((r) => r.right)), Math.max(...rs.map((r) => r.bottom))]; })()`);
  if (!r) return { x: 0, y: 0, width: W, height: H, scale: 1 };
  const p = table.pad; const x = Math.max(0, r[0] - p - grow[3]), y = Math.max(0, r[1] - p - grow[0]);
  return { x, y, width: Math.min(W, r[2] + p + grow[1]) - x, height: Math.min(H, r[3] + p + grow[2]) - y, scale: 1 };
};

try {
  // The app opened once and drawn before any look is set: on its first run in a browser it drops stored looks from
  // before its present one (looks.ts, migrateLook), and a look set ahead of that is dropped with them.
  await send('Page.navigate', { url: BASE }); await ready();
  for (const [key, shot] of Object.entries(table.shot)) {
    if (only.length && !only.includes(key)) continue;
    if (shot.file) { for (const look of LOOKS) copyFileSync(join(WORK, shot.file), join(OUT, `${key}-${look}.png`)); console.log(key, 'from', shot.file); continue; }
    for (const look of LOOKS) {
      // The look is the guest's choice, kept where the kit keeps it; the page is opened fresh in it.
      // Every shot starts signed out; one that needs a person names them (`as`) and signs in first.
      await send('Network.clearBrowserCookies');
      // The look is set on the page already open (the same site), so each shot loads one page, not two.
      await run(`localStorage.setItem('phi-theme::guest', '${look}')`);
      await send('Page.navigate', { url: BASE + shot.place }); await ready();
      const signin = shot.as ? table.signin.map((step) => step.map((x) => (x === '{who}' ? shot.as : x))) : [];
      for (const step of [...signin, ...(shot.do ?? [])]) await act(step);
      await sleep(500);
      const clip = await box(shot.crop ?? ['page'], shot.grow);
      const pic = await send('Page.captureScreenshot', { format: 'png', clip });
      if (pic.result?.data) writeFileSync(join(OUT, `${key}-${look}.png`), Buffer.from(pic.result.data, 'base64'));
      console.log(key, look, Math.round(clip.width) + 'x' + Math.round(clip.height));
    }
  }
} finally { ending = true; ws.close(); chrome.kill(); }
