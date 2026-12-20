#!/usr/bin/env node
// محلّل الـCSS لبرومت 3: بيفكك كل ملف لقواعد (سيلكتور + تصريحات + سياق @media/@supports + أرقام سطور)
// ويطلّع: inventory.md (أرقام كل ملف)، shadowed.csv (تصريحات مغلوبة — م1)، duplicates.csv (محددات مكرّرة — م2).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname;
const CSS_DIR = join(ROOT, 'public/assets/css');
const OUT = join(ROOT, 'reports/css-cleanup');

// ---------- tokenizer: بيرجّع القواعد بسياقها وبإزاحات دقيقة ----------
export function parse(text) {
  const rules = [];
  let i = 0, buf = '', _bufStart = 0, stack = [];
  const lineAt = (pos) => (text.slice(0, pos).match(/\n/g) || []).length + 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? text.length : e + 2; buf += ' '; continue; }
    if (ch === '{') {
      const head = buf.trim();
      buf = '';
      if (head.startsWith('@')) { stack.push(head); i++; continue; }
      let depth = 1, j = i + 1;
      while (j < text.length && depth > 0) {
        if (text[j] === '{') depth++;
        else if (text[j] === '}') { depth--; if (!depth) break; }
        j++;
      }
      const bodyStart = i + 1, bodyEnd = j;
      const decls = [];
      let dstart = bodyStart;
      for (let k = bodyStart; k <= bodyEnd; k++) {
        const isEnd = k === bodyEnd || text[k] === ';';
        if (!isEnd) continue;
        const seg = text.slice(dstart, k);
        const colon = seg.indexOf(':');
        if (colon > 0) {
          const prop = seg.slice(0, colon).trim().toLowerCase();
          const value = seg.slice(colon + 1).trim().replace(/\s+/g, ' ');
          if (prop && !prop.startsWith('/*')) {
            decls.push({ prop, value, important: /!\s*important/i.test(seg), start: dstart, end: k + 1, line: lineAt(dstart + seg.indexOf(prop)) });
          }
        }
        dstart = k + 1;
      }
      let rs = bodyStart - 1;
      while (rs > 0 && /\s/.test(text[rs - 1])) rs--;
      let q = rs;
      while (q > 0 && text[q - 1] !== '}' && text[q - 1] !== ';' && text[q - 1] !== '{') q--;
      rules.push({ selector: head.replace(/\s+/g, ' '), decls, ctx: stack.slice(), line: lineAt(q), ruleStart: q, bodyStart, bodyEnd });
      i = bodyEnd + 1;
      continue;
    }
    if (ch === '}') { stack.pop(); buf = ''; i++; continue; }
    buf += ch; i++;
  }
  return rules;
}

const SHORTHANDS = {
  margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-inline', 'margin-block', 'margin-inline-start', 'margin-inline-end'],
  padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-inline', 'padding-block', 'padding-inline-start', 'padding-inline-end'],
  inset: ['top', 'right', 'bottom', 'left', 'inset-inline', 'inset-block'],
  background: ['background-color', 'background-image', 'background-position', 'background-size', 'background-repeat', 'background-attachment', 'background-clip', 'background-origin'],
  border: ['border-width', 'border-style', 'border-color', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius'],
  font: ['font-size', 'font-family', 'font-weight', 'font-style', 'line-height'],
  flex: ['flex-grow', 'flex-shrink', 'flex-basis'],
  'flex-flow': ['flex-direction', 'flex-wrap'],
  gap: ['row-gap', 'column-gap'],
  overflow: ['overflow-x', 'overflow-y'],
  transition: ['transition-property', 'transition-duration', 'transition-timing-function', 'transition-delay'],
  animation: ['animation-name', 'animation-duration', 'animation-timing-function', 'animation-delay', 'animation-iteration-count', 'animation-direction', 'animation-fill-mode', 'animation-play-state'],
  grid: ['grid-template', 'grid-template-rows', 'grid-template-columns', 'grid-auto-flow', 'grid-auto-rows', 'grid-auto-columns', 'grid-gap'],
  'grid-template': ['grid-template-rows', 'grid-template-columns', 'grid-template-areas'],
};
const covers = (shorthand, prop) => shorthand === prop || (SHORTHANDS[shorthand] || []).includes(prop);

const files = readdirSync(CSS_DIR).filter((n) => n.endsWith('.css') && n !== 'style.css').sort();
const inv = [];
const shadowed = [];
const dup = [];
for (const f of files) {
  const text = readFileSync(join(CSS_DIR, f), 'utf8');
  const rules = parse(text);
  const declCount = rules.reduce((n, r) => n + r.decls.length, 0);
  const important = rules.reduce((n, r) => n + r.decls.filter((d) => d.important).length, 0);
  const media = (text.match(/@media/g) || []).length;
  const selCount = new Map();
  for (const r of rules) for (const s of r.selector.split(',')) selCount.set(s.trim(), (selCount.get(s.trim()) || 0) + 1);
  const dups = [...selCount.entries()].filter(([, n]) => n > 1);
  inv.push({ file: f, bytes: Buffer.byteLength(text), lines: text.split('\n').length, rules: rules.length, decls: declCount, selectors: selCount.size, duplicates: dups.length, important, media });

  // ---- م1: تصريح مغلوب ----
  for (let a = 0; a < rules.length; a++) {
    const A = rules[a];
    for (const D of A.decls) {
      if (/^-(webkit|moz|ms)-/.test(D.prop)) continue;
      if (/^--/.test(D.prop)) continue;
      if (D.value.includes('var(') && D.value.includes(',')) continue;          // fallback مقصود
      for (let b = a + 1; b < rules.length; b++) {
        const B = rules[b];
        if (B.selector !== A.selector) continue;
        if (JSON.stringify(B.ctx) !== JSON.stringify(A.ctx)) continue;          // نفس السياق بس
        const killer = B.decls.find((E) => covers(E.prop, D.prop) && (D.important ? E.important : true));
        if (!killer) continue;
        if (D.important && !killer.important) continue;
        shadowed.push({ file: f, line: D.line, selector: A.selector, prop: D.prop, value: D.value, shadowed_by_line: killer.line, shadowed_by: `${killer.prop}: ${killer.value}` });
        break;
      }
    }
    // نفس القاعدة: shorthand بعد خاصية أطول
    for (let x = 0; x < A.decls.length; x++) {
      const D = A.decls[x];
      if (/^-(webkit|moz|ms)-/.test(D.prop) || /^--/.test(D.prop)) continue;
      for (let y = x + 1; y < A.decls.length; y++) {
        const E = A.decls[y];
        if (!covers(E.prop, D.prop) || E.prop === D.prop) continue;
        if (D.important && !E.important) continue;
        shadowed.push({ file: f, line: D.line, selector: A.selector, prop: D.prop, value: D.value, shadowed_by_line: E.line, shadowed_by: `${E.prop}: ${E.value} (نفس القاعدة)` });
        break;
      }
    }
  }
  for (const [s, n] of dups) dup.push({ file: f, selector: s, count: n });
}

const md = ['# جرد الـCSS قبل التنظيف', '', '| الملف | بايت | سطور | قواعد | تصريحات | محددات | محدّد مكرّر | `!important` | `@media` |', '|---|---|---|---|---|---|---|---|---|',
  ...inv.map((r) => `| ${r.file} | ${r.bytes} | ${r.lines} | ${r.rules} | ${r.decls} | ${r.selectors} | ${r.duplicates} | ${r.important} | ${r.media} |`),
  '', `**الإجمالي:** ${inv.reduce((n, r) => n + r.bytes, 0)} بايت · ${inv.reduce((n, r) => n + r.rules, 0)} قاعدة · ${inv.reduce((n, r) => n + r.duplicates, 0)} محدد مكرّر · ${inv.reduce((n, r) => n + r.important, 0)} \`!important\` · ${inv.reduce((n, r) => n + r.media, 0)} \`@media\`.`,
  '', 'الأرقام دي محسوبة على الملفات المفكوكة (بدون `style.css` لأنه ملف توافق مولّد).'].join('\n');
writeFileSync(join(OUT, 'inventory.md'), md + '\n');

const csv = (rows, cols) => [cols.join(','), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n') + '\n';
writeFileSync(join(OUT, 'shadowed.csv'), csv(shadowed, ['file', 'line', 'selector', 'prop', 'value', 'shadowed_by_line', 'shadowed_by']));
writeFileSync(join(OUT, 'duplicates.csv'), csv(dup, ['file', 'selector', 'count']));
console.log(`ملفات: ${files.length} | تصريحات مغلوبة (م1): ${shadowed.length} | محددات مكرّرة (م2): ${dup.length}`);
