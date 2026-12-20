/* صفحة الإشراف — المستخدمين: قراءة من /api/admin/users (البروكسي بيرفض أي حد مش مسؤول). */
(function () {
  'use strict';

  var list = document.getElementById('users-list');
  var state = document.getElementById('users-state');
  var empty = document.getElementById('users-empty');
  var count = document.getElementById('users-count');
  var search = document.getElementById('users-q');
  if (!list || !state) return;

  var timer = null;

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

  function day(value) {
    return String(value || '').slice(0, 16).replace('T', ' ');
  }

  function item(user) {
    var li = document.createElement('li');
    li.className = 'admin__item admin__item--row';

    var head = document.createElement('div');
    head.className = 'admin__row';

    var name = document.createElement('strong');
    name.textContent = user.name || user.email || who(user.id);
    head.appendChild(name);

    var role = document.createElement('span');
    role.className = 'admin__chip' + (user.role === 'admin' ? ' admin__chip--admin' : '');
    role.textContent = user.role === 'admin' ? 'أدمن' : 'قارئ';
    head.appendChild(role);

    var where = document.createElement('span');
    where.className = 'admin__where';
    where.textContent = user.email || '';
    head.appendChild(where);

    li.appendChild(head);

    var meta = document.createElement('p');
    meta.className = 'admin__meta';
    [who(user.id), user.last_login_at ? day(user.last_login_at) : '—'].forEach(function (value) {
      if (!value) return;
      var span = document.createElement('span');
      span.textContent = value;
      meta.appendChild(span);
    });
    li.appendChild(meta);

    return li;
  }

  function load() {
    var query = search ? search.value.trim() : '';
    setState('بيحمّل…');
    setEmpty('');
    fetch('/api/admin/users' + (query ? '?q=' + encodeURIComponent(query) : ''), {
      credentials: 'same-origin',
      headers: { accept: 'application/json' },
    }).then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
      .then(function (data) {
        list.textContent = '';
        if (!data || !data.ok) {
          setState((data && data.message) || 'مش قادرين نجيب المستخدمين.', true);
          return;
        }
        var users = data.users || [];
        setState('');
        if (count) count.textContent = users.length + ' من ' + data.total;
        if (!users.length) {
          setEmpty(query ? 'مفيش نتايج مطابقة' : 'مفيش مستخدمين');
          return;
        }
        users.forEach(function (user) { list.appendChild(item(user)); });
      })
      .catch(function () { setState('مش قادرين نوصل للسيرفر.', true); });
  }

  if (search) {
    search.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(load, 250);
    });
  }

  load();
})();
