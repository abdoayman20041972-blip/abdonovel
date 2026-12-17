// الدراور الجانبي (قايمة الموقع + البحث) — ملف مستقل عشان يشتغل في كل الشاشات، صفحة القارئ كمان
(function () {
  'use strict';

  function normalize(text) {
    return String(text == null ? '' : text)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A')
      .toLowerCase()
      .trim();
  }

  function normalizeWithMap(text) {
    var out = '';
    var map = [];
    for (var i = 0; i < text.length; i += 1) {
      var ch = text.charAt(i);
      if (/[\u064B-\u0652\u0670\u0640]/.test(ch)) continue;
      out += normalize(ch);
      map.push(i);
    }
    return { text: out, map: map };
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function highlight(text, query) {
    if (!query) return esc(text);
    var source = normalizeWithMap(text);
    var at = source.text.indexOf(normalize(query));
    if (at < 0) return esc(text);
    var start = source.map[at];
    var end = source.map[at + normalize(query).length - 1] + 1;
    return esc(text.slice(0, start)) + '<mark>' + esc(text.slice(start, end)) + '</mark>' + esc(text.slice(end));
  }

  var overlay = document.getElementById('search');
  var drawerEl = document.getElementById('drawer');
  var backdrop = document.getElementById('drawer-backdrop');
  var searchBackdrop = document.getElementById('search-backdrop');
  var input = document.getElementById('search-input');
  var results = document.getElementById('search-results');
  var emptyNote = document.getElementById('search-empty');
  var index = [];
  try {
    index = JSON.parse(document.getElementById('search-index').textContent || '[]') || [];
  } catch (error) { index = []; }

  function chaptersText(count) {
    if (count === 1) return 'فصل واحد';
    if (count === 2) return 'فصلين';
    if (count <= 10) return count + ' فصول';
    return count + ' فصل';
  }

  function badgeInitial(title) {
    var clean = String(title || '؟').trim().replace(/^ال/, '');
    return (/^[اأإآ]/.test(clean) ? clean.slice(0, 2) : clean.slice(0, 1)) || '؟';
  }

  function coverMarkup(row) {
    var src = row.v ? String(row.v).replace(/^\/covers\//, '/covers/thumbs/') : '';
    if (!src) {
      return '<span class="mini-badge ' + esc(row.k || '') + '"><b>' + esc(badgeInitial(row.t)) + '</b></span>';
    }
    return '<img class="search-hit__img" src="' + esc(src) + '" alt="" width="44" height="66" loading="lazy" decoding="async">';
  }

  function hitMarkup(row, query) {
    var sub = [row.a, chaptersText(row.c)].filter(Boolean).join(' · ');
    return '<a class="search-hit" href="' + esc(row.h) + '">'
      + '<span class="search-hit__cover">' + coverMarkup(row) + '</span>'
      + '<span class="search-hit__body">'
      + '<span class="search-hit__title">' + highlight(row.t, query) + '</span>'
      + '<span class="search-hit__sub">' + esc(sub) + '</span>'
      + '</span></a>';
  }

  function render() {
    if (!overlay || !results) return;
    var query = input ? input.value : '';
    var needle = normalize(query);
    if (!needle) {
      // مفيش اقتراحات افتراضية: النتايج تظهر بس لما المستخدم يكتب
      results.innerHTML = '';
      if (emptyNote) emptyNote.hidden = true;
      return;
    }
    var matches = index.filter(function (row) {
      return normalize(row.t).indexOf(needle) >= 0
        || normalize(row.o).indexOf(needle) >= 0
        || normalize(row.a).indexOf(needle) >= 0
        || normalize(row.g).indexOf(needle) >= 0;
    }).slice(0, 8);

    results.innerHTML = matches.map(function (row) { return hitMarkup(row, query); }).join('');
    if (emptyNote) {
      emptyNote.hidden = matches.length > 0;
      var slot = emptyNote.querySelector('[data-empty-query]');
      if (slot) slot.textContent = query.trim();
    }
  }

  var lastFocus = null;

  var navSearch = document.querySelector('[data-nav-search]');
  var navPrev = null;

  // اسم المستخدم في الدراور: نفس الاسم المحفوظ (اللي بيستخدمه التعليقات)
  function paintName() {
    var slot = document.querySelector('[data-drawer-name]');
    if (!slot) return;
    var saved = '';
    try { saved = localStorage.getItem('abdonovel:comment-name') || ''; } catch (error) { saved = ''; }
    if (saved) { slot.textContent = saved; return; }
    if (!window.fetch) { slot.textContent = 'زائر'; return; }
    fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) {
        if (!data || !data.ok || !data.signedIn) { slot.textContent = 'زائر'; return; }
        var fromMail = String(data.email || '').split('@')[0].trim();
        slot.textContent = fromMail || String(data.name || '').trim() || 'زائر';
      })
      .catch(function () { slot.textContent = 'زائر'; });
  }

  paintName();
  document.addEventListener('fox:name-changed', paintName);

  function setOpeners(expanded) {
    document.querySelectorAll('[data-search-open]').forEach(function (button) {
      button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    });
  }

  function openSearch() {
    if (!overlay) return;
    lastFocus = document.activeElement;
    overlay.hidden = false;
    if (searchBackdrop) searchBackdrop.hidden = false;
    setOpeners(true);
    document.body.classList.add('search-open');
    if (input) input.value = '';
    syncClear();
    render();
    if (input) input.focus();
    // زرار رجوع الموبايل يقفل صفحة البحث من غير ما يخرج من الموقع
    try {
      if (!(window.history.state && window.history.state.foxSearch)) {
        window.history.pushState({ foxSearch: true }, '');
      }
    } catch (error) { /* المتصفح قافل الهيستوري */ }
  }

  function closeSearch(fromPop) {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    if (searchBackdrop) searchBackdrop.hidden = true;
    setOpeners(false);
    document.body.classList.remove('search-open');
    if (!fromPop) {
      try {
        if (window.history.state && window.history.state.foxSearch) window.history.back();
      } catch (error) { /* المتصفح قافل الهيستوري */ }
    }
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  window.addEventListener('popstate', function () {
    if (overlay && !overlay.hidden) closeSearch(true);
  });

  function openDrawer() {
    if (!drawerEl) return;
    drawerEl.hidden = false;
    if (backdrop) backdrop.hidden = false;
    document.body.classList.add('search-open');
    document.querySelectorAll('[data-drawer-open]').forEach(function (button) {
      button.setAttribute('aria-expanded', 'true');
    });
  }

  function closeDrawer() {
    if (!drawerEl || drawerEl.hidden) return;
    drawerEl.hidden = true;
    if (backdrop) backdrop.hidden = true;
    document.body.classList.remove('search-open');
    document.querySelectorAll('[data-drawer-open]').forEach(function (button) {
      button.setAttribute('aria-expanded', 'false');
    });
  }

  /* ---------- الملخص: المزيد ---------- */

  // «المزيد» يظهر بس لو المحتوى فعلًا مقصوص
  document.querySelectorAll('[data-more]').forEach(function (button) {
    var box0 = button.parentElement.querySelector('.prose__more');
    var clamp0 = button.closest('[data-clamp]') || (button.parentElement && button.parentElement.querySelector('[data-clamp]'));
    var target = box0 || clamp0;
    if (target) {
      var overflows = target.scrollHeight - target.clientHeight > 2;
      if (!overflows) {
        button.hidden = true;
        if (clamp0) clamp0.classList.remove('is-clamped');
      }
    }
  });

  document.querySelectorAll('[data-more]').forEach(function (button) {
    button.addEventListener('click', function () {
      var box = button.parentElement.querySelector('.prose__more');
      var open;
      if (box) {
        open = box.hidden;
        box.hidden = !open;
      } else {
        var clamp = button.closest('[data-clamp]') || (button.parentElement && button.parentElement.querySelector('[data-clamp]'));
        if (!clamp) return;
        open = clamp.classList.contains('is-clamped');
        clamp.classList.toggle('is-clamped', !open);
      }
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? 'أقل' : 'المزيد';
    });
  });

  /* ---------- شير الرواية ---------- */

  var shareButton = document.querySelector('[data-share]');
  if (shareButton) {
    shareButton.addEventListener('click', function () {
      var label = shareButton.querySelector('[data-share-label]');
      var data = { title: document.title, url: location.href };
      function done(text) {
        if (!label) return;
        var old = label.textContent;
        label.textContent = text;
        setTimeout(function () { label.textContent = old; }, 1800);
      }
      if (navigator.share) {
        navigator.share(data).catch(function () { /* المستخدم قفل الشير */ });
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(data.url).then(function () { done('الرابط اتنسخ'); }, function () { done('تعذّر النسخ'); });
      } else {
        done('تعذّر النسخ');
      }
    });
  }

  document.querySelectorAll('[data-search-open]').forEach(function (button) {
    button.addEventListener('click', function () {
      closeDrawer();
      openSearch();
    });
  });
  document.querySelectorAll('[data-drawer-open]').forEach(function (button) {
    button.addEventListener('click', openDrawer);
  });
  document.querySelectorAll('[data-drawer-close]').forEach(function (button) {
    button.addEventListener('click', closeDrawer);
  });
  // أي دوسة بره لوحة البحث (على الخلفية) تقفلها زي الدراور
  document.querySelectorAll('[data-search-close]').forEach(function (button) {
    button.addEventListener('click', function () { closeSearch(); });
  });
  // فخ التركيز: Tab جوه اللوحة بيلف على عناصرها بدل ما يطلع للصفحة اللي وراها
  if (overlay) {
    overlay.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab') return;
      var items = Array.prototype.slice.call(overlay.querySelectorAll('button, input, a[href]'))
        .filter(function (el) { return !el.disabled && !el.hidden && el.offsetParent !== null; });
      if (!items.length) return;
      var first = items[0];
      var last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
  }

  var clearButton = document.getElementById('search-clear');
  function syncClear() {
    if (clearButton) clearButton.hidden = !input || !input.value;
  }
  if (input) input.addEventListener('input', function () { syncClear(); render(); });
  if (clearButton) {
    clearButton.addEventListener('click', function () {
      if (!input) return;
      input.value = '';
      syncClear();
      render();
      input.focus();
    });
  }
  syncClear();
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    closeSearch();
    closeDrawer();
  });
})();
