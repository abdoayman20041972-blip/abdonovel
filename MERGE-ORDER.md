# ترتيب دمج برانشات الدورة 5

خطة دمج مقترحة، مبنية على قراءة الـdiff لكل برانش مقابل `hillclimb/final` (0edb3e0) — مش تنفيذ.
البرانش المرجعي `hillclimb/final` **ثابت**: مفيش push عليه، وكل الدمج بيتم منه وإليه عبر PR.

## حالة البرانشات

| البرانش | كوميتات | أساسه | ملفات بيلبسها (بدون `dist/`) |
|---|---|---|---|
| `hillclimb/reader` | 4 (`fead5cf`) | `hillclimb/final` الحالي | `public/assets/css/style.css`, `public/assets/js/reader.js`, `src/templates.mjs` |
| `hillclimb/typography` | 4 (`2271d81`) | `hillclimb/final` الحالي | `public/assets/css/style.css`, `src/templates.mjs` |
| `prepublish/audit` | 5 (`274ef80`) | `hillclimb/final` الحالي | `src/templates.mjs`, `build.mjs`, `public/sw.js`, `public/_headers`, `public/robots.txt`, `public/manifest.webmanifest`, `public/offline.html`, أيقونات `public/assets/icons/*`, `public/assets/favicon.svg`, `public/assets/css/style.css` |
| `comments` | 5 (`56980f2`) | **حالة أقدم من `hillclimb/final`** (شوف تحت) | `src/templates.mjs`, `public/assets/css/style.css`, `public/assets/js/comments.js`, `public/_worker.js`, `public/sw.js`, `build.mjs`, `worker/*`, `tools/comments/*`, `tools/verify-fa.py`, `data/novels.json` + **1153 ملف محتوى** في `data/novels/`، `translation-guides/*`, مستندات |

## أهم اكتشاف: `comments` مش متفرّع من `final` الحالي

الـdiff بتاعه بيشيل حاجات موجودة في `final`:

- بلوك `--head-max` بتاع الدورة 3 (محاذاة الهيدر مع عمود المحتوى) — مش موجود عنده.
- قواعد `.wrap:not(...) { max-width: 940px / 1140px }` بتاعة الدورة 2 (الحاوية الأوسع على الديسكتوب).
- قاعدة لف صف التصنيفات بتاعة الدورة 4 (`flex-wrap: wrap` + إزالة القناع)، ورجّع `padding-inline` بتاع الهيدر لـ`calc((100% - 640px) / 2 + ...)`.

يعني أساسه قبل الدورات 2–4. في الدمج الثلاثي (base قديم، ours = `final`، theirs = `comments`) ده غالبًا **مش** هيلغي الدورات دي، لأن `theirs` مساوي لـ`base` في السطور دي — بس **لو ظهر تعارض في أي بلوك من دول، الحل لازم ياخد نسخة `final`**، مش نسخة `comments`. أي حد بيدمج لازم يقرا البند ده قبل ما يحل.

(اتأكد من الـmerge-base بالأمر `git merge-base origin/hillclimb/final origin/comments` بعد `git fetch --unshallow`، لأن الاستنساخ هنا shallow ومقدرتش أحسبه.)

## الترتيب المقترح

1. **`hillclimb/reader`** — أكبر تغيير في القارئ، وأساسه الحالي، وبيغيّر نفس منطقة الأيقونات اللي `typography` لمستها.
2. **`hillclimb/typography`** — صغير (كروت المكتبة + شيل أيقونة «داكن»)، وبعد `reader` يبقى قرار منطقة الأيقونات واضح.
3. **`prepublish/audit`** — إضافات PWA/SEO، ملمسه في `templates.mjs` كله إضافي (وسوم head، sitemap، manifest)، و`build.mjs` بيضيف خطوة.
4. **`comments`** — آخر واحد: أساس أقدم، 1153 ملف محتوى، Worker + D1، و179 سطر CSS في آخر الملف. حلّه في الآخر بيخليك شايف كل حاجة فوق بعض.

لو حد فضّل العكس (comments الأول عشان أساسه القديم)، ده شغال كمان، بس بيخلي مراجعة الـCSS أصعب: تعارضات آخر الملف هتبقى مع 3 برانشات في نفس الوقت.

## التعارضات المتوقعة وطريقة حلها

### `src/templates.mjs` — دالة `readerPanel` (منطقة `.picons`) — **مؤكد**

- `hillclimb/reader`: بيشيل بلوك `.picons` كله (5 أزرار: التالي/الرئيسية/الفصول/داكن/السابق) ويحط مكانه صندوق «معاينة» (`pbox--preview`)، وكمان بيلم «ألوان الأزرار والنص» جوه `<details>`.
- `hillclimb/typography`: بيشيل سطر `<button id="pico-dark">` بس.
- `comments`: بيلف ترتيب التالي/السابق حوالين نفس الأزرار (بيسيب `pico-dark` مكانه).

الحل: **خد نسخة `hillclimb/reader`** (الصندوق بقى «معاينة»). لو `reader` مش هيتدمج، خد نسخة `typography` (من غير `pico-dark`) وحافظ على ترتيب `comments`.
**تنبيه للمستخدم:** بعد `reader` صف الأيقونات كله بيختفي، يعني التبديل السريع للوضع الغامق مش موجود خالص مش بس مكرر — القرار اللي مستنيينه منه بيخص الحالتين.

### `public/sw.js` — `prepublish/audit` × `comments` — **مؤكد**

- `audit`: +6 سطور جوه `SHELL_URLS` (سطر ~12)، +3 في `fetch` (~194)، وتعديل في ~208.
- `comments`: +1 سطر جوه `SHELL_URLS` (~11)، +2 في `fetch` (~177).

الإدخالين في نفس المكان تقريبًا → تعارض. الحل: خد الاتنين — `SHELL_URLS` لازم تحتوي مسارات الـaudit (`/offline.html`، الأيقونات) ومسار التعليقات/الـWorker، وبلوكات `fetch` تتجمع بالترتيب مع الحفاظ على منطق الأوفلاين.

### `public/assets/css/style.css` — **مرجّح**

- `typography`: بلوك `.novel-card__title` (~1393) والـmedia query بتاعته (~1417). مفيش برانش تاني بيلبس نفس السطور → المفروض ينزل نضيف.
- `hillclimb/reader`: سطر 916 + إضافة 31 سطر عند ~2328 + 94 سطر في آخر الملف (~2982).
- `prepublish/audit`: سطر 2339 + 9 سطور عند ~2924.
- `comments`: 179 سطر في آخر الملف (~2918) + تعديل `padding-inline` بتاع الهيدر + بلوكات `--head-max`/`.wrap` (شوف التحذير فوق).

التعارض المتوقع كله في **آخر الملف** (إضافات الـ3 برانشات فوق بعض). الحل: خلّي كل الأقسام، ورتّبها بالأرقام اللي في تعليقات العناوين (`/* 19) ... */`) من غير تكرار، وأي تعارض في `--head-max` أو `.wrap` أو `.chip-row` → **نسخة `final`**.
كامّل مراجعة `.chip-row` بعد الدمج: قاعدة اللف بتاعة الدورة 4 لازم تفضل موجودة، والقناع (`mask-image`) لازم يفضل متشال جوه الـmedia query.

### `build.mjs` — `prepublish/audit` × `comments`

`audit` بيعدّل السطر 10 و150 وبيضيف 22 سطر عند ~202 (sitemap). `comments` بيضيف سطر واحد عند ~133 (البصمة `stamp`). مفيش تعارض نصي متوقع، بس راجع إن البصمة بتشمل `comments.js` و`sw.js` بعد الدمج، وإلا الكاش هيقدّم نسخة قديمة.

### `dist/`

`comments` فيه `dist` مبني بالكامل (1173 ملف). **ممنوع دمج `dist`** — بيتولد بالـActions من `build.mjs`. بعد كل دمج: `git checkout -- dist` أو إعادة بناء محليًا، والكوميت النهائي من غير `dist`.

### ملفات مالهاش تعارض بس محتاجة قرار

- `data/novels/*` + `data/novels.json` + `translation-guides/*` في `comments`: 1153 ملف محتوى. لو المحتوى ده ليه مسار نشر تاني، افصله في برانش محتوى بدل ما يختلط بدمج التعليقات.
- `public/_worker.js` (comments) مع `public/_headers` + `public/robots.txt` (audit): ملفات Cloudflare مختلفة، بس اتأكد إن الـWorker بيحترم الهيدرز (CSP) اللي الـaudit بيضيفها.
- `public/assets/js/reader.js`: `hillclimb/reader` بس.

## فحوصات بعد كل خطوة دمج

1. `node build.mjs` يخلص من غير أخطاء (بيتحقق من المسارات المطلقة ومن ممنوعات الـCSP).
2. `grep -n "head-max" public/assets/css/style.css` → موجود، و`grep -n "flex-wrap: wrap" ... | grep -A2 chip-row` → قاعدة اللف موجودة.
3. `grep -c "pico-dark" src/templates.mjs` → صفر (أو مش موجود خالص لو `reader` اتدمج).
4. صور 390 و1440، فاتح وغامق، لصفحة المكتبة وصفحة القارئ واللوحة: `overflowX = 0`، وعناوين الكروت مش متقصّة (3 سطور)، وبيانات الفصل أكبر وأوضح.
5. `grep -rn "TODO\|<<<<<<<" src public build.mjs` → مفيش أثر دمج.

## ملاحظات مفتوحة من الدورة 5

- **صف التصنيفات التاني (ملاحظة 4):** مقدرتش أعيد إنتاجها. عند 1440، فاتح وغامق، الحد الأيمن لأول شريحة في السطر الأول = أول شريحة في السطر التاني (1270px، فرق 0px)، ومفيش overflow. محتاجين صورة المحكم أو عرض الشاشة اللي بيحصل عنده.
- **التبديل السريع للوضع:** شيلنا أيقونة «داكن» المكررة. القرار لو المستخدم عايز تبديل سريع راجع له.
- **الموبايل:** العناوين بقت 3 سطور على 390 كمان (0 من 12 متقصّة بعد التغيير، كانت 4).
- مفيش اختبار على جهاز حقيقي في الدورة دي، ومفيش قياس Lighthouse/PSI.
