// ترتيب تحميل ملفات الستايل لكل نوع صفحة (مصدر واحد).
// base ← components ← shell ← ملف الصفحة. الترتيب ده جزء من عقد الكاسكيد: متغيّرش الترتيب
// من غير إعادة التحقق البصري (tools/visual-check).
export const PAGE_CSS = {'page-library': ['base', 'components', 'shell', 'library'], 'page-home': ['base', 'components', 'shell', 'home'], 'page-novel': ['base', 'components', 'shell', 'novel'], 'page-chapters': ['base', 'components', 'shell', 'chapters'], 'page-reader': ['base', 'components', 'shell', 'reader'], 'page-updates': ['base', 'components', 'shell', 'updates'], 'page-settings': ['base', 'components', 'shell', 'settings'], 'page-favorites': ['base', 'components', 'shell', 'favorites'], 'page-downloads': ['base', 'components', 'shell', 'downloads'], 'page-404': ['base', 'components', 'shell', '404'], 'page-status': ['base', 'components', 'shell', 'status'], 'page-admin': ['base', 'components', 'shell'], 'page-privacy': ['base', 'components', 'shell'], 'page-offline': ['base', 'components', 'shell']};

export function cssFilesFor(bodyClass) {
  return PAGE_CSS[bodyClass] || ['base', 'components', 'shell'];
}
