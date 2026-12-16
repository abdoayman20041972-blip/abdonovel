# النشر على الموقع — دليل التشغيل

الموقع: https://abdonovel.pages.dev
الريبو: `abdoayman20041972-blip/abdonovel` (خاص) — الفرع `main`
البناء والنشر: GitHub Actions (`.github/workflows/deploy.yml`) بيشغّل `node build.mjs` ويرفع `dist` على Cloudflare Pages. أي push على `main` بينشر تلقائيًا.

## 1) التوكن (سر — متكتبهوش في أي ملف ولا رسالة)

- مكانه: `/home/sandbox/.vault/github-token-write-8ffe73/password` في **صندوق العمل** (الـsandbox اللي فيه `/workspace` و`/downloads`)، ملف بصلاحيات 600.
- مش متغير بيئة، ومش في الريبو.
- الاستخدام:
  ```bash
  TOK=$(cat /home/sandbox/.vault/github-token-write-8ffe73/password)
  URL="https://x-access-token:$TOK@github.com/abdoayman20041972-blip/abdonovel.git"
  ```
- لو الملف مش موجود في الساندبوكس بتاعك: **متخمّنش ومتعملش توكن جديد**. بلّغ اللي كلّمك واطلب منه يوفّر الوصول.

## 2) تجهيز نسخة شغل

```bash
git clone --depth 1 --single-branch --branch main "$URL" /workspace/pub
cd /workspace/pub
```
لو عندك نسخة قديمة: `git fetch "$URL" main && git reset --hard FETCH_HEAD` قبل كل دفعة.
لو ظهر خطأ `inflate: data stream error` أو `not a valid object`، الـ`.git` اتلف (غالبًا fetch اتقطع): اعمل clone جديد في مجلد تاني بدل ما تحاول تصلّحه.

## 3) نشر فصول جديدة

الملفات بتنزل في `/downloads/` بأسماء زي `dse-ch-771-reviewed-<hash>.json` (صيغة الملف: `{number, title, paragraphs:[...]}`).
من جذر الريبو:

```bash
node tools/publish/publish.mjs deep-sea-embers '[[771,"dse-ch-771-reviewed-1a2b3c4d"],[772,"dse-ch-772-reviewed-5e6f7a8b"]]'
```

السكربت بيطبع لكل فصل: الرقم | العنوان | عدد الفقرات، وفي الآخر: عدد فصول الرواية، المدى، والفراغات، وإجمالي فصول الموقع. **لو طلع `gaps` غير `none` يبقى فيه فصل ناقص — متكملش قبل ما تحله.**
الإجمالي اللي بيطبعه لازم يزيد بعدد الفصول اللي ضفتها.

بعدها لازم تحدّث تاريخ الرواية (السكربت مش بيعملها):

```bash
node -e "const fs=require('fs');const p='data/novels.json';const d=JSON.parse(fs.readFileSync(p,'utf8'));const n=d.novels.find(x=>x.slug==='deep-sea-embers');n.updated=new Date().toISOString().slice(0,10);fs.writeFileSync(p,JSON.stringify(d,null,2)+'\n');"
```

## 4) استبدال فصل منشور (تصحيح)

```bash
node tools/publish/fix.mjs deep-sea-embers '[[603,"dse-ch-603-fix4-e94d625e"]]'
```
بيحافظ على تاريخ نشر الفصل القديم، وبيطبع مقارنة عدد الفقرات قبل/بعد لكل فصل:
`check 603 | paragraphs old/new: 43 / 43 ok`. أي `MISMATCH` لازم يتبلّغ لصاحب الطلب قبل النشر (ممكن يكون الفرق مقصود زي حذف فاصل، لكن لازم يتقال).

## 5) الرفع

```bash
git add -A data
git commit -q -m "نشر جمرات 771-780"
git push "$URL" HEAD:refs/heads/main
```
لو `index.lock` موجود: `rm -f .git/index.lock`.
**ارفع بعد كل دفعة، مش في الآخر** — أي حاجة في الساندبوكس بتضيع.

## 6) التأكد إن النشر نجح

```bash
sleep 90
curl -s -H "Authorization: Bearer $TOK" \
  "https://api.github.com/repos/abdoayman20041972-blip/abdonovel/actions/runs?per_page=1" \
  | jq -r '.workflow_runs[] | .head_sha[0:7]+" "+.status+"/"+(.conclusion//"-")'
```
لازم تشوف `<sha> completed/success`. Actions بتاخد عادة 60–120 ثانية.

تحقق لايف (الموقع محمي بباسورد؛ الباسورد في الفولت: `/home/sandbox/.vault/salma-site-salma-7dt-pages-dev-4f0cec/password`):

```bash
cd /tmp && PW=$(cat /home/sandbox/.vault/salma-site-salma-7dt-pages-dev-4f0cec/password)
curl -s -c jar.txt -o /dev/null -X POST "https://abdonovel.pages.dev/login" --data-urlencode "password=$PW"
curl -s -b jar.txt -o /dev/null -w "%{http_code}\n" "https://abdonovel.pages.dev/novel/deep-sea-embers/771/"
```
ملاحظات: مسار الفصل بيستخدم **الرقم المخزّن** (`/novel/<slug>/<الرقم المخزّن>/`) والرقم المعروض في الواجهة 1..n. وCDN ممكن يرجع 404 لدقيقة بعد النشر — أعد الطلب قبل ما تحكم إن الفصل ناقص.

## 7) التعليقات (Worker + D1)

التعليقات مش جزء من نشر الصفحات: ليها Worker وقاعدة D1 لوحدهم، والموقع بيكلمهم عن طريق `/api/*`.
الإعداد مرة واحدة بس، والخطوات كاملة في `COMMENTS.md`. لو المستخدم وافق على نشر التعليقات:

```bash
cd worker
npx wrangler d1 create abdonovel-comments          # حط الـdatabase_id في wrangler.toml
npx wrangler d1 execute abdonovel-comments --remote --file=schema.sql
npx wrangler secret put SITE_KEY
npx wrangler secret put IP_SALT
npx wrangler deploy
```

وبعدين في مشروع Pages: `COMMENTS_API` = رابط الـWorker، و`COMMENTS_KEY` = نفس قيمة `SITE_KEY`،
وبعدها **Retry deployment** عشان المتغيرات تتفعّل.

## 8) قواعد ثابتة

- **إصلاحات المراجعة بتتنشر على طول.** طلب صاحب الموقع (16 ديسمبر 2026، 5:09 ص): «إصلاحات الروايات بتتنشر على طول بعد المراجعة». يعني بعد ما المراجعة تخلص والتصحيحات تتطبّق وتتفحص، بتتعمل كوميت وتترفع من غير استئذان تاني.
- كلمة «انشر» بتفضل مطلوبة في حالتين بس: (1) التعديل جاي من مصدر برّه مش من مراجعة جوه الريبو، (2) تغيير كبير في البنية (إضافة/حذف فصول، تغيير روابط أو بيانات رواية).
- لو وصل ملفين لنفس الفصل بتصحيحات مختلفة: متختارش — بلّغ وحمّل النسخة النهائية.
- بعد كل دفعة بلّغ: رقم الـcommit، حالة Actions، إجمالي الفصول، وتأكيد لايف لأول وآخر فصل.

## 9) أرقام مرجعية (16 ديسمبر 2026)

- إجمالي الموقع: 1371 فصل · 12 رواية. جمرات الأعماق: 770 فصل (1–770 بدون فراغات).
- روايات تانية وأرقامها المخزّنة مختلفة عن المعروضة (مثال: `martial-unity` مخزّن 4775–4777 ومعروض 1–3).
