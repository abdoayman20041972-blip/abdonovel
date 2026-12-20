/* الرئيسية: الترحيب بالاسم الشخصي، آخر 3 روايات قرأها، وترشيح روايتين على تاريخ القراءة. */
(function () {
  'use strict';
  var PROGRESS_KEY = 'foxnov.progress';

  function firstName(full) {
    var name = String(full || '').trim();
    if (!name) return '';
    if (name.indexOf('@') > 0) name = name.split('@')[0];
    return name.split(/[\s._-]+/).filter(Boolean)[0] || '';
  }

  function readProgress() {
    try { return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}') || {}; } catch (error) { return {}; }
  }

  function readIndex() {
    var node = document.getElementById('search-index');
    if (!node) return [];
    try { return JSON.parse(node.textContent) || []; } catch (error) { return []; }
  }

  // الاسم الشخصي من الحساب — مش الإيميل
  fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      var name = firstName(data && data.name);
      var el = document.getElementById('home-name');
      if (!name || !el) return;
      // اسم لاتيني ملزوق في تحية عربية بيبان غلط: «مرحبًا بك» بدل «مرحبًا Abdo»
      el.textContent = /^[A-Za-z]/.test(name) ? ' بك' : ' ' + name;
      el.hidden = false;
    })
    .catch(function () { /* أوفلاين: الترحيب من غير اسم */ });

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
      li.className = 'home-continue__item';
      var link = document.createElement('a');
      link.className = 'home-continue__link';
      link.href = entry.href;
      var title = document.createElement('span');
      title.className = 'home-continue__title';
      title.textContent = row.t || entry.slug;
      var meta = document.createElement('span');
      meta.className = 'home-continue__chapter';
      meta.textContent = String(entry.chapter) === '0' ? 'المقدمة' : 'الفصل ' + entry.chapter;
      link.appendChild(title);
      link.appendChild(meta);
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
  }).slice(0, 2);

  var grid = document.getElementById('home-suggest');
  if (grid) {
    picks.forEach(function (pick) {
      var row = pick.row;
      var li = document.createElement('li');
      li.className = 'novel-grid__item';
      var link = document.createElement('a');
      link.className = 'novel-card';
      link.href = row.h;
      var cover = document.createElement('span');
      cover.className = 'novel-card__cover';
      if (row.v) {
        var img = document.createElement('img');
        img.src = String(row.v).replace('/covers/', '/covers/thumbs/');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        cover.appendChild(img);
      }
      var title = document.createElement('span');
      title.className = 'novel-card__title';
      title.textContent = row.t || '';
      var meta = document.createElement('span');
      meta.className = 'novel-card__meta';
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
