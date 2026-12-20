#!/usr/bin/env node
// الرجوع لنسخة سابقة على اللايف (rollback) — بيفحص كل حاجة قبل ما ينشر، وبيرجع يقول إزاي.
//
// ليه: مفيش مسار رجوع موثّق قبل كده. لو نشرة طلعت وحشة، الخطوة اللي بعدها كانت اجتهاد.
// الاستخدام:
//   node tools/publish/rollback.mjs --list                 # النسخ المنشورة (محتاج توكن كلاودفلير)
//   node tools/publish/rollback.mjs --to <sha>             # يعرض الخطة بس (dry-run)
//   node tools/publish/rollback.mjs --to <sha> --apply     # ينشر فعلًا
//   node tools/publish/rollback.mjs --previous --apply     # يرجع لكوميت قبل اللي على main
// من غير `--apply` مفيش أي نشر — الأمر بيطبع الخطوات بس.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const REPO = 'abdoayman20041972-blip/abdonovel';
const PROJECT = 'abdonovel';
const SIGNALS = [
  ['رؤوس الأمان', (d) => fs.readFileSync(path.join(d, '_worker.js'), 'utf8').match(/Strict-Transport-Security/gi)?.length || 0, 1],
  ['فهرس الفصول JSON', (d) => fs.readFileSync(path.join(d, 'novel', 'deep-sea-embers', '500', 'index.html'), 'utf8').includes('id="sheet-index"') ? 1 : 0, 1],
  // بصمة الكوميت مش شرط للرجوع: النسخ القديمة (قبل 16 ديسمبر) مفيهاش السمة دي.
  ['بصمة الكوميت', (d) => /data-commit="/.test(fs.readFileSync(path.join(d, 'index.html'), 'utf8')) ? 1 : 0, 0],
  ['أغلفة AVIF', (d) => fs.readdirSync(path.join(d, 'covers', 'thumbs')).filter((f) => f.endsWith('.avif')).length, 12],
  ['الهيدر مش لازق', (d) => /\.rhead \{[^}]*position: static/.test(fs.readFileSync(path.join(d, 'assets', 'css', 'reader.css'), 'utf8')) ? 1 : 0, 1],
];

function argOf(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
}
const has = (name) => process.argv.includes('--' + name);
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();

function token() {
  for (const file of ['/home/sandbox/.vault/github-token-abdonovel-77d8e4/password']) {
    try { const v = fs.readFileSync(file, 'utf8').trim(); if (v) return v; } catch (error) { /* مش موجود */ }
  }
  return process.env.GITHUB_TOKEN || '';
}

if (has('list')) {
  console.log('النسخ المنشورة (محتاج CLOUDFLARE_API_TOKEN في البيئة):');
  try {
    console.log(run('npx', ['--yes', 'wrangler@4', 'pages', 'deployment', 'list', '--project-name', PROJECT]));
  } catch (error) {
    console.log('✗ مش قادرين نسأل كلاودفلير: ' + String(error.stderr || error.message).slice(0, 300));
    process.exit(2);
  }
  process.exit(0);
}

let target = argOf('to', '');
const tkn = token();
if (!tkn) { console.log('✗ مفيش توكن GitHub في الـvault'); process.exit(2); }

if (!target) {
  // آخر كوميتين على main من GitHub API — اللي قبل الأخير هو هدف الرجوع الافتراضي
  const response = await fetch(`https://api.github.com/repos/${REPO}/commits?sha=main&per_page=2`, {
    headers: { authorization: `Bearer ${tkn}`, accept: 'application/vnd.github+json' },
  });
  if (!response.ok) { console.log(`✗ GitHub API رد ${response.status}`); process.exit(2); }
  const commits = await response.json();
  if (!has('previous')) {
    console.log('محتاج تحدد النسخة: `--to <sha>` أو `--previous` (يرجع لكوميت قبل اللي على main)');
    console.log('آخر كوميتين على main:');
    for (const c of commits) console.log(`  ${c.sha.slice(0, 9)}  ${c.commit.message.split('\n')[0].slice(0, 60)}`);
    process.exit(0);
  }
  target = commits[1] && commits[1].sha;
  if (!target) { console.log('✗ مفيش كوميت سابق على main'); process.exit(2); }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'rollback-'));
const url = `https://x-access-token:${tkn}@github.com/${REPO}.git`;
console.log(`هدف الرجوع : ${target.slice(0, 9)}`);
console.log(`مجلد الشغل : ${work}`);

try {
  run('git', ['clone', '--quiet', '--depth', '1', url, work]);
  run('git', ['-C', work, 'fetch', '--quiet', '--depth', '1', 'origin', target]);
  run('git', ['-C', work, 'checkout', '--quiet', target]);
  console.log('✓ الكوميت موجود على الريموت واتنزّل');
  run('node', ['build.mjs'], { cwd: work });
  const dist = path.join(work, 'dist');
  let failed = 0;
  for (const [label, fn, min] of SIGNALS) {
    const value = fn(dist);
    const ok = value >= min;
    if (!ok) failed += 1;
    console.log(`   ${ok ? '✓' : '✗'} ${label}: ${value} (المطلوب ${min})`);
  }
  if (failed) { console.log('✗ نسخة الرجوع ناقصة علامات — مش هينفع ننشرها'); process.exit(1); }
  if (!SIGNALS[2][1](dist)) {
    console.log('   ملاحظة: النسخة دي أقدم من بصمة الكوميت، فبعد الرجوع `verify-live` هيقول «مفيش data-commit» — متعدهاش كفشل نشر.');
  }
} catch (error) {
  console.log('✗ فشل تجهيز نسخة الرجوع: ' + String(error.stderr || error.message).slice(0, 300));
  process.exit(2);
}

const deploy = ['--yes', 'wrangler@4', 'pages', 'deploy', path.join(work, 'dist'), '--project-name', PROJECT, '--branch', 'main'];
console.log('\nخطوات النشر:');
console.log('  ' + ['npx', ...deploy].join(' '));
console.log('  node tools/publish/verify-live.mjs --expect-commit ' + target.slice(0, 9));
console.log('\nملاحظة قاعدة البيانات: تغييرات D1 كلها إضافية (CREATE TABLE IF NOT EXISTS)، فمش محتاجة رجوع مع النسخة.');
console.log('الكود بيتحمل غياب جدول reading_progress (بيرجع «مفيش تقدم») فالنشر القديم مش هيكسر.');

if (!has('apply')) {
  console.log('\n(تجربة بدون نشر — زوّد `--apply` عشان ينشر فعلًا)');
  process.exit(0);
}
if (!process.env.CLOUDFLARE_API_TOKEN) {
  console.log('✗ مفيش CLOUDFLARE_API_TOKEN في البيئة — مفيش نشر');
  process.exit(2);
}
try {
  console.log(run('npx', deploy, { stdio: ['ignore', 'pipe', 'pipe'] }));
} catch (error) {
  console.log('✗ النشر فشل: ' + String(error.stderr || error.message).slice(0, 300));
  process.exit(2);
}
console.log('\nبعد النشر: node tools/publish/verify-live.mjs --expect-commit ' + target.slice(0, 9));
