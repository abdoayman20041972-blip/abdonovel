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

// "2026-12-15" ← التاريخ بيتكتب بالشهر العربي: «15 ديسمبر 2026»
export function formatDate(iso) {
  const [year, month, day] = String(iso).split('-').map(Number);
  if (!year || !month || !day) return '';
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export function countWords(text) {
  const trimmed = String(text || '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

// 180 كلمة في الدقيقة تقريب متوسط للقراءة العربية
export function readingMinutes(words) {
  return Math.max(1, Math.round(words / 180));
}

export function chapterLabel(number) {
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
