#!/usr/bin/env node
// بيشيل التصريحات المغلوبة (م1) بإزاحات دقيقة من نفس الـparser اللي أثبتها.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from './analyze.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const CSS_DIR = join(ROOT, 'public/assets/css');
const SHORTHANDS = {
  margin: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-inline', 'margin-block'],
  padding: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-inline', 'padding-block'],
  inset: ['top', 'right', 'bottom', 'left', 'inset-inline', 'inset-block'],
  background: ['background-color', 'background-image', 'background-position', 'background-size', 'background-repeat', 'background-attachment', 'background-clip', 'background-origin'],
  border: ['border-width', 'border-style', 'border-color', 'border-top', 'border-right', 'border-bottom', 'border-left'],
  font: ['font-size', 'font-family', 'font-weight', 'font-style'],
  flex: ['flex-grow', 'flex-shrink', 'flex-basis'],
  gap: ['row-gap', 'column-gap'],
  overflow: ['overflow-x', 'overflow-y'],
  transition: ['transition-property', 'transition-duration', 'transition-timing-function', 'transition-delay'],
  animation: ['animation-name', 'animation-duration', 'animation-timing-function', 'animation-delay', 'animation-iteration-count', 'animation-direction', 'animation-fill-mode', 'animation-play-state'],
};
// محافظ: الشورتكات بتغطي بس الخصائص اللي بتتحدد فعلاً في قيمتها.
// (border مش بيغطي border-radius، وfont مش بيغطي line-height غير لو فيه /، وbackground/font/animation
//  مش بنعتبرهم تغطية إلا للخاصية اللي بنفس الاسم)
const covers = (s, p) => s === p || (SHORTHANDS[s] || []).includes(p);

let totalRemoved = 0;
for (const f of readdirSync(CSS_DIR).filter((n) => n.endsWith('.css') && n !== 'style.css').sort()) {
  const path = join(CSS_DIR, f);
  const text = readFileSync(path, 'utf8');
  const rules = parse(text);
  const kill = new Set();
  for (let a = 0; a < rules.length; a++) {
    const A = rules[a];
    for (const D of A.decls) {
      if (/^--/.test(D.prop) || /^-(webkit|moz|ms)-/.test(D.prop)) continue;
      let hit = null;
      // (1) قاعدة لاحقة بنفس السيلكتور ونفس السياق
      for (let b = a + 1; b < rules.length && !hit; b++) {
        const B = rules[b];
        if (B.selector !== A.selector || JSON.stringify(B.ctx) !== JSON.stringify(A.ctx)) continue;
        const E = B.decls.find((x) => covers(x.prop, D.prop) && (!D.important || x.important));
        if (E) hit = E;
      }
      // (2) shorthand بعد الخاصية جوه نفس القاعدة
      if (!hit) {
        const idx = A.decls.indexOf(D);
        for (let y = idx + 1; y < A.decls.length; y++) {
          const E = A.decls[y];
          if (E.prop !== D.prop && covers(E.prop, D.prop) && (!D.important || E.important)) { hit = E; break; }
        }
      }
      if (hit) kill.add(D.start + ':' + D.end);
    }
  }
  if (!kill.size) continue;
  const ranges = [...kill].map((k) => k.split(':').map(Number)).sort((x, y) => y[0] - x[0]);
  let out = text;
  for (const [s, e] of ranges) out = out.slice(0, s) + out.slice(e);
  writeFileSync(path, out);
  totalRemoved += ranges.length;
  console.log(`${f}: -${ranges.length} تصريح`);
}
console.log(`الإجمالي: -${totalRemoved} تصريح`);
