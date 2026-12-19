#!/usr/bin/env node
// حاجز بيمنع رجوع الفوضى: بيقيس حجم/عدد قواعد/محددات مكرّرة/!important/@media/ترتيب التحميل
// وبيفشل لو أي رقم زاد عن السقف المخزّن في tools/css-budget.json (السقف بينزل مع كل تنظيف).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CSS_DIR = join(ROOT, 'public/assets/css');
const BUDGET = join(ROOT, 'tools/css-budget.json');
const UPDATE = process.argv.includes('--update');

const budget = JSON.parse(readFileSync(BUDGET, 'utf8'));
const files = readdirSync(CSS_DIR).filter((n) => n.endsWith('.css')).sort();

// ترتيب التحميل من المصدر الوحيد
const cssFilesSrc = readFileSync(join(ROOT, 'src/css-files.mjs'), 'utf8');
const order = [...new Set([...cssFilesSrc.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]).filter((n) => files.includes(n + '.css')))];

let bytes = 0, rules = 0, important = 0, media = 0;
const selectorCount = new Map();
for (const f of files) {
  const raw = readFileSync(join(CSS_DIR, f), 'utf8');
  bytes += Buffer.byteLength(raw);
  const txt = raw.replace(/\/\*[\s\S]*?\*\//g, '');
  important += (txt.match(/!\s*important/g) || []).length;
  media += (txt.match(/@media/g) || []).length;
  for (const m of txt.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    if (m[1].trim().startsWith('@')) continue;
    if (!m[2].includes(':')) continue;
    rules++;
    for (const sel of m[1].split(',')) {
      const k = sel.trim().replace(/\s+/g, ' ');
      if (!k) continue;
      selectorCount.set(k, (selectorCount.get(k) || 0) + 1);
    }
  }
}
const duplicates = [...selectorCount.values()].filter((n) => n > 1).length;

const measured = { bytes, rules, duplicate_selectors: duplicates, important, media_queries: media, files: files.length };

// ---------- قواعد ثابتة ----------
const violations = [];
const templates = readFileSync(join(ROOT, 'src/templates.mjs'), 'utf8');
if (/<style[\s>]/.test(templates)) violations.push('src/templates.mjs فيه <style> inline — ممنوع، الستايل كله في ملفات.');
for (const f of files) {
  if (f === 'style.css') continue; // ملف توافق للصفحات المتكاشة، مش جزء من التحميل الجديد
  if (!order.includes(f.replace(/\.css$/, ''))) violations.push(`${f} مش مسجّل في src/css-files.mjs`);
}
if (!order.length) violations.push('src/css-files.mjs مفيهوش أي ملف ستايل معروف');

// ---------- المقارنة بالسقف ----------
const over = [];
for (const [k, v] of Object.entries(measured)) {
  const limit = budget.limits[k];
  if (typeof limit !== 'number') { over.push(`${k}: مفيش سقف مخزّن (${v})`); continue; }
  if (v > limit) over.push(`${k}: ${v} > السقف ${limit}`);
}
if (budget.load_order.length && JSON.stringify(budget.load_order) !== JSON.stringify(order)) {
  violations.push(`ترتيب التحميل اتغيّر: ${budget.load_order.join(',')} → ${order.join(',')}`);
}

console.log('القياسات:', JSON.stringify(measured));
if (UPDATE) {
  budget.limits = measured;
  budget.load_order = order;
  writeFileSync(BUDGET, JSON.stringify(budget, null, 2) + '\n');
  console.log('اتحدّث السقف في tools/css-budget.json');
  process.exit(0);
}
for (const v of violations) console.error('مخالفة: ' + v);
for (const o of over) console.error('تجاوز: ' + o);
if (violations.length || over.length) {
  console.error('\nفشل حاجز الـCSS. نزّل الرقم (تنظيف) أو راجع اللي زوّد.');
  process.exit(1);
}
console.log('حاجز الـCSS عدّى.');
