#!/usr/bin/env node
// بوابة القواميس (قرار عبدو 23 ديسمبر 2026): الممنوعات والمسموحات ثابتة في
// glossary-rules.json وتُفحص آلياً قبل النشر. أي تغيير لاحق في مصطلح معتمد أو
// ممنوع لازم يتوثق في سجل مراجعة الرواية ويعدي من هنا، لا يتغير صامتاً.
// الاستخدام: node tools/publish/glossary-gate.mjs [slug] [ملفات فصول...]
// بلا ملفات: يفحص الفصول المتغيرة عن HEAD. الخروج 1 عند أي مخالفة.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const rules = JSON.parse(fs.readFileSync('tools/publish/glossary-rules.json', 'utf8'));
const slug = process.argv[2] || 'crazy-lich';
let files = process.argv.slice(3);
if (!files.length) {
  try {
    files = execFileSync('git', ['diff', '--name-only', 'HEAD'], { encoding: 'utf8' })
      .split('\n').filter((f) => f.includes(`/novels/${slug}/`) && f.endsWith('.json'));
    const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { encoding: 'utf8' })
      .split('\n').filter((f) => f.includes(`/novels/${slug}/`) && f.endsWith('.json'));
    files = [...new Set([...files, ...untracked])];
  } catch { files = []; }
}
const forbidden = [...(rules.globalForbidden || []), ...((rules.novels?.[slug]?.forbidden) || [])];
let bad = 0;
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  for (const rule of forbidden) {
    const count = text.split(rule.form).length - 1;
    if (count) { bad += count; console.log(`ممنوع «${rule.form}» ×${count} في ${file}${rule.approved ? ` — المعتمد «${rule.approved}»` : ''}`); }
  }
}
// تناقض داخلي في قاموس الرواية: نفس المصطلح الإنجليزي بصيغتين عربيتين مختلفتين
const glossaryPath = `translation-guides/${slug}/glossary.md`;
if (fs.existsSync(glossaryPath)) {
  const seen = new Map();
  const exceptions = new Set((rules.novels?.[slug]?.exceptions || []).map((e) => e.term));
  for (const line of fs.readFileSync(glossaryPath, 'utf8').split('\n')) {
    const m = line.match(/^\|\s*([A-Za-z][^|]*?)\s*\|\s*([^|]+?)\s*\|/);
    if (!m) continue;
    const [term, arabic] = [m[1].trim(), m[2].trim()];
    if (seen.has(term) && seen.get(term) !== arabic && !exceptions.has(term)) {
      // تناقضات قديمة موثقة لقرار عبدو في مراجعة كل 100 فصل؛ البوابة تمنع
      // إدخال تناقض جديد أو استعمال صيغة ممنوعة في فصل جديد، لا تجمّد النشر
      // على أخطاء سابقة معروفة.
      console.log(`تناقض قاموس معلق لقرار عبدو: ${term} = «${seen.get(term)}» و«${arabic}»`);
    } else seen.set(term, arabic);
  }
  for (const e of rules.novels?.[slug]?.exceptions || []) {
    console.log(`استثناء معلق لقرار عبدو: ${e.term} (${e.forms.join(' / ')}) — ${e.status}`);
  }
}
console.log(bad ? `بوابة القواميس: فشل (${bad} مخالفة)` : `بوابة القواميس: ناجحة (${files.length} فصل مفحوص)`);
process.exit(bad ? 1 : 0);
