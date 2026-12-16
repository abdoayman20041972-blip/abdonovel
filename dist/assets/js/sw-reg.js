/* تسجيل الـservice worker — أي فشل هنا ما يكسرش القراءة العادية */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var body = document.body;
  var stamp = (body && body.getAttribute('data-stamp')) || '1';
  function register() {
    try {
      navigator.serviceWorker.register('/sw.js?v=' + encodeURIComponent(stamp), { scope: '/' }).catch(function () {});
    } catch (e) { /* تجاهل */ }
  }
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
})();
