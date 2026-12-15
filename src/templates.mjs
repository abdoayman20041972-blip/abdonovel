// قوالب HTML: كل الصفحات بتتكتب من هنا. أي نص في الواجهة بيتكتب في الملف ده.
// المسارات كلها من جذر الموقع (بتبدأ بـ /) عشان الصفحات على أعماق مختلفة.

import { esc, formatDate, dayLabel, chapterLabel, chapterTitle, novelCount, chapterCount, wordCount, isolateBidi } from './format.mjs';

// لوحة حالة جوه الفصل: بلوك واحد بسطور مضغوطة، كل سطر span مش فقرة.
function statusPanel(lines) {
  const rows = lines.map((line) => `<span class="statpanel__line">${isolateBidi(line)}</span>`);
  return `<aside class="statpanel">\n      ${rows.join('\n      ')}\n    </aside>`;
}

const ICONS = {
  moon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H2.9a2 2 0 1 1 0-4H3a1.7 1.7 0 0 0 1.3-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.1V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 11h.1a2 2 0 1 1 0 4H21Z"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>',
  share: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11"/><path d="M8 6.5 12 3l4 3.5"/><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  home: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20h-5.5v-5h-5v5H4z"/></svg>',
  updates: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h11M4 12h11M4 18h7"/><path d="M19 9v9l3-2.2"/></svg>',
  caret: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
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
    k: novel.coverTheme ? `cover--${novel.coverTheme}` : '',
  }));
  return `<script type="application/json" id="search-index">${JSON.stringify(rows).replace(/</g, '\\u003c')}</script>`;
}

function searchOverlay() {
  return `<div class="search" id="search" hidden>
  <div class="search__bar">
    <button class="icon-btn" type="button" data-search-close aria-label="اقفل البحث">${ICONS.close}</button>
    <input class="search__input" id="search-input" type="search" placeholder="ابحث باسم الرواية أو المؤلف" aria-label="بحث" autocomplete="off" spellcheck="false">
  </div>
  <div class="search__body" id="search-results"></div>
  <p class="search__empty" id="search-empty" hidden>مفيش رواية بالاسم ده. جرّب كلمة تانية.</p>
</div>`;
}

function shell({ title, description, bodyClass, bodyAttrs, main, scripts = [], stamp, novels = [] }) {
  return `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#f7f1e6" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131110" media="(prefers-color-scheme: dark)">
<link rel="preload" href="/assets/fonts/naskh-regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/css/style.css?v=${stamp}">
<script src="/assets/js/theme-init.js?v=${stamp}"></script>
</head>
<body class="${bodyClass}"${bodyAttrs ? ' ' + bodyAttrs : ''}>
${main}
${searchOverlay()}
${searchIndex(novels)}
${scripts.map((src) => `<script src="/assets/js/${src}?v=${stamp}"></script>`).join('\n')}
</body>
</html>
`;
}

function themeButton() {
  return `<button class="icon-btn theme-toggle" type="button" data-theme-toggle aria-label="الوضع الليلي">
  <span class="theme-toggle__moon">${ICONS.moon}</span>
  <span class="theme-toggle__sun">${ICONS.sun}</span>
</button>`;
}

function siteHead({ site, active }) {
  const link = (href, label, key) =>
    `<a href="${href}"${key === active ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<header class="site-head">
  <a class="brand" href="/">${esc(site)}</a>
  <nav class="site-nav" aria-label="تنقل">
    ${link('/', 'الروايات', 'library')}
    ${link('/updates/', 'التحديثات', 'updates')}
  </nav>
  <div class="site-head__end">
    <button class="head-search" type="button" data-search-open aria-label="بحث">
      ${ICONS.search}<span>بحث</span>
    </button>
    ${themeButton()}
    <a href="/logout" class="nav-logout">خروج</a>
  </div>
</header>`;
}

// شريط سفلي للموبايل بس: التنقّل في متناول الإيد، والبحث على بعد ضغطة
function bottomNav({ active }) {
  const item = (href, label, icon, key, isButton = false) => {
    const current = key === active ? ' aria-current="page"' : '';
    return isButton
      ? `<button type="button" class="bottom-nav__item" data-search-open>${icon}<span>${label}</span></button>`
      : `<a class="bottom-nav__item" href="${href}"${current}>${icon}<span>${label}</span></a>`;
  };
  return `<nav class="bottom-nav" aria-label="تنقل سريع">
  ${item('/', 'الروايات', ICONS.home, 'library')}
  ${item('/updates/', 'التحديثات', ICONS.updates, 'updates')}
  ${item('', 'بحث', ICONS.search, 'search', true)}
</nav>`;
}

function siteFoot({ site }) {
  return `<footer class="site-foot">
  <p><span class="brand-latin">${esc(site)}</span> — موقع خاص. مفيش تحليلات ولا تتبع ولا إعلانات.</p>
  <p class="site-foot__links"><a href="/">كل الروايات</a> <span aria-hidden="true">·</span> <a href="/updates/">آخر التحديثات</a></p>
</footer>`;
}

function coverMarkup({ novel, thumb = false, card = false, mini = false }) {
  const theme = novel.coverTheme ? ` cover--${novel.coverTheme}` : '';
  const variant = card ? ' cover--card' : (thumb ? ' cover--thumb' : '');
  return `<div class="cover${theme}${variant}${mini ? ' cover--mini' : ''}" role="img" aria-label="غلاف رواية ${esc(novel.title)}">
      <span class="cover__spine" aria-hidden="true"></span>
      <span class="cover__frame" aria-hidden="true"></span>
      <div class="cover__inner">
        <span class="cover__kicker">${esc(novel.kicker)}</span>
        <span class="cover__title">${esc(novel.coverTitle || novel.title)}</span>
        <span class="cover__orn" aria-hidden="true"><i></i></span>
        <span class="cover__tagline">${esc(novel.tagline)}</span>
      </div>
      <span class="cover__mark" aria-hidden="true">Abdo Novel</span>
    </div>`;
}

// كارت المكتبة: غلاف + عنوان + سطر واحد. الوصف مش هنا عشان الشبكة تفضل مضغوطة
// النبذة فيها فواصل سطور ورسايل نظام بين أقواس مربعة (زي [خطأ!]) —
// بتتقري زي ما هي في الرواية: فقرة فقرة، ورسايل النظام بشكل مختلف.
const SYS_LINE = /^\s*(\[[^\]]*\]\s*)+$/;

function proseMarkup(text) {
  const blocks = String(text || '')
    .split(/\n{2,}/)
    .map((block) => block.replace(/\s+$/, ''))
    .filter((block) => block.trim());
  return blocks.map((block) => {
    const lines = block.split('\n');
    const isSys = lines.every((line) => SYS_LINE.test(line));
    const body = lines.map((line) => esc(line)).join('<br>');
    return `<p class="${isSys ? 'prose__sys' : 'prose__text'}">${body}</p>`;
  }).join('\n        ');
}

// على الكارت: سطرين بس، ومن غير رسايل النظام اللي في أول النبذة
function cardExcerpt(novel) {
  return String(novel.excerpt || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !SYS_LINE.test(line))
    .join(' ')
    .trim();
}

function novelCard({ novel }) {
  const meta = [chapterCount(novel.chapters.length)];
  if (novel.status) meta.push(novel.status);
  const tags = (novel.tags || []).join(' ');
  return `<li class="novel-grid__item" data-tags="${esc(tags)}" data-updated="${esc(novel.updated || '')}" data-chapters="${novel.chapters.length}" data-title="${esc(novel.title)}">
      <a class="novel-card" href="${novel.href}">
        <span class="novel-card__cover">${coverMarkup({ novel, card: true })}</span>
        <span class="novel-card__title">${esc(novel.title)}</span>
        <span class="novel-card__excerpt">${esc(cardExcerpt(novel))}</span>
        <span class="novel-card__meta">${meta.map((part) => `<span>${esc(part)}</span>`).join('<span class="novel-card__dot" aria-hidden="true">·</span>')}</span>
      </a>
    </li>`;
}

function resumeCard({ scope }) {
  return `<section class="resume" id="resume" data-resume${scope ? ` data-novel="${esc(scope)}"` : ''} hidden>
  <div class="resume__text">
    <span class="resume__label">آخر حاجة وقفت عندها</span>
    <span class="resume__value" id="resume-value"></span>
  </div>
  <a class="btn btn--primary btn--sm" id="resume-link" href="#">كمّل</a>
</section>`;
}

function chapterRow(chapter) {
  return `<li>
      <a class="chapter-row" href="${chapter.href}">
        <span class="chapter-row__num">${chapter.number}</span>
        <span class="chapter-row__main">
          <span class="chapter-row__title">${esc(chapterTitle(chapter))}</span>
          <span class="chapter-row__sub">${chapter.minutes} دقايق قراءة</span>
        </span>
        <span class="chapter-row__arrow" aria-hidden="true">${ICONS.arrow}</span>
      </a>
    </li>`;
}

function metaLine({ novel }) {
  const parts = [
    novel.plannedChapters
      ? `${chapterCount(novel.chapters.length)} من ${novel.plannedChapters}`
      : chapterCount(novel.chapters.length),
    `آخر تحديث ${formatDate(novel.updated)}`,
    wordCount(novel.words),
  ];
  if (novel.status) parts.push(novel.status);
  return `<p class="meta">${parts.map((part) => `<span>${esc(part)}</span>`).join('<span class="meta__dot" aria-hidden="true">·</span>')}</p>`;
}

// فلاتر الأنواع: بتتبني من تاجات الروايات نفسها، فمفيش قايمة يدوية بتقدم
function tagFilters(novels) {
  const counts = new Map();
  for (const novel of novels) {
    for (const tag of novel.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  if (counts.size === 0) return '';
  const tags = [...counts.keys()];
  return `<div class="chip-row" id="tag-filters" role="group" aria-label="فلترة بالنوع">
      <button class="chip" type="button" data-tag="" aria-pressed="true">الكل</button>
      ${tags.map((tag) => `<button class="chip" type="button" data-tag="${esc(tag)}" aria-pressed="false">${esc(tag)}</button>`).join('\n      ')}
    </div>`;
}

function sortControl() {
  return `<label class="sort">
      <span class="sort__label">ترتيب</span>
      <select class="sort__select" id="sort">
        <option value="updated">الأحدث تحديثًا</option>
        <option value="alpha">أبجدي</option>
        <option value="longest">الأطول</option>
      </select>
      ${ICONS.caret}
    </label>`;
}

export function libraryPage({ site, tagline, novels, stamp }) {
  const totalChapters = novels.reduce((sum, novel) => sum + novel.chapters.length, 0);
  const list = novels.length
    ? `<ol class="novel-grid" id="novel-grid">
    ${novels.map((novel) => novelCard({ novel })).join('\n    ')}
  </ol>`
    : '<div class="empty"><p>مفيش روايات هنا لسه.</p></div>';
  const count = novels.length
    ? `${esc(novelCount(novels.length))} · ${esc(chapterCount(totalChapters))}`
    : '';

  const main = `${siteHead({ site, active: 'library' })}
<main class="wrap">
  <section class="library-head">
    <h1>الروايات</h1>
    <p class="library-lede">${esc(tagline)}.</p>
    ${count ? `<p class="library-count">${count}</p>` : ''}
  </section>

  ${resumeCard({ scope: '' })}

  ${novels.length ? `<div class="toolbar">
    ${tagFilters(novels)}
    <div class="toolbar__row">
      ${sortControl()}
      <span class="toolbar__count" id="list-count">${esc(novelCount(novels.length))}</span>
    </div>
  </div>` : ''}

  ${list}
  <p class="empty" id="list-empty" hidden>مفيش روايات بالنوع ده لسه.</p>
</main>
${siteFoot({ site })}
${bottomNav({ active: 'library' })}`;

  return shell({
    title: `${site} — ${tagline}`,
    description: `${site}: ${tagline}.`,
    bodyClass: 'page-library', main, scripts: ['site.js'], stamp, novels,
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
    if (a.novel.slug !== b.novel.slug) return a.novel.slug < b.novel.slug ? -1 : 1;
    return b.chapter.number - a.chapter.number;
  });
  return rows;
}

export function updatesPage({ site, novels, today, stamp }) {
  const rows = latestChapters(novels);
  const groups = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.date === row.date) last.rows.push(row);
    else groups.push({ date: row.date, rows: [row] });
  }

  const body = groups.map((group) => `<section class="day" aria-labelledby="day-${esc(group.date)}">
    <h2 class="day__head" id="day-${esc(group.date)}" data-day="${esc(group.date)}">${esc(dayLabel(group.date, today))}</h2>
    <ol class="update-list">
      ${group.rows.map(({ novel, chapter, date }) => `<li>
        <a class="update-row" href="${chapter.href}">
          <span class="update-row__cover">${coverMarkup({ novel, mini: true })}</span>
          <span class="update-row__body">
            <span class="update-row__novel">${esc(novel.title)}</span>
            <span class="update-row__chapter">${esc(chapterLabel(chapter.number))} — ${esc(chapterTitle(chapter))}</span>
          </span>
        </a>
      </li>`).join('\n      ')}
    </ol>
  </section>`).join('\n  ');

  const main = `${siteHead({ site, active: 'updates' })}
<main class="wrap wrap--updates">
  <section class="library-head">
    <h1>آخر التحديثات</h1>
    <p class="library-lede">آخر الفصول اللي نزلت، الأحدث الأول.</p>
    <p class="library-count">${esc(chapterCount(rows.length))}</p>
  </section>
  ${rows.length ? body : '<div class="empty"><p>مفيش فصول نزلت لسه.</p></div>'}
</main>
${siteFoot({ site })}
${bottomNav({ active: 'updates' })}`;

  return shell({
    title: `آخر التحديثات — ${site}`,
    description: 'آخر الفصول اللي نزلت على الموقع.',
    bodyClass: 'page-updates', main, scripts: ['site.js'], stamp, novels,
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
  return `<section class="block" aria-labelledby="similar-title">
    <div class="block__head">
      <h2 id="similar-title">روايات شبهها</h2>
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

  const main = `${siteHead({ site, active: 'library' })}
<main class="wrap">
  <a class="back-link" href="/">${ICONS.prev}<span>كل الروايات</span></a>

  <section class="hero">
    <div class="hero__cover">${coverMarkup({ novel })}</div>
    <div class="hero__body">
      <h1 class="hero__title${novel.title.length > 20 ? ' hero__title--long' : ''}">${esc(novel.title)}</h1>
      ${novel.originalTitle ? `<p class="hero__original" lang="en" dir="ltr">${esc(novel.originalTitle)}</p>` : ''}
      ${novel.author ? `<p class="hero__author">${esc(novel.author)}</p>` : ''}
      <div class="hero__lede">${proseMarkup(novel.description)}</div>
      ${novel.source ? `<p class="hero__source">${esc(novel.source.note)} — <a href="${esc(novel.source.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(novel.source.label)}</a></p>` : ''}
      ${metaLine({ novel })}
      ${(novel.tags || []).length ? `<p class="hero__tags">${novel.tags.map((tag) => `<a class="hero__tag" href="/?tag=${encodeURIComponent(tag)}">${esc(tag)}</a>`).join('')}</p>` : ''}
      <div class="actions">
        ${first ? `<a class="btn btn--primary" href="${first.href}">ابدأ القراءة</a>` : ''}
        <a class="btn" href="${novel.chaptersHref}">الفصول</a>
        <button class="btn btn--icon" type="button" data-share aria-label="شير الرواية">${ICONS.share}<span data-share-label>شير</span></button>
      </div>
    </div>
  </section>

  ${resumeCard({ scope: novel.slug })}

  <section class="block" aria-labelledby="chapters-title">
    <div class="block__head">
      <h2 id="chapters-title">الفصول</h2>
      <span class="block__count">${esc(chapterCount(novel.chapters.length))}</span>
    </div>
    <ol class="chapter-list">
      ${shown.map(chapterRow).join('\n      ')}
    </ol>
    ${more ? `<p class="page-note"><a href="${novel.chaptersHref}">كل الفصول</a></p>` : ''}
  </section>

  ${similarBlock({ novel, novels })}
</main>
${siteFoot({ site })}
${bottomNav({ active: 'library' })}`;

  return shell({
    title: `${novel.title} — ${novel.tagline} · ${site}`,
    description: novel.excerpt,
    bodyClass: 'page-novel', main, scripts: ['site.js'], stamp, novels,
  });
}

export function notFoundPage({ site, novels = [], stamp }) {
  const main = `${siteHead({ site, active: '' })}
<main class="wrap wrap--narrow">
  <header class="page-head">
    <h1>الصفحة دي مش موجودة</h1>
    <p class="page-note">يمكن الرابط قديم، أو فيه غلطة مطبعية.</p>
  </header>
  <div class="actions">
    <a class="btn btn--primary" href="/">كل الروايات</a>
  </div>
</main>
${siteFoot({ site })}`;

  return shell({
    title: `مش موجودة — ${site}`,
    description: 'الصفحة مش موجودة.',
    bodyClass: 'page-404', main, stamp, novels,
  });
}

export function chaptersPage({ site, novels, novel, stamp }) {
  const main = `${siteHead({ site, active: 'library' })}
<main class="wrap wrap--narrow">
  <a class="back-link" href="${novel.href}">${ICONS.prev}<span>${esc(novel.title)}</span></a>
  <header class="page-head">
    <h1>الفصول</h1>
    ${metaLine({ novel })}
  </header>
  <ol class="chapter-list chapter-list--full">
    ${novel.chapters.map(chapterRow).join('\n    ')}
  </ol>
  <p class="page-note">${novel.plannedChapters
    ? `${esc(chapterCount(novel.chapters.length))} من ${novel.plannedChapters}. الباقي بينزل هنا أول ما يخلص.`
    : `${esc(chapterCount(novel.chapters.length))}. الباقي بينزل هنا أول ما يخلص.`}</p>
</main>
${siteFoot({ site })}
${bottomNav({ active: 'library' })}`;

  return shell({
    title: `الفصول — ${novel.title} · ${site}`,
    description: `كل فصول رواية ${novel.title}.`,
    bodyClass: 'page-chapters', main, scripts: ['site.js'], stamp, novels,
  });
}

function readerPanel() {
  return `<aside class="panel" id="panel" role="dialog" tabindex="-1" aria-labelledby="panel-title" aria-hidden="true">
  <div class="panel__head">
    <h2 id="panel-title">إعدادات القراءة</h2>
    <button class="icon-btn" type="button" id="panel-close" aria-label="اقفل الإعدادات">${ICONS.close}</button>
  </div>
  <div class="panel__body">
    <div class="field">
      <div class="field__head"><span>حجم الخط</span><output id="size-out" for="size">20</output></div>
      <div class="field__row">
        <button class="step" type="button" id="size-down" aria-label="صغّر الخط">أ−</button>
        <input type="range" id="size" min="17" max="30" step="1" value="20" aria-label="حجم الخط">
        <button class="step" type="button" id="size-up" aria-label="كبّر الخط">أ+</button>
      </div>
    </div>
    <div class="field">
      <div class="field__head"><span>ارتفاع السطر</span><output id="lh-out" for="lh">1.95</output></div>
      <input type="range" id="lh" min="1.6" max="2.4" step="0.05" value="1.95" aria-label="ارتفاع السطر">
    </div>
    <div class="field">
      <div class="field__head"><span>عرض الصفحة</span></div>
      <div class="chips" id="width-chips">
        <button type="button" data-width="narrow">ضيق</button>
        <button type="button" data-width="normal">متوسط</button>
        <button type="button" data-width="wide">واسع</button>
      </div>
    </div>
    <div class="field">
      <div class="field__head"><span>الخط</span></div>
      <div class="chips" id="font-chips">
        <button type="button" data-font="naskh">نسخ</button>
        <button type="button" data-font="kufi">كوفي</button>
      </div>
    </div>
    <div class="field">
      <div class="field__head"><span>الوضع</span></div>
      <div class="chips" id="theme-chips">
        <button type="button" data-theme="light">نهاري</button>
        <button type="button" data-theme="dark">ليلي</button>
        <button type="button" data-theme="sepia">سيبيا</button>
      </div>
    </div>
    <div class="field">
      <div class="field__head"><span>ضبط النص</span></div>
      <div class="chips" id="justify-chips">
        <button type="button" data-justify="off">عادي</button>
        <button type="button" data-justify="on">ضبط</button>
      </div>
    </div>
    <button class="btn btn--ghost" type="button" id="reset">إرجاع الإعدادات</button>
    <a class="btn btn--ghost" href="/logout">خروج من الموقع</a>
  </div>
</aside>`;
}

// فهرس الفصول: شيت من تحت بيوصلك لأي فصل من غير ما تسيب القارئ
function chapterSheet({ novel, chapter }) {
  return `<div class="sheet" id="sheet" hidden>
  <div class="sheet__scrim" data-sheet-close></div>
  <div class="sheet__panel" role="dialog" aria-modal="true" aria-labelledby="sheet-title" aria-hidden="true">
    <span class="sheet__grip" aria-hidden="true"></span>
    <div class="sheet__head">
      <h2 id="sheet-title">كل الفصول</h2>
      <span class="sheet__count">${esc(chapterCount(novel.chapters.length))}</span>
      <button class="icon-btn" type="button" id="sheet-close" aria-label="اقفل فهرس الفصول">${ICONS.close}</button>
    </div>
    <div class="sheet__list" id="sheet-list">
      ${novel.chapters.map((item) => `<a class="sheet__row" href="${item.href}"${item.number === chapter.number ? ' aria-current="page"' : ''}>
        <span class="sheet__num">${item.number}</span>
        <span class="sheet__title">${esc(chapterTitle(item))}</span>
        <span class="sheet__min">${item.minutes} د</span>
      </a>`).join('\n      ')}
    </div>
    <a class="sheet__all" href="${novel.chaptersHref}">صفحة الفصول كاملة</a>
  </div>
</div>`;
}

export function readerPage({ site, novels, novel, chapter, stamp }) {
  const index = novel.chapters.findIndex((c) => c.number === chapter.number);
  const prev = index > 0 ? novel.chapters[index - 1] : null;
  const next = index < novel.chapters.length - 1 ? novel.chapters[index + 1] : null;
  const label = chapterLabel(chapter.number);

  const navLink = (target, dir) => target
    ? `<a class="btn btn--nav" href="${target.href}" rel="${dir === 'prev' ? 'prev' : 'next'}">
        <span class="btn--nav__icon">${dir === 'prev' ? ICONS.next : ICONS.prev}</span>
        <span class="btn--nav__text"><small>${dir === 'prev' ? 'اللي قبله' : 'اللي بعده'}</small><strong>${esc(chapterTitle(target))}</strong></span>
      </a>`
    : `<span class="btn btn--nav is-disabled" aria-disabled="true">
        <span class="btn--nav__text"><small>${dir === 'prev' ? 'اللي قبله' : 'اللي بعده'}</small><strong>${dir === 'prev' ? 'ده أول فصل' : 'لسه بينزل'}</strong></span>
      </span>`;

  const barNav = (target, dir, labelText) => target
    ? `<a class="icon-btn" href="${target.href}" rel="${dir === 'prev' ? 'prev' : 'next'}" aria-label="${labelText}">${dir === 'prev' ? ICONS.prev : ICONS.next}</a>`
    : `<span class="icon-btn is-disabled" aria-hidden="true">${dir === 'prev' ? ICONS.prev : ICONS.next}</span>`;

  const main = `<header class="reader-bar">
  <div class="reader-bar__side">
    <button class="icon-btn" type="button" id="sheet-open" aria-controls="sheet" aria-expanded="false" aria-label="فهرس الفصول">${ICONS.list}</button>
  </div>
  <div class="reader-bar__mid">
    <span class="reader-bar__title">${esc(novel.title)}</span>
    <span class="reader-bar__chapter">${esc(label)}</span>
    <span class="reader-bar__pct" id="pct" aria-hidden="true">0%</span>
  </div>
  <div class="reader-bar__side reader-bar__side--end">
    ${barNav(prev, 'prev', 'الفصل اللي قبله')}
    ${barNav(next, 'next', 'الفصل اللي بعده')}
    <button class="icon-btn" type="button" id="panel-open" aria-label="إعدادات القراءة" aria-controls="panel" aria-expanded="false">${ICONS.gear}</button>
  </div>
  <div class="reader-bar__progress" aria-hidden="true"><span id="bar"></span></div>
</header>
<main class="reader-main">
  <article class="prose" id="prose">
    <header class="chapter-head">
      <p class="chapter-head__kicker">${esc(label)}</p>
      ${chapter.title ? `<h1>${esc(chapter.title)}</h1>` : ''}
      <p class="chapter-head__meta">${chapter.minutes} دقايق قراءة</p>
    </header>
    ${chapter.paragraphs.map((item) => {
      if (item.break) return '<div class="scene-break" aria-hidden="true"></div>';
      if (item.panel) return statusPanel(item.panel);
      return `<p>${esc(item.text)}</p>`;
    }).join('\n    ')}
  </article>
  <nav class="chapter-nav" aria-label="تنقل بين الفصول">
    ${navLink(prev, 'prev')}
    <a class="btn btn--ghost btn--sm" href="${novel.chaptersHref}">كل الفصول</a>
    ${navLink(next, 'next')}
  </nav>
</main>
<button class="restore" type="button" id="restore" hidden>كمّل من حيث وقفت</button>
${chapterSheet({ novel, chapter })}
${readerPanel()}`;

  return shell({
    title: `${label} — ${novel.title} · ${site}`,
    description: `${label} من رواية ${novel.title}.`,
    bodyClass: 'page-reader',
    bodyAttrs: `data-slug="${esc(novel.slug)}" data-novel="${esc(novel.title)}" data-chapter="${chapter.number}" data-minutes="${chapter.minutes}" data-label="${esc(label)}"`,
    main,
    scripts: ['reader.js'],
    stamp,
    novels,
  });
}
