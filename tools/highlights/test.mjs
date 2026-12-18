// اختبارات تثبيت التظليل على النص (من غير متصفح)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// الملف بيتحمّل في المتصفح كسكريبت عادي، فبنشغّله هنا في sandbox وناخد الدوال منه
const source = fs.readFileSync(path.join(here, '../../public/assets/js/highlight-core.js'), 'utf8');
const sandbox = { module: undefined, globalThis: null };
sandbox.globalThis = sandbox;
vm.runInNewContext(source, sandbox, { filename: 'highlight-core.js' });
const anchor = sandbox.FoxHlAnchor;

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

const TEXT = 'قال إن البحر كان هادي جدًا في أول الليل. وبعد كده قامت العاصفة.';

test('الإزاحة زي ما هي: بيرجّع نفس الموضع', () => {
  const at = anchor.resolve(TEXT, { start: 4, end: 9, text: TEXT.slice(4, 9) });
  assert.equal(at.start, 4); assert.equal(at.end, 9);
});

test('الفصل اتحدّث قبله: بيلاقي النص في مكانه الجديد', () => {
  const shifted = 'مقدمة جديدة اتضافت. ' + TEXT;
  const at = anchor.resolve(shifted, { start: 4, end: 9, text: TEXT.slice(4, 9) });
  const at2 = shifted.indexOf(TEXT.slice(4, 9));
  assert.equal(at.start, at2); assert.equal(at.end, at2 + 5);
});

test('اختلاف مسافات وأسطر بس: بيلاقيه برضه', () => {
  const spaced = TEXT.replace(' ', '   ').replace('.', '.\n\n');
  const at = anchor.resolve(spaced, { start: 4, end: 9, text: TEXT.slice(4, 9) });
  assert.ok(at && spaced.slice(at.start, at.end).trim() === TEXT.slice(4, 9).trim());
});

test('النص مش موجود خالص: بيرجّع null بدل ما يلوّن كلام غلط', () => {
  const at = anchor.resolve('نص مختلف تمامًا.', { start: 4, end: 9, text: TEXT.slice(4, 9) });
  assert.equal(at, null);
});

test('تظليل قديم من غير نص محفوظ: بيمشي على الإزاحة', () => {
  const at = anchor.resolve(TEXT, { start: 4, end: 9 });
  assert.equal(at.start, 4); assert.equal(at.end, 9);
});

test('إزاحة خارج حدود النص: مابيكسرش', () => {
  const at = anchor.resolve('قصير', { start: 40, end: 90, text: 'حاجة' });
  assert.equal(at, null);
});

let failed = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log('  ✓ ' + name); }
  catch (error) { failed += 1; console.error('  ✗ ' + name + '\n    ' + error.message); }
}
console.log(failed ? `فشل ${failed} من ${tests.length}` : `نجح ${tests.length} اختبار`);
process.exit(failed ? 1 : 0);
