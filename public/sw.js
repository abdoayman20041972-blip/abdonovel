/* Service worker — المرحلة أ: كاش الهيكل + رجوع للكاش وقت انقطاع النت.
   النسخة بتتغيّر مع كل نشر من الـstamp اللي بيتبعت في ?v= عند التسجيل،
   فأي نشر جديد بيمسح كاش قديم وبيجيب الملفات الجديدة. */
const VERSION = (new URL(self.location.href).searchParams.get('v') || '1').replace(/[^A-Za-z0-9._-]/g, '');
const SHELL = 'shell-' + VERSION;
const PAGES = 'pages-' + VERSION;
const SHELL_URLS = [
  '/assets/css/style.css',
  '/assets/js/site.js',
  '/assets/js/downloads.js',
  '/assets/js/reader.js',
  '/assets/js/comments.js',
  '/assets/js/theme-init.js',
  '/assets/fonts/naskh-regular.woff2',
  '/assets/fonts/kufi-regular.woff2',
  '/assets/fonts/punct.woff2',
  '/assets/icons/icon-192.png',
  '/manifest.webmanifest',
  '/offline.html',
  '/favorites/',
  '/downloads/',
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

// أقرب فصل منزّل للرواية دي: بيستخدمه صفحة «مفيش نت» عشان يودّي المستخدم لفصل بيقراه فعلًا
function nearestStoredChapter(slug, num) {
  return new Promise(function (resolve) {
    let settled = false;
    function done(value) { if (!settled) { settled = true; resolve(value); } }
    try {
      const req = indexedDB.open('abdonovel-dl', 1);
      req.onupgradeneeded = function () {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains('chapters')) db.createObjectStore('chapters', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        } catch (e) {}
      };
      req.onerror = function () { done(null); };
      req.onblocked = function () { done(null); };
      req.onsuccess = function () {
        const db = req.result;
        try {
          if (!db.objectStoreNames.contains('meta')) { db.close(); done(null); return; }
          const tx = db.transaction('meta', 'readonly');
          const all = tx.objectStore('meta').getAll();
          all.onsuccess = function () {
            const rows = (all.result || []).filter(function (row) { return row && row.slug === slug; })
              .map(function (row) { return row.num; })
              .sort(function (a, b) { return a - b; });
            try { db.close(); } catch (e) {}
            let before = null;
            let after = null;
            rows.forEach(function (value) {
              if (value < num && (before === null || value > before)) before = value;
              if (value > num && (after === null || value < after)) after = value;
            });
            done({ total: rows.length, before: before, after: after });
          };
          all.onerror = function () { try { db.close(); } catch (e) {} done(null); };
        } catch (e) { done(null); }
      };
    } catch (e) { done(null); }
  });
}

function offlineShell(title, paragraph, action) {
  const link = action
    ? '<a href="' + action.href + '" style="display:inline-flex;align-items:center;justify-content:center;min-height:46px;'
      + 'padding:0 18px;border-radius:12px;background:#8d4b2c;color:#fff;text-decoration:none;font-weight:700">'
      + action.label + '</a>'
    : '';
  return new Response(
    '<!doctype html><html lang="ar-EG" dir="rtl"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title></head>'
    + '<body style="margin:0;font-family:system-ui,-apple-system,sans-serif;background:#f7f1e6;color:#221e19;'
    + 'display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px">'
    + '<div><h1 style="font-size:1.3rem;margin:0 0 10px">' + title + '</h1>'
    + '<p style="color:#5d5446;line-height:1.8;margin:0 0 18px">' + paragraph + '</p>' + link + '</div></body></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

function offlinePage(pathname) {
  const key = chapterKeyFromPath(pathname || '');
  if (!key) {
    return offlineShell('مفيش إنترنت دلوقتي', 'الصفحة دي مش متخزّنة على جهازك.<br>الفصول اللي نزّلتها هتفتح عادي من غير نت.', null);
  }
  const parts = key.split('#');
  const slug = parts[0];
  const num = Number(parts[1]);
  return nearestStoredChapter(slug, num).then(function (info) {
    if (!info || !info.total) {
      return offlineShell(
        'الفصل ' + num + ' مش منزّل',
        'إنت أوفلاين ومفيش فصول منزّلة للرواية دي على الجهاز.',
        { href: '/novel/' + slug + '/chapters/', label: 'الفصول' }
      );
    }
    const target = info.after !== null ? info.after : info.before;
    const label = info.after !== null ? 'أقرب فصل منزّل بعده: ' + info.after : 'أقرب فصل منزّل قبله: ' + info.before;
    return offlineShell(
      'الفصل ' + num + ' مش منزّل',
      'إنت أوفلاين. ' + label + '.',
      { href: '/novel/' + slug + '/' + target + '/', label: 'افتح الفصل ' + target }
    );
  });
}

// الفصل المنزّل: مفتاحه <slug>#<رقم مخزَّن> في IndexedDB
function chapterKeyFromPath(pathname) {
  const match = /^\/novel\/([a-z0-9-]+)\/(\d+)\/?$/.exec(pathname);
  return match ? match[1] + '#' + Number(match[2]) : null;
}

function storedChapter(pathname) {
  const key = chapterKeyFromPath(pathname);
  if (!key) return Promise.resolve(null);
  return new Promise(function (resolve) {
    let settled = false;
    function done(value) { if (!settled) { settled = true; resolve(value); } }
    try {
      const req = indexedDB.open('abdonovel-dl', 1);
      req.onupgradeneeded = function () {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains('chapters')) db.createObjectStore('chapters', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        } catch (e) {}
      };
      req.onerror = function () { done(null); };
      req.onblocked = function () { done(null); };
      req.onsuccess = function () {
        const db = req.result;
        try {
          if (!db.objectStoreNames.contains('chapters')) { db.close(); done(null); return; }
          const tx = db.transaction('chapters', 'readonly');
          const get = tx.objectStore('chapters').get(key);
          get.onsuccess = function () {
            const record = get.result;
            try { db.close(); } catch (e) {}
            if (!record || !record.html) { done(null); return; }
            done(new Response(record.html, {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Abdonovel-Offline': '1' }
            }));
          };
          get.onerror = function () { try { db.close(); } catch (e) {} done(null); };
        } catch (e) { done(null); }
      };
    } catch (e) { done(null); }
  });
}

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/login') return;
  // الخروج: امسح الكاش كله قبل ما الطلب يكمّل. الصفحات المخزّنة محتوى الموقع المحمي،
  // ومش معقول تفضل تتقرا من غير نت بعد ما المستخدم خرج (أو انتهت جلسته).
  if (url.pathname === '/logout') {
    event.respondWith((async function () {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map(function (key) { return caches.delete(key); }));
      } catch (e) { /* لو الكاش مقفول، الخروج نفسه يكمّل */ }
      return fetch(req);
    })());
    return;
  }
  // التعليقات بتتقرا من الشبكة على طول — مفيش كاش لطلبات /api
  if (url.pathname.indexOf('/api/') === 0) return;

  // التنقّل: شبكة أولًا، ولو النت وقع نرجّع النسخة المخزّنة
  if (req.mode === 'navigate') {
    event.respondWith((async function () {
      try {
        const res = await fetch(req);
        // صفحات الدخول (بعد تحويل) مش بتتخزّن، عشان مايحصلش إن فصل يفتح على صفحة الدخول أوفلاين
        // طلبات التنقّل بتيجي بـ redirect:'manual'، فالسيرفر بيرجّع opaqueredirect مش res.redirected
        const redirected = !!res && (res.redirected || res.type === 'opaqueredirect');
        if (res && res.ok && !redirected) {
          try { const c = await caches.open(PAGES); await c.put(req, res.clone()); } catch (e) {}
        } else if (redirected) {
          // الجلسة انتهت والطلب اتحوّل لصفحة الدخول: الكاش القديم بيتشال معاه
          try { await caches.delete(PAGES); } catch (e) {}
        }
        return res;
      } catch (e) {
        // النت قطع: لو الفصل منزّل نرجّعه من التخزين، وبعده الكاش العادي
        const stored = await storedChapter(url.pathname);
        if (stored) return stored;
        const cached = await caches.match(req);
        if (cached) return cached;
        // صفحة «مفيش إنترنت» الثابتة (متخزّنة مع الهيكل) قبل الصفحة اللي بتتولّد هنا
        const fallback = await caches.match('/offline.html', { ignoreSearch: true });
        if (fallback) return fallback;
        return await offlinePage(url.pathname);
      }
    })());
    return;
  }

  // الملفات الثابتة: كاش أولًا. لكن لو الطلب جاي بـ?v=<بصمة النشر> فالكاش بيتطابق
  // بالرابط كامل — عشان نشر جديد برقم بصمة جديد يبقى طلب جديد وياخد الملف الجديد
  // من الشبكة. من غير كده الـignoreSearch كان بيرجّع نسخة قديمة للأبد حتى بعد النشر.
  event.respondWith((async function () {
    const versioned = url.searchParams.has('v');
    const cached = await caches.match(req, { ignoreSearch: !versioned });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok && (url.pathname.indexOf('/assets/') === 0 || url.pathname.indexOf('/covers/') === 0
        || url.pathname === '/manifest.webmanifest' || url.pathname === '/offline.html')) {
        try { const c = await caches.open(SHELL); await c.put(req, res.clone()); } catch (e) {}
      }
      return res;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
