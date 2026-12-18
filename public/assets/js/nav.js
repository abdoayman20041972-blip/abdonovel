/* تنقّل داخلي أسرع: prefetch للروابط الداخلية + انتقال قصير بين الصفحات.
   الروابط تفضل <a href> حقيقية — لو الجافاسكريبت اتأخر أو ماشتغلش، الموقع بيفضل شغال عادي. */
(function () {
  'use strict';

  // الرجوع بالباك (وكذلك أي تنقل) يبدأ من أول الصفحة، مش من نصها
  if ('scrollRestoration' in history) {
    try { history.scrollRestoration = 'manual'; } catch (error) { /* مش مدعوم */ }
  }

  var done = Object.create(null);

  function prefetch(anchor) {
    if (!anchor || !anchor.href) return;
    if (anchor.target && anchor.target !== '_self') return;
    if (anchor.hasAttribute('download')) return;
    var rel = (anchor.getAttribute('rel') || '').toLowerCase();
    if (rel.indexOf('external') >= 0) return;
    var url;
    try { url = new URL(anchor.href, location.href); } catch (error) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search) return;
    if (url.pathname.indexOf('/assets/') === 0) return;
    if (done[url.href]) return;
    done[url.href] = 1;
    var link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = 'document';
    link.href = url.href;
    document.head.appendChild(link);
  }

  function fromEvent(event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var anchor = target.closest('a[href]');
    if (anchor) prefetch(anchor);
  }

  // لمسة الإصبع على التاب بتجهّز الصفحة الجاية قبل ما الضغطة تخلص
  document.addEventListener('pointerover', fromEvent, { passive: true });
  document.addEventListener('touchstart', fromEvent, { passive: true });
  document.addEventListener('pointerdown', fromEvent, { passive: true });
  document.addEventListener('focusin', fromEvent);
})();
