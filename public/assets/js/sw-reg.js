/* تسجيل الـservice worker — أي فشل هنا ما يكسرش القراءة العادية.
   كمان: بيدوّر على تحديث عند كل فتح/رجوع للتطبيق، ولو النسخة الجديدة خدت التحكم
   بيعمل reload مرة واحدة بعد ما يقول «في تحديث». */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var body = document.body;
  var stamp = (body && body.getAttribute('data-stamp')) || '1';
  var hadController = !!navigator.serviceWorker.controller;
  var reloading = false;

  function toast() {
    if (document.getElementById('sw-update-note')) return;
    var el = document.createElement('div');
    el.id = 'sw-update-note';
    el.className = 'sw-update';
    el.setAttribute('role', 'status');
    el.textContent = 'في تحديث — بنحدّث الصفحة…';
    document.body.appendChild(el);
  }

  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadController) { hadController = true; return; }
    if (reloading) return;
    // وانت وسط فصل: مفيش reload. النسخة الجديدة بتاخد التحكم، والفصل الجاي
    // بيفتح منها — أحسن من إن الصفحة تنط من تحت إيدك وانت بتقرا.
    if (document.body && document.body.classList.contains('page-reader')) return;
    reloading = true;
    toast();
    window.setTimeout(function () { window.location.reload(); }, 700);
  });

  function checkForUpdate() {
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg && reg.update) reg.update().catch(function () {});
    }).catch(function () {});
  }

  function register() {
    try {
      navigator.serviceWorker.register('/sw.js?v=' + encodeURIComponent(stamp), { scope: '/' })
        .then(checkForUpdate)
        .catch(function () {});
    } catch (e) { /* تجاهل */ }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') checkForUpdate();
  });

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
})();
