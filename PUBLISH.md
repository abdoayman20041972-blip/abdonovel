# النشر على الموقع — دليل التشغيل

الموقع: https://abdonovel.pages.dev
الريبو: `abdoayman20041972-blip/abdonovel` (خاص) — الفرع `main`
**النشر بقى من GitHub Actions** (`.github/workflows/deploy.yml`): أي push لـmain بيعدّي على البوابات (review-gate + preflight) وبعدين ينشر. مفيش نشر يدوي بـwrangler — ناشر واحد بس عشان البصمة تبقى ليها معنى. الخطوات:

```bash
npx wrangler d1 execute abdonovel-comments --remote --file=worker/schema-settings.sql   # مرة واحدة: جداول الإعدادات والموضع
node tools/publish/preflight.mjs          # بوابة: أسرار + lint + تستات + بناء + جرد العلامات
node tools/publish/deploy.mjs              # فحص قبل الدفع: يرفض لو البصمة -dirty أو الشجرة موسخة
git push origin HEAD:main                 # GitHub Actions هي اللي بتنشر (deploy.yml) — مفيش wrangler بالإيد
node tools/publish/verify-live.mjs        # بعد ما الـrun يخلص: اللايف على نفس الكوميت؟
```

التوكن (`CLOUDFLARE_API_TOKEN` بـPages: Edit) بقى في GitHub Secrets بتاع الريبو، والـworkflow هو اللي بيستخدمه. مفيش توكن في الـvault ولا في الريبو. لو الـrun فشل: البلاغ لصاحب المهمة، ومفيش نشر بالإيد.

## 0) بوابة إلزامية قبل أي بناء: `skip-worktree`

أي وكيل بيبني الموقع من clone ضيق (sparse checkout) لازم يتأكد من الاتنين دول **قبل** `node build.mjs`:

```bash
git status --porcelain        # لازم يطلع فاضي
git ls-files -v | grep '^S'   # لازم يطلع فاضي كمان
```

ليه: الـsparse checkout بيعلّم الملفات اللي بره النطاق بـ`skip-worktree`، وده بيخلي git **مش بيكتب نسخ الكوميت الجديد على القرص ولا بيبلّغ عن الفرق**. النتيجة: الشجرة بتبان نضيفة وهي فعليًا بنسخ قديمة، والبيلد بيقرأ من القديم ويكتب `dist` بيرجّع روايات تانية لورا. حصل فعلًا (19 ديسمبر 2026): 4,829 ملف كانوا معلّمين، منهم `build.mjs` نفسه و`data/novels.json` و573 ملف من `data/novels/regressor-tale`.

لو ظهر أي `S`:

```bash
git config core.sparseCheckout false
git ls-files -v | grep '^S' | cut -c3- | xargs -n 300 git update-index --no-skip-worktree
git checkout -- .              # يرجّع الشجرة من الكوميت
git status --porcelain          # لازم يبقى فاضي دلوقتي
```

**قبل أي دفع لـ`dist`:** `git status --porcelain` بعد البيلد لازم يوري تغييرات في الرواية اللي إنت شغال عليها **بس**. لو ظهرت رواية تانية، يبقى البيلد قرأ من شجرة بايظة: **متدفعش، ارمي البيلد وابدأ من الأول** بعد بوابة `skip-worktree` فوق.


## 1) التوكن (سر — متكتبهوش في أي ملف ولا رسالة)

- مكانه: إدخال الـvault باسم **`GITHUB_TOKEN abdonovel`** (توكن fine-grained)، ونسخته في صندوق العمل: `/home/sandbox/.vault/github-token-abdonovel-77d8e4/password` (صلاحيات 600).
- الإدخال القديم `github-token-write-8ffe73` (توكن `ghp_`) **متقفل ومش مستخدم** — متستخدمهوش.
- مش متغير بيئة، ومش في الريبو.
- الاستخدام من غير ما التوكن يظهر في الأمر نفسه (`ps`/history):
  ```bash
  printf '#!/bin/sh\ncat /home/sandbox/.vault/github-token-abdonovel-77d8e4/password\n' > /tmp/askpass.sh
  chmod 700 /tmp/askpass.sh
  export GIT_ASKPASS=/tmp/askpass.sh GIT_TERMINAL_PROMPT=0
  git clone https://github.com/abdoayman20041972-blip/abdonovel.git /workspace/pub
  ```
- لو الملف مش موجود في الساندبوكس بتاعك: **متخمّنش ومتعملش توكن جديد**. بلّغ اللي كلّمك واطلب منه يوفّر الوصول.

## 2) تجهيز نسخة شغل

```bash
git clone --depth 1 --single-branch --branch main "$URL" /workspace/pub
cd /workspace/pub
```
لو عندك نسخة قديمة: `git fetch "$URL" main && git reset --hard FETCH_HEAD` قبل كل دفعة.
لو ظهر خطأ `inflate: data stream error` أو `not a valid object`، الـ`.git` اتلف (غالبًا fetch اتقطع): اعمل clone جديد في مجلد تاني بدل ما تحاول تصلّحه.

## 2.5) نسخ فصول من فرع ترجمة

قبل ما تنسخ أي فصل من فرع (زي `content/worlds-end-*`) لـmain، شغّل بوابة الفصول المحمية:

```bash
node tools/publish/protected-chapters.mjs --ref origin/<الفرع> --slug <slug>
```

بتقارن **كل فصل رقمه ≤ 302** (المستقر على main) بايت-بايت مع `origin/main` — بالرقم من اسم الملف مش بـglob، لأن `ch-0*`/`ch-1*`/`ch-2*` بتسيب `ch-300..302` بره الفحص. وبتقارن كمان مدخلات `novels.json` للفصول دي. أي فرق = وقف، حتى لو «تصحيح» — الفصول دي منشورة ومحمية.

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

**بعد كل دفعة، أكّد من GitHub API — مش من exit code.** حصل في 16 ديسمبر 2026 إن `git push` رجّع **exit code صفر** والكوميتات ما وصلتش، وظهرت رسالة `pack is not a GIT packfile`. الـexit code مش دليل:

```bash
node tools/publish/verify-push.mjs
# ✓ الدفع وصل — الـSHA اللي على GitHub هو نفسه اللي عندك
# ✗ الدفع ماوصلش: الـSHA على GitHub مختلف عن اللي عندك
#   محلي قدام الريموت بـ1 كوميت، ووراه بـ0 كوميت
```

السكربت بيقارن HEAD المحلي بالـSHA بتاع `main` من `api.github.com` (بياخد التوكن من الـvault). لو طلع `✗`: متكمّلش، أعد الدفع، ولو الرسالة اتكررت اعمل كلون جديد — `.git` ممكن يكون اتلف.
**ارفع بعد كل دفعة، مش في الآخر** — أي حاجة في الساندبوكس بتضيع.

## 6) التأكد إن النشر نجح

```bash
sleep 90
curl -s -H "Authorization: Bearer $TOK" \
  "https://api.github.com/repos/abdoayman20041972-blip/abdonovel/actions/runs?per_page=1" \
  | jq -r '.workflow_runs[] | .head_sha[0:7]+" "+.status+"/"+(.conclusion//"-")'
```
لازم تشوف `<sha> completed/success`. Actions بتاخد عادة 60–120 ثانية.

**الفحص اللي بيمسك «اللايف متأخر عن الريبو»** (حصل فعلًا: اللايف سبق الريبو بكوميتين ومحدش لاحظ). كل صفحة بتحمل `data-commit` (بصمة الكوميت وقت البناء) و`data-stamp` (بصمة الأصول):

```bash
node tools/publish/verify-live.mjs
# ✓ اللايف مطابق للريبو (كوميت + بصمة أصول)
# ✗ اللايف مش على نفس الكوميت (فرق 6ab2e1d27 ≠ 2dc508dfa)
```

بياخد كلمة السر من الـvault بنفسه (`/home/sandbox/.vault/salma-site-salma-7dt-pages-dev-4f0cec/password`)، بيدخل، بيقرا الصفحة الرئيسية وصفحة فصل، وبيرجع كود خروج غير صفر لو فيه فرق. لو الصفحة مفيهاش `data-commit` خالص، النسخة المنشورة أقدم من الفحص نفسه.

تحقق لايف يدوي (نفس الكلمة):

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

## 10) قبل أي إعادة بناء لفرع: جرد إجباري

**القاعدة:** أي إعادة بناء لفرع (يعني بدل ما تدمج، تبدأ فرع جديد من فرع تاني وتنقل عليه تعديلات) **لازم** يسبقها جرد، وإلا شغل أبعاد كاملة بيضيع وهو ساكت. حصل فعلًا في 16 ديسمبر: فرع اتبنى فوق main الجديد ونُقلت عليه تعديلات بعد واحد بس، فضاع منه **12 كوميت أمان + 7 كوميتات أداء**، والفرع كان قريب يتنشر بلا رؤوس حماية ولا CSRF ولا أي تحسين أداء.

### خطوة 1 — `git cherry` على كل الفروع

```bash
for b in hc2/code hc2/security hc2/performance; do
  echo "== $b"; git cherry -v HEAD origin/$b | grep '^+'
done
```

أي سطر بيبدأ بـ`+` = كوميت مش موجود في الفرع الحالي. **بس متعتمدش على دي لوحدها**: الكوميت اللي بيتطبق يدوي (بحل تعارض) بياخد patch-id مختلف، فبيظهر `+` وهو موجود فعلًا.

### خطوة 2 — جرد العلامات الوظيفية (ده الحكم النهائي)

| العلامة | الأمر | المتوقع |
|---|---|---|
| رؤوس الأمان | `grep -c strict-transport-security dist/_worker.js` | 1 |
| مسح الكاش عند الخروج | `grep -c "pathname === '/logout'" public/sw.js` | 1 |
| حارس إعادة التوجيه | `grep -c opaqueredirect public/sw.js` | 1 |
| فهرس الفصول عند الفتح | `grep -c sheetIndexJson src/templates.mjs` | 2 |
| أغلفة AVIF | `ls public/covers/thumbs/*.avif \| wc -l` | 12 |
| `picture` للأغلفة | `grep -c coverPicture src/templates.mjs` | 2 |
| دمج استعلامات D1 | `grep -c 'DB.batch' worker/src/index.js` | 1 |
| كاش الأصول سنة | `grep -c immutable public/_headers` | 2 |
| حلقة إشارة الشريحة | `grep -c 'inset 0 0 0 1.5px currentColor' public/assets/css/style.css` | 1 |
| فحص الأسرار | `grep -rIn -E 'ghp_[A-Za-z0-9]{20,}\|github_pat_\|BEGIN .*PRIVATE KEY' --exclude-dir=node_modules --exclude-dir=.git .` | فاضي |

### خطوة 4 — جرد ما بعد الدمج (إجباري بعد أي دمج)

`git` بيعتبر الدمج ناجح لو مفيش تعارض نصّي، حتى لو نسخة الطرف التاني من الملف مسحت شغل الفرع. حصل فعلًا في 16 ديسمبر 2026: دمج `main` (الدخول بجوجل) مع `hillclimb/security-b` ضيّع **3 حاجات** والدليل إنها كانت شغالة:

| اللي ضاع | الدليل | الأثر |
|---|---|---|
| فك الترميز المزدوج في `safeNext` | `?next=/%2F%2Fevil.com` رجع `Location` برّه الموقع | ثغرة إعادة توجيه مفتوحة (اتصلحت في `2129bee98`) |
| دمج استعلامات حدود التعليق | 4 استعلامات للتعليق الواحد بدل 2 | زمن رد أطول (اتصلحت في `60cb103d1`) |
| `DB.batch` في الإبلاغ | رحلتين للقاعدة بدل واحدة | نفس السبب (اتصلحت في `fb5ee31aa`) |

الفحص:

```bash
node tools/publish/merge-audit.mjs --base <merge-base> --branch <الفرع اللي اندمج>
# ✓ مفيش أسطر ضايعة (17 ملف اتفحص)
# ✗ N سطر من الفرع مش موجود في النسخة المدمجة (M ملف)
```

- الأسطر اللي مقصود إنها غايبة بتتسجل في `tools/publish/merge-audit.baseline.txt` (بعد مراجعة كل سطر)، وأي ضياع جديد بيفشل الفحص.
- `dist/` مستثنى لأنها مولّدة (بصمة الأصول بتتغيّر مع كل بناء).
- الفحص ده **بعد** كل دمج، حتى لو الدمج عدّى من غير تعارضات.

### خطوة 3 — التحقق بعد الإرجاع

```bash
node tools/comments/test.mjs   # 37 اختبار
npm run lint
node build.mjs
```

ولو أي علامة صفر: **قف** وارجع الكوميت قبل ما تكمّل.

## 9) أرقام مرجعية (16 ديسمبر 2026)

- إجمالي الموقع: 1371 فصل · 12 رواية. جمرات الأعماق: 770 فصل (1–770 بدون فراغات).
- روايات تانية وأرقامها المخزّنة مختلفة عن المعروضة (مثال: `martial-unity` مخزّن 4775–4777 ومعروض 1–3).

## 11) الرجوع لنسخة سابقة (rollback)

مفيش رجوع بالضغط على زرار في الريبو: النشر بيحصل بـ`wrangler` من `dist`. فالرجوع = تبني كوميت قديم وتنشره.

```bash
node tools/publish/rollback.mjs --list          # النسخ المنشورة على كلاودفلير (محتاج CLOUDFLARE_API_TOKEN)
node tools/publish/rollback.mjs --previous      # خطة الرجوع لكوميت قبل اللي على main — بدون نشر
node tools/publish/rollback.mjs --to <sha>      # خطة الرجوع لكوميت محدد
node tools/publish/rollback.mjs --to <sha> --apply   # ينشر فعلًا
```

السكربت بيعمل بالترتيب: يتأكد إن الكوميت موجود على الريموت → يعمل كلون نضيف في `/tmp` → يبني → يشغّل علامات الجرد (رؤوس الأمان، فهرس الفصول JSON، أغلفة AVIF، الهيدر مش لازق) → **لو أي علامة إلزامية ناقصة بيقف** → يطبع أمر النشر وأمر التحقق.

بعد أي رجوع:

```bash
node tools/publish/verify-live.mjs --expect-commit <sha>
```

- **قاعدة البيانات مش بترجع مع النسخة.** كل تغييرات D1 إضافية (`CREATE TABLE IF NOT EXISTS`) والكود بيتحمل غياب الجداول، فالنشر القديم مش هيكسر.
- النسخ الأقدم من 16 ديسمبر 2026 مفيهاش `data-commit`، فـ`verify-live` هيقول «مفيش data-commit» — ده متوقع مش فشل نشر.
- الرجوع مش بيعمل revert على git: `main` بيفضل على أحدث كوميت، واللايف بس هو اللي بيرجع. لو عايز الريبو يرجع كمان، ده كوميت `revert` منفصل وقرار تاني.

## بوابة `check-glossary-leak` — تعديل للذاكرة (19 ديسمبر 2026)

الأداة `tools/check-glossary-leak.py` كانت بتحمّل **النص الخام وخريطة الإزاحة** لكل فصل في كل الروايات قبل أي فلترة، فالتشغيل على الريبو كله بقى بيتقتل بـ`OOM` (exit 137) بعد ما الريبو كبر.

**التعديل:** `load_novel` بقى بيحتفظ بالـ`ntext` وفهرس الكلمات بس، و`raw`/`idx` بيتقروا من الملف وقت الحاجة عبر `chapter_raw()` بكاش فصل واحد. **مفيش تغيير في أي شرط أو عتبة أو تصنيف.**

**إزاي اتأكدنا إن السلوك ما اتغيّرش:** فيكستشر مؤقت فيه 3 روايات (`sss-awakening` + `sovereign-of-judgment` + رواية `probe` صغيرة) شغّلنا عليه **الأداة القديمة** و**الجديدة** في 3 أوضاع — الافتراضي · `--auto` · `--generic-freq 1000000 --max-spread 100` — والنتيجة **متطابقة بايت-ببايت** في stdout وstderr ونفس exit code، والـJSON متطابق كمان.

**ملاحظة مهمة عن قراءة النتيجة:** السكربت بيرجع **exit 0** حتى لو فيه تسريبات. الحكم على البوابة بيبقى من سطر «مشتبه تسريب: N مصطلح» — أي N أكبر من صفر = البوابة حمرا، مهما كان الـexit code.

## بوابة `check-glossary-leak` — كانت بلا معنى لحد 19 ديسمبر 2026

السكربت كان بيرجع **exit 0 في كل الأحوال**، حتى لو لقى تسريب. فكل تقرير نشر كان بيقول «البوابة خضرا» وهو بيقرا «السكربت اشتغل» — **البوابة ما كانتش بوابة فعليًا**.

**التصحيح (19 ديسمبر 2026):** `main()` بقت ترجع `1` لما يكون فيه مصطلح مشتبه تسريب، و`0` لما يكون نضيف، والسكربت بيمرّر الكود ده بـ`sys.exit(main())`. كمان بيطبع سطر `فشل: N مصطلح مشتبه تسريب` على stderr.

**الحكم من هنا ورايح:** البوابة خضرا **بس** لما يكون `exit code = 0` **و** سطر «مشتبه تسريب: 0 مصطلح». أي رقم أكبر من صفر = مفيش نشر.
