// أدوات تنسيق مشتركة: كل الأرقام في الموقع غربية (0-9) من هنا وبس.

const MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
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
const BRACKET_RE = /\[([^[\]<>]{1,120})\]/g;
const SIGN_RE = /\[\s*([+-])\s*([\d.,]+)\s*\]|(?<![\w>])([+-])(\d[\d.,]*)/g;
const SIGNED_BRACKET_RE = /^\s*[+-]\s*[\d.,]+\s*$/;

// العزل على نص مهرَّب بالفعل (من غير تهريب تاني)
function bracketPass(text, skipSigned) {
  return text.replace(BRACKET_RE, (match, inner) => ((skipSigned && SIGNED_BRACKET_RE.test(inner))
    ? match
    : `<bdi>[${inner}]</bdi>`));
}

function signPass(text) {
  return text.replace(SIGN_RE, (match, bracketSign, bracketDigits, bareSign, bareDigits) => (bracketSign
    ? `<bdi dir="ltr">[${bracketSign}${bracketDigits}]</bdi>`
    : `<bdi dir="ltr">${bareSign}${bareDigits}</bdi>`));
}

export function isolateBrackets(text) {
  return bracketPass(esc(text), false);
}

export function isolateBidi(text) {
  return signPass(esc(text));
}

// سطر لوحة الحالة: تهريب مرة واحدة، وبعدها العزلين على نفس النص المهرَّب.
// (قبل كده كان كل واحد بيهرّب لوحده فالوسم كان بيطلع للقارئ كنص: &lt;bdi dir="ltr"&gt;)
export function renderInline(text) {
  return bracketPass(signPass(esc(text)), true);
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

// وقت نسبي مختصر للتحديثات: اليوم/أمس/منذ N أيام
export function relativeDay(iso, todayIso) {
  const gap = dayGap(todayIso, iso);
  if (gap === null) return formatDate(iso);
  if (gap === 0) return 'اليوم';
  if (gap === 1) return 'أمس';
  if (gap < 7) return `منذ ${gap} أيام`;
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
  if (n < 10000) return `${numComma(n)} كلمة`;
  return `${numComma(Math.round(n / 1000))} ألف كلمة`;
}

export function chapterLabel(number) {
  if (number === 0) return 'المقدمة';
  // الأرقام بالأرقام دايمًا («الفصل 2» مش «الفصل الثاني») — طلب المستخدم 16/12.
  return `الفصل ${number}`;
}

// الرقم المعروض = رقم الفصل المخزَّن (نفس رقم المصدر)؛ والمسار بيستخدمه برضه
export function chapterDisplay(chapter) {
  if (chapter && Number.isInteger(chapter.display)) return chapter.display;
  return chapter && Number.isInteger(chapter.number) ? chapter.number : 0;
}

// المقدمة (رقم مخزَّن 0) بتفضل «المقدمة»، والباقي بالرقم المعروض
export function chapterLabelOf(chapter) {
  if (chapter && chapter.number === 0) return 'المقدمة';
  return chapterLabel(chapterDisplay(chapter));
}

export function chapterTitle(chapter) {
  return chapter.title ? String(chapter.title).trim() : chapterLabelOf(chapter);
}

// «رواية واحدة» / «روايتين» / «3 روايات»
export function novelCount(count) {
  if (count === 1) return 'رواية واحدة';
  if (count === 2) return 'روايتين';
  if (count <= 10) return `${count} روايات`;
  return `${count} رواية`;
}

// «فصل واحد» / «فصلين» / «3 فصول»
export function chapterCount(count) {
  if (count === 1) return 'فصل واحد';
  if (count === 2) return 'فصلين';
  if (count <= 10) return `${count} فصول`;
  // 11–99 بتنصب («23 فصلًا»)، وأي رقم آخره 0 أو أكبر من 100 بيرجع لـ«فصل»
  const rest = count % 100;
  const form = rest >= 11 && rest <= 99 ? 'فصلًا' : 'فصل';
  return `${numComma(count)} ${form}`;
}

// تحويل التنصيص الإنجليزي " إلى «» عربية — في الرسم فقط.
// الحالة (فتح/قفل) بتستمر عبر فقرات الفصل، لأن الحوار بيمتد على أكتر من فقرة.
// أي " ملزوقة بحرف لاتيني أو = أو / بتتساب زي ما هي (كود أو اسم إنجليزي).
const LAT = /[A-Za-z0-9_=/<>]/;
export function makeQuoteState() { return { open: true }; }
export function smartQuotes(text, state) {
  const st = state || makeQuoteState();
  let out = '';
  const src = String(text);
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch !== '"') { out += ch; continue; }
    const prev = src[i - 1] || '';
    const next = src[i + 1] || '';
    if (LAT.test(prev) || LAT.test(next)) { out += ch; continue; }
    out += st.open ? '\u00ab' : '\u00bb';
    st.open = !st.open;
  }
  return out;
}

// فاصلة آلاف للأرقام المعروضة («1,078» مش «1078»)
export function numComma(count) {
  const n = Number(count) || 0;
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
