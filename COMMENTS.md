# التعليقات — Cloudflare Worker + D1

تعليقات تحت كل فصل: اسم مستعار + نص، رد على تعليق (مستوى واحد)، وعدّاد على كارت الفصل.
مفيش تسجيل دخول ومفيش حسابات — أي حد جوّه الموقع (اللي معاه كلمة السر) يقدر يعلّق.

## الشكل

```
المتصفح ──/api/comments──▶  _worker.js (Cloudflare Pages)
                              ├─ بيتأكد من جلسة الدخول (كوكي الموقع)
                              ├─ بيحوّل الطلب للـWorker بمفتاح مشترك + IP الزائر
                              └─ مفيش أي طلب من الصفحة لسيرفر برّه الموقع (الـCSP زي ما هو)

                            Worker: abdonovel-comments ── D1: abdonovel-comments
```

ليه بروكسي؟ لأن الموقع كله ورا قفل، والـCSP فيه `connect-src 'self'` و`form-action 'none'`،
والقاعدة الثابتة في المشروع «مفيش طلبات خارجية من الصفحات». فالواجهة بتكلّم `/api/...`
على نفس أصل الموقع، والـWorker نفسه مش بيتنادى من المتصفح مباشرة.

## الملفات

| الملف | إيه فيه |
|------|---------|
| `worker/src/index.js` | الـAPI: قراءة، نشر، ردود، إبلاغ، حدود المعدّل |
| `worker/schema.sql` | جداول D1 (`comments` + `comment_reports`) |
| `worker/wrangler.toml` | إعدادات الـWorker وربط الـD1 |
| `public/_worker.js` | بروكسي `/api/*` + قفل الموقع زي ما هو |
| `public/assets/js/comments.js` | الواجهة: نشر، رد، إبلاغ، عدّاد |
| `src/templates.mjs` | صندوق التعليقات + العدّاد على كارت الفصل |
| `tools/comments/test.mjs` | اختبارات الـAPI من غير أي مكتبات |

## المسارات

| المسار | إيه بيعمل |
|--------|-----------|
| `GET /api/comments?novel=<slug>&chapter=<n>` | تعليقات الفصل: الرئيسية الأحدث الأول، والردود تحت كل تعليق |
| `GET /api/comments/counts?novel=<slug>` | عدد التعليقات لكل فصل (للعدّاد على الكروت) |
| `POST /api/comments` | تعليق جديد `{novel, chapter, name, body, parent_id?}` |
| `POST /api/comments/report` | إبلاغ عن تعليق `{id}` |

كل الردود JSON، و`status` بتاع التعليق `published` أو `hidden`.

## الإعداد مرة واحدة (بعد موافقة صاحب الموقع)

```bash
cd worker

# 1) قاعدة البيانات
npx wrangler d1 create abdonovel-comments
#    بينطبع database_id — حطّه في worker/wrangler.toml مكان PUT_DATABASE_ID_HERE

# 2) الجداول
npx wrangler d1 execute abdonovel-comments --remote --file=schema.sql

# 3) الأسرار
npx wrangler secret put SITE_KEY    # مفتاح طويل عشوائي: openssl rand -hex 32
npx wrangler secret put IP_SALT     # نص عشوائي تاني، لبصمة الجهاز

# 4) النشر
npx wrangler deploy
#    بيطبع رابط زي https://abdonovel-comments.<الحساب>.workers.dev

# 5) في إعدادات مشروع Pages (abdonovel ← Settings ← Variables):
#    COMMENTS_API = رابط الـWorker اللي طلع في الخطوة 4
#    COMMENTS_KEY = نفس قيمة SITE_KEY
#    (SITE_PASS موجود من قبل كده)
```

بعد كده أي نشر عادي للموقع (دمج على `main`) بيشغّل التعليقات.
لو `COMMENTS_API` مش متظبط، الصفحة بتشتغل عادي وصندوق التعليقات بيقول
«التعليقات مش متظبطة على السيرفر لسه» — مفيش أي حاجة بتقع.

## التكلفة

الخطة المجانية كفاية بمسافة كبيرة:

- **Workers Free**: 100,000 طلب في اليوم. كل زيارة فصل بتعمل طلب واحد أو اتنين.
- **D1 Free**: 5 مليون قراءة صف في اليوم، 100 ألف كتابة في اليوم، 5 جيجا تخزين.
  التعليق الواحد أقل من كيلوبايت، وكل نشر تعليق = كتابة واحدة.
- مفيش كروت ولا اشتراك مطلوب.

## الموديريشن

التعليق بيظهر على طول (زي ما اتطلب)، وفيه زر «إبلاغ» — الإبلاغ مش بيخفي حاجة،
بس بيزوّد عدّاد `reports` على التعليق عشان تشوفه.

```bash
# آخر التعليقات اللي اتبلّغ عنها
npx wrangler d1 execute abdonovel-comments --remote --command "SELECT id, novel_slug, chapter_slug, author_name, body, reports, created_at FROM comments WHERE reports > 0 AND status = 'published' ORDER BY reports DESC, id DESC LIMIT 50"

# إخفاء تعليق (بيختفي من القايمة والعدّاد على طول)
npx wrangler d1 execute abdonovel-comments --remote --command "UPDATE comments SET status = 'hidden' WHERE id = 123"

# رجّعه تاني
npx wrangler d1 execute abdonovel-comments --remote --command "UPDATE comments SET status = 'published' WHERE id = 123"

# امسحه خالص (مع ردوده)
npx wrangler d1 execute abdonovel-comments --remote --command "DELETE FROM comment_reports WHERE comment_id = 123; DELETE FROM comments WHERE parent_id = 123; DELETE FROM comments WHERE id = 123"
```

الردود على تعليق مخفي مش بتظهر (مفيش ردود معلّقة في الهوا).

## الحدود والحماية

- 15 ثانية بين تعليق وتعليق، 8 تعليقات في الساعة، 30 في اليوم — لكل جهاز.
- الاسم 2–24 حرف، النص 2–800 حرف، وأقصى رابطين في التعليق.
- الـIP الخام مش بيتخزن ولا بيترجع: بصمة SHA-256 مع ملح سري (`IP_SALT`).
- النص بيتخزن زي ما اتكتب، وبيتعرض بـ `textContent` — يعني `<script>` بتظهر نص عادي.
  الـWorker بيرجّع JSON بس، ومفيش أي `innerHTML` في الواجهة.
- الـWorker بيرفض أي طلب من غير هيدر `X-Site-Key` الصح.
- التهريب/التحقق بيحصل في السيرفر، والواجهة بتعرض رسايل الخطأ اللي راجعة منه.

## الاختبار

```bash
# اختبارات الـAPI: بتشغّل كود الـWorker الحقيقي على D1 محلي (node:sqlite، مفيش مكتبات)
node tools/comments/test.mjs

# اختبار يدوي كامل محليًا:
cd worker && npx wrangler dev --local    # الـAPI على 8787
# وفي تيرمنال تاني: شغّل الموقع محليًا وخلّي /api يروح للـWorker
```

## حاجات مش موجودة بقصد

- **مفيش حذف/تعديل من الزائر**: التعليق بعد نشره مبيتعدلش ومبيتمسحش من صاحب الموقع بس.
- **مفيش إشعارات**: مفيش إيميل ولا push لما يوصل تعليق.
- **مفيش عدّاد إعجابات** ولا ترتيب بالأفضل — الترتيب زمني.
