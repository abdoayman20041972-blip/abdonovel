# تعارضات القواميس — المسح الشامل والقرارات (18 ديسمبر 2026)

فحص على 12 رواية: **2287 صف قاموس** من `data/novels/*/glossary.json` و`translation-guides/*/glossary.md`، والعدّ النصي على متن كل رواية.

الأداة: `node scripts/check-glossary-conflicts.mjs` — بترجع exit 1 لو فيه تعارض مش في `scripts/glossary-allowlist.json`.

**تصحيح مهم:** أول نسخة من الفحص كانت بتجمّع الصفوف عبر كل الروايات مع بعض، فطلّعت 15 «تعارض» وهمي بين روايتين مختلفتين. الفحص بقى معزول لكل رواية، والقايمة الصح **40 تعارض** مش 55.

## ١) اتنفذ — 12 قرار (المعتمد هو الغالب المنشور، والصفوف اتوحّدت)

| الرواية | المصطلح | قبل | بعد | المواضع اللي اتصلحت في المتن |
|---|---|---|---|---|
| cleaver-of-sin | Radiant Crownstar Life Rank | «رتبة كراون ستار المشعّة» (0) | «راديانت كراون ستار» (3) | — (النص كان سليم) |
| cleaver-of-sin | Radiant sub-Life Rank | «الرتبة الفرعية المشعّة» (0) | «الرتبة الفرعية راديانت» (2) | — |
| cleaver-of-sin | Great Elders / Grand Elders | صفين منفصلين | صف واحد «الشيوخ الكبار» | — (المصدر: Great Elders في 1292 · 1311 · 1333) |
| crazy-lich | Beifeng | «بيفينغ» (20) | «بيفنغ» (42) | 20 موضع في 5 فصول |
| crazy-lich | Fire Elemental God | «إله العناصر النارية» (1) | «إله عنصر النار» (5) | 1 (ف44) |
| primordial-wars | ground komodo | «الكومودو الأرضي» (1) | «كومودو أرضي» (7) | — (الموضع الوحيد تعريف سليم في جملة) |
| regressor-tale | Record of Gazing Cultivation… | بدون «في» (0) | «سجل التأمل في الزراعة وتجاوز فنون القتال» (25) | — |
| sovereign-of-judgment | colonize | «استعمار» (28) | «استيطان» (95) | 28 موضع في 12 فصل |
| sovereign-of-judgment | Recovery Potion | «جرعة استشفاء» (2) | «جرعة الاستشفاء» (2) | 2 (ف31 · ف41) |
| sovereign-of-judgment | Karma Blade | «نصل الكارما» (0) | «نصلة الكارما» (27) | — |
| sovereign-of-judgment | guardian trait | «سمة حارس» (1) | «سمة الحارس» (1) | — |
| sss-awakening | High Rank Species | «نوع من الرتبة العليا» | «من الرتبة العليا» (18) | 2 — تسمية قوس النظام في ف422 بس |
| worlds-end-keyword | Five Sects, Three Gates… | صف بدون فواصل (0) | الصيغة المنشورة بالفواصل (1) | — |

**كل قرار متسجّل في review-log الرواية المعنية** (وحكاية المتراجع في `linguistic-log.md`).

## ٢) مؤجل — martial-unity (3)

| المصطلح | الحالة |
|---|---|
| Beyondness | المعتمد «بيوندر» (قرار 18 ديسمبر). الصف في glossary.md:18 لسه «بيوندية» والنص فيه 10 مواضع «بيوندية» — مش هنلمسهم غير لما ترفع الإيقاف. |
| esoteric matter | «مادة باطنية» (2) مقابل «المادة الباطنية» (2) — التعريف أرجح. |
| Arakai Web Civilization | «حضارة شبكة الأراكي» (1) مقابل «حضارة شبكة أراكاي» (1) — بدون «ال» أرجح. |

## ٣) طلعت مش تعارض لما الفحص اتفصل لكل رواية (3)

| البند | الحقيقة |
|---|---|
| Apocalypse | kidnapped-dragons = «القيامة»، وsss-awakening = «النهاية» (بقرار مسجّل هناك). روايتين مختلفتين، مفيش تعارض. |
| Retribution | regressor-tale = «الجزاء» (216)، وsovereign-of-judgment = «القصاص» (خاصية في الرواية دي). روايتين مختلفتين. |
| dantian | sovereign = «الدانتان» في صفّين متسقين، وworlds-end = «الدانتيان». مفيش تعارض داخل أي قاموس. |

## ٤) 23 تعارض مسموح بيهم في allowlist (كل واحد بسببه)

| الرواية | الاتجاه | المفتاح | السبب |
|---|---|---|---|
| cleaver-of-sin | AR→EN | التلاعب المكاني | نفس المصطلح، صف تاني مضاف له «(Morgana)» كتمييز. |
| deep-sea-embers | AR→EN | البلوط الابيض | ٣ صفوف مكررة بنفس المصطلح — تكرار مش تعارض. |
| martial-unity | EN→AR | manifold | معنيين مختلفين بقصد: «المتشعب» = البناء، «نسيج» = نسيج المكان/الحضارة. |
| sovereign-of-judgment | EN→AR | eyes of distinction | الصف التاني شرح ألوان مش صف مصطلح. |
| sss-awakening | AR→EN | الاراده | نفس المصطلح، صف فيه «(within mana)» كتمييز. |
| cleaver-of-sin | AR→EN | النسخ | Versions (داميان) / clones (أزارون) — كيانين مختلفين، والعربي واحد عن قصد. |
| cleaver-of-sin | AR→EN | امبراطوريه ڤيلكارين | Velkarin / Velkrian — العربي ثابت 14. |
| cleaver-of-sin | AR→EN | نازارك | Nazark / Nazak — العربي ثابت 11. |
| cleaver-of-sin | AR→EN | وارغريف | Wargrief / Wargrave — العربي ثابت 173. |
| crazy-lich | AR→EN | اله الموت اير | Death God Ayer / God of Death Ayer — العربي ثابت 7. |
| deep-sea-embers | AR→EN | الاباده العظمي | the Great Annihilation / Great Annihilation — أداة تعريف بس. |
| deep-sea-embers | AR→EN | كاتدراييه العاصفه | Storm Cathedral / Cathedral of the Storm — العربي ثابت 102. |
| martial-unity | AR→EN | بيوندر | Beyonder / Beyondness — القاموس نفسه بيقول Beyondness = بيوندر (ممنوع البيوندية). **موقوف لحد قرارك**. |
| primordial-wars | AR→EN | جراب جلد | animal skin bag / hide bag — العربي ثابت 9. |
| regressor-tale | AR→EN | مدينه سوكيونغ | Seokyung / Seokyeong — العربي ثابت 45. |
| sovereign-of-judgment | AR→EN | تحالف الجناح المشتعل | Blazing / Flame Wing — العربي ثابت 26. |
| sovereign-of-judgment | AR→EN | جمعيه الرفاق في السلاح | Association / Alliance — العربي ثابت 14. |
| sovereign-of-judgment | AR→EN | حديقه يوييدو | Yeouido / Yeoido — العربي ثابت 5. |
| sovereign-of-judgment | AR→EN | موهلات السيد | صياغتين إنجليزي لنفس المصطلح. |
| sss-awakening | AR→EN | الامكانات الجينيه | Gene Potentials / Gene Potential — مفرد/جمع. |
| worlds-end-keyword | AR→EN | تحالف حفظ السلام | Coalition / Alliance — العربي ثابت 63. |
| worlds-end-keyword | AR→EN | حراس التنين الطاير | Flying Dragon Guards / Feilong Guards — العربي ثابت 2. |
| worlds-end-keyword | AR→EN | لسان الفتنه | Tongue of Discord / Tongue of Right and Wrong — العربي ثابت 7. |
