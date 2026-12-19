#!/usr/bin/env node
// بوابة سلامة CSS: توازن الأقواس + إن بلوكات الثيمات مش متخبية جوه @media.
//
// ليه: 20 ديسمبر — دمج بلوكَي prefers-reduced-motion ساب @media مفتوح، فبلوكات
// white/warm/sepia بقت جواه ومش بتتطبق، والموقع كله رجع «خشبي» ومحدش شافها.
// التشغيل: node tools/publish/css-sanity.mjs [مجلد dist]

import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2] || 'dist';
const dir = path.join(root, 'assets', 'css');
const THEMES = ['white', 'warm', 'sepia', 'dark'];

// بنشيل التعليقات والنصوص المنقّطة عشان عدّ الأقواس يبقى صح
function strip(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'(?:[^'\\]|\\.)*'/g, "''");
}

const problems = [];
const tokens = {};
if (!fs.existsSync(dir)) {
  console.log('مفيش مجلد CSS في dist');
  process.exit(0);
}
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith('.css')) continue;
  const raw = fs.readFileSync(path.join(dir, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const text = strip(raw);
  let depth = 0;
  let themeDepth = {};
  let open = 0;
  let close = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '{') { open += 1; depth += 1; } else if (ch === '}') { close += 1; depth -= 1; if (depth < 0) problems.push(`${name}: قوس إغلاق زيادة`); }
    else if (ch === '[') {
      for (const theme of THEMES) {
        const needle = `data-theme="${theme}"`;
        if (raw.startsWith(needle, i + 1) && !(theme in themeDepth)) themeDepth[theme] = depth;
      }
    }
  }
  if (open !== close) problems.push(`${name}: أقواس مش متوازنة (${open} فتح · ${close} قفل)`);
  for (const [theme, d] of Object.entries(themeDepth)) {
    if (d > 0) problems.push(`${name}: بلوك الثيم «${theme}» متخبي جوه ${d} مستوى @media — مش هيتطبق`);
  }
  const paper = {};
  for (const theme of THEMES) {
    const re = new RegExp(`\\[data-theme="${theme}"\\][^{]*\\{([\\s\\S]*?)\\}`);
    const m = re.exec(raw);
    const v = m && /--paper:\s*([^;]+);/.exec(m[1]);
    if (v) paper[theme] = v[1].trim();
  }
  if (Object.keys(paper).length) tokens[name] = paper;
}
for (const [file, paper] of Object.entries(tokens)) {
  const values = Object.values(paper);
  if (values.length > 1 && new Set(values).size === 1) problems.push(`${file}: كل الثيمات بتطلع نفس --paper (${values[0]}) — الثيم مش شغال`);
}
if (problems.length) {
  console.log(`✗ ${problems.slice(0, 6).join(' · ')}`);
  process.exit(1);
}
const themeCount = Object.values(tokens).reduce((n, p) => n + Object.keys(p).length, 0);
console.log(`✓ الأقواس متوازنة و${themeCount} بلوك ثيم في مكانه الصح`);
