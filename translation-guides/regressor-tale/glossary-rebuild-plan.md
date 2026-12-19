---
id: glossary-rebuild-plan
type: plan
aliases: [خطة إعادة بناء قاموس حكاية المتراجع]
---
# خطة إعادة بناء قاموس `regressor-tale` — مقترح، **مفيش تنفيذ**

> **الحالة:** مستني إشارة البدء. فيه نشر شغال على `main` (دمج `integration/v2` — 570 فصل في ريجريسر بيتغيروا)، فأي تعديل دلوقتي ممكن يعمل تعارض.
>
> **القاعدة الحاكمة:** المتن هو الحكم على القاموس. لو القاموس بيقول صيغة والمتن بيقول صيغة تانية بعدد كبير، يبقى القاموس غلط. الاستثناء الوحيد: دليل من **نص الأصل الإنجليزي** إن المتن هو الغلط — وساعتها يتسجل في عمود «دليل المصدر» وما يتغيّرش.

## الأرقام

| الحاجة | العدد |
|---|---|
| صفوف القاموس الحالية (5 ملفات) | 1352 |
| صفوف هتتغير (مؤكدة) | 6 |
| صفوف محتاجة تأكيد قبل التغيير | 9 |
| صفوف هتتشال (مش موجودة في المتن خالص) | 132 |
| تكرارات بنيوية هتتدمج | 29 |
| شخصيات هتتنقل لملف شخصيات جديد | يُحدَّد في القسم 5 |

## 1) صفوف هتتغير — مؤكدة (المتن هو الحكم)

| # | الصف الحالي (إنجليزي) | العربي الحالي | المقترح | الدليل من المتن | ليه |
|---|---|---|---|---|---|
| 1 | `void shattering (虛空分碎)` | تحطيم الخلاء | تحطيم الفراغ | الفراغ 68 · الخلاء **0** | «الخلاء» مش موجودة في الكتاب كله؛ المتن استقر على «الفراغ» (1971) |
| 2 | `second step before the throne, void shattering` | …تحطيم الخلاء | …تحطيم الفراغ | نفسه | نفس السبب |
| 3 | `emptiness supreme deity (虛空上帝) myeong woon (命運)` | الإله الأعظم للخلاء | الإله الأعظم للفراغ | الفراغ 68 · الخلاء **0** | نفسه |
| 4 | `dance of emptiness` | رقصة الخلاء | رقصة الفراغ | الفراغ 16 · الخلاء **0** | نفسه |
| 5 | `emptiness sword` | سيف الخلاء | سيف الفراغ | الفراغ 142 · الخلاء **0** | نفسه |
| 6 | `radiance hall` | قاعة الإشراق | قاعة الإشعاع | الإشعاع **702** · الإشراق **0** | المتن مستخدم صيغة واحدة بس |

> الصف 6 عنده صف تاني في نفس القاموس بيقول «قاعة الإشعاع» — يعني القاموس بيناقض نفسه، والمتن بيحسم لصالح «الإشعاع».

## 2) صفوف محتاجة تأكيد قبل التغيير (9)

دي صفوف عدد مواضعها في المتن **صفر**، بس فيه صيغة قريبة منها بتظهر. محتاجة قراءة يدوية للسياق قبل ما نقرر:

| الصف (إنجليزي) | العربي الحالي | أقرب صيغة في المتن | عددها | الملف |
|---|---|---|---|---|

| `Ender / Enders` | المنهي (مفرد) · للمنهي (مفرد مجرور) · المنهون (جمع رفع) · المنهين (جمع | جر | 9104 | glossary-part-a.md |
| `Enders` | المنهي (مفرد) · للمنهي (مفرد مجرور) · المنهون (جمع رفع) · المنهين (جمع | جر | 9104 | glossary-part-b.md |
| `Zhengli` | تشنغ لي | تشنغلي | 300 | glossary-part-d.md |
| `Ho-yul` | هو-يول | هويول | 4731 | glossary-part-d.md |
| `Yeon-hwa` | يون-هوا | يو-هوا | 4 | glossary-part-d.md |
| `Immortal Registry` | سجل الخوالد | سجل الخالد | 24 | glossary-part-d.md |
| `Yu Soo Ryeon` | يو سو-ريونغ | يو سو-ريون | 21 | glossary-part-d.md |
| `Yang Hwe` | يانغ هواي | يانغ هوي | 164 | glossary-part-d.md |
| `Makli Hweol` | ماكلي هوول | ماكلي هول | 10 | glossary-part-d.md |

## 3) صفوف هتتشال (132) — مش موجودة في المتن خالص

كل صف هنا عدد مواضعه **صفر**، ومفيش صيغة قريبة منه بتظهر 3 مرات أو أكتر. هتتشال من القاموس وتتحفظ في `translation-guides/regressor-tale/glossary-unused.md` (مش هتتحذف من الريبو).

| الملف | الإنجليزي | العربي |
|---|---|---|

| -part-a | `21-headed Ghost King` | ملك الأشباح ذو الـ21 رأسًا |
| -part-a | `Blood Yin Realm / Owner of the Blood Yin Realm` | عالم يين الدموي / مالك عالم يين الدموي |
| -part-a | `Entering Heavens sight` | بصر دخول السماوات |
| -part-a | `Glass Forest (琉璃)` | الغابة الزجاجية (琉璃) |
| -part-a | `Grand Cultivator Association` | رابطة الزراع الكبار |
| -part-a | `Great Bandit of the Underworld` | قاطع طريق عالم العالم السفلي الأكبر |
| -part-a | `Heavenly Chess Piece (天棋子)` | قطعة الشطرنج السماوية (天棋子) |
| -part-a | `Heavenly Penalty (天刑)` | العقوبة السماوية (天刑) |
| -part-a | `High Person (高人)` | الشخص الرفيع (高人) |
| -part-a | `Manli (万里)` | مانلي (万里) |
| -part-a | `Realm Annihilation Ground-Shrinking Formation` | تشكيل إفناء النطاق وتقليص الأرض |
| -part-a | `Reapers of the Underworld` | حصّادو العالم السفلي |
| -part-a | `Seven Esteemed Ones Of An Era (七代尊者)` | مبجلو الأجيال السبعة (七代尊者) |
| -part-a | `Severing Vein Saber Method` | فن سيف قطع العروق |
| -part-a | `Supreme Grand Elder` | الشيخ الكبير الأعلى |
| -part-a | `Three Enclosures and Twenty-Eight Stars` | الحواجز الثلاثة والنجوم الثمانية والعشرون |
| -part-a | `Three Powers (三強) of the Continent` | القوى الثلاث (三強) في القارة |
| -part-a | `Tridacna (硨磲)` | المحارة العملاقة (硨磲) |
| -part-a | `Various Omens 庶徵 / Examination of Doubts 稽疑 / Five Epochs, T` | العلامات المتنوعة (庶徵) / فحص الشكوك (稽疑) / الخمسة عصور والأرواح الثلاث |
| -part-a | `Vast Cold Heavenly Lord (廣寒)` | السيد السماوي للبرد الشاسع (廣寒) |
| -part-a | `Vestige` | البقية (ج. البقايا) |
| -part-a | `Void Shattering (虛空分碎)` | تحطيم الخلاء (虛空分碎) |
| -part-a | `Void Shattering (虛空分碎)` | تحطيم الخلاء (虛空分碎) |
| -part-a | `demon spirit (yaoguai)` | روح شيطانية (ج. أرواح شيطانية) |
| -part-a | `desecrate (凌蔑) heavenly fate (天命)` | ازدراء (凌蔑) القدر السماوي (天命) |
| -part-a | `fate (attraction of fate)` | القدر (جذب القدر) |
| -part-b | `All-Heavens (Sword)` | (سيف) كل السماوات |
| -part-b | `Bound God` | الإله المقيّد |
| -part-b | `Crystal Glass to Treading Sea (Star)` | الزجاج البلوري إلى (نجم) دوس البحر |
| -part-b | `Extinguishing Divine Tribulating Heavens` | تقنية إفناء سماوات الابتلاء الإلهية |
| -part-b | `Fire Corpse (火尸)` | جثة نار (火尸) |
| -part-b | `Flood Dragon` | تنين طوفاني |
| -part-b | `Four Symbols Nascent Soul` | الروح الوليدة للرموز الأربعة |
| -part-b | `Golden Heavenly Tribulation` | الابتلاء السماوي الذهبي |
| -part-b | `Great Desolate Path (洪荒道)` | درب الخراب العظيم (洪荒道) |
| -part-b | `Ice Age (氷河期)` | العصر الجليدي (氷河期) |
| -part-b | `Myriad Realms emergency exit` | مخرج طوارئ العوالم التي لا تُحصى |
| -part-b | `Reaper (of the Netherworld / of the Underworld)` | حاصد العالم السفلي (ج. الحصدة) |
| -part-b | `Six Extremes Yin Thunder Body` | جسد رعد الين ذي الأطراف الستة |
| -part-b | `Thunder Bee (雷蜂)` | نحلة البرق (雷蜂) |
| -part-b | `Tower of Trials` | برج المحاولات |
| -part-b | `Treading/Entering Heavens Formless Sword` | سيف دخول السماوات اللاشكلي |
| -part-b | `Tribulating Heavens` | سماوات الابتلاء |
| -part-b | `Tribulating Heavens` | سماوات الابتلاء |
| -part-b | `devilish art` | فن شيطاني (ج: فنون شيطانية) |
| -part-b | `streak (of tribulation)` | شعبة (من الابتلاء) |
| -part-c | `Gyeong-i` | كيونغ-إي |
| -part-c | `Radiance Hall` | قاعة الإشراق |
| -part-d | `Araya Consciousness (阿羅耶識)` | وعي آرايا (阿羅耶識) |
| -part-d | `Axle Heavenly Domain (車軸)` | النطاق السماوي للمحور (車軸) |
| -part-d | `Beast Realm (畜生道)` | عالم البهائم (畜生道) |
| -part-d | `Blade Mountain True Lord Qin Guang (刀山眞君 秦廣)` | السيد الحقيقي لجبل النصال تشين غوانغ (刀山眞君 秦廣) |
| -part-d | `Blue-Eyes Sea Dragon` | تنين البحر الأزرق العينين |
| -part-d | `Bright Cold Realm / Bright Cold Martial Alliance` | عالم البرد الساطع / تحالف البرد الساطع القتالي |
| -part-d | `Bu-yong` | بو-يونغ |
| -part-d | `Corpse Saw True Lord Tai Shan (鋸骸眞君 泰山)` | السيد الحقيقي لمنشار الجثث تاي شان (鋸骸眞君 泰山) |
| -part-d | `Dance of Emptiness` | رقصة الخلاء |
| -part-d | `Demon Beast Inducement` | استمالة وحوش الشياطين |
| -part-d | `Devilish Path Method` | طريقة المسار الشيطاني |
| -part-d | `Emptiness Supreme Deity (虛空上帝) Myeong Woon (命運)` | الإله الأعظم للخلاء (虛空上帝) ميونغ وون (命運) |
| -part-d | `Emptiness Supreme Deity Myeon Woon` | الموقر الأعظم للخلاء ميون وون |
| -part-d | `Emptiness Supreme Deity Myeon Woon` | الموقر الأعظم للفراغ ميون وون |
| -part-d | `Emptiness Sword` | سيف الخلاء |
| -part-d | `Fighting Ghost Race (鬪鬼族)` | عرق الأشباح المقاتلين (鬪鬼族) |
| -part-d | `Five Cruels Supreme Deities (五残)` | الإلهة العظمى الخمسة القساة (五残) |
| -part-d | `Gongmyo Min-hee` | غونغمويو مين-هي |
| -part-d | `Great Demon Pacifying Heaven Formation` | تشكيل كبت الشياطين العظام للسماء |
| -part-d | `Great Mountain Supreme Deity (Gwak Am)` | الموقر الأعظم الجبل الكبير (غواك آم) |
| -part-d | `Great Net` | الشبكة العظمى (وصف) |
| -part-d | `Great Sea Thousand-Li Tide` | مدّ البحر ألف لي |
| -part-d | `Heavenly Black Banner (天玄) / Earthly Yellow Banner (地黃)` | راية السواد السماوي (天玄) / راية الصفرة الأرضية (地黃) |
| -part-d | `Hwa-ryong` | هوا-ريونغ |
| -part-d | `Hyung-nim Kim` | هيونغ-نيم كيم |
| -part-d | `Innate Supreme Deity` | الإله الأعظم الفطري |
| -part-d | `Makli Hyun-ah (Lee Hyun-ah)` | ماكلي هيون-آه (لي هيون-آه) |
| -part-d | `Martial Melody Heavenly Lord` | السيد السماوي للحن القتالي |
| -part-d | `Naming Dao Conferring Gods Canon` | قانون درب التسمية لمنح الألوهية |
| -part-d | `Non-Immortal Family Methods` | طرق العائلات غير الخالدة |
| -part-d | `Northern Dipper Sealing Immortal Flag` | راية ختم الشمال الخالدة |
| -part-d | `Primordial Origin (始原) Immortal Cultivation system` | نظام تنمية خوالد الأصل البدئي (始原) |
| -part-d | `Radiance Hall` | قاعة الإشراق |
| -part-d | `Radiance Hall` | قاعة الإشراق |
| -part-d | `Salt Crystal (鹽晶)` | بلورة الملح (鹽晶) |
| -part-d | `Samsin (三神)` | سامسين (三神) |
| -part-d | `Seven Brilliance (Great Thousand World)` | الإشراق السباعي |
| -part-d | `Seven Brilliance (七華)` | الإشراق السباعي (七華) |
| -part-d | `Shedding (脫)` | الطرح (脫) |
| -part-d | `Supreme Deity Assembly` | مجمع الإلهة العظمى |
| -part-d | `Surpassing Radiant Genesis Form` | هيئة نشأة الإشراق المتجاوزة |
| -part-d | `Surpassing Radiant Genesis Form (凌光開闢)` | شكل التكوين المشع المتجاوز (凌光開闢) |
| -part-d | `Sword Spear Heavenly Lord (Yang Ji-hwang)` | السيد السماوي الرمح السيف (يانغ جي-هوانغ) |
| -part-d | `Sword Tree True Lord Wu Guan (劍樹眞君 五官)` | السيد الحقيقي لشجرة السيوف وو غوان (劍樹眞君 五官) |
| -part-d | `Temporary Name Change (一時改名)` | فن سري: تغيير الاسم المؤقت (一時改名) |
| -part-d | `Three Great Ultimates (Black)` | العظائم الثلاث (السوداء) |
| -part-d | `Wind Path True Lord Du Shi (風途眞君 都市)` | السيد الحقيقي لدرب الريح دو شي (風途眞君 都市) |
| -part-d | `Winged garment teleport` | — |
| -part-d | `Yang Hwe (陽輝)` | يانغ هوي (陽輝) |
| -part-d | `[Human Bridle]` | [لجام البشر] |
| -part-d | `duel → Talisman War` | ديول (في الحوار فقط) ثم «حرب التعاويذ» |
| -part-d | `four-white eyes (四白眼)` | عيون بيضاء من أربع جهات (四白眼) |
| -part-d | `mianguan` | التاج الإمبراطوري |
| -part-d | `soul summoning (招魂)` | استدعاء الروح (招魂) |
| -part-d | `wish-fulfilling jewel (cintamani)` | الجوهرة المتمنية (تشنتماني) |
|  | `Cheonji Heart Method` | طريقة قلب تشيونجي (السماء والأرض) |
|  | `Crystal Glass to Treading Sea Star` | الزجاج البلوري إلى نجم دوس البحر |
|  | `Extinguishing Divine Tribulating Heavens Technique` | تقنية إفناء سماوات الابتلاء الإلهية |
|  | `Heavenly Immortals of Radiance Hall` | الخوالد السماويون لقاعة الإشعاع |
|  | `Immortal Conferment` | التنصيب الخالد |
|  | `Immortal Investiture` | التنصيب الخالد |
|  | `Realm Annihilation Ground-Shrinking Formation` | تشكيل إفناء النطاق وتقليص الأرض |
|  | `Reaper of the Netherworld / of the Underworld` | حاصد العالم السفلي (ج. الحصدة) |
|  | `Shadow Guards` | الحرس الظلي |
|  | `Spirit Stones` | حجارة الروح (ج) · حجر الروح (مفرد) |
|  | `Tower of Trials` | برج المحاولات |
|  | `Tower of Trials` | برج المحاولات |
|  | `Upper Immortal (上仙)` | الخالد الأعلى (ج. الخوالد العليا) |
|  | `Upper Immortals / Great Immortals` | الخوالد العليا / الخوالد العظماء |
|  | `closed dimension` | بُعد مغلق |
|  | `data/` | 2160 (منها 2158 فصل وملف رواية) |
|  | `dist/` | 2258 |
|  | `halberd` | هالبرد (والضمير: هالبرده · وبهالبرده) |
|  | `hegemonic force (覇力)` | قوة الهيمنة (覇力) |
|  | `mortal` | الفاني (ج. الفانون) |
|  | `puppet` | دمية (ج. الدمى) |
|  | `src/` | 2 |
|  | `大黑天食魔仙` | Devil Devouring Immortal |
|  | `暗天無常仙` | Dark Heaven Impermanence Immortal |
|  | `玻瓈滅盡玄天大仙` | Extinguishing Black Heaven Great Immortal |
|  | `終命玻瓈成眞仙` | End to Crystal Glass True Immortal |
|  | `苦行進樂克命金仙` | … Asceticism Overcoming Fate Golden Immortal |
|  | `黑天自在仙` | Black Heaven Unfettered Immortal |
|  | `黑曜大不令解仙` | Obsidian Great Refusing… |

**توزيع الصفوف المشالة:** [('glossary-part-d.md', 55), ('glossary.md', 29), ('glossary-part-a.md', 26), ('glossary-part-b.md', 20), ('glossary-part-c.md', 2)]

## 4) التكرارات البنيوية (29) — إزاي هتتدمج

القاعدة: الصف اللي إنجليزيه **أطول** (فيه الحروف الصينية أو الشرح) هو اللي يتشال، والصف المختصر هو اللي يفضل — إلا لو الصف المختصر ناقص معلومة.

| العربي | الصفوف المتكررة | الاقتراح |
|---|---|---|

| تقنية الوعي الخفي | `hidden consciousness technique` · `hidden consciousness technique (隱識術)` | صف واحد بالإنجليزي المختصر |
| الكمال الأعظم | `grand perfection` · `grand perfection (大成) في خالد الشبكة العظمى` | صف واحد بالإنجليزي المختصر |
| المنهي (مفرد) · للمنهي (مفرد مجرور) · المنهون (جمع رفع) · ال | `ender / enders` · `enders` | صف واحد بالإنجليزي المختصر |
| سجل تجاوز الزراعة وإجهاد فنون القتال | `record of transcending cultivation and exhaus` · `record of transcending cultivation and exhaus` | صف واحد بالإنجليزي المختصر |
| سيو هويول | `seo huiyul` · `seo hweol` | صف واحد بالإنجليزي المختصر |
| هون وون | `hon won` · `hon won (tae won)` | صف واحد بالإنجليزي المختصر |
| جلوس التجرد ووقوف النسيان | `seated detachment, standing oblivion` · `seated detachment, standing oblivion (座脫立亡)` | صف واحد بالإنجليزي المختصر |
| جلوس التجرد ودخول الأمل | `seated detachment, entering hope` · `seated detachment, entering hope (座脫入望)` | صف واحد بالإنجليزي المختصر |
| ترتيلة إفناء الظواهر | `phenomena extinguishing mantra` · `phenomena extinguishing mantra (滅法眞言)` | صف واحد بالإنجليزي المختصر |
| فن الإمبراطور شاق الجبل | `great mountain splitting emperor (technique)` · `great mountain splitting emperor technique` | صف واحد بالإنجليزي المختصر |
| كنز الطقس القطبي الجنوبي، يونغ سونغ | `south polar ritual treasure (南極寶儀), yeong seu` · `south polar ritual treasure, yeong seung` | صف واحد بالإنجليزي المختصر |
| الورق القديم الأسود | `black ancient paper` · `black ancient paper (現古紙)` | صف واحد بالإنجليزي المختصر |
| غابة خشب الأرز | `cedar wood grove` · `cedar wood grove (杉木叢)` | صف واحد بالإنجليزي المختصر |
| شبكة إندرا | `indra's net` · `indra’s net` | صف واحد بالإنجليزي المختصر |
| أُو هيون-سيوك | `oh hye-seok` · `oh hyun-seok` | صف واحد بالإنجليزي المختصر |
| الملك السماوي للبرد الشاسع تريداكنا | `tridacna vast cold heavenly king` · `tridacna vast cold heavenly king (硨磲廣寒天王)` | صف واحد بالإنجليزي المختصر |
| خوالد الإشعاع الثمانية | `radiance eight immortals` · `radiant eight immortals (光明八仙)` | صف واحد بالإنجليزي المختصر |
| طريق الصعود | `ascension path` · `ascension path (登仙鄕)` | صف واحد بالإنجليزي المختصر |
| المبجل | `esteemed one` · `esteemed one (尊貴)` | صف واحد بالإنجليزي المختصر |
| حاصد العالم السفلي (ج. الحصدة) | `reaper (of the netherworld / of the underworl` · `reaper of the netherworld / of the underworld` | صف واحد بالإنجليزي المختصر |
| تقنية إفناء سماوات الابتلاء الإلهية | `extinguishing divine tribulating heavens` · `extinguishing divine tribulating heavens tech` | صف واحد بالإنجليزي المختصر |
| الموقر السماوي | `heavenly venerable` · `heavenly venerable (天尊)` | صف واحد بالإنجليزي المختصر |
| الإله الأعظم لعقاب السماوات، دو-غون | `great god of heaven's punishment, do gon` · `heavenly punishment supreme deity, do gon` | صف واحد بالإنجليزي المختصر |
| إدراك الفراغ | `void perception` · `void perception (虛覺)` | صف واحد بالإنجليزي المختصر |
| الخالد المتحرر من الرفات | `unfettered immortal of the remains` · `vestige liberation immortal` · `vestige liberation immortal (餘解仙)` | صف واحد بالإنجليزي المختصر |
| مدينة سوكيونغ | `seokyeong city` · `seokyung city` | صف واحد بالإنجليزي المختصر |
| سجل التأمل في الزراعة وتجاوز فنون القتال | `record of gazing cultivation and exceeding ma` · `record of gazing cultivation and exceeding ma` | صف واحد بالإنجليزي المختصر |
| التنصيب الخالد | `immortal conferment` · `immortal investiture` | صف واحد بالإنجليزي المختصر |
| نسخة دمية | `dummy copy` · `puppet clone` | صف واحد بالإنجليزي المختصر |

## 5) خطة ملف الشخصيات (`characters.json` جديد)

**الوضع الحالي:** مفيش `characters.json` لريجريسر خالص. الأسماء عايشة في `translation-guides/regressor-tale/characters.md` (8 شخصيات + قسم «ظهرت في 137–186») وجزء منها متسرّب جوه القاموس.

**الخطة:**
1. إنشاء `data/novels/regressor-tale/characters.json` بنفس شكل نهاية العالم (`ar`, `en`, `role`, `notes`).
2. نقل **كل صف في القاموس إنجليزيه اسم شخص** (زي `هيونغ-نيم` اللي مسجّل كصف إنجليزي، و`سيو هويول`، و`أُو هيون-سيوك`).
3. ضيف الشخصيات اللي في `characters.md` ومش في القاموس.
4. **الرومنة — اتأكدت من المتن:**

| الشخص | الصيغة الراجحة في المتن | العدد | البديل | العدد | القرار المقترح |
|---|---|---|---|---|---|
| سيو هويول | «سيو هويول» | **4692** | — | — | هي الصيغة الوحيدة. `seo huiyul` و`seo hweol` رومنتين لنفس الاسم — يفضلوا كملاحظة في الإنجليزي |
| أُو هيون-سيوك | «أُو هيون-سيوك» | **1748** | «أوه هيون-سيوك» | 3 | «أُو هيون-سيوك» (بهمزة + شرطة) |
| أُو هي-سيو | «أُو هي-سيو» | **1468** | «أوه هيي-سو» | 0 | «أُو هي-سيو» — **شخص تاني** (أخوه)، مش إملاء بديل |
| هيونغ-نيم | «هيونغ-نيم» (بشرطة) | **348** | «هيونغ نيم» (بمسافة) | 0 | بالشرطة دائمًا |

## 6) `Ender / Enders`

- **الحالي:** صف فيه جدول تصريف كامل: «المنهي (مفرد) · للمنهي (مفرد مجرور) · المنهون (جمع رفع) · المنهين (جمع نصب/جر) · للمنهين (جمع مجرور باللام)» — ومسجّل مرتين في ملفين.
- **المقترح:** مدخل واحد: `Ender / Enders` → **«المنهي»** + ملاحظة قصيرة: «الجمع: المنهون (77 موضع)». القاموس للمصطلح مش للنحو.

## 7) ترتيب التنفيذ المقترح (بعد النشر)

1. نسخة من القاموس الحالي في `glossary-unused.md` قبل أي حذف.
2. تنفيذ التغييرات المؤكدة (6) — كوميت لوحدها.
3. شيل الـ132 صف — كوميت لوحدها (عشان ترجع بسهولة).
4. دمج الـ29 تكرار — كوميت لوحدها.
5. إنشاء `characters.json` ونقل الأسماء — كوميت لوحدها.
6. فحص آلي بعد كل خطوة: صفر تعارض إنجليزي، صفر تكرار عربي، وكل صف ظاهر في المتن (أو مسجّل في `glossary-unused.md`).

## 8) مخاطر

- **النشر الشغال** على 570 فصل — أي تعديل قبل ما يخلص ممكن يتعارض.
- **141 صف مش ظاهر** معناه إن جزء من القاموس اتبنى على مسودات مش على منشور — لازم يتأكد قبل الحذف إن الفصول دي فعلاً ما اتنشرتش.
- «الخلاء» لو ظهرت في الفصول الجديدة اللي جاية من النشر، القرار هيتقلب — لازم يتأكد بعد النشر مش قبله.

