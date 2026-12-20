#!/usr/bin/env node
// عقد الـJS↔CSS: بيستخرج كل كلاس بيتكتب في الكود/الـHTML وكل كلاس معرّف في الـCSS،
// ويطلّع 3 قوايم: (أ) كلاس في CSS ومالوش منتج، (ب) كلاس في الكود ومالوش CSS، (ج) كلاسات حالة.
// بيفشل لو ظهر في (ب) كلاس جديد مش في الـallowlist — يعني حد غيّر اسم في JS من غير CSS.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CSS_DIR = join(ROOT, 'public/assets/css');
const CFG = JSON.parse(readFileSync(join(ROOT, 'tools/css-contract.json'), 'utf8'));

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const _uniq = (a) => [...new Set(a)];

// ---------- 1) كلاسات الـCSS ----------
const cssClasses = new Map();
function collectCss(txt, label) {
  const selectors = [...stripComments(txt).matchAll(/([^{};]+)\{([^{}]*)\}/g)]
    .filter((m) => !m[1].trim().startsWith('@') && m[2].includes(':'))
    .map((m) => m[1]);
  for (const sel of selectors) {
    for (const m of sel.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
      const c = m[1];
      if (!cssClasses.has(c)) cssClasses.set(c, new Set());
      cssClasses.get(c).add(label);
    }
  }
}
for (const f of readdirSync(CSS_DIR).filter((n) => n.endsWith('.css') && n !== 'style.css').sort()) {
  collectCss(readFileSync(join(CSS_DIR, f), 'utf8'), f);
}
// الـCSS اللي متولّد جوه الـworker/الـsw/الأوفلاين — بناخد منه بلوكات الستايل بس،
// مش الكود كله (وإلا أسماء JS زي forEach/length تتقرا كأنها كلاسات).
function cssRegions(text) {
  const out = [];
  for (const m of text.matchAll(/<style>([\s\S]*?)<\/style>/g)) out.push(m[1]);
  const i = text.indexOf('function loginCss');
  if (i >= 0) {
    const slice = text.slice(i, text.indexOf('\nfunction ', i + 10) + 1 || undefined);
    for (const m of slice.matchAll(/`([^`]*)`/g)) out.push(m[1]);
  }
  return out.join('\n');
}
for (const p of ['public/_worker.js', 'public/sw.js', 'public/offline.html']) {
  const abs = join(ROOT, p);
  if (existsSync(abs)) collectCss(cssRegions(readFileSync(abs, 'utf8')), p);
}

// ---------- 2) منتِجات الكلاسات في الكود ----------
const literal = new Map();   // class -> Set(files)
const dynamic = new Map();   // prefix -> Set(files)  (regex: ^prefix[\w-]*$)
// كلاس بينتهي بـ- ده بادئة ديناميكية (hl--c + رقم)، مش كلاس كامل
const addLit = (c, f) => { if (c.endsWith('-')) { addDyn(c, f); return; } if (!literal.has(c)) literal.set(c, new Set()); literal.get(c).add(f); };
const addDyn = (p, f) => { if (p.length < 2) return; if (!dynamic.has(p)) dynamic.set(p, new Set()); dynamic.get(p).add(f); };

const VALID = /^-?[a-zA-Z][\w-]*$/;
function addToken(raw, file, tailConcat = false) {
  const toks = raw.split(/\s+/).filter(Boolean);
  if (tailConcat && toks.length) {                     // 'hl hl--c' + i : آخر توكن بادئة
    const last = toks.pop();
    if (VALID.test(last)) addDyn(last, file);
  }
  for (const tok of toks) {
    if (!tok) continue;
    const dynAt = tok.search(/\$\{|'/);          // أول قالب/اقتباس جوه التوكن
    if (dynAt === 0) continue;                       // يبدأ بمتغير: مش كلاس معروف
    if (dynAt > 0) {                                 // بادئة ثابتة + متغيّر
      const prefix = tok.slice(0, dynAt);
      if (VALID.test(prefix)) addDyn(prefix, file);
      continue;
    }
    if (VALID.test(tok)) addLit(tok, file);
  }
}

function scan(file, text) {
  const f = relative(ROOT, file);
  // class="..." / className = '...' / classList.add('a b')
  for (const m of text.matchAll(/\bclass(?:Name)?\s*=\s*["'`]([^"'`]*)["'`](\s*\+)?/g)) addToken(m[1], f, Boolean(m[2]));
  for (const m of text.matchAll(/classList\.(?:add|remove|toggle|contains)\(([^)]*)\)/g)) {
    const arg = m[1];
    const quoted = [...arg.matchAll(/["'`]([^"'`]*)["'`]/g)].map((x) => x[1]);
    if (!quoted.length) continue;                    // متغيّر خالص: مش كلاس معروف
    const isConcat = /\+/.test(arg);
    for (const q of quoted) {
      if (isConcat) { const pre = q.split(/\s+/)[0]; if (VALID.test(pre)) addDyn(pre, f); }
      else addToken(q, f);
    }
  }
  for (const m of text.matchAll(/setAttribute\(\s*["']class["']\s*,\s*([^)]*)\)/g)) {
    const quoted = [...m[1].matchAll(/["'`]([^"'`]*)["'`]/g)].map((x) => x[1]);
    for (const q of quoted) addToken(q, f);
  }
  // querySelector/closest/matches('.a .b')
  for (const m of text.matchAll(/(?:querySelector(?:All)?|closest|matches)\(\s*["'`]([^"'`]*)["'`](\s*\+)?/g)) {
    const all = [...m[1].matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((x) => x[1]);
    const lastSel = all.pop();
    for (const c of all) addLit(c, f);
    if (lastSel) { if (m[2]) addDyn(lastSel, f); else addLit(lastSel, f); }
  }
}

const SOURCES = [];
const pushDir = (dir, filter) => {
  if (!existsSync(dir)) return;
  for (const n of readdirSync(dir)) if (filter(n)) SOURCES.push(join(dir, n));
};
pushDir(join(ROOT, 'src'), (n) => n.endsWith('.mjs') || n.endsWith('.js'));
pushDir(join(ROOT, 'public/assets/js'), (n) => n.endsWith('.js'));
for (const p of ['public/sw.js', 'public/_worker.js', 'public/offline.html']) {
  if (existsSync(join(ROOT, p))) SOURCES.push(join(ROOT, p));
}
const distDir = join(ROOT, 'dist');
if (existsSync(distDir)) pushDir(distDir, (n) => n.endsWith('.html'));
for (const file of SOURCES) scan(file, readFileSync(file, 'utf8'));

const IGNORE = new Set(['current', 'none', 'inherit', 'initial', 'unset']);
// طبقة أمان: الكلاس بيتحسب حي لو اسمه موجود كنص في أي مصدر (JS/قالب/worker/sw/HTML)،
// حتى لو اتبني كوسيط دالة (`make('div','citem__body')`) أو جوه ternary في قالب نصي.
const corpus = SOURCES.map((f) => readFileSync(f, 'utf8')).join('\n');
const escRe = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const produced = (c) => {
  if (literal.has(c)) return true;
  for (const p of dynamic.keys()) if (c.startsWith(p) && c.length > p.length) return true;
  if (new RegExp(`(^|[^\\w-])${escRe(c)}($|[^\\w-])`).test(corpus)) return true;
  // اسم مركّب في الكود: 'sheet__' + part — البادئة (لحد __ أو --) موجودة كبداية نص
  const stems = [];
  for (const sep of ['__', '--']) {
    const i = c.indexOf(sep);
    if (i > 0) stems.push(c.slice(0, i + 2));
  }
  return stems.some((st) => corpus.includes(`'${st}`) || corpus.includes(`"${st}`) || corpus.includes('`' + st));
};

// ---------- 3) القوايم ----------
const stateClasses = new Set(CFG.state_classes || []);
const allowUnstyled = new Set(CFG.allowlist_unstyled || []);

const dead = [...cssClasses.keys()].filter((c) => !produced(c) && !stateClasses.has(c) && !IGNORE.has(c)).sort();
const unstyled = [...literal.keys()].filter((c) => !cssClasses.has(c) && !allowUnstyled.has(c) && !IGNORE.has(c) && !dynamic.has(c)).sort();
const newUnstyled = unstyled.filter((c) => !allowUnstyled.has(c));

const out = {
  generated_for: 'tools/css-contract.mjs',
  counts: { css_classes: cssClasses.size, literal: literal.size, dynamic: dynamic.size, dead, unstyled },
  dead_candidates: dead.map((c) => ({ class: c, files: [...cssClasses.get(c)] })),
  unstyled_in_code: unstyled.map((c) => ({ class: c, files: [...literal.get(c)] })),
  allowlisted_unstyled: [...allowUnstyled].sort(),
  state_classes: [...stateClasses].sort(),
  dynamic_patterns: [...dynamic.keys()].sort(),
};
mkdirSync(join(ROOT, 'reports'), { recursive: true });
writeFileSync(join(ROOT, 'reports/css-contract.json'), JSON.stringify(out, null, 2) + '\n');

console.log(`CSS classes: ${cssClasses.size} | producers: ${literal.size} literal + ${dynamic.size} dynamic`);
console.log(`(أ) مرشّحين ميتين (في CSS ومالهمش منتج): ${dead.length}`);
console.log(`(ب) في الكود ومالهمش CSS: ${unstyled.length}${newUnstyled.length ? ' — جديدة: ' + newUnstyled.join(', ') : ''}`);
console.log(`(ج) كلاسات حالة: ${stateClasses.size}`);
if (newUnstyled.length) {
  console.error('\nفشل: كلاسات جديدة في الكود من غير قاعدة CSS. ضيفها لـallowlist_unstyled في tools/css-contract.json لو مقصودة.');
  process.exit(1);
}
