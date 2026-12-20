/* Service worker — كاش الهيكل + تنقّل بيستحمل الشبكة البطيئة.
   النسخة بتتغيّر مع كل نشر من الـstamp اللي بيتبعت في ?v= عند التسجيل،
   فأي نشر جديد بيمسح كاش قديم وبيجيب الملفات الجديدة.

   قاعدة التنقّل: الشبكة الأول (network-first). مفيش أي نسخة مخزّنة تتعرض قبل
   الشبكة، عشان النشر الجديد يوصل من أول تحميل مش بعد اتنين. الكاش بديل بس
   لما الشبكة تفشل، أو تسكت أكتر من السقف الزمني، أو الجهاز أوفلاين. */
const VERSION = (new URL(self.location.href).searchParams.get('v') || '1').replace(/[^A-Za-z0-9._-]/g, '');
// بصمة إصدار الكاش: أي تغيير هنا بيمسح كاش كل الأجهزة القديمة في activate
const CACHE_VERSION = 'n2-network-first';
const SHELL = 'shell-' + CACHE_VERSION + '-' + VERSION;
const PAGES = 'pages-' + CACHE_VERSION + '-' + VERSION;
// صفحات HTML مش بتتحضّر مسبقًا: بتتجاب من الشبكة الأول وبتتخزّن كبديل أوفلاين بس
const NO_PRECACHE = ['/updates/', '/downloads/', '/favorites/'];
const NAV_DEADLINE_MS = 800;
const MANIFEST_URL = '/offline-manifest.json';
const SHELL_URLS = [
  '/assets/css/style.css',
  '/assets/css/base.css',
  '/assets/css/components.css',
  '/assets/css/shell.css',
  '/assets/css/home.css',
  '/assets/css/library.css',
  '/assets/css/novel.css',
  '/assets/css/chapters.css',
  '/assets/css/reader.css',
  '/assets/css/updates.css',
  '/assets/css/settings.css',
  '/assets/css/favorites.css',
  '/assets/css/downloads.css',
  '/assets/css/404.css',
  '/assets/js/site.js',
  '/assets/js/no-menu.js',
  '/assets/js/downloads.js',
  '/assets/js/reader.js',
  '/assets/js/highlight-core.js',
  '/assets/js/comments.js',
  '/assets/js/theme-init.js',
  '/assets/fonts/naskh-regular.woff2',
  '/assets/fonts/kufi-regular.woff2',
  '/assets/fonts/punct.woff2',
  '/assets/icons/icon-192.png',
  '/manifest.webmanifest',
  '/offline.html',
];

// التابات اللي بتتحدّث في الخلفية بعد التفعيل. تثبيتها نفسها بتحصل من
// offline-manifest.json (بيضم الخمسة)، بس من غير التحديث ده الصفحة المخزّنة
// بتفضل نسخة يوم التثبيت لحد ما المستخدم يفتحها بنفسه — و/updates/ بتتغير كل شوية.
const REVALIDATE_PAGES = ['/', '/home/', '/favorites/', '/downloads/', '/updates/'];

// صفحات عامة آمنة بس (مكتبة/تحديثات/رواية/فصول) — مفيش أي رد API ولا صفحة حساب
function safePage(pathname) {
  const path = String(pathname || '');
  if (!path.startsWith('/')) return false;
  if (path === '/login' || path.startsWith('/login?')) return false;
  if (path.startsWith('/admin') || path.startsWith('/api/') || path.startsWith('/auth/')) return false;
  if (path.startsWith('/settings')) return false;
  return true;
}

function abs(pathname) {
  try { return new URL(pathname, self.location.origin).href; } catch (e) { return pathname; }
}

async function putPage(url, response) {
  if (!response || !response.ok || response.type === 'opaqueredirect') return;
  try {
    const cache = await caches.open(PAGES);
    await cache.put(abs(url), response.clone());
  } catch (e) { /* الكاش مقفول أو الرد مش قابل للتخزين */ }
}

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
    // الصفحات العامة (المكتبة والتحديثات وصفحات الروايات وقوايم الفصول) عشان
    // التنقّل يشتغل من غير نت من أول تثبيت، مش بعد ما المستخدم يزورها مرة.
    try {
      const res = await fetch(MANIFEST_URL, { cache: 'reload' });
      if (res && res.ok) {
        const data = await res.json();
        const pages = (data && Array.isArray(data.pages) ? data.pages : [])
          .filter(safePage)
          .filter(function (url) { return NO_PRECACHE.indexOf(url) === -1; });
        await Promise.all(pages.map(async function (url) {
          try {
            const page = await fetch(url, { cache: 'reload', credentials: 'same-origin' });
            if (!page || !page.ok || page.redirected) return;
            await putPage(url, page);
          } catch (e) { /* صفحة واحدة فشلت مش مشكلة */ }
        }));
        // أغلفة المكتبة المصغّرة: بتتخزّن في الهيكل عشان الكروت تبان أوفلاين من أول مرة
        const assets = (data && Array.isArray(data.assets) ? data.assets : [])
          .filter(function (url) { return typeof url === 'string' && (url.indexOf('/covers/') === 0 || url.indexOf('/assets/') === 0); });
        const shell = await caches.open(SHELL);
        await Promise.all(assets.map(async function (url) {
          try {
            const res = await fetch(url, { cache: 'reload' });
            if (res && res.ok) await shell.put(abs(url), res);
          } catch (e) { /* غلاف واحد فشل مش مشكلة */ }
        }));
      }
    } catch (e) { /* مفيش مانيفست: التنقّل هيشتغل بالكاش العادي */ }
    try { await self.skipWaiting(); } catch (e) {}
  })());
});

// تحديث نسخ الـprecache في الخلفية: من غيرها نسخة التثبيت بتفضل زي ما هي
// و/updates/ بتتغير كل 12 ساعة، فالمستخدم كان هيشوف تحديثات قديمة أوفلاين.
async function revalidatePrecached() {
  await Promise.all(REVALIDATE_PAGES.map(async function (url) {
    try {
      const res = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
      if (res && res.ok && !res.redirected) await putPage(url, res);
    } catch (e) { /* الشبكة مش متاحة: نسيب النسخة القديمة */ }
  }));
}

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter(function (k) { return k.indexOf(CACHE_VERSION) === -1; }).map(function (k) { return caches.delete(k); }));
    } catch (e) {}
    try { await self.clients.claim(); } catch (e) {}
    // بعد التفعيل: حدّث نسخ التابات المخزّنة في الخلفية (مش شرط يفتحها المستخدم)
    try { await revalidatePrecached(); } catch (e) {}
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

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function htmlPage(title, inner) {
  return new Response(
    '<!doctype html><html lang="ar-EG" dir="rtl"><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="robots" content="noindex, nofollow">'
    + '<meta name="theme-color" content="#f7f1e6">'
    + '<title>' + esc(title) + '</title>'
    + '<link rel="stylesheet" href="/assets/css/base.css">' + '<link rel="stylesheet" href="/assets/css/components.css">' + '<link rel="stylesheet" href="/assets/css/shell.css">'
    + '</head><body class="page-offline">'
    + '<header class="site-head"><a class="brand" href="/"><span class="brand__name">FoxNovel</span></a></header>'
    + '<main class="wrap wrap--narrow">' + inner + '</main>'
    + '</body></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Foxnovel-Offline': '1' } }
  );
}

function actionButton(href, label, primary) {
  return '<a class="btn ' + (primary ? 'btn--primary' : 'btn--ghost') + '" href="' + esc(href) + '">' + esc(label) + '</a>';
}

// عنوان الرواية من صفحة الرواية المخزّنة (لو اتخزّنت) — من غير أي طلب شبكة
async function cachedNovelTitle(slug) {
  try {
    const res = await caches.match(abs('/novel/' + slug + '/'));
    if (!res) return '';
    const html = await res.text();
    const match = /<h1[^>]*class="[^"]*hero__title[^"]*"[^>]*>([\s\S]*?)<\/h1>/.exec(html);
    if (!match) return '';
    return match[1].replace(/<[^>]+>/g, '').trim();
  } catch (e) { return ''; }
}

function genericOfflinePage() {
  return htmlPage('مفيش إنترنت — FoxNovel',
    '<header class="page-head"><h1>مفيش إنترنت دلوقتي</h1>'
    + '<p class="page-note">الصفحة دي مش متخزّنة على جهازك. الفصول اللي نزّلتها بتفتح من غير نت، والمكتبة والروايات بتفتح من النسخة المحفوظة.</p></header>'
    + '<div class="actions">'
    + actionButton('/', 'المكتبة', true)
    + actionButton('/downloads/', 'التنزيلات')
    + actionButton('/favorites/', 'المفضلة')
    + '</div>');
}

// صفحة الفصل وقت انقطاع النت: نفس مسار الفصل، ورسالة واضحة، ورجوع شغّال
async function offlineChapterPage(slug, num) {
  const title = await cachedNovelTitle(slug);
  const info = await nearestStoredChapter(slug, num);
  const novelHref = '/novel/' + slug + '/';
  const chaptersHref = novelHref + 'chapters/';
  let body = '<header class="page-head"><h1>الفصل ' + esc(num) + (title ? ' — ' + esc(title) : '') + '</h1>'
    + '<p class="page-note">الفصل ده مش منزّل على جهازك، ومفيش اتصال بالإنترنت دلوقتي.</p></header>';
  const actions = [];
  if (info && info.total) {
    const target = info.after !== null ? info.after : info.before;
    body += '<p class="page-note">' + (info.after !== null
      ? 'أقرب فصل منزّل بعده: ' + esc(info.after)
      : 'أقرب فصل منزّل قبله: ' + esc(info.before)) + '</p>';
    actions.push(actionButton(novelHref + target + '/', 'افتح الفصل ' + target, true));
  } else {
    body += '<p class="page-note">مفيش فصول منزّلة من الرواية دي على الجهاز.</p>';
    actions.push(actionButton(chaptersHref, 'فصول الرواية', true));
    actions.push(actionButton('/downloads/', 'التنزيلات'));
  }
  actions.push(actionButton(novelHref, 'صفحة الرواية'));
  actions.push(actionButton('/', 'المكتبة'));
  return htmlPage('الفصل ' + num + ' مش منزّل — FoxNovel',
    body + '<div class="actions">' + actions.join('') + '</div>');
}

function offlinePageFor(pathname) {
  const key = chapterKeyFromPath(pathname || '');
  if (!key) return genericOfflinePage();
  const parts = key.split('#');
  return offlineChapterPage(parts[0], Number(parts[1]));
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

async function matchCachedPage(request) {
  // كاش الصفحات الأول: هو اللي بيتحدّث من تنقّل الشبكة-الأول، فنسخته هي الأحدث.
  try {
    const pages = await caches.open(PAGES);
    const fresh = await pages.match(request);
    if (fresh) return fresh;
    // نفس الصفحة ببارامترات مختلفة (?tag= / ?sort=): الصفحة المخزّنة كفاية والفلترة بتتم في المتصفح
    const loose = await pages.match(request, { ignoreSearch: true });
    if (loose) return loose;
  } catch (e) { /* الكاش مقفول */ }
  const hit = await caches.match(request);
  if (hit) return hit;
  return caches.match(request, { ignoreSearch: true });
}

// تحويل (308 لرابط من غير شرطة، أو 302 لصفحة الدخول): بنمشي وراه بنفسنا عشان
// نعرف نوصل فين. التحويل العادي (زي /novel/x ← /novel/x/) ممنوع يمسح الكاش،
// والمسح بيحصل بس لما الوجهة تبقى /login (يعني الجلسة انتهت).
async function followRedirect(request) {
  try {
    const followed = await fetch(request, { redirect: 'follow' });
    if (!followed) return null;
    let path = '';
    try { path = new URL(followed.url).pathname; } catch (e) { path = ''; }
    if (path === '/login' || path === '/login/') {
      try { await caches.delete(PAGES); } catch (e) {}
      return { response: followed, login: true };
    }
    return { response: followed, login: false };
  } catch (e) { return null; }
}

function storeNav(request, response) {
  return putPage(request.url || request, response);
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
  // التعليقات وإعدادات الحساب وموضع القراءة: شبكة على طول — مفيش أي تخزين لطلبات /api
  if (url.pathname.indexOf('/api/') === 0) return;

  // التنقّل: الشبكة الأول. الكاش بديل بس (فشل/سكوت الشبكة/أوفلاين)
  if (req.mode === 'navigate') {
    event.respondWith((async function () {
      // أوفلاين معروف: مفيش داعي نستنى الشبكة أصلًا
      if (self.navigator && self.navigator.onLine === false) {
        const offlineCached = await matchCachedPage(req);
        if (offlineCached) return offlineCached;
        const offlineStored = await storedChapter(url.pathname);
        if (offlineStored) return offlineStored;
        return await offlinePageFor(url.pathname);
      }

      let network;
      try {
        network = await Promise.race([
          fetch(req).then(function (res) { return { res: res }; }),
          new Promise(function (resolve) { setTimeout(function () { resolve({ timeout: true }); }, NAV_DEADLINE_MS); }),
        ]);
      } catch (error) {
        network = { failed: true };
      }

      if (network && network.res) {
        const res = network.res;
        if (res.type === 'opaqueredirect' || res.redirected) {
          const followed = await followRedirect(req);
          if (followed) {
            if (!followed.login && followed.response.ok && !followed.response.redirected) await storeNav(req, followed.response);
            return followed.response;
          }
          return res;
        }
        if (res.ok) await storeNav(req, res);
        return res;
      }

      // الشبكة سكتت: نعرض المخزّن (لو موجود) ونكمّل التحديث في الخلفية
      const cached = await matchCachedPage(req);
      if (cached) {
        if (network && network.timeout) {
          event.waitUntil((async function () {
            try {
              const res = await fetch(req);
              if (res && res.ok && !res.redirected) await storeNav(req, res);
            } catch (e) {}
          })());
        }
        return cached;
      }

      // مفيش نسخة مخزّنة: نستنى الشبكة (البطء مش سبب كفاية لصفحة «مفيش إنترنت»)
      if (network && network.timeout) {
        try {
          const res = await fetch(req);
          if (res && res.ok && !res.redirected) await storeNav(req, res);
          return res;
        } catch (e) {}
      }

      const stored = await storedChapter(url.pathname);
      if (stored) return stored;
      // مسار فصل: صفحة الفصل نفسها برسالة واضحة (مش صفحة الخطأ العامة)
      if (chapterKeyFromPath(url.pathname)) return await offlinePageFor(url.pathname);
      const fallback = await caches.match(abs('/offline.html'), { ignoreSearch: true });
      if (fallback) return fallback;
      return await offlinePageFor(url.pathname);
    })());
    return;
  }

  // الملفات الثابتة: كاش أولًا. لكن لو الطلب جاي بـ?v=<بصمة النشر> فالكاش بيتطابق
  // بالرابط كامل — عشان نشر جديد برقم بصمة جديد يبقى طلب جديد وياخد الملف الجديد
  // من الشبكة. من غير كده الـignoreSearch كان بيرجّع نسخة قديمة للأبد حتى بعد النشر.
  event.respondWith((async function () {
    const versioned = url.searchParams.has('v');
    let cached = await caches.match(req, { ignoreSearch: !versioned });
    if (cached) return cached;
    // طلب بـ?v=<بصمة نشر>: لو مش موجود بالرابط الكامل، نرضى بأي نسخة مخزّنة من نفس
    // المسار. من غير السطر ده، صفحة اتخزّنت ببصمة قديمة (أو فصل منزّل) بتطلب ملفات
    // ?v=قديم مش في الكاش، فبترجع 504 أوفلاين والصفحة بتطلع من غير تنسيق وأزرار مكسورة.
    if (versioned) {
      cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok && (url.pathname.indexOf('/assets/') === 0 || url.pathname.indexOf('/covers/') === 0
        || url.pathname === '/manifest.webmanifest' || url.pathname === '/offline.html')) {
        try {
          const c = await caches.open(SHELL);
          await c.put(req, res.clone());
          // نسخة إضافية بالمسار من غير ?v عشان أي بصمة نشر جاية تلاقي الملف
          if (versioned) await c.put(abs(url.pathname), res.clone());
        } catch (e) {}
      }
      return res;
    } catch (e) {
      const any = await caches.match(req, { ignoreSearch: true });
      if (any) return any;
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
