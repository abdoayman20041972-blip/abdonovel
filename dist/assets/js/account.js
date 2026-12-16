/* حالة الحساب في الهيدر — بتسأل /api/me وترسم «تسجيل دخول» أو الاسم + خروج.
   مفيش أي حاجة هنا بتكسر الصفحة لو الـJS اتأخر أو الطلب فشل: الخانة بتفضل مخفية. */
(function () {
  'use strict';

  var slot = document.getElementById('account');
  if (!slot || !window.fetch) return;

  function nextPath() {
    return encodeURIComponent(window.location.pathname + window.location.search);
  }

  function render(data) {
    slot.textContent = '';

    if (!data || !data.ok) return;

    if (!data.signedIn) {
      var login = document.createElement('a');
      login.className = 'account__link';
      login.href = '/login?next=' + nextPath();
      login.textContent = 'تسجيل دخول';
      slot.appendChild(login);
    } else {
      // دايرة أول حرف بس — الاسم الكامل ما يظهرش
      // أول حرف من اسم الحساب الحقيقي. لو الاسم مش متاح أو اسم افتراضي،
      // بنستخدم حرف ثابت («F») عشان الحرف ما يتغيّرش من «A» لـ«م» بعد التحميل.
      var rawName = String(data.name || '').trim();
      if (!rawName || rawName === 'مستخدم' || rawName === '؟') rawName = 'FoxNov';
      var initial = (rawName[0] || 'F').toUpperCase();
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'account__avatar';
      button.textContent = initial;
      button.setAttribute('aria-label', 'حسابي');
      button.setAttribute('aria-haspopup', 'true');
      button.setAttribute('aria-expanded', 'false');

      var menu = document.createElement('div');
      menu.className = 'account__menu';
      menu.hidden = true;

      var out = document.createElement('a');
      out.href = '/logout';
      out.textContent = 'تسجيل خروج';
      menu.appendChild(out);

      if (data.role === 'admin') {
        var admin = document.createElement('a');
        admin.href = '/admin/';
        admin.textContent = 'إعدادات الموقع';
        menu.appendChild(admin);
      }

      button.addEventListener('click', function (event) {
        event.stopPropagation();
        var open = menu.hidden;
        menu.hidden = !open;
        button.setAttribute('aria-expanded', open ? 'true' : 'false');
      });

      document.addEventListener('click', function () {
        menu.hidden = true;
        button.setAttribute('aria-expanded', 'false');
      });

      slot.appendChild(button);
      slot.appendChild(menu);
    }

    slot.hidden = false;
    document.documentElement.setAttribute('data-signed-in', data.signedIn ? '1' : '0');
  }

  fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(render)
    .catch(function () { /* السيرفر مش متاح: نسيب الهيدر زي ما هو */ });
})();
