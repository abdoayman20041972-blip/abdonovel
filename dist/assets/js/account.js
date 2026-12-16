/* حالة الحساب في الهيدر — بتسأل /api/me وترسم «دخول» أو الاسم + خروج.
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
      login.textContent = 'دخول';
      slot.appendChild(login);
    } else {
      var name = document.createElement('span');
      name.className = 'account__name';
      name.textContent = data.name || 'حسابي';
      slot.appendChild(name);

      if (data.role === 'admin') {
        var admin = document.createElement('a');
        admin.className = 'account__link';
        admin.href = '/admin/';
        admin.textContent = 'إشراف';
        slot.appendChild(admin);
      }

      var out = document.createElement('a');
      out.className = 'account__link';
      out.href = '/logout';
      out.textContent = 'خروج';
      slot.appendChild(out);
    }

    slot.hidden = false;
    document.documentElement.setAttribute('data-signed-in', data.signedIn ? '1' : '0');
  }

  fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(render)
    .catch(function () { /* السيرفر مش متاح: نسيب الهيدر زي ما هو */ });
})();
