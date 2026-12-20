/* صفحة الإشراف — الإحصائيات: /api/admin/stats + أعداد المحتوى من ملف البناء. */
(function () {
  'use strict';

  var grid = document.getElementById('stats-grid');
  var state = document.getElementById('stats-state');
  if (!grid || !state) return;

  function card(value, label) {
    var box = document.createElement('div');
    box.className = 'admin__stat';
    var b = document.createElement('b');
    b.textContent = String(value);
    var span = document.createElement('span');
    span.textContent = label;
    box.appendChild(b);
    box.appendChild(span);
    return box;
  }

  function paint(entries) {
    grid.textContent = '';
    entries.forEach(function (entry) { grid.appendChild(card(entry[0], entry[1])); });
  }

  fetch('/api/admin/stats', { credentials: 'same-origin', headers: { accept: 'application/json' } })
    .then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
    .then(function (data) {
      if (!data || !data.ok) {
        state.textContent = (data && data.message) || 'مش قادرين نجيب الإحصائيات.';
        state.classList.add('is-error');
        return;
      }
      var s = data.stats || {};
      state.textContent = '';
      var entries = [
        [s.users || 0, 'مستخدمين'],
        [s.admins || 0, 'أدمن'],
        [s.new_users_24h || 0, 'جدد ٢٤س'],
        [s.comments || 0, 'تعليقات'],
        [s.published || 0, 'ظاهرة'],
        [s.hidden || 0, 'مخفية'],
        [s.reported || 0, 'مبلَّغ عنها'],
        [s.comments_24h || 0, 'تعليقات ٢٤س'],
        [s.favorites || 0, 'مفضلة'],
        [s.readers || 0, 'قراء'],
        [s.reading_rows || 0, 'مواضع قراءة'],
      ];
      paint(entries);
      return fetch('/assets/admin-content.json', { headers: { accept: 'application/json' } })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (content) {
          if (!content) return;
          paint(entries.concat([[content.novels || 0, 'روايات'], [content.chapters || 0, 'فصول']]));
        })
        .catch(function () {});
    })
    .catch(function () {
      state.textContent = 'مش قادرين نوصل للسيرفر.';
      state.classList.add('is-error');
    });
})();
