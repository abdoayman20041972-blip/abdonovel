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
    // مسارات بتعمل فعل جانبي بمجرد GET: /logout بيمسح الكوكي والكاش، و/auth بيكتب
    // كوكي OAuth، و/admin و/api مش صفحات. prefetch عليها بيشغّلها من غير ضغطة.
    if (url.pathname === '/logout' || /^\/(auth|admin|api)(\/|$)/.test(url.pathname)) return;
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

  // استجابة فورية في نفس لحظة اللمس: الحالة النشطة تظهر على التاب قبل أي تنقل
  function clearPress() {
    var pressed = document.querySelectorAll('.bottom-nav__item.is-pressing');
    for (var i = 0; i < pressed.length; i += 1) pressed[i].classList.remove('is-pressing');
  }

  function markTap() {
    try { sessionStorage.setItem('fox.tap', String(Date.now())); } catch (error) { /* التخزين مقفول */ }
  }

  // التاب الملموس بيتعلّم «نشط» في نفس لحظة اللمس، والاختيار بيتخزن في sessionStorage:
  // الصفحة الجديدة بترسمه نشط من أول بكسل بدل ما الشريط يبان كأنه ماسمعش الضغطة.
  var ACTIVE_KEY = 'fox.navActive';

  function setActive(item) {
    if (!item || !item.getAttribute) return;
    var href = item.getAttribute('href');
    if (!href) return;
    var all = document.querySelectorAll('.bottom-nav [aria-current]');
    for (var i = 0; i < all.length; i += 1) all[i].removeAttribute('aria-current');
    item.setAttribute('aria-current', 'page');
    try { sessionStorage.setItem(ACTIVE_KEY, href); } catch (error) { /* التخزين مقفول */ }
  }

  document.addEventListener('pointerdown', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var item = target.closest('.bottom-nav a[href], .bottom-nav button');
    if (!item) return;
    markTap();
    item.classList.add('is-pressing');
    setActive(item);
  }, { passive: true });

  // لو الصفحة الحالية مش تبع أي تاب (زي صفحة فصل)، نكمّل من آخر تاب اتلمس —
  // بشرط إن الدخول كان من جوه الموقع. رابط جاي من بره (واتساب/جوجل) مالوش تاب سابق،
  // وإلا الشريط كان هيعرض تاب نشط غلط لمجرد إنه اتفتح في نفس التاب قبل كده.
  function restoreActive() {
    if (document.querySelector('.bottom-nav [aria-current]')) return;
    var ref = document.referrer || '';
    if (!ref) return;
    try { if (new URL(ref).origin !== location.origin) return; } catch (error) { return; }
    var href;
    try { href = sessionStorage.getItem(ACTIVE_KEY); } catch (error) { return; }
    if (!href) return;
    var links = document.querySelectorAll('.bottom-nav a[href]');
    for (var i = 0; i < links.length; i += 1) {
      if (links[i].getAttribute('href') === href) { links[i].setAttribute('aria-current', 'page'); return; }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', restoreActive);
  } else {
    restoreActive();
  }

  document.addEventListener('touchstart', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (!target.closest('.bottom-nav')) return;
    markTap();
  }, { passive: true });

  document.addEventListener('pointerup', clearPress, { passive: true });
  document.addEventListener('pointercancel', clearPress, { passive: true });
  window.addEventListener('pagehide', clearPress);

  // prerender لروابط الشريط السفلي بس: القواعد بتتبني من الشريط نفسه (مصدر واحد)،
  // فلو تاب اتشال أو اتغيّر بيسقط تلقائيًا، والصفحة الحالية مستثناة دايمًا.
  // كروم بيدعم إدخال قواعد speculation rules بعد التحميل عن طريق عنصر script.
  function prerenderNav() {
    if (!document.querySelector('.bottom-nav')) return;
    var here = location.pathname.replace(/index\.html$/, '');
    var seen = Object.create(null);
    var urls = [];
    var links = document.querySelectorAll('.bottom-nav a[href]');
    for (var i = 0; i < links.length; i += 1) {
      var url;
      try { url = new URL(links[i].href, location.href); } catch (error) { continue; }
      if (url.origin !== location.origin) continue;
      if (url.pathname.indexOf('/assets/') === 0) continue;
      if (url.pathname === here) continue;
      if (seen[url.pathname]) continue;
      seen[url.pathname] = 1;
      urls.push(url.pathname);
    }
    if (!urls.length) return;
    var rules = { prerender: [{ source: 'list', urls: urls, eagerness: 'immediate' }] };
    var script = document.createElement('script');
    script.type = 'speculationrules';
    script.textContent = JSON.stringify(rules);
    document.head.appendChild(script);
  }

  prerenderNav();

  // بعد ما الصفحة تخلص تحميلها: جهّز تابات التنقل عشان أول ضغطة تبقى فورية
  function warmNav() {
    var links = document.querySelectorAll('.bottom-nav a[href]');
    for (var i = 0; i < links.length; i += 1) prefetch(links[i]);
  }

  if (document.readyState === 'complete') {
    setTimeout(warmNav, 350);
  } else {
    window.addEventListener('load', function () { setTimeout(warmNav, 350); });
  }
})();
