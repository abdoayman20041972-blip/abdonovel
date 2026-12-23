#!/usr/bin/env node
// بوابة ما قبل النشر: كل الفحوصات اللي لازم تعدي قبل أي نشر، في أمر واحد.
//
// ليه: القاعدة في الملف 18 إن الفحص الثابت بيمشي قبل النشر مش بعده. وقبل كده كان
// كل فحص بيتعمل بالإيد في كل مرة، وواحد منهم بينسى.
// الاستخدام: node tools/publish/preflight.mjs   (كود خروج 0 = كل حاجة عدت)

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const results = [];
const add = (name, ok, detail = '') => results.push({ name, ok, detail });

function sh(cmd, args) {
  return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function read(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch (error) { return ''; }
}

function count(file, pattern) {
  const text = read(file);
  if (!text) return 0;
  const matches = text.match(new RegExp(pattern, 'g'));
  return matches ? matches.length : 0;
}

// 1) فحص الأسرار — مفيش توكن ولا مفتاح خاص في أي ملف متتبَّع
{
  const files = sh('git', ['ls-files']).split('\n').filter(Boolean);
  const bad = [];
  for (const file of files) {
    if (/\.(png|jpg|jpeg|webp|avif|woff2|ico|svg)$/i.test(file)) continue;
    const text = read(file);
    if (!text) continue;
    if (/ghp_[A-Za-z0-9]{20,}/.test(text) || /github_pat_[A-Za-z0-9_]{20,}/.test(text) || /BEGIN [A-Z ]*PRIVATE KEY/.test(text)) bad.push(file);
  }
  add('فحص الأسرار', bad.length === 0, bad.length ? bad.slice(0, 3).join(' · ') : 'مفيش');
}

// 2) ESLint
try {
  sh('npm', ['run', 'lint', '--silent']);
  add('ESLint', true);
} catch (error) {
  add('ESLint', false, String(error.stdout || error.stderr || '').slice(0, 200));
}

// 3) الاختبارات (auth + comments)
try {
  const out = sh('npm', ['test', '--silent']);
  const counts = out.match(/نجح: (\d+)/g) || [];
  add('التستات', true, counts.join(' · '));
} catch (error) {
  add('التستات', false, String(error.stdout || error.stderr || '').slice(0, 200));
}

// 4) البناء
let built = false;
try {
  sh('node', ['build.mjs']);
  built = true;
  add('البناء', true);
} catch (error) {
  add('البناء', false, String(error.stdout || error.stderr || '').slice(0, 200));
}

// 5) جرد العلامات الوظيفية (PUBLISH.md §10)
if (built) {
  const signals = [
    ['رؤوس الأمان', count('dist/_worker.js', 'strict-transport-security'), 1],
    ['مسح الكاش عند الخروج', count('public/sw.js', "pathname === '/logout'"), 1],
    ['حارس إعادة التوجيه', count('public/sw.js', 'opaqueredirect'), 1],
    ['فهرس الفصول عند الفتح', count('src/templates.mjs', 'sheetIndexJson'), 2],
    ['أغلفة AVIF', fs.existsSync('public/covers/thumbs') ? fs.readdirSync('public/covers/thumbs').filter((f) => f.endsWith('.avif')).length : 0, 12],
    ['picture للأغلفة', count('src/templates.mjs', 'coverPicture'), 2],
    ['دمج استعلامات D1', count('worker/src/index.js', 'DB.batch'), 1],
    ['كاش الأصول سنة', count('public/_headers', 'immutable'), 2],
    ['بصمة الكوميت في الصفحات', count('dist/index.html', 'data-commit='), 1],
  ];
  const failed = signals.filter(([, value, min]) => value < min);
  add('جرد العلامات', failed.length === 0, failed.length ? failed.map(([n, v, m]) => `${n}: ${v}/${m}`).join(' · ') : `${signals.length} علامة`);
}

// 6) صحة syntax الـservice worker — ملف مكسور = مفيش SW = مفيش أوفلاين
try {
  sh('node', ['--check', 'dist/sw.js']);
  add('syntax الـservice worker', true, 'sw.js سليم');
} catch (error) {
  add('syntax الـservice worker', false, String(error.stdout || error.stderr || '').slice(0, 200));
}

// 6) تناقض القاموس: صيغة معتمدة وممنوعة في نفس الوقت = مسحة آلية هتقلب النص
try {
  const out = sh('python3', ['tools/publish/check-dictionary-conflicts.py']);
  add('تناقض القاموس', true, out.trim().split('\n').filter(Boolean).pop());
} catch (error) {
  add('تناقض القاموس', false, String(error.stdout || error.stderr || '').slice(0, 300));
}

// 6ب) بوابة القواميس: ممنوعات ثابتة في glossary-rules.json تُفحص آلياً قبل النشر
try {
  const out = sh('node', ['tools/publish/glossary-gate.mjs']);
  add('بوابة القواميس', true, out.trim().split('\n').filter(Boolean).pop());
} catch (error) {
  add('بوابة القواميس', false, String(error.stdout || error.stderr || '').slice(0, 300));
}

// 6) سلامة CSS: أقواس متوازنة + بلوكات الثيمات مش جوه @media
try {
  const out = sh('node', ['tools/publish/css-sanity.mjs']);
  add('سلامة CSS', true, out.trim().split('\n').pop());
} catch (error) {
  add('سلامة CSS', false, String(error.stdout || error.stderr || '').slice(0, 300));
}

// 6) الحروف اللاتينية في المتن — أي حرف لاتيني جديد في الفصول يفشل
try {
  const out = sh('node', ['tools/publish/latin-check.mjs']);
  add('صفر لاتيني جديد', true, out.trim().split('\n').pop());
} catch (error) {
  add('صفر لاتيني جديد', false, String(error.stdout || error.stderr || '').slice(0, 300));
}

// 11) بوابة المراجعة المستقلة — قاعدة _playbook.md:34: مفيش نشر من غير مراجعة مستقلة.
// أي فصل هيتنشر أو اتعدّل ومالوش مدخل في review-log.md بتاع روايته بتاريخ أحدث من تعديله = فشل.
try {
  const out = sh('node', ['tools/publish/review-gate.mjs']);
  add('مراجعة مستقلة', true, out.trim().split('\n')[0]);
} catch (error) {
  add('مراجعة مستقلة', false, String(error.stdout || error.stderr || '').trim().split('\n').slice(0, 6).join(' · ').slice(0, 300));
}

// 6) بصمة dist: لازم تكون الكوميت الحالي أو اللي قبله.
// التأخر كوميت واحد طبيعي: البناء بيحط بصمة HEAD وقت البناء، والـcommit بعديه هو اللي
// بيحفظ الـdist. النشر بيبني من جديد على HEAD، فاللي على اللايف بياخد الكوميت الصح.
{
  const html = read('dist/index.html');
  const commit = (html.match(/data-commit="([^"]*)"/) || [])[1] || '';
  let head = '';
  let parent = '';
  try {
    head = sh('git', ['rev-parse', '--short=9', 'HEAD']).trim();
    parent = sh('git', ['rev-parse', '--short=9', 'HEAD^']).trim();
  } catch (error) { /* مش ريبو */ }
  const ok = Boolean(commit) && !commit.endsWith('-dirty') && (commit === head || commit === parent);
  add('بصمة dist', ok, commit || 'مفيش بصمة');
}

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.name}${r.detail ? ' :: ' + r.detail : ''}`);
console.log(failed.length ? `\n✗ ${failed.length} فحص فشل — مفيش نشر` : '\n✓ كل فحوصات ما قبل النشر عدت');
process.exit(failed.length ? 1 : 0);
