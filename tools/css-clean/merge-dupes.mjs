#!/usr/bin/env node
// م2 — دمج المحددات المكرّرة داخل نفس الملف ونفس سياق @media.
// القاعدة: التصريحات بتتنقل لآخر ظهور (قبل تصريحاتها)، وبس لو فحص الترتيب عدّى.
// أي شك = نسيبها ونسجّلها في reports/css-cleanup/unmerged.md.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from './analyze.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const CSS_DIR = join(ROOT, 'public/assets/css');
const OUT = join(ROOT, 'reports/css-cleanup');

const SHORTHANDS = {
  margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-inline', 'margin-block'],
  padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-inline', 'padding-block'],
  inset: ['top', 'right', 'bottom', 'left'],
  background: ['background-color', 'background-image', 'background-position', 'background-size', 'background-repeat'],
  border: ['border-width', 'border-style', 'border-color', 'border-top', 'border-right', 'border-bottom', 'border-left'],
  font: ['font-size', 'font-family', 'font-weight', 'font-style'],
  flex: ['flex-grow', 'flex-shrink', 'flex-basis'],
  gap: ['row-gap', 'column-gap'],
  overflow: ['overflow-x', 'overflow-y'],
};
const related = (a, b) => a === b || (SHORTHANDS[a] || []).includes(b) || (SHORTHANDS[b] || []).includes(a);

// specificity مبسّطة (a,b,c) — كافية للمقارنة الخشنة
function _spec(sel) {
  const ids = (sel.match(/#[\w-]+/g) || []).length;
  const cls = (sel.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g) || []).length;
  const tags = (sel.match(/(^|[\s>+~])([a-z][\w-]*)/g) || []).length;
  return [ids, cls, tags];
}
const _ge = (x, y) => x[0] > y[0] || (x[0] === y[0] && (x[1] > y[1] || (x[1] === y[1] && x[2] >= y[2])));
// «ممكن يطابقوا نفس العنصر» — فحص محافظ: أي كلاس/وسم مشترك
const tokens = (sel) => new Set([...sel.matchAll(/[.#]?([\w-]+)/g)].map((m) => m[1]));
const _overlap = (x, y) => { const a = tokens(x); for (const t of tokens(y)) if (a.has(t)) return true; return false; };

const unmerged = [];
const report = [];
const ONLY = process.argv.slice(2).filter((a) => a.endsWith('.css'));
for (const f of readdirSync(CSS_DIR).filter((n) => n.endsWith('.css') && n !== 'style.css' && (!ONLY.length || ONLY.includes(n))).sort()) {
  const path = join(CSS_DIR, f);
  let text = readFileSync(path, 'utf8');
  for (let pass = 0; pass < 6; pass++) {
    const rules = parse(text);
    const groups = new Map();
    rules.forEach((r, i) => {
      if (r.selector.includes(',')) return;
      if (/^:root/.test(r.selector) || /\[data-theme/.test(r.selector)) return;
      const key = r.ctx.join('|') + '||' + r.selector;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    });
    let changed = 0;
    // من الآخر للأول عشان الإزاحات ما تتأثرش
    const jobs = [];
    for (const [key, idxs] of groups) {
      if (idxs.length < 2) continue;
      const target = rules[idxs[idxs.length - 1]];
      const sources = idxs.slice(0, -1).map((i) => rules[i]);
      const movable = [];
      let blocked = null;
      for (const src of sources) {
        for (const d of src.decls) {
          // فحص متحفظ جدًا: أي قاعدة بين الاتنين (أي سيلكتور) بتعلن نفس الخاصية = بلوك
          for (let k = rules.indexOf(src) + 1; k < rules.indexOf(target); k++) {
            const C = rules[k];
            if (C.decls.some((e) => related(e.prop, d.prop))) { blocked = `قاعدة بينهم (سطر ${C.line}) بتعلن \`${d.prop}\``; break; }
          }
          if (blocked) break;
          movable.push(d);
        }
        if (blocked) break;
      }
      if (blocked) { unmerged.push({ file: f, selector: key.split('||')[1], occurrences: idxs.length, reason: blocked }); continue; }
      jobs.push({ sources, target, movable });
    }
    if (!jobs.length) break;
    // تطبيق: نشيل قواعد المصدر، ونحط التصريحات في أول جسم الهدف
    const edits = [];
    for (const j of jobs) {
      for (const src of j.sources) edits.push({ start: src.ruleStart, end: src.bodyEnd + 1, insert: '' });
      edits.push({ start: j.target.bodyStart, end: j.target.bodyStart, insert: j.movable.map((d) => `\n  ${d.prop}: ${d.value}${d.important ? ' !important' : ''};`).join('') });
      changed++;
    }
    edits.sort((a, b) => b.start - a.start);
    for (const e of edits) text = text.slice(0, e.start) + e.insert + text.slice(e.end);
    report.push({ file: f, merged: changed });
    if (!changed) break;
  }
  writeFileSync(path, text);
}
const md = ['# محددات ما اتدمجتش (م2)', '', '| الملف | المحدد | مرات التكرار | السبب |', '|---|---|---|---|',
  ...unmerged.map((u) => `| ${u.file} | \`${u.selector}\` | ${u.occurrences} | ${u.reason} |`)].join('\n');
writeFileSync(join(OUT, 'unmerged.md'), md + '\n');
console.log('اتدمج:', JSON.stringify(report));
console.log('ماتدمجش:', unmerged.length);
