#!/usr/bin/env node
// جرد ما بعد الدمج: أنهي أسطر من الفرع ضاعت في النسخة المدمجة؟
//
// ليه: git بيعتبر الدمج ناجح لو مفيش تعارض نصّي، حتى لو نسخة main من الملف مسحت
// شغل الفرع. حصل فعلًا في 16 ديسمبر: الدمج خد نسخة main من `safeNext` فضاع فحص
// إعادة التوجيه المشفّرة، وخد نسخة main من استعلامات الحدود فضاع دمجها.
// الاستخدام:
//   node tools/publish/merge-audit.mjs --base <sha> --branch origin/hillclimb/security-b
// كود الخروج 1 لو فيه أسطر ضايعة (مع استثناءات مقصودة تمرّر بـ--allow).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

function argOf(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const git = (args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const base = argOf('base', '');
const branch = argOf('branch', '');
if (!base || !branch) {
  console.log('محتاج --base <sha> و--branch <ref>');
  process.exit(2);
}
// استثناءات مقصودة: نص سطر بيبدأ بيها = مش ضياع
// استثناءات مقصودة معروفة (مسجّلة بالدليل في PUBLISH.md §10):
//   userIdOf / u_… = الطريقة القديمة لمعرّف التقدم (اشتقاق من كلمة السر) — اتشالت
//   لما بقى فيه حسابات جوجل حقيقية، فالأسطر دي المفروض تكون غايبة.
const KNOWN_INTENTIONAL = [
  "const value = String(request.headers.get('x-user-id') || '');",
  'return /^u_[A-Za-z0-9_-]{8,40}$/.test(value) ? value : null;',
  'const userId = userIdOf(request);',
  "if (!userId) return fail(401, 'guest', 'مفيش حساب مسجّل دخول.');",
  ').bind(userId, novel).first();',
  ').bind(userId, novel, chapter, nowIso()).run();',
];
// خط أساس: أسطر معروفة ومقصودة إنها غايبة (بتراجع مرة واحدة وبتتسجل). أي ضياع جديد
// مش في الخط الأساسي بيفشل الفحص — وده المطلوب.
const BASELINE = 'tools/publish/merge-audit.baseline.txt';
let baseline = [];
try {
  baseline = fs.readFileSync(BASELINE, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
} catch (error) { /* مفيش خط أساس */ }
const allow = (argOf('allow', '') || '').split('|').filter(Boolean).concat(KNOWN_INTENTIONAL, baseline);

const TEXT = /\.(js|mjs|cjs|css|json|sql|html|txt|md|yml|yaml|toml|svg)$/;
// dist/ مستثنى: ملفات مولّدة، بصمة الأصول فيها بتتغيّر مع كل بناء فمش «شغل ضايع».
// لو عايز تفحصها برضه: --include-dist
const includeDist = process.argv.includes('--include-dist');
const files = git(['diff', '--name-only', base, branch]).split('\n')
  .filter((f) => f && TEXT.test(f) && (includeDist || !f.startsWith('dist/')));

const lost = [];
for (const file of files) {
  let head = '';
  try { head = fs.readFileSync(file, 'utf8'); } catch (error) { continue; }   // الملف اتشال في الدمج
  const diff = git(['diff', base, branch, '--', file]);
  for (const line of diff.split('\n')) {
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    const code = line.slice(1).trim();
    if (code.length < 30) continue;                      // سطر قصير = غالبًا علامة أو قوس
    if (code.startsWith('//') || code.startsWith('*') || code.startsWith('/*')) continue;  // تعليق
    if (head.includes(code)) continue;
    if (allow.some((a) => code.startsWith(a))) continue;
    lost.push({ file, code: code.slice(0, 120) });
  }
}

if (process.argv.includes('--write-baseline')) {
  const lines = ['# أسطر من الفروع القديمة مقصود إنها مش في النسخة المدمجة (راجعها قبل ما تزوّد)'];
  for (const item of lost) lines.push(item.code);
  fs.writeFileSync(BASELINE, lines.join('\n') + '\n');
  console.log(`اتكتب خط أساس فيه ${lost.length} سطر في ${BASELINE}`);
  process.exit(0);
}
if (!lost.length) {
  console.log(`✓ مفيش أسطر ضايعة (${files.length} ملف اتفحص)`);
  process.exit(0);
}
const byFile = new Map();
for (const item of lost) {
  if (!byFile.has(item.file)) byFile.set(item.file, []);
  byFile.get(item.file).push(item.code);
}
console.log(`✗ ${lost.length} سطر من الفرع مش موجود في النسخة المدمجة (${byFile.size} ملف):`);
for (const [file, lines] of byFile) {
  console.log(`\n--- ${file} (${lines.length})`);
  for (const line of lines.slice(0, 8)) console.log('   ' + line);
}
console.log('\nراجع كل سطر: لو ضياع فعلي ارجعه؛ لو مقصود ضيف بدايته في --allow');
process.exit(1);
