/* الضغط المطوّل: قائمة كروم مالهاش لازمة على عناصر التحكم (تنقّل/أزرار/كروت/أغلفة).
   النص في القارئ والتعليقات بيفضل يتحدد ويتنسخ عادي — بنمنع بس على عناصر التحكم. */
(function () {
  'use strict';
  var CONTROL = 'a, button, .novel-card, .bottom-nav, .site-head, .rhead, .drawer__nav, .chapter-list a, .dl, .icon-btn, .theme-toggle, .head-menu, img';
  var TEXT = '.prose, .comments__body, .comment__body, .page-note, .page-head, input, textarea, select, [data-selectable], [contenteditable]';
  document.addEventListener('contextmenu', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    if (target.closest(TEXT)) return;
    if (target.closest(CONTROL)) event.preventDefault();
  });
  // سحب الغلاف مايفتحش «حفظ الصورة» بالغلط
  document.querySelectorAll('.novel-card img, .cover img').forEach(function (img) {
    img.setAttribute('draggable', 'false');
  });
})();
