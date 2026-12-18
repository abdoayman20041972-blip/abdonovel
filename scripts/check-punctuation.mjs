#!/usr/bin/env node
// فحص علامات الترقيم — بيرجع كود خروج 1 لو أي رواية عدّت خط الأساس المسجّل.
// القاعدة الكاملة في `translation-guides/_playbook.md` §8.
// الاستخدام: node scripts/check-punctuation.mjs [--json] [--update]
//
// ليه خط أساس مش صفر: المنشور القديم فيه مخالفات مسجّلة (مثلاً 2,323 موضع `...`
// في سيّد الحُكم). الهدف من الفحص إن مفيش **مخالفة جديدة** تعدي، مش إننا نوقف
// النشر لحد ما كل حاجة قديمة تتصلح. `--update` بينزل الخط بعد أي تصحيح.

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const NOVELS_DIR = path.join(ROOT, 'data/novels');
const BASE_PATH = path.join(ROOT, 'scripts/punctuation-baseline.json');

// كل قاعدة ليها اسم ثابت، والأسماء دي هي مفاتيح خط الأساس.
const RULES = {
  'ellipsis-three-dots': { rx: /(?<!\.)\.\.\.(?!\.)/g, what: '`...` بدل `…`' },
  'ellipsis-four-dots': { rx: /\.{4,}/g, what: '`....` وأكتر بدل `…`' },
  'ellipsis-two-dots': { rx: /(?<!\.)\.\.(?!\.)/g, what: '`..` بدل `…`' },
  'comma-in-quote': { rx: /،»/g, what: 'فاصلة جوه القوس العربي قبل القفل' },
  'comma-in-dq': { rx: /,"/g, what: 'فاصلة جوه علامة الحوار قبل القفل' },
  // الفاصلة العربية `،` جوه علامة الحوار: نفس المخالفة، وكانت بتعدي لأن القاعدة
  // اللي فوق بتعدّ الفاصلة الإنجليزية `,` بس. اتضافت 18 ديسمبر 2026.
  'comma-in-dq-ar': { rx: /،"/g, what: 'فاصلة عربية جوه علامة الحوار قبل القفل' },
  'space-before-punct': { rx: /\s[،.!؟]/g, what: 'مسافة قبل علامة ترقيم' },
  // النقطة مش داخلة: أسماء زي «غراي.سين» فيها نقطة جوه الاسم، والفحص هيعتبرـها غلطة.
  'no-space-after-punct': { rx: /[،؛!؟](?=[\u0621-\u064a])/g, what: 'مفيش مسافة بعد علامة الترقيم' },
  'double-punct': { rx: /(?:؟\s*\.|!\s*\.|،\s*[،.])/g, what: 'علامتين ورا بعض' },
  'double-hyphen': { rx: /--/g, what: '`--` بدل `—`' },
};

function chapterFiles() {
  const out = [];
  for (const novel of fs.readdirSync(NOVELS_DIR)) {
    const dir = path.join(NOVELS_DIR, novel);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const file of fs.readdirSync(dir)) {
      if (/^ch-\d+\.json$/.test(file)) out.push({ novel, path: path.join(dir, file) });
    }
  }
  return out;
}

function scan() {
  const counts = {};
  const samples = {};
  for (const { novel, path: file } of chapterFiles()) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const num = data.number ?? path.basename(file, '.json').replace('ch-', '');
    for (const para of data.paragraphs) {
      if (typeof para !== 'string') continue;
      // فقرات الفواصل المشهدية (`.` · `--` · `***`) رموز مش نص، ومش مخالفة.
      if (!/[\u0621-\u064a]/.test(para)) continue;
      for (const [key, rule] of Object.entries(RULES)) {
        const hits = para.match(rule.rx);
        if (!hits) continue;
        counts[novel] ??= {};
        counts[novel][key] = (counts[novel][key] ?? 0) + hits.length;
        samples[`${novel}:${key}`] ??= [];
        if (samples[`${novel}:${key}`].length < 3) {
          const at = para.search(rule.rx);
          samples[`${novel}:${key}`].push(`${num}: ${para.slice(Math.max(0, at - 30), at + 40)}`);
        }
      }
    }
  }
  return { counts, samples };
}

function main() {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const update = args.includes('--update');
  const { counts, samples } = scan();

  if (update) {
    const flat = {};
    for (const [novel, rules] of Object.entries(counts)) {
      flat[novel] = {};
      for (const [key, n] of Object.entries(rules)) if (n) flat[novel][key] = n;
    }
    fs.writeFileSync(BASE_PATH, JSON.stringify(flat, null, 2) + '\n', 'utf8');
    console.log(`اتكتب خط الأساس: ${path.relative(ROOT, BASE_PATH)}`);
    return;
  }

  const base = fs.existsSync(BASE_PATH) ? JSON.parse(fs.readFileSync(BASE_PATH, 'utf8')) : {};
  const failures = [];
  for (const [novel, rules] of Object.entries(counts)) {
    for (const [key, n] of Object.entries(rules)) {
      const allowed = base[novel]?.[key] ?? 0;
      if (n > allowed) failures.push({ novel, rule: key, what: RULES[key].what, found: n, allowed });
    }
  }

  const totals = {};
  for (const rules of Object.values(counts)) {
    for (const [key, n] of Object.entries(rules)) totals[key] = (totals[key] ?? 0) + n;
  }

  if (asJson) {
    console.log(JSON.stringify({ ok: failures.length === 0, totals, failures, samples }, null, 2));
  } else {
    console.log('— علامات الترقيم (كل الفصول المنشورة) —');
    for (const [key, n] of Object.entries(totals)) console.log(`  ${RULES[key].what}: ${n}`);
    if (failures.length === 0) {
      console.log('✓ مفيش مخالفة جديدة فوق خط الأساس');
    } else {
      console.log(`\n✗ ${failures.length} مخالفة جديدة:`);
      for (const f of failures) {
        console.log(`  ${f.novel} · ${f.what}: ${f.found} (المسموح ${f.allowed})`);
        for (const s of samples[`${f.novel}:${f.rule}`] ?? []) console.log(`    ${s}`);
      }
    }
  }
  process.exit(failures.length === 0 ? 0 : 1);
}

main();
