/* Service worker — كاش الهيكل + تنقّل بيستحمل الشبكة البطيئة.
   النسخة بتتغيّر مع كل نشر من الـstamp اللي بيتبعت في ?v= عند التسجيل،
   فأي نشر جديد بيمسح كاش قديم وبيجيب الملفات الجديدة.

   قاعدة التنقّل: الشبكة الأول (network-first) بس بسقف زمني صارم.
   المهم: مفيش أي مسار في الملف ده بيستنى الشبكة من غير سقف. الطلب اللي
   بيبدأ في السباق بيكمّل في الخلفية (waitUntil) — بس الصفحة نفسها بترد
   من المحلي فورًا بعد السقف. ده اللي بيمنع «الشاشة البيضا» على شبكة
   بتقبل الاتصال ومش بترد (واي فاي متوصل ومفيش نت). */
// بصمة النشر بتتحقن هنا وقت البناء (build.mjs). وجودها في الملف نفسه هو اللي
// بيخلّي المتصفح يلاقي «سكربت جديد» بعد كل نشر ويعمل update للـservice worker.
const BUILD = '__BUILD_STAMP__';
const VERSION = (new URL(self.location.href).searchParams.get('v') || BUILD || '1').replace(/[^A-Za-z0-9._-]/g, '');
// بصمة إصدار الكاش: أي تغيير هنا بيمسح كاش كل الأجهزة القديمة في activate
const CACHE_VERSION = 'n4-root-redirect';
const SHELL = 'shell-' + CACHE_VERSION + '-' + VERSION;
const PAGES = 'pages-' + CACHE_VERSION + '-' + VERSION;
// صفحات HTML مش بتتحضّر مسبقًا: بتتجاب من الشبكة الأول وبتتخزّن بديل أوفلاين بس
const NO_PRECACHE = ['/updates/', '/downloads/', '/favorites/'];
// السقف اللي بنستنى فيه الشبكة قبل ما نرد من المحلي. أقل من كده = صفحات
// محسوسة كأنها فورية، وأكبر من كده = الشبكة تلحق ترد في الحالة العادية.
const NAV_DEADLINE_MS = 500;
// السقف التاني لما مفيش أي نسخة محلية: بنستنى نفس الطلب اللي بدأ، مش طلب جديد.
const NAV_LATE_MS = 1800;
// بعد فشل أو سكوت الشبكة: بنقصّ سقف الانتظار للتنقّلات الجاية، فالتطبيق
// بيفضل فوري بدل ما يدفع نفس التمن في كل صفحة. أي نجاح بيرجّع السقف الطبيعي.
const NET_BACKOFF_MS = 20000;
const NET_BACKOFF_DEADLINE_MS = 150;
// سقف جسم الرد: سيرفر بيبعت الهيدرز وبعدها بيسكت (أو يبعت نص الصفحة ويسكت)
// كان بيخلّي الصفحة تفضل معلّقة على جسم مش جاي، والنسخة المخزّنة موجودة وجاهزة.
// الجسم كله لازم يوصل في المدة دي، وإلا بنرد من الكاش. الصفحات نصّية وصغيرة
// (~40 كيلو)، فقراءة الجسم كامل قبل الرد مش بتضيف وقت محسوس على شبكة سليمة.
const BODY_STALL_MS = 4000;
// سقف عدد الصفحات المخزّنة. الكاش بيكبر مع كل فصل بيتزار، ومن غير سقف بياكل
// من مساحة الجهاز اللي فيها التنزيلات. التنضيف بيحصل وقت التفعيل بس.
const PAGE_CACHE_LIMIT = 300;
const MANIFEST_URL = '/offline-manifest.json';
const SHELL_URLS = [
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
  '/assets/js/sw-reg.js',
  '/assets/js/no-menu.js',
  '/assets/js/nav.js',
  '/assets/js/drawer.js',
  '/assets/js/account.js',
  '/assets/js/prefs.js',
  '/assets/js/home.js',
  '/assets/js/settings.js',
  '/assets/js/downloads.js',
  '/assets/js/reader.js',
  '/assets/js/highlight-core.js',
  '/assets/js/comments.js',
  '/assets/js/theme-init.js',
  '/assets/fonts/naskh-regular.woff2',
  '/assets/fonts/naskh-bold.woff2',
  '/assets/fonts/kufi-regular.woff2',
  '/assets/fonts/kufi-bold.woff2',
  '/assets/fonts/punct.woff2',
  '/assets/favicon.svg',
  '/assets/icons/icon-192.png',
  '/manifest.webmanifest',
  '/offline.html',
];

// التابات اللي بتتحدّث في الخلفية بعد التفعيل. تثبيتها نفسها بتحصل من
// offline-manifest.json (بيضم الخمسة)، بس من غير التحديث ده الصفحة المخزّنة
// بتفضل نسخة يوم التثبيت لحد ما المستخدم يفتحها بنفسه — و/updates/ بتتغير كل شوية.
const REVALIDATE_PAGES = ['/novels/', '/home/', '/favorites/', '/downloads/', '/updates/'];

// آخر وقت عرفنا فيه إن الشبكة مابتوصّلش (فشل أو سكوت). بيقلّل السقف مؤقتًا.
let networkDownUntil = 0;
function netDown() { return Date.now() < networkDownUntil; }
function netFailed() { networkDownUntil = Date.now() + NET_BACKOFF_MS; }
function netHealthy() { networkDownUntil = 0; }
function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
function deadline(ms, value) { return sleep(ms).then(function () { return value; }); }

// صفحات عامة آمنة بس (مكتبة/تحديثات/رواية/فصول/إعدادات) — مفيش أي رد API ولا صفحة حساب خاصة
function safePage(pathname) {
  const path = String(pathname || '');
  if (!path.startsWith('/')) return false;
  if (path === '/login' || path.startsWith('/login?')) return false;
  if (path.startsWith('/admin') || path.startsWith('/api/') || path.startsWith('/auth/')) return false;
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

// الصفحات العامة (المكتبة والتحديثات وصفحات الروايات وقوايم الفصول) عشان
// التنقّل يشتغل من غير نت من أول تثبيت، مش بعد ما المستخدم يزورها مرة.
async function precacheManifestPages() {
  try {
    const res = await fetch(MANIFEST_URL, { cache: 'reload' });
    if (!res || !res.ok) return;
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
  } catch (e) { /* مفيش مانيفست: التنقّل هيشتغل بالكاش العادي */ }
}

// كاش الصفحات بيكبر مع كل فصل بيتزار. لو عدّى السقف بنمسحه ونحضّر صفحات
// المانيفست من جديد — الكاش مش مصدر محتوى (التنزيلات في IndexedDB)، فمسحه
// مش بيضيّع حاجة على المستخدم.
async function prunePageCache() {
  const cache = await caches.open(PAGES);
  const keys = await cache.keys();
  if (keys.length <= PAGE_CACHE_LIMIT) return 0;
  await caches.delete(PAGES);
  await precacheManifestPages();
  return keys.length;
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
    await precacheManifestPages();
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
      // بنسيب جيل الكاش الحالي بس. كل جيل تاني (حتى اللي بنفس CACHE_VERSION
      // وبصمة نشر قديمة) بيتمسح — من غير كده الكاشات القديمة بتتراكم وتاكل
      // من مساحة الجهاز، والتنزيلات ممكن تتشال معاها لما الـquota يخلص.
      const keep = [SHELL, PAGES];
      const keys = await caches.keys();
      await Promise.all(keys
        .filter(function (key) { return keep.indexOf(key) === -1; })
        .map(function (key) { return caches.delete(key); }));
    } catch (e) {}
    try { await prunePageCache(); } catch (e) {}
    try { await self.clients.claim(); } catch (e) {}
    // بعد التفعيل: حدّث نسخ التابات المخزّنة في الخلفية (مش شرط يفتحها المستخدم)
    try { await revalidatePrecached(); } catch (e) {}
  })());
});

/* ---------- IndexedDB: الفصول المنزّلة ---------- */

// اتصال واحد مفتوح للـSW كله. كل فصل بيتفتح بيفتح الاتصال من جديد كان
// بيضيف تأخير محسوس على جهاز بطيء.
let dbPromise = null;
function openDownloadDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise(function (resolve, reject) {
    let req;
    try { req = indexedDB.open('abdonovel-dl', 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = function () {
      try {
        const db = req.result;
        if (!db.objectStoreNames.contains('chapters')) db.createObjectStore('chapters', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      } catch (e) {}
    };
    req.onerror = function () { reject(req.error || new Error('idb')); };
    req.onblocked = function () { reject(new Error('blocked')); };
    req.onsuccess = function () { resolve(req.result); };
  });
  dbPromise.catch(function () { dbPromise = null; });
  return dbPromise;
}

// أقرب فصل منزّل للرواية دي: بيستخدمه صفحة «مفيش نت» عشان يودّي المستخدم لفصل بيقراه فعلًا
function nearestStoredChapter(slug, num) {
  return openDownloadDb().then(function (db) {
    return new Promise(function (resolve) {
      let settled = false;
      function done(value) { if (!settled) { settled = true; resolve(value); } }
      try {
        if (!db.objectStoreNames.contains('meta')) { done(null); return; }
        const tx = db.transaction('meta', 'readonly');
        const all = tx.objectStore('meta').getAll();
        all.onsuccess = function () {
          const rows = (all.result || []).filter(function (row) { return row && row.slug === slug; })
            .map(function (row) { return row.num; })
            .sort(function (a, b) { return a - b; });
          let before = null;
          let after = null;
          rows.forEach(function (value) {
            if (value < num && (before === null || value > before)) before = value;
            if (value > num && (after === null || value < after)) after = value;
          });
          done({ total: rows.length, before: before, after: after });
        };
        all.onerror = function () { done(null); };
      } catch (e) { done(null); }
    });
  }).catch(function () { return null; });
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
    + '__CSS_LINKS_ALL__'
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
    + actionButton('/novels/', 'المكتبة', true)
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
  return openDownloadDb().then(function (db) {
    return new Promise(function (resolve) {
      let settled = false;
      function done(value) { if (!settled) { settled = true; resolve(value); } }
      try {
        if (!db.objectStoreNames.contains('chapters')) { done(null); return; }
        const tx = db.transaction('chapters', 'readonly');
        const get = tx.objectStore('chapters').get(key);
        get.onsuccess = function () {
          const record = get.result;
          if (!record || !record.html) { done(null); return; }
          done(new Response(record.html, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Abdonovel-Offline': '1' }
          }));
        };
        get.onerror = function () { done(null); };
      } catch (e) { done(null); }
    });
  }).catch(function () { return null; });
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

// الطلب اللي بدأ في السباق بيكمّل في الخلفية: لو وصل، بيتخزّن للفتحة الجاية
// والشبكة بتترجّع «شغالة» تاني. الصفحة الحالية مش بتستناه.
function refreshLater(event, pending, request) {
  try {
    event.waitUntil((async function () {
      const late = await Promise.race([pending, deadline(NAV_LATE_MS, null)]);
      if (!late || !late.res) return;
      const res = late.res;
      if (!res.ok || res.redirected || res.type === 'opaqueredirect') return;
      netHealthy();
      await storeNav(request, res);
    })().catch(function () {}));
  } catch (e) { /* مفيش waitUntil: مش مشكلة */ }
}

// جسم الرد ممكن يتعلّق بعد الهيدرز أو في نص الصفحة. بنستنى الجسم كله بسقف،
// ولو عدّى السقف ومعانا نسخة مخزّنة بنرد بيها. من غير نسخة بنستنى الجسم
// يخلّص (مفيش بديل أحسن)، فمفيش سلوك أسوأ من قبل.
async function guardBody(res, getFallback) {
  if (!res || !res.body || typeof res.arrayBuffer !== 'function') return res;
  const bodyP = res.arrayBuffer();
  const first = await Promise.race([bodyP.then(function (buf) { return { buf: buf }; }, function () { return { failed: true }; }),
    deadline(BODY_STALL_MS, { stall: true })]);
  if (first && first.buf) {
    return new Response(first.buf, { status: res.status, statusText: res.statusText, headers: res.headers });
  }
  if (first && first.stall) {
    let fallback = null;
    try { fallback = await getFallback(); } catch (e) { fallback = null; }
    if (fallback) {
      try { const p = res.body && res.body.cancel(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
      return fallback;
    }
    const late = await bodyP.catch(function () { return null; });
    if (late) return new Response(late, { status: res.status, statusText: res.statusText, headers: res.headers });
  }
  return res;
}

async function handleNavigation(event, request, url) {
  // الجذر / بيحوّل لـ/home/ على الحافة، والتحويل ده جوه تنقّل الـSW كان بيرجّع ERR_FAILED.
  // بنطلب /home/ على طول بدل ما نعدّي على التحويل.
  const rootOffline = !!(self.navigator && self.navigator.onLine === false);
  if (url.pathname === '/' && !rootOffline) {
    return fetch(new URL('/home/', url).toString(), { credentials: 'same-origin', redirect: 'follow' });
  }
  const hardOffline = !!(self.navigator && self.navigator.onLine === false);
  const chapterKey = chapterKeyFromPath(url.pathname);
  // المصادر المحلية بتبدأ في التوازي: كاش الصفحات + الفصل المنزّل
  const cachedP = matchCachedPage(request);
  const storedP = chapterKey ? storedChapter(url.pathname) : Promise.resolve(null);

  // أوفلاين معروف: مفيش أي طلب شبكة خالص
  if (hardOffline) {
    const stored = await storedP;
    if (stored) return stored;
    const cached = await cachedP;
    if (cached) return cached;
    return offlinePageFor(url.pathname);
  }

  // سقف أقصر لما نعرف إن الشبكة كانت ساقطة — عشان التطبيق ما يدفعش التمن في كل صفحة
  const budget = netDown() ? NET_BACKOFF_DEADLINE_MS : NAV_DEADLINE_MS;
  const pending = fetch(request).then(function (res) { return { res: res }; }, function () { return { failed: true }; });
  const first = await Promise.race([pending, deadline(budget, { timeout: true })]);

  if (first && first.res) {
    const res = first.res;
    if (res.type === 'opaqueredirect' || res.redirected) {
      const followed = await followRedirect(request);
      if (followed) {
        if (!followed.login && followed.response.ok && !followed.response.redirected) await storeNav(request, followed.response);
        return followed.response;
      }
      return res;
    }
    if (res.ok) {
      // النسخة بتتخزّن في الخلفية: الصفحة مش بتستنى كتابة الكاش تخلص
      try { event.waitUntil(putPage(request.url, res.clone())); } catch (e) {}
    }
    netHealthy();
    return await guardBody(res, async function () { return await cachedP; });
  }

  if (first && (first.failed || first.timeout)) netFailed();

  // مفيش شبكة (فشل/سكوت): المحلي فورًا، والشبكة تكمّل في الخلفية
  const stored = await storedP;
  if (stored) { refreshLater(event, pending, request); return stored; }
  const cached = await cachedP;
  if (cached) { refreshLater(event, pending, request); return cached; }

  // مفيش أي نسخة محلية: نستنى نفس الطلب اللي بدأ (مش طلب جديد) بسقف إضافي
  if (first && first.timeout) {
    const late = await Promise.race([pending, deadline(NAV_LATE_MS, null)]);
    if (late && late.res) {
      const res = late.res;
      if (res.ok && !res.redirected) await storeNav(request, res);
      netHealthy();
      return res;
    }
  }

  // مسار فصل: صفحة الفصل نفسها برسالة واضحة (مش صفحة الخطأ العامة)
  if (chapterKey) return await offlinePageFor(url.pathname);
  const fallback = await caches.match(abs('/offline.html'), { ignoreSearch: true });
  if (fallback) return fallback;
  return await offlinePageFor(url.pathname);
}

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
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

  // صفحة الدخول: مابنخزّنهاش، بس التنقّل ليها برضه بسقف — عشان ما تعلّقش على شبكة ميتة
  if (url.pathname === '/login' && req.mode === 'navigate') {
    event.respondWith((async function () {
      const pending = fetch(req).then(function (res) { return { res: res }; }, function () { return { failed: true }; });
      const first = await Promise.race([pending, deadline(NAV_DEADLINE_MS, { timeout: true })]);
      if (first && first.res) return first.res;
      return htmlPage('مفيش إنترنت — FoxNovel',
        '<header class="page-head"><h1>مفيش إنترنت دلوقتي</h1>'
        + '<p class="page-note">تسجيل الدخول محتاج اتصال. جرّب تاني لما النت يرجع.</p></header>'
        + '<div class="actions">' + actionButton('/', 'الرجوع للموقع', true) + '</div>');
    })());
    return;
  }
  if (url.pathname === '/login') return;

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigation(event, req, url));
    return;
  }

  // الملفات الثابتة: كاش أولًا. لكن لو الطلب جاي بـ?v=<بصمة النشر> فالكاش بيتطابق
  // بالرابط كامل — عشان نشر جديد برقم بصمة جديد يبقى طلب جديد وياخد الملف الجديد
  // من الشبكة. من غير كده الـignoreSearch كان بيرجّع نسخة قديمة للأبد حتى بعد النشر.
  event.respondWith((async function () {
    // طلب بيقول صريح «مش عايز كاش» (زي مقارنة نسخة الفصل المنزّل بالجديد):
    // لازم يروح للشبكة، مش يتقاله نسخة الكاش. من غير السطر ده الفصل المنزّل
    // كان بيتقارن بنسخة الكاش نفسها، فالتصحيحات عمرها ما بتوصل.
    const wantsFresh = req.cache === 'no-store' || req.cache === 'reload';
    const versioned = url.searchParams.has('v');
    if (!wantsFresh) {
      let cached = await caches.match(req, { ignoreSearch: !versioned });
      if (cached) return cached;
      // طلب بـ?v=<بصمة نشر>: لو مش موجود بالرابط الكامل، نرضى بأي نسخة مخزّنة من نفس
      // المسار. من غير السطر ده، صفحة اتخزّنت ببصمة قديمة (أو فصل منزّل) بتطلب ملفات
      // ?v=قديم مش في الكاش، فبترجع 504 أوفلاين والصفحة بتطلع من غير تنسيق وأزرار مكسورة.
      if (versioned) {
        cached = await caches.match(req, { ignoreSearch: true });
        if (cached) return cached;
      }
    }
    try {
      // سقف على أي ملف مش مخزّن: ملف واحد معلّق مايقدرش يعلّق الصفحة كلها
      const res = await Promise.race([fetch(req), deadline(6000, null)]);
      if (!res) {
        const late = await caches.match(req, { ignoreSearch: true });
        if (late) return late;
        return new Response('', { status: 504, statusText: 'Offline' });
      }
      if (res.ok && !wantsFresh && (url.pathname.indexOf('/assets/') === 0 || url.pathname.indexOf('/covers/') === 0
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
