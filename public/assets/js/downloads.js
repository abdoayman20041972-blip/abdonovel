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
        if (!res || !res.ok) throw new Error('http ' + (res ? res.status : 0));
        return res.text();
      }).then(function (html) {
        // صفحة ناقصة أو صفحة خطأ مش بنخزّنها
        if (!html || html.length < 2000) throw new Error('short');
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

  /* ---------- فلتر «المنزّل بس» في صفحة الفصول ---------- */

  var filterMode = 'all';

  function applyFilter() {
    var wrap = document.getElementById('chapter-filter');
    if (!wrap) return;
    wrap.querySelectorAll('button[data-filter]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-filter') === filterMode));
    });
    document.body.setAttribute('data-chapter-filter', filterMode);
    var rows = document.querySelectorAll('.chapter-list a.chapter-row[data-id]');
    var visible = 0;
    for (var i = 0; i < rows.length; i++) {
      var shown = filterMode === 'all' || rows[i].getAttribute('data-downloaded') === '1';
      var holder = rows[i].parentElement;
      if (holder) holder.hidden = !shown;
      if (shown) visible++;
    }
    var empty = document.getElementById('chapter-filter-empty');
    if (empty) empty.hidden = !(filterMode === 'dl' && visible === 0);
  }

  function bindFilter() {
    var wrap = document.getElementById('chapter-filter');
    if (!wrap) return;
    wrap.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-filter]');
      if (!button) return;
      filterMode = button.getAttribute('data-filter');
      applyFilter();
    });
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
    var countMode = 'all';

    function setMeta(text) { if (metaEl) metaEl.textContent = text; }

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
    function shownOf(real) {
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
      applyFilter();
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
        countMode = button.getAttribute('data-dl-count');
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
        host.innerHTML = '<p class="empty__title" style="padding:2rem 0">لسه مفيش فصول منزّلة على الجهاز.</p>';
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
          + '<span class="dlgroup__count">' + chapters.length + '</span>'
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
        return '<section class="dlgroup">'
          + '<a class="dlgroup__head" href="/downloads/?novel=' + encodeURIComponent(group.slug) + '">'
          + '<span class="dlgroup__cover">' + (cover ? '<img src="' + escText(cover) + '" alt="" decoding="async">' : '') + '</span>'
          + '<span class="dlgroup__title">' + escText(title) + '</span>'
          + '<span class="dlgroup__count">' + group.rows.length + '</span>'
          + '</a></section>';
      }).join('');
    }).catch(function () {
      host.innerHTML = '<p class="empty__title" style="padding:2rem 0">مش قادرين نقرا التنزيلات على المتصفح ده.</p>';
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

  function init() {
    bindFilter();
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
