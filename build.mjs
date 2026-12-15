// بناء الموقع: بيقرا content/ ويكتب dist/ — من غير أي مكتبات خارجية.
// التشغيل: node build.mjs

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { countWords, readingMinutes, esc } from './src/format.mjs';
import { homePage, chaptersPage, readerPage } from './src/templates.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const publicDir = path.join(root, 'public');

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

async function loadContent() {
  const novel = await readJson(path.join(root, 'content', 'novel.json'));
  const chapters = [];

  for (const relative of novel.chapters) {
    const file = path.join(root, 'content', relative);
    const chapter = await readJson(file);
    if (!Number.isInteger(chapter.number) || chapter.number < 1) {
      throw new Error(`${relative}: رقم الفصل لازم يكون رقم صحيح أكبر من صفر`);
    }
    if (!Array.isArray(chapter.paragraphs) || chapter.paragraphs.length === 0) {
      throw new Error(`${relative}: مفيش فقرات في الملف`);
    }
    const words = chapter.paragraphs.reduce((sum, p) => sum + countWords(p), 0);
    chapters.push({
      number: chapter.number,
      title: chapter.title || '',
      paragraphs: chapter.paragraphs,
      words,
      minutes: readingMinutes(words),
      href: `read/ch-${chapter.number}.html`,
    });
  }

  chapters.sort((a, b) => a.number - b.number);
  const numbers = new Set(chapters.map((c) => c.number));
  if (numbers.size !== chapters.length) {
    throw new Error('فيه رقم فصل متكرر — كل فصل لازم رقم لوحده');
  }
  return { novel, chapters };
}

// بصمة قصيرة على الملفات الثابتة، بتتحط في الروابط عشان الكاش ما يقدمش نسخة قديمة
async function computeStamp() {
  const files = [
    'assets/css/style.css',
    'assets/js/theme-init.js',
    'assets/js/site.js',
    'assets/js/reader.js',
  ];
  const hash = crypto.createHash('sha1');
  for (const file of files) {
    hash.update(await fs.readFile(path.join(publicDir, file)));
  }
  return hash.digest('hex').slice(0, 8);
}

// نص الرواية بيتساب زي ما المؤلف كتبه؛ الفحص هنا على نصوص الواجهة بس
function assertClean(name, text, prose = []) {
  const uiOnly = prose.reduce((acc, paragraph) => acc.split(esc(paragraph)).join(''), text);
  const easternDigits = uiOnly.match(/[\u0660-\u0669\u06F0-\u06F9]/g);
  if (easternDigits) {
    throw new Error(`${name}: فيه أرقام هندية في الواجهة (${easternDigits.slice(0, 5).join('')}) — المطلوب 0-9 بس`);
  }
  if (/https?:\/\//.test(text.replace(/https?:\/\/www\.w3\.org[^"' ]*/g, ''))) {
    throw new Error(`${name}: فيه رابط خارجي (http/https) — الموقع ممنوع يطلب حاجة من بره`);
  }
}

async function writePage(relative, html, prose = []) {
  assertClean(relative, html, prose);
  const target = path.join(dist, relative);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, html, 'utf8');
  return { relative, bytes: Buffer.byteLength(html) };
}

async function copyPublic() {
  await fs.cp(publicDir, dist, { recursive: true });
}

async function main() {
  const { novel, chapters } = await loadContent();
  const stamp = await computeStamp();

  await fs.rm(dist, { recursive: true, force: true });
  await fs.mkdir(dist, { recursive: true });
  await copyPublic();

  const written = [];
  written.push(await writePage('index.html', homePage({ novel, chapters, base: '', stamp })));
  written.push(await writePage('chapters.html', chaptersPage({ novel, chapters, base: '', stamp })));

  for (const chapter of chapters) {
    written.push(await writePage(
      chapter.href,
      readerPage({ novel, chapter, chapters, base: '../', stamp }),
      chapter.paragraphs,
    ));
  }

  const totalWords = chapters.reduce((sum, c) => sum + c.words, 0);
  console.log(`تم البناء: ${chapters.length} فصل، ${totalWords} كلمة`);
  for (const file of written) {
    console.log(`  ${file.relative.padEnd(22)} ${String(file.bytes).padStart(7)} بايت`);
  }
  console.log(`  البصمة: ${stamp}`);
}

main().catch((error) => {
  console.error(`فشل البناء: ${error.message}`);
  process.exit(1);
});
