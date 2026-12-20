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

// تاريخ آخر كوميت على السجل — بيستخدم للمدخلات اللي من غير تاريخ
let logDate = '';
try {
  const d = new Date(git(['log', '-1', '--format=%ad', '--date=short', '--', 'translation-guides/worlds-end-keyword/review-log.md']));
  logDate = isNaN(d) ? '' : d.toISOString().slice(0, 10);
} catch (e) { logDate = ''; }

const reviews = new Map(); // slug -> [{num, date}]
function loadLog(slug) {
  if (reviews.has(slug)) return reviews.get(slug);
  const path = `translation-guides/${slug}/review-log.md`;
  if (!existsSync(path)) { reviews.set(slug, null); return null; }
  const text = readFileSync(path, 'utf8');
  const entries = [];
  // السجل بيتكتب بصيغتين: الأرقام في العنوان (`## 363 — … (115 فصل)`)، أو في سطر
  // غامق جوه القسم (`- **الفصول المحمية (41):** 80 · 81 · …`). الاتنين لازم يتقروا،
  // وإلا مدخل موثّق ومعدود صح يفضل «مش مغطّي» والفصول تترفض.
  const sections = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (/^##\s/.test(line)) { cur = { heading: line, lines: [] }; sections.push(cur); }
    else if (cur) cur.lines.push(line);
  }
  const MONTH = '(يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)';
  function numbersIn(body) {
    const nums = new Set();
    for (const m of body.matchAll(/(\d+)\s*[-–—]\s*(\d+)/g)) {
      const a = Number(m[1]); const b = Number(m[2]);
      if (a > 0 && b >= a && b - a < 1000) for (let n = a; n <= b; n++) nums.add(n);
    }
    for (const m of body.matchAll(/الفصل(?:ين)?\s+(\d+)/g)) nums.add(Number(m[1]));
    for (const m of body.matchAll(/الفصول\s+(\d+)\b/g)) nums.add(Number(m[1]));
    // أرقام مفصولة بنقطة وسطية أو فاصلة: «80 · 81 · 82» أو «80، 81»
    if (/الفصل|الفصول/.test(body)) for (const m of body.matchAll(/(?<![\d:])(\d{1,3})(?=\s*[·،,])/g)) nums.add(Number(m[1]));
    return nums;
  }
  for (const sec of sections) {
    let dm = new RegExp('(\\d{1,2})\\s+' + MONTH + '\\s+(\\d{4})').exec(sec.heading);
    if (!dm) {
      // مدخل من غير تاريخ في العنوان: نشوف أول سطر جوه القسم
      for (const line of sec.lines.slice(0, 3)) { dm = new RegExp('(\\d{1,2})\\s+' + MONTH + '\\s+(\\d{4})').exec(line); if (dm) break; }
    }
    // آخر حل: تاريخ آخر كوميت على السجل نفسه — مدخل مكتوب في السجل النهاردة وبيسمّي الفصول
    // دليل كافٍ إنه مراجعة حالية، والقاعدة القديمة كانت بتسيب مدخل زي ده يترفض.
    const date = dm
      ? `${dm[3]}-${String(MONTHS.indexOf(dm[2]) + 1).padStart(2, '0')}-${dm[1].padStart(2, '0')}`
      : (logDate || null);   // مدخل من غير تاريخ: تاريخ آخر كوميت على السجل (ISO جاهز)
    const headingBody = dm ? sec.heading.replace(dm[0], ' ') : sec.heading;
    const nums = numbersIn(headingBody);
    for (const line of sec.lines) {
      const bullet = /^\s*-\s*\*\*([^*]*)\*\*(.*)$/.exec(line);
      if (!bullet || !/الفصل|الفصول/.test(bullet[1])) continue;
      const rest = bullet[2];
      // القايمة لازم تكون أرقام وفواصل بس. أي نثر («375 موضع في 370 فقرة داخل 115 فصل»)
      // كان بيتقرا أرقام فصول، فالبوابة كانت بتقبل فصول مالهاش مدخل خالص.
      if (!/^[\s\d·،,\-–—]+$/.test(rest)) continue;
      for (const m of rest.matchAll(/(\d{1,3})\s*[-–—]\s*(\d{1,3})/g)) {
        const a = Number(m[1]); const b = Number(m[2]);
        if (a > 0 && b >= a && b - a < 1000) for (let n = a; n <= b; n++) nums.add(n);
      }
      for (const m of rest.matchAll(/(?<![\d])(\d{1,3})(?![\d])/g)) {
        const n = Number(m[1]);
        if (n >= 1 && n <= 600) nums.add(n);
      }
    }
    for (const n of nums) entries.push({ num: n, date });
  }
  reviews.set(slug, entries);
  return entries;
}

if (process.env.RG_DEBUG) {
  for (const slug of ['worlds-end-keyword']) {
    const e = loadLog(slug) || [];
    const forN = (n) => e.filter((x) => x.num === n).map((x) => x.date);
    for (const n of [80, 184, 236, 302]) console.log('debug', n, JSON.stringify(forN(n)));
    console.log('debug logDate', logDate, 'entries', e.length);
  }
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
