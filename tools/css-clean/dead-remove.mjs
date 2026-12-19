#!/usr/bin/env node
// م4 — حذف الكود الميت على مستوى السيلكتور، والدليل من css-contract بس.
// فرع في قايمة بفواصل بيتشال لو فيه كلاس مثبت ميت؛ قاعدة مالهاش فروع بتتشال.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from './analyze.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const CSS_DIR = join(ROOT, 'public/assets/css');
const contract = JSON.parse(readFileSync(join(ROOT, 'reports/css-contract.json'), 'utf8'));
const dead = new Set(contract.dead_candidates.map((d) => d.class));
const kept = new Set(contract.state_classes);

const removed = [], keptBranches = [];
for (const f of readdirSync(CSS_DIR).filter((n) => n.endsWith('.css') && n !== 'style.css').sort()) {
  const path = join(CSS_DIR, f);
  let text = readFileSync(path, 'utf8');
  for (let pass = 0; pass < 4; pass++) {
    const rules = parse(text);
    const edits = [];
    for (const r of rules) {
      const branches = r.selector.split(',').map((s) => s.trim()).filter(Boolean);
      const keep = [], drop = [];
      for (const b of branches) {
        const classes = [...b.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]);
        const deadHit = classes.find((c) => dead.has(c) && !kept.has(c));
        if (deadHit) drop.push({ branch: b, cls: deadHit });
        else keep.push(b);
      }
      if (!drop.length) continue;
      for (const d of drop) removed.push({ file: f, line: r.line, selector: d.branch, cls: d.cls });
      if (keep.length) {
        edits.push({ start: r.ruleStart, end: r.bodyEnd + 1, insert: `${keep.join(', ')} {${text.slice(r.bodyStart, r.bodyEnd)}}` });
      } else {
        edits.push({ start: r.ruleStart, end: r.bodyEnd + 1, insert: '' });
      }
      keptBranches.push({ file: f, line: r.line, kept: keep });
    }
    if (!edits.length) break;
    edits.sort((a, b) => b.start - a.start);
    for (const e of edits) text = text.slice(0, e.start) + e.insert + text.slice(e.end);
  }
  writeFileSync(path, text);
}
const md = ['# الكود الميت اللي اتشال (م4)', '', 'الدليل: `reports/css-contract.json` — الكلاس مش موجود كنص في أي مصدر (dist/templates/JS/sw/worker/offline) ولا بيطابقه أي نمط متولّد.', '',
  '| الملف | سطر | السيلكتور | الكلاس الميت |', '|---|---|---|---|',
  ...removed.map((r) => `| ${r.file} | ${r.line} | \`${r.selector}\` | \`${r.cls}\` |`)].join('\n');
writeFileSync(join(ROOT, 'reports/css-cleanup/dead-removed.md'), md + '\n');
console.log(`اتشال ${removed.length} فرع سيلكتور`);
