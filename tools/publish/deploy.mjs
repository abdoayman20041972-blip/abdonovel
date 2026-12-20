#!/usr/bin/env node
/* النشر الآمن: بيرفض يرفع أي بناء بصمته فيها `-dirty`.
   ليه: حصلت مرتين النهاردة (20 ديسمبر) إن حد نشر بناء من شجرة موسخة على نفس الكوميت،
   فالبصمة على اللايف بقت `-dirty` ومش بتقول أي كوميت اتبني منها بالظبط.
   الاستخدام: node tools/publish/deploy.mjs   (المتغيرات: CLOUDFLARE_API_TOKEN · CLOUDFLARE_ACCOUNT_ID)
*/
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

function fail(msg) {
  console.error(`✗ النشر مرفوض: ${msg}`);
  process.exit(1);
}

if (!existsSync('dist/index.html')) fail('مفيش dist/index.html — شغّل node build.mjs أو preflight الأول');

const html = readFileSync('dist/index.html', 'utf8');
const stamp = (html.match(/data-commit="([^"]*)"/) || [])[1] || '';
if (!stamp) fail('مفيش بصمة كوميت في dist/index.html');
if (stamp.includes('-dirty')) fail(`البصمة ${stamp} فيها -dirty — البناء من شجرة موسخة. اعمل commit الأول وبعدين ابنِ تاني.`);

let dirty = '';
try {
  dirty = execFileSync('git', ['status', '--porcelain', '--', '.', ':(exclude)dist'], { encoding: 'utf8' }).trim();
} catch (error) {
  fail('مش قادر أقرا git status');
}
if (dirty) fail(`الشجرة فيها ${dirty.split('\n').length} ملف متغيّر لسه ما اتكومتش`);

if (!process.env.CLOUDFLARE_API_TOKEN) fail('CLOUDFLARE_API_TOKEN مش موجود في البيئة');

console.log(`✓ البصمة ${stamp} نضيفة — بنشر`);
try {
  execFileSync('npx', ['--yes', 'wrangler@4', 'pages', 'deploy', 'dist', '--project-name', 'abdonovel', '--branch', 'main'], { stdio: 'inherit' });
} catch (error) {
  console.error('✗ wrangler فشل');
  process.exit(1);
}
