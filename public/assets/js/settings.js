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

/* نسخة احتياطية: تصدير/استيراد مفاتيح الموقع من localStorage بس.
   ممنوع يلمس IndexedDB بتاع التنزيلات، وممنوع يكتب مفتاح مش بتاع الموقع. */
(function () {
  'use strict';
  var PREFIXES = ['abdonovel.', 'foxnov.'];
  var exportBtn = document.getElementById('set-export');
  var importInput = document.getElementById('set-import');
  var note = document.getElementById('set-backup-note');
  if (!exportBtn || !importInput) return;

  function say(text) {
    if (!note) return;
    note.hidden = false;
    note.textContent = text;
  }

  function siteKeys() {
    var out = {};
    try {
      for (var i = 0; i < localStorage.length; i += 1) {
        var key = localStorage.key(i);
        if (!key) continue;
        if (!PREFIXES.some(function (p) { return key.indexOf(p) === 0; })) continue;
        out[key] = localStorage.getItem(key);
      }
    } catch (error) { /* التخزين مقفول */ }
    return out;
  }

  exportBtn.addEventListener('click', function () {
    var data = siteKeys();
    var count = Object.keys(data).length;
    if (!count) { say('مفيش حاجة محفوظة على الجهاز تتصدّر.'); return; }
    var payload = { app: 'foxnovel', version: 1, exportedAt: new Date().toISOString(), data: data };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'foxnovel-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    say('اتصدّرت نسخة فيها ' + count + ' مفتاح.');
  });

  importInput.addEventListener('change', function () {
    var file = importInput.files && importInput.files[0];
    if (!file) return;
    if (file.size > 1024 * 1024) { say('الملف كبير أوي — لازم يكون أقل من 1 ميجا.'); importInput.value = ''; return; }
    var reader = new FileReader();
    reader.onerror = function () { say('مقدرتش أقرا الملف.'); importInput.value = ''; };
    reader.onload = function () {
      var parsed;
      try { parsed = JSON.parse(String(reader.result || '')); } catch (error) { say('الملف مش JSON صالح.'); importInput.value = ''; return; }
      var data = parsed && parsed.data;
      if (!data || typeof data !== 'object' || Array.isArray(data)) { say('شكل الملف غلط: لازم يكون فيه data.'); importInput.value = ''; return; }
      var keys = Object.keys(data);
      if (!keys.length) { say('الملف مفيهوش أي مفتاح.'); importInput.value = ''; return; }
      var total = 0;
      for (var i = 0; i < keys.length; i += 1) {
        var key = keys[i];
        var okPrefix = PREFIXES.some(function (p) { return key.indexOf(p) === 0; });
        if (!okPrefix || typeof data[key] !== 'string') {
          say('الملف فيه مفتاح مش بتاع الموقع: ' + key);
          importInput.value = '';
          return;
        }
        total += data[key].length;
      }
      if (total > 200000) { say('الملف أكبر من المسموح.'); importInput.value = ''; return; }
      var written = 0;
      try {
        keys.forEach(function (key) { localStorage.setItem(key, data[key]); written += 1; });
      } catch (error) { say('التخزين مقفول — مقدرتش أستورد.'); importInput.value = ''; return; }
      say('اتستوردت ' + written + ' مفتاح — بنحدّث الصفحة…');
      setTimeout(function () { location.reload(); }, 900);
    };
    reader.readAsText(file);
  });
})();

/* قسم «إعدادات الموقع» ملوش محتوى غير لينك الأدمن: لو مش أدمن، القسم يتشال
   بدل ما يفضل عنوان فاضي */
setTimeout(function () {
  var link = document.getElementById('set-admin');
  if (link && link.hidden) {
    var section = link.closest ? link.closest('.set') : null;
    if (section) section.hidden = true;
  }
}, 1500);
