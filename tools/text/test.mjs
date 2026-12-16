#!/usr/bin/env node
// حارس نصوص الواجهة: يمنع رجوع الفصحى في نصوص الموقع، من غير ما يلمس المحتوى.
//
// ليه: نصوص الواجهة (عناوين، أزرار، رسائل خطأ، فوتر، صفحة دخول) لازم تكون عامية مصرية.
// المحتوى (نصوص الروايات وأوصافها) مالوش علاقة — وده اللي كان بيخلي أي فحص يدوي
// يطلع إيجابيات كاذبة، فمفيش حد بيعمله بانتظام.
// النطاق: src/templates.mjs و public/assets/js/*.js بس. data/ (المحتوى) مبيتقراش خالص.
// التشغيل: node tools/text/test.mjs   (كود خروج 1 لو لقى فصحى)

import fs from 'node:fs';
import path from 'node:path';

// علامات فصحى فقط — مش كلمات مشتركة بين الفصحى والعامية.
// (عشان كده مفيش «الروايات» ولا «الفصول» ولا «التعليقات»: نفس الشكل في الاتنين.)
const MSA = [
  // «يمكن» مش موجودة بالقصد: في العامية المصرية معناها «maybe» (يمكن الرابط قديم)،
  // فوجودها مش دليل فصحى. «يمكنك» بس هي اللي بتدل.
  'لم ', 'لن ', 'سوف ', 'يجب ', 'ينبغي', 'يمكنك', 'الرجاء', 'يرجى', 'من فضلك',
  'تم ', 'تمّ', 'جاري', 'جارٍ', 'هذا ', 'هذه ', 'هؤلاء', 'التي ', 'الذي ', 'الذين',
  'كذلك', 'أيضًا', 'أيضا', 'حيث ', 'قد ', 'لا توجد', 'لا يوجد', 'العودة إلى', 'إعادة ',
  'بالفعل', 'قم بـ', 'بإمكانك', 'نأسف', 'يرجى الملاحظة',
];

// استثناءات مقصودة (نص مش واجهة أو مقصود بصورته) — كل سطر وسببه.
const ALLOW = [
  { file: 'src/templates.mjs', text: 'قرأتُ الفصلَ التالي في ليلةٍ واحدة', why: 'نص تجريبي لمعاينة شكل القراءة جوه لوحة الإعدادات — مش رسالة للمستخدم' },
];

const FILES = ['src/templates.mjs']
  .concat(fs.readdirSync('public/assets/js').filter((f) => f.endsWith('.js')).map((f) => path.join('public/assets/js', f)));

// المحتوى بره النطاق بالقصد — لو حد وسّع النطاق بالغلط، الاختبار اللي تحت بيمسكها.
const OUT_OF_SCOPE = /^(data\/|dist\/novel\/|dist\/index\.html$)/;

function stringsOf(file) {
  const text = fs.readFileSync(file, 'utf8');
  const out = [];
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    // أسطر التعليق كاملةً بره الفحص: التعليق مش نص بيوصل للمستخدم
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    // كل مقطع عربي في السطر (بيدخل جواه نصوص السمات والـaria-label والـplaceholders)
    const matches = line.match(/[\u0600-\u06FF][\u0600-\u06FF\s،؛:.!؟\-—…()«»"'%]*/g) || [];
    for (const raw of matches) {
      const clean = raw.replace(/\s+/g, ' ').trim();
      if (clean.length >= 4) out.push({ line: index + 1, text: clean });
    }
  });
  return out;
}


// ---------- اختبار الحارس نفسه ----------
// الحارس اللي مبيتكشفش غلطه مش حارس. البت ده بيتأكد إن:
// 1) المحتوى بره النطاق فعلًا (وإلا كل رواية فيها فصحى هتبقى إيجابي كاذب)
// 2) قائمة العلامات بتمسك فصحى واضحة
// 3) قائمة العلامات مابتلمسش عامية شغالة
if (process.argv.includes('--self-test')) {
  let failed = 0;
  const assert = (name, ok, detail = '') => {
    if (!ok) failed += 1;
    console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' :: ' + detail : ''}`);
  };
  assert('data/ بره النطاق', OUT_OF_SCOPE.test('data/novels.json'));
  assert('صفحات الروايات في dist بره النطاق', OUT_OF_SCOPE.test('dist/novel/deep-sea-embers/1/index.html'));
  assert('فصحى واضحة بتتكشف', MSA.some((m) => 'يجب عليك الانتظار'.includes(m)));
  assert('عامية شغالة مبتتكشفش', !MSA.some((m) => 'جرّب تاني بعد شوية'.includes(m)));
  assert('عامية شغالة مبتتكشفش (٢)', !MSA.some((m) => 'لسه مفيش فصول منزّلة على الجهاز'.includes(m)));
  const content = fs.readFileSync('data/novels.json', 'utf8');
  const contentMarkers = MSA.filter((m) => content.includes(m));
  assert('المحتوى فيه فصحى فعلًا — عشان كده لازم يفضل بره النطاق', contentMarkers.length > 0, contentMarkers.slice(0, 4).join(' · '));
  console.log(failed ? `\n✗ ${failed} فحص في الحارس نفسه فشل` : '\n✓ الحارس سليم');
  process.exit(failed ? 1 : 0);
}

const findings = [];
let checked = 0;
for (const file of FILES) {
  if (OUT_OF_SCOPE.test(file)) continue;
  for (const item of stringsOf(file)) {
    checked += 1;
    const hit = MSA.find((marker) => item.text.includes(marker));
    if (!hit) continue;
    if (ALLOW.some((a) => a.file === file && item.text.includes(a.text))) continue;
    findings.push({ file, line: item.line, marker: hit, text: item.text.slice(0, 70) });
  }
}

console.log(`اتفحص ${checked} نص عربي في ${FILES.length} ملف (المحتوى في data/ بره النطاق)`);
if (!findings.length) {
  console.log('✓ مفيش فصحى في نصوص الواجهة');
  process.exit(0);
}
console.log(`✗ ${findings.length} نص فيه علامة فصحى:`);
for (const f of findings.slice(0, 20)) console.log(`   ${f.file}:${f.line}  [${f.marker}]  ${f.text}`);
if (findings.length > 20) console.log(`   … و${findings.length - 20} كمان`);
process.exit(1);
