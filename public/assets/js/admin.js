/* صفحة الإشراف — بتكلّم /api/admin/comments (البروكسي بيرفض أي حد مش مسؤول).
   كل النصوص من السيرفر بتترسم بـ textContent. */
(function () {
  'use strict';

  var state = document.getElementById('admin-state');
  var list = document.getElementById('admin-list');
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

  function line(label, value) {
    var p = document.createElement('p');
    p.className = 'admin__meta';
    p.textContent = label + ': ' + value;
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

    li.appendChild(line('الحالة', comment.status === 'hidden' ? 'مخفي' : 'ظاهر'));
    li.appendChild(line('التاريخ', String(comment.created_at || '').slice(0, 16).replace('T', ' ')));
    if (comment.user_id) li.appendChild(line('حساب', '#' + comment.user_id));

    var actions = document.createElement('div');
    actions.className = 'admin__actions';

    function button(label, action, kind) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'admin__btn' + (kind ? ' ' + kind : '');
      btn.textContent = label;
      btn.addEventListener('click', function () {
        btn.disabled = true;
        setState('بيتنفّذ…');
        api('POST', { id: comment.id, action: action }).then(function (data) {
          if (data && data.ok) {
            load();
          } else {
            setState((data && data.message) || 'الطلب فشل.', true);
            btn.disabled = false;
          }
        }).catch(function () {
          setState('مش قادرين نوصل للسيرفر.', true);
          btn.disabled = false;
        });
      });
      return btn;
    }

    if (comment.status === 'hidden') {
      actions.appendChild(button('رجّعه', 'publish'));
    } else {
      actions.appendChild(button('اخفيه', 'hide'));
    }
    actions.appendChild(button('امسحه', 'delete', 'is-danger'));
    li.appendChild(actions);

    return li;
  }

  function load() {
    setState('بيحمّل…');
    api('GET').then(function (data) {
      list.textContent = '';
      if (!data || !data.ok) {
        setState((data && data.message) || 'مش قادرين نجيب التعليقات.', true);
        return;
      }
      var comments = data.comments || [];
      last = comments;
      if (!comments.length) {
        setState(current === 'reported' ? 'مفيش تعليقات مبلَّغ عنها.' : 'مفيش حاجة هنا.');
        return;
      }
      paint(comments);
    }).catch(function () { setState('مش قادرين نوصل للسيرفر.', true); });
  }

  function paint(comments) {
    list.textContent = '';
    var shown = (comments || []).filter(matches);
    setState(shown.length ? '' : 'مفيش نتايج مطابقة.');
    if (count) count.textContent = shown.length + ' من ' + (comments || []).length;
    shown.forEach(function (comment) { list.appendChild(item(comment)); });
  }

  for (var i = 0; i < tabs.length; i += 1) {
    tabs[i].addEventListener('click', function (event) {
      current = event.currentTarget.getAttribute('data-filter');
      for (var j = 0; j < tabs.length; j += 1) tabs[j].classList.toggle('is-on', tabs[j] === event.currentTarget);
      load();
    });
  }

  load();
})();
