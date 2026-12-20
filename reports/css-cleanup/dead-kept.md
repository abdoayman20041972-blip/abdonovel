# كلاسات اتقال عليها «ميتة» وسبتها (م4)

الخريطة القديمة (`خريطة-الكلاسات.md`) قالت إن 236 كلاس ميت. الأدوات أثبتت إن الرقم ده مش دقيق: أغلبهم بيتولّد من الـJS أو من الـworker أو هو كلاس حالة.

## سببتها لأنها بتتبني في الكود كنص مركّب

| الكلاسات | الدليل |
|---|---|
| `sheet__count` `sheet__head` `sheet__min` `sheet__sort` `sheet__all` | `public/assets/js/reader.js:551` — `'sheet__' + …` |
| `dl__title` `dl__text` `dl__head` `dl__range` `dl__actions` … | `src/templates.mjs:428` — `"dl__"` |
| `citem__body` `citem__head` `citem__name` `clist--replies` `cform--reply` | `public/assets/js/comments.js:232` و`:240` و`:304` |
| `account__avatar` `account__name` `account__menu` `account__mail*` | `public/assets/js/account.js:20` و`:36` |
| `psize__dot` `psize__marks` `psize__scale` | `src/templates.mjs:971` |
| `statpanel__line` | `src/templates.mjs:11` |
| `ppreview*` | `public/assets/js/reader.js:30` (`#ppreview` + `ppreview` كبادئة) |
| `hl--c0…c11` `pdot--c0…` `cover--*` `psw--*` `mode__dot--*` | أنماط متولّدة (`prefix + ${…}`) — الأداة بتتعامل معاها كـregex |

## سببتها لأنها كلاسات حالة

`is-open` `is-on` `is-armed` `is-clamped` `is-pressing` `is-hop` `is-compact` `is-hidden` `is-error` `is-danger` `is-soon` `is-disabled` `panel-open` `sheet-open` `search-open`

## اللي اتحذف فعلًا

179 فرع سيلكتور في `reports/css-cleanup/dead-removed.md` — كلهم كلاسات مش موجودة كنص في أي مصدر. أهمهم: الشريط القديم بتاع القارئ (`reader-bar*` و`rbar*`)، لوحة المعاينة القديمة (`ppreview-*` و`pfield*` و`pstep` و`pico`)، `site-foot*` و`site-nav` و`head-search` و`nav-logout` و`mode__dot*` و`adv*` و`chapter-nav__btn*`.
