#!/usr/bin/env node
// بيشيل التصريحات اللي محلّل analyze.mjs أثبت إنها مغلوبة (م1). الحذف على مستوى التصريح بس،
// وبيرفض أي حذف لو مالقاش التصريح بنفس القيمة في نفس السطر (يعني الملف اتغيّر بعد التحليل).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname;
const CSV = readFileSync(join(ROOT, 'reports/css-cleanup/shadowed.csv'), 'utf8').trim().split('\n').slice(1);
const rows = CSV.map((l) => l.split('","').map((s) => s.replace(/^"|"$/g, '')));
const byFile = new Map();
for (const [file, line, selector, prop, value] of rows) {
  if (!byFile.has(file)) byFile.set(file, []);
  byFile.get(file).push({ line: Number(line), prop, value, selector });
}
let removed = 0, missed = 0;
for (const [file, items] of byFile) {
  const path = join(ROOT, 'public/assets/css', file);
  const lines = readFileSync(path, 'utf8').split('\n');
  const byLine = new Map();
  for (const it of items) { if (!byLine.has(it.line)) byLine.set(it.line, []); byLine.get(it.line).push(it); }
  for (const [lineNo, its] of byLine) {
    const idx = lineNo - 1;
    if (idx < 0 || idx >= lines.length) { missed += its.length; continue; }
    for (const it of its) {
      const raw = lines[idx];
      const parts = raw.split(';');
      const hit = parts.findIndex((p) => {
        const t = p.trim();
        const c = t.indexOf(':');
        return c > 0 && t.slice(0, c).trim().toLowerCase() === it.prop && t.slice(c + 1).trim().replace(/\s+/g, ' ') === it.value;
      });
      if (hit < 0) { missed++; continue; }
      parts.splice(hit, 1);
      lines[idx] = parts.join(';');
      removed++;
    }
  }
  writeFileSync(path, lines.join('\n'));
}
console.log(`اتشال ${removed} تصريح مغلوب | ماتلاقاش ${missed}`);
