/* صفحة الإشراف — القراءة: قراءة من /api/admin/reading. */
(function () {
  'use strict';

  var list = document.getElementById('reading-list');
  var novels = document.getElementById('reading-novels');
  var totals = document.getElementById('reading-totals');
  var state = document.getElementById('reading-state');
  var empty = document.getElementById('reading-empty');
  if (!list || !state) return;

  var PAGE = 25;
  var offset = 0;
  var total = 0;

  function setState(text, isError) {
    state.textContent = text || '';
    state.classList.toggle('is-error', Boolean(isError));
  }

  function setEmpty(text) {
    if (!empty) return;
    empty.textContent = text || '';
    empty.hidden = !text;
  }

  function who(value) {
    if (value === 'pw') return 'صاحب الموقع';
    return value ? '#' + value : '';
  }

  // كل الأوقات بتيجي ISO UTC من السيرفر وبتتعرض بتوقيت جهاز الزائر
  var TIME_FMT = null;
  try {
    TIME_FMT = new Intl.DateTimeFormat('sv-SE', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
  } catch (error) { TIME_FMT = null; }

  function stamp(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    if (TIME_FMT) return TIME_FMT.format(date);
    var pad = function (n) { return String(n).length < 2 ? '0' + n : String(n); };
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function card(value, label) {
    var box = document.createElement('div');
    box.className = 'admin__stat';
    var b = document.createElement('b');
    b.textContent = value;
    var span = document.createElement('span');
    span.textContent = label;
    box.appendChild(b);
    box.appendChild(span);
    return box;
  }

  function row(headParts, metaParts) {
    var li = document.createElement('li');
    li.className = 'admin__item admin__item--row';
    var head = document.createElement('div');
    head.className = 'admin__row';
    headParts.forEach(function (part) {
      if (!part) return;
      var span = document.createElement('span');
      span.className = part.className || '';
      span.textContent = part.text;
      head.appendChild(span);
    });
    li.appendChild(head);
    var meta = document.createElement('p');
    meta.className = 'admin__meta';
    (metaParts || []).forEach(function (part) {
      if (!part) return;
      var span = document.createElement('span');
      span.className = part.className || '';
      span.textContent = part.text;
      meta.appendChild(span);
    });
    li.appendChild(meta);
    return li;
  }

  function pager() {
    var box = document.getElementById('reading-pager');
    if (!box) {
      box = document.createElement('div');
      box.className = 'admin__pager';
      box.id = 'reading-pager';
      list.parentNode.insertBefore(box, list.nextSibling);
    }
    box.textContent = '';
    var pages = Math.max(1, Math.ceil(total / PAGE));
    var page = Math.floor(offset / PAGE) + 1;
    var prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'admin__btn';
    prev.textContent = 'السابق';
    prev.disabled = offset <= 0;
    prev.addEventListener('click', function () { offset = Math.max(0, offset - PAGE); load(); });
    var label = document.createElement('span');
    label.className = 'admin__page-of';
    label.textContent = 'صفحة ' + page + ' من ' + pages;
    var next = document.createElement('button');
    next.type = 'button';
    next.className = 'admin__btn';
    next.textContent = 'التالي';
    next.disabled = offset + PAGE >= total;
    next.addEventListener('click', function () { offset += PAGE; load(); });
    box.appendChild(prev);
    box.appendChild(label);
    box.appendChild(next);
    box.hidden = total <= PAGE;
  }

  function load() {
    setState('بيحمّل…');
    setEmpty('');
    fetch('/api/admin/reading?limit=' + PAGE + '&offset=' + offset, { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
      .then(function (data) {
        if (!data || !data.ok) {
          setState((data && data.message) || 'مش قادرين نجيب بيانات القراءة.', true);
          return;
        }
        setState('');
        var t = data.totals || {};
        if (t.last_at) setState('آخر نشاط: ' + stamp(t.last_at));
        if (totals) {
          totals.textContent = '';
          totals.appendChild(card(String(t.readers || 0), 'قراء'));
          totals.appendChild(card(String(t.rows || 0), 'مواضع'));
        }
        var recent = data.recent || [];
        total = Number(data.recent_total || recent.length);
        list.textContent = '';
        pager();
        if (!recent.length) {
          setEmpty('مفيش قراءة متسجلة');
        } else {
          recent.forEach(function (entry) {
            list.appendChild(row(
              [
                { text: who(entry.user_id), className: 'admin__who-cell' },
                { text: entry.novel_slug || '', className: 'admin__where' },
                { text: 'فصل ' + (entry.chapter_slug || ''), className: 'admin__where' },
              ],
              [
                { text: entry.percent === null || entry.percent === undefined ? '' : entry.percent + '%', className: 'admin__chip' },
                { text: stamp(entry.updated_at) },
              ],
            ));
          });
        }
        var byNovel = data.novels || [];
        if (novels) {
          novels.textContent = '';
          byNovel.forEach(function (entry) {
            novels.appendChild(row(
              [{ text: entry.novel_slug || '' }],
              [
                { text: String(entry.readers || 0) + ' قراء', className: 'admin__chip' },
                { text: stamp(entry.last_at) },
              ],
            ));
          });
        }
      })
      .catch(function () { setState('مش قادرين نوصل للسيرفر.', true); });
  }

  load();
})();
