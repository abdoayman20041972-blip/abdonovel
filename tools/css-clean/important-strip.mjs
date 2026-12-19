#!/usr/bin/env node
// م5 — بيشيل !important من القواعد اللي مسموح بيها، وبيسيب ضمانات [hidden] وprefers-reduced-motion.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from './analyze.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const CSS_DIR = join(ROOT, 'public/assets/css');
const KEEP_SELECTOR = [/\[hidden\]/, /^\*/, /^\*,/];
const KEEP_CTX = [/prefers-reduced-motion/];
// لوحة إعدادات القارئ: الـ!important فيها هو اللي بيكسب على قواعد أحدث، وشيله غيّر الشكل عند 1280
const SKIP_SELECTOR = [/\.panel/, /\.pdots/, /\.pbox/, /\.psize/, /\.pfield/, /\.pstep/, /\.pico/];

let removed = 0, kept = 0;
const log = [];
for (const f of readdirSync(CSS_DIR).filter((n) => n.endsWith('.css') && n !== 'style.css').sort()) {
  const path = join(CSS_DIR, f);
  let text = readFileSync(path, 'utf8');
  const rules = parse(text);
  const edits = [];
  for (const r of rules) {
    const keep = KEEP_SELECTOR.some((re) => re.test(r.selector)) || KEEP_CTX.some((re) => r.ctx.some((c) => re.test(c))) || SKIP_SELECTOR.some((re) => re.test(r.selector));
    for (const d of r.decls) {
      if (!d.important) continue;
      if (keep) { kept++; continue; }
      const seg = text.slice(d.start, d.end);
      const next = seg.replace(/\s*!\s*important/i, '');
      if (next !== seg) { edits.push({ start: d.start, end: d.end, insert: next }); removed++; log.push({ file: f, line: d.line, selector: r.selector, prop: d.prop }); }
    }
  }
  edits.sort((a, b) => b.start - a.start);
  for (const e of edits) text = text.slice(0, e.start) + e.insert + text.slice(e.end);
  writeFileSync(path, text);
}
const md = ['# `!important` اللي اتشال (م5)', '', `اتشال **${removed}** تصريح، واتساب **${kept}** (ضمانات \`[hidden]\` و\`prefers-reduced-motion\`).`, '',
  '| الملف | سطر | السيلكتور | الخاصية |', '|---|---|---|---|',
  ...log.map((l) => `| ${l.file} | ${l.line} | \`${l.selector.slice(0, 60)}\` | ${l.prop} |`)].join('\n');
writeFileSync(join(ROOT, 'reports/css-cleanup/important-removed.md'), md + '\n');
console.log(`اتشال ${removed} | اتساب ${kept}`);
