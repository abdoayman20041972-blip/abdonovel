import fs from 'node:fs';
export const ORD = /^الفصل\s+(?:الأول|الثاني|الثالث|الرابع|الخامس|السادس|السابع|الثامن|التاسع|العاشر|الحادي عشر|الثاني عشر|\d+)\s*[:：]\s*/;
export function cleanTitle(t) {
  return String(t || '')
    .split('|')[0]
    .replace(ORD, '')
    .replace(/^\d+\s*[:：]\s*/, '')
    .replace(/\s*\([A-Za-z][^)]*\)\s*$/, '')
    .replace(/\s+—\s+.*$/, '')
    .trim();
}
export function load() { return JSON.parse(fs.readFileSync('data/novels.json', 'utf8')); }
export function save(d) { fs.writeFileSync('data/novels.json', JSON.stringify(d, null, 2) + '\n', 'utf8'); }
export function put(slug, num, src, d, data, pad = 3) {
  const ch = JSON.parse(fs.readFileSync('/downloads/' + src + '.json', 'utf8'));
  if (num !== null && ch.number !== num) throw new Error('رقم غلط في ' + src + ': ' + ch.number);
  const t = cleanTitle(ch.title);
  ch.title = t;
  const n = String(ch.number).padStart(pad, '0');
  const novel = data.novels.find((x) => x.slug === slug);
  fs.writeFileSync('data/novels/' + slug + '/ch-' + n + '.json', JSON.stringify(ch, null, 2) + '\n', 'utf8');
  const row = { number: ch.number, title: t, date: new Date().toISOString().slice(0,10), file: slug + '/ch-' + n + '.json' };
  novel.updated = new Date().toISOString().slice(0, 10);
  const i = novel.chapters.findIndex((c) => c.number === ch.number);
  if (i >= 0) novel.chapters[i] = row; else novel.chapters.push(row);
  console.log(slug, n, '|', t, '|', ch.paragraphs.length, 'فقرة');
  return ch;
}
export function sortChapters(data, slug) {
  const novel = data.novels.find((x) => x.slug === slug);
  novel.chapters.sort((a, b) => a.number - b.number);
  return novel.chapters.map((c) => c.number).join(',');
}
