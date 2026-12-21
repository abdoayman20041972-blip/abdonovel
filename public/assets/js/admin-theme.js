/* لوحة الأدمن: زرار الوضع الليلي/النهاري — نفس مفاتيح الموقع */
(function () {
  'use strict';

  var KEY = 'abdonovel.theme';
  var LAST_LIGHT = 'abdonovel.theme.lastlight';
  var ALLOWED = ['white', 'wood', 'warm', 'dark'];
  var root = document.documentElement;
  var btn = document.querySelector('[data-admin-theme]');
  if (!btn) return;

  function lastLight() {
    var saved = '';
    try { saved = localStorage.getItem(LAST_LIGHT) || ''; } catch (error) { saved = ''; }
    return ALLOWED.indexOf(saved) >= 0 && saved !== 'dark' ? saved : 'wood';
  }

  function apply(theme) {
    root.dataset.theme = theme;
    root.dataset.themeChoice = theme;
    try { localStorage.setItem(KEY, theme); } catch (error) { /* مقفول */ }
    btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
  }

  btn.setAttribute('aria-pressed', root.dataset.theme === 'dark' ? 'true' : 'false');

  btn.addEventListener('click', function () {
    var current = root.dataset.theme === 'dark' ? 'dark' : 'light';
    if (current === 'dark') {
      apply(lastLight());
      return;
    }
    try { localStorage.setItem(LAST_LIGHT, root.dataset.theme || 'wood'); } catch (error) { /* مقفول */ }
    apply('dark');
  });
})();
