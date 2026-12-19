// صفحة القراءة: إعدادات العرض، شريط التقدّم، حفظ الموضع، التنقل أوفلاين، ولوحة الإعدادات
(function () {
  'use strict';

  var SETTINGS_KEY = 'abdonovel.settings';
  var RESUME_KEY = 'abdonovel.resume';
  var THEME_KEY = 'abdonovel.theme';

  // أوضاع القراءة الأربعة + «افتراضي» للون (معناه لون الموقع حسب الوضع)
  var THEMES = ['white', 'wood', 'warm', 'dark'];
  var LEGACY_THEMES = { light: 'wood', sepia: 'warm' };

  var DEFAULTS = {
    size: 18, lh: 1.9, gap: 1, indent: 0, bright: 100,
    font: 'naskh', width: 'normal', pad: 'normal', align: 'start', progress: 'pct', auto: 'off',
    btn: '', text: ''
  };

  var root = document.documentElement;
  var body = document.body;
  var prose = document.getElementById('prose');
  var bar = document.getElementById('bar');
  var readerBar = document.getElementById('reader-bar');
  var pillPct = document.getElementById('pill-pct');
  var panelPct = document.getElementById('panel-pct');
  var panelProgress = document.getElementById('panel-progress');
  var sizeDots = document.getElementById('size-dots');
  var autoNext = document.getElementById('auto-next');
  var picoComments = document.getElementById('pico-comments');
  var ppreview = document.getElementById('ppreview');
  var toTop = document.getElementById('to-top');
  var autoTimer = null;
  var panel = document.getElementById('panel');
  var panelClose = document.getElementById('panel-close');
  var panelDone = document.getElementById('panel-done');
  var sizeInput = document.getElementById('size');
  var sizeOut = document.getElementById('size-out');
  var lhInput = document.getElementById('lh');
  var lhOut = document.getElementById('lh-out');
  var gapInput = document.getElementById('gap');
  var gapOut = document.getElementById('gap-out');
  var indentInput = document.getElementById('indent');
  var indentOut = document.getElementById('indent-out');
  var brightInput = document.getElementById('bright');
  var speedInput = document.getElementById('scroll-speed');
  var brightOut = document.getElementById('bright-out');
  var resetButton = document.getElementById('reset');
  var restoreButton = document.getElementById('restore');
  var restoreWrap = document.getElementById('restore-wrap');
  var restoreClose = document.getElementById('restore-close');
  var offlineNote = document.getElementById('offline-note');
  var sheet = document.getElementById('sheet');
  var sheetPanel = sheet ? sheet.querySelector('.sheet__panel') : null;
  var sheetOpens = document.querySelectorAll('[data-sheet-open]');
  var sheetClose = document.getElementById('sheet-close');
  var sheetList = document.getElementById('sheet-list');
  var picoChapters = document.getElementById('pico-chapters');
  var picoDark = document.getElementById('pico-dark');

  var chapter = Number(body.dataset.chapter || 0);
  var slug = body.dataset.slug || '';
  var novelTitle = body.dataset.novel || '';
  var nextLink = document.querySelector('.rhead__nav [rel="next"]');
  var prevLink = document.querySelector('.rhead__nav [rel="prev"]');

  var settings = readSettings();
  applySettings(settings);

  /* ---------- الإعدادات ---------- */

  function readSettings() {
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; } catch (error) { saved = {}; }
    var merged = Object.assign({}, DEFAULTS, saved);
    // المقاس المسموح 14–30، والافتراضي 18 (طلب المالك)
    merged.size = Math.min(30, Math.max(14, Math.round(Number(merged.size) || DEFAULTS.size)));
    // قيم النسخة القديمة: لون التمييز كان اسم (default/gold/green/blue) — بقى «افتراضي»
    if (['default', 'gold', 'green', 'blue', 'auto'].indexOf(merged.btn) >= 0) merged.btn = '';
    if (['default', 'gold', 'green', 'blue', 'auto'].indexOf(merged.text) >= 0) merged.text = '';
    if (!(Number(merged.indent) >= 0)) merged.indent = DEFAULTS.indent;
    return merged;
  }

  function writeSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (error) { /* التخزين مقفول */ }
  }

  function currentTheme() {
    var theme = root.dataset.theme;
    if (LEGACY_THEMES[theme]) return LEGACY_THEMES[theme];
    return THEMES.indexOf(theme) >= 0 ? theme : 'wood';
  }

  // تعبئة مسار السلايدر لحد القيمة، عشان «ممتلئ» يبان مش مجرد مقبض
  function paintFill(input) {
    if (!input) return;
    var min = Number(input.min) || 0;
    var max = Number(input.max) || 100;
    var value = Number(input.value);
    var percent = max > min ? ((value - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--fill', Math.max(0, Math.min(100, percent)) + '%');
  }

  // الدرجة الأفتح لنفس اللون (محسوبة في القالب) — للوضع الغامق
  function darkVariant(hex) {
    var dot = document.querySelector('[data-text="' + hex + '"]');
    return dot && dot.dataset.dark ? dot.dataset.dark : hex;
  }

  function applySettings(next) {
    root.style.setProperty('--reading-size', next.size + 'px');
    root.style.setProperty('--reading-lh', String(next.lh));
    root.style.setProperty('--reading-gap', String(next.gap) + 'em');
    root.style.setProperty('--reading-indent', String(next.indent) + 'em');
    root.style.setProperty('--reading-brightness', String(next.bright));
    // لون الأزرار: «افتراضي» = لون الموقع، وغيره من ألوان فونيكس الـ12
    root.style.setProperty('--reader-accent-raw', next.btn ? next.btn : 'var(--accent)');
    // لون النص: في الغامق بنستخدم الدرجة الأفتح من نفس اللون عشان يفضل مقروء
    var textBase = next.text ? (currentTheme() === 'dark' ? darkVariant(next.text) : next.text) : 'var(--ink)';
    root.style.setProperty('--reader-ink', 'color-mix(in srgb, ' + textBase + ' ' + next.bright + '%, var(--paper))');

    prose.dataset.width = next.width;
    prose.dataset.pad = next.pad || 'normal';
    // نفس عرض عمود القراءة بيتاح للشريط فوق عشان سطر التنقل يمشي على حرف النص
    root.style.setProperty('--reading-col', next.width === 'narrow' ? '32rem' : (next.width === 'wide' ? '46rem' : 'var(--reading-width)'));
    prose.dataset.font = next.font;
    prose.dataset.align = next.align;
    if (ppreview) ppreview.dataset.font = next.font;

    if (sizeInput) sizeInput.value = String(next.size);
    if (sizeOut) sizeOut.textContent = String(next.size);
    if (lhInput) lhInput.value = String(next.lh);
    if (lhOut) lhOut.textContent = Number(next.lh).toFixed(2);
    if (gapInput) gapInput.value = String(next.gap);
    if (gapOut) gapOut.textContent = Number(next.gap).toFixed(1);
    if (indentInput) indentInput.value = String(next.indent);
    if (indentOut) indentOut.textContent = Number(next.indent).toFixed(1);
    if (brightInput) brightInput.value = String(next.bright);
    if (brightOut) brightOut.textContent = String(next.bright);
    paintFill(sizeInput); paintFill(lhInput); paintFill(gapInput); paintFill(indentInput); paintFill(brightInput); paintFill(speedInput);

    pressOnly('width-chips', 'data-width', next.width);
    pressOnly('pad-chips', 'data-pad', next.pad || 'normal');
    pressOnly('font-chips', 'data-font', next.font);
    pressOnly('align-chips', 'data-align', next.align);
    pressOnly('progress-chips', 'data-progress', next.progress);
    // تغيير «نسبة/رقم الفصل» كان مابيبانش غير بعد التمرير — بنعيد القياس فورًا
    if (typeof measure === 'function') measure();
    pressOnly('auto-chips', 'data-auto', next.auto);
    pressOnly('size-dots', 'data-size', String(next.size));
    if (autoNext) autoNext.setAttribute('aria-pressed', String(next.auto === 'next'));
    pressOnly('btn-chips', 'data-btn', next.btn);
    pressOnly('text-chips', 'data-text', next.text);
    pressOnly('theme-chips', 'data-theme', root.dataset.themeChoice || currentTheme());
    if (picoDark) picoDark.setAttribute('aria-pressed', currentTheme() === 'dark' ? 'true' : 'false');
  }

  function pressOnly(containerId, attribute, value) {
    var container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll('button').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute(attribute) === value));
    });
  }

  function update(patch, fromAccount) {
    settings = Object.assign({}, settings, patch);
    applySettings(settings);
    writeSettings();
    // المقاس والمحاذاة بيتحفظوا على الحساب كمان (لو فيه تسجيل دخول)
    if (!fromAccount && window.FoxPrefs) {
      var prefs = {};
      ['size', 'align', 'font', 'lh', 'gap', 'indent', 'bright', 'speed', 'width', 'pad'].forEach(function (key) {
        if (patch[key] !== undefined) prefs[key] = settings[key];
      });
      if (Object.keys(prefs).length) window.FoxPrefs.save(prefs);
    }
  }

  function bindRange(input, key, transform) {
    if (!input) return;
    paintFill(input);
    input.addEventListener('input', function () {
      paintFill(input);
      update({ [key]: transform(Number(input.value)) });
    });
  }

  bindRange(sizeInput, 'size', function (value) { return Math.min(30, Math.max(14, Math.round(value))); });
  bindRange(gapInput, 'gap', function (value) { return Math.round(value * 10) / 10; });
  bindRange(indentInput, 'indent', function (value) { return Math.round(value * 10) / 10; });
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

  // مقاسات الخط المرقّمة: الضغطة بتحدّث نفس الـinput المخفي عشان كل الحسابات تفضل في مكان واحد
  if (sizeDots) {
    sizeDots.addEventListener('click', function (event) {
      var dot = event.target.closest('[data-size]');
      if (!dot) return;
      sizeInput.value = dot.getAttribute('data-size');
      sizeInput.dispatchEvent(new Event('input'));
    });
  }

  if (autoNext) {
    autoNext.addEventListener('click', function () {
      update({ auto: settings.auto === 'next' ? 'off' : 'next' });
    });
  }

  // أيقونة التعليقات في اللوحة: تقفل اللوحة وتنزّل لصندوق التعليقات
  if (picoComments) {
    picoComments.addEventListener('click', function () {
      closePanel();
      var box = document.getElementById('comments');
      if (!box) return;
      var smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // الهيدر ملزوق فوق، فبننزّل بمقدار ارتفاعه عشان الصندوق ما يغطّيهوش
      var headH = readerBar ? readerBar.getBoundingClientRect().height : 0;
      var top = box.getBoundingClientRect().top + window.scrollY - headH - 8;
      window.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  bindChips('width-chips', 'data-width', 'width');
  bindChips('pad-chips', 'data-pad', 'pad');
  bindChips('font-chips', 'data-font', 'font');
  bindChips('align-chips', 'data-align', 'align');
  (function () {
    // مؤشر التقدم: النسبة ورقم الفصل مستقلين وشغالين مع بعض (both / pct / chapter / none)
    var box = document.getElementById('progress-chips');
    if (!box) return;
    function flags(value) {
      return { pct: value === 'pct' || value === 'both', chapter: value === 'chapter' || value === 'both' };
    }
    function valueOf(f) {
      if (f.pct && f.chapter) return 'both';
      if (f.pct) return 'pct';
      if (f.chapter) return 'chapter';
      return 'none';
    }
    function paint(value) {
      var f = flags(value);
      box.querySelectorAll('button[data-progress]').forEach(function (button) {
        var key = button.getAttribute('data-progress');
        button.setAttribute('aria-pressed', String(key === 'pct' ? f.pct : f.chapter));
      });
    }
    paint(settings.progress || 'pct');
    box.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-progress]');
      if (!button) return;
      var key = button.getAttribute('data-progress');
      var f = flags(settings.progress || 'pct');
      if (key === 'pct') f.pct = !f.pct; else f.chapter = !f.chapter;
      var next = valueOf(f);
      update({ progress: next });
      paint(next);
    });
  })();
  bindChips('auto-chips', 'data-auto', 'auto');
  bindChips('btn-chips', 'data-btn', 'btn');
  bindChips('text-chips', 'data-text', 'text');

  // قفل النسخ/التحديد بره نص الفصل (في التطبيق المثبّت بس) — JS بدل CSS عشان السكرول ما يتأثرش
  (function () {
    var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    if (!standalone) return;
    function allowed(node) {
      return !!(node && node.closest && node.closest('.prose, input, textarea, [contenteditable], .cform'));
    }
    document.addEventListener('selectstart', function (event) {
      if (!allowed(event.target)) event.preventDefault();
    }, true);
    document.addEventListener('copy', function (event) {
      if (!allowed(event.target)) event.preventDefault();
    }, true);
  })();

  /* ---------- أوضاع القراءة الأربعة ---------- */

  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  function systemTheme() { return darkQuery.matches ? 'dark' : 'wood'; }

  function setTheme(theme, fromAccount) {
    // «النظام» بيتبع إعداد الجهاز، والباقي أوضاع ثابتة
    var resolved = theme === 'system' ? systemTheme() : theme;
    if (THEMES.indexOf(resolved) < 0) return;
    root.dataset.theme = resolved;
    root.dataset.themeChoice = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch (error) { /* التخزين مقفول */ }
    if (!fromAccount && window.FoxPrefs) window.FoxPrefs.save({ theme: theme });
    pressOnly('theme-chips', 'data-theme', theme);
    if (picoDark) picoDark.setAttribute('aria-pressed', resolved === 'dark' ? 'true' : 'false');
    // لون النص بيعتمد على الوضع، فبنعيد التطبيق لو كان «النظام» واتغيّر
    if (theme === 'system') applySettings(settings);
  }

  // لو المستخدم مختار «النظام» والجهاز غيّر وضعه، الصفحة بتتغيّر معاه
  darkQuery.addEventListener('change', function () {
    if (root.dataset.themeChoice === 'system') setTheme('system');
  });

  // زرار الوضع الليلي في هيدر القارئ: site.js مش متحمّل هنا، فبنربطه بنفس منطق الموقع
  document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      var LAST_LIGHT = 'abdonovel.theme.lastlight';
      if (root.dataset.theme === 'dark') {
        var keep = '';
        try { keep = localStorage.getItem(LAST_LIGHT) || ''; } catch (error) { keep = ''; }
        if (THEMES.indexOf(keep) < 0 || keep === 'dark') keep = 'wood';
        setTheme(keep);
        return;
      }
      var choice = root.dataset.themeChoice || root.dataset.theme || 'wood';
      try { localStorage.setItem(LAST_LIGHT, choice === 'dark' ? 'wood' : choice); } catch (error) { /* مقفول */ }
      setTheme('dark');
    });
  });

  var themeChips = document.getElementById('theme-chips');
  if (themeChips) {
    themeChips.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-theme]');
      if (!button) return;
      setTheme(button.getAttribute('data-theme'));
    });
  }

  // إعدادات الحساب: المقاس والمحاذاة والوضع بتترجع من الحساب على أي جهاز
  if (window.FoxPrefs) {
    window.FoxPrefs.on(function (patch) {
      if (!patch) return;
      var next = {};
      if (patch.size !== undefined) next.size = Math.min(30, Math.max(14, Math.round(Number(patch.size) || DEFAULTS.size)));
      if (patch.align !== undefined) next.align = patch.align;
      ['font', 'lh', 'gap', 'indent', 'bright', 'speed', 'width', 'pad'].forEach(function (key) {
        if (patch[key] !== undefined && patch[key] !== null) next[key] = patch[key];
      });
      if (Object.keys(next).length) update(next, true);
      if (patch.theme) setTheme(patch.theme, true);
    });
    window.FoxPrefs.pull();
  }

  if (picoDark) {
    picoDark.addEventListener('click', function () {
      var theme = currentTheme();
      setTheme(theme === 'dark' ? (settings.lastLight || 'wood') : 'dark');
      if (theme !== 'dark') settings = Object.assign({}, settings, { lastLight: theme });
    });
  }

  var sizeUp = document.getElementById('size-up');
  var sizeDown = document.getElementById('size-down');
  if (sizeUp) {
    sizeUp.addEventListener('click', function () {
      update({ size: Math.min(30, settings.size + 1) });
    });
  }
  if (sizeDown) {
    sizeDown.addEventListener('click', function () {
      update({ size: Math.max(14, settings.size - 1) });
    });
  }

  if (resetButton) {
    resetButton.addEventListener('click', function () {
      update(Object.assign({}, DEFAULTS));
      setTheme('wood');
    });
  }

  var lastScrollY = window.scrollY;
  // زر «للأعلى» يختفي لما شريط التنقل اللي آخر الفصل يبان، عشان ما يركبش عليه
  var bottomNavInView = false;
  var bottomNav = document.querySelector('.rhead__nav--bottom');
  if (bottomNav && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      bottomNavInView = entries[0].isIntersecting;
      if (bottomNavInView && toTop) toTop.hidden = true;
    }, { threshold: 0.2 }).observe(bottomNav);
  }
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
        jump.placeholder = 'الفصل ده مش موجود';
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
    if (panelBody) { panelBody.scrollTop = 0; syncPanelFade(); }
    panel.setAttribute('aria-hidden', 'false');
    body.classList.add('panel-open');
    panel.focus();
  }

  function closePanel() {
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    body.classList.remove('panel-open');
  }

  // قايمة الموقع في هيدر القارئ: بتفتح من زرار صغير، وجواها «إعدادات القراءة»
  var menuBtn = document.getElementById('rhead-menu-btn');
  var menu = document.getElementById('rhead-menu');

  function closeMenu() {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }

  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function (event) {
      event.stopPropagation();
      var opening = menu.hidden;
      menu.hidden = !opening;
      menuBtn.setAttribute('aria-expanded', String(opening));
    });
    document.addEventListener('click', function (event) {
      if (menu.hidden) return;
      if (event.target.closest('#rhead-menu, #rhead-menu-btn')) return;
      closeMenu();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || menu.hidden) return;
      closeMenu();
      menuBtn.focus();
    });
  }

  // إعدادات القراءة بقت تفتح من فهرس الفصول (زرار الجير جوه الشيت)
  var sheetSettings = document.getElementById('sheet-settings');
  if (sheetSettings) {
    sheetSettings.addEventListener('click', function (event) {
      event.stopPropagation();
      if (typeof closeSheet === 'function') closeSheet();
      openPanel();
    });
  }

  // مؤشر «فيه محتوى تحت» في اللوحة: بيظهر بس لو فيه سكرول
  var panelBody = panel ? panel.querySelector('.panel__body') : null;
  function syncPanelFade() {
    if (!panelBody) return;
    var more = panelBody.scrollHeight - panelBody.scrollTop - panelBody.clientHeight > 8;
    panel.classList.toggle('panel--more', more);
  }
  if (panelBody) panelBody.addEventListener('scroll', syncPanelFade, { passive: true });

  if (panelClose) panelClose.addEventListener('click', closePanel);
  if (panelDone) panelDone.addEventListener('click', closePanel);

  // ضغطة عادية في نص الشاشة (مش على لينك ولا زر) تفتح/تقفل لوحة إعدادات القراءة
  var readerMain = document.querySelector('.reader-main');
  if (readerMain) {
    // الضغطة اللي بيفتح بيها اللوحة لازم تبقى «ضغطة» فعلًا: مش سحب على الكلام (تحديد نص)
    // ومش بعد ما المستخدم علّم على كلام — وإلا التحديد بيضيع واللوحة بتفتح غصب عنه.
    var tapStart = null;
    var tapStartAt = 0;
    readerMain.addEventListener('pointerdown', function (event) {
      tapStart = { x: event.clientX, y: event.clientY };
      tapStartAt = Date.now();
    });
    readerMain.addEventListener('click', function (event) {
      if (event.target.closest('a, button, input, select, label, summary, textarea, mark.hl, .hl-actions, .chapter-nav, .chapter-nav__all, .status-panel, .to-top, .offline-note, #comments, [data-comments], .comments, .cform, .sw-update')) return;
      var start = tapStart;
      tapStart = null;
      // ضغطة مطوّلة (أو ضغطة ورا تحديد لسه حاصل) مش «ضغطة» تفتح اللوحة —
      // وإلا التحديد بيتلغى واللوحة بتفتح فوق الكلام
      if (tapStartAt && Date.now() - tapStartAt > 350) return;
      if (lastSelectionAt && Date.now() - lastSelectionAt < 900) return;
      var selection = window.getSelection();
      if (selection && !selection.isCollapsed) return;
      if (start && Math.abs(event.clientX - start.x) + Math.abs(event.clientY - start.y) > 8) return;
      if (body.classList.contains('panel-open')) closePanel();
      else openPanel();
    });
  }

  document.addEventListener('click', function (event) {
    if (!body.classList.contains('panel-open')) return;
    if (panel.contains(event.target)) return;
    if (readerMain && readerMain.contains(event.target)) return;
    closePanel();
  });

  /* ---------- فهرس الفصول ---------- */

  // صفوف الفهرس بتتبني من JSON مرة واحدة عند أول فتح — مش في HTML كل فصل
  var sheetIndex = null;
  function buildSheetRows() {
    if (!sheetList || sheetList.children.length) return;
    if (sheetIndex === null) {
      var node = document.getElementById('sheet-index');
      try { sheetIndex = node ? JSON.parse(node.textContent) : []; } catch (error) { sheetIndex = []; }
    }
    sheetIndex.forEach(function (row) {
      var link = document.createElement('a');
      link.className = 'sheet__row';
      link.href = row[1];
      link.setAttribute('data-num', String(row[0]));
      if (row[3]) link.setAttribute('aria-current', 'page');
      var num = document.createElement('span');
      num.className = 'sheet__num';
      num.textContent = String(row[0]);
      var title = document.createElement('span');
      title.className = 'sheet__title';
      title.textContent = row[2];
      link.appendChild(num);
      link.appendChild(title);
      sheetList.appendChild(link);
    });
  }

  function openSheet() {
    if (!sheet || !sheetPanel) return;
    buildSheetRows();
    if (body.classList.contains('panel-open')) closePanel();
    sheet.hidden = false;
    sheetPanel.setAttribute('aria-hidden', 'false');
    body.classList.add('sheet-open');
    sheetOpens.forEach(function (node) { node.setAttribute('aria-expanded', 'true'); });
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
    sheetOpens.forEach(function (node) { node.setAttribute('aria-expanded', 'false'); });
  }

  sheetOpens.forEach(function (node) { node.addEventListener('click', openSheet); });
  if (picoChapters) picoChapters.addEventListener('click', openSheet);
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
    // قبل ما الصفحة تترسم بالكامل الارتفاع بيبقى صغير — منحسبش نسبة غلط
    var percent = travel < 200 ? 0 : Math.round(((window.scrollY - top) / travel) * 100);
    lastPercent = Math.max(0, Math.min(100, percent));
    if (bar) bar.style.width = lastPercent + '%';
    if (pillPct) {
      // النسبة ورقم الفصل بيشتغلوا مع بعض
      var chapterNo = body.getAttribute('data-chapter') || '';
      var p = settings.progress || 'pct';
      var showPct = p === 'pct' || p === 'both';
      var showChapter = p === 'chapter' || p === 'both';
      var bits = [];
      if (showChapter && chapterNo) bits.push('فصل ' + chapterNo);
      if (showPct) bits.push(lastPercent + '%');
      pillPct.textContent = bits.join(' · ');
    }
    if (panelPct) panelPct.textContent = lastPercent + '%';
    if (panelProgress) panelProgress.style.width = lastPercent + '%';
    if (toTop) {
      var y = window.scrollY;
      var goingUp = y < lastScrollY - 4;
      toTop.hidden = y < 400 || goingUp || bottomNavInView;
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

  var lastPositionPost = 0;

  // الموضع جوه الفصل على الحساب كمان — طلب واحد كل 10 ثواني بالكتير
  function pushPosition(payload) {
    var at = Date.now();
    if (at - lastPositionPost < 10000) return;
    lastPositionPost = at;
    try {
      fetch('/api/position', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ novel: payload.slug, chapter: payload.chapter, percent: payload.percent, para: payload.pIndex }),
        keepalive: true,
      }).catch(function () { /* أوفلاين */ });
    } catch (error) { /* مفيش fetch */ }
  }

  function savePosition() {
    // رقم الفقرة اللي في أول الشاشة — الرجوع يبقى لأولها مش لنص سطر
    var pIndex = null;
    // الشريط بقى في مسار الصفحة، فالمهم آخره على الشاشة مش طوله (بيسيب الشاشة بالسكرول)
    var barH = readerBar ? Math.max(0, readerBar.getBoundingClientRect().bottom) : 0;
    var paras = prose.querySelectorAll('p');
    for (var pi = 0; pi < paras.length; pi++) {
      if (paras[pi].getBoundingClientRect().top >= barH - 4) { pIndex = pi; break; }
    }
    var payload = {
      pIndex: pIndex,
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
    pushPosition(payload);
  }

  // آخر فصل مقروء لكل رواية: محليًا دايمًا، وعلى السيرفر لو مسجّل دخول (عشان يتزامن بين الأجهزة)
  (function trackProgress() {
    var KEY = 'foxnov.progress';
    var slug = document.body.getAttribute('data-slug') || '';
    var chapter = document.body.getAttribute('data-chapter') || '';
    if (!slug || !chapter) return;
    var stamp = new Date().toISOString();
    try {
      var all = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
      all[slug] = { chapter: chapter, href: location.pathname, updated: stamp };
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch (error) { /* التخزين مقفول */ }
    // طلب واحد لكل فصل — مش مع كل تمرير
    try {
      fetch('/api/progress', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ novel: slug, chapter: chapter }),
        keepalive: true,
      }).catch(function () { /* أوفلاين: المحلي اتحفظ خلاص */ });
    } catch (error) { /* مفيش fetch */ }
  })();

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
      // الرجوع تلقائي لمكان الوقوف، والزر بيبقى تأكيد صغير + طريق سريع للبداية
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      var targetY = saved.y;
      if (typeof saved.pIndex === 'number') {
        var targetPara = prose.querySelectorAll('p')[saved.pIndex];
        if (targetPara) {
          var barNow = readerBar ? Math.max(0, readerBar.getBoundingClientRect().bottom) : 0;
          targetY = Math.max(0, targetPara.getBoundingClientRect().top + window.scrollY - barNow - 8);
        }
      }
      window.scrollTo(0, targetY);
      restoreButton.textContent = 'ابدأ من أول الفصل';
      if (restoreWrap) restoreWrap.hidden = false; else restoreButton.hidden = false;
      body.classList.add('resume-pill-open');
      function hideRestore() {
        if (restoreWrap) restoreWrap.hidden = true; else restoreButton.hidden = true;
        body.classList.remove('resume-pill-open');
      }
      window.setTimeout(hideRestore, 8000);
      if (restoreClose) restoreClose.addEventListener('click', hideRestore);
      restoreButton.addEventListener('click', function () {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        hideRestore();
      });
    } else {
      // جهاز جديد: مفيش موضع محلي، فبنجيب الموضع من الحساب لو نفس الفصل
      fetch('/api/position?novel=' + encodeURIComponent(slug), { headers: { accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (data) {
          var pos = data && data.position;
          if (!pos || String(pos.chapter) !== String(chapter)) return;
          var para = Number(pos.para);
          if (!(para >= 0)) return;
          var target = prose.querySelectorAll('p')[para];
          if (!target) return;
          var barNow = readerBar ? Math.max(0, readerBar.getBoundingClientRect().bottom) : 0;
          window.scrollTo(0, Math.max(0, target.getBoundingClientRect().top + window.scrollY - barNow - 8));
        })
        .catch(function () { /* أوفلاين */ });
    }
  }

  /* ---------- التنقل أوفلاين: أقرب فصل منزّل ---------- */

  var downloaded = null; // Set أرقام الفصول المنزّلة، null = لسه بتتحمّل

  function chapterNumberFromHref(href) {
    var match = /\/novel\/[^/]+\/(\d+)\/?$/.exec(String(href || ''));
    return match ? Number(match[1]) : null;
  }

  function nearestDownloaded(direction) {
    if (!downloaded || !downloaded.size) return null;
    var nums = Array.from(downloaded).sort(function (a, b) { return a - b; });
    var i;
    if (direction < 0) {
      for (i = nums.length - 1; i >= 0; i--) { if (nums[i] < chapter) return nums[i]; }
      return null;
    }
    for (i = 0; i < nums.length; i++) { if (nums[i] > chapter) return nums[i]; }
    return null;
  }

  function navTargets() {
    var list = [];
    document.querySelectorAll('.rhead__nav [rel]').forEach(function (node) {
      var dir = node.getAttribute('rel');
      if (dir !== 'prev' && dir !== 'next') return;
      list.push({ node: node, dir: dir, num: chapterNumberFromHref(node.getAttribute('href')) });
    });
    return list;
  }

  function offlineActive() {
    return navigator.onLine === false;
  }

  // علامة «أقرب منزّل» على زر التنقل: في أزرار النص بنكتبها مكان عنوان الفصل،
  // وفي أزرار الأسهم بنكتفي باللون والـaria-label عشان الشريط يفضل سطر واحد.
  function markHop(node, dir, target) {
    var strong = node.querySelector('strong');
    if (strong) {
      if (!node.dataset.origLabel) node.dataset.origLabel = strong.textContent;
      strong.textContent = 'أقرب منزّل · الفصل ' + target;
    }
    node.setAttribute('aria-label', (dir === 'prev' ? 'السابق' : 'التالي') + ': أقرب فصل منزّل هو ' + target);
  }

  function clearHop(node) {
    var strong = node.querySelector('strong');
    if (strong && node.dataset.origLabel) strong.textContent = node.dataset.origLabel;
    node.removeAttribute('aria-label');
  }

  function applyOfflineNav() {
    if (!downloaded) return;
    var offline = offlineActive();

    navTargets().forEach(function (item) {
      var node = item.node;
      if (!node.dataset.href) node.dataset.href = node.getAttribute('href') || '';
      var num = item.num;
      if (num === null) return;
      var stored = downloaded.has(num);
      if (!offline || stored) {
        if (node.classList.contains('is-hop')) {
          node.classList.remove('is-hop');
          if (node.dataset.href) node.setAttribute('href', node.dataset.href);
          if (node.getAttribute('aria-disabled') === 'true') node.removeAttribute('aria-disabled');
          clearHop(node);
        }
        return;
      }
      var target = nearestDownloaded(item.dir === 'prev' ? -1 : 1);
      node.classList.add('is-hop');
      if (target === null) {
        node.setAttribute('aria-disabled', 'true');
        node.removeAttribute('href');
        clearHop(node);
        return;
      }
      node.setAttribute('href', '/novel/' + slug + '/' + target + '/');
      markHop(node, item.dir, target);
    });

    if (!offlineNote) return;
    if (!offline) {
      offlineNote.hidden = true;
      return;
    }
    if (!downloaded.size) {
      offlineNote.textContent = 'إنت أوفلاين ومفيش فصول منزّلة على الجهاز. التنقل بين الفصول محتاج نت أو تنزيل.';
      offlineNote.hidden = false;
      return;
    }
    var nextNum = chapterNumberFromHref(nextLink && nextLink.dataset.href ? nextLink.dataset.href : (nextLink && nextLink.getAttribute('href')));
    var messages = [];
    if (nextNum !== null && !downloaded.has(nextNum)) {
      var hop = nearestDownloaded(1);
      messages.push(hop === null
        ? 'إنت أوفلاين. الفصل ' + nextNum + ' مش منزّل، ومفيش فصول منزّلة بعده.'
        : 'إنت أوفلاين. الفصل ' + nextNum + ' مش منزّل — زر «التالي» بيوديك على الفصل ' + hop + '، أقرب فصل منزّل.');
    }
    if (!messages.length) {
      offlineNote.hidden = true;
      return;
    }
    offlineNote.textContent = messages.join(' ');
    offlineNote.hidden = false;
  }

  function loadDownloaded() {
    if (!window.NovelDL || !window.NovelDL.listMeta) return;
    window.NovelDL.listMeta(slug).then(function (rows) {
      downloaded = new Set((rows || []).map(function (row) { return row.num; }));
      applyOfflineNav();
      markOfflineChip();
    }).catch(function () {
      downloaded = new Set();
      applyOfflineNav();
    });
  }

  function markOfflineChip() {
    var meta = document.querySelector('.rhead__meta');
    if (!meta) return;
    var chip = document.getElementById('offline-chip');
    if (!offlineActive()) {
      if (chip) chip.hidden = true;
      return;
    }
    if (!chip) {
      chip = document.createElement('span');
      chip.id = 'offline-chip';
      chip.className = 'rhead__off';
      chip.textContent = 'أوفلاين';
      meta.appendChild(chip);
    }
    chip.hidden = false;
  }

  window.addEventListener('online', function () { applyOfflineNav(); markOfflineChip(); });
  window.addEventListener('offline', function () { applyOfflineNav(); markOfflineChip(); });
  loadDownloaded();


  /* ---------- المرحلة ج: نسخ النص، التمييز، التمرير التلقائي ---------- */

  var HL_KEY = 'abdonovel.highlights';
  // آخر مرة حصل تحديد نص — بتستخدمها ضغطة فتح اللوحة عشان ماتلغيهوش
  var lastSelectionAt = 0;
  var SPEED_KEY = 'abdonovel.scrollspeed';
  var hlColor = -1;
  try {
    var savedHlColor = Number(localStorage.getItem('abdonovel.hlcolor'));
    if (Number.isFinite(savedHlColor) && savedHlColor >= 0) hlColor = savedHlColor;
  } catch (error) { /* التخزين مقفول */ }
  var lastSelection = null;
  var scroller = { on: false, raf: 0, speed: 1 };

  function toast(text) {
    var el = document.getElementById('reader-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'reader-toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('is-on');
    window.clearTimeout(el._timer);
    el._timer = window.setTimeout(function () { el.classList.remove('is-on'); }, 1900);
  }

  function proseNodes() {
    var walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        var parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest('.chapter-head, .statpanel, .scene-break')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    var nodes = [];
    var node;
    while ((node = walker.nextNode())) nodes.push(node);
    return nodes;
  }

  function offsetsOf(range) {
    var nodes = proseNodes();
    var pos = 0;
    var start = -1;
    var end = -1;
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var len = node.nodeValue.length;
      if (node === range.startContainer) start = pos + range.startOffset;
      if (node === range.endContainer) end = pos + range.endOffset;
      pos += len;
    }
    if (start < 0 || end < 0 || end <= start) return null;
    return { start: start, end: end };
  }

  function wrapRange(start, end, colorIndex) {
    var nodes = proseNodes();
    var pos = 0;
    var tasks = [];
    nodes.forEach(function (node) {
      var len = node.nodeValue.length;
      var from = Math.max(0, start - pos);
      var to = Math.min(len, end - pos);
      if (to > from) tasks.push({ node: node, from: from, to: to });
      pos += len;
    });
    tasks.forEach(function (task) {
      var node = task.node;
      if (task.to < node.nodeValue.length) node.splitText(task.to);
      var target = task.from > 0 ? node.splitText(task.from) : node;
      var mark = document.createElement('mark');
      mark.className = 'hl hl--c' + colorIndex;
      target.parentNode.insertBefore(mark, target);
      mark.appendChild(target);
    });
  }

  // النص الحالي بين إزاحتين (نفس ترتيب proseNodes اللي بيتحسب بيه offsetsOf)
  function textBetween(start, end) {
    var nodes = proseNodes();
    var pos = 0;
    var out = '';
    for (var i = 0; i < nodes.length; i += 1) {
      var value = nodes[i].nodeValue || '';
      var from = Math.max(0, start - pos);
      var to = Math.min(value.length, end - pos);
      if (to > from) out += value.slice(from, to);
      pos += value.length;
      if (pos >= end) break;
    }
    return out;
  }

  function chapterText() {
    return proseNodes().map(function (node) { return node.nodeValue || ''; }).join('');
  }

  function readHighlights() {
    try { return JSON.parse(localStorage.getItem(HL_KEY) || '{}') || {}; } catch (error) { return {}; }
  }

  function writeHighlights(all) {
    try { localStorage.setItem(HL_KEY, JSON.stringify(all)); } catch (error) { /* التخزين مقفول */ }
  }

  function chapterKey() { return slug + '#' + chapter; }

  // التظليل بيتثبت بالنص: لو الفصل اتحدّث والإزاحة بقت على كلام تاني، بندوّر
  // على النص ونظبّط الموضع؛ ولو النص مش موجود بنسيبه بدل ما نلوّن كلام غلط.
  function applyStoredHighlights() {
    var all = readHighlights();
    var list = all[chapterKey()] || [];
    if (!list.length) return;
    var text = chapterText();
    var anchor = (typeof window !== 'undefined' && window.FoxHlAnchor) || null;
    var touched = false;
    list.forEach(function (item) {
      var at = anchor ? anchor.resolve(text, item) : { start: item.start, end: item.end };
      if (!at || at.end <= at.start) return;
      if (at.start !== item.start || at.end !== item.end) { item.start = at.start; item.end = at.end; touched = true; }
      if (!item.text) { item.text = text.slice(at.start, at.end); touched = true; }
      wrapRange(at.start, at.end, item.color);
    });
    if (touched) writeHighlights(all);
  }

  function rememberSelection() {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    var range = sel.getRangeAt(0);
    if (!prose.contains(range.commonAncestorContainer)) return;
    lastSelection = offsetsOf(range);
    if (lastSelection) lastSelectionAt = Date.now();
  }

  function highlightSelection(index) {
    if (!lastSelection) { toast('علّم على كلام من الفصل الأول'); return; }
    var picked = lastSelection;
    var text = textBetween(picked.start, picked.end);
    if (!text) { lastSelection = null; toast('التحديد ده مش نص في الفصل'); return; }
    wrapRange(picked.start, picked.end, index);
    var all = readHighlights();
    var key = chapterKey();
    all[key] = (all[key] || []).concat([{ start: picked.start, end: picked.end, color: index, text: text }]);
    writeHighlights(all);
    // اللون المختار بيفضل للتمييز الجاي (مايتغيّرش لوحده كل مرة)
    try { localStorage.setItem('abdonovel.hlcolor', String(index)); } catch (error) { /* التخزين مقفول */ }
    lastSelection = null;
    var sel = window.getSelection();
    if (sel && sel.removeAllRanges) sel.removeAllRanges();
    toast('اتعلّم');
  }

  function clearHighlights() {
    var marks = prose.querySelectorAll('mark.hl');
    for (var i = 0; i < marks.length; i++) {
      var mark = marks[i];
      mark.parentNode.replaceChild(document.createTextNode(mark.textContent), mark);
    }
    prose.normalize();
    var all = readHighlights();
    delete all[chapterKey()];
    writeHighlights(all);
    toast(marks.length ? 'اتمسح التمييز' : 'مفيش تمييز في الفصل ده');
  }

  var hlWrap = document.getElementById('hl-chips');
  if (hlWrap && hlColor >= 0) {
    var activeChip = hlWrap.querySelector('button[data-hl="' + hlColor + '"]');
    if (activeChip) activeChip.setAttribute('aria-pressed', 'true');
  }
  if (hlWrap) {
    hlWrap.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-hl]');
      if (!button) return;
      hlColor = Number(button.getAttribute('data-hl'));
      // لون التحديد بيتبع لون التمييز المختار
      try {
        var bg = getComputedStyle(button).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)') root.style.setProperty('--reader-hl', bg);
      } catch (error) { /* تجاهل */ }
      hlWrap.querySelectorAll('button[data-hl]').forEach(function (other) {
        other.setAttribute('aria-pressed', String(other === button));
      });
      highlightSelection(hlColor);
    });
  }

  document.addEventListener('selectionchange', rememberSelection);
  document.addEventListener('mouseup', rememberSelection);
  document.addEventListener('touchend', rememberSelection);

  var hlClear = document.getElementById('hl-clear');
  if (hlClear) hlClear.addEventListener('click', clearHighlights);

  /* ---------- إجراءات التظليل نفسه: نسخ أو حذف ---------- */
  var hlBar = null;

  function closeHlBar() {
    if (hlBar && hlBar.parentNode) hlBar.parentNode.removeChild(hlBar);
    hlBar = null;
  }

  function copyText(text, okMessage) {
    function fallback() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (error) { ok = false; }
      document.body.removeChild(area);
      toast(ok ? okMessage : 'النسخ مش متاح');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMessage); }, fallback);
    } else {
      fallback();
    }
  }

  function removeMark(mark) {
    var range = document.createRange();
    range.selectNodeContents(mark);
    var at = offsetsOf(range);
    var text = mark.textContent;
    var parent = mark.parentNode;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    try { prose.normalize(); } catch (error) { /* تجاهل */ }
    var all = readHighlights();
    var key = chapterKey();
    all[key] = (all[key] || []).filter(function (item) {
      if (item && item.text === text) return false;
      if (at && item && item.start === at.start && item.end === at.end) return false;
      return true;
    });
    writeHighlights(all);
    toast('اتمسح التظليل');
  }

  function showHlBar(mark) {
    closeHlBar();
    hlBar = document.createElement('div');
    hlBar.className = 'hl-actions';
    hlBar.setAttribute('role', 'dialog');
    hlBar.setAttribute('aria-label', 'إجراءات التظليل');
    hlBar.innerHTML = '<button type="button" class="hl-actions__btn" data-hl-copy>نسخ</button>'
      + '<button type="button" class="hl-actions__btn" data-hl-del>حذف التظليل</button>'
      + '<button type="button" class="hl-actions__close" data-hl-close aria-label="إغلاق">×</button>';
    document.body.appendChild(hlBar);
    hlBar.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      if (button.hasAttribute('data-hl-copy')) { copyText(mark.textContent || '', 'اتنسخ التظليل'); return; }
      if (button.hasAttribute('data-hl-del')) { removeMark(mark); closeHlBar(); return; }
      closeHlBar();
    });
  }

  // ضغطة على تظليل بتفتح إجراءاته — وبتوقف انتشارها عشان لوحة الإعدادات ماتفتحش
  prose.addEventListener('click', function (event) {
    var mark = event.target.closest ? event.target.closest('mark.hl') : null;
    if (!mark) return;
    event.preventDefault();
    event.stopPropagation();
    var sel = window.getSelection();
    if (sel && sel.removeAllRanges) sel.removeAllRanges();
    showHlBar(mark);
  }, true);

  var copyBtn = document.getElementById('copy-text');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var text = (prose.innerText || '').replace(/\n{3,}/g, '\n\n').trim();
      function fallback() {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (error) { ok = false; }
        document.body.removeChild(area);
        toast(ok ? 'اتنسخ نص الفصل' : 'النسخ مش متاح');
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast('اتنسخ نص الفصل'); }, fallback);
      } else {
        fallback();
      }
    });
  }

  var scrollBtn = document.getElementById('auto-scroll');
  var speedOut = document.getElementById('scroll-out');

  function stopScroll() {
    scroller.on = false;
    if (typeof pauseTimer !== 'undefined' && pauseTimer) { window.clearTimeout(pauseTimer); pauseTimer = 0; }
    if (scroller.raf) window.cancelAnimationFrame(scroller.raf);
    scroller.raf = 0;
    if (scrollBtn) scrollBtn.setAttribute('aria-pressed', 'false');
  }

  function tickScroll() {
    if (!scroller.on) return;
    var before = window.scrollY;
    window.scrollBy(0, scroller.speed);
    var moved = Math.abs(window.scrollY - before);
    scroller.moved = (scroller.moved || 0) + moved;
    scroller.elapsed = Date.now() - (scroller.startedAt || Date.now());
    var docH = document.documentElement.scrollHeight;
    var atEnd = window.innerHeight + window.scrollY >= docH - 2;
    // الانتقال التلقائي للفصل اللي بعده: بعد ما يتحرك فعليًا ويقعد شوية، ومش في فصل قصير
    var longEnough = docH > window.innerHeight + 400;
    if (atEnd && longEnough && lastPercent >= 97 && scroller.moved > 60 && scroller.elapsed > 4000) {
      stopScroll();
      writeAuto(true); // يفضل شغال في الفصل الجديد كمان
      var nextLink = document.querySelector('.rhead__nav a[rel="next"]');
      if (nextLink && nextLink.getAttribute('href')) {
        toast('الفصل التالي');
        window.location.href = nextLink.getAttribute('href');
        return;
      }
      toast('خلص الفصل');
      return;
    }
    scroller.raf = window.requestAnimationFrame(tickScroll);
  }

  if (speedInput) {
    var savedSpeed = parseFloat(localStorage.getItem(SPEED_KEY) || '1');
    if (savedSpeed >= 0.3 && savedSpeed <= 3) scroller.speed = savedSpeed;
    speedInput.value = String(scroller.speed);
    if (speedOut) speedOut.textContent = Number(scroller.speed).toFixed(1);
    paintFill(speedInput);
    speedInput.addEventListener('input', function () {
      scroller.speed = Math.round(Number(speedInput.value) * 10) / 10;
      if (speedOut) speedOut.textContent = scroller.speed.toFixed(1);
      paintFill(speedInput);
      try { localStorage.setItem(SPEED_KEY, String(scroller.speed)); } catch (error) { /* التخزين مقفول */ }
    });
  }

  // حالة التمرير التلقائي بتتخزن وتفضل زي ما هي (مش بترجع لأول وضع)
  var AUTO_KEY = 'foxnov.autoscroll';
  function readAuto() {
    try { return localStorage.getItem(AUTO_KEY) === '1'; } catch (error) { return false; }
  }
  function writeAuto(on) {
    try { localStorage.setItem(AUTO_KEY, on ? '1' : '0'); } catch (error) { /* التخزين مقفول */ }
  }
  function startScroll() {
    scroller.on = true;
    scroller.startedAt = Date.now();
    scroller.moved = 0;
    scroller.elapsed = 0;
    if (scrollBtn) scrollBtn.setAttribute('aria-pressed', 'true');
    if (body.classList.contains('panel-open')) closePanel();
    scroller.raf = window.requestAnimationFrame(tickScroll);
  }
  if (scrollBtn) {
    // الزرار هو المصدر الوحيد للحالة: تشغيل/إيقاف + لون
    scrollBtn.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (scroller.on) {
        stopScroll();
        writeAuto(false);
        scrollBtn.setAttribute('aria-pressed', 'false');
      } else {
        startScroll();
        writeAuto(true);
        scrollBtn.setAttribute('aria-pressed', 'true');
      }
    });
  }

  // التمرير اليدوي في أي وقت: يوقف التلقائي مؤقتًا ثانية ونص وبعدها يرجع، من غير ما يغيّر الحالة
  var pauseTimer = 0;
  function pauseScroll() {
    if (!scroller.on) return;
    if (scroller.raf) { window.cancelAnimationFrame(scroller.raf); scroller.raf = 0; }
    if (pauseTimer) window.clearTimeout(pauseTimer);
    pauseTimer = window.setTimeout(function () {
      pauseTimer = 0;
      if (scroller.on && !scroller.raf) scroller.raf = window.requestAnimationFrame(tickScroll);
    }, 1500);
  }
  ['wheel', 'touchmove', 'keydown'].forEach(function (name) {
    window.addEventListener(name, function () { pauseScroll(); }, { passive: true });
  });

  if (readAuto() && scrollBtn) {
    // بنستأنف بعد ما الصفحة تترسم
    window.requestAnimationFrame(function () { startScroll(); });
  }

  applyStoredHighlights();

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

    // «التالي» بقى على اليمين: السهم اليمين يكمّل، والشمال يرجع
    if (event.key === 'ArrowRight' && nextLink) {
      location.href = nextLink.href;
    } else if (event.key === 'ArrowLeft' && prevLink) {
      location.href = prevLink.href;
    }
  });
})();
