/* الرئيسية: الترحيب بالاسم الشخصي، آخر 3 روايات قرأها، وترشيح روايتين على تاريخ القراءة. */
(function () {
  'use strict';
  var PROGRESS_KEY = 'foxnov.progress';

  function readProgress() {
    try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {}; } catch (error) { return {}; }
  }

  function readIndex() {
    var node = document.getElementById('search-index');
    if (!node) return [];
    try { return JSON.parse(node.textContent) || []; } catch (error) { return []; }
  }

  // ===== الترحيب بالاسم: محفوظ محليًا (شغّال أوفلاين) + تعديل inline بقلم =====
  var NAME_KEY = 'fox.name';
  // مصدر الاسم: 'account' = جاي من الحساب (بيتحدّث لو اتغيّر)، 'manual' = المستخدم كتبه بإيده
  var NAME_SRC_KEY = 'fox.name.src';
  var greet = document.getElementById('home-greet');
  var avatar = document.getElementById('home-avatar');
  var helloBox = document.getElementById('home-hello');
  var editBtn = document.getElementById('home-name-edit');
  var nameForm = document.getElementById('home-name-form');
  var nameInput = document.getElementById('home-name-input');
  var PERSON_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.6-3.9 3.7-6.2 7.5-6.2s6.9 2.3 7.5 6.2"/></svg>';
  var AR2LAT = { 'ا':'A','أ':'A','إ':'A','آ':'A','ب':'B','ت':'T','ث':'T','ج':'J','ح':'H','خ':'K',
    'د':'D','ذ':'D','ر':'R','ز':'Z','س':'S','ش':'S','ص':'S','ض':'D','ط':'T','ظ':'Z','ع':'A','غ':'G',
    'ف':'F','ق':'Q','ك':'K','ل':'L','م':'M','ن':'N','ه':'H','و':'W','ي':'Y','ى':'Y','ة':'H','ء':'A',
    'ئ':'Y','ؤ':'W','ٱ':'A' };

  function readName() {
    try { return String(localStorage.getItem(NAME_KEY) || '').trim(); } catch (error) { return ''; }
  }

  function readNameSrc() {
    try { return String(localStorage.getItem(NAME_SRC_KEY) || ''); } catch (error) { return ''; }
  }

  // أول كلمة من الاسم — نفس القاعدة اللي كانت بتقصّ الاسم غلط، محتاجينها عشان نتعرف على القيم القديمة
  function firstWord(value) {
    return String(value || '').split(/[\s._-]+/)[0];
  }

  function saveName(value, src) {
    try {
      if (value) {
        localStorage.setItem(NAME_KEY, value);
        localStorage.setItem(NAME_SRC_KEY, src === 'account' ? 'account' : 'manual');
      } else {
        localStorage.removeItem(NAME_KEY);
        localStorage.removeItem(NAME_SRC_KEY);
      }
    } catch (error) { /* التخزين مقفول: التحية بتتحدث في الصفحة بس */ }
  }

  function paintName() {
    var name = readName();
    if (greet) {
      // «مرحبًا» والاسم على نفس المقاس، والاسم لوحده بألوان فوكس (تدرّج العلامة)
      greet.textContent = '';
      var label = document.createElement('span');
      label.className = 'home-hello__label';
      label.textContent = name ? 'مرحبًا ' : 'مرحبًا بكم في ';
      greet.appendChild(label);
      if (name) {
        var who = document.createElement('span');
        who.className = 'home-hello__name';
        who.textContent = name;
        greet.appendChild(who);
      } else {
        var brand = document.createElement('span');
        brand.className = 'home-hello__name';
        brand.textContent = 'فوكس نوفل';
        greet.appendChild(brand);
      }
    }
    if (avatar) {
      avatar.textContent = '';
      if (name) {
        var ch = name.charAt(0);
        var lat = AR2LAT[ch] || (/[A-Za-z]/.test(ch) ? ch : '');
        avatar.textContent = (lat || ch).toUpperCase();
      } else {
        avatar.innerHTML = PERSON_ICON;
      }
    }
  }

  function openEditor() {
    if (!nameForm || !helloBox) return;
    nameInput.value = readName();
    helloBox.hidden = true;
    nameForm.hidden = false;
    nameInput.focus();
    try { nameInput.setSelectionRange(nameInput.value.length, nameInput.value.length); } catch (error) {}
  }

  function closeEditor() {
    if (!nameForm || !helloBox) return;
    nameForm.hidden = true;
    helloBox.hidden = false;
  }

  if (greet && nameForm && nameInput) {
    paintName();
    if (editBtn) editBtn.addEventListener('click', openEditor);
    nameForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var value = String(nameInput.value || '').trim().slice(0, 24);
      saveName(value);
      paintName();
      closeEditor();
      if (editBtn) editBtn.focus();
    });
    nameInput.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); closeEditor(); if (editBtn) editBtn.focus(); }
    });
    // مزامنة اسم الحساب: بناخد الاسم **كامل** (بحد ٢٤ حرف) مش أول كلمة بس.
    // وبنصلّح كمان أي قيمة قديمة اتخزنت مقصوصة قبل كده («صاحب الموقع» كانت بتتحفظ «صاحب»)،
    // بشرط إنها تكون أول كلمة من اسم الحساب فعلًا — عشان ما نمسحش اسم كتبه المستخدم بإيده.
    // والطلب نفسه مشترك مع باقي الصفحات عن طريق window.FoxMe.
    if (readNameSrc() !== 'manual') {
      (window.FoxMe ? window.FoxMe() : fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' }).then(function (res) { return res.ok ? res.json() : null; }))
        .then(function (data) {
          var serverName = String((data && data.name) || '').trim().slice(0, 24);
          if (!serverName || serverName === 'مستخدم' || serverName === '؟') return;
          var local = readName();
          if (local === serverName) return;
          // قيمة قديمة من غير علامة مصدر: نصلّحها بس لو هي أول كلمة من اسم الحساب (بج القص القديم)
          if (local && readNameSrc() !== 'account' && local !== firstWord(serverName)) return;
          saveName(serverName, 'account');
          paintName();
        })
        .catch(function () { /* أوفلاين */ });
    }
  }

  var rows = readIndex();
  var byHref = {};
  rows.forEach(function (row) { byHref[row.h] = row; });

  var progress = readProgress();
  var entries = Object.keys(progress).map(function (slug) {
    var item = progress[slug] || {};
    return { slug: slug, chapter: item.chapter, href: item.href, updated: Date.parse(item.updated || 0) || 0 };
  }).filter(function (entry) { return entry.href; })
    .sort(function (a, b) { return b.updated - a.updated; })
    .slice(0, 3);

  var list = document.getElementById('home-continue');
  var block = document.getElementById('home-continue-block');
  if (list && block && entries.length) {
    entries.forEach(function (entry) {
      var row = byHref['/novel/' + entry.slug + '/'] || {};
      var li = document.createElement('li');
      li.className = 'home-rail__item home-continue__item';
      var link = document.createElement('a');
      link.className = 'home-continue__link';
      link.href = entry.href;
      link.setAttribute('aria-label', (row.t || entry.slug) + ' — ' + (String(entry.chapter) === '0' ? 'المقدمة' : 'الفصل ' + entry.chapter));
      var cover = document.createElement('span');
      cover.className = 'home-continue__cover';
      if (row.v) {
        var img = document.createElement('img');
        img.src = String(row.v).replace('/covers/', '/covers/thumbs/');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        cover.appendChild(img);
      }
      var body = document.createElement('span');
      body.className = 'home-continue__body';
      var title = document.createElement('span');
      title.className = 'home-continue__title';
      title.textContent = row.t || entry.slug;
      var meta = document.createElement('span');
      meta.className = 'home-continue__chapter';
      meta.textContent = String(entry.chapter) === '0' ? 'المقدمة' : 'الفصل ' + entry.chapter;
      body.appendChild(title);
      body.appendChild(meta);
      var play = document.createElement('span');
      play.className = 'home-continue__play';
      play.setAttribute('aria-hidden', 'true');
      play.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
      link.appendChild(cover);
      link.appendChild(body);
      link.appendChild(play);
      li.appendChild(link);
      list.appendChild(li);
    });
    block.hidden = false;
  }

  // الترشيح: تاجات آخر اللي قراه (والكاتب)، ونستبعد أي رواية بدأها
  var started = Object.keys(progress);
  var seeds = entries.map(function (entry) { return byHref['/novel/' + entry.slug + '/']; }).filter(Boolean);
  var tagScore = {};
  seeds.forEach(function (seed) {
    String(seed.g || '').split(/\s+/).forEach(function (tag) {
      if (tag) tagScore[tag] = (tagScore[tag] || 0) + 1;
    });
  });

  var picks = rows.filter(function (row) {
    var slug = String(row.h || '').split('/')[2];
    return slug && started.indexOf(slug) === -1;
  }).map(function (row) {
    var tags = String(row.g || '').split(/\s+/);
    var score = tags.reduce(function (sum, tag) { return sum + (tagScore[tag] || 0); }, 0);
    return { row: row, score: score, chapters: row.c || 0 };
  }).sort(function (a, b) {
    if (b.score !== a.score) return b.score - a.score;
    // مفيش تاريخ قراءة كفاية: الأحدث تحديثًا الأول
    var dateA = a.row.u || '';
    var dateB = b.row.u || '';
    if (dateA !== dateB) return dateA < dateB ? 1 : -1;
    return b.chapters - a.chapters;
  }).slice(0, 3);

  var grid = document.getElementById('home-suggest');
  if (grid) {
    picks.forEach(function (pick) {
      var row = pick.row;
      var li = document.createElement('li');
      li.className = 'home-rail__item home-suggest__item';
      var link = document.createElement('a');
      link.className = 'home-suggest__link';
      link.href = row.h;
      var cover = document.createElement('span');
      cover.className = 'home-suggest__cover';
      if (row.v) {
        var img = document.createElement('img');
        img.src = String(row.v).replace('/covers/', '/covers/thumbs/');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        cover.appendChild(img);
      }
      var title = document.createElement('span');
      title.className = 'home-suggest__title';
      title.textContent = row.t || '';
      var meta = document.createElement('span');
      meta.className = 'home-suggest__meta';
      meta.textContent = row.c ? row.c + ' فصل' : '';
      link.appendChild(cover);
      link.appendChild(title);
      link.appendChild(meta);
      li.appendChild(link);
      grid.appendChild(li);
    });
    if (!picks.length && grid.parentNode) grid.parentNode.hidden = true;
  }
})();
