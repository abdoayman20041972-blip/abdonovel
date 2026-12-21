// اختبارات قارئ review-log: الصيغ اللي البوابة لازم تقرا منها رقم الفصل
import assert from 'node:assert/strict';
import { parseReviewLog } from './review-log-parse.mjs';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const nums = (text, opts) => parseReviewLog(text, opts).map((e) => e.num);
const uniq = (text, opts) => [...new Set(nums(text, opts))].sort((a, b) => a - b);

// 1) مدى في العنوان — الشكل اللي بيستخدمه وكيل الترجمة لدُفَع الفصول
test('مدى في العنوان: ## 1363-1366 — 21 ديسمبر 2026', () => {
  const log = '## 1363-1366 — 21 ديسمبر 2026 (المراحل الأربع)\n\n- **ترجمة:** أربع فصول.\n';
  assert.deepEqual(uniq(log), [1363, 1364, 1365, 1366]);
});

// 2) رقم الفصل لوحده في العنوان — الشكل اللي كان بيرسب قبل كده
test('رقم لوحده في العنوان: ## 437 — 21 ديسمبر 2026', () => {
  const log = '## 437 — 21 ديسمبر 2026 · «هل عنده دافع خفي؟»\n\n- **ترجمة عميقة:** 67 فقرة عندنا مقابل 67 في المصدر.\n';
  assert.deepEqual(uniq(log), [437]);
});

// 3) بادئة «الفصل» في العنوان
test('بادئة الفصل: ## الفصل 437 — 21 ديسمبر 2026', () => {
  const log = '## الفصل 437 — 21 ديسمبر 2026\n\n- **ملاحظات:** لا ملاحظات.\n';
  assert.deepEqual(uniq(log), [437]);
});

// 4) سطر غامق جوه القسم
test('سطر غامق: - **الفصول:** 437', () => {
  const log = '## مراجعة اليوم — 21 ديسمبر 2026\n\n- **الفصول:** 437\n';
  assert.deepEqual(uniq(log), [437]);
});

// 5) التاريخ نفسه مايتقراش رقم فصل
test('التاريخ في العنوان مايتقراش رقم فصل', () => {
  const log = '## ملاحظات عامة — 21 ديسمبر 2026\n\n- مفيش حاجة.\n';
  assert.deepEqual(uniq(log), []);
});

// 6) سطر غامق بنثر مايتقراش قايمة فصول
test('سطر غامق فيه نثر مايتقراش فصول', () => {
  const log = '## ملاحظات — 21 ديسمبر 2026\n\n- **الفصول:** 375 موضع في 370 فقرة داخل 115 فصل\n';
  assert.deepEqual(uniq(log), []);
});

// 7) التاريخ بيتحسب لكل مدخل صح (يوم/شهر/سنة بالعربي)
test('تاريخ المدخل: 21 ديسمبر 2026 → 2026-12-21', () => {
  const log = '## 437 — 21 ديسمبر 2026\n\n- **ترجمة:** تم.\n';
  assert.deepEqual(parseReviewLog(log).map((e) => e.date), ['2026-12-21']);
});

// 8) مدخل من غير تاريخ في العنوان: بياخد تاريخ السجل (logDate) كاحتياطي
test('مدخل من غير تاريخ بياخد logDate', () => {
  const log = '## 437\n\n- **ترجمة:** تم.\n';
  const out = parseReviewLog(log, { logDate: '2026-12-21' });
  assert.deepEqual(out.map((e) => `${e.num}@${e.date}`), ['437@2026-12-21']);
});

let failed = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log('  ✓ ' + name); }
  catch (error) { failed += 1; console.error('  ✗ ' + name + '\n    ' + error.message); }
}
console.log(failed ? `فشل ${failed} من ${tests.length}` : `نجح ${tests.length} اختبار`);
process.exit(failed ? 1 : 0);
