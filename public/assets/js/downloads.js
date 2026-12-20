/* التنزيل للقراءة أوفلاين — المرحلتين ب وج
   الفصول المنزّلة بتتخزّن في IndexedDB (صفحة HTML كاملة لكل فصل)،
   والـservice worker بيرجّعها لما النت يقطع. أي فشل هنا ما بيكسرش القراءة العادية. */
(function () {
  'use strict';

  var DB_NAME = 'abdonovel-dl';
  var DB_VERSION = 1;
  var CHAPTERS = 'chapters';
  var META = 'meta';
  var CONCURRENCY = 3;

  var dbPromise = null;

  // حد التنزيلات من إعدادات الموقع (0 = مفيش حد)
  var siteLimit = 0;
  fetch('/api/site-config', { credentials: 'same-origin', headers: { accept: 'application/json' } })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (data) {
      if (data && data.ok && data.settings) siteLimit = parseInt(data.settings.download_limit, 10) || 0;
    })
    .catch(function () { /* السيرفر مش متاح */ });

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!('indexedDB' in window)) { reject(new Error('idb-missing')); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(CHAPTERS)) db.createObjectStore(CHAPTERS, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'key' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('idb-open')); };
      req.onblocked = function () { reject(new Error('idb-blocked')); };
    });
    dbPromise.catch(function () { dbPromise = null; });
    return dbPromise;
  }

  function keyOf(slug, num) { return slug + '#' + num; }

  function decode(value) {
    return String(value || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  }

  // اسم الفصل واسم الرواية بيتقروا من صفحة الفصل نفسها وقت التنزيل، عشان صفحة التنزيلات تعرضهم من غير نت
  function bodyAttr(html, name) {
    var match = new RegExp('<body[^>]*data-' + name + '="([^"]*)"').exec(String(html || ''));
    return match ? decode(match[1]) : '';
  }

  function read(fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx;
        try { tx = db.transaction([CHAPTERS, META], 'readonly'); } catch (e) { reject(e); return; }
        var result;
        var req;
        try { req = fn(tx.objectStore(CHAPTERS), tx.objectStore(META)); } catch (e) { reject(e); return; }
        if (req) req.onsuccess = function () { result = req.result; };
        tx.oncomplete = function () { resolve(result); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function write(fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx;
        try { tx = db.transaction([CHAPTERS, META], 'readwrite'); } catch (e) { reject(e); return; }
        var out;
        try { out = fn(tx.objectStore(CHAPTERS), tx.objectStore(META)); } catch (e) { reject(e); return; }
        tx.oncomplete = function () { resolve(out); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function save(slug, num, html, stamp) {
    ensurePersist();
    var bytes = html.length;
    var now = Date.now();
    return write(function (chapters, meta) {
      var key = keyOf(slug, num);
      chapters.put({ key: key, slug: slug, num: num, html: html, ts: now });
      meta.put({ key: key, slug: slug, num: num, bytes: bytes, stamp: stamp, ts: now, label: bodyAttr(html, 'label'), novel: bodyAttr(html, 'novel') });
      return bytes;
    });
  }

  // سجلات خفيفة بس (من غير الـHTML) — عشان العدّ والحجم يبقوا سريعين
  function listMeta(slug) {
    return read(function (chapters, meta) { return meta.getAll(); }).then(function (all) {
      return (all || []).filter(function (row) { return row && row.slug === slug; });
    });
  }

  // كل الفصول المنزّلة على الجهاز (كل الروايات) — لصفحة التنزيلات
  function listAll() {
    return read(function (chapters, meta) { return meta.getAll(); }).then(function (all) {
      return (all || []).filter(function (row) { return row && row.slug && typeof row.num === 'number'; });
    });
  }

  function clearSlug(slug) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction([CHAPTERS, META], 'readwrite');
        var chapters = tx.objectStore(CHAPTERS);
        var meta = tx.objectStore(META);
        var removed = 0;
        var cursor = meta.openCursor();
        cursor.onsuccess = function () {
          var cur = cursor.result;
          if (!cur) return;
          if (cur.value && cur.value.slug === slug) {
            chapters.delete(cur.value.key);
            cur.delete();
            removed++;
          }
          cur.continue();
        };
        tx.oncomplete = function () { resolve(removed); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  // مسح فصل واحد من المنزّل
  function deleteOne(slug, num) {
    return write(function (chapters, meta) {
      var key = keyOf(slug, num);
      chapters.delete(key);
      meta.delete(key);
      return true;
    });
  }

  // تخزين دائم: من غير كده المتصفح ممكن يمسح كل الفصول المنزّلة لوحده
  var persistPromise = null;
  function ensurePersist() {
    if (persistPromise) return persistPromise;
    if (!navigator.storage || !navigator.storage.persist) { persistPromise = Promise.resolve(false); return persistPromise; }
    persistPromise = navigator.storage.persist().then(function (granted) {
      return !!granted;
    }).catch(function () { return false; });
    return persistPromise;
  }

  function currentStamp() {
    return (document.body && document.body.getAttribute('data-stamp')) || '1';
  }

  function download(slug, nums, onProgress) {
    var queue = nums.slice();
    var state = { done: 0, failed: 0, total: nums.length, stopped: false };
    var stamp = currentStamp();

    function tick() { if (onProgress) { try { onProgress(state); } catch (e) { /* تجاهل */ } } }

    function worker() {
      if (state.stopped) return Promise.resolve();
      var num = queue.shift();
      if (num === undefined) return Promise.resolve();
      var url = '/novel/' + encodeURIComponent(slug) + '/' + num + '/';
      return fetch(url, { credentials: 'same-origin' }).then(function (res) {
        // تحويل (زي صفحة الدخول لما الجلسة تنتهي) مش فصل: مانخزّنوش
        if (!res || !res.ok || res.redirected) throw new Error('http ' + (res ? res.status : 0));
        return res.text();
      }).then(function (html) {
        // صفحة ناقصة أو صفحة خطأ أو صفحة مش فيها نص الفصل مش بنخزّنها
        if (!html || html.length < 2000 || html.indexOf('<article class="prose"') === -1) throw new Error('short');
        return save(slug, num, html, stamp);
      }).then(function () { state.done++; tick(); }, function () { state.failed++; tick(); })
        .then(worker);
    }

    var workers = [];
    var lanes = Math.min(CONCURRENCY, queue.length);
    for (var i = 0; i < lanes; i++) workers.push(worker());

    return {
      state: state,
      promise: Promise.all(workers).then(function () { return state; }),
      stop: function () { state.stopped = true; queue.length = 0; }
    };
  }

  function fmtSize(bytes) {
    if (!bytes || bytes < 1) return '0 ميجا';
    var mb = bytes / (1024 * 1024);
    if (mb >= 0.05) return (Math.round(mb * 10) / 10) + ' ميجا';
    return Math.max(1, Math.round(bytes / 1024)) + ' كيلو';
  }

  /* ---------- بلوك التنزيل ---------- */

  function initBlock(root) {
    var slug = root.getAttribute('data-slug') || '';
    var total = parseInt(root.getAttribute('data-total'), 10) || 0;
    var startBtn = root.querySelector('[data-dl-start]');
    var clearBtn = root.querySelector('[data-dl-clear]');
    var metaEl = root.querySelector('[data-dl-meta]');
    var bar = root.querySelector('[data-dl-bar]');
    var fill = root.querySelector('[data-dl-fill]');
    var quotaEl = root.querySelector('[data-dl-quota]');
    var staleEl = root.querySelector('[data-dl-stale]');
    var customInput = root.querySelector('[data-dl-custom]');
    var countWrap = root.querySelector('#dl-count-chips');
    var fromInput = root.querySelector('[data-dl-from]');
    var toInput = root.querySelector('[data-dl-to]');
    var updateBtn = root.querySelector('[data-dl-update]');
    var allBtn = root.querySelector('[data-dl-all]');
    var allState = root.querySelector('[data-dl-allstate]');
    var toggleBtn = root.querySelector('[data-dl-toggle]');
    var panelEl = root.querySelector('[data-dl-panel]');
    var job = null;
    var armed = false;
    var armedTimer = 0;
    var haveSet = {};
    var staleNums = [];
    var _countMode = 'all';

    // عدد الفصول المنزّلة كان بيظهر بعد قراءة IndexedDB، فالسطر كان فاضي لحظة الدخول.
    // آخر نص معروف بيتخزن ويتحط قبل القراءة، وبعدها بيتحدّث بالرقم الحقيقي.
    var META_KEY = 'fox.dlmeta:' + slug;

    function setMeta(text) {
      if (metaEl) metaEl.textContent = text;
      if (!text) return;
      try {
        if (/^(منزّل|كل الفصول|لسه مفيش)/.test(text)) window.localStorage.setItem(META_KEY, text);
        else window.localStorage.removeItem(META_KEY);
      } catch (error) { /* التخزين مقفول */ }
    }

    try {
      var cachedMeta = window.localStorage.getItem(META_KEY);
      if (cachedMeta && metaEl && !metaEl.textContent) metaEl.textContent = cachedMeta;
    } catch (error) { /* التخزين مقفول */ }

    // الخريطة: الرقم المعروض (1،2،3…) ← رقم الفصل الحقيقي اللي في المسار
    var pairs = {};
    (root.getAttribute('data-pairs') || '').split(',').forEach(function (part) {
      var bits = part.split(':');
      var shown = parseInt(bits[0], 10);
      var real = parseInt(bits[1], 10);
      if (!isNaN(shown) && !isNaN(real)) pairs[shown] = real;
    });
    function realOf(shown) {
      return Object.prototype.hasOwnProperty.call(pairs, shown) ? pairs[shown] : shown;
    }
    function _shownOf(real) {
      var keys = Object.keys(pairs);
      for (var i = 0; i < keys.length; i++) {
        if (pairs[keys[i]] === real) return Number(keys[i]);
      }
      return real;
    }

    function allNums() {
      var keys = Object.keys(pairs).map(Number);
      if (keys.length) return keys.sort(function (a, b) { return a - b; });
      return (root.getAttribute('data-nums') || '').split(',')
        .map(function (part) { return parseInt(part, 10); })
        .filter(function (n) { return !isNaN(n); });
    }

    function rangeNums() {
      var all = allNums();
      if (!all.length) return [];
      var from = fromInput ? parseInt(fromInput.value, 10) : NaN;
      var to = toInput ? parseInt(toInput.value, 10) : NaN;
      if (isNaN(from)) from = all[0];
      if (isNaN(to)) to = all[all.length - 1];
      if (from > to) { var swap = from; from = to; to = swap; }
      return all.filter(function (num) { return num >= from && num <= to; });
    }

    var TRASH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/></svg>';
    var DL_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v10"/><path d="m8 10 4 4 4-4"/><path d="M5 19h14"/></svg>';

    function markRows() {
      var rows = document.querySelectorAll('.chapter-list a.chapter-row[data-id]');
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var num = parseInt(row.getAttribute('data-id'), 10);
        var have = !!haveSet[num];
        row.setAttribute('data-downloaded', have ? '1' : '0');
        var badge = row.querySelector('.chapter-row__dl');
        if (badge) badge.parentNode.removeChild(badge);
        var act = document.querySelector('[data-chapter-act="' + num + '"]');
        if (!act) continue;
        var want = have ? 'del' : 'get';
        if (act.getAttribute('data-state') === want) continue;
        act.setAttribute('data-state', want);
        act.textContent = '';
        if (have) {
          var tag = document.createElement('span');
          tag.className = 'chapter-row__dl';
          tag.textContent = 'منزّل';
          act.appendChild(tag);
          var del = document.createElement('button');
          del.type = 'button';
          del.className = 'chapter-act__btn chapter-act__del';
          del.setAttribute('data-chapter-del', String(num));
          del.setAttribute('aria-label', 'امسح الفصل ' + num + ' من المنزّل');
          del.innerHTML = TRASH;
          act.appendChild(del);
        } else {
          var get = document.createElement('button');
          get.type = 'button';
          get.className = 'chapter-act__btn';
          get.setAttribute('data-chapter-get', String(num));
          get.setAttribute('aria-label', 'نزّل الفصل ' + num);
          get.innerHTML = DL_ICON;
          act.appendChild(get);
        }
      }
    }

    function paintStale() {
      if (!staleEl) return;
      staleEl.textContent = '';
      if (!staleNums.length) { staleEl.hidden = true; return; }
      staleEl.hidden = false;
      var text = document.createElement('span');
      text.textContent = 'فيه ' + staleNums.length + ' فصل منزّل من نسخة أقدم من النشر الحالي.';
      staleEl.appendChild(text);
      var update = document.createElement('button');
      update.type = 'button';
      update.className = 'btn btn--ghost btn--sm';
      update.textContent = 'حدّث المنزّل';
      update.addEventListener('click', function () {
        if (job) return;
        run(staleNums.slice());
      });
      staleEl.appendChild(update);
    }

    function refresh() {
      return listMeta(slug).then(function (rows) {
        haveSet = {};
        staleNums = [];
        var bytes = 0;
        var stamp = currentStamp();
        rows.forEach(function (row) {
          haveSet[row.num] = true;
          bytes += row.bytes || 0;
          if (row.stamp && row.stamp !== stamp) staleNums.push(row.num);
        });
        var count = rows.length;
        var percent = total ? Math.round((count / total) * 100) : 0;
        if (!count) setMeta('لسه مفيش فصول منزّلة على الجهاز.');
        else if (count >= total) setMeta('كل الفصول منزّلة — ' + total + ' فصل · ' + fmtSize(bytes) + '.');
        else setMeta('منزّل ' + count + ' من ' + total + ' فصل (' + percent + '% · ' + fmtSize(bytes) + ').');
        if (clearBtn) clearBtn.hidden = count === 0;
        if (updateBtn) updateBtn.hidden = count === 0;
        paintStale();
        markRows();
        paintAll();
      }).catch(function () {
        if (startBtn) startBtn.hidden = true;
        if (clearBtn) clearBtn.hidden = true;
        setMeta('التنزيل مش متاح على المتصفح ده.');
      });
    }

    // زرار «تنزيل الكل»: بيقول هينزّل كام (ولا «الباقي» لو فيه منزّل)، وبيتحوّل لإيقاف وقت التنزيل
    function paintAll() {
      if (!allBtn) return;
      if (job) {
        allBtn.disabled = false;
        allBtn.textContent = 'إيقاف التنزيل';
        allBtn.setAttribute('data-stopping', '1');
        return;
      }
      allBtn.removeAttribute('data-stopping');
      var all = allNums();
      var missing = all.filter(function (num) { return !haveSet[realOf(num)]; });
      allBtn.hidden = false;
      allBtn.disabled = false;
      if (!missing.length) {
        allBtn.textContent = 'تنزيل الكل';
        if (allState) allState.hidden = false;
        return;
      }
      if (allState) allState.hidden = true;
      allBtn.textContent = (missing.length === all.length ? 'تنزيل الكل (' : 'تنزيل الباقي (') + missing.length + ')';
    }

    function run(nums) {
      if (!nums.length) return;
      if (!siteLimit) { startJob(nums); return; }
      listAll().then(function (rows) {
        var have = (rows || []).length;
        var fresh = nums.filter(function (num) { return !haveSet[num]; }).length;
        if (have + fresh > siteLimit) {
          setMeta('حد التنزيلات ' + siteLimit + ' فصل — امسح فصول الأول.');
          return;
        }
        startJob(nums);
      }).catch(function () { startJob(nums); });
    }

    function startJob(nums) {
      if (startBtn) startBtn.disabled = true;
      paintAll();
      if (bar) bar.hidden = false;
      if (fill) fill.style.width = '0%';
      job = download(slug, nums, function (state) {
        var finished = state.done + state.failed;
        var percent = state.total ? Math.round((finished / state.total) * 100) : 0;
        if (fill) fill.style.width = percent + '%';
        setMeta('بينزّل… ' + finished + ' من ' + state.total + ' (' + percent + '%)');
      });
      job.promise.then(function (state) {
        job = null;
        if (startBtn) startBtn.disabled = false;
        if (bar) bar.hidden = true;
        if (fill) fill.style.width = '0%';
        return refresh().then(function () {
          paintAll();
          if (state.stopped) setMeta('اتوقف التنزيل — نزّلت ' + state.done + ' فصل. تقدر تكمّل الباقي في أي وقت.');
          else if (state.failed) setMeta('خلص التنزيل، بس ' + state.failed + ' فصل مفتحوش. جرّب تاني.');
          else setMeta('نزّلت ' + state.done + ' فصل — هيفتحوا من غير نت.');
        });
      });
    }

    var listEl = document.querySelector('.chapter-list');
    if (listEl) {
      listEl.addEventListener('click', function (event) {
        var getBtn = event.target.closest('[data-chapter-get]');
        if (getBtn) {
          event.preventDefault();
          if (job) return;
          run([parseInt(getBtn.getAttribute('data-chapter-get'), 10)]);
          return;
        }
        var delBtn = event.target.closest('[data-chapter-del]');
        if (delBtn) {
          event.preventDefault();
          if (delBtn.getAttribute('data-armed') !== '1') {
            delBtn.setAttribute('data-armed', '1');
            delBtn.textContent = 'متأكد؟';
            window.setTimeout(function () {
              if (!delBtn.isConnected) return;
              delBtn.removeAttribute('data-armed');
              delBtn.innerHTML = TRASH;
            }, 4000);
            return;
          }
          var num = parseInt(delBtn.getAttribute('data-chapter-del'), 10);
          deleteOne(slug, num).then(function () { return refresh(); }).catch(function () { /* فشل المسح */ });
        }
      });
    }

    if (allBtn) {
      allBtn.addEventListener('click', function () {
        if (job) { job.stop(); return; }
        var missing = allNums().filter(function (num) { return !haveSet[realOf(num)]; });
        if (!missing.length) return;
        run(missing.map(realOf));
      });
    }

    if (startBtn) {
      startBtn.addEventListener('click', function () {
        if (job) return;
        var range = rangeNums();
        if (!range.length) return;
        var missing = range.filter(function (num) { return !haveSet[realOf(num)]; });
        run((missing.length ? missing : range).map(realOf));
      });
    }

    if (updateBtn) {
      updateBtn.addEventListener('click', function () {
        if (job) return;
        var have = Object.keys(haveSet).map(Number).sort(function (a, b) { return a - b; });
        if (have.length) run(have);
      });
    }

    if (toggleBtn && panelEl) {
      toggleBtn.addEventListener('click', function () {
        var open = panelEl.hasAttribute('hidden');
        if (open) panelEl.removeAttribute('hidden');
        else panelEl.setAttribute('hidden', '');
        toggleBtn.setAttribute('aria-expanded', String(open));
        root.classList.toggle('is-open', open);
        if (open) refresh();
      });
    }

    if (countWrap) {
      countWrap.addEventListener('click', function (event) {
        var button = event.target.closest('button[data-dl-count]');
        if (!button) return;
        _countMode = button.getAttribute('data-dl-count');
        if (customInput) customInput.value = '';
        countWrap.querySelectorAll('button[data-dl-count]').forEach(function (other) {
          other.setAttribute('aria-pressed', String(other === button));
        });
        refresh();
      });
    }

    if (customInput) {
      customInput.addEventListener('input', function () {
        countWrap.querySelectorAll('button[data-dl-count]').forEach(function (other) {
          other.setAttribute('aria-pressed', 'false');
        });
        refresh();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (!armed) {
          armed = true;
          clearBtn.textContent = 'متأكد؟ امسح';
          clearBtn.classList.add('is-armed');
          armedTimer = window.setTimeout(function () {
            armed = false;
            clearBtn.textContent = 'مسح';
            clearBtn.classList.remove('is-armed');
          }, 4000);
          return;
        }
        armed = false;
        window.clearTimeout(armedTimer);
        clearBtn.textContent = 'مسح';
        clearBtn.classList.remove('is-armed');
        clearBtn.disabled = true;
        clearSlug(slug).then(function () {
          clearBtn.disabled = false;
          return refresh().then(function () { setMeta('اتمسح كل المنزّل للرواية دي.'); });
        }).catch(function () {
          clearBtn.disabled = false;
          setMeta('المسح فشل. جرّب تاني.');
        });
      });
    }

    if (quotaEl && navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(function (est) {
        if (!est || !est.quota) return;
        quotaEl.textContent = fmtSize(Math.max(0, est.quota - (est.usage || 0)));
      }).catch(function () { /* مش مشكلة */ });
    }

    refresh();
  }

  /* ---------- صفحة التنزيلات ---------- */

  var ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>';

  function escText(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  // فهرس البحث (JSON في كل صفحة) فيه عنوان كل رواية وغلافها — بنستخدمه بدل أي طلب شبكة
  function novelIndex() {
    var node = document.getElementById('search-index');
    if (!node) return {};
    var map = {};
    try {
      (JSON.parse(node.textContent) || []).forEach(function (row) {
        var slug = String(row.h || '').replace(/^\/novel\//, '').replace(/\/$/, '');
        if (slug) map[slug] = row;
      });
    } catch (e) { /* فهرس تالف: بنكمل بالأسماء المخزّنة */ }
    return map;
  }

  // عدّ عربي سليم: 1 «فصل واحد» · 2 «فصلان» · 3-10 «فصول» · 11+ «فصلًا»
  function countText(n) {
    if (n === 1) return 'فصل واحد منزّل';
    if (n === 2) return 'فصلان منزّلان';
    if (n <= 10) return n + ' فصول منزّلة';
    return n + ' فصلًا منزّلًا';
  }

  function chapterLabel(row) {
    return row.label || ('الفصل ' + row.num);
  }

  // الروايات اللي فيها فصول منزّلة، وتحت كل رواية الفصول المنزّلة بس. مفيش حاجة منزّلة = صفحة فاضية.
  function renderPage() {
    var host = document.getElementById('dlpage');
    if (!host) return;
    var note = document.getElementById('dlpage-note');
    ensurePersist().then(function (granted) {
      if (!note || granted) return;
      note.hidden = false;
      note.textContent = 'التخزين مش مضمون على المتصفح ده — المتصفح ممكن يمسح الفصول المنزّلة لوحده.';
    });
    listAll().then(function (rows) {
      // مفيش أي تنزيل: سطر واحد يوضّح الحالة بدل صفحة بيضا
      if (!rows.length) {
        host.innerHTML = '<div class="empty"><p class="empty__title">لسه مفيش فصول منزّلة على الجهاز.</p>'
          + '<p class="dlpage__note">نزّل رواية من صفحتها عشان تقراها من غير إنترنت.</p></div>';
        return;
      }
      var groups = {};
      rows.forEach(function (row) {
        var group = groups[row.slug];
        if (!group) { group = groups[row.slug] = { slug: row.slug, novel: '', last: 0, rows: [] }; }
        group.rows.push(row);
        if ((row.ts || 0) > group.last) group.last = row.ts || 0;
        if (!group.novel && row.novel) group.novel = row.novel;
      });
      var index = novelIndex();
      var wanted = String(new URLSearchParams(window.location.search).get('novel') || '');

      // شاشة رواية واحدة: فصولها المنزّلة بس
      if (wanted) {
        var one = groups[wanted];
        var meta = index[wanted] || {};
        var name = meta.t || (one && one.novel) || wanted;
        var cover = meta.v ? String(meta.v).replace('/covers/', '/covers/thumbs/') : '';
        var chapters = (one ? one.rows : []).slice().sort(function (a, b) { return a.num - b.num; });
        host.innerHTML = '<a class="dlback" href="/downloads/">→ كل الروايات المنزّلة</a>'
          + '<section class="dlgroup">'
          + '<div class="dlgroup__head">'
          + '<span class="dlgroup__cover">' + (cover ? '<img src="' + escText(cover) + '" alt="" decoding="async">' : '') + '</span>'
          + '<span class="dlgroup__title">' + escText(name) + '</span>'
          + '<span class="dlgroup__count">' + countText(chapters.length) + '</span>'
          + '<span class="dl-offline-badge">متاح دون إنترنت</span>'
          + '</div>'
          + (chapters.length
            ? '<ol class="chapter-list">' + chapters.map(function (row) {
                return '<li><a class="chapter-row" href="/novel/' + escText(wanted) + '/' + row.num + '/">'
                  + '<span class="chapter-row__main"><span class="chapter-row__title">' + escText(chapterLabel(row)) + '</span></span>'
                  + '<span class="chapter-row__arrow" aria-hidden="true">' + ARROW + '</span>'
                  + '</a></li>';
              }).join('') + '</ol>'
            : '')
          + '</section>';
        return;
      }

      // قايمة الروايات بس: غلاف + اسم + عدد الفصول المنزّلة
      var list = Object.keys(groups).map(function (slug) { return groups[slug]; });
      list.sort(function (a, b) { return b.last - a.last; });
      host.innerHTML = list.map(function (group) {
        var meta = index[group.slug] || {};
        var title = meta.t || group.novel || group.slug;
        var cover = meta.v ? String(meta.v).replace('/covers/', '/covers/thumbs/') : '';
        var have = group.rows.map(function (row) { return row.num; });
        var maxHave = Math.max.apply(null, have);
        return '<article class="dlcard">'
          + '<a class="dlcard__head" href="/downloads/?novel=' + encodeURIComponent(group.slug) + '">'
          + '<span class="dlcard__cover">' + (cover ? '<img src="' + escText(cover) + '" alt="" decoding="async">' : '') + '</span>'
          + '<span class="dlcard__body">'
          + '<span class="dlcard__title">' + escText(title) + '</span>'
          + '<span class="dlcard__count">' + FOLDER + escText(countText(group.rows.length)) + '</span>'
          + '<span class="dlcard__badge">' + WIFI_OFF + 'متاح دون إنترنت</span>'
          + '</span>'
          + '</a>'
          + '<div class="dlcard__sep"></div>'
          + '<div class="dlcard__actions">'
          + '<button class="dlbtn dlbtn--primary" type="button" data-dl-new="' + escText(group.slug) + '" data-dl-max="' + maxHave + '" aria-label="تنزيل الفصول الجديدة من ' + escText(title) + '">' + DOWNLOAD + '<span class="dlbtn__txt">تنزيل الجديد</span></button>'
          + '<button class="dlbtn dlbtn--ghost" type="button" data-dl-update="' + escText(group.slug) + '" aria-label="تحديث الفصول المنزّلة من ' + escText(title) + '">' + REFRESH + '<span class="dlbtn__txt">تحديث الفصول</span></button>'
          + '</div>'
          + '</article>';
      }).join('');
    }).catch(function () {
      host.innerHTML = '<div class="empty"><p class="empty__title">مش قادرين نقرا التنزيلات على المتصفح ده.</p></div>';
    });
  }

  // صفحة الفصول مالهاش بلوك تنزيل: بنشغّل نفس المنطق على عنصر وهمي عشان
  // صفوف الفصول تتعلّم «منزّل» والفلتر يشتغل.
  function markPageRows() {
    var slug = document.body.getAttribute('data-slug') || '';
    if (!slug) return;
    var rows = document.querySelectorAll('.chapter-list a.chapter-row[data-id]');
    if (!rows.length || !document.querySelector('[data-chapter-act]')) return;
    var stub = document.createElement('div');
    stub.setAttribute('data-dl-block', '');
    stub.setAttribute('data-slug', slug);
    stub.setAttribute('data-total', String(rows.length));
    initBlock(stub);
  }

  var FOLDER = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5A2 2 0 0 1 5 5.5h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  var WIFI_OFF = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 3 18 18"/><path d="M8.5 12.5a6 6 0 0 1 7 0"/><path d="M5 9a11 11 0 0 1 3.2-1.9"/><path d="M15.8 7.1A11 11 0 0 1 19 9"/><circle cx="12" cy="17.5" r="1"/></svg>';
  var DOWNLOAD = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M5 19h14"/></svg>';
  var REFRESH = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/></svg>';

  // «تحديث الفصول»: بنعيد قراءة كل فصل منزّل ونقارنه بالنسخة المخزّنة،
  // وبنعيد تنزيل اللي اتغيّر بس. مفيش تنزيل لفصول جديدة هنا — دي شغل «تنزيل الجديد».
  function setBtnState(button, state, text) {
    if (!button) return;
    var label = button.querySelector('.dlbtn__txt');
    if (label) label.textContent = text;
    button.classList.toggle('is-busy', state === 'busy');
    button.classList.toggle('is-ok', state === 'ok');
    button.classList.toggle('is-error', state === 'error');
    button.disabled = state === 'busy';
  }

  function storedHtml(slug, num) {
    return read(function (chapters) { return chapters.get(keyOf(slug, num)); })
      .then(function (row) { return row && row.html ? row.html : ''; });
  }

  function updateChapters(slug, button) {
    setBtnState(button, 'busy', 'بيتحدّث...');
    var changed = 0;
    var failed = 0;
    listMeta(slug).then(function (rows) {
      rows.sort(function (a, b) { return a.num - b.num; });
      var index = 0;
      function next() {
        if (index >= rows.length) return Promise.resolve();
        var row = rows[index++];
        return fetch('/novel/' + encodeURIComponent(slug) + '/' + row.num + '/', { credentials: 'same-origin', cache: 'no-store' })
          .then(function (res) { return res.ok ? res.text() : null; })
          .then(function (html) {
            if (!html || html.length < 2000) { failed += 1; return null; }
            return storedHtml(slug, row.num).then(function (old) {
              if (old && old === html) return null;
              return save(slug, row.num, html, currentStamp()).then(function () { changed += 1; });
            });
          })
          .catch(function () { failed += 1; })
          .then(next);
      }
      return next();
    }).then(function () {
      if (failed && !changed) { setBtnState(button, 'error', 'تعذّر التحديث'); }
      else if (changed) { setBtnState(button, 'ok', 'اتحدّث ' + changed); }
      else { setBtnState(button, 'ok', 'كله محدّث'); }
      window.setTimeout(function () {
        if (changed) { renderPage(); return; }
        setBtnState(button, '', 'تحديث الفصول');
      }, 1500);
    }).catch(function () {
      setBtnState(button, 'error', 'تعذّر التحديث');
      window.setTimeout(function () { setBtnState(button, '', 'تحديث الفصول'); }, 1800);
    });
  }

  // «تنزيل الجديد»: بنقرا أرقام فصول الرواية من صفحة فهرسها (طلب واحد عند الضغط بس)
  function downloadNew(slug, maxHave, button) {
    var old = button.textContent;
    button.disabled = true;
    button.textContent = 'بنجيب القايمة…';
    fetch('/novel/' + encodeURIComponent(slug) + '/chapters/', { credentials: 'same-origin' })
      .then(function (res) { return res.ok ? res.text() : Promise.reject(new Error('http')); })
      .then(function (html) {
        var nums = [];
        var re = /\/novel\/[a-z0-9-]+\/(\d+)\/"/g;
        var m;
        while ((m = re.exec(html))) {
          var n = parseInt(m[1], 10);
          if (!isNaN(n) && n > maxHave) nums.push(n);
        }
        nums = nums.filter(function (n, i) { return nums.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
        if (!nums.length) { button.textContent = 'مفيش جديد'; window.setTimeout(function () { button.textContent = old; button.disabled = false; }, 1800); return; }
        button.textContent = 'بننزّل ' + nums.length + '…';
        return download(slug, nums).promise.then(function (state) {
          button.textContent = 'نزّل ' + state.done + ' فصل';
          return renderPage();
        });
      })
      .catch(function () { button.textContent = 'فشل — جرّب تاني'; })
      .then(function () { button.disabled = false; });
  }

  document.addEventListener('click', function (event) {
    if (!event.target.closest) return;
    var upd = event.target.closest('[data-dl-update]');
    if (upd) {
      event.preventDefault();
      if (upd.disabled) return;
      updateChapters(upd.getAttribute('data-dl-update'), upd);
      return;
    }
    var btn = event.target.closest('[data-dl-new]');
    if (!btn) return;
    event.preventDefault();
    downloadNew(btn.getAttribute('data-dl-new'), parseInt(btn.getAttribute('data-dl-max'), 10) || 0, btn);
  });

  function init() {
    var blocks = document.querySelectorAll('[data-dl-block]');
    for (var i = 0; i < blocks.length; i++) initBlock(blocks[i]);
    if (!blocks.length) markPageRows();
    renderPage();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.NovelDL = {
    download: download,
    listMeta: listMeta,
    listAll: listAll,
    clearSlug: clearSlug,
    fmtSize: fmtSize,
    has: function (slug, num) {
      return listMeta(slug).then(function (rows) {
        return rows.some(function (row) { return row.num === num; });
      });
    }
  };
})();

/* تحديث نسخة الفصل المنزّل في الخلفية.
   الصفحة بتتعرض من الكاش فورًا، والفetch بيحصل بعد التحميل، والسجل بيتحدّث بس
   لو نص الفصل اتغيّر فعلًا — عشان تصحيحات اللايف توصل للفصول المنزّلة من غير
   ما نمسح أي تنزيل، ومن غير داتا زيادة على اتصال محدود. فصل واحد في المرة. */
(function () {
  var body = document.body;
  if (!window.indexedDB || !body || !body.classList.contains('page-reader')) return;
  var slug = body.getAttribute('data-slug');
  var num = parseInt(body.getAttribute('data-chapter'), 10);
  if (!slug || !num) return;
  var conn = navigator.connection || {};
  if (conn.saveData || conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return;
  if (navigator.onLine === false) return;

  var key = slug + '#' + num;

  function proseOf(html) {
    var m = /<article class="prose"[^>]*>([\s\S]*?)<\/article>/.exec(html || '');
    var raw = m ? m[1] : (html || '');
    return raw.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ').trim();
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open('abdonovel-dl', 1);
      req.onupgradeneeded = function () {
        try {
          var db = req.result;
          if (!db.objectStoreNames.contains('chapters')) db.createObjectStore('chapters', { keyPath: 'key' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
        } catch (e) {}
      };
      req.onerror = function () { reject(req.error); };
      req.onblocked = function () { reject(new Error('blocked')); };
      req.onsuccess = function () { resolve(req.result); };
    });
  }

  function getRecord(db) {
    return new Promise(function (resolve) {
      var out = null;
      try {
        var tx = db.transaction(['chapters', 'meta'], 'readonly');
        var one = tx.objectStore('chapters').get(key);
        one.onsuccess = function () { out = one.result || null; };
        tx.oncomplete = function () { resolve(out); };
        tx.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }

  function putRecord(db, html) {
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(['chapters', 'meta'], 'readwrite');
        var now = Date.now();
        var commit = body.getAttribute('data-commit') || '';
        var fetchedCommit = (/data-commit="([^"]*)"/.exec(html) || [])[1] || commit;
        tx.objectStore('chapters').put({ key: key, slug: slug, num: num, html: html, ts: now });
        var metaGet = tx.objectStore('meta').get(key);
        metaGet.onsuccess = function () {
          var prev = metaGet.result || {};
          tx.objectStore('meta').put({
            key: key, slug: slug, num: num, bytes: html.length, stamp: fetchedCommit, ts: now,
            label: prev.label || body.getAttribute('data-label') || '',
            novel: prev.novel || body.getAttribute('data-novel') || ''
          });
        };
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
        tx.onabort = function () { resolve(false); };
      } catch (e) { resolve(false); }
    });
  }

  function run() {
    var db = null;
    openDb().then(function (opened) {
      db = opened;
      return getRecord(db);
    }).then(function (record) {
      if (!record || !record.html) return;
      var before = proseOf(record.html);
      return fetch(location.pathname, { credentials: 'same-origin', cache: 'no-store' })
        .then(function (res) { return res && res.ok && !res.redirected ? res.text() : null; })
        .then(function (html) {
          if (!html) return;
          // مانكتبش فوق الفصل المنزّل غير بصفحة فصل فيها النص (مش صفحة دخول/خطأ)
          if (html.indexOf('<article class="prose"') === -1) return;
          var after = proseOf(html);
          if (!after || after === before) return;
          return putRecord(db, html);
        });
    }).catch(function () { /* فشل التحديث: الكاش القديم بيفضل شغال */ })
      .then(function () { try { if (db) db.close(); } catch (e) {} });
  }

  if (document.readyState === 'complete') setTimeout(run, 1200);
  else window.addEventListener('load', function () { setTimeout(run, 1200); });
})();
