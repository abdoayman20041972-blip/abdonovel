// اختبار القارئ في كروم: التحديد مش بيتلغى، والتظليل بيتحفظ ويثبت بعد التحديث،
// وإجراءاته (نسخ/حذف) شغالة. التشغيل: node tools/reader/test.mjs [مسار dist]
import { spawn } from 'node:child_process';
import http from 'node:http';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(process.argv[2] || path.join(here, '../../dist'));
const shots = process.env.SHOTS || '/tmp/foxreader';
const PORT = Number(process.env.PORT || (4700 + Math.floor(Math.random() * 200)));
const SITE = `http://127.0.0.1:${PORT}`;
await fs.mkdir(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = '') { results.push({ name, ok, detail }); console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ' — ' + detail : ''}`); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, SITE);
  const base = path.join(dist, decodeURIComponent(url.pathname));
  const candidates = url.pathname.endsWith('/') ? [path.join(base, 'index.html')] : [base, `${base}.html`, path.join(base, 'index.html')];
  for (const file of candidates) {
    if (file.startsWith(dist) && fsSync.existsSync(file) && fsSync.statSync(file).isFile()) {
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'private, no-store' });
      res.end(fsSync.readFileSync(file));
      return;
    }
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('404');
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = [];
    ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
      else if (m.method) this.listeners.forEach((f) => f(m)); }); }
  send(method, params = {}, sid) { const id = ++this.id; const msg = { id, method, params }; if (sid) msg.sessionId = sid; this.ws.send(JSON.stringify(msg)); return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject })); }
}

const chrome = spawn('google-chrome', ['--headless=new', `--remote-debugging-port=${PORT + 100}`, `--user-data-dir=/tmp/rd-${Date.now()}`, '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 100; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT + 100}/json/version`); if (r.ok) break; } catch {} await sleep(100); }
const version = await (await fetch(`http://127.0.0.1:${PORT + 100}/json/version`)).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
const cdp = new CDP(ws);
const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
const S = (m, p) => cdp.send(m, p, sessionId);
await S('Page.enable'); await S('Runtime.enable');
await S('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2, mobile: true });
await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

const evalJs = async (expr) => {
  const r = await Promise.race([S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }), sleep(6000).then(() => null)]);
  if (!r) return undefined;
  if (r.exceptionDetails) return 'ERR ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text);
  return r.result ? r.result.value : undefined;
};
const shot = async (name) => { const r = await Promise.race([S('Page.captureScreenshot', { format: 'png' }), sleep(4000).then(() => null)]); if (r && r.data) await fs.writeFile(path.join(shots, name + '.png'), Buffer.from(r.data, 'base64')); };

const manifest = JSON.parse(await fs.readFile(path.join(dist, 'offline-manifest.json'), 'utf8'));
let slug = ''; let chapter = null;
for (const p of manifest.pages.filter((x) => /^\/novel\/[a-z0-9-]+\/$/.test(x))) {
  const candidate = p.split('/')[2];
  const dirs = (await fs.readdir(path.join(dist, 'novel', candidate), { withFileTypes: true })).filter((d) => d.isDirectory() && /^\d+$/.test(d.name)).map((d) => Number(d.name)).sort((a, b) => a - b);
  if (dirs.length) { slug = candidate; chapter = dirs[0]; break; }
}
const URL_CHAPTER = `${SITE}/novel/${slug}/${chapter}/`;
console.log('dist:', dist, '· chapter:', URL_CHAPTER);

const SELECT_PARA = (index) => `(()=>{const p=document.querySelectorAll('.prose p')[${index}];const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);const first=w.nextNode();let last=first,n;while((n=w.nextNode()))last=n;const r=document.createRange();r.setStart(first,0);r.setEnd(last,last.nodeValue.length);const s=window.getSelection();s.removeAllRanges();s.addRange(r);document.dispatchEvent(new Event('selectionchange'));return p;})()`;
async function load() { S('Page.navigate', { url: URL_CHAPTER }).catch(() => {}); await sleep(2200); }

await load();

// 1) النص قابل للتحديد فعلًا
const selectable = await evalJs(`JSON.stringify((()=>{const p=document.querySelector('.prose p');const cs=getComputedStyle(p);return {userSelect:cs.userSelect,touchCallout:cs.webkitTouchCallout||'',pointerEvents:cs.pointerEvents};})())`);
const sel = JSON.parse(selectable);
check('نص الفصل قابل للتحديد (user-select: text)', sel.userSelect === 'text', selectable);

// 2) منع قائمة كروم على عناصر التحكم بس
const cm = JSON.parse(await evalJs(`JSON.stringify((()=>{const out={};for(const s of ['.prose p','.prose','.rhead a','.rhead']){const el=document.querySelector(s);if(!el){out[s]='missing';continue;}const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});el.dispatchEvent(e);out[s]=e.defaultPrevented;}return out;})())`));
check('مفيش منع على نص الفصل', cm['.prose p'] === false && cm['.prose'] === false, JSON.stringify(cm));
check('عناصر تحكم القارئ بتمنع قائمة كروم', cm['.rhead a'] === true, JSON.stringify(cm));

// 3) ضغطة مطوّلة مش بتفتح لوحة الإعدادات
const longPress = await evalJs(`(()=>{const p=document.querySelectorAll('.prose p')[2];const r=p.getBoundingClientRect();const opts={bubbles:true,cancelable:true,clientX:Math.round(r.left+20),clientY:Math.round(r.top+10)};p.dispatchEvent(new PointerEvent('pointerdown',opts));return new Promise(res=>setTimeout(()=>{p.dispatchEvent(new MouseEvent('click',opts));res(JSON.stringify({panel:document.body.classList.contains('panel-open')}));},600));})()`);
check('ضغطة مطوّلة مابتفتحش لوحة الإعدادات', JSON.parse(longPress).panel === false, longPress);

// 4) ضغطة سريعة عادية لسه بتفتح اللوحة (السلوك القديم محفوظ)
const quickTap = await evalJs(`(()=>{const p=document.querySelectorAll('.prose p')[3];const r=p.getBoundingClientRect();const opts={bubbles:true,cancelable:true,clientX:Math.round(r.left+20),clientY:Math.round(r.top+10)};const s=window.getSelection();if(s)s.removeAllRanges();p.dispatchEvent(new PointerEvent('pointerdown',opts));p.dispatchEvent(new MouseEvent('click',opts));const open=document.body.classList.contains('panel-open');document.body.classList.remove('panel-open');return JSON.stringify({panel:open});})()`);
check('ضغطة سريعة لسه بتفتح اللوحة', JSON.parse(quickTap).panel === true, quickTap);

// 5) تحديد + ضغطة على النص: التحديد بيفضل واللوحة مابتفتحش
const keepSelection = await evalJs(`(()=>{const p=${SELECT_PARA(4)};const box=p.getBoundingClientRect();p.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,clientX:box.left+10,clientY:box.top+5}));p.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,clientX:box.left+10,clientY:box.top+5}));return JSON.stringify({panel:document.body.classList.contains('panel-open'),len:window.getSelection().toString().length});})()`);
const keep = JSON.parse(keepSelection);
check('التحديد بيفضل بعد الضغط على النص', keep.len > 0 && keep.panel === false, keepSelection);

// 6) تظليل بلون + حفظه
const highlight = await evalJs(`(()=>{${SELECT_PARA(4)};const chip=document.querySelector('#hl-chips button[data-hl="2"]');chip.click();const marks=[...document.querySelectorAll('mark.hl')];const stored=JSON.parse(localStorage.getItem('abdonovel.highlights')||'{}');const key=Object.keys(stored)[0]||'';const rec=(stored[key]||[])[0]||{};return JSON.stringify({marks:marks.length,cls:marks[0]?marks[0].className:'',color:rec.color,hasText:!!rec.text,textLen:(rec.text||'').length,key:key});})()`);
const hl = JSON.parse(highlight);
check('التظليل بيتعمل بلون مختار', hl.marks > 0 && hl.cls.includes('hl--c2'), highlight);
check('التظليل بيتخزن مع نصه ولونه', hl.color === 2 && hl.hasText === true && hl.textLen > 5, highlight);
await shot('highlight');

// 7) بيفضل بعد إعادة تحميل الصفحة
await load();
const afterReload = await evalJs(`JSON.stringify({marks:document.querySelectorAll('mark.hl').length,cls:(document.querySelector('mark.hl')||{}).className||''})`);
check('التظليل بيفضل بعد إعادة التحميل', JSON.parse(afterReload).marks > 0 && JSON.parse(afterReload).cls.includes('hl--c2'), afterReload);

// 8) الفصل اتحدّث (إزاحات قديمة): بيتظبط على النص
const remap = await evalJs(`(()=>{const stored=JSON.parse(localStorage.getItem('abdonovel.highlights')||'{}');const key=Object.keys(stored)[0];const rec=stored[key][0];stored[key][0]={start:0,end:5,color:rec.color,text:rec.text};localStorage.setItem('abdonovel.highlights',JSON.stringify(stored));return JSON.stringify({text:rec.text.slice(0,24)});})()`);
await load();
const afterShift = await evalJs(`JSON.stringify({marks:document.querySelectorAll('mark.hl').length,text:(document.querySelector('mark.hl')||{textContent:''}).textContent.slice(0,24)})`);
const shifted = JSON.parse(afterShift);
check('تظليل بإزاحة قديمة بيتظبط على النص الصح', shifted.marks > 0 && JSON.parse(remap).text === shifted.text, afterShift);

// 9) إجراءات التظليل: نسخ وحذف
const actions = await evalJs(`(()=>{const mark=document.querySelector('mark.hl');mark.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));const bar=document.querySelector('.hl-actions');return JSON.stringify({bar:!!bar,buttons:bar?[...bar.querySelectorAll('button')].map(b=>b.textContent.trim()):[]});})()`);
const act = JSON.parse(actions);
check('الضغط على التظليل بيفتح إجراءات (نسخ/حذف)', act.bar === true && act.buttons.includes('نسخ') && act.buttons.includes('حذف التظليل'), actions);
await shot('highlight-actions');

const removed = await evalJs(`(()=>{const btn=document.querySelector('.hl-actions [data-hl-del]');btn.click();const stored=JSON.parse(localStorage.getItem('abdonovel.highlights')||'{}');const total=Object.values(stored).reduce((n,list)=>n+(list||[]).length,0);return JSON.stringify({marks:document.querySelectorAll('mark.hl').length,stored:total,bar:!!document.querySelector('.hl-actions')});})()`);
const rem = JSON.parse(removed);
check('حذف التظليل بيشيله من النص ومن التخزين', rem.marks === 0 && rem.stored === 0 && rem.bar === false, removed);

// 10) اللون المختار بيفضل للتمييز الجاي
const colorPersist = await evalJs(`JSON.stringify({saved:localStorage.getItem('abdonovel.hlcolor'), pressed:(document.querySelector('#hl-chips button[aria-pressed="true"]')||{}).dataset ? document.querySelector('#hl-chips button[aria-pressed="true"]').dataset.hl : ''})`);
check('اللون المختار محفوظ وبيرجع بعد التحميل', JSON.parse(colorPersist).saved === '2', colorPersist);

console.log(results.every((r) => r.ok) ? `نجح ${results.length} اختبار` : `فشل ${results.filter((r) => !r.ok).length} من ${results.length}`);
await fs.writeFile(path.join(shots, 'results.json'), JSON.stringify(results, null, 1));
chrome.kill('SIGKILL');
server.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
