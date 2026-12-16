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
      // الحرف = أول حرف في الإيميل (uppercase) — وإلا أول حرف من الاسم
      // جلسة صاحب الموقع بكلمة السر مالهاش إيميل، فالحرف كان بيطلع «S» من الاسم العربي.
      // المطلوب أول حرف من إيميل الحساب uppercase، فجلسة المالك بتاخد «A».
      var isOwner = data.role === 'admin' && !String(data.email || '').trim();
      var source = String(data.email || '').trim() || (isOwner ? 'A' : String(data.name || '').trim());
      if (!source || source === 'مستخدم' || source === '؟') source = 'FoxNov';
      // أول حرف لاتيني دايمًا: لو الاسم عربي بنحوّل الحرف الأول لحرف لاتيني قريب
      var AR2LAT = { 'ا':'A','أ':'A','إ':'A','آ':'A','ب':'B','ت':'T','ث':'T','ج':'J','ح':'H','خ':'K',
        'د':'D','ذ':'D','ر':'R','ز':'Z','س':'S','ش':'S','ص':'S','ض':'D','ط':'T','ظ':'Z','ع':'A','غ':'G',
        'ف':'F','ق':'Q','ك':'K','ل':'L','م':'M','ن':'N','ه':'H','و':'W','ي':'Y','ى':'Y','ة':'H','ء':'A',
        'ئ':'Y','ؤ':'W','ٱ':'A' };
      var firstChar = source[0] || 'A';
      var initial = (AR2LAT[firstChar] || (/[A-Za-z]/.test(firstChar) ? firstChar : 'A')).toUpperCase();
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

      // أول سطر: «حساب المالك» على اليمين وجنبها الإيميل
      var mail = document.createElement('div');
      mail.className = 'account__mail';
      var mailLabel = document.createElement('span');
      mailLabel.className = 'account__mail-label';
      mailLabel.textContent = 'حساب المالك';
      mail.appendChild(mailLabel);
      var mailValue = document.createElement('span');
      mailValue.className = 'account__mail-value';
      mailValue.dir = 'ltr';
      mailValue.textContent = String(data.email || '').trim();
      mail.appendChild(mailValue);
      menu.appendChild(mail);

      // الترتيب: تسجيل الخروج، إعدادات الأدمن، الإعدادات
      var out = document.createElement('a');
      out.href = '/logout';
      out.className = 'account__menu-out';
      out.textContent = 'تسجيل الخروج';
      menu.appendChild(out);

      if (data.role === 'admin') {
        var admin = document.createElement('a');
        admin.href = '/admin/';
        admin.textContent = 'إعدادات الأدمن';
        menu.appendChild(admin);
      }

      var settings = document.createElement('a');
      settings.href = '/settings/';
      settings.textContent = 'الإعدادات';
      menu.appendChild(settings);

      button.addEventListener('click', function (event) {
        event.stopPropagation();
        var open = menu.hidden;
        menu.hidden = !open;
        button.setAttribute('aria-expanded', open ? 'true' : 'false');
      });

      document.addEventListener('click', function (event) {
        if (menu.hidden) return;
        if (event.target && event.target.closest && event.target.closest('.account__menu')) return;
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
