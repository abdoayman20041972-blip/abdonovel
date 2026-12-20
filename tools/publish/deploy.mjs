#!/usr/bin/env node
/* فحص ما قبل الدفع (مش أداة نشر).
   النشر بقى مسؤولية GitHub Actions (.github/workflows/deploy.yml) — ناشر واحد بس.
   السكربت ده بيتأكد إن اللي هيتدفع يستحق يتدفع: بصمة dist نضيفة، والشجرة مفيهاش تعديلات معلّقة.
   الاستخدام: node tools/publish/deploy.mjs
*/
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

function fail(msg) {
  console.error(`✗ الدفع مرفوض: ${msg}`);
  process.exit(1);
}

if (!existsSync('dist/index.html')) fail('مفيش dist/index.html — شغّل node build.mjs أو preflight الأول');

const stamp = (readFileSync('dist/index.html', 'utf8').match(/data-commit="([^"]*)"/) || [])[1] || '';
if (!stamp) fail('مفيش بصمة كوميت في dist/index.html');
if (stamp.includes('-dirty')) fail(`البصمة ${stamp} فيها -dirty — البناء من شجرة موسخة. اعمل commit وابنِ تاني.`);

let dirty = '';
try {
  dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no', '--', '.', ':(exclude)dist', ':(exclude)node_modules'], { encoding: 'utf8' }).trim();
} catch (error) {
  fail('مش قادر أقرا git status');
}
if (dirty) fail(`الشجرة فيها ${dirty.split('\n').length} ملف متغيّر لسه ما اتكومتش`);

console.log(`✓ البصمة ${stamp} نضيفة والشجرة نضيفة.`);
console.log('  ادفع لـmain وسيب الـCI ينشر — ما تنشرش بـwrangler بإيدك.');
