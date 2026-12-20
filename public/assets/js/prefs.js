/* إعدادات القراءة على الحساب: حجم الخط، الوضع (ليلي/فاتح)، والمحاذاة.
   بتتحفظ محليًا دايمًا، ولو فيه تسجيل دخول بتترفع على الحساب وبتترجع منه على أي جهاز.
   مفيش أي حاجة هنا بتكسر الصفحة لو الطلب فشل أو الزائر مش داخل. */
(function () {
  'use strict';

  var KEY = 'abdonovel.prefs';
  var FIELDS = ['size', 'theme', 'align', 'font', 'lh', 'gap', 'indent', 'bright', 'speed', 'width', 'pad'];
  var subs = [];
  var signedIn = false;

  // لون الأزرار المختار من إعدادات القراءة = لون الموقع كله (--accent). الافتراضي أزرق (من CSS).
  function paintAccent() {
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem('abdonovel.settings') || '{}') || {}; } catch (error) { saved = {}; }
    var choice = saved && typeof saved.btn === 'string' && /^#[0-9a-fA-F]{6}$/.test(saved.btn) ? saved.btn : '';
    if (choice) document.documentElement.style.setProperty('--accent-choice', choice);
    else document.documentElement.style.removeProperty('--accent-choice');
  }

  paintAccent();
  window.addEventListener('storage', function (event) {
    if (event && event.key === 'abdonovel.settings') paintAccent();
  });

  function now() { return Date.now(); }

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (error) { return {}; }
  }

  function write(value) {
    try { localStorage.setItem(KEY, JSON.stringify(value)); } catch (error) { /* التخزين مقفول */ }
  }

  function emit(patch) {
    subs.forEach(function (fn) { try { fn(patch); } catch (error) { /* مشكلة في مشترك واحد مش بتوقف الباقي */ } });
  }

  function pick(source) {
    var out = {};
    FIELDS.forEach(function (field) {
      if (source && source[field] !== undefined && source[field] !== null) out[field] = source[field];
    });
    return out;
  }

  function post(patch) {
    if (!signedIn) return;
    try {
      fetch('/api/settings', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(patch),
        keepalive: true,
      }).catch(function () { /* أوفلاين: المحلي اتحفظ خلاص */ });
    } catch (error) { /* مفيش fetch */ }
  }

  // تغيير من واجهة المستخدم: بيتحفظ على الجهاز وبيتبعت للحساب (لو داخل)
  function save(patch) {
    var clean = pick(patch);
    if (!Object.keys(clean).length) return;
    write(Object.assign(read(), clean, { ts: now() }));
    post(clean);
  }

  // أول تحميل: أحدث تعديل بيكسب — الحساب لو أحدث، وإلا بنرفع اللي على الجهاز
  function pull() {
    return (window.FoxMe ? window.FoxMe() : fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' }).then(function (res) { return res.ok ? res.json() : null; }))
      .then(function (me) {
        if (!me || !me.signedIn) return null;
        signedIn = true;
        return fetch('/api/settings', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
          .then(function (res) { return res.ok ? res.json() : null; })
          .then(function (data) {
            var local = read();
            var remote = data && data.settings;
            if (!remote || !remote.updated_at) {
              var upload = pick(local);
              if (Object.keys(upload).length) post(upload);
              return null;
            }
            var remoteTs = Date.parse(remote.updated_at) || 0;
            if (remoteTs > (Number(local.ts) || 0)) {
              var incoming = pick(remote);
              write(Object.assign({}, local, incoming, { ts: remoteTs }));
              emit(incoming);
              return incoming;
            }
            var push = pick(local);
            if (Object.keys(push).length) post(push);
            return null;
          });
      })
      .catch(function () { return null; });
  }

  window.FoxPrefs = {
    read: read,
    save: save,
    pull: pull,
    on: function (fn) { if (typeof fn === 'function') subs.push(fn); },
  };
})();
