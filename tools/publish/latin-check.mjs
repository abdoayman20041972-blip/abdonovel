#!/usr/bin/env node
// بوابة الحروف اللاتينية في المتن: أي حرف لاتيني جديد في فقرات الفصول يفشل النشر.
//
// ليه: «tsunami» عدّت على preflight ونزلت اللايف (20 ديسمبر) لأن مفيش فحص بيمسكها.
// الأساس محفوظ في tools/publish/latin-baseline.json — الموجود قبل البوابة مسجّل،
// وأي زيادة على العدد المسجّل أو ملف جديد فيه لاتيني بيفشل.
// إعادة التسجيل بعد تصحيح مقصود: node tools/publish/latin-check.mjs --write
//
// استثناء معتمد (21 ديسمبر): **حروف الرتب** — الرتب في الروايات دي لاتينية أصلًا
// (زي «رتبة SSS» في عنوان الرواية نفسها). الاستثناء محصور في: حرف واحد كبير من
// S A B C D E F، ممكن معاه رقم واحد (D2)، وكلمة SSS. أي لاتيني تاني لسه يفشل.

import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'data/novels';
const BASELINE = 'tools/publish/latin-baseline.json';

export function scan() {
  const out = {};
  for (const dir of fs.readdirSync(ROOT)) {
    const full = path.join(ROOT, dir);
    if (!fs.statSync(full).isDirectory()) continue;
    for (const name of fs.readdirSync(full)) {
      if (!/^ch-\d+\.json$/.test(name)) continue;
      const file = path.join(full, name);
      let data;
      try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
      const body = (data.paragraphs || []).filter((p) => typeof p === 'string').join('\n');
      // شيل حروف الرتب بس قبل العدّ (S · A · B · C · D · E · F · D2 · SSS)
      const cleaned = body
        .replace(/SSS/g, ' ')
        .replace(/(?<![A-Za-z])[SABCDEF][0-9]?(?![A-Za-z])/g, ' ');
      const hits = cleaned.match(/[A-Za-z]/g);
      if (hits) out[file] = hits.length;
    }
  }
  return out;
}

const isMain = process.argv[1] && process.argv[1].endsWith('latin-check.mjs');
if (isMain) {
  const current = scan();
  if (process.argv.includes('--write')) {
    const body = JSON.stringify({ generated: new Date().toISOString().slice(0, 10), files: current }, null, 2);
    fs.writeFileSync(BASELINE, `${body}\n`);
    console.log(`اتسجل ${Object.keys(current).length} ملف فيه لاتيني في ${BASELINE}`);
    process.exit(0);
  }
  const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8')).files;
  const bad = [];
  for (const [file, n] of Object.entries(current)) {
    const was = base[file] || 0;
    if (n > was) bad.push(`${file} (${was} → ${n})`);
  }
  if (bad.length) {
    console.log(`✗ لاتيني جديد: ${bad.slice(0, 10).join(' · ')}`);
    process.exit(1);
  }
  console.log(`✓ مفيش لاتيني جديد (${Object.keys(base).length} ملف مسجّل)`);
}
