// صفحة القراءة: إعدادات الخط، شريط التقدّم، حفظ الموضع، ولوحة الإعدادات
(function () {
  'use strict';

  var SETTINGS_KEY = 'abdonovel.settings';
  var RESUME_KEY = 'abdonovel.resume';
  var THEME_KEY = 'abdonovel.theme';

  var DEFAULTS = { size: 20, lh: 1.95, width: 'normal', font: 'naskh', justify: 'off' };

  var root = document.documentElement;
  var body = document.body;
  var prose = document.getElementById('prose');
  var bar = document.getElementById('bar');
  var pct = document.getElementById('pct');
  var panel = document.getElementById('panel');
  var panelOpen = document.getElementById('panel-open');
  var panelClose = document.getElementById('panel-close');
  var sizeInput = document.getElementById('size');
  var sizeOut = document.getElementById('size-out');
  var lhInput = document.getElementById('lh');
  var lhOut = document.getElementById('lh-out');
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

  function applySettings(next) {
    root.style.setProperty('--reading-size', next.size + 'px');
    root.style.setProperty('--reading-lh', String(next.lh));
    prose.dataset.width = next.width;
    prose.dataset.font = next.font;
    prose.dataset.justify = next.justify;

    if (sizeInput) sizeInput.value = String(next.size);
    if (sizeOut) sizeOut.textContent = String(next.size);
    if (lhInput) lhInput.value = String(next.lh);
    if (lhOut) lhOut.textContent = Number(next.lh).toFixed(2);

    pressOnly('width-chips', 'data-width', next.width);
    pressOnly('font-chips', 'data-font', next.font);
    pressOnly('justify-chips', 'data-justify', next.justify);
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
    input.addEventListener('input', function () {
      update({ [key]: transform(Number(input.value)) });
    });
  }

  bindRange(sizeInput, 'size', function (value) { return Math.min(30, Math.max(17, Math.round(value))); });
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
  bindChips('justify-chips', 'data-justify', 'justify');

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
    update({ size: Math.min(30, settings.size + 1) });
  });
  document.getElementById('size-down').addEventListener('click', function () {
    update({ size: Math.max(17, settings.size - 1) });
  });

  if (resetButton) {
    resetButton.addEventListener('click', function () {
      update({ size: DEFAULTS.size, lh: DEFAULTS.lh, width: DEFAULTS.width, font: DEFAULTS.font, justify: DEFAULTS.justify });
    });
  }

  /* ---------- لوحة الإعدادات ---------- */

  function openPanel() {
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    body.classList.add('panel-open');
    panelOpen.setAttribute('aria-expanded', 'true');
    panel.focus();
  }

  function closePanel() {
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    body.classList.remove('panel-open');
    panelOpen.setAttribute('aria-expanded', 'false');
    panelOpen.focus();
  }

  panelOpen.addEventListener('click', openPanel);
  panelClose.addEventListener('click', closePanel);

  document.addEventListener('click', function (event) {
    if (!body.classList.contains('panel-open')) return;
    if (panel.contains(event.target) || panelOpen.contains(event.target)) return;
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
    if (sheetClose) sheetClose.focus();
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
    if (pct) pct.textContent = lastPercent + '%';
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
