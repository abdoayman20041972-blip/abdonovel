# عمارة الـCSS

المستند ده هو الخريطة السريعة: إيه بيتحمّل إمتى، مين بيملك إيه، ولو عايز تغيّر حاجة تعدّل فين.
التفاصيل الكاملة لكل ملف وكل استثناء في `docs/css-ownership.md`.

## ترتيب التحميل

```
base.css  →  components.css  →  shell.css  →  ملف الشاشة
```

- **المصدر الوحيد** للقايمة والترتيب: `src/css-files.mjs` (`PAGE_CSS` + `cssFilesFor(bodyClass)`). منه بتتولّد الروابط في `src/templates.mjs`، والـprecache في `public/sw.js`، وصفحة الأوفلاين، و`public/_worker.js`.
- كل صفحة بتاخد `<link rel="stylesheet">` عادي لكل ملف من ملفاتها. **مفيش** `<style>` inline في القوالب، ومفيش مسار critical CSS منفصل.
- `base.css` و`components.css` و`shell.css` بيتحمّلوا على كل صفحة؛ ملف الشاشة هو الوحيد اللي بيتغيّر.
- **الترتيب جزء من العقد**: `base` بيعرّف التوكنز، `components` و`shell` بيستهلكوها، وملف الشاشة بيغلب الاتنين. تغيير الترتيب = تغيير شكل، ومحتاج إعادة تحقق بصري كامل.
- `public/assets/css/style.css` **ملف توافق** بس (صفحات قديمة متكاشة عند الزوار). مش جزء من التحميل الجديد ومتحذفوش قبل ما الكاش يخلص.
- الصفحات المتولّدة وقت الطلب (`/login`، `/admin`، `/privacy` من `public/_worker.js`، وصفحة الأوفلاين من `public/sw.js`) ستايلها inline جوه نفس الملف، لأنها مش بتتولّد في البناء.

## مين بيملك إيه

| الملف | بيملك | بيتحمّل في |
|---|---|---|
| `base.css` | `@font-face`، `:root` وكل الثيمات والتوكنز، الـreset، الـtypography، `.sr-only`، `[hidden]`، `prefers-reduced-motion` | كل الصفحات |
| `components.css` | المكوّنات المشتركة: `.btn*` `.icon-btn` `.cover*` `.novel-card*` `.novel-grid*` `.chapter-row/.chapter-list` `.meta` `.block*` `.fav-btn` `.empty*` `.page-head` + التعليقات والأدمن والخصوصية | كل الصفحات |
| `shell.css` | إطار الصفحة: `.wrap*` `.site-head*` `.brand*` `.account*` `.theme-toggle*` `.head-menu` `.site-foot` `.bottom-nav*` `.drawer*` `.search*` `.sw-update` | كل الصفحات |
| `home.css` `library.css` `novel.css` `chapters.css` `reader.css` `updates.css` `settings.css` `favorites.css` `downloads.css` `404.css` | كل ملف بيخص صفحته | الصفحة المقابلة بس |

القاعدة: كلاس بيظهر في **نوع صفحة واحد** → ملف الشاشة. بيظهر في أكتر من نوع، أو بيتولّد من `templates.mjs`/JS/`_worker.js` → `components.css` أو `shell.css`.

## لو عايز تغيّر X، عدّل في Y

| عايز تغيّر | عدّل في |
|---|---|
| لون أو خط أو مسافة أساسية (توكن) | `public/assets/css/base.css` جوه `:root` |
| لون الأزرار (اختيار المستخدم) | `--accent-choice` في `base.css` (الافتراضي `#1f5fd0`)، و`prefs.js` بيغيّره وقت التشغيل |
| شكل الهيدر/الفوتر/الدراور/البحث/الشريط السفلي | `public/assets/css/shell.css` |
| زر، كارت، غلاف، شبكة روايات، صف فصل | `public/assets/css/components.css` |
| نص القراءة، اللوحات، التمييز، أوضاع القراءة | `public/assets/css/reader.css` |
| حاجة في صفحة واحدة بس | ملف الشاشة بتاعها |
| صفحة الدخول أو الأدمن أو الخصوصية | `loginCss()` / قوالبها في `public/_worker.js` |
| صفحة الأوفلاين | `public/sw.js` (+ `public/offline.html`) |
| قايمة ملفات الستايل لأي صفحة | `src/css-files.mjs` — وبس |

## كلاسات الحالة والـIDs

- **حالة بتتغيّر من الـJS:** `.is-open` `.is-off` `.is-on` `.is-disabled` `.is-compact` `.is-hop` `.is-armed` `.is-pressing` `.is-clamped` `.is-soon` `.is-hidden` `.is-error` `.is-danger`
- **سمات حالة على `<html>`/العناصر:** `[data-theme]` `[data-font]` `[data-width]` `[data-pad]` `[data-align]` `[data-armed]` `[data-stopping]` `[data-order]` `[data-downloaded]` `[data-comment-form]`
- **IDs اللي الـCSS بيعتمد عليها:** `#search-empty` `#status-filters` `#prose` `#hl-chips` (الباقي في الـCSS ألوان hex مش IDs).

## القاعدة الذهبية

**ممنوع تضيف «جولة إصلاح» في آخر الملف.** لو قاعدة غلط، عدّل القاعدة صاحبة الشأن في مكانها. القاعدة اللي بتتضاف في الآخر بتكسب بالترتيب، وبعدها محدش يعرف مين الصح.

## البوابات اللي بتحمي العمارة دي

| البوابة | الأمر | بتفشل لما |
|---|---|---|
| عقد JS↔CSS | `node tools/css-contract.mjs` | كلاس جديد في الكود من غير قاعدة CSS (أو كلاس ميت جديد يتسجّل) |
| الميزانية | `node tools/css-budget.mjs` | حجم/عدد قواعد/محددات مكرّرة/`!important`/`@media` زاد، أو `<style>` inline رجع، أو ملف CSS مش مسجّل، أو ترتيب التحميل اتغيّر |
| انحراف الهوية | `node tools/token-drift.mjs` | ألوان صفحة الدخول اختلفت عن توكنز الموقع |
| الكل مرة واحدة | `npm run lint:css` | أي واحدة من التلاتة فوق |

التحقق البصري (مصفوفة الصفحات × العروض × الثيمات، computed style + بكسل) بيتشغّل يدوي قبل أي تسليم بيلمس CSS.

## مؤجّل بقرار

- **تفكيك «جولات الإصلاح» المتأخرة (نقل قواعد من البلوكات الأخيرة لأقسام مكوّناتها):** مؤجّل بقرار من صاحب الموقع. السبب: نقل قاعدة بين موضعين بيغيّر ترتيبها النسبي، وأي خطأ فيه بيظهر كتغيير بصري في حالات مش مغطّاة. المكسب تنظيمي أكتر منه حجمي (التنظيف الفعلي جه من حذف المغلوب والكود الميت). لو اتعمل بعدين: خطوة لكل قسم، ومصفوفة كاملة + الحالات المفتوحة بعد كل خطوة.
