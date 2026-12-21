// بناء الموقع: بيقرا data/novels.json + ملفات الفصول، ويكتب dist/ — من غير أي مكتبات.
// إضافة رواية = إضافة عنصر في data/novels.json + مجلد فصولها في data/novels/<slug>/
// التشغيل: node build.mjs

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { countWords, readingMinutes, esc } from './src/format.mjs';
import { statusPage, libraryPage, updatesPage, novelPage, chaptersPage, readerPage, notFoundPage, favoritesPage, downloadsPage, settingsPage, homePage, setBuildCommit, SITE_ORIGIN, rootRedirectPage} from './src/templates.mjs';

// لقطة حالة الشجرة **قبل** أي كتابة: البناء نفسه بيكتب ملفات مولّدة، فلو قرينا
// `git status` بعد الكتابة هنحسب شغل البناء على إنه تعديل من المستخدم — ده اللي كان
// بيخلي بصمة الـCI تطلع `-dirty` وهي بتبني من checkout نضيف.
const treeStatusAtStart = (() => {
  try {
    // --untracked-files=no: الملفات غير المتتبَّعة مش جزء من المصدر المتكومت.
    // الـCI بينزّل gitleaks في جذر الريبو قبل البناء، وكان بيوسّخ البصمة من غير أي تعديل حقيقي.
    return execFileSync('git', ['status', '--porcelain', '--untracked-files=no', '--', '.', ':(exclude)dist', ':(exclude)node_modules'], { encoding: 'utf8' }).trim();
  } catch (error) {
    return '';
  }
})();

// بصمة المحتوى: أي فصل جديد أو تصحيح نصي لازم يغيّر بصمة النشر، وإلا الأجهزة
// اللي عندها الموقع محفوظ مش هتعرف إن فيه نشر جديد أصلًا (البصمة القديمة كانت
// على الأصول بس: CSS/JS/القوالب — نشر فصل جديد مكانش بيغيّرها).
const contentHash = crypto.createHash('sha1');

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const publicDir = path.join(root, 'public');
const dataDir = path.join(root, 'data');

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

// الـ slug بيبقى في الرابط، فبيسمح بحروف لاتينية صغيرة وأرقام وشرطة بس
function assertSlug(slug) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(slug || ''))) {
    throw new Error(`data/novels.json: الـ slug «${slug}» لازم حروف لاتينية صغيرة وأرقام وشرطة (-) بس`);
  }
}

async function loadChapters(entry) {
  const chapters = [];
  for (const ref of entry.chapters || []) {
    const relative = path.join('novels', ref.file);
    const chapter = await readJson(path.join(dataDir, relative));
    const number = Number.isInteger(ref.number) ? ref.number : chapter.number;
    // رقم 0 مسموح: بيمثل مقدمة الرواية
    if (!Number.isInteger(number) || number < 0) {
      throw new Error(`${relative}: رقم الفصل لازم يكون رقم صحيح مش سالب`);
    }
    if (!Array.isArray(chapter.paragraphs) || chapter.paragraphs.length === 0) {
      throw new Error(`${relative}: مفيش فقرات في الملف`);
    }
    // كل عنصر يا إما نص (فقرة) يا إما { "break": true } (فاصل مشهد)
    const items = chapter.paragraphs.map((item) => {
      if (typeof item === 'string') return { text: item };
      if (item && item.break === true) return { break: true };
      if (item && Array.isArray(item.panel)) {
        const lines = item.panel.map((line) => String(line ?? '').trim()).filter(Boolean);
        if (lines.length < 2) throw new Error(`${relative}: { "panel" } لازم فيها سطرين على الأقل`);
        return { panel: lines };
      }
      throw new Error(`${relative}: عنصر في paragraphs مش نص ومش { "break": true } ومش { "panel": [...] }`);
    });
    const texts = items.flatMap((item) => (item.text !== undefined ? [item.text] : (item.panel || [])));
    const words = texts.reduce((sum, text) => sum + countWords(text), 0);
    // بصمة المحتوى: أي فصل جديد أو تصحيح نصي بيغيّرها، فبصمة النشر بتتغيّر
    // والأجهزة بتعرف إن فيه نشر جديد.
    contentHash.update(JSON.stringify(items));
    contentHash.update(number + '|' + (chapter.title || '') + '|' + (chapter.date || ''));
    chapters.push({
      number,
      // تاريخ الفصل لازم يتحفظ: صفحة التحديثات بتجمّع بيه. من غيره كل فصول الرواية
      // بتاخد تاريخ آخر تحديث للرواية، فرواية واحدة بتزحم الصفحة كلها.
      date: chapter.date || ref.date || '',
      title: chapter.title || ref.title || '',
      // وقت إضافة الفصل للريبو (ثانية) — بيحكم ترتيب الروايات في صفحة التحديثات
      publishedAt: chapter.publishedAt || ref.publishedAt || 0,
      paragraphs: items,
      words,
      minutes: readingMinutes(words),
      href: `/novel/${entry.slug}/${number}/`,
    });
  }

  chapters.sort((a, b) => a.number - b.number);
  // الرقم المعروض = رقم الفصل المخزَّن نفسه (ثابت، ومطابق للمسار وللعنوان).
  // الترتيب المتسلسل كان بيتغيّر كل ما فصل يتضاف، فاللي يشارك «الفصل 687» بكرة يلاقيه حاجة تانية.
  chapters.forEach((chapter) => { chapter.display = chapter.number; });
  const numbers = new Set(chapters.map((chapter) => chapter.number));
  if (numbers.size !== chapters.length) {
    throw new Error(`data/novels.json: «${entry.title}» فيه رقم فصل متكرر`);
  }
  return chapters;
}

async function loadSite() {
  const data = await readJson(path.join(dataDir, 'novels.json'));
  if (!data.site || !Array.isArray(data.novels)) {
    throw new Error('data/novels.json: لازم site و novels');
  }

  // الأنواع (chips) في ملف لوحده عشان داتا المحتوى تفضل زي ما هي
  let tagMap = {};
  try {
    tagMap = await readJson(path.join(dataDir, 'tags.json'));
  } catch (error) {
    tagMap = {};
  }

  const novels = [];
  for (const entry of data.novels) {
    assertSlug(entry.slug);
    if (!entry.title) throw new Error(`data/novels.json: رواية من غير عنوان (${entry.slug})`);
    if (entry.coverTheme && !/^[a-z]{2,12}$/.test(entry.coverTheme)) {
      throw new Error(`data/novels.json: coverTheme «${entry.coverTheme}» لازم حروف لاتينية صغيرة بس`);
    }
    if (entry.cover) {
      const cover = String(entry.cover);
      if (!/^\/[^\s"'<>]+$/.test(cover) || !/\.(webp|avif|jpg|jpeg|png)$/i.test(cover)) {
        throw new Error(`data/novels.json: cover «${cover}» لازم مسار محلي يبدأ بـ / وينتهي بـ webp أو avif أو jpg أو png`);
      }
      const onDisk = path.join(publicDir, cover.replace(/^\//, ''));
      const exists = await fs.stat(onDisk).then(() => true).catch(() => false);
      if (!exists) throw new Error(`data/novels.json: صورة الغلاف «${cover}» مش موجودة في public`);
    }
    if (entry.source && !/^https:\/\/[^\s"'<>]+$/.test(String(entry.source.url || ''))) {
      throw new Error(`data/novels.json: رابط الأصل في «${entry.title}» لازم يبدأ بـ https://`);
    }
    const chapters = await loadChapters(entry);
    novels.push({
      ...entry,
      tags: Array.isArray(tagMap[entry.slug]) ? tagMap[entry.slug] : [],
      chapters,
      href: `/novel/${entry.slug}/`,
      chaptersHref: `/novel/${entry.slug}/chapters/`,
      words: chapters.reduce((sum, chapter) => sum + chapter.words, 0),
    });
  }

  const slugs = new Set(novels.map((novel) => novel.slug));
  if (slugs.size !== novels.length) {
    throw new Error('data/novels.json: فيه slug متكرر — كل رواية لازم رابط لوحده');
  }
  return { site: data.site, tagline: data.tagline || '', novels };
}

// بصمة قصيرة على الملفات الثابتة، بتتحط في الروابط عشان الكاش ما يقدمش نسخة قديمة
async function computeStamp() {
  // كل ملفات الموقع اللي بتتحمّل على الجهاز: أي تغيير فيها لازم يغيّر البصمة،
  // وإلا الـservice worker هيفضل يقدّم النسخة القديمة من الكاش
  const files = [];
  for (const dir of ['assets/js', 'assets/css']) {
    const full = path.join(publicDir, dir);
    if (!existsSync(full)) continue;
    for (const name of (await fs.readdir(full)).sort()) files.push(path.join(dir, name));
  }
  for (const file of ['sw.js', 'manifest.webmanifest', 'offline.html']) {
    if (existsSync(path.join(publicDir, file))) files.push(file);
  }
  const hash = crypto.createHash('sha1');
  for (const file of files) {
    hash.update(await fs.readFile(path.join(publicDir, file)));
  }
  // القوالب جزء من البصمة: أي تعديل HTML لازم يغيّرها عشان الـSW ما يقدّمش نسخة قديمة
  hash.update(await fs.readFile(path.join(root, 'src', 'templates.mjs')));
  // خريطة الصفحة→ملفات الستايل بتحكم الروابط نفسها، فتغيّرها لازم يغيّر البصمة
  hash.update(await fs.readFile(path.join(root, 'src', 'css-files.mjs')));
  // محتوى الفصول والروايات: نشر فصل جديد لازم يغيّر البصمة
  hash.update(contentHash.digest());
  return hash.digest('hex').slice(0, 8);
}

// نص الرواية بيتساب زي ما المؤلف كتبه؛ الفحص هنا على نصوص الواجهة بس.
// الروابط الخارجية ممنوعة إلا اللي متعرّفة في البيانات (رابط الأصل).
function assertClean(name, text, prose = [], allowedUrls = []) {
  const uiOnly = prose.reduce((acc, paragraph) => acc.split(esc(paragraph)).join(''), text);
  const easternDigits = uiOnly.match(/[\u0660-\u0669\u06F0-\u06F9]/g);
  if (easternDigits) {
    throw new Error(`${name}: فيه أرقام هندية في الواجهة (${easternDigits.slice(0, 5).join('')}) — المطلوب 0-9 بس`);
  }
  // (قبل النشر) أصل الموقع نفسه مسموح في canonical وOG؛ أي أصل تاني لسه ممنوع
  const withoutAllowed = allowedUrls.reduce((acc, url) => acc.split(url).join(''), text).split(SITE_ORIGIN).join('');
  if (/https?:\/\//.test(withoutAllowed.replace(/https?:\/\/www\.w3\.org[^"' ]*/g, ''))) {
    throw new Error(`${name}: فيه رابط خارجي (http/https) — الموقع ممنوع يطلب حاجة من بره`);
  }
  const relative = withoutAllowed.match(/(?:href|src)="(?![/#])[^"]+"/);
  if (relative) {
    throw new Error(`${name}: فيه رابط مش من جذر الموقع (${relative[0]}) — كل المسارات لازم تبدأ بـ /`);
  }

  // «//host» بيبدأ بـ/ فبيعدّي الفحص اللي فوق، وهو رابط خارجي في الحقيقة
  const protocolRelative = withoutAllowed.match(/(?:href|src)="\/\/[^"]*"/);
  if (protocolRelative) {
    throw new Error(`${name}: فيه رابط بروتوكول نسبي (${protocolRelative[0]}) — ممنوع، المسارات داخلية بس`);
  }
}

async function writePage(relative, html, prose = [], allowedUrls = []) {
  assertClean(relative, html, prose, allowedUrls);
  const target = path.join(dist, relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, html, 'utf8');
  return { relative, bytes: Buffer.byteLength(html) };
}


// بصمة الكوميت اللي اتبنى منها الموقع — بتتحط في كل صفحة عشان «اللايف متأخر عن الريبو ولا لأ»
// يبقى سؤال بيتقرأ من الرد نفسه، مش تخمين. لو الشغل عليه تعديلات مش مدفوعة بنعلّمها -dirty.
async function computeCommit() {
  try {
    const sha = execFileSync('git', ['rev-parse', '--short=9', 'HEAD'], { encoding: 'utf8' }).trim();
    // الشجرة من غير dist وnode_modules:
    // dist مخرَج بناء مش مصدر (متجاهَل في .gitignore)، وnode_modules symlink متكومت
    // بيستبدله `npm ci` في الـCI بمجلد حقيقي، فكان بيوسّخ البصمة كل نشرة من الـCI.
    return treeStatusAtStart ? `${sha}-dirty` : sha;
  } catch (error) {
    return 'unknown';
  }
}

async function inlineStyleHashes() {
  const hashes = new Set();
  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { await walk(full); continue; }
      if (!entry.name.endsWith('.html')) continue;
      const html = await fs.readFile(full, 'utf8');
      const re = /<style[^>]*>([\s\S]*?)<\/style>/g;
      let match;
      while ((match = re.exec(html)) !== null) {
        hashes.add("'sha256-" + crypto.createHash('sha256').update(match[1], 'utf8').digest('base64') + "'");
      }
    }
  }
  await walk(dist);
  return Array.from(hashes);
}

async function main() {
  const { site, tagline, novels } = await loadSite();
  const model = { site, tagline, novels };
  const commit = await computeCommit();
  setBuildCommit(commit);
  const stamp = await computeStamp();
  model.commit = commit;
  const allowedUrls = novels.filter((novel) => novel.source).map((novel) => novel.source.url);

  await fs.rm(dist, { recursive: true, force: true });
  await fs.mkdir(dist, { recursive: true });
  await fs.cp(publicDir, dist, { recursive: true });
  // روابط الستايل المشتركة في الملفات اللي برّه القوالب (sw/offline/worker) — من مصدر واحد
  {
    const { cssFilesFor } = await import('./src/css-files.mjs');
    const shellLinkList = cssFilesFor('page-privacy').map((f) => `<link rel="stylesheet" href="/assets/css/${f}.css">`);
    const shellLinks = shellLinkList.join('\n');
    // في sw.js الـplaceholder جوه نص JS بين علامتي تنصيص: أي سطر جديد بيكسر الملف
    // والـservice worker مابيسجّلش خالص (حصل مع تقسيم الـCSS). فبنكتبه سلسلة JS صحيحة.
    const shellLinksJs = shellLinkList.map((link) => `'${link}'`).join(' + ');
    // بصمة النشر بتتحقن في sw.js عشان ملفه يتغيّر مع كل نشر (حتى نشر فصل واحد).
    // من غيرها المتصفح مش بيلاقي سبب يعمل update للـservice worker، فالكاش
    // القديم بيفضل زي ما هو والنشر الجديد ما بيوصلش للجهاز.
    {
      const swPath = path.join(dist, 'sw.js');
      if (existsSync(swPath)) {
        const text = await fs.readFile(swPath, 'utf8');
        await fs.writeFile(swPath, text.split("'__BUILD_STAMP__'").join(`'${stamp}'`), 'utf8');
      }
    }
    for (const name of ['sw.js', 'offline.html', '_worker.js']) {
      const target = path.join(dist, name);
      if (!existsSync(target)) continue;
      const text = await fs.readFile(target, 'utf8');
      if (!text.includes('__CSS_LINKS_ALL__')) continue;
      // في sw.js الـplaceholder جوه نص JS بين علامتي تنصيص — بنستبدل العلامتين معاه
      const token = name === 'sw.js' ? "'__CSS_LINKS_ALL__'" : '__CSS_LINKS_ALL__';
      await fs.writeFile(target, text.split(token).join(name === 'sw.js' ? shellLinksJs : shellLinks), 'utf8');
    }
  }
  // لوحة متابعة الروايات: الملفات بتتحرر في docs/ وبتتنشر تحت /docs/
  const docsDir = path.join(root, 'docs');
  if (existsSync(docsDir)) await fs.cp(docsDir, path.join(dist, 'docs'), { recursive: true });

  const written = [];
  const today = new Date().toISOString().slice(0, 10);

  // المكتبة انتقلت لـ/novels/ — الجذر بقى يودّي على الرئيسية (طلب عبده 20 ديسمبر)
  written.push(await writePage('novels/index.html', libraryPage({ ...model, stamp }), [], allowedUrls));
  const statusReport = JSON.parse(await fs.readFile(path.join(root, 'data', 'status.json'), 'utf8'));
  statusReport.sourceCheckedLabel = '21 ديسمبر 2026، 7:03 م';
  written.push(await writePage('status/index.html', statusPage({ ...model, report: statusReport, stamp })));
  written.push(await writePage('index.html', rootRedirectPage({ stamp })));
  written.push(await writePage('updates/index.html', updatesPage({ ...model, today, stamp }), [], allowedUrls));
  written.push(await writePage('home/index.html', homePage({ ...model, today, stamp })));
  written.push(await writePage('favorites/index.html', favoritesPage({ ...model, stamp })));
  written.push(await writePage('downloads/index.html', downloadsPage({ ...model, stamp })));
  written.push(await writePage('settings/index.html', settingsPage({ ...model, stamp })));
  written.push(await writePage('404.html', notFoundPage({ ...model, stamp })));

  for (const novel of novels) {
    const prose = String(novel.description || '').split('\n')
      .concat(String(novel.excerpt || '').split('\n'))
      .filter((line) => line.trim());
    written.push(await writePage(`novel/${novel.slug}/index.html`, novelPage({ ...model, novel, stamp }), prose, allowedUrls));
    written.push(await writePage(`novel/${novel.slug}/chapters/index.html`, chaptersPage({ ...model, novel, stamp })));
    for (const chapter of novel.chapters) {
      written.push(await writePage(
        `novel/${novel.slug}/${chapter.number}/index.html`,
        readerPage({ ...model, novel, chapter, stamp }),
        chapter.paragraphs.flatMap((item) => (item.text !== undefined ? [item.text] : (item.panel || []))),
      ));
    }
  }

  // sitemap.xml — بيتبني من نفس الداتا. الموقع noindex/محمي بكلمة سر، فالملف
  // جاهز للفهرسة لو المالك فتح الموقع يوم، ومش بيفتح أي حاجة لوحده.
  const sitemapUrls = [
    { loc: '/', lastmod: today },
    { loc: '/updates/', lastmod: today },
  ];
  for (const novel of novels) {
    const stampDate = novel.updated || today;
    sitemapUrls.push({ loc: novel.href, lastmod: stampDate });
    sitemapUrls.push({ loc: novel.chaptersHref, lastmod: stampDate });
    for (const chapter of novel.chapters) {
      sitemapUrls.push({ loc: chapter.href, lastmod: chapter.date || stampDate });
    }
  }
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map((item) => `  <url><loc>${SITE_ORIGIN}${item.loc}</loc><lastmod>${item.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
  await fs.writeFile(path.join(dist, 'sitemap.xml'), sitemap, 'utf8');
  console.log(`  sitemap.xml ${sitemapUrls.length} رابط`);

  // مانيفست الأوفلاين: الصفحات العامة اللي الـservice worker بيحضّرها وقت التثبيت
  // عشان التنقّل (المكتبة/التحديثات/الرواية/قايمة الفصول) يشتغل من غير نت من أول مرة.
  // مفيش فصول هنا (بتتحمّل بالتنزيل) ومفيش أي مسار /api.
  // /settings/ كمان: التاب والزرار في الهيدر بيوصلوا لها، وكانت بتعلّق أوفلاين
  // لأنها مش في المانيفست ومش متخزّنة. صفحتها ثابتة (الإيميل بيتحط بالجافاسكريبت).
  const offlinePages = ['/', '/novels/', '/home/', '/updates/', '/favorites/', '/downloads/', '/settings/'];
  const offlineAssets = [];
  for (const novel of novels) {
    offlinePages.push(novel.href, novel.chaptersHref);
    // أغلفة المكتبة المصغّرة (اللي على الكارت) عشان المكتبة تبان كاملة أوفلاين
    for (const ext of ['jpg', 'webp', 'avif']) {
      const relative = path.join('covers', 'thumbs', `${novel.slug}.${ext}`);
      if (existsSync(path.join(publicDir, relative))) offlineAssets.push('/' + relative.split(path.sep).join('/'));
    }
  }
  await fs.writeFile(path.join(dist, 'offline-manifest.json'), JSON.stringify({ stamp, pages: offlinePages, assets: offlineAssets }, null, 1), 'utf8');
  // أعداد المحتوى للوحة الأدمن (شاشة الإحصائيات): أرقام عامة، مفيش أي بيانات مستخدمين
  {
    const chapters = novels.reduce((sum, novel) => sum + novel.chapters.length, 0);
    await fs.writeFile(
      path.join(dist, 'assets', 'admin-content.json'),
      JSON.stringify({
        novels: novels.length,
        chapters,
        stamp,
        list: novels.map((novel) => ({
          slug: novel.slug,
          title: novel.title,
          status: novel.status || '',
          chapters: novel.chapters.length,
          updated: novel.updated || '',
          synopsis: novel.synopsis || '',
        })),
      }, null, 1),
      'utf8',
    );
  }
  console.log(`  offline-manifest.json ${offlinePages.length} صفحة، ${offlineAssets.length} غلاف`);

  // بصمة CSP للستايل الـinline: المتصفح بيمنع أي <style> جوه الصفحة إلا لو الـhash
  // بتاعه مذكور في style-src. البلاسهولدر اللي في public/_headers بيتستبدل هنا وقت
  // البناء — مش بإيد حد — فأي تعديل على الستايل بيتحسب لوحده في كل بناء.
  const cspHashes = await inlineStyleHashes();
  const headersPath = path.join(dist, '_headers');
  if (existsSync(headersPath)) {
    const headers = await fs.readFile(headersPath, 'utf8');
    if (headers.indexOf('__CRITICAL_STYLE_HASH__') !== -1) {
      const replacement = cspHashes.length ? cspHashes.join(' ') : "'self'";
      await fs.writeFile(headersPath, headers.split('__CRITICAL_STYLE_HASH__').join(replacement), 'utf8');
    }
  }
  console.log(`  CSP: ${cspHashes.length} بصمة style inline`);

  const chapterTotal = novels.reduce((sum, novel) => sum + novel.chapters.length, 0);
  const wordTotal = novels.reduce((sum, novel) => sum + novel.words, 0);
  console.log(`تم البناء: ${novels.length} رواية، ${chapterTotal} فصل، ${wordTotal} كلمة`);
  for (const file of written) {
    console.log(`  ${file.relative.padEnd(38)} ${String(file.bytes).padStart(7)} بايت`);
  }
  console.log(`  البصمة: ${stamp}`);
  console.log(`  الكوميت: ${commit}`);
}

main().catch((error) => {
  console.error(`فشل البناء: ${error.message}`);
  process.exit(1);
});
