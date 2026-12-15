// كل صفحات الموقع (غير القارئ): الوضع الليلي، كارت «كمّل»، البحث، فلترة المكتبة، وتاريخ التحديثات
(function () {
  'use strict';

  var THEME_KEY = 'abdonovel.theme';
  var RESUME_KEY = 'abdonovel.resume';
  var root = document.documentElement;

  function setTheme(theme) {
    root.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch (error) { /* التخزين مقفول */ }
  }

  document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
    });
  });

  /* ---------- كارت «كمّل من حيث وقفت» ---------- */

  function resume() {
    var card = document.querySelector('[data-resume]');
    var value = document.getElementById('resume-value');
    var link = document.getElementById('resume-link');
    if (!card || !value || !link) return;

    var saved;
    try { saved = JSON.parse(localStorage.getItem(RESUME_KEY) || 'null'); } catch (error) { saved = null; }
    if (!saved || !saved.href || !saved.label) return;

    // في صفحة الرواية الكارت بيظهر بس لو آخر قراءة كانت من نفس الرواية
    var scope = card.getAttribute('data-novel') || '';
    if (scope && saved.slug !== scope) return;
    if (!(saved.percent >= 2 && saved.percent <= 97)) return;

    value.textContent = (scope ? '' : saved.title + ' · ') + saved.label + ' — ' + saved.percent + '%';
    link.href = saved.href;
    card.hidden = false;
  }

  resume();

  /* ---------- البحث ---------- */

  // تطبيع عربي: التشكيل والتطويل بيتشالوا، والألف والياء والتاء المربوطة بيتوحّدوا
  function normalize(text) {
    return String(text || '')
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648')
      .replace(/\u0626/g, '\u064A')
      .toLowerCase()
      .trim();
  }

  // نفس التطبيع، ومعاه خريطة ترجّع كل حرف مطبّع لمكانه في النص الأصلي (عشان التظليل)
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

  function hitMarkup(row, query) {
    var sub = [row.a, chaptersText(row.c)].filter(Boolean).join(' · ');
    return '<a class="search-hit" href="' + esc(row.h) + '">'
      + '<span class="search-hit__cover"><span class="cover ' + esc(row.k || '') + ' cover--mini">'
      + '<span class="cover__spine"></span><span class="cover__frame"></span></span></span>'
      + '<span class="search-hit__body">'
      + '<span class="search-hit__title">' + highlight(row.t, query) + '</span>'
      + '<span class="search-hit__sub">' + esc(sub) + '</span>'
      + '</span></a>';
  }

  function render() {
    if (!overlay || !results) return;
    var query = input ? input.value : '';
    var needle = normalize(query);
    var matches = index.filter(function (row) {
      if (!needle) return true;
      return normalize(row.t).indexOf(needle) >= 0
        || normalize(row.o).indexOf(needle) >= 0
        || normalize(row.a).indexOf(needle) >= 0
        || normalize(row.g).indexOf(needle) >= 0;
    }).slice(0, 8);

    results.innerHTML = matches.map(function (row) { return hitMarkup(row, query); }).join('');
    if (emptyNote) emptyNote.hidden = matches.length > 0;
  }

  var lastFocus = null;

  function openSearch() {
    if (!overlay) return;
    lastFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('search-open');
    render();
    if (input) {
      input.value = '';
      input.focus();
    }
  }

  function closeSearch() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove('search-open');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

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
        navigator.clipboard.writeText(data.url).then(function () { done('اتنسخ اللينك'); }, function () { done('مش قادر أنسخ'); });
      } else {
        done('مش قادر أنسخ');
      }
    });
  }

  document.querySelectorAll('[data-search-open]').forEach(function (button) {
    button.addEventListener('click', openSearch);
  });
  document.querySelectorAll('[data-search-close]').forEach(function (button) {
    button.addEventListener('click', closeSearch);
  });
  if (input) input.addEventListener('input', render);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeSearch();
  });

  /* ---------- فلترة وترتيب المكتبة ---------- */

  var grid = document.getElementById('novel-grid');

  function novelCountText(count) {
    if (count === 1) return 'رواية واحدة';
    if (count === 2) return 'روايتين';
    return count + ' روايات';
  }

  if (grid) {
    var items = Array.prototype.slice.call(grid.children);
    var chips = document.getElementById('tag-filters');
    var sortSelect = document.getElementById('sort');
    var countLabel = document.getElementById('list-count');
    var emptyState = document.getElementById('list-empty');
    var collator = typeof Intl !== 'undefined' && Intl.Collator ? new Intl.Collator('ar') : null;

    var params = new URLSearchParams(window.location.search);
    var state = {
      tag: params.get('tag') || '',
      sort: params.get('sort') || 'updated',
    };

    function compare(a, b) {
      if (state.sort === 'alpha') {
        var left = a.getAttribute('data-title') || '';
        var right = b.getAttribute('data-title') || '';
        return collator ? collator.compare(left, right) : left.localeCompare(right);
      }
      if (state.sort === 'longest') {
        return Number(b.getAttribute('data-chapters')) - Number(a.getAttribute('data-chapters'));
      }
      var dateA = a.getAttribute('data-updated') || '';
      var dateB = b.getAttribute('data-updated') || '';
      if (dateA === dateB) return 0;
      return dateA < dateB ? 1 : -1;
    }

    function apply() {
      var shown = 0;
      items.forEach(function (item) {
        var tags = (item.getAttribute('data-tags') || '').split(/\s+/);
        var visible = !state.tag || tags.indexOf(state.tag) >= 0;
        item.hidden = !visible;
        if (visible) shown += 1;
      });

      items.slice().sort(compare).forEach(function (item) { grid.appendChild(item); });

      if (countLabel) countLabel.textContent = novelCountText(shown);
      if (emptyState) emptyState.hidden = shown > 0;

      if (chips) {
        chips.querySelectorAll('button[data-tag]').forEach(function (button) {
          button.setAttribute('aria-pressed', String(button.getAttribute('data-tag') === state.tag));
        });
      }
      if (sortSelect) sortSelect.value = state.sort;

      var search = new URLSearchParams();
      if (state.tag) search.set('tag', state.tag);
      if (state.sort && state.sort !== 'updated') search.set('sort', state.sort);
      var query = search.toString();
      var next = window.location.pathname + (query ? '?' + query : '');
      try { window.history.replaceState(null, '', next); } catch (error) { /* بعض المتصفحات القديمة */ }
    }

    if (chips) {
      chips.addEventListener('click', function (event) {
        var button = event.target.closest('button[data-tag]');
        if (!button) return;
        state.tag = button.getAttribute('data-tag') || '';
        apply();
      });
    }
    if (sortSelect) {
      sortSelect.addEventListener('change', function () {
        state.sort = sortSelect.value;
        apply();
      });
    }

    apply();
  }

  /* ---------- عناوين أيام صفحة التحديثات ---------- */

  // الصفحة ستاتيك وبتتبني وقت النشر، فلو «النهاردة» بقت قديمة المتصفح بيصحّحها
  document.querySelectorAll('[data-day]').forEach(function (heading) {
    var iso = heading.getAttribute('data-day');
    if (!iso) return;
    var then = Date.parse(iso + 'T00:00:00');
    if (Number.isNaN(then)) return;
    var days = Math.floor((Date.now() - then) / 86400000);
    if (days < 0) return;
    var label = days === 0 ? 'النهاردة' : (days === 1 ? 'امبارح' : heading.textContent);
    if (label && label !== heading.textContent) heading.textContent = label;
  });
})();
