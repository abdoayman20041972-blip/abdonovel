// الرئيسية وصفحة الفصول: زرار الوضع + كارت «كمّل من حيث وقفت»
(function () {
  'use strict';

  var THEME_KEY = 'salma.theme';
  var POS_KEY = 'salma.reader.pos';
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

  var card = document.getElementById('resume');
  var value = document.getElementById('resume-value');
  var link = document.getElementById('resume-link');
  if (!card || !value || !link) return;

  var saved;
  try { saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (error) { saved = null; }
  if (!saved || !saved.href || !saved.label) return;
  if (!(saved.percent >= 2 && saved.percent <= 97)) return;

  value.textContent = saved.label + ' — ' + saved.percent + '%';
  link.href = saved.href;
  card.hidden = false;
})();
