// اختبار حقيقي في كروم: بيفتح الموقع المبني، بيوقف السيرفر (أوفلاين فوري)، بيجمّده
// (شبكة بتقبل ومش بترد)، وبيتأكد إن الصفحات العامة بتفتح من الكاش وإن الفصل غير المنزّل
// بيعرض رسالة واضحة. التشغيل: node tools/offline/e2e.mjs [مسار dist]
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(process.argv[2] || path.join(here, '../../dist'));
const shots = process.env.SHOTS || '/tmp/foxoffline';
const PORT = Number(process.env.PORT || 4183);
const SITE = `http://127.0.0.1:${PORT}`;
await fs.mkdir(shots, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = '') { results.push({ name, ok, detail }); console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ' — ' + detail : ''}`); }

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
const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${PORT + 100}`, `--user-data-dir=/tmp/foxprof-${Date.now()}`, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', 'about:blank'], { stdio: 'ignore' });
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
await S('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2, mobile: true });

const events = [];
cdp.on((m) => { if (m.sessionId === sessionId) events.push({ t: Date.now(), m }); });
const evalJs = async (expr, waitMs = 4000) => {
  const r = await Promise.race([S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }), sleep(waitMs).then(() => null)]);
  return r && r.result ? r.result.value : undefined;
};
const shot = async (name) => {
  const r = await Promise.race([S('Page.captureScreenshot', { format: 'png' }), sleep(4000).then(() => null)]);
  if (r && r.data) { await fs.writeFile(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64')); return true; }
  return false;
};

async function nav(url, maxMs = 20000) {
  events.length = 0;
  const t0 = Date.now();
  S('Page.navigate', { url }).catch(() => {});
  let commit = null, fcp = null, commitAt = 0;
  while (Date.now() - t0 < maxMs) {
    for (const { t, m } of events) {
      if (m.method === 'Page.frameNavigated' && !m.params.frame.parentId && commit === null) { commit = t - t0; commitAt = t; }
      // أول رسم للصفحة الجديدة بس — مش للصفحة اللي قبلها
      if (commit !== null && t >= commitAt && m.method === 'Page.lifecycleEvent' && m.params.name === 'firstContentfulPaint' && fcp === null) fcp = t - t0;
    }
    if (commit !== null && fcp !== null) break;
    await sleep(20);
  }
  await sleep(120);
  return { commit, fcp, waited: Date.now() - t0 };
}

// الرواية من مانيفست الأوفلاين نفسه (مش أي مجلد تحت /novel/ — فيه مجلدات ثابتة في public)
const manifest = JSON.parse(await fs.readFile(path.join(dist, 'offline-manifest.json'), 'utf8'));
const novelPaths = manifest.pages.filter((p) => /^\/novel\/[a-z0-9-]+\/$/.test(p));
let slug = '';
let firstChapter = null;
for (const novelPath of novelPaths) {
  const candidate = novelPath.split('/')[2];
  const dirs = (await fs.readdir(path.join(dist, 'novel', candidate), { withFileTypes: true }))
    .filter((d) => d.isDirectory() && /^\d+$/.test(d.name)).map((d) => Number(d.name)).sort((a, b) => a - b);
  if (dirs.length) { slug = candidate; firstChapter = dirs[0]; break; }
}
if (!slug) throw new Error('مفيش رواية بفصول في dist');
const builtStamp = /data-stamp="([^"]+)"/.exec(await fs.readFile(path.join(dist, 'index.html'), 'utf8'))[1];
console.log('dist:', dist, '· slug:', slug, '· stamp:', builtStamp);

// ---------- تحضير أونلاين ----------
await nav(SITE + '/', 20000);
await sleep(1200);
const controlled = await evalJs('!!navigator.serviceWorker.controller');
check('الـservice worker بياخد التحكم', controlled === true);
await nav(SITE + '/novel/' + slug + '/', 15000);
await sleep(400);
await nav(SITE + '/novel/' + slug + '/chapters/', 15000);
await sleep(600);
const cacheInfo = await evalJs('caches.keys().then(async k=>JSON.stringify(Object.fromEntries(await Promise.all(k.map(async n=>[n,(await (await caches.open(n)).keys()).length])))))');
console.log('caches:', cacheInfo);
const hasManifest = await evalJs(`fetch('/offline-manifest.json').then(r=>r.ok).catch(()=>false)`);
check('الموقع بيطلع offline-manifest.json', hasManifest === true);

// ---------- سيرفر ميت: أوفلاين فوري ----------
server.close();
await sleep(400);
console.log('--- السيرفر اتقفل (أوفلاين فوري) ---');
const offlinePages = ['/', '/updates/', '/downloads/', '/favorites/', '/novel/' + slug + '/', '/novel/' + slug + '/chapters/'];
for (const page of offlinePages) {
  const t = await nav(SITE + page, 15000);
  const body = (await evalJs('document.body.innerText.slice(0,80)')) || '';
  const isOfflineShell = body.includes('مفيش إنترنت');
  check(`أوفلاين: ${page} بيفتح من الكاش`, t.fcp !== null && !isOfflineShell && t.fcp < 600, `أول رسم ${t.fcp} مللي`);
  if (page === '/') await shot('offline-library');
  if (page === '/downloads/') await shot('offline-downloads');
}
const chapterNotDl = await nav(SITE + '/novel/' + slug + '/999999/', 15000);
const chapterBody = (await evalJs('document.body.innerText')) || '';
check('فصل غير موجود/غير منزّل: رسالة داخل الصفحة', chapterBody.includes('مش منزّل') && chapterBody.includes('مفيش اتصال بالإنترنت'), `أول رسم ${chapterNotDl.fcp} مللي`);
const backLinks = await evalJs(`JSON.stringify([...document.querySelectorAll('main a')].map(a=>a.getAttribute('href')))`);
const idbCount = await evalJs(`(async()=>{try{const db=await new Promise((res,rej)=>{const r=indexedDB.open('abdonovel-dl',1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});const n=await new Promise(res=>{const t=db.transaction('meta','readonly');const q=t.objectStore('meta').getAll();q.onsuccess=()=>res(q.result.length);});db.close();return n;}catch(e){return 'err'}})()`);
const links = JSON.parse(backLinks || '[]');
check('فصل غير منزّل: روابط رجوع شغالة', links.includes('/novel/' + slug + '/') && links.length >= 2, backLinks + ' · منزّل=' + idbCount);
await shot('offline-chapter-not-downloaded');

// ---------- منع قائمة الضغط المطوّل ----------
await nav(SITE + '/', 15000);
const cm = await evalJs(`(()=>{
  const nav=document.querySelector('.bottom-nav__item');
  const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true}); nav.dispatchEvent(e);
  const link=document.querySelector('.novel-card a') || document.querySelector('.novel-card');
  const e2=new MouseEvent('contextmenu',{bubbles:true,cancelable:true}); if(link) link.dispatchEvent(e2);
  return JSON.stringify({nav:e.defaultPrevented, card:link?e2.defaultPrevented:null, touchCallout:getComputedStyle(nav).webkitTouchCallout});
})()`);
const cmj = JSON.parse(cm);
check('الضغط المطوّل على شريط التنقّل مابيفتحش قائمة كروم', cmj.nav === true);
check('الضغط المطوّل على كارت رواية مابيفتحش قائمة', cmj.card === true);
console.log('    (touch-callout على الديسكتوب مش مدعوم — بيخص iOS/أندرويد)', cmj.touchCallout);

// النص العادي لسه بيتحدد (مفيش منع عام على كل حاجة)
await nav(SITE + '/novel/' + slug + '/chapters/', 15000);
const textCtx = await evalJs(`(()=>{const h=document.querySelector('.page-note')||document.querySelector('.prose p')||document.querySelector('main p')||document.querySelector('h1');if(!h)return JSON.stringify({prevented:null});const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});h.dispatchEvent(e);return JSON.stringify({prevented:e.defaultPrevented})})()`);
check('النص العادي لسه بيتحدد (مفيش منع عام)', textCtx && JSON.parse(textCtx).prevented === false, textCtx);

// ---------- سيرفر بيقبل الاتصال ومش بيرد (زي داتا مقطوعة) ----------
await sleep(300);
const deadServer = http.createServer(() => { /* بيستقبل ومش بيرد */ });
await new Promise((r) => deadServer.listen(PORT, '127.0.0.1', r));
console.log('--- سيرفر بيقبل ومش بيرد ---');
const slow = await nav(SITE + '/', 12000);
const slowBody = (await evalJs('document.body.innerText.slice(0,40)')) || '';
check('اتصال بلا رد: الصفحة المخزّنة بتظهر بسرعة', slow.fcp !== null && slow.fcp < 3000 && !slowBody.includes('مفيش إنترنت'), `أول رسم ${slow.fcp} مللي`);
await shot('slow-network-cached');
deadServer.close();
await sleep(300);

// ---------- ترقية: تنزيلات + تقدم قراءة موجودين ----------
server = await startServer();
await nav(SITE + '/', 20000);
await sleep(800);
const seed = await evalJs(`(async()=>{
  localStorage.setItem('foxnov.progress', JSON.stringify({ '${slug}': { chapter: '${firstChapter}', href: '/novel/${slug}/${firstChapter}/', updated: new Date().toISOString() } }));
  localStorage.setItem('abdonovel.fav', JSON.stringify(['${slug}']));
  const html = await (await fetch('/novel/${slug}/${firstChapter}/')).text();
  const db = await new Promise((res,rej)=>{const r=indexedDB.open('abdonovel-dl',1);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('chapters'))d.createObjectStore('chapters',{keyPath:'key'});if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta',{keyPath:'key'});};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  await new Promise((res,rej)=>{const tx=db.transaction(['chapters','meta'],'readwrite');tx.objectStore('chapters').put({key:'${slug}#${firstChapter}',slug:'${slug}',num:${firstChapter},html:html,ts:Date.now()});tx.objectStore('meta').put({key:'${slug}#${firstChapter}',slug:'${slug}',num:${firstChapter},bytes:html.length,stamp:'old',ts:Date.now(),label:'الفصل ${firstChapter}',novel:'x'});tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});
  db.close();
  return 'seeded';
})()`);
check('تحضير تنزيل وتقدم قراءة', seed === 'seeded', seed);
// بنحاكي نشر جديد: كاش نسخة قديمة موجود، والنسخة الجديدة بتتفعّل وبتنضّف القديم
await evalJs(`(async()=>{
  const old = await caches.open('shell-OLDVER');
  await old.put('/assets/css/style.css', new Response('old', { status: 200 }));
  const oldPages = await caches.open('pages-OLDVER');
  await oldPages.put(location.origin + '/', new Response('<html>old home</html>', { status: 200 }));
  const regs = await navigator.serviceWorker.getRegistrations();
  for (const reg of regs) await reg.unregister();
  return 1;
})()`, 8000);
await sleep(400);
await evalJs(`navigator.serviceWorker.register('/sw.js?v=${builtStamp}', { scope: '/' }).then(()=>1).catch(()=>0)`, 8000);
await sleep(1500);
await nav(SITE + '/', 15000);
await sleep(1500);
let upgrade = null;
for (let i = 0; i < 6; i++) {
  upgrade = await evalJs(`(async()=>JSON.stringify({ keys: await caches.keys(), progress: localStorage.getItem('foxnov.progress'), controller: !!navigator.serviceWorker.controller }))()`, 8000);
  if (upgrade && JSON.parse(upgrade).controller) break;
  await sleep(1200);
}
const up = JSON.parse(upgrade);
check('الترقية: نسخة جديدة من الكاش بعد النشر', up.keys.some((k) => k.includes(builtStamp)), up.keys.join(','));
check('الترقية: تقدم القراءة فضل', (up.progress || '').includes('"chapter":"' + firstChapter + '"'));
const dl = await evalJs(`(async()=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('abdonovel-dl',1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});const n=await new Promise(res=>{const t=db.transaction('meta','readonly');const q=t.objectStore('meta').getAll();q.onsuccess=()=>res(q.result.length);});db.close();return n;})()`);
check('الترقية: الفصل المنزّل فضل في IndexedDB', dl === 1, String(dl));

// الفصل المنزّل يقرأ أوفلاين بعد الترقية
server.close();
await sleep(400);
const dlChapter = await nav(SITE + '/novel/' + slug + '/' + firstChapter + '/', 15000);
const dlParas = await evalJs('document.querySelectorAll(".prose p").length');
check('بعد الترقية وأوفلاين: الفصل المنزّل بيفتح كامل', dlChapter.fcp !== null && dlParas > 0, `${dlParas} فقرة، أول رسم ${dlChapter.fcp} مللي`);
await shot('offline-downloaded-chapter');

// ---------- رجوع أونلاين ----------
server = await startServer();
await sleep(300);
const online = await nav(SITE + '/', 20000);
await sleep(1200);
const stamp = await evalJs('document.body.getAttribute("data-stamp")');
check('رجوع أونلاين: الصفحة بتتحدث من الشبكة', stamp === builtStamp, `stamp=${stamp}`);
await shot('online-back');

console.log(results.every((r) => r.ok) ? `نجح ${results.length} اختبار` : `فشل ${results.filter((r) => !r.ok).length} من ${results.length}`);
await fs.writeFile(path.join(shots, 'results.json'), JSON.stringify({ results, builtStamp, slug }, null, 1));
chrome.kill('SIGKILL');
try { server.close(); } catch {}
process.exit(results.every((r) => r.ok) ? 0 : 1);
