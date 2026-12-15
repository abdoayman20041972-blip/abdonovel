// بيتنفذ قبل الرسم: بيحدد الوضع (نهاري/ليلي) عشان الصفحة ما ترمشش
(function () {
  try {
    var stored = localStorage.getItem('abdonovel.theme');
    var system = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    var allowed = ['dark', 'light', 'sepia'];
    document.documentElement.dataset.theme = allowed.indexOf(stored) >= 0 ? stored : system;
  } catch (error) {
    document.documentElement.dataset.theme = 'light';
  }
})();
