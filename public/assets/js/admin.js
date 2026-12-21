/* صفحة الإشراف — بتكلّم /api/admin/comments (البروكسي بيرفض أي حد مش مسؤول).
   كل النصوص من السيرفر بتترسم بـ textContent. */
(function () {
  'use strict';

  var state = document.getElementById('admin-state');
  var list = document.getElementById('admin-list');
  var empty = document.getElementById('admin-empty');
  var tabs = document.querySelectorAll('[data-filter]');
  if (!state || !list) return;

  var current = 'reported';
  var query = '';
  var last = [];
  var search = document.getElementById('admin-q');
  var count = document.getElementById('admin-count');

  if (search) {
    search.addEventListener('input', function () {
      query = search.value.trim().toLowerCase();
      paint(last);
    });
  }

  function matches(comment) {
    if (!query) return true;
    return String(comment.body || '').toLowerCase().indexOf(query) >= 0
      || String(comment.author_name || '').toLowerCase().indexOf(query) >= 0
      || String(comment.novel_slug || '').toLowerCase().indexOf(query) >= 0;
  }

  function setState(text, isError) {
    state.textContent = text;
    state.classList.toggle('is-error', Boolean(isError));
  }

  function api(method, body) {
    return fetch('/api/admin/comments' + (method === 'GET' ? '?filter=' + encodeURIComponent(current) : ''), {
      method: method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json', accept: 'application/json' } : { accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (response) { return response.json().catch(function () { return { ok: false }; }); });
  }

  // الأوقات بتيجي ISO UTC من السيرفر وبتتعرض بتوقيت جهاز الزائر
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

  function setEmpty(text) {
    if (!empty) return;
    empty.textContent = text || '';
    empty.hidden = !text;
  }

  function meta(values) {
    var p = document.createElement('p');
    p.className = 'admin__meta';
    values.forEach(function (value) {
      if (!value) return;
      var span = document.createElement('span');
      span.textContent = value;
      p.appendChild(span);
    });
    return p;
  }

  function item(comment) {
    var li = document.createElement('li');
    li.className = 'admin__item' + (comment.status === 'hidden' ? ' is-hidden' : '');

    var head = document.createElement('div');
    head.className = 'admin__row';

    var name = document.createElement('strong');
    name.textContent = comment.author_name;
    head.appendChild(name);

    var where = document.createElement('span');
    where.className = 'admin__where';
    where.textContent = comment.novel_slug + ' · فصل ' + comment.chapter_slug;
    head.appendChild(where);

    if (Number(comment.reports) > 0) {
      var badge = document.createElement('span');
      badge.className = 'admin__badge';
      badge.textContent = 'إبلاغات ' + Number(comment.reports);
      head.appendChild(badge);
    }

    li.appendChild(head);

    var body = document.createElement('p');
    body.className = 'admin__body';
    body.textContent = comment.body;
    li.appendChild(body);

    li.appendChild(meta([
      comment.status === 'hidden' ? 'مخفي' : 'ظاهر',
      stamp(comment.created_at),
      comment.user_id ? '#' + comment.user_id : '',
    ]));

    var actions = document.createElement('div');
    actions.className = 'admin__actions';

    function button(label, action, kind) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'admin__btn' + (kind ? ' ' + kind : '');
      btn.textContent = label;
      btn.addEventListener('click', function () {
        btn.disabled = true;
        btn.classList.add('is-busy');
        setState('بيتنفّذ…');
        api('POST', { id: comment.id, action: action }).then(function (data) {
          if (data && data.ok) {
            load();
          } else {
            btn.classList.remove('is-busy');
            setState((data && data.message) || 'الطلب فشل.', true);
            btn.disabled = false;
          }
        }).catch(function () {
          btn.classList.remove('is-busy');
          setState('مش قادرين نوصل للسيرفر.', true);
          btn.disabled = false;
        });
      });
      return btn;
    }

    if (comment.status === 'hidden') {
      actions.appendChild(button('رجّعه', 'publish', 'admin__btn--primary'));
    } else {
      actions.appendChild(button('اخفيه', 'hide', 'admin__btn--primary'));
    }
    actions.appendChild(button('امسحه', 'delete', 'admin__btn--danger'));
    li.appendChild(actions);

    return li;
  }

  function load() {
    setState('بيحمّل…');
    setEmpty('');
    api('GET').then(function (data) {
      list.textContent = '';
      if (!data || !data.ok) {
        setState((data && data.message) || 'مش قادرين نجيب التعليقات.', true);
        return;
      }
      var comments = data.comments || [];
      last = comments;
      if (!comments.length) {
        setState('');
        setEmpty(current === 'hidden' ? 'مفيش تعليقات مخفية' : current === 'all' ? 'مفيش تعليقات' : 'مفيش تعليقات مبلَّغ عنها');
        return;
      }
      paint(comments);
    }).catch(function () { setState('مش قادرين نوصل للسيرفر.', true); });
  }

  function paint(comments) {
    list.textContent = '';
    var shown = (comments || []).filter(matches);
    setState('');
    setEmpty(shown.length ? '' : 'مفيش نتايج مطابقة');
    if (count) count.textContent = shown.length + ' من ' + (comments || []).length;
    shown.forEach(function (comment) { list.appendChild(item(comment)); });
  }

  for (var i = 0; i < tabs.length; i += 1) {
    tabs[i].addEventListener('click', function (event) {
      current = event.currentTarget.getAttribute('data-filter');
      for (var j = 0; j < tabs.length; j += 1) {
        var on = tabs[j] === event.currentTarget;
        tabs[j].classList.toggle('is-on', on);
        tabs[j].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      load();
    });
  }

  load();
})();
