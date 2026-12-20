// بيتنفذ قبل الرسم: بيحدد وضع القراءة (أبيض/خشبي/دافئ/داكن) عشان الصفحة ما ترمشش
(function () {
  var ALLOWED = ['white', 'wood', 'warm', 'dark'];
  // قيم النسخة القديمة تتحوّل للجديدة
  var LEGACY = { light: 'wood', sepia: 'warm' };
  try {
    var stored = localStorage.getItem('abdonovel.theme');
    if (LEGACY[stored]) stored = LEGACY[stored];
    var system = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'wood';
    // «النظام» = نتبع إعداد الجهاز، وأي قيمة مش معروفة بترجع للنظام كمان
    document.documentElement.dataset.theme = ALLOWED.indexOf(stored) >= 0 ? stored : system;
    document.documentElement.dataset.themeChoice = stored === 'system' ? 'system' : (ALLOWED.indexOf(stored) >= 0 ? stored : 'system');
  } catch (error) {
    document.documentElement.dataset.theme = 'wood';
  }
})();
