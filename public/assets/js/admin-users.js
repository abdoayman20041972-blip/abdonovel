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
    [who(user.id), user.last_login_at ? stamp(user.last_login_at) : '—'].forEach(function (value) {
      if (!value) return;
      var span = document.createElement('span');
      span.textContent = value;
      meta.appendChild(span);
    });
    li.appendChild(meta);

    return li;
  }

  function pager() {
    var box = document.getElementById('users-pager');
    if (!box) {
      box = document.createElement('div');
      box.className = 'admin__pager';
      box.id = 'users-pager';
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
    var query = search ? search.value.trim() : '';
    setState('بيحمّل…');
    setEmpty('');
    var params = '?limit=' + PAGE + '&offset=' + offset + (query ? '&q=' + encodeURIComponent(query) : '');
    fetch('/api/admin/users' + params, {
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
        total = Number(data.total || 0);
        setState('');
        if (count) count.textContent = users.length + ' من ' + total;
        pager();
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
      offset = 0;
      clearTimeout(timer);
      timer = setTimeout(load, 250);
    });
  }

  load();
})();
