// اختبارات الـservice worker: بتشغّل public/sw.js في sandbox بستابات للكاش والشبكة،
// عشان قواعد التنقّل (كاش فوري، سقف زمني، تحويلات، صفحة الفصل غير المنزّل) تتختبر من غير متصفح.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
// أسماء الكاش بتتغيّر مع CACHE_VERSION، فالاختبارات بتقراها من السورس بدل ما تفترضها
const CACHE_VERSION = (source.match(/const CACHE_VERSION = '([^']+)'/) || [null, 'v1'])[1];
const PAGES_CACHE = 'pages-' + CACHE_VERSION + '-testver';
const SHELL_CACHE = 'shell-' + CACHE_VERSION + '-testver';

const ORIGIN = 'https://fox.test';

class FakeCache {
  constructor() { this.map = new Map(); }
  async put(req, res) { this.map.set(typeof req === 'string' ? req : req.url, res); }
  async match(req, opts) {
    const key = typeof req === 'string' ? req : req.url;
    if (this.map.has(key)) return this.map.get(key);
    if (opts && opts.ignoreSearch) {
      const bare = key.split('?')[0];
      for (const [k, v] of this.map) if (k.split('?')[0] === bare) return v;
    }
    return undefined;
  }
  async keys() { return [...this.map.keys()].map((url) => ({ url })); }
  async delete(req) { return this.map.delete(typeof req === 'string' ? req : req.url); }
}

function makeEnv({ online = true, fetchImpl } = {}) {
  const stores = new Map();
  const listeners = {};
  const calls = [];
  const cachesApi = {
    async open(name) { if (!stores.has(name)) stores.set(name, new FakeCache()); return stores.get(name); },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(req, opts) {
      for (const cache of stores.values()) { const hit = await cache.match(req, opts); if (hit) return hit; }
      return undefined;
    },
  };
  const fetchStub = (req, init) => { calls.push({ req, init }); return fetchImpl ? fetchImpl(req, init, calls.length) : Promise.reject(new Error('no network')); };
  const self = {
    location: new URL(ORIGIN + '/sw.js?v=testver'),
    navigator: { onLine: online },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const sandbox = {
    self, caches: cachesApi, fetch: fetchStub, Response, Request, Headers, URL,
    setTimeout, clearTimeout, console, indexedDB: undefined,
  };
  vm.runInNewContext(source, sandbox, { filename: 'sw.js' });
  return { listeners, stores, calls, cachesApi, setOnline(v) { self.navigator.onLine = v; } };
}

function htmlResponse(body, url = '') {
  const res = new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  Object.defineProperty(res, 'url', { value: url || ORIGIN + '/', configurable: true });
  return res;
}

async function fireNavigate(env, pathname, search = '') {
  const url = ORIGIN + pathname + search;
  const event = { request: { url, method: 'GET', mode: 'navigate' }, _waits: [] };
  let responded = null;
  event.respondWith = (p) => { responded = p; };
  event.waitUntil = (p) => { event._waits.push(p); };
  for (const fn of env.listeners.fetch || []) fn(event);
  return { response: responded ? await responded : null, waits: event._waits };
}

async function fireInstall(env) {
  const event = { _waits: [] };
  event.waitUntil = (p) => { event._waits.push(p); };
  for (const fn of env.listeners.install || []) fn(event);
  await Promise.all(event._waits);
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('التثبيت بيحضّر صفحات المانيفست في كاش الصفحات', async () => {
  const pages = ['/', '/updates/', '/downloads/', '/favorites/', '/novel/x/', '/novel/x/chapters/'];
  const env = makeEnv({
    fetchImpl: (req) => {
      const url = typeof req === 'string' ? req : req.url;
      if (url.endsWith('/offline-manifest.json')) return Promise.resolve(new Response(JSON.stringify({ pages }), { status: 200 }));
      return Promise.resolve(htmlResponse('<html>' + url + '</html>', url));
    },
  });
  await fireInstall(env);
  const pagesCache = env.stores.get(PAGES_CACHE);
  assert.ok(pagesCache, 'كاش الصفحات اتعمل');
  for (const page of ['/', '/novel/x/', '/novel/x/chapters/']) assert.ok(pagesCache.map.has(ORIGIN + page), 'الصفحة ' + page + ' اتخزنت');
  // صفحات HTML التقيلة مش بتتحضّر مسبقًا: بتتجاب من الشبكة الأول
  for (const page of ['/updates/', '/downloads/', '/favorites/']) assert.ok(!pagesCache.map.has(ORIGIN + page), 'الصفحة ' + page + ' مش متحضّرة');
});

test('أوفلاين: بيرجّع المخزّن من غير أي طلب شبكة', async () => {
  const env = makeEnv({ online: false });
  const cache = await env.cachesApi.open(PAGES_CACHE);
  await cache.put(ORIGIN + '/', htmlResponse('<html>cached home</html>'));
  const { response } = await fireNavigate(env, '/');
  assert.equal(await response.text(), '<html>cached home</html>');
  assert.equal(env.calls.length, 0, 'مفيش طلب شبكة أوفلاين');
});

test('شبكة معلّقة: النسخة المخزّنة بترجع في أقل من ثانيتين ونص', async () => {
  const env = makeEnv({ fetchImpl: () => new Promise(() => {}) });
  const cache = await env.cachesApi.open(PAGES_CACHE);
  await cache.put(ORIGIN + '/', htmlResponse('<html>cached home</html>'));
  const started = Date.now();
  const { response, waits } = await fireNavigate(env, '/');
  const elapsed = Date.now() - started;
  assert.equal(await response.text(), '<html>cached home</html>');
  assert.ok(elapsed < 2600, 'المدة ' + elapsed + ' مللي لازم تكون أقل من 2600');
  assert.ok(waits.length > 0, 'فيه تحديث في الخلفية');
});

test('الشبكة بتفشل والمخزّن موجود: بيرجّع المخزّن', async () => {
  const env = makeEnv({ fetchImpl: () => Promise.reject(new Error('offline')) });
  const cache = await env.cachesApi.open(PAGES_CACHE);
  await cache.put(ORIGIN + '/novel/x/', htmlResponse('<html>novel</html>'));
  const { response } = await fireNavigate(env, '/novel/x/');
  assert.equal(await response.text(), '<html>novel</html>');
});

test('الشبكة شغالة: بيرجّع الجديد ويكتبه في الكاش', async () => {
  const env = makeEnv({ fetchImpl: () => Promise.resolve(htmlResponse('<html>fresh</html>')) });
  const { response } = await fireNavigate(env, '/');
  assert.equal(await response.text(), '<html>fresh</html>');
  const cached = await env.cachesApi.match(ORIGIN + '/');
  assert.equal(await cached.text(), '<html>fresh</html>');
});

test('تحويل 308 عادي مابيمسحش كاش الصفحات', async () => {
  const env = makeEnv({
    fetchImpl: (req, init) => {
      if (init && init.redirect === 'follow') return Promise.resolve(htmlResponse('<html>novel page</html>', ORIGIN + '/novel/x/'));
      return Promise.resolve({ type: 'opaqueredirect', ok: false, status: 0, clone() { return this; } });
    },
  });
  const cache = await env.cachesApi.open(PAGES_CACHE);
  await cache.put(ORIGIN + '/', htmlResponse('<html>cached home</html>'));
  await fireNavigate(env, '/novel/x');
  const still = await env.cachesApi.match(ORIGIN + '/');
  assert.ok(still, 'الصفحة المخزّنة فضلت');
  const followed = await env.cachesApi.match(ORIGIN + '/novel/x');
  assert.ok(followed, 'النسخة النهائية بعد التحويل اتخزنت');
});

test('تحويل لصفحة الدخول بيمسح كاش الصفحات (الجلسة انتهت)', async () => {
  const env = makeEnv({
    fetchImpl: (req, init) => {
      if (init && init.redirect === 'follow') return Promise.resolve(htmlResponse('<html>login</html>', ORIGIN + '/login'));
      return Promise.resolve({ type: 'opaqueredirect', ok: false, status: 0, clone() { return this; } });
    },
  });
  const cache = await env.cachesApi.open(PAGES_CACHE);
  await cache.put(ORIGIN + '/', htmlResponse('<html>cached home</html>'));
  await fireNavigate(env, '/');
  const still = await env.cachesApi.match(ORIGIN + '/');
  assert.equal(still, undefined, 'الكاش اتمسح بعد تحويل الدخول');
});

test('فصل غير منزّل أوفلاين: رسالة واضحة وروابط رجوع', async () => {
  const env = makeEnv({ online: false });
  const cache = await env.cachesApi.open(PAGES_CACHE);
  await cache.put(ORIGIN + '/novel/x/', htmlResponse('<html><h1 class="hero__title">رواية تجريبية</h1></html>'));
  const { response } = await fireNavigate(env, '/novel/x/7/');
  const html = await response.text();
  assert.ok(html.includes('مش منزّل'), 'الرسالة موجودة');
  assert.ok(html.includes('مفيش اتصال بالإنترنت'), 'سبب التعذر موجود');
  assert.ok(html.includes('href="/novel/x/"'), 'رجوع لصفحة الرواية');
  assert.ok(html.includes('href="/downloads/"'), 'رابط التنزيلات');
  assert.ok(html.includes('رواية تجريبية'), 'عنوان الرواية من النسخة المخزّنة');
});

test('طلبات /api مابتتدخّلش خالص', async () => {
  const env = makeEnv({ online: false });
  const event = { request: { url: ORIGIN + '/api/me', method: 'GET', mode: 'cors' }, respondWith() { throw new Error('ماكانش لازم يتدخّل'); } };
  for (const fn of env.listeners.fetch || []) fn(event);
});

test('التفعيل بينضّف كاش النسخ القديمة وبيسيب الجديدة', async () => {
  const env = makeEnv({});
  await env.cachesApi.open('shell-oldver');
  await env.cachesApi.open('pages-oldver');
  await env.cachesApi.open(SHELL_CACHE);
  const event = { _waits: [] };
  event.waitUntil = (p) => event._waits.push(p);
  for (const fn of env.listeners.activate || []) fn(event);
  await Promise.all(event._waits);
  const keys = await env.cachesApi.keys();
  assert.ok(keys.includes(SHELL_CACHE), 'كاش النسخة الحالية فضل');
  assert.ok(!keys.some((k) => k.includes('oldver')), 'كاش النسخة القديمة اتمسح');
});

let failed = 0;
for (const { name, fn } of tests) {
  try {
    await fn();
    console.log('  ✓ ' + name);
  } catch (error) {
    failed += 1;
    console.error('  ✗ ' + name + '\n    ' + (error && error.message));
  }
}
console.log(failed ? `فشل ${failed} من ${tests.length}` : `نجح ${tests.length} اختبار`);
process.exit(failed ? 1 : 0);
