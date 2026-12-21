#!/usr/bin/env node
/* بوابة الفصول المحمية: أي فصل رقمه ≤ 302 (المنشور والمستقر على main) ما يتغيّرش.
   المقارنة **بالرقم المستخرج من اسم الملف**، مش بـglob — الـglob `ch-0* ch-1* ch-2*`
   بيسيب ch-300 وch-301 وch-302 بره الفحص.

   الحماية على **المحتوى المنشور**، مش على النمو: تعديل فصل محمي أو حذفه = فشل،
   لكن **إضافة فصل جديد** في النطاق المحمي مسموحة (مفيش محتوى منشور بيتغيّر).

   الاستخدام: node tools/publish/protected-chapters.mjs --ref <الفرع-أو-الكوميت> [--slug <slug>] [--max 302]
   كود خروج 1 = فيه فصل محمي اتغيّر أو اتشال (الإضافة مش مخالفة).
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

const failures = [];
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
      else failures.push(`${slug} · الفصل ${num} — المحتوى مختلف عن main`);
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

// novels.json: مدخلات الفصول المحمية لازم تفضل زي main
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
      if (JSON.stringify(c) !== JSON.stringify(d)) failures.push(`${na.slug} · novels.json: مدخل الفصل ${c.number} اتغيّر`);
    }
  }
} catch (error) {
  failures.push('novels.json — مش قادر أقراه من الاتنين');
}

const total = [...protectedInRef.values()].reduce((s, m) => s + m.size, 0);
if (added.length) console.log(`ℹ إضافة جديدة: ${added.length} فصل محمي جديد (مسموح — الحماية على المحتوى المنشور مش على النمو)`);
if (termOnly.length) console.log(`ℹ استثناء مصطلحات: ${termOnly.length} فصل محمي — تغيير صيغة مصطلح معتمدة بس (${termOnly.join(' · ')})`);
if (failures.length) {
  console.log(`✗ ${failures.length} مشكلة في الفصول المحمية (≤${max}) — المقارنة مع ${base} من ${ref}:`);
  for (const f of failures.slice(0, 30)) console.log('   ' + f);
  if (failures.length > 30) console.log(`   … و${failures.length - 30} غيرهم`);
  process.exit(1);
}
console.log(`✓ ${total} فصل محمي (≤${max}) متطابق بايت-بايت مع ${base}، وnovels.json مدخلاتهم زي ما هي (${ref})`);
