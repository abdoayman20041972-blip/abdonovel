// كل صفحات الموقع (غير القارئ): الوضع الليلي، كارت «كمّل»، البحث، فلترة المكتبة، وتاريخ التحديثات
(function () {
  'use strict';

  var THEME_KEY = 'abdonovel.theme';
  var LAST_LIGHT_KEY = 'abdonovel.theme.lastlight';
  var RESUME_KEY = 'abdonovel.resume';
  var THEMES = ['white', 'wood', 'warm', 'dark'];
  var root = document.documentElement;

  function systemTheme() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'wood';
  }

  // الوضع اللي كان المستخدم شايفه قبل ما يطفّي النور — عشان زر الوضع الليلي يرجّعه زي ما كان
  function lastLight() {
    var saved = '';
    try { saved = localStorage.getItem(LAST_LIGHT_KEY) || ''; } catch (error) { saved = ''; }
    if (THEMES.indexOf(saved) >= 0 && saved !== 'dark') return saved;
    return 'wood';
  }

  function currentChoice() {
    var choice = root.dataset.themeChoice || '';
    if (choice === 'system' || THEMES.indexOf(choice) >= 0) return choice;
    return root.dataset.theme === 'dark' ? 'dark' : 'wood';
  }

  // الاختيار بيتخزّن زي ما هو (أبيض/خشبي/دافئ/داكن/النظام) — مش «light» القديمة
  function setTheme(choice, fromAccount) {
    var resolved = choice === 'system' ? systemTheme() : choice;
    if (THEMES.indexOf(resolved) < 0) resolved = 'wood';
    root.dataset.theme = resolved;
    root.dataset.themeChoice = choice;
    try { localStorage.setItem(THEME_KEY, choice); } catch (error) { /* التخزين مقفول */ }
    // شريط الحالة في التطبيق المثبّت ياخد لون خلفية الوضع الحالي
    paintThemeColor(resolved);
    // الوضع بيتحفظ على الحساب كمان (لو فيه تسجيل دخول)
    if (!fromAccount && window.FoxPrefs) window.FoxPrefs.save({ theme: choice });
  }

  var THEME_BG = { white: '#ffffff', wood: '#f7f1e6', warm: '#f6e7c8', dark: '#131110' };

  function paintThemeColor(theme) {
    var color = THEME_BG[theme] || THEME_BG.wood;
    var meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', color);
  }

  document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      if (root.dataset.theme === 'dark') { setTheme(lastLight()); return; }
      var keep = currentChoice();
      // «النظام» وهو غامق أصلًا مش هيبان كفرق، فبنرجّع الخشبي
      if (keep === 'dark' || (keep === 'system' && systemTheme() === 'dark')) keep = 'wood';
      try { localStorage.setItem(LAST_LIGHT_KEY, keep); } catch (error) { /* التخزين مقفول */ }
      setTheme('dark');
    });
  });

  // الوضع بيتزامن مع الحساب: بنقرا اللي على الحساب أول ما الصفحة تفتح، وبنطبّقه لو هو الأحدث
  if (window.FoxPrefs) {
    window.FoxPrefs.on(function (patch) {
      if (patch && patch.theme) setTheme(patch.theme, true);
    });
    window.FoxPrefs.pull();
  }

  /* ---------- كارت «كمّل من حيث وقفت» ---------- */
  function resume() {
    var saved;
    try { saved = JSON.parse(localStorage.getItem(RESUME_KEY) || 'null'); } catch (error) { saved = null; }
    if (!saved || !saved.href || !saved.label) return;
    if (!(saved.percent >= 2 && saved.percent <= 97)) return;

    // كارت الرئيسية: العنوان + الفصل + النسبة
    var card = document.querySelector('[data-resume]');
    var value = document.getElementById('resume-value');
    var link = document.getElementById('resume-link');
    if (card && value && link) {
      var scope = card.getAttribute('data-novel') || '';
      if (!scope || saved.slug === scope) {
        value.textContent = (scope ? '' : saved.title + ' · ') + saved.label + ' — ' + saved.percent + '%';
        link.href = saved.href;
        var bar = document.getElementById('resume-bar');
        if (bar) bar.style.width = Math.max(0, Math.min(100, saved.percent)) + '%';
        card.hidden = false;
      }
    }

  }

  /* ---------- «ابدأ القراءة» / «أكمل القراءة» — آخر فصل لكل رواية ---------- */
  // محليًا لكل رواية في foxnov.progress، وبيتزامن مع السيرفر لو الجهاز مسجّل دخول
  var PROGRESS_KEY = 'foxnov.progress';

  function readProgress(slug) {
    try {
      var all = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {};
      return all[slug] || null;
    } catch (error) { return null; }
  }

  function writeProgress(slug, value) {
    try {
      var all = JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {};
      all[slug] = value;
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
    } catch (error) { /* التخزين مقفول */ }
  }

  function novelCta() {
    var body = document.body;
    if (!body || !body.classList.contains('page-novel')) return;
    var cta = document.getElementById('resume-cta');
    var start = document.getElementById('start-read');
    if (!cta) return;
    var slug = body.getAttribute('data-slug') || '';
    if (!slug) return;

    function apply(entry) {
      if (!entry || !entry.chapter) return;
      cta.textContent = 'أكمل القراءة';
      cta.href = entry.href || '/novel/' + slug + '/' + entry.chapter + '/';
      cta.hidden = false;
      if (start) start.hidden = true;
    }

    var local = readProgress(slug);
    apply(local);

    // السيرفر بيكسب لو أحدث — كده التقدم بيتبع القارئ على أي جهاز
    fetch('/api/progress?novel=' + encodeURIComponent(slug), { headers: { accept: 'application/json' } })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        var remote = data && data.progress;
        if (!remote || !remote.chapter) return;
        var remoteTime = Date.parse(remote.updated_at || 0) || 0;
        var localTime = Date.parse((local && local.updated) || 0) || 0;
        if (local && local.chapter === remote.chapter) return;
        if (!local || remoteTime > localTime) {
          var entry = { chapter: remote.chapter, updated: remote.updated_at };
          writeProgress(slug, entry);
          apply(entry);
        }
      })
      .catch(function () { /* أوفلاين: المحلي كفاية */ });
  }

  novelCta();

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
  var backdrop = document.getElementById('drawer-backdrop');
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

  function setOpeners(expanded) {
    document.querySelectorAll('[data-search-open]').forEach(function (button) {
      button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    });
  }

  function openSearch() {
    if (!overlay) return;
    if (navSearch) {
      navPrev = document.querySelector('.bottom-nav__item[aria-current="page"]');
      if (navPrev === navSearch) navPrev = null;
      document.querySelectorAll('.bottom-nav__item[aria-current="page"]').forEach(function (el) {
        el.removeAttribute('aria-current');
      });
      navSearch.setAttribute('aria-current', 'page');
    }
    lastFocus = document.activeElement;
    overlay.hidden = false;
    if (backdrop) backdrop.hidden = false;
    setOpeners(true);
    document.body.classList.add('search-open');
    if (input) input.value = '';
    render();
  }

  function closeSearch() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    if (backdrop) backdrop.hidden = true;
    setOpeners(false);
    document.body.classList.remove('search-open');
    if (navSearch) navSearch.removeAttribute('aria-current');
    if (navPrev) navPrev.setAttribute('aria-current', 'page');
    navPrev = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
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
    button.addEventListener('click', openSearch);
  });
  document.querySelectorAll('[data-search-close]').forEach(function (button) {
    button.addEventListener('click', closeSearch);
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

      if (countLabel) {
        countLabel.textContent = novelCountText(shown);
        countLabel.hidden = !state.tag;
      }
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

    var emptyReset = document.getElementById('list-empty-reset');
    if (emptyReset) {
      emptyReset.addEventListener('click', function () {
        state.tag = '';
        apply();
      });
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
    var label = days === 0 ? 'اليوم' : (days === 1 ? 'أمس' : heading.textContent);
    if (label && label !== heading.textContent) heading.textContent = label;
  });

  /* ---------- صفحة الفصول: انتقال إلى فصل + ترتيب ---------- */

  var jump = document.querySelector('[data-chapter-jump]');
  if (jump) {
    var jumpInput = jump.querySelector('input');
    var jumpMsg = document.querySelector('[data-chapter-jump-msg]');
    // خريطة الرقم المعروض (1..n) → مسار الفصل المخزَّن
    var hrefs = {};
    [].slice.call(document.querySelectorAll('.chapter-list--full a[href]')).forEach(function (link) {
      var shown = Number(link.getAttribute('data-num'));
      if (shown) hrefs[shown] = link.getAttribute('href');
    });
    var jumpSay = function (text) {
      if (!jumpMsg) return;
      jumpMsg.textContent = text || '';
      if (text) jumpMsg.removeAttribute('hidden');
      else jumpMsg.setAttribute('hidden', '');
    };
    jump.addEventListener('submit', function (event) {
      event.preventDefault();
      var max = Number(jump.getAttribute('data-max')) || 0;
      var n = Math.round(Number(jumpInput && jumpInput.value));
      if (!n || n < 1 || n > max) {
        if (jumpInput) jumpInput.setAttribute('aria-invalid', 'true');
        jumpSay('اكتب رقم فصل من 1 إلى ' + max + '.');
        return;
      }
      if (!hrefs[n]) {
        if (jumpInput) jumpInput.setAttribute('aria-invalid', 'true');
        jumpSay('الفصل ده لسه مش منشور.');
        return;
      }
      if (jumpInput) jumpInput.removeAttribute('aria-invalid');
      jumpSay('');
      location.href = hrefs[n];
    });
    if (jumpInput) {
      jumpInput.addEventListener('input', function () {
        jumpInput.removeAttribute('aria-invalid');
        jumpSay('');
      });
    }
  }

  var sortBtn = document.querySelector('[data-chapter-sort]');
  var fullList = document.querySelector('.chapter-list--full');
  if (sortBtn && fullList) {
    sortBtn.addEventListener('click', function () {
      var asc = sortBtn.getAttribute('data-order') !== 'desc';
      [].slice.call(fullList.children).reverse().forEach(function (row) {
        fullList.appendChild(row);
      });
      setSortLabel(sortBtn, !asc);
    });
  }

  // زر الترتيب: النص والـaria-label الاتنين من نفس حالة data-order
  function setSortLabel(button, asc) {
    button.setAttribute('data-order', asc ? 'asc' : 'desc');
    button.setAttribute('aria-label', 'ترتيب الفصول: ' + (asc ? 'الأقدم أولًا' : 'الأحدث أولًا'));
    var label = button.querySelector('.sort-btn__label');
    if (label) label.textContent = asc ? 'الأقدم أولًا' : 'الأحدث أولًا';
  }

})();

/* المفضلة — على السيرفر للحساب اللي داخل، وعلى الجهاز للزوّار (وبتشتغل أوفلاين في الحالتين).
   أول دخول: قايمة الجهاز بتتدمج مع قايمة الحساب (اتحاد، مفيش حاجة بتضيع)، وبعد كده السيرفر هو الأصل. */
(function () {
  'use strict';

  var KEY = 'abdonovel.fav';
  var SYNCED = 'abdonovel.fav-synced';
  var signedIn = false;

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (error) { return []; }
  }

  function write(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (error) { /* التخزين مقفول */ }
  }

  function syncedBefore() {
    try { return localStorage.getItem(SYNCED) === '1'; } catch (error) { return true; }
  }

  function markSynced() {
    try { localStorage.setItem(SYNCED, '1'); } catch (error) { /* التخزين مقفول */ }
  }

  function api(method, path, body) {
    return fetch(path, {
      method: method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json', accept: 'application/json' } : { accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (response) {
      if (response.status === 401) return { ok: false, guest: true };
      return response.json().catch(function () { return { ok: false }; });
    });
  }

  // مزامنة أول مرة في المتصفح ده: بنرفع قايمة الجهاز، والسيرفر بيرجّع الاتحاد.
  function firstSync() {
    var local = read();
    if (syncedBefore()) {
      return api('GET', '/api/favorites').then(function (data) {
        if (!data || !data.ok) return;
        signedIn = true;
        write(data.slugs || []);
        paint();
        render();
      });
    }
    return api('POST', '/api/favorites/sync', { slugs: local }).then(function (data) {
      if (!data || !data.ok) return;
      signedIn = true;
      markSynced();
      write(data.slugs || []);
      paint();
      render();
    });
  }

  function slugOf(href) {
    return String(href || '').replace(/^\/novel\//, '').replace(/\/$/, '');
  }

  function paint() {
    var list = read();
    var nodes = document.querySelectorAll('[data-fav]');
    for (var i = 0; i < nodes.length; i++) {
      var button = nodes[i];
      var on = list.indexOf(button.getAttribute('data-fav')) >= 0;
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      button.classList.toggle('is-on', on);
      var text = button.querySelector('.fav-btn__text');
      if (text) text.textContent = on ? 'محفوظة' : 'حفظ';
    }
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-fav]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    var slug = button.getAttribute('data-fav');
    var before = read();
    var list = before.slice();
    var at = list.indexOf(slug);
    var on = at < 0;
    if (on) list.push(slug); else list.splice(at, 1);
    write(list);
    paint();
    if (document.body.classList.contains('page-favorites')) render();

    if (!signedIn) return;

    // السيرفر هو الأصل: لو الطلب فشل بنرجّع الحالة اللي كانت.
    api('POST', '/api/favorites', { slug: slug, on: on }).then(function (data) {
      if (data && data.ok && data.slugs) {
        write(data.slugs);
        paint();
        if (document.body.classList.contains('page-favorites')) render();
      } else if (!data || !data.ok) {
        write(before);
        paint();
        if (document.body.classList.contains('page-favorites')) render();
      }
    }).catch(function () {
      write(before);
      paint();
    });
  }, true);

  function index() {
    var node = document.getElementById('search-index');
    if (!node) return [];
    try { return JSON.parse(node.textContent) || []; } catch (error) { return []; }
  }

  function thumb(path) {
    return path ? String(path).replace('/covers/', '/covers/thumbs/') : '';
  }

  function esc(text) {
    return String(text || '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function card(row) {
    var slug = slugOf(row.h);
    var cover = thumb(row.v);
    return `<li class="novel-grid__item">
      <a class="novel-card" href="${esc(row.h)}">
        <span class="novel-card__cover">${cover ? `<img class="fav-cover" src="${esc(cover)}" alt="" loading="lazy">` : ''}</span>
        <span class="novel-card__title" title="${esc(row.t)}">${esc(row.t)}</span>
        <span class="novel-card__meta"><span>${Number(row.c) || 0} فصل</span></span>
      </a>
      <button class="fav-btn is-on" type="button" data-fav="${esc(slug)}" aria-pressed="true" aria-label="شيل من المفضلة">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4.5L6 21z"/></svg>
        <span class="fav-btn__text">محفوظة</span>
      </button>
    </li>`;
  }

  function render() {
    var grid = document.getElementById('fav-list');
    if (!grid) return;
    var list = read();
    var rows = index().filter(function (row) { return list.indexOf(slugOf(row.h)) >= 0; });
    rows.sort(function (a, b) { return list.indexOf(slugOf(a.h)) - list.indexOf(slugOf(b.h)); });
    grid.innerHTML = rows.map(card).join('');
    var empty = document.getElementById('fav-empty');
    if (empty) empty.hidden = rows.length > 0;
    paint();
  }

  function start() {
    paint();
    render();
    if (window.fetch) firstSync().catch(function () { /* أوفلاين: بنكمل بالقايمة المحلية */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.addEventListener('storage', function (event) { if (event.key === KEY) start(); });
})();

/* أيقونة التلات خطوط في صفحة التنزيلات */
(function () {
  var btn = document.getElementById('head-menu-btn');
  var menu = document.getElementById('head-menu');
  if (!btn || !menu) return;
  function setOpen(open) {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  btn.addEventListener('click', function (event) {
    event.stopPropagation();
    setOpen(menu.hidden);
  });
  document.addEventListener('click', function (event) {
    if (menu.hidden) return;
    if (menu.contains(event.target) || btn.contains(event.target)) return;
    setOpen(false);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !menu.hidden) setOpen(false);
  });
})();
