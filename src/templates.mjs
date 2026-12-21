// قوالب HTML: كل الصفحات بتتكتب من هنا. أي نص في الواجهة بيتكتب في الملف ده.
// المسارات كلها من جذر الموقع (بتبدأ بـ /) عشان الصفحات على أعماق مختلفة.

import { esc, formatDate, dayLabel, relativeDay, chapterLabelOf, chapterDisplay, chapterTitle, chapterCount, wordCount, numComma, isolateBrackets, renderInline, smartQuotes, makeQuoteState } from './format.mjs';
import { cssFilesFor } from './css-files.mjs';

// لوحة حالة جوه الفصل: بلوك واحد بسطور مضغوطة، كل سطر span مش فقرة.
function statusPanel(lines) {
  const rows = lines.map((line) => {
    const m = /^([^:：]{1,28})[:：]\s*(.+)$/.exec(line);
    if (!m) return `<span class="statpanel__v statpanel__v--full">${renderInline(line)}</span>`;
    return `<span class="statpanel__k">${renderInline(m[1])}</span><span class="statpanel__v">${renderInline(m[2])}</span>`;
  });
  return `<aside class="statpanel">\n      ${rows.join('\n      ')}\n    </aside>`;
}

// (قبل النشر) أصل الموقع — لازم في canonical وبيانات OG (لازم يطابق الدومين المنشور)
// الموقع عام دلوقتي: بيظهر في جوجل. الإغلاق: SEO_OPEN=0 node build.mjs
const SEO_OPEN = process.env.SEO_OPEN !== '0';

// (قبل النشر) أصل الموقع — لازم في canonical وبيانات OG (لازم يطابق الدومين المنشور)
export const SITE_ORIGIN = 'https://abdonovel.pages.dev';

const ICONS = {
  moon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H2.9a2 2 0 1 1 0-4H3a1.7 1.7 0 0 0 1.3-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.1V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 11h.1a2 2 0 1 1 0 4H21Z"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15"/><path d="m13 5 7 7-7 7"/></svg>',
  share: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11"/><path d="M8 6.5 12 3l4 3.5"/><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  comment: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.6a7.4 7.4 0 0 1-10.9 6.6L4 19.6l1.4-4.5A7.4 7.4 0 1 1 20 11.6Z"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  home: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20h-5.5v-5h-5v5H4z"/></svg>',
  updates: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 7.4V12l3.1 1.9"/></svg>',
  caret: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4.5L6 21z"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4.5L6 21z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 5.5V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h.5"/></svg>',
  scroll: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v13"/><path d="m7 12 5 5 5-5"/><path d="M5 21h14"/></svg>',
  eraser: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 15 6-6 7 7-3 3H8z"/><path d="M13 6l5 5"/><path d="M4 21h16"/></svg>',
  sort: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 20V6M8 6 5 9M8 6l3 3"/><path d="M16 4v14M16 18l-3-3M16 18l3-3"/></svg>',
  book: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2.5 2.5 0 0 1 2 1v14a2 2 0 0 0-1.6-.8H4z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2.5 2.5 0 0 0-2 1v14a2 2 0 0 1 1.6-.8H20z"/></svg>',
  download: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10"/><path d="m8 10 4 4 4-4"/><path d="M5 19h14"/></svg>',
};

// فهرس البحث: بيتحط في كل صفحة كـ JSON (مفيش أي طلب شبكة، والـ CSP مقفول على self)
function searchIndex(novels) {
  const rows = novels.map((novel) => ({
    t: novel.title,
    o: novel.originalTitle || '',
    a: novel.author || '',
    h: novel.href,
    g: (novel.tags || []).join(' '),
    c: novel.chapters.length,
    u: novel.updated || '',
    s: novel.status || '',
    k: novel.coverTheme ? `cover--${novel.coverTheme}` : '',
    v: novel.cover || '',
  }));
  return `<script type="application/json" id="search-index">${JSON.stringify(rows).replace(/</g, '\\u003c')}</script>`;
}

function searchOverlay(siteName) {
  // مكوّنين منفصلين: دراور القايمة، وصفحة بحث لوحدها (شريط في التلت العلوي ومفيش أي حاجة حواليه)
  const drawer = `<div class="drawer-backdrop" id="drawer-backdrop" data-drawer-close hidden></div>
<div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="قايمة الموقع" hidden>
  <div class="drawer__top">
    <a class="drawer__brand" href="/home/"><img class="drawer__mark" src="/assets/favicon.svg" alt="" width="30" height="30" decoding="async"><span class="drawer__name">Fox${WM_SEP}Novel</span></a>
    <button class="icon-btn drawer__close" type="button" data-drawer-close aria-label="إغلاق القائمة">${ICONS.close}</button>
  </div>
  <div class="drawer__user">
    <span class="drawer__usericon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c0-3.4 3.1-5.5 7-5.5s7 2.1 7 5.5"/></svg></span>
    <span class="drawer__username" data-drawer-name>…</span>
  </div>
  <nav class="drawer__nav" aria-label="أقسام الموقع">
    <a class="drawer__link" href="/novels/">${ICONS.home}<span>الروايات</span></a>
    <a class="drawer__link" href="/downloads/">${ICONS.download}<span>التنزيلات</span></a>
    <a class="drawer__link" href="/favorites/">${ICONS.bookmark}<span>المفضلة</span></a>
    <a class="drawer__link" href="/updates/">${ICONS.updates}<span>التحديثات</span></a>
    <a class="drawer__link" href="/settings/">${ICONS.gear}<span>الإعدادات</span></a>
    <button class="drawer__link drawer__searchbtn" type="button" data-search-open aria-controls="search" aria-expanded="false">${ICONS.search}<span>بحث</span></button>
  </nav>
</div>`;
  const search = `<div class="drawer-backdrop" id="search-backdrop" data-search-close hidden></div>
<div class="drawer searchdrawer" id="search" role="dialog" aria-modal="true" aria-label="بحث في المكتبة" hidden>
  <img class="searchdrawer__logo" src="/assets/favicon.svg" alt="${esc(siteName || 'FoxNovel')}" width="200" height="200" decoding="async">
  <div class="search__field">
    <input class="search__input" id="search-input" type="search" placeholder="ابحث باسم الرواية أو المؤلف" aria-label="بحث" autocomplete="off" spellcheck="false">
    <button class="search__clear" type="button" id="search-clear" aria-label="امسح النص" hidden>${ICONS.close}</button>
  </div>
  <div class="search__body" id="search-results"></div>
  <div class="empty" id="search-empty" hidden>
    <p class="empty__title">مفيش نتيجة لـ«<span data-empty-query></span>»</p>
  </div>
</div>`;
  return drawer + search;
}

// بصمة الكوميت اللي اتبنى منها الموقع، بتتحط في كل صفحة كـdata-commit.
// build.mjs بيظبطها مرة واحدة قبل البناء؛ لو اتبنت نسخة من غير git بتفضل فاضية والسمة مش بتظهر.

let BUILD_COMMIT = '';
export function setBuildCommit(value) {
  BUILD_COMMIT = String(value || '').trim();
}

function shell({ title, description, bodyClass, bodyAttrs, main, scripts = [], stamp, novels = [], siteName = '', url = '', image = '', imageW = 1200, imageH = 630, ogType = 'website' }) {
  // كل صفحة لازم يبقى ليها صورة مشاركة: الافتراضية لو الصفحة ملهاش غلاف
  const ogImage = image || '/assets/og/default.png';
  // اسم الموقع في المشاركة ثابت وبمسافة عادية (شعار الواجهة فيه فاصل خفي)
  const ogSiteName = 'Fox Novel';
  return `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content">
<meta name="robots" content="${SEO_OPEN ? 'index, follow, max-image-preview:large' : 'noindex, nofollow, noarchive, nosnippet, noimageindex'}">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${url ? `<link rel="canonical" href="${SITE_ORIGIN}${url}">` : ''}
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(ogSiteName)}">
<meta property="og:locale" content="ar_EG">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${url ? `<meta property="og:url" content="${SITE_ORIGIN}${url}">` : ''}
${ogImage ? `<meta property="og:image" content="${SITE_ORIGIN}${ogImage}">
<meta property="og:image:width" content="${imageW}">
<meta property="og:image:height" content="${imageH}">
<meta property="og:image:alt" content="${esc(ogSiteName)}">` : ''}
<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">
<meta name="theme-color" content="#f7f1e6">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="icon" type="image/png" sizes="32x32" href="/assets/icons/favicon-32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/assets/icons/favicon-16.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" sizes="180x180" href="/assets/icons/apple-touch-icon.png">
<meta name="application-name" content="FoxNovel">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="FoxNovel">
${cssFilesFor(bodyClass).map((f) => `<link rel="stylesheet" href="/assets/css/${f}.css?v=${stamp}">`).join('\n')}
<link rel="preload" href="/assets/fonts/naskh-regular.woff2" as="font" type="font/woff2" crossorigin>
<script src="/assets/js/theme-init.js?v=${stamp}"></script>
</head>
<body class="${bodyClass}" data-stamp="${stamp}"${BUILD_COMMIT ? ` data-commit="${esc(BUILD_COMMIT)}"` : ''}${bodyAttrs ? ' ' + bodyAttrs : ''}>
${main}
${searchOverlay(siteName)}
${searchIndex(novels)}
<script src="/assets/js/sw-reg.js?v=${stamp}" defer></script>
<script src="/assets/js/account.js?v=${stamp}" defer></script>
<script src="/assets/js/prefs.js?v=${stamp}" defer></script>
<script src="/assets/js/drawer.js?v=${stamp}" defer></script>
<script src="/assets/js/no-menu.js?v=${stamp}" defer></script>
<script src="/assets/js/nav.js?v=${stamp}" defer></script>
${scripts.map((src) => `<script src="/assets/js/${src}?v=${stamp}" defer></script>`).join('\n')}
</body>
</html>
`;
}


const WM_SEP = '<i class="wm-sep" aria-hidden="true"></i>';

function themeButton() {
  return `<button class="icon-btn theme-toggle" type="button" data-theme-toggle aria-label="الوضع الليلي">
  <span class="theme-toggle__moon">${ICONS.moon}</span>
  <span class="theme-toggle__sun">${ICONS.sun}</span>
</button>`;
}

function siteHead({ site, active: _active, burger: _burger = false, headSearch: _headSearch = false }) {
  // التلات خطوط (الدراور) + أيقونة البحث على جنب، واللوجو والوردمارك في نص الهيدر بالظبط
  return `<header class="site-head">
  <button class="head-menu" type="button" data-search-open aria-controls="search" aria-expanded="false" aria-label="بحث">${ICONS.search}</button>
  <a class="brand__logo-link" href="/home/" aria-label="${esc(site)}"><img class="brand__logo" src="/assets/favicon.svg" alt="" width="64" height="64" decoding="async"></a>
  <a class="brand__name-link" href="/home/"><span class="brand__name">Fox${WM_SEP}Novel</span></a>
  <div class="site-head__end">
    <span class="account" id="account" hidden></span>
    ${themeButton()}
  </div>
</header>`;
}

// شريط سفلي للموبايل بس: التنقّل في متناول الإيد، والبحث على بعد ضغطة
function bottomNav({ active }) {
  const item = (href, label, icon, key, isButton = false) => {
    const current = key === active ? ' aria-current="page"' : '';
    return isButton
      ? `<button type="button" class="bottom-nav__item" data-search-open data-nav-search aria-controls="search" aria-expanded="false">${icon}<span>${label}</span></button>`
      : `<a class="bottom-nav__item" href="${href}"${current}>${icon}<span>${label}</span></a>`;
  };
  // خمس تابات: الرئيسية في النص بالظبط، والروايات بأيقونة كتاب
  return `<nav class="bottom-nav" aria-label="تنقل سريع">
  ${item('/novels/', 'الروايات', ICONS.book, 'library')}
  ${item('/downloads/', 'التنزيلات', ICONS.download, 'downloads')}
  ${item('/home/', 'الرئيسية', ICONS.home, 'home')}
  ${item('/favorites/', 'المفضلة', ICONS.bookmark, 'favorites')}
  ${item('/updates/', 'التحديثات', ICONS.updates, 'updates')}
</nav>`;
}

// شارة الغلاف المصغّر: حرفين من اسم الرواية بعد «ال» عشان كل رواية تبقى مميزة
// حرف واحد للغلاف الكبير (جوّه دايرة)، وحرفين للأفاتار المصغّر
function monoLetter(title) {
  const clean = String(title || '؟').trim().replace(/^ال/, '');
  const letters = Array.from(clean).filter((ch) => /[\u0621-\u064A]/.test(ch));
  return letters[0] || '؟';
}

// (جولة 4) الأفاتار: حرف واحد في كل مكان بعد شيل «ال»
function badgeInitial(title) {
  return monoLetter(title);
}

// الغلاف بيقبل صورة فنية (novel.cover) بنسبة 2:3، والحرف المونوجرام بيبقى fallback
// لو مفيش صورة. العنوان العربي بيفضل نص HTML فوق الصورة، مش جزء منها.
function coverSrc(cover, small) {
  if (!cover) return '';
  return small ? cover.replace(/^\/covers\//, '/covers/thumbs/') : cover;
}

// <picture>: AVIF ثم WebP ثم JPG — المتصفح بينزل صيغة واحدة بس، والأقدم بياخد JPG
function coverPicture({ src, loading }) {
  const avif = src.replace(/\.jpe?g$/i, '.avif');
  const webp = src.replace(/\.jpe?g$/i, '.webp');
  const sources = /\.jpe?g$/i.test(src)
    ? `<source type="image/avif" srcset="${esc(avif)}"><source type="image/webp" srcset="${esc(webp)}">`
    : '';
  return `<picture>${sources}<img class="cover__img" src="${esc(src)}" alt="" width="212" height="318" ${loading}></picture>`;
}

function coverMarkup({ novel, thumb = false, card = false, mini = false, eager = false }) {
  const theme = novel.coverTheme ? ` cover--${novel.coverTheme}` : '';
  const variant = card ? ' cover--card' : (thumb ? ' cover--thumb' : '');
  const small = card || mini;
  // (قبل النشر) أغلفة فوق الطية بتحمّل eager عشان متتأخرش كـLCP، والباقي lazy
  const loading = eager
    ? 'loading="eager" fetchpriority="high" decoding="async"'
    : 'loading="lazy" decoding="async"';
  const image = novel.cover
    ? coverPicture({ src: coverSrc(novel.cover, small), loading })
    : '';
  const imageClass = novel.cover ? ' cover--image' : '';
  if (card) {
    return `<div class="cover${theme} cover--card${imageClass}" role="img" aria-label="غلاف رواية ${esc(novel.title)}">
      ${image}
      <span class="cover__frame" aria-hidden="true"></span>
      ${novel.cover ? '' : `<span class="cover__mono" aria-hidden="true">${esc(monoLetter(novel.coverTitle || novel.title))}</span>`}
      <span class="cover__title${novel.title.length > 16 ? ' cover__title--long' : ''}">${esc(novel.title)}</span>
    </div>`;
  }
  if (mini) {
    if (novel.cover) {
      return `<span class="mini-badge mini-badge--image${theme}" aria-hidden="true"><img class="mini-badge__img" src="${esc(coverSrc(novel.cover, true))}" alt="" width="212" height="318" ${loading}></span>`;
    }
    const initial = badgeInitial(novel.coverTitle || novel.title);
    return `<span class="mini-badge${theme}" aria-hidden="true"><b>${esc(initial)}</b></span>`;
  }
  return `<div class="cover${theme}${variant}${imageClass}${mini ? ' cover--mini' : ''}" role="img" aria-label="غلاف رواية ${esc(novel.title)}">
      ${image}
      <span class="cover__spine" aria-hidden="true"></span>
      <span class="cover__frame" aria-hidden="true"></span>
      <div class="cover__inner">
        <span class="cover__kicker">${esc(novel.kicker)}</span>
        <span class="cover__title${novel.title.length > 16 ? ' cover__title--long' : ''}">${esc(novel.title)}</span>
        <span class="cover__orn" aria-hidden="true"><i></i></span>
        <span class="cover__tagline">${esc(novel.tagline)}</span>
      </div>
      <span class="cover__mark" aria-hidden="true">FoxNovel</span>
    </div>`;
}

// كارت المكتبة: غلاف + عنوان + سطر واحد. الوصف مش هنا عشان الشبكة تفضل مضغوطة
// النبذة فيها فواصل سطور ورسايل نظام بين أقواس مربعة (زي [خطأ!]) —
// بتتقري زي ما هي في الرواية: فقرة فقرة، ورسايل النظام بشكل مختلف.
const SYS_LINE = /^\s*(\[[^\]]*\]\s*)+$/;
// أسطر المنظور: قوس واحد فيه «منظور …» وبس
const POV_LINE = /^\s*\[منظور[^\]]*\]\s*$/;

function proseMarkup(text, { collapse = false, sysbox = true } = {}) {
  const blocks = String(text || '')
    .split(/\n{2,}/)
    .map((block) => block.replace(/\s+$/, ''))
    .filter((block) => block.trim());
  const items = blocks.map((block) => {
    const lines = block.split('\n');
    // سطر قايمة بيبدأ بـ«>» (زي نص الوصف الأصلي): بنشيل العلامة ونعرضه كسطر قايمة
    if (lines.every((line) => /^\s*>/.test(line))) {
      return {
        isSys: false,
        isList: true,
        html: lines.map((line) => `<li>${esc(line.replace(/^\s*>\s?/, ''))}</li>`).join(''),
      };
    }
    // سطر منظور ([منظور فلان]) مش رسالة نظام: بياخد كلاس خاص بيه عشان يبان أهدى
    const isPov = lines.every((line) => POV_LINE.test(line));
    const isSys = !isPov && lines.every((line) => SYS_LINE.test(line));
    const body = lines.map((line) => esc(line)).join('<br>');
    const cls = isPov ? 'prose__pov' : (isSys ? 'prose__sys' : 'prose__text');
    return { isSys, isList: false, html: `<p class="${cls}">${body}</p>` };
  });

  // رسايل النظام في أول النبذة بتتطوى في بلوك واحد
  let out = [];
  let sysRun = [];
  let listRun = [];
  const flushSys = () => {
    if (!sysRun.length) return;
    out.push(`<details class="prose__sysbox"><summary>عرض رسائل النظام (${sysRun.length})</summary>${sysRun.join('')}</details>`);
    sysRun = [];
  };
  const flushList = () => {
    if (!listRun.length) return;
    out.push(`<ul class="prose__list">${listRun.join('')}</ul>`);
    listRun = [];
  };
  for (const item of items) {
    if (item.isSys) {
      flushList();
      if (sysbox) sysRun.push(item.html);
      else out.push(item.html);
      continue;
    }
    if (item.isList) { flushSys(); listRun.push(item.html); continue; }
    flushSys();
    flushList();
    out.push(item.html);
  }
  flushSys();
  flushList();

  const isText = (b) => b.startsWith('<p class="prose__text"');
  const texts = out.filter(isText);
  if (!collapse) return out.join('\n        ');
  if (texts.length <= 2) {
    // فقرة واحدة طويلة: التقريب بالطول مش بعدد الفقرات
    return out.join('\n        ');
  }
  // بلوك رسايل النظام بيفضل ظاهر، والتقريب على فقرات النبذة بس
  const shownText = new Set(texts.slice(0, 2));
  const head = out.filter((b) => !isText(b) || shownText.has(b)).join('\n        ');
  const rest = texts.slice(2).join('\n        ');
  return `${head}\n        <div class="prose__more" hidden>${rest}</div>\n        <button class="prose__toggle" type="button" data-more aria-expanded="false">المزيد</button>`;
}

// على الكارت: سطرين بس، ومن غير رسايل النظام اللي في أول النبذة
function _cardExcerpt(novel) {
  return String(novel.excerpt || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !SYS_LINE.test(line))
    .join(' ')
    .trim();
}

// زر الحفظ في المفضلة — بيشتغل محليًا على الجهاز (localStorage)، مفيش حسابات
function favoriteButton({ novel }) {
  return `<button class="fav-btn" type="button" data-fav="${esc(novel.slug)}" aria-pressed="false" aria-label="حفظ «${esc(novel.title)}» في المفضلة" title="حفظ في المفضلة">${ICONS.bookmark}<span class="fav-btn__text">حفظ</span></button>`;
}

// نقطة حالة الرواية: اللون بيتبع كلمة الحالة نفسها (مكتملة = أحمر، مستمرة = أزرق)
// الكلمة بتيجي من novel.status في data/novels.json — مفيش حقل جديد.
function statusBadge(status, { dir = false } = {}) {
  if (!status) return '';
  const kind = status === 'مكتملة' ? 'complete' : (status === 'مستمرة' ? 'ongoing' : '');
  const attrs = `${kind ? ` class="status-dot status-dot--${kind}"` : ''}${dir ? ' dir="auto"' : ''}`;
  const label = kind ? '<span class="sr-only">حالة الرواية: </span>' : '';
  return `<span${attrs}>${label}${esc(status)}</span>`;
}

// عدّاد الترجمة: كام فصل عندنا مقابل إجمالي فصول المصدر.
// الرقم بيتحدّث مع كل فحص دوري للمصدر (sourceChapters في data/novels.json).
function translatedCounter(novel) {
  if (!novel.sourceChapters) return '';
  const _n = novel.chapters.length;
  const _src = Math.max(novel.sourceChapters || 0, _n);
  return `المترجم: ${_n} من ${_src}`;
}

function novelCard({ novel, eager = false }) {
  // العدّاد جزء من معلومة عدد الفصول نفسها (وحدة واحدة) مش سطر مستقل
  const countText = chapterCount(novel.chapters.length);
  const countUnit = countText;
  const meta = [`<span dir="auto">${esc(countUnit)}</span>`];
  if (novel.status) meta.push(statusBadge(novel.status));
  // الفاصل «|» مش مسافة: فيه وسوم من كلمتين (نهاية العالم / خارق للطبيعة) وكانت بتتقسم غلط
  const tags = (novel.tags || []).join('|');
  return `<li class="novel-grid__item" data-tags="${esc(tags)}" data-status="${esc(novel.status || '')}" data-updated="${esc(novel.updated || '')}" data-chapters="${novel.chapters.length}" data-title="${esc(novel.title)}">
      <a class="novel-card" href="${novel.href}">
        <span class="novel-card__cover">${coverMarkup({ novel, card: true, eager })}</span>
        <span class="novel-card__title" title="${esc(novel.title)}">${esc(novel.title)}</span>
        <span class="novel-card__meta">${meta.join('<span class="novel-card__dot" aria-hidden="true">·</span>')}</span>
      </a>
      ${favoriteButton({ novel })}
    </li>`;
}

function resumeCard({ scope }) {
  return `<section class="resume" id="resume" data-resume${scope ? ` data-novel="${esc(scope)}"` : ''} hidden>
  <div class="resume__text">
    <span class="resume__label">آخر ما وقفت عنده</span>
    <span class="resume__value" id="resume-value"></span>
  </div>
  <div class="resume__bar" aria-hidden="true"><span id="resume-bar"></span></div>
  <a class="btn btn--primary btn--sm" id="resume-link" href="#">كمّل</a>
</section>`;
}

function chapterRow(chapter, slug = '') {
  // عدّاد التعليقات: بيبدأ مخفي، والـJS بيملاه بعد ما يجيب الأرقام (ومش بيظهر لو صفر)
  const counter = slug
    ? `<span class="chapter-row__comments" data-comment-count="${esc(slug)}:${chapter.number}" hidden></span>`
    : '';
  return `<li class="chapter-item">
      <a class="chapter-row" href="${chapter.href}" data-num="${chapterDisplay(chapter)}" data-id="${chapter.number}">
        <span class="chapter-row__num">${chapterDisplay(chapter)}</span>
        <span class="chapter-row__main">
          <span class="chapter-row__title">${esc(chapterTitle(chapter))}</span>
          ${counter}
          <span class="chapter-act" data-chapter-act="${chapter.number}"></span>
        </span>
        <span class="chapter-row__arrow" aria-hidden="true">${ICONS.arrow}</span>
      </a>
    </li>`;
}

// التنزيل للقراءة أوفلاين — الأرقام المخزّنة هي اللي في مسار الفصل، فالتنزيل بيمشي عليها
function downloadBlock({ novel }) {
  // الأرقام المعروضة متسلسلة (1..N)، والتنزيل بيمشي على رقم الفصل الحقيقي — البطاقة بتحمل الخريطة
  const nums = novel.chapters.map((chapter) => chapter.number).join(',');
  const pairs = novel.chapters.map((chapter) => `${chapterDisplay(chapter)}:${chapter.number}`).join(',');
  const first = novel.chapters.length ? chapterDisplay(novel.chapters[0]) : 1;
  const last = novel.chapters.length ? chapterDisplay(novel.chapters[novel.chapters.length - 1]) : 1;
  return `<section class="dl" data-dl-block data-slug="${esc(novel.slug)}" data-total="${novel.chapters.length}" data-nums="${nums}" data-pairs="${pairs}">
    <button class="btn btn--ghost btn--sm dl__toggle" type="button" data-dl-toggle aria-expanded="false" aria-controls="dl-panel-${esc(novel.slug)}">التنزيل</button>
    <div class="dl__panel" id="dl-panel-${esc(novel.slug)}" data-dl-panel hidden>
    <div class="dl__row dl__row--all">
      <button class="btn btn--primary btn--sm dl__all" type="button" data-dl-all>تنزيل الكل</button>
      <span class="dl__state" data-dl-allstate hidden>كله منزّل</span>
    </div>
    <div class="dl__row">
      <span class="dl__lab">تنزيل من</span>
      <input class="dl__num" type="number" inputmode="numeric" pattern="[0-9]*" min="${first}" max="${last}" value="${first}" data-dl-from aria-label="من الفصل">
      <span class="dl__lab">إلى</span>
      <input class="dl__num" type="number" inputmode="numeric" pattern="[0-9]*" min="${first}" max="${last}" value="${last}" data-dl-to aria-label="إلى الفصل">
      <button class="btn btn--ghost btn--sm dl__icon" type="button" data-dl-start aria-label="تنزيل الفصول المحددة">${ICONS.download}</button>
    </div>
    <div class="dl__row">
      <button class="btn btn--ghost btn--sm dl__update" type="button" data-dl-update>تحديث الكل</button>
      <button class="btn btn--ghost btn--sm dl__danger" type="button" data-dl-clear>مسح الكل</button>
    </div>
    <div class="dl__bar" data-dl-bar hidden><span class="dl__fill" data-dl-fill></span></div>
    <p class="dl__meta" data-dl-meta role="status" aria-live="polite"></p>
    </div>
  </section>`;
}

function metaLine({ novel, withCount = true, withCounter = true }) {
  const parts = [];
  if (withCount) {
    parts.push(novel.plannedChapters
      ? `${chapterCount(novel.chapters.length)} من ${novel.plannedChapters}`
      : chapterCount(novel.chapters.length));
  }
  parts.push(`آخر تحديث ${formatDate(novel.updated)}`, wordCount(novel.words));
  const spans = parts.map((part) => `<span dir="auto">${esc(part)}</span>`);
  const counter = withCounter ? translatedCounter(novel) : '';
  if (counter) spans.push(`<span dir="auto">${esc(counter)}</span>`);
  if (novel.status) spans.push(statusBadge(novel.status, { dir: true }));
  return `<p class="meta">${spans.join('')}</p>`;
}

// فلاتر الأنواع: بتتبني من تاجات الروايات نفسها، فمفيش قايمة يدوية بتقدم
function tagFilters(novels) {
  const counts = new Map();
  for (const novel of novels) {
    for (const tag of novel.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  if (counts.size === 0) return '';
  const tags = [...counts.keys()];
  // ترتيب مطلوب: «نظام» تيجي بعد «شيانشيا» مباشرة
  const pinnedAt = tags.indexOf('نظام');
  if (pinnedAt > -1) {
    tags.splice(pinnedAt, 1);
    const anchorAt = tags.indexOf('شيانشيا');
    tags.splice(anchorAt > -1 ? anchorAt + 1 : tags.length, 0, 'نظام');
  }
  return `<div class="genres">
    <h2 class="genres__title">الأنواع</h2>
    <div class="genres__rows" id="tag-filters" role="group" aria-label="فلترة بالنوع">
      ${chunkChips([`<button class="chip" type="button" data-tag="" aria-pressed="true">الكل</button>`,
        ...tags.map((tag) => `<button class="chip" type="button" data-tag="${esc(tag)}" aria-pressed="false">${esc(tag)}</button>`)])
        .map((line) => `<div class="chip-row chip-row--line">${line.join('')}</div>`).join('\n      ')}
    </div>
  </div>`;
}

// تقسيم شرائح الأنواع على سطور كاملة: أول سطر 4، وبعدها 3 في السطر،
// وآخر سطر ماينفعش يبقى شريحة واحدة (بتتدمج مع اللي قبلها)
function chunkChips(chips) {
  const rest = chips.slice();
  const lines = [rest.splice(0, 4)];
  while (rest.length) {
    const take = rest.length === 4 ? 4 : 3;
    lines.push(rest.splice(0, take));
  }
  if (lines.length > 1 && lines[lines.length - 1].length === 1) {
    const last = lines.pop();
    lines[lines.length - 1].push(...last);
  }
  return lines;
}

function _sortControl() {
  return `<div class="filter-group">
      <h2 class="genres__title">الترتيب</h2>
      <label class="sort">
        <select class="sort__select" id="sort" aria-label="ترتيب الروايات">
          <option value="updated">آخر تحديث</option>
          <option value="new">جديد</option>
          <option value="popular">شائع</option>
        </select>
      </label>
    </div>`;
}

function statusControl() {
  return `<div class="filter-group">
      <h2 class="genres__title">الحالة</h2>
      <div class="chip-row" id="status-filters" role="group" aria-label="فلترة بالحالة">
        <button class="chip" type="button" data-status="" aria-pressed="true">الكل</button>
        <button class="chip" type="button" data-status="مكتملة" aria-pressed="false">مكتملة</button>
        <button class="chip" type="button" data-status="مستمرة" aria-pressed="false">مستمرة</button>
      </div>
    </div>`;
}

// صفحة حالة الروايات: تقرير وقفة يُبنى من data/status.json (مصدره الموقع الحي + صفحة المصدر)
function fmt(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function statusPage({ site, tagline, report, stamp }) {
  const list = report.novels || [];
  const totalLive = list.reduce((sum, n) => sum + n.live.count, 0);
  const totalSource = list.reduce((sum, n) => sum + n.source.count, 0);
  const totalLeft = list.reduce((sum, n) => sum + n.remaining, 0);
  const doneCount = list.filter((n) => n.remaining === 0).length;
  const rows = list.map((n) => `<tr>
      <th scope="row"><a class="st__name" href="/novel/${esc(n.slug)}/">${esc(n.title)}</a><span class="st__state st__state--${n.state === 'مكتملة' ? 'done' : 'live'}">${esc(n.state)}</span></th>
      <td data-label="المنشور"><b>${fmt(n.live.count)}</b><span class="st__sub">${esc(n.live.ranges)}</span></td>
      <td data-label="آخر فصل"><span>${esc(n.live.last)}</span><span class="st__sub">${esc(n.live.date)}</span></td>
      <td data-label="عند المصدر"><b>${fmt(n.source.count)}</b><span class="st__sub">${esc(n.source.note)}</span></td>
      <td data-label="المتبقي"><b>${n.remaining ? fmt(n.remaining) : '0'}</b></td>
      <td data-label="المراحل"><span class="st__stages">${esc(n.stages)}</span></td>
      <td data-label="قرارات">${n.decisions.length ? n.decisions.map((d) => `<span class="st__dec">${esc(d)}</span>`).join('') : '<span class="st__none">مفيش</span>'}</td>
    </tr>`).join('\n    ');
  const main = `${siteHead({ site })}
<main class="wrap">
  <h1 class="st__title">حالة الروايات</h1>
  <p class="st__meta">فحص المصدر: ${esc(report.sourceCheckedLabel || '')}</p>
  <ul class="st__sum">
    <li><b>${fmt(totalLive)}</b><span>منشور</span></li>
    <li><b>${fmt(totalSource)}</b><span>عند المصدر</span></li>
    <li><b>${fmt(totalLeft)}</b><span>متبقي</span></li>
    <li><b>${doneCount}</b><span>خلصت ترجمتها</span></li>
  </ul>
  <table class="st__table">
    <thead>
      <tr><th scope="col">الرواية</th><th scope="col">المنشور</th><th scope="col">آخر فصل</th><th scope="col">عند المصدر</th><th scope="col">المتبقي</th><th scope="col">المراحل</th><th scope="col">قرارات</th></tr>
    </thead>
    <tbody>
    ${rows}
    </tbody>
  </table>
</main>
${bottomNav({ active: 'library' })}`;

  return shell({
    title: `${site} · حالة الروايات`,
    description: `${site}: حالة ترجمة الروايات وآخر فصل منشور وآخر فصل عند المصدر.`,
    bodyClass: 'page-status', main, scripts: [], stamp, novels: [],
    siteName: site, url: '/status/', image: '/assets/og/default.png',
  });
}

export function libraryPage({ site, tagline, novels, stamp }) {
  const list = novels.length
    ? `<ol class="novel-grid" id="novel-grid">
    ${novels.map((novel, index) => novelCard({ novel, eager: index < 1 })).join('\n    ')}
  </ol>`
    : '<div class="empty"><p>مفيش روايات هنا لسه.</p></div>';
  const main = `${siteHead({ site, active: 'library' })}
<main class="wrap">
  ${resumeCard({ scope: '' })}

  <p class="lib-status"><a href="/status/">حالة الترجمات</a></p>

  ${novels.length ? `<div class="toolbar">
    ${tagFilters(novels)}
    <div class="toolbar__row">
      ${statusControl()}
      <span class="toolbar__count" id="list-count" hidden></span>
    </div>
  </div>` : ''}

  ${list}
  <div class="empty" id="list-empty" hidden>
    <p class="empty__title">مفيش روايات في النوع ده</p>
  </div>
</main>
${bottomNav({ active: 'library' })}`;

  return shell({
    title: `${site} · ${tagline}`,
    description: `${site}: ${tagline}.`,
    bodyClass: 'page-library', main, scripts: ['site.js', 'ui-select.js'], stamp, novels,
    siteName: site, url: '/novels/', image: '/assets/og/default.png',
  });
}

// كل الفصول في قايمة واحدة مرتّبة بالأحدث، مجموعة باليوم
function latestChapters(novels) {
  const rows = [];
  for (const novel of novels) {
    for (const chapter of novel.chapters) {
      rows.push({ novel, chapter, date: chapter.date || novel.updated || '' });
    }
  }
  rows.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    // نفس اليوم: الأحدث نشرًا فعليًا الأول. publishedAt = وقت إضافة الفصل للريبو (ثانية دقيقة)،
    // والروايات اللي ليها نفس اللحظة بيتفصلوا برقم الفصل الأعلى. الترتيب ده بيتحسب من البيانات
    // كل بناء، فمفيش أي ترتيب ثابت في الإعدادات.
    const at = a.chapter.publishedAt || 0;
    const bt = b.chapter.publishedAt || 0;
    if (at !== bt) return bt - at;
    if (a.chapter.number !== b.chapter.number) return b.chapter.number - a.chapter.number;
    return a.novel.slug < b.novel.slug ? -1 : 1;
  });
  return rows;
}

// صفحة التحديثات بتعرض آخر UPDATES_LIMIT تحديث بس. القايمة الكاملة بتوصل لآلاف
// الصفوف (صفحة 2 ميجا و251 ألف بكسل)، وده كان بيخلّي السكرول والتنقل تقيلين جدًا.
const UPDATES_LIMIT = 300;
// عدد التحديثات اللي بتظهر لكل رواية في صفحة التحديثات
const PER_NOVEL_UPDATES = 3;

export function updatesPage({ site, novels, today, stamp }) {
  const all = latestChapters(novels);
  // آخر PER_NOVEL تحديث من كل رواية بس — مش آخر التحديثات على مستوى الموقع كله
  const perNovel = new Map();
  const rows = [];
  for (const row of all) {
    const seen = perNovel.get(row.novel.slug) || 0;
    if (seen >= PER_NOVEL_UPDATES) continue;
    perNovel.set(row.novel.slug, seen + 1);
    rows.push(row);
    if (rows.length >= UPDATES_LIMIT) break;
  }
  const groups = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.date === row.date) last.rows.push(row);
    else groups.push({ date: row.date, rows: [row] });
  }

  const rowMarkup = ({ novel, chapter, date }) => `<li>
        <a class="update-row" href="${chapter.href}" data-novel="${esc(novel.slug)}" data-num="${esc(String(chapter.number))}" data-date="${esc(date)}">
          <span class="update-row__cover">${coverMarkup({ novel, mini: true })}</span>
          <span class="update-row__body">
            <span class="update-row__novel" title="${esc(novel.title)}">${esc(novel.title)}</span>
            <span class="update-row__chapter">${esc(chapterLabelOf(chapter))}: ${esc(chapterTitle(chapter))}</span>
            <span class="update-row__time">${esc(relativeDay(date, today))}</span>
          </span>
        </a>
      </li>`;
  const body = groups.map((group) => `<section class="day" aria-labelledby="day-${esc(group.date)}">
    <h2 class="day__head" id="day-${esc(group.date)}" data-day="${esc(group.date)}">${esc(dayLabel(group.date, today))}</h2>
    <ol class="update-list">
      ${group.rows.map((row) => rowMarkup(row)).join('\n      ')}
    </ol>
  </section>`).join('\n  ');

  const more = '';

  const main = `${siteHead({ site, active: 'updates' })}
<main class="wrap wrap--updates">
  <section class="library-head">
    <h1>آخر التحديثات</h1>
  </section>
  ${rows.length ? body : '<div class="empty"><p>لسه مفيش فصول نزلت.</p></div>'}
  ${more}
</main>
${bottomNav({ active: 'updates' })}`;

  return shell({
    title: `آخر التحديثات · ${site}`,
    description: 'آخر الفصول المنشورة على الموقع.',
    bodyClass: 'page-updates', main, scripts: ['site.js'], stamp, novels,
    siteName: site, url: '/updates/',
  });
}

// روايات شبهها: أي رواية بتشاركها تاج، الأكثر تشابهًا الأول
function similarBlock({ novel, novels }) {
  const mine = novel.tags || [];
  if (!mine.length) return '';
  const ranked = (novels || [])
    .filter((other) => other.slug !== novel.slug)
    .map((other) => ({ other, shared: (other.tags || []).filter((tag) => mine.includes(tag)).length }))
    .filter((item) => item.shared > 0)
    .sort((a, b) => b.shared - a.shared || String(b.other.updated || '').localeCompare(String(a.other.updated || '')))
    .slice(0, 3);
  if (!ranked.length) return '';
  return `<section class="block block--similar" aria-labelledby="similar-title">
    <div class="block__head">
      <h2 id="similar-title">روايات مشابهة</h2>
    </div>
    <ul class="novel-grid novel-grid--similar">
      ${ranked.map((item) => novelCard({ novel: item.other })).join('\n      ')}
    </ul>
  </section>`;
}

export function novelPage({ site, novels, novel, stamp }) {
  const first = novel.chapters[0];
  const shown = novel.chapters.slice(0, 5);
  const more = novel.chapters.length > shown.length;

  const main = `<header class="site-head site-head--novel">
  <a class="back-link" href="/novels/" data-back>${ICONS.prev}<span>كل الروايات</span></a>
  <a class="brand__logo-link" href="/home/" aria-label="${esc(site)}"><img class="brand__logo" src="/assets/favicon.svg" alt="" width="64" height="64" decoding="async"></a>
</header>
<main class="wrap">

  <section class="hero">
    <div class="hero__cover">${coverMarkup({ novel, eager: true })}</div>
    <div class="hero__body">
      <h1 class="hero__title${novel.title.length > 20 ? ' hero__title--long' : ''}">${esc(novel.title)}</h1>
      ${novel.originalTitle ? `<p class="hero__original" lang="en" dir="ltr">${esc(novel.originalTitle)}</p>` : ''}
      ${novel.author ? `<p class="hero__author">الكاتب: <bdi>${esc(novel.author)}</bdi></p>` : ''}
      ${metaLine({ novel, withCount: true, withCounter: false })}
      ${(novel.tags || []).length ? `<p class="hero__tags">${novel.tags.map((tag) => `<a class="hero__tag" href="/novels/?tag=${encodeURIComponent(tag)}">${esc(tag)}</a>`).join('')}</p>` : ''}
      <div class="hero__cta">
        ${first ? `<a class="btn btn--primary" id="start-read" href="${first.href}">ابدأ القراءة</a>` : ''}
        <a class="btn btn--primary btn--block" id="resume-cta" href="#" hidden>كمّل</a>
        <button class="btn btn--share" type="button" data-share aria-label="مشاركة الرواية">${ICONS.share}<span data-share-label>مشاركة</span></button>
        ${favoriteButton({ novel })}
      </div>
      <div class="hero__lede">${proseMarkup(novel.description, { sysbox: false })}</div>
      ${novel.source ? `<p class="hero__source">${esc(novel.source.note)} · <a href="${esc(novel.source.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(novel.source.label)}</a></p>` : ''}
      ${translatedCounter(novel) ? `<p class="hero__source hero__translated" dir="auto">${esc(translatedCounter(novel))}</p>` : ''}
    </div>
  </section>

  <section class="block" aria-labelledby="chapters-title">
    <div class="block__head">
      <h2 id="chapters-title">الفصول</h2>
      <span class="block__count">${esc(chapterCount(novel.chapters.length))}</span>
    </div>
    ${downloadBlock({ novel })}
    <ol class="chapter-list">
      ${shown.map((chapter) => chapterRow(chapter, novel.slug)).join('\n      ')}
    </ol>
    ${more ? `<p class="page-note"><a href="${novel.chaptersHref}">كل الفصول</a></p>` : ''}
  </section>

  ${similarBlock({ novel, novels })}
</main>
${bottomNav({ active: 'library' })}`;

  return shell({
    title: `${novel.title} · ${novel.tagline} · ${site}`,
    description: novel.excerpt,
    bodyClass: 'page-novel', bodyAttrs: `data-slug="${esc(novel.slug)}"`, main, scripts: ['downloads.js', 'comments.js', 'site.js'], stamp, novels,
    siteName: site, url: novel.href, image: novel.cover || '', imageW: 1024, imageH: 1536, ogType: 'book',
  });
}

export function notFoundPage({ site, novels = [], stamp }) {
  const main = `${siteHead({ site, active: '' })}
<main class="wrap wrap--narrow">
  <header class="page-head">
    <h1>الصفحة دي مش موجودة</h1>
  </header>
  <div class="actions">
    <a class="btn btn--primary" href="/novels/">كل الروايات</a>
  </div>
</main>
${bottomNav({ active: '' })}`;

  return shell({
    title: `غير موجودة · ${site}`,
    description: 'الصفحة دي مش موجودة.',
    bodyClass: 'page-404', main, stamp, novels,
    siteName: site,
  });
}

// زر ترتيب الفصول: كومبوننت واحد في الدرج وفي صفحة الفصول — النص والـaria-label من نفس الحالة (asc افتراضيًا)
function sortButton({ compact = false } = {}) {
  const cls = compact ? 'sort-btn sheet__sort' : 'sort-btn btn btn--ghost btn--sm';
  return `<button class="${cls}" type="button" data-chapter-sort data-order="asc" aria-label="ترتيب الفصول: الأقدم أولًا"><span class="sort-btn__icon" aria-hidden="true">${ICONS.sort}</span><span class="sort-btn__label">الأقدم أولًا</span></button>`;
}

// صفحة المفضلة: هيكل ثابت، والكروت بتترسم على الجهاز من localStorage
export function settingsPage({ site, novels, stamp }) {
  const main = `${siteHead({ site, active: '' })}
<main class="wrap">
  <header class="page-head">
    <h1>حسابي</h1>
  </header>
  <p class="set__account"><span class="set__val" id="set-email" dir="ltr">…</span></p>
  <a class="set__link" id="set-admin" href="/admin/" hidden>إعدادات الأدمن (لوحة الإشراف)</a>
  <section class="set">
    <h2>اسم المستخدم</h2>
    <div class="set__namerow">
      <input class="cform__name" id="set-name" type="text" maxlength="24" autocomplete="nickname" placeholder="اسمك">
      <button class="btn btn--primary btn--sm" type="button" id="set-name-save">حفظ</button>
    </div>
    <p class="set__note" id="set-name-note" hidden>اتحفظ — نفس الاسم هيظهر في القايمة والتعليقات.</p>
  </section>

  <section class="set">
    <h2>نسخة احتياطية</h2>
    <div class="set__namerow">
      <button class="btn btn--primary btn--sm" type="button" id="set-export">صدّر نسخة</button>
      <label class="btn btn--sm" for="set-import">استورد نسخة</label>
      <input id="set-import" type="file" accept="application/json,.json" hidden>
    </div>
    <p class="set__note set__note--tiny">التنزيلات مش بتتصدّر</p>
    <p class="set__note" id="set-backup-note" hidden></p>
  </section>
  <a class="set__out" href="/logout">تسجيل الخروج</a>
  <div class="set__back">
    <a class="btn btn--primary" href="/novels/">رجوع للموقع</a>
  </div>
</main>
${bottomNav({ active: '' })}`;

  return shell({
    title: `حسابي — ${site}`,
    description: 'حسابك وإعدادات الموقع.',
    bodyClass: 'page-settings', main, scripts: ['site.js', 'settings.js'], stamp, novels,
    siteName: site, url: '/settings/',
  });
}


// ===== الرئيسية =====
// ترويسة مختلفة عن باقي الصفحات: لوجو + اسم + وضع ليلي، وتحتها الترحيب بالاسم
function homeHead({ site }) {
  return `<header class="home-head">
  <a class="home-head__brand" href="/home/" aria-label="${esc(site)}">
    <img class="home-head__logo" src="/assets/favicon.svg" alt="" width="40" height="40" decoding="async">
    <span class="home-head__name">Fox${WM_SEP}Novel</span>
  </a>
  <div class="home-head__end">
    ${themeButton()}
    <span class="account" id="account" data-icon-only><a class="account__link" href="/login" aria-label="تسجيل دخول"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.6-3.9 3.7-6.2 7.5-6.2s6.9 2.3 7.5 6.2"/></svg></a></span>
  </div>
</header>
<button class="home-search" type="button" data-search-open aria-controls="search" aria-expanded="false" aria-label="بحث عن رواية">
  ${ICONS.search}
  <span class="home-search__txt">ابحث عن رواية...</span>
</button>
<div class="home-welcome">
  <div class="home-hello" id="home-hello">
    <span class="home-hello__txt" id="home-greet">مرحبًا بكم في فوكس نوفل</span>
    <button class="home-hello__edit" type="button" id="home-name-edit" aria-label="اكتب اسمك أو غيّره">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4l10-10a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m13.5 6.5 3 3"/></svg>
    </button>
  </div>
  <form class="home-name-form" id="home-name-form" hidden>
    <input class="home-name-input" id="home-name-input" type="text" maxlength="24" placeholder="اسمك" aria-label="اسمك" autocomplete="name" enterkeyhint="done">
    <button class="home-name-save" type="submit">حفظ</button>
  </form>
</div>`;
}

function homeUpdateRow({ novel, chapter }) {
  return `<li class="home-upd__item">
    <a class="home-upd__row" href="${chapter.href}" aria-label="${esc(novel.title)} — ${esc(chapterLabelOf(chapter))}">
      <span class="home-upd__cover">${coverMarkup({ novel, mini: true })}</span>
      <span class="home-upd__body">
        <span class="home-upd__novel" title="${esc(novel.title)}">${esc(novel.title)}</span>
        <span class="home-upd__chapter">${esc(chapterLabelOf(chapter))}: ${esc(chapterTitle(chapter))}</span>
      </span>
      <span class="home-upd__arrow" aria-hidden="true">${ICONS.caret}</span>
    </a>
  </li>`;
}

export function homePage({ site, novels, stamp }) {
  // صف واحد لكل رواية (أحدث فصل بس) — عشان رواية واحدة متزحمش القايمة كلها
  const seenNovels = new Set();
  const latest = [];
  for (const row of latestChapters(novels)) {
    if (seenNovels.has(row.novel.slug)) continue;
    seenNovels.add(row.novel.slug);
    latest.push(row);
    if (latest.length >= 4) break;
  }
  const main = `${homeHead({ site })}
<main class="wrap wrap--home">
  <section class="home-block" id="home-continue-block" hidden aria-labelledby="home-continue-title">
    <div class="home-block__head">
      <h2 class="home-block__title" id="home-continue-title">كمّل قراءتك</h2>
    </div>
    <ul class="home-rail home-continue" id="home-continue"></ul>
  </section>

  <section class="home-block" aria-labelledby="home-updates">
    <div class="home-block__head">
      <h2 class="home-block__title" id="home-updates">آخر التحديثات</h2>
      <a class="home-block__more" href="/updates/">كل التحديثات</a>
    </div>
    ${latest.length
      ? `<ul class="home-upd">${latest.map((row) => homeUpdateRow(row)).join('\n      ')}</ul>`
      : '<p class="home-empty">لسه مفيش تحديثات.</p>'}
  </section>

  <section class="home-block" aria-labelledby="home-suggest-title">
    <div class="home-block__head">
      <h2 class="home-block__title" id="home-suggest-title">ممكن يعجبك</h2>
    </div>
    <ul class="home-rail home-suggest" id="home-suggest"></ul>
  </section>
</main>
${bottomNav({ active: 'home' })}`;

  return shell({
    title: `${site} · الرئيسية`,
    description: 'آخر التحديثات، وكمّل قراءتك، واقتراحات على مزاجك.',
    bodyClass: 'page-home',
    main, scripts: ['site.js', 'home.js'], stamp, novels,
    siteName: site, url: '/home/',
  });
}

export function favoritesPage({ site, novels, stamp }) {
  const main = `${siteHead({ site, active: 'favorites' })}
<main class="wrap">
  <header class="page-head">
    <h1>المفضلة</h1>
  </header>
  <div class="filter-group fav-tools">
    <label class="sort">
      <select class="sort__select" id="fav-sort" aria-label="ترتيب المفضلة">
        <option value="added">ترتيب الإضافة</option>
        <option value="updated">آخر تحديث</option>
        <option value="progress">الأقرب للانتهاء</option>
      </select>
    </label>
  </div>
  <ul class="novel-grid" id="fav-list"></ul>
  <div class="empty" id="fav-empty" hidden><p class="empty__title">لسه مفيش روايات في المفضلة.</p></div>
</main>
${bottomNav({ active: 'favorites' })}`;

  return shell({
    title: `المفضلة — ${site}`,
    description: 'الروايات المحفوظة على جهازك.',
    bodyClass: 'page-favorites', main, scripts: ['site.js', 'ui-select.js'], stamp, novels,
    siteName: site, url: '/favorites/',
  });
}

// صفحة التنزيلات: بترسم من IndexedDB — الروايات اللي فيها فصول منزّلة، وتحت كل واحدة الفصول المنزّلة بس.
// فاضية لو مفيش حاجة منزّلة (مفيش أي كلام شرح).
export function downloadsPage({ site, novels, stamp }) {
  const main = `${siteHead({ site, active: 'downloads' })}
<main class="wrap wrap--narrow">
  <header class="page-head">
    <h1>التنزيلات</h1>
  </header>
  <p class="dlpage__note" id="dlpage-note" hidden></p>
  <div class="dlpage" id="dlpage"></div>
</main>
${bottomNav({ active: 'downloads' })}`;

  return shell({
    title: `التنزيلات — ${site}`,
    description: `الفصول المنزّلة من ${site}.`,
    bodyClass: 'page-downloads', main, scripts: ['downloads.js', 'site.js'], stamp, novels,
    siteName: site, url: '/downloads/',
  });
}

export function chaptersPage({ site, novels, novel, stamp }) {
  // خانة الانتقال بتشتغل على أرقام الفصول المخزَّنة (أرقام المصدر، مش ترتيب)
  const maxNumber = novel.chapters.reduce((max, chapter) => Math.max(max, chapter.number), 0);
  const minNumber = novel.chapters.reduce((min, chapter) => Math.min(min, chapter.number), maxNumber);
  const main = `${siteHead({ site, active: 'library' })}
<main class="wrap wrap--narrow">
  <a class="back-link" href="${novel.href}">${ICONS.prev}<span>${esc(novel.title)}</span></a>
  <header class="page-head">
    <h1>الفصول</h1>
    ${metaLine({ novel })}
  </header>
  <div class="chapter-tools">
    <form class="chapter-jump" data-chapter-jump data-base="${novel.href}" data-min="${minNumber}" data-max="${maxNumber}" novalidate>
      <label class="chapter-jump__label" for="jump-input">انتقال إلى فصل</label>
      <input class="chapter-jump__input" id="jump-input" type="text" inputmode="numeric" enterkeyhint="go" pattern="[0-9]*" autocomplete="off" placeholder="رقم الفصل">
      <button class="btn btn--ghost btn--sm" type="submit">اذهب</button>
    </form>
    ${sortButton()}
  </div>
  <p class="chapter-jump__hint" data-chapter-jump-msg role="status" aria-live="polite" hidden></p>
  <ol class="chapter-list chapter-list--full">
    ${novel.chapters.map((chapter) => chapterRow(chapter, novel.slug)).join('\n    ')}
  </ol>
  ${similarBlock({ novel, novels })}
</main>
${bottomNav({ active: 'library' })}`;

  return shell({
    title: `الفصول — ${novel.title} · ${site}`,
    description: `كل فصول رواية ${novel.title}.`,
    bodyClass: 'page-chapters', bodyAttrs: `data-slug="${esc(novel.slug)}"`, main, scripts: ['downloads.js', 'comments.js', 'site.js'], stamp, novels,
    siteName: site, url: novel.chaptersHref,
  });
}

// ألوان لوحة Novel Phoenix اللايف — نفس الـ12 درجة بالظبط (اتسحبت من متغيّرات اللوحة نفسها).
// «افتراضي» أول عنصر = لون الموقع حسب الوضع المختار، مش درجة جديدة.
const PHOENIX_COLORS = [
  ['#727272', 'رمادي'], ['#1c7cbc', 'أزرق'], ['#574dbb', 'بنفسجي'], ['#405189', 'أزرق رمادي'],
  ['#3c59bc', 'أزرق فاتح'], ['#2b6f93', 'أزرق بحري'], ['#3a7c45', 'أخضر'], ['#496614', 'زيتي'],
  ['#9d9129', 'أصفر'], ['#9a3c3c', 'أحمر'], ['#c47813', 'برتقالي'], ['#9747a0', 'بمبي'],
];

// كل درجة ليها كلاس في الـCSS — الـCSP (`style-src 'self'`) بيمنع أي style جوه الـHTML
// درجة أفتح للوضع الغامق: نفس اللون ممزوج بأبيض لحد ما يوصل تباين 4.5:1 على الورق الغامق
function lightenForDark(hex, ratio) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c + (255 - c) * ratio);
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function colorDots({ id, attr, label, pressed, black = false }) {
  const auto = `<button class="pdot pdot--auto" type="button" ${attr}="" title="افتراضي" aria-label="افتراضي" aria-pressed="${pressed === 'auto' ? 'true' : 'false'}">اف</button>`;
  const dots = PHOENIX_COLORS.map(([hex, name], index) => {
    const dark = lightenForDark(hex, 0.55);
    const weak = ['#9d9129', '#c47813'].includes(hex) ? ' pdot--weak-light' : '';
    return `<button class="pdot pdot--c${index}${weak}" type="button" ${attr}="${hex}" data-dark="${dark}" title="${name}" aria-label="${name}" aria-pressed="${pressed === hex ? 'true' : 'false'}"></button>`;
  });
  // أسود صريح: خيار زيادة لألوان النص في الأوضاع الفاتحة بس (في الغامق تباينه وحش)
  if (black) {
    dots.unshift(`<button class="pdot pdot--black pdot--weak-dark" type="button" ${attr}="#000000" data-dark="${lightenForDark('#000000', 0.55)}" title="أسود" aria-label="أسود" aria-pressed="${pressed === '#000000' ? 'true' : 'false'}"></button>`);
  }
  dots.unshift(auto);
  return `<div class="pbox pbox--colors">
    <div class="pbox__t">${label}</div>
    <div class="pdots" id="${id}" role="group" aria-label="${label}">
      ${dots.join('\n      ')}
    </div>
  </div>`;
}

// لوحة إعدادات القراءة — المرحلة أ (+ المرحلة ب) بشكل Novel Phoenix:
// كل عنصر جوه مربع، العناصر قريبة، والتنقل فوق (شريط القارئ) وتحت (آخر الفصل).
function readerPanel({ novel, chapter, label }) {
  const slider = (id, out, min, max, step, value, text, label) => `<div class="prow">
        <span class="prow__t">${label}</span>
        <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}">
        <output class="prow__v" id="${out}" for="${id}">${text}</output>
      </div>`;
  const iconBtn = (target, dir) => {
    const isPrev = dir === 'prev';
    const aria = isPrev ? 'الفصل السابق' : 'الفصل التالي';
    const icon = isPrev ? ICONS.next : ICONS.prev;
    return target
      ? `<a class="picon" href="${target.href}" rel="${dir}" aria-label="${aria}">${icon}</a>`
      : `<span class="picon is-off" aria-disabled="true">${icon}</span>`;
  };

  return `<aside class="panel" id="panel" role="dialog" tabindex="-1" aria-labelledby="panel-title" aria-hidden="true">
  <div class="panel__grip" aria-hidden="true"></div>
  <h2 class="pvis" id="panel-title">إعدادات القراءة</h2>
  <div class="panel__head">
    <div class="phead__row">
      <p class="phead__novel" id="panel-novel">${esc(novel.title)}</p>
      <span class="phead__pct" id="panel-pct" dir="ltr">0%</span>
    </div>
    <p class="phead__title">${chapter.title ? `${esc(label)} — ${esc(chapter.title)}` : esc(label)}</p>
    <div class="phead__bar" aria-hidden="true"><span id="panel-progress"></span></div>
    <button class="phead__close" type="button" id="panel-close" aria-label="إغلاق الإعدادات">${ICONS.close}</button>
  </div>
  <!-- نفس قاعدة شريط القارئ: التالي على اليمين بسهم يمين، والسابق على الشمال بسهم شمال -->
  <div class="panel__icons" role="group" aria-label="تنقل سريع">
    ${iconBtn(chapter.next, 'next')}
    <a class="picon" href="/home/" aria-label="الرئيسية">${ICONS.home}</a>
    <button class="picon" type="button" id="pico-chapters" aria-label="فهرس الفصول" aria-controls="sheet" aria-expanded="false">${ICONS.list}</button>
    <button class="picon" type="button" id="pico-comments" aria-label="التعليقات">${ICONS.comment}</button>
    ${iconBtn(chapter.prev, 'prev')}
  </div>
  <div class="panel__body">
    <section class="psec">
      <h3 class="psec__t">حجم الخط</h3>
      <div class="psize">
        <button class="psize__step" type="button" id="size-down" aria-label="تصغير الخط">أ−</button>
        <div class="psize__mid">
          <input class="psize__range" type="range" id="size" min="14" max="30" step="1" value="18" aria-label="حجم الخط">
        </div>
        <button class="psize__step" type="button" id="size-up" aria-label="تكبير الخط">أ+</button>
        <output class="pvis" id="size-out" for="size">18</output>
      </div>
      <div class="pchips pchips--font" id="font-chips" role="group" aria-label="نوع الخط">
        <button class="pchip" type="button" data-font="naskh">نسخ</button>
        <button class="pchip" type="button" data-font="kufi">كوفي</button>
        <button class="pchip" type="button" data-font="brand">حديث</button>
      </div>
    </section>

    <section class="psec">
      <h3 class="psec__t">ارتفاع السطر</h3>
      ${slider('lh', 'lh-out', '1.6', '2.4', '0.05', '1.95', '1.95', 'ارتفاع السطر')}
      ${slider('gap', 'gap-out', '0.2', '2.4', '0.1', '1', '1.0', 'تباعد الفقرات')}
      ${slider('bright', 'bright-out', '55', '100', '1', '100', '100', 'سطوع النص')}
    </section>

    <section class="psec">
      <h3 class="psec__t">الخلفية</h3>
      <div class="pmodes" id="theme-chips" role="group" aria-label="وضع القراءة">
        <button class="pmode" type="button" data-theme="white" aria-pressed="false"><span class="psw psw--white" aria-hidden="true"></span><span>أبيض</span></button>
        <button class="pmode" type="button" data-theme="wood" aria-pressed="false"><span class="psw psw--wood" aria-hidden="true"></span><span>خشبي</span></button>
        <button class="pmode" type="button" data-theme="warm" aria-pressed="false"><span class="psw psw--warm" aria-hidden="true"></span><span>دافئ</span></button>
        <button class="pmode" type="button" data-theme="dark" aria-pressed="false"><span class="psw psw--dark" aria-hidden="true"></span><span>داكن</span></button>
        <button class="pmode" type="button" data-theme="system" aria-pressed="false"><span class="psw psw--system" aria-hidden="true"></span><span>النظام</span></button>
      </div>
      ${colorDots({ id: 'btn-chips', attr: 'data-btn', label: 'لون الأزرار', pressed: 'auto' })}
      ${colorDots({ id: 'text-chips', attr: 'data-text', label: 'لون النص', pressed: 'auto', black: true })}
    </section>

    <section class="psec">
      <h3 class="psec__t">التمييز</h3>
      <div class="pdots" id="hl-chips" role="group" aria-label="لون التمييز">
        ${PHOENIX_COLORS.map(([, name], index) => `<button class="pdot pdot--c${index}" type="button" data-hl="${index}" title="${name}" aria-label="${name}" aria-pressed="false"></button>`).join('\n        ')}
      </div>
      <button class="pwide" type="button" id="hl-clear">${ICONS.eraser}<span>امسح التمييز</span></button>
    </section>

    <section class="psec">
      <h3 class="psec__t">التمرير</h3>
      <div class="ptoggles">
        <button class="ptog" type="button" id="auto-scroll" aria-pressed="false"><span class="ptog__sw" aria-hidden="true"></span><span>تمرير تلقائي</span></button>
      </div>
      ${slider('scroll-speed', 'scroll-out', '0.3', '3', '0.1', '1', '1.0', 'سرعة التمرير')}
    </section>

    <section class="psec">
      <h3 class="psec__t">مؤشر التقدم</h3>
      <div class="ptoggles" id="progress-chips" role="group" aria-label="مؤشر التقدم">
        <button class="ptog" type="button" data-progress="pct"><span class="ptog__sw" aria-hidden="true"></span><span>نسبة</span></button>
        <button class="ptog" type="button" data-progress="chapter"><span class="ptog__sw" aria-hidden="true"></span><span>رقم الفصل</span></button>
      </div>
    </section>

    <section class="psec">
      <h3 class="psec__t">عرض ومحاذاة</h3>
      <div class="pchips" id="width-chips" role="group" aria-label="عرض الصفحة">
        <button class="pchip" type="button" data-width="narrow">ضيق</button>
        <button class="pchip" type="button" data-width="normal">متوسط</button>
        <button class="pchip" type="button" data-width="wide">واسع</button>
      </div>
      <div class="pchips" id="pad-chips" role="group" aria-label="الهوامش الجانبية">
        <button class="pchip" type="button" data-pad="tight">هوامش ضيقة</button>
        <button class="pchip" type="button" data-pad="normal">عادية</button>
        <button class="pchip" type="button" data-pad="wide">واسعة</button>
      </div>
      <div class="pchips" id="align-chips" role="group" aria-label="المحاذاة">
        <button class="pchip" type="button" data-align="start">يمين</button>
        <button class="pchip" type="button" data-align="center">وسط</button>
        <button class="pchip" type="button" data-align="justify">ضبط</button>
        <button class="pchip" type="button" data-align="end">يسار</button>
      </div>
    </section>

    <section class="psec">
      <h3 class="psec__t">أدوات</h3>
      <button class="pwide" type="button" id="copy-text">${ICONS.copy}<span>نسخ نص الفصل</span></button>
    </section>

    <section class="psec psec--reset">
      <button class="pbtn pfoot__reset" type="button" id="reset">رجّع الافتراضي</button>
    </section>
  </div>
  <div class="pfoot" hidden>
    <button class="pbtn pbtn--prim" type="button" id="panel-done">تم</button>
  </div>
</aside>`;
}

// فهرس الفصول: شيت من تحت بيوصلك لأي فصل من غير ما تسيب القارئ
function chapterSheet({ novel, chapter }) {
  return `<div class="sheet" id="sheet" hidden>
  <div class="sheet__scrim" data-sheet-close></div>
  <div class="sheet__panel" role="dialog" aria-modal="true" aria-label="فهرس الفصول" aria-hidden="true" tabindex="-1">
    <span class="sheet__grip" aria-hidden="true"></span>
    <div class="sheet__top">
      <a class="sheet__novel" href="${novel.href}">${ICONS.back}<span>${esc(novel.title)}</span></a>
      <button class="icon-btn" type="button" id="sheet-close" aria-label="إغلاق فهرس الفصول">${ICONS.close}</button>
    </div>
    <div class="sheet__tools">
      <form class="sheet__jump" id="sheet-jump-form" novalidate>
        <label for="sheet-jump">انتقال إلى فصل</label>
        <input type="text" inputmode="numeric" enterkeyhint="go" pattern="[0-9]*" autocomplete="off" id="sheet-jump" placeholder="رقم الفصل">
        <button class="sheet__go" type="submit">اذهب</button>
      </form>
    </div>
    <div class="sheet__list" id="sheet-list"></div>
  </div>
</div>
${sheetIndexJson({ novel, chapter })}`;
}

// فهرس الفصول: بيانات خفيفة (رقم + مسار + عنوان) بدل مئات الروابط في HTML كل فصل.
// reader.js بيبني الصفوف عند أول فتح للفهرس، فالـHTML والـDOM بيصغروا بشكل كبير.
function sheetIndexJson({ novel, chapter }) {
  const rows = novel.chapters.map((item) => [
    chapterDisplay(item),
    item.href,
    chapterTitle(item),
    item.number === chapter.number ? 1 : 0,
  ]);
  return `<script type="application/json" id="sheet-index">${JSON.stringify(rows).replace(/</g, '\\u003c')}</script>`;
}

// صندوق التعليقات تحت الفصل: فورم + قايمة. الهيكل ثابت في الـHTML، والـJS بيرسم التعليقات.
// مفيش أي سكربت inline (الـCSP بيسمح بـself بس) ومفيش أي طلب لسيرفر برّه الموقع.
function commentsBlock() {
  return `<section class="comments" id="comments" data-comments aria-labelledby="comments-title">
    <div class="comments__head">
      <h2 id="comments-title">التعليقات</h2>
      <span class="comments__count" data-comments-count></span>
    </div>
    <form class="cform" data-comment-form novalidate>
      <div class="cform__namerow" data-name-row>
        <label class="cform__label" for="cform-name">اسمك</label>
        <input class="cform__name" id="cform-name" type="text" maxlength="24" autocomplete="nickname" placeholder="اسم مستعار" data-comment-name>
      </div>
      <p class="cform__asname" data-name-as hidden>بتعلّق باسم <b data-name-value></b> · <button type="button" class="cform__nameedit" data-name-edit>تغيير</button></p>
      <label class="cform__label" for="cform-body">تعليقك</label>
      <textarea class="cform__body" id="cform-body" rows="4" maxlength="800" placeholder="اكتب رأيك في الفصل…" data-comment-body></textarea>
      <div class="cform__foot">
        <span class="cform__hint" data-comment-hint role="status" aria-live="polite"></span>
        <span class="cform__left" data-comment-left>800</span>
        <button class="btn btn--primary btn--sm" type="submit" data-comment-send>انشر</button>
      </div>
    </form>
    <p class="comments__state" data-comments-state role="status" aria-live="polite">بنجيب التعليقات…</p>
    <ol class="clist" data-comments-list hidden></ol>
    <noscript><p class="comments__note">التعليقات محتاجة JavaScript شغال في المتصفح.</p></noscript>
  </section>`;
}

export function readerPage({ site, novels, novel, chapter, stamp }) {
  const index = novel.chapters.findIndex((c) => c.number === chapter.number);
  const prev = index > 0 ? novel.chapters[index - 1] : null;
  const next = index < novel.chapters.length - 1 ? novel.chapters[index + 1] : null;
  const label = chapterLabelOf(chapter);
  // سطر رقم الفصل في الهيدر: «الفصل 4775:» — النقطتين بعد الرقم عشان مايتقريش جزء من العنوان،
  // والـRLM بعدهم بيثبّتهم على شمال الرقم في اتجاه القراءة العربي.
  const headLabel = /\d/.test(label) ? `${label}:` : label;

  // زر تنقل: سهم بس من غير كلام — التالي سهمه على الشمال، والسابق سهمه على اليمين.
  // من غير نص، فالسهم لازم يتعلن: aria-label ثابت على الحالتين (شغّال ومعطّل).
  const navBtn = (target, dir) => {
    const isPrev = dir === 'prev';
    const aria = isPrev ? 'الفصل السابق' : 'الفصل التالي';
    const icon = isPrev ? ICONS.next : ICONS.prev;
    return target
      ? `<a class="rhead__btn rhead__btn--arw" href="${target.href}" rel="${dir}" aria-label="${aria}">${icon}</a>`
      : `<span class="rhead__btn rhead__btn--arw is-off" role="button" aria-disabled="true" aria-label="${aria}">${icon}</span>`;
  };

  // هيدر القارئ: لوجو، اسم الرواية، اسم الفصل، عدد الكلمات، وصف تنقل واحد
  // (الشريط في مسار الصفحة — ظاهر في أول الفصل وبيختفي بالسكرول، مفيش sticky)
  const readerHead = `<header class="rhead" id="reader-bar">
  <div class="rhead__brandrow">
    <a class="rhead__brand" href="/home/">
      <img class="rhead__mark" src="/assets/favicon.svg" alt="" width="26" height="26" decoding="async">
      <span class="rhead__brandname">Fox${WM_SEP}Novel</span>
    </a>
    <button class="rhead__menubtn" type="button" data-drawer-open aria-controls="drawer" aria-expanded="false" aria-label="قايمة الموقع">${ICONS.list}</button>
    <div class="rhead__theme">${themeButton()}</div>
  </div>
  <a class="rhead__novel" href="${novel.href}" title="${esc(novel.title)}">${esc(novel.title)}</a>
  <h1 class="rhead__title">${chapter.title ? `<span class="rhead__label">${esc(headLabel)}</span> ${esc(chapter.title)}` : esc(label)}</h1>
  <p class="rhead__meta">${numComma(chapter.words)} كلمة<span class="rhead__pct" id="pill-pct" dir="ltr">0%</span></p>
  <div class="rhead__nav">
    ${navBtn(next, 'next')}
    <button class="rhead__btn rhead__btn--all" type="button" data-sheet-open aria-controls="sheet" aria-expanded="false">كل الفصول</button>
    ${navBtn(prev, 'prev')}
  </div>
  <div class="rhead__progress" aria-hidden="true"><span id="bar"></span></div>
</header>
<main class="reader-main">
  <button class="to-top" type="button" id="to-top" aria-label="للأعلى" hidden>${ICONS.next.replace('m15 6-6 6 6 6','m18 15-6-6-6 6')}</button>
  <article class="prose" id="prose" data-align="start">
    ${(() => { const qs = makeQuoteState(); return chapter.paragraphs.map((item) => {
      if (item.break) return '<div class="scene-break" aria-hidden="true"></div>';
      if (item.panel) return statusPanel(item.panel);
      // سطر المنظور ([منظور فلان]): كلاس خاص عشان يبان أهدى من نص الفصل
      const pov = /^\s*\[منظور[^\]]*\]\s*$/.test(item.text || '');
      return `<p${pov ? ' class="prose__pov"' : ''}>${isolateBrackets(smartQuotes(item.text, qs))}</p>`;
    }).join('\n    '); })()}
  </article>
  <nav class="rhead__nav rhead__nav--bottom" aria-label="تنقل بين الفصول">
    ${navBtn(next, 'next')}
    <button class="rhead__btn rhead__btn--all" type="button" data-sheet-open aria-controls="sheet" aria-expanded="false">كل الفصول</button>
    ${navBtn(prev, 'prev')}
  </nav>
  ${commentsBlock()}
  <p class="offline-note" id="offline-note" role="status" aria-live="polite" hidden></p>
</main>
<div class="restore-wrap" id="restore-wrap" hidden>
  <span class="restore-msg" id="restore-msg">رجعت لمكانك</span>
  <button class="restore" type="button" id="restore">ابدأ من أول الفصل</button>
  <button class="restore__x" type="button" id="restore-close" aria-label="إغلاق التنبيه">✕</button>
</div>
${chapterSheet({ novel, chapter })}
${readerPanel({ novel, chapter: { ...chapter, prev, next }, label })}`;

  return shell({
    title: `${label} — ${novel.title} · ${site}`,
    description: `${label} من رواية ${novel.title}.`,
    bodyClass: 'page-reader',
    bodyAttrs: `data-slug="${esc(novel.slug)}" data-novel="${esc(novel.title)}" data-chapter="${chapter.number}" data-minutes="${chapter.minutes}" data-label="${esc(label)}"`,
    main: readerHead,
    scripts: ['downloads.js', 'highlight-core.js', 'reader.js', 'comments.js'],
    stamp,
    novels,
    siteName: site, url: chapter.href, image: novel.cover || '', imageW: 1024, imageH: 1536, ogType: 'article',
  });
}

// الجذر / بقى يودّي على الرئيسية — تحويل فوري + رابط احتياطي لو الجافاسكربت متعطّل
export function rootRedirectPage({ stamp }) {
  return `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, follow">
<title>FoxNovel</title>
<link rel="canonical" href="/home/">
<meta http-equiv="refresh" content="0; url=/home/">
<script>location.replace('/home/');</script>
</head>
<body class="page-redirect" data-stamp="${esc(stamp)}"${BUILD_COMMIT ? ` data-commit="${esc(BUILD_COMMIT)}"` : ''}>
<p><a href="/home/">الرئيسية</a> · <a href="/novels/">كل الروايات</a></p>
</body>
</html>`;
}
