// بيتنفذ قبل الرسم: بيحدد الوضع (نهاري/ليلي) عشان الصفحة ما ترمشش
(function () {
  try {
    var stored = localStorage.getItem('abdonovel.theme');
    var system = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = stored === 'dark' || stored === 'light' ? stored : system;
  } catch (error) {
    document.documentElement.dataset.theme = 'light';
  }
})();
