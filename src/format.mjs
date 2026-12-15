// أدوات تنسيق مشتركة: كل الأرقام في الموقع غربية (0-9) من هنا وبس.

const MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

const ORDINALS = [
  'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس',
  'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر',
];

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

// في نص عربي (RTL) الرقم اللي فيه إشارة بيتقلب: «[+158]» بتظهر «[158+]».
// بنلف كل رقم فيه إشارة في <bdi dir="ltr"> عشان يفضل زي ما هو.
// الأقواس المربعة محايدة في Unicode Bidi فبتنعكس جنب الأرقام: «[+158]» تظهر «]158+[».
// بنلف كل مقطع بين قوسين مربعين في <bdi> عشان يتعزل ويفضل في مكانه.
export function isolateBrackets(text) {
  return esc(text).replace(/\[([^\[\]<>]{1,120})\]/g, (match, inner) => `<bdi>[${inner}]</bdi>`);
}

export function isolateBidi(text) {
  return esc(text).replace(
    /\[\s*([+-])\s*([\d.,]+)\s*\]|(?<![\w>])([+-])(\d[\d.,]*)/g,
    (match, bracketSign, bracketDigits, bareSign, bareDigits) => (bracketSign
      ? `<bdi dir="ltr">[${bracketSign}${bracketDigits}]</bdi>`
      : `<bdi dir="ltr">${bareSign}${bareDigits}</bdi>`),
  );
}

// "2026-12-15" ← التاريخ بيتكتب بالشهر العربي: «15 ديسمبر 2026»
export function formatDate(iso) {
  const [year, month, day] = String(iso).split('-').map(Number);
  if (!year || !month || !day) return '';
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

// «15 ديسمبر» — من غير السنة، للقوايم اللي جنبها تاريخ واضح
export function monthDay(iso) {
  const [, month, day] = String(iso).split('-').map(Number);
  if (!month || !day) return '';
  return `${day} ${MONTHS[month - 1]}`;
}

// فرق الأيام بين تاريخين مكتوبين YYYY-MM-DD
export function dayGap(laterIso, earlierIso) {
  const later = Date.parse(`${laterIso}T00:00:00Z`);
  const earlier = Date.parse(`${earlierIso}T00:00:00Z`);
  if (Number.isNaN(later) || Number.isNaN(earlier)) return null;
  return Math.round((later - earlier) / 86400000);
}

// عنوان يوم في قايمة التحديثات: «اليوم» / «أمس» / «14 ديسمبر»
export function dayLabel(iso, todayIso) {
  const gap = dayGap(todayIso, iso);
  if (gap === 0) return 'اليوم';
  if (gap === 1) return 'أمس';
  return formatDate(iso);
}

export function countWords(text) {
  const trimmed = String(text || '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

// 180 كلمة في الدقيقة تقريب متوسط للقراءة العربية
export function readingMinutes(words) {
  return Math.max(1, Math.round(words / 180));
}

// عدد الكلمات: تحت 10 آلاف بنعرض الرقم الحقيقي، وفوق كده بنقرّب بالألف
export function wordCount(count) {
  const n = Number(count) || 0;
  if (n < 10000) return `${n} كلمة`;
  return `${Math.round(n / 1000)} ألف كلمة`;
}

export function chapterLabel(number) {
  if (number === 0) return 'المقدمة';
  const ordinal = ORDINALS[number - 1];
  return ordinal ? `الفصل ${ordinal}` : `الفصل ${number}`;
}

export function chapterTitle(chapter) {
  return chapter.title ? String(chapter.title).trim() : chapterLabel(chapter.number);
}

// «رواية واحدة» / «روايتين» / «3 روايات»
export function novelCount(count) {
  if (count === 1) return 'رواية واحدة';
  if (count === 2) return 'روايتين';
  return `${count} روايات`;
}

// «فصل واحد» / «فصلين» / «3 فصول»
export function chapterCount(count) {
  if (count === 1) return 'فصل واحد';
  if (count === 2) return 'فصلين';
  if (count <= 10) return `${count} فصول`;
  return `${count} فصل`;
}
