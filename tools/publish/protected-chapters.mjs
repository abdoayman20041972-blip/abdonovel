#!/usr/bin/env node
/* بوابة الفصول المحمية: أي فصل رقمه ≤ 302 (المنشور والمستقر على main) ما يتغيّرش.
   المقارنة **بالرقم المستخرج من اسم الملف**، مش بـglob — الـglob `ch-0* ch-1* ch-2*`
   بيسيب ch-300 وch-301 وch-302 بره الفحص.

   الحماية على **المحتوى المنشور**، مش على النمو: تعديل فصل محمي أو حذفه = فشل،
   لكن **إضافة فصل جديد** في النطاق المحمي مسموحة (مفيش محتوى منشور بيتغيّر).

   التعديل بيعدّي في تلات حالات: استبدال صيغة مصطلح معتمدة (TERM_SUBS)،
   أو **تصحيح من مراجعة موثّقة** — مدخل في review-log.md لنفس الفصل بتاريخ النهاردة
   + كوميت بيسمّي المراجعة، أو **تعديل `publishedAt` بس** في مدخل الفصل جوه novels.json.

   استثناء `publishedAt`: ده بيانات فهرس (ترتيب ظهور الفصل في /updates/)، مش محتوى منشور.
   الفصول اللي اتضافت بـ publishedAt=0 كانت بتقع آخر القائمة وتغيب عن /updates/،
   وإصلاحها لازم يمس مدخلات فصول محمية كمان. أي مفتاح تاني في المدخل بيتغيّر = فشل زي الأول.

   الحذف ممنوع في كل الحالات.

   الاستخدام: node tools/publish/protected-chapters.mjs --ref <الفرع-أو-الكوميت> [--slug <slug>] [--max 302]
   كود خروج 1 = فيه فصل محمي اتغيّر أو اتشال من غير مبرر (الإضافة مش مخالفة).
*/
import { execFileSync } from 'node:child_process';

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const ref = arg('ref');
const max = Number(arg('max', '302'));
const onlySlug = arg('slug', '');
if (!ref) { console.error('✗ لازم --ref <الفرع أو الكوميت>'); process.exit(2); }

function git(args) { return execFileSync('git', args, { encoding: 'utf8' }); }

const base = 'origin/main';
const files = git(['ls-tree', '-r', '--name-only', ref, '--', 'data/novels']).split('\n').filter(Boolean);
const protectedInRef = new Map(); // slug -> Map(num -> path)
for (const f of files) {
  const m = /^data\/novels\/([^/]+)\/ch-(\d+)\.json$/.exec(f);
  if (!m) continue;
  const num = Number(m[2]);
  if (num > max) continue;
  if (onlySlug && m[1] !== onlySlug) continue;
  if (!protectedInRef.has(m[1])) protectedInRef.set(m[1], new Map());
  protectedInRef.get(m[1]).set(num, f);
}

// استبدالات مصطلحات معتمدة (قرار عبده 21 ديسمبر): صيغة مصطلح ← صيغة معتمدة.
// ممنوع إضافة أي تعديل تاني هنا — الاستثناء للمصطلحات بس.
const TERM_SUBS = [
  ['الالفن الخالد', 'الفن الخالد'],
  ['الكمال الأكبر', 'الكمال الأعظم'],
  ['سلاسل السبج', 'سلاسل الأوبسيديان'],
  ['الطاقة الأسترالية', 'طاقة الإستر'],
  ['العروق الأسترالية', 'عروق الإستر'],
  ['الأستراليتان', 'الإستريتان'],
  ['الأسترالية', 'الإسترية'],
  ['الأسترالي', 'الإستري'],
  ['طاقة الأسترا', 'طاقة الإستر'],
  ['أزيزت', 'أزّت'],
  ['مسافة كبيرة', 'مسافة معتبرة'],
  ['يقوى سريعًا', 'يصبح أقوى سريعًا'],
];
const termOnly = [];
const added = [];
const reviewed = [];

// تصحيح من مراجعة موثّقة (قرار صاحب الموقع 21 ديسمبر):
// التعديل على فصل محمي يعدّي لو (١) في مدخل في review-log.md للفصل بتاريخ النهاردة،
// و(٢) الكوميت اللي عدّل الفصل بيسمّي المراجعة. الحذف ممنوع دايمًا.
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

function cairoToday() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date());
  const pick = (type) => Number(parts.find((p) => p.type === type).value);
  return { day: pick('day'), month: pick('month'), year: pick('year') };
}

function reviewLogSections(slug) {
  let text = '';
  try { text = git(['show', `${ref}:translation-guides/${slug}/review-log.md`]); } catch (e) { return []; }
  const sections = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (/^##\s/.test(line)) { cur = { heading: line, body: [] }; sections.push(cur); }
    else if (cur) cur.body.push(line);
  }
  return sections;
}

function sectionChapters(section) {
  const text = section.heading + '\n' + section.body.join('\n');
  const nums = new Set();
  for (const m of text.matchAll(/(\d{1,4})\s*[-–—]\s*(\d{1,4})/g)) {
    const from = Number(m[1]);
    const to = Number(m[2]);
    if (to >= from && to - from <= 400) for (let i = from; i <= to; i += 1) nums.add(i);
  }
  for (const m of text.matchAll(/الفصل(?:ين)?\s+(\d{1,4})/g)) nums.add(Number(m[1]));
  for (const m of text.matchAll(/(?<![\d:])(\d{1,4})(?=\s*[·،,])/g)) nums.add(Number(m[1]));
  return nums;
}

function hasTodayReview(slug, num) {
  const today = cairoToday();
  const monthName = AR_MONTHS[today.month - 1];
  const stamp = new RegExp(`(^|[^\\d])${today.day}\\s+${monthName}\\s+${today.year}([^\\d]|$)`);
  for (const section of reviewLogSections(slug)) {
    const dateText = section.heading + '\n' + section.body.slice(0, 3).join('\n');
    if (!stamp.test(dateText)) continue;
    if (sectionChapters(section).has(num)) return true;
  }
  return false;
}

function commitNamesReview(path) {
  let log = '';
  try { log = git(['log', '--format=%s%n%b', `${base}..${ref}`, '--', path]); } catch (e) { return false; }
  return /مراجع/.test(log);
}

const failures = [];
const publishedAtOnly = [];
for (const [slug, map] of protectedInRef) {
  for (const [num, path] of [...map].sort((a, b) => a[0] - b[0])) {
    let baseBlob = '';
    try { baseBlob = git(['rev-parse', `${base}:${path}`]).trim(); } catch (e) { baseBlob = ''; }
    // فصل جديد في النطاق المحمي: مفيش محتوى منشور بيتغيّر، فالإضافة مسموحة.
    if (!baseBlob) { added.push(`${slug} · الفصل ${num}`); continue; }
    const refBlob = git(['rev-parse', `${ref}:${path}`]).trim();
    if (refBlob !== baseBlob) {
      // استثناء واحد بس (قرار عبده 21 ديسمبر): استبدال صيغة مصطلح معتمدة.
      // المحتوى بيقارن بعد تطبيق الاستبدالات المعتمدة على نسخة main؛ أي فرق تاني = فشل.
      let allowed = false;
      try {
        const a = git(['show', `${base}:${path}`]);
        const b = git(['show', `${ref}:${path}`]);
        let norm = a;
        for (const [from, to] of TERM_SUBS) norm = norm.split(from).join(to);
        allowed = norm === b;
      } catch (e) { allowed = false; }
      if (allowed) termOnly.push(`${slug} · الفصل ${num}`);
      else if (commitNamesReview(path) && hasTodayReview(slug, num)) {
        reviewed.push(`${slug} · الفصل ${num}`);
      } else failures.push(`${slug} · الفصل ${num} — المحتوى مختلف عن main`);
    }
  }
  // فصول محمية على main ومش موجودة في الفرع = اتحذفت
  const baseFiles = git(['ls-tree', '-r', '--name-only', base, '--', `data/novels/${slug}`]).split('\n').filter(Boolean);
  for (const f of baseFiles) {
    const m = /\/ch-(\d+)\.json$/.exec(f);
    if (!m || Number(m[1]) > max) continue;
    if (!map.has(Number(m[1]))) failures.push(`${slug} · الفصل ${m[1]} — اتحذف من الفرع`);
  }
}

// novels.json: مدخلات الفصول المحمية لازم تفضل زي main (ما عدا publishedAt)
try {
  const a = JSON.parse(git(['show', `${base}:data/novels.json`]));
  const b = JSON.parse(git(['show', `${ref}:data/novels.json`]));
  for (const na of a.novels) {
    const nb = b.novels.find((n) => n.slug === na.slug);
    if (!nb) { failures.push(`${na.slug} — الرواية نفسها مش موجودة في الفرع`); continue; }
    const protA = (na.chapters || []).filter((c) => c.number <= max);
    const mapB = new Map((nb.chapters || []).filter((c) => c.number <= max).map((c) => [c.number, c]));
    for (const c of protA) {
      const d = mapB.get(c.number);
      if (!d) { failures.push(`${na.slug} · novels.json: الفصل ${c.number} اتحذف`); continue; }
      if (JSON.stringify(c) === JSON.stringify(d)) continue;
      // استثناء publishedAt: بيانات فهرس مش محتوى — باقي المدخل لازم يطابق بالحرف
      const { publishedAt: _a, ...restA } = c;
      const { publishedAt: _b, ...restB } = d;
      if (JSON.stringify(restA) === JSON.stringify(restB)) {
        publishedAtOnly.push(`${na.slug} · ${c.number}`);
        continue;
      }
      failures.push(`${na.slug} · novels.json: مدخل الفصل ${c.number} اتغيّر`);
    }
  }
} catch (error) {
  failures.push('novels.json — مش قادر أقراه من الاتنين');
}

const total = [...protectedInRef.values()].reduce((s, m) => s + m.size, 0);
if (added.length) console.log(`ℹ إضافة جديدة: ${added.length} فصل محمي جديد (مسموح — الحماية على المحتوى المنشور مش على النمو)`);
if (reviewed.length) console.log(`ℹ تصحيح من مراجعة موثّقة: ${reviewed.length} فصل محمي (مدخل في review-log بتاريخ النهاردة + الكوميت بيسمّي المراجعة) — ${reviewed.join(' · ')}`);
if (publishedAtOnly.length) console.log(`ℹ publishedAt بس: ${publishedAtOnly.length} مدخل فصل محمي اتغيّر فيه تاريخ النشر (مسموح — بيانات فهرس مش محتوى) — ${publishedAtOnly.join(' · ')}`);
if (termOnly.length) console.log(`ℹ استثناء مصطلحات: ${termOnly.length} فصل محمي — تغيير صيغة مصطلح معتمدة بس (${termOnly.join(' · ')})`);
if (failures.length) {
  console.log(`✗ ${failures.length} مشكلة في الفصول المحمية (≤${max}) — المقارنة مع ${base} من ${ref}:`);
  for (const f of failures.slice(0, 30)) console.log('   ' + f);
  if (failures.length > 30) console.log(`   … و${failures.length - 30} غيرهم`);
  process.exit(1);
}
console.log(`✓ ${total} فصل محمي (≤${max}) متطابق بايت-بايت مع ${base}، وnovels.json مدخلاتهم زي ما هي (${ref})`);
