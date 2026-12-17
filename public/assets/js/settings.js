/* صفحة الحساب: الإيميل + لينك لوحة الإشراف لو الحساب أدمن. */
(function () {
  'use strict';

  var mail = document.getElementById('set-email');
  var adminLink = document.getElementById('set-admin');
  var nameInput = document.getElementById('set-name');
  var nameSave = document.getElementById('set-name-save');
  var nameNote = document.getElementById('set-name-note');
  var NAME_KEY = 'abdonovel:comment-name';

  function readName() {
    try { return localStorage.getItem(NAME_KEY) || ''; } catch (error) { return ''; }
  }
  function writeName(value) {
    try {
      if (value) localStorage.setItem(NAME_KEY, value);
      else localStorage.removeItem(NAME_KEY);
    } catch (error) { /* التخزين مقفول */ }
  }

  if (nameInput) nameInput.value = readName();
  if (nameSave && nameInput) {
    nameSave.addEventListener('click', function () {
      var value = String(nameInput.value || '').trim().slice(0, 24);
      if (value.length < 2) {
        if (nameNote) { nameNote.hidden = false; nameNote.textContent = 'الاسم قصير أوي (حرفين على الأقل).'; }
        nameInput.focus();
        return;
      }
      writeName(value);
      if (nameNote) { nameNote.hidden = false; nameNote.textContent = 'اتحفظ — نفس الاسم هيظهر في القايمة والتعليقات.'; }
      document.dispatchEvent(new CustomEvent('fox:name-changed'));
    });
  }

  if (!window.fetch) return;
  fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (data) {
      if (!data || !data.ok || !data.signedIn) return;
      if (mail) mail.textContent = String(data.email || '').trim() || '—';
      if (nameInput && !nameInput.value) {
        var fromMail = String(data.email || '').split('@')[0].trim();
        nameInput.value = (fromMail || String(data.name || '').trim() || '').slice(0, 24);
      }
      if (adminLink && data.role === 'admin') adminLink.hidden = false;
    })
    .catch(function () { /* الصفحة بتفضل شغالة */ });
})();
