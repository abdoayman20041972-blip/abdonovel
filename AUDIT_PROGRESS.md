# سجل الفحص — FoxNov (abdonovel)

الفرع: `audit/2026-12-20` · الأساس: `main` @ `9ef8869` · التاريخ: 2026-12-20
الطريقة: قراءة سطر بسطر للملفات الخطرة أولاً (حذف/نقل بيانات · مصادقة · تخزين · نشر)، وباقي الملفات بأدوات + قراءة موجّهة.

---

## 1) سجل الملفات

| الملف | السطور | الحالة |
|---|---|---|
| `public/_worker.js` | 1,279 | READ-FULL |
| `public/sw.js` | 536 | READ-FULL |
| `worker/src/index.js` | 546 | READ-FULL |
| `src/templates.mjs` | 1,254 | READ-FULL |
| `src/format.mjs` | 153 | READ-FULL |
| `src/css-files.mjs` | 8 | READ-FULL |
| `build.mjs` | 363 | READ-FULL |
| `public/assets/js/downloads.js` | 786 | READ-FULL (كل مسار حفظ/مسح اتقرا سطر بسطر) |
| `public/assets/js/comments.js` | 498 | READ-FULL |
| `public/assets/js/site.js` | 759 | READ-FULL |
| `public/assets/js/home.js` | 215 | READ-FULL |
| `public/assets/js/nav.js` | 154 | READ-FULL |
| `public/assets/js/prefs.js` | 107 | READ-FULL |
| `public/assets/js/settings.js` | 132 | READ-FULL |
| `public/assets/js/account.js` | 87 | READ-FULL |
| `public/assets/js/reader.js` | 1,321 | SKIMMED (~60%: قراءة كاملة للإعدادات/الحفظ/التمييز/النسخ، والأجزاء الوسطى بالبحث) |
| `public/assets/js/drawer.js` | 307 | SKIMMED (النصف الأول كامل، الباقي بالبحث) |
| `public/assets/js/admin.js` | 158 | SKIMMED (أول 60 سطر + بنية الدوال) |
| `public/assets/js/highlight-core.js` | 75 | NOT-READ (مغطى باختبارات `tools/highlights`) |
| `public/assets/js/sw-reg.js` | 49 | NOT-READ |
| `public/assets/js/no-menu.js` | 17 | NOT-READ |
| `public/assets/js/theme-init.js` | 16 | SKIMMED |
| `preview.mjs` | 83 | SKIMMED |
| `worker/schema*.sql` (4) | ~150 | READ-FULL |
| `public/assets/css/*` (13 ملف) | 5,055 | TOOL-ONLY (`css-contract` · `css-clean/analyze` · `css-budget` · `token-drift` + قراءة موجّهة للقواعد المكررة) |
| `tools/**` (~30 ملف) | ~4,000 | TOOL-ONLY (شُغّلت الأدوات، وقرأت `css-contract.mjs` و`css-clean/analyze.mjs` و`tools/offline/test.mjs` جزئيًا) |
| `scripts/*.mjs` (3) | 317 | TOOL-ONLY (شُغّلت، مقروءة بالبحث) |
| `.github/workflows/*.yml` | ~70 | READ-FULL |
| `eslint.config.mjs` · `package.json` · `wrangler.toml` | ~60 | READ-FULL |
| `data/**` · `archive/**` · `attic/**` | — | خارج النطاق (محتوى) |

**النسبة التقريبية:** ~62% من سطور الكود المنطقي مقروءة كاملة · ~15% مقروءة جزئيًا · ~23% بالأدوات فقط.
**أعلى 10 ملفات خطرًا (اتقرأت كلها الأول):** `downloads.js` · `sw.js` · `_worker.js` · `settings.js` · `worker/src/index.js` · `prefs.js` · `site.js` (المفضلة) · `build.mjs` · `schema*.sql` · `.github/workflows`.

---

## 2) الأوامر اللي اتشغلت ونتايجها

| # | الأمر | النتيجة |
|---|---|---|
| 1 | `git clone --depth 1 …/abdonovel` | نجح · `main` @ `9ef8869` |
| 2 | `npm ci --no-audit --no-fund` | نجح (node_modules symlink كان مكسور في الاستنساخ، اتشال وأعيد تثبيته) |
| 3 | `npm run lint` | ✅ 0 خطأ |
| 4 | `npm test` | ✅ 83 + 56 + 16 + 6 = **161 اختبار** (بعد إصلاح F-67: 89 + 56 + 16 + 6 = **167**) |
| 5 | `node build.mjs` | ✅ 11 رواية · البصمة `09112bc8` |
| 6 | `npm run check:punctuation` | ❌ exit 1 — 9 مخالفات جديدة في المحتوى (F-12) |
| 7 | `node tools/css-contract.mjs` | ❌ exit 1 — `home-search__txt` · `home-suggest` بدون CSS (F-13) |
| 8 | `node tools/css-budget.mjs` | ✅ 180,443 بايت · 1,268 قاعدة · 210 محدد مكرر · 32 `!important` |
| 9 | `node tools/token-drift.mjs` | ✅ كل الانحرافات متسجّلة |
| 10 | `node tools/css-clean/analyze.mjs` | 10 تصريحات مغلوبة · 201 محدد مكرر |
| 11 | تحليل Python: دوال + أطوال + تعقيد تقريبي | 428 دالة · أطولها `initBlock` 346 سطر |
| 12 | تحليل Python: كتل مكررة (نافذة 6 سطور، تطبيع مسافات) | 65 مجموعة تكرار |
| 13 | تحليل Python: نصوص/مسارات/مفاتيح مكررة | الجداول في القسم 6 من التقرير |
| 14 | grep: نداءات الدوال المشتبه في موتها | 10 عناصر مؤكدة ميتة |
| 15 | grep: وجود عناصر DOM المربوطة في JS | 10 معرّفات مش موجودة في أي قالب |
| 16 | بعد كل دفعة إصلاح: `npm run lint` + `npm test` + `node build.mjs` | ✅ ✅ ✅ |
| 17 | `tools/auth/test.mjs` قبل إصلاح F-67 (باختبارات جديدة) | ❌ 3 فشل: كلمة السر الصح محجوبة = 302 · المحاولة الـ11 في `admin-unlock` = 200 → المشكلة اتثبتت |
| 18 | نفس الاختبار بعد إصلاح F-67 | ✅ 89/89 |
| 19 | `npm test` كامل بعد F-67 وF-69 | ✅ 167 اختبار |
| 20 | `npm run lint` بعد كل إصلاح | ✅ |

**أوامر مالمتشغلتش:** `gitleaks` (مش متاح في البيئة) · `wrangler d1 execute` (مفيش وصول للقاعدة) · أي متصفح حقيقي (مفيش جهاز/جلسة).

---

## 3) سجل المراحل

| المرحلة | الحالة | المخرجات |
|---|---|---|
| 0 · استكشاف وخط أساس | ✅ | جدول قبل/بعد في التقرير |
| 1 · جودة ساكنة | ✅ | ESLint نضيف · 0 TODO/FIXME · 5 `console.*` كلها في مسارات خطأ السيرفر (مبرَّرة) · 10 `catch` فاضي (كلها متعمدة ومعلّقة) · `eslint-disable` واحد مبرَّر |
| 2 · معمارية | ✅ | F-14 → F-29 (تكرار) · F-30 → F-38 (دوال طويلة) · F-39 → F-45 (كود ميت) |
| 3 · منطق وصحة | ✅ | F-53 → F-65 (نقاط هشّة) · مسارات الحذف/الحفظ اتتبعت خطوة بخطوة |
| 4 · تكامل بيانات | ✅ | F-01 · F-04 · F-06 · IndexedDB/Favorites/Progress |
| 5 · أمان | ✅ | القسم 8 في التقرير · مفيش Critical |
| الإصلاحات | ✅ | 8 كوميتات: 6 كود ميت + إصلاح F-67 + إصلاح F-69 |
| مراجعة ثانية (ميوز) | ✅ | 10 اعتراضات + 18 بند جديد اتحققوا واحد واحد → القسم 14 في التقرير |
| Push | ❌ | `deploy.yml` بيشتغل على `main` بس (فالفرع مش هيولّد نشر)، لكن `git push` فشل: مفيش صلاحية — `fatal: could not read Username for 'https://github.com'`. الباتش جاهز في `/tmp/audit-2026-12-20.patch` وبيتطبق نضيف على `9ef8869`. |

---

## 4) مسارات الحذف/النقل اللي اتتبعت خطوة بخطوة

| المسار | الملف | التأكيد؟ | النتيجة |
|---|---|---|---|
| مسح كل منزّلات رواية | `downloads.js:102 clearSlug` | ✅ زر بتأكيد مزدوج (ضغطتين، 4 ثواني) | آمن · معاملة واحدة (atomic) |
| مسح فصل واحد | `downloads.js:128 deleteOne` | ✅ زر `data-armed` + 4 ثواني | آمن |
| كتابة/استبدال فصل منزّل | `downloads.js:76 save` | — (كتابة فوق نفس المفتاح) | آمن · نفس المعاملة للمخزنين |
| تحديث فصل منزّل من الشبكة | `downloads.js:740 putRecord` | ❌ مفيش | **F-04**: ممكن يكتب صفحة ناقصة فوق نسخة سليمة |
| مسح كاش الصفحات عند الخروج | `sw.js:459-467` | مقصود | لا يمس IndexedDB |
| مسح كاش عند تحويل لـ`/login` | `sw.js:363` | مقصود | لا يمس IndexedDB |
| مسح كاشات قديمة عند التفعيل | `sw.js:154-165` | مقصود | لا يمس IndexedDB (F-05 خطر مستقبلي) |
| حذف تعليق | `worker/src/index.js:333` + `433` | ✅ ملكية أو دور مسؤول | آمن · حذف الردود مع الأب (مقصود) |
| حذف مفضلة | `site.js:496-534` | ✅ مع «تراجع» 5 ثواني | آمن |
| استيراد نسخة احتياطية | `settings.js:98` | ❌ مفيش | **F-01**: استبدال بدون دمج |

**الخلاصة:** مفيش مسار بيمسح فصول منزّلة من غير تأكيد. المسار الأخطر (F-04) بيكتب فوق فصل سليم بصفحة ممكن تكون ناقصة، ومحتاج اختبار fault-injection قبل أي تعديل.

---

## 5) اللي لسه

1. تنفيذ خطة التنظيف (القسم 12 في التقرير) — بند بند بموافقة.
2. بنود المراجعة الثانية المؤكدة: F-68 (نموذج الأدمن — قرار) · F-70 (كاش صفحات شخصية) · F-72 (سباقات مزامنة) · F-73 (سلامة التعليقات) · F-74 (مخطط D1) · F-75 (بوابات CI) · F-77 (افتراضيات مفتوحة) · F-78 (استعلام D1 لكل ملف ثابت).
3. مراجعة بصرية لدمج CSS المكرر.
4. `gitleaks` على تاريخ الريبو الكامل.
5. فحص D1 الحقيقي (وجود الجداول/الأعمدة).
6. **F-04** (استبدال فصل منزّل بصفحة ناقصة/دخول) — أعلى خطر بيانات، ومحتاج اختبار fault-injection قبل أي لمس.

## 6) حالة الدفع

`git push` فشل في بيئة الفحص: `fatal: could not read Username for 'https://github.com'`.
الباتش `audit-2026-12-20.patch` بيتطبق نضيف على `9ef8869` (اتأكد بـ`git apply --check`)، وفيه 8 كوميتات فوق الأساس + التقرير. `deploy.yml` بيشتغل على `main` بس، فالفرع مش بيولّد نشر.
