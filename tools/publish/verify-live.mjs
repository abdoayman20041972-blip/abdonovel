#!/usr/bin/env node
// مقارنة اللايف بالريبو: «الموقع المنشور هو نفس الكوميت اللي في إيدينا؟»
//
// ليه: اللايف سبق الريبو بكوميتين لفترة في 16 ديسمبر، ومحدش لاحظ. الصفحة بتحمل
// `data-commit` (بصمة الكوميت وقت البناء) و`data-stamp` (بصمة الأصول)، فالفحص ده
// بيقارنهم بالكوميت المحلي — من الرد نفسه، مش من exit code.
// الاستخدام:
//   node tools/publish/verify-live.mjs                     # بيقارن بـHEAD المحلي
//   node tools/publish/verify-live.mjs --expect-commit abc123def
//   node tools/publish/verify-live.mjs --base http://localhost:4301 --no-login   # تجربة محلية
// الخروج: 0 = اللايف مطابق، 1 = فيه فرق، 2 = مقدرناش نتحقق.

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const DEFAULT_BASE = 'https://abdonovel.pages.dev';
const DEFAULT_PASSWORD_FILE = '/home/sandbox/.vault/salma-site-salma-7dt-pages-dev-4f0cec/password';
const DEFAULT_PATHS = ['/', '/novel/deep-sea-embers/500/'];

function argOf(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const hasFlag = (name) => process.argv.includes('--' + name);

const base = argOf('base', DEFAULT_BASE).replace(/\/+$/, '');
const passwordFile = argOf('password-file', DEFAULT_PASSWORD_FILE);
const noLogin = hasFlag('no-login');
const paths = argOf('paths', '') ? argOf('paths', '').split(',').map((p) => p.trim()).filter(Boolean) : DEFAULT_PATHS;

function localCommit() {
  try {
    const sha = execFileSync('git', ['rev-parse', '--short=9', 'HEAD'], { encoding: 'utf8' }).trim();
    const dirty = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim();
    return { sha, dirty: Boolean(dirty) };
  } catch (error) {
    return { sha: '', dirty: false };
  }
}

function localStamp() {
  try {
    const html = fs.readFileSync('dist/index.html', 'utf8');
    const match = html.match(/data-stamp="([^"]+)"/);
    return match ? match[1] : '';
  } catch (error) {
    return '';
  }
}

async function login() {
  let password = '';
  try {
    password = fs.readFileSync(passwordFile, 'utf8').trim();
  } catch (error) {
    return { error: `مش لاقيين ملف كلمة السر (${passwordFile})` };
  }
  const response = await fetch(`${base}/login`, {
    method: 'POST',
    // الموقع بيرفض أي POST مش جاي من صفحة من الموقع نفسه (isSameOriginWrite)،
    // فالسكربت بيبعت نفس الإشارات اللي المتصفح بيبعتها مع فورم الدخول.
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'sec-fetch-site': 'same-origin',
      origin: base,
    },
    body: 'password=' + encodeURIComponent(password),
    redirect: 'manual',
  });
  if (response.status !== 302) return { error: `الدخول رد ${response.status} بدل 302` };
  const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [response.headers.get('set-cookie') || ''];
  const session = cookies.map((c) => String(c).split(';')[0]).filter((c) => c.startsWith('__Host-'));
  if (!session.length) return { error: 'الدخول نجح بس مفيش كوكي جلسة في الرد' };
  return { cookie: session.join('; ') };
}

async function readPage(pathname, cookie) {
  const response = await fetch(base + pathname, { headers: cookie ? { cookie } : {}, redirect: 'manual' });
  if (response.status !== 200) return { path: pathname, status: response.status };
  const html = await response.text();
  const commit = (html.match(/data-commit="([^"]*)"/) || [])[1] || '';
  const stamp = (html.match(/data-stamp="([^"]*)"/) || [])[1] || '';
  return { path: pathname, status: 200, commit, stamp };
}

const expected = { commit: argOf('expect-commit', ''), stamp: argOf('expect-stamp', '') };
if (!expected.commit) {
  const local = localCommit();
  expected.commit = local.sha;
  expected.dirty = local.dirty;
}
if (!expected.stamp) expected.stamp = localStamp();

let cookie = '';
if (!noLogin) {
  const auth = await login();
  if (auth.error) {
    console.log('✗ مقدرناش ندخل الموقع: ' + auth.error);
    process.exit(2);
  }
  cookie = auth.cookie;
}

const rows = [];
for (const pathname of paths) {
  try {
    rows.push(await readPage(pathname, cookie));
  } catch (error) {
    rows.push({ path: pathname, status: 0, error: error.message });
  }
}

const bad = rows.filter((row) => row.status !== 200);
if (bad.length) {
  console.log('✗ صفحات مش راجعة 200:');
  for (const row of bad) console.log(`   ${row.path} → ${row.status || row.error}`);
  process.exit(2);
}

const liveCommit = rows[0].commit;
const liveStamp = rows[0].stamp;
console.log(`الموقع          : ${base}`);
console.log(`المتوقع (محلي)  : كوميت ${expected.commit || '؟'} · بصمة ${expected.stamp || '؟'}`);
console.log(`اللايف          : كوميت ${liveCommit || 'مفيش data-commit'} · بصمة ${liveStamp || '؟'}`);
for (const row of rows.slice(1)) {
  console.log(`   ${row.path} → كوميت ${row.commit || '؟'} · بصمة ${row.stamp || '؟'}`);
}

if (!liveCommit) {
  console.log('✗ الصفحة مفيهاش data-commit — النسخة المنشورة أقدم من الإصلاح ده، أو الـCDN لسه بيخدم نسخة قديمة');
  process.exit(1);
}
const baseLive = liveCommit.replace(/-dirty$/, '');
const baseExpected = String(expected.commit || '').replace(/-dirty$/, '');
if (baseLive !== baseExpected) {
  console.log(`✗ اللايف مش على نفس الكوميت (فرق ${baseLive} ≠ ${baseExpected})`);
  if (expected.dirty) console.log('   ملاحظة: شغلك عليه تعديلات مش مدفوعة — النسخة المنشورة مش هتطابق نسخة dirty أبدًا');
  process.exit(1);
}
if (expected.stamp && liveStamp && liveStamp !== expected.stamp) {
  console.log(`✗ الكوميت نفسه بس بصمة الأصول مختلفة (${liveStamp} ≠ ${expected.stamp}) — يعني الـdist اللي اترفع مش مبني من نفس الملفات`);
  process.exit(1);
}
console.log('✓ اللايف مطابق للريبو (كوميت + بصمة أصول)');
process.exit(0);
