/* تثبيت التظليل على النص — دوال خالصة (من غير DOM) عشان تتختبر لوحدها.
   التظليل بيتخزّن بإزاحة (start/end) + النص نفسه + اللون. لو الفصل اتحدّث
   والإزاحة بقت على كلام تاني، بندوّر على النص في الفصل ونظبّط الموضع؛
   ولو النص مش موجود خالص بنسيب التظليل مكانه بدل ما نلوّن كلام غلط. */
(function (root) {
  'use strict';

  // مسافات وبيااض موحّدة، عشان فرق سطر أو مسافة زيادة مايكسرش المطابقة
  function squash(text) {
    return String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  }

  // خريطة: كل حرف في النص المضغوط بيرجّع مكانه في النص الأصلي
  function squashMap(text) {
    var source = String(text == null ? '' : text);
    var out = '';
    var map = [];
    var lastSpace = false;
    for (var i = 0; i < source.length; i += 1) {
      var ch = source.charAt(i);
      if (/\s/.test(ch)) {
        if (!lastSpace && out.length) { out += ' '; map.push(i); lastSpace = true; }
        continue;
      }
      out += ch;
      map.push(i);
      lastSpace = false;
    }
    while (out.endsWith(' ')) { out = out.slice(0, -1); map.pop(); }
    return { text: out, map: map };
  }

  function findRange(haystack, needle) {
    if (!needle) return null;
    var at = haystack.indexOf(needle);
    if (at < 0) return null;
    return { start: at, end: at + needle.length };
  }

  // بيرجّع {start,end} في النص الحالي، أو null لو مش لاقي النص
  function resolve(text, anchor) {
    var current = String(text == null ? '' : text);
    if (!anchor || typeof anchor.start !== 'number' || typeof anchor.end !== 'number') return null;
    var saved = typeof anchor.text === 'string' ? anchor.text : '';
    var start = Math.max(0, Math.min(current.length, anchor.start));
    var end = Math.max(start, Math.min(current.length, anchor.end));

    // 1) الإزاحة زي ما هي — أسرع حالة وأدقها
    if (saved && current.slice(start, end) === saved) return { start: start, end: end };
    if (!saved && end > start) return { start: start, end: end };

    if (!saved) return null;

    // 2) النص موجود في مكان تاني (الفصل اتحدّث قبله أو بعده)
    var exact = findRange(current, saved);
    if (exact) return exact;

    // 3) اختلاف مسافات/أسطر بس
    var squashedHay = squashMap(current);
    var squashedNeedle = squash(saved);
    var hit = findRange(squashedHay.text, squashedNeedle);
    if (hit) {
      return {
        start: squashedHay.map[hit.start],
        end: squashedHay.map[hit.end - 1] + 1,
      };
    }
    return null;
  }

  var api = { resolve: resolve, squash: squash, findRange: findRange };
  // eslint-disable-next-line no-undef -- تصدير CommonJS اختياري للاختبارات
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FoxHlAnchor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
