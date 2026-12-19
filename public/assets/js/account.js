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
      // الأفاتار بقى لينك لصفحة إعدادات الموقع — مفيش قايمة منسدلة
      var isOwner = data.role === 'admin' && !String(data.email || '').trim();
      var source = String(data.email || '').trim() || (isOwner ? 'A' : String(data.name || '').trim());
      if (!source || source === 'مستخدم' || source === '؟') source = 'FoxNov';
      var AR2LAT = { 'ا':'A','أ':'A','إ':'A','آ':'A','ب':'B','ت':'T','ث':'T','ج':'J','ح':'H','خ':'K',
        'د':'D','ذ':'D','ر':'R','ز':'Z','س':'S','ش':'S','ص':'S','ض':'D','ط':'T','ظ':'Z','ع':'A','غ':'G',
        'ف':'F','ق':'Q','ك':'K','ل':'L','م':'M','ن':'N','ه':'H','و':'W','ي':'Y','ى':'Y','ة':'H','ء':'A',
        'ئ':'Y','ؤ':'W','ٱ':'A' };
      var firstChar = source[0] || 'A';
      var initial = (AR2LAT[firstChar] || (/[A-Za-z]/.test(firstChar) ? firstChar : 'A')).toUpperCase();
      var link = document.createElement('a');
      link.className = 'account__avatar';
      link.href = '/settings/';
      link.textContent = initial;
      link.setAttribute('aria-label', 'إعدادات الموقع');
      slot.appendChild(link);
    }

    slot.hidden = false;
    document.documentElement.setAttribute('data-signed-in', data.signedIn ? '1' : '0');
  }

  // آخر حالة معروفة للحساب بتتخزن محليًا وتترسم قبل أي شبكة:
  // الهيدر كان بيفضل فاضي لحد ما /api/me يرد، فالأڤاتار كان «بيختفي» مع كل تنقل.
  var CACHE_KEY = 'fox.me';

  function readCache() {
    try {
      var raw = window.localStorage.getItem(CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) { return null; }
  }

  function writeCache(data) {
    try { window.localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch (error) { /* التخزين مقفول */ }
  }

  function dropCache() {
    try { window.localStorage.removeItem(CACHE_KEY); } catch (error) { /* التخزين مقفول */ }
  }

  var cached = readCache();
  if (cached && cached.ok) render(cached);

  fetch('/api/me', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (data) {
      if (!data) return;            // السيرفر رد بخطأ: نسيب اللي مرسوم
      if (data.signedIn) writeCache(data);
      else dropCache();             // مسجّل خروج: الكاش يتمسح عشان مايبانش أڤاتار قديم
      render(data);
    })
    .catch(function () { /* السيرفر مش متاح: نفضل على الكاش */ });
})();
