# إعداد المشروع (لأي وكيل بيشتغل على الريبو)

## الفروع
- `main` = النسخة اللي على الموقع. أي حاجة توصل `main` المفروض تكون جاهزة للنشر.
- `content/synopses` = فرع محتوى اتدمج خلاص (متفرّعش منه، سيبه للتاريخ).
- شغل جديد: فرع قصير (`content/...` أو `ui/...`) وبعده merge على `main`.

## التشغيل
```bash
node build.mjs      # يبني dist/ من data/ + public/
node preview.mjs    # سيرفر محلي على http://127.0.0.1:4173
```
مفيش dependencies غير wrangler للنشر (`npm i` بيجيبها).

## النشر (Cloudflare Pages — project: abdonovel)
النشر مش مربوط بالريبو؛ بيتم من نسخة محلية:
```bash
CLOUDFLARE_API_TOKEN="<التوكن>" npx wrangler pages deploy dist --project-name abdonovel --branch main
```
- لازم `--branch main`، وإلا النشر بيطلع preview والموقع بيفضل زي ما هو.
- التوكن في الـvault باسم «Cloudflare API Token». كلمة سر الموقع في الـvault باسم «Salma site (salma-7dt.pages.dev)»، ومتخزنة كمان كـenv var في مشروع Pages باسم `SITE_PASS`.
- **التعليقات** (Worker + D1) شغالة على مسار `/api/*` عن طريق بروكسي في `_worker.js`. عشان تشتغل على الموقع لازم:
  - الـWorker `abdonovel-comments` يكون متشغّل،
  - وفي إعدادات مشروع Pages: `COMMENTS_API` = رابط الـWorker، `COMMENTS_KEY` = نفس `SITE_KEY` بتاعه.
  - الخطوات كاملة + الموديريشن + التكلفة في `COMMENTS.md`. لو المتغيرات دي مش موجودة، الموقع بيشتغل عادي والتعليقات بس بتقول «مش متظبطة لسه».

## المحتوى
- `data/novels.json` = بيانات الروايات (العنوان، المؤلف، الوصف/النبذة، لون الغلاف، الفصول، `originalTitle`).
- `data/novels/<slug>/ch-NNN.json` = فقرات الفصل (`{"break": true}` = فاصل مشهد).
- `data/novels/<slug>/glossary.json` = مصطلحات الرواية المترجمة. **اقرأه قبل أي فصل جديد.**
- نص المؤلف/المترجم ما يتعدّلش؛ التحويل من txt لـJSON بس (ترويسة الملف وجدول المصطلحات وملاحظة المؤلف بره الفصل).
- `archive/` = شغل متشال من الموقع (زي «الترتيب») — للتاريخ، مش بيتبني.

## قواعد ثابتة
- مفيش طلبات خارجية من الصفحات، مفيش تحليلات، والموقع كله ورا تسجيل دخول.
- أرقام غربية (0-9) في الواجهة.
