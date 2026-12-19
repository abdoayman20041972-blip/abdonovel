#!/usr/bin/env node
// دمج فروع «العربي الواضح» (review/al-ayid-clear-*) فقرة بفقرة على نص main الحالي.
//
// الفكرة: كل فرع من العيلة دي شايل تعديلات نطاقه + مئات الفصول بره نطاقه (شغل عام
// مشترك). فمش بنعمل merge للفرع. بناخد الفصول اللي جوه النطاق بس، وبنطبّق تعديل
// الفقرة الواحدة (base → branch) على نص main الحالي، فقرة بفقرة.
//
// القواعد:
//   - فصل بره النطاق: بيتجاهل تمامًا.
//   - فصل عدد فقراته في الفرع مختلف عن القاعدة: يتخطى ويتسجّل (مش بنغيّر عدد الفقرات).
//   - فصل عدد فقراته في main مختلف عن القاعدة: يتخطى ويتسجّل (main اتعمل عليه شغل هيكلي).
//   - فقرة الفرع عدّلها و main عدّلها كمان: تعارض — بنسيب نسخة main ونسجّله.
//   - dry-run افتراضي. الكتابة بـ --apply بس.
//
// الاستخدام:
//   node tools/merge-al-ayid.mjs --branch review/al-ayid-clear-841-861 --range 841-861
//   node tools/merge-al-ayid.mjs --branch review/al-ayid-clear-741-780 --range 741-780 --apply
//
// خيارات: --base <rev> (افتراضي origin/main) · --repo <path> · --json

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const NOVEL = 'data/novels/regressor-tale';

function parseArgs(argv) {
  const out = { apply: false, json: false, base: 'origin/main' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply') out.apply = true;
    else if (a === '--json') out.json = true;
    else if (a === '--branch') out.branch = argv[++i];
    else if (a === '--range') out.range = argv[++i];
    else if (a === '--base') out.base = argv[++i];
    else if (a === '--repo') out.repo = argv[++i];
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`خيار غير معروف: ${a}`);
  }
  return out;
}

function git(repo, args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
}

// ---- مسارات الفصول -------------------------------------------------------
// أسماء الملفات في الريبو مش موحّدة: فيه ch-62.json و ch-000.json في نفس المجلد.
// فبنبني خريطة «رقم الفصل → المسار» من شجرة الـrev نفسه، مش من تخمين الاسم.
function chapterPaths(repo, rev) {
  const list = git(repo, ['ls-tree', '-r', '--name-only', rev, '--', NOVEL])
    .split('\n')
    .filter((p) => p.endsWith('.json'));
  const map = new Map();
  for (const p of list) {
    const m = /ch-0*(\d+)\.json$/.exec(path.basename(p));
    if (!m) continue;
    const n = Number(m[1]);
    if (!map.has(n)) map.set(n, p);
  }
  return map;
}

function readJson(repo, rev, file) {
  const raw = git(repo, ['show', `${rev}:${file}`]);
  return JSON.parse(raw);
}

// ---- دمج فصل واحد --------------------------------------------------------
function mergeChapter({ base, branch, main }) {
  const B = base.paragraphs;
  const T = branch.paragraphs;
  const M = main.paragraphs;
  const out = M.slice();
  const stats = {
    baseParas: B.length,
    branchParas: T.length,
    mainParas: M.length,
    applied: 0,
    alreadySame: 0,
    conflicts: [],
    notes: [],
  };

  // شغل هيكلي في الفرع أو في main: عدد الفقرات مش متساوي → مفيش دمج تلقائي.
  if (T.length !== B.length) {
    stats.status = 'skip-branch-paragraph-count';
    return { out: null, stats };
  }
  if (M.length !== B.length) {
    stats.status = 'skip-main-paragraph-count';
    return { out: null, stats };
  }

  for (let i = 0; i < B.length; i++) {
    if (T[i] === B[i]) continue; // الفرع مالمسش الفقرة
    if (M[i] === T[i]) { stats.alreadySame++; continue; } // main وصل لنفس النتيجة
    if (M[i] === B[i]) { out[i] = T[i]; stats.applied++; continue; } // تعديل الفرع بيتطبق نضيف
    stats.conflicts.push({ paragraph: i + 1, main: M[i], branch: T[i] });
  }

  if (out.length !== M.length) throw new Error('عدد الفقرات اتغيّر — ده مش مسموح');
  stats.status = stats.conflicts.length ? 'partial-conflicts' : stats.applied ? 'applied' : 'no-change';
  return { out, stats };
}

// ---- كتابة بنفس تنسيق الملف الأصلي ---------------------------------------
function detectFormat(raw) {
  const m = /\n(\s+)"/.exec(raw);
  const indent = m ? m[1].length : 2;
  return { indent, trailingNewline: raw.endsWith('\n') };
}

function writeChapter(repo, file, data) {
  const full = path.join(repo, file);
  const raw = fs.readFileSync(full, 'utf8');
  const { indent, trailingNewline } = detectFormat(raw);
  let text = JSON.stringify(data, null, indent);
  if (trailingNewline) text += '\n';
  fs.writeFileSync(full, text, 'utf8');
}

// ---- main -----------------------------------------------------------------
function main2() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.branch || !args.range) {
    console.log('الاستخدام: node tools/merge-al-ayid.mjs --branch <branch> --range <lo-hi> [--apply] [--json]');
    process.exit(args.help ? 0 : 2);
  }
  const repo = args.repo ? path.resolve(args.repo) : process.cwd();
  const m = /^(\d+)\s*-\s*(\d+)$/.exec(args.range);
  if (!m) throw new Error(`نطاق غير صالح: ${args.range} (المطلوب مثل 841-861)`);
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  const baseRev = args.base;
  const branchRev = args.branch.startsWith('origin/') ? args.branch : `origin/${args.branch}`;

  const commonBase = git(repo, ['merge-base', baseRev, branchRev]).trim();
  const basePaths = chapterPaths(repo, commonBase);
  const branchPaths = chapterPaths(repo, branchRev);
  const mainPaths = chapterPaths(repo, baseRev);

  const rows = [];
  let written = 0;
  let totalApplied = 0;
  let totalConflicts = 0;

  for (let n = lo; n <= hi; n++) {
    const bp = basePaths.get(n);
    const tp = branchPaths.get(n);
    const mp = mainPaths.get(n);
    if (!bp || !tp || !mp) {
      rows.push({ chapter: n, status: 'missing-file', note: !mp ? 'مش موجود في main' : 'مش موجود في الفرع' });
      continue;
    }
    // بره النطاق = مش بنلمسه. جوه النطاق = بناخد الفصل اللي الفرع عدّله بس.
    const base = readJson(repo, commonBase, bp);
    const branch = readJson(repo, branchRev, tp);
    const mainCh = readJson(repo, baseRev, mp);

    const branchTouched = JSON.stringify(branch.paragraphs) !== JSON.stringify(base.paragraphs);
    if (!branchTouched) {
      rows.push({ chapter: n, status: 'untouched', baseParas: base.paragraphs.length, mainParas: mainCh.paragraphs.length });
      continue;
    }

    const { out, stats } = mergeChapter({ base, branch, main: mainCh });
    const row = { chapter: n, ...stats };
    if (out) {
      row.mainParasAfter = out.length;
      if (args.apply && stats.applied > 0) {
        mainCh.paragraphs = out;
        writeChapter(repo, mp, mainCh);
        row.written = true;
        written++;
      }
    }
    totalApplied += stats.applied;
    totalConflicts += stats.conflicts.length;
    rows.push(row);
  }

  const summary = {
    branch: branchRev,
    range: `${lo}-${hi}`,
    commonBase: commonBase.slice(0, 10),
    main: baseRev,
    mode: args.apply ? 'apply' : 'dry-run',
    chaptersInRange: hi - lo + 1,
    chaptersTouchedByBranch: rows.filter((r) => r.status !== 'untouched' && r.status !== 'missing-file').length,
    paragraphsApplied: totalApplied,
    conflicts: totalConflicts,
    chaptersWritten: written,
    skipped: rows.filter((r) => String(r.status).startsWith('skip-')).map((r) => r.chapter),
  };

  if (args.json) {
    console.log(JSON.stringify({ summary, rows }, null, 2));
    return;
  }

  console.log(`الفرع: ${branchRev} · النطاق: ${lo}-${hi} · القاعدة: ${commonBase.slice(0, 10)} · ${args.apply ? 'تطبيق' : 'dry-run'}`);
  console.log('فصل | حالة | فقرات (قاعدة/فرع/main) | تعديلات مطبقة | تعارضات');
  for (const r of rows) {
    if (r.status === 'untouched') continue;
    const counts = r.status === 'missing-file' ? '-' : `${r.baseParas ?? '?'}/${r.branchParas ?? '?'}/${r.mainParas ?? '?'}`;
    const conf = r.conflicts ? r.conflicts.length : 0;
    console.log(`ch-${r.chapter} | ${r.status} | ${counts} | ${r.applied ?? 0} | ${conf}${r.written ? ' | اتكتب' : ''}${r.note ? ' | ' + r.note : ''}`);
    for (const c of (r.conflicts || []).slice(0, 3)) {
      console.log(`    تعارض فقرة ${c.paragraph}: main=«${c.main.slice(0, 60)}» · الفرع=«${c.branch.slice(0, 60)}»`);
    }
  }
  console.log('');
  console.log(`الخلاصة: ${summary.chaptersTouchedByBranch} فصل فيه تعديل · ${summary.paragraphsApplied} فقرة اتطبقت · ${summary.conflicts} تعارض · ${summary.chaptersWritten} فصل اتكتب`);
  if (summary.skipped.length) console.log(`فصول اتخطّت (عدد فقرات مش متساوي): ${summary.skipped.join(' · ')}`);
  if (!args.apply) console.log('dry-run — مفيش أي كتابة. استخدم --apply للتطبيق.');
}

main2();
