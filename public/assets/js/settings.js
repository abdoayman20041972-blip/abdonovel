/* صفحة الحساب: الإيميل + لينك لوحة الإشراف لو الحساب أدمن. */
(function () {
  'use strict';

  var mail = document.getElementById('set-email');
  var adminLink = document.getElementById('set-admin');

  if (!window.fetch) return;
  fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (data) {
      if (!data || !data.ok || !data.signedIn) return;
      if (mail) mail.textContent = String(data.email || '').trim() || '—';
      if (adminLink && data.role === 'admin') adminLink.hidden = false;
    })
    .catch(function () { /* الصفحة بتفضل شغالة */ });
})();
