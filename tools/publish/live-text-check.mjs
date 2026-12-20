#!/usr/bin/env node
/* فحص نصي على اللايف بعد أي نشر نصي: بيدوّر على أشكال معطوبة معروفة في
   الصفحة الرئيسية + 20 فصل عيّنة. أي مطابقة = فشل (كود خروج 1).
   الاستخدام: node tools/publish/live-text-check.mjs [origin] */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ORIGIN = process.argv[2] || 'https://abdonovel.pages.dev';
const HASH_ONLY = process.argv.includes('--hash');
const BROKEN = [
  /الال[\u0621-\u064A]/,            // «الال» في أول كلمة
  /[\u0621-\u064A]المستقبليي(?!ن)/,  // «المستقبليي» (المفرد المعطوب؛ الجمع «المستقبليين» سليم)
  /الالفراغ/, /الالملك/, /الالتكرار/,
];

function chapters(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (name === 'chapters' || name === 'index.html') continue;
    const idx = join(p, 'index.html');
    try { statSync(idx); out.push(p.replace(/^dist/, '')); } catch { /* مش صفحة */ }
  }
  return out;
}

const samples = [];
for (const slug of readdirSync('dist/novel')) {
  const dir = join('dist/novel', slug);
  if (!statSync(dir).isDirectory()) continue;
  const pages = chapters(dir).filter((p) => /\/\d+\/$/.test(p + '/') || /\/\d+$/.test(p));
  if (pages.length) samples.push(pages[Math.floor(pages.length / 2)]);
}
const picked = ['/', ...samples.slice(0, 20)];

// --hash: بصمة نص الصفحات (عشان نقارن المحتوى قبل/بعد أي إعادة نشر)
if (HASH_ONLY) {
  const { createHash } = await import('node:crypto');
  const h = createHash('sha1');
  for (const path of picked.slice(0, 5)) {
    try {
      const html = await (await fetch(ORIGIN + path)).text();
      const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      h.update(text);
    } catch (e) { h.update('ERR:' + path); }
  }
  console.log(h.digest('hex').slice(0, 12));
  process.exit(0);
}

let bad = 0;
for (const path of picked) {
  const url = ORIGIN + path;
  let html = '';
  try {
    const res = await fetch(url);
    if (!res.ok) { console.log('✗', url, res.status); bad += 1; continue; }
    html = await res.text();
  } catch (e) { console.log('✗', url, e.message); bad += 1; continue; }
  for (const rx of BROKEN) {
    const m = rx.exec(html);
    if (m) {
      const i = Math.max(0, m.index - 40);
      console.log('✗', url, '→', html.slice(i, m.index + 60).replace(/\s+/g, ' '));
      bad += 1;
      break;
    }
  }
}
console.log(bad ? `✗ ${bad} مشكلة في ${picked.length} صفحة` : `✓ ${picked.length} صفحة نضيفة`);
process.exit(bad ? 1 : 0);
