// مسح تشخيصي: بيقيس أوقات الفتح أوفلاين على جهاز بطيء (CPU ×6) وشبكة بتقبل ومش بترد
// (زي واي فاي متوصل بس مفيش نت — الحالة اللي عبده بيشتكي منها).
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(process.argv[2] || path.join(here, '../../dist'));
const PORT = Number(process.env.PORT || 4193);
const SITE = `http://127.0.0.1:${PORT}`;
const CPU = Number(process.env.CPU || 6);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.xml': 'text/xml; charset=utf-8', '.jpg': 'image/jpeg', '.avif': 'image/avif', '.webp': 'image/webp' };

function startServer() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, SITE);
    const base = path.join(dist, decodeURIComponent(url.pathname));
    const candidates = url.pathname.endsWith('/') ? [path.join(base, 'index.html')] : [base, `${base}.html`, path.join(base, 'index.html')];
    for (const file of candidates) {
      if (!file.startsWith(dist)) break;
      if (fsSync.existsSync(file) && fsSync.statSync(file).isFile()) {
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'private, no-store' });
        res.end(fsSync.readFileSync(file));
        return;
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404');
  });
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = [];
    ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
      else if (m.method) this.listeners.forEach((f) => f(m)); }); }
  send(method, params = {}, sid) { const id = ++this.id; const msg = { id, method, params }; if (sid) msg.sessionId = sid; this.ws.send(JSON.stringify(msg)); return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject })); }
  on(fn) { this.listeners.push(fn); }
}

let server = await startServer();
const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${PORT + 100}`, `--user-data-dir=/tmp/probeprof-${Date.now()}`, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 100; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT + 100}/json/version`); if (r.ok) break; } catch {} await sleep(100); }
const version = await (await fetch(`http://127.0.0.1:${PORT + 100}/json/version`)).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
const cdp = new CDP(ws);
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => cdp.send(m, p, sessionId);
await S('Page.enable'); await S('Page.setLifecycleEventsEnabled', { enabled: true });
await S('Network.enable'); await S('Runtime.enable');
await S('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
if (CPU > 1) await S('Emulation.setCPUThrottlingRate', { rate: CPU });

const events = [];
cdp.on((m) => { if (m.sessionId === sessionId) events.push({ t: Date.now(), m }); });
const evalJs = async (expr, waitMs = 8000) => {
  const r = await Promise.race([S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }), sleep(waitMs).then(() => null)]);
  return r && r.result ? r.result.value : undefined;
};
const shot = async (name) => {
  const dir = process.env.SHOTS || '/tmp/probeshots';
  await fs.mkdir(dir, { recursive: true });
  const r = await Promise.race([S('Page.captureScreenshot', { format: 'png' }), sleep(5000).then(() => null)]);
  if (r && r.data) { await fs.writeFile(path.join(dir, name + '.png'), Buffer.from(r.data, 'base64')); return true; }
  return false;
};

async function nav(url, maxMs = 20000) {
  events.length = 0;
  const t0 = Date.now();
  S('Page.navigate', { url }).catch(() => {});
  let commit = null, fcp = null, commitAt = 0, reqs = 0;
  while (Date.now() - t0 < maxMs) {
    for (const { t, m } of events) {
      if (m.method === 'Page.frameNavigated' && !m.params.frame.parentId && commit === null) { commit = t - t0; commitAt = t; }
      if (m.method === 'Network.requestWillBeSent') reqs++;
      if (commit !== null && t >= commitAt && m.method === 'Page.lifecycleEvent' && m.params.name === 'firstContentfulPaint' && fcp === null) fcp = t - t0;
    }
    if (commit !== null && fcp !== null) break;
    await sleep(20);
  }
  await sleep(150);
  return { commit, fcp, waited: Date.now() - t0, reqs };
}

const manifest = JSON.parse(await fs.readFile(path.join(dist, 'offline-manifest.json'), 'utf8'));
const novelPaths = manifest.pages.filter((p) => /^\/novel\/[a-z0-9-]+\/$/.test(p));
let slug = ''; let nums = [];
for (const novelPath of novelPaths) {
  const candidate = novelPath.split('/')[2];
  const dirs = (await fs.readdir(path.join(dist, 'novel', candidate), { withFileTypes: true }))
    .filter((d) => d.isDirectory() && /^\d+$/.test(d.name)).map((d) => Number(d.name)).sort((a, b) => a - b);
  if (dirs.length) { slug = candidate; nums = dirs; break; }
}
console.log('slug', slug, 'chapters', nums.length, 'CPU×' + CPU);

// ---------- تحضير أونلاين ----------
await nav(SITE + '/', 25000);
await sleep(1500);
console.log('SW controller:', await evalJs('!!navigator.serviceWorker.controller'));
// فصل منزّل لم يُزر أبدًا (الحالة الحقيقية لتنزيل دفعة كبيرة)
const dlNum = nums[5];
const notVisitedNum = nums[10];
await evalJs(`(async()=>{
  const html = await (await fetch('/novel/${slug}/${dlNum}/')).text();
  const db = await new Promise((res,rej)=>{const r=indexedDB.open('abdonovel-dl',1);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('chapters'))d.createObjectStore('chapters',{keyPath:'key'});if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta',{keyPath:'key'});};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  await new Promise((res,rej)=>{const tx=db.transaction(['chapters','meta'],'readwrite');tx.objectStore('chapters').put({key:'${slug}#${dlNum}',slug:'${slug}',num:${dlNum},html:html,ts:Date.now()});tx.objectStore('meta').put({key:'${slug}#${dlNum}',slug:'${slug}',num:${dlNum},bytes:html.length,stamp:'x',ts:Date.now(),label:'الفصل ${dlNum}',novel:'x'});tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});
  db.close();
  // نمسح نسخة الكاش بتاعة الصفحة دي عشان نحاكي فصل منزّل من غير زيارة
  const c = await caches.open((await caches.keys()).find(k=>k.startsWith('pages-')));
  await c.delete(location.origin + '/novel/${slug}/${dlNum}/');
  return 'ok';
})()`);
console.log('seeded downloaded chapter', dlNum, 'and removed its page-cache entry');
await nav(SITE + '/', 15000);
await sleep(500);

// ---------- شبكة بتقبل ومش بترد ----------
server.close();
await sleep(400);
const dead = http.createServer(() => {});
await new Promise((r) => dead.listen(PORT, '127.0.0.1', r));
console.log('--- dead-but-connected network, CPU ×' + CPU + ' ---');
const targets = [
  ['/', 'المكتبة'],
  ['/novel/' + slug + '/', 'صفحة الرواية'],
  ['/novel/' + slug + '/chapters/', 'قايمة الفصول'],
  ['/novel/' + slug + '/' + dlNum + '/', 'فصل منزّل (مش متزور)'],
  ['/novel/' + slug + '/' + notVisitedNum + '/', 'فصل مش منزّل'],
  ['/updates/', 'التحديثات'],
  ['/settings/', 'الإعدادات'],
];
const out = [];
for (const [p, label] of targets) {
  const t = await nav(SITE + p, 20000);
  const body = (await evalJs('document.body.innerText.slice(0,60)')) || '';
  console.log(`${label.padEnd(24)} fcp=${t.fcp === null ? 'TIMEOUT' : t.fcp + 'ms'} commit=${t.commit} reqs=${t.reqs} body="${body.replace(/\n/g, ' ').slice(0, 40)}"`);
  out.push({ p, label, fcp: t.fcp, commit: t.commit, reqs: t.reqs, body: body.slice(0, 60) });
  await shot('probe-' + p.replace(/[^a-z0-9]+/gi, '_'));
}
await fs.writeFile('/tmp/probe-results.json', JSON.stringify(out, null, 1));
dead.close();
chrome.kill('SIGKILL');
process.exit(0);
