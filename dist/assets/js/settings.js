/* صفحة الإعدادات: الإيميل + اختيار المظهر (+ لينك الأدمن لو الحساب أدمن). */
(function () {
  'use strict';

  var mail = document.getElementById('set-email');
  var adminBox = document.getElementById('set-admin');
  var themes = document.getElementById('set-themes');

  function paintPressed() {
    if (!themes) return;
    var choice = document.documentElement.dataset.themeChoice || (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'wood');
    themes.querySelectorAll('[data-set-theme]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-set-theme') === choice));
    });
  }

  if (themes) {
    themes.addEventListener('click', function (event) {
      var button = event.target.closest('[data-set-theme]');
      if (!button) return;
      document.dispatchEvent(new CustomEvent('fox:set-theme', { detail: button.getAttribute('data-set-theme') }));
      paintPressed();
    });
    paintPressed();
  }

  if (window.fetch) {
    fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) {
        if (!data || !data.ok || !data.signedIn) return;
        if (mail) mail.textContent = String(data.email || '').trim() || 'حساب المالك';
        if (adminBox && data.role === 'admin') adminBox.hidden = false;
      })
      .catch(function () { /* مش مشكلة: الصفحة بتفضل شغالة */ });
  }
})();
