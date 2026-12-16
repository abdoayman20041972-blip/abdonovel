import { put, load, save } from './lib.mjs';
import fs from 'node:fs';
const S = process.argv[2];
const jobs = JSON.parse(process.argv[3]);
const data = load();
const novel = data.novels.find((x) => x.slug === S);
const before = new Map(novel.chapters.map((c) => [c.number, c.date]));
let warn = 0;
for (const [n, src] of jobs) {
  const row = novel.chapters.find((c) => c.number === n);
  let oldCount = null;
  if (row) { try { oldCount = JSON.parse(fs.readFileSync('data/novels/' + row.file, 'utf8')).paragraphs.length; } catch (e) {} }
  const ch = put(S, n, src, data, data, 0);
  const newCount = ch.paragraphs.length;
  const fresh = novel.chapters.find((c) => c.number === n);
  if (before.has(n)) fresh.date = before.get(n);
  const diff = oldCount !== null && oldCount !== newCount;
  if (diff) warn++;
  console.log('  check', n, '| paragraphs old/new:', oldCount, '/', newCount, diff ? 'MISMATCH' : 'ok');
}
save(data);
console.log('fixes applied:', jobs.length, '| mismatches:', warn);
