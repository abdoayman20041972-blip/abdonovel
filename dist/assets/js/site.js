// الرئيسية وصفحة الرواية: زرار الوضع الليلي + كارت «كمّل من حيث وقفت»
(function () {
  'use strict';

  var THEME_KEY = 'abdonovel.theme';
  var RESUME_KEY = 'abdonovel.resume';
  var root = document.documentElement;

  function setTheme(theme) {
    root.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch (error) { /* التخزين مقفول */ }
  }

  document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
    });
  });

  var card = document.querySelector('[data-resume]');
  var value = document.getElementById('resume-value');
  var link = document.getElementById('resume-link');
  if (!card || !value || !link) return;

  var saved;
  try { saved = JSON.parse(localStorage.getItem(RESUME_KEY) || 'null'); } catch (error) { saved = null; }
  if (!saved || !saved.href || !saved.label) return;

  // في صفحة الرواية الكارت بيظهر بس لو آخر قراءة كانت من نفس الرواية
  var scope = card.getAttribute('data-novel') || '';
  if (scope && saved.slug !== scope) return;
  if (!(saved.percent >= 2 && saved.percent <= 97)) return;

  value.textContent = (scope ? '' : saved.title + ' · ') + saved.label + ' — ' + saved.percent + '%';
  link.href = saved.href;
  card.hidden = false;
})();
