#!/usr/bin/env node
/* بوابة 11: مراجعة مستقلة قبل النشر.
   القاعدة في translation-guides/_playbook.md:34 — «مفيش نشر من غير مراجعة مستقلة».
   البوابة بتفشل لو فصل هيتنشر أو هيتعدّل ومالوش مدخل في review-log.md بتاع روايته
   بتاريخ أحدث من تاريخ تعديل الفصل. مفيش review-log للرواية = فشل.

   الاستخدام: node tools/publish/review-gate.mjs [--base <ref>] [--json]
   الافتراضي --base: آخر كوميت منشور من /workspace/abdonovel-ops/last-published-ref
*/
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';

const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
}
const JSON_OUT = process.argv.includes('--json');

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function liveRef() {
  try {
    const ref = readFileSync('/workspace/abdonovel-ops/last-published-ref', 'utf8').trim();
    if (ref && git(['cat-file', '-e', ref + '^{commit}']) === '' ) return ref;
    return ref;
  } catch (e) { return ''; }
}

const ALL = process.argv.includes('--all');
function defaultBase() {
  const live = liveRef();
  if (live) return live;
  try { git(['rev-parse', '--verify', 'origin/main']); return 'origin/main'; } catch (e) { return 'HEAD~1'; }
}
const base = arg('base', defaultBase());

// الفصول اللي هتتنشر أو اتعدّلت: من git diff مش من قايمة يدوية
let changed = [];
if (ALL) {
  // --all: جرد كامل — كل فصل في الشجرة يتقارن بسجل المراجعة بتاع روايته
  const files = git(['ls-files', '--', 'data/novels']).split('\n').filter((f) => /\/ch-[^/]*\.json$/.test(f));
  changed = files.map((file) => ({ status: 'M', file }));
} else try {
  // من غير HEAD: عشان يشوف كمان التعديلات اللي لسه في الشجرة (قبل الكوميت)
  const out = git(['diff', '--name-status', base, '--', 'data/novels']);
  changed = out.split('\n').filter(Boolean).map((line) => {
    const [status, file] = line.split('\t');
    return { status, file };
  }).filter((c) => /\/ch-[^/]*\.json$/.test(c.file));
} catch (e) {
  console.log('✗ بوابة المراجعة: مش قادر أقرا git diff من', base);
  process.exit(1);
}

// تواريخ تعديل كل ملف في مرة واحدة (git log لكل ملف لوحده بطيء). --all مش محتاجها.
const fileDates = new Map();
if (!ALL) try {
  const log = git(['log', '--format=%x00%ad', '--date=short', '--name-only', '--', 'data/novels']);
  let cur = '';
  for (const line of log.split('\n')) {
    if (line.startsWith('\u0000')) { cur = line.slice(1); continue; }
    if (line && cur) fileDates.set(line, cur);
  }
} catch (e) { /* fallback below */ }

const reviews = new Map(); // slug -> [{num, date}]
function loadLog(slug) {
  if (reviews.has(slug)) return reviews.get(slug);
  const path = `translation-guides/${slug}/review-log.md`;
  if (!existsSync(path)) { reviews.set(slug, null); return null; }
  const text = readFileSync(path, 'utf8');
  const entries = [];
  // صيغ العناوين اللي بتظهر فعليًا في السجلات:
  //   ## 151. الفصل 300 (20 ديسمبر 2026)
  //   ## 1348-1350 — 17 ديسمبر 2026
  //   ## الفصول 242-258 — ...
  //   ## السجل — 137–230 (جولة 3، ...)
  //   ## 4. مراجعة الفصول 1–50 مقابل الأصل — 16 ديسمبر 2026
  for (const line of text.split('\n')) {
    if (!/^##\s/.test(line)) continue;
    const dm = /(\d{1,2})\s+(يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)\s+(\d{4})/.exec(line);
    const date = dm ? `${dm[3]}-${String(MONTHS.indexOf(dm[2]) + 1).padStart(2, '0')}-${dm[1].padStart(2, '0')}` : null;
    const body = dm ? line.replace(dm[0], ' ') : line;   // شيل التاريخ عشان أرقامه ما تتقراش كأرقام فصول
    const nums = new Set();
    for (const m of body.matchAll(/(\d+)\s*[-–—]\s*(\d+)/g)) {
      const a = Number(m[1]); const b = Number(m[2]);
      if (a > 0 && b >= a && b - a < 1000) for (let n = a; n <= b; n++) nums.add(n);
    }
    for (const m of body.matchAll(/الفصل(?:ين)?\s+(\d+)/g)) nums.add(Number(m[1]));
    for (const m of body.matchAll(/الفصول\s+(\d+)\b/g)) nums.add(Number(m[1]));
    for (const n of nums) entries.push({ num: n, date });
  }
  reviews.set(slug, entries);
  return entries;
}

const failures = [];
for (const { file } of changed) {
  const m = /^data\/novels\/([^/]+)\/ch-(\d+)\.json$/.exec(file);
  if (!m) continue;
  const slug = m[1];
  const num = Number(m[2]);
  const entries = loadLog(slug);
  if (entries === null) {
    failures.push({ slug, num, file, reason: 'مفيش review-log.md للرواية' });
    continue;
  }
  let fileDate = ALL ? '' : (fileDates.get(file) || git(['log', '-1', '--format=%ad', '--date=short', '--', file]) || '');
  if (!ALL && existsSync(file)) {
    const mtime = new Date(statSync(file).mtime).toISOString().slice(0, 10);
    if (mtime > fileDate) fileDate = mtime;   // تعديل لسه ما اتكومتش
  }
  const hits = entries.filter((e) => e.num === num && e.date);
  if (!hits.length) {
    failures.push({ slug, num, file, reason: 'مفيش مدخل مراجعة للفصل' });
    continue;
  }
  const newest = hits.map((e) => e.date).sort().pop();
  if (fileDate && newest < fileDate) {
    failures.push({ slug, num, file, reason: `آخر مراجعة ${newest} أقدم من تعديل الفصل ${fileDate}` });
  }
}

const summary = new Map();
for (const f of failures) summary.set(f.slug, (summary.get(f.slug) || 0) + 1);

if (JSON_OUT) {
  console.log(JSON.stringify({ base: ALL ? 'all' : base, checked: changed.length, failed: failures.length, byNovel: Object.fromEntries(summary), failures }, null, 2));
} else if (failures.length) {
  console.log(`✗ بوابة المراجعة: ${failures.length} فصل من ${changed.length} متغيّر مالوش مراجعة مستقلة أحدث من تعديله (المقارنة من ${base}):`);
  for (const f of failures.slice(0, 40)) console.log(`   ${f.slug} · الفصل ${f.num} — ${f.reason}`);
  if (failures.length > 40) console.log(`   … و${failures.length - 40} غيرهم`);
  console.log('   لكل رواية: ' + [...summary].map(([k, v]) => `${k} ${v}`).join(' · '));
} else {
  console.log(`✓ بوابة المراجعة: ${changed.length} فصل، كلهم ليهم مراجعة مستقلة أحدث من تعديلهم (من ${ALL ? 'كل الشجرة' : base})`);
}
process.exit(failures.length ? 1 : 0);
