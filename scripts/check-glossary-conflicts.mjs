#!/usr/bin/env node
// فحص تعارضات القواميس — بيرجع كود خروج 1 لو فيه تعارض مش مسموح.
// الاستخدام: node scripts/check-glossary-conflicts.mjs [--json]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ALLOW_PATH = path.join(ROOT, 'scripts/glossary-allowlist.json');
const LAT = /[A-Za-z]{2,}/;

const stripTashkeel = (s) => s.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
function normAr(s) {
  let t = String(s).trim().replace(/^[«"'\s]+|[»"'\s.،,]+$/g, '');
  t = stripTashkeel(t);
  t = t.replace(/\([^)]*[\u0621-\u064A][^)]*\)/g, '');
  t = t.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  return t.replace(/\s+/g, ' ').trim();
}
function normEn(s) {
  return String(s)
    .replace(/\([^)]*[\u4e00-\u9fff][^)]*\)/g, '')
    .replace(/\([^)]*[\u0621-\u064A][^)]*\)/g, '')
    .replace(/\s+/g, ' ').trim().replace(/[.;:]+$/, '').toLowerCase();
}
const splitForms = (s) => String(s).split(/\s+\/\s+|\s+·\s+/).map((x) => x.trim()).filter(Boolean);
const hasAr = (s) => (s.match(/[\u0621-\u064A]/g) || []).length >= 2;

function parseMd(file, novel) {
  const rows = [];
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  let enI = null, arI = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith('|')) { enI = null; arI = null; continue; }
    const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (cells.every((c) => /^[-: ]*$/.test(c))) continue;
    const header = cells.map((c) => c.toLowerCase());
    const hEn = cells.findIndex((c, k) => /english/.test(header[k]) || c.includes('الإنجليزي'));
    const hAr = cells.findIndex((c, k) => /arabic/.test(header[k]) || c.includes('العربي') || c.includes('الترجمة'));
    if (hEn !== -1 || hAr !== -1) {
      const verdict = cells.slice(0, 2).some((c) => c.includes('الحكم') || c.includes('الصيغة المرفوضة') || c.includes('قبل'));
      enI = verdict || hEn === -1 ? null : hEn;
      arI = verdict || hAr === -1 ? null : hAr;
      continue;
    }
    if (cells.length < 2) continue;
    let en, ar;
    if (enI !== null && arI !== null && Math.max(enI, arI) < cells.length) { en = cells[enI]; ar = cells[arI]; }
    else {
      const k = cells.findIndex((c, j) => LAT.test(c) && j + 1 < cells.length);
      if (k === -1) continue;
      en = cells[k]; ar = cells[k + 1];
    }
    if (!en || !ar) continue;
    if (!hasAr(ar)) continue;
    if (/[\u2714\u2717\u2713\u2715]/.test(ar)) continue;
    if (['صح', 'غلط'].includes(ar.replace(/[^\u0621-\u064A ]/g, '').trim())) continue;
    rows.push({ novel, file: path.relative(ROOT, file), line: i + 1, en, ar });
  }
  return rows;
}

function collect() {
  const rows = [];
  const dataDir = path.join(ROOT, 'data/novels');
  for (const d of fs.readdirSync(dataDir)) {
    const p = path.join(dataDir, d, 'glossary.json');
    if (!fs.existsSync(p)) continue;
    const g = JSON.parse(fs.readFileSync(p, 'utf8'));
    (g.terms || []).forEach((t, i) => {
      if (t && t.en) rows.push({ novel: d, file: path.relative(ROOT, p), line: i + 1, en: String(t.en), ar: String(t.ar || '') });
    });
  }
  const guideDir = path.join(ROOT, 'translation-guides');
  for (const d of fs.readdirSync(guideDir)) {
    const p = path.join(guideDir, d, 'glossary.md');
    if (fs.existsSync(p)) rows.push(...parseMd(p, d));
  }
  return rows;
}

function findConflicts(allRows) {
  const out = [];
  const novels = [...new Set(allRows.map((r) => r.novel))];
  for (const nv of novels) out.push(...findConflictsOne(allRows.filter((r) => r.novel === nv)));
  return out;
}
function findConflictsOne(rows) {
  const out = [];
  const byEn = new Map(), byAr = new Map();
  const push = (m, k, r) => { if (!m.has(k)) m.set(k, new Map()); m.get(k).set(r.file + ':' + r.line, r); };
  for (const r of rows) {
    const ens = splitForms(r.en).filter((x) => LAT.test(x));
    const ars = splitForms(r.ar);
    if (ens.length > 1) continue;
    for (const x of ens) push(byEn, normEn(x), r);
    if (ars.length === 1) push(byAr, normAr(ars[0]), r);
  }
  for (const [en, m] of byEn) {
    const rs = [...m.values()];
    const sets = rs.map((r) => new Set(splitForms(r.ar).map(normAr)));
    const union = new Set(sets.flatMap((s) => [...s]));
    if (union.size > 1 && !sets.some((s) => s.size === union.size))
      out.push({ kind: 'EN→AR', key: en, rows: rs, variants: [...new Set(rs.flatMap((r) => splitForms(r.ar)))] });
  }
  for (const [ar, m] of byAr) {
    const rs = [...m.values()];
    const sets = rs.map((r) => new Set(splitForms(r.en).filter((e) => LAT.test(e)).map(normEn)));
    const union = new Set(sets.flatMap((s) => [...s]));
    if (union.size > 1 && !sets.some((s) => s.size === union.size))
      out.push({ kind: 'AR→EN', key: ar, rows: rs, variants: [...new Set(rs.flatMap((r) => splitForms(r.en).filter((e) => LAT.test(e))))] });
  }
  return out;
}

function loadAllow() {
  if (!fs.existsSync(ALLOW_PATH)) return [];
  return (JSON.parse(fs.readFileSync(ALLOW_PATH, 'utf8')).allow || []);
}
function allowed(c, allow) {
  return allow.some((a) => a.novel === c.rows[0].novel && a.kind === c.kind &&
    (c.kind === 'EN→AR' ? normEn(a.key) === c.key : normAr(a.key) === c.key));
}

const rows = collect();
const conflicts = findConflicts(rows);
const allow = loadAllow();
const bad = conflicts.filter((c) => !allowed(c, allow));
const byNovel = {};
for (const c of conflicts) byNovel[c.rows[0].novel] = (byNovel[c.rows[0].novel] || 0) + 1;

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ rows: rows.length, conflicts: conflicts.length, allowed: conflicts.length - bad.length, failing: bad.length, byNovel, failures: bad }, null, 2));
} else {
  console.log(`صفوف القواميس: ${rows.length}`);
  console.log(`تعارضات: ${conflicts.length} (مسموح بها: ${conflicts.length - bad.length} · فاشلة: ${bad.length})`);
  for (const [n, c] of Object.entries(byNovel)) console.log(`  ${n}: ${c}`);
  for (const c of bad) {
    console.log(`\n[${c.kind}] ${c.rows[0].novel}: ${c.key}`);
    for (const r of c.rows) console.log(`   ${r.file}:${r.line} | ${r.en} => ${r.ar}`);
  }
}
process.exit(bad.length ? 1 : 0);
