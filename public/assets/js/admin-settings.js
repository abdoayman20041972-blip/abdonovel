/* صفحة الإشراف — إعدادات الموقع: قراءة وحفظ عبر /api/admin/settings. */
(function () {
  'use strict';

  var form = document.getElementById('settings-form');
  var save = document.getElementById('settings-save');
  var state = document.getElementById('settings-state');
  if (!form || !state) return;

  var nameInput = document.getElementById('set-site-name');
  var announcementInput = document.getElementById('set-announcement');
  var limitInput = document.getElementById('set-download-limit');
  var commentsInput = document.getElementById('set-comments');
  var maintenanceInput = document.getElementById('set-maintenance');

  function setState(text, isError) {
    state.textContent = text || '';
    state.classList.toggle('is-error', Boolean(isError));
  }

  function fill(settings) {
    if (nameInput) nameInput.value = settings.site_name || '';
    if (announcementInput) announcementInput.value = settings.announcement || '';
    if (limitInput) limitInput.value = settings.download_limit || '';
    if (commentsInput) commentsInput.checked = settings.comments_enabled !== '0';
    if (maintenanceInput) maintenanceInput.checked = settings.maintenance === '1';
  }

  function load() {
    setState('بيحمّل…');
    fetch('/api/admin/settings', { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
      .then(function (data) {
        if (!data || !data.ok) {
          setState((data && data.message) || 'مش قادرين نجيب الإعدادات.', true);
          return;
        }
        setState('');
        fill(data.settings || {});
      })
      .catch(function () { setState('مش قادرين نوصل للسيرفر.', true); });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (save) {
      save.disabled = true;
      save.classList.add('is-busy');
    }
    setState('بيتحفظ…');
    var payload = {
      site_name: nameInput ? nameInput.value : '',
      announcement: announcementInput ? announcementInput.value : '',
      download_limit: limitInput ? limitInput.value : '',
      comments_enabled: commentsInput && commentsInput.checked ? '1' : '0',
      maintenance: maintenanceInput && maintenanceInput.checked ? '1' : '0',
    };
    fetch('/api/admin/settings', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload),
    }).then(function (response) { return response.json().catch(function () { return { ok: false }; }); })
      .then(function (data) {
        if (save) {
          save.disabled = false;
          save.classList.remove('is-busy');
        }
        if (!data || !data.ok) {
          setState((data && data.message) || 'الحفظ فشل.', true);
          return;
        }
        fill(data.settings || {});
        setState('اتحفظ');
      })
      .catch(function () {
        if (save) {
          save.disabled = false;
          save.classList.remove('is-busy');
        }
        setState('مش قادرين نوصل للسيرفر.', true);
      });
  });

  load();
})();
