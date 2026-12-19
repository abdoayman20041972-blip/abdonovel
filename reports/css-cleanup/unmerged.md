# محددات ما اتدمجتش (م2)

## ملف اتوقف بالكامل: `reader.css`

دمج 75 مجموعة في `reader.css` طلّع **101–147 عنصر مختلف** في صفحات القارئ (البداية من `HEADER`) في كل العروض والثيمات. الخطوة اترجعت بالكامل، والملف رجع لحالة م1.

السبب المرجّح: قواعد الهيدر بتاع القارئ (`.rhead*`) بتتغيّر بالـJS وقت التشغيل (وضع القراءة/الفوكس/الالتصاق)، فالترتيب بين تكرارات نفس السيلكتور بيفرق على الحالات اللي المصفوفة الساكنة مش بتغطيها كلها. محتاج تشغيل المصفوفة بالحالات المفتوحة قبل أي دمج فيه.


| الملف | المحدد | مرات التكرار | السبب |
|---|---|---|---|
| chapters.css | `.chapter-jump__input` | 3 | تعارض مع `.chapter-jump__input[aria-invalid="true"]` (سطر 42) على `border` |
| chapters.css | `.chapter-jump__input` | 3 | تعارض مع `.chapter-jump__input[aria-invalid="true"]` (سطر 42) على `border` |
| components.css | `.novel-card__cover` | 3 | تعارض مع `.novel-card__cover .cover__title` (سطر 731) على `display` |
| components.css | `.novel-card__title` | 3 | تعارض مع `.novel-card__title` (سطر 570) على `font-size` |
| components.css | `.novel-card__title` | 2 | تعارض مع `.novel-card__title` (سطر 634) على `font-size` |
| components.css | `.dl__custom` | 2 | تعارض مع `.dl__custom input` (سطر 788) على `font-family` |
| components.css | `.fav-btn` | 2 | تعارض مع `.novel-grid__item > .fav-btn .fav-btn__text` (سطر 845) على `display` |
| components.css | `.novel-grid__item > .fav-btn` | 2 | تعارض مع `.novel-grid__item > .fav-btn::before` (سطر 848) على `position` |
| components.css | `.hero__cta .fav-btn` | 2 | تعارض مع `.icon-btn, .fav-btn` (سطر 1078) على `min-height` |
| components.css | `.admin__tab` | 3 | تعارض مع `.admin__tab.is-on` (سطر 1006) على `border` |
| components.css | `.novel-card__cover` | 3 | تعارض مع `.novel-card__cover .cover__title` (سطر 702) على `display` |
| components.css | `.novel-card__title` | 3 | تعارض مع `.novel-card__title` (سطر 552) على `font-size` |
| components.css | `.novel-card__title` | 2 | تعارض مع `.novel-card__title` (سطر 614) على `font-size` |
| components.css | `.dl__custom` | 2 | تعارض مع `.dl__custom input` (سطر 762) على `font-family` |
| components.css | `.fav-btn` | 2 | تعارض مع `.novel-grid__item > .fav-btn .fav-btn__text` (سطر 819) على `display` |
| components.css | `.novel-grid__item > .fav-btn` | 2 | تعارض مع `.novel-grid__item > .fav-btn::before` (سطر 822) على `position` |
| components.css | `.hero__cta .fav-btn` | 2 | تعارض مع `.icon-btn, .fav-btn` (سطر 1055) على `min-height` |
| components.css | `.admin__tab` | 3 | تعارض مع `.admin__tab.is-on` (سطر 979) على `border` |
| library.css | `.chip-row` | 2 | تعارض مع `.chip-row::-webkit-scrollbar` (سطر 65) على `display` |
| library.css | `.chip-row` | 2 | تعارض مع `.chip-row::-webkit-scrollbar` (سطر 52) على `display` |
| novel.css | `.hero__body` | 2 | تعارض مع `.hero__body` (سطر 180) على `flex` |
| novel.css | `.hero__cta` | 2 | تعارض مع `.hero__cta #resume-cta` (سطر 104) على `width` |
| novel.css | `.hero__source` | 3 | تعارض مع `.hero__source a` (سطر 163) على `color` |
| novel.css | `.page-novel .dl__panel` | 3 | تعارض مع `.page-novel .dl__icon` (سطر 249) على `padding-block` |
| novel.css | `.page-novel .dl__row` | 4 | تعارض مع `.page-novel .dl__state[hidden]` (سطر 248) على `display` |
| novel.css | `.page-novel .dl` | 3 | تعارض مع `.page-novel .dl__panel` (سطر 264) على `display` |
| novel.css | `.hero__body` | 2 | تعارض مع `.hero__body` (سطر 164) على `flex` |
| novel.css | `.hero__cta` | 2 | تعارض مع `.hero__cta #resume-cta` (سطر 97) على `width` |
| novel.css | `.hero__source` | 3 | تعارض مع `.hero__source a` (سطر 147) على `color` |
| novel.css | `.page-novel .dl__panel` | 3 | تعارض مع `.page-novel .dl__icon` (سطر 245) على `padding-block` |
| novel.css | `.page-novel .dl__row` | 4 | تعارض مع `.page-novel .dl__state[hidden]` (سطر 244) على `display` |
| novel.css | `.page-novel .dl` | 3 | تعارض مع `.page-novel .dl__panel` (سطر 254) على `display` |
| reader.css | `.rhead` | 4 | تعارض مع `.rhead .rhead__mark` (سطر 2145) على `display` |
| reader.css | `.reader-bar__progress` | 8 | تعارض مع `.reader-bar__progress` (سطر 1148) على `inset-inline` |
| reader.css | `.prose` | 7 | تعارض مع `.prose[data-width="narrow"]` (سطر 127) على `max-width` |
| reader.css | `.panel` | 7 | تعارض مع `.panel::after` (سطر 263) على `position` |
| reader.css | `.panel__body` | 13 | تعارض مع `.panel__body, .panel .pfoot, .panel__preview` (سطر 2004) على `background` |
| reader.css | `.panel input[type="range"]` | 7 | تعارض مع `.panel input[type="range"]::-webkit-slider-thumb` (سطر 227) على `-webkit-appearance` |
| reader.css | `.panel input[type="range"]::-webkit-slider-thumb` | 7 | تعارض مع `.panel input[type="range"]::-webkit-slider-thumb` (سطر 1959) على `-webkit-appearance` |
| reader.css | `.panel input[type="range"]::-moz-range-thumb` | 6 | تعارض مع `.ptog__sw::after, .panel .ptog__sw::after` (سطر 2130) على `width` |
| reader.css | `.panel::after` | 2 | تعارض مع `.prose__sysbox summary::after` (سطر 348) على `content` |
| reader.css | `.panel` | 6 | تعارض مع `.panel` (سطر 1620) على `border-top` |
| reader.css | `.rbar__btn` | 5 | تعارض مع `.rbar__btn.is-hop` (سطر 864) على `border` |
| reader.css | `.reader-bar.rbar` | 4 | تعارض مع `.reader-bar.rbar.is-compact .rbar__meta` (سطر 611) على `display` |
| reader.css | `.rbar__name` | 2 | تعارض مع `.rbar__name:hover` (سطر 628) على `color` |
| reader.css | `.pchips` | 4 | تعارض مع `.panel .pchips` (سطر 1804) على `flex-wrap` |
| reader.css | `.pchip` | 4 | تعارض مع `.panel .pchip` (سطر 1807) على `flex` |
| reader.css | `.pmode` | 2 | تعارض مع `.panel .pchip, .panel .pmode, .panel .ptog, .panel .pwide, .panel .pbtn` (سطر 1941) على `padding` |
| reader.css | `.pmode[aria-pressed="true"]` | 2 | تعارض مع `#hl-chips .pdot[aria-pressed="true"]` (سطر 1292) على `box-shadow` |
| reader.css | `.pdot` | 3 | تعارض مع `.pdot[aria-pressed="true"]::after` (سطر 1104) على `position` |
| reader.css | `.prose mark.hl` | 2 | تعارض مع `.prose ::selection, .prose::selection` (سطر 2277) على `color` |
| reader.css | `.reader-bar.rbar::after` | 5 | تعارض مع `.pdot[aria-pressed="true"]::after` (سطر 1104) على `content` |
| reader.css | `.restore-wrap` | 2 | تعارض مع `.restore-wrap .restore` (سطر 1070) على `position` |
| reader.css | `.pdot[aria-pressed="true"]::after` | 2 | تعارض مع `.pdot--auto[aria-pressed="true"]::after` (سطر 1112) على `content` |
| reader.css | `.rhead__menubtn` | 2 | تعارض مع `.rhead__menubtn:hover` (سطر 1472) على `background` |
| reader.css | `.rhead__btn` | 2 | تعارض مع `[data-theme="dark"] .rhead__btn` (سطر 1591) على `color` |
| reader.css | `.rhead__progress` | 3 | تعارض مع `.rhead__progress span` (سطر 1599) على `height` |
| reader.css | `.panel__icons` | 3 | تعارض مع `.panel, .panel__body, .panel__head, .panel .pfoot, .panel__icons` (سطر 2041) على `background` |
| reader.css | `.psize__dot` | 2 | تعارض مع `.psize__dot::before` (سطر 1764) على `height` |
| reader.css | `.prow` | 2 | تعارض مع `.prow:last-child` (سطر 1776) على `margin-bottom` |
| reader.css | `.panel .pchips` | 2 | تعارض مع `.panel .pchips:last-child` (سطر 1806) على `margin-bottom` |
| reader.css | `.panel .pchip` | 3 | تعارض مع `.ptog__sw, .panel .ptog__sw` (سطر 2126) على `flex` |
| reader.css | `.panel .pchip[aria-pressed="true"]` | 2 | تعارض مع `.panel .pfoot .pbtn` (سطر 1904) على `background` |
| reader.css | `.panel .pmode` | 3 | تعارض مع `.panel .pfoot__reset` (سطر 1885) على `min-height` |
| reader.css | `.panel .pdots` | 2 | تعارض مع `.panel .pfoot__reset` (سطر 1885) على `display` |
| reader.css | `.panel .pdot` | 3 | تعارض مع `.panel .pfoot__reset` (سطر 1885) على `width` |
| reader.css | `.panel .pdot[aria-pressed="true"]` | 2 | تعارض مع `.panel .pfoot .pbtn` (سطر 1904) على `border-color` |
| reader.css | `.ptoggles` | 2 | تعارض مع `.ptoggles:last-child` (سطر 1854) على `margin-bottom` |
| reader.css | `.ptog` | 3 | تعارض مع `.ptog, .panel .ptog` (سطر 2119) على `gap` |
| reader.css | `.pwide` | 2 | تعارض مع `.pwide svg` (سطر 1882) على `width` |
| reader.css | `.rhead` | 4 | تعارض مع `.rhead .rhead__mark` (سطر 1977) على `display` |
| reader.css | `.reader-bar__progress` | 8 | تعارض مع `.reader-bar__progress` (سطر 1041) على `inset-inline` |
| reader.css | `.prose` | 7 | تعارض مع `.prose[data-width="narrow"]` (سطر 108) على `max-width` |
| reader.css | `.panel` | 7 | تعارض مع `.panel::after` (سطر 216) على `position` |
| reader.css | `.panel__body` | 13 | تعارض مع `.panel__body, .panel .pfoot, .panel__preview` (سطر 1830) على `background` |
| reader.css | `.panel input[type="range"]` | 7 | تعارض مع `.panel input[type="range"]::-webkit-slider-thumb` (سطر 181) على `-webkit-appearance` |
| reader.css | `.panel input[type="range"]::-webkit-slider-thumb` | 7 | تعارض مع `.panel input[type="range"]::-webkit-slider-thumb` (سطر 1796) على `-webkit-appearance` |
| reader.css | `.panel input[type="range"]::-moz-range-thumb` | 6 | تعارض مع `.ptog__sw::after, .panel .ptog__sw::after` (سطر 1962) على `width` |
| reader.css | `.panel::after` | 2 | تعارض مع `.prose__sysbox summary::after` (سطر 300) على `content` |
| reader.css | `.panel` | 6 | تعارض مع `.panel` (سطر 1472) على `border-top` |
| reader.css | `.rbar__btn` | 5 | تعارض مع `.rbar__btn.is-hop` (سطر 774) على `border` |
| reader.css | `.reader-bar.rbar` | 4 | تعارض مع `.reader-bar.rbar.is-compact .rbar__meta` (سطر 561) على `display` |
| reader.css | `.rbar__name` | 2 | تعارض مع `.rbar__name:hover` (سطر 568) على `color` |
| reader.css | `.pchips` | 4 | تعارض مع `.panel .pchips` (سطر 1661) على `flex-wrap` |
| reader.css | `.pchip` | 4 | تعارض مع `.panel .pchip` (سطر 1664) على `flex` |
| reader.css | `.pmode` | 2 | تعارض مع `.panel .pchip, .panel .pmode, .panel .ptog, .panel .pwide, .panel .pbtn` (سطر 1783) على `padding` |
| reader.css | `.pmode[aria-pressed="true"]` | 2 | تعارض مع `#hl-chips .pdot[aria-pressed="true"]` (سطر 1210) على `box-shadow` |
| reader.css | `.pdot` | 3 | تعارض مع `.pdot[aria-pressed="true"]::after` (سطر 1004) على `position` |
| reader.css | `.prose mark.hl` | 2 | تعارض مع `.prose ::selection, .prose::selection` (سطر 2097) على `color` |
| reader.css | `.reader-bar.rbar::after` | 5 | تعارض مع `.pdot[aria-pressed="true"]::after` (سطر 1004) على `content` |
| reader.css | `.restore-wrap` | 2 | تعارض مع `.restore-wrap[hidden]` (سطر 982) على `display` |
| reader.css | `.pdot[aria-pressed="true"]::after` | 2 | تعارض مع `.pdot--auto[aria-pressed="true"]::after` (سطر 1012) على `content` |
| reader.css | `.rhead__menubtn` | 2 | تعارض مع `.rhead__menubtn:hover` (سطر 1364) على `background` |
| reader.css | `.rhead__btn` | 2 | تعارض مع `[data-theme="dark"] .rhead__btn` (سطر 1443) على `color` |
| reader.css | `.rhead__progress` | 3 | تعارض مع `.rhead__progress span` (سطر 1451) على `height` |
| reader.css | `.panel__icons` | 3 | تعارض مع `.panel, .panel__body, .panel__head, .panel .pfoot, .panel__icons` (سطر 1863) على `background` |
| reader.css | `.psize__dot` | 2 | تعارض مع `.psize__dot::before` (سطر 1621) على `height` |
| reader.css | `.prow` | 2 | تعارض مع `.prow:last-child` (سطر 1633) على `margin-bottom` |
| reader.css | `.panel .pchips` | 2 | تعارض مع `.panel .pchips:last-child` (سطر 1663) على `margin-bottom` |
| reader.css | `.panel .pchip` | 3 | تعارض مع `.ptog__sw, .panel .ptog__sw` (سطر 1958) على `flex` |
| reader.css | `.panel .pchip[aria-pressed="true"]` | 2 | تعارض مع `.panel .pfoot .pbtn` (سطر 1755) على `background` |
| reader.css | `.panel .pmode` | 3 | تعارض مع `.panel .pfoot__reset` (سطر 1736) على `min-height` |
| reader.css | `.panel .pdots` | 2 | تعارض مع `.panel .pfoot__reset` (سطر 1736) على `display` |
| reader.css | `.panel .pdot` | 3 | تعارض مع `.panel .pfoot__reset` (سطر 1736) على `width` |
| reader.css | `.panel .pdot[aria-pressed="true"]` | 2 | تعارض مع `.panel .pfoot .pbtn` (سطر 1755) على `border-color` |
| reader.css | `.ptoggles` | 2 | تعارض مع `.ptoggles:last-child` (سطر 1711) على `margin-bottom` |
| reader.css | `.ptog` | 3 | تعارض مع `.ptog, .panel .ptog` (سطر 1952) على `gap` |
| reader.css | `.pwide` | 2 | تعارض مع `.pwide svg` (سطر 1733) على `width` |
| shell.css | `.site-head` | 13 | تعارض مع `.site-head .head-menu, .site-head .theme-toggle, .site-head .account` (سطر 454) على `justify-content` |
| shell.css | `.brand` | 5 | تعارض مع `.site-head .brand` (سطر 356) على `min-height` |
| shell.css | `.bottom-nav` | 3 | تعارض مع `.bottom-nav` (سطر 207) على `display` |
| shell.css | `.bottom-nav__item` | 2 | تعارض مع `.bottom-nav__item:active` (سطر 246) على `background` |
| shell.css | `.account` | 3 | تعارض مع `.account[hidden]` (سطر 275) على `display` |
| shell.css | `.account__menu` | 4 | تعارض مع `.account__menu a:hover` (سطر 316) على `background` |
| shell.css | `.account__menu a` | 3 | تعارض مع `.head-menu__list a` (سطر 406) على `padding` |
| shell.css | `.brand__name` | 3 | تعارض مع `.site-head .brand__name` (سطر 477) على `font-size` |
| shell.css | `.site-head .account` | 3 | تعارض مع `.site-head .account > *` (سطر 429) على `white-space` |
| shell.css | `.site-head .brand__logo` | 3 | تعارض مع `.site-head .site-head__end` (سطر 468) على `display` |
| shell.css | `.site-head .brand__name` | 4 | تعارض مع `.site-head .account` (سطر 484) على `display` |
| shell.css | `.site-head .brand__name-link` | 3 | تعارض مع `.site-head .brand__logo-link, .site-head .head-menu, .site-head .site-head__end, .site-head .account, .site-head .theme-toggle` (سطر 476) على `flex` |
| shell.css | `.site-head` | 13 | تعارض مع `.site-head .head-menu, .site-head .theme-toggle, .site-head .account` (سطر 421) على `justify-content` |
| shell.css | `.bottom-nav` | 3 | تعارض مع `.bottom-nav` (سطر 197) على `display` |
| shell.css | `.bottom-nav__item` | 2 | تعارض مع `.bottom-nav__item:active` (سطر 235) على `background` |
| shell.css | `.account` | 3 | تعارض مع `.account[hidden]` (سطر 260) على `display` |
| shell.css | `.account__menu` | 4 | تعارض مع `.account__menu a:hover` (سطر 296) على `background` |
| shell.css | `.account__menu a` | 3 | تعارض مع `.head-menu__list a` (سطر 371) على `padding` |
| shell.css | `.brand__name` | 3 | تعارض مع `.site-head .brand__name` (سطر 444) على `font-size` |
| shell.css | `.site-head .account` | 3 | تعارض مع `.site-head .account > *` (سطر 394) على `white-space` |
| shell.css | `.site-head .brand__logo` | 3 | تعارض مع `.site-head .site-head__end` (سطر 435) على `display` |
| shell.css | `.site-head .brand__name` | 4 | تعارض مع `.site-head .account` (سطر 451) على `display` |
| shell.css | `.site-head .brand__name-link` | 3 | تعارض مع `.site-head .brand__logo-link, .site-head .head-menu, .site-head .site-head__end, .site-head .account, .site-head .theme-toggle` (سطر 443) على `flex` |
| shell.css | `.site-head` | 13 | تعارض مع `.site-head .head-menu, .site-head .theme-toggle, .site-head .account` (سطر 414) على `justify-content` |
| shell.css | `.bottom-nav` | 3 | تعارض مع `.bottom-nav` (سطر 190) على `display` |
| shell.css | `.bottom-nav__item` | 2 | تعارض مع `.bottom-nav__item:active` (سطر 228) على `background` |
| shell.css | `.account` | 3 | تعارض مع `.account[hidden]` (سطر 253) على `display` |
| shell.css | `.account__menu` | 4 | تعارض مع `.account__menu a:hover` (سطر 289) على `background` |
| shell.css | `.account__menu a` | 3 | تعارض مع `.head-menu__list a` (سطر 364) على `padding` |
| shell.css | `.brand__name` | 3 | تعارض مع `.site-head .brand__name` (سطر 437) على `font-size` |
| shell.css | `.site-head .account` | 3 | تعارض مع `.site-head .account > *` (سطر 387) على `white-space` |
| shell.css | `.site-head .brand__logo` | 3 | تعارض مع `.site-head .site-head__end` (سطر 428) على `display` |
| shell.css | `.site-head .brand__name` | 4 | تعارض مع `.site-head .account` (سطر 444) على `display` |
| shell.css | `.site-head .brand__name-link` | 3 | تعارض مع `.site-head .brand__logo-link, .site-head .head-menu, .site-head .site-head__end, .site-head .account, .site-head .theme-toggle` (سطر 436) على `flex` |
