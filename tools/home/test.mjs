// اختبارات اسم التحية في الرئيسية: الاسم الكامل، حد ٢٤ حرف، وإصلاح القيم القديمة المقصوصة
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(here, '../../public/assets/js/home.js'), 'utf8');

function el() {
  return {
    textContent: '', innerHTML: '', hidden: false, value: '', className: '', href: '', src: '', alt: '',
    parentNode: null,
    appendChild() {}, addEventListener() {}, focus() {}, setSelectionRange() {}, setAttribute() {},
  };
}

// بيشغّل home.js في sandbox بمخزن محلي و/api/me مزيّفين، ويرجّع اللي اتخزن
function run({ name = '', src = null, server = '' } = {}) {
  const store = new Map();
  if (name) store.set('fox.name', name);
  if (src) store.set('fox.name.src', src);
  const ids = ['home-greet', 'home-avatar', 'home-hello', 'home-name-edit', 'home-name-form', 'home-name-input'];
  const els = new Map(ids.map((id) => [id, el()]));
  const sandbox = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    document: {
      getElementById: (id) => els.get(id) || null,
      querySelectorAll: () => [],
      createElement: () => el(),
      addEventListener() {},
      dispatchEvent() {},
    },
    fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ name: server }) }),
    CustomEvent: function CustomEvent() {},
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { filename: 'home.js' });
  return {
    get: (k) => (store.has(k) ? store.get(k) : null),
    settle: () => new Promise((resolve) => setTimeout(resolve, 5)),
  };
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('اسم بكلمتين من الحساب بيتخزن كامل مش أول كلمة', async () => {
  const page = run({ server: 'صاحب الموقع' });
  await page.settle();
  assert.equal(page.get('fox.name'), 'صاحب الموقع');
  assert.equal(page.get('fox.name.src'), 'account');
});

test('اسم ٣٠ حرف بيتقصّ عند ٢٤', async () => {
  const long = 'أ'.repeat(30);
  const page = run({ server: long });
  await page.settle();
  assert.equal(page.get('fox.name'), 'أ'.repeat(24));
});

test('اسم فيه _ أو . مايتقصّش عندهم', async () => {
  const page = run({ server: 'أحمد_علي.حسن' });
  await page.settle();
  assert.equal(page.get('fox.name'), 'أحمد_علي.حسن');
});

test('قيمة قديمة مقصوصة (أول كلمة) بتتصلّح للاسم الكامل', async () => {
  const page = run({ name: 'صاحب', server: 'صاحب الموقع' });
  await page.settle();
  assert.equal(page.get('fox.name'), 'صاحب الموقع');
});

test('اسم كتبه المستخدم بإيده مايتلمسش', async () => {
  const page = run({ name: 'عبده', src: 'manual', server: 'صاحب الموقع' });
  await page.settle();
  assert.equal(page.get('fox.name'), 'عبده');
  assert.equal(page.get('fox.name.src'), 'manual');
});

test('اسم المستخدم فيه _ مايتقصّش', async () => {
  const page = run({ name: 'abdo_nawar', src: 'manual', server: 'صاحب الموقع' });
  await page.settle();
  assert.equal(page.get('fox.name'), 'abdo_nawar');
});

test('اسم الحساب اتغيّر والاسم مصدره الحساب: بيتحدّث', async () => {
  const page = run({ name: 'اسم قديم', src: 'account', server: 'اسم جديد' });
  await page.settle();
  assert.equal(page.get('fox.name'), 'اسم جديد');
});

test('الاسم مطابق لاسم الحساب: مايتغيّرش ولا يتكرر', async () => {
  const page = run({ name: 'صاحب الموقع', server: 'صاحب الموقع' });
  await page.settle();
  assert.equal(page.get('fox.name'), 'صاحب الموقع');
});

let failed = 0;
for (const { name, fn } of tests) {
  try { await fn(); console.log('  ✓ ' + name); }
  catch (error) { failed += 1; console.error('  ✗ ' + name + '\n    ' + error.message); }
}
console.log(failed ? `فشل ${failed} من ${tests.length}` : `نجح ${tests.length} اختبار`);
process.exit(failed ? 1 : 0);
