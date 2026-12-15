// صفحة القراءة: إعدادات الخط، شريط التقدّم، حفظ الموضع، ولوحة الإعدادات
(function () {
  'use strict';

  var SETTINGS_KEY = 'abdonovel.settings';
  var RESUME_KEY = 'abdonovel.resume';
  var THEME_KEY = 'abdonovel.theme';

  var DEFAULTS = { size: 20, lh: 1.95, gap: 1, bright: 100, accent: 'default', width: 'normal', font: 'naskh', align: 'start', progress: 'pct', auto: 'off' };

  var root = document.documentElement;
  var body = document.body;
  var prose = document.getElementById('prose');
  var bar = document.getElementById('bar');
  var pct = document.getElementById('pct');
  var toTop = document.getElementById('to-top');
  var autoTimer = null;
  var panel = document.getElementById('panel');
  var panelOpen = document.getElementById('panel-open');
  var panelClose = document.getElementById('panel-close');
  var sizeInput = document.getElementById('size');
  var sizeOut = document.getElementById('size-out');
  var lhInput = document.getElementById('lh');
  var lhOut = document.getElementById('lh-out');
  var gapInput = document.getElementById('gap');
  var gapOut = document.getElementById('gap-out');
  var brightInput = document.getElementById('bright');
  var brightOut = document.getElementById('bright-out');
  var resetButton = document.getElementById('reset');
  var restoreButton = document.getElementById('restore');
  var sheet = document.getElementById('sheet');
  var sheetPanel = sheet ? sheet.querySelector('.sheet__panel') : null;
  var sheetOpen = document.getElementById('sheet-open');
  var sheetClose = document.getElementById('sheet-close');
  var sheetList = document.getElementById('sheet-list');

  var chapter = Number(body.dataset.chapter || 0);
  var slug = body.dataset.slug || '';
  var novelTitle = body.dataset.novel || '';
  var nextLink = document.querySelector('.chapter-nav .btn--nav[rel="next"]');
  var prevLink = document.querySelector('.chapter-nav .btn--nav[rel="prev"]');

  var ACCENTS = {
    default: 'var(--accent)',
    gold: '#b8892b',
    green: '#3f7d52',
    blue: '#2f6f9f'
  };

  var settings = readSettings();
  applySettings(settings);

  /* ---------- الإعدادات ---------- */

  function readSettings() {
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; } catch (error) { saved = {}; }
    return Object.assign({}, DEFAULTS, saved);
  }

  function writeSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (error) { /* التخزين مقفول */ }
  }

  // تعبئة مسار السلايدر لحد القيمة، عشان «ممتلئ» يبان مش مجرد مقبض
  function paintFill(input) {
    if (!input) return;
    var min = Number(input.min) || 0;
    var max = Number(input.max) || 100;
    var value = Number(input.value);
    var pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--fill', Math.max(0, Math.min(100, pct)) + '%');
  }

  function applySettings(next) {
    root.style.setProperty('--reading-size', next.size + 'px');
    root.style.setProperty('--reading-lh', String(next.lh));
    root.style.setProperty('--reading-gap', String(next.gap) + 'em');
    root.style.setProperty('--reading-brightness', String(next.bright));
    root.style.setProperty('--reader-accent', ACCENTS[next.accent] || 'var(--accent)');
    prose.dataset.width = next.width;
    prose.dataset.font = next.font;
    prose.dataset.align = next.align;

    if (sizeInput) sizeInput.value = String(next.size);
    if (sizeOut) sizeOut.textContent = String(next.size);
    if (lhInput) lhInput.value = String(next.lh);
    if (lhOut) lhOut.textContent = Number(next.lh).toFixed(2);
    if (gapInput) gapInput.value = String(next.gap);
    if (gapOut) gapOut.textContent = Number(next.gap).toFixed(1);
    if (brightInput) brightInput.value = String(next.bright);
    if (brightOut) brightOut.textContent = String(next.bright);
    paintFill(lhInput); paintFill(gapInput); paintFill(brightInput);

    pressOnly('width-chips', 'data-width', next.width);
    pressOnly('font-chips', 'data-font', next.font);
    pressOnly('align-chips', 'data-align', next.align);
    pressOnly('progress-chips', 'data-progress', next.progress);
    pressOnly('auto-chips', 'data-auto', next.auto);
    pressOnly('accent-chips', 'data-accent', next.accent);
    pressOnly('theme-chips', 'data-theme', root.dataset.theme || 'light');
  }

  function pressOnly(containerId, attribute, value) {
    var container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll('button').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute(attribute) === value));
    });
  }

  function update(patch) {
    settings = Object.assign({}, settings, patch);
    applySettings(settings);
    writeSettings();
  }

  function bindRange(input, key, transform) {
    if (!input) return;
    paintFill(input);
    input.addEventListener('input', function () {
      paintFill(input);
      update({ [key]: transform(Number(input.value)) });
    });
  }

  bindRange(sizeInput, 'size', function (value) { return Math.min(40, Math.max(14, Math.round(value))); });
  bindRange(gapInput, 'gap', function (value) { return Math.round(value * 10) / 10; });
  bindRange(brightInput, 'bright', function (value) { return Math.min(100, Math.max(55, Math.round(value))); });
  bindRange(lhInput, 'lh', function (value) { return Math.round(value * 100) / 100; });

  function bindChips(containerId, attribute, key) {
    var container = document.getElementById(containerId);
    if (!container) return;
    container.addEventListener('click', function (event) {
      var button = event.target.closest('button[' + attribute + ']');
      if (!button) return;
      update({ [key]: button.getAttribute(attribute) });
    });
  }

  bindChips('width-chips', 'data-width', 'width');
  bindChips('font-chips', 'data-font', 'font');
  bindChips('align-chips', 'data-align', 'align');
  bindChips('progress-chips', 'data-progress', 'progress');
  bindChips('auto-chips', 'data-auto', 'auto');
  bindChips('accent-chips', 'data-accent', 'accent');

  var themeChips = document.getElementById('theme-chips');
  if (themeChips) {
    themeChips.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-theme]');
      if (!button) return;
      var theme = button.getAttribute('data-theme');
      root.dataset.theme = theme;
      try { localStorage.setItem(THEME_KEY, theme); } catch (error) { /* التخزين مقفول */ }
      pressOnly('theme-chips', 'data-theme', theme);
    });
  }

  document.getElementById('size-up').addEventListener('click', function () {
    update({ size: Math.min(40, settings.size + 1) });
  });
  document.getElementById('size-down').addEventListener('click', function () {
    update({ size: Math.max(14, settings.size - 1) });
  });

  if (resetButton) {
    resetButton.addEventListener('click', function () {
      update({ size: DEFAULTS.size, lh: DEFAULTS.lh, gap: DEFAULTS.gap, bright: DEFAULTS.bright, accent: DEFAULTS.accent, width: DEFAULTS.width, font: DEFAULTS.font, align: DEFAULTS.align, progress: DEFAULTS.progress, auto: DEFAULTS.auto });
    });
  }

  var lastScrollY = window.scrollY;
  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- درج الفصول: انتقال لرقم فصل + ترتيب ---------- */

  var jumpForm = document.getElementById('sheet-jump-form');
  var jump = document.getElementById('sheet-jump');
  var sortButton = sheet ? sheet.querySelector('[data-chapter-sort]') : null;

  if (jumpForm && jump && sheetList) {
    jumpForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var n = parseInt(jump.value, 10);
      if (!n) return;
      var row = sheetList.querySelector('.sheet__row[data-num="' + n + '"]');
      if (row) {
        window.location.href = row.getAttribute('href');
      } else {
        jump.value = '';
        jump.placeholder = 'هذا الفصل غير موجود';
      }
    });
  }

  if (sortButton && sheetList) {
    sortButton.addEventListener('click', function () {
      var asc = sortButton.getAttribute('data-order') !== 'desc';
      var rows = Array.prototype.slice.call(sheetList.querySelectorAll('.sheet__row'));
      rows.reverse().forEach(function (row) { sheetList.appendChild(row); });
      setSortLabel(sortButton, !asc);
    });
  }

  // زر الترتيب: النص والـaria-label الاتنين من نفس حالة data-order
  function setSortLabel(button, asc) {
    button.setAttribute('data-order', asc ? 'asc' : 'desc');
    button.setAttribute('aria-label', 'ترتيب الفصول: ' + (asc ? 'الأقدم أولًا' : 'الأحدث أولًا'));
    var label = button.querySelector('.sort-btn__label');
    if (label) label.textContent = asc ? 'الأقدم أولًا' : 'الأحدث أولًا';
  }

  /* ---------- لوحة الإعدادات ---------- */

  function openPanel() {
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    body.classList.add('panel-open');
    if (panelOpen) panelOpen.setAttribute('aria-expanded', 'true');
    panel.focus();
  }

  function closePanel() {
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    body.classList.remove('panel-open');
    if (panelOpen) {
      panelOpen.setAttribute('aria-expanded', 'false');
      panelOpen.focus();
    }
  }

  if (panelOpen) panelOpen.addEventListener('click', openPanel);
  panelClose.addEventListener('click', closePanel);

  // ضغطة عادية في نص الشاشة (مش على لينك ولا زر) تفتح/تقفل لوحة إعدادات القراءة
  var readerMain = document.querySelector('.reader-main');
  if (readerMain) {
    readerMain.addEventListener('click', function (event) {
      if (event.target.closest('a, button, input, select, label, summary, textarea, .chapter-nav, .chapter-nav__all, .status-panel, .to-top')) return;
      if (body.classList.contains('panel-open')) closePanel();
      else openPanel();
    });
  }

  document.addEventListener('click', function (event) {
    if (!body.classList.contains('panel-open')) return;
    if (panel.contains(event.target)) return;
    if (panelOpen && panelOpen.contains(event.target)) return;
    if (readerMain && readerMain.contains(event.target)) return;
    closePanel();
  });

  /* ---------- فهرس الفصول ---------- */

  function openSheet() {
    if (!sheet || !sheetPanel) return;
    sheet.hidden = false;
    sheetPanel.setAttribute('aria-hidden', 'false');
    body.classList.add('sheet-open');
    if (sheetOpen) sheetOpen.setAttribute('aria-expanded', 'true');
    var current = sheet.querySelector('.sheet__row[aria-current="page"]');
    if (current && sheetList) {
      sheetList.scrollTop = Math.max(0, current.offsetTop - sheetList.clientHeight / 2);
    }
    sheetPanel.focus();
  }

  function closeSheet() {
    if (!sheet || sheet.hidden) return;
    sheet.hidden = true;
    sheetPanel.setAttribute('aria-hidden', 'true');
    body.classList.remove('sheet-open');
    if (sheetOpen) {
      sheetOpen.setAttribute('aria-expanded', 'false');
      sheetOpen.focus();
    }
  }

  if (sheetOpen) sheetOpen.addEventListener('click', openSheet);
  if (sheetClose) sheetClose.addEventListener('click', closeSheet);
  if (sheet) {
    sheet.querySelectorAll('[data-sheet-close]').forEach(function (node) {
      node.addEventListener('click', closeSheet);
    });
  }

  /* ---------- شريط التقدّم وحفظ الموضع ---------- */

  var lastPercent = 0;
  var saveTimer = null;
  var ticking = false;

  function measure() {
    var rect = prose.getBoundingClientRect();
    var top = rect.top + window.scrollY;
    var travel = Math.max(1, rect.height - window.innerHeight);
    var percent = Math.round(((window.scrollY - top) / travel) * 100);
    lastPercent = Math.max(0, Math.min(100, percent));
    if (bar) bar.style.width = lastPercent + '%';
    if (pct) pct.textContent = settings.progress === 'chapter' ? 'فصل ' + chapter : lastPercent + '%';
    if (toTop) {
      var y = window.scrollY;
      var goingUp = y < lastScrollY - 4;
      toTop.hidden = y < 400 || goingUp;
      lastScrollY = y;
    }
    // الفصل التالي تلقائي: لما توصل آخر الفصل ونست شوية
    if (settings.auto === 'next' && nextLink && lastPercent >= 96 && !autoTimer) {
      autoTimer = window.setTimeout(function () { window.location.href = nextLink.getAttribute('href'); }, 4000);
    }
  }

  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = window.setTimeout(function () {
      saveTimer = null;
      savePosition();
    }, 500);
  }

  function savePosition() {
    var payload = {
      slug: slug,
      title: novelTitle,
      chapter: chapter,
      href: location.pathname,
      label: body.dataset.label || '',
      percent: lastPercent,
      y: Math.round(window.scrollY),
      updated: Date.now(),
    };
    try { localStorage.setItem(RESUME_KEY, JSON.stringify(payload)); } catch (error) { /* التخزين مقفول */ }
  }

  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      ticking = false;
      measure();
      scheduleSave();
    });
  }, { passive: true });

  window.addEventListener('pagehide', savePosition);

  measure();

  /* ---------- «كمّل من حيث وقفت» ---------- */

  function readPosition() {
    try { return JSON.parse(localStorage.getItem(RESUME_KEY) || 'null'); } catch (error) { return null; }
  }

  if (restoreButton) {
    var saved = readPosition();
    var sameChapter = saved && saved.slug === slug && saved.chapter === chapter;
    var worthRestoring = sameChapter && saved.y > 200 && saved.percent >= 3 && saved.percent <= 97;

    if (worthRestoring) {
      restoreButton.hidden = false;
      restoreButton.addEventListener('click', function () {
        window.scrollTo({ top: saved.y, behavior: 'smooth' });
        restoreButton.hidden = true;
      });
    }
    window.addEventListener('scroll', function () {
      if (!restoreButton.hidden && window.scrollY > 60) restoreButton.hidden = true;
    }, { passive: true });
  }

  /* ---------- الكيبورد ---------- */

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && sheet && !sheet.hidden) {
      closeSheet();
      return;
    }
    if (event.key === 'Escape' && body.classList.contains('panel-open')) {
      closePanel();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    var tag = (event.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    // في العربي «التالي» على الشمال: السهم الشمال يكمّل، واليمين يرجع
    if (event.key === 'ArrowLeft' && nextLink) {
      location.href = nextLink.href;
    } else if (event.key === 'ArrowRight' && prevLink) {
      location.href = prevLink.href;
    }
  });
})();
