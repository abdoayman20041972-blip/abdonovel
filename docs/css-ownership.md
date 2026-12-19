# ملكية ملفات الـCSS (css-ownership)

الملف ده جزء من برومت 1 (تقسيم `style.css`). بيوثّق مين بيملك إيه، وليه، والحالات اللي خرجت عن القاعدة.

## ترتيب التحميل

`base.css` ← `components.css` ← `shell.css` ← ملف الشاشة ← `residual (اتشال في برومت 2: الملف كان فاضي ومش مسجّل في css-files.mjs).css` (الترتيب نفسه في كل صفحة، ومصدره الوحيد `src/css-files.mjs`).

## القاعدة العامة

- كلاس مستخدم في **نوع صفحة واحد** → ملف الشاشة.
- كلاس مستخدم في **نوعين أو أكتر**، أو كلاس إطار الصفحة → `components.css` / `shell.css`.
- أي كلاس بيتولّد من `src/templates.mjs` أو من `public/assets/js/*.js` أو من `public/_worker.js` → مكوّن مشترك (لأنه بيظهر في أكتر من صفحة وقت التشغيل).
- مش قادر تثبت مالكه → `residual (اتشال في برومت 2: الملف كان فاضي ومش مسجّل في css-files.mjs).css`، مش حذف.

## الملفات

| الملف | المحتوى | بيتحمّل في |
|---|---|---|
| `base.css` | `@font-face`، `:root` وكل الثيمات، الـreset والأساس والـtypography، `.sr-only`، `[hidden]`، `prefers-reduced-motion` العام | كل الصفحات |
| `components.css` | المكوّنات المشتركة: `.btn*` `.icon-btn` `.cover*` `.novel-card*` `.novel-grid*` `.chapter-row/.chapter-list` `.meta` `.block*` `.back-link` `.fav-btn` `.empty*` `.mini-badge` `.page-head` `.page-note` + كلاسات التعليقات/الأدمن/الخصوصية | كل الصفحات |
| `shell.css` | إطار الصفحة: `.wrap*` `.site-head*` `.brand*` `.account*` `.theme-toggle*` `.head-menu*` `.site-foot` `.bottom-nav*` `.drawer*` `.searchdrawer*` `.search*` `.sw-update` `@view-transition` | كل الصفحات |
| `home.css` | `.home-head*` `.home-hello` `.home-block*` `.home-continue*` `.wrap--home` `.novel-grid--home` | `page-home` |
| `library.css` | `.toolbar*` `.chip*` `.genres*` `.filter-group` `.resume*` `.sort*` | `page-library` |
| `novel.css` | `.hero*` `.dl*` `.site-head--novel` | `page-novel` |
| `chapters.css` | `.chapter-jump*` `.chapter-tools` `.sort-btn*` | `page-chapters` |
| `reader.css` | `.prose*` `.panel*` `.p*` `.rhead*` `.sheet*` `.restore*` `.to-top` `.hl*` `.statpanel` `.scene-break` وأوضاع القراءة | `page-reader` |
| `updates.css` / `settings.css` / `favorites.css` / `downloads.css` / `404.css` | الخاص بكل صفحة | الصفحة المقابلة |
| `residual (اتشال في برومت 2: الملف كان فاضي ومش مسجّل في css-files.mjs).css` | أي قاعدة ماينفعش تتحط في ملف من اللي فوق من غير ما الترتيب يتغيّر | آخر ملف في كل صفحة |

## حالات خرجت عن القاعدة (قواعد `.page-X` ما رحلتش لملف صفحتها)

| سطر في الأصل | الصفحة | راحت لـ | السيلكتور | السبب |
|---|---|---|---|---|
| 209 | reader | base | `body.page-reader, body.page-updates, body.page-404` | سيلكتور واحد بيخدم أكتر من صفحة (page-reader/page-updates/page-404) فمالكوش ملف شاشة واحدة |
| 2297 | 404 | shell | `.page-404 main` | السيلكتور عنصر (main) مش كلاس، فمالكه القسم الافتراضي |
| 2302 | chapters | components | `.page-chapters .block--similar` | نقلها لملف الصفحة بيقلب الكاسكيد: قاعدة سطر 5443 (18px) كانت بتغلبها، وبعد النقل بقت هي اللي تغلب |
| 4499 | downloads | components | `.page-downloads .chapter-list` | `.chapter-list` مكوّن مشترك (بيظهر في صفحة الرواية وفهرس الفصول)، فمالكه components |
| 5408 | novel | shell | `.page-novel .site-head--novel` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5411 | novel | shell | `.page-novel .wrap` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5412 | novel | shell | `.page-novel .back-link` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5419 | novel | shell | `.page-novel .back-link` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5424 | novel | components | `.page-novel .block__head` | الكلاس الأساسي في السيلكتور مملوك لـcomponents |
| 5425 | novel | components | `.page-novel .dl__top` | الكلاس الأساسي في السيلكتور مملوك لـcomponents |
| 5430 | novel | components | `.page-novel .dl__row .btn` | الكلاس الأساسي في السيلكتور مملوك لـcomponents |
| 5483 | novel | shell | `.page-novel .site-head--novel` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5486 | novel | shell | `.page-novel .site-head--novel .back-link` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5487 | novel | shell | `.page-novel .wrap` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5496 | library | shell | `.page-library .site-foot` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5499 | library | shell | `.page-library .wrap` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5525 | novel | shell | `.page-novel .site-head--novel .site-head__end` | الكلاس الأساسي في السيلكتور مملوك لـshell |
| 5571 | novel | components | `.page-novel .dl__row .btn` | الكلاس الأساسي في السيلكتور مملوك لـcomponents |
| 5596 | chapters | shell | `.page-chapters .back-link` | الكلاس الأساسي في السيلكتور مملوك لـshell |

## ملاحظة على `residual (اتشال في برومت 2: الملف كان فاضي ومش مسجّل في css-files.mjs).css`

`residual (اتشال في برومت 2: الملف كان فاضي ومش مسجّل في css-files.mjs).css` فاضي دلوقتي. أي قاعدة تتحط فيه لازم تتوثّق هنا بسبب واضح، ويكون الحل المؤقت معروف.
