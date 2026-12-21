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

  // صفحة الإعدادات بتغيّر الوضع من برّه
  document.addEventListener('fox:set-theme', function (event) {
    if (event && event.detail) setTheme(String(event.detail));
  });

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
        // الفاصل بين الفصل والنسبة «·» مش «—»: الشرطة كانت بتفضل معلّقة في آخر
        // السطر على الموبايل وبتشبه «١» جنب زر «أكمل»
        value.textContent = (scope ? '' : saved.title + ' · ') + saved.label + ' · ' + saved.percent + '%';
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

    function chapterLabel(num) {
      var value = String(num === undefined || num === null ? '' : num).trim();
      if (!value) return '';
      return value === '0' ? 'المقدمة' : 'الفصل ' + value;
    }

    function apply(entry) {
      if (!entry) return;
      var label = chapterLabel(entry.chapter);
      if (!label) return;
      // الرقم اللي على الزرار هو رقم الفصل الحقيقي (نفس رقم المسار)، مش ترتيب
      cta.textContent = 'أكمل القراءة · ' + label;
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

  function _highlight(text, query) {
    if (!query) return esc(text);
    var source = normalizeWithMap(text);
    var at = source.text.indexOf(normalize(query));
    if (at < 0) return esc(text);
    var start = source.map[at];
    var end = source.map[at + normalize(query).length - 1] + 1;
    return esc(text.slice(0, start)) + '<mark>' + esc(text.slice(start, end)) + '</mark>' + esc(text.slice(end));
  }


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
    var _collator = typeof Intl !== 'undefined' && Intl.Collator ? new Intl.Collator('ar') : null;

    var params = new URLSearchParams(window.location.search);
    var state = {
      tag: params.get('tag') || '',
      sort: params.get('sort') || 'updated',
      status: params.get('status') || '',
    };
    var statusBox = document.getElementById('status-filters');

    function compare(a, b) {
      if (state.sort === 'popular') {
        return Number(b.getAttribute('data-chapters')) - Number(a.getAttribute('data-chapters'));
      }
      if (state.sort === 'new') {
        // «جديد» = الأقل فصولًا آخر إضافة (الروايات بتتضاف بأرقام فصول متتالية)
        return Number(a.getAttribute('data-chapters')) - Number(b.getAttribute('data-chapters'));
      }
      var dateA = a.getAttribute('data-updated') || '';
      var dateB = b.getAttribute('data-updated') || '';
      if (dateA === dateB) return 0;
      return dateA < dateB ? 1 : -1;
    }

    function apply() {
      var shown = 0;
      items.forEach(function (item) {
        var tags = (item.getAttribute('data-tags') || '').split('|');
        var okTag = !state.tag || tags.indexOf(state.tag) >= 0;
        var itemStatus = item.getAttribute('data-status') || '';
        var okStatus = !state.status
          || (state.status === 'مكتملة' ? /مكتمل|منته/.test(itemStatus) : /مستمر/.test(itemStatus));
        var visible = okTag && okStatus;
        item.hidden = !visible;
        if (visible) shown += 1;
      });

      // الترتيب بيتغيّر بس لو النتيجة مختلفة فعلًا: إعادة لصق كل كارت في الشجرة
      // كل مرة (حتى وهي مرتّبة) بتعمل إعادة رسم كاملة للشبكة = رعشة/وميض عند الفتح
      var ordered = items.slice().sort(compare);
      var sameOrder = ordered.every(function (item, index) { return grid.children[index] === item; });
      if (!sameOrder) ordered.forEach(function (item) { grid.appendChild(item); });

      if (countLabel) {
        countLabel.textContent = novelCountText(shown);
        countLabel.hidden = !(state.tag || state.status);
      }
      if (emptyState) emptyState.hidden = shown > 0;

      if (chips) {
        chips.querySelectorAll('button[data-tag]').forEach(function (button) {
          button.setAttribute('aria-pressed', String(button.getAttribute('data-tag') === state.tag));
        });
      }
      if (statusBox) {
        statusBox.querySelectorAll('button[data-status]').forEach(function (button) {
          button.setAttribute('aria-pressed', String(button.getAttribute('data-status') === state.status));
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
    if (statusBox) {
      statusBox.addEventListener('click', function (event) {
        var button = event.target.closest('button[data-status]');
        if (!button) return;
        state.status = button.getAttribute('data-status') || '';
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
      var min = Number(jump.getAttribute('data-min')) || 0;
      var n = Math.round(Number(jumpInput && jumpInput.value));
      if (!Number.isFinite(n) || (jumpInput && jumpInput.value === '') || n < min || n > max) {
        if (jumpInput) jumpInput.setAttribute('aria-invalid', 'true');
        jumpSay('اكتب رقم فصل من ' + min + ' إلى ' + max + '.');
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

    // إزالة من المفضلة: بنأجّل طلب الحذف ونعرض «تراجع»
    if (!on && document.body.classList.contains('page-favorites')) {
      scheduleUndo(slug, before);
      return;
    }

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

  // تراجع: بنأجّل الحذف الفعلي 5 ثواني؛ لو اتراجع بنرجّع القايمة ومفيش طلب بيتنفّذ
  var pending = null;
  function toastNode() {
    var el = document.getElementById('fav-toast');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'fav-toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
    return el;
  }
  function scheduleUndo(slug, before) {
    if (pending) { window.clearTimeout(pending.timer); commitPending(); }
    var el = toastNode();
    el.textContent = 'اتشالت من المفضلة — ';
    var undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'toast__undo';
    undo.textContent = 'تراجع';
    el.appendChild(undo);
    el.classList.add('is-on');
    var item = { slug: slug, before: before };
    item.timer = window.setTimeout(function () { el.classList.remove('is-on'); commitPending(); }, 5000);
    undo.addEventListener('click', function () {
      window.clearTimeout(item.timer);
      write(item.before);
      paint();
      render();
      el.classList.remove('is-on');
      pending = null;
    });
    pending = item;
  }
  function commitPending() {
    var item = pending;
    pending = null;
    if (!item || !signedIn) return;
    api('POST', '/api/favorites', { slug: item.slug, on: false }).then(function (data) {
      if (data && data.ok && data.slugs) { write(data.slugs); paint(); render(); }
    }).catch(function () { write(item.before); paint(); render(); });
  }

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

  // تقدّم القراءة محفوظ في localStorage (نفس المفتاح اللي القارئ بيكتبه)
  function progressMap() {
    try { return JSON.parse(localStorage.getItem('foxnov.progress') || '{}') || {}; } catch (error) { return {}; }
  }

  function card(row) {
    var slug = slugOf(row.h);
    var cover = thumb(row.v);
    var prog = progressMap()[slug] || {};
    var lastNum = parseInt(String(prog.chapter || '').replace(/\D+/g, ''), 10);
    var isNew = Boolean(prog.updated && row.u && String(row.u) > String(prog.updated).slice(0, 10));
    var status = String(row.s || '');
    var extra = '';
    if (status) extra += `<span class="fav-badge">${esc(status)}</span>`;
    if (isNew) extra += '<span class="fav-badge fav-badge--new">فيه جديد</span>';
    var progressLine = lastNum
      ? `<span class="fav-progress">وصلت للفصل ${lastNum}${Number(row.c) ? ` من ${Number(row.c)}` : ''}</span>`
      : '';
    return `<li class="novel-grid__item">
      <a class="novel-card" href="${esc(row.h)}">
        <span class="novel-card__cover">${cover ? `<img class="fav-cover" src="${esc(cover)}" alt="" loading="lazy">` : ''}</span>
        <span class="novel-card__title" title="${esc(row.t)}">${esc(row.t)}</span>
        <span class="novel-card__meta"><span>${Number(row.c) || 0} فصل</span>${extra}</span>
        ${progressLine}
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
    var mode = (document.getElementById('fav-sort') || {}).value || 'added';
    var prog = progressMap();
    rows.sort(function (a, b) {
      if (mode === 'updated') return String(b.u || '').localeCompare(String(a.u || ''));
      if (mode === 'progress') {
        var pa = parseInt(String((prog[slugOf(a.h)] || {}).chapter || '').replace(/\D+/g, ''), 10) || 0;
        var pb = parseInt(String((prog[slugOf(b.h)] || {}).chapter || '').replace(/\D+/g, ''), 10) || 0;
        var ra = Number(a.c) ? pa / Number(a.c) : 0;
        var rb = Number(b.c) ? pb / Number(b.c) : 0;
        return rb - ra;
      }
      return list.indexOf(slugOf(a.h)) - list.indexOf(slugOf(b.h));
    });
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

/* صفحة التحديثات: عرض مفصّل/مجمّع + تمييز المقروء + شارة المفضلة */
(function () {
  if (!document.body.classList.contains('page-updates')) return;
  var MODE_KEY = 'abdonovel.updates-mode';
  var FAV_KEY = 'abdonovel.fav';
  var PROGRESS_KEY = 'foxnov.progress';
  var allRows = [].slice.call(document.querySelectorAll('.update-row'));
  if (!allRows.length) return;
  var main = document.querySelector('main');
  var more = document.querySelector('.updates__more');
  var live = document.createElement('div');
  live.id = 'upd-live';
  main.insertBefore(live, more);

  function readJSON(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || '') || fallback; } catch (error) { return fallback; }
  }

  function section(title, items) {
    var el = document.createElement('section');
    el.className = 'day';
    var head = document.createElement('h2');
    head.className = 'day__head';
    head.textContent = title;
    el.appendChild(head);
    var ol = document.createElement('ol');
    ol.className = 'update-list';
    items.forEach(function (row) { ol.appendChild(row.closest('li')); });
    el.appendChild(ol);
    return el;
  }

  function applyMode(mode) {
    var labels = {};
    var heads = document.querySelectorAll('[data-day]');
    for (var h = 0; h < heads.length; h += 1) labels[heads[h].getAttribute('data-day')] = heads[h].textContent;
    var old = document.querySelectorAll('main > section.day');
    for (var i = 0; i < old.length; i += 1) old[i].parentNode.removeChild(old[i]);
    live.innerHTML = '';
    var key = mode === 'novel' ? 'data-novel' : 'data-date';
    var groups = {};
    var order = [];
    allRows.forEach(function (row) {
      var k = row.getAttribute(key) || '';
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(row);
    });
    order.forEach(function (k) {
      var items = groups[k];
      var title = mode === 'novel'
        ? (items[0].querySelector('.update-row__novel') || {}).textContent || k
        : (labels[k] || k);
      live.appendChild(section(title, items));
    });
    var buttons = document.querySelectorAll('[data-upd-mode]');
    for (var j = 0; j < buttons.length; j += 1) {
      buttons[j].setAttribute('aria-pressed', buttons[j].getAttribute('data-upd-mode') === mode ? 'true' : 'false');
    }
  }

  function decorate() {
    var favs = readJSON(FAV_KEY, []);
    var progress = readJSON(PROGRESS_KEY, {});
    allRows.forEach(function (row) {
      var slug = row.getAttribute('data-novel');
      var num = parseInt(row.getAttribute('data-num'), 10);
      var last = progress[slug] ? parseInt(String(progress[slug].chapter || '').replace(/\D+/g, ''), 10) : NaN;
      if (!isNaN(last) && !isNaN(num) && num <= last) row.classList.add('is-read');
      var novelEl = row.querySelector('.update-row__novel');
      if (novelEl && favs.indexOf(slug) >= 0 && !novelEl.querySelector('.upd-fav')) {
        var star = document.createElement('span');
        star.className = 'upd-fav';
        star.setAttribute('aria-label', 'في المفضلة');
        star.textContent = '★';
        novelEl.appendChild(star);
      }
    });
  }

  var mode = localStorage.getItem(MODE_KEY) === 'novel' ? 'novel' : 'day';
  applyMode(mode);
  decorate();

  document.addEventListener('click', function (event) {
    var btn = event.target.closest ? event.target.closest('[data-upd-mode]') : null;
    if (!btn) return;
    event.preventDefault();
    var next = btn.getAttribute('data-upd-mode');
    try { localStorage.setItem(MODE_KEY, next); } catch (error) { /* مقفول */ }
    applyMode(next);
  });
})();

/* زر الرجوع في صفحة الرواية: يرجّع للخلف لو الدخول كان من جوّه الموقع، وإلا href="/" هو اللي بيشتغل */
(function () {
  var link = document.querySelector('[data-back]');
  if (!link) return;
  link.addEventListener('click', function (event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var ref = document.referrer || '';
    if (!ref || ref.indexOf(location.origin) !== 0) return;
    event.preventDefault();
    window.history.back();
  });
})();

/* إعدادات الموقع وقت التشغيل: اسم الموقع · الإعلان العلوي · تعطيل التعليقات */
(function () {
  'use strict';

  var CACHE_KEY = 'abdonovel.siteConfig';
  var CACHE_MS = 60 * 1000;

  function apply(config) {
    if (!config) return;
    window.__siteConfig = config;

    var name = String(config.site_name || '').trim();
    if (name) {
      var brand = document.querySelector('.brand__name');
      if (brand && brand.textContent.trim() !== name) brand.textContent = name;
      var named = document.querySelectorAll('[data-site-name]');
      for (var i = 0; i < named.length; i += 1) named[i].textContent = name;
    }

    var announcement = String(config.announcement || '').trim();
    if (announcement && document.body && !document.querySelector('.announce')) {
      var bar = document.createElement('div');
      bar.className = 'announce';
      bar.setAttribute('role', 'status');
      bar.textContent = announcement;
      document.body.insertBefore(bar, document.body.firstChild);
    }

    if (config.comments_enabled === '0') {
      var blocks = document.querySelectorAll('[data-comments]');
      for (var j = 0; j < blocks.length; j += 1) blocks[j].hidden = true;
      var jump = document.getElementById('pico-comments');
      if (jump) jump.hidden = true;
    }
  }

  function cached() {
    try {
      var raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || Date.now() - parsed.at > CACHE_MS) return null;
      return parsed.value;
    } catch (error) { return null; }
  }

  function store(config) {
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), value: config })); } catch (error) { /* مقفول */ }
  }

  var ready = cached();
  if (ready) {
    apply(ready);
    return;
  }

  fetch('/api/site-config', { credentials: 'same-origin', headers: { accept: 'application/json' } })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (data) {
      if (!data || !data.ok || !data.settings) return;
      store(data.settings);
      apply(data.settings);
    })
    .catch(function () { /* السيرفر مش متاح — الصفحة بتكمل عادي */ });
})();
