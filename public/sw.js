/* Service worker — المرحلة أ: كاش الهيكل + رجوع للكاش وقت انقطاع النت.
   النسخة بتتغيّر مع كل نشر من الـstamp اللي بيتبعت في ?v= عند التسجيل،
   فأي نشر جديد بيمسح كاش قديم وبيجيب الملفات الجديدة. */
const VERSION = (new URL(self.location.href).searchParams.get('v') || '1').replace(/[^A-Za-z0-9._-]/g, '');
const SHELL = 'shell-' + VERSION;
const PAGES = 'pages-' + VERSION;
const SHELL_URLS = [
  '/assets/css/style.css',
  '/assets/js/site.js',
  '/assets/js/reader.js',
  '/assets/js/theme-init.js',
];

self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    try {
      const cache = await caches.open(SHELL);
      await Promise.all(SHELL_URLS.map(async function (url) {
        try {
          const res = await fetch(url, { cache: 'reload' });
          if (res && res.ok) await cache.put(url, res);
        } catch (e) { /* ملف واحد فشل مش مشكلة */ }
      }));
    } catch (e) { /* لو الكاش نفسه فشل، القراءة العادية تفضل شغالة */ }
    try { await self.skipWaiting(); } catch (e) {}
  })());
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(function (k) { return k.indexOf(VERSION) === -1; }).map(function (k) { return caches.delete(k); }));
    } catch (e) {}
    try { await self.clients.claim(); } catch (e) {}
  })());
});

function offlinePage() {
  return new Response(
    '<!doctype html><html lang="ar-EG" dir="rtl"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1"><title>مفيش إنترنت</title></head>'
    + '<body style="margin:0;font-family:system-ui,-apple-system,sans-serif;background:#f7f1e6;color:#221e19;'
    + 'display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px">'
    + '<div><h1 style="font-size:1.3rem;margin:0 0 10px">مفيش إنترنت دلوقتي</h1>'
    + '<p style="color:#5d5446;line-height:1.8;margin:0">الصفحة دي مش متخزّنة على جهازك.<br>'
    + 'الفصول اللي نزّلتها هتفتح عادي من غير نت.</p></div></body></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/login' || url.pathname === '/logout') return;

  // التنقّل: شبكة أولًا، ولو النت وقع نرجّع النسخة المخزّنة
  if (req.mode === 'navigate') {
    event.respondWith((async function () {
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          try { const c = await caches.open(PAGES); await c.put(req, res.clone()); } catch (e) {}
        }
        return res;
      } catch (e) {
        const cached = await caches.match(req);
        if (cached) return cached;
        return offlinePage();
      }
    })());
    return;
  }

  // الملفات الثابتة: كاش أولًا
  event.respondWith((async function () {
    const cached = await caches.match(req);
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok && (url.pathname.indexOf('/assets/') === 0 || url.pathname.indexOf('/covers/') === 0)) {
        try { const c = await caches.open(SHELL); await c.put(req, res.clone()); } catch (e) {}
      }
      return res;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
