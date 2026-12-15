// قوالب HTML: كل الصفحات بتتكتب من هنا. أي نص في الواجهة بيتكتب في الملف ده.
// المسارات كلها من جذر الموقع (بتبدأ بـ /) عشان الصفحات على أعماق مختلفة.

import { esc, formatDate, chapterLabel, chapterTitle, novelCount, chapterCount } from './format.mjs';

const ICONS = {
  moon: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H2.9a2 2 0 1 1 0-4H3a1.7 1.7 0 0 0 1.3-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 4.1V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 11h.1a2 2 0 1 1 0 4H21Z"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

function shell({ title, description, bodyClass, bodyAttrs, main, scripts = [], stamp }) {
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
    <a href="/logout" class="nav-logout">خروج</a>
    ${themeButton()}
  </nav>
</header>`;
}

function siteFoot({ site }) {
  return `<footer class="site-foot">
  <p><span class="brand-latin">${esc(site)}</span> — موقع خاص. مفيش تحليلات ولا تتبع ولا إعلانات.</p>
  <p class="site-foot__links"><a href="/">كل الروايات</a></p>
</footer>`;
}

function coverMarkup({ novel, thumb = false }) {
  const theme = novel.coverTheme ? ` cover--${novel.coverTheme}` : '';
  return `<div class="cover${theme}${thumb ? ' cover--thumb' : ''}" role="img" aria-label="غلاف رواية ${esc(novel.title)}">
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

function novelCard({ novel }) {
  const meta = [chapterCount(novel.chapters.length)];
  if (novel.status) meta.push(novel.status);
  return `<li>
      <a class="novel-card" href="${novel.href}">
        <div class="novel-card__cover">${coverMarkup({ novel, thumb: true })}</div>
        <div class="novel-card__body">
          <span class="novel-card__title">${esc(novel.title)}</span>
          ${novel.author ? `<span class="novel-card__author">${esc(novel.author)}</span>` : ''}
          <span class="novel-card__excerpt">${esc(novel.excerpt)}</span>
          <span class="novel-card__meta">${meta.map((part) => `<span>${esc(part)}</span>`).join('<span aria-hidden="true">·</span>')}</span>
        </div>
        <span class="novel-card__arrow" aria-hidden="true">${ICONS.arrow}</span>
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
  ];
  if (novel.status) parts.push(novel.status);
  return `<p class="meta">${parts.map((part) => `<span>${esc(part)}</span>`).join('<span class="meta__dot" aria-hidden="true">·</span>')}</p>`;
}

export function libraryPage({ site, tagline, novels, stamp }) {
  const totalChapters = novels.reduce((sum, novel) => sum + novel.chapters.length, 0);
  const list = novels.length
    ? `<ol class="novel-list">
    ${novels.map((novel) => novelCard({ novel })).join('\n    ')}
  </ol>`
    : '<div class="empty"><p>مفيش روايات هنا لسه.</p></div>';
  const count = novels.length
    ? `<p class="library-count">${esc(novelCount(novels.length))} · ${esc(chapterCount(totalChapters))}</p>`
    : '';

  const main = `${siteHead({ site, active: 'library' })}
<main class="wrap">
  <section class="library-head">
    <h1>الروايات</h1>
    <p class="library-lede">${esc(tagline)}.</p>
    ${count}
  </section>

  ${resumeCard({ scope: '' })}

  ${list}
</main>
${siteFoot({ site })}`;

  return shell({
    title: `${site} — ${tagline}`,
    description: `${site}: ${tagline}.`,
    bodyClass: 'page-library', main, scripts: ['site.js'], stamp,
  });
}

export function novelPage({ site, novel, stamp }) {
  const first = novel.chapters[0];
  const shown = novel.chapters.slice(0, 5);
  const more = novel.chapters.length > shown.length;

  const main = `${siteHead({ site, active: 'library' })}
<main class="wrap">
  <a class="back-link" href="/">${ICONS.prev}<span>كل الروايات</span></a>

  <section class="hero">
    <div class="hero__cover">${coverMarkup({ novel })}</div>
    <div class="hero__body">
      <h1 class="hero__title">${esc(novel.title)}</h1>
      ${novel.author ? `<p class="hero__author">${esc(novel.author)}</p>` : ''}
      <p class="hero__lede">${esc(novel.description)}</p>
      ${novel.source ? `<p class="hero__source">${esc(novel.source.note)} — <a href="${esc(novel.source.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(novel.source.label)}</a></p>` : ''}
      ${metaLine({ novel })}
      <div class="actions">
        ${first ? `<a class="btn btn--primary" href="${first.href}">ابدأ القراءة</a>` : ''}
        <a class="btn" href="${novel.chaptersHref}">الفصول</a>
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
</main>
${siteFoot({ site })}`;

  return shell({
    title: `${novel.title} — ${novel.tagline} · ${site}`,
    description: novel.excerpt,
    bodyClass: 'page-novel', main, scripts: ['site.js'], stamp,
  });
}

export function notFoundPage({ site, stamp }) {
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
    bodyClass: 'page-404', main, stamp,
  });
}

export function chaptersPage({ site, novel, stamp }) {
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
${siteFoot({ site })}`;

  return shell({
    title: `الفصول — ${novel.title} · ${site}`,
    description: `كل فصول رواية ${novel.title}.`,
    bodyClass: 'page-chapters', main, scripts: ['site.js'], stamp,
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

export function readerPage({ site, novel, chapter, stamp }) {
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
    <a class="icon-btn" href="${novel.chaptersHref}" aria-label="كل الفصول">${ICONS.list}</a>
  </div>
  <div class="reader-bar__mid">
    <span class="reader-bar__title">${esc(novel.title)}</span>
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
    ${chapter.paragraphs.map((item) => (item.break
      ? '<div class="scene-break" aria-hidden="true"></div>'
      : `<p>${esc(item.text)}</p>`)).join('\n    ')}
  </article>
  <nav class="chapter-nav" aria-label="تنقل بين الفصول">
    ${navLink(prev, 'prev')}
    <a class="btn btn--ghost btn--sm" href="${novel.chaptersHref}">كل الفصول</a>
    ${navLink(next, 'next')}
  </nav>
</main>
<button class="restore" type="button" id="restore" hidden>كمّل من حيث وقفت</button>
${readerPanel()}`;

  return shell({
    title: `${label} — ${novel.title} · ${site}`,
    description: `${label} من رواية ${novel.title}.`,
    bodyClass: 'page-reader',
    bodyAttrs: `data-slug="${esc(novel.slug)}" data-novel="${esc(novel.title)}" data-chapter="${chapter.number}" data-minutes="${chapter.minutes}" data-label="${esc(label)}"`,
    main,
    scripts: ['reader.js'],
    stamp,
  });
}
